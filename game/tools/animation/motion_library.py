"""Fit recorded motion to the 37-bone student rig.

Sources: the project's own Mixamo takes (sampled by sample_fbx.py) and, for the
two swimming strokes that those takes do not cover, the CC0 Mesh2Motion library
(its GLB sampled at 60 Hz into the same JSON layout). Output:
motion-library.json.gz with rotations relative to the parent bone, written in
standing world axes. That is the convention of pose() in
tools/blender/characters/avatar.py, which only needs the packed file.
By default the packed file lives in ../local/mixamo/motion-library.json.gz
so reusable Mixamo keyframe data stays out of the public repository.

usage: motion_library.py <mixamo samples> <mesh2motion samples>"""
import base64
import gzip
import json
import sys
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
DEFAULT_LIBRARY = HERE.parents[2]/'local/mixamo/motion-library.json.gz'
HIP = .903
CHAIN = {'Pelvis': None, 'Spine': 'Pelvis', 'Chest': 'Spine', 'Neck': 'Chest', 'Skull': 'Neck'}
for k in 'LR':
    CHAIN.update({k+'Clavicle': 'Chest', k+'Arm': k+'Clavicle', k+'Forearm': k+'Arm', k+'Palm': k+'Forearm',
                  k+'Thigh': 'Pelvis', k+'Shin': k+'Thigh', k+'Ankle': k+'Shin', k+'Toe': k+'Ankle'})
SOURCE = {'Pelvis': 'pelvis', 'Spine': 'spine_02', 'Chest': 'spine_03', 'Neck': 'neck_01', 'Skull': 'head'}
MIXAMO = {'Pelvis': 'Hips', 'Spine': 'Spine1', 'Chest': 'Spine2', 'Neck': 'Neck', 'Skull': 'Head'}
for k, s in (('L', 'Left'), ('R', 'Right')):
    MIXAMO.update({k+'Clavicle': s+'Shoulder', k+'Arm': s+'Arm', k+'Forearm': s+'ForeArm', k+'Palm': s+'Hand',
                   k+'Thigh': s+'UpLeg', k+'Shin': s+'Leg', k+'Ankle': s+'Foot', k+'Toe': s+'ToeBase'})
for k, s in (('L', 'l'), ('R', 'r')):
    SOURCE.update({k+'Clavicle': 'clavicle_'+s, k+'Arm': 'upperarm_'+s, k+'Forearm': 'lowerarm_'+s, k+'Palm': 'hand_'+s,
                   k+'Thigh': 'thigh_'+s, k+'Shin': 'calf_'+s, k+'Ankle': 'foot_'+s, k+'Toe': 'ball_'+s})


def mul(a, b):
    x1, y1, z1, w1 = np.moveaxis(np.asarray(a, float), -1, 0)
    x2, y2, z2, w2 = np.moveaxis(np.asarray(b, float), -1, 0)
    return np.stack([w1*x2+x1*w2+y1*z2-z1*y2, w1*y2-x1*z2+y1*w2+z1*x2, w1*z2+x1*y2-y1*x2+z1*w2, w1*w2-x1*x2-y1*y2-z1*z2], -1)


def inv(a):
    return np.asarray(a)*np.array([-1, -1, -1, 1])


def rot(q, v):
    q, v = np.asarray(q, float), np.asarray(v, float)
    lead = np.broadcast_shapes(q.shape[:-1], v.shape[:-1])
    q, v = np.broadcast_to(q, lead+(4,)), np.broadcast_to(v, lead+(3,))
    u, w = q[..., :3], q[..., 3:]
    return v+2*np.cross(u, np.cross(u, v)+w*v)


def unit(v):
    return v/np.linalg.norm(v, axis=-1, keepdims=True)


def between(a, b):
    """Shortest rotation that takes direction a to b."""
    a, b = unit(np.asarray(a, float)), unit(np.asarray(b, float))
    return unit(np.concatenate([np.cross(a, b), [1+a@b]]))


def turn(axis, angle):
    angle = np.asarray(angle, float)
    s = np.sin(angle/2)[..., None]*np.asarray(axis, float)
    return np.concatenate([s, np.cos(angle/2)[..., None]], -1)


