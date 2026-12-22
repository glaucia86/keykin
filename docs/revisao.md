# Keykin vivo · primeira revisão privada

Este registro descreve a primeira entrega. Veja a [segunda avaliação](refinamento.md) para as mudanças em gestos, fluidez, áudio e experiência móvel, com as medições atuais.

A versão está na branch local `feat/keykin-alive-review`. A base é `71c7a361446eb5d2d3e352b060e3d4a185f9bafe`. O anexo disponível continha as decisões. O ZIP da v2 e o commit privado `ceb7e46` não estavam disponíveis. Segui o caminho previsto para essa situação e implementei a partir do repositório. As comparações mostram a diferença para essa base.

**Comece pelo vidro.** Escolha Piko e ligue o som se quiser ouvir as respostas. Feche e abra o Local Air-Gap duas vezes. Na terceira, observe as mãos dele. Bata três vezes em pontos diferentes, com uma pausa curta e outra mais longa, e afaste o ponteiro.

## Roteiro de avaliação

1. Experimente **Boop** com Numa e Texi. Em **Play settings → Explore**, veja o que cada um faz fora da bancada. Em **Focus mode**, o personagem fica na bancada. A primeira visita roda com a preferência de movimento normal. Com redução de movimento, a chegada é discreta.
2. Ative **X-Ray** e pressione as teclas de 1 a 7. Examine o peito do Piko, a barriga do Mizu e o braço do Lubi. Use as setas horizontais para girar mantendo o alvo.
3. Abra **Create my Keykin → Only use ChatGPT on the web?** e cole o conteúdo de [first-2026.json](examples/first-2026.json) em **Use daily totals** para o ano de 2026. Ligue o alto-falante da cena antes de romper o lacre. Você também pode rever o nascimento em **My collection → Open box**.
4. Importe novamente os mesmos dados e depois [second-2026.json](examples/second-2026.json). Confira o serial nas duas edições e abra **Evolution Replay**. Nos exemplos testados, o arquétipo mudou de The Explorer para Weekend Warrior e o Kin Code mudou de B5C-8HZ para BJN-6HZ. O histórico guarda a aparência e a música. Para recriar a retrospectiva com números mensais, importe de novo o ano correspondente.
5. Em **Film studio**, escolha **Signature** e pare em 14,5 segundos. Troque o formato e a trilha antes de renderizar. **Play settings → Flip** permite repetir a inversão sem sensores. No aparelho, ative sensores somente se desejar.

Para testar sem rede, espere a indicação de disponibilidade offline em **Play settings**. Use o pacote local para uma avaliação independente da duração do ambiente privado. O botão **Copy link** conserva o endereço canônico do projeto. Como esta versão permanece privada, use **Bring to life** nesta cópia para experimentar os códigos novos. A versão pública anterior pode não reconhecer todos os novos traços.

## O que mudou e como foi revisado

### 1 · Presença

A home original exibia uma imagem até a primeira ação. A nova cena começa com o modelo animado quando há suporte e movimento permitido. A composição usa letras e teclas da página, uma base com luz e reflexos, café, luminária e o mesmo personagem Three.js do estúdio. As camadas do ambiente são desenhadas com CSS e Canvas. A luz acompanha o horário local do dispositivo. O histórico importado participa da aparência e da música.

A revisão corrigiu o encaixe da base dos botões no celular, colisões em largura intermediária e a concorrência entre aparições e texto. Confira os pares em `metrics/`, as 17 capturas em `encounters/` e o registro de ação, horário e botão clicável em `observations.json`.

### 2 · Atuação e privacidade

Uma escolha do usuário comanda o bloqueio de rede imediatamente. A animação pode hesitar sem alterar esse estado. A primeira reação é o susto, depois a desconfiança e, a partir do terceiro fechamento, o apoio com as duas mãos. As tentativas alternam entre levantar a base, usar o cabo e correr. Os gestos são calculados por pose, com os pulsos ligados à posição e à vibração da borda.

As gravações `live/glass.mp4`, `release.mp4` e `crew.mp4` mostram o ritmo, o dedo na parede, a abertura durante o esforço e a diferença entre as seis atuações. Corrigi o início da primeira resposta para eliminar um atraso desnecessário, afastei as falas do Zuro e do Texi da legenda e destaquei o parafuso do Lubi. As travessuras usam uma camada que não intercepta cliques.

### 3 · Anatomia e som

A lupa segue juntas projetadas, incluindo o cabo em rotação. Veja [os segredos e controles](rig.md) e os arquivos em `rig/`. O passeio `live/tour.mp4` passa por sete regiões, Spin, Dance, a travessura do Piko e a desmontagem. A assinatura musical determinística usa BPM, notas, instrumento e cadência. Os sete perfis foram sintetizados duas vezes, com igualdade amostra a amostra. O WAV em `identity/profiles.wav` reúne sete trechos de três segundos.

