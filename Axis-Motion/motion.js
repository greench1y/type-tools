/* Axis Motion — how a variable font changes. Three modes on one shell:
   Word: one text, every axis runs From → To at its own speed (letters can follow each other), sliders drawn in the post;
   Styles: the named instances one after another, stepping or morphing between them;
   Matrix: two axes as a grid of cells, a cursor scanning through it. PNG or MP4 loop. */
import { $, esc, clamp, TAU, shell, panel, toast, download, canvasBlob, recordMP4, FORMATS, pick, zip } from '../shared/core.js';
const KEY = 'axismotion.v1';

const DEF = {
  mode: 'word', view: 'one', fmt: '4:5', pal: 0, bg: '#2433E8', ink: '#F1EFE8', text: '', caption: '', labels: 'neutral', frame: true,
  sliders: true, align: 'center', stagger: 0, motion: 'axes', loop: 4, istep: 1, mstep: .5,
  chars: '', pchar: '', trails: true, handles: true, steps: 7, mx: '', my: '', cols: 5, rows: 5, lines: true, lanes: {}, scale: 1, slides: null, alt: false, shut: ['Text', 'Color', 'Format & Export'],
};
let P = Object.assign(structuredClone(DEF), JSON.parse(localStorage.getItem(KEY) || '{}'));
if (!FORMATS[P.fmt]) P.fmt = '4:5';
const save = () => localStorage.setItem(KEY, JSON.stringify(P));

const cv = $('#cv'), ctx = cv.getContext('2d');
let F = null, W = 1080, H = 1350, t = 0, playing = true, still = false;

/* the same colour pairs as Specimen Posts: ground and ink, nothing else */
const PAIRS = [
  ['Cobalt', '#2433E8', '#F1EFE8'], ['Paper', '#F1EFE8', '#2433E8'], ['Signal', '#E8392C', '#F7CDD2'], ['Blush', '#F7CDD2', '#E8392C'],
  ['Black', '#000000', '#E9E7DD'], ['Bone', '#E9E7DD', '#000000'], ['Forest', '#0E5E3A', '#E7EAD2'], ['Sage', '#E7EAD2', '#0E5E3A'],
  ['Yolk', '#F4C430', '#1A1A1A'], ['Plum', '#3B1F4A', '#F2B8A2'], ['Orange', '#FF6A1F', '#10204A'], ['Ice', '#DCE6EE', '#10204A'],
  ['Navy', '#10204A', '#F1EFE8'], ['Lilac', '#C9B8F2', '#2A1660'], ['Mint', '#BDEBD2', '#0B3D2A'], ['Rust', '#9C3D1C', '#F4DCC4'],
  ['Lemon', '#FFF27A', '#2433E8'], ['Teal', '#0F6E70', '#F6E7C8'], ['Brick', '#F1EFE8', '#B3261E'], ['Night', '#141B2E', '#9FB4FF'],
  ['Coral', '#FF7A66', '#1A1A1A'], ['Olive', '#5B6122', '#EDE6B5'], ['Concrete', '#BFC0BA', '#000000'], ['Magenta', '#D6246E', '#FFE3EC'],
];
const setPal = i => { const p = PAIRS[i]; P.pal = i; P.bg = p[1]; P.ink = p[2]; };

/* ---------- axes ---------- */
const isVar = () => !!(F && F.meta.axes.length);
const visAxes = () => { const v = F.meta.axes.filter(a => !a.hidden); return v.length ? v : F.meta.axes; };
const axis = tag => F.meta.axes.find(a => a.tag === tag);
const fmtV = (v, a) => { const r = a ? a.max - a.min : 100; return r <= 2 ? v.toFixed(2) : r <= 30 ? (Math.round(v * 10) / 10).toString() : String(Math.round(v)); };
const ease = u => (1 - Math.cos(u * Math.PI * 2)) / 2;
const smooth = u => u * u * (3 - 2 * u);

/* lanes: every axis runs From → To and back at 1×, 2× or 3× the loop (0 = held at From); stored per font */
function lanes() {
  const saved = (P.lanes || {})[F.id], out = {};
  const first = (visAxes().find(a => a.tag === 'wght') || visAxes()[0] || {}).tag;
  for (const a of F.meta.axes) {
    const l = saved && saved[a.tag];
    out[a.tag] = l ? { from: clamp(l.from, a.min, a.max), to: clamp(l.to, a.min, a.max), speed: l.speed | 0 }
      : saved ? { from: a.def, to: a.def, speed: 0 } : { from: a.tag === first ? a.min : a.def, to: a.tag === first ? a.max : a.def, speed: a.tag === first ? 1 : 0 };
  }
  return out;
}
const setLane = (tag, o) => { const L = lanes(); L[tag] = { ...L[tag], ...o }; P.lanes = P.lanes || {}; P.lanes[F.id] = L; };
function axesAt(tt) {
  const L = lanes(), out = {}, u = ((tt % 1) + 1) % 1;
  for (const a of F.meta.axes) { const l = L[a.tag]; out[a.tag] = l.speed ? l.from + (l.to - l.from) * ease(u * l.speed) : l.from; }
  return out;
}
const fromAxes = () => Object.fromEntries(Object.entries(lanes()).map(([k, l]) => [k, l.from]));
const movingLanes = () => { const L = lanes(); return visAxes().filter(a => L[a.tag].speed && Math.abs(L[a.tag].to - L[a.tag].from) > 1e-6); };
const defAxes = () => Object.fromEntries(F.meta.axes.map(a => [a.tag, a.def]));

/* every named instance, grouped by the other axes (width, slant…) with weight rising inside each group */
let slCache = null;
function styleList() {
  if (slCache && slCache.id === F.id) return slCache.list;
  const axes = F.meta.axes, seen = new Set();
  const all = F.meta.instances.filter(it => !seen.has(it.name) && seen.add(it.name));
  const order = [...axes.map(a => a.tag).filter(t => t !== 'wght'), 'wght'];
  const def = defAxes();
  const v = (it, t) => it.coords[t] != null ? it.coords[t] : def[t];
  const out = all.map(it => ({ name: it.name, coords: Object.fromEntries(axes.map(a => [a.tag, v(it, a.tag)])) }))
    .sort((a, b) => { for (const t of order) { const d = a.coords[t] - b.coords[t]; if (Math.abs(d) > 1e-3) return d; } return 0; });
  slCache = { id: F.id, list: out }; return out;
}

