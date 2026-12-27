// ===== Слой 3: Письмо =====
function createFloatingDecor() {
  const layer = document.getElementById('letterLayer');
  const items = ['🌸', '💕', '🌺', '💖', '🌼', '❤️', '🌷', '✨'];
  const positions = [
    { top: '8%', left: '12%' },
    { top: '15%', right: '10%' },
    { bottom: '20%', left: '8%' },
    { bottom: '12%', right: '15%' },
    { top: '50%', left: '5%' },
    { top: '40%', right: '5%' },
    { bottom: '35%', left: '18%' },
    { top: '25%', right: '20%' },
  ];

  items.forEach((emoji, i) => {
    const el = document.createElement('div');
    el.className = 'letter-decor';
    el.textContent = emoji;
    el.style.cssText = `
      position: fixed;
      font-size: ${1 + Math.random() * 0.8}rem;
      pointer-events: none;
      z-index: 1001;
      opacity: 0;
      transition: opacity 1.5s ease;
      animation: decorFloat ${3 + Math.random() * 3}s ease-in-out infinite;
      animation-delay: ${Math.random() * 2}s;
    `;
    const pos = positions[i];
    Object.entries(pos).forEach(([k, v]) => el.style[k] = v);
    layer.appendChild(el);

    // Плавное появление
    sceneTimeout(() => { el.style.opacity = '0.5'; }, 100 + i * 200);
  });
}

// Тексты писем: первое — стих, второе — проза.
const LETTER_POEM = `Дорогая Туточка 💖

Ты упряма, но нежна,
глаз то серый, то зелёный.
Вся ты — шалость, ты нужна,
каждый раз я вдохновлённый.

Ты прижмёшься ко мне рядом,
за окном густая ночь.
Ты посмотришь тёплым взглядом —
и печали тают прочь.

Ночью, глаз сомкнуть пора,
ты не хочешь спать ничуть.
Мы болтаем до утра —
стрелки радостно бегут.`;

const LETTER_PROSE = `Дорогая Туточка!

Этот подарок я собирал по вечерам, по маленьким кусочкам, — и в каждый вложил время, что провёл с мыслью о тебе. Здесь всё сделано руками, и каждая сцена — ради тебя.

Всё это — только повод. Главное — ты: как тянешься, щиплешься, улыбаешься. Рядом с тобой скучное становится живым, а обычный день — маленьким праздником.

Я не всегда умею сказать такое вслух, но ты — мой самый любимый человек. И я хочу, чтобы ты знала это каждый день.

Ты — моя звёздочка с неба.
Обнимаю крепко-крепко.`;

// Вход в стих: из перехода мини-игры письмо входит сразу, из отладки — обычно
function enterLetterPoemTyping({ payload }) {
  const fromLight = !!(payload && payload.fromLight);
  const startPoint = payload && payload.startPoint;
  // Из перехода письмо входит сразу; обычный вход — по границе музыкальной фразы
  setTheme('letterPoem', fromLight);
  const layer = document.getElementById('letterLayer');

  // Письмо снова на фоне звёздного неба — возвращаем небо и анимацию звёзд
  const sky = document.getElementById('sky');
  if (sky) {
    sky.classList.remove('sky--paused');
    sky.classList.remove('sky--hidden');
  }

  layer.classList.remove('letter-layer--prose');
  layer.classList.add('letter-layer--visible');
  setStarsPaused(true);

  // Письмо проявляется поверх неба, а затем полностью его закрывает:
  // после проявления останавливаем звёзды, чтобы не крутились за письмом
  sceneTimeout(() => {
    if (sky && layer.classList.contains('letter-layer--visible')) {
      sky.classList.add('sky--paused');
      sky.classList.add('sky--hidden');
    }
  }, 1200);

  // Создаём floating-декор (переживёт замену первого письма вторым)
  createFloatingDecor();

  renderLetter({
    text: LETTER_POEM,
    signature: 'С любовью, Цветочек Буся 🌸',
    prose: false,
    fromLight: fromLight,
    startPoint: startPoint,
    onComplete: () => dispatch('typed'),
  });
}

