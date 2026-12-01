# Pop-up Atlas

A tiny paper traveller walks across an endless open pop-up book. The atlas page ahead of him folds up into the land it
prints: hinged paper trees, hills, cottages, windmills and bridges spring up on paper hinges, overshoot and settle with
a slight wobble, and fold back flat behind him. Wave Function Collapse picks every map tile so roads and rivers always
connect. Every fold makes a soft procedural paper flap.

## Run

```bash
npm install
npm run dev          # http://localhost:5173/  (development)
npm run build        # production build -> dist/
npm run preview      # serve dist/ at http://localhost:4173/
```

`dist/` is static: serve it from any web server or path (it uses relative URLs). Open it over http(s), not `file://`
(the glTF models are fetched).

## Play

The page opens on a **start menu**: a wooden signpost (Start, How to play, EN / ไทย, sound on/off, world classic seed 7 / random) over a still captured from the game. The menu is HTML/CSS + a 3 kB gzip boot script + one 131 kB WebP still (with a 322-byte inline placeholder) — no three.js, no models, no audio. How to play is its own page (controls, the three quest kinds, tips; Back or Esc returns). Choices are remembered in localStorage. The game (~313 kB gzip) is fetched only on Start. `?play` or `?capture` skip the menu.

- **WASD / arrow keys:** walk
- **Click / tap the page:** walk there (a small paper pin marks the spot)
- **E** (or click an NPC with a paper **…** tag): talk; **E / Space / Enter / click** continue, **Esc** or walking ends it
- **Quests:** talkable NPCs offer one each (accept with **1** / click). Collect pieces by walking over them; **E** reads a torn page or opens a chest; answer riddles with **1-3** or **↑↓ + E**. The card top-left points the way; rewards are Golden Pages (top-right).
- **M:** mute / unmute (sound starts after your first key press or click)

URL switches: `?seed=N` (another world), `?mute` (start muted), `?play` (skip the start menu), `?lang=th` (area names in Thai), `?stats` (fps / CPU ms / pixel ratio overlay), `?pr=1` (pin the pixel ratio;
the default adapts between 0.7 and 1.25 to hold 60 fps), `?msaa=0|2|4`, `?noatlas` (performance A/B),
`?capture` (no hint; used by the capture tools).

## How it is built

| Part | Files |
|---|---|
| Engine: renderer, light, tilt-shift lens, follow camera, input, capture hook (`window.__atlas`) | `src/main.js` |
| Infinite WFC (all 81 road/river socket shapes × 6 biomes: never contradicts, never backtracks) | `src/world/wfc.js` |
| Streaming: tiles collapse, build, rise ahead, fold behind; occlusion duck; walk queries | `src/world/stream.js`, `src/world/layout.js` |
| Fold choreography + paper springs | `src/world/motion.js` |
| Tiles: printed atlas ground, 30 piece kinds, hamlets, bridges | `src/world/tiles.js`, `src/world/ground.js`, `src/world/pieces/*` |
| Traveller + landmarks (Blender 5.3 `bpy` → glTF, hinge pivots, fold clips) | `blender/*.py`, `public/models/*.glb`, `src/hero/*`, `src/world/landmarks.js` |
| Procedural Web Audio page-flip folds + footsteps, offline render for captures | `src/audio/sound.js` |
| Area names: a pop-up paper banner per 3×3-tile area, named after its biome (deterministic) | `src/world/labels.js` |
| NPCs: 8 paper-puppet roles beside the roads, ambient lines + conversations (EN / `?lang=th`) | `src/world/npcs.js` |
| Speech bubbles: paper cards that fold in (mid-right ambient, bottom-centre conversation, choices) | `src/ui/bubbles.js` |
| Quests: collect / treasure chest / story-riddle, Golden Pages; quest card + direction arrow | `src/world/quests.js`, `src/ui/hud.js` |
| Performance: settled tiles baked → 4×4-tile chunks → one print atlas; shader wind sway; shadow proxies | `src/world/bake.js`, `src/world/chunks.js`, `src/world/atlas.js` |
| Papercraft kit (MIT, from the papercraft skill; small patches marked `[Pop-up Atlas patch]`) | `src/papercraft/lib/*` |

Rebuild the Blender assets: `pip install bpy==5.3.0` then `python3 blender/traveller.py` and
`python3 blender/landmarks.py`.

Review tools: `tools/shot.py` (deterministic frames), `tools/video.py` (30 s gameplay capture with sound),
`tools/ab.sh` (blind A/B sheets), `tools/motion/sim.mjs` (spring + wave numbers), `tools/audio/*` (sound analysis).
The full decision log is `log/LOG.md`; the paper spec and targets are `docs/SPEC.md`.
