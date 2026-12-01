# Pop-up Atlas — append-only log

Rules: append only; each entry = time (Asia/Bangkok), who, what, why, result. User's explicit instructions override critics.

## 2026-11-25 00:45 lead — setup + assumptions
- Papercraft skill installed (v0.6.0) and read; build follows its laws, kit in `src/papercraft/lib` (MIT).
- ASSUMPTION A1: Codex CLI is not installed and needs an OpenAI key we don't have. Concept frames were generated with
  the user's connected Higgsfield account (gpt_image_2_6, 5 × 0.75 credits = 3.75 credits) as the closest equivalent.
  Prompts: see the tool call (diorama overview, river+bridge close-up, dusk village, hinged tile grid, traveller design).
- ASSUMPTION A2: the cloud workspace's network allowlist blocks the Higgsfield CDN and all image sites, so neither
  the generated concepts nor web photos of real pop-up books can be saved as files. They were viewed as direction
  only (shown to the user). The blind A/B target set is the skill's gallery (`refs/gallery/*.jpg`): frames from a
  shipped papercraft game, the closest "real" papercraft reference available offline.
- ASSUMPTION A3: Blender desktop isn't available; Blender 5.3 is used headless as the `bpy` Python module
  (pip). Blender authors the traveller (and constructions where it helps) with hinge pivots + fold clips → glTF.
- ASSUMPTION A4: "imagegen paper textures, printed details" → procedural instead (skill `paper_textures.py` +
  the kit's canvas prints); imagegen output can't reach the build (A2).
- ASSUMPTION A5: performance can't be measured on a real mid-range laptop here (headless Chrome, software GL,
  2 CPUs). We measure CPU frame time + draw calls + triangle counts and budget for an iGPU; real fps is reported as
  unverified.
