"""Sample FBX takes to world poses at 60 Hz for motion_library.py.

usage: python3 sample_fbx.py <output folder> <take.fbx> ...
Runs with the bpy module, or: blender -b -P sample_fbx.py -- <output folder> <take.fbx> ..."""
import base64
import json
import re
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

# Blender is z up, the game is y up.
UPRIGHT = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))


def packed(a):
    return base64.b64encode(np.asarray(a, 'f4').tobytes()).decode()


def sample(path, out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(path), use_anim=True, ignore_leaf_bones=False, automatic_bone_orientation=False)
    rig = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
    if rig is None or not rig.animation_data:
        print('No skeleton take in', path)
        return
    scene = bpy.context.scene
    start, end = rig.animation_data.action.frame_range
    fps = scene.render.fps/scene.render.fps_base
    names, world = [b.name for b in rig.data.bones], rig.matrix_world.copy()

    def grab(matrix):
        turns, places = [], []
        for name in names:
            p, q, _ = (UPRIGHT@world@matrix(name)).decompose()
            turns.append((q.x, q.y, q.z, q.w))
            places.append(tuple(p))
        return turns, places

    q0, p0 = grab(lambda n: rig.data.bones[n].matrix_local)
    count = int(round((end-start)/fps*60))+1
    q, p = [], []
    for k in range(count):
        t = start+(end-start)*k/max(1, count-1)
        scene.frame_set(int(t), subframe=t-int(t))
        turns, places = grab(lambda n: rig.pose.bones[n].matrix)
        q.append(turns)
        p.append(places)
    name = Path(path).stem
    bones = [re.sub(r'^mixamorig\d*[:_]?', '', b) for b in names]
    (Path(out)/(name+'.json')).write_text(json.dumps(dict(name=name, duration=(end-start)/fps, frames=count, bones=bones,
                                                          q0=packed(q0), p0=packed(p0), q=packed(q), p=packed(p))))
    print(name, round((end-start)/fps, 2), 's', count, 'frames', len(names), 'bones')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    Path(args[0]).mkdir(parents=True, exist_ok=True)
    for take in args[1:]:
        sample(take, args[0])
