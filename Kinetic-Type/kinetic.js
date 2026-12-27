/* Kinetic Type — twenty-four patterns (Type Patterns, two from Type Lab, eight of its own), drawn with the loaded font through HarfBuzz.
   Palettes of a ground and three inks; a variable font runs its axis lanes underneath. Seamless loops, PNG or MP4. */
import { $, esc, clamp, shell, panel, toast, download, canvasBlob, recordMP4, FORMATS, pick, zip } from '../shared/core.js';
import { PT } from './patterns.js';
const KEY = 'kinetic.v1';

const DEF = {
  mode: 'p-mandala', v: 5, upper: true, pp: {}, view: 'all', fmt: '4:5', pal: 2, bg: '#FF4D2E', inks: ['#111111', '#F2EFE6', '#FFD400'], cmode: 'cycle', seed: 1,
  text: '', split: 'word', caption: '', labels: 'neutral', frame: false, motion: 'play', loop: 6, outline: false,
  lanes: {}, scale: 1, slides: null, alt: false, shut: ['Text', 'Format & Export'],
};
const SV = JSON.parse(localStorage.getItem(KEY) || '{}');
let P = Object.assign(structuredClone(DEF), SV);
if (!FORMATS[P.fmt]) P.fmt = '4:5';
if (!Array.isArray(P.inks) || P.inks.length !== 3) P.inks = [...DEF.inks];
delete P.ink; delete P.invert;
/* version 2 opens on the Type Patterns patterns */
const save = () => localStorage.setItem(KEY, JSON.stringify(P));

const cv = $('#cv'), ctx = cv.getContext('2d');
let F = null, FAM = [], W = 1080, H = 1350, t = 0, playing = true, INKS = P.inks, INK = INKS[0];

/* palettes: a ground and three inks (after Type Patterns and Type Lab) */
const PALS = [
  ['Ink', '#111111', '#F2EFE6', '#FF4D2E', '#3B6CFF'], ['Paper', '#F2EFE6', '#111111', '#FF4D2E', '#1F4FFF'], ['Vermilion', '#FF4D2E', '#111111', '#F2EFE6', '#FFD400'],
  ['Cobalt', '#1F3CFF', '#FFFFFF', '#FFD400', '#FF7AD9'], ['Yolk', '#FFD400', '#111111', '#FF3B30', '#1F3CFF'], ['Forest', '#0B3D2E', '#E9FFD0', '#FF8A5B', '#FFD166'],
  ['Blush', '#F5C6D6', '#B3122E', '#111111', '#FFFFFF'], ['Rave', '#000000', '#00FF88', '#FFFFFF', '#FF00AA'], ['Lime', '#111111', '#D6FF3F', '#FFFFFF', '#FF3B1F'],
  ['Mint', '#0E2A22', '#D9FFCF', '#FF7AD1', '#FFE500'], ['Bubblegum', '#FF8FD0', '#14110F', '#FFFFFF', '#1B2BFF'], ['Sand', '#E9E4D8', '#1C3A2B', '#FF5A1F', '#2433E8'],
  ['Plum', '#3B1F4A', '#F2B8A2', '#FF6A1F', '#C9B8F2'], ['Navy', '#10204A', '#F1EFE8', '#FF7A66', '#FFF27A'], ['Lilac', '#C9B8F2', '#2A1660', '#E8392C', '#F1EFE8'],
  ['Teal', '#0F6E70', '#F6E7C8', '#F4C430', '#FF7A66'], ['Concrete', '#BFC0BA', '#000000', '#E8392C', '#2433E8'], ['Magenta', '#D6246E', '#FFE3EC', '#FFF27A', '#141B2E'],
];
const setPal = i => { const p = PALS[i]; P.pal = i; P.bg = p[1]; P.inks = p.slice(2); };
if (Object.keys(SV).length && (SV.v | 0) < 2) { P.v = 2; P.mode = 'p-mandala'; P.frame = false; setPal(2); P.cmode = 'cycle'; P.view = 'all'; }
/* version 3: patterns only (the beat and line gestures are gone), four paint modes */
if (!String(P.mode).startsWith('p-')) P.mode = 'p-mandala';
if (!['mono', 'accent', 'cycle', 'random'].includes(P.cmode)) P.cmode = 'cycle';
for (const k of Object.keys(P)) if (!(k in DEF)) delete P[k];
if ((SV.v | 0) < 5 && P.pp) delete P.pp.flap; /* Board's speed defaults replace saved ones */
P.v = 5;

