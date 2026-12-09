#!/usr/bin/env bash
set -euo pipefail

app_dir="$(cd "$(dirname "$0")" && pwd)"
repo_dir="$(dirname "$app_dir")"
sdk="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Library/Android/sdk}}"
build_tools="$sdk/build-tools/36.0.0"
platform="$sdk/platforms/android-36/android.jar"
output="${1:-$app_dir/dist/cajas-expedition-tv-test.apk}"
keystore="${CAJAS_TV_KEYSTORE:-$HOME/.android/debug.keystore}"
scratch="$(mktemp -d "${TMPDIR:-/tmp}/cajas-apk.XXXXXXXX")"
trap 'rm -rf "$scratch"' EXIT

for tool in "$build_tools/aapt2" "$build_tools/d8" "$build_tools/apksigner" "$build_tools/zipalign"; do
    if [[ ! -x "$tool" ]]; then
        echo "Install Android SDK Build-Tools 36.0.0 in $sdk." >&2
        exit 1
    fi
done
if [[ ! -f "$platform" ]]; then
    echo "Install Android SDK Platform 36 in $sdk." >&2
    exit 1
fi
if [[ ! -f "$keystore" ]]; then
    mkdir -p "$(dirname "$keystore")"
    keytool -genkeypair -noprompt -keystore "$keystore" -storepass android -keypass android \
        -alias androiddebugkey -dname 'CN=Android Debug,O=Android,C=US' -keyalg RSA -validity 10000
fi

node --input-type=module - "$repo_dir" "$scratch/assets" <<'NODE'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const [, , source, target] = process.argv;
for (const file of JSON.parse(readFileSync(join(source, 'files.json'), 'utf8'))) {
    const destination = join(target, file);
    mkdirSync(dirname(destination), { recursive: true });
    try {
        copyFileSync(join(source, file), destination);
    } catch (error) {
        // The optional orthophoto study can be absent in a normal checkout.
        if (error.code !== 'ENOENT' || file !== '/experiments/flight/data/scenery.json') throw error;
    }
}
NODE

mkdir -p "$scratch/classes" "$scratch/dex" "$(dirname "$output")"
javac --release 17 -cp "$platform" -d "$scratch/classes" "$app_dir"/src/org/cajas/expedition/tv/*.java
jar cf "$scratch/classes.jar" -C "$scratch/classes" .
"$build_tools/d8" --release --min-api 26 --lib "$platform" --output "$scratch/dex" "$scratch/classes.jar"
"$build_tools/aapt2" compile --dir "$app_dir/res" -o "$scratch/resources.zip"
link_flags=()
if [[ "${CAJAS_TV_INSPECT:-0}" == 1 ]]; then link_flags+=(--debug-mode); fi
"$build_tools/aapt2" link ${link_flags[@]+"${link_flags[@]}"} -I "$platform" \
    --manifest "$app_dir/AndroidManifest.xml" -A "$scratch/assets" \
    -o "$scratch/base.apk" "$scratch/resources.zip"
zip -q -j "$scratch/base.apk" "$scratch/dex/classes.dex"
"$build_tools/zipalign" -f 4 "$scratch/base.apk" "$scratch/aligned.apk"
"$build_tools/apksigner" sign --ks "$keystore" --ks-pass pass:android --key-pass pass:android \
    --ks-key-alias androiddebugkey --v4-signing-enabled false --out "$output" "$scratch/aligned.apk"
"$build_tools/apksigner" verify "$output"
echo "Built $output"
