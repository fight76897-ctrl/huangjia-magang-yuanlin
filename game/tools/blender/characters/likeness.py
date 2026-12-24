"""Pull the base head onto the design sheet (art/characters/references/TOON.png).

The front view gives width and height, the profile gives height and depth. Both
are read in sheet pixels, measured from the iris line and the tip of the nose,
and turned into one smooth warp of space. Whatever is moved by it (skin, mouth,
expressions) therefore stays consistent."""
import numpy as np
from scipy.interpolate import RBFInterpolator

SHEET = {
    'M': dict(
        mm=.80, tip=118., ear=7., pinna=(-28., -4., 1.12, 0.),
        # profile: name, px behind the nose tip, px above the iris line
        crest=[('high', 40, 100), ('fore', 26, 62), ('brow', 21, 32), ('nasion', 25.5, -2), ('bridge', 20.5, -15.5), ('ridge', 12.5, -28.5),
               ('supra', 4.5, -39.5), ('tip', 0, -47.5), ('under', 3, -55.5), ('column', 10.5, -59.5), ('base', 18, -64.5), ('philtrum', 17.8, -71.5),
               ('upper', 15.2, -78.5), ('seam', 21.5, -84.5), ('lower', 20.3, -92.5), ('fold', 26, -105), ('pog', 25, -121), ('front', 30, -132.5),
               ('menton', 43, -139.5), ('floor', 64, -138.5), ('neck', 86, -135)],
        # opening of the lids: px from the centre line, px above the iris line
        top=[(22, -7.5), (27, 0), (33, 6), (42, 9.2), (51, 8), (58.5, 4.6), (66, 0)],
        low=[(22, -7.5), (30, -9), (42, -9.6), (52, -7.6), (60, -4), (66, 0)],
        eye=((17.6, 80.5), (35, 85.2), (52.8, 72.5)),       # mm: inner corner, front, outer corner seen from above
        lip=dict(corner=(31.5, -80, 45), seam=[(8, -83.8, 22.6), (17, -83.4, 28), (25, -82.2, 35.5)],
                 top=[(8, -75, 16.8), (17, -76.6, 22.5), (26, -78.6, 34), (31.5, -79.6, 44)], low=[(8, -92.6, 21.2), (15, -91.3, 25), (22, -88.4, 31.5), (28, -83.6, 40), (31.5, -80.6, 45)]),
        wing=dict(wide=(20.5, -51, 23), crease=(24.5, -52, 33), hole=(10, -53.5, 11)),
        # face outline in front view: px from the centre line, px above the iris line
        side=[(80.5, 40), (82.5, 15), (82.5, -3), (82, -28), (78, -52), (73.5, -68), (69.5, -84), (65.5, -99),
              (59.5, -110), (50, -119.5), (39, -128), (26, -135.5), (13, -139)],
        jaw=[(-.10, -.066), (-.05, -.060), (-.006, -.064), (.006, -.074), (.018, -.086), (.040, -.0985), (.062, -.1075), (.084, -.1118), (.13, -.112)]),
    'F': dict(
        mm=.77, tip=112., ear=7., pinna=(-25., -5., 1.10, 0.),
        crest=[('high', 38, 100), ('fore', 24, 66), ('brow', 18, 40), ('nasion', 24, -7), ('bridge', 17.5, -20), ('ridge', 9.5, -32),
               ('supra', 2.5, -40), ('tip', 0, -46), ('under', 3.5, -54), ('column', 10.5, -58), ('base', 16.8, -62), ('philtrum', 17, -69),
               ('upper', 14.6, -76), ('seam', 21.5, -82), ('lower', 20.6, -90), ('fold', 27.5, -102), ('pog', 28, -115), ('front', 34, -125),
               ('menton', 48.5, -132), ('floor', 70, -130), ('neck', 88, -125)],
        top=[(22.7, -9.5), (28, -1), (34, 6), (42, 10.6), (51, 9.6), (58.5, 5.6), (66, .4)],
        low=[(22.7, -9.5), (32, -11), (42, -11.6), (52, -9), (60, -4.6), (66, .4)],
        eye=((17.5, 75.5), (34.4, 80.6), (50.8, 68.5)),
        lip=dict(corner=(29, -77.6, 40), seam=[(8, -81.8, 22.4), (16, -81.2, 27.4), (23, -79.8, 33)],
                 top=[(8, -74.6, 16), (16, -76, 21.8), (24, -77, 32), (29, -77.3, 39.5)], low=[(8, -91.4, 21.6), (14, -90.2, 25), (21, -86.8, 31), (26, -81.8, 37), (29, -78.2, 40)]),
        wing=dict(wide=(19.6, -50, 22), crease=(23.5, -51, 30), hole=(9, -53.5, 11)),
        side=[(78, 44), (80.5, 18), (81.5, -2), (81.5, -30), (81, -43), (79, -57), (75, -74), (65, -92),
              (49.5, -107), (39, -116.5), (25, -126), (12.5, -131)],
        jaw=[(-.10, -.058), (-.05, -.053), (-.006, -.056), (.006, -.064), (.018, -.076), (.040, -.0895), (.058, -.0975), (.0745, -.1012), (.13, -.102)]),
}
# Cross sections of the chin in millimetres, (height, [(x, z), ...]). The bone
# turns back quickly on both sides of its point, which no flat view shows.
PLANES = {
    'M': [(-76, [(18, 94), (28, 82), (36, 69)]),
          (-88, [(0, 97.4), (10, 95), (18, 89), (26, 78), (34, 63)]),
          (-98, [(0, 97.2), (9, 94.8), (17, 86.5), (25, 72.5), (31, 58)]),
          (-106, [(0, 93), (9, 89.8), (16, 81), (23, 66)])],
    'F': [(-70, [(17, 86), (26, 75), (33, 62)]),
          (-82, [(0, 90.5), (9, 88.4), (17, 81), (25, 68), (31, 54)]),
          (-91, [(0, 89), (8, 86.4), (15, 78.4), (22, 65)]),
          (-97, [(0, 84), (8, 80.6), (14, 72)])]}
