// ===== СЮРПРИЗ-ЦЕПОЧКА =====
function enterSurprise() {
  // Низкий гул и приглушение вальса на пороге перехода
  playCatsTransitionSound();
  duckMusic(0.8);

  // Заголовок задачи гаснет вместе с началом перехода
  const taskIndicator = document.getElementById('taskIndicator');
  if (taskIndicator) {
    taskIndicator.style.transition = 'opacity 0.8s ease';
    taskIndicator.style.opacity = '0';
  }

  const boardElement = document.getElementById('board');
  boardElement.style.pointerEvents = 'none';

  // Этап 0: Драматическая пауза — фигуры замирают, пульсирует свечение
  const pieces = Array.from(boardElement.querySelectorAll('.piece'));
  const boardRect = boardElement.getBoundingClientRect();
  const centerX = boardRect.left + boardRect.width / 2;
  const centerY = boardRect.top + boardRect.height / 2;
  const supernovaStars = []; // звёзды-клетки, которые соберутся в центре и взорвутся

  // Добавляем пульсирующее свечение на фигуры через CSS-класс
  boardElement.classList.add('board--pause');

  // Затемнение-виньетка: края темнеют, доска в центре остаётся яркой
  const dim = document.createElement('div');
  dim.id = 'surpriseDim';
  dim.className = 'surprise-dim';
  document.body.appendChild(dim);
  requestAnimationFrame(() => dim.classList.add('surprise-dim--visible'));

  // Драматическая пауза перед взрывом
  sceneTimeout(() => {
    // Убираем пульсацию паузы
    boardElement.classList.remove('board--pause');

    // Снимаем виньетку
    const surpriseDim = document.getElementById('surpriseDim');
    if (surpriseDim) {
      surpriseDim.classList.remove('surprise-dim--visible');
      sceneTimeout(() => surpriseDim.remove(), 1600);
    }

    // Этап 1: Фигуры сходятся от краёв доски к центру как звёзды (плавно и нежно)
    // Порядок исчезновения: сначала крайние фигуры, последними — центральные
    const pieceData = pieces.map((piece) => {
      const pieceRect = piece.getBoundingClientRect();
      const pieceX = pieceRect.left + pieceRect.width / 2;
      const pieceY = pieceRect.top + pieceRect.height / 2;
      return {
        piece: piece,
        pieceX: pieceX,
        pieceY: pieceY,
        dist: Math.hypot(pieceX - centerX, pieceY - centerY),
      };
    });
    const maxPieceDist = Math.max(...pieceData.map((d) => d.dist), 1);
    // Канвас частиц создаём к первому этапу: искры фигур, звёзды-клетки и
    // взрыв сверхновой рисуются одним слоем вместо сотен DOM-элементов
    ensureSurpriseFx();
    const pieceFxStart = performance.now();

    pieceData.forEach(({ piece, pieceX, pieceY, dist }) => {
      // Направление от фигуры к центру + случайный разброс
      const angle = Math.atan2(centerY - pieceY, centerX - pieceX) + (Math.random() - 0.5) * 0.5;
      const distance = dist + Math.random() * 80;

      const endX = Math.cos(angle) * distance;
      const endY = Math.sin(angle) * distance;
      const rotation = (Math.random() - 0.5) * 720;
      const duration = 3500 + Math.random() * 700;

      // Задержка по удалённости от центра: крайние фигуры исчезают первыми
      const delay = (maxPieceDist - dist) * 1.6;

      piece.style.transition = `transform ${duration}ms cubic-bezier(0.25, 0.1, 0.25, 1), opacity ${duration * 0.8}ms ease`;
      piece.style.transitionDelay = `${delay}ms`;

      // Запуск анимации. Без filter: drop-shadow на летящих фигурах — на слабом
      // GPU это отдельный проход фильтра для каждой из них
      requestAnimationFrame(() => {
        piece.style.transform = `translate(${endX}px, ${endY}px) rotate(${rotation}deg) scale(0.15)`;
        piece.style.opacity = '0';
      });

      // Искры на канвасе, с той же задержкой по удалённости от центра
      emitPieceSparkles(pieceX, pieceY, pieceFxStart + delay);
    });

    // Этап 2: Клетки превращаются в звёзды и сходятся в центр доски,
    // замирая там сгустком — из него вспыхнет сверхновая
    sceneTimeout(() => {
      const cells = Array.from(boardElement.querySelectorAll('.cell'));

      // Порядок исчезновения: сначала крайние клетки, последними — центральные
      const cellData = cells.map((cell) => {
        const cellRect = cell.getBoundingClientRect();
        const cellX = cellRect.left + cellRect.width / 2;
        const cellY = cellRect.top + cellRect.height / 2;
        return {
          cell: cell,
          cellRect: cellRect,
          cellX: cellX,
          cellY: cellY,
          dist: Math.hypot(cellX - centerX, cellY - centerY),
        };
      });
      const maxCellDist = Math.max(...cellData.map((d) => d.dist), 1);
      const fx = ensureSurpriseFx();
      const cellFxStart = performance.now();

      cellData.forEach(({ cell, cellRect, cellX, cellY, dist }, i) => {
        // Точка сбора — центр доски с небольшим разбросом (абсолютные экранные
        // координаты: x0/y0 — клетка, gx/gy — сгусток в центре)
        const gatherX = centerX + (Math.random() - 0.5) * 40;
        const gatherY = centerY + (Math.random() - 0.5) * 40;

        // Два рукава будущей спирали: угол храним до взрыва (звезда — круг,
        // поэтому при сборе он не виден, зато готов к разлёту)
        const angle0 = (i % 2) * Math.PI + (Math.random() - 0.5) * 0.6;

        // Задержка по удалённости от центра: крайние клетки исчезают первыми
        const delay = (maxCellDist - dist) * 0.7 + Math.random() * 100;

        // Звезда-клетка живёт на канвасе: появляется на месте клетки, сходится
        // к центру и ждёт там вспышку сверхновой
        const star = {
          kind: 'star',
          appearStart: cellFxStart,
          convStart: cellFxStart + 500 + delay,
          convDur: 1000 + Math.random() * 300,
          x0: cellX,
          y0: cellY,
          gx: gatherX,
          gy: gatherY,
          size: Math.max(cellRect.width, cellRect.height),
          angle0: angle0,
          burst: null,
        };
        fx.particles.push(star);
        supernovaStars.push(star);

        // Скрываем оригинальную клетку вслед за её звездой
        sceneTimeout(() => {
          cell.style.transition = 'opacity 0.5s ease';
          cell.style.opacity = '0';
        }, 500 + delay);
      });

      // Доска плавно растворяется
      sceneTimeout(() => {
        boardElement.style.transition = 'opacity 1.2s ease';
        boardElement.style.opacity = '0';
      }, 900);
    }, 2600);

    // Этап 3: игровая область гаснет, за 0.5 с до взрыва проявляется небо
    sceneTimeout(() => {
      const gameArea = document.querySelector('.game-area');
      gameArea.style.transition = 'opacity 1s ease';
      gameArea.style.opacity = '0';
      gameArea.style.pointerEvents = 'none';

      sceneTimeout(() => {
        showStarrySky();
        // Тема котиков входит уже на звёздном небе — убираем «дыру» тишины
        setTheme('cats');
      }, 600);
    }, 3600);

    // Этап 4: сверхновая — вспышка, ударная волна, бум и спиральный разлёт
    sceneTimeout(() => {
      spawnSupernova(centerX, centerY, supernovaStars);
    }, 4800);

    // Этап 5: переход к сборке котиков на проявившемся небе
    sceneTimeout(() => {
      dispatch('catsReady');
    }, 7500);
  }, 1800); // сокращённая драматическая пауза
}