const isVar = () => !!(F && F.meta.axes.length);
/* ---------- axis lanes (the same lanes as the other tools, stored per font) ---------- */
const visAxes = () => { const v = F.meta.axes.filter(a => !a.hidden); return v.length ? v : F.meta.axes; };
const axis = tag => F.meta.axes.find(a => a.tag === tag);
const defAxes = () => Object.fromEntries(F.meta.axes.map(a => [a.tag, a.def]));
const fmtV = (v, a) => { const r = a ? a.max - a.min : 100; return r <= 2 ? v.toFixed(2) : r <= 30 ? (Math.round(v * 10) / 10).toString() : String(Math.round(v)); };
const wave = u => (1 - Math.cos(u * Math.PI * 2)) / 2;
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
function ensureLane() {
  if (!isVar() || movingLanes().length) return;
  const a = visAxes().find(x => x.tag === 'wght') || visAxes()[0];
  setLane(a.tag, { from: a.min, to: a.max, speed: 1 });
}
function axesAt(tt) {
  const L = lanes(), out = {};
  for (const a of F.meta.axes) { const l = L[a.tag]; out[a.tag] = l.speed ? l.from + (l.to - l.from) * wave((((tt % 1) + 1) % 1) * l.speed) : l.from; }
  return out;
}
/* every From/To combination of the moving lanes: text is measured at all of them, so nothing overflows */
function corners() {
  const L = lanes(), mv = movingLanes().slice(0, 4), base = Object.fromEntries(F.meta.axes.map(a => [a.tag, L[a.tag].from]));
  const out = [];
  for (let m = 0; m < 1 << mv.length; m++) { const s = { ...base }; mv.forEach((a, i) => s[a.tag] = m >> i & 1 ? L[a.tag].to : L[a.tag].from); out.push(s); }
  return out;
}

/* the font with its lanes at this moment */
function st(i, tt) { return { font: F, axes: isVar() ? axesAt(tt) : null }; }

/* ---------- text ---------- */
const cased = s => P.upper ? s.toUpperCase() : s;
const missing = () => [...new Set([...cased(P.text).replace(/\s/g, '')].filter(c => !F.has(c)))];
function defText() {
  const w = [F.family];
  for (const x of ['Aa', '0123']) if (F.has(x)) w.push(x);
  return w.join(' ');
}
function beats() {
  const src = cased(P.text.trim() && !missing().length ? P.text : defText());
  const parts = (P.split === 'line' ? src.split('\n') : src.split(/\s+/)).map(s => s.trim()).filter(Boolean).slice(0, 16);
  return parts.length ? parts : [cased(F.family)];
}

