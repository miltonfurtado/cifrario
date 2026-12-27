# Cifrário

Aplicativo de cifras: analisa o áudio de uma música, encontra os acordes e a letra e mostra a cifra em três níveis (básico, intermediário e avançado).

**Abrir:** https://miltonfurtado.github.io/cifrario/

## Como usar
1. Toque em **Pedir uma cifra** e busque a música.
2. Escolha o arquivo de áudio ou vídeo, ou use o microfone.
3. Confira a letra encontrada e aceite, veja outra ou recuse.
4. Escolha o nível, mude o tom e exporte em PDF ou texto.

A análise roda no próprio aparelho, e o áudio não é enviado. Só o título e o artista vão para a [LRCLIB](https://lrclib.net), que fornece as letras. As cifras ficam salvas no navegador, junto com um resumo do que foi ouvido (sem som), para corrigir a letra depois.

O reconhecedor de voz baixa 100 MB na primeira vez que é usado (mais 100 MB se a letra for em inglês ou francês). Acordes e palavras podem sair errados: confira antes de tocar.

## Desenvolvimento
Sem etapa de build. Sirva a pasta por HTTP (`python3 -m http.server`) e rode os testes com `node test.js`.

## Precisão dos acordes
Porcentagem do tempo da música com o acorde certo (mir_eval), contra anotações humanas:

| Base | Medida | Análise antiga | Rede atual |
|---|---|---|---|
| RWC Popular, 70 canções de banda e voz fora do ajuste | maior/menor | 66,5% | 83,6% |
| idem | com sétimas | 37,6% | 71,8% |
| RWC, 14 canções com som de microfone simulado | maior/menor | 59,6% | 80,1% |
| GuitarSet, 30 trechos de violão solo | maior/menor | 78,3% | 78,0% |

Na RWC, 16 das 70 canções passam de 90% e 5 ficam abaixo de 70%. Não há gravação brasileira nessas bases. As gravações só foram usadas para medir e não fazem parte do projeto.
A rede é a BTC (Park e outros, ISMIR 2019, licença MIT em `model/ac-LICENSE.txt`), compactada em int8.

## Precisão do encaixe da letra
Com a letra correta, em gravações reais da base JamendoLyrics: 89% dos versos a menos de 0,5 s em 8 músicas em espanhol (com o modelo português). Em 6 músicas em inglês e francês, a média foi de 55%, com três músicas quase perfeitas e três ruins. Quando a base de letras traz os tempos por verso da mesma gravação, eles corrigem os versos que o som não confirmou. Não há gravações em português nessa base.

## Componentes de terceiros
- FastConformer Hybrid Large PC, português e multilíngue, da NVIDIA (CC BY 4.0): ramo CTC exportado e quantizado pelo projeto sherpa-onnx, aqui compactado e dividido em partes, em `model/`
- ONNX Runtime Web, da Microsoft (MIT), em `ort*` e `model/ort.bin`
- jsPDF (MIT) e a fonte Archivo (OFL), carregados da internet

Letras e músicas pertencem aos seus titulares. Distribuir ou vender cifras com letra exige licença.
