// ===== Слой 2: Мини-игра — Полоса препятствий =====
let minigameKeyHandler = null;
let minigameKeyUpHandler = null;
let minigameRAF = null;
let minigameState = null;
let minigameLastTime = 0;
let minigameResizeTimer = null; // дебаунс пересчёта геометрии при ресайзе

// Кэш DOM-элементов сцены (чтобы не искать их каждый кадр)
let minigameEls = {
  fit: null,
  stage: null,
  track: null,
  cat: null,
  goal: null,
  progressFill: null,
  progressCat: null,
};

// === Явные хитбоксы ===
// Котик: рабочая зона внутри элемента — без хвоста и пустоты над головой,
// поэтому попадания всегда читаются по силуэту.
const CAT_HITBOX = { left: 44, right: 18, bottom: 6, top: 56 };

// Наземные (перепрыгнуть) и воздушные (пригнуться) препятствия.
// Хитбокс никогда не выходит за нарисованный силуэт.
const GROUND_HITBOX = {
  chimney: { w: 37, h: 52 },
  vent: { w: 43, h: 49 },
  satellite: { w: 42, h: 42 },
};
const AIR_HITBOX = {
  laundry: { w: 62, h: 54 },
  bird: { w: 40, h: 26 },
  garland: { w: 60, h: 36 },
  bat: { w: 36, h: 24 },
};
const GROUND_VARIANTS = ['chimney', 'vent', 'satellite'];
const AIR_VARIANTS = ['laundry', 'bird', 'garland', 'bat'];

const GROUND_BOTTOM = 38; // низ наземных от земли, px
const AIR_BOTTOM = 84;    // низ воздушных от земли, px

// Действия котика: прыжок и присед
const JUMP_DURATION = 750; // мс
const JUMP_HEIGHT = 88;    // px
const DUCK_DURATION = 650; // мс
const DUCK_SCALE = 0.42;

// Бонус-сердечко: чистая косметика, только звук при сборе
const HEART_HIT = 26;
const HEART_BOTTOM = { ground: 72, air: 138 };

// Отклик на близкий промах
const NEAR_MISS_GAP = 14; // px

// === Ручные паттерны ===
// Связки из 6–8 штук; за забег проигрываются 4 с рампой сложности (см. TIER_PLAN).
// t — задержка от начала связки в секундах; gap — передышка до следующей.
const PATTERNS = [
  // Лёгкие: одиночные препятствия с дыханием
  { tier: 1, gap: 1.5, entries: [
    { t: 0.0, kind: 'ground' },
    { t: 0.9, kind: 'heart', place: 'ground' },
    { t: 1.8, kind: 'ground' },
  ] },
  { tier: 1, gap: 1.5, entries: [
    { t: 0.0, kind: 'air' },
    { t: 0.9, kind: 'heart', place: 'ground' },
    { t: 1.8, kind: 'air' },
  ] },
  { tier: 1, gap: 1.5, entries: [
    { t: 0.0, kind: 'ground' },
    { t: 1.0, kind: 'heart', place: 'air' },
    { t: 1.9, kind: 'air' },
  ] },

  // Средние: чередование прыжка и приседа
  { tier: 2, gap: 1.4, entries: [
    { t: 0.0, kind: 'ground' },
    { t: 1.3, kind: 'air' },
    { t: 2.7, kind: 'ground' },
  ] },
  { tier: 2, gap: 1.4, entries: [
    { t: 0.0, kind: 'air' },
    { t: 1.3, kind: 'ground' },
    { t: 2.7, kind: 'air' },
  ] },
  { tier: 2, gap: 1.4, entries: [
    { t: 0.0, kind: 'ground' },
    { t: 1.2, kind: 'ground' },
    { t: 2.5, kind: 'air' },
  ] },

  // Плотные: без права на ошибку
  { tier: 3, gap: 1.3, entries: [
    { t: 0.0, kind: 'ground' },
    { t: 1.15, kind: 'air' },
    { t: 2.3, kind: 'ground' },
    { t: 3.4, kind: 'air' },
  ] },
  { tier: 3, gap: 1.3, entries: [
    { t: 0.0, kind: 'air' },
    { t: 1.15, kind: 'ground' },
    { t: 2.2, kind: 'ground' },
    { t: 3.35, kind: 'air' },
  ] },
];

// Забег: лёгкая связка → две средние → плотная (рампа сложности)
const TIER_PLAN = [1, 2, 2, 3];

// Собирает полный таймлайн спавнов на один забег
function buildRunTimeline() {
  const events = [];
  let time = 1.0; // первая передышка перед стартом

  TIER_PLAN.forEach((tier) => {
    const pool = PATTERNS.filter((p) => p.tier === tier);
    const pattern = pool[Math.floor(Math.random() * pool.length)];
    pattern.entries.forEach((entry) => {
      events.push({ at: time + entry.t, kind: entry.kind, place: entry.place });
    });
    const lastT = pattern.entries[pattern.entries.length - 1].t;
    time += lastT + pattern.gap;
  });

  events.sort((a, b) => a.at - b.at);
  return events;
}

