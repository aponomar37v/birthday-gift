// ===== Музыка: сказочный вальс со слоями и своим темпом у сцен (MUZ-1..3) =====
let audioContext = null;
let musicGainNode = null;    // мастер-громкость музыки
let sfxGain = null;          // шина одношотов и интерфейсных звуков
let masterOut = null;        // общий выход: лимитер -> destination
let reverbSend = null;       // посыл на общую реверберацию
let currentTheme = null;     // сцена, которая играет сейчас
let pendingTheme = 'chess';  // сцена для запуска (до первого жеста)
let musicStarted = false;
let layerGains = {};         // слой -> GainNode (включает/выключает слой)

// --- Размер вальса: 3/4, ~90 BPM, 16 тактов (~32 с) ---
const BPM = 90;
const BEAT = 60 / BPM;          // длительность доли, ~0.667 с
const BAR = BEAT * 3;           // такт 3/4, 2 с
const BARS = 16;
const LOOP_LEN = BAR * BARS;    // ~32 с

// --- Внутренние темпы сцен (в рамках общего цикла) ---
const MINI_BEAT = 60 / 120;      // 120 BPM, 0.5 с — мини-игра: быстро и решительно
const MINI_STEP = MINI_BEAT / 2; // восьмая, 0.25 с
const LETTER_BEAT = 60 / 60;     // 60 BPM, 1 с — письмо: нежно и медленно
const LETTER_STEP = LETTER_BEAT / 2; // половинная доля, 0.5 с

// --- Котики: грандиозная праздничная тема 4/4, 105 BPM (14 тактов в 32 с) ---
const CATS_BEAT = 60 / 105;     // 0.571 с
const CATS_BAR = CATS_BEAT * 4; // 2.286 с

// Гармония по тактам: Am – Dm – G – C – F – Dm – E – Am (дважды)
const PROGRESSION = [
  'Am', 'Dm', 'G', 'C', 'F', 'Dm', 'E', 'Am',
  'Am', 'Dm', 'G', 'C', 'F', 'Dm', 'E', 'Am',
];

// Аккорды (струнный пэд) — регистр A3
const CHORDS = {
  Am: [220.00, 261.63, 329.63], // A3 C4 E4
  Dm: [293.66, 349.23, 440.00], // D4 F4 A4
  G:  [246.94, 293.66, 392.00], // B3 D4 G4
  C:  [261.63, 329.63, 392.00], // C4 E4 G4
  F:  [220.00, 261.63, 349.23], // A3 C4 F4
  E:  [246.94, 329.63, 415.30], // B3 E4 G#4
};

// Бас — тоника аккорда
const BASS_NOTES = {
  Am: 110.00, // A2
  Dm: 146.83, // D3
  G:  98.00,  // G2
  C:  130.81, // C3
  F:  87.31,  // F2
  E:  82.41,  // E2
};

// Мелодия шкатулки: [такт, доля, частота, длительность в долях]
const MELODY_NOTES = [
  // Фраза 1 (Am – Dm – G – C)
  [0, 0, 659.25, 1], [0, 1, 880.00, 1], [0, 2, 1046.50, 1],   // E5 A5 C6
  [1, 0, 1174.66, 1], [1, 1, 880.00, 1], [1, 2, 698.46, 1],   // D6 A5 F5
  [2, 0, 587.33, 1], [2, 1, 783.99, 1], [2, 2, 987.77, 1],    // D5 G5 B5
  [3, 0, 1046.50, 1], [3, 1, 783.99, 1], [3, 2, 659.25, 1],   // C6 G5 E5
  // Фраза 2 (F – Dm – E – Am)
  [4, 0, 698.46, 1], [4, 1, 880.00, 1], [4, 2, 1046.50, 1],   // F5 A5 C6
  [5, 0, 1174.66, 1], [5, 1, 880.00, 1], [5, 2, 698.46, 1],   // D6 A5 F5
  [6, 0, 659.25, 1], [6, 1, 830.61, 1], [6, 2, 987.77, 1],    // E5 G#5 B5
  [7, 0, 880.00, 2], [7, 2, 659.25, 1],                       // A5 (полторы доли) E5
  // Фраза 3 — ниже на октаву, мягче
  [8, 0, 440.00, 1], [8, 1, 523.25, 1], [8, 2, 659.25, 1],    // A4 C5 E5
  [9, 0, 587.33, 1], [9, 1, 698.46, 1], [9, 2, 880.00, 1],    // D5 F5 A5
  [10, 0, 493.88, 1], [10, 1, 587.33, 1], [10, 2, 783.99, 1], // B4 D5 G5
  [11, 0, 523.25, 1], [11, 1, 659.25, 1], [11, 2, 783.99, 1], // C5 E5 G5
  // Фраза 4 — возвращение домой без высокого скачка
  [12, 0, 1046.50, 1], [12, 1, 880.00, 1], [12, 2, 698.46, 1], // C6 A5 F5
  [13, 0, 1174.66, 1], [13, 1, 880.00, 1], [13, 2, 698.46, 1],  // D6 A5 F5
  [14, 0, 659.25, 1], [14, 1, 830.61, 1], [14, 2, 987.77, 1],   // E5 G#5 B5
  [15, 0, 880.00, 3],                                          // A5 (весь такт)
];

