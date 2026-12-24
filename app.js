{
const T = Theory, $ = id => document.getElementById(id), root = document.body;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const EX = [
  { id: 'ex-1', title: 'Maré mansa', artist: 'Exemplo original', key: 'D', tempo: '72', time: '2/4', body: `[Introdução]
| D7M | B7(b9) | Em7 | A7(13) |

[Estrofe]
[D7M]Maré mansa [B7(b9)]vem dizer
[Em7]Que o silêncio [A7(13)]sabe esperar
[D7M]Quem tem pressa [Am7]vai per[D7(9)]der
[G7M]A canção que [Gm6]mora no mar

[Refrão]
[F#m7]Deixa o barco [B7]ir sozinho
[Em7]Deixa a tarde [A7]se deitar
[Am7]Todo vento [D7(9)]tem caminho
[G7M]Todo canto [A7(13)]quer vol[D6/9]tar` },
  { id: 'ex-2', title: 'Ó abre alas', artist: 'Chiquinha Gonzaga', key: 'G', tempo: '112', time: '2/4', body: `[Marcha]
[G]Ó abre a[D7]las
Que eu quero pas[G]sar
[G]Ó abre a[D7]las
Que eu quero pas[G]sar
[G7]Eu sou da [C]Lira
Não posso ne[G]gar
[E7]Eu sou da [Am]Lira
[D7]Não posso ne[G]gar

{c: Harmonização simples, para estudo}` },
  { id: 'ex-3', title: 'Luar do sertão', artist: 'Catulo da Paixão Cearense', key: 'C', tempo: '84', time: '2/4', body: `[Refrão]
C                 G7
Não há, ó gente, ó não
                  C
Luar como este do sertão
C                 G7
Não há, ó gente, ó não
                  C
Luar como este do sertão

{c: Harmonização simples, para estudo}` }
];
const KEY = 'cifrario.v1', PREF = 'cifrario.pref';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
let store = load(KEY, { songs: {}, gone: {} }), pref = { fs: 18, inst: 'violao', cols: false, speed: 22, cur: 'ex-1', deg: '', lv: 'adv', ...load(PREF, {}) };
let coll = null, view = {}, S, blocks, dl = null, editing = false;

const fresh = o => ({ title: '', artist: '', key: 'C', to: '', capo: 0, tempo: '', time: '4/4', body: '', vo: {}, an: '', link: '', src: '', ...o });
const get = id => store.songs[id] || EX.find(e => e.id === id);
const say = (msg, act, fn) => {
  const t = $('toast'); t.textContent = msg; if (act) { const b = document.createElement('button'); b.textContent = act; b.onclick = () => { t.className = ''; fn(); }; t.append(b); }
  t.className = 'on'; clearTimeout(say.t); say.t = setTimeout(() => t.className = '', act ? 8000 : 3500);
};

// Gravação: primeiro neste navegador, depois na conta.
const timers = {}, chain = {};
let localOK = true;
function state() { $('status').textContent = !localOK && !coll ? 'Sem gravação' : !coll ? 'Salvo neste navegador' : Object.values(store.songs).some(s => s.dirty) || Object.keys(store.gone).length ? 'Salvando' : 'Salvo'; }
function push(id) {
  if (!coll) return state();
  chain[id] = (chain[id] || Promise.resolve()).then(async () => {
    const s = store.songs[id];
    try {
      if (s && s.dirty) { const { dirty, ...d } = s, at = s.at; d.vo = JSON.stringify(s.vo || {}); await coll.doc(id).set(JSON.parse(JSON.stringify(d))); if (store.songs[id]?.at === at) delete store.songs[id].dirty; }
      else if (!s && store.gone[id]) { await coll.doc(id).delete(); delete store.gone[id]; }
      localOK = keep(KEY, store); state();
    } catch { $('status').textContent = 'Não salvo na conta'; clearTimeout(timers[id]); timers[id] = setTimeout(() => push(id), 15000); }
  });
}
function save(patch) {
  if (S.id.startsWith('ex-')) S = { ...S, id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
  Object.assign(S, patch, { at: Date.now(), dirty: true });
  store.songs[S.id] = S; if (pref.cur !== S.id) { pref.cur = S.id; keep(PREF, pref); }
  localOK = keep(KEY, store); state(); list();
  const id = S.id; clearTimeout(timers[id]); timers[id] = setTimeout(() => push(id), 900);
}
(async () => {
  const c = window.claude; if (!c?.use) return;
  c.use('downloads').then(d => { dl = d; document.querySelectorAll('.dl').forEach(b => b.hidden = !d); });
  const [db, user] = await Promise.all([c.use('db'), c.use('user')]), id = db && user && await user.id(); if (!id) return;
  const q = db.collection('data/users/' + id);
  q.onSnapshot(snap => {
    const old = S.id, was = S.at, seen = new Set();
    for (const d of snap.docs) { seen.add(d.id); const r = d.data(), l = store.songs[d.id]; if (!store.gone[d.id] && (!l || (!l.dirty && l.at !== r.at) || (l.dirty && r.at > l.at))) store.songs[d.id] = { ...fresh(JSON.parse(JSON.stringify(r))), vo: typeof r.vo === 'string' ? JSON.parse(r.vo) : {}, id: d.id }; }
    if (!snap.metadata.fromCache) {
      for (const k in store.songs) if (!seen.has(k) && !store.songs[k].dirty) delete store.songs[k];
      if (!coll) { coll = q; for (const k of [...Object.keys(store.songs).filter(k => store.songs[k].dirty), ...Object.keys(store.gone)]) push(k); }
    }
    keep(KEY, store); state(); list();
    const n = store.songs[old]; if (!old.startsWith('ex-') && !n) open(EX[0].id); else if (n && n.at !== was) open(old); else if (n) S = n;
  }, () => { coll = null; state(); });
})();

// Biblioteca
const flat = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function list() {
  const q = flat($('q').value), hit = s => flat(s.title + ' ' + s.artist).includes(q);
  const mine = Object.values(store.songs).filter(hit).sort((a, b) => (a.title || 'Sem título').localeCompare(b.title || 'Sem título', 'pt')), ex = EX.filter(hit);
  const row = s => `<div class="item${s.id === S.id ? ' on' : ''}"><button class="o" data-o="${esc(s.id)}">${esc(s.title || 'Sem título')}<small>${esc([s.artist, s.to || s.key].filter(Boolean).join(', '))}</small></button>${s.id.startsWith('ex-') ? '' : `<button class="d" data-d="${esc(s.id)}" aria-label="Excluir ${esc(s.title || 'Sem título')}">Excluir</button>`}</div>`;
  $('list').innerHTML = (mine.length ? '<h2>Minhas músicas</h2>' + mine.map(row).join('') : q ? '' : '<p>Suas cifras aparecem aqui. Editar um exemplo cria uma cópia sua.</p>') + (ex.length ? '<h2>Exemplos</h2>' + ex.map(row).join('') : '') + (q && !mine.length && !ex.length ? '<p>Nenhuma música encontrada.</p>' : '');
}
$('list').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.o) { open(b.dataset.o); root.classList.remove('libopen'); $('menu').ariaExpanded = 'false'; }
  else {
    const id = b.dataset.d, s = store.songs[id]; delete store.songs[id]; store.gone[id] = 1; keep(KEY, store); push(id);
    if (S.id === id) open(EX[0].id); else list();
    say('“' + (s.title || 'Sem título') + '” excluída', 'Desfazer', () => { delete store.gone[id]; S = s; save({}); open(id); });
  }
};
$('q').oninput = list;
$('menu').onclick = () => { $('menu').ariaExpanded = String(root.classList.toggle('libopen')); };
$('new').onclick = () => { S = fresh({ id: 'ex-' }); save({}); open(S.id); mode(true); root.classList.remove('libopen'); $('f-title').focus(); };
$('file').onchange = async e => {
  let n = 0;
  for (const f of e.target.files) {
    if (f.size > 500000) continue;
    const buf = await f.arrayBuffer(); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('windows-1252').decode(buf); }
    const r = T.readFile(t.replace(/^\ufeff/, '')); if (/\x00/.test(t)) continue;
    S = fresh({ id: 'ex-', title: r.title || f.name.replace(/\.\w+$/, ''), artist: r.artist || '', key: r.key || T.guess(T.parse(r.body)), capo: Math.min(11, parseInt(r.capo) || 0), tempo: String(parseInt(r.tempo) || ''), time: r.time || '4/4', body: r.body }); save({}); n++;
  }
  e.target.value = ''; open(S.id); say(n ? n + (n > 1 ? ' cifras importadas' : ' cifra importada') : 'Não consegui ler: use arquivos de texto ou ChordPro');
};

