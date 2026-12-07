/* Font Bench — font file reader.
   Reads TTF / OTF / TTC / WOFF / WOFF2 and returns the tables the tools need:
   names, metrics, cmap, fvar, GSUB/GPOS features (with the glyphs each one touches), kerning pairs. */
(function () {
'use strict';

const tagAt = (dv, o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
const fixed = (dv, o) => dv.getInt32(o) / 65536;

/* ---------- containers ---------- */

function readDirectory(buf, off) {
  const dv = new DataView(buf);
  const n = dv.getUint16(off + 4), tables = {};
  for (let i = 0; i < n; i++) {
    const r = off + 12 + i * 16;
    const tag = tagAt(dv, r), o = dv.getUint32(r + 8), len = dv.getUint32(r + 12);
    if (o + len <= buf.byteLength) tables[tag] = { buf, off: o, len, sum: dv.getUint32(r + 4) };
  }
  return { flavor: dv.getUint32(off), tables };
}

/* builds a plain sfnt from table byte ranges, so a TTC face or a WOFF can be handed to FontFace */
function buildSfnt(flavor, tables) {
  const tags = Object.keys(tables).sort();
  const n = tags.length;
  let size = 12 + 16 * n;
  for (const t of tags) size += (tables[t].len + 3) & ~3;
  const out = new ArrayBuffer(size), dv = new DataView(out), u8 = new Uint8Array(out);
  let es = 0; while ((1 << (es + 1)) <= n) es++;
  dv.setUint32(0, flavor); dv.setUint16(4, n); dv.setUint16(6, (1 << es) * 16); dv.setUint16(8, es); dv.setUint16(10, n * 16 - (1 << es) * 16);
  let p = 12 + 16 * n;
  tags.forEach((t, i) => {
    const tb = tables[t], r = 12 + i * 16;
    for (let k = 0; k < 4; k++) dv.setUint8(r + k, t.charCodeAt(k));
    dv.setUint32(r + 4, tb.sum || 0); dv.setUint32(r + 8, p); dv.setUint32(r + 12, tb.len);
    u8.set(new Uint8Array(tb.buf, tb.off, tb.len), p);
    p += (tb.len + 3) & ~3;
  });
  return out;
}

async function inflate(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Response(s).arrayBuffer();
}

let brotliLib = null;
async function unbrotli(bytes) {
  try {
    const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('brotli'));
    return await new Response(s).arrayBuffer();
  } catch (e) { /* not supported natively, fall back to a decoder */ }
  if (!brotliLib) brotliLib = await import('https://cdn.jsdelivr.net/npm/brotli-dec-wasm@2.3.0/+esm').then(async m => { if (m.default) { const r = await m.default(); return r || m; } return m; });
  const out = brotliLib.decompress(new Uint8Array(bytes));
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

const WOFF2_TAGS = ['cmap','head','hhea','hmtx','maxp','name','OS/2','post','cvt ','fpgm','glyf','loca','prep','CFF ','VORG','EBDT','EBLC','gasp','hdmx','kern','LTSH','PCLT','VDMX','vhea','vmtx','BASE','GDEF','GPOS','GSUB','EBSC','JSTF','MATH','CBDT','CBLC','COLR','CPAL','SVG ','sbix','acnt','avar','bdat','bloc','bsln','cvar','fdsc','feat','fmtx','fvar','gvar','hsty','just','lcar','mort','morx','opbd','prop','trak','Zapf','Silf','Glat','Gloc','Feat','Sill'];

async function readWoff(buf) {
  const dv = new DataView(buf);
  const n = dv.getUint16(12), tables = {};
  for (let i = 0; i < n; i++) {
    const r = 44 + i * 20;
    const tag = tagAt(dv, r), o = dv.getUint32(r + 4), clen = dv.getUint32(r + 8), olen = dv.getUint32(r + 12), sum = dv.getUint32(r + 16);
    const bytes = new Uint8Array(buf, o, clen);
    if (clen < olen) tables[tag] = { buf: await inflate(bytes), off: 0, len: olen, sum };
    else tables[tag] = { buf, off: o, len: olen, sum };
  }
  return { flavor: dv.getUint32(4), tables };
}

async function readWoff2(buf) {
  const dv = new DataView(buf);
  const flavor = dv.getUint32(4);
  if (flavor === 0x74746366) throw new Error('WOFF2 font collections are not supported. Use the TTC or the separate fonts.');
  const n = dv.getUint16(12), compLen = dv.getUint32(20);
  let p = 48;
  const b128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const b = dv.getUint8(p++); v = v * 128 + (b & 0x7f); if (!(b & 0x80)) break; } return v; };
  const dir = [];
  for (let i = 0; i < n; i++) {
    const flags = dv.getUint8(p++);
    let tag;
    if ((flags & 0x3f) === 0x3f) { tag = tagAt(dv, p); p += 4; } else tag = WOFF2_TAGS[flags & 0x3f];
    const ver = (flags >> 6) & 3, olen = b128();
    const transformed = (tag === 'glyf' || tag === 'loca') ? ver !== 3 : ver !== 0;
    const tlen = transformed ? b128() : olen;
    dir.push({ tag, len: tlen, transformed });
  }
  const data = await unbrotli(new Uint8Array(buf, p, compLen));
  const tables = {};
  let o = 0;
  for (const d of dir) {
    if (!d.transformed) tables[d.tag] = { buf: data, off: o, len: d.len };
    o += d.len;
  }
  return { flavor, tables, partial: dir.some(d => d.transformed) };
}

/* returns { faces: [{ tables, render: ArrayBuffer }] } */
async function openContainer(buf) {
  const dv = new DataView(buf);
  const sig = tagAt(dv, 0);
  if (sig === 'ttcf') {
    const n = dv.getUint32(8), faces = [];
    for (let i = 0; i < n; i++) {
      const d = readDirectory(buf, dv.getUint32(12 + i * 4));
      faces.push({ tables: d.tables, render: null, flavor: d.flavor });
    }
    for (const f of faces) { Object.defineProperty(f, 'render', { get() { return this._r || (this._r = buildSfnt(this.flavor, this.tables)); } }); Object.defineProperty(f, 'sfnt', { get() { return this.render; } }); }
    return { kind: 'TTC', faces };
  }
  if (sig === 'wOFF') { const d = await readWoff(buf); return { kind: 'WOFF', faces: [{ tables: d.tables, render: buf, sfnt: buildSfnt(d.flavor, d.tables) }] }; }
  if (sig === 'wOF2') { const d = await readWoff2(buf); return { kind: 'WOFF2', faces: [{ tables: d.tables, render: buf, partial: d.partial, sfnt: d.partial ? null : buildSfnt(d.flavor, d.tables) }] }; }
  const v = dv.getUint32(0);
  if (v === 0x00010000 || sig === 'OTTO' || sig === 'true') { const d = readDirectory(buf, 0); return { kind: sig === 'OTTO' ? 'OTF' : 'TTF', faces: [{ tables: d.tables, render: buf, sfnt: buf }] }; }
  throw new Error('This is not a font file. Open a TTF, OTF, TTC, WOFF or WOFF2.');
}

/* ---------- tables ---------- */

const view = t => t ? new DataView(t.buf, t.off, t.len) : null;

function readName(dv) {
  const out = {};
  if (!dv) return out;
  const count = dv.getUint16(2), so = dv.getUint16(4);
  const score = (pl, en, lang) => pl === 3 ? (lang === 0x409 ? 4 : 3) : pl === 0 ? 2 : (pl === 1 && en === 0 && lang === 0) ? 1 : 0;
  const best = {};
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    const pl = dv.getUint16(r), en = dv.getUint16(r + 2), lang = dv.getUint16(r + 4), id = dv.getUint16(r + 6), len = dv.getUint16(r + 8), off = dv.getUint16(r + 10);
    const sc = score(pl, en, lang);
    if (!sc || (best[id] && best[id] >= sc)) continue;
    let s = '';
    const o = so + off;
    if (o + len > dv.byteLength) continue;
    if (pl === 1) for (let k = 0; k < len; k++) s += String.fromCharCode(dv.getUint8(o + k));
    else for (let k = 0; k + 1 < len; k += 2) s += String.fromCharCode(dv.getUint16(o + k));
    best[id] = sc; out[id] = s;
  }
  return out;
}

