/**
 * Задачник — Фаза 2: 3 задачки на мат
 * Пользователь ставит мат белыми. Чёрные фигуры не ходят.
 */

// ===== Константы =====
const PIECES = {
  K: { name: 'король', sprite: 'piece-wK' },
  Q: { name: 'ферзь', sprite: 'piece-wQ' },
  R: { name: 'ладья', sprite: 'piece-wR' },
  B: { name: 'слон', sprite: 'piece-wB' },
  N: { name: 'конь', sprite: 'piece-wN' },
  P: { name: 'пешка', sprite: 'piece-wP' },
};

// ===== Генерация SVG-фигуры =====
function createPieceSVG(piece) {
  const symbolId = piece.color === 'w' ? `piece-w${piece.type}` : `piece-b${piece.type}`;
  const colorClass = piece.color === 'w' ? 'piece--white' : 'piece--black';
  return `<svg class="piece ${colorClass}" viewBox="0 0 45 45"><use href="#${symbolId}"/></svg>`;
}

// ===== 3 задачки на мат =====
const PUZZLES = [
  {
    id: 1,
    name: 'Первый мат',
    description: 'Найди ход, который ставит мат чёрному королю.',
    board: [
      // row 0 = rank 8
      [null, null, null, null, null, null, { type: 'K', color: 'b' }, null],
      // row 1 = rank 7
      [null, null, null, null, null, { type: 'P', color: 'b' }, { type: 'P', color: 'b' }, { type: 'P', color: 'b' }],
      // rows 2-6 empty
      Array(8).fill(null),
      Array(8).fill(null),
      Array(8).fill(null),
      Array(8).fill(null),
      Array(8).fill(null),
      // row 7 = rank 1
      [null, null, null, null, null, null, { type: 'K', color: 'w' }, null],
    ],
    // White rook on a7 (row 1, col 0) — added after board init
    extraPieces: [{ type: 'R', color: 'w', row: 1, col: 0 }],
  },
  {
    id: 2,
    name: 'Мат посложнее',
    description: 'Ладья может поставить мат издалека. Слон и ферзь прикроют отступление.',
    board: [
      // row 0 = rank 8
      [null, null, null, null, null, null, null, { type: 'K', color: 'b' }],
      Array(8).fill(null),
      Array(8).fill(null),
      Array(8).fill(null),
      // row 4 = rank 4
      [null, null, { type: 'B', color: 'w' }, null, null, null, null, null],
      Array(8).fill(null),
      // row 5 = rank 3
      [null, null, null, null, null, null, { type: 'Q', color: 'w' }, null],
      // row 7 = rank 1
      [null, null, null, null, null, null, { type: 'K', color: 'w' }, null],
    ],
    extraPieces: [{ type: 'R', color: 'w', row: 7, col: 0 }],
  },
  {
    id: 3,
    name: 'Сложный мат',
    description: 'Ладья может поставить мат с дальней дистанции.',
    board: [
      Array(8).fill(null),
      Array(8).fill(null),
      // row 2 = rank 6
      [null, null, null, { type: 'P', color: 'b' }, { type: 'P', color: 'b' }, { type: 'P', color: 'b' }, null, null],
      // row 3 = rank 5
      [null, null, null, null, { type: 'K', color: 'b' }, null, null, null],
      // row 4 = rank 4
      [null, null, { type: 'B', color: 'w' }, null, null, null, null, null],
      Array(8).fill(null),
      // row 6 = rank 2
      [null, null, null, null, null, { type: 'Q', color: 'w' }, null, null],
      // row 7 = rank 1
      [null, null, null, { type: 'K', color: 'w' }, null, null, null, null],
    ],
    extraPieces: [{ type: 'R', color: 'w', row: 7, col: 7 }],
  },
];

// ===== Состояние =====
let currentPuzzleIndex = 0;
let board = []; // 8×8 массив
let selectedCell = null; // { row, col } или null
let capturedWhite = [];
let capturedBlack = [];
let solvedCount = 0;

// ===== Инициализация =====
function init() {
  currentPuzzleIndex = 0;
  solvedCount = 0;
  loadPuzzle(currentPuzzleIndex);
  renderBoard();
  updateUI();
  setupEventListeners();
  setTheme('chess');
}

// ===== Загрузка задачи =====
function loadPuzzle(index) {
  if (index >= PUZZLES.length) {
    startSurprise();
    return;
  }

  const puzzle = PUZZLES[index];
  // Глубокое копирование доски
  board = puzzle.board.map(row => row.map(cell => (cell ? { ...cell } : null)));

  // Добавляем дополнительные фигуры
  if (puzzle.extraPieces) {
    for (const piece of puzzle.extraPieces) {
      board[piece.row][piece.col] = { type: piece.type, color: piece.color };
    }
  }

  selectedCell = null;
  capturedWhite = [];
  capturedBlack = [];
}

