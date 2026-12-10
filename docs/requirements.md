# Requisitos — School Escape

## 1. Visão geral

School Escape é um jogo 2D de fuga escolar feito em HTML5 Canvas + JavaScript vanilla, sem engine ou dependências de runtime. O jogador explora uma escola de **64 × 48 tiles**, coleta cinco chaves, usa frutas para encolher e atravessar dutos, evita alunos, professores e cones de visão dos seguranças e alcança a saída principal.

## 2. Objetivo e regras

- **Objetivo:** coletar as 5 chaves na ordem de progressão, abrir as portas correspondentes e alcançar a área de saída.
- **Game Over imediato:** qualquer contato com aluno, professor ou segurança encerra a partida na hora. Não existe sistema de vidas, checkpoint ou retorno ao spawn.
- **Vitória:** ocorre ao entrar em qualquer tile de saída (`99`) depois que a Porta 5 foi desbloqueada pelas 5 chaves.
- **Portas:** as Portas 1–4 abrem ao se aproximar com a chave correspondente. A Porta 5 (Saída Principal) abre automaticamente ao completar as 5 chaves.
- **Chaves:** Vermelha → Azul → Verde → Dourada → Crachá Master. Cada chave é coletada uma única vez por partida. O HUD mostra cinco slots coloridos e o contador `0/5` a `5/5`.
- **Frutas:** ao encostar em uma fruta, o jogador fica pequeno por 10 segundos. A fruta consumida reaparece após 15 segundos.
- **Dutos:** tiles de ventilação (`6`) só são atravessáveis no estado pequeno. O fim do efeito da fruta dentro de um duto reposiciona o jogador no ponto livre mais próximo.
- **Grades:** tiles de grade (`7`) só são atravessáveis no estado pequeno. Quando unidirecionais, bloqueiam a entrada pelo lado não liberado mas sempre permitem a saída.
- **Inimigos:** alunos patrulham waypoints; professores pausam 1,5 s nos waypoints e têm cone de 120°/200 px limitado ao próprio setor; seguranças patrulham e perseguem no cone de visão. Paredes bloqueiam a visão.

## 3. Controles

| Ação | Entrada |
|---|---|
| Mover (desktop) | `W`, `A`, `S`, `D` ou setas |
| Mover (touch) | Joystick virtual analógico (landscape) |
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
6. Todos os waypoints de alunos, professores e guardas são caminháveis.
7. BFS alcança as 5 chaves e a saída nos estados normal e pequeno, com as portas necessárias abertas.
8. `npm run lint`, `npm run typecheck` e `npm test` passam.

## 8. Balanceamento atual (Escola Completa)

- **27 NPCs:** 15 alunos, 7 professores e 5 seguranças, com pelo menos uma entidade por ambiente.
- **Seguranças:** um no Corredor Norte, um no Corredor Sul, um na Biblioteca, um no Pátio e um na Diretoria.
- **Professores:** dois na Sala dos Professores e um em cada uma das salas 2 e 4, no Refeitório, na Secretaria e na Quadra. A perseguição nunca sai da bounding box do setor.
- **Alunos:** patrulham as salas 1–4, Biblioteca, Banheiros, Refeitório, Cozinha, Pátio, Quadra e Saída.
- Os testes fixam os totais `15/7/5` e garantem um guarda em cada corredor principal.

## 9. Entrega 1 — Sistema de Ranking com banco JSON

### 9.1 Objetivo

Registrar o desempenho do jogador ao vencer, exibir um Top 10 e persistir os dados em JSON, com backend leve em Node.js e funcionamento degradado (local) quando o jogo roda de forma estática.

### 9.2 Fluxo pós-vitória

1. O jogador entra em um tile de saída (`99`) e `finishRun('VICTORY')` congela o mundo.
2. O tempo final é calculado em milissegundos (`gameTime * 1000`), com piso em `0`.
3. Após o overlay de vitória, o modal de ranking abre com:
   - tempo final no formato `MM:SS.mmm`;
   - campo de nome com foco automático;
   - botões **Salvar no ranking** e **Pular**;
   - link para ver o Top 10 sem salvar.
4. O jogador pode salvar uma única vez por vitória; o botão é desabilitado durante a requisição.
5. Após salvar, o Top 10 é exibido com a posição conquistada destacada.
6. **Pular** fecha o modal e mantém o overlay de vitória original, sem gravar nada.

### 9.3 Validação do nome

