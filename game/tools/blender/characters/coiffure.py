"""Hair as broad, overlapping locks laid over the skull.

Directions are degrees around the centre of the cranium: azimuth 0 faces the
camera, elevation 90 is the crown, and values past 90 run down the back. Lift is
millimetres above the skin. Hanging sections continue in head space (metres)."""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from visage import smooth, bump, srgb, triangles

CENTRE = np.array([0, .012, -.012])
TONES = [srgb(c) for c in (0x2a2122, 0x312627, 0x382b2a, 0x2d2324, 0x3c2e2c)]
ACROSS = np.array([-1, -.72, -.36, 0, .36, .72, 1, .5, -.5])
RISE = np.array([0, .55, .90, 1, .90, .55, 0, -.42, -.42])


class Comb:
    def __init__(self, head, seed):
        self.head, self.rng = head, np.random.default_rng(seed)
        self.tree = BVHTree.FromPolygons([tuple(v) for v in head.p], [tuple(int(i) for i in t) for t in head.tris])
        self.p, self.n, self.c, self.uv, self.tris, self.move = [], [], [], [], [], []

    @staticmethod
    def direction(az, el):
        a, e = np.radians(az), np.radians(el)
        return np.array(np.broadcast_arrays(np.sin(a)*np.cos(e), np.sin(e), np.cos(a)*np.cos(e)))

    def at(self, az, el, lift=0.):
        d = self.direction(az, el)
        hit = self.tree.ray_cast(Vector(CENTRE), Vector(d))[0]
        r = np.linalg.norm(np.array(hit)-CENTRE) if hit else .1
        return CENTRE+d*(r+lift*.001)

    def path(self, points, n):
        """Points are (az, el, lift) or an (x, y, z) array. Centripetal spline."""
        q = np.array([p if isinstance(p, np.ndarray) else self.at(*p) for p in points], float)
        d = np.concatenate([[0], np.cumsum(np.maximum(np.linalg.norm(np.diff(q, axis=0), axis=1), 1e-5)**.5)])
        q = np.vstack([2*q[0]-q[1], q, 2*q[-1]-q[-2]])
        k = np.concatenate([[-d[1]], d, [2*d[-1]-d[-2]]])
        # even spacing along the curve
        s = np.linspace(0, d[-1], 160)
        out = []
        for u in s:
            i = min(max(np.searchsorted(k, u, 'right')-1, 1), len(k)-3)
            a, b, c, e = q[i-1:i+3]
            t0, t1, t2, t3 = k[i-1:i+3]
            A1 = a+(b-a)*(u-t0)/(t1-t0); A2 = b+(c-b)*(u-t1)/(t2-t1); A3 = c+(e-c)*(u-t2)/(t3-t2)
            B1 = A1+(A2-A1)*(u-t0)/(t2-t0); B2 = A2+(A3-A2)*(u-t1)/(t3-t1)
            out.append(B1+(B2-B1)*(u-t1)/(t2-t1))
        out = np.array(out)
        length = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))])
        t = np.linspace(0, length[-1], n)
        return np.stack([np.interp(t, length, out[:, j]) for j in range(3)], 1), length[-1]

    def lock(self, points, width, thick=.30, tip=.42, shade=0., root=.6, n=None, wave=0., turns=1.5, phase=0., swing=None, blunt=0., keep=True):
        """width in millimetres. wave bends the lock, swing: weight on the hair bone from 0 to 1 along it."""
        c, length = self.path(points, 40)
        n = n or int(np.clip(length/.0105, 8, 26))
        c, length = self.path(points, n)
        t = np.linspace(0, 1, n)
        # outward direction, from the crown to a vertical axis for the hanging part
        axis = np.stack([np.zeros(n), np.minimum(c[:, 1], CENTRE[1]+.03*smooth(c[:, 1], 0, .1)), np.full(n, CENTRE[2])], 1)
        out = c-axis
        out /= np.linalg.norm(out, axis=1)[:, None]
        tangent = np.gradient(c, axis=0)
        tangent /= np.linalg.norm(tangent, axis=1)[:, None]
        side = np.cross(out, tangent)
        side /= np.maximum(np.linalg.norm(side, axis=1), 1e-6)[:, None]
        if wave:
            ramp = smooth(t, .12, .55)
            c = c+side*(wave*.001*ramp*np.sin(2*np.pi*turns*t+phase))[:, None]+out*(wave*.0007*ramp*np.cos(2*np.pi*turns*t+phase))[:, None]
            tangent = np.gradient(c, axis=0)
            tangent /= np.linalg.norm(tangent, axis=1)[:, None]
            side = np.cross(out, tangent)
            side /= np.maximum(np.linalg.norm(side, axis=1), 1e-6)[:, None]
        up = np.cross(tangent, side)
        w = width*.0005*(root+(1-root)*smooth(t, 0, .28))*(1-(1-blunt)*.985*smooth(t, 1-tip, 1.02)**1.15)
        h = w*2*thick*(.72+.28*smooth(t, 0, .2))*(1-.92*min(1, blunt*1.4)*smooth(t, .74, 1))   # cut ends lie flat
        base = self.rng.choice(len(TONES))
        tone = TONES[base]*(1+shade)
        at = len(self.p)
        m = len(ACROSS)
        for j in range(n):
            for u, r in zip(ACROSS, RISE):
                p = c[j]+side[j]*u*w[j]+up[j]*(r*h[j]-.10*w[j]*u*u)
                k = up[j]*(.55+.45*max(r, 0))+side[j]*u*.75 if r >= 0 else -up[j]
                k = k/np.linalg.norm(k)
                if r >= 0:      # locks share the broad light of the whole head
                    k = .50*k+.50*out[j]
                    k /= np.linalg.norm(k)
                self.p.append(p)
                self.n.append(k)
                light = 1+.16*(t[j]-.35)-.24*abs(u)**3-(.30 if r < 0 else 0)-.20*(1-smooth(t[j], 0, .10))
                self.c.append(tone*light)
                self.uv.append(((u+1)/2 if r >= 0 else (u+1)/2, t[j]))
                self.move.append(float(np.interp(t[j], *swing)) if swing else 0.)
            if j:
                for i in range(m):
                    a, b = at+(j-1)*m+i, at+(j-1)*m+(i+1) % m
                    self.tris += [(a, b, b+m), (a, b+m, a+m)]
        return c

    def both(self, points, *a, **k):
        for s in (-1, 1):
            q = [p*np.array([s, 1, 1]) if isinstance(p, np.ndarray) else (s*p[0], *p[1:]) for p in points]
            self.lock(q, *a, **k)

    def cap(self, edge, lift=2.2, tone=0):
        """Skin-tight base. edge(azimuth in degrees) gives the lowest elevation."""
        self.edge = edge
        rows, cols, at = 9, 180, len(self.p)
        # A ragged edge reads as roots instead of a painted rim. Where the line
        # drops steeply in front of the ear it wanders sideways, not in steps.
        fray, stray = np.random.default_rng(11).uniform(-1, 1, (2, cols))*np.array([[1.5], [1.3]])
        for j in range(rows+1):
            for i in range(cols):
                az = i*360/cols
                low = edge((az if az <= 180 else az-360)+stray[i])+fray[i]+.9*np.sin(i*2.05)
                t = (j/rows)**.7        # closer together towards the rim
                el = 90-(90-low)*t
                q = self.at(az, el, lift*(1-.75*smooth(t, .88, 1)))
                d = self.direction(az, el)
                self.p.append(q)
                self.n.append(d)
                self.c.append(TONES[tone]*(.74+.10*np.sin(i*1.2)))
                self.uv.append((i/cols*3 % 1, t))
                self.move.append(0.)
                if j:
                    a, b = at+(j-1)*cols+i, at+(j-1)*cols+(i+1) % cols
                    self.tris += [(a, b, b+cols), (a, b+cols, a+cols)]


