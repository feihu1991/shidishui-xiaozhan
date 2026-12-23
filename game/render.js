/* 十滴水的画面与动画：经典绿水珠、玻璃棋盘、落水、溅射、连爆与过关。 */

import {
  W, H, COLS, ROWS, cellCenter,
} from './layout.js';

const TAU = Math.PI * 2;
const DEFAULT_FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
let customFonts = { regular: '', bold: '' };

export function setFontFamilies(families) {
  customFonts = {
    regular: families?.regular || '',
    bold: families?.bold || '',
  };
}

function font(weight, size) {
  if (customFonts.regular || customFonts.bold) {
    if (weight >= 600 && customFonts.bold) {
      return `700 ${size}px "${customFonts.bold}", ${DEFAULT_FONT}`;
    }
    const family = customFonts.regular || customFonts.bold;
    return `400 ${size}px "${family}", ${DEFAULT_FONT}`;
  }
  return `${weight} ${size}px ${DEFAULT_FONT}`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rgba(hex, alpha) {
  if (typeof hex !== 'string' || hex[0] !== '#') return hex;
  let h = hex.slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

function drawStar(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * TAU;
    const r = i % 2 === 0 ? size : size * 0.32;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/* ---------- 调色板 ---------- */

const PALETTES = [
  {
    bg: ['#EDFBFF', '#C3F2F6', '#8BDDEB'],
    fill: ['#F6FFFF', '#D3F1F7'],
    frame: ['#3A99A9', '#1C6375'],
    frameEdge: '#124C5C',
    text: '#0A5665',
    textSoft: '#1D7482',
    ray: '#FFFFFF',
    tileShadow: 'rgba(8, 80, 92, 0.16)',
  },
  {
    bg: ['#EFFFF7', '#C4F5E8', '#90E3D7'],
    fill: ['#F7FFFC', '#D6F6EF'],
    frame: ['#389D8E', '#1F6C62'],
    frameEdge: '#15574E',
    text: '#0A5B52',
    textSoft: '#1C786B',
    ray: '#FFFFFF',
    tileShadow: 'rgba(6, 80, 62, 0.16)',
  },
  {
    bg: ['#EFF8FF', '#C8E8FF', '#9BD2F8'],
    fill: ['#F8FCFF', '#DCEFFB'],
    frame: ['#3B81AF', '#1D587F'],
    frameEdge: '#164664',
    text: '#0B4C6E',
    textSoft: '#1C6A8D',
    ray: '#FFFFFF',
    tileShadow: 'rgba(6, 58, 90, 0.16)',
  },
];

function paletteIndexFor(state) {
  const n = PALETTES.length;
  return ((Math.max(1, state.level) - 1) % n + n) % n;
}

/* ---------- 背景 ---------- */

const AIR_BUBBLES = (() => {
  let seed = 0x7A11CE;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
 return Array.from({ length: 11 }, () => ({
    x: rnd() * W,
    y: rnd() * H,
    size: 16 + rnd() * 64,
    speed: 8 + rnd() * 22,
    phase: rnd() * TAU,
    alpha: 0.18 + rnd() * 0.24,
  }));
})();

const SPARKLES = (() => {
  let seed = 0xC0FFEE;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 22 }, () => ({
    x: rnd() * W,
    y: rnd() * H,
    size: 3 + rnd() * 6,
    phase: rnd() * TAU,
    alpha: 0.18 + rnd() * 0.25,
  }));
})();

const bubbleSprites = new Map();

function getBubbleSprite(size) {
  const q = Math.round(size / 4) * 4;
  const key = String(q);
  if (bubbleSprites.has(key)) return bubbleSprites.get(key);
  const r = q / 2;
  const margin = q * 0.35;
  const total = q + margin * 2;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(total * scale);
  canvas.height = Math.ceil(total * scale);
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  g.translate(margin + r, margin + r);
  const grad = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.82, 'rgba(200,245,255,0.08)');
  grad.addColorStop(1, 'rgba(255,255,255,0.32)');
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fillStyle = grad;
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = Math.max(1, r * 0.045);
  g.stroke();
  g.beginPath();
  g.arc(-r * 0.28, -r * 0.32, r * 0.17, 0, TAU);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fill();
  const sprite = { canvas, size: total, half: total / 2 };
  bubbleSprites.set(key, sprite);
  return sprite;
}

