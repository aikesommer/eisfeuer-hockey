# Entwurf A (Plan A: Spielgefuehl zuerst)

> Unabhaengiger Planungsentwurf (englisch), Arbeitsmaterial. Massgeblich ist docs/BAUPLAN.md.

## Summary

Build Eisfeuer Hockey as a TypeScript web game with a strictly separated, deterministic, bespoke hockey simulation (fixed 60 Hz tick, own math, seeded RNG, input-frame replays) and a three.js WebGL2 presentation layer that only reads simulation snapshots; the same code ships as the single-file HTML artifact (probe: 0.58 MB including three.js), later as PWA and Capacitor Android/iOS. Playability comes first: skating with edge grip and momentum, puck with continuous collision, a possession/pass/shot model, geometric time-based goalie saves, formation- and utility-based team AI and a rules state machine are built and tuned headless, independent of graphics. Four instruments replace human playtesters: physical drills with target bands, mass AI-vs-AI runs scored against hockey-likeness bands (a toy version ran 1000 matches in 32 s here), input-level human-proxy and exploit bots that only use the stick and three buttons, and an automatic parameter search. Perceived realism is concentrated where a broadcast camera sees it: glossy ice with blurred planar reflections and accumulating skate marks, a procedural arena with crowd, procedurally generated skinned players in full gear with kits and numbers, IK-driven procedural animation that is synchronous with the sim by construction, slow-motion replays and synthesized arena sound; everything is self-made, so no licences, purchases or downloads are needed. Honest limits: no motion capture, no faces worth a close-up, no spoken commentary, and real phone frame rates can only be approximated through budgets, quality tiers and dynamic resolution. Work is split contract-first into packages with disjoint directory ownership, six milestones of one to three workflows each, with a playable and already broadcast-looking preview on the same artifact link after every milestone from M1 on. The user has to do nothing; store accounts are an optional last step.

## Stack

| Area | Choice | Reason |
|---|---|---|
| Language and build | TypeScript strict (ES2022 modules), Vite 8.4.0 + vite-plugin-singlefile 2.3.4, tsc 7.0.2 for type-check only, vitest 5.1.2; zero runtime dependencies except three | Verified in the probe: build 0.2 s, type-check 0.44 s, single HTML 579 KB (146 KB gzip) including three.js. One toolchain feeds artifact, PWA and Capacitor. |
| Renderer | three.js 0.187.0 WebGLRenderer (WebGL2) with custom shaders (ShaderMaterial / onBeforeCompile); no WebGPURenderer | WebGL2 runs in iOS Safari/WKWebView, Android WebView and inside the artifact iframe, and is verifiable headless with SwiftShader (proven). The WebGPU build is larger (three.webgpu.js 1.35 MB vs three.module.js 0.66 MB), uncertain in WebViews/iframes and not verifiable here. Render code sits behind src/render so a later port stays possible. |
| Simulation / physics | Bespoke deterministic 2.5D hockey simulation (skaters = oriented discs with height bands, puck = 3D sphere with micro-step CCD, analytic rink and goal collision); no general physics engine | Skating edges, possession, stick reach and saves are hockey-specific and must be tuned directly. Tiny state gives snapshots, replays and rollback. Toy version measured 3.6 microseconds per tick. Rapier would add a WASM blob (npm package 15 MB unpacked), async init and its own determinism caveats without any hockey behaviour. |
| Determinism | Fixed 60 Hz tick, own math (dsin/dcos/datan2/dexp from + - * / sqrt floor), sfc32 RNG streams, banned APIs in src/sim by lint, FNV-1a state hash, input-frame replays plus periodic snapshots | Probe: native Math.sin/cos/atan2 results differ between Node (V8 12.4) and Chromium 158, while the custom-math match hash was identical in both. Needed for golden replays, headless balancing, instant replays and later netcode. |
| Characters | Build-time procedural generator producing one skinned mesh per player (22 bones, LODs about 2600/1100/400 triangles, skater and goalie variants), kit and ident atlases drawn on canvas at load | Hockey players are fully covered by gear, so no body scans or faces are needed; no licence risk; probe shows gear-based figures read as hockey players at broadcast distance and that GPU skinning works headless. A CC0 humanoid would be hidden under gear anyway. |
| Animation | ProcAnim: pose library authored in code + analytic two-bone IK (legs to skate tracks, arms to stick) + per-joint spring blending, driven only by sim state | No mocap or Mixamo available. Sim-synchronous by construction (puck on the blade, release on the exact tick). Verifiable with contact sheets and numeric drift checks. |
| Ice, arena, crowd, light | Procedural geometry and canvas/shader textures; ice shader with half-resolution blurred planar reflection, Fresnel, persistent skate-wear render target; instanced crowd cards; IBL from a procedurally rendered arena cubemap; contact shadows | Highest perceived realism per millisecond on phones; nothing to download or license; every expensive feature can be switched per quality tier. |
| Audio | WebAudio synthesis, sounds pre-rendered to buffers with OfflineAudioContext, dynamic crowd bed driven by a sim tension signal, generated-impulse reverb | No samples available (freesound needs a key); synthesized audio is licence-free and, as probed, measurable numerically in headless Chromium. |
| UI and fonts | DOM/CSS overlay in vanilla TypeScript for HUD, touch controls and menus; world-anchored markers in 3D; self-made block glyph set for jersey numbers and scoreboard, system font stack otherwise; German strings in src/ui/i18n/de.ts | Crisp text at any pixel ratio, umlauts, CSS safe areas, testable with Playwright selectors, no font licences, no framework weight. |
| Input | Pointer Events with per-finger capture; floating virtual stick + three buttons with thumb-roll; keyboard and gamepad for desktop and tests; quantized InputFrame (int8 stick, button bits) | Two-thumb play without conflicts between sprint and actions; compact deterministic replays; multi-touch can be scripted through CDP (verified). |
| AI | Layered deterministic AI inside the sim: perception cache, team state machine, formation slot tables, utility-based individual decisions; goalie as geometric coverage + reaction-time model; difficulty via delays and noise only | Cheap (staggered 4-10 Hz), data-driven and tunable from JSON, identical for team-mates, opponents and headless balancing; no rubber-banding. |
| Persistence | localStorage behind SafeStore (try/catch, in-memory fallback, versioned JSON, export/import code) | Storage may throw (verified in a sandboxed iframe); republishing to the same artifact URL keeps saves. |
| Verification tooling | vitest (unit, property, drills, golden replays), Node worker-pool balancing harness, Playwright + Chromium/SwiftShader (screenshots, CDP multi-touch, OfflineAudioContext), ImageMagick/ffmpeg contact sheets, own pixel metrics | Everything was probed in this container; allows verification by numbers and by the agent's own vision without humans. |
| Packaging and CI | (1) single-file HTML fragment for the artifact, (2) PWA build, (3) Capacitor 8 Android APK/AAB and unsigned iOS compile in GitHub Actions; CI for tests, builds and a WebKit/Firefox determinism matrix | One codebase for all targets; Java 21 is present locally; store signing needs the owner's accounts only at the very end. |
| Assets and licences | 100 % self-made or procedural; licences.json manifest and CI scan; CC0 downloads only as an optional fallback after a per-file licence check | Meets the licence requirement by construction and removes any dependency on the user or on asset sites. |

## Architecture

## Principles
- Simulation and presentation are strictly separated. `src/sim` is a pure deterministic library (no DOM, no three.js, no wall clock) that runs identically in Node (tests, balancing) and in the browser. Render, audio and UI only read `Snapshot`s and `SimEvent`s.
- Contract first: everything shared lives in `src/shared` and is written before parallel work starts.
- One owner per directory; nobody edits outside their directory; only the integrator edits `src/game`, root configs and package.json.

## Layering (enforced by lint: import boundaries + banned APIs)
`shared <- sim <- { input, render, audio, ui } <- game (composition root)`
Banned inside `src/sim`: Math.random, Date, performance, Math.sin/cos/tan/atan2/exp/pow/hypot (use `sim/math`), allocations in files tagged `@tick`.

## Directory map (each line = one owner during a workflow)
```
src/shared/              constants, types, Tuning schema, Snapshot, SimEvent, Skeleton, module APIs
src/sim/math/            dsin/dcos/datan2/dexp, typed-array vector helpers, sfc32 RNG streams, FNV-1a
src/sim/rink/            geometry, swept collision queries, zones, faceoff dots
src/sim/skater/          locomotion, stamina
src/sim/puck/            integration, bounces, net, rim mode
src/sim/stick/           blade model, possession, pass, shot, receive, deke
src/sim/contact/         checks, pokes, stumble/fall, player-player
src/sim/goalie/          positioning, saves, rebounds
src/sim/rules/           match FSM, faceoffs, offside, icing, penalties, OT, shootout
src/sim/lines/           line manager, fatigue rotation
src/sim/ai/              perception, team states, formations, individual utilities
src/sim/assist/          human input interpretation: receiver choice, aim, auto-switch, auto-backskate
src/sim/bots/            input-level human-proxy and exploit bots
src/sim/match/           Sim: stage pipeline, snapshot/restore, replay, events
src/render/core/         renderer, tiers, dynamic resolution, texture registry, context loss
src/render/scene/        composition, lighting, env map, render order
src/render/camera/       broadcast rig, safe zones, replay cameras
src/render/ice/          ice shader, reflection pass, wear map
src/render/arena/        boards, glass, nets, stands, benches, scoreboard
src/render/crowd/        instanced crowd
src/render/characters/   runtime player meshes, kits, materials (generator in tools/bake/characters/)
src/render/anim/         pose library, ProcAnim solver, IK
src/render/fx/           puck visual, contact shadows, snow, indicators, net bulge
src/render/post/         post chain
src/render/presentation/ replays, intro, lower thirds
src/audio/               synthesis recipes, mixer, director
src/input/               pointer/keyboard/gamepad -> InputFrame
src/ui/{boot,hud,menus,overlays,settings,tutorial,i18n}/
src/game/                boot, state machine, main loop, glue, store/
src/modes/               season, playoffs, quicksim, training
src/data/                league, teams, kits, rosters, names
src/platform/            Capacitor bridges
tools/{artifact,shot,balance,perf,bake,pwa}/  tests/scenarios/  tests/golden/  e2e/  tuning/  reports/  android/  ios/  .github/workflows/
```

