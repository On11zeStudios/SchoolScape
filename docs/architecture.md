# Arquitetura — School Escape

## 1. Visão de alto nível

O projeto é uma aplicação estática: `index.html` carrega scripts clássicos na ordem `levelData.js → collision.js → touchControls.js → rankingUtils.js → audioService.js → rankingService.js → map.js → player.js → items.js → enemies.js → game.js → main.js`. As classes ficam no escopo global; não há bundler, framework ou dependência de runtime. A estilização usa Tailwind CSS via CDN.

```text
index.html            # Tailwind CDN + HUD/overlays
└── src/
    ├── assets/favicon.svg
    ├── data/levelData.js      # grid 64×48, setores, portas, chaves, dutos e NPCs
    ├── utils/collision.js     # geometria pura compartilhada
    ├── utils/touchControls.js # joystick virtual (Pointer Events)
    ├── utils/rankingUtils.js  # formatação, sanitização e ordenação
    ├── services/audioService.js   # sons procedurais
    ├── services/rankingService.js # modal, API e fallback local
    ├── map.js                 # motor: colisão, portas, grades, decorações
    ├── entities/player.js     # jogador, movimento, shrink, duto
    ├── entities/items.js      # chaves, frutas, partículas
    ├── entities/enemies.js    # alunos, professores e seguranças
    ├── game.js                # loop, estados, input, câmera, HUD, lighting
    └── main.js                # bootstrap no DOMContentLoaded
```

## 2. Loop e estados

`Game` é dono do ciclo principal. O loop usa `requestAnimationFrame` com:

```js
dt = min(max((currentTime - lastTime) / 1000, 0), 0.1)
```

Estados:

- `START`: tela inicial.
- `PLAYING`: `update(dt)` + `render()`.
- `PAUSED`: `Esc`/`P`/botão do HUD; congela tempo, power-ups, NPCs e partículas; modal com Continuar/Reiniciar e escala do joystick em touch.
- `GAMEOVER` / `VICTORY`: mundo estático; renderiza apenas o frame de transição.

O flag `needsRender` cobre o primeiro frame, mudanças de resolução e transições de estado. `update()` retorna imediatamente fora de `PLAYING`.

## 3. Input

- `keysDown` é um `Set` de `KeyboardEvent.code` (`KeyW`, `ArrowUp`, etc.).
- `handleKey(code, pressed)` adiciona/remove códigos e chama `syncInput()`.
- `syncInput()` deriva os booleanos usados por `Player.update`.
- `clearInput()` é chamado em `window.blur` e em `visibilitychange` quando a aba fica oculta.
- `KeyR` reinicia a partida; setas e WASD têm `preventDefault`.
- O uso de `code` evita dependência de layout e o uso de `Set` permite múltiplas teclas equivalentes.
- `shouldIgnoreKeyboardEvent(event)` descarta `keydown`/`keyup` quando o alvo é `INPUT`, `TEXTAREA` ou `contentEditable`, permitindo digitar `WASD` e setas no campo de nome do ranking.
- Em touch, `TouchJoystick` expõe um vetor analógico `{ x, y }` que `Game` repassa em `input.x`/`input.y`; `Player` usa o analógico quando a magnitude passa de `0.05` e recai nos booleanos de teclado caso contrário.
- `Game.update()` retorna imediatamente quando `isPortraitBlocked` está ativo (touch em retrato).

## 4. Câmera e movimento

- Player: 204 px/s normal, 228 px/s pequeno.
- Câmera: interpolação com retenção `0.9^60` por segundo, reproduzindo o fator de 0.9 por frame a 60 FPS de forma independente de FPS.
- Colisão por eixo (sliding) em `SchoolMap.checkCollision`.
- Todo deslocamento é `velocidade * dt`.

## 5. Mapa e colisão

`SchoolMap` recebe `SCHOOL_LEVEL` (de `level-data.js`) e mantém:

- `grid`: cópia mutável da matriz 64 × 48.
- `unlockedDoors`: mapa de IDs `101`–`105`.
- `unlockedGrates`: estado das grades. A coleta da chave com `requiredKeyId` exato desbloqueia a grade, tornando-a bidirecional; a passagem continua exigindo `isSmall`.
- `decorations`: elementos visuais sem colisão de gameplay.

