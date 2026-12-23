"""Hair of the two leads, traced lock by lock from the design sheet.

Points are millimetres in head space (x to the viewer's right in front view,
y above the irises, z out of the face). The front view gives x and y, the
profile gives z and y. A bundle of finer locks replaces every traced line."""
import numpy as np
from visage import smooth


def curve(points):
    return [np.array(p, float)/1000 for p in points]


def bundle(c, points, width, split=.55, fan=5., curl=0., shade=0., thick=.42, tip=.50, root=.45, n=None, swing=None, under=True, parts=3, wave=0., soft=.5, core=None):
    """One broad lock: a core and slimmer companions whose tips spread."""
    r, q = c.rng, np.array(points, float)
    # sideways direction at the end of the lock, on the surface of the head
    d = q[-1]-q[-2]
    out = q[-1]-np.array([0, min(q[-1, 1], 30), -12.])
    side = np.cross(out/np.linalg.norm(out), d/np.linalg.norm(d))
    side /= max(np.linalg.norm(side), 1e-6)
    t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
    t /= t[-1]
    if under:       # a darker body keeps the scalp hidden between the tips
        w = q.copy()
        centre = np.array([0, 12, -12.])
        inner = centre+(w-centre)*(1-.085*smooth(t, 0, .35))[:, None]
        inner[-1] = inner[-2]+(inner[-1]-inner[-2])*.55
        c.lock(curve(inner), width*1.18, thick=.22, tip=.45, root=root, shade=shade-.36, n=n, swing=swing)
    c.lock(curve(q), width*.80, thick=thick, tip=tip, root=root, shade=shade, n=n, swing=swing, wave=wave, soft=soft, core=core)
    for k in range(parts-1):
        s = (-1, 1, -.4, .5)[k]
        reach = r.uniform(.84, .97) if k < 2 else r.uniform(1., 1.05)
        p = q+side*(s*width*.27*np.sin(np.pi*np.clip(t*.62+.10, 0, 1))[:, None])
        p = p+side*(s*fan*smooth(t, .55, 1)**1.4)[:, None]
        p[-1] = p[-2]+(p[-1]-p[-2])*reach
        lift = p-np.array([0, 12, -12.])
        p += lift/np.linalg.norm(lift, axis=1)[:, None]*(((-2.2 if thick > .2 else .6) if k < 2 else 1.6)*smooth(t, .05, .4))[:, None]
        c.lock(curve(p), width*split*(1 if k < 2 else .5), thick=thick, tip=tip+.08, root=root, shade=shade+r.uniform(-.07, .07), n=n, swing=swing, wave=wave, soft=soft, core=core)


def flip(points):
    return [(-x, y, z) for x, y, z in points]


