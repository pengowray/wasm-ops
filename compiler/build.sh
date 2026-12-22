#!/bin/sh
# Builds wat-compiler.wasm, which is committed so that the site can be built
# without Rust. Run it after changing src/lib.rs or a version in Cargo.toml.
set -e
cd "$(dirname "$0")"
cargo build --release --locked --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/wat_compiler.wasm wat-compiler.wasm
ls -l wat-compiler.wasm
