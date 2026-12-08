/* ==========================================================================
   ESCAPE DA ESCOLA — MOTOR DO JOGO (MAIS DIFÍCIL)
   ========================================================================== */

const DESIGN_WIDTH = 960;
const DESIGN_HEIGHT = 600;

const PLAYER_SPAWN = {
    x: SCHOOL_LEVEL.spawn.x * TILE_SIZE + TILE_SIZE / 2,
    y: SCHOOL_LEVEL.spawn.y * TILE_SIZE + TILE_SIZE / 2
};

const TOTAL_KEYS = SCHOOL_LEVEL.keys.length;
const EXIT_DOOR_ID = 105;

// Códigos físicos de tecla: independem do layout do teclado.
const MOVEMENT_CODES = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'
]);

// Mantém 90% da posição da câmera por frame a 60 FPS, independentemente do FPS.
const CAMERA_RETENTION_PER_SECOND = Math.pow(0.9, 60);

// NPCs fora da câmera patrulham a 15 Hz com dt acumulado; os visíveis
// continuam atualizando a cada frame para animação e cones suaves.
const NPC_OFFSCREEN_HZ = 15;
const NPC_OFFSCREEN_TICK = 1 / NPC_OFFSCREEN_HZ;

class AudioEngine {
    constructor() {
        /** @type {AudioContext|null} */
        this.ctx = null;
        this.enabled = true;
    }

    init() {
        if (!this.ctx) {
            const AudioCtor = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
            if (AudioCtor) this.ctx = new AudioCtor();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    playKeySound() {
        if (!this.enabled || !this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(587.33, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.2);
    }

    playFruitSound() {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const freqs = [330, 440, 554, 659, 880];
        freqs.forEach((f, i) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(f, now + i * 0.05);
            gain.gain.setValueAtTime(0.15, now + i * 0.05);
            gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.05 + 0.1);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + i * 0.05);
            osc.stop(now + i * 0.05 + 0.1);
        });
    }

    playDoorUnlockSound() {
        if (!this.enabled || !this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, this.ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(300, this.ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.2);
    }

    playAlertSound() {
        if (!this.enabled || !this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(800, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(400, this.ctx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.3);
    }

    playGameOverSound() {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.linearRampToValueAtTime(80, now + 0.6);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(now + 0.6);
    }

    playVictorySound() {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((f, i) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(f, now + i * 0.12);
            gain.gain.setValueAtTime(0.25, now + i * 0.12);
            gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.12 + 0.4);
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now + i * 0.12);
            osc.stop(now + i * 0.12 + 0.4);
        });
    }
}

class Game {
    constructor() {
        /** @type {HTMLCanvasElement} */
        this.canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('gameCanvas'));
        this.ctx = this.canvas.getContext('2d');
        this.audio = new AudioEngine();

        // O mundo continua em 960×600; o backing store recebe o devicePixelRatio
        // apenas para manter o desenho nítido em telas de alta densidade.
        this.viewWidth = DESIGN_WIDTH;
        this.viewHeight = DESIGN_HEIGHT;
        this.dpr = 1;

        // Camada auxiliar de escuridão: o destination-out é aplicado aqui,
        // nunca no canvas principal, preservando a opacidade do cenário.
        this.lightCanvas = document.createElement('canvas');
        this.lightCtx = this.lightCanvas.getContext('2d');

        this.state = 'START';
        this.lastTime = performance.now();
        /** @type {number|null} */
        this.toastTimeout = null;
        this.needsRender = true;

