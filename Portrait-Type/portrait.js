/* Portrait Type — faces put together at random from the font's own glyphs, in different compositions.
   The shapes, the people and the posts are in posts.js; this file is the shell, the panel, All posts and the export. PNG, MP4 loop or a carousel. */
import { $, esc, clamp, shell, panel, toast, download, canvasBlob, recordMP4, FORMATS, zip } from '../shared/core.js';
import { POSTS, PARTS, label, setFont, drawPost, glyphsOf, real } from './posts.js';
const KEY = 'portrait.v2';
const DEF = { post: 'portrait', view: 'all', seed: 1, past: [], parts: {}, fmt: '4:5', pal: 0, bg: '#8CC8F2', ink: '#17141C', frame: true, speed: 1, axis: {}, scale: 1, slides: null, alt: false, shut: ['Color', 'Format & Export'] };
let P = Object.assign(structuredClone(DEF), JSON.parse(localStorage.getItem(KEY) || '{}'));
if (!FORMATS[P.fmt]) P.fmt = '4:5';
if (!POSTS.some(p => p.id === P.post)) P.post = 'portrait';
const save = () => localStorage.setItem(KEY, JSON.stringify(P));

const cv = $('#cv'), ctx = cv.getContext('2d');
let F = null, t = 0, playing = true, exporting = false;

/* ground and ink, nothing else: the first is the sky, the rest are the pairs of the other tools */
const PAIRS = [
  ['Sky', '#8CC8F2', '#17141C'], ['Tiger', '#FF8A3D', '#17120D'], ['Flamingo', '#FF9FC0', '#7A0F2B'], ['Forest', '#0E5E3A', '#E7EAD2'], ['Sage', '#E7EAD2', '#0E5E3A'],
  ['Cobalt', '#2433E8', '#F1EFE8'], ['Paper', '#F1EFE8', '#2433E8'], ['Signal', '#E8392C', '#F7CDD2'], ['Blush', '#F7CDD2', '#E8392C'],
  ['Black', '#000000', '#E9E7DD'], ['Bone', '#E9E7DD', '#000000'], ['Navy', '#10204A', '#F1EFE8'], ['Ice', '#DCE6EE', '#10204A'],
  ['Night', '#141B2E', '#9FB4FF'], ['Teal', '#0F6E70', '#F6E7C8'], ['Yolk', '#F4C430', '#1A1A1A'], ['Plum', '#3B1F4A', '#F2B8A2'],
  ['Mint', '#BDEBD2', '#0B3D2A'], ['Rust', '#9C3D1C', '#F4DCC4'], ['Lemon', '#FFF27A', '#2433E8'], ['Lilac', '#C9B8F2', '#2A1660'],
];
const setPal = i => { P.pal = i; [, P.bg, P.ink] = PAIRS[i]; };
const post = () => POSTS.find(p => p.id === P.post);
const loopSec = (id = P.post) => POSTS.find(p => p.id === id).D / P.speed;

/* ---------- the axis the faces breathe with: weight if the font has it ---------- */
const visAxes = () => { const v = F.meta.axes.filter(a => !a.hidden); return v.length ? v : F.meta.axes; };
function axis() {
  if (!F || !F.meta.axes.length) return null;
  const s = (P.axis || {})[F.id], a = visAxes().find(x => s && x.tag === s.tag) || visAxes().find(x => x.tag === 'wght') || visAxes()[0];
  return s && s.tag === a.tag ? { tag: a.tag, from: clamp(s.from, a.min, a.max), to: clamp(s.to, a.min, a.max) } : { tag: a.tag, from: a.min, to: a.max };
}
const setAxis = o => { P.axis = { ...(P.axis || {}), [F.id]: { ...axis(), ...o } }; };

function render(x, k = 1, id = P.post) {
  if (!F) return;
  t = x;
  setFont(F, axis());
  const [w, h] = FORMATS[P.fmt], pw = Math.round(w * k), ph = Math.round(h * k);
  if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  drawPost(ctx, id, x, pw, ph, P);
}

/* ---------- clock ---------- */
let t0 = performance.now(), lastAll = 0, hot = null;
function frame(now) {
  requestAnimationFrame(frame);
  if (exporting || !F) return;
  if (P.view === 'all') { if (hot && playing && now - lastAll > 30) { lastAll = now; drawCard(hot, ((now - t0) / 1000 / loopSec(hot)) % 1); } return; }
  if (playing) { const T = loopSec(); render(((now - t0) / 1000 / T) % 1); $('#scrub').value = t; $('#time').textContent = (t * T).toFixed(1) + ' s'; }
}
requestAnimationFrame(frame);
$('#play').onclick = () => { playing = !playing; $('#play').textContent = playing ? 'Pause' : 'Play'; t0 = performance.now() - t * loopSec() * 1000; };
$('#scrub').oninput = e => { playing = false; $('#play').textContent = 'Play'; render(+e.target.value); $('#time').textContent = (t * loopSec()).toFixed(1) + ' s'; };
const restart = () => { t0 = performance.now(); playing = true; $('#play').textContent = 'Pause'; };
const refresh = () => { if (P.view === 'all') drawAll(); else render(t); };

