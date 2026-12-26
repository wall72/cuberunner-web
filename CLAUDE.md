# Cube Runner — project notes

Second game of the classic mobile 3D chapter (sibling: Bloxorz; PalmOS
ports Summing … Alchemy). Keep the bright series look, `logic.js` + tests,
vanilla JS UI, localStorage keys prefixed `cuberunner-`, Apps Script
leaderboard, PWA, GitHub Pages via Actions. Rendering is three.js r160
vendored as `three.min.js` (UMD build, deprecation warn stripped, MIT
header kept) — no CDN, so the PWA works offline.

Rules that must not drift:

- Endless runner v1: 3 lanes (centres x = -2.2/0/+2.2 m, track 7.4 m wide),
  cube 0.9 m auto-runs, steer by swipe/flick/drag, ◀ ▶ buttons, arrows/A-D.
  Score = whole metres. Records need >= 10 m and rank by distance desc,
  then seconds asc, then newest, per mode. Rules are stated in README and
  How to Play; keep in sync.
- Speed: `min(cap, start + distance * rate)` — normal 10 -> 25 m/s
  (rate 0.012), hard 14 -> 31 m/s (rate 0.016). Lane change 0.16 s
  (lateral 13.75 m/s). Drag steering is continuous and snaps to the
  nearest lane on release; a quick flick (>44 px, <260 ms) is one lane.
- Fair generation: obstacle rows, first row at 42 m. Every row leaves a
  gap lane free, the gap moves at most one lane per row, row spacing
  normal 16->12 m (+0..5), hard 13->10 m (+0..3.5); two-blocked-lane
  probability normal 0.25->0.65 (800 m ramp), hard 0.45->0.75 (600 m).
  Generation throws if the invariant breaks. Simulation (seed base
  20261226, 1,000 runs/mode): perfect gap-following autopilot 0 crashes
  to the 3,000 m cap both modes; human-ish autopilot (reaction delay
  mean 0.30 s sampled per row, 3% wrong-lane first) normal
  min/p25/med/p75/max 424/767/878/1007/1579 m, hard 68/272/360/444/740 m.
  Do not weaken the invariant or the test bands without re-running it.
- `logic.js` is the source of truth: `step()` substeps so each increment
  is < 0.25 m (no tunnelling at any frame rate), AABB collision, edge
  contact is safe. The renderer only draws state (world scrolls, cube
  near z=0, obstacle z = -(dist - distance)); obstacle visual width/depth
  must match the logic footprint (1.5 x 0.9 m), only height varies by kind
  (block 1.2, barrier 0.75, pillar 2.2).
- No mid-run save: refresh starts a fresh ready run. Persisted keys are
  only `cuberunner-leaderboard`, `-playerName`, `-language`, `-mode`.
  `window.cubeRunnerGame` is exposed for e2e tests.
- Shell changes bump `sw.js` CACHE (`cuberunner-v1`) and the e2e cache
  expectation in the same patch. `three.min.js` is part of the shell and
  of the pages.yml copy list.
