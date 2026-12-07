/* Specimen Posts — social posts built from what a font has: cover, glyph set, big glyph, ligatures,
   one feature on and off, diacritics, languages, text, figures, styles. Single post (PNG / MP4) or a carousel (ZIP). */
import { $, esc, clamp, shell, panel, toast, download, canvasBlob, recordMP4, zip, FORMATS, pick } from '../shared/core.js';
const D = window.FBData;
const KEY = 'specimen.v2';

const DEF = {
  post: 'cover', fmt: '4:5', pal: 0, bg: '#2433E8', ink: '#F1EFE8', acc: '#F1EFE8', alt: true, bleed: false, short: 'Aa', rows: 8,
  title: '', caption: '', sample: '', labels: 'neutral', frame: true,
  set: 'upper', lines: true, hero: 'aRg&', feature: '', diaCase: 'lower', langMode: 'names', textMode: 'waterfall',
  view: 'one', motion: 'axes', lanes: {}, shut: ['Text', 'Color', 'Format & Export'], shutV: 2, loop: 4, scale: 1, slides: ['cover', 'set', 'hero', 'ligatures', 'feature', 'diacritics', 'languages', 'figures', 'styles', 'text'],
};
const SAVED = JSON.parse(localStorage.getItem(KEY) || '{}');
let P = Object.assign(structuredClone(DEF), SAVED);
if (SAVED.shut && (SAVED.shutV || 1) < 2) { P.shut = [...new Set([...(P.shut || []), 'Color'])]; P.shutV = 2; } /* Color joined the closed-by-default groups */
P.acc = P.ink; /* one ink: the poster look has no third colour */
if (!FORMATS[P.fmt]) P.fmt = '4:5';
const save = () => localStorage.setItem(KEY, JSON.stringify(P));

const cv = $('#cv'), ctx = cv.getContext('2d');
let F = null, FAM = [], W = 1080, H = 1350, t = 0, playing = true, page = null, exporting = false, still = false;
let SH = null; /* the shell, for switching the main style */

/* ---------- colour pairs: ground and ink, nothing else ---------- */
const PAIRS = [
  ['Cobalt', '#2433E8', '#F1EFE8'], ['Paper', '#F1EFE8', '#2433E8'], ['Signal', '#E8392C', '#F7CDD2'], ['Blush', '#F7CDD2', '#E8392C'],
  ['Black', '#000000', '#E9E7DD'], ['Bone', '#E9E7DD', '#000000'], ['Forest', '#0E5E3A', '#E7EAD2'], ['Sage', '#E7EAD2', '#0E5E3A'],
  ['Yolk', '#F4C430', '#1A1A1A'], ['Plum', '#3B1F4A', '#F2B8A2'], ['Orange', '#FF6A1F', '#10204A'], ['Ice', '#DCE6EE', '#10204A'],
  ['Navy', '#10204A', '#F1EFE8'], ['Lilac', '#C9B8F2', '#2A1660'], ['Mint', '#BDEBD2', '#0B3D2A'], ['Rust', '#9C3D1C', '#F4DCC4'],
  ['Lemon', '#FFF27A', '#2433E8'], ['Teal', '#0F6E70', '#F6E7C8'], ['Brick', '#F1EFE8', '#B3261E'], ['Night', '#141B2E', '#9FB4FF'],
  ['Coral', '#FF7A66', '#1A1A1A'], ['Olive', '#5B6122', '#EDE6B5'], ['Concrete', '#BFC0BA', '#000000'], ['Magenta', '#D6246E', '#FFE3EC'],
];

