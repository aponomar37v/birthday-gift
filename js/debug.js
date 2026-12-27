// ===== Дебаг-режим =====
let debugMode = false;
let debugCodeBuffer = '';

// Быстрый переход к сценам по клавишам 1/2/3 (только в дебаг-режиме):
// клавиша сразу задаёт состояние графа, в которое прыгаем через forceState
const DEBUG_SCENES = {
  '1': { label: 'Котики', state: 'cats.assembling' },
  '2': { label: 'Мини-игра', state: 'minigame.running' },
  '3': { label: 'Письмо', state: 'letter.poemTyping' },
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

  // Запускаем сюрприз-цепочку с начала; forceState сам погасит меню/текущую сцену
  forceState('surprise.playing', { delay: 100 });
}

// Чисто переключает на выбранную сцену: forceState сбрасывает текущее
// состояние, отменяет его таймеры и чистит транзиентный DOM
function debugPlayScene(key) {
  const scene = DEBUG_SCENES[key];
  if (!scene) return;

  const indicator = document.getElementById('debugIndicator');
  if (indicator) indicator.textContent = `🐛 DEBUG · ${scene.label}`;

  // Небольшая пауза, чтобы предыдущий слой успел погаснуть
  forceState(scene.state, { delay: 150, before: ensureStarrySky });
}

// Показывает звёздное небо, если оно ещё не зажжено (фон для сцен)
function ensureStarrySky() {
  const sky = document.getElementById('sky');
  if (sky && !sky.classList.contains('sky--visible')) {
    showStarrySky();
  }
}
