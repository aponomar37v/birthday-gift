// ===== Музыка: сказочный вальс со слоями и своим темпом у сцен =====
// Один бесшовный 32-секундный цикл играет непрерывно; сцены не переключают
// трек, а включают/выключают слои (SCENE_CONFIG). Поверх живут одношоты.

// ============================================================
// Настройки
// ============================================================

// --- Состояние аудиодвижка ---
let audioContext = null;
let musicGainNode = null;    // мастер-громкость музыки
let sfxGain = null;          // шина одношотов и интерфейсных звуков
let masterOut = null;        // общий выход: лимитер -> destination
let currentTheme = null;     // сцена, которая играет сейчас
let pendingTheme = 'chess';  // сцена для запуска (до первого жеста)
let musicStarted = false;
let musicStarting = false;   // защита от повторного запуска
let layerGains = {};         // слой -> GainNode (включает/выключает слой)
let menuGain = null;         // отдельная шина темы меню
let reverbInput = null;      // общий ревер: вход (алгоритмический, без свёртки)
let reverbReturn = null;     // его возврат в общий тракт
let mainThemeRequested = false; // основную тему запросили до старта музыки

// --- Общая сетка цикла: вальс 3/4, 90 BPM, 16 тактов (~32 с) ---
const LOOP_BEAT = 60 / 90;      // длительность доли, ~0.667 с
const LOOP_BAR = LOOP_BEAT * 3; // такт 3/4, 2 с
const LOOP_BARS = 16;
const LOOP_LEN = LOOP_BAR * LOOP_BARS; // ~32 с

// Первый запуск музыки начинается с такта 8 (фраза 3) — мягкий вход без яркого арпеджио
const INITIAL_PASS_OFFSET = LOOP_BAR * 8;

// --- Внутренние темпы сцен (в рамках общего цикла) ---
const MINI_BEAT = 60 / 120;      // 120 BPM, 0.5 с — мини-игра: быстро и решительно
const MINI_STEP = MINI_BEAT / 2; // восьмая, 0.25 с
const MINI_BAR = MINI_BEAT * 4;  // такт 4/4, 2 с

const LETTER_BEAT = 60 / 60;          // 60 BPM, 1 с — письмо-проза: нежно и медленно
const LETTER_STEP = LETTER_BEAT / 2;  // половинная доля, 0.5 с
const LETTER_PHRASE = LETTER_BEAT * 4; // фраза, 4 с — аккорд меняется раз в 4 с

// Стих: светлый марш-шаг — такт = строка = 4/3 с (180 BPM)
const LETTER_POEM_BEAT = 60 / 180;             // 180 BPM, ~0.333 с
const LETTER_POEM_PHRASE = LETTER_POEM_BEAT * 4; // такт, ~1.333 с — строка стиха

const CATS_BEAT = 60 / 105;     // пунктирная четверть, ~0.571 с
const CATS_BAR = CATS_BEAT * 2; // такт 6/8, ~1.143 с
const CATS_STEP = CATS_BAR / 6; // восьмая, ~0.190 с

// --- Меню: короткая тёплая пьеса, 3/4, 90 BPM, 6 тактов (~12 с) ---
const MENU_BEAT = 60 / 90;
const MENU_BAR = MENU_BEAT * 3;      // 2 с
const MENU_BARS = 6;
const MENU_LOOP_LEN = MENU_BAR * MENU_BARS; // 12 с

// --- Уровни громкости ---
const MUSIC_MASTER_GAIN = 0.3;  // общая громкость музыки (fade-in мастера)
const SFX_BUS_GAIN = 0.28;      // шина одношотов и интерфейсных звуков

// ============================================================
// Конфиг сцен
// ============================================================

// Сцена -> громкость, граница входа темы (сек) и активные слои.
const SCENE_CONFIG = {
  chess: {
    gain: 0.9,
    phrase: LOOP_BAR,
    layers: ['chessMelody', 'chessPad', 'chessBass', 'chessCounter'],
  },
  cats: {
    gain: 1.0,
    phrase: CATS_BAR * 4,
    layers: [
      'catsLead', 'catsHarp', 'catsStrings', 'catsPad',
      'catsBass', 'catsBrass', 'catsTimp', 'catsBells',
    ],
  },
  minigame: {
    gain: 1.0,
    phrase: MINI_BAR,
    layers: ['miniDrive', 'miniPulse', 'miniBells', 'miniDrums', 'miniLead'],
  },
  letterPoem: {
    gain: 1.0,
    phrase: LETTER_POEM_PHRASE,
    layers: ['letterPoemPad', 'letterPoemStrings', 'letterPoemBell', 'letterPoemClick'],
  },
  letterProse: {
    gain: 1.0,
    phrase: LETTER_PHRASE,
    layers: ['letterProsePad', 'letterProsePiano'],
  },
};

// Тёплый lowpass для «брассовых» и струнных слоёв (пила звучит мягче)
const LAYER_FILTERS = {
  catsStrings: 2000,
  catsBrass: 2400,
  miniLead: 2600,
};

// --- Реверберация: алгоритмическая (гребёнки + всепроходные), без свёртки ---
// ConvolverNode с двухсекундным стерео-импульсом на телефонах перегружал
// аудиопоток и давал треск; здесь только Delay/Biquad/Gain — на порядок дешевле.
const REVERB_SECONDS = 2.2;     // желаемое время затухания (RT60)
const REVERB_PREDELAY = 0.012;  // пауза перед первыми отражениями — сухой сигнал не замыливается
const REVERB_WET = 0.9;         // громкость возврата
const REVERB_DEFAULT_SEND = 0.12; // send для слоёв, не перечисленных ниже
const REVERB_MIN_HZ = 180;      // низ в ревер не пускаем, чтобы хвост не мутнел
const REVERB_DAMPING_HZ = 3200; // срез верхов в петлях гребёнок
const REVERB_DIFFUSION = [0.0071, 0.0113]; // всепроходные диффузоры, сек
const REVERB_DIFFUSION_G = 0.55;
const REVERB_COMBS = [0.0897, 0.0971, 0.1063, 0.1139]; // задержки гребёнок, сек
const REVERB_INPUT_GAIN = 1.15; // уровень входа — подогнан под прежнюю влажную громкость
const REVERB_COMB_TAP = 0.5;    // доля выхода каждой гребёнки в общий хвост

// Насколько слой уходит в ревер. Хвосты колокольчиков и арфы — главные
// носители «сказочности», бас и шумы держим почти сухими.
const LAYER_REVERB_SEND = {
  chessMelody: 0.30, chessPad: 0.16, chessCounter: 0.30, chessBass: 0.06,
  catsLead: 0.28, catsHarp: 0.34, catsStrings: 0.30, catsPad: 0.18,
  catsBass: 0.06, catsBrass: 0.20, catsTimp: 0.16, catsBells: 0.36,
  miniDrive: 0.06, miniPulse: 0.14, miniBells: 0.30, miniDrums: 0.10, miniLead: 0.26,
  letterPoemPad: 0.18, letterPoemStrings: 0.28, letterPoemBell: 0.34, letterPoemClick: 0.05,
  letterProsePad: 0.18, letterProsePiano: 0.30,
};

// Панорама слоёв: арфа и колокольчики вправо, струны и брасс влево, бас по центру
const LAYER_PAN = {
  chessMelody: 0.12, chessPad: 0, chessCounter: -0.35, chessBass: 0,
  catsLead: 0, catsHarp: 0.35, catsStrings: -0.30, catsPad: 0,
  catsBass: 0, catsBrass: -0.22, catsTimp: -0.10, catsBells: 0.50,
  miniDrive: -0.15, miniPulse: 0, miniBells: 0.30, miniDrums: 0, miniLead: 0.15,
  letterPoemPad: 0, letterPoemStrings: -0.20, letterPoemBell: 0.25, letterPoemClick: 0.12,
  letterProsePad: 0, letterProsePiano: -0.20,
};

// Send одношотов в тот же ревер — фанфары и перезвоны звучат в том же пространстве
const SFX_REVERB_SEND = 0.12;
const MENU_REVERB_SEND = 0.30;

// ============================================================
// Данные нот
// ============================================================

// --- Шахматы: гармония Am – Dm – G – C – F – Dm – E – Am (дважды) ---
const PROGRESSION = [
  'Am', 'Dm', 'G', 'C', 'F', 'Dm', 'E', 'Am',
  'Am', 'Dm', 'G', 'C', 'F', 'Dm', 'E', 'Am',
];

// Аккорды (струнный пэд) — ближайшее расположение вокруг A3–G4,
// чтобы голоса не прыгали между тактами (например Dm — второе обращение)
const CHORDS = {
  Am: [220.00, 261.63, 329.63], // A3 C4 E4
  Dm: [220.00, 293.66, 349.23], // A3 D4 F4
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
  [3, 0, 1046.50, 0.5], [3, 0.5, 987.77, 0.5], [3, 1, 783.99, 0.5], [3, 1.5, 698.46, 0.5], [3, 2, 659.25, 1], // C6 B5 G5 F5 E5 — нисходящий ход
  // Фраза 2 (F – Dm – E – Am) — пунктир оживляет рисунок
  [4, 0, 698.46, 1.5], [4, 1.5, 880.00, 0.5], [4, 2, 1046.50, 1],  // F5. A5 C6
  [5, 0, 1174.66, 1.5], [5, 1.5, 880.00, 0.5], [5, 2, 698.46, 1],  // D6. A5 F5
  [6, 0, 659.25, 1], [6, 1, 830.61, 0.5], [6, 1.5, 880.00, 0.5], [6, 2, 987.77, 1], // E5 G#5 A5 B5
  [7, 0, 880.00, 1.5], [7, 1.5, 783.99, 0.5], [7, 2, 659.25, 1],   // A5. G5 E5
  // Фраза 3 — ниже на октаву, мягче
  [8, 0, 440.00, 1], [8, 1, 523.25, 1], [8, 2, 659.25, 1],    // A4 C5 E5
  [9, 0, 587.33, 1], [9, 1, 698.46, 1], [9, 2, 880.00, 1],    // D5 F5 A5
  [10, 0, 493.88, 1], [10, 1, 587.33, 1], [10, 2, 783.99, 1], // B4 D5 G5
  [11, 0, 523.25, 0.5], [11, 0.5, 587.33, 0.5], [11, 1, 659.25, 1], [11, 2, 783.99, 1], // C5 D5 E5 G5 — восходящий ход
  // Фраза 4 — возвращение домой без высокого скачка
  [12, 0, 1046.50, 1.5], [12, 1.5, 880.00, 0.5], [12, 2, 698.46, 1],  // C6. A5 F5
  [13, 0, 1174.66, 1.5], [13, 1.5, 880.00, 0.5], [13, 2, 698.46, 1],  // D6. A5 F5
  [14, 0, 659.25, 1], [14, 1, 830.61, 0.5], [14, 1.5, 880.00, 0.5], [14, 2, 987.77, 1], // E5 G#5 A5 B5
  // Стык цикла: спад A–G–F уводит в E5 первой доли нового прохода
  [15, 0, 880.00, 1.5], [15, 1.5, 783.99, 0.5], [15, 2, 698.46, 1],   // A5. G5 F5
];

