/**
 * Космошахматы — Фаза 2: 3 задачки на мат
 * Пользователь ставит мат белыми. Чёрные фигуры не ходят.
 */

// ===== Клетки и фигуры доски создаются один раз, далее только обновляются =====
let cellElements = []; // [row][col] -> div.cell

function ensureBoardCells(boardElement) {
  if (cellElements.length === 8) return;

  boardElement.innerHTML = '';
  cellElements = [];

  for (let row = 0; row < 8; row++) {
    const rowEls = [];
    for (let col = 0; col < 8; col++) {
      const cell = document.createElement('div');
      const isLight = (row + col) % 2 === 0;
      cell.classList.add('cell', isLight ? 'cell--light' : 'cell--dark');
      cell.dataset.row = row;
      cell.dataset.col = col;
      boardElement.appendChild(cell);
      rowEls.push(cell);
    }
    cellElements.push(rowEls);
  }
}

function updateBoardPieces() {
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cell = cellElements[row][col];
      const piece = board[row][col];
      let svg = cell.querySelector('svg.piece');

      if (!piece) {
        if (svg) svg.remove();
        continue;
      }

      if (!svg) {
        svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 45 45');
        svg.classList.add('piece');
        const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
        svg.appendChild(use);
        cell.appendChild(svg);
      }

      svg.classList.toggle('piece--white', piece.color === 'w');
      svg.classList.toggle('piece--black', piece.color === 'b');
      svg.querySelector('use').setAttribute('href', `#piece-${piece.color}${piece.type}`);
    }
  }
}

function updateHighlights() {
  const valid = new Set();
  if (selectedCell) {
    for (const move of getValidMoves(selectedCell.row, selectedCell.col)) {
      valid.add(move.row * 8 + move.col);
    }
  }

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cell = cellElements[row][col];
      const isSelected = !!selectedCell && selectedCell.row === row && selectedCell.col === col;
      cell.classList.toggle('cell--selected', isSelected);
      cell.classList.remove('cell--valid-move', 'cell--valid-capture');

      if (!valid.has(row * 8 + col)) continue;
      const target = board[row][col];
      cell.classList.add(target && target.color === 'b' ? 'cell--valid-capture' : 'cell--valid-move');
    }
  }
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

// ===== Инициализация =====
function init() {
  currentPuzzleIndex = 0;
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
}

// ===== Отрисовка доски =====
// Клетки создаются один раз, при рендере обновляются только фигуры и подсветка.
function renderBoard() {
  const boardElement = document.getElementById('board');
  ensureBoardCells(boardElement);
  updateBoardPieces();
  updateHighlights();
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
        playChessSound('select');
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
        playChessSound('error');
        renderBoard();
      }
    }
  });
}

// ===== Выполнение хода =====
// Снимок доски для отката неудачного хода
function snapshotBoard() {
  return board.map(row => row.map(cell => (cell ? { ...cell } : null)));
}

// Откат к снимку: звук ошибки и перерисовка доски
function rollbackMove(snapshot) {
  board = snapshot;
  renderBoard();
  playChessSound('error');
}

function makeMove(fromRow, fromCol, toRow, toCol) {
  const piece = board[fromRow][fromCol];
  const captured = board[toRow][toCol];

  // Снимок для отката, если ход не приведёт к мату
  const prevBoard = snapshotBoard();

  // Перемещение фигуры
  board[toRow][toCol] = piece;
  board[fromRow][fromCol] = null;

  // Проверка: не подставил ли я своего короля под шах
  if (isKingInCheck('w')) {
    selectedCell = null;
    rollbackMove(prevBoard);
    return;
  }

  selectedCell = null;

  // Проверка результата
  if (isCheckmate('b')) {
    // Мат! Задача решена
    renderBoard();
    playChessSound(captured ? 'capture' : 'move');
    playSuccessAnimation();
    // На последней задаче перезвон заменяет звук перехода к котикам
    if (currentPuzzleIndex < PUZZLES.length - 1) {
      playCheckmateChime();
    }
    showCosmicPopup('Мат! 🎉 Задача решена!', 2500);

    advanceAfterCheckmate();
  } else if (isKingInCheck('b')) {
    // Шах, но не мат — откат
    rollbackMove(prevBoard);
    showCosmicPopup('Шах, но не мат!', 1800);
  } else {
    // Обычный ход — не мат
    rollbackMove(prevBoard);
    showCosmicPopup('Попробуй ещё раз!', 1500);
  }
}

