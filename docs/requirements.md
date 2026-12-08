# Requisitos — School Escape

## 1. Visão geral

School Escape é um jogo 2D de fuga escolar feito em HTML5 Canvas + JavaScript vanilla, sem engine ou dependências de runtime. O jogador explora a escola, coleta três chaves, usa frutas para encolher e atravessar dutos, evita alunos e cones de visão dos seguranças e alcança a saída.

## 2. Objetivo e regras

- **Objetivo:** coletar as 3 chaves, desbloquear a porta de saída e alcançar a área de saída.
- **Game Over imediato:** qualquer contato com aluno ou segurança encerra a partida na hora. Não existe sistema de vidas, checkpoint ou retorno ao spawn.
- **Vitória:** ocorre ao entrar em qualquer tile de saída (`99`) depois que a porta de saída foi desbloqueada pelas 3 chaves.
- **Portas:** as portas 1 e 2 são abertas ao se aproximar delas com a chave correspondente. A porta de saída abre automaticamente ao completar as 3 chaves.
- **Chaves:** cada chave é coletada uma única vez por partida. O HUD mostra `0/3` a `3/3`.
- **Frutas:** ao encostar em uma fruta, o jogador fica pequeno por 10 segundos. A fruta consumida reaparece após 15 segundos.
- **Dutos:** tiles de ventilação (`6`) só são atravessáveis no estado pequeno. O fim do efeito da fruta dentro de um duto reposiciona o jogador no ponto livre mais próximo.
- **Inimigos:** alunos patrulham waypoints; seguranças patrulham e perseguem ao detectar o jogador no cone de visão. Paredes bloqueiam a visão.
- **Sala 5:** possui uma fruta interna de respawn para impedir softlock de quem entra pelo duto antes de pegar a chave 2.

## 3. Controles

| Ação | Entrada |
|---|---|
| Mover | `W`, `A`, `S`, `D` ou setas |
| Reiniciar partida | `R` |
| Alternar som | Botão 🔊 no HUD |
| Reiniciar pelo HUD | Botão 🔄 no HUD |

O input usa `KeyboardEvent.code` (posição física da tecla), não `e.key`, e é limpo em `blur` e `visibilitychange`.

## 4. Estados do jogo

- `START`: tela inicial; o mundo fica estático depois do primeiro frame.
- `PLAYING`: atualização e renderização contínuas.
- `GAMEOVER`: overlay de derrota; mundo estático.
- `VICTORY`: overlay de vitória; mundo estático.

`resetRun()` reconstrói mapa, jogador, chaves, frutas, alunos, guardas, partículas, câmera, input e timers. `finishRun(result)` centraliza as duas transições finais com guarda contra dupla execução.

## 5. Requisitos de renderização e performance

- Loop com `dt` em segundos, limitado ao intervalo `[0, 0.1]`.
- Movimento, câmera e partículas independentes de FPS.
- HUD atualizado apenas quando os valores exibidos mudam.
- Mundo não é redesenhado continuamente em `START`, `GAMEOVER` ou `VICTORY`.
- Guardas fora da área da câmera não executam raycast de visão.
- Iluminação desenhada em canvas offscreen; `destination-out` nunca é aplicado no canvas principal.
- Canvas usa `devicePixelRatio` (limitado a 2) mantendo o espaço lógico de 960×600.
- Container responsivo preserva a proporção 16:10 e exibe aviso de experiência recomendada em desktop.

## 6. Requisitos de documentação e tooling

- `README.md` deve descrever o jogo real, controles e estrutura atuais.
- `docs/requirements.md`, `docs/architecture.md` e `docs/checklist.md` devem refletir a implementação.
- `npm run lint`: verificação de sintaxe e higiene básica dos scripts.
- `npm run typecheck`: `tsc --noEmit --allowJs --checkJs` nos contratos JSDoc.
- `npm test`: testes Vitest de integridade do mapa e alcançabilidade BFS.

## 7. Critérios de aceite da P1

1. Segurar duas teclas equivalentes (por exemplo `W` + `↑`) não deixa movimento preso ao soltar uma delas.
2. Trocar de aba/janela com tecla pressionada não deixa o jogador andando sozinho.
3. Não há lógica de confete congelado nem renderização contínua desnecessária nos estados finais.
4. Favicons 32×32 e 192×192 existem, são quadrados e estão referenciados no HTML.
5. Container cabe em telas menores sem distorcer e o canvas permanece nítido em telas de alta densidade.
6. Todos os waypoints de inimigos são caminháveis.
7. BFS alcança as 3 chaves e a saída nos estados normal e pequeno, com as portas necessárias abertas.
8. `npm run lint`, `npm run typecheck` e `npm test` passam.
