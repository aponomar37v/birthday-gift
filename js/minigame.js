// ===== Слой 2: Мини-игра — Полоса препятствий =====
let minigameKeyHandler = null;
let minigameKeyUpHandler = null;
let minigameRAF = null;
let minigameState = null;
let minigameLastTime = 0;

// Кэш DOM-элементов сцены (чтобы не искать их каждый кадр)
let minigameEls = {
  layer: null,
  track: null,
  cat: null,
  goal: null,
  progressFill: null,
  progressCat: null,
};

// Единая фабрика состояния мини-игры
function createMinigameState() {
  return {
    progress: 0,          // прогресс дистанции (0-100)
    obstacles: [],        // массив препятствий
    speed: 35,            // скорость движения препятствий (% в секунду)
    progressSpeed: 6,     // скорость заполнения прогресса (% в секунду)
    spawnTimer: 0,
    spawnInterval: 1.8,   // секунд между спавнами
    running: true,
    finishing: false,     // финишная черта движется к котику
    goalX: 105,           // позиция финиша по X (%)
    catY: 0,              // текущее смещение по Y (прыжок)
    catScaleY: 1,         // текущий масштаб по Y (присед)
    lastCatY: null,       // последнее записанное в DOM смещение
    lastCatScaleY: null,  // последний записанный в DOM масштаб
    catAction: null,      // 'jump' | 'duck' | null
    catActionElapsed: 0,  // время текущего действия (мс)
    trackRect: null,      // измеренная геометрия трека
    catBase: null,        // базовый прямоугольник котика
    progressWidth: 0,     // ширина прогресс-бара в px
  };
}

function showMinigame() {
  setTheme('minigame');
  const layer = document.getElementById('minigameLayer');

  // Небо закрыто слоем мини-игры — останавливаем анимацию звёзд
  const sky = document.getElementById('sky');
  if (sky) sky.classList.add('sky--paused');

  layer.innerHTML = `
    <h2 class="minigame__title">Помоги котику добраться по крышам! 🐱</h2>
    <p class="minigame__hint">↑ — перепрыгнуть препятствия | ↓ — пригнуться под высокими</p>
    <div class="obstacle-game" id="obstacleGame">
      <div class="obstacle-game__progress">
        <div class="obstacle-game__progress-fill" id="obstacleProgressFill"></div>
        <div class="obstacle-game__progress-cat">🐱</div>
      </div>
      <div class="obstacle-game__track" id="obstacleGameTrack">
        <div class="roof__stars"></div>
        <div class="roof__moon"></div>
        <div class="roof__skyline"></div>
        <div class="obstacle-game__ground"></div>
        <div class="obstacle-game__cat mg-cat" id="obstacleCat">
          <div class="mg-cat__art">
            <div class="mg-cat__tail"></div>
            <div class="mg-cat__leg mg-cat__leg--back-far"></div>
            <div class="mg-cat__leg mg-cat__leg--front-far"></div>
            <div class="mg-cat__body"></div>
            <div class="mg-cat__head">
              <div class="mg-cat__ear"></div>
              <div class="mg-cat__eye"></div>
              <div class="mg-cat__nose"></div>
              <div class="mg-cat__whiskers"></div>
            </div>
            <div class="mg-cat__leg mg-cat__leg--back-near"></div>
            <div class="mg-cat__leg mg-cat__leg--front-near"></div>
          </div>
        </div>
        <div class="obstacle-game__goal" id="obstacleGoal">
          <div class="mg-gift"></div>
        </div>
      </div>
    </div>
    <div class="minigame__error" id="minigameError"></div>
  `;

  layer.classList.add('minigame-layer--visible');

  // Кэшируем элементы сцены один раз
  minigameEls = {
    layer: layer,
    track: document.getElementById('obstacleGameTrack'),
    cat: document.getElementById('obstacleCat'),
    goal: document.getElementById('obstacleGoal'),
    progressFill: document.getElementById('obstacleProgressFill'),
    progressCat: document.querySelector('.obstacle-game__progress-cat'),
  };

  // Инициализация состояния игры
  minigameState = createMinigameState();
  minigameLastTime = performance.now();

  // Геометрию сцены измеряем сразу, дальше движение идёт через transform
  ensureMinigameGeometry();

  // Обработчики клавиатуры
  minigameKeyHandler = (e) => {
    if (!minigameState || !minigameState.running) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (e.key === 'ArrowUp' && minigameState.catAction === null) {
        doJump();
      } else if (e.key === 'ArrowDown' && minigameState.catAction === null) {
        doDuck();
      }
    }
  };

  minigameKeyUpHandler = (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
    }
  };

  document.addEventListener('keydown', minigameKeyHandler);
  document.addEventListener('keyup', minigameKeyUpHandler);
  window.addEventListener('resize', invalidateMinigameGeometry);

  // Запуск игрового цикла на requestAnimationFrame
  minigameRAF = requestAnimationFrame(gameLoop);
}