function readCmap(dv) {
  const map = new Map();
  if (!dv) return map;
  const n = dv.getUint16(2);
  const recs = [];
  for (let i = 0; i < n; i++) recs.push({ pl: dv.getUint16(4 + i * 8), en: dv.getUint16(6 + i * 8), off: dv.getUint32(8 + i * 8) });
  const pref = [[3, 10], [0, 6], [0, 4], [3, 1], [0, 3], [0, 2], [0, 1], [0, 0], [3, 0], [1, 0]];
  let rec = null;
  for (const [pl, en] of pref) { rec = recs.find(r => r.pl === pl && r.en === en && [0, 4, 6, 12].includes(dv.getUint16(r.off))); if (rec) break; }
  if (!rec) return map;
  const o = rec.off, fmt = dv.getUint16(o);
  const symbol = rec.pl === 3 && rec.en === 0;
  if (fmt === 0) { for (let c = 0; c < 256; c++) { const g = dv.getUint8(o + 6 + c); if (g) map.set(c, g); } }
  else if (fmt === 6) { const first = dv.getUint16(o + 6), cnt = dv.getUint16(o + 8); for (let i = 0; i < cnt; i++) { const g = dv.getUint16(o + 10 + i * 2); if (g) map.set(first + i, g); } }
  else if (fmt === 4) {
    const seg = dv.getUint16(o + 6) / 2;
    const ends = o + 14, starts = ends + seg * 2 + 2, deltas = starts + seg * 2, ros = deltas + seg * 2;
    for (let i = 0; i < seg; i++) {
      const end = dv.getUint16(ends + i * 2), start = dv.getUint16(starts + i * 2), delta = dv.getInt16(deltas + i * 2), ro = dv.getUint16(ros + i * 2);
      for (let c = start; c <= end && c !== 0xffff; c++) {
        let g;
        if (!ro) g = (c + delta) & 0xffff;
        else { const a = ros + i * 2 + ro + (c - start) * 2; if (a + 2 > dv.byteLength) break; g = dv.getUint16(a); if (g) g = (g + delta) & 0xffff; }
        if (g) map.set(c, g);
      }
    }
  } else if (fmt === 12) {
    const ng = dv.getUint32(o + 12);
    for (let i = 0; i < ng; i++) {
      const r = o + 16 + i * 12, s = dv.getUint32(r), e = dv.getUint32(r + 4), g0 = dv.getUint32(r + 8);
      for (let c = s; c <= e && c < 0x110000; c++) map.set(c, g0 + c - s);
    }
  }
  /* symbol fonts map into F000–F0FF: mirror them to plain Latin-1 so they show up */
  if (symbol) for (const [c, g] of [...map]) if (c >= 0xf020 && c <= 0xf0ff && !map.has(c - 0xf000)) map.set(c - 0xf000, g);
  return map;
}

