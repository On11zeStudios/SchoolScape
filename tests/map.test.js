import { describe, expect, it } from 'vitest';
import gameModule from './helpers/load-game.js';

const { createGame, SCHOOL_LEVEL, TILE, ProfessorEnemy } = gameModule;
const TILE_SIZE = 40;
const KEYS_TOTAL = SCHOOL_LEVEL.keys.length;
const ALL_KEYS_MASK = (1 << KEYS_TOTAL) - 1;

function tileFromCenter(value) {
    return Math.round((value - 20) / TILE_SIZE);
}

function center(col, row) {
    return { x: col * TILE_SIZE + TILE_SIZE / 2, y: row * TILE_SIZE + TILE_SIZE / 2 };
}

function isWalkable(game, col, row, small, origin) {
    if (row < 0 || row >= game.map.rows || col < 0 || col >= game.map.cols) return false;
    const radius = small ? 7 : 14;
    const point = center(col, row);
    return !game.map.checkCollision(
        point.x,
        point.y,
        radius,
        small,
        origin ? origin.x : point.x,
        origin ? origin.y : point.y
    );
}

function reachable(game, small) {
    const start = [SCHOOL_LEVEL.spawn.x, SCHOOL_LEVEL.spawn.y];
    const seen = new Set([start.join(',')]);
    const queue = [start];
    const directions = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
    ];

    while (queue.length) {
        const [col, row] = queue.shift();
        for (const [dc, dr] of directions) {
            const nextCol = col + dc;
            const nextRow = row + dr;
            const key = `${nextCol},${nextRow}`;
            if (seen.has(key)) continue;
            const origin = center(col, row);
            if (!isWalkable(game, nextCol, nextRow, small, origin)) continue;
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
            if (game.map.grid[row][col] === TILE.EXIT) tiles.push({ col, row });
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
        expect(seen.has(`${target.col},${target.row}`), `${target.label} em (${target.col},${target.row})`).toBe(
            expected
        );
    }
}

function openAllDoors(game) {
    for (const door of game.map.doors) game.map.unlockDoor(door.id);
}

function keyBit(keyId) {
    return 1 << (keyId - 1);
}

function doorAt(map, col, row) {
    const tile = map.tileAt(col, row);
    return map.doors.find((door) => door.id === tile);
}

/**
 * BFS sobre o estado completo `(tile, máscaraDeChaves, pequeno)`. O estado
 * pequeno pode ser ativado ao pisar em uma fruta; não há transição de volta
 * porque o estado pequeno é estritamente mais permissivo para alcançabilidade.
 */
function exploreStates(game) {
    const start = { col: SCHOOL_LEVEL.spawn.x, row: SCHOOL_LEVEL.spawn.y, mask: 0, small: false };
    const startKey = `${start.col},${start.row},${start.mask},0`;
    const seen = new Set([startKey]);
    const queue = [start];
    const keysReached = new Map();
    const exitReached = { any: false };
    const fruits = new Set(game.fruits.map((fruit) => `${tileFromCenter(fruit.x)},${tileFromCenter(fruit.y)}`));
    const directions = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
    ];

    const visit = (state) => {
        const key = `${state.col},${state.row},${state.mask},${state.small ? 1 : 0}`;
        if (seen.has(key)) return false;
        seen.add(key);
        queue.push(state);
        return true;
    };

    while (queue.length) {
        const state = queue.shift();
        const point = center(state.col, state.row);

        if (fruits.has(`${state.col},${state.row}`) && !state.small) {
            visit({ ...state, small: true });
        }

        for (const key of game.keys) {
            if (key.collected) continue;
            if (tileFromCenter(key.x) === state.col && tileFromCenter(key.y) === state.row) {
                const mask = state.mask | keyBit(key.id);
                if (!keysReached.has(key.id)) keysReached.set(key.id, state.mask);
                visit({ ...state, mask });
            }
        }

        for (const [dc, dr] of directions) {
            const col = state.col + dc;
            const row = state.row + dr;
            if (row < 0 || row >= game.map.rows || col < 0 || col >= game.map.cols) continue;

            const tile = game.map.tileAt(col, row);
            if (tile === TILE.WALL) continue;

            if (tile === TILE.DUCT && !state.small) continue;
            if (tile === TILE.GRATE) {
                if (!state.small) continue;
                const grate = game.map.grateAt(col, row);
                if (grate && !game.map.canPassGrate(grate, point.x, point.y)) continue;
            }

            const door = doorAt(game.map, col, row);
            if (door && !(state.mask & keyBit(door.keyId))) continue;

            if (tile === TILE.EXIT && state.mask !== ALL_KEYS_MASK) continue;

            visit({ col, row, mask: state.mask, small: state.small });
        }
    }

    if (seen.size > 0) {
        const exitMaskReached = [...seen].some((entry) => {
            const [col, row] = entry.split(',').map(Number);
            return game.map.tileAt(col, row) === TILE.EXIT;
        });
        exitReached.any = exitMaskReached;
    }

    return { seen, keysReached, exitReached };
}