// ===== Создание искр-частиц =====
function createSparkles(x, y) {
  const colors = ['#ffd700', '#fff', '#ffec8b', '#ff6b9d', '#00d4ff', '#a8e6ff'];
  const count = isSurpriseCoarse() ? 6 : 8;

  for (let i = 0; i < count; i++) {
    const spark = document.createElement('div');
    const size = 4 + Math.random() * 6;
    spark.className = 'sparkle';
    spark.style.left = x + 'px';
    spark.style.top = y + 'px';
    spark.style.width = size + 'px';
    spark.style.height = size + 'px';
    spark.style.background = colors[Math.floor(Math.random() * colors.length)];
    document.body.appendChild(spark);

    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const distance = 40 + Math.random() * 80;
    const endX = Math.cos(angle) * distance;
    const endY = Math.sin(angle) * distance;

    requestAnimationFrame(() => {
      spark.style.transition = 'transform 1s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity 1s ease';
      spark.style.transform = `translate(${endX}px, ${endY}px) scale(0)`;
      spark.style.opacity = '0';
    });

    sceneTimeout(() => spark.remove(), 1200);
  }
}

// ===== Канвас частиц сюрприза =====
// Раньше искры фигур, 64 звезды-клетки и 180 искр взрыва были отдельными
// DOM-элементами с box-shadow: на телефоне это сотни композитных слоёв и
// рывки на вспышке. Теперь всё рисует один <canvas>.
let surpriseFx = null;

