// Metres throughout. Keep the Expedition axes and datum so its cameras work
// without reprojection. Sea level is y=-3000, +X is east and +Z is south.
use glam::{vec2, Vec2};
use serde::Deserialize;
use std::{collections::BTreeMap, fs, path::Path};
pub const BASE: f32 = 3000.;
pub const WEST: f32 = 2800.;
pub const NORTH: f32 = -800.;
pub const EAST: f32 = 12840.;
pub const SOUTH: f32 = 8400.;
pub fn smooth(lo: f32, hi: f32, x: f32) -> f32 {
    let t = ((x - lo) / (hi - lo)).clamp(0., 1.);
    t * t * (3. - 2. * t)
}
pub fn mix(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}
pub fn read<T: serde::de::DeserializeOwned>(p: &str) -> T {
    let b = fs::read(p)
        .unwrap_or_else(|e| panic!("Cannot open {p} ({e}). Run ./build.sh from native-valley."));
    serde_json::from_slice(&b).unwrap_or_else(|e| panic!("Invalid {p}: {e}"))
}
pub fn floats(path: &str) -> Vec<f32> {
    let data = fs::read(Path::new(path)).unwrap_or_else(|e| panic!("{path}: {e}"));
    assert_eq!(data.len() % 4, 0);
    data.as_chunks::<4>()
        .0
        .iter()
        .copied()
        .map(f32::from_le_bytes)
        .collect()
}
#[derive(Deserialize)]
pub struct Prop {
    pub x: f32,
    pub z: f32,
    pub scale: f32,
    pub yaw: f32,
}
#[derive(Deserialize)]
pub struct Upper {
    west: f32,
    north: f32,
    step: f32,
    cols: usize,
    rows: usize,
    pub trees: Vec<[f32; 5]>,
    pub copses: Vec<[f32; 5]>,
    #[serde(rename = "copseRange")]
    pub copse_range: f32,
    pub reeds: Vec<[f32; 4]>,
    pub props: BTreeMap<String, Vec<Prop>>,
    ring: Vec<[f32; 2]>,
    level: f32,
    channel: Vec<[f32; 4]>,
    paths: Vec<Vec<[f32; 2]>>,
    source: [f64; 6],
}
#[derive(Deserialize)]
struct Lower {
    origin: [f64; 2],
    count: usize,
    cell: f32,
    radius: f32,
    #[serde(rename = "elevationDm")]
    h: Vec<f32>,
    river: Vec<[f32; 2]>,
    lake: Vec<[f32; 2]>,
    bend: Vec<[f32; 2]>,
}
#[derive(Deserialize)]
pub struct Site {
    pub id: String,
    pub x: f32,
    pub z: f32,
    pub size: f32,
    pub turn: f32,
    pub variant: usize,
    pub tone: f32,
}
#[derive(Deserialize)]
pub struct Forest {
    pub stones: Vec<[f32; 7]>,
    pub gravel: Vec<[f32; 7]>,
    pub sites: Vec<Site>,
    pub trail: Vec<[f32; 2]>,
    pub tank: [f32; 3],
}
#[derive(Clone, Copy)]
struct Segment {
    start: Vec2,
    delta: Vec2,
    inverse: f32,
    a: f32,
    b: f32,
    width: [f32; 2],
}
impl Segment {
    fn new(start: Vec2, end: Vec2, a: f32, b: f32) -> Self {
        let delta = end - start;
        Self {
            start,
            delta,
            inverse: delta.length_squared().max(1e-8).recip(),
            a,
            b,
            width: [0.; 2],
        }
    }
    #[inline]
    fn nearest(&self, p: Vec2) -> (f32, f32, f32) {
        let t = ((p - self.start).dot(self.delta) * self.inverse).clamp(0., 1.);
        (
            p.distance_squared(self.start + t * self.delta),
            mix(self.a, self.b, t),
            mix(self.width[0], self.width[1], t),
        )
    }
}
// Bin line features once. A terrain query then checks only the nearest few
// segments, even on an oblique view covering both ends of the valley.
const BIN: f32 = 20.;
const NX: usize = 506;
const NZ: usize = 465;
struct Network(Vec<Vec<Segment>>);
impl Network {
    fn new() -> Self {
        Self(vec![vec![]; NX * NZ])
    }
    fn index(p: Vec2) -> (usize, usize) {
        (
            ((p.x - WEST) / BIN).max(0.) as usize,
            ((p.y - NORTH) / BIN).max(0.) as usize,
        )
    }
    fn add(&mut self, line: Segment, r: f32) {
        let end = line.start + line.delta;
        let (x, z) = Self::index(line.start.min(end) - Vec2::splat(r));
        let (u, v) = Self::index(line.start.max(end) + Vec2::splat(r));
        for j in z..=v.min(NZ - 1) {
            for i in x..=u.min(NX - 1) {
                self.0[j * NX + i].push(line)
            }
        }
    }
    #[inline]
    fn closest(&self, p: Vec2) -> (f32, f32, f32) {
        let (i, j) = Self::index(p);
        let mut best = (1e8, 0., 0.);
        if i < NX && j < NZ {
            for s in &self.0[j * NX + i] {
                let hit = s.nearest(p);
                if hit.0 < best.0 {
                    best = hit;
                }
            }
        }
        (best.0.sqrt(), best.1, best.2)
    }
}
fn bilinear(data: &[f32], w: usize, h: usize, uv: Vec2) -> f32 {
    let u = uv.x.clamp(0., (w - 1) as f32);
    let v = uv.y.clamp(0., (h - 1) as f32);
    let i = (u as usize).min(w - 2);
    let j = (v as usize).min(h - 2);
    let k = j * w + i;
    mix(
        mix(data[k], data[k + 1], u - i as f32),
        mix(data[k + w], data[k + w + 1], u - i as f32),
        v - j as f32,
    )
}
// A 1 m signed distance field around each source outline. Intersect rows for
// the sign, then relax distance in two passes. No DEM-derived lake polygons.
struct Basin {
    pos: Vec2,
    w: usize,
    h: usize,
    field: Vec<f32>,
    level: f32,
}
impl Basin {
    fn new(mut ring: Vec<Vec2>, level: f32) -> Self {
        let pos = ring.iter().copied().reduce(Vec2::min).unwrap().floor() - Vec2::splat(36.);
        let size = ring.iter().copied().reduce(Vec2::max).unwrap().ceil() - pos + Vec2::splat(36.);
        let (w, h) = (size.x as usize, size.y as usize);
        let mut field = vec![32f32; w * h];
        let mut inside = vec![false; w * h];
        ring.push(ring[0]);
        for j in 0..h {
            let y = j as f32 + pos.y;
            let mut xs = vec![];
            for pair in ring.windows(2) {
                let (a, b) = (pair[0], pair[1]);
                if (a.y > y) != (b.y > y) {
                    xs.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y) - pos.x);
                }
            }
            xs.sort_by(f32::total_cmp);
            for pair in xs.as_chunks::<2>().0 {
                inside[j * w + pair[0].ceil() as usize..j * w + pair[1].ceil() as usize].fill(true);
            }
        }
        for pair in ring.windows(2) {
            let a = pair[0] - pos;
            let b = pair[1] - pos;
            let s = Segment::new(a, b, 0., 0.);
            let lo = a.min(b).floor().as_uvec2();
            let hi = a.max(b).ceil().as_uvec2();
            for j in lo.y - 2..=hi.y + 2 {
                for i in lo.x - 2..=hi.x + 2 {
                    let d = s.nearest(vec2(i as f32, j as f32)).0.sqrt();
                    let k = j as usize * w + i as usize;
                    field[k] = field[k].min(d);
                }
            }
        }
        for reverse in [false, true] {
            for t in w + 1..w * h - w - 1 {
                let (k, dx, dz) = if reverse {
                    (w * h - 1 - t, 1isize, w as isize)
                } else {
                    (t, -1, -(w as isize))
                };
                for (off, cost) in [
                    (dx, 1.),
                    (dz, 1.),
                    (dz + dx, std::f32::consts::SQRT_2),
                    (dz - dx, std::f32::consts::SQRT_2),
                ] {
                    field[k] = field[k].min(field[k.wrapping_add_signed(off)] + cost);
                }
            }
        }
        for (d, wet) in field.iter_mut().zip(inside) {
            if wet {
                *d = -*d
            }
        }
        Self {
            pos,
            w,
            h,
            field,
            level,
        }
    }
    fn edge(&self, p: Vec2) -> f32 {
        let v = p - self.pos;
        if v.x < 0. || v.y < 0. || v.x >= self.w as f32 || v.y >= self.h as f32 {
            return 10000.;
        }
        bilinear(&self.field, self.w, self.h, v)
    }
}
impl Lower {
    fn dem(&self, local: Vec2) -> f32 {
        bilinear(
            &self.h,
            self.count,
            self.count,
            (local + Vec2::splat(self.radius)) / self.cell,
        ) * 0.1
            - BASE
    }
    fn ground(&self, p: Vec2) -> f32 {
        let crest = 4. - 0.0028 * p.y * p.y + 0.035 * p.y;
        self.dem(p) + 8.2 * (-(p.x - crest).powi(2) / 410. - p.y * p.y / 7200.).exp()
    }
}
#[derive(Debug, Copy, Clone)]
pub struct Surface {
    pub y: f32,
    pub edge: f32,
    pub water: f32,
    pub trail: f32,
    pub lake: bool,
}
pub struct World {
    pub upper: Upper,
    heights: Vec<f32>,
    lower: Lower,
    pub forest: Forest,
    pub origin: Vec2,
    pub scale: Vec2,
    lakes: [Basin; 2],
    streams: Network,
    trails: Network,
    cover: Vec<u8>,
    pub route: Vec<Vec2>,
}
// The field walk draws a centripetal Catmull–Rom curve through the
// photographed bend. Retain the traced knots and smooth each span.
fn field_bend(trace: &[[f32; 2]]) -> Vec<Vec2> {
    let knots = trace.iter().copied().map(Vec2::from).collect::<Vec<_>>();
    let mut out = vec![];
    for (i, pair) in knots.windows(2).enumerate() {
        let (a, b) = (pair[0], pair[1]);
        let prev = if i == 0 { 2. * a - b } else { knots[i - 1] };
        let next = knots.get(i + 2).copied().unwrap_or(2. * b - a);
        let step = |u: Vec2, v: Vec2| u.distance(v).sqrt().max(0.001);
        let (d0, d1, d2) = (step(prev, a), step(a, b), step(b, next));
        let u = ((a - prev) / d0 - (b - prev) / (d0 + d1) + (b - a) / d1) * d1;
        let v = ((b - a) / d1 - (next - a) / (d1 + d2) + (next - b) / d2) * d1;
        for k in 0..6 {
            let t = k as f32 / 6.;
            out.push(a.lerp(b, smooth(0., 1., t)) + t * (1. - t) * ((1. - t) * u - t * v));
        }
    }
    out.push(*knots.last().expect("Field bend"));
    out
}
impl World {
    pub fn load() -> Self {
        let upper: Upper = read("cache/terrain.json");
        let heights = floats("cache/ground.f32");
        assert_eq!(heights.len(), upper.cols * upper.rows);
        let lower: Lower = read("cache/flight/llaviucu/terrain.json");
        assert_eq!(lower.h.len(), lower.count * lower.count);
        let forest: Forest = read("cache/forest.json");
        let cover = fs::read("cache/flight/data/land-cover.bin").expect("WorldCover grid");
        assert_eq!(cover.len(), 501 * 498 * 2);
        let [west, south, _, _, east, north] = upper.source;
        let origin = vec2(
            ((lower.origin[0] - west) * east - 10000.) as f32,
            (9940. - (lower.origin[1] - south) * north) as f32,
        );
        // The small excerpt uses the local scale in build-llaviucu.py.
        let scale = vec2(east as f32 / 111184., north as f32 / 110577.);
        let convert = |point: [f32; 2]| origin + Vec2::from(point) * scale;
        let high = Basin::new(
            upper.ring.iter().copied().map(Vec2::from).collect(),
            upper.level,
        );
        // The dominant GLO-30 surface sample inside the lower polygon is
        // our visual water plane. It is not a lake survey.
        let low = Basin::new(
            lower.lake.iter().copied().map(convert).collect(),
            lower.dem(vec2(516., 0.)),
        );
        let mut trails = Network::new();
        for line in &upper.paths {
            for pair in line.windows(2) {
                trails.add(Segment::new(pair[0].into(), pair[1].into(), 0., 0.), 32.);
            }
        }
        for pair in forest.trail.windows(2) {
            trails.add(
                Segment::new(convert(pair[0]), convert(pair[1]), 0., 0.),
                32.,
            );
        }
        let mut streams = Network::new();
        let mut widths = Vec::new();
        let mut points: Vec<(Vec2, f32)> = upper
            .channel
            .iter()
            .filter(|v| v[0] < 9700.)
            .map(|&[x, h, z, width]| {
                widths.push(if width > 0. {
                    width.clamp(1.56, 8.)
                } else {
                    1.85
                });
                (vec2(x, z), h)
            })
            .collect();
        for &p in &lower.river {
            if convert(p).x > 9700. && p[0] < -390. {
                points.push((convert(p), lower.dem(p.into()) - 0.28));
            }
        }
        for p in field_bend(&lower.bend) {
            points.push((convert(p.to_array()), lower.dem(p) - 0.33));
        }
        points.push((convert([274., 42.]), low.level));
        // The two source surfaces contain small uphill steps. Pool each
        // such run to a common modeled water height. Leave the source DEMs
        // and horizontal line untouched, including both endpoints.
        let mut pools: Vec<(usize, f32, usize)> = vec![];
        for (i, (_, y)) in points.iter().enumerate() {
            let mut block = (i, y.clamp(low.level, high.level), 1);
            while let Some(&(start, height, count)) = pools.last() {
                if height >= block.1 {
                    break;
                }
                pools.pop();
                let weight = count + block.2;
                block = (
                    start,
                    (height * count as f32 + block.1 * block.2 as f32) / weight as f32,
                    weight,
                );
            }
            pools.push(block);
        }
        for (start, level, n) in pools {
            for (_, y) in &mut points[start..start + n] {
                *y = level;
            }
        }
        let route = points.iter().map(|p| p.0).collect();
        for (i, pair) in points.windows(2).enumerate() {
            let [(a, h0), (b, h1)] = [pair[0], pair[1]];
            let mut segment = Segment::new(a, b, h0, h1);
            segment.width = [i, i + 1].map(|k| *widths.get(k).unwrap_or(&2.55));
            streams.add(segment, 40.);
        }
        println!(
            "Mamamag {:.1} m · Llaviucu {:.1} m (modeled) · {} trees and {} field sites",
            high.level + BASE,
            low.level + BASE,
            upper.trees.len(),
            forest.sites.len()
        );
        Self {
            upper,
            heights,
            lower,
            origin,
            scale,
            lakes: [high, low],
            streams,
            trails,
            cover,
            forest,
            route,
        }
    }
    pub fn field(&self, x: f32, z: f32) -> Vec2 {
        self.origin + vec2(x, z) * self.scale
    }
    pub fn local(&self, p: Vec2) -> Vec2 {
        (p - self.origin) / self.scale
    }
    fn blend(&self, p: Vec2) -> f32 {
        // Taper the feather to the end of the Expedition grid. To the
        // east only the field crop has elevation data, even near its rim.
        if p.x >= 10000. {
            return 1.;
        }
        let width = (10000. - p.x).clamp(1., 220.);
        smooth(9340., 9960., p.x) * smooth(1800., 1800. - width, self.local(p).y.abs())
    }
    pub fn dem(&self, p: Vec2) -> f32 {
        let u = &self.upper;
        let w = self.blend(p);
        let high = || {
            bilinear(
                &self.heights,
                u.cols,
                u.rows,
                (p - vec2(u.west, u.north)) / u.step,
            )
        };
        if w <= 0. {
            return high();
        }
        let low = self.lower.ground(self.local(p));
        if w >= 1. {
            return low;
        }
        mix(high(), low, w)
    }
    pub fn cover(&self, p: Vec2) -> (u8, f32) {
        let i = ((p.x + 10000.) / 40.).round().clamp(0., 500.) as usize;
        let j = ((9940. - p.y) / 40.).round().clamp(0., 497.) as usize;
        let k = j * 501 + i;
        let share = self.cover[k + 501 * 498] as f32 / 255.;
        if p.x < 9340. {
            return (self.cover[k], share);
        }
        // No WorldCover cells east of the main crop. Extend the field
        // walk's forest belts by terrain, leaving the valley floor open.
        let q = self.local(p);
        let rise = (self.lower.dem(q) - 145.).max(0.);
        let belt = smooth(19., 91., rise) * (1. - smooth(365., 550., rise));
        let m = mix(share, belt, self.blend(p));
        (
            if p.x < 9890. {
                self.cover[k]
            } else if m > 0.55 {
                1
            } else {
                3
            },
            m,
        )
    }
    pub fn near_path(&self, p: Vec2) -> bool {
        self.trails.closest(p).0 < 30.
    }
    pub fn sample(&self, p: Vec2) -> Surface {
        let mut y = self.dem(p);
        let (d, level, span) = self.streams.closest(p);
        let width = span
            + smooth(9700., 10500., p.x)
                * 0.32
                * ((p.x - self.origin.x) * 0.07 + (p.y - self.origin.y) * 0.10).sin();
        let mut edge = d - width;
        let mut water = level;
        let mut lake = false;
        if edge < 9. {
            let low = smooth(10100., 10650., p.x);
            let h = level + (edge * mix(0.17, 0.095, low)).clamp(-0.48, 0.53);
            y = mix(h, y, smooth(mix(1.5, 2.8, low), mix(9., 8.8, low), edge));
        }
        for basin in &self.lakes {
            let margin = basin.edge(p);
            if margin < 24. {
                let plane = basin.level;
                if margin < edge {
                    edge = margin;
                    water = plane;
                    lake = true;
                }
                // Maintain one common mouth at each lake.
                if margin < 1.5 || lake {
                    let grade = if margin < 0. {
                        (margin * 0.24).max(-4.)
                    } else {
                        margin * 0.095
                    };
                    let shore = plane + grade;
                    y = if margin <= 0. {
                        shore
                    } else {
                        mix(shore, y.max(plane + 0.07), smooth(0.2, 11., margin))
                    };
                }
            }
        }
        // The river bed must stay below the water at the short overlap
        // between each bank ramp and the end of the river.
        if edge < 0. {
            y = y.min(water + 0.095 * edge.max(-2.));
        }
        let trail = self.trails.closest(p).0;
        Surface {
            y,
            edge,
            water,
            trail,
            lake,
        }
    }
    pub fn nearest_plane(&self, x: f32) -> f32 {
        self.lakes[usize::from(x > 9000.)].level
    }
    pub fn floor(&self, p: Vec2) -> f32 {
        let s = self.sample(p);
        if s.edge < 0. {
            s.y.max(s.water)
        } else {
            s.y
        }
    }
    pub fn limit(&self, p: Vec2) -> Vec2 {
        let x = p.x.clamp(5050., 12100.);
        let t = smooth(8250., 9820., x);
        vec2(x, p.y.clamp(mix(1800., 3540., t), mix(5500., 5900., t)))
    }
}
