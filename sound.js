// sound.js - 遊戲合成音效與背景音樂控制（v2.9 效能優化：自動釋放音訊節點、共用雜訊緩衝、低耗能 BGM 淡入淡出）
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let ctx = null;
let sharedNoiseBuf = null;
let lastHoverTime = 0;
const drumNodes = new Set();

function ensureCtx() {
  if (!AudioCtx) return null;
  try {
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(c) {
  if (sharedNoiseBuf && sharedNoiseBuf.sampleRate === c.sampleRate) return sharedNoiseBuf;
  const len = Math.max(1, Math.floor(c.sampleRate * 1.0));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  sharedNoiseBuf = buf;
  return buf;
}

function playTone(freq, type, duration, delay = 0, vol = 0.15, endFreq = null) {
  const c = ensureCtx();
  if (!c) return;
  const start = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);

  gain.gain.setValueAtTime(vol, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

  osc.connect(gain);
  gain.connect(c.destination);
  osc.onended = () => {
    try { osc.disconnect(); gain.disconnect(); } catch {}
  };
  osc.start(start);
  osc.stop(start + duration + 0.015);
}

function playNoise(duration, delay = 0, vol = 0.2, filterFreq = 1800, q = 0.7, decay = 0.11) {
  const c = ensureCtx();
  if (!c) return;
  const start = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = getNoiseBuffer(c);
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(filterFreq, start);
  filter.Q.setValueAtTime(q, start);
  const ng = c.createGain();
  const safeDur = Math.max(0.02, Math.min(duration, 0.95));
  const decayEnd = start + Math.min(safeDur, Math.max(0.02, decay * 3.2));
  ng.gain.setValueAtTime(vol, start);
  ng.gain.exponentialRampToValueAtTime(0.001, decayEnd);
  src.connect(filter); filter.connect(ng); ng.connect(c.destination);
  src.onended = () => {
    try { src.disconnect(); filter.disconnect(); ng.disconnect(); } catch {}
  };
  const offset = Math.random() * Math.max(0, 1.0 - safeDur - 0.02);
  src.start(start, offset, safeDur);
}

const SFX = {
  hover: () => {
    if (!ctx || ctx.state !== "running") return;
    const now = performance.now();
    if (now - lastHoverTime < 60) return;
    lastHoverTime = now;
    playTone(680, "sine", 0.035, 0, 0.045);
  },

  click: () => {
    playTone(460, "triangle", 0.05, 0, 0.12);
    playTone(690, "sine", 0.045, 0.015, 0.08);
  },

  spin: () => {
    let elapsed = 0, interval = 48;
    while (elapsed < 1900) {
      playTone(750, "triangle", 0.03, elapsed / 1000, 0.08);
      elapsed += interval;
      interval *= 1.14;
    }
  },

  spinDone: () => {
    playTone(783.99, "triangle", 0.12, 0, 0.16);
    playTone(1046.5, "triangle", 0.28, 0.07, 0.18);
  },

  step: () => {
    playTone(390, "sine", 0.075, 0, 0.13, 620);
    playTone(660, "triangle", 0.06, 0.04, 0.08);
  },

  correct: () => {
    playTone(523.25, "triangle", 0.14, 0, 0.16);
    playTone(659.25, "triangle", 0.14, 0.08, 0.16);
    playTone(783.99, "triangle", 0.30, 0.16, 0.18);
  },

  wrong: () => {
    playTone(210, "sawtooth", 0.18, 0, 0.10);
    playTone(175, "sawtooth", 0.32, 0.15, 0.10);
  },

  tickUrgent: () => playTone(980, "sine", 0.05, 0, 0.10),

  cardFlip: () => {
    playTone(587.33, "sine", 0.12, 0, 0.13);
    playTone(880.00, "sine", 0.22, 0.07, 0.15);
  },

  cardSlow: () => {
    playTone(740, "sine", 0.18, 0, 0.12, 420);
    playTone(540, "triangle", 0.26, 0.08, 0.11, 240);
    playNoise(0.22, 0.02, 0.07, 3600, 1.8, 0.09);
  },

  cardFlat: () => {
    playTone(190, "sawtooth", 0.16, 0, 0.14, 65);
    playNoise(0.38, 0.04, 0.18, 2200, 1.1, 0.14);
  },

  cardBoost: () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      playTone(f, "triangle", 0.14, i * 0.055, 0.14);
    });
    playTone(880, "sine", 0.25, 0.18, 0.1, 1320);
  },

  cardImmune: () => {
    playTone(587.33, "sine", 0.26, 0, 0.13);
    playTone(880.00, "sine", 0.30, 0.06, 0.13);
    playTone(1174.66, "triangle", 0.38, 0.12, 0.12);
  },

  cardDouble: () => {
    [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
      playTone(f, "triangle", 0.16, i * 0.048, 0.15);
    });
    playTone(587.33, "sine", 0.34, 0.16, 0.14, 1174.66);
    playNoise(0.28, 0.06, 0.09, 2600, 1.2, 0.12);
  },

  cardRest: () => {
    playTone(460, "sine", 0.22, 0, 0.11, 310);
    playTone(310, "triangle", 0.34, 0.14, 0.10, 195);
  },

  blip: () => playTone(660, "triangle", 0.04, 0, 0.09),

  shield: () => {
    playTone(523.25, "square", 0.08, 0, 0.08);
    playTone(1046.5, "triangle", 0.35, 0.06, 0.18);
  },

  drumroll: (duration = 1.05) => {
    SFX.stopDrumroll();
    const c = ensureCtx();
    if (!c) return;
    const steps = 14;
    const base = c.currentTime;
    for (let i = 0; i < steps; i++) {
      const start = base + (i / steps) * duration;
      const vol = 0.04 + (i / steps) * 0.14;

      // Noise hit
      const src = c.createBufferSource();
      src.buffer = getNoiseBuffer(c);
      const filter = c.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(950 + i * 70, start);
      filter.Q.setValueAtTime(1.2, start);
      const ng = c.createGain();
      ng.gain.setValueAtTime(vol, start);
      ng.gain.exponentialRampToValueAtTime(0.001, start + 0.055);
      src.connect(filter); filter.connect(ng); ng.connect(c.destination);
      const offset = Math.random() * 0.9;
      src.onended = () => {
        try { src.disconnect(); filter.disconnect(); ng.disconnect(); } catch {}
        drumNodes.delete(src);
      };
      drumNodes.add(src);
      src.start(start, offset, 0.055);

      // Low tom tone
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(135 + i * 3, start);
      osc.frequency.exponentialRampToValueAtTime(95, start + 0.045);
      g.gain.setValueAtTime(vol * 0.55, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.045);
      osc.connect(g); g.connect(c.destination);
      osc.onended = () => {
        try { osc.disconnect(); g.disconnect(); } catch {}
        drumNodes.delete(osc);
      };
      drumNodes.add(osc);
      osc.start(start);
      osc.stop(start + 0.055);
    }
  },

  stopDrumroll: () => {
    drumNodes.forEach(node => {
      try { node.stop(); } catch {}
      try { node.disconnect(); } catch {}
    });
    drumNodes.clear();
  },

  podiumStep: (rank) => {
    if (rank === 3) {
      playTone(523.25, "triangle", 0.13, 0.00, 0.14);
      playTone(659.25, "triangle", 0.20, 0.09, 0.15);
    } else if (rank === 2) {
      playTone(587.33, "triangle", 0.13, 0.00, 0.15);
      playTone(739.99, "triangle", 0.13, 0.09, 0.15);
      playTone(880.00, "triangle", 0.24, 0.18, 0.16);
    } else {
      [
        { f: 523.25, d: 0.14, t: 0.00 },
        { f: 659.25, d: 0.14, t: 0.08 },
        { f: 783.99, d: 0.16, t: 0.16 },
        { f: 1046.5, d: 0.42, t: 0.25 }
      ].forEach(n => playTone(n.f, "triangle", n.d, n.t, 0.18));
    }
  },

  podiumPop: () => {
    playTone(520, "sine", 0.08, 0, 0.11, 740);
  },

  roast: () => {
    playTone(392.0, "sawtooth", 0.13, 0.00, 0.075, 369.99);
    playTone(369.99, "sawtooth", 0.13, 0.12, 0.075, 349.23);
    playTone(349.23, "sawtooth", 0.24, 0.24, 0.08, 293.66);
  },

  cannon: () => {
    playTone(160, "sine", 0.22, 0, 0.32, 38);
    playNoise(0.42, 0, 0.24, 1800, 0.7, 0.11);
  },

  win: () => {
    [
      { f: 523.25, d: 0.12, t: 0.00 },
      { f: 659.25, d: 0.12, t: 0.11 },
      { f: 783.99, d: 0.12, t: 0.22 },
      { f: 1046.5, d: 0.45, t: 0.34 },
      { f: 783.99, d: 0.14, t: 0.52 },
      { f: 1046.5, d: 0.60, t: 0.66 }
    ].forEach(n => playTone(n.f, "triangle", n.d, n.t, 0.18));
  }
};