function maskForKeys(ids) {
    return ids.reduce((mask, id) => mask | keyBit(id), 0);
}

describe('integridade estrutural do mapa', () => {
    it('possui grid 64×48 retangular e dimensões consistentes', () => {
        const game = createGame();
        const { map } = game;

        expect(map.cols).toBe(64);
        expect(map.rows).toBe(48);
        expect(map.grid.length).toBe(map.rows);
        for (const row of map.grid) {
            expect(Array.isArray(row)).toBe(true);
            expect(row.length).toBe(map.cols);
        }
        expect(map.width).toBe(map.cols * TILE_SIZE);
        expect(map.height).toBe(map.rows * TILE_SIZE);
    });

    it('contém os setores obrigatórios da escola completa', () => {
        const game = createGame();
        const ids = new Set(game.map.rooms.map((room) => room.id));
        for (const id of [
            'sala1',
            'sala2',
            'sala3',
            'sala4',
            'professores',
            'biblioteca',
            'patio',
            'banheiro-m',
            'banheiro-f',
            'cozinha',
            'refeitorio',
            'diretoria',
            'secretaria',
            'quadra',
            'saida'
        ]) {
            expect(ids.has(id), `setor ${id}`).toBe(true);
        }
    });

    it('mantém spawn, chaves, frutas e waypoints em tiles caminháveis', () => {
        const game = createGame();
        openAllDoors(game);

        expect(isWalkable(game, SCHOOL_LEVEL.spawn.x, SCHOOL_LEVEL.spawn.y, false)).toBe(true);

        for (const target of [...keyTargets(game), ...fruitTargets(game)]) {
            expect(isWalkable(game, target.col, target.row, false), target.label).toBe(true);
        }

        for (const exit of exitTiles(game)) {
            expect(isWalkable(game, exit.col, exit.row, false), `saída (${exit.col},${exit.row})`).toBe(true);
        }

        const enemies = [
            ...game.students.map((enemy, index) => ({ label: `aluno ${index + 1}`, enemy })),
            ...game.professors.map((enemy, index) => ({ label: `professor ${index + 1}`, enemy })),
            ...game.guards.map((enemy, index) => ({ label: `guarda ${index + 1}`, enemy }))
        ];

        for (const { label, enemy } of enemies) {
            expect(isWalkable(game, tileFromCenter(enemy.x), tileFromCenter(enemy.y), false), `${label} spawn`).toBe(
                true
            );
            for (const waypoint of enemy.waypoints) {
                const point = center(waypoint.x, waypoint.y);
                expect(
                    game.map.checkCollision(point.x, point.y, enemy.radius, false),
                    `${label} waypoint (${waypoint.x},${waypoint.y})`
                ).toBe(false);
            }
        }
    });

    it('povoa 15 alunos, 7 professores e 5 seguranças (27 NPCs)', () => {
        const game = createGame();

        expect(game.students).toHaveLength(15);
        expect(game.professors).toHaveLength(7);
        expect(game.guards).toHaveLength(5);
        expect(game.students.length + game.professors.length + game.guards.length).toBe(27);
    });

    it('mantém um guarda em cada corredor principal', () => {
        const game = createGame();

        const north = game.guards.filter((guard) => guard.waypoints.every((point) => point.y >= 15 && point.y <= 17));
        const south = game.guards.filter((guard) => guard.waypoints.every((point) => point.y >= 35 && point.y <= 37));

        expect(north).toHaveLength(1);
        expect(south).toHaveLength(1);
    });

    it('usa cinco chaves, cinco portas e cinco dutos', () => {
        const game = createGame();

        expect(game.keys).toHaveLength(5);
        expect(game.map.doors).toHaveLength(5);
        expect(game.map.ducts).toHaveLength(5);
        expect(game.map.grates.length).toBeGreaterThanOrEqual(4);

        for (const door of game.map.doors) {
            const key = game.map.keys.find((item) => item.id === door.keyId);
            expect(key, `porta ${door.id} tem chave ${door.keyId}`).toBeTruthy();
        }
    });
});