// --- Котики: грандиозная праздничная тема в фа-мажоре ---
// Гармония: F – Bb – C – F – Dm – Bb – C – F – Bb – C – Dm – Bb – C – C7 (14 тактов)
const CATS_PROGRESSION = ['F', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C', 'F', 'Bb', 'C', 'Dm', 'Bb', 'C', 'C7'];

// Праздничные созвучия (с доминантсептаккордом в конце)
const CHORDS_CATS = {
  F:   [174.61, 220.00, 261.63],          // F3 A3 C4
  Bb:  [233.08, 293.66, 349.23],          // Bb3 D4 F4
  C:   [261.63, 329.63, 392.00],          // C4 E4 G4
  Dm:  [293.66, 349.23, 440.00],          // D4 F4 A4
  C7:  [261.63, 329.63, 392.00, 466.16],  // C4 E4 G4 Bb4
};

const CATS_ROOTS = {
  F:  87.31,  // F2
  Bb: 116.54, // Bb2
  C:  130.81, // C3
  Dm: 146.83, // D3
  C7: 130.81, // C3
};

// Мелодия котиков: [такт, доля, частота, длительность в долях]
const MELODY_CATS = [
  // Фраза 1 (F – Bb – C – F)
  [0, 0, 698.46, 1], [0, 1, 880.00, 1], [0, 2, 1046.50, 2],              // F5 A5 C6
  [1, 0, 1174.66, 1], [1, 1, 1046.50, 1], [1, 2, 932.33, 2],             // D6 C6 Bb5
  [2, 0, 1046.50, 1], [2, 1, 932.33, 1], [2, 2, 783.99, 2],              // C6 Bb5 G5
  [3, 0, 880.00, 1], [3, 1, 698.46, 1], [3, 2, 523.25, 2],               // A5 F5 C5
  // Фраза 2 (Dm – Bb – C – F)
  [4, 0, 587.33, 1], [4, 1, 698.46, 1], [4, 2, 880.00, 2],               // D5 F5 A5
  [5, 0, 932.33, 1], [5, 1, 880.00, 1], [5, 2, 698.46, 2],               // Bb5 A5 F5
  [6, 0, 783.99, 1], [6, 1, 932.33, 1], [6, 2, 1046.50, 1], [6, 3, 932.33, 1], // G5 Bb5 C6 Bb5
  [7, 0, 880.00, 1], [7, 1, 698.46, 1], [7, 2, 880.00, 2],               // A5 F5 A5
  // Фраза 3 — грандиозное завершение (Bb – C – Dm – Bb – C – C7)
  [8, 0, 1174.66, 1], [8, 1, 1046.50, 1], [8, 2, 932.33, 2],             // D6 C6 Bb5
  [9, 0, 1046.50, 1], [9, 1, 932.33, 1], [9, 2, 783.99, 2],              // C6 Bb5 G5
  [10, 0, 880.00, 1], [10, 1, 1174.66, 1], [10, 2, 880.00, 2],           // A5 D6 A5
  [11, 0, 932.33, 1], [11, 1, 1174.66, 1], [11, 2, 932.33, 2],           // Bb5 D6 Bb5
  [12, 0, 1046.50, 1], [12, 1, 932.33, 1], [12, 2, 783.99, 2],           // C6 Bb5 G5
  [13, 0, 1046.50, 1], [13, 1, 783.99, 1], [13, 2, 659.25, 1], [13, 3, 783.99, 1], // C6 G5 E5 G5
];

// Вариация второй половины (для чётных проходов)
const MELODY_CATS_B = [
  [7, 0, 1046.50, 1], [7, 1, 880.00, 1], [7, 2, 698.46, 2],    // C6 A5 F5
  [8, 0, 932.33, 1], [8, 1, 783.99, 1], [8, 2, 698.46, 2],     // Bb5 G5 F5
  [9, 0, 880.00, 1], [9, 1, 698.46, 1], [9, 2, 659.25, 2],     // A5 F5 E5
  [10, 0, 698.46, 1], [10, 1, 880.00, 1], [10, 2, 1046.50, 2], // F5 A5 C6
  [11, 0, 932.33, 1], [11, 1, 783.99, 1], [11, 2, 698.46, 2],  // Bb5 G5 F5
  [12, 0, 880.00, 1], [12, 1, 698.46, 1], [12, 2, 659.25, 2],  // A5 F5 E5
  [13, 0, 1046.50, 1], [13, 1, 880.00, 1], [13, 2, 698.46, 2], // C6 A5 F5
];

// Слои трека. Ноты: t — смещение внутри проигрыша, freq (Гц), dur (сек),
// type (форма волны), gain (громкость ноты), attack (сек, по желанию).
const LAYERS = {
  // Шахматы: музыкальная шкатулка — ведущая мелодия
  melody: MELODY_NOTES.map(([bar, beat, freq, beats]) => ({
    t: bar * BAR + beat * BEAT,
    freq: freq,
    dur: Math.max(0.5, beats * BEAT * 0.95),
    type: 'sine',
    gain: 0.11,
    attack: 0.01,
  })),

  // Шахматы: пэд и бас
  pad: [],
  bass: [],

  // Котики: грандиозная фанфарная тема, брасс, колокольчики, бас и литавры
  melodyCats: MELODY_CATS.map(([bar, beat, freq, beats]) => ({
    t: bar * CATS_BAR + beat * CATS_BEAT,
    freq: freq,
    dur: Math.max(0.4, beats * CATS_BEAT * 0.95),
    type: 'sawtooth',
    gain: 0.085,
    attack: 0.02,
  })),
  brass: [],
  bellsCats: [],
  padCats: [],
  bassCats: [],
  timp: [],

  // Мини-игра: драйвовый аккомпанемент 120 BPM
  drive: [],
  pulse: [],
  bells: [],

  // Письмо: мягкие волны 60 BPM
  softPad: [],
  softStrings: [],
  harpSoft: [],
  leadSoft: [],
};

// --- Базовый аккомпанемент вальса (шахматы) ---
PROGRESSION.forEach((chord, bar) => {
  const start = bar * BAR;
  const tones = CHORDS[chord];

  // Струнный пэд — выдержанный аккорд на весь такт
  tones.forEach((freq) => {
    LAYERS.pad.push({ t: start, freq: freq, dur: BAR * 0.98, type: 'sine', gain: 0.05, attack: 0.45 });
  });

  // Бас — тоника на «раз»
  LAYERS.bass.push({ t: start, freq: BASS_NOTES[chord], dur: BAR * 0.9, type: 'sine', gain: 0.16, attack: 0.02 });
});

// --- Мини-игра: драйвовый аккомпанемент 120 BPM ---
PROGRESSION.forEach((chord, bar) => {
  const start = bar * BAR;
  const tones = CHORDS[chord];
  const root = BASS_NOTES[chord];

  // Остинато-бас восьмыми: тоника на сильных долях, квинта на слабых
  for (let i = 0; i < 8; i++) {
    const isBeat = i % 2 === 0;
    LAYERS.drive.push({
      t: start + i * MINI_STEP,
      freq: isBeat ? root : root * 1.5,
      dur: 0.22,
      type: 'triangle',
      gain: isBeat ? 0.11 : 0.07,
      attack: 0.008,
    });
  }

  // Аккордовые акценты на «раз» и «три»
  [0, 2].forEach((beat) => {
    tones.forEach((freq) => {
      LAYERS.pulse.push({
        t: start + beat * MINI_BEAT,
        freq: freq,
        dur: 0.3,
        type: 'triangle',
        gain: beat === 0 ? 0.07 : 0.06,
        attack: 0.008,
      });
    });
  });

  // Звонкие колокольчики на слабые доли — решительный пульс
  [1, 3].forEach((beat) => {
    LAYERS.bells.push({
      t: start + beat * MINI_BEAT,
      freq: tones[2] * 2,
      dur: 1.0,
      type: 'sine',
      gain: 0.06,
      attack: 0.008,
    });
  });
});

// --- Письмо: мягкие волны 60 BPM, аккорд меняется раз в 4 с ---
for (let g = 0; g < PROGRESSION.length / 2; g++) {
  const start = g * 2 * BAR;
  const tones = CHORDS[PROGRESSION[g * 2]];

  tones.forEach((freq) => {
    LAYERS.softPad.push({ t: start, freq: freq, dur: BAR * 2 * 0.98, type: 'sine', gain: 0.05, attack: 1.4 });
    LAYERS.softStrings.push({ t: start, freq: freq, dur: BAR * 2 * 0.98, type: 'triangle', gain: 0.042, attack: 1.8 });
  });

  // Нежная арфа: живой рисунок восьмыми (8 нот за 4 с)
  const softFigure = [
    tones[0], tones[1], tones[2], tones[0] * 2,
    tones[2], tones[1], tones[0], tones[2],
  ];
  softFigure.forEach((freq, i) => {
    LAYERS.harpSoft.push({
      t: start + i * LETTER_STEP,
      freq: freq,
      dur: 0.9,
      type: 'sine',
      gain: 0.04,
      attack: 0.04,
    });
  });

  // Тихая ведущая линия: две длинные ноты за 4 с
  LAYERS.leadSoft.push({ t: start, freq: tones[2], dur: 1.9, type: 'sine', gain: 0.035, attack: 0.8 });
  LAYERS.leadSoft.push({ t: start + 2 * LETTER_BEAT, freq: tones[1] * 2, dur: 1.9, type: 'sine', gain: 0.035, attack: 0.8 });
}

// --- Котики: грандиозный праздничный аккомпанемент 4/4, 105 BPM ---
CATS_PROGRESSION.forEach((chord, bar) => {
  const start = bar * CATS_BAR;
  const tones = CHORDS_CATS[chord];
  const root = CATS_ROOTS[chord];
  const isCadence = bar >= 12; // последние такты — шире и мощнее

  // Тёплый пэд на весь такт
  tones.forEach((freq) => {
    LAYERS.padCats.push({ t: start, freq: freq, dur: CATS_BAR * 0.98, type: 'sine', gain: 0.045, attack: 0.3 });
  });

  // Мощный бас: тоника на «раз», квинта на «три»
  LAYERS.bassCats.push({ t: start, freq: root, dur: CATS_BAR * 0.9, type: 'sine', gain: 0.16, attack: 0.02 });
  LAYERS.bassCats.push({ t: start + 2 * CATS_BEAT, freq: root * 1.5, dur: 0.45, type: 'sine', gain: 0.09, attack: 0.02 });

  // Фанфарный брасс: аккордовые «хиты» на «раз» и «три»
  [0, 2].forEach((beat) => {
    tones.forEach((freq) => {
      LAYERS.brass.push({
        t: start + beat * CATS_BEAT,
        freq: freq,
        dur: 0.3,
        type: 'sawtooth',
        gain: beat === 0 ? 0.055 : 0.04,
        attack: 0.015,
      });
    });
  });

  // Колокольчики/глокеншпиль: искры на слабые доли
  [1, 3].forEach((beat) => {
    LAYERS.bellsCats.push({
      t: start + beat * CATS_BEAT,
      freq: tones[tones.length - 1] * 2,
      dur: 0.8,
      type: 'sine',
      gain: 0.04,
      attack: 0.006,
    });
  });

  // Литавры/бочка: удар на «раз», в кадансе — ещё и на «три»
  LAYERS.timp.push({ t: start, freq: 95, freqEnd: 45, dur: 0.5, type: 'sine', gain: 0.22, attack: 0.005 });
  if (isCadence) {
    LAYERS.timp.push({ t: start + 2 * CATS_BEAT, freq: 85, freqEnd: 45, dur: 0.45, type: 'sine', gain: 0.16, attack: 0.005 });
  }
});

// --- Варианты слоёв для чётных проходов (MUZ-4.2 + 4.4) ---
// Ключа нет — слой звучит как в LAYERS.
const VARIANTS = { melody: [], melodyCats: [], bass: [], pad: [], harpSoft: [] };

// Мелодия: первая половина как в LAYERS, вторая — спокойная и разреженная
const MELODY_END_B = [
  [8, 0, 880.00, 2], [8, 2, 523.25, 1],   // A5 C5
  [9, 0, 880.00, 2], [9, 2, 698.46, 1],   // A5 F5
  [10, 0, 783.99, 2], [10, 2, 587.33, 1], // G5 D5
  [11, 0, 783.99, 2], [11, 2, 659.25, 1], // G5 E5
  [12, 0, 698.46, 2], [12, 2, 523.25, 1], // F5 C5
  [13, 0, 698.46, 2], [13, 2, 587.33, 1], // F5 D5
  [14, 0, 987.77, 2], [14, 2, 830.61, 1], // B5 G#5
  [15, 0, 880.00, 3],                     // A5 (весь такт)
];

VARIANTS.melody = LAYERS.melody
  .filter((note) => note.t < 8 * BAR)
  .concat(MELODY_END_B.map(([bar, beat, freq, beats]) => ({
    t: bar * BAR + beat * BEAT,
    freq: freq,
    dur: Math.max(0.5, beats * BEAT * 0.95),
    type: 'sine',
    gain: 0.11,
    attack: 0.01,
  })));

PROGRESSION.forEach((chord, bar) => {
  const start = bar * BAR;
  const tones = CHORDS[chord];
  const root = BASS_NOTES[chord];

  // Бас: вальсовое «pah-pah» на 2-ю и 3-ю доли
  VARIANTS.bass.push({ t: start, freq: root, dur: BAR * 0.9, type: 'sine', gain: 0.16, attack: 0.02 });
  VARIANTS.bass.push({ t: start + BEAT, freq: root * 1.5, dur: 0.5, type: 'sine', gain: 0.085, attack: 0.02 });
  VARIANTS.bass.push({ t: start + 2 * BEAT, freq: root * 1.5, dur: 0.5, type: 'sine', gain: 0.085, attack: 0.02 });

  // Пэд: аккорд мягко «раскатывается»
  tones.forEach((freq, i) => {
    VARIANTS.pad.push({ t: start + i * 0.18, freq: freq, dur: BAR * 0.9, type: 'sine', gain: 0.05, attack: 0.45 });
  });
});

// Котики: вторая (ответная) половина мелодии для чётных проходов
VARIANTS.melodyCats = LAYERS.melodyCats
  .filter((note) => note.t < 7 * CATS_BAR)
  .concat(MELODY_CATS_B.map(([bar, beat, freq, beats]) => ({
    t: bar * CATS_BAR + beat * CATS_BEAT,
    freq: freq,
    dur: Math.max(0.4, beats * CATS_BEAT * 0.95),
    type: 'sawtooth',
    gain: 0.085,
    attack: 0.02,
  })));

// Письмо: другой рисунок движения (начинает сверху)
for (let g = 0; g < PROGRESSION.length / 2; g++) {
  const start = g * 2 * BAR;
  const tones = CHORDS[PROGRESSION[g * 2]];
  const softFigureB = [tones[0] * 2, tones[2], tones[1], tones[0], tones[1], tones[2], tones[0] * 2, tones[1]];
  softFigureB.forEach((freq, i) => {
    VARIANTS.harpSoft.push({
      t: start + i * LETTER_STEP,
      freq: freq,
      dur: 0.9,
      type: 'sine',
      gain: 0.04,
      attack: 0.04,
    });
  });
}

// Сцена -> активные слои
const SCENES = {
  chess: ['melody', 'pad', 'bass'],
  cats: ['melodyCats', 'brass', 'bellsCats', 'padCats', 'bassCats', 'timp'],
  minigame: ['drive', 'pulse', 'bells'],
  letter: ['softPad', 'softStrings', 'harpSoft', 'leadSoft'],
};

// Тёплый lowpass для «брассовых» слоёв (пила звучит мягче)
const LAYER_FILTERS = {
  melodyCats: 2800,
  brass: 2200,
};

// Общая громкость сцены (1 — обычная): шахматы тише, котики громче
const SCENE_GAIN = {
  chess: 0.8,
  cats: 1.25,
};

// Планирует одну ноту на шине слоя
function scheduleNote(note, time, destination) {
  if (!note.freq) return;

  const osc = audioContext.createOscillator();
  const noteGain = audioContext.createGain();
  const level = note.gain != null ? note.gain : 0.22;
  const attack = note.attack != null ? note.attack : Math.min(0.08, note.dur * 0.2);

  osc.type = note.type || 'sine';
  osc.frequency.setValueAtTime(note.freq, time);
  // Удар-глиссандо (литавры/бочка): высота падает к freqEnd
  if (note.freqEnd) {
    osc.frequency.exponentialRampToValueAtTime(note.freqEnd, time + Math.min(note.dur, 0.5));
  }

  noteGain.gain.setValueAtTime(0.0001, time);
  noteGain.gain.linearRampToValueAtTime(level, time + attack);
  noteGain.gain.setValueAtTime(level, time + note.dur * 0.7);
  noteGain.gain.exponentialRampToValueAtTime(0.0001, time + note.dur);

  osc.connect(noteGain);
  noteGain.connect(destination);

  osc.start(time);
  osc.stop(time + note.dur + 0.02);
}

// Предрассчитанные события прохода (обычный и вариативный) — плоские списки,
// отсортированные по времени. Планировщик ставит ноты окнами с опережением.
function buildPassEvents(useVariant) {
  const events = [];
  Object.keys(LAYERS).forEach((layer) => {
    const variant = VARIANTS[layer];
    const notes = (useVariant && variant && variant.length) ? variant : LAYERS[layer];
    notes.forEach((note) => events.push({ layer: layer, note: note, t: note.t }));
  });
  events.sort((a, b) => a.t - b.t);
  return events;
}

const PASS_EVENTS = [buildPassEvents(false), buildPassEvents(true)];

// Окно планирования: ноты ставятся заранее на SCHEDULE_LOOKAHEAD секунд вперёд,
// но не весь 32-секундный проход разом (иначе сотни осцилляторов на пике).
const SCHEDULE_LOOKAHEAD = 1.5;
const SCHEDULE_INTERVAL = 250;
let schedulerTimer = null;
let passIndex = 0;
let passStartTime = 0;   // аудио-время начала текущего прохода
let passEventIndex = 0;
let passEvents = PASS_EVENTS[0];

function resetScheduler(now) {
  passIndex = 0;
  passStartTime = now + 0.05;
  passEventIndex = 0;
  passEvents = PASS_EVENTS[0];
}

function advancePass() {
  passIndex++;
  passStartTime += LOOP_LEN;
  passEventIndex = 0;
  passEvents = PASS_EVENTS[passIndex % 2];
}

// Ставит ноты, попадающие в окно опережения, и заранее переходит к следующему проходу
function schedulerTick() {
  if (!audioContext) return;
  const now = audioContext.currentTime;
  const horizon = now + SCHEDULE_LOOKAHEAD;

  // Вкладка была в фоне: проход «уехал» в прошлое — перескакиваем вперёд
  if (passStartTime + LOOP_LEN < now) {
    const behind = Math.floor((now - passStartTime) / LOOP_LEN);
    passIndex += behind;
    passStartTime += behind * LOOP_LEN;
    passEventIndex = 0;
    passEvents = PASS_EVENTS[passIndex % 2];
  }

  while (passEventIndex < passEvents.length) {
    const event = passEvents[passEventIndex];
    const time = passStartTime + event.t;
    if (time > horizon) break;
    const destination = layerGains[event.layer];
    if (destination && time >= now - 0.1) {
      scheduleNote(event.note, time, destination);
    }
    passEventIndex++;
  }

  if (passEventIndex >= passEvents.length && passStartTime + LOOP_LEN <= horizon) {
    advancePass();
  }
}

function startMusicLoop() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  resetScheduler(audioContext.currentTime);
  schedulerTick();
  schedulerTimer = setInterval(schedulerTick, SCHEDULE_INTERVAL);
}

