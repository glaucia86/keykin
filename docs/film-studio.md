# Estúdio de filmes e colecionáveis

## Fluxos de avaliação

- Em **Open studio → Film studio**, escolha um estilo. A primeira imagem é um quadro de referência do Signature. Play inicia no começo, o controle de tempo permite examinar um trecho e Replay volta a zero. Qualquer troca de formato, estilo, música ou crédito invalida o arquivo anterior.
- Em **Passport**, abra **Read passport details** para ler os dados em texto. A descrição do canvas inclui os mesmos campos. PNG preserva o recorte transparente. GIF contém o movimento do reflexo e do selo. Selecione **Collector’s box** no mesmo menu para salvar a caixa.
- Uma importação com movimento habilitado abre a fabricação. O relógio para em 7 segundos até a ação **Break the seal**. A pessoa pode pausar, rever, pular ou consultar o passaporte depois da primeira saudação. Com movimento reduzido, a cena fica disponível por escolha da pessoa no menu ou na estante.
- **Evolution Replay** começa no nascimento da primeira edição, abre e encaixa as peças em cada mudança e termina na edição ativa. Com uma edição, há uma explicação no editor e a reprodução do nascimento.
- A retrospectiva mantém os controles e o exportador originais no estúdio.

## Implementação

O módulo `src/cinemaLab.ts` usa o modelo Three.js e a mesma função de direção para prévia, MP4 e GIF. As poses são amostradas a 12 Hz. A câmera de composição, os pulsos, os reflexos e a codificação MP4 usam uma linha do tempo de 24 Hz. A cena é desenhada em coordenadas centradas no eixo menor. As proporções são 720 × 1280, 720 × 720 e 1280 × 720. A câmera amplia os detalhes no Cinematic, abre o quadro durante a fabricação e reserva margens próprias para o passaporte e a assinatura. A opção GIF usa metade das dimensões a 10 fps, com paleta por quadro e repetição contínua.

A assinatura de áudio vem de `signaturePCM`, em mono a 48 kHz. A prévia e o MP4 são gerados da mesma sequência. O vídeo usa H.264, com AAC quando disponível e Opus como segunda opção. A compatibilidade do reprodutor com Opus em MP4 varia. O editor informa a disponibilidade antes de renderizar. A trilha fica desligada até a pessoa marcar a opção do arquivo, que também vale para a prévia do filme. O alto-falante ao lado de **Skip** permite ligar os sons da página antes de abrir a caixa. A voz e os efeitos dessa cena respeitam as opções gerais. A trilha do MP4 tem controle independente.

Os quatro filmes duram 18 segundos e contêm 432 quadros. Evolution dura 7 segundos mais 3 por transição. O áudio cruza as duas assinaturas por 200 ms na troca das peças. As mudanças vêm das edições da mesma identidade. Os filmes públicos omitem contagens. O crédito textual só é oferecido se uma identidade do GitHub já tiver sido autorizada e ainda exige escolha no editor. A caixa e o passaporte exibem identificadores que podem permitir reconhecer a mesma pessoa em postagens diferentes.

O editor usa URLs temporárias só para baixar o arquivo. O menu nativo é acionado por um clique separado depois do preparo. A interface permite baixar para anexar no LinkedIn, X ou outro aplicativo. O código nunca posta automaticamente. Cancelar o envio preserva a prévia. Fechar o diálogo, esconder a aba ou cancelar a renderização interrompe o trabalho dos codecs. Arquivos longos usam memória proporcional à duração, principalmente GIF e Evolution com várias edições.

## Verificação local

Após `npm run build:pages`, sirva somente a pasta `site` em uma janela do terminal.

```bash
python3 -m http.server 4888 --bind 127.0.0.1 --directory site
```

Em outra janela, use os testes do projeto e os roteiros de evidências. Os dois últimos precisam do FFmpeg e do ffprobe. O teste de mídia exige Chromium com WebGL e WebCodecs.

```bash
npm run test:e2e -- lab.spec.mts
node test/render-lab.mjs
KEYKIN_STYLES=Lite node test/render-lab.mjs
python3 test/verify_films.py test-results/films
node test/capture-birth.mjs
```

O roteiro de mídia abre o editor, escolhe o Lubi, gera as doze combinações e registra o quadro de prévia correspondente. Para Evolution, importa dois relatórios de teste pela interface. Com SwiftShader, o roteiro reutiliza em memória exposições 3D com parâmetros idênticos entre proporções. Cada composição e arquivo é calculado pelo próprio editor. Use `KEYKIN_REUSE=0` para executar cada renderização sem essa otimização do teste. A opção `Lite` gera um clipe silencioso e testa se a ausência de codificação de vídeo mantém os botões de GIF e PNG disponíveis. O verificador decodifica os vídeos completos, confere trilhas, durações, dimensões, mudanças de cena, metadados e similaridade com a prévia. A inspeção humana continua necessária para avaliar ritmo e legibilidade.

A gravação interativa usa os quadros da janela capturados pelo Playwright e uma cópia local da saída Web Audio. O alinhamento do áudio da gravação de interface é aproximado. Os próprios arquivos MP4 são medidos separadamente.
