# Cifrário

## Regras do produto
- Quando uma cifra é solicitada, buscar a música no Spotify, no YouTube ou em arquivo local (áudio ou vídeo).
- Analisar o áudio e oferecer a cifra em três visualizações: básico, intermediário e avançado.
- Spotify e YouTube não entregam o som à página: o Spotify identifica a faixa e o áudio vem do microfone ou de um arquivo. Nunca apresentar cifra como analisada sem ter analisado som.
- Cifra sem letra não serve: a letra é extraída do áudio e sincronizada com os acordes, e pode ser corrigida ou colada.
- A letra é buscada na internet (LRCLIB) e só entra com o aceite da pessoa. No claude.ai a rede é bloqueada: `sample` com pesquisa traz links, nunca o texto, e a pessoa cola.
- O áudio não é enviado nem gravado; só a cifra é salva.

## Arquivos
- `theory.js` harmonia, níveis (`level`), grade (`sheet`); `analysis.js` batidas e acordes (Worker); `listen.js` pedido, microfone e player; `find.js` letra da internet, `lyrics.js` voz para letra com tempo por palavra (Whisper small int8 em `model/`, em partes de 30 MB, ONNX Runtime Web), `app.js` editor e biblioteca; `pdf.js` exportação.
- Testes: `node test.js`.

## Hospedagem
- GitHub Pages, a partir da raiz da `main`. O mesmo código roda no claude.ai; `window.claude` distingue os dois.
- Fora do claude.ai não há Spotify: a LRCLIB identifica a música e traz a letra.
- Caminhos sempre relativos (o site fica em `/cifrario/`). Arquivos de até 100 MB cada (limite do GitHub).
