/* Claude Typography — shared core for the presentation tools.
   Font library (the same IndexedDB as Font Bench, so a font loaded once is everywhere),
   HarfBuzz shaping with features and axes, glyph outlines on canvas, the shell (top bar, font picker, panel),
   PNG / MP4 / ZIP export. Needs ../shared/data.js and ../shared/font.js loaded first (globals FBData, FontFile). */
import * as hb from './vendor/harfbuzzjs/index.mjs';

export const $ = s => document.querySelector(s);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const TAU = Math.PI * 2;

/* the family of tools; `ready` ones show in the top bar */
export const TOOLS = [
  { id: 'bench', name: 'Font Bench', url: '../Font-Bench/index.html', ready: true },
  { id: 'specimen', name: 'Specimen Posts', url: '../Specimen-Posts/index.html', ready: true },
  { id: 'motion', name: 'Axis Motion', url: '../Axis-Motion/index.html', ready: true },
  { id: 'field', name: 'Axis Field', url: '../Axis-Field/index.html', ready: true },
  { id: 'kinetic', name: 'Kinetic Type', url: '../Kinetic-Type/index.html', ready: true },
  { id: 'holiday', name: 'Holiday Type', url: '../Holiday-Type/index.html', ready: true },
  { id: 'animal', name: 'Animal Type', url: '../Animal-Type/index.html', ready: true },
  { id: 'portrait', name: 'Portrait Type', url: '../Portrait-Type/index.html', ready: true },
];

