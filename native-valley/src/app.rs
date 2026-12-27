use crate::{
    camera::Journey,
    capture,
    graphics::*,
    ground::World,
    overlay::{Click, Options, Presenter},
};
use glam::{vec2, vec3, Vec2};
use std::{collections::HashSet, sync::Arc, time::Instant};
use wgpu as g;
use winit::{
    application::ApplicationHandler,
    dpi::{LogicalSize, PhysicalSize},
    event::{ElementState, MouseButton, MouseScrollDelta, WindowEvent},
    event_loop::{ActiveEventLoop, EventLoop},
    keyboard::{KeyCode as K, PhysicalKey},
    window::{Window, WindowId},
};

#[derive(Default)]
struct Controls {
    held: HashSet<K>,
    dragging: bool,
    cursor: Option<Vec2>,
    options: Options,
    notice_for: f32,
}
impl Controls {
    fn note(&mut self, s: &str) {
        self.options.notice = s.into();
        self.notice_for = 1.8
    }
    fn reset(&mut self) {
        self.held.clear();
        self.dragging = false;
        self.cursor = None
    }
    fn blocked(&self) -> bool {
        self.options.help || self.options.map
    }
    fn key(&mut self, key: K, down: bool, j: &mut Journey, w: &World, g: &mut Graphics) {
        if !down {
            self.held.remove(&key);
            return;
        }
        if !self.held.insert(key) {
            return;
        }
        let digits = [
            K::Digit1,
            K::Digit2,
            K::Digit3,
            K::Digit4,
            K::Digit5,
            K::Digit6,
            K::Digit7,
        ];
        if let Some(i) = digits.iter().position(|&k| k == key) {
            j.jump(i);
            self.options.map = false;
            self.options.help = false;
            self.options.notice.clear();
            return;
        }
        match key {
            K::Escape => {
                if self.blocked() {
                    self.options.map = false;
                    self.options.help = false
                } else if j.touring {
                    j.touring = false
                } else {
                    self.options.help = true
                }
            }
            K::Slash | K::F1 => {
                self.options.help = !self.options.help;
                self.options.map = false
            }
            K::KeyM => {
                self.options.map = !self.options.map;
                self.options.help = false
            }
            _ if self.blocked() => {}
            K::KeyH => self.options.hidden = !self.options.hidden,
            K::F3 | K::KeyP => self.options.stats = !self.options.stats,
            K::KeyT => {
                j.touring = false;
                j.camera.toggle(w);
            }
            K::KeyV => {
                g.vegetation = !g.vegetation;
                self.note(if g.vegetation {
                    "Vegetation on"
                } else {
                    "Vegetation off"
                })
            }
            K::KeyN => {
                g.wind = !g.wind;
                self.note(if g.wind { "Wind on" } else { "Wind off" })
            }
            K::Space => j.tour(w),
            K::Tab => j.jump(j.index + 1),
            K::KeyR => j.jump(j.index),
            _ => {}
        }
    }
    fn cursor(&mut self, p: Vec2, j: &mut Journey) {
        if let Some(q) = self.cursor.replace(p) {
            if self.dragging && !self.blocked() {
                j.touring = false;
                j.camera.turn((p.x - q.x) * 0.0045, (q.y - p.y) * 0.0045)
            }
        }
    }
    fn update(&mut self, dt: f32, j: &mut Journey, w: &World) {
        self.notice_for -= dt;
        if self.notice_for <= 0. {
            self.options.notice.clear()
        }
        if self.blocked() {
            return;
        }
        let held = |k| u8::from(self.held.contains(&k)) as f32;
        let yaw = held(K::ArrowRight) - held(K::ArrowLeft);
        let pitch = held(K::ArrowUp) - held(K::ArrowDown);
        let axis = vec3(
            held(K::KeyD) - held(K::KeyA),
            held(K::KeyE) - held(K::KeyQ),
            held(K::KeyW) - held(K::KeyS),
        );
        if axis != glam::Vec3::ZERO || yaw != 0. || pitch != 0. {
            j.touring = false;
            j.camera.turn(yaw * 1.47 * dt, pitch * dt);
            if axis != glam::Vec3::ZERO {
                j.camera
                    .advance(w, axis, held(K::ShiftLeft) + held(K::ShiftRight) > 0., dt);
            }
        }
        j.tick(w, dt);
    }
}