        this.applyCanvasResolution();
        this.setupUI();
        this.ranking = typeof Ranking !== 'undefined' ? new Ranking(this) : null;
        this.resetRun();
    }

    /** Ajusta o backing store do canvas ao devicePixelRatio atual. */
    applyCanvasResolution() {
        const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
        const targetWidth = Math.round(this.viewWidth * dpr);
        const targetHeight = Math.round(this.viewHeight * dpr);
        const changed = this.canvas.width !== targetWidth || this.canvas.height !== targetHeight;

        if (changed) {
            this.canvas.width = targetWidth;
            this.canvas.height = targetHeight;
        }
        if (this.ctx) this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (this.lightCanvas.width !== targetWidth || this.lightCanvas.height !== targetHeight) {
            this.lightCanvas.width = targetWidth;
            this.lightCanvas.height = targetHeight;
        }
        if (this.lightCtx) this.lightCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        this.dpr = dpr;
        if (changed) this.needsRender = true;
    }

    init() {
        this.bindEvents();
        requestAnimationFrame((t) => this.loop(t));
    }

    setupUI() {
        this.startScreen = document.getElementById('start-screen');
        this.gameOverScreen = document.getElementById('game-over-screen');
        this.victoryScreen = document.getElementById('victory-screen');
        this.hud = document.getElementById('hud');
        this.keysCountEl = document.getElementById('keys-count');
        this.keySlotEls = SCHOOL_LEVEL.keys.map(key => ({
            id: key.id,
            el: document.getElementById('key-slot-' + key.id)
        })).filter(entry => entry.el);
        this.fruitStatusEl = document.getElementById('fruit-status');
        this.fruitBarEl = document.getElementById('fruit-bar');
        this.gameTimeEl = document.getElementById('game-time');
        this.finalTimeEl = document.getElementById('final-time');
        this.toastEl = document.getElementById('toast-notification');
        this.toastMsgEl = document.getElementById('toast-message');
    }

    bindEvents() {
        window.addEventListener('keydown', (e) => {
            if (e.code === 'KeyR' && !e.repeat) {
                e.preventDefault();
                this.startGame();
                return;
            }

            if (MOVEMENT_CODES.has(e.code)) {
                e.preventDefault();
            }
            this.handleKey(e.code, true);
        });

        window.addEventListener('keyup', (e) => {
            this.handleKey(e.code, false);
        });

        // Evita teclas "presas" ao trocar de aba/janela.
        window.addEventListener('blur', () => this.clearInput());
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.clearInput();
        });
        window.addEventListener('resize', () => this.applyCanvasResolution());

        document.getElementById('start-btn').addEventListener('click', () => this.startGame());
        document.getElementById('restart-btn').addEventListener('click', () => this.startGame());
        document.getElementById('victory-restart-btn').addEventListener('click', () => this.startGame());
        document.getElementById('restart-run-btn').addEventListener('click', () => this.startGame());

        document.getElementById('sound-toggle').addEventListener('click', () => {
            this.audio.enabled = !this.audio.enabled;
            document.getElementById('sound-toggle').innerText = this.audio.enabled ? '🔊' : '🔇';
        });

        const rankingViewBtn = document.getElementById('ranking-view-btn');
        if (rankingViewBtn && this.ranking) {
            rankingViewBtn.addEventListener('click', () => this.ranking?.openViewer());
        }
    }

    /**
     * Atualiza o conjunto de teclas físicas pressionadas.
     * @param {string} code Código de `KeyboardEvent.code`.
     * @param {boolean} isPressed
     */
    handleKey(code, isPressed) {
        if (!MOVEMENT_CODES.has(code)) return;

        if (isPressed) this.keysDown.add(code);
        else this.keysDown.delete(code);

        this.syncInput();
    }

    syncInput() {
        this.input.up = this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp');
        this.input.down = this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown');
        this.input.left = this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft');
        this.input.right = this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight');
    }

    clearInput() {
        this.keysDown.clear();
        this.syncInput();
    }

    /** Reconstrói todo o estado mutável de uma partida. */
    resetRun() {
        // Reconstrói TODO o estado mutável da partida do zero.
        this.map = new SchoolMap();
        this.player = new Player(PLAYER_SPAWN.x, PLAYER_SPAWN.y);
        this.particleSystem = new ParticleSystem();

        this.keys = this.createKeys();
        this.fruits = this.createFruits();
        this.students = [];
        this.professors = [];
        this.guards = [];
        this.spawnEnemies();

        this.camera = {
            x: 0,
            y: 0,
            width: this.viewWidth,
            height: this.viewHeight
        };
        this.centerCameraOnPlayer();

        this.keysDown = new Set();
        this.input = {
            up: false,
            down: false,
            left: false,
            right: false
        };
        this.hudCache = {
            keyText: null,
            timeText: null,
            isSmall: null,
            barPercent: null
        };

        this.gameTime = 0;
        this.lastLockNotify = 0;
        this.npcTickAccumulator = 0;
        this.needsRender = true;

        if (this.toastTimeout) {
            clearTimeout(this.toastTimeout);
            this.toastTimeout = null;
        }
        if (this.toastEl) this.toastEl.classList.add('hidden');
        if (this.finalTimeEl) this.finalTimeEl.innerText = '00:00';

        this.hud.classList.add('hidden');
        this.hideEndScreens();
        if (this.ranking) this.ranking.close();

        this.lastTime = performance.now();
    }

    /** @returns {KeyItem[]} */
    createKeys() {
        return SCHOOL_LEVEL.keys.map(key =>
            new KeyItem(key.id, key.tileX, key.tileY, key.color)
        );
    }

    /** @returns {FruitItem[]} */
    createFruits() {
        return SCHOOL_LEVEL.fruits.map(fruit =>
            new FruitItem(fruit.tileX, fruit.tileY)
        );
    }

    /** Cria os 27 NPCs a partir do descritor do nível. */
    spawnEnemies() {
        for (const spawn of SCHOOL_LEVEL.enemies) {
            if (spawn.type === 'student') {
                this.students.push(new StudentEnemy(spawn.waypoints, spawn.speed));
            } else if (spawn.type === 'professor') {
                this.professors.push(new ProfessorEnemy(spawn.waypoints, spawn.speed, spawn.sector));
            } else if (spawn.type === 'guard') {
                this.guards.push(new SecurityGuard(spawn.waypoints, spawn.speed));
            }
        }
    }

    /**
     * @param {number} keyId
     * @returns {typeof SCHOOL_LEVEL.keys[number]|undefined}
     */
    keyDefinition(keyId) {
        return SCHOOL_LEVEL.keys.find(key => key.id === keyId);
    }

    /** @param {number} doorId @param {number} [margin] */
    isNearDoor(doorId, margin = 56) {
        const door = this.map.doors.find(item => item.id === doorId);
        if (!door) return false;
        return door.tiles.some(([col, row]) => {
            const x = col * TILE_SIZE + TILE_SIZE / 2;
            const y = row * TILE_SIZE + TILE_SIZE / 2;
            return Math.hypot(this.player.x - x, this.player.y - y) < margin;
        });
    }

    /** Abre a porta de saída quando as 5 chaves foram coletadas. */
    unlockExitIfComplete() {
        if (this.player.keyCount < TOTAL_KEYS || this.map.isExitUnlocked()) return;
        this.map.unlockDoor(EXIT_DOOR_ID);
        this.audio.playDoorUnlockSound();
        const door = this.map.doors.find(item => item.id === EXIT_DOOR_ID);
        if (door) {
            for (const [col, row] of door.tiles) {
                this.particleSystem.addPickupBurst(
                    col * TILE_SIZE + TILE_SIZE / 2,
                    row * TILE_SIZE + TILE_SIZE / 2,
                    '#10b981'
                );
            }
        }
        this.showNotification('🚪 As 5 chaves destrancaram a Saída Principal!', 4000);
    }

    /** Centraliza a câmera no spawn respeitando os limites do mapa. */
    centerCameraOnPlayer() {
        const maxX = Math.max(0, this.map.width - this.camera.width);
        const maxY = Math.max(0, this.map.height - this.camera.height);

        this.camera.x = Math.max(0, Math.min(this.player.x - this.camera.width / 2, maxX));
        this.camera.y = Math.max(0, Math.min(this.player.y - this.camera.height / 2, maxY));
    }

    /** Esconde simultaneamente as telas de derrota e vitória. */
    hideEndScreens() {
        this.gameOverScreen.classList.add('hidden');
        this.gameOverScreen.classList.remove('active');
        this.victoryScreen.classList.add('hidden');
        this.victoryScreen.classList.remove('active');
    }

    /** Inicia ou reinicia uma partida do zero. */
    startGame() {
        this.audio.init();

        // resetRun() deve ser a única fonte de reconstrução da partida.
        this.resetRun();
        this.state = 'PLAYING';

        this.startScreen.classList.remove('active');
        this.startScreen.classList.add('hidden');
        this.hud.classList.remove('hidden');

        this.updateHUD();
    }

    /**
     * @param {'GAMEOVER'|'VICTORY'} result
     */
    finishRun(result) {
        if (this.state !== 'PLAYING') return;

        this.state = result;
        this.hud.classList.add('hidden');
        this.needsRender = true;

        // Oculta as duas telas antes de ativar apenas a correta.
        this.hideEndScreens();

        if (result === 'VICTORY') {
            this.audio.playVictorySound();

            const safeTime = Math.max(0, this.gameTime);
            const mins = Math.floor(safeTime / 60).toString().padStart(2, '0');
            const secs = Math.floor(safeTime % 60).toString().padStart(2, '0');
            this.finalTimeEl.innerText = `${mins}:${secs}`;

            this.victoryScreen.classList.remove('hidden');
            this.victoryScreen.classList.add('active');
            if (this.ranking) this.ranking.openVictory(this.gameTime * 1000);
        } else {
            this.audio.playGameOverSound();
            this.gameOverScreen.classList.remove('hidden');
            this.gameOverScreen.classList.add('active');
        }
    }

    /** @param {number} dt */
    update(dt) {
        if (this.state !== 'PLAYING') return;

        this.gameTime += dt;

        this.player.update(this.input, this.map, dt, this.particleSystem);

        const targetCamX = this.player.x - this.camera.width / 2;
        const targetCamY = this.player.y - this.camera.height / 2;
        const cameraBlend = 1 - Math.pow(CAMERA_RETENTION_PER_SECOND, dt);
        this.camera.x += (targetCamX - this.camera.x) * cameraBlend;
        this.camera.y += (targetCamY - this.camera.y) * cameraBlend;
        this.camera.x = Math.max(0, Math.min(this.camera.x, this.map.width - this.camera.width));
        this.camera.y = Math.max(0, Math.min(this.camera.y, this.map.height - this.camera.height));

        this.keys.forEach(k => {
            k.update(dt);
            if (!k.collected && Math.hypot(this.player.x - k.x, this.player.y - k.y) < (this.player.radius + k.radius)) {
                k.collected = true;
                this.player.collectKey(k.id);
                this.audio.playKeySound();
                this.particleSystem.addPickupBurst(k.x, k.y, k.color);

                const keyDef = this.keyDefinition(k.id);
                if (keyDef) {
                    this.showNotification(`🔑 ${keyDef.name} coletada! Abre: ${keyDef.opens}.`, 4000);
                }

                this.unlockExitIfComplete();
                this.updateHUD();
            }
        });

        for (const door of this.map.doors) {
            if (this.map.unlockedDoors[door.id] || door.isExit) continue;

            if (this.player.keys[door.keyId]) {
                if (!this.isNearDoor(door.id)) continue;
                this.map.unlockDoor(door.id);
                this.audio.playDoorUnlockSound();
                const keyDef = this.keyDefinition(door.keyId);
                const color = keyDef ? keyDef.color : '#fbbf24';
                for (const [col, row] of door.tiles) {
                    this.particleSystem.addPickupBurst(
                        col * TILE_SIZE + TILE_SIZE / 2,
                        row * TILE_SIZE + TILE_SIZE / 2,
                        color
                    );
                }
                this.showNotification(`🚪 Porta aberta: ${door.name}!`, 3000);
            } else if (this.isNearDoor(door.id)) {
                if (!this.lastLockNotify || Date.now() - this.lastLockNotify > 3000) {
                    this.lastLockNotify = Date.now();
                    const keyDef = this.keyDefinition(door.keyId);
                    const keyName = keyDef ? keyDef.name : 'chave correta';
                    this.showNotification(`🔒 ${door.name} trancada. Precisa da ${keyName}.`, 2800);
                }
            }
        }

        if (!this.map.isExitUnlocked() && this.isNearDoor(EXIT_DOOR_ID, 60)) {
            if (!this.lastLockNotify || Date.now() - this.lastLockNotify > 3000) {
                this.lastLockNotify = Date.now();
                this.showNotification('🔒 Saída Principal trancada. Colete as 5 chaves da escola.', 2800);
            }
        }

        this.fruits.forEach(fruit => {
            fruit.update(dt);
            if (!fruit.collected && Math.hypot(this.player.x - fruit.x, this.player.y - fruit.y) < (this.player.radius + fruit.radius)) {
                fruit.collected = true;
                fruit.respawnTimer = fruit.respawnDelay;
                this.player.eatFruit();
                this.audio.playFruitSound();
                this.particleSystem.addPickupBurst(fruit.x, fruit.y, '#f43f5e');
            }
        });

        // Throttling: fora da câmera os NPCs acumulam dt e só atualizam a 15 Hz.
        this.npcTickAccumulator = (this.npcTickAccumulator || 0) + dt;
        let offscreenDt = 0;
        if (this.npcTickAccumulator >= NPC_OFFSCREEN_TICK) {
            offscreenDt = this.npcTickAccumulator;
            this.npcTickAccumulator %= NPC_OFFSCREEN_TICK;
        }
        const stepFor = (entity, margin) =>
            this.isInCameraView(entity.x, entity.y, margin) ? dt : offscreenDt;

        for (const s of this.students) {
            const step = stepFor(s, 60);
            if (step > 0) s.update(step, this.map);
            if (Math.hypot(this.player.x - s.x, this.player.y - s.y) < (this.player.radius + s.radius)) {
                this.finishRun('GAMEOVER');
                return;
            }
        }

        for (const p of this.professors) {
            const step = stepFor(p, p.fovDistance);
            if (step > 0) p.update(this.player, this.map, step, () => this.audio.playAlertSound(), this.camera);
            if (Math.hypot(this.player.x - p.x, this.player.y - p.y) < (this.player.radius + p.radius)) {
                this.finishRun('GAMEOVER');
                return;
            }
        }

        for (const g of this.guards) {
            const step = stepFor(g, g.fovDistance);
            if (step > 0) g.update(this.player, this.map, step, () => this.audio.playAlertSound(), this.camera);
            if (Math.hypot(this.player.x - g.x, this.player.y - g.y) < (this.player.radius + g.radius)) {
                this.finishRun('GAMEOVER');
                return;
            }
        }

        this.particleSystem.update(dt);

        const playerCol = Math.floor(this.player.x / TILE_SIZE);
        const playerRow = Math.floor(this.player.y / TILE_SIZE);
        if (this.map.isExitUnlocked() && this.map.tileAt(playerCol, playerRow) === TILE.EXIT) {
            this.finishRun('VICTORY');
            return;
        }

        this.updateHUD();
    }

    /**
     * @param {string} msg
     * @param {number} [duration]
     */
    showNotification(msg, duration = 3500) {
        if (!this.toastEl) this.toastEl = document.getElementById('toast-notification');
        if (!this.toastMsgEl) this.toastMsgEl = document.getElementById('toast-message');
        
        if (this.toastEl && this.toastMsgEl) {
            this.toastMsgEl.innerText = msg;
            this.toastEl.classList.remove('hidden');
            
            if (this.toastTimeout) clearTimeout(this.toastTimeout);
            this.toastTimeout = setTimeout(() => {
                this.toastEl.classList.add('hidden');
            }, duration);
        }
    }

    updateHUD() {
        const keyText = `${this.player.keyCount}/${TOTAL_KEYS}`;
        if (this.hudCache.keyText !== keyText) {
            if (this.keysCountEl) this.keysCountEl.innerText = keyText;
            for (const slot of this.keySlotEls) {
                slot.el.classList.toggle('collected', this.player.keys[slot.id] === true);
            }
            this.hudCache.keyText = keyText;
        }

        const safeTime = Math.max(0, this.gameTime);
        const mins = Math.floor(safeTime / 60).toString().padStart(2, '0');
        const secs = Math.floor(safeTime % 60).toString().padStart(2, '0');
        const timeText = `${mins}:${secs}`;
        if (this.hudCache.timeText !== timeText) {
            this.gameTimeEl.innerText = timeText;
            this.hudCache.timeText = timeText;
        }

        if (this.player.isSmall) {
            if (this.hudCache.isSmall !== true) {
                this.fruitStatusEl.classList.remove('inactive');
                this.hudCache.isSmall = true;
            }
            const pct = Math.max(0, (this.player.shrinkTimer / this.player.maxShrinkDuration) * 100);
            const barPercent = Math.round(pct * 10) / 10;
            if (this.hudCache.barPercent !== barPercent) {
                this.fruitBarEl.style.width = `${barPercent}%`;
                this.hudCache.barPercent = barPercent;
            }
        } else {
            if (this.hudCache.isSmall !== false) {
                this.fruitStatusEl.classList.add('inactive');
                this.hudCache.isSmall = false;
            }
            this.hudCache.barPercent = null;
        }
    }

    /**
     * Indica se uma entidade está dentro (ou próxima) da câmera.
     * @param {number} x
     * @param {number} y
     * @param {number} margin
     */
    isInCameraView(x, y, margin = 0) {
        return x >= this.camera.x - margin &&
            x <= this.camera.x + this.camera.width + margin &&
            y >= this.camera.y - margin &&
            y <= this.camera.y + this.camera.height + margin;
    }

    render() {
        this.ctx.clearRect(0, 0, this.viewWidth, this.viewHeight);

        this.ctx.save();
        this.ctx.translate(-this.camera.x, -this.camera.y);

        this.map.draw(this.ctx, this.camera);

        this.keys.forEach(k => {
            if (this.isInCameraView(k.x, k.y, 30)) k.draw(this.ctx);
        });
        this.fruits.forEach(f => {
            if (this.isInCameraView(f.x, f.y, 30)) f.draw(this.ctx);
        });

        // Culling antes do raycast do cone: guardas fora da câmera não pagam
        // o custo de traçar dezenas de raios por frame.
        this.guards.forEach(g => {
            if (this.isInCameraView(g.x, g.y, g.fovDistance)) {
                g.drawFlashlightCone(this.ctx, this.map);
            }
        });
        this.professors.forEach(p => {
            if (this.isInCameraView(p.x, p.y, p.fovDistance)) {
                p.drawFlashlightCone(this.ctx, this.map);
            }
        });

        this.students.forEach(s => {
            if (this.isInCameraView(s.x, s.y, 40)) s.draw(this.ctx);
        });
        this.professors.forEach(p => {
            if (this.isInCameraView(p.x, p.y, 40)) p.draw(this.ctx);
        });
        this.guards.forEach(g => {
            if (this.isInCameraView(g.x, g.y, 40)) g.draw(this.ctx);
        });

        this.player.draw(this.ctx);

        this.particleSystem.draw(this.ctx);

        this.ctx.restore();

        // A camada de luz é desenhada em coordenadas de tela, depois que o
        // mundo foi restaurado, para não depender da translação da câmera.
        this.drawLightingLayer();
    }

    drawLightingLayer() {
        const lightCtx = this.lightCtx;
        const width = this.viewWidth;
        const height = this.viewHeight;

        lightCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        lightCtx.clearRect(0, 0, width, height);

        // Escuridão ambiente.
        lightCtx.fillStyle = 'rgba(11, 15, 25, 0.45)';
        lightCtx.fillRect(0, 0, width, height);

        const spotX = this.player.x - this.camera.x;
        const spotY = this.player.y - this.camera.y;
        const spotRadius = this.player.isSmall ? 130 : 180;

        // O destination-out é aplicado SOMENTE no canvas auxiliar: ele abre
        // um buraco na escuridão sem apagar o cenário/jogador do canvas real.
        const grad = lightCtx.createRadialGradient(spotX, spotY, 10, spotX, spotY, spotRadius);
        grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
        grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.35)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        lightCtx.globalCompositeOperation = 'destination-out';
        lightCtx.fillStyle = grad;
        lightCtx.beginPath();
        lightCtx.arc(spotX, spotY, spotRadius, 0, Math.PI * 2);
        lightCtx.fill();
        lightCtx.globalCompositeOperation = 'source-over';

        this.ctx.drawImage(this.lightCanvas, 0, 0, width, height);
    }

    /** @param {number} currentTime */
    loop(currentTime) {
        const dt = Math.min(Math.max((currentTime - this.lastTime) / 1000, 0), 0.1);
        this.lastTime = currentTime;

        this.update(dt);

        // Em START/GAMEOVER/VICTORY o mundo fica estático: renderiza apenas
        // o frame necessário em vez de redesenhar tudo continuamente.
        if (this.state === 'PLAYING' || this.needsRender) {
            this.render();
            this.needsRender = false;
        }

        requestAnimationFrame((t) => this.loop(t));
    }
}