WING = dict(wide=(11685, 7102, 11673), crease=(11753,), hole=(7044,))


def depth(s, d):
    """Sheet pixels behind the tip to millimetres. The ear stays where the hair,
    the caps and the glasses expect it, so the side of the head is foreshortened."""
    d = np.asarray(d, float)
    return s['tip']-s['mm']*d+s['ear']*np.clip((d-46)/117, 0, 1)**1.25


def globe(sex):
    """Sphere through the three guide points, in metres: x, z, radius."""
    (a, p), (b, q), (c, r) = SHEET[sex]['eye']
    m = np.array([[b-a, q-p], [c-b, r-q]])
    x, z = np.linalg.solve(m, [(b*b-a*a+q*q-p*p)/2, (c*c-b*b+r*r-q*q)/2])
    return x/1000, z/1000, np.hypot(a-x, p-z)/1000


def _along(curve, t):
    curve = np.asarray(curve, float)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(curve, axis=0), axis=1))])
    t = np.asarray(t)*d[-1]
    return np.stack([np.interp(t, d, curve[:, k]) for k in range(curve.shape[1])], 1)


def _walk(p, near, mid, start, pick):
    path, seen = [start], {start}
    while True:
        step = [j for j in near[path[-1]] if j in mid and j not in seen]
        if not step:
            return path
        j = pick(path[-1], step)
        path.append(j)
        seen.add(j)


# Vertices of the base mesh where the profile turns. The topology never changes.
TURN = dict(brow=234, nasion=132, tip=294, base=5072, upper=466, lower=495, fold=491, pog=5162)


def _middle(p, topo):
    """The symmetry plane above and below the opening of the mouth, in order."""
    near, ring = topo['near'], topo['ringM']
    mid = {i for q in topo['head'] for i in q if abs(p[i, 0]) < 1e-6}
    start = max((i for i in mid if p[i, 2] > .02), key=lambda i: p[i, 1])
    a = _walk(p, near, mid, start, lambda i, step: min(step, key=lambda j: p[j, 1]))
    left = mid-set(a)
    start = min(left, key=lambda i: (ring.get(i, 99), -p[i, 1]))
    b = _walk(p, near, left, start, lambda i, step: min(step, key=lambda j: p[j, 1]) if p[i, 2] > .06 else min(step, key=lambda j: p[j, 2]))
    return np.array(a), np.array(b)


