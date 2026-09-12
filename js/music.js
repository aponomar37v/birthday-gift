// ===== Музыка: сказочный вальс со слоями и своим темпом у сцен (MUZ-1..3) =====
let audioContext = null;
let musicGainNode = null;    // мастер-громкость музыки
let sfxGain = null;          // шина одношотов и интерфейсных звуков
let masterOut = null;        // общий выход: лимитер -> destination
let currentTheme = null;     // сцена, которая играет сейчас
let pendingTheme = 'chess';  // сцена для запуска (до первого жеста)
let musicStarted = false;
let musicStarting = false;   // защита от повторного запуска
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

// --- Котики: мультяшно-озорной джиг 6/8, C-dur, 105 BPM (28 тактов в 32 с) ---
const CATS_BEAT = 60 / 105;         // пунктирная четверть, ~0.571 с
const CATS_BAR = CATS_BEAT * 2;     // такт 6/8, ~1.143 с
const CATS_STEP = CATS_BAR / 6;     // восьмая, ~0.190 с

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

// --- Котики: мультяшно-озорной джиг в C-dur (28 тактов по 6/8) ---
// Гармония: 7 фраз по 4 такта, арка тихо → грандиозно
const CATS_PROGRESSION = [
  'C', 'G/B', 'Am', 'G7',
  'C', 'F', 'C/E', 'G7',
  'Am', 'Em', 'F', 'G7',
  'C', 'Am', 'Dm', 'G7',
  'F', 'C/E', 'Dm', 'E7',
  'F', 'G', 'Am', 'G7',
  'F', 'G', 'C', 'C',
];

// Аккорды котиков (C-dur с проходящими доминантами)
const CHORDS_CATS = {
  C:   [261.63, 329.63, 392.00],          // C4 E4 G4
  'G/B': [246.94, 293.66, 392.00],        // B3 D4 G4
  Am:  [220.00, 261.63, 329.63],          // A3 C4 E4
  G7:  [196.00, 246.94, 293.66, 349.23],  // G3 B3 D4 F4
  F:   [174.61, 220.00, 261.63],          // F3 A3 C4
  'C/E': [164.81, 196.00, 261.63],        // E3 G3 C4
  Em:  [164.81, 196.00, 246.94],          // E3 G3 B3
  Dm:  [146.83, 174.61, 220.00],          // D3 F3 A3
  E7:  [164.81, 207.65, 246.94, 293.66],  // E3 G#3 B3 D4
  G:   [196.00, 246.94, 293.66],          // G3 B3 D4
};

// Бас — нижняя нота аккорда
const CATS_ROOTS = {
  C:   130.81, // C3
  'G/B': 123.47, // B2
  Am:  110.00, // A2
  G7:   98.00, // G2
  F:    87.31, // F2
  'C/E': 82.41, // E2
  Em:   82.41, // E2
  Dm:   73.42, // D2
  E7:   82.41, // E2
  G:    98.00, // G2
};