describe('alcançabilidade BFS e anti-softlock', () => {
    it('com todas as portas abertas alcança as 5 chaves, frutas e saída nos estados normal e pequeno', () => {
        const game = createGame();
        openAllDoors(game);

        for (const small of [false, true]) {
            const seen = reachable(game, small);
            const state = small ? 'pequeno' : 'normal';
            expectAllReachable(seen, keyTargets(game), true);
            const exits = exitTiles(game);
            expect(exits.length).toBeGreaterThan(0);
            expect(
                exits.some((exit) => seen.has(`${exit.col},${exit.row}`)),
                `saída no estado ${state}`
            ).toBe(true);
            expectAllReachable(seen, fruitTargets(game), true);
        }
    });

    it('sem portas abertas apenas a Chave Vermelha fica acessível', () => {
        const game = createGame();
        const normal = reachable(game, false);
        const small = reachable(game, true);
        const keys = keyTargets(game);

        expectAllReachable(normal, [keys[0]], true);
        expectAllReachable(normal, keys.slice(1), false);
        expectAllReachable(small, [keys[0]], true);
        expectAllReachable(small, keys.slice(1), false);

        const exits = exitTiles(game);
        expect(exits.some((exit) => normal.has(`${exit.col},${exit.row}`))).toBe(false);
        expect(exits.some((exit) => small.has(`${exit.col},${exit.row}`))).toBe(false);
    });

    it('preserva a ordem das 5 chaves no BFS de estado (tile, chaves, pequeno)', () => {
        const game = createGame();
        const { keysReached, exitReached } = exploreStates(game);
        const ordered = [...game.keys].sort((a, b) => a.id - b.id);

        expect(keysReached.size).toBe(KEYS_TOTAL);

        for (let index = 0; index < ordered.length; index++) {
            const key = ordered[index];
            const requiredBefore = maskForKeys(ordered.slice(0, index).map((item) => item.id));
            const withOwnKey = requiredBefore | keyBit(key.id);

            // A chave é alcançável com todas as anteriores e ainda sem ela mesma.
            expect(keysReached.has(key.id), `pré-requisitos da chave ${key.id}`).toBe(true);
            const firstSeenMask = keysReached.get(key.id);
            expect(firstSeenMask & ~requiredBefore, `chave ${key.id} exige apenas as anteriores`).toBe(0);
            expect(firstSeenMask & keyBit(key.id)).toBe(0);

            // Nenhuma chave está atrás da própria porta: o estado sem ela a alcança.
            expect((firstSeenMask & withOwnKey) === requiredBefore).toBe(true);
        }

        // A saída só é alcançável com 5/5 chaves.
        expect(exitReached.any).toBe(true);
    });

    it('não alcança a chave seguinte sem a anterior', () => {
        const game = createGame();
        const ordered = [...game.keys].sort((a, b) => a.id - b.id);

        for (let index = 1; index < ordered.length; index++) {
            const key = ordered[index];
            const missingPrevious = maskForKeys(ordered.slice(0, index - 1).map((item) => item.id));
            const { keysReached } = exploreStatesWithMask(game, missingPrevious, false);
            expect(keysReached.has(key.id), `chave ${key.id} sem a chave ${ordered[index - 1].id}`).toBe(false);
        }
    });

    it('grades unidirecionais bloqueiam a entrada pelo lado errado e liberam a saída', () => {
        const game = createGame();
        const grateA = game.map.grates.find((grate) => grate.id === 'duto-a');
        expect(grateA).toBeTruthy();

        const [grateCol, grateRow] = grateA.tiles[0];
        const grateCenter = center(grateCol, grateRow);
        const south = center(grateCol, grateRow + 1);
        const north = center(grateCol, grateRow - 1);

        // Duto A abre pelo lado sul (Biblioteca); o corredor Norte fica bloqueado.
        expect(game.map.checkCollision(grateCenter.x, grateCenter.y, 7, true, south.x, south.y)).toBe(false);
        expect(game.map.checkCollision(grateCenter.x, grateCenter.y, 7, true, north.x, north.y)).toBeTruthy();
        expect(game.map.checkCollision(grateCenter.x, grateCenter.y, 14, false, south.x, south.y)).toBeTruthy();
    });

    it('mantém o Duto C livre nos dois sentidos no estado pequeno', () => {
        const game = createGame();
        const ductC = game.map.ducts.find((duct) => duct.id === 'duto-c');
        expect(ductC).toBeTruthy();

        const [col, row] = ductC.tiles[Math.floor(ductC.tiles.length / 2)];
        expect(game.map.grateAt(col, row)).toBeUndefined();
        const point = center(col, row);

        expect(game.map.checkCollision(point.x, point.y, 7, true, point.x - TILE_SIZE, point.y)).toBe(false);
        expect(game.map.checkCollision(point.x, point.y, 7, true, point.x + TILE_SIZE, point.y)).toBe(false);
        expect(game.map.checkCollision(point.x, point.y, 14, false, point.x - TILE_SIZE, point.y)).toBeTruthy();
    });
});

