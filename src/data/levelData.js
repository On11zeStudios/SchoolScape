/* ==========================================================================
   ESCAPE DA ESCOLA — DADOS DO LEVEL (js/level-data.js)
   Grid 64×48, setores, portas, chaves, dutos, frutas e NPCs.
   Este arquivo não executa lógica: apenas descreve o nível.
   ========================================================================== */

const TILE_SIZE = 40;

const TILE = {
    CORRIDOR: 0,
    WALL: 1,
    CLASSROOM: 2,
    LIBRARY: 4,
    OFFICE: 5,
    DUCT: 6,
    GRATE: 7,
    CAFETERIA: 8,
    GYM: 9,
    BATHROOM: 10,
    COURTYARD: 11,
    KITCHEN: 12,
    EXIT: 99
};

/**
 * @typedef {Object} RoomRect
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 */

/**
 * @typedef {Object} RoomData
 * @property {string} id
 * @property {string} name
 * @property {RoomRect} rect
 * @property {number} tile
 * @property {string} theme
 */

/** @type {RoomData[]} */
const LEVEL_ROOMS = [
    { id: 'sala1', name: 'Sala 1', rect: { x: 2, y: 2, w: 11, h: 12 }, tile: TILE.CLASSROOM, theme: 'classroom' },
    { id: 'sala2', name: 'Sala 2', rect: { x: 14, y: 2, w: 11, h: 12 }, tile: TILE.CLASSROOM, theme: 'classroom' },
    { id: 'sala3', name: 'Sala 3', rect: { x: 26, y: 2, w: 11, h: 12 }, tile: TILE.CLASSROOM, theme: 'classroom' },
    { id: 'sala4', name: 'Sala 4', rect: { x: 38, y: 2, w: 11, h: 12 }, tile: TILE.CLASSROOM, theme: 'classroom' },
    { id: 'professores', name: 'Sala dos Professores', rect: { x: 50, y: 2, w: 12, h: 12 }, tile: TILE.OFFICE, theme: 'teachers' },
    { id: 'biblioteca', name: 'Biblioteca', rect: { x: 2, y: 19, w: 19, h: 15 }, tile: TILE.LIBRARY, theme: 'library' },
    { id: 'patio', name: 'Pátio Central', rect: { x: 22, y: 19, w: 19, h: 15 }, tile: TILE.COURTYARD, theme: 'courtyard' },
    { id: 'banheiro-m', name: 'Banheiro Masculino', rect: { x: 42, y: 19, w: 5, h: 4 }, tile: TILE.BATHROOM, theme: 'bathroom' },
    { id: 'banheiro-f', name: 'Banheiro Feminino', rect: { x: 48, y: 19, w: 5, h: 4 }, tile: TILE.BATHROOM, theme: 'bathroom' },
    { id: 'cozinha', name: 'Cozinha', rect: { x: 42, y: 25, w: 11, h: 9 }, tile: TILE.KITCHEN, theme: 'kitchen' },
    { id: 'refeitorio', name: 'Refeitório / Cantina', rect: { x: 54, y: 19, w: 8, h: 15 }, tile: TILE.CAFETERIA, theme: 'cafeteria' },
    { id: 'corredor-norte', name: 'Corredor Norte', rect: { x: 2, y: 15, w: 60, h: 3 }, tile: TILE.CORRIDOR, theme: 'corridor' },
    { id: 'corredor-sul', name: 'Corredor Sul', rect: { x: 2, y: 35, w: 51, h: 3 }, tile: TILE.CORRIDOR, theme: 'corridor' },
    { id: 'funcionarios', name: 'Banheiro dos Funcionários', rect: { x: 2, y: 39, w: 5, h: 7 }, tile: TILE.BATHROOM, theme: 'bathroom' },
    { id: 'diretoria', name: 'Diretoria', rect: { x: 8, y: 39, w: 10, h: 7 }, tile: TILE.OFFICE, theme: 'office' },
    { id: 'secretaria', name: 'Secretaria', rect: { x: 19, y: 39, w: 10, h: 7 }, tile: TILE.OFFICE, theme: 'office' },
    { id: 'quadra', name: 'Quadra Poliesportiva', rect: { x: 30, y: 39, w: 23, h: 7 }, tile: TILE.GYM, theme: 'gym' },
    { id: 'saida', name: 'Saída Principal', rect: { x: 54, y: 39, w: 8, h: 7 }, tile: TILE.CORRIDOR, theme: 'exit' }
];

