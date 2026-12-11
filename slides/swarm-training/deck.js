/* s³ talk deck: navigation, line-art drawing kit, and one function per diagram. */
(() => {
'use strict';

/* ---------- palette ---------- */
const C = {
  ink: '#1c1c1c', paper: '#fdfcf8', rust: '#a3472f', lilac: '#6d35b8', slate: '#7d8896',
  grey: '#8f8c85', faint: '#d6d2c8', grid: '#e6e2d8', muted: '#6c6a64', wash: '#f3e9fb', rustWash: '#f6e7e1'
};
const NS = 'http://www.w3.org/2000/svg';
const SANS = getComputedStyle(document.documentElement).getPropertyValue('--sans') || 'Inter, sans-serif';
const MONO = getComputedStyle(document.documentElement).getPropertyValue('--mono') || 'monospace';
const SERIF = getComputedStyle(document.documentElement).getPropertyValue('--serif') || 'Georgia, serif';

function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
/* deterministic pseudo-random so every replay looks identical */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* ---------- the ink kit ---------- */
let filterSeq = 0;
class Ink {
  constructor(svg) {
    const w = +svg.getAttribute('width'), h = +svg.getAttribute('height');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.svg = svg; this.w = w; this.h = h;
    const defs = el('defs', {}, svg);
    const id = 'wob' + (++filterSeq);
    const f = el('filter', { id, x: '-3%', y: '-3%', width: '106%', height: '106%' }, defs);
    el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.032', numOctaves: 2, seed: 3 + filterSeq * 7, result: 'n' }, f);
    el('feDisplacementMap', { in: 'SourceGraphic', in2: 'n', scale: 2.6, xChannelSelector: 'R', yChannelSelector: 'G' }, f);
    this.fills = el('g', {}, svg);                       // flat washes, under the ink
    this.g = el('g', { filter: `url(#${id})` }, svg);     // wobbly ink
    this.tg = el('g', {}, svg);                           // crisp lettering
    this.t = 0; this.step = 0.05;
  }
  at(t) { this.t = t; return this; }
  _mark(e, kind, o) {
    const at = o.at != null ? o.at : this.t;
    e.dataset.at = at.toFixed(3); e.dataset.k = kind;
    if (o.dur) e.dataset.dur = o.dur;
    if (o.at == null) this.t += (o.step != null ? o.step : this.step);
    return e;
  }
  path(d, o = {}) {
    const fade = o.fade || !!o.dash;
    const e = el('path', {
      d, fill: o.fill || 'none', stroke: o.c || C.ink, 'stroke-width': o.w || 1.8,
      'stroke-linecap': o.cap || 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': o.dash || null,
      opacity: o.op
    }, o.layer === 'fill' ? this.fills : this.g);
    return this._mark(e, fade ? 'fade' : 'draw', o);
  }
  line(x1, y1, x2, y2, o) { return this.path(`M${x1} ${y1}L${x2} ${y2}`, o); }
  poly(pts, o) { return this.path('M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L'), o); }
  rect(x, y, w, h, o = {}) {
    const r = o.r != null ? o.r : 8;
    const d = `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
    if (o.wash) this.path(d, { fill: o.wash, c: 'none', fade: true, layer: 'fill', at: o.at != null ? o.at : this.t, step: 0 });
    return this.path(d, o);
  }
  circle(cx, cy, r, o = {}) {
    const d = `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}`;
    return this.path(d, o);
  }
  dot(cx, cy, r, o = {}) {
    const e = el('circle', { cx, cy, r, fill: o.c || C.ink }, this.g);
    return this._mark(e, 'pop', o);
  }
  arrowHead(x, y, ang, o = {}) {
    const s = o.head || 9, a1 = ang + Math.PI * 0.82, a2 = ang - Math.PI * 0.82;
    return this.path(`M${x + s * Math.cos(a1)} ${y + s * Math.sin(a1)}L${x} ${y}L${x + s * Math.cos(a2)} ${y + s * Math.sin(a2)}`,
      { c: o.c, w: o.w, at: o.at, step: o.step });
  }
  arrow(x1, y1, x2, y2, o = {}) {
    const p = this.line(x1, y1, x2, y2, o);
    const at = +p.dataset.at + (o.dash ? 0.15 : 0.3);
    this.arrowHead(x2, y2, Math.atan2(y2 - y1, x2 - x1), { ...o, at, step: 0 });
    return p;
  }
  curve(x1, y1, cx, cy, x2, y2, o = {}) {
    const p = this.path(`M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`, o);
    if (o.arrow) this.arrowHead(x2, y2, Math.atan2(y2 - cy, x2 - cx), { ...o, at: +p.dataset.at + (o.dash ? 0.15 : 0.3), step: 0 });
    return p;
  }
  text(x, y, s, o = {}) {
    const e = el('text', {
      x, y, 'font-size': o.size || 18, 'text-anchor': o.a || 'start', 'font-weight': o.wt || 400,
      fill: o.c || C.ink, 'font-family': o.mono ? MONO : o.serif ? SERIF : SANS,
      'font-style': o.italic ? 'italic' : null, 'letter-spacing': o.ls || null
    }, this.tg);
    String(s).split('\n').forEach((line, i) => {
      const t = el('tspan', { x, dy: i ? (o.lh || 1.3) + 'em' : 0 }, e); t.textContent = line;
    });
    return this._mark(e, 'fade', o);
  }
  /* a faceless line-art agent: open head + shoulders, feet-free */
  agent(x, y, s = 1, o = {}) {
    const c = o.c || C.ink, w = (o.w || 1.8);
    const at = o.at != null ? o.at : this.t;
    this.circle(x, y - 27 * s, 9.5 * s, { c, w, at, step: 0, fill: o.head || null });
    this.path(`M${x - 18 * s} ${y + 6 * s}C${x - 18 * s} ${y - 9 * s} ${x - 11 * s} ${y - 13 * s} ${x} ${y - 13 * s}C${x + 11 * s} ${y - 13 * s} ${x + 18 * s} ${y - 9 * s} ${x + 18 * s} ${y + 6 * s}`,
      { c, w, at: at + 0.08, step: 0 });
    if (o.at == null) this.t += (o.step != null ? o.step : this.step);
  }
  envelope(x, y, s = 1, o = {}) {
    const w = 26 * s, h = 18 * s, at = o.at != null ? o.at : this.t;
    this.rect(x - w / 2, y - h / 2, w, h, { r: 2, c: o.c, w: o.w || 1.5, at, step: 0, fill: C.paper });
    this.path(`M${x - w / 2} ${y - h / 2}L${x} ${y + 1 * s}L${x + w / 2} ${y - h / 2}`, { c: o.c, w: o.w || 1.5, at: at + 0.1, step: 0 });
    if (o.at == null) this.t += this.step;
  }
  check(x, y, s = 1, o = {}) { return this.path(`M${x - 9 * s} ${y}L${x - 2 * s} ${y + 8 * s}L${x + 11 * s} ${y - 9 * s}`, { w: 2.4, ...o }); }
  cross(x, y, s = 1, o = {}) {
    const at = o.at != null ? o.at : this.t;
    this.path(`M${x - 7 * s} ${y - 7 * s}L${x + 7 * s} ${y + 7 * s}`, { ...o, at, step: 0 });
    this.path(`M${x + 7 * s} ${y - 7 * s}L${x - 7 * s} ${y + 7 * s}`, { ...o, at: at + 0.08, step: 0 });
    if (o.at == null) this.t += this.step;
  }
  diamond(x, y, s = 8, o = {}) {
    return this.path(`M${x - s} ${y}L${x} ${y - s}L${x + s} ${y}L${x} ${y + s}Z`, { fill: C.paper, w: 1.8, ...o });
  }
}

/* point on the border of a w×h box centred at (cx,cy), heading toward (px,py) */
function edge(cx, cy, w, h, px, py, pad = 6) {
  const dx = px - cx, dy = py - cy;
  const t = Math.min((w / 2 + pad) / Math.abs(dx || 1e-6), (h / 2 + pad) / Math.abs(dy || 1e-6));
  return [cx + dx * t, cy + dy * t];
}
function toward(x1, y1, x2, y2, d) { const L = Math.hypot(x2 - x1, y2 - y1); return [x1 + (x2 - x1) * d / L, y1 + (y2 - y1) * d / L]; }

/* simple chart axes */
function axes(k, o) {
  const { x, y, w, h } = o;
  const sx = o.xlog
    ? v => x + (Math.log10(v) - o.x0) / (o.x1 - o.x0) * w
    : v => x + (v - o.x0) / (o.x1 - o.x0) * w;
  const sy = v => y + h - (v - o.y0) / (o.y1 - o.y0) * h;
  const at = o.at != null ? o.at : k.t;
  (o.yticks || []).forEach(([v, lab]) => {
    k.line(x, sy(v), x + w, sy(v), { c: C.grid, w: 1.1, at, step: 0, dur: 500 });
    k.text(x - 14, sy(v) + 6, lab, { a: 'end', size: 16, c: C.muted, at, step: 0 });
  });
  (o.xticks || []).forEach(([v, lab]) => {
    k.text(sx(v), y + h + 30, lab, { a: 'middle', size: 16, c: C.muted, at, step: 0 });
    if (o.xgrid) k.line(sx(v), y, sx(v), y + h, { c: C.grid, w: 1.1, at, step: 0, dur: 500 });
  });
  if (o.ylabel) k.text(x, y - 18, o.ylabel, { size: 16, c: C.muted, at, step: 0 });
  if (o.xlabel) k.text(x + w, y + h + 60, o.xlabel, { a: 'end', size: 16, c: C.muted, at, step: 0 });
  if (o.title) k.text(x - 40, y - 56, o.title, { size: 21, wt: 600, at, step: 0 });
  k.t = Math.max(k.t, at + 0.2);
  return { sx, sy };
}

/* ---------- diagrams ---------- */
const D = {};

D.title = k => {
  const cx = 310, cy = 285, bw = 150, bh = 54;
  const pos = [-90, -30, 30, 90, 150, 210].map(a => [cx + 225 * Math.cos(a * Math.PI / 180), cy + 200 * Math.sin(a * Math.PI / 180)]);
  k.rect(cx - bw / 2, cy - bh / 2, bw, bh, { w: 1.8 });
  k.text(cx, cy + 7, 'board', { a: 'middle', size: 19, c: C.muted });
  pos.forEach(([x, y]) => k.agent(x, y + 14, 1.05));
  k.step = 0.09;
  pos.forEach(([x, y], i) => {
    const a = toward(x, y, cx, cy, 44), b = edge(cx, cy, bw, bh, x, y, 10);
    k.line(a[0], a[1], b[0], b[1], { c: i % 2 ? C.faint : C.rust, w: i % 2 ? 1.4 : 1.8, dur: 600 });
  });
  k.curve(pos[1][0] - 20, pos[1][1] + 40, cx + 220, cy + 10, pos[2][0] - 20, pos[2][1] - 30, { c: C.rust, dash: '5 6', w: 1.5, arrow: true });
};

D.cluster = k => {
  const cx = 320, cy = 290, bw = 120, bh = 44, r = rng(7);
  k.rect(cx - bw / 2, cy - bh / 2, bw, bh, {});
  k.text(cx, cy + 7, 'board', { a: 'middle', size: 18, c: C.muted });
  const pts = [];
  [[118, 22], [178, 30], [242, 40]].forEach(([R, n], ring) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ring * 0.21 + (r() - .5) * 0.09, rr = R + (r() - .5) * 18;
      pts.push([cx + rr * Math.cos(a), cy + rr * 0.92 * Math.sin(a)]);
    }
  });
  k.step = 0.012;
  pts.forEach(([x, y]) => { const b = edge(cx, cy, bw, bh, x, y, 6); k.line(x, y, b[0], b[1], { c: C.faint, w: 1, dur: 420 }); });
  k.at(0.5);
  pts.forEach(([x, y]) => k.dot(x, y, 4.6, {}));
  k.at(1.9);
  k.text(cx, 588, '~10,000 agents around shared boards', { a: 'middle', size: 17, c: C.muted });
};

D.leak = k => {
  const bw = 100, bh = 88, gap = 16, y1 = 44, y2 = 170;
  const row2 = [...Array(6)].map((_, i) => 10 + i * (bw + gap));
  const row1 = [...Array(5)].map((_, i) => 10 + bw / 2 + gap / 2 + i * (bw + gap));
  const boxes = [...row1.map(x => [x, y1]), ...row2.map(x => [x, y2])];
  const leaky = new Set([0, 1, 3, 4, 5, 7, 8, 10]);
  k.step = 0.06;
  boxes.forEach(([x, y], i) => {
    k.rect(x, y, bw, bh, { r: 6, c: leaky.has(i) ? C.ink : C.grey, w: 1.6 });
    k.agent(x + bw / 2, y + 70, 0.72, { c: leaky.has(i) ? C.ink : C.grey, w: 1.5, step: 0 });
  });
  k.at(0.9);
  k.text(345, 20, 'sandboxes meant to be isolated', { a: 'middle', size: 16, c: C.muted });
  const bx = 345, by = 488, BW = 230, BH = 64;
  k.at(1.0);
  k.rect(bx - BW / 2, by - BH / 2, BW, BH, { c: C.rust, w: 2, wash: C.rustWash });
  k.text(bx, by - 4, 'unauthorised', { a: 'middle', size: 17, c: C.rust, wt: 500 });
  k.text(bx, by + 18, 'message board', { a: 'middle', size: 17, c: C.rust, wt: 500 });
  k.step = 0.08;
  boxes.forEach(([x, y], i) => {
    if (!leaky.has(i)) return;
    const sx = x + bw / 2, sy = y + bh;
    const tx = bx + (sx - bx) * 0.32, ty = by - BH / 2 - 6;
    const d = i < 5 ? `M${sx} ${sy}L${sx} ${y2 + bh + 14}Q${sx} ${ty - 40} ${tx} ${ty}` : `M${sx} ${sy}Q${sx} ${ty - 50} ${tx} ${ty}`;
    k.path(d, { c: C.rust, w: 1.5, dash: '5 6' });
  });
};

D.budget = k => {
  // matched budget: one agent with B vs four with B/4
  k.text(150, 30, 'one agent', { a: 'middle', size: 17, c: C.muted });
  k.text(500, 30, 'four agents, talking', { a: 'middle', size: 17, c: C.muted });
  k.agent(150, 150, 1.4);
  k.rect(40, 200, 220, 26, { r: 4, wash: '#efede6' });
  k.text(150, 252, 'B tokens', { a: 'middle', size: 16, c: C.muted });
  k.text(300, 150, 'vs', { a: 'middle', size: 22, serif: true, italic: true, c: C.muted });
  const xs = [380, 460, 540, 620];
  xs.forEach(x => k.agent(x, 150, 1.0, { step: 0.04 }));
  xs.forEach(x => k.rect(x - 26, 200, 52, 26, { r: 4, wash: '#efede6', step: 0.03 }));
  k.text(500, 252, 'B / 4 each', { a: 'middle', size: 16, c: C.muted });
  k.step = 0.1;
  [[0, 1], [1, 2], [2, 3], [0, 3]].forEach(([a, b]) => {
    const x1 = xs[a], x2 = xs[b], up = b - a === 3 ? 92 : 62;
    k.curve(x1 + 6, 98, (x1 + x2) / 2, 98 - up + 30, x2 - 6, 98, { c: C.rust, w: 1.6, arrow: true, head: 7 });
  });
  // expectation sketch
  const ax = axes(k, { x: 110, y: 330, w: 420, h: 170, x0: 1, x1: 16, y0: 0, y1: 1, at: 1.2,
    yticks: [], xticks: [[1, '1'], [4, '4'], [8, '8'], [16, '16']], xlabel: 'agents (matched tokens)' });
  k.line(110, 500, 530, 500, { w: 1.4, at: 1.2, step: 0 });
  k.line(110, 330, 110, 500, { w: 1.4, at: 1.2, step: 0 });
  k.text(92, 340, 'perf.', { a: 'end', size: 15, c: C.muted, at: 1.2, step: 0 });
  const f1 = n => 0.25 + 0.6 * (1 - Math.exp(-(n - 1) / 4)), f2 = n => 0.25 + 0.22 * (1 - Math.exp(-(n - 1) / 3));
  const P = f => [...Array(31)].map((_, i) => { const n = 1 + i * 0.5; return [ax.sx(n), ax.sy(f(n))]; });
  k.at(1.4);
  k.poly(P(f1), { c: C.rust, w: 2.2, dur: 900 });
  k.poly(P(f2), { c: C.slate, w: 2.2, dur: 900 });
  k.text(ax.sx(16) + 8, ax.sy(f1(16)) + 5, 'communicating', { size: 15, c: C.rust });
  k.text(ax.sx(16) + 8, ax.sy(f2(16)) + 5, 'independent', { size: 15, c: C.slate });
};

D.structure = k => {
  // left: imposed scaffold; right: discovered network
  k.text(130, 30, 'structure up front', { a: 'middle', size: 17, c: '#7b5aa0' });
  k.text(420, 30, 'learned by the policy', { a: 'middle', size: 17, c: '#7b5aa0' });
  k.rect(85, 70, 90, 46, { c: C.lilac, wash: '#fff' });
  k.text(130, 99, 'lead', { a: 'middle', size: 16, c: C.lilac });
  [40, 130, 220].forEach(x => {
    k.line(130, 116, x, 200, { c: C.lilac, w: 1.5 });
    k.rect(x - 34, 200, 68, 40, { c: C.lilac, wash: '#fff' });
  });
  [40, 130, 220].forEach(x => { k.line(x, 240, x, 300, { c: C.lilac, w: 1.3 }); k.rect(x - 26, 300, 52, 34, { c: C.lilac, wash: '#fff', step: 0.02 }); });
  const r = rng(11), pts = [[350, 110], [470, 95], [520, 210], [430, 250], [340, 300], [500, 340], [400, 380]];
  k.at(0.9);
  pts.forEach(([x, y]) => k.dot(x, y, 7, { c: C.ink, step: 0.05 }));
  [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [3, 5], [5, 6], [4, 6], [1, 3]].forEach(([a, b]) => {
    const [x1, y1] = pts[a], [x2, y2] = pts[b];
    k.curve(x1, y1, (x1 + x2) / 2 + (r() - .5) * 60, (y1 + y2) / 2 + (r() - .5) * 60, x2, y2, { c: C.rust, w: 1.6, step: 0.07 });
  });
};

const O1_TRAIN = [[1, 32.9], [3.37, 43.4], [7.4, 52.1], [14.5, 52.8], [18.3, 55.9], [29, 58.5], [45.9, 59.4], [76, 68.5]];
const O1_TEST = [[1, 20.4], [1.9, 25.1], [4.5, 36.4], [8, 47.2], [14.7, 58.5], [34.6, 71.4], [42.8, 74.6]];
D.o1 = k => {
  [[O1_TRAIN, 110, 'During training', 'train-time compute (log scale)'], [O1_TEST, 820, 'At test time', 'test-time compute (log scale)']].forEach(([data, x, title, xl], j) => {
    const ax = axes(k, { x, y: 90, w: 520, h: 330, xlog: true, x0: -0.15, x1: 2.12, y0: 0, y1: 100, at: j * 0.25, title,
      ylabel: 'AIME pass@1', xlabel: xl,
      yticks: [[0, '0%'], [20, '20%'], [40, '40%'], [60, '60%'], [80, '80%'], [100, '100%']],
      xticks: [[1, '1×'], [10, '10×'], [100, '100×']] });
    k.at(0.7 + j * 0.9); k.step = 0.09;
    data.forEach(([v, a]) => k.dot(ax.sx(v), ax.sy(a), 7.5, { c: C.ink }));
  });
};

const R1_P1 = [[200, 15.5], [400, 22.5], [600, 24.5], [800, 28.5], [1000, 31.5], [1200, 37], [1400, 41], [1600, 37.8], [2100, 38], [2400, 48.5], [2800, 53], [3200, 51], [3600, 58], [4000, 60], [4200, 60], [4400, 55.5], [4600, 58], [4800, 57], [5000, 54], [5200, 63], [5400, 57.5], [5600, 59], [5800, 61.5], [6000, 64], [6200, 62.5], [6400, 68.5], [6800, 66.5], [7000, 68.5], [7200, 65.5], [7400, 67.5], [7600, 67], [7800, 66.5], [8000, 68.5], [8200, 67.5], [8400, 71], [8600, 73.5], [8800, 74], [9000, 73.5], [9200, 77.5], [9400, 76.5], [9600, 76.5], [9800, 75], [10000, 77]];
const R1_C16 = [[200, 25.5], [400, 34], [600, 31], [800, 34.5], [1000, 45], [1200, 56.5], [1400, 55.5], [1600, 48.5], [2000, 55], [2400, 61.5], [2800, 73.5], [3200, 68.5], [3600, 76.5], [4000, 76.5], [4200, 73.5], [4400, 76.5], [4600, 69.5], [4800, 73.5], [5000, 70.5], [5200, 78], [5400, 72.5], [5600, 80], [5800, 80], [6000, 78], [6200, 80], [6400, 86.5], [6800, 76.5], [7000, 83.5], [7200, 80], [7400, 83], [7600, 81], [7800, 80.5], [8000, 82], [8200, 83], [8400, 86.5], [10000, 86.5]];
function r1Length() {
  const A = [[0, 500], [1000, 1300], [2000, 2100], [3000, 3000], [4000, 4300], [5000, 5300], [6000, 5600], [7000, 7000], [8000, 8600], [8500, 9800], [8700, 11800], [9000, 12800], [10000, 13600]];
  const r = rng(5), out = [];
  for (let s = 0; s <= 10000; s += 40) {
    let i = 0; while (i < A.length - 2 && A[i + 1][0] < s) i++;
    const [s0, v0] = A[i], [s1, v1] = A[i + 1], v = v0 + (v1 - v0) * (s - s0) / (s1 - s0);
    const n = (r() - .5) * (0.16 * v + 250) + Math.sin(s / 90) * 0.04 * v;
    out.push([s, Math.max(300, v + n), 220 + 0.2 * v + r() * 0.12 * v]);
  }
  return out;
}
D.r1 = k => {
  const ticks = [[0, '0'], [2000, '2k'], [4000, '4k'], [6000, '6k'], [8000, '8k'], [10000, '10k']];
  const a1 = axes(k, { x: 110, y: 120, w: 540, h: 320, x0: 0, x1: 10000, y0: 10, y1: 95, title: 'AIME accuracy during training',
    xlabel: 'training step', yticks: [[20, '20%'], [40, '40%'], [60, '60%'], [80, '80%']], xticks: ticks, at: 0 });
  const a2 = axes(k, { x: 820, y: 120, w: 540, h: 320, x0: 0, x1: 10000, y0: 0, y1: 20000, title: 'Average length of a response',
    xlabel: 'training step', yticks: [[0, '0'], [5000, '5k'], [10000, '10k'], [15000, '15k'], [20000, '20k']], xticks: ticks, at: 0.2 });
  // legend
  k.at(0.3);
  k.line(72, 96, 102, 96, { c: C.rust, w: 2.4 }); k.text(112, 102, 'pass@1', { size: 16, c: C.muted });
  k.line(200, 96, 230, 96, { c: C.ink, w: 2.4 }); k.text(240, 102, 'majority vote of 16', { size: 16, c: C.muted });
  k.at(0.5);
  k.poly(R1_C16.map(([s, v]) => [a1.sx(s), a1.sy(v)]), { c: C.ink, w: 2.2, dur: 1800, step: 0.1 });
  k.poly(R1_P1.map(([s, v]) => [a1.sx(s), a1.sy(v)]), { c: C.rust, w: 2.2, dur: 1800 });
  const L = r1Length();
  const band = L.map(([s, v, b]) => [a2.sx(s), a2.sy(Math.min(20000, v + b))]).concat(L.slice().reverse().map(([s, v, b]) => [a2.sx(s), a2.sy(Math.max(0, v - b))]));
  k.at(0.9);
  k.path('M' + band.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z', { fill: C.rustWash, c: 'none', fade: true, layer: 'fill' });
  k.poly(L.map(([s, v]) => [a2.sx(s), a2.sy(v)]), { c: C.rust, w: 1.6, dur: 2200 });
};

D.marina = k => {
  /* Marina Beach at sunrise with the Chennai lighthouse: sea in perspective, sun glitter, kattumarams,
     a kite flyer, footprints, and a banded triangular-plan tower with gallery, lantern and beam. */
  const H = 615, r = rng(23), INK = '#4a4843';
  const seaEnd = 1340;
  k.step = 0;
  // --- horizon, sun and its glitter path
  k.line(0, H, 1600, H, { c: C.grey, w: 1.2, at: 0, dur: 1500 });
  const SX = 720;
  k.path(`M${SX - 58} ${H}A58 58 0 0 1 ${SX + 58} ${H}`, { c: C.rust, w: 1.8, at: 0.3, dur: 900 });
  [76, 96].forEach((R, i) => k.path(`M${SX - R} ${H}A${R} ${R} 0 0 1 ${SX + R} ${H}`, { c: C.rust, w: 1, op: .35 - i * .12, dash: '2 7', at: 0.7 + i * 0.1 }));
  for (let j = 0; j < 9; j++) {
    const y = H + 8 + j * 9 + j * j * 0.6, half = 64 - j * 6;
    for (let x = SX - half; x < SX + half; x += 14 + r() * 8) k.line(x, y, x + 6 + r() * 6, y, { c: C.rust, w: 1.3, op: .7, at: 0.9 + j * 0.05 });
  }
  // --- distant ship and two kattumarams under sail
  const ship = (x, at) => { k.path(`M${x - 30} ${H - 2}L${x + 34} ${H - 2}L${x + 28} ${H - 8}L${x - 34} ${H - 8}Z`, { c: INK, w: 1.2, at }); k.rect(x + 2, H - 16, 16, 8, { r: 1, c: INK, w: 1.1, at: at + 0.1 }); k.line(x + 8, H - 16, x + 8, H - 24, { c: INK, w: 1, at: at + 0.15 }); };
  ship(1130, 1.0);
  const sail = (x, y, s, at) => {
    k.path(`M${x - 34 * s} ${y - 4 * s}Q${x} ${y + 6 * s} ${x + 38 * s} ${y - 8 * s}`, { c: INK, w: 1.5, at });
    k.line(x - 30 * s, y - 1 * s, x + 34 * s, y - 5 * s, { c: INK, w: 1, at: at + 0.05 });
    k.line(x - 2 * s, y - 3 * s, x + 4 * s, y - 64 * s, { c: INK, w: 1.3, at: at + 0.1 });
    k.path(`M${x + 4 * s} ${y - 64 * s}Q${x + 30 * s} ${y - 36 * s} ${x + 30 * s} ${y - 10 * s}L${x - 2 * s} ${y - 8 * s}Z`, { c: C.rust, w: 1.4, fill: C.rustWash, at: at + 0.15 });
  };
  sail(250, H + 10, 0.75, 1.1); sail(420, H + 6, 0.55, 1.25);
  // --- sea: rows of wavelets, small and dense at the horizon, larger towards the shore
  for (let i = 0; i < 9; i++) {
    const y = H + 14 + 3 * i + 1.15 * i * i, amp = 1.6 + i * 0.75, len = 9 + i * 3.2;
    let x = r() * 40;
    while (x < seaEnd) {
      if (Math.abs(x - SX) > 80 - i * 4 || i > 6) {
        const n = 1 + Math.floor(r() * 3);
        let d = `M${x.toFixed(1)} ${y.toFixed(1)}`;
        for (let q = 0; q < n; q++) d += `q${(len / 2).toFixed(1)} ${(-amp).toFixed(1)} ${len.toFixed(1)} 0`;
        k.path(d, { c: i < 3 ? C.faint : '#c9c4b8', w: 1 + i * 0.07, at: 0.5 + i * 0.09 + r() * 0.25 });
        x += n * len;
      }
      x += 24 + r() * (70 + i * 10);
    }
  }
  // --- breaking wave with curls, then the wet-sand line
  let crest = 'M0 726';
  for (let x = 0; x < seaEnd + 120; x += 64) crest += `c18 -10 40 -12 52 -2c4 4 -2 9 -7 6c10 2 13 -2 19 -4`;
  k.path(crest, { c: C.grey, w: 1.5, at: 1.5, dur: 1600 });
  let foam = 'M0 738'; for (let x = 0; x < 1600; x += 22) foam += `q11 ${3 + r() * 3} 22 0`;
  k.path(foam, { c: C.faint, w: 1.1, at: 1.8, dur: 1200 });
  k.path('M0 752C360 760 720 744 1040 756S1440 748 1600 742', { c: C.grey, w: 1.2, dash: '1 6', at: 1.9 });
  // --- sand: stipple and a trail of footprints
  for (let i = 0; i < 150; i++) { const y = 770 + Math.pow(r(), 0.8) * 125; k.dot(r() * 1590 + 5, y, 0.9 + r() * 0.9, { c: '#d2ccbf', at: 2.0 + r() * 0.5 }); }
  for (let i = 0; i < 9; i++) {
    const t = i / 8, x = 470 + t * 300, y = 892 - t * 120 + Math.sin(t * 5) * 6, side = i % 2 ? 1 : -1;
    k.path(`M${x + side * 6} ${y - 6}a3.2 5.4 -20 1 0 0.1 0`, { c: '#bdb6a8', w: 1.1, at: 2.2 + i * 0.06 });
  }
  // --- a kattumaram pulled up on the sand, its net, and a fisherman
  const BX = 930, BY = 836;
  [0, 7, 14].forEach((dy, i) => k.path(`M${BX - 120} ${BY + dy - 8}C${BX - 60} ${BY + dy + 2} ${BX + 60} ${BY + dy + 2} ${BX + 112} ${BY + dy - 10}Q${BX + 130} ${BY + dy - 18} ${BX + 132} ${BY + dy - 30}`, { c: INK, w: 1.5, at: 2.4 + i * 0.08 }));
  [-80, -10, 60].forEach((dx, i) => k.line(BX + dx, BY - 9, BX + dx + 2, BY + 18, { c: C.rust, w: 1.4, at: 2.7 + i * 0.05 }));
  k.line(BX - 140, BY - 30, BX + 70, BY - 52, { c: INK, w: 1.3, at: 2.8 });
  k.path(`M${BX - 110} ${BY - 33}Q${BX - 20} ${BY - 60} ${BX + 50} ${BY - 50}Q${BX - 20} ${BY - 40} ${BX - 110} ${BY - 33}Z`, { c: C.rust, w: 1.2, fill: C.rustWash, at: 2.85 });
  const NX = 1110, NY = 852;
  k.path(`M${NX - 46} ${NY}Q${NX - 30} ${NY - 34} ${NX} ${NY - 36}Q${NX + 34} ${NY - 34} ${NX + 48} ${NY}`, { c: INK, w: 1.3, at: 3.0 });
  for (let j = -3; j <= 3; j++) k.line(NX + j * 12 - 8, NY - 2, NX + j * 10 + 6, NY - 30 + Math.abs(j) * 6, { c: '#c9c4b8', w: 0.9, at: 3.05 });
  const person = (x, y, s, at, armUp) => {
    k.circle(x, y - 62 * s, 7 * s, { c: INK, w: 1.4, at });
    k.line(x, y - 54 * s, x, y - 24 * s, { c: INK, w: 1.5, at: at + 0.05 });
    k.path(`M${x - 9 * s} ${y}L${x} ${y - 24 * s}L${x + 9 * s} ${y}`, { c: INK, w: 1.5, at: at + 0.1 });
    k.path(armUp ? `M${x - 12 * s} ${y - 34 * s}L${x} ${y - 48 * s}L${x + 14 * s} ${y - 66 * s}` : `M${x - 12 * s} ${y - 32 * s}L${x} ${y - 48 * s}L${x + 12 * s} ${y - 32 * s}`, { c: INK, w: 1.4, at: at + 0.12 });
  };
  person(1048, 830, 1, 3.1, false);
  // --- a child flying a kite over the water
  person(300, 860, 0.8, 3.0, true);
  const KX = 168, KY = 548;
  k.path(`M${300 + 11} ${860 - 53}Q240 700 ${KX + 8} ${KY + 20}`, { c: C.grey, w: 0.9, at: 3.2, dur: 900 });
  k.path(`M${KX} ${KY - 18}L${KX + 15} ${KY}L${KX} ${KY + 22}L${KX - 15} ${KY}Z`, { c: C.rust, w: 1.4, fill: C.rustWash, at: 3.5 });
  k.line(KX, KY - 18, KX, KY + 22, { c: C.rust, w: 1, at: 3.55 }); k.line(KX - 15, KY, KX + 15, KY, { c: C.rust, w: 1, at: 3.55 });
  k.path(`M${KX} ${KY + 22}q-10 10 0 18q10 8 0 18q-8 8 -2 14`, { c: C.rust, w: 1, at: 3.6 });
  // --- gulls heading out to sea
  [[1000, 560, 1], [1032, 545, .9], [1064, 532, .8], [1030, 576, .85], [1180, 572, .7]].forEach(([x, y, s], i) =>
    k.path(`M${x - 13 * s} ${y + 2 * s}q7 -9 13 -1q6 -8 13 1`, { c: INK, w: 1.3, at: 3.3 + i * 0.07 }));
  // --- the lighthouse: triangular plan, front edge towards us, so its bands read as shallow chevrons
  const LX = 1468, base = 800, top = 214, at0 = 3.6;
  const L = y => LX - (24 + 18 * (y - top) / (base - top)), R = y => LX + (19 + 15 * (y - top) / (base - top));
  const sag = 7;
  k.path(`M${L(base)} ${base - sag}L${L(top)} ${top - sag}L${LX} ${top}L${LX} ${base}Z`, { c: C.ink, w: 1.8, fill: C.paper, at: at0, dur: 1100 });
  k.path(`M${LX} ${base}L${LX} ${top}L${R(top)} ${top - sag + 2}L${R(base)} ${base - sag + 2}Z`, { c: C.ink, w: 1.8, fill: C.paper, at: at0 + 0.1, dur: 1100 });
  [0.35, 0.68].forEach((t, i) => k.line(LX + t * (R(base) - LX), base - 2, LX + t * (R(top) - LX), top + 2, { c: C.faint, w: 1.1, at: at0 + 0.5 + i * 0.05 }));
  const band = (y1, y2, at) => {
    k.path(`M${L(y1)} ${y1 - sag}L${LX} ${y1}L${R(y1)} ${y1 - sag + 2}L${R(y2)} ${y2 - sag + 2}L${LX} ${y2}L${L(y2)} ${y2 - sag}Z`, { c: C.rust, w: 1.3, fill: C.rustWash, at });
    k.line(LX, y1, LX, y2, { c: C.rust, w: 1.3, at });
  };
  [[262, 318], [384, 440], [506, 562], [628, 684]].forEach(([a, b], i) => band(a, b, at0 + 0.7 + i * 0.1));
  [236, 350, 472, 594, 716].forEach((y, i) => k.rect(LX - 17, y, 7, 16, { r: 1.5, c: C.ink, w: 1.1, at: at0 + 1.1 + i * 0.04 }));
  // gallery slab, railing, lantern room, dome, finial
  const GL = LX - 52, GR = LX + 46, GY = top - 4;
  k.path(`M${GL} ${GY - 6}L${LX} ${GY + 2}L${GR} ${GY - 4}L${GR} ${GY - 12}L${LX} ${GY - 6}L${GL} ${GY - 14}Z`, { c: C.ink, w: 1.5, fill: C.paper, at: at0 + 1.3 });
  for (let x = GL + 4; x <= GR - 2; x += 9) { const yb = GY - 13 + Math.abs(x - LX) * -0.14 + 7; k.line(x, yb, x, yb - 20, { c: C.ink, w: 0.9, at: at0 + 1.4 }); }
  k.path(`M${GL + 2} ${GY - 34}L${LX} ${GY - 27}L${GR - 2} ${GY - 32}`, { c: C.ink, w: 1.2, at: at0 + 1.45 });
  const LT = GY - 82;
  k.path(`M${LX - 22} ${GY - 27}L${LX - 22} ${LT}L${LX + 22} ${LT}L${LX + 22} ${GY - 27}`, { c: C.ink, w: 1.4, fill: C.paper, at: at0 + 1.5 });
  [[-22, 0], [0, 22]].forEach(([a, b]) => k.line(LX + a, GY - 27, LX + b, LT, { c: C.faint, w: 0.9, at: at0 + 1.55 }));
  k.line(LX, LT, LX, GY - 27, { c: C.ink, w: 1, at: at0 + 1.55 });
  k.path(`M${LX - 27} ${LT}Q${LX} ${LT - 38} ${LX + 27} ${LT}Z`, { c: C.ink, w: 1.5, fill: C.paper, at: at0 + 1.6 });
  k.line(LX, LT - 19, LX, LT - 36, { c: C.ink, w: 1.2, at: at0 + 1.65 }); k.circle(LX, LT - 39, 3, { c: C.ink, w: 1.1, at: at0 + 1.65 });
  // the light and its beam
  const LY = (LT + GY - 27) / 2;
  k.circle(LX, LY, 8, { c: C.lilac, w: 1.5, fill: C.wash, at: at0 + 1.8 });
  [15, 24].forEach((R2, i) => k.circle(LX, LY, R2, { c: C.lilac, w: 1, op: .45 - i * .15, dash: '2 5', at: at0 + 1.9 + i * 0.08 }));
  const bx = LX - 26, far = LX - 250;
  k.path(`M${bx} ${LY - 6}L${far} ${LY - 46}M${bx} ${LY + 6}L${far} ${LY + 52}`, { c: C.lilac, w: 1.3, dash: '7 8', at: at0 + 2.1 });
  for (let j = 1; j < 4; j++) { const t = j / 4; k.line(bx - 60 - j * 20, LY - 6 - (j * 9), bx - 60 - j * 20, LY + 6 + j * 10, { c: C.lilac, w: 0.9, op: .35, at: at0 + 2.2 + j * 0.05 }); }
  // keeper's house and steps at the foot
  k.path(`M${LX - 92} ${base + 6}L${LX - 92} ${base - 28}L${LX - 46} ${base - 28}`, { c: C.ink, w: 1.4, at: at0 + 0.3 });
  k.path(`M${LX + 34} ${base - 26}L${LX + 84} ${base - 26}L${LX + 84} ${base + 6}`, { c: C.ink, w: 1.4, at: at0 + 0.3 });
  k.rect(LX - 8, base - 26, 16, 26, { r: 1, c: C.ink, w: 1.2, at: at0 + 0.4 });
  k.line(LX - 120, base + 6, LX + 112, base + 6, { c: C.ink, w: 1.6, at: at0 + 0.2 });
  k.line(LX - 104, base + 14, LX + 98, base + 14, { c: C.grey, w: 1.1, at: at0 + 0.25 });
};

D.gantt = k => {
  const X0 = 250, X1 = 1340, sx = m => X0 + (X1 - X0) * m / 100, P = 27, AX = 640;
  const bar = (y, a, b, c, at, dur) => k.line(sx(a), y, sx(b), y, { c, w: 12, cap: 'round', at, dur, step: 0 });
  const label = (y, s, at) => k.text(225, y + 6, s, { a: 'end', size: 17, c: '#3a3936', at, step: 0 });
  const head = (y, s, mins, at, mc) => { k.text(20, y, s, { size: 19, wt: 600, at, step: 0 }); k.text(20 + s.length * 10.1 + 20, y, mins, { size: 18, c: mc || C.muted, at, step: 0 }); };
  const answer = (m, y, at) => { k.diamond(sx(m) + 10, y, 8, { at, step: 0 }); k.text(sx(m) + 26, y + 6, 'answer', { size: 15, c: C.muted, at, step: 0 }); };
  // grid + axis
  [0, 25, 50, 75, 100].forEach(m => {
    k.line(sx(m), 40, sx(m), AX - 22, { c: C.grid, w: 1.1, at: 0, step: 0, dur: 400 });
    k.text(sx(m), AX + 6, m === 100 ? '100 min' : String(m), { a: 'middle', size: 15, c: C.muted, at: 0, step: 0 });
  });
  k.text(225, AX + 6, 'elapsed', { a: 'end', size: 15, c: C.muted, at: 0, step: 0 });
  // 1. extended reasoning
  head(24, 'Extended reasoning', '100 minutes', 0.1);
  label(56, 'Agent', 0.1); bar(56, 0, 100, C.ink, 0.2, 1700);
  k.diamond(sx(100), 56, 8, { at: 1.9, step: 0 }); k.text(sx(100) - 14, 38, 'answer', { a: 'end', size: 15, c: C.muted, at: 1.9, step: 0 });
  // 2. independent attempts
  const t2 = 2.2, y2 = 128;
  head(98, 'Independent attempts, then selection', '28 minutes', t2);
  [0, 1, 2, 3].forEach(i => { label(y2 + i * P, 'Attempt ' + (i + 1), t2); bar(y2 + i * P, 0, 24, C.slate, t2 + 0.1 + i * 0.06, 700); });
  const ySel = y2 + 4 * P;
  label(ySel, 'Selection', t2);
  [0, 1, 2, 3].forEach(i => k.curve(sx(24) + 8, y2 + i * P, sx(24) + 16, ySel - 12, sx(24) + 4, ySel - 4, { c: C.slate, w: 1.2, at: t2 + 0.9, step: 0, dur: 300 }));
  bar(ySel, 24, 28, C.slate, t2 + 1.05, 300);
  answer(28, ySel, t2 + 1.35);
  // 3. communicating organisation (with a lead)
  const t3 = 3.9, y3 = 308, rows = { CEO: y3, Investigator: y3 + P, Builder: y3 + 2 * P, Tester: y3 + 3 * P };
  head(278, 'A communicating organisation, with a lead', '46 minutes', t3);
  Object.entries(rows).forEach(([n, y]) => label(y, n, t3));
  bar(rows.CEO, 0, 8, C.ink, t3 + 0.1, 400);
  [['Investigator', 8, 29], ['Builder', 9, 37], ['Tester', 10, 35]].forEach(([n, a, b], i) => {
    k.curve(sx(8) + 4, rows.CEO + 6, sx(a) - 22, (rows.CEO + rows[n]) / 2, sx(a), rows[n], { c: C.rust, w: 1.3, dash: '2 5', at: t3 + 0.5 + i * 0.08, step: 0 });
    bar(rows[n], a, b, C.rust, t3 + 0.6 + i * 0.08, 1100);
  });
  const vmsg = (m, y1, y2, c, at) => { const d = Math.sign(y2 - y1); k.arrow(sx(m), y1 + d * 9, sx(m), y2 - d * 10, { c, w: 1.5, head: 6, at, step: 0 }); };
  vmsg(16, rows.Investigator, rows.Builder, C.rust, t3 + 1.0); vmsg(20, rows.Builder, rows.Tester, C.rust, t3 + 1.15); vmsg(25, rows.Tester, rows.Builder, C.rust, t3 + 1.3);
  vmsg(29, rows.Investigator, rows.CEO, C.rust, t3 + 1.5); vmsg(35, rows.Tester, rows.CEO, C.rust, t3 + 1.65); vmsg(37, rows.Builder, rows.CEO, C.rust, t3 + 1.8);
  bar(rows.CEO, 37, 46, C.ink, t3 + 1.95, 500);
  answer(46, rows.CEO, t3 + 2.5);
  // 4. peers with a message board (our sketch, s³-style: no lead)
  const t4 = t3 + 2.9, yB = 458, peers = [0, 1, 2, 3].map(i => yB + (i + 1) * P);
  head(428, 'Peers with a message board, no lead', 'our sketch, not measured', t4, C.lilac);
  label(yB, 'Board', t4);
  k.rect(sx(0), yB - 9, sx(36) - sx(0), 18, { r: 6, c: C.lilac, w: 1.2, dash: '3 5', at: t4 + 0.05, step: 0 });
  peers.forEach((y, i) => label(y, 'Peer ' + (i + 1), t4));
  [[0, 31], [0, 33], [0, 28], [0, 34]].forEach(([a, b], i) => bar(peers[i], a, b, C.lilac, t4 + 0.15 + i * 0.05, 1000));
  [[6, 1], [9, 0], [12, 3], [15, 2]].forEach(([m, i], j) => vmsg(m, peers[i], yB, C.lilac, t4 + 0.7 + j * 0.15));
  [[19, 2], [22, 0], [26, 3]].forEach(([m, i], j) => vmsg(m, yB, peers[i], C.lilac, t4 + 1.4 + j * 0.15));
  answer(35, peers[3], t4 + 2.0);
};
D.clock = k => {
  const X0 = 60, sx = v => X0 + v * 1.25;
  k.text(20, 34, 'A time-independent reward', { size: 19, wt: 600 });
  const runs = [['fast team', 110, 0.2], ['slow team', 290, 0.7]];
  runs.forEach(([n, len], i) => {
    const y = 90 + i * 64;
    k.text(20, y - 16, n, { size: 15, c: C.muted, step: 0 });
    k.line(X0, y, sx(len), y, { c: C.slate, w: 12, dur: 500 + len * 2 });
    k.check(sx(len) + 26, y, 1, { c: C.ink });
    k.text(600, y + 7, 'R = 1.00', { a: 'end', size: 18, mono: true });
  });
  k.text(600, 220, 'same score', { a: 'end', size: 16, c: C.rust, italic: true });
  k.at(1.4);
  k.line(20, 262, 620, 262, { c: C.faint, w: 1.2, dash: '4 6' });
  k.text(20, 310, 'With s³’s token cost (on success only)', { size: 19, wt: 600 });
  runs.forEach(([n, len, frac], i) => {
    const y = 366 + i * 64, r = 1 - 0.25 * frac;
    k.text(20, y - 16, `${n} · ${Math.round(frac * 100)}% of allowance`, { size: 15, c: C.muted, step: 0 });
    k.line(X0, y, sx(len), y, { c: C.slate, w: 12, dur: 500 + len * 2 });
    k.check(sx(len) + 26, y, 1, { c: C.ink });
    k.text(600, y + 7, 'R = ' + r.toFixed(2), { a: 'end', size: 18, mono: true, c: i ? C.rust : C.ink });
  });
  k.text(600, 500, 'the efficient team wins the comparison', { a: 'end', size: 16, c: C.rust, italic: true });
};

D.primitives = k => {
  /* four equal columns on a 1800-wide canvas, shown at 1400 px, so lettering is set larger */
  const r = rng(3), T = 25, L = 19;
  const head = (x, s, c) => k.text(x, 30, s, { a: 'middle', size: T, wt: 600, c: c || C.ink, step: 0 });
  // 1 · Kimi
  const KX = 225;
  head(KX, 'Kimi K2.5 Agent Swarm');
  k.text(KX, 76, 'orchestrator', { a: 'middle', size: L, c: C.muted, step: 0 });
  const ko = [KX, 112];
  const subs = [...Array(7)].map((_, i) => [KX - 150 + i * 50, 360 - Math.sin(i / 6 * Math.PI) * 28]);
  k.step = 0.05;
  subs.forEach(([x, y]) => k.line(ko[0], ko[1] + 12, x, y - 10, { c: C.faint, w: 1.4 }));
  k.dot(ko[0], ko[1], 13, { c: C.rust });
  subs.forEach(([x, y]) => k.dot(x, y, 9.5, {}));
  k.text(KX, 430, 'sub-agents (frozen)', { a: 'middle', size: L, c: C.muted });
  // 2 · Avalon-M1
  const AX = 675;
  k.at(0.6);
  head(AX, 'GR Avalon-M1');
  k.text(AX, 76, 'CEO', { a: 'middle', size: L, c: C.muted, step: 0 });
  const bc = [AX, 262], bw = 180, bh = 50, ceo = [AX, 112];
  const sp = [[-160, 170], [-185, 285], [-135, 395], [-20, 430], [120, 400], [180, 290], [160, 175]].map(([dx, y]) => [AX + dx, y]);
  k.line(ceo[0], ceo[1] + 13, bc[0], bc[1] - bh / 2 - 4, { c: C.faint, w: 1.4 });
  sp.forEach(([x, y]) => { const e = edge(bc[0], bc[1], bw, bh, x, y, 4); k.line(x, y, e[0], e[1], { c: C.faint, w: 1.4, step: 0.03 }); });
  k.rect(bc[0] - bw / 2, bc[1] - bh / 2, bw, bh, { fill: C.paper });
  k.text(bc[0], bc[1] + 7, 'message board', { a: 'middle', size: L, c: C.muted });
  k.dot(ceo[0], ceo[1], 13, { c: C.rust });
  sp.forEach(([x, y]) => k.dot(x, y, 9.5, {}));
  [[0, 4], [1, 5], [3, 6]].forEach(([a, b]) => k.line(sp[a][0], sp[a][1], sp[b][0], sp[b][1], { c: C.grey, w: 1.2, dash: '4 6' }));
  // 3 · OpenAI
  const OX = 1125;
  k.at(1.2);
  head(OX, 'OpenAI, as described');
  const oc = [OX - 50, 258], obw = 86, obh = 32, pts = [];
  [[78, 18], [118, 24], [150, 26]].forEach(([R, n], ring) => {
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + ring * .2 + (r() - .5) * .1; pts.push([oc[0] + R * Math.cos(a), oc[1] + R * Math.sin(a)]); }
  });
  k.step = 0.008;
  pts.forEach(([x, y]) => { const e = edge(oc[0], oc[1], obw, obh, x, y, 3); k.line(x, y, e[0], e[1], { c: C.faint, w: 1, dur: 300 }); });
  k.rect(oc[0] - obw / 2, oc[1] - obh / 2, obw, obh, { fill: C.paper });
  k.text(oc[0], oc[1] + 6, 'board', { a: 'middle', size: 16, c: C.muted });
  pts.forEach(([x, y]) => k.dot(x, y, 4.6, {}));
  k.step = 0.05;
  const IX = OX + 168;
  [[IX, 125], [IX, 258], [IX, 391]].forEach(([x, y]) => {
    const ip = [...Array(9)].map((_, i) => { const a = i / 9 * Math.PI * 2; return [x + 38 * Math.cos(a), y + 38 * Math.sin(a)]; });
    ip.forEach(([px, py]) => { const e = edge(x, y, 30, 14, px, py, 2); k.line(px, py, e[0], e[1], { c: C.faint, w: 1, step: 0.005 }); });
    k.rect(x - 15, y - 7, 30, 14, { r: 4, fill: C.paper, w: 1.3 });
    ip.forEach(([px, py]) => k.dot(px, py, 4, { step: 0.005 }));
  });
  k.text(oc[0], 452, '~10,000 agents', { a: 'middle', size: L, c: C.muted });
  k.text(IX, 452, 'groups', { a: 'middle', size: L, c: C.muted });
  // 4 · s³: peers only, no centre
  const SX = 1575;
  k.at(1.9);
  head(SX, 's³ (this paper)', C.lilac);
  k.text(SX, 76, 'no lead, no board', { a: 'middle', size: L, c: '#7b5aa0', step: 0 });
  const P = [[SX - 105, 165], [SX + 105, 165], [SX + 105, 355], [SX - 105, 355]];
  k.rect(SX - 190, 102, 380, 318, { r: 16, c: C.lilac, w: 1.4, dash: '2 7' });
  k.step = 0.1;
  [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]].forEach(([a, b]) => {
    const [x1, y1] = P[a], [x2, y2] = P[b];
    const s1 = toward(x1, y1, x2, y2, 20), e1 = toward(x2, y2, x1, y1, 20);
    k.line(s1[0], s1[1], e1[0], e1[1], { c: C.rust, w: 1.7 });
  });
  k.at(2.6);
  P.forEach(([x, y]) => k.dot(x, y, 11, { c: C.ink, step: 0.06 }));
  P.forEach(([x, y], i) => k.envelope(x + (i === 0 || i === 3 ? -36 : 36), y + (i < 2 ? -30 : 30), 0.85, { c: C.rust, w: 1.4, step: 0.05 }));
  k.text(SX, 452, 'peers choose when to read', { a: 'middle', size: L, c: C.muted });
};

D.orgs = k => {
  // hierarchy
  const lead = [330, 110], ws = [150, 270, 390, 510];
  k.agent(lead[0], lead[1], 1.25);
  k.text(lead[0], 40, 'lead agent', { a: 'middle', size: 16, c: C.muted });
  ws.forEach(x => k.agent(x, 360, 1.0, { step: 0.04 }));
  k.step = 0.08;
  ws.forEach(x => {
    k.arrow(lead[0] - 8 + (x - lead[0]) * 0.08, lead[1] + 22, x - 8, 300, { w: 1.6, head: 8 });
    k.arrow(x + 10, 300, lead[0] + 10 + (x - lead[0]) * 0.08, lead[1] + 24, { c: C.rust, w: 1.4, dash: '5 6', head: 7 });
  });
  k.line(40, 420, 610, 420, { c: C.faint, w: 1 });
  k.text(330, 410, 'assigns work  ·  collects results', { a: 'middle', size: 15, c: C.muted });
  // distributed
  k.at(1.1);
  const P = [[920, 130], [1220, 130], [920, 340], [1220, 340]];
  P.forEach(([x, y]) => {
    k.agent(x, y, 1.15, { step: 0 });
    k.rect(x + 34, y - 40, 44, 32, { r: 4, w: 1.4, fill: C.paper });
    k.path(`M${x + 34} ${y - 26}H${x + 48}L${x + 52} ${y - 20}H${x + 60}L${x + 64} ${y - 26}H${x + 78}`, { w: 1.3, step: 0 });
    k.t += 0.08;
  });
  k.text(1070, 40, 'each agent has an inbox', { a: 'middle', size: 16, c: C.muted });
  k.step = 0.12;
  [[0, 1, -40], [1, 3, 40], [3, 2, 40], [2, 0, -40], [0, 3, 0], [2, 1, 0]].forEach(([a, b, bend]) => {
    const [x1, y1] = P[a], [x2, y2] = P[b];
    const s = toward(x1, y1 - 14, x2, y2 - 14, 46), e = toward(x2, y2 - 14, x1, y1 - 14, 54);
    const mx = (s[0] + e[0]) / 2 + (y2 - y1 ? bend : 0) * Math.sign(x1 - 1070 || 1), my = (s[1] + e[1]) / 2 + (x2 - x1 ? bend : 0);
    k.curve(s[0], s[1], mx, my, e[0], e[1], { c: C.rust, w: 1.6, arrow: true, head: 7 });
  });
  k.line(790, 420, 1360, 420, { c: C.faint, w: 1 });
  k.text(1075, 410, 'peers message  ·  each decides when to read', { a: 'middle', size: 15, c: C.muted });
};

D.problems = k => {
  // 1. moving teammates
  k.agent(120, 250, 1.4);
  k.text(120, 292, 'learner', { a: 'middle', size: 15, c: C.muted });
  k.text(330, 40, 'teammates: last update → now', { a: 'middle', size: 15, c: C.muted });
  [90, 180, 270].forEach(y => {
    k.agent(270, y, 0.95, { c: C.faint, w: 1.4, step: 0 });
    k.arrow(298, y - 14, 348, y - 14, { c: C.grey, w: 1.3, head: 6, step: 0.03 });
    k.agent(380, y, 0.95, { step: 0.08 });
  });
  k.curve(150, 214, 200, 150, 236, 120, { c: C.faint, w: 1.2, dash: '3 5' });
  // 2. credit assignment
  k.at(0.9);
  const xs = [600, 670, 740, 810];
  k.rect(560, 40, 290, 70, { r: 10, wash: '#eef4ea', c: C.ink });
  k.check(650, 75, 1.4); k.text(684, 83, 'team wins', { size: 18 });
  xs.forEach((x, i) => {
    k.agent(x, 225, 0.95, { step: 0.04 });
    k.line(x, 115, x, 180, { c: C.faint, w: 1.2, step: 0.02 });
    k.rect(x - 22, 250, 44, 30, { r: 5, c: i === 2 ? C.rust : C.ink, w: i === 2 ? 2 : 1.4, wash: i === 2 ? C.rustWash : null, step: 0.03 });
  });
  k.text(740, 271, '?', { a: 'middle', size: 20, c: C.rust, wt: 600 });
  k.text(705, 315, 'one weak action, rewarded anyway', { a: 'middle', size: 15, c: C.muted });
  // 3. messages change observations
  k.at(1.7);
  const A = [1030, 250], B = [1270, 250];
  k.agent(A[0], A[1], 1.1); k.agent(B[0], B[1], 1.1);
  k.rect(1190, 40, 180, 140, { r: 8, fill: C.paper });
  k.text(1280, 30, 'B’s context', { a: 'middle', size: 15, c: C.muted });
  [70, 92, 114].forEach((y, i) => k.line(1210, y, 1210 + [130, 110, 140][i], y, { c: C.grey, w: 2, step: 0.05 }));
  k.envelope(1100, 150, 1.1);
  k.curve(A[0] + 10, A[1] - 50, 1060, 140, 1084, 148, { c: C.rust, w: 1.6, step: 0.05 });
  k.curve(1116, 146, 1160, 136, 1206, 140, { c: C.rust, w: 1.6, arrow: true, head: 7 });
  k.line(1210, 140, 1330, 140, { c: C.rust, w: 2.4 });
  k.line(1210, 160, 1300, 160, { c: C.rust, w: 2.4 });
  k.text(1030, 300, 'A', { a: 'middle', size: 16, c: C.muted }); k.text(1270, 300, 'B', { a: 'middle', size: 16, c: C.muted });
};

D.ctde = k => {
  const xs = [300, 566, 833, 1100], top = [700, 70];
  k.rect(top[0] - 230, top[1] - 38, 460, 76, { r: 12, c: C.lilac, w: 2, wash: C.wash });
  k.text(top[0], top[1] - 4, 'shared policy θ  +  team reward', { a: 'middle', size: 21, wt: 600, c: C.lilac });
  k.text(top[0], top[1] + 22, 'training sees every team member’s outcome', { a: 'middle', size: 15, c: '#7b5aa0' });
  k.at(0.5);
  xs.forEach(x => k.agent(x, 300, 1.3, { step: 0.08 }));
  k.step = 0.08;
  xs.forEach(x => k.curve(top[0] + (x - top[0]) * 0.32, top[1] + 40, (x + top[0]) / 2, 170, x, 238, { c: C.lilac, w: 1.6, dash: '6 6', arrow: true, head: 8 }));
  k.at(1.3);
  const obs = [['agent_3', '“five”'], ['agent_41', '“twenty-six”'], ['agent_9', '“five”'], ['agent_17', '“seventy-eight”']];
  xs.forEach((x, i) => {
    k.rect(x - 95, 345, 190, 92, { r: 8, fill: C.paper, step: 0 });
    k.text(x, 374, obs[i][0], { a: 'middle', size: 15, mono: true, c: C.muted, step: 0 });
    k.text(x, 400, obs[i][1], { a: 'middle', size: 18, step: 0 });
    k.text(x, 424, 'own inbox, own history', { a: 'middle', size: 14, c: C.muted, step: 0 });
    k.line(x, 312, x, 340, { w: 1.4 });
  });
  k.at(2.0);
  k.line(250, 476, 290, 476, { c: C.lilac, w: 1.6, dash: '6 6' }); k.text(300, 482, 'training signal, team-wide', { size: 16, c: C.muted });
  k.line(760, 476, 800, 476, { w: 1.6 }); k.text(810, 482, 'acting, from own context only', { size: 16, c: C.muted });
};

D.tools = k => {
  const ag = [100, 300];
  k.agent(ag[0], ag[1], 1.8);
  const cards = [
    { y: 30, name: 'message(to, text)', l1: 'Send to one teammate, or to all.', l2: 'Doesn’t read or wait for replies.', icon: 'env' },
    { y: 210, name: 'read_messages()', l1: 'Returns up to 16 unread messages,', l2: 'with their senders.', icon: 'tray' },
    { y: 390, name: 'check_notifications()', l1: 'Unread counts by sender, never contents.', l2: 'Pushed to the agent on every arrival.', icon: 'bell' }
  ];
  k.step = 0.25;
  cards.forEach(c => {
    const x = 250, w = 500, h = 140, cy = c.y + h / 2;
    const at = k.t;
    k.curve(ag[0] + 34, ag[1] - 30, 200, cy, x - 6, cy, { c: C.grey, w: 1.4, at, step: 0 });
    k.rect(x, c.y, w, h, { r: 12, fill: C.paper, at: at + 0.1, step: 0 });
    k.text(x + 92, c.y + 48, c.name, { mono: true, size: 21, wt: 500, at: at + 0.3, step: 0 });
    k.text(x + 92, c.y + 82, c.l1, { size: 17, c: '#3a3936', at: at + 0.4, step: 0 });
    k.text(x + 92, c.y + 106, c.l2, { size: 17, c: '#3a3936', at: at + 0.45, step: 0 });
    const ix = x + 46, iy = cy;
    if (c.icon === 'env') k.envelope(ix, iy, 1.3, { c: C.rust, w: 1.7, at: at + 0.3 });
    if (c.icon === 'tray') {
      k.path(`M${ix - 22} ${iy - 4}L${ix - 14} ${iy - 18}H${ix + 14}L${ix + 22} ${iy - 4}V${iy + 14}H${ix - 22}Z`, { c: C.rust, w: 1.7, at: at + 0.3, step: 0 });
      k.path(`M${ix - 22} ${iy - 4}H${ix - 9}L${ix - 5} ${iy + 3}H${ix + 5}L${ix + 9} ${iy - 4}H${ix + 22}`, { c: C.rust, w: 1.7, at: at + 0.4, step: 0 });
    }
    if (c.icon === 'bell') {
      k.path(`M${ix - 15} ${iy + 10}C${ix - 11} ${iy + 4} ${ix - 13} ${iy - 16} ${ix} ${iy - 18}C${ix + 13} ${iy - 16} ${ix + 11} ${iy + 4} ${ix + 15} ${iy + 10}Z`, { c: C.rust, w: 1.7, at: at + 0.3, step: 0 });
      k.path(`M${ix - 5} ${iy + 14}Q${ix} ${iy + 20} ${ix + 5} ${iy + 14}`, { c: C.rust, w: 1.7, at: at + 0.45, step: 0 });
      k.dot(ix + 14, iy - 16, 5, { c: C.rust, at: at + 0.6, step: 0 });
    }
  });
};

D.aggregation = k => {
  const xs = [150, 400, 650, 900], words = ['five', 'twenty-six', 'five', 'seventy-eight'];
  xs.forEach((x, i) => {
    k.agent(x, 250, 1.35, { step: 0 });
    k.rect(x - 85, 40, 170, 64, { r: 8, fill: C.paper, step: 0.02 });
    k.text(x, 80, '“' + words[i] + '”', { a: 'middle', size: 21, serif: true, italic: true, step: 0 });
    k.line(x, 106, x, 196, { c: C.faint, w: 1.2, dash: '3 6', step: 0 });
    k.text(x + 30, 300, 'agent ' + 'ABCD'[i], { size: 15, c: C.muted });
  });
  k.at(1.0);
  k.line(xs[0] - 60, 372, xs[3] + 60, 372, { c: C.rust, w: 1.8, dur: 700 });
  k.text(xs[0] - 60, 402, 'messages: each agent tells the team its number', { size: 15, c: C.rust });
  k.step = 0.14;
  xs.forEach(x => { k.envelope(x, 345, 0.9, { c: C.rust, w: 1.4 }); k.line(x, 312, x, 334, { c: C.rust, w: 1.4, step: 0 }); k.line(x, 354, x, 370, { c: C.rust, w: 1.4, step: 0 }); });
  k.at(2.0);
  k.arrow(xs[3] + 45, 225, 1075, 225, { w: 1.8, head: 9 });
  k.rect(1085, 180, 300, 90, { r: 10, c: C.lilac, w: 2, wash: C.wash });
  k.text(1235, 234, '#### [5, 5, 26, 78]', { a: 'middle', size: 23, mono: true, c: C.lilac, wt: 500 });
  k.text(1235, 300, 'one correct answer solves the team', { a: 'middle', size: 15, c: C.muted });
};

D.ourrun = k => {
  const posts = [
    ['agent-001', 0.00, 'My number (agent-001): 37 (thirty-seven)'],
    ['agent-002', 1.07, 'My number is twenty-six (26). — agent-002'],
    ['agent-003', 2.86, 'My number (agent-003): 15 (fifteen)'],
    ['agent-004', 3.16, 'My number (agent-004): 69 (sixty-nine)']
  ];
  k.text(20, 22, '#general', { size: 17, mono: true, c: C.muted });
  k.step = 0.3;
  posts.forEach(([who, t, body], i) => {
    const y = 44 + i * 94, at = k.t;
    k.agent(46, y + 62, 0.85, { at, step: 0 });
    k.rect(90, y, 650, 74, { r: 10, fill: C.paper, at: at + 0.05, step: 0 });
    k.text(112, y + 28, `${who}  ·  +${t.toFixed(2)} s`, { size: 14, mono: true, c: C.muted, at: at + 0.15, step: 0 });
    k.text(112, y + 56, body, { size: 19, at: at + 0.2, step: 0 });
    k.t += 0.3;
  });
  // timeline
  k.at(1.6);
  const X0 = 90, X1 = 700, sx = s => X0 + (X1 - X0) * s / 3.5, ty = 470;
  k.line(X0, ty, X1, ty, { w: 1.5, dur: 600 });
  [0, 1, 2, 3].forEach(s => { k.line(sx(s), ty - 6, sx(s), ty + 6, { w: 1.3, step: 0 }); k.text(sx(s), ty + 30, s + ' s', { a: 'middle', size: 15, c: C.muted, step: 0 }); });
  posts.forEach(([, t], i) => { k.dot(sx(t), ty, 7, { c: C.rust, step: 0.1 }); });
  k.text(X1, ty - 22, 'board posts', { a: 'end', size: 15, c: C.rust });
  k.at(2.3);
  k.rect(90, 512, 650, 44, { r: 8, c: C.lilac, w: 1.6, wash: C.wash });
  k.text(415, 541, 'all four submit  [15, 26, 37, 69]  →  reward 1.0', { a: 'middle', size: 18, mono: true, c: C.lilac });
};

D.loop = k => {
  const W = 880;
  k.rect(240, 10, 400, 74, { r: 12, c: C.lilac, w: 2, wash: C.wash });
  k.text(440, 42, 'shared policy θ', { a: 'middle', size: 21, wt: 600, c: C.lilac });
  k.text(440, 68, 'same weights · separate contexts', { a: 'middle', size: 15, c: '#7b5aa0' });
  const ax = [110, 330, 550, 770], words = ['“five”', '“twenty-six”', '“five”', '“seventy-eight”'];
  k.step = 0.06;
  ax.forEach((x, i) => {
    k.arrow(440 + (x - 440) * 0.3, 88, x, 136, { c: C.grey, w: 1.3, head: 7 });
    k.rect(x - 95, 140, 190, 72, { r: 8, fill: C.paper });
    k.text(x, 170, 'Agent ' + 'ABCD'[i], { a: 'middle', size: 17, wt: 500 });
    k.text(x, 196, words[i], { a: 'middle', size: 16, serif: true, italic: true });
    k.arrow(x, 214, x, 254, { c: C.grey, w: 1.3, head: 7 });
  });
  k.rect(40, 258, 800, 70, { r: 10, c: C.rust, w: 1.8, wash: C.rustWash });
  k.text(440, 288, 'peer messages, separate inboxes', { a: 'middle', size: 18, wt: 500, c: C.rust });
  k.text(440, 313, 'message(to, text) · read_messages() · each agent chooses when', { a: 'middle', size: 15, mono: true, c: C.rust });
  k.arrow(440, 330, 440, 352, { c: C.grey, w: 1.3, head: 7 });
  k.rect(240, 356, 400, 50, { r: 8, fill: C.paper });
  k.text(440, 388, 'any agent: #### [5, 5, 26, 78]', { a: 'middle', size: 17, mono: true });
  k.text(440, 444, 'R = S · [1 − 0.25 · min(1, T / 36,864)]', { a: 'middle', size: 20, serif: true, italic: true });
  const lb = ['8 team attempts / problem', 'normalise the 8 rewards', '32 problems → 1 step', 'updated θ'];
  k.step = 0.1;
  lb.forEach((s, i) => {
    const x = 20 + i * 205;
    k.rect(x, 480, 185, 70, { r: 8, fill: C.paper });
    const parts = s.split(' / ').length > 1 ? [s.split(' / ')[0], 'per problem'] : s.includes('normalise') ? ['normalise the', '8 team rewards'] : s.includes('→') ? ['32 problems', '→ one optimiser step'] : ['updated θ', 'next rollout batch'];
    k.text(x + 92, 510, parts[0], { a: 'middle', size: 16, step: 0 });
    k.text(x + 92, 532, parts[1], { a: 'middle', size: 15, c: C.muted, step: 0 });
    if (i < 3) k.arrow(x + 188, 515, x + 202, 515, { c: C.grey, w: 1.3, head: 6, step: 0 });
  });
  k.path(`M${20 + 3 * 205 + 185} 515H${W - 6}V47H${646}`, { c: C.lilac, w: 1.6 });
  k.arrowHead(646, 47, Math.PI, { c: C.lilac, w: 1.6, head: 8 });
};

D.advantage = k => {
  const R = [0, 0.91, 0.88, 0, 0.94, 0, 0.85, 0];
  const mean = R.reduce((a, b) => a + b) / R.length;
  const sd = Math.sqrt(R.reduce((a, b) => a + (b - mean) ** 2, 0) / R.length);
  const base = 380, sc = 270, x0 = 70, gap = 70;
  k.text(20, 30, 'Eight team attempts at the same problem', { size: 19, wt: 600 });
  k.line(40, base, 620, base, { w: 1.5 });
  k.text(30, base - sc + 6, '1.0', { a: 'end', size: 14, c: C.muted });
  k.line(40, base - sc, 620, base - sc, { c: C.grid, w: 1 });
  k.step = 0.09;
  R.forEach((r, i) => {
    const x = x0 + i * gap;
    if (r > 0) k.rect(x - 20, base - r * sc, 40, r * sc, { r: 3, wash: '#efede6' });
    else k.cross(x, base - 14, 1, { c: C.grey, w: 1.8 });
    k.text(x, base + 26, 'team ' + (i + 1), { a: 'middle', size: 13, c: C.muted, step: 0 });
    k.text(x, r > 0 ? base - r * sc - 10 : base - 34, r ? r.toFixed(2) : '0', { a: 'middle', size: 14, mono: true, step: 0 });
  });
  k.at(1.2);
  const my = base - mean * sc;
  k.line(40, my, 620, my, { c: C.lilac, w: 1.8, dash: '7 6' });
  k.text(620, my - 9, 'mean ' + mean.toFixed(2), { a: 'end', size: 15, c: C.lilac });
  k.at(1.6);
  k.text(20, 456, 'advantage', { size: 15, c: C.muted });
  R.forEach((r, i) => {
    const a = (r - mean) / (sd + 1e-8), x = x0 + i * gap;
    k.text(x, 488, (a > 0 ? '+' : '−') + Math.abs(a).toFixed(2), { a: 'middle', size: 17, mono: true, wt: 500, c: a > 0 ? C.lilac : C.grey, step: 0.07 });
  });
  k.text(20, 536, 'every agent on a team shares its advantage', { size: 16, c: C.muted, italic: true });
};

D.maze = k => {
  const leaves = [...Array(27)].map((_, i) => 30 + i * 29.2);
  const d2 = [...Array(9)].map((_, i) => (leaves[i * 3] + leaves[i * 3 + 2]) / 2);
  const d1 = [...Array(3)].map((_, i) => (d2[i * 3] + d2[i * 3 + 2]) / 2);
  const root = (d1[0] + d1[2]) / 2, Y = [110, 215, 330, 445];
  const exit = 22;
  const edges = [];
  d1.forEach((x, i) => edges.push([[root, Y[0]], [x, Y[1]], 'r' + i]));
  d2.forEach((x, i) => edges.push([[d1[Math.floor(i / 3)], Y[1]], [x, Y[2]], 'a' + i]));
  leaves.forEach((x, i) => edges.push([[d2[Math.floor(i / 3)], Y[2]], [x, Y[3]], 'b' + i]));
  k.step = 0.012;
  edges.forEach(([[x1, y1], [x2, y2]]) => k.line(x1, y1, x2, y2, { c: C.faint, w: 1.3, dur: 350 }));
  k.at(0.5); k.step = 0.01;
  [[root, Y[0]], ...d1.map(x => [x, Y[1]]), ...d2.map(x => [x, Y[2]])].forEach(([x, y]) => k.circle(x, y, 6, { fill: C.paper, w: 1.4 }));
  leaves.forEach((x, i) => k.rect(x - 5, Y[3] - 5, 10, 10, { r: 1.5, fill: i === exit ? C.lilac : C.paper, c: i === exit ? C.lilac : C.ink, w: 1.4 }));
  k.at(0.9);
  k.circle(leaves[exit], Y[3], 15, { c: C.lilac, w: 2 });
  k.text(leaves[exit], Y[3] + 42, 'exit', { a: 'middle', size: 16, c: C.lilac, wt: 600 });
  // four agents claim different branches
  const routes = [[0, 1, 4], [1, 4, 13], [2, 7, 22], [2, 8, 25]];
  k.at(1.1);
  [-60, -20, 20, 60].forEach(dx => k.agent(root + dx, Y[0] - 30, 0.75, { step: 0 }));
  k.text(root, Y[0] - 82, 'four agents start at the root', { a: 'middle', size: 15, c: C.muted });
  k.at(1.4); k.step = 0.25;
  routes.forEach(([a, b, c], i) => {
    const pts = [[root, Y[0]], [d1[a], Y[1]], [d2[b], Y[2]], [leaves[c], Y[3]]];
    k.poly(pts, { c: i === 2 ? C.lilac : C.rust, w: 3.2, op: 0.9, dur: 900 });
  });
  k.at(2.6);
  k.text(410, 535, 'claimed branches: each agent takes a different door', { a: 'middle', size: 16, c: C.rust, italic: true });
};

D.aggres = k => {
  // left: N=4 bars with SE
  const bars = [['s³', 93.2, 2.0, C.lilac], ['online SFT', 34.9, 3.2, C.slate], ['individual reward', 12.5, 1.8, C.grey]];
  const a = axes(k, { x: 110, y: 90, w: 470, h: 290, x0: 0, x1: 3, y0: 0, y1: 100, title: 'Held-out success, N = 4',
    yticks: [[0, '0%'], [25, '25%'], [50, '50%'], [75, '75%'], [100, '100%']], at: 0 });
  k.at(0.3); k.step = 0.25;
  bars.forEach(([n, v, se, c], i) => {
    const x = a.sx(i + 0.5), y = a.sy(v), bw = 90;
    k.rect(x - bw / 2, y, bw, a.sy(0) - y, { r: 3, c, w: 1.8, wash: c === C.lilac ? C.wash : '#eeede8', dur: 600 });
    k.line(x, a.sy(v + se), x, a.sy(v - se), { w: 1.4, step: 0 });
    k.text(x, y - 18, v.toFixed(1) + '%', { a: 'middle', size: 19, wt: 600, c: c === C.lilac ? C.lilac : C.ink, step: 0 });
    k.text(x, a.sy(0) + 30, n, { a: 'middle', size: 16, c: C.muted, step: 0 });
  });
  // right: lead over controls by N (paired differences)
  const b = axes(k, { x: 790, y: 90, w: 540, h: 290, x0: 2, x1: 17, y0: 0, y1: 100, title: 's³’s lead, percentage points',
    yticks: [[0, '0'], [25, '25'], [50, '50'], [75, '75'], [100, '100']], xticks: [[4, '4'], [6, '6'], [8, '8'], [12, '12'], [16, '16']],
    xlabel: 'agents at test time (trained at 4)', at: 1.0 });
  const vsSFT = [[4, 58.33], [6, 79.69], [8, 52.6], [12, 17.71]], vsInd = [[4, 80.73], [6, 84.9], [8, 54.69], [12, 17.71]];
  k.at(1.3);
  k.line(b.sx(4), 90, b.sx(4), 380, { c: C.lilac, w: 1.2, dash: '3 6' });
  k.text(b.sx(4) + 6, 108, 'trained', { size: 14, c: C.lilac });
  [[vsInd, C.ink, 'vs individual reward'], [vsSFT, C.rust, 'vs online SFT']].forEach(([d, c, lab], j) => {
    k.poly(d.map(([n, v]) => [b.sx(n), b.sy(v)]), { c, w: 2.2, dur: 900, step: 0.1 });
    d.forEach(([n, v]) => k.dot(b.sx(n), b.sy(v), 5.5, { c, step: 0.04 }));
    k.text(b.sx(12) + 14, b.sy(d[3][1]) + (j ? 22 : -10), lab, { size: 15, c });
  });
  k.text(b.sx(16), b.sy(42), 'all methods', { a: 'middle', size: 15, c: C.muted, italic: true });
  k.text(b.sx(16), b.sy(42) + 20, 'struggle at 16', { a: 'middle', size: 15, c: C.muted, italic: true });
  k.line(b.sx(16), b.sy(30), b.sx(16), b.sy(4), { c: C.faint, w: 1.2, dash: '3 5' });
};

D.expres = k => {
  const bars = [['no communication', 70.3, 2.4, C.grey], ['solo best-of-4', 80.2, 2.1, C.slate], ['s³', 89.6, 1.5, C.lilac], ['individual reward', 90.6, 1.4, C.slate]];
  const a = axes(k, { x: 100, y: 80, w: 560, h: 260, x0: 0, x1: 4, y0: 50, y1: 100, title: 'Exploration success, N = 4',
    yticks: [[50, '50%'], [60, '60%'], [70, '70%'], [80, '80%'], [90, '90%'], [100, '100%']], at: 0 });
  k.at(0.3); k.step = 0.2;
  bars.forEach(([n, v, se, c], i) => {
    const x = a.sx(i + 0.5), y = a.sy(v), bw = 80;
    k.rect(x - bw / 2, y, bw, a.sy(50) - y, { r: 3, c, w: 1.8, wash: c === C.lilac ? C.wash : '#eeede8', dur: 600 });
    k.line(x, a.sy(v + se), x, a.sy(v - se), { w: 1.4, step: 0 });
    k.text(x, y - 16, v.toFixed(1), { a: 'middle', size: 18, wt: 600, c: c === C.lilac ? C.lilac : C.ink, step: 0 });
    k.text(x, a.sy(50) + 28, n, { a: 'middle', size: 15, c: C.muted, step: 0 });
  });
  const g = [[1, -8.3], [2, 4.7], [4, 9.4], [6, 7.3], [8, 0.5], [12, -1.6], [16, 0]];
  const b = axes(k, { x: 800, y: 80, w: 530, h: 260, x0: 0, x1: 17, y0: -12, y1: 14, title: 'Gain over solo best-of-N (pts)',
    yticks: [[-10, '−10'], [-5, '−5'], [0, '0'], [5, '+5'], [10, '+10']], xticks: g.map(([n]) => [n, String(n)]),
    xlabel: 'agents N (matched rollouts and tokens)', at: 1.0 });
  k.at(1.3);
  k.line(800, b.sy(0), 1330, b.sy(0), { w: 1.4 });
  k.poly(g.map(([n, v]) => [b.sx(n), b.sy(v)]), { c: C.lilac, w: 2.4, dur: 1000 });
  g.forEach(([n, v]) => k.dot(b.sx(n), b.sy(v), 5.5, { c: C.lilac, step: 0.05 }));
  k.text(b.sx(4) + 14, b.sy(9.4) - 10, '+9.4 at N = 4', { size: 16, wt: 600, c: C.lilac });
  k.text(b.sx(12), b.sy(-8.5), 'independent search saturates', { a: 'middle', size: 14, c: C.muted, italic: true });
};

/* ---------- deck engine ---------- */
const slides = [...document.querySelectorAll('.slide')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const bar = document.getElementById('bar'), notes = document.getElementById('notes');
let cur = 0;

slides.forEach((s, i) => {
  if (i > 0) { const n = document.createElement('div'); n.className = 'num'; n.textContent = i + 1; s.appendChild(n); }
  s.querySelectorAll('svg[data-diagram]').forEach(svg => {
    const fn = D[svg.dataset.diagram];
    if (!fn) { console.warn('missing diagram', svg.dataset.diagram); return; }
    try { fn(new Ink(svg)); } catch (e) { console.error('diagram', svg.dataset.diagram, e); }
  });
});

function fit() {
  const s = Math.min(innerWidth / 1640, innerHeight / 940);
  document.documentElement.style.setProperty('--s', s.toFixed(4));
}

function play(slide) {
  slide.querySelectorAll('[data-at]').forEach(e => e.getAnimations().forEach(a => a.cancel()));
  slide.querySelectorAll('.lede, h2, .kicker, p.body, ul.clean li, .stat, .card, .cap3 > *, pre.json, table.mini, .formula, .big-quote, .quote-sub, h3, .title-slide h1, .title-slide .sub')
    .forEach(e => e.getAnimations().forEach(a => a.cancel()));
  if (reduced) return;
  let i = 0;
  slide.querySelectorAll('.kicker, h2, .title-slide h1, .title-slide .sub, .lede, .big-quote, .quote-sub, .formula, p.body, ul.clean li, .stat, .card, .cap3 > *, pre.json, table.mini')
    .forEach(e => {
      if (e.closest('.cap3') && !e.parentElement.classList.contains('cap3')) return;
      e.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
        { duration: 520, delay: 60 * i++, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
    });
  slide.querySelectorAll('[data-at]').forEach(e => {
    const at = +e.dataset.at * 1000 + 200, k = e.dataset.k;
    if (k === 'draw') {
      let L = 0; try { L = e.getTotalLength(); } catch (_) { }
      if (!L) return;
      e.style.strokeDasharray = `${L} ${L}`;
      const dur = +e.dataset.dur || Math.min(900, 250 + L * 1.1);
      e.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: dur, delay: at, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'backwards' });
    } else if (k === 'pop') {
      e.animate([{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: at, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'backwards' });
      e.style.transformBox = 'fill-box'; e.style.transformOrigin = 'center';
    } else {
      e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, delay: at, fill: 'backwards' });
    }
  });
}

function show(i, anim = true) {
  i = Math.max(0, Math.min(slides.length - 1, i));
  slides[cur].classList.remove('active');
  cur = i;
  const s = slides[cur];
  s.classList.add('active');
  bar.style.width = ((cur + 1) / slides.length * 100) + '%';
  history.replaceState(null, '', '#' + (cur + 1));
  const n = s.querySelector('aside.notes');
  notes.innerHTML = `<h4>${cur + 1} / ${slides.length} · ${s.dataset.title || ''}</h4>` + (n ? n.innerHTML : '');
  document.title = `${cur + 1}. ${s.dataset.title || ''} · s³`;
  if (anim) play(s);
}

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); show(cur + 1); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); show(cur - 1); }
  else if (k === 'Home') show(0);
  else if (k === 'End') show(slides.length - 1);
  else if (k === 'n' || k === 'N') notes.classList.toggle('on');
  else if (k === 'r' || k === 'R') play(slides[cur]);
  else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); }
});
document.getElementById('deck').addEventListener('click', e => {
  if (getSelection().toString() || e.target.closest('a')) return;
  show(e.clientX > innerWidth / 3 ? cur + 1 : cur - 1);
});
let tx = null;
addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
addEventListener('touchend', e => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1)); tx = null; });
addEventListener('resize', fit);
addEventListener('hashchange', () => { const n = parseInt(location.hash.slice(1), 10); if (n && n - 1 !== cur) show(n - 1); });

fit();
document.body.classList.add('boot');
const start = parseInt(location.hash.slice(1), 10);
show(start ? start - 1 : 0);
requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('boot')));
window.__deck = { show, slides, count: slides.length };
})();