def nlerp(a, b, t):
    d = (a*b).sum(-1, keepdims=True)
    return unit(a+(np.where(d < 0, -b, b)-a)*t)


X, Y, Z = np.eye(3)
FLIP = turn(Y, np.pi)       # source faces +Z, the campus rig faces -Z


class Take:
    """World poses of one clip, already turned to the campus axes."""

    def __init__(self, path):
        path = Path(path)
        d = json.loads(path.read_text())
        n = len(d['bones'])
        at = {b: i for i, b in enumerate(d['bones'])}
        mix = 'Hips' in at
        names = MIXAMO if mix else SOURCE
        read = lambda doc, key, k: np.frombuffer(base64.b64decode(doc[key]), np.float32).reshape(-1, len(doc['bones']), k).astype(float)
        q, p = read(d, 'q', 4), read(d, 'p', 3)
        # Files of one library share a T pose. A few carry a posed rest, so take it from the walk.
        ref = json.loads((path.parent/('Walk.json' if mix else 'walk.json')).read_text())
        where = {b: i for i, b in enumerate(ref['bones'])}
        q0, p0 = read(ref, 'q0', 4)[0], read(ref, 'p0', 3)[0]
        self.seconds, self.frames = d['duration'], len(q)
        side = lambda v: rot(FLIP, v)
        self.world = {}
        for bone, src in names.items():
            delta = mul(q[:, at[src]], inv(q0[where[src]]))
            self.world[bone] = mul(mul(mul(FLIP, delta), inv(FLIP)), self.align(bone, names, where, p0))
        hips = [names[k+'Thigh'] for k in 'LR']
        k = HIP/p0[where[hips[0]]][1]
        self.hip = (side(p[:, at[hips[0]]])+side(p[:, at[hips[1]]]))/2*k-np.array([0, HIP, 0])
        self.foot = {s: side(p[:, at[names[s+'Ankle']]])*k for s in 'LR'}
        self.toe = {s: side(p[:, at[names[s+'Toe']]])*k for s in 'LR'}
        self.scale = k

    @staticmethod
    def align(bone, names, at, p0):
        """Rotation from the hanging bind limb to the T pose limb."""
        ends = {'Arm': ('Arm', 'Forearm'), 'Forearm': ('Forearm', 'Palm'), 'Palm': ('Forearm', 'Palm'),
                'Thigh': ('Thigh', 'Shin'), 'Shin': ('Shin', 'Ankle')}.get(bone[1:])
        if not ends:
            return np.array([0, 0, 0, 1.])
        a, b = (p0[at[names[bone[0]+e]]] for e in ends)
        d = rot(FLIP, b-a)
        if bone[1:] in ('Thigh', 'Shin'):
            return between(-Y, d)
        lift = turn(Z, (-1 if bone[0] == 'L' else 1)*np.pi/2)     # raise sideways: palm in becomes palm down
        return mul(between(rot(lift, -Y), d), lift)


def resample(a, t):
    """Periodic or clamped sampling at fractional frames."""
    i = np.floor(t).astype(int)
    f = (t-i)[:, None]
    j = np.minimum(i+1, len(a)-1)
    i = np.minimum(i, len(a)-1)
    return a[i], a[j], f


