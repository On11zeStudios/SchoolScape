import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UTILS_SOURCE = fs.readFileSync(path.join(ROOT, 'src/utils/rankingUtils.js'), 'utf8');
const SERVICE_SOURCE = fs.readFileSync(path.join(ROOT, 'src/services/rankingService.js'), 'utf8');

function createSandbox(overrides = {}) {
    const sandbox = {
        console,
        Math,
        Number,
        String,
        Object,
        Array,
        JSON,
        Date,
        Set,
        Map,
        Promise,
        Error,
        setTimeout,
        clearTimeout,
        AbortController,
        ...overrides
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    return sandbox;
}

describe('fetchWithTimeout', () => {
    it('aborta a requisição e rejeita quando o timeout expira', async () => {
        let aborted = false;
        const hangingFetch = (_url, options) =>
            new Promise((_resolve, reject) => {
                options.signal.addEventListener('abort', () => {
                    aborted = true;
                    reject(new Error('AbortError'));
                });
            });
        const sandbox = createSandbox({ fetch: hangingFetch });
        vm.runInContext(UTILS_SOURCE, sandbox);

        const promise = vm.runInContext('fetchWithTimeout("/api/ranking", {}, 20)', sandbox);
        await expect(promise).rejects.toThrow('Tempo de resposta esgotado.');
        expect(aborted).toBe(true);
    });

    it('resolve normalmente quando a resposta chega antes do timeout', async () => {
        const sandbox = createSandbox({ fetch: async () => ({ ok: true }) });
        vm.runInContext(UTILS_SOURCE, sandbox);

        const response = await vm.runInContext('fetchWithTimeout("/api/ranking", {}, 200)', sandbox);
        expect(response.ok).toBe(true);
    });
});

function makeElement() {
    const classes = new Set();
    const children = [];
    const listeners = {};
    return {
        classes,
        children,
        listeners,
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
        textContent: '',
        innerText: '',
        value: '',
        disabled: false,
        style: {},
        get firstChild() {
            return children[0] || null;
        },
        addEventListener(type, handler) {
            listeners[type] = handler;
        },
        focus() {},
        appendChild(child) {
            children.push(child);
            return child;
        },
        removeChild(child) {
            const index = children.indexOf(child);
            if (index >= 0) children.splice(index, 1);
            return child;
        }
    };
}

function createServiceSandbox(fetchImpl) {
    const elements = new Map();
    const storage = new Map();
    const document = {
        getElementById(id) {
            if (!elements.has(id)) elements.set(id, makeElement());
            return elements.get(id);
        },
        createElement() {
            return makeElement();
        },
        body: { appendChild() {}, removeChild() {} }
    };
    const sandbox = createSandbox({
        fetch: fetchImpl,
        document,
        localStorage: {
            getItem: (key) => (storage.has(key) ? storage.get(key) : null),
            setItem: (key, value) => storage.set(key, String(value))
        },
        window: { location: { protocol: 'http:' } },
        crypto: { randomUUID: () => `id-${Math.random()}` }
    });
    vm.runInContext(UTILS_SOURCE, sandbox);
    vm.runInContext(SERVICE_SOURCE, sandbox);
    return { sandbox, elements };
}

describe('detectDeviceType', () => {
    it('detecta PC, Celular e Tablet', () => {
        const sandbox = createSandbox();
        vm.runInContext(UTILS_SOURCE, sandbox);
        const detect = (environment) => {
            sandbox.__environment = environment;
            return vm.runInContext('detectDeviceType(__environment)', sandbox);
        };

        expect(
            detect({
                navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0 },
                window: { screen: { width: 1920 }, matchMedia: () => ({ matches: false }) }
            })
        ).toBe('PC');

        expect(
            detect({
                navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', maxTouchPoints: 5 },
                window: { screen: { width: 390 }, matchMedia: () => ({ matches: true }) }
            })
        ).toBe('Celular');

        expect(
            detect({
                navigator: { userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', maxTouchPoints: 5 },
                window: { screen: { width: 1024 }, matchMedia: () => ({ matches: true }) }
            })
        ).toBe('Tablet');

        expect(
            detect({
                navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-T870)', maxTouchPoints: 5 },
                window: { screen: { width: 800 }, matchMedia: () => ({ matches: true }) }
            })
        ).toBe('Tablet');
    });
});

