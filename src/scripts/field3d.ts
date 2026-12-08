// 3D field: real robot CAD (SO-101 via MJCF, I2RT YAM via URDF, converted by scripts/robots)
// standing on a stippled ground, driven joint by joint. Plus a car with diffusion trajectories.
// WHY: the robots are the actual models Parv works with; motions are scripted keyframes posed by
// offline IK on the real chains (schematic motion), not recorded policy rollouts.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Exhibit3D = 'car' | 'so101' | 'yam';
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const smooth = (p: number) => p * p * (3 - 2 * p);
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

function css(name: string, d: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || d;
}

// keyframe track over named channels, loops on p in [0,1]
type Key = { p: number; [k: string]: number };
function track(keys: Key[], p: number): Record<string, number> {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1].p) i++;
  const a = keys[i], b = keys[i + 1];
  const u = ease(clamp((p - a.p) / Math.max(1e-6, b.p - a.p), 0, 1));
  const o: Record<string, number> = {};
  for (const k in a) if (k !== 'p') o[k] = a[k] + ((b[k] ?? a[k]) - a[k]) * u;
  return o;
}

// ── model loading + rigging ──
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Group>>();
function load(url: string): Promise<THREE.Group> {
  if (!cache.has(url)) {
    cache.set(url, loader.loadAsync(url).then((g) => {
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const src = m.material as THREE.MeshStandardMaterial;
        m.geometry = toCreasedNormals(m.geometry, 0.6);
        m.geometry.userData.cached = true;
        m.material = new THREE.MeshStandardMaterial({ color: src.color.clone(), roughness: 0.55, metalness: 0.05 });
        m.castShadow = true;
        m.receiveShadow = true;
      });
      return g.scene;
    }).catch((e) => { cache.delete(url); throw e; }));
  }
  return cache.get(url)!;
}

type Joint = { node: THREE.Object3D; rest: THREE.Quaternion; restPos: THREE.Vector3; axis: THREE.Vector3; type: string };
class Rig {
  root: THREE.Object3D;
  joints: Record<string, Joint> = {};
  private q = new THREE.Quaternion();
  constructor(root: THREE.Object3D) {
    this.root = root;
    // WHY: clone(true) shares materials with the cached model; per-rig copies keep hover dimming local.
    root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.material = (m.material as THREE.Material).clone(); });
    root.traverse((o) => {
      const j = o.userData?.joint as string | undefined;
      if (!j) return;
      const ax = o.userData.axis as number[];
      this.joints[j] = { node: o, rest: o.quaternion.clone(), restPos: o.position.clone(), axis: new THREE.Vector3(ax[0], ax[1], ax[2]).normalize(), type: o.userData.type };
    });
  }
  set(name: string, v: number) {
    const j = this.joints[name];
    if (!j) return;
    if (j.type === 'prismatic' || j.type === 'slide') j.node.position.copy(j.restPos).addScaledVector(j.axis, v);
    else j.node.quaternion.copy(j.rest).multiply(this.q.setFromAxisAngle(j.axis, v));
  }
  pose(vals: Record<string, number>) { for (const k in vals) this.set(k, vals[k]); }
  // WHY: GLTFLoader sanitises node names (PropertyBinding drops ':'), so 'b:gripper' loads as 'bgripper'.
  node(bodyName: string) { return this.root.getObjectByName(`b${bodyName}`) ?? this.root.getObjectByName(`b:${bodyName}`) ?? null; }
}

// ── exhibits ──
// clear: flat parts on the ground (group-local x, z, radius) where grass must not poke through
interface Ex { group: THREE.Group; update(t: number): void; anchor: THREE.Vector3; dim?: number; recolor?: () => void; clear?: Array<[number, number, number]>; sway?: number; view?: number }

// World position of a point fixed in a body frame, expressed in `space`.
function tipIn(space: THREE.Object3D, marker: THREE.Object3D, out: THREE.Vector3) {
  space.updateMatrixWorld(true);
  marker.getWorldPosition(out);
  return space.worldToLocal(out);
}

