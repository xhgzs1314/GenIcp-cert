'use strict';
const F_LATIN = '"Trajan Pro", "Times New Roman", Georgia, serif';
const F_CJK = '"HYDaSongJ", "汉仪大宋简", "STZhongsong", "Songti SC", "SimSun", serif';
const CJK_WEIGHT = '';
function font(weight, size, family) {
  return `${weight ? weight + ' ' : ''}${size}px ${family}`;
}

/* ---------- 调色 ---------- */
const PALETTES = {
  heritage: {
    ink: '#172b3d', soft: '#536779', line: '#31536b',
    gold: '#b48b3c', deep: '#73531e', red: '#9b352c',
    paperA: '#fbf8ef', paperB: '#eee6d4'
  },
  verdant: {
    ink: '#18372f', soft: '#567068', line: '#376257',
    gold: '#b18b46', deep: '#6d5125', red: '#984238',
    paperA: '#faf8ed', paperB: '#e9e5d2'
  },
  aubergine: {
    ink: '#3b292d', soft: '#756169', line: '#70515b',
    gold: '#b78a43', deep: '#704b24', red: '#a13731',
    paperA: '#fcf7ed', paperB: '#efe2d3'
  }
};
let INK = PALETTES.heritage.ink;
let INK_SOFT = PALETTES.heritage.soft;
let LINE = PALETTES.heritage.line;
let GOLD = PALETTES.heritage.gold;
let GOLD_DEEP = PALETTES.heritage.deep;
let RED = PALETTES.heritage.red;
let PAPER_A = PALETTES.heritage.paperA;
let PAPER_B = PALETTES.heritage.paperB;

function applyPalette(name) {
  const p = PALETTES[name] || PALETTES.heritage;
  INK = p.ink; INK_SOFT = p.soft; LINE = p.line;
  GOLD = p.gold; GOLD_DEEP = p.deep; RED = p.red;
  PAPER_A = p.paperA; PAPER_B = p.paperB;
}

/* ---------- 版面 ---------- */
const W = 1414;   // A4
const H = 1000;

/** xorshift32 */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return function () {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/** 32-种子 */
function hashSeed(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 逐字绘制 */
function tracked(ctx, text, x, y, tracking, align) {
  const chars = [...(text == null ? '' : String(text))];
  let w = 0;
  for (const c of chars) w += ctx.measureText(c).width + tracking;
  w -= tracking;

  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const c of chars) {
    ctx.fillText(c, cx, y);
    cx += ctx.measureText(c).width + tracking;
  }
  ctx.textAlign = prev;
  return w;
}

function trackedInk(ctx, text, x, y, tracking, align, seedKey) {
  const chars = [...(text == null ? '' : String(text))];
  let w = 0;
  for (const c of chars) w += ctx.measureText(c).width + tracking;
  w -= tracking;

  const rand = rng(hashSeed(seedKey + '|' + text));
  const baseAlpha = ctx.globalAlpha;
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';

  for (const c of chars) {
    ctx.globalAlpha = baseAlpha * (0.90 + rand() * 0.10);
    const jx = (rand() - 0.5) * 0.5;
    const jy = (rand() - 0.5) * 0.42;
    ctx.fillText(c, cx + jx, y + jy);
    cx += ctx.measureText(c).width + tracking;
  }

  ctx.globalAlpha = baseAlpha;
  ctx.textAlign = prev;
  return w;
}

/** 量宽 */
function trackedWidth(ctx, text, tracking) {
  let w = 0;
  for (const c of [...(text == null ? '' : String(text))]) {
    w += ctx.measureText(c).width + tracking;
  }
  return w - tracking;
}

/** 逐级字号(缩) */
function fitFont(ctx, text, maxWidth, startSize, minSize, family, weight, tracking) {
  let size = startSize;
  while (size > minSize) {
    ctx.font = font(weight, size, family);
    if (trackedWidth(ctx, text, tracking) <= maxWidth) break;
    size -= 1;
  }
  ctx.font = font(weight, size, family);
  return size;
}

/** 字符换行 */
function wrapChars(ctx, text, maxWidth) {
  const out = [];
  let line = '';
  for (const ch of [...(text || '')]) {
    if (ch === '\n') { out.push(line); line = ''; continue; }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      out.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) out.push(line);
  return out;
}

function misregText(ctx, drawFn) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.055;
  ctx.fillStyle = '#326c7b';
  ctx.translate(-0.32, -0.18);
  drawFn();
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.04;
  ctx.fillStyle = '#874656';
  ctx.translate(0.36, 0.22);
  drawFn();
  ctx.restore();
}

