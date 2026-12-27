// These checks exercise the actual prepared valley. Build its inputs once
// with npm run bake. Subsequent test runs do not require Node or a display.
use crate::{
    camera::{stations, Journey},
    flora::Plants,
    ground::{World, BASE},
    mesh::Terrain,
};
use glam::{vec2, Vec2, Vec3, Vec3Swizzles};
use std::sync::OnceLock;

fn world() -> &'static World {
    static WORLD: OnceLock<World> = OnceLock::new();
    WORLD.get_or_init(World::load)
}

#[test]
fn aligns_field_grid_and_both_lake_levels() {
    let w = world();
    assert!(w.origin.distance(vec2(11053.711, 4717.922)) < 0.005);
    for p in [vec2(-1777., 1650.), vec2(-86., 207.), vec2(557., -122.)] {
        assert!(w.local(w.field(p.x, p.y)).distance(p) < 0.002);
    }
    for (p, level) in [(vec2(6640., 3490.), 3543.), (w.field(516., 0.), 3145.5)] {
        let s = w.sample(p);
        assert!(s.lake && s.edge < -8. && s.y < s.water, "{p:?} {s:?}");
        assert!((w.floor(p) + BASE - level).abs() < 0.02);
    }
    assert!(w.upper.trees.len() > 19000 && w.upper.reeds.len() > 100);
    assert!(w.forest.sites.len() > 7500);
    for id in ["salvia", "forest-fern", "tree", "vallea", "scrub"] {
        assert!(w.forest.sites.iter().any(|s| s.id == id));
    }
}

#[test]
fn eastern_rim_uses_the_field_grid_to_its_last_row() {
    let w = world();
    let raw = std::fs::read("cache/flight/llaviucu/terrain.json").unwrap();
    let field: serde_json::Value = serde_json::from_slice(&raw).unwrap();
    let n = field["count"].as_u64().unwrap() as usize;
    for row in [0, 2, n - 3, n - 1] {
        for column in [n / 2, 3 * n / 4] {
            let p = w.field(column as f32 * 25. - 1800., row as f32 * 25. - 1800.);
            let grid = field["elevationDm"][row * n + column].as_f64().unwrap() as f32 * 0.1;
            assert!((w.dem(p) + BASE - grid).abs() < 0.01, "{p:?}");
        }
    }
}

#[test]
fn watercourse_crosses_the_overlap_and_meets_both_lakes() {
    let w = world();
    let mut length = 0.;
    let mut steepest = 0f32;
    let mut shallowest = 10f32;
    let mut previous = 543.;
    for pair in w.route.windows(2) {
        let d = pair[0].distance(pair[1]);
        length += d;
        let n = d.ceil() as u32;
        for i in 1..=n {
            let p = pair[0].lerp(pair[1], i as f32 / n as f32);
            let s = w.sample(p);
            assert!(s.edge < -1.4 && s.water.is_finite(), "{p:?} {s:?}");
            assert!(
                s.water <= previous + 0.015,
                "uphill water at {p:?} {s:?} after {previous}"
            );
            steepest = steepest.max((s.water - previous).abs());
            shallowest = shallowest.min(s.water - s.y);
            previous = s.water;
        }
    }
    println!(
        "Watercourse {length:.0} m, largest step {steepest:.3} m, shallowest bed {shallowest:.3} m"
    );
    assert!(length > 3800. && length < 6000.);
    assert!(shallowest > 0.);
    assert!(steepest < 1.5);
    for &p in [w.route.first().unwrap(), w.route.last().unwrap()] {
        assert!(w.sample(p).lake, "unconnected lake at {p:?}");
    }
}

#[test]
fn switching_from_flight_over_water_lands_on_the_bank() {
    let w = world();
    let mut camera = stations(w)[0].camera;
    for p in [vec2(6640., 3490.), w.field(516., 0.), w.route[159]] {
        camera.eye = Vec3::new(p.x, 800., p.y);
        camera.toggle(w);
        let start = camera.eye;
        assert!(!camera.flying && w.sample(start.xz()).edge >= 0.);
        for _ in 0..180 {
            camera.advance(w, Vec3::Z, true, 1. / 30.)
        }
        assert!(w.sample(camera.eye.xz()).edge >= -0.18);
        assert!((camera.eye.y - w.floor(camera.eye.xz()) - 1.68).abs() < 0.01);
        camera.toggle(w);
        assert!(camera.flying);
    }
}

