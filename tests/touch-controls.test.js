import { describe, expect, it } from 'vitest';
import gameModule from './helpers/load-game.js';

const { createGame, getApi } = gameModule;
const {
  Player,
  TouchJoystick,
  computeJoystickVector,
  JOYSTICK_DEADZONE,
  JOYSTICK_MAX_RADIUS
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

describe('TouchJoystick', () => {
  it('rastreia um pointerId e ignora os demais (multitouch)', () => {
    const base = makeJoystickElement();
    const knob = makeJoystickElement();
    const joystick = new TouchJoystick({ baseElement: base, knobElement: knob, maxRadius: 48 });
    joystick.setEnabled(true);

    joystick.handlePointerDown({ pointerId: 3, pointerType: 'touch', clientX: 96, clientY: 48 });
    expect(joystick.pointerId).toBe(3);
    expect(joystick.vector.x).toBeCloseTo(1, 6);

    // Segundo dedo no HUD/joystick não rouba o controle.
    joystick.handlePointerDown({ pointerId: 4, pointerType: 'touch', clientX: 0, clientY: 0 });
    expect(joystick.pointerId).toBe(3);

    joystick.handlePointerMove({ pointerId: 4, clientX: 0, clientY: 0 });
    expect(joystick.vector.x).toBeCloseTo(1, 6);

    joystick.handlePointerMove({ pointerId: 3, clientX: 48, clientY: 48 });
    expect(joystick.vector).toEqual({ x: 0, y: 0 });
  });

  it('reseta em pointerup/pointercancel do ponteiro ativo e no setEnabled(false)', () => {
    const base = makeJoystickElement();
    const knob = makeJoystickElement();
    const joystick = new TouchJoystick({ baseElement: base, knobElement: knob, maxRadius: 48 });
    joystick.setEnabled(true);

    joystick.handlePointerDown({ pointerId: 7, pointerType: 'touch', clientX: 96, clientY: 48 });
    expect(joystick.isActive).toBe(true);

    joystick.handlePointerEnd({ pointerId: 9 });
    expect(joystick.pointerId).toBe(7);

    joystick.handlePointerEnd({ pointerId: 7 });
    expect(joystick.pointerId).toBe(null);
    expect(joystick.vector).toEqual({ x: 0, y: 0 });
    expect(knob.style.transform).toBe('translate(0px, 0px)');

    joystick.handlePointerDown({ pointerId: 8, pointerType: 'touch', clientX: 96, clientY: 48 });
    joystick.setEnabled(false);
    expect(joystick.isActive).toBe(false);
    expect(joystick.vector).toEqual({ x: 0, y: 0 });
  });

  it('ignora o mouse, que continua usando teclado', () => {
    const joystick = new TouchJoystick({ baseElement: makeJoystickElement(), knobElement: makeJoystickElement() });
    joystick.setEnabled(true);
    joystick.handlePointerDown({ pointerId: 1, pointerType: 'mouse', clientX: 96, clientY: 48 });
    expect(joystick.pointerId).toBe(null);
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
