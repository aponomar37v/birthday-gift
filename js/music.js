// ===== Музыка: один непрерывный трек со слоями по сценам (3.1 + 3.2 + 5.7) =====
let audioContext = null;
let musicGainNode = null;    // мастер-громкость
let musicLoopTimer = null;   // таймер постановки следующего проигрыша
let activeOscillators = [];  // ноты, которые ещё звучат
let currentTheme = null;     // сцена, которая играет сейчас
let pendingTheme = 'chess';  // сцена для запуска (до первого жеста)
let musicStarted = false;
let layerGains = {};         // слой -> GainNode (включает/выключает слой)
let loopStartTime = 0;       // время начала текущего проигрыша (audio time)

// Длина одного проигрыша трека в секундах
const LOOP_LEN = 12.8;

// Слои трека. Ноты: t — смещение внутри проигрыша, freq (Гц), dur (сек),
// type (форма волны), gain (громкость ноты).
const LAYERS = {
  // Единая мелодия — звучит всегда
  melody: [
    { t: 0.0, freq: 220.00, dur: 1.6 }, // A3
    { t: 1.6, freq: 261.63, dur: 1.6 }, // C4
    { t: 3.2, freq: 329.63, dur: 1.6 }, // E4
    { t: 4.8, freq: 293.66, dur: 1.6 }, // D4
    { t: 6.4, freq: 261.63, dur: 1.6 }, // C4
    { t: 8.0, freq: 329.63, dur: 1.6 }, // E4
    { t: 9.6, freq: 220.00, dur: 1.6 }, // A3
    { t: 11.2, freq: 196.00, dur: 1.6 }, // G3
  ],
  // Низкий пэд — основа, звучит всегда (Am → F → C → G)
  pad: [
    { t: 0.0, freq: 110.00, dur: 3.2, gain: 0.14 }, // A2
    { t: 3.2, freq: 87.31, dur: 3.2, gain: 0.14 },  // F2
    { t: 6.4, freq: 130.81, dur: 3.2, gain: 0.14 }, // C3
    { t: 9.6, freq: 98.00, dur: 3.2, gain: 0.14 },  // G2
  ],
  // Арпеджио — добавляется у котиков
  arp: [
    { t: 0.0, freq: 220.00, dur: 0.4, type: 'triangle', gain: 0.12 }, // A3
    { t: 0.8, freq: 261.63, dur: 0.4, type: 'triangle', gain: 0.12 }, // C4
    { t: 1.6, freq: 329.63, dur: 0.4, type: 'triangle', gain: 0.12 }, // E4
    { t: 2.4, freq: 440.00, dur: 0.4, type: 'triangle', gain: 0.12 }, // A4
    { t: 3.2, freq: 174.61, dur: 0.4, type: 'triangle', gain: 0.12 }, // F3
    { t: 4.0, freq: 220.00, dur: 0.4, type: 'triangle', gain: 0.12 }, // A3
    { t: 4.8, freq: 261.63, dur: 0.4, type: 'triangle', gain: 0.12 }, // C4
    { t: 5.6, freq: 349.23, dur: 0.4, type: 'triangle', gain: 0.12 }, // F4
    { t: 6.4, freq: 261.63, dur: 0.4, type: 'triangle', gain: 0.12 }, // C4
    { t: 7.2, freq: 329.63, dur: 0.4, type: 'triangle', gain: 0.12 }, // E4
    { t: 8.0, freq: 392.00, dur: 0.4, type: 'triangle', gain: 0.12 }, // G4
    { t: 8.8, freq: 523.25, dur: 0.4, type: 'triangle', gain: 0.12 }, // C5
    { t: 9.6, freq: 196.00, dur: 0.4, type: 'triangle', gain: 0.12 }, // G3
    { t: 10.4, freq: 246.94, dur: 0.4, type: 'triangle', gain: 0.12 }, // B3
    { t: 11.2, freq: 293.66, dur: 0.4, type: 'triangle', gain: 0.12 }, // D4
    { t: 12.0, freq: 392.00, dur: 0.4, type: 'triangle', gain: 0.12 }, // G4
  ],
  // Ритм-пульс — добавляется в мини-игре
  rhythm: [
    { t: 0.0, freq: 130.81, dur: 0.12, type: 'square', gain: 0.07 }, // C3
    { t: 0.8, freq: 98.00, dur: 0.12, type: 'square', gain: 0.07 },  // G2
    { t: 1.6, freq: 130.81, dur: 0.12, type: 'square', gain: 0.07 }, // C3
    { t: 2.4, freq: 98.00, dur: 0.12, type: 'square', gain: 0.07 },  // G2
    { t: 3.2, freq: 130.81, dur: 0.12, type: 'square', gain: 0.07 }, // C3
    { t: 4.0, freq: 98.00, dur: 0.12, type: 'square', gain: 0.07 },  // G2
    { t: 4.8, freq: 130.81, dur: 0.12, type: 'square', gain: 0.07 }, // C3
    { t: 5.6, freq: 98.00, dur: 0.12, type: 'square', gain: 0.07 },  // G2
    { t: 6.4, freq: 130.81, dur: 0.12, type: 'square', gain: 0.07 }, // C3
    { t: 7.2, freq: 98.00, dur: 0.12, type: 'square', gain: 0.07 },  // G2
    { t: 8.0, freq: 130.81, dur: 0.12, type: 'square', gain: 0.07 }, // C3
    { t: 8.8, freq: 98.00, dur: 0.12, type: 'square', gain: 0.07 },  // G2
    { t: 9.6, freq: 130.81, dur: 0.12, type: 'square', gain: 0.07 }, // C3
    { t: 10.4, freq: 98.00, dur: 0.12, type: 'square', gain: 0.07 }, // G2
    { t: 11.2, freq: 130.81, dur: 0.12, type: 'square', gain: 0.07 }, // C3
    { t: 12.0, freq: 98.00, dur: 0.12, type: 'square', gain: 0.07 }, // G2
  ],
  // Мягкая гармония — добавляется в письме
  harmony: [
    { t: 0.0, freq: 329.63, dur: 3.2, gain: 0.10 }, // E4
    { t: 3.2, freq: 349.23, dur: 3.2, gain: 0.10 }, // F4
    { t: 6.4, freq: 392.00, dur: 3.2, gain: 0.10 }, // G4
    { t: 9.6, freq: 246.94, dur: 3.2, gain: 0.10 }, // B3
  ],
};

