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
    setTimeout(() => { el.style.opacity = '0.5'; }, 100 + i * 200);
  });
}

function showLetter() {
  setTheme('letter');
  const layer = document.getElementById('letterLayer');

  const poem = `Дорогая Катерина,

Двадцать один — твоя весна.
Ты — мой свет, моя причина,
Ты — как в небесах луна.

Пусть сбываются желания,
Пусть искрятся чудо-дни,
Каждый миг — как обещание,
Каждый день — огонь любви.`;

  layer.innerHTML = `
    <div class="letter">
      <div class="letter__text" id="letterText"></div>
      <div class="letter__signature">С любовью, Цветочек Буся 🌸</div>
    </div>
  `;

  layer.classList.add('letter-layer--visible');

  // Создаём floating-декор
  createFloatingDecor();

  // Печатный эффект — письмо остаётся на экране до конца
  typewriterEffect(poem, 'letterText');
}

// ===== Печатный эффект =====
function typewriterEffect(text, elementId, onComplete) {
  const element = document.getElementById(elementId);
  const lines = text.split('\n');

  // 4.1: каждая строка — отдельный блок, который мягко проявляется
  element.innerHTML = '';
  const lineEls = lines.map(() => {
    const lineEl = document.createElement('div');
    lineEl.className = 'letter__line';
    element.appendChild(lineEl);
    return lineEl;
  });

  let lineIndex = 0;
  let charIndex = 0;

  function removeCursor() {
    element.querySelectorAll('.letter__cursor').forEach((c) => c.remove());
  }

  function type() {
    if (lineIndex >= lines.length) {
      removeCursor();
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
      charIndex++;

      // Мигающий курсор в конце текущей строки
      removeCursor();
      const cursor = document.createElement('span');
      cursor.className = 'letter__cursor';
      lineEl.appendChild(cursor);

      // 50–80 мс/символ
      const delay = 50 + Math.random() * 30;
      setTimeout(type, delay);
    } else {
      lineIndex++;
      charIndex = 0;
      // Небольшая пауза перед следующей строкой
      setTimeout(type, line === '' ? 40 : 120);
    }
  }

  type();
}

