// /lab: a particle toy that mirrors a reverse-diffusion schedule. No model runs here.
import { readPalette } from './exhibits';

export function mountLab(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const tEl = document.getElementById('lab-t');
  const stepsEl = document.getElementById('lab-steps') as HTMLInputElement | null;
  const stepsVal = document.getElementById('lab-steps-val');
  let P = readPalette();
  let w = 0, h = 0, raf = 0, frame = 0, total = 28, dead = false;
  let parts: { tx: number; ty: number; x: number; y: number }[] = [];
  let target = 'PP';
  let steps = stepsEl ? parseInt(stepsEl.value, 10) : 28;

  function drawTarget(o: CanvasRenderingContext2D, cw: number, ch: number) {
    o.clearRect(0, 0, cw, ch); o.fillStyle = '#fff';
    const cx = cw / 2, cy = ch / 2, R = Math.min(cw, ch) * 0.36;
    if (target === 'ball') {
      o.beginPath(); o.arc(cx, cy, R, 0, Math.PI * 2); o.fill();
      o.globalCompositeOperation = 'destination-out';
      o.lineWidth = Math.max(2, R * 0.06); o.strokeStyle = '#000';
      o.beginPath(); o.moveTo(cx - R, cy); o.lineTo(cx + R, cy); o.stroke();
      o.beginPath(); o.moveTo(cx, cy - R); o.lineTo(cx, cy + R); o.stroke();
      o.beginPath(); o.arc(cx - R * 1.4, cy, R * 1.7, -0.7, 0.7); o.stroke();
      o.beginPath(); o.arc(cx + R * 1.4, cy, R * 1.7, Math.PI - 0.7, Math.PI + 0.7); o.stroke();
      o.globalCompositeOperation = 'source-over';
    } else if (target === 'car') {
      const bw = R * 2.4, bh = R * 0.7, bx = cx - bw / 2, by = cy - bh / 2;
      o.fillRect(bx, by, bw, bh);
      o.beginPath(); o.moveTo(bx + bw * 0.26, by); o.lineTo(bx + bw * 0.4, by - bh * 0.7); o.lineTo(bx + bw * 0.66, by - bh * 0.7); o.lineTo(bx + bw * 0.78, by); o.closePath(); o.fill();
      o.beginPath(); o.arc(bx + bw * 0.27, by + bh, bh * 0.5, 0, Math.PI * 2); o.fill();
      o.beginPath(); o.arc(bx + bw * 0.73, by + bh, bh * 0.5, 0, Math.PI * 2); o.fill();
    } else {
      o.textAlign = 'center'; o.textBaseline = 'middle';
      const fs = Math.min(ch * 0.7, cw * 0.36);
      o.font = `500 ${fs}px "IBM Plex Mono", ui-monospace, monospace`;
      o.fillText('PP', cx, cy);
    }
  }
  function build() {
    const r = canvas.getBoundingClientRect(); w = r.width; h = r.height;
    if (w < 2 || h < 2) return;
    canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr); ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    const off = document.createElement('canvas'); off.width = Math.floor(w); off.height = Math.floor(h);
    const o = off.getContext('2d')!; drawTarget(o, off.width, off.height);
    const img = o.getImageData(0, 0, off.width, off.height).data; const gap = w < 520 ? 4 : 5;
    const ts: { x: number; y: number }[] = [];
    for (let y = 0; y < off.height; y += gap) for (let x = 0; x < off.width; x += gap) if (img[(y * off.width + x) * 4 + 3] > 128) ts.push({ x, y });
    parts = ts.map((t) => ({ tx: t.x, ty: t.y, x: Math.random() * w, y: Math.random() * h }));
  }
  function paint() {
    ctx!.clearRect(0, 0, w, h);
    for (const p of parts) {
      const d = Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y);
      ctx!.fillStyle = d < 2 ? P.accent : P.ink3;
      ctx!.fillRect(p.x, p.y, 1.7, 1.7);
    }
  }
  function loop() {
    raf = 0;
    if (dead) return;
    frame++;
    const prog = Math.min(1, frame / total);
    const e = 1 - Math.pow(1 - prog, 3);
    const jit = (1 - prog) * 14;
    for (const p of parts) {
      p.x += (p.tx - p.x) * (0.1 + 0.22 * e) + (Math.random() - 0.5) * jit;
      p.y += (p.ty - p.y) * (0.1 + 0.22 * e) + (Math.random() - 0.5) * jit;
    }
    paint();
    if (tEl) tEl.textContent = 't=' + String(Math.round((1 - prog) * 1000)).padStart(4, '0');
    if (prog < 1) raf = requestAnimationFrame(loop);
  }
  function sample() {
    cancelAnimationFrame(raf); raf = 0;
    if (reduce) { for (const p of parts) { p.x = p.tx; p.y = p.ty; } if (tEl) tEl.textContent = 't=0000'; paint(); return; }
    for (const p of parts) { p.x = Math.random() * w; p.y = Math.random() * h; }
    total = Math.max(4, steps); frame = 0; raf = requestAnimationFrame(loop);
  }

  const presets = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-target]'));
  const onPreset = (e: Event) => {
    const b = e.currentTarget as HTMLButtonElement;
    presets.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    target = b.dataset.target || 'PP'; build(); sample();
  };
  presets.forEach((b) => b.addEventListener('click', onPreset));
  const onSteps = () => { if (!stepsEl) return; steps = parseInt(stepsEl.value, 10); if (stepsVal) stepsVal.textContent = stepsEl.value; };
  stepsEl?.addEventListener('input', onSteps);
  const btn = document.getElementById('lab-sample');
  btn?.addEventListener('click', sample);
  // WHY: mobile URL-bar show/hide fires window resize on scroll; only rebuild when the canvas width changes,
  // and settle particles on their targets so a finished image is not scrambled.
  let lastW = 0;
  const ro = new ResizeObserver(() => requestAnimationFrame(() => {
    if (dead) return;
    const nw = Math.round(canvas.getBoundingClientRect().width);
    if (nw === lastW) return;
    lastW = nw;
    const animating = raf !== 0;
    build();
    if (animating) sample(); else { for (const p of parts) { p.x = p.tx; p.y = p.ty; } paint(); }
  }));
  ro.observe(canvas);
  const onTheme = () => { P = readPalette(); paint(); };
  document.addEventListener('themechange', onTheme);
  document.fonts?.ready.then(() => { if (!dead) { lastW = Math.round(canvas.getBoundingClientRect().width); build(); sample(); } });

  return () => {
    dead = true; cancelAnimationFrame(raf);
    presets.forEach((b) => b.removeEventListener('click', onPreset));
    stepsEl?.removeEventListener('input', onSteps);
    btn?.removeEventListener('click', sample);
    ro.disconnect();
    document.removeEventListener('themechange', onTheme);
  };
}