Tipos relevantes:

| Tile | Significado | Colisão |
|---|---|---|
| `0` | corredor | livre |
| `1` | parede | bloqueia |
| `2` | sala de aula | livre |
| `4`, `5` | biblioteca/escritórios | livre |
| `6` | duto | bloqueia se normal; livre se pequeno |
| `7` | grade | sempre exige `isSmall`; trancada só pelo lado liberado, desbloqueada nos dois sentidos |
| `8`, `9`, `10`, `11`, `12` | refeitório, quadra, banheiro, pátio, cozinha | livre |
| `101`–`105` | portas nomeadas | bloqueiam até a chave correspondente |
| `99` | saída | bloqueia até a Porta 5 ser destrancada |

`checkCollision(x, y, radius, isSmall, originX, originY)` testa a bounding box do círculo contra os tiles e retorna `false` ou `{ col, row, tile }`. A origem é usada por `canPassGrate` para decidir de que lado o jogador tenta atravessar a grade.

## 6. Jogador, frutas e dutos

`Player` guarda posição, raio, velocidade, inventário, estado pequeno e timer.

- `eatFruit()` ativa `isSmall`, altera raio/velocidade e reinicia o timer de 10 s.
- Ao expirar, `findFreeNormalPosition(map)` testa a posição atual e anéis crescentes ao redor até achar um ponto livre para o raio normal.
- Isso evita o loop infinito de reset do timer e evita ficar preso dentro do duto.

`FruitItem` é independente por instância: `collected`, `respawnTimer` e `respawnDelay = 15 s`. A Escola Completa distribui 10 frutas por corredores e setores (salas, biblioteca, pátio, banheiros, refeitório, diretoria, secretaria, quadra e saída), garantindo fruta acessível antes de cada duto.

## 7. Inimigos

### Aluno (`StudentEnemy`)

- Patrulha por waypoints em px/s.
- Movimento com colisão deslizante no mapa.
- Waypoints validados pelo teste de integridade.

### Segurança (`SecurityGuard`)

- Patrulha e persegue em `CHASE` por 4 s após perder o jogador de vista.
- `checkVisionCone` verifica distância, ângulo e raycast contra paredes.
- `isNearCamera(camera)` faz culling antes do raycast de visão.
- `drawFlashlightCone` também é chamado apenas para guardas próximos da câmera.

### Professor (`ProfessorEnemy`)

- Patrulha os waypoints do próprio setor e pausa **1,5 s** em cada um.
- Cone de visão de **120°** e **200 px**, sem lanterna; paredes bloqueiam.
- A perseguição dura até 3 s após perder o jogador e é limitada pela bounding box do setor (`sector` em tiles vindo de `level-data.js`).
- `isNearCamera` é consultado antes de qualquer raycast de visão; o cone só é desenhado se o professor estiver próximo da câmera.
- Visual distinto: blazer vinho, gravata dourada, cabelo grisalho e óculos.

Contato com qualquer inimigo chama `finishRun('GAMEOVER')` no mesmo frame.

## 8. Itens e partículas

`KeyItem` e `FruitItem` desenham em coordenadas de mundo. `ParticleSystem` integra posição e vida por segundo (`vx * dt`, `decay * dt`). O confete de vitória foi removido para manter os estados finais estáticos e legíveis.

## 9. HUD

`updateHUD()` faz dirty check de:

- texto de chaves (`0/5`…`5/5`);
- classes utilitárias dos cinco slots coloridos (`hud-key-slot-1`…`hud-key-slot-5`);
- texto de tempo (`MM:SS`, nunca negativo);
- visibilidade do card de fruta;
- percentual da barra de shrink.

Somente valores alterados tocam o DOM. Toasts anunciam a chave coletada, a porta que ela abre e a saída destrancada em 5/5.

## 10. Renderização e iluminação

Ordem por frame:

1. `clearRect` no canvas principal.
2. `save()` + `translate(-camera.x, -camera.y)`.
3. Mapa, itens, cones, inimigos, jogador e partículas.
4. `restore()`.
5. `drawLightingLayer()` em screen space.

`drawLightingLayer`:

