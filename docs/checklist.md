# Checklist — School Escape

## Status das fases

- [x] **P0 concluída:** timestep, velocidades por segundo, reset completo, saída/Sala 5, fim de partida centralizado, waypoints e iluminação offscreen.
- [x] **P1 concluída:** input por `Set`/`code`, estados finais estáveis, otimizações de loop/HUD/culling, favicons, responsividade, documentação e tooling.
- [x] **Higienização final concluída:** asset obsoleto removido, código morto removido e repositório Git inicializado.

## Gameplay e input

- [x] Movimento com `W`, `A`, `S`, `D` e setas.
- [x] Input por `KeyboardEvent.code` em `Set`.
- [x] Duas teclas equivalentes não travam o movimento.
- [x] Input limpo em `window.blur` e `visibilitychange`.
- [x] `R` reinicia a partida.
- [x] Botão 🔄 do HUD reinicia a partida.
- [x] Botão 🔊 alterna o som.
- [x] Game Over imediato ao tocar aluno ou segurança.
- [x] Sem sistema de vidas/checkpoint.
- [x] 3 chaves coletáveis e porta de saída desbloqueada ao completar 3/3.
- [x] Frutas encolhem por 10 s e reaparecem após 15 s.
- [x] Dutos só passam no estado pequeno.
- [x] Fim do shrink dentro do duto libera o jogador sem loop infinito.
- [x] Fruta interna na Sala 5 evita softlock.

## Render e performance

- [x] `dt` em segundos com clamp duplo `[0, 0.1]`.
- [x] Velocidades do jogador, alunos, guardas, câmera e partículas independentes de FPS.
- [x] HUD com dirty check.
- [x] Mundo não é redesenhado continuamente em `START`, `GAMEOVER` e `VICTORY`.
- [x] Culling de guardas antes do raycast do cone de visão.
- [x] Iluminação em canvas offscreen com `destination-out` somente no buffer auxiliar.
- [x] Canvas com `devicePixelRatio` limitado a 2.
- [x] Container responsivo mantendo 16:10.
- [x] Aviso de experiência recomendada em desktop.
- [x] Favicons quadrados 32×32 e 192×192 referenciados no HTML.

## Mapa e inimigos

- [x] Grid retangular com largura uniforme.
- [x] Spawn do jogador caminhável.
- [x] Chaves e frutas em tiles caminháveis.
- [x] Waypoints de todos os alunos e guardas caminháveis.
- [x] Alunos não atravessam paredes.
- [x] Aluno 2 e aluno 5 reposicionados para tiles válidos.
- [x] BFS alcança as 3 chaves e a saída em estado normal com portas abertas.
- [x] BFS alcança as 3 chaves e a saída em estado pequeno com portas abertas.
- [x] BFS comprova que a chave 3 só é alcançável pelo duto no estado pequeno quando a porta 2 está fechada.

## Estados finais

- [x] `finishRun(result)` centraliza vitória e derrota.
- [x] Guarda contra dupla execução (`state !== 'PLAYING'`).
- [x] `update()` retorna imediatamente após o fim.
- [x] As duas telas são ocultadas antes de ativar somente a correta.
- [x] Confete congelado removido.
- [x] Tempo final nunca negativo.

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
4. Coletar as 3 chaves, entrar na saída e confirmar a tela de vitória.
5. Tocar em um aluno/segurança e confirmar Game Over imediato.
6. Reiniciar com `R` e pelo botão 🔄 do HUD.
7. Encolher, entrar no duto da biblioteca, deixar o efeito acabar e confirmar que o jogador é reposicionado sem travar.
8. Usar a fruta interna da Sala 5 e sair pelo duto.
9. Redimensionar a janela e confirmar que o canvas mantém a proporção 16:10.
10. Verificar o favicon na aba do navegador.
