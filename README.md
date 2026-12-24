# Cifrário

Aplicativo de cifras: analisa o áudio de uma música, encontra os acordes e a letra e mostra a cifra em três níveis (básico, intermediário e avançado).

**Abrir:** https://miltonfurtado.github.io/cifrario/

## Como usar
1. Toque em **Pedir uma cifra** e busque a música.
2. Escolha o arquivo de áudio ou vídeo, ou use o microfone.
3. Confira a letra encontrada e aceite, veja outra ou recuse.
4. Escolha o nível, mude o tom e exporte em PDF ou texto.

A análise roda no próprio aparelho, e o áudio não é enviado. Só o título e o artista vão para a [LRCLIB](https://lrclib.net), que fornece as letras. As cifras ficam salvas no navegador.

O reconhecedor de voz baixa 259 MB na primeira vez que é usado. Acordes e palavras podem sair errados: confira antes de tocar.

## Desenvolvimento
Sem etapa de build. Sirva a pasta por HTTP (`python3 -m http.server`) e rode os testes com `node test.js`.

## Componentes de terceiros
- Whisper small, da OpenAI (MIT), convertido para ONNX pelo projeto sherpa-onnx, com o decodificador modificado, em `model/`
- ONNX Runtime Web, da Microsoft (MIT), em `ort*` e `model/ort.bin`
- jsPDF (MIT) e a fonte Archivo (OFL), carregados da internet

Letras e músicas pertencem aos seus titulares. Distribuir ou vender cifras com letra exige licença.