function doJump() {
  if (!minigameState || minigameState.catAction !== null) return;
  minigameState.catAction = 'jump';
  minigameState.catActionElapsed = 0;
  setCatPose('mg-cat--jump');
  // MINI-1: звук прыжка
  playCatJumpSound();
}

function doDuck() {
  if (!minigameState || minigameState.catAction !== null) return;
  minigameState.catAction = 'duck';
  minigameState.catActionElapsed = 0;
  setCatPose('mg-cat--duck');
  // MINI-1: звук приседа
  playCatDuckSound();
}

// Переключение позы котика (бег / прыжок / присед)
function setCatPose(pose) {
  const cat = minigameEls.cat;
  if (!cat) return;
  cat.classList.remove('mg-cat--jump', 'mg-cat--duck');
  if (pose) cat.classList.add(pose);
}

function gameLoop(timestamp) {
  if (!minigameState || !minigameState.running) return;

  // Delta-time в секундах (ограничение для защиты от скачков)
  const dt = Math.min((timestamp - minigameLastTime) / 1000, 0.1);
  minigameLastTime = timestamp;

  const state = minigameState;

  ensureMinigameGeometry();

  // --- Обновление позиции котика ---
  updateCatPosition(dt);

  // --- Прогресс дистанции ---
  if (!state.finishing) {
    state.progress += state.progressSpeed * dt;
    const shown = Math.min(state.progress, 100);
    if (minigameEls.progressFill) {
      minigameEls.progressFill.style.transform = `scaleX(${shown / 100})`;
    }
    if (minigameEls.progressCat && state.progressWidth) {
      minigameEls.progressCat.style.transform =
        `translate(-50%, -50%) translateX(${(shown / 100) * state.progressWidth}px)`;
    }

    // Дистанция пройдена — запускаем финишную черту
    if (state.progress >= 100) {
      state.finishing = true;
      if (minigameEls.goal) minigameEls.goal.classList.add('obstacle-game__goal--visible');
      // MINI-1: восходящая гамма на финише
      playFinishFanfare();
    }
  } else {
    // Финишная черта движется к котику
    state.goalX -= state.speed * dt;
    if (minigameEls.goal) {
      const width = state.trackRect ? state.trackRect.width : 0;
      minigameEls.goal.style.transform = `translateX(${(state.goalX / 100) * width}px)`;
      // Котик пересёк финиш (финиш дошёл до позиции котика ~12%)
      if (state.goalX <= 12) {
        minigameWin();
        return;
      }
    }
  }

  // --- Спавн препятствий (только пока не финиш) ---
  if (!state.finishing) {
    state.spawnTimer += dt;
    if (state.spawnTimer >= state.spawnInterval) {
      state.spawnTimer = 0;
      spawnObstacle();
    }
  }

  // --- Движение препятствий ---
  const obstacleWidth = state.trackRect ? state.trackRect.width : 0;
  for (let i = state.obstacles.length - 1; i >= 0; i--) {
    const obs = state.obstacles[i];
    obs.x -= state.speed * dt;
    obs.el.style.transform = `translateX(${(obs.x / 100) * obstacleWidth}px)`;

    // Удаляем препятствия, ушедшие за экран
    if (obs.x < -15) {
      obs.el.remove();
      state.obstacles.splice(i, 1);
    }
  }

  // --- Проверка столкновений ---
  checkCollisions();

  // --- Рендер котика ---
  renderCat();

  // Следующий кадр
  minigameRAF = requestAnimationFrame(gameLoop);
}

