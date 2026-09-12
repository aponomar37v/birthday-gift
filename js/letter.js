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
// Заглушки, чтобы посмотреть поток; реальные тексты вставим позже (PISMO-1, PISMO-2).
const LETTER_POEM = `Дорогая Туточка 💖

Сегодня день особенный —
сияет небосвод,
и звёзды хоровод ведут,
и радость настаёт.

Пусть счастье будет рядышком
и греет каждый час,
а этот маленький подарок
напомнит мне о нас.

Ты — свет в моём окошке,
улыбка и тепло,
и в этот день рождения
пусть будет лишь светло!`;

const LETTER_PROSE = `Дорогая Туточка!

Мне захотелось сказать тебе самое главное словами, а не стихами. Спасибо, что ты есть: за твой смех, за тепло, за то, что рядом с тобой любой обычный день становится маленьким праздником.

Этот космический подарок сделан специально для тебя. Пусть он всегда напоминает, что ты очень любима — и не только сегодня.

Обнимаю крепко-крепко.`;

// PISMO-4: активная печать текущего письма — для пропуска по клику/клавише
let activeTypewriter = null;

function skipTyping(e) {
  if (!activeTypewriter) return;
  if (e && e.type === 'keydown') {
    const key = e.key;
    if (key !== ' ' && key !== 'Spacebar' && key !== 'Escape') return;
    e.preventDefault();
  }
  activeTypewriter();
}

document.addEventListener('click', skipTyping);
document.addEventListener('keydown', skipTyping);

function showLetter() {
  setTheme('letter');
  const layer = document.getElementById('letterLayer');

  // Письмо снова на фоне звёздного неба — возвращаем анимацию звёзд
  const sky = document.getElementById('sky');
  if (sky) sky.classList.remove('sky--paused');

  layer.classList.add('letter-layer--visible');

  // Создаём floating-декор (переживёт замену первого письма вторым)
  createFloatingDecor();

  renderLetter({
    text: LETTER_POEM,
    signature: 'С любовью, Цветочек Буся 🌸',
    prose: false,
    onComplete: showOpenSecondButton,
  });
}

// После первого письма показываем кнопку перехода ко второму
function showOpenSecondButton() {
  const layer = document.getElementById('letterLayer');
  if (!layer || layer.querySelector('.letter__more')) return;

  const btn = document.createElement('button');
  btn.className = 'btn-more letter__more';
  btn.innerHTML = '<span class="btn-more__icon">💌</span> Открыть второе письмо';
  btn.addEventListener('click', openSecondLetter, { once: true });
  layer.appendChild(btn);
  requestAnimationFrame(() => btn.classList.add('btn-more--visible'));
}

// Переход ко второму письму: первое гаснет, затем печатается проза
function openSecondLetter() {
  const layer = document.getElementById('letterLayer');
  const current = layer ? layer.querySelector('.letter') : null;
  if (!layer || !current) return;

  // PISMO-5: звук раскрываемого конверта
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
      onComplete: endLetterScene,
    });
  }, 600);
}

// Отрисовка письма; prose включает «прозаическую» бумагу
function renderLetter(opts) {
  const layer = document.getElementById('letterLayer');
  if (!layer) return;

  const letter = document.createElement('div');
  letter.className = 'letter' + (opts.prose ? ' letter--prose' : '');
  letter.innerHTML = `
    <div class="letter__text" id="letterText"></div>
    <div class="letter__signature">${opts.signature}</div>
  `;

  const old = layer.querySelector('.letter');
  if (old) old.replaceWith(letter);
  else layer.appendChild(letter);

  requestAnimationFrame(() => letter.classList.add('letter--visible'));

  // OBSH-3: подсказка о пропуске печати
  const hint = document.createElement('div');
  hint.className = 'letter__hint';
  hint.textContent = 'Клик или пробел — показать письмо сразу';
  layer.appendChild(hint);
  requestAnimationFrame(() => hint.classList.add('letter__hint--visible'));

  typewriterEffect(opts.text, 'letterText', () => {
    hideLetterHint();
    if (opts.onComplete) opts.onComplete();
  });
}