// Единая фабрика состояния мини-игры
function createMinigameState() {
  return {
    progress: 0,          // прогресс дистанции (0-100)
    obstacles: [],        // препятствия и сердечки
    timeline: buildRunTimeline(),
    timelineIndex: 0,     // сколько событий уже заспавнено
    elapsed: 0,           // время забега, с
    speed: 35,            // скорость движения препятствий (% в секунду)
    progressSpeed: 6,     // скорость заполнения прогресса (% в секунду)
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
    catBase: null,        // базовый прямоугольник котика (относительно трека)
    scale: 1,             // масштаб сцены (гетбоксы делим на него — координаты в эталонных px)
    progressWidth: 0,     // ширина прогресс-бара в px
    lastProgressPaint: -1, // прошлое время отрисовки прогресса, с (обновляем ~20 раз/с)
    lastVariant: {},      // прошлый силуэт каждого типа - чтобы не повторяться
    shakeUntil: 0,        // до какого времени держим отклик на промах
    lite: false,          // аварийный лёгкий режим (включается по низкому FPS)
    fpsFrames: 0,         // кадров в текущем окне замера FPS
    fpsTime: 0,           // длительность окна замера, с
  };
}

// Включает лёгкий режим мини-игры: отключает декоративные анимации и слои
// (см. .minigame-layer--lite в style.css). Вызывается из gameLoop, когда
// средний FPS за секунду проваливается ниже 50.
function enableMinigameLite() {
  if (!minigameState || minigameState.lite) return;
  minigameState.lite = true;
  const layer = document.getElementById('minigameLayer');
  if (layer) layer.classList.add('minigame-layer--lite');
}

// Полярная система координат: X — % ширины трека, всё остальное — px
// от внутренней (без рамки) области трека.

// Свежий вход в мини-игру: строим сцену, состояние и геометрию.
// Запуск цикла и подписки ввода — в enter-хуке состояния minigame.running.
function setupMinigameScene() {
  // Тема входит сразу, без ожидания такта — ровно с началом бега
  setTheme('minigame', true);
  const layer = document.getElementById('minigameLayer');
  layer.classList.remove('minigame-layer--lite');

  // Небо закрыто слоем мини-игры — останавливаем анимацию звёзд, а когда
  // слой проявится, убираем небо из отрисовки совсем (меньше слоёв на GPU)
  const sky = document.getElementById('sky');
  if (sky) {
    sky.classList.add('sky--paused');
    sceneTimeout(() => sky.classList.add('sky--hidden'), 1000);
  }
  setStarsPaused(true);

  layer.innerHTML = `
    <h2 class="minigame__title">Помоги кошечке добраться до подарка 🐱</h2>
    <p class="minigame__hint" id="minigameHint"></p>
    <div class="minigame-fit" id="minigameFit">
      <div class="minigame-stage" id="minigameStage">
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
              <div class="mg-gift" id="mgGift">
                <div class="mg-gift__box"></div>
                <div class="mg-gift__lid"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="mg-controls" id="mgControls">
      <button class="mg-controls__btn mg-controls__btn--duck" id="mgDuckBtn" type="button" aria-label="Пригнуться">↓</button>
      <button class="mg-controls__btn mg-controls__btn--jump" id="mgJumpBtn" type="button" aria-label="Прыгнуть">↑</button>
    </div>
    <div class="minigame__fail" id="minigameFail">
      <div class="minigame__fail-card" id="minigameFailCard">
        <p class="minigame__fail-text" id="minigameFailText"></p>
      </div>
    </div>
  `;

  layer.classList.add('minigame-layer--visible');

  // Кэшируем элементы сцены один раз
  minigameEls = {
    fit: document.getElementById('minigameFit'),
    stage: document.getElementById('minigameStage'),
    track: document.getElementById('obstacleGameTrack'),
    cat: document.getElementById('obstacleCat'),
    goal: document.getElementById('obstacleGoal'),
    progressFill: document.getElementById('obstacleProgressFill'),
    progressCat: document.querySelector('.obstacle-game__progress-cat'),
  };

  // Инициализация состояния игры
  minigameState = createMinigameState();
  minigameLastTime = performance.now();

  // Подсказка зависит от типа ввода: на тач-устройствах — кнопки, иначе клавиатура
  const hint = document.getElementById('minigameHint');
  if (hint) {
    hint.textContent = isCoarsePointer()
      ? 'Кнопки внизу: ↑ — перепрыгнуть | ↓ — пригнуться | 💛 — собирай'
      : '↑ — перепрыгнуть препятствия | ↓ — пригнуться под нависающими | 💛 — собирай';
  }

  // Сцена фиксированного размера 720×360 уменьшается целиком под экран
  ensureMinigameStageScale();

  // Геометрию сцены измеряем сразу, дальше движение идёт через transform
  ensureMinigameGeometry();

  // Тач-кнопки прыжка и приседа
  bindMinigameTouchControls();
}

