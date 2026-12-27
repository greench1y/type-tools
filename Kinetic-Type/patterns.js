/* Kinetic Type — the fourteen patterns of Type Patterns, ported as they were (draw code unchanged, labels in English).
   Letters are drawn from the loaded font's own outlines (HarfBuzz) instead of canvas fillText.
   kinetic.js sets PT.cur (font, axes, outline) and builds the env (e) before each draw.
   Built by copying Type-Patterns/js/patterns/*.js; the comments in them are the original Russian ones. */
export const PT = {
  patterns: [], byId: {}, TAU: Math.PI * 2, capOff: 36, noOutline: false,
  cur: { font: null, axes: null, outline: false, strokeW: 3 },
};
PT.register = p => { PT.patterns.push(p); PT.byId[p.id] = p; };
PT.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
PT.lerp = (a, b, t) => a + (b - a) * t;
PT.smooth = t => { t = PT.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
PT.mod = (a, n) => ((a % n) + n) % n;
PT.rng = function (seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
PT.hash = (x, y, s) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
PT.noise2 = (x, y, s) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = PT.hash(xi, yi, s), b = PT.hash(xi + 1, yi, s), c = PT.hash(xi, yi + 1, s), d = PT.hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
PT.mix = (h1, h2, t) => {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const a = p(h1), b = p(h2);
  return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
};
PT.rotX = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
PT.rotY = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
PT.rotZ = (p, a) => { const c = Math.cos(a), s = Math.sin(a); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };

/* ---- letters from the font's outlines: the same contract as Type Patterns (size 100, centred on the advance) ---- */
const gid = ch => { const f = PT.cur.font; return f && f.meta.gidOf(ch) || 0; };
const mcache = new Map();
/* metrics of a letter at size 100, centred: w advance, l / r ink left and right of the centre, a / d ink above and below the baseline */
PT.m = function (ch) {
  const f = PT.cur.font; f.setAxes(PT.cur.axes);
  const key = f.id + '|' + f.axesKey + '|' + ch;
  let v = mcache.get(key);
  if (!v) {
    const g = gid(ch), sc = 100 / f.upm, w = g ? f.hb.glyphHAdvance(g) * sc : 30, e = g && f.hb.glyphExtents(g);
    if (e && e.width) { const x0 = e.xBearing * sc, x1 = (e.xBearing + e.width) * sc; v = { w, l: w / 2 - x0, r: x1 - w / 2, a: e.yBearing * sc, d: -(e.yBearing + e.height) * sc }; }
    else v = { w, l: 0, r: 0, a: 0, d: 0 };
    if (mcache.size > 5000) mcache.clear();
    mcache.set(key, v);
  }
  return v;
};
/* fill (or outline) a letter centred at x on baseline y, size 100 in local units; k ≈ the local scale */
PT.put = function (g, ch, x, y, k) {
  const f = PT.cur.font, id = gid(ch); if (!id) return;
  f.setAxes(PT.cur.axes);
  const sc = 100 / f.upm, adv = f.hb.glyphHAdvance(id) * sc, p = f.path(id);
  g.save(); g.translate(x - adv / 2, y); g.scale(sc, -sc);
  if (PT.cur.outline && !PT.noOutline) { g.lineWidth = PT.cur.strokeW / Math.max(k, 1e-3) / sc; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle; g.stroke(p); }
  else g.fill(p);
  g.restore();
};
PT.G = function (g, ch, x, y, size, rot, sx, sy) {
  if (ch === ' ' || !(size > 0.3)) return;
  const k = size / 100;
  g.save(); g.translate(x, y);
  if (rot) g.rotate(rot);
  g.scale(k * (sx === undefined ? 1 : sx), k * (sy === undefined ? 1 : sy));
  PT.put(g, ch, 0, PT.capOff, k);
  g.restore();
};
PT.fit = function (g, ch, cx, cy, w, h, vm) {
  const m = PT.m(ch), bw = m.l + m.r, bh = vm.A + vm.D;
  if (bw < 1 || bh < 1 || w <= 0 || h <= 0) return;
  g.save(); g.translate(cx, cy); g.scale(w / bw, h / bh);
  PT.put(g, ch, (m.l - m.r) / 2, (vm.A - vm.D) / 2, Math.sqrt((w / bw) * (h / bh)));
  g.restore();
};
PT.G3 = function (g, ch, C, U, V, f, cx, cy) {
  if (ch === ' ') return;
  const d = f + C[2];
  if (d < f * 0.12) return;
  const du = d + U[2] * 0.5, dv = d + V[2] * 0.5;
  if (du < 1 || dv < 1) return;
  const px = cx + (C[0] * f) / d, py = cy + (C[1] * f) / d;
  const ux = (cx + ((C[0] + U[0] * 0.5) * f) / du - px) / 50, uy = (cy + ((C[1] + U[1] * 0.5) * f) / du - py) / 50;
  const vx = (cx + ((C[0] + V[0] * 0.5) * f) / dv - px) / 50, vy = (cy + ((C[1] + V[1] * 0.5) * f) / dv - py) / 50;
  const det = Math.abs(ux * vy - uy * vx);
  if (det < 1e-7) return;
  g.save(); g.transform(ux, uy, vx, vy, px, py);
  PT.put(g, ch, 0, PT.capOff, Math.sqrt(det));
  g.restore();
};
/* the mask canvas of Letter of letters sets ctx.font through this; outlines ignore it */
PT.fontStr = size => `${size}px sans-serif`;


// Мандала: кольца букв с радиальной симметрией.
PT.register({
  id: 'mandala', name: 'Mandala',
  params: [
    { key: 'rings', label: 'Rings', type: 'int', min: 1, max: 14, def: 7 },
    { key: 'sym', label: 'Symmetry', type: 'int', min: 2, max: 24, def: 8 },
    { key: 'size', label: 'Size', type: 'range', min: 0.4, max: 1.8, step: 0.01, def: 1 },
    { key: 'hole', label: 'Hole', type: 'range', min: 0, max: 0.7, step: 0.01, def: 0.12 },
    { key: 'grow', label: 'Growth outward', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { key: 'dens', label: 'Density', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1 },
    { key: 'speed', label: 'Turning', type: 'int', min: 0, max: 4, def: 1 },
    { key: 'pulse', label: 'Pulse', type: 'range', min: 0, max: 1, step: 0.01, def: 0.35 },
    { key: 'spin', label: 'Letter spin', type: 'int', min: 0, max: 3, def: 0 },
    { key: 'orient', label: 'Orientation', type: 'select', options: [['out', 'Outward'], ['in', 'Inward'], ['tan', 'Along the radius']], def: 'out' },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU;
    const R = e.min * 0.48 * p.size, r0 = R * p.hole;
    const th = []; let sum = 0;
    for (let k = 0; k < p.rings; k++) { th[k] = 1 + p.grow * 2.5 * (p.rings > 1 ? k / (p.rings - 1) : 0); sum += th[k]; }
    g.translate(W / 2, H / 2);
    let r = r0, idx = 0;
    for (let k = 0; k < p.rings; k++) {
      const d = ((R - r0) * th[k]) / sum, rc = r + d / 2; r += d;
      const size = d * 1.2;
      // На кольце p.sym одинаковых секторов по L букв: поворот на один сектор незаметен, поэтому цикл бесшовный.
      const L = Math.max(1, Math.round(((TAU * rc) / (size * 0.78)) * p.dens / p.sym));
      const dir = k % 2 ? -1 : 1, tot = p.sym * L;
      const rot = (dir * TAU * p.speed * t) / p.sym;
      const sc = 1 + p.pulse * 0.6 * Math.sin(TAU * (t - k * 0.17));
      for (let s = 0; s < p.sym; s++) for (let j = 0; j < L; j++) {
        const a = rot + (TAU * (s * L + j)) / tot - Math.PI / 2;
        const lr = (p.orient === 'out' ? a + Math.PI / 2 : p.orient === 'in' ? a - Math.PI / 2 : a) + TAU * p.spin * t * dir;
        g.fillStyle = e.col(idx + j);
        PT.G(g, e.ch(idx + j), Math.cos(a) * rc, Math.sin(a) * rc, size * sc, lr);
      }
      idx += L;
    }
  },
});

// Сетка: ширины колонок и высоты строк дышат, буквы растягиваются в свои ячейки.
PT.register({
  id: 'grid', name: 'Grid',
  params: [
    { key: 'cols', label: 'Columns', type: 'int', min: 1, max: 24, def: 6 },
    { key: 'rows', label: 'Rows', type: 'int', min: 1, max: 24, def: 8 },
    { key: 'amp', label: 'Strength', type: 'range', min: 0, max: 3, step: 0.01, def: 1.4 },
    { key: 'wx', label: 'Waves across', type: 'range', min: 0, max: 3, step: 0.01, def: 1 },
    { key: 'wy', label: 'Waves down', type: 'range', min: 0, max: 3, step: 0.01, def: 1 },
    { key: 'speed', label: 'Speed', type: 'int', min: 0, max: 4, def: 1 },
    { key: 'diag', label: 'Row shift', type: 'range', min: 0, max: 1, step: 0.01, def: 0.25 },
    { key: 'shear', label: 'Column kink', type: 'range', min: 0, max: 0.5, step: 0.01, def: 0 },
    { key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.4, step: 0.01, def: 0.08 },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU, C = p.cols, R = p.rows;
    const gp = p.gap * Math.min(W / C, H / R);
    const rh = []; let sh = 0;
    for (let j = 0; j < R; j++) { rh[j] = Math.exp(p.amp * Math.sin(TAU * ((j / R) * p.wy - t * p.speed + p.diag))); sh += rh[j]; }
    let y = 0;
    for (let j = 0; j < R; j++) {
      const h = (rh[j] / sh) * H;
      const cw = []; let sw = 0;
      for (let i = 0; i < C; i++) { cw[i] = Math.exp(p.amp * Math.sin(TAU * ((i / C) * p.wx - t * p.speed + j * p.shear))); sw += cw[i]; }
      let x = 0;
      for (let i = 0; i < C; i++) {
        const w = (cw[i] / sw) * W;
        if (w > gp + 0.5 && h > gp + 0.5) {
          g.fillStyle = e.col(j * C + i);
          PT.fit(g, e.ch(j * C + i), x + w / 2, y + h / 2, w - gp, h - gp, e.vm);
        }
        x += w;
      }
      y += h;
    }
  },
});

// Змейка: текст ползёт по извивающейся траектории.
PT.register({
  id: 'snake', name: 'Snake',
  params: [
    { key: 'shape', label: 'Path', type: 'select', options: [['serp', 'Serpentine'], ['liss', 'Loops']], def: 'serp' },
    { key: 'rows', label: 'Turns', type: 'int', min: 1, max: 14, def: 5 },
    { key: 'la', label: 'Loops across', type: 'int', min: 1, max: 6, def: 3 },
    { key: 'lb', label: 'Loops down', type: 'int', min: 1, max: 6, def: 2 },
    { key: 'size', label: 'Letter size', type: 'range', min: 0.3, max: 2, step: 0.01, def: 1 },
    { key: 'track', label: 'Tracking', type: 'range', min: 0.7, max: 2, step: 0.01, def: 1 },
    { key: 'speed', label: 'Speed', type: 'int', min: -4, max: 4, def: 1 },
    { key: 'wob', label: 'Wriggle', type: 'range', min: 0, max: 1.5, step: 0.01, def: 0.6 },
    { key: 'wlen', label: 'Wavelength', type: 'range', min: 0.1, max: 1.5, step: 0.01, def: 0.5 },
    { key: 'wspeed', label: 'Wave speed', type: 'int', min: -3, max: 3, def: 1 },
    { key: 'pm', label: 'Size pulse', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { key: 'pw', label: 'Pulse waves', type: 'int', min: 1, max: 12, def: 4 },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU;
    const closed = p.shape === 'liss';
    let pts = [], rs = H / p.rows;
    if (closed) {
      const N = 720;
      for (let i = 0; i < N; i++) {
        const u = (TAU * i) / N;
        pts.push([W / 2 + W * 0.42 * Math.sin(p.la * u + Math.PI / 4), H / 2 + H * 0.44 * Math.sin(p.lb * u)]);
      }
    } else {
      const rad = rs / 2, x0 = rad + W * 0.04, x1 = W - rad - W * 0.04;
      for (let k = 0; k < p.rows; k++) {
        const y = rs * (k + 0.5), dir = k % 2 ? -1 : 1;
        let xa = dir > 0 ? x0 : x1, xb = dir > 0 ? x1 : x0;
        if (k === 0) xa = -W * 0.3;
        if (k === p.rows - 1) xb = dir > 0 ? W * 1.3 : -W * 0.3;
        const n = Math.max(1, Math.ceil(Math.abs(xb - xa) / 10));
        for (let i = 0; i < n; i++) pts.push([xa + ((xb - xa) * i) / n, y]);
        if (k < p.rows - 1) {
          for (let i = 0; i < 14; i++) { const a = -Math.PI / 2 + (Math.PI * i) / 14; pts.push([xb + dir * rad * Math.cos(a), y + rad + rad * Math.sin(a)]); }
        } else pts.push([xb, y]);
      }
    }
    const cumOf = (P) => {
      const c = [0];
      for (let i = 1; i < P.length; i++) c[i] = c[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      return c;
    };
    const M = pts.length;
    let cum = cumOf(pts);
    let L = cum[M - 1] + (closed ? Math.hypot(pts[0][0] - pts[M - 1][0], pts[0][1] - pts[M - 1][1]) : 0);
    if (p.wob > 0) {
      const nw = closed ? Math.max(1, Math.round(L / (W * p.wlen))) : L / (W * p.wlen);
      const amp = p.wob * (closed ? e.min * 0.05 : rs * 0.3);
      const out = [];
      for (let i = 0; i < M; i++) {
        const a = pts[closed ? PT.mod(i - 1, M) : Math.max(0, i - 1)], b = pts[closed ? (i + 1) % M : Math.min(M - 1, i + 1)];
        const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
        const off = amp * Math.sin(TAU * ((cum[i] / L) * nw - t * p.wspeed));
        out.push([pts[i][0] - (dy / d) * off, pts[i][1] + (dx / d) * off]);
      }
      pts = out;
      cum = cumOf(pts);
      L = cum[M - 1] + (closed ? Math.hypot(pts[0][0] - pts[M - 1][0], pts[0][1] - pts[M - 1][1]) : 0);
    }
    const at = (s) => {
      let lo = 0, hi = M - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
      let a = pts[lo], b = pts[hi], seg = cum[hi] - cum[lo];
      if (closed && s >= cum[M - 1]) { a = pts[M - 1]; b = pts[0]; seg = L - cum[M - 1]; lo = M - 1; }
      const f = seg > 0 ? (s - cum[lo]) / seg : 0;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0])];
    };

    const size = (closed ? e.min * 0.075 : rs * 0.62) * p.size;
    const adv = []; let period = 0;
    for (let i = 0; i < e.ns; i++) { adv[i] = (PT.m(e.seq[i]).w / 100) * size * p.track; period += adv[i]; }
    let count = Infinity;
    if (closed) {
      const reps = Math.max(1, Math.round(L / period)), k = L / (reps * period);
      for (let i = 0; i < e.ns; i++) adv[i] *= k;
      period *= k; count = reps * e.ns;
    }
    let s = PT.mod(t * p.speed, 1) * period - (closed ? 0 : period);
    for (let i = 0; i < count && s < L && i < 6000; i++) {
      const a = adv[i % e.ns], c = s + a / 2;
      s += a;
      if (!closed && (c < 0 || c > L)) continue;
      const q = at(closed ? PT.mod(c, L) : c);
      const sz = size * (1 + p.pm * 0.5 * Math.sin(TAU * ((c / L) * p.pw - t)));
      g.fillStyle = e.colq(i);
      PT.G(g, e.seq[i % e.ns], q[0], q[1], sz, q[2]);
    }
  },
});

// Буквы в пространстве: разный размер, разные углы, перспектива.
PT.register({
  id: 'space', name: 'Space',
  params: [
    { key: 'count', label: 'Count', type: 'int', min: 5, max: 400, def: 110 },
    { key: 'smin', label: 'Smallest', type: 'range', min: 0.02, max: 0.4, step: 0.005, def: 0.05 },
    { key: 'smax', label: 'Largest', type: 'range', min: 0.05, max: 1, step: 0.005, def: 0.45 },
    { key: 'tilt', label: 'Angle spread', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6 },
    { key: 'depth', label: 'Depth', type: 'range', min: 0.1, max: 2, step: 0.01, def: 1 },
    { key: 'persp', label: 'Lens', type: 'range', min: 0.5, max: 4, step: 0.01, def: 1.2 },
    { key: 'orbit', label: 'Camera orbit', type: 'int', min: -2, max: 2, def: 1 },
    { key: 'spin', label: 'Letter spin', type: 'int', min: 0, max: 3, def: 1 },
    { key: 'float', label: 'Float', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { key: 'fog', label: 'Haze', type: 'range', min: 0, max: 1, step: 0.01, def: 0.45 },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU;
    const D = Math.max(W, H) * 1.25;
    let items = e.store.items;
    if (!items) {
      const r = e.rnd(3), a = Math.min(p.smin, p.smax), b = Math.max(p.smin, p.smax);
      items = e.store.items = [];
      for (let i = 0; i < p.count; i++) {
        items.push({
          x: (r() - 0.5) * D, y: (r() - 0.5) * D, z: (r() - 0.5) * D * p.depth,
          size: PT.lerp(a, b, Math.pow(r(), 2.2)) * e.min,
          rx: (r() - 0.5) * TAU * p.tilt, ry: (r() - 0.5) * TAU * p.tilt, rz: (r() - 0.5) * Math.PI * p.tilt,
          sx: Math.round((r() * 2 - 1) * p.spin), sy: Math.round((r() * 2 - 1) * p.spin),
          ph: r(), i,
        });
      }
    }
    const f = p.persp * Math.max(W, H), oa = TAU * t * p.orbit;
    const list = items.map((it) => {
      const ax = it.rx + TAU * t * it.sx, ay = it.ry + TAU * t * it.sy;
      const tr = (v) => PT.rotY(PT.rotY(PT.rotX(PT.rotZ(v, it.rz), ax), ay), oa);
      const C = PT.rotY([it.x, it.y + Math.sin(TAU * (t + it.ph)) * p.float * it.size * 0.6, it.z], oa);
      return { C, U: tr([it.size, 0, 0]), V: tr([0, it.size, 0]), it };
    });
    list.sort((a, b) => b.C[2] - a.C[2]);
    for (const o of list) {
      const zn = PT.clamp(o.C[2] / (D * 1.4) + 0.5, 0, 1);
      g.globalAlpha = 1 - p.fog * zn;
      g.fillStyle = e.col(o.it.i);
      PT.G3(g, e.ch(o.it.i), o.C, o.U, o.V, f, W / 2, H / 2);
    }
    g.globalAlpha = 1;
  },
});

// Спираль: текст закручен к центру, бесконечная воронка.
PT.register({
  id: 'spiral', name: 'Vortex',
  params: [
    { key: 'perTurn', label: 'Letters per turn', type: 'int', min: 6, max: 60, def: 22 },
    { key: 'tight', label: 'Turn density', type: 'range', min: 0.4, max: 0.95, step: 0.005, def: 0.78 },
    { key: 'arms', label: 'Arms', type: 'int', min: 1, max: 8, def: 1 },
    { key: 'size', label: 'Letter size', type: 'range', min: 0.4, max: 2, step: 0.01, def: 1 },
    { key: 'speed', label: 'Speed', type: 'int', min: -3, max: 3, def: 1 },
    { key: 'twist', label: 'Turning', type: 'int', min: -3, max: 3, def: 0 },
    { key: 'orient', label: 'Orientation', type: 'select', options: [['tan', 'Along the turn'], ['rad', 'To the centre']], def: 'tan' },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU;
    const R0 = (Math.hypot(W, H) / 2) * 1.3, dl = TAU / p.perTurn, b = Math.log(p.tight) / TAU;
    // Логарифмическая спираль самоподобна: сдвиг на длину текста возвращает ту же картинку.
    const shift = t * p.speed * e.ns;
    g.translate(W / 2, H / 2);
    for (let arm = 0; arm < p.arms; arm++) {
      g.save();
      g.rotate((TAU * arm) / p.arms + (TAU * p.twist * t) / p.arms);
      for (let j = Math.ceil(-shift), c = 0; c < 5000; j++, c++) {
        const th = (j + shift) * dl, r = R0 * Math.exp(b * th), size = r * dl * 1.2 * p.size;
        if (size < 1.2) break;
        g.fillStyle = e.colq(j);
        PT.G(g, e.sq(j), r * Math.cos(th), r * Math.sin(th), size, p.orient === 'tan' ? th + Math.PI / 2 : th + Math.PI);
      }
      g.restore();
    }
  },
});

// Растяжка: строки текста во весь формат, ширина перетекает от буквы к букве.
PT.register({
  id: 'stretch', name: 'Elastic',
  params: [
    { key: 'rows', label: 'Rows (0 = auto)', type: 'int', min: 0, max: 12, def: 0 },
    { key: 'amp', label: 'Stretch', type: 'range', min: 0, max: 14, step: 0.1, def: 6 },
    { key: 'sharp', label: 'Sharpness', type: 'range', min: 1, max: 8, step: 0.1, def: 3 },
    { key: 'waves', label: 'Waves in a line', type: 'range', min: 0.5, max: 3, step: 0.01, def: 1 },
    { key: 'speed', label: 'Speed', type: 'int', min: -4, max: 4, def: 1 },
    { key: 'rowShift', label: 'Row shift', type: 'range', min: 0, max: 1, step: 0.01, def: 0.25 },
    { key: 'vamp', label: 'Row stretch', type: 'range', min: 0, max: 6, step: 0.1, def: 1.5 },
    { key: 'margin', label: 'Margins', type: 'range', min: 0, max: 0.15, step: 0.005, def: 0.04 },
    { key: 'gap', label: 'Gap', type: 'range', min: 0, max: 1, step: 0.01, def: 0.25 },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU;
    const split = (rows) => {
      const per = Math.ceil(e.n / rows), out = [];
      for (let i = 0; i < e.n; i += per) out.push(e.chars.slice(i, i + per));
      return out;
    };
    let lines;
    if (e.lines.length > 1) lines = e.lines.map((l) => Array.from(l.replace(/\s+/g, '')));
    else if (p.rows > 0) lines = split(Math.min(p.rows, e.n));
    else if (e.words.length > 1) lines = e.words.map((w) => Array.from(w));
    else lines = split(PT.clamp(Math.round(Math.sqrt((e.n * H) / W / 2)), 1, e.n));
    lines = lines.filter((l) => l.length);
    const R = lines.length, mg = p.margin * e.min, gp = p.gap * e.min * 0.04;
    const hs = []; let sh = 0;
    for (let k = 0; k < R; k++) { hs[k] = 1 + p.vamp * Math.pow(0.5 + 0.5 * Math.cos(TAU * (k / R - t * p.speed + 0.5)), 2); sh += hs[k]; }
    let y = mg, idx = 0;
    for (let k = 0; k < R; k++) {
      const h = (hs[k] / sh) * (H - 2 * mg), ln = lines[k], m = ln.length;
      const ws = []; let sw = 0;
      for (let i = 0; i < m; i++) { ws[i] = 1 + p.amp * Math.pow(0.5 + 0.5 * Math.cos(TAU * ((i / m) * p.waves - t * p.speed + k * p.rowShift)), p.sharp); sw += ws[i]; }
      let x = mg;
      for (let i = 0; i < m; i++) {
        const w = (ws[i] / sw) * (W - 2 * mg);
        g.fillStyle = e.col(idx + i);
        PT.fit(g, ln[i], x + w / 2, y + h / 2, w - gp, h - gp, e.vm);
        x += w;
      }
      y += h; idx += m;
    }
  },
});

// Текст на 3D-форме: цилиндр, сфера или тор.
PT.register({
  id: 'form3d', name: '3D form',
  params: [
    { key: 'shape', label: 'Shape', type: 'select', options: [['cyl', 'Cylinder'], ['sphere', 'Sphere'], ['torus', 'Torus']], def: 'cyl' },
    { key: 'rows', label: 'Rows', type: 'int', min: 2, max: 30, def: 9 },
    { key: 'size', label: 'Size', type: 'range', min: 0.3, max: 1.6, step: 0.01, def: 0.9 },
    { key: 'dens', label: 'Density', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1 },
    { key: 'spin', label: 'Turning', type: 'int', min: -3, max: 3, def: 1 },
    { key: 'counter', label: 'Rows turn against each other', type: 'bool', def: true },
    { key: 'flow', label: 'Flow round the tube', type: 'int', min: -3, max: 3, def: 1 },
    { key: 'tiltX', label: 'Tilt forward', type: 'range', min: -1, max: 1, step: 0.01, def: 0.25 },
    { key: 'tiltZ', label: 'Tilt sideways', type: 'range', min: -1, max: 1, step: 0.01, def: -0.15 },
    { key: 'persp', label: 'Lens', type: 'range', min: 0.7, max: 5, step: 0.01, def: 1.6 },
    { key: 'back', label: 'Back side', type: 'select', options: [['dim', 'Dim'], ['hide', 'Hide'], ['show', 'Show']], def: 'dim' },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU, ns = e.ns, rows = p.rows;
    const base = e.min * 0.5 * p.size, items = [];
    const cnt = (circ, sz) => Math.max(1, Math.round(((circ / (sz * 0.72)) * p.dens) / ns)) * ns;
    const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
    const add = (C, u, v, N, arc, sz, ci) => {
      const eu = arc / 0.72, ev = Math.min(sz * 1.15, eu * 1.6);
      items.push({ C, U: mul(u, eu), V: mul(v, ev), N, ci });
    };
    const dirOf = (r) => (p.counter && r % 2 ? -1 : 1);
    if (p.shape === 'cyl') {
      const R = base * 0.78, Hc = R * 2.7, sz = Hc / rows, m = cnt(TAU * R, sz), arc = (TAU * R) / m;
      for (let r = 0; r < rows; r++) {
        const y = -Hc / 2 + sz * (r + 0.5), off = TAU * t * p.spin * dirOf(r);
        for (let i = 0; i < m; i++) {
          const th = (TAU * i) / m + off, s = Math.sin(th), c = Math.cos(th);
          add([R * s, y, -R * c], [c, 0, s], [0, 1, 0], [s, 0, -c], arc, sz, i + r * 2);
        }
      }
    } else if (p.shape === 'sphere') {
      const R = base, sz = (Math.PI * R) / rows;
      for (let r = 0; r < rows; r++) {
        const ph = -Math.PI / 2 + (Math.PI * (r + 0.5)) / rows, cp = Math.cos(ph), sp = Math.sin(ph), Rr = R * cp;
        const m = cnt(TAU * Rr, sz), arc = (TAU * Rr) / m, off = TAU * t * p.spin * dirOf(r);
        for (let i = 0; i < m; i++) {
          const th = (TAU * i) / m + off, s = Math.sin(th), c = Math.cos(th);
          add([Rr * s, R * sp, -Rr * c], [c, 0, s], [-sp * s, cp, sp * c], [cp * s, sp, -cp * c], arc, sz, i + r * 2);
        }
      }
    } else {
      const Rm = base * 0.7, rt = base * 0.36, sz = (TAU * rt) / rows, m = cnt(TAU * Rm, sz);
      for (let r = 0; r < rows; r++) {
        const ps = (TAU * r) / rows + TAU * t * p.flow, cp = Math.cos(ps), sp = Math.sin(ps), Rr = Rm + rt * cp;
        const arc = (TAU * Rr) / m, off = TAU * t * p.spin * dirOf(r);
        for (let i = 0; i < m; i++) {
          const th = (TAU * i) / m + off, s = Math.sin(th), c = Math.cos(th);
          add([Rr * s, rt * sp, -Rr * c], [c, 0, s], [-sp * s, cp, sp * c], [cp * s, sp, -cp * c], arc, sz, i + r * 2);
        }
      }
    }
    const ax = (p.tiltX * Math.PI) / 2, az = (p.tiltZ * Math.PI) / 2, f = p.persp * e.min;
    const T = (v) => PT.rotZ(PT.rotX(v, ax), az);
    for (const it of items) {
      it.C = T(it.C); it.U = T(it.U); it.V = T(it.V);
      const N = T(it.N);
      it.front = N[0] * it.C[0] + N[1] * it.C[1] + N[2] * (it.C[2] + f) < 0;
    }
    items.sort((a, b) => b.C[2] - a.C[2]);
    for (const it of items) {
      if (!it.front && p.back === 'hide') continue;
      g.globalAlpha = !it.front && p.back === 'dim' ? 0.2 : 1;
      g.fillStyle = e.colq(it.ci);
      PT.G3(g, e.sq(it.ci), it.C, it.U, it.V, f, W / 2, H / 2);
    }
    g.globalAlpha = 1;
  },
});

// Рябь: по сетке букв расходятся волны поворота и масштаба.
PT.register({
  id: 'ripple', name: 'Ripple',
  params: [
    { key: 'cols', label: 'Columns', type: 'int', min: 3, max: 40, def: 12 },
    { key: 'size', label: 'Letter size', type: 'range', min: 0.4, max: 1.8, step: 0.01, def: 1 },
    { key: 'shape', label: 'Wave shape', type: 'select', options: [['circle', 'Circles'], ['diamond', 'Diamonds'], ['line', 'Diagonal']], def: 'circle' },
    { key: 'waves', label: 'Waves', type: 'range', min: 0.3, max: 6, step: 0.01, def: 2 },
    { key: 'speed', label: 'Speed', type: 'int', min: -3, max: 3, def: 1 },
    { key: 'rot', label: 'Turn, °', type: 'range', min: 0, max: 360, step: 1, def: 90 },
    { key: 'scl', label: 'Scale', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { key: 'flip', label: 'Flip', type: 'bool', def: false },
    { key: 'cx', label: 'Centre X', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { key: 'cy', label: 'Centre Y', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU;
    const cell = W / p.cols, rows = Math.max(1, Math.round(H / cell)), ch = H / rows;
    const size = cell * 1.05 * p.size, ra = (p.rot * Math.PI) / 180;
    for (let j = 0; j < rows; j++) for (let i = 0; i < p.cols; i++) {
      const x = (i + 0.5) * cell, y = (j + 0.5) * ch;
      const dx = (x - p.cx * W) / e.min, dy = (y - p.cy * H) / e.min;
      const d = p.shape === 'circle' ? Math.hypot(dx, dy) : p.shape === 'diamond' ? Math.abs(dx) + Math.abs(dy) : (dx + dy) * 0.7;
      const ph = TAU * (d * p.waves - t * p.speed), s = Math.sin(ph);
      g.fillStyle = e.col(j * p.cols + i);
      PT.G(g, e.ch(j * p.cols + i), x, y, size * Math.max(0.05, 1 + p.scl * s), ra * s, p.flip ? Math.cos(ph) : 1, 1);
    }
  },
});

// Орбиты: текст летает по наклонённым эллипсам вокруг центральной буквы.
PT.register({
  id: 'orbits', name: 'Planets',
  params: [
    { key: 'count', label: 'Orbits', type: 'int', min: 1, max: 12, def: 6 },
    { key: 'radius', label: 'Orbit size', type: 'range', min: 0.5, max: 2, step: 0.01, def: 1.25 },
    { key: 'squash', label: 'Squash', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.55 },
    { key: 'spread', label: 'Tilt spread', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6 },
    { key: 'size', label: 'Letter size', type: 'range', min: 0.4, max: 2.5, step: 0.01, def: 1 },
    { key: 'speed', label: 'Speed', type: 'int', min: 0, max: 6, def: 1 },
    { key: 'depth', label: 'Depth', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0.45 },
    { key: 'orient', label: 'Letters', type: 'select', options: [['up', 'Upright'], ['tan', 'Along the orbit']], def: 'up' },
    { key: 'sun', label: 'Letter in the centre', type: 'bool', def: true },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU, r = e.rnd(9), list = [];
    const Rmax = e.min * 0.47 * p.radius;
    for (let k = 0; k < p.count; k++) {
      const a = (Rmax * (k + 1.3)) / (p.count + 0.3), b = a * Math.min(1, p.squash * (0.7 + 0.6 * r()));
      const al = (r() - 0.5) * Math.PI * p.spread, ca = Math.cos(al), sa = Math.sin(al);
      const dir = k % 2 ? -1 : 1, sz = e.min * 0.07 * p.size * (0.8 + (0.5 * k) / p.count);
      const circ = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
      const reps = Math.max(1, Math.round(circ / (sz * 0.8) / e.ns)), m = reps * e.ns;
      const rot = (dir * TAU * p.speed * t) / reps;
      for (let i = 0; i < m; i++) {
        const ch = e.seq[i % e.ns];
        if (ch === ' ') continue;
        const u = (-TAU * i) / m + rot, cu = Math.cos(u), su = Math.sin(u), x = a * cu, y = b * su;
        list.push({
          x: x * ca - y * sa, y: x * sa + y * ca, z: su, ch, i,
          size: sz * (1 + p.depth * su),
          rot: p.orient === 'tan' ? Math.atan2(-b * cu, a * su) + al : 0,
        });
      }
    }
    if (p.sun) list.push({ x: 0, y: 0, z: 0, ch: e.ch(0), i: 0, size: e.min * 0.2 * p.size, rot: 0, sun: true });
    list.sort((A, B) => A.z - B.z);
    g.translate(W / 2, H / 2);
    for (const o of list) {
      g.globalAlpha = o.sun ? 1 : 1 - p.depth * 0.7 * (1 - o.z) * 0.5;
      g.fillStyle = o.sun ? e.S.colors[e.S.colorMode === 'mono' ? 0 : 1] : e.colq(o.i);
      PT.G(g, o.ch, o.x, o.y, o.size, o.rot);
    }
    g.globalAlpha = 1;
  },
});

// Перекидное табло: ячейки перелистывают буквы волной.
PT.register({
  id: 'flap', name: 'Board',
  params: [
    { key: 'cols', label: 'Columns', type: 'int', min: 2, max: 24, def: 8 },
    { key: 'aspect', label: 'Cell height', type: 'range', min: 0.8, max: 2.2, step: 0.01, def: 1.35 },
    { key: 'steps', label: 'Flips per loop', type: 'int', min: 1, max: 12, def: 3 },
    { key: 'wave', label: 'Wave', type: 'select', options: [['diag', 'Diagonal'], ['row', 'Row by row'], ['center', 'From the centre'], ['random', 'Random']], def: 'diag' },
    { key: 'spread', label: 'Wave spread', type: 'range', min: 0, max: 1, step: 0.01, def: 0.7 },
    { key: 'dur', label: 'Flip duration', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.7 },
    { key: 'turns', label: 'Turns per flip', type: 'int', min: 1, max: 4, def: 2 },
    { key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.3, step: 0.01, def: 0.08 },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, S = e.S;
    const cw = W / p.cols, rows = Math.max(1, Math.round(H / (cw * p.aspect))), ch = H / rows;
    const gp = (p.gap * cw) / 2, iw = cw - gp * 2, ih = ch - gp * 2;
    let maxW = 1;
    for (const c of e.chars) maxW = Math.max(maxW, PT.m(c).w);
    const size = Math.min((ih * 0.7) / (e.vm.A / 100), (iw * 0.86) / (maxW / 100));
    /* no cards: the letter itself turns over its middle, the old one out, the new one in */
    for (let j = 0; j < rows; j++) for (let i = 0; i < p.cols; i++) {
      let d;
      if (p.wave === 'diag') d = (i + j) / (p.cols + rows);
      else if (p.wave === 'row') d = j / rows;
      else if (p.wave === 'center') d = Math.min(0.999, Math.hypot((i + 0.5) / p.cols - 0.5, (j + 0.5) / rows - 0.5) * 1.4);
      else d = PT.hash(i, j, S.seed) * 0.999;
      const tau = t * p.steps - d * p.spread, k = Math.floor(tau);
      const pr = PT.smooth((tau - k) / p.dur);
      const b = j * p.cols + i, ci = b + PT.mod(k, p.steps), pi = b + PT.mod(k - 1, p.steps);
      const cur = e.ch(ci), prev = e.ch(pi);
      if (pr >= 1) { g.fillStyle = e.col(ci); PT.G(g, cur, (i + 0.5) * cw, (j + 0.5) * ch, size); continue; }
      /* whole turns over the middle: the back shows mirrored; the letters swap edge-on, at the turn nearest the middle */
      const th = pr * Math.PI * 2 * p.turns, old = th < Math.PI * p.turns - Math.PI / 2, c = Math.cos(th);
      g.fillStyle = e.col(old ? pi : ci);
      PT.G(g, old ? prev : cur, (i + 0.5) * cw, (j + 0.5) * ch, size, 0, 1, Math.abs(c) < 0.001 ? 0.001 : c);
    }
  },
});

// Падение: буквы сыплются, сталкиваются и складываются в кучу; в конце цикла пол открывается.
(function () {
  const NS = 720; // шагов симуляции на цикл: состояние зависит только от фазы t
  function init(e) {
    const { W, p } = e, r = e.rnd(11), bodies = [];
    const a = Math.min(p.smin, p.smax), b = Math.max(p.smin, p.smax);
    for (let i = 0; i < p.count; i++) {
      const rad = (PT.lerp(a, b, Math.pow(r(), 2)) * e.min) / 2;
      bodies.push({
        r: rad, m: rad * rad, x: rad + r() * Math.max(1, W - 2 * rad), y: -rad * 1.5,
        vx: (r() - 0.5) * W * 0.004, vy: 0, a: r() * PT.TAU, w: (r() - 0.5) * 0.08,
        born: Math.floor((i * NS * 0.5) / p.count), i, dead: false,
      });
    }
    return { bodies, step: 0 };
  }
  function step(sim, e, n) {
    const { W, H, p } = e, gy = H * 0.0004 * p.grav, floor = n < NS * 0.84, act = [];
    for (const b of sim.bodies) {
      if (n < b.born || b.dead) continue;
      b.vy += gy; b.vx *= 0.995; b.vy *= 0.998;
      b.x += b.vx; b.y += b.vy; b.a += b.w; b.w *= 0.98;
      if (b.y > H + b.r * 3) { b.dead = true; continue; }
      act.push(b);
    }
    for (let it = 0; it < 4; it++) {
      for (let i = 0; i < act.length; i++) {
        const b = act[i];
        for (let j = i + 1; j < act.length; j++) {
          const q = act[j], dx = q.x - b.x, dy = q.y - b.y, rr = b.r + q.r, d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr || d2 === 0) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = rr - d, tm = b.m + q.m;
          b.x -= (nx * ov * q.m) / tm; b.y -= (ny * ov * q.m) / tm;
          q.x += (nx * ov * b.m) / tm; q.y += (ny * ov * b.m) / tm;
          if (it === 0) {
            const rvx = q.vx - b.vx, rvy = q.vy - b.vy, vn = rvx * nx + rvy * ny;
            if (vn < 0) {
              const rest = -vn > gy * 5 ? p.bounce : 0;
              const imp = (-(1 + rest) * vn) / (1 / b.m + 1 / q.m);
              b.vx -= (imp / b.m) * nx; b.vy -= (imp / b.m) * ny;
              q.vx += (imp / q.m) * nx; q.vy += (imp / q.m) * ny;
              const vt = -rvx * ny + rvy * nx;
              b.w += (vt / b.r) * 0.04; q.w += (vt / q.r) * 0.04;
            }
          }
        }
        if (b.x < b.r) { b.x = b.r; if (b.vx < 0) b.vx = -b.vx * p.bounce; }
        if (b.x > W - b.r) { b.x = W - b.r; if (b.vx > 0) b.vx = -b.vx * p.bounce; }
        if (floor && b.y > H - b.r) {
          b.y = H - b.r;
          if (b.vy > 0) b.vy = b.vy > gy * 5 ? -b.vy * p.bounce : 0;
          if (it === 0) { b.vx *= 0.92; b.w = PT.lerp(b.w, b.vx / b.r, 0.2); }
        }
      }
    }
  }
  PT.register({
    id: 'fall', name: 'Pile',
    params: [
      { key: 'count', label: 'Count', type: 'int', min: 5, max: 160, def: 60 },
      { key: 'smin', label: 'Smallest', type: 'range', min: 0.03, max: 0.2, step: 0.005, def: 0.07 },
      { key: 'smax', label: 'Largest', type: 'range', min: 0.05, max: 0.45, step: 0.005, def: 0.2 },
      { key: 'grav', label: 'Gravity', type: 'range', min: 0.4, max: 2.5, step: 0.01, def: 1 },
      { key: 'bounce', label: 'Bounce', type: 'range', min: 0, max: 0.8, step: 0.01, def: 0.3 },
      { key: 'disc', label: 'Discs', type: 'bool', def: false },
    ],
    draw(g, e) {
      const target = Math.floor(e.t * NS);
      let sim = e.store.sim;
      if (!sim || target < sim.step) sim = e.store.sim = init(e);
      while (sim.step < target) { step(sim, e, sim.step); sim.step++; }
      for (const b of sim.bodies) {
        if (sim.step <= b.born || b.dead) continue;
        if (e.p.disc) {
          g.fillStyle = e.col(b.i);
          g.beginPath(); g.arc(b.x, b.y, b.r, 0, PT.TAU); g.fill();
          g.fillStyle = e.S.bg;
          PT.G(g, e.ch(b.i), b.x, b.y, b.r * 1.7, b.a);
        } else {
          g.fillStyle = e.col(b.i);
          PT.G(g, e.ch(b.i), b.x, b.y, b.r * 2.1, b.a);
        }
      }
    },
  });
})();

// Буква из букв: крупный знак, набранный мелкими буквами того же текста.
(function () {
  function mask(cols, rows, paint) {
    const SS = 4, c = document.createElement('canvas');
    c.width = cols * SS; c.height = rows * SS;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#fff'; x.font = PT.fontStr(100); x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    PT.noOutline = true;
    try { paint(x, c.width, c.height); } finally { PT.noOutline = false; }
    const d = x.getImageData(0, 0, c.width, c.height).data, out = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      let s = 0;
      for (let yy = 0; yy < SS; yy++) for (let xx = 0; xx < SS; xx++) s += d[((r * SS + yy) * c.width + q * SS + xx) * 4];
      out[r * cols + q] = s / (SS * SS * 255);
    }
    return out;
  }
  PT.register({
    id: 'lol', name: 'Letter of letters',
    params: [
      { key: 'mode', label: 'Shape', type: 'select', options: [['cycle', 'Letter by letter'], ['word', 'Whole text']], def: 'cycle' },
      { key: 'cols', label: 'Columns', type: 'int', min: 8, max: 90, def: 36 },
      { key: 'margin', label: 'Margins', type: 'range', min: 0, max: 0.2, step: 0.005, def: 0.06 },
      { key: 'bgs', label: 'Background letters', type: 'range', min: 0, max: 1, step: 0.01, def: 0.22 },
      { key: 'morph', label: 'Morph', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.5 },
      { key: 'pulse', label: 'Pulse', type: 'range', min: 0, max: 1, step: 0.01, def: 0.35 },
      { key: 'speed', label: 'Wave speed', type: 'int', min: 0, max: 4, def: 1 },
      { key: 'rot', label: 'Turn, °', type: 'range', min: 0, max: 180, step: 1, def: 0 },
    ],
    draw(g, e) {
      const { W, H, t, p } = e, TAU = PT.TAU, cols = p.cols;
      const cw = W / cols, rows = Math.max(1, Math.round(H / cw)), ch = H / rows;
      const masks = e.store.masks || (e.store.masks = {});
      const get = (key, paint) => masks[key] || (masks[key] = mask(cols, rows, paint));
      const letter = (c) => get('c' + c, (x, w, h) => {
        const m = PT.m(c), bw = m.l + m.r, bh = m.a + m.d;
        if (bw < 1 || bh < 1) return;
        const mg = p.margin * Math.min(w, h);
        let sx = (w - 2 * mg) / bw, sy = (h - 2 * mg) / bh;
        if (sx > sy * 1.6) sx = sy * 1.6;
        if (sy > sx * 1.6) sy = sx * 1.6;
        PT.fit(x, c, w / 2, h / 2, bw * sx, bh * sy, { A: m.a, D: m.d });
      });
      let ma, mb, u = 0;
      if (p.mode === 'word') {
        ma = mb = get('word', (x, w, h) => {
          const src = e.lines.length > 1 ? e.lines : e.words;
          const lines = src.map((l) => Array.from(l.replace(/\s+/g, ''))).filter((l) => l.length);
          const mg = p.margin * Math.min(w, h), lh = (h - 2 * mg) / lines.length, gp = Math.min(w, h) * 0.012;
          lines.forEach((ln, k) => {
            let sum = 0;
            const bw = ln.map((c) => { const m = PT.m(c), v = Math.max(8, m.l + m.r); sum += v; return v; });
            let px = mg;
            ln.forEach((c, i) => {
              const cwid = (bw[i] / sum) * (w - 2 * mg);
              PT.fit(x, c, px + cwid / 2, mg + lh * (k + 0.5), cwid - gp, lh - gp, e.vm);
              px += cwid;
            });
          });
        });
      } else {
        const K = Math.min(e.n, 8), seg = PT.mod(t, 1) * K, k = Math.floor(seg) % K, f = seg - Math.floor(seg);
        ma = letter(e.chars[k]); mb = letter(e.chars[(k + 1) % K]);
        u = f < 1 - p.morph ? 0 : PT.smooth((f - (1 - p.morph)) / p.morph);
      }
      const ra = (p.rot * Math.PI) / 180;
      for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
        const idx = r * cols + q, m = ma[idx] + (mb[idx] - ma[idx]) * u;
        const k = p.bgs + (1 - p.bgs) * m;
        if (k < 0.02) continue;
        const x = (q + 0.5) * cw, y = (r + 0.5) * ch;
        const d = Math.hypot(x - W / 2, y - H / 2) / e.min;
        const wv = Math.sin(TAU * (t * p.speed - d * 2.2));
        g.globalAlpha = p.bgs > 0 ? 0.3 + 0.7 * m : 1;
        g.fillStyle = e.col(idx);
        PT.G(g, e.ch(idx), x, y, cw * 1.3 * k * (1 + p.pulse * 0.45 * m * wv), ra * wv * m);
      }
      g.globalAlpha = 1;
    },
  });
})();

// Поток: слова плывут по полю шума, оставляя шлейф из букв.
PT.register({
  id: 'flow', name: 'Flow',
  params: [
    { key: 'count', label: 'Streams', type: 'int', min: 5, max: 160, def: 50 },
    { key: 'trail', label: 'Trail length', type: 'int', min: 1, max: 40, def: 14 },
    { key: 'smin', label: 'Smallest', type: 'range', min: 0.01, max: 0.1, step: 0.002, def: 0.022 },
    { key: 'smax', label: 'Largest', type: 'range', min: 0.02, max: 0.3, step: 0.002, def: 0.08 },
    { key: 'scale', label: 'Field scale', type: 'range', min: 0.3, max: 4, step: 0.01, def: 1.2 },
    { key: 'curl', label: 'Curl', type: 'range', min: 0.2, max: 3, step: 0.01, def: 1 },
    { key: 'speed', label: 'Speed', type: 'int', min: 1, max: 3, def: 1 },
    { key: 'fade', label: 'Trail fade', type: 'range', min: 0, max: 1, step: 0.01, def: 0.85 },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU;
    let parts = e.store.parts;
    if (!parts) {
      // Траектории считаются один раз; положение на них — чистая функция фазы, поэтому цикл бесшовный.
      const r = e.rnd(5), a = Math.min(p.smin, p.smax), b = Math.max(p.smin, p.smax), k = (p.scale * 2.2) / e.min;
      const fld = (x, y) => PT.noise2(x * k, y * k, e.S.seed) * TAU * 2 * p.curl;
      parts = e.store.parts = [];
      for (let i = 0; i < p.count; i++) {
        const size = PT.lerp(a, b, Math.pow(r(), 1.8)) * e.min, ds = size * 0.82;
        const M = PT.clamp(Math.round((1.5 * Math.max(W, H)) / ds), 16, 220), half = M >> 1;
        const pts = new Float32Array(M * 2), x0 = r() * W, y0 = r() * H;
        let x = x0, y = y0;
        for (let q = half; q < M; q++) { pts[2 * q] = x; pts[2 * q + 1] = y; const an = fld(x, y); x += Math.cos(an) * ds; y += Math.sin(an) * ds; }
        x = x0; y = y0;
        for (let q = half - 1; q >= 0; q--) { const an = fld(x, y); x -= Math.cos(an) * ds; y -= Math.sin(an) * ds; pts[2 * q] = x; pts[2 * q + 1] = y; }
        parts.push({ size, M, pts, ph: r() });
      }
    }
    for (const pt of parts) {
      const { M, pts } = pt, h = PT.mod(t * p.speed + pt.ph, 1) * (M + p.trail);
      const seg = (i) => { i = PT.clamp(i, 0, M - 2); return Math.atan2(pts[2 * i + 3] - pts[2 * i + 1], pts[2 * i + 2] - pts[2 * i]); };
      for (let j = 0; j < p.trail; j++) {
        const q = h - j;
        if (q < 0 || q > M - 1.001) continue;
        const i0 = Math.floor(q), f = q - i0;
        const x = PT.lerp(pts[2 * i0], pts[2 * i0 + 2], f), y = PT.lerp(pts[2 * i0 + 1], pts[2 * i0 + 3], f);
        if (x < -pt.size || x > W + pt.size || y < -pt.size || y > H + pt.size) continue;
        const a0 = seg(i0), a1 = seg(i0 + 1), da = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
        g.globalAlpha = (1 - (p.fade * j) / p.trail) * Math.min(1, q / 3, (M - 1 - q) / 3);
        g.fillStyle = e.col(-1 - j);
        PT.G(g, e.ch(-1 - j), x, y, pt.size, a0 + da * f);
      }
    }
    g.globalAlpha = 1;
  },
});

// Калейдоскоп: сектор с бегущим текстом, зеркально размноженный вокруг центра.
PT.register({
  id: 'kaleido', name: 'Kaleidoscope',
  params: [
    { key: 'sectors', label: 'Mirror pairs', type: 'int', min: 2, max: 16, def: 6 },
    { key: 'size', label: 'Letter size', type: 'range', min: 0.03, max: 0.5, step: 0.005, def: 0.14 },
    { key: 'gapY', label: 'Line spacing', type: 'range', min: 0.7, max: 2, step: 0.01, def: 0.95 },
    { key: 'angle', label: 'Text angle, °', type: 'range', min: 0, max: 360, step: 1, def: 20 },
    { key: 'sx', label: 'Run along lines', type: 'int', min: -3, max: 3, def: 1 },
    { key: 'sy', label: 'Run across', type: 'int', min: -2, max: 2, def: 0 },
    { key: 'rot', label: 'Turning', type: 'int', min: -3, max: 3, def: 0 },
    { key: 'breathe', label: 'Breathing', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0.15 },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, TAU = PT.TAU, ns = e.ns;
    const N = p.sectors * 2, al = TAU / N, Rm = Math.hypot(W, H) / 2 + 2, size = p.size * e.min;
    const cum = []; let Px = 0;
    for (let i = 0; i < ns; i++) { const a = (PT.m(e.seq[i]).w / 100) * size; cum[i] = Px + a / 2; Px += a; }
    const Py = size * p.gapY, z = 1 + p.breathe * Math.sin(TAU * t);
    const ang = (p.angle * Math.PI) / 180, ca = Math.cos(ang), sa = Math.sin(ang);
    const Rc = Rm / z + size, ox = t * p.sx * Px, oy = t * p.sy * 4 * Py;
    // Буквы, попадающие в один сектор, считаются один раз и повторяются во всех секторах.
    const list = [];
    for (let k = Math.floor((-Rc - oy) / Py); k <= Math.ceil((Rc - oy) / Py); k++) {
      const y = k * Py + oy, bx = (PT.mod(k, 4) * Px) / 4 + ox;
      for (let m = Math.floor((-Rc - bx) / Px) - 1; m <= Math.ceil((Rc - bx) / Px); m++) for (let i = 0; i < ns; i++) {
        if (e.seq[i] === ' ') continue;
        const x = bx + m * Px + cum[i];
        const wx = (x * ca - y * sa) * z, wy = (x * sa + y * ca) * z, rad = Math.hypot(wx, wy);
        if (rad > Rm + size * z) continue;
        const am = Math.min(Math.PI, (size * z * 0.9) / Math.max(rad, 1)), a = Math.atan2(wy, wx);
        if (a < -am || a > al + am) continue;
        list.push(x, y, i);
      }
    }
    g.translate(W / 2, H / 2);
    g.rotate(t * p.rot * 2 * al);
    for (let s = 0; s < N; s++) {
      g.save();
      if (s % 2 === 0) g.rotate(s * al);
      else { g.rotate((s + 1) * al); g.scale(1, -1); }
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, Rm, -0.003, al + 0.003); g.closePath(); g.clip();
      g.rotate(ang); g.scale(z, z);
      for (let q = 0; q < list.length; q += 3) {
        g.fillStyle = e.colq(list[q + 2]);
        PT.G(g, e.seq[list[q + 2]], list[q], list[q + 1], size);
      }
      g.restore();
    }
  },
});

/* ---- from the old Type Lab: Echo and Badge, redrawn for this tool (full bleed, three inks, seamless loops) ---- */
/* a letter at size 100 (centred on its advance, cap height centred on y), filled, outlined, or knocked out (ground fill + outline) */
PT.glyph = function (g, ch, x, y, k, mode, ink, ground, lw) {
  const f = PT.cur.font, m = PT.m(ch); if (ch === ' ') return;
  const id = f.meta.gidOf(ch); if (!id) return;
  const sc = 100 / f.upm, p = f.path(id);
  g.save(); g.translate(x - m.w / 2, y + PT.capOff); g.scale(sc, -sc);
  const out = mode !== 'fill' || (PT.cur.outline && !PT.noOutline);
  if (mode === 'knock') { g.fillStyle = ground; g.fill(p); }
  if (mode === 'fill' && !out) { g.fillStyle = ink; g.fill(p); }
  if (out) { g.lineWidth = lw / Math.max(k, 1e-3) / sc; g.lineJoin = 'round'; g.strokeStyle = ink; g.stroke(p); }
  g.restore();
};
const rowW = s => Array.from(s).reduce((a, c) => a + PT.m(c).w, 0);
/* the text as up to five centred rows; one long line is broken into words */
const rowsOf = e => {
  if (e.lines.length > 1) return e.lines.slice(0, 5);
  const w = e.words.filter(Boolean);
  if (w.length <= 1) return w.length ? w : ['A'];
  const out = [], per = Math.ceil(w.length / Math.min(4, w.length));
  for (let i = 0; i < w.length; i += per) out.push(w.slice(i, i + per).join(' '));
  return out;
};

PT.register({
  id: 'echo', name: 'Echo',
  params: [
    { key: 'n', label: 'Copies', type: 'int', min: 2, max: 40, def: 16 },
    { key: 'rad', label: 'Path size', type: 'range', min: 0, max: 0.35, step: 0.005, def: 0.09 },
    { key: 'lag', label: 'Lag', type: 'range', min: 0, max: 1, step: 0.01, def: 0.45 },
    { key: 'grow', label: 'Copies grow', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0 },
    { key: 'size', label: 'Text size', type: 'range', min: 0.4, max: 1.3, step: 0.01, def: 0.95 },
    { key: 'speed', label: 'Laps', type: 'int', min: 1, max: 3, def: 1 },
    { key: 'path', label: 'Path', type: 'select', options: [['circle', 'Circle'], ['eight', 'Figure eight'], ['vertical', 'Up and down'], ['side', 'Side to side']], def: 'circle' },
    { key: 'copy', label: 'Copy look', type: 'select', options: [['knock', 'Knock out'], ['line', 'Outline'], ['fill', 'Filled']], def: 'knock' },
  ],
  draw(g, e) {
    const { W, H, t, p, min } = e, TAU = PT.TAU, rows = rowsOf(e);
    const capH = e.vm.A, lead = 1.08;
    const ww = Math.max(...rows.map(rowW)), k = Math.min(W * p.size / ww, H * p.size * .9 / (capH * lead * rows.length - capH * (lead - 1)));
    const size = 100 * k, lh = capH * lead * k, lw = Math.max(1.5, min * .0035);
    const drawBlock = (cx, cy, s, mode, ink) => {
      const ks = k * s;
      rows.forEach((r, ri) => {
        let x = cx - rowW(r) * ks / 2;
        const y = cy + (ri - (rows.length - 1) / 2) * lh * s;
        g.save(); g.translate(0, 0);
        for (const ch of r) { const w = PT.m(ch).w * ks; g.save(); g.translate(x + w / 2, y); g.scale(ks, ks); PT.glyph(g, ch, 0, 0, ks, mode, ink, e.S.bg, lw); g.restore(); x += w; }
        g.restore();
      });
    };
    void size;
    for (let c = p.n - 1; c >= 0; c--) {
      const u = c / Math.max(1, p.n - 1), ph = TAU * (t * p.speed - u * p.lag), s = 1 + u * p.grow;
      const R = p.rad * min;
      const dx = p.path === 'vertical' ? 0 : p.path === 'side' ? Math.sin(ph) * R * 1.4 : Math.cos(ph) * R;
      const dy = p.path === 'side' ? 0 : Math.sin(p.path === 'eight' ? ph * 2 : ph) * R * (p.path === 'vertical' ? 1.4 : 1);
      const ink = c === 0 ? e.col(0) : e.S.colorMode === 'mono' ? e.S.colors[0] : e.col(c);
      drawBlock(W / 2 + dx, H / 2 + dy, s, c === 0 ? 'fill' : p.copy, ink);
    }
  },
});

PT.register({
  id: 'badge', name: 'Badge',
  params: [
    { key: 'rings', label: 'Rings of text', type: 'int', min: 1, max: 6, def: 3 },
    { key: 'rad', label: 'Size', type: 'range', min: 0.25, max: 0.75, step: 0.01, def: 0.47 },
    { key: 'band', label: 'Ring width', type: 'range', min: 0.08, max: 0.25, step: 0.005, def: 0.15 },
    { key: 'speed', label: 'Turn', type: 'int', min: 0, max: 4, def: 1 },
    { key: 'alt', label: 'Rings turn both ways', type: 'bool', def: true },
    { key: 'disc', label: 'Disc', type: 'bool', def: true },
    { key: 'mid', label: 'Centre', type: 'select', options: [['letter', 'First letter'], ['word', 'First word'], ['none', 'Nothing']], def: 'letter' },
    { key: 'midm', label: 'Centre moves', type: 'select', options: [['still', 'Still'], ['flip', 'Flip'], ['pulse', 'Pulse'], ['spin', 'Spin']], def: 'flip' },
  ],
  draw(g, e) {
    const { W, H, t, p, min } = e, TAU = PT.TAU, f = PT.cur.font;
    const sep = f.meta.gidOf('·') ? ' · ' : f.meta.gidOf('—') ? ' — ' : '   ';
    const unit = Array.from(e.words.join(' ') + sep);
    const Rm = min * p.rad, band = Rm * p.band, capH = e.vm.A, k = band * .62 / capH;
    const uw = unit.reduce((a, c) => a + PT.m(c).w, 0) * k;
    const ri = Rm - band * p.rings - band * .2;
    g.save(); g.translate(W / 2, H / 2);
    if (p.disc && ri > 0) { g.fillStyle = e.S.colorMode === 'mono' ? e.S.colors[0] : e.S.colors[1]; g.beginPath(); g.arc(0, 0, ri, 0, TAU); g.fill(); }
    let idx = 0;
    for (let i = 0; i < p.rings; i++) {
      const rb = Rm - band * (i + .5), circ = TAU * rb, reps = Math.max(1, Math.round(circ / uw)), fct = circ / (reps * uw);
      /* one ring turns by whole repeats of the text per loop, so the loop is seamless */
      const dir = p.alt && i % 2 ? -1 : 1, rot = dir * TAU * p.speed * t / reps + i * .5;
      let x = 0;
      for (let q = 0; q < reps; q++) for (const ch of unit) {
        const w = PT.m(ch).w * k * fct, a = (x + w / 2) / rb + rot; x += w;
        if (ch !== ' ') { g.fillStyle = ch === '·' || ch === '—' ? e.S.colors[e.S.colorMode === 'mono' ? 0 : 2] : e.colq(idx); g.save(); g.rotate(a); PT.G(g, ch, 0, -rb, 100 * k * fct, 0); g.restore(); }
        idx++;
      }
    }
    if (p.mid !== 'none' && ri > band * .5) {
      const txt = p.mid === 'letter' ? Array.from(e.chars.join(''))[0] : e.words[0];
      const ww = rowW(txt), ink = p.disc ? e.S.bg : e.col(0);
      const kk = Math.min(ri * 1.3 / Math.max(ww, 1), ri * 1.1 / capH);
      let sx = 1, sc = 1, rr = 0;
      if (p.midm === 'flip') sx = Math.cos(TAU * t);
      if (p.midm === 'pulse') sc = 1 + .08 * Math.sin(TAU * t);
      if (p.midm === 'spin') rr = TAU * t;
      g.rotate(rr); g.scale(kk * sc * sx, kk * sc);
      let x = -ww / 2;
      for (const ch of txt) { const w = PT.m(ch).w; PT.glyph(g, ch, x + w / 2, 0, kk, 'fill', ink, e.S.bg, 2); x += w; }
    }
    g.restore();
  },
});

/* ---- added 2026-12-24 from the user's references: Stack, Modules, Datamosh, Tracker ---- */
/* the last three draw letters into offscreen frames and cut those into slices and blocks. off(i) is the i-th frame, at the post's own pixel density */
const offs = [];
function off(i, W, H, sc) {
  const c = offs[i] || (offs[i] = document.createElement('canvas')), w = Math.max(1, Math.ceil(W * sc)), h = Math.max(1, Math.ceil(H * sc));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, w, h); x.setTransform(sc, 0, 0, sc, 0, 0);
  return x;
}
const density = g => { const m = g.getTransform(); return Math.hypot(m.a, m.b) || 1; };
/* a word stretched so its ink fills the box exactly */
function fillWord(c, word, x, y, w, h, ink) {
  const ch = Array.from(word), m = ch.map(PT.m); if (!ch.length || w < 2 || h < 2) return;
  let adv = 0, a = 1, d = 0; for (const q of m) { adv += q.w; a = Math.max(a, q.a); d = Math.max(d, q.d); }
  const l = m[0].w / 2 - m[0].l, z = m[m.length - 1], r = z.w / 2 - z.r, kx = w / Math.max(1, adv - l - r), ky = h / (a + d);
  c.save(); c.translate(x, y); c.scale(kx, ky); c.fillStyle = ink;
  let p = -l; ch.forEach((q, i) => { PT.put(c, q, p + m[i].w / 2, a, Math.sqrt(kx * ky)); p += m[i].w; });
  c.restore();
}
/* copy the box x, y, w, h of a frame to g, bent or broken. env 0…1 is how broken it is now; every kind repeats after one loop */
function distort(g, cv, sc, x, y, w, h, kind, amt, env, t, seed) {
  const TAU = PT.TAU, slice = (sy, sh, dx) => {
    const hh = Math.min(sh + .6 / sc, y + h - sy); if (hh <= 0) return;
    g.drawImage(cv, x * sc, sy * sc, w * sc, hh * sc, x + dx, sy, w, hh);
  };
  if (kind === 'none' || amt <= 0) { slice(y, h, 0); return; }
  if (kind === 'wave') {
    const A = amt * Math.min(w, h) * .16, s = Math.max(2, h / 260), f = 1.2 + PT.hash(seed, 3, 1) * 1.6, o = PT.hash(seed, 4, 1);
    for (let q = 0; q < h; q += s) { const u = q / h; slice(y + q, s, A * (Math.sin(TAU * (u * f + t + o)) * .7 + Math.sin(TAU * (u * f * 2.7 - t * 2 + o)) * .3) * (.35 + .65 * env)); }
    return;
  }
  const step = Math.floor(t * 48 + 1e-6);
  if (kind === 'teeth') {
    const n = Math.max(6, Math.round(h / Math.max(8, w * .035))), s = h / n, A = amt * w * .07 * (.25 + env);
    for (let i = 0; i < n; i++) slice(y + i * s, s, (i % 2 ? 1 : -1) * A);
    return;
  }
  if (kind === 'tear') {
    let q = 0, i = 0;
    while (q < h) {
      const s = Math.max(3, h * (.004 + .05 * Math.pow(PT.hash(i, seed, 11), 3))), on = PT.hash(i, Math.floor(step / 2), seed + 5) < .7 * env;
      slice(y + q, s, on ? (PT.hash(i, step, seed + 9) - .5) * w * amt * .5 * env * env : 0); q += s; i++;
    }
    return;
  }
  /* blocks: rows of macroblocks, runs of them jump sideways by whole blocks */
  const bw = Math.max(10, w / 22), bh = bw * .42, rows = Math.ceil(h / bh);
  for (let j = 0; j < rows; j++) {
    let i = 0; const sy = y + j * bh, sh = Math.min(bh, y + h - sy);
    while (i * bw < w) {
      const run = 1 + Math.floor(PT.hash(i, j, seed + 21) * 6), rw = Math.min(run * bw, w - i * bw), on = PT.hash(i, j * 7 + Math.floor(step / 3), seed + 31) < env * .6;
      const shift = on ? Math.round((PT.hash(i, j + step * 13, seed + 41) - .5) * 9 * amt) * bw : 0;
      const sx = PT.clamp(i * bw + shift, 0, Math.max(0, w - rw)), hh = Math.min(sh + .6 / sc, y + h - sy);
      if (hh > 0) g.drawImage(cv, (x + sx) * sc, sy * sc, rw * sc, hh * sc, x + i * bw, sy, rw + .6 / sc, hh);
      i += run;
    }
  }
}
const DIST = [['mix', 'Mixed'], ['wave', 'Wave'], ['tear', 'Tear'], ['blocks', 'Blocks'], ['teeth', 'Teeth'], ['none', 'Clean']];
const kindFor = (k, h) => k === 'mix' ? ['wave', 'tear', 'blocks', 'wave', 'teeth', 'none'][Math.floor(h * 6)] : k;
/* 0 most of the time, a rounded burst n times a loop */
const burst = (t, n, o) => { const u = PT.mod(t * n + o, 1); return u < .4 ? Math.pow(Math.sin(Math.PI * u / .4), 1.5) : 0; };
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); return .3 * c[0] + .59 * c[1] + .11 * c[2]; };

