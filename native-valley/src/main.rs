mod app;
mod camera;
mod capture;
mod flora;
mod graphics;
mod ground;
mod mesh;
mod overlay;

fn main() {
    let initial = std::env::current_dir().unwrap();
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let bundle = dir.join("../Resources/native-valley");
            if bundle.join("cache/terrain.json").is_file() {
                std::env::set_current_dir(bundle).unwrap();
            } else if dir.join("../../cache/terrain.json").is_file() {
                std::env::set_current_dir(dir.join("../..")).unwrap();
            }
        }
    }
    let args = std::env::args().collect::<Vec<_>>();
    let opt = |name: &str| {
        args.iter()
            .position(|a| a == name)
            .map(|i| args.get(i + 1).expect("missing value").as_str())
    };
    let frames = opt("--frames").unwrap_or("0").parse::<u32>().unwrap();
    assert!(frames <= 600);
    let (a, b) = opt("--size").unwrap_or("1120x720").split_once('x').unwrap();
    let size = (a.parse::<u32>().unwrap(), b.parse::<u32>().unwrap());
    assert!((240..=4096).contains(&size.0) && (160..=4096).contains(&size.1));
    let w = ground::World::load();
    if let Some(out) = opt("--capture") {
        capture::run(
            &w,
            &initial.join(out),
            frames,
            size,
            opt("--only"),
            !args.iter().any(|a| a == "--bare"),
        );
    } else if let Some(path) = opt("--tour-trace") {
        capture::trace(&w, &initial.join(path), size);
    } else {
        app::play(w, args.iter().any(|a| a == "--smoke"));
    }
}

#[cfg(test)]
mod tests;
