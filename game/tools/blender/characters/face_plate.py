"""Skin colour of the design sheet as one clean half face.

The front view on TOON.png is unrolled into millimetres (origin on the centre
line at the height of the irises), freed from the strands of hair that cross it
and mirrored by the sampler. Everything stays inside the repository."""
from pathlib import Path
import numpy as np
import cv2
from likeness import SHEET

SOURCE = Path(__file__).resolve().parents[3]/'art/characters/references/TOON.png'
CENTRE = {'M': (477.5, 232.5), 'F': (475., 708.)}
RES = 8                                     # texels per millimetre
XMAX, TOP, LOW = 80, 92, -116               # extent in millimetres


def smooth(x, a, b):
    t = np.clip((np.asarray(x, float)-a)/(b-a), 0, 1)
    return t*t*(3-2*t)


def _half(sheet, sex, side):
    """One side of the face, mirrored to positive x."""
    mm, (cx, cy) = SHEET[sex]['mm'], CENTRE[sex]
    w, h = XMAX*RES, (TOP-LOW)*RES
    x, y = np.meshgrid((np.arange(w)+.5)/RES, TOP-(np.arange(h)+.5)/RES)
    k = 4
    u = (cx+side*x/mm+.5)*k-.5
    v = (cy-y/mm+.5)*k-.5
    big = cv2.resize(sheet, None, fx=k, fy=k, interpolation=cv2.INTER_LANCZOS4)
    big = cv2.addWeighted(big, 1.35, cv2.GaussianBlur(big, (0, 0), 3.2), -.35, 0)
    return cv2.remap(big, u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR), x, y