PT.register({
  id: 'stack', name: 'Stack',
  params: [
    { key: 'unit', label: 'Stamp', type: 'select', options: [['letter', 'Letters'], ['pair', 'Pairs'], ['word', 'Words']], def: 'pair' },
    { key: 'size', label: 'Size', type: 'range', min: 0.15, max: 0.9, step: 0.01, def: 0.36 },
    { key: 'per', label: 'Copies of each', type: 'int', min: 2, max: 30, def: 6 },
    { key: 'len', label: 'Trail', type: 'range', min: 0.1, max: 1, step: 0.01, def: 0.6 },
    { key: 'path', label: 'Path', type: 'select', options: [['snake', 'Snake'], ['circle', 'Circle'], ['eight', 'Figure eight'], ['knot', 'Knot']], def: 'snake' },
    { key: 'reach', label: 'Path size', type: 'range', min: 0.1, max: 0.6, step: 0.01, def: 0.34 },
    { key: 'loose', label: 'Loose', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { key: 'twist', label: 'Twist', type: 'range', min: 0, max: 1, step: 0.01, def: 0.2 },
    { key: 'line', label: 'Outline', type: 'range', min: 0, max: 3, step: 0.05, def: 1 },
    { key: 'tints', label: 'Tints of the inks', type: 'bool', def: true },
  ],
  draw(g, e) {
    const { W, H, t, p, min } = e, TAU = PT.TAU, S = e.S;
    const units = p.unit === 'word' ? e.words.filter(Boolean) : p.unit === 'letter' ? e.chars : e.words.flatMap(w => { const c = Array.from(w), o = []; for (let i = 0; i < c.length; i += 2) o.push(c.slice(i, i + 2).join('')); return o; });
    if (!units.length) return;
    /* whole repeats of the text on a closed path; a stamp stays where it was laid, the head runs on */
    const G = units.length * Math.max(1, Math.ceil(6 / units.length)), M = G * p.per, head = t * M, keep = Math.max(2, Math.round(M * p.len));
    const base = S.colorMode === 'mono' ? [S.colors[0]] : S.colors, bl = lum(S.bg);
    let cols = p.tints ? base.flatMap(c => [c, PT.mix(c, '#ffffff', .42), PT.mix(c, '#000000', .45)]) : base.slice();
    const rgbLum = c => c[0] === '#' ? lum(c) : (m => (.3 * m[0] + .59 * m[1] + .11 * m[2]) / 255)(c.match(/\d+/g).map(Number));
    if (cols.length > 3) { const ok = cols.filter(c => Math.abs(rgbLum(c) - bl) > .09); if (ok.length > 2) cols = ok; }
    /* any colour, never the same as the stamp before */
    const raw = j => Math.floor(PT.hash(PT.mod(j, M * 8), 3, S.seed) * cols.length), colAt = j => { const a = raw(j); return cols[cols.length > 1 && a === raw(j - 1) ? (a + 1) % cols.length : a]; };
    const rx = W * p.reach, ry = H * p.reach, pos = u => {
      const a = TAU * u;
      if (p.path === 'circle') return [Math.cos(a) * rx, Math.sin(a) * rx];
      if (p.path === 'eight') return [Math.sin(a * 2) * rx, Math.cos(a) * ry];
      if (p.path === 'knot') return [Math.sin(a * 3) * rx, Math.cos(a * 2) * ry];
      return [(Math.sin(a * 3) * .55 + Math.sin(a) * .45) * rx, -Math.cos(a) * ry];
    };
    const keepAxes = PT.cur.axes, lw = p.line * min * .0032;
    g.lineJoin = 'miter'; g.miterLimit = 3;
    const f = PT.cur.font, stamp = (j, u, s) => {
      const jm = PT.mod(j, M), lo = s < 0 ? 0 : p.loose * min * .05, un = Array.from(units[Math.floor(jm / p.per) % units.length]), q = pos(u);
      /* every stamp keeps the axes of the moment it was laid */
      if (keepAxes) PT.cur.axes = e.at(PT.mod(u, 1));
      f.setAxes(PT.cur.axes);
      const ms = un.map(PT.m), ww = ms.reduce((a, m) => a + m.w, 0), k = Math.min(min * p.size / e.vm.A, W * (p.unit === 'word' ? .8 : .62) / Math.max(1, ww)) * Math.abs(s), sc = 100 / f.upm;
      g.save(); g.translate(W / 2 + q[0] + (PT.hash(jm, 5, S.seed) - .5) * lo, H / 2 + q[1] + (PT.hash(jm, 6, S.seed) - .5) * lo); g.rotate(p.twist * Math.sin(TAU * u * 2 + 1)); g.scale(k, k);
      let x = -ww / 2; un.forEach((ch, i) => {
        const id = f.meta.gidOf(ch); if (id) { const pa = f.path(id); g.save(); g.translate(x, PT.capOff); g.scale(sc, -sc); g.lineWidth = lw * 2 / (k * sc); g.strokeStyle = S.bg; if (lw > 0) g.stroke(pa); g.fillStyle = colAt(jm + i * M); if (PT.cur.outline) { g.fillStyle = S.bg; g.fill(pa); g.lineWidth = lw * 1.4 / (k * sc); g.strokeStyle = colAt(jm + i * M); g.stroke(pa); } else g.fill(pa); g.restore(); }
        x += ms[i].w;
      });
      g.restore();
    };
    const j1 = Math.floor(head);
    for (let j = j1 - keep + 1; j <= j1; j++) { const age = (head - j) / keep; stamp(j, j / M, PT.smooth((1 - age) * 7)); }
    /* the head glides between two stamps, in the colour its letter opened with */
    stamp(Math.floor(head / p.per) * p.per, head / M, -1);
    PT.cur.axes = keepAxes; f.setAxes(keepAxes);
  },
});

PT.register({
  id: 'modules', name: 'Modules',
  params: [
    { key: 'cols', label: 'Columns', type: 'int', min: 1, max: 6, def: 4 },
    { key: 'rows', label: 'Rows', type: 'int', min: 2, max: 12, def: 6 },
    { key: 'merge', label: 'Merged cells', type: 'range', min: 0, max: 1, step: 0.01, def: 0.55 },
    { key: 'vary', label: 'Size contrast', type: 'range', min: 0, max: 1, step: 0.01, def: 0.7 },
    { key: 'states', label: 'Layouts per loop', type: 'int', min: 1, max: 8, def: 3 },
    { key: 'kind', label: 'Distortion', type: 'select', options: DIST, def: 'mix' },
    { key: 'amt', label: 'Strength', type: 'range', min: 0, max: 1, step: 0.01, def: 0.55 },
    { key: 'empty', label: 'Empty cells', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0.14 },
    { key: 'solid', label: 'Filled cells', type: 'range', min: 0, max: 1, step: 0.01, def: 0.25 },
  ],
  draw(g, e) {
    const { W, H, t, p, min } = e, S = e.S, sc = density(g), sd = S.seed;
    const words = e.words.filter(Boolean), K = p.states;
    if (!e.store.cells) {
      const used = new Set(), cells = [], r = e.rnd(5), k = (x, y) => y * p.cols + x;
      for (let y = 0; y < p.rows; y++) for (let x = 0; x < p.cols; x++) {
        if (used.has(k(x, y))) continue;
        let sx = 1, sy = 1;
        if (r() < p.merge) { sx = 1 + Math.floor(r() * 3); sy = 1 + Math.floor(r() * 2.6); }
        while (sx > 1 && (x + sx > p.cols || Array.from({ length: sx }, (_, i) => used.has(k(x + i, y))).some(Boolean))) sx--;
        sy = Math.min(sy, p.rows - y);
        for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) used.add(k(x + i, y + j));
        /* of three words the one whose length suits the cell best */
        const ar = (W / p.cols * sx) / (H / p.rows * sy);
        const word = [r(), r(), r()].map(q => words[Math.floor(q * words.length)]).sort((a, b) => Math.abs(Math.log(ar / (.5 * [...a].length))) - Math.abs(Math.log(ar / (.5 * [...b].length))))[0];
        cells.push({ x, y, sx, sy, word });
      }
      e.store.cells = cells;
    }
    /* the tracks of the grid hold a layout, then snap to the next */
    const tk = t * K, s0 = Math.floor(tk) % K, s1 = (s0 + 1) % K, u = tk - Math.floor(tk), z = PT.clamp((u - .62) / .38, 0, 1), m = z < .5 ? 8 * z ** 4 : 1 - Math.pow(-2 * z + 2, 4) / 2;
    const tracks = (n, size, id) => {
      const w = i => { const v = s => 1 + p.vary * 5 * Math.pow(PT.hash(i, s + id * 50, sd), 3); return PT.lerp(v(s0), v(s1), K > 1 ? m : 0); };
      const a = Array.from({ length: n }, (_, i) => w(i)), sum = a.reduce((x, y) => x + y, 0), o = [0]; a.forEach(v => o.push(o[o.length - 1] + v / sum * size)); return o;
    };
    const X = tracks(p.cols, W, 1), Y = tracks(p.rows, H, 2), gap = min * .005, role = m > .5 ? s1 : s0;
    const c = off(0, W, H, sc), jobs = [];
    e.store.cells.forEach((q, i) => {
      const x = X[q.x] + gap, y = Y[q.y] + gap, w = X[q.x + q.sx] - X[q.x] - gap * 2, h = Y[q.y + q.sy] - Y[q.y] - gap * 2;
      if (w < 2 || h < 2) return;
      if (PT.hash(i, role, sd + 71) < p.empty) return;
      const ink = S.colorMode === 'cycle' ? S.colors[[0, 1, 0, 2, 0][(i + role) % 5]] : S.colorMode === 'first' ? S.colors[(i + role * 3) % e.store.cells.length === 0 ? 1 : 0] : S.colorMode === 'random' ? S.colors[Math.floor(PT.hash(i, role, sd + 3) * 3)] : S.colors[0];
      const solid = PT.hash(i, role, sd + 73) < p.solid, kind = kindFor(p.kind, PT.hash(i, role, sd + 77));
      const pad = kind === 'wave' ? Math.min(w, h) * p.amt * .08 : 0, in2 = solid ? Math.min(w, h) * .05 : 0;
      fillWord(c, q.word, x + pad + in2, y + in2, w - (pad + in2) * 2, h - in2 * 2, solid ? S.bg : ink);
      jobs.push({ x, y, w, h, solid: solid && ink, kind, i });
    });
    for (const j of jobs) {
      g.save(); g.beginPath(); g.rect(j.x, j.y, j.w, j.h); g.clip();
      if (j.solid) { g.fillStyle = j.solid; g.fillRect(j.x, j.y, j.w, j.h); }
      const env = Math.max(burst(t, 1 + j.i % 2, PT.hash(j.i, 9, sd)), .6 * Math.sin(Math.PI * z));
      distort(g, c.canvas, sc, j.x, j.y, j.w, j.h, j.kind, p.amt, env, t, sd + j.i * 17);
      g.restore();
    }
  },
});