- Comprimento: **2 a 15 caracteres** após `trim()` e normalização `NFC`.
- Espaços internos permitidos; nome composto apenas por espaços é inválido.
- Caracteres de controle (`\p{C}`) e tags HTML são rejeitados.
- Renderização sempre via `textContent`, nunca `innerHTML`, impedindo XSS.
- O servidor repete todas as validações; o cliente nunca é fonte de confiança.
- Mensagens de erro acessíveis via `aria-live="polite"`.

### 9.4 Contrato de dados

```json
{
  "id": "9f1c2f7e-6d1a-4a3e-9c2b-1f0a2b3c4d5e",
  "name": "Davi",
  "timeMs": 93450,
  "formattedTime": "01:33.450",
  "date": "2026-12-08T18:42:10.000Z"
}
```

Regras:

- `id`: UUID v4 gerado no servidor.
- `timeMs`: inteiro `>= 0` e `<= 86_400_000` (24 h).
- `formattedTime`: derivado de `timeMs`, nunca aceito do cliente.
- `date`: ISO 8601 UTC gerado no servidor.
- Ordenação: `timeMs` crescente; empate resolvido por `date` mais antiga e depois por `name` (`localeCompare`).
- Exibição: **Top 10**.
- Arquivo: `data/ranking.json` com envelope `{ "version": 1, "updatedAt": "...", "entries": [...] }`.
- O servidor mantém no máximo 1.000 entradas, descartando as piores após ordenar.

### 9.5 API

| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| `GET` | `/api/ranking` | — | `200 { entries: Entry[], updatedAt, source: "server" }` |
| `POST` | `/api/ranking` | `{ name, timeMs }` | `201 { entry, rank, entries }` |

- `POST` aceita apenas `application/json`, corpo máximo de 1 KB.
- Erros: `400` inválido, `413` grande demais, `415` tipo incorreto, `500` falha de I/O.
- Escrita atômica: arquivo temporário + `rename`, com fila para evitar corrida entre requisições.
- O servidor também serve os arquivos estáticos do jogo com proteção contra path traversal.
- `PORT` (padrão `3000`) e `RANKING_FILE` configuráveis por ambiente.

### 9.6 Fallback local e exportação

- Se `fetch` falhar, o servidor estiver offline ou o jogo estiver em `file://`, o modal entra em **modo local**.
- O ranking local usa `localStorage` na chave `schoolEscape.ranking.v1`, com o mesmo contrato e as mesmas validações.
- O Top 10 local é mesclado com o do servidor? **Não**: o modo local é independente e sinalizado por um selo “Ranking local”.
- Botão **Exportar JSON** baixa `ranking.json` via `Blob` + `<a download>`.
- Botão **Importar JSON** (opcional, fase 2) valida o envelope antes de mesclar.
- Ao voltar o servidor, o jogador pode enviar manualmente as entradas locais (sem sincronização automática).

### 9.7 Segurança e acessibilidade

- Modal com `role="dialog"`, `aria-modal="true"`, título associado e foco preso.
- `Esc` equivale a **Pular**; `Enter` envia quando o nome é válido.
- Sem `eval`, sem `innerHTML` com dados do usuário.
- Cabeçalhos `Content-Security-Policy`, `X-Content-Type-Options: nosniff` e `Referrer-Policy: no-referrer` no servidor.
- Nenhum dado pessoal além do nome escolhido é coletado.

### 9.8 Critérios de aceite da Entrega 1

1. Vencer o jogo abre o modal com o tempo correto em `MM:SS.mmm`.
2. Nome com 1 caractere, 16 caracteres, vazio ou só espaços é rejeitado no cliente e no servidor.
3. Payload `<img src=x onerror=alert(1)>` é rejeitado e nunca vira HTML.
4. `POST /api/ranking` grava em `data/ranking.json` e `GET /api/ranking` retorna o Top 10 ordenado.
5. Empates são desempatados de forma determinística.
6. Sem backend, o ranking funciona em `localStorage` e pode ser exportado.
7. Testes cobrem validação, formatação, ordenação, Top 10, XSS e escrita concorrente.
8. `npm run lint`, `npm run typecheck` e `npm test` seguem verdes.

## 10. Entrega 2 — Expansão de Level Design: Escola Completa

### 10.1 Grade e organização

- Grade proposta: **64 × 48 tiles** (2.560 × 1.920 px lógicos), mantendo o tile de 40 px.
- Corredores principais com **3 tiles de largura** para permitir desvio de NPCs e leitura visual.
- Câmera continua em 960 × 600; o mapa cresce sem alterar o viewport lógico.
- Setores fechados por paredes, com portas e placas de identificação.