function drawBackground(ctx, palette, now) {
  const gradient = ctx.createLinearGradient(0, 0, 0, H);
  gradient.addColorStop(0, palette.bg[0]);
  gradient.addColorStop(0.55, palette.bg[1]);
  gradient.addColorStop(1, palette.bg[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  const t = now / 1000;
  ctx.save();
  for (let i = 0; i < 3; i += 1) {
    const x = ((i * 0.34 + 0.05 + Math.sin(t * 0.06 + i) * 0.04) % 1.2) * W;
    const grad = ctx.createLinearGradient(x - 180, 0, x + 220, H);
    grad.addColorStop(0, rgba(palette.ray, 0));
    grad.addColorStop(0.5, rgba(palette.ray, 0.22 - i * 0.04));
    grad.addColorStop(1, rgba(palette.ray, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 170, 0);
    ctx.lineTo(x - 180, H);
    ctx.lineTo(x - 350, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  for (const b of AIR_BUBBLES) {
    let y = (b.y - t * b.speed) % (H + 240);
    if (y < -200) y += H + 240;
    const x = b.x + Math.sin(t * 0.3 + b.phase) * 22;
    const sprite = getBubbleSprite(b.size);
    ctx.globalAlpha = b.alpha;
    ctx.drawImage(sprite.canvas, x - sprite.half, y - sprite.half, sprite.size, sprite.size);
  }
  ctx.restore();

  ctx.save();
  for (const s of SPARKLES) {
    const tw = 0.55 + 0.45 * Math.sin(t * 0.8 + s.phase);
    ctx.globalAlpha = s.alpha * tw;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x - s.size, s.y);
    ctx.lineTo(s.x + s.size, s.y);
    ctx.moveTo(s.x, s.y - s.size);
    ctx.lineTo(s.x, s.y + s.size);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.89);
  ctx.bezierCurveTo(W * 0.28, H * 0.85, W * 0.7, H * 0.93, W, H * 0.86);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* ---------- 水滴形状 ---------- */

function dropPath(ctx, cx, top, width, height) {
  const r = width / 2;
  const cy = top + height - r;
  const neck = top + (cy - top) * 0.50;
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.bezierCurveTo(cx + r * 0.30, neck, cx + r, cy - r * 0.72, cx + r, cy);
  ctx.arc(cx, cy, r, 0, Math.PI, false);
  ctx.bezierCurveTo(cx - r, cy - r * 0.72, cx - r * 0.30, neck, cx, top);
  ctx.closePath();
}

function paintBigDrop(ctx, layout, state, palette, now) {
  const { cx, top, width, height } = layout.drop;
  const cy = top + height * 0.66;
  const age = now - state.counterPulse;
  let scale = 1;
  if (age >= 0 && age < 560) {
    const p = age / 560;
    scale = 1 + 0.13 * Math.sin(p * Math.PI * 3) * (1 - p);
  }
  const dead = state.drops <= 0;
  const baseColors = dead
    ? { light: '#E8F1ED', base: '#A9C3B7', dark: '#6E8C7E', rim: '#4F6D60' }
    : { light: '#D6FFE1', base: '#42D877', dark: '#0C9D4C', rim: '#056637' };

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);

  const glow = ctx.createRadialGradient(cx, top + height * 0.58, 4, cx, top + height * 0.58, height * 0.7);
  glow.addColorStop(0, dead ? 'rgba(180,200,190,0.22)' : 'rgba(110,255,160,0.34)');
  glow.addColorStop(1, 'rgba(110,255,160,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(cx, top + height * 0.58, height * 0.64, height * 0.62, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.shadowColor = 'rgba(4, 80, 48, 0.34)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 14;
  dropPath(ctx, cx, top, width, height);
  const body = ctx.createLinearGradient(0, top, 0, top + height);
  body.addColorStop(0, baseColors.light);
  body.addColorStop(0.42, baseColors.base);
  body.addColorStop(0.82, baseColors.dark);
  body.addColorStop(1, baseColors.rim);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.restore();

  ctx.save();
  dropPath(ctx, cx, top, width, height);
  ctx.clip();
  const shine = ctx.createRadialGradient(
    cx - width * 0.18, top + height * 0.28, 4,
    cx, top + height * 0.5, height * 0.8,
  );
  shine.addColorStop(0, 'rgba(255,255,255,0.75)');
  shine.addColorStop(0.35, 'rgba(255,255,255,0.10)');
  shine.addColorStop(1, 'rgba(0,70,30,0.25)');
  ctx.fillStyle = shine;
  ctx.fillRect(cx - width, top - 10, width * 2, height + 20);
  ctx.beginPath();
  ctx.ellipse(cx - width * 0.23, top + height * 0.47, width * 0.18, width * 0.32, -0.5, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  ctx.fill();
  ctx.restore();

  dropPath(ctx, cx, top, width, height);
  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = font(800, state.drops > 99 ? 60 : 76);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,70,40,0.5)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.fillText(String(state.drops), cx, cy + 2);
  ctx.restore();

  ctx.restore();
}

/* ---------- 顶部 ---------- */

function paintHeader(ctx, layout, state, palette) {
  const { box } = layout;
  ctx.save();
  const titleGradient = ctx.createLinearGradient(0, box.top, 0, box.top + 90);
  titleGradient.addColorStop(0, palette.text);
  titleGradient.addColorStop(1, '#063D49');
  ctx.font = font(800, 84);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = titleGradient;
  ctx.shadowColor = 'rgba(255,255,255,0.72)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 2;
  ctx.fillText('十滴水', box.left, box.top + 2, box.right - box.left - 150);
  ctx.restore();

  const shownLevel = state.pendingLevelAt !== null && state.nextLevel
    ? state.nextLevel
    : state.level;
  const levelText = `第 ${shownLevel} 关`;
  ctx.save();
  ctx.font = font(700, 25);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const levelWidth = ctx.measureText(levelText).width + 44;
  roundRectPath(ctx, box.left, box.top + 106, levelWidth, 46, 23);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = palette.text;
  ctx.fillText(levelText, box.left + 22, box.top + 130);

  ctx.font = font(500, 22);
  ctx.fillStyle = rgba(palette.text, 0.62);
  ctx.fillText(`最高 第 ${state.bestLevel} 关`, box.left + levelWidth + 18, box.top + 130);
  ctx.restore();

  paintBigDrop(ctx, layout, state, palette, state.time);
}

/* ---------- 棋盘 ---------- */

const BLOB_RADII = [0, 0.25, 0.33, 0.41, 0.48];
const BLOB_STYLES = [
  null,
  { light: '#E2FFEA', base: '#8CF29E', dark: '#1FAE4F', rim: '#0D7F3B' },
  { light: '#D2FFE0', base: '#63E988', dark: '#18B057', rim: '#0A8641' },
  { light: '#C4FFDA', base: '#3DE07A', dark: '#0F9F4B', rim: '#087B39' },
  { light: '#C8FFE2', base: '#21D674', dark: '#078D4C', rim: '#045F33' },
];

const blobSprites = new Map();

function blobPath(g, r) {
  g.beginPath();
  g.moveTo(0, -r * 1.02);
  g.bezierCurveTo(r * 0.28, -r * 0.72, r * 0.98, -r * 0.48, r * 0.98, r * 0.02);
  g.bezierCurveTo(r * 0.98, r * 0.68, r * 0.5, r * 1.02, 0, r * 1.02);
  g.bezierCurveTo(-r * 0.56, r * 1.02, -r * 0.98, r * 0.68, -r * 0.98, 0);
  g.bezierCurveTo(-r * 0.98, -r * 0.5, -r * 0.30, -r * 0.78, 0, -r * 1.02);
  g.closePath();
}

function getBlobSprite(level, radius) {
  const q = Math.round(radius * 2) / 2;
  const key = `${level}|${q}`;
  if (blobSprites.has(key)) return blobSprites.get(key);
  const style = BLOB_STYLES[level];
  const margin = q * 0.36 + 4;
  const size = q * 2 + margin * 2;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(size * scale);
  canvas.height = Math.ceil(size * scale);
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  g.translate(margin + q, margin + q);

  const shadow = g.createRadialGradient(0, q * 0.22, q * 0.1, 0, q * 0.22, q * 1.28);
  shadow.addColorStop(0, 'rgba(40,90,55,0.25)');
  shadow.addColorStop(0.65, 'rgba(40,90,55,0.10)');
  shadow.addColorStop(1, 'rgba(40,90,55,0)');
  g.beginPath();
  g.arc(0, q * 0.22, q * 1.28, 0, TAU);
  g.fillStyle = shadow;
  g.fill();

  const body = g.createRadialGradient(-q * 0.35, -q * 0.42, q * 0.05, 0, 0, q * 1.06);
  body.addColorStop(0, '#FFFFFF');
  body.addColorStop(0.16, style.light);
  body.addColorStop(0.56, style.base);
  body.addColorStop(0.90, style.dark);
  body.addColorStop(1, style.rim);
  blobPath(g, q);
  g.fillStyle = body;
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.68)';
  g.lineWidth = Math.max(1.4, q * 0.035);
  g.stroke();

  g.save();
  g.translate(-q * 0.30, -q * 0.38);
  g.rotate(-0.6);
  const hl = g.createRadialGradient(0, 0, 0, 0, 0, q * 0.32);
  hl.addColorStop(0, 'rgba(255,255,255,0.95)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.beginPath();
  g.ellipse(0, 0, q * 0.32, q * 0.17, 0, 0, TAU);
  g.fillStyle = hl;
  g.fill();
  g.restore();

  g.beginPath();
  g.ellipse(q * 0.30, q * 0.34, q * 0.16, q * 0.10, 0.6, 0, TAU);
  g.fillStyle = 'rgba(255,255,255,0.32)';
  g.fill();

  const bubbles = Math.min(3, level);
  for (let i = 0; i < bubbles; i += 1) {
    const angle = (i / bubbles) * TAU + 0.7;
    const bx = Math.cos(angle) * q * 0.42;
    const by = Math.sin(angle) * q * 0.36 + q * 0.12;
    const br = q * (0.07 + (i % 2) * 0.035);
    g.beginPath();
    g.arc(bx, by, br, 0, TAU);
    g.fillStyle = 'rgba(255,255,255,0.30)';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.45)';
    g.lineWidth = Math.max(0.8, q * 0.015);
    g.stroke();
  }

  if (level === 4) {
    drawStar(g, q * 0.62, -q * 0.60, q * 0.20, 'rgba(255,255,255,0.9)');
  }

  const sprite = { canvas, size, half: size / 2, radius: q };
  blobSprites.set(key, sprite);
  return sprite;
}

const BOARD_PAD = 40;
const boardCache = new Map();

function drawBoardBase(g, size, palette) {
  g.save();
  g.shadowColor = 'rgba(8, 54, 68, 0.28)';
  g.shadowBlur = 26;
  g.shadowOffsetY = 14;
  roundRectPath(g, 0, 0, size, size, 32);
  const frame = g.createLinearGradient(0, 0, 0, size);
  frame.addColorStop(0, palette.frame[0]);
  frame.addColorStop(1, palette.frame[1]);
  g.fillStyle = frame;
  g.fill();
  g.restore();

  roundRectPath(g, 4, 4, size - 8, size - 8, 29);
  g.strokeStyle = rgba('#FFFFFF', 0.30);
  g.lineWidth = 2;
  g.stroke();
  roundRectPath(g, 0, 0, size, size, 32);
  g.strokeStyle = palette.frameEdge;
  g.lineWidth = 2.5;
  g.stroke();

  g.save();
  g.globalAlpha = 0.22;
  const sheen = g.createLinearGradient(0, 0, 0, size * 0.36);
  sheen.addColorStop(0, '#FFFFFF');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  roundRectPath(g, 6, 5, size - 12, size * 0.32, 26);
  g.fillStyle = sheen;
  g.fill();
  g.restore();

  const pad = 10;
  const gridLeft = pad;
  const gridTop = pad;
  const cellW = (size - pad * 2) / COLS;
  const cellH = (size - pad * 2) / ROWS;
  const cell = Math.min(cellW, cellH);
  const gap = Math.max(2.5, cell * 0.035);
  const radius = Math.max(8, cell * 0.15);
  const tileGradient = g.createLinearGradient(0, gridTop, 0, gridTop + cellH * ROWS);
  tileGradient.addColorStop(0, palette.fill[0]);
  tileGradient.addColorStop(1, palette.fill[1]);

  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const tx = gridLeft + col * cellW + gap;
      const ty = gridTop + row * cellH + gap;
      g.save();
      g.shadowColor = palette.tileShadow;
      g.shadowBlur = 8;
      g.shadowOffsetY = 3;
      roundRectPath(g, tx, ty, cellW - gap * 2, cellH - gap * 2, radius);
      g.fillStyle = tileGradient;
      g.fill();
      g.restore();
      roundRectPath(g, tx, ty, cellW - gap * 2, cellH - gap * 2, radius);
      g.strokeStyle = 'rgba(255,255,255,0.82)';
      g.lineWidth = 1.6;
      g.stroke();
    }
  }
}

function getBoardCache(layout, palette, paletteIndex) {
  const size = Math.round(layout.board.right - layout.board.left);
  const key = `${paletteIndex}|${size}`;
  const cached = boardCache.get(key);
  if (cached) return cached;
  const scale = 2;
  const total = size + BOARD_PAD * 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(total * scale);
  canvas.height = Math.ceil(total * scale);
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  g.translate(BOARD_PAD, BOARD_PAD);
  drawBoardBase(g, size, palette);
  const entry = { canvas, total };
  boardCache.set(key, entry);
  return entry;
}

function paintBoardBase(ctx, layout, palette, paletteIndex) {
  const cache = getBoardCache(layout, palette, paletteIndex);
  const { board } = layout;
  const size = board.right - board.left;
  const drawSize = size + BOARD_PAD * 2;
  ctx.drawImage(cache.canvas, board.left - BOARD_PAD, board.top - BOARD_PAD,
    drawSize, drawSize);
}

function paintTileOverlays(ctx, layout, state, now) {
  const { grid } = layout;
  const size = Math.min(grid.cellW, grid.cellH);
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const index = row * COLS + col;
      const x = grid.left + col * grid.cellW;
      const y = grid.top + row * grid.cellH;
      const gap = Math.max(2.5, size * 0.035);
      const w = grid.cellW - gap * 2;
      const h = grid.cellH - gap * 2;
      const radius = Math.max(8, size * 0.15);
      const tx = x + gap;
      const ty = y + gap;

      const pulseAge = now - state.cellPulse[index];
      if (pulseAge >= 0 && pulseAge < 420) {
        const p = pulseAge / 420;
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.26;
        roundRectPath(ctx, tx, ty, w, h, radius);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.restore();
      }

      if (state.board[index] === 0) {
        const cx = x + grid.cellW / 2;
        const cy = y + grid.cellH / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, size * 0.29, 0, TAU);
        ctx.fillStyle = 'rgba(19,92,108,0.055)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.62)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }

      if (state.pendingTap && state.pendingTap.index === index) {
        const cx = x + grid.cellW / 2;
        const cy = y + grid.cellH / 2;
        const pulse = 0.65 + 0.35 * Math.sin(now / 150);
        ctx.save();
        ctx.strokeStyle = rgba('#FFFFFF', 0.55 + pulse * 0.3);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, size * (0.33 + 0.06 * pulse), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}

function paintBlobs(ctx, layout, state, palette, now) {
  const { grid } = layout;
  const size = Math.min(grid.cellW, grid.cellH);
  for (let index = 0; index < state.board.length; index += 1) {
    const level = state.board[index];
    if (level <= 0) continue;
    const born = state.cellBorn[index];
    if (born > 0 && now < born) continue;
    const center = cellCenter(layout, index);
    const radius = size * BLOB_RADII[level];
    const sprite = getBlobSprite(level, radius);

    let scale = 1;
    if (born > 0) {
      const spawn = clamp((now - born) / 420, 0, 1);
      if (spawn < 1) scale *= easeOutBack(spawn);
    }
    const phase = index * 1.37;
    scale *= 1 + 0.015 * Math.sin(now * 0.0018 + phase);
    if (level >= 4) scale *= 1 + 0.025 * Math.sin(now * 0.0046 + phase);
    const pulseAge = now - state.cellPulse[index];
    if (pulseAge >= 0 && pulseAge < 620) {
      const p = pulseAge / 620;
      scale *= 1 + 0.27 * Math.sin(p * Math.PI * 3) * (1 - p);
    }
    const rotation = 0.028 * Math.sin(now * 0.0015 + phase * 0.8) + (index % 2 ? 0.025 : -0.025);

    if (level >= 4) {
      const aura = 0.2 + 0.12 * Math.sin(now * 0.0046 + phase);
      ctx.save();
      ctx.strokeStyle = rgba('#BCFFD4', aura);
      ctx.lineWidth = Math.max(1.6, size * 0.024);
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius * scale + size * 0.075, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);
    ctx.drawImage(sprite.canvas, -sprite.half, -sprite.half, sprite.size, sprite.size);
    ctx.restore();
  }
}

/* ---------- 溅射、粒子与落水 ---------- */

function drawProjectiles(ctx, layout, state, now) {
  const { grid } = layout;
  const cell = Math.min(grid.cellW, grid.cellH);
  for (const p of state.projectiles) {
    if (now < p.startAt) continue;
    const px = grid.left + p.x * grid.cellW;
    const py = grid.top + p.y * grid.cellH;
    const angle = Math.atan2(p.vy, p.vx);

    ctx.save();
    for (let i = 3; i >= 1; i -= 1) {
      const off = i * 0.11;
      const tx = grid.left + (p.x - p.vx * off) * grid.cellW;
      const ty = grid.top + (p.y - p.vy * off) * grid.cellH;
      ctx.beginPath();
      ctx.arc(tx, ty, cell * (0.095 - i * 0.015), 0, TAU);
      ctx.fillStyle = rgba('#D8FFE8', 0.32 - i * 0.07);
      ctx.fill();
    }

    const core = ctx.createRadialGradient(px, py, 1, px, py, cell * 0.13);
    core.addColorStop(0, 'rgba(255,255,255,0.98)');
    core.addColorStop(0.35, 'rgba(175,255,205,0.95)');
    core.addColorStop(1, 'rgba(48,215,110,0)');
    ctx.beginPath();
    ctx.arc(px, py, cell * 0.13, 0, TAU);
    ctx.fillStyle = core;
    ctx.fill();

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle + Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(0, -cell * 0.035, cell * 0.035, cell * 0.085, 0, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }
}

function paintDropShape(ctx, cx, top, width, height, colors) {
  const r = width / 2;
  const cy = top + height - r;
  const neck = top + (cy - top) * 0.5;
  ctx.beginPath();
  ctx.moveTo(cx, top);
  ctx.bezierCurveTo(cx + r * 0.3, neck, cx + r, cy - r * 0.72, cx + r, cy);
  ctx.arc(cx, cy, r, 0, Math.PI, false);
  ctx.bezierCurveTo(cx - r, cy - r * 0.72, cx - r * 0.3, neck, cx, top);
  ctx.closePath();
  const body = ctx.createLinearGradient(0, top, 0, top + height);
  body.addColorStop(0, colors.light);
  body.addColorStop(0.45, colors.base);
  body.addColorStop(1, colors.dark);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = Math.max(1, width * 0.06);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx - width * 0.16, top + height * 0.42, width * 0.12, height * 0.15, -0.4, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fill();
}

function paintSmallDrop(ctx, x, y, size, colors, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  paintDropShape(ctx, x, y - size * 0.62, size * 0.52, size * 0.72, colors);
  ctx.restore();
}

function paintDropFlights(ctx, layout, state, palette, now) {
  const startX = layout.drop.cx - 10;
  const startY = layout.drop.top + layout.drop.height * 0.54;
  for (const flight of state.dropFlights) {
    const p = clamp((now - flight.t0) / (flight.t1 - flight.t0), 0, 1);
    if (p >= 1) continue;
    const end = cellCenter(layout, flight.cell);
    const controlX = startX + (end.x - startX) * 0.22;
    const controlY = Math.min(startY, end.y) - 150;
    const e = easeInOutCubic(p);
    const x = (1 - e) ** 2 * startX + 2 * (1 - e) * e * controlX + e * e * end.x;
    const y = (1 - e) ** 2 * startY + 2 * (1 - e) * e * controlY + e * e * end.y;
    const cell = Math.min(layout.grid.cellW, layout.grid.cellH);
    for (let i = 1; i <= 3; i += 1) {
      const t = Math.max(0, p - i * 0.04);
      const ee = easeInOutCubic(t);
      const tx = (1 - ee) ** 2 * startX + 2 * (1 - ee) * ee * controlX + ee * ee * end.x;
      const ty = (1 - ee) ** 2 * startY + 2 * (1 - ee) * ee * controlY + ee * ee * end.y;
      ctx.beginPath();
      ctx.arc(tx, ty, cell * (0.035 - i * 0.008), 0, TAU);
      ctx.fillStyle = rgba('#C8FFE0', 0.25 - i * 0.05);
      ctx.fill();
    }
    paintSmallDrop(ctx, x, y, cell * 0.42, {
      light: '#CFFFF0', base: '#42D877', dark: '#0B8A48',
    }, 0.98);
  }

  for (const flight of state.rewardFlights) {
    if (now < flight.t0) continue;
    const p = clamp((now - flight.t0) / (flight.t1 - flight.t0), 0, 1);
    if (p >= 1) continue;
    const start = {
      x: (layout.board.left + layout.board.right) / 2,
      y: layout.board.top + (layout.board.bottom - layout.board.top) * 0.54,
    };
    const end = { x: layout.drop.cx, y: layout.drop.top + layout.drop.height * 0.58 };
    const control = { x: start.x + (end.x - start.x) * 0.35, y: Math.min(start.y, end.y) - 130 };
    const e = easeInOutCubic(p);
    const x = (1 - e) ** 2 * start.x + 2 * (1 - e) * e * control.x + e * e * end.x;
    const y = (1 - e) ** 2 * start.y + 2 * (1 - e) * e * control.y + e * e * end.y;
    const cell = Math.min(layout.grid.cellW, layout.grid.cellH);
    paintSmallDrop(ctx, x, y, cell * 0.36, {
      light: '#E6FFEE', base: '#62EE8B', dark: '#10A052',
    }, 0.9);
  }
}

function paintEffects(ctx, layout, state, now) {
  const { grid } = layout;
  const cell = Math.min(grid.cellW, grid.cellH);
  const toDesign = (x, y) => ({
    x: grid.left + x * grid.cellW,
    y: grid.top + y * grid.cellH,
  });

  for (const effect of state.effects) {
    const age = now - effect.t0;
    if (age < 0 || age > effect.life) continue;
    const p = age / effect.life;
    if (effect.kind === 'particle') {
      const t = age / 1000;
      const x = effect.x + effect.vx * t;
      const y = effect.y + effect.vy * t + 0.5 * effect.g * t * t;
      const pos = toDesign(x, y);
      const alpha = Math.max(0, 1 - p * p);
      const radius = effect.size * cell * (1 - p * 0.25);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (effect.shape === 'spark') {
        drawStar(ctx, pos.x, pos.y, radius * 2.2, effect.color);
      } else {
        ctx.fillStyle = effect.color;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y, radius * 1.25, radius, 0, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pos.x - radius * 0.35, pos.y - radius * 0.4, radius * 0.32, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fill();
      }
      ctx.restore();
    } else if (effect.kind === 'ring') {
      const pos = toDesign(effect.x, effect.y);
      const radius = (effect.r0 + (effect.r1 - effect.r0) * easeOutCubic(p)) * cell;
      ctx.save();
      ctx.strokeStyle = rgba(effect.color, (1 - p) * 0.8);
      ctx.lineWidth = Math.max(1, effect.width * cell * (1 - p * 0.6));
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radius, 0, TAU);
      ctx.stroke();
      ctx.restore();
    } else if (effect.kind === 'burst' || effect.kind === 'hit') {
      const center = cellCenter(layout, effect.cell);
      const isBurst = effect.kind === 'burst';
      const power = isBurst ? (effect.power || 1) : 0.55;
      const radius = cell * (isBurst ? 0.35 : 0.18) + cell * (isBurst ? 1.0 : 0.4) * easeOutCubic(p) * power;
      const alpha = (1 - p) ** 2;
      const glow = ctx.createRadialGradient(center.x, center.y, 2, center.x, center.y, radius);
      glow.addColorStop(0, `rgba(255,255,255,${isBurst ? 0.88 : 0.55})`);
      glow.addColorStop(0.35, `rgba(130,255,175,${isBurst ? 0.42 : 0.28})`);
      glow.addColorStop(1, 'rgba(60,225,120,0)');
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius, 0, TAU);
      ctx.fill();
      ctx.restore();
      if (isBurst) {
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.9;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = Math.max(1.5, cell * 0.03 * (1 - p));
        ctx.beginPath();
        ctx.arc(center.x, center.y, cell * 0.2 + cell * 0.85 * easeOutCubic(p) * power, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    } else if (effect.kind === 'edge') {
      const pos = toDesign(effect.x, effect.y);
      const radius = cell * (0.12 + 0.46 * easeOutCubic(p));
      ctx.save();
      ctx.strokeStyle = rgba('#D6FFF0', (1 - p) * 0.8);
      ctx.lineWidth = 2.5 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radius, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }
}

/* ---------- 飘字、底部提示、结算 ---------- */

function currentBanner(state, now) {
  let latest = null;
  for (const banner of state.banners) {
    const age = now - banner.t0;
    if (age < 0 || age > banner.life) continue;
    if (!latest || banner.t0 >= latest.t0) latest = banner;
  }
  return latest;
}

function paintBanners(ctx, layout, state, palette, now) {
  if (state.moveActive && state.chainBursts >= 2) {
    const text = `连爆 ×${state.chainBursts}`;
    ctx.save();
    ctx.font = font(700, 36);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.strokeText(text, (layout.board.left + layout.board.right) / 2, layout.board.top + 36);
    ctx.fillStyle = '#13734A';
    ctx.fillText(text, (layout.board.left + layout.board.right) / 2, layout.board.top + 36);
    ctx.restore();
  }

  const banner = currentBanner(state, now);
  if (!banner) return;
  const age = now - banner.t0;
  const p = age / banner.life;
  const intro = clamp(age / 180, 0, 1);
  const scale = 0.72 + 0.28 * easeOutBack(intro);
  const alpha = Math.min(1, intro * 2.2) * (p > 0.78 ? Math.max(0, 1 - (p - 0.78) / 0.22) : 1);
  const cx = (layout.board.left + layout.board.right) / 2;
  const cy = (layout.board.top + layout.board.bottom) / 2 - 18;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const mainSize = banner.kind === 'clear' ? 70 : 56;
  ctx.font = font(800, mainSize);
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(255,255,255,0.90)';
  ctx.strokeText(banner.text, 0, -18);
  ctx.fillStyle = banner.kind === 'clear' ? '#0C7A4C' : '#146F45';
  ctx.fillText(banner.text, 0, -18);
  if (banner.sub) {
    ctx.font = font(500, 26);
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.strokeText(banner.sub, 0, mainSize * 0.55);
    ctx.fillStyle = 'rgba(11,82,71,0.88)';
    ctx.fillText(banner.sub, 0, mainSize * 0.55);
  }
  if (banner.kind === 'clear') {
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * TAU + 0.4;
      drawStar(ctx, Math.cos(angle) * 150, Math.sin(angle) * 80, 12, 'rgba(255,225,120,0.95)');
    }
  }
  ctx.restore();
}

function paintRulesHint(ctx, layout, state, palette, mode) {
  const hint = layout.hint;
  if (mode === 'feed') {
    ctx.save();
    ctx.font = font(500, 22);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = rgba(palette.text, 0.80);
    ctx.fillText('点格子加水 · 满 4 后再点爆裂 · 连爆 3 次 +1 滴', (hint.left + hint.right) / 2, hint.top + 4, hint.right - hint.left);
    ctx.restore();
    return;
  }

  const lines = [
    ['点格子加水，满 4 后再加水就爆裂', palette.text],
    ['飞溅水滴碰到第一颗水珠让它升 1 级', palette.textSoft],
    ['每连爆 3 次 +1 滴，清空棋盘过关', palette.textSoft],
  ];
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach(([text, color], i) => {
    const y = hint.top + 8 + i * 38;
    ctx.beginPath();
    ctx.arc(hint.left + 7, y + 14, 4.5, 0, TAU);
    ctx.fillStyle = rgba(palette.text, 0.55);
    ctx.fill();
    ctx.font = font(500, 24);
    ctx.fillStyle = rgba(color, 0.84);
    ctx.fillText(text, hint.left + 22, y, hint.right - hint.left - 30);
  });
  ctx.restore();
}

function paintSoundButton(ctx, layout, state, palette) {
  const { sound } = layout;
  const cx = (sound.left + sound.right) / 2;
  const cy = (sound.top + sound.bottom) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 31, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = palette.text;
  ctx.fillStyle = palette.text;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy - 6);
  ctx.lineTo(cx - 6, cy - 6);
  ctx.lineTo(cx + 2, cy - 14);
  ctx.lineTo(cx + 2, cy + 14);
  ctx.lineTo(cx - 6, cy + 6);
  ctx.lineTo(cx - 13, cy + 6);
  ctx.closePath();
  ctx.fill();
  if (state.soundOn) {
    ctx.beginPath();
    ctx.arc(cx + 2, cy, 9, -0.75, 0.75);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 2, cy, 17, -0.75, 0.75);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 11);
    ctx.lineTo(cx + 14, cy + 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 14, cy - 11);
    ctx.lineTo(cx - 9, cy + 12);
    ctx.stroke();
  }
  ctx.restore();
}

function paintRestartButton(ctx, layout, palette) {
  if (!layout.restart) return;
  const { restart } = layout;
  const cx = (restart.left + restart.right) / 2;
  const cy = (restart.top + restart.bottom) / 2;
  const w = 142;
  const h = 60;
  ctx.save();
  roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.60)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = font(700, 25);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.text;
  ctx.fillText('重开', cx, cy + 1);
  ctx.restore();
}