// После первого письма показываем кнопку перехода ко второму
function enterLetterPoemReady() {
  const layer = document.getElementById('letterLayer');
  if (!layer) return;

  const btn = document.createElement('button');
  btn.className = 'btn-more letter__more';
  btn.innerHTML = '<span class="btn-more__icon">💌</span> Что же ещё?';
  btn.addEventListener('click', () => dispatch('more'));
  layer.appendChild(btn);
  requestAnimationFrame(() => btn.classList.add('btn-more--visible'));
}

// Переход ко второму письму: первое гаснет, затем печатается проза
function enterLetterProseTyping() {
  const layer = document.getElementById('letterLayer');
  const current = layer ? layer.querySelector('.letter') : null;
  if (!layer || !current) return;

  // Второе письмо — своя подтема: глубже и теплее
  setTheme('letterProse');

  // Звук раскрываемого конверта
  playEnvelopeSound();

  // Кнопка мягко уходит, а не пропадает мгновенно
  const moreBtn = layer.querySelector('.letter__more');
  if (moreBtn) {
    moreBtn.classList.remove('btn-more--visible');
    moreBtn.classList.add('letter__more--leaving');
    sceneTimeout(() => moreBtn.remove(), 400);
  }

  current.classList.add('letter--leaving');

  sceneTimeout(() => {
    renderLetter({
      text: LETTER_PROSE,
      signature: 'Твой Буся 🌸',
      prose: true,
      onComplete: () => dispatch('typed'),
    });
  }, 600);
}

// Отрисовка письма; prose включает «прозаическую» бумагу
function renderLetter(opts) {
  const layer = document.getElementById('letterLayer');
  if (!layer) return;
  // На прозе floating-декор приглушается (стиль .letter-layer--prose)
  layer.classList.toggle('letter-layer--prose', !!opts.prose);

  const letter = document.createElement('div');
  letter.className = 'letter' + (opts.prose ? ' letter--prose' : '');
  if (opts.fromLight) {
    letter.classList.add('letter--from-light');
    // Стартовое смещение — от центра подарка, чтобы письмо родилось из него
    if (opts.startPoint) {
      letter.style.setProperty('--letter-sx', (opts.startPoint.x - window.innerWidth / 2) + 'px');
      letter.style.setProperty('--letter-sy', (opts.startPoint.y - window.innerHeight / 2) + 'px');
    }
  }
  letter.innerHTML = `
    <div class="letter__sheet">
      <div class="letter__text" id="letterText"></div>
      <div class="letter__signature">${opts.signature}</div>
    </div>
  `;

  const old = layer.querySelector('.letter');
  if (old) old.replaceWith(letter);
  else layer.appendChild(letter);

  requestAnimationFrame(() => letter.classList.add('letter--visible'));

  // Если письмо прилетает из света — печать начинается, когда оно почти встало,
  // а сам класс входа снимаем, чтобы уход первого письма (.letter--leaving) работал как обычно
  if (opts.fromLight) {
    sceneTimeout(() => letter.classList.remove('letter--from-light'), 1200);
    sceneTimeout(() => typewriterEffect(opts.text, 'letterText', opts.onComplete), 900);
  } else {
    typewriterEffect(opts.text, 'letterText', opts.onComplete);
  }
}

// Финал: письмо остаётся, ниже него — финальный акцент и кнопка перезапуска
function enterLetterFinale() {
  const layer = document.getElementById('letterLayer');
  if (!layer) return;

  // Пауза, чтобы последнюю строку успели прочитать
  sceneTimeout(() => {
    // Плавно гасим музыку последней нотой
    stopMusic(3);
    // Финальный акцент ниже письма — показываем и прокручиваем к нему
    showLetterFinale();
  }, 2500);
}

