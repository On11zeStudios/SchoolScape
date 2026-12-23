import { describe, expect, it } from 'vitest';
import gameModule from './helpers/load-game.js';

const { createGame, getApi } = gameModule;
const {
    Player,
    TouchJoystick,
    computeJoystickVector,
    getJoystickDimensions,
    normalizeJoystickScale,
    joystickScaleLabel,
    loadJoystickScale,
    saveJoystickScale,
    JOYSTICK_DEADZONE,
    JOYSTICK_MAX_RADIUS,
    JOYSTICK_SCALE_STORAGE_KEY
} = getApi();

const FRAME = 1 / 60;

function makeJoystickElement(rect = { left: 0, top: 0, width: 96, height: 96 }) {
    const classes = new Set();
    return {
        style: {},
        classList: {
            add: (value) => classes.add(value),
            remove: (value) => classes.delete(value),
            toggle: (value, force) => {
                const enabled = force === undefined ? !classes.has(value) : force;
                if (enabled) classes.add(value);
                else classes.delete(value);
                return enabled;
            },
            contains: (value) => classes.has(value)
        },
        addEventListener() {},
        setPointerCapture() {},
        getBoundingClientRect: () => rect
    };
}

describe('computeJoystickVector', () => {
    it('zera o vetor dentro da deadzone', () => {
        expect(computeJoystickVector(0, 0)).toEqual({ x: 0, y: 0 });
        const insideDeadzone = JOYSTICK_MAX_RADIUS * (JOYSTICK_DEADZONE / 2);
        expect(computeJoystickVector(insideDeadzone, 0)).toEqual({ x: 0, y: 0 });
        const edge = JOYSTICK_MAX_RADIUS * JOYSTICK_DEADZONE;
        expect(computeJoystickVector(edge, 0)).toEqual({ x: 0, y: 0 });
    });

    it('normaliza a magnitude fora da deadzone sem perder a direção', () => {
        const full = computeJoystickVector(JOYSTICK_MAX_RADIUS, 0);
        expect(full.x).toBeCloseTo(1, 6);
        expect(full.y).toBeCloseTo(0, 6);

        const half = computeJoystickVector(JOYSTICK_MAX_RADIUS / 2, 0);
        expect(half.x).toBeCloseTo((0.5 - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE), 6);

        const diagonal = computeJoystickVector(JOYSTICK_MAX_RADIUS, JOYSTICK_MAX_RADIUS);
        expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1, 6);
        expect(diagonal.x).toBeCloseTo(diagonal.y, 6);
    });

    it('limita a magnitude a 1 além do raio máximo', () => {
        const beyond = computeJoystickVector(JOYSTICK_MAX_RADIUS * 3, 0);
        expect(beyond.x).toBeCloseTo(1, 6);
    });
});

function makeFloatingJoystick() {
    const zone = makeJoystickElement({ left: 0, top: 64, width: 400, height: 296 });
    const base = makeJoystickElement();
    const knob = makeJoystickElement();
    const container = makeJoystickElement({ left: 0, top: 0, width: 800, height: 360 });
    const joystick = new TouchJoystick({
        zoneElement: zone,
        baseElement: base,
        knobElement: knob,
        containerElement: container,
        scale: 1
    });
    joystick.setEnabled(true);
    return { joystick, base, knob };
}