// Editor
const opts = (a, v) => a.map(k => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(k)}</option>`).join('');
$('f-key').innerHTML = `<optgroup label="Maior">${opts(T.KEYS.maj)}</optgroup><optgroup label="Menor">${opts(T.KEYS.min)}</optgroup>`;
$('capo').innerHTML = Array.from({ length: 12 }, (_, i) => `<option value="${i}">${i ? i + 'ª casa' : 'Sem'}</option>`).join('');
$('inst').innerHTML = Object.entries(T.INST).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('') + '<option value="">Ocultar</option>';
function open(id) {
  const s = get(id) || EX[0]; S = store.songs[s.id] || fresh({ ...s }); if (pref.cur !== S.id) stop(); pref.cur = S.id; keep(PREF, pref); S.body = T.tidy(S.body);
  for (const k of ['title', 'artist', 'key', 'tempo', 'time', 'body']) { const f = $('f-' + k), v = S[k]; if (k === 'time' && ![...f.options].some(o => o.value === v)) f.add(new Option(v, v)); if (f.value !== v) f.value = v; }
  $('page').scrollTop = 0; pal(); list(); draw(); document.dispatchEvent(new Event('song'));
}
function pal() {
  $('pal').innerHTML = T.field(S.key).map(c => `<button data-i="[${c}]">${c}</button>`).join('') + ['Introdução', 'Estrofe', 'Refrão', 'Ponte', 'Final'].map(s => `<button class="s" data-i="\n[${s}]\n">${s}</button>`).join('');
}
$('f-body').addEventListener('change', e => { const b = T.tidy(e.target.value); if (b !== e.target.value) { e.target.value = b; save({ body: b }); draw(); } });
$('pal').onmousedown = e => e.preventDefault();
$('pal').onclick = e => { const b = e.target.closest('button'); if (b) insert(b.dataset.i); };
function insert(t) {
  const f = $('f-body'); f.focus();
  if (t[0] === '\n' && (f.selectionStart === 0 || f.value[f.selectionStart - 1] === '\n')) t = t.slice(1);
  if (!document.execCommand('insertText', false, t)) { f.setRangeText(t, f.selectionStart, f.selectionEnd, 'end'); f.dispatchEvent(new Event('input')); }
}
for (const k of ['title', 'artist', 'tempo', 'time', 'body']) $('f-' + k).addEventListener('input', e => { save({ [k]: e.target.value }); draw(); });
const setKey = k => { save({ key: k, to: '' }); $('f-key').value = k; pal(); draw(); };
$('f-key').onchange = e => setKey(e.target.value);
$('guess').onclick = () => { if (!T.chords(blocks).length) return say('Escreva alguns acordes primeiro'); const k = T.guess(blocks); setKey(k); say('Tom provável: ' + k); };
function mode(e) { editing = e; stop(); root.classList.toggle('editing', e); $('v-editar').ariaPressed = String(e); $('v-cifra').ariaPressed = String(!e); }
$('v-editar').onclick = () => mode(true); $('v-cifra').onclick = () => mode(false);

// Folha
const target = () => S.to || S.key;
const shape = () => S.capo ? T.keyShift(target(), -S.capo) : target();
const conv = c => T.move(T.level(c, pref.lv), S.key, shape());
const show = c => T.chord(c) ? pref.deg ? T.degree(T.level(c, pref.lv), S.key) : conv(c) : c;
const info = () => [`Tom: ${target()}`, S.capo && `capo na ${S.capo}ª casa, formas de ${shape()}`, S.tempo && `${S.tempo} bpm`, S.time].filter(Boolean).join(' · ');
const pick = c => { const v = T.voicings(c, pref.inst); return v.length ? v[(S.vo?.[pref.inst + ' ' + c] || 0) % v.length] : null; };
let nth = 0;
const cb = (c, n) => { const ok = T.chord(c); return `<b class="${ok ? 'c' : 'bad'}"${ok ? ` data-n="${n ?? nth++}" data-c="${esc(conv(c))}"` : ''}><em>${esc(show(c))}</em></b>`; };
const cx = document.createElement('canvas').getContext('2d');
const meas = (w, s) => { cx.font = `${w} ${pref.fs}px Archivo, "Helvetica Neue", Arial, sans-serif`; return cx.measureText(s).width; };
// Separa a grade em compassos; no nível simplificado, junta acordes que ficaram iguais.
function bars(t) {
  const out = []; let bar = null;
  for (const s of t) {
    if (/^:?\|/.test(s)) { if (bar && bar.length) out.push(bar); bar = []; if (/:/.test(s)) (s[0] === ':' ? out[out.length - 1] || bar : bar).push({ s: s[0] === ':' ? ':|' : '|:' }); continue; }
    bar ||= []; const c = !!T.chord(s), v = show(s), n = c ? nth++ : 0, prev = bar.filter(x => x.c).pop();
    if (c && prev && prev.s === v) continue; bar.push({ s: v, c, raw: s, n });
  }
  if (bar?.length) out.push(bar);
  return out.map(b => b.filter(x => x.c).length === 1 && b.every(x => x.c || x.s === '/') ? b.filter(x => x.c) : b);
}
// Nos níveis simplificados, não repete um acorde que ficou igual ao anterior no mesmo verso.
const slim = p => { let last = ''; return p.map(x => { if (!T.chord(x.c)) return x; const v = show(x.c), same = pref.lv !== 'adv' && v === last; last = v; const n = nth++; return same ? { c: '', t: x.t } : { ...x, n }; }); };
function lineHTML(p) {
  p = slim(p); return `<p class="ln${p.some(x => x.c) ? '' : ' nc'}">` + spaced(p, c => meas(700, show(c)) + pref.fs * .4, t => meas(400, t)).map(w => '<span class="w">' + w.map(x => `<span class="p"${x.pad ? ` style="padding-inline-end:${x.pad.toFixed(1)}px"` : ''}>${x.c ? cb(x.c, x.n) : '<b></b>'}<span>${esc(x.t) || ' '}</span></span>`).join('') + '</span>').join('<wbr>') + '</p>';
}
function draw() {
  blocks = T.parse(S.body); nth = 0; for (const b of ['bas', 'int', 'adv']) $('lv-' + b).ariaPressed = String(pref.lv === b);
  $('to').innerHTML = opts(T.KEYS[T.isMinor(S.key) ? 'min' : 'maj'], target()); $('capo').value = S.capo; $('deg').value = pref.deg; $('inst').value = pref.inst;
  $('cols').ariaPressed = String(pref.cols); $('speed').value = pref.speed; $('bpm').textContent = S.tempo ? S.tempo + ' bpm' : 'Metrônomo';
  let h = '', openS = false; const start = t => { if (openS) h += '</section>'; h += `<section class="sec${/refr[aã]o|chorus/i.test(t) ? ' cho' : ''}">${t ? `<h2>${esc(t)}</h2>` : ''}`; openS = true; };
  blocks.forEach((b, i) => {
    if (b.k === 'sec') return start(b.t);
    if (b.k === 'blank') { const n = blocks.slice(i).find(x => x.k !== 'blank'); if (openS && n && n.k !== 'sec') h += '<div class="gap"></div>'; return; }
    if (!openS) start('');
    h += b.k === 'line' ? lineHTML(b.p) : b.k === 'grid' && b.t.some(t => /^:?\|/.test(t)) ? '<div class="bars">' + bars(b.t).map(z => '<p>' + z.map(x => x.c ? cb(x.raw, x.n) : `<i>${esc(x.s)}</i>`).join(' ') + '</p>').join('') + '</div>' : b.k === 'grid' ? '<p class="gr">' + b.t.map(t => T.chord(t) ? cb(t) : `<i>${esc(t)}</i>`).join('') + '</p>' : b.k === 'tab' ? `<pre class="tab">${esc(b.t)}</pre>` : `<p class="nt">${esc(b.t)}</p>`;
  });
  if (openS) h += '</section>';
  const cs = pref.inst ? [...new Set(T.chords(blocks).map(conv))] : [];
  const sh = $('sheet'); sh.style.setProperty('--fs', pref.fs + 'px'); sh.classList.toggle('c2', pref.cols);
  sh.innerHTML = `<h1>${esc(S.title || 'Sem título')}</h1>${S.artist ? `<p class="by">${esc(S.artist)}</p>` : ''}<p class="info">${esc(info())}</p>` +
    (cs.length ? `<div class="dgs">${cs.map(dia).join('')}</div><p class="hint">${pref.inst === 'teclado' ? 'Toque num acorde para ouvir.' : 'Toque num diagrama para trocar a posição; toque num acorde da letra para ouvir.'}</p>` : '') +
    `<div class="body">${h || '<p class="nt">Folha em branco. Abra Editar para escrever ou colar a cifra.</p>'}</div>`;
  document.dispatchEvent(new Event('drawn'));
  const bad = T.unknown(blocks); $('warn').textContent = bad.length ? 'Acordes não reconhecidos: ' + bad.slice(0, 8).join(', ') + '. Eles não serão transpostos.' : '';
}
function dia(c) {
  let g = '', lab = '';
  if (pref.inst === 'teclado') {
    const r = T.note(T.chord(c).root).pc, on = T.tones(T.chord(c).suf).map(i => r + i), wh = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23], bl = [1, 3, 6, 8, 10, 13, 15, 18, 20, 22];
    g = '<svg width="128" height="52" viewBox="0 0 128 52">' + wh.map((n, i) => `<rect x="${1 + i * 9}" y="1" width="9" height="50" fill="${on.includes(n) ? 'var(--red)' : '#fff'}" stroke="#111"/>`).join('') + bl.map(n => { const i = wh.filter(w => w < n).length; return `<rect x="${1 + i * 9 - 3}" y="1" width="6" height="30" fill="${on.includes(n) ? 'var(--red)' : '#111'}" stroke="#111"/>`; }).join('') + '</svg>';
    lab = T.chord(c).bass ? 'baixo em ' + T.chord(c).bass : '';
  } else {
    const v = pick(c); if (!v) return `<span class="dg">${esc(c)}<small>sem posição</small></span>`;
    const n = v.f.length, sx = 50 / (n - 1), base = v.hi <= 4 ? 1 : v.lo, X = i => 16 + i * sx, Y = f => 14 + (f - base) * 15 + 7.5;
    g = `<svg width="64" height="66" viewBox="0 0 78 80" stroke="currentColor" fill="currentColor">` + v.f.map((_, i) => `<path d="M${X(i)} 14v60"/>`).join('') + [0, 1, 2, 3, 4].map(f => `<path d="M16 ${14 + f * 15}h50" stroke-width="${!f && base === 1 ? 4 : 1}"/>`).join('') +
      (v.bar ? `<path d="M${X(v.bar[0])} ${Y(v.lo)}H${X(v.bar[1])}" stroke-width="9" stroke-linecap="round"/>` : '') +
      v.f.map((f, i) => f > 0 ? `<circle cx="${X(i)}" cy="${Y(f)}" r="4.5" stroke="none"/>` : f ? `<path d="M${X(i) - 3} 3l6 6m0-6l-6 6" fill="none"/>` : `<circle cx="${X(i)}" cy="6" r="3" fill="none"/>`).join('') + (base > 1 ? `<text x="0" y="26" font-size="12" stroke="none">${base}ª</text>` : '') + '</svg>';
  }
  return `<button class="dg" data-g="${esc(c)}">${esc(c)}${g}${lab ? `<small>${esc(lab)}</small>` : ''}</button>`;
}
$('sheet').onclick = e => {
  const g = e.target.closest('[data-g]'), c = e.target.closest('[data-c]');
  if (c && window.Listen?.seek(+c.dataset.n)) return;
  if (c) return strum(c.dataset.c); if (!g) return;
  const n = g.dataset.g;
  if (pref.inst !== 'teclado') { const k = pref.inst + ' ' + n, len = T.voicings(n, pref.inst).length; save({ vo: { ...S.vo, [k]: ((S.vo?.[k] || 0) + 1) % len } }); draw(); document.querySelector(`[data-g="${CSS.escape(n)}"]`)?.focus(); }
  strum(n);
};
const setTo = k => { save({ to: k === S.key ? '' : k }); draw(); };
$('to').onchange = e => setTo(e.target.value);
$('up').onclick = () => setTo(T.keyShift(target(), 1)); $('dn').onclick = () => setTo(T.keyShift(target(), -1));
$('capo').onchange = e => { save({ capo: +e.target.value }); draw(); };
const setP = o => { Object.assign(pref, o); keep(PREF, pref); draw(); };
for (const b of ['bas', 'int', 'adv']) $('lv-' + b).onclick = () => setP({ lv: b });
$('deg').onchange = e => setP({ deg: e.target.value }); $('inst').onchange = e => setP({ inst: e.target.value });
$('sm').onclick = () => setP({ fs: Math.max(13, pref.fs - 2) }); $('lg').onclick = () => setP({ fs: Math.min(40, pref.fs + 2) });
$('cols').onclick = () => setP({ cols: !pref.cols });

// Som, metrônomo e rolagem
let ac; const audio = () => { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); return ac; };
function strum(c) {
  const a = audio(), inst = pref.inst || 'violao', v = inst === 'teclado' ? null : (pref.inst ? pick(c) : T.voicings(c, inst)[0]);
  T.midi(c, inst, v).forEach((m, i) => {
    const t = a.currentTime + .02 + i * (v ? .035 : 0), o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain();
    o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((m - 69) / 12); f.type = 'lowpass'; f.frequency.setValueAtTime(3500, t); f.frequency.exponentialRampToValueAtTime(500, t + 1);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + 1.9); o.connect(f).connect(g).connect(a.destination); o.start(t); o.stop(t + 2);
  });
}
let mt = 0, next = 0, beat = 0;
$('met').onclick = () => {
  if (mt) return metOff();
  if (!S.tempo) { save({ tempo: '90' }); $('f-tempo').value = '90'; draw(); }
  const a = audio(); next = a.currentTime + .08; beat = 0; $('met').ariaPressed = 'true';
  mt = setInterval(() => {
    const [n, d] = S.time.split('/').map(Number), comp = d === 8, bpm = Math.min(300, Math.max(30, parseFloat(S.tempo) || 90)), top = comp ? n / 3 : n;
    if (next < a.currentTime) next = a.currentTime + .02;
    while (next < a.currentTime + .12) {
      const one = beat % top === 0, o = a.createOscillator(), g = a.createGain(); o.frequency.value = one ? 1500 : 1000;
      g.gain.setValueAtTime(.25, next); g.gain.exponentialRampToValueAtTime(.001, next + .05); o.connect(g).connect(a.destination); o.start(next); o.stop(next + .06);
      setTimeout(() => { if (!mt) return; $('beat').className = one ? 'b' : 'a'; setTimeout(() => $('beat').className = '', 90); }, (next - a.currentTime) * 1000);
      next += 60 / bpm; beat++;
    }
  }, 25);
};
function metOff() { clearInterval(mt); mt = 0; $('met').ariaPressed = 'false'; $('beat').className = ''; }
let rolling = false, wake = null;
function stop() { rolling = false; $('roll').ariaPressed = 'false'; $('roll').textContent = 'Rolar'; metOff(); wake?.release?.().catch(() => {}); wake = null; }
$('roll').onclick = () => {
  if (rolling) { rolling = false; $('roll').ariaPressed = 'false'; $('roll').textContent = 'Rolar'; wake?.release?.().catch(() => {}); wake = null; return; }
  rolling = true; $('roll').ariaPressed = 'true'; $('roll').textContent = 'Pausar'; const p = $('page'); let pos = p.scrollTop, last = performance.now();
  navigator.wakeLock?.request('screen').then(w => rolling ? wake = w : w.release()).catch(() => {});
  if (pos + p.clientHeight >= p.scrollHeight - 2) pos = p.scrollTop = 0;
  requestAnimationFrame(function f(t) {
    if (!rolling) return; if (Math.abs(p.scrollTop - pos) > 3) pos = p.scrollTop;
    pos += Math.min(100, Math.max(0, t - last)) / 1000 * pref.speed; last = t; p.scrollTop = pos;
    if (pos + p.clientHeight >= p.scrollHeight) return $('roll').click(); requestAnimationFrame(f);
  });
};
$('speed').oninput = e => { pref.speed = +e.target.value; keep(PREF, pref); };
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : $('view').requestFullscreen()).catch(() => say('Tela cheia indisponível aqui'));
document.onfullscreenchange = () => $('full').textContent = document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia';
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { $('exp').open = false; root.classList.remove('libopen'); }
  if (e.target.closest('input,textarea,select,button,summary') || e.ctrlKey || e.metaKey || editing) return;
  if (e.key === ' ') { e.preventDefault(); $('roll').click(); } else if (e.key === '+' || e.key === '=') $('up').click(); else if (e.key === '-') $('dn').click();
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('#exp')) $('exp').open = false; });

// Exportação
const chordpro = () => [['title', S.title], ['artist', S.artist], ['key', shape()], ['capo', S.capo || ''], ['tempo', S.tempo], ['time', S.time]].filter(x => x[1]).map(x => `{${x[0]}: ${x[1]}}`).join('\n') + '\n\n' + T.moveBody(S.body, S.key, shape(), pref.lv);
function plain() {
  return [S.title, S.artist, info(), ''].concat(blocks.flatMap(b => {
    if (b.k === 'blank') return ['']; if (b.k === 'sec') return b.t ? ['[' + b.t + ']'] : []; if (b.k === 'grid') return [b.t.some(t => /^:?\|/.test(t)) ? '| ' + bars(b.t).map(z => z.map(x => x.s).join(' ')).join(' | ') + ' |' : b.t.map(show).join(' ')]; if (b.k !== 'line') return [b.t];
    let c = '', l = ''; for (const p of slim(b.p)) { if (p.c) { const n = Math.max(l.length, c.length ? c.length + 1 : 0); l = l.padEnd(n, /\S$/.test(l) && /^\S/.test(p.t) ? '-' : ' '); c = c.padEnd(n) + show(p.c); } l += p.t; }
    return [c, l].filter(x => x.trim());
  })).join('\n');
}
$('exp').onclick = async e => {
  const x = e.target.dataset?.x; if (!x) return; $('exp').open = false;
  const name = (S.title || 'cifra').replace(/[\\/:*?"<>|]/g, '') + ' - ' + target();
  try {
    if (x === 'copy' || x === 'copycho') { await navigator.clipboard.writeText(x === 'copy' ? plain() : chordpro()); return say('Copiado'); }
    if (!dl && !window.claude) dl = { save: f => new Promise(ok => { const r = new FileReader(); r.onload = () => { const a = document.createElement('a'); a.href = r.result; a.download = f.filename; document.body.append(a); a.click(); a.remove(); ok(); }; r.readAsDataURL(f.data instanceof Blob ? f.data : new Blob([f.data], { type: 'text/plain' })); }) };
    if (!dl) return say('Baixar arquivos não está disponível nesta janela');
    if (x === 'cho') await dl.save({ filename: name + '.txt', data: chordpro() });
    else { if (!window.jspdf) return say('O gerador de PDF não carregou. Recarregue a página.'); await dl.save({ filename: name + '.pdf', data: pdf() }); }
    say('Arquivo pronto');
  } catch (err) { if (err?.code !== 'declined') say(x.startsWith('copy') ? 'Não foi possível copiar' : 'Não foi possível baixar o arquivo'); }
};
function pdf() {
  const dgs = pref.inst && pref.inst !== 'teclado' ? [...new Set(T.chords(blocks).map(conv))].map(c => ({ name: c, v: pick(c) })).filter(d => d.v) : [];
  return makePDF({ bars, slim, title: S.title || 'Sem título', artist: S.artist, info: info() + ' · ' + { bas: 'básico', int: 'intermediário', adv: 'avançado' }[pref.lv], dgs, blocks, show, cols: pref.cols ? 2 : 1 });
}
window.__pdf = pdf;
window.App = { song: () => S, blocks: () => blocks, save, draw, open, mode, say, create: o => { S = fresh({ id: 'ex-', ...o }); save({}); open(S.id); } };
document.fonts?.ready.then(() => S && draw());

function boot(d) { S = fresh({ id: 'ex-1' }); open(d?.cur || pref.cur); mode(!!d?.editing); if (d?.top) $('page').scrollTop = d.top; if (d?.ask) window.Listen?.restore(d.ask); localOK = keep(PREF, pref); state(); }
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ cur: S.id, editing, ask: window.Listen?.state(), top: $('page').scrollTop }));
S = fresh({ id: 'ex-1' }); hot?.ready ? hot.ready(boot) : boot(hot?.data);
}