def hairline(front=36, temple=27, burn=-22, nape=-52, fade=0):
    """Elevation of the natural hairline by azimuth. Seen from the centre of
    the head the ear spans 66 to 86 degrees and rises to -8: a sideburn stops in
    front of it, the line clears its top and drops close behind it to the nape.
    fade lifts the sides of a clipped cut."""
    a = [0, 24, 44, 51, 56, 60, 63, 67, 86, 89.5, 93, 101, 120, 145, 180]
    e = [front, front-1, temple+3, temple-6, 5, burn, burn+3, -4+fade, -4+fade, -19+fade, -35+fade, -44+fade*.7, nape+4, nape+1, nape]
    return lambda az: float(np.interp(abs(az), a, e))


def lerp(a, b, t):
    return a+(b-a)*t


# ------------------------------------------------------------------- shorts
def sides(c, top=34, width=22, lift=8, low=-10, back=-44, wave=0., n=6, burn=-22):
    """Layered sides and nape that every short cut shares."""
    r = c.rng
    for k in range(n):
        t = k/(n-1)
        az = lerp(88, 170, t)
        end = lerp(low+6, back, t**.5)
        c.both([(az-12, top+26*t+8, lift*1.2), (az-4, top*.5+14*t, lift*1.3), (az+1, lerp(top*.4, end, .62), lift), (az+4, end, 3)],
               width+3, tip=.45, shade=-.05, wave=wave, phase=r.uniform(0, 6))
    for k in range(5):     # nape
        az = 118+k*15
        c.both([(az-3, 14, lift*.95), (az, -14, lift*.8), (az+2, back-5-3*(k % 2), 2.6)], width, tip=.5, shade=-.10)
    c.lock([(180, 10, lift), (180, -18, lift*.8), (180, back-6, 2.6)], width+4, tip=.5, shade=-.08)
    for k in range(23):    # the ends thin out into the neck
        az = lerp(114, 246, k/22)+r.uniform(-1.6, 1.6)
        c.lock([(az, -16, lift*.62), (az+r.uniform(-1, 1), back+12, 3.8), (az+r.uniform(-3, 3), back-9+r.uniform(-4, 3)+7*smooth(abs(az-180), 48, 66), 1.4)],
               r.uniform(9, 13), tip=.62, thick=.22, shade=-.13+r.uniform(-.04, .03), n=7)
    # sideburn in front of the ear, and a lock that rests on top of it
    for az, w, end in ((50, 13, burn+15), (55, 15, burn+4), (59, 12, burn-1)):
        c.both([(az-9, 36, 7), (az-4, 17, 7), (az, -2, 4.2), (az+2, end, 1.2)], w, tip=.6, shade=r.uniform(-.08, 0))
    c.both([(58, 38, 8), (66, 24, 8), (72, 10, 6), (76, -4, 3.4)], 20, tip=.5, shade=-.02)
    c.both([(72, 38, 8), (80, 24, 8), (87, 9, 6), (91, -8, 3.4)], 20, tip=.5, shade=-.05)