function isSurpriseCoarse() {
  return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}

function surpriseRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function makeGlowSprite(stops, size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([pos, color]) => grad.addColorStop(pos, color));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function createSurpriseSprites() {
  const sprites = {
    star: makeGlowSprite([
      [0, 'rgba(255,255,255,1)'],
      [0.12, 'rgba(255,255,255,1)'],
      [0.34, 'rgba(255,215,0,0.88)'],
      [0.58, 'rgba(255,215,0,0.22)'],
      [1, 'rgba(255,215,0,0)'],
    ], 96),
    flash: makeGlowSprite([
      [0, 'rgba(255,255,255,1)'],
      [0.18, 'rgba(255,255,255,1)'],
      [0.38, 'rgba(255,248,205,0.98)'],
      [0.60, 'rgba(255,215,0,0.62)'],
      [0.80, 'rgba(255,205,60,0.18)'],
      [1, 'rgba(255,205,60,0)'],
    ], 128),
    colors: {},
  };
  const colors = {
    gold: '#ffd700',
    white: '#ffffff',
    amber: '#ffec8b',
    pink: '#ff6b9d',
    cyan: '#00d4ff',
    ice: '#a8e6ff',
    cream: '#fff2c0',
  };
  Object.entries(colors).forEach(([name, hex]) => {
    sprites.colors[name] = makeGlowSprite([
      [0, surpriseRgba(hex, 1)],
      [0.16, surpriseRgba(hex, 1)],
      [0.3, surpriseRgba(hex, 0.5)],
      [0.52, surpriseRgba(hex, 0.14)],
      [1, surpriseRgba(hex, 0)],
    ], 64);
  });
  return sprites;
}

function ensureSurpriseFx() {
  if (surpriseFx) return surpriseFx;
  const canvas = document.createElement('canvas');
  canvas.id = 'surpriseFxCanvas';
  canvas.className = 'surprise-fx';
  const coarse = isSurpriseCoarse();
  // На телефоне 1× достаточно: канвас — только мягкое свечение, зато
  // загружаемая текстура вчетверо меньше, чем при devicePixelRatio 2
  const dpr = coarse ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const fx = {
    canvas: canvas,
    ctx: ctx,
    width: width,
    height: height,
    particles: [],
    burstAt: 0,
    rafId: 0,
    dirty: false,
    sprites: createSurpriseSprites(),
  };
  surpriseFx = fx;
  fx.rafId = requestAnimationFrame(surpriseFxLoop);
  return fx;
}

function cleanupSurpriseFx() {
  const fx = surpriseFx;
  if (!fx) return;
  surpriseFx = null;
  if (fx.rafId) cancelAnimationFrame(fx.rafId);
  if (fx.canvas && fx.canvas.parentNode) fx.canvas.remove();
}

function emitPieceSparkles(x, y, startAt) {
  const fx = ensureSurpriseFx();
  if (!fx) return;
  const count = isSurpriseCoarse() ? 6 : 8;
  const names = ['gold', 'white', 'amber', 'pink', 'cyan', 'ice'];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    fx.particles.push({
      kind: 'spark',
      sheet: 'piece',
      start: startAt,
      dur: 1000,
      x: x,
      y: y,
      angle: angle,
      dist: 40 + Math.random() * 80,
      size: 4 + Math.random() * 6,
      sprite: fx.sprites.colors[names[Math.floor(Math.random() * names.length)]],
    });
  }
}

