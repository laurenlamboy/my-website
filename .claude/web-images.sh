#!/bin/bash
# Makes lighter copies of every photo on the photo page for the grid.
# Each images/<path> gets a copy at images/web/<path>: at most 1600px on the
# long edge, JPEG quality 72. The full-size original is still what opens
# in the lightbox. Safe to re-run: only missing or outdated copies are made.
# Run from the project folder: bash .claude/web-images.sh
cd "$(dirname "$0")/.." || exit 1
MAX=1600

grep -o 'data-full="images/[^"]*"' photo.html | sed 's/^data-full="//; s/"$//' | while IFS= read -r src; do
  out="images/web/${src#images/}"
  [ -f "$src" ] || { echo "missing original: $src"; continue; }
  [ -f "$out" ] && [ "$out" -nt "$src" ] && continue
  mkdir -p "$(dirname "$out")"
  w=$(sips -g pixelWidth "$src" | awk '/pixelWidth/{print $2}')
  h=$(sips -g pixelHeight "$src" | awk '/pixelHeight/{print $2}')
  long=$(( w > h ? w : h ))
  if [ "$long" -gt "$MAX" ]; then
    sips -Z "$MAX" -s format jpeg -s formatOptions 72 "$src" --out "$out" >/dev/null
  else
    sips -s format jpeg -s formatOptions 72 "$src" --out "$out" >/dev/null
  fi
  echo "made $out"
done
