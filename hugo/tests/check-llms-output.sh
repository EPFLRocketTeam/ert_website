#!/bin/sh
set -eu

if [ "$#" -ne 1 ]; then
  echo "Usage: sh tests/check-llms-output.sh <hugo-output-directory>" >&2
  exit 2
fi

output=$(CDPATH= cd -- "$1" && pwd)
index="$output/llms.txt"

test -s "$index"
grep -q '^# EPFL Rocket Team$' "$index"
grep -q '^> .' "$index"
grep -q '^## Pages$' "$index"
grep -q '^## Projects$' "$index"
grep -q '^\- \[Open Positions\](https\?://.*/join-us/open-positions/)' "$index"
grep -q '^\- \[Firehorn II\](https\?://.*/projects/firehorn/)' "$index"
grep -Eq '<link rel="?describedby"? type="?text/plain"? href="?/llms\.txt"?>' "$output/index.html"
grep -Eq '<link rel="?describedby"? type="?text/plain"? href="?/llms\.txt"?>' "$output/projects/firehorn/index.html"

entries=$(grep '^[-] ' "$index")
if printf '%s\n' "$entries" | grep -Evq '^[-] \[.+\]\(https?://[^)]+\)(: .+)?$'; then
  echo "LLM index contains an invalid page link" >&2
  exit 1
fi

links=$(printf '%s\n' "$entries" | sed -E 's|^.*\]\(https?://[^/]+(/[^)]*)\)(: .*)?$|\1|')
test -n "$links"
printf '%s\n' "$links" | while IFS= read -r path; do
  if [ ! -f "$output$path" ] && [ ! -f "$output$path/index.html" ]; then
    echo "LLM index links to an unpublished page: $path" >&2
    exit 1
  fi
done

echo "LLM index checks passed."
