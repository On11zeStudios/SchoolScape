# Checklist — School Escape

## Status das fases

- [x] **P0 concluída:** timestep, velocidades por segundo, reset completo, saída/Sala 5, fim de partida centralizado, waypoints e iluminação offscreen.
- [x] **P1 concluída:** input por `Set`/`code`, estados finais estáveis, otimizações de loop/HUD/culling, favicons, responsividade, documentação e tooling.
- [x] **Higienização final concluída:** asset obsoleto removido, código morto removido e repositório Git inicializado.
- [x] **P2.0 — Balanceamento histórico:** seguranças do corredor principal reduzidos de 3 para 1; substituído pelo balanceamento da Escola Completa.
- [x] **Entrega 1 — Ranking JSON implementada:** servidor Node nativo, API, fallback local, modal e exportação.
- [x] **Entrega 2 (Entrega A) — Escola Completa implementada:** mapa 64 × 48, 5 chaves/portas/dutos, 27 NPCs, Professor, HUD e testes.
- [x] **Entrega 2 (parte B) — escala:** update de NPCs fora da câmera a 15 Hz e teste de estresse de update.
- [ ] **Opcional futuro:** buckets espaciais por setor e cache de chunks pré-renderizados.
- [x] **v1.1.0:** versão, `npm start`, README e testes atualizados.
- [x] **v1.1.0 (identidade):** código reorganizado em `src/`, Tailwind CSS via CDN, favicon SVG e decisões registradas.
- [x] **Mobile:** overlay de orientação, joystick virtual analógico e ajustes responsivos de HUD/modais.

## Gameplay e input

- [x] Movimento com `W`, `A`, `S`, `D` e setas.
- [x] Input por `KeyboardEvent.code` em `Set`.
- [x] Duas teclas equivalentes não travam o movimento.
- [x] Input limpo em `window.blur` e `visibilitychange`.
- [x] `R` reinicia a partida.
- [x] Botão 🔄 do HUD reinicia a partida.
- [x] Botão 🔊 alterna o som.
- [x] Game Over imediato ao tocar aluno, professor ou segurança.
- [x] Sem sistema de vidas/checkpoint.
- [x] 5 chaves coletáveis (Vermelha, Azul, Verde, Dourada, Crachá Master).
- [x] 5 portas por ID (`101`–`105`) abrem com a chave correspondente por proximidade.
- [x] Porta 5/Saída destrancada automaticamente ao completar 5/5.
- [x] HUD com cinco slots coloridos e contador `0/5`–`5/5`.
- [x] Toast informa a chave coletada, a porta que ela abre e a saída destrancada.
- [x] Frutas encolhem por 10 s e reaparecem após 15 s.
- [x] Dutos só passam no estado pequeno.
- [x] Grades unidirecionais bloqueiam entrada pelo lado errado e permitem saída.
- [x] Fim do shrink dentro do duto libera o jogador sem loop infinito.
- [x] 10 frutas distribuídas para evitar softlock antes dos dutos.

## Render e performance

- [x] `dt` em segundos com clamp duplo `[0, 0.1]`.
- [x] Velocidades do jogador, alunos, guardas, câmera e partículas independentes de FPS.
- [x] HUD com dirty check.
- [x] Mundo não é redesenhado continuamente em `START`, `GAMEOVER` e `VICTORY`.
- [x] Culling de guardas e professores antes do raycast do cone de visão.
- [x] Culling de cones/desenho de NPCs fora da câmera.
- [x] Iluminação em canvas offscreen com `destination-out` somente no buffer auxiliar.
- [x] Canvas com `devicePixelRatio` limitado a 2.
- [x] Container responsivo mantendo 16:10.
- [x] Aviso de experiência recomendada em desktop.
- [x] Favicons quadrados 32×32 e 192×192 referenciados no HTML.

## Mapa e inimigos

