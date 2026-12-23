"""Heads for the student rig: sculpt from visage.py, colour from skin_paint.py."""
from math import sin, cos, pi, exp
import bpy
import cv2
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import visage
from couture import finish
from skin_paint import paint

EYE = visage.EYE_LEVEL


def smooth(x, a, b):
    v = max(0, min(1, (x-a)/(b-a)))
    return v*v*(3-2*v)


def scalp_fn(head):
    """Hair base that hugs this skull. u runs around the head from the nape."""
    tree = BVHTree.FromPolygons([tuple(v) for v in head.p], [tuple(int(i) for i in t) for t in head.tris])

    def scalp(u, t, lift=1.032):
        a = (u-.5)*2*pi
        front = smooth(cos(a), .02, .82)
        y = .1212-t*(.1290-.0745*front-.0117*exp(-(a/.42)**2)+.0404*smooth(-cos(a), 0, .92))
        y = min(y, .1208)
        o = Vector((0, min(y, .112), -.004))
        d = Vector((sin(a), max(0, y-.112)*9, cos(a))).normalized()
        hit = tree.ray_cast(o, d)[0]
        x, h, z = hit if hit else (0, y, 0)
        if y > .112:
            k = max(0, 1-((y-.112)/.0092)**2)**.5
            x, z, h = x*k, -.004+(z+.004)*k, y
        return x*lift, EYE+h+.002, -(z+.004)*lift+.004
    return scalp


def solid(g, part_points, colors, tris, bones):
    m = g['Surface']()
    for p, c, w in zip(part_points, colors, bones):
        m.point((p[0], EYE+p[1], -p[2]), tuple(c), w)
    m.tris = [tuple(int(i) for i in t) for t in tris]
    return m


def keys(g, ob, offsets):
    if not ob.data.shape_keys:
        ob.shape_key_add(name='Basis')
    base = np.zeros(len(ob.data.vertices)*3)
    ob.data.shape_keys.key_blocks[0].data.foreach_get('co', base)
    for name, d in offsets.items():
        key = ob.shape_key_add(name=name, from_mix=False)
        # game axes (x, y, -z) to Blender (x, z, y)
        key.data.foreach_set('co', base+np.stack([d[:, 0], d[:, 2], d[:, 1]], 1).ravel())


def shade(ob, n):
    ob.data.normals_split_custom_set_from_vertices(np.stack([n[:, 0], n[:, 2], n[:, 1]], 1).tolist())


def portrait(g, sex):
    head = visage.Head(sex)
    g['head'] = head
    g['scalp'] = scalp_fn(head)
    image, k = paint(head)
    path = g['ROOT']/('src/actors/assets/textiles/portrait-'+sex+'.png')
    cv2.imwrite(str(path), image[:, :, ::-1], [cv2.IMWRITE_PNG_COMPRESSION, 9])
    source, p = k['source'], head.p[k['source']]
    bones, white = visage.weights(p, sex), np.ones((len(p), 3))
    move = visage.morphs(head)
    # The collar end of the throat is its own piece: distant bodies need it.
    split = visage.LOW+.060
    low = [q for q in k['faces'] if max(p[i, 1] for i in q) < split+.012]
    high = [q for q in k['faces'] if min(p[i, 1] for i in q) > split-.004]

    def skin(name, faces, morph):
        use = sorted({i for q in faces for i in q})
        at = {v: j for j, v in enumerate(use)}
        tris = visage.triangles([[at[i] for i in q] for q in faces])
        m = solid(g, p[use], white[use], tris, [bones[i] for i in use])
        ob = finish(m, name+sex, 'Portrait'+sex, k['uv'][use].tolist())
        shade(ob, head.n[source][use])
        ob['tone'] = [round(float(v)) for v in k['tone']]
        if morph:
            keys(g, ob, {n: d[0][source][use] for n, d in move.items()})
        return ob
    face = skin('Face', high, True)
    tex = bpy.data.images.load(str(path), check_existing=True)
    tex.reload()
    tex.pack()
    tree = face.data.materials[0].node_tree
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image, node.location = tex, (-370, 210)
    tree.links.new(node.outputs[0], tree.nodes['Principled BSDF'].inputs['Base Color'])
    skin('Neckline', low, False)
    for name, part, column in (('Gaze', visage.eyes(head), None), ('Lids', visage.lashes(head), 1), ('Lips', visage.mouth(head), 2)):
        q = np.array(part.p)
        ob = finish(solid(g, q, part.c, part.tris, part.w), name+sex, part.material)
        if name == 'Gaze':
            back = np.zeros_like(q)
            back[:, 2] = -.0032
            keys(g, ob, {'Blink': back})
        else:
            used = {n: d[column] for n, d in move.items() if np.abs(d[column]).max() > 1e-6}
            keys(g, ob, used)
    # Brows are part of the skin and move with it. The slot stays for the wardrobe.
    c = np.array([[0, .02, .02], [.0005, .02, .02], [0, .0205, .02]])
    keys(g, finish(solid(g, c, np.full((3, 3), .05), [(0, 1, 2)], [{'Skull': 1}]*3), 'Brow'+sex, 'BrowFiber'),
         {'Brow': np.zeros((3, 3))})
