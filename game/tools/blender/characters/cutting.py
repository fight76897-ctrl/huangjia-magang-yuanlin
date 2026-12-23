"""Sew the garments of garments.py: trim the open edges, add hems, collars and
fastenings, reduce the surface and bind it to the student rig."""
from math import sin, cos, pi, exp, copysign
import bpy
import bmesh
import numpy as np
from mathutils import Vector
import anatomy as hm
import garments as cloth
from garments import Top, Trousers, Shoe, top_weights, leg_weights, smooth, SHOULDER, LIFT
from couture import finish

IVORY, SEAM = 0xfffbef, 0xe2dfd5


class Sheet:
    """Collects the pieces of one garment in lifted space."""

    def __init__(self, g, top=None):
        self.g, self.top = g, top
        self.p, self.n, self.c, self.tris, self.w = [], [], [], [], []
        self.fixed = []

    def add(self, p, n, color, tris, weights=None):
        at = len(self.p)
        c = np.asarray(color, float)
        self.p += list(np.asarray(p, float))
        self.n += list(np.asarray(n, float))
        self.c += list(np.broadcast_to(c, (len(p), 3)))
        self.fixed += [weights]*len(p) if not isinstance(weights, list) else weights
        self.tris += [tuple(int(i)+at for i in t) for t in tris]
        return at

    def grid(self, rows, color, loop=False, flip=False, weights=None, normals=None):
        rows = np.asarray(rows, float)
        k, m = rows.shape[:2]
        if normals is None:
            du = np.roll(rows, -1, 1)-np.roll(rows, 1, 1) if loop else np.gradient(rows, axis=1)
            dv = np.gradient(rows, axis=0)
            normals = np.cross(du, dv)
            normals /= np.maximum(np.linalg.norm(normals, axis=2), 1e-9)[..., None]
            if flip:
                normals = -normals
        tris = []
        for j in range(k-1):
            for i in range(m if loop else m-1):
                a, b = j*m+i, j*m+(i+1) % m
                q = (a, b, b+m, a+m)
                q = q[::-1] if flip else q
                tris += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
        c = np.asarray(color, float)
        if c.ndim == 2:
            c = np.repeat(c[:, None], m, 1)
        return self.add(rows.reshape(-1, 3), normals.reshape(-1, 3), c.reshape(-1, 3) if c.ndim == 3 else c, tris, weights)

    def tube(self, path, radius, color, n=6, weights=None):
        q = np.array(path, float)
        t = np.gradient(q, axis=0)
        t /= np.maximum(np.linalg.norm(t, axis=1), 1e-9)[:, None]
        ref = np.array([0, 0, 1.]) if abs(t[0][2]) < .8 else np.array([1., 0, 0])
        rows, norms = [], []
        a = np.cross(t[0], ref)
        for k in range(len(q)):
            a = a-t[k]*(a@t[k])
            a /= np.linalg.norm(a)
            b = np.cross(t[k], a)
            ang = np.arange(n)*2*pi/n
            d = np.outer(np.cos(ang), a)+np.outer(np.sin(ang), b)
            r = radius if np.isscalar(radius) else radius[k]
            rows.append(q[k]+d*r)
            norms.append(d)
        self.grid(rows, color, loop=True, flip=True, weights=weights, normals=np.array(norms))

    def button(self, centre, normal, radius, color, weights=None):
        n = np.asarray(normal, float)/np.linalg.norm(normal)
        a = np.cross(n, [0, 1, 0]); a /= np.linalg.norm(a)
        b = np.cross(n, a)
        ang = np.arange(10)*2*pi/10
        d = np.outer(np.cos(ang), a)+np.outer(np.sin(ang), b)
        rows = [centre+d*radius, centre+d*radius*.94+n*.0016, centre+d*radius*.55+n*.0019, centre+d*.0001+n*.0013]
        self.grid(rows, np.array([np.asarray(color)*k for k in (.82, 1, .93, .8)]), loop=True, flip=False, weights=weights)

    def sew(self, name, material, weigh, lower=True):
        m = self.g['Surface']()
        p, n = np.array(self.p), np.array(self.n)
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
        if lower and self.top:
            p, share, n = self.top.lower(p, n)
        else:
            share = np.zeros(len(p))
        w = weigh(p, share)
        for i in range(len(p)):
            m.point(tuple(p[i]), tuple(self.c[i]), self.fixed[i] or w[i])
        m.tris = self.tris
        ob = finish(m, name, material)
        ob.data.normals_split_custom_set_from_vertices([(x, -z, y) for x, y, z in n.tolist()])
        ob['student_waist_fit'] = 3
        return ob


def trimmed(p, f, cuts, keep):
    """Clip a marching-cubes surface at planes and reduce it.
    cuts: (point, outward normal, face test on centres)."""
    mesh = bpy.data.meshes.new('cut')
    mesh.from_pydata(p.tolist(), [], f.tolist())
    bm = bmesh.new()
    bm.from_mesh(mesh)
    for co, no, test in cuts:
        faces = [q for q in bm.faces if test(q.calc_center_median())]
        geom = list({v for q in faces for v in q.verts})+list({e for q in faces for e in q.edges})+faces
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=co, plane_no=no, clear_outer=True)
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context='VERTS')
    # largest shell only
    seen, best = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        stack, shell = [v], []
        seen.add(v)
        while stack:
            a = stack.pop()
            shell.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        if len(shell) > len(best):
            best = shell
    best = set(best)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in best], context='VERTS')
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    count = len(bm.faces)
    bm.free()
    ob = bpy.data.objects.new('cut', mesh)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new('reduce', 'DECIMATE')
    mod.ratio = min(1, keep/count)
    ob.data.update()
    out = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    q = np.zeros(len(out.vertices)*3)
    out.vertices.foreach_get('co', q)
    t = np.zeros(len(out.polygons)*3, int)
    out.polygons.foreach_get('vertices', t)
    ob.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(mesh)
    return q.reshape(-1, 3), t.reshape(-1, 3)


