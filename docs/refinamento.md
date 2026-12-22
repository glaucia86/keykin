# Keykin · segunda avaliação privada

O ponto de partida é a versão privada `6ad52f5`. A mesma branch continua local. Os arquivos da primeira entrega permanecem separados. Para cada etapa, a gravação usa apenas demonstração ou atividade fictícia. Medições de tempo usam relógio real. O relógio de calendário é controlado para comparar as mesmas cenas.

## Experimente em dois minutos

1. Em uma aba nova, deixe Piko chegar em silêncio. Mova o ponteiro para um lado e espere o olhar voltar. Toque na cabeça à esquerda, à direita e novamente à esquerda, com cerca de 1,5 s entre os toques. Com o foco no personagem, a tecla **P** também faz carinho.
2. Ligue o som. Ative **X-Ray** e pressione **3** com o foco no botão ou no personagem para acompanhar o coração. Saia com **Esc**. Inicie **Dance**, toque a cabeça no meio da música e veja como ele responde à interrupção.
3. Com o personagem em foco, use **I** para inverter, voltar e inverter de novo. Compare as mãos nas duas quedas. Em aparelhos compatíveis, também é possível ativar os sensores em **Play settings**.
4. Na galeria local, veja **Antes e agora** e o reencontro em silêncio. A gravação avança o calendário oito dias. Para um reencontro em outra sessão real, ative a memória local antes de sair.

## Critérios e ordem

1. **01 · Fluidez e afeto.** Comparar a chegada, repouso, Dance e Spin com o mesmo Chromium nos dois tamanhos. Medir poses processadas pelo motor 3D e o percentil 95 do intervalo entre elas. Revisar a saudação, direção do olhar, a reação a carinho repetido e a despedida do abraço, inclusive em silêncio e com movimento reduzido.
2. **09 · Sincronização.** Verificar a referência de tempo da dança, das luzes, da prévia e da trilha. Forçar travamentos curtos, interrupções, retomadas e som desligado. Separar o que se mede no sinal digital da latência física.
3. **13 · Dispositivos móveis.** Verificar o uso offline e a transferência e exercitar o toque, cancelamentos e leituras de movimento realistas. Verificar o que acontece ao sair, voltar ou interromper uma inversão. Separar emulação de aparelho real.
4. **15 · Revisão final.** Registrar resultados e estado por etapa antes de passar à próxima. Conferir documentação, acessibilidade, privacidade, testes de regressão e integridade dos dois pacotes. Sem envio, publicação ou modificação do repositório remoto.

## Referência inicial

Chromium em Linux, SwiftShader, sem outras animações de teste concorrentes. A versão anterior, na mesma sessão, gerou 10,75 e 11,60 poses/s na entrada, 10,55 e 15,61 na dança (desktop e celular emulado). A dança chegou a 162 chamadas de desenho e 27.874 triângulos por pose. A medição inclui a inicialização na entrada. O modo suave foi selecionado explicitamente após a chegada em ambas as versões. Os dados brutos estão em `before/`. O contador mede submissões da cena ao WebGL. Não mede a frequência física do painel.

## 01 · Uma resposta para a mão que voltou

A primeira aproximação termina num aceno. O olhar agora usa o centro do rosto na tela e retorna após 1,45 s de repouso. A resposta tem constante de tempo de 104 ms para preservar o gesto em telas com frequências diferentes. Um toque na cabeça afunda a tecla, inclina o corpo para aquele lado e solta uma mola. No segundo carinho há uma piscadela. Do terceiro em diante o personagem responde com a palma da mão daquele lado. Os seis estilos mudam o atraso e a elasticidade. O gesto usa o contador de carinhos já associado ao Kin. Posição do toque e apontador só vivem na memória da cena. Com movimento reduzido, toque e teclado mostram uma resposta estática e anunciam a ação.

