// Offscreen measurements include a completion barrier for each frame. Browser
// measurements use the same poses and a one-pixel readback, independent of vsync.
use crate::{
    camera::{Camera, Journey},
    graphics::{Gpu, Graphics},
    ground::World,
};
use serde_json::{json, Value};
use std::{fs, path::Path, time::Instant};
use wgpu as g;

fn map(gpu: &Gpu, buffer: &g::Buffer) -> Vec<u8> {
    let slice = buffer.slice(..);
    let (send, recv) = std::sync::mpsc::channel();
    slice.map_async(g::MapMode::Read, move |s| send.send(s).unwrap());
    let _ = gpu.device.poll(g::Maintain::Wait);
    recv.recv().unwrap().unwrap();
    let bytes = slice.get_mapped_range().to_vec();
    buffer.unmap();
    bytes
}
pub fn png(gpu: &Gpu, image: &g::Texture, file: &Path) {
    let (width, height) = (image.width(), image.height());
    let stride = (width * 4).div_ceil(256) * 256;
    let buffer = gpu.device.create_buffer(&g::BufferDescriptor {
        label: Some("Read pixels"),
        size: stride as u64 * height as u64,
        usage: g::BufferUsages::MAP_READ | g::BufferUsages::COPY_DST,
        mapped_at_creation: false,
    });
    let mut cmd = gpu.device.create_command_encoder(&Default::default());
    cmd.copy_texture_to_buffer(
        image.as_image_copy(),
        g::TexelCopyBufferInfo {
            buffer: &buffer,
            layout: g::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(stride),
                rows_per_image: Some(height),
            },
        },
        image.size(),
    );
    gpu.queue.submit([cmd.finish()]);
    let bytes = map(gpu, &buffer);
    let mut rgba = Vec::with_capacity((4 * width * height) as usize);
    for row in bytes.chunks_exact(stride as usize) {
        for pixel in row[..4 * width as usize].as_chunks::<4>().0 {
            rgba.extend_from_slice(&[pixel[2], pixel[1], pixel[0], 255]);
        }
    }
    image::save_buffer(file, &rgba, width, height, image::ColorType::Rgba8).unwrap()
}
struct Timer {
    qs: g::QuerySet,
    resolve: g::Buffer,
    staging: g::Buffer,
}
impl Timer {
    fn new(gpu: &Gpu, frames: u32) -> Option<Self> {
        let d = &gpu.device;
        if frames == 0 || !d.features().contains(g::Features::TIMESTAMP_QUERY) {
            return None;
        }
        let qs = d.create_query_set(&g::QuerySetDescriptor {
            label: Some("Full frame"),
            ty: g::QueryType::Timestamp,
            count: 2,
        });
        let resolve = d.create_buffer(&g::BufferDescriptor {
            label: None,
            size: 256,
            usage: g::BufferUsages::QUERY_RESOLVE | g::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        let staging = d.create_buffer(&g::BufferDescriptor {
            label: None,
            size: 16 * frames as u64,
            usage: g::BufferUsages::MAP_READ | g::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        Some(Self {
            qs,
            resolve,
            staging,
        })
    }
    fn stamp(&self, cmd: &mut g::CommandEncoder, i: u32) {
        cmd.resolve_query_set(&self.qs, 0..2, &self.resolve, 0);
        cmd.copy_buffer_to_buffer(&self.resolve, 0, &self.staging, i as u64 * 16, 16);
    }
    fn times(&self, gpu: &Gpu) -> Vec<f64> {
        let ns = gpu.queue.get_timestamp_period() as f64;
        map(gpu, &self.staging)
            .as_chunks::<16>()
            .0
            .iter()
            .filter_map(|pair| {
                let start = u64::from_ne_bytes(pair[..8].try_into().unwrap());
                let end = u64::from_ne_bytes(pair[8..].try_into().unwrap());
                (end > start && start > 0).then(|| (end - start) as f64 * ns * 1e-6)
            })
            .collect()
    }
}
fn summary(a: &[f64]) -> Value {
    if a.is_empty() {
        return Value::Null;
    }
    let mut v = a.to_vec();
    v.sort_by(f64::total_cmp);
    let p = |pct: usize| v[(v.len() * pct).div_ceil(100) - 1];
    json!({"median":p(50),"p90":p(90),"n":a.len()})
}
pub fn sweep(camera: Camera, i: u32, frames: u32) -> Camera {
    let mut c = camera;
    c.yaw += 0.46 * (i as f32 / frames.max(1) as f32 - 0.5);
    c
}
pub fn run(w: &World, out: &Path, frames: u32, size: (u32, u32), only: Option<&str>, plants: bool) {
    let mut journey = Journey::new(w);
    fs::create_dir_all(out).unwrap();
    fs::write(
        out.join("poses.json"),
        serde_json::to_vec_pretty(&journey.stops).unwrap(),
    )
    .unwrap();
    let instance = g::Instance::default();
    let gpu = Gpu::new(&instance, None);
    let start = Instant::now();
    let (width, height) = size;
    let mut graphics = Graphics::new(&gpu, w, width, height);
    graphics.vegetation = plants;
    let texture = gpu.output(width, height);
    let view = texture.create_view(&Default::default());
    let timer = Timer::new(&gpu, frames);
    let info = gpu.adapter.get_info();
    let snapshot: Value = crate::ground::read("cache/snapshot.json");
    let mut report = json!({"snapshot":snapshot["id"],"origin":w.origin.to_array(),"scale":w.scale.to_array(),"adapter":info.name,"backend":format!("{:?}",info.backend),"frames":frames,"size":[width,height],
        "plants":plants,"samples":crate::graphics::SAMPLES,"views":[]});
    println!(
        "GPU prepared in {:.2}s · timestamps {}",
        start.elapsed().as_secs_f32(),
        timer.is_some()
    );
    for k in 0..journey.stops.len() {
        journey.jump(k);
        let st = &journey.stops[k];
        if only.is_some_and(|s| !s.split(',').any(|id| id == st.id)) {
            continue;
        }
        let mut submission = vec![];
        let mut completion = vec![];
        let (mut triangles, mut calls) = (0, 0);
        for j in -(if frames > 0 { 11 } else { 1 })..frames as i32 {
            let c = if j < 0 {
                st.camera
            } else {
                sweep(st.camera, j as u32, frames)
            };
            let tick = Instant::now();
            let mut cmd = gpu.device.create_command_encoder(&Default::default());
            let timing = timer.as_ref().filter(|_| j >= 0);
            graphics.encode(
                &gpu,
                w,
                &c,
                10. + j as f32 / 30.,
                &view,
                &mut cmd,
                timing.map(|t| &t.qs),
            );
            if let Some(t) = timing {
                t.stamp(&mut cmd, j as u32)
            }
            gpu.queue.submit([cmd.finish()]);
            let cpu = tick.elapsed().as_secs_f64() * 1000.;
            let _ = gpu.device.poll(g::Maintain::Wait);
            let done = tick.elapsed().as_secs_f64() * 1000.;
            if j >= 0 {
                submission.push(cpu);
                completion.push(done);
            }
            if j == -1 {
                triangles = graphics.triangles;
                calls = graphics.calls;
                png(&gpu, &texture, &out.join(format!("{}.png", st.id)))
            }
        }
        let times = timer.as_ref().map(|t| t.times(&gpu)).unwrap_or_default();
        let stats = json!({"completion":summary(&completion),"submission":summary(&submission),"gpu":summary(&times)});
        println!(
            "{} · {} triangles · {} calls · {}",
            st.id, triangles, calls, stats
        );
        let entry = json!({"id":st.id,"camera":st.camera,"triangles":triangles,"calls":calls,
            "stats":stats,"completion":completion,"submission":submission,"gpu":times});
        report["views"].as_array_mut().unwrap().push(entry);
        fs::write(
            out.join("native.json"),
            serde_json::to_vec_pretty(&report).unwrap(),
        )
        .unwrap();
    }
    assert!(
        !report["views"].as_array().unwrap().is_empty(),
        "No matching station"
    );
}

// Advance the same tour as the player, including its landing pauses. This
// separate trace exercises streaming and transitions outside the timed pans.
pub fn trace(w: &World, out: &Path, size: (u32, u32)) {
    fs::create_dir_all(out).unwrap();
    let mut j = Journey::new(w);
    let gpu = Gpu::new(&g::Instance::default(), None);
    let mut graphics = Graphics::new(&gpu, w, size.0, size.1);
    let texture = gpu.output(size.0, size.1);
    let view = texture.create_view(&Default::default());
    let mut data = vec![];
    j.tour(w);
    let mut elapsed = 0.;
    for frame in 0..1800 {
        let mut cmd = gpu.device.create_command_encoder(&Default::default());
        graphics.encode(&gpu, w, &j.camera, elapsed + 10., &view, &mut cmd, None);
        gpu.queue.submit([cmd.finish()]);
        let _ = gpu.device.poll(g::Maintain::Wait);
        if frame % 30 == 0 || !j.touring {
            let file = format!("tour-{frame:04}.png");
            png(&gpu, &texture, &out.join(&file));
            data.push(
                json!({"at":elapsed,"frame":file,"from":j.stops[j.index].id,"camera":j.camera}),
            );
        }
        if !j.touring {
            assert_eq!(j.index, j.stops.len() - 1);
            println!(
                "Completed all stops in {elapsed:.1} simulated seconds, {} renders",
                frame + 1
            );
            fs::write(
                out.join("trace.json"),
                serde_json::to_vec_pretty(&data).unwrap(),
            )
            .unwrap();
            return;
        }
        j.tick(w, 0.1);
        elapsed += 0.1;
    }
    panic!("Tour failed to finish");
}
