use crate::ground::*;
use bytemuck::{Pod, Zeroable};
use glam::{vec2, vec3, Vec2, Vec3};
use std::ops::Range;

// Shared upload format with the offline plant baker. Ground reuses pigment
// for woodland fraction, path distance and basin flag, UV for water and bank.
#[repr(C)]
#[derive(Copy, Clone, Pod, Zeroable)]
pub struct Vertex {
    pub pos: [f32; 3],
    normal: [f32; 3],
    color: [f32; 3],
    uv: [f32; 2],
    material: f32,
}
pub struct Patch {
    pub center: Vec3,
    pub radius: f32,
    pub land: [Range<u32>; 2],
    pub water: [Range<u32>; 2],
}
pub struct Terrain {
    pub vertices: Vec<Vertex>,
    pub indices: Vec<u32>,
    pub patches: Vec<Patch>,
}
impl Terrain {
    fn point(&mut self, world: &World, p: Vec2, delta: f32) -> u32 {
        let s = world.sample(p);
        let mut grad = [0.; 2];
        for (i, axis) in [Vec2::X, Vec2::Y].into_iter().enumerate() {
            let offset = axis * delta;
            grad[i] = if s.edge < 12. {
                world.sample(p - offset).y - world.sample(p + offset).y
            } else {
                world.dem(p - offset) - world.dem(p + offset)
            };
        }
        let normal = vec3(grad[0], 2. * delta, grad[1]).normalize();
        let v = Vertex {
            pos: [p.x, s.y, p.y],
            normal: normal.to_array(),
            color: [world.cover(p).1, s.trail.min(8.), u8::from(s.lake) as f32],
            uv: [s.water, s.edge.min(24.)],
            material: 0.,
        };
        let k = self.vertices.len() as u32;
        self.vertices.push(v);
        k
    }
    // Every finer edge is represented on BOTH sides. Link the more widely
    // spaced grid to its neighbour by a triangle fan, including at corners.
    fn tile(&mut self, world: &World, p: Vec2, n: u32, neighbors: [u32; 4]) {
        let dx = 40. / n as f32;
        let delta = (dx * 0.74).clamp(0.55, 9.);
        let base = self.vertices.len() as u32;
        for z in 0..=n {
            for x in 0..=n {
                self.point(world, p + dx * vec2(x as f32, z as f32), delta);
            }
        }
        for z in 0..n {
            for x in 0..n {
                let i = base + z * (n + 1) + x;
                let bounds = [x == 0, z + 1 == n, x + 1 == n, z == 0];
                if !(0..4).any(|k| bounds[k] && neighbors[k] > n) {
                    self.indices.extend_from_slice(&[
                        i,
                        i + n + 1,
                        i + 1,
                        i + 1,
                        i + n + 1,
                        i + n + 2,
                    ]);
                    continue;
                }
                let center =
                    self.point(world, p + dx * vec2(x as f32 + 0.5, z as f32 + 0.5), delta);
                let ids = [i, i + n + 1, i + n + 2, i + 1, i];
                for k in 0..4 {
                    let a = Vec3::from(self.vertices[ids[k] as usize].pos);
                    let b = Vec3::from(self.vertices[ids[k + 1] as usize].pos);
                    let count = if bounds[k] {
                        (neighbors[k] / n).max(1)
                    } else {
                        1
                    };
                    let mut last = ids[k];
                    for j in 1..=count {
                        let next = if j == count {
                            ids[k + 1]
                        } else {
                            let edge = a.lerp(b, j as f32 / count as f32);
                            self.point(world, vec2(edge.x, edge.z), delta)
                        };
                        self.indices.extend_from_slice(&[center, last, next]);
                        last = next;
                    }
                }
            }
        }
    }
    pub fn build(world: &World) -> Self {
        let width = ((EAST - WEST) / 40.) as usize;
        let depth = ((SOUTH - NORTH) / 40.) as usize;
        let at = |i: usize, j: usize| vec2(WEST + i as f32 * 40., NORTH + j as f32 * 40.);
        let mut cells = vec![0u32; width * depth];
        let mut far = cells.clone();
        for j in 0..depth {
            for i in 0..width {
                let p = at(i, j) + Vec2::splat(20.);
                let local = world.local(p);
                // Outside both crops there is no playable ground.
                if p.x > 10000. && local.y.abs() > 1800. {
                    continue;
                }
                let s = world.sample(p);
                let focus = world.limit(p).distance(p);
                // Keep narrow reaches wet even beyond the near mesh.
                far[j * width + i] = if s.edge.abs() >= 30. {
                    2
                } else if s.lake {
                    8
                } else {
                    16
                };
                cells[j * width + i] = if local.x.abs() < 395.
                    && local.y > -30.
                    && local.y < 245.
                    && s.edge.abs() < 30.
                {
                    64
                } else if s.edge.abs() < 30. || local.distance(vec2(-88., 187.)) < 98. {
                    32
                } else if focus < 180. && world.near_path(p) {
                    16
                } else if focus < 90. {
                    8
                } else if focus < 650. {
                    4
                } else {
                    2
                };
            }
        }
        let mut m = Self {
            vertices: Vec::with_capacity(2_700_000),
            indices: Vec::with_capacity(12_000_000),
            patches: Vec::new(),
        };
        const SPAN: usize = 5;
        for j in (0..depth).step_by(SPAN) {
            for i in (0..width).step_by(SPAN) {
                let v0 = m.vertices.len();
                let mut land = [0..0, 0..0];
                let mut water = [0..0, 0..0];
                let mut same = true;
                for (band, grid) in [&cells, &far].into_iter().enumerate() {
                    if band == 1 && same {
                        land[1] = land[0].clone();
                        water[1] = water[0].clone();
                        break;
                    }
                    let start = m.indices.len();
                    for z in j..(j + SPAN).min(depth) {
                        for x in i..(i + SPAN).min(width) {
                            let n = grid[z * width + x];
                            if n == 0 {
                                continue;
                            }
                            let fine = cells[z * width + x];
                            if fine != far[z * width + x] {
                                same = false
                            }
                            // Both levels retain the high-resolution edge where two
                            // independently selected patches may meet.
                            let neighbor = |a: usize, b: usize| {
                                if a >= width || b >= depth {
                                    return 0;
                                }
                                if a / SPAN != x / SPAN || b / SPAN != z / SPAN {
                                    fine.max(cells[b * width + a])
                                } else {
                                    grid[b * width + a]
                                }
                            };
                            m.tile(
                                world,
                                at(x, z),
                                n,
                                [
                                    neighbor(x.wrapping_sub(1), z),
                                    neighbor(x, z + 1),
                                    neighbor(x + 1, z),
                                    neighbor(x, z.wrapping_sub(1)),
                                ],
                            );
                        }
                    }
                    let end = m.indices.len();
                    for k in (start..end).step_by(3) {
                        if m.indices[k..k + 3]
                            .iter()
                            .any(|&id| m.vertices[id as usize].uv[1] <= 0.)
                        {
                            m.indices.extend_from_within(k..k + 3);
                        }
                    }
                    land[band] = start as u32..end as u32;
                    water[band] = end as u32..m.indices.len() as u32;
                }
                if v0 == m.vertices.len() {
                    continue;
                }
                let mut low = 2000f32;
                let mut high = -1500f32;
                for v in &m.vertices[v0..] {
                    low = low.min(v.pos[1]);
                    high = high.max(v.pos[1]);
                }
                let p = at(i, j) + Vec2::splat(100.);
                m.patches.push(Patch {
                    center: vec3(p.x, (high + low) * 0.5, p.y),
                    radius: vec3(100., (high - low) * 0.5, 100.).length() + 1.,
                    land,
                    water,
                });
            }
        }
        println!(
            "Terrain · {} patches · {} vertices · {} triangles",
            m.patches.len(),
            m.vertices.len(),
            m.indices.len() / 3
        );
        m
    }
}