No reencontro após uma semana, o personagem abre os braços, fecha os olhos para apertar o abraço e o solta. A coreografia dá lugar a um gesto explícito, mesmo se a notificação de memória ainda estiver a caminho. A inspeção do primeiro registro mostrou a mão de perfil parecendo fechada. A correção orienta a palma para a câmera e restaura a rotação de todos os eixos dos punhos ao fim do contato.

### Medição no mesmo Chromium 161, por software

| Tela e ação | Poses/s antes → agora | Intervalo p95 em ms antes → agora |
|---|---:|---:|
| 1440 × 960 · Chegada | 10,75 → 17,57 | 121 → 118 |
| Repouso suave | 12,10 → 19,50 | 96 → 65 |
| Dance | 10,55 → 15,68 | 123 → 85 |
| Spin | 13,07 → 18,15 | 89 → 65 |
| 390 × 844 · Chegada | 11,60 → 21,77 | 96 → 61 |
| Repouso suave | 18,19 → 23,06 | 64 → 55 |
| Dance | 15,61 → 21,69 | 77 → 59 |
| Spin | 17,30 → 19,54 | 67 → 60 |

Os valores comparam a referência em `before/summary.json` ao último ensaio em `final-motion/summary.json`, com uma passagem por cenário e versão. O modo inicial mudou de 12 fps para Smooth, preservando a opção de 12 fps. A primeira pose no desktop levou 211 ms contra 176 ms antes, e no celular 159 ms contra 178 ms. A taxa de poses da dança aumentou 48,6% e 38,9%, respectivamente. Existe variação entre execuções. Na medição intermediária em `after/summary.json`, a dança chegou a 17,54 e 19,19 poses/s. Rode `KEYKIN_OUT=... node test/motion-bench.mjs PORTA` com cada versão servida separadamente.

O menor tamanho do buffer ao vivo foi de 304 px no desktop e 256 px no celular durante Dance. O limite é adaptativo com recuperação gradual e pode suavizar bordas em dispositivos lentos. A lupa mantém um mínimo de 360 px quando há espaço. A resolução do filme não é reduzida. O visor desenha primeiro, as caixas compartilham vértices e os 68 confetes viajam em cinco lotes, preservando os 27.874 triângulos e reduzindo o pico de 162 para 99 chamadas na dança.

`compare/compare.mp4` mostra os mesmos três gestos na versão anterior e na atual, em desktop e celular emulado. Os 144 quadros têm tempo de amostragem controlado para comparar poses lado a lado. Para reproduzir, sirva as duas versões e execute `KEYKIN_OUT=... node test/compare-motion.mjs 4312 3000`, ajustando as portas.

`npm test` inclui a verificação de que cada uma das seis poses retorna à mesma geometria de repouso após acenar, abraçar, receber carinho e rir. `KEYKIN_MOVIE=1 KEYKIN_OUT=... node test/bond.mjs 3000` usa relógio controlado para inspecionar o gesto em silêncio e avançar oito dias na mesma sessão. Cada quadro de `bond/bond.mp4` vem do navegador, amostrado a 24 fps. A cadência do vídeo é independente da medição acima. Os registros em `bond/samples.json` e nas imagens incluem o celular com movimento reduzido.

## 09 · Música e imagem

Dance acompanha o tempo do Web Audio desde o início efetivo da fonte. Quando a música é desativada, o tempo monotônico mantém a continuidade. O BPM inteiro da edição orienta a dança, os impactos, o peito e a iluminação. O raio-X acerta a fase do coração no primeiro pulso sonoro. Um carinho, troca de personagem, fechamento do vidro ou saída do palco interrompem a música de Dance. Na abertura interativa a assinatura começa aos 10 s e para com a cena. Evolution passa a usar no corpo e no áudio a mesma origem para cada edição. Na prévia, tocar, pausar e buscar preservam a posição. Se o áudio não inicia, a imagem continua sozinha.