function updateCatPosition(dt) {
  const state = minigameState;
  if (!state.catAction) return;

  // Обновляем время действия через delta-time
  state.catActionElapsed = (state.catActionElapsed || 0) + dt * 1000; // в мс
  const elapsed = state.catActionElapsed;
  const DURATION = 900; // мс

  if (state.catAction === 'jump') {
    // Парабола: 0 → -jumpHeight → 0 за DURATION мс
    const progress = Math.min(elapsed / DURATION, 1);
    const jumpHeight = 78;
    state.catY = -jumpHeight * Math.sin(progress * Math.PI);

    if (progress >= 1) {
      state.catY = 0;
      state.catAction = null;
      state.catActionElapsed = 0;
      setCatPose(null);
    }
  } else if (state.catAction === 'duck') {
    // Присед: масштаб 1 → 0.45 → 1
    const progress = Math.min(elapsed / DURATION, 1);
    if (progress < 0.15) {
      state.catScaleY = 1 - (0.55 * progress / 0.15);
    } else if (progress > 0.85) {
      state.catScaleY = 0.45 + (0.55 * (progress - 0.85) / 0.15);
    } else {
      state.catScaleY = 0.45;
    }

    if (progress >= 1) {
      state.catScaleY = 1;
      state.catAction = null;
      state.catActionElapsed = 0;
      setCatPose(null);
    }
  }
}

function renderCat() {
  const cat = minigameEls.cat;
  if (!cat) return;
  const state = minigameState;

  // Не трогаем DOM, если поза не изменилась
  if (state.catY === state.lastCatY && state.catScaleY === state.lastCatScaleY) return;

  state.lastCatY = state.catY;
  state.lastCatScaleY = state.catScaleY;
  cat.style.transform = `translateY(${state.catY}px) scaleY(${state.catScaleY})`;
}

// Геометрию сцены измеряем один раз, а не каждый кадр
function ensureMinigameGeometry() {
  const state = minigameState;
  if (!state || state.trackRect) return;

  const track = minigameEls.track;
  const cat = minigameEls.cat;
  if (!track || !cat) return;

  const trackRect = track.getBoundingClientRect();

  // Меряем котика без transform: иначе текущий прыжок/присед исказит базовый прямоугольник
  const prevTransform = cat.style.transform;
  cat.style.transform = '';
  const catRect = cat.getBoundingClientRect();
  cat.style.transform = prevTransform;

  // Внутренняя область трека (без рамки 2px)
  state.trackRect = {
    left: trackRect.left + 2,
    top: trackRect.top + 2,
    width: trackRect.width - 4,
    bottom: trackRect.bottom - 2,
  };
  // Базовый (непреобразованный) прямоугольник котика
  state.catBase = {
    left: catRect.left,
    top: catRect.top,
    width: catRect.width,
    height: catRect.height,
  };

  // Ширина прогресс-бара — для перевода процентов в transform
  const progressBar = minigameEls.progressFill ? minigameEls.progressFill.parentElement : null;
  state.progressWidth = progressBar ? progressBar.clientWidth : 0;
}