## Core contracts (src/shared, sketch)
```ts
export const TICK_HZ = 60, DT = 1 / 60;
export interface InputFrame { mx: number; my: number; buttons: number }   // int8 stick in rink axes; held bits SPRINT=1, SHOOT=2, PASS=4
export interface MatchConfig { seed: number; home: TeamSpec; away: TeamSpec; periodSec: number; rules: RuleFlags; difficulty: 0|1|2|3; human: -1|0|1; tuning: Tuning }
export interface Sim { readonly tick: number; step(inputs: readonly (InputFrame|null)[]): void;
  snapshot(out: Snapshot): void; restore(s: Snapshot): void; drainEvents(out: SimEvent[]): number; hash(): number }
export interface Snapshot { tick; clock; period; phase; score; shots; manpower;
  puck: { x,y,z,vx,vy,vz, owner, flags };
  x,y,vx,vy,facing,lean,stride,bladeX,bladeY,bladeZ,stamina: Float32Array;
  action: Uint8Array; actionT: Uint16Array; flags: Uint16Array; roster: Uint8Array; goalie: GoalieView[] }
export interface SimEvent { tick: number; type: EvType; x: number; y: number; a: number; b: number; v: number }
// EvType: shot, pass, receive, goal, save, post, board, glass, hit, fall, stop, whistle, faceoff, periodEnd, penalty, offside, icing ...
```
- World state inside the sim: struct-of-arrays in preallocated typed arrays; RNG state is part of it; snapshot = array copy.
- `Tuning`: about 150 named parameters, about 30 marked tunable with ranges; JSON files `tuning/base.json`, `tuning/difficulty/*.json`; metric bands in `tuning/targets.json`. Game and harness load the same files.
- `Skeleton` (bone names, rest pose, proportions) is shared so characters and animation can be built in parallel.
- Render module factories with fixed signatures: `createIce`, `createArena`, `createCrowd`, `createCharacters`, `createFx`; `SceneApi { build(tier, teams); update(prev, curr, alpha, dt); onEvent(e); setTier(t) }`; `AudioDirector { unlock(); onEvent(e); update(snapshot, dt) }`; `InputSource.sample(cameraYaw): InputFrame`.

## Tick pipeline (fixed order, one module function per stage)
1 rules.pre (clock, whistles, faceoff setup) -> 2 ai.think (staggered: team 4 Hz, off-puck 6 Hz, carrier 10 Hz) -> 3 assist.apply (InputFrame to PlayerCommand, receiver/aim choice, auto-switch) -> 4 skater.step -> 5 stick.step (blade targets, possession, releases) -> 6 puck.step (micro-steps, collisions) -> 7 contact.step -> 8 goalie.step -> 9 rules.post (goal, offside, icing, penalties, stats) -> 10 events, tick++.

## Frame loop (main thread, requestAnimationFrame)
```
acc += min(now - last, 100 ms)
while (acc >= DT && steps < 4) { sim.step([controls.sample(camYaw), null]); prev <- curr; sim.snapshot(curr); dispatch events; acc -= DT }
alpha = acc / DT
scene.update(prev, curr, alpha); camera.update(); renderer.render(); hud.update(curr)
```
The sim stays on the main thread (budget 1 ms per tick on a phone), so no workers are needed in the artifact. Game speed never depends on frame rate.

## Data flow
- Snapshot pair + alpha -> interpolated transforms, ProcAnim from snapshot fields (stride phase, action id/time, blade target, lean), camera. Events -> audio director, fx, HUD, camera director.
- Instant replays: ring of 600 snapshots (10 s) re-rendered from other cameras in slow motion. Full replays and bug repros: seed + config + input log (about 3 bytes per tick) + snapshot every 300 ticks.
- Automation surface `window.__eisfeuer`: read snapshot, inject InputFrames, set seed/camera preset/tier, read perf counters; used by e2e and screenshot suites. A top-down SVG renderer draws any snapshot or replay for AI inspection.

## Parallel-agent protocol
Each workflow: (1) serial contract window (one agent extends `src/shared` and module READMEs, additive only), (2) up to 8 parallel packages on disjoint directories, each ending with its own `npm run verify:<pkg>`, (3) integrator, (4) independent verifier agents write findings grouped by owner directory, (5) fix agents per directory, re-verify, publish. The orchestrator commits per package. Gate between workflows: type-check, lint, unit, drills, golden replays, artifact check.

## Realism

## Target and honest limits
Target: the picture of a TV main-camera hockey broadcast on a phone: glossy scratched ice, real proportions, full gear, team kits, crowd, arena light, slow-motion replays. Not reachable by an agent alone and not promised: mocap-quality contact animation, recognisable faces, cloth simulation, spoken commentary, console-level close-ups. Consequence: the detail budget goes to what the gameplay camera shows at 60-85 px player height; close-up cameras keep at least 6 m distance and prefer rear/side angles; helmets with visors or cages hide faces. Probe evidence: at broadcast distance simple gear figures already read as hockey; at 6 m the simple version looked toy-like, so M1 must already ship the lofted skinned mesh with detail maps, and every publish passes a look gate.

## Camera
Elevated side broadcast camera: 12-14 m high, 24-26 m from the rink centre line, vertical FOV 24-26 degrees, translating with the puck along the rink (yaw limited to 8 degrees), tracking across, critically damped (0.35 s). About 26 m of rink length visible; players 60-85 CSS px tall on 844x390. Dynamic zoom of 12 % (tighter in zone play, wider on rushes). The view side flips each period so the human always attacks to the right (option). Safe-zone framing: puck inside the central 62 % x 70 % of the screen; attacked goal framed at about 72 % of the width so it is not under the right thumb; the bottom 15 % shows near boards and glass where the controls sit. Near boards fade with a dithered cut-out when the puck is within 3 m. Extra cameras: faceoff, goal (low behind the net), replay (ice level, 0.4x slow motion), intro flyover.

## Ice (largest realism lever)
One custom shader:
- Albedo: 2048x870 canvas texture generated at load (lines, creases, circles, dots, centre logo), paint slightly blurred and desaturated as if under the ice, cloudy blue-white noise.
- Reflection: planar mirror pass at 0.5x (high) or 0.33x (medium) resolution containing boards, ads, glass frame, goals, low-LOD players, crowd band and light rig; sampled with normal-map distortion and a 5-tap blur whose radius grows with wear; Schlick Fresnel (F0 0.02) so far ice reflects strongly and near ice shows paint. Low tier: no pass, static arena environment reflection plus light streaks.
- Wear: persistent 1024x512 single-channel render target; thin quads are stamped along every skate track each frame (wide white scars on stops), raising roughness and whiteness; pre-seeded with arcs so the ice looks used from the first frame; cleared by a resurfacing wipe between periods.
- Light: specular streaks of the light rig, sparkle from a tiling micro-normal map.
- Shadows: per player a soft contact ellipse, two darker skate blobs and four faint offset ellipses (multi-light arena look) as instanced decals; optional single 1024 shadow map on the high tier. (three r187 removed PCFSoftShadowMap, observed in the probe.)

## Arena and crowd
Procedural geometry: boards (white, yellow kick plate, coloured cap rail, fictional sponsor panels from a canvas atlas), glass with stanchions, Fresnel and scuffs (shakes on hits), goals (red frame, alpha-tested net with spring bulge), benches and penalty boxes with seated low-LOD players, stepped lower bowl, dark upper bowl, light trusses with emissive lamps, scoreboard cube with a live canvas texture, banners. Crowd: 6-9k instanced cards from a procedurally drawn atlas of 16 spectator sprites, per-instance colour and phase, vertex-shader bob and stand-up wave driven by an excitement uniform; lit darker than the ice as in real broadcasts; full density only in the 10-14 rows the gameplay camera sees.

## Lighting and post
Image-based lighting from a 256 cubemap rendered once from the procedural arena (PMREM), one directional key light, hemisphere fill, no per-pixel point lights. Tone mapping (AgX or ACES) with exposure tuned so ice lands at 0.75-0.92 display luminance without clipping. Post chain on high/medium: MSAA 4x/2x, quarter-resolution bloom on lamps and ice glints, light vignette, slightly cool grade. Low tier renders straight to the canvas.

## Players
Build-time generator (`tools/bake/characters`): lofted cross-section rings (superellipses, boxier for pads) along a 22-bone skeleton, merged into one mesh with analytic skin weights (smooth blends around joints), fixed UV atlas layout, per-vertex ambient occlusion baked by ray casting in Node, stored as quantized binary (about 80 KB per variant). Height 1.75-1.95 m, head about 1/7.5 of body height, three builds. Gear as geometry: helmet shell with visor or cage, shoulder caps under a loose jersey, elbow bulges, flared glove cuffs, padded pants, shin pads with knee caps under striped socks, skate boot with holder and steel runner, taped stick as a bone of the same mesh (1 draw call per player). Goalie variant: leg pads, blocker, trapper, chest protector, mask, wide stick. Materials: PBR with tiling knit normal map, procedural large-fold wrinkle normal map, glossy helmet and visor reflecting the environment, rim light to separate silhouettes from white ice.
Kits: per team one 1024 kit atlas drawn on canvas (base colour, shoulder yoke, sleeve/hem/sock stripes, geometric crest) in a dark and a light version, plus one ident atlas with name and number sprites for 24 players in the self-made block glyphs; each player picks its cell by UV offset. Kit clash rule: the opponent wears the light kit; automatic colour-distance check (delta E at least 40) for all pairings.

## Animation without motion capture (ProcAnim)
All motion is a function of sim state and therefore always in sync with gameplay:
1. Locomotion generator: stride phase advances with distance (stride 2.5-4 m, 1.1-1.9 Hz); gait modes forward stride, glide, crossover, backward C-cuts, hockey stop, forward/backward pivot (0.25 s), quick starts. Skates are planted in world space and may only move along their blade direction while gliding, so feet do not slide; legs by analytic two-bone IK with knee pole targets; pelvis height and sway from the support leg; torso lean from speed and acceleration; roll into turns = atan(lateral acceleration / g), at most 28 degrees.
2. Stick and arms: the blade target is the gameplay blade position from the sim; top hand near the hip, bottom hand on the shaft; both arms two-bone IK; relaxed one-hand carry far from the puck.
3. Action tracks: key-pose tables written in code, time-normalized to the sim action duration: wrist, snap, slap, backhand, one-timer, forehand/backhand/saucer pass, receive, poke, stick lift, body check, three hit reactions, two fall/get-up variants, shot block, faceoff, three celebrations; goalie: stance, shuffle, T-push, butterfly drop and recovery, glove high/low, blocker, kick save left/right, cover, post seal, play puck.
4. Blending with critically damped per-joint springs, IK constraints applied last, head look-at puck, per-player variation (8 % in frequency and amplitude), jersey hem wobble in the vertex shader.

## Audio (synthesized)
Recipes rendered once to buffers: skate carve (band-passed noise modulated by speed and edge load), stop spray, stick taps, pass and shot impacts (noise burst plus low sine thump, slap-shot crack), puck on boards (resonant thud), glass rattle, post ping (inharmonic sine partials at 2.3-4 kHz), net swish, goal horn (detuned saw stack around 120 Hz), buzzer, whistle (FM sine pair around 3 kHz), organ stings with original motifs, clap patterns. Crowd: looping pink-noise bed through moving formant filters whose intensity follows a sim tension signal (puck in the slot, odd-man rush, shots, score, time); synthesized gasp on posts and big saves, roar on home goals. Arena feel from a generated-impulse convolution reverb. Limit: no spoken commentary or announcer; a text ticker carries events.