- `KEYKIN_OUT=... node test/sync.mjs` instrumenta o Web Audio real, a entrada de desenho do Kin e a atualização do cursor após pintar a prévia. Três bloqueios de 410 ms, silêncio antes de ligar o som, duas interrupções de Dance, pausa e retorno a 5,5 s. O maior erro de fase do coração foi inferior a 10⁻⁷ ciclo. As quatro fontes iniciadas foram interrompidas. Dados em `sync/clocks.json`.
- Um primeiro ensaio mostrou 159,64 ms de diferença máxima ao concluir o desenho da prévia. Após detectar pintura lenta, somente o modelo 3D em reprodução usa até 336 px. Pausa, busca e exportação mantêm a definição original. Na segunda medição a diferença máxima ficou em 89,98 ms na prévia (26 amostras) e 11,61 ms na dança (31 amostras). Ambas as medianas foram zero na resolução do relógio do navegador. Os ensaios medem pontos do software, sem incluir o painel, o alto-falante ou o Bluetooth.
- `test/render-lab.mjs` exportou o Evolution de duas edições fictícias. `python3 test/verify_films.py PASTA --partial` decodificou os 240 quadros a 24 fps e conferiu imagem, áudio e metadados. SSIM 0,995546 entre prévia e vídeo aos 6 s. `KEYKIN_OUT=... node test/check-music.mjs` recriou as duas edições e comparou seis janelas da trilha Opus decodificada com a síntese original a 48 kHz. Diferença máxima de duas amostras (0,042 ms) e correlação mínima de 0,99785, incluindo a passagem de 82 para 134 BPM. Ver `films/Evolution-portrait.mp4` e `films/waveform.json`.

## 13 · Brincar no celular e reabrir sem rede

A inclinação acompanha a gravidade no plano da tela com suavização pelo intervalo entre leituras. A inversão requer amostras persistentes por pelo menos 60 ms e limiares diferentes para cair e voltar. O impulso das pernas continua na soltura. A segunda tentativa tem preparação. A inversão manual fica independente da orientação do aparelho. Um sensor que só oferece aceleração com gravidade passa por um filtro que ignora amostras isoladas e rotações de magnitude constante. O sensor só reage após a escolha explícita, com o personagem visível, fora de diálogos e com movimento permitido. Uma permissão tardia após fechar a janela deixa os sensores desativados.

- `test/pocket-sensors.mjs` simulou eventos nulos, ruído breve, aparelho de bruços, inclinação, duas inversões, retorno, janela sobreposta, pausa, sacudida, teclado, revogação e vibração opcional. Imagens em `sensors/`. A vibração foi registrada como chamada de API. No teste de toque do Chromium, arrastar manteve a rolagem em zero. Uma rolagem comum deslocou a página. Um cancelamento depois do início do arrasto limpou a captura e a pose sem aterrissagem, áudio de impacto ou vibração de queda. Ver `touch.json`.
- `test/install.mjs` instalou a PWA em um perfil descartável de Chromium Linux, abriu em janela independente offline e removeu a instalação de teste. `test/cache-update.mjs` verificou atualização de 33 recursos, preservação da memória, escopo e reabertura. Ver `install.json`, `pwa.png` e `cache.json`.
- Uma falha apareceu ao testar o leitor após fechar todas as abas. A navegação isolada de origem opaca podia ignorar o service worker mesmo com os arquivos em cache. O build agora inclui uma cópia fixa do documento isolado no iframe. O CSP do documento aceita exclusivamente o hash do código compilado. O pai inclui o mesmo hash, sem autorização genérica de scripts inline. O teste estático compara documento e código completos e o ensaio em Chromium, Firefox e WebKit verifica a origem opaca, os bloqueios de DOM, armazenamento e conexão do iframe e do worker. Nenhuma tentativa de conexão do teste chegou ao servidor. Ver `isolation.json`, `test/reader-boundary.mjs` e [privacidade](privacy.md).
- `test/transfer-offline.mjs` fechou as abas iniciais de dois perfis e desativou a rede antes de reabrir. Os relatórios de 2026 e 2027 geraram duas edições no desktop. O segundo perfil recebeu o backup e reabriu a coleção em outra aba após ativar persistência local. Foram quatro navegações e 40 respostas do service worker. O PNG exportado tem 720 × 1280 px e apenas IHDR, IDAT e IEND. Ver `transfer/transfer.json` e `transfer/passport.png`.