// Мелодия котиков: [такт, восьмая (0–5), частота, длительность в восьмых]
const MELODY_CATS = [
  // Фраза 1 (C – G/B – Am – G7) — тихо, низко, «кот крадётся»
  [0, 0, 329.63, 2], [0, 2, 392.00, 1], [0, 3, 523.25, 2], [0, 5, 493.88, 1],  // E G C B
  [1, 0, 587.33, 3], [1, 3, 493.88, 1], [1, 4, 440.00, 1], [1, 5, 493.88, 1],  // D. B A B
  [2, 0, 523.25, 2], [2, 2, 440.00, 1], [2, 3, 329.63, 2], [2, 5, 392.00, 1],  // C A E G
  [3, 0, 587.33, 3], [3, 3, 698.46, 1], [3, 4, 659.25, 1], [3, 5, 587.33, 1],  // D. F E D
  // Фраза 2 (C – F – C/E – G7) — ответ выше и полнее
  [4, 0, 659.25, 1], [4, 1, 587.33, 1], [4, 2, 523.25, 2], [4, 4, 392.00, 1], [4, 5, 329.63, 1], // E D C G E
  [5, 0, 698.46, 1], [5, 1, 659.25, 1], [5, 2, 587.33, 2], [5, 4, 523.25, 1], [5, 5, 440.00, 1], // F E D C A
  [6, 0, 783.99, 1], [6, 1, 659.25, 1], [6, 2, 523.25, 2], [6, 4, 659.25, 1], [6, 5, 783.99, 1], // G E C E G
  [7, 0, 698.46, 1], [7, 1, 587.33, 1], [7, 2, 493.88, 2], [7, 4, 587.33, 1], [7, 5, 698.46, 1], // F D B D F
  // Фраза 3 (Am – Em – F – G7) — минорная игра, «погоня» вниз
  [8, 0, 440.00, 1], [8, 1, 523.25, 1], [8, 2, 659.25, 2], [8, 4, 523.25, 1], [8, 5, 440.00, 1],  // A C E C A
  [9, 0, 392.00, 1], [9, 1, 493.88, 1], [9, 2, 659.25, 2], [9, 4, 493.88, 1], [9, 5, 392.00, 1],  // G B E B G
  [10, 0, 349.23, 1], [10, 1, 440.00, 1], [10, 2, 523.25, 2], [10, 4, 440.00, 1], [10, 5, 349.23, 1], // F A C A F
  [11, 0, 293.66, 1], [11, 1, 349.23, 1], [11, 2, 493.88, 2], [11, 4, 349.23, 1], [11, 5, 293.66, 1], // D F B F D
  // Фраза 4 (C – Am – Dm – G7) — возврат мотива и нарастание
  [12, 0, 329.63, 2], [12, 2, 392.00, 1], [12, 3, 523.25, 2], [12, 5, 493.88, 1], // E G C B
  [13, 0, 523.25, 1], [13, 1, 659.25, 1], [13, 2, 440.00, 2], [13, 4, 392.00, 1], [13, 5, 329.63, 1], // C E A G E
  [14, 0, 587.33, 1], [14, 1, 698.46, 1], [14, 2, 440.00, 2], [14, 4, 698.46, 1], [14, 5, 587.33, 1], // D F A F D
  [15, 0, 493.88, 1], [15, 1, 587.33, 1], [15, 2, 392.00, 2], [15, 4, 587.33, 1], [15, 5, 493.88, 1], // B D G D B
  // Фраза 5 (F – C/E – Dm – E7) — подъём секвенцией
  [16, 0, 440.00, 1], [16, 1, 523.25, 1], [16, 2, 698.46, 2], [16, 4, 659.25, 1], [16, 5, 523.25, 1], // A C F E C
  [17, 0, 392.00, 1], [17, 1, 523.25, 1], [17, 2, 659.25, 2], [17, 4, 587.33, 1], [17, 5, 523.25, 1], // G C E D C
  [18, 0, 440.00, 1], [18, 1, 587.33, 1], [18, 2, 698.46, 2], [18, 4, 659.25, 1], [18, 5, 587.33, 1], // A D F E D
  [19, 0, 493.88, 1], [19, 1, 587.33, 1], [19, 2, 830.61, 2], [19, 4, 659.25, 1], [19, 5, 493.88, 1], // B D G# E B
  // Фраза 6 (F – G – Am – G7) — брасс-перекличка, литавры
  [20, 0, 523.25, 1], [20, 1, 698.46, 1], [20, 2, 880.00, 2], [20, 4, 783.99, 1], [20, 5, 698.46, 1], // C F A G F
  [21, 0, 493.88, 1], [21, 1, 587.33, 1], [21, 2, 783.99, 2], [21, 4, 698.46, 1], [21, 5, 587.33, 1], // B D G F D
  [22, 0, 523.25, 1], [22, 1, 659.25, 1], [22, 2, 880.00, 2], [22, 4, 783.99, 1], [22, 5, 659.25, 1], // C E A G E
  [23, 0, 493.88, 1], [23, 1, 587.33, 1], [23, 2, 698.46, 2], [23, 4, 587.33, 1], [23, 5, 493.88, 1], // B D F D B
  // Фраза 7 (F – G – C – C) — грандиозный каданс
  [24, 0, 440.00, 1], [24, 1, 523.25, 1], [24, 2, 698.46, 2], [24, 4, 659.25, 1], [24, 5, 523.25, 1], // A C F E C
  [25, 0, 493.88, 1], [25, 1, 587.33, 1], [25, 2, 783.99, 2], [25, 4, 698.46, 1], [25, 5, 587.33, 1], // B D G F D
  [26, 0, 659.25, 1], [26, 1, 783.99, 1], [26, 2, 1046.50, 3],                                     // E G C
  [27, 0, 523.25, 2], [27, 2, 1046.50, 4],                                                         // C → C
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

  // Котики: озорная ведущая линия — лёгкий стаккатный «щипок»
  leadCats: MELODY_CATS.map(([bar, step, freq, steps]) => ({
    t: bar * CATS_BAR + step * CATS_STEP,
    freq: freq,
    dur: Math.max(0.18, steps * CATS_STEP * 0.85),
    type: 'triangle',
    gain: 0.10,
    attack: 0.012,
  })),
  // Котики: остальные слои заполняются ниже
  harpCats: [],
  stringsCats: [],
  padCats: [],
  bassCats: [],
  brassCats: [],
  timpCats: [],
  percCats: [],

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

// --- Котики: озорной джиговый аккомпанемент 6/8, C-dur ---
CATS_PROGRESSION.forEach((chord, bar) => {
  const start = bar * CATS_BAR;
  const tones = CHORDS_CATS[chord];
  const root = CATS_ROOTS[chord];
  const phrase = Math.floor(bar / 4);    // 0..6
  const build = phrase / 6;              // 0 → 1 к кадансу
  const cadence = bar >= 24;             // финальные такты

  // Струнный пэд на весь такт — растёт к кадансу
  tones.forEach((freq) => {
    LAYERS.padCats.push({
      t: start, freq: freq, dur: CATS_BAR * 0.98,
      type: 'sine', gain: 0.035 + 0.02 * build, attack: 0.25,
    });
    LAYERS.stringsCats.push({
      t: start, freq: freq * 2, dur: CATS_BAR * 0.98,
      type: 'triangle', gain: 0.02 + 0.02 * build, attack: 0.35,
    });
  });

  // Бас «бум-па»: тоника на первую долю, квинта на вторую
  LAYERS.bassCats.push({ t: start, freq: root, dur: CATS_BAR * 0.55, type: 'sine', gain: 0.13, attack: 0.015 });
  LAYERS.bassCats.push({ t: start + 3 * CATS_STEP, freq: root * 1.5, dur: CATS_BAR * 0.3, type: 'sine', gain: 0.08, attack: 0.015 });

  // Арфа: упругое арпеджио восьмыми (направление чередуется по тактам)
  const upwards = bar % 2 === 0;
  const figure = upwards
    ? [tones[0], tones[1], tones[2], tones[2], tones[1], tones[0]]
    : [tones[2], tones[1], tones[0], tones[0], tones[1], tones[2]];
  figure.forEach((freq, i) => {
    LAYERS.harpCats.push({
      t: start + i * CATS_STEP, freq: freq,
      dur: 0.22, type: 'sine', gain: 0.03, attack: 0.006,
    });
  });

  // Брасс: акценты появляются со второй половины и растут к кадансу
  if (bar >= 8) {
    const accents = bar >= 20 ? [0, 3] : [0];
    accents.forEach((step) => {
      tones.forEach((freq) => {
        LAYERS.brassCats.push({
          t: start + step * CATS_STEP, freq: freq,
          dur: 0.28, type: 'sawtooth',
          gain: (step === 0 ? 0.03 : 0.022) + 0.025 * build,
          attack: 0.02,
        });
      });
    });
  }

  // Литавры: удар на первую долю; в кадансе — дробь и вторые удары
  LAYERS.timpCats.push({
    t: start, freq: 95, freqEnd: 48, dur: 0.45,
    type: 'sine', gain: 0.16 + 0.08 * build, attack: 0.005,
  });
  if (bar >= 16) {
    LAYERS.timpCats.push({
      t: start + 3 * CATS_STEP, freq: 85, freqEnd: 45, dur: 0.35,
      type: 'sine', gain: 0.10, attack: 0.005,
    });
  }
  if (cadence) {
    for (let i = 0; i < 6; i++) {
      LAYERS.timpCats.push({
        t: start + i * CATS_STEP, freq: i % 2 === 0 ? 95 : 85, freqEnd: 45,
        dur: 0.18, type: 'sine', gain: 0.08, attack: 0.004,
      });
    }
  }

  // Лёгкая перкуссия-«стук» для джигового пульса (со второй фразы)
  if (bar >= 4) {
    [1, 4].forEach((step) => {
      LAYERS.percCats.push({
        t: start + step * CATS_STEP, freq: 1200, dur: 0.06,
        type: 'triangle', gain: 0.02 + 0.015 * build, attack: 0.003,
      });
    });
  }
});

// --- Варианты слоёв для чётных проходов ---
// Одна версия: у шахмат и мини-игры вариаций нет. Альтернативный рисунок
// оставлен только у арфы письма. Ключа нет — слой звучит как в LAYERS.
const VARIANTS = { harpSoft: [] };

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
  cats: ['leadCats', 'harpCats', 'stringsCats', 'padCats', 'bassCats', 'brassCats', 'timpCats', 'percCats'],
  minigame: ['drive', 'pulse', 'bells'],
  letter: ['softPad', 'softStrings', 'harpSoft', 'leadSoft'],
};

