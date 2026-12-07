// Line-drawn mechanisms, one per project. Pure draw functions plus a small runner that
// handles DPR, resize, offscreen/hidden pausing and reduced motion.
// WHY: each exhibit illustrates the project's actual mechanism (IK arm pick-and-lift,
// diffusion samples collapsing, pose keypoints, tendon force over a gait cycle, ViT
// patch tokens + attention). They are schematics, not recorded policy output.

export type Pal = { ink: string; ink2: string; ink3: string; accent: string; paper: string };
export type Box = { x: number; y: number; w: number; h: number }; // ground line = y + h
export type ExhibitId = 'arm' | 'fan' | 'pose' | 'gait' | 'vit';
type V = { x: number; y: number };

const TAU = Math.PI * 2;
const D = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const smooth = (p: number) => p * p * (3 - 2 * p);
// Deterministic hash noise in [-1, 1] so a sample's noise is stable within one cycle.
const hash = (a: number, b: number, c: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

function alpha(c: CanvasRenderingContext2D, a: number, fn: () => void) {
  const prev = c.globalAlpha;
  c.globalAlpha = prev * a;
  fn();
  c.globalAlpha = prev;
}

function line(c: CanvasRenderingContext2D, pts: V[]) {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.stroke();
}

function dot(c: CanvasRenderingContext2D, p: V, r: number, fill: string, stroke?: string, lw = 1) {
  c.beginPath();
  c.arc(p.x, p.y, r, 0, TAU);
  c.fillStyle = fill;
  c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

function shadow(c: CanvasRenderingContext2D, x: number, g: number, rx: number, P: Pal) {
  alpha(c, 0.06, () => {
    c.beginPath();
    c.ellipse(x, g + rx * 0.06, rx, rx * 0.12, 0, 0, TAU);
    c.fillStyle = P.ink;
    c.fill();
  });
}

// Interpolate a keyframe track: keys sorted by p in [0, 1].
function track<T extends Record<string, number>>(keys: Array<{ p: number } & T>, p: number): T {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1].p) i++;
  const a = keys[i], b = keys[i + 1];
  const u = ease(clamp((p - a.p) / Math.max(1e-6, b.p - a.p), 0, 1));
  const out = {} as Record<string, number>;
  for (const k of Object.keys(a)) if (k !== 'p') out[k] = lerp(a[k as keyof typeof a] as number, b[k as keyof typeof b] as number, u);
  return out as T;
}