// SHAH-1: плавная смена задачи — попап гаснет, доска растворяется и проявляется
function advanceAfterCheckmate() {
  const isLast = currentPuzzleIndex >= PUZZLES.length - 1;
  const boardElement = document.getElementById('board');

  // Даём прочитать «Мат!», затем гасим попап и меняем сцену
  sceneTimeout(() => {
    const popup = document.querySelector('.cosmic-popup');
    if (popup) popup.classList.remove('cosmic-popup--visible');

    if (isLast) {
      startSurprise();
      return;
    }

    // Доска гаснет, внутри паузы подменяем задачу, затем проявляется
    if (boardElement) {
      boardElement.style.transition = 'opacity 0.4s ease';
      boardElement.style.opacity = '0';
    }
    sceneTimeout(() => {
      currentPuzzleIndex++;
      loadPuzzle(currentPuzzleIndex);
      renderBoard();
      updateUI();
      if (boardElement) boardElement.style.opacity = '1';
    }, 450);
  }, 900);
}

// ===== Анимация успеха — золотое свечение доски =====
function playSuccessAnimation() {
  const boardElement = document.getElementById('board');

  // Пульсирующее золотое свечение всей доски
  boardElement.style.transition = 'box-shadow 0.4s ease, filter 0.4s ease';
  boardElement.style.boxShadow = '0 0 40px #ffd700, 0 0 80px rgba(255, 215, 0, 0.5), var(--shadow-lg)';
  boardElement.style.filter = 'brightness(1.2)';

  // Вторая пульсация
  sceneTimeout(() => {
    boardElement.style.boxShadow = '0 0 20px rgba(255, 215, 0, 0.3), var(--shadow-lg)';
    boardElement.style.filter = 'brightness(1.1)';
  }, 400);

  // Возврат к нормальному состоянию
  sceneTimeout(() => {
    boardElement.style.boxShadow = 'var(--shadow-lg)';
    boardElement.style.filter = '';
  }, 900);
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
  sceneTimeout(() => {
    popup.classList.remove('cosmic-popup--visible');
    sceneTimeout(() => popup.remove(), 400);
  }, duration);
}

// ===== Правила ходов =====
// Направления и смещения — в константах, чтобы не пересоздавать массивы на каждый ход
const ROOK_DIRECTIONS = [[0, 1], [0, -1], [1, 0], [-1, 0]];
const BISHOP_DIRECTIONS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT_OFFSETS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const KING_OFFSETS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

// Общий диспетчер: ходы фигуры, а при attacksOnly — только её атаки.
// У всех фигур, кроме пешки, ходы и атаки совпадают.
function getPieceMoves(row, col, color, attacksOnly) {
  const piece = board[row][col];
  if (!piece) return [];

  switch (piece.type) {
    case 'P':
      return attacksOnly ? getPawnAttacks(row, col, color) : getPawnMoves(row, col, color);
    case 'R':
      return getSlidingMoves(row, col, color, ROOK_DIRECTIONS);
    case 'B':
      return getSlidingMoves(row, col, color, BISHOP_DIRECTIONS);
    case 'Q':
      return [
        ...getSlidingMoves(row, col, color, ROOK_DIRECTIONS),
        ...getSlidingMoves(row, col, color, BISHOP_DIRECTIONS),
      ];
    case 'N':
      return getJumpMoves(row, col, color, KNIGHT_OFFSETS);
    case 'K':
      return getJumpMoves(row, col, color, KING_OFFSETS);
    default:
      return [];
  }
}

function getValidMoves(row, col) {
  const piece = board[row][col];
  if (!piece) return [];
  return getPieceMoves(row, col, piece.color, false);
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

// Пешка атакует по диагонали независимо от того, занята ли клетка
function getPawnAttacks(row, col, color) {
  const attacks = [];
  const direction = color === 'w' ? -1 : 1;
  const attackRow = row + direction;

  for (const dc of [-1, 1]) {
    const c = col + dc;
    if (isInBounds(attackRow, c)) {
      attacks.push({ row: attackRow, col: c });
    }
  }

  return attacks;
}

// Скользящие фигуры: ладья и слон
function getSlidingMoves(row, col, color, directions) {
  const moves = [];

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

// Прыгающие фигуры: конь и король
function getJumpMoves(row, col, color, offsets) {
  const moves = [];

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
  return getPieceMoves(row, col, piece.color, true);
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
            return false; // Спасающий ход найден — не мат
          }
        }
      }
    }
  }

  return true; // Нет спасающих ходов — мат
}

