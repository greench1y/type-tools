/* Axis Field — a variable font as a pattern. The word (or one letter) runs end to end in rows past the edges of the post;
   every glyph runs the axis lanes with a phase taken from where it sits (a wave, a ripple, a checker, noise…),
   and takes its own advance, so the rows flow as the shapes change. PNG or MP4 loop. */
import { $, esc, clamp, shell, panel, toast, download, canvasBlob, recordMP4, FORMATS, pick } from '../shared/core.js';
const KEY = 'axisfield.v1';

const DEF = {
  pattern: 'wave', view: 'one', fmt: '4:5', pal: 0, bg: '#2433E8', ink: '#F1EFE8', text: '', caption: '', labels: 'neutral', frame: true,
  motion: 'axes', loop: 4, unit: 'word', rows: 14, lead: 1.08, stagger: .37, space: false, edge: 'bleed', waves: 1, angle: 0, origin: 'center', dir: 'across', bands: 4, offset: 0, reverse: false,
  style: 'fill', size: 1, seed: 1, lanes: {}, scale: 1, shut: ['Text', 'Color', 'Format & Export'],
};
let P = Object.assign(structuredClone(DEF), JSON.parse(localStorage.getItem(KEY) || '{}'));
if (!FORMATS[P.fmt]) P.fmt = '4:5';
const save = () => localStorage.setItem(KEY, JSON.stringify(P));

const cv = $('#cv'), ctx = cv.getContext('2d');
let F = null, W = 1080, H = 1350, t = 0, playing = true, still = false;

/* the same colour pairs as the other tools: ground and ink, nothing else */
const PAIRS = [
  ['Cobalt', '#2433E8', '#F1EFE8'], ['Paper', '#F1EFE8', '#2433E8'], ['Signal', '#E8392C', '#F7CDD2'], ['Blush', '#F7CDD2', '#E8392C'],
  ['Black', '#000000', '#E9E7DD'], ['Bone', '#E9E7DD', '#000000'], ['Forest', '#0E5E3A', '#E7EAD2'], ['Sage', '#E7EAD2', '#0E5E3A'],
  ['Yolk', '#F4C430', '#1A1A1A'], ['Plum', '#3B1F4A', '#F2B8A2'], ['Orange', '#FF6A1F', '#10204A'], ['Ice', '#DCE6EE', '#10204A'],
  ['Navy', '#10204A', '#F1EFE8'], ['Lilac', '#C9B8F2', '#2A1660'], ['Mint', '#BDEBD2', '#0B3D2A'], ['Rust', '#9C3D1C', '#F4DCC4'],
  ['Lemon', '#FFF27A', '#2433E8'], ['Teal', '#0F6E70', '#F6E7C8'], ['Brick', '#F1EFE8', '#B3261E'], ['Night', '#141B2E', '#9FB4FF'],
  ['Coral', '#FF7A66', '#1A1A1A'], ['Olive', '#5B6122', '#EDE6B5'], ['Concrete', '#BFC0BA', '#000000'], ['Magenta', '#D6246E', '#FFE3EC'],
];
const setPal = i => { const p = PAIRS[i]; P.pal = i; P.bg = p[1]; P.ink = p[2]; };

/* ---------- axes and lanes (the same lanes as Axis Motion, stored per font) ---------- */
const isVar = () => !!(F && F.meta.axes.length);
const visAxes = () => { const v = F.meta.axes.filter(a => !a.hidden); return v.length ? v : F.meta.axes; };
const axis = tag => F.meta.axes.find(a => a.tag === tag);
const fmtV = (v, a) => { const r = a ? a.max - a.min : 100; return r <= 2 ? v.toFixed(2) : r <= 30 ? (Math.round(v * 10) / 10).toString() : String(Math.round(v)); };
const ease = u => (1 - Math.cos(u * Math.PI * 2)) / 2;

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
const movingLanes = () => { const L = lanes(); return visAxes().filter(a => L[a.tag].speed && Math.abs(L[a.tag].to - L[a.tag].from) > 1e-6); };
const defAxes = () => Object.fromEntries(F.meta.axes.map(a => [a.tag, a.def]));
/* a field with nothing moving is flat: the first axis gets a full sweep */
function ensureLane() {
  if (movingLanes().length) return;
  const a = visAxes().find(x => x.tag === 'wght') || visAxes()[0];
  setLane(a.tag, { from: a.min, to: a.max, speed: 1 });
}
/* the axes of one copy: each moving lane runs at its speed, late by the copy's phase (and by Axis offset for every next lane).
   Values snap to 1/256 of the lane, so neighbouring copies share outlines (the path cache) and nothing visibly steps */