// Финальный акцент ниже письма и перезапуск
function showLetterFinale() {
  const layer = document.getElementById('letterLayer');
  if (!layer) return;

  const finale = document.createElement('div');
  finale.className = 'letter-finale';
  finale.innerHTML = `
    <div class="letter-finale__heart">💖</div>
    <p class="letter-finale__text">Спасибо, что ты есть</p>
    <button class="btn-more btn-more--visible letter-finale__replay" id="letterReplay">
      <span class="btn-more__icon">🌟</span> Пройти ещё раз
    </button>
  `;
  layer.appendChild(finale);

  requestAnimationFrame(() => {
    finale.classList.add('letter-finale--visible');
    // Плавный скролл вниз; вверх можно вернуться колесом — письмо на месте
    sceneTimeout(() => {
      layer.scrollTo({ top: finale.offsetTop - 24, behavior: 'smooth' });
    }, 200);
  });

  const replay = finale.querySelector('#letterReplay');
  replay.addEventListener('click', () => dispatch('replay'));
}

// ===== Печатный эффект =====
// Человеческий ритм: лёгкая неравномерность + добор на знаках препинания.
// От музыки не зависит — строки печатаются в своём темпе.
const TYPE_CHAR_MS = 75;          // базовая пауза между символами
const TYPE_JITTER = 0.45;         // ±45 % — чтобы ритм не был машинным
const TYPE_PUNCT_MS = 220;        // добавочная пауза после знака
const TYPE_LINE_PAUSE_MS = 260;   // пауза в конце строки
const TYPE_STANZA_PAUSE_MS = 700; // пауза между строфами (пустая строка)
const TYPE_PUNCT = new Set(['.', ',', ':', ';', '!', '?', '—', '–', '…']);

// Задержка после только что напечатанного символа
function typeDelay(ch) {
  const jitter = 1 - TYPE_JITTER + Math.random() * TYPE_JITTER * 2;
  return TYPE_CHAR_MS * jitter + (TYPE_PUNCT.has(ch) ? TYPE_PUNCT_MS : 0);
}

function typewriterEffect(text, elementId, onComplete) {
  const element = document.getElementById(elementId);
  if (!element) return;

  // CRLF в исходнике даёт пустые строки как '\r' — чистим, чтобы они не печатались
  const lines = text.replace(/\r/g, '').split('\n');

  // Каждая строка — отдельный блок, который мягко проявляется
  element.innerHTML = '';
  const lineEls = lines.map((line) => {
    const lineEl = document.createElement('div');
    lineEl.className = 'letter__line';
    // Пустая строка-строфа получает чуть больший отступ (см. .letter__line--break)
    if (line === '') lineEl.classList.add('letter__line--break');
    element.appendChild(lineEl);
    return lineEl;
  });

  // Один мигающий курсор на всё письмо — переставляем, а не пересоздаём на каждый символ
  const cursor = document.createElement('span');
  cursor.className = 'letter__cursor';

  let lineIndex = 0;
  let charIndex = 0;

  function type() {
    if (lineIndex >= lines.length) {
      cursor.remove();
      if (onComplete) onComplete();
      return;
    }

    const lineEl = lineEls[lineIndex];
    const line = lines[lineIndex];

    // Начало строки — мягкое появление
    if (charIndex === 0) {
      requestAnimationFrame(() => lineEl.classList.add('letter__line--visible'));
    }

    if (charIndex < line.length) {
      const ch = line[charIndex];
      // Курсор в конец текущей строки, символ — одним текстовым узлом перед ним.
      // Так содержимое строки не пересоздаётся на каждую букву.
      lineEl.appendChild(cursor);
      lineEl.insertBefore(document.createTextNode(ch), cursor);
      // Тихий царапок пера на видимых символах (пробелы молчат)
      if (ch !== ' ') playTypingSound();
      charIndex++;

      sceneTimeout(type, typeDelay(ch));
    } else {
      lineIndex++;
      charIndex = 0;
      // Пустая строка — пауза между строфами, иначе — небольшая пауза в конце строки
      sceneTimeout(type, line === '' ? TYPE_STANZA_PAUSE_MS : TYPE_LINE_PAUSE_MS);
    }
  }

  type();
}

// ===== Состояния письма в графе =====
registerState('letter.poemTyping', { enter: enterLetterPoemTyping });
registerState('letter.poemReady', { enter: enterLetterPoemReady });
registerState('letter.proseTyping', { enter: enterLetterProseTyping });
registerState('letter.finale', { enter: enterLetterFinale });

// «Пройти ещё раз» — единственное действие самоперехода letter.finale
defineAction('replay', () => location.reload());