// Тёплый lowpass для «брассовых» слоёв (пила звучит мягче)
const LAYER_FILTERS = {
  brassCats: 2400,
  stringsCats: 2000,
};

// Общая громкость сцены (1 — обычная): шахматы тише, котики громче
const SCENE_GAIN = {
  chess: 0.8,
  cats: 1.0,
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

// MUZ-23: перезвон поздравления цитирует мотив новой темы котиков — «кот прыгает»
function playGreetingChime() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const now = audioContext.currentTime + 0.02;
  const step = CATS_STEP; // восьмая новой темы
  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(0.9, now);
  bus.connect(sfxOutput());

  function pluck(freq, at, dur, gain, type, glideTo) {
    const osc = audioContext.createOscillator();
    const noteGain = audioContext.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, at + Math.min(dur, 0.28));
    noteGain.gain.setValueAtTime(0.0001, at);
    noteGain.gain.linearRampToValueAtTime(gain, at + 0.008);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(noteGain);
    noteGain.connect(bus);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  // «Кот крадётся и прыгает»: шустрая пентатоника вверх
  const run = [392.00, 440.00, 523.25, 587.33, 659.25, 783.99]; // G A C D E G
  run.forEach((freq, i) => pluck(freq, now + i * step * 0.75, 0.32, 0.07 + 0.008 * i));

  // Сам прыжок: подтяжка снизу вверх на C6
  const pounce = now + run.length * step * 0.75;
  pluck(659.25, pounce, 0.5, 0.11, 'triangle', 1046.50);

  // Задорное «та-да»: брасс-стаб + колокольчик, плюс мягкий удар литавра
  const chordAt = pounce + step * 0.9;
  [261.63, 329.63, 392.00, 523.25, 1046.50].forEach((freq, i) => {
    const osc = audioContext.createOscillator();
    const noteGain = audioContext.createGain();
    osc.type = i < 3 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(freq, chordAt);
    noteGain.gain.setValueAtTime(0.0001, chordAt);
    noteGain.gain.linearRampToValueAtTime(i < 3 ? 0.05 : 0.08, chordAt + 0.015);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, chordAt + 0.9);
    osc.connect(noteGain);
    noteGain.connect(bus);
    osc.start(chordAt);
    osc.stop(chordAt + 0.95);
  });

  const timp = audioContext.createOscillator();
  const timpGain = audioContext.createGain();
  timp.type = 'sine';
  timp.frequency.setValueAtTime(95, chordAt);
  timp.frequency.exponentialRampToValueAtTime(48, chordAt + 0.3);
  timpGain.gain.setValueAtTime(0.0001, chordAt);
  timpGain.gain.linearRampToValueAtTime(0.12, chordAt + 0.005);
  timpGain.gain.exponentialRampToValueAtTime(0.0001, chordAt + 0.4);
  timp.connect(timpGain);
  timpGain.connect(bus);
  timp.start(chordAt);
  timp.stop(chordAt + 0.45);

  setTimeout(() => {
    try { bus.disconnect(); } catch (e) { /* уже отключена */ }
  }, 3000);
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