// ===== Отрисовка доски =====
function renderBoard() {
  const boardElement = document.getElementById('board');
  boardElement.innerHTML = '';

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cell = document.createElement('div');
      const isLight = (row + col) % 2 === 0;
      cell.classList.add('cell', isLight ? 'cell--light' : 'cell--dark');
      cell.dataset.row = row;
      cell.dataset.col = col;

      // Подсветка выбранной клетки
      if (selectedCell && selectedCell.row === row && selectedCell.col === col) {
        cell.classList.add('cell--selected');
      }

      // Подсветка допустимых ходов
      if (selectedCell) {
        const validMoves = getValidMoves(selectedCell.row, selectedCell.col);
        const isValidMove = validMoves.some(m => m.row === row && m.col === col);
        if (isValidMove) {
          const targetPiece = board[row][col];
          if (targetPiece && targetPiece.color === 'b') {
            cell.classList.add('cell--valid-capture');
          } else {
            cell.classList.add('cell--valid-move');
          }
        }
      }

      // Фигура (SVG)
      const piece = board[row][col];
      if (piece) {
        const pieceEl = document.createElement('div');
        pieceEl.innerHTML = createPieceSVG(piece);
        cell.appendChild(pieceEl.firstElementChild);
      }

      boardElement.appendChild(cell);
    }
  }
}

// ===== Обновление UI =====
function updateUI() {
  document.getElementById('taskIndicator').textContent = `Задача ${currentPuzzleIndex + 1}. Мат одним ходом`;
}

// ===== Обработка кликов =====
function setupEventListeners() {
  const boardElement = document.getElementById('board');

  boardElement.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell) return;

    const row = parseInt(cell.dataset.row);
    const col = parseInt(cell.dataset.col);

    if (!selectedCell) {
      // Выбор фигуры
      const piece = board[row][col];
      if (piece && piece.color === 'w') {
        selectedCell = { row, col };
        renderBoard();
      }
    } else {
      // Попытка хода
      if (selectedCell.row === row && selectedCell.col === col) {
        // Снятие выделения
        selectedCell = null;
        renderBoard();
        return;
      }

      const validMoves = getValidMoves(selectedCell.row, selectedCell.col);
      const isValidMove = validMoves.some(m => m.row === row && m.col === col);

      if (isValidMove) {
        makeMove(selectedCell.row, selectedCell.col, row, col);
      } else {
        // Недопустимый ход — снятие выделения
        selectedCell = null;
        renderBoard();
      }
    }
  });
}

// ===== Выполнение хода =====
function makeMove(fromRow, fromCol, toRow, toCol) {
  const piece = board[fromRow][fromCol];
  const captured = board[toRow][toCol];

  // Сохраняем состояние для отката
  const prevBoard = board.map(row => row.map(cell => (cell ? { ...cell } : null)));
  const prevCapturedWhite = [...capturedWhite];
  const prevCapturedBlack = [...capturedBlack];

  // Взятие фигуры
  if (captured) {
    if (captured.color === 'w') {
      capturedWhite.push(captured);
    } else {
      capturedBlack.push(captured);
    }
  }

  // Перемещение фигуры
  board[toRow][toCol] = piece;
  board[fromRow][fromCol] = null;

  // Проверка: не подставил ли я своего короля под шах
  if (isKingInCheck('w')) {
    // Откат
    board = prevBoard;
    capturedWhite = prevCapturedWhite;
    capturedBlack = prevCapturedBlack;
    selectedCell = null;
    renderBoard();
    showMessage('Нельзя подставлять короля под шах! Попробуй ещё раз.');
    return;
  }

  selectedCell = null;

  // Проверка результата
  if (isCheckmate('b')) {
    // Мат! Задача решена
    renderBoard();
    playSuccessAnimation(toRow, toCol);
    showCosmicPopup('Мат! 🎉 Задача решена!', 2500);
    showMessage('Мат! 🎉 Задача решена!');
    solvedCount++;

    setTimeout(() => {
      currentPuzzleIndex++;
      if (currentPuzzleIndex < PUZZLES.length) {
        loadPuzzle(currentPuzzleIndex);
        renderBoard();
        updateUI();
        showMessage('');
      } else {
        startSurprise();
      }
    }, 1500);
  } else if (isKingInCheck('b')) {
    // Шах, но не мат — откат
    board = prevBoard;
    capturedWhite = prevCapturedWhite;
    capturedBlack = prevCapturedBlack;
    renderBoard();
    showCosmicPopup('Шах, но не мат!', 1800);
    showMessage('Шах, но не мат! Попробуй ещё раз.');
  } else {
    // Обычный ход — не мат
    board = prevBoard;
    capturedWhite = prevCapturedWhite;
    capturedBlack = prevCapturedBlack;
    renderBoard();
    showCosmicPopup('Попробуй ещё раз!', 1500);
    showMessage('Не мат. Попробуй ещё раз!');
  }
}

