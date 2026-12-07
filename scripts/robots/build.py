"""Convert robot descriptions (MJCF for SO-101, URDF for YAM) plus their STL meshes into
glTF binaries with the real kinematic tree, so the site can drive the joints in three.js.

Run: python3 scripts/robots/build.py  (then scripts/robots/pack.sh simplifies them)
WHY: the browser needs one file per robot whose node hierarchy matches the joint tree. Each
moving body becomes a node named after its joint, with the joint axis and type in `extras`.
Frames are Z-up (robotics); the root node rotates them to glTF's Y-up.
Sources: SO-101 CAD by TheRobotStudio (Apache-2.0) via phi-studio; YAM CAD by I2RT (MIT).
"""
import json
import math
import struct
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np

HOME = Path.home()
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent / 'raw'


def read_stl(path: Path):
    data = path.read_bytes()
    n = struct.unpack_from('<I', data, 80)[0]
    if 84 + n * 50 == len(data):
        rec = np.frombuffer(data, dtype=np.dtype([('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]), count=n, offset=84)
        tri = rec['v'].reshape(-1, 3).astype(np.float64)
    else:  # ASCII
        vs = [list(map(float, l.split()[1:4])) for l in data.decode().splitlines() if l.strip().startswith('vertex')]
        tri = np.array(vs, dtype=np.float64)
    # weld identical positions so gltfpack can simplify an indexed mesh
    key = np.round(tri, 7)
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    return uniq.astype(np.float32), inv.astype(np.uint32).reshape(-1)


def quat_wxyz_to_xyzw(q):
    w, x, y, z = q
    n = math.sqrt(w * w + x * x + y * y + z * z) or 1.0
    return [x / n, y / n, z / n, w / n]


def rpy_to_xyzw(r, p, y):
    cr, sr = math.cos(r / 2), math.sin(r / 2)
    cp, sp = math.cos(p / 2), math.sin(p / 2)
    cy, sy = math.cos(y / 2), math.sin(y / 2)
    # URDF: R = Rz(y) Ry(p) Rx(r)
    return [sr * cp * cy - cr * sp * sy, cr * sp * cy + sr * cp * sy, cr * cp * sy - sr * sp * cy, cr * cp * cy + sr * sp * sy]


class Gltf:
    def __init__(self):
        self.nodes, self.meshes, self.materials, self.accessors, self.views = [], [], [], [], []
        self.bin = bytearray()
        self.mesh_cache, self.mat_cache = {}, {}

    def _view(self, arr: np.ndarray, target: int) -> int:
        while len(self.bin) % 4:
            self.bin.append(0)
        off = len(self.bin)
        self.bin += arr.tobytes()
        self.views.append({'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes, 'target': target})
        return len(self.views) - 1

    def material(self, rgba, name):
        k = tuple(round(c, 3) for c in rgba)
        if k not in self.mat_cache:
            self.materials.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': list(k), 'metallicFactor': 0.0, 'roughnessFactor': 0.6}})
            self.mat_cache[k] = len(self.materials) - 1
        return self.mat_cache[k]

    def mesh(self, stl: Path, mat: int):
        k = (str(stl), mat)
        if k in self.mesh_cache:
            return self.mesh_cache[k]
        pos, idx = read_stl(stl)
        pv = self._view(pos, 34962)
        self.accessors.append({'bufferView': pv, 'componentType': 5126, 'count': len(pos), 'type': 'VEC3', 'min': pos.min(0).tolist(), 'max': pos.max(0).tolist()})
        pa = len(self.accessors) - 1
        iv = self._view(idx, 34963)
        self.accessors.append({'bufferView': iv, 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'})
        self.meshes.append({'name': stl.stem, 'primitives': [{'attributes': {'POSITION': pa}, 'indices': len(self.accessors) - 1, 'material': mat}]})
        self.mesh_cache[k] = len(self.meshes) - 1
        return self.mesh_cache[k]

    def node(self, name, t=None, r=None, mesh=None, extras=None):
        n = {'name': name}
        if t is not None and any(abs(v) > 1e-12 for v in t):
            n['translation'] = [float(v) for v in t]
        if r is not None:
            n['rotation'] = [float(v) for v in r]
        if mesh is not None:
            n['mesh'] = mesh
        if extras:
            n['extras'] = extras
        self.nodes.append(n)
        return len(self.nodes) - 1

    def child(self, parent, c):
        self.nodes[parent].setdefault('children', []).append(c)

    def write(self, path: Path, root: int):
        doc = {'asset': {'version': '2.0', 'generator': 'portfolio/scripts/robots/build.py'}, 'scene': 0, 'scenes': [{'nodes': [root]}],
               'nodes': self.nodes, 'meshes': self.meshes, 'materials': self.materials, 'accessors': self.accessors,
               'bufferViews': self.views, 'buffers': [{'byteLength': len(self.bin)}]}
        js = json.dumps(doc, separators=(',', ':')).encode()
        js += b' ' * ((4 - len(js) % 4) % 4)
        while len(self.bin) % 4:
            self.bin.append(0)
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, total))
            f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
            f.write(struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))


Z_UP_TO_Y_UP = [-math.sqrt(0.5), 0.0, 0.0, math.sqrt(0.5)]  # -90 deg about X


def build_mjcf(xml: Path, out: Path):
    tree = ET.parse(xml).getroot()
    assets = xml.parent / tree.find('compiler').get('meshdir', 'assets')
    mats = {m.get('name'): list(map(float, m.get('rgba').split())) for m in tree.iter('material')}
    g = Gltf()
    root = g.node('root', r=Z_UP_TO_Y_UP)

    def walk(body, parent):
        pos = list(map(float, body.get('pos', '0 0 0').split()))
        quat = list(map(float, body.get('quat', '1 0 0 0').split()))
        j = body.find('joint')
        extras = {'joint': j.get('name'), 'type': j.get('type', 'hinge'), 'axis': list(map(float, j.get('axis', '0 0 1').split()))} if j is not None else None
        n = g.node(f"b:{body.get('name')}", pos, quat_wxyz_to_xyzw(quat), extras=extras)
        g.child(parent, n)
        for geom in body.findall('geom'):
            if geom.get('class') != 'visual':
                continue
            mat = g.material(mats.get(geom.get('material'), [0.8, 0.8, 0.8, 1]), geom.get('material', 'm'))
            m = g.mesh(assets / f"{geom.get('mesh')}.stl", mat)
            gp = list(map(float, geom.get('pos', '0 0 0').split()))
            gq = list(map(float, geom.get('quat', '1 0 0 0').split()))
            g.child(n, g.node(f"g:{geom.get('mesh')}", gp, quat_wxyz_to_xyzw(gq), mesh=m))
        for b in body.findall('body'):
            walk(b, n)

    for b in tree.find('worldbody').findall('body'):
        walk(b, root)
    g.write(out, root)


def build_urdf(urdf: Path, out: Path, colors: dict):
    tree = ET.parse(urdf).getroot()
    links = {l.get('name'): l for l in tree.findall('link')}
    joints = tree.findall('joint')
    children = {}
    for j in joints:
        children.setdefault(j.find('parent').get('link'), []).append(j)
    child_links = {j.find('child').get('link') for j in joints}
    base = next(n for n in links if n not in child_links)
    g = Gltf()
    root = g.node('root', r=Z_UP_TO_Y_UP)

    def add_visuals(link_name, n):
        for v in links[link_name].findall('visual'):
            o = v.find('origin')
            xyz = list(map(float, (o.get('xyz') if o is not None else '0 0 0').split()))
            rpy = list(map(float, (o.get('rpy') if o is not None else '0 0 0').split()))
            fn = v.find('geometry/mesh').get('filename')
            mat = g.material(colors.get(link_name, [0.85, 0.85, 0.85, 1]), link_name)
            m = g.mesh(urdf.parent / fn, mat)
            g.child(n, g.node(f'g:{link_name}', xyz, rpy_to_xyzw(*rpy), mesh=m))

    def walk(link_name, n):
        add_visuals(link_name, n)
        for j in children.get(link_name, []):
            o = j.find('origin')
            xyz = list(map(float, o.get('xyz', '0 0 0').split()))
            rpy = list(map(float, o.get('rpy', '0 0 0').split()))
            ax = j.find('axis')
            extras = {'joint': j.get('name'), 'type': j.get('type'), 'axis': list(map(float, (ax.get('xyz') if ax is not None else '1 0 0').split()))}
            c = g.node(f"b:{j.find('child').get('link')}", xyz, rpy_to_xyzw(*rpy), extras=extras)
            g.child(n, c)
            walk(j.find('child').get('link'), c)

    b = g.node(f'b:{base}')
    g.child(root, b)
    walk(base, b)
    g.write(out, root)


if __name__ == '__main__':
    build_mjcf(HOME / 'phi-studio/simulation/model/so101_new_calib.xml', OUT / 'so101.glb')
    white, dark, mid = [0.93, 0.92, 0.9, 1], [0.13, 0.13, 0.14, 1], [0.32, 0.32, 0.34, 1]
    build_urdf(HOME / 'robocurve/work/yamsrc/yam_arena/assets/yam/yam.urdf', OUT / 'yam.glb',
               {'base': dark, 'link1': dark, 'link2': white, 'link3': white, 'link4': mid, 'link5': dark, 'gripper': dark, 'tip_left': mid, 'tip_right': mid})
    for f in sorted(OUT.glob('*.glb')):
        print(f, f.stat().st_size)