PT.register({
  id: 'mosh', name: 'Datamosh',
  params: [
    { key: 'rows', label: 'Rows of words', type: 'int', min: 1, max: 8, def: 3 },
    { key: 'states', label: 'Changes per loop', type: 'int', min: 1, max: 6, def: 3 },
    { key: 'block', label: 'Block size', type: 'range', min: 0.01, max: 0.12, step: 0.002, def: 0.034 },
    { key: 'flat', label: 'Block height', type: 'range', min: 0.15, max: 1.5, step: 0.01, def: 0.42 },
    { key: 'melt', label: 'Broken for', type: 'range', min: 0.2, max: 1, step: 0.01, def: 0.55 },
    { key: 'drift', label: 'Drift', type: 'range', min: 0, max: 1, step: 0.01, def: 0.45 },
    { key: 'smear', label: 'Smear', type: 'range', min: 0, max: 1, step: 0.01, def: 0.35 },
    { key: 'from', label: 'Breaks from', type: 'select', options: [['top', 'Top'], ['side', 'Side'], ['center', 'Centre'], ['random', 'Everywhere']], def: 'top' },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, S = e.S, sc = density(g), sd = S.seed;
    const words = e.words.filter(Boolean), K = p.states, tk = t * K, k0 = Math.floor(tk) % K, u = tk - Math.floor(tk);
    /* a state: the words move up by one row, the row heights change with them */
    const frame = (n, st) => {
      const c = off(n, W, H, sc), a = Array.from({ length: p.rows }, (_, i) => .5 + 1.8 * Math.pow(PT.hash(i, st, sd + 5), 2)), sum = a.reduce((x, y) => x + y, 0), gap = Math.min(W, H) * .012; let y = 0;
      a.forEach((v, i) => { const h = v / sum * H, n2 = i + st; fillWord(c, words[(n2 + (st * p.rows)) % words.length], gap, y + gap / 2, W - gap * 2, h - gap, S.colorMode === 'mono' ? S.colors[0] : S.colorMode === 'first' ? S.colors[i === st % p.rows ? 1 : 0] : S.colorMode === 'random' ? S.colors[Math.floor(PT.hash(i, st, sd) * 3)] : S.colors[(i * 2 + st) % 3]); y += h; });
      return c.canvas;
    };
    const A = frame(0, k0), from = 1 - p.melt, q = (u - from) / p.melt;
    if (q <= 0) { g.drawImage(A, 0, 0, W, H); return; }
    const B = frame(1, (k0 + 1) % K);
    const bw = Math.max(6, Math.min(W, H) * p.block), bh = Math.max(3, bw * p.flat), nx = Math.ceil(W / bw), ny = Math.ceil(H / bh), step = Math.floor(t * 60 + 1e-6), win = .3, ov = .6 / sc;
    for (let j = 0; j < ny; j++) {
      let i = 0;
      while (i < nx) {
        /* runs of blocks break together; first they slide and smear, then the next word is there */
        const run = 1 + Math.floor(PT.hash(i, j, sd + 11) * 5), x = i * bw, y = j * bh, w = Math.min(run * bw, W - x), h = Math.min(bh, H - y);
        const cx = (x + w / 2) / W, cy = y / H, dir = p.from === 'top' ? cy : p.from === 'side' ? cx : p.from === 'center' ? Math.hypot(cx - .5, cy - .5) * 1.4 : PT.hash(i, j, sd + 13);
        const th = (dir * .5 + PT.noise2(cx * 5, cy * 9, sd + 17) * .3 + PT.hash(i, j, sd + 19) * .2) * (1 - win), l = (q - th) / win;
        const src = l < .5 ? A : B;
        if (l <= 0 || l >= 1) g.drawImage(l <= 0 ? A : B, x * sc, y * sc, w * sc, (h + ov) * sc, x, y, w + ov, h + ov);
        else {
          const m = Math.sin(Math.PI * l), hold = Math.floor(step / 2), dx = Math.round((PT.hash(j, Math.floor(i / 6), sd + 23) - .5 + (PT.hash(i, j + hold * 31, sd + 29) - .5) * .5) * 2 * p.drift * m * W * .45 / bw) * bw;
          const sx = PT.clamp(x + dx, 0, W - w);
          if (PT.hash(i, j, sd + 37) < p.smear) g.drawImage(src, sx * sc, y * sc, 1, h * sc, x, y, w + ov, h + ov);
          else g.drawImage(src, sx * sc, y * sc, w * sc, (h + ov) * sc, x, y, w + ov, h + ov);
        }
        i += run;
      }
    }
  },
});