### 10.2 Planta baixa proposta

| Setor | Colunas | Linhas | Acesso |
|---|---|---|---|
| Sala 1 | 2–12 | 2–13 | Corredor Norte |
| Sala 2 | 14–24 | 2–13 | Corredor Norte |
| Sala 3 | 26–36 | 2–13 | Corredor Norte |
| Sala 4 | 38–48 | 2–13 | Corredor Norte |
| Sala dos Professores | 50–61 | 2–13 | Corredor Norte (Porta 1) |
| Corredor Norte | 2–61 | 15–17 | Pátio / escada central |
| Biblioteca | 2–20 | 19–33 | Corredor Norte (Porta 2) |
| Pátio Central | 22–40 | 19–33 | Corredores Norte e Sul (aberto) |
| Banheiros dos Alunos (M/F) | 42–52 | 19–22 | Corredor Norte / Pátio |
| Cozinha | 42–52 | 25–33 | Pátio / Pátio interno |
| Refeitório / Cantina | 54–61 | 19–33 | Corredor Norte |
| Corredor Sul | 2–52 | 35–37 | Pátio / Quadra |
| Banheiro dos Funcionários | 2–6 | 39–45 | Corredor Sul |
| Diretoria | 8–17 | 39–45 | Corredor Sul (Porta 3) |
| Secretaria | 19–28 | 39–45 | Corredor Sul (Porta 4) |
| Quadra Poliesportiva | 30–52 | 39–45 | Corredor Sul |
| Saída Principal | 54–61 | 39–45 | Quadra (Porta 5) |

- Pátio Central funciona como hub vertical entre os dois corredores.
- Quadra e saída ficam no eixo sul para alongar a rota final.
- Banheiros e cozinha são áreas curtas, com recompensa e risco próprios.

### 10.3 Hierarquia de chaves, portas e dutos

| Ordem | Chave | Local | Porta que abre | Observação |
|---|---|---|---|---|
| 1 | Vermelha | Sala 1 (spawn) | Porta 1 — Sala dos Professores | Tutorial, sem risco de bloqueio |
| 2 | Azul | Sala dos Professores | Porta 2 — Biblioteca | Recompensa por explorar a ala norte |
| 3 | Verde | Biblioteca | Porta 3 — Diretoria | Exige atravessar o Pátio |
| 4 | Dourada | Diretoria | Porta 4 — Secretaria | Corredor Sul |
| 5 | Crachá Master | Secretaria | Porta 5 — Saída Principal | Fecha a progressão |

- A saída só vira `99` transitável após as 5 chaves (ou porta 5 destrancada).
- Nenhuma chave fica atrás da porta que ela mesma abre.
- Nenhum duto cruza uma porta de progressão no sentido “para frente”; dutos só encurtam caminhos já liberados.
- Dutos planejados:
  - **Duto A:** Sala 2 ↔ Biblioteca, com grade unidirecional liberada pelo lado da Biblioteca.
  - **Duto B:** Biblioteca ↔ Pátio, grade liberada pelo lado da Biblioteca.
  - **Duto C:** Banheiros dos Alunos ↔ Quadra, livre nos dois sentidos.
  - **Duto D:** Banheiro dos Funcionários ↔ Diretoria, grade liberada pelo lado da Diretoria.
  - **Duto E:** Secretaria ↔ Diretoria, com grade liberada pelo lado da Secretaria (atalho de volta após a Porta 4).
- A grade unidirecional é um novo tipo de tile/bloqueio: impede a entrada pelo lado ainda não liberado, mas permite sair. Isso preserva a ordem das chaves mesmo com atalhos.

### 10.4 Recompensa por ala

| Ala | Recompensa |
|---|---|
| Salas 1–4 | Chave Vermelha, frutas de respawn e rotas alternativas |
| Sala dos Professores | Chave Azul + lore em quadro |
| Biblioteca | Chave Verde + Duto A/B |
| Banheiros | Frutas e Duto C/D |
| Refeitório / Cozinha | Fruta de respawn e saída do Duto B |
| Pátio | Hub seguro, frutas e leitura do mapa |
| Diretoria | Chave Dourada + Duto D/E |
| Secretaria | Crachá Master + terminal de ranking (lore) |
| Quadra | Desafio aberto com frutas nos cantos |
| Saída | Porta 5 e vitória |

### 10.5 Povoamento por sala e setor