def m01(c):
    """Fluffy centre part that falls to the cheekbones."""
    r = c.rng
    c.cap(hairline(front=34))
    sides(c, top=36, lift=7)
    crown(c, n=6, lift=11, end=4, width=30)
    for layer in (0, 1):
        for s in (-1, 1):
            for j in range(7):
                k = (j+.5*layer)/6.5
                phi = lerp(40, 98, k)
                az, el = lerp(64, 128, k**.92), lerp(-17, -12, k)+r.uniform(-4, 4)
                hi = lerp(20, 13, k)*(1 if layer == 0 else 1.14)
                c.lock([(s*3, phi, 6), (s*lerp(20, 58, k), lerp(51, 70, k), hi), (s*lerp(43, 98, k), lerp(35, 38, k), hi*.95),
                        (s*lerp(57, 122, k), lerp(12, 10, k), lerp(13, 9, k)), (s*az, el, 5+2*layer)],
                       lerp(25, 31, k), tip=.42, shade=.03*layer+r.uniform(-.05, .05), wave=2.4, turns=1.1, phase=r.uniform(0, 6))
    # Curtain fringe opens over the brow and turns out at the tips.
    for s in (-1, 1):
        for a0, a1, e1, w, up in ((11, 23, 12, 13, 24), (15, 31, 7, 18, 24), (19, 39, 3, 21, 22), (24, 48, -3, 23, 20), (29, 56, -11, 22, 17), (7, 15, 17, 8, 24), (17, 27, 5, 9, 25), (24, 42, -1, 11, 23)):
            c.lock([(s*2.5, 40, 6), (s*a0*.62, 52, up), (s*a0*1.35, 38, up*.86), (s*lerp(a0, a1, .75), 21, 14), (s*(a1+5), e1+r.uniform(-2, 2), 9)],
                   w, tip=.50, shade=r.uniform(-.04, .07), wave=2., turns=1., phase=s+a0*.1)