/** @type {Array<{id:number,name:string,shortName:string,color:string,icon:string,opens:string,tileX:number,tileY:number}>} */
const LEVEL_KEYS = [
    { id: 1, name: 'Chave Vermelha', shortName: 'Vermelha', color: '#ef4444', icon: '🔑', opens: 'Sala dos Professores', tileX: 9, tileY: 6 },
    { id: 2, name: 'Chave Azul', shortName: 'Azul', color: '#3b82f6', icon: '🔑', opens: 'Biblioteca', tileX: 56, tileY: 7 },
    { id: 3, name: 'Chave Verde', shortName: 'Verde', color: '#22c55e', icon: '🔑', opens: 'Diretoria', tileX: 8, tileY: 26 },
    { id: 4, name: 'Chave Dourada', shortName: 'Dourada', color: '#eab308', icon: '🔑', opens: 'Secretaria', tileX: 14, tileY: 42 },
    { id: 5, name: 'Crachá Master', shortName: 'Master', color: '#a855f7', icon: '🪪', opens: 'Saída Principal', tileX: 25, tileY: 42 }
];

/** @type {Array<{id:number,keyId:number,name:string,tiles:Array<[number,number]>,isExit?:boolean}>} */
const LEVEL_DOORS = [
    { id: 101, keyId: 1, name: 'Sala dos Professores', tiles: [[55, 14]] },
    { id: 102, keyId: 2, name: 'Biblioteca', tiles: [[11, 18]] },
    { id: 103, keyId: 3, name: 'Diretoria', tiles: [[12, 38]] },
    { id: 104, keyId: 4, name: 'Secretaria', tiles: [[23, 38]] },
    { id: 105, keyId: 5, name: 'Saída Principal', tiles: [[53, 42]], isExit: true }
];

/**
 * @typedef {Object} GrateData
 * @property {string} id
 * @property {number} requiredKeyId
 * @property {'west'|'east'|'north'|'south'} openFrom
 * @property {Array<[number,number]>} tiles
 * @property {string} label
 */

/** @type {GrateData[]} */
const LEVEL_GRATES = [
    { id: 'duto-a', requiredKeyId: 2, openFrom: 'south', tiles: [[18, 18]], label: 'Duto A — Sala 2 ↔ Biblioteca' },
    { id: 'duto-b', requiredKeyId: 2, openFrom: 'west', tiles: [[21, 30]], label: 'Duto B — Biblioteca ↔ Pátio' },
    { id: 'duto-d', requiredKeyId: 3, openFrom: 'east', tiles: [[7, 42]], label: 'Duto D — Banheiro dos Funcionários ↔ Diretoria' },
    { id: 'duto-e', requiredKeyId: 4, openFrom: 'east', tiles: [[18, 42]], label: 'Duto E — Diretoria ↔ Secretaria' }
];

/** @type {Array<{id:string,label:string,tiles:Array<[number,number]>}>} */
const LEVEL_DUCTS = [
    // Apenas a parede da Sala 2 (18,14) permanece como duto; (18,18) é a grade
    // da Biblioteca e o corredor Norte fica com as 3 linhas livres em x = 18.
    { id: 'duto-a', label: 'Duto A — Sala 2 ↔ Biblioteca', tiles: [[18, 14], [18, 18]] },
    { id: 'duto-b', label: 'Duto B — Biblioteca ↔ Pátio', tiles: [[21, 30]] },
    { id: 'duto-c', label: 'Duto C — Banheiros ↔ Quadra', tiles: [[53, 22], [53, 23], [53, 24], [53, 25], [53, 26], [53, 27], [53, 28], [53, 29], [53, 30], [53, 31], [53, 32], [53, 33], [53, 34], [53, 35], [53, 36], [53, 37], [53, 38], [53, 39]] },
    { id: 'duto-d', label: 'Duto D — Banheiro dos Funcionários ↔ Diretoria', tiles: [[7, 42]] },
    { id: 'duto-e', label: 'Duto E — Diretoria ↔ Secretaria', tiles: [[18, 42]] }
];