describe('consolidação local do ranking', () => {
    it('mantém um registro por jogador com melhor tempo e histórico', () => {
        const sandbox = createSandbox();
        vm.runInContext(UTILS_SOURCE, sandbox);

        const entries = vm.runInContext(
            `
      (() => {
        const list = [];
        recordRankingAttempt(list, { id: 'a', name: 'Davi', timeMs: 200, date: '2026-01-01T00:00:00.000Z', device: 'PC' });
        recordRankingAttempt(list, { id: 'b', name: 'davi', timeMs: 100, date: '2026-01-02T00:00:00.000Z', device: 'Celular' });
        recordRankingAttempt(list, { id: 'c', name: 'DAVI', timeMs: 150, date: '2026-01-03T00:00:00.000Z', device: 'Tablet' });
        return list;
      })()
    `,
            sandbox
        );

        expect(entries).toHaveLength(1);
        expect(entries[0].timeMs).toBe(100);
        expect(entries[0].bestTime).toBe(100);
        expect(entries[0].attempts).toBe(3);
        expect(entries[0].device).toBe('Celular');
        expect(entries[0].history.map((attempt) => attempt.timeMs)).toEqual([100, 150, 200]);
        expect(entries[0].history.map((attempt) => attempt.device)).toEqual(['Celular', 'Tablet', 'PC']);
    });

    it('migra registros antigos sem history', () => {
        const sandbox = createSandbox();
        vm.runInContext(UTILS_SOURCE, sandbox);

        const entries = vm.runInContext(
            `consolidateRankingEntries([
      { id: 'a', name: 'Davi', timeMs: 200, date: '2026-01-02T00:00:00.000Z' },
      { id: 'b', name: 'davi', timeMs: 100, date: '2026-01-01T00:00:00.000Z' }
    ])`,
            sandbox
        );

        expect(entries).toHaveLength(1);
        expect(entries[0].timeMs).toBe(100);
        expect(entries[0].history).toHaveLength(2);
    });
});

describe('histórico e navegação do ranking', () => {
    it('abre o histórico ao clicar no nome e fecha com Escape', () => {
        const { sandbox, elements } = createServiceSandbox(() => Promise.reject(new Error('offline')));
        const service = vm.runInContext('new RankingService({})', sandbox);

        service.openHistory({
            name: 'Davi',
            timeMs: 100,
            date: '2026-01-01T00:00:00.000Z',
            history: [
                {
                    id: 'a',
                    timeMs: 100,
                    formattedTime: '00:00.100',
                    date: '2026-01-01T00:00:00.000Z',
                    device: 'Celular'
                },
                { id: 'b', timeMs: 200, formattedTime: '00:00.200', date: '2026-01-02T00:00:00.000Z', device: 'PC' }
            ]
        });

        const historyModal = elements.get('ranking-history-modal');
        expect(historyModal.classList.contains('hidden')).toBe(false);
        expect(elements.get('ranking-history-title').textContent).toBe('Davi');
        expect(elements.get('ranking-history-count').textContent).toContain('2');
        expect(elements.get('ranking-history-list').children).toHaveLength(2);
        expect(elements.get('ranking-history-list').children[0].children[0].textContent).toBe('🥇');
        expect(elements.get('ranking-history-list').children[0].children[2].textContent).toContain('📱');
        expect(elements.get('ranking-history-list').children[1].children[2].textContent).toContain('💻');

        historyModal.listeners.keydown({ key: 'Escape', preventDefault() {} });
        expect(historyModal.classList.contains('hidden')).toBe(true);
    });

    it('fecha o ranking com Escape quando o histórico já está fechado', () => {
        const { sandbox, elements } = createServiceSandbox(() => Promise.reject(new Error('offline')));
        const service = vm.runInContext('new RankingService({})', sandbox);
        service.show();

        const rankingModal = elements.get('ranking-modal');
        rankingModal.listeners.keydown({ key: 'Escape', preventDefault() {} });
        expect(rankingModal.classList.contains('hidden')).toBe(true);
    });

    it('Menu Principal e Jogar Novamente acionam o Game', () => {
        const { sandbox } = createServiceSandbox(() => Promise.reject(new Error('offline')));
        const gameMock = {
            calls: [],
            showStartScreen() {
                this.calls.push('menu');
            },
            startGame() {
                this.calls.push('play');
            }
        };
        sandbox.__game = gameMock;
        const service = vm.runInContext('new RankingService(__game)', sandbox);

        service.goToMainMenu();
        service.playAgain();
        expect(gameMock.calls).toEqual(['menu', 'play']);
    });
});

describe('RankingService', () => {
    it('cai no fallback localStorage quando a API falha ou expira', async () => {
        const { sandbox, elements } = createServiceSandbox(() => Promise.reject(new Error('timeout')));
        const service = vm.runInContext('new RankingService({})', sandbox);

        await service.openVictory(1500);

        expect(service.serverAvailable).toBe(false);
        expect(elements.get('ranking-badge').classList.contains('hidden')).toBe(false);
        expect(elements.get('ranking-modal').classList.contains('flex')).toBe(true);
    });

    it('usa fetchWithTimeout no GET e no POST', () => {
        const calls = SERVICE_SOURCE.match(/await fetchWithTimeout\(/g) || [];
        expect(calls).toHaveLength(2);
        expect(SERVICE_SOURCE).not.toMatch(/await fetch\(/);
    });
});