- [x] Grid 64 × 48 retangular com largura uniforme.
- [x] 17 setores: salas 1–4, Sala dos Professores, Biblioteca, Pátio, Banheiros, Cozinha, Refeitório, Diretoria, Secretaria, Quadra e Saída.
- [x] Spawn do jogador caminhável.
- [x] Chaves, frutas e tiles de saída caminháveis com portas abertas.
- [x] Waypoints de alunos, professores e guardas caminháveis.
- [x] Alunos, professores e guardas não atravessam paredes.
- [x] BFS alcança as 5 chaves, frutas e saída nos estados normal e pequeno com portas abertas.
- [x] BFS de estado `(tile, chaves, pequeno)` preserva a ordem das 5 chaves.
- [x] Nenhuma chave fica atrás da própria porta.
- [x] Professores têm cone 120°/200 px, pausa de 1,5 s e leash de setor.
- [x] 15 alunos, 7 professores e 5 seguranças = 27 NPCs.
- [x] Grades unidirecionais validadas por teste.
- [x] Duto C livre nos dois sentidos no estado pequeno.

## Estados finais

- [x] `finishRun(result)` centraliza vitória e derrota.
- [x] Guarda contra dupla execução (`state !== 'PLAYING'`).
- [x] `update()` retorna imediatamente após o fim.
- [x] As duas telas são ocultadas antes de ativar somente a correta.
- [x] Confete congelado removido.
- [x] Tempo final nunca negativo.

## Balanceamento da Escola Completa

- [x] Um segurança no Corredor Norte e um no Corredor Sul.
- [x] Guardas na Biblioteca, no Pátio e na Diretoria.
- [x] 7 professores com pausa e leash de setor.
- [x] 15 alunos distribuídos pelos ambientes.
- [x] Teste automatizado fixa `15/7/5` e um guarda por corredor.
- [x] Waypoints dos 27 NPCs caminháveis.
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes após o ajuste.

## Documentação

- [x] `README.md` atualizado com mecânicas reais e controles.
- [x] `docs/requirements.md` criado.
- [x] `docs/architecture.md` criado.
- [x] `docs/checklist.md` criado.
- [x] Promessas desatualizadas removidas do README (vidas, sprites externos, 4 arquivos JS).

## Higienização final

- [x] `assets/favicon.png` obsoleto (1,6 MB) removido.
- [x] `KeyItem.label` removido (propriedade sem uso).
- [x] Bloco inalcançável da porta 12 removido do `update()`.
- [x] Condição redundante da vitória simplificada.
- [x] `Player.reset()` e `ParticleSystem.reset()` mortos removidos.
- [x] Propriedades não utilizadas `Player.vx` e `Player.vy` removidas.
- [x] Teste de mapa atualizado para identificar chaves por `id`.
- [x] Repositório Git inicializado com `node_modules/` ignorado.
- [x] Commit inicial criado.

## Tooling e validação

- [x] `package.json` com scripts `lint`, `typecheck` e `test`.
- [x] `tsconfig.json` com `allowJs`, `checkJs` e `noEmit`.
- [x] JSDoc nos contratos principais.
- [x] Vitest configurado.
- [x] Teste de integridade do mapa.
- [x] Teste BFS de chaves/saída normal e pequeno.
- [x] `npm run lint` passando.
- [x] `npm run typecheck` passando.
- [x] `npm test` passando.

## Entrega 1 — Ranking JSON

- [x] Modal de vitória solicita nome (2–15 caracteres) e mostra `MM:SS.mmm`.
- [x] Nome sanitizado contra HTML; renderização via `textContent`.
- [x] Contrato `{ id, name, timeMs, formattedTime, date }` implementado.
- [x] Ordenação por `timeMs` com desempate determinístico.
- [x] Top 10 exibido após salvar.
- [x] `GET /api/ranking` e `POST /api/ranking` implementados em Node.js nativo (`server.js`).
- [x] Persistência atômica em `data/ranking.json` com fila de escrita.
- [x] Validação de nome/tempo repetida no servidor.
- [x] Fallback `localStorage` + selo “Ranking local”.
- [x] Exportação de `ranking.json` por download.
- [x] Testes de validação, XSS, ordenação, Top 10, escrita concorrente e JSON corrompido.
- [x] Acessibilidade do modal (`role="dialog"`, `aria-modal`, `Esc`, `aria-live`).
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes.
- [ ] Foco preso (focus trap) completo — `Esc` e foco inicial já implementados.