O dispositivo móvel é emulado. A precisão das mãos na borda física, a sensação da vibração, a orientação no Safari e Chrome reais e a autonomia de bateria continuam sem medição física.

## 15 · Revisão sequencial da versão refinada

O histórico original permanece registrado. Este ciclo começou com os critérios de 237ac98 e foi integrado na ordem 01, 09, 13 e 15, com teste e atualização da matriz em cada passagem. Uma revisão independente apontou três problemas adicionais. A conferência abaixo segue novamente as seis fases do documento de produto.

| Fase | Critério e resultado observado | Evidência |
|---|---|---|
|1 · Presença|A entrada, o recuo, o aceno e os sete horários passaram. A revisão visual também encontrou saltos na pose no término de Spin e Dance. O personagem agora mantém o enquadramento e devolve gradualmente braços e passada ao repouso. O teste projeta dez pontos do corpo na home e no estúdio nas duas extremidades de cada ação. A diferença do repouso nas bordas ficou abaixo de 0,05% da largura.|encounters/observations.json, bond/bond.mp4, unit.log, final-motion/summary.json|
|2 · Atuação|Revisão visual das seis travessuras. As três batidas voltaram à posição certa e com os dois intervalos originais. A abertura cancelou ecos pendentes. A requisição pública simulada foi abortada dentro do clique no vidro, sem nova tentativa.|encounters/explore-*.png, glass.log, privacy.json|
|3 · Sensorial|Sete regiões e seis segredos verificados. A composição repetida tem as mesmas amostras. Nas medições finais, Dance teve máximo de 11,61 ms em 32 amostras e a prévia de 89,98 ms em 19. A busca solicitada é registrada separadamente das pinturas. A inspeção da fase do coração não mostrou erro mensurável na precisão registrada.|anatomy.log, final-sync/clocks.json, final-sync/pulse.png|
|4 · Identidade|O perfil móvel começou vazio, recebeu duas edições de Numa, preservou o serial e os dois ritmos e criou o passaporte após uma reabertura sem rede. A revisão visual conferiu os cartões lado a lado e o PNG com transparência.|transfer/collection.png, transfer/transfer.json, transfer/passport.png|
|5 · Estúdio|A primeira busca durante a reprodução podia ser sobrescrita pela restauração do quadro em alta resolução. O destino agora é lido antes da pausa. O ensaio confirmou os saltos para 5,5 e 12,5 s. Uma edição repetida em A → B → A agora usa o instante da troca e reinicia aos 8,5 s. Os 13 MP4 com trilha tocaram em Chromium. A exportação silenciosa e a alternativa sem VideoEncoder foram exercitadas separadamente.|final-sync/clocks.json, films/chromium-playback.json, films/lite/codec-fallback.png, films/verification.json|
|6 · Celular e revisão|Instalação e reabertura offline, troca de cache, toque cancelado, repetição da inversão, sensores ausentes e permissão negada ou concedida. Corrigidos os papéis acessíveis do ano e das lembranças. Seis telas avaliadas com axe e 13 larguras entre 320 e 1440 px sem transbordamento nem conflito detectado.|install.json, cache.json, touch.json, sensors/sensors.json, sensor-regression.log, accessibility.json, contrast.json, isolation.json|

### Verificação e limites

O axe não detectou violações nas telas inicial, de brincadeiras, importação, coleção, laboratório e estúdio. Ele deixou a avaliação de contraste incompleta nos gradientes. O cálculo adicional sobre os valores do CSS encontrou no mínimo 4,77 para 1 nas teclas e 6,35 para 1 no visor. A avaliação com leitor de tela físico ainda está aberta.