// ── SO-101 arm: two-link IK places the wrist, gripper points down, picks and lifts a cube ──
function drawArm(c: CanvasRenderingContext2D, t: number, b: Box, P: Pal) {
  const g = b.y + b.h, s = Math.min(b.h, b.w * 1.25);
  const lw = Math.max(1, s / 140);
  const bx = b.x + b.w / 2 - s * 0.16;
  const baseW = s * 0.2, baseH = s * 0.09;
  const S: V = { x: bx, y: g - baseH - s * 0.06 };
  const L1 = s * 0.36, L2 = s * 0.33, Lw = s * 0.09, Lg = s * 0.08;
  const cube = s * 0.08;
  const cubeX = bx + s * 0.46;

  const home = { x: bx + s * 0.2, y: g - s * 0.6 };
  const above = { x: cubeX, y: g - s * 0.36 };
  const at = { x: cubeX, y: g - cube * 0.5 };
  const up = { x: cubeX - s * 0.06, y: g - s * 0.52 };
  const T = 7;
  const p = (t % T) / T;
  const k = track<{ x: number; y: number; open: number }>([
    { p: 0, ...home, open: 1 },
    { p: 0.2, ...above, open: 1 },
    { p: 0.32, ...at, open: 1 },
    { p: 0.4, ...at, open: 0 },
    { p: 0.58, ...up, open: 0 },
    { p: 0.68, ...up, open: 0 },
    { p: 0.8, ...at, open: 0 },
    { p: 0.86, ...at, open: 1 },
    { p: 1, ...home, open: 1 }
  ], p);
  const carry = p > 0.39 && p < 0.83;
  const tip: V = { x: k.x, y: k.y };
  const W: V = { x: tip.x, y: tip.y - Lw - Lg * 0.6 };

  // Two-link IK, elbow-up branch.
  const dx = W.x - S.x, dy = W.y - S.y;
  const d = clamp(Math.hypot(dx, dy), Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
  const a0 = Math.atan2(dy, dx);
  const cb = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const bA = Math.acos(cb);
  const e1: V = { x: S.x + L1 * Math.cos(a0 - bA), y: S.y + L1 * Math.sin(a0 - bA) };
  const e2: V = { x: S.x + L1 * Math.cos(a0 + bA), y: S.y + L1 * Math.sin(a0 + bA) };
  const E = e1.y < e2.y ? e1 : e2;

  shadow(c, bx + s * 0.12, g, s * 0.42, P);

  // cube
  const cc: V = carry ? { x: tip.x, y: tip.y } : { x: cubeX, y: g - cube / 2 };
  c.fillStyle = P.accent;
  c.fillRect(cc.x - cube / 2, cc.y - cube / 2, cube, cube);

  // base + turntable
  c.strokeStyle = P.ink; c.lineWidth = lw * 1.4; c.lineJoin = 'round'; c.lineCap = 'round';
  c.fillStyle = P.paper;
  c.beginPath(); c.rect(bx - baseW / 2, g - baseH, baseW, baseH); c.fill(); c.stroke();
  line(c, [{ x: bx - baseW * 0.32, y: g - baseH }, { x: bx - baseW * 0.22, y: S.y }, { x: bx + baseW * 0.22, y: S.y }, { x: bx + baseW * 0.32, y: g - baseH }]);

  // links
  c.lineWidth = lw * 4.2; c.strokeStyle = P.ink;
  line(c, [S, E, W]);
  c.lineWidth = lw * 2.4;
  const G: V = { x: W.x, y: W.y + Lw };
  line(c, [W, G]);

  // gripper jaws: fixed + moving
  const gap = cube * (0.62 + 0.55 * k.open);
  c.lineWidth = lw * 1.8;
  line(c, [{ x: G.x - gap / 2, y: G.y }, { x: G.x + gap / 2, y: G.y }]);
  line(c, [{ x: G.x - gap / 2, y: G.y }, { x: G.x - gap / 2, y: G.y + Lg }]);
  line(c, [{ x: G.x + gap / 2, y: G.y }, { x: G.x + gap / 2, y: G.y + Lg }]);

  for (const j of [S, E, W]) dot(c, j, lw * 3.1, P.paper, P.ink, lw * 1.4);
}

// ── Diffusion trajectory fan: six samples denoise into a spread, then collapse onto the
//    deterministic path. Road in perspective, ego car near the viewer. ──
function drawFan(c: CanvasRenderingContext2D, t: number, b: Box, P: Pal) {
  const g = b.y + b.h, cx = b.x + b.w / 2;
  const lw = Math.max(1, b.h / 160);
  const nearHalf = b.w * 0.5, depth = b.h * 0.52, A = 1.5;
  const sc = (v: number) => 1 / (1 + A * v);
  const s1 = sc(1);
  const pr = (u: number, v: number): V => {
    const k = sc(v);
    return { x: cx + (u / 1.5) * nearHalf * k, y: g - depth * (1 - k) / (1 - s1) };
  };

  // road edges + moving lane dashes
  c.strokeStyle = P.ink; c.lineWidth = lw * 1.3; c.lineCap = 'round';
  for (const u of [-1.5, 1.5]) for (let i = 0; i < 10; i++) alpha(c, 1 - i / 10, () => line(c, [pr(u, i / 10), pr(u, (i + 1) / 10)]));
  c.strokeStyle = P.ink3; c.lineWidth = lw;
  const off = (t * 0.25) % 0.1;
  for (const u of [-0.5, 0.5]) {
    for (let v = -off; v < 1; v += 0.1) {
      const v0 = clamp(v, 0, 1), v1 = clamp(v + 0.045, 0, 1);
      if (v1 > v0) line(c, [pr(u, v0), pr(u, v1)]);
    }
  }

  const car = (u: number, v: number, fill: string | null) => {
    const hw = 0.22, hl = 0.05;
    const q = [pr(u - hw, v - hl), pr(u + hw, v - hl), pr(u + hw, v + hl), pr(u - hw, v + hl)];
    c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    c.strokeStyle = P.ink; c.lineWidth = lw * 1.2; c.stroke();
  };
  car(1, 0.42 + 0.03 * Math.sin(t * 0.6), P.paper);

  // trajectories
  const T = 8, cyc = Math.floor(t / T), p = (t % T) / T;
  const den = smooth(clamp(p / 0.32, 0, 1));
  const spread = 1 - 0.9 * smooth(clamp((p - 0.5) / 0.22, 0, 1));
  const fade = p > 0.94 ? 1 - (p - 0.94) / 0.06 : p < 0.04 ? p / 0.04 : 1;
  const modes = [-1.05, -0.68, -0.32, 0.32, 0.68, 1.0];
  const det = (v: number) => -0.1 * smooth(clamp(v / 0.9, 0, 1));
  const v0 = 0.1, N = 20;

  alpha(c, fade, () => {
    c.setLineDash([lw * 4, lw * 3]);
    c.strokeStyle = P.accent; c.lineWidth = lw * 2;
    line(c, Array.from({ length: N + 1 }, (_, j) => { const v = lerp(v0, 0.88, j / N); return pr(det(v), v); }));
    c.setLineDash([]);
    c.strokeStyle = P.ink2; c.lineWidth = lw * 1.3;
    modes.forEach((m, i) => {
      const pts = Array.from({ length: N + 1 }, (_, j) => {
        const v = lerp(v0, 0.88 - Math.abs(m) * 0.12, j / N);
        const w = smooth(clamp((v - v0) / 0.6, 0, 1));
        const u = det(v) + (m * w) * spread + 0.012 * i * w + hash(i, j, cyc) * 0.45 * (1 - den) * w;
        return pr(u, v);
      });
      alpha(c, 0.85, () => line(c, pts));
      const e = pts[pts.length - 1];
      dot(c, e, lw * 2, P.ink2);
    });
  });

  car(0, 0.08, P.ink);
}

// ── Pose keypoints: a jump shot from dip to release, ball arcs to the rim ──
function drawPose(c: CanvasRenderingContext2D, t: number, b: Box, P: Pal) {
  const g = b.y + b.h, h = Math.min(b.h, b.w * 1.3);
  const lw = Math.max(1, h / 150);
  const ax = b.x + b.w / 2 - h * 0.3;
  const Ls = h * 0.22, Lt = h * 0.22, Lb = h * 0.26, Lu = h * 0.14, Lf = h * 0.13, hr = h * 0.05;
  const T = 3.4, p = (t % T) / T;
  const k = track<{ s: number; th: number; tor: number; a: number; f: number; j: number }>([
    { p: 0, s: 8, th: -10, tor: 5, a: 150, f: 25, j: 0 },
    { p: 0.22, s: 28, th: -36, tor: 15, a: 152, f: 15, j: 0 },
    { p: 0.42, s: 0, th: 0, tor: 3, a: 40, f: -30, j: 0.05 },
    { p: 0.5, s: -3, th: 2, tor: 2, a: 22, f: 18, j: 0.08 },
    { p: 0.62, s: 0, th: 0, tor: 3, a: 24, f: 75, j: 0.03 },
    { p: 0.78, s: 15, th: -20, tor: 8, a: 60, f: 70, j: 0 },
    { p: 1, s: 8, th: -10, tor: 5, a: 150, f: 25, j: 0 }
  ], p);
  const up = (o: V, L: number, deg: number): V => ({ x: o.x + L * Math.sin(deg * D), y: o.y - L * Math.cos(deg * D) });
  const lift = k.j * h;
  const toe: V = { x: ax + h * 0.06, y: g - lift };
  const ank: V = { x: ax, y: g - h * 0.03 - lift };
  const knee = up(ank, Ls, k.s);
  const hip = up(knee, Lt, k.th);
  const sh = up(hip, Lb, k.tor);
  const neck = up(sh, h * 0.04, k.tor);
  const head = up(neck, hr, k.tor);
  const elb = up(sh, Lu, k.a);
  const wr = up(elb, Lf, k.f);

  shadow(c, ax, g, h * 0.16 * (1 - k.j * 3), P);

  // rim + backboard
  const rim: V = { x: Math.min(b.x + b.w - h * 0.1, ax + h * 0.72), y: g - h * 0.86 };
  c.strokeStyle = P.ink; c.lineWidth = lw * 1.4; c.lineCap = 'round';
  line(c, [{ x: rim.x + h * 0.09, y: rim.y - h * 0.12 }, { x: rim.x + h * 0.09, y: rim.y + h * 0.04 }]);
  line(c, [{ x: rim.x - h * 0.06, y: rim.y }, { x: rim.x + h * 0.09, y: rim.y }]);
  c.strokeStyle = P.ink3; c.lineWidth = lw;
  line(c, [{ x: rim.x - h * 0.06, y: rim.y }, { x: rim.x - h * 0.03, y: rim.y + h * 0.07 }, { x: rim.x + h * 0.03, y: rim.y + h * 0.07 }, { x: rim.x + h * 0.05, y: rim.y }]);

  // back leg, lighter, offset
  alpha(c, 0.35, () => {
    c.strokeStyle = P.ink; c.lineWidth = lw * 2.4;
    const o = h * 0.035;
    line(c, [{ x: hip.x - o * 0.3, y: hip.y }, { x: knee.x - o, y: knee.y + o * 0.2 }, { x: ank.x - o, y: ank.y }]);
  });

  c.strokeStyle = P.ink; c.lineWidth = lw * 2.4; c.lineJoin = 'round';
  line(c, [toe, ank, knee, hip, sh, neck]);
  line(c, [sh, elb, wr]);
  c.lineWidth = lw * 1.4;
  c.beginPath(); c.arc(head.x, head.y, hr, 0, TAU); c.fillStyle = P.paper; c.fill(); c.stroke();
  for (const j of [ank, knee, hip, sh, elb, wr]) dot(c, j, lw * 2.3, P.ink);

  // ball
  const br = h * 0.045;
  let ball: V | null = null, ba = 1;
  if (p < 0.5) ball = { x: wr.x + br * 0.9, y: wr.y - br * 0.4 };
  else if (p < 0.84) {
    const R = up(up(sh, Lu, 22), Lf, 18);
    const s0: V = { x: R.x + br * 0.9, y: R.y - br * 0.4 };
    const q = (p - 0.5) / 0.34;
    const cp: V = { x: lerp(s0.x, rim.x, 0.42), y: Math.min(s0.y, rim.y) - h * 0.34 };
    ball = { x: (1 - q) ** 2 * s0.x + 2 * (1 - q) * q * cp.x + q * q * rim.x, y: (1 - q) ** 2 * s0.y + 2 * (1 - q) * q * cp.y + q * q * (rim.y - br) };
  } else if (p > 0.9) { ball = { x: wr.x + br * 0.9, y: wr.y - br * 0.4 }; ba = (p - 0.9) / 0.1; }
  if (ball) alpha(c, ba, () => dot(c, ball as V, br, P.accent));
}

// ── Gait: shank + foot on a treadmill, Achilles tendon width tracks force, sparkline ──
const tendonF = (p: number) => (p < 0.62 ? Math.exp(-(((p - 0.47) / 0.12) ** 2)) : 0);
function drawGait(c: CanvasRenderingContext2D, t: number, b: Box, P: Pal) {
  const g = b.y + b.h, h = Math.min(b.h, b.w * 1.4);
  const lw = Math.max(1, h / 150);
  const Kx = b.x + b.w / 2 - h * 0.22;
  const L = h * 0.5, F = h * 0.27, fh = h * 0.06;
  const T = 1.8, p = (t % T) / T;
  const th = p < 0.6 ? lerp(18, -22, p / 0.6) : lerp(-22, 18, smooth((p - 0.6) / 0.4));
  let phi: number;
  if (p < 0.08) phi = lerp(12, 0, p / 0.08);
  else if (p < 0.4) phi = 0;
  else if (p < 0.6) phi = lerp(0, -28, smooth((p - 0.4) / 0.2));
  else if (p < 0.75) phi = lerp(-28, -5, (p - 0.6) / 0.15);
  else phi = lerp(-5, 12, (p - 0.75) / 0.25);
  const swingLift = p >= 0.6 ? h * 0.08 * Math.sin(Math.PI * (p - 0.6) / 0.4) : 0;
  const pivot = phi < 0 ? 0.72 * F * Math.sin(-phi * D) : 0.25 * F * Math.sin(phi * D);
  const ank: V = { x: Kx + L * Math.sin(th * D), y: g - fh - pivot - swingLift };
  const knee: V = { x: Kx, y: ank.y - L * Math.cos(th * D) };
  const rot = (dx: number, dy: number): V => {
    const a = -phi * D; // canvas y-down: positive phi = toe up
    return { x: ank.x + dx * Math.cos(a) - dy * Math.sin(a), y: ank.y + dx * Math.sin(a) + dy * Math.cos(a) };
  };
  const heel = rot(-0.25 * F, fh * 0.8), toe = rot(0.75 * F, fh), ball = rot(0.5 * F, fh);
  const dirx = (ank.x - knee.x) / L, diry = (ank.y - knee.y) / L;
  const calf: V = { x: knee.x + dirx * L * 0.42 - diry * L * 0.1, y: knee.y + diry * L * 0.42 + dirx * L * 0.1 };
  const f = tendonF(p);

  shadow(c, Kx, g, h * 0.22, P);

  // treadmill belt, scrolling
  c.strokeStyle = P.ink3; c.lineWidth = lw;
  const beltL = Kx - h * 0.34, beltR = Kx + h * 0.42, speed = (L * (Math.sin(18 * D) + Math.sin(22 * D))) / (0.6 * T);
  const off = (t * speed) % (h * 0.06);
  for (let x = beltR + off - h * 0.06; x > beltL; x -= h * 0.06) line(c, [{ x, y: g + lw * 2 }, { x: Math.max(beltL, x - h * 0.03), y: g + lw * 2 }]);

  // thigh stub, shank, calf
  alpha(c, 0.3, () => { c.strokeStyle = P.ink; c.lineWidth = lw * 3.5; line(c, [knee, { x: knee.x - h * 0.03, y: Math.max(b.y, knee.y - h * 0.22) }]); });
  c.strokeStyle = P.ink2; c.lineWidth = lw * 1.2;
  c.beginPath(); c.moveTo(knee.x - diry * L * 0.04, knee.y + dirx * L * 0.04);
  c.quadraticCurveTo(calf.x - diry * L * 0.06, calf.y + dirx * L * 0.06, heel.x, heel.y); c.stroke();
  c.strokeStyle = P.ink; c.lineWidth = lw * 4.2; c.lineCap = 'round';
  line(c, [knee, ank]);
  c.lineWidth = lw * 1.6; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(ank.x, ank.y); c.lineTo(heel.x, heel.y); c.lineTo(ball.x, ball.y); c.lineTo(toe.x, toe.y); c.closePath();
  c.fillStyle = P.paper; c.fill(); c.stroke();

  // tendon
  c.strokeStyle = P.accent; c.lineWidth = lw * (1 + 4.5 * f);
  line(c, [calf, heel]);
  dot(c, knee, lw * 3, P.paper, P.ink, lw * 1.4);
  dot(c, ank, lw * 2.6, P.paper, P.ink, lw * 1.4);

  // force sparkline
  const sx = Kx + h * 0.42, sw = Math.min(h * 0.42, b.x + b.w - Kx - h * 0.44), sy = g - h * 0.32, sh = h * 0.3;
  if (sw > 24) {
    c.strokeStyle = P.ink3; c.lineWidth = lw;
    line(c, [{ x: sx, y: sy - sh }, { x: sx, y: sy }, { x: sx + sw, y: sy }]);
    c.strokeStyle = P.ink2; c.lineWidth = lw * 1.2;
    line(c, Array.from({ length: 41 }, (_, i) => ({ x: sx + sw * i / 40, y: sy - sh * 0.9 * tendonF(i / 40) })));
    dot(c, { x: sx + sw * p, y: sy - sh * 0.9 * f }, lw * 2.6, P.accent);
  }
}

// ── ViT: image -> 16 patch tokens + CLS -> attention from CLS ──
function drawVit(c: CanvasRenderingContext2D, t: number, b: Box, P: Pal) {
  const g = b.y + b.h, h = b.h;
  const lw = Math.max(1, h / 160);
  const side = Math.min(h * 0.58, b.w * 0.62);
  const cx = b.x + b.w / 2;
  const top = g - h * 0.22 - side;
  const cell = side / 4;
  const T = 8, p = (t % T) / T;

  shadow(c, cx, g, side * 0.4, P);
  // post + frame
  c.strokeStyle = P.ink; c.lineWidth = lw * 1.6; c.lineCap = 'round';
  line(c, [{ x: cx, y: top + side }, { x: cx, y: g }]);
  line(c, [{ x: cx - side * 0.22, y: g }, { x: cx + side * 0.22, y: g }]);
  c.lineWidth = lw * 1.2;
  c.strokeRect(cx - side / 2 - lw * 3, top - lw * 3, side + lw * 6, side + lw * 6);

  // image: a soft disc; intensity per patch
  const val = (i: number, j: number) => { const d = Math.hypot(i - 1.6, j - 1.4); return clamp(1.25 - d * 0.55, 0.08, 1); };
  const n = 17, tk = Math.min(cell * 0.62, (b.w * 0.94) / (n * 1.18));
  const rowY = g - h * 0.1 - tk;
  const rowX0 = cx - (n * tk * 1.18) / 2;
  const split = smooth(clamp((p - 0.22) / 0.1, 0, 1)) * (1 - smooth(clamp((p - 0.86) / 0.1, 0, 1)));
  const fly = smooth(clamp((p - 0.34) / 0.18, 0, 1)) * (1 - smooth(clamp((p - 0.84) / 0.12, 0, 1)));
  const att = smooth(clamp((p - 0.54) / 0.08, 0, 1)) * (1 - smooth(clamp((p - 0.8) / 0.05, 0, 1)));

  const pos: Array<V & { s: number }> = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const idx = j * 4 + i;
    const gap = split * cell * 0.12;
    const gx = cx - side / 2 + i * cell + (i - 1.5) * gap + cell / 2;
    const gy = top + j * cell + (j - 1.5) * gap + cell / 2;
    const tx = rowX0 + (idx + 1) * tk * 1.18 + tk / 2, ty = rowY + tk / 2;
    const s = lerp(cell - gap, tk, fly);
    pos.push({ x: lerp(gx, tx, fly), y: lerp(gy, ty, fly), s });
    alpha(c, 0.15 + 0.75 * val(i, j), () => { c.fillStyle = P.ink; c.fillRect(pos[idx].x - s / 2, pos[idx].y - s / 2, s, s); });
  }
  // CLS token + attention
  if (fly > 0.01) {
    const cls: V = { x: rowX0 + tk / 2, y: rowY + tk / 2 };
    alpha(c, fly, () => { c.fillStyle = P.accent; c.fillRect(cls.x - tk / 2, cls.y - tk / 2, tk, tk); });
    if (att > 0.01) {
      pos.forEach((q, idx) => {
        const w = val(idx % 4, Math.floor(idx / 4));
        const span = q.x - cls.x;
        alpha(c, att * (0.15 + 0.85 * w * w), () => {
          c.strokeStyle = P.accent; c.lineWidth = lw * (0.6 + 2.2 * w * w);
          c.beginPath(); c.moveTo(cls.x, cls.y - tk / 2);
          c.quadraticCurveTo((cls.x + q.x) / 2, cls.y - tk / 2 - span * 0.45, q.x, q.y - tk / 2); c.stroke();
        });
      });
    }
  }
}