function hideLetterHint() {
  const hint = document.querySelector('.letter__hint');
  if (!hint) return;
  hint.classList.remove('letter__hint--visible');
  sceneTimeout(() => hint.remove(), 500);
}

// Финал: письмо растворяется, остаётся звёздное небо с финальным акцентом
function endLetterScene() {
  hideLetterHint();
  const layer = document.getElementById('letterLayer');
  if (!layer) return;

  // Пауза, чтобы последнюю строку успели прочитать
  sceneTimeout(() => {
    layer.classList.remove('letter-layer--visible');
    // MUZ-1: плавно гасим музыку последней нотой
    stopMusic(3);
    // PISMO-6 / OBSH-2: финальный акцент и кнопка перезапуска
    showLetterFinale();
  }, 2500);
}

// PISMO-6 / OBSH-2: финальный акцент на звёздном небе и перезапуск
function showLetterFinale() {
  if (document.querySelector('.letter-finale')) return;

  const finale = document.createElement('div');
  finale.className = 'letter-finale';
  finale.innerHTML = `
    <div class="letter-finale__heart">💖</div>
    <p class="letter-finale__text">Спасибо, что ты есть</p>
    <button class="btn-more btn-more--visible letter-finale__replay" id="letterReplay">
      <span class="btn-more__icon">🌟</span> Пройти ещё раз
    </button>
  `;
  document.body.appendChild(finale);
  requestAnimationFrame(() => finale.classList.add('letter-finale--visible'));

  const replay = finale.querySelector('#letterReplay');
  replay.addEventListener('click', () => location.reload(), { once: true });
}

// ===== Печатный эффект =====
function typewriterEffect(text, elementId, onComplete) {
  const element = document.getElementById(elementId);
  if (!element) return;

  const lines = text.split('\n');

  // 4.1: каждая строка — отдельный блок, который мягко проявляется
  element.innerHTML = '';
  const lineEls = lines.map(() => {
    const lineEl = document.createElement('div');
    lineEl.className = 'letter__line';
    element.appendChild(lineEl);
    return lineEl;
  });

  // Один мигающий курсор на всё письмо — переставляем, а не пересоздаём на каждый символ
  const cursor = document.createElement('span');
  cursor.className = 'letter__cursor';

  let lineIndex = 0;
  let charIndex = 0;
  let timer = null;
  let finished = false;

  // PISMO-4: мгновенно допечатывает остаток письма
  function finish() {
    if (finished) return;
    finished = true;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }

    for (let i = lineIndex; i < lines.length; i++) {
      const lineEl = lineEls[i];
      lineEl.textContent = lines[i];
      lineEl.classList.add('letter__line--visible');
    }
    lineIndex = lines.length;
    charIndex = 0;
    cursor.remove();
    if (activeTypewriter === finish) activeTypewriter = null;
    if (onComplete) onComplete();
  }

  activeTypewriter = finish;

  function type() {
    timer = null;
    if (finished) return;

    if (lineIndex >= lines.length) {
      finished = true;
      cursor.remove();
      if (activeTypewriter === finish) activeTypewriter = null;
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
      lineEl.textContent += line[charIndex];
      // PISMO-2: тихий царапок пера на видимых символах (пробелы молчат)
      if (line[charIndex] !== ' ') playTypingSound();
      charIndex++;

      // Курсор в конце текущей строки
      lineEl.appendChild(cursor);

      // 50–80 мс/символ
      const delay = 50 + Math.random() * 30;
      timer = sceneTimeout(type, delay);
    } else {
      lineIndex++;
      charIndex = 0;
      // Небольшая пауза перед следующей строкой
      timer = sceneTimeout(type, line === '' ? 40 : 120);
    }
  }

  type();
}

