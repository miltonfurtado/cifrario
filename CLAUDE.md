# Cifrário

## Regras do produto
- Quando uma cifra é solicitada, buscar a música no Spotify, no YouTube ou em arquivo local (áudio ou vídeo).
- Analisar o áudio e oferecer a cifra em três visualizações: básico, intermediário e avançado.
- Spotify e YouTube não entregam o som à página: o Spotify identifica a faixa e o áudio vem do microfone ou de um arquivo. Nunca apresentar cifra como analisada sem ter analisado som.
- Cifra sem letra não serve: a base é a letra oficial (LRCLIB), conferida e encaixada pelo áudio, com os tempos por verso da base quando concordam com o som. A leitura do áudio erra muito: é só rascunho, a pedido.
- Corrigir a letra (no diálogo ou direto no texto) muda só o que foi alterado; o resto e os acordes ficam onde estavam (`change`, `typed`, `Lyrics.fit`).
- Nunca sugerir letra de título diferente do pedido, nem dizer que confere sem conferir com o áudio (`Listen.score`).
- A letra é buscada na internet (LRCLIB) e só entra com o aceite da pessoa. No claude.ai a rede é bloqueada: `sample` com pesquisa traz links, nunca o texto, e a pessoa cola.
- O áudio não é enviado nem gravado; ficam a cifra e, no próprio navegador, as probabilidades de sílabas (`recall`), para trocar a letra depois sem o áudio.
- Nunca mostrar E#, B#, Fb ou Cb: saem como F, C, E e B (`tidy`, `move`, `respell`), em qualquer tom.
- A escuta começa junto com a análise dos acordes; com a música já ouvida, colar ou trocar a letra é imediato.
- Letra que bate pouco com o som (`q` < 0,45) leva aviso; nunca dizer que sincronizou bem sem conferir.

- A pessoa sempre consegue pôr a letra sozinha: texto colado nunca é descartado (sem som, `Lyrics.deal` reparte pela música) e os versos podem ser marcados tocando (`Lyrics.tapped`).
- Termos (lidos em 27/12/2026): o Spotify proíbe analisar o conteúdo dele, passá-lo por modelos e juntá-lo a letras; o YouTube proíbe baixar, guardar cópia e separar áudio e vídeo, e permite o player oficial. Não contornar.
- Índice de acordes: ver README. Não afirmar 90%: a média medida é 83,6%. Tensões (9, 13) ficam fora: mediam 3% a 12% de acerto.

## Arquivos
- `theory.js` harmonia, níveis (`level`), grade (`sheet`); `analysis.js` batidas e acordes (Worker; rede BTC em `model/ac.bin`, `neural`; sem ela, a análise simples); `listen.js` pedido, microfone e player; `find.js` letra da internet, `lyrics.js` voz (FastConformer CTC da NVIDIA, int8, gzip em partes de 30 MB em `model/`, ONNX Runtime Web): `read` lê a letra do som, `align` encaixa uma letra conhecida e acha versos repetidos, `app.js` editor e biblioteca; `pdf.js` exportação.
- Testes: `node test.js`.

## Hospedagem
- GitHub Pages, a partir da raiz da `main`. O mesmo código roda no claude.ai; `window.claude` distingue os dois.
- Fora do claude.ai não há Spotify: a LRCLIB identifica a música e traz a letra.
- Caminhos sempre relativos (o site fica em `/cifrario/`). Arquivos de até 100 MB cada (limite do GitHub).
- `model/pt-*` português (também encaixa es/it); `model/mu-*` lê en, es, fr, it. Medido em 14 gravações reais (JamendoLyrics): ver README.
- Ao mudar JS ou CSS, subir o `?v=` em `index.html` e nos Workers de `listen.js`: o Pages guarda cópia por 10 minutos.