function drawSurpriseSprite(ctx, sprite, x, y, diameter, alpha) {
  if (alpha <= 0.01) return;
  ctx.globalAlpha = alpha > 1 ? 1 : alpha;
  const r = diameter / 2;
  ctx.drawImage(sprite, x - r, y - r, diameter, diameter);
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function drawSurpriseParticle(ctx, p, now, fx) {
  if (p.kind === 'spark') {
    if (now < p.start) return;
    const t = Math.min(1, (now - p.start) / p.dur);
    const burst = p.sheet === 'burst';
    // У взрыва быстрый старт с торможением (как cubic-bezier(.12,.22,.25,1)),
    // у искр фигур — мягкое затухание
    const e = burst ? easeOutCubic(t) : 1 - Math.pow(1 - t, 2);
    const a = p.angle * e;
    const r = p.dist * e;
    const x = p.x + Math.cos(a) * r;
    const y = p.y + Math.sin(a) * r;
    const alpha = burst ? (t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5) : 1 - t;
    const scale = burst ? 1 - 0.7 * e : Math.max(0.05, 1 - e);
    drawSurpriseSprite(ctx, p.sprite, x, y, (p.size * 1.3 + 18) * scale, alpha);
    return;
  }

  if (p.kind === 'star') {
    let x = p.x0;
    let y = p.y0;
    let scale;
    let alpha = 1;
    if (p.burst && now >= p.burst.start) {
      const t = Math.min(1, (now - p.burst.start) / p.burst.dur);
      const e = easeOutCubic(t);
      const a = p.burst.angle1 * e;
      const r = p.burst.radius * e;
      x = p.gx + Math.cos(a) * r;
      y = p.gy + Math.sin(a) * r;
      scale = 0.5 + 0.5 * e;
      alpha = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
    } else {
      const appear = Math.min(1, Math.max(0, (now - p.appearStart) / 500));
      if (appear <= 0) return;
      alpha = appear;
      if (now < p.convStart) {
        scale = 1.2 * easeOutCubic(appear);
      } else {
        const c = Math.min(1, (now - p.convStart) / p.convDur);
        const e = easeInOutQuad(c);
        x = p.x0 + (p.gx - p.x0) * e;
        y = p.y0 + (p.gy - p.y0) * e;
        scale = 1.2 + (0.5 - 1.2) * e;
      }
    }
    drawSurpriseSprite(ctx, fx.sprites.star, x, y, p.size * scale * 1.05, alpha);
    return;
  }

  if (p.kind === 'flash') {
    const t = (now - p.start) / p.dur;
    if (t < 0 || t > 1) return;
    const scale = 0.2 + 25.8 * t;
    let alpha;
    if (t < 0.1) alpha = t / 0.1;
    else if (t < 0.32) alpha = 1 - 0.05 * ((t - 0.1) / 0.22);
    else alpha = 0.95 * (1 - (t - 0.32) / 0.68);
    drawSurpriseSprite(ctx, fx.sprites.flash, p.x, p.y, 64 * scale, alpha);
    return;
  }

  if (p.kind === 'ring') {
    const t = (now - p.start) / p.dur;
    if (t < 0 || t > 1) return;
    const scale = 0.2 + 11.8 * easeOutCubic(t);
    const radius = 40 * scale;
    const alpha = 1 - t;
    // Мягкое золотое гало + яркое белое кольцо (несколько обводок вместо
    // CSS box-shadow, который нельзя нарисовать на канвасе без blur)
    const glowBands = [
      [10, '#ffd700', 0.08],
      [5, '#ffe8a0', 0.18],
    ];
    for (const [width, color, a] of glowBands) {
      ctx.globalAlpha = alpha * a;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, width * scale);
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.lineWidth = Math.max(1, 3 * scale);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function surpriseFxLoop(now) {
  const fx = surpriseFx;
  if (!fx) return;
  const parts = fx.particles;

  // Убираем отработавшие частицы
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (p.kind === 'star') {
      if (p.burst && now > p.burst.start + p.burst.dur) parts.splice(i, 1);
    } else if (now > p.start + p.dur) {
      parts.splice(i, 1);
    }
  }

  const active = parts.length > 0;
  // После взрыва и пустого списка канвас больше не нужен
  if (!active && fx.burstAt) {
    cleanupSurpriseFx();
    return;
  }

  if (!active && !fx.dirty) {
    fx.rafId = requestAnimationFrame(surpriseFxLoop);
    return;
  }

  const ctx = fx.ctx;
  ctx.clearRect(0, 0, fx.width, fx.height);
  fx.dirty = active;
  if (active) {
    ctx.globalCompositeOperation = 'lighter';
    // Сначала вспышка и кольцо, затем звёзды и искры
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.kind === 'flash' || p.kind === 'ring') drawSurpriseParticle(ctx, p, now, fx);
    }
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.kind === 'star') drawSurpriseParticle(ctx, p, now, fx);
    }
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.kind === 'spark') drawSurpriseParticle(ctx, p, now, fx);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  fx.rafId = requestAnimationFrame(surpriseFxLoop);
}

