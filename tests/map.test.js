import { describe, expect, it } from 'vitest';
import gameModule from './helpers/load-game.js';

const { createGame } = gameModule;
const TILE = 40;

function tileFromCenter(value) {
  return Math.round((value - 20) / TILE);
}

function isWalkable(game, col, row, small) {
  if (row < 0 || row >= game.map.rows || col < 0 || col >= game.map.cols) return false;
  const radius = small ? 7 : 14;
  return !game.map.checkCollision(col * TILE + 20, row * TILE + 20, radius, small);
}

function reachable(game, small) {
  const start = [2, 2];
  const seen = new Set([`${start[0]},${start[1]}`]);
  const queue = [start];
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (queue.length) {
    const [col, row] = queue.shift();
    for (const [dc, dr] of directions) {
      const nextCol = col + dc;
      const nextRow = row + dr;
      const key = `${nextCol},${nextRow}`;
      if (seen.has(key)) continue;
      if (!isWalkable(game, nextCol, nextRow, small)) continue;
      seen.add(key);
      queue.push([nextCol, nextRow]);
    }
  }

  return seen;
}

function keyTargets(game) {
  return game.keys.map((key, index) => ({
    label: `Chave ${index + 1} (id ${key.id})`,
    col: tileFromCenter(key.x),
    row: tileFromCenter(key.y)
  }));
}

function exitTiles(game) {
  const tiles = [];
  for (let row = 0; row < game.map.rows; row++) {
    for (let col = 0; col < game.map.cols; col++) {
      if (game.map.grid[row][col] === 99) tiles.push({ col, row });
    }
  }
  return tiles;
}

function fruitTargets(game) {
  return game.fruits.map((fruit, index) => ({
    label: `fruta ${index + 1}`,
    col: tileFromCenter(fruit.x),
    row: tileFromCenter(fruit.y)
  }));
}

function expectAllReachable(seen, targets, expected = true) {
  for (const target of targets) {
    expect(seen.has(`${target.col},${target.row}`), `${target.label} em (${target.col},${target.row})`).toBe(expected);
  }
}

function openAllDoors(game) {
  game.map.unlockDoor(10);
  game.map.unlockDoor(11);
  game.map.unlockDoor(12);
}

describe('integridade estrutural do mapa', () => {
  it('possui grid retangular e dimensões consistentes', () => {
    const game = createGame();
    const { map } = game;

    expect(map.grid.length).toBe(map.rows);
    expect(map.cols).toBeGreaterThan(0);
    for (const row of map.grid) {
      expect(Array.isArray(row)).toBe(true);
      expect(row.length).toBe(map.cols);
    }
    expect(map.width).toBe(map.cols * TILE);
    expect(map.height).toBe(map.rows * TILE);
  });

  it('mantém spawn, chaves, frutas e waypoints em tiles caminháveis', () => {
    const game = createGame();
    const { map } = game;

    expect(isWalkable(game, 2, 2, false)).toBe(true);

    for (const target of [...keyTargets(game), ...fruitTargets(game)]) {
      expect(isWalkable(game, target.col, target.row, false), target.label).toBe(true);
    }

    const enemies = [
      ...game.students.map((enemy, index) => ({ label: `aluno ${index + 1}`, enemy })),
      ...game.guards.map((enemy, index) => ({ label: `guarda ${index + 1}`, enemy }))
    ];

    for (const { label, enemy } of enemies) {
      expect(isWalkable(game, tileFromCenter(enemy.x), tileFromCenter(enemy.y), false), `${label} spawn`).toBe(true);
      for (const waypoint of enemy.waypoints) {
        const centerX = waypoint.x * TILE + 20;
        const centerY = waypoint.y * TILE + 20;
        expect(map.checkCollision(centerX, centerY, enemy.radius, false), `${label} waypoint (${waypoint.x},${waypoint.y})`).toBe(false);
      }
    }
  });
});

describe('alcançabilidade BFS', () => {
  it('com todas as portas abertas alcança as 3 chaves e a saída nos estados normal e pequeno', () => {
    const game = createGame();
    openAllDoors(game);

    for (const small of [false, true]) {
      const seen = reachable(game, small);
      const state = small ? 'pequeno' : 'normal';
      expectAllReachable(seen, keyTargets(game), true);
      const exits = exitTiles(game);
      expect(exits.length).toBeGreaterThan(0);
      expect(exits.some(exit => seen.has(`${exit.col},${exit.row}`)), `saída no estado ${state}`).toBe(true);
      expectAllReachable(seen, fruitTargets(game), true);
    }
  });

  it('sem portas abertas bloqueia a chave 3 e a saída, mas mantém as chaves 1 e 2 acessíveis', () => {
    const game = createGame();
    const normal = reachable(game, false);
    const small = reachable(game, true);
    const keys = keyTargets(game);

    expectAllReachable(normal, [keys[0], keys[1]], true);
    expectAllReachable(normal, [keys[2]], false);
    expectAllReachable(small, [keys[0], keys[1]], true);
    expectAllReachable(small, [keys[2]], false);

    const exits = exitTiles(game);
    expect(exits.some(exit => normal.has(`${exit.col},${exit.row}`))).toBe(false);
    expect(exits.some(exit => small.has(`${exit.col},${exit.row}`))).toBe(false);
  });

  it('permite a chave 3 via duto apenas no estado pequeno quando a porta 2 está fechada', () => {
    const game = createGame();
    game.map.unlockDoor(10);
    game.map.unlockDoor(12);

    const keys = keyTargets(game);
    const normal = reachable(game, false);
    const small = reachable(game, true);

    expectAllReachable(normal, [keys[2]], false);
    expectAllReachable(small, [keys[2]], true);

    const exits = exitTiles(game);
    expect(exits.some(exit => normal.has(`${exit.col},${exit.row}`))).toBe(true);
    expect(exits.some(exit => small.has(`${exit.col},${exit.row}`))).toBe(true);
  });
});
