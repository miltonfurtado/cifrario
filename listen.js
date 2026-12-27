// Pedir uma cifra: busca no Spotify, áudio de arquivo ou microfone, análise e player sincronizado.
{
const $ = id => document.getElementById(id), T = Theory, dlg = $('ask'), SR = 16000;
const clock = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
let mcp = null, pick = null, found = [], rec = null, job = 0;
const media = {}, pcm = {}; // só nesta visita: o áudio nunca é enviado nem gravado
const an = () => { const s = App.song(); try { return s.an ? JSON.parse(s.an) : null; } catch { return null; } };

// Busca
window.claude?.use?.('mcp').then(m => { mcp = m; });
const entities = r => { if (r?.payload?.entities) return r.payload.entities; for (const c of r?.result?.content || r?.content || []) try { const j = JSON.parse(c.text); if (j.entities) return j.entities; } catch { } return []; };
$('ask-f').onsubmit = async e => {
  e.preventDefault(); const q = $('ask-q').value.trim(); if (!q) return; $('ask-m').textContent = ''; found = []; choose(null);
  $('ask-ly').href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
  if (/^https?:\/\/(\w+\.)*(youtube\.com|youtu\.be)\//i.test(q)) { $('ask-ly').href = q; $('ask-ly').textContent = 'Abrir este vídeo no YouTube'; choose({ title: '', artist: '', link: q }); $('ask-m').textContent = 'O YouTube não libera o som para análise direta. Abra o vídeo e use o microfone, ou envie o arquivo.'; return; }
  $('ask-ly').textContent = 'Procurar no YouTube'; choose({ title: q, artist: '', link: '' });
  if (!mcp && !window.claude) try { // fora do claude.ai, a base de letras também identifica a música
    $('ask-m').textContent = 'Buscando'; found = (await Find.search(q)).map(r => ({ title: String(r.trackName || ''), artist: String(r.artistName || ''), link: '', dur: 0, bpm: 0, play: '', show: +r.duration || 0 })); $('ask-m').textContent = found.length ? '' : 'Nada encontrado. Você pode seguir com “' + q + '”.'; choose(found[0] || pick); return;
  } catch { }
  if (!mcp) { $('ask-m').textContent = 'A busca do Spotify não está disponível aqui. Você pode seguir com “' + q + '”.'; return; }
  $('ask-m').textContent = 'Buscando no Spotify';
  try {
    const id = /open\.spotify\.com\/(?:intl-\w+\/)?track\/(\w+)/.exec(q), r = id ? await mcp.callTool('Spotify', 'get_entity', { uris: ['spotify:track:' + id[1]], language: 'pt-BR' }) : await mcp.callTool('Spotify', 'search', { prompt: q, language: 'pt-BR', limit: 8 });
    found = entities(r).filter(x => /^spotify:track:/.test(x.uri)).slice(0, 6).map(x => ({ title: String(x.name || ''), artist: (x.creators || []).map(c => c.name).join(', '), link: /^https:\/\/open\.spotify\.com\//.test(x.url) ? x.url.split('?')[0] : '', dur: (+x.playback?.duration_ms || 0) / 1000, bpm: +x.bpm || 0, play: x.playback?.play_uri || '' }));
    $('ask-m').textContent = found.length ? '' : 'Nada encontrado no Spotify. Você pode seguir com “' + q + '”.'; if (found[0]) choose(found[0]);
  } catch (err) { $('ask-m').textContent = /connect|auth|grant/.test(err?.code || '') ? 'Conecte o Spotify à sua conta do Claude para buscar aqui. Você pode seguir com “' + q + '”.' : 'A busca do Spotify falhou. Você pode seguir com “' + q + '”.'; }
};
function choose(p) {
  pick = p; const r = $('ask-r'); r.textContent = '';
  found.forEach(f => { const b = document.createElement('button'), s = document.createElement('span'), a = document.createElement('small'), d = document.createElement('em'); b.type = 'button'; b.className = 'res'; b.ariaPressed = String(f === p); s.textContent = f.title; a.textContent = f.artist; s.append(a); d.textContent = f.dur || f.show ? clock(f.dur || f.show) : ''; b.append(s, d); b.onclick = () => choose(f); r.append(b); });
  $('ask-c').textContent = p?.title ? 'De onde vem o áudio de “' + p.title + '”?' : 'Escolha o áudio que será analisado';
  $('ask-ls').hidden = !/spotify/.test(p?.link || ''); if (p?.link) $('ask-ls').href = p.link; $('ask-sp').hidden = !(p?.play && mcp);
  if (p && found.includes(p)) $('ask-ly').href = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(p.title + ' ' + p.artist);
}
const panel = w => { $('ask-s').hidden = $('ask-f').hidden = $('ask-r').hidden = w; $('ask-w').hidden = !w; };
function show() { panel(false); if (!dlg.open) dlg.showModal(); document.body.classList.remove('libopen'); }
$('ask-open').onclick = $('ask-top').onclick = () => { found = []; $('ask-q').value = ''; $('ask-m').textContent = ''; choose(null); show(); $('ask-q').focus(); };
$('ask-x').onclick = () => dlg.close();
dlg.onclose = () => { job++; if (rec) { rec.end(); rec = null; } };

// Análise
const busy = (t, d, p) => { $('ask-wt').textContent = t; $('ask-wd').textContent = d; $('ask-b').style.width = p * 100 + '%'; };
// Rede de acordes (3 MB) e o motor que a executa, guardados no navegador depois da primeira vez.
let acn = null; const chordNet = () => acn ||= (async () => { if (location.protocol === 'file:') throw Error('local'); const [w, a] = await Promise.all([part('model/ort.bin', () => { }), part('model/ac.bin', () => { })]); return { wasm: await unzip(w), ac: await unzip(a), base: new URL('./', location.href).href }; })().catch(e => { acn = null; throw e; });
async function run(x, opt) {
  const prog = p => busy('Analisando os acordes', p < .6 ? 'Reconhecendo os acordes' : p < .75 ? 'Encontrando o pulso' : 'Montando a cifra', p), net = await chordNet().catch(e => { console.warn(e); return null; });
  return new Promise((ok, no) => {
    let w; const local = () => { // sem Worker, analisa na própria página
      const go = () => setTimeout(() => { try { ok(Analysis.analyze(x, opt)); } catch (e) { no(e); } }, 60);
      if (typeof Analysis !== 'undefined') return go(); const s = document.createElement('script'); s.src = 'analysis.js'; s.onload = go; s.onerror = () => no(Error('motor')); document.head.append(s);
    };
    try { w = new Worker('analysis.js?v=5'); } catch { return local(); }
    let begun = false;
    w.onmessage = e => { begun = true; const d = e.data; if ('p' in d) return prog(d.p); w.terminate(); d.ok ? ok(d.ok) : no(Error(d.err)); };
    w.onerror = e => { e.preventDefault?.(); w.terminate(); begun ? no(Error('motor')) : local(); };
    w.postMessage({ x, opt, net });
  });
}
function mono(b) {
  const n = b.numberOfChannels, o = new Float32Array(b.length); for (let c = 0; c < n; c++) { const d = b.getChannelData(c); for (let i = 0; i < o.length; i++) o[i] += d[i] / n; }
  return o;
}
async function decode(buf) {
  let c, half = false; try { c = new OfflineAudioContext(1, 1, SR); } catch { c = new OfflineAudioContext(1, 1, SR * 2); half = true; }
  const x = mono(await c.decodeAudioData(buf)); if (!half) return x;
  const o = new Float32Array(x.length >> 1); for (let i = 0; i < o.length; i++) o[i] = (x[2 * i] + x[2 * i + 1]) / 2; return o;
}
const WHY = { silencio: 'O som ficou baixo ou curto demais. Aumente o volume e tente de novo.', curto: 'O trecho é curto demais para encontrar o pulso. Use pelo menos 15 segundos.' };
// A análise de acordes usa 11025 Hz; a de voz, 16000 Hz.
async function low(x) { const n = Math.ceil(x.length / SR * 11025), o = new OfflineAudioContext(1, n, 11025), b = o.createBuffer(1, x.length, SR); b.getChannelData(0).set(x); const u = o.createBufferSource(); u.buffer = b; u.connect(o.destination); u.start(); return (await o.startRendering()).getChannelData(0); }
async function analyse(x, src, url, title) {
  const my = ++job; panel(true); $('ask-stop').hidden = true; busy('Analisando os acordes', 'Preparando o áudio', .01); if (!touch) net(Lyrics.kind(langFor(''), false)).catch(() => { });
  const p = pick || {}, r = await run(await low(x), p.bpm ? { bpm: p.bpm } : {}); if (my !== job) { if (url) URL.revokeObjectURL(url); return; }
  const key = keyOf(r), sh = T.sheet(r, key); if (!sh.times.length) throw Error('silencio');
  App.create({ title: p.title || title || '', artist: p.artist || '', link: p.link || '', src, key, tempo: String(r.bpm), time: r.m + '/4', body: sh.body, an: pack(r) });
  const id = App.song().id; pcm[id] = x; if (url) media[id] = url;
  pick = null; dlg.close(); App.mode(false); player(); App.say(r.net ? 'Acordes prontos' : 'Acordes prontos, pela análise simples (menos precisa). Verifique a conexão e analise de novo.'); bar(); if (!touch) extract(id); Find.auto(id);
}
const pack = r => JSON.stringify({ t: r.t, c: r.c, m: r.m, p: r.p, bpm: r.bpm, ...(r.l ? { l: r.l } : {}) });
const keyOf = r => { const s = []; r.c.forEach(([b, n], i) => { const len = (r.c[i + 1]?.[0] ?? r.t.length - 1) - b; if (n) for (let k = 0; k < Math.min(4, Math.ceil(len / 2)); k++) s.push(n); }); return T.guess(T.parse(s.join(' '))); };
const fail = e => { console.warn(e); panel(false); $('ask-m').textContent = WHY[e?.message] || 'Não consegui ler o áudio. Tente MP3, WAV, M4A ou MP4 sem proteção.'; };
// Título e artista gravados no próprio arquivo (ID3 do MP3, átomos do M4A/MP4).
async function tags(f) {
  const o = { title: '', artist: '' }; try {
    const h = new Uint8Array(await f.slice(0, 10).arrayBuffer()), sz = (b, i) => b[i] << 21 | b[i + 1] << 14 | b[i + 2] << 7 | b[i + 3], u32 = (b, i) => (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0;
    if (h[0] === 73 && h[1] === 68 && h[2] === 51) {
      const v = h[3], b = new Uint8Array(await f.slice(10, 10 + Math.min(sz(h, 6), 4e6)).arrayBuffer()); for (let i = 0; v > 2 && i + 10 < b.length && b[i];) { const k = String.fromCharCode(...b.subarray(i, i + 4)), n = v === 4 ? sz(b, i + 4) : u32(b, i + 4); if (!n || i + 10 + n > b.length) break; const w = { TIT2: 'title', TPE1: 'artist' }[k]; if (w) { const e = b[i + 10], d = b.subarray(i + 11, i + 10 + n); o[w] = new TextDecoder(e === 1 ? d[0] === 0xFE ? 'utf-16be' : 'utf-16le' : e === 2 ? 'utf-16be' : e === 3 ? 'utf-8' : 'windows-1252').decode(d).split('\0')[0].replace(/^\uFEFF/, '').trim(); } i += 10 + n; }
    } else if (/\.(m4a|mp4|m4v|mov)$/i.test(f.name)) {
      for (const from of [0, Math.max(0, f.size - 3e6)]) { const b = new Uint8Array(await f.slice(from, from + 3e6).arrayBuffer()); for (let i = 4; i < b.length - 24; i++) if (b[i] === 0xA9) { const k = String.fromCharCode(b[i + 1], b[i + 2], b[i + 3]), w = { nam: 'title', ART: 'artist' }[k]; if (w && !o[w] && String.fromCharCode(...b.subarray(i + 8, i + 12)) === 'data') o[w] = new TextDecoder().decode(b.subarray(i + 20, i + 4 + u32(b, i + 4))).trim(); } if (o.title) break; }
    }
  } catch { } if (/^(track|faixa|audio|untitled)\s*\d*$/i.test(o.title)) o.title = ''; return o;
}
async function fromFile(f) {
  if (f.size > 400e6) return fail(Error('grande')); panel(true); $('ask-stop').hidden = true; busy('Abrindo o arquivo', f.name, .01);
  const my = ++job; try { const x = await decode(await f.arrayBuffer()); if (my !== job) return; if (!pick?.title) { const g = await tags(f); if (g.title) pick = { ...pick, title: g.title, artist: g.artist, link: pick?.link || '' }; } if (my !== job) return; await analyse(x, 'file', URL.createObjectURL(f), f.name.replace(/\.\w+$/, '')); } catch (e) { fail(e); }
}
$('ask-file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) fromFile(f); };
dlg.ondragover = e => e.preventDefault(); dlg.ondrop = e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) fromFile(f); };

// Microfone
async function listen(start) {
  let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { $('ask-m').textContent = e?.name === 'NotFoundError' ? 'Nenhum microfone encontrado. Use um arquivo.' : 'O microfone não foi liberado nesta janela. Libere o acesso no navegador ou use um arquivo.'; return; }
  const c = new (window.AudioContext || window.webkitAudioContext)(), s = c.createMediaStreamSource(st), n = c.createScriptProcessor(4096, 1, 1), z = c.createGain(), ch = [], max = pick?.dur ? pick.dur + 3 : 600; let len = 0, lvl = 0;
  z.gain.value = 0; s.connect(n).connect(z).connect(c.destination); panel(true); $('ask-stop').hidden = false;
  const me = rec = { end() { n.onaudioprocess = null; st.getTracks().forEach(t => t.stop()); c.close().catch(() => {}); } };
  const finish = async () => {
    if (rec !== me) return; const sr = c.sampleRate; me.end(); rec = null; $('ask-stop').hidden = true; busy('Preparando o som', '', .01);
    try {
      if (len / sr < 5) throw Error('curto'); let o, r = SR; try { o = new OfflineAudioContext(1, Math.ceil(len / sr * r), r); } catch { throw Error('motor'); }
      const b = o.createBuffer(1, len, sr), d = b.getChannelData(0); let at = 0; for (const q of ch) { d.set(q, at); at += q.length; } ch.length = 0;
      const u = o.createBufferSource(); u.buffer = b; u.connect(o.destination); u.start(); await analyse((await o.startRendering()).getChannelData(0), 'mic', '', '');
    } catch (e) { fail(e); }
  };
  n.onaudioprocess = e => { const d = e.inputBuffer.getChannelData(0); ch.push(new Float32Array(d)); len += d.length; let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); lvl = Math.max(m, lvl * .8); const t = len / c.sampleRate; busy('Ouvindo, ' + clock(t) + (pick?.dur ? ' de ' + clock(pick.dur) : ''), lvl < .02 && t > 3 ? 'Quase não chega som. Aumente o volume ou aproxime a caixa.' : 'Deixe a música tocar até o fim, ou pare quando quiser.', Math.min(1, lvl * 1.4)); if (t > max) finish(); };
  $('ask-stop').onclick = finish;
  if (start) try { await start(); } catch { $('ask-m').textContent = 'O Spotify não iniciou. Abra o Spotify e toque a faixa: o app já está ouvindo.'; }
}
$('ask-mic').onclick = () => { $('ask-m').textContent = ''; listen(); };
$('ask-sp').onclick = () => { const p = pick; $('ask-m').textContent = ''; listen(async () => { const r = await mcp.callTool('Spotify', 'start_playback', { play_uri: p.play }); if (r?.payload?.error) throw r; }); };

// Letra: um modelo de voz ouve a música uma vez; depois, encaixar qualquer letra leva uma fração de segundo.
const touch = matchMedia('(pointer:coarse)').matches, PARTS = 4, MB = 100; let nets = {}, pool = [], poolKind = '', ly = null; const ears = {}, wish = {}, heard = {}, late = {}, drafts = {};
async function part(name, got) {
  let box = null, hit = null; try { box = await caches.open('cifrario-voz-2'); hit = await box.match(name); } catch { } if (hit) { const b = await hit.blob(); got(b.size); return b; }
  const r = await fetch(name); if (!r.ok) throw Error('modelo'); const q = r.body?.getReader(), ch = []; if (!q) { const b = await r.blob(); got(b.size); return b; }
  for (;;) { const { done, value } = await q.read(); if (done) break; ch.push(value); got(value.length); } const b = new Blob(ch); try { await box?.put(name, new Response(b)); } catch { } return b;
}
const unzip = b => new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
let tellNet = () => { };
function net(kind) {
  if (location.protocol === 'file:') return Promise.reject(Error('local')); if (nets[kind]) return nets[kind];
  let n = 0; const got = k => { n += k; tellNet(n / (MB + 4) / 1e6); }; try { caches.delete('cifrario-voz-1'); } catch { }
  const p = nets[kind] = (async () => { const [tk, z, ...b] = await Promise.all([fetch(`model/${kind}.txt`).then(r => { if (!r.ok) throw Error('modelo'); return r.text(); }), part('model/ort.bin', got), ...Array.from({ length: PARTS }, (_, i) => part(`model/${kind}-${i}.bin`, got))]); return { tk: tk.trim().split('\n').map(l => l.slice(0, l.lastIndexOf(' '))), wasm: await unzip(z), net: await unzip(new Blob(b)) }; })();
  p.catch(() => { delete nets[kind]; }); return p;
}
const boot = m => new Promise((ok, no) => { const w = new Worker('lyrics.js?v=5'); w.onmessage = e => e.data.ready ? ok(w) : (w.terminate(), no(Error(e.data.err))); w.onerror = e => no(Error(e.message || 'worker')); w.postMessage({ init: 1, base: new URL('./', location.href).href, wasm: m.wasm, net: m.net }); });
function close_() { pool.forEach(w => w.terminate()); pool = []; poolKind = ''; }
// Ouve a música toda, dividida entre os processos.
async function listenTo(x, kind, lang, me, live) {
  const n = Lyrics.count(x.length), parts = [], [a, b] = Lyrics.span(kind, lang); let done = 0, next = 0; const stop = () => { if (!live()) throw Error('cancelado'); };
  tellNet = p => { if (live()) { me.txt = `Baixando o reconhecedor de voz: ${Math.min(MB, Math.round(p * MB))} de ${MB} MB. Só na primeira vez.`; me.p = p * .5; bar(); } };
  const m = await net(kind); stop(); me.txt = 'Abrindo o reconhecedor de voz'; me.p = 0; bar();
  if (poolKind !== kind) close_(); poolKind = kind; const mem = navigator.deviceMemory || 4, cpu = navigator.hardwareConcurrency || 2, want = Math.min(n, touch ? 1 : Math.max(1, Math.min(mem >= 8 ? 4 : 2, Math.floor(cpu / 2))));
  const show = () => { if (live()) { me.txt = 'Ouvindo a letra'; me.p = done / n; bar(); } };
  const work = async w => { while (next < n) { const i = next++; parts[i] = await new Promise((ok, no) => { w.onmessage = e => e.data.i === i && (e.data.err ? no(Error(e.data.err)) : ok(e.data.r)); w.onerror = () => no(Error('worker')); const o = i * Lyrics.STEP * SR; w.postMessage({ i, a, b, x: x.slice(o, o + Lyrics.WIN * SR) }); }); stop(); done++; show(); } };
  const run = []; for (let k = 0; k < want; k++) run.push((async () => { let w = pool[k]; if (!w) { try { w = await boot(m); } catch (e) { if (k) return; throw e; } if (!live()) { w.terminate(); stop(); } pool.push(w); } show(); await work(w); })());
  await Promise.all(run); return { ...Lyrics.join(parts, x.length, b - a + 1), tk: m.tk.slice(a, b), kind, lang };
}
const langFor = text => { const v = $('ly-g').value; return v !== 'auto' ? v : text ? Lyrics.lang(text) : 'pt'; };
const fits = (E, text) => { const g = langFor(text); return E && E.kind === Lyrics.kind(g, !!text) && (E.kind === 'pt' || E.lang === g); };
// O que foi ouvido (só probabilidades de sílabas, sem som) fica guardado: dá para trocar a letra outro dia sem o áudio.
const SHELF = 'cifrario-ouvido-1', shelf = id => 'ouvido/' + encodeURIComponent(id);
async function store(id, E) { try { const h = new TextEncoder().encode(JSON.stringify({ T: E.T, V: E.V, tk: E.tk, kind: E.kind, lang: E.lang })), q = Uint8Array.from(E.L, v => Math.min(255, Math.round(-v * 12))), n = new Uint32Array([h.length]); await (await caches.open(SHELF)).put(shelf(id), new Response(new Blob([n, h, q]))); } catch { } }
async function recall(id) {
  if (ears[id]) return ears[id]; try { const h = await (await caches.open(SHELF)).match(shelf(id)); if (!h) return null; const b = await h.arrayBuffer(), n = new Uint32Array(b.slice(0, 4))[0], m = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), q = new Uint8Array(b, 4 + n); return ears[id] ||= { ...m, L: Float32Array.from(q, v => -v / 12) }; } catch { return null; }
}
const forget = id => { delete ears[id]; delete heard[id]; try { caches.open(SHELF).then(c => c.delete(shelf(id))).catch(() => { }); } catch { } };
async function extract(id) {
  const x = pcm[id]; if (!x) return App.say('Anexe o áudio desta música primeiro'); if (ly) { if (ly.id === id) return; ly = null; close_(); }
  const text = wish[id]?.t, lang = langFor(text), me = ly = { id, txt: 'Preparando o reconhecedor de voz', p: 0 }, live = () => ly === me; bar();
  try { const E = await listenTo(x, Lyrics.kind(lang, !!text), lang, me, live); ears[id] = E; store(id, E); heard[id] = Lyrics.kind(lang, false) === E.kind ? Lyrics.read(E) : []; ly = null; bar(); land(id); document.dispatchEvent(new Event('heard')); if (touch) close_(); else setTimeout(() => { if (!ly) close_(); }, 60000); }
  catch (e) {
    if (!live()) return; console.warn(e); ly = null; close_(); const w = wish[id]; delete wish[id]; delete drafts[id]; bar(); if (w?.done) return;
    App.say(/memory|alloc|RangeError/i.test(String(e)) ? 'Faltou memória para ouvir a música neste aparelho. Tente num computador.' : e.message === 'local' ? 'Esta versão local não traz o reconhecedor de voz.' : e.message === 'modelo' ? 'Não foi possível baixar o reconhecedor de voz. Verifique a conexão e tente de novo.' : 'Não foi possível ouvir a música. Tente de novo.');
  }
}
// Com a música ouvida: encaixa a letra aceita, ou usa o rascunho se foi pedido.
function land(id) {
  const w = wish[id], E = ears[id]; if (!E) return;
  if (w) {
    if (!fits(E, w.t)) { if (pcm[id]) return extract(id); } delete wish[id]; const r = Lyrics.align(E, w.t, w.prior); if (!r.l.length) return App.say('Não encontrei palavras nesta letra'); if (w.done && !r.human && r.q < .55) return; apply(id, r.l);
    return App.say(!r.human && r.q < .45 ? 'Encaixei a letra, mas ela bate pouco com o áudio. Confira se é a versão certa.' : r.more ? `Letra sincronizada, com ${r.more} ${r.more > 1 ? 'versos repetidos' : 'verso repetido'} que o texto não trazia` : 'Letra e acordes sincronizados');
  }
  if (!drafts[id]) return; delete drafts[id]; const L = heard[id] ||= Lyrics.read(E); L.length ? (apply(id, L), App.say('Este é só um rascunho do que foi ouvido. Corrija ou busque a letra.')) : App.say('Não consegui ler a letra nesta gravação. Busque ou cole a letra.');
}
function apply(id, l) {
  if (App.song().id !== id) { late[id] = l; return; } const a = an(), s = App.song(); if (!a || !l.length) return; const old = s.body, edited = old !== T.sheet(a, s.key).body, was = s.an;
  const p = $('page').scrollTop, b = { ...a, l }; App.save({ an: pack(b), body: T.sheet(b, s.key).body }); document.activeElement === $('f-body') && document.activeElement.blur(); $('f-body').value = App.song().body; App.draw(); $('page').scrollTop = p; bar();
  if (edited) setTimeout(() => App.say('A cifra foi refeita com a letra e suas edições saíram', 'Desfazer', () => { App.open(id); App.save({ an: was, body: old }); App.open(id); }), 50);
}
function bar() {
  const s = App.song(), a = an(), mine = ly && ly.id === s.id, has = !!a?.l?.length; $('ly').hidden = !a || (has && !mine); $('ly-m').hidden = $('ly-x').hidden = !mine; $('ly-go').hidden = mine || !pcm[s.id]; $('ly-p').hidden = mine; $('ly-n').hidden = false; $('fx-y').hidden = !pcm[s.id] || !!ly;
  if (mine) { $('ly-t').textContent = ly.txt; $('ly-b').style.width = Math.min(100, ly.p * 100) + '%'; } else $('ly-t').textContent = pcm[s.id] ? 'Esta cifra ainda está sem letra. Busque a letra pelo nome da música; ela é encaixada nos acordes pelo som.' : 'Esta cifra ainda está sem letra. Busque a letra e anexe o áudio para sincronizar.';
}
const draft = async id => { drafts[id] = true; if (await recall(id)) return land(id); extract(id); };
$('ly-go').onclick = $('fx-y').onclick = () => draft(App.song().id);
$('ly-x').onclick = () => { ly = null; close_(); bar(); App.say('Leitura cancelada'); };
const pst = $('paste'); $('ly-p').onclick = $('fx-p').onclick = () => { const a = an(); $('paste-t').value = a?.l ? Lyrics.plain(a.l) : ''; pst.showModal(); };
// Marcar os versos à mão, com o áudio daqui ou com a música tocando em outro lugar.
const tp = $('tap'); let tape = null;
const clk = () => tape.own ? au.currentTime : tape.from ? (performance.now() - tape.from) / 1000 : 0;
function beat_() { if (!tape || !tp.open) return; $('tap-c').textContent = clock(clk()); requestAnimationFrame(beat_); }
function lines_() {
  const { l, at, i } = tape, txt = k => l[k] ? l[k].map(w => w[2]).join(' ') : ''; $('tap-p').textContent = txt(i - 1); $('tap-n').textContent = i < l.length ? txt(i) : 'Fim da letra'; $('tap-f').textContent = txt(i + 1);
  $('tap-m').textContent = tape.on ? `Verso ${Math.min(i + 1, l.length)} de ${l.length}. Toque no botão (ou na barra de espaço) quando ele começar.` : tape.own ? 'Comece a música e toque em cada verso quando ele for cantado.' : 'Deixe a música pronta onde você costuma ouvir. Comece os dois juntos: toque aqui no mesmo instante em que a música começar.';
  $('tap-go').textContent = !tape.on ? (tape.own ? 'Tocar a música' : 'Começar agora') : i < l.length ? 'Começou este verso' : 'Concluir'; $('tap-u').disabled = !i; $('tap-ok').hidden = !at.some(v => v != null);
}
function tap() {
  if (!tape.on) { tape.on = true; if (tape.own) { au.currentTime = 0; au.playbackRate = 1; au.play().catch(() => {}); } else tape.from = performance.now(); return lines_(); }
  if (tape.i >= tape.l.length) return done_(); tape.at[tape.i++] = Math.max(0, Math.round((clk() - .12) * 100) / 100); lines_();
}
function done_() { const t = tape, a = an(); tp.close(); if (!t.at.some(v => v != null) || App.song().id !== t.id) return; apply(t.id, Lyrics.tapped(t.l, t.at, a.t[a.t.length - 1])); App.say('Versos no lugar que você marcou. Os acordes acompanharam.'); }
$('fx-t').onclick = () => { const a = an(), s = App.song(); if (!a?.l?.length) { App.say('Coloque a letra primeiro'); return $('ly-p').click(); } au.pause(); tape = { id: s.id, l: a.l, at: a.l.map(() => null), i: 0, on: false, own: !!media[s.id], from: 0 }; lines_(); tp.showModal(); beat_(); $('tap-go').focus(); };
$('tap-go').onclick = tap; $('tap-ok').onclick = done_; $('tap-x').onclick = () => tp.close(); $('tap-u').onclick = () => { if (tape.i) { tape.at[--tape.i] = null; lines_(); } }; tp.onclose = () => { au.pause(); tape = null; };
tp.addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); tap(); } }); tp.addEventListener('keyup', e => { if (e.code === 'Space') e.preventDefault(); });
// Letra inteira um tempo antes ou depois.
const slide = d => { const a = an(); if (!a?.l?.length) return App.say('Esta cifra ainda está sem letra'); const s = d * 60 / a.bpm, end = a.t[a.t.length - 1], r = v => Math.round(Math.min(end, Math.max(0, v + s)) * 100) / 100; apply(App.song().id, a.l.map(x => x.map(w => [r(w[0]), r(w[1]), ...w.slice(2)]))); };
$('fx-a').onclick = () => slide(-1); $('fx-z').onclick = () => slide(1);
$('paste-x').onclick = () => pst.close();
$('paste-ok').onclick = () => {
  const v = $('paste-t').value.trim(), a = an(), s = App.song(); if (!v) return pst.close();
  pst.close(); a.l?.length ? change(s.id, LrcText.clean(v)) : want(s.id, v);
};
// Correção: o que não mudou fica exatamente onde estava. Só uma letra bem diferente é encaixada de novo no som.
async function change(id, t) {
  const a = an(); if (Lyrics.plain(a.l) === t) return; if (Lyrics.kept(t, a.l) < .6 && (pcm[id] || await recall(id))) return want(id, t);
  apply(id, Lyrics.fit(t, a.l, a.t[a.t.length - 1])); App.say('Letra corrigida. Os acordes acompanharam.');
}
// Mudou a letra direto no texto da cifra: a letra guardada acompanha. Se os acordes são os mesmos, eles voltam às sílabas certas.
const names = body => T.parse(body).flatMap(b => b.k === 'line' ? b.p.map(p => p.c) : b.k === 'grid' ? b.t : []).filter(c => c && T.chord(c));
function typed() {
  const s = App.song(), a = an(); if (!a?.l?.length) return; const t = T.parse(s.body).map(b => b.k === 'line' ? b.p.map(p => p.t).join('').replace(/\s+/g, ' ').trim() : b.k === 'sec' ? '[' + b.t + ']' : '').join('\n'), words = x => Lyrics.parse(x).lines.map(l => l.join(' ')).join('\n'); if (!words(t) || words(t) === words(Lyrics.plain(a.l))) return;
  const own = names(s.body).join() !== names(T.sheet(a, s.key).body).join(), l = Lyrics.fit(t, a.l, a.t[a.t.length - 1]), b = { ...a, l }; App.save({ an: pack(b), ...(own ? {} : { body: T.sheet(b, s.key).body }) }); $('f-body').value = App.song().body; App.draw();
}
$('f-body').addEventListener('change', typed);

