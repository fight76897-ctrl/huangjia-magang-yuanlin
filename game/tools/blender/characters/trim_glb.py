"""Round the float attributes of a GLB so that it packs well.

The release is one HTML file with a hard size limit and carries this model
gzipped. Digits far below what a screen can show would only take up space.

usage: python3 trim_glb.py <model.glb>"""
import json
import struct
import sys
from pathlib import Path

import numpy as np

# Steps are powers of two: .06 mm for places, .1 degrees for normals and an
# eighth of a texel on a 1K atlas.
STEP = {'POSITION': 2**-14, 'NORMAL': 2**-9, 'TEXCOORD_0': 2**-13}


def trim(path):
    path = Path(path)
    data = path.read_bytes()
    assert data[:4] == b'glTF' and struct.unpack('<I', data[8:12])[0] == len(data)
    n = struct.unpack('<I', data[12:16])[0]
    doc, body = json.loads(data[20:20+n]), bytearray(data[28+n:])
    views, done = doc['bufferViews'], set()

    def tidy(accessor, step):
        """Round one accessor in place. Neighbouring parts share the grid, so seams stay shut."""
        assert accessor['componentType'] == 5126
        for part in (accessor, accessor.get('sparse', {}).get('values')):
            if not part or 'bufferView' not in part:
                continue
            view = views[part['bufferView']]
            assert 'byteStride' not in view
            width = {'VEC2': 2, 'VEC3': 3}[accessor['type']]
            count = accessor['count'] if part is accessor else accessor['sparse']['count']
            at = view.get('byteOffset', 0)+part.get('byteOffset', 0)
            if at in done:
                continue
            done.add(at)
            values = np.frombuffer(body, '<f4', count*width, at)
            fine = (np.round(values.astype('f8')/step)*step).astype('<f4')+np.float32(0)   # no negative zeros
            body[at:at+fine.nbytes] = fine.tobytes()
            if 'min' in accessor and part is accessor and 'sparse' not in accessor:
                fine = fine.reshape(-1, width)
                accessor['min'], accessor['max'] = [f(axis=0).astype(float).tolist() for f in (fine.min, fine.max)]
        if 'sparse' in accessor and 'min' in accessor:
            for key, edge in (('min', np.floor), ('max', np.ceil)):
                accessor[key] = (edge(np.array(accessor[key])/step)*step).tolist()

    for mesh in doc['meshes']:
        # Foot contact is solved to a micrometre on the treads.
        exact = {'POSITION'} if mesh['name'].startswith('Soles') else set()
        for primitive in mesh['primitives']:
            for attributes in [primitive['attributes'], *primitive.get('targets', [])]:
                for name, step in STEP.items():
                    if name in attributes and name not in exact:
                        tidy(doc['accessors'][attributes[name]], step)
    text = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    text += b' '*(-len(text) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28+len(text)+len(body))+struct.pack('<I4s', len(text), b'JSON')+text
                     + struct.pack('<I4s', len(body), b'BIN\0')+body)


if __name__ == '__main__':
    trim(sys.argv[1])
