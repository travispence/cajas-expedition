# Source from the prototype directory to use a private toolchain if present.
if [ -x "$PWD/.toolchain/cargo/bin/cargo" ]; then
  export CARGO_HOME="$PWD/.toolchain/cargo" RUSTUP_HOME="$PWD/.toolchain/rustup"
  export PATH="$CARGO_HOME/bin:$PATH"
fi
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-2}"
