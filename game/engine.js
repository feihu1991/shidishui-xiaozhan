/* 经典十滴水规则：6×6 格子、10 滴水、水珠 1~4 级、满 4 爆裂、四向溅射。
 * 全部逻辑都在这一个文件里，坐标用“格子单位”，不依赖屏幕尺寸。
 */

export const SIZE = 6;
export const CELLS = SIZE * SIZE;
export const START_DROPS = 10;
export const FLIGHT_MS = 140;
export const PROJECTILE_DELAY_MS = 45;
export const PROJECTILE_SPEED = 7.2; // 格子 / 秒

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function weightedPick(weights, rng) {
  const total = weights.reduce((sum, w) => sum + w, 0);
  let roll = rng() * total;
  for (let i = 0; i < weights.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return i + 1;
  }
  return weights.length;
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/* 随机生成一盘绿水珠；等级越高，水珠越多，高等级水珠也越多。 */
export function generateBoard(level, rng = Math.random) {
  const board = new Array(CELLS).fill(0);
  const count = Math.min(30, Math.round(15 + Math.min(level - 1, 12) * 1.1));
  const t = clamp((level - 1) / 9, 0, 1);
  const weights = [
    0.45 - 0.19 * t,
    0.31,
    0.17 + 0.10 * t,
    0.07 + 0.09 * t,
  ];

  const indices = shuffle(Array.from({ length: CELLS }, (_, i) => i), rng);
  for (let i = 0; i < count; i += 1) {
    board[indices[i]] = weightedPick(weights, rng);
  }

  // 至少 2 颗 3/4 级水珠，让连锁有得玩
  let high = 0;
  for (const v of board) if (v >= 3) high += 1;
  const occupied = board
    .map((v, i) => (v > 0 ? i : -1))
    .filter((i) => i >= 0);
  while (high < 2 && occupied.length) {
    const idx = occupied[Math.floor(rng() * occupied.length)];
    if (board[idx] < 3) {
      board[idx] = 3;
      high += 1;
    }
  }

  // 4 级水珠不要一开始就太多
  const maxFour = Math.min(7, 1 + Math.floor(level / 2));
  let fours = board.filter((v) => v === 4).length;
  while (fours > maxFour && occupied.length) {
    const idx = occupied[Math.floor(rng() * occupied.length)];
    if (board[idx] === 4) {
      board[idx] = 3;
      fours -= 1;
    }
  }

  return board;
}

export function createGameState() {
  const state = {
    time: 0,
    board: new Array(CELLS).fill(0),
    cellBorn: new Array(CELLS).fill(0),
    cellPulse: new Array(CELLS).fill(-1e9),
    level: 1,
    nextLevel: null,
    drops: START_DROPS,
    bestLevel: 1,
    soundOn: true,
    gameOver: false,
    busy: false,
    moveActive: false,
    chainBursts: 0,
    pendingTap: null,
    pendingLevelAt: null,
    projectiles: [],
    effects: [],
    dropFlights: [],
    rewardFlights: [],
    banners: [],
    counterPulse: -1e9,
    archiveReady: false,
    dirty: false,
    sfx() {},
    vibrate() {},
    markChanged() {},
  };
  startLevel(state, 1);
  return state;
}

export function startLevel(state, level) {
  state.level = level;
  state.nextLevel = null;
  state.board = generateBoard(level);
  state.cellPulse.fill(-1e9);
  state.cellBorn.fill(0);
  for (let i = 0; i < CELLS; i += 1) {
    if (state.board[i] > 0) {
      const row = Math.floor(i / SIZE);
      const col = i % SIZE;
      state.cellBorn[i] = state.time + 80 + (row + col) * 24;
    }
  }
  state.chainBursts = 0;
  state.moveActive = false;
  state.pendingTap = null;
  state.pendingLevelAt = null;
  state.gameOver = false;
  state.busy = false;
  state.projectiles = [];
  state.effects = [];
  state.dropFlights = [];
  state.rewardFlights = [];
  state.markChanged?.();
}

export function restartGame(state) {
  state.level = 1;
  state.nextLevel = null;
  state.drops = START_DROPS;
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
  state.nextLevel = null;
  state.counterPulse = state.time;
  startLevel(state, 1);
  state.sfx?.('restart', {});
  state.sfx?.('levelStart', { level: 1 });
  state.markChanged?.();
}

function spawnRing(state, x, y, options = {}) {
  state.effects.push({
    kind: 'ring',
    x,
    y,
    r0: options.r0 ?? 0.18,
    r1: options.r1 ?? 0.8,
    t0: state.time + (options.delay ?? 0),
    life: options.life ?? 420,
    color: options.color ?? '#CFFFF0',
    width: options.width ?? 0.035,
  });
}

function spawnParticles(state, index, count, options = {}) {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  const colors = options.colors ?? ['#D6FFE8', '#9CFFC4', '#55E98B', '#22C96A', '#FFFFFF'];
  const power = options.power ?? 1;
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (1.1 + Math.random() * 3.6) * power;
    state.effects.push({
      kind: 'particle',
      x: col + 0.5,
      y: row + 0.5,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.7,
      g: 7.5,
      t0: state.time + Math.random() * 35,
      life: 420 + Math.random() * 420,
      size: 0.035 + Math.random() * 0.085,
      color: colors[Math.floor(Math.random() * colors.length)],
      shape: Math.random() < 0.3 ? 'spark' : 'drop',
    });
  }
  if (state.effects.length > 360) {
    state.effects.splice(0, state.effects.length - 360);
  }
}