// Сброс закэшированной геометрии при изменении размера окна:
// следующий кадр перемеряет трек, котика и прогресс-бар
function invalidateMinigameGeometry() {
  if (!minigameState) return;
  minigameState.trackRect = null;
  minigameState.catBase = null;
  minigameState.progressWidth = 0;
}

function checkCollisions() {
  const state = minigameState;
  if (!state) return;

  const track = state.trackRect;
  const base = state.catBase;
  if (!track || !base) return;

  // Прямоугольник котика с учётом прыжка/приседа — считаем скалярами, без объектов
  const scaledHeight = base.height * state.catScaleY;
  const catCX = base.left + base.width / 2;
  const catCY = base.top + base.height / 2 + state.catY;
  const catHalfW = base.width * 0.3;   // shrink 0.6 → половина
  const catHalfH = scaledHeight * 0.3;
  const catLeft = catCX - catHalfW;
  const catRight = catCX + catHalfW;
  const catTop = catCY - catHalfH;
  const catBottom = catCY + catHalfH;

  for (let i = 0; i < state.obstacles.length; i++) {
    const obs = state.obstacles[i];
    const obsCX = track.left + (obs.x / 100) * track.width + obs.width / 2;
    const obsCY = track.bottom - obs.bottomPx - obs.height / 2;
    const obsHalfW = obs.width * 0.325;  // shrink 0.65 → половина
    const obsHalfH = obs.height * 0.325;

    // Горизонтальное пересечение
    if (catRight <= obsCX - obsHalfW || catLeft >= obsCX + obsHalfW) continue;

    if (obs.type === 'air') {
      // Воздушное препятствие проходится только приседом:
      // прыжок над ним не засчитывается и не спасает
      if (state.catScaleY < 0.7) continue; // Пригнулся
      gameOver();
      return;
    }

    // Наземное препятствие: нужно именно перепрыгнуть
    if (catBottom <= obsCY - obsHalfH || catTop >= obsCY + obsHalfH) continue;
    if (state.catY < -42) continue; // Перепрыгнул
    gameOver();
    return;
  }
}

function spawnObstacle() {
  if (!minigameState) return;

  const track = minigameEls.track;
  if (!track) return;

  const el = document.createElement('div');
  el.classList.add('obstacle-game__obstacle');

  // Два типа: низкие (прыжок) и высокие (присед)
  const isGround = Math.random() < 0.55; // 55% низкие, 45% высокие
  const variants = isGround
    ? ['chimney', 'vent', 'ac']
    : ['laundry', 'wire', 'bird'];
  const variant = variants[Math.floor(Math.random() * variants.length)];

  el.classList.add(isGround ? 'obstacle-game__obstacle--ground' : 'obstacle-game__obstacle--air');
  el.classList.add(`obstacle-game__obstacle--${variant}`);

  // Позиционируем через transform, чтобы не дёргать layout каждый кадр
  const width = minigameState.trackRect ? minigameState.trackRect.width : 0;
  el.style.left = '0';
  el.style.transform = `translateX(${1.05 * width}px)`;
  track.appendChild(el);

  // Размеры снимаем один раз при появлении, а не каждый кадр
  minigameState.obstacles.push({
    x: 105,
    el: el,
    type: isGround ? 'ground' : 'air',
    width: el.offsetWidth,
    height: el.offsetHeight,
    bottomPx: isGround ? 38 : 78,
  });
}

function gameOver() {
  if (!minigameState) return;
  minigameState.running = false;
  if (minigameRAF) {
    cancelAnimationFrame(minigameRAF);
    minigameRAF = null;
  }

  const errorEl = document.getElementById('minigameError');
  if (errorEl) errorEl.textContent = 'Ой! Котик споткнулся 🙀 Попробуй ещё раз!';

  // Звук провала — грустное «мяу»
  playCatFailSound();

  // Показываем кнопку рестарта
  sceneTimeout(() => {
    const game = document.getElementById('obstacleGame');
    if (game) {
      const retry = document.createElement('button');
      retry.classList.add('btn-more', 'obstacle-game__retry');
      retry.innerHTML = '<span class="btn-more__icon">🔄</span> Ещё раз!';
      retry.addEventListener('click', () => {
        resetMinigame();
      });
      game.appendChild(retry);
    }
  }, 500);
}

