import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import serverModule from '../server.js';
import packageJson from '../package.json';

const {
    RankingStore,
    validateName,
    sanitizeName,
    validateTime,
    formatTime,
    sortEntries,
    topEntries,
    normalizeEnvelope,
    normalizeDeviceType,
    createServer,
    parseRangeHeader
} = serverModule;

const INTRO_VIDEO_PATH = new URL('../src/assets/on11ze-intro-2d.mp4', import.meta.url);
const INTRO_VIDEO_SIZE = fs.statSync(INTRO_VIDEO_PATH).size;

function tempRankingFile() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'school-escape-ranking-'));
    return path.join(dir, 'ranking.json');
}

describe('validação e sanitização de nomes', () => {
    it('aceita nomes de 2 a 15 caracteres e remove espaços externos', () => {
        expect(validateName('Davi').ok).toBe(true);
        expect(validateName('  Davi  ').name).toBe('Davi');
        expect(validateName('A').ok).toBe(false);
        expect(validateName('ABCDEFGHIJKLMNO').ok).toBe(true); // 15
        expect(validateName('ABCDEFGHIJKLMNOP').ok).toBe(false); // 16
    });

    it('rejeita vazio, só espaços, controles e tags HTML', () => {
        expect(validateName('').ok).toBe(false);
        expect(validateName('   ').ok).toBe(false);
        expect(validateName('Davi\u0000').ok).toBe(false);
        expect(validateName('<img src=x onerror=alert(1)>').ok).toBe(false);
        expect(validateName('<b>Davi</b>').ok).toBe(false);
        expect(validateName(42).ok).toBe(false);
    });

    it('normaliza NFC', () => {
        const decomposed = 'Davi\u0301'; // i + acento combinante
        expect(sanitizeName(decomposed)).toBe('Dav\u00ed');
    });

    it('valida o tempo como inteiro dentro de 24 h', () => {
        expect(validateTime(0).ok).toBe(true);
        expect(validateTime(93450.4).timeMs).toBe(93450);
        expect(validateTime(-1).ok).toBe(false);
        expect(validateTime(86_400_001).ok).toBe(false);
        expect(validateTime('123').ok).toBe(false);
        expect(validateTime(Number.NaN).ok).toBe(false);
    });

    it('formata MM:SS.mmm', () => {
        expect(formatTime(0)).toBe('00:00.000');
        expect(formatTime(93450)).toBe('01:33.450');
        // Formato MM:SS.mmm, então 24 h aparecem como 1440 minutos.
        expect(formatTime(86_400_000)).toBe('1440:00.000');
    });
});

describe('ordenação e Top 10', () => {
    it('ordena por tempo, desempata pela data mais antiga e depois pelo nome', () => {
        const entries = [
            { id: 'a', name: 'Zoe', timeMs: 100, date: '2026-01-01T00:00:00.000Z' },
            { id: 'b', name: 'Ana', timeMs: 100, date: '2026-01-01T00:00:00.000Z' },
            { id: 'c', name: 'Bia', timeMs: 100, date: '2025-01-01T00:00:00.000Z' },
            { id: 'd', name: 'Davi', timeMs: 50, date: '2026-01-01T00:00:00.000Z' }
        ];
        expect(sortEntries(entries).map((entry) => entry.id)).toEqual(['d', 'c', 'b', 'a']);
    });

    it('limita ao Top 10', () => {
        const entries = Array.from({ length: 12 }, (_, index) => ({
            id: String(index),
            name: `P${index}`,
            timeMs: 1000 - index,
            date: '2026-01-01T00:00:00.000Z'
        }));
        const top = topEntries(entries);
        expect(top).toHaveLength(10);
        expect(top[0].timeMs).toBe(989); // menor tempo: 1000 - 11
        expect(top[9].timeMs).toBe(998);
    });

    it('tolera envelopes inválidos ao normalizar', () => {
        expect(normalizeEnvelope(null).entries).toEqual([]);
        expect(normalizeEnvelope({ entries: 'x' }).entries).toEqual([]);
        const normalized = normalizeEnvelope({
            version: 1,
            updatedAt: '2026-01-01T00:00:00.000Z',
            entries: [{ id: 'a', name: 'Davi', timeMs: 10, date: '2026-01-01T00:00:00.000Z' }]
        });
        expect(normalized.entries).toHaveLength(1);
        expect(normalized.entries[0].formattedTime).toBe('00:00.010');
    });

    it('migra entradas antigas duplicadas para um jogador com histórico', () => {
        const normalized = normalizeEnvelope({
            entries: [
                { id: 'a', name: 'Davi', timeMs: 200, date: '2026-01-02T00:00:00.000Z' },
                { id: 'b', name: 'davi', timeMs: 100, date: '2026-01-01T00:00:00.000Z' }
            ]
        });

        expect(normalized.entries).toHaveLength(1);
        expect(normalized.entries[0].timeMs).toBe(100);
        expect(normalized.entries[0].attempts).toBe(2);
        expect(normalized.entries[0].history).toHaveLength(2);
    });
});

