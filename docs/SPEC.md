# Pop-up Atlas — paper spec and component checklist

## Paper spec (papercraft skill §3)

```text
BRIEF      An endless open pop-up book (an atlas) walked by a tiny paper traveller. Must: terrain tiles hinged on the
           page that spring up ahead (overshoot + wobble) and fold flat behind; WFC so neighbours connect; matte
           cardstock, limited warm palette, visible edges + fibre, layered cut-paper silhouettes, soft shadows between
           layers; high-angle tilt-shift, strong DOF; warm (lantern) key + cool fill; paper flap per fold with varied
           pitch; WASD or click-to-walk; smooth follow camera. Must-not: physical-looking UI, brand assets, gloss.
           References: 5 generated concept frames (Higgsfield gpt_image_2_6, see LOG) = direction (papercraft kind);
           measurable target = the skill's shipped-game gallery frames (refs/gallery) — real papercraft renders.
SUBJECT    An atlas whose map pages fold up into the land they print. Twist: the page is a MAP first — the printed
           tile (river, road, field, contour) is what the pop-up stands on, and folding back returns it to a map.
           Read first: the traveller on the road, the wave of tiles rising ahead of him.
STOCK      Cream cartridge page (fibre 1.5, mottle 0.08); pieces 0.08u cardstock with cream core; water = teal paper.
PALETTE    page #e6d6b4 / page shade #cdb98f; lead family terracotta-ochre #c9643a #d99a46 #e8b864; contrast accents
           sage #7f9468 / deep moss #55704f, teal #3f7f7a; ink #2e1d12; shadow tint (warm key / cool fill) #4b3a55;
           haze #d9c4a0. Lantern glow #ffc46a.
LIGHT      Key: warm lantern #ffc58c, az ~55° off camera axis (from the left), elev ~42°, i 3.2. Fill: cool #9fb3d6,
           frontal, ratio ~0.3. Sky hemi warm/cool. Shadow leak #4b3a55 (lilac-umber, never grey).
LENS       fov 26, pitch 48, dist 60; sharp band ~40 % (focusHeight 0.55-0.75), maxBlur 16 px @1080; blurred standing
           pieces overlap the bottom edge (tiles still up just behind the hero before they fold).
FORMAT     Live: window (16:9 authored). Captures 1600x900 review, 1920x1080 video 30 fps 30 s.
GROUND     The open book: cream page with printed atlas marks (graticule, compass ticks, contour hatching) and a book
           gutter crease every 6 tiles. Each 10u tile prints its own map square: washes by biome, torn-paper road,
           teal river with pale torn banks, field furrows; continuous across tile seams (world-space noise).
LAYOUT     Leading lines = WFC road + river networks (bend twice per frame); biomes meadow/forest/hills/village/
           fields/orchard grouped by WFC adjacency weights; hero lower-right third; 100-250 pieces in frame.
MOTION     Each piece on a FlapSpring hinge: rise 8-15 % overshoot, 2-3 quiver cycles, settled ≤1 s, stagger
           0.05-0.1 s near-first; fold-back softer, one slap. Wave front: tiles rise in order of distance ahead.
           Camera: critically damped follow (0.3 s), still-zone, no bob.
LIFE       Lantern-light fireflies/motes near water, birds crossing, smoke from chimneys, drifting leaves (3-4 kinds).
TYPES      Crossed trees/pines; layered sails (hills); box-fold houses; built bridge (deck + parapets, walkable);
           cards: bushes, rocks, reeds, fences, signposts, lanterns, wells, sheep; hero = 3D paper model.
SOUND      Procedural Web Audio paper flaps (rise: crisp, pitch from size ± jitter; fold: dull), ≥0.06 s between
           voices grouped per tile, soft footsteps on paper; master quiet.
BANNED     gloss/specular, grey/black shadows, colour fog, white sticker halos, edge-on slivers, stamped clones in view,
           saturated game green, text/brand marks, HUD chrome that looks physical, scaling/fading pop-in.
QA         Frames: settled hero frame, mid-rise wave, wide, fold-back behind, bridge crossing; video 30 s.
```

## Component checklist (measurable targets)

| # | Component | Owner (files) | Targets |
|---|-----------|---------------|---------|
| C1 | Core engine: renderer, light, lens, loop, camera follow, input (WASD + click), capture hook | lead: `src/main.js`, `src/core/*` | 60 fps live loop at 1600x900 on mid-range iGPU budget (≤ 8 ms CPU/frame here); dt clamp [0,0.05]; camera follow critically damped, no overshoot; click-to-walk reaches target ±0.5u |
| C2 | WFC + streaming | lead: `src/world/wfc.js`, `src/world/stream.js` | 0 socket mismatches across all collapsed neighbours (asserted); never a contradiction; tiles ahead risen before entering frame top; tiles > 8u behind fold flat; streaming ≤ 4 ms/frame budget |
| C3 | Tiles + pieces + printed ground | agent `tiles`: `src/world/tiles.js`, `src/world/pieces/*`, `src/world/ground.js` | 15-25 piece kinds, 4-6 variants each; 100-250 standing cards in frame; barePct ≤ 55; layered prints 3+ values; seams invisible |
| C4 | Traveller + Blender assets | agent `blender`: `blender/*`, `public/models/*`, `src/hero/*` | glTF from Blender with hinge pivots + fold clips; hero 6-10 % frame height; readable face; no card clips walking; stride synced to distance |
| C5 | Fold motion feel | agent `motion` (review) via `src/world/motion.js` | overshoot 8-15 %, settle ≤ 1.0 s, stagger 0.05-0.1 s |
| C6 | Sound | agent `sound`: `src/audio/*` | every fold → a flap; pitch varies (σ ≥ 2 semitones across a wave); never > ~10 voices/s; peak ≤ -6 dBFS |
| C7 | Look/grade | lead + critics | measure.py gates: clipped < 1 %, focusHeight 0.55-0.75, shadow hue not neutral |
| C8 | Performance | lead | steady 60 fps on mid-range laptop: draw calls ≤ ~600, prints cached per variant, no per-frame allocation spikes |