// ===== Анимация успеха — золотое свечение доски =====
function playSuccessAnimation(row, col) {
  const boardElement = document.getElementById('board');

  // Пульсирующее золотое свечение всей доски
  boardElement.style.transition = 'box-shadow 0.4s ease, filter 0.4s ease';
  boardElement.style.boxShadow = '0 0 40px #ffd700, 0 0 80px rgba(255, 215, 0, 0.5), var(--shadow-lg)';
  boardElement.style.filter = 'brightness(1.2)';

  // Вторая пульсация
  setTimeout(() => {
    boardElement.style.boxShadow = '0 0 20px rgba(255, 215, 0, 0.3), var(--shadow-lg)';
    boardElement.style.filter = 'brightness(1.1)';
  }, 400);

  // Возврат к нормальному состоянию
  setTimeout(() => {
    boardElement.style.boxShadow = 'var(--shadow-lg)';
    boardElement.style.filter = '';
  }, 900);
}

// ===== Показ сообщения =====
function showMessage(text) {
  // Сообщения теперь показываются через showCosmicPopup
  // Эта функция оставлена для совместимости
}

// ===== Космическое всплывающее сообщение =====
function showCosmicPopup(text, duration = 2000) {
  // Удаляем предыдущее сообщение если есть
  const existing = document.querySelector('.cosmic-popup');
  if (existing) existing.remove();

  const popup = document.createElement('div');
  popup.classList.add('cosmic-popup');
  popup.textContent = text;
  document.body.appendChild(popup);

  // Плавное появление
  requestAnimationFrame(() => {
    popup.classList.add('cosmic-popup--visible');
  });

  // Автоскрытие
  setTimeout(() => {
    popup.classList.remove('cosmic-popup--visible');
    setTimeout(() => popup.remove(), 400);
  }, duration);
}

// ===== Правила ходов =====
function getValidMoves(row, col) {
  const piece = board[row][col];
  if (!piece) return [];

  const moves = [];
  const { type, color } = piece;

  switch (type) {
    case 'P':
      moves.push(...getPawnMoves(row, col, color));
      break;
    case 'R':
      moves.push(...getRookMoves(row, col, color));
      break;
    case 'B':
      moves.push(...getBishopMoves(row, col, color));
      break;
    case 'Q':
      moves.push(...getRookMoves(row, col, color));
      moves.push(...getBishopMoves(row, col, color));
      break;
    case 'N':
      moves.push(...getKnightMoves(row, col, color));
      break;
    case 'K':
      moves.push(...getKingMoves(row, col, color));
      break;
  }

  return moves;
}

function getPawnMoves(row, col, color) {
  const moves = [];
  const direction = color === 'w' ? -1 : 1; // белые вверх (к row 0), чёрные вниз
  const startRow = color === 'w' ? 6 : 1;

  // Вперёд на 1 клетку
  const newRow = row + direction;
  if (isInBounds(newRow, col) && !board[newRow][col]) {
    moves.push({ row: newRow, col });

    // Вперёд на 2 клетки из начальной позиции
    const doubleRow = row + direction * 2;
    if (row === startRow && !board[doubleRow][col]) {
      moves.push({ row: doubleRow, col });
    }
  }

  // Взятие по диагонали
  for (const dc of [-1, 1]) {
    const captureCol = col + dc;
    if (isInBounds(newRow, captureCol)) {
      const target = board[newRow][captureCol];
      if (target && target.color !== color) {
        moves.push({ row: newRow, col: captureCol });
      }
    }
  }

  return moves;
}

function getRookMoves(row, col, color) {
  const moves = [];
  const directions = [[0, 1], [0, -1], [1, 0], [-1, 0]];

  for (const [dr, dc] of directions) {
    let r = row + dr;
    let c = col + dc;
    while (isInBounds(r, c)) {
      const target = board[r][c];
      if (!target) {
        moves.push({ row: r, col: c });
      } else {
        if (target.color !== color) {
          moves.push({ row: r, col: c });
        }
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return moves;
}

function getBishopMoves(row, col, color) {
  const moves = [];
  const directions = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  for (const [dr, dc] of directions) {
    let r = row + dr;
    let c = col + dc;
    while (isInBounds(r, c)) {
      const target = board[r][c];
      if (!target) {
        moves.push({ row: r, col: c });
      } else {
        if (target.color !== color) {
          moves.push({ row: r, col: c });
        }
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return moves;
}

function getKnightMoves(row, col, color) {
  const moves = [];
  const offsets = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];

  for (const [dr, dc] of offsets) {
    const r = row + dr;
    const c = col + dc;
    if (isInBounds(r, c)) {
      const target = board[r][c];
      if (!target || target.color !== color) {
        moves.push({ row: r, col: c });
      }
    }
  }

  return moves;
}

function getKingMoves(row, col, color) {
  const moves = [];
  const offsets = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1], [0, 1],
    [1, -1], [1, 0], [1, 1],
  ];

  for (const [dr, dc] of offsets) {
    const r = row + dr;
    const c = col + dc;
    if (isInBounds(r, c)) {
      const target = board[r][c];
      if (!target || target.color !== color) {
        moves.push({ row: r, col: c });
      }
    }
  }

  return moves;
}

function isInBounds(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

// ===== Проверка шаха и мата =====
function isKingInCheck(color) {
  // Найти короля
  let kingRow = -1, kingCol = -1;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.type === 'K' && piece.color === color) {
        kingRow = r;
        kingCol = c;
        break;
      }
    }
    if (kingRow !== -1) break;
  }

  if (kingRow === -1) return false;

  // Проверить, атакован ли король какой-либо фигурой противника
  const enemyColor = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.color === enemyColor) {
        const attacks = getAttacks(r, c);
        if (attacks.some(a => a.row === kingRow && a.col === kingCol)) {
          return true;
        }
      }
    }
  }

  return false;
}