/* ---------- Patterns, drawn with the loaded font ---------- */
const PNOTES = {
  mandala: 'Rings of letters with radial symmetry, turning against each other and pulsing.',
  grid: 'Columns and rows breathe; every letter stretches to fill its cell.',
  snake: 'The text crawls along a winding path, wriggling as it goes.',
  space: 'Letters in space at every size and angle, in perspective, the camera flying round them.',
  spiral: 'The text winds into the centre: an endless funnel.',
  stretch: 'Lines across the whole post; the width flows from letter to letter.',
  form3d: 'The text wrapped round a turning cylinder, sphere or torus.',
  ripple: 'Waves of turn and scale spread across a grid of letters.',
  orbits: 'Text flies round tilted ellipses about a letter in the centre.',
  flap: 'A split-flap board: the cells flip their letters in a wave.',
  fall: 'Letters pour down, collide and pile up; at the end of the loop the floor opens.',
  lol: 'A big letter set in small letters of the same text.',
  flow: 'Words drift over a noise field, leaving a trail of letters.',
  kaleido: 'A sector of running text, mirrored round the centre.',
  echo: 'A trail of copies follows the text round a path (after the old Type Lab).',
  stack: 'Letters stamped along a path in flat colours, each keeping the axes of the moment it was laid.',
  modules: 'Words fill a grid of unequal cells; the grid snaps from layout to layout while some cells bend and break.',
  mosh: 'Rows of words fall apart into blocks and come together as the next words.',
  tracker: 'Windows open over the words and show their letters in another colour, mirrored, or one letter whole.',
  details: 'Close-ups in a grid: the camera travels over the curves and joints of a letter, then the next one pushes in.',
  ornament: 'Letters repeated by a symmetry until they touch. They turn together into the next ornament. Type one letter to keep to it.',
  fold: 'Lines run into a bent fold from both sides, thinner and darker with every step.',
  pages: 'Words on pages that bend and turn over the spine, several in the air at once.',
  badge: 'A round emblem: rings of text turning round a big letter in the middle.',
};
const patParams = id => { const pt = PT.byId[id], o = {}, sv = (P.pp || {})[id] || {}; for (const q of pt.params) o[q.key] = typeof sv[q.key] === typeof q.def ? sv[q.key] : q.def; return o; };
const patStores = new Map();
let BG = P.bg;
function runPat(id, A, T) {
  const pat = PT.byId[id], p = patParams(id), s = st(0, T), B = beats();
  const txt = P.split === 'line' ? B.join('\n') : B.join(' ');
  PT.cur = { font: s.font, axes: s.axes, outline: P.outline, strokeW: 3 * Math.min(A.w, A.h) / 1080 };
  const key = JSON.stringify([id, p, txt, s.font.id, Math.round(A.w), Math.round(A.h), P.seed | 0]);
  if (!patStores.has(key)) { if (patStores.size > 40) patStores.clear(); patStores.set(key, {}); }
  const chars = Array.from(txt.replace(/\s+/g, '')), seq = Array.from(txt.replace(/\s+/g, ' ').trim() + ' ');
  const n = Math.max(1, chars.length), ns = seq.length;
  if (!chars.length) chars.push('A');
  let VA = 1, VD = 0;
  for (const c of chars) { const m = PT.m(c); if (m.a > VA) VA = m.a; if (m.d > VD) VD = m.d; }
  const cs = INKS, seed = P.seed | 0;
  const pickC = (i, len) => {
    switch (P.cmode) {
      case 'accent': return PT.mod(i, len) === 0 ? cs[1] : cs[0];
      case 'cycle': return cs[PT.mod(i, 3)];
      case 'random': return cs[Math.floor(PT.hash(i, 7, seed) * 3)];
      default: return cs[0];
    }
  };
  const tt = ((T % 1) + 1) % 1;
  const e = {
    W: A.w, H: A.h, min: Math.min(A.w, A.h), t: tt, p, store: patStores.get(key),
    S: { bg: BG, colors: cs, colorMode: P.cmode === 'accent' ? 'first' : P.cmode, seed, W: A.w, H: A.h },
    chars, n, seq, ns,
    lines: txt.split('\n').map(x => x.trim()).filter(Boolean), words: txt.trim().split(/\s+/),
    vm: { A: VA, D: VD },
    ch: i => chars[PT.mod(i, n)], sq: i => seq[PT.mod(i, ns)],
    col: i => pickC(i, n), colq: i => pickC(i, ns),
    at: T2 => st(0, T2).axes,
    rnd: k => PT.rng(seed * 7919 + (k || 0) * 104729 + 13),
  };
  ctx.save(); ctx.translate(A.x, A.y); ctx.beginPath(); ctx.rect(0, 0, A.w, A.h); ctx.clip();
  ctx.lineJoin = 'round'; ctx.fillStyle = cs[0]; ctx.strokeStyle = cs[0];
  PT.capOff = VA / 2;
  try { pat.draw(ctx, e); } catch (err) { console.error(err); }
  ctx.restore(); ctx.globalAlpha = 1;
}
const PMODES = {};
for (const pt of PT.patterns) PMODES['p-' + pt.id] = { name: pt.name, kind: 'pattern', beat: false, bleed: true, still: .3, card: .3, note: PNOTES[pt.id] || '', pid: pt.id, draw(A, T) { runPat(pt.id, A, T); } };
const MODES = PMODES;
const ORDER = Object.keys(PMODES);

