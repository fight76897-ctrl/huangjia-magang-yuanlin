"""Proportions of the body, applied to every garment in the bind pose.

The patterns are cut on a straight block. Here the shoulders become level and
square, the chest is wider than the waist, the crotch moves up to where a leg
really starts and the trousers follow the leg. All pieces share one field, so
nothing that fitted before starts to clip."""
import numpy as np

# height, width of the trunk, depth of the trunk, shift towards the front (metres)
TRUNK = {'M': [(.60, .92, .90, 0), (.80, .92, .91, 0), (.88, .905, .885, .001), (.96, .875, .85, .003), (1.04, .855, .82, .006), (1.11, .865, .83, .007),
               (1.19, .925, .90, .005), (1.27, .985, .965, .003), (1.35, 1.02, .985, 0), (1.42, 1.01, .98, -.002), (1.47, 1., 1., -.002)],
         'F': [(.60, .96, .93, 0), (.80, .985, .965, -.003), (.88, .945, .92, -.001), (.95, .845, .835, .003), (1.02, .755, .765, .008), (1.09, .745, .755, .010),
               (1.16, .815, .80, .008), (1.23, .885, .845, .004), (1.31, .92, .87, .001), (1.38, .93, .90, -.002), (1.44, .905, .93, -.003), (1.50, .80, .87, -.003)]}
# Outline of a trouser leg around the axis of its bones, in metres:
# height, outer half width, inner half width, front, back.
AXIS = .099
CUT = [(.07, .070, .068, .071, .080), (.18, .067, .068, .068, .078), (.28, .064, .067, .065, .077), (.36, .062, .066, .067, .075), (.43, .068, .067, .072, .074),
       (.487, .070, .068, .077, .073), (.55, .072, .069, .080, .077), (.63, .077, .070, .084, .083), (.70, .080, .073, .087, .094), (.745, .083, .082, .093, .106),
       (.78, .085, .097, .098, .118), (.82, .080, .098, .102, .127), (.86, .072, .098, .104, .127), (.90, .064, .098, .104, .121), (.94, .058, .098, .103, .111), (.965, .056, .098, .101, .107)]
LEG = {'M': [(.07, .040, .039, .043, .053), (.18, .041, .041, .042, .055), (.28, .046, .045, .043, .066), (.36, .049, .049, .046, .071), (.43, .047, .046, .051, .062),
             (.487, .048, .047, .059, .054), (.55, .053, .057, .067, .060), (.63, .060, .069, .077, .070), (.70, .065, .085, .083, .083), (.745, .067, .103, .086, .097),
             (.78, .067, .097, .088, .112), (.82, .065, .098, .089, .119), (.86, .060, .098, .089, .113), (.90, .053, .098, .088, .104), (.94, .046, .098, .086, .095), (.965, .044, .098, .085, .092)],
       'F': [(.07, .033, .033, .036, .045), (.18, .034, .034, .035, .046), (.28, .040, .039, .036, .060), (.36, .043, .043, .038, .066), (.43, .041, .040, .044, .056),
             (.487, .041, .041, .053, .047), (.55, .046, .051, .061, .053), (.63, .055, .065, .071, .066), (.70, .062, .084, .078, .083), (.745, .066, .104, .081, .101),
             (.78, .067, .097, .082, .117), (.82, .065, .098, .083, .125), (.86, .057, .098, .082, .118), (.90, .045, .098, .080, .102), (.94, .033, .098, .077, .089), (.965, .029, .098, .075, .084)]}
# height, thickness of arm and sleeve around the bone
ARM = {'M': [(.84, .95), (1.0, .94), (1.10, .95), (1.18, .86), (1.26, .88), (1.34, 1.0), (1.42, 1.0)],
       'F': [(.84, .88), (1.0, .86), (1.10, .85), (1.18, .76), (1.26, .78), (1.34, .90), (1.42, .94)]}
SKIN = {'M': [(.84, .95), (1.0, .95), (1.30, .97)], 'F': [(.84, .87), (1.0, .85), (1.30, .86)]}
SKIP = ('Face', 'Hair', 'Cut', 'Gaze', 'Lids', 'Lips', 'Brow', 'Neckline', 'Glasses', 'Buds', 'Cap', 'Mask', 'Sneakers', 'CanvasShoe', 'Court', 'Runner', 'Soles', 'Watch', 'Book', 'Profile')
RIGID = ('Satchel', 'Zip', 'Bottle')
LEGWEAR = ('Jeans', 'Casual', 'Sport', 'Shorts', 'Cuff')