// WHY: joint angles below come from IK on the real kinematic chains (numpy FK of the MJCF / URDF,
// solved offline with scipy), so the fingertips meet the parts instead of hovering near them.
async function so101Pair(): Promise<Ex> {
  const src = await load('/robots/so101.glb');
  const group = new THREE.Group();
  const cubeMat = new THREE.MeshStandardMaterial({ color: css('--accent', '#c97a06'), roughness: 0.5 });
  // rest: folded like LeRobot's rest pose (FK: tip 20.5 cm out, 4.6 cm up, pointing 45 deg down)
  const R = { shoulder_pan: 0, shoulder_lift: -1.65, elbow_flex: 1.55, wrist_flex: 0.8, wrist_roll: 0, gripper: 0.05 };
  const pre = { shoulder_lift: -0.152, elbow_flex: 0.137, wrist_flex: 1.503 }; // tip 22 cm out, 8 cm up
  const grasp = { shoulder_lift: -0.046, elbow_flex: 0.513, wrist_flex: 1.023 }; // tip at cube centre
  const lift = { shoulder_lift: -0.539, elbow_flex: 0.029, wrist_flex: 1.65 }; // tip 15 cm up
  const PAN = 0.5, OPEN = 1.1, SHUT = 0.32;
  const keys = (pan: number): Key[] => [
    { p: 0, ...R },
    { p: 0.14, ...R, shoulder_pan: pan, ...pre, gripper: OPEN },
    { p: 0.24, ...R, shoulder_pan: pan, ...grasp, gripper: OPEN },
    { p: 0.3, ...R, shoulder_pan: pan, ...grasp, gripper: SHUT },
    { p: 0.44, ...R, shoulder_pan: pan * 0.4, ...lift, wrist_roll: 0.9, gripper: SHUT },
    { p: 0.56, ...R, shoulder_pan: pan * 0.4, ...lift, wrist_roll: -0.5, gripper: SHUT },
    { p: 0.68, ...R, shoulder_pan: pan, ...grasp, gripper: SHUT },
    { p: 0.73, ...R, shoulder_pan: pan, ...grasp, gripper: OPEN },
    { p: 0.82, ...R, shoulder_pan: pan, ...pre, gripper: OPEN },
    { p: 1, ...R }
  ];
  const arms = [-1, 1].map((side) => {
    const r = new Rig(src.clone(true));
    // MJCF arms reach along base +x; face the two bases toward each other, 48 cm apart.
    r.root.position.set(side * 0.24, 0, 0);
    r.root.rotation.y = side < 0 ? 0 : Math.PI;
    group.add(r.root);
    const tip = new THREE.Object3D();
    tip.position.set(-0.0079, -0.0002, -0.0981); // MJCF gripperframe site
    r.node('gripper')?.add(tip);
    // pan sign chosen so each arm picks on the viewer's side
    const k = keys(side < 0 ? PAN : -PAN);
    r.pose(track(k, 0.24));
    const rest = tipIn(group, tip, new THREE.Vector3());
    // tip orientation at the grasp, so a held cube keeps its resting orientation at pickup
    const q0 = group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(tip.getWorldQuaternion(new THREE.Quaternion())).invert();
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), cubeMat);
    cube.castShadow = true;
    cube.position.copy(rest);
    group.add(cube);
    return { r, tip, k, rest, cube, q0 };
  });
  const wp = new THREE.Vector3(), gq = new THREE.Quaternion(), tq = new THREE.Quaternion();
  return {
    group,
    anchor: new THREE.Vector3(0, 0, 0.1),
    update(t) {
      arms.forEach((a, i) => {
        const p = (((t / 9) + i * 0.5) % 1 + 1) % 1;
        a.r.pose(track(a.k, p));
        if (p > 0.3 && p < 0.73) {
          a.cube.position.copy(tipIn(group, a.tip, wp));
          // the cube turns with the gripper while held
          a.cube.quaternion.copy(group.getWorldQuaternion(gq).invert().multiply(a.tip.getWorldQuaternion(tq))).multiply(a.q0);
        } else { a.cube.position.copy(a.rest); a.cube.quaternion.identity(); }
      });
    },
    recolor() { cubeMat.color.set(css('--accent', '#c97a06')); delete cubeMat.userData.base; },
    clear: arms.map((a) => [a.rest.x, a.rest.z, 0.03] as [number, number, number])
  };
}