// Pedido de letra: na hora se a música já foi ouvida; se não, assim que terminar. near: os tempos da base valem para esta gravação.
async function want(id, t, prior, near) {
  t = LrcText.clean(t); if (!t) return; const a = an(), end = a.t[a.t.length - 1], P = Lyrics.parse(t); if (prior?.length !== P.lines.length) prior = null; const w = wish[id] = { t, prior };
  if (fits(await recall(id), t)) return land(id);
  if (prior && (near || !pcm[id])) { w.done = near; const l = P.lines.map((W, i) => { const x = Lyrics.spread(W, prior[i], prior[i + 1] ?? end); if (P.mark[i]) x[0].push(P.mark[i]); return x; }).filter(x => x[0][0] < end); if (l.length) apply(id, l); }
  if (pcm[id]) { App.say(w.done ? 'Letra no lugar. Ajustando pelo som.' : ly?.id === id ? 'A letra entra assim que eu terminar de ouvir a música' : 'Ouvindo a música para encaixar a letra'); return extract(id); }
  delete wish[id]; if (prior) return App.say('Letra colocada pelos tempos da base. Anexe o áudio para conferir.');
  if (a.l?.length) { apply(id, Lyrics.fit(t, a.l, end)); return App.say('Letra trocada. Anexe o áudio para sincronizar com precisão.'); }
  const c = a.c.filter(x => x[1]), l = Lyrics.deal(t, c.length ? a.t[c[0][0]] : 0, end); if (!l.length) return App.say('Não encontrei palavras nesta letra'); apply(id, l); App.say('Letra colocada, repartida pela música. Para acertar os versos, use “Marcar os versos tocando”.');
}