| Setor | Alunos | Professores | Seguranças |
|---|---|---|---|
| Sala 1 | 1 | 0 | 0 |
| Sala 2 | 1 | 1 | 0 |
| Sala 3 | 1 | 0 | 0 |
| Sala 4 | 1 | 1 | 0 |
| Sala dos Professores | 0 | 2 | 0 |
| Biblioteca | 1 | 0 | 1 |
| Banheiros (M/F/Func.) | 2 | 0 | 0 |
| Refeitório / Cozinha | 2 | 1 | 0 |
| Pátio Central | 3 | 0 | 1 |
| Corredor Norte | 0 | 0 | 1 |
| Corredor Sul | 0 | 0 | 1 |
| Diretoria | 0 | 0 | 1 |
| Secretaria | 0 | 1 | 0 |
| Quadra | 2 | 1 | 0 |
| Saída Principal | 1 | 0 | 0 |

Total: **15 alunos, 7 professores e 5 seguranças = 27 NPCs**, com pelo menos uma entidade por ambiente (incluindo corredores e saída).

### 10.6 Novo arquétipo: Professor

- Patrulha waypoints internos da própria sala/setor (leash de 8 tiles).
- Pausa de 1,5 s em cada waypoint e velocidade de 90–110 px/s.
- Campo de visão próprio: cone de **120°** e **200 px**, sem lanterna.
- Ao detectar o jogador, persegue por até 3 s, mas nunca sai do setor.
- Contato continua resultando em Game Over imediato.
- Visual distinto: terno/maleta, óculos, marcador de “!” ao detectar.
- Culling: só executa cone/raycast quando está próximo da câmera; patrulha fora de tela roda em taxa reduzida.

### 10.7 Performance para mapa grande

- Desenho de tiles e decorações limitado à câmera (já existente, ampliado).
- NPCs em buckets espaciais por setor para evitar varreduras globais.
- Raycast de visão apenas para NPCs dentro da câmera + margem.
- NPCs fora da câmera atualizam patrulha a **15 Hz** com `dt` acumulado.
- Cache opcional de tiles estáticos por chunk de 16 × 16 tiles.
- Teto de partículas (300) e de textos flutuantes.
- Meta: **60 FPS** com 27 NPCs em 64 × 48, em desktop de referência.
- Teste de estresse: teleportar o jogador por todos os setores e medir tempo de frame médio.

### 10.8 Invariantes anti-softlock

1. Toda chave é alcançável com o inventário disponível antes dela.
2. A saída é alcançável com 5/5 chaves.
3. Nenhum tile de spawn, waypoint, chave, fruta ou saída está em parede.
4. Todo duto tem ponto de saída livre para o raio normal.
5. A grade unidirecional nunca tranca o jogador no lado errado.
6. BFS/DFS sobre o estado `(tile, chaves, pequeno)` comprova a progressão completa.
7. Teste automatizado percorre a ordem das 5 chaves e valida a saída.

### 10.9 Critérios de aceite da Entrega 2

1. Planta 64 × 48 com todos os setores obrigatórios.
2. Cinco chaves, cinco portas e cinco dutos/atalhos documentados.
3. Pelo menos 1 NPC por ambiente e 27 NPCs no total.
4. Professor com cone próprio e leash de setor.
5. Nenhum softlock comprovado por teste de estado.
6. 60 FPS no cenário de estresse.
7. Testes de integridade e alcançabilidade passando para o mapa novo.
8. Documentação e checklist atualizados antes da implementação.

### 10.10 Status v1.1.0

Implementado:

- grid 64 × 48 carregado de `src/data/levelData.js`;
- 17 setores e corredores de 3 tiles;
- 5 chaves, 5 portas por ID e 5 dutos, com 4 grades unidirecionais;
- 27 NPCs e `ProfessorEnemy` com cone 120°/200 px, pausa de 1,5 s e leash de setor;
- culling de cones/raycast antes da renderização;
- update de NPCs fora da câmera a 15 Hz com `dt` acumulado;
- teste de estresse de update com 27 NPCs abaixo de 16,6 ms por frame;
- HUD com cinco slots coloridos e toasts de chave/porta;
- ranking JSON com servidor Node nativo, fallback local e exportação;
- testes de estrutura, waypoints, BFS de estado, grades, Professor, ranking e estresse.

Opcional futuro:

- buckets espaciais por setor e cache de chunks;
- teste de estresse de renderização em navegador (o teste atual mede o update).

## 11. Suporte Mobile (touch)

### 11.1 Detecção e orientação