def fringe(c, tips, width=17, sweep=8, lift=13, start=84, wave=0., part=0, shade=0.):
    """Locks that come forward from the crown. tips: (azimuth, elevation)."""
    r = c.rng
    for i, (a, e) in enumerate(tips):
        c.lock([(part+a*.25, start+r.uniform(-5, 5), 8), (part*.5+a*.58-sweep*.2, 62, lift+5), (a*.86-sweep*.1, 41, lift+4), (a*.98+sweep*.45, 24, lift*.86), (a+sweep, e, 8)],
               width*r.uniform(.8, 1.15), tip=.48, shade=shade+r.uniform(-.05, .08), wave=wave, turns=1.4, phase=r.uniform(0, 6))


def crown(c, n=9, lift=13, wave=0., end=16, width=28, start=92):
    """Upper back and sides fall from the whorl."""
    r = c.rng
    for layer in (0, 1):
        for i in range(n*2):
            az = 52+(i+.5*layer)*(256/(2*n-.5))
            back = abs(az-180) < 75
            e = end-(20 if back else 4)+r.uniform(-4, 4)+8*layer
            c.lock([(az*.4+108, start, 7), (az, 68, lift+3*layer), (az+4, 43, lift+2+2*layer), (az+6, lerp(43, e, .55), lift*.85), (az+7, e, 6)],
                   width, tip=.46, shade=r.uniform(-.06, .05), wave=wave, turns=1.4, phase=r.uniform(0, 6))


def m02(c):
    """Clean textured crop with a light, broken fringe."""
    c.cap(hairline())
    sides(c, top=34, lift=7, width=20)
    crown(c, lift=12)
    fringe(c, [(-62, 0), (-50, 6), (-39, 9), (-28, 7), (-17, 11), (-7, 8), (4, 12), (15, 9), (26, 11), (37, 7), (48, 3), (58, -4)], sweep=7, width=20)
    fringe(c, [(-44, 14), (-31, 12), (-19, 16), (-4, 14), (9, 17), (22, 14), (35, 13)], width=11, lift=16, sweep=9, shade=.04)


def m03(c):
    """Three to seven part, swept low over the brow."""
    r, p = c.rng, 25
    c.cap(hairline(front=34))
    sides(c, top=36, lift=7, width=21)
    crown(c, lift=11, end=10)
    for layer in (0, 1):
        for j in range(7):
            k = (j+.5*layer)/6.5
            phi = lerp(39, 92, k)
            c.lock([(p*(1-k*.6), phi, 6), (lerp(4, -22, k), lerp(51, 74, k), lerp(23, 16, k)+2*layer), (lerp(-22, -70, k), lerp(40, 46, k), lerp(20, 15, k)+2*layer),
                    (lerp(-44, -98, k), lerp(20, 20, k), 13), (lerp(-61, -114, k), lerp(-8, -4, k)+r.uniform(-4, 4), 6+2*layer)],
                   28, tip=.44, shade=r.uniform(-.05, .05)+.02*layer, wave=2, turns=1., phase=j)
        for j in range(6):
            k = (j+.5*layer)/5.5
            c.lock([(p+2, lerp(39, 92, k), 5), (lerp(38, 62, k), lerp(46, 66, k), 12), (lerp(53, 92, k), lerp(29, 36, k), 11), (lerp(65, 106, k), lerp(2, 2, k)+r.uniform(-4, 4), 6)],
                   25, tip=.44, shade=r.uniform(-.05, .04))
    for a, e, w in ((-8, 17, 13), (-18, 11, 17), (-28, 7, 19), (-39, 2, 21), (-23, 13, 9), (-34, 5, 9)):
        c.lock([(p, 40, 6), (lerp(p, a, .45), 50, 23), (a*.75+2, 38, 20), (a*.98, 21, 13), (a-7, e, 8)], w, tip=.52, shade=r.uniform(-.03, .06), wave=2, turns=1, phase=a)