function spawnBurstEffect(state, index) {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  const power = Math.min(2.2, 1 + state.chainBursts * 0.08);
  state.effects.push({
    kind: 'burst',
    cell: index,
    t0: state.time,
    life: 560,
    power,
  });
  spawnRing(state, col + 0.5, row + 0.5, {
    r0: 0.12,
    r1: 1.05,
    life: 480,
    color: '#D9FFF0',
    width: 0.045,
  });
  spawnParticles(state, index, 10 + Math.min(10, state.chainBursts * 2), { power });
}

function spawnImpactEffect(state, index) {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  state.effects.push({ kind: 'hit', cell: index, t0: state.time, life: 300 });
  spawnRing(state, col + 0.5, row + 0.5, {
    r0: 0.15,
    r1: 0.62,
    life: 320,
    color: '#B8FFE0',
    width: 0.028,
  });
  spawnParticles(state, index, 4, { power: 0.7, colors: ['#D9FFF0', '#8DFFB4', '#FFFFFF'] });
}

function startBurst(state, index) {
  state.board[index] = 0;
  state.chainBursts += 1;
  state.cellPulse[index] = state.time;
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  spawnBurstEffect(state, index);
  state.sfx?.('burst', { index, chain: state.chainBursts });
  state.vibrate?.(Math.min(18, 7 + state.chainBursts * 2));
  for (const [dr, dc] of DIRS) {
    state.projectiles.push({
      x: col + 0.5,
      y: row + 0.5,
      vx: dc,
      vy: dr,
      startAt: state.time + PROJECTILE_DELAY_MS,
      source: index,
    });
  }
}

function applyTap(state) {
  const pending = state.pendingTap;
  state.pendingTap = null;
  if (!pending) return;
  const index = pending.index;
  const value = state.board[index];
  if (value >= 4) {
    startBurst(state, index);
    return;
  }
  state.board[index] = value + 1;
  state.cellPulse[index] = state.time;
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  spawnRing(state, col + 0.5, row + 0.5, {
    r0: 0.15,
    r1: 0.72,
    life: 420,
    color: '#D6FFF0',
    width: 0.03,
  });
  state.sfx?.(value === 0 ? 'place' : 'level', { index, level: value + 1 });
}

function hitCell(state, index) {
  const value = state.board[index];
  if (value >= 4) {
    startBurst(state, index);
    return;
  }
  state.board[index] = value + 1;
  state.cellPulse[index] = state.time;
  spawnImpactEffect(state, index);
  state.sfx?.('hit', { index, level: value + 1, chain: state.chainBursts });
}

