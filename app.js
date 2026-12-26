'use strict';

// Pure helper utilities (exported cleanly for Node tests without DOM)
function parseWordList(raw) {
  if (typeof raw !== 'string') return [];
  const items = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.split(/[｜|\t]/);
    const word = (match[0] || '').trim().slice(0, 80);
    if (!word) continue;
    const clue = match.slice(1).join('｜').trim().slice(0, 180);
    items.push({ word, clue });
    if (items.length >= 120) break;
  }
  return items;
}

function formatWordList(items) {
  return items.map(item => (item.clue ? `${item.word}｜${item.clue}` : item.word)).join('\n');
}

function detectItemLang(text) {
  if (/[\u3400-\u9fff\uf900-\ufaff\u3105-\u312f]/.test(text)) return 'zh';
  return 'en';
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskClue(word, clue) {
  if (!clue) return '';
  if (!word) return clue;
  const blank = detectItemLang(word) === 'zh' ? '＿'.repeat(Math.min(Math.max(word.length, 2), 6)) : '______';
  try {
    const escaped = escapeRegExp(word);
    const prefix = /^[A-Za-z0-9]/.test(word) ? '\\b' : '';
    const suffix = /[A-Za-z0-9]$/.test(word) ? '\\b' : '';
    const re = new RegExp(`${prefix}${escaped}${suffix}`, 'gi');
    return clue.replace(re, blank);
  } catch {
    return clue;
  }
}

function encodeShareHash(items, prefs = {}) {
  const payload = {
    v: 1,
    s: Math.min(45, Math.max(3, Number(prefs.intervalSec) || 10)),
    r: Math.min(3, Math.max(1, Number(prefs.repeats) || 2)),
    o: prefs.shuffle ? 1 : 0,
    t: items.slice(0, 120).map(item => (item.clue ? [item.word, item.clue] : [item.word]))
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decodeShareHash(encoded) {
  if (typeof encoded !== 'string' || !encoded.trim() || encoded.length > 16000) return null;
  const raw = encoded.trim();
  // Try Base64URL JSON first
  try {
    const padded = raw.replaceAll('-', '+').replaceAll('_', '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const bin = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const data = JSON.parse(json);
    if (data && Array.isArray(data.t)) {
      const items = data.t
        .slice(0, 120)
        .map(row => {
          if (typeof row === 'string') return { word: row.trim().slice(0, 80), clue: '' };
          if (Array.isArray(row)) {
            return {
              word: String(row[0] ?? '').trim().slice(0, 80),
              clue: String(row[1] ?? '').trim().slice(0, 180)
            };
          }
          return null;
        })
        .filter(item => item && item.word);
      if (items.length > 0) {
        return {
          items,
          intervalSec: Math.min(45, Math.max(3, Number(data.s) || 10)),
          repeats: Math.min(3, Math.max(1, Number(data.r) || 2)),
          shuffle: Boolean(data.o)
        };
      }
    }
  } catch { /* Fall through to plain-text fallback */ }

  // Plain URL-encoded line list fallback
  try {
    const decoded = decodeURIComponent(raw);
    const items = parseWordList(decoded);
    if (items.length > 0) {
      return { items, intervalSec: 10, repeats: 2, shuffle: false };
    }
  } catch { /* Invalid hash ignored safely */ }
  return null;
}

if (typeof module !== 'undefined' && typeof window === 'undefined') {
  module.exports = { parseWordList, formatWordList, detectItemLang, maskClue, encodeShareHash, decodeShareHash };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  (() => {
    const STORAGE_KEY = 'dictation-box.data';
    const LANG_KEY = 'dictation-box.language';
    const SCHEMA_VERSION = 1;
    const CIRCUMFERENCE = 2 * Math.PI * 88; // 552.92

    const SAMPLES = {
      zh: [
        '銀行｜爸爸今天去銀行領錢',
        '長短｜這兩條繩子的長短不同',
        '音樂｜我們喜歡上音樂課',
        '重新｜不小心寫錯可以重新再寫',
        '發芽｜春天的種子開始發芽',
        '勇敢｜小兔子勇敢地跳過小溪'
      ].join('\n'),
      en: [
        'apple｜蘋果',
        'pencil｜鉛筆',
        'morning｜早安／早晨',
        'library｜圖書館',
        'rabbit｜兔子',
        'window｜窗戶'
      ].join('\n'),
      mix: [
        '銀行｜爸爸今天去銀行領錢',
        '重新｜寫錯了可以重新再試',
        'apple｜蘋果',
        '早晨｜清晨的陽光很舒服',
        'library｜圖書館',
        '勇敢｜面對困難要勇敢'
      ].join('\n')
    };

    function t(key, vars) {
      const code = document.documentElement.lang;
      const dict = messages[code] || messages.en;
      let str = dict[key] ?? messages.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replaceAll(`{${k}}`, String(v));
        }
      }
      return str;
    }

    const defaultPrefs = () => ({
      intervalSec: 10,
      repeats: 2,
      shuffle: false,
      rateZh: 0.75,
      rateEn: 0.8,
      soundOn: true,
      beatOnly: false,
      voiceZh: '',
      voiceEn: ''
    });

    function readStorage() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        const p = parsed.prefs && typeof parsed.prefs === 'object' ? parsed.prefs : {};
        const mistakes = Array.isArray(parsed.mistakes)
          ? parsed.mistakes
              .filter(m => m && typeof m.word === 'string' && m.word.trim())
              .slice(0, 200)
              .map(m => ({
                word: m.word.trim().slice(0, 80),
                clue: typeof m.clue === 'string' ? m.clue.trim().slice(0, 180) : '',
                count: Number.isInteger(m.count) && m.count > 0 ? m.count : 1
              }))
          : [];
        return {
          schemaVersion: SCHEMA_VERSION,
          rawText: typeof parsed.rawText === 'string' ? parsed.rawText : SAMPLES.mix,
          prefs: {
            intervalSec: Math.min(45, Math.max(3, Number(p.intervalSec) || 10)),
            repeats: Math.min(3, Math.max(1, Number(p.repeats) || 2)),
            shuffle: Boolean(p.shuffle),
            rateZh: [0.65, 0.75, 0.85, 1].includes(Number(p.rateZh)) ? Number(p.rateZh) : 0.75,
            rateEn: [0.7, 0.8, 0.9, 1].includes(Number(p.rateEn)) ? Number(p.rateEn) : 0.8,
            soundOn: p.soundOn !== false,
            beatOnly: Boolean(p.beatOnly),
            voiceZh: typeof p.voiceZh === 'string' ? p.voiceZh : '',
            voiceEn: typeof p.voiceEn === 'string' ? p.voiceEn : ''
          },
          mistakes
        };
      } catch {
        return null;
      }
    }

    function writeStorage() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          schemaVersion: SCHEMA_VERSION,
          rawText: state.ownRawText,
          prefs: state.sharedActive && state.ownPrefs ? state.ownPrefs : state.prefs,
          mistakes: state.mistakes
        }));
      } catch { /* Private mode or quota full: keep working in memory */ }
    }

    const saved = readStorage();
    const state = {
      ownRawText: saved ? saved.rawText : SAMPLES.mix,
      activeRawText: saved ? saved.rawText : SAMPLES.mix,
      prefs: saved ? saved.prefs : defaultPrefs(),
      ownPrefs: null,
      mistakes: saved ? saved.mistakes : [],
      undoMistakes: null,
      sharedActive: false,
      presetsExpanded: false,
      view: 'setup', // 'setup' | 'exam' | 'review'
      examItems: [],
      examIndex: 0,
      wrongSet: new Set(),
      preExistingMistakeCounts: new Map(),
      paused: false,
      pausedDuringSpeech: false,
      runToken: 0,
      countdownTimer: null,
      countdownRemaining: 0,
      countdownEndAt: 0,
      countdownTotal: 0,
      voices: [],
      audioCtx: null,
      wakeLock: null,
      toastTimer: null,
      toastUndoAction: null,
      activeDialogOpen: false
    };

    // Expose read-only guard for site.js manual update safety check
    window.__dictationExamActive = () => state.view === 'exam' && !state.paused;

    const el = id => document.getElementById(id);

    // Error escape hatch
    function showCrashBanner() {
      const banner = el('crashBanner');
      if (banner) banner.hidden = false;
    }
    window.addEventListener('error', showCrashBanner);
    window.addEventListener('unhandledrejection', event => {
      if (event?.reason && String(event.reason).includes('AbortError')) return;
      showCrashBanner();
    });

    // WebAudio chime helper (short transient cues only — zero silent keep-alive audio)
    function ensureAudio() {
      if (!state.prefs.soundOn) return null;
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      try {
        if (!state.audioCtx) state.audioCtx = new Ctx();
        if (state.audioCtx.state === 'suspended') {
          state.audioCtx.resume().catch(() => {});
        }
        return state.audioCtx;
      } catch {
        return null;
      }
    }

    function suspendAudio() {
      if (!state.audioCtx) return;
      try {
        if (state.audioCtx.state === 'running') {
          state.audioCtx.suspend().catch(() => {});
        }
      } catch { /* ignore */ }
    }

    function playTone(freq, duration = 0.09, gainPeak = 0.14, type = 'triangle') {
      const ctx = ensureAudio();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch { /* ignore audio errors */ }
    }

    const chime = {
      read: () => playTone(660, 0.11, 0.13, 'sine'),
      write: () => {
        playTone(523.25, 0.09, 0.11, 'triangle');
        setTimeout(() => playTone(783.99, 0.12, 0.12, 'triangle'), 90);
      },
      tick: () => playTone(440, 0.045, 0.07, 'sine'),
      mark: () => playTone(330, 0.09, 0.12, 'triangle'),
      unmark: () => playTone(587.33, 0.07, 0.09, 'sine'),
      done: () => {
        playTone(523.25, 0.12, 0.12, 'sine');
        setTimeout(() => playTone(659.25, 0.12, 0.12, 'sine'), 110);
        setTimeout(() => playTone(783.99, 0.2, 0.14, 'sine'), 220);
      }
    };

    // WakeLock (screen only, never silent audio)
    async function requestWakeLock() {
      try {
        if ('wakeLock' in navigator && !state.wakeLock && document.visibilityState === 'visible') {
          state.wakeLock = await navigator.wakeLock.request('screen');
          state.wakeLock.addEventListener('release', () => { state.wakeLock = null; });
        }
      } catch { /* unsupported or rejected safely */ }
    }
    function releaseWakeLock() {
      if (!state.wakeLock) return;
      try { state.wakeLock.release().catch(() => {}); } catch { /* ignore */ }
      state.wakeLock = null;
    }

    // Toast (Top Layer popover, supports optional Undo button, never shifts layout)
    function hideToast() {
      const node = el('toast');
      if (!node) return;
      clearTimeout(state.toastTimer);
      state.toastUndoAction = null;
      try {
        if (typeof node.hidePopover === 'function' && node.matches(':popover-open')) {
          node.hidePopover();
        }
      } catch { /* ignore */ }
      node.hidden = true;
    }

    function showToast(msg, options = {}) {
      const node = el('toast');
      const msgNode = el('toastMessage');
      const undoBtn = el('toastUndo');
      if (!node || !msgNode || !msg) return;
      msgNode.textContent = msg;
      state.toastUndoAction = typeof options.onUndo === 'function' ? options.onUndo : null;
      if (undoBtn) {
        undoBtn.hidden = !state.toastUndoAction;
        undoBtn.textContent = t('undo');
      }
      node.hidden = false;
      try {
        if (typeof node.showPopover === 'function' && !node.matches(':popover-open')) {
          node.showPopover();
        }
      } catch { /* fallback to fixed overlay */ }
      clearTimeout(state.toastTimer);
      const duration = state.toastUndoAction ? 5000 : 2000;
      state.toastTimer = setTimeout(hideToast, duration);
    }

    el('toastUndo').onclick = () => {
      const fn = state.toastUndoAction;
      hideToast();
      if (typeof fn === 'function') {
        fn();
        showToast(t('restored'));
      }
    };

    // Speech Synthesis detection & helpers
    const hasTts = () => typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';

    function loadVoices() {
      if (!hasTts()) { state.voices = []; return; }
      try {
        state.voices = window.speechSynthesis.getVoices() || [];
      } catch {
        state.voices = [];
      }
      populateVoiceSelects();
      updateEngineStatus();
    }

    function pickVoice(langType) {
      const prefName = langType === 'zh' ? state.prefs.voiceZh : state.prefs.voiceEn;
      if (prefName) {
        const hit = state.voices.find(v => v.name === prefName);
        if (hit) return hit;
      }
      if (langType === 'zh') {
        return state.voices.find(v => /^zh[-_]tw/i.test(v.lang))
          || state.voices.find(v => /^zh[-_]hant/i.test(v.lang))
          || state.voices.find(v => /^zh[-_]hk/i.test(v.lang))
          || state.voices.find(v => /^zh/i.test(v.lang))
          || null;
      }
      return state.voices.find(v => /^en[-_]us/i.test(v.lang))
        || state.voices.find(v => /^en[-_]gb/i.test(v.lang))
        || state.voices.find(v => /^en/i.test(v.lang))
        || null;
    }

    function isSilentBeatMode() {
      if (state.prefs.beatOnly) return true;
      if (!hasTts()) return true;
      // Only force silent beat if voices loaded and none exist at all
      return state.voices.length === 0;
    }

    function populateVoiceSelects() {
      const fill = (selectEl, filterRe, current) => {
        if (!selectEl) return;
        selectEl.replaceChildren();
        selectEl.add(new Option(t('voiceAuto'), ''));
        const list = state.voices.filter(v => filterRe.test(v.lang));
        for (const v of list) {
          selectEl.add(new Option(`${v.name} (${v.lang})`, v.name));
        }
        selectEl.value = list.some(v => v.name === current) ? current : '';
      };
      fill(el('prefVoiceZh'), /^zh/i, state.prefs.voiceZh);
      fill(el('prefVoiceEn'), /^en/i, state.prefs.voiceEn);
    }

    function updateEngineStatus() {
      const node = el('engineStatus');
      if (!node) return;
      if (state.prefs.beatOnly) {
        node.textContent = t('engineManualBeat');
        node.classList.add('is-fallback');
        node.hidden = false;
        return;
      }
      if (!hasTts() || state.voices.length === 0) {
        node.textContent = t('engineFallback');
        node.classList.add('is-fallback');
        node.hidden = false;
        return;
      }
      node.textContent = '';
      node.classList.remove('is-fallback');
      node.hidden = true;
    }

    function cancelSpeech() {
      if (!hasTts()) return;
      try { window.speechSynthesis.cancel(); } catch { /* ignore */ }
    }

    function speakText(text, langType, rateScale = 1) {
      return new Promise(resolve => {
        if (!hasTts() || state.prefs.beatOnly || !text) {
          setTimeout(resolve, 650);
          return;
        }
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          clearTimeout(guard);
          resolve();
        };
        const guard = setTimeout(done, Math.max(5500, text.length * 750));
        try {
          const utt = new window.SpeechSynthesisUtterance(text);
          const voice = pickVoice(langType);
          if (voice) {
            utt.voice = voice;
            utt.lang = voice.lang;
          } else {
            utt.lang = langType === 'zh' ? 'zh-TW' : 'en-US';
          }
          const baseRate = langType === 'zh' ? state.prefs.rateZh : state.prefs.rateEn;
          utt.rate = Math.max(0.5, Math.min(1.2, baseRate * rateScale));
          utt.onend = done;
          utt.onerror = done;
          window.speechSynthesis.speak(utt);
        } catch {
          done();
        }
      });
    }

    // Language wiring
    const language = el('language');
    let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
    try { choice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}
    language.add(new Option('', 'auto'));
    for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

    function translate() {
      const code = choice || detectLanguage(navigator.languages, navigator.language);
      const t = messages[code];
      document.documentElement.lang = code;
      document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
      document.title = t.appTitle;
      language.options[0].textContent = t.auto;
      language.value = choice || 'auto';
      for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
      for (const node of document.querySelectorAll('[data-text]')) {
        const key = node.dataset.text;
        if (t[key]) node.textContent = t[key];
      }
      const fb = el('feedback');
      if (fb) {
        const ver = typeof RELEASE === 'string' ? RELEASE : 'v001';
        const params = new URLSearchParams({ app: 'dictation-box', v: ver, lang: code });
        fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
      }
      populateVoiceSelects();
      refreshDynamicLabels();
    }

    function syncPresetVisibility() {
      const hasContent = el('wordInput').value.trim().length > 0;
      const expanded = !hasContent || state.presetsExpanded;
      el('presetGroup').hidden = !expanded;
      el('presetToggle').hidden = !hasContent;
      el('presetToggle').setAttribute('aria-expanded', String(expanded));
      el('clearList').disabled = !hasContent;
    }

    function refreshDynamicLabels() {
      const dict = messages[document.documentElement.lang] || messages.en;
      const items = parseWordList(el('wordInput').value);
      el('wordCountBadge').textContent = t('itemsCount', { n: items.length });
      el('intervalValue').textContent = `${state.prefs.intervalSec}s`;
      el('orderToggle').setAttribute('aria-pressed', String(state.prefs.shuffle));
      el('orderText').textContent = state.prefs.shuffle ? dict.orderShuffle : dict.orderSeq;
      el('mistakeBtnLabel').textContent = t('mistakeCount', { n: state.mistakes.length });
      el('reviewMistakes').disabled = state.mistakes.length === 0;
      el('sharedLabel').textContent = t('sharedLoaded', { n: parseWordList(state.activeRawText).length });
      syncPresetVisibility();
      updateEngineStatus();
      if (state.view === 'exam') {
        el('examModeBadge').textContent = isSilentBeatMode() ? t('modeBeat') : t('modeSpeech');
        el('pauseText').textContent = state.paused ? dict.resume : dict.pause;
      }
      if (state.view === 'review') renderReview();
    }

    language.onchange = () => {
      choice = matchLanguage(language.value);
      try {
        if (choice) localStorage.setItem(LANG_KEY, choice);
        else localStorage.removeItem(LANG_KEY);
      } catch {}
      if (location.protocol !== 'file:') {
        const url = new URL(location.href);
        url.searchParams.delete('lang');
        history.replaceState(null, '', url);
      }
      translate();
    };
    window.addEventListener('languagechange', () => { if (!choice) translate(); });

    // Version display (RELEASE stays 'v001', Beta badge lives cleanly beside it)
    if (typeof RELEASE === 'string') {
      el('version').textContent = RELEASE;
      const activeVer = el('activeVersion');
      if (activeVer) activeVer.textContent = `${RELEASE} · Beta`;
    }

    // View switching
    function setView(name) {
      state.view = name;
      el('viewSetup').hidden = name !== 'setup';
      el('viewExam').hidden = name !== 'exam';
      el('viewReview').hidden = name !== 'review';
      if (name !== 'exam') {
        stopExamEngine();
        releaseWakeLock();
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    function stopExamEngine() {
      state.runToken++;
      clearInterval(state.countdownTimer);
      state.countdownTimer = null;
      cancelSpeech();
      el('beatRing').classList.remove('is-speaking', 'is-beat');
    }

    function triggerBeatPulse() {
      const ring = el('beatRing');
      ring.classList.remove('is-beat');
      // Force reflow so pulse restarts cleanly
      void ring.offsetWidth;
      ring.classList.add('is-beat');
    }

    function sleepAbortable(ms, token) {
      return new Promise(resolve => {
        const end = Date.now() + ms;
        const step = () => {
          if (token !== state.runToken) return resolve(false);
          if (state.paused) {
            setTimeout(step, 120);
            return;
          }
          const left = end - Date.now();
          if (left <= 0) return resolve(true);
          setTimeout(step, Math.min(120, left));
        };
        step();
      });
    }

    function updateDial(ratio) {
      const clamped = Math.max(0, Math.min(1, ratio));
      el('dialProgress').style.strokeDashoffset = String(CIRCUMFERENCE * (1 - clamped));
    }

    function setPauseIcon(paused) {
      const icon = el('pauseIcon');
      if (!icon) return;
      icon.replaceChildren();
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', paused ? 'M7 5v14l11-7z' : 'M8 6h3v12H8zM13 6h3v12h-3z');
      icon.appendChild(path);
    }

    async function runCurrentWord() {
      stopExamEngine();
      const token = state.runToken;
      state.paused = false;
      state.pausedDuringSpeech = false;
      const dict = messages[document.documentElement.lang] || messages.en;
      el('pauseText').textContent = dict.pause;
      setPauseIcon(false);

      const item = state.examItems[state.examIndex];
      if (!item) {
        finishExam();
        return;
      }

      const total = state.examItems.length;
      el('examProgress').textContent = `${state.examIndex + 1} / ${total}`;
      el('progressBar').style.width = `${((state.examIndex + 1) / total) * 100}%`;
      el('examModeBadge').textContent = isSilentBeatMode() ? t('modeBeat') : t('modeSpeech');
      el('prevWord').disabled = state.examIndex === 0;

      // Masked clue (never spoils the target word!)
      if (item.clue) {
        el('examClueCard').hidden = false;
        el('examClueText').textContent = maskClue(item.word, item.clue);
      } else {
        el('examClueCard').hidden = true;
        el('examClueText').textContent = '';
      }

      const langType = detectItemLang(item.word);
      const repeats = state.prefs.repeats;
      const beatOnly = isSilentBeatMode();

      el('beatRing').classList.add('is-speaking');
      updateDial(1);

      for (let r = 1; r <= repeats; r++) {
        if (token !== state.runToken) return;
        el('examPhase').textContent = t('phaseRead', { k: r, total: repeats });
        el('examTimer').textContent = `${r}`;
        el('examSubnote').textContent = beatOnly ? t('subBeat') : t('subSpeech');
        chime.read();
        triggerBeatPulse();

        if (beatOnly) {
          if (!(await sleepAbortable(1300, token))) return;
        } else {
          const scale = r === 1 ? 1 : 0.92;
          await speakText(item.word, langType, scale);
          if (token !== state.runToken) return;
        }

        // Read context clue after the first pass to clarify homophones/polyphones
        if (r === 1 && item.clue) {
          if (!(await sleepAbortable(420, token))) return;
          el('examPhase').textContent = t('phaseClue');
          triggerBeatPulse();
          if (beatOnly) {
            if (!(await sleepAbortable(1300, token))) return;
          } else {
            const clueLang = detectItemLang(item.clue);
            await speakText(item.clue, clueLang, 0.95);
            if (token !== state.runToken) return;
          }
        }

        if (r < repeats) {
          if (!(await sleepAbortable(700, token))) return;
        }
      }

      if (token !== state.runToken) return;
      el('beatRing').classList.remove('is-speaking');
      chime.write();
      startCountdown(state.prefs.intervalSec, token);
    }

    function startCountdown(seconds, token) {
      state.countdownTotal = Math.max(1, seconds);
      state.countdownRemaining = seconds;
      state.countdownEndAt = Date.now() + seconds * 1000;
      el('examPhase').textContent = t('phaseWrite');
      el('examSubnote').textContent = t('subWrite');
      let lastWhole = Math.ceil(seconds);
      el('examTimer').textContent = String(lastWhole).padStart(2, '0');
      updateDial(1);

      clearInterval(state.countdownTimer);
      state.countdownTimer = setInterval(() => {
        if (token !== state.runToken) {
          clearInterval(state.countdownTimer);
          return;
        }
        if (state.paused) return;
        const leftMs = Math.max(0, state.countdownEndAt - Date.now());
        state.countdownRemaining = leftMs / 1000;
        const whole = Math.ceil(state.countdownRemaining);
        if (whole !== lastWhole) {
          lastWhole = whole;
          if (whole > 0 && whole <= 3) chime.tick();
        }
        el('examTimer').textContent = String(whole).padStart(2, '0');
        updateDial(leftMs / (state.countdownTotal * 1000));
        if (leftMs <= 0) {
          clearInterval(state.countdownTimer);
          state.countdownTimer = null;
          if (state.examIndex < state.examItems.length - 1) {
            state.examIndex++;
            runCurrentWord();
          } else {
            finishExam();
          }
        }
      }, 100);
    }

    function mistakeKey(item) {
      return `${item.word}\u0000${item.clue || ''}`;
    }

    function startExam(itemsInput) {
      const rawItems = itemsInput || parseWordList(el('wordInput').value);
      if (rawItems.length === 0) {
        showToast(t('emptyWarn'));
        el('wordInput').focus();
        return;
      }
      const list = rawItems.map(x => ({ word: x.word, clue: x.clue || '' }));
      if (state.prefs.shuffle && list.length > 1) {
        for (let i = list.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [list[i], list[j]] = [list[j], list[i]];
        }
      }
      ensureAudio();
      state.examItems = list;
      state.examIndex = 0;
      state.wrongSet = new Set();
      state.preExistingMistakeCounts = new Map();
      for (const m of state.mistakes) {
        state.preExistingMistakeCounts.set(mistakeKey(m), m.count);
      }
      state.paused = false;
      state.pausedDuringSpeech = false;
      setView('exam');
      requestWakeLock();
      runCurrentWord();
    }

    function finishExam() {
      stopExamEngine();
      releaseWakeLock();
      chime.done();
      setView('review');
      renderReview();
    }

    function syncMistakeRecord(item, isWrong) {
      const key = mistakeKey(item);
      const idx = state.mistakes.findIndex(m => mistakeKey(m) === key);
      const preCount = state.preExistingMistakeCounts.get(key);
      if (isWrong) {
        if (idx === -1) state.mistakes.push({ word: item.word, clue: item.clue || '', count: (preCount || 0) + 1 });
        else state.mistakes[idx].count = (preCount || state.mistakes[idx].count) + 1;
      } else if (idx !== -1) {
        if (preCount !== undefined) {
          state.mistakes[idx].count = preCount;
        } else {
          state.mistakes.splice(idx, 1);
        }
      }
      writeStorage();
    }

    function renderWordDisplay(word) {
      const frag = document.createDocumentFragment();
      if (detectItemLang(word) === 'zh') {
        const row = document.createElement('div');
        row.className = 'tianzige-row';
        for (const ch of Array.from(word)) {
          if (/\s/.test(ch)) continue;
          const cell = document.createElement('span');
          cell.className = 'tianzi-cell';
          cell.textContent = ch;
          row.appendChild(cell);
        }
        frag.appendChild(row);
      } else {
        const line = document.createElement('span');
        line.className = 'en-ruled';
        line.dir = 'ltr';
        line.textContent = word;
        frag.appendChild(line);
      }
      return frag;
    }

    function getGraduableMistakes() {
      const savedKeys = new Set(state.mistakes.map(mistakeKey));
      const seen = new Set();
      const result = [];
      state.examItems.forEach((item, index) => {
        const key = mistakeKey(item);
        if (!state.wrongSet.has(index) && savedKeys.has(key) && !seen.has(key)) {
          seen.add(key);
          result.push(key);
        }
      });
      return result;
    }

    function renderReview() {
      const total = state.examItems.length;
      const wrongCount = state.wrongSet.size;
      const rightCount = Math.max(0, total - wrongCount);
      const rate = total > 0 ? Math.round((rightCount / total) * 100) : 0;

      el('scoreTotal').textContent = String(total);
      el('scoreRight').textContent = String(rightCount);
      el('scoreWrong').textContent = String(wrongCount);
      el('scoreRate').textContent = `${rate}%`;
      el('allRightBanner').hidden = !(total > 0 && wrongCount === 0);

      const graduable = getGraduableMistakes();
      const gradBanner = el('graduateBanner');
      if (graduable.length > 0) {
        gradBanner.hidden = false;
        el('graduateLabel').textContent = t('graduateNotice', { n: graduable.length });
      } else {
        gradBanner.hidden = true;
      }

      const retryBtn = el('retryMistakes');
      if (wrongCount > 0) {
        retryBtn.hidden = false;
        retryBtn.className = 'btn-primary btn-vermilion';
        el('retryMistakesLabel').textContent = t('retrySessionMistakes', { n: wrongCount });
      } else if (state.mistakes.length > 0) {
        retryBtn.hidden = false;
        retryBtn.className = 'btn-secondary btn-mistake';
        el('retryMistakesLabel').textContent = t('practiceSavedMistakes', { n: state.mistakes.length });
      } else {
        retryBtn.hidden = true;
      }

      const grid = el('answerGrid');
      grid.replaceChildren();

      state.examItems.forEach((item, index) => {
        const isWrong = state.wrongSet.has(index);
        const card = document.createElement('article');
        card.className = 'answer-card' + (isWrong ? ' is-wrong' : '');
        card.setAttribute('role', 'listitem');

        const top = document.createElement('div');
        top.className = 'answer-card-top';

        const num = document.createElement('span');
        num.className = 'card-index';
        num.dir = 'ltr';
        num.textContent = String(index + 1).padStart(2, '0');

        const tools = document.createElement('div');
        tools.className = 'card-tools';

        const speakBtn = document.createElement('button');
        speakBtn.type = 'button';
        speakBtn.className = 'card-speak';
        speakBtn.setAttribute('aria-label', t('speakAria', { w: item.word }));
        const spkSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        spkSvg.setAttribute('viewBox', '0 0 24 24');
        spkSvg.setAttribute('class', 'icon');
        spkSvg.setAttribute('aria-hidden', 'true');
        const spkPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        spkPath.setAttribute('d', 'M11 5L6 9H3v6h3l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12');
        spkSvg.appendChild(spkPath);
        speakBtn.appendChild(spkSvg);
        speakBtn.onclick = e => {
          e.stopPropagation();
          cancelSpeech();
          speakText(item.word, detectItemLang(item.word), 0.92);
        };

        const markBtn = document.createElement('button');
        markBtn.type = 'button';
        markBtn.className = 'mark-btn';
        markBtn.setAttribute('aria-pressed', String(isWrong));
        markBtn.textContent = isWrong ? t('markedWrong') : t('markWrong');

        const toggleWrong = () => {
          const next = !state.wrongSet.has(index);
          if (next) {
            state.wrongSet.add(index);
            chime.mark();
          } else {
            state.wrongSet.delete(index);
            chime.unmark();
          }
          syncMistakeRecord(item, next);
          renderReview();
          el('mistakeBtnLabel').textContent = t('mistakeCount', { n: state.mistakes.length });
          el('reviewMistakes').disabled = state.mistakes.length === 0;
        };

        markBtn.onclick = e => {
          e.stopPropagation();
          toggleWrong();
        };

        tools.append(speakBtn, markBtn);
        top.append(num, tools);

        const mainBtn = document.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'card-main-btn';
        mainBtn.setAttribute('aria-pressed', String(isWrong));
        mainBtn.appendChild(renderWordDisplay(item.word));
        if (item.clue) {
          const hint = document.createElement('p');
          hint.className = 'card-hint';
          hint.textContent = item.clue;
          mainBtn.appendChild(hint);
        }
        mainBtn.onclick = toggleWrong;

        card.append(top, mainBtn);
        grid.appendChild(card);
      });
    }

    // Share URL builder
    async function shareCurrentList(itemsInput) {
      const items = itemsInput || parseWordList(el('wordInput').value);
      if (items.length === 0) {
        showToast(t('emptyWarn'));
        return;
      }
      const hash = encodeShareHash(items, state.prefs);
      const base = location.protocol === 'file:'
        ? 'https://peterkuo.github.io/dictation-box/'
        : `${location.origin}${location.pathname}`;
      const shareUrl = `${base}#q=${hash}`;
      const title = (messages[document.documentElement.lang] || messages.en).appTitle;

      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, url: shareUrl });
          showToast(t('sharedDone'));
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(shareUrl);
          el('fallbackCopyBox').hidden = true;
          showToast(t('copied'));
          return;
        }
      } catch { /* Fall through to manual copy input */ }

      const box = el('fallbackCopyBox');
      const input = el('fallbackCopyInput');
      if (box && input) {
        box.hidden = false;
        input.value = shareUrl;
        input.focus();
        input.select();
      }
      showToast(t('copyFailed'));
    }

    // Undoable list replacement / clearing (R099)
    function applyListChange(nextText, { clearShared = false, toastKey = 'listReplacedUndo' } = {}) {
      const prevActive = el('wordInput').value;
      const prevOwn = state.ownRawText;
      const prevShared = state.sharedActive;
      const prevOwnPrefs = state.ownPrefs ? { ...state.ownPrefs } : null;
      const prevPrefs = { ...state.prefs };
      const hadContent = prevActive.trim().length > 0 && prevActive !== nextText;

      if (clearShared && state.sharedActive) {
        state.sharedActive = false;
        el('sharedBanner').hidden = true;
        if (state.ownPrefs) {
          state.prefs = { ...state.ownPrefs };
          state.ownPrefs = null;
          syncPrefControls();
        }
      }
      state.activeRawText = nextText;
      el('wordInput').value = nextText;
      if (!state.sharedActive) {
        state.ownRawText = nextText;
        writeStorage();
      }
      state.presetsExpanded = false;
      refreshDynamicLabels();

      if (hadContent) {
        showToast(t(toastKey), {
          onUndo: () => {
            state.sharedActive = prevShared;
            state.ownRawText = prevOwn;
            state.activeRawText = prevActive;
            state.ownPrefs = prevOwnPrefs;
            state.prefs = prevPrefs;
            el('sharedBanner').hidden = !prevShared;
            el('wordInput').value = prevActive;
            syncPrefControls();
            writeStorage();
            refreshDynamicLabels();
          }
        });
      }
    }

    // Bind Setup controls
    el('wordInput').value = state.activeRawText;
    el('wordInput').addEventListener('input', () => {
      state.activeRawText = el('wordInput').value;
      if (!state.sharedActive) {
        state.ownRawText = state.activeRawText;
        writeStorage();
      }
      refreshDynamicLabels();
    });

    el('presetToggle').onclick = () => {
      state.presetsExpanded = !state.presetsExpanded;
      syncPresetVisibility();
    };
    el('presetZh').onclick = () => applyListChange(SAMPLES.zh, { clearShared: true, toastKey: 'listReplacedUndo' });
    el('presetEn').onclick = () => applyListChange(SAMPLES.en, { clearShared: true, toastKey: 'listReplacedUndo' });
    el('presetMix').onclick = () => applyListChange(SAMPLES.mix, { clearShared: true, toastKey: 'listReplacedUndo' });
    el('clearList').onclick = () => {
      applyListChange('', { clearShared: false, toastKey: 'listClearedUndo' });
      el('wordInput').focus();
    };

    el('intervalMinus').onclick = () => {
      state.prefs.intervalSec = Math.max(3, state.prefs.intervalSec - 1);
      writeStorage();
      refreshDynamicLabels();
    };
    el('intervalPlus').onclick = () => {
      state.prefs.intervalSec = Math.min(45, state.prefs.intervalSec + 1);
      writeStorage();
      refreshDynamicLabels();
    };
    el('orderToggle').onclick = () => {
      state.prefs.shuffle = !state.prefs.shuffle;
      writeStorage();
      refreshDynamicLabels();
    };

    el('startExam').onclick = () => startExam();
    el('shareSetup').onclick = () => shareCurrentList();
    el('closeFallbackCopy').onclick = () => { el('fallbackCopyBox').hidden = true; };
    el('reviewMistakes').onclick = () => {
      if (state.mistakes.length === 0) return;
      startExam(state.mistakes);
    };

    el('saveShared').onclick = () => {
      state.ownRawText = el('wordInput').value;
      state.sharedActive = false;
      state.ownPrefs = null;
      el('sharedBanner').hidden = true;
      writeStorage();
      showToast(t('savedMine'));
    };
    el('dismissShared').onclick = () => {
      state.sharedActive = false;
      el('sharedBanner').hidden = true;
      state.activeRawText = state.ownRawText;
      el('wordInput').value = state.ownRawText;
      if (state.ownPrefs) {
        state.prefs = { ...state.ownPrefs };
        state.ownPrefs = null;
        syncPrefControls();
      }
      if (location.protocol !== 'file:' && location.hash) {
        history.replaceState(null, '', location.pathname + location.search);
      }
      refreshDynamicLabels();
    };

    // Bind Exam controls
    el('pauseToggle').onclick = () => {
      const dict = messages[document.documentElement.lang] || messages.en;
      state.paused = !state.paused;
      if (state.paused) {
        if (!state.countdownTimer) {
          state.pausedDuringSpeech = true;
          state.runToken++;
        }
        cancelSpeech();
        releaseWakeLock();
        el('examPhase').textContent = t('phasePaused');
        el('pauseText').textContent = dict.resume;
        setPauseIcon(true);
      } else {
        requestWakeLock();
        el('pauseText').textContent = dict.pause;
        setPauseIcon(false);
        if (state.countdownTimer && !state.pausedDuringSpeech) {
          state.countdownEndAt = Date.now() + state.countdownRemaining * 1000;
          el('examPhase').textContent = t('phaseWrite');
        } else {
          state.pausedDuringSpeech = false;
          runCurrentWord();
        }
      }
    };

    el('repeatWord').onclick = () => {
      if (state.view !== 'exam') return;
      runCurrentWord();
    };
    el('prevWord').onclick = () => {
      if (state.view !== 'exam' || state.examIndex <= 0) return;
      state.examIndex--;
      runCurrentWord();
    };
    el('nextWord').onclick = () => {
      if (state.view !== 'exam') return;
      if (state.examIndex < state.examItems.length - 1) {
        state.examIndex++;
        runCurrentWord();
      } else {
        finishExam();
      }
    };
    el('finishEarly').onclick = () => finishExam();

    // Bind Review controls
    el('graduateMistakes').onclick = () => {
      const keys = getGraduableMistakes();
      if (keys.length === 0) return;
      const keySet = new Set(keys);
      const prevMistakes = state.mistakes.map(m => ({ ...m }));
      state.mistakes = state.mistakes.filter(m => !keySet.has(mistakeKey(m)));
      for (const k of keys) state.preExistingMistakeCounts.delete(k);
      writeStorage();
      renderReview();
      refreshDynamicLabels();
      showToast(t('graduatedUndo', { n: keys.length }), {
        onUndo: () => {
          state.mistakes = prevMistakes;
          for (const m of prevMistakes) state.preExistingMistakeCounts.set(mistakeKey(m), m.count);
          writeStorage();
          if (state.view === 'review') renderReview();
          refreshDynamicLabels();
        }
      });
    };
    el('retryMistakes').onclick = () => {
      const sessionWrong = state.examItems.filter((_, i) => state.wrongSet.has(i));
      startExam(sessionWrong.length > 0 ? sessionWrong : state.mistakes);
    };
    el('shareReview').onclick = () => shareCurrentList(state.examItems);
    el('restartExam').onclick = () => startExam(state.examItems);
    el('backSetup').onclick = () => setView('setup');

    // Bind Help & Preferences dialog
    const dialog = el('helpDialog');
    el('help').onclick = () => {
      syncPrefControls();
      dialog.showModal();
    };
    el('close').onclick = () => dialog.close();

    function syncPrefControls() {
      el('prefRepeats').value = String(state.prefs.repeats);
      el('prefRateZh').value = String(state.prefs.rateZh);
      el('prefRateEn').value = String(state.prefs.rateEn);
      el('prefSound').checked = Boolean(state.prefs.soundOn);
      el('prefBeatOnly').checked = Boolean(state.prefs.beatOnly);
      populateVoiceSelects();
    }

    el('prefRepeats').onchange = e => { state.prefs.repeats = Number(e.target.value) || 2; writeStorage(); };
    el('prefRateZh').onchange = e => { state.prefs.rateZh = Number(e.target.value) || 0.75; writeStorage(); };
    el('prefRateEn').onchange = e => { state.prefs.rateEn = Number(e.target.value) || 0.8; writeStorage(); };
    el('prefSound').onchange = e => { state.prefs.soundOn = Boolean(e.target.checked); writeStorage(); };
    el('prefBeatOnly').onchange = e => {
      state.prefs.beatOnly = Boolean(e.target.checked);
      writeStorage();
      updateEngineStatus();
      if (state.view === 'exam') refreshDynamicLabels();
    };
    el('prefVoiceZh').onchange = e => { state.prefs.voiceZh = e.target.value; writeStorage(); updateEngineStatus(); };
    el('prefVoiceEn').onchange = e => { state.prefs.voiceEn = e.target.value; writeStorage(); updateEngineStatus(); };

    el('testAudio').onclick = async () => {
      chime.write();
      if (!isSilentBeatMode()) {
        const lang = document.documentElement.lang;
        if (lang.startsWith('zh')) await speakText(t('testPhraseZh'), 'zh', 1);
        else await speakText(t('testPhraseEn'), 'en', 1);
      } else {
        showToast(t('engineFallback'));
      }
    };

    el('clearMistakes').onclick = () => {
      if (state.mistakes.length === 0) return;
      state.undoMistakes = state.mistakes.slice();
      state.mistakes = [];
      state.wrongSet.clear();
      writeStorage();
      el('undoRow').hidden = false;
      refreshDynamicLabels();
      showToast(t('clearedUndo'), {
        onUndo: () => {
          if (!state.undoMistakes) return;
          state.mistakes = state.undoMistakes;
          state.undoMistakes = null;
          writeStorage();
          el('undoRow').hidden = true;
          refreshDynamicLabels();
        }
      });
    };
    el('undoClear').onclick = () => {
      if (!state.undoMistakes) return;
      state.mistakes = state.undoMistakes;
      state.undoMistakes = null;
      writeStorage();
      el('undoRow').hidden = true;
      refreshDynamicLabels();
    };

    // Crash recovery buttons
    el('crashReload').onclick = () => {
      el('crashBanner').hidden = true;
      stopExamEngine();
      setView('setup');
      window.history.go(0);
    };
    el('crashReset').onclick = () => {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      el('crashBanner').hidden = true;
      state.ownRawText = SAMPLES.mix;
      state.activeRawText = SAMPLES.mix;
      state.prefs = defaultPrefs();
      state.ownPrefs = null;
      state.mistakes = [];
      state.sharedActive = false;
      el('wordInput').value = SAMPLES.mix;
      el('sharedBanner').hidden = true;
      syncPrefControls();
      refreshDynamicLabels();
      setView('setup');
    };

    // Keyboard shortcuts
    document.addEventListener('keydown', e => {
      if (e.defaultPrevented) return;
      if (e.key === '?' && !dialog.open && document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        syncPrefControls();
        dialog.showModal();
        return;
      }
      if (state.view !== 'exam' || dialog.open) return;
      if (e.key === ' ') {
        e.preventDefault();
        el('pauseToggle').click();
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        el('repeatWord').click();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        el('nextWord').click();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        el('prevWord').click();
      }
    });

    // Lifecycle cleanup (audio suspend + wakeLock release when hidden)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        suspendAudio();
        releaseWakeLock();
      } else if (state.view === 'exam' && !state.paused) {
        requestWakeLock();
      }
    });

    // Load URL Hash (#q=...) if present
    function applyHashFromUrl() {
      const m = /(?:^#|&)q=([^&]+)/.exec(location.hash || '');
      if (!m) return;
      const decoded = decodeShareHash(m[1]);
      if (!decoded) return;
      if (!state.sharedActive) {
        state.ownPrefs = { ...state.prefs };
      }
      state.sharedActive = true;
      state.activeRawText = formatWordList(decoded.items);
      el('wordInput').value = state.activeRawText;
      state.prefs.intervalSec = decoded.intervalSec;
      state.prefs.repeats = decoded.repeats;
      state.prefs.shuffle = decoded.shuffle;
      syncPrefControls();
      el('sharedBanner').hidden = false;
      refreshDynamicLabels();
    }

    window.addEventListener('hashchange', applyHashFromUrl);

    // Initialize
    translate();
    syncPrefControls();
    applyHashFromUrl();
    loadVoices();
    if (hasTts()) {
      try { window.speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch {
        try { window.speechSynthesis.onvoiceschanged = loadVoices; } catch {}
      }
    }
  })();
}