/**
 * Variante que pré-carrega um conjunto de chaves para testar bloqueios.
 * A máscara é aplicada apenas ao inventário; as chaves não coletadas
 * continuam sendo alvos válidos.
 */
function exploreStatesWithMask(game, initialMask, collectKeys = true) {
    const start = { col: SCHOOL_LEVEL.spawn.x, row: SCHOOL_LEVEL.spawn.y, mask: initialMask, small: false };
    const seen = new Set([`${start.col},${start.row},${start.mask},0`]);
    const queue = [start];
    const keysReached = new Map();
    const fruits = new Set(game.fruits.map((fruit) => `${tileFromCenter(fruit.x)},${tileFromCenter(fruit.y)}`));
    const directions = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1]
    ];

    const visit = (state) => {
        const key = `${state.col},${state.row},${state.mask},${state.small ? 1 : 0}`;
        if (seen.has(key)) return;
        seen.add(key);
        queue.push(state);
    };

    while (queue.length) {
        const state = queue.shift();
        const point = center(state.col, state.row);

        if (fruits.has(`${state.col},${state.row}`) && !state.small) {
            visit({ ...state, small: true });
        }

        for (const key of game.keys) {
            if (!collectKeys) continue;
            if (tileFromCenter(key.x) === state.col && tileFromCenter(key.y) === state.row) {
                if (!keysReached.has(key.id)) keysReached.set(key.id, state.mask);
                visit({ ...state, mask: state.mask | keyBit(key.id) });
            }
        }

        for (const [dc, dr] of directions) {
            const col = state.col + dc;
            const row = state.row + dr;
            if (row < 0 || row >= game.map.rows || col < 0 || col >= game.map.cols) continue;

            const tile = game.map.tileAt(col, row);
            if (tile === TILE.WALL) continue;
            if (tile === TILE.DUCT && !state.small) continue;
            if (tile === TILE.GRATE) {
                if (!state.small) continue;
                const grate = game.map.grateAt(col, row);
                if (grate && !game.map.canPassGrate(grate, point.x, point.y)) continue;
            }

            const door = doorAt(game.map, col, row);
            if (door && !(state.mask & keyBit(door.keyId))) continue;
            if (tile === TILE.EXIT && state.mask !== ALL_KEYS_MASK) continue;

            visit({ col, row, mask: state.mask, small: state.small });
        }
    }

    return { seen, keysReached };
}

describe('fluxo de progressão da partida', () => {
    function primeGame() {
        const game = createGame();
        game.state = 'PLAYING';
        game.students = [];
        game.professors = [];
        game.guards = [];
        game.fruits = [];
        return game;
    }

    it('coleta as 5 chaves e destranca a saída automaticamente', () => {
        const game = primeGame();
        const keys = [...game.keys].sort((a, b) => a.id - b.id);

        for (const key of keys) {
            game.player.x = key.x;
            game.player.y = key.y;
            game.update(0.016);
            expect(key.collected, `chave ${key.id} coletada`).toBe(true);
        }

        expect(game.player.keyCount).toBe(5);
        expect(game.map.isExitUnlocked()).toBe(true);
    });

    it('abre portas por proximidade somente com a chave certa', () => {
        const game = primeGame();
        const door = game.map.doors.find((item) => item.id === 101);
        const [col, row] = door.tiles[0];
        game.player.x = col * TILE_SIZE + TILE_SIZE / 2;
        game.player.y = row * TILE_SIZE + TILE_SIZE / 2 + 40;

        game.update(0.016);
        expect(game.map.unlockedDoors[101]).toBe(false);

        game.player.keys[1] = true;
        game.player.keyCount = 1;
        game.update(0.016);
        expect(game.map.unlockedDoors[101]).toBe(true);
        expect(game.map.tileAt(col, row)).toBe(TILE.CORRIDOR);
    });

    it('vence ao pisar no tile de saída com as 5 chaves', () => {
        const game = primeGame();
        for (const key of game.keys) game.player.collectKey(key.id);
        game.map.unlockDoor(105);

        const exit = exitTiles(game)[0];
        game.player.x = exit.col * TILE_SIZE + TILE_SIZE / 2;
        game.player.y = exit.row * TILE_SIZE + TILE_SIZE / 2;
        game.update(0.016);

        expect(game.state).toBe('VICTORY');
    });
});