// Контрмелодия ниже основной — только в фразах 2 и 4.
// Ноты идут со сдвигом на полторы доли (полиритмия с «ом-па-па»).
// [такт, доля, частота, длительность в долях]
const MELODY_COUNTER = [
  [4, 0, 261.63, 1.5], [4, 1.5, 220.00, 1.5],   // C4 A3  (F)
  [5, 0, 293.66, 1.5], [5, 1.5, 220.00, 1.5],   // D4 A3  (Dm)
  [6, 0, 246.94, 1.5], [6, 1.5, 207.65, 1.5],   // B3 G#3 (E)
  [7, 0, 220.00, 3],                            // A3     (Am)
  [12, 0, 349.23, 1.5], [12, 1.5, 261.63, 1.5], // F4 C4  (F)
  [13, 0, 293.66, 1.5], [13, 1.5, 220.00, 1.5], // D4 A3  (Dm)
  [14, 0, 246.94, 1.5], [14, 1.5, 207.65, 1.5], // B3 G#3 (E)
  [15, 0, 220.00, 3],                           // A3     (Am)
];

// --- Котики: торжественно-эпичная тема (28 тактов по 6/8) ---
// Гармония: 7 фраз по 4 такта, арка от умеренного tutti к грандиозному кадансу
const CATS_PROGRESSION = [
  'C', 'G', 'Am', 'F',
  'C', 'G', 'F', 'G',
  'Am', 'F', 'C', 'G',
  'C', 'G/B', 'Am', 'F',
  'F', 'C', 'G', 'Am',
  'F', 'G', 'C', 'Am',
  'F', 'G', 'C', 'C',
];