// Подписки ввода на время забега (клавиатура, ресайз, поворот экрана)
function bindMinigameControls() {
  if (!minigameKeyHandler) {
    minigameKeyHandler = (e) => {
      if (!isState('minigame.running') || !minigameState) return;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        if (e.key === 'ArrowUp' && minigameState.catAction === null) {
          doJump();
        } else if (e.key === 'ArrowDown' && minigameState.catAction === null) {
          doDuck();
        }
      }
    };
  }

  if (!minigameKeyUpHandler) {
    minigameKeyUpHandler = (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
      }
    };
  }

  document.addEventListener('keydown', minigameKeyHandler);
  document.addEventListener('keyup', minigameKeyUpHandler);
  window.addEventListener('resize', handleMinigameResize);
  window.addEventListener('orientationchange', handleMinigameResize);
}

// Снятие подписок ввода при выходе из фазы забега
function unbindMinigameControls() {
  if (minigameKeyHandler) {
    document.removeEventListener('keydown', minigameKeyHandler);
    minigameKeyHandler = null;
  }
  if (minigameKeyUpHandler) {
    document.removeEventListener('keyup', minigameKeyUpHandler);
    minigameKeyUpHandler = null;
  }
  window.removeEventListener('resize', handleMinigameResize);
  window.removeEventListener('orientationchange', handleMinigameResize);
  if (minigameResizeTimer) {
    clearTimeout(minigameResizeTimer);
    minigameResizeTimer = null;
  }
}

// Основной указатель «грубый» (палец) — на нём показываем экранные кнопки
function isCoarsePointer() {
  return window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
}

// Экранные кнопки прыжка/приседа: pointerdown срабатывает сразу, без задержки клика
function bindMinigameTouchControls() {
  const jump = document.getElementById('mgJumpBtn');
  const duck = document.getElementById('mgDuckBtn');
  const press = (action) => (e) => {
    // Гасим прокрутку и синтетический клик — действие уже выполнено
    e.preventDefault();
    if (!isState('minigame.running') || !minigameState) return;
    action();
  };
  if (jump) jump.addEventListener('pointerdown', press(doJump));
  if (duck) duck.addEventListener('pointerdown', press(doDuck));
}

// Подгоняем масштаб всей игровой сцены под окно: эталон 720×360 сохраняется,
// поэтому хитбоксы и физика остаются в одних и тех же координатах.
function ensureMinigameStageScale() {
  const stage = minigameEls.stage;
  if (!stage) return;

  // Ширина/высота сцены в layout-пикселях (transform их не меняет)
  const width = stage.offsetWidth || 720;
  const height = stage.offsetHeight || 388;

  // Свободная область под подсказками: .minigame-fit занимает остаток слоя
  const fit = minigameEls.fit;
  const availW = fit ? fit.clientWidth : window.innerWidth - 24;
  const availH = fit ? fit.clientHeight : window.innerHeight - 80;

  const scale = Math.max(0.25, Math.min(1, availW / width, availH / height));
  stage.style.transform = `scale(${scale.toFixed(4)})`;
}

function doJump() {
  if (!minigameState || minigameState.catAction !== null) return;
  minigameState.catAction = 'jump';
  minigameState.catActionElapsed = 0;
  setCatPose('mg-cat--jump');
  spawnDust();
  playCatJumpSound();
}