#[test]
fn all_stops_and_entire_tour_clear_the_actual_triangles() {
    let w = world();
    let mesh = Terrain::build(w);
    // Barycentric height of the same near patch used by the renderer. Check
    // interpolated ground as well as the continuous surface used for motion.
    let land = |p: Vec2| {
        for patch in &mesh.patches {
            if (patch.center.xz() - p).abs().max_element() > 100.001 {
                continue;
            }
            for tri in mesh.indices[patch.land[0].start as usize..patch.land[0].end as usize]
                .as_chunks::<3>()
                .0
            {
                let [a, b, c] = [0, 1, 2].map(|i| Vec3::from(mesh.vertices[tri[i] as usize].pos));
                let (u, v, r) = ((b - a).xz(), (c - a).xz(), p - a.xz());
                let det = u.perp_dot(v);
                let s = r.perp_dot(v) / det;
                let t = u.perp_dot(r) / det;
                if s >= -0.00001 && t >= -0.00001 && s + t <= 1.00001 {
                    return a.y + s * (b.y - a.y) + t * (c.y - a.y);
                }
            }
        }
        panic!("No ground under {p:?}");
    };
    let mut j = Journey::new(w);
    for st in &j.stops {
        let p = st.camera.eye;
        assert_eq!(w.limit(p.xz()), p.xz());
        assert!(
            p.y - land(p.xz()) > 1.0,
            "{} is too close to the mesh",
            st.id
        );
        if !st.camera.flying {
            assert!(w.sample(p.xz()).edge >= 0., "{} is wet", st.id)
        }
    }
    j.tour(w);
    let mut minimum = 1000f32;
    let mut maximum = 0f32;
    let mut seen = 0;
    for i in 0..1800 {
        let p = j.camera.eye;
        assert!(p.is_finite() && j.camera.matrix(1.6).is_finite());
        let clearance = p.y - w.floor(p.xz());
        assert!(clearance > 1.20);
        if i % 4 == 0 {
            minimum = minimum.min(p.y - land(p.xz()))
        }
        maximum = maximum.max(clearance);
        seen |= 1 << j.index;
        if !j.touring {
            break;
        }
        j.tick(w, 0.1);
    }
    println!("Tour minimum mesh clearance {minimum:.2} m, max height {maximum:.0} m");
    assert!(minimum > 0.65 && maximum < 650.);
    assert_eq!(seen, 127);
    assert!(!j.touring);
    assert_eq!(j.camera.eye, j.stops[6].camera.eye);
}

#[test]
fn moving_and_returning_preserves_the_same_plants() {
    let w = world();
    let mut plants = Plants::new(w);
    let stops = stations(w);
    let mut prepare = |k: usize, enabled: bool| {
        plants.prepare(w, &stops[k].camera, 1.55, enabled);
        assert!(plants.instances.len() * 32 < 16 << 20);
        bytemuck::cast_slice::<_, u8>(&plants.instances).to_vec()
    };
    let first = prepare(4, true);
    let bare = prepare(4, false);
    assert!(bare.len() < first.len());
    prepare(2, true);
    assert_eq!(first, prepare(4, true));
}

#[test]
fn shaders_parse_and_validate_without_a_gpu() {
    use wgpu::naga::{
        front::wgsl,
        valid::{Capabilities, ValidationFlags, Validator},
    };
    for path in ["src/valley.wgsl", "src/overlay.wgsl"] {
        let source = std::fs::read_to_string(path).unwrap();
        let module = wgsl::parse_str(&source)
            .unwrap_or_else(|e| panic!("{path}: {}", e.emit_to_string(&source)));
        Validator::new(ValidationFlags::all(), Capabilities::default())
            .validate(&module)
            .unwrap();
    }
}