- preenche o canvas offscreen com escuridão ambiente;
- aplica `destination-out` somente no offscreen;
- desenha o offscreen no canvas principal com `source-over`.

O canvas principal usa backing store `viewWidth * dpr` e transformação `setTransform(dpr, 0, 0, dpr, 0, 0)`, com `dpr = clamp(devicePixelRatio, 1, 2)`. O espaço lógico permanece 960×600.

## 11. Reset e fim de partida

- `resetRun()` reconstrói todo o estado mutável e esconde overlays.
- `startGame()` inicializa áudio, chama `resetRun()`, muda para `PLAYING` e mostra HUD.
- `finishRun(result)`:
  - guarda `state !== 'PLAYING'`;
  - define o estado final;
  - esconde HUD e as duas telas de fim;
  - ativa somente o overlay correto;
  - marca `needsRender`.

## 12. Responsividade

- Container com `w-[min(960px,96vw,calc(96vh*1.6))]` e `aspect-[16/10]` via Tailwind.
- Canvas CSS em 100% do container.
- Backing store ajustado por `devicePixelRatio`.
- Media query reduz tipografia/HUD em telas pequenas e mostra aviso de que a experiência recomendada é desktop com teclado.

## 13. Tooling

- `scripts/lint.js`: percorre `src/`, sintaxe via `node --check`, proíbe `debugger` e `console.log`, valida scripts locais referenciados no HTML (CDN é ignorado).
- `tsconfig.json`: `allowJs`, `checkJs`, `noEmit`, `lib DOM`.
- `tests/`: Vitest + loader `node:vm` dos scripts clássicos, sem alterar a arquitetura vanilla.

## 14. Ranking com backend JSON (implementado)

### 14.1 Estrutura

```text
├── data/
│   └── ranking.json          # criado em runtime pelo servidor (gitignored)
├── src/
│   ├── services/rankingService.js  # modal, fetch e fallback
│   ├── utils/rankingUtils.js       # formatação e validação
│   └── game.js                     # chama RankingService.openVictory(...)
├── server.js                 # HTTP estático + API + RankingStore
├── tests/
│   └── ranking.test.js       # unidade, integração HTTP e escrita concorrente
└── index.html                # modal de ranking
```

### 14.2 Fluxo cliente

```text
finishRun('VICTORY')
  └─ Ranking.openVictory(gameTimeMs)
       ├─ formata MM:SS.mmm
       ├─ abre <dialog> acessível
       ├─ submit → validar → POST /api/ranking
       │    ├─ 201 → renderiza Top 10 com posição destacada
       │    └─ falha → RankingLocal.save() + selo "Ranking local"
       └─ skip → fecha e mantém overlay de vitória
```

- O cliente nunca calcula `id`, `date` nem `formattedTime` autoritativos; em modo servidor esses campos vêm da resposta.
- O tempo enviado é arredondado para inteiro e limitado a 24 h.
- O modal é uma `div` com `role="dialog"`, `aria-modal="true"` e fechamento por `Esc`; não depende de `<dialog>`.
- O jogo permanece em `VICTORY`; o modal não volta para `PLAYING`.
- O ranking também pode ser consultado na tela inicial (modo somente leitura).

### 14.3 Contrato e persistência

```ts
type RankingEntry = {
  id: string;
  name: string;
  timeMs: number;
  formattedTime: string;
  date: string;
};

type RankingFile = {
  version: 1;
  updatedAt: string;
  entries: RankingEntry[];
};
```

- `ranking-store.js` mantém a lista em memória, ordena com `timeMs`, `date`, `name` e grava no máximo 1.000 entradas.
- Escrita: `writeFile(tmp)` → `fsync` opcional → `rename(tmp, ranking.json)`.
- Uma fila (`Promise` encadeada) serializa `POST`s concorrentes.
- Leitura tolerante: arquivo ausente cria envelope vazio; JSON inválido é isolado em `ranking.json.bak` e recomeça vazio.

### 14.4 API e servidor

