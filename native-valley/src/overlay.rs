// One atlas and one draw for the presentation layer, independent of the
// landscape's render resolution. No fonts or platform artwork are shipped.
use crate::{camera::Journey, graphics::*, ground::*};
use bytemuck::{Pod, Zeroable};
use glam::{vec2, Vec2, Vec3Swizzles};
use image::{Rgba, RgbaImage};
use std::{collections::HashMap, fs};
use wgpu as g;
const DIM: f32 = 2048.;
const PAPER: [f32; 4] = [0.99, 0.966, 0.885, 1.];
const GOLD: [f32; 4] = [1., 0.665, 0.235, 1.];
const MINT: [f32; 4] = [0.54, 0.85, 0.73, 1.];
const INK: [f32; 4] = [0.008, 0.026, 0.029, 0.96];
const MAP_CENTER: Vec2 = Vec2::new(8620., 3850.);
const MAP_SIZE: Vec2 = Vec2::new(8200., 4100.);
#[derive(Clone, Copy, Pod, Zeroable)]
#[repr(C)]
struct Ink {
    p: [f32; 2],
    uv: [f32; 2],
    color: [f32; 4],
}
#[derive(Default)]
pub struct Options {
    pub hidden: bool,
    pub help: bool,
    pub map: bool,
    pub stats: bool,
    pub fps: f32,
    pub notice: String,
}
struct Glyph {
    at: Vec2,
    offset: Vec2,
    size: Vec2,
    advance: f32,
}
#[derive(Clone, Copy)]
pub enum Click {
    Next,
    Tour,
    Map,
    Help,
    Jump(usize),
}
struct Sheet {
    buttons: Vec<(Vec2, Vec2, Click)>,
    glyph: HashMap<(u8, char), Glyph>,
    batch: Vec<Ink>,
    size: Vec2,
}
fn map_point(p: Vec2) -> Vec2 {
    (p - MAP_CENTER) / MAP_SIZE + Vec2::splat(0.5)
}
fn atlas(world: &World) -> (Sheet, RgbaImage) {
    let mut image = RgbaImage::new(2048, 2048);
    for x in 0..8 {
        for y in 0..8 {
            image.put_pixel(x, y, Rgba([255; 4]));
        }
    }
    let mut glyph = HashMap::new();
    let (mut x, mut y) = (10, 10);
    for (k, files) in [
        [
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ],
        [
            "/System/Library/Fonts/Supplemental/Georgia.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
        ],
        [
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ],
    ]
    .iter()
    .enumerate()
    {
        let bytes = files
            .iter()
            .find_map(|f| fs::read(f).ok())
            .expect("Local Arial and Georgia or DejaVu fonts");
        let font = fontdue::Font::from_bytes(bytes, fontdue::FontSettings::default()).unwrap();
        for ch in (' '..='~').chain("·áéíóúñÁÉÍÓÚÑ°–".chars()) {
            let (m, data) = font.rasterize(ch, 60.);
            if x + m.width + 4 >= 2048 {
                x = 10;
                y += 84
            }
            assert!(y + m.height < 1420);
            for i in 0..m.width {
                for j in 0..m.height {
                    image.put_pixel(
                        (x + i) as u32,
                        (y + j) as u32,
                        Rgba([255, 255, 255, data[j * m.width + i]]),
                    );
                }
            }
            glyph.insert(
                (k as u8, ch),
                Glyph {
                    at: vec2(x as f32, y as f32),
                    offset: vec2(m.xmin as f32, -(m.ymin as f32 + m.height as f32)),
                    size: vec2(m.width as f32, m.height as f32),
                    advance: m.advance_width,
                },
            );
            x += m.width + 5;
        }
    }
    for j in 0..500 {
        for i in 0..1000 {
            let p = MAP_CENTER
                + (vec2(i as f32, j as f32) / vec2(1000., 500.) - Vec2::splat(0.5)) * MAP_SIZE;
            if p.x > 10000. && world.local(p).y.abs() > 1800. {
                image.put_pixel(
                    i,
                    1490 + j,
                    if (i + j) % 11 < 2 {
                        Rgba([50, 73, 67, 255])
                    } else {
                        Rgba([30, 54, 52, 255])
                    },
                );
                continue;
            }
            let s = world.sample(p);
            let light = (0.9 + (world.dem(p + vec2(8., 5.)) - s.y) * 0.035).clamp(0.48, 1.34);
            let a = smooth(150., 1130., s.y);
            let contour = if (s.y % 50.).abs() < 2.8 { 0.84 } else { 1. };
            let c = if s.edge < 0. {
                [80, 177, 189, 255]
            } else {
                let intensity = contour * light;
                [
                    (mix(44., 174., a) * intensity) as u8,
                    (mix(82., 160., a) * intensity) as u8,
                    (mix(66., 117., a) * intensity) as u8,
                    255,
                ]
            };
            image.put_pixel(i, 1490 + j, Rgba(c));
        }
    }
    (
        Sheet {
            buttons: vec![],
            glyph,
            batch: vec![],
            size: Vec2::ONE,
        },
        image,
    )
}
impl Sheet {
    fn quad(&mut self, xy: [Vec2; 4], uv: Vec2, span: Vec2, color: [f32; 4]) {
        for i in [0, 1, 2, 0, 2, 3] {
            let p = (xy[i] / self.size - Vec2::splat(0.5)) * vec2(2., -2.);
            let st = uv + span * [Vec2::ZERO, Vec2::X, Vec2::ONE, Vec2::Y][i];
            self.batch.push(Ink {
                p: p.to_array(),
                uv: st.to_array(),
                color,
            });
        }
    }
    fn patch(&mut self, a: Vec2, size: Vec2, uv: Vec2, span: Vec2, color: [f32; 4]) {
        self.quad(
            [a, a + size * Vec2::X, a + size, a + size * Vec2::Y],
            uv,
            span,
            color,
        )
    }
    fn rect(&mut self, a: Vec2, size: Vec2, c: [f32; 4]) {
        self.patch(a, size, Vec2::splat(3. / DIM), Vec2::ZERO, c);
    }
    fn line(&mut self, a: Vec2, b: Vec2, w: f32, c: [f32; 4]) {
        let n = (b - a).normalize_or_zero().perp() * (w * 0.5);
        self.quad(
            [a + n, b + n, b - n, a - n],
            Vec2::splat(3. / DIM),
            Vec2::ZERO,
            c,
        )
    }
    fn width(&self, k: u8, h: f32, s: &str, spacing: f32) -> f32 {
        s.chars()
            .map(|ch| self.glyph[&(k, ch)].advance * h / 60. + spacing)
            .sum()
    }
    fn text(&mut self, a: Vec2, k: u8, h: f32, s: &str, spacing: f32, c: [f32; 4]) {
        let mut p = a;
        for ch in s.chars() {
            let g = &self.glyph[&(k, ch)];
            let advance = g.advance;
            if ch != ' ' {
                self.patch(
                    p + g.offset * (h / 60.),
                    g.size * (h / 60.),
                    g.at / DIM,
                    g.size / DIM,
                    c,
                )
            }
            p.x += advance * h / 60. + spacing;
        }
    }
    fn key(&mut self, x: f32, y: f32, key: &str, label: &str) -> f32 {
        let w = self.width(0, 11., key, 0.4) + 15.;
        let c = [0.87, 0.87, 0.78, 0.92];
        self.rect(vec2(x, y - 15.), vec2(w, 21.), c);
        self.text(vec2(x + 7.5, y), 0, 11., key, 0.4, INK);
        self.text(vec2(x + w + 8., y + 0.5), 0, 13., label, 0.1, PAPER);
        let right = x + w + 8. + self.width(0, 13., label, 0.1);
        let action = match key {
            "TAB" => Click::Next,
            "SPACE" => Click::Tour,
            "M" => Click::Map,
            _ => Click::Help,
        };
        self.buttons
            .push((vec2(x - 6., y - 23.), vec2(right + 6., y + 15.), action));
        right + 19.
    }
    fn compass(&mut self, c: Vec2, yaw: f32) {
        let bearing = yaw.to_degrees().rem_euclid(360.);
        for i in -6..=6 {
            let v = (bearing / 10.).round() as i32 + i;
            let x = c.x + (v as f32 * 10. - bearing) * 2.22;
            let card = v.rem_euclid(9) == 0;
            if card {
                let label = ["N", "E", "S", "W"][v.rem_euclid(36) as usize / 9];
                self.text(vec2(x - 5., c.y + 5.), 0, 13., label, 0., PAPER)
            } else {
                self.line(
                    vec2(x, c.y - 2.),
                    vec2(x, c.y + if v % 3 == 0 { 5. } else { 2. }),
                    1.3,
                    [0.93, 0.95, 0.89, 0.7],
                );
            }
        }
        self.line(c + vec2(-5., 20.), c + vec2(0., 14.), 2.4, GOLD);
        self.line(c + vec2(0., 14.), c + vec2(5., 20.), 2.4, GOLD);
    }
    fn compose(&mut self, w: &World, j: &Journey, o: &Options, graphics: &Graphics) {
        let size = self.size;
        let a = size.x;
        let h = size.y;
        self.batch.clear();
        self.buttons.clear();
        let overlay = o.help || o.map;
        self.patch(
            Vec2::ZERO,
            size,
            vec2(-1., 0.),
            vec2(-1., 1.),
            [1., 1., 1., if o.hidden && !overlay { 0. } else { 1. }],
        );
        if o.hidden && !overlay {
            return;
        }
        if overlay {
            self.rect(Vec2::ZERO, size, [0.002, 0.009, 0.008, 0.55]);
            if o.map {
                self.map(w, j)
            } else {
                self.guide()
            }
            return;
        }
        let c = j.camera;
        let st = &j.stops[j.index];
        let margin = 32.;
        let logo = vec2(margin, 25.);
        for &(x, y, u, v) in &[
            (0., 21., 13., 0.),
            (13., 0., 27., 21.),
            (19., 9., 24., 3.),
            (24., 3., 36., 21.),
            (7., 21., 13., 11.),
            (13., 11., 20., 21.),
        ] {
            self.line(logo + vec2(x, y), logo + vec2(u, v), 2., GOLD)
        }
        self.text(
            vec2(margin + 49., 40.),
            0,
            13.,
            "CAJAS EXPEDITION",
            1.85,
            PAPER,
        );
        if a >= 816. {
            self.compass(vec2(a * 0.5, 34.), c.yaw)
        }
        let label = if j.touring {
            "ON TOUR"
        } else if c.flying {
            "FLIGHT"
        } else {
            "ON FOOT"
        };
        let alt = format!("{:.0} m", BASE + c.eye.y);
        let edge = a - margin - self.width(0, 16., &alt, 0.25);
        self.text(vec2(edge, 41.), 0, 16., &alt, 0.25, PAPER);
        self.line(
            vec2(edge - 15., 28.),
            vec2(edge - 15., 42.),
            1.,
            [1., 1., 1., 0.65],
        );
        self.text(
            vec2(edge - 29. - self.width(0, 11., label, 1.6), 39.),
            0,
            11.,
            label,
            1.6,
            GOLD,
        );
        if o.stats {
            let rate = if o.fps > 0. {
                format!("{:.0} FPS", o.fps)
            } else {
                "Measuring".to_string()
            };
            let label = format!(
                "{}    {:.2} M triangles    {} draws",
                rate,
                graphics.triangles as f32 * 1e-6,
                graphics.calls
            );
            let width = self.width(0, 13., &label, 0.);
            self.rect(
                vec2(a - margin - width - 18., 61.),
                vec2(width + 18., 27.),
                INK,
            );
            self.text(vec2(a - margin - width - 9., 79.), 0, 13., &label, 0., MINT);
        }
        let baseline = if a < 875. { h - 85. } else { h - 42. };
        self.text(
            vec2(margin, baseline - 49.),
            0,
            11.,
            &format!(
                "{:02} / 07    ·    {}",
                j.index + 1,
                st.subtitle.to_uppercase()
            ),
            1.65,
            GOLD,
        );
        self.text(vec2(margin - 1., baseline), 1, 40., st.title, 0., PAPER);
        let mut x = if a < 875. { margin } else { a - 467. };
        let y = h - 42.;
        x = self.key(x, y, "TAB", "Next stop");
        x = self.key(x, y, "SPACE", if j.touring { "Stop" } else { "Tour" });
        x = self.key(x, y, "M", "Map");
        self.key(x, y, "?", "Controls");
        if !o.notice.is_empty() {
            let width = self.width(0, 14., &o.notice, 0.);
            self.rect(
                vec2((a - width) * 0.5 - 14., h - 143.),
                vec2(width + 28., 34.),
                INK,
            );
            self.text(
                vec2((a - width) * 0.5, h - 121.),
                0,
                14.,
                &o.notice,
                0.,
                PAPER,
            );
        }
    }
    fn guide(&mut self) {
        let size = vec2(585., 398.);
        let p = (self.size - size) * 0.5;
        self.rect(p, size, INK);
        self.text(
            p + vec2(28., 38.),
            0,
            12.,
            "EXPLORATION   /   CONTROLS",
            1.6,
            GOLD,
        );
        self.text(p + vec2(28., 83.), 1, 29., "Mamamag to Llaviucu", 0., PAPER);
        let lines = [
            ("W A S D", "Move"),
            ("DRAG", "Look around"),
            ("ARROWS", "Turn and tilt"),
            ("SHIFT", "Move faster"),
            ("T", "Walk or fly"),
            ("E   Q", "Rise or descend"),
            ("SCROLL", "Zoom"),
            ("1 – 7", "Jump to a stop"),
            ("TAB", "Next stop"),
            ("SPACE", "Tour or stop"),
            ("M", "Valley map"),
            ("V", "Vegetation"),
            ("P", "Performance"),
            ("H", "Hide interface"),
        ];
        for (i, (key, label)) in lines.iter().enumerate() {
            let at = p + vec2(30. + 267. * (i / 7) as f32, 127. + 30. * (i % 7) as f32);
            self.text(at, 0, 11., key, 0.6, MINT);
            self.text(at + vec2(87., 0.), 2, 15., label, 0., PAPER);
        }
        self.line(
            p + vec2(29., 335.),
            p + vec2(555., 335.),
            1.,
            [0.36, 0.57, 0.46, 0.5],
        );
        self.text(
            p + vec2(30., 369.),
            2,
            14.,
            "R resets the view. N toggles wind. Esc closes this guide.",
            0.,
            PAPER,
        );
    }
    fn map(&mut self, w: &World, j: &Journey) {
        let width = (self.size.x - 100.)
            .min((self.size.y - 155.) * 2.)
            .min(920.);
        let size = vec2(width, width * 0.5);
        let p = (self.size - size) * 0.5;
        self.rect(p - vec2(22., 59.), size + vec2(44., 119.), INK);
        self.text(
            p - vec2(0., 22.),
            0,
            12.,
            "LLAVIUCU  /  MAMAMAG     ·     CAJAS",
            1.6,
            GOLD,
        );
        self.text(p + vec2(width - 90., -22.), 0, 11., "NORTH   ^", 1.7, MINT);
        self.patch(
            p,
            size,
            vec2(0., 1490.) / DIM,
            vec2(1000., 500.) / DIM,
            [1.; 4],
        );
        let project = |v| p + map_point(v) * size;
        self.text(
            p + vec2(width * 0.755, size.y * 0.127),
            0,
            10.,
            "NO DATA",
            1.35,
            [0.65, 0.74, 0.67, 0.88],
        );
        for s in w.route.windows(2) {
            self.line(project(s[0]), project(s[1]), 2., [0.31, 0.73, 0.91, 1.])
        }
        for (i, stop) in j.stops.iter().enumerate() {
            let center = project(stop.camera.eye.xz());
            let offset = [
                (0., 20.),
                (0., 20.),
                (9., -21.),
                (0., -20.),
                (0., 22.),
                (-15., -26.),
                (15., 22.),
            ][i];
            let button = center + vec2(offset.0, offset.1);
            self.buttons.push((
                button - Vec2::splat(15.),
                button + Vec2::splat(15.),
                Click::Jump(i),
            ));
            self.line(center, button, 1.6, PAPER);
            self.rect(center - Vec2::splat(2.), Vec2::splat(4.), PAPER);
            self.rect(
                button - Vec2::splat(10.),
                Vec2::splat(20.),
                if i == j.index { GOLD } else { PAPER },
            );
            self.text(
                button + vec2(-4., 5.),
                0,
                14.,
                &(i + 1).to_string(),
                0.,
                INK,
            );
        }
        let at = project(j.camera.eye.xz());
        let dir = vec2(j.camera.yaw.sin(), -j.camera.yaw.cos());
        for sign in [-1., 1.] {
            let b = at - dir * 5. + dir.perp() * sign * 6.;
            self.line(at + dir * 9., b, 5., INK);
            self.line(at + dir * 9., b, 2.7, GOLD);
        }
        self.text(
            p + vec2(0., size.y + 35.),
            2,
            14.,
            "Click a stop or press 1 – 7.    M to close.",
            0.,
            PAPER,
        );
        self.text(
            p + vec2(width - 179., size.y + 35.),
            2,
            13.,
            "Simulation only · not a trail map",
            0.,
            MINT,
        );
    }
}