function updateProjectiles(state, dt) {
  const list = state.projectiles;
  state.projectiles = [];
  for (const p of list) {
    if (state.time < p.startAt) {
      state.projectiles.push(p);
      continue;
    }
    p.x += p.vx * PROJECTILE_SPEED * dt;
    p.y += p.vy * PROJECTILE_SPEED * dt;
    if (p.x < 0 || p.x >= SIZE || p.y < 0 || p.y >= SIZE) {
      state.effects.push({
        kind: 'edge',
        x: clamp(p.x, 0, SIZE),
        y: clamp(p.y, 0, SIZE),
        t0: state.time,
        life: 300,
      });
      continue;
    }
    const col = Math.floor(p.x);
    const row = Math.floor(p.y);
    const index = row * SIZE + col;
    if (state.board[index] > 0) {
      hitCell(state, index);
    } else {
      state.projectiles.push(p);
    }
  }
}

export function tapCell(state, index) {
  if (!Number.isInteger(index) || index < 0 || index >= CELLS) return false;
  if (state.gameOver || state.busy || state.pendingTap || state.pendingLevelAt) return false;
  if (state.drops <= 0) return false;
  state.busy = true;
  state.moveActive = true;
  state.chainBursts = 0;
  state.drops -= 1;
  state.counterPulse = state.time;
  state.pendingTap = { index, at: state.time + FLIGHT_MS };
  state.dropFlights.push({ cell: index, t0: state.time, t1: state.time + FLIGHT_MS });
  state.sfx?.('drop', { index, drops: state.drops });
  return true;
}

function finishMove(state) {
  state.moveActive = false;
  const chain = state.chainBursts;
  const reward = Math.floor(chain / 3);
  if (reward > 0) {
    state.drops += reward;
    state.counterPulse = state.time;
    state.sfx?.('reward', { chain, reward });
    for (let i = 0; i < reward; i += 1) {
      state.rewardFlights.push({
        t0: state.time + 60 + i * 100,
        t1: state.time + 540 + i * 130,
      });
    }
  }

  const cleared = state.board.every((v) => v === 0);
  if (cleared) {
    state.drops += 1;
    const next = state.level + 1;
    state.nextLevel = next;
    state.bestLevel = Math.max(state.bestLevel, next);
    state.pendingLevelAt = state.time + 1000;
    state.busy = true;
    state.chainBursts = 0;
    state.counterPulse = state.time;
    state.rewardFlights.push({
      t0: state.time + 60,
      t1: state.time + 560,
    });
    state.banners.push({
      kind: 'clear',
      text: '过关！',
      sub: reward > 0
        ? `+1 滴水 · 连爆 ×${chain} +${reward} 滴`
        : '+1 滴水 · 进入下一关',
      t0: state.time,
      life: 1450,
    });
    state.sfx?.('clear', { level: next });
    state.vibrate?.(18);
    state.markChanged?.();
    return;
  }

  if (reward > 0) {
    state.banners.push({
      kind: 'chain',
      text: `连爆 ×${chain}`,
      sub: `+${reward} 滴`,
      t0: state.time,
      life: 1350,
    });
  }

  state.chainBursts = 0;
  if (state.drops <= 0) {
    state.gameOver = true;
    state.busy = false;
    state.sfx?.('gameover', {});
    state.vibrate?.(24);
    state.markChanged?.();
    return;
  }
  state.busy = false;
  state.markChanged?.();
}

export function updateGame(state, dt) {
  const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.05);
  state.time += step * 1000;

  if (state.pendingLevelAt !== null && state.time >= state.pendingLevelAt) {
    const next = state.nextLevel ?? state.level;
    state.pendingLevelAt = null;
    startLevel(state, next);
    state.counterPulse = state.time;
    state.sfx?.('levelStart', { level: next });
  }

  if (state.pendingTap && state.time >= state.pendingTap.at) {
    applyTap(state);
  }

  if (state.projectiles.length > 0) {
    updateProjectiles(state, step);
  }

  state.effects = state.effects.filter((effect) => state.time - effect.t0 <= effect.life);
  state.dropFlights = state.dropFlights.filter((flight) => state.time <= flight.t1 + 30);
  state.rewardFlights = state.rewardFlights.filter((flight) => state.time <= flight.t1 + 160);
  state.banners = state.banners.filter((banner) => state.time - banner.t0 <= banner.life);

  if (state.moveActive && !state.pendingTap && state.projectiles.length === 0) {
    finishMove(state);
  }
}