// Player: destaca o acorde do momento
const au = new Audio(); au.preload = 'auto'; let times = [], curN = -1;
function sync() {
  const a = an(); times = []; if (!a) return; const tm = T.sheet(a, App.song().key).times, n = App.blocks().flatMap(b => b.k === 'line' ? b.p.map(p => p.c) : b.k === 'grid' ? b.t : []).filter(c => c && T.chord(c)).length;
  times = n === tm.length ? tm : follow(names(App.song().body), names(T.sheet(a, App.song().key).body), tm); curN = -1; mark(false);
}
// Acordes acrescentados ou tirados à mão: os que continuam iguais guardam o instante; os novos ficam entre os vizinhos.
function follow(A, B, tm) {
  const N = A.length, M = B.length; if (!N || !M || N * M > 4e6) return []; const D = Array.from({ length: N + 1 }, () => new Uint16Array(M + 1)); for (let i = N - 1; i >= 0; i--) for (let j = M - 1; j >= 0; j--) D[i][j] = A[i] === B[j] ? D[i + 1][j + 1] + 1 : Math.max(D[i + 1][j], D[i][j + 1]);
  const o = Array(N).fill(null); for (let i = 0, j = 0; i < N && j < M;) A[i] === B[j] ? o[i++] = tm[j++] : D[i + 1][j] >= D[i][j + 1] ? i++ : j++; if (D[0][0] < N / 2) return [];
  for (let i = 0; i < N; i++) if (o[i] === null) { let k = i; while (k < N && o[k] === null) k++; const a = i ? o[i - 1] : 0, z = k < N ? o[k] : a + (k - i + 1); for (let q = i; q < k; q++) o[q] = a + (z - a) * (q - i + 1) / (k - i + 1); } return o;
}
function mark(scroll = true) {
  if (!times.length || !au.src) return; let i = -1; while (i + 1 < times.length && times[i + 1] <= au.currentTime + .05) i++;
  if (i === curN) return; curN = i; document.querySelector('b.now')?.classList.remove('now'); if (i < 0) return;
  let el, k = i; while (k >= 0 && !(el = document.querySelector(`#sheet .body [data-n="${k}"]`))) k--; if (!el) return; el.classList.add('now');
  if (scroll) { const p = $('page'), r = el.getBoundingClientRect(), b = p.getBoundingClientRect(); if (r.top < b.top + 40 || r.bottom > b.top + b.height * .6) p.scrollTo({ top: p.scrollTop + r.top - b.top - b.height * .25, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
}
function player() {
  const s = App.song(), a = !!s.an, m = media[s.id]; $('player').hidden = !a; $('fix').hidden = !a; $('fx-re').hidden = !pcm[s.id];
  if ((au.dataset.id || '') !== (m ? s.id : '')) { au.pause(); if (m) { au.src = m; au.dataset.id = s.id; } else { au.removeAttribute('src'); au.dataset.id = ''; } }
  for (const i of ['pl-go', 'pl-pos', 'pl-t', 'pl-rate']) $(i).hidden = !m; $('pl-att').hidden = !!m; sync(); bar();
}
document.addEventListener('song', () => { player(); const id = App.song().id, q = late[id]; if (q) { delete late[id]; apply(id, q); } }); document.addEventListener('drawn', sync);
const tick = () => { mark(); $('pl-pos').value = au.currentTime; $('pl-t').textContent = clock(au.currentTime) + ' / ' + clock(au.duration || 0); if (!au.paused) requestAnimationFrame(tick); };
$('pl-go').onclick = () => au.paused ? au.play().catch(() => App.say('Não foi possível tocar este arquivo')) : au.pause();
au.onplay = () => { au.playbackRate = +$('pl-rate').value; $('pl-go').ariaPressed = 'true'; $('pl-go').textContent = 'Pausar'; tick(); };
au.onpause = () => { $('pl-go').ariaPressed = 'false'; $('pl-go').textContent = 'Tocar'; };
au.onloadedmetadata = au.onseeked = () => { $('pl-pos').max = au.duration || 100; if (au.paused) tick(); };
$('pl-pos').oninput = e => { au.currentTime = +e.target.value; }; $('pl-rate').onchange = e => { au.playbackRate = +e.target.value; };
$('pl-file').onchange = e => {
  const f = e.target.files[0], s = App.song(); e.target.value = ''; if (!f) return;
  if (s.src === 'mic') { pick = { title: s.title, artist: s.artist, link: s.link, bpm: +s.tempo || 0 }; show(); return fromFile(f); } // outro ponto de partida: analisa o arquivo
  media[s.id] = URL.createObjectURL(f); forget(s.id); if (ly?.id === s.id) { ly = null; close_(); } player(); f.arrayBuffer().then(decode).then(x => { pcm[s.id] = x; player(); }).catch(() => {});
};

// Correções da análise
function regrid(a, extra = {}) {
  const s = App.song(), old = { body: s.body, an: s.an, tempo: s.tempo, time: s.time, key: s.key, to: s.to }, edited = s.body !== T.sheet(an(), s.key).body, id = s.id;
  App.save({ an: pack(a), body: T.sheet(a, s.key).body, ...extra }); App.open(id);
  if (edited) App.say('A grade foi refeita e suas edições no texto saíram', 'Desfazer', () => { App.open(id); App.save(old); App.open(id); });
}
const mod = (a, n) => ((a % n) + n) % n, shift = d => { const a = an(); a.p = mod(a.p + d, a.m); regrid(a); };
$('fx-l').onclick = () => shift(-1); $('fx-r').onclick = () => shift(1);
$('fx-h').onclick = () => { const a = an(), o = a.p % 2, t = a.t.filter((_, i) => i % 2 === o); if (t.length < 5) return; const c = []; for (const [b, n] of a.c) { const k = Math.max(0, Math.round((b - o) / 2)); if (c.length && c[c.length - 1][0] === k) c[c.length - 1][1] = n; else c.push([k, n]); } c[0][0] = 0; a.t = t; a.c = c; a.p = mod((a.p - o) / 2, a.m); a.bpm = Math.round(a.bpm / 2); regrid(a, { tempo: String(a.bpm) }); };
$('fx-d').onclick = () => { const a = an(); if (a.bpm > 220) return; a.t = a.t.flatMap((v, i) => i + 1 < a.t.length ? [v, Math.round((v + a.t[i + 1]) * 50) / 100] : [v]); a.c = a.c.map(([b, n]) => [b * 2, n]); a.p = mod(a.p * 2, a.m); a.bpm *= 2; regrid(a, { tempo: String(a.bpm) }); };
$('f-time').addEventListener('change', e => { const a = an(); if (!a) return; a.m = { '6/8': 2, '12/8': 4 }[e.target.value] || parseInt(e.target.value); a.p = mod(a.p, a.m); regrid(a, { time: e.target.value }); });
$('fx-re').onclick = async () => {
  const s = App.song(), id = s.id, token = ++job; pick = null; show(); panel(true); $('ask-stop').hidden = true; busy('Analisando os acordes', '', .01);
  try { const m = { '6/8': 2, '12/8': 4 }[s.time] || parseInt(s.time), r = await run(await low(pcm[id]), { bpm: Math.min(240, Math.max(40, parseFloat(s.tempo) || 0)) || 0, meter: m }); if (token !== job || App.song().id !== id) return; r.l = an()?.l; dlg.close(); regrid(r, { tempo: String(r.bpm) }); } catch (e) { fail(e); }
};
window.Listen = {
  an, busy: id => ly?.id === id, dur: id => pcm[id] ? pcm[id].length / SR : (an()?.t || []).at(-1) || 0, heard: id => heard[id] || (App.song().id === id ? an()?.l : null),
  want, draft, ready: id => !!ears[id], score: (id, t) => fits(ears[id], t) ? Lyrics.score(ears[id], t) : null,
  seek: n => { if (au.paused || !times.length) return false; au.currentTime = times[n] + .01; return true; },
  state: () => dlg.open && $('ask-w').hidden ? { q: $('ask-q').value, pick: pick && { ...pick, play: '' } } : null,
  restore: d => { $('ask-q').value = d.q || ''; choose(d.pick || null); show(); }
};
}
