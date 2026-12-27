# AGENTS.md

## Project
Single-page interactive birthday gift ("Космошахматы"). Zero-dependency static site:
no build, package manager, tests, lint, or CI. To run, open `index.html` in a
browser (network needed for the Google `Caveat` font). Verify changes manually;
for a quick syntax check run `node --check js/<file>.js`.

Target platforms are **desktop browsers (mouse + keyboard) and mobile browsers
(touch)**: iOS Safari and Android Chrome, portrait and landscape. Desktop keeps
keyboard controls; touch gets on-screen controls. Mobile/tablet adaptivity is
required — keep the responsive rules working.

## Structure
- `index.html` — page shell, inline `<symbol>` SVG chess pieces, and the scene
  layers: `#sky`, `#catsLayer`, `#minigameLayer`, `#letterLayer`, the main menu
  `#menuLayer`, plus `#debugIndicator`. Loads `style.css` and the `js/*.js` scripts.
- `audio/` — pre-rendered Ogg Opus copies of the synthesized music loops and
  one-shots (rendered offline from `music.js` by `tools/render-audio.html`);
  used only by `music-fallback.js`.
@@
- `style.css` — all styling in one file, split into sections by
  `/* ===== ... ===== */` comments; theme is `:root` CSS variables.
- `js/` — all logic, split by feature (plain `<script>` tags, no modules):
  - `state.js` — the hard state graph (`TRANSITIONS`, `dispatch`, `forceState`,
    `registerState`, `defineAction`) and scene-owned timers (`sceneTimeout`);
    **must be loaded first**
  - `chess.js` — constants, `PUZZLES`, state, `init`, board render/UI, move rules
  - `surprise.js` — `enterSurprise`, sparkles, starry sky, cats
  - `minigame.js` — the obstacle minigame + finish celebration
  - `letter.js` — letter + typewriter
  - `music.js` — Web Audio engine: one seamless waltz loop + per-scene layers
  - `music-fallback.js` — HTML `<audio>` fallback for Firefox on Android; loaded
    right after `music.js`, overrides its public music/SFX functions only when
    the UA is Firefox+Android (or `?audio=html` for testing). See the audio
    section below.
  - `menu.js` — main menu («Космошахматы») (`setupMenu`, `showMainMenu`)
  - `debug.js` — `dev` debug mode (scene jumps via `forceState`)
  - `main.js` — bootstrap; **must be loaded last**
- `.gitignore` — the project is a git repo.
- `tools/render-audio.html` — dev-only generator for `audio/` (offline render via
  `OfflineAudioContext`, WAV output; not loaded by the site).

## How the app is wired (non-obvious)
- It is a linear scripted experience governed by a hard state graph in
  `state.js`: main menu → 3 chess puzzles → surprise → cats → minigame →
  letter (final scene, stays on screen). States look like `scene.phase`
  (`chess.playing`, `chess.resolving`, `cats.assembling`, `minigame.running`,
  `letter.poemTyping`, ...); the only way to change state is
  `dispatch(event, payload)`, which checks the edge in `TRANSITIONS`. Input
  handlers dispatch events instead of calling scene functions directly;
  `forceState` is the debug-only escape hatch. Enter/exit hooks registered in
  each feature file sync the layer, stars, and music.
- `sceneTimeout` is owned by the current scene (the state prefix before the
  dot): switching scenes or calling `forceState` cancels its pending timers,
  so callbacks never leak into a later scene. `--visible` classes on the layers
  are presentation only. `enterSurprise` (`surprise.playing`) ends the board:
  pieces fly in, cells become stars that gather at the board centre and then
  burst outward as a two-armed supernova (`spawnSupernova`), which seeds the
  starry sky before the cats assemble. Minigame→letter: the finish gift opens
  (camera zoom, lid lifts, gold sparks are drawn in) and a warm bloom floods
  the screen, from which the letter flies in (`enterMinigameTransitioning`,
  `spawnGiftBloom`, `spawnGiftInflow`).
- Scripts are classic globals, not modules. Feature files register their
  states/actions at load time, so `state.js` must load first; bootstrap calls
  (`setupDebugMode()`, `setupMusicAutostart()`, `setupMenu()`, `dispatch('boot')`)
  live in `main.js`, which must be last.
- Global mutable state (`board`, `selectedCell`, `minigameState`, ...); no state
  library. Scenes are phases of the single state graph (`isState()`);
  they re-render by replacing `innerHTML` / toggling layer classes; the
  chess board is built once and updated in place (`ensureBoardCells`,
  `updateBoardPieces`, `updateHighlights`).
