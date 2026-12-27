// ===== Главное меню «Космошахматы» =====
// Клик по кнопке — единственное событие меню; повторные клики отсечёт граф
function setupMenu() {
  const playBtn = document.getElementById('menuPlay');
  if (playBtn) {
    playBtn.addEventListener('click', () => dispatch('play'));
  }
}

function showMainMenu() {
  const menu = document.getElementById('menuLayer');
  if (!menu) return;

  // Меню перекрывает звёздный фон body — не анимируем его вхолостую
  setStarsPaused(true);

  // Появление после первой отрисовки (чтобы сработал переход)
  requestAnimationFrame(() => menu.classList.add('menu-layer--visible'));
}

function hideMainMenu() {
  const menu = document.getElementById('menuLayer');
  if (menu) menu.classList.remove('menu-layer--visible');
  setStarsPaused(false);
}

// Звёздный фон body не крутим, когда его закрывает непрозрачный слой
// (меню/мини-игра/письмо). Класс переключаем из JS, а не через :has(),
// чтобы не платить за инвалидацию селектора при мутациях DOM в сцене.
function setStarsPaused(paused) {
  document.body.classList.toggle('body--stars-paused', !!paused);
}

// Показываем игровой экран (заголовок задачи и доску) поверх звёздного фона
function showGameContainer() {
  const container = document.querySelector('.container');
  if (container) container.classList.add('container--visible');
}

// Вход в меню и выход из него — рёбра графа состояний
registerState('menu', {
  enter: showMainMenu,
  exit: hideMainMenu,
});