function gearGeom(r: number, teeth: number, h: number) {
  const sh = new THREE.Shape();
  const n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, q = i % 4;
    const rr = q === 1 || q === 2 ? r : r * 0.82;
    const pt = [Math.cos(a) * rr, Math.sin(a) * rr] as const;
    i ? sh.lineTo(pt[0], pt[1]) : sh.moveTo(pt[0], pt[1]);
  }
  const hole = new THREE.Path(); hole.absarc(0, 0, r * 0.22, 0, TAU, true); sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); // lie flat, extrude upward
  return g;
}

async function yamPair(): Promise<Ex> {
  const src = await load('/robots/yam.glb');
  const group = new THREE.Group();
  const GR = 0.031, GH = 0.02, TEETH = 12;
  const gearMat = new THREE.MeshStandardMaterial({ color: css('--accent', '#c97a06'), roughness: 0.45 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.008, 0.08), new THREE.MeshStandardMaterial({ color: '#9a968e', roughness: 0.8 }));
  plate.position.set(0, 0.004, 0);
  plate.castShadow = true; plate.receiveShadow = true;
  group.add(plate);
  const mkGear = () => { const m = new THREE.Mesh(gearGeom(GR, TEETH, GH), gearMat); m.castShadow = true; group.add(m); return m; };
  const centre = mkGear();
  centre.position.set(0, 0.008, 0);
  const R = { joint1: 0, joint2: 0, joint3: 0, joint4: 0, joint5: 0, joint6: 0, joint7: 0, joint8: 0 };
  const pick = { pre: { joint2: 1.63, joint3: 1.133, joint4: -1.073 }, at: { joint2: 1.696, joint3: 1.002, joint4: -0.876 }, up: { joint2: 1.603, joint3: 1.425, joint4: -1.394 } }; // 28 cm out
  // WHY: 24.7 cm out puts the gear centres 5.8 cm apart (1.87 R), so the teeth interleave ~4 mm;
  // at 6.2 cm (2 R) they only touched tip to tip. MESH is the phase with zero overlap at every
  // spin angle (scripts/robots/solve_poses.py gear_phase).
  const place = { up: { joint2: 1.474, joint3: 1.261, joint4: -1.356 }, at: { joint2: 1.557, joint3: 0.898, joint4: -0.911 } };
  const MESH = (22.5 * Math.PI) / 180;
  const OPEN = -0.04, HOLD = -0.026;
  const f = (v: number) => ({ joint7: v, joint8: v });
  const keys = (pan: number): Key[] => [
    { p: 0, ...R },
    { p: 0.07, ...R, joint1: pan, ...pick.pre, ...f(OPEN) },
    { p: 0.12, ...R, joint1: pan, ...pick.at, ...f(OPEN) },
    { p: 0.16, ...R, joint1: pan, ...pick.at, ...f(HOLD) },
    { p: 0.22, ...R, joint1: pan, ...pick.up, ...f(HOLD) },
    { p: 0.3, ...R, ...place.up, ...f(HOLD) },
    { p: 0.35, ...R, ...place.at, ...f(HOLD) },
    { p: 0.39, ...R, ...place.at, ...f(OPEN) },
    { p: 0.44, ...R, ...place.up, ...f(OPEN) },
    { p: 0.55, ...R },
    { p: 1, ...R }
  ];
  const arms = [-1, 1].map((side, i) => {
    const r = new Rig(src.clone(true));
    r.root.position.set(side * 0.305, 0, 0); // bases 61 cm apart, as in the Robocurve tasks
    r.root.rotation.y = side < 0 ? 0 : Math.PI;
    group.add(r.root);
    const tip = new THREE.Object3D();
    tip.position.set(0, 0, 0.1433); // fingertip centre in the gripper link frame (from the finger meshes)
    r.node('gripper')?.add(tip);
    const k = keys(side < 0 ? -0.5 : 0.5);
    const at = (p: number) => { r.pose(track(k, p)); const v = tipIn(group, tip, new THREE.Vector3()); v.y = 0; return v; };
    const from = at(0.12), to = at(0.35);
    to.y = 0.008;
    const gear = mkGear();
    gear.position.copy(from);
    return { r, tip, k, from, to, gear, off: i * 0.2 };
  });
  const wp = new THREE.Vector3();
  return {
    group,
    anchor: new THREE.Vector3(0, 0, 0.1),
    update(t) {
      const P = (t / 12) % 1;
      let spin = 0;
      arms.forEach((a) => {
        const pl = P - a.off; // < 0: this arm has not started its pick yet
        a.r.pose(track(a.k, pl < 0 ? pl + 1 : pl));
        // reset: the seated gear shrinks away and a fresh one grows at the pick spot (no sliding back)
        a.gear.scale.setScalar(1);
        if (P > 0.92) {
          const u = (P - 0.92) / 0.08;
          a.gear.position.copy(u < 0.5 ? a.to : a.from);
          a.gear.scale.setScalar(Math.max(0.001, smooth(Math.abs(1 - 2 * u))));
        } else if (pl > 0.16 && pl < 0.39) { tipIn(group, a.tip, wp); a.gear.position.set(wp.x, wp.y - GH / 2, wp.z); }
        else if (pl >= 0.39) a.gear.position.copy(a.to);
        else a.gear.position.copy(a.from);
      });
      // both gears seated: the train turns, neighbours counter-rotate, offset half a tooth to mesh
      // WHY: scale the turn so it ends on a whole number of teeth (pi = 6 teeth at 12), so the
      // reset at P = 0.92 does not visibly snap the centre gear.
      if (P > 0.6 && P < 0.92) spin = smooth(clamp((P - 0.6) / 0.06, 0, 1)) * (P - 0.6) * (Math.PI / 0.32);
      centre.rotation.y = spin;
      arms.forEach((a) => { a.gear.rotation.y = -spin + MESH; });
    },
    recolor() { gearMat.color.set(css('--accent', '#c97a06')); delete gearMat.userData.base; },
    clear: [[-0.07, 0, 0.055], [0, 0, 0.055], [0.07, 0, 0.055], ...arms.map((a) => [a.from.x, a.from.z, 0.04] as [number, number, number])]
  };
}