/* ---------- panel ---------- */
function buildPanel() {
  const ui = panel($('#panel'), rebuild => { save(); if (rebuild) buildPanel(); refresh(); });
  if (!F) return;
  const grp = ui.group.bind(ui);
  ui.group = (title, o = {}) => {
    const body = grp(title, { ...o, open: !(P.shut || []).includes(title) });
    body.parentElement.querySelector('.gh').addEventListener('click', () => { const sh = new Set(P.shut || []); sh.has(title) ? sh.delete(title) : sh.add(title); P.shut = [...sh]; save(); });
    return body;
  };
  const a = axis();
  let g;
  if (a) {
    const m = F.meta.axes.find(x => x.tag === a.tag), st = m.max - m.min > 20 ? 1 : .01;
    g = ui.group('Axes', { tag: a.tag });
    if (visAxes().length > 1) ui.select(g, 'Axis', visAxes().map(x => [x.tag, `${x.name || x.tag} · ${x.tag}`]), () => a.tag, v => { const x = F.meta.axes.find(q => q.tag === v); P.axis = { ...(P.axis || {}), [F.id]: { tag: v, from: x.min, to: x.max } }; }, true);
    ui.range(g, 'Light', () => axis().from, v => setAxis({ from: v }), m.min, m.max, st);
    ui.range(g, 'Heavy', () => axis().to, v => setAxis({ to: v }), m.min, m.max, st);
  }

  g = ui.group('Post', { tag: post().name });
  ui.seg(g, '', POSTS.map(p => [p.id, p.name]), () => P.post, v => { P.post = v; restart(); }, true);
  { const miss = glyphsOf(P.post, P).filter(c => real(c) !== c);
    if (miss.length) ui.note(g, `${esc(F.family)} has no ${esc(miss.join(' '))}: other glyphs stand in.`); }
  ui.check(g, 'Glyphs and font name at the bottom', () => P.frame, v => P.frame = v);

  /* one part can be the same for everybody, the rest stays random */
  const locked = PARTS.filter(([id]) => (P.parts[id] || 'any') !== 'any');
  g = ui.group('Face', { tag: locked.length ? locked.length + ' locked' : 'Random', dice: () => randFaces() });
  PARTS.forEach(([id, name, set, odds]) => ui.select(g, name, [['any', 'Random'], ...(odds < 1 || id === 'hair' ? [['none', 'None']] : []), ...Object.keys(set).map(k => [k, label(set, k) + '  ' + k])], () => P.parts[id] || 'any', v => { P.parts = { ...P.parts, [id]: v }; }, true));
  if (locked.length) ui.button(g, 'Unlock all parts', () => { P.parts = {}; save(); buildPanel(); refresh(); });
  if (P.past.length) ui.button(g, 'Back to the previous faces', () => { P.seed = P.past.pop(); save(); buildPanel(); refresh(); });

  g = ui.group('Motion', { tag: +loopSec().toFixed(1) + ' s' });
  ui.range(g, 'Speed', () => P.speed, v => P.speed = v || 1, .5, 2, .25);

  g = ui.group('Color', { tag: PAIRS[P.pal] ? PAIRS[P.pal][0] : 'Custom', dice: () => { randColor(); } });
  g.insertAdjacentHTML('beforeend', `<div class="pairs">${PAIRS.map((p, i) => `<button class="pair${i === P.pal ? ' on' : ''}" data-p="${i}" style="--a:${p[1]};--b:${p[2]}" title="${p[0]}" aria-label="${p[0]}"></button>`).join('')}</div>`);
  g.querySelectorAll('.pair').forEach(b => b.onclick = () => { setPal(+b.dataset.p); save(); buildPanel(); refresh(); });
  ui.colors(g, [['Ground', () => P.bg, v => { P.bg = v; P.pal = -1; }], ['Ink', () => P.ink, v => { P.ink = v; P.pal = -1; }]]);
  ui.button(g, 'Swap ground and ink', () => { [P.bg, P.ink] = [P.ink, P.bg]; P.pal = PAIRS.findIndex(p => p[1] === P.bg && p[2] === P.ink); save(); buildPanel(); refresh(); });

  g = ui.group('Format & Export');
  ui.seg(g, 'Format', Object.keys(FORMATS).map(k => [k, k]), () => P.fmt, v => P.fmt = v, true);
  ui.seg(g, 'Size', [['1', '1×'], ['2', '2×']], () => String(P.scale), v => P.scale = +v, true);
  const [fw, fh] = FORMATS[P.fmt];
  ui.note(g, `${fw * P.scale} × ${fh * P.scale} px, ${+loopSec().toFixed(2)} s loop`);
  ui.button(g, 'Save MP4', exportMP4, 'pri');
  ui.button(g, 'Save PNG', exportPNG);
  g.insertAdjacentHTML('beforeend', '<label style="display:block;margin:16px 0 6px;font-weight:600">Carousel</label>');
  g.insertAdjacentHTML('beforeend', `<ul class="slides">${POSTS.map(p => `<li><input type="checkbox" id="sl-${p.id}" data-k="${p.id}"${slides().includes(p.id) ? ' checked' : ''}><span><label for="sl-${p.id}">${esc(p.name)}</label></span></li>`).join('')}</ul>`);
  g.querySelectorAll('.slides input').forEach(el => el.onchange = () => { setSlide(el.dataset.k, el.checked); if (P.view === 'all') { $('#all').dataset.keys = ''; drawAll(); } });
  ui.check(g, 'Swap ground and ink on every other slide', () => P.alt, v => P.alt = v);
  ui.button(g, 'Save carousel as video (ZIP)', () => exportCarousel(true));
  ui.button(g, 'Save carousel (ZIP)', () => exportCarousel(false));
  ui.note(g, 'Video: one MP4 loop per slide. Tick slides here or on the cards of All posts.');
  $('#transport').hidden = P.view === 'all';
}