def m04(c):
    """Airy perm, full on top, fringe resting on the brows."""
    c.cap(hairline())
    sides(c, top=36, lift=10, width=21, wave=4)
    crown(c, lift=18, wave=6.5, end=10, width=25, n=10)
    fringe(c, [(-60, 3), (-50, 5), (-38, 7), (-27, 6), (-15, 9), (-3, 7), (9, 9), (21, 6), (33, 8), (45, 5), (57, 2)], lift=18, wave=6, sweep=4, width=16)
    fringe(c, [(-44, 15), (-21, 14), (2, 17), (25, 15), (48, 13)], lift=23, wave=7, sweep=-5, width=15, shade=.06)


def m05(c):
    """Sports crop: faded sides, short brushed top."""
    r = c.rng
    c.cap(hairline(front=37, temple=30, burn=-16, fade=5), lift=3.2)
    for el, count, up, w in ((46, 27, 5.6, 12), (57, 26, 8.4, 14), (69, 20, 9.0, 16), (81, 11, 9.0, 18)):
        for i in range(count):
            az = lerp(-78, 76, i/(count-1)) if el < 60 else i*360/count
            az, tip = az+r.uniform(-2, 2), el-7+r.uniform(-4, 3)
            c.lock([(az, el+13, 3), (az+r.uniform(-2, 2), el+4, up), (az+r.uniform(-5, 5), tip, up*.62)], w, thick=.32, tip=.62, shade=r.uniform(-.06, .08), n=7)
    for i in range(16):
        az = 80+i*200/15
        c.lock([(az, 84, 4), (az, 66, 8.4), (az, 46, 7.4), (az+2, 24, 4.4)], 24, thick=.2, tip=.5, shade=r.uniform(-.08, -.02), n=9)
        c.lock([(az+6, 34, 4), (az+6, 14, 4.6), (az+7, (-12 if 100 < az < 260 else 4)+r.uniform(-4, 4), 2.6)], 20, thick=.16, tip=.55, shade=-.11, n=7)


def m06(c):
    """Lifted off the forehead and brushed back."""
    r = c.rng
    c.cap(hairline())
    sides(c, top=34, lift=6, width=20)
    crown(c, lift=10, end=14)
    for layer in (0, 1):
        for i in range(19):
            az = lerp(-60, 60, i/18)+3*layer
            c.lock([(az, 37.5+7*layer-.0052*az*az+r.uniform(-1, 1), .8), (az*.985, 43+7*layer-.0030*az*az, 8-.03*abs(az)), (az*.97, 50+7*layer, 19-.07*abs(az)), (az*.95+3, 66, 26-.10*abs(az)), (az*.8+8, 88, 19), (az*.4+14, 108, 10)],
                   19, tip=.36, shade=r.uniform(-.06, .07)+.02*layer, root=.10, wave=1.5, turns=1, phase=i)
    for a in (-34, 26):
        c.lock([(a*.5, 42, 8), (a*.75, 53, 22), (a*1.1, 41, 21), (a*1.42, 25, 13)], 8, tip=.6, shade=.06, wave=2, turns=1)


# -------------------------------------------------------------------- longs
HANG = ((0, .30, .62, 1), (0, 0, .45, .92))


def curtain(c, length=0., part=0, wave=0.):
    """Open fringe: soft strands at the brow, longer pieces that hug the cheek."""
    for s in (-1, 1):
        def q(x, y, z):
            return np.array([s*x, y, z])
        root = (part+s*2, 41, 5)
        c.lock([root, (part*.5+s*20, 50, 17), (s*42, 34, 15), q(.0665, .010, .057), q(.0735, -.032, .048), q(.0675, -.078-length, .054)], 18, tip=.52, shade=.03, wave=wave+1.2, turns=1.1, phase=s, swing=((0, .6, 1), (0, 0, .25)))
        c.lock([root, (part*.5+s*24, 53, 19), (s*50, 35, 17), q(.0750, .008, .042), q(.0815, -.040, .032), q(.0760, -.102-length, .042)], 21, tip=.48, shade=-.02, wave=wave+1.6, turns=1.1, phase=s+1, swing=((0, .6, 1), (0, 0, .3)))
        for a, e, w in ((12, 17, 7), (18, 12, 10), (25, 7, 12), (33, 2, 14), (41, -4, 14)):
            c.lock([(part+s*1.5, 42, 5), (part*.5+s*a*.64, 50, 16), (s*a*1.05, 34, 14), (s*(a+4), 18, 11), (s*(a+7), e, 8)], w, tip=.55, shade=.05*(a % 2), wave=1.3, turns=1, phase=a)


