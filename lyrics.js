// Transcrição do canto (Whisper small, int8) com tempo por palavra. Roda em Worker, tudo no aparelho.
const Lyrics = (() => {
  const SR = 16000, WIN = 30, STEP = 26, T0 = 50364, EOT = 50257, NOSP = 50362, LANG = { pt: 50267, en: 50259, es: 50262, fr: 50265, it: 50274 }, CTX = 176;
  const HOP = 160, NF = 400, BINS = 201;
  let filt, cs, sn, win, bytes;
  function setup() {
    const hz = m => m < 15 ? m * 200 / 3 : 1000 * Math.exp((m - 15) * Math.log(6.4) / 27), top = 15 + Math.log(8) * 27 / Math.log(6.4), f = Array.from({ length: 82 }, (_, i) => hz(i * top / 81));
    filt = Array.from({ length: 80 }, (_, i) => { const w = []; for (let k = 0; k < BINS; k++) { const q = k * SR / NF, v = Math.max(0, Math.min((q - f[i]) / (f[i + 1] - f[i]), (f[i + 2] - q) / (f[i + 2] - f[i + 1]))) * 2 / (f[i + 2] - f[i]); if (v > 0) w.push([k, v]); } return w; });
    cs = Float32Array.from({ length: NF }, (_, i) => Math.cos(2 * Math.PI * i / NF)); sn = Float32Array.from({ length: NF }, (_, i) => Math.sin(2 * Math.PI * i / NF)); win = Float32Array.from(cs, c => .5 - .5 * c);
  }
  // Espectrograma mel no formato do Whisper: 80 x 3000.
  function mel(x) {
    if (!filt) setup(); const F = WIN * 100, out = new Float32Array(80 * F), P = new Float32Array(BINS), a = new Float32Array(201), b = new Float32Array(201); let mx = -1e9;
    for (let f = 0; f < F; f++) {
      const o = f * HOP - NF / 2, g = i => { const j = Math.abs(o + i); return (x[j] || 0) * win[i]; };
      a[0] = g(0); b[0] = 0; for (let i = 1; i < 200; i++) { const p = g(i), q = g(NF - i); a[i] = p + q; b[i] = p - q; } a[200] = g(200); b[200] = 0;
      for (let k = 0; k < BINS; k++) { let re = 0, im = 0, z = 0; for (let i = 0; i <= 200; i++) { re += a[i] * cs[z]; im += b[i] * sn[z]; z += k; if (z >= NF) z -= NF; } P[k] = re * re + im * im; }
      for (let m = 0; m < 80; m++) { let s = 0; for (const [k, w] of filt[m]) s += P[k] * w; const v = Math.log10(Math.max(1e-10, s)); out[m * F + f] = v; if (v > mx) mx = v; }
    }
    for (let i = 0; i < out.length; i++) out[i] = (Math.max(out[i], mx - 8) + 4) / 4; return out;
  }
  function vocab(text) { bytes = []; for (const l of text.split('\n')) { const [b, i] = l.split(' '); if (i !== undefined) bytes[+i] = Uint8Array.from(atob(b), c => c.charCodeAt(0)); } }
  const dec = new TextDecoder(), str = ids => { let n = 0; for (const i of ids) n += bytes[i]?.length || 0; const u = new Uint8Array(n); n = 0; for (const i of ids) if (bytes[i]) { u.set(bytes[i], n); n += bytes[i].length; } return dec.decode(u); };
  let banned;
  const ban = () => { banned = new Uint8Array(51865); for (let i = 0; i < EOT; i++) { const s = str([i]); if (/[♪♫♩♬\[\]{}<>()*#_@~^|\\/"«»=+]|--/.test(s)) banned[i] = 1; } for (let i = EOT + 1; i < T0; i++) banned[i] = 1; };

  async function pass(ort, S, x, lang, tick) {
    const T = 1500, f32 = (d, s) => new ort.Tensor('float32', d, s), e = await S.enc.run({ mel: f32(mel(x), [1, 80, WIN * 100]) }), K = e.n_layer_cross_k.data, V = e.n_layer_cross_v.data, feed = {}, sc = Math.pow(64, -.25);
    for (let l = 0; l < 12; l++) {
      const k = new Float32Array(768 * T), v = new Float32Array(768 * T), o = l * T * 768;
      for (let t = 0; t < T; t++) for (let h = 0; h < 12; h++) for (let d = 0; d < 64; d++) { const s = o + t * 768 + h * 64 + d; k[(h * 64 + d) * T + t] = K[s] * sc; v[(h * T + t) * 64 + d] = V[s]; }
      feed['ck' + l] = f32(k, [1, 12, 64, T]); feed['cv' + l] = f32(v, [1, 12, T, 64]);
    }
    tick?.(.5);
    let kc, vc, off;
    const step = async ids => {
      const r = await S.dec.run({ tokens: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]), offset: new ort.Tensor('int64', BigInt64Array.of(BigInt(off)), [1]), in_n_layer_self_k_cache: kc, in_n_layer_self_v_cache: vc, ...feed });
      kc = r.out_n_layer_self_k_cache; vc = r.out_n_layer_self_v_cache; off += ids.length; const n = ids.length - 1;
      return { L: r.logits.data.subarray(n * 51865, (n + 1) * 51865), A: r.align.data.slice(n * T, (n + 1) * T) };
    };
    const reset = () => { kc = f32(new Float32Array(12 * CTX * 768), [12, 1, CTX, 768]); vc = f32(new Float32Array(12 * CTX * 768), [12, 1, CTX, 768]); off = 0; };
    reset(); let r = await step([50258]);
    const lse = (L, a, b) => { let m = -1e9; for (let i = a; i < b; i++) if (L[i] > m) m = L[i]; let s = 0; for (let i = a; i < b; i++) s += Math.exp(L[i] - m); return m + Math.log(s); };
    const quiet = Math.exp(r.L[NOSP] - lse(r.L, 0, 51865));
    if (!LANG[lang]) { let b = 'pt'; for (const k in LANG) if (r.L[LANG[k]] > r.L[LANG[b]]) b = k; lang = b; }
    reset(); r = await step([50258, LANG[lang], 50359]);
    const lim = Math.min(1500, Math.ceil(x.length / SR * 50) + 5), out = [], rows = []; let lp = 0, last = -1, open = false;
    while (out.length < CTX - 8) {
      const L = r.L, n = out.length, p1 = n && out[n - 1] >= T0, p2 = n < 2 || out[n - 2] >= T0;
      const okT = !(p1 && p2 && n > 1), okX = !(n === 0) && !(p1 && !p2), from = T0 + Math.max(0, last + (p1 && !p2 ? 0 : 1)), to = Math.min(T0 + (n ? lim : 100), 51865);
      let bi = -1, bv = -1e9, ti = -1, tv = -1e9;
      if (okX) for (let i = 0; i <= EOT; i++) if (!banned[i] && !(i === EOT && n < 2) && L[i] > bv) { bv = L[i]; bi = i; }
      if (n && p1 && !p2 && L[EOT] > bv) { bv = L[EOT]; bi = EOT; }
      if (okT) for (let i = from; i < to; i++) if (L[i] > tv) { tv = L[i]; ti = i; }
      let c = bi; if (bi < 0 || (ti >= 0 && lse(L, from, to) > bv)) c = ti; if (c < 0) break;
      lp += L[c] - lse(L, 0, 51865); if (c === EOT) break; out.push(c); rows.push(r.A); if (c >= T0) last = c - T0;
      // laço de repetição: corta o que se repetiu
      let loop = 0; for (const w of [1, 2, 3, 4, 6, 8, 10, 12, 14, 16]) { const need = w < 4 ? 5 : w < 9 ? 4 : 3; if (out.length >= w * need) { const tx = out.filter(z => z < EOT), tail = tx.slice(-w).join(); let q = 1; while (tx.length >= w * (q + 1) && tx.slice(-w * (q + 1), -w * q).join() === tail) q++; if (q >= need) { loop = w * (q - 1); break; } } }
      if (loop) { while (loop > 0 && out.length) { if (out.pop() < EOT) loop--; rows.pop(); } break; }
      if (n % 6 === 5) tick?.(.5 + .5 * Math.min(1, last / lim)); r = await step([c]);
    }
    const avg = lp / Math.max(1, out.length), segs = []; if (quiet > .75 && avg < -.9 || avg < -2.4) return { lang, segs, avg, quiet, end: 0 };
    let s = null; out.forEach((t, i) => { if (t >= T0) { const z = (t - T0) / 50; if (s && s.ids.length) { s.b = z; segs.push(s); s = null; } if (!s) s = { a: z, ids: [], rows: [] }; else s.a = z; if (segs.length && segs[segs.length - 1].b === z && s.ids.length === 0) s.a = z; } else { if (!s) s = { a: 0, ids: [], rows: [] }; s.ids.push(t); s.rows.push(rows[i]); } });
    if (s && s.ids.length) { s.b = Math.min(x.length / SR, s.a + s.ids.length * .35); segs.push(s); }
    return { lang, avg, quiet, end: segs.length ? segs[segs.length - 1].b : 0, segs: segs.filter(q => !FAKE.test(str(q.ids))).map(words).filter(w => w.length) };
  }
  // Frases que o modelo inventa em trechos sem canto.
  const FAKE = /amara\.org|legendas? (pela|por|feitas)|inscreva-se|(obrigad[oa]|gracias|thank(s| you)) (por|for) (assistir|ver|watching)|subt[ií]tul(os|es)|subtitles by|sous-titr|^\s*(m[uú]sica|music)\W*$/i;
  // Se o modelo parar antes do fim da janela, continua de onde ele parou.
  async function run(ort, S, x, lang, tick) {
    let from = 0, all = null; const len = x.length / SR;
    for (let k = 0; k < 3; k++) {
      const r = await pass(ort, S, x.slice(Math.round(from * SR)), lang, p => tick?.(k ? 1 - .1 / k + .1 / k * p : p * .9)), sh = r.segs.map(g => g.map(w => [w[0] + from, w[1] + from, w[2]]));
      if (!all) { all = { ...r, segs: sh }; lang = r.lang; } else all.segs.push(...sh);
      from += r.end; if (r.end < 1 || len - from < 4) break;
    }
    tick?.(1); return all;
  }
  // Alinha as palavras de um segmento com a atenção do modelo (DTW).
  function words(s) {
    const a = Math.max(0, Math.floor(s.a * 50) - 6), b = Math.min(1500, Math.ceil(s.b * 50) + 4), M = b - a, N = s.ids.length; if (M < 2) return [];
    const W = s.rows.map(r => { const o = new Float32Array(M); for (let j = 0; j < M; j++) { const v = []; for (let k = -3; k <= 3; k++) v.push(r[Math.min(b - 1, Math.max(a, a + j + k))]); v.sort((p, q) => p - q); o[j] = v[3]; } let m = 0, d = 0; for (const v of o) m += v / M; for (const v of o) d += (v - m) ** 2 / M; d = Math.sqrt(d) || 1; return o.map(v => (v - m) / d); });
    const D = Array.from({ length: N }, () => new Float32Array(M)), B = Array.from({ length: N }, () => new Uint8Array(M));
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const c = -W[i][j]; if (!i && !j) { D[i][j] = c; continue; } const dg = i && j ? D[i - 1][j - 1] : 1e9, up = i ? D[i - 1][j] : 1e9, lf = j ? D[i][j - 1] : 1e9; if (dg <= up && dg <= lf) { D[i][j] = c + dg; B[i][j] = 0; } else if (lf <= up) { D[i][j] = c + lf; B[i][j] = 1; } else { D[i][j] = c + up; B[i][j] = 2; } }
    const st = new Array(N).fill(0); let i = N - 1, j = M - 1; while (i > 0 || j > 0) { st[i] = j; if (!i) { j--; continue; } if (!j) { i--; continue; } const k = B[i][j]; if (k !== 1) i--; if (k !== 2) j--; } st[0] = Math.min(st[0], st[1] ?? 1e9);
    const out = []; let cur = null; const sp = 32;
    s.ids.forEach((t, k) => { const by = bytes[t], punct = by && by.length < 3 && /^[.,!?;:…\-]+$/.test(str([t]).trim()); if (!cur || (by && by[0] === sp && !punct)) out.push(cur = { ids: [], t: k ? (a + st[k]) / 50 : 0, first: !k }); cur.ids.push(t); });
    // o início do primeiro termo: primeiro pico forte de atenção
    if (out[0]) { const r = W[0]; let p = 0; const mx = Math.max(...r); while (p < M - 1 && r[p] < mx * .5) p++; out[0].t = Math.min(out[1]?.t ?? s.b, Math.max(s.a, (a + p) / 50)); }
    if (out[1] && out[1].t - out[0].t > 1.2) { const u = out[1].t - Math.min(.7, .12 + .09 * str(out[0].ids).trim().length); out[0].t = Math.max(out[0].t, u); }
    return out.map((w, k) => [w.t, Math.max(w.t + .08, Math.min(out[k + 1]?.t ?? Math.max(s.b, w.t + .25), w.t + 2.5)), str(w.ids).replace(/[\[\]{}\uFFFD]/g, '').trim()]).filter(w => w[2]);
  }
  const count = len => Math.max(1, Math.ceil((len / SR - 4) / STEP));
  // Junta as janelas: cada palavra pertence à janela em que está mais longe da borda.
  function join(parts, n) {
    const L = []; for (let i = 0; i < n; i++) { const p = parts[i]; if (!p) continue; const o = i * STEP, lo = i ? o + 2 : -1, hi = i < n - 1 ? o + STEP + 2 : 1e9; for (const s of p.segs) { const w = s.map(q => [q[0] + o, q[1] + o, q[2]]).filter(q => q[0] >= lo && q[0] < hi); if (w.length) L.push(w); } }
    L.sort((a, b) => a[0][0] - b[0][0]);
    const out = []; for (let l of L) { // versos longos quebram na maior pausa perto do meio ou na vírgula
      const cut = l => { const len = l.reduce((a, w) => a + w[2].length + 1, 0); if (len <= 46 || l.length < 5) return [l]; let b = 0, bs = -1; for (let i = 2; i <= l.length - 2; i++) { const g = l[i][0] - l[i - 1][0] - .06 * l[i - 1][2].length, mid = 1 - Math.abs(i / l.length - .5) * 1.4, s = (g + (/[,.;!?]$/.test(l[i - 1][2]) ? .8 : 0) + (/^[A-ZÀ-Ý]/.test(l[i][2]) ? .4 : 0)) * mid; if (s > bs) { bs = s; b = i; } } return [...cut(l.slice(0, b)), ...cut(l.slice(b))]; };
      out.push(...cut(l)); }
    return out.map(l => l.map(w => [Math.round(w[0] * 100) / 100, Math.round(w[1] * 100) / 100, w[2]]));
  }
  // Letra colada pela pessoa: casa com as palavras ouvidas e herda os tempos.
  const nrm = s => s.normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  function sim(a, b) { if (a === b) return 1; const m = a.length, n = b.length; if (!m || !n) return 0; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return 1 - p[n] / Math.max(m, n); }
  function fit(text, heard, end) {
    const lines = text.replace(/\r/g, '').split('\n').map(l => l.replace(/[\[\]{}]/g, '').trim()).map(l => l ? l.split(/\s+/) : null), U = []; lines.forEach((l, i) => l?.forEach((w, k) => U.push({ w, i, n: nrm(w), s: !k }))); const H = heard.flatMap(l => l.map((w, k) => ({ a: w[0], b: w[1], n: nrm(w[2]), s: !k }))); if (!U.length) return heard;
    const N = U.length, M = H.length, D = Array.from({ length: N + 1 }, () => new Float32Array(M + 1)), B = Array.from({ length: N + 1 }, () => new Uint8Array(M + 1));
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { if (!i && !j) continue; const up = i ? D[i - 1][j] - .32 : -1e9, lf = j ? D[i][j - 1] - .32 : -1e9; let dg = -1e9; if (i && j) { const s = sim(U[i - 1].n, H[j - 1].n); dg = D[i - 1][j - 1] + (s > .99 ? .6 + Math.min(1, U[i - 1].n.length / 5) : s * 1.6 - .8) + (U[i - 1].s && H[j - 1].s ? .7 : 0); } const m = Math.max(up, lf, dg); D[i][j] = m; B[i][j] = m === dg ? 0 : m === up ? 1 : 2; }
    let i = N, j = M; while (i || j) { const k = B[i][j]; if (k === 0) { U[--i].h = H[--j]; } else if (k === 1) i--; else j--; }
    const an = U.map((u, k) => u.h && (sim(u.n, u.h.n) >= .45 || u.s && u.h.s) ? k : -1).filter(k => k >= 0), sy = u => Math.max(1, (u.w.normalize('NFD').match(/[aeiou]+/gi) || []).length);
    if (!an.length) { const a = heard[0]?.[0]?.[0] ?? 0, z = heard.length ? heard[heard.length - 1].at(-1)[1] : end; const tot = U.reduce((s, u) => s + sy(u), 0); let c = 0; for (const u of U) { u.a = a + (z - a) * c / tot; c += sy(u); u.b = a + (z - a) * c / tot; } }
    else {
      for (const k of an) { U[k].a = U[k].h.a; U[k].b = U[k].h.b; }
      for (let q = -1; q < an.length; q++) {
        const p = q < 0 ? -1 : an[q], n = q + 1 < an.length ? an[q + 1] : N, m = n - p - 1; if (m <= 0) continue; const run = U.slice(p + 1, n), tot = run.reduce((s, u) => s + sy(u), 0), unit = .26; let lo = p < 0 ? Math.max(0, U[n].a - tot * unit) : U[p].b, hi = n === N ? Math.min(end, lo + tot * unit) : U[n].a;
        if (p >= 0 && n < N && hi - lo > tot * .6) { // pausa grande: palavras do verso anterior seguem nele, as do próximo encostam no próximo
          let c = lo; for (const u of run) if (u.i === U[p].i) { u.a = c; c += sy(u) * unit; u.b = c; } let e = hi; for (const u of [...run].reverse()) if (u.a === undefined) { u.b = e; e -= sy(u) * unit; u.a = e; } if (e >= c) continue; for (const u of run) delete u.a;
        }
        if (hi <= lo) hi = lo + .05 * m; let c = 0; for (const u of run) { u.a = lo + (hi - lo) * c / tot; c += sy(u); u.b = lo + (hi - lo) * c / tot; }
      }
    }
    const out = []; let k = 0; lines.forEach(l => { if (!l) return; out.push(l.map(w => { const u = U[k++]; return [Math.round(u.a * 100) / 100, Math.round(u.b * 100) / 100, w]; })); });
    return out;
  }
  return { SR, WIN, STEP, count, join, fit, run, vocab, ban, mel, sim, nrm };
})();
if (typeof module !== 'undefined') module.exports = Lyrics;
else if (typeof window === 'undefined') {
  let S, wait = Promise.resolve();
  onmessage = e => { const d = e.data; wait = wait.then(async () => { try {
    if (d.init) { importScripts('ort.wasm.min.js'); ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1; ort.env.wasm.wasmPaths = d.base; ort.env.wasm.wasmBinary = await d.wasm.arrayBuffer(); const o = { executionProviders: ['wasm'] }; Lyrics.vocab(d.vocab); Lyrics.ban(); S = {}; S.enc = await ort.InferenceSession.create(new Uint8Array(await d.enc.arrayBuffer()), o); S.dec = await ort.InferenceSession.create(new Uint8Array(await d.dec.arrayBuffer()), o); postMessage({ ready: 1 }); }
    else postMessage({ i: d.i, r: await Lyrics.run(ort, S, d.x, d.lang, p => postMessage({ i: d.i, p })) });
  } catch (err) { postMessage({ i: d.i, err: String(err?.message || err) }); } }); };
}