Conferi o áudio decodificado em estéreo. Na primeira batida, os níveis RMS esquerdo e direito foram 1.489 e 1.191, em unidades de 16 bits. Nas duas seguintes a direita foi mais forte. As três respostas internas têm menor amplitude e conservam o lado e os intervalos de 250 e 625 ms. O teste separado de precisão usou 147 e 369 ms. As cinco tomadas de interação começaram silenciosas.

### 4 · Memória e coleção

O leitor extrai somente os agregados necessários. Relatórios diários deixam olhos e antenas neutros porque faltam horários e durações. Os [critérios dos sete arquétipos](identity.md) determinam comportamento e instrumentos. O ano selecionado acompanha a retrospectiva e os créditos. Corrigi a restauração do ano quando a pessoa volta a uma edição arquivada.

O nascimento espera a abertura do lacre. A caixa e o holograma têm campos de identidade próprios. O GIF tem 40 quadros distintos e os PNGs têm transparência. A estante preservou o serial na passagem simulada para 2027. Houve transferência entre dois perfis isolados, recarga com IndexedDB, rejeição de uma cópia inválida sem perda da coleção e exclusão das memórias. O relógio simulado confirmou reencontro e quatro marcos distintos.

### 5 · Vídeos

A [direção dos filmes](film-studio.md) é compartilhada pela prévia e pelo exportador. O estúdio exige a escolha de estilo, permite revisar formato, áudio e crédito e mantém a prévia após cancelamento. O Recap original continua disponível. O envio nativo foi simulado. Nenhum conteúdo foi enviado a terceiros.

A galeria `films/index.html` reúne os 12 MP4 principais de 18 segundos, 432 quadros cada, nos formatos 720 × 1280, 720 × 720 e 1280 × 720, além de um Evolution Replay de 10 segundos com duas edições sintéticas reais da estante. O FFmpeg decodificou os 5.424 quadros dos 13 vídeos com áudio. O Chromium abriu e iniciou a reprodução de cada arquivo. A similaridade estrutural entre uma imagem da prévia e o quadro correspondente de cada filme variou de 0,986703 a 0,995557. O Signature foi comparado em 14,5 segundos. O MP4 silencioso adicional tem 96 quadros e nenhuma faixa de áudio.

### 6 · Celular e funcionamento offline

A PWA foi instalada, aberta offline em janela independente e removida em um perfil descartável do Chromium no Linux. A substituição do cache esperou a saída do último cliente da versão anterior. Foram mantidos 33 recursos estáticos, o serial e a edição no IndexedDB. O cache alheio ficou intacto. Testei a abertura do estúdio e o preparo de PNG sem rede. A transferência privada usa arquivo.

A simulação de sensores cobriu ausência, recusa, permissão, sacudida, duas inversões e recuperação. Corrigi a distinção entre o aparelho horizontal virado para a mesa e a inversão vertical. No ensaio de toque, a página inicialmente rolou 59 px durante o levantamento. Após a correção, ficou imóvel durante o arrasto e rolou 95 px no gesto comum. A lupa identificou olhos e barriga em dois pontos e a mão seguiu o toque no vidro.

## Medições e limites

Repeti as duas medições em sequência com Chromium, SwiftShader e janelas de 3,4 s. Os valores abaixo são de `metrics/before.json` e `metrics/after.json`. As medições anteriores no nível superior da pasta de evidências ocorreram sob cargas distintas. Os números variam com a disputa por CPU.

| Janela | Primeiro conteúdo visível | Transferência de recursos | Heap JS ao chegar | Heap JS em Dance | Chamadas de animação/s em Dance |
|---|---:|---:|---:|---:|---:|
| Desktop 1440 × 960, base | 844 ms | 1,805 MB | 2,94 MB | 12,36 MB | 4,56 |
| Desktop, atual | 480 ms | 1,918 MB | 10,07 MB | 11,83 MB | 4,46 |
| Celular 390 × 844, base | 408 ms | 1,756 MB | 2,96 MB | 12,20 MB | 4,27 |
| Celular, atual | 552 ms | 1,869 MB | 10,04 MB | 10,38 MB | 5,84 |

A presença imediata tem custo. A home carrega cerca de 113 KB adicionais e aloca cerca de 7 MB extras de heap antes da primeira interação. A base original ainda exibia o pôster nesse momento. A cena reduz a resolução quando os quadros demoram, pausa fora da tela e libera modelos e canais de áudio. A taxa de atualização por software ficou baixa. Os valores representam chamadas de `requestAnimationFrame` da janela. A fluidez, a bateria e a memória total da GPU precisam de medição em aparelhos reais.

