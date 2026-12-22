# Keykin vivo · especificação local e plano de aceite

Base limpa `71c7a361446eb5d2d3e352b060e3d4a185f9bafe`. O anexo recebido é o documento de produto. Não havia ZIP, bundle, patch nem o objeto ceb7e46 no clone. O diagnóstico parte do repositório indicado no documento. Antes de editar, geramos a base com Node 24, npm ci e build:pages. O pacote de avaliação contém before*.png e before.json, com home e estúdio a 1440×960 e 390×844. No Chromium por software a home ficou no pôster até a interação, 4,38 e 8,44 callbacks de animação por segundo durante Dance. Comparar no mesmo ambiente. Essa taxa não mede uma GPU física.

## Arquitetura e tarefas locais

1. Compartilhar uma direção de cena entre home e bancada. A tela 2D compõe o ambiente e o canvas de Three continua responsável pelo personagem. Usar tempo de apresentação, dimensões reais da letra e sobreposição pelo próprio glifo. A entrada deve parar com a primeira ação. Cobrir sete horários locais, pausa e dois tamanhos de tela.
2. Centralizar encontros, travessuras e temporização da cúpula. Separar o bloqueio de rede síncrono do movimento interpolado. Conservar tempos relativos e coordenadas das batidas até a resposta ou abertura. Dar prioridade a comandos explícitos, restringir travessuras a períodos ociosos, sem mudar áreas de clique. Registrar os três fechamentos e os seis estilos de atuação.
3. Projetar juntas no mesmo quadro do modelo, com lupa acessível e revelação progressiva. Produzir PCM local versionado usado por dança e filmes. Somente o controle de som ativa áudio ao vivo. Medir repetibilidade, separação estéreo, sete alvos e segredos.
4. Extrair apenas agregados no leitor isolado. Versionar traços e assinatura da edição separadamente da identidade e do histórico privado. Validar toda restauração antes da troca, com IndexedDB opcional. Conferir reimportação, 2027, quatro marcos, montagem, lacre e passaporte. Fazer exportação pública por lista explícita de campos.
5. Usar o mesmo desenho parametrizado por tempo para prévia e codificação. Verificar 432 quadros, áudio, 3 formatos × 4 roteiros, cancelamento, ocultação de totais e evolução com duas edições. Manter Recap, Duo, Key Rush, yearbook, Holo Card e links.
6. Limitar o service worker aos arquivos estáticos do build e versionar pelo conteúdo. A API do GitHub fica fora do cache. Ativar sensores e vibração por escolha explícita. Testar offline, ausência de WebGL, transferência local, teclado, permissão, retorno da inversão e limpeza dos recursos.

O leitor em iframe sandbox e worker permanece sem acesso à rede. Usar somente dados sintéticos. A operação 15 inclui revisão, commits locais e entrega em arquivo sem publicação. Cada linha da matriz registra o estado demonstrável. A primeira rodada integrou áreas independentes em paralelo. A segunda seguiu a ordem de revisão descrita em [refinamento.md](refinamento.md).

## Matriz de rastreabilidade

