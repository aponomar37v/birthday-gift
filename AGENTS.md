# AGENTS.md

## Project
Single-page interactive birthday gift ("Задачник"). Zero-dependency static site:
no build, package manager, tests, lint, or CI. To run, open `index.html` in a
browser (network needed for the Google `Caveat` font). Verify changes manually.

## Structure
- `index.html` — page shell, inline `<symbol>` SVG chess pieces, and the scene
  layers: `#sky`, `#catsLayer`, `#minigameLayer`, `#letterLayer`, plus
  `#debugIndicator`.
- `script.js` — all logic in one global script loaded at the end of `body`; no
  modules or imports.
- `style.css` — all styling; theme is `:root` CSS variables.
- `pieces/` — unreferenced assets. Real piece sprites are the inline SVG symbols
  in `index.html`; do not wire this folder up.
- `CONCEPT.md` — Russian design doc.

## How the app is wired (non-obvious)
- It is a linear scripted experience, not a router: 3 chess puzzles →
  `startSurprise()` → cats → minigame → letter (final scene, stays on screen).
  Scenes are chained with `setTimeout` and `--visible` classes on the layers.
- Global mutable state (`board`, `selectedCell`, `minigameState`, ...); no state
  library. Re-render by replacing `innerHTML` / toggling layer classes.
- Chess is custom (`getValidMoves`, `isCheckmate`, ...). Board is 8×8, row 0 =
  rank 8, white moves up (direction `-1`). Only white moves; black pieces are
  static. Puzzles live in `PUZZLES`; use `extraPieces` for pieces off the grid.

## Conventions / gotchas
- All user-facing text and code comments are Russian. Keep new strings Russian.
- Debug shortcut: type `dev` anywhere to skip the puzzles and jump into the
  surprise chain; type `dev` again to reload. Use this to test later scenes.
- `style.css` has some dead/duplicated code; match the existing file, there is
  no single source of truth.
- Music is synthesized with the Web Audio API (`THEMES`: 4 stage themes that
  loop with a 2s pause and crossfade on scene change); there are no audio files.
  It starts on the first user gesture, plays indefinitely and has no mute button.
  The letter is the last scene, so no fade-out is needed.