- `node:http` puro, sem dependências de runtime.
- Roteamento manual: `GET /api/ranking`, `POST /api/ranking`, fallback para estáticos.
- Limite de corpo de 1 KB, timeout de 5 s.
- `Content-Type` obrigatório no `POST`; `Accept` preferencialmente JSON.
- Estáticos com `path.normalize` + verificação de prefixo para bloquear traversal.
- Cabeçalhos de segurança e `Cache-Control: no-store` na API.
- Logs estruturados apenas em `stderr`; nunca logam o nome completo do jogador.

### 14.5 Fallback local

- `RankingLocal` encapsula `localStorage` com try/catch (modo privado pode lançar).
- Mesmo contrato e mesmas validações do servidor.
- Exportação via `Blob` com `URL.createObjectURL` e revogação após o download.
- Importação futura valida `version`, `entries`, tamanho e schema antes de mesclar.

### 14.6 Integração com o jogo

- `src/services/rankingService.js` é carregado antes de `src/game.js`; `src/utils/rankingUtils.js` vem antes dele.
- `finishRun('VICTORY')` chama `this.ranking?.openVictory(this.gameTime * 1000)`.
- `resetRun()` fecha o modal e limpa o estado de envio.
- O botão do HUD e `R` não podem reabrir o modal de uma vitória anterior.

### 14.7 Estratégia de testes

- Unidade: `sanitizeName`, `isValidName`, `formatTime`, `sortEntries`, `top10`, `mergeLocal`.
- Integração: subir servidor em porta efêmera, usar `RANKING_FILE` temporário.
- Casos: nome limítrofe (2/15/16), HTML, controle, tempo negativo, tempo fracionário, empate, 11 entradas, POST concorrente, JSON corrompido, arquivo ausente.
- Teste de XSS: garantir que o DOM recebe texto e não elemento.

## 15. Planejamento — Escola Completa

### 15.1 Mapa orientado a dados (implementado)

O grid e as entidades saíram do construtor e vivem em `src/data/levelData.js`. O motor permanece em `src/map.js`:

```text
src/
├── data/levelData.js   # grid 64×48, setores, portas, dutos, spawns
├── map.js              # motor: colisão, portas, grades, desenho
├── entities/enemies.js # Aluno, Professor, Segurança
├── game.js             # orquestração
└── services/rankingService.js
```

Estrutura do descritor:

```js
const SCHOOL = {
  cols: 64,
  rows: 48,
  grid: [...],
  spawn: { x: 3, y: 4 },
  rooms: [{ id: 'sala-1', name: 'Sala 1', rect: { x: 2, y: 2, w: 11, h: 12 } }],
  doors: [{ id: 101, tiles: [[14, 8]], keyId: 1, autoOpen: false }],
  keys: [{ id: 1, tile: [6, 6], name: 'Chave Vermelha' }],
  ducts: [{ id: 'A', tiles: [[24, 8]], grate: 'biblioteca' }],
  fruits: [[9, 5]],
  enemies: [{ type: 'student', waypoints: [...] }]
};
```

- `SchoolMap` passa a receber o descritor e expõe `tileAt`, `isWalkable`, `doors`, `rooms`.
- Os IDs de porta saem da faixa dos tiles (`100+`) para não colidir com `0/1/2/…/99`.
- `unlockDoor` consulta `doors` por ID, não varre o grid inteiro.
- O grid continua sendo a fonte de verdade da colisão; o descritor só dá semântica.

### 15.2 Tiles novos

| Tile | Uso | Colisão |
|---|---|---|
| `6` | duto | só pequeno |
| `7` | grade | sempre exige `isSmall`; trancada bloqueia do lado não liberado, desbloqueada libera os dois sentidos |
| `99` | saída | só com 5 chaves |
| `100+` | portas nomeadas | enquanto trancadas |

- A grade guarda `openFrom` (lado liberado) e `requiredKeyId`; enquanto trancada é unidirecional e exige o estado pequeno.
- Ao coletar a chave de `requiredKeyId` exato, `unlockGratesForKey` marca `unlockedGrates[id] = true`: a grade passa a aceitar os dois sentidos (sempre no estado pequeno) e o cadeado some da renderização.
- Dutos que cruzam uma porta de progressão usam grade liberada pelo lado já autorizado, funcionando apenas como atalho de volta até a chave correspondente ser coletada (ex.: Duto D com a chave da Diretoria e Duto E com a da Secretaria).
- Portas e grades têm representação visual própria e som de interação.

