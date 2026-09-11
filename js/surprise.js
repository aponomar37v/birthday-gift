// ===== СЮРПРИЗ-ЦЕПОЧКА =====
function startSurprise() {
  const boardElement = document.getElementById('board');
  boardElement.style.pointerEvents = 'none';

  // Этап 0: Драматическая пауза — фигуры замирают, пульсирует свечение
  const pieces = Array.from(boardElement.querySelectorAll('.piece'));
  const boardRect = boardElement.getBoundingClientRect();
  const centerX = boardRect.left + boardRect.width / 2;
  const centerY = boardRect.top + boardRect.height / 2;

  // Добавляем пульсирующее свечение на фигуры через CSS-класс
  boardElement.classList.add('board--pause');
  pieces.forEach((piece) => {
    piece.style.transition = 'filter 0.8s ease';
  });

  // Затемнение-виньетка: края темнеют, доска в центре остаётся яркой
  const dim = document.createElement('div');
  dim.id = 'surpriseDim';
  dim.style.cssText = `
    position: fixed;
    inset: 0;
    background: radial-gradient(circle at 50% 50%,
      transparent 280px,
      rgba(0, 0, 15, 0) 55%,
      rgba(0, 0, 15, 0.65) 100%);
    opacity: 0;
    z-index: 49;
    pointer-events: none;
  `;
  document.body.appendChild(dim);
  requestAnimationFrame(() => {
    dim.style.transition = 'opacity 1.5s ease';
    dim.style.opacity = '1';
  });

  // Пауза 2.5 сек перед взрывом
  setTimeout(() => {
    // Убираем пульсацию паузы
    boardElement.classList.remove('board--pause');

    // Снимаем виньетку
    const surpriseDim = document.getElementById('surpriseDim');
    if (surpriseDim) {
      surpriseDim.style.transition = 'opacity 1.5s ease';
      surpriseDim.style.opacity = '0';
      setTimeout(() => surpriseDim.remove(), 1600);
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
      setTimeout(() => createSparkles(pieceX, pieceY), delay);
    });

    // Этап 2: Клетки превращаются в звёзды и сходятся к центру доски
    setTimeout(() => {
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

      cellData.forEach(({ cell, cellRect, cellX, cellY, dist }) => {
        // Смещение к центру доски — звёзды сходятся в центр
        const endX = centerX - cellX + (Math.random() - 0.5) * 40;
        const endY = centerY - cellY + (Math.random() - 0.5) * 40;

        // Плавное появление звезды
        const star = document.createElement('div');
        const size = Math.max(cellRect.width, cellRect.height);
        star.style.cssText = `
          position: fixed;
          left: ${cellX - size / 2}px;
          top: ${cellY - size / 2}px;
          width: ${size}px;
          height: ${size}px;
          background: radial-gradient(circle, #fff 0%, #ffd700 40%, transparent 70%);
          border-radius: 50%;
          pointer-events: none;
          z-index: 50;
          box-shadow: 0 0 15px #ffd700, 0 0 30px rgba(255, 215, 0, 0.5);
          opacity: 0;
          transform: scale(0);
        `;
        document.body.appendChild(star);

        // Задержка по удалённости от центра: крайние клетки исчезают первыми
        const delay = (maxCellDist - dist) * 1.6 + Math.random() * 120;

        // Сначала звезда проявляется
        requestAnimationFrame(() => {
          star.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
          star.style.opacity = '1';
          star.style.transform = 'scale(1.2)';
        });

        // Потом сходится к центру
        setTimeout(() => {
          const duration = 2200 + Math.random() * 800;
          star.style.transition = `all ${duration}ms cubic-bezier(0.25, 0.1, 0.25, 1)`;
          star.style.transitionDelay = `${delay}ms`;
          star.style.transform = `translate(${endX}px, ${endY}px) scale(0.2)`;
          star.style.opacity = '0';
          setTimeout(() => star.remove(), duration + delay + 200);
        }, 600);

        // Скрываем оригинальную клетку вслед за её звездой
        setTimeout(() => {
          cell.style.transition = 'opacity 0.5s ease';
          cell.style.opacity = '0';
        }, 600 + delay);
      });

      // Доска плавно растворяется
      setTimeout(() => {
        boardElement.style.transition = 'opacity 1.5s ease';
        boardElement.style.opacity = '0';
      }, 1200);
    }, 2600);

    // Этап 3: Скрыть игровую область и показать звёздное небо
    setTimeout(() => {
      document.querySelector('.game-area').style.transition = 'opacity 1.5s ease';
      document.querySelector('.game-area').style.opacity = '0';
      document.querySelector('.game-area').style.pointerEvents = 'none';

      setTimeout(() => {
        showStarrySky();

        // Этап 4: Сборка котиков из звёзд
        setTimeout(() => {
          showCatsWithStarAssembly();
        }, 2500);
      }, 800);
    }, 5500);
  }, 2500); // Драматическая пауза 2.5 сек
}

