#!/bin/sh
# Optional Apple Silicon bootstrap. No changes to login scripts or global Rust.
set -eu
cd "$(dirname "$0")/.."
test "$(uname -sm)" = 'Darwin arm64'
export CARGO_HOME="$PWD/.toolchain/cargo" RUSTUP_HOME="$PWD/.toolchain/rustup"
mkdir -p .toolchain
cd .toolchain
base=https://static.rust-lang.org/rustup/dist/aarch64-apple-darwin
curl --proto '=https' -fLsS --retry 3 "$base/rustup-init" -o rustup-init
curl --proto '=https' -fLsS --retry 3 "$base/rustup-init.sha256" -o rustup-init.sha256
shasum -a 256 -c rustup-init.sha256
chmod u+x rustup-init
./rustup-init -y --no-modify-path --profile minimal --default-toolchain stable --component rustfmt,clippy
