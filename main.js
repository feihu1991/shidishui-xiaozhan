/* 入口：安全区、生命周期、Feed / 详情切换与首屏 Ready。 */

import {
  createGameState, updateGame, restartGame,
} from './game/engine.js';
import { W, H } from './game/layout.js';
import { createFeed } from './scenes/feed.js';
import { loadProgress, queueSave } from './game/progress.js';
import { unlockAudio, playSfx, preloadAudio } from './game/audio.js';
import { loadGameFont } from './game/font.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const searchParams = new URLSearchParams(window.location.search);
const debugMode = searchParams.has('debug');
const adaptiveDpr = !searchParams.has('noadapt');

const state = createGameState();
state.sfx = (name, data) => {
  if (state.soundOn) playSfx(name, data);
};
state.markChanged = () => {
  state.dirty = true;
  queueSave(state);
};
state.vibrate = (ms = 10) => {
  if (typeof dy !== 'undefined' && typeof dy.vibrateShort === 'function') {
    try { dy.vibrateShort({}); } catch (error) { /* 忽略 */ }
  } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try { navigator.vibrate(ms); } catch (error) { /* 忽略 */ }
  }
};

const ready = typeof dy !== 'undefined' && typeof dy.deferFeedReady === 'function'
  ? dy.deferFeedReady()
  : () => {};
let readySent = false;

let cssWidth = 0;
let cssHeight = 0;
let dpr = 1;
let scale = 1;
let ox = 0;
let oy = 0;
let snapshot = null;

let visible = true;
let wanted = 'feed';
let active = null;
let raf = null;
let lastFrame = 0;
let sceneTicket = 0;
const DPR_STEPS = [2, 1.5, 1.25, 1];
let dprStep = 0;
let perfAccum = 0;
let perfFrames = 0;

const feed = createFeed(state);
let detail = null;
let detailLoading = null;

function makeSnapshot() {
  if (typeof dy === 'undefined') return null;
  try {
    if (typeof dy.getSafeArea === 'function') return dy.getSafeArea();
  } catch (error) {
    /* 保守留边 */
  }
  return null;
}

function normalizeRect(rect) {
  if (!rect) return null;
  const left = Number(rect.left);
  const top = Number(rect.top);
  const right = Number.isFinite(rect.right)
    ? Number(rect.right)
    : (Number.isFinite(rect.width) ? left + Number(rect.width) : NaN);
  const bottom = Number.isFinite(rect.bottom)
    ? Number(rect.bottom)
    : (Number.isFinite(rect.height) ? top + Number(rect.height) : NaN);
  if (![left, top, right, bottom].every(Number.isFinite)) return null;
  if (right <= left || bottom <= top) return null;
  return { left, top, right, bottom };
}

function toDesignRect(rect) {
  return {
    left: (rect.left * dpr - ox) / scale,
    top: (rect.top * dpr - oy) / scale,
    right: (rect.right * dpr - ox) / scale,
    bottom: (rect.bottom * dpr - oy) / scale,
  };
}

function subtract(rect, cut) {
  const left = Math.max(rect.left, cut.left);
  const top = Math.max(rect.top, cut.top);
  const right = Math.min(rect.right, cut.right);
  const bottom = Math.min(rect.bottom, cut.bottom);
  if (left >= right || top >= bottom) return [rect];
  return [
    { ...rect, right: left },
    { ...rect, left: right },
    { ...rect, bottom: top },
    { ...rect, top: bottom },
  ].filter((box) => box.right - box.left > 1 && box.bottom - box.top > 1);
}

function fallbackBox(mode) {
  const isFeed = mode === 'feed';
  return {
    left: W * 0.08,
    top: H * 0.17,
    right: W * (isFeed ? 0.78 : 0.88),
    bottom: H * (isFeed ? 0.72 : 0.87),
  };
}

function computeBox(snap, mode) {
  let base = null;
  if (snap && snap.safeArea) {
    const logical = normalizeRect(snap.safeArea);
    if (logical) base = toDesignRect(logical);
  }
  if (!base) base = fallbackBox(mode);

  base.left = Math.max(0, base.left);
  base.top = Math.max(0, base.top);
  base.right = Math.min(W, base.right);
  base.bottom = Math.min(H, base.bottom);

  let boxes = [base];
  const avoids = Array.isArray(snap?.avoidAreas) ? snap.avoidAreas : [];
  for (const avoid of avoids) {
    const logical = normalizeRect(avoid);
    if (!logical) continue;
    const cut = toDesignRect(logical);
    boxes = boxes.flatMap((box) => subtract(box, cut));
  }
  boxes = boxes.filter((box) => box.right - box.left >= 240 && box.bottom - box.top >= 360);
  boxes.sort((a, b) => (b.right - b.left) * (b.bottom - b.top)
    - (a.right - a.left) * (a.bottom - a.top));
  return boxes[0] || base;
}

function appFor(mode) {
  return {
    canvas,
    ctx,
    width: cssWidth,
    height: cssHeight,
    dpr,
    scale,
    ox,
    oy,
    box: computeBox(snapshot, mode),
    mode,
  };
}

