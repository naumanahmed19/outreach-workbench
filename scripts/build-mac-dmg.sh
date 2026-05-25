#!/usr/bin/env bash
set -euo pipefail

target="${1:-universal-apple-darwin}"

case "$target" in
  universal-apple-darwin|aarch64-apple-darwin|x86_64-apple-darwin)
    ;;
  *)
    echo "Unsupported macOS target: $target" >&2
    exit 2
    ;;
esac

for rustup_dir in /opt/homebrew/opt/rustup/bin /usr/local/opt/rustup/bin; do
  if [ -x "$rustup_dir/rustup" ]; then
    export PATH="$rustup_dir:$PATH"
    break
  fi
done

if command -v rustup >/dev/null 2>&1; then
  if [ "$target" = "universal-apple-darwin" ]; then
    rustup target list --installed | grep -qx "aarch64-apple-darwin" || {
      echo "Missing Rust target: aarch64-apple-darwin" >&2
      echo "Run: rustup target add aarch64-apple-darwin" >&2
      exit 1
    }
    rustup target list --installed | grep -qx "x86_64-apple-darwin" || {
      echo "Missing Rust target: x86_64-apple-darwin" >&2
      echo "Run: rustup target add x86_64-apple-darwin" >&2
      exit 1
    }
  else
    rustup target list --installed | grep -qx "$target" || {
      echo "Missing Rust target: $target" >&2
      echo "Run: rustup target add $target" >&2
      exit 1
    }
  fi
fi

tauri build --target "$target" --bundles dmg --no-sign
