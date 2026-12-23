import {
  createGameState, updateGame, tapCell, generateBoard, restartGame,
  CELLS, START_DROPS,
} from '../game/engine.js';

function prep(state, board, drops = 10) {
  state.board = board.slice();
  state.cellBorn.fill(0);
  state.cellPulse.fill(-1e9);
  state.level = 1;
  state.nextLevel = null;
  state.drops = drops;
  state.gameOver = false;
  state.busy = false;
  state.moveActive = false;
  state.chainBursts = 0;
  state.pendingTap = null;
  state.pendingLevelAt = null;
  state.projectiles = [];
  state.effects = [];
  state.dropFlights = [];
  state.rewardFlights = [];
  state.banners = [];
  state.time = 0;
  state.bestLevel = 1;
}

function advance(state, ms) {
  const step = 16;
  let left = ms;
  while (left > 0) {
    const slice = Math.min(step, left);
    updateGame(state, slice / 1000);
    left -= slice;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// 1) 飞溅穿过空格，命中该方向最近的水珠
{
  const state = createGameState();
  const board = new Array(CELLS).fill(0);
  board[14] = 4; // 第 3 行第 3 列
  board[8] = 3;
  board[20] = 1;
  board[15] = 1;
  prep(state, board);
  assert(tapCell(state, 14), 'tap should be accepted');
  advance(state, 3000);
  assert(state.board[14] === 0, 'source should burst');
  assert(state.board[8] === 4, 'up splash should hit nearest droplet');
  assert(state.board[20] === 2, 'down splash should hit nearest droplet');
  assert(state.board[15] === 2, 'right splash should hit nearest droplet');
}

// 2) 连锁 2 次 + 清盘
{
  const state = createGameState();
  const board = new Array(CELLS).fill(0);
  board[0] = 4;
  board[3] = 4;
  prep(state, board);
  tapCell(state, 0);
  advance(state, 5000);
  assert(state.level === 2, 'should advance to level 2');
  assert(state.bestLevel === 2, 'best level should update');
  assert(state.drops === 10, 'one drop used, one gained on clear');
  assert(state.board.some((v) => v > 0), 'new board should have droplets');
  assert(state.gameOver === false, 'should not be game over');
}

// 3) 连爆 3 次额外奖励 1 滴
{
  const state = createGameState();
  const board = new Array(CELLS).fill(0);
  board[0] = 4;
  board[2] = 4;
  board[4] = 4;
  prep(state, board);
  tapCell(state, 0);
  advance(state, 5000);
  assert(state.drops === 11, 'chain 3 plus clear should leave 11 drops');
}

// 4) 空格可以加水
{
  const state = createGameState();
  const board = new Array(CELLS).fill(0);
  board[0] = 1;
  prep(state, board);
  assert(tapCell(state, 1), 'empty cell tap should be accepted');
  advance(state, 1000);
  assert(state.board[1] === 1, 'empty cell should become level 1');
  assert(state.drops === 9, 'drops should decrease by one');
}

// 5) 水用完、棋盘未空 → 失败
{
  const state = createGameState();
  const board = new Array(CELLS).fill(0);
  board[0] = 1;
  prep(state, board, 1);
  tapCell(state, 0);
  advance(state, 1000);
  assert(state.gameOver === true, 'should be game over');
  assert(state.board[0] === 2, 'cell should be level 2');
}

// 6) 爆裂动画期间拒绝点击
{
  const state = createGameState();
  const board = new Array(CELLS).fill(0);
  board[0] = 4;
  board[2] = 4;
  board[4] = 4;
  prep(state, board, 5);
  assert(tapCell(state, 0), 'first tap');
  assert(state.busy === true, 'busy during chain');
  assert(tapCell(state, 4) === false, 'second tap must be rejected');
  assert(state.drops === 4, 'rejected tap must not consume a drop');
}

// 7) 重开
{
  const state = createGameState();
  const board = new Array(CELLS).fill(0);
  board[0] = 1;
  prep(state, board, 1);
  tapCell(state, 0);
  advance(state, 1000);
  assert(state.gameOver, 'should be game over first');
  restartGame(state);
  assert(state.level === 1 && state.drops === START_DROPS, 'restart should reset');
  assert(state.gameOver === false, 'restart should clear game over');
  assert(state.board.some((v) => v > 0), 'restart board should not be empty');
}

// 8) 关卡生成器
for (const level of [1, 2, 5, 10, 20]) {
  for (let i = 0; i < 30; i += 1) {
    const board = generateBoard(level);
    assert(board.length === 36, 'board length');
    assert(board.every((v) => v >= 0 && v <= 4), 'values should be 0..4');
    assert(board.filter((v) => v >= 3).length >= 2, 'at least 2 high droplets');
  }
}

console.log('engine tests passed');