export const DRAW: Record<ExhibitId, (c: CanvasRenderingContext2D, t: number, b: Box, P: Pal) => void> = {
  arm: drawArm, fan: drawFan, pose: drawPose, gait: drawGait, vit: drawVit
};

// Representative still frame per exhibit, for reduced motion.
export const STILL: Record<ExhibitId, number> = { arm: 3.6, fan: 3.4, pose: 1.6, gait: 0.82, vit: 5.4 };

// Lidar-style ground stipple across the full canvas width, with a slow sweep.
export function drawGround(c: CanvasRenderingContext2D, W: number, g: number, band: number, t: number, P: Pal, seed = 1) {
  const n = Math.floor(W / 5);
  const sweep = ((t * 0.08) % 1.4 - 0.2) * W;
  c.fillStyle = P.ink3;
  for (let i = 0; i < n; i++) {
    const x = (hash(i, seed, 3) * 0.5 + 0.5) * W;
    const r = hash(i, seed, 7) * 0.5 + 0.5;
    const y = g - band * 0.35 + r * r * band;
    const near = Math.max(0, 1 - Math.abs(x - sweep) / (W * 0.08));
    const a = 0.18 + 0.3 * r + 0.4 * near;
    c.globalAlpha = Math.min(1, a);
    c.fillRect(x, y, 1 + r * 0.8, 1 + r * 0.8);
  }
  c.globalAlpha = 1;
}

