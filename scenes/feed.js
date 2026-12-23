/* 推荐流：独立单击加水，点一下右边的大水滴就会飞出一滴。 */

import { computeLayout, cellIndexAt, pointInRect } from '../game/layout.js';
import { tapCell } from '../game/engine.js';
import { renderGame } from '../game/render.js';
import { unlockAudio, playSfx } from '../game/audio.js';

export function createFeed(state) {
  let app = null;
  let layout = null;
  let press = null;

  function applyLayout(next) {
    app = next;
    layout = computeLayout(next.box, 'feed');
    press = null;
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    if (state.soundOn) {
      unlockAudio();
      playSfx('click');
    }
    state.markChanged?.();
  }

  function pointer(type, p, id) {
    if (!app || !layout || !p) return false;

    if (type === 'pointerdown') {
      unlockAudio();
      if (press) return false;
      press = {
        id,
        x: p.x,
        y: p.y,
        t: performance.now(),
        sound: pointInRect(p, layout.sound),
      };
      return false;
    }

    if (!press || press.id !== id) return false;

    if (type === 'pointermove') {
      if (Math.hypot(p.x - press.x, p.y - press.y) > 18) press = null;
      return false;
    }
    if (type === 'pointercancel') {
      press = null;
      return false;
    }
    if (type !== 'pointerup') return false;

    const current = press;
    press = null;
    if (Math.hypot(p.x - current.x, p.y - current.y) > 18) return false;
    if (performance.now() - current.t > 450) return false;

    if (current.sound) {
      if (!pointInRect(p, layout.sound)) return false;
      toggleSound();
      return true;
    }

    if (state.gameOver) return false;
    const index = cellIndexAt(layout, p);
    if (index < 0) return false;
    return tapCell(state, index);
  }

  function render(ctx, now) {
    if (layout) renderGame(ctx, layout, state, now);
  }

  return {
    applyLayout,
    pointer,
    render,
    playable: () => Boolean(layout),
    unmount() {
      press = null;
    },
  };
}
