#!/bin/sh
# Rebuild the site's robot models: MJCF/URDF + STL -> glTF (build.py) -> simplified, meshopt-compressed GLB.
# -si 0.12 keeps ~12% of triangles; -kn/-ke keep joint node names and their extras.
set -e
RAW="${TMPDIR:-/tmp}/robots-raw"
python3 "$(dirname "$0")/build.py" "$RAW"
for r in so101 yam; do npx gltfpack -i "$RAW/$r.glb" -o "public/robots/$r.glb" -si 0.12 -kn -ke -cc -noq; done