/* ---------- render ---------- */
let LS = 24;
const rgba = (hex, a) => { let h = hex.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h, 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
function label(s, x, y, align = 'left', col = INK, size = LS, weight = 500) {
  if (!s) return 0;
  if (P.labels === 'font' && F.has(String(s).replace(/\s/g, ''))) { const keep = F.cur; F.setAxes(isVar() ? defAxes() : null); ctx.fillStyle = col; const w = F.draw(ctx, s, x, y, size * 1.05, { align }); F.setAxes(keep); return w; }
  ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`; ctx.fillStyle = col; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y); return ctx.measureText(s).width;
}
const mode = () => MODES[P.mode] || MODES['p-mandala'];
const loopSec = () => P.loop;
const stillT = (k = 'still') => mode()[k];
const fontName = () => FAM.length > 1 ? F.family : F.meta.axes.length ? F.family + ' Variable' : F.meta.fullName;
function render(tt = t, scale = 1, isStill = false) {
  if (!F) return;
  const [w, h] = FORMATS[P.fmt]; W = w; H = h; t = tt;
  const T = isStill === 'card' ? stillT('card') : isStill || P.motion === 'none' ? stillT() : tt, md = mode();
  if (cv.width !== W * scale || cv.height !== H * scale) { cv.width = W * scale; cv.height = H * scale; }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const bg = P.bg; INKS = P.inks; INK = INKS[0]; BG = bg;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const mn = Math.min(W, H), m = Math.round(mn * .06);
  LS = Math.round(mn * .021);
  let A = { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
  if (P.frame) {
    label(fontName(), m, m + LS);
    const right = isVar() ? movingLanes().map(a => a.tag).join(' + ') : '';
    label([md.name, right].filter(Boolean).join(' · '), W - m, m + LS, 'right');
    const cap = P.caption.trim() || [F.meta.names[9], F.meta.names[8]].filter(Boolean)[0] || '';
    label(cap.length > 60 ? cap.slice(0, 58) + '…' : cap, m, H - m, 'left', rgba(INK, .65), LS * .9, 400);
    A = { x: m, y: m + LS * 3.2, w: W - 2 * m, h: H - 2 * m - LS * 6.2 };
  } else if (md.bleed) A = { x: 0, y: 0, w: W, h: H };
  ctx.save(); ctx.beginPath(); ctx.rect(A.x, A.y, A.w, A.h); ctx.clip();
  ctx.fillStyle = INK; ctx.strokeStyle = INK;
  try { md.draw(A, T); } catch (e) { console.error(e); }
  ctx.restore();
  F.setAxes(null);
}

/* ---------- loop ---------- */
let t0 = performance.now(), lastAll = 0, allSig = '';
/* while a video or carousel is saved, the All posts cards must not redraw: they would shrink the canvas the encoder reads */
let exporting = false;
function frame(now) {
  if (exporting) { requestAnimationFrame(frame); return; }
  if (F && P.view === 'all') { const sig = JSON.stringify(P); if (sig !== allSig) { allSig = sig; drawAll(); } }
  if (F && P.view === 'all' && hot && playing && now - lastAll > 33) { lastAll = now; drawAll((now - t0) / 1000, hot); }
  if (F && P.view !== 'all' && P.motion !== 'none' && playing) {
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
  const ui = panel($('#panel'), rebuild => { save(); if (rebuild) buildPanel(); $('#transport').hidden = P.motion === 'none' || P.view === 'all'; if (P.view === 'all') { $('#all').dataset.keys = ''; drawAll(); return; } if (P.motion === 'none' || !playing) render(t); });
  if (!F) return;
  const grp = ui.group.bind(ui);
  ui.group = (title, o = {}) => {
    const body = grp(title, { ...o, open: !(P.shut || []).includes(title) });
    body.parentElement.querySelector('.gh').addEventListener('click', () => { const sh = new Set(P.shut || []); sh.has(title) ? sh.delete(title) : sh.add(title); P.shut = [...sh]; save(); });
    return body;
  };

  let g = ui.group('Text');
  ui.text(g, 'Text', () => P.text, v => P.text = v, 3, defText());
  ui.check(g, 'Capitals', () => P.upper, v => P.upper = v);
  { const n = document.createElement('p'); n.className = 'hint'; g.appendChild(n);
    const say = () => { const ms = missing(); n.hidden = !ms.length; n.textContent = ms.length ? `${F.family} has no ${ms.slice(0, 12).join(' ')}${ms.length > 12 ? '…' : ''}: the post uses the family name instead.` : ''; };
    say(); g.querySelector('textarea').addEventListener('input', say); }
  ui.seg(g, 'Lines', [['word', 'Run on'], ['line', 'Keep line breaks']], () => P.split, v => P.split = v, true);
  ui.text(g, 'Caption', () => P.caption, v => P.caption = v, 1, F.meta.names[9] || F.meta.names[8] || 'Designer, foundry, year');
  ui.seg(g, 'Labels', [['neutral', 'Neutral'], ['font', 'In the font']], () => P.labels, v => P.labels = v);
  ui.check(g, 'Header and footer', () => P.frame, v => P.frame = v);

  if (isVar()) {
    g = ui.group('Axes', { tag: movingLanes().map(a => a.tag).join(' ') || 'Still', dice: () => { randLanes(); save(); buildPanel(); render(t); } });
    axisLanes(g);
  }

  const md = mode();
  g = ui.group('Pattern', { tag: md.name, dice: () => { randPat(md.pid); save(); buildPanel(); render(t); } });
  ui.seg(g, '', ORDER.map(k => [k, MODES[k].name]), () => P.mode, v => { P.mode = v; restart(); }, true);
  ui.note(g, md.note);
  if (md.pid) {
    const id = md.pid, set = (k, v) => { P.pp = P.pp || {}; P.pp[id] = { ...(P.pp[id] || {}), [k]: v }; };
    for (const q of PT.byId[id].params) {
      const get = () => patParams(id)[q.key];
      if (q.type === 'int') ui.range(g, q.label, get, v => set(q.key, Math.round(v)), q.min, q.max, 1);
      else if (q.type === 'range') ui.range(g, q.label, get, v => set(q.key, v), q.min, q.max, q.step);
      else if (q.type === 'bool') ui.check(g, q.label, get, v => set(q.key, v));
      else ui.seg(g, q.label, q.options, get, v => set(q.key, v));
    }
    if (['space', 'fall', 'flow', 'flap', 'orbits', 'stack', 'modules', 'mosh', 'tracker', 'details', 'ornament', 'fold'].includes(id)) ui.button(g, 'New scatter', () => { P.seed = 1 + Math.floor(Math.random() * 9999); save(); render(t); });
    ui.button(g, 'Defaults', () => { if (P.pp) delete P.pp[id]; save(); buildPanel(); render(t); });
  }
  ui.seg(g, 'Glyphs', [['0', 'Filled'], ['1', 'Outline']], () => P.outline ? '1' : '0', v => P.outline = v === '1');

  g = ui.group('Motion', { tag: P.motion === 'none' ? 'Static' : +P.loop + ' s' });
  ui.seg(g, '', [['play', 'Play'], ['none', 'Static']], () => P.motion, v => { P.motion = v; restart(); }, true);
  if (P.motion === 'play') ui.range(g, 'Loop length, s', () => P.loop, v => P.loop = v, 2, 20, .5);
  else ui.note(g, 'Static: a third into the loop.');

  g = ui.group('Color', { tag: PALS[P.pal] ? PALS[P.pal][0] : 'Custom', dice: () => { randColor(); save(); buildPanel(); render(t); } });
  g.insertAdjacentHTML('beforeend', `<div class="pairs">${PALS.map((p, i) => `<button class="pair${i === P.pal ? ' on' : ''}" data-p="${i}" style="background:conic-gradient(${p[1]} 0 50%,${p[2]} 50% 66.6%,${p[3]} 66.6% 83.3%,${p[4]} 83.3%)" title="${p[0]}" aria-label="${p[0]}"></button>`).join('')}</div>`);
  g.querySelectorAll('.pair').forEach(b => b.onclick = () => { setPal(+b.dataset.p); save(); buildPanel(); render(t); });
  ui.colors(g, [['Ground', () => P.bg, v => { P.bg = v; P.pal = -1; }], ...[0, 1, 2].map(i => [i ? 'Ink ' + (i + 1) : 'Ink', () => P.inks[i], v => { P.inks = P.inks.map((c, k) => k === i ? v : c); P.pal = -1; }])]);
  ui.select(g, 'Paint', [['cycle', 'Three inks in turn'], ['random', 'Three inks at random'], ['accent', 'Accent: the first letter'], ['mono', 'One ink']], () => P.cmode, v => P.cmode = v);
  if (P.cmode === 'random') ui.button(g, 'New mix', () => { P.seed = 1 + Math.floor(Math.random() * 9999); save(); render(t); });
  ui.button(g, 'Swap ground and ink', () => { [P.bg, P.inks[0]] = [P.inks[0], P.bg]; P.pal = -1; save(); buildPanel(); render(t); });
  g = ui.group('Format & Export');
  ui.seg(g, 'Format', Object.keys(FORMATS).map(k => [k, k]), () => P.fmt, v => P.fmt = v);
  ui.seg(g, 'Size', [['1', '1×'], ['2', '2×']], () => String(P.scale), v => P.scale = +v);
  const [fw, fh] = FORMATS[P.fmt];
  ui.note(g, `${fw * P.scale} × ${fh * P.scale} px${P.motion !== 'none' ? `, ${+loopSec().toFixed(2)} s loop` : ''}`);
  ui.button(g, 'Save PNG', exportPNG, 'pri');
  if (P.motion !== 'none') ui.button(g, 'Save MP4', exportMP4);
  /* carousel: the ticked patterns, each with its own settings, today's colours and format (as in Specimen Posts) */
  g.insertAdjacentHTML('beforeend', '<label style="display:block;margin:16px 0 6px;font-weight:600">Carousel</label>');
  g.insertAdjacentHTML('beforeend', `<ul class="slides">${ORDER.map(k => `<li><input type="checkbox" id="sl-${k}" data-k="${k}"${slides().includes(k) ? ' checked' : ''}><span><label for="sl-${k}">${esc(MODES[k].name)}</label></span></li>`).join('')}</ul>`);
  g.querySelectorAll('.slides input').forEach(el => el.onchange = () => { setSlide(el.dataset.k, el.checked); if (P.view === 'all') { $('#all').dataset.keys = ''; drawAll(); } });
  ui.check(g, 'Swap ground and ink on every other slide', () => P.alt, v => P.alt = v);
  ui.note(g, 'Each slide is a pattern with its own settings, in today’s colours and format. Tick slides here or on the cards in All posts.');
  ui.button(g, 'Save carousel (ZIP)', () => exportCarousel(false));
  ui.button(g, 'Save carousel as video (ZIP)', () => exportCarousel(true));
  ui.note(g, P.motion === 'none' ? 'Static: video slides need Play in Motion.' : `Video: one ${+loopSec().toFixed(2)} s MP4 loop per slide.`);
  $('#transport').hidden = P.motion === 'none' || P.view === 'all';
  const mp = $('#bMP4'); if (mp) { mp.disabled = P.motion === 'none'; mp.title = P.motion === 'none' ? 'Static: pick Play for video' : 'Video, one loop'; }
}

/* one lane per axis: drag From (filled) and To (hollow); the orange line is the value right now */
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
      if (sp && Math.abs(l2.to - l2.from) < 1e-6) o.to = l2.from === a.max ? a.min : a.max;
      setLane(a.tag, o);
      save(); buildPanel(); render(t);
    });
  }
}
function moveLaneDots() {
  if (!isVar()) return;
  const ax = axesAt(P.motion === 'play' ? t : 0);
  document.querySelectorAll('.lane').forEach(el => { const a = axis(el.dataset.tag); if (a) el.querySelector('.now').style.left = ((ax[a.tag] - a.min) / (a.max - a.min || 1) * 100) + '%'; });
}

/* ---------- random ---------- */
function randLanes() {
  if (!isVar()) return;
  const on = visAxes(), L = {};
  for (const a of F.meta.axes) {
    let f = a.min, to = a.max;
    if (Math.random() < .5) [f, to] = [to, f];
    L[a.tag] = on.includes(a) ? { from: f, to, speed: pick([1, 2]) } : { from: a.def, to: a.def, speed: 0 };
  }
  P.lanes = P.lanes || {}; P.lanes[F.id] = L;
}
function randPat(id) {
  /* the pattern stays; its settings move around the defaults (Type Patterns' own looks), never to the far ends */
  const o = {};
  for (const q of PT.byId[id].params) {
    if (Math.random() < .4) continue;
    if (q.type === 'bool') o[q.key] = Math.random() < .5;
    else if (q.type === 'select') { if (Math.random() < .5) o[q.key] = pick(q.options)[0]; }
    else {
      let lo = q.min, hi = q.max;
      if (id === 'fall' && q.key === 'count') hi = Math.min(hi, 80);
      /* Board: flips stay slow */
      if (id === 'flap' && q.key === 'steps') { lo = 2; hi = 4; }
      if (id === 'flap' && q.key === 'dur') { lo = .55; hi = .85; }
      if (id === 'flap' && q.key === 'turns') hi = 2;
      if (id === 'stack' && q.key === 'len') lo = .4;
      if (id === 'ornament' && q.key === 'over') { lo = -.05; hi = .12; }
      if (id === 'pages' && q.key === 'pages') { lo = 5; hi = 11; }
      if (id === 'pages' && q.key === 'lines') hi = 3;
      if (id === 'fold' && q.key === 'travel') { lo = 1; hi = 2; }
      if (id === 'fold' && q.key === 'swim') { lo = -1; hi = 1; }
      if (id === 'ornament' && q.key === 'count') { lo = 4; hi = 10; }
      if (id === 'ornament' && q.key === 'poses') { lo = 3; hi = 5; }
      if (id === 'details' && q.key === 'zoom') { lo = 1.4; hi = 3.4; }
      if (id === 'space' && q.key === 'count') hi = Math.min(hi, 220);
      const v = clamp(q.def + (Math.random() * 2 - 1) * (hi - lo) * .3, lo, hi);
      o[q.key] = q.type === 'int' ? Math.round(v) : Math.round(v / q.step) * q.step;
    }
  }
  P.pp = P.pp || {}; P.pp[id] = o; P.seed = 1 + Math.floor(Math.random() * 9999);
}
function randColor() {
  setPal(Math.floor(Math.random() * PALS.length));
  P.cmode = pick(['cycle', 'cycle', 'cycle', 'random', 'random', 'accent']); P.seed = 1 + Math.floor(Math.random() * 9999);
}
function randAll() {
  /* Random never changes the pattern: only its settings, the lanes and the colours */
  randPat(mode().pid); randLanes(); randColor();
  save(); buildPanel(); render(t); toast(mode().name + ', ' + PALS[P.pal][0]);
}

/* ---------- export ---------- */
const fname = ext => `${(F.family || 'font').replace(/[^\w-]+/g, '-').toLowerCase()}-kinetic-${P.mode}-${FORMATS[P.fmt].join('x')}.${ext}`;
async function exportPNG() {
  render(t, P.scale, P.motion === 'none');
  download(await canvasBlob(cv), fname('png'));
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

const slides = () => (Array.isArray(P.slides) ? P.slides : ORDER).filter(k => MODES[k]);
const setSlide = (k, on) => { const cur = slides(); P.slides = on ? ORDER.filter(x => x === k || cur.includes(x)) : cur.filter(x => x !== k); save(); };
async function exportCarousel(video) {
  const list = slides();
  if (!list.length) return toast('Tick at least one slide.');
  if (video && P.motion === 'none') return toast('Static: pick Play in Motion for video.');
  const keep = { mode: P.mode, bg: P.bg, inks: [...P.inks] }, files = [], was = playing;
  const busy = document.createElement('div'); busy.className = 'busy'; busy.textContent = 'Saving…'; document.body.appendChild(busy);
  playing = false; exporting = true;
  try {
    for (let i = 0; i < list.length; i++) {
      const k = list[i], base = `${String(i + 1).padStart(2, '0')}-${k.replace(/^p-/, '')}`;
      P.mode = k; P.bg = keep.bg; P.inks = [...keep.inks];
      if (P.alt && i % 2) [P.bg, P.inks[0]] = [P.inks[0], P.bg];
      if (video) {
        const say = q => busy.textContent = `Encoding slide ${i + 1} of ${list.length}… ${Math.round(q * 100)}%`; say(0);
        render(0, P.scale); /* size the canvas before the encoder reads it */
        files.push({ name: base + '.mp4', blob: await recordMP4(cv, x => render(x, P.scale), loopSec(), 30, say) });
      } else {
        busy.textContent = `Slide ${i + 1} of ${list.length}…`;
        render(t, P.scale, P.motion === 'none');
        files.push({ name: base + '.png', blob: await canvasBlob(cv) });
      }
    }
  } catch (e) { toast(e.message); files.length = 0; }
  Object.assign(P, keep); busy.remove(); exporting = false; playing = was; render(t);
  if (!files.length) return;
  download(await zip(files), `${(F.family || 'font').replace(/[^\w-]+/g, '-').toLowerCase()}-kinetic-carousel${video ? '-video' : ''}-${FORMATS[P.fmt].join('x')}.zip`);
  toast(`${files.length} ${video ? 'videos' : 'slides'} saved`);
}

/* ---------- all posts: every mode; cards stand still, the card under the pointer plays ---------- */
const cards = () => ORDER.map(k => [k, MODES[k].name, { mode: k }]);
function setView(v) {
  P.view = v; save();
  $('#bView').firstChild.textContent = v === 'all' ? 'One post' : 'All posts';
  $('#all').hidden = v !== 'all'; document.querySelector('.view').hidden = v === 'all';
  $('#transport').hidden = v === 'all' || P.motion === 'none';
  restart(); hot = null;
  if (v === 'all') drawAll(); else render(t);
}
let hot = null;
function drawAll(sec = null, only = null) {
  if (exporting) return;
  if (!F) return;
  const host = $('#all'), list = cards(), keys = list.map(c => c[1]).join() + P.fmt;
  if (host.dataset.keys !== keys) {
    host.dataset.keys = keys; only = null; sec = null;
    host.innerHTML = list.map(([k, n]) => `<figure class="card" data-k="${k}"><button class="thumb" aria-label="${esc(n)}"><canvas></canvas></button><figcaption><span>${esc(n)}</span><label><input type="checkbox" data-sl="${k}"${slides().includes(k) ? ' checked' : ''}> In carousel</label></figcaption></figure>`).join('');
  }
  const [fw, fh] = FORMATS[P.fmt], tw = 480, th = Math.round(tw * fh / fw);
  const keep = Object.fromEntries(Object.keys(DEF).map(k => [k, P[k]])), keepT = t;
  host.querySelectorAll('.card').forEach(card => {
    const c = list.find(x => x[0] === card.dataset.k); if (!c) return;
    if (only && c[0] !== only) return;
    Object.assign(P, c[2]);
    /* the carousel's every other slide with ground and ink swapped, as it will be saved */
    if (P.alt && slides().indexOf(c[0]) % 2 === 1) { P.inks = [P.bg, P.inks[1], P.inks[2]]; P.bg = keep.inks[0]; }
    if (sec == null || P.motion === 'none') render(0, tw / fw, P.motion === 'none' || 'card'); else render(((sec / loopSec()) % 1 + 1) % 1, tw / fw);
    Object.assign(P, keep);
    const cn = card.querySelector('canvas');
    if (cn.width !== tw || cn.height !== th) { cn.width = tw; cn.height = th; }
    cn.getContext('2d').drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, tw, th);
    card.classList.toggle('on', c[2].mode === P.mode);
  });
  t = keepT;
}
const pickCard = k => { const c = cards().find(x => x[0] === k); if (!c) return; Object.assign(P, c[2]); save(); buildPanel(); };
$('#all').addEventListener('click', e => { const sl = e.target.closest('[data-sl]'); if (sl) { setSlide(sl.dataset.sl, sl.checked); buildPanel(); return; } if (e.target.closest('figcaption label')) return; const card = e.target.closest('.card'); if (card) { pickCard(card.dataset.k); hot = null; drawAll(); hot = card.dataset.k; } });
$('#all').addEventListener('pointerover', e => { const card = e.target.closest('.card'); const k = card ? card.dataset.k : null; if (k === hot) return; const was = hot; hot = k; if (was) drawAll(null, was); if (k) t0 = performance.now(); });
$('#all').addEventListener('pointerleave', () => { const was = hot; hot = null; if (was) drawAll(null, was); });
$('#all').addEventListener('dblclick', e => { const card = e.target.closest('.card'); if (card) { pickCard(card.dataset.k); setView('one'); } });

/* ---------- start ---------- */
function stepMode(d) {
  const i = ORDER.indexOf(P.mode);
  P.mode = ORDER[(i + d + ORDER.length) % ORDER.length];
  save(); buildPanel(); restart(); render(t);
}
const S = shell({
  tool: 'kinetic',
  buttons: [{ label: P.view === 'all' ? 'One post' : 'All posts', key: 'A', id: 'bView', run: () => F && setView(P.view === 'all' ? 'one' : 'all') }, { label: 'Random', key: 'R', run: () => F && randAll() }, { label: 'PNG', run: () => F && exportPNG() }, { label: 'MP4', id: 'bMP4', title: 'Video, one loop', run: () => F && P.motion !== 'none' && exportMP4() }],
  onFont: (f, fam) => {
    F = f; FAM = fam || (f ? [f] : []);
    $('#empty').hidden = !!f;
    document.querySelector('.view').hidden = !f || P.view === 'all'; $('#all').hidden = !f || P.view !== 'all';
    if (!f) { buildPanel(); $('#transport').hidden = true; return; }
    /* a font opens moving: a variable font runs its axes */
    P.motion = 'play';
    if (isVar()) ensureLane();
    buildPanel(); restart(); $('#all').dataset.keys = '';
    setView(P.view || 'one');
    document.fonts.load('500 20px Inter').then(() => P.view === 'all' ? drawAll() : render(t));
  },
});
document.querySelector('[data-open]').onclick = () => S.open();
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!F) return;
  if (e.key === 'r' || e.key === 'R') randAll();
  if (e.key === 'a' || e.key === 'A') setView(P.view === 'all' ? 'one' : 'all');
  if (e.key === ' ') { e.preventDefault(); $('#play').click(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stepMode(e.key === 'ArrowRight' ? 1 : -1); }
});
S.start();
