// ===== Резервный плеер для Firefox на Android =====
// В Firefox для Android (151+) Web Audio идёт через 6-мс буфер AAudio: трещит
// даже одиночный осциллятор, latencyHint не реализован (bug 2087144). Обычный
// HTML <audio> играет через глубокий буфер Android и звучит чисто. Поэтому здесь
// весь звук — через <audio>: заранее отрендеренные Ogg Opus из audio/ (генератор —
// tools/render-audio.html). Realtime AudioContext на этой платформе не создаётся.
(function () {
  'use strict';

  const ua = navigator.userAgent || '';
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  // Firefox для Android; FxiOS (iOS) не подходит — там WebKit.
  // «Версия для ПК» в Firefox Android прячет Android из UA, но тач-указатель
  // (pointer: coarse) остаётся — ловим и этот случай.
  const isFirefoxAndroid = /Firefox\//.test(ua) && (/Android/.test(ua) || coarse);
  // Ручная проверка резервного плеера на десктопе: ?audio=html
  const forced = /[?&]audio=html(?:&|$)/.test(location.search);
  if (!isFirefoxAndroid && !forced) return;
  if (typeof window.Audio !== 'function') return;

  window.__musicFallback = true;

  const AUDIO_DIR = 'audio/';
  const FADE_MASTER = 2000;      // общий fade-in мастера (как musicGainNode в Web Audio)
  const FADE_MENU_IN = 1500;     // вход темы меню
  const FADE_IMMEDIATE = 500;    // срочная смена темы / уход из меню
  const FADE_THEME = 1500;       // плавная смена темы по границе фразы
  const TICK_MS = 40;            // частота обновления громкостей

  const SFX = {
    chessSelect: 'sfx-chess-select.ogg',
    chessMove: 'sfx-chess-move.ogg',
    chessCapture: 'sfx-chess-capture.ogg',
    chessError: 'sfx-chess-error.ogg',
    checkmate: 'sfx-checkmate.ogg',
    greeting: 'sfx-greeting.ogg',
    finishFanfare: 'sfx-finish-fanfare.ogg',
    finishChord: 'sfx-finish-chord.ogg',
    catsTransition: 'sfx-cats-transition.ogg',
    supernova: 'sfx-supernova.ogg',
    letterTransition: 'sfx-letter-transition.ogg',
    meow300: 'sfx-meow-300.ogg',
    meow350: 'sfx-meow-350.ogg',
    meow415: 'sfx-meow-415.ogg',
    catJump: 'sfx-cat-jump.ogg',
    catDuck: 'sfx-cat-duck.ogg',
    catFail: 'sfx-cat-fail.ogg',
    heart: 'sfx-heart.ogg',
    catLand: 'sfx-cat-land.ogg',
    typing: 'sfx-typing.ogg',
    envelope: 'sfx-envelope.ogg',
  };

  const state = {
    started: false,
    stopped: false,
    mainStarted: false,
    mainRequested: false,
    pendingMain: 'chess',
    theme: null,
    clockStart: 0,        // performance.now() в момент отсчёта позиции цикла
    clockPos: 0,          // позиция в цикле (сек) в момент clockStart
    voices: [],           // голоса музыки: { el, fade }
    pendingSwitch: null,  // таймер отложенной смены темы
    switchToken: 0,
    master: null,         // { start, from, to, dur }
    duck: null,           // { start, from, depth, seconds }
    ticker: null,
    longTransitionUntil: 0,
    container: null,
    warmed: Object.create(null), // файлы, уже прогретые в HTTP-кэш через fetch
    sfxPools: Object.create(null), // файл -> пул <audio>, чтобы не создавать элемент на каждый звук
    sfxIndex: Object.create(null),
  };

  function nowMs() { return performance.now(); }
  function nowSec() { return performance.now() / 1000; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function ensureContainer() {
    if (state.container) return state.container;
    const div = document.createElement('div');
    div.id = 'audioFallback';
    div.hidden = true;
    (document.body || document.documentElement).appendChild(div);
    state.container = div;
    return div;
  }

  function makeAudio(file) {
    const el = new Audio();
    el.preload = 'auto';
    el.src = AUDIO_DIR + file;
    ensureContainer().appendChild(el);
    return el;
  }

  function disposeAudio(el) {
    try { el.pause(); } catch (e) { /* уже на паузе */ }
    try {
      el.removeAttribute('src');
      el.load();
    } catch (e) { /* элемент уже удалён */ }
    try { el.remove(); } catch (e) { /* уже удалён */ }
  }

  // Прогреваем файл в HTTP-кэш, не создавая декодер: новый <audio> возьмёт его оттуда
  function warmFile(file) {
    if (state.warmed[file]) return;
    state.warmed[file] = true;
    const run = () => {
      try { fetch(AUDIO_DIR + file, { cache: 'force-cache' }).catch(() => {}); } catch (e) { /* старый браузер */ }
    };
    if (document.readyState !== 'loading') run();
    else document.addEventListener('DOMContentLoaded', run, { once: true });
  }

  // --- Общий тикер фейдов музыки ---
  function masterLevel(now) {
    const m = state.master;
    if (!m) return 1;
    const p = m.dur > 0 ? clamp01((now - m.start) / m.dur) : 1;
    return m.from + (m.to - m.from) * p;
  }

  function duckLevel(now) {
    const d = state.duck;
    if (!d) return 1;
    const t = (now - d.start) / 1000;
    if (t >= d.seconds) {
      state.duck = null;
      return 1;
    }
    const target = 1 - d.depth;
    if (t < 0.3) return d.from + (target - d.from) * (t / 0.3);
    return target + (1 - target) * ((t - 0.3) / Math.max(0.01, d.seconds - 0.3));
  }

  function voiceLevel(v, now) {
    const f = v.fade;
    if (!f) return v.level != null ? v.level : 0;
    const p = f.dur > 0 ? clamp01((now - f.start) / f.dur) : 1;
    return f.from + (f.to - f.from) * p;
  }

  function fadeVoice(v, to, ms) {
    v.fade = { from: voiceLevel(v, nowMs()), to: to, start: nowMs(), dur: ms };
  }

  function applyVolume(v, level) {
    // Пишем .volume, только когда уровень реально изменился: лишняя запись
    // дёргает медиаэлемент на каждом тике даже после окончания фейда
    const target = clamp01(level);
    if (v.appliedVolume != null && Math.abs(target - v.appliedVolume) < 0.004) return;
    v.appliedVolume = target;
    v.el.volume = target;
  }

  function tick() {
    const now = nowMs();
    if (state.master && now - state.master.start >= state.master.dur) state.master = null;
    const m = masterLevel(now);
    const d = duckLevel(now);
    let busy = !!(state.master || state.duck);
    for (let i = state.voices.length - 1; i >= 0; i--) {
      const v = state.voices[i];
      const f = v.fade;
      if (f) {
        const done = f.dur <= 0 || (now - f.start) >= f.dur;
        if (done) {
          if (f.to === 0) {
            disposeAudio(v.el);
            state.voices.splice(i, 1);
            continue;
          }
          v.level = f.to;
          v.fade = null;
        } else {
          busy = true;
        }
      }
      applyVolume(v, voiceLevel(v, now) * m * d);
    }
    // Фейдов больше нет — тикер останавливаем, он держал таймер 25 раз/с
    if (!busy) stopTicker();
  }

  function touchTicker() {
    if (!state.ticker) state.ticker = setInterval(tick, TICK_MS);
    tick();
  }

  function stopTicker() {
    if (state.ticker) {
      clearInterval(state.ticker);
      state.ticker = null;
    }
  }

  // Позиция (сек) внутри 32-секундного цикла основной темы
  function loopPhase(now) {
    const loopLen = typeof LOOP_LEN === 'number' ? LOOP_LEN : 32;
    const elapsed = (now - state.clockStart) / 1000;
    return (((state.clockPos + elapsed) % loopLen) + loopLen) % loopLen;
  }

  function dropVoice(voice) {
    const i = state.voices.indexOf(voice);
    if (i !== -1) state.voices.splice(i, 1);
    disposeAudio(voice.el);
    if (!state.voices.length) stopTicker();
  }

  // Запуск циклического голоса с указанной позиции в файле
  function startVoice(file, pos, fadeMs, isMain) {
    const el = makeAudio(file);
    el.loop = true;
    el.volume = 0;
    const voice = { el: el, fade: { from: 0, to: 1, start: nowMs(), dur: fadeMs }, isMain: !!isMain, level: 0, appliedVolume: 0 };
    state.voices.push(voice);
    let started = false;
    const go = () => {
      if (started) return;
      started = true;
      try { el.currentTime = pos || 0; } catch (e) { /* ещё нет метаданных */ }
      const p = el.play();
      if (p && p.catch) {
        p.catch(() => {
          // Не удалось запустить (нет файла / автоплей запрещён) — голос убираем
          voice.fade = null;
          dropVoice(voice);
        });
      }
      // Отсчёт фейда — от фактического старта
      if (voice.fade) voice.fade.start = nowMs();
      touchTicker();
    };
    const onMeta = () => {
      el.removeEventListener('loadedmetadata', onMeta);
      go();
    };
    if (el.readyState >= 1) {
      go();
    } else {
      el.addEventListener('loadedmetadata', onMeta);
      el.onerror = () => dropVoice(voice);
      // Страховка: если метаданные не пришли за 1.5 с, пробуем запустить как есть
      setTimeout(() => {
        if (!started) {
          el.removeEventListener('loadedmetadata', onMeta);
          go();
        }
      }, 1500);
    }
    return voice;
  }

  function fadeOutVoices(except, ms) {
    state.voices.forEach((v) => {
      if (v === except) return;
      fadeVoice(v, 0, ms);
    });
  }

  function startMainVoice(file, pos, fadeInMs, fadeOutMs) {
    const voice = startVoice(file, pos, fadeInMs, true);
    fadeOutVoices(voice, fadeOutMs);
    return voice;
  }

  // Какой файл соответствует теме (letterPoem -> loop-letter-poem.ogg)
  function loopFileFor(theme) {
    return 'loop-' + String(theme || 'chess').replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + '.ogg';
  }

  // Прогрев следующего цикла по сценарию игры (сцены линейны)
  function warmNext(theme) {
    if (theme === 'chess') {
      warmFile(loopFileFor('cats'));
      warmFile(loopFileFor('minigame'));
    } else if (theme === 'cats') {
      warmFile(loopFileFor('minigame'));
    } else if (theme === 'minigame') {
      warmFile(loopFileFor('letterPoem'));
      warmFile(loopFileFor('letterProse'));
    } else if (theme === 'letterPoem') {
      warmFile(loopFileFor('letterProse'));
    }
  }

  // --- Переключение темы ---
  function switchTheme(name, immediate) {
    if (state.stopped) return;
    if (state.theme === name) return;
    state.theme = name;
    if (state.pendingSwitch) {
      clearTimeout(state.pendingSwitch);
      state.pendingSwitch = null;
    }
    const config = (typeof SCENE_CONFIG === 'object' && SCENE_CONFIG[name]) || (typeof SCENE_CONFIG === 'object' && SCENE_CONFIG.chess) || {};
    const loopLen = typeof LOOP_LEN === 'number' ? LOOP_LEN : 32;
    const unit = config.phrase != null ? config.phrase : (typeof LOOP_BAR === 'number' ? LOOP_BAR : 2);
    const file = loopFileFor(name);
    warmNext(name);

    if (immediate) {
      const pos = loopPhase(nowMs());
      startMainVoice(file, pos, FADE_IMMEDIATE, FADE_IMMEDIATE);
      return;
    }

    const now = nowMs();
    const phase = loopPhase(now);
    let next = Math.ceil(phase / unit) * unit;
    if (next >= loopLen) next = loopLen;
    const delayMs = Math.max(0, next - phase) * 1000;
    const pos = next % loopLen;
    const token = ++state.switchToken;
    warmFile(file);
    state.pendingSwitch = setTimeout(() => {
      state.pendingSwitch = null;
      if (token !== state.switchToken || state.stopped || state.theme !== name) return;
      startMainVoice(file, pos, FADE_THEME, FADE_THEME);
    }, delayMs);
  }

  function beginMain(theme, immediate) {
    state.mainStarted = true;
    state.clockPos = typeof INITIAL_PASS_OFFSET === 'number' ? INITIAL_PASS_OFFSET : 0;
    state.clockStart = nowMs();
    state.theme = null;
    switchTheme(theme || 'chess', immediate);
  }

  // --- Одношоты ---
  // Короткие звуки переигрываются из маленького пула <audio>: создавать новый
  // элемент на каждый прыжок/сердечко/букву дорого (декодер, слот медиаграфа)
  const SFX_POOL_SIZE = 2;
  const TYPING_POOL_SIZE = 3;

  function playSfx(file, volume, poolLimit) {
    const size = poolLimit || SFX_POOL_SIZE;
    const pool = state.sfxPools[file] || (state.sfxPools[file] = []);
    let slot = pool.find((entry) => !entry.busy);
    if (!slot) {
      if (pool.length < size) {
        slot = { el: makeAudio(file), busy: false };
        pool.push(slot);
      } else {
        // Все слоты заняты — перезапускаем по кругу самый старый
        const idx = (state.sfxIndex[file] || 0) % pool.length;
        state.sfxIndex[file] = idx + 1;
        slot = pool[idx];
      }
    }
    const el = slot.el;
    slot.busy = true;
    el.loop = false;
    el.volume = volume != null ? clamp01(volume) : 1;
    const release = () => { slot.busy = false; };
    el.onended = release;
    el.onerror = release;
    try { el.currentTime = 0; } catch (e) { /* ещё нет метаданных */ }
    const p = el.play();
    if (p && p.catch) p.catch(release);
    return el;
  }

  function playTyping() {
    playSfx(SFX.typing, 1, TYPING_POOL_SIZE);
  }

  // --- Публичный API (перекрывает функции из music.js) ---

  window.startMusic = function () {
    if (state.started || state.stopped) return;
    state.started = true;
    ensureContainer();
    state.master = { start: nowMs(), from: 0, to: 1, dur: FADE_MASTER };
    Object.keys(SFX).forEach((key) => warmFile(SFX[key]));
    if (state.mainRequested) {
      // Игра/дебаг запросили тему до жеста — сразу основная, без меню
      warmFile(loopFileFor(state.pendingMain));
      beginMain(state.pendingMain, true);
    } else {
      warmFile(loopFileFor('menu'));
      warmFile(loopFileFor('chess'));
      startVoice(loopFileFor('menu'), 0, FADE_MENU_IN, false);
    }
  };

  // Возврат из фона/с разблокировки: подтягиваем позицию основной музыки к
  // общему часовому поясу цикла (браузер мог поставить <audio> на паузу)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !state.started || state.stopped) return;
    const loopLen = typeof LOOP_LEN === 'number' ? LOOP_LEN : 32;
    const phase = loopPhase(nowMs());
    state.voices.forEach((v) => {
      if (!v.isMain || !v.fade || v.fade.to === 0) return;
      if (v.el.paused) {
        try { v.el.currentTime = phase; } catch (e) { /* нет метаданных */ }
        const p = v.el.play();
        if (p && p.catch) p.catch(() => {});
        return;
      }
      const cur = ((v.el.currentTime % loopLen) + loopLen) % loopLen;
      let diff = Math.abs(cur - phase);
      diff = Math.min(diff, loopLen - diff);
      if (diff > 0.75) {
        try { v.el.currentTime = phase; } catch (e) { /* ещё не готов */ }
      }
    });
  });

  window.startMainTheme = function (theme) {
    state.pendingMain = theme || 'chess';
    state.mainRequested = true;
    if (!state.started || state.stopped) return;
    if (!state.mainStarted) {
      // Уходим из меню: голос меню погасится внутри switchTheme
      beginMain(state.pendingMain, true);
    } else {
      switchTheme(state.pendingMain, true);
    }
  };

  window.setTheme = function (name, immediate) {
    state.pendingMain = name || state.pendingMain;
    if (!state.started || !state.mainStarted || state.stopped) return;
    switchTheme(name, !!immediate);
  };

  window.duckMusic = function (seconds) {
    state.theme = null;
    if (!state.started || state.stopped) return;
    if (state.pendingSwitch) {
      clearTimeout(state.pendingSwitch);
      state.pendingSwitch = null;
    }
    state.switchToken++;
    const fade = seconds != null ? seconds : 1;
    state.voices.forEach((v) => fadeVoice(v, 0, fade));
  };

  window.duckFor = function (seconds, depth) {
    if (!state.started || state.stopped) return;
    const now = nowMs();
    const current = duckLevel(now);
    state.duck = {
      start: now,
      from: state.duck ? current : 1,
      depth: depth || 0,
      seconds: seconds != null ? seconds : 1,
    };
    if (!state.voices.length) {
      state.duck = null;
      return;
    }
    touchTicker();
  };

  window.stopMusic = function (seconds) {
    if (!state.started || state.stopped) return;
    state.stopped = true;
    state.theme = null;
    if (state.pendingSwitch) {
      clearTimeout(state.pendingSwitch);
      state.pendingSwitch = null;
    }
    state.switchToken++;
    const fade = seconds != null ? seconds : 1;
    state.voices.forEach((v) => fadeVoice(v, 0, fade));
    touchTicker();
  };

  window.playChessSound = function (kind) {
    const map = { select: SFX.chessSelect, move: SFX.chessMove, capture: SFX.chessCapture, error: SFX.chessError };
    if (map[kind]) playSfx(map[kind]);
  };

  window.playCheckmateChime = function () { playSfx(SFX.checkmate); };
  window.playGreetingChime = function () { playSfx(SFX.greeting); };
  window.playFinishFanfare = function () { playSfx(SFX.finishFanfare); };
  window.playFinishChord = function () { playSfx(SFX.finishChord); };

  window.playLetterTransition = function () {
    if (nowSec() < state.longTransitionUntil) return;
    state.longTransitionUntil = nowSec() + 8.3;
    playSfx(SFX.letterTransition);
  };

  window.playCatsTransitionSound = function () {
    if (nowSec() < state.longTransitionUntil) return;
    state.longTransitionUntil = nowSec() + 6.5;
    playSfx(SFX.catsTransition);
    window.duckFor(6.5, 0.35);
  };

  window.playSupernovaSound = function () {
    playSfx(SFX.supernova);
    window.duckFor(2.6, 0.4);
  };

  window.playCatMeowSound = function (pitchBase) {
    const map = { 300: SFX.meow300, 350: SFX.meow350, 415: SFX.meow415 };
    playSfx(map[pitchBase] || SFX.meow350);
  };

  window.playCatJumpSound = function () { playSfx(SFX.catJump); };
  window.playCatDuckSound = function () { playSfx(SFX.catDuck); };
  window.playCatFailSound = function () { playSfx(SFX.catFail); };
  window.playHeartSound = function () { playSfx(SFX.heart); };
  window.playCatLandSound = function () { playSfx(SFX.catLand); };
  window.playTypingSound = function () { playTyping(); };
  window.playEnvelopeSound = function () { playSfx(SFX.envelope); };

  // Прогреваем первые файлы ещё до первого касания, чтобы музыка стартовала
  // без задержки на загрузку (fetch без play() не требует жеста пользователя)
  warmFile(loopFileFor('menu'));
  warmFile(loopFileFor('chess'));
  Object.keys(SFX).forEach((key) => warmFile(SFX[key]));
})();
