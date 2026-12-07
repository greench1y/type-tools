/* Font Bench — shell and tools.
   One font, one control panel (same groups in the same order on every tool), tools as tabs.
   A tool lists which panel groups it uses; the others dim but stay where they are. */
(function () {
'use strict';
const D = window.FBData, $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = 'fontbench.v1';
const hex = cp => 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
const num = n => n == null ? '—' : (Math.round(n * 100) / 100).toLocaleString('en-US');

/* ---------- state ---------- */
const S = Object.assign({ kernScript: 'Latin', tool: 'overview', text: 'Hamburgefonstiv', size: 96, track: 0, lead: 1.15, dark: false, fontId: null, kernFilter: '', axisX: null, axisY: null }, JSON.parse(localStorage.getItem(KEY) || '{}'));
S.axes = {}; S.feats = {};
let F = null;            // the open font (FontFile object)
let lib = [];            // [{id,name,file,index}] without data
let sel = null;          // selected glyph in Glyphs (code point)
const save = () => { const { axes, feats, ...rest } = S; localStorage.setItem(KEY, JSON.stringify(rest)); };

/* ---------- storage ---------- */
const db = new Promise((res, rej) => { const r = indexedDB.open('fontbench', 1); r.onupgradeneeded = () => r.result.createObjectStore('fonts', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const d = await db; return new Promise((res, rej) => { const t = d.transaction('fonts', mode), st = t.objectStore('fonts'); const q = fn(st); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
const dbAll = () => tx('readonly', st => st.getAll());
const dbGet = id => tx('readonly', st => st.get(id));
const dbPut = rec => tx('readwrite', st => st.put(rec));
const dbDel = id => tx('readwrite', st => st.delete(id));

/* ---------- font faces in the page ---------- */
const faces = new Map();
async function ensureFace(id, buf) {
  if (faces.has(id)) return faces.get(id);
  const p = (async () => { const ff = new FontFace('FB-' + id, buf); await ff.load(); document.fonts.add(ff); return 'FB-' + id; })();
  faces.set(id, p);
  try { return await p; } catch (e) { faces.delete(id); throw e; }
}

/* ---------- styling helpers ---------- */
const fvs = (over) => { const a = Object.assign({}, S.axes, over); const k = Object.keys(a); return k.length ? k.map(t => `"${t}" ${+a[t].toFixed(2)}`).join(', ') : 'normal'; };
const ffs = (over) => { const a = Object.assign({}, S.feats, over); const k = Object.keys(a); return k.length ? k.map(t => `"${t}" ${a[t]}`).join(', ') : 'normal'; };
const styleVars = () => {
  const st = $('#stage').style;
  st.setProperty('--fvs', fvs()); st.setProperty('--ffs', ffs());
  st.setProperty('--size', S.size + 'px'); st.setProperty('--track', S.track / 1000 + 'em'); st.setProperty('--lead', S.lead);
  st.setProperty('--gs', Math.max(18, Math.min(110, S.size * .5)) + 'px');
  $('#stage').classList.toggle('dark', S.dark);
};
const chars = s => [...s].filter(c => F && (F.cmap.has(c.codePointAt(0)) || /\s/.test(c))).join('');

/* ---------- tools ---------- */
const ALL = ['text', 'size', 'spacing', 'axes', 'feats'];
const TOOLS = [
  { id: 'overview', name: 'Overview', uses: ['text', 'axes', 'feats'], render: renderOverview },
  { id: 'glyphs', name: 'Glyphs', uses: ['size', 'axes', 'feats'], render: renderGlyphs },
  { id: 'features', name: 'Features', uses: ['text', 'size', 'spacing', 'axes', 'feats'], render: renderFeatures },
  { id: 'axes', name: 'Axes', uses: ['text', 'size', 'spacing', 'axes', 'feats'], render: renderAxes, live: true, panel: axesPanel },
  { id: 'spacing', name: 'Spacing', uses: ['size', 'axes', 'feats'], render: renderSpacing, panel: spacingPanel },
  { id: 'text', name: 'Text', uses: ALL, render: renderText },
];
const tool = () => TOOLS.find(t => t.id === S.tool) || TOOLS[0];

function renderTabs() {
  $('#tools').innerHTML = TOOLS.map((t, i) => `<button class="tab" role="tab" data-t="${t.id}" aria-selected="${t.id === S.tool}">${t.name}<kbd>${i + 1}</kbd></button>`).join('');
}
$('#tools').addEventListener('click', e => { const b = e.target.closest('.tab'); if (b) go(b.dataset.t); });
function go(id) { S.tool = id; save(); renderTabs(); renderPanel(); render(); $('#stage').scrollTop = 0; }

function render() {
  const st = $('#stage');
  styleVars();
  if (!F) { st.innerHTML = emptyHTML(); return; }
  st.style.setProperty('--ff', `"FB-${S.fontId}", "Adobe NotDef", system-ui`);
  tool().render(st);
}
let rq = 0;
const rerender = () => { cancelAnimationFrame(rq); rq = requestAnimationFrame(render); };

function emptyHTML(err) {
  const local = 'queryLocalFonts' in window;
  return `<div class="empty"><h1>Open a font to test it</h1>
  <p>Drop a TTF, OTF, TTC, WOFF or WOFF2 anywhere on this page. Every tool reads the font itself: its glyphs, OpenType features, variable axes and kerning.</p>
  <div class="acts"><button class="bigbtn pri" data-act="open">Open font file</button>${local ? '<button class="bigbtn" data-act="local">Use an installed font</button>' : ''}</div>
  ${err ? `<p class="err">${esc(err)}</p>` : ''}</div>`;
}

/* ---------- the shared panel ---------- */
function renderPanel() {
  const p = $('#panel'), t = tool(), u = g => (F && t.uses.includes(g)) ? '' : ' off';
  const axes = F ? F.axes.filter(a => !a.hidden) : [];
  const feats = F ? [...F.features.keys()].filter(k => !D.REQUIRED.has(k) && k !== 'aalt' && k !== 'size').sort(featOrder) : [];
  p.innerHTML = `
  <div class="grp${u('text')}"><h3>Text</h3>
    <textarea id="p-text" spellcheck="false">${esc(S.text)}</textarea>
    <div class="chips" id="p-presets">
      <button class="chip" data-tx="Hamburgefonstiv">Hamburg</button>
      <button class="chip" data-tx="ABCDEFGHIJKLMNOPQRSTUVWXYZ">A–Z</button>
      <button class="chip" data-tx="abcdefghijklmnopqrstuvwxyz">a–z</button>
      <button class="chip" data-tx="0123456789">0–9</button>
      <button class="chip" data-tx="pangram">Pangram</button>
      <button class="chip" data-tx="АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ">А–Я</button>
    </div></div>
  <div class="grp${u('size')}"><h3>Size</h3>${slider('size', 'Size', 8, 400, 1, S.size, 'px')}</div>
  <div class="grp${u('spacing')}"><h3>Spacing</h3>${slider('track', 'Tracking', -150, 400, 1, S.track, '‰')}${slider('lead', 'Leading', .6, 3, .01, S.lead, '×')}</div>
  <div class="grp${u('axes')}"><h3>Axes ${axes.length ? '<button data-act="axreset">Reset</button>' : '<small>not variable</small>'}</h3>
    ${F && F.instances.length ? `<select id="p-inst"><option value="">Named instance…</option>${F.instances.map((n, i) => `<option value="${i}">${esc(n.name)}</option>`).join('')}</select><div style="height:10px"></div>` : ''}
    ${axes.map(a => slider('ax:' + a.tag, `${a.name} <span>${a.tag}</span>`, a.min, a.max, (a.max - a.min) > 20 ? 1 : .01, S.axes[a.tag] != null ? S.axes[a.tag] : a.def, '')).join('')}</div>
  <div class="grp${u('feats')}"><h3>Features ${feats.length ? `<small>${feats.length} switches</small>` : '<small>none</small>'}</h3>
    <div class="chips" id="p-feats">${feats.map(k => `<button class="chip${featOn(k) ? ' on' : ''}" data-f="${k}" title="${esc(featTitle(k))}">${k}</button>`).join('')}</div>
    ${feats.length ? '<p class="hint">Switches apply to every tool.</p>' : ''}</div>
  <div class="grp"><h3>Sheet</h3><div class="seg" id="p-sheet"><button data-d="0" class="${S.dark ? '' : 'on'}">Black on white</button><button data-d="1" class="${S.dark ? 'on' : ''}">White on black</button></div></div>
  ${F && t.panel ? `<div class="grp" id="p-tool"></div>` : ''}`;
  if (F && t.panel) t.panel($('#p-tool'));
}
const featOn = k => k in S.feats ? !!S.feats[k] : D.DEFAULT_ON.has(k);
const featTitle = k => { const f = F && F.features.get(k); return D.featureName(k) + (f && f.uiName ? ': ' + f.uiName : ''); };
const featOrder = (a, b) => (D.DEFAULT_ON.has(b) - D.DEFAULT_ON.has(a)) || a.localeCompare(b);
function slider(id, label, min, max, step, val, unit) {
  return `<div class="sl"><label>${label}</label><input type="range" data-s="${id}" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${label.replace(/<[^>]+>/g, '')}"><input type="number" data-s="${id}" min="${min}" max="${max}" step="${step}" value="${+(+val).toFixed(2)}" aria-label="${label.replace(/<[^>]+>/g, '')} ${unit}"></div>`;
}
function setSlider(id, v) {
  v = +v;
  if (id === 'size') S.size = v; else if (id === 'track') S.track = v; else if (id === 'lead') S.lead = v;
  else if (id.startsWith('ax:')) S.axes[id.slice(3)] = v;
  document.querySelectorAll(`[data-s="${id}"]`).forEach(el => { if (+el.value !== v) el.value = el.type === 'number' ? +v.toFixed(2) : v; });
  save(); styleVars();
  if (id.startsWith('ax:') && tool().live) rerender();
  if (id.startsWith('ax:') && S.tool === 'glyphs') drawInspector();
  if (id === 'size' && S.tool === 'overview') rerender();
}
$('#panel').addEventListener('input', e => {
  const s = e.target.dataset.s;
  if (s) { if (e.target.value !== '') setSlider(s, e.target.value); return; }
  if (e.target.id === 'p-text') { S.text = e.target.value; save(); rerender(); }
  if (e.target.id === 'p-kf') { S.kernFilter = e.target.value; save(); rerender(); }
});
$('#panel').addEventListener('change', e => {
  if (e.target.id === 'p-inst' && e.target.value !== '') { setAxes(F.instances[+e.target.value].coords); e.target.value = ''; }
  if (e.target.id === 'p-ax' || e.target.id === 'p-ay') { S[e.target.id === 'p-ax' ? 'axisX' : 'axisY'] = e.target.value; save(); rerender(); }
});
$('#panel').addEventListener('click', e => {
  const c = e.target.closest('button'); if (!c) return;
  if (c.dataset.tx) { S.text = c.dataset.tx === 'pangram' ? pangram() : c.dataset.tx; $('#p-text').value = S.text; save(); rerender(); }
  if (c.dataset.f) toggleFeat(c.dataset.f);
  if (c.dataset.ks) { S.kernScript = c.dataset.ks; save(); renderPanel(); render(); }
  if (c.dataset.d) { S.dark = c.dataset.d === '1'; save(); renderPanel(); styleVars(); }
  if (c.dataset.act === 'axreset') setAxes(Object.fromEntries(F.axes.map(a => [a.tag, a.def])));
});
function setAxes(coords) { Object.assign(S.axes, coords); for (const [t, v] of Object.entries(coords)) setSlider('ax:' + t, v); rerender(); }
function toggleFeat(k, on) {
  const v = on != null ? on : !featOn(k);
  if (v === D.DEFAULT_ON.has(k)) delete S.feats[k]; else S.feats[k] = v ? 1 : 0;
  renderPanel(); render();
}
const pangram = () => { for (const l of D.LANGS) if (D.PANGRAMS[l[0]] && F && F.has(D.PANGRAMS[l[0]])) return D.PANGRAMS[l[0]]; return D.PANGRAMS.English; };

/* ---------- Overview ---------- */
function renderOverview(st) {
  const m = F.metrics, n = F.names, feats = [...F.features.keys()];
  const kernN = F.kerning(kernChars()).size;
  const fsType = m.fsType == null ? null : m.fsType === 0 ? 'Installable' : m.fsType & 2 ? 'Restricted' : m.fsType & 4 ? 'Preview & print' : m.fsType & 8 ? 'Editable' : 'Installable';
  const fact = (k, v) => v == null || v === '' ? '' : `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const big = (k, v) => `<div><dt>${k}</dt><dd><b>${v}</b></dd></div>`;
  const langs = D.LANGS.map(([name, script, s]) => { const need = D.langChars(s), miss = need.filter(c => !F.cmap.has(c.codePointAt(0))); return { name, script, need, miss }; });
  const scripts = [...F.scripts.entries()].map(([t, l]) => `<span class="tag">${esc(D.SCRIPT_NAMES[t] || t)}${l.size ? ' + ' + [...l].join(', ') : ''}</span>`).join('');
  const aat = !F.features.size && F.tables.includes('morx');
  st.innerHTML = `
  <h1 class="hero spec">${esc(F.family)}</h1>
  <p class="hero-sub spec">${esc(F.style)}</p>
  <section class="sec"><dl class="facts">
    ${big('Glyphs', F.numGlyphs.toLocaleString('en-US'))}${big('Characters', F.cmap.size.toLocaleString('en-US'))}
    ${big('Features', feats.length)}${big('Axes', F.axes.length)}${big('Kerning pairs', kernN.toLocaleString('en-US'))}${big('Units per em', F.upm)}
  </dl></section>
  ${aat ? '<p class="note">This font keeps its features in Apple AAT tables (morx/kerx), which this bench does not read. Glyphs, axes and text tools still work.</p>' : ''}
  ${F.partial ? '<p class="note">WOFF2 with transformed glyph tables: glyph widths are not available. Everything else is read.</p>' : ''}
  <section class="sec"><h2>Font</h2><dl class="facts">
    ${fact('Full name', esc(F.fullName))}${fact('Version', esc(n[5] || num(m.revision)))}${fact('Designer', esc(n[9] || ''))}
    ${fact('Foundry', esc(n[8] || m.vendor || ''))}${fact('File', esc(F.kind + (F.outline ? ', ' + F.outline + ' outlines' : '') + (F.axes.length ? ', variable' : '')))}
    ${fact('Weight class', m.weight)}${fact('Width class', m.width)}${fact('Italic angle', m.italicAngle ? num(m.italicAngle) + '°' : '')}
    ${fact('Monospaced', m.monospace ? 'Yes' : '')}${fact('Colour', F.color.join(', '))}${fact('Embedding', fsType)}
    ${fact('Instances', F.instances.length || '')}
  </dl></section>
  <section class="sec metrics"><h2>Vertical metrics <small>font units</small></h2><div id="mdiag"></div></section>
  <section class="sec"><h2>Languages <small>${langs.filter(l => !l.miss.length).length} of ${langs.length} fully covered</small></h2>
    <div class="langs">${langs.map(l => `<div class="lang ${!l.miss.length ? 'full' : l.miss.length === l.need.length ? 'none' : ''}"><span>${l.name}</span><span class="st">${!l.miss.length ? 'Complete' : l.miss.length === l.need.length ? 'No' : `Missing <span class="miss">${esc(l.miss.slice(0, 8).join(' '))}</span>${l.miss.length > 8 ? ' +' + (l.miss.length - 8) : ''}`}</span></div>`).join('')}</div></section>
  ${scripts ? `<section class="sec"><h2>OpenType scripts and languages</h2><div class="tags">${scripts}</div></section>` : ''}
  <section class="sec"><h2>Notes from the font</h2><dl class="long">
    ${[[0, 'Copyright'], [7, 'Trademark'], [10, 'Description'], [11, 'Vendor URL'], [12, 'Designer URL'], [13, 'License'], [14, 'License URL']].filter(([i]) => n[i]).map(([i, k]) => `<dt>${k}</dt><dd>${esc(n[i])}</dd>`).join('') || '<dd class="note">The name table has no notes.</dd>'}
  </dl></section>`;
  drawMetrics($('#mdiag'), (chars(S.text).trim() || 'Hxgp').slice(0, 10));
}

/* metric lines under a sample: drawn in font units, text set in SVG so it takes the same CSS */
function drawMetrics(host, sample) {
  const m = F.metrics, u = F.upm;
  const top = Math.max(m.asc, m.hheaAsc || 0, m.capHeight || 0) + u * .08, bot = Math.min(m.desc, m.hheaDesc || 0) - u * .08;
  const lines = [['Ascender', m.asc], ['Cap height', m.capHeight], ['x-height', m.xHeight], ['Baseline', 0], ['Descender', m.desc]].filter(l => l[1] != null);
  const W0 = u * 6, H = top - bot, y = v => top - v;
  host.innerHTML = `<svg viewBox="0 0 ${W0} ${H}" preserveAspectRatio="xMinYMid meet"><text class="spec" x="${u * .02}" y="${y(0)}" font-size="${u}" fill="currentColor" style="line-height:normal">${esc(sample)}</text>
    ${lines.map(([k, v]) => `<line class="mline ${v === 0 ? 'base' : ''}" x1="0" x2="${W0}" y1="${y(v)}" y2="${y(v)}"/><text class="mlab ${v === 0 ? 'base' : ''}" text-anchor="end" x="${W0}" y="${y(v) - u * .02}" font-size="${u * .05}">${k} ${v}</text>`).join('')}</svg>`;
  requestAnimationFrame(() => {
    const svg = host.querySelector('svg'), t = svg && svg.querySelector('text.spec'); if (!t) return;
    let w = 0; try { w = t.getComputedTextLength(); } catch (e) { }
    const W = Math.max(u * 3, w + u * 1.6);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.querySelectorAll('line').forEach(l => l.setAttribute('x2', W));
    svg.querySelectorAll('text.mlab').forEach(l => l.setAttribute('x', W));
  });
}

/* ---------- Glyphs ---------- */
let gLimit = 3000;
function renderGlyphs(st) {
  const cps = [...F.cmap.keys()].filter(c => c > 32 && !(c >= 0x7f && c <= 0x9f)).sort((a, b) => a - b);
  const groups = new Map();
  for (const c of cps) { const b = D.blockOf(c); if (!groups.has(b)) groups.set(b, []); groups.get(b).push(c); }
  let left = gLimit;
  const html = [...groups].map(([b, list]) => {
    const show = list.slice(0, Math.max(0, left)); left -= show.length;
    if (!show.length) return '';
    return `<div class="gblock"><h3>${esc(b)} <small>${list.length}</small></h3><div class="ggrid">${show.map(c => `<button class="gc spec${c === sel ? ' on' : ''}" data-c="${c}" title="${hex(c)}">${esc(String.fromCodePoint(c))}</button>`).join('')}</div></div>`;
  }).join('');
  const unenc = F.numGlyphs - new Set(F.cmap.values()).size;
  st.innerHTML = `<div class="glyphs"><div>
    <p class="note" style="margin:0 0 20px">${cps.length.toLocaleString('en-US')} characters in ${groups.size} Unicode blocks. ${unenc > 0 ? `${unenc.toLocaleString('en-US')} more glyphs have no code point: alternates, ligatures and other forms reached through features.` : ''}</p>
    ${html}${cps.length > gLimit ? `<button class="gmore" data-act="gmore">Show all ${cps.length.toLocaleString('en-US')} characters</button>` : ''}
  </div><aside class="insp" id="insp"></aside></div>`;
  if (sel == null || !F.cmap.has(sel)) sel = cps.find(c => c === 0x61) || cps[0];
  drawInspector();
}
function drawInspector() {
  const host = $('#insp'); if (!host || sel == null) return;
  const ch = String.fromCodePoint(sel), g = F.gidOf(sel), m = F.metrics, u = F.upm;
  const adv = F.advance(g);
  const top = Math.max(m.asc, m.capHeight || 0) + u * .12, bot = m.desc - u * .12, H = top - bot, W = Math.max(adv || u, u * .6) + u * .5, x0 = u * .25, y = v => top - v;
  const lines = [['asc', m.asc], ['cap', m.capHeight], ['x', m.xHeight], ['', 0], ['desc', m.desc]].filter(l => l[1] != null);
  /* every GSUB feature whose lookups take this glyph as input */
  const alts = [];
  for (const f of F.features.values()) {
    if (!f.tables.has('GSUB') || !f.inputs.has(g) || D.REQUIRED.has(f.tag)) continue;
    const n = f.alts.get(g) || 1;
    for (let i = 1; i <= Math.min(n, 12); i++) alts.push({ tag: f.tag, v: i });
  }
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}">
    ${lines.map(([k, v]) => `<line class="mline ${v === 0 ? 'base' : ''}" x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}"/>${k ? `<text class="mlab" x="${u * .02}" y="${y(v) - u * .015}" font-size="${u * .045}">${k}</text>` : ''}`).join('')}
    ${adv != null ? `<line class="mline" x1="${x0}" x2="${x0}" y1="0" y2="${H}" style="stroke-dasharray:4 4"/><line class="mline" x1="${x0 + adv}" x2="${x0 + adv}" y1="0" y2="${H}" style="stroke-dasharray:4 4"/>` : ''}
    <text class="spec" x="${x0}" y="${y(0)}" font-size="${u}" fill="var(--ink)" style="letter-spacing:0">${esc(ch)}</text></svg>
  <div class="meta"><dl>
    <dt>Code point</dt><dd>${hex(sel)}</dd>
    <dt>Glyph</dt><dd>#${g}${F.glyphName(g) ? ' ' + esc(F.glyphName(g)) : ''}</dd>
    <dt>Advance</dt><dd>${adv != null ? adv + ' units' : '—'}</dd>
    <dt>Block</dt><dd>${esc(D.blockOf(sel))}</dd>
  </dl>
  ${alts.length ? `<h4>Forms through features</h4><div class="alts">${alts.map(a => `<div class="alt"><span class="g spec" style="font-feature-settings:${esc(ffs({ [a.tag]: a.v }))}">${esc(ch)}</span><small>${a.tag}${a.v > 1 ? ' ' + a.v : ''}</small></div>`).join('')}</div>` : '<h4>Forms through features</h4><p class="hint" style="margin:0">No feature changes this glyph directly.</p>'}
  </div>`;
}

/* ---------- Features ---------- */
function featureSample(f) {
  const fixed = D.FEATURE_SAMPLES[f.tag];
  if (fixed && F.has(fixed)) return fixed;
  const str = gs => { let s = ''; for (const g of gs) { const c = F.charOf(g); if (!c) return null; s += c; } return s; };
  if (f.ligs.length) { const out = [...new Set(f.ligs.map(str).filter(Boolean))]; if (out.length) return out.slice(0, 24).join(' '); }
  if (f.chars && f.chars.length) return f.chars.slice(0, 40).map(c => String.fromCodePoint(c)).join(' ');
  const ins = [...f.inputs].map(g => F.charOf(g)).filter(Boolean).sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  const ctx = f.contexts.map(seq => str(seq.map(cov => cov[0]))).filter(Boolean);
  if (ctx.length && !ins.length) return [...new Set(ctx)].slice(0, 8).join(' ');
  if (ins.length) return ins.slice(0, 48).join(ins.length > 20 ? '' : ' ');
  if (ctx.length) return [...new Set(ctx)].slice(0, 8).join(' ');
  return '';
}
function renderFeatures(st) {
  if (!F.features.size) { st.innerHTML = `<p class="note">${F.tables.includes('morx') ? 'This font keeps its features in Apple AAT tables (morx), which this bench does not read.' : 'This font has no OpenType features.'}</p>`; return; }
  const all = [...F.features.values()];
  const sw = all.filter(f => !D.REQUIRED.has(f.tag) && f.tag !== 'size').sort((a, b) => featOrder(a.tag, b.tag));
  const req = all.filter(f => D.REQUIRED.has(f.tag));
  const mine = chars(S.text);
  const card = f => {
    const sample = f.tag === 'kern' ? kernSample() : featureSample(f);
    const n = f.inputs.size, alt = Math.max(0, ...f.alts.values());
    const facts = [f.tables.has('GSUB') ? 'substitution' : 'positioning', n ? n + ' glyph' + (n > 1 ? 's' : '') : '', f.ligs.length ? f.ligs.length + ' ligature' + (f.ligs.length > 1 ? 's' : '') : '', alt > 1 ? 'up to ' + alt + ' alternates' : ''].filter(Boolean).join(', ');
    const row = (lab, cls, over, text) => `<div class="frow ${cls}"><span>${lab}</span><div class="s spec" style="font-feature-settings:${esc(ffs(over))}">${esc(text)}</div></div>`;
    const extra = [];
    for (let i = 2; i <= Math.min(alt, 6); i++) extra.push(row('alt ' + i, 'on', { [f.tag]: i }, sample));
    return `<div class="feat"><div class="fh"><b>${f.tag}</b><span class="fn">${esc(D.featureName(f.tag))}${f.uiName ? `: ${esc(f.uiName)}` : ''}</span><small>${facts}</small>
      ${D.REQUIRED.has(f.tag) ? '' : `<label><input type="checkbox" data-ft="${f.tag}" ${featOn(f.tag) ? 'checked' : ''}> Use in every tool</label>`}</div>
      <div class="rows">${sample ? row('off', 'off', { [f.tag]: 0 }, sample) + row('on', 'on', { [f.tag]: 1 }, sample) + extra.join('') : '<p class="note" style="margin:0">No sample: the glyphs it changes have no code points.</p>'}
      ${mine.trim() ? row('your text', 'on', { [f.tag]: f.tag === 'kern' ? 1 : (alt > 1 ? 1 : 1) }, mine) : ''}</div></div>`;
  };
  st.innerHTML = `<div class="fgroup"><section class="sec"><h2>Features you can switch <small>${sw.length}</small></h2>${sw.map(card).join('')}</section></div>
    ${req.length ? `<div class="fgroup"><section class="sec"><h2>Shaping features <small>always on, they make the script work</small></h2>${req.map(card).join('')}</section></div>` : ''}`;
}
$('#stage').addEventListener('change', e => { const t = e.target.dataset.ft; if (t) toggleFeat(t, e.target.checked); });
const kernSample = () => { let p = topPairs(8, '', 'Latin'); if (!p.length) p = topPairs(8); return p.length ? p.map(x => x[0] + x[1]).join(' ') : ''; };

/* ---------- Axes ---------- */
function renderAxes(st) {
  if (!F.axes.length) { st.innerHTML = '<p class="note">This font is not variable: it has no axes. Open a variable font to see its design space.</p>'; return; }
  const word = chars(S.text).trim() || 'Ag';
  const short = [...word].slice(0, 3).join('');
  const axes = F.axes.filter(a => !a.hidden).length ? F.axes.filter(a => !a.hidden) : F.axes;
  const same = c => Object.entries(c).every(([t, v]) => Math.abs((S.axes[t] ?? v) - v) < 1e-3);
  const ramps = axes.map(a => {
    const steps = Array.from({ length: 7 }, (_, i) => a.min + (a.max - a.min) * i / 6);
    return `<div class="ramp-h"><b>${esc(a.name)} <span>${a.tag}</span></b><span>${num(a.min)} to ${num(a.max)}, default ${num(a.def)}</span></div>
      <div class="ramp">${steps.map(v => `<div data-ax="${a.tag}" data-v="${v}"><span class="s spec" style="font-variation-settings:${esc(fvs({ [a.tag]: v }))}">${esc(short)}</span><small>${num(v)}</small></div>`).join('')}</div>`;
  }).join('');
  let grid = '';
  if (axes.length > 1) {
    const ax = axes.find(a => a.tag === S.axisX) || axes[0], ay = axes.find(a => a.tag === S.axisY && a !== ax) || axes.find(a => a !== ax);
    const n = 5, cells = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const vx = ax.min + (ax.max - ax.min) * i / (n - 1), vy = ay.max - (ay.max - ay.min) * j / (n - 1);
      cells.push(`<div data-gx="${vx}" data-gy="${vy}" title="${ax.tag} ${num(vx)}, ${ay.tag} ${num(vy)}"><span class="s spec" style="font-variation-settings:${esc(fvs({ [ax.tag]: vx, [ay.tag]: vy }))}">${esc(short)}</span></div>`);
    }
    grid = `<section class="sec"><h2>Design space <small>${esc(ax.name)} across, ${esc(ay.name)} down. Change the pair in the panel.</small></h2>
      <div class="agrid" data-x="${ax.tag}" data-y="${ay.tag}" style="grid-template-columns:repeat(${n},1fr)">${cells.join('')}</div>
      <div class="ax-lab"><span>${ax.tag} ${num(ax.min)}</span><span>${ax.tag} ${num(ax.max)}</span></div></section>`;
  }
  st.innerHTML = `
  ${F.instances.length ? `<section class="sec"><h2>Named instances <small>${F.instances.length}, click to apply</small></h2>${F.instances.map((n, i) => `<div class="inst${same(n.coords) ? ' on' : ''}" data-i="${i}"><span class="nm">${esc(n.name)}</span><span class="s spec" style="font-variation-settings:${esc(fvs(n.coords))}">${esc(word)}</span></div>`).join('')}</section>` : ''}
  <section class="sec"><h2>Each axis <small>other axes stay where the panel has them</small></h2>${ramps}</section>
  ${grid}`;
}
function axesPanel(el) {
  const axes = F.axes.filter(a => !a.hidden);
  if (axes.length < 2) { el.innerHTML = '<h3>Axes view</h3><p class="hint" style="margin:0">The design-space grid needs two axes.</p>'; return; }
  const ax = axes.find(a => a.tag === S.axisX) || axes[0], ay = axes.find(a => a.tag === S.axisY && a !== ax) || axes.find(a => a !== ax);
  const opts = cur => axes.map(a => `<option value="${a.tag}"${a === cur ? ' selected' : ''}>${esc(a.name)}</option>`).join('');
  el.innerHTML = `<h3>Design space</h3><div class="sl"><label>Across</label></div><select id="p-ax">${opts(ax)}</select><div style="height:8px"></div><div class="sl"><label>Down</label></div><select id="p-ay">${opts(ay)}</select>`;
}
$('#stage').addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (a && a.dataset.act === 'open') return $('#file').click();
  if (a && a.dataset.act === 'local') return pickLocal();
  if (a && a.dataset.act === 'gmore') { gLimit = Infinity; return render(); }
  const gc = e.target.closest('.gc');
  if (gc) { document.querySelectorAll('.gc.on').forEach(x => x.classList.remove('on')); gc.classList.add('on'); sel = +gc.dataset.c; drawInspector(); return; }
  const r = e.target.closest('[data-ax]'); if (r) return setAxes({ [r.dataset.ax]: +r.dataset.v });
  const gx = e.target.closest('[data-gx]'); if (gx) { const g = gx.parentElement; return setAxes({ [g.dataset.x]: +gx.dataset.gx, [g.dataset.y]: +gx.dataset.gy }); }
  const ins = e.target.closest('.inst'); if (ins) return setAxes(F.instances[+ins.dataset.i].coords);
});

/* ---------- Spacing ---------- */
function kernChars() {
  const out = [];
  for (const [c] of F.cmap) if ((c >= 0x21 && c < 0x7f) || (c >= 0xc0 && c <= 0x17f) || (c >= 0x386 && c <= 0x3ce) || (c >= 0x401 && c <= 0x45f) || c === 0xab || c === 0xbb || c === 0x2018 || c === 0x2019 || c === 0x201c || c === 0x201d || c === 0x2014 || c === 0x2013) out.push(String.fromCodePoint(c));
  return out;
}
const scriptOf = c => /\p{Script=Latin}/u.test(c) ? 'Latin' : /\p{Script=Cyrillic}/u.test(c) ? 'Cyrillic' : /\p{Script=Greek}/u.test(c) ? 'Greek' : 'Other';
const KSCRIPTS = ['Latin', 'Cyrillic', 'Greek', 'All'];
function topPairs(limit, filter, script) {
  const pairs = F.kerning(kernChars());
  let list = [];
  for (const [k, v] of pairs) { const [a, b] = k.split(',').map(Number); const ca = F.charOf(a), cb = F.charOf(b); if (ca && cb) list.push([ca, cb, v]); }
  /* a pair belongs to a script when one of its letters does and the other is that script or neutral */
  if (script && script !== 'All') list = list.filter(([a, b]) => { const x = scriptOf(a), y = scriptOf(b); return (x === script || y === script) && (x === script || x === 'Other') && (y === script || y === 'Other'); });
  if (filter) { const fs = [...filter]; list = list.filter(p => fs.some(c => p[0] === c || p[1] === c)); }
  list.sort((x, y) => Math.abs(y[2]) - Math.abs(x[2]) || x[0].localeCompare(y[0]));
  return limit ? list.slice(0, limit) : list;
}
function renderSpacing(st) {
  const all = topPairs(0, S.kernFilter.trim(), S.kernScript);
  const shown = all.slice(0, 400);
  const kernOff = ffs({ kern: 0 }), kernOn = ffs({ kern: 1 });
  const ctrl = (lo, hi, set) => set.filter(c => F.cmap.has(c.codePointAt(0))).map(c => `${hi}${hi}${c}${hi}${lo}${hi}${lo}${c}${lo}${lo}`);
  const has = s => F.has(s);
  const rows = [];
  if (has('HO')) rows.push(...ctrl('O', 'H', [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']));
  if (has('no')) rows.push(...ctrl('o', 'n', [...'abcdefghijklmnopqrstuvwxyz']));
  if (has('01')) rows.push(...ctrl('1', '0', [...'0123456789']));
  if (has('НО')) rows.push(...ctrl('О', 'Н', [...'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ']));
  if (has('но')) rows.push(...ctrl('о', 'н', [...'абвгдежзийклмнопрстуфхцчшщъыьэюя']));
  st.innerHTML = `
  <section class="sec"><h2>Kerning pairs <small>${all.length.toLocaleString('en-US')}${S.kernScript !== 'All' ? ' ' + S.kernScript : ''}${S.kernFilter.trim() ? ' with ' + esc(S.kernFilter.trim()) : ''}, largest first${all.length > shown.length ? ', first ' + shown.length + ' shown' : ''}</small></h2>
    ${all.length ? `<div class="legend"><span><i style="background:var(--ghost);opacity:.55"></i>without kerning</span><span><i style="background:var(--ink)"></i>with kerning</span></div>
    <div class="kpairs">${shown.map(([a, b, v]) => `<div class="kp"><div class="pr spec"><span class="gh" style="font-feature-settings:${esc(kernOff)};font-kerning:none" aria-hidden="true">${esc(a + b)}</span><span class="on" style="font-feature-settings:${esc(kernOn)}">${esc(a + b)}</span></div><small><span>${esc(a)} ${esc(b)}</span><b class="${v < 0 ? 'neg' : ''}">${v > 0 ? '+' : ''}${v}</b></small></div>`).join('')}</div>`
    : `<p class="note">${F.tables.includes('kerx') ? 'This font kerns through Apple’s kerx table, which this bench does not read.' : 'No kerning pairs among Latin, Cyrillic and Greek letters, figures and punctuation.'}</p>`}
  </section>
  ${rows.length ? `<section class="sec"><h2>Spacing strings <small>each letter between straight and round control letters</small></h2><div class="strings spec">${rows.map(r => `<p>${esc(r)}</p>`).join('')}</div></section>` : ''}`;
}
function spacingPanel(el) {
  el.innerHTML = `<h3>Kerning pairs</h3><div class="seg" id="p-ks" style="margin-bottom:8px">${KSCRIPTS.map(k => `<button data-ks="${k}" class="${S.kernScript === k ? 'on' : ''}">${k}</button>`).join('')}</div><input type="search" id="p-kf" placeholder="Only pairs with these letters" value="${esc(S.kernFilter)}"><p class="hint">Type letters, for example AVT. Switch kern in Features to see the text without it.</p>`;
}

/* ---------- Text ---------- */
function renderText(st) {
  const t = chars(S.text) || S.text;
  const sizes = [9, 10, 11, 12, 14, 16, 18, 21, 24, 30, 36, 48, 60, 72, 96, 120, 160];
  const copy = Object.entries(D.COPY).filter(([, c]) => F.has(c.replace(/[0-9.,]/g, '')));
  const langs = D.LANGS.filter(([n]) => D.PANGRAMS[n] && F.has(D.PANGRAMS[n]));
  st.innerHTML = `
  <section class="sec"><div class="custom spec">${esc(t)}</div></section>
  <section class="sec"><h2>Waterfall <small>your text from 9 to 160 px</small></h2>${sizes.map(s => `<div class="wf"><small>${s}</small><div class="s spec" style="font-size:${s}px">${esc(t)}</div></div>`).join('')}</section>
  ${copy.length ? copy.map(([script, c]) => `<section class="sec"><h2>Running text <small>${script}</small></h2><div class="paras">${[11, 14, 18, 24].map(s => `<div><small>${s} px</small><p class="spec" style="font-size:${s}px">${esc(c)}</p></div>`).join('')}</div></section>`).join('') : ''}
  ${langs.length ? `<section class="sec"><h2>Pangrams <small>languages this font covers</small></h2>${langs.map(([n]) => `<div class="pg"><small>${n}</small><div class="s spec">${esc(D.PANGRAMS[n])}</div></div>`).join('')}</section>` : ''}`;
}

/* ---------- loading fonts ---------- */
async function addBuffer(buf, file) {
  let names;
  try { names = await FontFile.listFaces(buf); } catch (e) { showError(e.message); return null; }
  let idx = 0;
  if (names.length > 1) { idx = await pickFace(names, file); if (idx == null) return null; }
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const rec = { id, name: names[idx] || file, file, index: idx, data: buf, added: Date.now() };
  await dbPut(rec);
  lib.push({ id, name: rec.name, file, index: idx });
  return id;
}
async function openFiles(files) {
  let first = null;
  for (const f of files) { const id = await addBuffer(await f.arrayBuffer(), f.name); if (id && !first) first = id; }
  if (first) await useFont(first);
}
async function useFont(id) {
  const rec = await dbGet(id); if (!rec) return;
  try {
    const font = await FontFile.openFont(rec.data, rec.index || 0);
    await ensureFace(id, font.render);
    F = font; S.fontId = id; localStorage.setItem('typekit.font', id); S.axes = Object.fromEntries(F.axes.map(a => [a.tag, a.def])); S.feats = {}; sel = null; gLimit = 3000;
    save();
    $('#fp-name').textContent = F.fullName; $('#fp-name').style.fontFamily = `"FB-${id}", system-ui`;
    document.title = F.fullName + ' — Font Bench';
    renderPanel(); render(); renderLibrary();
  } catch (e) { console.error(e); showError('This font could not be opened: ' + e.message); }
}
function showError(msg) { if (!F) $('#stage').innerHTML = emptyHTML(msg); else alert(msg); }

function pickFace(names, file) {
  return new Promise(res => {
    const m = $('#modal');
    m.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="Choose a face"><header><b>${esc(file)} holds ${names.length} fonts</b><button data-x aria-label="Close">×</button></header><ul>${names.map((n, i) => `<li><button data-i="${i}">${esc(n)}</button></li>`).join('')}</ul></div>`;
    m.hidden = false; m.querySelector('li button').focus();
    m.onclick = e => { const b = e.target.closest('button'); if (b || e.target === m) { m.hidden = true; m.onclick = null; res(b && b.dataset.i != null ? +b.dataset.i : null); } };
  });
}
async function pickLocal() {
  let list;
  try { list = await window.queryLocalFonts(); } catch (e) { return showError('The browser did not give access to installed fonts.'); }
  const m = $('#modal');
  m.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="Installed fonts"><header><b>Installed fonts</b><button data-x aria-label="Close">×</button></header><input type="search" placeholder="Search ${list.length} fonts" id="lf-q"><ul id="lf-l"></ul></div>`;
  m.hidden = false;
  const draw = q => { q = q.toLowerCase(); $('#lf-l').innerHTML = list.map((f, i) => [f, i]).filter(([f]) => f.fullName.toLowerCase().includes(q)).slice(0, 300).map(([f, i]) => `<li><button data-i="${i}">${esc(f.fullName)}</button></li>`).join(''); };
  draw(''); $('#lf-q').focus(); $('#lf-q').oninput = e => draw(e.target.value);
  m.onclick = async e => {
    const b = e.target.closest('button');
    if (e.target === m || (b && b.hasAttribute('data-x'))) { m.hidden = true; m.onclick = null; return; }
    if (!b || b.dataset.i == null) return;
    const fd = list[+b.dataset.i]; m.hidden = true; m.onclick = null;
    const buf = await (await fd.blob()).arrayBuffer();
    const names = await FontFile.listFaces(buf).catch(() => [fd.fullName]);
    let idx = Math.max(0, names.findIndex(n => n === fd.fullName));
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await dbPut({ id, name: fd.fullName, file: fd.postscriptName, index: idx, data: buf, added: Date.now() });
    lib.push({ id, name: fd.fullName, file: fd.postscriptName, index: idx });
    useFont(id);
  };
}

/* the font switcher */
function renderLibrary() {
  const el = $('#library');
  el.innerHTML = (lib.length ? lib.slice().reverse().map(r => `<div class="lib-row${r.id === S.fontId ? ' on' : ''}"><button class="pick" data-id="${r.id}"><span class="nm" style="font-family:'FB-${r.id}',system-ui">${esc(r.name)}</span><span class="fl">${esc(r.file || '')}</span></button><button class="rm" data-rm="${r.id}" aria-label="Remove ${esc(r.name)}" title="Remove from the bench">×</button></div>`).join('') : '<div class="lib-empty">No fonts yet.</div>')
    + `<div class="lib-actions"><button data-act="open">Open font file</button>${'queryLocalFonts' in window ? '<button data-act="local">Installed font</button>' : ''}</div>`;
  if (!el.hidden) lib.forEach(r => { if (!faces.has(r.id)) dbGet(r.id).then(rec => rec && FontFile.openFont(rec.data, rec.index || 0).then(f => ensureFace(r.id, f.render)).catch(() => { })); });
}
function toggleLibrary(open) {
  const el = $('#library'); el.hidden = open != null ? !open : !el.hidden;
  $('#fontpick').setAttribute('aria-expanded', !el.hidden);
  if (!el.hidden) renderLibrary();
}
$('#fontpick').onclick = () => toggleLibrary();
$('#library').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.id) { toggleLibrary(false); useFont(b.dataset.id); }
  if (b.dataset.rm) {
    await dbDel(b.dataset.rm); lib = lib.filter(r => r.id !== b.dataset.rm);
    if (S.fontId === b.dataset.rm) { if (lib.length) useFont(lib[lib.length - 1].id); else { F = null; S.fontId = null; save(); $('#fp-name').textContent = 'No font'; renderPanel(); render(); } }
    renderLibrary();
  }
  if (b.dataset.act === 'open') { toggleLibrary(false); $('#file').click(); }
  if (b.dataset.act === 'local') { toggleLibrary(false); pickLocal(); }
});
document.addEventListener('click', e => { if (!$('#library').hidden && !e.target.closest('#library,#fontpick')) toggleLibrary(false); });
$('#open').onclick = () => $('#file').click();
$('#file').onchange = e => { openFiles([...e.target.files]); e.target.value = ''; };

/* drag and drop anywhere */
let dragN = 0;
addEventListener('dragenter', e => { if (e.dataTransfer.types.includes('Files')) { dragN++; $('#drop').hidden = false; } });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drop').hidden = true; } });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('#drop').hidden = true; const fs = [...e.dataTransfer.files]; if (fs.length) openFiles(fs); });

/* keys: 1–6 switch tools, Escape closes popovers */
addEventListener('keydown', e => {
  if (e.key === 'Escape') { toggleLibrary(false); if (!$('#modal').hidden) $('#modal').click(); }
  if (e.target.closest('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return;
  const n = +e.key; if (n >= 1 && n <= TOOLS.length) go(TOOLS[n - 1].id);
});

/* ---------- start ---------- */
(async () => {
  renderTabs(); renderPanel(); render();
  try {
    const all = await dbAll();
    lib = all.sort((a, b) => a.added - b.added).map(({ id, name, file, index }) => ({ id, name, file, index }));
    /* ?font=<url> opens a font from a link (kept in the bench once), ?tool=<id> picks the tool */
    const q = new URLSearchParams(location.search);
    if (q.get('tool') && TOOLS.some(t => t.id === q.get('tool'))) { S.tool = q.get('tool'); renderTabs(); renderPanel(); }
    const url0 = q.get('font');
    /* the link opens its font once, then leaves the address, so a reload keeps the font opened last */
    if (url0) { q.delete('font'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
    if (url0) {
      const url = url0, file = decodeURIComponent(url.split('/').pop().split('?')[0]);
      const have = lib.find(r => r.file === file);
      if (have) return useFont(have.id);
      try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); const id = await addBuffer(await r.arrayBuffer(), file); if (id) return useFont(id); }
      catch (e) { showError('Could not load the font from the link: ' + url); }
    }
    const cur = localStorage.getItem('typekit.font');
    const id = lib.find(r => r.id === cur) ? cur : lib.find(r => r.id === S.fontId) ? S.fontId : (lib.length ? lib[lib.length - 1].id : null);
    if (id) await useFont(id);
  } catch (e) { console.error(e); }
})();
})();
