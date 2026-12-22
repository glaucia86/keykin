# Keykin vivo · especificação local e plano de aceite

Base limpa `71c7a361446eb5d2d3e352b060e3d4a185f9bafe`. O anexo recebido é o documento de produto. Não havia ZIP, bundle, patch nem o objeto ceb7e46 no clone. A v2 descrita no documento não é a linha de base. Antes de editar, geramos a base com Node 24, npm ci e build:pages. O pacote de avaliação contém before*.png e before.json, com home e estúdio a 1440×960 e 390×844. No Chromium por software a home ficou no pôster até a interação, 4,38 e 8,44 callbacks de animação por segundo durante Dance. Comparar no mesmo ambiente. Essa taxa não mede uma GPU física.

## Arquitetura e tarefas locais

1. Compartilhar uma direção de cena entre home e bancada. A tela 2D compõe o ambiente e o canvas de Three continua responsável pelo personagem. Usar tempo de apresentação, dimensões reais da letra e sobreposição pelo próprio glifo. A entrada deve parar com a primeira ação. Cobrir sete horários locais, pausa e dois tamanhos de tela.
2. Centralizar encontros, travessuras e temporização da cúpula. Separar o bloqueio de rede síncrono do movimento interpolado. Conservar tempos relativos e coordenadas das batidas até a resposta ou abertura. Dar prioridade a comandos explícitos, restringir travessuras a períodos ociosos, sem mudar áreas de clique. Registrar os três fechamentos e os seis estilos de atuação.
3. Projetar juntas no mesmo quadro do modelo, com lupa acessível e revelação progressiva. Produzir PCM local versionado usado por dança e filmes. Somente o controle de som ativa áudio ao vivo. Medir repetibilidade, separação estéreo, sete alvos e segredos.
4. Extrair apenas agregados no leitor isolado. Versionar traços e assinatura da edição separadamente da identidade e do histórico privado. Validar toda restauração antes da troca, com IndexedDB opcional. Conferir reimportação, 2027, quatro marcos, montagem, lacre e passaporte. Fazer exportação pública por lista explícita de campos.
5. Usar o mesmo desenho parametrizado por tempo para prévia e codificação. Verificar 432 quadros, áudio, 3 formatos × 4 roteiros, cancelamento, ocultação de totais e evolução com duas edições. Manter Recap, Duo, Key Rush, yearbook, Holo Card e links.
6. Limitar o service worker aos arquivos estáticos do build e versionar pelo conteúdo. A API do GitHub fica fora do cache. Ativar sensores e vibração por escolha explícita. Testar offline, ausência de WebGL, transferência local, teclado, permissão, retorno da inversão e limpeza dos recursos.

O leitor em iframe sandbox e worker permanece sem acesso à rede. Usar somente dados sintéticos. A operação 15 inclui revisão, commits locais e entrega em arquivo sem publicação. Cada linha da matriz registra o estado demonstrável. O plano admite trabalho paralelo nas áreas independentes, com integração, validação e correções na mesma branch.

## Matriz de rastreabilidade

|Decisão|Esperado|Inicial e lacuna encontrada|Fase|Teste e evidência prevista|Final|
|---|---|---|---|---|---|
|01|Personalidade, cinema, tato|parcial · poses interativas após ativação, sem acolhimento|1|comparação home antes e depois|não verificado|
|02|Entrada interrompível e retornos|ausente · pôster até evento em play.ts|1|relógio simulado e gravação da entrada|não verificado|
|03|Vidro com memória e ritmo|parcial · hardware.ts bloqueia novas chamadas, desativa chave em requisição e só interpola a posição|2|fechamentos, ritmo e aborto de rede|não verificado|
|04|Seis temperamentos e timbres|parcial · crew só troca aparência e altura sonora|2–3|seis gestos, vozes e segredos|não verificado|
|05|Anatomia espacial|parcial · loupe.ts amplia wireframe sem regiões semânticas|3|sete partes, rotação, áudio|não verificado|
|06|Bancada responsiva à ação|parcial · ornamentos fixos e iluminação manual|1|dia, noite, giro, dança e scanner|não verificado|
|07|Máquina, abertura e embalagem|parcial · prévia dos seis, importação abre retrospectiva|4|importação, lacre, nascimento, PNG|não verificado|
|08|Traços, arquétipo e passaporte|parcial · art.ts usa média de tokens e semente para traços|4|perfis, cartão e identidade|não verificado|
|09|Assinatura reproduzível|parcial · score.aac fixo e efeitos ligados ao nome|3|comparar PCM, silêncio e canais|não verificado|
|10|Quatro filmes e compartilhamento|parcial · film.ts oferece Recap vertical|5|grade 4×3, decodificação e prévia|não verificado|
|11|Vínculo e memória local|ausente · sem histórico ou marcos|4|retorno, backup inválido e exclusão|não verificado|
|12|Edições e evolução|ausente · leitor e datas fixos em 2026|4–5|2027, deduplicação e Replay|não verificado|
|13|Companheiro de bolso|parcial · manifest, toque e links existentes, sem recarga offline e sensores|6|instalabilidade, transferência, inversão e toque|não verificado|
|14|Travessuras na página|ausente · apenas batida ociosa no palco|2|foco, rolagem e alvos fixos|não verificado|
|15|Revisão e entrega privada|não verificado · sem artefatos da v2|1–6|logs, pacote, diff e histórico locais|não verificado|
