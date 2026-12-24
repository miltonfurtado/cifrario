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
function run(x, opt) {
  const prog = p => busy('Analisando os acordes', p < .15 ? 'Encontrando o pulso' : p < .6 ? 'Separando as notas' : 'Reconhecendo acordes e baixo', p);
  return new Promise((ok, no) => {
    let w; const local = () => { // sem Worker, analisa na própria página
      const go = () => setTimeout(() => { try { ok(Analysis.analyze(x, opt)); } catch (e) { no(e); } }, 60);
      if (typeof Analysis !== 'undefined') return go(); const s = document.createElement('script'); s.src = 'analysis.js'; s.onload = go; s.onerror = () => no(Error('motor')); document.head.append(s);
    };
    try { w = new Worker('analysis.js'); } catch { return local(); }
    let begun = false;
    w.onmessage = e => { begun = true; const d = e.data; if ('p' in d) return prog(d.p); w.terminate(); d.ok ? ok(d.ok) : no(Error(d.err)); };
    w.onerror = e => { e.preventDefault?.(); w.terminate(); begun ? no(Error('motor')) : local(); };
    w.postMessage({ x, opt });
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
  const my = ++job; panel(true); $('ask-stop').hidden = true; busy('Analisando os acordes', 'Preparando o áudio', .01);
  const p = pick || {}, r = await run(await low(x), p.bpm ? { bpm: p.bpm } : {}); if (my !== job) { if (url) URL.revokeObjectURL(url); return; }
  const key = keyOf(r), sh = T.sheet(r, key); if (!sh.times.length) throw Error('silencio');
  App.create({ title: p.title || title || '', artist: p.artist || '', link: p.link || '', src, key, tempo: String(r.bpm), time: r.m + '/4', body: sh.body, an: pack(r) });
  const id = App.song().id; pcm[id] = x; if (url) media[id] = url;
  pick = null; dlg.close(); App.mode(false); player(); App.say('Acordes prontos'); bar(); const next = () => { if (!touch && !ly && !an()?.l?.length && App.song().id === id) extract(id); }; Find.auto(id, next).then(hit => { if (!hit) next(); });
}
const pack = r => JSON.stringify({ t: r.t, c: r.c, m: r.m, p: r.p, bpm: r.bpm, ...(r.l ? { l: r.l } : {}) });
const keyOf = r => { const s = []; r.c.forEach(([b, n], i) => { const len = (r.c[i + 1]?.[0] ?? r.t.length - 1) - b; if (n) for (let k = 0; k < Math.min(4, Math.ceil(len / 2)); k++) s.push(n); }); return T.guess(T.parse(s.join(' '))); };
const fail = e => { console.warn(e); panel(false); $('ask-m').textContent = WHY[e?.message] || 'Não consegui ler o áudio. Tente MP3, WAV, M4A ou MP4 sem proteção.'; };
async function fromFile(f) {
  if (f.size > 400e6) return fail(Error('grande')); panel(true); $('ask-stop').hidden = true; busy('Abrindo o arquivo', f.name, .01);
  const my = ++job; try { const x = await decode(await f.arrayBuffer()); if (my !== job) return; await analyse(x, 'file', URL.createObjectURL(f), f.name.replace(/\.\w+$/, '')); } catch (e) { fail(e); }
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

// Letra: baixa o reconhecedor uma vez, transcreve por trechos e atualiza a folha a cada trecho.
const touch = matchMedia('(pointer:coarse)').matches, PARTS = { enc: 4, dec: 5 }, SIZE = 258.5e6; let model = null, pool = [], ly = null; const late = {}, wish = {}, heard = {};
async function part(name, got) {
  let box = null, hit = null; try { box = await caches.open('cifrario-voz-1'); hit = await box.match(name); } catch { } if (hit) { const b = await hit.blob(); got(b.size); return b; }
  const r = await fetch(name); if (!r.ok) throw Error('modelo'); const q = r.body?.getReader(), ch = []; if (!q) { const b = await r.blob(); got(b.size); return b; }
  for (;;) { const { done, value } = await q.read(); if (done) break; ch.push(value); got(value.length); } const b = new Blob(ch); try { await box?.put(name, new Response(b)); } catch { } return b;
}
function fetchModel(tell) {
  let n = 0; if (location.protocol === 'file:') return Promise.reject(Error('local')); const got = k => { n += k; tell(n / SIZE); };
  return (async () => { const o = { vocab: await (await fetch('model/vocab.txt')).text() }; for (const k in PARTS) { const b = []; for (let i = 0; i < PARTS[k]; i++) b.push(await part(`model/${k}-${i}.bin`, got)); o[k] = new Blob(b); } const z = await part('model/ort.bin', got); o.wasm = await new Response(z.stream().pipeThrough(new DecompressionStream('gzip'))).blob(); return o; })();
}
const boot = m => new Promise((ok, no) => { const w = new Worker('lyrics.js'); w.onmessage = e => e.data.ready ? ok(w) : no(Error(e.data.err)); w.onerror = e => no(Error(e.message || 'worker')); w.postMessage({ init: 1, base: new URL('./', location.href).href, ...m }); });
async function extract(id) {
  if (ly) return App.say('Já há uma letra sendo extraída'); const x = pcm[id]; if (!x) return App.say('Anexe o áudio desta música primeiro');
  const me = ly = { id, txt: 'Preparando o reconhecedor de voz', p: 0 }, live = () => ly === me, parts = [], n = Lyrics.count(x.length), prog = new Float32Array(n), lang = $('ly-g').value; bar();
  try {
    model ||= await fetchModel(p => { if (live()) { me.txt = 'Baixando o reconhecedor de voz: ' + Math.round(Math.min(1, p) * 259) + ' de 259 MB. Só na primeira vez.'; me.p = p; bar(); } }); if (!live()) return;
    me.txt = 'Abrindo o reconhecedor de voz'; me.p = 1; bar();
    const want = !touch && (navigator.deviceMemory || 4) >= 8 && navigator.hardwareConcurrency >= 6 && n > 1 ? 2 : 1; while (pool.length < want) { try { pool.push(await boot(model)); } catch (e) { if (!pool.length) throw e; break; } } if (!live()) return close_();
    const show = () => { if (!live()) return; const d = parts.filter(Boolean).length; me.txt = `Ouvindo a letra: ${d} de ${n} ${n > 1 ? 'trechos' : 'trecho'}`; me.p = prog.reduce((a, b) => a + b, 0) / n; bar(); };
    const one = (w, i, lg) => new Promise((ok, no) => { me.stop = no; const o = i * Lyrics.STEP * SR; w.onmessage = e => { const d = e.data; if (d.i !== i) return; if ('p' in d) { prog[i] = d.p; return show(); } d.err ? no(Error(d.err)) : ok(d.r); }; w.onerror = () => no(Error('worker')); w.postMessage({ i, x: x.slice(o, o + Lyrics.WIN * SR), lang: lg }); });
    show(); const order = Array.from({ length: n }, (_, i) => i); let lg = lang; const land = (i, r) => { parts[i] = r; prog[i] = 1; show(); if (live()) apply(id, Lyrics.join(parts, n), parts.filter(Boolean).length === n); };
    if (lang === 'auto') { const i = order.splice(n > 2 ? 1 : 0, 1)[0], r = await one(pool[0], i, 'auto'); if (!live()) return; lg = r.lang; land(i, r); }
    await Promise.all(pool.map(async w => { while (order.length && live()) { const i = order.shift(), r = await one(w, i, lg); if (!live()) return; land(i, r); } }));
    if (!live()) return; ly = null; const got = (heard[id] = Lyrics.join(parts, n)).length; document.dispatchEvent(new Event('heard')); me.none = !got; App.say(got ? 'Letra pronta. Confira e corrija as palavras trocadas.' : 'Não encontrei canto nesta gravação.'); 
  } catch (e) { if (!live()) return; console.warn(e); ly = null; close_(); App.say(/memory|alloc|RangeError/i.test(String(e)) ? 'Faltou memória para extrair a letra neste aparelho. Tente num computador.' : e.message === 'local' ? 'Esta versão local não traz o reconhecedor de voz. Busque ou cole a letra.' : e.message === 'modelo' ? 'Não foi possível baixar o reconhecedor de voz. Verifique a conexão e tente de novo.' : 'Não foi possível extrair a letra. Você pode colar a letra.'); }
  bar();
}
function close_() { pool.forEach(w => w.terminate()); pool = []; }
function apply(id, l, done) {
  if (App.song().id !== id) { late[id] = [l, done]; return; } const a = an(), s = App.song(); if (!a) return; const same = s.body === T.sheet(a, s.key).body, end = a.t[a.t.length - 1];
  if (wish[id] && l.length) { if (!done) return; l = Lyrics.fit(wish[id], l, end); delete wish[id]; } if (!l.length) return;
  const go = () => { const p = $('page').scrollTop, b = { ...an(), l }; App.save({ an: pack(b), body: T.sheet(b, App.song().key).body }); if (document.activeElement !== $('f-body')) $('f-body').value = App.song().body; App.draw(); $('page').scrollTop = p; };
  if (same && document.activeElement !== $('f-body')) go(); else if (done) App.say('A letra está pronta, mas você editou a cifra', 'Usar a letra', () => { if (App.song().id === id) { document.activeElement?.blur(); go(); $('f-body').value = App.song().body; } });
}
function bar() {
  const s = App.song(), a = an(), mine = ly && ly.id === s.id, has = !!a?.l?.length; $('ly').hidden = !a || (has && !mine); $('ly-m').hidden = $('ly-x').hidden = !mine; $('ly-go').hidden = mine || !pcm[s.id]; $('ly-p').hidden = mine; $('ly-n').hidden = false; $('fx-y').hidden = !pcm[s.id] || !!ly;
  if (mine) { $('ly-t').textContent = ly.txt; $('ly-b').style.width = Math.min(100, ly.p * 100) + '%'; } else $('ly-t').textContent = pcm[s.id] ? 'Esta cifra ainda está sem letra. Extrair usa o reconhecedor de voz (259 MB na primeira vez) e leva mais ou menos o tempo da música.' : 'Esta cifra ainda está sem letra. Anexe o áudio para extrair a letra.';
}
$('ly-go').onclick = $('fx-y').onclick = () => extract(App.song().id);
$('ly-x').onclick = () => { ly = null; close_(); bar(); App.say('Extração cancelada'); };
const pst = $('paste'); $('ly-p').onclick = $('fx-p').onclick = () => { const a = an(); $('paste-t').value = a?.l ? a.l.map(l => l.map(w => w[2]).join(' ')).join('\n') : ''; pst.showModal(); };
$('paste-x').onclick = () => pst.close();
$('paste-ok').onclick = () => {
  const v = $('paste-t').value.trim(), a = an(), s = App.song(); if (!v) return pst.close();
  if (!a.l?.length) { pst.close(); if (!pcm[s.id]) return App.say('Anexe o áudio para sincronizar a letra'); wish[s.id] = v; return ly ? 0 : extract(s.id); }
  a.l = Lyrics.fit(v, a.l, a.t[a.t.length - 1]); pst.close(); regrid(a); App.say('Letra sincronizada');
};

// Player: destaca o acorde do momento
const au = new Audio(); au.preload = 'auto'; let times = [], curN = -1;
function sync() {
  const a = an(); times = []; if (!a) return; const tm = T.sheet(a, App.song().key).times, n = App.blocks().flatMap(b => b.k === 'line' ? b.p.map(p => p.c) : b.k === 'grid' ? b.t : []).filter(c => c && T.chord(c)).length;
  if (n === tm.length) times = tm; curN = -1; mark(false);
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
document.addEventListener('song', () => { player(); const id = App.song().id, q = late[id]; if (q) { delete late[id]; apply(id, ...q); } }); document.addEventListener('drawn', sync);
const tick = () => { mark(); $('pl-pos').value = au.currentTime; $('pl-t').textContent = clock(au.currentTime) + ' / ' + clock(au.duration || 0); if (!au.paused) requestAnimationFrame(tick); };
$('pl-go').onclick = () => au.paused ? au.play().catch(() => App.say('Não foi possível tocar este arquivo')) : au.pause();
au.onplay = () => { au.playbackRate = +$('pl-rate').value; $('pl-go').ariaPressed = 'true'; $('pl-go').textContent = 'Pausar'; tick(); };
au.onpause = () => { $('pl-go').ariaPressed = 'false'; $('pl-go').textContent = 'Tocar'; };
au.onloadedmetadata = au.onseeked = () => { $('pl-pos').max = au.duration || 100; if (au.paused) tick(); };
$('pl-pos').oninput = e => { au.currentTime = +e.target.value; }; $('pl-rate').onchange = e => { au.playbackRate = +e.target.value; };
$('pl-file').onchange = e => {
  const f = e.target.files[0], s = App.song(); e.target.value = ''; if (!f) return;
  if (s.src === 'mic') { pick = { title: s.title, artist: s.artist, link: s.link, bpm: +s.tempo || 0 }; show(); return fromFile(f); } // outro ponto de partida: analisa o arquivo
  media[s.id] = URL.createObjectURL(f); player(); f.arrayBuffer().then(decode).then(x => { pcm[s.id] = x; player(); }).catch(() => {});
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
  cancel: id => { if (ly?.id === id) { ly = null; close_(); bar(); } },
  set: (id, l) => { if (App.song().id === id && l.length) regrid({ ...an(), l }); },
  want: (id, t) => { if (ly?.id !== id && !pcm[id]) return App.say('Anexe o áudio desta música para sincronizar a letra'); wish[id] = t; App.say('Vou ouvir a música para encaixar esta letra nos acordes'); if (ly?.id !== id) extract(id); },
  seek: n => { if (au.paused || !times.length) return false; au.currentTime = times[n] + .01; return true; },
  state: () => dlg.open && $('ask-w').hidden ? { q: $('ask-q').value, pick: pick && { ...pick, play: '' } } : null,
  restore: d => { $('ask-q').value = d.q || ''; choose(d.pick || null); show(); }
};
}
