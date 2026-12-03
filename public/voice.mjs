// voice.mjs — pengenalan suara (STT) dan suara balasan Mbak Sari (TTS).

import { transport } from './transport.mjs';
import { phrases } from './phrase.mjs';

const SpeechRec = typeof window !== 'undefined'
  ? (window.SpeechRecognition || window.webkitSpeechRecognition)
  : null;

let recognition = null;
let listening = false;
let active = false;
let handlers = { onResult: null, onState: null };
let audio = null;

// Sedang membunyikan suara Mbak Sari. Dipakai untuk menahan pengenalan suara
// otomatis, supaya mikrofon tidak langsung menyala dan memotong ucapan.
let speaking = false;
// Chrome Android baru mengizinkan speechSynthesis setelah ada sentuhan pengguna.
let unlocked = false;
// Utterance harus tetap dipegang agar tidak dibersihkan garbage collector
// (bug lama Chrome: suara tidak keluar bila objeknya hilang).
let utterRef = null;
let voiceList = [];

function synth() {
  return typeof window !== 'undefined' ? window.speechSynthesis : null;
}

function refreshVoices() {
  const s = synth();
  if (!s || typeof s.getVoices !== 'function') return voiceList;
  const list = s.getVoices() || [];
  if (list.length) voiceList = list;
  return voiceList;
}

function pickVoice() {
  const list = refreshVoices();
  return list.find((v) => /^id[-_]ID$/i.test(v.lang))
    || list.find((v) => /^id/i.test(v.lang))
    || null;
}

// Dipanggil pada sentuhan pertama: membuka izin audio TTS di Android.
function unlock() {
  // Klip suara (WebAudio) juga butuh sentuhan pertama di Android.
  phrases.unlock();
  const s = synth();
  if (!s || unlocked) return;
  unlocked = true;
  try {
    const warm = new SpeechSynthesisUtterance(' ');
    warm.volume = 0;
    warm.lang = 'id-ID';
    s.speak(warm);
    s.cancel();
  } catch { /* abaikan */ }
  refreshVoices();
}

function markSpeaking(value) {
  speaking = value;
}

function resumeListening(delay = 420) {
  if (!active) return;
  setTimeout(() => {
    if (active && !listening && !speaking) {
      try { recognition?.start(); } catch { /* sudah berjalan */ }
    }
  }, delay);
}

