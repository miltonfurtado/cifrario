// Gera a folha A4 com jsPDF: cabeçalho, diagramas, acordes sobre a letra, uma ou duas colunas.
function makePDF(m) {
  const doc = new jspdf.jsPDF({ unit: 'pt', format: 'a4' }), W = 595, H = 842, M = 44, RED = [207, 16, 32];
  const clean = s => s.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/Δ/g, '7M').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x00-\xff]/g, '');
  const font = (st, sz, col) => { doc.setFont(st === 'mono' ? 'courier' : 'helvetica', st === 'mono' ? 'normal' : st); doc.setFontSize(sz); doc.setTextColor(...(col || [17, 17, 17])); };
  const put = (s, x, y) => doc.text(clean(s), x, y), wid = s => doc.getTextWidth(clean(s));
  let y = M + 20;
  font('bold', 25); for (const l of doc.splitTextToSize(clean(m.title), W - 2 * M)) { doc.text(l, M, y); y += 27; }
  y -= 8; font('normal', 11);
  if (m.artist) { put(m.artist, M, y); y += 15; }
  font('normal', 10, [90, 90, 90]); put(m.info, M, y); y += 12;
  doc.setDrawColor(17); doc.setLineWidth(1.5); doc.line(M, y, W - M, y); y += 14;
  if (m.dgs.length) {
    const cw = 54, per = Math.floor((W - 2 * M) / cw);
    m.dgs.forEach((d, i) => {
      const x = M + (i % per) * cw; if (i && i % per === 0) y += 72;
      font('bold', 9, RED); put(d.name, x, y);
      const g = d.v, n = g.f.length, sx = 32 / (n - 1), x0 = x + 7, y0 = y + 11, base = g.hi <= 4 ? 1 : g.lo;
      doc.setDrawColor(17); doc.setFillColor(17); doc.setLineWidth(.5);
      for (let s = 0; s < n; s++) doc.line(x0 + s * sx, y0, x0 + s * sx, y0 + 40);
      for (let f = 0; f < 5; f++) { doc.setLineWidth(f === 0 && base === 1 ? 1.6 : .5); doc.line(x0, y0 + f * 10, x0 + 32, y0 + f * 10); }
      font('normal', 6);
      if (base > 1) put(base + 'ª', x - 3, y0 + 7);
      if (g.bar) { doc.setLineWidth(4); doc.setLineCap('round'); const by = y0 + (g.lo - base) * 10 + 5; doc.line(x0 + g.bar[0] * sx, by, x0 + g.bar[1] * sx, by); doc.setLineCap('butt'); }
      g.f.forEach((f, s) => { if (f > 0) doc.circle(x0 + s * sx, y0 + (f - base) * 10 + 5, 2.5, 'F'); else put(f ? 'x' : 'o', x0 + s * sx - 1.6, y0 - 2.5); });
    });
    y += 68; doc.setLineWidth(.5); doc.line(M, y, W - M, y); y += 8;
  }
  const n = m.cols, gap = 26, cw = (W - 2 * M - gap * (n - 1)) / n, fs = n > 1 ? 9.5 : 11.5, lh = fs * 1.25;
  let top = y + 10, col = 0, x0 = M; y = top;
  const room = h => {
    if (y + h <= H - M) return;
    if (++col >= n) { doc.addPage(); col = 0; top = M + 10; }
    x0 = M + col * (cw + gap); y = top;
  };
  for (const b of m.blocks) {
    if (b.k === 'blank') { if (y > top) y += fs * .7; }
    else if (b.k === 'sec') { if (!b.t) continue; room(lh * 5); if (y > top) y += 4; font('bold', fs * .9); put(b.t, x0, y); y += lh * 1.2; }
    else if (b.k === 'note') { room(lh); font('italic', fs * .9, [90, 90, 90]); for (const l of doc.splitTextToSize(clean(b.t), cw)) { room(lh); doc.text(l, x0, y); y += lh; } }
    else if (b.k === 'tab') { room(lh); font('mono', 9); const z = Math.min(9, 9 * cw / Math.max(1, wid(b.t))); doc.setFontSize(z); put(b.t, x0, y); y += z * 1.25; }
    else if (b.k === 'grid') {
      let x = x0; room(lh);
      if (b.t.some(t => /^:?\|/.test(t))) {
        const bars = m.bars(b.t), bw = cw / Math.max(4, bars.length);
        bars.forEach((bar, i) => { x = x0 + i * bw; font('normal', fs, [90, 90, 90]); put('|', x, y); x += 6; const full = bar.reduce((a, t) => { font('bold', fs); return a + wid(t.s) + 5; }, 0), z = Math.min(fs, fs * (bw - 8) / full); for (const t of bar) { font(t.c ? 'bold' : 'normal', z, t.c ? RED : [90, 90, 90]); put(t.s, x, y); x += wid(t.s) + z * .45; } });
        font('normal', fs, [90, 90, 90]); put('|', x0 + bars.length * bw - 3, y); y += lh * 1.35; continue;
      }
      for (const t of b.t) { const c = Theory.chord(t); font(c ? 'bold' : 'normal', fs, c ? RED : [90, 90, 90]); const s = c ? m.show(t) : t, w = wid(s); if (x + w > x0 + cw && x > x0) { y += lh; room(lh); x = x0; } put(s, x, y); x += w + fs * .7; }
      y += lh * 1.15;
    } else {
      const line = m.slim(b.p), words = spaced(line, c => { font('bold', fs); return wid(m.show(c)) + 4; }, t => { font('normal', fs); return wid(t); }), has = line.some(p => p.c), h = has ? lh * 2 : lh; let x = x0; room(h);
      for (const w of words) {
        const ps = w.map(p => ({ c: p.c ? m.show(p.c) : '', t: p.t, w: p.w + p.pad }));
        const tw = ps.reduce((a, p) => a + p.w, 0);
        if (x > x0 && x + tw - fs * .28 > x0 + cw) { y += h + 1; room(h); x = x0; }
        for (const p of ps) { if (p.c) { font('bold', fs, RED); put(p.c, x, y); } font('normal', fs); if (p.t.trim()) put(p.t, x, y + (has ? lh * .95 : 0)); x += p.w; }
      }
      y += h + 3;
    }
  }
  const N = doc.getNumberOfPages(); for (let i = 1; i <= N && N > 1; i++) { doc.setPage(i); font('normal', 8, [90, 90, 90]); put(m.title + '  ' + i + '/' + N, M, H - 22); }
  return doc.output('blob');
}
// Agrupa sílabas da mesma palavra para que a quebra de linha nunca parta uma palavra.
function wordsOf(ps) {
  const out = []; let w = [];
  for (const p of ps) (p.t.match(/\S*\s+|\S+$/g) || ['']).forEach((t, i) => { w.push({ c: i ? '' : p.c, n: p.n, t }); if (/\s$/.test(t)) { out.push(w); w = []; } });
  if (w.some(p => p.c || p.t)) out.push(w);
  return out;
}
// O acorde pode avançar sobre a letra seguinte; só abre espaço se for esbarrar no próximo acorde.
function spaced(ps, chordW, textW) {
  const words = wordsOf(ps), all = words.flat(); let need = 0, last = null;
  for (const p of all) {
    if (p.c && last) { if (need > 0) last.pad = need; need = 0; }
    if (p.c) need = chordW(p.c);
    p.w = textW(p.t); need -= p.w; p.pad = 0; last = p;
  }
  if (last && need > 0) last.pad = need;
  return words;
}
