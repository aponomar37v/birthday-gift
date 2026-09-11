// ===== Главное меню «Космошахматы» =====
function showMainMenu() {
  const menu = document.getElementById('menuLayer');
  if (!menu) return;

  const playBtn = document.getElementById('menuPlay');
  if (playBtn) {
    playBtn.addEventListener('click', startGame, { once: true });
  }

  // Появление после первой отрисовки (чтобы сработал переход)
  requestAnimationFrame(() => menu.classList.add('menu-layer--visible'));
}

function hideMainMenu() {
  const menu = document.getElementById('menuLayer');
  if (menu) menu.classList.remove('menu-layer--visible');
}

// Старт игры: прячем меню и запускаем первую задачу
function startGame() {
  hideMainMenu();
  init();
}