def smooth(x, a, b):
    t = np.clip((np.asarray(x, float)-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def bell(x, c, below, above):
    d = np.asarray(x, float)-c
    return np.exp(-(d/np.where(d < 0, below, above))**2)


def crotch(p, low=.50):
    """Trousers were cut with the crotch far below the hip joint."""
    x, y, z = p.T
    high, top, goal = .645, .90, .765
    lifted = np.where(y < low, y, np.where(y < high, low+(y-low)*(goal-low)/(high-low), np.where(y < top, goal+(y-high)*(top-goal)/(top-high), y)))
    share = 1-smooth(np.abs(x), .016, .112)
    return (lifted-y)*share


def field(p, arm, sex, name=''):
    """Offsets for points (x, y up, z forward) with the share of the arm bones."""
    p = np.array(p, float)
    start = p.copy()
    female = sex == 'F'
    if name.startswith(LEGWEAR):
        p[:, 1] += crotch(p, .60 if name.startswith('Shorts') else .50)
    x, y, z = p.T
    side = np.where(x < 0, -1., 1.)
    wide, deep, ahead = (np.interp(y, *(np.array(TRUNK[sex]).T[[0, k]])) for k in (1, 2, 3))
    body = np.stack([x*wide, y, z*deep+ahead], 1)
    # Trousers and bare legs follow the outline of the leg.
    if name.startswith(LEGWEAR) or name.startswith('Pleats'):
        cut, leg = np.array(CUT).T, np.array(LEG[sex]).T
        base, goal = ([np.interp(y, k[0], k[i]) for i in range(1, 5)] for k in (cut, leg))
        out, away = np.abs(x)-AXIS, np.abs(x)
        # On one leg each half keeps its share. Above the crotch both halves are one piece.
        single = AXIS+np.where(out > 0, out*goal[0]/base[0], out*goal[1]/base[1])
        whole = away*(AXIS+goal[0])/(AXIS+base[0])
        over = smooth(y, .735, .80)
        width = single*(1-over)+whole*over
        depth = np.where(z > 0, z*goal[2]/base[2], z*goal[3]/base[3])
        # The seat is round: two halves with a crease, thinner towards the hips.
        seat = bell(y, .835, .05, .06)*smooth(-z, .02, .07)
        depth *= 1-seat*(.13*np.exp(-(away/.020)**2)+.17*smooth(away/(AXIS+base[0]), .62, 1))
        # The hem ends above the collar of the shoe.
        hem = np.where(y < .22, .22-(.22-y)*(.22-.106)/(.22-.07), y) if not name.startswith(('Cuff', 'Shorts', 'Pleats')) else y
        shape = np.stack([side*width, hem, depth], 1)
        if name.startswith('Pleats'):       # the skirt itself hangs from the waist
            low = (1-smooth(y, .72, .90))*(1-smooth(np.hypot(out, z), .078, .10))
            body = body*(1-low)[:, None]+shape*low[:, None]
        else:
            body = shape
    # Bust: fuller below its middle, the cloth spans the gap in between.
    if female and not name.startswith(LEGWEAR+('Pleats', 'Arms')):
        front = smooth(z, .02, .075)*(1-arm)
        rise = bell(y, 1.244, .058, .074)
        pair = bell(np.abs(x), .066, .058, .040)
        body[:, 2] += .034*front*rise*pair
    if not female and not name.startswith(LEGWEAR+('Pleats', 'Arms')):
        front = smooth(z, .02, .075)*(1-arm)
        body[:, 2] += .010*front*bell(y, 1.285, .06, .06)*bell(np.abs(x), .07, .07, .05)
    # Sleeve and upper arm around the bone.
    a = np.array((SKIN if name.startswith('Arms') else ARM)[sex]).T
    slim = np.interp(y, a[0], a[1])
    limb = np.stack([.1875*side+(x-.1875*side)*slim, y, z*slim], 1)
    q = body*(1-arm)[:, None]+limb*arm[:, None]
    # Level shoulders: lift their outer half, round the deltoid outwards.
    if not name.startswith('Arms'):
        out = smooth(np.abs(start[:, 0]), .085, .15)
        up = (.017 if not female else .016)*out*smooth(start[:, 1], 1.33, 1.41)
        q[:, 1] += up
        cap = (.011 if not female else 0)*smooth(np.abs(start[:, 0]), .17, .215)*bell(start[:, 1], 1.355, .085, .07)
        q[:, 0] += side*cap
    return q-start


def palm(p, sex):
    """Smaller hands, scaled around the wrist."""
    x, y, z = p.T
    side = np.where(x < 0, -1., 1.)
    k = (.075 if sex == 'F' else .03)*(1-smooth(y, .800, .850))
    return -k[:, None]*np.stack([x-.1875*side, y-.825, z], 1)


def refine(g, sex):
    for ob in g['scene'].objects:
        if ob.type != 'MESH' or not ob.name.endswith(sex) or ob.name.startswith(SKIP):
            continue
        mesh, n = ob.data, len(ob.data.vertices)
        co = np.zeros(n*3)
        mesh.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        arms = {k.index for k in ob.vertex_groups if k.name.endswith(('Arm', 'Forearm', 'Palm')) or 'Digit' in k.name}
        half = {k.index for k in ob.vertex_groups if k.name.endswith('Clavicle')}
        arm = np.array([sum(w.weight*(1 if w.group in arms else .5 if w.group in half else 0) for w in v.groups) for v in mesh.vertices]).clip(0, 1)
        # Blender keeps the front at +y and the height in z.
        p = np.stack([co[:, 0], co[:, 2], co[:, 1]], 1)
        d = palm(p, sex) if ob.name.startswith('Hands') else field(p, arm, sex, ob.name)
        if ob.name.startswith('Arms'):
            d += palm(p, sex)
        if ob.name.startswith(RIGID):
            # The bag keeps its shape. Only the straps follow the shoulders.
            d *= smooth(p[:, 2], -.13, -.08)[:, None]
        move = np.stack([d[:, 0], d[:, 2], d[:, 1]], 1)
        if mesh.shape_keys:
            for key in mesh.shape_keys.key_blocks:
                k = np.zeros(n*3)
                key.data.foreach_get('co', k)
                key.data.foreach_set('co', (k.reshape(-1, 3)+move).ravel())
        mesh.vertices.foreach_set('co', (co+move).ravel())
        mesh.update()