def rib(sheet, body, centre, u, v, axis, heights, lifts, colors, n=48, start=0.):
    """Band around an opening: traced on the garment at several offsets along axis."""
    rows, dirs = [], []
    for h, lift in zip(heights, lifts):
        q, d = body.ring(np.asarray(centre)+np.asarray(axis)*h, u, v, n, lift, start=start)
        rows.append(q)
        dirs.append(d)
    rows, dirs = np.array(rows), np.array(dirs)
    turn = np.cross(np.roll(rows, -1, 1)-np.roll(rows, 1, 1), np.gradient(rows, axis=0))
    flip = (turn*dirs).sum() < 0
    turn = -turn if flip else turn
    norm = turn/np.maximum(np.linalg.norm(turn, axis=2), 1e-9)[..., None]
    return sheet.grid(rows, np.array(colors), loop=True, flip=flip, normals=norm)


def front(body, x, y, lift=0., back=False):
    """Points on the front (or back) of a garment."""
    x, y = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float))
    s = 1. if back else -1.
    lo, hi = np.zeros(x.shape), np.full(x.shape, .26)
    for _ in range(18):
        m = (lo+hi)/2
        inside = body.field(np.stack([x, y, s*m], -1)) < 0
        lo, hi = np.where(inside, m, lo), np.where(inside, hi, m)
    return np.stack([x, y, s*(lo+lift)], -1)