function car(): Ex {
  const outer = new THREE.Group();
  const group = new THREE.Group();
  // WHY: a three-quarter rear view, so the sampled paths fan out ahead of the car into the scene.
  group.rotation.y = Math.PI + 0.32;
  outer.add(group);
  const body = new THREE.MeshStandardMaterial({ color: '#ebe8e1', roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: '#262624', roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: '#3a4046', roughness: 0.2, metalness: 0.2 });
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh); return mesh;
  };
  // a compact sedan, 4.6 m long, in metres; rounded with chamfered boxes
  add(new THREE.BoxGeometry(1.8, 0.55, 4.6), body, 0, 0.55, 0);
  const cab = new THREE.BoxGeometry(1.6, 0.5, 2.3);
  const pa = cab.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) if (pa.getY(i) > 0) { pa.setX(i, pa.getX(i) * 0.86); pa.setZ(i, pa.getZ(i) * 0.72); }
  cab.computeVertexNormals();
  add(cab, glass, 0, 1.06, -0.2);
  const roof = new THREE.BoxGeometry(1.36, 0.06, 1.62);
  add(roof, body, 0, 1.33, -0.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = add(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 20), dark, sx * 0.84, 0.34, sz * 1.45);
    w.rotation.z = Math.PI / 2;
  }
  add(new THREE.BoxGeometry(1.4, 0.12, 0.05), dark, 0, 0.62, 2.31);
  // lidar puck
  add(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 20), dark, 0, 1.43, -0.2);

  // trajectories: six samples denoise into a spread, then collapse onto the deterministic path
  const N = 24, modes = [-3.4, -2.2, -1.0, 1.0, 2.2, 3.4];
  const lineMat = new THREE.LineBasicMaterial({ color: css('--ink-2', '#57544d'), transparent: true, opacity: 0.85 });
  const lines = modes.map(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    const l = new THREE.Line(g, lineMat); group.add(l); return l;
  });
  const detMat = new THREE.LineDashedMaterial({ color: css('--accent', '#c97a06'), dashSize: 0.5, gapSize: 0.35, transparent: true });
  const detG = new THREE.BufferGeometry().setFromPoints(Array.from({ length: N }, (_, j) => new THREE.Vector3(-0.3 * smooth(j / (N - 1)), 0.03, 2.4 + j * 0.28)));
  const det = new THREE.Line(detG, detMat); det.computeLineDistances(); group.add(det);
  const dotsG = new THREE.BufferGeometry(); dotsG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(modes.length * 3), 3));
  const dotMat = new THREE.PointsMaterial({ color: css('--ink-2', '#57544d'), size: 0.14, sizeAttenuation: true, transparent: true });
  const dots = new THREE.Points(dotsG, dotMat);
  group.add(dots);
  // WHY: an invisible box over car + paths, so sizing, framing and the hover box include the
  // sampled futures, not just the body (Box3.expandByObject ignores visibility).
  const proxy = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.5, 11), new THREE.MeshBasicMaterial());
  proxy.position.set(0, 0.75, 3.6); proxy.visible = false; group.add(proxy);
  group.scale.setScalar(0.2);
  const ex: Ex = {
    group: outer,
    anchor: new THREE.Vector3(0, 0, 0.8),
    // WHY: a figure sways through the rear three-quarter view instead of spinning: a full turn has
    // to fit the 11 m footprint of car + paths, which leaves the car a fifth of the frame wide.
    sway: 0.3,
    view: -0.55, // paths fan away from the viewer, into the scene
    update(t) {
      const T = 8, cyc = Math.floor(t / T), p = (t % T) / T;
      const den = smooth(clamp(p / 0.32, 0, 1));
      const spread = 1 - 0.9 * smooth(clamp((p - 0.5) / 0.22, 0, 1));
      const fade = p > 0.94 ? 1 - (p - 0.94) / 0.06 : p < 0.04 ? p / 0.04 : 1;
      const k = ex.dim ?? 1;
      lineMat.opacity = 0.85 * fade * k; detMat.opacity = fade * k;
      const dp = dots.geometry.attributes.position as THREE.BufferAttribute;
      modes.forEach((m, i) => {
        const pos = lines[i].geometry.attributes.position as THREE.BufferAttribute;
        for (let j = 0; j < N; j++) {
          const v = j / (N - 1);
          const w = smooth(clamp(v / 0.7, 0, 1));
          const z = 2.4 + j * 0.28 * (1 - Math.abs(m) * 0.03);
          const x = -0.3 * smooth(v) + m * w * spread + (hash(i * 31 + j, cyc) - 0.5) * 2.2 * (1 - den) * w;
          pos.setXYZ(j, x, 0.04, z);
          if (j === N - 1) dp.setXYZ(i, x, 0.06, z);
        }
        pos.needsUpdate = true;
      });
      dp.needsUpdate = true;
      dotMat.opacity = fade * k; // endpoints fade with their lines
    },
    recolor() {
      lineMat.color.set(css('--ink-2', '#57544d')); dotMat.color.set(css('--ink-2', '#57544d'));
      detMat.color.set(css('--accent', '#c97a06'));
    }
  };
  return ex;
}

