"""Solve the keyframe poses used in src/scripts/field3d.ts by inverse kinematics on the real chains.

Run: python3 scripts/robots/solve_poses.py   (needs numpy + scipy)
SO-101: numpy forward kinematics of the MJCF body tree; tip = the MJCF `gripperframe` site.
YAM: forward kinematics of the URDF joint tree; tip = mean of the outermost 10% of finger-mesh points.
Each solve fixes the shoulder pan and finds the three pitch joints that put the tip on a target
point with the gripper pointing straight down (where `down=True`).
Checked against three.js: the GLB rig puts both tips within 1 mm of these numbers.
"""
import math
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from scipy.optimize import minimize

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import read_stl  # noqa: E402

HOME = Path.home()
SO101 = HOME / 'phi-studio/simulation/model/so101_new_calib.xml'
YAM = HOME / 'robocurve/work/yamsrc/yam_arena/assets/yam/yam.urdf'


def quat(q):
    w, x, y, z = np.asarray(q) / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def axis_angle(a, t):
    a = np.asarray(a, float) / np.linalg.norm(a)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + math.sin(t) * K + (1 - math.cos(t)) * K @ K


def rpy(r, p, y):
    return axis_angle([0, 0, 1], y) @ axis_angle([0, 1, 0], p) @ axis_angle([1, 0, 0], r)


# ── SO-101 (MJCF) ──
def so101_chain():
    root = ET.parse(SO101).getroot()
    chain = []

    def walk(b):
        j = b.find('joint')
        chain.append((b.get('name'), np.array(list(map(float, b.get('pos', '0 0 0').split()))),
                      np.array(list(map(float, b.get('quat', '1 0 0 0').split()))),
                      (j.get('name'), list(map(float, j.get('axis', '0 0 1').split()))) if j is not None else None))
        for c in b.findall('body'):
            if c.get('name') != 'moving_jaw_so101_v1':
                walk(c)
    walk(root.find('worldbody').find('body'))
    return chain


CHAIN = so101_chain()
SITE = np.array([-0.0079, -0.000218121, -0.0981274])  # gripperframe


def so101_fk(q):
    R, p, out = np.eye(3), np.zeros(3), {}
    for name, pos, qu, j in CHAIN:
        p = p + R @ pos
        R = R @ quat(qu)
        if j:
            R = R @ axis_angle(j[1], q.get(j[0], 0))
        out[name] = p.copy()
        if name == 'gripper':
            out['tip'] = p + R @ SITE
    return out


def so101_solve(target, down=True):
    names = ['shoulder_lift', 'elbow_flex', 'wrist_flex']

    def f(x):
        o = so101_fk(dict(zip(names, x)))
        e = np.sum((o['tip'] - target) ** 2) * 1e4
        if down:
            d = o['tip'] - o['gripper']
            e += (d[2] / np.linalg.norm(d) + 1) ** 2 * 20
        return e + max(0, 0.03 - o['wrist'][2]) ** 2 * 1e5
    best = min((minimize(f, s, method='L-BFGS-B', bounds=[(-1.74, 1.74), (-1.69, 1.69), (-1.65, 1.65)])
                for s in [(0.3, 0.3, 0.8), (0, 0, 0), (0.8, -0.5, 1), (-0.5, 1, 1)]), key=lambda r: r.fun)
    return dict(zip(names, np.round(best.x, 3))), round(float(best.fun), 4)


# ── YAM (URDF) ──
UR = ET.parse(YAM).getroot()
JOINTS = {j.find('child').get('link'): j for j in UR.findall('joint')}
LINKS = {l.get('name'): l for l in UR.findall('link')}


def yam_T(link, q):
    if link not in JOINTS:
        return np.eye(3), np.zeros(3)
    j = JOINTS[link]
    R, p = yam_T(j.find('parent').get('link'), q)
    o = j.find('origin')
    p = p + R @ np.array(list(map(float, o.get('xyz').split())))
    R = R @ rpy(*map(float, o.get('rpy').split()))
    ax = np.array(list(map(float, j.find('axis').get('xyz').split())))
    v = q.get(j.get('name'), 0)
    if j.get('type') == 'prismatic':
        p = p + R @ (ax * v)
    else:
        R = R @ axis_angle(ax, v)
    return R, p


