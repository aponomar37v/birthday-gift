// ===== Дебаг-режим (5.1) =====
let debugMode = false;
let debugCodeBuffer = '';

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
        debugMode = !debugMode;

        if (debugMode) {
          // Пропускаем задачи и запускаем сюрприз сразу
          const boardElement = document.getElementById('board');
          boardElement.style.transition = 'none';
          boardElement.style.opacity = '0';
          boardElement.style.pointerEvents = 'none';

          const gameArea = document.querySelector('.game-area');
          gameArea.style.opacity = '0';
          gameArea.style.pointerEvents = 'none';

          document.getElementById('taskIndicator').textContent = '🐛 Дебаг';

          // Показываем индикатор дебага
          const indicator = document.getElementById('debugIndicator');
          if (indicator) indicator.classList.add('debug-indicator--visible');

          setTimeout(() => startSurprise(), 100);
        } else {
          // Выход из дебаг-режима — перезагрузка
          location.reload();
        }
      }
    } else if (e.key.length === 1) {
      // Любая другая печатная клавиша — сбрасывает буфер
      debugCodeBuffer = '';
    }
  });
}