def airbangs(c, low=8, part=0):
    """See-through fringe: a soft row at the brow and finer strands over it."""
    r = c.rng
    for layer, (n, reach, w) in enumerate(((13, 50, 15), (11, 40, 8), (7, 30, 5))):
        for i in range(n):
            a = lerp(-reach, reach, i/(n-1))+r.uniform(-1.6, 1.6)
            tip = low-11*(abs(a)/46)**2+r.uniform(-4, 4)-2*layer
            bend = 3.5 if a > 0 else -3.5
            c.lock([(part+a*.35, 66, 7), (a*.70, 51, 12+2*layer), (a*.92, 34, 11.5+1.6*layer), (a*1.03, 20, 9+layer), (a*1.08+bend, tip, 6.5+layer)], w*r.uniform(.85, 1.15),
                   thick=.22, tip=.58, shade=r.uniform(-.03, .05)+.02*layer, wave=.9, turns=1, phase=i)


def face_frame(c, length=0., part=0, wave=0.):
    """Long strands in front of the ears that narrow the cheeks."""
    for s in (-1, 1):
        def q(x, y, z):
            return np.array([s*x, y, z])
        c.lock([(part*.5+s*14, 56, 8), (s*46, 40, 14), (s*61, 20, 11), q(.0755, -.010, .040), q(.0775, -.052, .037), q(.0700, -.104-length, .047)],
               21, tip=.52, shade=-.01, wave=wave+1.6, turns=1.1, phase=s, swing=((0, .6, 1), (0, 0, .3)))
        c.lock([(part*.5+s*18, 58, 8), (s*52, 38, 13), (s*69, 16, 10), q(.0775, -.018, .025), q(.0780, -.060, .024), q(.0730, -.094-length, .031)],
               16, tip=.55, shade=-.05, wave=wave+1.4, turns=1., phase=s+2, swing=((0, .6, 1), (0, 0, .3)))


def gathered(c, tie, up=0, volume=11, loose=0.):
    """Everything combed to a tie, with a soft crown."""
    r = c.rng
    tie = np.array(tie, float)
    for s in (-1, 1):
        for k in range(8):
            t = k/7
            az = lerp(28, 112, t)
            start = (s*az, c.edge(az)+1.5, -1.2)
            mid = (s*lerp(52, 142, t), lerp(56, 14, t)+up, volume*(1-.35*t))
            mid2 = (s*lerp(112, 164, t), lerp(62, 22, t)+up*.7, volume*(.95-.35*t))
            c.lock([start, mid, mid2, tie+np.array([s*.012*(1-t), .010*(1-2*t), .004])], 28, tip=.34, shade=r.uniform(-.05, .05), root=.10, blunt=.25, wave=loose, turns=1, phase=k)
        for k in range(4):      # nape
            az = 124+k*16
            c.lock([(s*az, c.edge(az)+1.5, -1.4), (s*(az+6), -10+up*.3, volume*.55), tie+np.array([s*.008, -.012, .003])], 27, tip=.35, shade=-.07, root=.08, blunt=.25)
    for k in range(7):          # crown
        a = lerp(-62, 62, k/6)
        c.lock([(a*.62, 36+.02*abs(a), -1.2), (a*.8, 60, volume+3), (180-a*.9, 74, volume+4), tie+np.array([np.sin(np.radians(a))*.014, .012, .002])], 31, tip=.32, shade=r.uniform(-.03, .06), root=.12, blunt=.25)