- Chess is custom (`getValidMoves`, `isCheckmate`, ...). Board is 8×8, row 0 =
  rank 8, white moves up (direction `-1`). Only white moves; black pieces are
  static. Puzzles live in `PUZZLES`; use `extraPieces` for pieces off the grid.
- Minigame is a runner: obstacles come in hand-authored patterns (`PATTERNS`,
  6–8 links) chosen with a difficulty ramp (`TIER_PLAN`) and breathers between
  waves; `buildRunTimeline` turns them into one event list per run. Explicit
  hitboxes (`CAT_HITBOX`, `GROUND_HITBOX`, `AIR_HITBOX`) never extend past the
  drawn silhouettes — a miss always reads visually. Collectible hearts are
  cosmetic (sound only).
- Minigame scaling: the scene is authored at a fixed 720×360 (`.obstacle-game`)
  and the whole thing is shrunk with `transform: scale()` by
  `ensureMinigameStageScale` (wrapped in `.minigame-fit`/`.minigame-stage`;
  `transform` does not change layout, hence the flex `fit` container). Because
  the transform preserves the 720×360 reference, `ensureMinigameGeometry`
  divides every measured `getBoundingClientRect` by `trackRect.width / 720`
  (`state.scale`), so hitboxes, jump height and obstacle coordinates stay in the
  same px. When adding any new px constant to the minigame, keep it in the
  reference space (don't multiply by `state.scale`). The gift camera zoom in
  `enterMinigameTransitioning` divides its `transform-origin` by `state.scale`
  and scales by `1.8 / scale` for the same visual result on every screen.
- Minigame controls: keyboard `↑`/`↓` on desktop; on `(pointer: coarse)` the
  `.mg-controls` buttons (`#mgJumpBtn`, `#mgDuckBtn`) call `doJump`/`doDuck` on
  `pointerdown`. The layer uses `touch-action: none` to block scroll/pull-to-refresh.
- Music is synthesized with the Web Audio API: one seamless 32s loop
  (`LOOP_LEN`) whose layers fade in and out per scene (`SCENE_CONFIG`); there are
  no audio files. Layer names follow `<scene><Role>` (`chessMelody`, `catsHarp`,
  `miniDrive`, `letterPoemPad`), and each scene has its own harmony and tempo inside
  the same loop (chess 90 BPM 3/4 in A minor; cats 6/8 105 BPM in C major — a
  heroic, epic theme built on bells/harp, organ/choir, timpani and brass;
  minigame 120 BPM in E minor; the letter has two F-major sub-themes —
  `letterPoem` (bright 180 BPM march-step: pad/strings, a celesta 4-stop motif, a
  wooden click on beats 1 and 3; one poem line = one 4/3 s bar) and `letterProse`
  (60 BPM warm piano + pad, free timing; switched on in `openSecondLetter`)). Before the game
  starts, a separate short menu piece (12 s, `MENU_LOOP_LEN`, warm F-major
  pad + harp + `MENU_MELODY` on `menuGain`) loops; `startMainTheme(theme)` fades it out and
  starts the main loop at bar 8 (`INITIAL_PASS_OFFSET`) so the chess theme
  enters softly.
  Notes are scheduled in small look-ahead windows (`schedulerTick`) rather than a
  whole pass at once, so the loop stays light and survives tab throttling; passes
  rotate three variants (`VARIANTS`, `VARIANTS2`). A shared master chain
  (`createMasterChain`) has a limiter; `MUSIC_MASTER_GAIN`/`SFX_BUS_GAIN` set the
  music master and one-shot bus levels, and one-shots are built on shared helpers
  (`tone`, `noiseBurst`, `oneShotBus`). Every layer runs through its own
  `LAYER_PAN` panner and a send into one procedural reverb (`createReverb`:
  parallel damped combs + allpass diffusers; no `ConvolverNode` — its 2.2 s
  impulse overloaded the audio thread on phones); pads take a detuned second voice
  (`detune` in `tone`) and accompaniment gets seeded micro-variations
  (`humanizeLayers`). Finished sources disconnect on `onended` (`releaseOnEnded`)
  and noise bursts reuse one cached white-noise buffer: iOS Safari crackles when
  the audio graph grows or many fresh buffers play. Theme changes are aligned to the next
  phrase of the scene's own meter (cats — 4 bars, letterPoem — 4/3 s, letterProse — 4 s); `setTheme(name,
  immediate)` enters right away (used when the minigame starts).
  One-shots: checkmate chime (`playCheckmateChime`), greeting chime
  (`playGreetingChime`, quotes the cats fanfare), cat click «мур»
  (`playCatMeowSound`), finish fanfare/chord, cats transition riser
  (`playCatsTransitionSound`, ducks the waltz), gift-opening letter transition
  (`playLetterTransition`). Music starts on the first user
  gesture, plays indefinitely and has no mute button. The letter is the last
  scene, so no fade-out is needed.
  **Firefox Android fallback**: Firefox for Android (151+) plays Web Audio
  through a 6 ms AAudio buffer and crackles even for a single oscillator;
  `latencyHint` is not implemented there (Mozilla bug 2087144). HTML `<audio>`
  goes through Android's deep buffer and is clean, so on `Firefox/` + `Android`
  UA `music-fallback.js` never opens an `AudioContext`: it plays
  `audio/loop-*.ogg` per scene (phrase-aligned crossfade, `INITIAL_PASS_OFFSET`
  start, `duckFor`/`duckMusic`/`stopMusic` replicated via element volumes) and
  `audio/sfx-*.ogg` one-shots via `<audio>`. No open AudioContext also matters
  because with one open even plain `<audio>` crackles in Firefox Android.
  Force the fallback on desktop with `?audio=html`. After changing the synth
  (`LAYERS`, mixes, SFX), regenerate `audio/`: open `tools/render-audio.html`
  over HTTP from the repo root, render WAVs, then encode with ffmpeg —
  loops: `-ac 2 -ar 48000 -c:a libopus -b:a 56k -vbr constrained -application audio -f ogg`;
  SFX: `-ac 1 -ar 48000 -c:a libopus -b:a 40k -vbr constrained -application audio -f ogg`.
  Keep `audio/` in sync with `music.js`.
  **Mobile rendering budget**: animate only `transform`/`opacity` (menu
  `menuPlayPulse` lives on `.menu__play::before`; animating `box-shadow` caused
  frame drops). On `pointer: coarse` the minigame keeps the ground scrolling,
  the two near cat legs, tail, obstacles and progress bar; the two 200%-wide
  roof parallax layers are static, the cat eye does not blink, far legs and bat
  wings are static, `filter: drop-shadow` glows / `piecePulse` and the
  near-miss track shake are off; confetti and gift-inflow counts are cut. The
  progress bar is written ~20×/s (`lastProgressPaint`), dust spawns 4
  fragment-inserted particles, and the sky is `visibility: hidden`
  (`sky--hidden`) once an opaque layer covers it (minigame / letter) or in
  `cats` the body starfield is paused. If the measured average FPS in the
  minigame drops below 50, `enableMinigameLite()` adds
  `.minigame-layer--lite` (no roof, ground scroll, cat/tail/heart/bat
  animations, dust, or control shadows; retries keep it until scene exit;
  fresh entry measures again). The starry sky is three inline-SVG background
  layers: one static base plus two `.sky__twinkle` overlays (`sky--paused`
  pauses them), not per-star DOM/compositor layers. The surprise chain (piece
  sparkles, 64 cell stars, supernova flash/ring and burst sparks) is drawn on
  one full-screen `<canvas id="surpriseFxCanvas">` (`ensureSurpriseFx`,
  DPR capped at 1 on coarse / 1.5 on desktop, 90 instead of 180 burst sparks on
  coarse); flying pieces have no `filter`. In `music-fallback.js` the volume
  ticker `setInterval` stops as soon as all fades settle and SFX replay from
  small `<audio>` pools instead of creating elements per sound.

## Conventions / gotchas
- All user-facing text and code comments are Russian. Keep new strings Russian.
- Debug shortcut: type `dev` anywhere to skip the puzzles and jump into the
  surprise chain; type `dev` again to reload. Use this to test later scenes.
  In debug mode, keys `1`/`2`/`3` jump to cats/minigame/letter.
- `style.css` is one file, split into sections; keep new rules inside the relevant
  section — there is no single source of truth. Mobile rules live in the
  `Телефоны: меньше постоянной перерисовки`, `Адаптив: узкие экраны` / low-height
  `@media` blocks at the end of the file.
  Note: `audio/` and `js/music-fallback.js` exist only for Firefox Android; the
  normal Web Audio path must stay unchanged (do not create an `AudioContext` in
  the fallback). The coarse-pointer block drops
  `backdrop-filter` and endless shimmer/pulse animations — they starved the
  audio thread on iOS; check sound on a phone before re-adding them.
  Gate any new `:hover` style with `@media (hover: hover)` (hover sticks on
  touch), and prefer `100dvh`/`env(safe-area-inset-*)` over raw `vh` on iOS.
- Commit messages: short, lowercase, imperative, English, `<area>: <change>` —
  e.g. `minigame: lower jump height`; area = the scene/file affected.
