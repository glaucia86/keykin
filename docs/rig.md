# Keykin · rig, contato e raio-X

A malha é procedural. Os materiais, os relevos da carcaça e os emissores do visor são gerados localmente. O cache do modelo considera cor dos olhos, textura, antena e acessórios. Os marcos acrescentam um brinco dourado na primeira semana, uma pulseira aos 30 dias, uma estrela no peito na interação 100 e um chapéu no aniversário. A ausência de sinais de sessão deixa a carcaça lisa e o visor neutro.

## Atuação

Cada exposição de `src/kin.ts` recebe uma pose absoluta de `src/expression.ts`. O relógio de apresentação governa mãos, articulações, olhos, cabo e luzes. O pulso de emoção é temporário e a referência de BPM permanece intacta. As curvas diferenciam a inclinação curiosa do Piko, o recuo da Numa, a oscilação suave do Mizu, os gestos rápidos do Texi, o olhar lateral do Zuro e o balanço atrasado do Lubi.

| Arquétipo | Movimento observável |
|---|---|
| Night Owl | Pálpebras baixas e cabeceio lento |
| Early Builder | Postura ereta e salto a cada pulso |
| Burst Coder | Rajadas de acionamento da tecla |
| Weekend Warrior | Passos laterais e braço levantado |
| The Consistent | Cabeça e corpo marcam o compasso |
| The Explorer | Olhar e giro percorrem a cena |
| Deep Diver | Inclinação para frente e olhar concentrado |

A partir do terceiro fechamento, a borda hesita entre 0,48 e 1,47 segundo. O aro e os pulsos recebem a mesma vibração. A posição de contato é calculada a partir da altura efetiva da cúpula. O pistão metálico se estende a partir do ombro após a transformação do tronco. A animação passa por inspeção, aproximação, busca de fresta, tentativa de levantar a base ou usar o cabo ou correr, queda sentada e pedido de acesso. O rig só lê a posição da cúpula. O controle de rede é independente.

Gestos na tela usam projeção inversa do ponto no plano de contato. Em uma inversão, os cotovelos se projetam para fora do capacete e as mãos seguram o topo da área de desenho. A camada de página posiciona esse desenho na borda superior da tela. A segunda inversão antecipa o apoio. A volta inclui queda, compressão do corpo, apoio sentado, ajuste da tecla e mudança de expressão.

## Como examinar

No botão **X-Ray** ou com foco no personagem, use os números da tabela. As setas verticais percorrem as regiões. As horizontais giram o brinquedo. Arraste pelo modelo para examinar pelo toque. Esc fecha a lupa.

| Tecla | Componente | Segredo |
|---|---|---|
| 1 | Processador | Texi aquece o chip. Zuro digita num terminal fictício. |
| 2 | Sensor óptico | O foco acompanha a lente. |
| 3 | Coração | Piko tem uma bateria no coração. Numa tem uma estrela pulsante. |
| 4 | Bateria | Mizu guarda um aquário. |
| 5 | Servo | O parafuso de Lubi se solta. |
| 6 | Mola | A compressão acompanha o teste de equilíbrio. |
| 7 | USB | Pontos luminosos mostram o fluxo do sinal. |

O ponto óptico de cada peça é transformado pela matriz de mundo e pela câmera do quadro atual. Os esquemas animados da lente são desenhados em Canvas sobre a malha 3D. A seleção por ponteiro usa a proximidade dos pontos projetados. A lente se mantém presa à peça enquanto o ponteiro permanece parado. A projeção permite examinar uma peça mesmo quando outra a encobre durante um giro. Em telas estreitas a lente se desloca para dentro do palco e a amostra continua centrada na peça. Após seis quadros lentos, o shader desenha a malha e o sombreado em uma única passagem auxiliar. O leitor de tela recebe o componente, segredo e dado pertinente do passaporte.

## Verificação

- `node test/rig.mts` exercita 24 amostras do contato do aro, posições de toque no espaço 3D, curvas de seis personalidades e sete arquétipos e as duas inversões.
- `KEYKIN_EVIDENCE=1 npx playwright test --config=test/playwright.config.mts rig.spec.mts --project=desktop-chromium --project=android-chromium` registra os sete componentes nas duas telas, o giro e os seis segredos no desktop. As capturas usam a configuração de movimento reduzido. O aparelho Android é emulado.
- `test/encounters.mjs` usa o Chromium em 1320 × 920 com movimento habilitado e relógio simulado em UTC. Recarrega a mesma aba às 01h30, 06h30, 09h30, 12h30, 15h30, 19h30 e 23h30. Registra a primeira visita, o retorno do café ao teclado e as seis travessuras acionadas pelo menu de brincadeiras. Verifica o estado da cena, o acesso ao botão de criação e erros de página. As 17 capturas e `observations.json` ficam em `test-results/encounters` por padrão.

Para reproduzir as capturas de encontros, execute `npm run build:pages` e inicie o servidor local com `python3 test/serve_pages.py`. Em outro terminal execute `KEYKIN_URL=http://127.0.0.1:4173/keykin/ node test/encounters.mjs`.
