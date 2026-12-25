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
    const re = new RegExp(escapeRegExp(word), 'gi');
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

    const uiText = {
      en: {
        itemsCount: n => `${n} items`,
        mistakeCount: n => `Mistakes (${n})`,
        retryMistakes: n => `Retry mistakes (${n})`,
        sharedLoaded: n => `Loaded shared list (${n} items)`,
        engineSpeech: (zh, en) => `Voice ready · ZH ${zh ? 'OK' : 'N/A'} · EN ${en ? 'OK' : 'N/A'}`,
        engineFallback: 'No voice engine found on this device. Switching to silent beat cues automatically.',
        engineManualBeat: 'Silent beat mode is enabled in Help (?).',
        modeSpeech: 'Voice + Timer',
        modeBeat: 'Silent Beat',
        phaseRead: (k, total) => `Reading ${k} / ${total}`,
        phaseClue: 'Clue sentence',
        phaseWrite: 'Write now',
        phasePaused: 'Paused',
        phaseWait: 'Next…',
        subSpeech: 'Listen carefully',
        subBeat: 'Follow the beat',
        subWrite: 'Write on paper',
        markWrong: 'Mark wrong',
        markedWrong: 'Missed',
        speakAria: w => `Read ${w}`,
        copied: 'Share link copied.',
        sharedDone: 'Share sheet opened.',
        copyFailed: 'Copy the link below manually.',
        emptyWarn: 'Add at least one word first.',
        savedMine: 'Saved to your list.',
        testPhraseZh: '你好，這是聽寫測試',
        testPhraseEn: 'Hello, ready for dictation.',
        voiceAuto: 'Auto',
        clearedUndo: 'Cleared. Tap Undo to restore.'
      },
      'zh-TW': {
        itemsCount: n => `共 ${n} 題`,
        mistakeCount: n => `錯字複考 (${n})`,
        retryMistakes: n => `複考錯字 (${n})`,
        sharedLoaded: n => `已載入分享的考題（共 ${n} 題）`,
        engineSpeech: (zh, en) => `本機語音就緒 · 中文${zh ? '可用' : '缺'} · 英文${en ? '可用' : '缺'}`,
        engineFallback: '目前裝置無可用語音引擎，已自動改用「無聲節拍提示模式」。',
        engineManualBeat: '已手動開啟無聲節拍模式（可在「？」關閉）。',
        modeSpeech: '語音朗讀',
        modeBeat: '無聲節拍',
        phaseRead: (k, total) => `第 ${k} / ${total} 遍`,
        phaseClue: '例句提示',
        phaseWrite: '請書寫',
        phasePaused: '已暫停',
        phaseWait: '準備中',
        subSpeech: '專心聽題',
        subBeat: '跟著節拍寫',
        subWrite: '拿起紙筆寫下來',
        markWrong: '圈錯字',
        markedWrong: '錯字',
        speakAria: w => `重唸 ${w}`,
        copied: '已複製考題連結，可貼給全班 LINE 群組。',
        sharedDone: '已開啟分享面板。',
        copyFailed: '無法自動複製，請手動複製下方連結。',
        emptyWarn: '請先輸入至少一題聽寫詞語。',
        savedMine: '已存為我的題庫。',
        testPhraseZh: '你好，準備開始聽寫囉。',
        testPhraseEn: 'Hello, ready for dictation.',
        voiceAuto: '自動選擇',
        clearedUndo: '已清空錯字本，可按復原救回。'
      },
      'zh-CN': {
        itemsCount: n => `共 ${n} 题`,
        mistakeCount: n => `错字复考 (${n})`,
        retryMistakes: n => `复考错字 (${n})`,
        sharedLoaded: n => `已载入分享的考题（共 ${n} 题）`,
        engineSpeech: (zh, en) => `本地语音就绪 · 中文${zh ? '可用' : '缺'} · 英文${en ? '可用' : '缺'}`,
        engineFallback: '当前设备无可用语音引擎，已自动切换为“无声节拍提示模式”。',
        engineManualBeat: '已手动开启无声节拍模式（可在“？”关闭）。',
        modeSpeech: '语音朗读',
        modeBeat: '无声节拍',
        modeCount: '',
        phaseRead: (k, total) => `第 ${k} / ${total} 遍`,
        phaseClue: '例句提示',
        phaseWrite: '请书写',
        phasePaused: '已暂停',
        phaseWait: '准备中',
        subSpeech: '专心听题',
        subBeat: '跟着节拍写',
        subWrite: '拿起纸笔写下来',
        markWrong: '圈错字',
        markedWrong: '错字',
        speakAria: w => `重读 ${w}`,
        copied: '已复制考题链接。',
        sharedDone: '已打开分享面板。',
        copyFailed: '无法自动复制，请手动复制下方链接。',
        emptyWarn: '请先输入至少一题。',
        savedMine: '已存为我的题库。',
        testPhraseZh: '你好，准备开始听写。',
        testPhraseEn: 'Hello, ready for dictation.',
        voiceAuto: '自动选择',
        clearedUndo: '已清空错字本，可撤销恢复。'
      }
    };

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
          prefs: state.prefs,
          mistakes: state.mistakes
        }));
      } catch { /* Private mode or quota full: keep working in memory */ }
    }

    function getUi() {
      const code = document.documentElement.lang;
      return uiText[code] || uiText.en;
    }

    const saved = readStorage();
    const state = {
      ownRawText: saved ? saved.rawText : SAMPLES.mix,
      activeRawText: saved ? saved.rawText : SAMPLES.mix,
      prefs: saved ? saved.prefs : defaultPrefs(),
      mistakes: saved ? saved.mistakes : [],
      undoMistakes: null,
      sharedActive: false,
      view: 'setup', // 'setup' | 'exam' | 'review'
      examItems: [],
      examIndex: 0,
      wrongSet: new Set(),
      paused: false,
      runToken: 0,
      countdownTimer: null,
      countdownRemaining: 0,
      countdownEndAt: 0,
      countdownTotal: 0,
      voices: [],
      audioCtx: null,
      wakeLock: null,
      toastTimer: null,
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

    // Toast (overlay, never shifts layout)
    function showToast(msg) {
      const node = el('toast');
      if (!node || !msg) return;
      node.textContent = msg;
      node.hidden = false;
      clearTimeout(state.toastTimer);
      state.toastTimer = setTimeout(() => { node.hidden = true; }, 1800);
    }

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
      const ui = getUi();
      const fill = (selectEl, filterRe, current) => {
        if (!selectEl) return;
        selectEl.replaceChildren();
        selectEl.add(new Option(ui.voiceAuto, ''));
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
      const ui = getUi();
      if (state.prefs.beatOnly) {
        node.textContent = ui.engineManualBeat;
        node.classList.add('is-fallback');
        return;
      }
      if (!hasTts() || state.voices.length === 0) {
        node.textContent = ui.engineFallback;
        node.classList.add('is-fallback');
        return;
      }
      const hasZh = Boolean(pickVoice('zh'));
      const hasEn = Boolean(pickVoice('en'));
      node.textContent = ui.engineSpeech(hasZh, hasEn);
      node.classList.remove('is-fallback');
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
        const guard = setTimeout(done, Math.max(3500, text.length * 650));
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

    function refreshDynamicLabels() {
      const ui = getUi();
      const t = messages[document.documentElement.lang];
      const items = parseWordList(el('wordInput').value);
      el('wordCountBadge').textContent = ui.itemsCount(items.length);
      el('intervalValue').textContent = `${state.prefs.intervalSec}s`;
      el('orderToggle').setAttribute('aria-pressed', String(state.prefs.shuffle));
      el('orderText').textContent = state.prefs.shuffle ? t.orderShuffle : t.orderSeq;
      el('mistakeBtnLabel').textContent = ui.mistakeCount(state.mistakes.length);
      el('reviewMistakes').disabled = state.mistakes.length === 0;
      el('sharedLabel').textContent = ui.sharedLoaded(parseWordList(state.activeRawText).length);
      updateEngineStatus();
      if (state.view === 'exam') {
        el('examModeBadge').textContent = isSilentBeatMode() ? ui.modeBeat : ui.modeSpeech;
        el('pauseText').textContent = state.paused ? t.resume : t.pause;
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
      const t = messages[document.documentElement.lang];
      const ui = getUi();
      el('pauseText').textContent = t.pause;
      setPauseIcon(false);

      const item = state.examItems[state.examIndex];
      if (!item) {
        finishExam();
        return;
      }

      const total = state.examItems.length;
      el('examProgress').textContent = `${state.examIndex + 1} / ${total}`;
      el('progressBar').style.width = `${((state.examIndex + 1) / total) * 100}%`;
      el('examModeBadge').textContent = isSilentBeatMode() ? ui.modeBeat : ui.modeSpeech;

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
        el('examPhase').textContent = ui.phaseRead(r, repeats);
        el('examTimer').textContent = `${r}`;
        el('examSubnote').textContent = beatOnly ? ui.subBeat : ui.subSpeech;
        chime.read();
        triggerBeatPulse();

        if (beatOnly) {
          if (!(await sleepAbortable(1300, token))) return;
        } else {
          const scale = r === 1 ? 1 : 0.92;
          await speakText(item.word, langType, scale);
          if (token !== state.runToken) return;
          while (state.paused && token === state.runToken) {
            if (!(await sleepAbortable(150, token))) return;
          }
        }

        // Read context clue after the first pass to clarify homophones/polyphones
        if (r === 1 && item.clue) {
          if (!(await sleepAbortable(420, token))) return;
          el('examPhase').textContent = ui.phaseClue;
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
      const ui = getUi();
      state.countdownTotal = Math.max(1, seconds);
      state.countdownRemaining = seconds;
      state.countdownEndAt = Date.now() + seconds * 1000;
      el('examPhase').textContent = ui.phaseWrite;
      el('examSubnote').textContent = ui.subWrite;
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

    function startExam(itemsInput) {
      const rawItems = itemsInput || parseWordList(el('wordInput').value);
      if (rawItems.length === 0) {
        showToast(getUi().emptyWarn);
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
      state.paused = false;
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
      const key = `${item.word}\u0000${item.clue || ''}`;
      const idx = state.mistakes.findIndex(m => `${m.word}\u0000${m.clue || ''}` === key);
      if (isWrong) {
        if (idx === -1) state.mistakes.push({ word: item.word, clue: item.clue || '', count: 1 });
        else state.mistakes[idx].count += 1;
      } else if (idx !== -1) {
        state.mistakes.splice(idx, 1);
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

    function renderReview() {
      const ui = getUi();
      const total = state.examItems.length;
      const wrongCount = state.wrongSet.size;
      const rightCount = Math.max(0, total - wrongCount);
      const rate = total > 0 ? Math.round((rightCount / total) * 100) : 0;

      el('scoreTotal').textContent = String(total);
      el('scoreRight').textContent = String(rightCount);
      el('scoreWrong').textContent = String(wrongCount);
      el('scoreRate').textContent = `${rate}%`;
      el('allRightBanner').hidden = !(total > 0 && wrongCount === 0);

      const retryBtn = el('retryMistakes');
      if (wrongCount > 0) {
        retryBtn.hidden = false;
        el('retryMistakesLabel').textContent = ui.retryMistakes(wrongCount);
      } else if (state.mistakes.length > 0) {
        retryBtn.hidden = false;
        el('retryMistakesLabel').textContent = ui.retryMistakes(state.mistakes.length);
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
        speakBtn.setAttribute('aria-label', ui.speakAria(item.word));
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
        markBtn.textContent = isWrong ? ui.markedWrong : ui.markWrong;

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
          el('mistakeBtnLabel').textContent = ui.mistakeCount(state.mistakes.length);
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
      const ui = getUi();
      const items = itemsInput || parseWordList(el('wordInput').value);
      if (items.length === 0) {
        showToast(ui.emptyWarn);
        return;
      }
      const hash = encodeShareHash(items, state.prefs);
      const base = location.protocol === 'file:'
        ? 'https://peterkuo.github.io/dictation-box/'
        : `${location.origin}${location.pathname}`;
      const shareUrl = `${base}#q=${hash}`;
      const title = messages[document.documentElement.lang].appTitle;

      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, url: shareUrl });
          showToast(ui.sharedDone);
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(shareUrl);
          el('fallbackCopyBox').hidden = true;
          showToast(ui.copied);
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
      showToast(ui.copyFailed);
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

    el('presetZh').onclick = () => {
      state.sharedActive = false;
      el('sharedBanner').hidden = true;
      state.ownRawText = state.activeRawText = SAMPLES.zh;
      el('wordInput').value = SAMPLES.zh;
      writeStorage();
      refreshDynamicLabels();
    };
    el('presetEn').onclick = () => {
      state.sharedActive = false;
      el('sharedBanner').hidden = true;
      state.ownRawText = state.activeRawText = SAMPLES.en;
      el('wordInput').value = SAMPLES.en;
      writeStorage();
      refreshDynamicLabels();
    };
    el('presetMix').onclick = () => {
      state.sharedActive = false;
      el('sharedBanner').hidden = true;
      state.ownRawText = state.activeRawText = SAMPLES.mix;
      el('wordInput').value = SAMPLES.mix;
      writeStorage();
      refreshDynamicLabels();
    };
    el('clearList').onclick = () => {
      el('wordInput').value = '';
      state.activeRawText = '';
      if (!state.sharedActive) {
        state.ownRawText = '';
        writeStorage();
      }
      refreshDynamicLabels();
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
      el('sharedBanner').hidden = true;
      writeStorage();
      showToast(getUi().savedMine);
    };
    el('dismissShared').onclick = () => {
      state.sharedActive = false;
      el('sharedBanner').hidden = true;
      state.activeRawText = state.ownRawText;
      el('wordInput').value = state.ownRawText;
      if (location.protocol !== 'file:' && location.hash) {
        history.replaceState(null, '', location.pathname + location.search);
      }
      refreshDynamicLabels();
    };

    // Bind Exam controls
    el('pauseToggle').onclick = () => {
      const t = messages[document.documentElement.lang];
      const ui = getUi();
      state.paused = !state.paused;
      if (state.paused) {
        cancelSpeech();
        releaseWakeLock();
        el('examPhase').textContent = ui.phasePaused;
        el('pauseText').textContent = t.resume;
        setPauseIcon(true);
      } else {
        requestWakeLock();
        el('pauseText').textContent = t.pause;
        setPauseIcon(false);
        if (state.countdownTimer) {
          state.countdownEndAt = Date.now() + state.countdownRemaining * 1000;
          el('examPhase').textContent = ui.phaseWrite;
        } else {
          runCurrentWord();
        }
      }
    };

    el('repeatWord').onclick = () => {
      if (state.view !== 'exam') return;
      runCurrentWord();
    };
    el('prevWord').onclick = () => {
      if (state.view !== 'exam') return;
      if (state.examIndex > 0) {
        state.examIndex--;
        runCurrentWord();
      } else {
        runCurrentWord();
      }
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
      const ui = getUi();
      chime.write();
      if (!isSilentBeatMode()) {
        const lang = document.documentElement.lang;
        if (lang.startsWith('zh')) await speakText(ui.testPhraseZh, 'zh', 1);
        else await speakText(ui.testPhraseEn, 'en', 1);
      } else {
        showToast(ui.engineFallback);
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
      showToast(getUi().clearedUndo);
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
      state.sharedActive = true;
      state.activeRawText = formatWordList(decoded.items);
      el('wordInput').value = state.activeRawText;
      state.prefs.intervalSec = decoded.intervalSec;
      state.prefs.repeats = decoded.repeats;
      state.prefs.shuffle = decoded.shuffle;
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
