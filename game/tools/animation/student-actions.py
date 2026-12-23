"""Edit original upper-body keys on a copy of the existing rig. No geometry generation."""
from math import radians
from pathlib import Path

import bpy
from mathutils import Quaternion, Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / '../local/exports/student-actions'

# Right heel strike, loading, passing, release, left heel strike and return.
# Keys in degrees: upper arm pitch, elbow flexion, wrist pitch, arm clearance, finger curl.
KEYS = {
    'Idle': [(-6, 13, -3, 6.4, 18), (-5, 14, -4, 6.4, 16), (-6, 12, -3, 6.4, 18), (-7, 14, -2, 6.4, 20),
             (-6, 13, -3, 6.4, 18), (-6, 12, -4, 6.4, 17), (-5, 13, -3, 6.4, 16), (-6, 15, -2, 6.4, 18)],
    'Walk': [(-24, 11, -1, 6, 20), (-21, 10, 2, 6, 18), (-10, 14, 0, 7, 17), (3, 22, -5, 6, 21),
             (10, 28, -8, 6, 23), (7, 25, -7, 6, 22), (-4, 20, -5, 7, 21), (-17, 15, -3, 6, 20)],
    'Run': [(-60, 63, -4, 10, 54), (-54, 59, -3, 9, 51), (-29, 66, -2, 9, 50), (2, 80, -5, 8, 54),
            (19, 88, -7, 7, 57), (11, 85, -9, 7, 56), (-15, 80, -6, 9, 54), (-43, 72, -5, 10, 55)]
}


CLEARANCE = {'Sprint': 2.5, 'Slow Walk': 2.0, 'Walk Start': 2.0, 'Fast Walk': 2.5,
             'Jog': 2.5, 'Hard Stop': 2.0}


def arm_clearance(rig, name, degrees):
    # Offset only the two upper arms in bind space. A second export must be idempotent.
    action = bpy.data.actions[name]
    delta = degrees - action.get('arm_clearance_deg', 0.)
    if abs(delta) < 1e-6:
        return
    rig.animation_data.action = action
    rig.animation_data.action_slot = action.slots[0]
    curves = action.layers[0].strips[0].channelbags[0].fcurves
    for side,prefix in [(-1,'L'),(1,'R')]:
        bone = rig.pose.bones[prefix+'Arm']
        axis = bone.bone.matrix_local.to_quaternion().inverted() @ Vector((0,-side,0))
        offset = Quaternion(axis,radians(delta))
        channel = sorted((c for c in curves if c.data_path == bone.path_from_id('rotation_quaternion')),
                         key=lambda c:c.array_index)
        if len(channel) != 4:
            raise ValueError(f'Missing {name} upper arm keys')
        frames = range(int(action.frame_range[0]),int(action.frame_range[1])+1)
        values = [Quaternion(tuple(c.evaluate(i) for c in channel)).normalized() @ offset for i in frames]
        for curve in channel:
            curves.remove(curve)
        for i,q in zip(frames,values):
            bone.rotation_quaternion = q
            bone.keyframe_insert('rotation_quaternion',frame=i,group=bone.name)
    action['arm_clearance_deg'] = degrees


def key_arms(rig, skip=()):
    for name, degrees in CLEARANCE.items():
        if name not in skip:
            arm_clearance(rig, name, degrees)
    for name, keys in KEYS.items():
        if name in skip:
            continue
        action = bpy.data.actions[name]
        rig.animation_data.action = action
        channels = action.layers[0].strips[0].channelbags[0].fcurves
        length = int(action.frame_range[1])
        for side, prefix in [(-1, 'L'), (1, 'R')]:
            joints = {prefix + n for n in ['Arm', 'Forearm', 'Palm', *('Digit%d' % i for i in range(5))]}
            for curve in list(channels):
                if any(curve.data_path == f'pose.bones["{n}"].rotation_quaternion' for n in joints):
                    channels.remove(curve)
            prev = {}
            for i in range(9):
                pitch, bend, wrist, flare, curl = keys[(i + (4 if side < 0 else 0)) % 8]
                rotations = {'Arm': (pitch, -side * (8 if name == 'Run' else 3), side * flare),
                             'Forearm': (bend, -side * 7, 0), 'Palm': (wrist, 0, -side * 2)}
                for j, factor in enumerate([.8, .98, 1.08, 1.16, .56]):
                    rotations[f'Digit{j}'] = (1, 0, -side * curl * factor)
                for joint, (x, y, z) in rotations.items():
                    b = rig.pose.bones[prefix + joint]
                    basis = b.bone.matrix_local.to_quaternion()
                    q = (basis.inverted() @ Quaternion((1, 0, 0), radians(x))
                         @ Quaternion((0, 0, 1), radians(y)) @ Quaternion((0, -1, 0), radians(z)) @ basis)
                    if joint in prev and prev[joint].dot(q) < 0:
                        q.negate()
                    prev[joint] = q
                    b.rotation_quaternion = q
                    b.keyframe_insert('rotation_quaternion', frame=i * length / 8, group=b.name)
        for curve in channels:
            if any(f'"{p}{j}' in curve.data_path for p in 'LR' for j in ('Arm', 'Forearm', 'Palm', 'Digit')):
                curve.auto_smoothing = 'CONT_ACCEL'
                curve.update()
    rig.animation_data.action = bpy.data.actions['Idle']
    bpy.context.scene.frame_set(0)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    for sex in 'MF':
        src = ROOT / f'art/characters/blender/Student{sex}.blend'
        bpy.ops.wm.open_mainfile(filepath=str(src), load_ui=False, use_scripts=False)
        rig = bpy.data.objects['ShundeStudent']
        key_arms(rig)
        # Both the delivery folder and the candidate folder sit three levels below ROOT.
        for image in bpy.data.images:
            if image.source != 'FILE' or not image.packed_file:
                continue
            folder = 'art/characters/references' if image.name == 'TOON.png' else 'src/actors/assets/textiles'
            target = ROOT / folder / image.name
            if target.is_file() and image.packed_file.data == target.read_bytes():
                image.filepath_raw = bpy.path.relpath(str(target), start=str(src.parent))
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT / src.name), compress=True, copy=True, relative_remap=False)
        if sex == 'M':
            bpy.ops.object.select_all(action='DESELECT')
            rig.select_set(True)
            bpy.context.view_layer.objects.active = rig
            bpy.ops.export_scene.gltf(filepath=str(OUT / 'actions.glb'), use_selection=True,
                                      export_format='GLB', export_animation_mode='ACTIONS',
                                      export_frame_range=False, export_frame_step=1, export_yup=True)