# name: (points, width). Combed from the part above the viewer's left brow.
MAN = dict(
    crown_r=([(-26, 112, 0), (-14, 134, 4), (4, 145, 6), (29, 138, 6), (50, 124, 0), (66, 111, -12)], 38),
    top_r=([(-26, 111, 18), (-7, 133, 32), (24, 131, 38), (49, 115, 32), (70, 103, 16), (86, 104, 0)], 42),
    sweep_r=([(-24, 105, 42), (-10, 120, 60), (11, 120, 68), (36, 106, 62), (62, 89, 44), (90, 82, 16)], 42),
    wing_r=([(-22, 99, 60), (-7, 109, 84), (11, 102, 95), (26, 86, 92), (46, 72, 76), (77, 65, 40)], 36),
    comma=([(-19, 95, 70), (-8, 103, 98), (5, 95, 115), (11, 68, 121), (9, 43, 117), (2, 26, 110), (-10, 14, 104)], 25),
    comma_b=([(-17, 96, 74), (0, 101, 102), (13, 84, 114), (17, 55, 118), (13, 29, 112), (3, 7, 105)], 19),
    fringe_a=([(-15, 97, 74), (9, 98, 98), (24, 70, 107), (33, 45, 103), (41, 23, 95)], 25),
    fringe_b=([(-10, 98, 76), (20, 94, 96), (37, 67, 98), (51, 38, 87), (65, 12, 72)], 30),
    fringe_c=([(-2, 100, 74), (26, 93, 88), (50, 68, 80), (72, 46, 60), (97, 36, 30)], 36),
    side_r=([(8, 112, 50), (45, 106, 46), (76, 80, 32), (97, 54, 8), (112, 39, -14)], 40),
    side_low=([(34, 92, 66), (62, 62, 56), (80, 32, 36), (92, 12, 12), (95, -4, 2)], 36),
    crown_l=([(-22, 114, 0), (-42, 127, -8), (-66, 121, -18), (-92, 105, -34)], 36),
    top_l=([(-23, 111, 28), (-52, 116, 16), (-79, 102, -4), (-103, 83, -28), (-121, 74, -48)], 42),
    sweep_l=([(-22, 101, 54), (-50, 100, 46), (-71, 80, 34), (-88, 55, 18), (-109, 37, -4)], 38),
    curtain_l=([(-21, 95, 66), (-43, 94, 70), (-60, 67, 60), (-71, 40, 48), (-80, 12, 34)], 32),
    curtain_m=([(-20, 93, 74), (-40, 89, 82), (-53, 67, 77), (-60, 40, 68), (-67, 13, 58)], 27),
    curtain_i=([(-18, 90, 80), (-33, 88, 92), (-43, 67, 92), (-47, 43, 90), (-41, 25, 91)], 19),
)
SIDES = [       # traced on the profile, used on both sides
    ([(-22, 108, 40), (-58, 96, 40), (-83, 62, 20), (-97, 28, -8), (-107, 5, -40)], 40),
    ([(-20, 112, 14), (-54, 114, 2), (-88, 88, -22), (-101, 50, -50), (-101, 4, -78)], 44),
    ([(-12, 128, -16), (-46, 124, -32), (-80, 92, -54), (-90, 50, -80), (-77, 4, -112)], 44),
    ([(-8, 129, -20), (-34, 128, -52), (-54, 100, -94), (-52, 56, -122), (-37, 6, -139)], 44),
    ([(-80, 36, -30), (-90, 6, -46), (-80, -40, -56), (-66, -80, -54), (-59, -104, -50)], 34),
    ([(-74, 40, -72), (-70, 6, -90), (-58, -34, -92), (-46, -74, -80), (-39, -106, -70)], 38),
    ([(-48, 60, -112), (-42, 18, -128), (-34, -24, -118), (-26, -64, -98), (-20, -102, -80)], 38),
    ([(-54, 66, 60), (-64, 32, 48), (-68, 2, 38), (-68, -22, 30), (-65, -42, 26)], 18),
    ([(-60, 62, 46), (-70, 28, 34), (-73, 2, 27), (-72, -16, 22)], 16),
    ([(-68, 60, 10), (-82, 28, -2), (-86, 4, -14), (-86, -14, -28)], 26),
]
BACK = [
    ([(6, 134, 0), (7, 139, -26), (8, 122, -72), (8, 86, -114), (4, 32, -142)], 46),
    ([(-14, 128, -14), (-14, 134, -34), (-16, 116, -78), (-15, 80, -118), (-9, 28, -142)], 42),
    ([(26, 128, -10), (30, 128, -38), (34, 108, -82), (32, 70, -118), (22, 22, -139)], 42),
    ([(0, 46, -126), (0, 4, -134), (0, -40, -116), (0, -92, -86)], 42),
    ([(9, -18, -122), (11, -54, -106), (9, -94, -84), (7, -116, -74)], 30),
    ([(-11, -18, -122), (-13, -56, -104), (-11, -98, -80), (-9, -119, -72)], 30),
]