function resize() {
  cssWidth = window.innerWidth || W;
  cssHeight = window.innerHeight || H;
  dpr = Math.min(DPR_STEPS[dprStep], Math.max(1, window.devicePixelRatio || 1));
  const canvasWidth = Math.max(1, Math.round(cssWidth * dpr));
  const canvasHeight = Math.max(1, Math.round(cssHeight * dpr));
  if (canvas.width !== canvasWidth) canvas.width = canvasWidth;
  if (canvas.height !== canvasHeight) canvas.height = canvasHeight;
  scale = Math.min(canvas.width / W, canvas.height / H);
  ox = (canvas.width - W * scale) / 2;
  oy = (canvas.height - H * scale) / 2;
}

function mount(scene, mode) {
  if (active && active !== scene) active.unmount?.();
  active = scene;
  scene.applyLayout(appFor(mode));
}

function ensureDetail() {
  if (detail) return Promise.resolve(detail);
  if (!detailLoading) {
    detailLoading = import('./scenes/detail.js')
      .then(({ createDetail }) => {
        detail = createDetail(state);
        return detail;
      })
      .finally(() => {
        detailLoading = null;
      });
  }
  return detailLoading;
}

function syncScene() {
  if (!visible) return;
  const ticket = ++sceneTicket;

  if (wanted === 'feed') {
    mount(feed, 'feed');
    return;
  }

  if (detail) {
    mount(detail, 'detail');
    return;
  }

  active?.unmount?.();
  active = null;
  ensureDetail()
    .then((scene) => {
      if (!visible || wanted !== 'detail' || ticket !== sceneTicket) return;
      mount(scene, 'detail');
      schedule();
    })
    .catch((error) => {
      console.error('详情页加载失败', error);
    });
}

function applyLayout() {
  if (!active) return;
  active.applyLayout(appFor(wanted));
}

function draw(now) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#BFEFF5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  if (active) active.render(ctx, now);
  if (!readySent && active && active.playable()) {
    readySent = true;
    ready();
  }
}

function loop(now) {
  raf = null;
  if (!visible) return;
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;

  // 帧率持续偏低时逐档降低画布像素密度，保住流畅度；只降不升，避免来回抖动。
  if (adaptiveDpr && dt > 0 && dt < 0.2) {
    perfAccum += dt;
    perfFrames += 1;
    if (perfFrames >= 60) {
      const average = perfAccum / perfFrames;
      perfAccum = 0;
      perfFrames = 0;
      if (average > 0.024 && dprStep < DPR_STEPS.length - 1) {
        dprStep += 1;
        snapshot = makeSnapshot();
        resize();
        applyLayout();
      }
    }
  } else {
    perfAccum = 0;
    perfFrames = 0;
  }

  updateGame(state, dt);
  draw(state.time);
  raf = requestAnimationFrame(loop);
}

function schedule() {
  if (raf === null && visible) {
    lastFrame = performance.now();
    raf = requestAnimationFrame(loop);
  }
}

function onLifecycle(event) {
  const nextVisible = event && event.visible !== false;
  if (event && (event.scene === 'feed' || event.scene === 'detail')) {
    wanted = event.scene;
  }
  visible = nextVisible;
  if (!visible) {
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
    return;
  }
  snapshot = makeSnapshot();
  resize();
  perfAccum = 0;
  perfFrames = 0;
  syncScene();
  schedule();
}

function onSafeArea(next) {
  if (next && next.safeArea) snapshot = next;
  applyLayout();
}

function onResize() {
  snapshot = makeSnapshot();
  resize();
  applyLayout();
  schedule();
}

function toDesign(event) {
  let px;
  let py;
  if (typeof event.canvasX === 'number' && typeof event.canvasY === 'number') {
    px = event.canvasX;
    py = event.canvasY;
  } else {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    px = (event.clientX - rect.left) * (canvas.width / rect.width);
    py = (event.clientY - rect.top) * (canvas.height / rect.height);
  }
  return {
    x: (px - ox) / scale,
    y: (py - oy) / scale,
  };
}

/* ---------- 初始化 ---------- */

snapshot = makeSnapshot();
resize();
loadGameFont();
preloadAudio();

for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  canvas.addEventListener(type, (event) => {
    if (type === 'pointerdown') unlockAudio();
    if (!visible || !active) return;
    const point = toDesign(event);
    if (!point) return;
    active.pointer(type, point, event.pointerId);
  }, { passive: false });
}

if (typeof dy !== 'undefined' && typeof dy.watchSafeArea === 'function') {
  const handle = dy.watchSafeArea(onSafeArea);
  if (handle && typeof handle.unsubscribe === 'function') {
    window.addEventListener('pagehide', () => handle.unsubscribe(), { once: true });
  }
} else if (typeof dy !== 'undefined' && typeof dy.onSafeAreaChange === 'function') {
  snapshot = makeSnapshot();
  dy.onSafeAreaChange(onSafeArea);
}

if (typeof dy !== 'undefined' && typeof dy.onWindowResize === 'function') {
  dy.onWindowResize(onResize);
} else {
  window.addEventListener('resize', onResize);
}

if (typeof dy !== 'undefined' && typeof dy.onLifecycleChange === 'function') {
  dy.onLifecycleChange(onLifecycle);
} else {
  onLifecycle({ type: 'init', visible: true, scene: 'feed' });
}

loadProgress(state).catch(() => {});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
  } else if (visible) {
    snapshot = makeSnapshot();
    resize();
    applyLayout();
    schedule();
  }
});

window.addEventListener('pagehide', () => {
  if (raf !== null) cancelAnimationFrame(raf);
  raf = null;
});

if (debugMode) {
  window.__TEN_DROPS__ = {
    state,
    restart: () => restartGame(state),
  };
}
