#!/usr/bin/env bash
# Copies the brand pictures, logos and fonts the viewer page needs into the API
# Worker's static assets, so the page works with no outside requests.
# Run it after a change to brand/ or the app's fonts, and commit the result.
set -euo pipefail
cd "$(dirname "$0")/.."
out=workers/api/public
rm -rf "$out"
mkdir -p "$out/img" "$out/fonts" "$out/audio"
cp brand/imagery/*.webp "$out/img/"
cp brand/logo/*.svg "$out/img/"
cp apps/mobile/assets/fonts/Figtree.ttf apps/mobile/assets/fonts/Shrikhand-Regular.ttf "$out/fonts/"
cp apps/mobile/assets/audio/wrapsody-jingle.mp3 "$out/audio/"
echo "Synced viewer assets into $out"