struct Player {
    window: Arc<Window>,
    surface: g::Surface<'static>,
    config: g::SurfaceConfiguration,
    gpu: Gpu,
    graphics: Graphics,
    screen: Presenter,
    view: g::TextureView,
    controls: Controls,
    journey: Journey,
    last: Instant,
    time: f32,
    stats: Instant,
    count: u32,
    frame: u32,
    paused: bool,
}
fn render_size(w: u32, h: u32) -> (u32, u32) {
    let ratio = (1_500_000. / (w as f32 * h as f32)).sqrt().min(1.);
    (
        ((w as f32 * ratio).round() as u32).max(1),
        ((h as f32 * ratio).round() as u32).max(1),
    )
}
impl Player {
    fn new(events: &ActiveEventLoop, w: &World) -> Self {
        let window = Arc::new(
            events
                .create_window(
                    Window::default_attributes()
                        .with_title("Llaviucu  ·  Preparing the valley…")
                        .with_inner_size(LogicalSize::new(1120, 720))
                        .with_min_inner_size(LogicalSize::new(660, 440)),
                )
                .unwrap(),
        );
        let instance = g::Instance::default();
        let surface = instance.create_surface(window.clone()).unwrap();
        let gpu = Gpu::new(&instance, Some(&surface));
        let PhysicalSize { width, height } = window.inner_size();
        let mut config = surface
            .get_default_config(&gpu.adapter, width, height)
            .expect("native surface");
        config.format = surface
            .get_capabilities(&gpu.adapter)
            .formats
            .into_iter()
            .find(g::TextureFormat::is_srgb)
            .expect("sRGB screen");
        config.present_mode = g::PresentMode::Fifo;
        surface.configure(&gpu.device, &config);
        let (rw, rh) = render_size(width, height);
        let graphics = Graphics::new(&gpu, w, rw, rh);
        let view = gpu.output(rw, rh).create_view(&Default::default());
        let screen = Presenter::new(&gpu, w, &view, config.format);
        window.set_title("Cajas Expedition   ·   Llaviucu — Mamamag");
        window.request_redraw();
        Self {
            window,
            surface,
            config,
            gpu,
            graphics,
            screen,
            view,
            controls: Default::default(),
            journey: Journey::new(w),
            last: Instant::now(),
            time: 10.,
            stats: Instant::now(),
            count: 0,
            frame: 0,
            paused: false,
        }
    }
    fn resize(&mut self, size: PhysicalSize<u32>) {
        if size.width == 0 || size.height == 0 {
            return;
        }
        self.config.width = size.width;
        self.config.height = size.height;
        self.surface.configure(&self.gpu.device, &self.config);
        let (w, h) = render_size(size.width, size.height);
        self.graphics.resize(&self.gpu, w, h);
        self.view = self.gpu.output(w, h).create_view(&Default::default());
        self.screen.resize(&self.gpu, &self.view);
        self.window.request_redraw();
    }
    fn key(&mut self, key: K, down: bool, w: &World) {
        self.controls
            .key(key, down, &mut self.journey, w, &mut self.graphics);
        self.window.request_redraw()
    }
    fn click(&mut self, w: &World) {
        let size = vec2(self.config.width as f32, self.config.height as f32)
            / self.window.scale_factor() as f32;
        let action = self
            .controls
            .cursor
            .and_then(|pos| self.screen.click(pos, size));
        if let Some(action) = action {
            let key = match action {
                Click::Next => K::Tab,
                Click::Tour => K::Space,
                Click::Map => K::KeyM,
                Click::Help => K::Slash,
                Click::Jump(i) => [
                    K::Digit1,
                    K::Digit2,
                    K::Digit3,
                    K::Digit4,
                    K::Digit5,
                    K::Digit6,
                    K::Digit7,
                ][i],
            };
            self.key(key, true, w);
            self.key(key, false, w);
        } else if self.controls.blocked() {
            self.key(K::Escape, true, w);
            self.key(K::Escape, false, w);
        } else {
            self.controls.dragging = true;
        }
    }
    fn redraw(&mut self, w: &World, events: &ActiveEventLoop, smoke: bool) {
        let now = Instant::now();
        let dt = if smoke {
            1. / 30.
        } else {
            now.duration_since(self.last).as_secs_f32().min(0.1)
        };
        self.last = now;
        if smoke {
            let key = match self.frame {
                3 => Some(K::Slash),
                4 => Some(K::Escape),
                5 => Some(K::KeyT),
                10 => Some(K::KeyV),
                11 => Some(K::KeyV),
                12 => Some(K::Tab),
                13 => Some(K::Space),
                18 => Some(K::KeyP),
                19 => Some(K::Digit7),
                20 => Some(K::KeyH),
                21 => Some(K::KeyM),
                22 => Some(K::Digit2),
                23 => Some(K::KeyH),
                24 => Some(K::KeyN),
                25 => Some(K::KeyR),
                _ => None,
            };
            if self.frame == 1 || self.frame == 2 {
                let a = if self.frame == 1 { 2 } else { 4 };
                let point = self.screen.button_center(a);
                self.controls.cursor = Some(
                    point * vec2(self.config.width as f32, self.config.height as f32)
                        / self.window.scale_factor() as f32,
                );
                self.click(w);
                if self.frame == 1 {
                    assert!(self.controls.options.map)
                } else {
                    assert_eq!(self.journey.index, 4)
                }
            }
            if let Some(k) = key {
                self.key(k, true, w);
                self.key(k, false, w);
            }
            if self.frame == 6 {
                self.key(K::KeyW, true, w);
                self.controls.dragging = true;
                self.controls.cursor(Vec2::ZERO, &mut self.journey);
                self.controls.cursor(vec2(45., 20.), &mut self.journey);
                self.controls.dragging = false;
            }
            if self.frame == 9 {
                self.key(K::KeyW, false, w);
                assert!(
                    self.journey
                        .camera
                        .eye
                        .distance(self.journey.stops[4].camera.eye)
                        > 3.
                );
                assert!(self.journey.camera.flying);
            }
            if self.frame == 14 {
                assert!(self.journey.touring && self.journey.index == 5);
            }
            if self.frame == 22 {
                assert_eq!(self.journey.index, 1);
                assert!(!self.controls.options.map);
            }
            if self.frame == 24 {
                assert!(!self.graphics.wind);
            }
            if self.frame == 18 {
                let _ = self.window.request_inner_size(LogicalSize::new(760, 510));
            }
        }
        self.controls.update(dt, &mut self.journey, w);
        if !self.controls.blocked() {
            self.time += dt;
        }
        let output = match self.surface.get_current_texture() {
            Ok(t) => t,
            Err(g::SurfaceError::Timeout) => {
                self.window.request_redraw();
                return;
            }
            Err(g::SurfaceError::OutOfMemory) => {
                events.exit();
                return;
            }
            Err(_) => {
                self.resize(self.window.inner_size());
                return;
            }
        };
        let to = output.texture.create_view(&Default::default());
        let mut cmd = self.gpu.device.create_command_encoder(&Default::default());
        self.graphics.encode(
            &self.gpu,
            w,
            &self.journey.camera,
            self.time,
            &self.view,
            &mut cmd,
            None,
        );
        let size = vec2(self.config.width as f32, self.config.height as f32)
            / self.window.scale_factor() as f32;
        self.screen.draw(
            &self.gpu,
            &mut cmd,
            &to,
            size,
            w,
            &self.journey,
            &self.controls.options,
            &self.graphics,
        );
        self.gpu.queue.submit([cmd.finish()]);
        self.window.pre_present_notify();
        output.present();
        if smoke && [0, 1, 2, 3, 19, 20, 21, 23].contains(&self.frame) {
            let test = self.gpu.output(size.x as u32, size.y as u32);
            let mut cmd = self.gpu.device.create_command_encoder(&Default::default());
            self.screen.draw(
                &self.gpu,
                &mut cmd,
                &test.create_view(&Default::default()),
                size,
                w,
                &self.journey,
                &self.controls.options,
                &self.graphics,
            );
            self.gpu.queue.submit([cmd.finish()]);
            let path = std::env::var_os("VALLEY_SMOKE_DIR")
                .map(std::path::PathBuf::from)
                .unwrap_or_else(|| {
                    if std::path::Path::new("Cargo.toml").exists() {
                        "runs/smoke".into()
                    } else {
                        std::env::temp_dir().join("llaviucu-smoke")
                    }
                });
            std::fs::create_dir_all(&path).unwrap();
            capture::png(
                &self.gpu,
                &test,
                &path.join(format!("frame-{}.png", self.frame)),
            );
        }
        self.count += 1;
        self.frame += 1;
        if self.stats.elapsed().as_secs_f32() >= 0.65 {
            self.controls.options.fps = self.count as f32 / self.stats.elapsed().as_secs_f32();
            self.stats = Instant::now();
            self.count = 0;
        }
        if smoke && self.frame > 26 {
            println!("Window and controls passed");
            events.exit();
            return;
        }
        if !self.paused && (!self.controls.blocked() || smoke) {
            self.window.request_redraw();
        }
    }
}