/* ---------- drawing helpers ---------- */
const rgba = (hex, a) => { let h = hex.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
let LS = 24;
function label(s, x, y, align = 'left', col = P.ink, size = LS, weight = 500) {
  if (!s) return 0;
  if (P.labels === 'font' && F.has(String(s).replace(/\s/g, ''))) { /* a label with a character the font lacks is set in Inter instead */ const keep = F.cur; F.setAxes(defAxes()); ctx.fillStyle = col; const w = F.draw(ctx, s, x, y, size * 1.05, { align }); F.setAxes(keep); return w; }
  ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`; ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y); return ctx.measureText(s).width;
}
/* an axis as a slider: the track is the whole range; o.marks shows the lane's From → To, o.ticks the named styles,
   o.dots one dot per letter (staggered), otherwise one knob at the value now */
function slider(a, v, x, y, w, th, o = {}) {
  const X = u => x + clamp((u - a.min) / (a.max - a.min || 1), 0, 1) * w, r = Math.max(th * 2.6, 4);
  ctx.fillStyle = rgba(P.ink, .3); ctx.fillRect(x, y - th / 2, w, th);
  if (o.marks) {
    const l = lanes()[a.tag], x0 = X(Math.min(l.from, l.to)), x1 = X(Math.max(l.from, l.to));
    ctx.fillStyle = P.ink; ctx.fillRect(x0, y - th / 2, x1 - x0, th);
    for (const u of [l.from, l.to]) ctx.fillRect(X(u) - th / 2, y - th * 2.2, th, th * 4.4);
  }
  if (o.ticks) { ctx.fillStyle = rgba(P.ink, .55); for (const u of o.ticks) ctx.fillRect(X(u) - th / 2, y - th * 2, th, th * 4); }
  ctx.fillStyle = P.ink;
  if (o.dots) for (const u of o.dots) { ctx.beginPath(); ctx.arc(X(u), y, r * .55, 0, Math.PI * 2); ctx.fill(); }
  else { ctx.beginPath(); ctx.arc(X(v), y, r, 0, Math.PI * 2); ctx.fill(); }
}
/* a block of sliders at the bottom of A; returns its height */
function sliderBlock(A, list, valueOf, o = {}) {
  if (!list.length) return 0;
  const n = list.length, nh = Math.min(A.h * .1, A.h * .34 / n, LS * 4.2), th = Math.max(2, LS * .2);
  list.forEach((a, i) => {
    const yy = A.y + A.h - (n - i) * nh + LS * .9;
    label(a.name || a.tag, A.x, yy, 'left', P.ink, LS * .95);
    /* the range on the right of the name line, so the rows never crowd each other */
    label(`${fmtV(a.min, a)} – ${fmtV(a.max, a)}`, A.x + A.w, yy, 'right', rgba(P.ink, .6), LS * .8, 400);
    slider(a, valueOf(a), A.x + LS * .5, yy + nh * .45, A.w - LS, th, typeof o === 'function' ? o(a) : o);
  });
  return n * nh + LS;
}

/* largest size at which every glyph of every state fits: widths are taken at each given state */
const fitCache = new Map();
function fitStates(lines, states, w, h, lead) {
  const key = F.id + '|' + lines.join('\n') + '|' + JSON.stringify(states) + '|' + w.toFixed(1) + '|' + h.toFixed(1);
  if (fitCache.has(key)) return fitCache.get(key);
  let wid = 1e-6;
  for (const s of states) for (const l of lines) wid = Math.max(wid, F.width(l, 100, { axes: s }) / 100);
  F.setAxes(null);
  const v = Math.min(w / wid, h / (lines.length * lead));
  if (fitCache.size > 200) fitCache.clear();
  fitCache.set(key, v); return v;
}
const loopStates = () => Array.from({ length: 24 }, (_, i) => axesAt(i / 24));

/* ---------- modes ---------- */
const MN = { axes: 'Axes', morph: 'Morph', step: 'Step', scan: 'Scan', toggle: 'Off / on', none: 'Static' };
const MODES = {
  word: { name: 'Word', lanes: true, motions: () => ['axes', 'none'] },
  styles: { name: 'Styles', ok: () => styleList().length > 1, motions: () => ['morph', 'step', 'none'] },
  matrix: { name: 'Matrix', motions: () => ['scan', 'axes', 'none'] },
  points: { name: 'Points', lanes: true, motions: () => ['axes', 'none'] },
  space: { name: 'Design space', lanes: true, ok: () => visAxes().length > 1 || styleList().length > 1, motions: () => ['axes', 'none'] },
  onion: { name: 'Onion', lanes: true, motions: () => ['axes', 'none'] },
  fit: { name: 'Fit', lanes: true, motions: () => ['axes', 'none'] },
  wipe: { name: 'Wipe', motions: () => ['axes', 'none'] },
  metrics: { name: 'Metrics', lanes: true, motions: () => ['axes', 'none'] },
  opsz: { name: 'Optical size', ok: () => !!axis('opsz'), motions: () => ['toggle', 'none'] },
};
const modesOk = () => Object.keys(MODES).filter(k => !MODES[k].ok || MODES[k].ok());
const mode = () => MODES[P.mode] && modesOk().includes(P.mode) ? P.mode : 'word';
const motionsFor = k => MODES[k].motions();
/* characters of the Text the font does not have; with any of them the posts fall back to the family name, never to empty boxes */
const missing = () => [...new Set([...P.text.replace(/\s/g, '')].filter(c => !F.has(c)))];
const textLines = () => (P.text.trim() && !missing().length ? P.text.trim() : F.family).split('\n').map(s => s.trim()).filter(Boolean).slice(0, 5);

/* Word: the text set big; with Letter delay each glyph runs the lanes a little later than the one before it */
function drawWord(A, tt) {
  const lines = textLines(), mv = movingLanes(), moving = P.motion === 'axes' && !still;
  const N = lines.reduce((s, l) => s + F.shape(l).glyphs.length, 0) || 1, spread = moving ? P.stagger : 0;
  const glyphAxes = k => axesAt(tt - (N > 1 ? k / (N - 1) : 0) * spread * .5);
  const used = P.sliders && mv.length ? Math.min(A.h * .34, mv.length * Math.min(A.h * .1, A.h * .34 / mv.length, LS * 4.2) + LS) : 0;
  const top = { x: A.x, y: A.y, w: A.w, h: A.h - used - (used ? LS * 1.5 : 0) };
  const lead = 1.04, s = fitStates(lines, mv.length ? loopStates() : [fromAxes()], top.w, top.h, lead) * (spread ? .97 : 1);
  const m = F.m, bh = lines.length * s * lead;
  let k = 0;
  const dots = {};
  lines.forEach((line, li) => {
    const by = top.y + (top.h - bh) / 2 + (li + .5) * s * lead + m.cap * s / 2;
    const n = F.shape(line).glyphs.length, items = [];
    let x = 0;
    for (let j = 0; j < n; j++) {
      const ax = moving ? glyphAxes(k + j) : fromAxes(); F.setAxes(ax);
      const r = F.shape(line), gl = r.glyphs[Math.min(j, r.glyphs.length - 1)], kk = s / F.upm;
      let pre = 0; for (let i = 0; i < Math.min(j, r.glyphs.length - 1); i++) pre += r.glyphs[i].w;
      items.push({ g: gl.g, x: x + (gl.x - pre) * kk, y: gl.y * kk, ax });
      x += gl.w * kk;
      for (const a of mv) (dots[a.tag] = dots[a.tag] || []).push(ax[a.tag]);
    }
    const x0 = P.align === 'left' ? top.x : top.x + (top.w - x) / 2;
    ctx.fillStyle = P.ink;
    for (const it of items) { F.setAxes(it.ax); F.glyph(ctx, it.g, x0 + it.x, by - it.y, s); }
    k += n;
  });
  if (used) {
    const now = moving ? axesAt(tt) : fromAxes();
    sliderBlock(A, mv, a => now[a.tag], a => ({ marks: true, dots: spread ? dots[a.tag] : null }));
  }
}

/* a font with hundreds of named styles shows 24 of them, evenly picked, so a loop stays a post and not a film */
const MAXS = 24;
function showStyles() { const L = styleList(); if (L.length <= MAXS) return L; const st = (L.length - 1) / (MAXS - 1); return Array.from({ length: MAXS }, (_, i) => L[Math.round(i * st)]); }
/* Styles: the named instances in turn; Morph holds each and slides to the next, Step jumps */
function stylesAt(tt) {
  const L = showStyles(), n = L.length, u = (((tt % 1) + 1) % 1) * n, i = Math.floor(u) % n, f = u - Math.floor(u);
  if (P.motion === 'step' || still || P.motion === 'none') return { ax: L[i].coords, i, next: i, mix: 0, L };
  const hold = .45, mix = f < hold ? 0 : smooth((f - hold) / (1 - hold)), j = (i + 1) % n, ax = {};
  for (const a of F.meta.axes) ax[a.tag] = L[i].coords[a.tag] + (L[j].coords[a.tag] - L[i].coords[a.tag]) * mix;
  return { ax, i, next: j, mix, L };
}
function drawStyles(A, tt) {
  const S = stylesAt(tt), lines = textLines(), shown = visAxes().filter(a => new Set(S.L.map(it => it.coords[a.tag])).size > 1);
  const used = P.sliders ? Math.min(A.h * .34, shown.length * Math.min(A.h * .1, A.h * .34 / Math.max(1, shown.length), LS * 4.2) + LS) : 0;
  const nameH = LS * 3.4;
  const top = { x: A.x, y: A.y, w: A.w, h: A.h - used - nameH - LS };
  const lead = 1.04, s = fitStates(lines, S.L.map(it => it.coords), top.w, top.h, lead), m = F.m, bh = lines.length * s * lead;
  F.setAxes(S.ax); ctx.fillStyle = P.ink;
  lines.forEach((l, li) => F.draw(ctx, l, P.align === 'left' ? top.x : top.x + top.w / 2, top.y + (top.h - bh) / 2 + (li + .5) * s * lead + m.cap * s / 2, s, { align: P.align === 'left' ? 'left' : 'center' }));
  /* the name of the style on screen; while morphing the next one fades in beside it */
  const ny = top.y + top.h + nameH - LS * .6, cur = S.mix > .5 ? S.next : S.i;
  label(S.L[cur].name, A.x, ny, 'left', P.ink, LS * 2);
  label(`${String(cur + 1).padStart(2, '0')} / ${String(S.L.length).padStart(2, '0')}`, A.x + A.w, ny, 'right', rgba(P.ink, .6), LS * 1.1, 400);
  if (used) sliderBlock(A, shown, a => S.ax[a.tag], a => ({ ticks: [...new Set(S.L.map(it => it.coords[a.tag]))] }));
}

/* Matrix: X across, Y down (or the X axis in reading order when there is no Y); the cursor walks the cells */
function matrixAxes() {
  const v = visAxes(), x = axis(P.mx) && !axis(P.mx).hidden ? P.mx : (v.find(a => a.tag === 'wght') || v[0]).tag;
  let y = P.my === 'none' ? '' : axis(P.my) && P.my !== x ? P.my : (v.find(a => a.tag !== x) || {}).tag || '';
  return { X: axis(x), Y: y ? axis(y) : null };
}
const cellChars = () => { const c = P.chars.trim(); if (c && F.has(c.replace(/\s/g, ''))) return c; return F.has('a') ? 'a' : F.has('A') ? 'A' : [...F.meta.cmap.keys()].map(c => String.fromCodePoint(c)).find(c => /\p{L}/u.test(c)) || 'A'; };
function matrixCells() {
  const { X, Y } = matrixAxes(), cols = clamp(P.cols | 0, 2, 12), rows = clamp(P.rows | 0, 1, 12), out = [];
  const lerp = (a, u) => a.min + (a.max - a.min) * u;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const u = Y ? c / (cols - 1) : (r * cols + c) / (cols * rows - 1), v = Y && rows > 1 ? r / (rows - 1) : 0;
    out.push({ c, r, x: lerp(X, u), y: Y ? lerp(Y, v) : null });
  }
  return { X, Y, cols, rows, cells: out };
}
/* serpentine order, so the cursor never jumps across the grid */
const scanOrder = (cols, rows) => { const o = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) o.push(r * cols + (r % 2 ? cols - 1 - c : c)); return o; };
function drawMatrix(A, tt) {
  const M = matrixCells(), { X, Y, cols, rows, cells } = M, txt = cellChars();
  const base = P.motion === 'axes' && !still ? axesAt(tt) : fromAxes();
  const stateOf = c => ({ ...base, [X.tag]: c.x, ...(Y ? { [Y.tag]: c.y } : {}) });
  const legend = LS * 3, side = Y ? LS * 2.2 : 0;
  const G = { x: A.x + side, y: A.y, w: A.w - side, h: A.h - legend };
  const cw = G.w / cols, ch = Math.min(G.h / rows, cw * 1.6), gy = G.y + (G.h - ch * rows) / 2;
  const others = movingLanes().filter(a => a !== X && a !== Y);
  const states = cells.map(stateOf), m = F.m;
  /* measured at every cell, and with other axes moving at six moments of the loop too */
  const probe = P.motion === 'axes' && others.length ? [0, 1, 2, 3, 4, 5].flatMap(i => { const b = axesAt(i / 6); return cells.map(c => ({ ...b, [X.tag]: c.x, ...(Y ? { [Y.tag]: c.y } : {}) })); }) : states;
  const s = Math.min(fitStates([txt], probe, cw * .84, ch * .8, 1), ch * .78 / Math.max(.5, m.asc - m.desc));
  const ord = scanOrder(cols, rows), hot = P.motion === 'scan' && !still ? ord[Math.floor((((tt % 1) + 1) % 1) * cells.length) % cells.length] : -1;
  cells.forEach((c, i) => {
    const x = G.x + c.c * cw, y = gy + c.r * ch;
    if (i === hot) { ctx.fillStyle = P.ink; ctx.fillRect(x, y, cw, ch); }
    F.setAxes(states[i]); ctx.fillStyle = i === hot ? P.bg : P.ink;
    F.draw(ctx, txt, x + cw / 2, y + ch / 2 + m.cap * s / 2, s, { align: 'center' });
  });
  if (P.lines) {
    ctx.strokeStyle = rgba(P.ink, .22); ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i <= cols; i++) { const x = Math.round(G.x + i * cw) + .5; ctx.moveTo(x, gy); ctx.lineTo(x, gy + rows * ch); }
    for (let j = 0; j <= rows; j++) { const y = Math.round(gy + j * ch) + .5; ctx.moveTo(G.x, y); ctx.lineTo(G.x + cols * cw, y); }
    ctx.stroke();
  }
  /* legends: the X axis under the grid, the Y axis up the left side, min at the start and max at the end */
  const ly = gy + rows * ch + LS * 1.6, ls = LS * .85;
  label(fmtV(X.min, X), G.x, ly, 'left', rgba(P.ink, .6), ls, 400);
  label((X.name || X.tag) + '  →', G.x + G.w / 2, ly, 'center', P.ink, ls);
  label(fmtV(X.max, X), G.x + G.w, ly, 'right', rgba(P.ink, .6), ls, 400);
  if (Y) {
    ctx.save(); ctx.translate(A.x + ls, gy + rows * ch); ctx.rotate(-Math.PI / 2);
    /* rows run from min at the top to max at the bottom */
    label(fmtV(Y.min, Y), rows * ch, 0, 'right', rgba(P.ink, .6), ls, 400);
    label('←  ' + (Y.name || Y.tag), rows * ch / 2, 0, 'center', P.ink, ls);
    label(fmtV(Y.max, Y), 0, 0, 'left', rgba(P.ink, .6), ls, 400);
    ctx.restore();
  }
  if (hot >= 0) { const c = cells[hot]; label(`${X.tag} ${fmtV(c.x, X)}` + (Y ? `   ${Y.tag} ${fmtV(c.y, Y)}` : ''), A.x + A.w, A.y + A.h, 'right', P.ink, LS * .9); }
}

/* ---------- shared bits of the modes below ---------- */
const nowAx = tt => P.motion === 'axes' && !still ? axesAt(tt) : fromAxes();
const firstChar = () => [...(P.pchar.trim() || [...'gaSeR&'].find(c => F.has(c)) || cellChars())].find(c => c.trim() && F.has(c)) || [...cellChars()][0];
const shortText = () => { const c = P.chars.trim(); return c && F.has(c.replace(/\s/g, '')) ? c : F.has('Ag') ? 'Ag' : cellChars(); };
/* lanes are the subject of most modes: one that would stand still gets its first axis swept */
function ensureLane() {
  if (movingLanes().length) return;
  const a = visAxes().find(x => x.tag === 'wght') || visAxes()[0];
  setLane(a.tag, { from: a.min, to: a.max, speed: 1 });
}
/* From and To of the moving lanes; with nothing moving, the first axis from end to end */
function ends() {
  if (movingLanes().length) return [fromAxes(), Object.fromEntries(Object.entries(lanes()).map(([k, l]) => [k, l.speed ? l.to : l.from]))];
  const a = visAxes().find(x => x.tag === 'wght') || visAxes()[0];
  return [{ ...fromAxes(), [a.tag]: a.min }, { ...fromAxes(), [a.tag]: a.max }];
}
const desc = ax => { const mv = movingLanes().length ? movingLanes() : [visAxes().find(x => x.tag === 'wght') || visAxes()[0]]; return mv.map(a => a.tag + ' ' + fmtV(ax[a.tag], a)).join('  '); };
const sliderH = n => n ? Math.min(A0h() * .34, n * Math.min(A0h() * .1, A0h() * .34 / n, LS * 4.2) + LS) : 0;
let AH = 1000; const A0h = () => AH;

/* the outline of a glyph as on-curve points, off-curve points and handle lines, in font units */
function outline(gid, ax) {
  F.setAxes(ax);
  const on = [], off = [], hd = [];
  let px = 0, py = 0;
  for (const c of F.hb.glyphToJson(gid)) {
    const v = c.values;
    if (c.type === 'M' || c.type === 'L') { on.push([v[0], v[1]]); px = v[0]; py = v[1]; }
    else if (c.type === 'Q') { off.push([v[0], v[1]]); hd.push([px, py, v[0], v[1]], [v[0], v[1], v[2], v[3]]); on.push([v[2], v[3]]); px = v[2]; py = v[3]; }
    else if (c.type === 'C') { off.push([v[0], v[1]], [v[2], v[3]]); hd.push([px, py, v[0], v[1]], [v[2], v[3], v[4], v[5]]); on.push([v[4], v[5]]); px = v[4]; py = v[5]; }
  }
  return { on, off, hd };
}
/* every point's path through one loop, and the box all of them stay in */
const trailCache = new Map();
function trails(gid) {
  const key = F.id + '|' + gid + '|' + JSON.stringify(lanes());
  if (trailCache.has(key)) return trailCache.get(key);
  const N = 72, frames = Array.from({ length: N }, (_, i) => outline(gid, axesAt(i / N)));
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const f of frames) for (const [x, y] of [...f.on, ...f.off]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const n = frames[0].on.length, paths = frames.every(f => f.on.length === n) ? Array.from({ length: n }, (_, i) => frames.map(f => f.on[i])) : [];
  const r = { paths, box: { x0, y0, x1, y1 } };
  F.setAxes(null);
  if (trailCache.size > 30) trailCache.clear();
  trailCache.set(key, r); return r;
}

/* Points: one glyph big, its nodes and handles moving, each node leaving the path it travels in a loop */
function drawPoints(A, tt) {
  const c = firstChar(), gid = F.meta.gidOf(c), mv = movingLanes();
  const used = P.sliders ? sliderH(mv.length) : 0, info = LS * 2.2;
  const B = { x: A.x, y: A.y, w: A.w, h: A.h - used - info - (used ? LS : 0) };
  const T = trails(gid), bx = T.box, bw = Math.max(1, bx.x1 - bx.x0), bh = Math.max(1, bx.y1 - bx.y0);
  const k = Math.min(B.w * .94 / bw, B.h * .94 / bh), ox = B.x + (B.w - bw * k) / 2 - bx.x0 * k, oy = B.y + (B.h - bh * k) / 2 + bx.y1 * k;
  const X = x => ox + x * k, Y = y => oy - y * k, lw = Math.max(1, W / 900);
  const ax = nowAx(tt), O = outline(gid, ax);
  /* the glyph itself, faint, so the points read on top of it */
  F.setAxes(ax); ctx.save(); ctx.translate(ox, oy); ctx.scale(k, -k); ctx.fillStyle = rgba(P.ink, .13); ctx.fill(F.path(gid)); ctx.lineWidth = lw * 1.4 / k; ctx.strokeStyle = P.ink; ctx.stroke(F.path(gid)); ctx.restore();
  if (P.trails && mv.length) {
    ctx.strokeStyle = rgba(P.ink, .38); ctx.lineWidth = lw;
    for (const p of T.paths) { ctx.beginPath(); p.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))); ctx.closePath(); ctx.stroke(); }
  }
  const r = Math.max(3, LS * .2);
  if (P.handles) {
    ctx.strokeStyle = rgba(P.ink, .7); ctx.lineWidth = lw; ctx.beginPath();
    for (const [a, b, c2, d] of O.hd) { ctx.moveTo(X(a), Y(b)); ctx.lineTo(X(c2), Y(d)); }
    ctx.stroke();
    ctx.fillStyle = P.bg; ctx.strokeStyle = P.ink;
    for (const [x, y] of O.off) { ctx.beginPath(); ctx.arc(X(x), Y(y), r * .8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }
  ctx.fillStyle = P.ink;
  for (const [x, y] of O.on) ctx.fillRect(X(x) - r, Y(y) - r, r * 2, r * 2);
  const gname = F.meta.glyphName(gid) || c;
  label(gname, A.x, B.y + B.h + info * .8, 'left', P.ink, LS * 1.1);
  label(`${O.on.length} nodes · ${O.off.length} handles`, A.x + A.w, B.y + B.h + info * .8, 'right', rgba(P.ink, .6), LS * .85, 400);
  if (used) sliderBlock(A, mv, a => ax[a.tag], { marks: true });
}

/* Design space: two axes as a map, the named styles as dots, the loop's path through it and the text set where the cursor is */
/* the map needs both of its axes moving: an axis the lanes hold still gets its own sweep here (Across 1×, Down 2×), so the path is a figure */
function spaceAt(tt) {
  const { X, Y } = matrixAxes(), a = axesAt(tt), mv = movingLanes(), u = ((tt % 1) + 1) % 1;
  const L = lanes(), sy0 = Y && mv.includes(Y) ? L[Y.tag].speed : 0, sx = mv.includes(X) ? L[X.tag].speed : sy0 === 1 ? 2 : 1;
  if (!mv.includes(X)) a[X.tag] = X.min + (X.max - X.min) * ease(u * sx + (sy0 ? .125 : 0));
  /* a different speed and a phase shift, so Across and Down never trace the same line */
  if (Y && !mv.includes(Y)) a[Y.tag] = Y.min + (Y.max - Y.min) * ease(u * (sx === 2 ? 3 : 2) + .125);
  return a;
}
function drawSpace(A, tt) {
  const { X, Y } = matrixAxes(), ax = P.motion === 'axes' && !still ? spaceAt(tt) : spaceAt(.125), L = styleList(), land = W > H;
  const side = land ? Math.min(A.h, A.w * .5) : Math.min(A.w, A.h * .64);
  const M = land ? { x: A.x, y: A.y + (A.h - side) / 2, w: side, h: side } : { x: A.x + (A.w - side) / 2, y: A.y + A.h - side, w: side, h: side };
  const Wd = land ? { x: A.x + side + LS * 2, y: A.y, w: A.w - side - LS * 2, h: A.h } : { x: A.x, y: A.y, w: A.w, h: A.h - side - LS * 3 };
  const pad = LS * 2.2, G = { x: M.x + pad, y: M.y, w: M.w - pad, h: M.h - pad };
  const px = v => G.x + (v - X.min) / (X.max - X.min || 1) * G.w, py = v => Y ? G.y + (v - Y.min) / (Y.max - Y.min || 1) * G.h : G.y + G.h / 2;
  /* the field */
  ctx.strokeStyle = rgba(P.ink, .25); ctx.lineWidth = 1; ctx.strokeRect(G.x + .5, G.y + .5, G.w, G.h);
  ctx.beginPath(); for (let i = 1; i < 4; i++) { ctx.moveTo(G.x + G.w * i / 4, G.y); ctx.lineTo(G.x + G.w * i / 4, G.y + G.h); if (Y) { ctx.moveTo(G.x, G.y + G.h * i / 4); ctx.lineTo(G.x + G.w, G.y + G.h * i / 4); } } ctx.stroke();
  const ls = LS * .8;
  label(fmtV(X.min, X), G.x, G.y + G.h + ls * 1.5, 'left', rgba(P.ink, .6), ls, 400);
  label((X.name || X.tag) + '  →', G.x + G.w / 2, G.y + G.h + ls * 1.5, 'center', P.ink, ls);
  label(fmtV(X.max, X), G.x + G.w, G.y + G.h + ls * 1.5, 'right', rgba(P.ink, .6), ls, 400);
  if (Y) {
    ctx.save(); ctx.translate(M.x + ls, G.y + G.h); ctx.rotate(-Math.PI / 2);
    label(fmtV(Y.min, Y), G.h, 0, 'right', rgba(P.ink, .6), ls, 400); label('←  ' + (Y.name || Y.tag), G.h / 2, 0, 'center', P.ink, ls); label(fmtV(Y.max, Y), 0, 0, 'left', rgba(P.ink, .6), ls, 400);
    ctx.restore();
  }
  /* named styles */
  ctx.fillStyle = rgba(P.ink, .55);
  for (const it of L) { ctx.beginPath(); ctx.arc(px(it.coords[X.tag]), py(Y ? it.coords[Y.tag] : 0), LS * .22, 0, Math.PI * 2); ctx.fill(); }
  /* the loop's path: with mixed speeds it draws a figure, not a line */
  ctx.strokeStyle = P.ink; ctx.lineWidth = Math.max(1.5, W / 700); ctx.beginPath();
  for (let i = 0; i <= 120; i++) { const a = spaceAt(i / 120); const x = px(a[X.tag]), y = py(Y ? a[Y.tag] : 0); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.stroke();
  const cx = px(ax[X.tag]), cy = py(Y ? ax[Y.tag] : 0);
  ctx.strokeStyle = rgba(P.ink, .4); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, G.y); ctx.lineTo(cx, G.y + G.h); if (Y) { ctx.moveTo(G.x, cy); ctx.lineTo(G.x + G.w, cy); } ctx.stroke();
  ctx.fillStyle = P.ink; ctx.beginPath(); ctx.arc(cx, cy, LS * .55, 0, Math.PI * 2); ctx.fill();
  /* the nearest named style, said in words */
  let near = null, nd = 1e9;
  for (const it of L) { const d = Math.hypot(px(it.coords[X.tag]) - cx, py(Y ? it.coords[Y.tag] : 0) - cy); if (d < nd) { nd = d; near = it; } }
  /* the text where the cursor is */
  const lines = textLines(), s = fitStates(lines, Array.from({ length: 24 }, (_, i) => spaceAt(i / 24)), Wd.w, Wd.h - LS * 2.5, 1.04), m = F.m, bh = lines.length * s * 1.04;
  F.setAxes(ax); ctx.fillStyle = P.ink;
  lines.forEach((l, i) => F.draw(ctx, l, land ? Wd.x : Wd.x + Wd.w / 2, Wd.y + (Wd.h - LS * 2.5 - bh) / 2 + (i + .5) * s * 1.04 + m.cap * s / 2, s, { align: land ? 'left' : 'center' }));
  if (near) label('Near  ' + near.name, Wd.x, Wd.y + Wd.h - LS * .3, 'left', rgba(P.ink, .7), LS * .9, 400);
}

/* Onion: the steps from From to To as outlines on top of each other, the moment now filled */
function drawOnion(A, tt) {
  const txt = shortText(), [a0, a1] = ends(), n = clamp(P.steps | 0, 3, 12), mv = movingLanes();
  const steps = Array.from({ length: n }, (_, i) => Object.fromEntries(Object.keys(a0).map(k => [k, a0[k] + (a1[k] - a0[k]) * i / (n - 1)])));
  const label2 = LS * 3.2, B = { x: A.x, y: A.y, w: A.w, h: A.h - label2 };
  const s = Math.min(fitStates([txt], steps, B.w * .96, B.h * .9, 1), B.h * .9 / Math.max(.5, F.m.asc - F.m.desc)), by = B.y + B.h / 2 + F.m.cap * s / 2, k = s / F.upm;
  ctx.strokeStyle = P.ink; ctx.lineJoin = 'round';
  steps.forEach((st, i) => {
    F.setAxes(st); const L = F.layout(txt, s), x0 = W / 2 - L.width / 2;
    ctx.globalAlpha = .35 + .65 * (i === 0 || i === n - 1 ? 1 : .4);
    for (const g of L.glyphs) { ctx.save(); ctx.translate(x0 + g.x, by - g.y); ctx.scale(k, -k); ctx.lineWidth = Math.max(1, W / 800) / k; ctx.stroke(F.path(g.g)); ctx.restore(); }
  });
  ctx.globalAlpha = 1;
  /* along the From → To line, the moment now: lanes running at 1× sweep it once and back */
  const ax = P.motion === 'axes' && !still && mv.length ? axesAt(tt) : a0;
  F.setAxes(ax); ctx.fillStyle = P.ink; F.draw(ctx, txt, W / 2, by, s, { align: 'center' });
  label('From  ' + desc(a0), A.x, A.y + A.h - LS * 1.5, 'left', P.ink, LS * .85);
  label('To  ' + desc(a1), A.x, A.y + A.h, 'left', P.ink, LS * .85);
  label(`${n} steps`, A.x + A.w, A.y + A.h, 'right', rgba(P.ink, .6), LS * .85, 400);
}

/* Fit: the text always spans the post's width; the size grows and shrinks and the width axis keeps every line edge to edge */
/* Fit: the axes move exactly as the lanes say (From, To, speed); the size follows so every line spans the post's width.
   Only when the lines would be too tall for the post do they all shrink together, and for that moment fall short of the edges */
function drawFit(A, tt) {
  const lines = textLines(), mv = movingLanes(), ax = nowAx(tt);
  const used = P.sliders ? sliderH(mv.length) : 0, lead = 1.08;
  const B = { x: A.x, y: A.y, w: A.w, h: A.h - used - (used ? LS * 1.5 : 0) };
  let sz = lines.map(l => B.w / Math.max(1e-6, F.width(l, 100, { axes: ax }) / 100));
  const T = B.h * .96 / lead, sum = sz.reduce((a, b) => a + b, 0);
  if (sum > T) sz = sz.map(v => v * T / sum);
  const m = F.m, bh = sz.reduce((a, s) => a + s * lead, 0);
  let y = B.y + (B.h - bh) / 2;
  F.setAxes(ax); ctx.fillStyle = P.ink;
  lines.forEach((l, i) => { const s = sz[i]; F.draw(ctx, l, B.x + B.w / 2, y + s * lead / 2 + m.cap * s / 2, s, { align: 'center' }); y += s * lead; });
  if (used) sliderBlock(A, mv, a => ax[a.tag], { marks: true });
}

/* Wipe: a seam sweeps across the text; each glyph turns from From to To as the seam passes it, the line stays anchored on the left */
function drawWipe(A, tt) {
  const lines = textLines(), [a0, a1] = ends(), lead = 1.04, info = LS * 3.4;
  const B = { x: A.x, y: A.y, w: A.w, h: A.h - info };
  const s = fitStates(lines, [a0, a1], B.w, B.h * .9, lead), m = F.m, bh = lines.length * s * lead;
  const wide = Math.max(...lines.map(l => Math.max(F.width(l, s, { axes: a0 }), F.width(l, s, { axes: a1 }))));
  const x0 = W / 2 - wide / 2, sx = still || P.motion === 'none' ? W / 2 : x0 - LS + (wide + LS * 2) * ease(tt), band = LS * 2.5;
  const mixAx = u => Object.fromEntries(Object.keys(a0).map(k => [k, a0[k] + (a1[k] - a0[k]) * u]));
  lines.forEach((line, li) => {
    const by = B.y + (B.h - bh) / 2 + (li + .5) * s * lead + m.cap * s / 2, n = F.shape(line).glyphs.length;
    /* first pass with the line centred on the wide state, second pass centred on the width it really has now */
    const run = (xs, draw) => { let x = xs;
    for (let j = 0; j < n; j++) {
      /* left of the seam is From, right of it To, with a short blend across the seam */
      F.setAxes(a0); const r0 = F.shape(line), g0 = r0.glyphs[Math.min(j, r0.glyphs.length - 1)];
      const u = smooth(clamp(((x + g0.w * s / F.upm / 2) - sx) / band + .5, 0, 1)), ax = mixAx(u);
      F.setAxes(ax); const r = F.shape(line), g = r.glyphs[Math.min(j, r.glyphs.length - 1)], kk = s / F.upm;
      let pre = 0; for (let i = 0; i < Math.min(j, r.glyphs.length - 1); i++) pre += r.glyphs[i].w;
      if (draw) { ctx.fillStyle = P.ink; F.glyph(ctx, g.g, x + (g.x - pre) * kk, by - g.y * kk, s); }
      x += g.w * kk;
    }
    return x - xs; };
    const w1 = run(x0, false);
    run(W / 2 - w1 / 2, true);
  });
  ctx.fillStyle = P.ink; ctx.fillRect(sx - Math.max(1, W / 900), B.y + (B.h - bh) / 2 - LS * 2, Math.max(2, W / 450), bh + LS * 4);
  label('From  ' + desc(a0), A.x, A.y + A.h, 'left', P.ink, LS * .85);
  label('To  ' + desc(a1), A.x + A.w, A.y + A.h, 'right', P.ink, LS * .85);
}

/* Metrics: the advance of every glyph as a box and a bar, so the spacing is seen changing with the shapes */
function drawMetrics(A, tt) {
  const line = textLines()[0], mv = movingLanes(), ax = nowAx(tt), mm = F.meta.metrics, u = F.upm;
  const used = P.sliders ? sliderH(mv.length) : 0, bars = LS * 4.2;
  const B = { x: A.x, y: A.y, w: A.w, h: A.h - used - bars - (used ? LS : 0) };
  const m = F.m, s = Math.min(fitStates([line], mv.length ? loopStates() : [fromAxes()], B.w, B.h, 1), B.h * .86 / (m.asc - m.desc));
  const by = B.y + B.h / 2 + (m.asc + m.desc) / 2 * s;
  F.setAxes(ax); const L = F.layout(line, s), x0 = W / 2 - L.width / 2;
  ctx.lineWidth = 1;
  for (const [k, v] of [['Ascender', mm.asc], ['Cap height', F.capH], ['x-height', F.xH], ['Baseline', 0], ['Descender', mm.desc]].filter(l => l[1] != null)) {
    const y = Math.round(by - v / u * s) + .5;
    ctx.strokeStyle = v === 0 ? P.ink : rgba(P.ink, .3); ctx.beginPath(); ctx.moveTo(A.x, y); ctx.lineTo(A.x + A.w, y); ctx.stroke();
    label(k, A.x, y - LS * .35, 'left', rgba(P.ink, .55), LS * .65, 400);
  }
  const top = by - mm.asc / u * s, bot = by - mm.desc / u * s;
  ctx.strokeStyle = rgba(P.ink, .5);
  for (const g of L.glyphs) { ctx.strokeRect(Math.round(x0 + g.x) + .5, top, g.w, bot - top); }
  ctx.fillStyle = P.ink; for (const g of L.glyphs) F.glyph(ctx, g.g, x0 + g.x, by - g.y, s);
  /* advances as bars: one per glyph, then the whole line */
  const yb = B.y + B.h + LS * 1.2, th = LS * .45;
  L.glyphs.forEach((g, i) => { ctx.fillStyle = i % 2 ? rgba(P.ink, .45) : P.ink; ctx.fillRect(x0 + g.x, yb, g.w, th); });
  ctx.fillStyle = P.ink; ctx.fillRect(x0, yb + th * 2.2, L.width, th * .5);
  label('Advance widths', A.x, yb + th * 2.2 + LS * 1.5, 'left', rgba(P.ink, .6), LS * .8, 400);
  if (used) sliderBlock(A, mv, a => ax[a.tag], { marks: true });
}

/* Optical size: a waterfall where each line's opsz follows its size, then every line at one fixed opsz */
function drawOpsz(A, tt) {
  const o = axis('opsz'), txt = textLines()[0];
  const lo = Math.max(o.min, 6), hi = Math.min(o.max, 144), n = 7;
  const sizes = Array.from({ length: n }, (_, i) => lo * Math.pow(hi / lo, i / (n - 1)));
  const on = still || P.motion === 'none' ? true : tt < .5;
  const lw = LS * 4, B = { x: A.x + lw, y: A.y + LS * 2.6, w: A.w - lw, h: A.h - LS * 2.6 };
  const base = fromAxes(), lead = 1.18;
  const wid = sizes.map(p => Math.max(F.width(txt, 100, { axes: { ...base, opsz: clamp(p, o.min, o.max) } }), F.width(txt, 100, { axes: { ...base, opsz: o.def } })) / 100);
  F.setAxes(null);
  const k = Math.min(B.h / sizes.reduce((a, p) => a + p * lead, 0), ...sizes.map((p, i) => B.w / (wid[i] * p)));
  /* when the width decides the size, the spare height goes between the lines */
  const gap = (B.h - sizes.reduce((a, p) => a + p * k * lead, 0)) / sizes.length;
  let y = B.y;
  sizes.forEach(p => {
    const px = p * k; y += px * lead + gap;
    F.setAxes({ ...base, opsz: on ? clamp(p, o.min, o.max) : o.def });
    ctx.fillStyle = P.ink; F.draw(ctx, txt, B.x, y - px * .22, px);
    label(Math.round(p) + ' pt', A.x, y - px * .22, 'left', rgba(P.ink, .6), Math.min(LS * .8, Math.max(LS * .55, px * .6)), 400);
  });
  label(on ? 'opsz follows the size' : `opsz fixed at ${fmtV(o.def, o)}`, A.x, A.y + LS, 'left', P.ink, LS * 1.1);
  label(`${fmtV(o.min, o)} – ${fmtV(o.max, o)}`, A.x + A.w, A.y + LS, 'right', rgba(P.ink, .6), LS * .85, 400);
}

/* ---------- render ---------- */
const loopSec = () => mode() === 'styles' && P.motion !== 'none' ? showStyles().length * P.istep : mode() === 'matrix' && P.motion === 'scan' ? matrixCells().cells.length * P.mstep : P.loop;
function render(tt = t, scale = 1, isStill = false) {
  if (!F || !isVar()) return;
  const [w, h] = FORMATS[P.fmt]; W = w; H = h; t = tt; still = isStill || P.motion === 'none';
  if (cv.width !== W * scale || cv.height !== H * scale) { cv.width = W * scale; cv.height = H * scale; }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
  const mn = Math.min(W, H), m = Math.round(mn * .06);
  LS = Math.round(mn * .021);
  let A = { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
  const md = mode();
  if (!motionsFor(md).includes(P.motion)) P.motion = motionsFor(md)[0];
  if (P.frame) {
    label(F.family + ' Variable', m, m + LS, 'left', P.ink, LS);
    const xy = () => { const { X, Y } = matrixAxes(); return Y ? `${X.tag} × ${Y.tag}` : X.tag; };
    const right = md === 'matrix' || md === 'space' ? xy() : md === 'styles' ? `${styleList().length} styles` : md === 'word' ? `${visAxes().length} ax${visAxes().length === 1 ? 'is' : 'es'}` : md === 'fit' ? (movingLanes().map(a => a.tag).join(' + ') || 'Fit') : MODES[md].name;
    label(right, W - m, m + LS, 'right', P.ink, LS);
    const cap = P.caption.trim() || [F.meta.names[9], F.meta.names[8]].filter(Boolean)[0] || '';
    label(cap.length > 60 ? cap.slice(0, 58) + '…' : cap, m, H - m, 'left', rgba(P.ink, .65), LS * .9, 400);
    A = { x: m, y: m + LS * 3.2, w: W - 2 * m, h: H - 2 * m - LS * 6.2 };
  }
  ctx.save();
  AH = A.h;
  const DRAW = { word: drawWord, styles: drawStyles, matrix: drawMatrix, points: drawPoints, space: drawSpace, onion: drawOnion, fit: drawFit, wipe: drawWipe, metrics: drawMetrics, opsz: drawOpsz };
  try { DRAW[md](A, tt); } catch (e) { console.error(e); }
  ctx.restore();
  F.setAxes(null); still = false;
}

/* ---------- loop ---------- */
let t0 = performance.now(), lastAll = 0, allSig = '';
/* while a video or carousel is saved, the All posts cards must not redraw: they would shrink the canvas the encoder reads */
let exporting = false;
function frame(now) {
  if (exporting) { requestAnimationFrame(frame); return; }
  /* All posts stand still; only the card under the pointer plays */
  /* any change of the settings (Random, dice, lanes, the panel) redraws the still cards */
  if (F && isVar() && P.view === 'all') { const sig = JSON.stringify(P); if (sig !== allSig) { allSig = sig; drawAll(); } }
  if (F && isVar() && P.view === 'all' && hot && playing && now - lastAll > 33) { lastAll = now; drawAll((now - t0) / 1000, hot); }
  if (F && isVar() && P.view !== 'all' && P.motion !== 'none' && playing) {
    const T = loopSec();
    t = ((now - t0) / 1000 / T) % 1;
    render(t);
    $('#scrub').value = t; $('#time').textContent = (t * T).toFixed(1) + ' s';
    moveLaneDots();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
$('#play').onclick = () => { playing = !playing; $('#play').textContent = playing ? 'Pause' : 'Play'; t0 = performance.now() - t * loopSec() * 1000; };
$('#scrub').oninput = e => { playing = false; $('#play').textContent = 'Play'; t = +e.target.value; render(t); moveLaneDots(); $('#time').textContent = (t * loopSec()).toFixed(1) + ' s'; };
const restart = () => { t0 = performance.now(); playing = true; $('#play').textContent = 'Pause'; };

/* ---------- panel ---------- */
function buildPanel() {
  const ui = panel($('#panel'), rebuild => { save(); if (rebuild) buildPanel(); $('#transport').hidden = P.motion === 'none'; if (P.view === 'all') { $('#transport').hidden = true; $('#all').dataset.keys = ''; drawAll(); return; } if (P.motion === 'none' || !playing) render(P.motion === 'none' ? 0 : t); });
  if (!F || !isVar()) return;
  const grp = ui.group.bind(ui);
  ui.group = (title, o = {}) => {
    const body = grp(title, { ...o, open: !(P.shut || []).includes(title) });
    body.parentElement.querySelector('.gh').addEventListener('click', () => { const sh = new Set(P.shut || []); sh.has(title) ? sh.delete(title) : sh.add(title); P.shut = [...sh]; save(); });
    return body;
  };
  const md = mode(); if (md !== P.mode) P.mode = md;
  if (!motionsFor(md).includes(P.motion)) P.motion = motionsFor(md)[0];

  let g = ui.group('Text');
  ui.text(g, 'Text', () => P.text, v => P.text = v, 2, F.family);
  { const n = document.createElement('p'); n.className = 'hint'; g.appendChild(n);
    const say = () => { const m = missing(); n.hidden = !m.length; n.textContent = m.length ? `${F.family} has no ${m.slice(0, 12).join(' ')}${m.length > 12 ? '…' : ''}: the posts show the family name instead.` : ''; };
    say(); g.querySelector('textarea').addEventListener('input', say); }
  ui.text(g, 'Caption', () => P.caption, v => P.caption = v, 1, F.meta.names[9] || F.meta.names[8] || 'Designer, foundry, year');
  ui.seg(g, 'Labels', [['neutral', 'Neutral'], ['font', 'In the font']], () => P.labels, v => P.labels = v);
  ui.check(g, 'Header and footer', () => P.frame, v => P.frame = v);

  g = ui.group('Axes', { tag: movingLanes().map(a => a.tag).join(' ') || 'Still', dice: () => { randLanes(); save(); buildPanel(); render(t); } });
  axisLanes(g);
  if (md === 'styles') ui.note(g, 'Styles mode moves through the named styles; the lanes drive Word and the Axes motion of Matrix.');

  g = ui.group('Mode', { tag: MODES[md].name, dice: () => { randMode(); buildPanel(); restart(); render(t); } });
  ui.seg(g, '', modesOk().map(k => [k, MODES[k].name]), () => md, v => { P.mode = v; P.motion = motionsFor(v)[0]; if (MODES[v].lanes) ensureLane(); restart(); }, true);
  if (md === 'word') {
    ui.seg(g, 'Align', [['center', 'Center'], ['left', 'Left']], () => P.align, v => P.align = v);
    ui.range(g, 'Letter delay', () => P.stagger, v => P.stagger = v, 0, 1, .05);
    ui.check(g, 'Sliders in the post', () => P.sliders, v => P.sliders = v);
  }
  if (md === 'styles') {
    ui.seg(g, 'Align', [['center', 'Center'], ['left', 'Left']], () => P.align, v => P.align = v);
    ui.check(g, 'Sliders in the post', () => P.sliders, v => P.sliders = v);
    ui.note(g, `${styleList().length > MAXS ? MAXS + ' of ' + styleList().length : styleList().length} named styles, in order of the axes. Ticks on the sliders mark where they sit.`);
  }
  if (md === 'matrix') {
    const ax = visAxes().map(a => [a.tag, (a.name || a.tag) + ' · ' + a.tag]), { X, Y } = matrixAxes();
    ui.select(g, 'Across', ax, () => X.tag, v => { P.mx = v; if (P.my === v) P.my = ''; }, true);
    if (visAxes().length > 1) ui.select(g, 'Down', [['none', 'None: one axis in reading order'], ...ax.filter(([v]) => v !== X.tag)], () => Y ? Y.tag : 'none', v => P.my = v, true);
    ui.range(g, 'Columns', () => P.cols, v => P.cols = v, 2, 12, 1);
    ui.range(g, 'Rows', () => P.rows, v => P.rows = v, 1, 12, 1);
    ui.text(g, 'Characters', () => P.chars, v => P.chars = v, 1, cellChars());
    ui.check(g, 'Grid lines', () => P.lines, v => P.lines = v);
  }

  if (md === 'points') {
    ui.text(g, 'Character', () => P.pchar, v => P.pchar = v, 1, firstChar());
    ui.check(g, 'Trails: the path of every node', () => P.trails, v => P.trails = v);
    ui.check(g, 'Handles', () => P.handles, v => P.handles = v);
    ui.check(g, 'Sliders in the post', () => P.sliders, v => P.sliders = v);
  }
  if (md === 'space') {
    const ax = visAxes().map(a => [a.tag, (a.name || a.tag) + ' · ' + a.tag]), { X, Y } = matrixAxes();
    ui.select(g, 'Across', ax, () => X.tag, v => { P.mx = v; if (P.my === v) P.my = ''; }, true);
    if (visAxes().length > 1) ui.select(g, 'Down', [['none', 'None'], ...ax.filter(([v]) => v !== X.tag)], () => Y ? Y.tag : 'none', v => P.my = v, true);
    ui.note(g, 'Dots are the named styles, the line is the path the lanes draw in one loop. Mixed speeds draw figures.');
  }
  if (md === 'onion') {
    ui.text(g, 'Characters', () => P.chars, v => P.chars = v, 1, shortText());
    ui.range(g, 'Steps', () => P.steps, v => P.steps = v, 3, 12, 1);
    ui.note(g, 'Outlines from the From to the To of the moving lanes.');
  }
  if (md === 'fit') { ui.check(g, 'Sliders in the post', () => P.sliders, v => P.sliders = v); ui.note(g, 'The axes move as the Axes lanes say; the size follows so every line spans the width. Lines too tall for the post shrink together.'); }
  if (md === 'wipe') ui.note(g, 'From on the left of the seam, To on the right: the ends of the moving lanes.');
  if (md === 'metrics') ui.check(g, 'Sliders in the post', () => P.sliders, v => P.sliders = v);
  if (md === 'opsz') ui.note(g, 'Each line gets the opsz of its size, then every line is set at the default opsz. The first line of Text is the sample.');

  g = ui.group('Motion', { tag: MN[P.motion] });
  ui.seg(g, '', motionsFor(md).map(m => [m, MN[m]]), () => P.motion, v => { P.motion = v; restart(); }, true);
  if (P.motion === 'axes' || P.motion === 'toggle') ui.range(g, 'Loop length, s', () => P.loop, v => P.loop = v, 2, 12, .5);
  if (md === 'styles' && P.motion !== 'none') ui.range(g, 'Seconds per style', () => P.istep, v => P.istep = v, .3, 3, .1);
  if (P.motion === 'scan') ui.range(g, 'Seconds per cell', () => P.mstep, v => P.mstep = v, .1, 2, .05);
  if (P.motion === 'axes' && md === 'matrix') {
    const { X, Y } = matrixAxes(), o = movingLanes().filter(a => a !== X && a !== Y);
    ui.note(g, o.length ? `The cells move along ${o.map(a => a.tag).join(', ')} from the Axes lanes.` : 'Set a lane moving on an axis that is not Across or Down to move every cell.');
  }
  if (P.motion !== 'none') ui.note(g, `One loop: ${+loopSec().toFixed(2)} s`);

  g = ui.group('Color', { tag: PAIRS[P.pal] ? PAIRS[P.pal][0] : 'Custom', dice: () => { setPal(Math.floor(Math.random() * PAIRS.length)); save(); buildPanel(); render(t); } });
  g.insertAdjacentHTML('beforeend', `<div class="pairs">${PAIRS.map((p, i) => `<button class="pair${i === P.pal ? ' on' : ''}" data-p="${i}" style="--a:${p[1]};--b:${p[2]}" title="${p[0]}" aria-label="${p[0]}"></button>`).join('')}</div>`);
  g.querySelectorAll('.pair').forEach(b => b.onclick = () => { setPal(+b.dataset.p); save(); buildPanel(); render(t); });
  ui.colors(g, [['Ground', () => P.bg, v => { P.bg = v; P.pal = -1; }], ['Ink', () => P.ink, v => { P.ink = v; P.pal = -1; }]]);
  ui.button(g, 'Swap ground and ink', () => { [P.bg, P.ink] = [P.ink, P.bg]; P.pal = PAIRS.findIndex(p => p[1] === P.bg && p[2] === P.ink); save(); buildPanel(); render(t); });

  g = ui.group('Format & Export');
  ui.seg(g, 'Format', Object.keys(FORMATS).map(k => [k, k]), () => P.fmt, v => P.fmt = v);
  ui.seg(g, 'Size', [['1', '1×'], ['2', '2×']], () => String(P.scale), v => P.scale = +v);
  const [fw, fh] = FORMATS[P.fmt];
  ui.note(g, `${fw * P.scale} × ${fh * P.scale} px${P.motion !== 'none' ? `, ${+loopSec().toFixed(2)} s loop` : ''}`);
  ui.button(g, 'Save PNG', exportPNG, 'pri');
  if (P.motion !== 'none') ui.button(g, 'Save MP4', exportMP4);
  /* carousel: the ticked posts (the cards of All posts), each with its own options, today's colours and format */
  { const cs = cards();
    g.insertAdjacentHTML('beforeend', '<label style="display:block;margin:16px 0 6px;font-weight:600">Carousel</label>');
    g.insertAdjacentHTML('beforeend', `<ul class="slides">${cs.map(([k, n]) => `<li><input type="checkbox" id="sl-${k}" data-k="${k}"${slides().includes(k) ? ' checked' : ''}><span><label for="sl-${k}">${esc(n)}</label></span></li>`).join('')}</ul>`);
    g.querySelectorAll('.slides input').forEach(el => el.onchange = () => { setSlide(el.dataset.k, el.checked); if (P.view === 'all') { $('#all').dataset.keys = ''; drawAll(); } }); }
  ui.check(g, 'Swap ground and ink on every other slide', () => P.alt, v => P.alt = v);
  ui.note(g, 'Each slide is a card of All posts with its own options, in today’s colours and format. Tick slides here or on the cards.');
  ui.button(g, 'Save carousel (ZIP)', () => exportCarousel(false));
  ui.button(g, 'Save carousel as video (ZIP)', () => exportCarousel(true));
  ui.note(g, 'Video: one MP4 loop per slide; a slide that cannot move stays PNG.');
  $('#transport').hidden = P.motion === 'none';
  const mp = $('#bMP4'); if (mp) { mp.disabled = P.motion === 'none'; mp.title = P.motion === 'none' ? 'Static: pick a motion for video' : 'Video, one loop'; }
}

/* one lane per axis: drag From (filled) and To (hollow); the orange line is the value right now */
function axisLanes(host) {
  const L = lanes(), named = styleList();
  if (named.length) {
    const opts = [['', 'Named style…'], ...named.map((it, i) => [String(i), it.name])];
    host.insertAdjacentHTML('beforeend', `<div class="lane-presets"><label>From <select data-ps="from">${opts.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></label><label>To <select data-ps="to">${opts.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></label></div>`);
    host.querySelectorAll('[data-ps]').forEach(sel => sel.onchange = () => {
      if (sel.value === '') return; const it = named[+sel.value], end = sel.dataset.ps;
      for (const a of F.meta.axes) { const v = it.coords[a.tag], l = lanes()[a.tag]; const o = { [end]: v }; if (end === 'to' && Math.abs(v - l.from) > 1e-6 && !l.speed) o.speed = 1; setLane(a.tag, o); }
      save(); buildPanel(); render(t);
    });
  }
  for (const a of visAxes()) {
    const l = L[a.tag], pc = v => ((v - a.min) / (a.max - a.min || 1) * 100) + '%';
    host.insertAdjacentHTML('beforeend', `<div class="lane${l.speed ? '' : ' held'}" data-tag="${a.tag}">
      <div class="lh"><span>${esc(a.name || a.tag)} <small>${a.tag}</small></span><span class="lv">${l.speed ? fmtV(l.from, a) + ' → ' + fmtV(l.to, a) : fmtV(l.from, a)}</span></div>
      <div class="lrow"><div class="ltrack"><b style="left:${pc(Math.min(l.from, l.to))};right:calc(100% - ${pc(Math.max(l.from, l.to))})"></b><i class="k from" tabindex="0" role="slider" aria-label="${esc(a.name || a.tag)} from" aria-valuemin="${a.min}" aria-valuemax="${a.max}" aria-valuenow="${l.from}" style="left:${pc(l.from)}"></i><i class="k to" tabindex="0" role="slider" aria-label="${esc(a.name || a.tag)} to" aria-valuemin="${a.min}" aria-valuemax="${a.max}" aria-valuenow="${l.to}" style="left:${pc(l.to)}"></i><u class="now"></u></div>
      <div class="spd" role="group" aria-label="Speed">${[[0, 'Off'], [1, '1×'], [2, '2×'], [3, '3×']].map(([v, n]) => `<button data-s="${v}" class="${l.speed === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    </div>`);
    const el = host.lastElementChild, tr = el.querySelector('.ltrack');
    const valAt = x => { const r = tr.getBoundingClientRect(); const v = a.min + clamp((x - r.left) / r.width, 0, 1) * (a.max - a.min); return a.max - a.min > 20 ? Math.round(v) : Math.round(v * 100) / 100; };
    const apply = (end, v) => { setLane(a.tag, { [end]: v }); const l2 = lanes()[a.tag]; el.querySelector('.k.' + end).style.left = pc(v); el.querySelector('.k.' + end).setAttribute('aria-valuenow', v); const b = el.querySelector('b'); b.style.left = pc(Math.min(l2.from, l2.to)); b.style.right = `calc(100% - ${pc(Math.max(l2.from, l2.to))})`; el.querySelector('.lv').textContent = l2.speed ? fmtV(l2.from, a) + ' → ' + fmtV(l2.to, a) : fmtV(l2.from, a); save(); if (!playing || P.motion === 'none') render(t); };
    tr.onpointerdown = e => {
      const v = valAt(e.clientX), l2 = lanes()[a.tag];
      const end = e.target.classList.contains('k') ? (e.target.classList.contains('from') ? 'from' : 'to') : (!l2.speed || Math.abs(v - l2.from) < Math.abs(v - l2.to) ? 'from' : 'to');
      tr.setPointerCapture(e.pointerId); apply(end, v);
      tr.onpointermove = ev => apply(end, valAt(ev.clientX));
      tr.onpointerup = () => { tr.onpointermove = null; buildPanel(); };
    };
    el.querySelectorAll('.k').forEach(k => k.onkeydown = e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); e.stopPropagation();
      const end = k.classList.contains('from') ? 'from' : 'to', step = (a.max - a.min) / (e.shiftKey ? 10 : 100);
      apply(end, clamp(lanes()[a.tag][end] + (e.key === 'ArrowRight' ? step : -step), a.min, a.max));
    });
    el.querySelectorAll('.spd button').forEach(b => b.onclick = () => {
      const sp = +b.dataset.s, l2 = lanes()[a.tag], o = { speed: sp };
      if (sp && Math.abs(l2.to - l2.from) < 1e-6) o.to = l2.from === a.max ? a.min : a.max; /* a held axis gets a full sweep */
      setLane(a.tag, o); if (sp && mode() === 'word' && P.motion !== 'axes') P.motion = 'axes';
      save(); buildPanel(); render(t);
    });
  }
}
function moveLaneDots() {
  const ax = mode() === 'styles' ? stylesAt(t).ax : mode() === 'space' && P.motion === 'axes' ? spaceAt(t) : axesAt(P.motion === 'axes' ? t : 0);
  document.querySelectorAll('.lane').forEach(el => { const a = axis(el.dataset.tag); if (a) el.querySelector('.now').style.left = ((ax[a.tag] - a.min) / (a.max - a.min || 1) * 100) + '%'; });
}

/* ---------- random ---------- */
/* every visible axis moving over its whole range, at 1× or 2× (3× is left for the user to set by hand) */
function randLanes() {
  const on = visAxes(), L = {};
  for (const a of F.meta.axes) {
    /* a moving axis always runs its whole range, so the post shows everything the font can do */
    let f = a.min, to = a.max;
    if (Math.random() < .5) [f, to] = [to, f];
    L[a.tag] = on.includes(a) ? { from: f, to, speed: pick([1, 2]) } : { from: a.def, to: a.def, speed: 0 };
  }
  P.lanes = P.lanes || {}; P.lanes[F.id] = L;
}
function randMode() {
  P.mode = pick(modesOk());
  const ms = motionsFor(P.mode).filter(m => m !== 'none');
  P.motion = Math.random() < .1 ? 'none' : pick(ms);
  if (P.mode === 'matrix' && P.motion === 'axes') P.motion = 'scan';
  P.align = Math.random() < .7 ? 'center' : 'left';
  P.stagger = pick([0, 0, .25, .5, 1]);
  P.sliders = Math.random() < .75;
  const v = visAxes().map(a => a.tag);
  P.mx = pick(v); P.my = v.length > 1 && Math.random() < .8 ? pick(v.filter(x => x !== P.mx)) : 'none';
  P.cols = pick([3, 4, 5, 6, 7]); P.rows = P.my === 'none' ? pick([1, 2, 3, 4]) : pick([3, 4, 5, 6]);
  P.chars = pick(['', 'a', 'Ag', 'R', 'g', 'e', '&', 'Aa'].filter(c => !c || F.has(c)));
  P.lines = Math.random() < .6;
  P.trails = Math.random() < .8; P.handles = Math.random() < .7; P.steps = pick([5, 7, 9]);
  randLanes();
  if (MODES[P.mode].lanes) ensureLane();
}
function randAll() { randMode(); setPal(Math.floor(Math.random() * PAIRS.length)); P.labels = Math.random() < .7 ? 'neutral' : 'font'; save(); buildPanel(); restart(); render(t); toast(MODES[P.mode].name + ', ' + MN[P.motion] + ', ' + PAIRS[P.pal][0]); }

/* ---------- export ---------- */
const fname = ext => `${(F.family || 'font').replace(/[^\w-]+/g, '-').toLowerCase()}-${P.mode}-${FORMATS[P.fmt].join('x')}.${ext}`;
async function exportPNG() {
  render(P.motion === 'none' ? 0 : t, P.scale);
  const b = await canvasBlob(cv);
  download(b, fname('png'));
  render(t);
}
async function exportMP4() {
  const busy = document.createElement('div'); busy.className = 'busy'; busy.textContent = 'Encoding video…'; document.body.appendChild(busy);
  const was = playing; playing = false; exporting = true;
  try {
    render(0, P.scale); /* size the canvas before the encoder reads it */
    const blob = await recordMP4(cv, x => render(x, P.scale), loopSec(), 30, p => busy.textContent = `Encoding video… ${Math.round(p * 100)}%`);
    download(blob, fname('mp4'));
  } catch (e) { toast(e.message); }
  busy.remove(); exporting = false; playing = was; render(t);
}

const slides = () => { const ks = cards().map(c => c[0]); return Array.isArray(P.slides) ? P.slides.filter(k => ks.includes(k)) : ks; };
const setSlide = (k, on) => { const ks = cards().map(c => c[0]), cur = slides(); P.slides = on ? ks.filter(x => x === k || cur.includes(x)) : cur.filter(x => x !== k); save(); };
async function exportCarousel(video) {
  const cs = cards(), list = slides().map(k => cs.find(c => c[0] === k)).filter(Boolean);
  if (!list.length) return toast('Tick at least one slide.');
  const keep = Object.fromEntries(Object.keys(DEF).map(k => [k, structuredClone(P[k])])), files = [], was = playing;
  const busy = document.createElement('div'); busy.className = 'busy'; busy.textContent = 'Saving…'; document.body.appendChild(busy);
  playing = false; exporting = true;
  try {
    for (let i = 0; i < list.length; i++) {
      const [k, , o] = list[i], base = `${String(i + 1).padStart(2, '0')}-${k}`;
      Object.assign(P, structuredClone(keep), o);
      if (MODES[P.mode].lanes) ensureLane(); if (P.my === '') P.my = matrixAxes().Y ? matrixAxes().Y.tag : 'none';
      if (P.alt && i % 2) [P.bg, P.ink] = [P.ink, P.bg];
      if (video && P.motion !== 'none') {
        const say = q => busy.textContent = `Encoding slide ${i + 1} of ${list.length}… ${Math.round(q * 100)}%`; say(0);
        render(0, P.scale); /* size the canvas before the encoder reads it */
        files.push({ name: base + '.mp4', blob: await recordMP4(cv, x => render(x, P.scale), loopSec(), 30, say) });
      } else {
        busy.textContent = `Slide ${i + 1} of ${list.length}…`;
        render(P.motion === 'none' ? 0 : CARD_T, P.scale);
        files.push({ name: base + '.png', blob: await canvasBlob(cv) });
      }
    }
  } catch (e) { toast(e.message); files.length = 0; }
  Object.assign(P, keep); busy.remove(); exporting = false; playing = was; render(t);
  if (!files.length) return;
  download(await zip(files), `${(F.family || 'font').replace(/[^\w-]+/g, '-').toLowerCase()}-axis-motion-carousel${video ? '-video' : ''}-${FORMATS[P.fmt].join('x')}.zip`);
  const nv = files.filter(f => f.name.endsWith('.mp4')).length;
  toast(video ? `${nv} videos, ${files.length - nv} stills saved` : `${files.length} slides saved`);
}

/* ---------- all posts side by side ---------- */
/* the posts this font allows, each a set of options over the current ones; all move at once on one clock */
function cards() {
  const v = visAxes(), out = [
    ['word', 'Word', { mode: 'word', motion: 'axes', stagger: 0 }],
    ['delay', 'Word · letter delay', { mode: 'word', motion: 'axes', stagger: P.stagger > 0 ? P.stagger : .6 }],
  ];
  if (MODES.styles.ok()) out.push(['styles', 'Styles · morph', { mode: 'styles', motion: 'morph' }], ['step', 'Styles · step', { mode: 'styles', motion: 'step' }]);
  out.push(['matrix', v.length > 1 ? 'Matrix · ' + (() => { const { X, Y } = matrixAxes(); return Y ? X.tag + ' × ' + Y.tag : X.tag; })() : 'Matrix', { mode: 'matrix', motion: 'scan', my: P.my === 'none' ? '' : P.my }]);
  if (v.length > 1) out.push(['row', 'Matrix · one axis', { mode: 'matrix', motion: 'scan', my: 'none', rows: Math.max(2, Math.min(P.rows, 4)) }]);
  /* only when a lane moves an axis the grid does not show, otherwise nothing would move */
  for (const k of ['points', 'space', 'onion', 'fit', 'wipe', 'metrics', 'opsz']) if (!MODES[k].ok || MODES[k].ok()) out.push([k, MODES[k].name, { mode: k, motion: motionsFor(k)[0] }]);
  if ((() => { const { X, Y } = matrixAxes(); return movingLanes().some(a => a !== X && a !== Y); })()) out.push(['mxaxes', 'Matrix · moving', { mode: 'matrix', motion: 'axes' }]);
  return out;
}
function setView(v) {
  P.view = v; save();
  $('#bView').firstChild.textContent = v === 'all' ? 'One post' : 'All posts';
  $('#all').hidden = v !== 'all'; document.querySelector('.view').hidden = v === 'all';
  $('#transport').hidden = v === 'all' || P.motion === 'none';
  restart();
  hot = null;
  if (v === 'all') drawAll(); else render(t);
}
/* a still card shows its post a third into the loop, where it is well under way */
const CARD_T = .3;
let hot = null;
function drawAll(sec = null, only = null) {
  if (exporting) return;
  if (!F || !isVar()) return;
  const host = $('#all'), list = cards(), keys = list.map(c => c[0]).join() + P.fmt;
  if (host.dataset.keys !== keys) {
    host.dataset.keys = keys;
    only = null; sec = null; /* new cards are blank: draw them all, at their still */
    host.innerHTML = list.map(([k, n]) => `<figure class="card" data-k="${k}"><button class="thumb" aria-label="${esc(n)}"><canvas></canvas></button><figcaption><span>${esc(n)}</span><label><input type="checkbox" data-sl="${k}"${slides().includes(k) ? ' checked' : ''}> In carousel</label></figcaption></figure>`).join('');
  }
  const [fw, fh] = FORMATS[P.fmt], tw = 480, th = Math.round(tw * fh / fw);
  const keep = Object.fromEntries(Object.keys(DEF).map(k => [k, P[k]])), keepT = t;
  host.querySelectorAll('.card').forEach(card => {
    const c = list.find(x => x[0] === card.dataset.k); if (!c) return;
    if (only && c[0] !== only) return;
    Object.assign(P, c[2]);
    /* the carousel's every other slide with ground and ink swapped, as it will be saved */
    if (P.alt && slides().indexOf(c[0]) % 2 === 1) [P.bg, P.ink] = [P.ink, P.bg];
    const T = loopSec(), on = c[2].mode === keep.mode && c[2].motion === keep.motion && (c[2].stagger == null || (c[2].stagger > 0) === (keep.stagger > 0)) && (c[2].my == null || (c[2].my === 'none') === (keep.my === 'none'));
    render(sec == null ? CARD_T : ((sec / T) % 1 + 1) % 1, tw / fw);
    Object.assign(P, keep);
    const cn = card.querySelector('canvas');
    if (cn.width !== tw || cn.height !== th) { cn.width = tw; cn.height = th; }
    cn.getContext('2d').drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, tw, th);
    card.classList.toggle('on', on);
  });
  t = keepT;
}
const pickCard = k => { const c = cards().find(x => x[0] === k); if (!c) return; Object.assign(P, c[2]); if (MODES[P.mode].lanes) ensureLane(); if (P.my === '') P.my = matrixAxes().Y ? matrixAxes().Y.tag : 'none'; save(); buildPanel(); };
$('#all').addEventListener('click', e => { const sl = e.target.closest('[data-sl]'); if (sl) { setSlide(sl.dataset.sl, sl.checked); buildPanel(); return; } if (e.target.closest('figcaption label')) return; const card = e.target.closest('.card'); if (card) { pickCard(card.dataset.k); hot = null; drawAll(); hot = card.dataset.k; } });
/* hover plays a card from its still moment on; leaving puts it back */
$('#all').addEventListener('pointerover', e => { const card = e.target.closest('.card'); const k = card ? card.dataset.k : null; if (k === hot) return; const was = hot; hot = k; if (was) drawAll(null, was); if (k) { const c = cards().find(x => x[0] === k), keep = { ...P }; if (c) Object.assign(P, c[2]); const T = loopSec(); Object.assign(P, keep); t0 = performance.now() - CARD_T * T * 1000; } });
$('#all').addEventListener('pointerleave', () => { const was = hot; hot = null; if (was) drawAll(null, was); });
$('#all').addEventListener('dblclick', e => { const card = e.target.closest('.card'); if (card) { pickCard(card.dataset.k); setView('one'); } });