def man(c):
    from coiffure import hairline
    # The game looks along the other axis: what the sheet shows on the right is -x.
    c.cap(hairline(front=36, temple=29))
    r = c.rng
    for p, w in BACK:
        bundle(c, flip(p), w, fan=8, shade=-.05, thick=.26, soft=.60)
    for p, w in SIDES:
        thick = .24 if w > 36 else .32
        bundle(c, p, w, fan=7, shade=-.03, thick=thick, soft=.58)
        q = [(x+r.uniform(-3, 3), y+r.uniform(-5, 5), z+r.uniform(-4, 4)) for x, y, z in flip(p)]
        bundle(c, q, w, fan=7, shade=-.03, thick=thick, soft=.58)
    for k, (name, (p, w)) in enumerate(MAN.items()):
        loose = name.startswith(('comma', 'fringe', 'curtain'))
        bundle(c, flip(p), w, fan=4 if loose else 7, shade=.03*(k % 3-1), under=name not in ('comma', 'comma_b', 'curtain_i', 'fringe_a'),
               tip=.55 if loose else .5, thick=.36 if loose else .27, soft=.5 if loose else .56)
    # nape thins out into the neck
    for k in range(11):
        a = np.radians(-128-k*10.4)
        x, z = np.sin(a)*52, np.cos(a)*58-20
        c.lock(curve([(x*1.22, -46, z*1.12), (x*1.10, -78, z*1.04), (x*1.0, -110+8*abs(k-5)/5+r.uniform(-5, 5), z)]), r.uniform(15, 20), thick=.25, tip=.6, shade=-.12)
    # stray hairs on the outline
    for p in ([(-34, 112, 8), (-44, 126, 6), (-34, 143, 10), (-10, 150, 12)], [(-36, 112, 0), (-52, 128, -6), (-74, 126, -14), (-88, 112, -22)],
              [(20, 140, 6), (46, 134, 0), (62, 120, -8), (72, 102, -14)]):
        c.lock(curve(flip(p)), 2.4, thick=.5, tip=.8, root=.8, shade=.12)


WOMAN = [       # sweeps from the part or the hairline back to the tie
    ([(-1, 100, 68), (-10, 129, 38), (-14, 138, -8), (-11, 125, -52), (-3, 107, -80)], 38),
    ([(-2, 98, 71), (-24, 125, 44), (-36, 132, -4), (-26, 120, -52), (-6, 105, -81)], 43),
    ([(-3, 96, 73), (-37, 116, 48), (-57, 121, 0), (-44, 110, -52), (-9, 101, -82)], 45),
    ([(-5, 94, 75), (-47, 104, 53), (-75, 105, 0), (-60, 95, -52), (-12, 96, -84)], 46),
    ([(-7, 92, 77), (-55, 91, 56), (-88, 85, 0), (-73, 79, -53), (-15, 90, -87)], 47),
    ([(-9, 91, 78), (-60, 78, 58), (-96, 66, 0), (-82, 64, -55), (-18, 83, -90)], 47),
    ([(-12, 89, 80), (-63, 64, 60), (-101, 46, 2), (-88, 48, -56), (-22, 74, -92)], 46),
    ([(-15, 87, 81), (-63, 50, 61), (-101, 26, 6), (-90, 31, -54), (-27, 64, -94)], 43),
    ([(-19, 85, 81), (-62, 38, 62), (-96, 9, 12), (-89, 14, -46), (-32, 52, -95)], 38),
]
WOMAN_BACK = [   # roots start under the skin of the nape
    ([(-56, -14, -22), (-76, -8, -42), (-70, 22, -78), (-28, 66, -96)], 34),
    ([(-48, -44, -28), (-62, -34, -56), (-56, 10, -92), (-20, 62, -99)], 36),
    ([(-34, -62, -34), (-44, -52, -70), (-38, 2, -103), (-13, 62, -101)], 36),
    ([(-14, -66, -38), (-18, -56, -78), (-15, 2, -109), (-5, 64, -103)], 36),
]
STRAND = [(-5, 92, 82), (-34, 77, 84), (-49, 46, 74), (-57, 8, 58), (-71, -22, 34), (-88, -45, 16), (-93, -70, 13), (-79, -94, 22)]
STRAND_B = [(-6, 91, 82), (-32, 80, 86), (-45, 50, 80), (-53, 14, 66), (-64, -14, 48), (-76, -42, 34), (-78, -66, 30), (-70, -84, 34)]