// MINI-2: короткий восходящий «ву-ух» перехода к мини-игре
function playMinigameTransitionSound() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const out = sfxOutput();
  const now = audioContext.currentTime + 0.01;
  const dur = 0.5;

  // Шумовой свип вверх через раскрывающийся фильтр
  const buffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * dur), audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const noise = audioContext.createBufferSource();
  noise.buffer = buffer;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(400, now);
  filter.frequency.exponentialRampToValueAtTime(2600, now + dur);
  filter.Q.value = 1.2;
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  noise.start(now);
  noise.stop(now + dur + 0.02);

  // Финальный блип — «включаем» мини-игру
  const osc = audioContext.createOscillator();
  const og = audioContext.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(660, now + dur * 0.8);
  osc.frequency.exponentialRampToValueAtTime(990, now + dur);
  og.gain.setValueAtTime(0.0001, now + dur * 0.8);
  og.gain.linearRampToValueAtTime(0.08, now + dur * 0.85);
  og.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.15);
  osc.connect(og);
  og.connect(out);
  osc.start(now + dur * 0.8);
  osc.stop(now + dur + 0.2);
}

// MUZ-19: «крадущийся» переход к котикам — пиццикато-арфа в C-dur и лёгкая дробь
function playCatsTransitionSound() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const now = audioContext.currentTime + 0.02;
  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(1, now);
  bus.connect(sfxOutput());

  function pluck(freq, at, dur, gain, type) {
    const osc = audioContext.createOscillator();
    const noteGain = audioContext.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    noteGain.gain.setValueAtTime(0.0001, at);
    noteGain.gain.linearRampToValueAtTime(gain, at + 0.006);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(noteGain);
    noteGain.connect(bus);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  // Арфа крадётся вверх по C-dur с лёгким ускорением
  const climb = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];
  const STEP = 0.32;
  climb.forEach((freq, i) => {
    const at = now + i * STEP - i * i * 0.002;
    pluck(freq, at, 0.5, 0.035 + 0.05 * (i / (climb.length - 1)));
  });

  // Мягкая ускоряющаяся дробь литавр
  const hits = [0, 1.0, 1.8, 2.45, 2.95, 3.35, 3.68, 3.95, 4.16];
  hits.forEach((offset, i) => {
    const at = now + offset;
    const osc = audioContext.createOscillator();
    const g = audioContext.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, at);
    osc.frequency.exponentialRampToValueAtTime(48, at + 0.35);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.05 + 0.04 * (i / hits.length), at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    osc.connect(g);
    g.connect(bus);
    osc.start(at);
    osc.stop(at + 0.45);
  });

  // Финальный колокольчик на доминанте — затакт к C-dur теме
  pluck(1567.98, now + 4.2, 1.2, 0.07, 'sine');

  setTimeout(() => {
    try { bus.disconnect(); } catch (e) { /* уже отключена */ }
  }, 6500);
}