describe('identificação de dispositivo', () => {
    it('aceita apenas a lista permitida e infere pelo User-Agent quando inválido', () => {
        expect(normalizeDeviceType('Tablet')).toBe('Tablet');
        expect(normalizeDeviceType('celular')).toBe('Celular');
        expect(normalizeDeviceType('Smartwatch')).toBe('Outro');
        expect(
            normalizeDeviceType(undefined, 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148')
        ).toBe('Celular');
        expect(normalizeDeviceType('', 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe('Tablet');
        expect(normalizeDeviceType('x', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('PC');
    });
});

describe('versão do projeto', () => {
    it('mantém package.json em 1.2.0', () => {
        expect(packageJson.version).toBe('1.2.0');
    });
});

describe('persistência concorrente em ranking.json', () => {
    it('serializa 25 escritas simultâneas sem corromper o arquivo', async () => {
        const file = tempRankingFile();
        const store = new RankingStore(file);

        await Promise.all(Array.from({ length: 25 }, (_, index) => store.add(`Player${index}`, index)));

        const raw = fs.readFileSync(file, 'utf8');
        const data = JSON.parse(raw);
        expect(data.version).toBe(1);
        expect(data.entries).toHaveLength(25);
        expect(new Set(data.entries.map((entry) => entry.id)).size).toBe(25);

        const times = data.entries.map((entry) => entry.timeMs);
        expect(times).toEqual([...times].sort((a, b) => a - b));

        // Nenhum arquivo temporário ficou para trás.
        const leftovers = fs.readdirSync(path.dirname(file)).filter((name) => name.endsWith('.tmp'));
        expect(leftovers).toEqual([]);
    });

    it('isola JSON corrompido em .bak e recomeça vazio', async () => {
        const file = tempRankingFile();
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, '{ isso não é json', 'utf8');

        const store = new RankingStore(file);
        const list = await store.list();
        expect(list.entries).toEqual([]);
        expect(fs.existsSync(`${file}.bak`)).toBe(true);
    });
});

describe('API HTTP /api/ranking', () => {
    let server;
    let baseUrl;
    let rankingFile;

    beforeAll(async () => {
        rankingFile = tempRankingFile();
        server = createServer({ rankingFile });
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
    });

    afterAll(async () => {
        await new Promise((resolve) => server.close(resolve));
    });

    async function post(payload, headers = { 'Content-Type': 'application/json' }) {
        return fetch(`${baseUrl}/api/ranking`, {
            method: 'POST',
            headers,
            body: typeof payload === 'string' ? payload : JSON.stringify(payload)
        });
    }

    it('responde ao health check da plataforma com a versão atual', async () => {
        const response = await fetch(`${baseUrl}/health`);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: 'ok', version: '1.2.0' });
    });

    it('começa vazio e retorna o envelope do servidor', async () => {
        const response = await fetch(`${baseUrl}/api/ranking`);
        expect(response.status).toBe(200);
        const data = await response.json();
        expect(data.entries).toEqual([]);
        expect(data.source).toBe('server');
    });

    it('grava uma entrada válida e devolve Top 10 com posição', async () => {
        const response = await post({ name: 'Davi', timeMs: 93450 });
        expect(response.status).toBe(201);
        const data = await response.json();
        expect(data.entry.name).toBe('Davi');
        expect(data.entry.timeMs).toBe(93450);
        expect(data.entry.formattedTime).toBe('01:33.450');
        expect(data.entry.id).toMatch(/^[0-9a-f-]{36}$/);
        expect(data.rank).toBe(1);
        expect(data.entries).toHaveLength(1);
    });

    it('mantém o Top 10 ordenado após vários envios', async () => {
        await post({ name: 'Bia', timeMs: 5000 });
        await post({ name: 'Ana', timeMs: 1000 });
        const response = await fetch(`${baseUrl}/api/ranking`);
        const data = await response.json();
        expect(data.entries[0].timeMs).toBe(1000);
        expect(data.entries.length).toBeLessThanOrEqual(10);

        const raw = JSON.parse(fs.readFileSync(rankingFile, 'utf8'));
        expect(raw.entries.length).toBeGreaterThanOrEqual(3);
    });

    it('consolida vitórias do mesmo jogador (case-insensitive) em uma linha com histórico', async () => {
        await post({ name: 'Merge', timeMs: 900 });
        await post({ name: 'merge', timeMs: 300 });
        const response = await post({ name: 'MERGE', timeMs: 600 });
        expect(response.status).toBe(201);
        const data = await response.json();

        expect(data.entry.timeMs).toBe(300);
        expect(data.entry.bestTime).toBe(300);
        expect(data.entry.attempts).toBe(3);
        expect(data.entry.history).toHaveLength(3);
        expect(data.entry.history.map((attempt) => attempt.timeMs)).toEqual([300, 600, 900]);

        const mergeRows = data.entries.filter((entry) => entry.name.toLowerCase() === 'merge');
        expect(mergeRows).toHaveLength(1);

        const raw = JSON.parse(fs.readFileSync(rankingFile, 'utf8'));
        const persisted = raw.entries.filter((entry) => entry.name.toLowerCase() === 'merge');
        expect(persisted).toHaveLength(1);
        expect(persisted[0].history).toHaveLength(3);
    });

    it('persiste o dispositivo em cada tentativa e no recorde principal', async () => {
        await post({ name: 'DeviceCheck', timeMs: 300, device: 'Tablet' });
        const second = await post({ name: 'devicecheck', timeMs: 200, device: 'Celular' });
        const data = await second.json();

        expect(data.entry.timeMs).toBe(200);
        expect(data.entry.device).toBe('Celular');
        expect(data.entry.history.map((attempt) => attempt.device)).toEqual(['Celular', 'Tablet']);

        const invalid = await post({ name: 'DeviceCheck', timeMs: 400, device: 'Smartwatch' });
        const invalidData = await invalid.json();
        expect(invalidData.entry.history.find((attempt) => attempt.timeMs === 400).device).toBe('Outro');

        const list = await (await fetch(`${baseUrl}/api/ranking`)).json();
        const player = list.entries.find((entry) => entry.name.toLowerCase() === 'devicecheck');
        expect(player.history.every((attempt) => typeof attempt.device === 'string')).toBe(true);
    });

    it('rejeita nome inválido com 400', async () => {
        const short = await post({ name: 'A', timeMs: 10 });
        expect(short.status).toBe(400);
        const html = await post({ name: '<script>alert(1)</script>', timeMs: 10 });
        expect(html.status).toBe(400);
    });

    it('rejeita tempo inválido com 400', async () => {
        expect((await post({ name: 'Davi', timeMs: -5 })).status).toBe(400);
        expect((await post({ name: 'Davi', timeMs: 'x' })).status).toBe(400);
    });

    it('rejeita Content-Type incorreto com 415', async () => {
        const response = await post({ name: 'Davi', timeMs: 10 }, { 'Content-Type': 'text/plain' });
        expect(response.status).toBe(415);
    });

    it('rejeita corpo acima de 1 KB com 413', async () => {
        const response = await post({ name: 'Davi', timeMs: 10, padding: 'x'.repeat(2000) });
        expect(response.status).toBe(413);
    });

    it('rejeita JSON inválido com 400', async () => {
        const response = await post('{ nome: ');
        expect(response.status).toBe(400);
    });

    it('serve os estáticos de src/ e bloqueia path traversal', async () => {
        const index = await fetch(`${baseUrl}/`);
        expect(index.status).toBe(200);
        expect(await index.text()).toContain('School Escape');

        const favicon = await fetch(`${baseUrl}/src/assets/favicon.svg`);
        expect(favicon.status).toBe(200);
        expect(favicon.headers.get('content-type')).toContain('image/svg+xml');

        // A antiga folha de estilo foi removida na migração para Tailwind.
        const legacyCss = await fetch(`${baseUrl}/css/style.css`);
        expect([403, 404]).toContain(legacyCss.status);

        const traversal = await fetch(`${baseUrl}/..%2f..%2fpackage.json`);
        expect([403, 404]).toContain(traversal.status);
    });
});

describe('streaming estático do vídeo de intro', () => {
    let server;
    let baseUrl;

    beforeAll(async () => {
        const rankingFile = tempRankingFile();
        server = createServer({ rankingFile });
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
    });

    afterAll(async () => {
        await new Promise((resolve) => server.close(resolve));
    });

    function videoUrl() {
        return `${baseUrl}/src/assets/on11ze-intro-2d.mp4`;
    }

    it('serve o MP4 completo com video/mp4 e Accept-Ranges', async () => {
        const response = await fetch(videoUrl());
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('video/mp4');
        expect(response.headers.get('accept-ranges')).toBe('bytes');
        expect(Number(response.headers.get('content-length'))).toBe(INTRO_VIDEO_SIZE);
        const body = await response.arrayBuffer();
        expect(body.byteLength).toBe(INTRO_VIDEO_SIZE);
    });

    it('responde 206 para Range: bytes=0-1023', async () => {
        const response = await fetch(videoUrl(), { headers: { Range: 'bytes=0-1023' } });
        expect(response.status).toBe(206);
        expect(response.headers.get('content-type')).toContain('video/mp4');
        expect(response.headers.get('accept-ranges')).toBe('bytes');
        expect(response.headers.get('content-range')).toBe(`bytes 0-1023/${INTRO_VIDEO_SIZE}`);
        expect(Number(response.headers.get('content-length'))).toBe(1024);
        const body = await response.arrayBuffer();
        expect(body.byteLength).toBe(1024);
    });

    it('responde 206 para sufixo Range: bytes=-512', async () => {
        const response = await fetch(videoUrl(), { headers: { Range: 'bytes=-512' } });
        expect(response.status).toBe(206);
        expect(response.headers.get('content-range')).toBe(
            `bytes ${INTRO_VIDEO_SIZE - 512}-${INTRO_VIDEO_SIZE - 1}/${INTRO_VIDEO_SIZE}`
        );
        expect(Number(response.headers.get('content-length'))).toBe(512);
        const body = await response.arrayBuffer();
        expect(body.byteLength).toBe(512);
    });

    it('responde 416 para range fora do limite', async () => {
        const response = await fetch(videoUrl(), {
            headers: { Range: `bytes=${INTRO_VIDEO_SIZE}-${INTRO_VIDEO_SIZE + 10}` }
        });
        expect(response.status).toBe(416);
        expect(response.headers.get('content-range')).toBe(`bytes */${INTRO_VIDEO_SIZE}`);
        expect(Number(response.headers.get('content-length'))).toBe(0);
    });

    it('responde HEAD com os mesmos headers e sem body', async () => {
        const response = await fetch(videoUrl(), { method: 'HEAD' });
        expect(response.status).toBe(200);
        expect(response.headers.get('content-type')).toContain('video/mp4');
        expect(response.headers.get('accept-ranges')).toBe('bytes');
        expect(Number(response.headers.get('content-length'))).toBe(INTRO_VIDEO_SIZE);
        expect(await response.text()).toBe('');
    });

    it('interpreta ranges válidos, sufixo, ausência e insatisfatório', () => {
        expect(parseRangeHeader(undefined, INTRO_VIDEO_SIZE)).toBeNull();
        expect(parseRangeHeader('bytes=0-', INTRO_VIDEO_SIZE)).toEqual({
            start: 0,
            end: INTRO_VIDEO_SIZE - 1
        });
        expect(parseRangeHeader('bytes=-1024', INTRO_VIDEO_SIZE)).toEqual({
            start: INTRO_VIDEO_SIZE - 1024,
            end: INTRO_VIDEO_SIZE - 1
        });
        expect(parseRangeHeader('bytes=0-1023', INTRO_VIDEO_SIZE)).toEqual({ start: 0, end: 1023 });
        expect(parseRangeHeader(`bytes=${INTRO_VIDEO_SIZE}-`, INTRO_VIDEO_SIZE)).toBe('unsatisfiable');
        expect(parseRangeHeader('bytes=10-5', INTRO_VIDEO_SIZE)).toBe('unsatisfiable');
        expect(parseRangeHeader('items=0-10', INTRO_VIDEO_SIZE)).toBe('unsatisfiable');
    });
});