// Ближайшая музыкальная граница (unit — размер фразы в секундах).
// Нужна, чтобы новая тема входила с начала такта/фразы, а не с середины.
function timeToNextBoundary(unit) {
  const now = audioContext.currentTime;
  const elapsed = now - passStartTime;
  let next = Math.ceil(elapsed / unit) * unit;
  if (next >= LOOP_LEN) next = LOOP_LEN; // следующая граница — начало следующего прохода
  return passStartTime + Math.max(next, 0.05);
}

function phraseUnitFor(name) {
  // Котики: фраза из 4 тактов по 4/4, у остальных — такт вальса
  return name === 'cats' ? CATS_BAR * 4 : BAR;
}

// Плавно меняет громкость слоя. startAt — аудио-время начала рампы
// (по умолчанию — сейчас); так смена темы может быть выровнена по такту.
function fadeLayer(layer, target, seconds, startAt) {
  const g = layerGains[layer];
  if (!g) return;
  const now = audioContext.currentTime;
  const current = g.gain.value;
  const begin = startAt && startAt > now ? startAt : now;
  g.gain.cancelScheduledValues(now);
  g.gain.setValueAtTime(current, now);
  if (begin > now) g.gain.setValueAtTime(current, begin);
  g.gain.linearRampToValueAtTime(target, begin + seconds);
}