- Dispositivo touch detectado por `maxTouchPoints > 0` ou mídia `(pointer: coarse)`.
- Em touch, o antigo aviso de desktop é substituído pelo overlay `mobile-orientation-overlay`, exibido apenas em modo retrato.
- O overlay instrui a girar o aparelho para landscape com ícone SVG animado de rotação.
- Enquanto o overlay estiver visível durante uma partida, `Game.update()` retorna imediatamente (mundo pausado). Ao girar para landscape, a atualização retoma.
- Viewport com `maximum-scale=1`, `user-scalable=no` e `viewport-fit=cover`; `body` usa `touch-action: none`, `overscroll-behavior: none` e altura `100dvh`.

### 11.2 Joystick virtual

- Um único joystick no canto inferior esquerdo, visível apenas em touch + landscape + `state === 'PLAYING'`.
- Pointer Events (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`) com rastreamento de `pointerId`: apenas um dedo controla o joystick, sem interferir nos botões do HUD.
- Deadzone `JOYSTICK_DEADZONE = 0.15` e raio máximo `JOYSTICK_MAX_RADIUS` (padrão 48 px).
- Vetor normalizado `{ x, y }` reescalado após a deadzone, permitindo movimento analógico em 360°.
- Reset imediato em `pointercancel`/`pointerup` do ponteiro ativo, `window.blur`, `visibilitychange`, `resetRun()` e `finishRun()`.
- Teclado e joystick coexistem: o vetor analógico tem prioridade quando presente; caso contrário, `WASD`/setas continuam funcionando.

### 11.3 Layout mobile

- HUD, modais de início, vitória/ranking e game over são compactados em telas landscape curtas (ex.: 640×360 a 932×430) com variantes Tailwind de largura e altura.
- Em touch, o container e o canvas ocupam `100vw × 100dvh`; a altura lógica permanece 600 e `viewWidth = round(600 × largura / altura)`.
- HUD e joystick respeitam `env(safe-area-inset-*)`.
- Botão `⛶` alterna a Fullscreen API quando suportada.
- O joystick flutua: em repouso fica no canto inferior esquerdo e, ao tocar em qualquer ponto da metade esquerda, reposiciona-se no toque. Tamanho ajustável em `P/M/G` (0.75×/1×/1.5×), persistido em `localStorage`.

## 12. Estado atual v1.2.0

### 12.1 Progressão e grades

- 5 chaves, 5 portas (`101`–`105`) e 5 dutos; 4 grades com `requiredKeyId`.
- A chave exata (`===`) desbloqueia a grade: cadeado some, passagem bidirecional.
- Grades e dutos **sempre exigem `isSmall`**; sem o power-up o jogador não atravessa, mesmo destrancado.
- O Corredor Norte tem as 3 linhas livres em `x = 18`; `(18,14)` segue duto e `(18,18)` segue grade.

### 12.2 Inimigos

- `SecurityGuard`: cone 75° (`5π/12`), 150 px, persegue 4 s.
- `ProfessorEnemy`: cone 50° (`5π/18`), 125 px, pausa 1,5 s, leash de setor, persegue 3 s.
- Marcadores: `!` vermelho pulsante com linha de visão; `?` amarelo em busca sem visão.

### 12.3 HUD, pausa e objetivo

- Ponteiro na borda da câmera aponta para a próxima chave ou para a saída, com distância em metros.
- `Esc`/`P`/botão `⏸` alternam `PLAYING ↔ PAUSED`; a pausa congela tempo, power-ups, NPCs e partículas.
- Modal de pausa: Continuar, Reiniciar e `P/M/G` em touch.
- Atalhos de teclado são ignorados em `INPUT`, `TEXTAREA` e `contentEditable`.

### 12.4 Ranking

- Uma linha por jogador (nome normalizado), com melhor tempo, data do recorde, dispositivo do recorde, total de tentativas e histórico completo.
- Cada tentativa guarda `device` (`PC`, `Celular`, `Tablet` ou `Outro`), validado no servidor e exibido como badge no histórico.
- O dispositivo é detectado automaticamente na vitória (`detectDeviceType()`) e pode ser trocado antes de salvar.
- Clique no nome abre o histórico; `Esc` fecha primeiro o histórico e depois o ranking.
- Botões **Menu Principal** e **Jogar Novamente** no rodapé.
- Fallback `localStorage` com a mesma consolidação e exportação JSON.

### 12.5 Versão

- `package.json` em `1.2.0`; `GET /health` retorna `{ status: 'ok', version }`; a tela inicial exibe `v1.2.0`.
