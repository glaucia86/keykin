# Keykin · segunda avaliação privada

O ponto de partida é a versão privada `6ad52f5`. A mesma branch continua local. Os arquivos da primeira entrega permanecem separados. Para cada etapa, a gravação usa apenas demonstração ou atividade fictícia. Medições de tempo usam relógio real. O relógio de calendário é controlado para comparar as mesmas cenas.

## Critérios e ordem

1. **01 · Fluidez e afeto.** Comparar a chegada, repouso, Dance e Spin com o mesmo Chromium nos dois tamanhos. Medir poses processadas pelo motor 3D e o percentil 95 do intervalo entre elas. Revisar a saudação, direção do olhar, a reação a carinho repetido e a despedida do abraço, inclusive em silêncio e com movimento reduzido.
2. **09 · Sincronização.** Verificar a referência de tempo da dança, das luzes, da prévia e da trilha. Forçar travamentos curtos, interrupções, retomadas e som desligado. Separar o que se mede no sinal digital da latência física.
3. **13 · Dispositivos móveis.** Verificar o uso offline e a transferência e exercitar o toque, cancelamentos e leituras de movimento realistas. Verificar o que acontece ao sair, voltar ou interromper uma inversão. Separar emulação de aparelho real.
4. **15 · Revisão final.** Registrar resultados e estado por etapa antes de passar à próxima. Conferir documentação, acessibilidade, privacidade, testes de regressão e integridade dos dois pacotes. Sem envio, publicação ou modificação do repositório remoto.

## Referência inicial

Chromium em Linux, SwiftShader, sem outras animações de teste concorrentes. A versão anterior, na mesma sessão, gerou 10,75 e 11,60 poses/s na entrada, 10,55 e 15,61 na dança (desktop e celular emulado). A dança chegou a 162 chamadas de desenho e 27.874 triângulos por pose. A medição inclui a inicialização na entrada. O modo suave foi selecionado explicitamente após a chegada em ambas as versões. Os dados brutos estão em `before/`. O contador mede submissões da cena ao WebGL. Não mede a frequência física do painel.