// Смена сцены: трек не прерывается, просто добавляются/убираются слои.
// Слои входят с ближайшей границы такта (котики — с начала фразы).
function setTheme(name) {
  pendingTheme = name;
  if (!audioContext || !musicGainNode) return; // музыка ещё не запущена — запомнили
  if (currentTheme === name) return;

  currentTheme = name;
  const active = SCENES[name] || SCENES.chess;
  const scale = SCENE_GAIN[name] != null ? SCENE_GAIN[name] : 1;
  const startAt = timeToNextBoundary(phraseUnitFor(name));
  Object.keys(layerGains).forEach((layer) => {
    const target = active.indexOf(layer) !== -1 ? scale : 0;
    fadeLayer(layer, target, 1.5, startAt);
  });
}

// Мягкий перезвон при мате (не зависит от слоёв и темы)
function playCheckmateChime() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const now = audioContext.currentTime + 0.02;
  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(1, now);
  bus.connect(sfxOutput());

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

// MUZ-6: праздничный перезвон в момент появления поздравления
function playGreetingChime() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const now = audioContext.currentTime + 0.02;
  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(0.9, now);
  bus.connect(sfxOutput());

  // Восходящее арпеджио фа-мажор
  [698.46, 880.00, 1046.50, 1396.91].forEach((freq, i) => {
    const t = now + i * 0.09;
    const osc = audioContext.createOscillator();
    const noteGain = audioContext.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    noteGain.gain.setValueAtTime(0.0001, t);
    noteGain.gain.linearRampToValueAtTime(0.09, t + 0.01);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);

    osc.connect(noteGain);
    noteGain.connect(bus);
    osc.start(t);
    osc.stop(t + 1.1);
  });

  // Финальный «та-да»: аккорд фа-мажор
  const chordAt = now + 4 * 0.09 + 0.05;
  [349.23, 440.00, 523.25, 698.46].forEach((freq, i) => {
    const osc = audioContext.createOscillator();
    const noteGain = audioContext.createGain();

    osc.type = i === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, chordAt);

    noteGain.gain.setValueAtTime(0.0001, chordAt);
    noteGain.gain.linearRampToValueAtTime(0.08, chordAt + 0.02);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, chordAt + 1.6);

    osc.connect(noteGain);
    noteGain.connect(bus);
    osc.start(chordAt);
    osc.stop(chordAt + 1.7);
  });

  setTimeout(() => {
    try { bus.disconnect(); } catch (e) { /* уже отключена */ }
  }, 2500);
}