// Плавно убирает все слои для перехода (паузы) между сценами.
// Тема вернёт слои при следующем setTheme (в том числе с тем же именем).
function duckMusic(seconds) {
  if (!audioContext || !musicGainNode) return;
  Object.keys(layerGains).forEach((layer) => fadeLayer(layer, 0, seconds));
  // Сбрасываем тему, чтобы следующий setTheme (даже с тем же именем) вернул слои
  currentTheme = null;
}

// MUZ-1: плавно гасит всю музыку и останавливает планировщик (для финала)
function stopMusic(seconds) {
  if (!audioContext || !musicGainNode) return;

  const now = audioContext.currentTime;
  const current = musicGainNode.gain.value;
  musicGainNode.gain.cancelScheduledValues(now);
  musicGainNode.gain.setValueAtTime(current, now);
  musicGainNode.gain.linearRampToValueAtTime(0, now + seconds);
  currentTheme = null;

  setTimeout(() => {
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
  }, seconds * 1000 + 200);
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

// MINI-1: короткий упругий «бойнг» прыжка котика
function playCatJumpSound() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const out = sfxOutput();
  const now = audioContext.currentTime + 0.01;

  // Основной тон: подъём вверх
  const osc = audioContext.createOscillator();
  const g = audioContext.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(320, now);
  osc.frequency.exponentialRampToValueAtTime(760, now + 0.16);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.12, now + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  osc.connect(g);
  g.connect(out);
  osc.start(now);
  osc.stop(now + 0.22);

  // Лёгкий высокий щелчок — «отталкивание» от земли
  const tick = audioContext.createOscillator();
  const tickGain = audioContext.createGain();
  tick.type = 'square';
  tick.frequency.setValueAtTime(1200, now);
  tickGain.gain.setValueAtTime(0.0001, now);
  tickGain.gain.linearRampToValueAtTime(0.035, now + 0.004);
  tickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
  tick.connect(tickGain);
  tickGain.connect(out);
  tick.start(now);
  tick.stop(now + 0.06);
}

