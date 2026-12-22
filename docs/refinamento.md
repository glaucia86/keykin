# Keykin · segunda avaliação privada

O ponto de partida é a versão privada `6ad52f5`. A mesma branch continua local. Os arquivos da primeira entrega permanecem separados. Para cada etapa, a gravação usa apenas demonstração ou atividade fictícia. Medições de tempo usam relógio real. O relógio de calendário é controlado para comparar as mesmas cenas.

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
| 1440 × 960 · Chegada | 10,75 → 19,02 | 121 → 76 |
| Repouso suave | 12,10 → 20,30 | 96 → 60 |
| Dance | 10,55 → 17,54 | 123 → 75 |
| Spin | 13,07 → 23,77 | 89 → 56 |
| 390 × 844 · Chegada | 11,60 → 23,51 | 96 → 59 |
| Repouso suave | 18,19 → 23,97 | 64 → 53 |
| Dance | 15,61 → 19,19 | 77 → 65 |
| Spin | 17,30 → 20,99 | 67 → 67 |

Uma amostra de cada sequência em cada versão, sem outra renderização simultânea. O modo inicial mudou de 12 fps para Smooth, preservando a opção de 12 fps. A primeira pose no desktop levou 269 ms contra 176 ms antes, e no celular 180 ms contra 178 ms. O ganho medido é durante a animação e não no arranque. O menor tamanho do buffer ao vivo foi de 304 px no desktop e 256 px no celular durante Dance. O limite é adaptativo com recuperação gradual e pode suavizar bordas em dispositivos lentos. A lupa mantém um mínimo de 360 px quando há espaço. A resolução do filme não é reduzida. O visor desenha primeiro, as caixas compartilham vértices e os 68 confetes viajam em cinco lotes, preservando os 27.874 triângulos e reduzindo o pico de 162 para 99 chamadas na dança. Arquivos em `before` e `after`, gerados com `KEYKIN_OUT=... node test/motion-bench.mjs PORTA`.

`npm test` inclui a verificação de que cada uma das seis poses retorna à mesma geometria de repouso após acenar, abraçar, receber carinho e rir. `KEYKIN_MOVIE=1 KEYKIN_OUT=... node test/bond.mjs 3000` usa relógio controlado para inspecionar o gesto em silêncio e avançar oito dias na mesma sessão. Cada quadro de `bond/bond.mp4` vem do navegador, amostrado a 24 fps. A cadência do vídeo é independente da medição acima. Os registros em `bond/samples.json` e nas imagens incluem o celular com movimento reduzido.

## 09 · Música e imagem

Dance acompanha o tempo do Web Audio desde o início efetivo da fonte. Quando a música é desativada, o tempo monotônico mantém a continuidade. O BPM inteiro da edição orienta a dança, os impactos, o peito e a iluminação. O raio-X acerta a fase do coração no primeiro pulso sonoro. Um carinho, troca de personagem, fechamento do vidro ou saída do palco interrompem a música de Dance. Na abertura interativa a assinatura começa aos 10 s e para com a cena. Evolution passa a usar no corpo e no áudio a mesma origem para cada edição. Na prévia, tocar, pausar e buscar preservam a posição. Se o áudio não inicia, a imagem continua sozinha.

- `KEYKIN_OUT=... node test/sync.mjs` instrumenta o Web Audio real, a entrada de desenho do Kin e a atualização do cursor após pintar a prévia. Três bloqueios de 410 ms, silêncio antes de ligar o som, duas interrupções de Dance, pausa e retorno a 5,5 s. O maior erro de fase do coração foi inferior a 10⁻⁷ ciclo. As quatro fontes iniciadas foram interrompidas. Dados em `sync/clocks.json`.
- Um primeiro ensaio mostrou 159,64 ms de diferença máxima ao concluir o desenho da prévia. Após detectar pintura lenta, somente o modelo 3D em reprodução usa até 336 px. Pausa, busca e exportação mantêm a definição original. Na segunda medição a diferença máxima ficou em 89,98 ms na prévia (26 amostras) e 11,61 ms na dança (31 amostras). Ambas as medianas foram zero na resolução do relógio do navegador. Os ensaios medem pontos do software, sem incluir o painel, o alto-falante ou o Bluetooth.
- `test/render-lab.mjs` exportou o Evolution de duas edições fictícias. `python3 test/verify_films.py PASTA --partial` decodificou os 240 quadros a 24 fps e conferiu imagem, áudio e metadados. SSIM 0,995546 entre prévia e vídeo aos 6 s. `KEYKIN_OUT=... node test/check-music.mjs` recriou as duas edições e comparou seis janelas da trilha Opus decodificada com a síntese original a 48 kHz. Diferença máxima de duas amostras (0,042 ms) e correlação mínima de 0,99785, incluindo a passagem de 82 para 134 BPM. Ver `films/Evolution-portrait.mp4` e `films/waveform.json`.