def _profile(p, line, s):
    """Pairs along the symmetry plane, feature by feature."""
    a, b = line
    brow, nasion, tip, base, upper = (int(np.where(a == TURN[n])[0][0]) for n in ('brow', 'nasion', 'tip', 'base', 'upper'))
    lower, fold, pog = (int(np.where(b == TURN[n])[0][0]) for n in ('lower', 'fold', 'pog'))
    floor = pog+int(np.argmin(np.abs(p[b[pog:pog+14], 2]-depth(s, 64)/1000)))
    names = [n for n, *_ in s['crest']]
    spot = {n: np.array([y*s['mm'], depth(s, d)]) for n, d, y in s['crest']}
    pairs = []

    def run(ids, frm, to):
        c = p[ids][:, 1:]
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
        curve = [spot[n] for n in names[names.index(frm):names.index(to)+1]]
        for i, q in zip(ids, _along(curve, d/d[-1])):
            pairs.append((i, np.array([0, *q])))
    low, y0 = spot['brow'], p[a[brow], 1]*1000
    for i in a[:brow]:
        y = p[i, 1]*1000
        if y < 88:
            h = low[0]+(88-low[0])*(y-y0)/(88-y0)
            pairs.append((i, np.array([0, h, np.interp(h, [low[0], spot['fore'][0], spot['high'][0]], [low[1], spot['fore'][1], spot['high'][1]])])))
    run(a[brow:nasion+1], 'brow', 'nasion')
    run(a[nasion:tip+1], 'nasion', 'tip')
    run(a[tip:base+1], 'tip', 'base')
    run(a[base:upper+1], 'base', 'upper')
    run(a[upper:], 'upper', 'seam')
    run(b[:lower+1], 'seam', 'lower')
    run(b[lower:fold+1], 'lower', 'fold')
    run(b[fold:pog+1], 'fold', 'pog')
    run(b[pog:floor+1], 'pog', 'floor')
    return pairs


def _upper(p, ring):
    """Outer border of the upper lip, told from the lower one before any step."""
    rim = sorted((p[i, 0], p[i, 1]) for i, r in ring.items() if r == 0 and p[i, 0] > -1e-6)
    x, y = np.array(rim).T
    return {i for i, r in ring.items() if r == 5 and p[i, 1] > np.interp(p[i, 0], x, y)}


def _features(p, topo, sex, upper):
    """Lids, lips and wings of the nose on the right half."""
    s, out = SHEET[sex], []
    mm = s['mm']
    ring = topo['ringL']
    edge = np.array([i for i, r in ring.items() if r == 3])
    q = p[edge]*1000
    inner, outer = q[np.argmin(q[:, 0])], q[np.argmax(q[:, 0])]
    gx, gz, gr = (k*1000 for k in globe(sex))
    line = inner[1]+(outer[1]-inner[1])*(q[:, 0]-inner[0])/(outer[0]-inner[0])
    for name, pick in (('top', q[:, 1] >= line-1e-6), ('low', q[:, 1] < line-1e-6)):
        curve, ids = np.array(s[name])*mm, edge[pick]
        u = (p[ids, 0]*1000-inner[0])/(outer[0]-inner[0])
        x = curve[0, 0]+(curve[-1, 0]-curve[0, 0])*u
        y = np.interp(x, curve[:, 0], curve[:, 1])
        z = gz+np.sqrt(np.maximum(1, gr*gr-(x-gx)**2-y*y))+.9
        out += [(i, np.array(v)) for i, *v in zip(ids, x, y, z)]
    lips = topo['ringM']
    right = [i for i in lips if p[i, 0] > 1e-6]
    rim = [i for i in right if lips[i] == 0]
    corner = max(rim, key=lambda i: p[i, 0])
    g = s['lip']
    middle = {n: (0, y, d) for n, d, y in s['crest']}['seam']
    span, cx = p[corner, 0], g['corner'][0]*mm
    seam = np.array([middle, *g['seam'], g['corner']], float)

    def place(i, curve):
        x = p[i, 0]/span*cx
        return i, np.array([x, np.interp(x, curve[:, 0]*mm, curve[:, 1]*mm), depth(s, np.interp(x, curve[:, 0]*mm, curve[:, 2]))])
    out += [place(i, seam) for i in rim]
    for name, up in (('top', True), ('low', False)):
        curve = np.array(g[name], float)
        for i in right:
            if lips[i] == 5 and .2 < p[i, 0]/span < .97 and (i in upper) == up:
                out.append(place(i, curve))
    for name, ids in WING.items():
        x, y, d = s['wing'][name]
        base = p[list(ids)]*1000
        to = np.array([x*mm, y*mm, float(depth(s, d))])
        out += [(i, to+b-base.mean(0)) for i, b in zip(ids, base)]
    return out


def _outline(p, topo, sex):
    """Widest vertices of the cheek and the jaw against the front view."""
    s = SHEET[sex]
    head = np.array(sorted({i for q in topo['head'] for i in q}))
    q = p[head]*1000
    ear = np.hypot((q[:, 2]-3.5)/20, (q[:, 1]+23.5)/36) < 1
    use = (q[:, 0] > 2) & (q[:, 2] > 12) & ~ear
    head, q = head[use], q[use]
    side, out = np.array(s['side'], float)*s['mm'], []
    for x, y in side:
        if x > 36:
            k = np.where(np.abs(q[:, 1]-y) < 4.5)[0]
            for i in k[np.argsort(-(q[k, 0]-.9*np.abs(q[k, 1]-y)))[:2]]:
                out.append((head[i], np.array([np.interp(q[i, 1], side[::-1, 1], side[::-1, 0]), q[i, 1], q[i, 2]])))
        else:       # the outline turns under the chin
            i = int(np.argmin(np.hypot(q[:, 0]-x, q[:, 1]-y)+3*np.maximum(0, q[:, 1]-y)+.1*np.abs(q[:, 2]-70)))
            out.append((head[i], np.array([x, y, q[i, 2]])))
    return out


