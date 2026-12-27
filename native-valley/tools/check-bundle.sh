#!/bin/sh
# Start the actual bundle executable outside the checkout. The smoke command
# resizes the window, tests controls, captures the state and exits by itself.
set -eu
cd "$(dirname "$0")/.."
root="$PWD"
app="$root/dist/Llaviucu.app"
test -x "$app/Contents/MacOS/rio-llaviucu"
node tools/check-inputs.mjs "$app/Contents/Resources/native-valley/cache"
cmp src/valley.wgsl "$app/Contents/Resources/native-valley/src/valley.wgsl"
codesign --verify --deep --strict "$app"
cd "${TMPDIR:-/private/tmp}"
export VALLEY_SMOKE_DIR="$root/runs/bundle-smoke"
"$app/Contents/MacOS/rio-llaviucu" --smoke
"$app/Contents/MacOS/rio-llaviucu" --tour-trace "$root/runs/bundle-tour" --size 496x312
codesign --verify --deep --strict --verbose=1 "$app"
