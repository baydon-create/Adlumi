#!/usr/bin/env bash
# Builds the Chrome Web Store upload: dist/adlumi-<version>.zip
# Contains only the extension itself (no website, store assets, scripts or docs).
# This is the PUBLIC build: Muhra HQ (the team hub) is removed, so the package makes
# no requests beyond those listed in the privacy policy. The team keeps using the
# repo itself, loaded unpacked, which still has Muhra HQ.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(python3 -c "import json; print(json.load(open('manifest.json'))['version'])")
out="dist/adlumi-${version}.zip"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT

cp -R manifest.json icons fonts popup dashboard src "$stage/"
find "$stage" -name '.DS_Store' -delete
rm "$stage/src/lib/hq.js"
sed -i.bak 's/^export const TEAM_BUILD = true;/export const TEAM_BUILD = false;/' "$stage/src/lib/build.js" && rm "$stage/src/lib/build.js.bak"

grep -q '^export const TEAM_BUILD = false;' "$stage/src/lib/build.js" || { echo "TEAM_BUILD flag not switched off" >&2; exit 1; }
if grep -rIl -e 'supabase' -e 'muhrastore' "$stage" >/dev/null; then
  echo "Public package still contains Muhra HQ code:" >&2
  grep -rIl -e 'supabase' -e 'muhrastore' "$stage" >&2
  exit 1
fi

mkdir -p dist
rm -f "$out"
(cd "$stage" && zip -qr "$OLDPWD/$out" .)
echo "Built $out ($(du -h "$out" | cut -f1)) for version ${version} (public build, no Muhra HQ)"
unzip -l "$out" | tail -1