// Разлёт: 64 бывшие клетки и рой искр уходят двумя спиральными рукавами.
// Всё рисуется на канвасе (см. surpriseFx) — один слой вместо сотен DOM-узлов.
function spawnSupernova(x, y, stars) {
  playSupernovaSound();

  const fx = ensureSurpriseFx();
  if (!fx) return;

  const now = performance.now();
  fx.burstAt = now;
  const halfDiag = Math.hypot(window.innerWidth, window.innerHeight) / 2;

  // Звёзды-клетки: от точки сбора наружу по спирали
  stars.forEach((star) => {
    star.burst = {
      start: now,
      dur: 1800 + Math.random() * 600,
      angle1: star.angle0 + 1.1 + Math.random() * 0.9,
      radius: (0.55 + Math.random() * 0.7) * halfDiag,
    };
  });

  fx.particles.push({ kind: 'flash', start: now, dur: 950, x: x, y: y });
  fx.particles.push({ kind: 'ring', start: now, dur: 1100, x: x, y: y });

  // Мелкие искры — тот же спиральный рисунок; на телефоне меньше вдвое
  const sparkCount = isSurpriseCoarse() ? 90 : 180;
  for (let i = 0; i < sparkCount; i++) {
    const gold = Math.random() < 0.7;
    fx.particles.push({
      kind: 'spark',
      sheet: 'burst',
      start: now,
      dur: 1200 + Math.random() * 900,
      x: x,
      y: y,
      angle: (i % 2) * Math.PI + (Math.random() - 0.5) * 0.8 + 1 + Math.random(),
      dist: (0.4 + Math.random() * 0.8) * halfDiag,
      size: 3 + Math.random() * 6,
      sprite: fx.sprites.colors[gold ? 'gold' : 'white'],
    });
  }

  // На время взрыва останавливаем мерцание неба — меньше слоёв поверх канваса
  const sky = document.getElementById('sky');
  if (sky) sky.classList.add('sky--paused');
}

// KOT: кольцо-ударная волна в точке приземления котика
function spawnCatRing(x, y) {
  const size = 90;
  const ring = document.createElement('div');
  ring.className = 'cat-ring';
  ring.style.left = (x - size / 2) + 'px';
  ring.style.top = (y - size / 2) + 'px';
  ring.style.width = size + 'px';
  ring.style.height = size + 'px';
  document.body.appendChild(ring);
  sceneTimeout(() => ring.remove(), 800);
}

// ===== Звёздное небо =====
// Поле звёзд: три SVG-слоя (статичная основа + два мерцающих) вместо 48
// DOM-звёзд, каждая из которых была отдельным композитным слоем. SVG
// растеризуется один раз; background-size: cover не искажает круги при
// повороте экрана.
function skySvgData(width, height, stars) {
  // Один радиальный градиент на весь слой: яркое ядро + мягкое свечение,
  // как у прежних звёзд с box-shadow, но без отдельных DOM-слоёв
  const defs = '<defs><radialGradient id="sg">' +
    '<stop offset="0" stop-color="#fff" stop-opacity="1"/>' +
    '<stop offset="0.22" stop-color="#fff" stop-opacity="0.9"/>' +
    '<stop offset="0.45" stop-color="#fff" stop-opacity="0.28"/>' +
    '<stop offset="1" stop-color="#fff" stop-opacity="0"/>' +
    '</radialGradient></defs>';
  const circles = stars.map((s) =>
    `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${(s.r * 3).toFixed(2)}" fill="url(#sg)" opacity="${s.a.toFixed(2)}"/>`
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${defs}${circles}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function buildSkyStarLayers() {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const count = Math.min(140, Math.max(48, Math.round((width * height) / 4200)));
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.6 + Math.random() * 1.5,
      a: 0.35 + Math.random() * 0.6,
      group: i % 3, // 0 — основа, 1/2 — мерцающие подмножества
    });
  }
  const baseStars = stars.map((s) => ({ x: s.x, y: s.y, r: s.r, a: s.a * 0.7 }));
  const twinkleA = stars.filter((s) => s.group === 1).map((s) => ({ x: s.x, y: s.y, r: s.r * 1.15, a: Math.min(1, s.a + 0.15) }));
  const twinkleB = stars.filter((s) => s.group === 2).map((s) => ({ x: s.x, y: s.y, r: s.r * 1.1, a: Math.min(1, s.a + 0.12) }));
  return {
    base: skySvgData(width, height, baseStars),
    a: skySvgData(width, height, twinkleA),
    b: skySvgData(width, height, twinkleB),
  };
}

function showStarrySky() {
  const sky = document.getElementById('sky');
  const starsContainer = document.getElementById('skyStars');
  if (!sky || !starsContainer) return;

  // Небо могло быть скрыто мини-игрой/письмом — возвращаем его в отрисовку
  sky.classList.remove('sky--hidden');

  // Идемпотентность: поле строится один раз
  if (!starsContainer.dataset.built) {
    const layers = buildSkyStarLayers();
    starsContainer.style.backgroundImage = layers.base;
    starsContainer.innerHTML =
      '<div class="sky__twinkle sky__twinkle--a"></div>' +
      '<div class="sky__twinkle sky__twinkle--b"></div>';
    const twinkles = starsContainer.children;
    twinkles[0].style.backgroundImage = layers.a;
    twinkles[1].style.backgroundImage = layers.b;
    starsContainer.dataset.built = '1';
  }

  sky.classList.add('sky--visible');

  // Непрозрачное небо закрывает звёздный фон body — не крутим его twinkle
  setStarsPaused(true);
}

