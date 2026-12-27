// Voz e letra: um modelo CTC dá, a cada 80 ms, a probabilidade de cada sílaba. Com isso o app lê a letra
// (read) ou encaixa no som uma letra já conhecida (align). Roda em Workers, tudo no aparelho.
const Lyrics = (() => {
  const SR = 16000, N = 512, HOP = 160, BINS = 257, WIN = 24, STEP = 20, FR = 12.5; let filt, win, cs, sn, rev;
  // Espectrograma mel no formato do NeMo, normalizado por faixa.
  function setup(){const hz=m=>m<15?m*200/3:1000*Math.exp((m-15)*Math.log(6.4)/27),top=15+Math.log(8)*27/Math.log(6.4),f=Array.from({length:82},(_,i)=>hz(i*top/81));
  filt=Array.from({length:80},(_,i)=>{const w=[];for(let k=0;k<BINS;k++){const q=k*SR/N,v=Math.max(0,Math.min((q-f[i])/(f[i+1]-f[i]),(f[i+2]-q)/(f[i+2]-f[i+1])))*2/(f[i+2]-f[i]);if(v>0)w.push([k,v])}return w});
  win=new Float32Array(N);for(let i=0;i<400;i++)win[56+i]=.5-.5*Math.cos(2*Math.PI*i/399);cs=Float32Array.from({length:N/2},(_,i)=>Math.cos(2*Math.PI*i/N));sn=Float32Array.from({length:N/2},(_,i)=>-Math.sin(2*Math.PI*i/N));rev=Uint16Array.from({length:N},(_,i)=>{let r=0;for(let b=0;b<9;b++)r|=(i>>b&1)<<(8-b);return r})}
  function mel(x){if(!filt)setup();const F=Math.floor(x.length/HOP)+1,out=new Float32Array(80*F),re=new Float32Array(N),im=new Float32Array(N),g=i=>i<0||i>=x.length?0:x[i]-(i?.97*x[i-1]:0);
  for(let f=0;f<F;f++){const o=f*HOP-N/2;for(let i=0;i<N;i++){re[rev[i]]=win[i]?g(o+i)*win[i]:0;im[i]=0}
  for(let s=2;s<=N;s*=2){const h=s/2,q=N/s;for(let i=0;i<N;i+=s)for(let j=0;j<h;j++){const c=cs[j*q],d=sn[j*q],a=i+j,b=a+h,tr=re[b]*c-im[b]*d,ti=re[b]*d+im[b]*c;re[b]=re[a]-tr;im[b]=im[a]-ti;re[a]+=tr;im[a]+=ti}}
  for(let m=0;m<80;m++){let s=0;for(const[k,w]of filt[m])s+=(re[k]*re[k]+im[k]*im[k])*w;out[m*F+f]=Math.log(s+5.96e-8)}}
  for(let m=0;m<80;m++){let a=0,d=0;for(let f=0;f<F;f++)a+=out[m*F+f]/F;for(let f=0;f<F;f++)d+=(out[m*F+f]-a)**2;d=Math.sqrt(d/(F-1))+1e-5;for(let f=0;f<F;f++)out[m*F+f]=(out[m*F+f]-a)/d}return{d:out,F}}
  const count = len => Math.max(1, Math.ceil((len / SR - (WIN - STEP)) / STEP));
  // Um trecho: devolve só as colunas do idioma [a, b) e o silêncio (última).
  async function hear(ort, S, x, a, b) {
    const { d, F } = mel(x), r = await S.run({ audio_signal: new ort.Tensor('float32', d, [1, 80, F]), length: new ort.Tensor('int64', BigInt64Array.of(BigInt(F)), [1]) }), [, K, V] = r.logprobs.dims, L = r.logprobs.data, w = b - a + 1, o = new Float32Array(K * w);
    for (let k = 0; k < K; k++) { o.set(L.subarray(k * V + a, k * V + b), k * w); o[k * w + w - 1] = L[k * V + V - 1]; } return o;
  }
  // Junta os trechos, usando de cada um a parte longe das bordas.
  function join(parts, len, V) {
    const T = Math.ceil(len / SR * FR), n = parts.length, L = new Float32Array(T * V).fill(-20), h = (WIN - STEP) / 2 * FR; for (let t = 0; t < T; t++) L[t * V + V - 1] = 0;
    parts.forEach((p, i) => { const K = p.length / V, z = i < n - 1 ? Math.min(K, WIN * FR - h) : K; for (let k = i ? h : 0; k < z; k++) { const t = i * STEP * FR + k; if (t < T) L.set(p.subarray(k * V, (k + 1) * V), t * V); } }); return { L, T, V };
  }
  // Idiomas: o modelo português também encaixa bem espanhol e italiano; o outro lê os demais.
  const BLOCK = { en: 512, es: 768, it: 1024, fr: 1792 }, kind = (lang, text) => lang === 'pt' || text && (lang === 'es' || lang === 'it') ? 'pt' : 'mu';
  const span = (k, lang) => k === 'pt' ? [0, 128] : [BLOCK[lang] ?? 512, (BLOCK[lang] ?? 512) + 256];
  const STOP = { pt: 'não que você uma um meu minha eu é com pra os as do da em no na mais quando só vou tem ser', en: 'the and you i to my it me in is of that your we be on for all with', es: 'que no el la los las y mi tu es un una con yo te lo en por cuando más', fr: 'je tu le la les et des un une est pas que dans mon ma sur pour qui moi toi', it: 'che non il la di e un una mi ti sono per con più come io gli è del' };
  function lang(text) { const w = text.toLowerCase().match(/\p{L}+/gu) || []; let b = 'pt', m = 0; for (const k in STOP) { const s = new Set(STOP[k].split(' ')), c = w.filter(x => s.has(x)).length; if (c > m) { m = c; b = k; } } return b; }
  const clean = w => w.toLowerCase().replace(/[’`´]/g, "'").replace(/[^\p{L}\p{N}']/gu, '');
  function dict(tk) { const m = new Map(); tk.forEach((s, i) => { if (s === '<unk>' || !/^▁?[\p{L}']*$/u.test(s) || !s) return; const k = s.toLowerCase(); if (!m.has(k)) m.set(k, []); m.get(k).push(i); }); return m; }
  // Todas as formas de escrever a letra com as sílabas do modelo.
  function graph(lines, D) {
    const ch = [], ws = [], le = [0], A = []; lines.forEach((l, i) => { l.forEach((w, k) => { const p = ch.length, q = [...clean(w)].map(c => D.has(c) ? c : c.normalize('NFD')[0]).filter(c => D.has(c)); if (q.length) { ch.push('▁', ...q); ws.push({ i, k, p }); } }); le.push(ch.length); });
    for (let p = 0; p < ch.length; p++) { let s = ''; for (let n = 1; n <= 8 && p + n <= ch.length; n++) { const c = ch[p + n - 1]; if (n > 1 && c === '▁') break; s += c; const t = D.get(s); if (t) A.push([p, p + n, t]); } }
    return { ch, ws, le: [...new Set(le)], A };
  }
  // Viterbi sobre a música toda. Entre versos pode haver outros sons; pular verso custa SKIP. Em modo livre
  // começa e termina em qualquer verso e pode voltar atrás: serve para achar repetições.
  function core({ L, T, V }, g, free) {
    const G = free ? 4 : 3, LOW = -7, SKIP = 120, BACK = 10, IN = .2, N = g.ch.length + 1, n = g.A.length, le = g.le, s = Int32Array.from(g.A, a => a[0]), e = Int32Array.from(g.A, a => a[1]), t1 = Int32Array.from(g.A, a => a[2][0]), t2 = Int32Array.from(g.A, a => a[2][1] ?? a[2][0]);
    const edge = new Uint8Array(N), bp = new Int32Array(T * N), st = new Uint8Array(T * n), S = new Float32Array(n).fill(-1e9); let P = new Float32Array(N).fill(-1e9), Q = new Float32Array(N), fill = 0; le.forEach((p, i) => { edge[p] = 1; if (p < N - 1 || !i) P[p] = free ? 0 : -SKIP * i; });
    for (let t = 0; t < T; t++) {
      const r = t * V, q = t * N, w = t * n; let mx = -1e9; for (let v = 0; v < V; v++) if (L[r + v] > mx) mx = L[r + v]; const b = L[r + V - 1], fb = Math.max(b, mx - G), bb = Math.max(b, LOW) - IN; fill += fb;
      for (let p = 0; p < N; p++) { Q[p] = P[p] + (edge[p] ? fb : bb); bp[q + p] = -1; }
      for (let a = 0; a < n; a++) { const l = Math.max(L[r + t1[a]], L[r + t2[a]], LOW), y = P[s[a]]; if (y > S[a]) { S[a] = y + l; st[w + a] = 1; } else S[a] += l; if (S[a] > Q[e[a]]) { Q[e[a]] = S[a]; bp[q + e[a]] = a; } }
      if (free) { let m = -1e9, z = 0; for (let i = le.length - 1; i >= 0; i--) { const p = le[i], v = Q[p]; if (m - BACK > v) { Q[p] = m - BACK; bp[q + p] = -3 - z; } if (v > m) { m = v; z = p; } } }
      else for (let i = 1; i < le.length; i++) { const p = le[i], z = le[i - 1]; if (Q[z] - SKIP > Q[p]) { Q[p] = Q[z] - SKIP; bp[q + p] = -3 - z; } }
      [P, Q] = [Q, P];
    }
    let p = N - 1; if (free) for (const z of le) if (P[z] > P[p]) p = z; const gain = P[p] - fill, path = []; let a = -1;
    for (let t = T - 1; t >= 0;) { if (a < 0) { let k = bp[t * N + p]; while (k < -1) { p = -3 - k; k = bp[t * N + p]; } if (k === -1) { t--; continue; } a = k; path.push({ a, b: t, s: t }); } path[path.length - 1].s = t; if (st[t * n + a]) { p = s[a]; a = -1; } t--; }
    path.reverse(); const at = new Map(g.ws.map(w => [w.p, w])), out = []; let cur = null, end = -1;
    for (const c of path) { let m = LOW; for (let t = c.s; t <= c.b; t++) m = Math.max(m, L[t * V + t1[c.a]], L[t * V + t2[c.a]]); const w = at.get(s[c.a]); if (w) { if (!cur || cur.i !== w.i || w.p !== end) out.push(cur = { i: w.i, w: [], q: 0, n: 0 }); cur.w.push([c.s / FR, (c.b + 1) / FR, w.k]); } else cur.w[cur.w.length - 1][1] = (c.b + 1) / FR; cur.n++; if (m > -4) cur.q++; end = e[c.a]; }
    // Palavra mal ouvida que ficou solta longe do verso encosta nas vizinhas.
    for (const { w } of out) { const n = w.length; for (let k = Math.ceil(n / 2) - 1; k >= 0 && n > 1; k--) { const z = w[k + 1][0]; if (z - w[k][0] > 1.6) for (let j = k, e = z; j >= 0; j--) { if (w[j][1] > e - .02 && j < k) break; w[j][0] = Math.max(0, e - .35); w[j][1] = e; e = w[j][0]; } } for (let k = Math.ceil(n / 2); k < n && n > 1; k++) { const y = w[k - 1]; if (w[k][0] - y[1] > 2.5) { w[k][0] = y[1] + .1; w[k][1] = y[1] + .4; } } }
    return { out, gain };
  }
  const voiced = (E, a, b) => { let n = 0; for (let t = a; t < b; t++) { let m = E.V - 1; for (let v = 0; v < E.V - 1; v++) if (E.L[t * E.V + v] > E.L[t * E.V + m]) m = v; if (m < E.V - 1) n++; } return n; };
  // Letra em versos. Linha vazia ou rótulo ([Refrão]) marca o começo de uma estrofe: vai no 4º campo da primeira palavra.
  const LABEL = /^[\[(]?\s*(pr[eé][- ]?refr[aã]o|refr[aã]o|coro|estrofe|verso|ponte|intro(?:du[cç][aã]o)?|solo|final|parte|chorus|verse|bridge|outro|estribillo)(\s*[\dA-D]+)?\s*[\])]?\s*:?$/i;
  function parse(text) {
    const lines = [], mark = []; let m = ''; for (const q of text.replace(/\r/g, '').split('\n')) { const l = q.trim(), t = LABEL.exec(l); if (t && (/^[\[(]|:$/.test(l) || t[2] || /^(refr|estrofe|pr|chorus)/i.test(t[1]))) { m = (t[1][0].toUpperCase() + t[1].slice(1).toLowerCase() + (t[2] || '')).trim(); continue; } const w = l.replace(/[\[\]{}]/g, ' ').trim(); if (!/[\p{L}\p{N}]/u.test(w)) { m ||= '-'; continue; } lines.push(w.split(/\s+/)); mark.push(lines.length > 1 || m !== '-' ? m : ''); m = ''; }
    return { lines, mark };
  }
  const plain = l => l.map((x, i) => (x[0][3] ? (i ? '\n' : '') + (x[0][3] === '-' ? '' : '[' + x[0][3] + ']\n') : '') + x.map(w => w[2]).join(' ')).join('\n');
  const flag = (x, m) => { if (m && x.length) x[0] = [x[0][0], x[0][1], x[0][2], m]; return x; };
  const syll = w => Math.max(1, (w.normalize('NFD').match(/[aeiouy]+/gi) || []).length);
  const spread = (W, a, z) => { const tot = W.reduce((s, w) => s + syll(w), 0), d = Math.max(.2, Math.min(z - a, tot * .34 + .3)); let c = 0; return W.map(w => { const p = a + d * c / tot; c += syll(w); return [Math.round(p * 100) / 100, Math.round((a + d * c / tot) * 100) / 100, w]; }); };
  // Quanto a letra bate com o som, sem encaixar de vez.
  function score(E, text) { const { lines } = parse(text), g = graph(lines, dict(E.tk)); if (!g.ws.length) return 0; const l = core(E, g).out; return l.reduce((s, x) => s + x.q, 0) / Math.max(1, l.reduce((s, x) => s + x.n, 0)); }
  // Encaixa a letra no som. prior: início de cada verso segundo a base de letras. q: parte das sílabas que o som confirma; more: versos repetidos que o texto não trazia.
  function align(E, text, prior) {
    const { lines, mark } = parse(text), g = graph(lines, dict(E.tk)); if (!g.ws.length) return { l: [], q: 0, more: 0 };
    let l = core(E, g).out, more = 0; const q = l.reduce((s, x) => s + x.q, 0) / Math.max(1, l.reduce((s, x) => s + x.n, 0));
    // Tempos marcados por pessoas: se boa parte dos versos concorda (a menos de um atraso fixo), eles corrigem os que o som não confirmou.
    let human = false; if (prior && prior.length === lines.length) {
      const at = lines.map((_, i) => l.find(x => x.i === i)?.w[0][0]), d = at.map((a, i) => a === undefined ? null : a - prior[i]).filter(v => v !== null).sort((a, b) => a - b); let off = 0, n = 0; for (const v of d) { const c = d.filter(z => Math.abs(z - v) < .7).length; if (c > n) { n = c; off = v; } } const near = d.filter(z => Math.abs(z - off) < .7); off = near[near.length >> 1] || 0;
      if (n >= 3 && n >= lines.length * .4) { human = true; const T1 = E.T / FR; l = lines.flatMap((W, i) => { const p = prior[i] + off, x = l.find(x => x.i === i), nx = i + 1 < lines.length ? prior[i + 1] + off : T1; if (p > T1 - .3 || p < -1) return []; if (x && Math.abs(x.w[0][0] - p) < 1) return [x]; return [{ i, q: 0, n: 0, w: spread(W, Math.max(0, p), nx).map((w, k) => [w[0], w[1], k]) }]; }); }
    }
    for (let k = 0; k < 2 && !human; k++) { // trechos cantados que sobraram
      const add = []; for (let i = 0; i <= l.length; i++) { const a = i ? Math.ceil(l[i - 1].w.at(-1)[1] * FR) + 1 : 0, b = i < l.length ? Math.floor(l[i].w[0][0] * FR) - 1 : E.T; if (b - a < 30 || voiced(E, a, b) < 8) continue; const r = core({ L: E.L.subarray(a * E.V, b * E.V), T: b - a, V: E.V }, g, true); if (r.gain > 15) for (const u of r.out) if (u.q >= u.n * .4) add.push({ ...u, w: u.w.map(w => [w[0] + a / FR, w[1] + a / FR, w[2]]) }); }
      if (!add.length) break; more += add.length; l = [...l, ...add].sort((a, b) => a.w[0][0] - b.w[0][0]);
    }
    const r2 = v => Math.round(v * 100) / 100;
    return { q, more, human, l: l.map((x, i) => { const nx = l[i + 1]?.w[0][0] ?? 1e9, W = lines[x.i], h = new Map(x.w.map(w => [w[2], w])), o = []; W.forEach((w, k) => { const t = h.get(k), a = t ? t[0] : o.length ? o[o.length - 1][1] : x.w[0][0]; o.push([a, t ? t[1] : a, w]); }); return o.map((w, k) => { const z = o[k + 1]?.[0] ?? Math.min(nx, w[1] + .35); return [r2(w[0]), r2(Math.max(w[0] + .05, z - w[1] < 1 ? z : w[1] + .3)), w[2]]; }); }).map((x, i) => flag(x, mark[l[i].i])) };
  }
  // Lê a letra do som, sem texto de apoio.
  function read(E) {
    const { L, T, V, tk } = E, W = []; let p = -1; for (let t = 0; t < T; t++) { let m = V - 1; for (let v = 1; v < V - 1; v++) if (L[t * V + v] > L[t * V + m]) m = v; if (m !== p && m < V - 1) { const s = tk[m]; if (s[0] === '▁' || !W.length) W.push([t / FR, (t + 1) / FR, s.replace('▁', '')]); else { const w = W[W.length - 1]; w[2] += s; w[1] = (t + 1) / FR; } } p = m; }
    const out = []; let c = null; for (const w of W.filter(w => /\p{L}/u.test(w[2]))) { const l = c && c[c.length - 1]; if (!l || w[0] - l[1] > 1.1 || /[.!?]$/.test(l[2]) && w[0] - l[1] > .3) out.push(c = []); c.push(w); }
    const cut = l => { if (l.reduce((a, w) => a + w[2].length + 1, 0) <= 44 || l.length < 5) return [l]; let b = 2, m = -1; for (let i = 2; i <= l.length - 2; i++) { const s = (l[i][0] - l[i - 1][1] + (/[,.;!?]$/.test(l[i - 1][2]) ? .8 : 0) + (/^\p{Lu}/u.test(l[i][2]) ? .4 : 0)) * (1 - Math.abs(i / l.length - .5) * 1.4); if (s > m) { m = s; b = i; } } return [...cut(l.slice(0, b)), ...cut(l.slice(b))]; };
    const r2 = v => Math.round(v * 100) / 100, A = out.filter(l => l.length > 1 || l[0][2].length > 3).flatMap(cut); return A.map((l, i) => l.map((w, k) => { const nx = l[k + 1]?.[0] ?? Math.min(A[i + 1]?.[0][0] ?? 1e9, w[1] + .35); return [r2(w[0]), r2(Math.max(w[0] + .05, nx - w[1] < 1 ? nx : w[1] + .3)), w[2]]; }));
  }
  // Sem o áudio à mão: casa a letra corrigida com a anterior e herda os tempos.
  const nrm = s => s.normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  function sim(a, b) { if (a === b) return 1; const m = a.length, n = b.length; if (!m || !n) return 0; let p = Array.from({ length: n + 1 }, (_, i) => i); for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return 1 - p[n] / Math.max(m, n); }
  function fit(text, heard, end) {
    const { lines, mark } = parse(text), U = []; lines.forEach((l, i) => l?.forEach((w, k) => U.push({ w, i, n: nrm(w), s: !k }))); const H = heard.flatMap(l => l.map((w, k) => ({ a: w[0], b: w[1], n: nrm(w[2]), s: !k }))); if (!U.length) return heard;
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
    const out = []; let k = 0; lines.forEach((l, i) => { out.push(flag(l.map(w => { const u = U[k++]; return [Math.round(u.a * 100) / 100, Math.round(u.b * 100) / 100, w]; }), mark[i])); });
    return out;
  }
  // Sem som para guiar: reparte os versos pela música, na proporção das sílabas, com uma pausa entre estrofes.
  function deal(text, a, z) {
    const { lines, mark } = parse(text), W = lines.map((l, i) => l.reduce((s, w) => s + syll(w), 0) + 2 + (i && mark[i] ? 4 : 0)), tot = W.reduce((s, v) => s + v, 0) || 1; let c = 0;
    return lines.map((l, i) => { const gap = i && mark[i] ? 4 : 0, p = a + (z - a) * (c + gap) / tot; c += W[i]; return flag(spread(l, p, a + (z - a) * c / tot), mark[i]); });
  }
  // Versos marcados à mão: at[i] é o início do verso i (ou null para manter o tempo que tinha).
  function tapped(l, at, end) {
    const S = l.map((x, i) => at[i] ?? null); let last = -1; for (let i = 0; i < S.length; i++) if (S[i] !== null) last = i; if (last < 0) return l;
    for (let i = 0; i < S.length; i++) if (S[i] === null) { let p = i - 1, n = i; while (n < S.length && S[n] === null) n++; if (n < S.length) { const a = p >= 0 ? S[p] : Math.max(0, S[n] - (l[n][0][0] - l[i][0][0]) - .01), r = n - p; S[i] = p >= 0 ? a + (S[n] - a) / r : a; } else { const room = end - S[last], had = Math.max(.1, l[l.length - 1].at(-1)[1] - l[last][0][0]); S[i] = S[last] + (l[i][0][0] - l[last][0][0]) * Math.min(1, room / had); } }
    return l.map((x, i) => flag(spread(x.map(w => w[2]), S[i], S[i + 1] ?? end), x[0][3]));
  }
  // Parte das palavras novas que já estava, na ordem, na letra anterior.
  function kept(text, old) { const A = parse(text).lines.flat().map(nrm), B = old.flat().map(w => nrm(w[2])); let p = new Uint16Array(B.length + 1); for (const a of A) { const q = new Uint16Array(B.length + 1); for (let j = 1; j <= B.length; j++) q[j] = a === B[j - 1] ? p[j - 1] + 1 : Math.max(p[j], q[j - 1]); p = q; } return p[B.length] / Math.max(1, A.length, B.length); }
  return { deal, tapped, parse, plain, score, kept, spread, SR, WIN, STEP, count, hear, join, kind, span, lang, align, read, fit, sim, nrm };
})();
if (typeof module !== 'undefined') module.exports = Lyrics;
else if (typeof window === 'undefined') {
  let S, wait = Promise.resolve();
  onmessage = e => { const d = e.data; wait = wait.then(async () => { try {
    if (d.init) { importScripts('ort.wasm.min.js'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = d.base; ort.env.wasm.wasmBinary = await d.wasm.arrayBuffer(); S = await ort.InferenceSession.create(new Uint8Array(await d.net.arrayBuffer()), { executionProviders: ['wasm'] }); postMessage({ ready: 1 }); }
    else { const r = await Lyrics.hear(ort, S, d.x, d.a, d.b); postMessage({ i: d.i, r }, [r.buffer]); }
  } catch (err) { postMessage({ i: d.i, err: String(err?.message || err) }); } }); };
}