function readPostNames(dv, numGlyphs) {
  if (!dv || dv.getUint32(0) !== 0x00020000) return null;
  const n = dv.getUint16(32), idx = [];
  for (let i = 0; i < n; i++) idx.push(dv.getUint16(34 + i * 2));
  const custom = [];
  let p = 34 + n * 2;
  while (p < dv.byteLength) { const len = dv.getUint8(p++); let s = ''; for (let k = 0; k < len && p + k < dv.byteLength; k++) s += String.fromCharCode(dv.getUint8(p + k)); custom.push(s); p += len; }
  const names = new Array(numGlyphs);
  for (let g = 0; g < Math.min(n, numGlyphs); g++) names[g] = idx[g] >= 258 ? custom[idx[g] - 258] : null;
  return names;
}

function readFvar(dv, names) {
  if (!dv) return { axes: [], instances: [] };
  const ao = dv.getUint16(4), ac = dv.getUint16(8), as = dv.getUint16(10), ic = dv.getUint16(12), is = dv.getUint16(14);
  const axes = [], instances = [];
  for (let i = 0; i < ac; i++) {
    const r = ao + i * as;
    axes.push({ tag: tagAt(dv, r), min: fixed(dv, r + 4), def: fixed(dv, r + 8), max: fixed(dv, r + 12), hidden: !!(dv.getUint16(r + 16) & 1), name: names[dv.getUint16(r + 18)] || tagAt(dv, r) });
  }
  for (let i = 0; i < ic; i++) {
    const r = ao + ac * as + i * is;
    const coords = {};
    axes.forEach((a, k) => coords[a.tag] = fixed(dv, r + 4 + k * 4));
    instances.push({ name: names[dv.getUint16(r)] || 'Instance ' + (i + 1), coords });
  }
  return { axes, instances };
}