// Получить все атаки фигуры (без учёта шаха своему королю)
function getAttacks(row, col) {
  const piece = board[row][col];
  if (!piece) return [];

  const attacks = [];
  const { type, color } = piece;

  switch (type) {
    case 'P': {
      const direction = color === 'w' ? -1 : 1;
      for (const dc of [-1, 1]) {
        const r = row + direction;
        const c = col + dc;
        if (isInBounds(r, c)) {
          attacks.push({ row: r, col: c });
        }
      }
      break;
    }
    case 'R':
      attacks.push(...getRookMoves(row, col, color));
      break;
    case 'B':
      attacks.push(...getBishopMoves(row, col, color));
      break;
    case 'Q':
      attacks.push(...getRookMoves(row, col, color));
      attacks.push(...getBishopMoves(row, col, color));
      break;
    case 'N':
      attacks.push(...getKnightMoves(row, col, color));
      break;
    case 'K':
      attacks.push(...getKingMoves(row, col, color));
      break;
  }

  return attacks;
}

function isCheckmate(color) {
  // Мат = король под шахом И нет легальных ходов для спасения
  if (!isKingInCheck(color)) return false;

  // Проверить, есть ли хоть один легальный ход у любой фигуры цвета
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (piece && piece.color === color) {
        const moves = getValidMoves(r, c);
        for (const move of moves) {
          // Пробуем сделать ход и проверяем, спасает ли он от шаха
          const savedTarget = board[move.row][move.col];
          const savedSource = board[r][c];
          board[move.row][move.col] = savedSource;
          board[r][c] = null;

          const stillInCheck = isKingInCheck(color);

          // Откат
          board[r][c] = savedSource;
          board[move.row][move.col] = savedTarget;

          if (!stillInCheck) {
            return false; // Еласающий ход найден — не мат
          }
        }
      }
    }
  }

  return true; // Нет спасающих ходов — мат
}