/** @type {Array<{tileX:number,tileY:number}>} */
const LEVEL_FRUITS = [
    { tileX: 30, tileY: 16 },
    { tileX: 16, tileY: 8 },
    { tileX: 5, tileY: 30 },
    { tileX: 30, tileY: 26 },
    { tileX: 35, tileY: 42 },
    { tileX: 10, tileY: 44 },
    { tileX: 22, tileY: 44 },
    { tileX: 44, tileY: 21 },
    { tileX: 57, tileY: 26 },
    { tileX: 10, tileY: 36 }
];

/**
 * @typedef {Object} EnemySpawn
 * @property {'student'|'professor'|'guard'} type
 * @property {Array<{x:number,y:number}>} waypoints
 * @property {number} speed
 * @property {RoomRect} [sector]
 */

/** @type {EnemySpawn[]} */
const LEVEL_ENEMIES = [
    // 15 alunos
    { type: 'student', waypoints: [{ x: 5, y: 5 }, { x: 11, y: 5 }], speed: 132 },
    { type: 'student', waypoints: [{ x: 15, y: 4 }, { x: 23, y: 4 }], speed: 120 },
    { type: 'student', waypoints: [{ x: 27, y: 5 }, { x: 35, y: 5 }], speed: 138 },
    { type: 'student', waypoints: [{ x: 39, y: 5 }, { x: 47, y: 5 }], speed: 126 },
    { type: 'student', waypoints: [{ x: 4, y: 22 }, { x: 18, y: 22 }], speed: 112 },
    { type: 'student', waypoints: [{ x: 43, y: 20 }, { x: 45, y: 20 }], speed: 118 },
    { type: 'student', waypoints: [{ x: 49, y: 20 }, { x: 51, y: 20 }], speed: 124 },
    { type: 'student', waypoints: [{ x: 55, y: 22 }, { x: 60, y: 22 }], speed: 116 },
    { type: 'student', waypoints: [{ x: 43, y: 30 }, { x: 51, y: 30 }], speed: 122 },
    { type: 'student', waypoints: [{ x: 24, y: 21 }, { x: 38, y: 21 }], speed: 130 },
    { type: 'student', waypoints: [{ x: 24, y: 31 }, { x: 38, y: 31 }], speed: 115 },
    { type: 'student', waypoints: [{ x: 25, y: 26 }, { x: 35, y: 26 }], speed: 128 },
    { type: 'student', waypoints: [{ x: 32, y: 41 }, { x: 50, y: 41 }], speed: 136 },
    { type: 'student', waypoints: [{ x: 32, y: 44 }, { x: 50, y: 44 }], speed: 120 },
    { type: 'student', waypoints: [{ x: 55, y: 41 }, { x: 60, y: 41 }], speed: 118 },

    // 7 professores
    { type: 'professor', waypoints: [{ x: 15, y: 9 }, { x: 23, y: 9 }], speed: 100, sector: { x: 14, y: 2, w: 11, h: 12 } },
    { type: 'professor', waypoints: [{ x: 39, y: 10 }, { x: 47, y: 10 }], speed: 104, sector: { x: 38, y: 2, w: 11, h: 12 } },
    { type: 'professor', waypoints: [{ x: 52, y: 4 }, { x: 59, y: 4 }], speed: 96, sector: { x: 50, y: 2, w: 12, h: 12 } },
    { type: 'professor', waypoints: [{ x: 52, y: 10 }, { x: 59, y: 10 }], speed: 102, sector: { x: 50, y: 2, w: 12, h: 12 } },
    { type: 'professor', waypoints: [{ x: 56, y: 30 }, { x: 60, y: 30 }], speed: 98, sector: { x: 54, y: 19, w: 8, h: 15 } },
    { type: 'professor', waypoints: [{ x: 21, y: 41 }, { x: 27, y: 41 }], speed: 94, sector: { x: 19, y: 39, w: 10, h: 7 } },
    { type: 'professor', waypoints: [{ x: 34, y: 42 }, { x: 48, y: 42 }], speed: 108, sector: { x: 30, y: 39, w: 23, h: 7 } },

    // 5 seguranças
    { type: 'guard', waypoints: [{ x: 4, y: 30 }, { x: 18, y: 30 }], speed: 110 },
    { type: 'guard', waypoints: [{ x: 24, y: 24 }, { x: 38, y: 24 }], speed: 108 },
    { type: 'guard', waypoints: [{ x: 4, y: 16 }, { x: 58, y: 16 }], speed: 112 },
    { type: 'guard', waypoints: [{ x: 4, y: 36 }, { x: 50, y: 36 }], speed: 108 },
    { type: 'guard', waypoints: [{ x: 10, y: 41 }, { x: 16, y: 41 }], speed: 104 }
];