function coverage(dv, o) {
  const out = [];
  if (o <= 0 || o + 4 > dv.byteLength) return out;
  const f = dv.getUint16(o), n = dv.getUint16(o + 2);
  if (f === 1) for (let i = 0; i < n; i++) out.push(dv.getUint16(o + 4 + i * 2));
  else if (f === 2) for (let i = 0; i < n; i++) { const r = o + 4 + i * 6, s = dv.getUint16(r), e = dv.getUint16(r + 2); for (let g = s; g <= e && out.length < 65536; g++) out.push(g); }
  return out;
}
function classDef(dv, o) {
  const m = new Map();
  if (o <= 0) return m;
  const f = dv.getUint16(o);
  if (f === 1) { const s = dv.getUint16(o + 2), n = dv.getUint16(o + 4); for (let i = 0; i < n; i++) { const c = dv.getUint16(o + 6 + i * 2); if (c) m.set(s + i, c); } }
  else if (f === 2) { const n = dv.getUint16(o + 2); for (let i = 0; i < n; i++) { const r = o + 4 + i * 6, s = dv.getUint16(r), e = dv.getUint16(r + 2), c = dv.getUint16(r + 4); for (let g = s; g <= e; g++) m.set(g, c); } }
  return m;
}

/* GSUB / GPOS: scripts, features and, for every lookup, what it touches */
function readLayout(dv, isPos, names) {
  if (!dv) return null;
  const sl = dv.getUint16(4), fl = dv.getUint16(6), ll = dv.getUint16(8);
  const scripts = [];
  const sc = dv.getUint16(sl);
  for (let i = 0; i < sc; i++) {
    const tag = tagAt(dv, sl + 2 + i * 6), so = sl + dv.getUint16(sl + 6 + i * 6);
    const langs = [], lc = dv.getUint16(so + 2);
    for (let k = 0; k < lc; k++) langs.push(tagAt(dv, so + 4 + k * 6).trim());
    scripts.push({ tag: tag.trim(), langs });
  }
  const features = [];
  const fc = dv.getUint16(fl);
  for (let i = 0; i < fc; i++) {
    const tag = tagAt(dv, fl + 2 + i * 6), fo = fl + dv.getUint16(fl + 6 + i * 6);
    const params = dv.getUint16(fo), n = dv.getUint16(fo + 2), lookups = [];
    for (let k = 0; k < n; k++) lookups.push(dv.getUint16(fo + 4 + k * 2));
    let uiName = null, chars = null;
    if (params) {
      const po = fo + params;
      if (/^ss\d\d$/.test(tag)) uiName = names[dv.getUint16(po + 2)] || null;
      else if (/^cv\d\d$/.test(tag)) {
        uiName = names[dv.getUint16(po + 2)] || null;
        const cc = dv.getUint16(po + 12); chars = [];
        for (let k = 0; k < cc && po + 14 + k * 3 + 3 <= dv.byteLength; k++) { const r = po + 14 + k * 3; chars.push((dv.getUint8(r) << 16) | dv.getUint16(r + 1)); }
      }
    }
    features.push({ tag, lookups, uiName, chars });
  }
  const lookups = [];
  const lc = dv.getUint16(ll);
  for (let i = 0; i < lc; i++) try {
    const lo = ll + dv.getUint16(ll + 2 + i * 2);
    let type = dv.getUint16(lo);
    const sn = dv.getUint16(lo + 4), subs = [];
    for (let k = 0; k < sn; k++) {
      let so = lo + dv.getUint16(lo + 6 + k * 2), t = type;
      if ((!isPos && t === 7) || (isPos && t === 9)) { t = dv.getUint16(so + 2); so = so + dv.getUint32(so + 4); }
      subs.push({ type: t, off: so });
    }
    if (subs.length) type = subs[0].type;
    lookups[i] = { type, subs };
  } catch (e) { lookups[i] = { type: 0, subs: [] }; }
  return { dv, scripts, features, lookups, isPos };
}

