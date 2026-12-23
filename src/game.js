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
const MOVEMENT_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

// Mantém 90% da posição da câmera por frame a 60 FPS, independentemente do FPS.
const CAMERA_RETENTION_PER_SECOND = Math.pow(0.9, 60);

// NPCs fora da câmera patrulham a 15 Hz com dt acumulado; os visíveis
// continuam atualizando a cada frame para animação e cones suaves.
const NPC_OFFSCREEN_HZ = 15;
const NPC_OFFSCREEN_TICK = 1 / NPC_OFFSCREEN_HZ;

class Game {
    constructor() {
        /** @type {HTMLCanvasElement} */
        this.canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game-canvas'));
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
        this.rankingService = typeof RankingService !== 'undefined' ? new RankingService(this) : null;

        this.isTouchDevice = this.detectTouchDevice();
        this.isPortraitBlocked = false;
        this.joystickScale = typeof loadJoystickScale === 'function' ? loadJoystickScale() : 1;
        this.touchJoystick =
            typeof TouchJoystick !== 'undefined'
                ? new TouchJoystick({
                      zoneElement: document.getElementById('touch-joystick-zone'),
                      baseElement: document.getElementById('touch-joystick'),
                      knobElement: document.getElementById('touch-joystick-knob'),
                      containerElement: this.container,
                      scale: this.joystickScale
                  })
                : null;

        this.resetRun();
        this.handleViewportChange();
        this.updateJoystickScaleUI();
    }