describe('TouchJoystick flutuante', () => {
    it('ativa em qualquer ponto da metade esquerda e calcula o vetor a partir do toque', () => {
        const { joystick, base } = makeFloatingJoystick();

        joystick.handlePointerDown({ pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 180 });
        expect(joystick.pointerId).toBe(1);
        expect(base.style.transform).toContain('translate(200px, 180px)');
        expect(joystick.vector).toEqual({ x: 0, y: 0 });

        joystick.handlePointerMove({ pointerId: 1, clientX: 224, clientY: 180 });
        expect(joystick.vector.x).toBeCloseTo((0.5 - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE), 5);
        expect(joystick.vector.y).toBeCloseTo(0, 5);

        joystick.handlePointerEnd({ pointerId: 1 });
        expect(joystick.vector).toEqual({ x: 0, y: 0 });
    });

    it('reposiciona a base em outro toque e satura o vetor no alcance máximo', () => {
        const { joystick, base } = makeFloatingJoystick();

        joystick.handlePointerDown({ pointerId: 2, pointerType: 'touch', clientX: 300, clientY: 250 });
        expect(base.style.transform).toContain('translate(300px, 250px)');

        joystick.handlePointerMove({ pointerId: 2, clientX: 300, clientY: 298 });
        expect(joystick.vector.y).toBeCloseTo(1, 5);
        expect(joystick.vector.x).toBeCloseTo(0, 5);
    });

    it('mantém a base dentro dos limites da zona em toques próximos às bordas', () => {
        const { joystick, base } = makeFloatingJoystick();

        joystick.handlePointerDown({ pointerId: 5, pointerType: 'touch', clientX: 2, clientY: 70 });
        // baseRadius 56 + margem 8 → origem mínima (64, 128).
        expect(base.style.transform).toContain('translate(64px, 128px)');
        joystick.handlePointerEnd({ pointerId: 5 });
    });

    it('rastreia um único pointerId e ignora os demais (multitouch)', () => {
        const { joystick } = makeFloatingJoystick();

        joystick.handlePointerDown({ pointerId: 3, pointerType: 'touch', clientX: 200, clientY: 180 });
        joystick.handlePointerDown({ pointerId: 4, pointerType: 'touch', clientX: 100, clientY: 100 });
        expect(joystick.pointerId).toBe(3);

        joystick.handlePointerMove({ pointerId: 4, clientX: 400, clientY: 300 });
        expect(joystick.vector).toEqual({ x: 0, y: 0 });

        joystick.handlePointerMove({ pointerId: 3, clientX: 248, clientY: 180 });
        expect(joystick.vector.x).toBeCloseTo(1, 5);
    });

    it('reseta em pointerup/pointercancel do ponteiro ativo e no setEnabled(false)', () => {
        const { joystick, knob } = makeFloatingJoystick();

        joystick.handlePointerDown({ pointerId: 7, pointerType: 'touch', clientX: 200, clientY: 180 });
        joystick.handlePointerMove({ pointerId: 7, clientX: 248, clientY: 180 });
        expect(joystick.isActive).toBe(true);

        joystick.handlePointerEnd({ pointerId: 9 });
        expect(joystick.pointerId).toBe(7);

        joystick.handlePointerEnd({ pointerId: 7 });
        expect(joystick.pointerId).toBe(null);
        expect(joystick.vector).toEqual({ x: 0, y: 0 });
        expect(knob.style.transform).toBe('translate(0px, 0px)');

        joystick.handlePointerDown({ pointerId: 8, pointerType: 'touch', clientX: 200, clientY: 180 });
        joystick.setEnabled(false);
        expect(joystick.isActive).toBe(false);
        expect(joystick.vector).toEqual({ x: 0, y: 0 });
    });

    it('ignora o mouse, que continua usando teclado', () => {
        const { joystick } = makeFloatingJoystick();
        joystick.handlePointerDown({ pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 180 });
        expect(joystick.pointerId).toBe(null);
    });
});

describe('escala do joystick', () => {
    it('normaliza o fator e deriva raios e alcance proporcionais', () => {
        expect(normalizeJoystickScale(0.5)).toBe(0.75);
        expect(normalizeJoystickScale(9)).toBe(1.5);
        expect(normalizeJoystickScale('x')).toBe(1);
        expect(getJoystickDimensions(1.5)).toEqual({ scale: 1.5, baseRadius: 84, knobRadius: 36, maxDistance: 72 });
        expect(joystickScaleLabel(0.75)).toBe('P');
        expect(joystickScaleLabel(1)).toBe('M');
        expect(joystickScaleLabel(1.5)).toBe('G');
    });

    it('persiste a escala no localStorage e aplica aos raios do joystick', () => {
        const storage = {
            values: new Map(),
            getItem(key) {
                return this.values.has(key) ? this.values.get(key) : null;
            },
            setItem(key, value) {
                this.values.set(key, String(value));
            }
        };

        expect(saveJoystickScale(1.5, storage)).toBe(1.5);
        expect(storage.getItem(JOYSTICK_SCALE_STORAGE_KEY)).toBe('1.5');
        expect(loadJoystickScale(storage)).toBe(1.5);

        const base = makeJoystickElement();
        const knob = makeJoystickElement();
        const joystick = new TouchJoystick({ baseElement: base, knobElement: knob, scale: 1 });
        joystick.setScale(1.5);
        expect(joystick.baseRadius).toBe(84);
        expect(joystick.knobRadius).toBe(36);
        expect(joystick.maxDistance).toBe(72);
        expect(base.style.width).toBe('168px');
        expect(knob.style.width).toBe('72px');
    });
});

