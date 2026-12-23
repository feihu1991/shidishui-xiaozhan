/* 包内预制的水滴音效（44.1kHz MP3），运行时只解码和播放，不做现场合成。 */

const FILES = {
  drop: 'assets/audio/drop.mp3',
  place: 'assets/audio/place.mp3',
  level: 'assets/audio/level.mp3',
  hit: 'assets/audio/hit.mp3',
  burst: 'assets/audio/burst.mp3',
  reward: 'assets/audio/reward.mp3',
  clear: 'assets/audio/clear.mp3',
  gameover: 'assets/audio/gameover.mp3',
  levelstart: 'assets/audio/levelstart.mp3',
  restart: 'assets/audio/restart.mp3',
  click: 'assets/audio/click.mp3',
};

const VOLUME = {
  drop: 0.65,
  place: 0.75,
  level: 0.7,
  hit: 0.55,
  burst: 0.9,
  reward: 0.8,
  clear: 0.95,
  gameover: 0.85,
  levelstart: 0.6,
  restart: 0.65,
  click: 0.55,
};

let audioContext = null;
let loadingPromise = null;
let preloadStarted = false;
let unlocked = false;
const buffers = new Map();
const lastAt = new Map();

function getContext() {
  if (audioContext) return audioContext;
  const Ctor = typeof window !== 'undefined'
    && (window.AudioContext || window.webkitAudioContext);
  if (!Ctor) return null;
  try {
    audioContext = new Ctor();
  } catch (error) {
    audioContext = null;
  }
  return audioContext;
}

export function preloadAudio() {
  if (preloadStarted) return loadingPromise;
  preloadStarted = true;
  const ctx = getContext();
  if (!ctx || typeof fetch !== 'function') return null;
  loadingPromise = Promise.all(Object.entries(FILES).map(async ([name, url]) => {
    try {
      const response = await fetch(url);
      if (!response.ok) return;
      const arrayBuffer = await response.arrayBuffer();
      const decoded = await new Promise((resolve, reject) => {
        ctx.decodeAudioData(arrayBuffer, resolve, reject);
      });
      buffers.set(name, decoded);
    } catch (error) {
      /* 单个音效失败不影响游戏 */
    }
  }));
  return loadingPromise;
}

export function unlockAudio() {
  const ctx = getContext();
  if (!ctx) return;
  unlocked = true;
  preloadAudio();
  if (ctx.state === 'suspended') {
    try { ctx.resume(); } catch (error) { /* 保持静音 */ }
  }
}

function nowMs() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function throttle(name, gap) {
  const now = nowMs();
  const last = lastAt.get(name) || 0;
  if (now - last < gap) return false;
  lastAt.set(name, now);
  return true;
}

function panForIndex(index) {
  if (!Number.isFinite(index)) return 0;
  const col = index % 6;
  return ((col + 0.5) / 6) * 2 - 1;
}

export function playSfx(name, data = {}) {
  const ctx = getContext();
  if (!ctx) return;
  if (!unlocked) return;
  const buffer = buffers.get(name);
  if (!buffer) {
    preloadAudio();
    return;
  }
  if ((name === 'hit' || name === 'burst') && !throttle(name, 24)) return;
  if (ctx.state === 'suspended') {
    try { ctx.resume(); } catch (error) { /* 保持静音 */ }
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  if (name === 'hit' || name === 'burst') {
    const chain = Math.max(1, data.chain || 1);
    source.playbackRate.value = Math.min(1.55, 1 + (chain - 1) * 0.045);
  }

  const gain = ctx.createGain();
  gain.gain.value = VOLUME[name] ?? 0.7;
  source.connect(gain);

  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = panForIndex(data.index);
    gain.connect(panner);
    panner.connect(ctx.destination);
  } else {
    gain.connect(ctx.destination);
  }

  try {
    source.start();
  } catch (error) {
    /* 播放失败不影响游戏 */
  }
}
