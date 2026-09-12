// ===== Дебаг-режим =====
let debugMode = false;
let debugCodeBuffer = '';

// Быстрый переход к сценам по клавишам 1/2/3 (только в дебаг-режиме)
const DEBUG_SCENES = {
  '1': { label: 'Котики', show: () => showCatsWithStarAssembly() },
  '2': { label: 'Мини-игра', show: () => showMinigame() },
  '3': { label: 'Письмо', show: () => showLetter() },
};

function setupDebugMode() {
  document.addEventListener('keydown', (e) => {
    // Чит-код D-E-V — переключение дебаг-режима
    if (e.key === 'd' || e.key === 'e' || e.key === 'v') {
      debugCodeBuffer += e.key;
      // Держим в буфере только последние 3 символа
      if (debugCodeBuffer.length > 3) {
        debugCodeBuffer = debugCodeBuffer.slice(-3);
      }
      // Проверяем код
      if (debugCodeBuffer === 'dev') {
        debugCodeBuffer = '';
        toggleDebugMode();
      }
      return;
    }

    // Горячие клавиши сцен — только пока включён дебаг-режим
    if (debugMode && DEBUG_SCENES[e.key]) {
      e.preventDefault();
      debugPlayScene(e.key);
      return;
    }

    // Любая другая печатная клавиша — сбрасывает буфер
    if (e.key.length === 1) {
      debugCodeBuffer = '';
    }
  });
}

function toggleDebugMode() {
  debugMode = !debugMode;

  if (debugMode) {
    enterDebugMode();
  } else {
    // Выход из дебаг-режима — полная перезагрузка
    location.reload();
  }
}

function enterDebugMode() {
  // Пропускаем меню и задачи: прячем всё лишнее
  hideMainMenu();
  showGameContainer();
  // Музыка: минуем меню и сразу запускаем основную тему (котики)
  startMainTheme('cats');

  const boardElement = document.getElementById('board');
  boardElement.style.transition = 'none';
  boardElement.style.opacity = '0';
  boardElement.style.pointerEvents = 'none';

  const gameArea = document.querySelector('.game-area');
  gameArea.style.opacity = '0';
  gameArea.style.pointerEvents = 'none';

  document.getElementById('taskIndicator').textContent = '🐛 Дебаг';

  // Показываем индикатор с подсказкой по горячим клавишам
  const indicator = document.getElementById('debugIndicator');
  if (indicator) {
    indicator.textContent = '🐛 DEBUG · 1 котики · 2 мини-игра · 3 письмо';
    indicator.classList.add('debug-indicator--visible');
  }

  // Запускаем сюрприз-цепочку с начала
  sceneTimeout(() => startSurprise(), 100);
}

// Чисто переключает слои и заново проигрывает выбранную сцену
function debugPlayScene(key) {
  const scene = DEBUG_SCENES[key];
  if (!scene) return;

  resetAllScenes();
  ensureStarrySky();

  const indicator = document.getElementById('debugIndicator');
  if (indicator) indicator.textContent = `🐛 DEBUG · ${scene.label}`;

  // Небольшая пауза, чтобы предыдущий слой успел погаснуть
  sceneTimeout(() => scene.show(), 150);
}

// ===== Реестр таймеров сцен =====
// Сценарные таймеры складываются сюда, чтобы при сбросе сцены отменить «висящие»
// колбэки: иначе они трогают удалённые слои и запускают звуки вне сцены.
const sceneTimers = new Set();

function sceneTimeout(fn, ms) {
  const id = setTimeout(() => {
    sceneTimers.delete(id);
    fn();
  }, ms);
  sceneTimers.add(id);
  return id;
}

function clearSceneTimers() {
  sceneTimers.forEach((id) => clearTimeout(id));
  sceneTimers.clear();
}

// Прячет слой сцены и запускает показ следующей после его затухания
function transitionToScene(layer, visibleClass, showFn, fadeMs) {
  if (layer) layer.classList.remove(visibleClass);
  sceneTimeout(showFn, fadeMs);
}

// Сброс всех сцен: скрывает и очищает слои, убирает «висящие» элементы body
function resetAllScenes() {
  clearSceneTimers();

  // Останавливаем мини-игру, если она запущена
  cleanupMinigame();

  ['catsLayer', 'minigameLayer', 'letterLayer'].forEach((id) => {
    const layer = document.getElementById(id);
    if (!layer) return;
    layer.classList.remove('cats-layer--visible', 'minigame-layer--visible', 'letter-layer--visible');
    layer.innerHTML = '';
  });

  // Элементы, которые сцены добавляют напрямую в body
  document.querySelectorAll(
    '#surpriseDim, .assembly-star, .confetti, .cosmic-popup, ' +
    '.sparkle, .cell-star, .cat-flash, .cat-ring, .heart-burst, ' +
    '.supernova-flash, .supernova-ring, .gift-bloom, .letter-finale'
  ).forEach((el) => el.remove());

  // Сброс сцены — звёздный фон снова может анимироваться
  setStarsPaused(false);
}

// Показывает звёздное небо, если оно ещё не зажжено (фон для сцен)
function ensureStarrySky() {
  const sky = document.getElementById('sky');
  if (sky && !sky.classList.contains('sky--visible')) {
    showStarrySky();
  }
}
