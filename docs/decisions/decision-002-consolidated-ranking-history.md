# Decisão 002 — Ranking consolidado por jogador com histórico

- **Status:** Aceita
- **Data:** 2026-12-10
- **Versão:** 1.2.0

## Contexto

Cada vitória criava uma linha nova no ranking. O mesmo jogador aparecia várias vezes no Top 10, empurrando outros nomes para baixo, e não havia como consultar a evolução dos tempos dele.

## Decisão

- Identificar o jogador por `normalizePlayerName` (NFC + trim + minúsculas).
- Manter **uma entrada por jogador** no ranking principal com `timeMs`/`bestTime`, data do recorde, `lastPlayedAt`, `attempts` e `history`.
- Guardar todas as tentativas em `history` (`{ id, timeMs, formattedTime, date, device }`), ordenadas por tempo.
- Registrar o dispositivo (`PC`, `Celular`, `Tablet`, `Outro`) em cada tentativa; o servidor valida a lista e infere pelo `User-Agent` quando ausente/inválido.
- Aplicar a mesma semântica na API (`server.js`) e no fallback `localStorage` (`src/utils/rankingUtils.js`).
- Migrar registros antigos sem `history` ao carregar, mesclando duplicatas.

## Alternativas consideradas

| Alternativa | Por que não |
|---|---|
| Manter lista plana de vitórias | Duplica jogadores no Top 10 e perde a noção de recorde. |
| Guardar apenas o melhor tempo | Simples, mas impede o histórico pedido e a consulta por jogador. |
| Tabela separada de jogadores + tentativas | Modelo correto para banco relacional, mas exagerado para JSON local. |

## Consequências

Positivas:

- Top 10 mostra 10 jogadores distintos.
- Histórico completo acessível ao clicar no nome.
- Compatível com arquivos e `localStorage` antigos.

Negativas:

- O histórico cresce sem limite por jogador.
- A lógica pura é duplicada entre servidor (CommonJS) e cliente (script clássico), coberta por testes dos dois lados.