/* ---------- what the font offers ---------- */
const SETS = {
  upper: ['Capitals', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
  lower: ['Lowercase', 'abcdefghijklmnopqrstuvwxyz'],
  figures: ['Figures', '0123456789'],
  punct: ['Punctuation', '.,:;…!?¡¿·•-–—()[]{}/\\|@#$%&*+=<>"\'«»‹›“”‘’§¶©®™°'],
  cyrU: ['Cyrillic caps', 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'],
  cyrL: ['Cyrillic lower', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'],
  greek: ['Greek', 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψω'],
  symbols: ['Symbols', '€$£¥¢₽₴₿%‰+−×÷=≠≈<>≤≥±∞→←↑↓↗↘'],
};
const setChars = k => [...(SETS[k] || SETS.upper)[1]].filter(c => F.has(c));
const setsAvail = () => Object.keys(SETS).filter(k => setChars(k).length >= 4);

function ligList() {
  const out = [], seen = new Set();
  for (const tag of ['liga', 'dlig', 'hlig', 'clig', 'rlig']) {
    const f = F.meta.features.get(tag); if (!f) continue;
    for (const seq of f.ligs) {
      let s = ''; for (const g of seq) { const c = F.meta.charOf(g); if (!c) { s = null; break; } s += c; }
      if (!s || seen.has(s) || /\s/.test(s)) continue;
      const on = F.shape(s, { [tag]: 1 }).glyphs.length, off = F.shape(s, { [tag]: 0, liga: 0, clig: 0, dlig: 0, calt: 0 }).glyphs.length;
      if (on < off) { seen.add(s); out.push({ s, tag }); }
      if (out.length >= 120) break;
    }
  }
  /* real letter ligatures (fi, ffl, ct) first; symbol constructions only when there is nothing else */
  const letters = out.filter(l => /^\p{L}+$/u.test(l.s));
  return (letters.length ? letters : out).sort((x, y) => x.s.length - y.s.length).slice(0, 60);
}
function featureSample(f) {
  const fixed = D.FEATURE_SAMPLES[f.tag];
  if (fixed && F.has(fixed)) return fixed;
  const str = gs => { let s = ''; for (const g of gs) { const c = F.meta.charOf(g); if (!c) return null; s += c; } return s; };
  if (f.ligs.length) { const o = [...new Set(f.ligs.map(str).filter(Boolean))]; if (o.length) return o.slice(0, 16).join(' '); }
  if (f.chars && f.chars.length) return f.chars.slice(0, 24).map(c => String.fromCodePoint(c)).join(' ');
  const ins = [...f.inputs].map(g => F.meta.charOf(g)).filter(c => c && /\p{L}|\p{N}/u.test(c)).sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  if (ins.length) {
    /* real words read better than a row of glyphs: pick sample words that use the affected letters */
    const words = (D.PANGRAMS.English + ' ' + 'Quixotic Jazz Fjord Gravity Waltz Rhythm Office Affluent').split(/[\s,.]+/).filter(w => w && [...w].some(c => ins.includes(c)) && F.has(w));
    if (words.length >= 3) return [...new Set(words)].slice(0, 6).join(' ');
    return ins.slice(0, 26).join('');
  }
  const ctxs = f.contexts.map(seq => str(seq.map(c => c[0]))).filter(Boolean);
  return ctxs.length ? [...new Set(ctxs)].slice(0, 6).join(' ') : '';
}
function featList() {
  const out = [];
  for (const f of F.meta.features.values()) {
    if (!f.tables.has('GSUB') || D.REQUIRED.has(f.tag) || f.tag === 'aalt') continue;
    const s = featureSample(f); if (s) out.push({ tag: f.tag, name: D.featureName(f.tag) + (f.uiName ? ': ' + f.uiName : ''), sample: s });
  }
  return out.sort((a, b) => a.tag.localeCompare(b.tag));
}
function diaList() {
  const out = [];
  for (const [cp] of F.meta.cmap) {
    if (!((cp >= 0xc0 && cp <= 0x24f) || (cp >= 0x1e00 && cp <= 0x1eff) || (cp >= 0x400 && cp <= 0x4ff) || (cp >= 0x386 && cp <= 0x3ce))) continue;
    const c = String.fromCodePoint(cp), d = c.normalize('NFD');
    if (d.length < 2 || !/\p{L}/u.test(d[0])) continue;
    const up = c !== c.toLowerCase();
    if (P.diaCase === 'upper' && !up) continue; if (P.diaCase === 'lower' && up) continue;
    out.push(c);
  }
  return out.sort((a, b) => a.normalize('NFD')[0].localeCompare(b.normalize('NFD')[0]) || a.codePointAt(0) - b.codePointAt(0));
}
const langsOk = () => D.LANGS.filter(([, , s]) => D.langChars(s).every(c => F.has(c)));
/* the Title, or the family name when the font lacks any of its characters (never a row of empty boxes) */
const titleText = () => { const t = P.title.trim(); return t && F.has(t.replace(/\s/g, '')) ? t : F.family; };
const pangram = () => { for (const [n] of langsOk()) if (D.PANGRAMS[n] && F.has(D.PANGRAMS[n])) return D.PANGRAMS[n]; return 'Hamburgefonstiv'; };
const sampleText = () => (P.sample.trim() && F.has(P.sample.replace(/\s/g, ''))) ? P.sample.trim() : pangram();
const figRows = () => {
  const rows = [['Default', '', '0123456789']];
  for (const [tag, name, s] of [['lnum', 'Lining', '0123456789'], ['onum', 'Oldstyle', '0123456789'], ['tnum', 'Tabular', '1111 2025'], ['pnum', 'Proportional', '1111 2025'], ['zero', 'Slashed zero', '0 10 100'], ['frac', 'Fractions', '1/2 3/4 5/8'], ['sups', 'Superscript', 'x2 m3 1st'], ['ordn', 'Ordinals', '1a 2o']])
    if (F.meta.features.has(tag) && F.has(s.replace(/\s/g, ''))) rows.push([name, tag, s]);
  return rows;
};

/* ---------- drawing helpers ---------- */
const rgba = (hex, a) => { let h = hex.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
let LS = 24; /* label size */
function label(s, x, y, align = 'left', col = P.ink, size = LS, weight = 500) {
  if (!s) return 0;
  if (P.labels === 'font' && F.has(String(s).replace(/\s/g, ''))) { /* a label with a character the font lacks is set in Inter instead */ ctx.fillStyle = col; return F.draw(ctx, s, x, y, size * 1.05, { align }); }
  ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`; ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y); return ctx.measureText(s).width;
}
function wrap(text, size, w, o = {}) {
  const out = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const tryL = line ? line + ' ' + word : word;
      if (!line || F.width(tryL, size, o) <= w) line = tryL; else { out.push(line); line = word; }
    }
    out.push(line);
  }
  return out;
}
/* largest size at which the wrapped text fits w × h */
function fitWrap(text, w, h, o = {}) {
  const lead = o.lead || 1.15;
  let lo = 4, hi = Math.min(h, o.max || 900);
  for (let i = 0; i < 18; i++) {
    const s = (lo + hi) / 2, L = wrap(text, s, w, o);
    const ok = L.length * s * lead <= h && L.every(l => F.width(l, s, o) <= w * 1.001);
    if (ok) lo = s; else hi = s;
  }
  return { size: lo, lines: wrap(text, lo, w, o) };
}
/* builds: item i of n appears during the first 60% of the loop, everything holds, then the loop starts empty again */
const shown = (i, n) => P.motion !== 'build' || still ? 1 : t >= (i / Math.max(1, n)) * .6 ? 1 : 0;
const toggled = () => P.motion === 'toggle' && !still ? t >= .5 : null;
const cycleIx = n => P.motion === 'cycle' && !still ? Math.floor(t * n) % n : -1;

/* the family as a list of styles: the loaded files of one family, or the named instances of a variable font */
function faces() {
  if (FAM.length > 1) return FAM.map(f => ({ font: f, axes: null, name: f.meta.style }));
  if (F.meta.axes.length && F.meta.instances.length > 1) return styleList().map(it => ({ font: F, axes: it.coords, name: it.name }));
  return [{ font: F, axes: null, name: F.meta.style }];
}
/* ---------- axis lanes: every axis runs From → To and back, at 1×, 2× or 3× the loop (0 = held at From) ---------- */
const visAxes = () => { const v = F.meta.axes.filter(a => !a.hidden); return v.length ? v : F.meta.axes; };
const isVar = () => !!(F && F.meta.axes.length && FAM.length <= 1);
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
const ease = u => (1 - Math.cos(u * Math.PI * 2)) / 2;
/* axis values at loop time tt */
function axesAt(tt) {
  const L = lanes(), out = {};
  for (const a of F.meta.axes) { const l = L[a.tag]; out[a.tag] = l.speed ? l.from + (l.to - l.from) * ease(((tt % 1) + 1) % 1 * l.speed) : l.from; }
  return out;
}
const movingLanes = () => { const L = lanes(); return visAxes().filter(a => L[a.tag].speed && Math.abs(L[a.tag].to - L[a.tag].from) > 1e-6); };
const fromAxes = () => Object.fromEntries(Object.entries(lanes()).map(([k, l]) => [k, l.from]));
const toAxes = () => Object.fromEntries(Object.entries(lanes()).map(([k, l]) => [k, l.speed ? l.to : l.from]));
/* the widest state of the loop: text is measured there so sizes and line breaks hold still */
const wideCache = new Map();
function wideAxes() {
  const key = F.id + JSON.stringify(lanes());
  if (wideCache.has(key)) return wideCache.get(key);
  let best = null, bw = -1;
  for (let i = 0; i < 24; i++) { const ax = axesAt(i / 24); const w = F.width('HAMBURGEFONSTIV hamburgefonstiv 0123', 100, { axes: ax }); if (w > bw) { bw = w; best = ax; } }
  F.setAxes(null);
  if (wideCache.size > 50) wideCache.clear();
  wideCache.set(key, best); return best;
}
const fmtV = v => String(Math.round(v));
/* an axis drawn as a slider: track over the whole range, the From → To stretch marked, a knob at the value now */
function slider(a, v, x, y, w, th = LS * .18) {
  const l = lanes()[a.tag], X = u => x + clamp((u - a.min) / (a.max - a.min || 1), 0, 1) * w, r = Math.max(th * 2.6, 4);
  ctx.fillStyle = rgba(P.ink, .3); ctx.fillRect(x, y - th / 2, w, th);
  const x0 = X(Math.min(l.from, l.to)), x1 = X(Math.max(l.from, l.to));
  ctx.fillStyle = P.ink; ctx.fillRect(x0, y - th / 2, x1 - x0, th);
  for (const u of [l.from, l.to]) ctx.fillRect(X(u) - th / 2, y - th * 2.2, th, th * 4.4);
  ctx.beginPath(); ctx.arc(X(v), y, r, 0, Math.PI * 2); ctx.fill();
}
/* the sliders of every moving axis, stacked; returns the height used */
function sliders(x, y, w, gap, th, labelSize) {
  const mv = movingLanes(), cur = F.cur || fromAxes();
  mv.forEach((a, i) => { const yy = y + i * gap; label(a.name || a.tag, x, yy, 'left', P.ink, labelSize); slider(a, cur[a.tag], x, yy + labelSize * .9 + th * 3, w, th); });
  return mv.length * gap;
}

const MN = { axes: 'Axes', build: 'Build', toggle: 'Off / on', cycle: 'Cycle', styles: 'Styles', none: 'Static' };
/* a variable font animates its axes on every post; a family of files steps through its styles */
function motionsFor(k) {
  const own = POSTS[k].motions.filter(x => x !== 'none' && x !== 'axes'), m = [];
  if (isVar()) m.push('axes');
  m.push(...own);
  if (k !== 'styles' && faces().length > 1) m.push('styles');
  return [...new Set(m), 'none'];
}
/* the face a frame is drawn with under Styles / Axes */
function faceAt(tt) {
  const fs = faces();
  if (P.motion === 'styles' && fs.length > 1) return fs[Math.floor(tt * fs.length) % fs.length];
  if (P.motion === 'axes' && isVar()) { const ax = axesAt(tt); return { font: F, axes: ax, name: movingLanes().map(a => a.tag + ' ' + fmtV(ax[a.tag])).join('   ') }; }
  return null;
}

/* a grid of characters, used by Glyph set and Diacritics */
function grid(chars, A, o = {}) {
  const n = chars.length; if (!n) return;
  let best = null;
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols), cw = A.w / cols, ch = A.h / rows, s = Math.min(cw, ch);
    if (!best || s > best.s) best = { cols, rows, cw: s, ch: s, s };
  }
  const { cols, rows } = best, cw = best.s, ch = best.s;
  const gx = A.x + (A.w - cols * cw) / 2, gy = A.y + (A.h - rows * ch) / 2;
  const m = F.m, size = Math.min(cw * .72 / Math.max(.6, maxAdv(chars)), ch * .78 / (m.asc - m.desc));
  const hi = cycleIx(n);
  chars.forEach((c, i) => {
    if (!shown(i, n)) return;
    const x = gx + (i % cols) * cw, y = gy + Math.floor(i / cols) * ch;
    if (i === hi) { ctx.fillStyle = P.acc; ctx.fillRect(x, y, cw, ch); }
    const base = y + ch / 2 + (m.cap * size) / 2;
    ctx.fillStyle = i === hi ? P.bg : P.ink;
    F.draw(ctx, c, x + cw / 2, base, size, { align: 'center' });
  });
  if (P.lines && o.lines !== false) {
    ctx.strokeStyle = rgba(P.ink, .22); ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 0; i <= cols; i++) { const x = Math.round(gx + i * cw) + .5; ctx.moveTo(x, gy); ctx.lineTo(x, gy + Math.ceil(n / cols) * ch); }
    for (let j = 0; j <= rows; j++) { const y = Math.round(gy + j * ch) + .5, last = j === rows ? n % cols || cols : cols; ctx.moveTo(gx, y); ctx.lineTo(gx + (j === rows ? last : cols) * cw, y); }
    ctx.stroke();
  }
}
const maxAdv = chars => Math.max(...chars.map(c => F.width(c, 1)));

/* ---------- posts ---------- */
const POSTS = {
  cover: { name: 'Cover', motions: ['build', 'none'], draw: A => {
    const name = titleText(), words = name.split(/\s+/);
    let best = null;
    for (let n = 1; n <= Math.min(3, words.length); n++) {
      const per = Math.ceil(words.length / n), lines = []; for (let i = 0; i < words.length; i += per) lines.push(words.slice(i, i + per).join(' '));
      const s = F.fit(lines, A.w, A.h * .58, { lead: 1 });
      if (!best || s > best.s) best = { s, lines };
    }
    const s = best.s, m = F.m;
    let y = A.y + m.asc * s * .92, k = 0;
    const total = best.lines.join('').length;
    for (const l of best.lines) {
      const L = F.layout(l, s);
      ctx.fillStyle = P.ink;
      for (const g of L.glyphs) { if (shown(k++, total)) F.glyph(ctx, g.g, A.x + g.x, y - g.y, s); }
      y += s;
    }
    const fl = faces();
    if (fl.length > 1 && P.motion !== 'styles' && P.motion !== 'axes') {
      /* the family's styles in a row, each set in itself */
      let x = A.x, yy = y - s * .25 + s * .3; const ss = clamp(s * .2, LS * 1.1, LS * 2.2);
      fl.forEach((f, i) => {
        const w = f.font.width(f.name, ss, { axes: f.axes || undefined });
        if (x + w > A.x + A.w) { x = A.x; yy += ss * 1.25; }
        if (yy < A.y + A.h - LS * 4.5 && shown(i, fl.length)) { ctx.fillStyle = P.acc; f.font.draw(ctx, f.name, x, yy, ss, { axes: f.axes || undefined }); }
        f.font.setAxes(null); x += w + ss * .6;
      });
    } else if (P.motion === 'axes' && isVar() && movingLanes().length && !still) {
      const yy = Math.min(y - s * .25 + LS * 1.2, A.y + A.h - Math.min(A.w / 4 * .55, A.h * .1) - LS * 4 - movingLanes().length * LS * 2.8);
      sliders(A.x, yy, A.w * .55, LS * 2.8, Math.max(2, LS * .16), LS * .85);
    } else {
      const style = (faceAt(t) || {}).name || F.meta.style;
      if (style && !/^regular$/i.test(style) && !name.includes(style)) {
        /* keep it clear of the facts row at the bottom */
        const ss = Math.min(s * .32, A.h * .075, F.fit([style], A.w, A.h));
        ctx.fillStyle = P.acc; F.draw(ctx, style, A.x, Math.min(y - s * .25 + ss, A.y + A.h - Math.min(A.w / 4 * .55, A.h * .1) - LS * 3.4), ss);
      }
    }
    const facts = [['Glyphs', F.meta.numGlyphs.toLocaleString('en-US')], ['Languages', String(langsOk().length)], ['Features', String([...F.meta.features.keys()].filter(t => !D.REQUIRED.has(t)).length)], faces().length > 1 ? ['Styles', String(faces().length)] : F.meta.axes.length ? ['Axes', String(visAxes().length)] : ['Styles', '1']];
    const cw = A.w / facts.length, fs = Math.min(cw * .55, A.h * .1);
    /* one size for every figure: the widest decides */
    const vs = Math.min(fs, ...facts.map(([, v]) => F.fit([v], cw * .8, fs)));
    facts.forEach(([k2, v], i) => {
      const x = A.x + i * cw, by = A.y + A.h;
      ctx.fillStyle = P.ink; F.draw(ctx, v, x, by - LS * 1.8, vs);
      label(k2, x, by, 'left', rgba(P.ink, .6), LS * .9);
    });
  } },
  set: { name: 'Glyph set', motions: ['none', 'build', 'cycle'], draw: A => grid(setChars(P.set), A) },
  hero: { name: 'Big glyph', motions: ['none', 'cycle'], draw: A => {
    const chars = [...P.hero].filter(c => c.trim() && F.has(c)); if (!chars.length) chars.push(setChars('lower')[0] || setChars('upper')[0] || 'A');
    const c = chars[Math.max(0, cycleIx(chars.length))];
    const m = F.m, adv = F.width(c, 1), u = F.upm, mm = F.meta.metrics;
    const s = Math.min(A.h * .78 / (Math.max(m.asc, m.cap) - m.desc), A.w * .7 / Math.max(.3, adv));
    const base = A.y + A.h * .5 + ((Math.max(m.asc, m.cap) + m.desc) / 2) * s;
    const lines = [['Ascender', mm.asc], ['Cap height', F.capH], ['x-height', F.xH], ['Baseline', 0], ['Descender', mm.desc]].filter(l => l[1] != null);
    ctx.lineWidth = Math.max(1, W / 900);
    for (const [k, v] of lines) {
      const y = Math.round(base - v / u * s) + .5;
      ctx.strokeStyle = v === 0 ? P.ink : rgba(P.ink, .35); ctx.beginPath(); ctx.moveTo(A.x, y); ctx.lineTo(A.x + A.w, y); ctx.stroke();
      label(k, A.x + A.w, y - LS * .45, 'right', v === 0 ? P.ink : rgba(P.ink, .6), LS * .75, 400);
    }
    ctx.fillStyle = P.ink; F.draw(ctx, c, A.x + A.w / 2, base, s, { align: 'center' });
    const cp = c.codePointAt(0), gname = F.meta.glyphName(F.meta.gidOf(c));
    label('U+' + cp.toString(16).toUpperCase().padStart(4, '0') + (gname ? '  ' + gname : ''), A.x, A.y + A.h, 'left', P.ink, LS * .85);
  } },
  ligatures: { name: 'Ligatures', ok: () => ligList().length > 0, motions: ['none', 'build', 'toggle'], draw: A => {
    const L = ligList(), tg = toggled();
    const n = Math.min(L.length, 24);
    let best = null;
    for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), cw = A.w / cols, ch = A.h / rows; const s = Math.min(cw / Math.max(...L.slice(0, n).map(l => F.width(l.s, 1, { feats: { [l.tag]: 0, liga: 0 } }))) * .78, ch * .42); if (!best || s > best.s) best = { cols, rows, cw, ch, s }; }
    const { cols, cw, ch, s } = best, m = F.m;
    L.slice(0, n).forEach((l, i) => {
      if (!shown(i, n)) return;
      const cx = A.x + (i % cols) * cw + cw / 2, cy = A.y + Math.floor(i / cols) * ch;
      const on = tg == null ? true : tg;
      const base = cy + ch * .52 + m.cap * s / 2;
      ctx.fillStyle = on ? P.ink : rgba(P.ink, .45);
      F.draw(ctx, l.s, cx, base, s, { align: 'center', feats: on ? { [l.tag]: 1 } : { [l.tag]: 0, liga: 0, clig: 0, dlig: 0, calt: 0 } });
      if (tg == null) { ctx.fillStyle = rgba(P.ink, .5); const ss = s * .28; F.draw(ctx, [...l.s].join(' '), cx, base - m.desc * s + ss * 1.1, ss, { align: 'center', feats: { liga: 0, clig: 0, dlig: 0, calt: 0 } }); }
      if (l.tag !== 'liga') label(l.tag, cx, cy + ch - LS * .3, 'center', P.acc, LS * .7);
    });
  } },
  feature: { name: 'Feature', ok: () => featList().length > 0, motions: ['none', 'toggle'], draw: A => {
    const list = featList(), f = list.find(x => x.tag === P.feature) || list[0];
    const text = P.sample.trim() && F.has(P.sample.replace(/\s/g, '')) ? P.sample.trim() : f.sample;
    const head = LS * 2.6;
    label(f.tag, A.x, A.y + LS * 1.6, 'left', P.acc, LS * 1.8, 600);
    label(f.name, A.x, A.y + LS * 1.6 + LS * 1.5, 'left', P.ink, LS * .9, 400);
    const B = { x: A.x, y: A.y + head + LS * 1.5, w: A.w, h: A.h - head - LS * 1.5 };
    const tg = toggled(), off = { [f.tag]: 0 }, on = { [f.tag]: 1 };
    if (tg == null) {
      const half = (B.h - LS * 3) / 2;
      const a = fitWrap(text, B.w, half - LS * 1.4, { feats: off, lead: 1.1, max: 420 }), b = fitWrap(text, B.w, half - LS * 1.4, { feats: on, lead: 1.1, max: 420 });
      const s = Math.min(a.size, b.size);
      [[off, 'off', rgba(P.ink, .45), B.y], [on, 'on', P.ink, B.y + half + LS * 3]].forEach(([fe, lab, col, y0]) => {
        label(lab, B.x, y0 + LS * .8, 'left', lab === 'on' ? P.acc : rgba(P.ink, .6), LS * .8);
        const lines = wrap(text, s, B.w, { feats: fe });
        let y = y0 + LS * 1.6 + F.m.asc * s;
        ctx.fillStyle = col; for (const l of lines) { F.draw(ctx, l, B.x, y, s, { feats: fe }); y += s * 1.1; }
      });
    } else {
      const fe = tg ? on : off, r = fitWrap(text, B.w, B.h - LS * 2, { feats: on, lead: 1.1, max: 600 });
      label(tg ? 'on' : 'off', A.x + A.w, A.y + LS * 1.6, 'right', tg ? P.acc : rgba(P.ink, .6), LS * 1.4, 600);
      let y = B.y + LS + F.m.asc * r.size;
      ctx.fillStyle = P.ink; for (const l of wrap(text, r.size, B.w, { feats: on })) { F.draw(ctx, l, B.x, y, r.size, { feats: fe }); y += r.size * 1.1; }
    }
  } },
  diacritics: { name: 'Diacritics', ok: () => diaList().length > 3, motions: ['none', 'build', 'cycle'], draw: A => grid(diaList().slice(0, 240), A) },
  languages: { name: 'Languages', motions: ['none', 'build'], draw: A => {
    const ok = langsOk();
    const head = `${ok.length} language${ok.length === 1 ? '' : 's'}`;
    const hs = Math.min(F.fit([head], A.w, A.h * .2), A.h * .16);
    ctx.fillStyle = P.ink; F.draw(ctx, head, A.x, A.y + F.m.asc * hs, hs);
    const B = { x: A.x, y: A.y + hs * 1.35, w: A.w, h: A.h - hs * 1.35 };
    if (P.langMode === 'pangrams') {
      const rows = ok.filter(([n]) => D.PANGRAMS[n] && F.has(D.PANGRAMS[n])).slice(0, 8);
      const rh = B.h / Math.max(1, rows.length);
      rows.forEach(([n], i) => {
        if (!shown(i, rows.length)) return;
        const y = B.y + i * rh;
        label(n, B.x, y + LS * .9, 'left', rgba(P.ink, .6), LS * .7);
        const s = Math.min(F.fit([D.PANGRAMS[n]], B.w, rh * .55), rh * .5);
        ctx.fillStyle = P.ink; F.draw(ctx, D.PANGRAMS[n], B.x, y + LS * 1.2 + F.m.asc * s, s);
      });
    } else {
      const names = ok.map(l => l[0]).join(', ');
      const r = fitWrap(names, B.w, B.h, { lead: 1.12, max: 160 });
      let y = B.y + F.m.asc * r.size;
      r.lines.forEach((l, i) => { if (shown(i, r.lines.length)) { ctx.fillStyle = i % 2 ? P.ink : P.ink; F.draw(ctx, l, B.x, y, r.size); } y += r.size * 1.12; });
    }
  } },
  text: { name: 'Text', motions: ['none', 'build'], draw: A => {
    const s0 = sampleText();
    if (P.textMode === 'big') {
      const r = fitWrap(s0, A.w, A.h, { lead: 1.05, max: 900 }); let y = A.y + F.m.asc * r.size;
      r.lines.forEach((l, i) => { if (shown(i, r.lines.length)) { ctx.fillStyle = P.ink; F.draw(ctx, l, A.x, y, r.size); } y += r.size * 1.05; });
    } else if (P.textMode === 'paragraph') {
      const scr = ['Latin', 'Cyrillic', 'Greek'].find(k => F.has(D.COPY[k].replace(/[\s0-9.,]/g, ''))) || 'Latin';
      const body = D.COPY[scr];
      const t1 = fitWrap(s0, A.w, A.h * .38, { lead: 1.05, max: 300 });
      let y = A.y + F.m.asc * t1.size;
      t1.lines.forEach(l => { ctx.fillStyle = P.ink; F.draw(ctx, l, A.x, y, t1.size); y += t1.size * 1.05; });
      const by = A.y + A.h * .45, cols = W > H ? 3 : 2, gap = A.w * .05, cw = (A.w - gap * (cols - 1)) / cols;
      const bs = clamp(W / 52, 16, 26);
      const lines = wrap(body + ' ' + body, bs, cw); const per = Math.floor((A.h * .55) / (bs * 1.4));
      for (let c = 0; c < cols; c++) lines.slice(c * per, (c + 1) * per).forEach((l, i) => { if (shown(c * per + i, per * cols)) { ctx.fillStyle = P.ink; F.draw(ctx, l, A.x + c * (cw + gap), by + F.m.asc * bs + i * bs * 1.4, bs); } });
    } else {
      const steps = [1, .72, .52, .38, .28, .2, .145, .105, .08];
      /* each line keeps as many whole words as fit at its size; the first line is at least one word wide */
      const first = s0.split(/\s+/)[0];
      const s1 = Math.min(F.fit([first], A.w, A.h), A.h / steps.reduce((a, b) => a + b * 1.15, 0));
      const words = s0.split(/\s+/);
      let y = A.y;
      steps.forEach((k, i) => {
        const s = s1 * k; y += s * 1.15;
        let line = words[0];
        for (let j = 1; j < words.length; j++) { const tr = line + ' ' + words[j]; if (F.width(tr, s) > A.w) break; line = tr; }
        if (shown(i, steps.length)) { ctx.fillStyle = P.ink; F.draw(ctx, line, A.x, y - s * .2, s); }
      });
    }
  } },
  figures: { name: 'Figures', ok: () => F.has('0123456789'), motions: ['none', 'build', 'cycle'], draw: A => {
    /* no figure features: the ten digits large, as a grid */
    if (figRows().length === 1) return grid([...'0123456789'], A);
    const rows = figRows().slice(0, 7), rh = A.h / rows.length, lw = A.w * .24;
    const s = Math.min(...rows.map(([, tag, s0]) => F.fit([s0], A.w - lw, rh * .72, { feats: tag ? { [tag]: 1 } : undefined })));
    rows.forEach(([name, tag, s0], i) => {
      if (!shown(i, rows.length)) return;
      const y = A.y + i * rh + rh / 2 + F.m.cap * s / 2;
      label(name, A.x, y, 'left', rgba(P.ink, .65), LS * .8);
      if (tag) label(tag, A.x, y + LS * 1.1, 'left', P.acc, LS * .7);
      ctx.fillStyle = P.ink; F.draw(ctx, s0, A.x + lw, y, s, { feats: tag ? { [tag]: 1 } : undefined });
      if (i) { ctx.fillStyle = rgba(P.ink, .2); ctx.fillRect(A.x, A.y + i * rh, A.w, 1); }
    });
  } },
  /* ---------- variable posts: the axes are the subject ---------- */
  vword: { name: 'Axis', ok: isVar, motions: ['axes', 'none'], draw: A => {
    const word = titleText(), mv = movingLanes().slice(0, 3), cur = F.cur || fromAxes();
    const nh = mv.length ? Math.min(A.h * .12, A.h * .36 / mv.length) : 0, top = { x: A.x, y: A.y, w: A.w, h: A.h - nh * mv.length - (mv.length ? LS * 2 : 0) };
    let s = F.fit([word], A.w, top.h * .9);
    if (P.bleed) s *= 1.18;
    const m = F.m;
    ctx.fillStyle = P.ink; F.draw(ctx, word, W / 2, top.y + top.h / 2 + m.cap * s / 2, s, { align: 'center' });
    /* sliders, not running numbers: the knob is the value */
    const cur2 = F.cur || fromAxes();
    mv.forEach((a, i) => {
      const yy = A.y + A.h - (mv.length - i) * nh + nh * .35;
      label(a.name || a.tag, A.x, yy, 'left', P.ink, LS * 1.1);
      label(a.tag, A.x + A.w, yy, 'right', rgba(P.ink, .65), LS * .9, 400);
      slider(a, cur2[a.tag], A.x + LS * .6, yy + nh * .38, A.w - LS * 1.2, Math.max(2, LS * .22));
    });
  } },
  voverlay: { name: 'Extremes', ok: isVar, motions: ['axes', 'none'], draw: A => {
    const word = (P.short || '').trim() && F.has(P.short.replace(/\s/g, '')) ? P.short.trim() : (F.has('Aa') ? 'Aa' : F.family.slice(0, 2));
    const cur = F.cur || fromAxes(), a0 = fromAxes(), a1 = toAxes();
    const s = Math.min(F.fit([word], A.w * .96, A.h * .62), A.h * .55), m = F.m, by = A.y + A.h / 2 + m.cap * s / 2;
    ctx.lineWidth = Math.max(1.5, W / 520); ctx.strokeStyle = P.ink; ctx.lineJoin = 'round';
    const outline = ax => {
      F.setAxes(ax); const L = F.layout(word, s), x0 = W / 2 - L.width / 2, k = s / F.upm;
      for (const g of L.glyphs) { ctx.save(); ctx.translate(x0 + g.x, by - g.y); ctx.scale(k, -k); ctx.lineWidth = ctx.lineWidth / k; ctx.stroke(F.path(g.g)); ctx.restore(); }
    };
    outline(a0); outline(a1);
    F.setAxes(cur); ctx.fillStyle = P.ink; F.draw(ctx, word, W / 2, by, s, { align: 'center' });
    const desc = ax => movingLanes().map(a => a.tag + ' ' + fmtV(ax[a.tag])).join('  ') || 'Set an axis moving';
    /* two lines, so long axis lists never collide */
    label('From  ' + desc(a0), A.x, A.y + A.h - LS * 1.5, 'left', P.ink, LS * .85);
    label('To  ' + desc(a1), A.x, A.y + A.h, 'left', P.ink, LS * .85);
  } },
  vrows: { name: 'Wave', ok: isVar, motions: ['axes', 'none'], draw: A => {
    const word = titleText(), n = clamp(P.rows | 0, 3, 16), rh = A.h / n, m = F.m;
    const s = Math.min(F.fit([word], A.w, rh * .95), rh * .95 / Math.max(.5, m.cap + .02));
    const tt = still ? 0 : t;
    for (let i = 0; i < n; i++) {
      F.setAxes(axesAt(tt - i / n * .5));
      ctx.fillStyle = P.ink; F.draw(ctx, word, W / 2, A.y + i * rh + rh / 2 + m.cap * s / 2, s, { align: 'center' });
    }
  } },
  styles: { name: 'Styles', ok: () => faces().length > 1, motions: ['build', 'cycle', 'none'], draw: A => {
    let fs = faces();
    const word = titleText();
    const ci = cycleIx(fs.length);
    const draw = (f, text, x, y, s, o = {}) => { ctx.fillStyle = P.ink; f.font.draw(ctx, text, x, y, s, { ...o, axes: f.axes || undefined }); f.font.setAxes(null); };
    const fit = (f, l, w, h) => { const v = f.font.fit([l], w, h, { axes: f.axes || undefined }); f.font.setAxes(null); return v; };
    if (ci >= 0) {
      const f = fs[ci], s = Math.min(fit(f, word, A.w, A.h * .5), A.h * .4);
      draw(f, word, A.x + A.w / 2, A.y + A.h / 2 + f.font.m.cap * s / 2, s, { align: 'center' });
      label(f.name, A.x, A.y + A.h, 'left', P.acc, LS);
      label(`${ci + 1} / ${fs.length}`, A.x + A.w, A.y + A.h, 'right', rgba(P.ink, .6), LS * .85);
      return;
    }
    /* every style is shown: long lists go into columns, top to bottom */
    const max = Math.max(3, Math.floor(A.h / (LS * 2.2)));
    let cols = 1; while (Math.ceil(fs.length / cols) > max && cols < 4) cols++;
    if (fs.length > max * cols) { const n = max * cols, step = (fs.length - 1) / (n - 1); fs = Array.from({ length: n }, (_, i) => fs[Math.round(i * step)]); }
    const rows = Math.ceil(fs.length / cols), gap = cols > 1 ? A.w * .04 : 0, cw = (A.w - gap * (cols - 1)) / cols, rh = A.h / Math.max(rows, 3);
    const s = Math.min(...fs.map(f => fit(f, f.name, cw, rh * .8)), rh * .78);
    fs.forEach((f, i) => { const c = Math.floor(i / rows), r = i % rows; if (shown(i, fs.length)) draw(f, f.name, A.x + c * (cw + gap), A.y + r * rh + rh / 2 + f.font.m.cap * s / 2, s); });
  } },
};
/* every named instance, grouped by the other axes (width, slant…) with weight rising inside each group */
function styleList() {
  const axes = F.meta.axes, seen = new Set();
  const all = F.meta.instances.filter(it => !seen.has(it.name) && seen.add(it.name));
  const order = [...axes.map(a => a.tag).filter(t => t !== 'wght'), 'wght'];
  const def = Object.fromEntries(axes.map(a => [a.tag, a.def]));
  const v = (it, t) => it.coords[t] != null ? it.coords[t] : def[t];
  return all.sort((a, b) => { for (const t of order) { const d = v(a, t) - v(b, t); if (Math.abs(d) > 1e-3) return d; } return 0; });
}
const VPOSTS = new Set(['vword', 'voverlay', 'vrows']);
const ORDER = ['cover', 'vword', 'voverlay', 'vrows', 'styles', 'set', 'hero', 'ligatures', 'feature', 'diacritics', 'languages', 'text', 'figures'];
const postsOk = () => ORDER.filter(k => POSTS[k] && (!POSTS[k].ok || POSTS[k].ok()));

/* ---------- render one frame ---------- */
function render(tt = t, pg = null, scale = 1, only = null, isStill = false) {
  if (!F) return;
  if (P.view === 'all' && only == null && !exporting) return drawAll();
  const [w, h] = FORMATS[P.fmt]; W = w; H = h; t = tt; page = pg; still = isStill;
  if (cv.width !== W * scale || cv.height !== H * scale) { cv.width = W * scale; cv.height = H * scale; }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
  const mn = Math.min(W, H), m = Math.round(mn * .06);
  LS = Math.round(mn * .021);
  let A = { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
  const post = only || (POSTS[P.post] && (!POSTS[P.post].ok || POSTS[P.post].ok()) ? P.post : 'cover');
  /* Styles / Morph: the whole post is drawn in the style of this moment */
  const main = F, keepMotion = P.motion;
  if (!motionsFor(post).includes(P.motion)) P.motion = 'none';
  const fc = still ? null : faceAt(tt);
  if (fc) { F = fc.font; if (fc.axes) F.setAxes(fc.axes); } else if (isVar()) F.setAxes(fromAxes());
  if (isVar() && P.motion === 'axes' && !still) { const keep = F.cur; F.measureAxes = wideAxes(); F.setAxes(keep); }
  if (P.frame) {
    label(F.family, m, m + LS, 'left', P.ink, LS);
    const mvH = P.motion === 'axes' && fc && !VPOSTS.has(post) && post !== 'cover' ? movingLanes() : [];
    if (mvH.length) {
      /* compact sliders instead of numbers, right to left */
      const sw = Math.min(W * .14, (W * .5) / mvH.length - LS * 3);
      mvH.forEach((a, i) => { const x = W - m - (mvH.length - i) * (sw + LS * 3.2) + LS * 3.2; label(a.tag, x - LS * .6, m + LS, 'right', P.ink, LS * .9); slider(a, fc.axes[a.tag], x, m + LS * .62, sw, Math.max(1.5, LS * .12)); });
    } else label(P.motion === 'styles' && fc && fc.name ? fc.name : POSTS[post].name, W - m, m + LS, 'right', P.ink, LS);
    const cap = P.caption.trim() || [F.meta.names[9], F.meta.names[8]].filter(Boolean)[0] || '';
    label(cap.length > 60 ? cap.slice(0, 58) + '…' : cap, m, H - m, 'left', rgba(P.ink, .65), LS * .9, 400);
    if (pg) label(pg, W - m, H - m, 'right', rgba(P.ink, .65), LS * .9, 400);
    A = { x: m, y: m + LS * 3.2, w: W - 2 * m, h: H - 2 * m - LS * 6.2 };
  }
  if (isVar()) F.setAxes(fc && fc.axes ? fc.axes : fromAxes());
  ctx.save();
  try { POSTS[post].draw(A); } catch (e) { console.error(e); }
  P.motion = keepMotion;
  ctx.restore();
  F.measureAxes = null; F.setAxes(null); F = main; F.measureAxes = null; F.setAxes(null);
  page = null; still = false;
}

/* ---------- loop ---------- */
let t0 = performance.now(), lastAll = 0;
function frame(now) {
  /* All posts stand still; only the card under the pointer plays */
  if (F && P.motion !== 'none' && playing && P.view === 'all' && hot && now - lastAll > 33) { lastAll = now; t = ((now - t0) / 1000 / P.loop) % 1; drawAll(true, hot); }
  if (F && P.motion !== 'none' && playing && P.view !== 'all') {
    t = ((now - t0) / 1000 / P.loop) % 1;
    render(t);
    $('#scrub').value = t; $('#time').textContent = (t * P.loop).toFixed(1) + ' s';
  }
  if (F && playing) moveLaneDots();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
$('#play').onclick = () => { playing = !playing; $('#play').textContent = playing ? 'Pause' : 'Play'; t0 = performance.now() - t * P.loop * 1000; };
$('#scrub').oninput = e => { playing = false; $('#play').textContent = 'Play'; t = +e.target.value; render(t); moveLaneDots(); $('#time').textContent = (t * P.loop).toFixed(1) + ' s'; };
const staticT = () => P.motion === 'toggle' ? .75 : P.motion === 'build' ? .9 : t;

/* ---------- panel ---------- */
function buildPanel() {
  const ui = panel($('#panel'), rebuild => { save(); if (rebuild) buildPanel(); $('#transport').hidden = P.motion === 'none'; if (P.motion === 'none' || !playing) render(P.motion === 'none' ? 0 : t); });
  if (!F) return;
  /* groups for rare actions start closed; whatever the user opens or closes stays that way */
  const grp = ui.group.bind(ui);
  ui.group = (title, o = {}) => {
    const body = grp(title, { ...o, open: !(P.shut || []).includes(title) });
    body.parentElement.querySelector('.gh').addEventListener('click', () => { const sh = new Set(P.shut || []); sh.has(title) ? sh.delete(title) : sh.add(title); P.shut = [...sh]; save(); });
    return body;
  };
  const post = POSTS[P.post] && (!POSTS[P.post].ok || POSTS[P.post].ok()) ? P.post : 'cover';
  if (post !== P.post) P.post = post;
  let g = ui.group('Text');
  if (FAM.length > 1) ui.select(g, 'Style', FAM.map(f => [f.id, f.meta.style]), () => F.id, v => SH.use(v));
  ui.text(g, 'Title', () => P.title, v => P.title = v, 1, F.family);
  ui.text(g, 'Caption', () => P.caption, v => P.caption = v, 1, F.meta.names[9] || F.meta.names[8] || 'Designer, foundry, year');
  ui.text(g, 'Sample text', () => P.sample, v => P.sample = v, 3, pangram());
  ui.seg(g, 'Labels', [['neutral', 'Neutral'], ['font', 'In the font']], () => P.labels, v => P.labels = v);
  ui.check(g, 'Header and footer', () => P.frame, v => P.frame = v);

  if (isVar()) {
    g = ui.group('Axes', { tag: movingLanes().map(a => a.tag).join(' ') || 'Still', dice: () => { randLanes(); save(); buildPanel(); render(staticT()); } });
    axisLanes(g);
  }

  g = ui.group('Post', { tag: POSTS[post].name, dice: () => { randPost(); buildPanel(); render(staticT()); } });
  ui.select(g, '', postsOk().map(k => [k, POSTS[k].name]), () => P.post, v => { P.post = v; if (!motionsFor(v).includes(P.motion)) P.motion = motionsFor(v)[0]; }, true);
  if (post === 'set') { ui.select(g, 'Set', setsAvail().map(k => [k, SETS[k][0]]), () => P.set, v => P.set = v); ui.check(g, 'Grid lines', () => P.lines, v => P.lines = v); }
  if (post === 'diacritics') { ui.seg(g, 'Case', [['lower', 'Lower'], ['upper', 'Upper'], ['both', 'Both']], () => P.diaCase, v => P.diaCase = v); ui.check(g, 'Grid lines', () => P.lines, v => P.lines = v); }
  if (post === 'hero') { ui.text(g, 'Characters', () => P.hero, v => P.hero = v, 1, 'aRg&'); ui.note(g, 'Cycle motion steps through them.'); }
  if (post === 'feature') ui.select(g, 'Feature', featList().map(f => [f.tag, f.tag + ' · ' + f.name]), () => P.feature, v => P.feature = v);
  if (post === 'languages') ui.seg(g, 'Show', [['names', 'Names'], ['pangrams', 'Pangrams']], () => P.langMode, v => P.langMode = v);
  if (post === 'vword') ui.check(g, 'Crop by the edges', () => P.bleed, v => P.bleed = v);
  if (post === 'voverlay') ui.text(g, 'Letters', () => P.short, v => P.short = v, 1, 'Aa');
  if (post === 'vrows') ui.range(g, 'Rows', () => P.rows, v => P.rows = v, 3, 16, 1);
  if (post === 'text') ui.seg(g, 'Layout', [['waterfall', 'Waterfall'], ['paragraph', 'Paragraph'], ['big', 'Big']], () => P.textMode, v => P.textMode = v);

  if (!motionsFor(post).includes(P.motion)) P.motion = motionsFor(post)[0];
  g = ui.group('Motion', { tag: MN[P.motion] });
  ui.seg(g, '', motionsFor(post).map(m => [m, MN[m]]), () => P.motion, v => { P.motion = v; t0 = performance.now(); playing = true; }, true);
  if (P.motion !== 'none') ui.range(g, 'Loop length, s', () => P.loop, v => P.loop = v, 2, 12, .5);

  g = ui.group('Color', { tag: PAIRS[P.pal] ? PAIRS[P.pal][0] : 'Custom', dice: () => { randColor(); buildPanel(); render(staticT()); } });
  g.insertAdjacentHTML('beforeend', `<div class="pairs">${PAIRS.map((p, i) => `<button class="pair${i === P.pal ? ' on' : ''}" data-p="${i}" style="--a:${p[1]};--b:${p[2]}" title="${p[0]}" aria-label="${p[0]}"></button>`).join('')}</div>`);
  g.querySelectorAll('.pair').forEach(b => b.onclick = () => { setPal(+b.dataset.p); save(); buildPanel(); render(staticT()); });
  ui.colors(g, [['Ground', () => P.bg, v => { P.bg = v; P.pal = -1; }], ['Ink', () => P.ink, v => { P.ink = P.acc = v; P.pal = -1; }]]);
  ui.button(g, 'Swap ground and ink', () => { [P.bg, P.ink] = [P.ink, P.bg]; P.acc = P.ink; const i = PAIRS.findIndex(p => p[1] === P.bg && p[2] === P.ink); P.pal = i; save(); buildPanel(); render(staticT()); });

  g = ui.group('Format & Export');
  ui.seg(g, 'Format', Object.keys(FORMATS).map(k => [k, k]), () => P.fmt, v => P.fmt = v);
  ui.seg(g, 'Size', [['1', '1×'], ['2', '2×']], () => String(P.scale), v => P.scale = +v);
  const [fw, fh] = FORMATS[P.fmt];
  ui.note(g, `${fw * P.scale} × ${fh * P.scale} px${P.motion !== 'none' ? `, ${P.loop} s loop` : ''}`);
  ui.button(g, 'Save PNG', exportPNG, 'pri');
  if (P.motion !== 'none') ui.button(g, 'Save MP4', exportMP4);
  g.insertAdjacentHTML('beforeend', '<label style="display:block;margin:16px 0 6px;font-weight:600">Carousel</label>');
  const ok = postsOk();
  g.insertAdjacentHTML('beforeend', `<ul class="slides">${ok.map(k => `<li><input type="checkbox" id="sl-${k}" data-k="${k}"${P.slides.includes(k) ? ' checked' : ''}><span><label for="sl-${k}">${POSTS[k].name}</label></span></li>`).join('')}</ul>`);
  g.querySelectorAll('.slides input').forEach(el => el.onchange = () => { const k = el.dataset.k; P.slides = el.checked ? [...P.slides, k].sort((a, b) => ok.indexOf(a) - ok.indexOf(b)) : P.slides.filter(x => x !== k); save(); });
  ui.check(g, 'Swap colours on every other slide', () => P.alt, v => { P.alt = v; if (P.view === 'all') drawAll(); });
  ui.note(g, 'Each slide uses its own options from the Post group, with today’s colours and format. Page numbers go in the footer.');
  ui.button(g, 'Save carousel (ZIP)', () => exportCarousel(false));
  ui.button(g, 'Save carousel as video (ZIP)', () => exportCarousel(true));
  ui.note(g, 'Video: every moving slide is an MP4 loop, a static one stays PNG.');
  $('#transport').hidden = P.motion === 'none';
  /* a static post has no video */
  const mp = $('#bMP4'); if (mp) { mp.disabled = P.motion === 'none'; mp.title = P.motion === 'none' ? 'Static post: pick a motion for video' : 'Video of the selected post, one loop'; }
}
function setPal(i) { const p = PAIRS[i]; P.pal = i; P.bg = p[1]; P.ink = P.acc = p[2]; }

/* one lane per axis: drag From (filled) and To (hollow) along the axis range; the dot is the value right now */
function axisLanes(host) {
  const L = lanes(), named = styleList();
  if (named.length) {
    const opts = [['', 'Named style…'], ...named.map((it, i) => [String(i), it.name])];
    host.insertAdjacentHTML('beforeend', `<div class="lane-presets"><label>From <select data-ps="from">${opts.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></label><label>To <select data-ps="to">${opts.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></label></div>`);
    host.querySelectorAll('[data-ps]').forEach(sel => sel.onchange = () => {
      if (sel.value === '') return; const it = named[+sel.value], end = sel.dataset.ps;
      for (const a of F.meta.axes) { const v = it.coords[a.tag] ?? a.def, l = lanes()[a.tag]; const o = { [end]: v }; if (end === 'to' && Math.abs(v - l.from) > 1e-6 && !l.speed) o.speed = 1; setLane(a.tag, o); }
      save(); buildPanel(); render(staticT());
    });
  }
  for (const a of visAxes()) {
    const l = L[a.tag], pc = v => ((v - a.min) / (a.max - a.min || 1) * 100) + '%';
    host.insertAdjacentHTML('beforeend', `<div class="lane${l.speed ? '' : ' held'}" data-tag="${a.tag}">
      <div class="lh"><span>${esc(a.name || a.tag)} <small>${a.tag}</small></span><span class="lv">${l.speed ? fmtV(l.from) + ' → ' + fmtV(l.to) : fmtV(l.from)}</span></div>
      <div class="lrow"><div class="ltrack" data-min="${a.min}" data-max="${a.max}"><b style="left:${pc(Math.min(l.from, l.to))};right:calc(100% - ${pc(Math.max(l.from, l.to))})"></b><i class="k from" tabindex="0" role="slider" aria-label="${esc(a.name || a.tag)} from" aria-valuemin="${a.min}" aria-valuemax="${a.max}" aria-valuenow="${l.from}" style="left:${pc(l.from)}"></i><i class="k to" tabindex="0" role="slider" aria-label="${esc(a.name || a.tag)} to" aria-valuemin="${a.min}" aria-valuemax="${a.max}" aria-valuenow="${l.to}" style="left:${pc(l.to)}"></i><u class="now"></u></div>
      <div class="spd" role="group" aria-label="Speed">${[[0, 'Off'], [1, '1×'], [2, '2×'], [3, '3×']].map(([v, n]) => `<button data-s="${v}" class="${l.speed === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    </div>`);
    const el = host.lastElementChild, tr = el.querySelector('.ltrack');
    const valAt = x => { const r = tr.getBoundingClientRect(); let v = a.min + clamp((x - r.left) / r.width, 0, 1) * (a.max - a.min); return a.max - a.min > 20 ? Math.round(v) : Math.round(v * 100) / 100; };
    const apply = (end, v) => { setLane(a.tag, { [end]: v }); const l2 = lanes()[a.tag]; el.querySelector('.k.' + end).style.left = pc(v); el.querySelector('.k.' + end).setAttribute('aria-valuenow', v); const b = el.querySelector('b'); b.style.left = pc(Math.min(l2.from, l2.to)); b.style.right = `calc(100% - ${pc(Math.max(l2.from, l2.to))})`; el.querySelector('.lv').textContent = l2.speed ? fmtV(l2.from) + ' → ' + fmtV(l2.to) : fmtV(l2.from); save(); if (!playing || P.motion !== 'axes') render(staticT()); };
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
      setLane(a.tag, o); if (sp && P.motion !== 'axes') P.motion = 'axes';
      save(); buildPanel(); render(staticT());
    });
  }
}
/* the dots follow the loop */
function moveLaneDots() {
  if (!isVar()) return;
  const ax = axesAt(P.motion === 'axes' ? t : 0);
  document.querySelectorAll('.lane').forEach(el => { const a = F.meta.axes.find(x => x.tag === el.dataset.tag); if (a) el.querySelector('.now').style.left = ((ax[a.tag] - a.min) / (a.max - a.min || 1) * 100) + '%'; });
}

/* ---------- random ---------- */
function randPost() {
  P.post = pick(postsOk());
  const po = POSTS[P.post];
  const ms = motionsFor(P.post).filter(m => m !== 'none'); P.motion = Math.random() < .1 || !ms.length ? 'none' : pick(ms);
  if (P.post === 'set') P.set = pick(setsAvail());
  if (P.post === 'feature') { const l = featList(); if (l.length) P.feature = pick(l).tag; }
  P.diaCase = pick(['lower', 'upper', 'both']); P.langMode = pick(['names', 'pangrams']); P.textMode = pick(['waterfall', 'paragraph', 'big']);
  P.lines = Math.random() < .6;
  if (isVar()) randLanes();
  P.bleed = Math.random() < .35; P.rows = pick([5, 6, 8, 10, 12]);
}
function randColor() { setPal(Math.floor(Math.random() * PAIRS.length)); }
/* every visible axis moving over its whole range, at 1× or 2× (3× is left for the user to set by hand) */
function randLanes() {
  const on = visAxes();
  const L = {};
  for (const a of F.meta.axes) {
    const mv = on.includes(a);
    /* a moving axis always runs its whole range, so the post shows everything the font can do */
    let f = a.min, to = a.max;
    if (Math.random() < .5) [f, to] = [to, f];
    L[a.tag] = mv ? { from: f, to, speed: pick([1, 2]) } : { from: a.def, to: a.def, speed: 0 };
  }
  P.lanes = P.lanes || {}; P.lanes[F.id] = L;
}
function randAll() { randPost(); randColor(); P.labels = Math.random() < .7 ? 'neutral' : 'font'; save(); buildPanel(); t0 = performance.now(); render(staticT()); toast(POSTS[P.post].name + ', ' + (PAIRS[P.pal] || ['Custom'])[0]); }

/* ---------- export ---------- */
const fname = (ext, extra = '') => `${(F.family || 'font').replace(/[^\w-]+/g, '-').toLowerCase()}-${P.post}${extra}-${FORMATS[P.fmt].join('x')}.${ext}`;
async function exportPNG() {
  exporting = true;
  render(P.motion === 'none' ? 0 : staticT(), null, P.scale);
  const b = await canvasBlob(cv); exporting = false;
  download(b, fname('png'));
  render(staticT());
}
async function exportMP4() {
  const busy = document.createElement('div'); busy.className = 'busy'; busy.textContent = 'Encoding video…'; document.body.appendChild(busy);
  const was = playing; playing = false; exporting = true;
  try {
    render(0, null, P.scale);
    const blob = await recordMP4(cv, x => render(x, null, P.scale), P.loop, 30, p => busy.textContent = `Encoding video… ${Math.round(p * 100)}%`);
    download(blob, fname('mp4'));
  } catch (e) { toast(e.message); }
  busy.remove(); playing = was; exporting = false; render(t);
}
/* video: each slide keeps the current motion when it has it, else its own first one; a slide with no motion stays a PNG */
async function exportCarousel(video) {
  const ok = postsOk(), list = P.slides.filter(k => ok.includes(k));
  if (!list.length) return toast('Tick at least one slide.');
  const keep = { post: P.post, motion: P.motion, bg: P.bg, ink: P.ink, acc: P.acc }, files = [], was = playing;
  let busy = null;
  if (video) { busy = document.createElement('div'); busy.className = 'busy'; document.body.appendChild(busy); playing = false; }
  exporting = true;
  try {
    for (let i = 0; i < list.length; i++) {
      const k = list[i], pg = `${String(i + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}`, base = `${String(i + 1).padStart(2, '0')}-${k}`;
      P.post = k; P.bg = keep.bg; P.ink = keep.ink; P.acc = keep.acc;
      if (P.alt && i % 2) { [P.bg, P.ink] = [P.ink, P.bg]; P.acc = P.ink; }
      const ms = motionsFor(k);
      P.motion = video ? (ms.includes(keep.motion) && keep.motion !== 'none' ? keep.motion : ms[0]) : 'none';
      if (video && P.motion !== 'none') {
        const say = p => busy.textContent = `Encoding slide ${i + 1} of ${list.length}… ${Math.round(p * 100)}%`; say(0);
        render(0, pg, P.scale); /* size the canvas before the encoder reads it */
        files.push({ name: base + '.mp4', blob: await recordMP4(cv, x => render(x, pg, P.scale), P.loop, 30, say) });
      } else {
        render(0, pg, P.scale);
        files.push({ name: base + '.png', blob: await canvasBlob(cv) });
      }
    }
  } catch (e) { toast(e.message); files.length = 0; }
  Object.assign(P, keep); exporting = false; playing = was; if (busy) busy.remove(); render(staticT());
  if (!files.length) return;
  download(await zip(files), fname('zip', video ? '-carousel-video' : '-carousel'));
  const nv = files.filter(f => f.name.endsWith('.mp4')).length;
  toast(video ? `${nv} videos, ${files.length - nv} stills saved` : `${files.length} slides saved`);
}

/* ---------- all posts at once ---------- */
/* every post the font allows, static, in the current colours and format; click picks one for the panel, double-click opens it */
function setView(v) {
  P.view = v; save();
  $('#bView').firstChild.textContent = v === 'all' ? 'One post' : 'All posts';
  $('#all').hidden = v !== 'all'; document.querySelector('.view').hidden = v === 'all';
  $('#transport').hidden = v === 'all' || P.motion === 'none';
  hot = null;
  if (v === 'all') drawAll(); else { t0 = performance.now(); render(staticT()); }
}
/* ← → step through the posts, in both views */
function stepPost(d) {
  const ok = postsOk(), i = ok.indexOf(P.post);
  P.post = ok[(i + d + ok.length) % ok.length];
  if (!motionsFor(P.post).includes(P.motion)) P.motion = motionsFor(P.post)[0];
  save(); buildPanel(); t0 = performance.now();
  $('#transport').hidden = P.view === 'all' || P.motion === 'none';
  if (P.view === 'all') { drawAll(); const c = document.querySelector(`.card[data-k="${P.post}"]`); c && c.scrollIntoView({ block: 'nearest' }); } else render(staticT());
}
let allQ = 0, hot = null;
/* the moment a still card shows: built (Build), on (Off / on), a third into the loop for the rest */
const cardT = () => P.motion === 'toggle' ? .75 : P.motion === 'build' ? .9 : .3;
/* live: draw now (else on the next frame, replacing a pending redraw); only: one card; rest: at its still moment */
function drawAll(live = false, only = null, rest = false) {
  /* while a file is saved the cards must not redraw: they would shrink the canvas the encoder reads */
  if (exporting) return;
  if (!live) cancelAnimationFrame(allQ);
  const go = () => {
    if (!F || exporting) return;
    const host = $('#all'), ok = postsOk(), slides = P.slides.filter(k => ok.includes(k));
    if (host.dataset.keys !== ok.join() + P.fmt) {
      host.dataset.keys = ok.join() + P.fmt;
      only = null; rest = true; /* new cards are blank: draw them all, at their still */
      host.innerHTML = ok.map(k => `<figure class="card" data-k="${k}"><button class="thumb" aria-label="${POSTS[k].name}"><canvas></canvas></button><figcaption><span>${POSTS[k].name}</span><label><input type="checkbox" data-sl="${k}"> In carousel</label></figcaption></figure>`).join('');
    }
    const keepT = t;
    host.querySelectorAll('.card').forEach(card => {
      const k = card.dataset.k, i = slides.indexOf(k);
      if (only && k !== only) return;
      const c = card.querySelector('canvas'), [fw, fh] = FORMATS[P.fmt], tw = 480, th = Math.round(tw * fh / fw);
      const anim = motionsFor(k).includes(P.motion) && P.motion !== 'none';
      if (live && !anim && c.width === tw && c.height === th) return;
      /* the carousel's every other slide in inverse, as it will be saved */
      const inv = P.alt && i % 2 === 1; if (inv) { [P.bg, P.ink] = [P.ink, P.bg]; P.acc = P.ink; }
      render(anim ? (live && !rest ? t : cardT()) : .9, i >= 0 ? `${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}` : '', tw / fw, k, !anim);
      if (inv) { [P.bg, P.ink] = [P.ink, P.bg]; P.acc = P.ink; }
      if (c.width !== tw || c.height !== th) { c.width = tw; c.height = th; }
      c.getContext('2d').drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, tw, th);
      card.classList.toggle('on', k === P.post);
      card.querySelector('[data-sl]').checked = i >= 0;
    });
    t = keepT;
  };
  if (live) go(); else allQ = requestAnimationFrame(go);
}
/* hover plays a card from its still moment on; leaving puts it back */
$('#all').addEventListener('pointerover', e => { const card = e.target.closest('.card'); const k = card ? card.dataset.k : null; if (k === hot) return; const was = hot; hot = k; if (was) drawAll(true, was, true); if (k) t0 = performance.now() - cardT() * P.loop * 1000; });
$('#all').addEventListener('pointerleave', () => { const was = hot; hot = null; if (was) drawAll(true, was, true); });
$('#all').addEventListener('click', e => {
  const sl = e.target.closest('[data-sl]');
  if (sl) { const ok = postsOk(), k = sl.dataset.sl; P.slides = sl.checked ? [...new Set([...P.slides, k])].sort((a, b) => ok.indexOf(a) - ok.indexOf(b)) : P.slides.filter(x => x !== k); save(); buildPanel(); drawAll(); return; }
  const card = e.target.closest('.card'); if (!card || e.target.closest('label')) return;
  if (P.post !== card.dataset.k) { P.post = card.dataset.k; if (!motionsFor(P.post).includes(P.motion)) P.motion = motionsFor(P.post)[0]; save(); buildPanel(); drawAll(); }
});
$('#all').addEventListener('dblclick', e => { if (e.target.closest('.thumb')) setView('one'); });

/* ---------- start ---------- */
const S = SH = shell({
  tool: 'specimen',
  buttons: [{ label: P.view === 'all' ? 'One post' : 'All posts', key: 'A', id: 'bView', run: () => setView(P.view === 'all' ? 'one' : 'all') }, { label: 'Random', key: 'R', run: randAll }, { label: 'PNG', run: () => F && exportPNG() }, { label: 'MP4', id: 'bMP4', title: 'Video of the selected post, one loop', run: () => F && P.motion !== 'none' && exportMP4() }],
  onFont: (f, fam) => {
    F = f; FAM = fam || []; $('#empty').hidden = !!f;
    if (!f) { buildPanel(); return; }
    if (isVar()) P.motion = 'axes'; /* a variable font opens with its axes moving */
    else if (FAM.length > 1 && !['styles', 'cycle'].includes(P.motion)) P.motion = 'styles'; /* a family of files steps through its styles */
    document.fonts.load(`500 20px Inter`).then(() => render(staticT()));
    buildPanel(); t0 = performance.now(); setView(P.view || 'one');
  },
});
document.querySelector('[data-open]').onclick = () => S.open();
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'r' || e.key === 'R') { if (F) randAll(); }
  if (e.key === 'a' || e.key === 'A') setView(P.view === 'all' ? 'one' : 'all');
  if (e.key === ' ') { e.preventDefault(); $('#play').click(); }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && F) { e.preventDefault(); stepPost(e.key === 'ArrowRight' ? 1 : -1); }
});
S.start();
