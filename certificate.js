'use strict';
const F_LATIN = '"Trajan Pro", "Times New Roman", Georgia, serif';
const F_CJK = '"HYDaSongJ", "汉仪大宋简", "STZhongsong", "Songti SC", "SimSun", serif';
const CJK_WEIGHT = '';
function font(weight, size, family) {
  return `${weight ? weight + ' ' : ''}${size}px ${family}`;
}

/* ---------- 调色 ---------- */
const INK = '#16263c';
const INK_SOFT = '#4a5c78';
const LINE = '#2b4164';
const GOLD = '#b2913a';
const GOLD_DEEP = '#6d5313';
const RED = '#8f2a24';
const PAPER_A = '#fefdf9';
const PAPER_B = '#f3efe3';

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
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#1f6f8f';
  ctx.translate(-0.55, -0.3);
  drawFn();
  ctx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.13;
  ctx.fillStyle = '#8f2f6f';
  ctx.translate(0.6, 0.34);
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
function foxing(ctx, w, h) {
  const rand = rng(0xf0a1a9);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 26; i++) {
    // 偏心分布
    const ex = rand(), ey = rand();
    const x = (ex < 0.5 ? ex * 0.34 : 0.66 + (ex - 0.5) * 0.68) * w;
    const y = (ey < 0.5 ? ey * 0.34 : 0.66 + (ey - 0.5) * 0.68) * h;
    const r = 5 + rand() * 22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.020 + rand() * 0.030;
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
  ctx.globalAlpha = 0.66;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 5);
  const spec = ctx.createLinearGradient(0, -r, 0, r);
  spec.addColorStop(0.00, 'rgba(255,255,255,0)');
  spec.addColorStop(0.30, 'rgba(255,255,255,0.32)');
  spec.addColorStop(0.44, 'rgba(255,255,255,0.06)');
  spec.addColorStop(0.60, 'rgba(120,96,40,0.10)');
  spec.addColorStop(1.00, 'rgba(120,96,40,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(-r, -r, r * 2, r * 2);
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

/**字段行*/
function fieldRow(ctx, cn, en, value, gutter, y, maxW) {
  const GAP = 26;
  const MIN_RULE = 132;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = font('', 19, F_CJK);
  tracked(ctx, cn, gutter - GAP, y, 1.4, 'right');
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 10, F_LATIN);
  tracked(ctx, en.toUpperCase(), gutter - GAP, y + 15, 1.2, 'right');
  ctx.fillStyle = INK;
  fitFont(ctx, value, maxW, 22, 13, F_CJK, CJK_WEIGHT, 1);
  const vw = trackedInk(ctx, value, gutter, y, 1, 'left', 'field:' + cn);
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(gutter, y + 11);
  ctx.lineTo(gutter + Math.min(maxW, Math.max(MIN_RULE, vw + 12)), y + 11);
  ctx.stroke();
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
  'domain', 'homepage', 'serviceContent', 'issuer', 'issueDate'];