function paintGameOver(ctx, layout, state, palette) {
  const { board, gameOverButton } = layout;
  const w = board.right - board.left;
  const h = board.bottom - board.top;
  ctx.save();
  roundRectPath(ctx, board.left, board.top, w, h, 32);
  ctx.fillStyle = 'rgba(4, 43, 53, 0.80)';
  ctx.fill();
  ctx.restore();

  const cx = (board.left + board.right) / 2;
  const cy = (board.top + board.bottom) / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font(800, 56);
  ctx.fillStyle = '#F3FFF7';
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 14;
  ctx.fillText('水用完了', cx, cy - 96);
  ctx.shadowColor = 'transparent';
  ctx.font = font(500, 25);
  ctx.fillStyle = 'rgba(225,255,240,0.82)';
  const left = state.board.filter((v) => v > 0).length;
  ctx.fillText(`棋盘还有 ${left} 颗水珠 · 最高第 ${state.bestLevel} 关`, cx, cy - 30);

  if (layout.mode === 'detail') {
    const bw = gameOverButton.right - gameOverButton.left;
    const bh = gameOverButton.bottom - gameOverButton.top;
    ctx.save();
    ctx.shadowColor = 'rgba(0,30,20,0.4)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, gameOverButton.left, gameOverButton.top, bw, bh, bh / 2);
    ctx.fillStyle = '#62E88A';
    ctx.fill();
    ctx.restore();
    ctx.font = font(700, 32);
    ctx.fillStyle = '#053E2B';
    ctx.fillText('再来一局', cx, (gameOverButton.top + gameOverButton.bottom) / 2 + 1);
  } else {
    ctx.font = font(500, 24);
    ctx.fillStyle = 'rgba(225,255,240,0.78)';
    ctx.fillText('点下方「进入详情」重新开始', cx, cy + 86);
  }
  ctx.restore();
}