## Entrega 2 — Escola Completa (Entrega A)

- [x] Grid 64 × 48 com corredores de 3 tiles.
- [x] Salas 1–4, Diretoria, Secretaria, Sala dos Professores, Biblioteca, Banheiros M/F/Funcionários, Refeitório/Cantina, Pátio, Quadra e Saída.
- [x] Mapa orientado a dados em `src/data/levelData.js`, carregado antes de `src/map.js`.
- [x] Portas por ID (`101`–`105`) e tiles nomeados.
- [x] Grade unidirecional (tile `7`) para dutos.
- [x] 5 chaves, 5 portas e 5 dutos/atalhos.
- [x] Hierarquia sem chave atrás da própria porta.
- [x] Pelo menos 1 NPC por ambiente e 27 NPCs no total.
- [x] Professor com cone 120°/200 px, pausas e leash de setor.
- [x] Culling antes de raycast/render para guardas e professores.
- [x] BFS de estado `(tile, chaves, pequeno)` cobrindo as 5 chaves e a saída.
- [x] Softlock zero comprovado por teste para a progressão e as grades.
- [x] HUD, toasts e README/documentação atualizados.
- [x] Update de NPCs fora da câmera a 15 Hz com dt acumulado.
- [x] Teste de estresse de update com 27 NPCs abaixo do orçamento de 16,6 ms.
- [ ] Buckets espaciais e cache opcional de chunks (opcional futuro).

## Aprovação

- [x] Planta 64 × 48 e distribuição de setores aprovadas.
- [x] Cadeia de 5 chaves e os 5 dutos aprovados.
- [x] Arquétipo Professor e povoamento de 27 NPCs aprovados.
- [x] Ordem de implementação (dados → motor → planta → progressão → NPCs → testes → docs) seguida.

## Reorganização e identidade (v1.1.0)

- [x] `src/data/levelData.js` com os dados estáticos do mapa.
- [x] `src/entities/` com `player.js`, `enemies.js` e `items.js`.
- [x] `src/services/` com `rankingService.js` e `audioService.js`.
- [x] `src/utils/` com `rankingUtils.js` e `collision.js`.
- [x] `src/map.js`, `src/game.js` e `src/main.js` na raiz de `src/`.
- [x] `src/assets/favicon.svg` vetorial; PNGs antigos removidos.
- [x] Tailwind CSS via CDN no `index.html`, com fontes do tema no `tailwind.config`.
- [x] `css/style.css` removido por completo.
- [x] IDs HTML semânticos em `kebab-case` (`hud-key-slot-1`, `ranking-submit-btn`, `ranking-table-body`).
- [x] Classes em `PascalCase`, funções/variáveis em `camelCase` e constantes em `UPPER_SNAKE_CASE`.
- [x] `server.js` com whitelist de estáticos (`index.html` + `src/`) e MIME `image/svg+xml`.
- [x] `tsconfig.json` com `include: ["src/**/*.js", "server.js"]`.
- [x] `scripts/lint.js` percorrendo `src/` e ignorando scripts de CDN.
- [x] Testes adaptados para os novos caminhos e estáticos.
- [x] `docs/decisions/` com o registro da arquitetura Vanilla 2D + Tailwind.
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes (39 testes).

## Mobile e controles touch