export const voice = {
  get supported() {
    return Boolean(SpeechRec);
  },
  get listening() {
    return listening;
  },
  get active() {
    return active;
  },
  get speaking() {
    return speaking;
  },

  unlock,

  init({ onResult, onState }) {
    handlers = { onResult, onState };

    // Buka izin TTS pada interaksi pertama (tap / ketik / sentuh layar).
    if (typeof document !== 'undefined') {
      const once = () => unlock();
      document.addEventListener('pointerdown', once, { once: true, passive: true });
      document.addEventListener('keydown', once, { once: true });
      document.addEventListener('touchstart', once, { once: true, passive: true });
    }
    const s = synth();
    if (s) {
      refreshVoices();
      if (typeof s.addEventListener === 'function') s.addEventListener('voiceschanged', refreshVoices);
      else s.onvoiceschanged = refreshVoices;
    }

    if (!SpeechRec || recognition) return;
    recognition = new SpeechRec();
    recognition.lang = 'id-ID';
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onstart = () => {
      listening = true;
      // Mikrofon hanya boleh mematikan suara saat pengguna menekan mic sendiri;
      // pengenalan otomatis sudah ditahan selama `speaking` bernilai true.
      if (!speaking) stopSpeaking();
      handlers.onState?.('listening');
    };
    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript;
      handlers.onResult?.(text);
    };
    recognition.onerror = (event) => {
      listening = false;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        active = false;
        handlers.onState?.('blocked');
      } else {
        handlers.onState?.('idle');
      }
    };
    recognition.onend = () => {
      listening = false;
      handlers.onState?.('idle');
      resumeListening(500);
    };
  },

  start() {
    if (!recognition) return false;
    unlock();
    active = true;
    try {
      recognition.start();
    } catch {
      /* sudah berjalan */
    }
    return true;
  },

  stop() {
    active = false;
    if (recognition && listening) recognition.stop();
    stopSpeaking();
    handlers.onState?.('idle');
  },

  async say(text, options = {}) {
    const plain = String(text || '').replace(/<[^>]*>/g, '').trim();
    if (!plain) return;

    // Tahan mikrofon selama suara diputar.
    markSpeaking(true);

    // Klip rekaman ElevenLabs (bila lengkap) lebih cepat dan natural daripada
    // TTS HP. Bila satu klip saja belum ada, play() mengembalikan false dan
    // kalimat utuh dibacakan suara HP seperti biasa.
    if (options && options.plan) {
      try {
        if (await phrases.play(options.plan)) {
          markSpeaking(false);
          resumeListening();
          return;
        }
      } catch { /* lanjut ke suara HP */ }
    }

    let blob = null;
    try {
      blob = await transport.tts(plain);
    } catch {
      blob = null;
    }

    if (blob) {
      if (audio) {
        try { audio.pause(); } catch { /* abaikan */ }
      }
      const el = new Audio(URL.createObjectURL(blob));
      audio = el;
      el.onended = () => {
        markSpeaking(false);
        resumeListening();
      };
      el.onerror = () => {
        markSpeaking(false);
        resumeListening();
      };
      el.play().catch(() => {
        audio = null;
        browserSpeak(plain);
      });
      return;
    }
    browserSpeak(plain);
  },
};

function stopSpeaking() {
  markSpeaking(false);
  phrases.stop();
  if (audio) {
    try { audio.pause(); } catch { /* abaikan */ }
  }
  const s = synth();
  if (s) {
    try { s.cancel(); } catch { /* abaikan */ }
  }
}

function browserSpeak(text) {
  const s = synth();
  if (!s || typeof SpeechSynthesisUtterance === 'undefined') {
    markSpeaking(false);
    return;
  }
  try { s.cancel(); } catch { /* abaikan */ }

  // Chrome memotong ucapan yang terlalu panjang; potong per kalimat.
  const chunks = splitForSpeech(text);
  let index = 0;

  const speakNext = () => {
    if (index >= chunks.length) {
      utterRef = null;
      markSpeaking(false);
      resumeListening();
      return;
    }
    const utter = new SpeechSynthesisUtterance(chunks[index]);
    index += 1;
    utter.lang = 'id-ID';
    utter.rate = 1.02;
    utter.pitch = 1.06;
    utter.volume = 1;
    const v = pickVoice();
    if (v) utter.voice = v;
    utter.onend = () => { setTimeout(speakNext, 40); };
    utter.onerror = () => { setTimeout(speakNext, 40); };
    utterRef = utter;
    markSpeaking(true);
    try {
      s.speak(utter);
    } catch {
      utterRef = null;
      markSpeaking(false);
      resumeListening();
    }
  };

  // Chrome Android kadang membatalkan ucapan bila cancel() dan speak()
  // dipanggil berurutan tanpa jeda.
  setTimeout(speakNext, 60);
}

// Pecah teks panjang jadi potongan pendek di batas kalimat/koma.
function splitForSpeech(text, max = 160) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return [clean];
  const parts = clean.match(/[^.!?;]+[.!?;]*/g) || [clean];
  const out = [];
  let buffer = '';
  for (const part of parts) {
    const next = (buffer ? `${buffer} ` : '') + part.trim();
    if (next.length > max && buffer) {
      out.push(buffer);
      buffer = part.trim();
    } else {
      buffer = next;
    }
  }
  if (buffer) out.push(buffer);
  return out.filter(Boolean);
}
