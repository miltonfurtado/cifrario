// Harmonia: leitura de acordes, transposição, graus, posições e leitura do texto da cifra.
const Theory = (() => {
  const L = 'CDEFGAB', PC = [0, 2, 4, 5, 7, 9, 11], mod = (a, n) => ((a % n) + n) % n;
  const SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
  const KEYS = { maj: ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'], min: ['Cm','C#m','Dm','Ebm','Em','Fm','F#m','Gm','G#m','Am','Bbm','Bm'] };
  const RE = /^([A-G])([#b♯♭]?)((?:maj|min|dim|aug|sus|add|alt|[mMº°øΔ+\-(),/]|[#b♯♭]?\d+)*)(?:\/([A-G])([#b♯♭]?))?$/;
  const norm = a => a.replace('♯', '#').replace('♭', 'b');

  function note(n) { const l = L.indexOf(n[0]), a = n[1] === '#' ? 1 : n[1] === 'b' ? -1 : 0; return { l, pc: mod(PC[l] + a, 12) }; }
  function chord(s) {
    const m = RE.exec(s.trim()); if (!m) return null;
    return { root: m[1] + norm(m[2]), suf: norm(m[3]), bass: m[4] ? m[4] + norm(m[5]) : '' };
  }
  // Grafia de músico: Mi#, Si#, Fáb e Dób não aparecem; saem como F, C, E e B.
  const EASY = { 'E#': 'F', 'B#': 'C', 'Fb': 'E', 'Cb': 'B' }, easy = n => EASY[n] || n;
  const tidyName = s => { const c = chord(s); return c ? easy(c.root) + c.suf + (c.bass ? '/' + easy(c.bass) : '') : s; };
  const tidy = body => /[EB][#♯]|[FC][b♭]/.test(body) ? moveBody(body, 'C', 'C') : body;
  // Letra que a nota teria na escala, para transpor e contar graus sem erro (o F de Fá# conta como sétimo grau).
  function scaled(n, key) { const a = note(n), t = note(tonic(key)), alt = { F: 'E#', C: 'B#', E: 'Fb', B: 'Cb' }[n]; if (!alt) return a; const d = mod(a.l - t.l, 7), acc = mod(a.pc - t.pc - PC[d] + 6, 12) - 6; return acc === -1 && (d === 0 || d === 3) || acc === 1 && (d === 2 || d === 6 || d === 4 && isMinor(key)) ? note(alt) : a; }
  const isMinor = k => /m$/.test(k), tonic = k => k.replace(/m$/, '');
  const keyAt = (pc, minor) => KEYS[minor ? 'min' : 'maj'][mod(pc, 12)];
  const keyShift = (k, n) => keyAt(note(tonic(k)).pc + n, isMinor(k));
  const flatKey = k => /b/.test(k) || ['F', 'Dm', 'Gm', 'Cm', 'Fm'].includes(k);

  // Move pela distância escrita entre os tons, para manter a grafia certa (F# em Mi, Gb em Réb).
  function moveNote(n, from, to) {
    const a = scaled(n, from), f = note(tonic(from)), t = note(tonic(to));
    const l = mod(a.l + t.l - f.l, 7), pc = mod(a.pc + t.pc - f.pc, 12), acc = mod(pc - PC[l] + 6, 12) - 6;
    if (Math.abs(acc) > 1) return (flatKey(to) ? FLAT : SHARP)[pc];
    return easy(L[l] + (acc === 1 ? '#' : acc === -1 ? 'b' : ''));
  }
  function move(s, from, to) {
    const c = chord(s); if (!c) return s; if (from === to) return tidyName(s);
    return moveNote(c.root, from, to) + c.suf + (c.bass ? '/' + moveNote(c.bass, from, to) : '');
  }
  const ROM = ['I','II','III','IV','V','VI','VII'];
  function degree(s, key) {
    const c = chord(s); if (!c) return s;
    const t = note(tonic(key)), g = n => {
      const a = scaled(n, key), d = mod(a.l - t.l, 7), acc = mod(a.pc - t.pc - PC[d] + 6, 12) - 6;
      return (acc < 0 ? 'b'.repeat(-acc) : '#'.repeat(acc)) + ROM[d];
    };
    return g(c.root) + c.suf + (c.bass ? '/' + g(c.bass) : '');
  }

  // Intervalos em semitons. Convenção brasileira: C9 = tríade com nona, C7(9) = dominante.
  function tones(suf) {
    let q = suf, third = 4, fifth = 7; const x = new Set();
    if (q === '5') return [0, 7];
    if (/°|º|dim/.test(q)) return [0, 3, 6, 9];
    if (/ø/.test(q)) return [0, 3, 6, 10];
    if (/^(m(?!aj)|min|-)/.test(q)) { third = 3; q = q.replace(/^(min|m|-)/, ''); }
    if (/maj9/.test(q)) x.add(2);
    if (/7M|M7|maj7|maj9|Δ|7\+(?!\d)|M9/.test(q)) { x.add(11); q = q.replace(/7M|M7|maj7|maj9|Δ7?|7\+(?!\d)|M9/g, ' '); }
    if (/alt/.test(q)) { x.add(10).add(1).add(8); fifth = null; }
    if (/aug/.test(q) || /\+(?!\d)/.test(q.replace(/\d+\+/g, ''))) fifth = 8;
    if (/sus(?!\d)/.test(q)) third = 5;
    for (const m of q.matchAll(/([#b+\-]?)(13|11|10|9|7|6|5|4|2)([+\-](?!\d))?/g)) {
      const s = m[1] || m[3] || '', a = /[#+]/.test(s) ? 1 : s ? -1 : 0, n = +m[2];
      if (n === 5) { if (a) fifth = 7 + a; }
      else if (n === 7) x.add(10);
      else if (n === 6) x.add(9);
      else if (n === 9 || n === 10) x.add(2 + a);
      else if (n === 2) { if (/sus2/.test(q)) third = 2; else x.add(2); }
      else if (n === 4 || n === 11) { if (a) x.add(5 + a); else if (third === 3) x.add(5); else third = 5; }
      else if (n === 13) x.add(9 + a);
    }
    return [...new Set([0, third, ...(fifth === null ? [] : [fifth]), ...x])];
  }

  // Três níveis de leitura a partir da cifra completa.
  function level(s, lv) {
    const c = chord(s); if (!c || lv === 'adv') return s;
    const t = tones(c.suf), h = i => t.includes(i), minor = h(3) && !h(4), dim = minor && h(6) && !h(7); let suf;
    if (c.suf === '5') suf = '5';
    else if (lv === 'bas') suf = dim ? '°' : minor ? 'm' : h(4) && h(8) && !h(7) && !h(10) ? '+' : '';
    else if (dim) suf = h(9) && !h(10) ? '°' : h(10) ? 'm7(b5)' : '°';
    else {
      const sus = h(5) && !h(3) && !h(4);
      suf = (minor ? 'm' : '') + (h(11) ? (minor ? '(7M)' : '7M') : h(10) ? '7' : h(9) ? '6' : '') + (sus ? (h(10) || h(11) ? '(4)' : '4') : '');
      if (h(8) && !h(7) && !h(10) && h(4)) suf = '+' ;
      if (tones(suf).sort().join() === t.slice().sort().join()) suf = c.suf;
    }
    return c.root + suf;
  }
  // Escreve com a grafia do tom (Bb em Fá, A# só onde couber).
  function respell(s, key) {
    const c = chord(s); if (!c) return s; const k = isMinor(key) ? 'Cm' : 'C', t = note(tonic(key)).pc;
    const N = /°/.test(c.suf) ? ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'] : ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
    const g = n => N[mod(note(n).pc - t, 12)];
    return move(g(c.root) + c.suf + (c.bass ? '/' + g(c.bass) : ''), k, key);
  }
  // Monta a grade de compassos da análise e o instante de cada acorde.
  function sheet(an, key) { return an.l && an.l.length ? sung(an, key) : grid(an, key); }
  const syl = w => { const p = []; for (const m of w.normalize('NFC').matchAll(/(?:[bcdfgpt][rl]|[lnc]h|qu|gu(?=[eiéí])|[^aeiouáàâãéêíóôõúü\W\d_])?[aeiouáàâãéêíóôõúü]+/gi)) p.push(m.index); if (!p.length) return [0]; p[0] = 0; return p; };
  // Letra com acordes: cada mudança cai na sílaba cantada naquele instante; trechos sem canto viram compassos.
  function sung(an, key) {
    const { t, c, m, p, l } = an, nB = t.length - 1, out = [], times = [], CH = c.map(([b, n]) => ({ tm: t[b], n: n && respell(n, key) })), at = x => { let r = ''; for (const q of CH) if (q.tm <= x + .02) r = q.n; else break; return r; };
    const bars = []; for (let b = p; b < nB; b += m) bars.push({ b, a: t[b], z: t[Math.min(nB, b + m)] }); const len = bars.length > 1 ? (bars[bars.length - 1].a - bars[0].a) / (bars.length - 1) : 2;
    const inside = (x, y) => bars.filter(q => q.a >= x - .2 && q.z <= y + .2 && at(q.a + .05));
    const blank = () => { if (out.length && out[out.length - 1]) out.push(''); };
    const put = g => { blank(); for (let i = 0; i < g.length; i += 4) { const row = grid({ t, c, m, p: 0 }, key, g.slice(i, i + 4).map(q => q.b)); if (row.body) { out.push(row.body); times.push(...row.times); } } blank(); };
    const L = l.filter(x => x.length).map(x => ({ w: x, a: x[0][0], z: x[x.length - 1][1] })); let zone = 0, fresh = true;
    L.forEach((v, i) => {
      const mk = v.w[0][3];
      if (!i) { const g = inside(0, v.a - .3); if (g.length) { put(g); zone = g[g.length - 1].z; } }
      if (mk) { blank(); if (mk !== '-') out.push('[' + mk + ']'); }
      const nx = L[i + 1], g = nx ? inside(v.z, nx.a - .3) : inside(v.z, 1e9), big = nx ? g.length > 1 : g.length > 0, end = big ? g[0].a - .02 : nx ? Math.max(zone, Math.min((v.z + nx.a) / 2, nx.a - .4)) : 1e9;
      const ch = CH.filter(q => q.n && q.tm >= zone - .02 && q.tm < end).map(q => ({ ...q })); if (fresh && !(ch[0] && ch[0].tm < Math.max(zone, v.a - 1) + .3)) { const n = at(Math.max(zone, 0) + .02); if (n && (!ch[0] || ch[0].tm > v.a + .2)) ch.unshift({ tm: zone, n }); }
      const W = v.w.map(w => w[2]), ins = W.map(() => []), lead = [], tail = [];
      for (const q of ch) {
        times.push(q.tm); if (q.tm < v.a - .35) { lead.push(q.n); continue; } if (q.tm > v.z + .15) { tail.push(q.n); continue; }
        let j = 0; while (j + 1 < W.length && v.w[j + 1][0] <= q.tm + .15) j++; while (j && v.w[j - 1][0] >= q.tm - .2) j--; const [a, z] = v.w[j]; let pos = 0;
        if (q.tm - a > .2) { const s = syl(W[j]), k = Math.min(s.length - 1, Math.floor((q.tm - a) / Math.max(.1, z - a) * s.length)); pos = s[k]; if (q.tm > z + .2 && W[j + 1]) { j++; pos = 0; } }
        const prev = ins[j][ins[j].length - 1]; if (prev && prev[0] > pos) pos = prev[0]; ins[j].push([pos, q.n]);
      }
      let s = W.map((w, j) => { let o = '', k = 0; for (const [pos, n] of ins[j]) { o += w.slice(k, pos) + '[' + n + ']'; k = pos; } return o + w.slice(k); }).join(' ');
      if (lead.length) s = lead.map((n, k) => '[' + n + ']' + (k < lead.length - 1 || ins[0].length && !ins[0][0][0] ? ' ' : '')).join('') + s; s += tail.map(n => ' [' + n + ']').join('');
      out.push(s); fresh = false; zone = end;
      if (big) { put(g); zone = g[g.length - 1].z; fresh = true; } else if (nx && nx.a - v.z > len * 1.25) { blank(); fresh = true; }
    });
    return { body: out.join('\n').trim(), times };
  }
  function grid(an, key, only) {
    const { t, c, m, p } = an, nB = t.length - 1, at = b => { let r = ''; for (const s of c) if (s[0] <= b) r = s[1]; else break; return r; };
    const bars = only || []; if (!only) for (let b = p > 0 ? p - m : p; b < nB; b += m) bars.push(b);
    const cells = bars.map(b => {
      const k = []; for (let i = Math.max(0, b); i < Math.min(nB, b + m); i++) { const n = at(i); if (!k.length || n !== k[k.length - 1].n) k.push({ n, b: i, o: i - b }); }
      return { b, k };
    });
    while (cells.length && cells[0].k.every(x => !x.n)) cells.shift(); while (cells.length && cells[cells.length - 1].k.every(x => !x.n)) cells.pop();
    const end = cells[cells.length - 1]; if (end && end.k.length > 1 && !end.k[end.k.length - 1].n) end.k.pop();
    const times = [], lines = [];
    for (let i = 0; i < cells.length; i += 4) {
      const row = cells.slice(i, i + 4); if (row.every(r => r.k.every(x => !x.n))) continue;
      lines.push('| ' + row.map(({ k }) => {
        const even = k.every((x, j) => x.o === j * m / k.length) || k[0].o > 0;
        return k.map((x, j) => { if (x.n) times.push(t[x.b]); return (x.n ? respell(x.n, key) : 'N.C.') + (even ? '' : ' /'.repeat((k[j + 1]?.o ?? m) - x.o - 1)); }).join(' ');
      }).join(' | ') + ' |' + ((i / 4) % 4 === 3 ? '\n' : ''));
    }
    return { body: lines.join('\n').trim(), times };
  }
  const INST = {
    violao: { name: 'Violão', tune: [40, 45, 50, 55, 59, 64], bass: true },
    cavaco: { name: 'Cavaquinho', tune: [62, 67, 71, 74] },
    ukulele: { name: 'Ukulele', tune: [67, 60, 64, 69] },
    teclado: { name: 'Teclado' }
  };
  // Desenhos móveis de uso corrente no violão (casa 1 = casa mais grave do desenho).
  const SHAPES = new Set('133211 x13331 133111 x13321 131211 x13131 131111 x13121 1x111x 1x221x x13231 x1212x 2x221x x2313x 2x121x x2122x x2121x 1x123x x21122 x3133x 1x122x 2x231x x2123x x13221 1x112x xx1333 xx2314'.split(' '));
  const memo = {};
  function voicings(name, inst) {
    const k = inst + name; if (memo[k]) return memo[k];
    const c = chord(name), I = INST[inst]; if (!c || !I || !I.tune) return [];
    const r = note(c.root).pc, iv = tones(c.suf), pcs = iv.map(i => mod(r + i, 12)), T = I.tune, N = T.length;
    const bass = c.bass ? note(c.bass).pc : r, need = new Set(pcs);
    if (need.size > 3) need.delete(mod(r + 7, 12));
    if (need.size > N - (I.bass ? 1 : 0) || (!I.bass && need.size > 3 && iv.length > 4)) need.delete(r);
    const found = new Map();
    for (let p = 1; p <= 11; p++) {
      const opts = T.map((t, i) => {
        const o = [-1];
        for (const f of [0, p, p + 1, p + 2, p + 3]) { const q = mod(t + f, 12); if (pcs.includes(q) || (I.bass && q === bass)) o.push(f); }
        return o;
      });
      const cur = [];
      (function go(i) {
        if (i === N) return judge(cur.slice());
        for (const f of opts[i]) {
          if (f < 0 && !I.bass) continue;
          if (I.bass && f >= 0 && !cur.some(v => v >= 0) && mod(T[i] + f, 12) !== bass) continue;
          cur.push(f); go(i + 1); cur.pop();
        }
      })(0);
    }
    function judge(v) {
      const on = v.map((f, i) => [f, i]).filter(a => a[0] >= 0); if (on.length < Math.min(4, N)) return;
      const have = on.map(([f, i]) => mod(T[i] + f, 12)); for (const n of need) if (!have.includes(n)) return;
      if (!pcs.includes(bass) && have.slice(1).includes(bass)) return;
      const fr = on.filter(a => a[0] > 0), lo = fr.length ? Math.min(...fr.map(a => a[0])) : 0, hi = Math.max(0, ...fr.map(a => a[0]));
      const bs = fr.filter(a => a[0] === lo).map(a => a[1]); let fing = fr.length, bar = null;
      if (bs.length > 1) {
        const a = bs[0], b = bs[bs.length - 1];
        if (v.slice(a, b + 1).every(f => f !== 0) && (fing > 4 || bs.length > 2 || v.slice(a, b + 1).every(f => f >= lo) && lo > 2 )) { bar = [a, b]; fing = fr.length - bs.length + 1; }
      }
      if (fing > 4) return;
      const first = on[0][1], last = on[on.length - 1][1], inner = v.slice(first, last + 1).filter(f => f < 0).length, mute = v.filter(f => f < 0).length;
      const open = on.length - fr.length, openHigh = (hi > 3 ? open * .8 : 0) + (hi - lo > 2 ? .8 : 0) + (fing > 3 && !bar ? .5 : 0);
      const known = I.bass && !open && SHAPES.has(v.map(f => f < 0 ? 'x' : f - lo + 1).join('')) ? 2.4 : 0;
      const fifth = iv.includes(7) && !have.includes(mod(r + 7, 12)) ? 1 : 0;
      const score = mute * 1.1 + inner * 1.6 + lo * .75 + (hi - lo) * .5 + fing * .5 + (bar ? 1 : 0) + openHigh * 2 + fifth * .8 - known;
      const key = v.join(); if (!found.has(key) || found.get(key).score > score) found.set(key, { f: v, bar, lo, hi, score });
    }
    const out = [];
    for (const v of [...found.values()].sort((a, b) => a.score - b.score)) {
      if (out.every(o => o.f.filter((f, i) => f !== v.f[i]).length > 1)) out.push(v);
      if (out.length === 6) break;
    }
    return memo[k] = out;
  }
  function midi(name, inst, v) {
    if (v) return v.f.map((f, i) => f < 0 ? null : INST[inst].tune[i] + f).filter(x => x !== null);
    const c = chord(name), r = note(c.root).pc, up = tones(c.suf).map(i => 60 + r + i);
    return [48 + (c.bass ? note(c.bass).pc : r), ...up];
  }

  // Leitura do texto. Aceita [C]colchetes e também acordes na linha de cima da letra.
  const SEP = /^(\|+:?|:?\|+|%|-|\/|x\d+|\d+x|\(\d+x\)|\(x\d+\)|N\.?C\.?)$/i;
  const toks = s => { const o = []; for (const m of s.matchAll(/\|\|?:?|:\|\|?|[^\s|]+/g)) o.push({ s: m[0], i: m.index }); return o; };
  function chordLine(s) { const t = toks(s); return t.length > 0 && t.some(x => chord(x.s)) && t.every(x => chord(x.s) || SEP.test(x.s)); }
  const isTab = s => /^\s*[A-Ga-g]?[#b]?\s*\|?[^\s]*-{3,}/.test(s) && /[-|]{4,}/.test(s);
  const SEC = /^\s*\[([^\]]+)\]\s*(.*)$/;
  function section(s) { const m = SEC.exec(s); return m && !chord(m[1]) && /[A-Za-zÀ-ú]{3}/.test(m[1]) ? m : null; }
  function pairs(s) {
    const out = []; let last = 0, c = '';
    for (const m of s.matchAll(/\[([^\]]*)\]/g)) { if (m.index > last || c) out.push({ c, t: s.slice(last, m.index) }); c = m[1]; last = m.index + m[0].length; }
    out.push({ c, t: s.slice(last) }); return out;
  }
  function merge(ch, ly) {
    let out = '', at = 0; const t = toks(ch);
    ly = ly.padEnd(t[t.length - 1].i, ' ');
    for (const x of t) { out += ly.slice(at, x.i) + '[' + x.s + ']'; at = x.i; }
    return out + ly.slice(at);
  }
  function parse(body) {
    const src = body.replace(/\r/g, '').replace(/\t/g, '    ').split('\n'), out = [];
    for (let i = 0; i < src.length; i++) {
      let s = src[i], m;
      if (!s.trim()) { out.push({ k: 'blank' }); continue; }
      if (m = /^\s*\{\s*([a-z_]+)\s*:?\s*(.*?)\s*\}\s*$/i.exec(s)) {
        const d = m[1].toLowerCase(), v = m[2];
        if (/^(c|comment|ci|cb)$/.test(d)) out.push({ k: 'note', t: v });
        else if (/^(soc|start_of_chorus)$/.test(d)) out.push({ k: 'sec', t: v || 'Refrão' });
        else if (/^(sov|start_of_verse)$/.test(d)) out.push({ k: 'sec', t: v || 'Estrofe' });
        else if (/^(sob|start_of_bridge)$/.test(d)) out.push({ k: 'sec', t: v || 'Ponte' });
        else if (/^(eo[cvb]|end_of_\w+)$/.test(d)) out.push({ k: 'sec', t: '' });
        continue;
      }
      if (m = section(s)) { out.push({ k: 'sec', t: m[1] }); if (!m[2].trim()) continue; s = m[2]; }
      if (isTab(s)) { out.push({ k: 'tab', t: s }); continue; }
      if (!/\[/.test(s) && chordLine(s)) {
        const n = src[i + 1];
        if (!/\|/.test(s) && n && n.trim() && !/[\[{]/.test(n) && !chordLine(n) && !isTab(n)) { out.push({ k: 'line', p: pairs(merge(s, n)) }); i++; }
        else out.push({ k: 'grid', t: toks(s).map(x => x.s) });
        continue;
      }
      out.push({ k: 'line', p: pairs(s) });
    }
    return out;
  }
  function chords(blocks) {
    const o = []; for (const b of blocks) for (const c of b.k === 'line' ? b.p.map(p => p.c) : b.k === 'grid' ? b.t : []) if (c && chord(c) && !o.includes(c)) o.push(c);
    return o;
  }
  const unknown = blocks => [...new Set(blocks.flatMap(b => b.k === 'line' ? b.p.map(p => p.c).filter(c => c && !chord(c) && !SEP.test(c)) : []))];
  // Transpõe o próprio texto; em linhas de acordes sobre letra, preserva as colunas.
  function moveBody(body, from, to, lv = 'adv') {
    const move_ = (c, a, b) => move(level(c, lv), a, b);
    return body.split('\n').map(s => {
      if (isTab(s)) return s;
      const m = section(s); let head = '';
      if (m) { head = s.slice(0, s.length - m[2].length); s = m[2]; }
      if (!/\[/.test(s) && chordLine(s)) {
        let o = ''; for (const x of toks(s)) o = (o ? o + ' '.repeat(Math.max(s[x.i - 1] === ' ' ? 1 : 0, x.i - o.length)) : ' '.repeat(x.i)) + move_(x.s, from, to);
        return head + o;
      }
      return head + s.replace(/\[([^\]]*)\]/g, (a, c) => '[' + move_(c, from, to) + ']');
    }).join('\n');
  }
  function guess(blocks) {
    const seq = blocks.flatMap(b => b.k === 'line' ? b.p.map(p => p.c) : b.k === 'grid' ? b.t : []).map(c => c && chord(c)).filter(Boolean);
    if (!seq.length) return 'C';
    let best = 'C', top = -1e9;
    for (const minor of [false, true]) for (let k = 0; k < 12; k++) {
      const sc = minor ? [0, 2, 3, 5, 7, 8, 10, 11] : PC; let n = 0;
      seq.forEach((c, i) => {
        const r = mod(note(c.root).pc - k, 12), iv = tones(c.suf);
        for (const t of iv) n += sc.includes(mod(r + t, 12)) ? 1 : -1.5;
        if (r === 0 && iv.includes(3) === minor) n += 1 + (i === 0 ? 2 : 0) + (i === seq.length - 1 ? 3 : 0);
        if (r === 7 && iv.includes(4) && iv.includes(10)) n += 1.5;
      });
      if (minor) n -= .05 * seq.length;
      if (n > top) { top = n; best = keyAt(k, minor); }
    }
    return best;
  }
  function field(key) {
    return isMinor(key)
      ? ['Cm7','Dm7(b5)','Eb7M','Fm7','G7','Ab7M','Bb7'].map(c => move(c, 'Cm', key))
      : ['C7M','Dm7','Em7','F7M','G7','Am7','Bm7(b5)'].map(c => move(c, 'C', key));
  }
  function readFile(text) {
    const g = {}, body = text.replace(/\r/g, '').split('\n').filter(s => {
      const m = /^\s*\{\s*(title|t|subtitle|st|artist|key|capo|tempo|time)\s*:\s*(.*?)\s*\}\s*$/i.exec(s); if (!m) return true;
      const k = { t: 'title', st: 'artist', subtitle: 'artist' }[m[1].toLowerCase()] || m[1].toLowerCase(); g[k] = g[k] || m[2]; return false;
    }).join('\n').replace(/^\n+/, '');
    if (g.key) { const c = chord(g.key); g.key = c ? keyAt(note(c.root).pc, tones(c.suf).includes(3)) : ''; }
    return { ...g, body };
  }
  return { tidy, level, respell, sheet, note, chord, move, degree, tones, voicings, midi, parse, chords, unknown, moveBody, guess, field, readFile, keyAt, keyShift, isMinor, tonic, KEYS, INST };
})();
if (typeof module !== 'undefined') module.exports = Theory;
