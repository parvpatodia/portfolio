# SPEC: portfolio v3, "the field"

Date: 2026-12-06. Mode: BUILD. Branch: `feat/field-redesign`.

## Goal
Rebuild parvpatodia.vercel.app on the ideas behind chris.vg (reference: chris.vg and chris.vg/lelamp),
translated to Parv's work, and refresh all content from primary sources (repos, phi org, newest
resumes, LinkedIn if Parv signs in).

## What we take from the reference (concepts, not its look)
| chris.vg | v3 for Parv |
|---|---|
| Home is a physics scene: each robot he built stands on a grass field and links to its page | Home is a "field": each project is a small live line-drawn mechanism standing on a lidar-stipple ground (SO-101 arm, diffusion trajectory fan, pose skeleton, gait leg + tendon, ViT patch grid). Hover labels it, click opens it. |
| One mono family, small type, warm paper ground | IBM Plex Mono only. Paper ground, ink text, one amber accent. |
| Highlighter marks on a few phrases, drawn in on scroll | `<mark>` highlighter, drawn in once per page view, 2 to 4 per page. |
| Project page: name, category · year, one line, one framed exhibit, links, back home | `/work/[slug]`: same skeleton, plus results with numbers and stack, because recruiters read the numbers. The framed exhibit is the same mechanism, large. |
| Quiet chrome: name top-left, local clock bottom-left, links bottom-right | Same chrome. Clock is America/Los_Angeles, "san jose". |

## Hard constraints (CLAUDE.md frontend defaults)
- At most 2 font families (v3 uses 1). At most 3 text sizes: 13px meta, 15px body, 20px titles. Body >= 13px.
- No pill badges, no eyebrow kickers above headings, no nested cards (v3 has no cards).
- AA contrast both themes, focus-visible, keyboard reachable, reduced-motion renders a static frame.
- Every rAF loop stops offscreen and when the tab is hidden.
- Canvas is decoration: `aria-hidden`; every exhibit has a real link in the DOM list.
- Figures are labelled "schematic" where they illustrate a mechanism, never passed off as real policy output.
- No em dashes in prose; en dash only in date ranges.
- Content rules: every number traces to a repo file, log, or the current resume. Mirai stays off (NDA clause 11).
  Φ: claim only Parv's VLA + RL work; "one of four founders". Private repos are not linked.

## Routes
- `/` field + intro (with marks) + project index + now / before lines.
- `/work` full index: projects, more, experience, education, writing, stack, live GitHub feed.
- `/work/[slug]` for featured projects, generated from `src/data/projects.ts`.
- `/story`, `/beyond`, `/contact`, `/lab` kept (no broken URLs), restyled. Lab keeps the diffusion sampler.
- Removed: cursor ring, grain, magnetic buttons, diffusion-name hero, cmd-K, drive and shot mini-games.

## Architecture
- `src/data/projects.ts` single source for project data (work index + slug pages + home index).
- `src/scripts/exhibits.ts` pure draw functions `draw(ctx, t, box, opts)` per exhibit, shared by home field and project figures.
- `src/layouts/Base.astro` replaces V2Layout: meta/OG/JSON-LD carried over, chrome, theme toggle, all client JS via `astro:page-load` / `astro:before-swap`.
- `src/styles/site.css` replaces v2.css. Tokens on `:root`, dark via `[data-theme=dark]` and `prefers-color-scheme`.

## Done means
1. `npm run build` passes; 0 console errors on every route.
2. Screenshots at 1440 and 375 for home, work, one project page, story, contact, both themes; no horizontal scroll at 375.
3. Every external link resolves (curl 200).
4. Adversarial review of the diff (correctness + claims vs sources), all findings fixed.
5. Deployed via push to main; live site checked with a cache-buster.
6. LESSONS.md lessons + metrics line.
