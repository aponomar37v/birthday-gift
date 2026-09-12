# AGENTS.md

## Project
Single-page interactive birthday gift ("Космошахматы"). Zero-dependency static site:
no build, package manager, tests, lint, or CI. To run, open `index.html` in a
browser (network needed for the Google `Caveat` font). Verify changes manually;
for a quick syntax check run `node --check js/<file>.js`.

Target platform is **desktop browsers only** (mouse + keyboard). Phones/tablets
are out of scope: mobile/tablet adaptivity is not required.

## Structure
- `index.html` — page shell, inline `<symbol>` SVG chess pieces, and the scene
  layers: `#sky`, `#catsLayer`, `#minigameLayer`, `#letterLayer`, the main menu
  `#menuLayer`, plus `#debugIndicator`. Loads `style.css` and the `js/*.js` scripts.
- `style.css` — all styling in one file, split into sections by
  `/* ===== ... ===== */` comments; theme is `:root` CSS variables.
- `js/` — all logic, split by feature (plain `<script>` tags, no modules):
  - `chess.js` — constants, `PUZZLES`, state, `init`, board render/UI, move rules
  - `surprise.js` — `startSurprise`, sparkles, starry sky, cats
  - `minigame.js` — the obstacle minigame + finish celebration
  - `letter.js` — letter + typewriter
  - `music.js` — Web Audio engine: one seamless waltz loop + per-scene layers
  - `menu.js` — main menu («Космошахматы») (`showMainMenu`, `startGame`)
  - `debug.js` — `dev` debug mode
  - `main.js` — bootstrap; **must be loaded last**
- `TODO.md` — task backlog (see "Working with TODO").
- `.gitignore` — the project is a git repo.

## How the app is wired (non-obvious)
- It is a linear scripted experience, not a router: main menu → 3 chess puzzles →
  `startSurprise()` → cats → minigame → letter (final scene, stays on screen).
  Scenes are chained with `sceneTimeout` (cancellable scene timers, defined in
  `debug.js`) and `--visible` classes on the layers. `startSurprise` ends the
  board: pieces fly in, cells become stars that gather at the board centre and
  then burst outward as a two-armed supernova (`spawnSupernova`), which seeds
  the starry sky before the cats assemble. Minigame→letter: the finish gift
  opens (camera zoom, lid lifts, gold sparks are drawn in) and a warm bloom
  floods the screen, from which the letter flies in (`startLetterTransition`,
  `spawnGiftBloom`, `spawnGiftInflow`).
- Scripts are classic globals, not modules. Feature files call each other's
  functions at runtime (after load), so their order does not matter — but the
  bootstrap calls (`showMainMenu()`, `setupDebugMode()`, `setupMusicAutostart()`)
  live in `main.js`, which must be last.
- Global mutable state (`board`, `selectedCell`, `minigameState`, ...); no state
  library. Scenes re-render by replacing `innerHTML` / toggling layer classes; the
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
- Music is synthesized with the Web Audio API: one seamless 32s loop
  (`LOOP_LEN`) whose layers fade in and out per scene (`SCENE_CONFIG`); there are
  no audio files. Layer names follow `<scene><Role>` (`chessMelody`, `catsHarp`,
  `miniDrive`, `letterPad`), and each scene has its own harmony and tempo inside
  the same loop (chess 90 BPM 3/4 in A minor; cats 6/8 105 BPM in C major — a
  heroic, epic theme built on bells/harp, organ/choir, timpani and brass;
  minigame 120 BPM in E minor; letter 60 BPM in F major). Before the game
  starts, a separate short menu piece (12 s, `MENU_LOOP_LEN`, warm F-major
  pad + harp on `menuGain`) loops; `startMainTheme(theme)` fades it out and
  starts the main loop at bar 8 (`INITIAL_PASS_OFFSET`) so the chess theme
  enters softly.
  Notes are scheduled in small look-ahead windows (`schedulerTick`) rather than a
  whole pass at once, so the loop stays light and survives tab throttling; even
  passes use alternate figures (`VARIANTS`). A shared master chain
  (`createMasterChain`) has a limiter; `MUSIC_MASTER_GAIN`/`SFX_BUS_GAIN` set the
  music master and one-shot bus levels, and one-shots are built on shared helpers
  (`tone`, `noiseBurst`, `oneShotBus`). Theme changes are aligned to the next
  phrase of the scene's own meter (cats — 4 bars, letter — 4s); `setTheme(name,
  immediate)` enters right away (used when the minigame starts).
  One-shots: checkmate chime (`playCheckmateChime`), greeting chime
  (`playGreetingChime`, quotes the cats fanfare), cat click «мур»
  (`playCatMeowSound`), finish fanfare/chord, cats transition riser
  (`playCatsTransitionSound`, ducks the waltz), gift-opening letter transition
  (`playLetterTransition`). Music starts on the first user
  gesture, plays indefinitely and has no mute button. The letter is the last
  scene, so no fade-out is needed.

## Working with TODO.md
`TODO.md` holds tasks only; architecture and conventions live here, history in git.
- Sections are features/scenes: `## Шахматы` (SHAH), `## Котики` (KOT),
  `## Мини-игра` (MINI), `## Письмо` (PISMO), `## Музыка` (MUZ), `## Прочее` (OBSH).
- Put a task in the section of the feature/scene it improves, not the file it
  touches. `## Музыка` (MUZ) is only for the music engine itself; a minigame
  sound goes under `## Мини-игра`, a letter sound under `## Письмо`.
- Item format: `- 🟡 SHAH-1 Short title — what and where (file/function)`.
- Priorities: 🔴 high · 🟡 medium · 🟢 low · 🐛 bug.
- There are no "done" or "ideas" sections and no status fields: a resolved item
  is deleted (git keeps history), and a new idea is written as a task right away.
- IDs are per section: use the next number after the highest ID currently in the
  section (start at 1 when it is empty).
- Update `TODO.md` in the same change as the code, but only for pending work:
  delete items the change resolves and add unfinished tasks the change reveals.
  Never add an entry describing work already done in that same change.
- Clarify unclear tasks with the user instead of guessing.

## Conventions / gotchas
- All user-facing text and code comments are Russian. Keep new strings Russian.
- Debug shortcut: type `dev` anywhere to skip the puzzles and jump into the
  surprise chain; type `dev` again to reload. Use this to test later scenes.
  In debug mode, keys `1`/`2`/`3` jump to cats/minigame/letter.
- `style.css` is one file, split into sections; keep new rules inside the relevant
  section — there is no single source of truth.
- Commit messages: short, lowercase, imperative, English, `<area>: <change>` —
  e.g. `minigame: lower jump height`; area = the scene/file affected.