/* what one lookup does, for samples: input glyphs, ligature sequences, alternates, context runs */
function lookupEffect(L, idx, cache) {
  if (cache[idx]) return cache[idx];
  const { dv } = L, lk = L.lookups[idx];
  const e = { inputs: new Set(), ligs: [], alts: new Map(), contexts: [], nested: [], type: lk ? lk.type : 0 };
  cache[idx] = e;
  if (!lk) return e;
  for (const s of lk.subs) {
    const o = s.off, f = dv.getUint16(o);
    try {
      if (!L.isPos) {
        if (s.type === 1 || s.type === 2 || s.type === 8) coverage(dv, o + dv.getUint16(o + 2)).forEach(g => e.inputs.add(g));
        else if (s.type === 3) {
          const cov = coverage(dv, o + dv.getUint16(o + 2));
          cov.forEach((g, i) => { e.inputs.add(g); const so = o + dv.getUint16(o + 6 + i * 2); e.alts.set(g, Math.max(e.alts.get(g) || 0, dv.getUint16(so))); });
        } else if (s.type === 4) {
          const cov = coverage(dv, o + dv.getUint16(o + 2));
          cov.forEach((g, i) => {
            e.inputs.add(g);
            const lso = o + dv.getUint16(o + 6 + i * 2), ln = dv.getUint16(lso);
            for (let k = 0; k < ln; k++) {
              const lo = lso + dv.getUint16(lso + 2 + k * 2), cc = dv.getUint16(lo + 2), seq = [g];
              for (let c = 1; c < cc; c++) seq.push(dv.getUint16(lo + 4 + (c - 1) * 2));
              e.ligs.push(seq);
            }
          });
        } else if (s.type === 5 || s.type === 6) ctxEffect(dv, o, f, s.type === 6, e);
      } else {
        if (s.type >= 1 && s.type <= 3) coverage(dv, o + dv.getUint16(o + 2)).forEach(g => e.inputs.add(g));
        else if (s.type >= 4 && s.type <= 6) coverage(dv, o + dv.getUint16(o + 4)).forEach(g => e.inputs.add(g));
        else if (s.type === 7 || s.type === 8) ctxEffect(dv, o, f, s.type === 8, e);
      }
    } catch (err) { /* broken subtable: skip */ }
  }
  for (const n of new Set(e.nested)) {
    if (n === idx) continue;
    const ne = lookupEffect(L, n, cache);
    if (e.ligs.length < 400) e.ligs.push(...ne.ligs.slice(0, 400));
    ne.alts.forEach((k, g) => e.alts.set(g, Math.max(e.alts.get(g) || 0, k)));
  }
  return e;
}
function ctxEffect(dv, o, f, chain, e) {
  if (f === 1 || f === 2) { coverage(dv, o + dv.getUint16(o + 2)).forEach(g => e.inputs.add(g)); return; }
  if (f !== 3) return;
  const covs = (p, n) => { const a = []; for (let i = 0; i < n; i++) a.push(coverage(dv, o + dv.getUint16(p + i * 2))); return a; };
  let back = [], input, ahead = [], rp, rn;
  if (!chain) { const n = dv.getUint16(o + 2); rn = dv.getUint16(o + 4); input = covs(o + 6, n); rp = o + 6 + n * 2; }
  else {
    let p = o + 2;
    const bn = dv.getUint16(p); back = covs(p + 2, bn); p += 2 + bn * 2;
    const inN = dv.getUint16(p); input = covs(p + 2, inN); p += 2 + inN * 2;
    const an = dv.getUint16(p); ahead = covs(p + 2, an); p += 2 + an * 2;
    rn = dv.getUint16(p); rp = p + 2;
  }
  /* lookups this context calls: their ligatures and alternates belong to the feature too */
  for (let i = 0; i < rn; i++) e.nested.push(dv.getUint16(rp + i * 4 + 2));
  if (input[0]) input[0].forEach(g => e.inputs.add(g));
  e.contexts.push([...back.reverse(), ...input, ...ahead]);
}

