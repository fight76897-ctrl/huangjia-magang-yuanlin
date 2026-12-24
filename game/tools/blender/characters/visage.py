"""Heads for the campus cast, shaped from the CC0 HM08 base mesh.

Plain numpy, shared by the Blender build and the look-development renders.
Working space: metres, x to the character's left-right, y above the eye line,
z pointing out of the face. export() turns z around for the game."""
from pathlib import Path
from collections import defaultdict, deque
import gzip
import numpy as np
from likeness import Likeness, SHEET, globe

HERE = Path(__file__).resolve().parent


def _read():
    v, uv, groups, group = [], [], defaultdict(list), None
    for line in (HERE/'hm08.obj').read_text().splitlines():
        f = line.split()
        if not f:
            continue
        if f[0] == 'v':
            v.append([float(x) for x in f[1:4]])
        elif f[0] == 'g':
            group = f[1]
        elif f[0] == 'f':
            groups[group].append([tuple(int(i)-1 for i in r.split('/')[:2]) for r in f[1:]])
    return np.array(v), groups


BASE, GROUPS = _read()
_cache = {}


def target(name):
    if name not in _cache:
        a = np.zeros_like(BASE)
        with gzip.open(HERE/'base'/(name+'.gz'), 'rt') as f:
            for line in f:
                if line.strip() and line[0] != '#':
                    i, *xyz = line.split()
                    a[int(i)] = [float(k) for k in xyz]
        _cache[name] = a
    return _cache[name]


def blend(recipe):
    """Sum targets. '*eye-scale-incr' stands for the l- and r- pair."""
    d = np.zeros_like(BASE)
    for name, w in recipe.items():
        if not w:
            continue
        if name[0] == '*':
            d += w*(target('l-'+name[1:])+target('r-'+name[1:]))
        elif name[0] == '+':
            a, b = name[1:].split('|')
            d += w*(target(a+'left'+b)+target(a+'right'+b))
        else:
            d += w*target(name)
    return d


def indices(name):
    return sorted({i for f in GROUPS[name] for i, _ in f})


def joint(v, name):
    return v[indices('joint-'+name)].mean(0)


