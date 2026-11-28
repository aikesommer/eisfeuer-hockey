# Entwurf B (Plan B: Realismus zuerst)

> Unabhaengiger Planungsentwurf (englisch), Arbeitsmaterial. Massgeblich ist docs/BAUPLAN.md.

## Summary

Build Eisfeuer Hockey as a TypeScript web game on three.js 0.187 WebGLRenderer with a bespoke deterministic hockey simulation (fixed 60 Hz, own math, no three/DOM imports), bundled by Vite into one self-contained HTML fragment for the preview link and later wrapped unchanged as PWA and Capacitor apps. Perceived realism comes from TV grammar rather than raw fidelity: a tele-lens broadcast camera with an operator model, bright glossy ice (procedural under-ice paint, low-res planar reflection with vertical smear, accumulating skate-wear map, snow spray), a dark hazed crowd of instanced impostors behind boards, ads and glass, and an original German broadcast graphics package. Players are fully procedural: one skinned mesh and one draw call per player, lofted from gear profile rings (helmet, shoulder pads under the jersey, gloves, padded pants, socks, skates, stick), with kits, crests, names and numbers painted at runtime using a self-made vector font; no downloaded characters, no mocap, zero binary assets. Animation is IK-first: skates are placed on the ice, a two-hand stick solver keeps the blade on the ice and on the puck, phase-driven gaits follow the sim's speed and turn rate, shots/passes/checks are authored as short stick-path tracks, and goalies use IK-driven save poses that share their collision volumes with the sim; all sound is synthesized with WebAudio. Verification needs no human: unit and determinism tests, hundreds of headless AI-vs-AI matches against KPI bands, scripted multi-touch bots, fixed screenshot shot lists with image metrics and independent vision critics, animation contact sheets with kinematic gates, audio spectrograms, and draw-call/triangle/memory budgets per quality tier. Milestones: M0 contracts and spikes, M1 first playable 5-on-5 scrimmage in the full arena (first preview), M2 full match flow, M3 realism pass (runs partly in parallel to M2), M4 rules and season, M5 mobile hardening and packages, M6 optional store release. A render probe built for this plan (588 KB single file, 37 draw calls) already reads as 3D broadcast hockey and exposed concrete pitfalls that are now rules in the plan. Honest limit: this will look like a good broadcast-camera mobile hockey game, not a console title; close-up replays stay visibly synthetic, and real phone frame rates can only be estimated here, so they are handled by quality tiers and a runtime governor.

## Stack

| Area | Choice | Reason |
|---|---|---|
| Language and build | TypeScript 7.0.2 (strict, ES modules), Vite 8.4.0 + vite-plugin-singlefile 2.3.4, npm scripts, no UI framework | Verified here: single-file build of a full three.js scene in under 1 s, 588 KB (150 KB gzip), one inline script, runs from file://. Types are the contract language between parallel agents. Fewest moving parts. |
| Renderer | three.js 0.187.0 WebGLRenderer (WebGL2) with custom ShaderMaterial / onBeforeCompile patches and a small own render graph (wear target -> reflection target -> main -> optional composite) | Works headlessly here (SwiftShader), so every screenshot gate is possible; WebGL2 exists in all target WebViews. WebGPURenderer rejected for now: not verifiable in this container (no GPU; not tested), bigger build (three.webgpu.js 1.3 MB + nodes 2.3 MB vs 644 KB unminified WebGL module), uneven WebGPU support in in-app browsers and WebViews, and its WebGL2 fallback is the less-travelled path. Renderer code sits behind a RenderGraph interface so a later port stays possible. |
| Simulation and physics | Bespoke hockey simulation in pure TypeScript: struct-of-arrays typed state, fixed 60 Hz tick, puck in 4 substeps with swept collision tests; no general physics engine | Hockey needs few shapes (rounded rink, boards, glass, posts, net, capsules for bodies and sticks) but very specific behaviour (ice friction, possession, stick-puck control, tuned rebounds, net capture). A general engine such as Rapier adds a WASM blob to inline, async start-up, harder cross-engine determinism and less control over feel, and solves problems (stacking, joints) this game does not have. |
| Deterministic math | Own dmath (polynomial sin/cos/atan2), only IEEE + - * / sqrt, PCG32 RNG via Math.imul; lint forbids Math trig/pow/exp/random and Date inside src/sim | Math.sin and friends are not guaranteed bit-identical across JS engines. Determinism by construction gives headless balancing runs, exact replays, bug reproduction from input logs and a path to lockstep/rollback netcode later. |
| Player characters | 100% procedural: a runtime generator lofts one skinned mesh per body type from ring/profile specs (23 bones, LOD0/1/2 about 3.2k/1.6k/0.55k triangles), rigid gear parts skinned to single bones, stick included | Hockey gear hides body and face, so profile rings describe the silhouette well; the probe confirmed that gear-built players read correctly at the gameplay camera. No dependency on character downloads (Quaternius flow unverified, Mixamo and Ready Player Me unavailable), zero bytes of assets, free LODs and body variation, one draw call per player. |
| Animation | Procedural IK-first runtime in pure TS (src/anim): gait generator, analytic 2-bone IK for legs and arms, two-hand stick solver, authored stick-path action tracks, critically damped blending; writes bone matrices directly into the skeleton buffer | No mocap is available. Hockey motion is dominated by constraints IK can satisfy exactly (skates on ice, blade on ice or puck, lean with acceleration). Renderer-independent, so kinematic gates run in Node. |
| Textures, fonts, logos | Runtime Canvas2D Path2D painters with a seeded PRNG (ice paint, boards and ads, kits, crowd atlas, crests); self-made vector block font EisBlock for all in-world text and large numerals; system-ui stack for DOM text; no ctx.filter, no web fonts | License-clean by construction, zero download, identical glyphs on every device (system fonts differ between platforms and would make in-world text unverifiable). OFL fonts are not CC0, so they are not used. The image generator is not planned on. |
| Optional CC0 downloads | None required. Optional later upgrade only: ambientCG / Poly Haven detail maps, downscaled to <= 512 px by a tools script with a license manifest | Both sites state CC0 for all assets (checked). ambientCG 1K zips are 8-10 MB each, so only downscaled crops would fit the size goal; the plan does not depend on them. |
| Audio | WebAudio synthesis only: recipes rendered once with OfflineAudioContext into buffers plus a few live noise voices, generated reverb impulse | No bought samples, freesound downloads need a key we do not have. Offline rendering and spectrogram checks were verified in the probe, so audio is testable without ears. Zero download size. |
| UI | DOM/CSS overlay for HUD, menus and touch controls (pointer events with pointer capture); in-canvas only for world-space markers; German strings in typed tables | Crisp text at any pixel ratio, cheap, easy German localisation, layout testable with Playwright; the probe HUD (score bug, stick, three buttons) was built this way and multi-touch worked. |
| Persistence | Versioned JSON in localStorage behind a try/catch wrapper with in-memory fallback and an export/import code; Capacitor Preferences adapter later | The preview host may block or throw on storage; the game must never depend on it. |
| Tests and verification | vitest 5.1.2, Node batch runner with worker threads, Playwright 1.63 + bundled Chromium, pngjs + pixelmatch + ImageMagick metrics, ffmpeg spectrograms, independent vision critic agents | Everything is preinstalled or pure npm; every category of output (logic, look, motion, sound, budgets) gets a gate an agent can run alone. |
| Packaging | One codebase -> (a) Artifact HTML fragment, (b) PWA build, (c) Capacitor 8 Android and iOS shells | The single-file preview is the progress channel after every milestone; PWA needs no store; Capacitor reuses the same web build. |
| CI | GitHub Actions on the public repo: ci.yml (Linux: typecheck, tests, short sim batch, build, lint, screenshots), android.yml (debug APK), ios.yml (unsigned simulator build on macOS), cross-engine.yml (Playwright WebKit/Firefox smoke) | Free runners, results readable by the agent, the only way to see WebKit and a macOS toolchain. Unverified until M0 because the repo is still empty. |

## Architecture

## Principles
1. One-way flow: touch input -> deterministic sim (authoritative) -> snapshots + events -> animation solver -> renderer / audio / UI. Nothing downstream writes into the sim.
2. `src/sim` and `src/anim` import neither three.js nor DOM and run in Node (tests, AI-vs-AI batches, replays, later netcode).
3. Contracts first: `src/contracts` is written by one agent in M0 and frozen per milestone. Change requests are files in `docs/contract-requests/`, applied only by the integrator between waves.
4. Zero binary assets: every texture, mesh and sound is generated from code with a seeded PRNG at load time. Target HTML size <= 2.5 MB at M1, hard cap 6 MB (probe: 588 KB including three.js).

## Directory map (exactly one owner per wave)
```
src/contracts/   rink.ts, sim-state.ts, input.ts, events.ts, render-view.ts, anim.ts, kit.ts, quality.ts, strings.ts
src/fixtures/    analytic SimState generators (skate-loop, shot-save, faceoff, goal-celebration) so gfx/anim/audio agents work before the real sim exists
src/sim/         core | physics | actions | rules | ai/{team,skater,goalie} | roster | officials | replay
src/anim/        skeleton | ik | locomotion | stick | actions | goalie | officials | secondary
src/gfx/         renderer | ice | fx | arena | characters | textures | camera | post
src/audio/       engine, recipes, crowd, music, mixer
src/ui/          controls | hud | screens | settings | broadcast | i18n
src/game/        app (integrator) | modes/{quick,season,shootout,training} | persistence
src/data/        league | tactics | tuning
tools/           artifact | verify | bots | perf | dev
harness/<wp>/    one Vite entry per work package, built to .out/<wp>/ (never a shared dist)
spikes/, docs/{CONTRACTS.md, STYLEGUIDE-realism.md, adr/, brand/, briefs/}, reports/<milestone>/<wp>/
android/, ios/, pwa/, store/   (M5)
```

## Key contracts (v1)
- Coordinates: metres, right-handed, y up, rink centre at the origin, x along the length, z across, main camera on +z. Heading h: forward = (sin h, 0, cos h) (same as three.js rotation.y). Rink-space texture mapping u = x/60 + 0.5, v = 0.5 - z/26. The probe produced mirrored under-ice text until exactly this was fixed; a unit test guards it.
- Rink: 60 x 26 m, corner radius 8.5 m; goal lines x = +-26.65; blue lines x = +-7.62; faceoff circles r 4.57 at (+-20.55, +-6.7); neutral dots (+-6.1, +-6.7); boards 1.07 m, glass +1.8 m (sides) / +2.4 m (ends); goal 1.83 x 1.22 x 1.12 m, posts r 0.03; crease r 1.83; puck r 0.0381, h 0.0254, 0.17 kg.
- SimState (struct of arrays, typed): skaters[12] {px, pz, vx, vz, facing, angVel, stamina, team, role, action, actionT, actionParam[4], blade[3], lookAt}; puck {p[3], v[3], owner, lastTouch, state}; game {tick, period, clockTicks, score[2], phase, faceoffSpot, penalties}; `hash()` = FNV-1a over the buffers.
- InputFrame per tick: moveX, moveY (int8), buttons bitmask (SHOT, PASS, SPRINT plus edges), charge ticks. Quantized so replays and later netcode are exact.
- SimEvent {type, tick, a, b, x, y, z, value}: Goal, Shot, Save, Pass, Receive, Hit, PuckBoard, PuckGlass, PuckPost, SkateStop, StickTap, Whistle, Faceoff, Penalty, PeriodEnd ... consumed by audio, presentation, crowd and stats.
- RenderView: interpolated kinematics plus per-player AnimParams. PoseBuffer: 12 x 23 column-major 4x4 matrices (Float32Array) written by `src/anim` and copied straight into each skeleton's boneMatrices (no Object3D bone hierarchy to update).
- QualityTier {Low, Medium, High} with numeric budgets (see mobile section).