## Presentation (original design)
Own visual language (ice blue and ember orange, hex-crystal motif, condensed block glyphs): scorebug top centre with team codes, score, period (`1. Drittel`), clock and power-play timer; goal sequence = horn, red light, crowd wave, celebration, slow-motion replay from two cameras; period summaries with stats; three stars; intro flyover. No layouts, wipes or fonts copied from commercial hockey games.

## Gameplay

## World
SI units; x along the rink, y across, z up. NHL-size rink 60.96 x 25.91 m, corner radius 8.53 m; goal lines at x = +-27.13; blue lines at x = +-7.62; goal 1.83 x 1.22 m, 1.02 m deep, posts radius 3 cm; crease radius 1.83 m; faceoff dots at (0,0), (+-6.10, +-6.71), (+-21.03, +-6.71); boards 1.07 m with glass above. 5 skaters + goalie per team; tick 60 Hz. All numbers below are `Tuning` defaults for a rating-75 player and scale about 12 % with ratings.

## Skating (what makes it feel like hockey)
Velocity is split into a forward part v_f and a lateral part v_l in the body frame.
- Thrust only along the facing: a = a0 * (1 - v_f / v_max); a0 = 7.5 m/s² (sprint 9.0); v_max 6.6 m/s cruising, 8.6 m/s sprint (31 km/h; 9.6 at rating 99), -5 % with the puck, backward 80 %. 0 to 90 % top speed in 2.2-2.6 s.
- Edge grip: lateral speed is removed with at most a_lat = 9.5 m/s²; turn rate = min(6.5 rad/s, a_lat / v), so the minimum radius is v² / a_lat (2.6 m at 5 m/s, 7.8 m at top speed). Power turn: stick more than 60° off the velocity at speed gives 1.35x turn rate while scrubbing 3.5 m/s².
- Hockey stop: stick more than 135° against the velocity above 2.5 m/s turns the body sideways and brakes with 10.5 m/s² (top speed to zero in 0.8 s / 3.5 m), with a spray event. Stick released: passive brake 3 m/s² (no endless gliding on a phone). Glide drag 0.35 + 0.012 v² m/s².
- Facing mode (chosen by assist or AI): Forward, Backward (face a target while retreating), Strafe; thrust efficiency 100/85/60 %.
- Stamina: sprint drains 100 % in 16 s, recovers in 25 s gliding or 12 s on the bench; below 25 %: -12 % v_max, -15 % a0, -10 % shot power.
- Bodies: discs of radius 0.40 m, mass 78-100 kg, soft separation, boards clamp with loss of normal velocity.

## Puck
3D position and velocity, owner id, last touch. Ice friction 1.2 m/s² plus drag 0.0018 v²; gravity; ice bounce restitution 0.3; boards and glass 0.6 normal / 0.9 tangential; posts 0.75 (ping event); bodies 0.25 with seeded scatter (blocked shot); the net volume absorbs (drag 12 1/s) and cannot be entered from outside. Rim mode: shallow (under 20°) fast contacts slide along the boards with 2.5 m/s² friction, so dump-ins wrap around the corner. Continuous collision: adaptive micro-steps so that no step exceeds 0.8 puck radii (a 44 m/s shot = 25 micro-steps per tick) with swept tests against the rounded-rectangle boundary, post and crossbar capsules, goalie primitives, skater capsules and blades. Goal = puck centre crosses the goal plane inside the frame from the front. Stuck resolver: unowned puck at rest for 2.5 s gives a whistle.