// Общая разметка CSS-котика — используется в сцене котиков и в мини-игре
function catArtMarkup() {
  return `
    <div class="cat__body">
      <div class="cat__head">
        <div class="cat__ear cat__ear--left"><div class="cat__ear-inner"></div></div>
        <div class="cat__ear cat__ear--right"><div class="cat__ear-inner"></div></div>
        <div class="cat__eye cat__eye--left"></div>
        <div class="cat__eye cat__eye--right"></div>
        <div class="cat__nose"></div>
        <div class="cat__mouth"></div>
        <div class="cat__whiskers cat__whiskers--left"></div>
        <div class="cat__whiskers cat__whiskers--right"></div>
      </div>
      <div class="cat__paws">
        <div class="cat__paw cat__paw--left"></div>
        <div class="cat__paw cat__paw--right"></div>
      </div>
      <div class="cat__tail"></div>
    </div>
  `;
}

// ===== Слой 1: Котики со сборкой из звёзд =====
// Рантайм сцены котиков живёт от входа в cats.assembling до выхода из сцены
let catsRuntime = null;

function enterCatsAssembling() {
  setTheme('cats');
  const layer = document.getElementById('catsLayer');

  // Котики идут на фоне звёздного неба — анимация звёзд активна
  const sky = document.getElementById('sky');
  if (sky) {
    sky.classList.remove('sky--paused');
    sky.classList.remove('sky--hidden');
  }
  // Непрозрачное небо закрывает звёздный фон body — не крутим его twinkle
  setStarsPaused(true);

  // Лейаут с контейнером для звёзд сборки
  layer.innerHTML = `
    <div class="cats-stage" id="catsStage">
      <h1 class="cats-layer__greeting"><span class="cats-layer__greeting-shimmer">С Днем Рождения, Катюшенька!</span> 🎂</h1>
      <div class="cats-row" id="catsRow"></div>
      <button class="btn-more" id="btnMore">
        <span class="btn-more__icon">🐱</span>
        Хочу ещё!
      </button>
      <div class="star-assembly" id="starAssembly"></div>
    </div>
    <div class="cat-dialog" id="catDialog">
      <div class="cat-dialog__content">
        <p class="cat-dialog__text" id="catDialogText"></p>
      </div>
    </div>
  `;

  layer.classList.add('cats-layer--visible');

  // Счётчик просмотренных котиков
  const viewedCats = new Set();
  const totalCats = 3;

  // Данные котиков
  const cats = [
    {
      color: 'orange',
      flowers: '🌹🌹🌹🌹🌹🌹🌹',
      tooltip: 'Мур~',
      dialog: 'Рядом с тобой даже вредный рыжий кот становится самым ласковым на свете',
      pos: 1,
    },
    {
      color: 'grey',
      flowers: '🌷🌷🌷🌷🌷🌷🌷',
      tooltip: 'Мрр…',
      dialog: 'В тебе столько света, что даже я, старый кот, мурлычу без повода',
      pos: 2,
    },
    {
      color: 'pink',
      flowers: '🌺🌺🌺🌺🌺🌺🌺',
      tooltip: 'Мяу!',
      dialog: 'Желаю, чтобы желания сбывались быстрее, чем я сметаю сметану со стола!',
      pos: 3,
    },
  ];

  // Разная высота «мур» у трёх котиков
  const MEOW_PITCH = { orange: 300, grey: 350, pink: 415 };

  const catsRow = document.getElementById('catsRow');
  const assemblyContainer = document.getElementById('starAssembly');
  const catDialog = document.getElementById('catDialog');
  const catDialogText = document.getElementById('catDialogText');
  let catDialogTimer = null;

  // Поздравление показываем, когда появился последний котик
  const greetingEl = document.querySelector('.cats-layer__greeting');
  let greetingTimer = null;

  // Функция показа центральной карточки с пожеланием
  function showBottomSheet(message) {
    catDialogText.textContent = message;
    catDialog.classList.add('cat-dialog--visible');

    // Авто-скрытие через ~6 секунд
    clearTimeout(catDialogTimer);
    catDialogTimer = sceneTimeout(hideBottomSheet, 6000);
  }

  // Скрытие карточки
  function hideBottomSheet() {
    clearTimeout(catDialogTimer);
    catDialogTimer = null;
    catDialog.classList.remove('cat-dialog--visible');
  }

  // Закрытие по клику на затемнённый фон
  catDialog.addEventListener('click', (e) => {
    if (e.target === catDialog) {
      hideBottomSheet();
    }
  });

  // Поздравление: пауза ~2 с после появления последнего котика, затем сияние
  function scheduleGreeting() {
    greetingTimer = sceneTimeout(() => {
      greetingTimer = null;
      if (greetingEl) greetingEl.classList.add('cats-layer__greeting--visible');
      // Праздничный перезвон вместе с появлением поздравления
      playGreetingChime();
    }, 2000);
  }

  // Проверка — все ли котики просмотрены
  function checkAllCatsViewed() {
    if (viewedCats.size < totalCats) return;

    // Если приветствие ещё не успело появиться — отменяем его
    clearTimeout(greetingTimer);
    greetingTimer = null;

    const btn = document.getElementById('btnMore');

    // Поздравление гаснет, затем появляется кнопка
    sceneTimeout(() => {
      if (greetingEl) greetingEl.classList.remove('cats-layer__greeting--visible');
      sceneTimeout(() => btn.classList.add('btn-more--visible'), 900);
    }, 600);
  }

  // Создаём невидимые элементы котиков (будут появляться после сборки)
  const catElements = [];
  cats.forEach((cat, index) => {
    const catEl = document.createElement('div');
    catEl.classList.add('cat', `cat--${cat.color}`, `cat--pos-${cat.pos}`);
    catEl.style.opacity = '0';
    catEl.style.visibility = 'hidden';
    catEl.innerHTML = `
      <div class="cat__tooltip">${cat.tooltip}</div>
      ${catArtMarkup()}
      <div class="cat__flowers">${cat.flowers}</div>
    `;

    // Клик по котику — событие графа; ссылку на элемент кладём в данные котика
    cat.el = catEl;
    catEl.addEventListener('click', () => dispatch('catClick', cat));

    catsRow.appendChild(catEl);
    catElements.push(catEl);
  });

  // Рантайм для действий графа (catClick) и входа в интерактивную фазу
  catsRuntime = {
    viewedCats,
    meowPitch: MEOW_PITCH,
    showBottomSheet,
    checkAllCatsViewed,
    scheduleGreeting,
  };

  // Этап 4: Звёзды собираются в котиков
  // Получаем позиции будущих котиков (после небольшой задержки для рендера)
  sceneTimeout(() => {
    const catPositions = catElements.map((catEl) => {
      const rect = catEl.getBoundingClientRect();
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
    });

    // Для каждого котика создаём звёзды, которые слетаются к нему
    catPositions.forEach((targetPos, catIndex) => {
      // Задержка между сборкой котиков
      sceneTimeout(() => {
        const starCount = 14 + Math.floor(Math.random() * 6);
        const fragment = document.createDocumentFragment();

        for (let i = 0; i < starCount; i++) {
          const star = document.createElement('div');
          star.classList.add('assembly-star');

          // Начальная позиция — случайная на экране (из неба)
          const startX = Math.random() * window.innerWidth;
          const startY = Math.random() * window.innerHeight * 0.7;
          const endX = targetPos.x + (Math.random() - 0.5) * 30;
          const endY = targetPos.y + (Math.random() - 0.5) * 30;

          star.style.left = startX + 'px';
          star.style.top = startY + 'px';
          star.style.width = (3 + Math.random() * 4) + 'px';
          star.style.height = star.style.width;
          // Смещение к котику анимируется силами CSS
          star.style.setProperty('--dx', (endX - startX) + 'px');
          star.style.setProperty('--dy', (endY - startY) + 'px');
          star.style.animationDuration = (1500 + Math.random() * 800) + 'ms';
          star.style.animationDelay = (Math.random() * 400) + 'ms';
          star.addEventListener('animationend', () => star.remove(), { once: true });

          fragment.appendChild(star);
        }

        assemblyContainer.appendChild(fragment);

        // После того как звёзды полностью собрались и исчезли — показываем котика
        // Звёзды: delay(до 400) + duration(1500-2300) + финальная пауза(500) ≈ 2400-3200ms
        sceneTimeout(() => {
          const catEl = catElements[catIndex];
          catEl.style.visibility = 'visible';
          catEl.style.opacity = '1';

          // KOT: прыжок из звезды — приземление с отскоком
          catEl.classList.add('cat--landing');
          catEl.addEventListener('animationend', function onLand(e) {
            if (e.target !== catEl) return;
            catEl.classList.remove('cat--landing');
            catEl.removeEventListener('animationend', onLand);
          });

          // Звук приземления и ударная волна
          playCatLandSound();
          spawnCatRing(targetPos.x, targetPos.y);

          // Вспышка при появлении
          const flash = document.createElement('div');
          flash.className = 'cat-flash';
          flash.style.left = (targetPos.x - 80) + 'px';
          flash.style.top = (targetPos.y - 80) + 'px';
          document.body.appendChild(flash);
          requestAnimationFrame(() => {
            flash.style.transition = 'transform 0.8s ease-out, opacity 0.8s ease-out';
            flash.style.transform = 'scale(3.5)';
            flash.style.opacity = '0';
          });
          sceneTimeout(() => flash.remove(), 900);

          // Искры-частицы вокруг котика (двойной залп)
          createSparkles(targetPos.x, targetPos.y);
          sceneTimeout(() => createSparkles(targetPos.x, targetPos.y), 80);

          // Последний котик появился — граф переводит сцену в интерактивную фазу
          if (catIndex === cats.length - 1) {
            dispatch('catsShown');
          }
        }, 2800); // Ждём пока все звёзды завершат анимацию и исчезнут
      }, catIndex * 1400); // Интервал между котиками
    });
  }, 300);

  // Кнопка «Хочу ещё!» — ведёт к мини-игре; повторный клик отсечёт фаза
  document.getElementById('btnMore').addEventListener('click', () => dispatch('catsDone'));
}