/* Random keeps the composition, the colours and the locked parts: only the people change */
function randFaces() { P.past = [...P.past, P.seed].slice(-30); P.seed = 1 + Math.floor(Math.random() * 999999); save(); buildPanel(); refresh(); }
function randColor() { let i; do i = Math.floor(Math.random() * PAIRS.length); while (i === P.pal); setPal(i); save(); buildPanel(); refresh(); toast(PAIRS[i][0]); }

/* ---------- export ---------- */
const slug = () => (F.family || 'font').replace(/[^\w-]+/g, '-').toLowerCase();
const fname = ext => `${slug()}-portraits-${P.post}-${P.seed}-${FORMATS[P.fmt].join('x')}.${ext}`;
const busyBox = s => { const b = document.createElement('div'); b.className = 'busy'; b.textContent = s; document.body.appendChild(b); return b; };
async function exportPNG() {
  exporting = true; const keep = t;
  render(P.view === 'all' ? 0 : keep, P.scale); download(await canvasBlob(cv), fname('png'));
  exporting = false; render(keep); refresh();
}
async function exportMP4() {
  const busy = busyBox('Encoding video…'), keep = t; exporting = true;
  try {
    render(0, P.scale); /* size the canvas before the encoder reads it */
    download(await recordMP4(cv, x => render(x, P.scale), loopSec(), 30, p => busy.textContent = `Encoding video… ${Math.round(p * 100)}%`), fname('mp4'));
  } catch (e) { toast(e.message); }
  busy.remove(); exporting = false; render(keep); refresh();
}
const slides = () => Array.isArray(P.slides) ? P.slides.filter(k => POSTS.some(p => p.id === k)) : POSTS.map(p => p.id);
const setSlide = (k, on) => { const cur = slides(); P.slides = POSTS.map(p => p.id).filter(x => x === k ? on : cur.includes(x)); save(); };
async function exportCarousel(video) {
  const list = slides(); if (!list.length) return toast('Tick at least one slide.');
  const keep = { post: P.post, bg: P.bg, ink: P.ink }, files = [], busy = busyBox('Saving…'), kt = t; exporting = true;
  try {
    for (let i = 0; i < list.length; i++) {
      const base = `${String(i + 1).padStart(2, '0')}-${list[i]}`;
      Object.assign(P, keep, { post: list[i] }); if (P.alt && i % 2) [P.bg, P.ink] = [P.ink, P.bg];
      const say = q => busy.textContent = `Encoding slide ${i + 1} of ${list.length}… ${Math.round(q * 100)}%`; say(0);
      render(0, P.scale);
      files.push(video ? { name: base + '.mp4', blob: await recordMP4(cv, x => render(x, P.scale), loopSec(), 30, say) } : { name: base + '.png', blob: await canvasBlob(cv) });
    }
  } catch (e) { toast(e.message); files.length = 0; }
  Object.assign(P, keep); busy.remove(); exporting = false; render(kt); refresh();
  if (!files.length) return;
  download(await zip(files), `${slug()}-portraits-carousel${video ? '-video' : ''}-${FORMATS[P.fmt].join('x')}.zip`);
  toast(`${files.length} ${video ? 'videos' : 'slides'} saved`);
}