// Аккорды котиков (C-dur с проходящими доминантами) — голоса держатся в
// B3–G4, верхняя линия почти не прыгает между тактами
const CHORDS_CATS = {
  C:   [261.63, 329.63, 392.00],          // C4 E4 G4
  'G/B': [246.94, 293.66, 392.00],        // B3 D4 G4
  Am:  [220.00, 261.63, 329.63],          // A3 C4 E4
  G7:  [196.00, 246.94, 293.66, 349.23],  // G3 B3 D4 F4
  F:   [220.00, 261.63, 349.23],          // A3 C4 F4
  'C/E': [164.81, 196.00, 261.63],        // E3 G3 C4
  Em:  [164.81, 196.00, 246.94],          // E3 G3 B3
  Dm:  [146.83, 174.61, 220.00],          // D3 F3 A3
  E7:  [164.81, 207.65, 246.94, 293.66],  // E3 G#3 B3 D4
  G:   [246.94, 293.66, 392.00],          // B3 D4 G4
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

// Мелодия котиков (торжественная): [такт, восьмая (0–5), частота, длительность в восьмых]
const MELODY_CATS = [
  // Фраза 1 (C – G – Am – F) — фанфарный мотив, умеренно
  [0, 0, 523.25, 1], [0, 1, 659.25, 1], [0, 2, 783.99, 4],                                       // C E G
  [1, 0, 493.88, 1], [1, 1, 587.33, 1], [1, 2, 783.99, 2], [1, 4, 698.46, 1], [1, 5, 659.25, 1], // B D G F E
  [2, 0, 440.00, 1], [2, 1, 523.25, 1], [2, 2, 659.25, 4],                                       // A C E
  [3, 0, 523.25, 1], [3, 1, 698.46, 1], [3, 2, 880.00, 2], [3, 4, 783.99, 1], [3, 5, 698.46, 1], // C F A G F
  // Фраза 2 (C – G – F – G) — ответ выше, полнее
  [4, 0, 659.25, 1], [4, 1, 783.99, 1], [4, 2, 1046.50, 4],                                      // E G C6
  [5, 0, 587.33, 1], [5, 1, 783.99, 1], [5, 2, 987.77, 2], [5, 4, 880.00, 1], [5, 5, 783.99, 1], // D G B A G
  [6, 0, 698.46, 1], [6, 1, 880.00, 1], [6, 2, 1046.50, 2], [6, 4, 880.00, 1], [6, 5, 698.46, 1], // F A C6 A F
  [7, 0, 783.99, 1], [7, 1, 987.77, 1], [7, 2, 1174.66, 3], [7, 5, 783.99, 1],                   // G B D6 G
  // Фраза 3 (Am – F – C – G) — поворот, нарастание
  [8, 0, 659.25, 1], [8, 1, 880.00, 1], [8, 2, 1046.50, 3],                                      // E A C6
  [9, 0, 698.46, 1], [9, 1, 880.00, 1], [9, 2, 1046.50, 2], [9, 4, 880.00, 1], [9, 5, 698.46, 1], // F A C6 A F
  [10, 0, 783.99, 1], [10, 1, 1046.50, 1], [10, 2, 1318.51, 4],                                  // G C6 E6
  [11, 0, 987.77, 1], [11, 1, 1174.66, 1], [11, 2, 1567.98, 2], [11, 4, 1174.66, 1], [11, 5, 987.77, 1], // B D6 G6 D6 B
  // Фраза 4 (C – G/B – Am – F) — возврат мотива, громче
  [12, 0, 523.25, 1], [12, 1, 659.25, 1], [12, 2, 783.99, 4],                                    // C E G
  [13, 0, 493.88, 1], [13, 1, 587.33, 1], [13, 2, 783.99, 2], [13, 4, 698.46, 1], [13, 5, 587.33, 1], // B D G F D
  [14, 0, 440.00, 1], [14, 1, 523.25, 1], [14, 2, 659.25, 4],                                    // A C E
  [15, 0, 698.46, 1], [15, 1, 880.00, 1], [15, 2, 1046.50, 3],                                   // F A C6
  // Фраза 5 (F – C – G – Am) — секвенция вверх
  [16, 0, 698.46, 1], [16, 1, 880.00, 1], [16, 2, 1046.50, 2], [16, 4, 1174.66, 1], [16, 5, 1318.51, 1], // F A C6 D6 E6
  [17, 0, 1046.50, 1], [17, 1, 1318.51, 1], [17, 2, 1567.98, 3],                                 // C6 E6 G6
  [18, 0, 987.77, 1], [18, 1, 1174.66, 1], [18, 2, 1567.98, 2], [18, 4, 1318.51, 1], [18, 5, 1174.66, 1], // B D6 G6 E6 D6
  [19, 0, 880.00, 1], [19, 1, 1046.50, 1], [19, 2, 1318.51, 3],                                  // A C6 E6
  // Фраза 6 (F – G – C – Am) — брасс-перекличка, литавры
  [20, 0, 698.46, 1], [20, 1, 880.00, 1], [20, 2, 1046.50, 2], [20, 4, 880.00, 1], [20, 5, 698.46, 1], // F A C6 A F
  [21, 0, 783.99, 1], [21, 1, 987.77, 1], [21, 2, 1174.66, 2], [21, 4, 987.77, 1], [21, 5, 783.99, 1], // G B D6 B G
  [22, 0, 1046.50, 1], [22, 1, 1318.51, 1], [22, 2, 1567.98, 4],                                 // C6 E6 G6
  [23, 0, 880.00, 1], [23, 1, 1046.50, 1], [23, 2, 1318.51, 2], [23, 4, 1046.50, 1], [23, 5, 880.00, 1], // A C6 E6 C6 A
  // Фраза 7 (F – G – C – C) — грандиозный каданс
  [24, 0, 698.46, 1], [24, 1, 880.00, 1], [24, 2, 1046.50, 2], [24, 4, 880.00, 1], [24, 5, 698.46, 1], // F A C6 A F
  [25, 0, 783.99, 1], [25, 1, 987.77, 1], [25, 2, 1174.66, 2], [25, 4, 1174.66, 1], [25, 5, 1567.98, 1], // G B D6 D6 G6
  [26, 0, 1046.50, 1], [26, 1, 1318.51, 1], [26, 2, 1567.98, 3],                                 // C6 E6 G6
  [27, 0, 1567.98, 2], [27, 2, 2093.00, 4],                                                      // G6 → C7
];

// --- Мини-игра: драйвовая гармония в e-moll (родственна ля-минору шахмат) ---
// Арка: i – VI – III – VII, к кадансу через доминанту V (B7)
const MINI_PROGRESSION = [
  'Em', 'C', 'G', 'D',
  'Em', 'C', 'G', 'B7',
  'Am', 'Em', 'C', 'D',
  'Em', 'C', 'Am', 'B7',
];

const CHORDS_MINI = {
  Em: [164.81, 196.00, 246.94],          // E3 G3 B3
  C:  [130.81, 164.81, 196.00, 261.63],  // C3 E3 G3 C4
  G:  [146.83, 196.00, 246.94, 293.66],  // D3 G3 B3 D4
  D:  [146.83, 185.00, 220.00, 293.66],  // D3 F#3 A3 D4
  B7: [155.56, 185.00, 220.00, 246.94],  // D#3 F#3 A3 B3 (корень — в басе)
  Am: [130.81, 164.81, 220.00],          // C3 E3 A3
};

// Бас — нижняя нота аккорда
const MINI_ROOTS = {
  Em: 82.41,  // E2
  C: 130.81,  // C3
  G: 98.00,   // G2
  D: 146.83,  // D3
  B7: 123.47, // B2
  Am: 110.00, // A2
};

// Лид мини-игры: входит со второй половины цикла (как брасс у котиков).
// [такт, восьмая (0–7), частота, длительность в восьмых]
const MINI_LEAD_NOTES = [
  // (Am)
  [8, 0, 440.00, 2], [8, 2, 523.25, 2], [8, 4, 659.25, 3], [8, 7, 523.25, 1],    // A4 C5 E5 C5
  [9, 0, 659.25, 2], [9, 2, 493.88, 2], [9, 4, 783.99, 3], [9, 7, 587.33, 1],    // E5 B4 G5 D5
  [10, 0, 523.25, 2], [10, 2, 659.25, 2], [10, 4, 783.99, 3], [10, 7, 659.25, 1], // C5 E5 G5 E5
  [11, 0, 587.33, 2], [11, 2, 739.99, 2], [11, 4, 880.00, 3], [11, 7, 739.99, 1], // D5 F#5 A5 F#5
  [12, 0, 659.25, 2], [12, 2, 783.99, 2], [12, 4, 987.77, 3], [12, 7, 783.99, 1], // E5 G5 B5 G5
  [13, 0, 783.99, 2], [13, 2, 659.25, 2], [13, 4, 523.25, 3], [13, 7, 659.25, 1], // G5 E5 C5 E5
  [14, 0, 440.00, 2], [14, 2, 523.25, 2], [14, 4, 659.25, 2], [14, 6, 440.00, 2], // A4 C5 E5 A4
  [15, 0, 617.33, 2], [15, 2, 739.99, 2], [15, 4, 880.00, 4],                     // D#5 F#5 A5 (B7)
];

// --- Письмо-проза: нежная гармония в F-dur (мягкая субдоминанта к C-dur котиков) ---
const LETTER_PROGRESSION = ['F', 'Am', 'Bb', 'C', 'Dm', 'Bb', 'C', 'F'];

// --- Письмо-стих: проще и светлее, по аккорду на строку ---
// Строфа = 4 строки = 4 аккорда; за 32-секундный цикл прогрессия проходит несколько раз
const LETTER_POEM_PROGRESSION = ['F', 'Dm', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C'];

const CHORDS_LETTER = {
  F:  [261.63, 349.23, 440.00], // C4 F4 A4
  Am: [220.00, 261.63, 329.63], // A3 C4 E4
  Bb: [233.08, 293.66, 349.23], // Bb3 D4 F4
  C:  [261.63, 329.63, 392.00], // C4 E4 G4
  Dm: [220.00, 293.66, 349.23], // A3 D4 F4
};

// --- Меню: тёплая короткая пьеса в F-dur (пад + арфа) ---
const MENU_PROGRESSION = ['F', 'Dm', 'Bb', 'C', 'Bb', 'C'];

const MENU_CHORDS = {
  F:  [261.63, 349.23, 440.00], // C4 F4 A4
  Dm: [220.00, 293.66, 349.23], // A3 D4 F4
  Bb: [233.08, 293.66, 349.23], // Bb3 D4 F4
  C:  [261.63, 329.63, 392.00], // C4 E4 G4
};

const MENU_ROOTS = {
  F: 87.31,   // F2
  Dm: 73.42,  // D2
  Bb: 116.54, // Bb2
  C: 130.81,  // C3
};

// Мелодия меню: простая тёплая тема в F-dur (прообраз шахматного мотива).
// [такт, доля, частота, длительность в долях]
const MENU_MELODY = [
  [0, 0, 523.25, 1.5], [0, 1.5, 698.46, 1.5],   // C5 F5  (F)
  [1, 0, 440.00, 1.5], [1, 1.5, 587.33, 1.5],   // A4 D5  (Dm)
  [2, 0, 587.33, 1.5], [2, 1.5, 698.46, 1.5],   // D5 F5  (Bb)
  [3, 0, 659.25, 3],                            // E5     (C)
  [4, 0, 698.46, 1.5], [4, 1.5, 587.33, 1.5],   // F5 D5  (Bb)
  [5, 0, 659.25, 1.5], [5, 1.5, 523.25, 1.5],   // E5 C5  (C)
];

// ============================================================
// Слои: сборка нот
// ============================================================

// Слои трека. Ноты: t — смещение внутри проигрыша, freq (Гц), dur (сек),
// type (форма волны), gain (громкость ноты), attack (сек, по желанию), freqEnd (глиссандо).
const LAYERS = {
  // Шахматы
  chessMelody: MELODY_NOTES.map(([bar, beat, freq, beats]) => ({
    t: bar * LOOP_BAR + beat * LOOP_BEAT,
    freq: freq,
    // 0.5 доли = короткая нота в ходе; раньше минимум был 0.5 с и «съедал» слот
    dur: Math.max(0.15, beats * LOOP_BEAT * 0.95),
    type: 'sine',
    gain: 0.11,
    attack: 0.01,
  })),
  chessPad: [],
  chessBass: [],
  chessCounter: MELODY_COUNTER.map(([bar, beat, freq, beats]) => ({
    t: bar * LOOP_BAR + beat * LOOP_BEAT,
    freq: freq,
    dur: beats * LOOP_BEAT * 0.95,
    type: 'triangle',
    gain: 0.045,
    attack: 0.25,
  })),

  // Котики
  catsLead: MELODY_CATS.map(([bar, step, freq, steps]) => ({
    t: bar * CATS_BAR + step * CATS_STEP,
    freq: freq,
    dur: Math.max(0.18, steps * CATS_STEP * 0.85),
    type: 'triangle',
    gain: 0.10,
    attack: 0.012,
  })),
  catsHarp: [],
  catsStrings: [],
  catsPad: [],
  catsBass: [],
  catsBrass: [],
  catsTimp: [],
  catsBells: [],

  // Мини-игра
  miniDrive: [],
  miniPulse: [],
  miniBells: [],
  miniDrums: [],
  miniLead: MINI_LEAD_NOTES.map(([bar, step, freq, steps]) => ({
    t: bar * MINI_BAR + step * MINI_STEP,
    freq: freq,
    dur: Math.max(0.15, steps * MINI_STEP * 0.9),
    type: 'sawtooth',
    gain: 0.07,
    attack: 0.01,
  })),

  // Письмо: стих — светлый марш-шаг, проза — фортепиано с падом
  letterPoemPad: [],
  letterPoemStrings: [],
  letterPoemBell: [],
  letterPoemClick: [],
  letterProsePad: [],
  letterProsePiano: [],
};

// Вторые (вариативные) рисунки на чётный проход. Ключа нет — слой звучит как в LAYERS.
const VARIANTS = { catsHarp: [], miniBells: [], miniLead: [], letterPoemBell: [], letterProsePiano: [] };

// Третьи рисунки (второй нечётный проход): орнаменты и филлы
const VARIANTS2 = {};

// Шахматы: пэд и бас по гармонии вальса. Классический рисунок «ом-па-па»:
// бас на «раз», два стаккато-аккорда на слабых долях, тихий пэд на весь такт.
function buildChessLayers() {
  PROGRESSION.forEach((chord, bar) => {
    const start = bar * LOOP_BAR;
    const tones = CHORDS[chord];

    // «Ом» — тоника на «раз», короткая, чтобы освободить место для «па-па»
    LAYERS.chessBass.push({
      t: start, freq: BASS_NOTES[chord],
      dur: LOOP_BEAT * 0.55, type: 'sine', gain: 0.18, attack: 0.015,
    });

    // «Па-па» — два стаккато-аккорда на доли 2 и 3
    [1, 2].forEach((beat) => {
      tones.forEach((freq) => {
        LAYERS.chessPad.push({
          t: start + beat * LOOP_BEAT, freq: freq,
          dur: LOOP_BEAT * 0.62, type: 'triangle', gain: 0.045, attack: 0.012,
        });
      });
    });

    // Связующий выдержанный пэд — между тактами не остаётся дырок
    tones.forEach((freq) => {
      LAYERS.chessPad.push({
        t: start, freq: freq, dur: LOOP_BAR * 0.98,
        type: 'sine', gain: 0.022, attack: 0.5, detune: 7,
      });
    });
  });
}

// Мини-игра: драйвовый аккомпанемент 120 BPM в e-moll
function buildMinigameLayers() {
  MINI_PROGRESSION.forEach((chord, bar) => {
    const start = bar * MINI_BAR;
    const tones = CHORDS_MINI[chord];
    const root = MINI_ROOTS[chord];

    // Остинато-бас восьмыми: тоника на сильных долях, квинта на слабых
    for (let i = 0; i < 8; i++) {
      const isBeat = i % 2 === 0;
      LAYERS.miniDrive.push({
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
        LAYERS.miniPulse.push({
          t: start + beat * MINI_BEAT,
          freq: freq,
          dur: 0.3,
          type: 'triangle',
          gain: beat === 0 ? 0.05 : 0.042,
          attack: 0.008,
        });
      });
    });

    // Звонкие колокольчики на слабые доли — решительный пульс
    [1, 3].forEach((beat) => {
      LAYERS.miniBells.push({
        t: start + beat * MINI_BEAT,
        freq: tones[2] * 2,
        dur: 1.0,
        type: 'sine',
        gain: 0.06,
        attack: 0.008,
      });
    });

    // Ударные: кик на 1 и 3, снейр на 2 и 4, хэт восьмыми с акцентом на сильных
    [0, 2].forEach((beat) => {
      LAYERS.miniDrums.push({
        t: start + beat * MINI_BEAT, freq: 120, freqEnd: 45,
        dur: 0.12, type: 'sine', gain: 0.13, attack: 0.003,
      });
    });
    [1, 3].forEach((beat) => {
      LAYERS.miniDrums.push({
        t: start + beat * MINI_BEAT,
        noise: true, dur: 0.14, gain: 0.075, attack: 0.001,
        filter: 'bandpass', freqStatic: 1800, q: 1.2,
      });
    });
    for (let i = 0; i < 8; i++) {
      LAYERS.miniDrums.push({
        t: start + i * MINI_STEP,
        noise: true, dur: 0.04, gain: i % 2 === 0 ? 0.045 : 0.03, attack: 0.001,
        filter: 'highpass', freqStatic: 7000, q: 0.8,
      });
    }
  });
}

// Письмо-стих: светлый марш-шаг, 180 BPM, такт = строка (4 стопы) = 4/3 с.
// Такт = 4 доли; челеста играет мотив-круг, деревянный клик — на «раз» и «три».
function buildLetterPoemLayers() {
  const bars = Math.round(LOOP_LEN / LETTER_POEM_PHRASE); // 24 такта по 4/3 с
  for (let bar = 0; bar < bars; bar++) {
    const start = bar * LETTER_POEM_PHRASE;
    const tones = CHORDS_LETTER[LETTER_POEM_PROGRESSION[bar % LETTER_POEM_PROGRESSION.length]];

    // Тёплый пад и мягкие струнные на всю строку
    tones.forEach((freq) => {
      LAYERS.letterPoemPad.push({ t: start, freq: freq, dur: LETTER_POEM_PHRASE * 0.98, type: 'sine', gain: 0.045, attack: 0.33, detune: 6 });
      LAYERS.letterPoemStrings.push({ t: start, freq: freq, dur: LETTER_POEM_PHRASE * 0.98, type: 'triangle', gain: 0.03, attack: 0.45, detune: 5 });
    });

    // Челеста: мотив-круг — 4 ноты, по ноте на стопу (долю)
    const circle = [tones[2], tones[1], tones[0] * 2, tones[1]];
    circle.forEach((freq, beat) => {
      LAYERS.letterPoemBell.push({ t: start + beat * LETTER_POEM_BEAT, freq: freq, dur: 0.35, type: 'sine', gain: 0.05, attack: 0.005 });
    });

    // Деревянный клик только на «раз» и «три» — ровный марш без частого стука
    [0, 2].forEach((beat) => {
      LAYERS.letterPoemClick.push({
        t: start + beat * LETTER_POEM_BEAT,
        noise: true,
        dur: 0.025,
        gain: beat === 0 ? 0.16 : 0.12,
        attack: 0.001,
        filter: 'bandpass',
        freqStatic: beat === 0 ? 1500 : 1900,
        q: 1.4,
      });
    });
  }
}

// Письмо-проза: тёплый пад и мягкое фортепианное арпеджио, 60 BPM, аккорд раз в 4 с
function buildLetterProseLayers() {
  LETTER_PROGRESSION.forEach((chord, phrase) => {
    const start = phrase * LETTER_PHRASE;
    const tones = CHORDS_LETTER[chord];

    // Тёплый пад на всю фразу
    tones.forEach((freq) => {
      LAYERS.letterProsePad.push({ t: start, freq: freq, dur: LETTER_PHRASE * 0.98, type: 'sine', gain: 0.05, attack: 1.4, detune: 7 });
    });

    // Фортепиано: мягкий рисунок восьмыми (8 нот за 4 с)
    const softFigure = [
      tones[0], tones[1], tones[2], tones[1],
      tones[2], tones[0] * 2, tones[1], tones[0],
    ];
    softFigure.forEach((freq, i) => {
      LAYERS.letterProsePiano.push({ t: start + i * LETTER_STEP, freq: freq, dur: 0.9, type: 'triangle', gain: 0.032, attack: 0.02 });
    });
  });
}

// Вторые рисунки слоёв на чётный проход: арфа котиков, колокольчики мини-игры,
// челеста стиха (обратный круг), фортепиано прозы (сверху)
function buildVariantLayers() {
  // Котики: арфа идёт зеркально базовому направлению
  CATS_PROGRESSION.forEach((chord, bar) => {
    const start = bar * CATS_BAR;
    const tones = CHORDS_CATS[chord];
    const downwards = bar % 2 === 0;
    const figure = downwards
      ? [tones[2], tones[1], tones[0], tones[0], tones[1], tones[2]]
      : [tones[0], tones[1], tones[2], tones[2], tones[1], tones[0]];
    figure.forEach((freq, i) => {
      VARIANTS.catsHarp.push({
        t: start + i * CATS_STEP, freq: freq,
        dur: 0.22, type: 'sine', gain: 0.03, attack: 0.006,
      });
    });
  });

  // Мини-игра: колокольчики на «раз» и «три» вместо слабых долей
  MINI_PROGRESSION.forEach((chord, bar) => {
    const start = bar * MINI_BAR;
    const tones = CHORDS_MINI[chord];
    [0, 2].forEach((beat) => {
      VARIANTS.miniBells.push({
        t: start + beat * MINI_BEAT,
        freq: tones[1] * 2,
        dur: 1.0,
        type: 'sine',
        gain: 0.055,
        attack: 0.008,
      });
    });
  });

  // Мини-игра: лид идёт синкопой вместо ровных восьмых
  VARIANTS.miniLead = MINI_LEAD_NOTES.map(([bar, step, freq, steps]) => {
    const syncopated = step % 4 === 2; // сдвигаем только «две» и «шесть»
    return {
      t: bar * MINI_BAR + (syncopated ? step + 1 : step) * MINI_STEP,
      freq: freq,
      dur: Math.max(0.15, (syncopated ? 1 : steps) * MINI_STEP * 0.9),
      type: 'sawtooth',
      gain: 0.07,
      attack: 0.01,
    };
  });

  // Письмо-стих: круг челесты идёт в обратную сторону
  const poemBars = Math.round(LOOP_LEN / LETTER_POEM_PHRASE);
  for (let bar = 0; bar < poemBars; bar++) {
    const start = bar * LETTER_POEM_PHRASE;
    const tones = CHORDS_LETTER[LETTER_POEM_PROGRESSION[bar % LETTER_POEM_PROGRESSION.length]];
    const circleB = [tones[1], tones[2], tones[1], tones[0] * 2];
    circleB.forEach((freq, beat) => {
      VARIANTS.letterPoemBell.push({ t: start + beat * LETTER_POEM_BEAT, freq: freq, dur: 0.35, type: 'sine', gain: 0.05, attack: 0.005 });
    });
  }

  // Письмо-проза: арпеджио начинается сверху
  LETTER_PROGRESSION.forEach((chord, phrase) => {
    const start = phrase * LETTER_PHRASE;
    const tones = CHORDS_LETTER[chord];
    const softFigureB = [tones[2], tones[1], tones[0], tones[1], tones[0] * 2, tones[2], tones[1], tones[0]];
    softFigureB.forEach((freq, i) => {
      VARIANTS.letterProsePiano.push({ t: start + i * LETTER_STEP, freq: freq, dur: 0.9, type: 'triangle', gain: 0.032, attack: 0.02 });
    });
  });
}

// Котики: торжественно-эпичный аккомпанемент 6/8, C-dur
function buildCatsLayers() {
  CATS_PROGRESSION.forEach((chord, bar) => {
    const start = bar * CATS_BAR;
    const tones = CHORDS_CATS[chord];
    const root = CATS_ROOTS[chord];
    const phrase = Math.floor(bar / 4);    // 0..6
    const build = phrase / 6;              // 0 → 1 к кадансу
    const cadence = bar >= 24;             // финальные такты

    // Орган/хор + струнные на весь такт — растут к кадансу
    tones.forEach((freq) => {
      LAYERS.catsPad.push({
        t: start, freq: freq, dur: CATS_BAR * 0.98,
        type: 'sine', gain: 0.03 + 0.025 * build, attack: 0.22, detune: 6,
      });
      LAYERS.catsStrings.push({
        t: start, freq: freq * 2, dur: CATS_BAR * 0.98,
        type: 'triangle', gain: 0.018 + 0.022 * build, attack: 0.32, detune: 5,
      });
    });

    // Бас — фундамент: тоника на «раз», квинта на вторую долю
    LAYERS.catsBass.push({ t: start, freq: root, dur: CATS_BAR * 0.6, type: 'sine', gain: 0.14, attack: 0.015 });
    LAYERS.catsBass.push({ t: start + 3 * CATS_STEP, freq: root * 1.5, dur: CATS_BAR * 0.32, type: 'sine', gain: 0.09, attack: 0.015 });

    // Арфа/колокола: искрящееся арпеджио (направление чередуется по тактам)
    const upwards = bar % 2 === 0;
    const figure = upwards
      ? [tones[0], tones[1], tones[2], tones[2] * 2, tones[1], tones[2]]
      : [tones[2], tones[2] * 2, tones[1], tones[0], tones[1], tones[2]];
    figure.forEach((freq, i) => {
      LAYERS.catsHarp.push({
        t: start + i * CATS_STEP, freq: freq,
        dur: 0.22, type: 'sine', gain: 0.028 + 0.012 * build, attack: 0.005,
      });
    });

    // Брасс: фанфарные акценты со второй половины, ярче к кадансу
    if (bar >= 8) {
      const accents = bar >= 20 ? [0, 3] : [0];
      accents.forEach((step) => {
        tones.forEach((freq) => {
          LAYERS.catsBrass.push({
            t: start + step * CATS_STEP, freq: freq,
            dur: 0.28, type: 'sawtooth',
            gain: (step === 0 ? 0.032 : 0.024) + 0.028 * build,
            attack: 0.02,
          });
        });
      });
    }

    // Литавры: удар на первую долю; в кадансе — дробь и вторые удары
    LAYERS.catsTimp.push({
      t: start, freq: 95, freqEnd: 48, dur: 0.45,
      type: 'sine', gain: 0.17 + 0.09 * build, attack: 0.005,
    });
    if (bar >= 16) {
      LAYERS.catsTimp.push({
        t: start + 3 * CATS_STEP, freq: 85, freqEnd: 45, dur: 0.35,
        type: 'sine', gain: 0.10, attack: 0.005,
      });
    }
    if (cadence) {
      for (let i = 0; i < 6; i++) {
        LAYERS.catsTimp.push({
          t: start + i * CATS_STEP, freq: i % 2 === 0 ? 95 : 85, freqEnd: 45,
          dur: 0.18, type: 'sine', gain: 0.08, attack: 0.004,
        });
      }
    }

    // Колокольчики — искры на слабых долях (со второй фразы)
    if (bar >= 4) {
      [1, 4].forEach((step) => {
        LAYERS.catsBells.push({
          t: start + step * CATS_STEP, freq: tones[2] * 4, dur: 0.6,
          type: 'sine', gain: 0.018 + 0.012 * build, attack: 0.003,
        });
      });
    }
  });
}

buildChessLayers();
buildMinigameLayers();
buildLetterPoemLayers();
buildLetterProseLayers();
buildVariantLayers();
buildCatsLayers();

// ============================================================
// Микро-вариации: аккомпанемент звучит «по-живому»
// ============================================================

// Детерминированный PRNG: рисунок прохода не меняется между сессиями
function makeRandom(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Что получает микро-сдвиги. Мелодии, лиды, литавры и сеточные клики
// держим строго по сетке — иначе сплывает каденция.
const HUMANIZED_LAYERS = [
  'chessPad', 'chessCounter', 'chessBass',
  'catsHarp', 'catsStrings', 'catsPad', 'catsBass', 'catsBrass', 'catsBells',
  'miniDrive', 'miniPulse', 'miniBells',
  'letterPoemPad', 'letterPoemStrings', 'letterPoemBell',
  'letterProsePad', 'letterProsePiano',
];

function humanizeNotes(notes, rnd) {
  notes.forEach((note) => {
    if (note.gain != null) note.gain = note.gain * (0.92 + rnd() * 0.16);
    // Ноту не вытягиваем за границу цикла — иначе она уедет в чужой проход
    if (note.t < LOOP_LEN - 0.05) note.t += rnd() * 0.012 - 0.006;
  });
}

function humanizeLayers() {
  const rnd = makeRandom(0x5EED1);
  HUMANIZED_LAYERS.forEach((layer) => {
    if (LAYERS[layer]) humanizeNotes(LAYERS[layer], rnd);
    if (VARIANTS[layer]) humanizeNotes(VARIANTS[layer], rnd);
  });
}

humanizeLayers();

// ============================================================
// Третий вариант прохода: орнаменты и филлы
// ============================================================

// Глубокая копия нот — вариант не должен менять базовый слой
function copyNotes(notes) {
  return notes.map((note) => {
    const copy = {};
    Object.keys(note).forEach((key) => { copy[key] = note[key]; });
    return copy;
  });
}

// Третьи рисунки: мелодия шахмат ярче, перезвон котиков и дробь мини-игры
// украшают последний такт цикла
function buildVariant2Layers() {
  // Шахматы: третья фраза (обычно тихая, на октаву ниже) звучит ярко
  VARIANTS2.chessMelody = copyNotes(LAYERS.chessMelody);
  VARIANTS2.chessMelody.forEach((note) => {
    const bar = Math.floor(note.t / LOOP_BAR);
    if (bar >= 8 && bar <= 11) note.freq = note.freq * 2;
  });

  // Котики: восходящий перезвон в последнем такте вместо обычных искр
  VARIANTS2.catsBells = copyNotes(LAYERS.catsBells);
  [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98].forEach((freq, i) => {
    VARIANTS2.catsBells.push({
      t: 27 * CATS_BAR + i * CATS_STEP, freq: freq,
      dur: 0.5, type: 'sine', gain: 0.03, attack: 0.004,
    });
  });

  // Мини-игра: дробь шестнадцатыми во второй половине последнего такта
  VARIANTS2.miniDrums = copyNotes(LAYERS.miniDrums);
  for (let i = 0; i < 8; i++) {
    VARIANTS2.miniDrums.push({
      t: 15 * MINI_BAR + (4 + i * 0.5) * MINI_STEP,
      noise: true, dur: 0.05, gain: 0.05 + 0.04 * (i / 7), attack: 0.001,
      filter: 'bandpass', freqStatic: 1600, q: 1.1,
    });
  }
}

buildVariant2Layers();

// ============================================================
// Базовые аудио-хелперы
// ============================================================

// Общий выход для эффектов: своя шина, чтобы не перегружать мастер музыки.
function sfxOutput() {
  return sfxGain || audioContext.destination;
}

// Готовит контекст и сообщает, можно ли играть.
function ensureAudio() {
  if (!audioContext) return false;
  if (audioContext.state !== 'running') audioContext.resume();
  return true;
}

// Один общий буфер белого шума на всё приложение. Раньше на каждый «шорох»
// выделялся свой AudioBuffer, а на iOS Safari частая игра свежих буферов даёт
// характерный треск. Разные всплески стартуют со случайного смещения.
const NOISE_BUFFER_SECONDS = 5.3; // с запасом под самый длинный свист (5 с)
let noiseSourceBuffer = null;

function noiseBuffer() {
  if (noiseSourceBuffer) return noiseSourceBuffer;
  const len = Math.ceil(audioContext.sampleRate * NOISE_BUFFER_SECONDS);
  const buffer = audioContext.createBuffer(1, len, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseSourceBuffer = buffer;
  return buffer;
}

// Рвём связи отыгравших узлов сразу по окончании источника, не дожидаясь
// сборщика мусора: иначе граф на телефонах разрастается и начинает трещать.
function releaseOnEnded(source, nodes) {
  source.onended = () => {
    try { source.disconnect(); } catch (e) { /* уже отключён */ }
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!node) continue;
      try { node.disconnect(); } catch (e) { /* уже отключён */ }
    }
  };
}

// Алгоритмический ревер: две всепроходные задержки для плотности и четыре
// параллельные гребёнки с затуханием. Возвращает вход — send'ы подключаются к
// нему; хвост уходит в reverbReturn.
function createReverb() {
  const input = audioContext.createGain();

  // Стерео-send сводим в моно: хвост всё равно раскладывается панорамой.
  const mono = audioContext.createGain();
  mono.channelCount = 1;
  mono.channelCountMode = 'explicit';
  mono.channelInterpretation = 'speakers';
  input.connect(mono);

  // Пред-задержка и срез низа — как в прежнем импульсе.
  const preDelay = audioContext.createDelay(0.05);
  preDelay.delayTime.value = REVERB_PREDELAY;
  const highpass = audioContext.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = REVERB_MIN_HZ;
  highpass.Q.value = 0.6;
  mono.connect(preDelay);
  preDelay.connect(highpass);

  // Всепроходной фильтр: y = -g·x + delay(x + g·y). Петля с одним усилителем
  // g < 1, поэтому устойчива по построению.
  const diffusers = REVERB_DIFFUSION.map((seconds) => {
    const delay = audioContext.createDelay(0.05);
    delay.delayTime.value = seconds;
    const inSum = audioContext.createGain();
    const outSum = audioContext.createGain();
    const negGain = audioContext.createGain();
    negGain.gain.value = -REVERB_DIFFUSION_G;
    const posGain = audioContext.createGain();
    posGain.gain.value = REVERB_DIFFUSION_G;
    inSum.connect(delay);
    delay.connect(outSum);
    negGain.connect(outSum);
    outSum.connect(posGain);
    posGain.connect(inSum);
    return { delay, inSum, outSum, negGain };
  });

  let diffused = highpass;
  diffusers.forEach((d) => {
    diffused.connect(d.inSum);
    diffused.connect(d.negGain);
    diffused = d.outSum;
  });

  const combInput = audioContext.createGain();
  combInput.gain.value = REVERB_INPUT_GAIN;
  diffused.connect(combInput);

  // Гребёнки: delay → lowpass → feedback → delay. Петлевое усиление меньше
  // единицы, поэтому каждая линия затухает за RT60 = REVERB_SECONDS.
  const pans = [-0.7, 0.7, -0.35, 0.35];
  REVERB_COMBS.forEach((seconds, i) => {
    const delay = audioContext.createDelay(0.5);
    delay.delayTime.value = seconds;
    const damping = audioContext.createBiquadFilter();
    damping.type = 'lowpass';
    damping.frequency.value = REVERB_DAMPING_HZ;
    damping.Q.value = 0.5;
    const feedback = audioContext.createGain();
    feedback.gain.value = Math.pow(10, -3 * seconds / REVERB_SECONDS);
    combInput.connect(delay);
    delay.connect(damping);
    damping.connect(feedback);
    feedback.connect(delay);

    const tap = audioContext.createGain();
    tap.gain.value = REVERB_COMB_TAP;
    damping.connect(tap);
    if (audioContext.createStereoPanner) {
      const pan = audioContext.createStereoPanner();
      pan.pan.value = pans[i];
      tap.connect(pan);
      pan.connect(reverbReturn);
    } else {
      tap.connect(reverbReturn);
    }
  });

  return input;
}

// Однотоновый звук с огибающей. Опции:
// at — когда начать; dur — длительность огибающей; gain — пик;
// type — форма волны; attack — время атаки; sustainFrac — доля dur, до которой
// держим пик (иначе сразу спад); glideTo/glideTime — глиссандо частоты;
// stopAfter — хвост после dur для osc.stop; destination — куда подключить;
// detune — центы второго голоса (детюн-пара для тепла пэдов).
function tone(o) {
  const dur = Math.max(0.01, o.dur);
  // Детюн-пара звучит громче одной ноты — компенсируем пик
  const gain = Math.max(0.0002, o.gain) / (o.detune ? 1.3 : 1);
  // Атака не должна переживать точку удержания — иначе события огибающей конфликтуют
  const attack = Math.min(o.attack != null ? o.attack : 0.008, dur * 0.7);
  const osc = audioContext.createOscillator();
  const g = audioContext.createGain();

  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.freq, o.at);
  if (o.glideTo) {
    const glideTime = o.glideTime != null ? o.glideTime : Math.min(dur, 0.28);
    osc.frequency.exponentialRampToValueAtTime(o.glideTo, o.at + glideTime);
  }

  g.gain.setValueAtTime(0.0001, o.at);
  g.gain.linearRampToValueAtTime(gain, o.at + attack);
  if (o.sustainFrac != null) g.gain.setValueAtTime(gain, o.at + dur * Math.min(o.sustainFrac, 0.9));
  g.gain.exponentialRampToValueAtTime(0.0001, o.at + dur);

  osc.connect(g);

  // Второй голос — чуть расстроенный, «живой» пэд вместо идеального синуса
  let osc2 = null;
  let mix = null;
  if (o.detune) {
    osc2 = audioContext.createOscillator();
    osc2.type = o.type || 'sine';
    osc2.frequency.setValueAtTime(o.freq, o.at);
    if (o.glideTo) {
      const glideTime = o.glideTime != null ? o.glideTime : Math.min(dur, 0.28);
      osc2.frequency.exponentialRampToValueAtTime(o.glideTo, o.at + glideTime);
    }
    osc2.detune.setValueAtTime(o.detune, o.at);
    mix = audioContext.createGain();
    mix.gain.value = 0.7;
    osc2.connect(mix);
    mix.connect(g);
  }

  g.connect(o.destination || sfxOutput());
  osc.start(o.at);
  osc.stop(o.at + dur + (o.stopAfter != null ? o.stopAfter : 0.02));
  if (osc2) {
    osc2.start(o.at);
    osc2.stop(o.at + dur + (o.stopAfter != null ? o.stopAfter : 0.02));
  }
  releaseOnEnded(osc, [g, osc2, mix]);
}

