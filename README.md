# 🎮 School Escape

Jogo 2D de fuga escolar em **HTML5 Canvas + JavaScript vanilla**, sem engine, bundler ou dependência de runtime. O projeto foi criado durante o curso **Inteligência Artificial Generativa com Google Antigravity** no SENAI Suiço-brasileiro e usa IA como apoio à prototipagem e à documentação.

## 🎯 Como funciona

O objetivo é **coletar as 3 chaves**, destravar a porta de saída e alcançar a área de saída. O jogo não tem vidas: qualquer contato com um aluno ou segurança encerra a partida imediatamente.

- **3 chaves:** vermelha, azul e dourada. Cada porta intermediária abre ao se aproximar com a chave correspondente.
- **Frutas de encolhimento:** deixam o jogador pequeno por 10 segundos. A fruta consumida reaparece após 15 segundos.
- **Dutos:** só podem ser atravessados no estado pequeno. Ao voltar ao tamanho normal dentro de um duto, o jogador é reposicionado no ponto livre mais próximo.
- **Inimigos:** alunos patrulham waypoints; seguranças patrulham e perseguem quando o jogador entra no cone de visão. Paredes bloqueiam a visão.
- **Iluminação:** o jogador carrega uma área de visão; o restante do mapa permanece escurecido.

## 🕹️ Controles

| Ação | Controle |
|---|---|
| Mover | `W`, `A`, `S`, `D` ou setas |
| Reiniciar | `R` |
| Reiniciar pelo HUD | Botão 🔄 |
| Alternar som | Botão 🔊 |

O input usa `KeyboardEvent.code`, portanto funciona independentemente do layout do teclado. As teclas são limpas ao trocar de aba ou janela.

## 🛠️ Tecnologias e conceitos

- **HTML5 Canvas API** para toda a renderização 2D.
- **JavaScript vanilla (ES2020+)** com classes globais.
- **CSS3** para HUD, overlays e responsividade.
- **requestAnimationFrame** com `dt` em segundos e clamp de `[0, 0.1]`.
- **Colisão por tiles** com movimento deslizante nos eixos.
- **Raycasting** para cones de visão dos seguranças.
- **Canvas offscreen** para a camada de escuridão.
- **devicePixelRatio** para nitidez em telas de alta densidade.
- **Vitest + TypeScript (checkJs)** para testes e verificação de tipos.

## 📂 Estrutura

```text
school-escape/
├── index.html
├── README.md
├── package.json
├── tsconfig.json
├── css/
│   └── style.css
├── js/
│   ├── map.js
│   ├── player.js
│   ├── items.js
│   ├── enemies.js
│   ├── game.js
│   └── main.js
├── assets/
│   ├── favicon-32.png
│   └── favicon-192.png
├── docs/
│   ├── requirements.md
│   ├── architecture.md
│   └── checklist.md
├── scripts/
│   └── lint.js
└── tests/
    ├── helpers/load-game.js
    └── map.test.js
```

| Arquivo | Responsabilidade |
|---|---|
| `js/map.js` | Grid, tiles, colisão, portas e decorações. |
| `js/player.js` | Jogador, movimento, inventário, shrink e saída de dutos. |
| `js/items.js` | Chaves, frutas e partículas. |
| `js/enemies.js` | Alunos patrulhadores e seguranças com cone de visão. |
| `js/game.js` | Loop, estados, input, câmera, HUD, reset, fim de partida e iluminação. |
| `js/main.js` | Bootstrap do jogo no `DOMContentLoaded`. |

## 🚀 Como executar

Pré-requisitos:

- Navegador moderno (Chrome, Edge ou Firefox).
- Node.js 20+ apenas para as ferramentas de desenvolvimento.

Opção mais simples:

1. Abra `index.html` diretamente no navegador.

Ou use um servidor local, como a extensão **Live Server** do VS Code. O jogo é recomendado para **desktop com teclado**; não há controles por toque.

## 🧪 Tooling

```bash
npm install
npm run lint
npm run typecheck
npm test
```

- `npm run lint`: verifica sintaxe dos JS, proíbe `debugger`/`console.log` de produção e confere os scripts referenciados no HTML.
- `npm run typecheck`: roda `tsc --noEmit --allowJs --checkJs` com os contratos JSDoc.
- `npm test`: roda os testes Vitest de integridade do mapa, waypoints e alcançabilidade BFS.

A documentação detalhada fica em [`docs/requirements.md`](docs/requirements.md), [`docs/architecture.md`](docs/architecture.md) e [`docs/checklist.md`](docs/checklist.md).

## 👨‍💻 Autor

**Davi Ferreira**

Projeto desenvolvido para praticar desenvolvimento web, lógica de programação e criação de jogos 2D com apoio de Inteligência Artificial Generativa.

---

<p align="center">Desenvolvido com 🎮, ☕ e Inteligência Artificial.</p>