// MINI-1: мягкий уход вниз — котик пригнулся
function playCatDuckSound() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const out = sfxOutput();
  const now = audioContext.currentTime + 0.01;

  // Низкий скользящий тон вниз
  const osc = audioContext.createOscillator();
  const g = audioContext.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(420, now);
  osc.frequency.exponentialRampToValueAtTime(160, now + 0.15);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.11, now + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
  osc.connect(g);
  g.connect(out);
  osc.start(now);
  osc.stop(now + 0.2);

  // Короткий «шорох» приседа через полосовой фильтр
  const dur = 0.13;
  const buffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * dur), audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const noise = audioContext.createBufferSource();
  noise.buffer = buffer;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(900, now);
  filter.frequency.exponentialRampToValueAtTime(400, now + dur);
  filter.Q.value = 1.2;
  const noiseGain = audioContext.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.linearRampToValueAtTime(0.05, now + 0.01);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(out);
  noise.start(now);
  noise.stop(now + dur + 0.02);
}

// MINI: грустное нисходящее «мяу» при провале котика
function playCatFailSound() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const out = sfxOutput();
  const now = audioContext.currentTime + 0.01;

  // «Мяу»: лёгкий подъём, затем длинный нисходящий слайд
  const osc = audioContext.createOscillator();
  const oscGain = audioContext.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(660, now);
  osc.frequency.linearRampToValueAtTime(700, now + 0.12);
  osc.frequency.exponentialRampToValueAtTime(240, now + 1.0);

  // Лёгкое вибрато — «мяукающая» дрожь
  const vibrato = audioContext.createOscillator();
  const vibratoGain = audioContext.createGain();
  vibrato.type = 'sine';
  vibrato.frequency.value = 7;
  vibratoGain.gain.value = 14;
  vibrato.connect(vibratoGain);
  vibratoGain.connect(osc.frequency);

  // Мягкий фильтр, чтобы «мяу» не звучало резко
  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1800, now);
  filter.frequency.exponentialRampToValueAtTime(700, now + 1.0);
  filter.Q.value = 1;

  oscGain.gain.setValueAtTime(0.0001, now);
  oscGain.gain.linearRampToValueAtTime(0.16, now + 0.06);
  oscGain.gain.setValueAtTime(0.16, now + 0.2);
  oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

  osc.connect(filter);
  filter.connect(oscGain);
  oscGain.connect(out);
  osc.start(now);
  osc.stop(now + 1.1);
  vibrato.start(now);
  vibrato.stop(now + 1.1);

  // Комичный «спад» в конце
  const slide = audioContext.createOscillator();
  const slideGain = audioContext.createGain();
  slide.type = 'triangle';
  slide.frequency.setValueAtTime(300, now + 0.9);
  slide.frequency.exponentialRampToValueAtTime(120, now + 1.25);
  slideGain.gain.setValueAtTime(0.0001, now + 0.9);
  slideGain.gain.linearRampToValueAtTime(0.09, now + 0.95);
  slideGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
  slide.connect(slideGain);
  slideGain.connect(out);
  slide.start(now + 0.9);
  slide.stop(now + 1.35);
}

