use crate::ground::*;
use glam::{vec2, vec3, Mat4, Vec2, Vec3, Vec3Swizzles};
use serde::Serialize;
use std::f32::consts::{PI, TAU};

#[derive(Clone, Copy, Serialize, Debug)]
pub struct Camera {
    #[serde(serialize_with = "as_array")]
    pub eye: Vec3,
    pub yaw: f32,
    pub pitch: f32,
    pub fov: f32,
    pub flying: bool,
}
fn as_array<S: serde::Serializer>(p: &Vec3, s: S) -> Result<S::Ok, S::Error> {
    p.to_array().serialize(s)
}
fn pos(p: Vec2, y: f32) -> Vec3 {
    vec3(p.x, y, p.y)
}
impl Camera {
    fn look(eye: Vec3, target: Vec3, fov: f32, flying: bool) -> Self {
        let d = (target - eye).normalize();
        Self {
            eye,
            yaw: d.x.atan2(-d.z),
            pitch: d.y.asin(),
            fov,
            flying,
        }
    }
    pub fn direction(&self) -> Vec3 {
        let (s, c) = self.pitch.sin_cos();
        vec3(self.yaw.sin() * c, s, -self.yaw.cos() * c)
    }
    pub fn matrix(&self, aspect: f32) -> Mat4 {
        Mat4::perspective_rh(self.fov.to_radians(), aspect, 0.12, 17000.)
            * Mat4::look_to_rh(self.eye, self.direction(), Vec3::Y)
    }
    pub fn turn(&mut self, yaw: f32, pitch: f32) {
        self.yaw = (self.yaw + yaw).rem_euclid(TAU);
        self.pitch = (self.pitch + pitch).clamp(-1.51, 1.48);
    }
    pub fn toggle(&mut self, w: &World) {
        self.flying = !self.flying;
        if self.flying {
            self.eye.y += 4.;
            self.pitch = self.pitch.min(-0.12)
        } else {
            let start = self.eye.xz();
            let mut landing = start;
            // Dropping to a walk over open water should leave the player
            // somewhere playable. Search for the nearest dry bank.
            if w.sample(start).edge < 0. {
                'bank: for radius in 1..=620 {
                    for spoke in 0..36 {
                        let (x, z) = (TAU * spoke as f32 / 36.).sin_cos();
                        let point = w.limit(start + vec2(x, z) * radius as f32);
                        if w.sample(point).edge > 0.55 {
                            landing = point;
                            self.yaw = (start.x - point.x).atan2(point.y - start.y);
                            break 'bank;
                        }
                    }
                }
            }
            self.eye = pos(landing, w.floor(landing) + 1.68);
            self.pitch = self.pitch.max(-0.20);
        }
    }
    pub fn advance(&mut self, w: &World, axis: Vec3, boost: bool, dt: f32) {
        let right = vec3(self.yaw.cos(), 0., self.yaw.sin());
        let ahead = if self.flying {
            self.direction()
        } else {
            vec3(right.z, 0., -right.x)
        };
        let vertical = if self.flying { axis.y } else { 0. };
        let v = (axis.x * right + vertical * Vec3::Y + axis.z * ahead).clamp_length_max(1.);
        if v == Vec3::ZERO {
            return;
        }
        let speed = match (self.flying, boost) {
            (true, true) => 135.,
            (true, false) => 34.,
            (false, true) => 6.5,
            _ => 2.65,
        };
        let d = v * speed * dt;
        let steps = (d.length() / 0.7).ceil().max(1.);
        for _ in 0..steps as u32 {
            let next = self.eye + d / steps;
            let p = w.limit(next.xz());
            let s = w.sample(p);
            if !self.flying && s.edge < -0.18 && w.sample(self.eye.xz()).edge > s.edge {
                break;
            }
            let floor = if s.edge < 0. { s.water.max(s.y) } else { s.y };
            self.eye = pos(
                p,
                if self.flying {
                    next.y.max(floor + 1.55).min(2800.)
                } else {
                    floor + 1.68
                },
            );
        }
    }
}
// A station is a camera bookmark, not a surveyed waypoint or hiking route.
#[derive(Serialize, Clone)]
pub struct Station {
    pub id: &'static str,
    pub title: &'static str,
    pub subtitle: &'static str,
    pub source: &'static str,
    pub camera: Camera,
}
pub fn stations(w: &World) -> Vec<Station> {
    let foot = |p: Vec2, h: f32| pos(p, w.floor(p) + h);
    let local = |x, z, h| foot(w.field(x, z), h);
    let shore = vec2(6442., 3492.);
    let upper = vec2(7811.54, 3305.05);
    let opening = vec2(7430., 3544.);
    let air = vec2(8994., 4345.);
    let forest = local(-86., 207., 1.62);
    let lake = vec2(11505., 4939.);
    vec![
        Station {
            id: "mamamag",
            title: "Laguna Mamamag",
            subtitle: "Taita Chugo",
            source: "expedition",
            camera: Camera::look(foot(opening, 156.), vec3(6580., 548., 3350.), 56., true),
        },
        Station {
            id: "reeds",
            title: "The reed beds",
            subtitle: "Mamamag shoreline",
            source: "expedition",
            camera: Camera::look(foot(shore, 1.68), vec3(6350., 550., 3270.), 60., false),
        },
        Station {
            id: "outlet",
            title: "Río Llaviucu",
            subtitle: "Upper outlet",
            source: "expedition",
            camera: Camera {
                eye: foot(upper, 1.85),
                yaw: 2.4153885,
                pitch: -0.14,
                fov: 65.,
                flying: false,
            },
        },
        Station {
            id: "valley",
            title: "The descent",
            subtitle: "Río Llaviucu valley",
            source: "expedition",
            camera: Camera::look(foot(air, 228.), vec3(9890., 205., 4600.), 58., true),
        },
        Station {
            id: "forest",
            title: "Montane forest",
            subtitle: "Sarar & Arrayán",
            source: "field",
            camera: Camera::look(forest, local(-84.6, 203.4, 1.33), 62., false),
        },
        Station {
            id: "bend",
            title: "The gravel bend",
            subtitle: "Llaviucu meadow",
            source: "field",
            camera: Camera::look(
                local(-155.7, 52.7, 1.27),
                local(-163.8, 46.9, 0.10),
                53.,
                false,
            ),
        },
        Station {
            id: "llaviucu",
            title: "Laguna Llaviucu",
            subtitle: "Lower valley",
            source: "field",
            camera: Camera::look(foot(lake, 83.), local(90., 30., 17.), 57., true),
        },
    ]
}