/* ---------- start ---------- */
function stepMode(d) {
  const ok = modesOk(), i = ok.indexOf(mode());
  P.mode = ok[(i + d + ok.length) % ok.length]; P.motion = motionsFor(P.mode)[0]; if (MODES[P.mode].lanes) ensureLane();
  save(); buildPanel(); restart(); render(t);
}
const S = shell({
  tool: 'motion',
  buttons: [{ label: P.view === 'all' ? 'One post' : 'All posts', key: 'A', id: 'bView', run: () => F && isVar() && setView(P.view === 'all' ? 'one' : 'all') }, { label: 'Random', key: 'R', run: () => F && isVar() && randAll() }, { label: 'PNG', run: () => F && isVar() && exportPNG() }, { label: 'MP4', id: 'bMP4', title: 'Video, one loop', run: () => F && isVar() && P.motion !== 'none' && exportMP4() }],
  onFont: f => {
    F = f;
    const ok = !!(f && isVar());
    $('#empty').hidden = ok;
    document.querySelector('.view').hidden = !ok || P.view === 'all'; $('#all').hidden = !ok || P.view !== 'all';
    if (f && !ok) {
      $('#e-h').textContent = 'This font has no axes';
      $('#e-p').textContent = `${f.meta.fullName} is a static font. Axis Motion needs a variable font: open one, or pick a variable font in the library.`;
    }
    buildPanel();
    if (!ok) { $('#transport').hidden = true; return; }
    if (P.motion === 'none') P.motion = motionsFor(mode())[0]; /* a variable font opens with its axes moving */
    buildPanel(); restart(); $('#all').dataset.keys = '';
    setView(P.view || 'one');
    document.fonts.load('500 20px Inter').then(() => P.view === 'all' ? drawAll() : render(t));
  },
});
document.querySelector('[data-open]').onclick = () => S.open();
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!F || !isVar()) return;
  if (e.key === 'r' || e.key === 'R') randAll();
  if (e.key === 'a' || e.key === 'A') setView(P.view === 'all' ? 'one' : 'all');
  if (e.key === ' ') { e.preventDefault(); $('#play').click(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stepMode(e.key === 'ArrowRight' ? 1 : -1); }
});
S.start();