// MINI-1: восходящая гамма в момент, когда открывается финиш
function playFinishFanfare() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const now = audioContext.currentTime + 0.02;
  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(0.9, now);
  bus.connect(sfxOutput());

  // Восходящая ля-минорная гамма на две октавы
  const scale = [440.00, 493.88, 523.25, 587.33, 659.25, 698.46, 783.99, 880.00];

  scale.forEach((freq, i) => {
    const t = now + i * 0.11;
    const osc = audioContext.createOscillator();
    const noteGain = audioContext.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    noteGain.gain.setValueAtTime(0.0001, t);
    noteGain.gain.linearRampToValueAtTime(0.10, t + 0.01);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);

    osc.connect(noteGain);
    noteGain.connect(bus);
    osc.start(t);
    osc.stop(t + 0.55);
  });

  setTimeout(() => {
    try { bus.disconnect(); } catch (e) { /* уже отключена */ }
  }, 2500);
}

// MINI-1: светлый аккорд в момент «ФИНИШа» и конфетти
function playFinishChord() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const now = audioContext.currentTime + 0.02;
  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(1, now);
  bus.connect(sfxOutput());

  // Мажорный аккорд (до-мажор) — праздничный удар
  [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
    const osc = audioContext.createOscillator();
    const noteGain = audioContext.createGain();

    osc.type = i === 0 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);

    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

    osc.connect(noteGain);
    noteGain.connect(bus);
    osc.start(now);
    osc.stop(now + 2.3);
  });

  setTimeout(() => {
    try { bus.disconnect(); } catch (e) { /* уже отключена */ }
  }, 2600);
}