// ===== Создание искр-частиц =====
function createSparkles(x, y) {
  const colors = ['#ffd700', '#fff', '#ffec8b', '#ff6b9d', '#00d4ff', '#a8e6ff'];

  for (let i = 0; i < 8; i++) {
    const spark = document.createElement('div');
    const size = 4 + Math.random() * 6;
    spark.style.cssText = `
      position: fixed;
      left: ${x}px;
      top: ${y}px;
      width: ${size}px;
      height: ${size}px;
      background: ${colors[Math.floor(Math.random() * colors.length)]};
      border-radius: 50%;
      pointer-events: none;
      z-index: 1100;
      box-shadow: 0 0 8px currentColor, 0 0 16px currentColor;
    `;
    document.body.appendChild(spark);

    const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
    const distance = 40 + Math.random() * 80;
    const endX = Math.cos(angle) * distance;
    const endY = Math.sin(angle) * distance;

    requestAnimationFrame(() => {
      spark.style.transition = 'all 1s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
      spark.style.transform = `translate(${endX}px, ${endY}px) scale(0)`;
      spark.style.opacity = '0';
    });

    setTimeout(() => spark.remove(), 1200);
  }
}

// ===== Звёздное небо =====
function showStarrySky() {
  const sky = document.getElementById('sky');
  const starsContainer = document.getElementById('skyStars');

  // Создаём звёзды
  for (let i = 0; i < 80; i++) {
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
    starsContainer.appendChild(star);
  }

  sky.classList.add('sky--visible');

  // Зажигаем звёзды одна за другой
  requestAnimationFrame(() => {
    starsContainer.querySelectorAll('.sky__star').forEach(s => {
      s.style.opacity = '1';
    });
  });
}