def smooth(x, a, b):
    t = np.clip((np.asarray(x, float)-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def bump(x, r):
    return np.exp(-(np.asarray(x, float)/r)**2)


# ---------------------------------------------------------------- topology
def _topology():
    """Head patch, eye sockets and oral cavity are separate UV islands.
    Ring numbers count edges outward from each opening."""
    faces = GROUPS['body']
    parent = {}

    def find(a):
        while parent.setdefault(a, a) != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a
    for q in faces:
        for _, t in q[1:]:
            parent[find(t)] = find(q[0][1])
    island = defaultdict(list)
    for q in faces:
        island[find(q[0][1])].append([i for i, _ in q])
    centre = {r: BASE[sorted({i for q in fs for i in q})].mean(0) for r, fs in island.items()}
    eye = joint(BASE, 'l-eye')
    above = [r for r in island if centre[r][1] > eye[1]-1.6]
    head = max(above, key=lambda r: len(island[r]))
    rest = [r for r in above if r != head and len(island[r]) > 60]
    mouth = min(rest, key=lambda r: abs(centre[r][0]))
    socks = sorted((r for r in rest if r != mouth), key=lambda r: centre[r][0])
    verts = lambda r: {i for q in island[r] for i in q}
    near = defaultdict(set)
    for q in island[head]:
        for a, b in zip(q, q[1:]+q[:1]):
            near[a].add(b)
            near[b].add(a)

    def rings(seed):
        d = {i: 0 for i in seed}
        queue = deque(seed)
        while queue:
            a = queue.popleft()
            for b in near[a]:
                if b not in d:
                    d[b] = d[a]+1
                    queue.append(b)
        return d
    out = dict(head=island[head], mouth=island[mouth], sockR=island[socks[0]], sockL=island[socks[1]],
               ringM=rings(verts(head) & verts(mouth)), ringL=rings(verts(head) & verts(socks[1])),
               ringR=rings(verts(head) & verts(socks[0])), near=near)
    torso = max(island, key=lambda r: len(island[r]))
    out['torso'] = island[torso]
    return out


TOPO = _topology()


# ------------------------------------------------------------------- shape
# Oval face with a small tapered chin, large level eyes, a narrow bridge and a
# short, full mouth. The man keeps longer eyes, a straighter nose and a clean jaw.
RECIPE = {
    'F': {'asian-female-young': 1, 'universal-female-young-averagemuscle-averageweight': 1,
          'head-oval': .4, 'head-fat-incr': .18, 'chin-width-decr': .4, 'chin-height-decr': .42, 'chin-prominent-incr': .5,
          'chin-bones-decr': .3, '*cheek-bones-decr': .7, '*cheek-volume-incr': .3, 'forehead-trans-forward': .1, 'forehead-nubian-incr': .35,
          '*eye-height1-incr': .22, '*eye-height2-incr': .52, '*eye-height3-incr': .5, '*eye-corner2-up': .25,
          'nose-scale-horiz-decr': .4, 'nose-width1-decr': .2, 'nose-width2-decr': .3, 'nose-width3-decr': .4,
          'nose-point-width-decr': .15, 'nose-point-up': .2, 'nose-base-up': .15, 'nose-scale-depth-decr': .1, 'nose-flaring-decr': .3,
          'nose-greek-incr': .55, 'mouth-scale-horiz-decr': .5, 'mouth-angles-up': .35, 'mouth-lowerlip-volume-incr': .2,
          'mouth-cupidsbow-incr': .3, 'mouth-trans-backward': .75, 'mouth-scale-vert-decr': .2,
          'neck-scale-horiz-decr': .5, 'neck-scale-depth-decr': .3},
    'M': {'asian-male-young': 1, 'universal-male-young-averagemuscle-averageweight': 1,
          'head-oval': .3, 'chin-width-decr': .35, 'chin-height-decr': .1, 'chin-prominent-incr': .45, 'chin-bones-decr': .1,
          '*cheek-bones-decr': .5, 'head-fat-decr': .1,
          '*eye-height1-incr': .2, '*eye-height2-incr': .5, '*eye-height3-incr': .35, '*eye-corner2-up': .3,
          'nose-scale-horiz-decr': .45, 'nose-width1-decr': .15, 'nose-width2-decr': .4, 'nose-width3-decr': .4,
          'nose-point-width-decr': .35, 'nose-greek-incr': .7, 'nose-flaring-decr': .45, 'nose-point-up': .15,
          'mouth-scale-horiz-decr': .25, 'mouth-angles-up': .28, 'mouth-cupidsbow-incr': .2, 'mouth-trans-backward': .55,
          'mouth-scale-vert-decr': .15, 'neck-scale-horiz-decr': .35}}
FORM = {
    'F': dict(scale=(.1065, .1165, .112), z0=.445, lower=.905, crown=.1215, eye=1.31, out=.0014, drop=.0012, back=.0042,
              taper=.05, cheek=.972, iris=.0094, gaze=.0006, look=.0316, neck=.0362, jaw=0.),
    'M': dict(scale=(.1010, .1115, .106), z0=.44, lower=.94, crown=.1215, eye=1.19, out=.0012, drop=.0004, back=.0024,
              taper=.045, cheek=.985, iris=.0085, gaze=.0004, look=.0332, neck=.0462, jaw=0.)}


def frame(v, sex):
    """HM08 decimetres to head metres, before stylisation."""
    f, eye = FORM[sex], joint(v, 'l-eye')
    ux, uy, uz = f['scale']
    return np.stack([v[:, 0]*ux, (v[:, 1]-eye[1])*uy, (v[:, 2]-f['z0'])*uz], 1)


class Form:
    """Smooth position-only warp. Expression targets go through the same warp,
    so a closed lid still lies on the enlarged eye."""

    def __init__(self, sex, neutral):
        self.sex, self.f = sex, FORM[sex]
        p = frame(neutral, sex)
        self.top = p[indices('body')][:, 1].max()
        self.eye = np.array([(frame(neutral, sex)[indices(f'joint-{s}-eye')]).mean(0) for s in 'rl'])
        self.eye[:, 1] = 0
        ball = p[indices('helper-l-eye')]
        self.radius = (ball[:, 1].max()-ball[:, 1].min())/2
        self.like = None
        self.like = Likeness(sex, self(p), TOPO)
        x, z, self.globe = globe(sex)
        self.centre = np.array([[s*x, 0, z] for s in (-1, 1)])

    def _eyes(self, p):
        f, q = self.f, p.copy()
        for e in self.eye:
            s = np.sign(e[0])
            r = np.hypot((p[:, 0]-e[0])/1.08, p[:, 1]-e[1])
            k = (1-smooth(r, .0155, .052))*smooth(p[:, 2], e[2]-.03, e[2]-.012)
            q += (p-e)*((f['eye']-1)*k)[:, None]
            q[:, 0] += s*f['out']*k
            q[:, 1] -= f['drop']*k
            q[:, 2] -= f['back']*k
        return q

    def __call__(self, p):
        f = self.f
        p = self._eyes(p)
        x, y, z = p.T.copy()
        # Crown to the height that the hair is cut for, lower face shortened.
        y = np.where(y > .02, y+(f['crown']-self.top)*smooth(y, .02, self.top)*(y/self.top), y)
        low = y < 0
        y = np.where(low, y*(1+(f['lower']-1)*smooth(-y, 0, .06)), y)
        front = smooth(z, -.01, .05)
        x = x*(1-f['taper']*smooth(-y, .035, .1)*front)
        x = x*(1-(1-f['cheek'])*bump(y+.012, .034)*front)
        # A shallower side plane: ears and jaw corners come forward.
        a = np.abs(x)
        z = z+.0085*smooth(a, .040, .066)*smooth(z, -.075, -.02)*(1-smooth(z, .012, .055))*smooth(y, -.115, -.06)*(1-smooth(y, .03, .07))
        q = np.stack([x, y, z], 1)
        return self.like(q) if self.like else q




def jaw_line(z, sex):
    """Lower edge of the mandible from the chin to the ear, then the skull base."""
    jaw = np.array(SHEET[sex]['jaw'])
    return np.interp(z, jaw[:, 0], jaw[:, 1])


def throat(y, sex):
    """Centre, half width and half depth of a slender neck at a height."""
    r = FORM[sex]['neck']
    h = [-.232, -.205, -.18, -.15, -.12, -.09, -.05]
    return (np.interp(y, h, [-.013, -.014, -.0155, -.0175, -.0195, -.0225, -.027]),
            np.interp(y, h, np.array([1.52, 1.27, 1.09, 1.0, .985, 1.02, 1.08])*r),
            np.interp(y, h, np.array([1.46, 1.27, 1.13, 1.07, 1.06, 1.09, 1.12])*r))


def shaped(sex, extra=None):
    neutral = BASE+blend(RECIPE[sex])
    form = Form(sex, neutral)
    rest = form(frame(neutral, sex))
    if extra is None:
        return form, rest
    eye = joint(neutral, 'l-eye')
    v = neutral+blend(extra)
    ux, uy, uz = form.f['scale']
    raw = np.stack([v[:, 0]*ux, (v[:, 1]-eye[1])*uy, (v[:, 2]-form.f['z0'])*uz], 1)
    return form, form(raw)-rest


# -------------------------------------------------------------------- mesh
EYE_LEVEL = 1.622          # height of the eye line in the student bind pose
ATLAS = (1024, 1280)       # width, height of the painted skin
LOW, HIGH = -.232, .1235   # vertical extent of the atlas, relative to the eyes


def _density(edges, values, n=2048):
    t = np.linspace(edges[0], edges[-1], n)
    d = np.interp(t, edges, values)
    c = np.concatenate([[0], np.cumsum((d[1:]+d[:-1])/2)])
    return t, c/c[-1]


_U = _density(np.radians([0, 44, 62, 88, 112, 180]), [1, 1, .72, .5, .2, .13])
_V = _density([LOW, -.125, -.104, .034, .06, HIGH], [.3, .42, 1, 1, .42, .2])


def atlas_uv(p, side=None):
    """Unrolled cylinder with most of the texels spent on the face."""
    a = np.arctan2(p[:, 0], p[:, 2]+.012)
    if side is not None:
        a = np.where(side != 0, side*np.pi, a)
    u = .5+.5*np.sign(a)*np.interp(np.abs(a), *_U)
    return np.stack([u, np.interp(p[:, 1], *_V)], 1)


def neighbours(faces, n):
    near = [set() for _ in range(n)]
    for q in faces:
        for a, b in zip(q, q[1:]+q[:1]):
            near[a].add(b)
            near[b].add(a)
    return near


def relax(p, near, weight, rounds):
    """Taubin smoothing. Takes creases out and keeps the volume."""
    ids = [i for i in range(len(p)) if near[i] and weight[i] > 1e-4]
    flat = np.concatenate([list(near[i]) for i in ids])
    owner = np.repeat(np.arange(len(ids)), [len(near[i]) for i in ids])
    count = np.bincount(owner)[:, None]
    w = weight[ids][:, None]
    for k in range(rounds*2):
        mean = np.stack([np.bincount(owner, p[flat, a]) for a in range(p.shape[1])], 1)/count
        p[ids] += w*(.55 if k % 2 == 0 else -.57)*(mean-p[ids])
    return p


def triangles(faces):
    return np.array([(q[0], q[i], q[i+1]) for q in faces for i in range(1, len(q)-1)])


def normals(p, tris):
    n = np.zeros_like(p)
    c = np.cross(p[tris[:, 1]]-p[tris[:, 0]], p[tris[:, 2]]-p[tris[:, 0]])
    for k in range(3):
        np.add.at(n, tris[:, k], c)
    return n/np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]


def srgb(code):
    c = np.array([(code >> 16) & 255, (code >> 8) & 255, code & 255])/255
    return np.where(c < .04045, c/12.92, ((c+.055)/1.055)**2.4)


def mix(a, b, t):
    t = np.asarray(t, float)[..., None] if np.ndim(t) else t
    return np.asarray(a)*(1-t)+np.asarray(b)*t


class Head:
    """Skin mesh in head space, with everything the parts are anchored to."""

    def __init__(self, sex):
        self.sex, self.f = sex, FORM[sex]
        self.form, hm = shaped(sex)
        # Head island plus the part of the throat that is still a column.
        c, a, b = throat(hm[:, 1], sex)
        wide = np.hypot(hm[:, 0]/a, (hm[:, 2]-c)/b)
        near = [q for q in TOPO['torso'] if all(hm[i, 1] > -.130 and wide[i] < 2.3 for i in q)]
        faces = self._connected(TOPO['head']+near)
        ids = sorted({i for q in faces for i in q})
        at = {v: k for k, v in enumerate(ids)}
        self.hm = np.array(ids)
        self.faces = [[at[i] for i in q][::-1] for q in faces]    # facing out once z is flipped
        self.p = hm[ids].copy()
        ring = lambda key: np.array([TOPO[key].get(i, 99) for i in ids], float)
        self.lip, self.lidR, self.lidL = ring('ringM'), ring('ringR'), ring('ringL')
        pinna = self.p-np.array([0, -.0235, .0035])
        self.ear = smooth(1.28-np.hypot(pinna[:, 2]/.0185, pinna[:, 1]/.0335), 0, .22)*smooth(np.abs(self.p[:, 0]), .058, .064)
        self._calm()
        self._slim()
        self._loft()
        self.tris = triangles(self.faces)
        self._shade()
        self._eyelids()

    @staticmethod
    def _connected(faces):
        near = defaultdict(list)
        for k, q in enumerate(faces):
            for i in q:
                near[i].append(k)
        seen, stack = {0}, [0]
        while stack:
            for i in faces[stack.pop()]:
                for k in near[i]:
                    if k not in seen:
                        seen.add(k)
                        stack.append(k)
        return [q for k, q in enumerate(faces) if k in seen]

    def _calm(self):
        """Young skin: no folds beside the nose, under the eyes or on the brow."""
        p = self.p
        near = neighbours(self.faces, len(p))
        x, y, z = p.T
        eye = np.minimum(self.lidR, self.lidL)
        nose = bump(x, .021)*smooth(z, .082, .096)*smooth(y, -.058, -.047)*(1-smooth(y, -.02, .0))
        hold = np.maximum.reduce([1-smooth(eye, 6, 10), 1-smooth(self.lip, 8, 11), np.clip(nose*1.6, 0, 1), self.ear])
        p = relax(p, near, (1-hold)*.9, 18 if self.sex == 'F' else 14)
        # The red of the lips is one rounded form from corner to corner.
        lips = smooth(self.lip, 1.5, 3)*(1-smooth(self.lip, 8, 11))
        self.p = relax(p, near, lips*.7, 5)

    def _slim(self):
        """Pull everything below the mandible onto the neck column. The step
        that this leaves under the jaw is what draws the jawline from the side."""
        p, sex = self.p, self.sex
        x, y, z = p.T
        c, a, b = throat(y, sex)
        turn = np.arctan2(x/a, (z-c)/b)
        column = np.stack([a*np.sin(turn), y, c+b*np.cos(turn)], 1)
        k = smooth(jaw_line(z, sex)-y, -.003, .013)*(1-smooth(z, .030, .052))*(1-self.ear*smooth(y, -.060, -.048))
        self.p = p+(column-p)*k[:, None]
        near = neighbours(self.faces, len(p))
        zone = smooth(jaw_line(z, sex)-y, .004, .016)*(1-smooth(z, .02, .045))
        self.p = relax(self.p, near, zone*.85, 6)

    def _loft(self):
        """Continue the column down into the collar."""
        edge = set()
        for q in self.faces:
            edge.update(zip(q, q[1:]+q[:1]))
        rim = {a: b for a, b in edge if (b, a) not in edge}
        start = min(rim, key=lambda a: self.p[a, 1])
        loop, a = [start], rim[start]
        while a != start:
            loop.append(a)
            a = rim[a]
        self.rim, first, rows, n = loop, self.p[loop], 11, len(loop)
        c, a, b = throat(first[:, 1], self.sex)
        angle = np.arctan2(first[:, 0]/a, (first[:, 2]-c)/b)
        off = first-np.stack([a*np.sin(angle), first[:, 1], c+b*np.cos(angle)], 1)
        prev, points = loop, []
        for r in range(1, rows+1):
            t = r/rows
            y = (1-t)*first[:, 1]+t*LOW
            c, a, b = throat(y, self.sex)
            ring = np.stack([a*np.sin(angle), y, c+b*np.cos(angle)], 1)
            points.append(ring+off*float(1-smooth(t, 0, .35)))
            ring = list(range(len(self.p)+n*(r-1), len(self.p)+n*r))
            for i in range(n):
                self.faces.append([prev[(i+1) % n], prev[i], ring[i], ring[(i+1) % n]])
            prev = ring
        extra = n*rows
        self.p = np.concatenate([self.p]+points)
        self.hm = np.concatenate([self.hm, np.full(extra, -1)])
        for key, far in (('lip', 99.), ('lidR', 99.), ('lidL', 99.), ('ear', 0.)):
            setattr(self, key, np.concatenate([getattr(self, key), np.full(extra, far)]))
        self._neck()
        # Ease the join without pulling on the jaw or the collar edge.
        near = neighbours(self.faces, len(self.p))
        x, y, z = self.p.T
        zone = smooth(jaw_line(z, self.sex)-y, .008, .022)*smooth(y, LOW+.001, LOW+.03)
        self.p = relax(self.p, near, zone*.9, 12)

    def _neck(self):
        """Sternomastoid from behind the ear to the pit of the throat, the hollow
        between its two ends, the larynx and the trapezius at the back."""
        p, man = self.p, self.sex == 'M'
        x, y, z = p.T
        c, a, b = throat(y, self.sex)
        turn = np.degrees(np.arctan2(np.abs(x)/a, (z-c)/b))
        on = smooth(jaw_line(z, self.sex)-y, .004, .020)
        t = np.clip((-.075-y)/.145, 0, 1)
        line = 118-100*t**.85           # mastoid to sternum
        muscle = bump(turn-line, 15)*smooth(t, 0, .2)
        hollow = bump(turn, 13)*smooth(-y, .165, .205)
        larynx = bump(turn, 15)*bump(y+(.130 if man else .118), .016 if man else .020)
        flat = bump(turn-52, 20)*smooth(-y, .10, .13)*(1-smooth(-y, .19, .22))
        nape = bump(turn-158, 16)*smooth(-y, .06, .12)
        push = (.0034 if man else .0020)*muscle-(.0034 if man else .0026)*hollow+(.0040 if man else .0008)*larynx-(.0016 if man else .0010)*flat+(.0022 if man else .001)*nape
        d = np.stack([np.sin(np.arctan2(x/a, (z-c)/b)), np.zeros(len(x)), np.cos(np.arctan2(x/a, (z-c)/b))], 1)
        self.p = p+d*(push*on)[:, None]

    def _shade(self):
        """Lighting normals follow broad planes, so the toon ramp draws one clean
        edge across the face instead of tracing every dimple."""
        n = -normals(self.p, self.tris)
        self.true = n.copy()
        near = neighbours(self.faces, len(self.p))
        x, y, z = self.p.T
        eye = np.minimum(self.lidR, self.lidL)
        nose = bump(x, .017)*smooth(z, .084, .096)*smooth(y, -.056, -.047)*(1-smooth(y, -.03, -.01))
        hold = np.maximum.reduce([.55*(1-smooth(eye, 3, 8)), .8*(1-smooth(self.lip, 6, 9)), np.clip(nose*1.2, 0, .8), self.ear,
                                  .86*bump(jaw_line(z, self.sex)-y-.002, .013)*(1-smooth(z, .055, .08))])
        weight = (1-hold)[:, None]
        ids = [i for i in range(len(n)) if near[i]]
        flat = np.concatenate([list(near[i]) for i in ids])
        owner = np.repeat(np.arange(len(ids)), [len(near[i]) for i in ids])
        count = np.bincount(owner)[:, None]
        for _ in range(26):
            mean = np.stack([np.bincount(owner, n[flat, a]) for a in range(3)], 1)/count
            n[ids] += .6*weight[ids]*(mean-n[ids])
            n /= np.linalg.norm(n, axis=1)[:, None]
        self.n = n

    # ---- eyelids -----------------------------------------------------------
    def _eyelids(self):
        """Edge curves of each opening, sampled against the horizontal axis."""
        self.lids = []
        for j, (side, ring) in enumerate(((-1, self.lidR), (1, self.lidL))):
            c = self.form.centre[j]
            edge = np.where(ring == 3)[0]
            q = self.p[edge]
            a = np.arctan2(q[:, 1]-c[1], (q[:, 0]-c[0])*side)
            order = np.argsort(a)
            edge, q = edge[order], q[order]
            inner, outer = q[np.argmin(q[:, 0]*side)], q[np.argmax(q[:, 0]*side)]
            u = lambda x, side=side, a=inner, b=outer: (x-a[0])*side/((b[0]-a[0])*side)
            line = lambda x, u=u, a=inner, b=outer: a[1]+(b[1]-a[1])*np.clip(u(x), 0, 1)
            up = q[:, 1] >= line(q[:, 0])-1e-6
            lid = dict(side=side, c=c, ring=ring, inner=inner, outer=outer, u=u, line=line, order=edge, points=q)
            for name, pick in (('top', up), ('low', ~up)):
                r = np.vstack([inner, q[pick], outer])
                r = r[np.argsort(r[:, 0]*side)]
                fine = np.linspace(r[0, 0]*side, r[-1, 0]*side, 121)
                rows = [np.interp(fine, r[:, 0]*side, r[:, k]) for k in (1, 2)]
                for k in range(2):      # rounded, with both corners held
                    ends = np.linspace(rows[k][0], rows[k][-1], 121)
                    d = np.concatenate([-(rows[k]-ends)[::-1], rows[k]-ends, -(rows[k]-ends)[::-1]])
                    g = np.exp(-(np.arange(-18, 19)/7.)**2)
                    rows[k] = ends+np.convolve(d, g/g.sum(), 'same')[121:242]
                lid[name] = lambda x, a=fine, b=rows[0], side=side: np.interp(x*side, a, b)
                lid[name+'z'] = lambda x, a=fine, b=rows[1], side=side: np.interp(x*side, a, b)
            self.lids.append(lid)

    def depth(self, x, y):
        """Height of the painted skin in front view."""
        if not hasattr(self, '_front'):
            from scipy.interpolate import LinearNDInterpolator
            use = (self.true[:, 2] > .12) & (self.p[:, 2] > .035)
            eye = np.minimum(self.lidR, self.lidL)
            use &= eye >= 3
            self._front = LinearNDInterpolator(self.p[use][:, :2], self.p[use][:, 2], fill_value=-1)
        return self._front(x, y)

    def globe(self, lid, x, y, lift=0):
        c, r = lid['c'], self.form.globe+lift
        return c[2]+np.sqrt(np.maximum(1e-6, r*r-(x-c[0])**2-(y-c[1])**2))

    def close(self, upper, lower=0., seam=.2):
        """Lid travel, wrapped around the cornea. 1 brings both edges to the seam."""
        move = np.zeros_like(self.p)
        for lid in self.lids:
            ring, side, c = lid['ring'], lid['side'], lid['c']
            ids = np.where(ring <= 9)[0]
            p, r = self.p[ids], ring[ids]
            x = np.clip(p[:, 0]*side, lid['inner'][0]*side, lid['outer'][0]*side)*side
            top, low, up = lid['top'](x), lid['low'](x), p[:, 1] >= lid['line'](x)
            meet = low+seam*(top-low)
            # Rows of skin between the crease and the edge, spread evenly when shut.
            t = np.clip((r-3)/6, 0, 1)
            edge = np.where(up, top, low)
            gain = np.where(up, upper, lower)
            stretch = 1-smooth(t, 0, 1)
            y = p[:, 1]+gain*(meet-edge)*stretch
            span = smooth(lid['u'](p[:, 0]), -.12, .06)*(1-smooth(lid['u'](p[:, 0]), .94, 1.12))
            y = p[:, 1]+(y-p[:, 1])*span
            cover = self.globe(lid, p[:, 0], y, .0009)
            slide = np.abs(y-p[:, 1])/.004
            inside = p[:, 2]-self.globe(lid, p[:, 0], p[:, 1])
            z = np.where(up | (gain > 0), np.maximum(p[:, 2]+0*slide, 0), p[:, 2])
            z = p[:, 2]+(np.maximum(cover+np.clip(inside, 0, .004)*smooth(t, 0, .7), p[:, 2]-.001)-p[:, 2])*np.clip(slide, 0, 1)*(1-smooth(t, .55, 1))
            move[ids] += np.stack([np.zeros(len(ids)), y-p[:, 1], z-p[:, 2]], 1)
        return move


# ------------------------------------------------------------------- parts
class Part:
    """Loose geometry in head space. bones: per vertex {name: weight}."""

    def __init__(self, material):
        self.material, self.p, self.c, self.tris, self.w, self.n = material, [], [], [], [], None
        self.anchor = []

    def grid(self, rows, colors, weights, close=False, flip=False, anchor=None):
        """rows: (k, n, 3) lattice."""
        rows, colors = np.asarray(rows, float), np.asarray(colors, float)
        k, n, _ = rows.shape
        at = len(self.p)
        self.p += list(rows.reshape(-1, 3))
        self.c += list(np.broadcast_to(colors, rows.shape).reshape(-1, 3))
        self.w += [weights]*(k*n)
        self.anchor += list(np.broadcast_to(np.arange(n) if anchor is None else anchor, (k, n)).reshape(-1))
        for j in range(k-1):
            for i in range(n if close else n-1):
                a, b = at+j*n+i, at+j*n+(i+1) % n
                q = (a, b, b+n, a+n)
                q = q[::-1] if flip else q
                self.tris += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
        return at


IRIS = {'F': dict(rim=0x2a1a18, top=0x54342b, low=0xa9714c, pupil=0x120a0b),
        'M': dict(rim=0x1d1413, top=0x3b2620, low=0x7e543b, pupil=0x0d0808)}


def eyes(head):
    """Sclera on the skull, iris on the eye bones, highlights fixed to the light."""
    f, part = head.f, Part('Cornea')
    tone = {k: srgb(v) for k, v in IRIS[head.sex].items()}
    for lid, label in zip(head.lids, 'LR'):
        side, c, R = lid['side'], lid['c'], head.form.globe
        a, b = lid['inner'], lid['outer']
        u, t = np.meshgrid(np.linspace(-.16, 1.12, 26), np.linspace(0, 1, 13))
        x = a[0]+(b[0]-a[0])*u
        xc = a[0]+(b[0]-a[0])*np.clip(u, 0, 1)
        top, low = lid['top'](xc)+.0022, lid['low'](xc)-.0022
        y = low+(top-low)*t
        z = head.globe(lid, x, y)
        # Shadow of the upper lid, warmer and darker toward both corners.
        gap = lid['top'](xc)-y
        white = mix(srgb(0xfffaf6), srgb(0xb79a98), .82*(1-smooth(gap, -.0004, .0046)))
        white = mix(white, srgb(0xe7b8ac), .75*(1-smooth(np.clip(u, 0, 1), .0, .15)))
        white = mix(white, srgb(0xe6cdc4), .55*smooth(u, .80, 1.0))
        part.grid(np.stack([x, y, z], -1), white, {'Skull': 1}, flip=side > 0)
        # Iris: concentric rows placed where the colour changes.
        r0 = f['iris']
        rows = np.array([0, .16, .30, .39, .43, .50, .60, .70, .78, .84, .90, .955, 1])
        n = 48
        ang = np.linspace(0, 2*np.pi, n, endpoint=False)
        mx, my = side*f['look'], c[1]+f['gaze']
        px, py = mx+r0*np.outer(rows, np.cos(ang)), my+r0*np.outer(rows, np.sin(ang))
        pz = head.globe(lid, px, py, .00022)
        glow = smooth(-np.sin(ang), -.55, 1)[None]*np.ones((len(rows), 1))
        fibre = 1+.10*np.sin(ang*17+side)[None]*bump(rows-.66, .2)[:, None]
        col = mix(tone['top'], tone['low'], glow*bump(rows-.70, .30)[:, None])*fibre[..., None]
        col = mix(col, tone['pupil'], 1-smooth(rows, .37, .45)[:, None]*np.ones(n))
        col = mix(col, tone['rim'], smooth(rows, .78, .95)[:, None]*np.ones(n))
        shade = 1-smooth(lid['top'](np.clip(px, *sorted((a[0], b[0]))))-py, .0002, .0050)
        col = mix(col, col*.30, shade)
        part.grid(np.stack([px, py, pz], -1), col, {'Eye'+label: 1}, close=True, flip=True)
        # Catchlights sit on the same screen side in both eyes.
        for dx, dy, rx, ry, k in ((-.30, .36, .175, .20, 1), (.38, .22, .085, .075, .80)):
            m = 14
            q = np.linspace(0, 2*np.pi, m, endpoint=False)
            ring = np.array([0, 1])
            hx = mx+r0*(dx+rx*np.outer(ring, np.cos(q)))
            hy = my+r0*(dy+ry*np.outer(ring, np.sin(q)))
            hz = head.globe(lid, hx, hy, .00060)
            part.grid(np.stack([hx, hy, hz], -1), srgb(0xffffff)*k, {'Skull': 1}, close=True, flip=True)
    return part


def lashes(head, shut=0.):
    """Upper fringe as one tapered blade that clears the fold of the lid."""
    woman = head.sex == 'F'
    part, info = Part('LidSkin'), []
    ink = srgb(0x1b100e if woman else 0x241815)
    for j, lid in enumerate(head.lids):
        side, a, b = lid['side'], lid['inner'], lid['outer']
        n = 57 if woman else 41
        u = np.linspace(.02, 1.0, n)
        x = a[0]+(b[0]-a[0])*u
        y = lid['top'](x)
        z = np.maximum(head.globe(lid, x, y, .0004), lid['topz'](x)-.0002)
        root = np.stack([x, y, z], -1)
        rise = np.interp(u, [0, .14, .5, .8, .95, 1], [.35, .95, 1.55, 2.15, 2.5, 2.1] if woman else [.25, .6, .95, 1.15, 1.15, .8])*.001
        lean = side*rise*np.interp(u, [0, .35, .7, 1], [-.25, .1, .7, 1.5])
        clump = np.abs((u*(10 if woman else 8)+.3) % 1-.5)*2
        rise = rise*((.66+.34*clump**1.5) if woman else (.86+.14*clump))
        fall = 1-1.62*smooth(shut, .2, 1)       # a closed lid turns the fringe down
        def layer(k, ahead):
            q = root+np.stack([lean*k, rise*k*fall, np.zeros(n)], -1)
            q[:, 2] = np.maximum(q[:, 2], head.depth(q[:, 0], q[:, 1])+.00035)+ahead
            return q
        rows = [root-np.array([0, .0004, 0]), layer(.35, .0003), layer(.7, .0007), layer(1, .0012)]
        at = part.grid(np.stack(rows), ink, {'Skull': 1}, flip=side < 0)
        info.append((j, u, at, n, [r-root for r in rows]))
    part.info = info
    return part


def mouth(head):
    """Oral cavity from the base mesh plus simple rows of teeth and a tongue."""
    _, hm = shaped(head.sex)
    part = Part('Vermilion')
    ids = sorted({i for q in TOPO['mouth'] for i in q})
    at = {v: k for k, v in enumerate(ids)}
    p = hm[ids]
    depth = smooth(p[:, 2], .040, .092)
    part.p, part.c = list(p), list(mix(srgb(0x35100f), srgb(0x8c3a3c), depth))
    part.w, part.source = [{'Skull': 1}]*len(ids), list(ids)
    part.tris = [tuple(at[i] for i in t) for q in TOPO['mouth'] for t in ((q[2], q[1], q[0]), (q[3], q[2], q[0]))]
    for name, color in (('helper-upper-teeth', 0xfffaf3), ('helper-lower-teeth', 0xf3e8df), ('helper-tongue', 0xd9777a)):
        faces = [[i for i, _ in q] for q in GROUPS[name]]
        ids = sorted({i for q in faces for i in q})
        at = {v: k+len(part.p) for k, v in enumerate(ids)}
        part.p += list(hm[ids])
        part.c += [srgb(color)]*len(ids)
        part.w += [{'Skull': 1}]*len(ids)
        part.source += list(ids)
        part.tris += [tuple(at[i] for i in t) for q in faces for t in ((q[2], q[1], q[0]), (q[3], q[2], q[0]))]
    return part


# -------------------------------------------------------------- expressions
EXPRESSION = {      # lid travel (upper, lower, seam), base-mesh action units
    'Blink': dict(lid=(1, .55, .30)),
    'Smile': dict(lid=(.10, .55, .5), unit={'mouth-corner-puller': .62, 'mouth-retraction': .12, '*cheek-volume-incr': .25}),
    'Open': dict(unit={'mouth-open': .62}),
    'Talk': dict(unit={'mouth-open': .30, 'mouth-parling': .22}),
    'Brow': dict(unit={'+eyebrows-|-up': .85}),
    'Squint': dict(lid=(.34, .85, .5)),
    'Down': dict(lid=(.36, 0, .2)),
    'Yawn': dict(lid=(.62, .35, .3), unit={'mouth-open': 1., '+eyebrows-|-up': .35}),
    'Startle': dict(lid=(-.17, -.10, .3), unit={'+eyebrows-|-up': .75, 'mouth-open': .34}),
    'Pant': dict(unit={'mouth-open': .36}),
    # Build. The first two keep the names that the crowd already mixes.
    'Cheeks': dict(unit={'head-fat-incr': .75, '*cheek-volume-incr': .3}),
    'Jaw': dict(unit={'head-square': .32, 'chin-width-incr': .45, 'chin-height-incr': .22}),
    'EyeSlim': dict(lid=(.20, .22, .5), unit={'*eye-corner2-up': .25}),
    'EyeRound': dict(lid=(-.10, -.12, .4)),
    'NoseSoft': dict(unit={'nose-width3-incr': .35, 'nose-point-width-incr': .3, 'nose-scale-depth-decr': .25}),
    'LipFull': dict(unit={'mouth-upperlip-volume-incr': .35, 'mouth-lowerlip-volume-incr': .4, 'mouth-scale-horiz-incr': .2}),
    'FaceLong': dict(unit={'head-scale-vert-incr': .0, 'chin-height-incr': .55, 'chin-triangle': .3})}
IDENTITY = ('Cheeks', 'Jaw', 'EyeSlim', 'EyeRound', 'NoseSoft', 'LipFull', 'FaceLong')


def morphs(head):
    """name -> (skin, lashes, mouth) offsets."""
    out, base, cavity = {}, lashes(head), mouth(head)
    for name, e in EXPRESSION.items():
        skin, inner = np.zeros_like(head.p), np.zeros((len(cavity.p), 3))
        if 'unit' in e:
            d = shaped(head.sex, e['unit'])[1]
            own = head.hm >= 0
            skin[own] = d[head.hm[own]]
            inner = d[np.array(cavity.source)]
        lid = e.get('lid')
        if lid:
            skin = skin+head.close(*lid)
        fringe = np.zeros((len(base.p), 3))
        if lid or name in ('Startle', 'Cheeks'):
            keep, front = head.p, head._front
            head.p = keep+skin
            del head._front
            head._eyelids()
            moved = lashes(head, shut=max(0, lid[0]) if lid else 0)
            fringe = np.array(moved.p)-np.array(base.p)
            head.p, head._front = keep, front
            head._eyelids()
        out[name] = skin, fringe, inner
    return out


def weights(p, sex):
    """Skull above a line from the chin to the nape, then neck and chest."""
    skull = smooth(p[:, 1]-jaw_line(p[:, 2], sex), -.030, .002)
    neck = smooth(p[:, 1], -.205, -.125)
    skull = np.maximum(skull, 0)*neck
    return [{k: v for k, v in (('Skull', a), ('Neck', b), ('Chest', 1-a-b)) if v > .001}
            for a, b in zip(skull, neck-skull)]