function doDuck() {
  if (!minigameState || minigameState.catAction !== null) return;
  minigameState.catAction = 'duck';
  minigameState.catActionElapsed = 0;
  setCatPose('mg-cat--duck');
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
  const rawDt = (timestamp - minigameLastTime) / 1000;
  const dt = Math.min(rawDt, 0.1);
  minigameLastTime = timestamp;

  const state = minigameState;

  if (!state.trackRect) ensureMinigameGeometry();
  state.elapsed += dt;

  // Замер FPS после прогрева сцены: если телефон стабильно не тянет
  // декоративные слои, переключаемся на лёгкий режим (один раз за забег)
  if (!state.lite && state.elapsed > 1.0) {
    state.fpsFrames += 1;
    state.fpsTime += Math.min(rawDt, 0.25);
    if (state.fpsTime >= 1) {
      const fps = state.fpsFrames / state.fpsTime;
      state.fpsFrames = 0;
      state.fpsTime = 0;
      if (fps < 50) enableMinigameLite();
    }
  }

  // --- Обновление позиции котика ---
  updateCatPosition(dt);

  // --- Прогресс дистанции ---
  if (!state.finishing) {
    state.progress += state.progressSpeed * dt;
    // Бар прогресса ползёт медленно (6 %/с) — 60 обновлений/с ему не нужны:
    // пишем transform ~20 раз/с, покадрово только на финишной отсечке
    if (state.progress >= 100 || state.elapsed - state.lastProgressPaint >= 0.05) {
      state.lastProgressPaint = state.elapsed;
      const shown = Math.min(state.progress, 100);
      if (minigameEls.progressFill) {
        minigameEls.progressFill.style.transform = `scaleX(${shown / 100})`;
      }
      if (minigameEls.progressCat && state.progressWidth) {
        minigameEls.progressCat.style.transform =
          `translate(-50%, -50%) translateX(${(shown / 100) * state.progressWidth}px)`;
      }
    }

    // Дистанция пройдена — запускаем финишную черту
    if (state.progress >= 100) {
      state.finishing = true;
      if (minigameEls.goal) minigameEls.goal.classList.add('obstacle-game__goal--visible');
      // Восходящая гамма на финише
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
        dispatch('win');
        return;
      }
    }
  }

  // --- Спавн по сценарию (только пока не финиш) ---
  if (!state.finishing) {
    while (
      state.timelineIndex < state.timeline.length &&
      state.timeline[state.timelineIndex].at <= state.elapsed
    ) {
      spawnEvent(state.timeline[state.timelineIndex]);
      state.timelineIndex++;
    }
  }

  // --- Движение препятствий и сердечек ---
  const trackWidth = state.trackRect ? state.trackRect.width : 0;
  for (let i = state.obstacles.length - 1; i >= 0; i--) {
    const obs = state.obstacles[i];
    obs.x -= state.speed * dt;
    // Летучая мышь слегка качается по вертикали
    if (obs.oscillate) {
      obs.offset = Math.sin((state.elapsed + obs.phase) * 2.4) * 10;
    }
    obs.el.style.transform =
      `translateX(${(obs.x / 100) * trackWidth}px) translateY(${-obs.offset}px)`;

    // Удаляем всё, что ушло за экран
    if (obs.x < -20) {
      obs.el.remove();
      state.obstacles.splice(i, 1);
    }
  }

  // --- Проверка столкновений ---
  checkCollisions();
  // Провал мог остановить забег и снять состояние — кадр не продолжаем
  if (!minigameState || !minigameState.running) return;

  // --- Рендер котика ---
  renderCat();

  // Следующий кадр
  minigameRAF = requestAnimationFrame(gameLoop);
}

