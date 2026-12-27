use crate::{
    camera::Camera,
    flora::{Instance, Plants},
    ground::*,
    mesh::{Patch, Terrain, Vertex},
};
use bytemuck::{bytes_of, cast_slice, Pod, Zeroable};
use glam::{vec3, Mat4, Vec3, Vec3Swizzles};
use image::{Rgba, RgbaImage};
use std::{fs, mem::size_of};
use wgpu::{self as g, util::DeviceExt};
const DEPTH: g::TextureFormat = g::TextureFormat::Depth32Float;
pub const COLOR: g::TextureFormat = g::TextureFormat::Bgra8UnormSrgb;
pub const SAMPLES: u32 = 4;

// A two-by-two box filter for the texture pyramid. Weight transparent
// leaves by alpha to avoid dark borders around the silhouettes.
fn downsample(image: &RgbaImage, alpha: bool) -> RgbaImage {
    let (width, height) = image.dimensions();
    if width % 2 != 0 || height % 2 != 0 {
        return image::imageops::resize(
            image,
            width / 2,
            height / 2,
            image::imageops::FilterType::Triangle,
        );
    }
    RgbaImage::from_fn(width / 2, height / 2, |x, y| {
        let pixels = [(0, 0), (1, 0), (0, 1), (1, 1)]
            .map(|(dx, dy)| image.get_pixel(x * 2 + dx, y * 2 + dy));
        let sum = |k: usize| pixels.iter().map(|p| p[k] as u32).sum::<u32>();
        let a = sum(3);
        let color = |k: usize| {
            if alpha && a > 0 {
                ((pixels
                    .iter()
                    .map(|p| p[k] as u32 * p[3] as u32)
                    .sum::<u32>()
                    + a / 2)
                    / a) as u8
            } else {
                ((sum(k) + 2) / 4) as u8
            }
        };
        Rgba([color(0), color(1), color(2), ((a + 2) / 4) as u8])
    })
}
pub struct Gpu {
    pub device: g::Device,
    pub queue: g::Queue,
    pub adapter: g::Adapter,
}
impl Gpu {
    pub fn new(instance: &g::Instance, surface: Option<&g::Surface>) -> Self {
        let adapter = pollster::block_on(instance.request_adapter(&g::RequestAdapterOptions {
            compatible_surface: surface,
            power_preference: g::PowerPreference::HighPerformance,
            ..Default::default()
        }))
        .expect("A hardware adapter is required. Run outside the macOS command sandbox.");
        println!("{:?}", adapter.get_info());
        let features = adapter.features() & g::Features::TIMESTAMP_QUERY;
        let (device, queue) = pollster::block_on(adapter.request_device(
            &g::DeviceDescriptor {
                required_features: features,
                ..Default::default()
            },
            None,
        ))
        .expect("GPU device");
        Self {
            device,
            queue,
            adapter,
        }
    }
    pub fn upload(&self, label: &str, data: &[u8], kind: g::BufferUsages) -> g::Buffer {
        self.device
            .create_buffer_init(&g::util::BufferInitDescriptor {
                label: Some(label),
                contents: data,
                usage: kind,
            })
    }
    pub fn image(&self, label: &str, mut im: RgbaImage, srgb: bool, mips: bool) -> g::TextureView {
        let (width, height) = im.dimensions();
        let transparent = label.contains("atlas") || label.contains("leaves");
        let levels = if mips {
            width.min(height).ilog2() + 1
        } else {
            1
        };
        let tex = self.device.create_texture(&g::TextureDescriptor {
            label: Some(label),
            size: g::Extent3d {
                width,
                height,
                depth_or_array_layers: 1,
            },
            mip_level_count: levels,
            sample_count: 1,
            dimension: g::TextureDimension::D2,
            format: if srgb {
                g::TextureFormat::Rgba8UnormSrgb
            } else {
                g::TextureFormat::Rgba8Unorm
            },
            usage: g::TextureUsages::TEXTURE_BINDING | g::TextureUsages::COPY_DST,
            view_formats: &[],
        });
        for mip_level in 0..levels {
            let (width, height) = im.dimensions();
            self.queue.write_texture(
                g::TexelCopyTextureInfo {
                    texture: &tex,
                    mip_level,
                    origin: g::Origin3d::ZERO,
                    aspect: g::TextureAspect::All,
                },
                &im,
                g::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(width * 4),
                    rows_per_image: Some(height),
                },
                g::Extent3d {
                    width,
                    height,
                    depth_or_array_layers: 1,
                },
            );
            if mip_level + 1 < levels {
                im = downsample(&im, transparent);
            }
        }
        tex.create_view(&Default::default())
    }
    fn target(
        &self,
        label: &str,
        width: u32,
        height: u32,
        format: g::TextureFormat,
        samples: u32,
    ) -> g::TextureView {
        let mut usage = g::TextureUsages::RENDER_ATTACHMENT;
        if samples == 1 {
            usage |= g::TextureUsages::TEXTURE_BINDING;
        }
        self.device
            .create_texture(&g::TextureDescriptor {
                label: Some(label),
                size: g::Extent3d {
                    width,
                    height,
                    depth_or_array_layers: 1,
                },
                mip_level_count: 1,
                sample_count: samples,
                dimension: g::TextureDimension::D2,
                format,
                usage,
                view_formats: &[],
            })
            .create_view(&Default::default())
    }
    pub fn output(&self, width: u32, height: u32) -> g::Texture {
        self.device.create_texture(&g::TextureDescriptor {
            label: Some("Valley"),
            size: g::Extent3d {
                width,
                height,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: g::TextureDimension::D2,
            format: COLOR,
            usage: g::TextureUsages::RENDER_ATTACHMENT
                | g::TextureUsages::COPY_SRC
                | g::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
        })
    }
    pub fn binding(
        &self,
        layout: &g::BindGroupLayout,
        resources: &[g::BindingResource],
    ) -> g::BindGroup {
        self.device.create_bind_group(&g::BindGroupDescriptor {
            label: None,
            layout,
            entries: &resources
                .iter()
                .enumerate()
                .map(|(k, item)| g::BindGroupEntry {
                    binding: k as u32,
                    resource: item.clone(),
                })
                .collect::<Vec<_>>(),
        })
    }
}
pub fn layout(device: &g::Device, bindings: &[g::BindingType]) -> g::BindGroupLayout {
    device.create_bind_group_layout(&g::BindGroupLayoutDescriptor {
        label: None,
        entries: &bindings
            .iter()
            .enumerate()
            .map(|(i, ty)| g::BindGroupLayoutEntry {
                binding: i as u32,
                ty: *ty,
                visibility: g::ShaderStages::VERTEX_FRAGMENT,
                count: None,
            })
            .collect::<Vec<_>>(),
    })
}
pub fn buffer_type() -> g::BindingType {
    g::BindingType::Buffer {
        ty: g::BufferBindingType::Uniform,
        has_dynamic_offset: false,
        min_binding_size: None,
    }
}
pub fn image_type() -> g::BindingType {
    g::BindingType::Texture {
        sample_type: g::TextureSampleType::Float { filterable: true },
        view_dimension: g::TextureViewDimension::D2,
        multisampled: false,
    }
}
pub fn sampler_type() -> g::BindingType {
    g::BindingType::Sampler(g::SamplerBindingType::Filtering)
}
pub fn sampler(d: &g::Device, repeat: bool) -> g::Sampler {
    let mode = if repeat {
        g::AddressMode::Repeat
    } else {
        g::AddressMode::ClampToEdge
    };
    d.create_sampler(&g::SamplerDescriptor {
        address_mode_u: mode,
        address_mode_v: mode,
        mag_filter: g::FilterMode::Linear,
        min_filter: g::FilterMode::Linear,
        mipmap_filter: g::FilterMode::Linear,
        ..Default::default()
    })
}
fn noise() -> RgbaImage {
    const N: u32 = 512;
    let mut seed = 6142u32;
    let mut sample = || {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        (seed >> 16) as f32 / 65535.
    };
    let grid: Vec<f32> = (0..N * N).map(|_| sample()).collect();
    RgbaImage::from_fn(N, N, |x, y| {
        let layer = |size: u32| {
            let unit = N / size;
            let a = x / unit;
            let b = y / unit;
            let t = smooth(0., unit as f32, (x % unit) as f32);
            let v = smooth(0., unit as f32, (y % unit) as f32);
            let at = |x: u32, y: u32| grid[((x % size) + (y % size) * N) as usize];
            mix(
                mix(at(a, b), at(a + 1, b), t),
                mix(at(a, b + 1), at(a + 1, b + 1), t),
                v,
            )
        };
        let to_byte = |x: f32| (x * 255.) as u8;
        let broad = layer(8) * 0.54
            + layer(16) * 0.24
            + layer(32) * 0.13
            + layer(64) * 0.06
            + layer(128) * 0.03;
        let mid = layer(32) * 0.58 + layer(64) * 0.26 + layer(128) * 0.16;
        Rgba([
            to_byte(broad),
            to_byte(mid),
            to_byte(layer(128) * 0.6 + layer(256) * 0.4),
            255,
        ])
    })
}
#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct Frame {
    vp: [[f32; 4]; 4],
    light: [[f32; 4]; 4],
    eye_time: [f32; 4],
    sun_plane: [f32; 4],
    forward: [f32; 4],
    right: [f32; 4],
    up: [f32; 4],
    field: [f32; 4],
    viewport: [f32; 4],
}
struct Pipelines {
    sky: g::RenderPipeline,
    land: g::RenderPipeline,
    water: g::RenderPipeline,
    plants: g::RenderPipeline,
    shadow: g::RenderPipeline,
    reflection: g::RenderPipeline,
    sky_reflection: g::RenderPipeline,
}
impl Pipelines {
    fn new(
        d: &g::Device,
        scene: &g::BindGroupLayout,
        shadow: &g::BindGroupLayout,
        mirror: &g::BindGroupLayout,
    ) -> Self {
        let module = d.create_shader_module(g::ShaderModuleDescriptor {
            label: Some("valley.wgsl"),
            source: g::ShaderSource::Wgsl(fs::read_to_string("src/valley.wgsl").unwrap().into()),
        });
        let vertex = g::VertexBufferLayout {
            array_stride: size_of::<Vertex>() as u64,
            step_mode: g::VertexStepMode::Vertex,
            attributes: &g::vertex_attr_array![0=>Float32x3,1=>Float32x3,2=>Float32x3,3=>Float32x2,4=>Float32],
        };
        let instance = g::VertexBufferLayout {
            array_stride: size_of::<Instance>() as u64,
            step_mode: g::VertexStepMode::Instance,
            attributes: &g::vertex_attr_array![5=>Float32x4,6=>Float32x4],
        };
        let make = |vs: &str,
                    fs: &str,
                    bindings: &[&g::BindGroupLayout],
                    samples: u32,
                    buffers: &[g::VertexBufferLayout]| {
            let pipeline_layout = d.create_pipeline_layout(&g::PipelineLayoutDescriptor {
                label: Some(vs),
                bind_group_layouts: bindings,
                push_constant_ranges: &[],
            });
            let targets = [Some(g::ColorTargetState {
                format: COLOR,
                blend: None,
                write_mask: g::ColorWrites::ALL,
            })];
            let depth_pass = vs == "shadow_vs";
            d.create_render_pipeline(&g::RenderPipelineDescriptor {
                label: Some(vs),
                layout: Some(&pipeline_layout),
                vertex: g::VertexState {
                    module: &module,
                    entry_point: Some(vs),
                    buffers,
                    compilation_options: Default::default(),
                },
                primitive: g::PrimitiveState {
                    cull_mode: None,
                    ..Default::default()
                },
                depth_stencil: Some(g::DepthStencilState {
                    format: DEPTH,
                    depth_write_enabled: !vs.starts_with("sky"),
                    depth_compare: g::CompareFunction::LessEqual,
                    stencil: Default::default(),
                    bias: Default::default(),
                }),
                multisample: g::MultisampleState {
                    count: samples,
                    alpha_to_coverage_enabled: vs == "plant_vs",
                    ..Default::default()
                },
                fragment: Some(g::FragmentState {
                    module: &module,
                    entry_point: Some(fs),
                    targets: if depth_pass { &[] } else { &targets },
                    compilation_options: Default::default(),
                }),
                multiview: None,
                cache: None,
            })
        };
        let geometry = [vertex.clone()];
        let plants = [vertex, instance];
        Self {
            sky: make("sky_vs", "sky_fs", &[scene], SAMPLES, &[]),
            land: make(
                "ground_vs",
                "ground_fs",
                &[scene, shadow],
                SAMPLES,
                &geometry,
            ),
            water: make(
                "water_vs",
                "water_fs",
                &[scene, shadow, mirror],
                SAMPLES,
                &geometry,
            ),
            plants: make("plant_vs", "plant_fs", &[scene, shadow], SAMPLES, &plants),
            shadow: make("shadow_vs", "shadow_fs", &[scene], 1, &plants),
            reflection: make("reflect_vs", "reflect_fs", &[scene], 1, &geometry),
            sky_reflection: make("sky_reflect_vs", "sky_fs", &[scene], 1, &[]),
        }
    }
}
struct Targets {
    width: u32,
    height: u32,
    depth: g::TextureView,
    color: g::TextureView,
    mirror: g::TextureView,
    mirror_depth: g::TextureView,
    reflected: g::BindGroup,
}
impl Targets {
    fn new(gpu: &Gpu, layout: &g::BindGroupLayout, width: u32, height: u32) -> Self {
        let depth = gpu.target("Terrain depth", width, height, DEPTH, SAMPLES);
        let color = gpu.target("MSAA", width, height, COLOR, SAMPLES);
        let w = (width / 2).max(1);
        let h = (height / 2).max(1);
        let mirror = gpu.target("Lake", w, h, COLOR, 1);
        let mirror_depth = gpu.target("Lake depth", w, h, DEPTH, 1);
        let reflected = gpu.binding(layout, &[g::BindingResource::TextureView(&mirror)]);
        Self {
            width,
            height,
            depth,
            color,
            mirror,
            mirror_depth,
            reflected,
        }
    }
}
pub struct Graphics {
    patches: Vec<Patch>,
    land_v: g::Buffer,
    land_i: g::Buffer,
    models_v: g::Buffer,
    models_i: g::Buffer,
    roots: g::Buffer,
    uniform: g::Buffer,
    pipelines: Pipelines,
    scene: g::BindGroup,
    shadow: g::TextureView,
    light: g::BindGroup,
    mirror: g::BindGroupLayout,
    targets: Targets,
    plants: Plants,
    pub vegetation: bool,
    pub wind: bool,
    pub triangles: u64,
    pub calls: u32,
}
impl Graphics {
    pub fn new(gpu: &Gpu, w: &World, width: u32, height: u32) -> Self {
        use g::{BindingResource as R, BufferUsages as U};
        let d = &gpu.device;
        let scene = layout(
            d,
            &[
                buffer_type(),
                sampler_type(),
                sampler_type(),
                image_type(),
                image_type(),
                image_type(),
                image_type(),
                image_type(),
                image_type(),
                image_type(),
                image_type(),
                image_type(),
                image_type(),
                image_type(),
            ],
        );
        let shadows = layout(
            d,
            &[
                g::BindingType::Texture {
                    sample_type: g::TextureSampleType::Depth,
                    view_dimension: g::TextureViewDimension::D2,
                    multisampled: false,
                },
                g::BindingType::Sampler(g::SamplerBindingType::Comparison),
            ],
        );
        let mirror = layout(d, &[image_type()]);
        let pipelines = Pipelines::new(d, &scene, &shadows, &mirror);
        let uniform = gpu.upload(
            "Daylight",
            bytes_of(&Frame::zeroed()),
            U::UNIFORM | U::COPY_DST,
        );
        let linear = sampler(d, false);
        let repeat = sampler(d, true);
        let data = "cache/flight/data/";
        let texture = |p: &str| {
            gpu.image(
                p,
                image::open(p)
                    .unwrap_or_else(|e| panic!("{p} {e}"))
                    .into_rgba8(),
                true,
                true,
            )
        };
        let plants = Plants::new(w);
        let images = [
            texture(&format!("{data}aerial.webp")),
            texture("cache/flight/llaviucu/valley.webp"),
            gpu.image("Noise", noise(), false, true),
            texture(&format!("{data}polylepis/bark.webp")),
            texture(&format!("{data}polylepis/moss.webp")),
            texture(&format!("{data}polylepis/leaves.webp")),
            texture("cache/plant-atlas.png"),
            gpu.image("Woodland contact", plants.shade(), false, true),
            texture("cache/flight/llaviucu/erratic.webp"),
            texture("cache/flight/llaviucu/streambed.webp"),
            gpu.image(
                "Expedition hillside turf",
                RgbaImage::from_raw(384, 384, fs::read("cache/turf.rgba").unwrap()).unwrap(),
                true,
                true,
            ),
        ];
        let mut resources = vec![
            uniform.as_entire_binding(),
            R::Sampler(&linear),
            R::Sampler(&repeat),
        ];
        resources.extend(images.iter().map(R::TextureView));
        let scene = gpu.binding(&scene, &resources);
        let shadow = gpu.target("Near canopy", 1536, 1536, DEPTH, 1);
        let cmp = d.create_sampler(&g::SamplerDescriptor {
            compare: Some(g::CompareFunction::LessEqual),
            mag_filter: g::FilterMode::Linear,
            min_filter: g::FilterMode::Linear,
            ..Default::default()
        });
        let light = gpu.binding(&shadows, &[R::TextureView(&shadow), R::Sampler(&cmp)]);
        let targets = Targets::new(gpu, &mirror, width, height);
        let Terrain {
            vertices,
            indices,
            patches,
        } = Terrain::build(w);
        let land_v = gpu.upload("Ground", cast_slice(&vertices), U::VERTEX);
        drop(vertices);
        let land_i = gpu.upload("Faces", cast_slice(&indices), U::INDEX);
        drop(indices);
        let models_v = gpu.upload(
            "Plants",
            &fs::read("cache/vertices.f32").unwrap(),
            U::VERTEX,
        );
        let models_i = gpu.upload(
            "Plant indices",
            &fs::read("cache/indices.u32").unwrap(),
            U::INDEX,
        );
        let roots = d.create_buffer(&g::BufferDescriptor {
            label: Some("Instances"),
            size: 16 << 20,
            usage: U::VERTEX | U::COPY_DST,
            mapped_at_creation: false,
        });
        Self {
            patches,
            land_v,
            land_i,
            models_v,
            models_i,
            roots,
            uniform,
            pipelines,
            scene,
            shadow,
            light,
            mirror,
            targets,
            plants,
            vegetation: true,
            wind: true,
            triangles: 0,
            calls: 0,
        }
    }
    pub fn resize(&mut self, gpu: &Gpu, width: u32, height: u32) {
        if (self.targets.width, self.targets.height) != (width, height) {
            self.targets = Targets::new(gpu, &self.mirror, width, height);
        }
    }
    #[allow(
        clippy::too_many_arguments,
        reason = "Render inputs are borrowed for one encoder, including an optional timestamp query"
    )]
    pub fn encode(
        &mut self,
        gpu: &Gpu,
        world: &World,
        c: &Camera,
        time: f32,
        target: &g::TextureView,
        cmd: &mut g::CommandEncoder,
        timer: Option<&g::QuerySet>,
    ) {
        let t = &self.targets;
        let (width, height) = (t.width as f32, t.height as f32);
        let aspect = width / height;
        let forward = c.direction();
        let right = forward.cross(Vec3::Y).normalize();
        let up = right.cross(forward);
        let tan = (0.5 * c.fov.to_radians()).tan();
        let plane = world.nearest_plane(c.eye.x);
        let sun = vec3(-0.76, 0.57, -0.38).normalize();
        let shadow_origin = c.eye;
        let light = Mat4::orthographic_rh(-38., 38., -38., 38., 0.1, 220.)
            * Mat4::look_to_rh(shadow_origin + sun * 100., -sun, Vec3::Y);
        let shadows = self.vegetation && c.eye.y - world.floor(c.eye.xz()) < 48.;
        let frame = Frame {
            vp: c.matrix(aspect).to_cols_array_2d(),
            light: light.to_cols_array_2d(),
            eye_time: c.eye.extend(time).to_array(),
            sun_plane: sun.extend(plane).to_array(),
            forward: forward.extend(0.).to_array(),
            right: (right * tan * aspect).extend(0.).to_array(),
            up: (up * tan).extend(0.).to_array(),
            field: [
                world.origin.x,
                world.origin.y,
                1. / world.scale.x,
                1. / world.scale.y,
            ],
            viewport: [
                1. / width,
                1. / height,
                u8::from(shadows) as f32,
                if self.vegetation {
                    u8::from(self.wind) as f32
                } else {
                    -1.
                },
            ],
        };
        gpu.queue.write_buffer(&self.uniform, 0, bytes_of(&frame));
        self.plants.prepare(world, c, aspect, self.vegetation);
        if !self.plants.instances.is_empty() {
            gpu.queue
                .write_buffer(&self.roots, 0, cast_slice(&self.plants.instances));
        }
        let pipeline = &self.pipelines;
        let times = |first, last| {
            timer.map(|qs| g::RenderPassTimestampWrites {
                query_set: qs,
                beginning_of_pass_write_index: first,
                end_of_pass_write_index: last,
            })
        };
        let depth = |view| {
            Some(g::RenderPassDepthStencilAttachment {
                view,
                depth_ops: Some(g::Operations {
                    load: g::LoadOp::Clear(1.),
                    store: g::StoreOp::Store,
                }),
                stencil_ops: None,
            })
        };
        let mut calls = 0u32;
        let mut tris = 0u64;
        {
            let mut pass = cmd.begin_render_pass(&g::RenderPassDescriptor {
                label: Some("Tree shadows"),
                color_attachments: &[],
                depth_stencil_attachment: depth(&self.shadow),
                timestamp_writes: times(Some(0), None),
                occlusion_query_set: None,
            });
            if shadows {
                pass.set_pipeline(&pipeline.shadow);
                pass.set_bind_group(0, &self.scene, &[]);
                pass.set_vertex_buffer(0, self.models_v.slice(..));
                pass.set_vertex_buffer(1, self.roots.slice(..));
                pass.set_index_buffer(self.models_i.slice(..), g::IndexFormat::Uint32);
                for draw in &self.plants.draws {
                    if draw.shadow {
                        pass.draw_indexed(draw.mesh.clone(), 0, draw.instances.clone());
                        calls += 1;
                        tris += (draw.mesh.len() / 3 * draw.instances.len()) as u64;
                    }
                }
            }
        }
        let band = |patch: &Patch| usize::from(patch.center.distance_squared(c.eye) > 365. * 365.);
        let visible = |patch: &Patch, mirror: bool| {
            let mut delta = patch.center - c.eye;
            if mirror {
                delta.y = 2. * plane - patch.center.y - c.eye.y
            }
            let z = forward.dot(delta);
            let r = patch.radius;
            z + r > 0.
                && z - r
                    < if mirror {
                        3600.
                    } else if c.eye.x > 9700. {
                        4100.
                    } else {
                        6700.
                    }
                && delta.dot(right).abs()
                    < z * tan * aspect + r * (1. + (tan * aspect).powi(2)).sqrt()
                && delta.dot(up).abs() < z * tan + r * (1. + tan * tan).sqrt()
        };
        {
            let mut pass = cmd.begin_render_pass(&g::RenderPassDescriptor {
                label: Some("Planar reflection"),
                color_attachments: &[Some(g::RenderPassColorAttachment {
                    view: &t.mirror,
                    resolve_target: None,
                    ops: g::Operations {
                        load: g::LoadOp::Clear(g::Color::BLACK),
                        store: g::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: depth(&t.mirror_depth),
                timestamp_writes: None,
                occlusion_query_set: None,
            });
            pass.set_pipeline(&pipeline.sky_reflection);
            pass.set_bind_group(0, &self.scene, &[]);
            pass.draw(0..3, 0..1);
            calls += 1;
            tris += 1;
            let (lake_center, radius) = if c.eye.x > 9000. {
                (vec3(11547., plane, 4740.), 385.)
            } else {
                (vec3(6620., plane, 3310.), 1070.)
            };
            if c.eye.y >= plane
                && forward.dot(lake_center - c.eye) > -radius
                && c.eye.distance(lake_center) < radius + 1510.
            {
                pass.set_pipeline(&pipeline.reflection);
                pass.set_vertex_buffer(0, self.land_v.slice(..));
                pass.set_index_buffer(self.land_i.slice(..), g::IndexFormat::Uint32);
                for patch in &self.patches {
                    if patch.center.y + patch.radius > plane && visible(patch, true) {
                        pass.draw_indexed(patch.land[1].clone(), 0, 0..1);
                        calls += 1;
                        tris += (patch.land[1].len() / 3) as u64;
                    }
                }
            }
        }
        {
            let mut pass = cmd.begin_render_pass(&g::RenderPassDescriptor {
                label: Some("Valley"),
                color_attachments: &[Some(g::RenderPassColorAttachment {
                    view: &t.color,
                    resolve_target: Some(target),
                    ops: g::Operations {
                        load: g::LoadOp::Clear(g::Color::BLACK),
                        store: g::StoreOp::Discard,
                    },
                })],
                depth_stencil_attachment: depth(&t.depth),
                timestamp_writes: times(None, Some(1)),
                occlusion_query_set: None,
            });
            pass.set_pipeline(&pipeline.sky);
            pass.set_bind_group(0, &self.scene, &[]);
            pass.draw(0..3, 0..1);
            calls += 1;
            tris += 1;
            pass.set_pipeline(&pipeline.land);
            pass.set_bind_group(1, &self.light, &[]);
            pass.set_vertex_buffer(0, self.land_v.slice(..));
            pass.set_index_buffer(self.land_i.slice(..), g::IndexFormat::Uint32);
            for patch in &self.patches {
                if visible(patch, false) {
                    let range = &patch.land[band(patch)];
                    pass.draw_indexed(range.clone(), 0, 0..1);
                    calls += 1;
                    tris += (range.len() / 3) as u64;
                }
            }
            pass.set_pipeline(&pipeline.water);
            pass.set_bind_group(2, &t.reflected, &[]);
            for patch in &self.patches {
                let range = &patch.water[band(patch)];
                if !range.is_empty() && visible(patch, false) {
                    pass.draw_indexed(range.clone(), 0, 0..1);
                    calls += 1;
                    tris += (range.len() / 3) as u64;
                }
            }
            if !self.plants.draws.is_empty() {
                pass.set_pipeline(&pipeline.plants);
                pass.set_vertex_buffer(0, self.models_v.slice(..));
                pass.set_vertex_buffer(1, self.roots.slice(..));
                pass.set_index_buffer(self.models_i.slice(..), g::IndexFormat::Uint32);
                for draw in &self.plants.draws {
                    pass.draw_indexed(draw.mesh.clone(), 0, draw.instances.clone());
                    calls += 1;
                    tris += (draw.mesh.len() / 3 * draw.instances.len()) as u64;
                }
            }
        }
        self.triangles = tris;
        self.calls = calls;
    }
}
