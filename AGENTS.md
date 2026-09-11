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
  `debug.js`) and `--visible` classes on the layers.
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
- Music is synthesized with the Web Audio API: one seamless 32s waltz loop
  (`LAYERS`) whose layers fade in and out per scene (`SCENES`); there are no
  audio files. Notes are scheduled in small look-ahead windows (`schedulerTick`)
  rather than a whole pass at once, so the loop stays light and survives tab
  throttling. A shared master chain (`createMasterChain`) has a limiter;
  `sfxGain` is the bus for one-shots and UI sounds
  (`playChessSound`). Theme changes are aligned to the next bar (cats — to the
  next 4-bar phrase). Each scene has its own internal tempo inside the same loop
  (chess 90 BPM 3/4; cats 6/8 105 BPM in C major — a playful cartoon jig whose
  4-bar phrases arc from quiet to grand, orchestrated with harp, strings/pad,
  brass and timpani; minigame ~120 BPM; letter ~60 BPM).
  One-shots: checkmate chime (`playCheckmateChime`), greeting chime
  (`playGreetingChime`), finish fanfare/chord, cats transition riser
  (`playCatsTransitionSound`, ducks the waltz), letter transition riser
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