// MINI-2: крешендо-ризер перед письмом + мягкий низкий удар в кульминации.
// duration — длительность нарастания в секундах (удар звучит в её конце).
function playLetterTransition(duration) {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const now = audioContext.currentTime + 0.02;
  const end = now + duration;

  // Ризер: пила через раскрывающийся фильтр, нарастает по высоте и громкости
  const riserGain = audioContext.createGain();
  riserGain.gain.setValueAtTime(0.0001, now);
  riserGain.gain.exponentialRampToValueAtTime(0.13, end - 0.1);
  riserGain.gain.exponentialRampToValueAtTime(0.0001, end + 0.05);
  riserGain.connect(sfxOutput());

  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(3, now);
  filter.frequency.setValueAtTime(300, now);
  filter.frequency.exponentialRampToValueAtTime(4000, end);
  filter.connect(riserGain);

  const riser = audioContext.createOscillator();
  riser.type = 'sawtooth';
  riser.frequency.setValueAtTime(110, now);
  riser.frequency.exponentialRampToValueAtTime(880, end);
  riser.connect(filter);
  riser.start(now);
  riser.stop(end + 0.1);

  // Мягкий низкий удар в кульминации
  const hit = audioContext.createOscillator();
  const hitGain = audioContext.createGain();
  hit.type = 'sine';
  hit.frequency.setValueAtTime(80, end);
  hit.frequency.exponentialRampToValueAtTime(45, end + 0.9);
  hitGain.gain.setValueAtTime(0.0001, end);
  hitGain.gain.linearRampToValueAtTime(0.22, end + 0.05);
  hitGain.gain.exponentialRampToValueAtTime(0.0001, end + 1.2);
  hit.connect(hitGain);
  hitGain.connect(sfxOutput());
  hit.start(end);
  hit.stop(end + 1.3);
}

