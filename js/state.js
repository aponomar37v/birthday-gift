// ===== Жёсткий граф состояний =====
// Единственный источник истины о текущей сцене и фазе. События проходят только
// по разрешённым рёбрам TRANSITIONS; выйти из состояния можно лишь через
// dispatch() или forceState() (аварийный переход отладки).
// Таймеры сцен привязаны к верхнему уровню состояния (до точки) и отменяются
// при смене сцены или принудительном переходе, поэтому «висящих» колбэков нет.

const TRANSITIONS = {
  boot: { boot: 'menu' },

  menu: { play: 'chess.playing' },

  'chess.playing': { chessClick: 'chess.playing', solved: 'chess.resolving' },
  'chess.resolving': { nextPuzzle: 'chess.playing', surprise: 'surprise.playing' },

  'surprise.playing': { catsReady: 'cats.assembling' },

  'cats.assembling': { catClick: 'cats.assembling', catsShown: 'cats.interacting' },
  'cats.interacting': { catClick: 'cats.interacting', catsDone: 'cats.leaving' },
  'cats.leaving': { minigameStart: 'minigame.running' },

  'minigame.running': { fail: 'minigame.failed', win: 'minigame.celebrating' },
  'minigame.failed': { retry: 'minigame.running' },
  'minigame.celebrating': { celebrationDone: 'minigame.transitioning' },
  'minigame.transitioning': { letterIn: 'letter.poemTyping' },

  'letter.poemTyping': { typed: 'letter.poemReady' },
  'letter.poemReady': { more: 'letter.proseTyping' },
  'letter.proseTyping': { typed: 'letter.finale' },
  // Пройти ещё раз — перезагрузка страницы (обработчик в defineAction('replay'))
  'letter.finale': { replay: 'letter.finale' },
};

const stateHooks = {};   // состояние -> { enter, exit }
const eventActions = {}; // событие -> fn(payload, ctx) для внутренних/самопереходов
let currentState = 'boot';

// Таймеры каждой сцены: scene -> Set<timeoutId>
const sceneTimers = new Map();
let pendingForceTimer = null;

// Верхний уровень состояния: 'letter.poemTyping' -> 'letter'
function sceneOf(state) {
  return state.split('.')[0];
}

function isState(state) {
  return currentState === state;
}

function isScene(scene) {
  return sceneOf(currentState) === scene;
}

function registerState(state, hooks) {
  stateHooks[state] = { ...(stateHooks[state] || {}), ...hooks };
}

function defineAction(event, fn) {
  eventActions[event] = fn;
}

// ===== Таймеры, привязанные к сцене =====
function sceneTimeout(fn, ms) {
  const scene = sceneOf(currentState);
  let bag = sceneTimers.get(scene);
  if (!bag) {
    bag = new Set();
    sceneTimers.set(scene, bag);
  }
  const id = setTimeout(() => {
    bag.delete(id);
    fn();
  }, ms);
  bag.add(id);
  return id;
}

function clearSceneTimers(scene) {
  const bag = sceneTimers.get(scene);
  if (!bag) return;
  bag.forEach((id) => clearTimeout(id));
  sceneTimers.delete(scene);
}

function clearAllSceneTimers() {
  sceneTimers.forEach((bag) => bag.forEach((id) => clearTimeout(id)));
  sceneTimers.clear();
}

// ===== Переходы =====
// ctx: { from, to, event, payload } — передаётся в enter/exit-хуки.
function dispatch(event, payload) {
  if (pendingForceTimer) return false;

  const from = currentState;
  const row = TRANSITIONS[from];
  const next = row ? row[event] : undefined;

  if (!next || !(next in TRANSITIONS)) {
    if (typeof debugMode !== 'undefined' && debugMode) {
      console.warn(`[state] недопустимое событие "${event}" в состоянии "${from}"`);
    }
    return false;
  }

  const ctx = { from, to: next, event, payload };

  // Внутреннее действие события (например, клик по клетке/котику)
  const action = eventActions[event];
  if (action) action(payload);

  // Самопереход: состояние не меняется, enter/exit не вызываются
  if (next === from) return true;
  // Действие могло само выполнить вложенный переход (например, solved)
  if (currentState !== from) return true;

  stateHooks[from]?.exit?.(ctx);
  if (sceneOf(from) !== sceneOf(next)) clearSceneTimers(sceneOf(from));
  currentState = next;
  stateHooks[next]?.enter?.(ctx);
  return true;
}

// Аварийный переход отладки: гасит текущую сцену, чистит все таймеры и
// транзиентный DOM, затем входит в целевое состояние (опционально с паузой).
function forceState(next, { delay = 0, before = null } = {}) {
  if (!(next in TRANSITIONS)) return false;

  if (pendingForceTimer) {
    clearTimeout(pendingForceTimer);
    pendingForceTimer = null;
  }

  const prev = currentState;
  stateHooks[prev]?.exit?.({ from: prev, to: 'boot', event: 'force' });
  clearAllSceneTimers();

  currentState = 'boot';
  resetScenesDom();
  if (before) before();
  clearSceneTimers('boot');

  const enter = () => {
    pendingForceTimer = null;
    if (currentState !== 'boot') return;
    currentState = next;
    stateHooks[next]?.enter?.({ from: 'boot', to: next, event: 'force' });
  };

  if (delay > 0) {
    pendingForceTimer = setTimeout(enter, delay);
  } else {
    enter();
  }
  return true;
}

// Сброс транзиентного DOM всех сцен (используется только forceState)
function resetScenesDom() {
  cleanupMinigame();

  ['catsLayer', 'minigameLayer', 'letterLayer'].forEach((id) => {
    const layer = document.getElementById(id);
    if (!layer) return;
    layer.classList.remove(
      'cats-layer--visible', 'minigame-layer--visible',
      'letter-layer--visible', 'letter-layer--prose'
    );
    layer.innerHTML = '';
  });

  // Элементы, которые сцены добавляют напрямую в body
  document.querySelectorAll(
    '#surpriseDim, .cosmic-popup, .sparkle, .cell-star, ' +
    '.cat-flash, .cat-ring, .heart-burst, ' +
    '.supernova-flash, .supernova-ring, .gift-bloom'
  ).forEach((el) => el.remove());

  setStarsPaused(false);
}