// Шумовой всплеск через фильтр. Опции:
// filter — тип фильтра; freqFrom/freqTo — срез (freqTo включает свип за dur);
// q — добротность; gain/attack — огибающая; at/dur — время.
function noiseBurst(o) {
  const dur = Math.max(0.01, o.dur);
  const noise = noiseBuffer();
  const src = audioContext.createBufferSource();
  src.buffer = noise;
  // Случайное смещение в общем буфере — одинаковых шорохов не бывает
  const offset = Math.random() * Math.max(0, noise.duration - dur - 0.1);

  const filter = audioContext.createBiquadFilter();
  filter.type = o.filter || 'bandpass';
  if (o.freqStatic) filter.frequency.value = o.freqStatic;
  else if (o.freqRange) filter.frequency.setValueAtTime(o.freqRange[0] + Math.random() * o.freqRange[1], o.at);
  else if (o.freqFrom) filter.frequency.setValueAtTime(o.freqFrom, o.at);
  if (o.freqTo) filter.frequency.exponentialRampToValueAtTime(o.freqTo, o.at + (o.sweep || dur));
  if (o.q != null) filter.Q.value = o.q;

  const g = audioContext.createGain();
  g.gain.setValueAtTime(0.0001, o.at);
  g.gain.linearRampToValueAtTime(o.gain, o.at + (o.attack != null ? o.attack : 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, o.at + dur);

  src.connect(filter);
  filter.connect(g);
  g.connect(o.destination || sfxOutput());
  src.start(o.at, offset);
  src.stop(o.at + dur + (o.stopAfter != null ? o.stopAfter : 0.02));
  releaseOnEnded(src, [filter, g]);
}

// Одноразовая шина для группы звуков; отключается сама через releaseMs.
function oneShotBus(gain, releaseMs, at) {
  const bus = audioContext.createGain();
  bus.gain.setValueAtTime(gain, at != null ? at : audioContext.currentTime);
  bus.connect(sfxOutput());
  setTimeout(() => {
    try { bus.disconnect(); } catch (e) { /* уже отключена */ }
  }, releaseMs);
  return bus;
}

// ============================================================
// Движок
// ============================================================

// Планирует одно событие слоя: ноту или деревянный клик (шумовой всплеск)
function scheduleNote(note, time, destination) {
  if (note.noise) {
    noiseBurst({
      at: time,
      dur: note.dur != null ? note.dur : 0.05,
      gain: note.gain != null ? note.gain : 0.4,
      attack: note.attack != null ? note.attack : 0.001,
      filter: note.filter || 'bandpass',
      freqStatic: note.freqStatic != null ? note.freqStatic : 1800,
      q: note.q != null ? note.q : 1.2,
      destination: destination,
    });
    return;
  }
  if (!note.freq) return;

  tone({
    freq: note.freq,
    at: time,
    dur: note.dur,
    gain: note.gain != null ? note.gain : 0.22,
    type: note.type || 'sine',
    attack: note.attack != null ? note.attack : Math.min(0.08, note.dur * 0.2),
    sustainFrac: 0.7,
    glideTo: note.freqEnd,
    glideTime: note.freqEnd ? Math.min(note.dur, 0.5) : undefined,
    detune: note.detune,
    destination: destination,
  });
}

// Сколько вариантов прохода чередуется (0 — базовый, 1 и 2 — с вариантами)
const PASS_VARIANTS = 3;

// Ноты слоя для конкретного варианта прохода: варианта нет — берём базовый
function notesForVariant(layer, variant) {
  if (variant === 1 && VARIANTS[layer] && VARIANTS[layer].length) return VARIANTS[layer];
  if (variant === 2 && VARIANTS2[layer] && VARIANTS2[layer].length) return VARIANTS2[layer];
  return LAYERS[layer];
}

// Предрассчитанные события прохода — плоские списки, отсортированные по времени.
// Планировщик ставит ноты окнами с опережением.
function buildPassEvents(variant) {
  const events = [];
  Object.keys(LAYERS).forEach((layer) => {
    const notes = notesForVariant(layer, variant);
    notes.forEach((note) => events.push({ layer: layer, note: note, t: note.t }));
  });
  events.sort((a, b) => a.t - b.t);
  return events;
}

const PASS_EVENTS = [0, 1, 2].map((variant) => buildPassEvents(variant));

// Окно планирования: ноты ставятся заранее на SCHEDULE_LOOKAHEAD секунд вперёд,
// но не весь 32-секундный проход разом (иначе сотни осцилляторов на пике).
const SCHEDULE_LOOKAHEAD = 2.5;
const SCHEDULE_INTERVAL = 200;
// Ноту, опоздавшую из-за подвисания главного потока, лучше пропустить, чем
// стартовать с середины огибающей (щелчок); допускаем лишь малую задержку.
const LATE_GRACE = 0.12;
let schedulerTimer = null;
let passIndex = 0;
let passStartTime = 0;   // аудио-время начала текущего прохода
let passEventIndex = 0;
let passEvents = PASS_EVENTS[0];

function resetScheduler(now, offset) {
  passIndex = 0;
  passStartTime = now + 0.05 - (offset || 0);
  passEventIndex = 0;
  passEvents = PASS_EVENTS[0];
}

function advancePass() {
  passIndex++;
  passStartTime += LOOP_LEN;
  passEventIndex = 0;
  passEvents = PASS_EVENTS[passIndex % PASS_VARIANTS];
}

// Сколько целых проходов цикла «уехало» в прошлое (вкладка была в фоне).
// 0 — догонять нечего.
function passesBehind(startTime, loopLen, now) {
  return startTime + loopLen < now ? Math.floor((now - startTime) / loopLen) : 0;
}

// Ставит ноты, попадающие в окно опережения, и заранее переходит к следующему проходу
function schedulerTick() {
  // Пока контекст не запущен, currentTime стоит — планировать нечего
  if (!audioContext || audioContext.state !== 'running') return;
  const now = audioContext.currentTime;
  const horizon = now + SCHEDULE_LOOKAHEAD;

  // Вкладка была в фоне: проход «уехал» в прошлое — перескакиваем вперёд
  const behind = passesBehind(passStartTime, LOOP_LEN, now);
  if (behind) {
    passIndex += behind;
    passStartTime += behind * LOOP_LEN;
    passEventIndex = 0;
    passEvents = PASS_EVENTS[passIndex % PASS_VARIANTS];
  }

  while (passEventIndex < passEvents.length) {
    const event = passEvents[passEventIndex];
    const time = passStartTime + event.t;
    if (time > horizon) break;
    const destination = layerGains[event.layer];
    if (destination && time >= now - LATE_GRACE) {
      scheduleNote(event.note, Math.max(time, now + 0.01), destination);
    }
    passEventIndex++;
  }

  if (passEventIndex >= passEvents.length && passStartTime + LOOP_LEN <= horizon) {
    advancePass();
  }
}

function startMusicLoop(offset) {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  resetScheduler(audioContext.currentTime, offset);
  schedulerTick();
  schedulerTimer = setInterval(schedulerTick, SCHEDULE_INTERVAL);
}

// ============================================================
// Музыка меню (короткая пьеса, отдельный цикл)
// ============================================================

// События пьесы: пад + бас + арфа — плоский список по времени
function buildMenuEvents() {
  const events = [];
  MENU_PROGRESSION.forEach((chord, bar) => {
    const start = bar * MENU_BAR;
    const tones = MENU_CHORDS[chord];

    // Тёплый пад на весь такт
    tones.forEach((freq) => {
      events.push({ t: start, note: { freq: freq, dur: MENU_BAR * 0.98, type: 'sine', gain: 0.06, attack: 0.5, detune: 6 } });
    });

    // Мягкий бас на «раз»
    events.push({ t: start, note: { freq: MENU_ROOTS[chord], dur: MENU_BAR * 0.85, type: 'sine', gain: 0.08, attack: 0.03 } });

    // Арфа: нежное арпеджио восьмыми (6 нот за такт)
    const step = MENU_BAR / 6;
    const upwards = bar % 2 === 0;
    const figure = upwards
      ? [tones[0], tones[1], tones[2], tones[0] * 2, tones[2], tones[1]]
      : [tones[2], tones[1], tones[0], tones[2], tones[1], tones[0] * 2];
    figure.forEach((freq, i) => {
      events.push({ t: start + i * step, note: { freq: freq, dur: 0.5, type: 'sine', gain: 0.022, attack: 0.01 } });
    });
  });

  // Мелодия поверх арфы — чтобы меню звучало пьесой, а не фоном
  MENU_MELODY.forEach(([bar, beat, freq, beats]) => {
    events.push({
      t: bar * MENU_BAR + beat * MENU_BEAT,
      note: { freq: freq, dur: beats * MENU_BEAT * 0.95, type: 'triangle', gain: 0.07, attack: 0.05, detune: 6 },
    });
  });

  events.sort((a, b) => a.t - b.t);
  return events;
}

const MENU_EVENTS = buildMenuEvents();

let menuTimer = null;
let menuStartTime = 0;
let menuEventIndex = 0;

// Тот же приём, что и у основного цикла: ноты ставятся окнами с опережением
function menuTick() {
  if (!audioContext || audioContext.state !== 'running' || !menuGain) return;
  const now = audioContext.currentTime;
  const horizon = now + SCHEDULE_LOOKAHEAD;

  // Возврат из фона: цикл «уехал» в прошлое — перескакиваем вперёд
  const behind = passesBehind(menuStartTime, MENU_LOOP_LEN, now);
  if (behind) {
    menuStartTime += behind * MENU_LOOP_LEN;
    menuEventIndex = 0;
  }

  while (menuEventIndex < MENU_EVENTS.length) {
    const event = MENU_EVENTS[menuEventIndex];
    const time = menuStartTime + event.t;
    if (time > horizon) break;
    if (time >= now - LATE_GRACE) scheduleNote(event.note, Math.max(time, now + 0.01), menuGain);
    menuEventIndex++;
  }

  if (menuEventIndex >= MENU_EVENTS.length && menuStartTime + MENU_LOOP_LEN <= horizon) {
    menuStartTime += MENU_LOOP_LEN;
    menuEventIndex = 0;
  }
}

function startMenuLoop() {
  if (menuTimer) {
    clearInterval(menuTimer);
    menuTimer = null;
  }
  menuStartTime = audioContext.currentTime + 0.05;
  menuEventIndex = 0;
  menuTick();
  menuTimer = setInterval(menuTick, SCHEDULE_INTERVAL);
}

// Плавно гасит тему меню и останавливает её планировщик
function stopMenuTheme(seconds) {
  if (!audioContext || !menuGain) return;
  const now = audioContext.currentTime;
  const current = menuGain.gain.value;
  menuGain.gain.cancelScheduledValues(now);
  menuGain.gain.setValueAtTime(current, now);
  menuGain.gain.linearRampToValueAtTime(0, now + seconds);

  if (menuTimer) {
    const timer = menuTimer;
    menuTimer = null;
    setTimeout(() => clearInterval(timer), seconds * 1000 + 200);
  }
}

// Запуск основной темы после меню: гасит меню и стартует цикл с такта 8
function startMainTheme(theme) {
  pendingTheme = theme || 'chess';
  mainThemeRequested = true;
  if (!audioContext || !musicGainNode) return; // музыка ещё не стартовала — begin() подхватит
  if (!schedulerTimer) {
    stopMenuTheme(0.5);
    startMusicLoop(INITIAL_PASS_OFFSET);
  }
  setTheme(pendingTheme, true);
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
// Слои входят с ближайшей границы фразы своей сцены; immediate — войти сразу, без ожидания такта.
function setTheme(name, immediate) {
  pendingTheme = name;
  if (!audioContext || !musicGainNode) return; // музыка ещё не запущена — запомнили
  if (currentTheme === name) return;

  currentTheme = name;
  const config = SCENE_CONFIG[name] || SCENE_CONFIG.chess;
  const scale = config.gain != null ? config.gain : 1;
  const startAt = immediate ? audioContext.currentTime : timeToNextBoundary(config.phrase != null ? config.phrase : LOOP_BAR);
  const fadeSeconds = immediate ? 0.5 : 1.5;
  Object.keys(layerGains).forEach((layer) => {
    const target = config.layers.indexOf(layer) !== -1 ? scale : 0;
    fadeLayer(layer, target, fadeSeconds, startAt);
  });
}

// Плавно убирает все слои для перехода (паузы) между сценами.
// Тема вернёт слои при следующем setTheme (в том числе с тем же именем).
function duckMusic(seconds) {
  if (!audioContext || !musicGainNode) return;
  Object.keys(layerGains).forEach((layer) => fadeLayer(layer, 0, seconds));
  // Сбрасываем тему, чтобы следующий setTheme (даже с тем же именем) вернул слои
  currentTheme = null;
}

// Крупный одношот приглушает музыку целиком, не убирая слои:
// звуковой «удар» пробивает, а фон остаётся. Слои при этом не теряются.
function duckFor(seconds, depth) {
  if (!audioContext || !musicGainNode) return;
  const now = audioContext.currentTime;
  const g = musicGainNode.gain;
  const target = MUSIC_MASTER_GAIN * (1 - depth);
  // Музыка и так тише целевого уровня (fade-in или stopMusic) — приглушать нечего
  if (g.value <= target) return;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(target, now + 0.3);
  g.linearRampToValueAtTime(MUSIC_MASTER_GAIN, now + seconds);
}

// Плавно гасит всю музыку и останавливает планировщик (для финала)
let stopMusicTimer = null;

function stopMusic(seconds) {
  if (!audioContext || !musicGainNode) return;

  const now = audioContext.currentTime;
  const current = musicGainNode.gain.value;
  musicGainNode.gain.cancelScheduledValues(now);
  musicGainNode.gain.setValueAtTime(current, now);
  musicGainNode.gain.linearRampToValueAtTime(0, now + seconds);
  currentTheme = null;

  // Повторный вызов не должен плодить таймеры остановки планировщика
  if (stopMusicTimer) clearTimeout(stopMusicTimer);
  stopMusicTimer = setTimeout(() => {
    stopMusicTimer = null;
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
  }, seconds * 1000 + 200);
}

// Общий мастер-чейн: мягкий лимитер
function createMasterChain() {
  const limiter = audioContext.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 6;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.005;
  limiter.release.value = 0.15;
  limiter.connect(audioContext.destination);
  masterOut = limiter;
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

function startMusic() {
  if (musicStarted || musicStarting) return;
  musicStarting = true;

  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  // На тач-устройствах просим буфер побольше ('playback'): запас против
  // недогрузок аудиопотока (треск), плата — небольшая задержка эффектов.
  const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  try {
    audioContext = touch ? new AudioCtor({ latencyHint: 'playback' }) : new AudioCtor();
  } catch (e) {
    try {
      audioContext = new AudioCtor();
    } catch (e2) {
      musicStarting = false;
      return; // Web Audio API не поддерживается — тихо игнорируем
    }
  }

  // Планировщик запускаем только на работающем контексте — иначе currentTime стоит
  const begin = () => {
    try {
      createMasterChain();

      // Мастер-громкость музыки
      musicGainNode = audioContext.createGain();
      musicGainNode.connect(masterOut);

      // Отдельная шина одношотов/интерфейсных звуков
      sfxGain = audioContext.createGain();
      sfxGain.gain.value = SFX_BUS_GAIN;
      sfxGain.connect(masterOut);

      // Fade-in мастера 2 сек
      musicGainNode.gain.setValueAtTime(0, audioContext.currentTime);
      musicGainNode.gain.linearRampToValueAtTime(MUSIC_MASTER_GAIN, audioContext.currentTime + 2);

      // Общий ревер (алгоритмический) и его возврат
      reverbReturn = audioContext.createGain();
      reverbReturn.gain.value = REVERB_WET;
      reverbReturn.connect(musicGainNode);
      reverbInput = createReverb();

      // Создаём шины слоёв (пока все выключены)
      layerGains = {};
      Object.keys(LAYERS).forEach((layer) => {
        const g = audioContext.createGain();
        g.gain.setValueAtTime(0, audioContext.currentTime);

        // Сухой тракт слоя: мягкий lowpass (по желанию) -> панорама -> мастер
        let tail = g;
        const cutoff = LAYER_FILTERS[layer];
        if (cutoff) {
          const filter = audioContext.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = cutoff;
          filter.Q.value = 0.7;
          g.connect(filter);
          tail = filter;
        }

        let out = tail;
        if (audioContext.createStereoPanner) {
          const panner = audioContext.createStereoPanner();
          panner.pan.value = LAYER_PAN[layer] != null ? LAYER_PAN[layer] : 0;
          tail.connect(panner);
          out = panner;
        }
        out.connect(musicGainNode);

        // Отправка в общий ревер (после громкости слоя — затухание слоя
        // останавливает подачу, но хвост в convolver звучит дальше)
        const send = LAYER_REVERB_SEND[layer] != null ? LAYER_REVERB_SEND[layer] : REVERB_DEFAULT_SEND;
        if (send > 0) {
          const sendNode = audioContext.createGain();
          sendNode.gain.value = send;
          out.connect(sendNode);
          sendNode.connect(reverbInput);
        }

        layerGains[layer] = g;
      });

      // Отдельная шина темы меню (короткая пьеса)
      menuGain = audioContext.createGain();
      menuGain.gain.setValueAtTime(0, audioContext.currentTime);
      menuGain.gain.linearRampToValueAtTime(1, audioContext.currentTime + 1.5);
      menuGain.connect(musicGainNode);
      const menuSend = audioContext.createGain();
      menuSend.gain.value = MENU_REVERB_SEND;
      menuGain.connect(menuSend);
      menuSend.connect(reverbInput);

      // Одношоты звучат в том же пространстве, что и музыка
      const sfxSend = audioContext.createGain();
      sfxSend.gain.value = SFX_REVERB_SEND;
      sfxGain.connect(sfxSend);
      sfxSend.connect(reverbInput);

      musicStarted = true;
      musicStarting = false;
      currentTheme = null;

      if (mainThemeRequested) {
        // Основную тему запросили до старта музыки (игра/дебаг) — минуем меню
        startMusicLoop(INITIAL_PASS_OFFSET);
        setTheme(pendingTheme || 'chess', true);
      } else {
        pendingTheme = 'menu';
        startMenuLoop();
      }

      document.addEventListener('visibilitychange', onVisibilityChange);
    } catch (e) {
      musicStarting = false;
      // Ошибка инициализации — тихо игнорируем
    }
  };

  if (audioContext.state === 'suspended') {
    audioContext.resume().then(begin).catch(() => { musicStarting = false; });
  } else {
    begin();
  }
}

// Возврат из фона: подтягиваем планировщики и возобновляем приостановленный контекст
function onVisibilityChange() {
  if (document.hidden || !audioContext) return;
  if (audioContext.state !== 'running') audioContext.resume();
  // Тикаем только тот планировщик, который реально играет, — второй вхолостую
  // планировал бы беззвучные ноты в шины с нулевой громкостью
  if (menuTimer) menuTick();
  if (schedulerTimer) schedulerTick();
}

// ============================================================
// Одношоты и интерфейсные звуки
// ============================================================

// Длинные переходные ризеры (котики, письмо) не должны наслаиваться друг на друга
let longTransitionUntil = 0;

// Мягкий перезвон при мате (не зависит от слоёв и темы)
function playCheckmateChime() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.02;
  const bus = oneShotBus(1, 2000, now);

  [1046.50, 1318.51, 1567.98].forEach((freq, i) => {
    tone({ freq: freq, at: now + i * 0.13, dur: 1.1, gain: 0.10, type: 'sine', attack: 0.01, stopAfter: 0.1, destination: bus });
  });
}

// Перезвон поздравления цитирует фанфарный мотив новой темы котиков (до–ми–соль)
function playGreetingChime() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.02;
  const step = CATS_STEP; // восьмая темы
  const bus = oneShotBus(0.9, 3000, now);

  // Фанфарный взлёт по мотиву темы: C5 – E5 – G5 (с точкой, «торжественно»)
  const run = [523.25, 659.25, 783.99]; // C E G
  run.forEach((freq, i) => {
    tone({ freq: freq, at: now + i * step * 1.5, dur: 0.36, gain: 0.08 + 0.01 * i, type: 'triangle', attack: 0.008, destination: bus });
  });

  // Кульминация: подтяжка G5 → C6
  const pounce = now + run.length * step * 1.5;
  tone({ freq: 783.99, at: pounce, dur: 0.5, gain: 0.12, type: 'triangle', glideTo: 1046.50, destination: bus });

  // Торжественное «та-да»: брасс-стаб + колокольчик, плюс мягкий удар литавра
  const chordAt = pounce + step * 1.5;
  [261.63, 329.63, 392.00, 523.25, 1046.50].forEach((freq, i) => {
    tone({
      freq: freq, at: chordAt, dur: 0.9,
      gain: i < 3 ? 0.05 : 0.08,
      type: i < 3 ? 'sawtooth' : 'triangle',
      attack: 0.015, stopAfter: 0.05, destination: bus,
    });
  });

  tone({ freq: 95, at: chordAt, dur: 0.4, gain: 0.12, type: 'sine', glideTo: 48, glideTime: 0.3, attack: 0.005, stopAfter: 0.05, destination: bus });
}

// Восходящая гамма в момент, когда открывается финиш
function playFinishFanfare() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.02;
  const bus = oneShotBus(0.9, 2500, now);

  // Восходящая ля-минорная гамма на две октавы
  const scale = [440.00, 493.88, 523.25, 587.33, 659.25, 698.46, 783.99, 880.00];
  scale.forEach((freq, i) => {
    tone({ freq: freq, at: now + i * 0.11, dur: 0.5, gain: 0.10, type: 'triangle', attack: 0.01, stopAfter: 0.05, destination: bus });
  });
}