function updateCatPosition(dt) {
  const state = minigameState;
  if (!state.catAction) return;

  state.catActionElapsed = (state.catActionElapsed || 0) + dt * 1000; // в мс
  const elapsed = state.catActionElapsed;

  if (state.catAction === 'jump') {
    // Парабола: 0 → -JUMP_HEIGHT → 0 за JUMP_DURATION мс
    const progress = Math.min(elapsed / JUMP_DURATION, 1);
    state.catY = -JUMP_HEIGHT * Math.sin(progress * Math.PI);

    if (progress >= 1) {
      state.catY = 0;
      state.catAction = null;
      state.catActionElapsed = 0;
      setCatPose(null);
      // Приземление: пыль и мягкий «пуф»
      spawnDust();
      playCatLandSound();
    }
  } else if (state.catAction === 'duck') {
    // Присед: масштаб 1 → DUCK_SCALE → 1
    const progress = Math.min(elapsed / DUCK_DURATION, 1);
    if (progress < 0.14) {
      state.catScaleY = 1 - (1 - DUCK_SCALE) * (progress / 0.14);
    } else if (progress > 0.86) {
      state.catScaleY = DUCK_SCALE + (1 - DUCK_SCALE) * ((progress - 0.86) / 0.14);
    } else {
      state.catScaleY = DUCK_SCALE;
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

// Геометрию сцены измеряем один раз, а не каждый кадр.
// Всё храним относительно внутренней области трека — так проверки
// столкновений не зависят от прокрутки страницы.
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

  // Сцена может быть уменьшена целиком через transform: scale(). Приводим
  // измеренные прямоугольники обратно к эталону 720×360, чтобы хитбоксы,
  // высота прыжка и координаты препятствий оставались в одних и тех же px.
  const scale = trackRect.width / 720 || 1;

  // Рамка трека (2px) тоже масштабируется — учитываем это в отступах
  const border = 2 * scale;
  const innerLeft = trackRect.left + border;
  const innerBottom = trackRect.bottom - border;
  state.scale = scale;
  state.trackRect = {
    width: trackRect.width / scale - 4,
    height: trackRect.height / scale - 4,
  };
  state.catBase = {
    left: (catRect.left - innerLeft) / scale,
    bottom: (innerBottom - catRect.bottom) / scale,
    width: catRect.width / scale,
    height: catRect.height / scale,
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

// Ресайз дебаунсим: перемеряем геометрию один раз, когда окно уже перестали тянуть,
// чтобы не делать форс-layout на каждый кадр перетаскивания границы.
function handleMinigameResize() {
  if (minigameResizeTimer) clearTimeout(minigameResizeTimer);
  minigameResizeTimer = setTimeout(() => {
    minigameResizeTimer = null;
    ensureMinigameStageScale();
    invalidateMinigameGeometry();
  }, 150);
}

// Прямоугольник котика в координатах трека: низ считается от земли вверх,
// поэтому прыжок (catY < 0) поднимает его, а присед сжимает по Y.
function catHitRect() {
  const state = minigameState;
  const base = state.catBase;
  const s = state.catScaleY;
  const up = -state.catY;
  return {
    left: base.left + CAT_HITBOX.left,
    right: base.left + base.width - CAT_HITBOX.right,
    bottom: base.bottom + CAT_HITBOX.bottom * s + up,
    top: base.bottom + CAT_HITBOX.top * s + up,
  };
}

// Прямоугольник препятствия в тех же координатах
function obstacleHitRect(obs) {
  const width = minigameState.trackRect.width;
  const left = (obs.x / 100) * width;
  const bottom = obs.bottomPx + (obs.offset || 0);
  return {
    left: left,
    right: left + obs.hitW,
    bottom: bottom,
    top: bottom + obs.hitH,
  };
}

function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.bottom < b.top && a.top > b.bottom;
}

function checkCollisions() {
  const state = minigameState;
  if (!state || !state.trackRect || !state.catBase) return;

  const cat = catHitRect();

  // Идём с конца: сбор сердечка удаляет элемент из массива
  for (let i = state.obstacles.length - 1; i >= 0; i--) {
    const obs = state.obstacles[i];
    const rect = obstacleHitRect(obs);
    const horizontal = cat.left < rect.right && cat.right > rect.left;

    if (horizontal) {
      obs.hadOverlap = true;
      // Положительный зазор — препятствие прошло рядом, не задев
      const gap = Math.max(rect.bottom - cat.top, cat.bottom - rect.top);
      if (gap < obs.minGap) obs.minGap = gap;
    } else if (obs.hadOverlap && rect.right <= cat.left && !obs.nearChecked) {
      obs.nearChecked = true;
      if (!obs.collided && obs.minGap < NEAR_MISS_GAP) triggerNearMiss();
    }

    if (!rectsOverlap(cat, rect)) continue;

    if (obs.kind === 'heart') {
      collectHeart(obs, i);
      continue;
    }

    obs.collided = true;
    dispatch('fail');
    return;
  }
}

function spawnEvent(event) {
  if (event.kind === 'heart') {
    spawnHeart(event.place);
  } else {
    spawnObstacle(event.kind);
  }
}

function spawnObstacle(kind) {
  const state = minigameState;
  const track = minigameEls.track;
  if (!state || !track) return;

  const variants = kind === 'ground' ? GROUND_VARIANTS : AIR_VARIANTS;
  let variant = variants[Math.floor(Math.random() * variants.length)];
  // Не повторяем прошлый силуэт того же типа — так ряд читается разнообразнее
  if (variants.length > 1 && variant === state.lastVariant[kind]) {
    let next = variant;
    while (next === variant) next = variants[Math.floor(Math.random() * variants.length)];
    variant = next;
  }
  state.lastVariant[kind] = variant;

  const el = document.createElement('div');
  el.classList.add('obstacle-game__obstacle');
  el.classList.add(kind === 'ground' ? 'obstacle-game__obstacle--ground' : 'obstacle-game__obstacle--air');
  el.classList.add(`obstacle-game__obstacle--${variant}`);
  el.style.left = '0';
  track.appendChild(el);

  const hit = kind === 'ground' ? GROUND_HITBOX[variant] : AIR_HITBOX[variant];
  const isBat = variant === 'bat';

  state.obstacles.push({
    kind: kind,
    variant: variant,
    el: el,
    x: 105,
    hitW: hit.w,
    hitH: hit.h,
    bottomPx: kind === 'ground' ? GROUND_BOTTOM : AIR_BOTTOM,
    oscillate: isBat,
    phase: isBat ? Math.random() * Math.PI * 2 : 0,
    offset: 0,
    hadOverlap: false,
    minGap: Infinity,
    nearChecked: false,
    collided: false,
  });
}

function spawnHeart(place) {
  const state = minigameState;
  const track = minigameEls.track;
  if (!state || !track) return;

  const el = document.createElement('div');
  el.classList.add('obstacle-game__heart', `obstacle-game__heart--${place}`);
  el.innerHTML = '<span class="obstacle-game__heart-art">💛</span>';
  el.style.left = '0';
  track.appendChild(el);

  state.obstacles.push({
    kind: 'heart',
    el: el,
    x: 105,
    hitW: HEART_HIT,
    hitH: HEART_HIT,
    bottomPx: HEART_BOTTOM[place],
    oscillate: false,
    offset: 0,
  });
}

function collectHeart(obs, index) {
  const state = minigameState;
  if (!state) return;
  state.obstacles.splice(index, 1);
  obs.el.classList.add('obstacle-game__heart--collected');
  const el = obs.el;
  sceneTimeout(() => el.remove(), 340);
  playHeartSound();
}

// Облачко пыли/искр от лап при отталкивании и приземлении
function spawnDust() {
  const state = minigameState;
  const track = minigameEls.track;
  if (!state || !state.catBase || !track || state.lite) return;

  const cx = state.catBase.left + state.catBase.width * 0.5;
  const foot = state.catBase.bottom - 1;

  // 4 частицы вместо 6 и вставка одним фрагментом: меньше DOM-работы на каждый
  // прыжок/приземление
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 4; i++) {
    const dust = document.createElement('div');
    dust.className = 'mg-dust';
    dust.style.left = (cx + (Math.random() - 0.5) * 34).toFixed(1) + 'px';
    dust.style.bottom = (foot + Math.random() * 8).toFixed(1) + 'px';
    dust.style.setProperty('--dx', ((Math.random() - 0.5) * 74).toFixed(0) + 'px');
    dust.style.setProperty('--dy', (-12 - Math.random() * 26).toFixed(0) + 'px');
    dust.style.animationDelay = (Math.random() * 0.05).toFixed(2) + 's';
    fragment.appendChild(dust);
    sceneTimeout(() => dust.remove(), 700);
  }
  track.appendChild(fragment);
}

// Микро-дрожание трека, когда препятствие прошло вплотную
function triggerNearMiss() {
  const state = minigameState;
  const track = minigameEls.track;
  if (!state || !track) return;
  // На телефоне не трясём весь трек: анимация большого слоя с обрезкой
  // заметно бьёт по кадрам, а эффект всё равно почти не виден
  if (isCoarsePointer()) return;
  if (state.shakeUntil > state.elapsed) return;
  state.shakeUntil = state.elapsed + 0.7;

  // Дрожание через Web Animations: без чтения offsetWidth и лишнего reflow
  track.animate([
    { transform: 'translateX(0)' },
    { transform: 'translateX(-3px)', offset: 0.2 },
    { transform: 'translateX(2px)', offset: 0.45 },
    { transform: 'translateX(-1.5px)', offset: 0.7 },
    { transform: 'translateX(0)' },
  ], { duration: 280, easing: 'ease-out' });
}

// Скрыть оверлей провала и снять обработчик клика
function hideMinigameFail() {
  const fail = document.getElementById('minigameFail');
  const card = document.getElementById('minigameFailCard');
  if (fail) fail.classList.remove('minigame__fail--visible');
  if (card) {
    card.classList.remove('minigame__fail-card--ready', 'minigame__fail-card--impact');
    card.onclick = null;
  }
}

// Вход в фазу провала: цикл и ввод уже остановлены exit-хуком minigame.running
function enterMinigameFailed() {
  if (!minigameState) return;

  // Звук провала — грустное «мяу»
  playCatFailSound();

  // Котик спотыкается и заваливается набок
  const cat = minigameEls.cat;
  if (cat) {
    cat.style.transform = '';
    cat.classList.remove('mg-cat--jump', 'mg-cat--duck');
    cat.classList.add('mg-cat--fall');
  }

  // Центральное сообщение с затемнением; рестарт — мгновенный клик по карточке
  const fail = document.getElementById('minigameFail');
  const card = document.getElementById('minigameFailCard');
  const text = document.getElementById('minigameFailText');
  if (!fail || !card || !text) return;

  text.innerHTML = 'Ой! Кошечка споткнулась 🙀<br>Попробуй ещё раз!';

  card.onclick = () => dispatch('retry');
  requestAnimationFrame(() => fail.classList.add('minigame__fail--visible'));

  // Карточка влетает с ударом, затем переходит в мягкую пульсацию
  card.classList.remove('minigame__fail-card--ready');
  card.classList.add('minigame__fail-card--impact');
  sceneTimeout(() => {
    // Если за это время уже перезапустили забег — скрытую карточку не трогаем
    if (!minigameState || minigameState.running) return;
    card.classList.remove('minigame__fail-card--impact');
    card.classList.add('minigame__fail-card--ready');
  }, 360);
}

// Крупная надпись «ФИНИШ» + конфетти-взрыв на финише мини-игры
function showFinishCelebration() {
  const layer = document.getElementById('minigameLayer');
  if (!layer) return;

  // Аккорд в момент «ФИНИШа» и конфетти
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

  // Все конфетти добавляем одним фрагментом, разлёт — CSS-анимацией.
  // На телефоне меньше: 80 парящих эмодзи — это 80 композитных слоёв
  const lite = !!(minigameState && minigameState.lite);
  const count = lite ? 24 : isCoarsePointer() ? 36 : 80;
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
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

// Вход в фазу празднования финиша (цикл уже остановлен exit-хуком running)
function enterMinigameCelebrating() {
  // Празднование финиша
  showFinishCelebration();

  // Подарок выезжает из точки финиша к центру трека: камера дальше
  // наезжает на него уже по центру экрана, без перекоса сцены к краю
  const goal = minigameEls.goal;
  if (goal && minigameState && minigameState.trackRect) {
    const goalWidth = goal.offsetWidth || 63;
    const centerX = (minigameState.trackRect.width - goalWidth) / 2;
    goal.style.transition = 'transform 1.8s cubic-bezier(0.22, 1, 0.36, 1)';
    goal.style.transform = `translateX(${centerX.toFixed(1)}px)`;
  }

  // +3 с на празднование, затем — плавный переход к письму
  sceneTimeout(() => dispatch('celebrationDone'), 3000);
}

// Переход к письму: наезд на подарок, крышка открывается, тёплый свет
// заливает экран — и из этого света прилетает письмо
function enterMinigameTransitioning() {
  const game = document.querySelector('.obstacle-game');
  const title = document.querySelector('.minigame__title');
  const hint = document.querySelector('.minigame__hint');
  const finishTitle = document.querySelector('.finish-title');
  const gift = document.getElementById('mgGift');

  // Звук перехода целиком: подъём → раскрытие → свет → бумага
  playLetterTransition();
  // Приглушаем музыку мини-игры на время перехода
  duckMusic(3.2);

  // Точка рождения письма — центр подарка (снимаем, пока он на месте)
  let giftStart = null;
  if (minigameEls.goal) {
    const r = minigameEls.goal.getBoundingClientRect();
    giftStart = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  // 0) Прощание: подписи и «ФИНИШ» гаснут, котик уходит — камера ещё стоит
  [title, hint, finishTitle].forEach((el) => {
    if (!el) return;
    el.style.transition = 'opacity 0.6s ease';
    el.style.opacity = '0';
  });

  const cat = minigameEls.cat;
  if (cat) {
    cat.classList.remove('obstacle-game__cat--win');
    cat.classList.add('obstacle-game__cat--exit');
    sceneTimeout(() => cat.remove(), 1200);
  }

  // 1) Медленный наезд на подарок и «дыхание» его свечения
  sceneTimeout(() => {
    if (gift) gift.classList.add('mg-gift--glow');
    if (game && giftStart) {
      const gameRect = game.getBoundingClientRect();
      // Сцена могла быть уменьшена родительским scale(): origin и сам зум
      // пересчитываем, чтобы визуальный наезд был одинаковым на любом экране
      const scale = (minigameState && minigameState.scale) || 1;
      const zoom = Math.min(4, 1.8 / scale);
      // Подарок уже в центре трека (см. enterMinigameCelebrating): origin
      // ставим по нему, а мелкий сдвиг по X центрирует его в окне с точностью
      // до пикселя; по Y кадр остаётся на земле, без пустоты внизу
      const shiftX = (window.innerWidth / 2 - giftStart.x) / scale;
      game.style.transformOrigin =
        `${(giftStart.x - gameRect.left) / scale}px ${(giftStart.y - gameRect.top) / scale}px`;
      game.style.transition = 'transform 2s cubic-bezier(0.45, 0, 0.25, 1)';
      requestAnimationFrame(() => {
        game.style.transform =
          `translate(${shiftX.toFixed(2)}px, 0px) scale(${zoom.toFixed(4)})`;
      });
    }
  }, 900);

  // 2) Крышка медленно поднимается — после паузы-предвкушения
  sceneTimeout(() => {
    if (gift) gift.classList.add('mg-gift--open');
  }, 3600);

  // 3) Искры со всего экрана втягиваются в подарок
  sceneTimeout(() => {
    if (giftStart) spawnGiftInflow(giftStart.x, giftStart.y);
  }, 4400);

  // 4) Тёплый свет заливает экран; под ним убирается мини-игра
  sceneTimeout(() => {
    if (giftStart) spawnGiftBloom(giftStart.x, giftStart.y);
  }, 5000);
  sceneTimeout(() => cleanupMinigame(), 6000);

  // 5) Из света прилетает письмо (когда залив уже погас)
  sceneTimeout(
    () => dispatch('letterIn', { fromLight: true, startPoint: giftStart }),
    6800
  );
}

// Тёплый свет, выливающийся из подарка и заливающий экран
function spawnGiftBloom(x, y) {
  const bloom = document.createElement('div');
  bloom.className = 'gift-bloom';
  bloom.style.left = x + 'px';
  bloom.style.top = y + 'px';
  document.body.appendChild(bloom);
  sceneTimeout(() => bloom.remove(), 3400);
}

// Золотые искры с краёв экрана втягиваются в подарок
function spawnGiftInflow(x, y) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const lite = !!(minigameState && minigameState.lite);
  const count = lite ? 16 : isCoarsePointer() ? 24 : 48;
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < count; i++) {
    const edge = Math.floor(Math.random() * 4);
    let sx;
    let sy;
    if (edge === 0) { sx = Math.random() * w; sy = -20; }
    else if (edge === 1) { sx = w + 20; sy = Math.random() * h; }
    else if (edge === 2) { sx = Math.random() * w; sy = h + 20; }
    else { sx = -20; sy = Math.random() * h; }

    const size = 4 + Math.random() * 6;
    const spark = document.createElement('div');
    spark.className = 'sparkle';
    spark.style.left = sx + 'px';
    spark.style.top = sy + 'px';
    spark.style.width = size + 'px';
    spark.style.height = size + 'px';
    spark.style.zIndex = '2500'; // поверх нарастающего света, чтобы искры было видно

    const gold = Math.random() < 0.7;
    spark.style.color = gold ? '#ffd700' : '#fff2c0';
    spark.style.background = gold ? '#ffd700' : '#fff2c0';

    const duration = 650 + Math.random() * 450;
    requestAnimationFrame(() => {
      spark.style.transition =
        `transform ${duration}ms cubic-bezier(0.5, 0, 0.7, 0.3), opacity ${duration}ms ease`;
      spark.style.transform = `translate(${x - sx}px, ${y - sy}px) scale(0.2)`;
      spark.style.opacity = '0';
    });

    fragment.appendChild(spark);
    sceneTimeout(() => spark.remove(), duration + 300);
  }

  document.body.appendChild(fragment);
}

function resetMinigame() {
  if (!minigameState) return;

  // Остановить текущий RAF
  if (minigameRAF) {
    cancelAnimationFrame(minigameRAF);
    minigameRAF = null;
  }

  // Удалить препятствия, сердечки и пыль из DOM
  const track = document.getElementById('obstacleGameTrack');
  if (track) {
    track.querySelectorAll('.obstacle-game__obstacle, .obstacle-game__heart, .mg-dust')
      .forEach(el => el.remove());
  }

  // Убрать оверлей провала
  hideMinigameFail();

  // Сбросить прогресс-бар
  if (minigameEls.progressFill) minigameEls.progressFill.style.transform = 'scaleX(0)';
  if (minigameEls.progressCat) minigameEls.progressCat.style.transform = 'translate(-50%, -50%)';

  // Сбросить финиш
  if (minigameEls.goal) {
    minigameEls.goal.classList.remove('obstacle-game__goal--visible');
    minigameEls.goal.style.transform = '';
    minigameEls.goal.style.transition = '';
  }

  // Сбросить котика (ретрай бывает только из фазы провала: позы win/exit недостижимы)
  const cat = minigameEls.cat;
  if (cat) {
    cat.style.transform = '';
    cat.classList.remove('mg-cat--jump', 'mg-cat--duck', 'mg-cat--fall');
  }

  // Пересоздать state — заново строим и сценарий, и геометрию.
  // Если лёгкий режим уже включился, ретрай не возвращает декорации обратно.
  const layer = document.getElementById('minigameLayer');
  minigameState = createMinigameState();
  minigameState.lite = !!(layer && layer.classList.contains('minigame-layer--lite'));
  minigameState.trackRect = null;
  minigameState.catBase = null;

  minigameLastTime = performance.now();

  // Запустить новый RAF
  minigameRAF = requestAnimationFrame(gameLoop);
}

// Снять класс лёгкого режима при выходе из сцены — при следующем входе
// замер FPS начнётся заново
function clearMinigameLiteMode() {
  const layer = document.getElementById('minigameLayer');
  if (layer) layer.classList.remove('minigame-layer--lite');
}

function cleanupMinigame() {
  // Остановить RAF
  if (minigameRAF) {
    cancelAnimationFrame(minigameRAF);
    minigameRAF = null;
  }

  // Убрать обработчики ввода
  unbindMinigameControls();

  // Обнулить state
  minigameState = null;

  // Скрыть слой
  const layer = document.getElementById('minigameLayer');
  if (layer) {
    layer.classList.remove('minigame-layer--visible');
  }
  clearMinigameLiteMode();
  setStarsPaused(false);

  // Сбросить наезд камеры, когда слой уже погас (чтобы не было рывка при повторном показе)
  sceneTimeout(() => {
    if (!isScene('minigame')) return;
    const game = document.querySelector('.obstacle-game');
    if (!game) return;
    game.style.transform = '';
    game.style.transformOrigin = '';
    game.style.transition = '';
  }, 1000);
}

// ===== Состояния мини-игры в графе =====
registerState('minigame.running', {
  enter({ from }) {
    if (from === 'minigame.failed') {
      // Повтор после провала: та же сцена, перезапускаем забег
      bindMinigameControls();
      resetMinigame();
      return;
    }
    // Свежий вход (из котиков или отладки)
    setupMinigameScene();
    bindMinigameControls();
    minigameRAF = requestAnimationFrame(gameLoop);
  },
  exit() {
    // Любой выход из забега (провал, победа, отладка) останавливает цикл и ввод
    if (minigameState) minigameState.running = false;
    if (minigameRAF) {
      cancelAnimationFrame(minigameRAF);
      minigameRAF = null;
    }
    unbindMinigameControls();
  },
});

registerState('minigame.failed', {
  enter: enterMinigameFailed,
  exit() {
    const card = document.getElementById('minigameFailCard');
    if (card) card.onclick = null;
  },
});

registerState('minigame.celebrating', {
  enter: enterMinigameCelebrating,
});

registerState('minigame.transitioning', {
  enter: enterMinigameTransitioning,
  exit() {
    // Уход к письму (или сброс отладки): сцена мини-игры должна быть погашена
    cleanupMinigame();
  },
});