def smooth(x, a, b):
    t = np.clip((np.asarray(x, float)-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def local(world):
    return {b: world[b] if p is None else mul(inv(world[p]), world[b]) for b, p in CHAIN.items()}


def scale_turn(q, k):
    """Weaken or exaggerate rotations."""
    q = np.where(q[..., 3:] < 0, -q, q)
    s = np.linalg.norm(q[..., :3], axis=-1, keepdims=True)
    a = 2*np.arctan2(s, q[..., 3:])*k
    axis = q[..., :3]/np.maximum(s, 1e-9)
    return np.concatenate([axis*np.sin(a/2), np.cos(a/2)], -1)


def cycle(take, axis=2, sign=-1):
    """One stride from right heel strike to right heel strike, in fractional frames."""
    n = take.frames-1
    ahead = sign*(take.foot['R'][:, axis]-take.hip[:, axis])
    a = ahead[:-1]-ahead[:-1].mean()
    # A long take holds several strides: use the strongest repeat.
    spectrum = np.abs(np.fft.rfft(a))
    count = max(1, int(np.argmax(spectrum[1:8]))+1)
    span = n/count
    start = int(np.argmax(a[:int(np.ceil(span))]))
    return start, span, n


def fit(folder, src, frames, loop=True, crop=None, gait=None, start=None, flare=0., arms=1., sway=1., lift=1., curl=16., spine=1., upright=False, climb=False, fade=0):
    """crop: fractions of the take. gait: 'forward', 'left', 'right' or 'back'.
    upright removes the turn of the whole body, climb removes the rise of a stair."""
    take = Take(Path(folder)/(src+'.json'))
    a, b = crop or (0, 1)
    n = take.frames
    t = np.linspace(a*(n-1), b*(n-1), frames+1)
    if gait:
        first, span, total = cycle(take, *{'forward': (2, -1), 'back': (2, 1), 'left': (0, -1), 'right': (0, 1)}[gait])
        t = first+np.linspace(0, span, frames+1)
    elif start is not None:
        t = (np.linspace(0, n-1, frames+1)+start*(n-1)) % (n-1)
    lap = np.floor(t/(n-1)) if gait else np.zeros(len(t))
    t = t-lap*(n-1)
    # A loop cut out of a longer take ends on the frames that lead up to its start.
    lead = smooth(np.arange(len(t)), len(t)-1-fade, len(t)-1)[:, None] if loop and fade else None
    early = np.maximum(t-(t[-1]-t[0]), 0)
    world = {}
    for bone, q in take.world.items():
        i, j, f = resample(q, t)
        world[bone] = nlerp(i, j, f)
        if fade and loop:
            i, j, f = resample(q, early)
            world[bone] = nlerp(world[bone], nlerp(i, j, f), lead)
    i, j, f = resample(take.hip, t)
    hip = i*(1-f)+j*f+lap[:, None]*(take.hip[-1]-take.hip[0])
    if fade and loop:
        i, j, f = resample(take.hip, early)
        hip = hip*(1-lead)+(i*(1-f)+j*f)*lead
    if upright:
        ahead = rot(world['Pelvis'], -Z)
        yaw = np.unwrap(np.arctan2(-ahead[:, 0], -ahead[:, 2]))
        for bone in world:
            world[bone] = mul(turn(Y, -yaw), world[bone])
    ramp = np.linspace(0, 1, len(t))[:, None]
    if loop:
        hip = hip-(hip[-1]-hip[0])*ramp*np.array([1, float(climb or bool(gait)), 1])
        hip[:, [0, 2]] -= hip[:-1, [0, 2]].mean(0)
    else:
        hip[:, [0, 2]] -= hip[0, [0, 2]]
    q = local(world)
    for name in ('Spine', 'Chest'):
        if spine != 1:
            q[name] = scale_turn(q[name], spine)
    for s, k in ((-1, 'L'), (1, 'R')):
        if arms != 1:
            mean = unit(q[k+'Arm'][:-1].sum(0))
            q[k+'Arm'] = mul(mean, scale_turn(mul(inv(mean), q[k+'Arm']), arms))
        if flare:
            q[k+'Arm'] = mul(turn(Z, s*np.radians(flare)), q[k+'Arm'])
        c = np.radians(np.broadcast_to(curl, len(t)))
        for d, w in enumerate((.80, .98, 1.08, 1.16, .56)):
            q[f'{k}Digit{d}'] = mul(turn(X, np.full(len(t), .017)), turn(Z, -s*c*w))
    mean = hip[:, 1].mean()
    hip = np.stack([hip[:, 0]*sway, mean+(hip[:, 1]-mean)*lift, hip[:, 2]*sway], 1) if loop else hip
    if loop:        # spread what is left of the seam over the whole cycle
        w = np.linspace(0, 1, len(t))[:, None]
        for b in q:
            rest = mul(inv(q[b][-1]), q[b][0])
            rest = rest*np.where(rest[3] < 0, -1, 1)
            q[b] = unit(mul(q[b], nlerp(np.array([[0., 0, 0, 1]]), rest[None], w)))
        hip = hip+(hip[:1]-hip[-1:])*w
    return dict(q=q, hip=hip)


# ----------------------------------------------------------------- library
def join(*parts):
    """Play clips back to back. Each entry: (clip, frames to cross-fade from the previous one)."""
    out = None
    for clip, fade in parts:
        if out is None:
            out = dict(q={b: q.copy() for b, q in clip['q'].items()}, hip=clip['hip'].copy())
            continue
        n = len(out['hip'])
        head = n-fade
        w = smooth(np.arange(1, fade+1)/(fade+1), 0, 1)[:, None]
        for b in out['q']:
            a, c = out['q'][b], clip['q'][b]
            mid = nlerp(a[head:], c[:fade], w)
            out['q'][b] = np.concatenate([a[:head], mid, c[fade:]])
        a, c = out['hip'], clip['hip']
        out['hip'] = np.concatenate([a[:head], a[head:]*(1-w)+c[:fade]*w, c[fade:]])
    return out


def hold(clip, frame, n):
    return dict(q={b: np.repeat(q[frame][None], n, 0) for b, q in clip['q'].items()}, hip=np.repeat(clip['hip'][frame][None], n, 0))


def ease_to(clip, pose, first, last=None):
    """Settle the tail of a clip into a single pose."""
    n = len(clip['hip'])
    w = smooth(np.arange(n)/(n-1), first, last or 1)[:, None]
    q = {b: nlerp(clip['q'][b], np.repeat(pose['q'][b][:1], n, 0), w) for b in clip['q']}
    return dict(q=q, hip=clip['hip']*(1-w)+pose['hip'][:1]*w)


def add(clip, bone, axis, angle):
    n = len(clip['hip'])
    clip['q'][bone] = mul(turn(axis, np.broadcast_to(angle, n)), clip['q'][bone])
    return clip


def direct(clip, world, weight):
    """Blend limbs towards given orientations in the frame of the root."""
    w, q = np.asarray(weight)[:, None], clip['q']
    def parent(bone):
        chain, up = [], CHAIN[bone]
        while up:
            chain.append(up)
            up = CHAIN[up]
        out = np.tile([0., 0, 0, 1], (len(w), 1))
        for b in reversed(chain):
            out = mul(out, q[b])
        return out
    for bone, target in world.items():
        q[bone] = nlerp(q[bone], mul(inv(parent(bone)), target), w)
    return clip


def quicken(clip, frames):
    """Resample a one-shot clip to another length."""
    t = np.linspace(0, len(clip['hip'])-1, frames+1)
    q = {}
    for b, v in clip['q'].items():
        i, j, f = resample(v, t)
        q[b] = nlerp(i, j, f)
    i, j, f = resample(clip['hip'], t)
    return dict(q=q, hip=i*(1-f)+j*f)


def library(mixamo, extra):
    """Every clip by its game name. Strides are kept at full amplitude."""
    take = lambda src, frames, **k: fit(mixamo, src, frames, **k)
    out = {}
    out['Walk'] = take('Walk', 34, gait='forward', flare=1.0, curl=20)
    out['Slow Walk'] = take('Walk', 40, gait='forward', arms=.72, flare=.5, lift=.8, sway=1.1, curl=18)
    out['Fast Walk'] = take('Walk', 30, gait='forward', arms=1.28, flare=1.5, lift=1.15, curl=28)
    for bone, k in (('Spine', .5), ('Chest', .4), ('Skull', -.6)):
        add(out['Fast Walk'], bone, X, -.075*k)
    out['Jog'] = take('Jogging', 28, gait='forward', curl=46)
    out['Run'] = take('Run', 24, gait='forward', curl=52)
    out['Sprint'] = take('Fast_Run', 20, gait='forward', curl=34)
    out['Backward'] = take('Walking_Backwards', 36, gait='back', curl=22)
    out['Strafe Left'] = take('Left_Strafe', 24, gait='left', curl=30)
    out['Strafe Right'] = take('Right_Strafe', 24, gait='right', curl=30)
    out['Stairs Up'] = take('Walking_Up_The_Stairs', 34, gait='forward', climb=True, curl=22)
    out['Stairs Run'] = take('Running_Up_Stairs', 24, gait='forward', climb=True, curl=48)
    down = take('Walk', 34, gait='forward', arms=.85, flare=5., lift=1.2, curl=24)
    for bone, k in (('Spine', .5), ('Chest', .5), ('Skull', -3.2)):
        add(down, bone, X, .045*k)
    out['Stairs Down'] = down
    # A student at ease: arms closer to the body than in the recorded guard stance.
    out['Idle'] = take('Idle', 298, curl=27, flare=-6)
    for k in 'LR':
        out['Idle']['q'][k+'Forearm'] = scale_turn(out['Idle']['q'][k+'Forearm'], .66)
        add(out['Idle'], k+'Arm', X, -.055)
    out['Talk'] = take('Talking', 178, curl=14)
    # The recorded greeting stays at chest height. Lift it to where people look.
    wave = take('Waving_Gesture', 50, loop=False, curl=5)
    u = np.linspace(0, 1, 51)
    high, swing = smooth(u, .08, .34)*(1-smooth(u, .66, .92)), .34*np.sin(2*np.pi*(u-.32)*3.6)
    pose = lambda x, z, y: mul(mul(turn(X, np.broadcast_to(x, 51)), turn(Z, np.broadcast_to(z, 51))), turn(Y, np.broadcast_to(y, 51)))
    direct(wave, {'RArm': pose(.42, 1.16+.10*swing, -.55), 'RForearm': pose(.16, 2.78+swing, -1.05), 'RPalm': pose(.06, 2.92+1.3*swing, -1.42)}, high)
    out['Wave'] = wave
    for name, src, frames, crop, fade in (('Seated Idle', 'Sitting_Idle', 89, None, 0), ('Seated Talk', 'Sitting_Talking', 300, (.05, .277), 24)):
        c = take(src, frames, crop=crop, curl=20, fade=fade)
        c['hip'] = np.stack([c['hip'][:, 0], c['hip'][:, 1]-c['hip'][0, 1]-.341, c['hip'][:, 2]+.095], 1)
        out[name] = c
    stand = hold(out['Idle'], 0, 2)
    seat = hold(out['Seated Idle'], 0, 12)
    sit = quicken(take('Sitting', 60, loop=False, crop=(.30, .72), curl=20, upright=True), 21)
    sit['hip'][:, [0, 2]] = 0
    sit['hip'] = sit['hip']+np.linspace(0, 1, 22)[:, None]*(seat['hip'][0]-sit['hip'][-1])
    up = quicken(take('Stand_Up', 60, loop=False, crop=(.18, .56), curl=20, upright=True), 17)
    up['hip'][:, [0, 2]] = 0
    up['hip'] = up['hip']+np.linspace(1, 0, 18)[:, None]*(seat['hip'][0]-up['hip'][0])
    out['Sit'] = ease_to(join((ease_to(hold(stand, 0, 6), sit, .2), 0), (sit, 5), (seat, 6), (up, 6)), stand, .86)
    # A jump from the ground: take-off, tuck and reach for the floor.
    jump = take('Jumping', 26, loop=False, crop=(.245, .655), curl=12)
    jump['hip'] = np.zeros_like(jump['hip'])+[0, -.02, 0]
    out['Jump'] = jump
    land = take('Landing', 16, loop=False, crop=(.30, .72), curl=22)
    land['hip'][:, [0, 2]] = 0
    land['hip'][:, 1] = np.maximum(land['hip'][:, 1], -.40)
    out['Land'] = ease_to(land, stand, .70)
    # Whole-body accents, laid over the stride by the runtime.
    out['Run Stop'] = ease_to(take('Run_To_Stop', 24, loop=False, curl=26), stand, .80)
    out['Hard Stop'] = ease_to(take('Run_To_Stop', 26, loop=False, crop=(.08, 1), curl=26), stand, .84)
    for name in ('Run Stop', 'Hard Stop'):
        out[name]['hip'][:, [0, 2]] *= 0
    start = take('Crouched_To_Sprinting', 15, loop=False, crop=(.30, 1), curl=20)
    start['hip'][:, [0, 2]] = 0
    out['Sprint Start'] = start
    around = take('Running_To_Turn', 30, loop=False, crop=(.16, .66), curl=24, upright=True)
    around['hip'][:, [0, 2]] = 0
    out['Turn Around L'] = ease_to(around, stand, .86)
    out['Turn Around R'] = mirrored(out['Turn Around L'])
    out['Tread'] = take('Treading_Water', 90, curl=7)
    out['Swim'] = fit(extra, 'swim-2', 60, start=0., curl=5)
    out['Breaststroke'] = fit(extra, 'swim-fwd', 54, start=0., curl=4)
    # Knocked over backward, then up through a seat on the ground.
    settle = lambda c: dict(q=c['q'], hip=c['hip']-c['hip'][-1:]*np.array([1, 0, 1]))
    fall = settle(take('Falling_Back_Death', 46, loop=False, crop=(.10, .72), curl=20))
    supine = hold(fall, -1, 2)
    out['Fall'] = fall
    out['Impact Air'] = ease_to(settle(take('Flying_Back_Death', 46, loop=False, crop=(.04, .52), curl=12)), supine, .74)
    rise = settle(take('Getting_Up', 40, loop=False, crop=(.12, .66), curl=16))
    out['Get Up'] = ease_to(join((hold(supine, 0, 16), 0), (rise, 13)), stand, .84)
    # Hit from behind: arms fly up, knees go, a slide on the chest.
    trip = settle(take('Fall_Flat', 46, loop=False, crop=(.17, .80), curl=8))
    out['Impact Front'] = trip
    prone = take('Getting_Up_1', 60, loop=False, crop=(.215, .60), curl=10)
    prone['hip'][:, [0, 2]] -= prone['hip'][-1, [0, 2]]
    out['Rise Prone'] = ease_to(prone, stand, .80)
    out['Impact Side'] = settle(take('Knocked_Down', 46, loop=False, crop=(.20, .72), curl=14))
    return out


def mirrored(clip):
    """Swap left and right."""
    swap = lambda b: ('R' if b[0] == 'L' else 'L')+b[1:] if b[0] in 'LR' and b[1:2].isupper() else b
    return dict(q={swap(b): q*np.array([1, -1, -1, 1]) for b, q in clip['q'].items()}, hip=clip['hip']*np.array([-1, 1, 1]))


def pack(mixamo, extra, target):
    data = {}
    for name, c in library(mixamo, extra).items():
        data[name] = dict(frames=len(c['hip'])-1, hip=np.round(c['hip'], 5).tolist(),
                          q={b: base64.b64encode(np.round(np.where(q[..., 3:] < -.2, -q, q)*32767).astype('<i2').tobytes()).decode() for b, q in c['q'].items()})
    raw = json.dumps(dict(source='Mixamo takes of this project; Swim and Breaststroke: Mesh2Motion, CC0 1.0', clips=data), separators=(',', ':')).encode()
    Path(target).parent.mkdir(parents=True, exist_ok=True)
    Path(target).write_bytes(gzip.compress(raw, 9, mtime=0))
    print(len(data), 'clips', len(raw)//1024, 'kB raw')


def stand_tall(clip, keep=.2):
    """The recorded idle waits in a ready stance. Straighten the knees and lift
    the hips by what the legs gain, so that the shoes stay on the ground."""
    thigh, shin = .416, .385
    q, n = clip['q'], len(clip['hip'])
    def height():
        down = np.zeros(n)
        for k in 'LR':
            up = mul(q['Pelvis'], q[k+'Thigh'])
            low = mul(up, q[k+'Shin'])
            down += -(rot(up, np.tile(-Y, (n, 1)))[:, 1]*thigh+rot(low, np.tile(-Y, (n, 1)))[:, 1]*shin)/2
        return down
    before = height()
    for k in 'LR':
        for bone, w in (('Thigh', keep+.14), ('Shin', keep), ('Ankle', keep+.16)):
            q[k+bone] = scale_turn(q[k+bone], w)
    # Hips over the ankles, not behind them. The shoes keep their direction.
    lift = height()-before
    for k, goal in (('L', .05), ('R', .022)):
        up = q[k+'Thigh']
        low = mul(up, q[k+'Shin'])
        at = rot(up, np.tile(-Y, (n, 1)))*thigh+rot(low, np.tile(-Y, (n, 1)))*shin
        back = np.arctan2(at[:, 2].mean(), -at[:, 1].mean())-np.arctan2(goal, thigh+shin)
        r = turn(X, np.full(n, back))
        q[k+'Ankle'] = mul(inv(mul(r, low)), mul(low, q[k+'Ankle']))
        q[k+'Thigh'] = mul(r, up)
    # Both soles flat on the ground, only the heading of the shoes stays.
    for k in 'LR':
        leg = mul(mul(q['Pelvis'], q[k+'Thigh']), q[k+'Shin'])
        world = mul(leg, q[k+'Ankle'])
        ahead = rot(world, np.tile(-Z, (n, 1)))
        level = turn(Y, np.arctan2(-ahead[:, 0], -ahead[:, 2]))
        q[k+'Ankle'] = mul(inv(leg), mul(level, scale_turn(mul(inv(level), world), .2)))
    clip['hip'][:, 1] += lift+.006                # the soles are 6 mm thick below the origin
    clip['hip'][:, 2] -= .04
    return clip


def relax_arms(clips):
    """The recorded walk marches: long straight arms and open hands. A student at
    ease swings them less, evenly on both sides, with a soft elbow."""
    for name, swing, bend in (('Walk', .62, .17), ('Slow Walk', .74, .12), ('Fast Walk', .70, .24)):
        q = clips[name]['q']
        n = len(q['LArm'])-1
        half = n//2
        for bone in ('Arm', 'Forearm', 'Palm'):
            l, r = (q[k+bone][:-1] for k in 'LR')
            # Half a cycle later the other arm does the same thing in the mirror.
            flip = np.array([1, -1, -1, 1.])
            for k, own, other in (('L', l, r), ('R', r, l)):
                late = np.roll(other, half, 0)*flip
                late = late*np.where((late*own).sum(1) < 0, -1, 1)[:, None]
                both = unit(own+late)
                mean = unit((both*np.where((both@both[0]) < 0, -1, 1)[:, None]).sum(0))
                if bone != 'Palm':
                    both = mul(mean, scale_turn(mul(inv(mean), both), swing if bone == 'Arm' else .8))
                if bone == 'Forearm':
                    both = mul(turn(X, np.full(n, bend)), both)
                q[k+bone] = np.concatenate([both, both[:1]])
        for s, k in ((-1, 'L'), (1, 'R')):
            q[k+'Arm'] = mul(turn(Z, np.full(n+1, -s*np.radians(1.5))), q[k+'Arm'])
            for d, w in enumerate((.80, .98, 1.08, 1.16, .56)):
                q[f'{k}Digit{d}'] = mul(turn(X, np.full(n+1, .017)), turn(Z, np.full(n+1, -s*np.radians(30)*w)))
    return clips


def load(path=DEFAULT_LIBRARY):
    path = Path(path)
    if not path.exists():
        raise FileNotFoundError(
            f'Missing {path}. Place the packed motion library in local/mixamo/motion-library.json.gz '
            '(kept out of Git per Mixamo terms) or run motion_library.py with local FBX samples.')
    d = json.loads(gzip.decompress(path.read_bytes()))
    clips = relax_arms({n: dict(frames=c['frames'], hip=np.array(c['hip']), q={b: unit(np.frombuffer(base64.b64decode(q), '<i2').reshape(-1, 4)/32767) for b, q in c['q'].items()})
                       for n, c in d['clips'].items()})
    stand_tall(clips['Idle'])
    for k, s in (('L', -1), ('R', 1)):     # arms rest at the seams of the trousers
        q = clips['Idle']['q']
        q[k+'Arm'] = mul(turn(Z, np.full(len(q[k+'Arm']), -s*np.radians(4.5))), q[k+'Arm'])
    return clips


if __name__ == '__main__':
    pack(sys.argv[1], sys.argv[2], DEFAULT_LIBRARY)
