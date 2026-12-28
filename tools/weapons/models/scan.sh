#!/bin/bash
# The raw files of a Poly Haven model as plain glTF with 2K pictures: tools/weapons/models/scan.sh <name> <folder>. For a machine, never into public/.
set -e
mkdir -p "$2/textures"
curl -sfL -A 'gun-workshop' "https://api.polyhaven.com/files/$1" -o "$2/files.json"
python3 - "$2" <<'PY'
import json, subprocess, sys, os
to = sys.argv[1]
g = json.load(open(os.path.join(to, 'files.json')))['gltf']['2k']['gltf']
for name, url in [('scene.gltf', g['url'])] + [(k, v['url']) for k, v in g['include'].items()]:
    path = os.path.join(to, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['curl', '-sfL', '-A', 'gun-workshop', url, '-o', path], check=True)
    print(name, os.path.getsize(path))
PY