describe('integração com o jogo', () => {
    it('pausa Game.update() no bloqueio de orientação portrait e retoma em landscape', () => {
        const game = createGame();
        game.state = 'PLAYING';

        game.isPortraitBlocked = true;
        const pausedAt = game.gameTime;
        game.update(FRAME);
        expect(game.gameTime).toBe(pausedAt);

        game.isPortraitBlocked = false;
        game.update(FRAME);
        expect(game.gameTime).toBeGreaterThan(pausedAt);
    });

    it('mostra o overlay apenas em touch portrait e habilita o joystick em landscape', () => {
        const game = createGame();
        game.isTouchDevice = true;
        game.state = 'PLAYING';

        game.detectPortrait = () => true;
        game.handleViewportChange();
        expect(game.isPortraitBlocked).toBe(true);
        expect(game.orientationOverlay.classList.contains('hidden')).toBe(false);
        expect(game.touchJoystick.enabled).toBe(false);

        game.detectPortrait = () => false;
        game.handleViewportChange();
        expect(game.isPortraitBlocked).toBe(false);
        expect(game.orientationOverlay.classList.contains('hidden')).toBe(true);
        expect(game.touchJoystick.enabled).toBe(true);
    });

    it('adapta viewWidth à proporção real da tela touch mantendo 600 de altura lógica', () => {
        const game = createGame();
        game.isTouchDevice = true;
        game.container = { style: {}, getBoundingClientRect: () => ({ width: 800, height: 360 }) };
        game.detectPortrait = () => false;

        game.handleViewportChange();
        expect(game.viewHeight).toBe(600);
        expect(game.viewWidth).toBe(1333); // round(600 * 800 / 360)
        expect(game.camera.width).toBe(1333);
        expect(game.camera.height).toBe(600);
        expect(game.canvas.width).toBe(1333);

        // Desktop volta ao palco 960×600.
        game.isTouchDevice = false;
        game.handleViewportChange();
        expect(game.viewWidth).toBe(960);
        expect(game.viewHeight).toBe(600);
    });

    it('move o Player com entrada analógica e mantém o teclado funcionando', () => {
        const game = createGame();
        const player = new Player(260, 260);
        const idle = { up: false, down: false, left: false, right: false };

        const startX = player.x;
        player.update({ ...idle, x: 1, y: 0 }, game.map, FRAME, game.particleSystem);
        const fullStep = player.x - startX;
        expect(fullStep).toBeGreaterThan(0);

        const halfPlayer = new Player(260, 260);
        halfPlayer.update({ ...idle, x: 0.5, y: 0 }, game.map, FRAME, game.particleSystem);
        expect(halfPlayer.x - 260).toBeCloseTo(fullStep / 2, 4);

        const startY = player.y;
        player.update({ ...idle, up: true, x: 0, y: 0 }, game.map, FRAME, game.particleSystem);
        expect(player.y).toBeLessThan(startY);
    });

    it('Game combina o vetor do joystick com o input de teclado', () => {
        const game = createGame();
        game.state = 'PLAYING';
        game.finishRun = () => {};

        game.touchJoystick.enabled = true;
        game.touchJoystick.vector = { x: 1, y: 0 };
        const startX = game.player.x;
        game.update(FRAME);
        expect(game.player.x).toBeGreaterThan(startX);

        game.touchJoystick.vector = { x: 0, y: 0 };
        game.handleKey('KeyW', true);
        const startY = game.player.y;
        game.update(FRAME);
        expect(game.player.y).toBeLessThan(startY);
    });
});
