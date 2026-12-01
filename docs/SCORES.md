# Pop-up Atlas — critic rounds and scores

Reference for every blind A/B: the papercraft skill's gallery frames (a shipped papercraft game). The generated
concept frames and web photos of real pop-up books could not be saved into this workspace (network allowlist), so
they guided direction only. Each round used a fresh critic agent that saw only the sheets (panels shuffled, answer
keys stored outside the project).

## Look (blind A/B vs reference): scores are the candidate's (ours) vs the reference's, 1-10

| Round | Picked the reference | Confidence | Better | Ours: mat / light / comp / lens / palette / wow | Reference (avg) |
|---|---|---|---|---|---|
| 1 | correct 3/3 | 95 / 95 / 85 % | reference, clearly | 4 / 4 / 4 / 5 / 4 / 4 | ~7 |
| 2 | correct 3/3 | ~58 % | reference, clearly | 6 / 5 / 5 / 6 / 5-6 / 4-6 | ~7.5 |
| 3 | **wrong 3/3** (took ours for the reference) | 65 % | tie / can't call / **ours** | 7-8 / 6-7 / 7 / 7-8 / 7 / 6-7 | ~6.5 |
| 4 (stricter: judge each sheet alone) | correct 3/3 | ~70 % | reference, clearly | 6 / 5 / 6 / 4 / 7 / 5 | ~7.7 |
| 5 (stricter, after lens/shadow fixes) | correct 3/3, "**not reliably**" | ~63 % | reference, clearly | 6 / 5 / 5 / 6-7 / 6 / 5 | ~7.5 |

Round 3's critic leaned on cross-sheet consistency to guess; rounds 4-5 were told to judge each sheet on its own, so
they are the honest numbers.

**Verdict:** half the stop condition is met. Critics can no longer reliably pick the original (63 %, near chance).
They are not wowed by our world: the shipped-game reference still wins on density and focal hierarchy.

**Remaining tells (round 5):**
- Sparse cream map areas. This is the direct cost of the brief's mechanic: tiles stay flat until ~17 m ahead, and they fold 6 m behind.
- Lamp posts that lean and glow like flares.
- Stray violet shadow pools on the cream roads.
- Crossed-card trees read as "game assets". The reference uses the same construction, so this is partly taste.

The critics also faulted the reference: an amber/sepia wash, felt-like textures, cloned arches and saturated green
ground.

Revealed side-by-sides: `deliver/side_by_side_*.jpg`. Round 1 vs final of the same world:
`deliver/progress_round1_vs_final.jpg`.

## Game feel (scored from frame strips + measured numbers)

| Category | Round 1 | Round 2 | Notes / final numbers |
|---|---|---|---|
| Fold / spring | 5 | 7 ("stop iterating") | overshoot 6 % small → 5 % large, 2 visible swings, settle 0.40-0.65 s; fold: 5.5 % twitch, land 0.33-0.40 s, slap 4 % → 2 % |
| Travelling wave | 3 | 5 | rises 17 m ahead in a forward ellipse (in the sharp band); ring 26.7 m/s at the opening; breathes out to 26 m when standing |
| Fold-back behind | 3 | 5 | folds > 6 m behind, rate-limited (≤ 2 tiles / 0.1 s), 2.5 m rope against jiggle flicker |
| Walking | 3 | 7 ("stop iterating") | 4.0 m/s, 0.28 s to speed, 0.19 s stop, 0.2 s turn constant, stride 1.75 m (2.3 steps/s), no foot slide |
| Camera | 3 | 4 | follow 0.32 s + 0.7 s look-ahead, pitch 53°, focus leads him; per-piece occlusion duck added after round 2 (not re-scored) |
| Sound | 5 | 7 ("one pass then stop") | final: peak −12 dBFS, RMS −29 dBFS, ≤ 3 riffles/s, footsteps 8 dB under flaps, pitch led by size, rises +5 dB @ 6-10 kHz |
| Performance risk | 3 | 4 | see below; real-GPU fps not measured |

## Performance (measured headless with software GL, so no real fps)

| | Start | Final |
|---|---|---|
| Draw calls, settled frame | 3778 | 260-480 (walking peaks ~1000 while many tiles are mid-animation) |
| Triangles | 1.29-1.75 M | 0.13-0.22 M |
| JS heap over a long walk | crash at 1.26 GB | ~500-700 MB, flat (no leak) |
| Tile build | — | median ~3 ms, p90 ~9 ms (5 ms/frame budget) |

What got there:
- Settled tiles baked, then merged per 4×4 chunk into one print atlas.
- Wind sway moved into the shader.
- One shadow proxy per chunk.
- Card geometry outlines simplified (prints untouched).
- MSAA ×2 and PCSS 10+14 taps.
- Adaptive pixel ratio 0.7-1.25 and shader pre-warm.

Steady 60 fps on a mid-range laptop is **not verified**: no GPU here.