/* ---------- font library (shared with Font Bench) ---------- */
export const CUR_KEY = 'typekit.font';
const dbp = new Promise((res, rej) => { const r = indexedDB.open('fontbench', 1); r.onupgradeneeded = () => r.result.createObjectStore('fonts', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const d = await dbp; return new Promise((res, rej) => { const t = d.transaction('fonts', mode), q = fn(t.objectStore('fonts')); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
export const lib = {
  all: async () => (await tx('readonly', s => s.getAll())).sort((a, b) => a.added - b.added),
  get: id => tx('readonly', s => s.get(id)),
  put: rec => tx('readwrite', s => s.put(rec)),
  del: id => tx('readwrite', s => s.delete(id)),
};
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- a loaded font: metadata from font.js, shaping and outlines from HarfBuzz ---------- */
const faces = new Map();
async function cssFace(id, buf) {
  if (!faces.has(id)) faces.set(id, (async () => { const f = new FontFace('TK-' + id, buf); await f.load(); document.fonts.add(f); })().catch(() => faces.delete(id)));
  return faces.get(id);
}

export class TFont {
  constructor(id, rec, meta) {
    this.id = id; this.rec = rec; this.meta = meta; this.upm = meta.upm;
    const face = new hb.Face(new hb.Blob(new Uint8Array(meta.sfnt)), 0);
    this.hb = new hb.Font(face);
    this.axesKey = ''; this.shapes = new Map(); this.paths = new Map();
    this.axes = Object.fromEntries(meta.axes.map(a => [a.tag, a.def]));
    this.setAxes(this.axes);
    /* cap and x height: from OS/2 when the font fills them in, else measured on H and x (some fonts write 0 or -1 there) */
    const top = c => { const g = meta.gidOf(c), e = g && this.hb.glyphExtents(g); return e && e.height ? e.yBearing : 0; };
    const mm = meta.metrics;
    this.capH = mm.capHeight > 0 ? mm.capHeight : top('H') || mm.asc * .7;
    this.xH = mm.xHeight > 0 ? mm.xHeight : top('x') || mm.asc * .5;
  }
  get family() { return this.meta.family; }
  get css() { return `"TK-${this.id}"`; }
  /* axes: {wght: 700, …}; missing axes keep their defaults */
  setAxes(a) {
    this.cur = a || null;
    const full = Object.assign({}, Object.fromEntries(this.meta.axes.map(x => [x.tag, x.def])), a || {});
    const key = Object.keys(full).sort().map(t => t + '=' + (+full[t]).toFixed(2)).join(',');
    if (key === this.axesKey) return key;
    this.axesKey = key;
    this.hb.setVariations(Object.entries(full).map(([t, v]) => new hb.Variation(t, +v)));
    return key;
  }
  /* glyphs of one line in font units: [{g, x, y, w, cl}] plus the total advance */
  shape(text, feats) {
    const fk = feats ? Object.keys(feats).sort().map(k => k + feats[k]).join(',') : '';
    const key = this.axesKey + '|' + fk + '|' + text;
    let r = this.shapes.get(key);
    if (r) return r;
    const b = new hb.Buffer(); b.addText(text); b.guessSegmentProperties();
    hb.shape(this.hb, b, feats ? Object.entries(feats).map(([t, v]) => new hb.Feature(t, +v)) : undefined);
    const inf = b.getGlyphInfos(), pos = b.getGlyphPositions();
    let x = 0; const gl = [];
    let inkL = 0, inkR = 0;
    inf.forEach((g, i) => {
      const p = pos[i], gx = x + p.xOffset;
      gl.push({ g: g.codepoint, x: gx, y: p.yOffset, w: p.xAdvance, cl: g.cluster });
      const e = this.hb.glyphExtents(g.codepoint);
      if (e && e.width) { inkL = Math.min(inkL, gx + e.xBearing); inkR = Math.max(inkR, gx + e.xBearing + e.width); }
      x += p.xAdvance;
    });
    /* slanted or overhanging glyphs reach past their advances: width covers the ink, and shift moves it inside the start */
    const shift = -inkL;
    r = { glyphs: shift ? gl.map(g => ({ ...g, x: g.x + shift })) : gl, width: Math.max(x, inkR) + shift };
    if (this.shapes.size > 3000) this.shapes.clear();
    this.shapes.set(key, r);
    return r;
  }
  path(g) {
    const key = this.axesKey + '|' + g;
    let p = this.paths.get(key);
    if (!p) { if (this.paths.size > 6000) this.paths.clear(); p = new Path2D(this.hb.glyphToPath(g)); this.paths.set(key, p); }
    return p;
  }
  /* width in px of a line at size px; track in em */
  width(text, size, o = {}) {
    if (o.axes) this.setAxes(o.axes);
    /* while an animation runs, a tool can set measureAxes (its widest state) so sizes and line breaks hold still */
    const swap = this.measureAxes && !o.axes, keep = this.cur;
    if (swap) this.setAxes(this.measureAxes);
    const r = this.shape(text, o.feats);
    if (swap) this.setAxes(keep);
    const n = r.glyphs.length;
    return (r.width / this.upm) * size + (n > 1 ? (o.track || 0) * size * (n - 1) : 0);
  }
  /* positioned glyphs in px, origin at the baseline start */
  layout(text, size, o = {}) {
    if (o.axes) this.setAxes(o.axes);
    const r = this.shape(text, o.feats), k = size / this.upm, tr = (o.track || 0) * size;
    return { glyphs: r.glyphs.map((g, i) => ({ g: g.g, x: g.x * k + i * tr, y: g.y * k, w: g.w * k, cl: g.cl })), width: r.width * k + Math.max(0, r.glyphs.length - 1) * tr, k };
  }
  /* draw one line; align: left | center | right; returns the width */
  draw(ctx, text, x, y, size, o = {}) {
    const L = this.layout(text, size, o);
    const x0 = o.align === 'center' ? x - L.width / 2 : o.align === 'right' ? x - L.width : x;
    if (o.fill) ctx.fillStyle = o.fill;
    for (const g of L.glyphs) this.glyph(ctx, g.g, x0 + g.x, y - g.y, size);
    return L.width;
  }
  glyph(ctx, g, x, y, size) {
    const k = size / this.upm;
    ctx.save(); ctx.translate(x, y); ctx.scale(k, -k); ctx.fill(this.path(g)); ctx.restore();
  }
  /* largest size at which every line fits w × h (lead = line height in em) */
  fit(lines, w, h, o = {}) {
    const lead = o.lead || 1, max = o.max || 2000;
    const wid = Math.max(...lines.map(l => this.width(l, 100, o) / 100), 1e-6);
    return Math.min(max, w / wid, h / (lines.length * lead));
  }
  get m() { const m = this.meta.metrics; return { asc: m.asc / this.upm, desc: m.desc / this.upm, cap: this.capH / this.upm, x: this.xH / this.upm }; }
  has(s) { return this.meta.has(s); }
}

export async function openFontRecord(rec) {
  const meta = await FontFile.openFont(rec.data, rec.index || 0);
  if (!meta.sfnt) throw new Error('This WOFF2 stores compressed glyph outlines that the presentation tools cannot draw yet. Use the TTF or OTF of the font.');
  await cssFace(rec.id, meta.render);
  return new TFont(rec.id, rec, meta);
}

/* ---------- shell: top bar with font picker and tool switcher, drop to open ---------- */
export function shell({ tool, onFont, buttons = [] }) {
  const bar = document.createElement('header');
  bar.className = 'bar';
  bar.innerHTML = `<button class="fontpick" id="fontpick" aria-haspopup="true" aria-expanded="false"><span class="fp-name" id="fp-name">No font</span><span class="fp-chev" aria-hidden="true">▾</span></button>
    <div class="tools"><span class="tname">${esc((TOOLS.find(t => t.id === tool) || {}).name || '')}</span></div>
    <div class="acts" id="acts"></div>`;
  document.body.prepend(bar);
  const acts = $('#acts');
  for (const b of buttons) { const el = document.createElement('button'); el.className = 'btn'; el.innerHTML = b.label + (b.key ? `<kbd>${b.key}</kbd>` : ''); el.title = b.title || ''; el.onclick = b.run; if (b.id) el.id = b.id; acts.appendChild(el); }
  document.body.insertAdjacentHTML('beforeend', `<div class="library" id="library" hidden></div><input type="file" id="tk-file" accept=".ttf,.otf,.ttc,.otc,.woff,.woff2" multiple hidden><div class="drop" id="drop" hidden><p>Drop to open</p></div><div class="modal" id="modal" hidden></div>`);

  /* the library is shown by family: every face with the same family name belongs together */
  let entries = [], current = null;
  const opened = new Map();
  /* style files of one family join up; a variable file of the same family stays on its own (its axes are the show) */
  const famKey = r => (r.family || r.name || '').toLowerCase() + (r.variable ? ' variable' : '');
  /* the styles of a family, one file per style name: a second "Regular" (the same style as OTF and TTF, or added twice) is left out */
  const familyOf = id => {
    const r = entries.find(x => x.id === id); if (!r) return [];
    const out = new Map(), sk = x => String(x.style || '').toLowerCase() + (x.italic ? '|i' : '');
    for (const x of entries.filter(x => famKey(x) === famKey(r)).sort(faceOrder)) if (!out.has(sk(x)) || x.id === id) out.set(sk(x), x);
    return [...out.values()].sort(faceOrder);
  };
  const faceOrder = (a, b) => (a.variable - b.variable) || (a.weight - b.weight) || (a.italic - b.italic) || String(a.style).localeCompare(b.style);
  const openFace = async id => { if (!opened.has(id)) opened.set(id, openFontRecord(await lib.get(id))); try { return await opened.get(id); } catch (e) { opened.delete(id); throw e; } };
  const S = {
    font: null, family: [],
    async use(id) {
      if (!entries.find(r => r.id === id)) return;
      try {
        const members = familyOf(id), fam = [];
        for (const m of members) { try { fam.push(await openFace(m.id)); } catch (e) { if (m.id === id) throw e; } }
        const f = fam.find(x => x.id === id) || fam[0];
        S.font = f; S.family = fam; current = id; localStorage.setItem(CUR_KEY, id);
        /* a variable font is named by its family, not by the default instance ("Motion Thin Expanded") */
        const label = fam.length > 1 ? f.meta.family : f.meta.axes.length ? f.meta.family + ' Variable' : f.meta.fullName;
        $('#fp-name').textContent = label; $('#fp-name').style.fontFamily = f.css + ', system-ui';
        document.title = label + ' — ' + (TOOLS.find(t => t.id === tool) || {}).name;
        onFont(f, fam);
      } catch (e) { console.error(e); toast(e.message || String(e)); }
    },
    async add(buf, file) {
      let names; try { names = await FontFile.listFaces(buf); } catch (e) { toast(e.message); return null; }
      let idx = 0;
      if (names.length > 1) { idx = await pickFace(names, file); if (idx == null) return null; }
      const info = await FontFile.faceInfo(buf, idx).catch(() => ({}));
      const same = entries.find(r => famKey(r) === famKey(info) && r.style === info.style && r.weight === info.weight && r.italic === info.italic);
      if (same) return same.id; /* this style is already in the library */
      const id = newId();
      const meta = { id, name: info.fullName || names[idx] || file, file, index: idx, ...info };
      await lib.put({ ...meta, data: buf, added: Date.now() });
      entries.push(meta);
      return id;
    },
    async openFiles(files) {
      let first = null;
      for (const f of files) { const id = await S.add(await f.arrayBuffer(), f.name); if (id && !first) first = id; }
      /* opening several styles of one family shows the family with its regular style on top */
      if (first) { const fam = familyOf(first), reg = fam.find(r => !r.italic && r.weight === 400) || fam.find(r => !r.italic) || fam[0]; await S.use(files.length > 1 && reg ? reg.id : first); }
    },
    open() { $('#tk-file').click(); },
  };

  function renderLib() {
    const fams = new Map();
    for (const r of entries) { const k = famKey(r); if (!fams.has(k)) fams.set(k, []); fams.get(k).push(r); }
    const curKey = current ? famKey(entries.find(r => r.id === current) || {}) : null;
    const rows = [...fams].reverse().map(([k, list]) => {
      list.sort(faceOrder);
      const main = list.find(r => !r.italic && r.weight === 400) || list[0];
      const uq = familyOf(list[0].id), styles = uq.length > 1 ? uq.length + ' styles: ' + uq.map(r => r.style).join(', ') : (main.file || main.style || '');
      return `<div class="lib-row${k === curKey ? ' on' : ''}"><button class="pick" data-id="${main.id}"><span class="nm" style="font-family:'TK-${main.id}',system-ui">${esc(list.length > 1 ? (main.family || main.name) : main.variable && main.family ? main.family + ' Variable' : main.name)}</span><span class="fl">${esc(styles)}</span></button><button class="rm" data-rmf="${esc(k)}" aria-label="Remove ${esc(main.family || main.name)}" title="Remove from the library">×</button></div>`;
    });
    $('#library').innerHTML = (rows.length ? rows.join('') : '<div class="lib-empty">No fonts yet.</div>')
      + `<div class="lib-actions"><button data-act="open">Open font files</button>${'queryLocalFonts' in window ? '<button data-act="local">Installed font</button>' : ''}</div>`
      + '<p class="lib-hint">Open several files of one family together, or one by one: styles with the same family name join up.</p>';
    for (const [, list] of fams) { const r = list.find(x => !x.italic && x.weight === 400) || list[0]; if (!faces.has(r.id)) lib.get(r.id).then(rec => rec && FontFile.openFont(rec.data, rec.index || 0).then(m => cssFace(r.id, m.render))).catch(() => { }); }
  }
  const toggle = open => { const el = $('#library'); el.hidden = open != null ? !open : !el.hidden; $('#fontpick').setAttribute('aria-expanded', !el.hidden); if (!el.hidden) renderLib(); };
  $('#fontpick').onclick = () => toggle();
  $('#library').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.id) { toggle(false); S.use(b.dataset.id); }
    if (b.dataset.rmf != null) {
      const list = entries.filter(r => famKey(r) === b.dataset.rmf);
      if (list.length > 1 && !confirm(`Remove all ${list.length} styles of this family from the library? The files on your computer stay.`)) return;
      for (const r of list) { await lib.del(r.id); opened.delete(r.id); }
      const wasCur = list.some(r => r.id === current);
      entries = entries.filter(r => famKey(r) !== b.dataset.rmf);
      if (wasCur) { if (entries.length) S.use(entries[entries.length - 1].id); else { current = null; S.font = null; S.family = []; $('#fp-name').textContent = 'No font'; onFont(null, []); } }
      renderLib();
    }
    if (b.dataset.act === 'open') { toggle(false); S.open(); }
    if (b.dataset.act === 'local') { toggle(false); pickLocal(S); }
  });
  document.addEventListener('click', e => { if (!$('#library').hidden && !e.target.closest('#library,#fontpick')) toggle(false); });
  $('#tk-file').onchange = e => { S.openFiles([...e.target.files]); e.target.value = ''; };
  let dragN = 0;
  addEventListener('dragenter', e => { if (e.dataTransfer.types.includes('Files')) { dragN++; $('#drop').hidden = false; } });
  addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drop').hidden = true; } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('#drop').hidden = true; const fs = [...e.dataTransfer.files]; if (fs.length) S.openFiles(fs); });
  addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });

  S.start = async (pick) => {
    /* records saved before families existed get their family info once */
    const all = await lib.all();
    for (const r of all) if (r.family == null) { try { Object.assign(r, await FontFile.faceInfo(r.data, r.index || 0)); await lib.put(r); } catch (e) { r.family = r.name; } }
    entries = all.map(({ data, ...meta }) => meta);
    const q = new URLSearchParams(location.search), url0 = q.get('font');
    if (q.get('font')) {
      /* a ?font= link opens that font once; the link is then dropped from the address, so a reload keeps the font the user last opened */
      q.delete('font'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    }
    if (url0) {
      const url = url0, file = decodeURIComponent(url.split('/').pop().split('?')[0]);
      const have = entries.find(r => r.file === file);
      if (have) return S.use(have.id);
      try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); const id = await S.add(await r.arrayBuffer(), file); if (id) return S.use(id); } catch (e) { toast('Could not load the font from the link.'); }
    }
    const cur = pick || localStorage.getItem(CUR_KEY);
    const id = entries.find(r => r.id === cur) ? cur : entries.length ? entries[entries.length - 1].id : null;
    if (id) await S.use(id); else onFont(null, []);
  };
  return S;
}

