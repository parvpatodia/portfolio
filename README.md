# Parv Patodia Portfolio

Personal portfolio site built with Astro. Robot exhibits in three.js.

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:4321 in your browser.

## Build for production

```bash
npm run build
```

Output goes to `./dist`.

## Deploy

Live at https://parvpatodia.vercel.app. Vercel builds and deploys every push to `main`
(`npm run build`, output `dist`, see `vercel.json`).

## Updating content

- **Projects, experience, writing, stack**: `src/data/projects.ts`. Every page reads from it.
- **Page copy**: `src/pages/*.astro` (home intro, story, beyond, contact, lab).
- **OG image**: `node scripts/generate-og.mjs` rewrites `public/og-image.png`.
- **Résumé**: `tectonic scripts/resume/resume.tex --outdir public` rewrites `public/resume.pdf`. Its facts mirror `src/data/projects.ts`; change both together.
- **Sitemap**: `public/sitemap.xml` is hand-kept; add a line for each new `/work/<slug>`.

## 3D robots

The home field and the Φ, Robocurve and av-policy-lab pages render real robot models with three.js
(`src/scripts/field3d.ts`, lazy-loaded only when WebGL works; otherwise the 2D canvas drawings in
`src/scripts/exhibits.ts` are used).

- `python3 scripts/robots/build.py <dir>` converts the SO-101 MJCF and the YAM URDF (plus STL meshes)
  into glTF with one node per body; `scripts/robots/pack.sh` simplifies and compresses them into
  `public/robots/*.glb`. Source CAD: SO-101 by TheRobotStudio (Apache-2.0), YAM by I2RT (MIT).
- `python3 scripts/robots/solve_poses.py` solves the keyframe joint angles by inverse kinematics on
  those same chains (needs numpy and scipy).

## Tech stack

- Astro 6 (static) with ClientRouter view transitions
- three.js 0.170 for the 3D exhibits; plain TypeScript canvas for the rest
- IBM Plex Mono (Google Fonts)