// WHY: grass halfway between ink-3 and paper reads as texture, not as a field of black spikes.
function grassColor() { return new THREE.Color(css('--ink-3', '#6e6a62')).lerp(new THREE.Color(css('--paper', '#f5f3ee')), 0.35); }

// ── ground: shadow catcher + grass tufts + lidar stipple ──
// round: a disc instead of a strip, for a figure whose ground turns with the exhibit
function ground(span: number, density = 1, round = false) {
  const g = new THREE.Group();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(span * 3, span * 3), new THREE.ShadowMaterial({ opacity: 0.13 }));
  plane.rotation.x = -Math.PI / 2; plane.receiveShadow = true; g.add(plane);
  const n = Math.round(span * 90 * density);
  const blade = new THREE.ConeGeometry(0.0045, 0.038, 3); blade.translate(0, 0.019, 0);
  const grassMat = new THREE.MeshLambertMaterial({ color: grassColor() });
  const grass = new THREE.InstancedMesh(blade, grassMat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  const at: number[] = [];
  let k = 0;
  for (let i = 0; i < n * 3 && k < n; i++) {
    const x = (hash(i, 1) - 0.5) * span, z = (hash(i, 2) - 0.5) * span * (round ? 1 : 0.55);
    const r = Math.hypot(x / (span * 0.5), z / (span * (round ? 0.5 : 0.27)));
    if (r > 1 || hash(i, 3) > 1 - r * 0.9) continue;
    e.set((hash(i, 4) - 0.5) * 0.5, hash(i, 5) * TAU, (hash(i, 6) - 0.5) * 0.5);
    q.setFromEuler(e); const sc = 0.5 + hash(i, 7) * 1.1; s.set(sc, sc, sc); p.set(x, 0, z);
    at.push(x, z);
    grass.setMatrixAt(k++, m.compose(p, q, s));
  }
  grass.count = k; grass.castShadow = false; g.add(grass);
  const ns = Math.round(900 * density);
  const pts = new Float32Array(ns * 3);
  for (let i = 0; i < ns; i++) { pts[i * 3] = (hash(i, 8) - 0.5) * span * 1.2; pts[i * 3 + 1] = 0.002; pts[i * 3 + 2] = (hash(i, 9) - 0.5) * span * (round ? 1.2 : 0.7); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const stipMat = new THREE.PointsMaterial({ color: css('--ink-3', '#6e6a62'), size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.35 });
  g.add(new THREE.Points(pg, stipMat));
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    g,
    recolor() { grassMat.color.copy(grassColor()); stipMat.color.set(css('--ink-3', '#6e6a62')); },
    // hide blades inside circles given in ground coordinates [x, z, r]
    clear(spots: Array<[number, number, number]>) {
      for (let j = 0; j < k; j++) {
        if (spots.some(([cx, cz, cr]) => Math.hypot(at[2 * j] - cx, at[2 * j + 1] - cz) < cr)) grass.setMatrixAt(j, zero);
      }
      grass.instanceMatrix.needsUpdate = true;
    }
  };
}