// Светлый аккорд в момент «ФИНИШа» и конфетти
function playFinishChord() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.02;
  const bus = oneShotBus(1, 2600, now);

  // Мажорный аккорд (до-мажор) — праздничный удар
  [523.25, 659.25, 783.99, 1046.50].forEach((freq, i) => {
    tone({ freq: freq, at: now, dur: 2.2, gain: 0.11, type: i === 0 ? 'triangle' : 'sine', attack: 0.02, stopAfter: 0.1, destination: bus });
  });
}

// Переход к письму: тёплый подъём, раскрытие подарка, залив света
// и шелест бумаги. Биты синхронизированы с enterMinigameTransitioning.
function playLetterTransition() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.02;
  if (now < longTransitionUntil) return; // предыдущий длинный переход ещё звучит
  const OPEN = 3.6;   // крышка поднимается (после паузы-предвкушения)
  const BLOOM = 5.0;  // тёплый свет заливает экран
  const LETTER = 6.8; // появляется письмо
  longTransitionUntil = now + LETTER + 1.5;

  const bus = oneShotBus(1, (LETTER + 2.4) * 1000, now);

  // 1) Тёплый подъём-пэд: тянется до залива, чтобы не было тихого провала
  [220.00, 277.18, 329.63].forEach((freq, i) => {
    tone({ freq: freq, at: now + i * 0.04, dur: BLOOM + 0.4, gain: 0.06, type: 'triangle', glideTo: freq * 2, glideTime: BLOOM, attack: 0.25, destination: bus });
  });
  // Тихое нарастающее «дыхание» шума
  noiseBurst({ at: now, dur: BLOOM, gain: 0.03, attack: 0.5, filter: 'bandpass', freqFrom: 350, freqTo: 1500, q: 0.9, destination: bus });

  // 2) Колокольчик раскрытия крышки
  [1046.50, 1318.51, 1567.98].forEach((freq, i) => {
    tone({ freq: freq, at: now + OPEN + i * 0.07, dur: 0.9, gain: 0.07, type: 'sine', attack: 0.006, destination: bus });
  });

  // 3) Тёплый аккорд на залив света
  [261.63, 329.63, 392.00, 523.25].forEach((freq, i) => {
    tone({ freq: freq, at: now + BLOOM, dur: 1.6, gain: 0.05, type: i === 0 ? 'triangle' : 'sine', attack: 0.14, destination: bus });
  });

  // 4) Шелест бумаги и мягкий колокольчик при появлении письма
  noiseBurst({ at: now + LETTER, dur: 0.4, gain: 0.05, attack: 0.03, filter: 'highpass', freqFrom: 900, freqTo: 2200, destination: bus });
  tone({ freq: 880, at: now + LETTER + 0.08, dur: 0.8, gain: 0.06, type: 'sine', glideTo: 1174.66, glideTime: 0.2, attack: 0.03, destination: bus });
}