function drawInkLayer(d, dash, scale) {
  const s = scale;
  const ink = document.createElement('canvas');
  ink.width = Math.round(W * s);
  ink.height = Math.round(H * s);
  const ctx = ink.getContext('2d');
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(30, 30, W - 60, H - 60);
  ctx.globalAlpha = 1;
  const bi = 50;
  const band = { curves: 6, freq: 30, freq2: 47, iris: true, alpha: 0.55 };
  guillocheBand(ctx, bi, bi, W - bi, bi, 12, band);
  guillocheBand(ctx, bi, H - bi, W - bi, H - bi, 12, band);
  guillocheBand(ctx, bi, bi, bi, H - bi, 12, band);
  guillocheBand(ctx, W - bi, bi, W - bi, H - bi, 12, band);

  microtextFrame(ctx,
    'COMMEMORATIVE · NOT AN ADMINISTRATIVE LICENSE · VERIFY AT BEIAN.MIIT.GOV.CN',
    38, 38, W - 76, H - 76, 4.6, 0.32);
  beveledRect(ctx, 70, 70, W - 140, H - 140, 6);
  const fs = 62;
  filigreeCorner(ctx, 76, 76, fs, 1, 1);
  filigreeCorner(ctx, W - 76, 76, fs, -1, 1);
  filigreeCorner(ctx, 76, H - 76, fs, 1, -1);
  filigreeCorner(ctx, W - 76, H - 76, fs, -1, -1);
  rosette(ctx, W / 2, 116, 25, {
    petals: 10, curves: 12, depth: 0.3, beat: 27,
    color: GOLD_DEEP, alpha: 0.78, width: 0.6, inner: 0.3,
  });
  globeMark(ctx, W / 2, 116, 10.5);

  ctx.textBaseline = 'alphabetic';
  ctx.font = font(CJK_WEIGHT, 50, F_CJK);
  const drawTitle = () => tracked(ctx, '网站备案信息证书', W / 2, 190, 15, 'center');
  misregText(ctx, drawTitle);
  ctx.fillStyle = INK;
  trackedInk(ctx, '网站备案信息证书', W / 2, 190, 15, 'center', 'title');
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 15, F_LATIN);
  tracked(ctx, 'CERTIFICATE OF WEBSITE FILING INFORMATION', W / 2, 220, 4.2, 'center');
  ornamentDivider(ctx, W / 2, 246, 640);
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 15, F_CJK);
  tracked(ctx, '兹载明下列网站之备案信息。备案号真实性以工业和信息化部备案系统公示为准',
    W / 2, 282, 1, 'center');
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 11, F_LATIN);
  tracked(ctx, 'ICP FILING NUMBER / 备案号', W / 2, 322, 2.6, 'center');
  const icpText = dash(d.icp);
  fitFont(ctx, icpText, 660, 45, 22, F_CJK, CJK_WEIGHT, 5);
  const drawIcp = () => tracked(ctx, icpText, W / 2, 372, 5, 'center');
  misregText(ctx, drawIcp);
  ctx.fillStyle = INK;
  trackedInk(ctx, icpText, W / 2, 372, 5, 'center', 'icp');
  latheUnderline(ctx, W / 2, 390, 480);

  for (const dx of [-320, 320]) {
    rosette(ctx, W / 2 + dx, 360, 15, {
      petals: 8, curves: 9, depth: 0.3,
      color: GOLD_DEEP, alpha: 0.5, width: 0.45, inner: 0.32,
    });
  }

  /* ---------- 数据 ---------- */
  ctx.save();
  const pX = 150, pY = 420, pW = W - 300, pH = 338;
  ctx.strokeStyle = GOLD_DEEP;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = 0.8;
  ctx.strokeRect(pX, pY, pW, pH);
  ctx.globalAlpha = 0.17;
  ctx.strokeRect(pX + 5, pY + 5, pW - 10, pH - 10);
  ctx.restore();

  /* ---------- 字段 ---------- */
  const L_GUT = 420, R_GUT = 930;
  const L_MAX = 300, R_MAX = 240, FULL_MAX = 760;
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

  /* ---------- 徽章 ---------- */
  embossedSeal(ctx, 1128, 742, 78, d.issuer || 'ICP备案中心',
    'Website Filing Record', null);
  const mX = 246, mY = 778, mR = 60;
  ctx.save();
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(mX, mY, mR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.24;
  ctx.beginPath();
  ctx.arc(mX, mY, mR - 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  rosette(ctx, mX, mY, mR * 0.9, {
    petals: 13, curves: 11, depth: 0.15, beat: 31,
    color: LINE, alpha: 0.4, width: 0.5, inner: 0.9,
  });
  rosette(ctx, mX, mY, mR * 0.64, {
    petals: 11, curves: 9, depth: 0.19, beat: 23,
    color: GOLD_DEEP, alpha: 0.46, width: 0.48, inner: 0.88,
  });
  rosette(ctx, mX, mY, mR * 0.36, {
    petals: 7, curves: 8, depth: 0.24, beat: 17,
    color: LINE, alpha: 0.4, width: 0.45, inner: 0.86,
  });
  ctx.save();
  ctx.strokeStyle = GOLD_DEEP;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.arc(mX, mY, mR * 0.12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  globeMark(ctx, mX, mY, mR * 0.075);
  /* ---------- 页脚 ---------- */
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.strokeStyle = LINE;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(300, 838);
  ctx.lineTo(W - 300, 838);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 10, F_LATIN);
  tracked(ctx, 'Anti-counterfeiting Code', W / 2, 866, 3.4, 'center');
  ctx.fillStyle = RED;
  ctx.font = font('bold', 21, F_LATIN);
  const serial = makeSerial(d.icp, d.owner, d.auditDate);
  const sw = trackedWidth(ctx, serial, 3);
  trackedInk(ctx, serial, W / 2, 894, 3, 'center', 'serial');
  ctx.strokeStyle = RED;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 0.8;
  for (const dir of [-1, 1]) {
    const x0 = W / 2 + dir * (sw / 2 + 18);
    ctx.beginPath();
    ctx.moveTo(x0, 888);
    ctx.lineTo(x0 + dir * 26, 888);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 10, F_LATIN);
  tracked(ctx, 'DATE OF ISSUE', W - 190, 866, 2.4, 'right');
  ctx.fillStyle = INK;
  ctx.font = font(CJK_WEIGHT, 19, F_CJK);
  tracked(ctx, fmtDate(d.issueDate || d.auditDate), W - 190, 894, 1.5, 'right');
  ctx.fillStyle = INK_SOFT;
  ctx.font = font('', 10, F_LATIN);
  tracked(ctx, 'VERIFY AT', 190, 866, 2.4, 'left');
  ctx.font = font('', 14, F_LATIN);
  ctx.globalAlpha = 0.86;
  tracked(ctx, 'beian.miit.gov.cn', 190, 892, 1.1, 'left');
  ctx.globalAlpha = 1;
  ctx.fillStyle = INK_SOFT;
  ctx.font = font(CJK_WEIGHT, 8.5, F_CJK);
  ctx.globalAlpha = 0.6;
  tracked(ctx, '本证书为纪念性文件，非行政许可凭证。备案信息以工业和信息化部备案系统公示为准',
    W / 2, 924, 0.8, 'center');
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
  const s = scale || 1;
  canvas.width = Math.round(W * s);
  canvas.height = Math.round(H * s);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const paper = ctx.createLinearGradient(0, 0, W * 0.35, H);
  paper.addColorStop(0, PAPER_A);
  paper.addColorStop(0.5, '#fbf8f0');
  paper.addColorStop(1, PAPER_B);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = 0.05;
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
  paperFiber(ctx, W, H, 0.3);
  foxing(ctx, W, H);
  cockling(ctx, W, H);
  trueWatermark(ctx, W / 2, H / 2 + 20, 190);
  engravedField(ctx, W, H);
  rosette(ctx, W / 2, H / 2 + 30, 320, {
    petals: 15, curves: 24, depth: 0.22, beat: 37,
    color: LINE, alpha: 0.07, width: 0.5, inner: 0.24,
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
    ctx.globalAlpha = 0.5;
    ctx.drawImage(lit, 0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  /* ---------- Ending ---------- */
  ctx.save();
  ctx.setTransform(s, 0, 0, s, 0, 0);
  paperFiber(ctx, W, H, 0.14);
  plateMark(ctx, 44, 44, W - 88, H - 88);
  vignette(ctx, W, H);
  ctx.restore();

  return canvas;
}

/** export(3x) */
function exportPNG(d) {
  const off = document.createElement('canvas');
  loader.show('导出证书中...');
  let progress = 0;
  const progressInterval = setInterval(() => {
    if (progress < 85) {
      progress += Math.random() * 3 + 1;
      progress = Math.min(85, progress);
      loader.progress(Math.round(progress));
    }
  }, 50);
  requestAnimationFrame(() => {
    setTimeout(() => {
      renderCertificate(off, d, 3, { relief: true });
      clearInterval(progressInterval);
      loader.progress(100);
      loader.text('导出完成');
      setTimeout(() => {
        const a = document.createElement('a');
        a.download = `ICP备案证书-${(d.domain || 'certificate').replace(/[^\w.-]/g, '_')}.png`;
        a.href = off.toDataURL('image/png');
        a.click();
        loader.hide();
      }, 400);
    }, 100);
  });
}

window.renderCertificate = renderCertificate;
window.exportPNG = exportPNG;
window.makeSerial = makeSerial;
window.FIELD_KEYS = FIELD_KEYS;