def finger_points(link):
    v = LINKS[link].find('visual')
    o = v.find('origin')
    pos, _ = read_stl(YAM.parent / v.find('geometry/mesh').get('filename'))
    return (rpy(*map(float, o.get('rpy').split())) @ pos.T.astype(float)).T + np.array(list(map(float, o.get('xyz').split())))


FINGERS = {l: finger_points(l) for l in ('tip_left', 'tip_right')}


def yam_tip(q):
    pts = np.vstack([(lambda R, p: (R @ P.T).T + p)(*yam_T(l, q)) for l, P in FINGERS.items()])
    _, pg = yam_T('gripper', q)
    d = pts.mean(0) - pg
    d /= np.linalg.norm(d)
    s = (pts - pg) @ d
    return pts[s > np.quantile(s, 0.9)].mean(0), d


def yam_solve(target):
    names = ['joint2', 'joint3', 'joint4']

    def f(x):
        t, d = yam_tip(dict(zip(names, x)))
        return np.sum((t - target) ** 2) * 1e4 + (d[2] + 1) ** 2 * 20
    best = min((minimize(f, s, method='Powell', bounds=[(0, 3.6), (0, 3.1), (-1.69, 1.57)])
                for s in [(1.6, 1.1, -1), (1, 1, 0), (1.5, 1.5, 0.5)]), key=lambda r: r.fun)
    return dict(zip(names, np.round(best.x, 3))), round(float(best.fun), 4)


def gear_phase(R=0.031, d=0.058, teeth=12):
    """Phase offset (deg) for the side gears in field3d.ts: the one whose outline never enters the
    centre gear's outline over a turn. Shapes and transforms mirror gearGeom + rotation.y in three.js."""
    TAU = 2 * math.pi
    n = teeth * 4
    pts = []
    for i in range(n):
        a0, a1 = i / n * TAU, (i + 1) / n * TAU
        r0 = R if i % 4 in (1, 2) else R * 0.82
        r1 = R if (i + 1) % 4 in (1, 2) else R * 0.82
        for u in np.linspace(0, 1, 6, endpoint=False):
            a, r = a0 + (a1 - a0) * u, r0 + (r1 - r0) * u
            pts.append((math.cos(a) * r, math.sin(a) * r))
    O = np.array(pts)

    def world(phi, cx):  # rotateX(-pi/2) sends shape y to world -z, then rotation.y = phi
        x, z = O[:, 0], -O[:, 1]
        return np.c_[x * math.cos(phi) + z * math.sin(phi) + cx, -x * math.sin(phi) + z * math.cos(phi)]

    def inside(poly, p):
        x, y = p[:, :1], p[:, 1:]
        x1, y1, x2, y2 = poly[None, :, 0], poly[None, :, 1], np.roll(poly[:, 0], -1)[None], np.roll(poly[:, 1], -1)[None]
        return (((y1 > y) != (y2 > y)) & (x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-15) + x1)).sum(1) % 2 == 1

    def worst(off):
        return max(inside(world(s, 0), world(-s + off, side * d)).mean()
                   for s in np.radians(np.arange(0, 30, 1.5)) for side in (-1, 1))
    scores = [(worst(math.radians(o)), o) for o in np.arange(0, 30, 0.5)]
    best = min(w for w, _ in scores)
    window = [o for w, o in scores if w == best]
    return best, float(np.mean(window))  # centre of the clean window, for the most clearance


if __name__ == '__main__':
    with np.errstate(all='ignore'):
        print('SO-101, tip targets in base frame (m, Z up)')
        for t, dn in [((0.22, 0, 0.08), True), ((0.22, 0, 0.015), True), ((0.21, 0, 0.15), False)]:
            print(' ', t, so101_solve(np.array(t), dn))
        print('YAM, fingertip targets in base frame (m, Z up)')
        for t in [(0.28, 0, 0.06), (0.28, 0, 0.012), (0.28, 0, 0.14), (0.247, 0, 0.13), (0.247, 0, 0.022)]:
            print(' ', t, yam_solve(np.array(t)))
        print('gear phase (overlap fraction, deg) at 5.8 cm:', gear_phase())