// «Крадущийся» переход к котикам — пиццикато-арфа в C-dur и лёгкая дробь
function playCatsTransitionSound() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.02;
  if (now < longTransitionUntil) return; // предыдущий длинный ризер ещё звучит
  longTransitionUntil = now + 6.5;
  duckFor(6.5, 0.35);
  const bus = oneShotBus(1, 6500, now);

  // Арфа крадётся вверх по C-dur с лёгким ускорением
  const climb = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];
  const STEP = 0.32;
  climb.forEach((freq, i) => {
    const at = now + i * STEP - i * i * 0.002;
    tone({ freq: freq, at: at, dur: 0.5, gain: 0.035 + 0.05 * (i / (climb.length - 1)), type: 'triangle', attack: 0.006, destination: bus });
  });

  // Мягкая ускоряющаяся дробь литавр
  const hits = [0, 1.0, 1.8, 2.45, 2.95, 3.35, 3.68, 3.95, 4.16];
  hits.forEach((offset, i) => {
    tone({ freq: 90, at: now + offset, dur: 0.4, gain: 0.05 + 0.04 * (i / hits.length), type: 'sine', glideTo: 48, glideTime: 0.35, attack: 0.005, stopAfter: 0.05, destination: bus });
  });

  // Финальный колокольчик на доминанте — затакт к C-dur теме
  tone({ freq: 1567.98, at: now + 4.2, dur: 1.2, gain: 0.07, type: 'sine', attack: 0.006, destination: bus });
}