PT.register({
  id: 'tracker', name: 'Windows',
  params: [
    { key: 'rows', label: 'Rows of words', type: 'int', min: 1, max: 6, def: 2 },
    { key: 'cuts', label: 'Word changes', type: 'int', min: 1, max: 6, def: 3 },
    { key: 'n', label: 'Windows', type: 'int', min: 2, max: 40, def: 14 },
    { key: 'size', label: 'Window size', type: 'range', min: 0.03, max: 0.5, step: 0.005, def: 0.22 },
    { key: 'win', label: 'In the window', type: 'select', options: [['mix', 'Mixed'], ['color', 'Colour'], ['letter', 'Whole letter'], ['flip', 'Mirror']], def: 'mix' },
    { key: 'lives', label: 'Jumps per loop', type: 'int', min: 1, max: 8, def: 3 },
    { key: 'kind', label: 'Distortion', type: 'select', options: DIST.slice(1), def: 'wave' },
    { key: 'amt', label: 'Strength', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
  ],
  draw(g, e) {
    const { W, H, t, p, min } = e, S = e.S, sc = density(g), sd = S.seed, c = S.colors;
    const words = e.words.filter(Boolean), R = p.rows, st = Math.floor(t * p.cuts) % p.cuts, cu = t * p.cuts % 1, cut = Math.max(0, 1 - Math.min(cu, 1 - cu) / .09);
    /* the words themselves, set to the full post and distorted */
    const pad = min * .035, rh = (H - pad) / R, glyphs = [], row = i => words[(st * R + i) % words.length];
    const raw = off(0, W, H, sc);
    for (let i = 0; i < R; i++) fillWord(raw, row(i), pad, pad + i * rh, W - pad * 2, rh - pad, S.colorMode === 'random' || S.colorMode === 'cycle' ? c[[0, 0, 2][i % 3]] : c[0]);
    for (let i = 0; i < R; i++) { const ch = [...row(i)], ws = ch.map(x => PT.m(x).w), sum = ws.reduce((a, b) => a + b, 0) || 1; let x = pad; ch.forEach((a, n) => { const ww = ws[n] / sum * (W - pad * 2); glyphs.push([x, pad + i * rh, ww, rh - pad, a]); x += ww; }); }
    const fr = off(1, W, H, sc);
    for (let i = 0; i < R; i++) cut > 0 ? distort(fr, raw.canvas, sc, 0, pad / 2 + i * rh, W, rh, i % 2 ? 'blocks' : 'tear', .9, cut, t, sd + i * 7) : distort(fr, raw.canvas, sc, 0, pad / 2 + i * rh, W, rh, p.kind, p.amt * (p.kind === 'wave' ? .4 : 1), p.kind === 'wave' ? 1 : burst(t, 2, i * .37), t, sd + i * 7);
    g.drawImage(fr.canvas, 0, 0, W, H);
    /* windows: each opens on a part of a letter, drifts a little, then jumps to another. Only the letters change in it:
       another ink, one whole letter or a mirror. Never a magnified part: it turns into plain rectangles. No frames, marks or labels (user 2026-12-27) */
    const mono = S.colorMode === 'mono', acc = mono ? c[0] : c[1];
    const x2 = off(2, W, H, sc); x2.setTransform(1, 0, 0, 1, 0, 0); x2.drawImage(fr.canvas, 0, 0); x2.globalCompositeOperation = 'source-in'; x2.fillStyle = acc; x2.fillRect(0, 0, x2.canvas.width, x2.canvas.height);
    for (let i = 0; i < p.n; i++) {
      const v = t * p.lives + i / p.n, k = Math.floor(v), l = v - k, h = a => PT.hash(i, PT.mod(k, p.lives) * 97 + a, sd + 200), q = glyphs[Math.floor(PT.mod(i * .618034 + PT.hash(PT.mod(k, p.lives), 1, sd), 1) * glyphs.length)];
      const w0 = min * p.size * (.5 + 1.1 * h(2)), hh = min * p.size * (.4 + 1.3 * h(3) * h(3)), d = min * .05 * (l - .5);
      const cx = PT.clamp(q[0] + h(4) * q[2] + d * (h(6) - .5) * 2, w0 / 2, Math.max(w0 / 2, W - w0 / 2)), cy = PT.clamp(q[1] + h(5) * q[3] + d * (h(7) - .5) * 2, hh / 2, Math.max(hh / 2, H - hh / 2));
      const w = w0 * PT.smooth(l / .08) * PT.smooth((1 - l) / .08); if (w < 1) continue;
      const kind = p.win !== 'mix' ? p.win : mono ? (h(8) < .6 ? 'letter' : 'flip') : h(8) < .4 ? 'color' : h(8) < .8 ? 'letter' : 'flip', ink = h(9) < .6 ? acc : null;
      g.save(); g.beginPath(); g.rect(cx - w / 2, cy - hh / 2, w, hh); g.clip(); g.fillStyle = S.bg; g.fillRect(cx - w / 2, cy - hh / 2, w, hh);
      if (kind === 'letter') { const o = min * .006; fillWord(g, q[4], cx - w / 2 + o, cy - hh / 2 + o, w - o * 2, hh - o * 2, ink || c[0]); }
      else { if (kind === 'flip') { g.translate(cx * 2, 0); g.scale(-1, 1); } g.drawImage(kind === 'color' || ink ? x2.canvas : fr.canvas, 0, 0, W, H); }
      g.restore();
    }
  },
});

/* ---- Details (user's reference, 2026-12-27): a grid of close-ups; in every cell the camera travels over a letter, then the next letter pushes in ---- */
/* where to look: a small raster of the glyph with running sums of its ink and of its bends (curves and joints, not straight edges) */
function inkMap(ch) {
  const m = PT.m(ch), w = Math.max(4, Math.ceil(m.l + m.r)), h = Math.max(4, Math.ceil(m.a + m.d));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#000'; PT.put(x, ch, m.l, m.a, 1);
  const d = x.getImageData(0, 0, w, h).data, on = (i, j) => i >= 0 && j >= 0 && i < w && j < h && d[(j * w + i) * 4 + 3] > 127 ? 1 : 0;
  const W1 = w + 1, ink = new Float32Array(W1 * (h + 1)), bend = new Float32Array(W1 * (h + 1));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = on(i, j), b = on(i + 1, j), e = on(i, j + 1), f = on(i + 1, j + 1), s = a + b + e + f, q = (j + 1) * W1 + i + 1;
    ink[q] = a + ink[q - 1] + ink[q - W1] - ink[q - W1 - 1];
    bend[q] = (s === 1 || s === 3 || (s === 2 && a === f) ? 1 : 0) + bend[q - 1] + bend[q - W1] - bend[q - W1 - 1];
  }
  const sum = (t, x0, y0, x1, y1) => { const X = v => PT.clamp(Math.round(v), 0, w), Y = v => PT.clamp(Math.round(v), 0, h); return t[Y(y1) * W1 + X(x1)] - t[Y(y0) * W1 + X(x1)] - t[Y(y1) * W1 + X(x0)] + t[Y(y0) * W1 + X(x0)]; };
  return { w, h, ink: (...a) => sum(ink, ...a), bend: (...a) => sum(bend, ...a) };
}
const ALPHABET = Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&?');

