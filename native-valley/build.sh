#!/bin/sh
# Run explicitly to build. The finished player has no network or Node dependency.
set -eu
cd "$(dirname "$0")"
. ./env.sh
command -v cargo >/dev/null 2>&1 || { echo 'Install Rust or run ./tools/bootstrap-mac.sh first.' >&2; exit 1; }
if [ ! -f cache/snapshot.json ] || [ "${1:-}" = "--rebake" ]; then
  if [ ! -d node_modules/@napi-rs/canvas ] || [ ! -d node_modules/playwright-core ]; then
    npm ci --no-audit --no-fund
  fi
  npm run bake
fi
node tools/check-inputs.mjs
cargo build --release --locked