function guillocheBand(ctx, x0, y0, x1, y1, halfH, opts) {
  const o = Object.assign(
    {
      curves: 7, freq: 26, freq2: 41, ratio: 0.42, color: LINE,
      alpha: 0.5, width: 0.6, iris: false
    },
    opts
  );
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (!len) return;
  const ux = dx / len, uy = dy / len;
  const nx = -uy, ny = ux;
  const steps = Math.max(240, Math.floor(len / 1.4));

  ctx.save();
  ctx.globalAlpha = o.alpha;
  ctx.lineWidth = o.width;

  if (o.iris) {
    // 虹彩接色
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0.00, '#2b4164');
    g.addColorStop(0.22, '#2f5a63');
    g.addColorStop(0.44, '#4a5a3f');
    g.addColorStop(0.62, '#6a4f3a');
    g.addColorStop(0.80, '#5a3f52');
    g.addColorStop(1.00, '#2b4164');
    ctx.strokeStyle = g;
  } else {
    ctx.strokeStyle = o.color;
  }

  for (let c = 0; c < o.curves; c++) {
    const phase = (c / o.curves) * Math.PI * 2;
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const a = Math.sin(t * o.freq + phase);
      const b = Math.sin(t * o.freq2 - phase * 1.7);
      const off = halfH * ((1 - o.ratio) * a + o.ratio * b);
      const px = x0 + ux * len * t + nx * off;
      const py = y0 + uy * len * t + ny * off;
      s === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** 玫瑰花饰 */
function rosette(ctx, cx, cy, r, opts) {
  const o = Object.assign(
    {
      petals: 11, curves: 16, depth: 0.3, color: LINE,
      alpha: 0.35, width: 0.5, inner: 0.55, beat: 0
    },
    opts
  );
  const steps = 520;
  ctx.save();
  ctx.strokeStyle = o.color;
  ctx.globalAlpha = o.alpha;
  ctx.lineWidth = o.width;

  for (let c = 0; c < o.curves; c++) {
    const spin = (c / o.curves) * Math.PI * 2;
    const shrink = 1 - (c / o.curves) * (1 - o.inner);
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const t = (s / steps) * Math.PI * 2;
      // 莫尔纹
      const mod = Math.cos(t * o.petals + spin)
        + (o.beat ? 0.45 * Math.cos(t * o.beat - spin * 1.3) : 0);
      const rr = r * shrink * (1 + o.depth * mod);
      const px = cx + rr * Math.cos(t + spin * 0.35);
      const py = cy + rr * Math.sin(t + spin * 0.35);
      s === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

/** 螺线 */
function spiral(ctx, cx, cy, r0, turns, growth, a0, mirror) {
  const steps = 170;
  const m = mirror ? -1 : 1;
  ctx.beginPath();
  for (let s = 0; s <= steps; s++) {
    const t = (s / steps) * turns * Math.PI * 2;
    const rr = r0 * Math.exp(growth * t);
    const a = a0 + t * m;
    s === 0 ? ctx.moveTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a))
      : ctx.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  ctx.stroke();
}

/** 二-贝塞尔 */
function leaf(ctx, cx, cy, len, wide, angle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.45, -wide, len, 0);
  ctx.quadraticCurveTo(len * 0.45, wide, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** 卷草花饰 */
function filigreeCorner(ctx, x, y, size, sx, sy) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = GOLD_DEEP;
  ctx.lineWidth = 1;

  ctx.globalAlpha = 0.62;
  ctx.beginPath();
  ctx.moveTo(size * 0.06, size * 1.55);
  ctx.bezierCurveTo(size * 0.06, size * 0.70, size * 0.70, size * 0.06, size * 1.55, size * 0.06);
  ctx.stroke();

  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  ctx.moveTo(size * 0.20, size * 1.42);
  ctx.bezierCurveTo(size * 0.22, size * 0.78, size * 0.78, size * 0.22, size * 1.42, size * 0.20);
  ctx.stroke();

  ctx.globalAlpha = 0.6;
  spiral(ctx, size * 0.30, size * 1.42, size * 0.10, 0.62, 0.34, Math.PI * 0.55, true);
  spiral(ctx, size * 1.42, size * 0.30, size * 0.10, 0.62, 0.34, -Math.PI * 0.05, false);
  spiral(ctx, size * 0.62, size * 0.62, size * 0.13, 0.72, 0.32, -Math.PI * 0.72, false);

  ctx.globalAlpha = 0.55;
  ctx.fillStyle = GOLD;
  ctx.lineWidth = 0.5;
  leaf(ctx, size * 0.14, size * 1.02, size * 0.40, size * 0.10, -Math.PI * 0.20);
  leaf(ctx, size * 1.02, size * 0.14, size * 0.40, size * 0.10, Math.PI * 0.70);
  leaf(ctx, size * 0.46, size * 0.46, size * 0.30, size * 0.075, Math.PI * 0.25);

  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(size * 0.06, size * 1.62, size * 0.032, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(size * 1.62, size * 0.06, size * 0.032, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 雕版线 */
function engravedField(ctx, w, h) {
  ctx.save();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 0.4;
  for (let i = 0; i < 150; i++) {
    const t = i / 150;
    ctx.globalAlpha = 0.010 + 0.014 * Math.sin(t * Math.PI);
    const y = t * h;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 6) {
      const wob = 5 * Math.sin(x / 130 + i * 0.28) + 2.5 * Math.sin(x / 47 - i * 0.5);
      x === 0 ? ctx.moveTo(x, y + wob) : ctx.lineTo(x, y + wob);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function latentImage(ctx, text, cx, cy, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - w / 2, cy - h / 2, w, h);
  ctx.clip();
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.055;
  ctx.lineWidth = 0.5;
  for (let y = cy - h / 2; y <= cy + h / 2; y += 2.4) {
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, y);
    ctx.lineTo(cx + w / 2, y);
    ctx.stroke();
  }
  ctx.restore();
  const m = document.createElement('canvas');
  m.width = Math.ceil(w); m.height = Math.ceil(h);
  const mc = m.getContext('2d');
  mc.font = font('bold', h * 0.72, F_LATIN);
  mc.textAlign = 'center';
  mc.textBaseline = 'middle';
  mc.fillStyle = '#000';
  let ls = h * 0.72;
  while (ls > 8 && mc.measureText(text).width > w * 0.88) {
    ls -= 1;
    mc.font = font('bold', ls, F_LATIN);
  }
  mc.fillText(text, w / 2, h / 2);
  mc.globalCompositeOperation = 'source-in';
  mc.strokeStyle = '#000';
  mc.lineWidth = 0.5;
  for (let x = 0; x <= w; x += 2.4) {
    mc.beginPath();
    mc.moveTo(x, 0);
    mc.lineTo(x, h);
    mc.stroke();
  }
  ctx.save();
  ctx.globalAlpha = 0.075;
  ctx.drawImage(m, cx - w / 2, cy - h / 2);
  ctx.restore();
}

/** 下划线*/
function latheUnderline(ctx, cx, y, width) {
  guillocheBand(ctx, cx - width / 2, y, cx + width / 2, y, 5.5, {
    curves: 5, freq: 34, freq2: 53, color: GOLD_DEEP, alpha: 0.5, width: 0.5,
  });
}

/** 压边框 */
function beveledRect(ctx, x, y, w, h, depth) {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x, y); ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.strokeStyle = '#96907c';
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h);
  ctx.stroke();
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1.1;
  ctx.strokeRect(x + depth, y + depth, w - depth * 2, h - depth * 2);
  ctx.restore();
}

/** 微缩文字 */
function microtextFrame(ctx, text, x, y, w, h, size, alpha) {
  ctx.save();
  ctx.font = font('', size, F_LATIN);
  ctx.fillStyle = LINE;
  ctx.globalAlpha = alpha;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const unit = text + ' · ';
  const run = (len) => {
    let s = '';
    while (ctx.measureText(s).width < len) s += unit;
    return s;
  };
  for (const yy of [y, y + h]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, yy - size, w, size * 2);
    ctx.clip();
    ctx.fillText(run(w), x, yy);
    ctx.restore();
  }
  for (const [xx, dir] of [[x, -1], [x + w, 1]]) {
    ctx.save();
    ctx.translate(xx, y + (dir === 1 ? 0 : h));
    ctx.rotate((dir * Math.PI) / 2);
    ctx.beginPath();
    ctx.rect(0, -size, h, size * 2);
    ctx.clip();
    ctx.fillText(run(h), 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/** 文字水印 */
function tiledWatermark(ctx, text, w, h, opts) {
  const o = Object.assign(
    { angle: -18, size: 15, alpha: 0.04, rowGap: 58, family: F_CJK, color: LINE },
    opts
  );
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((o.angle * Math.PI) / 180);
  ctx.font = font('', o.size, o.family);
  ctx.fillStyle = o.color;
  ctx.globalAlpha = o.alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const span = Math.hypot(w, h);
  const unit = ` ${text} · `;
  let line = '';
  while (ctx.measureText(line).width < span * 1.15) line += unit;
  const rows = Math.ceil(span / o.rowGap / 2) + 1;
  for (let r = -rows; r <= rows; r++) {
    const jitter = (r % 2 === 0 ? 0 : ctx.measureText(unit).width / 2);
    ctx.fillText(line, jitter, r * o.rowGap);
  }
  ctx.restore();
}

/** 分隔线 */
function ornamentDivider(ctx, cx, y, width) {
  const half = width / 2;
  ctx.save();
  ctx.lineWidth = 1;
  for (const dir of [-1, 1]) {
    const from = cx + dir * 36;
    const to = cx + dir * half;
    const g = ctx.createLinearGradient(from, 0, to, 0);
    g.addColorStop(0, GOLD_DEEP);
    g.addColorStop(1, 'rgba(109,83,19,0)');
    ctx.strokeStyle = g;
    ctx.beginPath();
    ctx.moveTo(from, y);
    ctx.lineTo(to, y);
    ctx.stroke();
  }
  ctx.fillStyle = GOLD;
  for (const [dx, s] of [[-21, 4], [0, 7], [21, 4]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, y - s);
    ctx.lineTo(cx + dx + s, y);
    ctx.lineTo(cx + dx, y + s);
    ctx.lineTo(cx + dx - s, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

let _fiberTile = null;
function fiberTile() {
  if (_fiberTile) return _fiberTile;
  const S = 256;
  const n = document.createElement('canvas');
  n.width = n.height = S;
  const nc = n.getContext('2d');
  const rand = rng(0x5eed1a);

  const img = nc.createImageData(S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 234 + rand() * 21;
    const warm = rand() * 7;
    img.data[i] = Math.min(255, v + warm);
    img.data[i + 1] = v;
    img.data[i + 2] = Math.max(0, v - warm * 0.7);
    img.data[i + 3] = 255;
  }
  nc.putImageData(img, 0, 0);

  for (let i = 0; i < 320; i++) {
    const x = rand() * S, y = rand() * S;
    const r = 1.2 + rand() * 4.5;
    nc.fillStyle = rand() > 0.45
      ? `rgba(206,190,158,${0.045 + rand() * 0.09})`
      : `rgba(188,196,206,${0.035 + rand() * 0.065})`;
    nc.beginPath();
    nc.arc(x, y, r, 0, Math.PI * 2);
    nc.fill();
  }

  // 纤维丝
  nc.lineWidth = 0.45;
  for (let i = 0; i < 420; i++) {
    const x = rand() * S, y = rand() * S;
    const a = rand() * Math.PI * 2;
    const len = 1.6 + rand() * 5.5;
    nc.strokeStyle = rand() > 0.5
      ? `rgba(176,160,126,${0.04 + rand() * 0.06})`
      : `rgba(210,206,192,${0.06 + rand() * 0.08})`;
    nc.beginPath();
    nc.moveTo(x, y);
    nc.quadraticCurveTo(
      x + Math.cos(a) * len * 0.5 + 2, y + Math.sin(a) * len * 0.5 - 2,
      x + Math.cos(a) * len, y + Math.sin(a) * len
    );
    nc.stroke();
  }

  _fiberTile = n;
  return n;
}

function paperFiber(ctx, w, h, alpha) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = alpha == null ? 0.3 : alpha;
  ctx.fillStyle = ctx.createPattern(fiberTile(), 'repeat');
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function laidLines(ctx, w, h) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighten';
  ctx.strokeStyle = 'rgba(255,255,255,0.11)';
  ctx.lineWidth = 0.55;
  for (let y = 0; y < h; y += 4.2) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 40) {
      const wob = 0.5 * Math.sin(x / 260 + y / 90);
      x === 0 ? ctx.moveTo(x, y + wob) : ctx.lineTo(x, y + wob);
    }
    ctx.stroke();
  }

  // 链纹
  for (let x = 44; x < w; x += 96) {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = 'rgba(246,242,232,0.6)';
  ctx.lineWidth = 2.2;
  for (let x = 44; x < w; x += 96) {
    for (const off of [-2.6, 2.6]) {
      ctx.beginPath();
      ctx.moveTo(x + off, 0);
      ctx.lineTo(x + off, h);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function trueWatermark(ctx, cx, cy, r) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighten';
  const g = ctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
  g.addColorStop(0.00, 'rgba(255,255,255,0.13)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.075)');
  g.addColorStop(0.78, 'rgba(255,255,255,0.028)');
  g.addColorStop(1.00, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // 纹章
  ctx.strokeStyle = 'rgba(255,255,255,0.105)';
  ctx.lineWidth = 2.4;
  for (const k of [0.34, 0.52, 0.68]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.34 * Math.cos(a), cy + r * 0.34 * Math.sin(a));
    ctx.lineTo(cx + r * 0.68 * Math.cos(a), cy + r * 0.68 * Math.sin(a));
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const d = ctx.createRadialGradient(cx, cy, r * 0.86, cx, cy, r * 1.2);
  d.addColorStop(0, 'rgba(255,255,255,1)');
  d.addColorStop(0.5, 'rgba(250,247,239,1)');
  d.addColorStop(1, 'rgba(255,255,255,1)');
  ctx.fillStyle = d;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
let _cockleDark = null, _cockleLite = null;
function buildCockle() {
  if (_cockleDark) return;
  const CW = 200, CH = 142;
  const dark = document.createElement('canvas');
  const lite = document.createElement('canvas');
  dark.width = lite.width = CW;
  dark.height = lite.height = CH;
  const dc = dark.getContext('2d');
  const lc = lite.getContext('2d');
  const di = dc.createImageData(CW, CH);
  const li = lc.createImageData(CW, CH);

  for (let y = 0; y < CH; y++) {
    for (let x = 0; x < CW; x++) {
      const u = x / CW, v = y / CH;
      const wave = Math.sin(u * 9.2 + v * 3.1) * Math.sin(v * 7.4 - u * 2.6)
        + 0.5 * Math.sin(u * 21 + v * 13);
      const p = (y * CW + x) * 4;

      const k = 1 - Math.max(0, wave) * 0.022;
      const c = Math.round(255 * k);
      di.data[p] = c; di.data[p + 1] = c - 1; di.data[p + 2] = c - 3; di.data[p + 3] = 255;

      const lift = Math.max(0, -wave) * 0.03;
      li.data[p] = 255; li.data[p + 1] = 255; li.data[p + 2] = 255;
      li.data[p + 3] = Math.round(lift * 255);
    }
  }
  dc.putImageData(di, 0, 0);
  lc.putImageData(li, 0, 0);
  _cockleDark = dark;
  _cockleLite = lite;
}
function cockling(ctx, w, h) {
  buildCockle();
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(_cockleDark, 0, 0, w, h);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighten';
  ctx.drawImage(_cockleLite, 0, 0, w, h);
  ctx.restore();
}

/** 色斑 */
function foxing(ctx, w, h, amount) {
  const rand = rng(0xf0a1a9);
  const strength = amount == null ? 1 : amount;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 26; i++) {
    // 偏心分布
    const ex = rand(), ey = rand();
    const x = (ex < 0.5 ? ex * 0.34 : 0.66 + (ex - 0.5) * 0.68) * w;
    const y = (ey < 0.5 ? ey * 0.34 : 0.66 + (ey - 0.5) * 0.68) * h;
    const r = 5 + rand() * 22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = (0.014 + rand() * 0.026) * strength;
    g.addColorStop(0, `rgba(196,164,112,${a})`);
    g.addColorStop(0.6, `rgba(206,180,136,${a * 0.5})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function plateMark(ctx, x, y, w, h) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = 'rgba(214,204,180,0.75)';
  ctx.lineWidth = 2.2;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'lighten';
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.1;
  ctx.strokeRect(x + 1.9, y + 1.9, w - 3.8, h - 3.8);
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.strokeStyle = 'rgba(226,218,198,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 2.4, y - 2.4, w + 4.8, h + 4.8);
  ctx.restore();
}

/** 暗角 */
function vignette(ctx, w, h) {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createRadialGradient(
    w * 0.46, h * 0.42, Math.min(w, h) * 0.16,
    w * 0.5, h * 0.5, Math.max(w, h) * 0.76
  );
  g.addColorStop(0.00, 'rgba(255,255,255,1)');
  g.addColorStop(0.50, 'rgba(254,253,249,1)');
  g.addColorStop(0.78, 'rgba(247,243,233,1)');
  g.addColorStop(0.93, 'rgba(240,234,220,1)');
  g.addColorStop(1.00, 'rgba(233,226,209,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** 模糊 */
function blurChannel(src, w, h, radius) {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const win = radius * 2 + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = -radius; x <= radius; x++) {
      sum += src[row + Math.min(w - 1, Math.max(0, x))];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / win;
      const add = src[row + Math.min(w - 1, x + radius + 1)];
      const sub = src[row + Math.min(w - 1, Math.max(0, x - radius))];
      sum += add - sub;
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -radius; y <= radius; y++) {
      sum += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    }
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / win;
      const add = tmp[Math.min(h - 1, y + radius + 1) * w + x];
      const sub = tmp[Math.min(h - 1, Math.max(0, y - radius)) * w + x];
      sum += add - sub;
    }
  }
  return out;
}

function reliefFromInk(inkCanvas, strength) {
  const w = inkCanvas.width, h = inkCanvas.height;
  const ictx = inkCanvas.getContext('2d');
  const src = ictx.getImageData(0, 0, w, h);

  // alpha
  const height = new Float32Array(w * h);
  for (let i = 0, p = 3; i < w * h; i++, p += 4) {
    height[i] = src.data[p] / 255;
  }
  // 坡度
  const hf = blurChannel(height, w, h, 2);
  const out = ictx.createImageData(w, h);
  const S = strength == null ? 1 : strength;
  // 光向
  const lx = -0.55, ly = -0.72, lz = 0.42;
  const ln = Math.hypot(lx, ly, lz);
  const Lx = lx / ln, Ly = ly / ln, Lz = lz / ln;
  const Z = 0.42;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const xm = x > 0 ? i - 1 : i;
      const xp = x < w - 1 ? i + 1 : i;
      const ym = y > 0 ? i - w : i;
      const yp = y < h - 1 ? i + w : i;
      const gx = (hf[xp] - hf[xm]) * 0.5;
      const gy = (hf[yp] - hf[ym]) * 0.5;
      if (gx === 0 && gy === 0) continue;
      const nx = -gx, ny = -gy, nz = Z;
      const nl = Math.hypot(nx, ny, nz);
      const dot = (nx * Lx + ny * Ly + nz * Lz) / nl;
      const diff = dot - Lz;
      const p = i * 4;
      if (diff > 0) {
        const a = Math.min(1, diff * 1.5 * S);
        out.data[p] = 255; out.data[p + 1] = 253; out.data[p + 2] = 246;
        out.data[p + 3] = Math.round(a * 64);
      } else {
        const a = Math.min(1, -diff * 1.35 * S);
        out.data[p] = 52; out.data[p + 1] = 43; out.data[p + 2] = 26;
        out.data[p + 3] = Math.round(a * 52);
      }
    }
  }

  const lit = document.createElement('canvas');
  lit.width = w; lit.height = h;
  lit.getContext('2d').putImageData(out, 0, 0);
  return lit;
}

/** 弧排 */
function arcText(ctx, text, cx, cy, radius, centerAngle, tracking, flip) {
  const chars = [...(text == null ? '' : String(text))];
  let total = 0;
  const widths = chars.map((c) => {
    const w = ctx.measureText(c).width;
    total += w + tracking;
    return w;
  });
  total -= tracking;
  const sweep = total / radius;
  const dir = flip ? -1 : 1;
  let a = centerAngle - (dir * sweep) / 2;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < chars.length; i++) {
    const step = (widths[i] + tracking) / radius;
    const mid = a + (dir * step) / 2;
    ctx.save();
    ctx.translate(cx + radius * Math.cos(mid), cy + radius * Math.sin(mid));
    ctx.rotate(mid + (flip ? -Math.PI / 2 : Math.PI / 2));
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    a += dir * step;
  }
  ctx.restore();
}


function globeMark(ctx, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = GOLD_DEEP;
  ctx.lineWidth = 0.9;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  for (const k of [0.32, 0.66]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * k, r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.stroke();
  for (const f of [-0.55, 0, 0.55]) {
    const y = cy + r * f;
    const half = r * Math.sqrt(Math.max(0, 1 - f * f));
    ctx.beginPath();
    ctx.moveTo(cx - half, y);
    ctx.lineTo(cx + half, y);
    ctx.stroke();
  }
  ctx.restore();
}

function embossedSeal(ctx, cx, cy, r, cnName, latinName, label) {
  ctx.save();
  ctx.save();
  ctx.strokeStyle = GOLD_DEEP;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 0.8;
  const scallops = 36;
  for (let i = 0; i < scallops; i++) {
    const a = (i / scallops) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx + r * 1.045 * Math.cos(a), cy + r * 1.045 * Math.sin(a), r * 0.045, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  const metal = ctx.createRadialGradient(cx - r * 0.42, cy - r * 0.48, r * 0.06, cx, cy, r * 1.04);
  metal.addColorStop(0.00, '#fffbe9');
  metal.addColorStop(0.18, '#f6ead0');
  metal.addColorStop(0.38, '#e6d6a2');
  metal.addColorStop(0.56, '#d8c48a');
  metal.addColorStop(0.72, '#c6ab6c');
  metal.addColorStop(0.88, '#b59a55');
  metal.addColorStop(1.00, '#9d8443');
  ctx.fillStyle = metal;
  ctx.globalAlpha = 0.93;
  ctx.shadowColor = 'rgba(64,43,15,0.28)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 5);
  const spec = ctx.createLinearGradient(0, -r, 0, r);
  spec.addColorStop(0.00, 'rgba(255,255,255,0)');
  spec.addColorStop(0.28, 'rgba(255,255,255,0.46)');
  spec.addColorStop(0.39, 'rgba(255,255,255,0.08)');
  spec.addColorStop(0.56, 'rgba(105,75,24,0.16)');
  spec.addColorStop(0.73, 'rgba(255,246,205,0.20)');
  spec.addColorStop(1.00, 'rgba(120,96,40,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  const foilRand = rng(hashSeed('foil|' + cnName));
  ctx.lineWidth = 0.32;
  for (let i = 0; i < 92; i++) {
    const x = (foilRand() - 0.5) * r * 1.8;
    const y = (foilRand() - 0.5) * r * 1.8;
    ctx.globalAlpha = 0.08 + foilRand() * 0.16;
    ctx.strokeStyle = foilRand() > 0.42 ? '#fff7d4' : '#76521d';
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + foilRand() * 5 + 1, y + (foilRand() - 0.5) * 1.5); ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.lineWidth = r * 0.035;
  ctx.strokeStyle = 'rgba(255,252,236,0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.985, Math.PI * 0.78, Math.PI * 1.72);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(92,72,26,0.42)';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.985, Math.PI * 1.80, Math.PI * 0.70);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = GOLD_DEEP;
  for (const [rr, lw, al] of [
    [r, 1.7, 0.95], [r * 0.93, 0.7, 0.6],
    [r * 0.60, 0.9, 0.8], [r * 0.545, 0.5, 0.45],
  ]) {
    ctx.lineWidth = lw;
    ctx.globalAlpha = al;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineWidth = 0.7;
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 132; i++) {
    const a = (i / 132) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + (r - 1) * Math.cos(a), cy + (r - 1) * Math.sin(a));
    ctx.lineTo(cx + (r - r * 0.058) * Math.cos(a), cy + (r - r * 0.058) * Math.sin(a));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  rosette(ctx, cx, cy, r * 0.4, {
    petals: 9, curves: 14, depth: 0.26, beat: 23,
    color: GOLD_DEEP, alpha: 0.4, width: 0.45, inner: 0.5,
  });
  globeMark(ctx, cx, cy, r * 0.2);
  ctx.fillStyle = GOLD_DEEP;
  ctx.font = font(CJK_WEIGHT, r * 0.21, F_CJK);
  arcText(ctx, cnName, cx, cy, r * 0.77, -Math.PI / 2, r * 0.038, false);
  ctx.font = font('', r * 0.132, F_LATIN);
  arcText(ctx, latinName.toUpperCase(), cx, cy, r * 0.775, Math.PI / 2, r * 0.027, true);
  ctx.restore();

  if (label) {
    ctx.save();
    ctx.fillStyle = GOLD_DEEP;
    ctx.font = font('', 11.5, F_LATIN);
    ctx.textBaseline = 'middle';
    tracked(ctx, label, cx, cy + r + 27, 2.2, 'center');
    ctx.restore();
  }
}

/** 金属箔的窄段高光，避免统一土黄色造成塑料感 */
function foilGradient(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0.00, '#6f4e1c');
  g.addColorStop(0.18, '#c09b4e');
  g.addColorStop(0.34, '#f2dfa0');
  g.addColorStop(0.43, '#a87b2e');
  g.addColorStop(0.62, '#d7b866');
  g.addColorStop(0.78, '#fff0b5');
  g.addColorStop(1.00, '#7a551d');
  return g;
}

function foilRule(ctx, x0, y0, x1, y1, width, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha == null ? 0.88 : alpha;
  ctx.strokeStyle = foilGradient(ctx, x0, y0, x1, y1 + 90);
  ctx.lineWidth = width || 1.2;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.globalAlpha *= 0.5;
  ctx.strokeStyle = '#fff8da';
  ctx.lineWidth = 0.45;
  ctx.beginPath(); ctx.moveTo(x0, y0 - 0.8); ctx.lineTo(x1, y1 - 0.8); ctx.stroke();
  ctx.restore();
}

/** 非官方、抽象化的典藏纹章 */
function crestMark(ctx, cx, cy, r) {
  ctx.save();
  rosette(ctx, cx, cy, r * 1.55, {
    petals: 12, curves: 12, depth: 0.16, beat: 29,
    color: GOLD_DEEP, alpha: 0.26, width: 0.45, inner: 0.76,
  });
  ctx.strokeStyle = GOLD_DEEP;
  ctx.fillStyle = GOLD;
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.globalAlpha = 0.68;
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(cx + dir * 8, cy + r * 0.9);
    ctx.quadraticCurveTo(cx + dir * r * 1.25, cy + r * 0.9, cx + dir * r * 1.55, cy - r * 0.15);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      leaf(ctx, cx + dir * (r * 0.48 + t * r * 0.86), cy + r * 0.63 - t * r * 0.63,
        r * 0.36, r * 0.09, dir > 0 ? -0.88 - t * 0.25 : Math.PI + 0.88 + t * 0.25);
    }
    ctx.restore();
  }
  const metal = foilGradient(ctx, cx - r, cy - r, cx + r, cy + r);
  ctx.globalAlpha = 0.94;
  ctx.fillStyle = metal;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = GOLD_DEEP;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = font('bold', r * 0.48, F_LATIN);
  tracked(ctx, 'ICP', cx, cy - 1, 1.2, 'center');
  ctx.font = font('', r * 0.16, F_LATIN);
  tracked(ctx, 'ARCHIVE', cx, cy + r * 0.42, 1.1, 'center');
  ctx.restore();
}

/** 只在登记事项区出现的雕版浓淡线条 */
function securityPanel(ctx, x, y, w, h) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const wash = ctx.createRadialGradient(x + w * 0.5, y + h * 0.45, 10,
    x + w * 0.5, y + h * 0.45, w * 0.52);
  wash.addColorStop(0, 'rgba(255,255,255,0.18)');
  wash.addColorStop(0.65, 'rgba(255,255,255,0.035)');
  wash.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = wash; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 0.45;
  for (let i = 0; i < 62; i++) {
    const yy = y + (i / 61) * h;
    ctx.globalAlpha = 0.018 + 0.018 * Math.sin((i / 61) * Math.PI);
    ctx.beginPath();
    ctx.moveTo(x - 20, yy);
    ctx.bezierCurveTo(x + w * 0.28, yy - 42 + i * 0.5,
      x + w * 0.68, yy + 48 - i * 0.55, x + w + 20, yy - 4);
    ctx.stroke();
  }
  ctx.restore();
}

function roughCircle(ctx, cx, cy, r, width, rand) {
  ctx.beginPath();
  const steps = 220;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wobble = Math.sin(a * 7) * 0.32 + Math.sin(a * 19) * 0.16 + (rand() - 0.5) * 0.52;
    const rr = r + wobble;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.stroke();
}

/** 独立透明图层做印泥缺损，避免做旧擦除证书底纹 */
function vermilionSeal(ctx, cx, cy, r, issuer, seedText) {
  const S = 512;
  const stamp = document.createElement('canvas');
  stamp.width = stamp.height = S;
  const sc = stamp.getContext('2d');
  const k = S / (r * 2);
  const rand = rng(hashSeed('vermilion|' + seedText));
  sc.setTransform(k, 0, 0, k, 0, 0);
  sc.strokeStyle = RED;
  sc.fillStyle = RED;
  sc.globalAlpha = 0.91;
  roughCircle(sc, r, r, r * 0.91, r * 0.042, rand);
  sc.globalAlpha = 0.78;
  roughCircle(sc, r, r, r * 0.82, r * 0.014, rand);
  sc.globalAlpha = 0.88;
  sc.font = font(CJK_WEIGHT, r * 0.19, F_CJK);
  arcText(sc, (issuer || '网站备案信息中心').slice(0, 12), r, r, r * 0.665,
    -Math.PI / 2, r * 0.014, false);
  sc.font = font('', r * 0.082, F_LATIN);
  arcText(sc, 'COMMEMORATIVE ARCHIVE', r, r, r * 0.69,
    Math.PI / 2, r * 0.014, true);
  sc.textAlign = 'center'; sc.textBaseline = 'middle';
  sc.font = font(CJK_WEIGHT, r * 0.29, F_CJK);
  tracked(sc, '备 案', r, r - r * 0.17, r * 0.055, 'center');
  tracked(sc, '纪 念', r, r + r * 0.18, r * 0.055, 'center');
  sc.lineWidth = r * 0.012;
  sc.globalAlpha = 0.64;
  for (const yy of [r - r * 0.39, r + r * 0.40]) {
    sc.beginPath(); sc.moveTo(r - r * 0.30, yy); sc.lineTo(r + r * 0.30, yy); sc.stroke();
  }
  for (const xx of [r - r * 0.43, r + r * 0.43]) {
    sc.save(); sc.translate(xx, r); sc.rotate(Math.PI / 4);
    sc.strokeRect(-r * 0.035, -r * 0.035, r * 0.07, r * 0.07); sc.restore();
  }

  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1650; i++) {
    const x = rand() * S, y = rand() * S;
    const size = 0.25 + Math.pow(rand(), 2) * 2.3;
    sc.globalAlpha = 0.10 + rand() * 0.42;
    sc.fillRect(x, y, size * (0.5 + rand()), size);
  }
  sc.lineWidth = 0.65;
  for (let i = 0; i < 70; i++) {
    const x = rand() * S, y = rand() * S;
    sc.globalAlpha = 0.08 + rand() * 0.18;
    sc.beginPath(); sc.moveTo(x, y);
    sc.lineTo(x + (rand() - 0.5) * 22, y + (rand() - 0.5) * 4); sc.stroke();
  }
  sc.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.065);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.88;
  ctx.drawImage(stamp, -r, -r, r * 2, r * 2);
  ctx.restore();
}

/** 装饰性档案条痕，不冒充可查询二维码 */
function archiveBarcode(ctx, text, cx, y, w, h) {
  const rand = rng(hashSeed('archive-bars|' + text));
  const widths = [];
  let total = 0;
  for (let i = 0; i < 72; i++) {
    const bw = 0.55 + Math.floor(rand() * 4) * 0.42;
    widths.push(bw); total += bw + 0.55;
  }
  const unit = w / total;
  let x = cx - w / 2;
  ctx.save();
  ctx.globalAlpha = 0.58;
  for (let i = 0; i < widths.length; i++) {
    ctx.fillStyle = i % 13 === 0 ? RED : INK;
    const bh = i % 9 === 0 ? h : h * (0.70 + rand() * 0.22);
    ctx.fillRect(x, y + h - bh, Math.max(0.45, widths[i] * unit), bh);
    x += (widths[i] + 0.55) * unit;
  }
  ctx.restore();
}

function rgbaFromHex(hex, a) {
  const h = String(hex || '#000000').replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  return `rgba(${r},${g},${b},${a})`;
}

function bezierPt(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

/** 飞天飘带：沿三次贝塞尔生成可扭转宽窄的绸带 */
function flyingRibbon(ctx, p0, p1, p2, p3, opts) {
  const o = Object.assign({
    width: 20, color: LINE, alpha: 0.10, edge: null,
    freq: 3, phase: 0, segments: 130, highlight: '#fff8e6'
  }, opts);
  const N = o.segments;
  const top = [], bot = [], mid = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const p = bezierPt(p0, p1, p2, p3, t);
    const d = bezierPt(p0, p1, p2, p3, Math.min(1, t + 0.001));
    const tx = d.x - p.x, ty = d.y - p.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len, ny = tx / len;
    const w = o.width * (0.5 + 0.5 * Math.sin(t * Math.PI * o.freq + o.phase));
    top.push({ x: p.x + nx * w / 2, y: p.y + ny * w / 2 });
    bot.push({ x: p.x - nx * w / 2, y: p.y - ny * w / 2 });
    mid.push({ x: p.x, y: p.y, w });
  }
  ctx.save();
  ctx.lineJoin = 'round';
  const grad = ctx.createLinearGradient(p0.x, p0.y, p3.x, p3.y);
  grad.addColorStop(0.00, rgbaFromHex(o.color, o.alpha * 0.35));
  grad.addColorStop(0.40, rgbaFromHex(o.color, o.alpha));
  grad.addColorStop(0.62, rgbaFromHex(o.highlight, o.alpha * 0.65));
  grad.addColorStop(1.00, rgbaFromHex(o.color, o.alpha * 0.5));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(top[0].x, top[0].y);
  for (let i = 1; i < top.length; i++) ctx.lineTo(top[i].x, top[i].y);
  for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i].x, bot[i].y);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = o.alpha * 1.4;
  ctx.strokeStyle = rgbaFromHex(o.edge || o.color, 1);
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(top[0].x, top[0].y);
  for (let i = 1; i < top.length; i++) ctx.lineTo(top[i].x, top[i].y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bot[0].x, bot[0].y);
  for (let i = 1; i < bot.length; i++) ctx.lineTo(bot[i].x, bot[i].y);
  ctx.stroke();

  ctx.globalAlpha = o.alpha * 0.45;
  ctx.strokeStyle = rgbaFromHex(o.highlight, 1);
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  ctx.moveTo(mid[0].x, mid[0].y);
  for (let i = 1; i < mid.length; i++) ctx.lineTo(mid[i].x, mid[i].y);
  ctx.stroke();
  ctx.restore();
}

/** 敦煌云气纹：卷草 + 内螺旋 */
function cloudScroll(ctx, x, y, s, angle, opts) {
  const o = Object.assign({ color: GOLD_DEEP, alpha: 0.5, width: 1 }, opts);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(s, s);
  ctx.strokeStyle = o.color;
  ctx.fillStyle = o.color;
  ctx.globalAlpha = o.alpha;
  ctx.lineWidth = o.width;
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(0.9, -0.05, 1.35, -0.8, 0.45, -1.05);
  ctx.bezierCurveTo(-0.5, -1.0, -0.95, -0.25, -0.6, 0.25);
  ctx.bezierCurveTo(-0.35, 0.55, 0.2, 0.55, 0.5, 0.3);
  ctx.stroke();

  ctx.beginPath();
  for (let t = 0; t <= 2.6 * Math.PI; t += 0.1) {
    const r = 0.17 * Math.max(0.25, t);
    const px = 0.32 - r * Math.sin(t);
    const py = -0.55 + r * Math.cos(t);
    t === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0.7, -0.2);
  ctx.bezierCurveTo(1.1, -0.35, 1.28, -0.05, 1.05, 0.12);
  ctx.stroke();
  ctx.restore();
}

/** 莲花背光 / 头光：环 + 莲瓣 + 光芒 */
function lotusHalo(ctx, cx, cy, r, opts) {
  const o = Object.assign({ petals: 24, rings: 4, color: GOLD_DEEP, alpha: 0.06, rays: true }, opts);
  ctx.save();
  ctx.strokeStyle = o.color;
  ctx.fillStyle = o.color;
  ctx.lineWidth = 0.6;
  for (let k = 1; k <= o.rings; k++) {
    ctx.globalAlpha = o.alpha * (1.25 - k * 0.22);
    ctx.beginPath();
    ctx.arc(cx, cy, r * k / o.rings, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = o.alpha * 1.3;
  for (let i = 0; i < o.petals; i++) {
    const a = (i / o.petals) * Math.PI * 2;
    const a2 = a + Math.PI / o.petals;
    const ir = r * 0.62, or = r;
    const mx = cx + or * 1.06 * Math.cos((a + a2) / 2);
    const my = cy + or * 1.06 * Math.sin((a + a2) / 2);
    ctx.beginPath();
    ctx.moveTo(cx + ir * Math.cos(a), cy + ir * Math.sin(a));
    ctx.quadraticCurveTo(mx, my, cx + ir * Math.cos(a2), cy + ir * Math.sin(a2));
    ctx.stroke();
  }
  if (o.rays) {
    ctx.globalAlpha = o.alpha * 0.65;
    ctx.lineWidth = 0.4;
    for (let i = 0; i < o.petals * 2; i++) {
      const a = (i / (o.petals * 2)) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + r * 1.02 * Math.cos(a), cy + r * 1.02 * Math.sin(a));
      ctx.lineTo(cx + r * 1.16 * Math.cos(a), cy + r * 1.16 * Math.sin(a));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 电路卷草：正交走线 + 节点，古典云气渐变为数字网络 */
function circuitFiligree(ctx, x, y, s, seed, opts) {
  const o = Object.assign({ color: LINE, alpha: 0.12, steps: 20 }, opts);
  const rand = rng(hashSeed('circuit|' + seed));
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let px = 0, py = 0, dir = Math.floor(rand() * 4);
  const pts = [{ x: 0, y: 0 }];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = o.color;
  ctx.fillStyle = o.color;
  ctx.globalAlpha = o.alpha;
  ctx.lineWidth = 0.7;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let i = 0; i < o.steps; i++) {
    const len = 4 + rand() * 12;
    const [dx, dy] = dirs[dir];
    px += dx * len; py += dy * len;
    ctx.lineTo(px, py);
    pts.push({ x: px, y: py });
    if (rand() < 0.45) dir = (dir + (rand() < 0.5 ? 1 : 3)) % 4;
  }
  ctx.stroke();
  for (let i = 1; i < pts.length; i++) {
    if (rand() < 0.55) {
      ctx.globalAlpha = o.alpha * 1.6;
      if (rand() < 0.5) { ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 1.1, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.fillRect(pts[i].x - 1, pts[i].y - 1, 2, 2); }
      if (rand() < 0.3) {
        const bdir = (dir + 1) % 4;
        const blen = 3 + rand() * 6;
        ctx.globalAlpha = o.alpha * 0.8;
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[i].x + dirs[bdir][0] * blen, pts[i].y + dirs[bdir][1] * blen);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/** 星座网络：稀疏节点与连线，象征现代互联 */
function constellationWeb(ctx, w, h, seed, opts) {
  const o = Object.assign({ color: LINE, alpha: 0.04, nodes: 42, maxDist: 120 }, opts);
  const rand = rng(hashSeed('star|' + seed));
  const pts = [];
  for (let i = 0; i < o.nodes; i++) pts.push({ x: rand() * w, y: rand() * h });
  ctx.save();
  ctx.strokeStyle = o.color;
  ctx.fillStyle = o.color;
  ctx.lineWidth = 0.4;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d < o.maxDist) {
        ctx.globalAlpha = o.alpha * (1 - d / o.maxDist);
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = o.alpha * 2.2;
  for (let i = 0; i < pts.length; i += 2) {
    ctx.fillRect(pts[i].x - 0.6, pts[i].y - 0.6, 1.2, 1.2);
  }
  ctx.restore();
}

/** 连续云带：长线 + 钩卷，不用重复的圆团 */
function cloudBand(ctx, y, opts) {
  const o = Object.assign({
    x0: 110, x1: W - 110, alpha: 0.18,
    color: GOLD_DEEP, alt: LINE, amp: 16, flip: 1
  }, opts);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let k = 0; k < 3; k++) {
    const yy = y + (k - 1) * 6.5 * o.flip;
    ctx.strokeStyle = k === 1 ? o.alt : o.color;
    ctx.globalAlpha = o.alpha * (k === 1 ? 0.78 : 1);
    ctx.lineWidth = k === 1 ? 0.7 : 0.85;
    ctx.beginPath();
    ctx.moveTo(o.x0, yy);
    ctx.bezierCurveTo(o.x0 + 190, yy - o.amp * o.flip,
      o.x0 + 340, yy + o.amp * o.flip, o.x0 + 520, yy);
    ctx.bezierCurveTo(o.x0 + 700, yy - o.amp * o.flip,
      o.x0 + 850, yy + o.amp * o.flip, o.x1, yy);
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    const cx = o.x0 + (o.x1 - o.x0) * t;
    const cy = y + (i % 2 === 0 ? -3 : 4) * o.flip;
    const dir = i % 2 === 0 ? 1 : -1;
    ctx.strokeStyle = i % 2 === 0 ? o.color : o.alt;
    ctx.globalAlpha = o.alpha * 0.9;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy + 3 * o.flip);
    ctx.bezierCurveTo(cx - 10, cy - 11 * o.flip, cx + 4, cy - 9 * o.flip, cx + 6, cy - 2 * o.flip);
    ctx.stroke();
    ctx.beginPath();
    for (let s = 0; s <= 34; s++) {
      const q = s / 34;
      const rr = 8 * (1 - q) + 0.8;
      const a = dir * q * Math.PI * 2.15 + (dir > 0 ? Math.PI : 0);
      const px = cx + 6 + rr * Math.cos(a);
      const py = cy - 2 * o.flip + rr * 0.62 * Math.sin(a) * o.flip;
      s === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** 电路横饰带：数字时代不是散点，而是一排有序接口 */
function circuitFrieze(ctx, y, count, seed, opts) {
  const o = Object.assign({ x0: 170, x1: W - 170, alpha: 0.16, color: LINE }, opts);
  const rand = rng(hashSeed('circuit-frieze|' + seed));
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const x = o.x0 + (o.x1 - o.x0) * t;
    const cx = x + (rand() - 0.5) * 10;
    ctx.save();
    ctx.strokeStyle = o.color;
    ctx.fillStyle = o.color;
    ctx.globalAlpha = o.alpha;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(cx - 18, y);
    ctx.lineTo(cx - 6, y);
    ctx.lineTo(cx - 6, y - 7);
    ctx.lineTo(cx + 6, y - 7);
    ctx.lineTo(cx + 6, y);
    ctx.lineTo(cx + 18, y);
    ctx.stroke();
    ctx.globalAlpha = o.alpha * 1.6;
    ctx.beginPath(); ctx.arc(cx - 6, y - 7, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx + 6 - 1.2, y - 7 - 1.2, 2.4, 2.4);
    ctx.restore();
  }
}

/** 经纬式艺术线网：确定的曲线族、放射线与菱格，不做随机噪点 */
function silkGround(ctx, w, h, tech) {
  ctx.save();
  ctx.lineCap = 'round';

  // 横向水波式等高线：有固定相位，不是随机抖线
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 0.42;
  for (let i = 0; i < 17; i++) {
    const y0 = 130 + i * ((h - 260) / 16);
    ctx.globalAlpha = 0.030 + 0.012 * Math.sin((i / 16) * Math.PI);
    ctx.beginPath();
    for (let x = 108; x <= w - 108; x += 7) {
      const y = y0
        + 5.5 * Math.sin(x / 128 + i * 0.34)
        + 2.2 * Math.sin(x / 53 - i * 0.21);
      x === 108 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 纵向丝线：从顶到底的固定经线，微幅摆动
  ctx.strokeStyle = GOLD_DEEP;
  for (let i = 0; i < 13; i++) {
    const x = 112 + i * ((w - 224) / 12);
    ctx.globalAlpha = i % 3 === 0 ? 0.045 : 0.028;
    ctx.lineWidth = i % 3 === 0 ? 0.55 : 0.4;
    ctx.beginPath();
    ctx.moveTo(x, 96);
    ctx.bezierCurveTo(x + 36 * Math.sin(i * 0.7), 286,
      x - 42 * Math.cos(i * 0.5), 660, x + 16 * Math.sin(i * 0.9), h - 96);
    ctx.stroke();
  }

  // 中央放射线：与飞天纹章共用圆心，形成“光—线”关系
  ctx.strokeStyle = tech;
  ctx.lineWidth = 0.38;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const x0 = w / 2 + 246 * Math.cos(a);
    const y0 = 488 + 246 * Math.sin(a);
    const x1 = w / 2 + Math.max(w, h) * 0.72 * Math.cos(a + 0.025);
    const y1 = 488 + Math.max(w, h) * 0.72 * Math.sin(a + 0.025);
    ctx.globalAlpha = i % 4 === 0 ? 0.055 : 0.028;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 + 18 * Math.sin(a * 2), (y0 + y1) / 2 - 18 * Math.cos(a * 2), x1, y1);
    ctx.stroke();
  }

  // 上下窄带菱格：规则交织，明确是工艺线而非乱线
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 0.35;
  for (const [ya, yb] of [[112, 164], [h - 164, h - 112]]) {
    for (let x = 120; x < w - 120; x += 26) {
      ctx.globalAlpha = 0.035;
      ctx.beginPath();
      ctx.moveTo(x, (ya + yb) / 2);
      ctx.lineTo(x + 13, ya);
      ctx.lineTo(x + 26, (ya + yb) / 2);
      ctx.lineTo(x + 13, yb);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 飞天纹章：抽象飞姿 + 头光 + 双披帛 + 莲座，不描脸，只取势 */
function apsaraEmblem(ctx, cx, cy, r, opts) {
  const o = Object.assign({
    ink: INK, gold: GOLD_DEEP, tech: LINE,
    alpha: 0.12, haloAlpha: 0.10, scarfAlpha: 0.14
  }, opts);

  // 头光
  lotusHalo(ctx, cx, cy - r * 0.12, r * 0.66, {
    petals: 24, rings: 5, color: o.gold, alpha: o.haloAlpha, rays: true
  });

  // 飞姿：一条贯通的 S 势，头、身、腿只作线势，不作肖像
  ctx.save();
  ctx.strokeStyle = o.ink;
  ctx.globalAlpha = o.alpha;
  ctx.lineWidth = 1.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.10, cy - r * 0.40);
  ctx.bezierCurveTo(cx + r * 0.28, cy - r * 0.22,
    cx - r * 0.24, cy - r * 0.04, cx + r * 0.10, cy + r * 0.20);
  ctx.bezierCurveTo(cx + r * 0.30, cy + r * 0.34,
    cx + r * 0.04, cy + r * 0.48, cx - r * 0.16, cy + r * 0.38);
  ctx.stroke();

  // 发髻与头势
  ctx.beginPath();
  ctx.arc(cx + r * 0.11, cy - r * 0.43, r * 0.055, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + r * 0.11, cy - r * 0.50, r * 0.022, 0, Math.PI * 2);
  ctx.stroke();

  // 双臂托帛
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.03, cy - r * 0.18);
  ctx.quadraticCurveTo(cx - r * 0.30, cy - r * 0.16, cx - r * 0.48, cy - r * 0.30);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.05, cy - r * 0.10);
  ctx.quadraticCurveTo(cx + r * 0.38, cy - r * 0.02, cx + r * 0.54, cy + r * 0.10);
  ctx.stroke();
  ctx.restore();

  // 双披帛：绕着飞姿大跨度旋转
  flyingRibbon(ctx,
    { x: cx - r * 1.38, y: cy - r * 0.18 },
    { x: cx - r * 0.42, y: cy - r * 0.78 },
    { x: cx + r * 0.62, y: cy + r * 0.42 },
    { x: cx + r * 1.36, y: cy - r * 0.06 },
    { width: r * 0.20, color: o.gold, alpha: o.scarfAlpha, freq: 2.6, phase: 0.8 });
  flyingRibbon(ctx,
    { x: cx + r * 1.34, y: cy + r * 0.34 },
    { x: cx + r * 0.38, y: cy + r * 0.86 },
    { x: cx - r * 0.66, y: cy + r * 0.10 },
    { x: cx - r * 1.30, y: cy + r * 0.54 },
    { width: r * 0.17, color: o.tech, alpha: o.scarfAlpha * 0.85, freq: 3.0, phase: 2.1 });

  // 莲座：六瓣大莲，接住飞势
  ctx.save();
  ctx.strokeStyle = o.gold;
  ctx.globalAlpha = o.alpha * 1.05;
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.18 + i * 0.128);
    const rr = r * 0.68;
    const x1 = cx + rr * Math.cos(a), y1 = cy + rr * Math.sin(a);
    const x2 = cx + rr * 1.28 * Math.cos(a), y2 = cy + rr * 1.28 * Math.sin(a);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx + rr * 1.18 * Math.cos(a + 0.06), cy + rr * 1.18 * Math.sin(a + 0.06), x2, y2);
    ctx.stroke();
  }
  ctx.restore();

  // 数字头光：一圈节点接口，古典头光现代转译
  ctx.save();
  ctx.strokeStyle = o.tech;
  ctx.fillStyle = o.tech;
  ctx.lineWidth = 0.55;
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rr = r * 0.78;
    const x = cx + rr * Math.cos(a), y = cy - r * 0.12 + rr * Math.sin(a);
    ctx.globalAlpha = o.alpha * 1.5;
    if (i % 3 === 0) { ctx.beginPath(); ctx.arc(x, y, 1.25, 0, Math.PI * 2); ctx.fill(); }
    else if (i % 3 === 1) { ctx.fillRect(x - 1, y - 1, 2, 2); }
    else {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + rr * 0.035 * Math.cos(a), cy - r * 0.12 + (y - cy + r * 0.12) + rr * 0.035 * Math.sin(a));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 矿色晕染：先把“壁画底色”铺出来，线条才有依附 */
function muralWash(ctx, w, h, d) {
  const washes = [
    { x: w * 0.50, y: 306, r: 390, colors: [['rgba(96,146,150,0.13)', 0], ['rgba(196,164,112,0.10)', .45], ['rgba(255,251,240,0)', 1]] },
    { x: w * 0.18, y: 224, r: 250, colors: [['rgba(175,148,86,0.12)', 0], ['rgba(255,251,240,0)', 1]] },
    { x: w * 0.82, y: 258, r: 250, colors: [['rgba(88,124,140,0.11)', 0], ['rgba(255,251,240,0)', 1]] },
    { x: w * 0.30, y: 742, r: 300, colors: [['rgba(160,84,64,0.08)', 0], ['rgba(255,251,240,0)', 1]] },
    { x: w * 0.70, y: 766, r: 300, colors: [['rgba(74,127,134,0.08)', 0], ['rgba(255,251,240,0)', 1]] },
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  for (const item of washes) {
    const g = ctx.createRadialGradient(item.x, item.y, item.r * 0.08, item.x, item.y, item.r);
    for (const [color, stop] of item.colors) g.addColorStop(stop, color);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 明确可辨的莲座：花瓣、莲心、莲子，不做“意思一下”的弧线 */
function lotusBloom(ctx, cx, cy, r, opts) {
  const o = Object.assign({
    petals: 12, color: GOLD_DEEP, alpha: 0.20, fillAlpha: 0.045,
    coreColor: INK, coreAlpha: 0.14
  }, opts);
  ctx.save();
  const spread = (Math.PI / o.petals) * 1.18;
  for (let i = 0; i < o.petals; i++) {
    const a = -Math.PI / 2 + (i / o.petals) * Math.PI * 2;
    const len = r * (i % 2 === 0 ? 1 : 0.80);
    const baseR = r * 0.16;
    const midR = r * 0.60;
    const p0 = { x: cx + baseR * Math.cos(a), y: cy + baseR * Math.sin(a) };
    const tip = { x: cx + len * Math.cos(a), y: cy + len * Math.sin(a) };
    const c1 = { x: cx + midR * Math.cos(a - spread), y: cy + midR * Math.sin(a - spread) };
    const c2 = { x: cx + midR * Math.cos(a + spread), y: cy + midR * Math.sin(a + spread) };
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(c1.x, c1.y, tip.x, tip.y);
    ctx.quadraticCurveTo(c2.x, c2.y, p0.x, p0.y);
    ctx.closePath();
    ctx.fillStyle = rgbaFromHex(o.color, o.fillAlpha);
    ctx.fill();
    ctx.strokeStyle = rgbaFromHex(o.color, o.alpha);
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }
  ctx.fillStyle = rgbaFromHex(o.coreColor, o.coreAlpha);
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rgbaFromHex(o.color, o.alpha * 1.4);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const rr = r * (i % 2 ? 0.10 : 0.055);
    ctx.beginPath();
    ctx.arc(cx + rr * Math.cos(a), cy + rr * Math.sin(a), Math.max(0.7, r * 0.018), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 数字环：正交走线绕成一圈，节点密实，电路感明确 */
function circuitRing(ctx, cx, cy, r, opts) {
  const o = Object.assign({ color: LINE, alpha: 0.20, nodes: 20 }, opts);
  const pts = [];
  for (let i = 0; i < o.nodes; i++) {
    const a = (i / o.nodes) * Math.PI * 2;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  ctx.save();
  ctx.strokeStyle = o.color;
  ctx.fillStyle = o.color;
  ctx.globalAlpha = o.alpha;
  ctx.lineWidth = 0.8;
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i - 1].x, pts[i].y);
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[0].y);
  ctx.stroke();
  for (let i = 0; i < pts.length; i++) {
    ctx.globalAlpha = o.alpha * (i % 4 === 0 ? 2.0 : 1.25);
    if (i % 4 === 0) {
      ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 1.8, 0, Math.PI * 2); ctx.fill();
    } else if (i % 4 === 2) {
      ctx.fillRect(pts[i].x - 1.2, pts[i].y - 1.2, 2.4, 2.4);
    }
    if (i % 5 === 0) {
      const a = (i / o.nodes) * Math.PI * 2;
      ctx.globalAlpha = o.alpha * 0.8;
      ctx.beginPath();
      ctx.moveTo(pts[i].x, pts[i].y);
      ctx.lineTo(pts[i].x + r * 0.13 * Math.cos(a), pts[i].y + r * 0.13 * Math.sin(a));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** 侧栏电路：左右两条纵向数字脉络，可见但不压文字 */
function circuitWeave(ctx, w, h, tech, seed) {
  for (let i = 0; i < 5; i++) {
    circuitFiligree(ctx, 132, 210 + i * 118, 1.35, seed + '-L' + i,
      { color: tech, alpha: 0.22, steps: 17 });
    circuitFiligree(ctx, w - 132, 210 + i * 118, 1.35, seed + '-R' + i,
      { color: tech, alpha: 0.22, steps: 17 });
  }
}

/** 丝带组：宽窄、冷暖、前后三层交叠，不再是两条孤线 */
function ribbonBundle(ctx, w, h, gold, ink, tech) {
  const cx = w / 2;
  const ribbons = [
    {
      p: [{ x: -50, y: 176 }, { x: 320, y: 332 }, { x: 520, y: 208 }, { x: cx + 18, y: 356 }],
      o: { width: 34, color: gold, alpha: 0.16, freq: 1.9, phase: 0.3 }
    },
    {
      p: [{ x: w + 50, y: 210 }, { x: w - 310, y: 360 }, { x: w - 520, y: 256 }, { x: cx - 18, y: 372 }],
      o: { width: 30, color: tech, alpha: 0.15, freq: 2.1, phase: 1.5 }
    },
    {
      p: [{ x: -40, y: 700 }, { x: 260, y: 600 }, { x: 500, y: 690 }, { x: cx - 40, y: 620 }],
      o: { width: 26, color: ink, alpha: 0.13, freq: 2.6, phase: 2.2 }
    },
    {
      p: [{ x: w + 40, y: 680 }, { x: w - 260, y: 590 }, { x: w - 500, y: 706 }, { x: cx + 40, y: 628 }],
      o: { width: 26, color: gold, alpha: 0.13, freq: 2.4, phase: 0.9 }
    },
    {
      p: [{ x: 110, y: -20 }, { x: 250, y: 190 }, { x: 520, y: 310 }, { x: cx, y: 430 }],
      o: { width: 18, color: tech, alpha: 0.17, freq: 3.4, phase: 1.1 }
    },
    {
      p: [{ x: w - 110, y: -20 }, { x: w - 250, y: 190 }, { x: w - 520, y: 310 }, { x: cx, y: 438 }],
      o: { width: 18, color: gold, alpha: 0.17, freq: 3.4, phase: 2.6 }
    },
    {
      p: [{ x: 100, y: h + 20 }, { x: 300, y: 790 }, { x: 520, y: 700 }, { x: cx - 20, y: 640 }],
      o: { width: 16, color: gold, alpha: 0.14, freq: 3.8, phase: 0.2 }
    },
    {
      p: [{ x: w - 100, y: h + 20 }, { x: w - 300, y: 790 }, { x: w - 520, y: 700 }, { x: cx + 20, y: 650 }],
      o: { width: 16, color: tech, alpha: 0.14, freq: 3.8, phase: 1.9 }
    },
  ];
  for (const r of ribbons) flyingRibbon(ctx, r.p[0], r.p[1], r.p[2], r.p[3], r.o);
}

/** 底纹总成：矿色底 + 成组丝带 + 可见电路 + 明确莲座 + 底层艺术线网 */
function muralBackground(ctx, w, h, d) {
  const tech = d.theme === 'verdant' ? '#2f5a55'
    : d.theme === 'aubergine' ? '#6a4a52' : '#3b6a72';

  muralWash(ctx, w, h, d);

  // 底层艺术线网：经纬线 + 放射线 + 菱格，先“织”后放主纹章
  silkGround(ctx, w, h, tech);
  circuitWeave(ctx, w, h, tech, d.icp || 'beian');
  ribbonBundle(ctx, w, h, GOLD_DEEP, LINE, tech);

  // 莲座先铺在纹章之后，花瓣和莲心可辨
  lotusBloom(ctx, w / 2, 488, 196, {
    petals: 14, color: GOLD_DEEP, alpha: 0.13, fillAlpha: 0.026, coreAlpha: 0.09
  });

  // 中央：飞天纹章作为底画原点
  apsaraEmblem(ctx, w / 2, 488, 214, {
    ink: INK, gold: GOLD_DEEP, tech,
    alpha: 0.18, haloAlpha: 0.13, scarfAlpha: 0.20
  });

  // 电路环：正交走线 + 节点，明确压在纹章外圈
  circuitRing(ctx, w / 2, 488, 246, { color: tech, alpha: 0.24, nodes: 20 });

  // 两侧莲座：让莲纹在留白区也能被看到
  lotusBloom(ctx, 118, 520, 48, {
    petals: 10, color: GOLD_DEEP, alpha: 0.26, fillAlpha: 0.075, coreAlpha: 0.16
  });
  lotusBloom(ctx, w - 118, 520, 48, {
    petals: 10, color: tech, alpha: 0.26, fillAlpha: 0.065, coreAlpha: 0.16
  });
  lotusBloom(ctx, w / 2, 842, 88, {
    petals: 12, color: GOLD_DEEP, alpha: 0.14, fillAlpha: 0.03, coreAlpha: 0.09
  });

  // 上下边界：连续云带与电路接口，收住画面
  cloudBand(ctx, 126, { alpha: 0.16, flip: 1 });
  circuitFrieze(ctx, h - 116, 5, 'bottom', { color: tech, alpha: 0.24 });
  cloudBand(ctx, h - 96, { alpha: 0.13, flip: -1 });
}

/**字段行*/
function fieldRow(ctx, cn, en, value, gutter, y, maxW) {
  const GAP = 28;
  const MIN_RULE = 132;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.globalAlpha = 0.88;
  ctx.font = font(CJK_WEIGHT, 17, F_CJK);
  tracked(ctx, cn, gutter - GAP, y, 1.1, 'right');
  ctx.fillStyle = INK_SOFT;
  ctx.globalAlpha = 0.72;
  ctx.font = font('', 8.8, F_LATIN);
  tracked(ctx, en.toUpperCase(), gutter - GAP, y + 14, 1.35, 'right');
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK;
  fitFont(ctx, value, maxW, 21.5, 12, F_CJK, CJK_WEIGHT, 0.8);
  const vw = trackedInk(ctx, value, gutter, y, 0.8, 'left', 'field:' + cn);
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.19;
  ctx.lineWidth = 0.65;
  ctx.beginPath();
  ctx.moveTo(gutter, y + 11);
  ctx.lineTo(gutter + Math.min(maxW, Math.max(MIN_RULE, vw + 16)), y + 11);
  ctx.stroke();
  ctx.globalAlpha = 0.32;
  ctx.fillStyle = GOLD_DEEP;
  ctx.fillRect(gutter - 4, y + 15.5, 8, 0.7);
  ctx.restore();
}

/** 证书验证号*/
function makeSerial(icp, owner, date) {
  const d = date ? new Date(date) : new Date();
  const dateStr = d.getFullYear() +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0');

  const src = `${icp}|${owner}|${date}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < src.length; i++) {
    h ^= src.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }

  const hex = h.toString(16).toUpperCase().padStart(8, '0');
  const code = hex.slice(2, 6);

  return `ICP-${dateStr}-${code}`;
}


function fmtDate(v) {
  if (!v) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? `${m[1]} 年 ${m[2]} 月 ${m[3]} 日` : v;
}

const FIELD_KEYS = ['owner', 'ownerType', 'icp', 'auditDate', 'websiteName',
  'domain', 'homepage', 'serviceContent', 'issuer', 'issueDate',
  'theme', 'grain', 'sealStyle'];
function drawInkLayer(d, dash, scale) {
  const s = scale;
  const ink = document.createElement('canvas');
  ink.width = Math.round(W * s);
  ink.height = Math.round(H * s);
  const ctx = ink.getContext('2d');
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.94;
  ctx.lineWidth = 1.15;
  ctx.strokeRect(30, 30, W - 60, H - 60);
  ctx.globalAlpha = 1;
  foilRule(ctx, 23, 23, W - 23, 23, 0.8, 0.62);
  foilRule(ctx, 23, H - 23, W - 23, H - 23, 0.8, 0.62);
  foilRule(ctx, 23, 23, 23, H - 23, 0.8, 0.52);
  foilRule(ctx, W - 23, 23, W - 23, H - 23, 0.8, 0.52);
  const bi = 50;
  const band = { curves: 8, freq: 30, freq2: 47, iris: true, alpha: 0.62, width: 0.52 };
  guillocheBand(ctx, bi, bi, W - bi, bi, 11, band);
  guillocheBand(ctx, bi, H - bi, W - bi, H - bi, 11, band);
  guillocheBand(ctx, bi, bi, bi, H - bi, 11, band);
  guillocheBand(ctx, W - bi, bi, W - bi, H - bi, 11, band);

  microtextFrame(ctx,
    'COMMEMORATIVE · NOT AN ADMINISTRATIVE LICENSE · VERIFY AT BEIAN.MIIT.GOV.CN',
    38, 38, W - 76, H - 76, 4.6, 0.40);
  beveledRect(ctx, 70, 70, W - 140, H - 140, 6);
  foilRule(ctx, 76, 76, W - 76, 76, 0.65, 0.54);
  foilRule(ctx, 76, H - 76, W - 76, H - 76, 0.65, 0.54);
  const fs = 62;
  filigreeCorner(ctx, 76, 76, fs, 1, 1);
  filigreeCorner(ctx, W - 76, 76, fs, -1, 1);
  filigreeCorner(ctx, 76, H - 76, fs, 1, -1);
  filigreeCorner(ctx, W - 76, H - 76, fs, -1, -1);
  crestMark(ctx, W / 2, 116, 25);

  ctx.save();
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 8.2, F_LATIN);
  tracked(ctx, 'PLATE 01 · COTTON RAG', 150, 111, 1.9, 'left');
  tracked(ctx, 'INTAGLIO / FOIL / VERMILION', W - 150, 111, 1.55, 'right');
  ctx.globalAlpha = 0.55;
  ctx.font = font('', 7.5, F_LATIN);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side < 0 ? 103 : W - 103, H / 2);
    ctx.rotate(side < 0 ? -Math.PI / 2 : Math.PI / 2);
    tracked(ctx, 'DIGITAL HERITAGE · PRIVATE COMMEMORATIVE EDITION', 0, 0, 2.15, 'center');
    ctx.restore();
  }
  ctx.restore();

  ctx.textBaseline = 'alphabetic';
  ctx.font = font(CJK_WEIGHT, 52, F_CJK);
  const drawTitle = () => tracked(ctx, '网站备案信息证书', W / 2, 192, 13.5, 'center');
  misregText(ctx, drawTitle);
  ctx.fillStyle = INK;
  trackedInk(ctx, '网站备案信息证书', W / 2, 192, 13.5, 'center', 'title');
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 14.5, F_LATIN);
  tracked(ctx, 'CERTIFICATE OF WEBSITE FILING INFORMATION', W / 2, 221, 4.2, 'center');
  ornamentDivider(ctx, W / 2, 247, 640);
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 14.5, F_CJK);
  tracked(ctx, '兹载明下列网站备案信息，特制此证，以志数字足迹；公开备案状态以主管部门公示为准',
    W / 2, 280, 0.8, 'center');
  ctx.globalAlpha = 0.72;
  ctx.font = font('', 8.2, F_LATIN);
  tracked(ctx, 'A PRIVATE KEEPSAKE FOR A DIGITAL PRESENCE · CRAFTED IN THE BROWSER',
    W / 2, 300, 1.9, 'center');
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 10.5, F_LATIN);
  tracked(ctx, 'ICP FILING NUMBER / 备案号', W / 2, 324, 2.6, 'center');
  const icpText = dash(d.icp);
  fitFont(ctx, icpText, 690, 45, 22, F_CJK, CJK_WEIGHT, 5);
  const drawIcp = () => tracked(ctx, icpText, W / 2, 372, 5, 'center');
  misregText(ctx, drawIcp);
  ctx.fillStyle = INK;
  trackedInk(ctx, icpText, W / 2, 372, 5, 'center', 'icp');
  latheUnderline(ctx, W / 2, 390, 480);
  foilRule(ctx, W / 2 - 116, 397, W / 2 + 116, 397, 0.8, 0.76);

  for (const dx of [-320, 320]) {
    rosette(ctx, W / 2 + dx, 360, 15, {
      petals: 8, curves: 9, depth: 0.3,
      color: GOLD_DEEP, alpha: 0.5, width: 0.45, inner: 0.32,
    });
  }

  /* ---------- 数据 ---------- */
  const pX = 150, pY = 420, pW = W - 300, pH = 338;
  securityPanel(ctx, pX, pY, pW, pH);
  ctx.save();
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 8.2, F_LATIN);
  tracked(ctx, 'REGISTRATION PARTICULARS · 登记事项', pX, 413, 1.6, 'left');
  tracked(ctx, 'RECORD / 01', pX + pW, 413, 1.8, 'right');
  ctx.strokeStyle = GOLD_DEEP;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(pX, pY, pW, pH);
  ctx.globalAlpha = 0.17;
  ctx.strokeRect(pX + 5, pY + 5, pW - 10, pH - 10);
  ctx.fillStyle = GOLD;
  ctx.globalAlpha = 0.75;
  for (const [xx, yy] of [[pX, pY], [pX + pW, pY], [pX, pY + pH], [pX + pW, pY + pH]]) {
    ctx.fillRect(xx - 1.6, yy - 1.6, 3.2, 3.2);
  }
  ctx.restore();

  /* ---------- 字段 ---------- */
  const L_GUT = 410, R_GUT = 930;
  const L_MAX = 310, R_MAX = 250, FULL_MAX = 790;
  const LH = 58;
  let y = 452;

  fieldRow(ctx, '主办单位名称', 'Sponsor Name', dash(d.owner), L_GUT, y, FULL_MAX);
  y += LH;
  fieldRow(ctx, '主办单位性质', 'Sponsor Type', dash(d.ownerType), L_GUT, y, L_MAX);
  fieldRow(ctx, '审核通过日期', 'Approval Date', fmtDate(d.auditDate), R_GUT, y, R_MAX);
  y += LH;
  fieldRow(ctx, '网站名称', 'Website Name', dash(d.websiteName), L_GUT, y, L_MAX);
  fieldRow(ctx, '网站域名', 'Domain Name', dash(d.domain), R_GUT, y, R_MAX);
  y += LH;
  fieldRow(ctx, '网站首页网址', 'Homepage URL', dash(d.homepage), L_GUT, y, FULL_MAX);

  /* ---------- 内容 ---------- */
  y += LH;
  const SVC_RIGHT = 996;
  ctx.save();
  ctx.fillStyle = INK;
  ctx.font = font('', 19, F_CJK);
  tracked(ctx, '服务内容', L_GUT - 26, y, 1.4, 'right');
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 10, F_LATIN);
  tracked(ctx, 'SERVICE CONTENT', L_GUT - 26, y + 15, 1.2, 'right');

  ctx.fillStyle = INK;
  ctx.font = font('', 18, F_CJK);
  ctx.textAlign = 'left';
  const lines = wrapChars(ctx, d.serviceContent, SVC_RIGHT - L_GUT).slice(0, 3);
  lines.forEach((ln, i) => trackedInk(ctx, ln, L_GUT, y + i * 28, 0, 'left', 'svc' + i));

  const lastW = lines.length ? Math.max(...lines.map((ln) => ctx.measureText(ln).width)) : 0;
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 0.7;
  const lastY = y + Math.max(0, lines.length - 1) * 28 + 11;
  ctx.beginPath();
  ctx.moveTo(L_GUT, lastY);
  ctx.lineTo(L_GUT + Math.min(SVC_RIGHT - L_GUT, Math.max(132, lastW + 12)), lastY);
  ctx.stroke();
  ctx.restore();

  /* ---------- 金箔徽章与朱砂纪念章 ---------- */
  const serial = makeSerial(d.icp, d.owner, d.auditDate);
  if (d.sealStyle !== 'none' && d.sealStyle !== 'vermilion') {
    rosette(ctx, 246, 800, 75, {
      petals: 13, curves: 12, depth: 0.12, beat: 31,
      color: LINE, alpha: 0.18, width: 0.45, inner: 0.92,
    });
    embossedSeal(ctx, 246, 800, 59, d.issuer || 'ICP备案中心',
      'Website Filing Record', null);
  }
  if (d.sealStyle !== 'none' && d.sealStyle !== 'gold') {
    vermilionSeal(ctx, 1154, 801, 69, d.issuer || '网站备案信息中心', serial);
  }

  /* ---------- 页脚 ---------- */
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(390, 774); ctx.lineTo(W - 390, 774); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 9.2, F_LATIN);
  tracked(ctx, 'ARCHIVE SERIAL · 典藏编号', W / 2, 791, 2.5, 'center');
  ctx.fillStyle = RED;
  ctx.font = font('bold', 20, F_LATIN);
  const sw = trackedWidth(ctx, serial, 3);
  trackedInk(ctx, serial, W / 2, 822, 3, 'center', 'serial');
  ctx.strokeStyle = RED;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 0.7;
  for (const dir of [-1, 1]) {
    const x0 = W / 2 + dir * (sw / 2 + 17);
    ctx.beginPath(); ctx.moveTo(x0, 816); ctx.lineTo(x0 + dir * 25, 816); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  archiveBarcode(ctx, serial, W / 2, 839, 218, 21);
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 7.4, F_LATIN);
  tracked(ctx, 'LOCAL ARCHIVE IMPRESSION · COMMEMORATIVE EDITION', W / 2, 878, 1.6, 'center');
  ctx.font = font('', 11.5, F_LATIN);
  tracked(ctx, 'PUBLIC RECORD REFERENCE  ·  beian.miit.gov.cn', W / 2, 901, 1.05, 'center');

  ctx.font = font('', 8.2, F_LATIN);
  tracked(ctx, 'GILT ARCHIVE MEDALLION', 246, 883, 1.7, 'center');
  ctx.globalAlpha = 0.74;
  ctx.font = font('', 8.5, F_CJK);
  tracked(ctx, '金属烫印 · 凹凸压纹', 246, 903, 1.2, 'center');
  ctx.globalAlpha = 1;
  ctx.font = font('', 8.2, F_LATIN);
  tracked(ctx, 'DATE OF ISSUE · 制表日期', 1154, 883, 1.45, 'center');
  ctx.fillStyle = INK;
  ctx.font = font(CJK_WEIGHT, 16.5, F_CJK);
  tracked(ctx, fmtDate(d.issueDate || d.auditDate), 1154, 907, 1.1, 'center');

  ctx.fillStyle = INK_SOFT;
  ctx.font = font(CJK_WEIGHT, 8.2, F_CJK);
  ctx.globalAlpha = 0.68;
  tracked(ctx, '本证书为纪念性文件，非行政许可凭证；档案条痕仅作装饰。备案信息以工业和信息化部备案系统公示为准',
    W / 2, 938, 0.65, 'center');
  ctx.restore();
  return ink;
}
function renderCertificate(canvas, data, scale, opts) {
  const o = Object.assign({ relief: true }, opts);
  const d = {};
  for (const k of FIELD_KEYS) {
    d[k] = (data && data[k] != null ? String(data[k]).trim() : '');
  }
  const dash = (v) => v || '—';
  applyPalette(d.theme || 'heritage');
  const parsedGrain = Number(d.grain === '' ? 68 : d.grain);
  const grain = Number.isFinite(parsedGrain) ? Math.max(0, Math.min(100, parsedGrain)) / 100 : 0.68;
  const s = scale || 1;
  canvas.width = Math.round(W * s);
  canvas.height = Math.round(H * s);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const paper = ctx.createLinearGradient(0, 0, W * 0.35, H);
  paper.addColorStop(0, PAPER_A);
  paper.addColorStop(0.46, PAPER_A);
  paper.addColorStop(1, PAPER_B);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = 0.035;
  const iris = ctx.createLinearGradient(0, 0, W, H * 0.5);
  iris.addColorStop(0.00, '#9fb8d8');
  iris.addColorStop(0.28, '#d9c9a0');
  iris.addColorStop(0.52, '#f0e6d2');
  iris.addColorStop(0.74, '#c9d6c2');
  iris.addColorStop(1.00, '#c3b3cf');
  ctx.fillStyle = iris;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  laidLines(ctx, W, H);
  paperFiber(ctx, W, H, 0.12 + grain * 0.30);
  foxing(ctx, W, H, grain);
  cockling(ctx, W, H);
  trueWatermark(ctx, W / 2, H / 2 + 20, 190);
  engravedField(ctx, W, H);
  if (o.mural !== false) muralBackground(ctx, W, H, d);
  rosette(ctx, W / 2, H / 2 + 30, 300, {
    petals: 15, curves: 24, depth: 0.22, beat: 37,
    color: LINE, alpha: 0.045, width: 0.5, inner: 0.24,
  });
  if (d.icp) {
    tiledWatermark(ctx, d.icp, W, H, { angle: -18, size: 15, alpha: 0.030, rowGap: 56 });
  }
  tiledWatermark(ctx, 'COMMEMORATIVE DOCUMENT', W, H, {
    angle: 17, size: 13, alpha: 0.036, rowGap: 64, family: F_LATIN,
  });
  latentImage(ctx, 'BEIAN', W / 2, 806, 300, 34);
  const ink = drawInkLayer(d, dash, s);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(ink, 0, 0);
  ctx.restore();

  /* ---------- 光照---------- */
  if (o.relief) {
    let src = ink;
    if (s !== 1) {
      src = document.createElement('canvas');
      src.width = W; src.height = H;
      src.getContext('2d').drawImage(ink, 0, 0, W, H);
    }
    const lit = reliefFromInk(src, 1);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.30;
    ctx.drawImage(lit, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  /* ---------- Ending ---------- */
  ctx.save();
  ctx.setTransform(s, 0, 0, s, 0, 0);
  paperFiber(ctx, W, H, 0.045 + grain * 0.105);
  plateMark(ctx, 44, 44, W - 88, H - 88);
  vignette(ctx, W, H);
  ctx.restore();

  return canvas;
}

/** 高清 PNG 导出 */
function exportPNG(d, scale) {
  const requested = Number(scale || 3);
  const outScale = [2, 3, 4].includes(requested) ? requested : 3;
  const off = document.createElement('canvas');
  loader.show('正在印制高清证书…');
  let progress = 0;
  const progressInterval = setInterval(() => {
    if (progress < 82) {
      progress += Math.random() * 3 + 1;
      loader.progress(Math.round(Math.min(82, progress)));
    }
  }, 60);
  requestAnimationFrame(() => {
    setTimeout(() => {
      try {
        renderCertificate(off, d, outScale, { relief: true });
        loader.progress(92);
        off.toBlob((blob) => {
          clearInterval(progressInterval);
          if (!blob) {
            loader.text('导出失败，请重试');
            setTimeout(() => loader.hide(), 1000);
            return;
          }
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.download = `ICP备案证书-${(d.domain || 'certificate').replace(/[^\w.-]/g, '_')}-${outScale}x.png`;
          a.href = url;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          loader.progress(100);
          loader.text(`${off.width} × ${off.height} · 导出完成`);
          setTimeout(() => loader.hide(), 450);
        }, 'image/png');
      } catch (err) {
        clearInterval(progressInterval);
        console.error('Certificate export failed:', err);
        loader.text('导出失败，请降低倍率后重试');
        setTimeout(() => loader.hide(), 1400);
      }
    }, 100);
  });
}

window.renderCertificate = renderCertificate;
window.exportPNG = exportPNG;
window.makeSerial = makeSerial;
window.FIELD_KEYS = FIELD_KEYS;