/* ---------- all posts: cards stand still on their cover, the one under the pointer plays ---------- */
function drawCard(id, x) {
  const card = $('#all').querySelector(`[data-k="${id}"]`); if (!card || exporting) return;
  const [fw, fh] = FORMATS[P.fmt], tw = 480, th = Math.round(tw * fh / fw), keep = t, b = P.bg, i = P.ink;
  if (P.alt && slides().indexOf(id) % 2 === 1) [P.bg, P.ink] = [i, b];
  render(x, tw / fw, id); P.bg = b; P.ink = i; t = keep;
  const c = card.querySelector('canvas'); if (c.width !== tw || c.height !== th) { c.width = tw; c.height = th; }
  c.getContext('2d').drawImage(cv, 0, 0, cv.width, cv.height, 0, 0, tw, th);
}
function drawAll() {
  if (exporting || !F) return;
  const host = $('#all');
  if (!host.dataset.keys) {
    host.dataset.keys = '1';
    host.innerHTML = POSTS.map(p => `<figure class="card" data-k="${p.id}"><button class="thumb" aria-label="${esc(p.name)}"><canvas></canvas></button><figcaption><span>${esc(p.name)}</span><label><input type="checkbox" data-sl="${p.id}"${slides().includes(p.id) ? ' checked' : ''}> In carousel</label></figcaption></figure>`).join('');
  }
  POSTS.forEach(p => { drawCard(p.id, 0); host.querySelector(`[data-k="${p.id}"]`).classList.toggle('on', p.id === P.post); });
}
const pickCard = k => { P.post = k; save(); buildPanel(); document.querySelectorAll('#all .card').forEach(c => c.classList.toggle('on', c.dataset.k === k)); };
$('#all').addEventListener('click', e => { const sl = e.target.closest('[data-sl]'); if (sl) { setSlide(sl.dataset.sl, sl.checked); buildPanel(); if (P.alt) drawAll(); return; } if (e.target.closest('figcaption label')) return; const card = e.target.closest('.card'); if (card) pickCard(card.dataset.k); });
$('#all').addEventListener('pointerover', e => { const card = e.target.closest('.card'), k = card ? card.dataset.k : null; if (k === hot) return; const was = hot; hot = k; if (was) drawCard(was, 0); if (k) { playing = true; t0 = performance.now(); } });
$('#all').addEventListener('pointerleave', () => { const was = hot; hot = null; if (was) drawCard(was, 0); });
$('#all').addEventListener('dblclick', e => { const card = e.target.closest('.card'); if (card) { pickCard(card.dataset.k); setView('one'); } });

function setView(v) {
  P.view = v; save(); hot = null;
  $('#bView').firstChild.textContent = v === 'all' ? 'One post' : 'All posts';
  $('#all').hidden = v !== 'all'; document.querySelector('.view').hidden = v === 'all'; $('#transport').hidden = v === 'all';
  restart(); if (v === 'all') drawAll(); else render(0);
}
function step(d) { const i = POSTS.indexOf(post()); P.post = POSTS[(i + d + POSTS.length) % POSTS.length].id; save(); buildPanel(); restart(); refresh(); }

/* ---------- start ---------- */
const S = shell({
  tool: 'portrait',
  buttons: [{ label: P.view === 'all' ? 'One post' : 'All posts', key: 'A', id: 'bView', run: () => F && setView(P.view === 'all' ? 'one' : 'all') }, { label: 'Random', key: 'R', title: 'Other faces, same composition', run: () => F && randFaces() }, { label: 'PNG', run: () => F && exportPNG() }, { label: 'MP4', title: 'Video, one loop', run: () => F && exportMP4() }],
  onFont: f => {
    F = f; $('#empty').hidden = !!f;
    if (!f) { document.querySelector('.view').hidden = $('#all').hidden = $('#transport').hidden = true; buildPanel(); return; }
    setFont(F, axis()); buildPanel(); setView(P.view);
  },
});
document.querySelector('[data-open]').onclick = () => S.open();
addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey || !F || exporting) return;
  if (e.key === 'r' || e.key === 'R') randFaces();
  if (e.key === 'c' || e.key === 'C') randColor();
  if (e.key === 'a' || e.key === 'A') setView(P.view === 'all' ? 'one' : 'all');
  if (e.key === ' ') { e.preventDefault(); $('#play').click(); }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
});
S.start();
