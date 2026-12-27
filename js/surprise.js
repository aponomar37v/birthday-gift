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
  pieces.forEach((piece) => {
    piece.style.transition = 'filter 0.8s ease';
  });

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

      // Запуск анимации
      requestAnimationFrame(() => {
        piece.style.transform = `translate(${endX}px, ${endY}px) rotate(${rotation}deg) scale(0.15)`;
        piece.style.opacity = '0';
        piece.style.filter = `drop-shadow(0 0 20px rgba(255, 255, 255, 0.9)) drop-shadow(0 0 40px rgba(200, 200, 255, 0.6))`;
      });

      // Создаём искры с задержкой
      sceneTimeout(() => createSparkles(pieceX, pieceY), delay);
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

      cellData.forEach(({ cell, cellRect, cellX, cellY, dist }, i) => {
        // Смещение к центру доски — звёзды сходятся в центр
        const toCenterX = centerX - cellX + (Math.random() - 0.5) * 40;
        const toCenterY = centerY - cellY + (Math.random() - 0.5) * 40;

        // Два рукава будущей спирали. Угол задаём уже сейчас: звезда — круг,
        // поэтому доворот при сборе незаметен, зато к взрыву угол готов
        const angle0 = (i % 2) * Math.PI + (Math.random() - 0.5) * 0.6;

        // Плавное появление звезды
        const star = document.createElement('div');
        const size = Math.max(cellRect.width, cellRect.height);
        star.className = 'cell-star';
        star.style.left = (cellX - size / 2) + 'px';
        star.style.top = (cellY - size / 2) + 'px';
        star.style.width = size + 'px';
        star.style.height = size + 'px';
        document.body.appendChild(star);

        supernovaStars.push({
          el: star,
          toCenterX: toCenterX,
          toCenterY: toCenterY,
          angle0: angle0,
        });

        // Задержка по удалённости от центра: крайние клетки исчезают первыми
        const delay = (maxCellDist - dist) * 0.7 + Math.random() * 100;

        // Сначала звезда проявляется на месте клетки
        requestAnimationFrame(() => {
          star.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
          star.style.opacity = '1';
          star.style.transform =
            `translate(0px, 0px) rotate(${angle0}rad) translateX(0px) scale(1.2)`;
        });

        // Потом сходится к центру и замирает там (не гаснет)
        sceneTimeout(() => {
          const duration = 1000 + Math.random() * 300;
          star.style.transition = `transform ${duration}ms cubic-bezier(0.3, 0.05, 0.35, 1)`;
          star.style.transitionDelay = `${delay}ms`;
          star.style.transform =
            `translate(${toCenterX}px, ${toCenterY}px) rotate(${angle0}rad) translateX(0px) scale(0.5)`;
        }, 500);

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

  for (let i = 0; i < 8; i++) {
    const spark = document.createElement('div');
    const size = 4 + Math.random() * 6;
    spark.className = 'sparkle';
    spark.style.left = x + 'px';
    spark.style.top = y + 'px';
    spark.style.width = size + 'px';
    spark.style.height = size + 'px';
    spark.style.background = colors[Math.floor(Math.random() * colors.length)];
    document.body.appendChild(spark);

    const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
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

// ===== Сверхновая: вспышка, ударная волна и спиральный разлёт =====

// Яркая вспышка в точке взрыва
function spawnSupernovaFlash(x, y) {
  const flash = document.createElement('div');
  flash.className = 'supernova-flash';
  flash.style.left = x + 'px';
  flash.style.top = y + 'px';
  document.body.appendChild(flash);
  sceneTimeout(() => flash.remove(), 1200);
}

// Расходящееся кольцо-ударная волна
function spawnSupernovaRing(x, y) {
  const ring = document.createElement('div');
  ring.className = 'supernova-ring';
  ring.style.left = x + 'px';
  ring.style.top = y + 'px';
  document.body.appendChild(ring);
  sceneTimeout(() => ring.remove(), 1400);
}

// Разлёт: 64 бывшие клетки и рой искр уходят двумя спиральными рукавами.
// Спираль получается интерполяцией rotate(θ) и translateX(R) в одном transform.
function spawnSupernova(x, y, stars) {
  playSupernovaSound();

  spawnSupernovaFlash(x, y);
  spawnSupernovaRing(x, y);

  const halfDiag = Math.hypot(window.innerWidth, window.innerHeight) / 2;

  // Звёзды-клетки: продолжаем их transform от центра наружу
  stars.forEach((item) => {
    const el = item.el;
    const angle1 = item.angle0 + 1.1 + Math.random() * 0.9; // закрутка по часовой
    const radius = (0.55 + Math.random() * 0.7) * halfDiag;
    const duration = 1800 + Math.random() * 600;

    el.classList.add('cell-star--burst');
    el.style.transition =
      `transform ${duration}ms cubic-bezier(0.12, 0.22, 0.25, 1), ` +
      `opacity ${Math.round(duration * 0.45)}ms ease ${Math.round(duration * 0.55)}ms`;
    el.style.transform =
      `translate(${item.toCenterX}px, ${item.toCenterY}px) ` +
      `rotate(${angle1}rad) translateX(${radius}px) scale(1)`;
    el.style.opacity = '0';

    sceneTimeout(() => el.remove(), duration + 300);
  });

  // Мелкие искры — тот же спиральный рисунок, одним фрагментом
  const fragment = document.createDocumentFragment();

  for (let i = 0; i < 180; i++) {
    const angle1 = (i % 2) * Math.PI + (Math.random() - 0.5) * 0.8 + 1 + Math.random();
    const radius = (0.4 + Math.random() * 0.8) * halfDiag;
    const duration = 1200 + Math.random() * 900;
    const size = 3 + Math.random() * 6;

    const spark = document.createElement('div');
    spark.className = 'sparkle';
    spark.style.left = x + 'px';
    spark.style.top = y + 'px';
    spark.style.width = size + 'px';
    spark.style.height = size + 'px';

    const gold = Math.random() < 0.7;
    spark.style.color = gold ? '#ffd700' : '#ffffff';
    spark.style.background = gold ? '#ffd700' : '#ffffff';

    requestAnimationFrame(() => {
      spark.style.transition =
        `transform ${duration}ms cubic-bezier(0.12, 0.22, 0.25, 1), ` +
        `opacity ${Math.round(duration * 0.5)}ms ease ${Math.round(duration * 0.5)}ms`;
      spark.style.transform = `rotate(${angle1}rad) translateX(${radius}px) scale(0.3)`;
      spark.style.opacity = '0';
    });

    fragment.appendChild(spark);
    sceneTimeout(() => spark.remove(), duration + 400);
  }

  document.body.appendChild(fragment);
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
function showStarrySky() {
  const sky = document.getElementById('sky');
  const starsContainer = document.getElementById('skyStars');

  // Небо могло быть скрыто мини-игрой/письмом — возвращаем его в отрисовку
  sky.classList.remove('sky--hidden');

  // Идемпотентность: не плодим звёзды при повторном вызове
  starsContainer.innerHTML = '';

  // Создаём звёзды одним фрагментом, чтобы не дёргать layout на каждой вставке.
  // 48 штук вместо 80: каждая мерцающая звезда — отдельный композитный слой
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 48; i++) {
    const star = document.createElement('div');
    star.classList.add('sky__star');
    star.style.left = Math.random() * 100 + '%';
    star.style.top = Math.random() * 100 + '%';
    star.style.animationDelay = Math.random() * 2 + 's';
    star.style.width = star.style.height = (Math.random() * 3 + 1) + 'px';
    // Поштучное появление: каждая звезда проявляется со своей задержкой
    star.style.opacity = '0';
    star.style.transition = `opacity ${1 + Math.random() * 1.5}s ease`;
    star.style.transitionDelay = `${Math.random() * 3}s`;
    fragment.appendChild(star);
  }
  starsContainer.appendChild(fragment);

  sky.classList.add('sky--visible');

  // Зажигаем звёзды одна за другой
  requestAnimationFrame(() => {
    starsContainer.querySelectorAll('.sky__star').forEach(s => {
      s.style.opacity = '1';
    });
  });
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
    document.querySelectorAll('#surpriseDim, .sparkle, .cell-star, .supernova-flash, .supernova-ring')
      .forEach((el) => el.remove());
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