// СЮРПРИЗ: бум сверхновой — низкий гул, воздушный вуш и звёздный перезвон
function playSupernovaSound() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.02;
  duckFor(2.6, 0.4);
  const bus = oneShotBus(1, 2400, now);

  // Низкий гул с длинным хвостом
  tone({ freq: 92, at: now, dur: 1.5, gain: 0.26, type: 'sine', glideTo: 42, glideTime: 1.1, attack: 0.02, stopAfter: 0.1, destination: bus });

  // Воздушный вуш — раскрывающийся шумовой срез
  noiseBurst({ at: now, dur: 0.9, gain: 0.09, attack: 0.02, filter: 'bandpass', freqFrom: 260, freqTo: 3200, q: 1.1, destination: bus });

  // Звёздный перезвон вверх
  [1046.50, 1318.51, 1567.98, 2093.00].forEach((freq, i) => {
    tone({ freq: freq, at: now + 0.03 + i * 0.055, dur: 0.7, gain: 0.055, type: 'triangle', attack: 0.006, destination: bus });
  });
}

// Короткие звуки ходов в шахматах
function playChessSound(kind) {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.01;

  function blip(freq, at, dur, gain, type) {
    tone({ freq: freq, at: at, dur: dur, gain: gain, type: type || 'sine', attack: 0.008 });
  }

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
  }
}