pub struct Journey {
    pub camera: Camera,
    pub stops: Vec<Station>,
    pub index: usize,
    pub touring: bool,
    start: Camera,
    elapsed: f32,
    arc: f32,
    duration: f32,
}
impl Journey {
    pub fn new(world: &World) -> Self {
        let stops = stations(world);
        let camera = stops[0].camera;
        Self {
            camera,
            stops,
            index: 0,
            touring: false,
            start: camera,
            elapsed: 0.,
            arc: 0.,
            duration: 1.,
        }
    }
    pub fn jump(&mut self, index: usize) {
        self.touring = false;
        self.index = index % self.stops.len();
        self.camera = self.stops[self.index].camera;
    }
    pub fn tour(&mut self, w: &World) {
        if self.touring {
            self.touring = false;
            return;
        }
        if self.index == self.stops.len() - 1 {
            self.jump(0)
        }
        self.start = self.camera;
        self.elapsed = 0.;
        self.touring = true;
        let a = self.start.eye;
        let b = self.stops[self.index + 1].camera.eye;
        self.duration = (a.distance(b) / 98. + 4.).clamp(7., 23.);
        self.arc = (a.distance(b) * 0.15).clamp(14., 260.);
        for i in 1..100 {
            let t = i as f32 / 100.;
            let p = a.lerp(b, t);
            let clear = 1.6 + smooth(0., 0.12, t) * smooth(1., 0.88, t) * 16.;
            self.arc = self
                .arc
                .max((w.floor(p.xz()) + clear - p.y) / (PI * t).sin());
        }
    }
    pub fn tick(&mut self, w: &World, dt: f32) {
        if !self.touring {
            return;
        }
        self.elapsed += dt;
        let t = smooth(0., 1., self.elapsed / self.duration);
        let b = self.stops[self.index + 1].camera;
        let a = self.start;
        let mut eye = a.eye.lerp(b.eye, t);
        eye.y += self.arc * (PI * t).sin();
        eye.y = eye.y.max(w.floor(eye.xz()) + 1.24);
        let bearing = if a.eye.xz().distance(b.eye.xz()) < 1. {
            b.yaw
        } else {
            Camera::look(a.eye, b.eye, 60., true).yaw
        };
        let turn = |x: f32, y: f32, t: f32| x + ((y - x + PI).rem_euclid(TAU) - PI) * t;
        let lead = smooth(0., 0.28, t);
        let land = smooth(0.60, 1., t);
        self.camera = Camera {
            eye,
            yaw: turn(turn(a.yaw, bearing, lead), b.yaw, land),
            pitch: mix(mix(a.pitch, -0.33, lead), b.pitch, land),
            fov: mix(a.fov, b.fov, t),
            flying: true,
        };
        if self.elapsed >= self.duration + 2.5 {
            self.jump(self.index + 1);
            if self.index + 1 < self.stops.len() {
                self.tour(w)
            }
        }
    }
}
