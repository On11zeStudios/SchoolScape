/* ==========================================================================
   ESCAPE DA ESCOLA — MOTOR DO MAPA (js/map.js)
   Colisão, portas, grades unidirecionais, culling e renderização.
   Os dados do nível vivem em js/level-data.js.
   ========================================================================== */

/**
 * @typedef {Object} Decoration
 * @property {string} type
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {string} [text]
 */

const TILE_STYLES = {
    0: { fill: '#1e293b', stroke: '#334155' },
    1: { fill: '#0f172a', stroke: '#334155' },
    2: { fill: '#b45309', stroke: '#92400e' },
    4: { fill: '#78350f', stroke: '#451a03' },
    5: { fill: '#475569', stroke: '#334155' },
    8: { fill: '#7c2d12', stroke: '#9a3412' },
    9: { fill: '#c2410c', stroke: '#ea580c' },
    10: { fill: '#0e7490', stroke: '#155e75' },
    11: { fill: '#166534', stroke: '#14532d' },
    12: { fill: '#57534e', stroke: '#44403c' }
};

class SchoolMap {
    /** @param {typeof SCHOOL_LEVEL} [level] */
    constructor(level = SCHOOL_LEVEL) {
        this.level = level;
        this.tileSize = level.tileSize;
        this.grid = level.grid.map((row) => row.slice());
        this.rows = this.grid.length;
        this.cols = this.grid[0].length;
        this.width = this.cols * this.tileSize;
        this.height = this.rows * this.tileSize;

        this.rooms = level.rooms;
        this.keys = level.keys;
        this.doors = level.doors;
        this.grates = level.grates;
        this.ducts = level.ducts;

        /** @type {Record<number, boolean>} */
        this.unlockedDoors = {};
        for (const door of this.doors) this.unlockedDoors[door.id] = false;

        /** @type {Record<string, boolean>} */
        this.unlockedGrates = {};
        for (const grate of this.grates) this.unlockedGrates[grate.id] = false;

        this.decorations = this.generateDecorations();
    }

    /**
     * @param {number} col
     * @param {number} row
     * @returns {number}
     */
    tileAt(col, row) {
        if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return TILE.WALL;
        return this.grid[row][col];
    }

    /**
     * @param {number} tile
     * @returns {typeof LEVEL_DOORS[number]|undefined}
     */
    doorForTile(tile) {
        return this.doors.find((door) => door.id === tile);
    }

    /**
     * @param {number} col
     * @param {number} row
     * @returns {GrateData|undefined}
     */
    grateAt(col, row) {
        return this.grates.find((grate) => grate.tiles.some(([gc, gr]) => gc === col && gr === row));
    }

    /** @param {number} doorId @returns {boolean} */
    unlockDoor(doorId) {
        if (!(doorId in this.unlockedDoors)) return false;
        this.unlockedDoors[doorId] = true;

        const door = this.doors.find((item) => item.id === doorId);
        if (door && !door.isExit) {
            for (const [col, row] of door.tiles) {
                if (this.grid[row][col] === doorId) this.grid[row][col] = TILE.CORRIDOR;
            }
        }
        return true;
    }

    /** @param {string} grateId @returns {boolean} */
    unlockGrate(grateId) {
        if (!(grateId in this.unlockedGrates)) return false;
        this.unlockedGrates[grateId] = true;
        return true;
    }

    /**
     * Libera apenas as grades cuja chave exigida é exatamente `keyId`.
     * @param {number} keyId
     * @returns {GrateData[]} grades desbloqueadas nesta chamada
     */
    unlockGratesForKey(keyId) {
        const unlocked = [];
        for (const grate of this.grates) {
            if (grate.requiredKeyId !== keyId) continue;
            if (this.unlockedGrates[grate.id]) continue;
            this.unlockGrate(grate.id);
            unlocked.push(grate);
        }
        return unlocked;
    }

    /** @returns {boolean} */
    isExitUnlocked() {
        return this.unlockedDoors[105] === true;
    }

