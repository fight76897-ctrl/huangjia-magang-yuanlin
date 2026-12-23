"""Cap, mask, glasses and earbuds cut to the sculpted head instead of a generic one.

Head space is that of visage.py: the eyes at y=0, the face towards +z, metres."""
from math import sin, cos, pi
import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter
from coiffure import Comb, CENTRE
from visage import smooth, EYE_LEVEL
from couture import finish

AZ = np.arange(0, 360, 6.)
EL = np.linspace(-24, 90, 39)


def rim(az):
    """Lowest elevation of the cap: mid forehead, over the ears, down to the nape."""
    a = np.abs((np.asarray(az, float)+180) % 360-180)
    return np.interp(a, [0, 35, 62, 90, 120, 150, 180], [22.5, 21.5, 16.5, 11, 4, -3, -6])


class Shell:
    """Inside of the cap as a radius around the cranium."""

    def __init__(self, comb):
        skull = np.array([[np.linalg.norm(comb.at(a, e)-CENTRE) for e in EL] for a in AZ])
        # Ears must not leave a bulge above the band.
        skull[:, EL < 14] = np.minimum(skull[:, EL < 14], skull[:, np.argmin(np.abs(EL-14))][:, None]+.002)
        skull = gaussian_filter(skull, (1.6, 1.8), mode=('wrap', 'nearest'))
        a, e = np.radians(AZ)[:, None], np.radians(EL)[None]
        # A structured front and an even dome, never tighter than flattened hair.
        dome = ((np.sin(a)*np.cos(e)/.0905)**2+(np.sin(e)/.1130)**2+(np.cos(a)*np.cos(e)/.1100)**2)**-.5
        self.r = gaussian_filter(np.maximum(skull+.0080, dome), (1.2, 1.4), mode=('wrap', 'nearest'))
        self.skull = skull

    def _look(self, table, az, el):
        x = (np.asarray(az, float) % 360)/6
        y = np.clip((np.asarray(el, float)-EL[0])/(EL[1]-EL[0]), 0, len(EL)-1.001)
        i, j = np.floor(x).astype(int), np.floor(y).astype(int)
        u, v, k = x-i, y-j, (i+1) % len(AZ)
        i = i % len(AZ)
        return (table[i, j]*(1-u)+table[k, j]*u)*(1-v)+(table[i, j+1]*(1-u)+table[k, j+1]*u)*v

    def at(self, az, el, lift=0.):
        d = np.stack(np.broadcast_arrays(*Comb.direction(az, el)), -1)
        return CENTRE+d*np.asarray(self._look(self.r, az, el)+lift)[..., None]

    def press(self, p):
        """Move hair that would show through the cap to just inside it."""
        d = p-CENTRE
        r = np.maximum(np.linalg.norm(d, axis=1), 1e-6)
        el = np.degrees(np.arcsin(np.clip(d[:, 1]/r, -1, 1)))
        az = np.degrees(np.arctan2(d[:, 0], d[:, 2]))
        edge = rim(az)
        limit = np.minimum(self._look(self.r, az, el)-.0024, self._look(self.skull, az, el)+.0045+.35*np.maximum(0, r-self._look(self.skull, az, el)))
        amount = smooth(el, edge-15, edge+3)
        return CENTRE+d*(1-amount*np.maximum(0, 1-limit/r))[:, None]


class Cloth:
    def __init__(self, g):
        self.g, self.m = g, g['Surface']()

    def grid(self, rows, tone, loop=False, flip=False):
        """rows[j][i] points in head space, tone(i, j) -> colour."""
        at, n = len(self.m.v), len(rows[0])
        for j, row in enumerate(rows):
            for i, p in enumerate(row):
                self.m.point((float(p[0]), EYE_LEVEL+float(p[1]), -float(p[2])), tuple(np.clip(tone(i, j), 0, 1)), 'Skull')
        for j in range(len(rows)-1):
            for i in range(n if loop else n-1):
                a, b = at+j*n+i, at+j*n+(i+1) % n
                for f in ((a, b, b+n), (a, b+n, a+n)):
                    self.m.tris.append(f[::-1] if flip else f)

    def tube(self, path, radius, tone, n=8):
        path = np.array(path, float)
        r = np.broadcast_to(radius, len(path))
        t = np.gradient(path, axis=0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        side = np.cross(t, [0, 1, 0])
        weak = np.linalg.norm(side, axis=1) < .25
        side[weak] = np.cross(t[weak], [1, 0, 0])
        side /= np.linalg.norm(side, axis=1)[:, None]
        up = np.cross(side, t)
        rows = [[c+(side[j]*cos(a)+up[j]*sin(a))*r[j] for a in np.linspace(0, 2*pi, n, endpoint=False)] for j, c in enumerate(path)]
        rows = [[path[0]]*n]+rows+[[path[-1]]*n]
        self.grid(rows, lambda i, j: tone, loop=True, flip=True)

    def sew(self, name, kind='Polymer'):
        return finish(self.m, name, kind)


def curve(points, n):
    """Smooth path through a few points."""
    p = np.array(points, float)
    p = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]])
    out = []
    for s in np.linspace(0, len(p)-3.0001, n):
        i, u = int(s)+1, s % 1
        a, b, c, d = p[i-1:i+3]
        out.append(.5*(2*b+(c-a)*u+(2*a-5*b+4*c-d)*u*u+(3*b-a-3*c+d)*u**3))
    return np.array(out)