## Stick, possession, passing, shooting
- Every skater has a blade point on the ice that moves inside a reach envelope (0.9-1.45 m, forehand arc -30° to +110°, backhand to -70°) at up to 9 m/s. A free puck entering the blade capsule (radius 0.40 m, 0.55 m for slow pucks, 0.28 m above 20 m/s relative speed) is received with probability clamp(1.05 - 0.022 v_rel - 0.4 (1 - hands) + 0.25 ready, 0.15, 1); failures bobble off the blade. An owned puck follows the blade through a critically damped spring (it visibly leads and lags in turns) and is exposed to pokes and hits; there is no random loss without contact.
- Pass (PASS tap): receiver = best team-mate by direction match with the stick (cone of 35°) x lane openness (clearance of opposing blades and bodies along the path, weighted by their reach time) x distance preference (5-25 m) x onside; stick neutral = best open forward option. Lead pass to the predicted reception point (two intercept iterations), speed clamp(8 + 0.9 d, 10, 24) m/s, angular error with sigma 1-4° from passing rating, pressure and backhand. Hold longer than 0.25 s = saucer pass (lofted 2.5-3.5 m/s) when a blade is in the lane. Control switches to the receiver on release. SHOOT held while the pass is incoming = one-timer on arrival.
- Shot (SHOOT): release under 0.18 s = wrist/snap shot (release 0.15-0.25 s, 24-33 m/s); hold = slap-shot wind-up 0.35-0.8 s (33-44 m/s, less accurate, can be checked off the puck); backhand 0.75x. Aim: the assist builds an open-net map (goal mouth minus the goalie's current silhouette seen from the puck) with candidate targets (low/high x glove/blocker, five-hole); the stick direction at release selects far or near side (stick up = far post, stick down = near post, neutral = best opening), hold time raises the shot. Error sigma: wrist 1.2-2.5°, slap 2-4°, one-timer 2.5-4.5°, worse off balance, under pressure or tired. Assist levels Stark/Mittel/Aus scale the correction.
- Deke: a sharp lateral stick change (more than 60° within 0.2 s) while carrying with a defender within 2.5 m drags the puck to the other side: 0.3 s of reduced poke success, small speed loss. No extra button.

## Checking and defence
Without the puck the buttons change meaning and label: SCHUSS becomes CHECK, PASS becomes WECHSEL (switch player), SPRINT stays.
- CHECK near the carrier (within 1.8 m, closing speed above 2 m/s, within 50°): lunge and body check; the outcome follows from masses, relative speed, angle and checking vs balance ratings: bump (speed loss), knock-off (puck loose, 0.5 s stumble) or big hit (fall for 1.2-1.6 s, crowd reaction). A miss costs 0.4 s recovery. Otherwise CHECK = poke check / stick lift: success 0.35 x (stick rating / hands) x angle factor (front 1.0, side 0.7, behind 0.25) x 0.3 while the carrier dekes.
- Penalty triggers (enforced from M3): hit on a non-carrier (interference), hit from behind near the boards (boarding), failed poke from behind at speed (tripping, 4-8 %).
- Auto-backskate: a controlled defender retreating in front of the carrier faces the puck and skates backward automatically.
- Auto-switch: on change of possession and on loose pucks, control moves to the team-mate with the best time-to-intercept, with hysteresis (never within 0.4 s of a manual switch, only if at least 0.6 s better).

## Goalie (always AI)
Geometric, time-based saves instead of dice:
- Positioning on the line puck to goal centre at depth 0.3-1.4 m (deeper for close and lateral plays), post seal when the puck is below the goal line, shuffle 2.6 m/s, T-push 4.4 m/s with commit time.
- Body = collision primitives per stance: standing (torso box, pads with a 12 cm five-hole, paddle on the ice, glove sphere of 16 cm radius, blocker board) and butterfly (pads flat across 1.75 m x 0.28 m, torso lower, top corners open; drop time 0.20 s).
- On a shot: reaction delay 0.16 s (rating 85) to 0.24 s (rating 60), plus 0.04-0.12 s when screened and 0.05 s when moving laterally; then the goalie predicts the crossing point (noise 2-6 cm) and moves the matching limb at its speed limit (glove 7 m/s, blocker 6 m/s, pad 4.2 m/s). The puck is saved only if a primitive physically reaches its path. One-timers after cross-ice passes, screens, quick releases in tight and dekes therefore score for the right reasons.
- Rebound control by body part (pads 0.25-0.4 steered to the corners with skill, chest dead, glove catches = freeze and whistle), covers loose pucks under pressure, otherwise plays the puck to a defender. Breakaways: tracks lateral puck motion with 0.12-0.2 s lag, commits inside 3.5 m.

## Team AI (same code for both teams and for the human's team-mates)
- Perception cache per tick: time-to-intercept of every skater to the puck, predicted first-to-puck team, pass-lane openness matrix, danger map (shot value by position, angle and traffic), zones, manpower.
- Team state machine (4 Hz): Faceoff, Breakout, NeutralRush, ZoneCycle, Forecheck (1-2-2 or 2-1-2), Backcheck/Trap, DZCoverage, LooseBattle, PowerPlay (umbrella, 1-3-1), PenaltyKill (box, diamond), EmptyNet.
- Formation tables: each state defines five slot positions as functions of puck position and strong side; greedy role assignment with hysteresis.
- Individual utilities: the carrier (10 Hz) chooses among shoot (expected goal value from danger map and open-net map), pass to a team-mate (lane x receiver value x reception probability), carry to sampled open ice, dump, protect/cycle and deke. Off-puck attackers move to their slot, then sample 8 nearby points for the most open and dangerous one, hold the blue line (offside awareness), crash for rebounds and present for one-timers. Defenders keep a 2-3 m gap skating backward, steer the carrier outside, close with poke or body check, cover man or zone with the stick in the lane, block shots and collapse to the net front.
- Difficulty (Anfänger, Profi, Star, Legende): reaction delay 0.45/0.28/0.20/0.14 s, decision temperature, aim and pass noise, anticipation, check aggression, goalie reaction and noise. No speed or physics cheating, no rubber-banding.

## Touch controls (two thumbs, landscape)
- Left: floating virtual stick (appears where the thumb lands in the left 45 % of the screen, radius 56 px, dead zone 12 %, base follows a thumb that runs off); magnitude is analog speed.
- Right: SCHUSS (78 px), PASS (64 px), SPRINT (64 px) in a thumb arc. SPRINT is hold-to-sprint with thumb-roll: a touch that slides from SPRINT onto PASS or SCHUSS triggers that action and sprint stays latched for 0.6 s, so sprinting never blocks passing or shooting with the same thumb.
- Faceoff: PASS at the puck drop (timing window against the opposing centre; an early press locks out for 0.3 s).
- Options: assist levels (Passhilfe, Zielhilfe, Auto-Wechsel, Rückwärtslaufen), left-handed mirror, control size and opacity, always-attack-right camera, puck highlight.
- Stick direction is converted with the current camera yaw so that up on the stick is always up on the screen; the sim only sees rink-axis InputFrames.

## Rules and flow
- M1: one 3-minute period, goals, centre faceoffs.
- M2: three periods (2/3/4/5 minutes real time, displayed clock runs 20:00), ends switch, all nine faceoff dots with the timing mechanic, goalie freezes, puck out of play, stats, 3-on-3 sudden-death overtime, shootout (3 rounds, then sudden death).
- M3: delayed offside with tag-up, hybrid icing decided by a time-to-intercept race, minor penalties with penalty box, 5-on-4, 5-on-3 and 4-on-4, power play ends on a goal, pulled goalie for a trailing AI team, line changes (4 forward lines, 3 defence pairs) at whistles plus simplified on-the-fly changes, fatigue. Rule preset Einfach (no offside, icing or penalties) is the default on Anfänger.
- Dead time is short and skippable: whistle to puck drop at most 4 s, goal sequence at most 6 s plus optional replay.

## Modes and persistence
Schnelles Spiel (teams, difficulty, period length), Penaltyschießen, Training with interactive hints, Saison in the fictional Eisfeuer Liga: 12 invented teams (working names such as Nordhafen Polarwölfe, Eisenberg Stahlfalken, Glutberg Feuerdrachen, Tannwald Frostfüchse; every name is web-checked against existing clubs before use), 22 games, table with Punkte/Siege/Niederlagen/Tore, top 8 play best-of-3/5 playoffs. Other fixtures are resolved instantly by a Poisson model calibrated offline from the real sim's AI-vs-AI results per rating difference. Rosters of 22 with archetypes and 11 ratings come from a seeded generator; names are generated and filtered against a deny list of real players. Save data: versioned JSON through SafeStore with export/import code; previews are always republished to the same artifact URL so saves survive.

## Tuning without human playtesters
Four instruments, all headless and automatic:
1. Drills (deterministic scenario tests with target bands): acceleration time, top speed, stop distance, 180° reversal in 1.6-2.2 s, turn radii, heading response of at most 120 ms to 10° at 5 m/s, no heading overshoot beyond 0.4 s; puck travel, bank angles, rim-around; 100k random shots never tunnel and never gain energy; reception and poke tables; goalie save bands by situation: unscreened blue-line shot at least 97 % saved, slot wrist shot 82-90 %, cross-crease one-timer 35-55 %, breakaway 65-75 %, sharp angle at least 96 %.
2. AI-vs-AI league runs (`tools/balance`, 4 workers): 200-1000 matches per parameter set, metrics compared with the bands below, plus heatmap images (puck, shots, goals, player positions) and top-down play strips that the agent inspects with its own vision.
3. Input-level bots (`src/sim/bots`) that only use the stick and three buttons under human limits (reaction 180-350 ms, at most 8 actions per second, stick slew at most 720°/s, aim noise of 8°, see only what the camera shows): Anfänger-, Durchschnitts- and Experten-Bot as stand-ins for the user, and exploit bots (slap from the blue line, wraparound only, short side only, cross-crease spam, skate straight and shoot, check spam, pass spam, shoot on sight, faceoff spam). The same bots also drive the real touch UI through CDP touch events.
4. Parameter search (`tools/balance/optimizer`): evolution strategy over the roughly 30 tunables with common random seeds; loss = sum of squared band violations with the drills as hard constraints; search on one-period games, validation on full games with hold-out seeds.

Target bands (equal teams, Profi vs Profi, 3 x 3 minutes): goals per game 4.5-7.5; shots on goal per team 11-18; save rate 0.84-0.90; pass completion 68-84 %; possession 50 +- 5 %; mean possession 4-10 s; per team hits 4-12, poke takeaways 4-12, interceptions 3-10; faceoffs 10-22; mean time between whistles at least 22 s; offsides 1-5, icings 1-5, penalties 1.5-4.5 per game; power-play conversion 15-30 %; goal mix: slot 45-70 %, one-timers 10-30 %, rebounds 8-25 %, rush 10-30 %, point/screen 5-20 %, wraparound at most 6 %, beyond the blue line at most 2 %; no single location x shot-type bin above 15 % of goals; overtime in 12-25 % of games; side-swap symmetry 50 +- 3 % (n = 1000); +5 overall rating gives 58-70 % wins; each difficulty beats the next lower in 65-82 %; zero stuck-player, stuck-puck or NaN events.
Bot bands: Anfänger-Bot vs Anfänger AI wins at least 55 % and scores at least 2 goals per game; Durchschnitts-Bot vs Profi 40-60 %; Experten-Bot vs Legende 35-55 %; no exploit bot beats Profi in more than 40 % of games or scores more than 1.5x the Durchschnitts-Bot.
Fun proxies: a worthwhile action for the human proxy at least every 2.5 s, at least 8 scoring chances per side, at least 55 % of games decided by 2 goals or fewer, goal-type entropy at least 1.8 bits, puck under a touch control in at most 3 % of live play.

## Mobile

## Layout and touch
- Landscape, full viewport (`position: fixed; inset: 0`), safe areas through env(safe-area-inset-*), `touch-action: none`, no selection, callout or zoom, pointer capture per finger, pointercancel handling.
- Portrait is handled without OS rotation: if the viewport is taller than wide, the whole stage (canvas + DOM HUD) is rendered rotated by 90° and pointer coordinates are remapped, so the user simply turns the phone even with rotation lock on. Fullscreen is requested opportunistically on the first tap and never required.
- First screen `Tippen zum Starten` unlocks audio; auto-pause on visibilitychange and blur; WebGL context loss regenerates all resources (everything is procedural).
- Controls at least 64 CSS px, 10 px gaps, idle opacity 0.35. No HUD element may overlap another or a safe area (automated bounding-box test at 568x320, 667x375, 844x390, 932x430, 1024x768, 1280x720).

## Readability on a 6-inch screen
- Players 60-85 CSS px tall at default zoom. Measured in the probe: at 72 px player height a true-size puck is only 3.0 CSS px wide. Rule: the puck is drawn at clamp(7.5 px / projected diameter, 1.6, 2.8) times real size with dark rim, contact shadow and optional soft halo; the sim keeps the real radius for board and post physics. Fast shots get a short trail.
- Controlled-player ring, pass-target chevron, off-screen puck arrow; kit contrast delta E at least 40 between teams and dark trim on light kits against white ice; minimum text 12 px secondary, 16 px primary; German strings tested for overflow.
- Probe finding: in an end-zone view the right-thumb buttons covered the crease. Countermeasure: safe-zone camera framing plus the occlusion metric (puck under a control in at most 3 % of live play).

## Performance budgets (reference: 2022 mid-range Android, iPhone 11 or newer; tier Mittel)
| Item | Budget |
|---|---|
| Draw calls | at most 80 main pass + 35 reflection pass |
| Triangles | at most 150k main + 50k reflection |
| Skinned meshes | 12-14, 22 bones, LOD1 in the gameplay view |
| GPU texture memory (registry estimate) | at most 64 MB |
| Shader programs | at most 16, precompiled behind the splash |
| Overdraw | at most 2.5x on average |
| Internal resolution | at most 1.5x CSS px, dynamic 0.7-1.0 of that |
| Simulation | at most 1.0 ms per tick on device (0.25 ms in container Node) |
| Animation + scene update | at most 2.5 ms per frame |
| Garbage | no allocations in tick/frame paths (measured under 50 KB/s) |
| Download | artifact hard limit 3.5 MB, target 2 MB (about 0.6 MB compressed) |
| Start | interactive within 4 s; procedural texture generation within 1.2 s, progressive |

## Quality tiers
- Hoch: pixel-ratio cap 2.0, reflection 0.5x, MSAA 4x, bloom, 9k crowd cards, wear map 1024x512, optional shadow map.
- Mittel: cap 1.5, reflection 0.33x, MSAA 2x, quarter-resolution bloom, 6k crowd.
- Niedrig: 1.0-1.25, no reflection pass (static environment + streaks), no post, 2.5k crowd at 30 Hz, low LODs.
- Automatic selection: 1.5 s boot micro-benchmark plus GPU-string heuristics. Runtime controller: frame-time average above 19 ms for 3 s lowers the resolution scale, then drops features (reflection, bloom, crowd density) with hysteresis. Manual override and `Akku sparen (30 FPS)`. Game speed never changes: fixed tick, at most 4 catch-up steps.

## Packaging
1. Artifact: `npm run build:artifact` = Vite single file, converted by `tools/artifact` into the fragment form (title, style, markup, inline module script); no external requests, no workers, no fetch at runtime; same artifact URL every milestone.
2. PWA: multi-file build with manifest, icons and offline service worker (not used inside the artifact). It needs a host, so it stays a CI build output until the owner chooses hosting.
3. Capacitor 8: Android debug APK and AAB built in GitHub Actions (JDK 21; also present locally) and attached to a preview release for sideloading; iOS project compiled unsigned on a macOS runner; landscape lock, haptics and keep-awake through `src/platform`. Signing and store upload need the owner's accounts (optional, last).

## Honest limit
Real phone frame rates cannot be measured in this container. The plan relies on conservative budgets, switchable features, automatic downgrade, and an FPS/tier readout in the pause menu; a single number from the user would calibrate the proxies but nothing depends on it.

## Verification

Every package ends with a script an agent runs alone. Every milestone ends with independent verifier agents (not the authors), a findings file grouped by owner directory and a fix round.

## Simulation
- Unit and property tests (vitest) next to each module; cross-module drills in `tests/scenarios` with numeric bands from `tuning/targets.json`.
- Determinism: same seed twice gives the identical hash; golden replays (`tests/golden/*.replay` with the expected hash every 600 ticks); Node vs Chromium hash equality in the container; WebKit and Firefox are added in GitHub Actions because only Chromium is installed here.
- Lint: banned APIs and import boundaries in `src/sim`.
- Balancing harness: `npm run balance -- --matches 500 --config tuning/...` writes `reports/balance/<milestone>/metrics.json`, a markdown table with pass/fail per band, heatmap images and top-down play strips; CI runs a 50-match smoke.
- Bots: win and goal bands, exploit sweep, and the same bots through the real UI with CDP touch (input fidelity at least 99 %).
- Performance: mean and p99 tick time in Node and in Chromium with 4x CPU throttle.

## Rendering and look
- Screenshot suite (`tools/shot`): fixed-seed snapshots at fixed cameras and device presets (844x390@2, 667x375@2, 932x430@3, 1024x768@2, rotated portrait) in Chromium with SwiftShader.
- Numeric checks: non-blank, ice luminance 0.75-0.92 with under 2 % clipped pixels, puck at least 7 CSS px and contrast at least 4.5:1 against its surroundings, player height 60-85 px, kit delta E at least 40, HUD bounding boxes, text overflow, pixel diff against the previous milestone (SwiftShader is deterministic) to catch unintended changes.
- Vision review by an independent judge agent against a written rubric per milestone (10-15 yes/no items such as: ice shows blurred reflections of boards and players; players read as hockey players with helmets, gloves and sticks; board text is not mirrored; crowd reads as people; no z-fighting or missing textures), plus a 1-5 score for the realistic-leaning broadcast look and the five largest gaps to the concept the user approved. Look gate: score of at least 4, otherwise the preview is held for another presentation round.
- Animation: contact sheets (8-12 frames) per motion from side and broadcast cameras, frame strips via ffmpeg; numeric: planted-skate drift under 3 cm, blade-to-puck error under 5 cm while carrying, joint limits, limb/torso and stick/leg clearance, no NaN.

## Performance proxies
`tools/perf` asserts the budgets from renderer.info and the texture registry per test camera, shader count, bundle size, overdraw from an additive visualisation pass, JS frame cost with a 16x16 canvas (independent of fill rate), relative SwiftShader frame time against the previous milestone, and that the tier controller engages under CPU throttling while game speed stays real time.

## Controls and flows
Playwright with CDP multi-touch: stick and button simultaneously, thumb-roll, cancel, three fingers, touch leaving a button, rotated-portrait mapping, each asserting the resulting InputFrames. Full flows (start, match, goal, period end, result, rematch; save/load; settings; pause on visibilitychange). 10-minute bot soak: zero errors, heap growth under 5 MB. Harness note from the probe: under the artifact-like CSP Playwright string predicates throw, so the harness passes functions.

## Audio
Each recipe is rendered with OfflineAudioContext and measured: peak below -1 dBFS, RMS and spectral centroid inside per-sound bands, duration, no DC offset; a 20 s simulated mix must not clip; the audio-unlock path is tested by forcing a suspended context.

## Artifact and content
`tools/artifact check`: size, no html/head/body tags, loading in three host emulations (strict CSP, sandboxed iframe where storage throws, tiny viewport) with zero external requests and zero console errors as a runtime assertion (greps alone give false positives: the three.js bundle contains unused `fetch(` and `http://` tokens). Licence manifest for every non-generated file, npm licence scan, forbidden-term scan (league, club, player and brand deny list) over source, data and rendered text, team names web-checked.

## CI
GitHub Actions on every push: type-check, lint, unit, drills, golden replays, build, artifact check, e2e smoke, balance smoke. Determinism matrix (Chromium, WebKit, Firefox) from M1; Android build and iOS compile from M5.

## User feedback (optional, never required)
Short reactions after a preview map to knobs: `zu schwer/leicht` = difficulty and assist defaults, `zu langsam/schnell` = global pace parameter, `realistischer` = next items of the look-gap list.

## Milestones

### M0 Fundament: contracts, toolchain, harnesses

Goal: Everything parallel agents need exists and is proven: frozen contracts, single-file artifact pipeline, headless sim runner, screenshot and touch harness, deterministic math and rink, render and game shell. One workflow (1 serial + 6 parallel agents). No user-facing preview.

Work packages:

- **M0.1 Contracts and scaffold (serial, first)** (`/ (root configs), src/shared/, docs/, .github/workflows/ci.yml`): package.json with exact pins (three 0.187.0, vite 8.4.0, typescript 7.0.2, vitest 5.1.2, vite-plugin-singlefile 2.3.4), strict tsconfig, lint rules for import boundaries and banned APIs in src/sim, src/shared/{constants,types,tuning,snapshot,events,skeleton,api}.ts with all module function signatures, README stub per module directory, docs/CONTRACTS.md, docs/OWNERSHIP.md, CI skeleton.  
  Acceptance: npm run typecheck is clean; a conformance test compiles stub implementations of every interface; lint fails on a deliberate Math.sin in src/sim; first CI run is green (read through the GitHub API).
- **M0.2 Artifact pipeline** (`tools/artifact/`): build:artifact turns the Vite single file into the fragment form; check:artifact enforces the size budget and forbidden tags and loads the fragment in three host emulations (strict CSP wrapper, sandboxed iframe with throwing storage, 568x320 viewport) asserting zero external requests and zero console errors.  
  Acceptance: Checker passes on the M0 scene and fails on three seeded violations (external script, runtime fetch, oversize).
- **M0.3 Visual and e2e harness** (`tools/shot/, e2e/lib/`): Playwright launcher with function predicates, device presets, CDP multi-touch helper (per-finger down/move/up, thumb-roll), renderer.info collector, pixel metrics (luminance histogram, clipping, delta E, pixel diff), contact-sheet composer, top-down SVG renderer for snapshots.  
  Acceptance: Self-test on a synthetic page: two simultaneous pointers observed, metrics match known images, a contact sheet is produced and inspected by the agent.
- **M0.4 Deterministic math and rink** (`src/sim/math/, src/sim/rink/`): dsin/dcos/datan2/dexp with error at most 1e-9, typed-array vector helpers, sfc32 RNG streams, FNV-1a hash; rink geometry with NHL dimensions, swept collision against the rounded-rectangle boards, goal-frame capsules, net volume, zone and faceoff-dot queries.  
  Acceptance: Unit and property tests (100k random rays never leave the rink, reflections never gain energy); math hash identical in Node and Chromium.
- **M0.5 Render core and camera rig** (`src/render/core/, src/render/camera/`): WebGL2 renderer bootstrap, texture registry with byte accounting, tier config, dynamic-resolution controller, context-loss handling, snapshot interpolation plumbing, broadcast camera with safe-zone framing API; renders a lit placeholder rink slab.  
  Acceptance: Non-blank screenshots at four presets including rotated portrait; renderer.info and registry bytes reported; resize test passes.
- **M0.6 Sim shell and headless runner** (`src/sim/match/, tools/balance/`): Sim class with struct-of-arrays world, fixed stage pipeline with module hooks, snapshot/restore, input-replay record and playback, event ring; CLI runner, 4-worker batch runner, metric plug-in API, JSON and markdown report writer.  
  Acceptance: Stub-world replays reproduce hashes; 1000 stub matches complete on 4 workers; report files generated.
- **M0.7 Game shell and boot** (`src/game/, src/ui/boot/`): Static splash, WebGL2 feature check, German error overlay with short error codes, SafeStore, orientation manager (rotated portrait layout and pointer remap), accumulator loop with at most 4 catch-up steps, window.__eisfeuer automation surface.  
  Acceptance: e2e: boots in all host emulations; a forced exception shows the error overlay; sim speed stays real time under 4x CPU throttle.

Acceptance criteria:

- npm run verify:all is green locally and in CI (type-check, lint, unit, property, artifact check, harness self-tests).
- Fragment under 1 MB renders the placeholder rink in the CSP and sandbox host emulations with 0 external requests and 0 console errors, in landscape and rotated portrait.
- Math and stub-sim hashes are identical in Node and Chromium; golden-replay mechanism in place.
- docs/OWNERSHIP.md maps every directory to exactly one package for M1.

### M1 Erster Anpfiff: first playable preview that already looks like a broadcast

Goal: A 5-on-5 match (one 3-minute period) with skating, puck carrying, assisted passing, shooting, saving goalies, basic team AI, goals and faceoffs, in a realistic-leaning arena with reflective ice, kitted skinned players, procedural skating animation, scorebug, touch controls and synthesized sound. Three workflows: A simulation (7 agents), B presentation (8 agents, independent of A apart from M0 contracts), C integrate, verify, fix, publish.

Depends on: M0

Work packages:

- **M1-A1 Skating** (`src/sim/skater/`): Locomotion model: thrust along the facing, edge grip, power turn, hockey stop, passive brake, facing modes, body radius and mass, stamina stub.  
  Acceptance: Skating drills inside bands: 0-90 % top speed in 2.2-2.6 s, top speed 8.6 m/s, stop from top speed within 0.9 s, turn radius 2.4-2.8 m at 5 m/s, heading response within 120 ms, no overshoot.
- **M1-A2 Puck** (`src/sim/puck/`): Integration with friction, drag and gravity, micro-step continuous collision against boards, glass, posts, net and bodies, rim mode, goal detection, stuck resolver.  
  Acceptance: Property tests: no tunnelling at 50 m/s from 100k directions and no energy gain; bank-angle and travel-distance drills; goal-detection cases.
- **M1-A3 Stick v1** (`src/sim/stick/`): Blade reach envelope, possession spring, reception probability, lead pass, wrist and slap shot release with aim point and error.  
  Acceptance: Reception success is monotone in speed and rating; a pass arrives within 1 m of the predicted reception point in 90 % of open-ice cases; shot speeds in band.
- **M1-A4 Goalie v1** (`src/sim/goalie/`): Angle and depth positioning, standing and butterfly primitives, reaction delay, limb-reach saves, simple rebounds and freeze.  
  Acceptance: Situation drills v1: blue-line shot at least 95 % saved, slot shot 75-92 %, cross-crease one-timer at most 65 % saved; the goalie never leaves the crease box.
- **M1-A5 AI v1** (`src/sim/ai/`): Perception cache (time-to-intercept, lane openness), attack/defend/loose states, five formation slots following the puck, carrier logic (carry, pass under pressure, shoot in range), chaser logic.  
  Acceptance: AI-vs-AI: both teams pass, shoot and score; position heatmap shows spread over all zones (inspected); stuck detector reports 0.
- **M1-A6 Rules-min and sim integration** (`src/sim/rules/, src/sim/match/`): Clock, period end, goal handling, centre faceoff, wiring of all sim stages, events, replay.  
  Acceptance: 500 one-period AI games: 0 exceptions or NaN, replays reproduce hashes, mean tick at most 0.25 ms in Node.
- **M1-A7 Assist v1, bots v1, cross-module drills** (`src/sim/assist/, src/sim/bots/, tests/scenarios/`): InputFrame to PlayerCommand, receiver selection, auto-aim, auto-switch on pass, Anfänger-Bot with human limits, cross-module scenario tests.  
  Acceptance: Anfänger-Bot scores at least once in at least 60 % of 3-minute games against AI v1 using only InputFrames.
- **M1-B1 Ice** (`src/render/ice/`): Line-texture generator, ice shader with half-resolution planar reflection (blur, Fresnel), pre-seeded wear texture, light streaks.  
  Acceptance: Screenshots show blurred reflections of boards and players; projected dot and line positions match rink constants; ice luminance 0.75-0.92 with under 2 % clipped pixels.
- **M1-B2 Arena shell and crowd v1** (`src/render/arena/, src/render/crowd/`): Boards with kick plate, cap rail and sponsor atlas, glass with stanchions, goals with nets, stands, 6k instanced crowd cards from a procedural sprite atlas.  
  Acceptance: Board text reads left to right from the camera (UV orientation test plus vision); at most 12 draw calls for arena and crowd; crowd judged as reading as people.
- **M1-B3 Characters v1** (`src/render/characters/, tools/bake/characters/`): Build-time lofted skinned-mesh generator (skater and goalie, LOD0 and LOD1), baked ambient occlusion, kit atlas and ident atlas for two teams, PBR materials.  
  Acceptance: Turntable contact sheet passes the proportion checklist; no skinning spikes in extreme poses (edge stretch under 2.5x); 1 draw call and at most 1.2k triangles per player at LOD1; numbers legible at 72 px player height.
- **M1-B4 Animation v1** (`src/render/anim/`): ProcAnim locomotion (stride, glide, turn lean, stop), leg and arm IK, wrist, slap and pass tracks, goalie stance, butterfly and lateral slide; developed on the shared skeleton so it does not wait for B3.  
  Acceptance: Contact sheets for 6 motions inspected; planted-skate drift under 3 cm; blade-to-puck error under 5 cm; no joint-limit violations over a 60 s replay.
- **M1-B5 FX v1 and camera v1** (`src/render/fx/, src/render/camera/`): Puck visual scaling with rim, shadow and halo, contact shadows, controlled-player ring, pass chevron, snow puff; puck-following broadcast camera with safe zones and view-side flip.  
  Acceptance: Puck at least 7 CSS px in every test frame; puck inside the safe rectangle in at least 97 % of a replay; players 60-85 px.
- **M1-B6 Touch input and HUD** (`src/input/, src/ui/hud/, src/ui/i18n/`): Floating stick, three buttons with thumb-roll and sprint latch, keyboard and gamepad, scorebug with period and clock, German strings.  
  Acceptance: CDP multi-touch tests give the expected InputFrames (simultaneous stick and button, roll, cancel, rotated portrait); HUD bounding-box and overflow tests at 6 viewports.
- **M1-B7 Audio v1** (`src/audio/`): Synth engine with offline pre-render, mixer, event mapping for skates, pass, shot, boards, post, save, whistle, horn and crowd bed.  
  Acceptance: Per-sound metric bands (peak, RMS, centroid, duration) pass; a 20 s mix does not clip; unlock path tested.
- **M1-B8 Scene assembly** (`src/render/scene/`): Composes the module factories, lighting and procedural environment cubemap, render order and tier wiring; replay-driven demo scene.  
  Acceptance: Renders a recorded sim replay end to end; budgets reported by tools/perf.
- **M1-C1 Integration and boot flow** (`src/game/, src/ui/boot/`): Wires sim, scene, audio, HUD and controls; start screen, match loop, goal sequence, end screen Endstand with Nochmal, pause.  
  Acceptance: e2e flow start, play, goal, period end, rematch passes in all host emulations.
- **M1-C2 Tuning pass 0** (`tuning/, tools/balance/metrics/`): First metric set and bands for one-period games; hand tuning of base.json using drills and 500-game runs.  
  Acceptance: M1 bands met; report committed under reports/balance/m1.
- **M1-C3 Independent verification** (`reports/m1/, e2e/flows/, tools/perf/`): Separate judge agents: visual rubric and look score, perf budgets, e2e and bot-through-UI run; findings.json grouped by owner directory.  
  Acceptance: Every finding names an owner directory and a reproducible command or screenshot.
- **M1-C4 Fix rounds and publish** (`directories named in findings.json`): One fix agent per affected directory, then re-verification; up to two rounds; if the look gate still fails, one extra presentation workflow before publishing. Publish preview 1 to the artifact URL.  
  Acceptance: All blocking findings closed; look gate passed; artifact check green.

Acceptance criteria:

- Sim: all drills green; 500 AI-vs-AI one-period games with 0 errors or stuck events, 0.8-3.0 goals and 3-8 shots on goal per team per period, possession 50 +- 5 %.
- Human proxy: Anfänger-Bot scores in at least 60 % of games through InputFrames; one scripted skate-pass-shoot goal succeeds through real touch events.
- Look gate: independent judge gives at least 4 of 5 for the realistic-leaning broadcast look and yes on every rubric item (blurred ice reflections, skate marks, correct lines, human proportions, helmets/gloves/sticks/skates, legible numbers, non-mirrored board text, crowd reads as people, contact shadows, no visual defects).
- Numbers: puck at least 7 CSS px, players 60-85 px at 844x390, kit delta E at least 40, ice luminance 0.75-0.92.
- Mobile proxies: fragment at most 2.0 MB; at most 110 draw calls and 200k triangles including the reflection pass (interim budget); boot without console errors; rotated portrait works; audio starts after the first tap; sandbox with throwing storage works.
- Preview 1 published; the same URL is used for all later previews.

### M2 Komplettes Spiel: full match loop, defence, goalie v2, tactics, replays

Goal: A complete, fair and fun quick game: three periods, all faceoffs, checks and pokes, player switching, one-timers and dekes, goalie with limb saves and rebounds, tactical AI with four difficulty levels, overtime and shootout, 12 teams, action animations, replays and menus. Three workflows: gameplay (8), presentation (7), integrate/tune/verify.

Depends on: M1

Work packages:

- **M2-A1 Contact** (`src/sim/contact/`): Body checks, poke check and stick lift, stumble and fall state machine, board hits, penalty-trigger flags (not yet enforced).  
  Acceptance: Outcome tables monotone in mass, speed and ratings; hit and poke drills in band; no player stuck in fall states over 500 games.
- **M2-A2 Stick v2** (`src/sim/stick/`): One-timers, saucer and backhand, stickhandling sides and protection, deke, reception skill model.  
  Acceptance: One-timer timing drill; deke reduces poke success into its band; saucer clears a blade in the lane.
- **M2-A3 Goalie v2** (`src/sim/goalie/`): Limb-level saves, screen and lateral-movement penalties, rebound control by body part, cover and play puck, breakaway and shootout behaviour.  
  Acceptance: Situation bands: blue line at least 97 % saved, slot 82-90 %, cross-crease one-timer 35-55 %, breakaway 65-75 %, sharp angle at least 96 %.
- **M2-A4 AI v2** (`src/sim/ai/`): Team state machine, formation tables (breakout, rush, cycle, forecheck, defensive-zone coverage), carrier utility AI, gap control, loose-puck races, difficulty overlays.  
  Acceptance: Formation snapshots inspected on top-down strips; difficulty ladder 65-82 %; zone-time and pass-completion bands.
- **M2-A5 Rules v2** (`src/sim/rules/, src/sim/match/`): Three periods with end switch, nine faceoff dots and the faceoff timing mechanic, freezes and puck out of play, stats, 3-on-3 overtime, shootout.  
  Acceptance: Rule scenario tests (each whistle type leads to the correct faceoff dot); overtime share 12-25 %; shootout always terminates.
- **M2-A6 Assist v2** (`src/sim/assist/`): Receiver scoring with lane openness, aim-assist levels, auto-switch hysteresis, auto-backskate, contextual button semantics.  
  Acceptance: Expected receiver chosen in at least 90 % of labelled situations; no control switch within 0.4 s of a manual switch.
- **M2-A7 Bots v2 and exploit bots** (`src/sim/bots/`): Durchschnitts- and Experten-Bot, ten exploit strategies.  
  Acceptance: Bot bands met; exploit report generated.
- **M2-A8 Balance harness complete** (`tools/balance/, tuning/targets.json`): All metrics, goal-bin exploit detector, heatmaps, play strips, side-swap and rating-sensitivity runs, CI smoke.  
  Acceptance: Report reproduces from a seed list; the detector flags a deliberately seeded money goal.
- **M2-B1 Animation v2** (`src/render/anim/`): Shot and pass variants, receive, poke, check, hit reactions, falls and get-ups, shot block, faceoff, celebrations, goalie save set.  
  Acceptance: Contact sheet per action inspected; action timing equals sim durations exactly; numeric constraints hold.
- **M2-B2 Characters v2** (`src/render/characters/, tools/bake/characters/`): Goalie gear detail, LOD2, knit and wrinkle normal maps, kit generator with dark and light versions for 12 teams.  
  Acceptance: Turntables inspected; kit-clash delta E at least 40 for all 132 pairings; budgets met.
- **M2-B3 League data** (`src/data/`): 12 invented teams (cities, names, codes, colours, crest specs), 22-man rosters with archetypes and ratings, name generator with deny list.  
  Acceptance: Forbidden-term scan clean; each team name web-checked against existing clubs; rating distribution report.
- **M2-B4 Camera v2 and replay** (`src/render/camera/, src/render/presentation/`): Dynamic zoom, faceoff and goal cameras, slow-motion instant replay from the snapshot ring, occlusion-aware framing.  
  Acceptance: Puck under a touch control and outside the safe rectangle each at most 3 % over 50 bot games; replay frames inspected.
- **M2-B5 Crowd v2 and FX v2** (`src/render/crowd/, src/render/fx/`): Crowd reactions and goal wave, snow spray, wear stamping, net bulge, goal light, shot trail.  
  Acceptance: Before/after screenshots of each effect inspected; draw-call budget met.
- **M2-B6 HUD v2 and menus v1** (`src/ui/hud/, src/ui/menus/`): Contextual labels (SCHUSS/PASS vs CHECK/WECHSEL), aim reticle, pass chevron, replay skip, quick-game setup, pause, period and final stats.  
  Acceptance: e2e menu flows; overflow tests with the longest German strings; touch targets at least 44 px.
- **M2-B7 Audio v2** (`src/audio/`): Full event set, dynamic crowd from the tension signal, organ stings, gasp and roar.  
  Acceptance: Metric bands pass; crowd intensity correlates with shot events in a replay (r at least 0.5).
- **M2-C Integration, tuning pass 1, verification, fix, publish** (`src/game/, tuning/, reports/m2/`): Integrator wires new modules; tuning agent brings all bands in range; independent verifiers (look, perf, e2e, balance); fix agents per directory; publish preview 2.  
  Acceptance: Milestone criteria below; findings closed.

Acceptance criteria:

- All target bands for Profi vs Profi met on 500 full games (goals 4.5-7.5, shots 11-18 per team, save rate 0.84-0.90, pass completion 68-84 %, goal mix, no bin above 15 %, symmetry 50 +- 3 %).
- Bot bands met; no exploit bot above 40 % wins against Profi.
- Complete flow menu, team select, three periods, overtime/shootout if tied, stats, menu, through real touch events.
- Look score at least 4; animation contact sheets accepted for all actions; at most 95 draw calls and 180k triangles including reflection; fragment at most 2.6 MB.
- Preview 2 published.

### M3 Regeln und Realismus: offside, icing, penalties, lines; fidelity pass

Goal: Full hockey rules with special teams, line changes and fatigue; optimizer-tuned balance; visual and audio fidelity pass with final quality tiers. Three workflows: gameplay (7), presentation (8), integrate/tune/verify.

Depends on: M2

Work packages:

- **M3-A1 Rules v3** (`src/sim/rules/, src/sim/match/`): Delayed offside with tag-up, hybrid icing by time-to-intercept race, minor penalties from contact and stick triggers, penalty-box timers scaled to the clock, 5-on-4, 5-on-3, 4-on-4, power play ends on a goal, presets Einfach and Realistisch.  
  Acceptance: 40 labelled situations give the correct call and faceoff dot; counts per game inside bands.
- **M3-A2 Lines and fatigue** (`src/sim/lines/, src/sim/skater/`): Four forward lines and three pairs, changes at whistles, simplified on-the-fly change at the bench gate when the puck is safe, stamina effects.  
  Acceptance: Ice-time report (top line 35-45 %), never too many players on the ice, fatigue drill bands.
- **M3-A3 AI v3** (`src/sim/ai/`): Power play (umbrella, 1-3-1), penalty kill (box, diamond), offside-aware entries, dump-and-change, strategy presets, pulled-goalie logic.  
  Acceptance: Power-play conversion 15-30 %; offside rate in band; formation strips inspected.
- **M3-A4 Stick v3 and contact v2** (`src/sim/stick/, src/sim/contact/`): Deflections and tips, screens, shot-block stance, simplified board pins, refined penalty triggers.  
  Acceptance: Deflection goals 3-12 % of goals; blocked shots 10-25 % of attempts; trigger rates in band.
- **M3-A5 Goalie v3** (`src/sim/goalie/`): Reactions to screens and deflections, puck handling behind the net, desperation saves, empty-net behaviour.  
  Acceptance: Screened point shot 88-95 % saved; no own goals from puck handling in 1000 games.
- **M3-A6 Optimizer and tuning pass 2** (`tools/balance/optimizer/, tuning/`): Evolution strategy over the tunables with common random seeds, drills as hard constraints, hold-out validation; produces base.json and difficulty overlays.  
  Acceptance: Zero band violations on hold-out seeds; before/after table in the report.
- **M3-A7 Bots v3** (`src/sim/bots/`): Rule-aware human-proxy bots and new exploit bots (penalty drawing, dump spam).  
  Acceptance: Bot bands hold with full rules; exploit report clean.
- **M3-B1 Post, tiers, dynamic resolution** (`src/render/post/, src/render/core/`): HDR target with MSAA where supported, quarter-resolution bloom, grade, vignette; final tier definitions, boot micro-benchmark, runtime controller with hysteresis, 30 FPS battery mode.  
  Acceptance: Budgets per tier asserted; controller steps down under 6x CPU throttle and recovers; screenshots per tier inspected.
- **M3-B2 Ice v2** (`src/render/ice/`): Accumulating wear target, roughness-modulated blurred reflection, sparkle, resurfacing wipe between periods, low-tier fallback.  
  Acceptance: Start vs end-of-period screenshots show accumulated marks; reflection pass at most 35 draw calls; low tier has no extra pass.
- **M3-B3 Arena v2** (`src/render/arena/`): Benches and penalty boxes with seated low-LOD players, scoreboard cube with live canvas, sponsor boards, banners, light rigs, glass scuffs and hit shake.  
  Acceptance: Vision checklist; draw-call and texture budgets; text orientation test.
- **M3-B4 Characters v3** (`src/render/characters/, tools/bake/characters/`): Close-up quality pass: denser LOD0, helmet, visor and cage detail, glove and skate shapes, body-type variation.  
  Acceptance: Replay close-up turntable judged at least 3.5 of 5; LOD switch invisible at gameplay zoom (pixel diff below threshold).
- **M3-B5 Animation v3** (`src/render/anim/`): Crossovers, backward C-cuts, pivots, stop polish, bench and penalty-box poses, goalie puck handling, extra variation.  
  Acceptance: Contact sheets inspected; numeric constraints; no joint jumps above 5 cm per frame in transitions.
- **M3-B6 Presentation package** (`src/render/presentation/, src/ui/overlays/`): Intro flyover, lower thirds, period summaries, three stars, power-play and rule graphics in the own design language.  
  Acceptance: Sequence screenshots inspected; everything skippable; originality checklist passed.
- **M3-B7 Audio v3** (`src/audio/`): Organ motifs, clap chants, horn variants, penalty and power-play cues, mix polish.  
  Acceptance: Metric bands; mix test over a simulated period.
- **M3-B8 HUD v3** (`src/ui/hud/`): Penalty clocks, manpower indicator, line and fatigue indicator, rule messages (Abseits, Icing, Strafe).  
  Acceptance: Overlap and overflow tests; messages appear on the matching SimEvents in e2e.
- **M3-C Integration, verification, fix, publish** (`src/game/, reports/m3/`): Integrate, run independent verifiers, fix per directory, publish preview 3.  
  Acceptance: Milestone criteria below; findings closed.

Acceptance criteria:

- Rule scenario suite green; offsides 1-5, icings 1-5, penalties 1.5-4.5 per game; power-play conversion 15-30 %; mean time between whistles at least 22 s.
- Optimizer-tuned set passes every band on hold-out seeds; bot and exploit bands hold with full rules.
- Tier budgets met (Mittel: at most 80 + 35 draw calls, 150k + 50k triangles, 64 MB textures); tier-controller test passes.
- Look score at least 4.5 at the gameplay camera and 3.5 for replay close-ups; fragment at most 3.2 MB.
- Preview 3 published.

### M4 Saison und Feinschliff: league, persistence, onboarding, final balance

Goal: Season and playoffs in the fictional league, saves, complete menus and settings, tutorial for a first-time player, final balance across all difficulty levels. Two workflows: build (8), integrate/soak/verify.

Depends on: M3

Work packages:

- **M4.1 Season and playoffs** (`src/modes/season/, src/modes/playoffs/`): Schedule generator (12 teams, 22 games), table with German columns, stat leaders, playoff bracket best-of-3/5.  
  Acceptance: Property tests (every team plays 22, table sums consistent); a full season simulates in under 50 ms.
- **M4.2 Quick-sim model** (`src/modes/quicksim/, tools/balance/calibration/`): Poisson score model fitted to about 20k headless real-sim games across rating differences.  
  Acceptance: Model win probabilities within 3 points of the real sim per rating bucket.
- **M4.3 Persistence** (`src/game/store/`): Versioned save schema, migrations, export/import code, corruption recovery.  
  Acceptance: Round-trip and migration tests; works with throwing storage (session-only fallback with a notice).
- **M4.4 Menus v2** (`src/ui/menus/`): Season hub, table, schedule, team and roster views, results.  
  Acceptance: e2e season flow over 3 match days; overflow tests.
- **M4.5 Tutorial and training** (`src/modes/training/, src/ui/tutorial/`): Interactive first-game hints and free-skate training with tasks.  
  Acceptance: A scripted first-time user (bot following the hints through touch) completes the tutorial.
- **M4.6 Settings and accessibility** (`src/ui/settings/`): Assists, rule preset, period length, graphics tier, battery mode, left-handed layout, control size and opacity, puck highlight, reduced motion.  
  Acceptance: Every setting has an e2e test proving its effect.
- **M4.7 Data v2** (`src/data/`): Final ratings balance, crest polish, team strategies.  
  Acceptance: League parity report (no team above 75 % or below 25 % wins on average over simulated seasons); scans clean.
- **M4.8 Final balance** (`tuning/, reports/balance/m4/`): Difficulty ladder, exploit sweep, fun proxies, defaults for first-time players.  
  Acceptance: All bands and proxies green on 2000 hold-out games.
- **M4.9 Integration, soak, verification, publish** (`src/game/, reports/m4/`): Integrate, 30-minute bot soak, independent verification, fixes, publish preview 4.  
  Acceptance: Soak without errors and heap growth under 10 MB; findings closed.

Acceptance criteria:

- A full season including playoffs can be played and resumed after reload with the same storage.
- All gameplay bands, bot bands and fun proxies green; Anfänger-Bot beats Anfänger AI in at least 55 %.
- Every screen passes overflow and overlap tests at six viewports; all strings German.
- Fragment at most 3.5 MB; preview 4 published.

### M5 Pakete und Härtung: PWA, Android, iOS compile, performance hardening

Goal: Ship the same code as PWA and as Capacitor apps built in CI, harden performance and robustness, prepare store material. Two workflows: build (7), final QA.

Depends on: M4

Work packages:

- **M5.1 PWA build** (`pwa/, tools/pwa/`): Manifest, icons rendered from the own vector logo, offline service worker, install hints.  
  Acceptance: Scripted checks in Playwright: manifest installable, offline reload works.
- **M5.2 Capacitor Android** (`android/, capacitor.config.ts`): Android project, landscape lock, immersive mode, debug APK and AAB built in CI.  
  Acceptance: CI job green; APK boots on an emulator in CI with an inspected screenshot (unverified until the first run).
- **M5.3 iOS project** (`ios/`): Capacitor iOS project with an unsigned simulator build on a macOS runner.  
  Acceptance: xcodebuild succeeds in CI with signing disabled.
- **M5.4 Platform bridges** (`src/platform/`): Haptics, orientation, keep-awake, back button and safe-area handling with web fallbacks.  
  Acceptance: Unit tests with mocked plugins; web bundle unchanged apart from the bridge (bundle diff).
- **M5.5 CI and release** (`.github/workflows/`): Build matrix, preview release with APK asset, determinism matrix (Chromium, WebKit, Firefox).  
  Acceptance: Workflows green; release asset downloadable.
- **M5.6 Performance hardening** (`tools/perf/ plus owner directories from findings`): Profile-guided fixes, memory soak, throttled-device matrix.  
  Acceptance: Budgets and soak criteria met in all tiers.
- **M5.7 Store kit** (`store/`): Icon set, screenshots from the screenshot suite, German description, privacy text (no data collected).  
  Acceptance: Asset sizes validated against the store requirements current at that time.
- **M5.8 Final QA and publish** (`reports/m5/`): Full verification matrix, fixes, publish preview 5 and the APK release.  
  Acceptance: All suites green from one commit.

Acceptance criteria:

- Artifact, PWA bundle and Android APK/AAB are built from the same commit in CI; iOS compiles unsigned.
- Determinism matrix green or deviations documented.
- All budgets, soak tests and flows green; preview 5 published; APK available as a release asset.

### M6 Store-Veröffentlichung (optional, needs the owner's accounts)

Goal: Signed builds in Google Play internal testing and TestFlight. Only if the user wants store releases.

Depends on: M5

Work packages:

- **M6.1 Signing and upload automation** (`store/, .github/workflows/`): Workflows that take the Play upload key and the App Store Connect API key as repository secrets and upload to the internal testing track and TestFlight.  
  Acceptance: Dry run without secrets passes; with the owner's secrets the upload jobs succeed.
- **M6.2 Review fixes** (`owner directories as needed`): Changes requested by store review.  
  Acceptance: Builds accepted by the stores.

Acceptance criteria:

- Builds are available in Play internal testing and TestFlight (requires the owner's developer accounts).

## Risks

- **Real phone frame rate cannot be measured in the container; SwiftShader timings say nothing about mobile GPUs.** -> Conservative budgets enforced by tools/perf (draw calls, triangles, texture bytes, overdraw, resolution), three tiers plus dynamic resolution with automatic downgrade, fill-rate-heavy features (reflection, bloom, MSAA) individually switchable, tier controller tested under CPU throttling, FPS/tier readout in the pause menu.
- **Procedural characters look toy-like in close-ups (seen in the probe at 6 m) and the user has rejected stylized looks twice.** -> Design for the broadcast distance where they read well; lofted skinned mesh with gear geometry, baked ambient occlusion, knit and wrinkle normal maps, glossy helmets and rim light already in M1; close-up cameras at 6 m or more from rear/side angles; look gate with an independent judge before every publish; fallback levers: denser mesh, headless Blender baking (reachability not verified) or a licence-checked CC0 body under the gear.
- **Procedural animation looks robotic or feet slide.** -> Skates planted in world space with a glide-direction constraint, IK, spring blending, per-player variation; contact sheets plus numeric drift and blade-error checks per motion; contact-heavy animations kept short and simple; limit stated honestly.
- **AI-vs-AI metrics look like hockey but the game is not fun or fair for a human on touch.** -> Input-level human-proxy bots with reaction and attention limits, exploit bots, fun proxies, input-feel drills as hard constraints, strong default assists and an Anfänger preset, bots also drive the real touch UI; optional short user feedback is mapped to tuning knobs but never required.
- **Tuning overfits the harness, or the AI hides or abuses a mechanic.** -> Bands instead of point targets, hold-out seeds, goal-bin exploit detector, heatmap inspection, side-swap symmetry and rating-sensitivity tests, drills that are independent of the AI.
- **The real artifact host differs from the emulation (CSP details, iframe size, fullscreen, storage). The agent cannot open the real host itself.** -> No network, no workers, no eval, storage behind SafeStore; boot diagnostics with a German error overlay and short code the user can relay; layout works from 568x320 to tablets and in rotated portrait; first real publish early (M1), same URL afterwards.
- **Touch ergonomics: sprint and actions on the same thumb; thumbs cover the play (probe: buttons covered the crease).** -> Thumb-roll with sprint latch, floating stick, camera safe zones and always-attack-right view, occlusion metric of at most 3 % as an acceptance criterion, adjustable control size and opacity, left-handed mirror.
- **Parallel agents drift apart at module boundaries.** -> Contract-first src/shared with frozen signatures, serial contract window per workflow, one owner per directory, conformance tests, integrator as the only editor of glue and root configs, type-check/drill/golden gates between workflows, independent verifier agents and fix rounds.
- **M1 is large (simulation plus look) and could delay the first preview or ship below the look bar.** -> M1 scope is cut to one period and minimal rules; sim and presentation workflows are independent; look gate with up to two fix rounds; if still below the bar, one extra presentation workflow is spent before publishing rather than showing a weak first impression.
- **Cross-engine determinism (Safari/JavaScriptCore, Firefox) is unverified.** -> Sim uses only IEEE-exact operations and own math; WebKit/Firefox hash matrix in GitHub Actions from M1; single-player features need only same-device determinism, so a mismatch would affect future netcode only.
- **Bundle size or load time grows (procedural generation on slow phones).** -> Size budget in CI (hard 3.5 MB), geometry baked at build time, textures generated progressively behind the splash at tier-dependent resolution, shader precompile, start-time proxy test under throttling.
- **Accidental IP problems: real names or marks, or a presentation resembling a commercial game.** -> Deny-list scan over source, data and rendered strings, generated names filtered, team names web-checked, own design language documented, verifier checklist item for original presentation.
- **Mobile GPU differences (precision, extensions, context loss, memory pressure).** -> highp where needed, no reliance on optional extensions (fallback from float targets to RGBA8), context-loss recovery by regenerating procedural resources, texture-registry cap per tier.
- **Synthesized audio sounds cheap.** -> Layered recipes, generated-impulse reverb, dynamic crowd bed tied to game tension, numeric spectral targets per sound, mix test; limit stated honestly: no voice.
- **Toolchain churn (three r187 already removed PCFSoftShadowMap; Vite 8 and TypeScript 7 are new).** -> Exact version pins and lockfile, no upgrades during the project, thin wrappers around three APIs in src/render/core.

## Verified by probe

- **Toolchain works together: vite 8.4.0 + vite-plugin-singlefile 2.3.4 + three 0.187.0 + typescript 7.0.2 + vitest 5.1.2.** -> Confirmed. Build in 0.2 s; single HTML 579-586 KB (146-149 KB gzip, 119-121 KB brotli) including three.js core, Reflector and scene code; tsc --noEmit printed no diagnostics in 0.44 s (with @types/three); vitest ran 1 test green. Probe project: /tmp/claude-0/-home-user/9eb79923-6f9a-52fc-8005-2daece4e2d17/scratchpad/plan-A/
- **The single-file build can be converted to the artifact fragment form and runs without any network access under a strict CSP.** -> Confirmed locally. Fragment (title, style, markup, inline module script) inside an emulated host with default-src none, connect-src none, inline scripts only: WebGL2 renders, 0 external requests, 0 CSP errors. The three.js bundle still contains the literal tokens fetch( and http:// (unused loader code, XML namespace), so the checker must assert at runtime instead of grepping. The real artifact host itself was not tested.
- **The game survives storage that throws.** -> Confirmed. In an iframe with sandbox=allow-scripts localStorage threw SecurityError; with try/catch the page still booted and rendered.
- **A fully procedural arena with gear-based procedural players reads as broadcast hockey at phone size.** -> Confirmed at gameplay distance, with findings. Screenshot /tmp/claude-0/-home-user/9eb79923-6f9a-52fc-8005-2daece4e2d17/scratchpad/plan-A/shot-csp-landscape.png (844x390 at 2x): players 72 CSS px tall read clearly as hockey players, crowd, boards and planar reflections work with a DOM HUD on top. Findings: a true-size puck is only 3.0 CSS px (practically invisible), the right-thumb buttons covered the crease in an end-zone view, the unblurred mirror reflection looks too sharp, board text was mirrored by a UV direction slip, shadow setup needs care.
- **The simple segmented player is good enough for close-ups.** -> Refuted. Close-up at about 6 m (/tmp/claude-0/-home-user/9eb79923-6f9a-52fc-8005-2daece4e2d17/scratchpad/plan-A/shot2-close.png) looks toy-like: boxy gloves and skates, flat shading, no face. Plan consequence: lofted skinned mesh with detail maps from M1, close-up cameras restricted, look gate.
- **Procedurally weighted skinned meshes render correctly in headless Chromium (needed to verify characters and animation).** -> Confirmed. A 3-bone SkinnedMesh with computed weights bends smoothly on the GPU under SwiftShader (visible in shot2-wide.png) and the CPU-side skinned tip position was (1.01, 1.85, 0.18) as expected.
- **Headless rendering is fast enough for screenshot suites and scripted play.** -> Confirmed. 875 draw calls and 93k triangles including reflection and shadow passes took 9-18 ms per frame at 1688x780 in SwiftShader. This is not a phone measurement.
- **A bespoke simulation is fast enough for mass AI-vs-AI balancing and for phones.** -> Confirmed for a representative toy load (12 skaters with the skating model, AI slot sampling, puck micro-stepping, boards, goalies): 3.6 microseconds per tick in Node, 117 ms per 9-minute match, 1000 matches in 32 s on 4 workers; 34 microseconds per tick in Chromium with 4x CPU throttle (cold). The real sim will be roughly 10-20x heavier and still fits 1 ms per tick.
- **The simulation can be bit-identical across JS runtimes.** -> Confirmed for Node (V8 12.4) vs Chromium 158: identical match hash (da90257d) after 32400 ticks using custom math built from + - * / sqrt floor. Important: a hash over native Math.sin/cos/atan2 outputs differed between the two, so native trig must be banned in sim code. JavaScriptCore and SpiderMonkey are NOT verified (only Chromium is installed).
- **Two-thumb touch input can be tested without a phone.** -> Confirmed. CDP Input.dispatchTouchEvent delivered two simultaneous pointers (stick and button) to pointer-event handlers with capture. Observed helper semantics: a single finger is released by touchEnd listing that finger; touchMove with fewer points does not release it.
- **Synthesized audio can be verified without ears.** -> Confirmed. OfflineAudioContext in headless Chromium rendered a synthesized ping plus noise burst (44100 samples, peak 0.92, RMS 0.116, zero-crossing rate about 3.1 kHz). AudioContext is running in headless, so the tap-to-unlock path needs its own forced test.
- **Playwright scripting works unchanged under an artifact-like CSP.** -> Partly. page.waitForFunction with a string expression threw EvalError because unsafe-eval is not allowed; function predicates work. The harness must use functions.
- **Environment facts relevant for packaging and rendering.** -> Java 21 is present (fits Capacitor 8 Android builds); Playwright 1.63 with Chromium only; three r187 logs that PCFSoftShadowMap was removed; three.webgpu.js is 1.35 MB vs three.module.js 0.66 MB; @dimforge/rapier3d-compat is 15 MB unpacked.
- **User expectation taken from stored memory (note build-autonomously-no-handoffs, read with the memory tool): zero hand-offs, plan first then build, user reacts to visible results.** -> Consistent with the brief; this is the only fact used from memory. The plan contains no user tasks and delivers a playable preview after every milestone from M1.
- **UNVERIFIED (no probe possible or not attempted in the time box).** -> Real phone frame rates; behaviour inside the real artifact host (iframe size, exact CSP, fullscreen); WebKit/Firefox determinism; Android APK build and emulator run; creating GitHub releases from workflows; reachability of a headless Blender download; CC0 asset downloads (not needed by this plan).

## Needs from user

- (Optional, late, only for a Google Play release) A Google Play developer account and its upload key; until then the Android APK from CI can be sideloaded and the preview link works on Android.
- (Optional, late, only for TestFlight / App Store) Apple Developer Program membership with App Store Connect access for signing; no Mac is needed on the user's side because CI builds. Until then iPhone users play through the preview link or the PWA.
- (Optional, late) A go-ahead to publish the PWA on the user's web hosting, or enabling GitHub Pages in the repository settings, if a permanent public URL is wanted.
- (Optional, only with a store release) Confirmation of the final game title and a contact e-mail for the store listing.

## Out of scope

- Online multiplayer, accounts, leaderboards, cloud saves (the deterministic sim keeps lockstep or rollback possible later).
- Real leagues, teams, players, arenas, sponsors or any licensed content; imitation of a commercial hockey game's presentation.
- Motion capture, facial detail, cloth simulation, console-level close-up photorealism.
- Spoken commentary or announcer voice (text ticker instead).
- On-ice referees and linesmen (possible later as a cosmetic addition), fights, injuries.
- Manual goalie control; career or be-a-pro mode, trades, draft, salary cap, player editor.
- Full bench-hop choreography for on-the-fly line changes (simplified entry at the bench gate).
- WebGPU renderer, ray tracing.
- AI-generated, purchased or third-party asset packs.
- In-app purchases, ads, analytics or telemetry (the game makes no network requests).
- Local two-player on one device in the first version (gamepad support exists for testing).
- Languages other than German at launch (strings are keyed for later translation).
- Store submission without the owner's developer accounts.
- Certified real-device performance numbers (only proxies plus adaptive quality).
