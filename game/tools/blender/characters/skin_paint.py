"""Paint the portrait atlases straight onto the head from visage.py.

Every mark is placed by anatomy (lid edges, lip rings, brow arc), so the
drawing stays on the features when the shape recipe changes."""
import numpy as np
import cv2
from visage import ATLAS, smooth, bump, atlas_uv, triangles, jaw_line

TONE = {'F': (250, 221, 207), 'M': (244, 210, 189)}      # light, warm and even
BROW = {'F': dict(front=(13.6, 16.6), peak=(38, 19.6), tail=(54, 16.4), size=(4.7, 5.2, 1.7), color=(108, 78, 66), alpha=.78),
        'M': dict(front=(12.2, 15.0), peak=(41, 20.2), tail=(56.5, 17.2), size=(5.8, 6.8, 2.2), color=(58, 42, 37), alpha=.88)}


def split_seam(p, faces):
    """Duplicate the rear midline, where the unrolled cylinder is cut open."""
    seam = (np.abs(p[:, 0]) < 2e-5) & (p[:, 2] < -.02)
    source, side, table, out = list(range(len(p))), [0]*len(p), {}, []
    for i in np.where(seam)[0]:
        side[i] = 1
    for q in faces:
        left = p[q, 0].mean() < 0
        r = []
        for i in q:
            if seam[i] and left:
                if i not in table:
                    table[i] = len(source)
                    source.append(i)
                    side.append(-1)
                i = table[i]
            r.append(i)
        out.append(r)
    source = np.array(source)
    return source, out, atlas_uv(p[source], np.array(side))


def occlusion(p, tris, n, rays=96, reach=.05):
    """Ambient visibility per vertex. Darkens nostrils, ear bowl and lid folds."""
    import bpy  # noqa: F401  (mathutils ships with it)
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([tuple(v) for v in p], [tuple(int(i) for i in t) for t in tris])
    k = np.arange(rays)+.5
    h, a = np.sqrt(1-k/rays), k*2.399963
    disc = np.stack([np.sqrt(k/rays)*np.cos(a), np.sqrt(k/rays)*np.sin(a), h], 1)
    out = np.ones(len(p))
    for i, (v, m) in enumerate(zip(p, n)):
        t = np.cross(m, [0, 1, 0] if abs(m[1]) < .9 else [1, 0, 0])
        t /= np.linalg.norm(t)
        d = disc @ np.stack([t, np.cross(m, t), m])
        o = Vector(v+m*.0006)
        hit = 0.
        for r in d:
            far = tree.ray_cast(o, Vector(r), reach)[3]
            if far is not None:
                hit += 1-(far/reach)**.7
        out[i] = 1-hit/rays
    return out


def raster(uv, tris, values):
    w, h = ATLAS
    ids = np.full((h, w), -1, np.int32)
    q = np.stack([uv[:, 0]*w-.5, (1-uv[:, 1])*h-.5], 1)
    for k, t in enumerate(tris):
        cv2.fillConvexPoly(ids, np.round(q[t]*256).astype(np.int32), int(k), cv2.LINE_8, 8)
    yy, xx = np.mgrid[0:h, 0:w]
    inside = ids >= 0
    k = ids[inside]
    a, b, c = (q[tris[k, j]] for j in range(3))
    s = np.stack([xx[inside], yy[inside]], 1)
    d = (b[:, 0]-a[:, 0])*(c[:, 1]-a[:, 1])-(c[:, 0]-a[:, 0])*(b[:, 1]-a[:, 1])
    d = np.where(np.abs(d) < 1e-9, 1e-9, d)
    v = ((s[:, 0]-a[:, 0])*(c[:, 1]-a[:, 1])-(c[:, 0]-a[:, 0])*(s[:, 1]-a[:, 1]))/d
    t = ((b[:, 0]-a[:, 0])*(s[:, 1]-a[:, 1])-(s[:, 0]-a[:, 0])*(b[:, 1]-a[:, 1]))/d
    v, t = np.clip(v, 0, 1), np.clip(t, 0, 1)
    out = values[tris[k, 0]]*(1-v-t)[:, None]+values[tris[k, 1]]*v[:, None]+values[tris[k, 2]]*t[:, None]
    return inside, out


def noise(x, seed):
    r = np.random.default_rng(seed).random(4096)
    i = np.floor(x).astype(int)
    f = x-i
    f = f*f*(3-2*f)
    return r[i % 4096]*(1-f)+r[(i+1) % 4096]*f