- [x] Detecção de dispositivo touch (`maxTouchPoints` / `pointer: coarse`).
- [x] Overlay `mobile-orientation-overlay` apenas em touch + portrait, com SVG animado.
- [x] `Game.update()` pausado enquanto o bloqueio de retrato estiver ativo.
- [x] Viewport sem zoom (`user-scalable=no`) e `touch-action: none` / `overscroll-behavior: none` / `100dvh`.
- [x] `TouchJoystick` analógico com Pointer Events e rastreamento de `pointerId`.
- [x] Deadzone `0.15` e raio máximo configurável.
- [x] Vetor normalizado exposto ao `Game` (movimento 360°).
- [x] Joystick visível apenas em touch + landscape + `PLAYING`.
- [x] Reset em `pointercancel`, `blur`, `visibilitychange`, `resetRun()` e `finishRun()`.
- [x] Teclado `WASD`/setas preservado no desktop.
- [x] HUD e modais compactados para landscape curto (640×360 a 932×430).
- [x] Testes de vetor/deadzone/reset, pausa por orientação e integração joystick + teclado.
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes (54 testes).

## Viewport mobile e GitHub Pages

- [x] Todos os `.md` normalizados para UTF-8 sem BOM (Windows-1252 corrigido).
- [x] `scripts/lint.js` rejeita `.md`, `.js`, `.html` e `.json` com bytes inválidos em UTF-8.
- [x] `.nojekyll` na raiz para o GitHub Pages servir `index.html` e `src/` diretamente.
- [x] Desktop mantém o palco 960×600 (16:10) centralizado.
- [x] Touch ocupa 100vw × 100dvh, com `viewWidth = round(600 × largura / altura)` e altura lógica 600.
- [x] `window.resize` e `window.visualViewport.resize` atualizam câmera, culling, joystick e iluminação.
- [x] Botão `⛶` no HUD alterna Fullscreen API (com prefixo webkit quando necessário).
- [x] Safe areas (`env(safe-area-inset-*)`) no HUD e no container do joystick.
- [x] Overlays com `max-h-[calc(100dvh-16px)]` e espaçamento compacto em alturas ≤ 420px.
- [x] Teste de `viewWidth` dinâmico (800×360 → 1333) além do padrão 960×600.
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes (55 testes).

## Floating joystick e escala

- [x] Zona de ativação na metade esquerda da área jogável, abaixo do HUD.
- [x] Base reposicionada no ponto exato do toque, com clamp de bordas/safe areas.
- [x] Vetor direcional calculado a partir do ponto de toque.
- [x] Knob centralizado e base de volta ao descanso ao soltar (`pointerup`/`pointercancel`).
- [x] Opacidade discreta em repouso e destaque enquanto ativo.
- [x] Seletor `P/M/G` (0.75×/1×/1.5×) na tela inicial e botão cíclico no HUD (touch).
- [x] Escala persistida em `localStorage` (`schoolscape_joystick_scale`).
- [x] Escala redimensiona `baseRadius`, `knobRadius` e `maxDistance` proporcionalmente.
- [x] Testes de ativação flutuante, vetores, clamp, multitouch e persistência da escala.
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes (60 testes).

## Correções de corredor, grades e cones

- [x] Corredor Norte com as 3 linhas livres em `x = 18`; `(18,14)` continua duto e `(18,18)` continua grade.
- [x] `unlockGratesForKey` usa correspondência exata (`===`) com `requiredKeyId`.
- [x] Coleta da chave desbloqueia as grades correspondentes com som, partículas e toast.
- [x] Cadeado `🔒` removido da grade desbloqueada (renderização verde).
- [x] Grade desbloqueada é bidirecional e transitável em tamanho normal.
- [x] Grade trancada continua unidirecional e exigindo o estado pequeno.
- [x] `SecurityGuard` com cone 120°/200 px; `ProfessorEnemy` com 60°/190 px.
- [x] Testes de FOV, corredor, desbloqueio por chave, bidirecionalidade e cadeado.
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes (66 testes).

## Grades somente no estado pequeno e digitação no nome

- [x] `TILE.GRATE` e `TILE.DUCT` sempre exigem `isSmall`, mesmo com a grade destrancada.
- [x] Grade destrancada: cadeado removido, bidirecional e apenas no estado pequeno.
- [x] Grade trancada: cadeado visível e bloqueio de passagem.
- [x] `keydown`/`keyup` ignorados quando o foco está em `INPUT`, `TEXTAREA` ou `contentEditable`.
- [x] `WASD` e setas podem ser digitados no campo de nome do ranking.
- [x] Testes de grade/duto em tamanho normal e pequeno, e de alvo editável.
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes (68 testes).