// ---- 背景音樂（低耗能 120ms 淡入淡出檢查，只在音量真正變化時寫入 audio.volume） ----
const BGM = (() => {
  const MAX_VOL = 0.45;
  const FADE_SEC = 2.5;
  const audio = new Audio("audio/bgm.wav");
  audio.loop = true;
  audio.preload = "auto";
  audio.volume = 0;

  let muted = false;
  let timerId = null;
  let lastVol = -1;

  const smooth = x => {
    const c = Math.max(0, Math.min(1, x));
    return c * c * (3 - 2 * c);
  };

  function stopLoop() {
    if (timerId !== null) { clearInterval(timerId); timerId = null; }
  }

  function syncVolume() {
    if (muted || audio.paused) { stopLoop(); return; }
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const t = audio.currentTime;
    const d = audio.duration;
    const fade = Math.min(FADE_SEC, d / 3);
    let factor = 1;
    if (t < fade) factor = smooth(t / fade);
    else if (d - t < fade) factor = smooth((d - t) / fade);
    const nextVol = MAX_VOL * factor;
    if (Math.abs(nextVol - lastVol) > 0.005) {
      audio.volume = nextVol;
      lastVol = nextVol;
    }
  }

  function ensureLoop() {
    if (timerId === null) {
      syncVolume();
      timerId = setInterval(syncVolume, 120);
    }
  }

  function start() {
    if (muted) return;
    if (!audio.paused) {
      ensureLoop();
      return;
    }
    audio.volume = 0;
    lastVol = 0;
    const p = audio.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        if (!muted) ensureLoop();
      }).catch(() => {});
    } else {
      ensureLoop();
    }
  }

  function toggleMute() {
    muted = !muted;
    audio.muted = muted;
    if (muted) {
      audio.pause();
      stopLoop();
    } else {
      start();
    }
    return muted;
  }

  function isMuted() { return muted; }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !muted && !audio.paused) syncVolume();
  });

  return { start, toggleMute, isMuted };
})();
Object.freeze(SFX);
Object.freeze(BGM);