function pickFace(names, file) {
  return new Promise(res => {
    const m = $('#modal');
    m.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="Choose a face"><header><b>${esc(file)} holds ${names.length} fonts</b><button data-x aria-label="Close">×</button></header><ul>${names.map((n, i) => `<li><button data-i="${i}">${esc(n)}</button></li>`).join('')}</ul></div>`;
    m.hidden = false; m.querySelector('li button').focus();
    m.onclick = e => { const b = e.target.closest('button'); if (b || e.target === m) { m.hidden = true; m.onclick = null; res(b && b.dataset.i != null ? +b.dataset.i : null); } };
  });
}
async function pickLocal(S) {
  let list; try { list = await window.queryLocalFonts(); } catch (e) { return toast('The browser did not give access to installed fonts.'); }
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
    const idx = Math.max(0, names.findIndex(n => n === fd.fullName)), id = newId();
    const info = await FontFile.faceInfo(buf, idx).catch(() => ({}));
    await lib.put({ id, name: fd.fullName, file: fd.postscriptName, index: idx, ...info, data: buf, added: Date.now() });
    await S.start(id);
  };
}

let toastT = 0;
export function toast(msg) {
  let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200);
}

/* ---------- panel controls ---------- */
/* every control reads and writes through get/set and calls `changed` */
export function panel(host, changed) {
  host.innerHTML = '';
  const api = {
    group(title, o = {}) {
      const g = document.createElement('section'); g.className = 'grp' + (o.open === false ? ' shut' : '');
      g.innerHTML = `<h3><button class="gh" aria-expanded="${o.open !== false}">${esc(title)}${o.tag ? `<small>${esc(o.tag)}</small>` : ''}</button>${o.dice ? '<button class="dice" title="Shuffle this group" aria-label="Shuffle ' + esc(title) + '">⚄</button>' : ''}</h3><div class="gb"></div>`;
      g.querySelector('.gh').onclick = () => { g.classList.toggle('shut'); g.querySelector('.gh').setAttribute('aria-expanded', !g.classList.contains('shut')); };
      if (o.dice) g.querySelector('.dice').onclick = () => { o.dice(); };
      host.appendChild(g);
      return g.querySelector('.gb');
    },
    range(p, label, get, set, min, max, step, unit = '') {
      const id = 'c' + Math.random().toString(36).slice(2, 8), v = get();
      p.insertAdjacentHTML('beforeend', `<div class="sl"><label for="${id}">${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><input type="number" min="${min}" max="${max}" step="${step}" value="${+(+v).toFixed(2)}" aria-label="${esc(label.replace(/<[^>]+>/g, ''))}${unit ? ' ' + unit : ''}"></div>`);
      const [r, n] = p.lastElementChild.querySelectorAll('input');
      const on = el => () => { if (el.value === '') return; const x = +el.value; set(x); (el === r ? n : r).value = el === r ? +x.toFixed(2) : x; changed(); };
      r.oninput = on(r); n.oninput = on(n);
    },
    select(p, label, opts, get, set, rebuild) {
      const id = 'c' + Math.random().toString(36).slice(2, 8);
      p.insertAdjacentHTML('beforeend', `<div class="fld">${label ? `<label for="${id}">${label}</label>` : ''}<select id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(get()) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`);
      p.lastElementChild.querySelector('select').onchange = e => { set(e.target.value); changed(rebuild); };
    },
    seg(p, label, opts, get, set, rebuild) {
      p.insertAdjacentHTML('beforeend', `<div class="fld">${label ? `<label>${label}</label>` : ''}<div class="seg">${opts.map(([v, l]) => `<button data-v="${esc(v)}" class="${String(v) === String(get()) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>`);
      p.lastElementChild.querySelectorAll('button').forEach(b => b.onclick = () => { set(b.dataset.v); b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); changed(rebuild); });
    },
    check(p, label, get, set, rebuild) {
      p.insertAdjacentHTML('beforeend', `<label class="ck"><input type="checkbox"${get() ? ' checked' : ''}> ${label}</label>`);
      p.lastElementChild.querySelector('input').onchange = e => { set(e.target.checked); changed(rebuild); };
    },
    text(p, label, get, set, rows = 1, ph = '') {
      const id = 'c' + Math.random().toString(36).slice(2, 8);
      p.insertAdjacentHTML('beforeend', `<div class="fld">${label ? `<label for="${id}">${label}</label>` : ''}${rows > 1 ? `<textarea id="${id}" rows="${rows}" spellcheck="false" placeholder="${esc(ph)}">${esc(get())}</textarea>` : `<input type="text" id="${id}" spellcheck="false" value="${esc(get())}" placeholder="${esc(ph)}">`}</div>`);
      p.lastElementChild.querySelector('input,textarea').oninput = e => { set(e.target.value); changed(); };
    },
    colors(p, list) { /* list: [[label, get, set]] */
      p.insertAdjacentHTML('beforeend', `<div class="cols">${list.map(([l, g]) => `<label class="col"><input type="color" value="${g()}"><span>${l}</span></label>`).join('')}</div>`);
      p.lastElementChild.querySelectorAll('input').forEach((el, i) => el.oninput = () => { list[i][2](el.value); changed(); });
    },
    chips(p, opts, isOn, toggle, rebuild) {
      p.insertAdjacentHTML('beforeend', `<div class="chips">${opts.map(([v, l, t]) => `<button class="chip${isOn(v) ? ' on' : ''}" data-v="${esc(v)}"${t ? ` title="${esc(t)}"` : ''}>${esc(l)}</button>`).join('')}</div>`);
      p.lastElementChild.querySelectorAll('button').forEach(b => b.onclick = () => { toggle(b.dataset.v); b.classList.toggle('on', isOn(b.dataset.v)); changed(rebuild); });
    },
    button(p, label, run, cls = '') { const b = document.createElement('button'); b.className = 'pbtn ' + cls; b.textContent = label; b.onclick = run; p.appendChild(b); return b; },
    note(p, html) { p.insertAdjacentHTML('beforeend', `<p class="hint">${html}</p>`); },
  };
  return api;
}

/* ---------- export ---------- */
export function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export const canvasBlob = (cv, type = 'image/png', q) => new Promise(r => cv.toBlob(r, type, q));

let muxLoad = null;
const loadMuxer = () => muxLoad || (muxLoad = new Promise((res, rej) => { if (window.Mp4Muxer) return res(window.Mp4Muxer); const s = document.createElement('script'); s.src = new URL('./vendor/mp4-muxer.min.js', import.meta.url).href; s.onload = () => res(window.Mp4Muxer); s.onerror = rej; document.head.appendChild(s); }));

/* renders frames with draw(t), t in [0,1), and encodes them as H.264 MP4 */
export async function recordMP4(cv, draw, seconds, fps = 30, onProgress) {
  if (!('VideoEncoder' in window)) throw new Error('This browser cannot encode video. Use Chrome, Edge or Safari 17+.');
  const M = await loadMuxer();
  const w = cv.width & ~1, h = cv.height & ~1;
  const codecs = ['avc1.640033', 'avc1.640028', 'avc1.4d0028', 'avc1.42003e', 'avc1.42001f'];
  let codec = null;
  for (const c of codecs) { const s = await VideoEncoder.isConfigSupported({ codec: c, width: w, height: h, bitrate: 12e6, framerate: fps }).catch(() => ({})); if (s.supported) { codec = c; break; } }
  if (!codec) throw new Error('No H.264 encoder for ' + w + '×' + h + '.');
  const muxer = new M.Muxer({ target: new M.ArrayBufferTarget(), video: { codec: 'avc', width: w, height: h }, fastStart: 'in-memory' });
  let err = null;
  const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => err = e });
  enc.configure({ codec, width: w, height: h, bitrate: 12e6, framerate: fps });
  const n = Math.round(seconds * fps);
  for (let i = 0; i < n; i++) {
    if (err) throw err;
    draw(i / n);
    const fr = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
    enc.encode(fr, { keyFrame: i % fps === 0 }); fr.close();
    while (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 4));
    if (onProgress && i % 5 === 0) { onProgress(i / n); await new Promise(r => setTimeout(r, 0)); }
  }
  await enc.flush(); muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}