## Tick and render loop
```
frame(now):
  acc += min(now - last, 100 ms)
  while acc >= 1/60 (max 4 steps):
      inputFrame = controls.sample(); sim.step(inputFrame)
      drain events -> audio, presentation, crowd, stats; push snapshot into ring (600 ticks = 10 s)
  alpha = acc * 60; view = lerp(prevSnapshot, currSnapshot, alpha)
  anim.solve(view, dt) -> PoseBuffer;  camera.update(view, dt)
  gfx: stamp skate marks into wear target -> reflection target (Medium/High) -> main pass -> composite (Medium/High)
  ui.update() at 10 Hz
```
Sim: fixed 60 Hz; the puck is integrated in 4 substeps (240 Hz) with swept tests (a 45 m/s shot moves 0.19 m per substep, posts are 3 cm capsules). Rendering runs at display rate with interpolation. Budget for sim + animation + scene update: <= 4 ms per frame on a mid-range phone, gated as <= 1 ms in this container.

## Determinism
Only + - * / sqrt and `dmath` in src/sim; PCG32; no Date, performance or Math.random; fixed iteration order; enforced by lint. Same seed + input log => same state hash (tested in Node and headless Chromium, WebKit in CI).

## Draw-call map (Medium tier, gameplay)
Main pass: ice 1, blob shadows 1, boards 1, glass 1, stands 1, crowd 1, goal frames 1, nets 1, benches 1, bench players 1, emissive (light rig, ribbon, cube) 2, players 12, puck 1, markers 1, particles 1 = 28. Reflection pass: players LOD2 12, boards 1, goals 1, emissive 2, puck 1 = 17. Composite 1. Total about 46 (budget 70). Probe: 37 draw calls with fewer features and un-LODed players.

## Rules for parallel agents on one filesystem
- A work package writes only inside its listed directories plus `reports/<milestone>/<wp>/`; `tools/dev/check-boundaries.mjs` verifies this.
- Sub-agents never run git, never run `npm install`, never write a shared dist; each has its own harness entry and outDir. Only the integrator edits package.json and `src/game/app/compose.ts` and commits to the development branch.
- Each module exposes one `index.ts` factory; UI strings live in each module's `strings.de.ts`, aggregated by `src/ui/i18n`.
- Every milestone runs as: Wave A (at most 9 parallel builders working against contracts + fixtures) -> Wave B (integrator, touch-bot tester, 2-3 independent critics) -> fix wave (only owners of failed criteria). Each wave is one workflow of fewer than 10 agents.
- Each agent gets a brief in `docs/briefs/` derived from this plan, because sub-agents do not share context.

Note: nothing in this plan comes from stored memory; all facts are from the brief or from the probes listed under "geprueft".

## Realism

## 0. Target, principle, honest limits
Target: the main TV camera of a live hockey broadcast, on a phone. At the gameplay camera a skater is about 40 CSS px tall, so the eye reads silhouette, posture, skating cadence, stick-on-puck contact, ice gloss, arena depth, crowd mood, broadcast graphics and sound. Every technique is chosen by perceived gain per millisecond.

Probe result: a fully procedural scene (ice paint + planar reflection + scratches, boards with fictional ads, glass, 7,237 crowd impostors, 12 IK-posed gear-built players, DOM score bug and touch controls) reads as 3D broadcast hockey in a 588 KB file with 37 draw calls. The same probe shows the limits: from 3 m the capsule-built players look like mannequins, the crowd looks tiled, and at FOV 25.5 deg players were only about 7.5% of screen height. The plan answers each: tele shots only for gameplay and replays, a gear-detail upgrade (M3), structured crowd, tighter default zoom.

Not reachable (said plainly): mocap-quality motion, faces, cloth simulation, true multi-light shadows, a real recorded crowd, console-level close-up replays.

## 1. Levers ranked by perceived gain per millisecond
GPU costs are estimates for an Adreno 619 / Mali-G57 class phone at about 1600x740; they cannot be measured here.

| # | Lever | Technique | Est. cost |
|---|---|---|---|
| 1 | TV lens and operator | FOV 16.5-25.5 deg from (x, 18.5, 35) m, damped pan with look-ahead, hard cuts | free |
| 2 | Ice | under-ice paint + wear map + 5-tap vertical-smear planar reflection | 1.5-2.5 ms shader + 0.5-1 ms extra pass |
| 3 | Posture and stick contact | IK-first animation: skates on ice, blade on ice or puck, head tracks puck | < 0.5 ms CPU |
| 4 | Cadence, lean, snow | phase-driven gaits, lean springs, one particle draw | cheap |
| 5 | Arena depth | dark hazed crowd impostors, boards with kickplate and ads, glass with stanchions, LED ribbon | about 0.5 ms |
| 6 | Grounding | two-layer blob contact shadows instead of shadow maps | 1 draw |
| 7 | Broadcast package | DOM score bug, banners, wipes, replays | no GPU cost |
| 8 | Sound | synthesized skates, stick, boards, post ping, horn, crowd swell | CPU only |
| 9 | Grade | one composite pass (grade, vignette, sharpen); bloom only on High | 0.7 ms (+1 ms bloom) |
| 10 | Gear detail | crests, numbers, names, LOD0 in replays | texture memory |

## 2. Camera (src/gfx/camera)
- Position (x_c, 18.5, 35) m: outside the near boards, 18.5 m up (framing verified in the probe). Zoom presets: Standard FOV 20 deg (about 31 x 23 m of ice visible, skater about 10.5% of screen height = 41 CSS px at 390 px), Weit 25.5 deg (probe: 42 m visible, skaters 7.5%, too small as default), Nah 16.5 deg.
- Operator model: x_c = clamp(0.82*puck.x + 0.6 s * puck.vx, +-20); look-at z = clamp(0.6*puck.z - 1.5, -5, 4.5) so play along the near boards stays in frame; critically damped spring (3.2 rad/s), max pan 60 deg/s, zoom breathing +-1.5 deg (wider on rushes, tighter on net-front scrambles), 0.03 deg hand noise.
- Thumb-safe framing: if the projected puck falls under the stick or button areas, the look-at shifts until it is clear (the 667x375 probe showed players hidden under the buttons).
- Near side: boards, glass and crowd on the camera side form a separate cull group hidden during gameplay (the probe showed their mirrored backs); cutscenes may show them as a dark out-of-focus foreground.
- TV grammar: hard cuts, never a free-flying camera during play. Faceoff: low angle 1.2 s. Goal: scorer tele-follow -> crowd -> replay. Period start: 3 s crane shot from the upper bowl (cube, crowd, ice reflections) - the establishing shot of the first preview.
- Replay director: the 10 s snapshot ring is replayed through the same animation solver; cameras: high reverse angle behind the net, low ice-level tele from the corner (FOV 12 deg), in-net wide (60 deg), overhead; chosen by an unobstructed view of the puck path; 0.4x slow motion with a ramp at the release frame; LOD0 players; fake depth of field; skip by tap.

## 3. Ice (src/gfx/ice) - the largest surface on screen
- Geometry: one rounded-rectangle mesh.
- Under-ice paint: Canvas2D painter, 2048x888 (Low 1024x444), sRGB, mipmaps, anisotropy 4-8: lines, circles, hash marks, creases, home crest at centre, four fictional sponsor marks, soft cloudy variation.
- Shading, tuned in the probe (the first attempt `mix(paint, reflection, k)` turned the ice grey):
```
F = 0.04 + 0.96 * (1 - N.V)^5
k = clamp(1.9*F + 0.07, 0, 0.62) * (1 - 0.5*wear)
color = paint * 1.10 * (1 - 0.42*k) + reflection * 1.05 * k + 0.05 * wear
reflection = mean of 5 taps offset vertically (0, +-0.010, +-0.020 in reflection UV), LOD bias 1.2
```
  The vertical tap pattern gives the smeared reflections typical of scratched ice.
