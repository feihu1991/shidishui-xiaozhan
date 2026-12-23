/* 详情页：完整玩法，点击格子加水；支持重开和失败后的再来一局。 */

import { computeLayout, cellIndexAt, pointInRect } from '../game/layout.js';
import { tapCell, restartGame } from '../game/engine.js';
import { renderGame } from '../game/render.js';
import { unlockAudio, playSfx } from '../game/audio.js';

export function createDetail(state) {
  let app = null;
  let layout = null;

  function applyLayout(next) {
    app = next;
    layout = computeLayout(next.box, 'detail');
  }

  function toggleSound() {
    state.soundOn = !state.soundOn;
    if (state.soundOn) {
      unlockAudio();
      playSfx('click');
    }
    state.markChanged?.();
  }

  function pointer(type, p) {
    if (!app || !layout || !p || type !== 'pointerdown') return false;
    unlockAudio();

    if (pointInRect(p, layout.sound)) {
      toggleSound();
      return true;
    }
    if (layout.restart && pointInRect(p, layout.restart)) {
      restartGame(state);
      return true;
    }
    if (state.gameOver) {
      if (pointInRect(p, layout.gameOverButton)) {
        restartGame(state);
        return true;
      }
      return false;
    }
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
    unmount() {},
  };
}