PT.register({
  id: 'details', name: 'Details',
  params: [
    { key: 'cols', label: 'Columns', type: 'int', min: 1, max: 8, def: 4 },
    { key: 'rows', label: 'Rows', type: 'int', min: 1, max: 10, def: 5 },
    { key: 'from', label: 'Letters', type: 'select', options: [['all', 'Whole alphabet'], ['text', 'My text']], def: 'all' },
    { key: 'zoom', label: 'Zoom', type: 'range', min: 0.8, max: 6, step: 0.05, def: 1.9 },
    { key: 'vary', label: 'Zoom contrast', type: 'range', min: 0, max: 1, step: 0.01, def: 0.35 },
    { key: 'shots', label: 'Shots per loop', type: 'int', min: 1, max: 8, def: 3 },
    { key: 'stay', label: 'Stay on the letter', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { key: 'drift', label: 'Drift', type: 'range', min: 0, max: 1, step: 0.01, def: 0.3 },
    { key: 'order', label: 'Order', type: 'select', options: [['random', 'Random'], ['wave', 'Diagonal'], ['same', 'Together']], def: 'random' },
    { key: 'solid', label: 'Coloured cells', type: 'range', min: 0, max: 1, step: 0.01, def: 0.35 },
  ],
  draw(g, e) {
    const { W, H, t, p } = e, S = e.S, sd = S.seed, c = S.colors, f = PT.cur.font, keepAxes = PT.cur.axes, K = p.shots, N = p.cols * p.rows;
    /* cells stand edge to edge: no gaps, no borders (user 2026-12-27) */
    const cw = W / p.cols, chh = H / p.rows;
    if (cw < 2 || chh < 2) return;
    const base = Math.sqrt(cw * chh) * p.zoom;
    if (!e.store.plan || e.store.font !== f) {
      const pool = (p.from === 'all' ? ALPHABET : [...new Set(e.chars)]).filter(q => q.trim() && f.meta.gidOf(q)), maps = {}, r = e.rnd(9);
      const deck = []; const deal = () => { if (!deck.length) { deck.push(...pool); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; } } return deck.pop(); };
      e.store.font = f;
      /* a letter is looked at in several states of the axes; a view has to be good in all of them */
      const look = ch => { const list = (keepAxes ? [0, .17, .33, .5, .75] : [0]).map(q => { if (keepAxes) PT.cur.axes = e.at(q); f.setAxes(PT.cur.axes); return inkMap(ch); });
        return { list, size: Math.max(20, list.reduce((a, M) => a + Math.sqrt(M.w * M.h), 0) / list.length) }; };
      e.store.plan = !pool.length ? [] : Array.from({ length: N }, () => {
        const shots = [];
        for (let k = 0; k < K; k++) {
          const prev = shots[k - 1], same = prev && r() < p.stay, ch = same ? prev.ch : deal(), L = maps[ch] || (maps[ch] = look(ch)), z = same ? prev.z : Math.pow(2, (r() - .5) * 2 * p.vary) / L.size;
          const w = cw / (base * z), h = chh / (base * z), side = Math.sqrt(w * h), list = [];
          for (let j = 0; j <= 10; j++) for (let i = 0; i <= 10; i++) {
            const u = .14 + i * .072, v = .14 + j * .072, far = same ? Math.min(1, Math.hypot(u - prev.u, v - prev.v) * L.size / side) : 0; let s = 9;
            for (const M of L.list) {
              const x = u * M.w, y = v * M.h, a = [x - w / 2, y - h / 2, x + w / 2, y + h / 2], i2 = [x - w * .36, y - h * .36, x + w * .36, y + h * .36], cov = M.ink(...a) / (w * h), b = M.bend(...i2);
              s = Math.min(s, Math.min(1, b / (side * .5)) + Math.min(3, b) * .25 - Math.abs(cov - .48) * 1.6 - (cov < .2 || cov > .85 ? .7 : 0));
            }
            list.push({ u, v, s: s + far * .6 });
          }
          list.sort((a, b) => b.s - a.s); const b = list[Math.floor(r() * 5)], an = r() * PT.TAU;
          shots.push({ ch, z, u: b.u, v: b.v, dx: Math.cos(an), dy: Math.sin(an), run: same ? prev.run : k, dir: Math.floor(r() * 4), c1: r(), c2: r(), c3: r() });
        }
        return shots;
      });
    }
    const mono = S.colorMode === 'mono', all = [S.bg, ...(mono ? [c[0]] : c)];
    const paint = (s, i) => { /* ground and ink of a shot; they hold while the camera stays on the letter */
      const own = mono ? c[0] : S.colorMode === 'first' ? (s.c2 < .2 ? c[1] : c[0]) : c[Math.floor(s.c2 * 3)];
      if (s.c1 >= p.solid) return [S.bg, own];
      const o = all.filter(q => q !== own).sort((a, b) => Math.abs(lum(b) - lum(own)) - Math.abs(lum(a) - lum(own)));
      return [own, o[o.length > 2 && s.c3 < .4 && Math.abs(lum(o[1]) - lum(own)) > .3 ? 1 : 0]];
    };
    /* edges on whole pixels, or a hairline shows between two cells of one colour */
    const dens = density(g), snap = v => Math.round(v * dens) / dens;
    const move = .3, ease = u => u < .5 ? 8 * u ** 4 : 1 - Math.pow(-2 * u + 2, 4) / 2;
    e.store.plan.forEach((shots, i) => {
      const cx = i % p.cols, cy = Math.floor(i / p.cols), x = snap(cx * cw), y = snap(cy * chh), x2 = snap((cx + 1) * cw), y2 = snap((cy + 1) * chh);
      const o = p.order === 'random' ? PT.hash(i, 3, sd) : p.order === 'wave' ? 1 - (cx + cy) / Math.max(1, p.cols + p.rows - 1) : 0;
      const v = t * K + o, k = Math.floor(v), l = v - k, A = shots[k % K], B = shots[(k + 1) % K], m = ease(PT.clamp((l - 1 + move) / move, 0, 1)), stay = B.ch === A.ch && B.run === A.run;
      if (keepAxes) PT.cur.axes = e.at(PT.mod(t + PT.hash(i, 8, sd), 1)); f.setAxes(PT.cur.axes);
      /* centre of the view in the glyph's own box, so it stays on the same part while the axes move */
      const view = (s, l) => { const q = PT.m(s.ch), z = base * s.z, d = p.drift * .35 * (l - .5) * Math.min(cw, chh) / z; return [s.u * (q.l + q.r) - q.l + s.dx * d, s.v * (q.a + q.d) - q.a + s.dy * d, z]; };
      const cell = (s, w, ox, oy) => {
        const [bg, ink] = paint(shots[s.run]); g.fillStyle = bg; g.fillRect(x + ox - 1, y + oy - 1, cw + 2, chh + 2);
        g.save(); g.translate(x + ox + cw / 2, y + oy + chh / 2); g.scale(w[2], w[2]); g.fillStyle = ink; PT.put(g, s.ch, -w[0], -w[1], w[2]); g.restore();
      };
      g.save(); g.beginPath(); g.rect(x, y, x2 - x, y2 - y); g.clip();
      const a = view(A, l);
      if (m <= 0) cell(A, a, 0, 0);
      else { const b = view(B, l - 1);
        if (stay) cell(A, a.map((q, n) => PT.lerp(q, b[n], m)), 0, 0);
        else { const dx = [1, -1, 0, 0][B.dir] * cw, dy = [0, 0, 1, -1][B.dir] * chh; cell(A, a, -dx * m, -dy * m); g.beginPath(); cell(B, b, dx * (1 - m), dy * (1 - m)); } }
      g.restore();
    });
    PT.cur.axes = keepAxes; f.setAxes(keepAxes);
  },
});