- Planar reflection pass: own mirror camera + texture matrix (about 12 lines; three's Reflector does not expose its camera or layers), 512x256 RGBA8 with mipmaps (Medium: 384x192, updated every second frame). Layer mask: players (LOD2, contrast x1.4), boards with ads, goal frames, light rig, LED ribbon, cube, puck. Crowd excluded. Object height is written into alpha so blur grows with height (contact hardening: skates sharp, torsos soft).
- Low tier: no per-frame reflection pass. A static arena reflection is re-rendered every 6th frame without players, plus one draw of vertically stretched, jersey-tinted smear quads under each player.
- Targets: mean luma of ice pixels in the broadcast shot 0.80-0.90, never below 0.60 in any gameplay shot, < 2% clipped pixels.
- `highp` in the ice fragment shader for rink-space UVs.

## 4. Skate marks, snow, puck
- Wear map: render target 1024x512 (High 2048x1024, Low 512x256) in rink space. R = scratch density, G = snow, B = fresh-ice sheen. Each frame one instanced draw stamps soft quads from the previous to the current position of every skate in contact (blade positions come from the leg IK) and of the sliding puck; hockey stops stamp a snow fan. One texel is 6 cm (3 cm on High), about 1.5 screen px at the gameplay camera, so fresh marks appear as thin arcs behind skaters. Fine structure comes from a tiling 512x512 scratch-stroke texture sampled at two scales and multiplied by the density (this scratch layer was in the probe and reads well at low angles).
- Period cycle: at period start R and G are cleared and B = 1 (freshly resurfaced: stronger, sharper reflections); B decays over about two game minutes; scratches and snow accumulate, so the ice turns matte toward the end of the period - a cue everybody knows from TV.
- Close cameras (High): ribbon mesh for the last 2-3 s of each skate path, 1-2 cm wide.
- Snow spray: one pooled instanced-quad draw (512 / 384 / 192 particles by tier). Emitted on stops (rate proportional to lateral deceleration x speed), tight turns, shots and goalie slides; velocity along the stop direction plus 1-2.5 m/s up, gravity, drag, life 0.35-0.7 s, size 4 -> 18 cm.
- Puck: black bevelled cylinder. A real 7.6 cm puck is about 2 CSS px wide at the gameplay camera, so: visual scale 2.5x at gameplay distance falling to 1.0-1.3x in close shots (physics radius unchanged), soft contact shadow 1.6x the puck (footprint >= 8 CSS px, core >= 5 CSS px, contrast >= 7:1 against the local ice), stretched streak quad above 12 m/s (length = speed / 30), and the shadow separates from the puck when it is airborne. Accessibility option "Puck hervorheben" (plain ring), off by default.

## 5. Arena (src/gfx/arena, src/gfx/textures)
- Boards: strip along the rink path, 1.07 m, yellow kickplate 0.20 m, coloured top rail, about 52 ad panels of 3 m for fictional sponsors painted with the self-made font (probe: NORDWERK, FROSTQUELL, KRONBERG ENERGIE, ALPENFUNK ...). Two 2048x128 strips so repetition is not visible.
- Glass: unlit transparent strip with alpha 0.10 tint, stanchion lines every 1.2 m baked into the alpha texture, bright top edge, a diagonal sheen that slides with camera x, smudges and puck marks near the ends; higher glass and optional netting behind the goals.
- Goals: red tube frame; net = alpha-tested diamond pattern on a curved cage; on a goal the vertex shader bulges the net around the hit point with a decaying spring.
- Benches on the far side (always in frame): seated bench players and standing coaches as static LOD2 instances with a small sway, plus doors. Penalty boxes and scorer table on the near side.
- Stands: 20-24 rows at about 30 deg with aisles every 14 seats, vomitories every 25 m, railings and section fronts - structure that breaks the tiled look seen in the probe. Upper facade with an LED ribbon (animated emissive canvas: sponsors, "TOR!"), catwalk light rig (4 x 14 emissive fixtures), centre-hung video cube with score and clock. Rig, ribbon and cube are in the reflection layer, so they appear on the ice at no extra cost.
- Officials (M3): referee and linesman in striped kit; puck drop at faceoffs.

## 6. Crowd
- 6,000-8,000 camera-facing quads in one instanced draw (Low: 3,000 plus baked row strips). Per instance: atlas cell (32 sprites: seated, standing, arms up, different clothing shapes, pre-shaded), tint (about 45% home colours, 10% away, rest dark neutrals), phase, row height.
- Brightness 0.10-0.22 of albedo, falling with height (probe values); the two rows behind the glass use larger sprites and receive spill light. Distance haze shifts colour toward a desaturated blue-grey (depth cue at no cost). Sprites are painted at 2x and box-downsampled, which pre-blurs them (fake shallow depth of field) without `ctx.filter`.
- Vertex shader: 2-3 cm bob; an excitement uniform switches to standing and arms-up cells with a per-instance delay so a wave spreads from the goal end; about 100 additive one-frame camera flashes on goals and breakaways.

## 7. Lighting, shadows, materials
- No dynamic shadow maps on Low and Medium. Arena light is soft and comes from many fixtures, so the correct look is a two-layer blob (wide 0.62 m, tight 0.34 m; probe) plus small contact dots under each skate, all in one draw. High tier optional: one 1024 px shadow map for players only.
- Player lighting (probe values): hemisphere 1.9 (sky white, ground 0xCFE3F5 = ice bounce, which gives the bright undersides typical of hockey footage) + key 1.5 from the camera side + fill 0.7; a 64 px prefiltered environment map rendered once from the own arena for helmets, visors and skate steel; a rim-light term in the patched material.
- Tone mapping ACES, exposure 1.05 (probe). Whites slightly cool, jersey saturation +10%.

## 8. Players: construction (src/gfx/characters)
- Skeleton, 23 bones: root, pelvis, spine, chest, neck, head, L/R clavicle, upper arm, forearm, hand, L/R thigh, shin, foot, stick. Reference skater 1.85 m plus 7 cm skates: hip joints +-0.105 m, thigh 0.45, shin 0.44, ankle 0.15 above the ice, pelvis to chest 0.40, chest to neck 0.19, shoulder joints +-0.215 (0.33 to the pad edge), upper arm 0.30, forearm 0.27, glove 0.20; stance: hip height 0.82-0.87, torso pitch 36-45 deg (the probe used these numbers and the silhouette read correctly). Variation: height x0.94-1.06, build x0.93-1.10. Goalie: torso x1.18, leg pads 0.29 x 0.86 x 0.17, blocker 0.24 x 0.38, catcher r 0.15, mask with cage.
- Mesh generator: lofted generalized cylinders. Each chain (torso, arm, leg, pants shell, jersey shell, sock) is a list of rings {bone, t, superellipse rx/rz/exponent, offset, atlas region, second bone + weight, looseness}; about 120 rings per skater. The jersey hem ring is wider than the pants (overhang), pants end above the knee with a lip, knee-cap and elbow bulges, shoulder-cap yoke. Rigid parts (helmet with visor and ear guards, face block with nose and jaw planes, glove with cuff roll, skate boot + holder + blade, stick shaft 1.50 m + curved blade) are merged into the same mesh with single-bone weights. Skin weights: two influences, smoothstep over +-6-8 cm around joints. Result: one skinned mesh and one draw call per player, stick included.
- LODs from the same spec by changing ring and radial counts: LOD0 <= 3,200 triangles (replays, cutscenes), LOD1 <= 1,600 (gameplay), LOD2 <= 550 (reflection pass, bench). The probe's unoptimized capsule players used about 4,400 triangles each.
- Baked vertex AO (under the hem, armpits, between the legs, under the helmet brim, inside the collar) computed by the generator against capsule proxies; an `aLoose` attribute drives a 0-1.5 cm speed-dependent jersey flutter in the vertex shader; stick flex up to 6 deg on shots.
- Kits: per team and home/away set one 1024x1024 atlas (Low 512) painted at runtime from a KitDef {base, yoke shape, sleeve and hem stripes, side panel, collar, pants, sock stripes, helmet, gloves, crest id}. Crests are small Path2D painter functions (geometric animal or monogram marks, for example Polarwoelfe: faceted wolf head; Stahlfalken: wing-and-talon chevron); league emblem = flame inside a six-arm ice crystal (already drawn in the probe).
- Numbers and names: a second 1024x1024 decal atlas per team with 20 cells (back number 25 cm, name bar with 8 cm letters, sleeve numbers 10 cm) drawn with the self-made vector block font EisBlock (A-Z, umlauts, 0-9, two-colour outline). The character shader blends the decal over the kit through a second UV set whose cell offset is baked per player.
- Material: MeshStandardMaterial patched via onBeforeCompile (decal layer, per-region roughness from atlas alpha: visor and helmet 0.25, fabric 0.8, steel 0.3, rim term); Low: MeshLambertMaterial with the same decal patch.
- Readability rule: away kits may be white, but pants, helmet, gloves and sock stripes must be saturated (probe: the white team on white ice is carried by its red pants and the shadow). Checked by a colour-distance metric for all 132 pairings.

## 9. Animation without mocap (src/anim, pure TS, runs in Node)
Idea: hockey motion is dominated by three hard constraints that IK satisfies exactly - skates stay on the ice and glide along their blades, both hands hold a rigid stick whose blade rests on the ice or on the puck, and the torso leans with acceleration. Solve those every frame and put authored timing on top.

Solver order per player and frame:
1. Read interpolated kinematics: position, velocity, facing, acceleration, turn rate, action + phase, blade target (owned by the sim), look target.
2. A gait state machine picks one of: quick start (three choppy steps at 3 Hz, torso low), stride, glide, crossover left/right (turn rate > 0.9 rad/s above 4 m/s), tight glide turn, backward C-cuts, pivot, hockey stop; phase advances with cadence f = 0.9 + 1.1 * clamp(|a| / 5, 0, 1) Hz.
3. Pelvis: hip height 0.87 - 0.05*crouch (goalie 0.80), bob 2-3 cm, lateral shift +-6 cm toward the gliding foot, roll into turns = clamp(atan(v^2 * curvature / g), 0, 38 deg), pitch forward on acceleration and back on braking (springs at 8-14 Hz).
4. Foot targets from parametric gait curves in a velocity-aligned frame. Stride: the push foot travels from under the hip (0.17, 0.04) to (0.47, -0.34) with the blade turned out 35 deg and stays on the ice; recovery lifts 6-10 cm and returns within 35% of the cycle; the glide foot points along the travel direction (the probe offsets 0.30 / 0.38 gave an almost straight push leg and a 100-115 deg knee on the glide leg). Stop: both skates turn 80-90 deg within 0.15 s, the body leans away, a snow event fires.
5. Leg IK: analytic 2-bone, knee pole = forward + 20 deg outward; the pelvis drops if a foot cannot reach (reach clamp 0.998).
6. Spine and head: torso pitch 36 + 9*crouch deg, shoulder counter-rotation +-8 deg, head look-at toward puck or pass target (yaw +-70, pitch +-30, 6 Hz spring).
7. Stick solve: rigid shaft from the blade target to the top-hand locus (in front of the top-hand hip at hip height + 0.13 m; shaft elevation about 41 deg in the ready pose); top hand 7 cm from the butt, lower hand 0.35-0.60 m down the shaft; two analytic arm IKs with poles (top elbow out and back, lower elbow out and down - the probe values looked natural); the chest yaws up to 35 deg when a target is beyond 85% reach; one-hand mode when sprinting without the puck (free arm pumps).
8. Write 23 matrices into the PoseBuffer.

Puck contact is exact by construction: while carrying, the sim's puck position is the blade target, and stickhandling is the sim oscillating the carry offset (+-20 cm, 2-3 Hz).

Actions are authored as stick-path tracks, not joint angles; the arms follow by IK. Example:
```
WRIST_SHOT  duration 0.42 s, release at 0.26 s, grip 0.48 m
  blade [t, side, fwd, height, faceYaw]:
    [0.00, 0.45,  0.60, 0.01,   0]
    [0.14, 0.62, -0.25, 0.01, -15]   pull back, load
    [0.26, 0.50,  0.75, 0.02,  10]   snap through, release
    [0.42, 0.20,  1.35, 0.55,  35]   follow through toward the target
  spineYaw: 0 -> -28 -> +10 -> +32 deg;  weightShift: -6 cm -> +10 cm
```
Track list (5-9 keys each, `src/anim/actions/*.ts`): pass forehand, backhand and saucer, receive, wrist, snap, slap (0.75 s, backswing to shoulder height, stick flex at contact), one-timer, backhand shot, deke left/right, poke check, stick lift, shoulder check, stumble, fall + get-up (1.1 s), shot block, faceoff stance + draw, four celebrations, dejection, bench hop.

Upper/lower body split: actions take over stick, arms and spine while the gait keeps the legs alive; full-body actions (slap shot, check) plant both feet. Transitions are critically damped, never linear pops.

Goalies (`src/anim/goalie` + `src/sim/ai/goalie`): stance, shuffle, T-push, butterfly drop (0.18 s) and recovery, butterfly slide, glove high/low, blocker, pad kick left/right, stick save, poke, post seal left/right, cover, pass, reaction to a goal against. Glove, blocker and pad targets are IK-driven toward the sim's predicted intercept point; the sim uses the same seven collision volumes, so what is seen is what blocks the puck.

Authoring without watching real motion: every track carries a comment with its biomechanical intent; the authoring agent renders contact sheets (12 frames x side/front/top) and checks them; an independent agent must name the motion from unlabeled sheets (blind-label test); numeric gates: joint range-of-motion table, foot penetration or float <= 1.5 cm, blade slip angle RMS <= 12 deg outside push and stop phases, hand-to-shaft error <= 1 cm, grounded blade <= 1.5 cm above the ice, joint speed <= 25 rad/s, capsule self-collision in < 2% of frames.

## 10. Post-processing (src/gfx/post)
- Low: straight to the back buffer, no post pass; the vignette is a CSS radial gradient over the canvas (free; used in the probe).
- Medium: scene -> RGBA8 target with 2x MSAA -> one composite pass (grade, vignette, 5-tap unsharp at 0.25 for the slightly over-sharpened TV look).
- High: plus bloom-lite (threshold 0.9, two down and two up dual-kawase steps at 1/2 to 1/8 resolution) for light-rig glints, LED boards and visors, plus 2% grain.
- Replays (Medium/High): fake depth of field by blending the bloom mip where depth is far from focus; replays may run at 30 fps.
- No float render targets anywhere. Dynamic resolution by viewport scaling inside a fixed-size target (0.55-1.0), no canvas reallocation.

## 11. Presentation with an original identity (src/ui/broadcast, src/ui/hud)
- Palette: navy #101820, ember #E2531F, ice #F4F6F8, glacier #58C7FF, gold #FFD23A. Shapes: rounded capsules and an ember-to-ice gradient; no chrome bevels, no network-style marks, nothing modelled on an existing hockey game.
- Score bug top centre (probe): team colour chips, abbreviations, tabular score, period ("2. DRITTEL"), clock; a chip slides out for "UEBERZAHL 1:32"; goal banner "TOR! #17 M. BRANDT (12.)" with assists; lower thirds; intermission stats; "Spieler des Spiels".
- Transition: an ember-to-ice-shard wipe built from the league emblem as an animated CSS mask over the canvas.
- German hockey vocabulary throughout: Bully, Drittel, Verlaengerung, Penaltyschiessen, Strafzeit, Unerlaubter Weitschuss, Abseits, Ueberzahl/Unterzahl, Torschuesse, Wechsel.

## 12. Audio (src/audio) - all synthesized
The AudioContext starts on the first tap. Every one-shot is rendered once with OfflineAudioContext into buffers (verified in the probe) and played with small pitch and gain jitter. Generated reverb impulse (1.6 s filtered-noise decay plus early taps) on Medium/High. Stereo pan by screen x, gain by distance to the camera target.

| Sound | Recipe |
|---|---|
| stride push | band-pass noise 2.5-5 kHz, 120 ms swell, gain by push force; live voices for the 4 skaters nearest the camera target |
| hockey stop | band-pass noise sweeping 5.2 -> 2.6 kHz, 60 ms attack, 500 ms decay (probe) |
| stick on puck | 5 ms click + damped modes at 900 Hz and 1.7 kHz, 60 ms |
| slap shot | 3 ms full-band crack + 180 Hz thump + high-pass whoosh |
| puck on boards | damped 95 and 140 Hz, 150 ms, + comb-filtered rattle |
| puck on glass | modes at 380, 610, 950 Hz + rattle |
| post ping | inharmonic modes 1280 / 2140 / 3390 / 5230 / 7480 Hz with 0.3-0.9 s decays + 30 ms impact noise (the probe spectrogram shows the five partials) |
| body check | 70 Hz thump + board rattle + crowd "ooh" |
| goal horn | detuned saw/square stacks near 120 / 150 / 180 Hz through a waveshaper, 2.5 s, reverb |
| whistle, buzzer | 2.9 + 3.1 kHz with 40 Hz tremolo; 300 Hz square cluster |
| crowd | three 6 s loops (calm, engaged, roar) from 60-120 formant-filtered noise voices, crossfaded by an excitement value driven by sim events; "ooh" and groan as formant glides; power-play clap pattern |
| organ | additive drawbar partials + tremolo playing six original motifs (no existing stadium tunes) |

Limits: no commentary; the crowd is a sound texture, not real voices.

## 13. Quality tiers at a glance

| | Low | Medium (default) | High |
|---|---|---|---|
| reflection | static arena every 6th frame + smear quads | 384x192 every 2nd frame | 512x256 every frame, contact hardening |
| wear map | 512x256 | 1024x512 | 2048x1024 + trail ribbons |
| ice texture samples per pixel | <= 4 | <= 6 | <= 10 |
| players | LOD1, Lambert | LOD1, Standard | LOD1 in play, LOD0 in replays, wrinkle normals |
| crowd | 3,000 + strips | 6,000 | 8,000 + flashes |
| shadows | blobs | blobs | blobs + optional 1024 shadow map |
| post | CSS vignette | 2x MSAA + composite | + bloom + grain |
| particles | 192 | 384 | 512 |

## Gameplay

## Controls (landscape, two thumbs)
- Left thumb: floating virtual stick anywhere in the left 45% of the screen (radius clamp(48 px, 15 vmin, 66 px), dead zone 12%, analog magnitude = skating intent).
- Right thumb: three round buttons in an arc (probe sizes at 844x390: SCHUSS 86, PASS 68, SPRINT 62 CSS px; sized in vmin with clamps).
  - With the puck: SCHUSS tap = wrist or snap shot; hold = slap-shot charge (ring fills, maximum at 0.7 s). Aim = left-stick direction at release mapped onto the goal mouth, with aim assist toward the open side. PASS tap = pass to the teammate best matching the stick direction (cone +-35 deg, lane score); hold > 250 ms = harder lead or saucer pass. Pressing SCHUSS before a pass arrives = one-timer. SPRINT hold = hustle (+12% top speed, drains stamina); double tap = deke in stick direction (0.35 s cooldown).
  - Without the puck the labels change: SCHUSS -> CHECK (body check when closing within 2.2 m, otherwise poke check), PASS -> WECHSEL (switch to the best-placed teammate; auto-switch on loose pucks is on by default), SPRINT unchanged. Automatic backward skating when defending.
  - Faceoff: tap SCHUSS as the puck drops (120 ms window); stick direction picks the draw direction. Shootout: stick + SCHUSS + deke.
- Options: left-handed mirror, button size, aim and pass assist strength, vibration on Android.

## Skating model (sim, 2D on the ice plane plus facing)
Acceleration 5.5 m/s^2 from rest falling to 1.2 near top speed; top speed 8.6 m/s (hustle 9.6), scaled by the speed attribute; lateral grip limit 7.5 m/s^2 (turn radius v^2 / 7.5: 4.8 m at 6 m/s, 8.5 m at 8 m/s; tighter turns bleed speed); hockey stop 9 m/s^2; backward 70%; pivot 0.25 s. Momentum is kept, because it has to feel like ice, but lean and stick react in the same frame so input feels immediate. Constants are fixed in the M0 sim-feel spike against measured bands.

## Puck
3D point mass with radius; ice friction 0.06 (fresh) to 0.10 (snowy), quadratic air drag, gravity; restitution: boards 0.55, glass 0.45, posts 0.75 (plus ping event), ice 0.25, goalie pads 0.20, bodies 0.15; the net captures (velocity x0.1). Goal = puck fully across the line between the posts and under the bar, entering from the front. Four substeps per tick with swept tests.
- Possession: capture zone in front of the blade (speed and angle limits from the "hands" attribute); a carried puck follows a carry point that the sim oscillates for stickhandling; lost through checks, poke checks and sharp turns at speed.
- Shots: wrist 26-34 m/s, slap 36-44 m/s; error cone from accuracy, charge, speed and pressure; ballistic elevation; deflections off sticks and bodies. Passes 12-22 m/s to a lead point.

## Contact
Body check (closing speed and angle decide: bump, stumble 0.6 s, fall 1.4 s), poke check, stick lift, puck protection, simplified board pins. Bad checks become penalties in M4.

## AI
- Team layer (10 Hz): situation classifier (attack, defend, loose puck, transition, power play, penalty kill, faceoff) -> role slots from formation tables indexed by puck zone (`src/data/tactics`): 1-2-2 forecheck, zone defence (box + 1), breakout, cycle; later umbrella / 1-3-1 and box / diamond.
- Skater layer (staggered, 30 Hz): utility choice among carry, pass(i), shoot, dump, deke, protect with the puck and pressure, cover, slot, backcheck, block without it; pass lanes by time-to-intercept sampling; shot value from a distance/angle grid x traffic x goalie displacement; steering respects the skating model.
- Goalie: angle and depth play; shuffle, T-push and butterfly slide with speed limits; reaction delay; save selection by time-to-arrival vs limb travel; rebounds from restitution; covers slow pucks.
- Four levels (Einsteiger, Fortgeschritten, Profi, Legende): AI reaction delay 350 -> 120 ms, decision and aim noise, goalie reaction 260 -> 140 ms, user aim assist strong -> off. No hidden rubber-banding.

## Rules in stages
- M1: goals, centre faceoffs, frozen puck, one 3-minute period loop.
- M2: three periods (default 3 x 4 min; options 2 / 4 / 6 / 10), all nine faceoff dots, puck out of play, overtime 3-on-3 sudden death (3 min), Penaltyschiessen (3 rounds, then sudden death).
- M4: offside with tag-up, automatic icing, 2-minute minors (tripping, hooking, interference, boarding, slashing) with 5v4 / 5v3 / 4v4, penalty clocks, empty net and goalie pull, four forward lines and three defence pairs with fatigue and automatic changes.
- Out: fighting, video review, injuries, manual goalie control.

## Modes, league, persistence
- Schnelles Spiel; Saison ("Eisfeuer Liga": 12 fictional teams, 22 match days, 3-point table as usual in German and IIHF hockey, playoffs with best-of-3 quarter and semi finals and a best-of-5 final, other games simulated from ratings); Penaltyschiessen; Training.
- Teams have OFF / DEF / TW ratings; players have speed, shot power, accuracy, passing, hands, checking, stamina. All names, places, crests and sponsors are invented and checked against real clubs in M0.
- Save: versioned JSON (< 100 KB) in localStorage behind a try/catch wrapper with in-memory fallback and an export/import code, because the preview host may block storage.

## Mobile

## Touch and layout
- Pointer events with setPointerCapture and `touch-action: none`; multi-touch verified in the probe (stick + SCHUSS held simultaneously through CDP). Controls >= 56 CSS px, sized with clamp() in vmin; safe-area insets; no text selection, callout, pinch zoom or overscroll.
- The probe at 667x375 showed two problems that are now rules: (1) fixed-pixel controls cover too much ice -> vmin sizing, 60-78% opacity, thumb-safe camera framing; (2) the score bug wrapped onto two lines -> no-wrap plus scale-to-fit, tested at 667x375, 844x390 and 932x430.
- Any aspect ratio: the preview host adds its own chrome, so the canvas can be anything from 16:9 to 21:9; the camera locks horizontal coverage and the HUD reflows.
- Portrait: orientation lock is unreliable in the preview host, so the whole app container is rotated 90 deg by CSS with remapped touch axes, plus a small rotate hint. The game is playable the moment the phone is turned, with or without OS rotation.
- Start screen "Tippen zum Starten" = audio unlock + best-effort fullscreen + loading progress ("Eis wird aufbereitet ..."). Pause on visibilitychange; audio resumes after interruptions; a WebGL context-loss handler rebuilds the procedural textures.

## Readability on a 6-inch screen
- Skater >= 10% of screen height in the Standard camera (about 6.5 mm). Puck: enlarged visual with contact shadow and streak (footprint >= 8 CSS px, contrast >= 7:1; a true-scale puck would be about 2 CSS px). Controlled player: gold ring on the ice (probe) plus a small name tag; pass target: thin arrow; off-screen teammates: edge chevrons.
- HUD text >= 12 CSS px, score digits 15-18 px bold with tabular figures, contrast >= 4.5:1 on a scrim.

## Performance budgets (CI gates; phone frame rate cannot be measured here)

| | Low | Medium | High |
|---|---|---|---|
| internal resolution | <= 1280x592 | <= 1600x740 | <= 2000x924 |
| draw calls, all passes | <= 45 | <= 70 | <= 110 |
| triangles, all passes | <= 90k | <= 180k | <= 320k |
| GPU texture + target memory | <= 40 MB | <= 80 MB | <= 140 MB |
| extra passes | wear | wear, reflection, composite | + bloom chain |

- Probe reference: 37 draw calls and 195k triangles including the reflection pass, with un-LODed 4.4k-triangle players. With LOD1/LOD2, Medium lands near 46 draw calls and about 110k triangles.
- CPU: sim + animation + scene update <= 4 ms per frame on a mid-range phone, gated as <= 1 ms in this container and re-measured under 4x CPU throttling in Chromium. Zero allocations in the frame loop (test: heap growth < 1 MB over 3,000 frames).
- Estimated GPU frame on an Adreno 619 / Mali-G57 class device at Medium: 5-8 ms (ice 1.5-2.5, reflection 0.5-1, players 0.5, crowd 0.5, composite 0.7, rest 1-2). These are estimates, not measurements.

## Tier selection and governor
Boot micro-benchmark (40 frames of the arena at Medium, off-screen) picks the tier. Runtime governor on a frame-time moving average: first lower the render scale in 5% steps (0.55-1.0), then drop a tier; thermal drift (frame time +20% over 60 s) lowers the scale. Manual override and a 30 fps "Energiesparen" option in settings, where an fps/tier readout is also available.

## Download and start-up
- One HTML file without binary assets: target <= 2.5 MB at M1, <= 3.5 MB at M3, hard cap 6 MB (channel limit 16 MB).
- Procedural textures for the arena and two teams generated in <= 1.5 s on a phone (gated here as <= 400 ms under 4x CPU throttle), spread over frames behind the loading bar; shaders precompiled with compileAsync.
- Textures RGBA8 only, at most 2048 px, no float targets, `highp` only where needed.

## Packaging from the same code
1. Artifact preview: Vite single file -> `tools/artifact/make-fragment.mjs` -> fragment (title, style, markup, inline scripts; all CSS prefixed `ef-` and rooted in `#eisfeuer-root` so the host wrapper cannot break it) -> `tools/artifact/lint.mjs`. No network requests, no workers, no service worker.
2. PWA (M5): second Vite config with manifest, generated icons and a cache-first service worker, for hosting outside the preview (only with the user's go-ahead).
3. Capacitor 8 (M5): Android debug APK built in GitHub Actions (landscape lock, immersive mode, haptics, Preferences storage); iOS: unsigned simulator build on a macOS runner to prove it compiles. Signed store builds need the user's accounts (optional, last).
- MIT notice for three.js on a "Lizenzen" screen.

## Verification

Every work package ships its own harness page and an `npm run verify:<wp>` script that writes numbers and images to `reports/<milestone>/<wp>/`. Gates are numeric wherever possible; visual judgement is done by agents that did not build the thing.

| What | How it is verified without a human |
|---|---|
| Types, boundaries, purity | tsc; eslint import-boundary rules; lint: no Math trig/random/Date in src/sim, no three or DOM in src/sim and src/anim, no hardcoded UI strings; changed files must lie inside the owner's directories |
| Sim correctness | vitest unit and property tests: rink containment over 1e6 random shots, no energy gain on bounces, goal truth table, rule scenarios (offside, icing, penalties), serialize/restore round trip |
| Determinism | same seed + input log -> same state hash after 100k ticks in Node and in headless Chromium; WebKit in CI |
| Balance and stability | Node batch of 300+ AI-vs-AI games per difficulty preset (worker threads, target >= 200x real time) against KPI bands: goals per 12-minute game 4.5-8.5, shots per team 14-30, save rate 0.87-0.93, pass completion 65-85%, power-play conversion 15-28%, icing and offside 2-8 each, possession 40-60%, side bias < 3%, +10 rating -> 62-78% wins, no stall > 20 s, no NaN, every game ends in a valid state |
| Controls and flow | scripted touch bot through the real UI in headless Chromium (CDP multi-touch, 640x296): start, skate, pass, shoot, score, pause, finish a match; portrait viewport stays playable; touch -> InputFrame latency <= 1 tick; zero console errors |
| Look, stills | fixed shot list from deterministic fixtures at 844x390@2x and 667x375@2x: S1 centre faceoff, S2 zone play, S3 net-front, S4 goal + crowd, S5 low replay, S6 establishing wide, S7 kit pair close, S8 goalie save, S9 menu, S10 HUD states. Metrics: ice luma 0.80-0.90 with < 2% clipped pixels, crowd luma 0.04-0.16, skater height >= 10%, puck footprint and contrast, kit colour distances, HUD inside the safe area and not wrapped, no missing-texture colours, pixel diff against the previous milestone |
| Look, judgement | two independent critic agents score a fixed rubric 1-5 on ten criteria (reads as TV hockey; glossy scratched ice; players read as hockey players in gear; natural posture; stick on ice; believable crowd; correct boards and glass; readable HUD; no artifacts; original look): average >= 4.0, none < 3 (M3: 4.3 / 3.5). A third "realism critic" lists the five things that look most fake; that list seeds the next wave. The probe showed that this works: looking at the screenshots found mirrored text, grey ice, a tiled crowd and too-small players |
| Motion | contact sheets (12 frames x 3 views) and 2 s flip-book strips; kinematic gates (range of motion, foot float, blade slip, hand-to-shaft error, joint speed); blind-label test by an independent agent |
| Audio | each recipe rendered offline -> WAV -> peak, RMS, duration, spectral centroid and decay time against its spec, plus a spectrogram image for a vision check (verified in the probe); two-minute event-log mix: no clipping, loudness in band; no AudioContext before the first tap |
| Performance proxies | renderer.info draw calls, triangles and programs per shot and tier against the budgets; texture and target memory computed from sizes; texture-sample count per material from shader source; relative SwiftShader frame cost between tiers and against the previous build (+-20% gate; absolute numbers are meaningless: about 450 ms per frame at 1688x780 here); JS frame cost in Node and under 4x CPU throttle; heap growth; bundle size; boot time |
| Preview compliance | lint: one file <= 16 MB, no html/head/body wrappers, no external URLs, no fetch/XHR/WebSocket/service worker/non-blob worker, no ctx.filter; the fragment loads from file://, inside a foreign wrapper page and inside a sandboxed iframe with zero errors and a first frame |
| IP and licenses | blocklist grep (league, publisher, real team and player names) over source and generated strings; name-collision search report; license manifest (three.js MIT; any optional CC0 file with source URL and license text) |
| Other engines and builds | GitHub Actions: Playwright WebKit and Firefox smoke render with screenshots read back by the agent (cannot run locally); Android APK build; unsigned iOS build |

Because SwiftShader is slow, motion and bot runs use low resolution and step the sim directly; only stills are rendered at full resolution.

What stays unverifiable here: real frame rate, heat and touch feel on physical phones. Mitigation: budgets, the runtime governor, and the user's reaction to each preview (which is feedback, not a task).

## Milestones

### M0 Fundament, Vertraege, Spikes

Goal: Toolchain, frozen contracts, verification harness and three spikes that settle the riskiest questions (procedural skinned players and IK animation in motion, the look, the skating feel) before many agents fan out. No mandatory preview; the look-dev spike may be published if it passes the rubric.

Work packages:

- **A1 Repo scaffold and artifact pipeline** (`repo root config files, tools/artifact/, tools/dev/, harness/_template/, .github/workflows/ci.yml`): package.json with pinned deps (three 0.187.0, vite 8.4.0, vite-plugin-singlefile 2.3.4, typescript 7.0.2, vitest 5.1.2, pngjs, pixelmatch), tsconfig strict, eslint with import-boundary and sim-purity rules, per-work-package harness entries building to .out/<wp>/, tools/artifact/make-fragment.mjs (single-file HTML -> fragment with title, style, markup, inline scripts) and lint.mjs (size, no external URLs, no fetch/XHR/WebSocket/service worker/non-blob worker, no ctx.filter), tools/dev/check-boundaries.mjs, CI workflow.  
  Acceptance: npm run build:artifact yields .out/app/eisfeuer.fragment.html (hello scene) that loads headless from file:// and inside a foreign wrapper page with zero console errors; the lint self-test flags all seeded violations and passes the clean build; a CI run on the development branch is green (read back through the GitHub API).
- **A2 Contracts and fixtures** (`src/contracts/, src/fixtures/, docs/CONTRACTS.md`): All shared types and constants (rink, sim state layout, input frame, events, render view, 23-bone skeleton spec and PoseBuffer, kit and atlas layout, quality tiers and budgets, string keys) and analytic fixtures that generate SimState streams without the real sim: skate-loop (sprint, stop, crossover circle, backward, slalom), shot-save, faceoff, goal-celebration. docs/CONTRACTS.md lists invariants.  
  Acceptance: tsc passes; unit tests for rink helpers (point in rink, nearest board normal) and the UV convention (a glyph painted at +x,+z reads upright from the +z camera); fixture continuity (speed change per tick within the acceleration limit, positions inside the rink); a top-down debug PNG of each fixture is inspected.
- **A3 Sim core** (`src/sim/core/`): Fixed-step loop, PCG32 RNG, dmath (polynomial sin/cos/atan2), struct-of-arrays state allocation, FNV-1a state hash, 600-tick snapshot ring, input log record and replay, serialization.  
  Acceptance: vitest: dmath error <= 1e-6 over 1e6 samples; same seed + input log gives the identical hash after 100k ticks in Node and in headless Chromium; serialize -> restore -> continue gives the identical hash; lint proves no Math trig, Date or random in src/sim.
- **A4 Verification harness** (`tools/verify/`): Shot runner (Playwright, fixed viewports, fixture/tier/camera selected by URL hash, waits for a ready flag), metrics library (region luminance, clipping, contrast, colour distance, projected sizes from debug JSON, pixelmatch against goldens), contact-sheet and flip-book builders, audio tools (WAV writer, ffmpeg spectrogram, centroid, decay, peak), budget gate from renderer.info, CPU-throttle timing and multi-touch helper through CDP, report writer.  
  Acceptance: Self-test on a dummy scene produces every output type; metric unit tests on synthetic images pass; the multi-touch helper registers two simultaneous pointers; a deliberate luminance or budget violation fails the gate.
- **B1 Spike: character and animation** (`spikes/char-anim/, docs/adr/0002-characters-animation.md`): Minimal skinned-loft generator (torso, arms, legs as rings; rigid helmet, gloves, skates, stick), gait generator (stride, glide, stop), leg IK and two-hand stick solver driven by the skate-loop fixture; contact sheets and metrics. Decides skinned loft (plan A) versus rigid single-bone parts (fallback) and records measured numbers.  
  Acceptance: On the fixture: foot penetration or float <= 1.5 cm, hand-to-shaft error <= 1 cm, grounded blade <= 1.5 cm above the ice, no joint outside the range-of-motion table; an independent agent names stride, glide and stop correctly from unlabeled contact sheets; the ADR states go or fallback.
- **B2 Spike: look-dev arena and ice** (`spikes/lookdev/, docs/STYLEGUIDE-realism.md`): Rebuild the probe scene under repo conventions (ice paint, reflection pass with layer mask, scratch layer, boards and ads, glass, crowd impostors, light rig, ribbon, blob shadows, DOM HUD mock), tune it, and write docs/STYLEGUIDE-realism.md with numeric look targets, the shot list S1-S10 and the critic rubric.  
  Acceptance: S1 and S6 pass the metrics (ice mean luma 0.80-0.90, crowd 0.04-0.16, no mirrored text) and two independent vision critics score a rubric average >= 4.0; draw calls <= 45, triangles <= 200k.
- **B3 Spike: sim feel** (`spikes/sim-feel/, docs/adr/0003-skating-puck-model.md`): Skater dynamics, puck, boards and goal with a top-down debug canvas and a scripted input bot; tune the constants and record them.  
  Acceptance: Measured in headless runs: 0 to 90% of top speed in 2.2-2.8 s; stop from top speed within 3.5-5.0 m; turn radius at 6 m/s 4.5-5.5 m; an 18 m/s pass still travels >= 13 m/s after 30 m; 1e6 random shots never leave the rink; puck energy never increases on a bounce.
- **B4 League identity and IP clearance** (`src/data/league/, docs/brand/`): Twelve fictional team names, places, colours and kit drafts, league name and emblem brief, sponsor names for the boards; web search of every name and motif against real hockey clubs, leagues and brands; blocklist file for the IP lint; UI design tokens (palette, radii, type scale).  
  Acceptance: The collision report lists the searches and shows no conflicts (or replaced names); every home/away pairing reaches the kit colour-distance thresholds against each other and against the ice; the blocklist lint passes on the repository.

Acceptance criteria:

- All work-package checks pass and check-boundaries reports no file outside owned directories.
- Contracts v1 are frozen (hash recorded in docs/CONTRACTS.md).
- ADR 0002 (characters and animation) and ADR 0003 (skating and puck model) contain a decision with measured numbers.
- CI on the development branch is green and uploads the fragment and screenshots.
- docs/STYLEGUIDE-realism.md defines look targets, shot list and rubric used by all later milestones.

### M1 Erstes spielbares Preview: 5-gegen-5 in der Arena

Goal: The user opens the link, taps to start, sees a crane shot over the arena and then skates, passes and shoots in a 5-on-5 scrimmage against AI with goalies; goals trigger horn, crowd and the score bug. It already looks like TV hockey: reflective scratched ice, boards with ads, glass, crowd, procedural skinned players with skating animation and sticks on the ice. Wave A = packages 1-9 in parallel, Wave B = packages 10-11.

Depends on: M0

Work packages:

- **1 Render core and ice v1** (`src/gfx/renderer/, src/gfx/ice/`): Renderer setup, tiers Low and Medium, render graph, own planar reflection pass (512x256, mipmaps, layer mask), ice shader with the tuned blend formula, under-ice paint painter (2048x888), wear target (1024x512) with skate stamps, blob shadows, puck visual with scaling, shadow and streak.  
  Acceptance: On the skate-loop fixture: ice mean luma 0.80-0.90 in S1; reflection on/off differs measurably in the board-reflection region; wear target mean rises monotonically over 60 s and trails are visible in a close shot (vision check); texture samples per ice pixel <= 10/6/4 by tier (counted from shader source); UV-upright test passes.
- **2 Arena v1 and textures/font** (`src/gfx/arena/, src/gfx/textures/`): Boards with kickplate and rail, ad panels painted with the EisBlock vector font, glass with stanchions, goal frames and alpha-tested nets, stands with aisles, 6,000 crowd impostors with bob and cheer uniform, light rig, LED ribbon, near-side cull group.  
  Acceptance: Static draw calls <= 12 and triangles <= 60k; crowd luma within 0.04-0.16 in S6; glyph sheet including umlauts is legible (vision check); no mirrored ads from the broadcast camera; raising the cheer uniform from 0 to 1 changes at least 30% of crowd sprites (image diff).
- **3 Player generator and kits v1** (`src/gfx/characters/`): Mesh generator (LOD1 and LOD2), skater and goalie specs, kit atlas painter for two teams, back numbers through the decal atlas, skinned instances that read the PoseBuffer.  
  Acceptance: Node tests: weights sum to 1 with at most two influences, no degenerate triangles, LOD1 <= 1,600 and LOD2 <= 550 triangles, bind-pose height 1.85-1.95 m including skates; an eight-view turntable sheet passes the proportion checklist by vision (shoulder to hip width >= 1.5, visible hem overhang, helmet with visor, gloves, skates); 12 players cost 12 draw calls.
- **4 Animation v1** (`src/anim/`): Skeleton, analytic IK, gaits (quick start, stride, glide, turn lean, stop), stick solver (carry, ready, receive), head look-at, action tracks for forehand pass, wrist shot and slap shot, basic goalie stance, shuffle and butterfly, one celebration.  
  Acceptance: Node metrics on fixtures: foot float <= 1.5 cm, blade slip RMS <= 12 deg, hand-to-shaft error <= 1 cm, joint speed <= 25 rad/s; solve cost <= 30 microseconds per player; an independent agent labels at least 6 of 7 unlabeled contact sheets correctly.
- **5 Sim physics and actions v1** (`src/sim/physics/, src/sim/actions/`): Skater dynamics, puck (friction, drag, bounces, posts, net capture), goal detection, possession and carry, pass, wrist and slap shot, soft player-player collision.  
  Acceptance: Property tests (rink containment, no energy gain, 20-case goal truth table) pass; constants lie inside the ADR 0003 bands; determinism hash test passes; a step with 12 skaters takes <= 25 microseconds.
- **6 AI v0, goalie v1, mini rules** (`src/sim/ai/, src/sim/rules/`): Positional slots by puck zone, chase and support, simple pass and shoot decisions, goalie angle play with butterfly block, centre faceoff after goals and at period start, 3-minute period clock, frozen-puck whistle.  
  Acceptance: 200 headless AI-vs-AI scrimmages: no NaN, no stall > 15 s, 0.2-1.5 goals per team per 3 minutes, goalie save rate 0.80-0.95, possession of each team 35-65%.
- **7 UI, touch, HUD v1** (`src/ui/`): Tap-to-start and loading screen, floating stick, three buttons with context labels, score bug, goal banner, rotated layout in portrait, safe areas, vmin sizing, pause.  
  Acceptance: Playwright at 844x390, 667x375, 932x430 and 390x844: no wrapped or clipped HUD text, controls >= 56 CSS px and not overlapping; CDP multi-touch with stick and button held together yields an InputFrame containing both; portrait stays playable with rotated axes; touch to InputFrame latency <= 1 tick.
- **8 Audio v0** (`src/audio/`): Engine with unlock on tap, offline-rendered recipes: stride and stop scrapes, stick-puck tap, pass, slap crack, board thud, post ping, horn, whistle, crowd bed with goal roar, generated reverb.  
  Acceptance: Each recipe passes its spec (duration, peak <= -1 dBFS, centroid band, decay time) and a spectrogram vision check; a 30 s scripted event mix does not clip; no AudioContext runs before the first pointerdown.
- **9 Camera v1** (`src/gfx/camera/`): Broadcast operator with the three zoom presets, thumb-safe framing, establishing crane shot, goal cut.  
  Acceptance: On fixtures: the puck is inside the central 80% x 76% of the frame in >= 97% of ticks and under a control in <= 2%; skater height >= 10% of the screen in Standard; second difference of camera yaw stays under the jitter limit; the near boards never show their backs.
- **10 Integration and packaging (Wave B)** (`src/game/app/, repo root config`): Compose all modules, main loop, automatic tier choice, build and lint the fragment, hand the file to the orchestrator for publishing.  
  Acceptance: Fragment <= 2.5 MB and lint clean; first frame within 3 s at 4x CPU throttle; zero console errors in a 3-minute bot session; Medium <= 70 draw calls and 180k triangles, Low <= 45 and 90k.
- **11 Touch bot and critics (Wave B)** (`tools/bots/, reports/m1/`): Scripted touch bot that plays through the real UI; two visual critics and one realism critic who did not build anything.  
  Acceptance: The bot completes at least 70% of 20 passes and scores at least one goal within 5 simulated minutes; rubric average >= 4.0 with no criterion below 3 on S1, S2, S3, S6, S7; a list of the five most fake-looking things is filed for the next wave.

Acceptance criteria:

- Preview fragment <= 2.5 MB passes the artifact lint and loads from file:// and inside a wrapper page with zero console errors.
- Shots S1, S2, S3, S6, S7 at 844x390@2x and 667x375@2x pass all image metrics and reach a rubric average >= 4.0 with no criterion below 3 from two independent critics.
- Animation gates pass and the blind-label test reaches at least 6 of 7.
- The touch bot starts a game, completes passes, scores a goal and uses stick and button simultaneously; the portrait viewport is playable.
- 200 headless scrimmages run without NaN, escapes or stalls; the determinism hash test passes.
- Budgets hold for Low and Medium; audio recipes pass their specs and audio starts only after a tap.
- IP blocklist lint passes.

### M2 Echtes Spiel: Spielfluss, KI, Torhueter, Wiederholungen

Goal: A complete match from menu to result: three periods, all faceoffs, overtime and shootout, tactical team AI, goalies with real saves, checking, player switching, difficulty levels, goal replays, full sound. Wave A = packages 1-9, Wave B = package 10.

Depends on: M1

Work packages:

- **1 Rules v1** (`src/sim/rules/`): Three periods with clock options, all nine faceoff dots, puck out of play and frozen puck, intermissions, 3-on-3 sudden-death overtime, shootout, end states.  
  Acceptance: 30 scripted scenario tests pass; in a 300-game batch every game ends in a valid state, a faceoff follows every whistle within 8 s and no rule deadlock occurs.
- **2 Team AI v1** (`src/sim/ai/team/, src/sim/ai/skater/, src/data/tactics/`): Situation classifier, formation tables (forecheck 1-2-2, zone defence, breakout, cycle, neutral zone), utility decisions, pass-lane evaluation, shot-value grid.  
  Acceptance: Batch KPIs: 14-30 shots per team per 12 minutes, pass completion 65-85%, balanced zone time, no clustering (mean nearest-teammate distance >= 4 m).
- **3 Goalie v2** (`src/sim/ai/goalie/, src/anim/goalie/`): Collision rig with seven volumes, save selection (glove, blocker, pads, stick, butterfly slide), rebounds, covers, reaction model, and the full goalie pose set driven by the same targets.  
  Acceptance: Save rate against AI shots 0.87-0.93; in a 5,000-shot grid no puck passes through a rig volume; the plotted goal map shows plausible weak spots (inspected); at least 7 of 9 goalie contact sheets are labelled correctly by an independent agent.
- **4 Contact, possession v2, switching** (`src/sim/actions/, src/sim/physics/`): Body check, poke check, stick lift, puck protection, stumble and fall states, loose-puck battles, deke, one-timer, automatic and manual player switching.  
  Acceptance: Scenario tests pass; batch shows 8-30 hits and 20-60 turnovers per game; after a completed pass the controlled player is the receiver within 2 ticks.
- **5 Action animations v2** (`src/anim/actions/`): Checks, hit reactions (stumble, fall, get-up), faceoff stance and draw, backhand, one-timer, deke, four celebrations, dejection.  
  Acceptance: Kinematic gates pass; blind-label accuracy >= 80%; falls and get-ups never penetrate the ice by more than 2 cm.
- **6 Replay and director v1** (`src/sim/replay/, src/gfx/camera/`): Snapshot-ring playback through the animation solver, goal replay from two angles at 0.4x speed, skip by tap.  
  Acceptance: The replay reproduces the recorded puck path within 1 cm; replay cameras keep puck and scorer in frame in >= 95% of frames; shot S5 passes the rubric.
- **7 Match-flow UI** (`src/ui/`): Main menu, team select, match intro, period and intermission panels, pause menu, results, difficulty select; all German.  
  Acceptance: Playwright walks every screen at three viewports without text overflow; lint finds no hardcoded UI strings; text contrast >= 4.5:1.
- **8 Audio v1** (`src/audio/`): Crowd excitement model with three crossfaded beds, reactions (ooh, groan, clap pattern), six original organ motifs, full effect set with variations, mixer with ducking, volume settings.  
  Acceptance: All recipes pass their specs; a 2-minute simulated match mix stays in the loudness band without clipping; the excitement curve correlates with the event log (r >= 0.6).
- **9 Balancing and difficulty** (`tools/verify/sim-batch/, src/data/tuning/`): Batch runner with worker threads and KPI report, four difficulty presets, rating influence, a scripted average-human bot (250 ms reaction, noisy aim).  
  Acceptance: 300 games per preset hit the KPI bands; +10 rating gives 62-78% wins; side bias < 3%; the average-human bot wins 40-60% on Fortgeschritten.
- **10 Integration, bot, critics (Wave B)** (`src/game/app/, tools/bots/, reports/m2/`): Integrate, run the touch bot through a full match, critics review S1-S8, build and hand over the preview.  
  Acceptance: The bot plays from menu to result screen with zero errors; fragment <= 3 MB; budgets hold; rubric average >= 4.0.

Acceptance criteria:

- A full match (menu, three periods, possible overtime and shootout, result) completes by bot without errors at 844x390 and 667x375.
- Balance batch of 300 games per preset is inside all KPI bands and every game ends in a valid state.
- Goalie collision truth test and save-rate band pass.
- Goal replay shows the scoring play from two angles and passes the S5 rubric.
- Audio mix test passes; fragment <= 3 MB; budgets hold.

### M3 Realismus-Pass

Goal: Close the gap the critics and the probe exposed: gear detail, names and numbers, twelve team identities, richer skating, living arena, better ice and effects, post-processing, TV direction, officials. Packages 1-6 depend only on M1 and should run as a parallel track to M2; packages 7-8 need M2. Wave B = package 9.

Depends on: M1, M2 (only packages 7-9)

Work packages:

- **1 Players v2** (`src/gfx/characters/`): Profile-curve gear detail (helmet shell with ear guards and visor, shoulder caps, elbow bulges, glove cuff and finger block, thigh pads, knee caps, skate boot with tendon guard and holder), baked vertex AO, LOD0, name bars, sleeve numbers and captain patch decals, goalie gear v2 (mask with cage, pads with knee rolls), wrinkle normal map on High, rim light, jersey flutter.  
  Acceptance: Turntable and S7: critics score >= 4.0 on 'players read as hockey players in gear'; LOD budgets hold (3,200 / 1,600 / 550); kit and decal atlases for two teams <= 22 MB on Medium; mean AO under hem and armpits <= 0.7.
- **2 Team identities** (`src/data/league/, src/gfx/textures/logos/`): Twelve teams with home and away kits, crest painters, league emblem, sponsor marks, clash-resolution table.  
  Acceptance: Logo sheet is legible at 32 px and passes the originality checklist by an independent reviewer; all 132 pairings have a legal kit pair by the colour-distance rules; painting one team takes <= 120 ms at 4x CPU throttle.
- **3 Locomotion v2 and secondary motion** (`src/anim/locomotion/, src/anim/secondary/`): Crossovers, backward C-cuts, pivots, quick starts, tight glide turns, one-hand sprint, inertialized blending, lean springs, head-tracking polish, stick flex.  
  Acceptance: Per-gait kinematic gates pass; blind-label test at least 8 of 10; no pose pop across 500 random gait switches (joint angular acceleration bound).
- **4 Arena v2** (`src/gfx/arena/`): Benches with seated players and standing coaches, penalty boxes, scorer table, vomitories, railings, upper facade, animated video cube and ribbon, camera flashes, net ripple, glass smudges and sheen, netting on High.  
  Acceptance: Static draw calls <= 16 within the triangle budget; critics score >= 4.0 on 'arena believable' in S4 and S6; the crowd regularity metric (autocorrelation peak of the crowd region) improves against M1; the net ripple is visible in the goal strip.
- **5 Ice v2 and effects** (`src/gfx/ice/, src/gfx/fx/`): Fresh-ice sheen after intermissions, snow accumulation, trail ribbons for close cameras, snow spray (stops, shots, goalie slides), puck streak, height-in-alpha contact hardening, smear sprites for Low.  
  Acceptance: A stop produces spray within 2 frames; particles cost one draw call; wear and sheen follow their spec curves; critics score >= 4.0 on 'glossy scratched ice' in S3 and S5; Low stays at <= 4 texture samples.
- **6 Post-processing and tiers** (`src/gfx/post/, src/gfx/renderer/`): Composite pass (grade, vignette, sharpen), bloom-lite on High, MSAA target, dynamic resolution by viewport scaling, tier definitions.  
  Acceptance: Pass count and target memory per tier inside budget; < 2% clipped pixels in S1; Low-vs-High pixel diff confined to expected regions; relative SwiftShader frame cost of Medium <= 1.25x Low.
- **7 Director v2 and broadcast package** (`src/gfx/camera/, src/ui/broadcast/`): Cut grammar (faceoff, goal, penalty box, period-start crane), replay director with four cameras and speed ramp, ember-to-ice wipe, lower thirds, intermission stats, three stars.  
  Acceptance: Every cut keeps its subject in frame and lasts >= 0.8 s; the wipe renders at three viewports; critics score >= 4 on 'original look' and an IP reviewer confirms the no-resemblance checklist.
- **8 Officials** (`src/sim/officials/, src/anim/officials/`): Referee and linesman with avoidance steering, puck-drop animation at faceoffs, basic signals, striped kit.  
  Acceptance: Batch: officials never change the outcome of a goal-bound puck (documented ghost rule), mean distance to the puck carrier >= 3 m; the faceoff strip shows the drop.
- **9 Realism critic loop and integration (Wave B)** (`reports/m3/, src/game/app/`): Three independent realism critics list the five most fake-looking things per shot; owners fix; at most two rounds; integrate and build the preview.  
  Acceptance: Rubric average >= 4.3 with no criterion below 3.5 on S1-S8 at 844x390; budgets hold; fragment <= 3.5 MB.

Acceptance criteria:

- Rubric average >= 4.3 and no criterion below 3.5 on S1-S8 from critics who did not build the features.
- All character, animation, ice, arena and post gates pass per tier.
- Twelve team identities pass legibility, originality and kit-clash checks.
- Budgets per tier hold; fragment <= 3.5 MB; texture generation within the start-up budget.
- Preview shows names and numbers, benches, replays with direction, snow spray and the fresh-ice cycle.

### M4 Regeln und Tiefe

Goal: Full rule set appropriate for an arcade-realistic hockey game, line changes, special-teams AI, season with twelve teams, saving, shootout and training modes. Wave A = packages 1-9, Wave B = package 10.

Depends on: M2

Work packages:

- **1 Rules v2** (`src/sim/rules/`): Offside with tag-up, automatic icing, minor penalties with detection heuristics, 5v4 / 5v3 / 4v4, penalty clocks, simplified delayed penalty, empty net.  
  Acceptance: Scenario suite (at least 60 cases) passes; batch frequencies: icing and offside 2-8 per game each, penalties 2-7 per game; no rule deadlock in 300 games.
- **2 Line changes and fatigue** (`src/sim/roster/`): Four forward lines and three defence pairs, stamina model, automatic changes at whistles and on the fly.  
  Acceptance: Batch: ice-time share per line within configured bands; no too-many-players state ever occurs; stamina never leaves [0,1].
- **3 Team AI v2** (`src/sim/ai/team/, src/data/tactics/`): Power-play formations (umbrella, 1-3-1), penalty-kill box and diamond, goalie pull, dump and change, icing avoidance.  
  Acceptance: Power-play conversion 15-28%; shorthanded goals rare (< 8% of penalties); empty-net behaviour appears only when trailing late.
- **4 Season mode** (`src/game/modes/season/`): Twelve teams, 22 match days, 3-point table, playoffs, simulated other games from ratings, player statistics.  
  Acceptance: 1,000 simulated seasons finish with consistent tables (points add up, tie-breakers deterministic); stronger teams reach playoffs more often in the expected range.
- **5 Persistence and settings** (`src/game/persistence/, src/ui/settings/`): Versioned save with migration, storage wrapper with fallback, export/import code, settings screens.  
  Acceptance: Round-trip and migration tests pass; with localStorage throwing the game still runs and export/import restores a season; save size < 100 KB.
- **6 Screens and HUD v2** (`src/ui/screens/, src/ui/hud/`): Standings, schedule, team select for twelve teams, statistics, power-play timer chip, penalty banner, offside and icing notices.  
  Acceptance: Playwright walks all screens at three viewports with no overflow; all strings come from the German table; HUD states S10 pass the layout metrics.
- **7 Animation v3** (`src/anim/actions/`): Trip fall, hook tug, shot block, bench hop, shootout dekes, goalie desperation saves.  
  Acceptance: Kinematic gates pass; blind-label accuracy >= 80%.
- **8 Shootout and training modes** (`src/game/modes/shootout/, src/game/modes/training/`): Stand-alone Penaltyschiessen and a training mode (free skate, shooting on goalie).  
  Acceptance: The bot completes a shootout and a training session without errors; shootout conversion of AI shooters 25-40%.
- **9 Balancing v2** (`tools/verify/sim-batch/, src/data/tuning/`): Re-run and retune all KPI bands with the full rule set and line changes.  
  Acceptance: All KPI bands from the verification table hold for every difficulty preset over 300 games each.
- **10 Integration, bot, critics (Wave B)** (`src/game/app/, tools/bots/, reports/m4/`): Integrate, bot plays a season match day end to end, critics review new screens and HUD states.  
  Acceptance: Bot completes a season match day and saves, reloads and continues; fragment <= 4 MB; budgets hold.

Acceptance criteria:

- Rule scenario suite and 300-game batches pass for every preset.
- A season can be started, saved, restored (also through the export code) and finished by bot.
- Special-teams KPIs are inside their bands.
- All new screens pass layout checks at three viewports in German.
- Fragment <= 4 MB; budgets hold.

### M5 Mobil-Haertung und Pakete

Goal: Make it robust on real phones as far as that can be done without one: governor, memory, other engines, accessibility; produce PWA, Android APK and an iOS compile check from the same code.

Depends on: M3, M4

Work packages:

- **1 Quality governor and tier tuning** (`src/gfx/renderer/quality/`): Boot benchmark, runtime governor, thermal drift handling, 30 fps option, fps/tier readout.  
  Acceptance: Under simulated frame-time traces the governor converges within 5 s without oscillation; tier switches never reallocate the canvas; all tiers stay inside budgets on S1-S8.
- **2 Performance and memory audit** (`tools/perf/, reports/m5/perf/`): Measure JS frame cost under 4x throttle, heap growth, texture and target memory, boot time; file findings to owners for the fix wave.  
  Acceptance: Report with numbers per tier; after the fix wave: heap growth < 1 MB over 3,000 frames, sim + animation + scene update <= 1 ms here, boot texture generation <= 400 ms at 4x throttle.
- **3 PWA build** (`pwa/, vite.config.pwa.ts`): Second Vite config with manifest, procedurally generated icons, cache-first service worker, offline start.  
  Acceptance: Served locally, the app installs in headless Chromium checks (manifest valid, service worker controls the page) and starts offline.
- **4 Capacitor Android** (`android/, capacitor.config.ts, .github/workflows/android.yml`): Android project, landscape lock, immersive mode, haptics, Preferences storage adapter, workflow that builds a debug APK.  
  Acceptance: The GitHub Actions run produces an APK artifact; the APK contains the web build and manifest entries for landscape and immersive mode (inspected with aapt in CI).
- **5 iOS compile check** (`ios/, .github/workflows/ios.yml`): iOS project and a macOS workflow that builds for the simulator without signing.  
  Acceptance: xcodebuild for the simulator succeeds in CI with code signing disabled.
- **6 Cross-engine smoke** (`.github/workflows/cross-engine.yml, tools/verify/cross-engine/`): CI job running the fragment in Playwright WebKit and Firefox: first frame, screenshot, determinism hash, console errors.  
  Acceptance: WebKit and Firefox render S1 without errors; screenshots are read back and pass the ice and HUD metrics; the determinism hash equals the Chromium hash.
- **7 Accessibility and options** (`src/ui/settings/, src/ui/controls/`): Left-handed mirror, button size, assist strength, puck highlight, colour-blind-safe kit clash option, reduced motion for wipes.  
  Acceptance: Each option changes the measured layout or metric as specified (Playwright); puck highlight raises the puck footprint to >= 12 CSS px.
- **8 Store material** (`store/`): App icon, feature graphic and screenshots generated from the game itself, German store texts.  
  Acceptance: Images exist in the required sizes, contain no blocklisted terms and pass a critic review.
- **9 Final QA matrix** (`reports/m5/qa/`): Run the complete verification table at five viewports and three tiers; independent critics give the final rubric scores.  
  Acceptance: All gates green; rubric average >= 4.3; open issues listed with severity and none blocking.

Acceptance criteria:

- All verification-table gates pass at 5 viewports and 3 tiers.
- Android debug APK and unsigned iOS simulator build succeed in CI; PWA installs and starts offline.
- WebKit and Firefox smoke tests pass with identical determinism hash.
- Governor behaves stably under simulated load; memory and start-up budgets hold.
- Final fragment <= 6 MB (target <= 4 MB).

### M6 Optional: Store-Veroeffentlichung

Goal: Signed builds and store listings. Only this milestone needs the account owner; everything before it is delivered without the user doing anything.

Depends on: M5

Work packages:

- **1 Signed Android release** (`android/, .github/workflows/android-release.yml`): Release AAB signed in CI from a keystore held as repository secret, Play listing texts and graphics from store/.  
  Acceptance: CI produces a signed AAB that passes bundletool validation; needs the user's Play Console account and the secret.
- **2 iOS signing and TestFlight** (`ios/, .github/workflows/ios-release.yml`): Signed archive on the macOS runner and upload to TestFlight.  
  Acceptance: CI archive uploads successfully; needs the user's Apple Developer account.
- **3 Public PWA hosting** (`pwa/`): Deploy the PWA build to the user's hosting or GitHub Pages.  
  Acceptance: Deployed URL serves the app and passes the smoke test; needs the user's go-ahead.

Acceptance criteria:

- Each item is done only if the user provides the respective account or go-ahead; none blocks the game itself.

## Risks

- **Procedural animation looks robotic, especially in closer shots; motion (unlike still poses) was not probed.** -> M0 spike with go/no-go before fan-out; IK constraints (skates, stick, lean) that are exact by construction; kinematic gates; blind-label tests and adversarial critics; replays restricted to tele shots with LOD0 and fake depth of field; fallback: fewer actions, polished, and rigid single-bone parts if the skinned loft misbehaves.
- **Real phone frame rate, heat and memory are unknown; only proxies can be measured here.** -> Hard budgets per tier in CI, a Low tier without extra passes (<= 45 draw calls), boot benchmark plus runtime governor with dynamic resolution, RGBA8-only targets, WebKit and Android builds in CI; GPU cost figures are labelled as estimates.
- **Game feel cannot be playtested by humans during the build.** -> Sim-feel spike with measured bands, scripted average-human bot (250 ms reaction, noisy aim), strong assists by default, all constants in src/data/tuning; the user's short reactions to each preview drive retuning.
- **Agents judging screenshots are too lenient or inconsistent.** -> Numeric image metrics gate first; critics are separate agents with a fixed rubric; a third critic must list the five most fake-looking things; pixel diffs against the previous milestone. The probe showed that plain inspection does catch real defects (mirrored text, grey ice, tiled crowd).
- **Readability on a 6-inch screen: tiny puck, white kits on white ice, players too small, controls covering play.** -> Enlarged puck visual with shadow and streak and a footprint metric, kit colour-distance rules, default zoom with players >= 10% of screen height, vmin-sized translucent controls and thumb-safe camera framing, all checked at 667x375.
- **Crowd and arena read as a repeating pattern (seen in the probe).** -> Aisles, vomitories, railings, per-instance jitter, sprite variety, distance haze, larger sprites in the front rows, autocorrelation metric and critic review.
- **iOS Safari / WKWebView differences (canvas features, shader precision, memory limits, context loss).** -> Conservative feature set (no ctx.filter, no float targets, textures <= 2048, highp only where needed), context-loss handler, WebKit smoke test in CI from M0 onward; remains unverified until that CI job exists.
- **Preview host constraints: one fragment inside a foreign wrapper, no orientation lock, storage may throw, audio only after a tap.** -> Artifact lint, wrapper-page and sandboxed-iframe load tests, CSS rooted in one prefixed container, rotated layout in portrait, tap-to-start screen, storage wrapper with fallback and export code.
- **Parallel agents collide on the shared filesystem or drift apart on interfaces.** -> Contracts and fixtures first and frozen per milestone, disjoint directory ownership checked by script, no git/npm/shared dist for sub-agents, own harness and outDir per package, one integrator per milestone, change requests as files.
- **Scope: an NHL-like feature list is far larger than one build can polish.** -> Rules and modes staged over M1/M2/M4 with a playable preview after each; explicit out-of-scope list; realism pass has its own milestone so look is not starved by features.
- **Similarity to real leagues, clubs, logos or an existing game's presentation.** -> Name and motif clearance search in M0, blocklist lint in CI, abstract geometric crests, own palette and graphics package, original organ motifs, independent IP reviewer in M3.
- **Determinism breaks across JS engines.** -> Own math functions, lint against built-in trig in src/sim, hash comparison between Node, Chromium and WebKit in CI.
- **Synthesized audio, self-made font and code-drawn logos may feel amateurish.** -> Spec gates and spectrogram checks, layering and reverb, conservative mix; glyph and logo sheets reviewed by critics with two iterations budgeted; fallback to plain monogram crests. Optional CC0 recordings or textures only with a verified license entry.
- **Runtime texture generation makes start-up slow on weak phones.** -> Budget gate under 4x CPU throttle, generation spread over frames behind a loading bar, half-size textures on Low, only the two teams of the current match are painted.
- **Software rendering is slow (about 2 fps at full resolution here), which slows verification.** -> Sim stepped directly without real time, low-resolution motion and bot runs, full resolution only for stills, shots rendered in parallel processes.

## Verified by probe

- **three 0.187.0 + vite 8.4.0 + vite-plugin-singlefile 2.3.4 install and produce one self-contained HTML file.** -> npm install took 6 s; vite build 0.8 s -> /tmp/claude-0/-home-user/9eb79923-6f9a-52fc-8005-2daece4e2d17/scratchpad/plan-B/probe/dist/index.html, 587,974 bytes (150 KB gzip), one inline module script, no external src; loaded from file:// in headless Chromium with zero page errors. three ships a separate WebGL module (644 KB unminified) and WebGPU builds (1.3 MB + 2.3 MB nodes). Conversion to the host fragment format was not tested.
- **A fully procedural scene can already look like the concept the user liked (3D arena, crowd, reflective scratched ice, boards and glass, TV side camera, scoreboard top centre, stick bottom-left, three buttons bottom-right).** -> Built and inspected: /tmp/claude-0/-home-user/9eb79923-6f9a-52fc-8005-2daece4e2d17/scratchpad/plan-B/probe/out/broadcast.png (844x390@2x). It reads as 3D broadcast hockey. 37 draw calls, about 195k triangles including the reflection pass (113k without), WebGL 2.0. Defects found by looking, now rules in the plan: ice turned grey with a mix() blend (fixed with the formula in the realism section), under-ice text was mirrored by the texture v convention, the near boards showed their mirrored backs, players were only about 7.5% of screen height at FOV 25.5 deg, the crowd looked tiled.
- **A low-resolution planar ice reflection with a layer mask works in three r187.** -> three's Reflector exposes no camera or layers (checked in source), so an own mirror camera + texture matrix was written (about 12 lines). 512x256 target with mipmaps; boards, ads, LED ribbon and players reflect with a 5-tap vertical smear; scratches break up the reflection (see .../plan-B/probe/out/ice.png and close.png). The pass added 14 draw calls and about 82k triangles with un-LODed players and +8% to +20% frame time under SwiftShader.
- **Gear-built procedural players posed purely by IK (feet on ice, two hands on the stick, blade on ice) read as hockey players.** -> At the broadcast camera: yes (posture, sticks on ice, kit colours, back numbers). At 3 m (.../plan-B/probe/out/close.png): clearly mannequin-like, flat lighting, crude helmet and skates. White jerseys on white ice are carried only by coloured pants and shadows. The probe players were static merged meshes of about 4,400 triangles; a skinned mesh and motion were NOT probed.
- **Headless rendering is fast enough for verification.** -> About 450 ms per frame at 1688x780 with the reflection pass, 375-415 ms without (SwiftShader). Usable for stills; motion and bot runs must use low resolution and step the sim directly. Phone frame rate cannot be inferred.
- **Two-thumb input can be scripted.** -> CDP Input.dispatchTouchEvent with two touch points held the virtual stick and the SCHUSS button at the same time; the page logged pointerType touch for both, max simultaneous pointers = 2, move and up events arrived for the right elements.
- **Synthesized audio can be rendered and checked without ears.** -> OfflineAudioContext in headless Chromium rendered a 1.6 s buffer (modal post ping + band-passed hockey-stop scrape); exported to WAV; ffmpeg spectrogram inspected (.../plan-B/probe/out/spectro.png): five partials with different decay times plus the impact burst, and a broadband noise swell for the scrape.
- **The concept HUD layout works on small phones.** -> At 667x375 (.../plan-B/probe/out/small.png) the score bug wrapped onto two lines and the fixed-pixel controls covered players. Led to vmin sizing, no-wrap scaling and thumb-safe camera framing as acceptance criteria.
- **CC0 sources are license-clean if we ever want downloaded detail maps.** -> ambientCG license page: all assets under CC0 1.0. Poly Haven license page: all assets CC0. ambientCG 1K-JPG zips are 8-10 MB each, so only downscaled crops would be usable. The plan needs no downloads.
- **Playwright and Chromium are usable without installation.** -> Playwright 1.63.0 resolves from /opt/node-tools via NODE_PATH; chromium.launch() with no options works; five screenshots plus measurements ran in 18 s.
- **Not verified (stated plainly).** -> Skinned-loft generator and procedural animation in motion; real phone frame rates and GPU cost estimates; WebKit / iOS behaviour including Canvas2D feature support; GitHub Actions on the still-empty repo; Android and iOS builds; fragment wrapping by the preview host; texture generation time on phones; bit-identical sim results on JavaScriptCore; WebGPURenderer was not tried at all.

## Needs from user

- Optional and only at the very end (M6): an Apple Developer account for signing, TestFlight and App Store submission. An unsigned iOS build is compiled in CI without it.
- Optional and only at the very end (M6): a Google Play Console account (and a signing keystore stored as repository secret) for a Play Store listing. A debug APK for sideloading is built without it.
- Optional: a go-ahead to publish the PWA build on the user's own web hosting or to enable GitHub Pages in the repository settings. Previews work without it through the private Artifact link.

## Out of scope

- Real leagues, teams, players, logos or arenas; any imitation of an existing hockey game's UI or broadcast package
- Motion capture, photoreal faces, cloth or hair simulation, console-level close-up replays
- Online multiplayer and netcode (the deterministic sim keeps the door open, but nothing is built)
- Spoken commentary or stadium announcer, licensed or recorded music, recorded crowd audio
- Fighting, injuries, video review, coach's challenge, manual goalie control
- Franchise or manager mode (trades, draft, contracts), create-a-team or create-a-player editors
- In-app purchases, ads, accounts, cloud saves, analytics
- WebGPU renderer, native engine ports, tablet- or desktop-specific layouts, gamepad support
- Store submission itself without the user's accounts
- Use of the AI image generator or any paid asset pack
