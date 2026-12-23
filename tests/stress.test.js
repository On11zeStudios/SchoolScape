import { describe, expect, it } from 'vitest';
import gameModule from './helpers/load-game.js';

const { createGame, SCHOOL_LEVEL } = gameModule;

const TILE = 40;
const FRAME = 1 / 60;

function playableGame() {
    const game = createGame();
    game.state = 'PLAYING';
    // Mede o custo do update sem interromper o loop em contatos/teleportes.
    game.finishRun = () => {};
    return game;
}

describe('escala do mundo 64×48 com 27 NPCs', () => {
    it('mantém o tempo médio de update bem abaixo do orçamento de 16,6 ms', () => {
        const game = playableGame();
        const rooms = SCHOOL_LEVEL.rooms;
        const frames = 180;

        const placePlayer = (index) => {
            const room = rooms[index % rooms.length];
            game.player.x = (room.rect.x + room.rect.w / 2) * TILE;
            game.player.y = (room.rect.y + room.rect.h / 2) * TILE;
            game.centerCameraOnPlayer();
        };

        // Aquecimento: JIT e caches de colisão.
        for (let index = 0; index < 30; index++) {
            placePlayer(index);
            game.update(FRAME);
        }

        const start = performance.now();
        for (let index = 0; index < frames; index++) {
            placePlayer(index);
            game.update(FRAME);
        }
        const elapsed = performance.now() - start;
        const average = elapsed / frames;

        expect(average, `update médio de ${average.toFixed(3)} ms por frame com 27 NPCs`).toBeLessThan(16.6);
    });

    it('atualiza NPCs fora da câmera a 15 Hz com dt acumulado', () => {
        const game = playableGame();
        const student = game.students[game.students.length - 1]; // Saída Principal
        const startX = student.x;
        const startY = student.y;

        // Câmera no canto oposto garante que o aluno está fora de vista.
        game.camera.x = 0;
        game.camera.y = 0;
        expect(game.isInCameraView(student.x, student.y, 60)).toBe(false);

        // Um único frame não atinge o tick de 1/15 s: nada se move.
        game.update(FRAME);
        expect(student.x).toBe(startX);
        expect(student.y).toBe(startY);

        // Dois ticks (8 frames ≈ 133 ms): o primeiro troca de waypoint, o
        // segundo efetivamente desloca o NPC.
        for (let index = 0; index < 8; index++) game.update(FRAME);
        expect(student.x !== startX || student.y !== startY).toBe(true);
    });
});