// KOT: мягкое «мур» при клике по котику. pitchBase — своя высота у каждого котика
function playCatMeowSound(pitchBase) {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.01;
  const base = pitchBase || 330;
  const dur = 0.36;

  const osc = audioContext.createOscillator();
  const g = audioContext.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.linearRampToValueAtTime(base * 1.12, now + 0.09);
  osc.frequency.exponentialRampToValueAtTime(base * 0.82, now + dur);

  // Лёгкая «мурлыкающая» дрожь
  const vibrato = audioContext.createOscillator();
  const vibratoGain = audioContext.createGain();
  vibrato.type = 'sine';
  vibrato.frequency.value = 22;
  vibratoGain.gain.value = base * 0.03;
  vibrato.connect(vibratoGain);
  vibratoGain.connect(osc.frequency);

  // Мягкий, но более яркий фильтр — «мур» слышно лучше
  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(3200, now);
  filter.frequency.exponentialRampToValueAtTime(2000, now + dur);
  filter.Q.value = 0.8;

  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.18, now + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  osc.connect(filter);
  filter.connect(g);
  g.connect(sfxOutput());
  osc.start(now);
  osc.stop(now + dur + 0.03);
  vibrato.start(now);
  vibrato.stop(now + dur + 0.03);
  releaseOnEnded(osc, [filter, g, vibrato, vibratoGain]);
}

// Короткий упругий «бойнг» прыжка котика
function playCatJumpSound() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.01;

  // Основной тон: подъём вверх
  tone({ freq: 320, at: now, dur: 0.2, gain: 0.12, type: 'triangle', glideTo: 760, glideTime: 0.16, attack: 0.012 });

  // Лёгкий высокий щелчок — «отталкивание» от земли
  tone({ freq: 1200, at: now, dur: 0.05, gain: 0.035, type: 'square', attack: 0.004, stopAfter: 0.01 });
}

// Мягкий уход вниз — котик пригнулся
function playCatDuckSound() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.01;

  // Низкий скользящий тон вниз
  tone({ freq: 420, at: now, dur: 0.18, gain: 0.11, type: 'sine', glideTo: 160, glideTime: 0.15, attack: 0.012 });

  // Короткий «шорох» приседа через полосовой фильтр
  noiseBurst({ at: now, dur: 0.13, gain: 0.05, attack: 0.01, filter: 'bandpass', freqFrom: 900, freqTo: 400, q: 1.2 });
}

// MINI: грустное нисходящее «мяу» при провале котика
function playCatFailSound() {
  if (!ensureAudio()) return;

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
  oscGain.connect(sfxOutput());
  osc.start(now);
  osc.stop(now + 1.1);
  vibrato.start(now);
  vibrato.stop(now + 1.1);
  releaseOnEnded(osc, [filter, oscGain, vibrato, vibratoGain]);

  // Комичный «спад» в конце
  tone({ freq: 300, at: now + 0.9, dur: 0.4, gain: 0.09, type: 'triangle', glideTo: 120, glideTime: 0.35, attack: 0.05, stopAfter: 0.05 });
}

// MINI: короткий тёплый «дзынь» собранного сердечка
function playHeartSound() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.01;
  const bus = oneShotBus(0.8, 900, now);

  // Две ноты вверх — лёгкая, «сладкая» искорка
  tone({ freq: 1046.50, at: now, dur: 0.34, gain: 0.09, type: 'sine', attack: 0.006, destination: bus });
  tone({ freq: 1567.98, at: now + 0.05, dur: 0.42, gain: 0.06, type: 'sine', attack: 0.006, destination: bus });
}

// KOT: мягкий «пуф»/пружинка приземления котика
function playCatLandSound() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.01;

  // Пружинка: быстрый подъём вверх
  tone({ freq: 180, at: now, dur: 0.22, gain: 0.11, type: 'triangle', glideTo: 520, glideTime: 0.12, attack: 0.01 });

  // Мягкий «пуф» — короткий шум
  noiseBurst({ at: now, dur: 0.09, gain: 0.05, attack: 0.006, filter: 'lowpass', freqStatic: 900, stopAfter: 0.01 });
}

// Тихий «царапок» пера под печатный эффект письма
function playTypingSound() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.01;

  // Очень короткий шумовой тик со случайной высотой — звучит живо
  noiseBurst({
    at: now, dur: 0.03, gain: 0.1, attack: 0.003,
    filter: 'bandpass', freqRange: [1800, 800], q: 2, stopAfter: 0.01,
  });
}

// Мягкий «шелест конверта» при открытии второго письма
function playEnvelopeSound() {
  if (!ensureAudio()) return;

  const now = audioContext.currentTime + 0.01;

  // Шелест бумаги: короткий шум с уходящим вверх фильтром
  noiseBurst({ at: now, dur: 0.35, gain: 0.06, attack: 0.04, filter: 'highpass', freqFrom: 800, freqTo: 2000 });

  // Тихий колокольчик — «письмо раскрылось»
  tone({ freq: 880, at: now + 0.12, dur: 0.68, gain: 0.07, type: 'sine', glideTo: 1174.66, glideTime: 0.18, attack: 0.03, stopAfter: 0.05 });
}