- ASSUMPTION A6: "endless open book" = infinite page plane with a gutter crease every 6 tiles (the book's spreads);
  ground tiles stay printed flat (a map), only the pop-up pieces fold.

## 2026-11-25 01:20 lead — skeleton running
- Engine (`src/main.js`), WFC (`src/world/wfc.js`: 411 tiles = all 81 socket shapes × biomes, so contradiction is
  impossible; min-entropy observe + neighbour re-filter; 0 mismatches over 1664 pairs in a 200-step walk test, ~0.1 ms
  per step), stream (`src/world/stream.js`: gen R 6.5 cells, build R 5.2, up R 30 m, fold when >9 m behind the
  travel direction, hysteresis 3 m), layout (`src/world/layout.js`), capture tool (`tools/shot.py`).
- First frame: pipeline works (hinges, PCSS shadows, tilt-shift). Placeholder content: one tree print, visible tile
  seams, stick hero, no river visible in frame. Baseline commit in git (project is a git repo for reverts).
- Next: sub-agents per component — tiles (C3), blender (C4), sound (C6); motion (C5) after; critics after.

## 2026-11-25 01:45 lead — performance pass 1 (C8) + motion module
- Draw calls at the settled hero frame: 3778 → 1327 by baking settled tiles into one mesh per material
  (`src/world/bake.js`; unbaked the moment a tile rises or folds; tiles within 11 m of the walker stay live so foliage
  sways). Visual A/B before/after: identical frame (checked at 100 %). Tris 609k → 337k (flat far pieces stop
  casting). Kept.
- Kit patch: `hinge()` now reads `h.spring` live so the choreography can swap springs (`src/world/motion.js`, owned by
  the future motion agent).
- `tools/route.js`: road-following autopilot for the 30 s gameplay capture (opening wave, roads, a pause, one
  click-to-walk).

## 2026-11-25 01:06 sound — C6 sound engine, capture audio path, measurements
- Files: `src/audio/sound.js` (createSound, same contract + capture API), `tools/audio/analyze.py` (numpy WAV metrics),
  `tools/audio/render_walk.py` (records a real 30 s sim walk in headless Chrome, renders mix + flap/step stems, analyses).
- Design: fold events go into a pool per direction; a seeded scheduler voices each pool as ONE "riffle" per slot
  (slots 0.11-0.16 s apart): lead = nearest/largest/rising event, plus 0-3 quieter sub-flaps 20-40 ms behind it by count
  (1 / 2-3 / 4-7 / 8+ events), level x (1 + 0.1 log2 count). Voice cap 16, pooled events older than 0.5 s are absorbed.
  Pitch = size (-10 st per unit size, big = lower) + seeded jitter +-4.6 st, never < 0.8 st from the previous lead,
  applied with playbackRate so all filter centres move. Bank: 24 flaps (up/down x 3 sizes x 4 seeds; rise = crisper
  kit flap + 3 flutter puffs at the 4.5 Hz quiver; fold = duller, -9 dB, one landing slap) + 8 steps (paper scuff,
  hollow wood tap), filled on 2-variant timers after unlock (never blocks a frame). Distance gain 1/(1+(d/14)^2),
  air low-pass 6 kHz -> 1.8 kHz over 35 m, pan dx/16 at half range. Chain: room IR (kit's 50 ms table) -> master (mute)
  -> tanh limiter with a hard -6 dBFS ceiling. Room tone ~-64 dBFS RMS below 240 Hz.
- ASSUMPTION S1: footfalls every 1.2 u of `walked` (phase 0.6), not 0.6 u: traveller.js `stride()` puts a footfall
  every 1.2 u (ph = walked/1.2*pi), and 0.6 u at 5.6 u/s would be 9.3 steps/s. Tunable: `sound.SOUND.stepLen`.
- ASSUMPTION S2: hh.x / hh.z are world coordinates (true in the placeholder tiles.js); missing -> treated as at the
  listener. Sizes seen so far: only 0.3 and 0.55 — tiles agent: please spread `.size` over 0..1 (houses/hills ~0.7-0.9,
  tabs/flowers ~0.15) for more pitch range; the sound reads it directly.
- Measured (30 s real sim walk, `capture/audio/walk.wav`): peak -18.4 dBFS, RMS -46.4 dBFS, onsets 3.8/s (max 9 in any
  1 s; raw hinge starts 29/s, max 235 in 1 s), flap centroid spread sigma 2.53 st (densest 40-onset window 2.55 st;
  scheduler lead pitch sigma 2.54 st, min consecutive lead step 0.84 st), energy above 6 kHz -29.8 dB (0.1 %), steps peak
  -40 dBFS (~21 dB under the flaps). Iterations: master +6 dB (flaps were -25 dBFS peak); steps -3.7 dB; pitch from
  playbackRate + wider jitter (centroid sigma 1.58 -> 2.06 st); size slope -6 -> -10 st (2.43 -> 2.93 st, kept);
  room tone -59 -> -64 dBFS with a seamless loop (it was creating false onsets).
- LEAD — how to capture audio for the video (the sim clock is the only clock):
    in the page, before the first frame:   a.sound.setClock(() => a.time()); a.restart(); a.sound.record(true); const t0 = a.time();
    step frames as usual (a.step(1/30) ...), then:
        const b64 = await a.sound.renderWav(a.sound.events(), SEC, { offset: t0 });   // 48 kHz stereo 16-bit WAV, base64
    in Python:  open('capture/NAME.wav','wb').write(base64.b64decode(pg.evaluate('...returns b64...')))
    mux:  ffmpeg -y -i capture/NAME.mp4 -i capture/NAME.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart capture/NAME_av.mp4
  record() works without unlock (headless needs no gesture). renderWav uses the same bank, scheduler and chain as live
  (replayed on a 60 Hz frame clock); a 30 s render takes ~3 s here. `a.sound.lastRender()` returns its stats; stems:
  renderWav(ev, SEC, { offset: t0, only: 'flap' | 'step' }). Do not normalise the mix (the skill: paper +4 dB, music -4,
  loudnorm -16 LUFS only when music exists); peaks are already <= -6 dBFS by construction.
- Note: in my steered test walk the traveller produced only 52 footfalls in 30 s (~63 u walked of ~167 possible), so he
  was blocked a lot of the time (flap events also stop for several seconds). May be my steering plan; worth a look.

## 2026-11-25 01:12 motion — C5 fold feel + choreography (src/world/motion.js, tools/motion/sim.mjs)
Measured with `node tools/motion/sim.mjs` (spring per size, stagger timeline, and a replay of stream.js's raise/fold rule
on the real camera frame: corners rel. walker TL[-39,-33] TR[25,-33] BR[14,7] BL[-28,7], camera lag ~1.8 m;
`--old` = lead's first values, `--fix-travel` = with the stream fix proposed below). Captures: capture/motion/f1-f4
(opening 0.35/0.6/0.9/1.4 s), w1-w3 (walking up, fold-back at the bottom), t1-t2 (U-turn: tiles in his path stand).
- SPRING (makeSpring = kit FlapSpring, crease friction x1.3, rise damping x1.08, seeded +-3 % rise speed and an
  independent +-3 % quiver rate; was a sequential (k%7) jitter of +-1.5 %, i.e. neighbours in lockstep):
    size | overshoot % before->after | reversals >= 0.5 deg | settle |p-1|<0.002 s | fall: twitch / land / slap / still
    0.15 | 11.5 -> 10.8 | 6 -> 5 | 0.96 -> 0.85 | 2.1 % / 0.52 s / 1.4 % / 0.65 s
    0.30 | 12.0 -> 12.0 | 6 -> 5 | 0.97 -> 0.87 | 2.1 % / 0.55 s / 1.4 % / 0.69 s
    0.45 | 12.7 -> 12.4 | 6 -> 5 | 0.99 -> 0.88 | 2.1 % / 0.59 s / 1.4 % / 0.74 s
    0.60 | 13.0 -> 12.8 | 6 -> 5 | 1.00 -> 0.89 | 2.1 % / 0.63 s / 1.4 % / 0.79 s
    0.75+| 13.3 -> 13.4 | 6 -> 5 | 1.02 -> 0.90 | 2.0 % / 0.66 s / 1.4 % / 0.82 s
  i.e. 2.5 quiver cycles (4.5 Hz, swings ~10, -6, 3.5, -2, 1 deg), first upright 0.22-0.25 s, no p < 0, no NaN, dt 0.05
  identical to dt 1/240 (sub-stepped), mid-rise retarget continuous. Calmer tail (law 10); fall unchanged (1.4 % slap).
- STAGGER: pieceDelay(h, up, ord, n): 0.075 s between successive pieces (span cap 0.6 s), folds 0.045 s (cap 0.36 s) in
  reverse order, + a fixed seeded nudge <= 0.012 s from (h.x, h.z) (h.jit wins if tiles sets it). Tile at 14 m, 7
  pieces: rises start 0.20 0.28 0.35 0.43 0.50 0.57 0.65 s; folds 0.27 ... 0.00 s, last piece flat ~0.97 s.
  Opening ring: tileDelay 0.02 s/m from 4 m (was 0.012 from 6): 10 m 0.12 s, 20 m 0.32, 30 m 0.52 (the skill's diorama
  opening rate); folds close outward from his track at 0.012 s/m beyond the fold line (was all at once).
- RAISE/FOLD (only MOTION values; stream.js untouched):
  * BUG in stream.js (worked around): lim = behind + (rec.up ? 0 : hysteresis) is a REVERSED band with hysteresis +3
    (fold at 9 m, re-rise below 12 m): tiles 9-12 m back flipped every frame. Measured 480 flips < 2 s apart in 6 s of
    walking up-screen (old) -> 0. MOTION.hysteresis is now a getter returning a negative number (real hysteresis 4 m).
  * MOTION.behind is a getter: the fold line follows the frame (frame's farthest point behind him along -travel + lag
    - 4 m, clamped 7..29 m): up-screen 7 m (was 9: fold happened below the frame edge, 6 % of a folding tile in frame
    mid-fold -> 27 %), sideways ~29 m (the trailing side of the frame stays standing), toward the camera 29 m.
  * turn hold: while the heading swings > 1.2 rad/s the fold line jumps to 60 m (nothing folds) and eases back over
    2.5 s; flat tiles are not raised by it. Jiggling left/right in place: 1204 flips -> 16 (0 visible within 1 s).
  * upRadius 30 -> 34: frame area on flat tiles 34 % -> 23 % walking up, rises seen in frame 81 -> 86 %.
  Replay after (flips | flicker <2 s / visible <1 s | rises seen | folds seen (tile area in frame mid-fold) | bare):
    up-screen 6 s       42 | 0 / 0 | 86 % | 71 % (27 %) | 23 %     (old: 510 | 480 / 384 | 81 % | 80 % (6 %) | 34 %)
    sideways 6 s        45 | 0 / 0 | 14 % | 63 % (33 %) | 21 %     (old: 582 | 546 / 435 | ... | 62 %)
    up, U-turn, down   108 | 10 / 7 (= the row he walks back into rising) | 17 %  (old: 769 | 722 / 298 | 32 %)
- REQUESTS to lead (stream.js):
  1. TRAVEL BUG: `travel.normalize()` every frame means an exact reversal (W then S, or starting with S) never turns
     the travel vector: it stays (0,-1) while he walks +z, so the tiles he walks into stay FOLDED (seen in a capture).
     motion.js detects it (real motion vs travel < -0.3 -> nothing folds, everything in the radius rises) as a stopgap.
     Fix: smooth an unnormalised `raw` vector and set travel = raw / |raw| when |raw| > 0.05 (sim --fix-travel: down-
     screen walking then folds behind with 51 % of the tile in frame mid-fold, 0 flicker).
  2. Pass n to pieceDelay: `pieceDelay(h, up, ord, n)` (n = rec.t.pieces.length). Without it the span is a fixed
     0.45 s / 0.27 s, so gaps are 0.45/(n-1): 0.22 s for 3 pieces, 0.035 s for 14 (target 0.05-0.1).
  3. Fix the hysteresis sign properly if you like (lim = behind + (rec.up ? 0 : hysteresis) with hysteresis < 0 is
     what motion.js now feeds; if you flip the formula, flip MOTION.hysteresis's sign with it).
  4. The getters read window.__atlas.stream.travel / .time() / .heroPos; nicer: stream.update sets MOTION.travel,
     MOTION.time and MOTION.hero (fields exist; motion.js prefers them when set).
- Assumption: "nearest-camera first" = h.order from tiles (0 = rises first); motion.js does not re-sort.

## 2026-11-25 02:20 lead — motion merged + stream fixes (from motion agent requests)
- Merged motion.js (springs: 11-13 % overshoot, 2.5 quiver cycles, settle 0.85-0.9 s; stagger 0.075 s rise / 0.045 s
  fold; frame-aware fold line 7-29 m; turn hold). Flicker flips in 6 s up-screen walk: 480 → 0.
- stream.js: travel direction now smooths an un-normalised vector (a W→S reversal turns it round; before, it never
  flipped and the tiles he walked into stayed folded); pieceDelay gets the tile's piece count; stream sets
  MOTION.travel/time/hero directly (motion.js no longer needs the capture hook). Kept the motion agent's negative
  hysteresis convention unchanged (formula + sign consistent).
- Sound merged earlier (peak -18.4 dBFS, 3.8 onsets/s, pitch σ 2.53 st). Open issue it reported: walker often blocked
  in its steered test → investigate after tiles land.

## 2026-11-25 01:35 blender — traveller (Blender glTF) + 2 pop-up landmarks with fold clips
- NEW blender/printkit.py (numpy/PIL port of the kit's layered print: per-layer soft warm shadow, lit-side lip, far-side
  shade band; fibre from the skill's paper_textures.py cardstock detail; inner shade; printed cut edge = thin warm-brown
  line at the silhouette + pale highlight on the edges facing the key only, none on folds; side swatches = cream/ochre core),
  blender/cardkit.py (cards extruded from outlines in bpy, authored in three.js space and converted, pivot empties, glb
  export with `card` extras {outline, thickness} so three.js can run K.cardClips), blender/traveller.py, blender/landmarks.py.
  Rebuild: `python3 blender/traveller.py` (16 s) / `python3 blender/landmarks.py` (8 s). Atlases in blender/tex/.
- TRAVELLER public/models/traveller.glb 225 KB (1024 JPEG atlas + 256 glow mask), 18 cards, 1956 tris, 1 material
  + lantern material. Storybook traveller: pointed terracotta hood (#c9643a / #a84a2a, stitched rim, ochre tassel),
  printed face (dark eyes + catch-lights, brows, cheeks, smile, hair fringe), capelet + cloak open over a cream tunic,
  belt, ochre satchel on a strap, teal-green hose (a contrast accent against the terracotta-ochre world), dark boots,
  a lantern (#ffc46a pane, emissive) hanging in front of the right hand. Every part a front card + a profile card
  wholly behind it; layers rim 0.24 > face 0.16 > hood 0.08 > cloak 0 > legs -0.21 > cape -0.47; arms on shoulder
  pivots beside the cloak (x 0.53, cloak <= 0.405), legs on hips that scissor. Pivots: body, head, hip_L/R,
  shoulder_L/R (identity rest; stride sets rotation.x). Optional Blender action `walk` is exported but NOT played.
- src/hero/traveller.js: GLTFLoader from `${BASE_URL}models/traveller.glb`; src/hero/gltf-paper.js swaps the glTF
  materials for K.paperMaterial({ map: atlas, normalMap: stock fibre on uv1 }) (+ emissive mask for panes), parses
  extras, cast/receive shadows. Stride from distance: step 1.3 model units, stance angle asin-linear (foot holds still),
  swing smoothstep, max 41.5 deg, arms x0.62 opposite, lantern arm x0.3 of that, nod 0.03 rad, bob 0.045.
  Model scaled 0.9 in the world (height reported 3.24): at 3.6 it measured 10.7 % of the 1600x900 frame (above the
  6-10 % target); now 9.6 % standing, 8.3-8.8 % walking (projected vertex bbox at the default camera).
  NOTE lead: HERO_H follows hero.height, so walk speed is 10 % slower than with the 3.6 placeholder.
- CLIP CHECK: python port of cardClips in traveller.py (standing + 48 poses over 2 strides) CLEAN; in the page
  `scene.getObjectByName('traveller').userData.clips()` (K.cardClips over the same poses on the loaded glb) -> [].
  Fixed on the way: hood side card cut through the cloak top (trimmed to y >= 2.025); legs within lim of the hem when
  swung forward 41 deg (legs moved back to z -0.21).
- LANDMARKS public/models/landmarks.glb 175 KB, 360 tris, kinds windmill (7.5 tall + sails r 3.9 on a hub 4.6 up) and
  tower (9.6). Box-fold nets with hinge empties on every shared edge; Blender slotted actions `fold_windmill`,
  `fold_tower` (quaternion keys, 1 s = p): sides p 0.08-0.48, back halves 0.30-0.66, cap/roof triangles 0.56-0.98 —
  nothing passes through anything (checked p 0, .3, .55, .8, 1 in captures). Folded flat (p 0) the net lies in the
  front's plane: windmill ~11.4 wide x 7.5, tower ~10 x 9.6. Windmill sails turn ~0.3 rad/s once p > 0.9 (per rendered
  frame, deterministic). Lit windows use the emissive mask (0.55).
- API for the tiles agent (ctx.landmarks, src/world/landmarks.js):
    lib.kinds -> ['tower', 'windmill'];  const L = lib.make(kind, rnd) -> { node, height, solidR, solid: [x, z, r] }
    node stands on y = 0, front panel in z = 0 facing +z with its base = the fold line; the volume is BEHIND it (z < 0):
    put node straight on K.hinge(node, { at, yaw, size: ~0.8 }) — hinge() calls node.userData.follow(p) every update.
    Walker block: solid is local to the node (centre z -1.3 windmill / -1.25 tower, r 1.9 / 1.8): rotate by yaw.
    Suggested biomes: windmill -> fields (also meadow edges), tower -> hills (also village squares). At most one per
    tile, ~1 per 6-10 tiles; needs ~6 u of clear page each side of the hinge for the flat net. Don't scale above ~1.1.
- Captures (capture/blender/): studio_final.png (front / 3/4 / side / back at mid-stride), final_hero.png,
  final_walk.png, lm_row.png (fold p 0 / .3 / .55 / .8 / 1), lm_mid.png, lm_close.png, lm_twr.png.
- Assumptions: no image generation -> all prints procedural (printkit); captures taken from a production build
  (`vite build --outDir /tmp/atlas-dist`, served statically) because other agents' edits reloaded the dev page
  mid-capture — that also verifies the BASE_URL glb paths in the build. Did not touch main.js/stream.js/tiles.js.

## 2026-11-25 01:46 tiles — C3 first full pass: printed atlas ground, 24 piece kinds, bridges
- Files (tiles agent only): `src/world/tiles.js` (rewritten, contract kept), `src/world/ground.js` (new),
  `src/world/pieces/{kit,flora,props,buildings,bridge}.js` (new).
- Ground (`ground.js`): seams fixed. Washes = biome tints blended between tile centres through a world-space domain warp
  + world fbm blooms on a 21x21 world grid per tile (edge nodes shared exactly), upscaled bilinearly; paper sheet
  multiplied world-aligned (5-unit repeat); roads / rivers are torn bands around layout.lines() whose edge jitter is
  world noise, drawn from the 3x3 neighbourhood so fringe, grit and ripples match across seams; band ends on a tile
  edge use the edge-parallel normal (fixed a V-notch at river seams). Road = pale torn paper + printed ink casing (atlas
  road) + darker verge + ruts + grit; river = pale torn bank + teal + channel + deep + ripple slivers; ponds (1 river
  edge) / lakes (3-4) with lily pads. Biome prints: fields torn ochre patches with furrows, forest moss + leaf litter,
  orchard circle rows (atlas symbol), village cobbles by the road, hills world contour lines + hachures, grass ticks and
  flowers in drifts. Atlas marks: graticule hairlines + ticks on world multiples of 20, compass roses (~16 % of tiles),
  dotted trails. Gutter: fold valley at x = 60k (every 6 tiles), function of x. No text.
- Pieces: 24 kinds, 2-8 variants each (~118 prints, startup ~2.6 s here + bridges 0.1 s), stamped by clone (shared
  geometry + materials; rigs rebuilt: crossCard halves, boxFold walls/roof, prismFold tube): oak, pine, fruit, poplar
  (crosses); bush, shrub (layered 2-card); hill (3-5 nested sails, contour print + map tree symbols); rock (T cross),
  outcrop (slanted card cluster); reeds, flowers, mushrooms, logs, tuft/fern (cards); fence, signpost, scarecrow,
  sheep, goose (cards); well, haystack, lantern (crosses, lantern pane P.glow -> `lamps`); cottage (boxFold, lit
  windows, chimney card on the ridge -> `chimneys`); windmill (prismFold octagon + pyramid cap + sails card).
- Bridge (`pieces/bridge.js`): where road meets water at the centre: two side cards (arch opening cut to the base,
  balustrade holes, cap rail), hinged along the road, folding outward with a -0.12 lean; deck = two 3-segment plank
  chains from the banks driven by one hinge (pivot fixed, follow(p) rotates the joints). heightAt follows the same
  profile; walk test seed 11 tile (0,-1): crossed 0 -> 1.42 (crown) -> 0, water stays true under it. Ends 0.06 high.
  Prints pre-made for 6 quantised water widths (no stall when a bridge tile streams in).
- Placement: per-biome recipes (big first), next piece tried beside an earlier one, ellipse footprints (crosses round,
  cards thin, houses deep), low fillers may stand under broadleaf crowns (trunk footprint), crowns may overhang a road
  (only the trunk must be clear), noise clearings; cottages 1-2 per village tile by the road; windmill ~22 % of fields
  tiles; reeds on banks; lanterns / signposts by roads (signposts mostly at junctions); fences along E-W roads.
  Stamps get a static 0.88-1.12 size jitter. Solids: trunks 0.17 w, houses/mill at their centre, fences and hill sails
  as disc walls.
- Measured (1600x900 settled frame `a.restart(); a.step(4)`): pieces in frame 173-222 (seeds 7/3/11), cards ~270-370;
  per-tile build median 4.8 ms, p90 11.5 ms, p99 ~25 ms (ground median ~3.3 ms; the texture upload happens at render).
  measure.py storybook: clipped 0.00-0.01 %, focusHeight 0.57-0.69, barePct 56.6 / 51.8 / 51.9 (seed 7 / 3 / 11), shadow
  warm; printDetail WARN on seed 7 (0.054-0.057).
- Fix found on the way: boxFold / prismFold keep Object3D refs in group.userData; Object3D.clone() JSON-serialises
  userData, so a cottage stamp took ~290 ms. Cleared on the templates (cottage tile now ~6 ms).
- ASSUMPTION T1: hills use nested sails on ONE hinge (fanned +-5..13 deg), not one hinge per sail (cheaper, reads the same).
- ASSUMPTION T2: cottages are 2.9-3.4 wide (~1.5x hero tall + chimney) so one fits beside a road inside a 10u tile.
- ASSUMPTION T3: a road tile that ends in a pond / lake gets a bridge along its road across the water (ends may meet no
  road on the far side); a junction tile with water bridges only the arm nearest the centre.
- ENGINE REQUEST (lead, main.js walkStep): the walker stops dead when steering straight into a round solid (axis slides
  fail head-on). Sliding along the disc tangent would make walking through orchards / forests feel right.
- ENGINE NOTE: `lamps` are [x, y, z, k] in world units (lantern pane centre); `chimneys` are Object3D markers under the
  cottage ridge (read getWorldPosition; they ride the hinge); `flowers` [[x, z]].

## 2026-11-25 02:05 tiles — density pass + final measurements
- Verge fillers (tufts / flowers / shrubs / rocks) line every road; fences along E-W roads; noise clearings only where
  fbm > 0.8; bolder printed grass ticks (dark olive, fat blades) and flowers on the ground; 6-8 variants for the
  most-stamped small kinds (tuft 8, flowers 7, bush/shrub/oak/rock 6). Solids: trees 0.17 w (was 0.22), bushes 0.2 w,
  sheep 0.45; hill sails and fences block as disc walls.
- Final (settled frame `a.restart(); a.step(4)`, 1600x900): measure.py storybook
    seed 7:  clipped 0.00 %, focusHeight 0.73, barePct 55.0, shadow #44200x warm (0.55), 20 PASS 0 WARN
    seed 3:  clipped 0.00 %, focusHeight 0.65, barePct 53.4, warm 0.54 (cornerCentre WARN only)
    seed 11: clipped 0.00 %, focusHeight 0.59, barePct 51.6, warm 0.56 (cornerCentre WARN only)
  pieces in frame 212-226 of 18-22 kinds; per-tile build median 3.1-4.4 ms, p90 8-9 ms, p99 11-39 ms (rare GC/JIT
  spikes); variant library ~2.6-2.8 s at startup (swiftshader, 2 CPUs).
- Captures: capture/tiles/best_s7.png, f3s3.png, f3s11.png, best_bridge_s11.png (hero on the deck, y 1.21), mill.png,
  village.png, midrise.png, walk.png.
- Known limits: tuft/fern fillers repeat more than ~3x in view (8 variants, ~45 in frame; they are 0.7-0.9 u tall);
  bridge parapet arch reads best from the side (a road running away from the camera shows mostly the deck).

## 2026-11-25 03:55 lead — merged blender + tiles; performance pass 2; walk sliding
- Merged blender (traveller.glb 225 KB / 1956 tris, landmarks.glb 175 KB; clip check clean; hero 9.6 % frame height)
  and tiles (24 kinds, measure.py gates pass seeds 7/3/11, 212-226 pieces in frame, tile build median 3-4 ms).
  Kept walk SPEED at 1.55 x 3.6 although the hero is scaled 0.9 (decision: pace unchanged).
- With real content: 1208 pieces built, draw calls 3472. Pass 2: wind sway moved into the paper vertex shader
  (aSway attribute on baked geometry; same formula as windSway) so EVERY settled tile bakes (swayR 0); each baked
  tile casts through ONE depth-only proxy mesh on layer 1 (shadow camera sees layer 1 only; live casters enable layer
  1). Result: 3472 → 1440 calls, textures 271, identical frame (mean abs diff vs the tiles agent's capture 1.19/255).
- Adaptive resolution: pixel ratio 0.7..1.5 driven by measured frame time (>18.5 ms down, <15.5 ms up).
- Walk: blocked moves now try ±20/40/60° turns before axis slides (no dead stop at trunks; tiles agent request).
- Known: 1.29 M triangles at the settled frame (extruded card outlines). Candidate if the GPU is the limit.

## 2026-11-25 13:05 lead — critic round 1 (blind A/B vs gallery) + lead fixes
- Critic picked the reference 95 / 95 / 85 % on 3 sheets. Candidate scores ~4/10 (material, light, composition, lens,
  palette, wow) vs reference ~7. Tells: felt/embroidery material, cloned tree grid, strata-wedge hills, olive-sepia
  grade + unmotivated dark bands, narrow smudgy DOF, hero lost.
- Lead fixes (main.js): paper stock fibre 1.5→1.0, normal 3→1.6, mottle .08→.05 (felt read); key #ffd3a2, cooler +
  stronger fill #a8bfe6 1.15, shadow leak lilac→amber #8a553a, softness .26→.20; grade exposure .86→.97, tint
  neutralised, haze .28→.16, greenDesat .3→.12, sat .97→1.04; sharp band .30→.40, maxBlur 16→14; cloud shadows removed
  (the "unmotivated dark bands"); hero ×1.18 (~11 % frame height). Before/after: capture/r1/wide.png vs wide_b.png —
  clearly cleaner; kept.
- Tiles agent was asked for: printed card not felt, no clone grids, curved nested hills, fuller crowns, deliberate
  gutter, place the Blender landmarks. It was cut off by an API usage limit before changing files; restarted 13:05.

## 2026-11-25 13:30 lead — critic round 1b (game feel: motion, walk, camera, sound, perf) + lead fixes
- Critic scores: spring 5, wave 3, fold-back 3, walking 3, camera 3, sound 5, perf risk 3 (high). Key finding: while
  walking, everything ahead is already up before it enters the sharp band, so the rise-ahead fantasy never shows;
  spring too jelly for "slight wobble"; scurrying stride; sound a faint constant rustle; heavy post for an iGPU.
- Delegated: motion (spring 6-8 % / 2 reversals / ~0.5 s, size-scaled; rise trigger ~14-16 m ahead; stagger
  0.03-0.04 s; fold fixed 10-12 m behind, rate-limited), sound (≤3-4 riffles/s with a lead flap, RMS ~-29 dBFS,
  audible steps, brighter rises, d/8 falloff + 20 m cull), blender (stride ~2.5 m, bob 3 %, roll, stepLen exposed).
- Lead (main.js): SPEED 5.6→4.6 m/s, accel ~0.28 s to 90 %, decel 0.19 s, turn constant 0.09→0.2 s, lean into turns
  ≤5°; camera look-ahead 0.7 s × velocity (≤4 m) on its own 0.6 s spring, focus plane follows the lead; MSAA ×4→×2,
  PCSS taps 16+24→10+14, shadow map 4096→2048 (extent 46→40), pixel-ratio cap 1.5→1.25 (start 1.0), shader prewarm.
- vite hmr disabled (agents' edits reloaded pages mid-capture).
- Not done (deferred): texture atlasing / BatchedMesh toward ≤500 draw calls — current 1440-1711.

## 2026-11-25 13:12 motion — round 2 retune (critic: fold/spring 5 "jelly", wave 3, fold-back 3)
Only src/world/motion.js + tools/motion/sim.mjs changed. Numbers: `node tools/motion/sim.mjs` (stream replay now uses
the lead's fixed travel vector; `--old-travel` for the previous one). Captures: capture/motion2/o1, o2 (opening 0.3 /
0.7 s), w1, w2 (walking). A standing "breathe" capture timed out (load average 27, shared machine).
- SPRING: replaced the kit FlapSpring with PopSpring (motion.js). Rise = critically damped spring aimed past upright
  (the aim is solved per card for the wanted overshoot), latching at upright into a damped quiver at fq/sqrt(size)
  (fq 2.75), damping ratio 0.30-0.31, plus dry crease friction (0.008 p lost per half swing). Fold = twitch off the end
  stop, gravity that grows as the card tips (ease-in), restitution 0.24, then still. Seeded +-3 % rise speed and quiver.
    size | quiver Hz | overshoot % | 1st upright | swings >= 0.5 deg | settle | fold: twitch / lands / slap / still
    0.15 | 7.2 | 8.7 | 0.18 s | +7.8 -2.3 | 0.40 s | 5.6 % / 0.30 s / 3.2 % / 0.39 s
    0.30 | 5.1 | 7.9 | 0.22 s | +7.1 -2.1 | 0.52 s | 5.6 % / 0.34 s / 3.2 % / 0.43 s
    0.45 | 4.1 | 7.2 | 0.24 s | +6.5 -1.9 | 0.58 s | 5.5 % / 0.37 s / 3.2 % / 0.45 s
    0.60 | 3.6 | 6.5 | 0.26 s | +5.8 -1.6 | 0.55 s | 5.6 % / 0.38 s / 3.2 % / 0.47 s
    0.75 | 3.2 | 5.7 | 0.28 s | +5.2 -1.4 | 0.60 s | 5.6 % / 0.39 s / 3.2 % / 0.48 s
    0.90 | 2.9 | 5.0 | 0.29 s | +4.5 -1.1 | 0.65 s | 5.7 % / 0.40 s / 3.2 % / 0.50 s
  (round 1: 10.8-13.4 % overshoot, 5 reversals at 4.5 Hz for every size, settled 0.85-0.90 s.) No p < 0, no NaN,
  dt 0.05 identical to 1/240, retarget continuous. Anticipation dip NOT added: it needs p < 0 (the card pushing into
  the page; the hinge's flat pose is the page) — skipped on purpose.
- WAVE: upRadius is a getter: 15 m walking (to the tile centre); standing still > 1.5 s it breathes out to 26 m at
  8 m/s; walking again pulls it back at 4 m/s (slower than his 5.6 m/s, so nothing ahead folds in his face).
  Walking up-screen, a rising tile's middle piece is half-way up 7.4 m ahead, at screen height 0.49 (0 = top): the
  middle third, in the sharp band. Rises seen in frame: 100 %. Away from the ring the page is the flat printed map
  (frame area on flat tiles ~73 % while walking, by design).
- STAGGER: 0.035 s between pieces, capped at 0.35 s (14 pieces -> 0.027 s); folds 0.025 s, capped at 0.2 s, in reverse.
  Opening: tiles within 6 m start at 0 (his own tile pops first), then the ring travels 0.0375 s/m = 26.7 m/s
  (10 m 0.15 s, 15 m 0.34, 20 m 0.53, 30 m 0.90).
- FOLD-BACK: fixed, an up tile folds > 10 m behind, a flat one re-rises < 6 m behind (4 m hysteresis). The turn hold is
  gone. Rate limit lives in tileDelay(d, false): fold starts go to the next free slot 0.05 s apart (<= 2 per 0.1 s;
  measured max 2, longest wait 0.35 s after a standing breath, 0.2 s after a U-turn). No stream change needed.
  Grace rope (skill worlds.md): an anchor trails him at 2.5 m; while he moves inside it nothing folds. Without it the
  fixed travel vector flips on every tap, and jiggling left/right flipped side tiles every 0.25 s (55 visible flips in
  10 s) -> 0. Straight walks and 90-degree turns keep the rope taut (no pause); a reversal slackens it ~0.9 s.
- Replay (flips | flicker < 2 s / visible < 1 s): up-screen 18 | 0/0; turn round 32 | 1/0; sideways 19 | 0/0; turn
  right 21 | 0/0; jiggle 13 | 0/0; U-turn every 1.5 s 71 | 23/6 (the reversals themselves).
- FOREGROUND (for the lead): with folds at 10 m, the tiles 3-7 m down-screen of him stay up 93 % of the time walking
  up-screen, so tall pieces between the camera and the walker can still hide him. With foldAt 6 / riseAt 2
  (`--set=foldAt:6 --set=riseAt:2`) that drops to 63 %, and 43 % of each folding tile is visible mid-fold (vs 14 %).
  But U-turn churn goes up (31/10). I kept your 10 m. Your call; MOTION.foldAt / riseAt are the two knobs.

## 2026-11-25 13:17 blender — round 2 stride retune (critic: "mincing step")
- src/hero/traveller.js: stepLen 2.5 world m per footfall (exposed as `stepLen` on the returned object; at SPEED 4.6 =
  1.84 steps/s). Phase = walked / stepLen * pi, footfall at k*pi. Legs: stance linear in distance, swing smoothstep,
  amplitude 0.85 rad (49 deg); arms opposite x0.55; lantern arm x0.35 of that; the lantern now hangs on its own
  Blender pivot `lantern_pivot` at the hand and lags the arm (0.75 rad of phase, gain 1.6); body bob 0.108 model
  (3 % of 3.6; ~0.115 world with main's 1.18) as |sin(phase)| = lowest at each footfall; roll <= 1.8 deg toward the
  planted side (sin phase); head nod 0.03 rad twice per stride.
- HONEST LIMIT: the toy legs are ~1.04 world long (0.98 model x 0.9 x 1.18), so a planted 2.5 m step would need a swing
  ratio of 1.2 (> 1, impossible). The swing is capped at 49 deg: a planted foot covers ~1.6 m; the remaining ~0.9 m per
  step is carried by the hop/bob (reads as a bouncy toddler stride, a little foot slide at speed). Longer legs would
  break the toy proportions; say if you want them anyway (or a stepLen ~1.6-1.8 for no slide).
- blender/traveller.py: lantern_pivot node, legs moved back z -0.21 -> -0.25 (at 49 deg the leg card came within its
  slab of the cloak hem), Python pose mirrors the JS. traveller.glb 226 KB, 1956 tris.
- CLIP CHECK: python (standing + 64 full-gait + 16 half-gait poses over 2 strides) CLEAN; in the page
  K.cardClips via traveller.userData.clips() (standing + 48 + 12 poses) -> [].
- Frame height with main's 1.18 heroRoot: 11.6 % standing, 10.3 % walking (the lead's choice; above the 6-10 % band).
- Captures: capture/blender/r2_stride.png (side and 3/4 at four phases), r2_walk.png, r2_hero.png.

## 2026-11-25 13:25 lead — performance pass 3 (atlas + chunks); walk cadence
- Draw-call breakdown at the settled frame: 1271 of ~1440 were baked tile meshes (~31 materials per tile).
- `src/world/chunks.js`: baked tiles merged again per 4×4-tile chunk (per-tile bakes stay as fallback while a chunk
  is dirty; rebuild after 1 s calm, ≤1 per 0.45 s live): 1440 → 1182.
- `src/world/atlas.js`: all 310 variant prints (4.1 Mpx, max 512 px) packed once at start into one 4096×2048 atlas
  (fill 56 %) + a glow atlas; baking remaps face UVs into it (uv1 keeps the fibre normal map's scale, tint → vertex
  colour), sides share one fibre material. Same frame: 1188 → 269 draw calls (?noatlas for A/B); identical image
  (mean abs diff 0.31/255, p99 5.7). Tris 1.23 M → 1.75 M (coarser chunk culling) — accepted trade for iGPUs.
- Motion round 2 merged; fold distance set to 6 m / re-rise 2 m (lead decision: clears foreground occluders; 43 % of
  each fold seen mid-fold vs 14 %).
- Traveller stride: blender agent's 2.5 m step slid the feet ~0.9 m/step (legs too short). Lead set STEP_LEN 1.75 and
  SPEED 4.6 → 4.0 m/s (≈2.3 steps/s, no slide). sound.step now receives stepLen.

## 2026-11-25 13:40 tiles — critic round 1 fixes (material, clones, hills, crowns, gutter, landmarks)
- Before = current main.js with my previous tiles: capture/tiles/r1/before_s{7,3,11}.png; after: capture/tiles/r1/after_s{7,3,11}.png.
- 1 MATERIAL (printed card, not felt): P.felt 0.8-1.0 -> 0.15 on every piece print; even pale "rim" on inner layers 0.7-1
  -> 0.25 (that pale band all round read as stitching); bush back card's scallop marks replaced by a quiet glued inner
  mound; leaf midribs now a faint darker print (were pale stitches), leaf lip 0.7 -> 0.3; the extra pale speckle dropped
  (dark speckle 0.12). Road: no ink casing, no pulled fibres, a clean low-frequency torn edge with a soft warm lift
  shadow (a pasted cream band), ruts fainter, grit 1/3; river banks lose their fibres; field patches smoother edges.
- 2 CLONES: fruit trees 6 distinct designs (crown aspect 0.85-1.35, 6-9 lobes, colourways sage/apple, autumn crab apple,
  pear, late blossom, quince, plum); orchards now 2-3 fruit + 0-1 oak + 0-1 poplar + shrubs; cluster neighbours placed
  at any angle and 0.9-1.8 x the footprint sum (no more lattice spacing); stamp size jitter 0.85-1.15.
- 3 HILLS: rebuilt as 3-5 nested CURVED sails (one or two rounded gaussian domes, no shoulders), each nearer one lower
  and +12 % lighter (warmer), 0.14 H apart; print = two tones + one glued crest band + map tree symbols on the back sail
  + grass fans on the front one; no contour hairlines. Hills tiles: 1-2 hills + an outcrop + a pine + rocks.
- 4 CROWNS: the poplar ("leaf lens") is now a tall full lobed oval (9 lobes) with the broadleaf collage (inner panel,
  branch tree, two-accent leaves).
- 5 GUTTER: no ink line; a wide soft valley (gaussian 1.6 u, -7.5 %, with a broad lit / shaded flank); graticule lines
  fainter (0.12) and never drawn on the gutter.
- 6 LANDMARKS: ctx.landmarks placed on K.hinge(node, { size 0.8 }), node.userData.noBake = true (own clip + turning
  sails stay live; the rest of the tile bakes). windmill: fields 0.85 / meadow 0.35, tower: hills 0.85 / village 0.3,
  only on roomy tiles (no water, 0-1 road edges or a corner bend), never adjacent (earlier neighbour wins); footprint
  3.6 x 2.4 reserved, solid = L.solid rotated by yaw. Result 8 / 6 / 2 landmarks in ~100 built tiles (seeds 7 / 3 / 11;
  seed 11 is road-heavy). My coded windmill is kept only as a fallback when the glb fails to load.
- Also: tall trees no longer stand on the CAMERA side of a road within 3.2 u of it (crowns overhanging the road from the
  front hid the walker); they may still overhang from behind.
- Measured after (1600x900, a.restart(); a.step(4)): seed 7 clipped 0.01 %, focusHeight 0.74, barePct 43.0, shadow
  warmth 0.51, 20 PASS; seed 3 0.00 / 0.70 / 40.7 / 0.53 (cornerCentre WARN); seed 11 0.02 / 0.66 / 48.3 / 0.49, 20 PASS.
  Pieces in frame (seed 7) 147; tile build median 2.7 ms, p90 7.3 ms; variant library 2.9 s.

## 2026-11-25 13:45 lead — critic round 2 (blind A/B) + lead fixes
- Round 2: reference identified correctly on all 3 sheets but at only ~58 % confidence (round 1: 85-95 %). Scores:
  candidate ~5 (mat 6, light 5, comp 4-6, lens 6-7, palette 5-6, wow 4-6) vs reference ~7.5. Not wowed: "pleasant
  but sparse, washed-out board game". Tells left: empty sharp band, airbrushed paths, caster-less shadow smears, yellow
  grade, blown windmill, no practical light/smoke, solid-slab bridge.
- Delegated to tiles: density + focal clusters, cut-paper roads/fields/banks with edge + contact shadow, lighter less
  saturated ground vs cards, richer tree prints/varied pines, open bridge.
- Lead: WFC road share ~52 % → ~39 % (forks rarer, occasional dead-end homesteads; still 0 mismatches); key light
  35° → 46° elevation, maxPenumbra 1.1 → 0.8 (the "smears" were long soft shadows); grade tint cooler, sat 1.06;
  lantern pools (4 pooled point lights re-aimed at the nearest risen lamps, eased in); chimney smoke (paper-life puffs on
  the 6 nearest risen chimneys).
- Crash found + fixed: walking capture crashed the renderer (JS heap 1.26 GB). Chunk rebuilds were unpaced in capture
  mode and kept CPU copies after upload. Now always paced + arrays freed on upload: heap 675 MB; 48 s walk with forced
  GC returns to ~706 MB (no leak; GPU geometries/textures flat).

## 2026-11-25 13:50 sound — round-1 retune (critic 5/10: "constant faint rustle, no distinct flaps, no footsteps")
- `src/audio/sound.js` (all values in `SOUND`, exported):
  1. Fewer, clearer: riffle slots 0.25-0.30 s (<= 4 riffles/s); lead = nearest/largest/rising, score (0.6 + 0.4 size) x
     distance gain; at most 2 subs, >= 7 dB under the lead (0.45, then x0.7), 15-28 ms behind (fuse into its onset).
  2. Level: room -> drive 0.5 -> DynamicsCompressor (-34 dB, knee 8, 4:1, 4 ms / 180 ms) -> makeup 2.85 -> master (mute)
     -> tanh limiter, hard -6 dBFS ceiling. Room tone stays after the compressor (never pumped), ~-64 dBFS.
  3. Footsteps: `export const STEP_LEN = 1.75` (the lead's number) and step({ walked, stepLen, surface }) uses the
     passed stepLen when given; footfall at walked = stepLen/2 + k*stepLen. stepGain 0.013 -> 0.012 (after the bus
     gain change it measures ~8.4 dB under the flaps' median onset).
  4. Rise snap: + 2.0 x a zero-phase (forward-backward) 6-10 kHz band copy on rise bank variants only: +5.3 dB in
     6-10 kHz on the rise bank (measured in node over all 12 rise variants; a plain parallel band-pass only gave +0.5 dB
     through phase cancellation). Voice air low-pass now 10 kHz near -> 2.2 kHz at 20 m; folds x0.45 (duller), still -9 dB.
  5. Distance gain 1/(1+(d/8)^2); hinges > 20 m from the listener are culled before the pool.
  6. Pitch: stSize -8 st per unit size (+-4 st across 0..1, big = lower) + seeded jitter +-3.6 st; 2 flutter puffs.
  Bug found + fixed on the way: an edit swallowed `slap` -> NaN in every fold variant from the slap on (caught by a
  node NaN scan of the bank; Chrome had silently zeroed them).
- Walk recorded against the current build (motion round 2, STEP_LEN 1.75), 31.5 s spliced from 9 fresh-page segments
  (1.5-5 s of each; `python tools/audio/render_walk.py --segments 1 --sec 30`), `capture/audio/walk.wav` (+ .flaps/.steps stems):
    mix: peak -8.2 dBFS, RMS -29.2 dBFS (every second of it walking with rises), energy > 6 kHz -25 dB of total
    scheduler: 843 hinge starts (26.8/s, max 74 in 1 s) -> 89 riffles (2.83/s, max 4 in any 1 s) + 142 subs, 0 capped
    flap onsets: 3.0/s at riffle resolution (0.2 s refractory; 5.1/s counting subs/flutter at 50 ms), median -18.8 dBFS,
    p90 -11.2; centroid spread sigma 4.7 st (densest 40: 5.0 st, min consecutive step 1.1 st)
    steps: 56 footfalls (1.8/s), onset median -27.1 dBFS = 8.4 dB under the flaps' median, peak -25.4 dBFS
  Before (round 0, same analysis): peak -18.4, RMS -46.4, riffles 3.3/s at 0.11-0.16 s, steps 21 dB under the flaps.
- LEAD, blocking for long captures: the build leaks ~300 MB of JS heap per WALKED second (standing ~40 MB/s; forced gc()
  doesn't help; sound not involved - not unlocked, not recording). Headless pages crash ("Target crashed") after
  ~5-7 s of walking, so a 30 s video capture will crash too. Looks like tile build/dispose (heap grows with tiles built
  while walking, tile count constant ~103). Probe: restart(); loop { steer(0,-1); step(0.5); gc(); performance.memory }.

## 2026-11-25 14:40 tiles — critic round 2 fixes (density + hamlets, cut-paper ground, neutral page, tree prints, open bridge)
- Before: capture/tiles/r2/before_s{7,3,11}.png (barePct 39.6 / 49.8 / 38.9); after: capture/tiles/r2/after_s{7,3,11}.png,
  bridge close-up capture/tiles/r2/bridge_s11.png.
- 1 DENSITY / FOCAL CLUSTERS: new kinds barrels, crates, cart, bench, hens, flower bed (cards, 3-5 variants each; 30
  kinds total). Hamlets: every village tile has 1-2, and ~38 % of road tiles on meadow / fields / orchard (no water, no
  landmark) get one: a cottage by the road + 3-6 different yard props clustered round it (fence, barrels, crates, cart,
  bench, hens, flower bed, well, lantern, logs). Road verges: 3-5 fillers incl. fences, crates, flower beds, barrels.
- 2 GROUND AS CUT PAPER: road, river bank, field patches and moss are raised cut layers: a two-step short warm contact
  shadow away from the key, a crisp dark cut line (a grown copy), the body, and a pale lip on the key-facing side (the
  body re-filled shifted away from the key). The water lies below the bank: dark cut line + the bank's shadow along its
  lit-side edge. Built from per-part Path2D lists, so overlapping bands union and seams stay invisible. The mottled
  wash blooms cut to ~1/3; the airbrushed moss blobs became cut sage shapes.
- 3 PAGE vs CARDS: biome washes moved to a light, neutral cream-sage (#d8dbc0 meadow, #cad3b8 forest, ...); road
  #f7efdc; field patches more saturated ochre/sage so they read as pieces of coloured paper.
- 4 TREES: crown gradient +-18-20 %, darkest leaf tone -48 %, leaf lit-side lip back to 0.65, stronger inner shade;
  pines 7 variants (moss, blue-green, olive, deep teal-green), height 6.4-10 and width 0.42-0.56 h, 4-6 tiers, bigger
  tier value step and paler needles; forests now 1-3 pines + 1-2 oaks + poplar / fruit tree.
- 5 BRIDGE: side cards are an open truss: a stringer band under the deck, a rail with balusters, and posts to the page
  only at the ends, both banks and a middle pier; everything below the stringer is cut away (water / page show under
  it). The deck is a 6-segment chain per half (pitch 0.5 -> 0.03 rad), so it reads as a smooth arch, not steps;
  heightAt follows it (walk test seed 11: on the deck y 1.20).
- Measured after (1600x900): seed 7 clipped 0.00 %, focusHeight 0.77, barePct 32.1, warmth 0.46, 20 PASS; seed 3
  0.03 / 0.71 / 37.9 / 0.50, 20 PASS; seed 11 0.11 / 0.66 / 37.0 / 0.46, 20 PASS. Pieces in frame (seed 3) 157; tile
  build median 3.3 ms, p90 9.1 ms; variant library 3.3 s.

## 2026-11-25 14:20 lead — merges, leak check, video tool, round 3 launched
- Sound round 2 merged (peak -8.2, RMS -29.2 dBFS, 2.8 riffles/s, steps 8.4 dB under flaps, pitch spread 4.7 st,
  rises +5.3 dB @6-10 kHz). Its reported "leak" (300 MB/s) predates the chunk memory fix: re-run of its exact repro
  (steer + step(0.5) + gc ×30) gives heap 507 → 600 MB, flat. Not a leak.
- Tiles round 2 merged (hamlets, cut-paper ground layers, page #d8dbc0, richer trees, open truss bridge; barePct
  32-38 %).
- WFC: my round-2 dead-end weight (0.14) produced stubby isolated road lozenges (seen in capture/r3 first wide shot):
  reverted to 0.05 (road share 31-38 %, 0 mismatches). Kept forks rare.
- tools/video.py: fixed-clock frames + autopilot + sound events recorded on the sim clock → offline WAV → mux.
  1 s test OK (170 sound events, mp4 + wav).
- Round 3: blind look critic (sheets 07-09) + game-feel critic 2 (strips capture/r3m) launched.

## 2026-11-26 15:30 lead — critic round 3 results + fixes (resumed after usage-limit pause)
- Round 3 blind look critic picked OUR frame as "the reference" on all 3 sheets (65 % confidence) — i.e. it could no
  longer find the shipped-game original. Per-sheet craft: sheet 7 near tie (ref slightly on wow), sheet 8 "can't call",
  sheet 9 ours clearly better (ours 7/7/7/8/7/7 vs 6/4/5/4/4/5). Our remaining tells it listed: pure-white smoke discs,
  white glints, cream haze glare top third.
- Round 3 game-feel critic: spring 7, wave 5, fold-back 5, walk 7, camera 4, sound 7, perf 4. Main issue: blurred
  foreground pieces hide the walker; windmill mid-rise shows roof before body; white smoke discs look like a bug.
- Lead fixes: per-piece OCCLUSION DUCK (pieces on the camera→walker sightline tall enough to hide his chest fold flat,
  spring back when clear; never a fade); camera pitch 48→53°; forward-biased rise ellipse (17 m ahead, ≥8 m sides,
  6 m behind; circle when standing); chimney puffs removed; maxPenumbra 0.8→0.45; haze .16→.08; highlightBoost
  .35→.15; card GEOMETRY outlines simplified (RDP 0.02 u; prints untouched): tris 1.75 M → 0.13-0.20 M, draw calls
  260-475 at settled/walking frames.
- Motion agent's partial final pass (before the limit) kept: small pieces 6 % / 6 Hz, slap 4 % → 2 % by size.
- Sound + blender agents resumed for their final small items.

## 2026-11-26 15:24 sound — final tuning pass (round-3 critic 7/10), then stop
- `src/audio/sound.js`: (1) pitch led by size: stSize -10 st per unit size (big = lower), jitter +-1.5 st (was -8 / +-3.6);
  (2) softer crest: compressor -40 dB / knee 10 / 6:1 / 2 ms / 200 ms (was -34 / 4:1 / 4 ms), makeup 2.25, tanh soft
  limiter from -16 dBFS into a -12 dBFS ceiling (was -6); (3) riffle slots 0.34-0.39 s (<= 3 in any 1 s); a riffle
  within 0.45 s of the previous one ducks its sub-flaps a further -3 dB; steps 0.012 -> 0.008 to stay ~8 dB under the
  flaps after the extra compression. Fixed on the way: an edit swallowed `roomTone` (NaN ramp error in renderWav).
- Continuous 30 s walk on the current build (no crash; heap leak fixed): `python tools/audio/render_walk.py --sec 30`
  -> `capture/audio/walk.wav` (+ .flaps / .steps stems, events/stats json):
    mix peak -12.1 dBFS, RMS -29.2 dBFS (crest 17 dB, was 21), energy > 6 kHz -24 dB of total
    756 hinge starts (25/s, max 120 in 1 s) -> 57 riffles (1.9/s, max 3 in any 1 s) + 67 subs; 222 culled (> 20 m), 0 capped
    flap onsets 2.4/s at riffle resolution (0.2 s refractory), median -20.0 dBFS; centroid spread sigma 4.5 st,
    lead pitch sigma 2.63 st (mostly size now), min consecutive lead step 0.88 st
    steps 47 footfalls (1.6/s), median -28.2 dBFS = 8.2 dB under the flaps' median, peak -24.9 dBFS
- Sound work is done from my side unless the lead asks again.

## 2026-11-26 15:25 blender — round 3: landmark fold order (critic: "roof cones go up before the body")
- blender/landmarks.py -> public/models/landmarks.glb (177 KB, 360 tris), src/world/landmarks.js comments + sail gate.
  New order in the fold clips (p = clip time), windmill and tower alike — the walls lead, the roof waits:
    side walls 0.05-0.40 (was 0.08-0.48), back halves 0.20-0.52 (was 0.30-0.66);
    front gable: stays in the front's plane (reads as the facade's gable) until 0.45, tips in 0.45-0.90;
    side roof flaps 0.45-0.95 and back roof flaps 0.52-0.97 now START TUCKED: folded down onto the OUTSIDE of their
    wall (0.1 rad ajar), riding along as the walls open, then swing out, up past the wall's plane and in to the apex
    (they used to stand up as cones above walls that were still flat). Roof cards print both sides now (a tucked
    flap shows shingles, not kraft).
    windmill sails: sail B on its own pivot `windmill_sailB_pivot` lies over sail A until 0.55 and fans out to the X
    by 0.90 (in the clip; it turns via horizontal, never through the cap); the sails only spin once p > 0.95.
- Interpenetration check (K.cardClips on the clone, p 0..1 step 0.02, compared with the standing pose's corner
  joints): no 'through' pair at any p. New 'overlap' contacts only where cards share a crease or corner within one
  card thickness: tucked flaps against their own wall at the fold (p 0-0.5), back-flap seam BL/BR, flaps' corners at
  the wall corners while passing horizontal (depth <= 0.08 = T). Nothing crosses another card.
- Captures: capture/blender/lm3_game.png (default lens, p 0.2 / 0.35 / 0.5 / 0.7 / 1, towers back row, windmills front),
  lm3_row.png (closer, front), lm3_rowb.png (from behind: tucked flaps on the walls, back halves closing).

## 2026-11-26 17:30 lead — final rounds 4-5, deliverables
- Final gameplay capture v1 found two issues: the road autopilot circled two cottages for 20 s (tile-centre goals
  are where houses stand) → route v3: timed headings + obstacle sliding + same-side unstick turn + click target picked
  from unblocked points (verified ~70 m travelled in 30 s, continuous). Frame 0 "standing world" was a false alarm:
  flat printed pieces seen from 53° (0/1192 standing at t=0, verified).
- Round 4 blind critic (instructed to judge each sheet alone): reference picked ~70 %, reference clearly better;
  tells: blur inside the subject's row (foreground trees just in front of him; he sat low in frame), long soft
  shadow smears on cream roads, soft windmill print.
- Fixes: key ~55° up, softness .18→.13, maxPenumbra .45→.32, focusBand .40→.46, ramp .36, nearGain 1.15, follow z
  −7→−8 (him higher in frame).
- Round 5: "not reliably" (63 %) but the reference still clearly better and not "wowed" by ours (sparse map areas,
  leaning/flaring lamps, violet shadow pools). Stopping the loop here: half of the stop condition met; remaining gaps
  documented in docs/SCORES.md.
- Deliverables in deliver/: gameplay.mp4 (30 s, 1920×1080, H.264 + AAC, sound rendered offline from the sim's own
  events), popup-atlas-dist.zip (production build; smoke-tested from a static server), popup-atlas-source.zip,
  side_by_side_{wide,close,bridge}.jpg (revealed), progress_round1_vs_final.jpg; docs/SCORES.md.

## 2026-11-26 23:20 lead — user request: page-flip fold sound, quieter; area names
- USER (overrides earlier choices): "change the fold sound to a paper flip, lower it, add text for each area".
- Sound: the flap bank is now synthPageFlip (corner tick → band-passed air sweep rising then falling past the ear with
  a ~28 Hz crinkle flutter and sparse grains → a soft low pat as the page settles); size = longer, lower sweep; rise =
  airier/lighter landing, fold = shorter/duller/firmer. Flutter + 6-10 kHz snap dropped (a page flip has gentle highs).
  Master −6 dB AFTER the bus compressor (a pre-compressor cut would mostly be undone). 15 s walk: RMS −35.3 dBFS
  (was −29.2), peak −13.8 dBFS, energy > 6 kHz −41 dB.
- Area names (src/world/labels.js): areas = 3×3 tiles (30 m), named from the dominant biome with seeded word lists
  (deterministic: same name on revisits), e.g. "Foxwood", "Windy Downs", "Owl Thicket", "Little Pennywick". First
  try printed them flat on the page: off-frame centroids + pieces covering the text → unreadable; replaced by a pop-up
  PAPER BANNER (cream ribbon, swallowtail ends, double ink rule, italic name, two wooden posts), on a hinge with the
  same spring + page-flip sound, rising within 30 m / folding beyond 38 m, placed on a clear spot of the biome with no
  tall piece between it and the camera; posts are walk solids. ?lang=th prints Thai names (checked: renders).

## 2026-11-27 00:40 lead — user request: use the user's page-flip sample, quieter than the footsteps
- USER: "use this sound instead (page-flip-01a.mp3) and make it quieter than the footsteps".
- The upload is left untouched; a copy trimmed to its active 0.53 s (0.095-0.62 s, 4 ms fade-in, 55 ms fade-out,
  loudnorm −20 LUFS, mono 48 kHz) is public/audio/page-flip.wav. sound.js decodes it once (OfflineAudioContext, no
  gesture needed) and builds the bank from it: rises play it as is, folds through a 3.2 kHz low-pass (duller);
  pitch by size −6 st/unit ±1.5 st jitter via playback rate. unlock() and renderWav() wait for it; the procedural
  flip stays as the fallback.
- Level: flapGain ×0.25 plus a per-flip cap (flipCap 0.3) so even the nearest, biggest rise stays under a footstep;
  master restored to 1.0. 15 s walk stems: flips median −38 / p90 −29.4 / peak −27.5 dBFS vs steps median −28.4 /
  p90 −26.7 / peak −26 dBFS — flips under the steps at every percentile.
- master 1.0 → 2.5 (+8 dB, linear: peaks stay under the limiter knee); the delivered video's audio got the identical +7.96 dB.

## 2026-11-28 23:00 lead — user request: NPCs with bubble subtitles; interactable NPCs zoom in
- USER: "add NPCs with subtitle text as chat bubbles mid-right; for an interactable NPC zoom in and show the bubble
  bottom-centre".
- src/world/npcs.js: 8 paper-puppet roles (farmer, baker, miller, shepherd, lamplighter, fisher, child, postie), each a
  printed front card + profile card (reads from the side), its own hat and prop, printed once per role and cloned.
  One candidate per 2×2 tiles beside a road (seeded; villages more likely; fishers near water); ~45 % interactable,
  marked by a bobbing paper "…" tag. They rise on a hinge (same spring + page-flip) within 30 m, fold beyond 38 m,
  turn to face the traveller within 11 m, and are walk solids. Lines EN + Thai (?lang=th); {area} = the area banner's name.
- src/ui/bubbles.js: paper-card speech bubbles (cream stock, ink rule, lift shadow) that fold in with a springy
  rotateX; typewriter text on the sim clock. Side bubble mid-right (tail pointing into the scene) for the nearest
  speaker within 9 m, a new line every 5.5 s, with "press E or click to talk" when he is within 5.5 m of a talker.
- Conversation (main.js): E / click starts it (a click from afar walks him over first); the camera eases in (dist
  60→24, pitch 53→44) and swings up to ±55° to look ACROSS the pair (first try looked along the line between them: the
  NPC covered the traveller); both turn ¾ toward the lens; bottom-centre bubble; E / Space / Enter / click continue
  (a press while typing completes the line), Esc or a movement key ends it and the camera eases back.
- Bugs found: the page's start-hint CSS class `.hint` (position: fixed) also matched the bubble's hint line → renamed
  `.pa-ht`; capture tool screenshots now take a warm-up frame so CSS transitions are captured settled (--full mode).

## 2026-11-29 02:40 lead — user request: quests from NPCs (collect, treasure chest, story clues → riddle)
- USER: "add quests received from NPCs, e.g. collect items, open a treasure chest, find information (story) to solve a
  riddle".
- src/world/quests.js: every talkable NPC offers its role's quest once (max 3 active), EN + Thai:
  collect — postie letters ×5, shepherd sheep ×4, farmer turnips ×6, baker wheat ×5: paper pieces placed 10-34 m round
  the giver on free built ground; walking over one picks it up (it folds flat; toast "Picked up a letter (3/5)");
  then return to the giver. chest — lamplighter, child: a paper chest 22-40 m away; E opens it (the lid card swings
  back on its own hinge, a gold lining shows) and the story text plays. riddle — miller, fisher: three torn atlas
  pages pinned around (the Cartographer's journal: story + clues); E reads each; return and answer a 3-way choice
  (wrong → "read the pages again", retry; right → done). Reward of every quest: a Golden Page.
  Pieces rise on hinges (same spring + page-flip) within 30 m; a gold paper star turns above each objective.
- Conversation engine (main.js) now runs SCRIPTS (steps with choices + effects) instead of plain lines; choices in the
  bottom bubble as paper buttons (1-3, ↑↓/WS + E, or click). E near a note / chest interacts with it (same zoom).
  Side bubble priority: quest toast > nearby quest piece hint > ambient NPC line.
- src/ui/hud.js: quest card top-left (title, objective + progress, a paper arrow pointing at the nearest objective
  in screen space + distance; other active quests listed) and the Golden Pages counter top-right.
- Verified headless: collect 1→5 + hand-in → page; chest → lid open, page, chest stays standing; riddle notes 1→3,
  wrong answer keeps it active, right answer → page. Fixes on the way: the CSS-border arrow did not render rotated
  (→ SVG path), finishing a chest quest folded the open chest flat (→ chests stay standing).

## Start menu (user request: a start page that loads few resources)
- index.html now holds a pure HTML/CSS start menu: a pop-up title made of CSS shapes that spring up, a paper background drawn with gradients, and buttons for Start / EN-ไทย / Sound / World (classic 7 or random) / How to play. No fonts, images or audio are fetched.
- src/boot.js (5.7 kB raw) paints the menu and stores the settings in localStorage. On Start it writes lang/seed/mute into the URL (history.replaceState), shows "Unfolding the atlas… / กำลังคลี่สมุดแผนที่…", runs `import('./main.js')` (Vite splits this into its own chunk, which is not modulepreloaded), waits for `__atlas.ready`, then fades the menu out and shows the key hint for 9 s.
- main.js: `?mute` → sound.setMuted(true). `?capture` and `?play` skip the menu, so the capture tools are unchanged.
- Verified on the dist build in headless Chrome: before Start the page requests only index.html and index-*.js. Thai toggles correctly, Start → game in Thai at seed 7, ?capture still works, and ?mute&play starts muted.

## Start menu v2 (user: signpost buttons, in-game capture background, separate How to play menu)
- Background: frame c2 from tools/shot.py (seed 7, walk NE, DOM overlays hidden) → src/assets/menu-bg.webp 1600×900 q56 (131 kB), plus a 32×18 WebP inlined as the placeholder layer. Light blur + vignette; more blur on the How-to / loading views. Fix: the placeholder had been a ::before at z-index -1 inside the filtered .bg, which painted it over the photo → moved it into the background stack.
- Buttons are arrow planks on one wooden post (cream face + brown rim, like the in-game area banners), alternating left/right with nails. Start is the red plank. Planks pop up in a stagger and tilt on hover. The title is a board on top of the post.
- How to play is now its own view: a pinned notice board with keycaps, three quest cards (inline SVG icons: basket, chest, notes) and tips; Back plank / Esc. EN + TH.
- Mobile ≤620px: smaller planks. Verified on dist: before Start only index.html, index.js and menu-bg.webp load; ?capture and ?mute&play still OK.

## Sound cues (user 2026-12-01: sounds for collecting stars, NPCs talking, quest complete)
- New src/audio/cues.js: node-built synths that play live and inside renderWav's OfflineAudioContext, seeded, into the shared bus (so room, compressor, mute and limiter apply).
  - pick: paper whisk + glass-bell ting; the i-th of n climbs a major pentatonic from G5, and the last item rings an extra octave. Used for collectables, riddle notes and chest opening (i=6).
  - voice: babble syllables (formant-filtered triangle). Pitch and brightness are set per role (child 410 Hz … lamplighter 145 Hz), with seeded vowel and pitch jitter. They come from the bubble typewriter on every 4th letter (\p{L}, so Thai combining marks don't count). Conversation is centred; ambient side lines are quieter and panned right. Skipping the typing stops them.
  - done: a C-E-G-C bell arpeggio, then a soft C6-E6-G6 chord and 5 sparkles (~1.6 s), in quests.reward().
- sound.cue(name, params) records { type: 'cue' } events, so captures render them too.
- Levels (offline render, max 50 ms RMS): steps -33, side voice -34, voice -30, pick -22, done -21 dBFS. The first pass hit the -12 ceiling, so gains were cut ~8x.
- Verified in game (headless): talk → 22 voice + 12 side syllables; collect 5 → picks i = 1..5; hand-in → 1 done. No page errors.
