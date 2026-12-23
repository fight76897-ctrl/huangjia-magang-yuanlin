"""Relaxed clothing cut from distance fields.

Game axes in metres: y up, -z forward, arms hanging in the bind pose. Tops are
shaped with the arms lifted 40 degrees, then lowered with the same soft weights
that move them later, so the armpit opens instead of tearing."""
import numpy as np
from scipy.ndimage import map_coordinates, spline_filter
from skimage.measure import marching_cubes

SHOULDER = np.array([.18746, 1.392])
ELBOW, WRIST = 1.09, .814
LIFT = np.radians(40)


def smooth(x, a, b):
    t = np.clip((np.asarray(x, float)-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def union(a, b, k):
    h = np.clip(.5+.5*(b-a)/k, 0, 1)
    return b*(1-h)+a*h-k*h*(1-h)


_grain = {}


def noise(p, scale, seed):
    """Smooth lattice noise in -1..1. scale: cells per metre on each axis."""
    if seed not in _grain:
        raw = np.random.default_rng(seed).uniform(-1, 1, (24, 24, 24)).astype(np.float32)
        _grain[seed] = spline_filter(raw, order=3, mode='grid-wrap', output=np.float32)
    q = np.stack([p[..., k]*scale[k]+9.3 for k in range(3)]).astype(np.float32)
    return map_coordinates(_grain[seed], q.reshape(3, -1), order=3, mode='grid-wrap', prefilter=False).reshape(p.shape[:-1])


def cone(p, a, b, ra, rb, squash=1.):
    """Capsule with a changing radius; squash > 1 widens it from front to back."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b-a
    t = np.clip(((p-a)@d)/(d@d), 0, 1)
    q = p-a-t[..., None]*d
    r = np.sqrt(q[..., 0]**2+q[..., 1]**2+(q[..., 2]/squash)**2)
    return r-(ra+(rb-ra)*t), t


def column(p, rows, power=2.3):
    """Stacked rounded rectangles: y, half width, front depth, back depth, centre z."""
    rows = np.array(rows, float)
    y = p[..., 1]
    w, f, b, c = (np.interp(y, rows[:, 0], rows[:, k]) for k in (1, 2, 3, 4))
    z = p[..., 2]-c
    d = np.where(z < 0, f, b)
    q = (np.abs(p[..., 0]/w)**power+np.abs(z/d)**power)**(1/power)
    return (q-1)*np.minimum(w, d)


# One row per measured height. Women: narrower ribcage, waist and shoulder.
TORSO = {
    'M': [(.55, .196, .150, .150, 0), (.86, .183, .121, .126, .002), (.98, .176, .116, .118, .002), (1.08, .170, .114, .112, .002),
          (1.18, .174, .119, .112, .001), (1.27, .177, .123, .116, .000), (1.34, .166, .113, .112, .002), (1.40, .128, .080, .090, .004), (1.425, .080, .052, .062, .006), (1.45, .030, .022, .026, .008), (1.48, .006, .006, .006, .010)],
    'F': [(.55, .190, .148, .150, 0), (.86, .175, .117, .125, .003), (.98, .163, .109, .114, .003), (1.08, .151, .104, .102, .002),
          (1.18, .154, .112, .100, .001), (1.26, .158, .123, .103, .000), (1.33, .150, .110, .101, .002), (1.40, .116, .074, .084, .004), (1.425, .074, .048, .058, .006), (1.45, .028, .020, .024, .008), (1.48, .006, .006, .006, .010)]}

FABRIC = dict(ease=0., low=.900, sleeve=.205, arm=(.0455, .0575, .0650), flare=0., folds=1., seed=1, soft=1.)
CUT = {     # sleeve radius at the shoulder, mid upper arm, elbow (or short hem) and wrist
    'tee': dict(),
    'polo': dict(ease=-.002, sleeve=.185, arm=(.0465, .0575, .0610), folds=.8, seed=2),
    'loose': dict(ease=.010, low=.885, sleeve=.235, arm=(.0500, .0670, .0750), folds=1.15, seed=3),
    'shirt': dict(ease=.006, low=.862, sleeve=.560, arm=(.0470, .0565, .0520, .0400), folds=1.05, seed=4),
    'hoodie': dict(ease=.016, low=.872, sleeve=.566, arm=(.0510, .0640, .0600, .0450), folds=1.2, seed=5, soft=1.4),
    'sport': dict(ease=.002, low=.890, sleeve=.180, arm=(.0465, .0580, .0620), folds=.8, seed=6),
    'knit': dict(ease=.008, low=.888, sleeve=.560, arm=(.0480, .0580, .0540, .0420), folds=.8, seed=7, soft=1.2),
    'jacket': dict(ease=.017, low=.872, sleeve=.562, arm=(.0510, .0630, .0590, .0460), folds=1.1, seed=8, soft=1.2),
    'denim': dict(ease=.017, low=.880, sleeve=.560, arm=(.0510, .0620, .0580, .0460), folds=.8, seed=9),
    'coat': dict(ease=.020, low=.560, sleeve=.560, arm=(.0520, .0640, .0610, .0510), flare=.030, folds=1.0, seed=10),
    'gown': dict(ease=.024, low=.430, sleeve=.545, arm=(.0540, .0740, .0840, .0980), flare=.055, folds=1.25, seed=11)}


class Top:
    def __init__(self, sex, cut):
        self.sex, self.c = sex, {**FABRIC, **CUT[cut]}
        self.name = cut
        grow = self.c['ease']
        self.rows = [(y, w+grow*1.05+self.c['flare']*smooth(1.0-y, 0, .4), f+grow+self.c['flare']*.8*smooth(1.0-y, 0, .4),
                      b+grow+self.c['flare']*.8*smooth(1.0-y, 0, .4), c) for y, w, f, b, c in TORSO[sex]]
        self.k = .93 if sex == 'F' else 1.

    # --- field with lifted arms
    def parts(self, p):
        c, k, grow = self.c, self.k, self.c['ease']
        q = p.copy()
        q[..., 0] = np.abs(q[..., 0])
        body = column(p, self.rows)
        yoke, _ = cone(q, (.040*k, 1.398, .010), (.160*k+.004, 1.3755, .004), .058+grow*.7, .0460*k**.5+grow*.8, 1.16)
        # Trapezius: the slope that carries the collar.
        riser, _ = cone(p, (0, 1.390, .012), (0, 1.505, .010), .082*k+grow*.6, .036*k+grow*.5, 1.04)
        body = union(union(body, yoke, .035), riser, .045)
        d = np.array([np.sin(LIFT), -np.cos(LIFT), 0])
        out = np.array([np.cos(LIFT), np.sin(LIFT), 0])
        s = np.array([SHOULDER[0], SHOULDER[1], .002])
        r = [v*(.94 if k < 1 else 1) for v in c['arm']]
        long = len(r) > 3
        at = [s-out*.0295+d*.007, s-out*.010+d*(.150 if long else .11), s+d*(.302 if long else .25)]
        arm, _ = cone(q, at[0], at[1], r[0], r[1], 1.14)
        arm = union(arm, cone(q, at[1], at[2], r[1], r[2], 1.10)[0], .015)
        if long:
            arm = union(arm, cone(q, at[2], s+d*.61, r[2], r[3], 1.08)[0], .015)
        return body, arm, q

    def folds(self, p, body, arm):
        c = self.c
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        sleeve = smooth(body-arm, -.004, .03)
        s = c['seed']
        long = noise(p, (15, 5.2, 15), s)*.0036+noise(p, (27, 9, 27), s+40)*.0014
        # Cloth hangs from the chest: flutes grow toward the hem.
        hang = .35+.9*smooth(1.30-y, 0, .38)
        # Drag lines run from the armpit across chest and back.
        ax, ay = np.abs(x)-.150*self.k, y-1.275
        r, a = np.hypot(ax, ay), np.arctan2(ay, -ax)
        drag = np.sin(a*5.4+4*noise(p, (9, 9, 9), s+7))*np.exp(-(r/.095)**2)*.0024*smooth(r, .012, .055)*smooth(np.abs(z), .02, .07)
        # Creases stack at the elbow and above the cuff.
        d = np.array([np.sin(LIFT), -np.cos(LIFT)])
        t = (np.abs(x)-SHOULDER[0])*d[0]+(y-SHOULDER[1])*d[1]
        ring = noise(np.stack([t*1.0, z, np.abs(x)*.6-y*.6], -1), (46, 9, 9), s+13)
        stack = ring*(.0030*np.exp(-((t-.31)/.075)**2)+.0034*np.exp(-((t-.50)/.055)**2))*(c['sleeve'] > .3)
        waist = noise(p, (6.5, 21, 6.5), s+19)*.0026*np.exp(-((y-.985)/.075)**2)
        out = (long*hang+waist+drag)*(1-sleeve)+(noise(p, (17, 13, 17), s+3)*.0026+stack)*sleeve
        quiet = smooth(1.445-y, 0, .06)
        return out*quiet*c['folds']

    def field(self, p):
        body, arm, _ = self.parts(p)
        return union(body, arm, .030*self.c['soft'])-self.folds(p, body, arm)

    def gradient(self, p, h=.0016):
        g = np.stack([self.field(p+e)-self.field(p-e) for e in np.eye(3)*h], -1)
        return g/np.maximum(np.linalg.norm(g, axis=-1), 1e-9)[..., None]

    # --- lifted shape to bind pose
    def share(self, p):
        """How far a point belongs to the sleeve."""
        body, arm, _ = self.parts(p)
        inner = smooth(np.abs(p[..., 0]), .085*self.k, .150*self.k)
        return smooth(body-arm, -.030, .034)*inner

    def lower(self, p, n=None):
        w = self.share(p)
        side = np.sign(p[..., 0])
        a = -LIFT*w
        c, s = np.cos(a), np.sin(a)
        def turn(x, y):
            x = x*side
            return (c*x-s*y)*side, s*x+c*y
        out = p.copy()
        x, y = turn(p[..., 0]-side*SHOULDER[0], p[..., 1]-SHOULDER[1])
        out[..., 0], out[..., 1] = x+side*SHOULDER[0], y+SHOULDER[1]
        if n is None:
            return out, w
        m = n.copy()
        m[..., 0], m[..., 1] = turn(n[..., 0], n[..., 1])
        return out, w, m

    def surface(self, step=.0065):
        c = self.c
        low, high = np.array([-.60, c['low']-.03, -.24]), np.array([.60, 1.50, .24])
        if c['sleeve'] < .3:
            low[0], high[0] = -.38, .38
        axes = [np.arange(a, b, step) for a, b in zip(low, high)]
        grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1).astype(np.float32)
        body, arm, _ = self.parts(grid)
        v = union(body, arm, .030*c['soft'])
        near = np.abs(v) < .024         # folds only matter at the surface
        v[near] -= self.folds(grid[near], body[near], arm[near])
        p, f, _, _ = marching_cubes(v, 0, spacing=(step,)*3)
        return p+low, f

    def sleeve_axis(self):
        d = np.array([np.sin(LIFT), -np.cos(LIFT), 0])
        return np.array([SHOULDER[0], SHOULDER[1], .002]), d

    def ring(self, centre, u, v, n, lift=0., reach=.6, start=0.):
        """Trace the surface around a point in the plane spanned by u and v."""
        a = np.linspace(0, 2*np.pi, n, endpoint=False)
        d = np.outer(np.cos(a), u)+np.outer(np.sin(a), v)
        lo, hi = np.full(n, start), np.full(n, reach)
        s = np.linspace(start, reach, 140)
        q = centre+d[:, None]*s[None, :, None]
        inside = self.field(q) < 0
        # first exit from the garment along the ray
        leave = ~inside & np.maximum.accumulate(inside, 1)
        first = np.where(leave.any(1), np.argmax(leave, 1), len(s)-1)
        lo, hi = s[np.maximum(first-1, 0)], s[first]
        for _ in range(16):
            m = (lo+hi)/2
            q = self.field(centre+d*m[:, None]) < 0
            lo, hi = np.where(q, m, lo), np.where(q, hi, m)
        return centre+d*(lo+lift)[:, None], d


def top_weights(top, p, w):
    """p: bind pose. w: sleeve share."""
    x, y = np.abs(p[:, 0]), p[:, 1]
    out = []
    low = top.c['low']
    for (px, py, pz), a in zip(p, w):
        k = 'R' if px > 0 else 'L'
        ax = abs(px)
        # trunk
        if py < .93:
            swing = float(smooth(.93-py, 0, .20))*(.80 if low < .7 else .55)
            side = float(smooth(ax, .0, .075))
            b = {'Pelvis': 1-swing, k+'Thigh': swing*(.5+.5*side), ('L' if k == 'R' else 'R')+'Thigh': swing*(.5-.5*side)}
        elif py < 1.10:
            t = float(smooth(py, .93, 1.10))
            b = {'Pelvis': 1-t, 'Spine': t}
        else:
            t = float(smooth(py, 1.10, 1.27))
            b = {'Spine': 1-t, 'Chest': t}
        if py > 1.24:
            t = float(smooth(ax, .070, .165)*smooth(py, 1.24, 1.39))*.85
            b = {n: v*(1-t) for n, v in b.items()}
            b[k+'Clavicle'] = t
        if a > 0:
            t = float(smooth(py, 1.035, 1.145))
            b = {n: v*(1-a) for n, v in b.items()}
            b[k+'Arm'] = a*t
            b[k+'Forearm'] = a*(1-t)
        b = sorted(((v, n) for n, v in b.items() if v > .003), reverse=True)[:4]
        s = sum(v for v, _ in b)
        out.append({n: v/s for v, n in b})
    return out


# ---------------------------------------------------------------- trousers
LEG = {     # y, radius, centre z ; hip rows as in column()
    'jeans': dict(leg=[(.02, .0680, .004), (.10, .0675, .003), (.30, .0660, .008), (.48, .0690, -.002), (.62, .0775, .000), (.74, .0880, .003), (.84, .0950, .006)], folds=.9, seed=21),
    'casual': dict(leg=[(.02, .0770, .004), (.10, .0765, .003), (.30, .0750, .007), (.48, .0770, .000), (.62, .0830, .001), (.74, .0905, .003), (.84, .0955, .006)], folds=.85, seed=22),
    'sport': dict(leg=[(.02, .0520, .006), (.12, .0550, .006), (.18, .0660, .006), (.30, .0690, .007), (.48, .0720, -.001), (.62, .0800, .000), (.74, .0890, .003), (.84, .0950, .006)], folds=1.1, seed=23),
    'shorts': dict(leg=[(.40, .0960, .002), (.56, .0945, .002), (.66, .0930, .002), (.76, .0930, .004), (.84, .0950, .006)], folds=.8, seed=24)}
HIP = {'M': [(.66, .06, .035, .040, .004), (.72, .120, .070, .078, .004), (.78, .158, .096, .112, .004), (.84, .169, .106, .124, .004), (.89, .163, .106, .117, .003), (.95, .150, .101, .104, .002), (1.0, .147, .100, .101, .002)],
       'F': [(.66, .06, .035, .040, .004), (.72, .120, .070, .080, .004), (.78, .158, .094, .115, .004), (.84, .168, .103, .126, .004), (.89, .158, .102, .115, .003), (.95, .138, .096, .098, .002), (1.0, .132, .094, .095, .002)]}


class Trousers:
    def __init__(self, sex, cut):
        self.sex, self.c = sex, LEG[cut]
        self.leg = np.array(self.c['leg'])
        self.k = .955 if sex == 'F' else 1.

    def smooth_field(self, p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        hip = np.maximum(column(p, HIP[self.sex], 2.4), .665-y)
        out = None
        for s in (-1, 1):
            r = np.interp(y, self.leg[:, 0], self.leg[:, 1])*self.k*np.sqrt(np.clip(1-smooth(y, .78, .90), .02, 1))
            c = np.interp(y, self.leg[:, 0], self.leg[:, 2])
            cx = s*(.099-.010*smooth(y, .60, .84))
            d = np.hypot(x-cx, (z-c)/1.08)-r
            # A flat inseam keeps the two legs apart right up to the crotch.
            d = -union(-d, s*x-.0055, .012)
            out = d if out is None else np.minimum(out, d)
        return union(out, hip, .030)

    def folds(self, p):
        y = p[..., 1]
        seed, k = self.c['seed'], self.c['folds']
        a = noise(p, (8, 30, 8), seed)
        knee, ankle, crotch = np.exp(-((y-.475)/.06)**2), np.exp(-((y-.115)/.07)**2), np.exp(-((y-.79)/.05)**2)
        fold = a*(.0030*knee+.0042*ankle+.0022*crotch)+noise(p, (13, 5, 13), seed+5)*.0028+noise(p, (26, 11, 26), seed+9)*.0010
        return fold*k*(1-.8*smooth(y, .86, .93))

    def field(self, p):
        return self.smooth_field(p)-self.folds(p)

    def gradient(self, p, h=.0016):
        g = np.stack([self.field(p+e)-self.field(p-e) for e in np.eye(3)*h], -1)
        return g/np.maximum(np.linalg.norm(g, axis=-1), 1e-9)[..., None]

    def surface(self, low=.02, step=.0065):
        a, b = np.array([-.24, low-.02, -.19]), np.array([.24, 1.0, .19])
        axes = [np.arange(u, v, step) for u, v in zip(a, b)]
        grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1).astype(np.float32)
        v = self.smooth_field(grid)
        near = np.abs(v) < .024
        v[near] -= self.folds(grid[near])
        p, f, _, _ = marching_cubes(v, 0, spacing=(step,)*3)
        return p+a, f

    ring = Top.ring


def leg_weights(p, crotch=.80):
    out = []
    for x, y, z in p:
        k, o = ('R', 'L') if x > 0 else ('L', 'R')
        if y < .70:
            t = float(smooth(y, .415, .555))
            b = {k+'Shin': 1-t, k+'Thigh': t}
        else:
            t = float(smooth(y, .770, .925))
            share = float(.5+.5*smooth(abs(x), 0, .045+.05*smooth(y, .80, .90)))
            b = {'Pelvis': t, k+'Thigh': (1-t)*share, o+'Thigh': (1-t)*(1-share)}
        b = {n: v for n, v in b.items() if v > .003}
        s = sum(b.values())
        out.append({n: v/s for n, v in b.items()})
    return out


# ------------------------------------------------------------------- shoes
def ellipsoid(p, c, r):
    q = (p-np.asarray(c, float))/np.asarray(r, float)
    n = np.linalg.norm(q, axis=-1)
    return (n-1)*min(r)


class Shoe:
    """Low trainer around the ankle joint, right foot. x: outward, toe at -z."""
    KINDS = {'Sneakers': dict(toe=.033, high=.094, bulk=0.), 'CanvasShoe': dict(toe=.028, high=.099, bulk=-.0022),
             'Court': dict(toe=.031, high=.092, bulk=.0006), 'Runner': dict(toe=.032, high=.096, bulk=.0014)}

    def __init__(self, kind, k=1.):
        self.o, self.k = self.KINDS[kind], k

    def field(self, p):
        t, b, k = self.o['toe'], self.o['bulk'], self.k
        x = p[..., 0]
        q = np.stack([x/k-.0045*smooth(-p[..., 2], .06, .15), p[..., 1], p[..., 2]/(.96+.04*k)], -1)
        box = ellipsoid(q, (-.002, t-.004, -.115), (.0455+b, t+.003, .0625))
        mid, _ = cone(q, (0, .034, -.090), (0, .060, -.022), .0395+b, .0420+b)
        heel = ellipsoid(q, (0, .046, .030), (.0385+b, .062, .0470))
        neck, _ = cone(q, (0, .058, .004), (0, .115, .010), .0415+b, .0400+b, 1.12)
        d = union(union(union(box, mid, .030), heel, .030), neck, .024)
        return d

    gradient = Top.gradient

    def outline(self, n=44):
        """Plan view of the sole."""
        a = np.linspace(0, 2*np.pi, n, endpoint=False)
        d = np.stack([np.sin(a), np.zeros(n), -np.cos(a)], 1)
        c = np.array([0, .024, -.050])
        lo, hi = np.zeros(n), np.full(n, .2)
        for _ in range(20):
            m = (lo+hi)/2
            inside = self.field(c+d*m[:, None]) < 0
            lo, hi = np.where(inside, m, lo), np.where(inside, hi, m)
        r = lo
        for _ in range(3):
            r = (np.roll(r, 1)+2*r+np.roll(r, -1))/4
        return c, d, r

    def surface(self, step=.0042):
        a, b = np.array([-.075, .010, -.205]), np.array([.075, .125, .10])
        axes = [np.arange(u, v, step) for u, v in zip(a, b)]
        grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1).astype(np.float32)
        p, f, _, _ = marching_cubes(self.field(grid), 0, spacing=(step,)*3)
        return p+a, f