// Клик по котику (событие catClick): «мур», пожелание, сердечки, счётчик
defineAction('catClick', (cat) => {
  const runtime = catsRuntime;
  if (!runtime || !cat || !cat.el) return;

  // «Мур» своей высоты — при каждом клике
  playCatMeowSound(runtime.meowPitch[cat.color] || 350);
  // Показываем пожелание в нижней плашке
  runtime.showBottomSheet(cat.dialog);
  createHeartBurst(cat.el);

  // Отмечаем котика как просмотренного
  runtime.viewedCats.add(cat.pos);
  runtime.checkAllCatsViewed();
});

// Интерактивная фаза: все котики на месте, запускаем таймер приветствия
function enterCatsInteracting() {
  if (catsRuntime) catsRuntime.scheduleGreeting();
}

// Кнопка «Хочу ещё!» нажата: гасим слой и через паузу показываем мини-игру
function enterCatsLeaving() {
  // Тема котиков уходит за 0.5 с; тема мини-игры войдёт сразу с началом бега
  duckMusic(0.5);
  const layer = document.getElementById('catsLayer');
  if (layer) layer.classList.remove('cats-layer--visible');
  // Ждём полного затухания котиков (0.9 с), затем переходим к мини-игре
  sceneTimeout(() => dispatch('minigameStart'), 900);
}