def band(c, tie, axis, radius=.0135, tone=0x6d4a4f):
    axis = np.array(axis, float)/np.linalg.norm(axis)
    a = np.cross(axis, [1, 0, 0]); a /= np.linalg.norm(a)
    b = np.cross(axis, a)
    at, n, m = len(c.p), 18, 8
    for i in range(n):
        t = 2*np.pi*i/n
        d = a*np.cos(t)+b*np.sin(t)
        for j in range(m):
            u = 2*np.pi*j/m
            k = d*np.cos(u)+axis*np.sin(u)
            c.p.append(np.array(tie)+d*radius+k*.0044)
            c.n.append(k); c.c.append(srgb(tone)); c.uv.append((.5, .02)); c.move.append(.25)
            p, q = at+i*m+j, at+i*m+(j+1) % m
            r, s = at+((i+1) % n)*m+j, at+((i+1) % n)*m+(j+1) % m
            c.tris += [(p, r, s), (p, s, q)]


def tail(c, spine, radius, count=11, wave=0., width=22, fan=1.):
    """Ponytail wrapped around a guide curve."""
    r = c.rng
    spine = [np.array(p, float) for p in spine]
    for i in range(count):
        a = 2*np.pi*i/count
        q = []
        for k, p in enumerate(spine):
            t = k/(len(spine)-1)
            size = radius*np.interp(t, [0, .25, .7, 1], [.42, 1, .86, .34*fan])
            q.append(p+np.array([np.sin(a)*size, np.cos(a)*size*(.55 if k else .9)*(1-t), np.cos(a)*size*(.55+.45*t)]))
        q[-1] = q[-1]+np.array([0, r.uniform(-.022, .012), 0])
        c.lock(q, width, tip=.42, shade=r.uniform(-.07, .07), root=.55, n=20, wave=wave, turns=1.6, phase=a, swing=((0, .16, .7, 1), (.05, .35, .85, 1)))


def f01(c):
    """High ponytail, light fringe and face-framing strands."""
    c.cap(hairline(front=38, temple=30, burn=-9))
    tie = (0, .086, -.098)
    gathered(c, tie, up=8, volume=8)
    airbangs(c)
    face_frame(c)
    band(c, (0, .092, -.106), (0, .45, -1), radius=.0125)
    tail(c, [(0, .088, -.098), (0, .114, -.130), (0, .088, -.166), (0, .004, -.172), (0, -.090, -.160), (0, -.166, -.156)], .029, count=13, wave=2.4, width=25)


def f02(c):
    """Loose low ponytail and a side fringe."""
    c.cap(hairline(front=38, temple=30, burn=-9))
    tie = (0, -.040, -.100)
    gathered(c, tie, up=-6, volume=11, loose=1.)
    curtain(c, length=.004, part=14)
    band(c, (0, -.044, -.106), (0, -.75, -.65), radius=.0125)
    tail(c, [(0, -.042, -.104), (.004, -.078, -.126), (.012, -.140, -.140), (.020, -.215, -.148), (.022, -.285, -.156)], .027, count=11, wave=2.6)


def f03(c):
    """Bun with a see-through fringe."""
    r = c.rng
    c.cap(hairline(front=38, temple=30, burn=-9))
    top = np.array([0, .150, -.060])
    gathered(c, (0, .119, -.052), up=14, volume=8)
    airbangs(c)
    face_frame(c, length=-.022)
    for i in range(15):         # wound around the knot
        a, tilt = 2*np.pi*i/15, r.uniform(-.5, .5)
        q = []
        for k in range(6):
            t = k/5
            b = a+t*2.3
            e = lerp(-.95, 1.05, t)+tilt*.2
            q.append(top+.0355*np.array([np.sin(b)*np.cos(e), np.sin(e)*.80, np.cos(b)*np.cos(e)]))
        c.lock(q, 21, tip=.35, thick=.36, shade=r.uniform(-.06, .08), n=11)
    for s in (-1, 1):
        c.lock([(s*150, -30, 2), np.array([s*.036, -.062, -.074]), np.array([s*.040, -.098, -.070])], 5, tip=.7, shade=.02)


