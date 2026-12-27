#!/bin/sh
# Self-contained local arm64 bundle. Only the 17 listed inputs are shipped.
set -eu
cd "$(dirname "$0")/.."
test "$(uname -sm)" = 'Darwin arm64'
if [ "${1:-}" != "--built" ]; then ./build.sh; fi
node tools/check-inputs.mjs
app=dist/Llaviucu.app
res="$app/Contents/Resources"
root="$res/native-valley"
mkdir -p "$app/Contents/MacOS" "$root/src" "$root/cache/flight/data/polylepis" "$root/cache/flight/llaviucu"
cp target/release/rio-llaviucu "$app/Contents/MacOS/"
cp src/valley.wgsl "$root/src/"
for file in snapshot.json models.json ground.f32 terrain.json forest.json indices.u32 vertices.f32 plant-atlas.png turf.rgba; do
  cp "cache/$file" "$root/cache/"
done
for file in data/aerial.webp data/land-cover.bin data/polylepis/bark.webp data/polylepis/moss.webp data/polylepis/leaves.webp llaviucu/terrain.json llaviucu/erratic.webp llaviucu/streambed.webp llaviucu/valley.webp; do
  cp "cache/flight/$file" "$root/cache/flight/$file"
done
cp cache/source/experiments/flight/DATA-SOURCES.md cache/source/experiments/flight/vendor/THREE-LICENSE.txt "$res/"
cp NOTICES.md "$res/"
node tools/check-inputs.mjs "$root/cache"
node tools/icon.mjs
iconutil -c icns cache/Valley.iconset -o "$res/Valley.icns"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
<key>CFBundleIdentifier</key><string>org.cajasexpedition.llaviucu-prototype</string>
<key>CFBundleName</key><string>Llaviucu</string>
<key>CFBundleDisplayName</key><string>Llaviucu</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleShortVersionString</key><string>0.1.0</string>
<key>CFBundleExecutable</key><string>rio-llaviucu</string>
<key>CFBundleIconFile</key><string>Valley.icns</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSHighResolutionCapable</key><true/>
<key>LSApplicationCategoryType</key><string>public.app-category.simulation-games</string>
</dict>
</plist>
PLIST
plutil -lint "$app/Contents/Info.plist"
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict --deep --verbose=1 "$app"
du -sh "$app"