- **Acessibilidade.** Verifiquei 13 larguras de 320 a 1440 px e seis estados com axe-core 4.10.3. Nenhuma violação automática nem colisão entre os elementos medidos. Ficaram verificações inconclusivas de contraste e atributos ARIA. Testei teclado, foco, Escape, pausa, redução de movimento, modo discreto e alternativa sem WebGL. Uma revisão com leitor de tela real continua pendente.
- **Som e vídeo.** As cinco gravações da página usam a interface real com o relógio simulado a 8 quadros/s e Web Audio renderizado em estéreo. O áudio de `tour` e `glass` foi calculado em uma segunda passagem, com os mesmos estados em todos os quadros. No reencontro, simulei oito dias sem visita e liguei o áudio no primeiro quadro. A gravação interativa do nascimento tem pausas de renderização e alinhamento sonoro aproximado, detalhado em `birth/LEIA-ME.md`. Os filmes usam composição a 24 Hz e poses a 12 Hz. O ambiente gerou H.264 com Opus a 48 kHz. Alguns reprodutores de MP4 exigem AAC. A alternativa AAC e a latência em alto-falantes reais continuam sem verificação. O renderizador de testes reaproveita poses iguais entre formatos.
- **Privacidade.** A importação não gerou consulta pública. A única consulta do teste de bloqueio recebeu uma resposta simulada de cancelamento no próprio clique, sem repetição após reconexão. O leitor preserva `sandbox="allow-scripts"`, `connect-src 'none'` e `worker-src blob:`. Somente o documento externo permite o service worker local. Os MP4 conservam horário de criação e dados de contêiner e codecs. Não encontrei mensagens, caminhos locais, nomes de projetos nem contagens nos metadados inspecionados. Caixa, passaporte e evolução podem identificar um Kin pelo serial e pelos traços. O backup privado é JSON sem criptografia. Os controles de armazenamento e exclusão estão descritos em [privacidade](privacy.md).
- **Escopo de validação.** A instalação pelo protocolo de teste selecionou explicitamente a janela independente. Os perfis iPhone e Android são emulações. Permissões, leituras de movimento e cancelamento de compartilhamento foram simulados. Falta validar vibração, sensores, instalação móvel, comportamento do menu nativo e resposta de pessoas à experiência. Não fiz postagens nem publicação. O trabalho de modelo, identidade e cinema ocorreu em paralelo e a matriz foi consolidada na integração.

## Reprodução dos testes

Use Node 24, npm e Python 3.9 ou superior. Playwright requer os navegadores e suas bibliotecas de sistema. Neste ambiente o WebKit usou bibliotecas locais complementares. FFmpeg e ffprobe são necessários para validar mídia.

| Comando | Resultado |
|---|---|
| `npm run typecheck` | Tipos da página, worker e testes aprovados. |
| `npm test` | 101 casos do leitor, streaming, limites, sinais, 20 testes estruturados, Duo, filme e 864.000 amostras do Recap aprovados. |
| `npm run build:pages` | Gerou `site/` localmente. |
| `python3 test/check_pages.py` | Rotas, recursos, políticas e manifest aprovados. |
| `npm run test:e2e` | 60 passaram em cinco perfis, 30 foram pulados por projeto, nenhuma falha. A execução levou 8,6 minutos. |
| `KEYKIN_MEDIA=1 npm run test:e2e -- --project=desktop-chromium` | 16 passaram e os 3 testes exclusivos do Android emulado foram pulados. Inclui MP4 silencioso real decodificado. |
| `node test/profiles.mjs` | 480 variações de aparência e sete assinaturas. |
| `node test/cache-update.mjs` | Troca de versão e recuperação local com o navegador offline. |

A configuração comum usa redução de movimento. Os testes de entrada e sensores e as gravações usam `no-preference`. O Playwright distribui os testes de interface entre Chromium, Firefox, WebKit, iPhone emulado e Android emulado. As exclusões por projeto vêm de cenários de WebGL, service worker, assinatura, relógio controlado e sensores que rodam em perfis específicos.

As execuções intermediárias em `e2e1.log` e `e2e.log` registram falhas anteriores. Corrigi o seletor ambíguo do aviso sem WebGL e ampliei o limite de tempo da jornada de identidade no WebKit. Repeti a suíte depois de trocar o ângulo da simulação de inversão. Durante a execução integrada, fiz um ajuste de toque e verifiquei o resultado com `touch.mjs`. O log principal é `regression.log`.

Para repetir as verificações focadas, use `python3 review.py --port 3000` e em outro terminal rode `node test/network.mjs`, `node test/install.mjs` e `node test/touch.mjs`. O teste de instalação cria e remove o app em um perfil isolado. Para os roteiros visuais, sirva `site/` com `python3 -m http.server 4313 --directory site --bind 127.0.0.1`. Execute `node test/encounters.mjs` e `node test/record-living.mjs glass`, repetindo o último com `release`, `crew`, `tour`, `mobile` e `reunion`. Depois use `python3 test/verify_live.py`. Para a auditoria, defina `KEYKIN_AXE` como o caminho local de `axe.min.js` e rode `node test/accessibility.cjs`. Para comparar builds, sirva também a base na porta 4312 e rode `node test/measure.cjs before 4312` e `node test/measure.cjs after 4313`. Os filmes têm [roteiro próprio](film-studio.md).
