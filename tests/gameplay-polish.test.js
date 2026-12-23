import { describe, expect, it } from 'vitest';
import gameModule from './helpers/load-game.js';

const { createGame, getApi } = gameModule;
const { ProfessorEnemy, computeEdgePointer } = getApi();

const FRAME = 1 / 60;

function makeRecordingContext() {
    const texts = [];
    let fillStyle = '';
    const ctx = new Proxy(
        {},
        {
            get: (_target, prop) => {
                if (prop === 'fillText') return (text) => texts.push({ text, fill: fillStyle });
                return () => {};
            },
            set: (_target, prop, value) => {
                if (prop === 'fillStyle') fillStyle = value;
                return true;
            }
        }
    );
    return { ctx, texts };
}

function makeProfessor() {
    return new ProfessorEnemy([{ x: 15, y: 9 }], 100, { x: 14, y: 2, w: 11, h: 12 });
}

describe('pausa da partida', () => {
    it('congela tempo, power-up e NPCs enquanto pausado', () => {
        const game = createGame();
        game.state = 'PLAYING';
        game.finishRun = () => {};
        game.player.eatFruit();

        const student = game.students[0];
        const snapshot = {
            time: game.gameTime,
            shrink: game.player.shrinkTimer,
            studentX: student.x,
            studentY: student.y
        };

        game.togglePause();
        expect(game.state).toBe('PAUSED');
        expect(game.pauseScreen.classList.contains('hidden')).toBe(false);
        expect(game.pauseButton.innerText).toBe('▶');

        game.update(0.5);
        expect(game.gameTime).toBe(snapshot.time);
        expect(game.player.shrinkTimer).toBe(snapshot.shrink);
        expect(student.x).toBe(snapshot.studentX);
        expect(student.y).toBe(snapshot.studentY);

        game.togglePause();
        expect(game.state).toBe('PLAYING');
        expect(game.pauseButton.innerText).toBe('⏸');

        game.update(FRAME);
        expect(game.gameTime).toBeGreaterThan(snapshot.time);
    });

    it('showStartScreen retorna ao menu principal', () => {
        const game = createGame();
        game.state = 'PAUSED';
        game.showStartScreen();

        expect(game.state).toBe('START');
        expect(game.startScreen.classList.contains('hidden')).toBe(false);
        expect(game.hud.classList.contains('hidden')).toBe(true);
        expect(game.pauseScreen.classList.contains('hidden')).toBe(true);
    });

    it('não pausa fora de uma partida ativa', () => {
        const game = createGame();
        expect(game.state).toBe('START');
        game.togglePause();
        expect(game.state).toBe('START');
    });

    it('ignora atalhos de pausa quando o foco é um campo editável', () => {
        const game = createGame();
        expect(game.shouldIgnoreKeyboardEvent({ target: { tagName: 'INPUT' } })).toBe(true);
        expect(game.shouldIgnoreKeyboardEvent({ target: { tagName: 'TEXTAREA' } })).toBe(true);
        expect(game.shouldIgnoreKeyboardEvent({ target: { tagName: 'CANVAS' } })).toBe(false);
    });
});

describe('indicador direcional de objetivo', () => {
    it('projeta o alvo fora da câmera na borda interna do viewport', () => {
        const camera = { x: 0, y: 0, width: 960, height: 600 };

        const right = computeEdgePointer({ x: 2000, y: 300 }, camera, 32);
        expect(right.offscreen).toBe(true);
        expect(right.x).toBeCloseTo(928, 6);
        expect(right.y).toBeCloseTo(300, 6);
        expect(right.angle).toBeCloseTo(0, 6);
        expect(right.distance).toBeCloseTo(1520, 6);

        const top = computeEdgePointer({ x: 480, y: -1000 }, camera, 32);
        expect(top.x).toBeCloseTo(480, 6);
        expect(top.y).toBeCloseTo(32, 6);
        expect(top.angle).toBeCloseTo(-Math.PI / 2, 6);

        const inside = computeEdgePointer({ x: 500, y: 320 }, camera, 32);
        expect(inside.offscreen).toBe(false);
    });

    it('aponta para a próxima chave e, com todas coletadas, para a saída', () => {
        const game = createGame();

        const firstKey = game.getObjectiveTarget();
        expect(firstKey.icon).toBe('🔑');
        expect(firstKey.x).toBe(game.keys[0].x);
        expect(firstKey.y).toBe(game.keys[0].y);

        for (const key of game.keys) key.collected = true;
        const exit = game.getObjectiveTarget();
        expect(exit.icon).toBe('🚪');
    });
});

describe('marcadores de alerta dos inimigos', () => {
    it('mostra "!" vermelho ao perseguir com visão e "?" amarelo em busca', () => {
        const professor = makeProfessor();
        professor.state = 'CHASE';

        professor.canSeePlayer = true;
        let recording = makeRecordingContext();
        professor.draw(recording.ctx);
        expect(recording.texts).toContainEqual({ text: '!', fill: '#ef4444' });

        professor.canSeePlayer = false;
        recording = makeRecordingContext();
        professor.draw(recording.ctx);
        expect(recording.texts).toContainEqual({ text: '?', fill: '#facc15' });
    });

    it('não mostra marcador quando o segurança está em patrulha', () => {
        const game = createGame();
        const guard = game.guards[0];
        guard.state = 'PATROL';

        const recording = makeRecordingContext();
        guard.draw(recording.ctx);
        expect(recording.texts).toHaveLength(0);
    });

    it('mostra "!" vermelho no segurança durante perseguição com visão', () => {
        const game = createGame();
        const guard = game.guards[0];
        guard.state = 'CHASE';
        guard.canSeePlayer = true;

        const recording = makeRecordingContext();
        guard.draw(recording.ctx);
        expect(recording.texts).toContainEqual({ text: '!', fill: '#ef4444' });
    });
});