/* ---------- 总入口 ---------- */

function boardShake(layout, state, now) {
  let latest = null;
  for (const effect of state.effects) {
    if (effect.kind !== 'burst') continue;
    const age = now - effect.t0;
    if (age < 0 || age > 260) continue;
    if (!latest || effect.t0 >= latest.t0) latest = effect;
  }
  if (!latest) return { x: 0, y: 0 };
  const age = now - latest.t0;
  const cell = Math.min(layout.grid.cellW, layout.grid.cellH);
  const amp = cell * 0.025 * (1 - age / 260);
  return {
    x: Math.sin(age * 0.12) * amp,
    y: Math.cos(age * 0.16) * amp,
  };
}

export function renderGame(ctx, layout, state, now) {
  const paletteIndex = paletteIndexFor(state);
  const palette = PALETTES[paletteIndex];
  drawBackground(ctx, palette, now);
  paintHeader(ctx, layout, state, palette);
  const shake = boardShake(layout, state, now);
  ctx.save();
  ctx.translate(shake.x, shake.y);
  paintBoardBase(ctx, layout, palette, paletteIndex);
  paintTileOverlays(ctx, layout, state, now);
  paintBlobs(ctx, layout, state, palette, now);
  drawProjectiles(ctx, layout, state, now);
  paintEffects(ctx, layout, state, now);
  ctx.restore();
  paintDropFlights(ctx, layout, state, palette, now);
  paintBanners(ctx, layout, state, palette, now);
  paintRulesHint(ctx, layout, state, palette, layout.mode);
  paintRestartButton(ctx, layout, palette);
  if (state.gameOver) paintGameOver(ctx, layout, state, palette);
  paintSoundButton(ctx, layout, state, palette);
}
