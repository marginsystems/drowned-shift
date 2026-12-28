#!/bin/bash
# On a machine: a Python with what the workshop needs, once. Then runs the lines it is given one after the other: bash tools/weapons/models/python.sh 'python -B ...'
at=/tmp/workshop
if [ ! -x "$at/bin/python" ]; then
  if ! command -v uv >/dev/null; then curl -LsSf https://astral.sh/uv/install.sh -o /tmp/uv.sh && env UV_INSTALL_DIR=/tmp/uv INSTALLER_NO_MODIFY_PATH=1 sh /tmp/uv.sh >/dev/null 2>&1; export PATH=/tmp/uv:$PATH; fi
  # Blender's kernel asks for one version of Python and no other.
  uv venv -q --python 3.13 "$at" && uv pip install -q --python "$at/bin/python" numpy scipy pillow brotli bpy || { "$at/bin/python" -m pip --version; exit 1; }
fi
export PATH=$at/bin:$PATH
for line in "$@"; do bash -c "$line" || exit $?; done