def paint(head):
    f = head.sex == 'F'
    source, faces, uv = split_seam(head.p, head.faces)
    tris = triangles(faces)
    ao = occlusion(head.p, head.tris, head.true)
    data = np.column_stack([head.p*1000, np.minimum(head.lip, 30), np.minimum(head.lidR, 30), np.minimum(head.lidL, 30), ao, head.ear])[source]
    inside, v = raster(uv, tris, data)
    X, Y, Z, lip, lidR, lidL, vis, ear = v.T
    A = np.abs(X)
    base = np.array(TONE[head.sex], float)
    img = np.tile(base, (len(X), 1))

    def over(color, alpha):
        nonlocal img
        alpha = np.clip(alpha, 0, 1)[:, None]
        img = img*(1-alpha)+np.array(color, float)*alpha
    front = smooth(Z, 20, 62)
    # --- complexion: a lighter centre, warmth at the cheeks, slimmer sides
    over((255, 232, 220) if f else (250, 218, 198), .55*front*bump(X, 26)*bump(Y+6, 62))
    over((226, 172, 152) if f else (216, 164, 138), (.30 if f else .34)*smooth(A, 46, 74)*smooth(-Y, 14, 74)*(1-smooth(-Y, 104, 128)))
    over((238, 176, 158) if f else (222, 170, 146), .22*smooth(Y, 52, 88)*front)
    blush = bump(A-(41 if f else 42), 19)*bump(Y+(33 if f else 35), 12.5)*front
    over((248, 142, 134) if f else (236, 146, 122), (.36 if f else .15)*blush)
    tip = Z.max()
    ny = Y[np.argmax(Z)]
    over((248, 160, 148) if f else (236, 160, 138), (.16 if f else .10)*bump(X, 9)*bump(Y-ny, 8)*front)
    over((250, 178, 164) if f else (232, 172, 150), .16*bump(X, 12)*bump(Y+100, 9)*front)
    over((246, 164, 148) if f else (232, 156, 132), (.32 if f else .24)*ear)
    # --- ambient visibility, tinted by blood instead of grey
    dark = np.clip((1-vis-.18)*1.25, 0, 1)
    dark *= 1-.75*(1-smooth(np.minimum(lidR, lidL), 5, 9))
    dark *= 1-.8*(1-smooth(lip, 6, 9))
    dark *= 1-.6*smooth(-Y, 96, 112)
    img *= 1-dark[:, None]*np.array([.34, .56, .60])
    # --- the neck steps back under the jaw: one soft warm shadow
    under = (jaw_line(Z/1000, head.sex)*1000-Y)
    fall = smooth(under, -1.5, 5)*(1-smooth(under, 10, 58))
    over((214, 150, 130) if f else (198, 138, 112), (.62 if f else .58)*fall*(1-.45*smooth(-Z, 10, 50)))
    over((222, 162, 142) if f else (208, 150, 124), .30*bump(under+5, 6)*smooth(A, 26, 46)*(1-ear))
    # --- nose: a soft ridge, never a drawn outline
    over((255, 243, 234), (.40 if f else .34)*bump(X, 3.0)*smooth(Y, ny-2, ny+6)*(1-smooth(Y, -2, 8))*front)
    over((255, 246, 238), .42*bump(X, 3.4)*bump(Y-ny-1.4, 3.4)*front)
    over((214, 150, 130) if f else (204, 146, 120), .20*bump(A-10.5, 3.6)*smooth(Y, ny-2, ny+8)*(1-smooth(Y, -4, 14))*front)
    # --- brows
    b = BROW[head.sex]
    t = np.clip((A-b['front'][0])/(b['tail'][0]-b['front'][0]), -.12, 1.08)
    k = (b['peak'][0]-b['front'][0])/(b['tail'][0]-b['front'][0])
    knots = np.linspace(0, 1, 60)
    pts = np.array([b['front'], b['peak'], b['tail']], float)
    # quadratic arc through the three guide points
    m = np.linalg.solve(np.stack([np.ones(3), [0, k, 1], [0, k*k, 1]], 1), pts[:, 1])
    mid = m[0]+m[1]*t+m[2]*t*t
    size = np.interp(t, [0, .22, .55, 1], [b['size'][0], b['size'][1], b['size'][1]*.86, b['size'][2]])
    across = (Y-mid)/(size/2)
    grow = noise(t*(40 if f else 36)+across*(3.4-4.6*t)+7, 5 if f else 9)
    fine = noise(t*92+across*(6.4-8.2*t), 11)
    body = (1-smooth(np.abs(across+.10*(grow-.5)), .52, 1.10))*smooth(t, -.07, .17 if f else .11)*(1-smooth(t, .93, 1.03))
    body *= .74+.20*grow+.16*fine
    body *= .62+.38*smooth(t, 0, .34)
    over(b['color'], b['alpha']*np.clip(body, 0, 1)*front)
    # --- eyes
    for lid, ring in zip(head.lids, (lidR, lidL)):
        near = (X*lid['side'] > 4)*front
        x = np.clip(X/1000*lid['side'], lid['inner'][0]*lid['side'], lid['outer'][0]*lid['side'])*lid['side']
        u = lid['u'](X/1000)
        top, low, line = lid['top'](x)*1000, lid['low'](x)*1000, lid['line'](x)*1000
        up = Y-top
        down = low-Y
        side = smooth(u, -.10, .06)*(1-smooth(u, 1.02, 1.30))
        # shadow of the brow bone beside the bridge, then a wash over the lid
        over((214, 150, 130) if f else (206, 146, 122), .24*near*bump(u+.10, .30)*bump(up-6.5, 6))
        fold = np.interp(u, [-.05, .12, .5, .9, 1.14], [.5, 1.5, 3.0, 3.1, 2.3] if f else [.2, .7, 1.9, 2.2, 1.5])
        wash = side*near*smooth(up, -1.5, .3)*(1-smooth(up, fold*.9, fold*2.6))
        over((226, 158, 142) if f else (214, 156, 134), (.62 if f else .34)*wash)
        over((255, 226, 214), (.30 if f else .10)*near*bump(u-.5, .26)*bump(up-1.7, .9))
        crease = bump(up-fold, .52 if f else .46)*smooth(u, -.02, .22)*(1-smooth(u, 1.0, 1.2))
        over((150, 84, 72) if f else (142, 88, 72), (.80 if f else .62)*crease*near)
        # wet inner corner
        over((238, 160, 150), .7*near*bump(np.hypot(X/1000-lid['inner'][0], Y/1000-lid['inner'][1])*1000, 1.7))
        # tear-trough highlight that keeps the lower lid young
        sal = np.interp(u, [0, .5, 1], [2.2, 3.1, 2.5])
        over((255, 238, 230), (.62 if f else .26)*near*side*bump(down-sal*.72, 1.25)*smooth(u, .02, .24)*(1-smooth(u, .84, 1.02)))
        over((210, 140, 126) if f else (202, 144, 122), (.34 if f else .22)*near*bump(down-sal*1.72, .95)*smooth(u, .04, .3)*(1-smooth(u, .80, 1.05)))
        # waterline and lash line
        over((242, 194, 182) if f else (236, 186, 168), .7*near*side*(1-smooth(ring, 2.2, 3.1))*(down > -2.5)*(Y < line))
        lower = near*bump(down-.20, .42)*smooth(u, .15, .75)*(1-smooth(u, .99, 1.06))
        over((104, 62, 54), (.70 if f else .42)*lower)
        if f:       # a few drawn lashes toward the outer corner
            hair = bump(((u*15) % 1)-.5-.10*(down-1), .13)*smooth(u, .46, .62)*(1-smooth(u, .96, 1.0))*smooth(down, 0, .3)*(1-smooth(down, .5, 1.9))
            over((74, 46, 42), .60*near*hair)
        upper = near*(Y >= line-.4)*(1-smooth(up, .10, .95 if f else .6))*smooth(u, -.04, .10)*(1-smooth(u, 1.0, 1.05))
        over((42, 26, 24), .96*upper)
        # a short tapered wing
        ox, oy = lid['outer'][0]*1000*lid['side'], lid['outer'][1]*1000
        reach, rise = (5.0, 2.5) if f else (2.4, .9)
        s = np.clip(((X*lid['side']-ox+1)*reach+(Y-oy)*rise)/(reach**2+rise**2), 0, 1)
        gap = np.hypot(X*lid['side']-ox+1-s*reach, Y-oy-s*rise)
        over((46, 28, 26), (.92 if f else .55)*near*(1-smooth(gap, .55*(1-s), .30+.62*(1-s))))
    # --- lips: colour gathers at the centre and melts into the skin
    edge = 1-smooth(lip, 4.7, 6.5)
    over((236, 150, 144) if f else (224, 160, 144), (.92 if f else .72)*edge)
    over((224, 104, 110) if f else (208, 126, 114), (.80 if f else .55)*(1-smooth(lip, 2.4, 5.6)))
    over((190, 54, 70) if f else (176, 88, 82), (.78 if f else .60)*(1-smooth(lip, .8, 3.4)))
    ly = np.median(Y[(lip < .6) & (A < 5)]) if np.any((lip < .6) & (A < 5)) else -67
    over((255, 236, 232), (.50 if f else .16)*bump(X, 6.0)*bump(lip-3.7, .8)*(Y < ly))
    over((255, 232, 226), (.26 if f else .10)*bump(A-4.6, 2.2)*bump(lip-5.4, .7)*(Y > ly))
    over((206, 140, 126), .22*bump(X, 9)*bump(Y-ly+11.5, 3.0)*front*(1-edge))
    # --- roots under the hair keep the parting from looking bald
    over((74, 56, 52), .72*smooth(Y, 84, 98))
    w, h = ATLAS
    out = np.full((h, w, 3), base)
    out[inside] = img
    missing = (~inside).astype(np.uint8)
    out = np.clip(out, 0, 255).astype(np.uint8)
    # guard band around the island
    dist, label = cv2.distanceTransformWithLabels(missing, cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)
    table = np.zeros((label.max()+1, 3), np.uint8)
    table[label[inside]] = out[inside]
    out[~inside] = table[label[~inside]]
    skin = front.astype(bool) & (np.abs(Y) < 60)
    tone = np.median(img[(front > .5) & (Y > -95) & (Y < 70)], 0)
    return out, dict(source=source, faces=faces, uv=uv, ao=ao, tone=tone)
