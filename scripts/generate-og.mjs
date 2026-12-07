// Generates public/og-image.png (1200x630) for social link previews.
// Run: node scripts/generate-og.mjs
// WHY: a static social card so shared links render a real preview. Matches the v3
// "field" theme: paper ground, ink line drawings, one amber accent.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const out = join(__dirname, '..', 'public', 'og-image.png');
const mono = "'IBM Plex Mono', Menlo, 'DejaVu Sans Mono', monospace";
const ink = '#1c1b19', ink3 = '#6e6a62', paper = '#f5f3ee', accent = '#c97a06';

// ground stipple
let dots = '';
for (let i = 0; i < 260; i++) {
  const s = Math.sin(i * 127.1) * 43758.5453, r = s - Math.floor(s);
  const s2 = Math.sin(i * 311.7) * 43758.5453, r2 = s2 - Math.floor(s2);
  dots += `<rect x="${(r * 1200).toFixed(1)}" y="${(470 + r2 * r2 * 70).toFixed(1)}" width="1.6" height="1.6" fill="${ink3}" opacity="${(0.25 + 0.4 * r2).toFixed(2)}"/>`;
}
// six trajectories collapsing onto a dashed deterministic path
let fan = '';
[-90, -55, -22, 22, 55, 90].forEach((dx, i) => {
  fan += `<path d="M 930 455 C 930 400, ${930 + dx * 0.5} 360, ${930 + dx} ${300 + Math.abs(dx) * 0.4}" fill="none" stroke="#57544d" stroke-width="2"/>`;
  fan += `<circle cx="${930 + dx}" cy="${300 + Math.abs(dx) * 0.4}" r="3.5" fill="#57544d"/>`;
});

const svg = `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="${paper}"/>
  ${dots}
  <g stroke="${ink}" stroke-linecap="round" fill="none">
    <line x1="800" y1="470" x2="880" y2="270" stroke-width="2"/>
    <line x1="1060" y1="470" x2="980" y2="270" stroke-width="2"/>
  </g>
  ${fan}
  <path d="M 930 455 L 930 300" stroke="${accent}" stroke-width="3" stroke-dasharray="10 7"/>
  <rect x="912" y="452" width="36" height="26" fill="${ink}"/>
  <g stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <rect x="560" y="440" width="70" height="30" fill="${paper}" stroke-width="2.5"/>
    <polyline points="595,425 640,330 712,382 712,420" stroke-width="9"/>
    <circle cx="595" cy="425" r="8" fill="${paper}" stroke-width="2.5"/>
    <circle cx="640" cy="330" r="8" fill="${paper}" stroke-width="2.5"/>
    <circle cx="712" cy="382" r="8" fill="${paper}" stroke-width="2.5"/>
  </g>
  <rect x="700" y="444" width="26" height="26" fill="${accent}"/>
  <text x="80" y="120" font-family="${mono}" font-size="30" font-weight="500" fill="${ink}">parv patodia</text>
  <text x="80" y="200" font-family="${mono}" font-size="26" fill="${ink}">robot learning and planning.</text>
  <text x="80" y="240" font-family="${mono}" font-size="26" fill="${ink}">diffusion planners on nuPlan,</text>
  <text x="80" y="280" font-family="${mono}" font-size="26" fill="${ink}">VLA + RL for the SO-101 arm.</text>
  <rect x="72" y="318" width="454" height="34" fill="rgba(242,196,92,0.55)"/>
  <text x="80" y="344" font-family="${mono}" font-size="26" fill="${ink}">robotic manipulation intern,</text>
  <text x="80" y="384" font-family="${mono}" font-size="26" fill="${ink}">RAI Institute, from Jan 2027.</text>
  <text x="80" y="580" font-family="${mono}" font-size="22" fill="${ink3}">parvpatodia.vercel.app</text>
</svg>`;

await sharp(Buffer.from(svg)).png().toFile(out);
console.log('wrote', out);