/* ---- Ornament (user's references, 2026-12-27): one or two letters repeated by a symmetry until they touch and read as an ornament ---- */
/* a letter turned, mirrored and scaled about the centre of its ink, as a small raster: outline profiles, and ink points for overlap tests */
const OR = 96; /* half the raster */
let orC = null, ORK = .5; /* pixels per unit; less for very wide letters */
const inkMid = m => [(m.r - m.l) / 2, (m.d - m.a) / 2];
function stampMask(ch, o, th) {
  if (!orC) { orC = document.createElement('canvas'); orC.width = orC.height = OR * 2; }
  const x = orC.getContext('2d', { willReadFrequently: true }), n = OR * 2, [ix, iy] = inkMid(PT.m(ch));
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, n, n); x.fillStyle = '#000';
  x.translate(OR, OR); x.scale(ORK, ORK); x.rotate(o.a); x.scale(o.m * o.s, o.s); x.rotate(th); PT.put(x, ch, -ix, -iy, 1);
  const d = x.getImageData(0, 0, n, n).data, bit = new Uint8Array(n * n), L = new Int16Array(n).fill(9999), R = new Int16Array(n).fill(-9999), T = new Int16Array(n).fill(9999), B = new Int16Array(n).fill(-9999), all = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (d[(j * n + i) * 4 + 3] > 127) { bit[j * n + i] = 1; const X = i - OR, Y = j - OR; if (X < L[j]) L[j] = X; if (X > R[j]) R[j] = X; if (Y < T[i]) T[i] = Y; if (Y > B[i]) B[i] = Y; all.push(X, Y); }
  const pts = [], st = Math.max(1, Math.floor(all.length / 2 / 260)); for (let i = 0; i < all.length; i += st * 2) pts.push(all[i], all[i + 1]);
  let w = 0, h = 0; for (let i = 0; i < n; i++) { if (R[i] > -9999) w = Math.max(w, Math.max(R[i], -L[i])); if (B[i] > -9999) h = Math.max(h, Math.max(B[i], -T[i])); }
  return { bit, L, R, T, B, pts, w: w * 2, h: h * 2 };
}
/* how far B has to stand from A along one axis to touch it, when it is shifted by off along the other */
const touch = (P, Q, off) => { const n = OR * 2, o = Math.round(off); let d = -9999; for (let i = Math.max(0, o); i < Math.min(n, n + o); i++) if (P[i] > -9999 && Q[i - o] < 9999) d = Math.max(d, P[i] - Q[i - o] + 1); return d; };
const hits = (A, B, dx, dy) => { const n = OR * 2; let c = 0; for (let i = 0; i < B.pts.length; i += 2) { const x = Math.round(B.pts[i] + dx) + OR, y = Math.round(B.pts[i + 1] + dy) + OR; if (x >= 0 && y >= 0 && x < n && y < n && A.bit[y * n + x] && ++c > 1) return true; } return false; };
const PI = Math.PI, it = (a, m, s, y) => ({ a, m, s: s || 1, y: y || 0 });
/* No plain four-fold pinwheel here on purpose: with L, J, Z, S or 7 it draws a swastika. Cross mirrors every other arm. */
const SYMM = {
  turn: { rows: () => [[it(0, 1), it(PI, 1)]] },
  brick: { rows: () => [[it(0, 1)], [it(PI, 1)]], shift: .5 },
  mirror: { rows: () => [[it(0, 1), it(0, -1)], [it(PI, -1), it(PI, 1)]] },
  chain: { rows: s => [[it(0, 1, 1, 0), it(PI, 1, 1, .5), it(0, 1, s, .1), it(PI, 1, s, .5)]] },
  three: { n: 3, hex: true }, six: { n: 6, hex: true }, cross: { n: 4 },
};
function ornItems(S, small) { return S.rows ? S.rows(small).flat() : Array.from({ length: S.n }, (_, k) => it(k * PI * 2 / S.n, S.n === 4 && k % 2 ? -1 : 1)); }
/* places of the copies in one tile and the two steps of the lattice, in units of the letter (100 = font size) */
function ornLayout(S, small, chars, th, phi) {
  const far = Math.max(...chars.map(q => { const m = PT.m(q); return Math.hypot(m.l + m.r, m.a + m.d) / 2; })); ORK = Math.min(.5, (OR - 4) / Math.max(1, far));
  const items = ornItems(S, small), M = items.map((o, i) => stampMask(chars[i % chars.length], o, th)), pos = items.map(() => [0, 0]);
  const up = v => v.map(q => q / ORK), big = Math.max(...M.map(q => Math.max(q.w, q.h)), 8), hgt = Math.max(...M.map(q => q.h), 8);
  if (S.rows) {
    const rows = S.rows(small); let n = 0, wid = 0;
    const idx = rows.map(r => r.map(() => n++)), rw = idx.map((ids, r) => {
      let x = 0; ids.forEach((q, i) => { pos[q] = [x, rows[r][i].y * hgt]; const nx = ids[(i + 1) % ids.length], ny = rows[r][(i + 1) % ids.length].y * hgt; x += Math.max((M[q].w + M[nx].w) * .16, touch(M[q].R, M[nx].L, ny - pos[q][1])); });
      return x; });
    wid = Math.max(...rw, 4); idx.forEach((ids, r) => ids.forEach(q => { pos[q][0] = pos[q][0] * wid / rw[r] + r * (S.shift || 0) * wid; }));
    let y = 0; const y0 = idx.map(() => 0);
    idx.forEach((ids, r) => {
      const nx = idx[(r + 1) % idx.length]; let d = hgt * .3; y0[r] = y;
      for (const a of ids) for (const b of nx) for (let s = -2; s <= 2; s++) { const q = touch(M[a].B, M[b].T, pos[b][0] + s * wid - pos[a][0]); if (q > -9000) d = Math.max(d, q + pos[a][1] - pos[b][1]); }
      y += d;
    });
    idx.forEach((ids, r) => ids.forEach(q => { pos[q][1] += y0[r]; }));
    return { far, pos: pos.map(up), a: up([wid, 0]), b: up([0, y]) };
  }
  /* rosette: the arms move in to the centre until they touch, then the rosettes move together until they touch */
  const dir = items.map(o => [Math.sin(o.a), -Math.cos(o.a)]), N = items.length; let r = big * 1.1;
  const free = r => { for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (hits(M[i], M[j], (dir[j][0] - dir[i][0]) * r, (dir[j][1] - dir[i][1]) * r)) return false; return true; };
  while (r > big * .12 && free(r - 1)) r -= 1;
  /* the lattice may turn against the rosettes: the turn that packs them closest wins (45° only for Cross, which has mirrors) */
  const step = q => (S.hex ? [0, PI / 3, PI * 2 / 3] : [0, PI / 2, PI / 4, PI * 3 / 4]).map((v, i) => { const l = !S.hex && i > 1 ? Math.SQRT2 : 1; return [Math.cos(v + q) * l, Math.sin(v + q) * l]; });
  const pack = q => {
    const st = step(q), clear = L => { for (const s of st) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const dx = s[0] * L + (dir[j][0] - dir[i][0]) * r, dy = s[1] * L + (dir[j][1] - dir[i][1]) * r; if (Math.abs(dx) < big && Math.abs(dy) < big && hits(M[i], M[j], dx, dy)) return false; } return true; };
    let L = 2 * r + big * 1.1; while (L > big * .8 && clear(L - 1.5)) L -= 1.5; return L;
  };
  let best = phi === undefined ? 0 : phi, L = pack(best);
  if (phi === undefined) for (const d of S.hex ? [8, 16, 24, 30, 36, 44, 52] : [45]) { const q = pack(d * PI / 180); if (q < L - 1) { L = q; best = d * PI / 180; } }
  const v = best + (S.hex ? PI / 3 : PI / 2);
  return { far, phi: best, pos: dir.map(d => up([d[0] * r, d[1] * r])), a: up([L * Math.cos(best), L * Math.sin(best)]), b: up([L * Math.cos(v), L * Math.sin(v)]) };
}