// ===== Слой 1: Котики со сборкой из звёзд =====
function showCatsWithStarAssembly() {
  setTheme('cats');
  const layer = document.getElementById('catsLayer');

  // Лейаут с контейнером для звёзд сборки
  layer.innerHTML = `
    <div class="cats-stage" id="catsStage">
      <h1 class="cats-layer__greeting"><span class="cats-layer__greeting-shimmer">С Днём Рождения, Катерина!</span> 🎂</h1>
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
      dialog: 'Катерина, рядом с тобой даже вредный рыжий кот становится самым ласковым на свете',
      pos: 1,
    },
    {
      color: 'grey',
      flowers: '🌷🌷🌷🌷🌷🌷🌷',
      tooltip: 'Мрр…',
      dialog: 'В тебе, Катерина, столько света, что даже я, старый кот, мурлычу без повода',
      pos: 2,
    },
    {
      color: 'pink',
      flowers: '🌺🌺🌺🌺🌺🌺🌺',
      tooltip: 'Мяу!',
      dialog: 'Катерина, желаю, чтобы желания сбывались быстрее, чем я сметаю сметану со стола!',
      pos: 3,
    },
  ];

  const stage = document.getElementById('catsStage');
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
    catDialogTimer = setTimeout(hideBottomSheet, 6000);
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
    if (greetingTimer || viewedCats.size >= totalCats) return;
    greetingTimer = setTimeout(() => {
      greetingTimer = null;
      if (viewedCats.size >= totalCats) return;
      if (greetingEl) greetingEl.classList.add('cats-layer__greeting--visible');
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
    setTimeout(() => {
      if (greetingEl) greetingEl.classList.remove('cats-layer__greeting--visible');
      setTimeout(() => btn.classList.add('btn-more--visible'), 900);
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
      <div class="cat__flowers">${cat.flowers}</div>
    `;

    catEl.addEventListener('click', () => {
      // Показываем пожелание в нижней плашке
      showBottomSheet(cat.dialog);
      createHeartBurst(catEl);

      // Отмечаем котика как просмотренного
      viewedCats.add(cat.pos);
      checkAllCatsViewed();
    });

    catsRow.appendChild(catEl);
    catElements.push(catEl);
  });

  // Этап 4: Звёзды собираются в котиков
  // Получаем позиции будущих котиков (после небольшой задержки для рендера)
  setTimeout(() => {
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
      setTimeout(() => {
        const starCount = 25 + Math.floor(Math.random() * 10);
        const stars = [];

        for (let i = 0; i < starCount; i++) {
          const star = document.createElement('div');
          star.classList.add('assembly-star');

          // Начальная позиция — случайная на экране (из неба)
          const startX = Math.random() * window.innerWidth;
          const startY = Math.random() * window.innerHeight * 0.7;

          star.style.cssText = `
            position: fixed;
            left: ${startX}px;
            top: ${startY}px;
            width: ${3 + Math.random() * 4}px;
            height: ${3 + Math.random() * 4}px;
            background: white;
            border-radius: 50%;
            box-shadow: 0 0 6px #fff, 0 0 12px rgba(255, 215, 0, 0.6);
            pointer-events: none;
            z-index: 1001;
            opacity: 0;
          `;
          assemblyContainer.appendChild(star);
          stars.push(star);

          // Спиральная анимация к цели
          const spiralOffset = (Math.random() - 0.5) * 60;
          const duration = 1500 + Math.random() * 800;
          const delay = Math.random() * 400;

          requestAnimationFrame(() => {
            star.style.transition = `all ${duration}ms cubic-bezier(0.4, 0, 0.2, 1)`;
            star.style.transitionDelay = `${delay}ms`;
            star.style.opacity = '1';

            // Промежуточная точка — спираль
            const midX = targetPos.x + spiralOffset;
            const midY = targetPos.y - 50 - Math.random() * 80;

            setTimeout(() => {
              star.style.left = `${midX}px`;
              star.style.top = `${midY}px`;
              star.style.opacity = '0.8';

              // Финальная позиция — в точке котика
              setTimeout(() => {
                star.style.left = `${targetPos.x + (Math.random() - 0.5) * 30}px`;
                star.style.top = `${targetPos.y + (Math.random() - 0.5) * 30}px`;
                star.style.transform = 'scale(0.5)';
                star.style.opacity = '0.6';
              }, duration * 0.5);
            }, delay);
          });

          // Удаляем звезду после завершения анимации
          setTimeout(() => {
            star.style.transition = 'opacity 0.3s ease';
            star.style.opacity = '0';
            setTimeout(() => star.remove(), 300);
          }, delay + duration + 500);
        }

        // После того как звёзды полностью собрались и исчезли — показываем котика
        // Звёзды: delay(до 400) + duration(1500-2300) + финальная пауза(500) ≈ 2400-3200ms
        setTimeout(() => {
          const catEl = catElements[catIndex];
          catEl.style.visibility = 'visible';
          catEl.style.transition = 'opacity 1s ease, transform 1s ease';
          catEl.style.opacity = '1';
          catEl.style.transform = 'translateY(0) scale(1)';

          // Вспышка при появлении
          const flash = document.createElement('div');
          flash.style.cssText = `
            position: fixed;
            left: ${targetPos.x - 80}px;
            top: ${targetPos.y - 80}px;
            width: 160px;
            height: 160px;
            background: radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(255,215,0,0.6) 35%, transparent 70%);
            border-radius: 50%;
            pointer-events: none;
            z-index: 1002;
            opacity: 1;
          `;
          document.body.appendChild(flash);
          requestAnimationFrame(() => {
            flash.style.transition = 'all 0.8s ease-out';
            flash.style.transform = 'scale(3.5)';
            flash.style.opacity = '0';
          });
          setTimeout(() => flash.remove(), 900);

          // Искры-частицы вокруг котика (двойной залп)
          createSparkles(targetPos.x, targetPos.y);
          setTimeout(() => createSparkles(targetPos.x, targetPos.y), 80);

          // Последний котик появился — запускаем показ поздравления
          if (catIndex === cats.length - 1) {
            scheduleGreeting();
          }
        }, 2800); // Ждём пока все звёзды завершат анимацию и исчезнут
      }, catIndex * 1400); // Интервал между котиками
    });
  }, 300);

  // Кнопка «Хочу ещё!» — ведёт к мини-игре
  document.getElementById('btnMore').addEventListener('click', () => {
    layer.classList.remove('cats-layer--visible');
    setTimeout(() => showMinigame(), 500);
  });
}

// Сохраняем оригинальную showCats для обратной совместимости
function showCats() {
  showCatsWithStarAssembly();
}



// ===== Взрыв сердечек при клике на котика =====
function createHeartBurst(element) {
  const rect = element.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top;

  const hearts = ['❤️', '🧡', '💛', '💖', '💕'];

  for (let i = 0; i < 8; i++) {
    const heart = document.createElement('div');
    heart.textContent = hearts[Math.floor(Math.random() * hearts.length)];
    heart.style.cssText = `
      position: fixed;
      left: ${centerX}px;
      top: ${centerY}px;
      font-size: 1.5rem;
      pointer-events: none;
      z-index: 1100;
      transition: all 0.8s ease-out;
    `;
    document.body.appendChild(heart);

    setTimeout(() => {
      const angle = (i / 8) * Math.PI * 2;
      const distance = 60 + Math.random() * 40;
      heart.style.transform = `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px) scale(0)`;
      heart.style.opacity = '0';
    }, 10);

    setTimeout(() => heart.remove(), 900);
  }
}