// KOT: мягкий «пуф»/пружинка приземления котика
function playCatLandSound() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const out = sfxOutput();
  const now = audioContext.currentTime + 0.01;

  // Пружинка: быстрый подъём вверх
  const osc = audioContext.createOscillator();
  const g = audioContext.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(180, now);
  osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.11, now + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  osc.connect(g);
  g.connect(out);
  osc.start(now);
  osc.stop(now + 0.24);

  // Мягкий «пуф» — короткий шум
  const dur = 0.09;
  const buffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * dur), audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const noise = audioContext.createBufferSource();
  noise.buffer = buffer;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const noiseGain = audioContext.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.linearRampToValueAtTime(0.05, now + 0.006);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(out);
  noise.start(now);
  noise.stop(now + dur + 0.01);
}

// PISMO-2: тихий «царапок» пера под печатный эффект письма
function playTypingSound() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const out = sfxOutput();
  const now = audioContext.currentTime + 0.01;
  const dur = 0.03;

  // Очень короткий шумовой тик со случайной высотой — звучит живо
  const buffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * dur), audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const noise = audioContext.createBufferSource();
  noise.buffer = buffer;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1800 + Math.random() * 800, now);
  filter.Q.value = 2;
  const g = audioContext.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.1, now + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  noise.connect(filter);
  filter.connect(g);
  g.connect(out);
  noise.start(now);
  noise.stop(now + dur + 0.01);
}

// PISMO-5: мягкий «шелест конверта» при открытии второго письма
function playEnvelopeSound() {
  if (!audioContext) return;
  if (audioContext.state === 'suspended') audioContext.resume();

  const out = sfxOutput();
  const now = audioContext.currentTime + 0.01;
  const dur = 0.35;

  // Шелест бумаги: короткий шум с уходящим вверх фильтром
  const buffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * dur), audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  }
  const noise = audioContext.createBufferSource();
  noise.buffer = buffer;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(800, now);
  filter.frequency.exponentialRampToValueAtTime(2000, now + dur);
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.06, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  noise.start(now);
  noise.stop(now + dur + 0.02);

  // Тихий колокольчик — «письмо раскрылось»
  const osc = audioContext.createOscillator();
  const og = audioContext.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(880, now + 0.12);
  osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.3);
  og.gain.setValueAtTime(0.0001, now + 0.12);
  og.gain.linearRampToValueAtTime(0.07, now + 0.15);
  og.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
  osc.connect(og);
  og.connect(out);
  osc.start(now + 0.12);
  osc.stop(now + 0.85);
}

// Автозапуск музыки при первом действии пользователя (обходит autoplay-политику)
function setupMusicAutostart() {
  const events = ['pointerdown', 'touchstart', 'keydown'];
  const handler = () => {
    // Снимаем слушатели до запуска — музыка не должна стартовать дважды
    events.forEach((ev) => document.removeEventListener(ev, handler, true));
    startMusic();
  };
  events.forEach((ev) => document.addEventListener(ev, handler, true));
}

// Общий мастер-чейн: мягкий лимитер
function createMasterChain() {
  const limiter = audioContext.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  limiter.connect(audioContext.destination);
  masterOut = limiter;
}

function startMusic() {
  if (musicStarted || musicStarting) return;
  musicStarting = true;

  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();

    createMasterChain();

    // Мастер-громкость музыки
    musicGainNode = audioContext.createGain();
    musicGainNode.connect(masterOut);

    // Отдельная шина одношотов/интерфейсных звуков
    sfxGain = audioContext.createGain();
    sfxGain.gain.value = 0.4;
    sfxGain.connect(masterOut);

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
    musicStarting = false;
    currentTheme = null;
    startMusicLoop();
    setTheme(pendingTheme || 'chess');

    // После сворачивания вкладки подтягиваем планировщик
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && audioContext) schedulerTick();
    });
  } catch (e) {
    musicStarting = false;
    // Web Audio API не поддерживается — тихо игнорируем
  }
}