// 5.4: крупная надпись «ФИНИШ» + конфетти-взрыв на финише мини-игры
function showFinishCelebration() {
  const layer = document.getElementById('minigameLayer');
  if (!layer) return;

  // MINI-1: аккорд в момент «ФИНИШа» и конфетти
  playFinishChord();

  const finish = document.createElement('div');
  finish.className = 'finish-title';
  finish.textContent = 'ФИНИШ';
  layer.appendChild(finish);
  requestAnimationFrame(() => finish.classList.add('finish-title--visible'));

  // Акцент на котике-победителе: прыжок и золотое сияние
  const cat = document.getElementById('obstacleCat');
  if (cat) {
    setCatPose(null);
    cat.style.transform = '';
    cat.classList.add('obstacle-game__cat--win');
  }

  // Взрыв конфетти из центра экрана
  const burst = document.createElement('div');
  burst.className = 'finish-confetti';
  layer.appendChild(burst);

  const items = ['♥', '✦', '★', '❤', '✧', '♡', '❋', '✿'];
  const colors = ['#ff6b9d', '#f5a623', '#8e9aaf', '#ffd700', '#ff9999', '#b3cde0'];

  // Все конфетти добавляем одним фрагментом, разлёт — CSS-анимацией
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 80; i++) {
    const confetti = document.createElement('div');
    confetti.classList.add('confetti');
    confetti.textContent = items[Math.floor(Math.random() * items.length)];
    confetti.style.left = (50 + (Math.random() - 0.5) * 8) + '%';
    confetti.style.top = (55 + (Math.random() - 0.5) * 8) + '%';
    confetti.style.fontSize = (1.2 + Math.random() * 1.4) + 'rem';
    confetti.style.color = colors[Math.floor(Math.random() * colors.length)];

    // Разлёт веером от центра, с лёгким уклоном вниз
    const angle = Math.random() * Math.PI * 2;
    const distance = 140 + Math.random() * 320;
    confetti.style.setProperty('--tx', (Math.cos(angle) * distance).toFixed(1) + 'px');
    confetti.style.setProperty('--ty', (Math.sin(angle) * distance * 0.7 + 120).toFixed(1) + 'px');
    confetti.style.setProperty('--rot', (Math.random() * 720 - 360).toFixed(0) + 'deg');
    confetti.style.animationDuration = (1.8 + Math.random() * 1.2) + 's';
    confetti.style.animationDelay = (Math.random() * 0.25) + 's';
    fragment.appendChild(confetti);
  }
  burst.appendChild(fragment);

  // Одна уборка вместо 80 таймеров
  sceneTimeout(() => burst.remove(), 4000);
}

function minigameWin() {
  if (!minigameState) return;
  minigameState.running = false;
  if (minigameRAF) {
    cancelAnimationFrame(minigameRAF);
    minigameRAF = null;
  }

  const errorEl = document.getElementById('minigameError');
  if (errorEl) errorEl.textContent = '';

  // 5.4: празднование финиша
  showFinishCelebration();

  // +3 с на празднование, затем — плавный переход к письму
  sceneTimeout(startLetterTransition, 3000);
}

