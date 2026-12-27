use crate::{camera::Camera, ground::*};
use bytemuck::{Pod, Zeroable};
use glam::{vec2, vec3, Vec2, Vec3Swizzles};
use serde::Deserialize;
use std::{
    collections::{BTreeMap, HashMap},
    f32::consts::TAU,
    ops::Range,
};

#[derive(Deserialize)]
struct Models {
    meshes: BTreeMap<String, [u32; 2]>,
}
#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub struct Instance {
    xyz_size: [f32; 4],
    turn_tone: [f32; 4],
}
impl Instance {
    fn new(p: Vec2, y: f32, size: f32, turn: f32, tone: f32, stretch: f32) -> Self {
        Self {
            xyz_size: [p.x, y, p.y, size],
            turn_tone: [turn.cos(), turn.sin(), tone, stretch],
        }
    }
    fn place(&self) -> Vec2 {
        vec2(self.xyz_size[0], self.xyz_size[2])
    }
}
fn random(a: i32, b: i32, salt: u32) -> f32 {
    let n = (a as u32)
        .wrapping_mul(374761393)
        .wrapping_add((b as u32).wrapping_mul(668265263))
        .wrapping_add(salt.wrapping_mul(33787943));
    let n = (n ^ (n >> 13)).wrapping_mul(1274126177);
    (n ^ (n >> 16)) as f32 * (1. / 4294967296.)
}
struct Tree {
    instance: Instance,
    near: usize,
    mid: usize,
    range: f32,
}
struct Stand {
    center: Vec2,
    range: f32,
    trees: Range<usize>,
}
struct Root {
    instance: Instance,
    id: usize,
    range: f32,
}
pub struct Draw {
    pub mesh: Range<u32>,
    pub instances: Range<u32>,
    pub shadow: bool,
}
pub struct Plants {
    ids: HashMap<String, usize>,
    ranges: Vec<Range<u32>>,
    groups: Vec<Vec<Instance>>,
    trees: Vec<Tree>,
    stands: Vec<Stand>,
    anchors: Vec<Root>,
    grass: BTreeMap<(usize, i32, i32), Vec<Root>>,
    center: Vec2,
    active: bool,
    pub instances: Vec<Instance>,
    pub draws: Vec<Draw>,
}
impl Plants {
    fn anchor(&mut self, id: &str, i: Instance, r: f32) {
        self.anchors.push(Root {
            instance: i,
            id: self.ids[id],
            range: r,
        })
    }
    fn tree(&mut self, w: &World, site: [f32; 5], tone: f32, range: f32) {
        let [x, z, h, turn, habit] = site;
        let p = vec2(x, z);
        let variant = habit as usize;
        let s = w.sample(p);
        if s.edge < 0.65 || s.trail < 0.84 {
            return;
        }
        let kind = ["high0", "high1", "high2", "lower0", "lower1"][variant];
        let branches = ["tree0", "tree1", "tree2", "branch0", "branch1"][variant];
        self.trees.push(Tree {
            instance: Instance::new(p, s.y - 0.08, h, turn, tone, 1.),
            near: self.ids[kind],
            mid: self.ids[branches],
            range,
        });
    }
    pub fn new(w: &World) -> Self {
        let models: Models = read("cache/models.json");
        let mut m = Self {
            ids: HashMap::new(),
            ranges: vec![],
            groups: vec![],
            trees: vec![],
            stands: vec![],
            anchors: vec![],
            grass: BTreeMap::new(),
            center: Vec2::splat(f32::INFINITY),
            active: false,
            instances: vec![],
            draws: vec![],
        };
        for (name, [base, len]) in models.meshes {
            m.ids.insert(name, m.groups.len());
            m.ranges.push(base..base + len);
            m.groups.push(vec![]);
        }
        for (locations, range) in [
            (&w.upper.trees, 3160.),
            (&w.upper.copses, w.upper.copse_range),
        ] {
            for &site in locations {
                m.tree(
                    w,
                    site,
                    0.76 + 0.33 * random(site[0] as i32, site[1] as i32, 8),
                    range,
                );
            }
        }
        for s in &w.forest.sites {
            let p = w.field(s.x, s.z);
            if s.id == "tree" {
                m.tree(
                    w,
                    [p.x, p.y, s.size, s.turn, s.variant as f32 + 3.],
                    s.tone,
                    3160.,
                );
                continue;
            }
            let scrub = s.id == "scrub";
            let name = if scrub {
                "woodland".into()
            } else {
                format!("{}{}", s.id, s.variant)
            };
            let root = Instance::new(
                p,
                w.floor(p) - if scrub { s.size * 0.13 } else { 0.025 },
                s.size,
                s.turn,
                s.tone,
                if scrub { -0.71 } else { 1. },
            );
            m.anchor(&name, root, if scrub { 1050. } else { 23. });
        }
        for &[x, z, scale, a, bury, tone, stretch] in &w.forest.stones {
            let p = w.field(x, z);
            m.anchor(
                "moraine-far",
                Instance::new(p, w.floor(p) - 1.55 * scale * bury, scale, a, tone, stretch),
                630.,
            );
        }
        for &[x, z, diameter, a, bury, tone, stretch] in &w.forest.gravel {
            let p = w.field(x, z);
            let scale = diameter / 0.28;
            m.anchor(
                "cobble-far",
                Instance::new(
                    p,
                    w.sample(p).y - 0.1 * scale * bury + 0.015,
                    scale,
                    a,
                    tone,
                    stretch,
                ),
                36.,
            );
        }
        let [x, y, z] = w.forest.tank;
        m.anchor(
            "bromeliad",
            Instance::new(w.field(x, z), y, 1.29, -0.84, 1., 1.),
            48.,
        );
        // East of WorldCover only, extend the lower belts on the unplanted
        // slopes. Keep the actual field stand and its open meadow intact.
        for j in 328..710 {
            for i in 1111..1410 {
                let r = |s| random(i, j, s);
                let p = vec2(i as f32 + r(1), j as f32 + r(2)) * 9.;
                let q = w.local(p);
                if q.x > -755. && q.x < 886. && q.y > -555. && q.y < 275. {
                    continue;
                }
                if p.x > 10000. && q.y.abs() > 1670. {
                    continue;
                }
                let (class, share) = w.cover(p);
                if class >= 7 || r(3) > share * 0.79 || share < 0.08 {
                    continue;
                }
                let h = (5.4 + 5.8 * r(4)) * (0.75 + share * 0.39);
                m.tree(
                    w,
                    [p.x, p.y, h, r(5) * TAU, if r(6) < 0.49 { 3. } else { 4. }],
                    0.57 + r(7) * 0.49,
                    3160.,
                );
            }
        }
        // Most of the near woodland is outside its render radius on
        // every frame. A single conservative test skips an entire stand.
        let tile = |tree: &Tree| {
            let pos = (tree.instance.place() / 160.).floor().as_ivec2();
            (tree.range as i32, pos.x, pos.y)
        };
        m.trees.sort_unstable_by_key(tile);
        let mut base = 0;
        for batch in m.trees.chunk_by(|a, b| tile(a) == tile(b)) {
            let (_, x, z) = tile(&batch[0]);
            let end = base + batch.len();
            m.stands.push(Stand {
                center: vec2(x as f32, z as f32) * 160. + Vec2::splat(80.),
                range: batch[0].range + 114.,
                trees: base..end,
            });
            base = end;
        }
        for &[x, z, h, a] in &w.upper.reeds {
            let p = vec2(x, z);
            for k in 0..7 {
                let u = TAU * k as f32 / 7.;
                m.anchor(
                    "rush",
                    Instance::new(
                        p + vec2(u.sin(), u.cos()) * 0.27,
                        542.92,
                        h,
                        a + u,
                        0.88,
                        1.6,
                    ),
                    315.,
                );
            }
        }
        for (name, props) in &w.upper.props {
            if !m.ids.contains_key(name) {
                continue;
            }
            for prop in props {
                let p = vec2(prop.x, prop.z);
                m.anchor(
                    name,
                    Instance::new(
                        p,
                        w.sample(p).y - 0.06 * prop.scale,
                        prop.scale,
                        prop.yaw,
                        0.91,
                        1.,
                    ),
                    210.,
                );
            }
        }
        // A discontinuous band of low cover, sediment and taller plants
        // follows the water. Positions are seeded illustrations.
        for (i, pt) in w.route.iter().enumerate() {
            // The field bend already has its own 1,600-stone deposit.
            if (pt.x - w.origin.x).abs() < 365. {
                continue;
            }
            let step = (*pt - w.route[i.saturating_sub(1)]).normalize_or_zero();
            for k in 0..11 {
                let r = |s| random(i as i32, k, s);
                let p = *pt + vec2(step.y, -step.x) * ((r(1) - 0.5) * 21.) + step * r(2) * 3.;
                let s = w.sample(p);
                if s.trail < 1. || s.lake {
                    continue;
                }
                if s.edge > -0.45 && s.edge < 1.8 {
                    m.anchor(
                        "cobble",
                        Instance::new(
                            p,
                            s.y - 0.035,
                            0.35 + r(4) * 0.69,
                            r(5) * TAU,
                            0.76 + r(6) * 0.33,
                            0.85,
                        ),
                        76.,
                    );
                } else if s.edge > 1.3 && r(9) < 0.09 {
                    m.anchor(
                        "boulder",
                        Instance::new(
                            p,
                            s.y - 0.21,
                            0.27 + r(4) * 0.72,
                            r(5) * TAU,
                            0.71 + r(6) * 0.36,
                            0.89,
                        ),
                        370.,
                    );
                }
            }
        }
        println!(
            "{} tree sites · {} other persistent roots",
            m.trees.len(),
            m.anchors.len()
        );
        m
    }
    // Build stable clumps on world-space lattices. Refill only after
    // travelling; turning in place never regenerates or moves the roots.
    fn refill(&mut self, w: &World, eye: Vec2) {
        self.center = eye;
        // Each cell is tied to the world, not the frame. Retain cells across
        // small moves so a walk only needs to build a thin leading strip.
        const LAYERS: [(f32, f32, i32); 4] = [
            (1.17, 91., 10),
            (0.224, 19., 24),
            (3.32, 22., 3),
            (3.45, 19., 3),
        ];
        let within = |&(layer, x, z): &(usize, i32, i32)| {
            let (stride, extent, n) = LAYERS[layer];
            let size = n as f32 * stride;
            let delta = (vec2(x as f32, z as f32) + Vec2::splat(0.5)) * size - eye;
            delta.length_squared() < (extent + size * 0.72 + 4.).powi(2)
        };
        self.grass.retain(|k, _| within(k));
        for (layer, (stride, extent, side)) in LAYERS.into_iter().enumerate() {
            let size = stride * side as f32;
            let cell = (eye / size).floor().as_ivec2();
            let n = (extent / size).ceil() as i32 + 2;
            for z in cell.y - n..=cell.y + n {
                for x in cell.x - n..=cell.x + n {
                    let k = (layer, x, z);
                    if !within(&k) || self.grass.contains_key(&k) {
                        continue;
                    }
                    let roots = self.grass.entry(k).or_default();
                    for j in z * side..(z + 1) * side {
                        for i in x * side..(x + 1) * side {
                            let r = |s| random(i, j, s + layer as u32 * 23);
                            let p = (vec2(i as f32, j as f32) + vec2(r(1), r(2))) * stride;
                            let (class, wood) = w.cover(p);
                            if class == 7 || class == 8 {
                                continue;
                            }
                            let s = w.sample(p);
                            if s.edge < -0.1 || s.trail < 0.74 {
                                continue;
                            }
                            let slope = (w.dem(p + Vec2::X) - w.dem(p))
                                .abs()
                                .max((w.dem(p + Vec2::Y) - w.dem(p)).abs());
                            let damp = s.edge < 2.7;
                            let density = 0.66
                                + 0.19 * (p.x * 0.47 + p.y * 0.38).sin()
                                + 0.14 * (p.y * 0.72).sin();
                            if slope > 1.3 || r(3) > density * (1. - wood * 0.43) {
                                continue;
                            }
                            let short = if s.y < 220. { 0.65 } else { 1.09 };
                            let bank = if s.lake {
                                1.
                            } else {
                                0.44 + 0.56 * smooth(0.3, 4.6, s.edge)
                            };
                            let field = w.local(p);
                            if field.distance_squared(vec2(-156., 58.)) < 23. * 23.
                                && field.y > 44.
                                && s.edge < 6.9
                            {
                                continue;
                            }
                            let mut gain = (0.37 + r(4) * 0.65) * (1. - 0.26 * wood);
                            let base = (0.59 + r(5) * 0.67) * (1. - 0.22 * wood) * bank;
                            let (kind, size, height, range) = match layer {
                                0 => ("stand", 1.05 * base, 0.59 * short, 91.),
                                1 if damp => ("rush", 0.90 * base, 1.19 * short, 19.),
                                1 if wood > 0.56 && r(6) < 0.043 => ("fern", base, 1., 15.),
                                1 => ("meadow", 1.28 * base, (0.75 + 0.44 * r(11)) * short, 19.),
                                2 if r(7) < 0.60 => ("tussock", base * 0.84, 0.95 * short, 22.),
                                3 if r(9) < 0.18 && s.edge > 1. => {
                                    let names = if s.y < 410. {
                                        [
                                            "vallea0",
                                            "forest-fern0",
                                            "salvia1",
                                            "oreocallis-racemes",
                                            "forest-fern1",
                                        ]
                                    } else {
                                        [
                                            "puya-clava-herculis",
                                            "orthrosanthus-fan",
                                            "chuquiraga-shrub",
                                            "lupine-shrub",
                                            "orthrosanthus-fan",
                                        ]
                                    };
                                    gain *= 1.23;
                                    (names[(r(7) * 5.) as usize % 5], base, 1., 19.)
                                }
                                _ => continue,
                            };
                            roots.push(Root {
                                id: self.ids[kind],
                                instance: Instance::new(
                                    p,
                                    s.y - 0.042,
                                    size,
                                    r(8) * TAU,
                                    gain,
                                    height,
                                ),
                                range,
                            });
                        }
                    }
                }
            }
        }
    }
    pub fn shade(&self) -> image::RgbaImage {
        // Static ground contact for trees beyond the live shadow map.
        let mut mask = image::RgbaImage::new(4096, 2048);
        for tree in &self.trees {
            let p = tree.instance.place();
            let h = tree.instance.xyz_size[3];
            let q = (p - vec2(4800., 1800.)) * 0.5;
            let r = 0.39 * h;
            let center = q + vec2(0.22, 0.12) * h;
            let left = (center.x - r).max(0.) as u32;
            let top = (center.y - r).max(0.) as u32;
            for y in top..=((center.y + r) as u32).min(2047) {
                for x in left..=((center.x + r) as u32).min(4095) {
                    let v = vec2(x as f32, y as f32);
                    let d = v.distance(center) / r;
                    let falloff = (1. - smooth(0.16, 1., d)) * 0.7
                        + (1. - smooth(0., r, v.distance(q))) * 0.47;
                    let pixel = mask.get_pixel_mut(x, y);
                    pixel[0] = pixel[0].max((255. * falloff) as u8);
                    pixel[3] = 255;
                }
            }
        }
        mask
    }
    pub fn prepare(&mut self, w: &World, c: &Camera, aspect: f32, enabled: bool) {
        self.instances.clear();
        self.draws.clear();
        let p = c.eye.xz();
        let low = enabled && c.eye.y - w.floor(p) < 96.;
        if low && (!self.active || self.center.distance_squared(p) > 12.) {
            self.refill(w, p)
        }
        self.active = low;
        let near = self.ids["woodland"];
        let far = self.ids["distant"];
        let forward = c.direction();
        let fov = (c.fov.to_radians() * 0.5).tan();
        let right = vec3(c.yaw.cos(), 0., c.yaw.sin());
        let up = right.cross(forward);
        let vertical = (1. + fov * fov).sqrt();
        let horizontal = (1. + (fov * aspect).powi(2)).sqrt();
        let in_front = |ins: Instance| {
            let [x, y, z, h] = ins.xyz_size;
            let v = vec3(x, y + h * 0.5, z) - c.eye;
            let depth = forward.dot(v);
            let r = h * 1.28;
            depth + r > 0.
                && right.dot(v).abs() < depth * fov * aspect + horizontal * r
                && up.dot(v).abs() < depth * fov + vertical * r
        };
        if enabled {
            for stand in &self.stands {
                if stand.center.distance_squared(p) > stand.range * stand.range {
                    continue;
                }
                for tree in &self.trees[stand.trees.clone()] {
                    let mut ins = tree.instance;
                    let d = ins.place().distance_squared(p) + (ins.xyz_size[1] - c.eye.y).powi(2);
                    if d > tree.range * tree.range || d > 24. * 24. && !in_front(ins) {
                        continue;
                    }
                    if tree.range < 1000. {
                        ins.xyz_size[3] *= 1. - smooth(0.74, 1., d / (tree.range * tree.range));
                    }
                    let k = if d < 18. * 18. {
                        tree.near
                    } else if d < 69. * 69. {
                        tree.mid
                    } else if d < 680. * 680. {
                        near
                    } else {
                        far
                    };
                    if k == near || k == far {
                        ins.turn_tone[2] *= 0.86;
                        ins.turn_tone[3] = -1.;
                    }
                    self.groups[k].push(ins);
                }
            }
        }
        let stand = self.ids["stand"];
        let meadow = self.ids["meadow"];
        let rocks =
            ["moraine-far", "cobble-far", "cobble", "boulder", "ledge"].map(|k| self.ids[k]);
        let small = [
            "moraine-far-small",
            "cobble-far-small",
            "cobble-small",
            "boulder-small",
        ]
        .map(|k| self.ids[k]);
        for root in self
            .anchors
            .iter()
            .chain(self.grass.values().filter(|_| low).flatten())
        {
            if !enabled && !rocks.contains(&root.id) {
                continue;
            }
            let mut ins = root.instance;
            let d = ins.place().distance_squared(p) + (ins.xyz_size[1] - c.eye.y).powi(2);
            if d >= root.range * root.range || d > 3. * 3. && !in_front(ins) {
                continue;
            }
            ins.xyz_size[3] *= 1. - smooth(0.72, 1., d / (root.range * root.range));
            if root.id == stand && d < 14. * 14. {
                ins.turn_tone[3] *= 1.27;
                self.groups[meadow].push(ins);
            } else {
                let mut id = root.id;
                if let Some(key) = rocks[..4].iter().position(|&a| a == id) {
                    let distance = [65., 7., 12., 68.][key] * ins.xyz_size[3];
                    if d > distance * distance {
                        id = small[key];
                    }
                }
                self.groups[id].push(ins);
            }
        }
        for (k, g) in self.groups.iter_mut().enumerate() {
            if g.is_empty() {
                continue;
            }
            let first = self.instances.len() as u32;
            self.instances.append(g);
            self.draws.push(Draw {
                mesh: self.ranges[k].clone(),
                instances: first..self.instances.len() as u32,
                shadow: k != far && k != near && k != stand && k != meadow && !small.contains(&k),
            });
        }
    }
}