function cellAxes(tt, ph, L = lanes(), mv = movingLanes()) {
  const out = {};
  for (const a of F.meta.axes) out[a.tag] = L[a.tag].from;
  mv.forEach((a, i) => { const l = L[a.tag], e = Math.round(ease(tt * l.speed - ph - i * P.offset) * 256) / 256; out[a.tag] = l.from + (l.to - l.from) * e; });
  return out;
}
/* the corners of what the lanes can reach: sizes are measured at all of them, so the field never overflows */
function corners() {
  const L = lanes(), mv = movingLanes().slice(0, 4), base = Object.fromEntries(F.meta.axes.map(a => [a.tag, L[a.tag].from]));
  const out = [];
  for (let m = 0; m < 1 << mv.length; m++) { const s = { ...base }; mv.forEach((a, i) => s[a.tag] = m >> i & 1 ? L[a.tag].to : L[a.tag].from); out.push(s); }
  return out;
}

/* ---------- patterns: the phase of a copy from its place in the field (in loops; 1 = a whole loop late) ---------- */
const PATTERNS = {
  wave: { name: 'Wave', note: 'Parallel bands travel across the field at the angle you set.' },
  ripple: { name: 'Ripple', note: 'Rings spread from the origin.' },
  opposing: { name: 'Opposing', note: 'Two mirrored waves meet in the middle.' },
  chevron: { name: 'Chevron', note: 'V-shaped bands, pointing up the field.' },
  diamond: { name: 'Diamond', note: 'Square rings around the origin.' },
  steps: { name: 'Steps', note: 'A sweep broken into shifted bands.' },
  checker: { name: 'Checker', note: 'Every other copy runs half a loop behind: the field swaps in pairs.' },
  noise: { name: 'Noise', note: 'Every copy starts at a random moment of the loop.' },
};
const hash = (a, b, s) => { let i = Math.imul(a + 1, 2654435761) ^ Math.imul(b + 1, 2246822507) ^ Math.imul(s + 1, 3266489909); i = Math.imul(i ^ i >>> 16, 2146121005); i = Math.imul(i ^ i >>> 15, 2221713035); return ((i ^ i >>> 16) >>> 0) / 4294967296; };
const ORIGINS = { center: [.5, .5], corner: [0, 0], bottom: [.5, 1], left: [0, .5] };
/* x, y: the copy's centre inside the field w × h; c, r: its column (or glyph index) and row */
function phase(x, y, w, h, c, r) {
  const L = Math.min(w, h), k = P.waves, [ox, oy] = ORIGINS[P.origin] || ORIGINS.center;
  let p = 0;
  switch (P.pattern) {
    case 'wave': { const th = P.angle * Math.PI / 180; p = k * ((x - w / 2) * Math.cos(th) + (y - h / 2) * Math.sin(th)) / L; break; }
    case 'ripple': p = k * Math.hypot(x - w * ox, y - h * oy) / L; break;
    case 'opposing': p = k * (P.dir === 'down' ? Math.abs(y / h - .5) : Math.abs(x / w - .5)) * 2; break;
    case 'chevron': p = k * (y + Math.abs(x - w / 2)) / L; break;
    case 'diamond': p = k * (Math.abs(x - w * ox) + Math.abs(y - h * oy)) / L; break;
    case 'steps': { const b = clamp(P.bands | 0, 2, 12); p = k * (x / w + Math.floor(y / h * b) / b); break; }
    case 'checker': return ((c + r) % 2) * .5;
    case 'noise': return hash(c, r, P.seed | 0);
  }
  return P.reverse ? -p : p;
}

/* ---------- text ---------- */
const missing = () => [...new Set([...P.text.replace(/\s/g, '')].filter(c => !F.has(c)))];
const source = () => (P.text.trim() && !missing().length ? P.text.trim() : F.family).split('\n').map(s => s.trim()).filter(Boolean).join(' ');
/* the grid takes the letters only, one per cell, in reading order */
const letters = () => { const s = [...source().replace(/\s/g, '')]; return s.length ? s : ['A']; };