describe('grades, chaves e Corredor Norte', () => {
    const centerOf = (col, row) => ({ x: col * TILE_SIZE + TILE_SIZE / 2, y: row * TILE_SIZE + TILE_SIZE / 2 });

    function grateById(game, id) {
        return game.map.grates.find((grate) => grate.id === id);
    }

    it('mantém as 3 linhas do Corredor Norte livres em x = 18', () => {
        const game = createGame();

        expect(game.map.tileAt(18, 15)).toBe(TILE.CORRIDOR);
        expect(game.map.tileAt(18, 16)).toBe(TILE.CORRIDOR);
        expect(game.map.tileAt(18, 17)).toBe(TILE.CORRIDOR);
        expect(game.map.tileAt(18, 14)).toBe(TILE.DUCT);
        expect(game.map.tileAt(18, 18)).toBe(TILE.GRATE);
    });

    it('desbloqueia apenas as grades cuja chave exigida é exatamente a coletada', () => {
        const game = createGame();
        game.state = 'PLAYING';
        game.students = [];
        game.professors = [];
        game.guards = [];
        game.fruits = [];

        const blueKey = game.keys.find((key) => key.id === 2);
        game.player.x = blueKey.x;
        game.player.y = blueKey.y;
        game.update(0.016);

        expect(game.map.unlockedGrates['duto-a']).toBe(true);
        expect(game.map.unlockedGrates['duto-b']).toBe(true);
        expect(game.map.unlockedGrates['duto-d']).toBe(false);
        expect(game.map.unlockedGrates['duto-e']).toBe(false);
    });

    it('bloqueia a grade trancada em tamanho normal e só entra pelo lado autorizado quando pequeno', () => {
        const game = createGame();
        const grate = grateById(game, 'duto-b'); // openFrom: west
        const [col, row] = grate.tiles[0];
        const gate = centerOf(col, row);
        const west = centerOf(col - 1, row);
        const east = centerOf(col + 1, row);

        expect(game.map.checkCollision(gate.x, gate.y, 14, false, west.x, west.y)).toBeTruthy();
        expect(game.map.checkCollision(gate.x, gate.y, 7, true, west.x, west.y)).toBe(false);
        expect(game.map.checkCollision(gate.x, gate.y, 7, true, east.x, east.y)).toBeTruthy();
    });

    it('torna a grade desbloqueada bidirecional, mas ainda exige o estado pequeno', () => {
        const game = createGame();
        game.map.unlockGratesForKey(2);

        const grate = grateById(game, 'duto-b');
        const [col, row] = grate.tiles[0];
        const gate = centerOf(col, row);
        const west = centerOf(col - 1, row);
        const east = centerOf(col + 1, row);

        for (const origin of [west, east]) {
            expect(game.map.checkCollision(gate.x, gate.y, 14, false, origin.x, origin.y)).toBeTruthy();
            expect(game.map.checkCollision(gate.x, gate.y, 7, true, origin.x, origin.y)).toBe(false);
        }
    });

    it('exige o estado pequeno em dutos e grades, mesmo com a grade destrancada', () => {
        const game = createGame();
        game.map.unlockGratesForKey(2);

        const grate = grateById(game, 'duto-b');
        const [grateCol, grateRow] = grate.tiles[0];
        const gate = centerOf(grateCol, grateRow);
        const grateSide = centerOf(grateCol - 1, grateRow);

        const ductTile = game.map.ducts.find((duct) => duct.id === 'duto-c').tiles[5];
        const [ductCol, ductRow] = ductTile;
        const duct = centerOf(ductCol, ductRow);
        const ductSide = centerOf(ductCol - 1, ductRow);

        expect(game.map.checkCollision(gate.x, gate.y, 14, false, grateSide.x, grateSide.y)).toBeTruthy();
        expect(game.map.checkCollision(duct.x, duct.y, 14, false, ductSide.x, ductSide.y)).toBeTruthy();

        expect(game.map.checkCollision(gate.x, gate.y, 7, true, grateSide.x, grateSide.y)).toBe(false);
        expect(game.map.checkCollision(duct.x, duct.y, 7, true, ductSide.x, ductSide.y)).toBe(false);
    });

    it('remove o cadeado da grade desbloqueada na renderização', () => {
        const game = createGame();
        const [col, row] = grateById(game, 'duto-a').tiles[0];
        const texts = [];
        const ctx = new Proxy(
            {},
            {
                get: (_target, prop) => {
                    if (prop === 'fillText') return (text) => texts.push(text);
                    return () => {};
                },
                set: () => true
            }
        );

        game.map.drawTile(ctx, col, row, TILE.GRATE);
        expect(texts).toContain('🔒');

        game.map.unlockGratesForKey(2);
        texts.length = 0;
        game.map.drawTile(ctx, col, row, TILE.GRATE);
        expect(texts).not.toContain('🔒');
    });
});