def cap(g, sex, shell):
    c = g['rgb']
    teal, dark = np.array(c(0x1f6a72)), np.array(c(0x174e55))
    o, cols = Cloth(g), 60
    az = np.arange(cols)*360/cols
    rows = [shell.at(az, rim(az)+1.8, -.0042), shell.at(az, rim(az), -.0012), shell.at(az, rim(az), .0009)]
    steps = 15
    for j in range(1, steps+1):
        t = (j/steps)**.92
        rows.append(shell.at(az, rim(az)+(89.2-rim(az))*t, .0012+.0032*np.maximum(0, np.cos(np.radians(az)))*sin(pi*min(1, t*1.25))))

    def tone(i, j):
        seam = i % 10 == 5 and j > 2        # six panels
        return dark*.72 if j < 2 else teal*(.70 if seam else 1.)*(1-.06*(j < 4))
    o.grid(rows, tone, loop=True, flip=True)
    top = shell.at(0, 89.5, .0012)
    o.grid([[top+[.0072*cos(a)*k, h, .0072*sin(a)*k] for a in np.linspace(0, 2*pi, 14, endpoint=False)] for k, h in ((1, -.001), (.96, .0022), (.6, .0036), (.02, .0040))], lambda i, j: dark, loop=True, flip=False)
    # Curved visor, both faces.
    u = np.linspace(-1, 1, 41)
    root = shell.at(u*63, rim(u*63)+1.2, -.0006)
    reach = .0700*(1-np.abs(u)**2.7)**.62
    sheet = []
    for face, ts in ((1, np.linspace(0, 1, 9)), (-1, np.linspace(1, 0, 9))):
        for t in ts:
            p = root.copy()
            p[:, 2] += reach*t
            p[:, 0] *= 1+.035*np.sin(pi*t)*(1-np.abs(u)**4)
            p[:, 1] += -.0125*t-.0085*t*t+.0035*np.sin(pi*t)+face*.00125
            sheet.append(p)
    o.grid(sheet, lambda i, j: teal*(.97 if j < 8 else .82 if j == 8 else .62), flip=False)
    o.sew('Cap'+sex)


def mask(g, sex, comb, head):
    c = g['rgb']
    white, fold = np.array(c(0xf5f9fb)), np.array(c(0xd3e0e6))
    front = (np.abs(head.p[:, 0]) < .010) & (head.p[:, 2] > .078)
    chin = head.p[front, 1].min()
    cols, rows = 33, 21
    u, v = np.linspace(-1, 1, cols), np.linspace(0, 1, rows)
    az = u*66
    top = np.interp(np.abs(u), [0, .10, .26, .55, 1], [-.0125, -.0165, -.0255, -.0290, -.0360])
    low = np.interp(np.abs(u), [0, .35, .7, 1], [chin-.0045, chin+.0010, chin+.0170, chin+.0330])
    y = top[None]+(low-top)[None]*v[:, None]
    from mathutils import Vector
    r = np.zeros_like(y)
    for j in range(rows):
        for i in range(cols):
            a = np.radians(az[i])
            hit = comb.tree.ray_cast(Vector((0, y[j, i], -.004)), Vector((sin(a), 0, cos(a))))[0]
            r[j, i] = np.hypot(hit[0], hit[2]+.004) if hit else np.nan
    r = np.where(np.isnan(r), np.nanmin(r), r)
    # Cloth spans the hollows beside the nose and under the lip.
    tight = gaussian_filter(maximum_filter(r, (7, 7), mode='nearest'), (2.0, 1.7), mode='nearest')
    w = smooth(np.minimum(v, 1-v)[:, None], 0, .16)*smooth(1-np.abs(u)[None], 0, .20)
    shape = np.maximum(r+.0022, r+.0022+(tight-r)*w)
    shape = gaussian_filter(shape, (.8, .8), mode='nearest')
    shape = np.maximum(shape, r+.0016)+.0022*smooth(v, .62, .86)[:, None]*(1-smooth(np.abs(u), .25, .62))[None]
    pleat = np.zeros(rows)
    for k in (.34, .52, .70):
        pleat += smooth(v, k-.075, k)*(v < k+.012)
    shape += (.0019*pleat[:, None])*smooth(1-np.abs(u)[None], 0, .12)
    grid = np.stack([np.sin(np.radians(az))[None]*shape, y, -.004+np.cos(np.radians(az))[None]*shape], -1)
    o = Cloth(g)
    edge = lambda i, j: j in (0, rows-1) or i in (0, cols-1)
    o.grid(grid, lambda i, j: fold if edge(i, j) else white*(1-.10*pleat[j]), flip=True)
    for s, i in ((-1, 0), (1, cols-1)):
        a, b = grid[1, i], grid[-2, i]
        path = curve([a, (s*.0790, -.012, .012), (s*.0835, -.004, -.004), (s*.0850, -.022, -.015), (s*.0815, -.046, -.010), (s*.0745, -.066, .010), b], 26)
        o.tube(path, .00105, white, 6)
    o.sew('Mask'+sex)