export type Item3D = { id: Exhibit3D; href: string };
const MAKERS: Record<Exhibit3D, () => Promise<Ex> | Ex> = { car, so101: so101Pair, yam: yamPair };

export function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

// Mount a field (several exhibits in a row) or a figure (one exhibit, draggable turntable).
export function mount3D(canvas: HTMLCanvasElement, ids: Exhibit3D[], opts: {
  mode: 'field' | 'figure';
  onLayout?: (pts: Array<{ x: number; y: number; box: DOMRect | null }>) => void;
  hot?: () => number;
  onFail?: () => void; // a model failed to load; the caller swaps in its 2D drawing
}) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 2, 0.05, 60);
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9b2a2', 1.6));
  const sun = new THREE.DirectionalLight('#fff6e8', 2.2);
  sun.position.set(-2.5, 5, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0004;
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = -4; sc.right = 4; sc.top = 3; sc.bottom = -3; sc.near = 0.5; sc.far = 15;
  scene.add(sun);

  const spacing = 1.25;
  const span = opts.mode === 'field' ? ids.length * spacing + 1.2 : 2.6;
  // WHY: on a phone the whole field shrinks into ~360px, so the same blade count reads as static.
  const narrow = opts.mode === 'field' && canvas.getBoundingClientRect().width < 640;
  const gr = ground(span, narrow ? 0.45 : 1, opts.mode === 'figure');
  scene.add(gr.g);

  const exs: Array<Ex | null> = ids.map(() => null);
  const slots: THREE.Group[] = ids.map((_, i) => {
    const s = new THREE.Group();
    s.position.x = opts.mode === 'field' ? (i - (ids.length - 1) / 2) * spacing : 0;
    scene.add(s);
    return s;
  });

  // figure framing: the model's box corners at rotation 0, and the turn range it can reach
  let corners: THREE.Vector3[] = [], frameH = 0, failed = false, sway = 0, user = 0, BASE = -0.5;
  let W = 1, H = 1, raf = 0, visible = true, dead = false, dragging = false, spin = 0.35, lastX = 0, lastT = -1;
  const t0 = performance.now();
  const target = new THREE.Vector3(0, opts.mode === 'field' ? 0.3 : 0.42, 0);

  const fit = () => {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width);
    H = opts.mode === 'field' ? clamp(W * (W < 640 ? 0.42 : 0.22), 160, 300) : clamp(W * 0.6, 240, 440);
    canvas.style.height = H + 'px';
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const el = 0.32;
    const place = (d: number) => {
      camera.position.set(0, target.y + Math.sin(el) * d, Math.cos(el) * d);
      camera.lookAt(target);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    };
    if (opts.mode === 'figure' && corners.length) {
      // WHY: fit the camera to every pose the model can reach (each sampled turn angle), so it
      // never clips and never sits small in an over-cautious frame.
      target.y = frameH * 0.5;
      const span = sway ? sway * 1.5 : Math.PI;
      const angles = Array.from({ length: 17 }, (_, j) => (sway ? BASE : 0) + span * (2 * j / 16 - 1));
      const p = new THREE.Vector3(), M = 0.92;
      const fits = (d: number) => {
        place(d);
        return angles.every((a) => corners.every((c) => {
          p.copy(c).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).project(camera);
          return Math.abs(p.x) <= M && Math.abs(p.y) <= M && p.z < 1;
        }));
      };
      let lo = 0.2, hi = 60;
      for (let j = 0; j < 22; j++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
      place(hi);
    } else {
      const needW = opts.mode === 'field' ? ids.length * spacing + (W < 640 ? -0.2 : 0.1) : 1.7;
      const needH = opts.mode === 'field' ? 1.05 : 1.45;
      const th = Math.tan((camera.fov * Math.PI) / 360);
      place(Math.max(needW / (2 * th * camera.aspect), needH / (2 * th)));
    }
    layout();
  };

  const box = new THREE.Box3(), v = new THREE.Vector3();
  const meshBox = (o: THREE.Object3D, visibleOnly = false) => {
    scene.updateMatrixWorld(true);
    box.makeEmpty();
    o.traverse((c) => { if ((c as THREE.Mesh).isMesh && (!visibleOnly || c.visible)) box.expandByObject(c, false); });
    return box;
  };
  // WHY: the CAD comes in metres (a 40 cm arm, a 4.6 m car). Scale each exhibit to the same
  // footprint and centre it on its slot, like objects on one plinth line.
  const TW = opts.mode === 'field' ? spacing * (narrow ? 0.96 : 0.84) : 1.45, TH = opts.mode === 'field' ? 0.78 : 1.1;
  const normalise = (s: THREE.Group, ex: Ex) => {
    s.scale.setScalar(1); s.rotation.y = 0;
    // WHY: size every exhibit at its rest pose (t = 0), also under reduced motion, so the still
    // frame keeps the same proportions as the animated field.
    ex.update(0);
    const size = meshBox(ex.group).getSize(new THREE.Vector3());
    // centre on what is drawn in the field (labels sit under the car). A figure turns on a
    // turntable, so it centres on car + paths; otherwise the off-centre paths shrink the car.
    const c = meshBox(ex.group, opts.mode === 'field').getCenter(new THREE.Vector3());
    ex.group.position.x -= c.x - s.position.x;
    ex.group.position.z -= c.z;
    // depth counts for less: the camera sits low, so depth is foreshortened on screen
    s.scale.setScalar(Math.min(TW / Math.max(size.x, size.z * 0.55, 1e-3), TH / Math.max(size.y, 1e-3)));
  };
  const layout = () => {
    if (!opts.onLayout) return;
    scene.updateMatrixWorld(true);
    opts.onLayout(slots.map((s, i) => {
      const ex = exs[i];
      v.copy(ex ? ex.anchor : new THREE.Vector3()).applyMatrix4(s.matrixWorld).project(camera);
      const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      if (!ex) return { x, y, box: null };
      // WHY: meshes only; the car's trajectory lines would stretch the hit box across the field.
      meshBox(s);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < 8; k++) {
        v.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z).project(camera);
        const sx = (v.x * 0.5 + 0.5) * W, sy = (-v.y * 0.5 + 0.5) * H;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      return { x, y, box: new DOMRect(x0, y0, x1 - x0, y1 - y0) };
    }));
  };

  // Meshes dim here; an exhibit that animates its own line/point opacity (the car) reads ex.dim.
  const paper = new THREE.Color();
  const applyDim = () => {
    const hi = opts.hot ? opts.hot() : -1;
    paper.set(css('--paper', '#f5f3ee'));
    slots.forEach((s, i) => {
      const k = hi >= 0 && hi !== i ? 0.3 : 1;
      const ex = exs[i];
      if (ex) ex.dim = k;
      // WHY: fade toward the paper colour and stay opaque; a transparent robot shows its own
      // hidden parts through itself (an x-ray look), which reads as a rendering fault.
      s.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = mesh.material as THREE.MeshStandardMaterial;
        if (Array.isArray(m) || !m.color) return;
        if (!m.userData.base) m.userData.base = m.color.clone();
        m.color.copy(m.userData.base);
        if (k < 1) m.color.lerp(paper, 0.68);
      });
    });
  };

  const frame = () => {
    const t = reduce ? 3.2 : (performance.now() - t0) / 1000;
    exs.forEach((e) => e?.update(t));
    // WHY: turn by elapsed time, not per frame, so a 120 Hz screen does not spin twice as fast;
    // the clamp stops a jump after the tab was hidden.
    const dt = lastT < 0 ? 0 : clamp(t - lastT, 0, 0.1);
    lastT = t;
    if (opts.mode === 'figure' && sway) {
      // sway around the base view; a drag shifts it within half the sway on either side
      slots[0].rotation.y = BASE + user + (reduce ? 0 : sway * Math.sin((t * TAU) / 14));
    } else if (opts.mode === 'figure' && !reduce && !dragging) slots[0].rotation.y += spin * 0.36 * dt;
    // a figure's ground turns with it, so cleared patches stay under the parts (reads as an orbit)
    if (opts.mode === 'figure') gr.g.rotation.y = slots[0].rotation.y;
    renderer.render(scene, camera);
  };
  const loop = () => {
    raf = 0;
    if (dead || !visible || document.hidden) return;
    frame();
    if (!reduce) raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf && !dead) raf = requestAnimationFrame(loop); };

  ids.forEach(async (id, i) => {
    try {
      const ex = await MAKERS[id]();
      if (dead) return;
      exs[i] = ex;
      slots[i].add(ex.group);
      normalise(slots[i], ex);
      if (ex.clear) {
        // WHY: the loop may have turned the ground before the model arrived; put it back to 0 so
        // world x/z (slot at rotation 0 after normalise) is ground x/z.
        gr.g.rotation.y = 0;
        scene.updateMatrixWorld(true);
        const k = slots[i].scale.x;
        gr.clear(ex.clear.map(([x, z, r]) => { const w = ex.group.localToWorld(new THREE.Vector3(x, 0, z)); return [w.x, w.z, r * k] as [number, number, number]; }));
      }
      if (opts.mode === 'figure') {
        // WHY: frame the whole motion, not the rest pose; a lifted arm is ~2x its rest height.
        const b = new THREE.Box3();
        for (let tt = 0; tt < 12; tt += 0.4) { ex.update(tt); b.union(meshBox(slots[i])); }
        ex.update(0);
        corners = Array.from({ length: 8 }, (_, k) => new THREE.Vector3(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z));
        frameH = b.max.y;
        sway = ex.sway ?? 0; BASE = ex.view ?? -0.5;
        slots[i].rotation.y = BASE;
        fit();
      }
      layout();
      kick();
    } catch (err) {
      console.warn('exhibit failed', id, err);
      if (!dead && !failed) { failed = true; opts.onFail?.(); }
    }
  });

  const ro = new ResizeObserver(() => requestAnimationFrame(() => { if (!dead) { fit(); kick(); } }));
  ro.observe(canvas);
  const io = new IntersectionObserver((es) => { visible = es[0]?.isIntersecting ?? true; if (visible) kick(); });
  io.observe(canvas);
  const onVis = () => { if (!document.hidden) kick(); };
  document.addEventListener('visibilitychange', onVis);
  const onTheme = () => { gr.recolor(); exs.forEach((e) => e?.recolor?.()); applyDim(); kick(); if (reduce) frame(); };
  document.addEventListener('themechange', onTheme);

  // figure: drag to turn
  const down = (e: PointerEvent) => { if (opts.mode !== 'figure') return; dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = (e.clientX - lastX) * 0.01; lastX = e.clientX;
    if (sway) user = clamp(user + dx, -sway * 0.5, sway * 0.5); else slots[0].rotation.y += dx;
    kick(); if (reduce) frame();
  };
  const up = () => { dragging = false; };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  fit();
  kick();

  return Object.assign(() => {
    dead = true;
    cancelAnimationFrame(raf);
    ro.disconnect(); io.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    document.removeEventListener('themechange', onTheme);
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    // WHY: disposing cached geometry too frees this renderer's GPU buffers and drops three's
    // 'dispose' listener, which would otherwise keep the renderer (and its GL context) alive via
    // the module cache. CPU data stays, so the next mount re-uploads it.
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | undefined;
      if (mat && !Array.isArray(mat)) mat.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
  }, { redraw: () => { applyDim(); kick(); if (reduce) frame(); } });
}