    /** @returns {boolean} */
    detectTouchDevice() {
        if (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) return true;
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            return window.matchMedia('(pointer: coarse)').matches;
        }
        return false;
    }

    /** @returns {boolean} */
    detectPortrait() {
        if (typeof window === 'undefined') return false;
        if (typeof window.matchMedia === 'function') {
            return window.matchMedia('(orientation: portrait)').matches;
        }
        const width = window.innerWidth || 0;
        const height = window.innerHeight || 0;
        return height > width;
    }

    /**
     * Em touch o container ocupa a viewport dinâmica inteira; no desktop
     * permanece o palco 960×600 (16:10) centralizado.
     */
    applyViewportLayout() {
        if (!this.container) return;
        if (this.isTouchDevice) {
            this.container.style.width = '100vw';
            this.container.style.height = '100dvh';
            this.container.style.aspectRatio = 'auto';
            this.container.style.borderRadius = '0';
        } else {
            this.container.style.width = '';
            this.container.style.height = '';
            this.container.style.aspectRatio = '';
            this.container.style.borderRadius = '';
        }
    }

    /**
     * Mantém a altura lógica em 600 e deriva a largura da proporção real,
     * preservando a escala dos sprites e evitando distorção/cortes.
     */
    updateViewportMetrics() {
        if (!this.isTouchDevice) {
            this.viewWidth = DESIGN_WIDTH;
            this.viewHeight = DESIGN_HEIGHT;
            return;
        }

        const rect =
            this.container && typeof this.container.getBoundingClientRect === 'function'
                ? this.container.getBoundingClientRect()
                : { width: 0, height: 0 };
        const width = rect.width || (typeof window !== 'undefined' && window.innerWidth) || DESIGN_WIDTH;
        const height = rect.height || (typeof window !== 'undefined' && window.innerHeight) || DESIGN_HEIGHT;

        this.viewHeight = DESIGN_HEIGHT;
        this.viewWidth = Math.max(1, Math.round(DESIGN_HEIGHT * (width / Math.max(1, height))));
    }

    /** Reavalia orientação, overlay de rotação, viewport e visibilidade do joystick. */
    handleViewportChange() {
        this.isPortraitBlocked = this.isTouchDevice && this.detectPortrait();
        if (this.orientationOverlay) {
            this.orientationOverlay.classList.toggle('hidden', !this.isPortraitBlocked);
            this.orientationOverlay.classList.toggle('flex', this.isPortraitBlocked);
        }

        this.applyViewportLayout();
        this.updateViewportMetrics();
        if (this.camera) {
            this.camera.width = this.viewWidth;
            this.camera.height = this.viewHeight;
        }

        this.updateTouchControls();
        this.applyCanvasResolution();
    }

    updateTouchControls() {
        if (!this.touchJoystick) return;
        const enabled = this.isTouchDevice && !this.isPortraitBlocked && this.state === 'PLAYING';
        this.touchJoystick.setEnabled(enabled);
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
        this.container = document.getElementById('game-container');
        this.startScreen = document.getElementById('start-screen');
        this.gameOverScreen = document.getElementById('game-over-screen');
        this.victoryScreen = document.getElementById('victory-screen');
        this.hud = document.getElementById('hud');
        this.keyCountElement = document.getElementById('hud-key-count');
        this.keySlotElements = SCHOOL_LEVEL.keys
            .map((key) => ({
                id: key.id,
                element: document.getElementById('hud-key-slot-' + key.id)
            }))
            .filter((entry) => entry.element);
        this.shrinkStatusElement = document.getElementById('hud-shrink-status');
        this.shrinkBarElement = document.getElementById('hud-shrink-bar');
        this.gameTimeElement = document.getElementById('hud-game-time');
        this.finalTimeElement = document.getElementById('victory-final-time');
        this.toastElement = document.getElementById('toast-notification');
        this.toastMessageElement = document.getElementById('toast-message');
        this.orientationOverlay = document.getElementById('mobile-orientation-overlay');
        this.fullscreenButton = document.getElementById('hud-fullscreen-btn');
        this.hudJoystickSizeButton = document.getElementById('hud-joystick-size-btn');
        this.startJoystickSizeElement = document.getElementById('start-joystick-size');
        this.startJoystickScaleButtons = [
            { scale: 0.75, element: document.getElementById('start-joystick-scale-small') },
            { scale: 1, element: document.getElementById('start-joystick-scale-medium') },
            { scale: 1.5, element: document.getElementById('start-joystick-scale-large') }
        ];
        this.pauseScreen = document.getElementById('pause-screen');
        this.pauseButton = document.getElementById('hud-pause-btn');
        this.pauseResumeButton = document.getElementById('pause-resume-btn');
        this.pauseRestartButton = document.getElementById('pause-restart-btn');
        this.pauseJoystickSizeElement = document.getElementById('pause-joystick-size');
        this.pauseJoystickScaleButtons = [
            { scale: 0.75, element: document.getElementById('pause-joystick-scale-small') },
            { scale: 1, element: document.getElementById('pause-joystick-scale-medium') },
            { scale: 1.5, element: document.getElementById('pause-joystick-scale-large') }
        ];
    }

    /**
     * Ignora atalhos e movimento enquanto o jogador digita em um campo.
     * @param {KeyboardEvent} event
     * @returns {boolean}
     */
    shouldIgnoreKeyboardEvent(event) {
        const target = /** @type {HTMLElement|null} */ (event.target);
        const tag = target ? target.tagName : '';
        return tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(target && target.isContentEditable);
    }

    bindEvents() {
        window.addEventListener('keydown', (e) => {
            if (this.shouldIgnoreKeyboardEvent(e)) return;

            if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
                e.preventDefault();
                this.togglePause();
                return;
            }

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
            if (this.shouldIgnoreKeyboardEvent(e)) return;
            this.handleKey(e.code, false);
        });

        // Evita teclas/joystick "presos" ao trocar de aba/janela.
        window.addEventListener('blur', () => {
            this.clearInput();
            if (this.touchJoystick) this.touchJoystick.reset();
        });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this.clearInput();
                if (this.touchJoystick) this.touchJoystick.reset();
            }
        });
        window.addEventListener('resize', () => this.handleViewportChange());
        window.addEventListener('orientationchange', () => this.handleViewportChange());
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', () => this.handleViewportChange());
        }

        document.getElementById('start-game-btn').addEventListener('click', () => this.startGame());
        document.getElementById('game-over-restart-btn').addEventListener('click', () => this.startGame());
        document.getElementById('victory-restart-btn').addEventListener('click', () => this.startGame());
        document.getElementById('hud-restart-btn').addEventListener('click', () => this.startGame());

        document.getElementById('hud-sound-toggle').addEventListener('click', () => {
            this.audio.enabled = !this.audio.enabled;
            document.getElementById('hud-sound-toggle').innerText = this.audio.enabled ? '🔊' : '🔇';
        });

        const rankingViewButton = document.getElementById('ranking-view-btn');
        if (rankingViewButton && this.rankingService) {
            rankingViewButton.addEventListener('click', () => this.rankingService?.openViewer());
        }

        if (this.fullscreenButton) {
            const root = document.documentElement;
            const canFullscreen = Boolean(
                root && (root.requestFullscreen || /** @type {any} */ (root).webkitRequestFullscreen)
            );
            if (!canFullscreen) this.fullscreenButton.classList.add('hidden');
            this.fullscreenButton.addEventListener('click', () => this.toggleFullscreen());
        }

        for (const option of this.startJoystickScaleButtons) {
            if (option.element) {
                option.element.addEventListener('click', () => this.applyJoystickScale(option.scale));
            }
        }
        if (this.hudJoystickSizeButton) {
            this.hudJoystickSizeButton.addEventListener('click', () => this.cycleJoystickScale());
        }

        if (this.pauseButton) this.pauseButton.addEventListener('click', () => this.togglePause());
        if (this.pauseResumeButton) this.pauseResumeButton.addEventListener('click', () => this.resumeGame());
        if (this.pauseRestartButton) this.pauseRestartButton.addEventListener('click', () => this.startGame());
        for (const option of this.pauseJoystickScaleButtons) {
            if (option.element) {
                option.element.addEventListener('click', () => this.applyJoystickScale(option.scale));
            }
        }
    }

    /** Alterna pausa apenas durante uma partida ativa. */
    togglePause() {
        if (this.state === 'PLAYING') this.pauseGame();
        else if (this.state === 'PAUSED') this.resumeGame();
    }

    pauseGame() {
        if (this.state !== 'PLAYING') return;
        this.state = 'PAUSED';
        this.clearInput();
        if (this.touchJoystick) this.touchJoystick.reset();
        if (this.pauseScreen) this.pauseScreen.classList.remove('hidden');
        if (this.pauseButton) this.pauseButton.innerText = '▶';
        this.updateTouchControls();
        this.needsRender = true;
    }

    resumeGame() {
        if (this.state !== 'PAUSED') return;
        this.state = 'PLAYING';
        if (this.pauseScreen) this.pauseScreen.classList.add('hidden');
        if (this.pauseButton) this.pauseButton.innerText = '⏸';
        this.updateTouchControls();
        this.lastTime = performance.now();
        this.needsRender = true;
    }

    /** @param {number} scale */
    applyJoystickScale(scale) {
        this.joystickScale = typeof saveJoystickScale === 'function' ? saveJoystickScale(scale) : scale;
        if (this.touchJoystick) this.touchJoystick.setScale(this.joystickScale);
        this.updateJoystickScaleUI();
    }

    cycleJoystickScale() {
        const options = typeof JOYSTICK_SCALE_OPTIONS !== 'undefined' ? JOYSTICK_SCALE_OPTIONS : [0.75, 1, 1.5];
        const index = options.indexOf(this.joystickScale);
        this.applyJoystickScale(options[(index + 1) % options.length]);
    }

    updateJoystickScaleUI() {
        const label = typeof joystickScaleLabel === 'function' ? joystickScaleLabel(this.joystickScale) : 'M';

        if (this.hudJoystickSizeButton) {
            this.hudJoystickSizeButton.innerText = `🎮 ${label}`;
            this.hudJoystickSizeButton.classList.toggle('hidden', !this.isTouchDevice);
            this.hudJoystickSizeButton.classList.toggle('flex', this.isTouchDevice);
        }
        for (const element of [this.startJoystickSizeElement, this.pauseJoystickSizeElement]) {
            if (!element) continue;
            element.classList.toggle('hidden', !this.isTouchDevice);
            element.classList.toggle('flex', this.isTouchDevice);
        }
        const scaleButtons = [...this.startJoystickScaleButtons, ...this.pauseJoystickScaleButtons];
        for (const option of scaleButtons) {
            if (!option.element) continue;
            const active = option.scale === this.joystickScale;
            option.element.classList.toggle('bg-indigo-500', active);
            option.element.classList.toggle('text-white', active);
            option.element.classList.toggle('bg-slate-800', !active);
        }
    }

    /** @returns {{x:number,y:number,icon:string}|null} */
    getObjectiveTarget() {
        const nextKey = this.keys.filter((key) => !key.collected).sort((a, b) => a.id - b.id)[0];
        if (nextKey) return { x: nextKey.x, y: nextKey.y, icon: '🔑' };

        const exitDoor = this.map.doors.find((door) => door.isExit);
        if (exitDoor) {
            const [col, row] = exitDoor.tiles[0];
            return {
                x: col * TILE_SIZE + TILE_SIZE / 2,
                y: row * TILE_SIZE + TILE_SIZE / 2,
                icon: '🚪'
            };
        }
        return null;
    }

    /** Marcador de borda apontando para a próxima chave ou para a saída. */
    drawObjectivePointer() {
        if (this.state !== 'PLAYING') return;

        const target = this.getObjectiveTarget();
        if (!target) return;

        const pointer = computeEdgePointer(target, this.camera, 40);
        if (!pointer.offscreen) return;

        const screenX = pointer.x - this.camera.x;
        const screenY = pointer.y - this.camera.y;
        const ctx = this.ctx;

        ctx.save();
        ctx.translate(screenX, screenY);
        ctx.rotate(pointer.angle);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-8, 8);
        ctx.lineTo(-8, -8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.translate(screenX, screenY);
        ctx.translate(-Math.cos(pointer.angle) * 30, -Math.sin(pointer.angle) * 30);
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 12px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${target.icon} ${Math.round(pointer.distance / TILE_SIZE)} m`, 0, -12);
        ctx.restore();
    }

    /** Alterna tela cheia quando o navegador suporta (com prefixo webkit no mobile). */
    toggleFullscreen() {
        const root = /** @type {any} */ (document.documentElement);
        if (!root) return;

        const documentAny = /** @type {any} */ (document);
        const fullscreenElement = document.fullscreenElement || documentAny.webkitFullscreenElement;
        if (fullscreenElement) {
            const exit = document.exitFullscreen || documentAny.webkitExitFullscreen;
            if (exit) exit.call(document);
            return;
        }

        const request = root.requestFullscreen || root.webkitRequestFullscreen;
        if (request) {
            const result = request.call(root);
            if (result && typeof result.catch === 'function') result.catch(() => {});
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
            right: false,
            x: 0,
            y: 0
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
        if (this.toastElement) this.toastElement.classList.add('hidden');
        if (this.finalTimeElement) this.finalTimeElement.innerText = '00:00';

        this.hud.classList.add('hidden');
        this.hideEndScreens();
        if (this.rankingService) this.rankingService.close();

        if (this.touchJoystick) this.touchJoystick.reset();
        if (this.pauseScreen) this.pauseScreen.classList.add('hidden');
        if (this.pauseButton) this.pauseButton.innerText = '⏸';
        this.updateTouchControls();

        this.lastTime = performance.now();
    }

    /** @returns {KeyItem[]} */
    createKeys() {
        return SCHOOL_LEVEL.keys.map((key) => new KeyItem(key.id, key.tileX, key.tileY, key.color));
    }

    /** @returns {FruitItem[]} */
    createFruits() {
        return SCHOOL_LEVEL.fruits.map((fruit) => new FruitItem(fruit.tileX, fruit.tileY));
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
        return SCHOOL_LEVEL.keys.find((key) => key.id === keyId);
    }

    /** @param {number} doorId @param {number} [margin] */
    isNearDoor(doorId, margin = 56) {
        const door = this.map.doors.find((item) => item.id === doorId);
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
        const door = this.map.doors.find((item) => item.id === EXIT_DOOR_ID);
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
        this.victoryScreen.classList.add('hidden');
    }

    /** Fecha overlays e volta ao menu principal. */
    showStartScreen() {
        this.resetRun();
        this.state = 'START';
        this.startScreen.classList.remove('hidden');
        this.hud.classList.add('hidden');
        this.hideEndScreens();
        if (this.pauseScreen) this.pauseScreen.classList.add('hidden');
        this.updateTouchControls();
        this.needsRender = true;
    }

    /** Inicia ou reinicia uma partida do zero. */
    startGame() {
        this.audio.init();

        // resetRun() deve ser a única fonte de reconstrução da partida.
        this.resetRun();
        this.state = 'PLAYING';

        this.startScreen.classList.add('hidden');
        this.hud.classList.remove('hidden');

        this.updateTouchControls();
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
        if (this.touchJoystick) this.touchJoystick.reset();
        if (this.pauseScreen) this.pauseScreen.classList.add('hidden');
        if (this.pauseButton) this.pauseButton.innerText = '⏸';
        this.updateTouchControls();

        // Oculta as duas telas antes de ativar apenas a correta.
        this.hideEndScreens();

        if (result === 'VICTORY') {
            this.audio.playVictorySound();

            const safeTime = Math.max(0, this.gameTime);
            const mins = Math.floor(safeTime / 60)
                .toString()
                .padStart(2, '0');
            const secs = Math.floor(safeTime % 60)
                .toString()
                .padStart(2, '0');
            this.finalTimeElement.innerText = `${mins}:${secs}`;

            this.victoryScreen.classList.remove('hidden');
            if (this.rankingService) this.rankingService.openVictory(this.gameTime * 1000);
        } else {
            this.audio.playGameOverSound();
            this.gameOverScreen.classList.remove('hidden');
        }
    }

    /** @param {number} dt */
    update(dt) {
        // Bloqueio de orientação em portrait pausa o mundo até girar para landscape.
        if (this.state !== 'PLAYING' || this.isPortraitBlocked) return;

        this.gameTime += dt;

        const joystickVector =
            this.touchJoystick && this.touchJoystick.enabled ? this.touchJoystick.vector : { x: 0, y: 0 };
        this.input.x = joystickVector.x;
        this.input.y = joystickVector.y;

        this.player.update(this.input, this.map, dt, this.particleSystem);

        const targetCamX = this.player.x - this.camera.width / 2;
        const targetCamY = this.player.y - this.camera.height / 2;
        const cameraBlend = 1 - Math.pow(CAMERA_RETENTION_PER_SECOND, dt);
        this.camera.x += (targetCamX - this.camera.x) * cameraBlend;
        this.camera.y += (targetCamY - this.camera.y) * cameraBlend;
        this.camera.x = Math.max(0, Math.min(this.camera.x, this.map.width - this.camera.width));
        this.camera.y = Math.max(0, Math.min(this.camera.y, this.map.height - this.camera.height));

        this.keys.forEach((k) => {
            k.update(dt);
            if (!k.collected && circlesOverlap(this.player.x, this.player.y, this.player.radius, k.x, k.y, k.radius)) {
                k.collected = true;
                this.player.collectKey(k.id);
                this.audio.playKeySound();
                this.particleSystem.addPickupBurst(k.x, k.y, k.color);

                const keyDef = this.keyDefinition(k.id);
                if (keyDef) {
                    this.showNotification(`🔑 ${keyDef.name} coletada! Abre: ${keyDef.opens}.`, 4000);
                }

                const unlockedGrates = this.map.unlockGratesForKey(k.id);
                if (unlockedGrates.length) {
                    this.audio.playDoorUnlockSound();
                    for (const grate of unlockedGrates) {
                        for (const [col, row] of grate.tiles) {
                            this.particleSystem.addPickupBurst(
                                col * TILE_SIZE + TILE_SIZE / 2,
                                row * TILE_SIZE + TILE_SIZE / 2,
                                '#a855f7'
                            );
                        }
                    }
                    this.showNotification('🔓 Grade do Duto liberada!', 3500);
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

        this.fruits.forEach((fruit) => {
            fruit.update(dt);
            if (
                !fruit.collected &&
                circlesOverlap(this.player.x, this.player.y, this.player.radius, fruit.x, fruit.y, fruit.radius)
            ) {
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
        const stepFor = (entity, margin) => (this.isInCameraView(entity.x, entity.y, margin) ? dt : offscreenDt);

        for (const s of this.students) {
            const step = stepFor(s, 60);
            if (step > 0) s.update(step, this.map);
            if (circlesOverlap(this.player.x, this.player.y, this.player.radius, s.x, s.y, s.radius)) {
                this.finishRun('GAMEOVER');
                return;
            }
        }

        for (const p of this.professors) {
            const step = stepFor(p, p.fovDistance);
            if (step > 0) p.update(this.player, this.map, step, () => this.audio.playAlertSound(), this.camera);
            if (circlesOverlap(this.player.x, this.player.y, this.player.radius, p.x, p.y, p.radius)) {
                this.finishRun('GAMEOVER');
                return;
            }
        }

        for (const g of this.guards) {
            const step = stepFor(g, g.fovDistance);
            if (step > 0) g.update(this.player, this.map, step, () => this.audio.playAlertSound(), this.camera);
            if (circlesOverlap(this.player.x, this.player.y, this.player.radius, g.x, g.y, g.radius)) {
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
        if (!this.toastElement) this.toastElement = document.getElementById('toast-notification');
        if (!this.toastMessageElement) this.toastMessageElement = document.getElementById('toast-message');

        if (this.toastElement && this.toastMessageElement) {
            this.toastMessageElement.innerText = msg;
            this.toastElement.classList.remove('hidden');

            if (this.toastTimeout) clearTimeout(this.toastTimeout);
            this.toastTimeout = setTimeout(() => {
                this.toastElement.classList.add('hidden');
            }, duration);
        }
    }

    updateHUD() {
        const keyText = `${this.player.keyCount}/${TOTAL_KEYS}`;
        if (this.hudCache.keyText !== keyText) {
            if (this.keyCountElement) this.keyCountElement.innerText = keyText;
            for (const slot of this.keySlotElements) {
                const collected = this.player.keys[slot.id] === true;
                slot.element.classList.toggle('opacity-40', !collected);
                slot.element.classList.toggle('grayscale', !collected);
                slot.element.classList.toggle('opacity-100', collected);
                slot.element.classList.toggle('scale-110', collected);
            }
            this.hudCache.keyText = keyText;
        }

        const safeTime = Math.max(0, this.gameTime);
        const mins = Math.floor(safeTime / 60)
            .toString()
            .padStart(2, '0');
        const secs = Math.floor(safeTime % 60)
            .toString()
            .padStart(2, '0');
        const timeText = `${mins}:${secs}`;
        if (this.hudCache.timeText !== timeText) {
            this.gameTimeElement.innerText = timeText;
            this.hudCache.timeText = timeText;
        }

        if (this.player.isSmall) {
            if (this.hudCache.isSmall !== true) {
                this.shrinkStatusElement.classList.remove('hidden');
                this.hudCache.isSmall = true;
            }
            const pct = Math.max(0, (this.player.shrinkTimer / this.player.maxShrinkDuration) * 100);
            const barPercent = Math.round(pct * 10) / 10;
            if (this.hudCache.barPercent !== barPercent) {
                this.shrinkBarElement.style.width = `${barPercent}%`;
                this.hudCache.barPercent = barPercent;
            }
        } else {
            if (this.hudCache.isSmall !== false) {
                this.shrinkStatusElement.classList.add('hidden');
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
        return (
            x >= this.camera.x - margin &&
            x <= this.camera.x + this.camera.width + margin &&
            y >= this.camera.y - margin &&
            y <= this.camera.y + this.camera.height + margin
        );
    }

    render() {
        this.ctx.clearRect(0, 0, this.viewWidth, this.viewHeight);

        this.ctx.save();
        this.ctx.translate(-this.camera.x, -this.camera.y);

        this.map.draw(this.ctx, this.camera);

        this.keys.forEach((k) => {
            if (this.isInCameraView(k.x, k.y, 30)) k.draw(this.ctx);
        });
        this.fruits.forEach((f) => {
            if (this.isInCameraView(f.x, f.y, 30)) f.draw(this.ctx);
        });

        // Culling antes do raycast do cone: guardas fora da câmera não pagam
        // o custo de traçar dezenas de raios por frame.
        this.guards.forEach((g) => {
            if (this.isInCameraView(g.x, g.y, g.fovDistance)) {
                g.drawFlashlightCone(this.ctx, this.map);
            }
        });
        this.professors.forEach((p) => {
            if (this.isInCameraView(p.x, p.y, p.fovDistance)) {
                p.drawFlashlightCone(this.ctx, this.map);
            }
        });

        this.students.forEach((s) => {
            if (this.isInCameraView(s.x, s.y, 40)) s.draw(this.ctx);
        });
        this.professors.forEach((p) => {
            if (this.isInCameraView(p.x, p.y, 40)) p.draw(this.ctx);
        });
        this.guards.forEach((g) => {
            if (this.isInCameraView(g.x, g.y, 40)) g.draw(this.ctx);
        });

        this.player.draw(this.ctx);

        this.particleSystem.draw(this.ctx);

        this.ctx.restore();

        // A camada de luz é desenhada em coordenadas de tela, depois que o
        // mundo foi restaurado, para não depender da translação da câmera.
        this.drawLightingLayer();
        this.drawObjectivePointer();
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