/* kerning pairs among a set of glyphs: GPOS pair lookups of `kern`, else the old kern table */
function readKerning(L, kernTable, chars, gidOf) {
  const pairs = new Map(); // "g1,g2" -> value
  const glyphs = [...new Set(chars.map(gidOf).filter(Boolean))];
  const inSet = new Set(glyphs);
  const vsize = f => { let n = 0; for (let b = 0; b < 8; b++) if (f & (1 << b)) n++; return n * 2; };
  const xadv = (dv, p, f) => { if (!(f & 4)) return 0; let k = 0; if (f & 1) k += 2; if (f & 2) k += 2; return dv.getInt16(p + k); };
  if (L) {
    const kf = L.features.filter(f => f.tag === 'kern');
    const lks = [...new Set(kf.flatMap(f => f.lookups))].sort((a, b) => a - b);
    const { dv } = L;
    for (const li of lks) {
      const lk = L.lookups[li]; if (!lk) continue;
      const seen = new Set();
      for (const s of lk.subs) {
        if (s.type !== 2) continue;
        const o = s.off, f = dv.getUint16(o), cov = coverage(dv, o + dv.getUint16(o + 2));
        const v1 = dv.getUint16(o + 4), v2 = dv.getUint16(o + 6), s1 = vsize(v1), s2 = vsize(v2);
        if (f === 1) {
          cov.forEach((g1, i) => {
            if (!inSet.has(g1) || seen.has(g1)) return;
            const ps = o + dv.getUint16(o + 10 + i * 2), n = dv.getUint16(ps);
            for (let k = 0; k < n; k++) {
              const r = ps + 2 + k * (2 + s1 + s2), g2 = dv.getUint16(r);
              if (!inSet.has(g2)) continue;
              const key = g1 + ',' + g2;
              if (pairs.has(key)) continue;
              const v = xadv(dv, r + 2, v1);
              if (v) pairs.set(key, v);
            }
          });
        } else if (f === 2) {
          const c1 = classDef(dv, o + dv.getUint16(o + 8)), c2 = classDef(dv, o + dv.getUint16(o + 10));
          const n2 = dv.getUint16(o + 14), rec = s1 + s2;
          const covSet = new Set(cov);
          for (const g1 of glyphs) {
            if (!covSet.has(g1) || seen.has(g1)) continue;
            const k1 = c1.get(g1) || 0;
            for (const g2 of glyphs) {
              const key = g1 + ',' + g2;
              if (pairs.has(key)) continue;
              const r = o + 16 + (k1 * n2 + (c2.get(g2) || 0)) * rec;
              const v = xadv(dv, r, v1);
              if (v) pairs.set(key, v);
            }
            seen.add(g1);
          }
        }
        if (f === 1) cov.forEach(g => seen.add(g));
      }
    }
  }
  if (!pairs.size && kernTable) {
    const dv = kernTable;
    if (dv.getUint16(0) === 0) {
      const nt = dv.getUint16(2); let p = 4;
      for (let t = 0; t < nt; t++) {
        const len = dv.getUint16(p + 2), covw = dv.getUint16(p + 4);
        if ((covw >> 8) === 0 && (covw & 1)) {
          const n = dv.getUint16(p + 6);
          for (let k = 0; k < n; k++) {
            const r = p + 14 + k * 6, a = dv.getUint16(r), b = dv.getUint16(r + 2), v = dv.getInt16(r + 4);
            if (v && inSet.has(a) && inSet.has(b)) pairs.set(a + ',' + b, v);
          }
        }
        p += len;
      }
    }
  }
  return pairs;
}