// ===== Живая доска (отключена) =====
function updateLivingBoard(solvedCount) {
  // Стадии оживления убраны — доска не меняется между задачами
}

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

    // Этап 1: Фигуры разлетаются как звёзды (плавно и нежно)
    pieces.forEach((piece, i) => {
      const pieceRect = piece.getBoundingClientRect();
      const pieceX = pieceRect.left + pieceRect.width / 2;
      const pieceY = pieceRect.top + pieceRect.height / 2;

      // Направление от центра к фигуре + случайный разброс
      const angle = Math.atan2(pieceY - centerY, pieceX - centerX) + (Math.random() - 0.5) * 0.6;
      const distance = 350 + Math.random() * 450;

      const endX = Math.cos(angle) * distance;
      const endY = Math.sin(angle) * distance;
      const rotation = (Math.random() - 0.5) * 720;
      const duration = 3500 + Math.random() * 700;

      // Задержка для эффекта волны (более плавная)
      const delay = i * 250;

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

    // Этап 2: Клетки превращаются в звёзды и плавно разлетаются
    setTimeout(() => {
      const cells = Array.from(boardElement.querySelectorAll('.cell'));

      cells.forEach((cell, i) => {
        const cellRect = cell.getBoundingClientRect();
        const cellX = cellRect.left + cellRect.width / 2;
        const cellY = cellRect.top + cellRect.height / 2;

        // Направление — вверх и в стороны (к небу)
        const angle = Math.atan2(cellY - centerY, cellX - centerX) + (Math.random() - 0.5) * 0.8;
        const distance = 400 + Math.random() * 500;

        const endX = Math.cos(angle) * distance;
        const endY = Math.sin(angle) * distance - 100; // чуть вверх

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

        // Сначала звезда проявляется
        requestAnimationFrame(() => {
          star.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
          star.style.opacity = '1';
          star.style.transform = 'scale(1.2)';
        });

        // Потом разлетается
        setTimeout(() => {
          const duration = 2200 + Math.random() * 800;
          const delay = (i % 8) * 80 + Math.random() * 150;
          star.style.transition = `all ${duration}ms cubic-bezier(0.25, 0.1, 0.25, 1)`;
          star.style.transitionDelay = `${delay}ms`;
          star.style.transform = `translate(${endX}px, ${endY}px) scale(0.2)`;
          star.style.opacity = '0.3';
          setTimeout(() => star.remove(), duration + delay + 200);
        }, 600);

        // Скрываем оригинальную клетку
        cell.style.transition = 'opacity 0.8s ease';
        cell.style.opacity = '0';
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
        <button class="cat-dialog__close" id="catDialogClose">Закрыть</button>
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
      name: 'Абрикос',
      color: 'orange',
      flowers: '🌹🌹🌹🌹🌹🌹🌹',
      tooltip: 'Хочу сказать кое-что важное... 🧡',
      dialog: 'Катерина, ты — самый тёплый свет в моей жизни, как утреннее солнце',
      pos: 1,
    },
    {
      name: 'Серебро',
      color: 'grey',
      flowers: '🌷🌷🌷🌷🌷🌷🌷',
      tooltip: 'Мяу! Есть секрет 🐱',
      dialog: 'Рядом с тобой даже самая тихая ночь наполняется смыслом',
      pos: 2,
    },
    {
      name: 'Малинка',
      color: 'pink',
      flowers: '🌺🌺🌺🌺🌺🌺🌺',
      tooltip: 'Подойди ближе! ✨',
      dialog: 'Ты — нежность, которая делает каждый мой день лучше',
      pos: 3,
    },
  ];

  const stage = document.getElementById('catsStage');
  const catsRow = document.getElementById('catsRow');
  const assemblyContainer = document.getElementById('starAssembly');
  const catDialog = document.getElementById('catDialog');
  const catDialogText = document.getElementById('catDialogText');
  const catDialogClose = document.getElementById('catDialogClose');

  // Функция показа нижней плашки с пожеланием
  function showBottomSheet(message) {
    catDialogText.textContent = message;
    catDialog.classList.add('cat-dialog--visible');
  }

  // Закрытие плашки
  catDialogClose.addEventListener('click', () => {
    catDialog.classList.remove('cat-dialog--visible');
  });
  catDialog.addEventListener('click', (e) => {
    if (e.target === catDialog) {
      catDialog.classList.remove('cat-dialog--visible');
    }
  });

  // Проверка — все ли котики просмотрены
  function checkAllCatsViewed() {
    if (viewedCats.size >= totalCats) {
      const btn = document.getElementById('btnMore');
      btn.classList.add('btn-more--visible');
    }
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
        <div class="cat__tail"></div>
      </div>
      <span class="cat__name">${cat.name}</span>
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


// ===== Слой 2: Мини-игра — Полоса препятствий =====
let minigameKeyHandler = null;
let minigameKeyUpHandler = null;
let minigameRAF = null;
let minigameState = null;
let minigameLastTime = 0;

function showMinigame() {
  setTheme('minigame');
  const layer = document.getElementById('minigameLayer');

  layer.innerHTML = `
    <h2 class="minigame__title">Помоги котику добраться до финиша! 🐱</h2>
    <p class="minigame__hint">↑ — перепрыгнуть низкие препятствия | ↓ — пригнуться от высоких</p>
    <div class="obstacle-game" id="obstacleGame">
      <div class="obstacle-game__progress">
        <div class="obstacle-game__progress-fill" id="obstacleProgressFill"></div>
        <div class="obstacle-game__progress-cat">🐱</div>
      </div>
      <div class="obstacle-game__track" id="obstacleGameTrack">
        <div class="obstacle-game__ground"></div>
        <div class="obstacle-game__cat" id="obstacleCat">🐱</div>
        <div class="obstacle-game__goal" id="obstacleGoal">🏁</div>
      </div>
    </div>
    <div class="minigame__error" id="minigameError"></div>
  `;

  layer.classList.add('minigame-layer--visible');

  // Инициализация состояния игры
  minigameState = {
    progress: 0,          // прогресс дистанции (0-100)
    obstacles: [],        // массив препятствий
    speed: 35,            // скорость движения препятствий (% в секунду)
    progressSpeed: 6,     // скорость заполнения прогресса (% в секунду)
    spawnTimer: 0,
    spawnInterval: 1.8,   // секунд между спавнами
    running: true,
    finishing: false,     // финишная черта движется к котику
    goalX: 105,           // позиция финиша по X (%)
    // Анимация котика через JS
    catY: 0,              // текущее смещение по Y (прыжок)
    catScaleY: 1,         // текущий масштаб по Y (присед)
    catAction: null,      // 'jump' | 'duck' | null
    catActionStart: 0,    // timestamp начала действия
  };

  minigameLastTime = performance.now();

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

  // Запуск игрового цикла на requestAnimationFrame
  minigameRAF = requestAnimationFrame(gameLoop);
}

function doJump() {
  if (!minigameState || minigameState.catAction !== null) return;
  minigameState.catAction = 'jump';
  minigameState.catActionElapsed = 0;
}

function doDuck() {
  if (!minigameState || minigameState.catAction !== null) return;
  minigameState.catAction = 'duck';
  minigameState.catActionElapsed = 0;
}

function gameLoop(timestamp) {
  if (!minigameState || !minigameState.running) return;

  // Delta-time в секундах (ограничение для защиты от скачков)
  const dt = Math.min((timestamp - minigameLastTime) / 1000, 0.1);
  minigameLastTime = timestamp;

  const state = minigameState;

  // --- Обновление позиции котика ---
  updateCatPosition(dt);

  // --- Прогресс дистанции ---
  if (!state.finishing) {
    state.progress += state.progressSpeed * dt;
    const fill = document.getElementById('obstacleProgressFill');
    const runner = document.querySelector('.obstacle-game__progress-cat');
    if (fill) fill.style.width = Math.min(state.progress, 100) + '%';
    if (runner) runner.style.left = Math.min(state.progress, 100) + '%';

    // Дистанция пройдена — запускаем финишную черту
    if (state.progress >= 100) {
      state.finishing = true;
      const goal = document.getElementById('obstacleGoal');
      if (goal) goal.classList.add('obstacle-game__goal--visible');
    }
  } else {
    // Финишная черта движется к котику
    state.goalX -= state.speed * dt;
    const goal = document.getElementById('obstacleGoal');
    if (goal) {
      goal.style.left = state.goalX + '%';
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
  for (let i = state.obstacles.length - 1; i >= 0; i--) {
    const obs = state.obstacles[i];
    obs.x -= state.speed * dt;
    obs.el.style.left = obs.x + '%';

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
    const jumpHeight = 55;
    state.catY = -jumpHeight * Math.sin(progress * Math.PI);

    if (progress >= 1) {
      state.catY = 0;
      state.catAction = null;
      state.catActionElapsed = 0;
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
    }
  }
}

function renderCat() {
  const cat = document.getElementById('obstacleCat');
  if (!cat) return;
  const state = minigameState;
  cat.style.transform = `translateY(${state.catY}px) scaleY(${state.catScaleY})`;
}

function shrinkRect(rect, factor) {
  const width = rect.width * factor;
  const height = rect.height * factor;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return {
    left: cx - width / 2,
    right: cx + width / 2,
    top: cy - height / 2,
    bottom: cy + height / 2,
  };
}

function checkCollisions() {
  const cat = document.getElementById('obstacleCat');
  const track = document.getElementById('obstacleGameTrack');
  if (!cat || !track) return;

  const state = minigameState;
  const catRect = shrinkRect(cat.getBoundingClientRect(), 0.6);

  for (const obs of state.obstacles) {
    const obsRect = shrinkRect(obs.el.getBoundingClientRect(), 0.65);

    // Проверка пересечения
    const overlapX = catRect.right > obsRect.left && catRect.left < obsRect.right;
    const overlapY = catRect.bottom > obsRect.top && catRect.top < obsRect.bottom;

    if (overlapX && overlapY) {
      // Проверяем, спасает ли прыжок/присед
      if (obs.type === 'ground' && state.catY < -30) {
        continue; // Перепрыгнул
      }
      if (obs.type === 'air' && state.catScaleY < 0.7) {
        continue; // Пригнулся
      }
      gameOver();
      return;
    }
  }
}

function spawnObstacle() {
  if (!minigameState) return;

  const track = document.getElementById('obstacleGameTrack');
  if (!track) return;

  const el = document.createElement('div');
  el.classList.add('obstacle-game__obstacle');

  // Два типа: низкие (прыжок) и высокие (присед)
  const isGround = Math.random() < 0.55; // 55% низкие, 45% высокие

  if (isGround) {
    el.classList.add('obstacle-game__obstacle--ground');
    const obstacles = ['🌵', '🪨', '🍄'];
    el.textContent = obstacles[Math.floor(Math.random() * obstacles.length)];
  } else {
    el.classList.add('obstacle-game__obstacle--air');
    const obstacles = ['🦋', '🐦', '🍃'];
    el.textContent = obstacles[Math.floor(Math.random() * obstacles.length)];
  }

  el.style.left = '105%';
  track.appendChild(el);

  minigameState.obstacles.push({
    x: 105,
    el: el,
    type: isGround ? 'ground' : 'air',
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

  // Показываем кнопку рестарта
  setTimeout(() => {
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

  const finish = document.createElement('div');
  finish.className = 'finish-title';
  finish.textContent = 'ФИНИШ';
  layer.appendChild(finish);
  requestAnimationFrame(() => finish.classList.add('finish-title--visible'));

  const burst = document.createElement('div');
  burst.className = 'finish-confetti';
  layer.appendChild(burst);

  const items = ['♥', '✦', '★', '❤', '✧', '♡', '❋', '✿'];
  const colors = ['#ff6b9d', '#f5a623', '#8e9aaf', '#ffd700', '#ff9999', '#b3cde0'];

  for (let i = 0; i < 60; i++) {
    setTimeout(() => {
      const confetti = document.createElement('div');
      confetti.classList.add('confetti');
      confetti.textContent = items[Math.floor(Math.random() * items.length)];
      confetti.style.left = Math.random() * 100 + '%';
      confetti.style.fontSize = (1 + Math.random() * 1.5) + 'rem';
      confetti.style.color = colors[Math.floor(Math.random() * colors.length)];
      confetti.style.animationDuration = (2.5 + Math.random() * 2.5) + 's';
      confetti.style.animationDelay = Math.random() * 0.4 + 's';
      burst.appendChild(confetti);
      setTimeout(() => confetti.remove(), 6000);
    }, i * 35);
  }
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

  // 5.5: кроссфейд в письмо — письмо проявляется, пока гаснет мини-игра
  setTimeout(() => {
    showLetter();
    cleanupMinigame();
  }, 2300);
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
  const fill = document.getElementById('obstacleProgressFill');
  const runner = document.querySelector('.obstacle-game__progress-cat');
  if (fill) fill.style.width = '0%';
  if (runner) runner.style.left = '0%';

  // Сбросить финиш
  const goal = document.getElementById('obstacleGoal');
  if (goal) {
    goal.classList.remove('obstacle-game__goal--visible');
    goal.style.left = '110%';
  }

  // Сбросить котика
  const cat = document.getElementById('obstacleCat');
  if (cat) cat.style.transform = '';

  // Пересоздать state
  minigameState = {
    progress: 0,
    obstacles: [],
    speed: 35,
    progressSpeed: 6,
    spawnTimer: 0,
    spawnInterval: 1.8,
    running: true,
    finishing: false,
    goalX: 105,
    catY: 0,
    catScaleY: 1,
    catAction: null,
    catActionStart: 0,
  };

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

  // Обнулить state
  minigameState = null;

  // Скрыть слой
  const layer = document.getElementById('minigameLayer');
  if (layer) {
    layer.classList.remove('minigame-layer--visible');
  }
}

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

// ===== Музыка: 4 темы по этапам (3.1 + 3.2 + 5.7) =====
let audioContext = null;
let musicGainNode = null;   // мастер-громкость
let themeGainNode = null;   // громкость текущей темы (для кроссфейда)
let musicLoopTimer = null;  // таймер повтора текущей темы
let activeOscillators = []; // ноты, которые ещё звучат
let currentTheme = null;    // тема, которая играет сейчас
let pendingTheme = 'chess'; // тема для следующей сцены
let musicStarted = false;

// Ноты: freq (Гц), dur (сек), type (форма волны), gain (громкость ноты)
const THEMES = {
  // Шахматы — загадочный космос: медленное низкое арпеджио, sine
  chess: [
    { freq: 110.00, dur: 1.6 }, // A2
    { freq: 164.81, dur: 1.6 }, // E3
    { freq: 220.00, dur: 1.6 }, // A3
    { freq: 261.63, dur: 1.6 }, // C4
    { freq: 220.00, dur: 1.6 }, // A3
    { freq: 164.81, dur: 1.6 }, // E3
    { freq: 130.81, dur: 1.6 }, // C3
    { freq: 196.00, dur: 1.6 }, // G3
  ],
  // Котики — игривая: прыгучая мелодия, выше октавой, стаккато
  cats: [
    { freq: 523.25, dur: 0.2, type: 'triangle' }, // C5
    { freq: 659.25, dur: 0.2, type: 'triangle' }, // E5
    { freq: 783.99, dur: 0.3, type: 'triangle' }, // G5
    { freq: 659.25, dur: 0.2, type: 'triangle' }, // E5
    { freq: 880.00, dur: 0.3, type: 'triangle' }, // A5
    { freq: 783.99, dur: 0.2, type: 'triangle' }, // G5
    { freq: 659.25, dur: 0.2, type: 'triangle' }, // E5
    { freq: 523.25, dur: 0.3, type: 'triangle' }, // C5
    { freq: 587.33, dur: 0.2, type: 'triangle' }, // D5
    { freq: 659.25, dur: 0.2, type: 'triangle' }, // E5
    { freq: 587.33, dur: 0.2, type: 'triangle' }, // D5
    { freq: 523.25, dur: 0.4, type: 'triangle' }, // C5
  ],
  // Мини-игра — быстрая и весёлая: короткие ноты с бас-пульсом
  minigame: [
    { freq: 261.63, dur: 0.15, type: 'square', gain: 0.10 }, // C4
    { freq: 523.25, dur: 0.15, type: 'square', gain: 0.10 }, // C5
    { freq: 659.25, dur: 0.15, type: 'square', gain: 0.10 }, // E5
    { freq: 523.25, dur: 0.15, type: 'square', gain: 0.10 }, // C5
    { freq: 329.63, dur: 0.15, type: 'square', gain: 0.10 }, // E4
    { freq: 659.25, dur: 0.15, type: 'square', gain: 0.10 }, // E5
    { freq: 783.99, dur: 0.15, type: 'square', gain: 0.10 }, // G5
    { freq: 659.25, dur: 0.15, type: 'square', gain: 0.10 }, // E5
    { freq: 349.23, dur: 0.15, type: 'square', gain: 0.10 }, // F4
    { freq: 698.46, dur: 0.15, type: 'square', gain: 0.10 }, // F5
    { freq: 880.00, dur: 0.15, type: 'square', gain: 0.10 }, // A5
    { freq: 698.46, dur: 0.15, type: 'square', gain: 0.10 }, // F5
    { freq: 392.00, dur: 0.15, type: 'square', gain: 0.10 }, // G4
    { freq: 783.99, dur: 0.15, type: 'square', gain: 0.10 }, // G5
    { freq: 659.25, dur: 0.15, type: 'square', gain: 0.10 }, // E5
    { freq: 523.25, dur: 0.30, type: 'square', gain: 0.10 }, // C5
  ],
  // Письмо — нежная: мягкая медленная тема, тёплый тон
  letter: [
    { freq: 349.23, dur: 1.2 }, // F4
    { freq: 440.00, dur: 1.2 }, // A4
    { freq: 523.25, dur: 1.6 }, // C5
    { freq: 440.00, dur: 1.2 }, // A4
    { freq: 392.00, dur: 1.2 }, // G4
    { freq: 349.23, dur: 1.6 }, // F4
    { freq: 329.63, dur: 1.2 }, // E4
    { freq: 349.23, dur: 1.6 }, // F4
  ],
};

// Длительность одного проигрыша темы в секундах
function themeDuration(name) {
  return THEMES[name].reduce((sum, note) => sum + note.dur, 0);
}

// Планирует один проигрыш темы на общей шине темы; возвращает время окончания
function scheduleThemePass(name, gainNode, startTime) {
  let time = startTime;

  THEMES[name].forEach((note) => {
    if (note.freq) {
      const osc = audioContext.createOscillator();
      const noteGain = audioContext.createGain();
      const level = note.gain != null ? note.gain : 0.3;

      osc.type = note.type || 'sine';
      osc.frequency.setValueAtTime(note.freq, time);

      noteGain.gain.setValueAtTime(level, time);
      noteGain.gain.exponentialRampToValueAtTime(0.01, time + note.dur * 0.9);

      osc.connect(noteGain);
      noteGain.connect(gainNode);

      osc.start(time);
      osc.stop(time + note.dur);

      activeOscillators.push(osc);
      osc.onended = () => {
        const i = activeOscillators.indexOf(osc);
        if (i !== -1) activeOscillators.splice(i, 1);
      };
    }
    time += note.dur;
  });

  return time;
}

// Зацикливает текущую тему: проигрыш → пауза 2 сек → повтор
function startThemeLoop(name) {
  if (musicLoopTimer) {
    clearTimeout(musicLoopTimer);
    musicLoopTimer = null;
  }
  if (!audioContext || !themeGainNode || !THEMES[name]) return;

  const startTime = audioContext.currentTime + 0.05;
  scheduleThemePass(name, themeGainNode, startTime);

  const playMs = (themeDuration(name) + 2) * 1000; // тема + пауза 2 сек
  musicLoopTimer = setTimeout(() => {
    if (currentTheme === name) startThemeLoop(name);
  }, playMs);
}

// Смена темы с длинным кроссфейдом (новая начинается с начала)
function setTheme(name) {
  pendingTheme = name;
  if (!audioContext || !musicGainNode) return; // музыка ещё не запущена — запомнили
  if (currentTheme === name) return;

  const now = audioContext.currentTime;
  const fade = 2.5;

  // Плавно гасим старую тему
  if (themeGainNode) {
    const oldGain = themeGainNode;
    oldGain.gain.cancelScheduledValues(now);
    oldGain.gain.setValueAtTime(oldGain.gain.value, now);
    oldGain.gain.linearRampToValueAtTime(0, now + fade);
    setTimeout(() => {
      try { oldGain.disconnect(); } catch (e) { /* уже отключена */ }
    }, (fade + 0.3) * 1000);
  }

  if (musicLoopTimer) {
    clearTimeout(musicLoopTimer);
    musicLoopTimer = null;
  }

  // Заводим новую тему
  currentTheme = name;
  themeGainNode = audioContext.createGain();
  themeGainNode.gain.setValueAtTime(0, now);
  themeGainNode.gain.linearRampToValueAtTime(1, now + fade);
  themeGainNode.connect(musicGainNode);

  startThemeLoop(name);
}

// Автозапуск музыки при первом действии пользователя (обходит autoplay-политику)
function setupMusicAutostart() {
  const events = ['pointerdown', 'touchstart', 'keydown'];
  const handler = () => {
    startMusic();
    events.forEach((ev) => document.removeEventListener(ev, handler, true));
  };
  events.forEach((ev) => document.addEventListener(ev, handler, true));
}

function startMusic() {
  if (musicStarted) return;

  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();

    musicGainNode = audioContext.createGain();
    musicGainNode.connect(audioContext.destination);

    // Fade-in мастера 2 сек
    musicGainNode.gain.setValueAtTime(0, audioContext.currentTime);
    musicGainNode.gain.linearRampToValueAtTime(0.15, audioContext.currentTime + 2);

    musicStarted = true;
    setTheme(pendingTheme || 'chess');
  } catch (e) {
    // Web Audio API не поддерживается — тихо игнорируем
  }
}

// ===== Запуск =====
setupDebugMode();
setupMusicAutostart();
init();
