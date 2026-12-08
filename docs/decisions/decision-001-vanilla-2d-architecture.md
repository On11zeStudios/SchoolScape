# Decisão 001 — Canvas 2D Vanilla + Tailwind CDN com estrutura modular em `src/`

- **Status:** Aceita
- **Data:** 2026-12-08
- **Versão:** 1.1.0

## Contexto

O School Escape nasceu como um projeto estático de aprendizado: HTML5 Canvas,
JavaScript clássico e uma folha de estilo própria. Com o mapa 64×48, 27 NPCs,
ranking em JSON e vários modos de tela, o código cresceu para além de uma pasta
`js/` plana e o CSS manual passou a duplicar valores de tema.

O jogo não tem backend de gameplay: toda a lógica roda no navegador. O servidor
Node existe apenas para servir arquivos e persistir o ranking.

## Decisão

Manter **Canvas 2D Vanilla** para o jogo, adotar **Tailwind CSS via CDN** para a
interface e organizar o código em `src/` por responsabilidade:

```text
src/
├── assets/     # favicon.svg
├── data/       # levelData.js (dados estáticos)
├── entities/   # player, enemies, items
├── services/   # rankingService, audioService
├── utils/      # rankingUtils, collision
├── map.js
├── game.js
└── main.js
```

Regras de nomenclatura:

- IDs HTML semânticos em `kebab-case` (`hud-key-slot-1`, `ranking-submit-btn`).
- Classes em `PascalCase`; funções e variáveis em `camelCase`.
- Constantes em `UPPER_SNAKE_CASE` (`TILE_SIZE`, `NPC_OFFSCREEN_TICK`).
- Comentários apenas para regras de negócio, matemática de colisão/raycast e
  decisões arquiteturais.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Engine 2D (Phaser, Pixi) | Adiciona dependência de runtime e esconde o objetivo de aprendizado do Canvas. |
| Bundler (Vite/Webpack) | O projeto roda abrindo `index.html` ou com um servidor Node mínimo; um build não paga o custo. |
| CSS próprio mantido | Duplicava o tema e crescia sem convenção; Tailwind resolve layout, HUD e overlays com utilitários. |
| Módulos ES | Os scripts clássicos globais são simples de carregar e de testar via `node:vm`; a separação por pastas já dá a organização necessária. |

## Consequências

Positivas:

- zero dependências de runtime no jogo (Tailwind é CDN);
- sem etapa de build para rodar;
- separação clara entre dados, entidades, serviços e utilitários;
- testes continuam carregando os scripts clássicos em `node:vm`.

Negativas:

- Tailwind via CDN exige rede e afeta o CSP (`unsafe-eval`/`unsafe-inline`);
- scripts globais dependem da ordem de carregamento no `index.html`;
- sem tree-shaking: o CDN entrega mais CSS do que o necessário em produção.

Mitigações:

- o servidor aplica CSP restrita às origens necessárias;
- a ordem dos scripts é validada pelo lint e pelos testes;
- uma futura migração para build estático pode gerar apenas o CSS usado.