// KOT-5: низкий нарастающий гул на пороге перехода к котикам.
// Акцент в начале + долгое мягкое затухание.
function playCatsTransitionSound() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const now = audioContext.currentTime + 0.02;
  const RISER = 6.0; // длительность нарастания
  const end = now + RISER;

  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(1, now);
  bus.connect(sfxOutput());

  // Гул: пила через раскрывающийся lowpass, медленно поднимается по высоте
  const rumbleGain = audioContext.createGain();
  rumbleGain.gain.setValueAtTime(0.0001, now);
  rumbleGain.gain.exponentialRampToValueAtTime(0.16, end);
  rumbleGain.gain.exponentialRampToValueAtTime(0.0001, end + 3.5);
  rumbleGain.connect(bus);

  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(2, now);
  filter.frequency.setValueAtTime(180, now);
  filter.frequency.exponentialRampToValueAtTime(1200, end);
  filter.connect(rumbleGain);

  const rumble = audioContext.createOscillator();
  rumble.type = 'sawtooth';
  rumble.frequency.setValueAtTime(55, now);
  rumble.frequency.exponentialRampToValueAtTime(110, end);
  rumble.connect(filter);
  rumble.start(now);
  rumble.stop(end + 3.6);

  // Низкий суб-тон — глубина и длинное заполнение перехода
  const sub = audioContext.createOscillator();
  const subGain = audioContext.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(38, now);
  sub.frequency.linearRampToValueAtTime(55, end);
  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.exponentialRampToValueAtTime(0.12, end);
  subGain.gain.exponentialRampToValueAtTime(0.0001, end + 3.5);
  sub.connect(subGain);
  subGain.connect(bus);
  sub.start(now);
  sub.stop(end + 3.6);

  // Акцент в начале — мягкий низкий удар
  const accent = audioContext.createOscillator();
  const accentGain = audioContext.createGain();
  accent.type = 'sine';
  accent.frequency.setValueAtTime(85, now);
  accent.frequency.exponentialRampToValueAtTime(50, now + 0.8);
  accentGain.gain.setValueAtTime(0.0001, now);
  accentGain.gain.linearRampToValueAtTime(0.2, now + 0.04);
  accentGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
  accent.connect(accentGain);
  accentGain.connect(bus);
  accent.start(now);
  accent.stop(now + 1.2);

  setTimeout(() => {
    try { bus.disconnect(); } catch (e) { /* уже отключена */ }
  }, (RISER + 3.8) * 1000);
}

