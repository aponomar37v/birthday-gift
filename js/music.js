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

