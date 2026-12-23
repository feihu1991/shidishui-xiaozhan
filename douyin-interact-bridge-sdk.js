/* 网页试玩用的 dy 模拟层。
 * 真正转成抖音小站互动内容时，CLI 会用官方 douyin-interact-bridge-sdk.js 替换它；
 * 业务代码只调用官方也提供的 dy.* 接口。
 */
(function () {
  'use strict';

  if (typeof window === 'undefined') return;
  if (window.dy && typeof window.dy.onLifecycleChange === 'function') return;

  const params = new URLSearchParams(window.location.search);
  const ARCHIVE_KEY = 'ten-drops-xiaozhan-web-preview-v1';
  let scene = params.get('scene') === 'detail' ? 'detail' : 'feed';
  let visible = document.visibilityState !== 'hidden';
  let btnVisible = true;
  let feedReadyCallback = null;
  let feedReadyFired = false;

  const lifecycleListeners = new Set();
  const safeAreaListeners = new Set();
  const resizeListeners = new Set();

  function safeAreaFor(nextScene) {
    const w = window.innerWidth || 390;
    const h = window.innerHeight || 844;
    if (nextScene === 'detail') {
      return {
        left: w * 0.08,
        top: h * 0.17,
        right: w * 0.88,
        bottom: h * 0.87,
        width: w * 0.80,
        height: h * 0.70,
      };
    }
    return {
      left: w * 0.08,
      top: h * 0.17,
      right: w * 0.78,
      bottom: h * 0.72,
      width: w * 0.70,
      height: h * 0.55,
    };
  }

  function snapshot() {
    return {
      safeArea: safeAreaFor(scene),
      avoidAreas: [],
      hasAvoidAreas: false,
    };
  }

  function emitLifecycle(event) {
    for (const listener of Array.from(lifecycleListeners)) {
      try { listener(event); } catch (error) { console.error(error); }
    }
  }

  function emitSafeArea(next) {
    for (const listener of Array.from(safeAreaListeners)) {
      try { listener(next); } catch (error) { console.error(error); }
    }
  }

  function setScene(next) {
    if (next !== 'feed' && next !== 'detail') return;
    if (scene === next) return;
    scene = next;
    updateChrome();
    emitSafeArea(snapshot());
    emitLifecycle({ type: 'scene', visible, scene });
  }

  let enterButton = null;
  let backButton = null;

  function applyStyles(element, styles) {
    Object.assign(element.style, styles);
  }

  function setupChrome() {
    if (document.getElementById('web-enter-detail')) return;

    enterButton = document.createElement('button');
    enterButton.id = 'web-enter-detail';
    enterButton.type = 'button';
    enterButton.textContent = '进入详情';
    enterButton.setAttribute('aria-label', '进入详情');
    applyStyles(enterButton, {
      position: 'fixed',
      left: '50%',
      bottom: 'calc(env(safe-area-inset-bottom, 0px) + 18px)',
      transform: 'translateX(-50%)',
      minWidth: '156px',
      height: '48px',
      padding: '0 28px',
      borderRadius: '999px',
      border: '1px solid rgba(255,255,255,0.30)',
      background: 'rgba(18,18,24,0.62)',
      color: '#FFFFFF',
      font: '600 16px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
      letterSpacing: '0.04em',
      backdropFilter: 'blur(10px)',
      WebkitBackdropFilter: 'blur(10px)',
      boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
      zIndex: '10',
      cursor: 'pointer',
    });
    enterButton.addEventListener('click', () => setScene('detail'));
    document.body.appendChild(enterButton);

    backButton = document.createElement('button');
    backButton.id = 'web-back-feed';
    backButton.type = 'button';
    backButton.textContent = '← 返回推荐流';
    backButton.setAttribute('aria-label', '返回推荐流');
    applyStyles(backButton, {
      position: 'fixed',
      left: '12px',
      top: 'calc(env(safe-area-inset-top, 0px) + 12px)',
      height: '36px',
      padding: '0 14px',
      borderRadius: '999px',
      border: '1px solid rgba(255,255,255,0.32)',
      background: 'rgba(18,18,24,0.42)',
      color: '#FFFFFF',
      font: '500 14px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
      backdropFilter: 'blur(8px)',
      WebkitBackdropFilter: 'blur(8px)',
      zIndex: '10',
      cursor: 'pointer',
    });
    backButton.addEventListener('click', () => setScene('feed'));
    document.body.appendChild(backButton);
    updateChrome();
  }

  function updateChrome() {
    if (enterButton) enterButton.style.display = scene === 'feed' && btnVisible ? '' : 'none';
    if (backButton) backButton.style.display = scene === 'detail' ? '' : 'none';
  }

  window.dy = {
    deferFeedReady() {
      return function notifyReady() {
        if (feedReadyFired) return;
        feedReadyFired = true;
        if (typeof feedReadyCallback === 'function') feedReadyCallback();
      };
    },
    onLifecycleChange(listener) {
      if (typeof listener !== 'function') return;
      lifecycleListeners.add(listener);
      listener({ type: 'init', visible, scene });
    },
    offLifecycleChange(listener) {
      lifecycleListeners.delete(listener);
    },
    getSafeArea() {
      return snapshot();
    },
    onSafeAreaChange(listener) {
      if (typeof listener === 'function') safeAreaListeners.add(listener);
    },
    offSafeAreaChange(listener) {
      safeAreaListeners.delete(listener);
    },
    watchSafeArea(listener) {
      if (typeof listener !== 'function') return { unsubscribe() {} };
      safeAreaListeners.add(listener);
      listener(snapshot());
      return {
        unsubscribe() {
          safeAreaListeners.delete(listener);
        },
      };
    },
    refreshSafeArea() {
      emitSafeArea(snapshot());
    },
    onWindowResize(listener) {
      if (typeof listener === 'function') resizeListeners.add(listener);
    },
    offWindowResize(listener) {
      resizeListeners.delete(listener);
    },
    vibrateShort() {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(8); } catch (error) { /* 忽略 */ }
      }
    },
    setBtnVisibility(show) {
      btnVisible = Boolean(show);
      updateChrome();
      return Promise.resolve();
    },
    loadArchive() {
      return new Promise((resolve) => {
        try {
          const archive = window.localStorage.getItem(ARCHIVE_KEY);
          if (archive === null) resolve({ ok: true, exist: false });
          else resolve({ ok: true, exist: true, archive });
        } catch (error) {
          resolve({ ok: false });
        }
      });
    },
    saveArchive(text) {
      return new Promise((resolve) => {
        try {
          window.localStorage.setItem(ARCHIVE_KEY, String(text));
          resolve({ ok: true });
        } catch (error) {
          resolve({ ok: false });
        }
      });
    },
  };

  // 这个回调只用于让业务知道模拟层已经就绪（业务没有依赖它）。
  feedReadyCallback = null;

  window.addEventListener('resize', () => {
    const next = snapshot();
    emitSafeArea(next);
    for (const listener of Array.from(resizeListeners)) {
      try { listener({ windowWidth: window.innerWidth, windowHeight: window.innerHeight }); }
      catch (error) { console.error(error); }
    }
  });

  document.addEventListener('visibilitychange', () => {
    visible = document.visibilityState !== 'hidden';
    if (visible) {
      emitSafeArea(snapshot());
      emitLifecycle({ type: 'show', visible, scene, showOptions: {} });
    } else {
      emitLifecycle({ type: 'hide', visible, scene });
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupChrome, { once: true });
  } else {
    setupChrome();
  }
})();