## Polimento de gameplay e balanceamento

- [x] `SecurityGuard` com cone 75° (`5π/12`) e 150 px.
- [x] `ProfessorEnemy` com cone 50° (`5π/18`) e 125 px.
- [x] Marcador `!` vermelho pulsante ao perseguir com linha de visão.
- [x] Marcador `?` amarelo durante a contagem de busca sem visão.
- [x] Ponteiro direcional na borda da câmera para a próxima chave ou saída.
- [x] Distância aproximada em metros no ponteiro (1 tile = 1 m).
- [x] Botão de pausa no HUD e atalhos `Esc` / `P`.
- [x] Pausa congela cronômetro, power-ups, NPCs e partículas.
- [x] Modal de pausa com Continuar, Reiniciar e seletor `P/M/G` em touch.
- [x] Atalhos ignorados em campos editáveis.
- [x] Testes de FOV, pausa, ponteiro de objetivo e marcadores de alerta.
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes (76 testes).

## Ranking consolidado, navegação e v1.2.0

- [x] Uma entrada por jogador no ranking principal (nome case-insensitive).
- [x] Melhor tempo (`bestTime`) e data do recorde exibidos na linha consolidada.
- [x] Histórico completo de tempos por jogador no JSON e no `localStorage`.
- [x] Retrocompatibilidade com registros antigos sem `history`.
- [x] Nome clicável abre o modal de histórico com total de fugas e melhor tempo destacado.
- [x] `Esc` fecha primeiro o histórico e depois o ranking.
- [x] Botões **Menu Principal** e **Jogar Novamente** no rodapé do ranking.
- [x] Versão `1.2.0` em `package.json`, `/health` e tela inicial.
- [x] Testes de consolidação na API e no fallback local, migração, histórico, navegação e versão.
- [x] `detectDeviceType()` identifica `PC`, `Celular`, `Tablet` e `Outro`.
- [x] Seletor de dispositivo em pílulas na vitória, pré-selecionado e editável.
- [x] `device` validado no servidor e persistido em cada tentativa do histórico.
- [x] `device` também gravado no fallback `localStorage`.
- [x] Badge de dispositivo (`💻`/`📱`/`📟`/`🎮`) no modal de histórico.
- [x] Registros legados sem `device` migrados para `Outro`.
- [x] `data/ranking.json` é runtime/gitignored e não existe no repositório (nada a limpar).
- [x] `npm run lint`, `npm run typecheck` e `npm test` verdes (88 testes).

## Comandos

```bash
npm install
npm run lint
npm run typecheck
npm test
```

## QA manual recomendado

1. Abrir `index.html` (ou usar Live Server).
2. Segurar `W` + `↑`, soltar apenas uma tecla e confirmar que o movimento continua coerente.
3. Trocar de aba com uma tecla pressionada e confirmar que o jogador para.
4. Coletar as 5 chaves na ordem Vermelha → Azul → Verde → Dourada → Master e confirmar os toasts de porta.
5. Confirmar que a Saída Principal abre em 5/5 e que entrar nos tiles de saída vence a partida.
6. Tocar em aluno, professor ou segurança e confirmar Game Over imediato.
7. Reiniciar com `R` e pelo botão 🔄 do HUD.
8. Encolher, entrar no Duto A pelo lado da Biblioteca, deixar o efeito acabar e confirmar que o jogador é reposicionado sem travar.
9. Tentar entrar no Duto A pelo lado do Corredor Norte e confirmar o bloqueio da grade.
10. Usar uma fruta e atravessar o Duto C entre Banheiros e Quadra.
11. Redimensionar a janela e confirmar que o canvas mantém a proporção 16:10.
12. Verificar o favicon na aba do navegador.