### 15.3 Progressão e validação matemática

- A progressão é modelada como grafo de estados `(tile, bitmaskChaves, isSmall)`.
- Arestas: andar entre tiles caminháveis; atravessar porta se a chave correspondente estiver no bitmask; atravessar duto se `isSmall`; atravessar grade trancada se `isSmall` e o lado liberado já foi visitado; atravessar grade desbloqueada se `isSmall` (nos dois sentidos).
- O teste executa BFS a partir do spawn e prova que:
  1. a chave 1 é alcançável;
  2. após pegar a chave 1, a chave 2 é alcançável;
  3. … até a chave 5;
  4. a saída é alcançável com 5/5;
  5. nenhuma combinação de portas abertas permite alcançar a chave seguinte sem a anterior (quando a hierarquia exigir).
- O mesmo teste valida o caminho “pequeno” em cada etapa onde existir fruta alcançável.

### 15.4 Comportamento dos NPCs

```text
Aluno      → patrulha waypoints, sem cone, contato = Game Over
Professor  → patrulha com pausas de 1,5 s, cone 50°/125 px, leash de setor, persegue 3 s
Segurança  → patrulha, cone 75°/150 px, persegue 4 s, estado CHASE
```

- Todos compartilham a interface `update(dt, map, player, camera)` e `draw(ctx)`.
- O culling é feito antes de qualquer raycast.
- Fora da câmera, NPCs acumulam `dt` e atualizam em 15 Hz.
- Spawns e waypoints são declarados no descritor do mapa e validados pelo teste.

### 15.5 Performance e memória

- Sem pré-render integral do mapa em 64 × 48 (evita ~20 MB por camada em 1× e ~80 MB em 2×).
- Desenho por tiles visíveis + cache de chunk opcional.
- Buckets espaciais: `Map<sectorId, Enemy[]>` para consultas de vizinhança.
- Limite de partículas e de textos.
- Orçamento: 16,6 ms por frame; meta de 60 FPS com 27 NPCs.
- Perfil sugerido: `performance.now()` em `update` e `render` atrás de flag de debug.

### 15.6 Fases de implementação

1. **Dados:** extrair o mapa atual para `maps/school.js` sem mudar comportamento.
2. **Motor:** portas por ID, tiles nomeados, grade unidirecional.
3. **Planta:** montar o grid 64 × 48 e validar setores.
4. **Progressão:** 5 chaves, 5 portas e 5 dutos.
5. **NPCs:** Professor + povoamento 27 NPCs.
6. **Performance:** buckets, update reduzido e culling.
7. **Testes:** BFS de estado e estresse de frame.
8. **Docs:** checklist e README antes do merge.

Status v1.2.0: fases 1–5, 7 (BFS de estado) e 8 concluídas, update de NPCs fora da câmera a 15 Hz, teste de estresse de update, ranking consolidado com histórico/dispositivo e navegação pós-partida. Buckets espaciais e cache de chunks seguem como otimizações opcionais futuras.

## 16. Mobile e controles touch

- `TouchJoystick` (`src/utils/touchControls.js`) é flutuante: a zona invisível `touch-joystick-zone` (metade esquerda, abaixo do HUD) captura `pointerdown`, e `pointermove`/`pointerup`/`pointercancel` são escutados em `window`, filtrando pelo `pointerId` ativo.
- No `pointerdown`, a base visual reposiciona-se no ponto do toque (limitado por bordas, `baseRadius` e safe areas) e a origem do vetor passa a ser esse ponto. No fim do toque, o knob volta ao centro e a base retorna ao descanso no canto inferior esquerdo com transição de `transform`/`opacidade` (repouso discreto, ativo destacado).
- `computeJoystickVector(deltaX, deltaY, maxRadius, deadzone)` é pura: limita a distância ao raio, aplica a deadzone e reescala a magnitude para `[0, 1]` preservando a direção.
- `getJoystickDimensions(scale)` deriva `baseRadius`, `knobRadius` e `maxDistance` do fator de escala. A preferência `P/M/G` (0.75×/1×/1.5×) é persistida em `localStorage` na chave `schoolscape_joystick_scale`, configurável na tela inicial e no HUD em dispositivos touch.
- `Game` decide a visibilidade do joystick e do overlay de orientação em `handleViewportChange()`:
  - overlay visível somente em touch + retrato;
  - joystick habilitado somente em touch + landscape + `PLAYING`;
  - `update()` pausado enquanto o overlay de retrato estiver ativo.