export function readPalette(el: Element = document.documentElement): Pal {
  const cs = getComputedStyle(el);
  const v = (k: string, d: string) => cs.getPropertyValue(k).trim() || d;
  return { ink: v('--ink', '#1c1b19'), ink2: v('--ink-2', '#5f5c55'), ink3: v('--ink-3', '#8b877e'), accent: v('--accent', '#d2850b'), paper: v('--paper', '#f5f3ee') };
}

// ── Runner ──
export type Scene = {
  layout: (w: number) => { h: number; items: Array<{ id: ExhibitId; box: Box }>; ground: Array<{ g: number; band: number }> };
  dim?: () => number; // index to emphasise (others dimmed), or -1
};

export function mount(canvas: HTMLCanvasElement, scene: Scene, onLayout?: (items: Array<{ id: ExhibitId; box: Box }>) => void) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return Object.assign(() => {}, { redraw: () => {} });
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let P = readPalette();
  let W = 0, H = 0, L = scene.layout(1);
  let raf = 0, visible = true, t0 = performance.now(), dead = false;

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, r.width);
    L = scene.layout(W);
    H = L.h;
    canvas.style.height = H + 'px';
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    onLayout?.(L.items);
    frame(reduce ? 0 : (performance.now() - t0) / 1000);
  };
  const frame = (t: number) => {
    ctx.clearRect(0, 0, W, H);
    L.ground.forEach((gr, i) => drawGround(ctx, W, gr.g, gr.band, reduce ? 2 : t, P, i + 1));
    const hi = scene.dim ? scene.dim() : -1;
    L.items.forEach((it, i) => {
      ctx.save();
      if (hi >= 0 && hi !== i) ctx.globalAlpha = 0.32;
      DRAW[it.id](ctx, reduce ? STILL[it.id] : t, it.box, P);
      ctx.restore();
    });
  };
  const loop = () => {
    raf = 0;
    if (dead || !visible || document.hidden || reduce) return;
    frame((performance.now() - t0) / 1000);
    raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf && !reduce) raf = requestAnimationFrame(loop); };
  const redraw = () => { if (reduce) frame(0); else kick(); };

  // WHY: resize sets the canvas height; deferring a frame avoids the ResizeObserver loop error.
  const ro = new ResizeObserver(() => requestAnimationFrame(() => { if (!dead) resize(); }));
  ro.observe(canvas);
  const io = new IntersectionObserver((es) => { visible = es[0]?.isIntersecting ?? true; if (visible) kick(); });
  io.observe(canvas);
  const onVis = () => { if (!document.hidden) kick(); };
  document.addEventListener('visibilitychange', onVis);
  const onTheme = () => { P = readPalette(); redraw(); };
  document.addEventListener('themechange', onTheme);
  resize();
  kick();

  return Object.assign(() => {
    dead = true;
    cancelAnimationFrame(raf);
    ro.disconnect(); io.disconnect();
    document.removeEventListener('visibilitychange', onVis);
    document.removeEventListener('themechange', onTheme);
  }, { redraw });
}