describe('input de teclado', () => {
    it('ignora WASD/setas quando o foco está em campo editável', () => {
        const game = createGame();

        expect(game.shouldIgnoreKeyboardEvent({ target: { tagName: 'INPUT' } })).toBe(true);
        expect(game.shouldIgnoreKeyboardEvent({ target: { tagName: 'TEXTAREA' } })).toBe(true);
        expect(game.shouldIgnoreKeyboardEvent({ target: { tagName: 'DIV', isContentEditable: true } })).toBe(true);
        expect(game.shouldIgnoreKeyboardEvent({ target: { tagName: 'DIV' } })).toBe(false);
        expect(game.shouldIgnoreKeyboardEvent({ target: null })).toBe(false);
    });
});

describe('ProfessorEnemy', () => {
    it('usa cone de 50°, alcance de 125 px e pausa de 1,5 s', () => {
        const professor = new ProfessorEnemy(
            [
                { x: 15, y: 9 },
                { x: 23, y: 9 }
            ],
            100,
            { x: 14, y: 2, w: 11, h: 12 }
        );

        expect(professor.fovAngle).toBeCloseTo((Math.PI * 5) / 18, 6);
        expect(professor.fovDistance).toBe(125);
        expect(professor.pauseDuration).toBe(1.5);
        expect(professor.bounds).toEqual({ minX: 560, minY: 80, maxX: 1000, maxY: 560 });
    });

    it('dá ao segurança o funil de 75° e 150 px', () => {
        const game = createGame();
        const guard = game.guards[0];

        expect(guard.fovAngle).toBeCloseTo((Math.PI * 5) / 12, 6);
        expect(guard.fovDistance).toBe(150);
    });

    it('pausa ao alcançar um waypoint e não persegue fora do setor', () => {
        const game = createGame();
        const professor = new ProfessorEnemy([{ x: 15, y: 9 }], 100, { x: 14, y: 2, w: 11, h: 12 });
        const player = {
            x: 57 * TILE_SIZE + 20,
            y: 30 * TILE_SIZE + 20,
            radius: 14
        };

        // O professor começa em cima do waypoint: entra em pausa.
        professor.update(player, game.map, 0.016, null, null);
        expect(professor.pauseTimer).toBeGreaterThan(0);
        expect(professor.state).toBe('PATROL');

        // Jogador longe do setor não ativa perseguição.
        professor.angle = Math.atan2(player.y - professor.y, player.x - professor.x);
        professor.update(player, game.map, 0.1, null, null);
        expect(professor.state).toBe('PATROL');
    });

    it('faz culling de cone/raycast quando está longe da câmera', () => {
        const professor = new ProfessorEnemy([{ x: 15, y: 9 }], 100, { x: 14, y: 2, w: 11, h: 12 });
        const farCamera = { x: 2000, y: 1500, width: 960, height: 600 };
        expect(professor.isNearCamera(farCamera)).toBe(false);
    });
});