Os vídeos em `live/tour.mp4`, `live/glass.mp4` e `live/mobile.mp4` mostram a nova versão, com captura a oito quadros por segundo e áudio renderizado localmente. O áudio decodificado registrou as sete regiões e a resposta do vidro com intervalos de 250 e 625 ms. Os dados estão em `live/audio.json`. Os vídeos de libertação e dos seis personagens vieram da rodada anterior. As 13 exportações com trilha somaram 5.424 quadros decodificados. O índice de similaridade estrutural entre um quadro da prévia e o quadro correspondente de cada vídeo variou de 0,986852 a 0,995546.

No primeiro ensaio completo, o caso de permissão concedida falhou. Duas leituras de orientação simuladas dependiam do tempo de resposta do navegador sob carga. O teste passou a controlar o relógio e verificar tanto o intervalo aceito de 90 ms quanto a rejeição de um par separado por 500 ms. A proteção do aplicativo continua em 450 ms. A execução original está em `regression-inicial.log` e os três cenários isolados passaram em `sensor-regression.log`.

### Resultado dos comandos

| Comando | Resultado | Registro na galeria extraída |
|---|---|---|
|`npm run typecheck`|Aplicação, worker e testes verificados sem erros.|typecheck.log|
|`npm test`|101 casos de leitura e compatibilidade, fluxos comprimidos e limites, seleção de ano, 21 testes do Node, Duo e 864.000 amostras de áudio passaram.|unit.log|
|`npm run build:pages` e `python3 test/check_pages.py`|Compilação local, rotas, arquivos estáticos, manifesto e políticas de segurança passaram.|build-final.log, pages.log|
|`npm run test:e2e`|60 passaram, 30 ignorados por configuração, zero falhas em 4,6 min. Chromium desktop e Android emulado tiveram 15 aprovações cada. Firefox, WebKit desktop e iPhone emulado tiveram 10 cada.|regression.log|
|`KEYKIN_MEDIA=1 npm run test:e2e -- --project=desktop-chromium`|16 passaram, três cenários de sensor exclusivos do Android foram ignorados. O teste adicional codificou e decodificou a versão silenciosa com 96 quadros.|media.log|

O ensaio de mídia repete os cenários do perfil desktop. As contagens são separadas. A configuração reserva a instalação offline e o acompanhamento da lupa para Chromium, a inspeção temporal, as seis personalidades e a assinatura para Chromium desktop e os três cenários de sensores para Android emulado. O Playwright usa movimento reduzido por padrão. A comparação, o encontro, os sensores e a sincronização também foram exercitados com animação ativa. O WebKit usou bibliotecas locais portáteis no Linux.

Para repetir os ensaios específicos, depois do build execute `python3 review.py --port 3000` e, em outro terminal, `node test/bond.mjs`, `node test/sync.mjs`, `node test/pocket-sensors.mjs`, `node test/reader-boundary.mjs` e `node test/transfer-offline.mjs`. Para reproduzir a comparação use a revisão `6ad52f5` na porta 4312. Os scripts salvam os resultados em `test-results/` ou na pasta local escolhida em `KEYKIN_OUT`. Os exemplos usam perfis fictícios.

### Entrega

A decisão 15 está atendida nesta rodada de revisão. O histórico anterior continua documentado em [revisao.md](revisao.md). A [matriz](vivo.md) mantém 01, 09 e 13 parciais até avaliar a experiência com pessoas e dispositivos físicos. O pacote de código contém a versão compilada, o histórico da branch, o patch completo e o patch incremental de `6ad52f5`. Na galeria de evidências, abra `evidence/index.html`. O servidor da versão privada só disponibiliza a aplicação compilada. As verificações das rotas e dos arquivos servidos estão em `service.json`.