PT.register({
  id: 'ornament', name: 'Ornament',
  params: [
    { key: 'sym', label: 'Symmetry', type: 'select', options: [['turn', 'Head to tail'], ['brick', 'Brick'], ['mirror', 'Mirror'], ['chain', 'Two sizes'], ['three', 'Three'], ['cross', 'Cross'], ['six', 'Six']], def: 'mirror' },
    { key: 'motif', label: 'Motif', type: 'select', options: [['one', 'One letter'], ['two', 'Two letters']], def: 'one' },
    { key: 'count', label: 'Letters across', type: 'range', min: 2, max: 18, step: 0.1, def: 5.5 },
    { key: 'over', label: 'Overlap', type: 'range', min: -0.3, max: 0.4, step: 0.01, def: 0.02 },
    { key: 'small', label: 'Second size', type: 'range', min: 0.3, max: 1, step: 0.01, def: 0.6 },
    { key: 'angle', label: 'Angle', type: 'int', min: -45, max: 45, def: 0 },
    { key: 'poses', label: 'Ornaments per loop', type: 'int', min: 1, max: 8, def: 4 },
    { key: 'next', label: 'Next letter each time', type: 'bool', def: true },
    { key: 'wave', label: 'Wave', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { key: 'travel', label: 'Travel', type: 'int', min: -3, max: 3, def: 0 },
  ],
  draw(g, e) {
    const { W, H, t, p, min } = e, TAU = PT.TAU, S = e.S, sd = S.seed, c = S.colors, f = PT.cur.font, keepAxes = PT.cur.axes, Y = SYMM[p.sym] || SYMM.six, K = p.poses, Q = keepAxes ? 24 : 1;
    const pool = [...new Set(e.chars)].filter(q => q.trim() && f.meta.gidOf(q)); if (!pool.length) return;
    if (e.store.font !== f) { e.store.font = f; e.store.lay = {}; }
    const lettersOf = k => { const i = p.next ? PT.mod(k, K) * (p.motif === 'two' ? 2 : 1) : 0; return p.motif === 'two' ? [pool[i % pool.length], pool[(i + 1) % pool.length]] : [pool[i % pool.length]]; }, turnOf = k => k * TAU / K;
    /* the layout of a pose is solved at 24 moments of the loop, as the letters change their shape with the axes */
    const solve = (k, q) => { const key = PT.mod(k, K) + '/' + q; if (!e.store.lay[key]) { const phi = q ? solve(k, 0).phi : undefined; if (keepAxes) PT.cur.axes = e.at(q / Q); f.setAxes(PT.cur.axes); e.store.lay[key] = ornLayout(Y, p.small, lettersOf(k), turnOf(PT.mod(k, K)), phi); PT.cur.axes = keepAxes; f.setAxes(keepAxes); } return e.store.lay[key]; };
    const L2 = (u, v, m) => [PT.lerp(u[0], v[0], m), PT.lerp(u[1], v[1], m)], mixLay = (A, B, m) => m <= 0 ? A : { far: PT.lerp(A.far, B.far, m), pos: A.pos.map((q, i) => L2(q, B.pos[i], m)), a: L2(A.a, B.a, m), b: L2(A.b, B.b, m) };
    const at = k => { const v = t * Q, q = Math.floor(v) % Q; return mixLay(solve(k, q), solve(k, (q + 1) % Q), Q > 1 ? v - Math.floor(v) : 0); };
    const v = t * K, k = Math.floor(v), l = v - k, ease = u => u < .5 ? 4 * u ** 3 : 1 - Math.pow(-2 * u + 2, 3) / 2, hold = .45, u = PT.clamp((l - hold) / (1 - hold), 0, 1), still = K === 1;
    const lay = !still && u > 0 ? mixLay(at(k), at(k + 1), ease(u)) : at(k), items = ornItems(Y, p.small);
    const s = min / p.count / 70 / Math.max(1, lay.far / 85), z = 1 - p.over, a = lay.a.map(q => q * z), b = lay.b.map(q => q * z), A = lettersOf(k), B = lettersOf(k + 1);
    g.save(); g.translate(W / 2, H / 2); g.rotate(p.angle * PI / 180); g.scale(s, s);
    const D = Math.hypot(W, H) / 2 / s, det = Math.max(1, Math.abs(a[0] * b[1] - a[1] * b[0])), pad = lay.far * 2.4, ni = Math.min(60, Math.ceil((D + pad) * Math.hypot(...b) / det)), nj = Math.min(60, Math.ceil((D + pad) * Math.hypot(...a) / det)), run = t * p.travel;
    const mid = lay.pos.reduce((q, w) => [q[0] + w[0] * z / items.length, q[1] + w[1] * z / items.length], [0, 0]);
    /* flatten: canvas transforms per letter are cheap, off-post letters are skipped */
    const ca = Math.cos(p.angle * PI / 180), sa = Math.sin(p.angle * PI / 180);
    for (let j = -nj; j <= nj; j++) for (let i = -ni; i <= ni; i++) for (let n = 0; n < items.length; n++) {
      const o = items[n], x = (i + run) * a[0] + j * b[0] + lay.pos[n][0] * z - mid[0], y = (i + run) * a[1] + j * b[1] + lay.pos[n][1] * z - mid[1];
      const sx = (x * ca - y * sa) * s, sy = (x * sa + y * ca) * s, R = lay.far * 1.25 * s; if (Math.abs(sx) > W / 2 + R || Math.abs(sy) > H / 2 + R) continue;
      const late = Math.min(1, Math.hypot(sx, sy) / (Math.hypot(W, H) / 2)) * p.wave * .5, m = still ? 0 : ease(PT.clamp((u - late) / (1 - p.wave * .5), 0, 1));
      const ch0 = A[n % A.length], ch1 = B[n % B.length], swap = ch0 !== ch1, ch = swap && m > .5 ? ch1 : ch0, sq = swap ? Math.max(.02, Math.abs(Math.cos(m * PI))) : 1;
      const [ix, iy] = inkMid(PT.m(ch));
      g.fillStyle = S.colorMode === 'mono' ? c[0] : S.colorMode === 'first' ? (n === 0 ? c[1] : c[0]) : S.colorMode === 'random' ? c[Math.floor(PT.hash(n, j, sd) * 3)] : c[items.length === 4 ? [0, 1, 0, 2][n] : (n + (items.length < 3 ? PT.mod(j, 3) : 0)) % 3];
      g.save(); g.translate(x, y); g.rotate(o.a); g.scale(o.m * o.s, o.s); g.scale(sq, 1); g.rotate(turnOf(k) + m * TAU / K); PT.put(g, ch, -ix, -iy, s); g.restore();
    }
    g.restore();
  },
});

/* ---- Fold (user's reference, 2026-12-27): lines run into a bent fold from both sides, getting thinner and darker ---- */
/* each side is set flat on its own frame, then its columns are squeezed between the edge of the post and the fold */
PT.register({
  id: 'fold', name: 'Fold',
  params: [
    { key: 'dir', label: 'Reads', type: 'select', options: [['up', 'Upwards'], ['across', 'Across']], def: 'up' },
    { key: 'move', label: 'Motion', type: 'select', options: [['focus', 'Accordion'], ['step', 'Steps'], ['swing', 'Swing'], ['bend', 'Bending'], ['flow', 'Flow']], def: 'focus' },
    { key: 'rows', label: 'Lines', type: 'range', min: 1.4, max: 8, step: 0.1, def: 3 },
    { key: 'bend', label: 'Bend', type: 'range', min: 0, max: 0.36, step: 0.005, def: 0.17 },
    { key: 'waves', label: 'Waves', type: 'range', min: 0.2, max: 3, step: 0.05, def: 0.9 },
    { key: 'swim', label: 'Bend travels', type: 'int', min: -3, max: 3, def: 0 },
    { key: 'travel', label: 'Into the fold', type: 'int', min: -3, max: 3, def: 1 },
    { key: 'fade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0.8 },
    { key: 'gap', label: 'Line gap', type: 'range', min: 0, max: 0.3, step: 0.01, def: 0.07 },
    { key: 'lag', label: 'Axis delay', type: 'range', min: 0, max: 0.3, step: 0.01, def: 0.08 },
    { key: 'mirror', label: 'Mirror the far side', type: 'bool', def: false },
  ],
  draw(g, e) {
    const { W, H, t, p, min } = e, TAU = PT.TAU, S = e.S, c = S.colors, sc = density(g), f = PT.cur.font, keepAxes = PT.cur.axes, up = p.dir === 'up', U = up ? H : W, V = up ? W : H;
    /* short words share a line, a long one has its own */
    const lines = []; for (const w of e.words.filter(Boolean)) { const l = lines[lines.length - 1]; if (l && [...l].length < 4) lines[lines.length - 1] = l + ' ' + w; else lines.push(w); }
    if (!lines.length) return;
    const N = lines.length, P = N === 1 ? 3 : N === 2 ? 4 : N, T = P * p.travel, q = 1 - 1 / p.rows, pad = min * .022;
    const inkOf = i => S.colorMode === 'mono' ? c[0] : S.colorMode === 'first' ? c[i === 0 ? 1 : 0] : S.colorMode === 'random' ? c[Math.floor(PT.hash(i, 2, S.seed) * 3)] : c[i === P - 1 && P % 3 === 1 ? 1 : i % 3];
    /* one thing moves at a time. Steps: the lines go one place on and stand. Accordion: the lines stay, each opens in turn.
       Swing: the fold goes from side to side. Bending: the fold bends one way, then the other. Flow: the lines run evenly */
    const io = u => u < .5 ? 8 * u ** 4 : 1 - Math.pow(-2 * u + 2, 4) / 2, stepped = (v, hold) => Math.floor(v) + io(PT.clamp((v - Math.floor(v) - hold) / (1 - hold), 0, 1));
    const run = p.move === 'flow' ? t * T : p.move === 'step' ? stepped(t * T, .4) : 0;
    const slow = v => { const s = Math.sin(TAU * v); return s * 1.5 - s ** 3 * .5; }, mid = p.move === 'swing' ? .5 + .3 * slow(t) : .5, amp = p.bend * (p.move === 'bend' ? slow(t + .25) : 1);
    const far = V * Math.min(1, (p.move === 'swing' ? .8 : .5) + p.bend), rgb = [1, 3, 5].map(i => parseInt(S.bg.slice(i, i + 2), 16)).join(',');
    /* lines get thinner by the same share each time, so a step into the fold looks like the step before */
    const at = x => 1 - Math.pow(q, x);
    const side = (n, flip) => {
      const x = off(n, U, far, sc), k0 = Math.floor(run), fr = run - k0, nf = Math.max(2, Math.round(p.rows * 1.7));
      let edges = null;
      if (p.move === 'focus') { const fo = stepped(t * nf * (p.travel || 1), .4), w = Array.from({ length: nf }, (_, i) => { let d = Math.abs(PT.mod(i - fo, nf)); d = Math.min(d, nf - d); return .16 + 1.6 * PT.smooth(1 - d); }), sum = w.reduce((a, b) => a + b, 0); let s = 0; edges = [0, ...w.map(v => (s += v / sum))]; }
      for (let j = edges ? 0 : -1; j < (edges ? nf : 60); j++) {
        const x0 = j + fr, a = (edges ? edges[j] : at(x0)) * far, b = (edges ? edges[j + 1] : at(x0 + 1)) * far, h = b - a; if (b <= 0) continue;
        const thin = edges ? 1 : PT.smooth((h / V - .007) / .028); if (thin <= 0 || h * sc < 1) break; /* the thinnest lines go out, or the fold turns to noise */
        const i = PT.mod(j - k0, P), g0 = h * p.gap, y = flip ? far - b + g0 / 2 : a + g0 / 2;
        if (keepAxes) PT.cur.axes = e.at(PT.mod(t - x0 * p.lag, 1)); f.setAxes(PT.cur.axes);
        fillWord(x, lines[i % N], pad, y, U - pad * 2, h - g0, inkOf(i));
        if (p.fade > 0 || thin < 1) {
          const gr = x.createLinearGradient(0, flip ? far - a : a, 0, flip ? far - b : b), al = v => `rgba(${rgb},${1 - (1 - v) * thin})`;
          gr.addColorStop(0, al(0)); gr.addColorStop(.25, al(p.fade * .1)); gr.addColorStop(1, al(p.fade));
          x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = gr; x.fillRect(0, y, U, h - g0); x.restore();
        }
      }
      PT.cur.axes = keepAxes; f.setAxes(keepAxes);
      return x.canvas;
    };
    const A = side(0, false), B = p.mirror ? A : side(1, true), o = PT.hash(S.seed, 6, 1);
    g.save(); if (up) { g.translate(0, H); g.rotate(-Math.PI / 2); }
    const n = Math.round(U * sc), st = 1 / sc;
    for (let i = 0; i < n; i++) {
      const u = i / n, a = TAU * (u * p.waves - t * p.swim + o), F = V * PT.clamp(mid + amp * (Math.sin(a) * .86 + Math.sin(a * 2 + 1.3) * .14), .02, .98), h = V - F, x = i * st;
      g.drawImage(A, i, 0, 1, A.height, x, 0, st, F);
      if (p.mirror) { g.save(); g.translate(0, V); g.scale(1, -1); g.drawImage(A, i, 0, 1, A.height, x, 0, st, h); g.restore(); }
      else g.drawImage(B, i, 0, 1, B.height, x, F, st, h);
    }
    g.restore();
  },
});

/* ---- Pages (user's idea after Fold, 2026-12-27): words on pages that bend and turn over the spine, several in the air at once ---- */
PT.register({
  id: 'pages', name: 'Pages',
  params: [
    { key: 'dir', label: 'Reads', type: 'select', options: [['up', 'Upwards'], ['across', 'Across']], def: 'up' },
    { key: 'lines', label: 'Lines on a page', type: 'int', min: 1, max: 5, def: 1 },
    { key: 'pages', label: 'Pages per loop', type: 'int', min: 2, max: 16, def: 8 },
    { key: 'air', label: 'In the air at once', type: 'range', min: 0.4, max: 4, step: 0.1, def: 2 },
    { key: 'curl', label: 'Curl', type: 'range', min: 0, max: 1.6, step: 0.05, def: 0.9 },
    { key: 'persp', label: 'Perspective', type: 'range', min: 0, max: 0.6, step: 0.01, def: 0.28 },
    { key: 'shade', label: 'Shade', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    { key: 'paper', label: 'Coloured pages', type: 'bool', def: true },
    { key: 'back', label: 'Turn backwards', type: 'bool', def: false },
  ],
  draw(g, e) {
    const { W, H, p, min } = e, S = e.S, c = S.colors, sc = density(g), f = PT.cur.font, keepAxes = PT.cur.axes, up = p.dir === 'up', U = up ? H : W, V = up ? W : H, R = V / 2, M = p.pages;
    const words = e.words.filter(Boolean); if (!words.length) return;
    const pool = S.colorMode === 'mono' ? [S.bg, c[0]] : [S.bg, ...c], N = pool.length, seedHop = S.colorMode === 'random' ? S.seed % N : 0;
    /* sheets run 0, 1, 2 … for ever; sheet n lifts at tt = n and lands at n + air. Faces repeat after M sheets */
    const tt = PT.mod(p.back ? 1 - e.t : e.t, 1) * M, first = Math.floor(tt), landed = Math.floor(tt - p.air); let slot = 3;
    const face = (n, side) => {
      const k = PT.mod(n, M), x = off(slot++, U, R, sc), L = p.lines, h = R / L, pad = min * .024;
      let gi = PT.mod(k + (side ? N - 1 : 0) + seedHop, N); if (k === M - 1 && N > 2 && M % N === 1) gi = (gi + 1) % N;
      const ground = p.paper ? pool[gi] : S.bg, inks = pool.filter(q => q !== ground).sort((a, b) => Math.abs(lum(b) - lum(ground)) - Math.abs(lum(a) - lum(ground)));
      x.fillStyle = ground; x.fillRect(0, 0, U + 1, R + 1);
      if (keepAxes) PT.cur.axes = e.at(PT.mod(e.t + (k * 2 + side) * .17, 1)); f.setAxes(PT.cur.axes);
      for (let l = 0; l < L; l++) { const near = inks.length > 1 && Math.abs(lum(inks[1]) - lum(ground)) > .32; fillWord(x, words[((k * 2 + side) * L + l) % words.length], pad, l * h + pad * (l ? .5 : 1), U - pad * 2, h - pad * (L > 1 ? 1.5 : 2), inks[near ? (k + l + side) % 2 : 0]); }
      PT.cur.axes = keepAxes; f.setAxes(keepAxes);
      return x.canvas;
    };
    g.save(); if (up) { g.translate(0, H); g.rotate(-Math.PI / 2); }
    /* the two open pages underneath */
    g.drawImage(face(landed, 1), 0, 0, U, R); g.drawImage(face(first + 1, 0), 0, R, U, R);
    /* pages in the air: a page is cut into strips along the spine, the outer ones lag behind (curl) */
    const n = Math.max(24, Math.ceil(R * sc / 3)), air = [];
    for (let s = landed + 1; s <= first; s++) {
      const u = PT.clamp((tt - s) / p.air, 0, 1), th = Math.PI * (.5 - .5 * Math.cos(Math.PI * u)), st = []; let x = 0, z = 0, X = 0;
      for (let i = 0; i < n; i++) {
        const a = PT.clamp(th - p.curl * Math.sin(th) * ((i + .5) / n - .25), 0, Math.PI); x += Math.cos(a) / n; z += Math.sin(a) / n;
        const k = 1 / (1 - z * p.persp), X1 = x * k; st.push([X, X1, k, a]); X = X1;
      }
      air.push({ st, front: face(s, 0), rear: face(s, 1) });
    }
    const snap = v => Math.round(v * sc) / sc; /* strips meet on whole pixels, or their shade overlaps in bands */
    /* on the right the page that is further on lies on top, on the left it lies below */
    for (const right of [true, false]) for (const q of right ? air.slice().reverse() : air) q.st.forEach(([a, b, k, an], i) => {
      if ((a + b >= 0) !== right) return;
      const fw = b >= a, cv = fw ? q.front : q.rear, ch = cv.height / n, sy = fw ? i * ch : cv.height - (i + 1) * ch, y = snap(R + Math.min(a, b) * R), h = snap(R + Math.max(a, b) * R) - y, w = U * k; if (h <= 0) return;
      g.drawImage(cv, 0, sy, U * sc, Math.max(.5, ch), (U - w) / 2, y, w, h);
      const dim = p.shade * .62 * Math.pow(Math.sin(an), 1.3) * (fw ? 1 : .8); if (dim > .01) { g.fillStyle = `rgba(0,0,0,${dim})`; g.fillRect((U - w) / 2, y, w, h); }
    });
    g.restore();
  },
});
