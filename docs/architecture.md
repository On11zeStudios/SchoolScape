# Arquitetura — School Escape

## 1. Visão de alto nível

O projeto é uma aplicação estática: `index.html` carrega seis scripts clássicos na ordem `map.js → player.js → items.js → enemies.js → game.js → main.js`. As classes ficam no escopo global; não há bundler, framework ou dependência de runtime.

```text
index.html
├── css/style.css
├── assets/favicon-32.png
├── assets/favicon-192.png
└── js/
    ├── map.js       # grid, colisão, portas, decorações
    ├── player.js    # jogador, movimento, shrink, duto
    ├── items.js     # chaves, frutas, partículas
    ├── enemies.js   # alunos e seguranças
    ├── game.js      # loop, estados, input, câmera, HUD, lighting
    └── main.js      # bootstrap no DOMContentLoaded
```

## 2. Loop e estados

`Game` é dono do ciclo principal. O loop usa `requestAnimationFrame` com:

```js
dt = min(max((currentTime - lastTime) / 1000, 0), 0.1)
```

Estados:

- `START`: tela inicial.
- `PLAYING`: `update(dt)` + `render()`.
- `GAMEOVER` / `VICTORY`: mundo estático; renderiza apenas o frame de transição.

O flag `needsRender` cobre o primeiro frame, mudanças de resolução e transições de estado. `update()` retorna imediatamente fora de `PLAYING`.

## 3. Input

- `keysDown` é um `Set` de `KeyboardEvent.code` (`KeyW`, `ArrowUp`, etc.).
- `handleKey(code, pressed)` adiciona/remove códigos e chama `syncInput()`.
- `syncInput()` deriva os booleanos usados por `Player.update`.
- `clearInput()` é chamado em `window.blur` e em `visibilitychange` quando a aba fica oculta.
- `KeyR` reinicia a partida; setas e WASD têm `preventDefault`.
- O uso de `code` evita dependência de layout e o uso de `Set` permite múltiplas teclas equivalentes.

## 4. Câmera e movimento

- Player: 204 px/s normal, 228 px/s pequeno.
- Câmera: interpolação com retenção `0.9^60` por segundo, reproduzindo o fator de 0.9 por frame a 60 FPS de forma independente de FPS.
- Colisão por eixo (sliding) em `SchoolMap.checkCollision`.
- Todo deslocamento é `velocidade * dt`.

## 5. Mapa e colisão

`SchoolMap` mantém:

- `grid`: matriz de tiles.
- `unlockedDoors`: `{10, 11, 12}`.
- `decorations`: elementos visuais sem colisão de gameplay.

Tipos relevantes:

| Tile | Significado | Colisão |
|---|---|---|
| `0` | corredor | livre |
| `1` | parede | bloqueia |
| `2`, `3` | salas iniciais | livre |
| `4`, `5` | biblioteca/secretaria | livre |
| `6` | duto | bloqueia se normal; livre se pequeno |
| `10`, `11` | portas | bloqueiam até coletar a chave |
| `99` | saída | bloqueia até as 3 chaves |

`checkCollision(x, y, radius, isSmall)` testa a bounding box do círculo contra os tiles e retorna `false` ou `{ col, row, tile }`.

## 6. Jogador, frutas e dutos

`Player` guarda posição, raio, velocidade, inventário, estado pequeno e timer.

- `eatFruit()` ativa `isSmall`, altera raio/velocidade e reinicia o timer de 10 s.
- Ao expirar, `findFreeNormalPosition(map)` testa a posição atual e anéis crescentes ao redor até achar um ponto livre para o raio normal.
- Isso evita o loop infinito de reset do timer e evita ficar preso dentro do duto.

`FruitItem` é independente por instância: `collected`, `respawnTimer` e `respawnDelay = 15 s`. A sala 5 tem uma fruta interna em `(15, 20)` além da fruta do corredor em `(18, 10)`.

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

Contato com qualquer inimigo chama `finishRun('GAMEOVER')` no mesmo frame.

## 8. Itens e partículas

`KeyItem` e `FruitItem` desenham em coordenadas de mundo. `ParticleSystem` integra posição e vida por segundo (`vx * dt`, `decay * dt`). O confete de vitória foi removido para manter os estados finais estáticos e legíveis.

## 9. HUD

`updateHUD()` faz dirty check de:

- texto de chaves (`0/3`…`3/3`);
- texto de tempo (`MM:SS`, nunca negativo);
- visibilidade do card de fruta;
- percentual da barra de shrink.

Somente valores alterados tocam o DOM.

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

- Container com `width: min(960px, 96vw, 96vh * 1.6)` e `aspect-ratio: 16 / 10`.
- Canvas CSS em 100% do container.
- Backing store ajustado por `devicePixelRatio`.
- Media query reduz tipografia/HUD em telas pequenas e mostra aviso de que a experiência recomendada é desktop com teclado.

## 13. Tooling

- `scripts/lint.js`: sintaxe via `node --check`, proíbe `debugger` e `console.log`, valida scripts referenciados no HTML.
- `tsconfig.json`: `allowJs`, `checkJs`, `noEmit`, `lib DOM`.
- `tests/`: Vitest + loader `node:vm` dos scripts clássicos, sem alterar a arquitetura vanilla.