struct App {
    world: World,
    player: Option<Player>,
    smoke: bool,
}
impl ApplicationHandler for App {
    fn resumed(&mut self, events: &ActiveEventLoop) {
        if self.player.is_none() {
            self.player = Some(Player::new(events, &self.world))
        }
    }
    fn window_event(&mut self, ev: &ActiveEventLoop, _: WindowId, event: WindowEvent) {
        let Some(p) = self.player.as_mut() else {
            return;
        };
        match event {
            WindowEvent::CloseRequested => ev.exit(),
            WindowEvent::Resized(size) => p.resize(size),
            WindowEvent::Focused(false) => p.controls.reset(),
            WindowEvent::Occluded(hidden) => {
                p.paused = hidden && !self.smoke;
                if !p.paused {
                    p.window.request_redraw()
                }
            }
            WindowEvent::KeyboardInput { event, .. } => {
                if !event.repeat {
                    if let PhysicalKey::Code(key) = event.physical_key {
                        p.key(key, event.state == ElementState::Pressed, &self.world)
                    }
                }
            }
            WindowEvent::MouseInput {
                state,
                button: MouseButton::Left,
                ..
            } => {
                if state == ElementState::Pressed {
                    p.click(&self.world)
                } else {
                    p.controls.dragging = false
                }
            }
            WindowEvent::CursorMoved { position, .. } => {
                let logical = position.to_logical::<f32>(p.window.scale_factor());
                p.controls
                    .cursor(vec2(logical.x, logical.y), &mut p.journey);
            }
            WindowEvent::MouseWheel { delta, .. } if !p.controls.blocked() => {
                let f = match delta {
                    MouseScrollDelta::LineDelta(_, y) => y * 2.4,
                    MouseScrollDelta::PixelDelta(v) => v.y as f32 * 0.08,
                };
                p.journey.touring = false;
                p.journey.camera.fov = (p.journey.camera.fov - f).clamp(20., 86.);
            }
            WindowEvent::RedrawRequested => p.redraw(&self.world, ev, self.smoke),
            _ => {}
        }
    }
}
pub fn play(world: World, smoke: bool) {
    let events = EventLoop::new().unwrap();
    events
        .run_app(&mut App {
            world,
            player: None,
            smoke,
        })
        .unwrap();
}
