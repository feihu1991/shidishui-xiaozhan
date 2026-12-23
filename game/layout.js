/* 竖屏 720×1560 的布局：顶部标题、关卡和水滴计数，中间 6×6 棋盘，底部提示与按钮。 */

export const W = 720;
export const H = 1560;
export const COLS = 6;
export const ROWS = 6;
export const HEADER_H = 200;

export function pointInRect(point, rect) {
  if (!point || !rect) return false;
  return point.x >= rect.left && point.x <= rect.right
    && point.y >= rect.top && point.y <= rect.bottom;
}

export function computeLayout(box, mode) {
  const header = {
    left: box.left,
    top: box.top,
    right: box.right,
    bottom: box.top + HEADER_H,
  };

  const width = box.right - box.left;
  const minBottom = mode === 'feed' ? 150 : 190;
  const boardTop = box.top + HEADER_H;
  const availableHeight = box.bottom - boardTop - minBottom;
  const boardSize = Math.max(250, Math.min(width, availableHeight));
  const boardLeft = box.left + (width - boardSize) / 2;
  const board = {
    left: boardLeft,
    top: boardTop,
    right: boardLeft + boardSize,
    bottom: boardTop + boardSize,
  };

  const pad = 10;
  const grid = {
    left: board.left + pad,
    top: board.top + pad,
    right: board.right - pad,
    bottom: board.bottom - pad,
    cols: COLS,
    rows: ROWS,
  };
  grid.cellW = (grid.right - grid.left) / COLS;
  grid.cellH = (grid.bottom - grid.top) / ROWS;

  const drop = {
    cx: box.right - 76,
    top: box.top + 4,
    width: 128,
    height: 182,
  };

  const sound = {
    left: box.left,
    top: box.bottom - 88,
    right: box.left + 88,
    bottom: box.bottom,
  };

  const restart = mode === 'detail'
    ? {
      left: box.right - 156,
      top: box.bottom - 88,
      right: box.right,
      bottom: box.bottom,
    }
    : null;

  const hint = {
    left: box.left,
    top: board.bottom + 16,
    right: box.right,
    bottom: box.bottom - 96,
  };

  const cx = (board.left + board.right) / 2;
  const cy = (board.top + board.bottom) / 2;
  const buttonWidth = Math.min(320, board.right - board.left - 96);
  const gameOverButton = {
    left: cx - buttonWidth / 2,
    top: cy + 86,
    right: cx + buttonWidth / 2,
    bottom: cy + 86 + 96,
  };

  return {
    mode,
    box,
    header,
    board,
    grid,
    drop,
    sound,
    restart,
    hint,
    gameOverButton,
  };
}

export function cellIndexAt(layout, point) {
  const { grid } = layout;
  if (point.x < grid.left || point.y < grid.top || point.x >= grid.right || point.y >= grid.bottom) {
    return -1;
  }
  const col = Math.floor((point.x - grid.left) / grid.cellW);
  const row = Math.floor((point.y - grid.top) / grid.cellH);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return -1;
  return row * COLS + col;
}

export function cellCenter(layout, index) {
  const row = Math.floor(index / COLS);
  const col = index % COLS;
  return {
    x: layout.grid.left + (col + 0.5) * layout.grid.cellW,
    y: layout.grid.top + (row + 0.5) * layout.grid.cellH,
  };
}