def _planes(p, topo, sex):
    """Depth of the broad planes. Lids, lips and the nose keep their own marks."""
    rows = PLANES[sex]
    h = np.array([r[0] for r in rows], float)
    head = np.array(sorted({i for q in topo['head'] for i in q}))
    near = np.array([min(topo['ringL'].get(i, 99), topo['ringR'].get(i, 99)) for i in head])
    lips = np.array([topo['ringM'].get(i, 99) for i in head])
    q = p[head]*1000
    nose = (q[:, 0] < 25) & (q[:, 1] > -58) & (q[:, 1] < 12)
    ear = np.hypot((q[:, 2]+3)/24, (q[:, 1]+25)/40) < 1
    use = (q[:, 0] > 5) & (q[:, 2] > 16) & (near > 7) & (lips > 8) & ~nose & ~ear & (q[:, 1] < h.max()) & (q[:, 1] > h.min())
    n = np.zeros_like(p)
    for f in topo['head']:
        m = np.cross(p[f[2]]-p[f[0]], p[f[3]]-p[f[1]])
        for i in f:
            n[i] += m
    n = n[head]*np.sign(n[head][np.argmax(q[:, 2]), 2])
    use &= n[:, 2] > .42*np.linalg.norm(n, axis=1)
    out = []
    for i, (x, y, z) in list(zip(head[use], q[use]))[::3]:
        cut = np.array([np.interp(x, *np.array(r[1], float).T, right=np.nan) for r in rows])
        k = np.interp(y, h[::-1], cut[::-1])
        if np.isfinite(k):
            out.append((i, np.array([x, y, z+.55*(k-z)])))
    return out


def _ears(p, topo, sex):
    """The pinna moves as one piece and grows a little."""
    head = np.array(sorted({i for q in topo['head'] for i in q}))
    q = p[head]*1000
    c = np.array([0, -23.5, 3.5])
    on = (np.hypot((q[:, 2]-c[2])/17, (q[:, 1]-c[1])/32) < 1) & (q[:, 0] > 60)
    e, s = SHEET[sex]['pinna'], SHEET[sex]['pinna'][2]
    out = []
    for i, v in zip(head[on][::3], q[on][::3]):
        out.append((i, np.array([v[0]+e[3], e[0]+(v[1]-c[1])*s, e[1]+(v[2]-c[2])*s])))
    return out


class Likeness:
    def __init__(self, sex, rest, topo):
        self.steps, p, line = [], rest.copy(), _middle(rest, topo)
        upper = _upper(rest, topo['ringM'])
        for k in range(4):
            pairs = _profile(p, line, SHEET[sex])+_features(p, topo, sex, upper)+(_outline(p, topo, sex)+_planes(p, topo, sex) if k else _ears(p, topo, sex))
            self._solve(p, pairs)
            p = self.steps[-1](p)

    def _solve(self, p, pairs):
        want = {}
        for i, t in pairs:
            want.setdefault(i, []).append(t)
        src = np.array([p[i] for i in want])*1000
        dst = np.array([np.mean(t, 0) for t in want.values()])
        # The cranium, the ears and the nape are fixed.
        a = p*1000
        lobe = np.hypot((a[:, 2]+1)/34, (a[:, 1]+24)/46) < 1
        still = a[(a[:, 1] > -70) & (a[:, 1] < 125) & (a[:, 2] > -120) & (np.abs(a[:, 0]) < 110) & ((a[:, 1] > 96) | (a[:, 2] < 6)) & ~lobe]
        hold = still[np.random.default_rng(3).permutation(len(still))[:110]]
        box = np.array([[x, y, z] for x in (-130, 130) for y in (-260, 170) for z in (-150, 170)], float)
        flip = [-1, 1, 1]
        s = np.vstack([src, src*flip, hold, hold*flip, box])
        d = np.vstack([dst, dst*flip, hold, hold*flip, box])
        u = np.unique(np.round(s, 2), axis=0, return_index=True)[1]
        f = RBFInterpolator(s[u], (d-s)[u], kernel='thin_plate_spline', smoothing=1.2, degree=1)
        self.steps.append(lambda q, f=f: q+f(q*1000)/1000)

    def __call__(self, q):
        for f in self.steps:
            q = f(q)
        return q