def _area(points, feather):
    """Soft polygon in millimetres."""
    m = np.zeros(((TOP-LOW)*RES, XMAX*RES), np.uint8)
    q = np.array([[a*RES, (TOP-b)*RES] for a, b in points])
    cv2.fillPoly(m, [np.round(q*16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    return cv2.GaussianBlur(m, (0, 0), feather*RES)/255.


# Outline of the brow behind the strands of hair, front to tail along the top
# and back along the bottom, and the tapered end of the upper lash line.
BROW = {'M': [(30, 29.0), (38, 29.4), (46, 28.8), (53, 26.6), (59, 22.6), (63.5, 17.6), (58, 18.9), (52, 20.2), (45, 20.6), (38, 20.2), (30, 19.6)],
        'F': [(34, 31.2), (40, 31.8), (46, 31.2), (52, 29.2), (57, 25.6), (60, 21.8), (55, 24.0), (50, 25.5), (44, 25.9), (38, 25.4), (34, 25.0)]}
WINGTIP = [(46, 9.6), (50, 7.6), (54, 5.0), (58.4, 3.4), (56, 1.9), (53.5, .7), (50.6, 1.0), (49, 3.4)]


def plate(sex):
    """RGB image (origin top left, RES texels per mm) of the clean right half."""
    sheet = cv2.imread(str(SOURCE))
    right, x, y = _half(sheet, sex, 1)
    left, _, _ = _half(sheet, sex, -1)
    right, left = right.astype(float), left.astype(float)
    man = sex == 'M'
    # Each feature comes from the side that shows it without hair: brow and
    # forehead from one half, the cheek without the rim light from the other.
    # The two halves are lit differently, so the nose takes the mean of both.
    pick = smooth(y, 11, 15) if man else smooth(y, 15, 20)*(1-smooth(x, 44, 50))
    even = np.maximum((1-smooth(x, 15, 27))*smooth(y, -57, -50)*.5, .5*(1-smooth(x, 0, 4)))
    k = np.maximum(pick, even)[..., None]
    im = right*(1-k)+left*k
    tap = im.copy()
    at = lambda a, b: tap[int((TOP-b)*RES)-10:int((TOP-b)*RES)+10, int(a*RES)-10:int(a*RES)+10].mean((0, 1))

    def fill(mask, colour):
        nonlocal im
        m = np.clip(mask, 0, 1)[..., None]
        im = im*(1-m)+np.asarray(colour)*m
    fore = at(24, 36) if man else at(14, 44)
    lid = at(33, 15.5) if man else at(42, 21)
    outer = at(54, -20) if man else at(50, -16)
    if man:         # strands across the lid, the temple and the bridge
        fill(_area([(43, 13.4), (49, 12.8), (54, 10.4), (58, 6.2), (90, 6), (90, 60), (43, 60)], .8), lid*.75+fore*.25)
        fill(_area([(-9, 9), (4, 9.4), (11.5, 15.5), (12.5, 40), (-9, 40)], 1.0), at(6, 4)*.45+fore*.55)
        fill(smooth(x, 57, 63)*smooth(y, -9, 7), lid*.45+outer*.55)
        fill(smooth(x, 64, 66)*smooth(y, -22, -14), lid*.3+outer*.7)
    else:
        fill(_area([(45.6, 40), (47.6, 24), (50.6, 13.5), (54.4, 5.4), (90, 5), (90, 40)], .7), lid*.8+fore*.2)
        fill(_area([(54.6, 7), (53, -1), (54, -8), (56.6, -20), (59, -50), (90, -50), (90, 7)], .9), outer)
        fill(smooth(x, 54, 62)*smooth(y, -14, 12), lid*.5+outer*.5)
    ramp = smooth(x, 22, 62)[..., None]
    tone = fore*(1-ramp)+(.45*lid+.55*fore)*ramp
    edge = np.interp(x, [0, 8, 14, 22, 32, 44, 52, 59, 66, 80], [19, 23, 27, 31.4, 31.6, 31.2, 29.6, 25.4, 20, 14] if man else [24, 26, 29, 33, 34, 34, 31.6, 27.4, 23, 18])
    # The woman's open forehead is kept as painted up to the hair.
    open_ = 0 if man else 1-smooth(np.hypot(x/43, (y-44)/30), .55, 1)
    fill(smooth(y-edge, -2.2, 2.2)*(1-open_), tone)
    # brows, with hair direction in the part that is drawn
    ink = at(33, 24) if man else at(38, 28.5)
    grain = np.random.default_rng(4).normal(size=(y.shape[0], y.shape[1]//2))
    grain = cv2.GaussianBlur(cv2.resize(grain, (y.shape[1], y.shape[0])), (0, 0), 7, sigmaY=1.1)
    grain = cv2.warpAffine(grain/grain.std(), np.array([[1, 0, 0], [.32, 1, -80.]]), (y.shape[1], y.shape[0]), borderMode=cv2.BORDER_REFLECT)
    own = smooth(x, 34, 40) if man else smooth(x, 41, 47)
    shape = _area(BROW[sex], .32)*(1-.75*smooth(x, 52, 64))
    fill(np.clip(shape*(.94+.045*grain), 0, 1)*own, ink)
    if man:         # two strands also cross the visible part of the brow
        over = _area([(36.5, 21), (41.5, 29), (45, 29), (41, 20.4)], .5)*shape
        fill(over, ink)
    else:
        fill(_area(WINGTIP, .22), (30, 38, 52))
    # the outline of the cheek and the background behind it never reach the skin
    side = np.array(SHEET[sex]['side'], float)*SHEET[sex]['mm']
    rim = np.interp(y, side[::-1, 1], side[::-1, 0])
    low = smooth(-y, 26, 62)[..., None]
    cheek = outer*(1-low)+at(46, -58)*low
    fill(np.clip(1-(rim-2.5-x)/6, 0, 1)*(1-smooth(y, -14, 2)), cheek)
    chin = np.interp(x, side[::-1, 0], side[::-1, 1], right=-60)
    under = at(16, -88 if man else -84)
    mix = smooth(x, 20, 46)[..., None]
    fill(1-smooth(y-chin, 2.0, 6.0), under*(1-mix)+at(46, -58)*mix)
    return np.clip(im, 0, 255)[..., ::-1]


class Sampler:
    def __init__(self, sex):
        self.im = plate(sex).astype(np.float32)

    def __call__(self, x, y):
        """Colour at front view positions in millimetres."""
        u, v = np.abs(x)*RES-.5, (TOP-np.asarray(y))*RES-.5
        n = len(u)
        w = 8192
        pad = (-n) % w
        U, V = (np.pad(a.astype(np.float32), (0, pad)).reshape(-1, w) for a in (u, v))
        return cv2.remap(self.im, U, V, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(-1, 3)[:n]