// Home field: five exhibits on one ground (desktop) or two rows (narrow).
export function fieldScene(ids: ExhibitId[], dim: () => number): Scene {
  return {
    dim,
    layout(w) {
      const narrow = w < 640;
      const rows = narrow ? [ids.slice(0, 3), ids.slice(3)] : [ids];
      const rowH = narrow ? clamp(w * 0.46, 150, 210) : clamp(w * 0.27, 230, 330);
      const items: Array<{ id: ExhibitId; box: Box }> = [];
      const ground: Array<{ g: number; band: number }> = [];
      rows.forEach((row, r) => {
        const cols = narrow ? 3 : row.length;
        const cellW = w / cols;
        const top = r * rowH;
        const g = top + rowH * 0.8;
        ground.push({ g, band: rowH * 0.14 });
        const x0 = narrow && row.length < cols ? (w - row.length * cellW) / 2 : 0;
        row.forEach((id, i) => {
          const bw = cellW * 0.9, bh = rowH * 0.66;
          items.push({ id, box: { x: x0 + i * cellW + (cellW - bw) / 2, y: g - bh, w: bw, h: bh } });
        });
      });
      return { h: rowH * rows.length, items, ground };
    }
  };
}

// Project page figure: one exhibit, large.
export function figureScene(id: ExhibitId): Scene {
  return {
    layout(w) {
      const h = clamp(w * 0.5, 220, 420);
      const g = h * 0.84;
      const bw = Math.min(w * 0.86, h * 1.5), bh = h * 0.76;
      return { h, items: [{ id, box: { x: (w - bw) / 2, y: g - bh, w: bw, h: bh } }], ground: [{ g, band: h * 0.12 }] };
    }
  };
}
