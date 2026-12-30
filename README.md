# 🎮 School Escape

[![CI](https://img.shields.io/github/actions/workflow/status/On11zeStudios/SchoolScape/ci.yml?branch=main&label=CI)](https://github.com/On11zeStudios/SchoolScape/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](package.json)
[![Tests](https://img.shields.io/badge/tests-106%20passing-brightgreen.svg)](tests)

**▶️ Jogar Online (Ranking Global via Railway):** https://schoolscape-production.up.railway.app

**🕹️ Versão Estática (GitHub Pages — Ranking Local):** https://on11zestudios.github.io/SchoolScape/

Jogo 2D de fuga escolar em **HTML5 Canvas + JavaScript vanilla**, sem engine, bundler ou dependência de runtime. O projeto foi criado durante o curso **Inteligência Artificial Generativa com Google Antigravity** no SENAI Suiço-brasileiro e usa IA como apoio à prototipagem e à documentação.

## 🎯 Como funciona

O objetivo é **coletar as 5 chaves**, destravar as portas em cadeia e alcançar a saída principal da escola. O jogo não tem vidas: qualquer contato com um aluno, professor ou segurança encerra a partida imediatamente.

- **Mapa 64 × 48:** salas 1–4, Sala dos Professores, Biblioteca, Pátio, Banheiros, Cozinha, Refeitório, Diretoria, Secretaria, Quadra e Saída Principal.
- **5 chaves:** Vermelha, Azul, Verde, Dourada e Crachá Master. O HUD mostra os cinco slots coloridos e cada porta informa qual chave a abre.
- **Frutas de encolhimento:** deixam o jogador pequeno por 10 segundos. A fruta consumida reaparece após 15 segundos.
- **Dutos e grades:** dutos só podem ser atravessados no estado pequeno. Algumas grades são unidirecionais e só permitem entrar pelo lado liberado, embora sempre deixem sair.
- **Inimigos:** alunos patrulham waypoints; professores pausam nos waypoints e enxergam em um cone de 120°/200 px dentro do próprio setor; seguranças perseguem o jogador no cone de visão. Paredes bloqueiam a visão.
- **Iluminação:** o jogador carrega uma área de visão; o restante do mapa permanece escurecido.
- **Mobile (touch):** em celulares/tablets, um overlay pede para girar para a horizontal (landscape) e um joystick virtual analógico aparece no canto inferior esquerdo durante a partida. O jogo pausa enquanto a tela estiver em retrato.
- **Intro 2D:** na abertura, o vídeo da On11zeStudios toca em tela cheia com botão “Pular intro” e atalhos Esc/Space/Enter; após assistir uma vez, não repete na mesma sessão (use `?intro=1` para rever).
- **Ranking (v1.2.0):** ao vencer, o modal exibe o tempo em `MM:SS.mmm`, permite salvar o nome e mostra o Top 10. Com o servidor Node rodando, o ranking é gravado em `data/ranking.json`; em hospedagem estática ou `file://`, cai automaticamente para `localStorage` e permite exportar `ranking.json`.

## 📸 Screenshots / Demonstração

| Desktop | Mobile (landscape) |
|---|---|
| ![Tela do jogo no desktop](docs/screenshots/desktop.png) | ![Tela do jogo no mobile em landscape](docs/screenshots/mobile.png) |

**Gameplay em GIF**

| Desktop | Mobile |
|---|---|
| ![Gameplay no desktop: exploração, coleta de chaves e HUD](docs/screenshots/gameplay.gif) | ![Gameplay no mobile: joystick virtual e controles touch](docs/screenshots/gameplay-mobile.gif) |

## 🕹️ Controles

| Ação | Controle |
|---|---|
| Mover (desktop) | `W`, `A`, `S`, `D` ou setas |
| Mover (touch) | Joystick virtual no canto inferior esquerdo (landscape) |
| Reiniciar | `R` |
| Reiniciar pelo HUD | Botão 🔄 |
| Alternar som | Botão 🔊 |

O input usa `KeyboardEvent.code`, portanto funciona independentemente do layout do teclado. As teclas são limpas ao trocar de aba ou janela.

## 🛠️ Tecnologias e conceitos

- **HTML5 Canvas API** para toda a renderização 2D.
- **JavaScript vanilla (ES2020+)** com classes globais.
- **Tailwind CSS via CDN** para HUD, overlays e responsividade, sem folha de estilo própria.
- **Estrutura modular em `src/`** (`data`, `entities`, `services`, `utils`) mantendo scripts clássicos globais.
- **requestAnimationFrame** com `dt` em segundos e clamp de `[0, 0.1]`.
- **Colisão por tiles** com movimento deslizante nos eixos.
- **Raycasting** para cones de visão dos seguranças.
- **Canvas offscreen** para a camada de escuridão.
- **devicePixelRatio** para nitidez em telas de alta densidade.
- **Vitest + TypeScript (checkJs)** para testes e verificação de tipos.

## 📂 Estrutura

```text
school-escape/
├── index.html            # Tailwind CSS via CDN + HUD/overlays
├── server.js
├── README.md
├── package.json
├── tsconfig.json
├── data/
│   └── ranking.json      # criado em runtime pelo servidor
├── src/
│   ├── assets/
│   │   └── favicon.svg
│   ├── data/
│   │   └── levelData.js
│   ├── entities/
│   │   ├── player.js
│   │   ├── enemies.js
│   │   └── items.js
│   ├── services/
│   │   ├── rankingService.js
│   │   └── audioService.js
│   ├── utils/
│   │   ├── rankingUtils.js
│   │   └── collision.js
│   ├── map.js
│   ├── game.js
│   └── main.js
├── docs/
│   ├── requirements.md
│   ├── architecture.md
│   ├── checklist.md
│   └── decisions/
├── scripts/
│   └── lint.js
└── tests/
    ├── helpers/load-game.js
    ├── map.test.js
    ├── ranking.test.js
    └── stress.test.js
```

| Arquivo | Responsabilidade |
|---|---|
| `src/data/levelData.js` | Grid 64 × 48, setores, portas, chaves, dutos, frutas e spawns de NPCs. |
| `src/map.js` | Motor do mapa: colisão, portas, grades, decorações e renderização. |
| `src/entities/player.js` | Jogador, movimento, inventário, shrink e saída de dutos. |
| `src/entities/items.js` | Chaves, frutas e partículas. |
| `src/entities/enemies.js` | Alunos patrulhadores, professores com cone amplo e seguranças com lanterna. |
| `src/services/rankingService.js` | Modal de ranking, API, fallback local e exportação JSON. |
| `src/services/audioService.js` | Sons procedurais com Web Audio API. |
| `src/utils/rankingUtils.js` | Formatação `MM:SS.mmm`, sanitização e ordenação de ranking. |
| `src/utils/collision.js` | Interseção círculo × tile, sobreposição de círculos e normalização de ângulo. |
| `src/utils/touchControls.js` | Joystick virtual analógico com Pointer Events, deadzone e reset. |
| `src/game.js` | Loop, estados, input, câmera, HUD, reset, fim de partida e iluminação. |
| `src/main.js` | Bootstrap do jogo no `DOMContentLoaded`. |
| `server.js` | Servidor HTTP nativo: estáticos de `src/` + `GET/POST /api/ranking` com escrita atômica. |

## 🚀 Como executar

Pré-requisitos:

- Navegador moderno (Chrome, Edge ou Firefox).
- Node.js 20+ apenas para as ferramentas de desenvolvimento.

Opção mais simples:

1. Abra `index.html` diretamente no navegador (o ranking funciona em `localStorage`).

Para habilitar o ranking no servidor:

```bash
npm start
```

O servidor nativo sobe em `http://localhost:3000` (configurável por `PORT`) e cria `data/ranking.json` na primeira gravação. O arquivo pode ser redirecionado com `RANKING_FILE`.

No desktop, use **teclado**. Em dispositivos touch, gire o aparelho para **landscape** e use o joystick virtual; em retrato o jogo pausa com um aviso de rotação. O botão **⛶** do HUD ativa a tela cheia quando o navegador suporta a Fullscreen API.

## ☁️ Deploy (Render / Railway)

O projeto roda como um serviço Node comum, com `npm start` (`node server.js`), sem dependências de runtime.

| Variável | Uso |
|---|---|
| `PORT` | Porta HTTP injetada pela plataforma. Não fixe no código; o servidor usa `process.env.PORT` com fallback `3000`. |
| `RANKING_FILE` | Caminho absoluto do ranking JSON **no disco persistente** (ex.: `/var/data/ranking.json`). Sem isso, o ranking é gravado em `data/ranking.json` e se perde a cada deploy/restart. |

Passos:

1. Configure o disco persistente na plataforma (Render Disk, Railway Volume ou equivalente) e monte-o, por exemplo, em `/var/data`.
2. Defina `RANKING_FILE=/var/data/ranking.json`.
3. Use `npm start` como comando de start e `/health` como health check (`200 { "status": "ok" }`).
4. Mantenha **uma instância** enquanto o ranking for um arquivo JSON: a fila de escrita é por processo e múltiplas réplicas podem perder atualizações.
5. O servidor trata `SIGTERM`/`SIGINT`: para de aceitar conexões, aguarda a fila de escrita terminar e só então encerra (com limite de segurança de 10 s).

O `package.json` declara `"engines": { "node": ">=20.0.0" }` para builds reproduzíveis.

## 🏆 Ranking

- `GET /api/ranking` retorna o Top 10 ordenado por `timeMs`.
- `POST /api/ranking` valida nome (2–15 caracteres, sem HTML/controles) e tempo (0–24 h), grava de forma atômica e devolve a posição conquistada.
- Sem servidor (GitHub Pages, `file://`), o ranking usa `localStorage` com um selo “Ranking local” e o botão **Exportar ranking.json**.
- Nomes são sempre renderizados via `textContent`, nunca como HTML.

## 🧪 Tooling

```bash
npm install
npm run lint
npm run typecheck
npm test
```

- `npm run lint`: verifica sintaxe dos JS, proíbe `debugger`/`console.log` de produção e confere os scripts referenciados no HTML.
- `npm run typecheck`: roda `tsc --noEmit --allowJs --checkJs` com os contratos JSDoc.
- `npm test`: roda os testes Vitest de integridade do mapa 64 × 48, waypoints dos 27 NPCs, professor, grades unidirecionais, alcançabilidade BFS de estado `(tile, chaves, pequeno)`, ranking (validação, ordenação, API e escrita concorrente) e estresse de update com 27 NPCs.

A documentação detalhada fica em [`docs/requirements.md`](docs/requirements.md), [`docs/architecture.md`](docs/architecture.md) e [`docs/checklist.md`](docs/checklist.md).

## 🗺️ Roadmap

- [x] Escola completa 64 × 48, 5 chaves e 27 NPCs.
- [x] Suporte mobile touch, joystick ajustável e tela cheia.
- [x] Ranking consolidado por jogador com histórico e dispositivo.
- [ ] Testes E2E de navegador com Playwright.
- [ ] Dividir `src/game.js` em sistemas/cenas menores.
- [ ] Tailwind compilado no build (remover `unsafe-eval` da CSP).

## 📄 Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE).

## 👨‍💻 Autor

**Davi Ferreira**

Projeto desenvolvido para praticar desenvolvimento web, lógica de programação e criação de jogos 2D com apoio de Inteligência Artificial Generativa.

---

<p align="center">Desenvolvido com 🎮, ☕ e Inteligência Artificial.</p>
