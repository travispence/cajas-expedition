#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x target/release/rio-llaviucu ] || [ ! -f cache/snapshot.json ]; then
  ./build.sh
fi
exec target/release/rio-llaviucu "$@"