/** @type {Array<[number,number]>} */
const LEVEL_EXIT_TILES = [[56, 45], [57, 45], [58, 45], [59, 45], [60, 45]];

/** Monta o grid 64×48 a partir dos setores descritos acima. */
function buildLevelGrid() {
    const rows = 48;
    const cols = 64;
    const grid = Array.from({ length: rows }, () => Array(cols).fill(TILE.WALL));

    /** @param {number} x @param {number} y @param {number} w @param {number} h @param {number} tile */
    const fill = (x, y, w, h, tile) => {
        for (let row = y; row < y + h; row++) {
            for (let col = x; col < x + w; col++) {
                if (row >= 0 && row < rows && col >= 0 && col < cols) {
                    grid[row][col] = tile;
                }
            }
        }
    };

    // Corredores principais (3 tiles de largura).
    fill(2, 15, 60, 3, TILE.CORRIDOR);
    fill(2, 35, 51, 3, TILE.CORRIDOR);

    // Setores.
    for (const room of LEVEL_ROOMS) {
        fill(room.rect.x, room.rect.y, room.rect.w, room.rect.h, room.tile);
    }

    // Ligações abertas do pátio com os corredores.
    fill(22, 18, 19, 1, TILE.COURTYARD);
    fill(22, 34, 19, 1, TILE.COURTYARD);

    // Portas comuns (sem chave).
    grid[14][6] = TILE.CORRIDOR;
    grid[14][19] = TILE.CORRIDOR;
    grid[14][31] = TILE.CORRIDOR;
    grid[14][43] = TILE.CORRIDOR;
    grid[18][44] = TILE.CORRIDOR;
    grid[18][50] = TILE.CORRIDOR;
    grid[18][57] = TILE.CORRIDOR;
    grid[29][53] = TILE.CORRIDOR;
    grid[38][4] = TILE.CORRIDOR;
    grid[38][35] = TILE.CORRIDOR;
    grid[38][45] = TILE.CORRIDOR;

    // Portas com chave.
    for (const door of LEVEL_DOORS) {
        for (const [col, row] of door.tiles) {
            grid[row][col] = door.id;
        }
    }

    // O Duto C liga apenas Banheiros dos Alunos e Quadra: fecha as laterais
    // que tocariam o Refeitório e a Saída Principal.
    grid[22][54] = TILE.WALL;
    grid[39][54] = TILE.WALL;

    // Dutos e grades.
    for (const duct of LEVEL_DUCTS) {
        for (const [col, row] of duct.tiles) {
            grid[row][col] = TILE.DUCT;
        }
    }
    for (const grate of LEVEL_GRATES) {
        for (const [col, row] of grate.tiles) {
            grid[row][col] = TILE.GRATE;
        }
    }

    // Saída principal.
    for (const [col, row] of LEVEL_EXIT_TILES) {
        grid[row][col] = TILE.EXIT;
    }

    return grid;
}

const LEVEL_GRID = buildLevelGrid();

const SCHOOL_LEVEL = {
    cols: 64,
    rows: 48,
    tileSize: TILE_SIZE,
    spawn: { x: 6, y: 6 },
    grid: LEVEL_GRID,
    rooms: LEVEL_ROOMS,
    keys: LEVEL_KEYS,
    doors: LEVEL_DOORS,
    grates: LEVEL_GRATES,
    ducts: LEVEL_DUCTS,
    fruits: LEVEL_FRUITS,
    enemies: LEVEL_ENEMIES,
    exitTiles: LEVEL_EXIT_TILES
};