/* a stored (uncompressed) ZIP, enough for a carousel of PNGs */
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u8 => { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = crcT[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export async function zip(files) {
  const parts = [], central = []; let off = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), name = new TextEncoder().encode(f.name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(h.buffer, name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(c.buffer, name);
    off += 30 + name.length + data.length;
  }
  const size = central.reduce((s, b) => s + (b.byteLength), 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
}

/* ---------- formats and palettes shared by the presentation tools ---------- */
export const FORMATS = { '1:1': [1080, 1080], '4:5': [1080, 1350], '9:16': [1080, 1920], '16:9': [1920, 1080] };
export const PALETTES = [
  ['White', '#ffffff', '#000000', '#2340ff'],
  ['Black', '#000000', '#ffffff', '#d6ff3f'],
  ['Paper', '#ecebe4', '#16160f', '#e5371b'],
  ['Blue', '#2340ff', '#ffffff', '#ffd400'],
  ['Red', '#e5371b', '#fff6ea', '#141414'],
  ['Lime', '#d6ff3f', '#111111', '#6b3cff'],
  ['Concrete', '#c9cbc6', '#0d0d0d', '#ff5c00'],
  ['Pink', '#ffc8dd', '#2b0a3d', '#ff2d55'],
  ['Forest', '#0f3d2e', '#e8f5d0', '#ffb000'],
  ['Night', '#10123a', '#e9e7ff', '#ff6b3d'],
];
export const pick = a => a[Math.floor(Math.random() * a.length)];
