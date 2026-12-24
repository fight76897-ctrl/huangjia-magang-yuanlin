"""Paint the portrait atlases straight onto the head from visage.py.

The mesh follows the design sheet to the pixel, so the drawn eyes, brows, nose
and lips of the sheet fall onto the sculpted ones."""
import numpy as np
import cv2
from face_plate import Sampler
from visage import ATLAS, smooth, bump, atlas_uv, triangles, jaw_line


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


def paint(head):
    """Side, neck and ears are painted, the face itself comes from the sheet."""
    f = head.sex == 'F'
    source, faces, uv = split_seam(head.p, head.faces)
    tris = triangles(faces)
    ao = occlusion(head.p, head.tris, head.true)
    data = np.column_stack([head.p*1000, np.minimum(head.lip, 30), np.minimum(head.lidR, 30), np.minimum(head.lidL, 30), ao, head.ear, head.true])[source]
    inside, v = raster(uv, tris, data)
    X, Y, Z, lip, lidR, lidL, vis, ear, nx, ny, nz = v.T
    A = np.abs(X)
    sheet = Sampler(head.sex)
    centre, cheek = sheet(np.array([10., 40., 52.]), np.array([40., -62., -24.]))[[0, 1]], sheet(np.array([52.]), np.array([-24.]))[0]
    side = .5*cheek+.5*centre[1]
    img = np.tile(side, (len(X), 1))

    def over(color, alpha):
        nonlocal img
        alpha = np.clip(alpha, 0, 1)[:, None]
        img = img*(1-alpha)+np.array(color, float)*alpha
    # The sheet covers what faces forward. It fades out before the skin turns
    # away so far that the drawing would be stretched.
    facing = nz/np.maximum(1e-6, np.sqrt(nx*nx+ny*ny+nz*nz))
    front = smooth(Z, 14, 34)*smooth(facing+.30*(1-smooth(A, 40, 56)), .10, .34)
    under = jaw_line(Z/1000, head.sex)*1000-Y
    front *= 1-smooth(under, -1.0, 2.5)*smooth(A, 6, 30)
    front = np.where((np.minimum(lidR, lidL) < 9) | (lip < 9), np.maximum(front, smooth(Z, 40, 52)), front)
    # ambient visibility of the painted part, tinted by blood instead of grey
    warm = np.array([.30, .52, .58])
    dark = np.clip((1-vis-.18)*1.25, 0, 1)*(1-.6*smooth(-Y, 96, 112))
    over(side*np.array([1., .90, .86]), .55*ear)
    # The throat has the tone of the middle of the face, not of the lit cheek.
    face = np.median(sheet(X, Y)[(Z > 60) & (Y > -95) & (Y < 70)], 0)
    over(face, .92*smooth(under, -2, 16)*(1-ear))
    img *= 1-dark[:, None]*warm
    # the neck steps back under the jaw: one soft warm shadow
    fall = smooth(under, -1.5, 5)*(1-smooth(under, 10, 60))
    over(side*np.array([.86, .72, .66]), .60*fall*(1-.45*smooth(-Z, 10, 50)))
    over(side*np.array([.90, .80, .74]), .30*bump(under+5, 6)*smooth(A, 26, 46)*(1-ear))
    img = img*(1-front[:, None])+sheet(X, Y)*front[:, None]
    # roots under the hair keep the parting from looking bald
    over((70, 52, 48), .80*smooth(Y+.0042*np.maximum(0, A-20)**2, 74 if f else 70, 88))
    w, h = ATLAS
    out = np.full((h, w, 3), side)
    out[inside] = img
    missing = (~inside).astype(np.uint8)
    out = np.clip(out, 0, 255).astype(np.uint8)
    # guard band around the island
    label = cv2.distanceTransformWithLabels(missing, cv2.DIST_L2, 3, labelType=cv2.DIST_LABEL_PIXEL)[1]
    table = np.zeros((label.max()+1, 3), np.uint8)
    table[label[inside]] = out[inside]
    out[~inside] = table[label[~inside]]
    # What the game compares with the arms and the throat: the whole front of the
    # face, shaded sides included. tests/actors/skin-tone.mjs measures the result.
    tone = np.median(img[(front > .5) & (Z > 60) & (Y > -95) & (Y < 70)], 0)
    if not f:   # his throat sits lower under the jaw and reads lighter than hers
        tone = tone*np.array([.988, .967, .967])
    return out, dict(source=source, faces=faces, uv=uv, ao=ao, tone=tone)