def glasses(g, sex, comb, head):
    """Thin rounded frames whose lenses centre on the eyes."""
    c = g['rgb']
    frame, metal = np.array(c(0x2a2624)), np.array(c(0xa9977c))
    o = Cloth(g)
    cx, w, h, cy = .0322, .0258, .0218, -.0030
    a = np.linspace(0, 2*pi, 45)
    shape = lambda s, k=1.: np.stack([s*(cx+k*w*np.sign(np.cos(a))*np.abs(np.cos(a))**.86), cy+k*h*np.sign(np.sin(a))*np.abs(np.sin(a))**.90], 1)
    # Clear the lashes, the brow and the cheek with one plane per lens.
    x, y = np.meshgrid(np.linspace(cx-.8*w, cx+w, 9), np.linspace(cy-h, cy+h, 9))
    depth = head.depth(x, y)
    plane = max(float(np.nanmax(np.where(depth > 0, depth-.0022*((x-.010)/.05), 0))), float(np.linalg.norm([0, 0, head.lids[0]['c'][2]+head.form.globe+.0085])))+.0030
    wrap = lambda x, y: plane-.0045*(np.abs(x)/.058)**2+.055*(y-cy)
    for s in (-1, 1):
        q = shape(s)
        z = wrap(q[:, 0], q[:, 1])
        o.tube(np.column_stack([q, z]), .00128, frame, 7)
        hinge = np.array([s*(cx+w+.0005), cy+.0105, wrap(cx+w, cy+.0105)-.0004])
        o.tube(curve([hinge, hinge+[s*.0052, .0006, -.0035], (s*.0705, .0105, .052), (s*.0765, .0075, .010), (s*.0775, .0045, -.008), (s*.0758, -.0130, -.0185)], 24), np.interp(np.linspace(0, 1, 24), [0, .2, 1], [.00125, .00095, .00125]), frame, 6)
        # nose pad
        pad = np.array([s*.0083, -.0085, wrap(.0083, -.0085)-.0052])
        o.tube([pad+[0, .0040, .0009], pad, pad+[s*.0012, -.0040, -.0007]], [.0006, .0017, .0006], np.array(c(0xd9d5cc)), 6)
    lift = cy+.0060
    o.tube(curve([(-(cx-w+.0010), lift, wrap(cx-w, lift)), (-.0035, lift+.0028, plane+.0016), (.0035, lift+.0028, plane+.0016), (cx-w+.0010, lift, wrap(cx-w, lift))], 12), .00118, frame, 6)
    o.sew('Glasses'+sex)


def buds(g, sex, comb):
    c = g['rgb']
    pale, tip = np.array(c(0xf1f3f3)), np.array(c(0xc9cfd1))
    o = Cloth(g)
    for s in (-1, 1):
        from mathutils import Vector
        hit = comb.tree.ray_cast(Vector((s*.14, -.0165, .0065)), Vector((-s, 0, 0)))[0]
        x = abs(hit[0]) if hit else .078
        o.tube([(s*(x-.004), -.0155, .0060), (s*(x+.0010), -.0160, .0066), (s*(x+.0044), -.0168, .0072), (s*(x+.0066), -.0175, .0074)], [.0052, .0068, .0062, .0030], pale, 12)
        o.tube(curve([(s*(x+.0040), -.0190, .0082), (s*(x+.0042), -.0290, .0112), (s*(x+.0030), -.0395, .0142)], 8), [.0032, .0031, .0030, .0029, .0028, .0027, .0026, .0022], pale*.99, 10)
        o.tube([(s*(x+.0030), -.0392, .0141), (s*(x+.0028), -.0404, .0144)], .0024, tip, 8)
    o.sew('Buds'+sex)


def shell(g):
    if 'shell' not in g or g.get('shell_head') is not g['head']:
        g['shell'], g['shell_head'] = Shell(Comb(g['head'], 1)), g['head']
    return g['shell']


def headwear(g, sex):
    head, comb = g['head'], Comb(g['head'], 1)
    cap(g, sex, shell(g))
    mask(g, sex, comb, head)
    glasses(g, sex, comb, head)
    buds(g, sex, comb)
