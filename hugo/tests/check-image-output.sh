#!/bin/sh
set -eu

if [ "$#" -ne 1 ]; then
  echo "Usage: sh tests/check-image-output.sh <hugo-output-directory>" >&2
  exit 2
fi

root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
output=$(CDPATH= cd -- "$1" && pwd)

awk -F '"' '/^- old: / { old = $2 } /^  source: / { print old, $2 }' "$root/data/legacy_images.yml" |
while read -r old source; do
  if ! cmp -s "$root/static$source" "$output$old"; then
    echo "Missing or changed legacy image: $old" >&2
    exit 1
  fi
done

page="$output/projects/icarus/index.html"
image=$(grep -Eo '/site-media/images/library/projects/icarus-image2_hu_[^" >]+\.webp' "$page" | head -n 1)
test -n "$image" && test -s "$output$image"
project_image=$image

gallery="$output/gallery/index.html"
variants=$(grep -Eo '/site-media/images/library/gallery/ert_photo_01_hu_[^" >]+\.webp' "$gallery" | sort -u)
test "$(printf '%s\n' "$variants" | wc -l)" -eq 2
for image in $variants; do
  test -s "$output$image"
done

grep -q '/images/library/sponsors/ReqView.svg' "$output/sponsors/index.html"
test -s "$output/images/library/sponsors/ReqView.svg"
if command -v identify >/dev/null 2>&1; then
  sponsor=$(grep -Eo '/site-media/images/library/sponsors/EPFL_hu_[^" >]+\.webp' "$output/sponsors/index.html" | head -n 1)
  test "$(identify -format '%w' "$output$project_image")" = 1600
  test "$(identify -format '%w' "$output$sponsor")" = 768
fi
echo "Image output checks passed."