// Сцена -> активные слои
const SCENES = {
  chess: ['melody', 'pad'],
  cats: ['melody', 'pad', 'arp'],
  minigame: ['melody', 'pad', 'rhythm'],
  letter: ['melody', 'pad', 'harmony'],
};

// Планирует одну ноту на шине слоя
function scheduleNote(note, time, destination) {
  if (!note.freq) return;

  const osc = audioContext.createOscillator();
  const noteGain = audioContext.createGain();
  const level = note.gain != null ? note.gain : 0.22;
  const attack = Math.min(0.08, note.dur * 0.2);

  osc.type = note.type || 'sine';
  osc.frequency.setValueAtTime(note.freq, time);

  noteGain.gain.setValueAtTime(0.0001, time);
  noteGain.gain.linearRampToValueAtTime(level, time + attack);
  noteGain.gain.setValueAtTime(level, time + note.dur * 0.7);
  noteGain.gain.exponentialRampToValueAtTime(0.0001, time + note.dur);

  osc.connect(noteGain);
  noteGain.connect(destination);

  osc.start(time);
  osc.stop(time + note.dur + 0.02);

  activeOscillators.push(osc);
  osc.onended = () => {
    const i = activeOscillators.indexOf(osc);
    if (i !== -1) activeOscillators.splice(i, 1);
  };
}

// Планирует один проигрыш всего трека (все слои) от времени start
function schedulePass(startTime) {
  Object.keys(LAYERS).forEach((layer) => {
    const destination = layerGains[layer];
    if (!destination) return;
    LAYERS[layer].forEach((note) => scheduleNote(note, startTime + note.t, destination));
  });
}

// Бесшовно ставит следующий проигрыш заранее (без паузы между итерациями)
function scheduleNextPass() {
  loopStartTime += LOOP_LEN;
  schedulePass(loopStartTime);
  musicLoopTimer = setTimeout(scheduleNextPass, (LOOP_LEN - 1) * 1000);
}

function startMusicLoop() {
  if (musicLoopTimer) {
    clearTimeout(musicLoopTimer);
    musicLoopTimer = null;
  }
  loopStartTime = audioContext.currentTime + 0.05;
  schedulePass(loopStartTime);
  musicLoopTimer = setTimeout(scheduleNextPass, (LOOP_LEN - 1) * 1000);
}

// Плавно меняет громкость слоя
function fadeLayer(layer, target, seconds) {
  const g = layerGains[layer];
  if (!g) return;
  const now = audioContext.currentTime;
  g.gain.cancelScheduledValues(now);
  g.gain.setValueAtTime(g.gain.value, now);
  g.gain.linearRampToValueAtTime(target, now + seconds);
}

// Смена сцены: трек не прерывается, просто добавляются/убираются слои
function setTheme(name) {
  pendingTheme = name;
  if (!audioContext || !musicGainNode) return; // музыка ещё не запущена — запомнили
  if (currentTheme === name) return;

  currentTheme = name;
  const active = SCENES[name] || SCENES.chess;
  Object.keys(layerGains).forEach((layer) => {
    const target = active.indexOf(layer) !== -1 ? 1 : 0;
    fadeLayer(layer, target, 1.5);
  });
}

// Мягкий перезвон при мате (не зависит от слоёв и темы)
function playCheckmateChime() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const now = audioContext.currentTime + 0.02;
  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(1, now);
  bus.connect(audioContext.destination);

  [1046.50, 1318.51, 1567.98].forEach((freq, i) => {
    const t = now + i * 0.13;
    const osc = audioContext.createOscillator();
    const noteGain = audioContext.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    noteGain.gain.setValueAtTime(0.0001, t);
    noteGain.gain.linearRampToValueAtTime(0.10, t + 0.01);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);

    osc.connect(noteGain);
    noteGain.connect(bus);
    osc.start(t);
    osc.stop(t + 1.2);
  });

  setTimeout(() => {
    try { bus.disconnect(); } catch (e) { /* уже отключена */ }
  }, 2000);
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

    // Создаём шины слоёв (пока все выключены)
    layerGains = {};
    Object.keys(LAYERS).forEach((layer) => {
      const g = audioContext.createGain();
      g.gain.setValueAtTime(0, audioContext.currentTime);
      g.connect(musicGainNode);
      layerGains[layer] = g;
    });

    musicStarted = true;
    currentTheme = null;
    startMusicLoop();
    setTheme(pendingTheme || 'chess');
  } catch (e) {
    // Web Audio API не поддерживается — тихо игнорируем
  }
}