|Decisão|Esperado|Inicial e lacuna encontrada|Fase|Teste e evidência na pasta evidence|Final|
|---|---|---|---|---|---|
|01|Personalidade, cinema, tato|parcial · poses interativas após ativação, sem acolhimento|1|before-desktop.png, after-mobile.png, live/crew.mp4 e films/Signature-portrait.mp4. Na segunda avaliação, bond/bond.mp4, bond/samples.json, compare/compare.mp4, before/summary.json e final-motion/summary.json demonstram olhar, três carinhos, reencontro e fluidez. A percepção do vínculo continua em avaliação.|parcial|
|02|Entrada interrompível e retornos|ausente · pôster até evento em play.ts|1|encounters/00-first-{peek,hide,wave}.png, sete horários em observations.json e interrupção em living.spec.mts|atendido|
|03|Vidro com memória e ritmo|parcial · hardware.ts bloqueia novas chamadas, desativa chave em requisição e só interpola a posição|2|live/glass.mp4, live/release.mp4, rig/joints.txt, privacy.json, hardware.mts e living.spec.mts. Três prisões, eco, arrasto, abertura e aborto da rede.|atendido|
|04|Seis temperamentos e timbres|parcial · crew só troca aparência e altura sonora|2–3|live/crew.mp4, seis imagens explore-* em encounters e seis *-xray.png em rig. Curvas de pose em rig.mts.|atendido|
|05|Anatomia espacial|parcial · loupe.ts amplia wireframe sem regiões semânticas|3|live/tour.mp4, rig/*-scanner.png, rig.spec.mts e teste das articulações. Rotação, foco, teclado e toque.|atendido|
|06|Bancada responsiva à ação|parcial · ornamentos fixos e iluminação manual|1|encounters/06-wake.png a 23-sleepy.png, live/tour.mp4, before-*.png, after-*.png e accessibility.json. O cenário usa camadas 2D e o personagem 3D.|atendido|
|07|Máquina, abertura e embalagem|parcial · prévia dos seis, importação abre retrospectiva|4|birth/birth-interactive.mp4, films/Box.png e lab.spec.mts. Lacre acionável, som, pular e rever.|atendido|
|08|Traços, arquétipo e passaporte|parcial · art.ts usa média de tokens e semente para traços|4|identity/profiles.json, films/Passport.gif e Passport.png, birth/passport-screen.png. Sete perfis e 480 combinações.|atendido|
|09|Assinatura reproduzível|parcial · score.aac fixo e efeitos ligados ao nome|3|identity/profiles.wav, live/audio.json e films/verification.json. Assinaturas idênticas na repetição. Segunda avaliação em final-sync/clocks.json e films/waveform.json com travamento, interrupção, mudança de BPM e decodificação do MP4. A sincronia perceptiva em aparelhos reais continua pendente.|parcial|
|10|Quatro filmes e compartilhamento|parcial · film.ts oferece Recap vertical|5|films/index.html, verification.json, chromium-playback.json, collectibles.json e lab.spec.mts. Grade completa e simulação de cancelamento.|atendido|
|11|Vínculo e memória local|ausente · sem histórico ou marcos|4|live/reunion.mp4, identity/milestones.json, identity/*-desktop.png e identity.spec.mts. Quatro marcos, reencontro, restauro, rejeição e exclusão.|atendido|
|12|Edições e evolução|ausente · leitor e datas fixos em 2026|4–5|identity/collection-mobile.png, identity/years.log, arquivos sintéticos e films/Evolution-portrait.mp4. Duas edições, mesmo serial e ano restaurado.|atendido|
|13|Companheiro de bolso|parcial · manifest, toque e links existentes, sem recarga offline e sensores|6|installation.json, cache-update.json, identity.spec.mts, live/mobile.mp4, touch.json e sensors.log. Instalação no Chromium Linux. Segunda avaliação em sensors/sensors.json, transfer/transfer.json, isolation.json e touch.json. Reabertura fria e transferência sem rede verificadas. Sensores, vibração e telas móveis simulados.|parcial|
|14|Travessuras na página|ausente · apenas batida ociosa no palco|2|encounters/explore-*.png, observations.json e living.spec.mts. Seis alvos, controle livre e Focus Mode.|atendido|
|15|Revisão e entrega privada|não verificado · sem artefatos da v2|1–6|refinamento.md registra as verificações por fase deste ciclo. Histórico local, diff, pacote executável, galeria e limites de teste. A primeira integração paralela permanece registrada em revisao.md.|atendido|

A [segunda avaliação privada](refinamento.md) documenta as novas verificações das decisões 01, 09, 13 e 15. Os arquivos citados nessa revisão ficam na raiz das evidências novas. O material anterior permanece em primeira/.

## Referências de implementação

- [Movimento, contatos e juntas projetadas](rig.md)
- [Sinais disponíveis, classificação, datas e formato do Kin Code](identity.md)
- [Direção, trilhas e formatos](film-studio.md)
- [Fronteiras do leitor, persistência e arquivos públicos](privacy.md)
- [Revisão por fase, ambiente, resultados e limites](revisao.md)

A matriz usa “atendido” quando há uma implementação e uma demonstração do comportamento essencial no navegador. A avaliação estética e a resposta emocional ficam abertas. “Parcial” identifica uma parte da decisão que a demonstração não permite confirmar integralmente. As evidências referem-se a dados sintéticos. A pasta de mídia acompanha o pacote de avaliação em arquivo separado.
