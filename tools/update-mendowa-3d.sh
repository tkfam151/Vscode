#!/bin/sh
# Copies the Mendowa Ramen 3D model into the site, behind the passcode page at
# classcode.net/mendowa-3d-model. Run it again whenever the model changes:
#
#   tools/update-mendowa-3d.sh /path/to/mendowa-3d/source
#
# The model's files go, unchanged, into a folder named after the passcode's
# SHA-256 (first 16 characters), so the passcode itself never appears in the site.
# To change the passcode, set PASSCODE and move the folder:
#   PASSCODE=newcode tools/update-mendowa-3d.sh /path/to/source
# and remove the old folder under docs/mendowa-3d-model/.
set -eu
src=${1:?usage: tools/update-mendowa-3d.sh /path/to/model/source}
pass=${PASSCODE:-mendowa}
key=$(printf %s "$pass" | tr "A-Z" "a-z" | sha256sum | cut -c1-16)
dir=$(cd "$(dirname "$0")/.." && pwd)/docs/mendowa-3d-model
[ -f "$src/index.html" ] || { echo "no index.html in $src" >&2; exit 1; }
rm -rf "$dir/$key"
mkdir -p "$dir/$key"
cp -R "$src"/. "$dir/$key"/
echo "model copied to docs/mendowa-3d-model/$key/ (passcode: $pass)"