// Плавно убирает все слои для перехода (паузы) между сценами.
// Тема вернёт слои при следующем setTheme (в том числе с тем же именем).
function duckMusic(seconds) {
  if (!audioContext || !musicGainNode) return;
  Object.keys(layerGains).forEach((layer) => fadeLayer(layer, 0, seconds));
  // Сбрасываем тему, чтобы следующий setTheme (даже с тем же именем) вернул слои
  currentTheme = null;
}

// ===== Одношоты и интерфейсные звуки =====
// Общий выход для эффектов: своя шина, чтобы не перегружать мастер музыки.
function sfxOutput() {
  return sfxGain || audioContext.destination;
}

// MUZ-13: короткие звуки ходов в шахматах
function playChessSound(kind) {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const out = sfxOutput();

  function blip(freq, at, dur, gain, type) {
    const osc = audioContext.createOscillator();
    const g = audioContext.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g);
    g.connect(out);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  const now = audioContext.currentTime + 0.01;
  switch (kind) {
    case 'select':
      blip(660, now, 0.09, 0.10);
      break;
    case 'move':
      blip(440, now, 0.12, 0.12, 'triangle');
      break;
    case 'capture':
      blip(520, now, 0.10, 0.13, 'triangle');
      blip(330, now + 0.07, 0.16, 0.11, 'triangle');
      break;
    case 'error':
      blip(180, now, 0.18, 0.10, 'square');
      break;
    default:
      blip(440, now, 0.1, 0.1, 'triangle');
  }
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

// Общий мастер-чейн: мягкий лимитер + лёгкая реверберация (импульс генерируем сами)
function createMasterChain() {
  const limiter = audioContext.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  limiter.connect(audioContext.destination);
  masterOut = limiter;

  const reverb = audioContext.createConvolver();
  reverb.buffer = createReverbImpulse(2.4, 2.5);
  reverbSend = audioContext.createGain();
  reverbSend.gain.value = 0.12;
  reverbSend.connect(reverb);
  reverb.connect(limiter);
}

function createReverbImpulse(seconds, decay) {
  const rate = audioContext.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const impulse = audioContext.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

function startMusic() {
  if (musicStarted) return;

  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();

    createMasterChain();

    // Мастер-громкость музыки + посыл на реверберацию
    musicGainNode = audioContext.createGain();
    musicGainNode.connect(masterOut);
    musicGainNode.connect(reverbSend);

    // Отдельная шина одношотов/интерфейсных звуков
    sfxGain = audioContext.createGain();
    sfxGain.gain.value = 0.4;
    sfxGain.connect(masterOut);
    sfxGain.connect(reverbSend);

    // Fade-in мастера 2 сек
    musicGainNode.gain.setValueAtTime(0, audioContext.currentTime);
    musicGainNode.gain.linearRampToValueAtTime(0.15, audioContext.currentTime + 2);

    // Создаём шины слоёв (пока все выключены)
    layerGains = {};
    Object.keys(LAYERS).forEach((layer) => {
      const g = audioContext.createGain();
      g.gain.setValueAtTime(0, audioContext.currentTime);

      // Часть слоёв пропускаем через мягкий lowpass
      const cutoff = LAYER_FILTERS[layer];
      if (cutoff) {
        const filter = audioContext.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = cutoff;
        filter.Q.value = 0.7;
        g.connect(filter);
        filter.connect(musicGainNode);
      } else {
        g.connect(musicGainNode);
      }

      layerGains[layer] = g;
    });

    musicStarted = true;
    currentTheme = null;
    startMusicLoop();
    setTheme(pendingTheme || 'chess');

    // После сворачивания вкладки подтягиваем планировщик
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && audioContext) schedulerTick();
    });
  } catch (e) {
    // Web Audio API не поддерживается — тихо игнорируем
  }
}