- `resetRun()`, `finishRun()`, `blur` e `visibilitychange` chamam `TouchJoystick.reset()`.
- O layout usa apenas utilitários Tailwind, incluindo variantes arbitrárias de altura (`[@media(max-height:430px)]:`) para telas landscape curtas.

## 17. Polimento de gameplay

### 17.1 Marcadores de alerta

- `SecurityGuard` e `ProfessorEnemy` guardam `canSeePlayer` a cada `update`.
- `drawAlertMarker` desenha acima do sprite, sem rotação:
  - `!` vermelho com pulso quando `state === 'CHASE'` e há linha de visão;
  - `?` amarelo quando a perseguição continua sem visão direta (contagem de busca).

### 17.2 Indicador direcional de objetivo

- `computeEdgePointer(target, camera, margin)` (`src/utils/collision.js`) é pura: projeta o vetor câmera?alvo no retângulo interno do viewport e devolve `{ x, y, angle, offscreen, distance }`.
- `Game.getObjectiveTarget()` escolhe a chave não coletada de menor `id`; com todas coletadas, aponta para a porta de saída.
- `drawObjectivePointer()` só desenha durante `PLAYING` e quando o alvo está fora da câmera, com seta, ícone e distância aproximada em metros (1 tile = 1 m).

### 17.3 Pausa

- `Esc`, `KeyP` ou o botão `?` do HUD alternam `PLAYING ? PAUSED` via `togglePause()`.
- O guard de `shouldIgnoreKeyboardEvent` impede atalhos enquanto o jogador digita.
- `update()` só roda em `PLAYING`, então pausar congela cronômetro, shrink, NPCs e partículas.
- O modal `pause-screen` usa `max-h-[calc(100dvh-16px)]` e oferece Continuar, Reiniciar e o seletor `P/M/G` do joystick em touch.

## 18. Ranking consolidado e navegação (v1.2.0)

### 18.1 Modelo de dados

- Cada jogador ocupa **uma única linha**, identificada por `normalizePlayerName` (NFC, trim, minúsculas).
- A entrada consolidada guarda `timeMs`/`bestTime` (melhor tempo), `formattedTime`, `date` (data do recorde), `device` (do recorde), `lastPlayedAt`, `attempts` e `history`.
- `history` é ordenado por tempo, depois data e id; cada item tem `{ id, timeMs, formattedTime, date, device }`.
- `device` é um de `PC`, `Celular`, `Tablet` ou `Outro`. O servidor valida a lista e, se ausente/inválido, infere pelo `User-Agent` (ou usa `Outro`). Registros legados sem o campo viram `Outro`.
- `recordAttempt` é usada pela API (`server.js`) e pelo fallback local (`src/utils/rankingUtils.js`) com a mesma semântica.
- `normalizeEnvelope` (servidor) e `consolidateRankingEntries` (cliente) reidratam registros antigos sem `history` e mesclam duplicatas por nome.

### 18.2 Interface

- O nome na tabela é um botão que abre `ranking-history-modal` com nome, total de fugas e todos os tempos (melhor destacado com 🥇), cada um com badge de dispositivo (`💻 PC`, `📱 Celular`, `📟 Tablet`, `🎮 Outro`) e data/hora.
- Na tela de vitória, `detectDeviceType()` pré-seleciona o dispositivo no seletor em pílulas; o valor escolhido segue no payload do POST e no fallback local.
- `Esc` fecha primeiro o histórico do jogador e depois o modal de ranking.
- Os botões **Menu Principal** (`Game.showStartScreen`) e **Jogar Novamente** (`Game.startGame`) ficam no rodapé do ranking.

### 18.3 Versão

- `package.json` em `1.2.0`; `GET /health` devolve `{ status: 'ok', version }` lido do package e a tela inicial exibe `v1.2.0`.