/* ---------- glyph boxes ---------- */
/* the ink box of a set of glyphs over every reachable state, in font units:
   half: widest reach from the centre of the advance (copies centre on their advance), top / bot: ink above and below the baseline */
const boxCache = new Map();
function box(gids, states) {
  const key = F.id + '|' + gids.join(',') + '|' + JSON.stringify(states);
  if (boxCache.has(key)) return boxCache.get(key);
  let half = 1, top = 1, bot = 0, wide = 1;
  for (const s of states) {
    F.setAxes(s);
    for (const g of gids) {
      const adv = F.hb.glyphHAdvance(g), e = F.hb.glyphExtents(g);
      wide = Math.max(wide, adv);
      if (!e || !e.width) continue;
      half = Math.max(half, adv / 2 - e.xBearing, e.xBearing + e.width - adv / 2);
      top = Math.max(top, e.yBearing); bot = Math.min(bot, e.yBearing + e.height);
    }
  }
  F.setAxes(null);
  const r = { half, top, bot, wide };
  if (boxCache.size > 100) boxCache.clear();
  boxCache.set(key, r); return r;
}
const gidOf = c => F.meta.gidOf(c) || 0;

/* one glyph; Outline draws its contour, Mixed fills it while the first lane is past halfway */
function glyphAt(g, x, y, s, fill) {
  const k = s / F.upm, p = F.path(g);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, -k);
  if (fill) ctx.fill(p); else { ctx.lineWidth = Math.max(1, s * .014) / k; ctx.lineJoin = 'round'; ctx.stroke(p); }
  ctx.restore();
}
const filled = (ax, mv) => P.style === 'fill' ? true : P.style === 'outline' ? false : !mv.length || (() => { const a = mv[0], l = lanes()[a.tag]; return Math.abs(ax[a.tag] - l.from) > Math.abs(l.to - l.from) / 2; })();

/* ---------- the field: rows of running text ---------- */
/* one unit is the word (the whole Text) or its first letter; rows repeat it end to end and run past the edges of the post */
function unit() {
  const L = lanes(); F.setAxes(Object.fromEntries(F.meta.axes.map(a => [a.tag, L[a.tag].from])));
  const txt = P.unit === 'letter' ? letters()[0] : source() + (P.space ? ' ' : '');
  /* kerning as shaped at From; every copy then takes its own advance */
  return F.shape(txt).glyphs.map(gl => ({ g: gl.g, kern: gl.w - F.hb.glyphHAdvance(gl.g), adv: F.hb.glyphHAdvance(gl.g) }));
}
function drawFlow(A, tt) {
  const U = unit(), states = corners(), L = lanes(), mv = movingLanes();
  const b = box([...new Set(U.map(u => u.g))], states);
  const rows = clamp(P.rows | 0, 2, 60), pitch = A.h / rows;
  const s = pitch / ((b.top - b.bot) / F.upm) / P.lead * P.size, k = s / F.upm, off = (b.top + b.bot) / 2 * k;
  const uw = U.reduce((w, u) => w + u.adv + u.kern, 0) * k || 1;
  ctx.save(); ctx.beginPath(); ctx.rect(A.x, A.y, A.w, A.h); ctx.clip();
  ctx.fillStyle = P.ink; ctx.strokeStyle = P.ink;
  for (let r = 0; r < rows; r++) {
    const cy = (r + .5) * pitch;
    /* every row starts a little further into the word, so the words never stack in columns */
    let x = -(((r * P.stagger * uw) % uw) + uw) % uw, j = 0;
    while (x < A.w && j < 4000) {
      const u = U[j % U.length];
      const ax = cellAxes(tt, phase(x + u.adv * k / 2, cy, A.w, A.h, j, r), L, mv);
      F.setAxes(ax);
      const adv = (F.hb.glyphHAdvance(u.g) + u.kern) * k;
      if (x + adv > -s) glyphAt(u.g, A.x + x, A.y + cy + off, s, filled(ax, mv));
      x += adv; j++;
    }
  }
  ctx.restore();
}