// MINI-2: переход к письму — крешендо, короткая вспышка,
// пауза-интрига на звёздном небе и лишь затем проявление письма
function startLetterTransition() {
  const RISER = 3000;      // крешендо-ризер и низкий удар в кульминации
  const FLASH_IN = 400;    // вспышка набирает яркость к кульминации
  const FLASH_HOLD = 300;  // короткий пик белого
  const FLASH_OUT = 500;   // белое быстро уходит
  const PAUSE = 1200;      // пауза-интрига перед письмом
  playLetterTransition(RISER / 1000);
  // MUZ-8: приглушаем музыку мини-игры сразу — на всё время крешендо
  duckMusic(RISER / 1000);

  const flashStart = RISER - FLASH_IN;
  sceneTimeout(() => showWhiteFlash(FLASH_IN, FLASH_HOLD, FLASH_OUT), flashStart);

  // Прячем мини-игру под вспышкой — в паузе остаётся звёздное небо
  sceneTimeout(() => {
    cleanupMinigame();
  }, RISER + FLASH_HOLD);

  // Письмо проявляется только после паузы
  const letterAt = flashStart + FLASH_IN + FLASH_HOLD + FLASH_OUT + PAUSE;
  sceneTimeout(() => showLetter(), letterAt);
}

// MINI-2: короткая белая вспышка, после которой остаётся пауза
function showWhiteFlash(fadeInMs, holdMs, fadeOutMs) {
  const flash = document.createElement('div');
  flash.className = 'letter-flash';
  flash.style.transition = `opacity ${fadeInMs}ms ease`;
  document.body.appendChild(flash);
  requestAnimationFrame(() => flash.classList.add('letter-flash--visible'));

  // Пик белого держим, затем быстро растворяем
  sceneTimeout(() => {
    flash.style.transition = `opacity ${fadeOutMs}ms ease`;
    flash.classList.remove('letter-flash--visible');
  }, fadeInMs + holdMs);
  sceneTimeout(() => flash.remove(), fadeInMs + holdMs + fadeOutMs + 300);
}

function resetMinigame() {
  if (!minigameState) return;

  // Остановить текущий RAF
  if (minigameRAF) {
    cancelAnimationFrame(minigameRAF);
    minigameRAF = null;
  }

  // Удалить все препятствия из DOM
  const track = document.getElementById('obstacleGameTrack');
  if (track) {
    track.querySelectorAll('.obstacle-game__obstacle').forEach(el => el.remove());
  }

  // Удалить кнопку retry
  const retryBtn = document.querySelector('.obstacle-game__retry');
  if (retryBtn) retryBtn.remove();

  // Сбросить ошибку
  const errorEl = document.getElementById('minigameError');
  if (errorEl) errorEl.textContent = '';

  // Сбросить прогресс-бар
  if (minigameEls.progressFill) minigameEls.progressFill.style.transform = 'scaleX(0)';
  if (minigameEls.progressCat) minigameEls.progressCat.style.transform = 'translate(-50%, -50%)';

  // Сбросить финиш
  if (minigameEls.goal) {
    minigameEls.goal.classList.remove('obstacle-game__goal--visible');
    minigameEls.goal.style.transform = '';
  }

  // Сбросить котика
  const cat = minigameEls.cat;
  if (cat) {
    cat.style.transform = '';
    cat.classList.remove('mg-cat--jump', 'mg-cat--duck', 'obstacle-game__cat--win');
  }

  // Пересоздать state
  minigameState = createMinigameState();

  minigameLastTime = performance.now();

  // Запустить новый RAF
  minigameRAF = requestAnimationFrame(gameLoop);
}

function cleanupMinigame() {
  // Остановить RAF
  if (minigameRAF) {
    cancelAnimationFrame(minigameRAF);
    minigameRAF = null;
  }

  // Убрать обработчики клавиатуры
  if (minigameKeyHandler) {
    document.removeEventListener('keydown', minigameKeyHandler);
    minigameKeyHandler = null;
  }
  if (minigameKeyUpHandler) {
    document.removeEventListener('keyup', minigameKeyUpHandler);
    minigameKeyUpHandler = null;
  }
  window.removeEventListener('resize', invalidateMinigameGeometry);

  // Обнулить state
  minigameState = null;

  // Скрыть слой
  const layer = document.getElementById('minigameLayer');
  if (layer) {
    layer.classList.remove('minigame-layer--visible');
  }
}