// Уход из сцены котиков: чистим её DOM и элементы, добавленные напрямую в body
function exitCatsState(ctx) {
  if (sceneOf(ctx.to) === 'cats') return; // остаёмся внутри сцены котиков
  catsRuntime = null;
  const layer = document.getElementById('catsLayer');
  if (layer) layer.innerHTML = '';
  document.querySelectorAll('.cat-flash, .cat-ring, .heart-burst').forEach((el) => el.remove());
}

// ===== Состояния сцен в графе =====
registerState('surprise.playing', {
  enter: enterSurprise,
  exit(ctx) {
    if (sceneOf(ctx.to) === 'surprise') return;
    // Таймеры уборки частиц отменяются сценой — убираем остатки сразу
    cleanupSurpriseFx();
    document.querySelectorAll('#surpriseDim, .sparkle').forEach((el) => el.remove());
    const boardElement = document.getElementById('board');
    if (boardElement) boardElement.classList.remove('board--pause');
  },
});

registerState('cats.assembling', {
  enter: enterCatsAssembling,
  exit: exitCatsState,
});
registerState('cats.interacting', {
  enter: enterCatsInteracting,
  exit: exitCatsState,
});
registerState('cats.leaving', {
  enter: enterCatsLeaving,
  exit: exitCatsState,
});

// ===== Взрыв сердечек при клике на котика =====
function createHeartBurst(element) {
  const rect = element.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top;

  const hearts = ['❤️', '🧡', '💛', '💖', '💕'];

  for (let i = 0; i < 8; i++) {
    const heart = document.createElement('div');
    heart.textContent = hearts[Math.floor(Math.random() * hearts.length)];
    heart.className = 'heart-burst';
    heart.style.left = centerX + 'px';
    heart.style.top = centerY + 'px';
    document.body.appendChild(heart);

    sceneTimeout(() => {
      const angle = (i / 8) * Math.PI * 2;
      const distance = 60 + Math.random() * 40;
      heart.style.transform = `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px) scale(0)`;
      heart.style.opacity = '0';
    }, 10);

    sceneTimeout(() => heart.remove(), 900);
  }
}
