// Análise de áudio: recebe som mono a 11025 Hz e devolve tempos (batidas) e acordes. Roda em Worker.
const Analysis = (() => {
  const SR = 11025, NN = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], mod = (a, n) => ((a % n) + n) % n;
  function fft(n) {
    const c = new Float32Array(n / 2), s = new Float32Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n);
    for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = -Math.sin(2 * Math.PI * i / n); }
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
    const re = new Float32Array(n), im = new Float32Array(n), win = Float32Array.from({ length: n }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n));
    return (x, at, mag) => {
      for (let i = 0; i < n; i++) { const j = rev[i], v = x[at + j]; re[i] = v === undefined ? 0 : v * win[j]; im[i] = 0; }
      for (let len = 2; len <= n; len <<= 1) for (let i = 0, h = len / 2, st = n / len; i < n; i += len) for (let j = 0; j < h; j++) {
        const wr = c[j * st], wi = s[j * st], a = i + j, b = a + h, tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
      for (let i = 0; i < n / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
    };
  }

  // Batidas: fluxo espectral, andamento por autocorrelação e rastreio por programação dinâmica (Ellis).
  function beats(x, hint) {
    const N = 1024, H = 128, F = Math.max(1, Math.floor(x.length / H)), run = fft(N), m = new Float32Array(N / 2), env = new Float32Array(F), low = new Float32Array(F);
    const nb = 36, edge = Array.from({ length: nb + 1 }, (_, i) => Math.round(2 + 500 * (Math.pow(2, i / nb * 5) - 1) / 31)); let prev = new Float32Array(nb), cur = new Float32Array(nb);
    for (let f = 0; f < F; f++) {
      run(x, f * H - N / 2, m); let s = 0, l = 0;
      for (let b = 0; b < nb; b++) { let e = 0; const z = Math.max(edge[b] + 1, edge[b + 1]); for (let k = edge[b]; k < z && k < N / 2; k++) e += m[k]; cur[b] = Math.log1p(20 * e / (z - edge[b])); const d = cur[b] - prev[b]; if (d > 0 && f) { s += d; if (b < 8) l += d; } }
      env[f] = s + l; low[f] = l; [prev, cur] = [cur, prev];
    }
    const fps = SR / H, w = Math.round(fps * .5), out = new Float32Array(F); let run_ = 0;
    for (let f = -w; f < F; f++) { if (f + w < F) run_ += env[f + w]; if (f - w - 1 >= 0) run_ -= env[f - w - 1]; if (f >= 0) out[f] = Math.max(0, env[f] - run_ / (Math.min(F - 1, f + w) - Math.max(0, f - w) + 1)); }
    let sd = 0; for (const v of out) sd += v * v; sd = Math.sqrt(sd / F) || 1; for (let f = 0; f < F; f++) out[f] /= sd;
    const ac = lag => { let s = 0; for (let f = lag; f < F; f++) s += out[f] * out[f - lag]; return s / (F - lag || 1); }, A = []; const maxLag = Math.min(F - 1, Math.round(fps * 60 / 40) * 2); for (let l = 0; l <= maxLag; l++) A[l] = ac(l);
    let best = 0, lag = Math.round(fps / 2); const c0 = hint || 115, width = hint ? .25 : .6;
    for (let l = Math.round(fps * 60 / 200); l <= Math.round(fps * 60 / 45) && l < A.length; l++) {
      const near = k => Math.max(A[k - 1] || 0, A[k] || 0, A[k + 1] || 0), bpm = 60 * fps / l, p = Math.exp(-.5 * (Math.log2(bpm / c0) / width) ** 2), s = ((A[l] || 0) + .5 * near(2 * l) + .25 * near(3 * l)) * p;
      if (s > best) { best = s; lag = l; }
    }
    const D = new Float32Array(F), P = new Int32Array(F).fill(-1);
    for (let f = 0; f < F; f++) {
      let b = -1e9, at = -1; for (let q = f - 2 * lag; q <= f - Math.round(lag / 2); q++) if (q >= 0) { const v = D[q] - 100 * Math.log((f - q) / lag) ** 2; if (v > b) { b = v; at = q; } }
      const loc = out[f] + .5 * ((out[f - 1] || 0) + (out[f + 1] || 0)); D[f] = loc + (at >= 0 ? Math.max(0, b) : 0); P[f] = b > 0 ? at : -1;
    }
    let e = F - 1; for (let f = Math.max(0, F - 2 * lag); f < F; f++) if (D[f] > D[e]) e = f;
    const t = []; for (let f = e; f >= 0; f = P[f]) t.unshift(f);
    while (t.length && t[0] > lag * .8) t.unshift(Math.max(0, t[0] - lag)); // completa a introdução sem ataque claro
    const strong = t.map(f => { let v = 0; for (let k = -3; k <= 3; k++) v = Math.max(v, low[f + k] || 0); return v; });
    const ds = t.slice(1).map((f, i) => f - t[i]).sort((a, b) => a - b), med = ds[ds.length >> 1] || lag;
    return { t: t.map(f => f / fps), strong, bpm: 60 * fps / med };
  }

  // Notas presentes em cada quadro: picos do espectro, afinação corrigida e harmônicos descontados.
  const LO = 28, HI = 96, B = HI - LO + 1;
  function notes(x, progress) {
    const N = 8192, H = 1024, F = Math.max(1, Math.ceil(x.length / H)), run = fft(N), m = new Float32Array(N / 2), frames = [], k1 = Math.ceil(38 * N / SR), k2 = Math.floor(2150 * N / SR); let tx = 0, ty = 0;
    for (let f = 0; f < F; f++) {
      run(x, f * H - N / 2, m); const ps = [];
      for (let k = k1; k < k2; k++) if (m[k] > m[k - 1] && m[k] >= m[k + 1]) {
        const a = Math.log(m[k - 1] + 1e-9), b = Math.log(m[k] + 1e-9), c = Math.log(m[k + 1] + 1e-9), d = .5 * (a - c) / (a - 2 * b + c || 1), midi = 69 + 12 * Math.log2((k + d) * SR / N / 440), v = m[k];
        ps.push(midi, v); if (midi > 45) { const r = 2 * Math.PI * midi; tx += v * Math.cos(r); ty += v * Math.sin(r); }
      }
      frames.push(ps); if (f % 200 === 0) progress?.(.15 + .45 * f / F);
    }
    const tune = Math.atan2(ty, tx) / (2 * Math.PI), tpl = [[0, 1], [12, .6], [19, .42], [24, .3], [28, .2], [31, .15], [34, .1], [36, .08]], out = [];
    for (const ps of frames) {
      const S = new Float32Array(B); for (let i = 0; i < ps.length; i += 2) { const q = ps[i] - tune, n = Math.round(q) - LO, off = Math.abs(q - Math.round(q)); if (n >= 0 && n < B) S[n] = Math.max(S[n], ps[i + 1] * (1 - off)); }
      const mx = Math.max(...S, 1e-6), V = S.map((v, i) => { let s = 0, c = 0; for (let j = Math.max(0, i - 9); j <= Math.min(B - 1, i + 9); j++) { s += S[j] * S[j]; c++; } return v < mx * .01 ? 0 : v / Math.sqrt(Math.sqrt(s / c) * mx + 1e-9); });
      let A = Float32Array.from(V, v => v + 1e-4);
      for (let it = 0; it < 14; it++) {
        const R = new Float32Array(B).fill(1e-4); for (let n = 0; n < B; n++) for (const [h, w] of tpl) if (n + h < B) R[n + h] += A[n] * w;
        A = A.map((a, n) => { let u = 0, d = 0; for (const [h, w] of tpl) if (n + h < B) { u += w * V[n + h] / R[n + h]; d += w; } return a * u / (d + .12); });
      }
      out.push(A);
    }
    return { out, fps: SR / H, tune };
  }

  const Q = [ // sufixo, notas com peso, custo por complexidade
    ['', [[0, 1], [4, 1], [7, .8]], 0], ['7(b9)', [[0, .8], [4, 1], [7, .7], [10, .9], [1, .9]], .045], ['7(13)', [[0, .8], [4, 1], [7, .4], [10, .9], [9, .9]], .05], ['m', [[0, 1], [3, 1], [7, .8]], 0],
    ['7', [[0, 1], [4, 1], [7, .6], [10, .75]], .028], ['7M', [[0, 1], [4, 1], [7, .7], [11, .75]], .028], ['m7', [[0, 1], [3, 1], [7, .7], [10, .75]], .028],
    ['m7(b5)', [[0, 1], [3, 1], [6, .9], [10, .75]], .04], ['°', [[0, 1], [3, .9], [6, .9], [9, .9]], .04], ['4', [[0, 1], [5, 1], [7, .9]], .05], ['6', [[0, 1], [4, 1], [7, .7], [9, .75]], .075], ['m6', [[0, 1], [3, 1], [7, .7], [9, .75]], .075]
  ];
  const ST = []; for (let r = 0; r < 12; r++) for (const [suf, tn, cost] of Q) { const v = new Float32Array(12); let n = 0; for (const [i, w] of tn) { v[(r + i) % 12] = w; n += w * w; } ST.push({ r, suf, cost, v: v.map(z => z / Math.sqrt(n)), set: tn.map(z => (r + z[0]) % 12) }); }

  // Espectro de 144 faixas (24 por oitava, a partir do dó 1), igual ao usado no treino da rede de acordes.
  const CN = 16384, CH = 1024, CB = 144;
  function spectrum(x, tune = 0) {
    const run = fft2(CN), q = 1 / (2 ** (1 / 24) - 1), K = [], re = new Float32Array(CN), im = new Float32Array(CN);
    for (let i = 0; i < CB; i++) {
      const f = 32.70319566 * 2 ** (i / 24 + tune / 12), L = q * SR / f, a = Math.floor(-L / 2), z = Math.floor(L / 2); let sum = 0; re.fill(0); im.fill(0);
      for (let t = a; t < z; t++) sum += .5 + .5 * Math.cos(2 * Math.PI * t / L); const g = Math.sqrt(q * SR * 2 / f) / sum / CN;
      for (let t = a; t < z; t++) { const w = (.5 + .5 * Math.cos(2 * Math.PI * t / L)) * g, j = (t + CN) % CN; re[j] = w * Math.cos(2 * Math.PI * f * t / SR); im[j] = w * Math.sin(2 * Math.PI * f * t / SR); }
      run(re, im); const c = Math.round(f * CN / SR); let lo = c, hi = c, mx = 0; const m = k => Math.hypot(re[k], im[k]); for (let k = Math.max(1, c - 400); k < Math.min(CN / 2, c + 400); k++) mx = Math.max(mx, m(k)); while (lo > 1 && m(lo - 1) > mx * .004) lo--; while (hi < CN / 2 - 1 && m(hi + 1) > mx * .004) hi++;
      K.push({ lo, re: re.slice(lo, hi + 1), im: im.slice(lo, hi + 1) });
    }
    const F = Math.floor(x.length / CH) + 1, O = new Float32Array(F * CB);
    for (let f = 0; f < F; f += 2) { // dois quadros reais por transformada
      for (let i = 0; i < CN; i++) { const j = (i + CN / 2) % CN, a = f * CH - CN / 2 + i; re[j] = x[a] || 0; im[j] = x[a + CH] || 0; } run(re, im);
      for (let b = 0; b < CB; b++) { const k = K[b]; let ar = 0, ai = 0, br = 0, bi = 0; for (let i = 0, n = k.lo; i < k.re.length; i++, n++) { const p = re[n], u = im[n], v = re[CN - n], w = im[CN - n], xr = (p + v) / 2, xi = (u - w) / 2, yr = (u + w) / 2, yi = (v - p) / 2, kr = k.re[i], ki = k.im[i]; ar += xr * kr + xi * ki; ai += xi * kr - xr * ki; br += yr * kr + yi * ki; bi += yi * kr - yr * ki; }
        O[f * CB + b] = Math.log(Math.hypot(ar, ai) + 1e-6); if (f + 1 < F) O[(f + 1) * CB + b] = Math.log(Math.hypot(br, bi) + 1e-6); }
    }
    return O;
  }
  function fft2(n) { // transformada complexa, no lugar
    const c = new Float32Array(n / 2), s = new Float32Array(n / 2), rev = new Uint32Array(n), bits = Math.log2(n); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(2 * Math.PI * i / n); s[i] = -Math.sin(2 * Math.PI * i / n); } for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
    return (re, im) => { for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } } for (let len = 2; len <= n; len <<= 1) for (let i = 0, h = len / 2, st = n / len; i < n; i += len) for (let j = 0; j < h; j++) { const wr = c[j * st], wi = s[j * st], a = i + j, b = a + h, tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } };
  }
  // Rede de acordes: 170 classes por quadro (12 fundamentais x 14 tipos, desconhecido, nenhum), em log-probabilidade.
  const NC = 170, WN = 108;
  async function neural(x, infer, progress, opt = {}) {
    let e = 0; for (const v of x) e += v * v; e = Math.sqrt(e / x.length) || 1; const y = opt.raw ? x : x.map(v => v * .16 / e), S = spectrum(y, opt.tune || 0), F = S.length / CB, hop = opt.hop || 54, O = new Float32Array(F * NC), W = new Float32Array(F), st = [], keys = opt.keys || [0]; for (const k of keys) for (let a = 0; a < F; a += hop) st.push([a, k]);
    for (let i = 0; i < st.length; i += 4) {
      const g = st.slice(i, i + 4), X = new Float32Array(g.length * WN * CB); g.forEach(([a, d], k) => { // d: a mesma música transposta em semitons; as faixas que sobram na borda repetem a última
        for (let t = 0; t < WN; t++) for (let b = 0, o = (k * WN + t) * CB; b < CB; b++) X[o + b] = a + t < F ? S[(a + t) * CB + Math.min(CB - 1, Math.max(0, b - 2 * d))] : 0; }); const Y = await infer(X, [g.length, WN, CB]);
      g.forEach(([a, d], k) => { for (let t = 0; t < WN && a + t < F; t++) { const w = .55 - .5 * Math.cos(2 * Math.PI * (t + 1) / (WN + 1)); W[a + t] += w; for (let c = 0; c < NC; c++) O[(a + t) * NC + c] += w * Y[(k * WN + t) * NC + (c < 168 ? (c + 14 * d + 168) % 168 : c)]; } }); progress?.(Math.min(1, (i + 4) / st.length));
    }
    for (let f = 0; f < F; f++) for (let c = 0; c < NC; c++) O[f * NC + c] /= W[f]; return O;
  }
  const NQ = ['m', '', '°', '+', 'm6', '6', 'm7', 'm(7M)', '7M', '7', '°', 'm7(b5)', 'sus2', '4'], NS = [[0, 3, 7], [0, 4, 7], [0, 3, 6], [0, 4, 8], [0, 3, 7, 9], [0, 4, 7, 9], [0, 3, 7, 10], [0, 3, 7, 11], [0, 4, 7, 11], [0, 4, 7, 10], [0, 3, 6, 9], [0, 3, 6, 10], [0, 2, 7], [0, 5, 7]];
  const NT = Array.from({ length: 168 }, (_, i) => ({ r: i / 14 | 0, suf: NQ[i % 14], set: NS[i % 14].map(n => (n + (i / 14 | 0)) % 12) })); NT.push({ r: 0, suf: null, set: [] }, { r: 0, suf: null, set: [] });

  function analyze(x, opt = {}, progress, lp) {
    let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i])); if (peak < .003 || x.length < SR * 4) throw Error('silencio');
    x = x.map(v => v / peak); progress?.(.02);
    const bt = beats(x, opt.bpm); progress?.(.15);
    const nt = notes(x, progress), T = bt.t; if (T.length < 4) throw Error('curto');
    T.push(Math.min(x.length / SR, T[T.length - 1] + 60 / bt.bpm)); const nB = T.length - 1;
    const tre = [], raw = [], loud = [], deep = [];
    for (let b = 0; b < nB; b++) {
      const c = new Float32Array(12), g = new Float32Array(12), a = Math.round(T[b] * nt.fps + .8), z = Math.max(a + 1, Math.round(T[b + 1] * nt.fps + .2)); let e = 0;
      for (let f = a; f < z && f < nt.out.length; f++) for (let n = 0; n < B; n++) { const mi = LO + n, v = nt.out[f][n]; if (mi >= 45) c[mi % 12] += v * Math.exp(-.5 * ((mi - 62) / 13) ** 2); if (mi < 54) g[mi % 12] += v * Math.exp(-.5 * ((mi - 40) / 8) ** 2); }
      for (let i = Math.floor(T[b] * SR); i < T[b + 1] * SR; i += 7) e += x[i] * x[i]; loud.push(Math.sqrt(e / Math.max(1, (T[b + 1] - T[b]) * SR / 7)));
      const nrm = v => { const s = Math.hypot(...v) || 1; return v.map(q => q / s); }; tre.push(nrm(c.map(Math.sqrt))); raw.push(nrm(g)); deep.push(Math.hypot(...g) / (Math.hypot(...c) || 1));
    }
    // O baixo costuma alternar fundamental e quinta: considera também as batidas vizinhas.
    const bas = raw.map((g, b) => g.map((v, i) => .6 * v + .25 * (raw[b - 1] || g)[i] + .25 * (raw[b + 1] || g)[i] + .15 * (raw[b - 2] || g)[i] + .15 * (raw[b + 2] || g)[i]));
    const like = (c, g, s) => { let v = 0; for (let i = 0; i < 12; i++) v += c[i] * s.v[i]; const o = g[(s.r + 7) % 12]; return v + .2 * g[s.r] + (s.set.includes((s.r + 7) % 12) ? .1 : 0) * o - s.cost; };
    const TB = lp ? NT : ST, fr = SR / CH, em = lp ? tre.map((_, b) => { const a = Math.min(lp.length / NC - 1, Math.round(T[b] * fr)), z = Math.min(lp.length / NC, Math.max(a + 1, Math.round(T[b + 1] * fr))), v = new Float64Array(NC); for (let f = a; f < z; f++) for (let c = 0; c < NC; c++) v[c] += lp[f * NC + c]; v[168] -= 1e3; return v; }) : tre.map((c, b) => ST.map(s => like(c, bas[b], s))), pk = lp ? (opt.pk ?? 20) : 1;
    const decode = pen => {
      let D = Float64Array.from(em[0]); const back = [];
      for (let b = 1; b < nB; b++) { let bi = 0; for (let i = 1; i < D.length; i++) if (D[i] > D[bi]) bi = i; const p = pen(b), nd = new Float64Array(D.length), bk = new Int16Array(D.length); for (let i = 0; i < D.length; i++) { const st = D[i], sw = D[bi] - p; bk[i] = st >= sw ? i : bi; nd[i] = Math.max(st, sw) + em[b][i]; } D = nd; back.push(bk); }
      let i = D.indexOf(Math.max(...D)); const path = [i]; for (let b = back.length - 1; b >= 0; b--) path.unshift(i = back[b][i]); return path;
    };
    let path = decode(() => .22 * pk); progress?.(.9);
    // Compasso: onde os acordes mudam e o grave ataca.
    const avg = bt.strong.reduce((a, b) => a + b, 0) / nB || 1; let meter = 4, phase = 0, top = -1;
    const rate = (m, p) => { let s = 0, n = 0, all = 0; for (let b = 0; b < nB; b++) { const w = (b && path[b] !== path[b - 1] ? 1 : 0) + .12 * bt.strong[b] / avg; all += w; if (b % m === p) { s += w; n++; } } return (s / Math.max(1, n)) / (all / nB || 1) / Math.sqrt(m); };
    for (const m of opt.meter ? [opt.meter] : [4, 3]) for (let p = 0; p < m; p++) { const s = rate(m, p) * (m === 3 ? .92 : 1); if (s > top) { top = s; meter = m; phase = p; } }
    path = decode(b => pk * (mod(b - phase, meter) === 0 ? .1 : meter === 4 && mod(b - phase, 4) === 2 ? .2 : .36));
    // Segmentos: baixo invertido e tensões com a média do trecho inteiro.
    const dm = [...deep].sort((a, b) => a - b)[nB >> 1], med = [...loud].sort((a, b) => a - b)[nB >> 1], quiet = b => loud[b] < med * .04 || TB[path[b]].suf === null, segs = [];
    for (let b = 0; b < nB;) {
      const q = quiet(b); let z = b + 1; while (z < nB && quiet(z) === q && (q || path[z] === path[b])) z++;
      if (q) { segs.push([b, '']); b = z; continue; }
      const c = new Float32Array(12), g = new Float32Array(12); for (let k = b; k < z; k++) for (let i = 0; i < 12; i++) { c[i] += tre[k][i] / (z - b); g[i] += raw[k][i] / (z - b); }
      const s = TB[path[b]], R = i => c[(s.r + i) % 12], core = Math.max(R(0), R(4), R(3)); let suf = s.suf, bass = ''; const ten = [];
      if (z - b >= 2) {
        if (lp) { } // com a rede, sem tensões: medidas em 100 gravações, vinham da melodia e quase nunca estavam no acorde
        else if (/^(7|7M|m7)$/.test(suf)) { if (R(2) > .74 * core) ten.push('9'); else if (suf === '7' && R(1) > .74 * core) ten.push('b9'); if (suf === '7' && R(9) > .76 * core) ten.push('13'); else if (suf === '7' && R(8) > .76 * core) ten.push('b13'); }
        else if (suf === '' && R(2) > .8 * core) suf = 'add9';
        else if (suf === '6' && R(2) > .76 * core) suf = '6/9';
        if (ten.length) suf += '(' + ten.join('/') + ')';
        let lo = 0; for (let i = 1; i < 12; i++) if (g[i] > g[lo]) lo = i;
        if (dm > .3 && lo !== s.r && s.set.includes(lo) && g[lo] > .72 && g[lo] > 1.6 * g[s.r]) bass = '/' + NN[lo];
      }
      segs.push([b, NN[s.r] + suf + bass]); b = z;
    }
    progress?.(1);
    return { t: T.map(v => Math.round(v * 100) / 100), c: segs, m: meter, p: phase, bpm: Math.round(bt.bpm), tune: Math.round(nt.tune * 100), pc: path.map(i => TB[i].r), net: !!lp };
  }
  // No Worker: abre a rede (ONNX Runtime em WASM), ouve e monta a cifra. Sem a rede, usa a análise simples.
  async function full(x, opt, net, progress) {
    if (!net) return analyze(x, opt, progress); importScripts('ort.wasm.min.js'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = net.base; ort.env.wasm.wasmBinary = await net.wasm.arrayBuffer();
    const S = await ort.InferenceSession.create(new Uint8Array(await net.ac.arrayBuffer()), { executionProviders: ['wasm'] }), lp = await neural(x, async (X, d) => (await S.run({ x: new ort.Tensor('float32', X, d) })).y.data, p => progress(.6 * p), { keys: [-1, 0, 1] });
    return analyze(x, opt, p => progress(.6 + .4 * p), lp);
  }
  return { analyze, neural, spectrum, full, SR };
})();
if (typeof module !== 'undefined') module.exports = Analysis;
else if (typeof window === 'undefined') onmessage = async e => {
  const { x, opt, net } = e.data, p = p => postMessage({ p }); try { let r; try { r = await Analysis.full(x, opt, net, p); } catch (err) { if (!net || /^(silencio|curto)$/.test(err.message)) throw err; console.warn(err); r = Analysis.analyze(x, opt, p); } postMessage({ ok: r }); } catch (err) { postMessage({ err: String(err.message) }); }
};
