// ===== Главное меню «Космошахматы» =====
function showMainMenu() {
  const menu = document.getElementById('menuLayer');
  if (!menu) return;

  const playBtn = document.getElementById('menuPlay');
  if (playBtn) {
    playBtn.addEventListener('click', startGame, { once: true });
  }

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

// Старт игры: прячем меню и запускаем первую задачу
function startGame() {
  hideMainMenu();
  showGameContainer();
  // После меню запускаем основную тему (шахматы) — она входит с такта 8
  startMainTheme('chess');
  init();
}