    /**
     * Grades liberadas permitem passagem apenas no estado pequeno. Enquanto
     * trancadas, só deixam atravessar quem vem do lado autorizado.
     * @param {GrateData} grate
     * @param {number} originX
     * @param {number} originY
     * @returns {boolean}
     */
    canPassGrate(grate, originX, originY) {
        if (this.unlockedGrates[grate.id]) return true;

        const cols = grate.tiles.map(([col]) => col);
        const rows = grate.tiles.map(([, row]) => row);
        const minX = Math.min(...cols) * this.tileSize;
        const maxX = (Math.max(...cols) + 1) * this.tileSize;
        const minY = Math.min(...rows) * this.tileSize;
        const maxY = (Math.max(...rows) + 1) * this.tileSize;

        // Dentro do conjunto de tiles: permite sair para qualquer lado.
        if (originX >= minX - 1 && originX <= maxX + 1 && originY >= minY - 1 && originY <= maxY + 1) {
            return true;
        }

        if (grate.openFrom === 'west') return originX <= minX + 1;
        if (grate.openFrom === 'east') return originX >= maxX - 1;
        if (grate.openFrom === 'north') return originY <= minY + 1;
        return originY >= maxY - 1;
    }

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} radius
     * @param {number} col
     * @param {number} row
     * @returns {boolean}
     */
    circleHitsTile(x, y, radius, col, row) {
        return circleIntersectsTile(x, y, radius, col * this.tileSize, row * this.tileSize, this.tileSize);
    }

    /**
     * @param {number} x
     * @param {number} y
     * @param {number} radius
     * @param {boolean} [isSmall]
     * @param {number} [originX]
     * @param {number} [originY]
     * @returns {boolean|{col:number,row:number,tile:number}}
     */
    checkCollision(x, y, radius, isSmall = false, originX, originY) {
        const minCol = Math.floor((x - radius) / this.tileSize);
        const maxCol = Math.floor((x + radius) / this.tileSize);
        const minRow = Math.floor((y - radius) / this.tileSize);
        const maxRow = Math.floor((y + radius) / this.tileSize);

        for (let row = minRow; row <= maxRow; row++) {
            for (let col = minCol; col <= maxCol; col++) {
                if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return true;

                const tile = this.grid[row][col];
                const solid = () => this.circleHitsTile(x, y, radius, col, row);

                if (tile === TILE.WALL) {
                    if (solid()) return { col, row, tile };
                    continue;
                }

                if (tile === TILE.DUCT) {
                    if (!isSmall) return { col, row, tile };
                    continue;
                }

                if (tile === TILE.GRATE) {
                    // Mesmo destrancada, a grade só é transponível no estado pequeno.
                    if (!isSmall) return { col, row, tile };
                    const grate = this.grateAt(col, row);
                    if (grate) {
                        const allowed =
                            originX !== undefined &&
                            originY !== undefined &&
                            this.canPassGrate(grate, originX, originY);
                        if (!allowed) return { col, row, tile };
                    }
                    continue;
                }

                if (tile === TILE.EXIT) {
                    if (!this.isExitUnlocked() && solid()) return { col, row, tile };
                    continue;
                }

                if (tile >= 101 && tile <= 105) {
                    if (!this.unlockedDoors[tile] && solid()) return { col, row, tile };
                    continue;
                }
            }
        }

        return false;
    }

    /** @returns {Decoration[]} */
    generateDecorations() {
        /** @type {Decoration[]} */
        const decors = [];

        for (const room of this.rooms) {
            const { x, y, w, h } = room.rect;
            const px = x * this.tileSize;
            const py = y * this.tileSize;
            const pw = w * this.tileSize;
            const ph = h * this.tileSize;

            if (room.theme !== 'corridor') {
                decors.push({ type: 'room_label', x: px + 8, y: py + 24, w: pw - 16, h: 16, text: room.name });
            }

            if (room.theme === 'classroom' || room.theme === 'teachers') {
                decors.push({
                    type: 'blackboard',
                    x: px + 20,
                    y: py + 6,
                    w: Math.min(180, pw - 40),
                    h: 12,
                    text: room.name
                });
                for (let row = 2; row < h - 2; row += 2) {
                    for (let col = 1; col < w - 1; col += 2) {
                        if (col === 2 && row === 2) continue;
                        decors.push({
                            type: 'desk',
                            x: px + col * this.tileSize + 6,
                            y: py + row * this.tileSize + 6,
                            w: 28,
                            h: 24
                        });
                    }
                }
            }

            if (room.theme === 'library') {
                for (let row = 1; row < h - 1; row += 4) {
                    decors.push({ type: 'bookshelf', x: px + 16, y: py + row * this.tileSize, w: 120, h: 28 });
                    decors.push({ type: 'bookshelf', x: px + pw - 136, y: py + row * this.tileSize, w: 120, h: 28 });
                }
                decors.push({ type: 'office_desk', x: px + pw / 2 - 50, y: py + ph / 2 - 20, w: 100, h: 40 });
            }

            if (room.theme === 'courtyard') {
                decors.push({ type: 'fountain', x: px + pw / 2 - 40, y: py + ph / 2 - 40, w: 80, h: 80 });
                decors.push({ type: 'planter', x: px + 16, y: py + 16, w: 80, h: 28 });
                decors.push({ type: 'planter', x: px + pw - 96, y: py + ph - 44, w: 80, h: 28 });
                decors.push({ type: 'bench', x: px + 24, y: py + ph / 2 - 8, w: 60, h: 16 });
            }

            if (room.theme === 'bathroom') {
                for (let col = 1; col < w - 1; col += 2) {
                    decors.push({ type: 'sink', x: px + col * this.tileSize, y: py + 6, w: 28, h: 20 });
                }
            }

            if (room.theme === 'kitchen') {
                decors.push({ type: 'counter', x: px + 16, y: py + 16, w: pw - 32, h: 24 });
                decors.push({ type: 'stove', x: px + 20, y: py + ph - 56, w: 40, h: 40 });
            }

            if (room.theme === 'cafeteria') {
                for (let row = 2; row < h - 1; row += 3) {
                    for (let col = 1; col < w - 1; col += 3) {
                        decors.push({
                            type: 'table',
                            x: px + col * this.tileSize + 4,
                            y: py + row * this.tileSize + 4,
                            w: 32,
                            h: 32
                        });
                    }
                }
            }

            if (room.theme === 'office') {
                decors.push({ type: 'office_desk', x: px + 24, y: py + 24, w: 100, h: 46 });
                decors.push({ type: 'cabinet', x: px + pw - 52, y: py + 20, w: 28, h: 50 });
            }

            if (room.theme === 'gym') {
                decors.push({ type: 'court', x: px + 20, y: py + 20, w: pw - 40, h: ph - 40 });
                decors.push({ type: 'hoop', x: px + pw / 2 - 6, y: py + 12, w: 12, h: 18 });
            }

            if (room.theme === 'exit') {
                decors.push({ type: 'exit_sign', x: px + 12, y: py + 8, w: 80, h: 20 });
            }

            if (room.theme === 'corridor') {
                for (let col = 2; col < w - 2; col += 7) {
                    decors.push({ type: 'locker', x: px + col * this.tileSize, y: py + 2, w: 36, h: 14 });
                }
            }
        }

        return decors;
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {{x:number,y:number,width:number,height:number}} camera
     */
    draw(ctx, camera) {
        const startCol = Math.max(0, Math.floor(camera.x / this.tileSize));
        const endCol = Math.min(this.cols - 1, Math.ceil((camera.x + camera.width) / this.tileSize));
        const startRow = Math.max(0, Math.floor(camera.y / this.tileSize));
        const endRow = Math.min(this.rows - 1, Math.ceil((camera.y + camera.height) / this.tileSize));

        for (let row = startRow; row <= endRow; row++) {
            for (let col = startCol; col <= endCol; col++) {
                this.drawTile(ctx, col, row, this.grid[row][col]);
            }
        }

        for (const dec of this.decorations) {
            if (
                dec.x + dec.w >= camera.x &&
                dec.x <= camera.x + camera.width &&
                dec.y + dec.h >= camera.y &&
                dec.y <= camera.y + camera.height
            ) {
                this.drawDecoration(ctx, dec);
            }
        }
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} col
     * @param {number} row
     * @param {number} tile
     */
    drawTile(ctx, col, row, tile) {
        const size = this.tileSize;
        const x = col * size;
        const y = row * size;
        const style = TILE_STYLES[tile];

        if (tile === 1) {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(x, y, size, size);
            ctx.fillStyle = '#334155';
            ctx.fillRect(x + 2, y + 2, size - 4, size - 4);
            return;
        }

        if (tile === TILE.DUCT) {
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(x, y, size, size);
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 2;
            ctx.strokeRect(x + 4, y + 4, size - 8, size - 8);
            ctx.beginPath();
            ctx.moveTo(x + 8, y + 14);
            ctx.lineTo(x + 32, y + 14);
            ctx.moveTo(x + 8, y + 20);
            ctx.lineTo(x + 32, y + 20);
            ctx.moveTo(x + 8, y + 26);
            ctx.lineTo(x + 32, y + 26);
            ctx.stroke();
            ctx.lineWidth = 1;
            return;
        }

        if (tile === TILE.GRATE) {
            const grate = this.grateAt(col, row);
            const unlocked = grate ? this.unlockedGrates[grate.id] : false;
            ctx.fillStyle = unlocked ? '#065f46' : '#312e81';
            ctx.fillRect(x, y, size, size);
            ctx.strokeStyle = unlocked ? '#34d399' : '#818cf8';
            ctx.lineWidth = 2;
            for (let i = 6; i < size; i += 7) {
                ctx.beginPath();
                ctx.moveTo(x + i, y + 5);
                ctx.lineTo(x + i, y + size - 5);
                ctx.stroke();
            }
            if (!unlocked) {
                ctx.fillStyle = '#c7d2fe';
                ctx.font = 'bold 13px Outfit';
                ctx.fillText('🔒', x + 12, y + 26);
            }
            ctx.lineWidth = 1;
            return;
        }

        if (tile === TILE.EXIT) {
            const unlocked = this.isExitUnlocked();
            ctx.fillStyle = unlocked ? '#047857' : '#064e3b';
            ctx.fillRect(x, y, size, size);
            ctx.fillStyle = unlocked ? '#34d399' : '#10b981';
            if (unlocked && (col + row) % 2 === 0) ctx.fillRect(x + 10, y + 10, 20, 20);
            if (!unlocked) {
                ctx.font = 'bold 15px Outfit';
                ctx.fillText('🔒', x + 11, y + 27);
            }
            return;
        }

        if (tile >= 101 && tile <= 105) {
            const door = this.doorForTile(tile);
            const key = door ? this.keys.find((item) => item.id === door.keyId) : undefined;
            const unlocked = this.unlockedDoors[tile];
            ctx.fillStyle = unlocked ? style?.fill || '#1e293b' : key ? key.color : '#ef4444';
            ctx.fillRect(x + 3, y + 3, size - 6, size - 6);
            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 14px Outfit';
            ctx.textAlign = 'center';
            ctx.fillText(unlocked ? '✓' : '🔒', x + size / 2, y + size / 2 + 5);
            ctx.textAlign = 'left';
            return;
        }

        const chosen = style || TILE_STYLES[0];
        ctx.fillStyle = chosen.fill;
        ctx.fillRect(x, y, size, size);
        ctx.strokeStyle = chosen.stroke;
        ctx.strokeRect(x, y, size, size);
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {Decoration} dec
     */
    drawDecoration(ctx, dec) {
        ctx.save();
        switch (dec.type) {
            case 'room_label':
                ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
                ctx.fillRect(dec.x, dec.y - 12, Math.min(dec.w, 190), 18);
                ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
                ctx.font = 'bold 11px Outfit';
                ctx.fillText(dec.text || '', dec.x + 6, dec.y);
                break;
            case 'blackboard':
                ctx.fillStyle = '#064e3b';
                ctx.fillRect(dec.x, dec.y, dec.w, dec.h);
                ctx.strokeStyle = '#78350f';
                ctx.lineWidth = 3;
                ctx.strokeRect(dec.x, dec.y, dec.w, dec.h);
                ctx.fillStyle = '#e2e8f0';
                ctx.font = '9px sans-serif';
                ctx.fillText(dec.text || '', dec.x + 6, dec.y + 9);
                break;
            case 'desk':
                ctx.fillStyle = '#d97706';
                ctx.fillRect(dec.x, dec.y, dec.w, dec.h);
                ctx.fillStyle = '#92400e';
                ctx.fillRect(dec.x + 2, dec.y + 2, dec.w - 4, 4);
                break;
            case 'locker':
                ctx.fillStyle = '#0284c7';
                ctx.fillRect(dec.x, dec.y, dec.w, dec.h);
                ctx.strokeStyle = '#0369a1';
                ctx.strokeRect(dec.x, dec.y, dec.w, dec.h);
                break;
            case 'bookshelf': {
                ctx.fillStyle = '#451a03';
                ctx.fillRect(dec.x, dec.y, dec.w, dec.h);
                const colors = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'];
                for (let i = 0; i < dec.w - 8; i += 8) {
                    ctx.fillStyle = colors[Math.floor(i / 8) % colors.length];
                    ctx.fillRect(dec.x + 4 + i, dec.y + 4, 6, dec.h - 8);
                }
                break;
            }
            case 'office_desk':
            case 'counter':
            case 'cabinet':
                ctx.fillStyle = dec.type === 'cabinet' ? '#1e293b' : '#334155';
                ctx.fillRect(dec.x, dec.y, dec.w, dec.h);
                ctx.fillStyle = '#94a3b8';
                ctx.fillRect(dec.x + 6, dec.y + 6, Math.min(34, dec.w - 12), 16);
                break;
            case 'sink':
                ctx.fillStyle = '#cbd5e1';
                ctx.beginPath();
                ctx.arc(dec.x + dec.w / 2, dec.y + dec.h / 2, dec.w / 3, 0, Math.PI * 2);
                ctx.fill();
                break;
            case 'fountain':
                ctx.fillStyle = '#0f766e';
                ctx.beginPath();
                ctx.arc(dec.x + dec.w / 2, dec.y + dec.h / 2, dec.w / 2, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = '#67e8f9';
                ctx.lineWidth = 3;
                ctx.stroke();
                break;
            case 'planter':
                ctx.fillStyle = '#7c2d12';
                ctx.fillRect(dec.x, dec.y + dec.h / 2, dec.w, dec.h / 2);
                ctx.fillStyle = '#22c55e';
                ctx.beginPath();
                ctx.arc(dec.x + dec.w / 2, dec.y + dec.h / 2, dec.h / 2, 0, Math.PI * 2);
                ctx.fill();
                break;
            case 'bench':
                ctx.fillStyle = '#a16207';
                ctx.fillRect(dec.x, dec.y, dec.w, dec.h);
                ctx.fillStyle = '#713f12';
                ctx.fillRect(dec.x + 4, dec.y + dec.h - 4, dec.w - 8, 4);
                break;
            case 'table':
                ctx.fillStyle = '#a16207';
                ctx.fillRect(dec.x, dec.y, dec.w, dec.h);
                ctx.fillStyle = '#fde68a';
                ctx.beginPath();
                ctx.arc(dec.x + dec.w / 2, dec.y + dec.h / 2, 5, 0, Math.PI * 2);
                ctx.fill();
                break;
            case 'stove':
                ctx.fillStyle = '#1f2937';
                ctx.fillRect(dec.x, dec.y, dec.w, dec.h);
                ctx.fillStyle = '#ef4444';
                ctx.beginPath();
                ctx.arc(dec.x + 12, dec.y + 12, 5, 0, Math.PI * 2);
                ctx.arc(dec.x + 28, dec.y + 12, 5, 0, Math.PI * 2);
                ctx.fill();
                break;
            case 'court':
                ctx.strokeStyle = 'rgba(253, 224, 71, 0.6)';
                ctx.lineWidth = 2;
                ctx.strokeRect(dec.x, dec.y, dec.w, dec.h);
                ctx.beginPath();
                ctx.moveTo(dec.x + dec.w / 2, dec.y);
                ctx.lineTo(dec.x + dec.w / 2, dec.y + dec.h);
                ctx.stroke();
                ctx.beginPath();
                ctx.arc(dec.x + dec.w / 2, dec.y + dec.h / 2, 30, 0, Math.PI * 2);
                ctx.stroke();
                break;
            case 'hoop':
                ctx.strokeStyle = '#f97316';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(dec.x + dec.w / 2, dec.y + dec.h, 6, 0, Math.PI);
                ctx.stroke();
                break;
            case 'exit_sign':
                ctx.fillStyle = '#10b981';
                ctx.fillRect(dec.x, dec.y, dec.w, dec.h);
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 12px Outfit';
                ctx.fillText('SAÍDA', dec.x + 14, dec.y + 14);
                break;
        }
        ctx.restore();
    }
}