/* ---------- render ---------- */
let LS = 24;
const rgba = (hex, a) => { let h = hex.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
function label(s, x, y, align = 'left', col = P.ink, size = LS, weight = 500) {
  if (!s) return 0;
  if (P.labels === 'font' && F.has(String(s).replace(/\s/g, ''))) { const keep = F.cur; F.setAxes(defAxes()); ctx.fillStyle = col; const w = F.draw(ctx, s, x, y, size * 1.05, { align }); F.setAxes(keep); return w; }
  ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`; ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y); return ctx.measureText(s).width;
}
const MN = { axes: 'Axes', none: 'Static' };
const loopSec = () => P.loop;
function render(tt = t, scale = 1, isStill = false) {
  if (!F || !isVar()) return;
  const [w, h] = FORMATS[P.fmt]; W = w; H = h; t = tt; still = isStill || P.motion === 'none';
  if (cv.width !== W * scale || cv.height !== H * scale) { cv.width = W * scale; cv.height = H * scale; }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
  const mn = Math.min(W, H), m = Math.round(mn * .06);
  LS = Math.round(mn * .021);
  let A = { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
  if (!PATTERNS[P.pattern]) P.pattern = 'wave';
  if (P.edge === 'bleed') A = { x: 0, y: 0, w: W, h: H };
  else if (P.frame) {
    label(F.family + ' Variable', m, m + LS, 'left', P.ink, LS);
    label([PATTERNS[P.pattern].name, movingLanes().map(a => a.tag).join(' + ')].filter(Boolean).join(' · '), W - m, m + LS, 'right', P.ink, LS);
    const cap = P.caption.trim() || [F.meta.names[9], F.meta.names[8]].filter(Boolean)[0] || '';
    label(cap.length > 60 ? cap.slice(0, 58) + '…' : cap, m, H - m, 'left', rgba(P.ink, .65), LS * .9, 400);
    A = { x: m, y: m + LS * 3.2, w: W - 2 * m, h: H - 2 * m - LS * 6.2 };
  }
  ctx.save();
  try { drawFlow(A, still ? 0 : tt); } catch (e) { console.error(e); }
  ctx.restore();
  F.setAxes(null); still = false;
}

/* ---------- loop ---------- */
let t0 = performance.now(), lastAll = 0;
function frame(now) {
  /* All posts stand still; only the card under the pointer plays */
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
  const ui = panel($('#panel'), rebuild => { save(); if (rebuild) buildPanel(); $('#transport').hidden = P.motion === 'none' || P.view === 'all'; if (P.view === 'all') { $('#all').dataset.keys = ''; drawAll(); return; } if (P.motion === 'none' || !playing) render(P.motion === 'none' ? 0 : t); });
  if (!F || !isVar()) return;
  const grp = ui.group.bind(ui);
  ui.group = (title, o = {}) => {
    const body = grp(title, { ...o, open: !(P.shut || []).includes(title) });
    body.parentElement.querySelector('.gh').addEventListener('click', () => { const sh = new Set(P.shut || []); sh.has(title) ? sh.delete(title) : sh.add(title); P.shut = [...sh]; save(); });
    return body;
  };

  let g = ui.group('Text');
  ui.text(g, 'Text', () => P.text, v => P.text = v, 2, F.family);
  { const n = document.createElement('p'); n.className = 'hint'; g.appendChild(n);
    const say = () => { const m = missing(); n.hidden = !m.length; n.textContent = m.length ? `${F.family} has no ${m.slice(0, 12).join(' ')}${m.length > 12 ? '…' : ''}: the field uses the family name instead.` : ''; };
    say(); g.querySelector('textarea').addEventListener('input', say); }
  ui.text(g, 'Caption', () => P.caption, v => P.caption = v, 1, F.meta.names[9] || F.meta.names[8] || 'Designer, foundry, year');
  ui.seg(g, 'Labels', [['neutral', 'Neutral'], ['font', 'In the font']], () => P.labels, v => P.labels = v);
  ui.check(g, 'Header and footer', () => P.frame, v => P.frame = v);

  g = ui.group('Axes', { tag: movingLanes().map(a => a.tag).join(' ') || 'Still', dice: () => { randLanes(); save(); buildPanel(); render(t); } });
  axisLanes(g);

  const pt = PATTERNS[P.pattern] ? P.pattern : 'wave';
  g = ui.group('Field', { tag: PATTERNS[pt].name, dice: () => { randField(); save(); buildPanel(); restart(); render(t); } });
  ui.seg(g, 'Repeat', [['word', 'Word'], ['letter', 'One letter']], () => P.unit, v => P.unit = v, true);
  if (P.unit === 'letter') ui.note(g, `The first letter of Text: ${letters()[0]}`);
  ui.seg(g, 'Pattern', Object.keys(PATTERNS).map(k => [k, PATTERNS[k].name]), () => pt, v => { P.pattern = v; ensureLane(); }, true);
  ui.note(g, PATTERNS[pt].note);
  if (!['checker', 'noise'].includes(pt)) ui.range(g, 'Waves', () => P.waves, v => P.waves = v, .25, 4, .25);
  if (pt === 'wave') ui.range(g, 'Angle', () => P.angle, v => P.angle = v, 0, 345, 15);
  if (pt === 'ripple' || pt === 'diamond') ui.seg(g, 'Origin', [['center', 'Centre'], ['corner', 'Corner'], ['left', 'Left'], ['bottom', 'Bottom']], () => P.origin, v => P.origin = v);
  if (pt === 'opposing') ui.seg(g, 'Direction', [['across', 'Across'], ['down', 'Down']], () => P.dir, v => P.dir = v);
  if (pt === 'steps') ui.range(g, 'Bands', () => P.bands, v => P.bands = v, 2, 12, 1);
  if (pt === 'noise') ui.button(g, 'New noise', () => { P.seed = 1 + Math.floor(Math.random() * 9999); save(); render(t); });
  if (!['checker', 'noise'].includes(pt)) ui.check(g, 'Reverse: travel the other way', () => P.reverse, v => P.reverse = v);
  if (movingLanes().length > 1) ui.range(g, 'Axis offset', () => P.offset, v => P.offset = v, 0, .5, .05);

  ui.range(g, 'Rows', () => P.rows, v => P.rows = v, 2, 40, 1);
  ui.range(g, 'Line spacing', () => P.lead, v => P.lead = v, .8, 1.6, .02);
  ui.range(g, 'Row shift', () => P.stagger, v => P.stagger = v, 0, 1, .01);
  if (P.unit === 'word') ui.check(g, 'Space between words', () => P.space, v => P.space = v);
  ui.seg(g, 'Edges', [['bleed', 'Full bleed'], ['margins', 'Margins']], () => P.edge, v => P.edge = v, true);
  if (P.edge === 'bleed') ui.note(g, 'The rows run off every edge of the post; header and footer show with Margins.');
  ui.seg(g, 'Glyphs', [['fill', 'Filled'], ['outline', 'Outline'], ['mixed', 'Mixed']], () => P.style, v => P.style = v);
  ui.range(g, 'Glyph size', () => P.size, v => P.size = v, .4, 1.2, .02);
  if (P.style === 'mixed') ui.note(g, `Mixed: a copy is filled while ${movingLanes()[0] ? movingLanes()[0].tag : 'the first lane'} is nearer To than From.`);

  g = ui.group('Motion', { tag: MN[P.motion] });
  ui.seg(g, '', [['axes', 'Axes'], ['none', 'Static']], () => P.motion, v => { P.motion = v; restart(); }, true);
  if (P.motion === 'axes') ui.range(g, 'Loop length, s', () => P.loop, v => P.loop = v, 2, 12, .5);
  ui.note(g, P.motion === 'axes' ? `One loop: ${+loopSec().toFixed(2)} s. Lanes at 2× or 3× pass the field two or three times.` : 'Static: the pattern at the start of the loop.');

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
  $('#transport').hidden = P.motion === 'none' || P.view === 'all';
  const mp = $('#bMP4'); if (mp) { mp.disabled = P.motion === 'none'; mp.title = P.motion === 'none' ? 'Static: pick a motion for video' : 'Video, one loop'; }
}

/* one lane per axis: drag From (filled) and To (hollow); the orange line is the value at the centre of the field right now */
function axisLanes(host) {
  const L = lanes(), seen = new Set(), named = F.meta.instances.filter(it => !seen.has(it.name) && seen.add(it.name));
  if (named.length) {
    const opts = [['', 'Named style…'], ...named.map((it, i) => [String(i), it.name])];
    host.insertAdjacentHTML('beforeend', `<div class="lane-presets"><label>From <select data-ps="from">${opts.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></label><label>To <select data-ps="to">${opts.map(o => `<option value="${o[0]}">${esc(o[1])}</option>`).join('')}</select></label></div>`);
    host.querySelectorAll('[data-ps]').forEach(sel => sel.onchange = () => {
      if (sel.value === '') return; const it = named[+sel.value], end = sel.dataset.ps, def = defAxes();
      for (const a of F.meta.axes) { const v = it.coords[a.tag] != null ? it.coords[a.tag] : def[a.tag], l = lanes()[a.tag]; const o = { [end]: v }; if (end === 'to' && Math.abs(v - l.from) > 1e-6 && !l.speed) o.speed = 1; setLane(a.tag, o); }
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
      setLane(a.tag, o); if (!sp) ensureLane();
      save(); buildPanel(); render(t);
    });
  }
}
function moveLaneDots() {
  const ax = cellAxes(P.motion === 'axes' ? t : 0, 0);
  document.querySelectorAll('.lane').forEach(el => { const a = axis(el.dataset.tag); if (a) el.querySelector('.now').style.left = ((ax[a.tag] - a.min) / (a.max - a.min || 1) * 100) + '%'; });
}

/* ---------- random ---------- */
/* every visible axis moving over its whole range, at 1× or 2× (3× is left for the user to set by hand) */
function randLanes() {
  const on = visAxes(), L = {};
  for (const a of F.meta.axes) {
    let f = a.min, to = a.max;
    if (Math.random() < .5) [f, to] = [to, f];
    L[a.tag] = on.includes(a) ? { from: f, to, speed: pick([1, 2]) } : { from: a.def, to: a.def, speed: 0 };
  }
  P.lanes = P.lanes || {}; P.lanes[F.id] = L;
}
function randField() {
  P.pattern = pick(Object.keys(PATTERNS));
  P.unit = Math.random() < .75 ? 'word' : 'letter';
  P.rows = pick([6, 8, 10, 12, 14, 16, 20, 24]); P.lead = pick([.94, 1, 1.08, 1.08, 1.2]); P.stagger = pick([0, .37, .5, .23, .61]);
  P.space = Math.random() < .3; P.edge = Math.random() < .8 ? 'bleed' : 'margins';
  P.waves = pick([.5, 1, 1, 1.5, 2, 3]); P.angle = pick([0, 0, 45, 90, 135, 180, 225, 270, 315]);
  P.origin = pick(['center', 'center', 'corner', 'left', 'bottom']); P.dir = pick(['across', 'down']); P.bands = pick([3, 4, 5, 6]);
  P.offset = pick([0, 0, .25, .5]); P.reverse = Math.random() < .3;
  P.style = Math.random() < .6 ? 'fill' : pick(['outline', 'mixed']); P.size = 1; P.seed = 1 + Math.floor(Math.random() * 9999);
  ensureLane();
}
function randAll() {
  randLanes(); randField();
  P.text = pick(['', '', 'a', 'Ag', 'R', 'g', '&', 'Aa', 'Field', 'Axis'].filter(c => !c || F.has(c)));
  P.motion = Math.random() < .1 ? 'none' : 'axes';
  setPal(Math.floor(Math.random() * PAIRS.length)); P.labels = Math.random() < .7 ? 'neutral' : 'font';
  save(); buildPanel(); restart(); render(t); toast(PATTERNS[P.pattern].name + ', ' + (P.unit === 'word' ? 'Word' : 'Letter') + ', ' + PAIRS[P.pal][0]);
}

/* ---------- export ---------- */
const fname = ext => `${(F.family || 'font').replace(/[^\w-]+/g, '-').toLowerCase()}-field-${P.pattern}-${FORMATS[P.fmt].join('x')}.${ext}`;
async function exportPNG() {
  render(P.motion === 'none' ? 0 : t, P.scale);
  download(await canvasBlob(cv), fname('png'));
  render(t);
}
async function exportMP4() {
  const busy = document.createElement('div'); busy.className = 'busy'; busy.textContent = 'Encoding video…'; document.body.appendChild(busy);
  const was = playing; playing = false;
  try {
    render(0, P.scale); /* size the canvas before the encoder reads it */
    const blob = await recordMP4(cv, x => render(x, P.scale), loopSec(), 30, p => busy.textContent = `Encoding video… ${Math.round(p * 100)}%`);
    download(blob, fname('mp4'));
  } catch (e) { toast(e.message); }
  busy.remove(); playing = was; render(t);
}

/* ---------- all posts: every pattern on one clock ---------- */
function cards() {
  return [
    ...Object.keys(PATTERNS).map(k => [k, PATTERNS[k].name, { pattern: k }]),
    ['other', (P.unit === 'word' ? 'One letter' : 'Word') + ' · ' + PATTERNS[P.pattern].name, { unit: P.unit === 'word' ? 'letter' : 'word' }],
    ['mixed', 'Mixed · ' + PATTERNS[P.pattern].name, { style: P.style === 'mixed' ? 'outline' : 'mixed' }],
  ];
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
/* the moment a still card shows: a third into the loop, where the patterns are well under way */
const CARD_T = .3;
let hot = null;
function drawAll(sec = null, only = null) {
  if (!F || !isVar()) return;
  const host = $('#all'), list = cards(), keys = list.map(c => c[1]).join() + P.fmt;
  if (host.dataset.keys !== keys) {
    host.dataset.keys = keys;
    host.innerHTML = list.map(([k, n]) => `<figure class="card" data-k="${k}"><button class="thumb" aria-label="${esc(n)}"><canvas></canvas></button><figcaption><span>${esc(n)}</span></figcaption></figure>`).join('');
  }
  const [fw, fh] = FORMATS[P.fmt], tw = 480, th = Math.round(tw * fh / fw);
  const keep = Object.fromEntries(Object.keys(DEF).map(k => [k, P[k]])), keepT = t;
  host.querySelectorAll('.card').forEach(card => {
    const c = list.find(x => x[0] === card.dataset.k); if (!c) return;
    if (only && c[0] !== only) return;
    Object.assign(P, c[2]);
    render(P.motion === 'none' ? 0 : sec == null ? CARD_T : ((sec / loopSec()) % 1 + 1) % 1, tw / fw);
    Object.assign(P, keep);
    const cn = card.querySelector('canvas');
    if (cn.width !== tw || cn.height !== th) { cn.width = tw; cn.height = th; }
    cn.getContext('2d').drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, tw, th);
    card.classList.toggle('on', c[0] === P.pattern);
  });
  t = keepT;
}
const pickCard = k => { const c = cards().find(x => x[0] === k); if (!c) return; Object.assign(P, c[2]); ensureLane(); save(); buildPanel(); };
$('#all').addEventListener('click', e => { const card = e.target.closest('.card'); if (card) { pickCard(card.dataset.k); hot = null; drawAll(); hot = card.dataset.k; } });
/* hover plays a card from the start of its loop; leaving puts it back to its still */
$('#all').addEventListener('pointerover', e => { const card = e.target.closest('.card'); const k = card ? card.dataset.k : null; if (k === hot) return; const was = hot; hot = k; if (was) drawAll(null, was); if (k) t0 = performance.now() - CARD_T * loopSec() * 1000; });
$('#all').addEventListener('pointerleave', () => { const was = hot; hot = null; if (was) drawAll(null, was); });
$('#all').addEventListener('dblclick', e => { const card = e.target.closest('.card'); if (card) { pickCard(card.dataset.k); setView('one'); } });

/* ---------- start ---------- */
function stepPattern(d) {
  const ks = Object.keys(PATTERNS), i = ks.indexOf(P.pattern);
  P.pattern = ks[(i + d + ks.length) % ks.length]; ensureLane();
  save(); buildPanel(); render(t);
}
const S = shell({
  tool: 'field',
  buttons: [{ label: P.view === 'all' ? 'One post' : 'All posts', key: 'A', id: 'bView', run: () => F && isVar() && setView(P.view === 'all' ? 'one' : 'all') }, { label: 'Random', key: 'R', run: () => F && isVar() && randAll() }, { label: 'PNG', run: () => F && isVar() && exportPNG() }, { label: 'MP4', id: 'bMP4', title: 'Video, one loop', run: () => F && isVar() && P.motion !== 'none' && exportMP4() }],
  onFont: f => {
    F = f;
    const ok = !!(f && isVar());
    $('#empty').hidden = ok;
    document.querySelector('.view').hidden = !ok || P.view === 'all'; $('#all').hidden = !ok || P.view !== 'all';
    if (f && !ok) {
      $('#e-h').textContent = 'This font has no axes';
      $('#e-p').textContent = `${f.meta.fullName} is a static font. Axis Field needs a variable font: open one, or pick a variable font in the library.`;
    }
    if (!ok) { buildPanel(); $('#transport').hidden = true; return; }
    P.motion = 'axes'; /* a variable font opens with its field moving */
    ensureLane();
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
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stepPattern(e.key === 'ArrowRight' ? 1 : -1); }
});
S.start();