def woman(c):
    from coiffure import hairline, band
    r = c.rng
    c.cap(hairline(front=41, temple=34, burn=-8, nape=-46))
    hold = ((0, .8, 1), (0, 0, .15))
    for s in (1, -1):
        turn = (lambda p: p) if s > 0 else flip
        order = sorted(range(len(WOMAN)), key=lambda k: k % 2)
        for k in order:     # every second lock lies on top of its neighbours
            p, w = WOMAN[k]
            q = np.array(p, float)
            d = q-np.array([0, 12, -12.])
            q += d/np.linalg.norm(d, axis=1)[:, None]*np.array([0, 1, 1, 1, .3])[:, None]*(3.6 if k % 2 else 0)
            q = [tuple(v) for v in q]
            w = w*(.80 if k % 2 else 1.)
            bundle(c, turn(q), w, fan=2, split=.34, shade=(-.05, .05, -.02, .02)[k % 4], tip=.30, root=.26, thick=.15 if k % 2 else .10, under=False, soft=.56, parts=4 if k % 2 else 1)
        for p, w in WOMAN_BACK:
            bundle(c, turn(p), w+8, fan=-2, split=.45, shade=-.06, tip=.30, root=.30, thick=.12, soft=.62)
        fall = ((0, .45, 1), (0, 0, .45))
        c.lock(curve(turn(STRAND)), 13, thick=.40, tip=.62, root=.8, shade=.04, n=24, swing=fall)
        c.lock(curve(turn([(x*.985, y-2, z+3) for x, y, z in STRAND[:-1]]+[(-86, -96, 14)])), 7, thick=.4, tip=.7, root=.8, shade=.10, n=24, swing=fall)
        c.lock(curve(turn(STRAND_B)), 8, thick=.40, tip=.66, root=.8, shade=-.02, n=22, swing=fall)
        # fine hairs at the temple and the nape
        c.lock(curve(turn([(-58, 34, 58), (-67, 14, 44), (-70, -8, 34), (-69, -26, 32)])), 6, thick=.3, tip=.75, shade=-.05)
    # crown hair closes over the part behind the forehead
    for x, w in ((0, 32), (-12, 26), (12, 26)):
        bundle(c, [(x*.3, 112, 56), (x, 134, 22), (x*1.2, 137, -16), (x, 122, -56), (x*.4, 106, -82)], w+10, fan=-2, shade=.02, tip=.3, root=.26, thick=.11, soft=.62)
    band(c, (0, .101, -.086), (0, .35, -1), radius=.0150, tone=0x4b3532)
    # ponytail: sheath along the traced contour, core inside, tips in tiers
    spine = np.array([(0, 101, -82), (0, 110, -103), (-1, 93, -127), (-2, 46, -137), (-3, -8, -131), (-4, -64, -122), (-6, -120, -123), (-8, -172, -121), (-9, -206, -112)], float)
    size = np.array([10, 18, 26, 32, 33, 35, 36, 27, 11.])
    sway = ((0, .12, .6, 1), (.04, .25, .8, 1))
    core = spine/1000
    for ring, (count, scale, width) in enumerate(((8, .55, 34), (10, .92, 33))):
        for i in range(count):
            a = 2*np.pi*(i+.5*ring)/count+.2
            q = spine.copy()
            q[:, 0] += np.sin(a)*size*scale*.90
            q[:, 2] += np.cos(a)*size*scale
            q[:2, 1] += np.array([.75, .4])*np.cos(a)*size[:2]*scale
            cut = r.uniform(-24, 14)-10*(ring == 0)
            q[-1] += [np.sin(a)*7, cut, np.cos(a)*7]
            q[-2, 1] += cut*.5
            bundle(c, [tuple(v) for v in q], width, fan=8, split=.46, shade=r.uniform(-.07, .07)-.10*(1-ring), root=.85, tip=.34, thick=.20, n=26, swing=sway, under=False,
                   parts=3+ring, wave=2.2, soft=.45, core=core)