def tops(g, sex):
    c, S = g['rgb'], g['Surface']
    f = sex == 'F'
    ivory, seam, accent = c(IVORY), c(SEAM), c(0x374c45)
    shadow = tuple(v*.80 for v in ivory)
    kinds = {1: 'tee', 2: 'shirt', 3: 'hoodie', 4: 'sport', 5: 'coat', 6: 'polo', 7: 'jacket', 8: 'denim', 9: 'jacket', 10: 'gown'}
    for style in range(11):
        kind = style or (6 if f else 1)
        if style in (1, 6) and style == (6 if f else 1):
            continue
        cut = 'loose' if style == 1 else 'loose' if style == 6 and False else kinds[kind]
        top = Top(sex, cut)
        if kind == 9:
            top.c['folds'] = 1.35
        k, low = top.c, top.c['low']
        s, d = top.sleeve_axis()
        long = k['sleeve'] > .3
        p, tri = top.surface(.0068)
        collar_y = {'tee': 1.4570, 'loose': 1.4545, 'sport': 1.4580, 'polo': 1.4590}.get(cut, 1.4600)+.55*max(0, k['ease'])
        slope = .42
        neck_no = Vector((0, 1, -slope)).normalized()
        cuts = [((0, low, 0), (0, -1, 0), lambda q: abs(q.x) < .30 and q.y < low+.03),
                ((0, collar_y, 0), neck_no, lambda q: abs(q.x) < .12 and q.y > 1.36)]
        for e in (-1, 1):
            o = Vector((e*(s[0]+d[0]*k['sleeve']), s[1]+d[1]*k['sleeve'], 0))
            n = Vector((e*d[0], d[1], 0))
            cuts.append((o, n, lambda q, o=o, n=n, e=e: q.x*e > .15 and abs((q-o).dot(n)) < .05 and (abs((q-o-(q-o).dot(n)*n).length) < .16)))
        q, tri = trimmed(p, tri, cuts, 6200 if long else 4700)
        sheet = Sheet(g, top)
        n = top.gradient(q)
        col = np.tile(ivory, (len(q), 1))
        if kind in (4,):       # raglan panel under the arm
            col[(np.abs(q[:, 0]) > .118*top.k) & (q[:, 1] < 1.25) & (q[:, 1] > low+.02) & (np.abs(q[:, 2]) < .055)] = seam
        sheet.add(q, n, (0, 0, 0), tri)
        sheet.c[:len(q)] = list(col)
        # --- hems
        X, Z = np.array([1., 0, 0]), np.array([0, 0, 1.])
        ribbed = cut in ('hoodie', 'jacket', 'knit') and kind != 9
        band = .046 if ribbed else .020
        dark = tuple(v*.88 for v in ivory)
        rib(sheet, top, (0, low, .002), X, Z, (0, 1, 0), [.012, .0005, -.001, .004, band-.003, band, band+.001], [-.010, -.0065, .0002, .0018, .0020, .0012, -.0010],
            [shadow, shadow, dark, ivory, ivory, seam, ivory] if not ribbed else [shadow, shadow, dark, seam, seam, dark, ivory], n=56)
        for e in (-1, 1):
            axis = np.array([-e*d[0], -d[1], 0])
            o = np.array([e*(s[0]+d[0]*k['sleeve']), s[1]+d[1]*k['sleeve'], 0])
            u = np.array([e*d[1], -d[0], 0])*-1
            cuff = .052 if ribbed else .046 if cut in ('shirt', 'denim') else .017
            rib(sheet, top, o, u, Z, axis, [.012, .0005, -.001, .004, cuff-.003, cuff, cuff+.001], [-.009, -.006, .0002, .0018, .0020, .0012, -.0010],
                [shadow, shadow, dark, seam if ribbed or kind in (4, 6) else ivory, seam if ribbed or kind in (4, 6) else ivory, seam, ivory], n=26)
        # --- neck
        o = np.array([0, collar_y, 0])
        u, v = X, np.array([0, slope, 1.])/np.hypot(slope, 1)
        up = np.array([0, 1, -slope])/np.hypot(slope, 1)
        edge, out = top.ring(o, u, v, 52, 0., reach=.16)
        inward = -(edge-o)
        inward /= np.linalg.norm(inward, axis=1)[:, None]
        chest = {'Chest': 1.}
        def loop(rows, colors, flip=None):
            rows = np.array(rows)
            turn = np.cross(np.roll(rows, -1, 1)-np.roll(rows, 1, 1), np.gradient(rows, axis=0))
            wrong = (turn[:len(rows)//2]*-inward).sum() < 0
            sheet.grid(rows, np.array(colors), loop=True, flip=wrong)
        if cut in ('tee', 'loose', 'sport', 'knit'):
            tone = seam if cut != 'loose' else ivory
            a = [edge-up*.0060-inward*.0008, edge-up*.0045-inward*.0030, edge+up*.0035-inward*.0024, edge+up*.0100+inward*.0040, edge+up*.0118+inward*.0080,
                 edge+up*.0095+inward*.0108, edge-up*.0080+inward*.0085]
            loop(a, [ivory, seam, tone, tone, tone, shadow, shadow])
        elif cut in ('polo', 'shirt', 'denim'):
            # Stand, then a leaf that rolls over and opens at the front.
            ang = np.arctan2(edge[:, 2], edge[:, 0])
            m = 45
            t = np.linspace(-1, 1, m)
            a = np.interp(t, [-1, 1], [np.radians(-90+4), np.radians(-90+356)])
            idx = np.argsort((ang+pi/2) % (2*pi))
            base = np.stack([np.interp((a+pi/2) % (2*pi), ((ang+pi/2) % (2*pi))[idx], edge[idx, j], period=2*pi) for j in range(3)], 1)
            inn = np.stack([np.interp((a+pi/2) % (2*pi), ((ang+pi/2) % (2*pi))[idx], inward[idx, j], period=2*pi) for j in range(3)], 1)
            ahead = 1-np.abs(t)                       # 0 at the front opening, 1 at the nape
            stand = (.024+.006*smooth(ahead, .1, .7))*(1 if cut != 'polo' else .86)
            leaf = np.interp(ahead, [0, .10, .24, .5, 1], [.066, .060, .049, .043, .043])*(1 if cut != 'polo' else .92)
            rows = [base-up*.003, base+up*stand[:, None]*.6+inn*.0045, base+up*stand[:, None]+inn*.0060]
            crest = rows[-1]
            side = np.sign(-t)
            for h in (.12, .4, .72, 1.):
                fallrow = crest-inn*(.0050+.0195*h*np.interp(ahead, [0, .2, 1], [.60, .95, 1]))[:, None]+up*(.0028*(1-h))-up*(leaf*h)[:, None]
                # points spread away from the button line
                fallrow = fallrow+np.outer(-side*np.interp(ahead, [0, .16, .34], [.026, .010, 0])*h, X)+np.outer(np.interp(ahead, [0, .2], [-.010, 0])*h, Z)
                rows.append(fallrow)
            rows = np.array(rows)
            # keep the leaf outside the yoke
            for j in range(3, len(rows)):
                dist = top.field(rows[j])
                need = np.maximum(0, .0032-dist)
                rows[j] += top.gradient(rows[j])*need[:, None]
            # A turned edge, and its shade on the cloth below.
            under = rows[-1]-top.gradient(rows[-1])*.0030+up*.0030
            rows = np.concatenate([rows, [under]])
            tip = rows[-2]
            body_p = np.array(sheet.p[:len(q)])
            for start in range(0, len(q), 2000):
                part = body_p[start:start+2000]
                near = np.sqrt(((part[:, None]-(tip-up*.006)[None])**2).sum(2)).min(1)
                for i, a in enumerate(1-.17*np.exp(-(near/.0085)**2)):
                    sheet.c[start+i] = np.asarray(sheet.c[start+i])*a
            hue = np.array([shadow, shadow, ivory, ivory, ivory, ivory, np.array(seam)*.97, np.array(shadow)*.72])
            sheet.grid(rows, hue, flip=False)
        else:       # stand collar on jackets, plain facing on coats and gowns
            tall = {'jacket': .034, 'hoodie': .010, 'coat': .012, 'gown': .010}[cut]
            a = [edge-up*.004-inward*.001, edge+up*.004-inward*.0026, edge+up*tall*.75+inward*.0010, edge+up*tall+inward*.0045, edge+up*tall*.7+inward*.0085, edge-up*.008+inward*.008]
            loop(a, [ivory, seam if cut == 'jacket' else ivory, seam if cut == 'jacket' else ivory, dark, shadow, shadow])
        neck_front = float(edge[np.argmin(edge[:, 2]), 1])
        def panel(x0, x1, y0, y1, lift, color, rows=9, cols=3, back=False, taper=None):
            """Applied strip or pocket with a folded edge."""
            ys = np.linspace(y0, y1, rows)
            out = []
            for y in ys:
                a, b = (x0, x1) if taper is None else taper(y)
                xs = np.concatenate([[a], np.linspace(a, b, cols), [b]])
                r = front(top, xs, np.full(len(xs), y), lift, back)
                r[[0, -1]] = front(top, xs[[0, -1]], np.full(2, y), -.0012, back)
                out.append(r)
            out = np.array(out)
            for j, o2 in ((0, 0), (-1, -1)):
                end = front(top, out[j][:, 0], out[j][:, 1], -.0012, back)
                out = np.concatenate([[end], out]) if j == 0 else np.concatenate([out, [end]])
            turn = np.cross(np.gradient(out, axis=1), np.gradient(out, axis=0))[..., 2].mean()
            sheet.grid(out, color, flip=(turn > 0) != back)
        # --- fronts
        if cut in ('polo', 'shirt', 'denim'):
            end = 1.285 if cut == 'polo' else low+.012
            panel(-.0165, .0165, neck_front-.002, end, .0022, ivory, rows=9 if cut == 'polo' else 22)
            ys = np.arange(neck_front-.022, end+.012, -(.045 if cut == 'polo' else .074))
            for y in ys:
                q0 = front(top, 0., y, .0030)
                sheet.button(q0, (0, .05, -1), .0052, c(0xcfc6b6 if cut != 'denim' else 0xb98a4a))
        if cut == 'shirt':
            panel(-.103*top.k, -.040, 1.292, 1.196, .0020, ivory, rows=7, cols=5)
        if cut == 'denim':
            for e in (-1, 1):
                a, b = sorted((e*.043, e*.108*top.k))
                panel(a, b, 1.305, 1.268, .0034, seam, rows=4, cols=5)
                panel(a+.004, b-.004, 1.268, 1.180, .0018, ivory, rows=6, cols=4)
                sheet.button(front(top, e*.0755*top.k, 1.279, .0046), (0, 0, -1), .0042, c(0xb98a4a))
        if cut == 'tee':
            panel(-.104, -.046, 1.302, 1.222, .0018, accent, rows=7, cols=5)
        if cut in ('jacket', 'gown'):
            zipper = c(0x8f979c if cut == 'jacket' else 0x24576a)
            panel(-.0085, .0085, neck_front+.002, low+.006, .0014, ivory, rows=22, cols=2)
            ys = np.linspace(neck_front+.004, low+.008, 26)
            sheet.tube(front(top, np.zeros(26), ys, .0030), .0017 if cut == 'jacket' else .0012, zipper, n=5)
        if kind == 7:
            for e in (-1, 1):       # track stripes on the sleeve
                for off in (-.011, .011):
                    ts = np.linspace(.045, k['sleeve']-.06, 16)
                    o = np.array([s[0], s[1], 0])
                    outdir = np.array([cos(LIFT), sin(LIFT), 0])
                    line = []
                    for t in ts:
                        base = o+d*t+np.array([0, 0, off])
                        lo, hi = 0., .13
                        for _ in range(16):
                            mid = (lo+hi)/2
                            lo, hi = (mid, hi) if top.field((base+outdir*mid)[None])[0] < 0 else (lo, mid)
                        line.append(base+outdir*(lo+.0011))
                    line = np.array(line)*[e, 1, 1]
                    w = np.array([0, 0, .0042])
                    sheet.grid(np.array([line-w, line+w]), accent, flip=e < 0)
        if cut == 'coat':
            for e in (-1, 1):       # notched lapel
                vs = np.linspace(0, 1, 13)
                rows = []
                for t in vs:
                    y = 1.448-.268*t
                    xi = np.interp(t, [0, 1], [.043, .0035])
                    xo = np.interp(t, [0, .30, .34, .42, 1], [.054, .070, .064, .092, .006])*top.k
                    xs = np.linspace(xi, max(xo, xi+.001), 5)
                    rows.append(front(top, xs, np.full(5, min(y, 1.43)), .0050-.0012*0)+np.array([0, max(0, y-1.43), .010*max(0, y-1.43)/.02]))
                rows = np.array(rows)*[e, 1, 1]
                rim = rows.copy()
                rim[:, -1] -= [0, 0, -.0042]
                sheet.grid(np.concatenate([rows, rim[:, -1:]], 1), ivory, flip=e < 0)
                sheet.tube(rows[:, -1], .0011, np.array(shadow)*.86, n=5)
                panel(*sorted((e*.052*top.k, e*.136*top.k)), .905, .765, .0040, ivory, rows=8, cols=5)
                panel(*sorted((e*.052*top.k, e*.136*top.k)), .905, .888, .0052, seam, rows=3, cols=5)
            panel(-.100*top.k, -.050, 1.268, 1.180, .0026, ivory, rows=6, cols=4)
            ys = np.linspace(1.185, low+.006, 30)
            sheet.tube(front(top, np.full(30, .0045), ys, .0008), .0016, seam, n=5)
            for y in (1.150, 1.055, .960, .865):
                sheet.button(front(top, -.011, y, .0010), (0, 0, -1), .0062, c(0xcfd2d6))
        if cut == 'gown':
            for e in (-1, 1):       # hood trim
                ys = np.linspace(1.425, 1.120, 14)
                a = np.interp(ys, [1.120, 1.425], [.010, .062])
                rows = np.stack([front(top, a, ys, .0035), front(top, a+.011, ys, .0050), front(top, a+.022, ys, .0035)], 1)*[e, 1, 1]
                sheet.grid(rows, c(0x3f8fa8), flip=e < 0)
        if cut == 'hoodie':
            def pouch(y):
                t = (y-.945)/(1.105-.945)
                w = np.interp(t, [0, .45, 1], [.118, .118, .078])*top.k
                return -w, w
            panel(0, 0, 1.105, .945, .0060, ivory, rows=9, cols=9, taper=pouch)
            # Hood lying on the shoulders.
            m, r = 41, 14
            t = np.linspace(-1, 1, m)
            a = -pi/2+pi*(1+t)*.955+pi*.045
            back = smooth(1-np.abs(t), .12, .80)
            rows = []
            for j in range(r):
                b = 2*pi*j/r
                size_o, size_u = .0125+.0265*back, .015+.0215*back
                rad = .069+.021*back+size_o*np.cos(b)
                y = collar_y-.012+.4*(rad*np.sin(a))*.45+.016*back+size_u*np.sin(b)*(1+.25*back*np.cos(b))
                rows.append(np.stack([rad*np.cos(a), y, rad*np.sin(a)*1.02+.006+.016*back], 1))
            rows = np.array(rows).transpose(1, 0, 2)
            shade = np.array([[np.array(ivory)*(1-.20*max(0, -cos(2*pi*j/r))) for j in range(r)] for _ in range(m)])
            sheet.grid(rows, (0, 0, 0), loop=True, flip=True, weights=chest)
            sheet.c[-m*r:] = list(shade.reshape(-1, 3))
            for e in (-1, 1):
                ys = np.linspace(neck_front+.006, 1.235-.02*(e > 0), 10)
                line = front(top, e*np.linspace(.020, .034, 10), ys, .0042)
                sheet.tube(line, .0027, seam, n=6)
        ob = sheet.sew(('Layer'+str(style) if style else 'Student')+sex, 'Denim' if kind == 8 else 'Pique', lambda p, w: top_weights(top, p, w))
        garment_keys(ob, kind in (5, 10), sex)


def garment_keys(ob, coat, sex):
    from tailor import base_top, strap_path, sling_path
    ease = lambda x, a, b: float(smooth(x, a, b))
    ob.shape_key_add(name='Basis')
    co = np.array([(v.co.x, v.co.z, -v.co.y) for v in ob.data.vertices])
    base = base_top(sex)
    sleeve = {g.index for g in ob.vertex_groups if g.name[1:] in ('Arm', 'Forearm', 'Palm')}
    arm = np.array([sum(e.weight for e in v.groups if e.group in sleeve) for v in ob.data.vertices])

    def press(path, reach):
        """Webbing pulls thick cloth down to the shirt it was fitted on."""
        dist = np.full(len(co), 9.)
        for a, b in zip(path, path[1:]):        # whole segments, not just their ends
            if np.linalg.norm(b-a) > .2:
                continue
            t = np.clip(((co-a)@(b-a))/max((b-a)@(b-a), 1e-12), 0, 1)
            dist = np.minimum(dist, np.linalg.norm(co-a-t[:, None]*(b-a), axis=1))
        # Leave the sleeves alone: near the armpit by place, lower down, where
        # the webbing goes round the flank, by the bones that carry the cloth.
        flank = 1-smooth(co[:, 1], 1.10, 1.15)
        free = (1-smooth(np.abs(co[:, 0]), .150, .178))*(1-flank)+(1-smooth(arm, .15, .45))*flank
        out = np.maximum(0, base.field(co)+.0008)
        return -base.gradient(co)*(out*(1-smooth(dist, reach*.62, reach*1.7))*free)[:, None]
    straps = np.concatenate([strap_path(sex, s) for s in (-1, 1)])
    pressed = {'Harness': press(straps, .034), 'Sling': press(sling_path(sex), .026)}
    for key in ['HipFlex', 'ReachL', 'ReachR', 'Harness', 'Sling']:
        sk = ob.shape_key_add(name=key, from_mix=False)
        for i, v in enumerate(sk.data):
            x, z, y = v.co
            z = -z
            if key == 'HipFlex':
                a = 1-ease(y, .848, 1.042)
                v.co.z += a*(.063 if not coat else .115)*ease(-z, .017, .11)
                v.co.y += a*.039*ease(-z, 0, .12)
                v.co.x += copysign(.024*a*ease(abs(x), .064, .171), x)
                v.co.z -= .013*a*ease(abs(x), .11, .17)
            elif key in pressed:
                d = pressed[key][i]
                v.co.x += d[0]
                v.co.z += d[1]
                v.co.y -= d[2]
            elif (key == 'ReachL') == (x < 0):
                a = ease(abs(x), .094, .215)*ease(y, 1.19, 1.38)
                v.co.z += a*.021
                v.co.x += copysign(a*.009, x)


def bare_legs(g, sex, sheet, top=.62):
    """Scanned legs, straightened onto the rig."""
    f = sex == 'F'
    v = hm.human('female' if f else 'male')
    unit = (.112 if f else .101)
    joints = [hm.center(v, n) for n in ('upper-leg', 'knee', 'ankle')]
    heights = (.903, .487, .102)
    bases = []
    for a, b in zip(joints, joints[1:]):
        axis = (b-a)/np.linalg.norm(b-a)
        n = np.cross(axis, [0, 0, 1]); n /= np.linalg.norm(n)
        bases.append((n, np.cross(axis, n)))
    faces = [[i for i, _ in q] for q in hm.groups['body']]
    use = [q for q in faces if all(joints[2][1]-.25 < v[i, 1] < joints[0][1]-.75 and v[i, 0] > .02 for i in q)]
    ids = sorted({i for q in use for i in q})
    at = {i: k for k, i in enumerate(ids)}
    p = np.zeros((len(ids), 3))
    for k, i in enumerate(ids):
        def project(j):
            a, b = joints[j], joints[j+1]
            axis = b-a
            t = (v[i]-a)@axis/(axis@axis)
            q = v[i]-a-t*axis
            n, r = bases[j]
            return np.array([unit*(n@q), heights[j]+(heights[j+1]-heights[j])*t, -unit*(q[2])])
        a, b = project(0), project(1)
        t = float(smooth(.487-(a[1]+b[1])/2, -.07, .07))
        p[k] = a+(b-a)*t
    sign = 1 if p[p[:, 1] > .6][:, 0].mean() > -.5 else -1
    outward = np.array([v[i, 0]-joints[1][0] for i in ids])
    if (outward*p[:, 0]).sum() < 0:
        p[:, 0] *= -1
    # Hidden under the cloth, the thigh only has to close the opening.
    slim = (.92 if f else .96)*(1-.26*smooth(p[:, 1], top-.12, top-.01))
    p[:, 0] *= slim
    p[:, 2] = p[:, 2]*slim
    keep = p[:, 1] < top
    use = [q for q in use if all(keep[at[i]] for i in q)]
    tone = g['rgb'](0xefbd9f if f else 0xe5af92)
    tri = np.array([(q[0], q[j], q[j+1]) for q in ([at[i] for i in q] for q in use) for j in (1, 2)])
    used = np.unique(tri)
    order = np.full(len(p), -1)
    order[used] = np.arange(len(used))
    p, tri = p[used], order[tri]
    for s in (-1, 1):
        q = p*[s, 1, 1]+[s*(.099), 0, 0]
        q[:, 0] -= s*.010*smooth(q[:, 1], .60, .84)
        t = tri if s > 0 else tri[:, ::-1]
        n = np.zeros_like(q)
        c = np.cross(q[t[:, 1]]-q[t[:, 0]], q[t[:, 2]]-q[t[:, 0]])
        for j in range(3):
            np.add.at(n, t[:, j], c)
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
        away = q-np.array([s*.099, 0, 0])
        if (n[:, 0]*away[:, 0]+n[:, 2]*away[:, 2]).sum() < 0:
            n, t = -n, t[:, ::-1]
        sheet.add(q, n, tone, t)


def bottoms(g, sex):
    c = g['rgb']
    f = sex == 'F'
    col = np.array(c(0x42444b if f else 0x252c3d))
    seam, dark = np.array(c(0x706755)), col*.74
    X, Z = np.array([1., 0, 0]), np.array([0, 0, 1.])
    for name in ['Jeans', 'Casual', 'Shorts', 'Sport', 'Pleats']:
        sheet = Sheet(g)
        if name == 'Pleats':
            n, rows, hue = 96, [], []
            for t in np.linspace(0, 1, 17):
                a = np.linspace(0, 2*pi, n, endpoint=False)
                knife = np.abs((a*24/(2*pi)) % 1-.35)
                fold = (.35-knife)*.030*(1-t)**.8
                rx = np.interp(t, [0, .55, .86, 1], [.285, .215, .166, .150])*(1 if not f else .955)
                rz = np.interp(t, [0, .55, .86, 1], [.235, .172, .119, .101])
                sway = .008*np.sin(3*a+1)*(1-t)
                y = .335+.612*t+.005*np.sin(5*a)*(1-t)
                rows.append(np.stack([(rx+fold+sway)*np.cos(a), np.broadcast_to(y, a.shape), (rz+fold+sway)*np.sin(a)+.003], 1))
                hue.append(col*(.90+.1*t))
            hue[-1] = hue[-2] = col*.9
            sheet.grid(rows, np.array(hue), loop=True, flip=True)
            inner = [r*[.985, 1, .985] for r in rows[:7]]
            sheet.grid(inner, col*.55, loop=True)
            count = len(sheet.p)
            bare_legs(g, sex, sheet, .56)
        else:
            body = Trousers(sex, name.lower())
            hem = {'Jeans': .070, 'Casual': .072, 'Sport': .086, 'Shorts': .548}[name]
            p, tri = body.surface(hem-.03, .0068)
            cuts = [((0, .957, 0), (0, 1, 0), lambda q: q.y > .93), ((0, hem, 0), (0, -1, 0), lambda q: q.y < hem+.03)]
            q, tri = trimmed(p, tri, cuts, 5200 if name != 'Shorts' else 2600)
            sheet.add(q, body.gradient(q), col, tri)
            for s in (-1, 1):
                band = .026 if name != 'Sport' else .040
                rib(sheet, body, (s*.099, hem, .004), X, Z, (0, 1, 0), [.014, .0005, -.001, .004, band-.003, band, band+.001], [-.010, -.006, .0002, .0018, .0019, .0011, -.0010],
                    [dark, dark, dark, col, col, seam if name == 'Jeans' else dark, col], n=30)
            rib(sheet, body, (0, .957, .003), X, Z, (0, -1, 0), [.010, -.001, .002, .030, .032, .033], [-.008, -.001, .0016, .0018, .0010, -.0010], [dark, dark, col, col, dark, col], n=44)
            k = body.k
            if name in ('Jeans', 'Casual'):
                for s in (-1, 1):       # patch pockets and front pocket openings
                    rows = []
                    for y in np.linspace(.880, .762, 8):
                        w = np.interp(y, [.762, .785, .880], [.004, .047, .053])*k
                        xs = s*.078*k+np.linspace(-w, w, 5)
                        r = front(body, xs, np.full(5, y), .0026, back=True)
                        r[[0, -1]] = front(body, xs[[0, -1]], np.full(2, y), .0004, back=True)
                        rows.append(r)
                    hue = np.array([seam if name == 'Jeans' else dark]+[col*1.04]*6+[seam if name == 'Jeans' else dark])
                    sheet.grid(np.array(rows), hue, flip=False)
                    t = np.linspace(0, 1, 9)
                    line = front(body, s*(.066+.070*t**1.5)*k, .925-.075*t, .0010)
                    sheet.tube(line, .0015, seam if name == 'Jeans' else dark, n=5)
                line = front(body, np.full(8, .004), np.linspace(.925, .835, 8), .0008)
                sheet.tube(line, .0014, dark, n=5)
            if name == 'Sport':
                for s in (-1, 1):
                    ys = np.linspace(.925, .115, 26)
                    pts = []
                    for y in ys:
                        lo, hi = 0., .13
                        cx = .099-.010*float(smooth(y, .60, .84))
                        for _ in range(16):
                            m = (lo+hi)/2
                            lo, hi = (m, hi) if body.field(np.array([[s*(cx+m), y, .002]]))[0] < 0 else (lo, m)
                        pts.append([s*(cx+lo+.0012), y, .002])
                    pts = np.array(pts)
                    w = np.array([0, 0, .0085])
                    sheet.grid(np.array([pts-w, pts+w]), c(0xe9ede6), flip=s < 0)
            count = len(sheet.p)
            if name == 'Shorts':
                bare_legs(g, sex, sheet, .66)
        if name == 'Pleats':
            def weigh(p, _):
                out = []
                for i, (x, y, z) in enumerate(p):
                    if i >= count:
                        out.append(leg_weights([(x, y, z)])[0])
                        continue
                    t = float(smooth(y, .52, .93))
                    side = float(smooth(x, -.115, .115))
                    free = (1-t)*.88
                    out.append({'Pelvis': 1-free, 'RThigh': free*side, 'LThigh': free*(1-side)})
                return out
        else:
            weigh = lambda p, _: leg_weights(p)
        ob = sheet.sew(name+sex, 'Denim' if name == 'Jeans' else 'Pique', weigh, lower=False)
        # The runtime waist patch was written for the older panels. A key marks the new cut.
        ob.shape_key_add(name='Basis')
        seat = ob.shape_key_add(name='Seat', from_mix=False)
        for v in seat.data:
            if v.co.z > .80:
                v.co.y += .006*float(smooth(v.co.z, .80, .90))*float(smooth(-v.co.y, .05, .10))


# The ankle joint stands 108 mm over the ground when the shoe is flat.
SOLE = -.0048


def shoes(g, sex):
    c = g['rgb']
    k = .94 if sex == 'F' else 1.
    white = np.array(c(0xfffdf6))
    accents = {'Sneakers': 0x9caa9f if sex == 'F' else 0xaeb4b8, 'CanvasShoe': 0x3f4d63, 'Court': 0x8a7464, 'Runner': 0x4a7d79}
    bodies = {'Sneakers': 0xfffdf6, 'CanvasShoe': 0x55637a, 'Court': 0xd9cbb7, 'Runner': 0xf1f3f0}

    def bind(p, _):
        out = []
        for x, y, z in p:
            side = 'R' if x > 0 else 'L'
            t = float(smooth(-z, .100, .150))
            out.append({side+'Ankle': 1-t, side+'Toe': t} if 0 < t < 1 else {side+('Toe' if t else 'Ankle'): 1.})
        return out
    for name in ('Sneakers', 'CanvasShoe', 'Court', 'Runner'):
        shoe = Shoe(name, k)
        p, tri = shoe.surface()
        high = shoe.o['high']
        q, tri = trimmed(p, tri, [((0, .020, 0), (0, -1, 0), lambda v: v.y < .03), ((0, high, 0), (0, 1, -.22), lambda v: v.y > .06)], 1500)
        n = shoe.gradient(q)
        body, accent = np.array(c(bodies[name])), np.array(c(accents[name]))
        sheet = Sheet(g)
        centre, d, r = shoe.outline()
        for s in (-1, 1):
            place = lambda v: np.asarray(v)*[s, 1, 1]+[s*.099, SOLE, 0]
            hue = np.tile(body, (len(q), 1))
            hue *= (.93+.07*smooth(q[:, 1], .02, .05))[:, None]
            at = sheet.add(place(q), n*[s, 1, 1], (0, 0, 0), tri if s > 0 else tri[:, ::-1])
            sheet.c[at:at+len(q)] = list(hue)
            def on(x, y, z, lift):
                """Drop a point onto the upper along its normal."""
                v = np.stack(np.broadcast_arrays(np.asarray(x, float), y, z), -1)
                for _ in range(7):
                    v = v-shoe.gradient(v)*(shoe.field(v)-lift)[..., None]
                return v
            # Padded collar.
            ang = np.linspace(0, 2*pi, 22, endpoint=False)
            rim = np.stack([np.cos(ang)*.040*k, high+.22*np.sin(ang)*.045, .008+np.sin(ang)*.045], -1)
            for _ in range(6):
                gr = shoe.gradient(rim)
                gr[:, 1] = 0
                rim = rim-gr*shoe.field(rim)[:, None]
            sheet.tube(place(np.vstack([rim, rim[:2]])), .0046, accent if name != 'Sneakers' else body*.95, n=6)
            # Tongue and laces.
            zs = np.linspace(-.090, -.034, 5)
            tongue = np.stack([on(x, .075, np.linspace(-.098, -.024, 8), .0012) for x in (-.013, 0, .013)], 1)
            sheet.grid(place(tongue), body*.90, flip=s > 0)
            for j, z in enumerate(zs):
                x = np.linspace(-.021, .021, 7)
                sheet.tube(place(on(x, .080, z+.006*np.sign(x)*(j % 2*2-1)*np.abs(x)/.021, .0026)), .0019, white*.98, n=5)
            for e in (-1, 1):       # eyelet rows
                strip = np.stack([on(np.full(8, e*w), .070, np.linspace(-.098, -.026, 8), .0011) for w in (.018, .029)], 1)
                sheet.grid(place(strip), accent if name in ('Runner', 'Court') else body*.96, flip=(s*e) > 0)
                # one slanted side panel, heel counter
                t = np.linspace(0, 1, 7)
                if name != 'CanvasShoe':
                    side = np.stack([on(e*.050, .028+.030*t, z0+.030*t, .0012) for z0 in (-.052, -.034)], 1)
                    sheet.grid(place(side), accent, flip=(s*e) < 0)
            a = np.linspace(-1.05, 1.05, 11)
            counter = np.stack([on(np.sin(a)*.045, y, .030+np.cos(a)*.050, .0014) for y in (.030, .050, .068)], 0)
            sheet.grid(place(counter), accent if name != 'Sneakers' else accent*.98, flip=s < 0)
            if name == 'CanvasShoe':    # rubber toe cap and stitched foxing
                a = np.linspace(-1.25, 1.25, 13)
                cap = np.stack([on(np.sin(a)*(.050-w), .024+h, -.118-np.cos(a)*(.060-w), .0016) for h, w in ((0, 0), (.012, .003), (.022, .013))], 0)
                sheet.grid(place(cap), white*.97, flip=s > 0)
        sheet.sew(name+sex, 'SportMesh', bind, lower=False)
    sole = Sheet(g)
    shoe = Shoe('Runner', k)
    centre, d, r = shoe.outline(48)
    rubber = np.array(c(0xe9e6de))
    for s in (-1, 1):
        rows, hue = [], []
        for y, off, tone in ((-.0010, -.030, .70), (-.0012, -.0045, .72), (.0030, .0004, .86), (.0150, .0022, 1.), (.0165, .0012, .86), (.0180, .0022, 1.), (.0285, .0016, 1.), (.0310, -.0010, .96), (.0305, -.0060, .9)):
            v = centre+d*(r+off)[:, None]
            v[:, 1] = y+.0055*smooth(-v[:, 2], .115, .180)+.0020*smooth(v[:, 2], .035, .08)
            rows.append(v*[s, 1, 1]+[s*.099, SOLE, 0])
            hue.append(rubber*tone)
        sole.grid(np.array(rows), np.array(hue), loop=True, flip=s < 0)
        v = rows[0]
        sole.add(np.vstack([v, v.mean(0)]), np.tile([0, -1., 0], (len(v)+1, 1)), rubber*.7, [(i, (i+1) % len(v), len(v)) if s < 0 else ((i+1) % len(v), i, len(v)) for i in range(len(v))])
    sole.sew('Soles'+sex, 'Rubber', bind, lower=False)
    sock = Sheet(g)
    for s in (-1, 1):
        rows = []
        for y, a in ((.070, .0375), (.100, .0385), (.140, .0400), (.176, .0415), (.182, .0425), (.186, .0415), (.184, .0385)):
            t = np.linspace(0, 2*pi, 20, endpoint=False)
            rows.append(np.stack([s*.099+a*k*np.cos(t), np.full(20, y), .004+a*k*1.12*np.sin(t)], 1))
        sock.grid(np.array(rows), np.array([white*.98]*7), loop=True, flip=True)
    sock.sew('Cuff'+sex, 'Pique', lambda p, _: [{('R' if x > 0 else 'L')+'Shin': 1.} for x, y, z in p], lower=False)