pub struct Presenter {
    pass: g::RenderPipeline,
    sheet: Sheet,
    atlas: g::TextureView,
    bind: g::BindGroup,
    layout: g::BindGroupLayout,
    buf: g::Buffer,
    sampler: g::Sampler,
}
impl Presenter {
    pub fn new(gpu: &Gpu, world: &World, scene: &g::TextureView, format: g::TextureFormat) -> Self {
        let (sheet, image) = atlas(world);
        let atlas = gpu.image("Field notes", image, true, false);
        let d = &gpu.device;
        let layout = layout(d, &[image_type(), image_type(), sampler_type()]);
        let sampler = sampler(d, false);
        let bind = gpu.binding(
            &layout,
            &[
                g::BindingResource::TextureView(scene),
                g::BindingResource::TextureView(&atlas),
                g::BindingResource::Sampler(&sampler),
            ],
        );
        let shader = d.create_shader_module(g::include_wgsl!("overlay.wgsl"));
        let pipeline_layout = d.create_pipeline_layout(&g::PipelineLayoutDescriptor {
            label: None,
            bind_group_layouts: &[&layout],
            push_constant_ranges: &[],
        });
        let vertex = g::VertexBufferLayout {
            array_stride: std::mem::size_of::<Ink>() as u64,
            step_mode: g::VertexStepMode::Vertex,
            attributes: &g::vertex_attr_array![0=>Float32x2,1=>Float32x2,2=>Float32x4],
        };
        let pass = d.create_render_pipeline(&g::RenderPipelineDescriptor {
            label: Some("Field notes"),
            layout: Some(&pipeline_layout),
            vertex: g::VertexState {
                module: &shader,
                entry_point: Some("vs"),
                buffers: &[vertex],
                compilation_options: Default::default(),
            },
            primitive: Default::default(),
            depth_stencil: None,
            multisample: Default::default(),
            fragment: Some(g::FragmentState {
                module: &shader,
                entry_point: Some("fs"),
                targets: &[Some(g::ColorTargetState {
                    format,
                    blend: Some(g::BlendState::ALPHA_BLENDING),
                    write_mask: g::ColorWrites::ALL,
                })],
                compilation_options: Default::default(),
            }),
            multiview: None,
            cache: None,
        });
        let buf = d.create_buffer(&g::BufferDescriptor {
            label: Some("Screen text"),
            size: 1 << 20,
            usage: g::BufferUsages::VERTEX | g::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        Self {
            pass,
            sheet,
            atlas,
            bind,
            layout,
            buf,
            sampler,
        }
    }
    pub fn button_center(&self, i: usize) -> Vec2 {
        let (a, b, _) = self.sheet.buttons[i];
        (a + b) * 0.5 / self.sheet.size
    }
    pub fn click(&self, pos: Vec2, size: Vec2) -> Option<Click> {
        let p = pos / size * self.sheet.size;
        self.sheet
            .buttons
            .iter()
            .find_map(|(a, b, c)| (p.cmpge(*a).all() && p.cmple(*b).all()).then_some(*c))
    }
    pub fn resize(&mut self, gpu: &Gpu, scene: &g::TextureView) {
        self.bind = gpu.binding(
            &self.layout,
            &[
                g::BindingResource::TextureView(scene),
                g::BindingResource::TextureView(&self.atlas),
                g::BindingResource::Sampler(&self.sampler),
            ],
        );
    }
    #[allow(
        clippy::too_many_arguments,
        reason = "The overlay reads current camera and player state without owning the simulation"
    )]
    pub fn draw(
        &mut self,
        gpu: &Gpu,
        cmd: &mut g::CommandEncoder,
        to: &g::TextureView,
        size: Vec2,
        world: &World,
        j: &Journey,
        o: &Options,
        graphics: &Graphics,
    ) {
        let scale = (size.x / 1120.)
            .clamp(0.95, 1.25)
            .min(size.x / 670.)
            .min(size.y / 470.);
        self.sheet.size = size / scale;
        self.sheet.compose(world, j, o, graphics);
        let data = bytemuck::cast_slice(&self.sheet.batch);
        gpu.queue.write_buffer(&self.buf, 0, data);
        let mut pass = cmd.begin_render_pass(&g::RenderPassDescriptor {
            label: Some("Screen"),
            color_attachments: &[Some(g::RenderPassColorAttachment {
                view: to,
                resolve_target: None,
                ops: g::Operations {
                    load: g::LoadOp::Clear(g::Color::BLACK),
                    store: g::StoreOp::Store,
                },
            })],
            depth_stencil_attachment: None,
            timestamp_writes: None,
            occlusion_query_set: None,
        });
        pass.set_pipeline(&self.pass);
        pass.set_bind_group(0, &self.bind, &[]);
        pass.set_vertex_buffer(0, self.buf.slice(..));
        pass.draw(0..self.sheet.batch.len() as u32, 0..1);
    }
}