/* ---------- the public object ---------- */

function makeFont(face, kind) {
  const T = face.tables, v = t => view(T[t]);
  const names = readName(v('name'));
  const head = v('head'), hhea = v('hhea'), os2 = v('OS/2'), maxp = v('maxp'), post = v('post'), hmtx = v('hmtx');
  const upm = head ? head.getUint16(18) : 1000;
  const numGlyphs = maxp ? maxp.getUint16(4) : 0;
  const cmap = readCmap(v('cmap'));
  const rev = new Map();
  for (const [c, g] of cmap) if (!rev.has(g) || c < rev.get(g)) rev.set(g, c);
  const m = { upm };
  if (hhea) { m.hheaAsc = hhea.getInt16(4); m.hheaDesc = hhea.getInt16(6); m.hheaGap = hhea.getInt16(8); }
  if (os2) {
    const ver = os2.getUint16(0);
    m.weight = os2.getUint16(4); m.width = os2.getUint16(6); m.fsType = os2.getUint16(8);
    m.vendor = tagAt(os2, 58).replace(/\0/g, '').trim();
    m.fsSelection = os2.getUint16(62);
    m.typoAsc = os2.getInt16(68); m.typoDesc = os2.getInt16(70); m.typoGap = os2.getInt16(72);
    m.winAsc = os2.getUint16(74); m.winDesc = os2.getUint16(76);
    if (ver >= 2 && os2.byteLength >= 90) { m.xHeight = os2.getInt16(86); m.capHeight = os2.getInt16(88); }
  }
  if (head) { m.yMin = head.getInt16(38); m.yMax = head.getInt16(42); m.revision = fixed(head, 4); }
  if (post) { m.italicAngle = fixed(post, 4); m.monospace = post.getUint32(12) !== 0; m.ulPos = post.getInt16(8); m.ulThick = post.getInt16(10); }
  m.asc = m.typoAsc != null && (m.fsSelection & 128 || !m.hheaAsc) ? m.typoAsc : (m.hheaAsc != null ? m.hheaAsc : upm * .8);
  m.desc = m.typoDesc != null && (m.fsSelection & 128 || !m.hheaDesc) ? m.typoDesc : (m.hheaDesc != null ? m.hheaDesc : -upm * .2);
  const nHM = hhea ? hhea.getUint16(34) : 0;
  const advance = g => { if (!hmtx || !nHM) return null; const i = Math.min(g, nHM - 1); return i * 4 + 2 <= hmtx.byteLength ? hmtx.getUint16(i * 4) : null; };
  const safe = (fn, d) => { try { return fn(); } catch (e) { console.warn(e); return d; } };
  const fvar = safe(() => readFvar(v('fvar'), names), { axes: [], instances: [] });
  const gsub = safe(() => readLayout(v('GSUB'), false, names), null), gpos = safe(() => readLayout(v('GPOS'), true, names), null);
  const glyphNames = safe(() => readPostNames(post, numGlyphs), null);
  const outline = T['CFF2'] ? 'CFF2' : T['CFF '] ? 'CFF' : T['glyf'] ? 'TrueType' : null;
  const color = ['COLR', 'SVG ', 'sbix', 'CBDT'].filter(t => T[t]).map(t => t.trim());

  /* every feature tag, merged from GSUB and GPOS */
  const features = new Map();
  for (const L of [gsub, gpos]) {
    if (!L) continue;
    const cache = {};
    for (const f of L.features) {
      let F = features.get(f.tag);
      if (!F) features.set(f.tag, F = { tag: f.tag, uiName: null, chars: null, inputs: new Set(), ligs: [], alts: new Map(), contexts: [], types: new Set(), tables: new Set() });
      F.uiName = F.uiName || f.uiName; F.chars = F.chars || f.chars;
      F.tables.add(L.isPos ? 'GPOS' : 'GSUB');
      for (const li of f.lookups) {
        const e = lookupEffect(L, li, cache);
        e.inputs.forEach(g => F.inputs.add(g));
        if (F.ligs.length < 400) F.ligs.push(...e.ligs.slice(0, 400));
        e.alts.forEach((n, g) => F.alts.set(g, Math.max(F.alts.get(g) || 0, n)));
        if (F.contexts.length < 40) F.contexts.push(...e.contexts.slice(0, 40));
        F.types.add(e.type);
      }
    }
  }
  const scripts = new Map();
  for (const L of [gsub, gpos]) if (L) for (const s of L.scripts) { const e = scripts.get(s.tag) || new Set(); s.langs.forEach(l => e.add(l)); scripts.set(s.tag, e); }

  let kernCache = null;
  const font = {
    kind, names, metrics: m, tables: Object.keys(T), upm, numGlyphs, cmap, outline, color, partial: !!face.partial,
    family: names[16] || names[1] || 'Untitled', style: names[17] || names[2] || 'Regular',
    fullName: names[4] || ((names[16] || names[1] || '') + ' ' + (names[17] || names[2] || '')).trim(),
    axes: fvar.axes, instances: fvar.instances, features, scripts,
    gidOf: s => cmap.get(typeof s === 'number' ? s : s.codePointAt(0)) || 0,
    charOf: g => rev.has(g) ? String.fromCodePoint(rev.get(g)) : null,
    glyphName: g => (glyphNames && glyphNames[g]) || null,
    advance,
    has: s => { for (const ch of s) if (!/\s/.test(ch) && !cmap.has(ch.codePointAt(0))) return false; return true; },
    kerning: chars => (kernCache = kernCache || readKerning(gpos, v('kern'), chars, font.gidOf)),
    render: face.render,
    sfnt: face.sfnt || null, /* plain sfnt for HarfBuzz; null for WOFF2 with transformed glyphs */
  };
  return font;
}