def drape(c, length, part=0, wave=0., curl=0., front=True, width=29, volume=13, layers=2):
    """Loose hair from the part over the sides and down the back."""
    r = c.rng
    for layer in range(layers):
        for s in (-1, 1):
            for j in range(10):
                k = (j+.5*layer)/9.5
                phi = lerp(42, 114, k)
                az = lerp(60, 174, k)
                out = (volume+3*layer)*lerp(.80, 1, k)
                a = np.radians(az)
                # vertical curtain around the neck, resting on the back
                rx, rz = .0815+.003*layer, lerp(.074, .098, smooth(k, .2, .9))
                x, z = s*np.sin(a)*rx, np.cos(a)*rz-.014
                drop = length*(1-.10*layer)*lerp(.90, 1.0, smooth(k, .1, .6))+r.uniform(-.008, .008)
                points = [(part*(1-k)+s*2.5, phi, 6), (part*.4*(1-k)+s*lerp(24, 66, k), lerp(52, 74, k), out+4), (s*lerp(50, 118, k), lerp(36, 42, k), out+2), (s*lerp(64, 160, k), lerp(13, 12, k), out)]
                back = smooth(k, .25, .6)
                for t in (.35, .68, 1.):
                    y = -.010-drop*t
                    if length > .16:    # over the shoulder blade, or in front of the collarbone
                        lean = -.030*smooth(-y, .10, .24)*back
                        ahead = (.062*smooth(-y, .125, .235)+.012)*(1-back) if front else 0
                    else:
                        lean = ahead = 0
                    pull = 1-curl*smooth(t, .55, 1)*.45
                    points.append(np.array([x*pull*(1-.10*t*(length > .16)), y, z*(pull if length < .16 else 1)+lean+ahead]))
                c.lock(points, width, tip=.30 if length > .16 else .17, blunt=.12 if length > .16 else .56, shade=r.uniform(-.06, .05)-.03*(1-layer), wave=wave, turns=2.2 if wave > 4 else 1.2, phase=r.uniform(0, .9)+(0 if s > 0 else np.pi),
                       n=24 if length > .16 else 18, swing=((0, .34, .7, 1), (0, 0, .40, .78)))


def rear(c, length, wave=0., volume=13, width=30):
    """Crown and centre back, over the seam of the two sides."""
    r = c.rng
    for i in range(9):
        az = lerp(112, 248, i/8)
        a = np.radians(az)
        x, z = np.sin(a)*.080, np.cos(a)*.096-.014
        back = smooth(abs(180-az), 75, 20)
        points = [(az*.3+126, 96, 6), (az, 72, volume+3), (az, 46, volume+4), (az, 14, volume+2)]
        for t in (.35, .68, 1.):
            y = -.010-length*.97*t
            points.append(np.array([x*(1-.08*t), y, z-.030*smooth(-y, .10, .24)*back*(length > .16)-.003]))
        c.lock(points, width, tip=.28 if length > .16 else .17, blunt=.12 if length > .16 else .56, shade=r.uniform(-.05, .05), wave=wave, turns=2.2 if wave > 4 else 1.2, phase=r.uniform(0, 6), n=24, swing=((0, .34, .7, 1), (0, 0, .40, .78)))


def f04(c):
    """Collar-length bob that tucks under, with a light fringe."""
    c.cap(hairline(front=38, temple=30, burn=-12))
    drape(c, .104, wave=1., curl=.55, volume=12, width=30)
    rear(c, .100, volume=12)
    airbangs(c)
    face_frame(c, length=-.004)


def f05(c):
    """Long straight hair."""
    c.cap(hairline(front=38, temple=30, burn=-12))
    drape(c, .285, wave=1.4, volume=12)
    rear(c, .290, wave=1.4, volume=12)
    curtain(c, length=.012)


def f06(c):
    """Shoulder-blade length with soft waves and a side part."""
    c.cap(hairline(front=38, temple=30, burn=-12))
    drape(c, .238, part=16, wave=8.5, volume=15, width=31)
    rear(c, .240, wave=8., volume=15)
    curtain(c, length=.010, part=16, wave=2.5)


STYLES = {'M01': m01, 'M02': m02, 'M03': m03, 'M04': m04, 'M05': m05, 'M06': m06, 'F01': f01, 'F02': f02, 'F03': f03, 'F04': f04, 'F05': f05, 'F06': f06}


def dress(head, code):
    c = Comb(head, 413+ord(code[0])*7+int(code[1:]))
    STYLES[code](c)
    return dict(p=np.array(c.p), n=np.array(c.n), c=np.clip(np.array(c.c), 0, 1), uv=np.array(c.uv), tris=np.array(c.tris), swing=np.array(c.move))