async function openFont(buf, index = 0) {
  const c = await openContainer(buf);
  const f = c.faces[Math.min(index, c.faces.length - 1)];
  return makeFont(f, c.kind);
}

/* the face list of a collection, cheap: names only */
async function listFaces(buf) {
  const c = await openContainer(buf);
  return c.faces.map(f => { const n = readName(view(f.tables.name)); return n[4] || ((n[1] || '') + ' ' + (n[2] || '')); });
}

/* what a face is within its family, cheap: names, weight class and italic flag */
async function faceInfo(buf, index = 0) {
  const c = await openContainer(buf), f = c.faces[Math.min(index, c.faces.length - 1)];
  const n = readName(view(f.tables.name)), os2 = view(f.tables['OS/2']), head = view(f.tables.head);
  const weight = os2 ? os2.getUint16(4) : 400;
  const italic = os2 ? !!(os2.getUint16(62) & 1) : head ? !!(head.getUint16(44) & 2) : false;
  return { family: n[16] || n[1] || 'Untitled', style: n[17] || n[2] || 'Regular', fullName: n[4] || ((n[1] || '') + ' ' + (n[2] || '')).trim(), weight, italic, variable: !!f.tables.fvar };
}

window.FontFile = { openFont, listFaces, faceInfo };
})();
