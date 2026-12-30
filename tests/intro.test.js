import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import vm from 'node:vm';

const INTRO_SOURCE = fs.readFileSync(new URL('../src/services/introService.js', import.meta.url), 'utf8');
const STORAGE_KEY = 'schoolscape_intro_seen_v1';

function createClassList(initial = []) {
    const classes = new Set(initial);
    return {
        add: (value) => classes.add(value),
        remove: (value) => classes.delete(value),
        contains: (value) => classes.has(value),
        toggle: (value, force) => {
            const enabled = force === undefined ? !classes.has(value) : force;
            if (enabled) classes.add(value);
            else classes.delete(value);
            return enabled;
        }
    };
}

function createElement(initialClasses = []) {
    const attributes = new Map();
    const listeners = new Map();
    return {
        classList: createClassList(initialClasses),
        style: {},
        inert: false,
        focused: false,
        setAttribute(name, value) {
            attributes.set(name, String(value));
            if (name === 'inert') this.inert = true;
        },
        removeAttribute(name) {
            attributes.delete(name);
            if (name === 'inert') this.inert = false;
        },
        getAttribute(name) {
            return attributes.has(name) ? attributes.get(name) : null;
        },
        addEventListener(type, handler) {
            if (!listeners.has(type)) listeners.set(type, []);
            listeners.get(type).push(handler);
        },
        removeEventListener(type, handler) {
            const list = listeners.get(type);
            if (!list) return;
            const index = list.indexOf(handler);
            if (index >= 0) list.splice(index, 1);
        },
        dispatch(type, event = {}) {
            const handlers = (listeners.get(type) || []).slice();
            const payload = { type, target: this, ...event };
            handlers.forEach((handler) => handler(payload));
            return payload;
        },
        focus() {
            this.focused = true;
        }
    };
}

function createVideo(playImpl = () => Promise.resolve()) {
    const video = createElement();
    video.duration = 10.03;
    video.muted = false;
    video.defaultMuted = false;
    video.paused = true;
    video.playCalls = 0;
    video.loadCalls = 0;
    video.dataset = { src: './src/assets/on11ze-intro-2d.mp4' };
    video.src = '';
    const removeAttribute = video.removeAttribute.bind(video);
    video.removeAttribute = function (name) {
        if (name === 'src') this.src = '';
        removeAttribute(name);
    };
    video.play = function () {
        this.playCalls += 1;
        this.paused = false;
        return playImpl();
    };
    video.pause = function () {
        this.paused = true;
    };
    video.load = function () {
        this.loadCalls += 1;
    };
    return video;
}

function createFakeWindow() {
    const listeners = [];
    return {
        listeners,
        location: { search: '' },
        addEventListener(type, handler, capture) {
            listeners.push({ type, handler, capture: Boolean(capture) });
        },
        removeEventListener(type, handler, capture) {
            const index = listeners.findIndex(
                (entry) => entry.type === type && entry.handler === handler && entry.capture === Boolean(capture)
            );
            if (index >= 0) listeners.splice(index, 1);
        },
        dispatchKeydown(event) {
            for (const entry of listeners.slice()) {
                if (entry.type === 'keydown') entry.handler(event);
            }
        }
    };
}

function createFakeTimers() {
    let nextId = 1;
    const tasks = new Map();
    return {
        tasks,
        setTimeout(handler, delay) {
            const id = nextId++;
            tasks.set(id, { handler, delay });
            return id;
        },
        clearTimeout(id) {
            tasks.delete(id);
        },
        runDelay(delay) {
            for (const [id, task] of [...tasks]) {
                if (task.delay === delay) {
                    tasks.delete(id);
                    task.handler();
                }
            }
        },
        delays() {
            return [...tasks.values()].map((task) => task.delay);
        }
    };
}

function createFakeStorage(initial = {}) {
    const data = new Map(Object.entries(initial));
    return {
        getItem(key) {
            return data.has(key) ? data.get(key) : null;
        },
        setItem(key, value) {
            data.set(key, String(value));
        },
        removeItem(key) {
            data.delete(key);
        }
    };
}

function loadIntroService() {
    const windowObj = createFakeWindow();
    const logs = [];
    const sandbox = {
        window: windowObj,
        globalThis: windowObj,
        document: { getElementById: () => null },
        console: {
            warn: (...args) => logs.push(args.map(String).join(' '))
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(INTRO_SOURCE, sandbox);
    return { IntroService: windowObj.IntroService, windowObj, logs };
}

function createIntroHarness(options = {}) {
    const { IntroService, logs } = loadIntroService();
    const overlay = createElement(['hidden', 'flex', 'opacity-100']);
    const video = createVideo(options.play);
    const skipButton = createElement();
    const gameContainer = createElement();
    const startButton = createElement();
    const windowObj = createFakeWindow();
    const timers = createFakeTimers();
    const storage = options.storage || createFakeStorage();
    let completeCalls = 0;

    const controller = IntroService.maybePlay({
        onComplete: () => {
            completeCalls += 1;
        },
        storage,
        search: options.search || '',
        reducedMotion: Boolean(options.reducedMotion),
        overlay,
        video,
        skipButton,
        gameContainer,
        startButton,
        window: windowObj,
        setTimeout: timers.setTimeout,
        clearTimeout: timers.clearTimeout
    });

    return {
        IntroService,
        overlay,
        video,
        skipButton,
        gameContainer,
        startButton,
        windowObj,
        timers,
        storage,
        logs,
        controller,
        getCompleteCalls: () => completeCalls
    };
}

describe('IntroService.shouldPlayIntro', () => {
    const { IntroService } = loadIntroService();

    it('toca quando a sessão ainda não viu a intro', () => {
        expect(IntroService.shouldPlayIntro(createFakeStorage())).toBe(true);
        expect(IntroService.shouldPlayIntro(null)).toBe(true);
    });

    it('pula quando a intro já foi vista na sessão', () => {
        const storage = createFakeStorage({ [STORAGE_KEY]: '1' });
        expect(IntroService.shouldPlayIntro(storage)).toBe(false);
    });

    it('respeita os overrides ?intro=1 e ?intro=0', () => {
        const seen = createFakeStorage({ [STORAGE_KEY]: '1' });
        expect(IntroService.shouldPlayIntro(seen, '?intro=1')).toBe(true);
        expect(IntroService.shouldPlayIntro(createFakeStorage(), '?intro=0')).toBe(false);
        expect(IntroService.shouldPlayIntro(seen, '?foo=bar&intro=1')).toBe(true);
    });

    it('não pula a intro por prefers-reduced-motion (apenas remove o fade-out)', () => {
        expect(IntroService.shouldPlayIntro(createFakeStorage(), '', true)).toBe(true);
    });
});

describe('IntroService.maybePlay', () => {
    it('pula direto para o menu quando a intro já foi vista', () => {
        const storage = createFakeStorage({ [STORAGE_KEY]: '1' });
        const harness = createIntroHarness({ storage });
        expect(harness.getCompleteCalls()).toBe(1);
        expect(harness.video.playCalls).toBe(0);
        expect(harness.video.src).toBe('');
        expect(harness.overlay.classList.contains('hidden')).toBe(true);
        expect(harness.windowObj.listeners).toHaveLength(0);
        expect(harness.timers.tasks.size).toBe(0);
        expect(harness.logs.some((line) => line.includes('já exibida nesta sessão'))).toBe(true);
    });

    it('exibe a intro com prefers-reduced-motion e remove apenas o fade-out', () => {
        const harness = createIntroHarness({ reducedMotion: true });
        expect(harness.video.playCalls).toBe(1);
        expect(harness.overlay.classList.contains('hidden')).toBe(false);
        expect(harness.getCompleteCalls()).toBe(0);
        expect(harness.logs.some((line) => line.includes('prefers-reduced-motion'))).toBe(true);

        harness.video.dispatch('ended');
        expect(harness.getCompleteCalls()).toBe(1);
        expect(harness.overlay.classList.contains('hidden')).toBe(true);
        expect(harness.timers.delays()).not.toContain(400);
    });

    it('exibe o overlay, prepara o vídeo e encerra em ended com onComplete idempotente', () => {
        const harness = createIntroHarness();
        expect(harness.overlay.classList.contains('hidden')).toBe(false);
        expect(harness.video.muted).toBe(true);
        expect(harness.video.defaultMuted).toBe(true);
        expect(harness.video.src).toBe('./src/assets/on11ze-intro-2d.mp4');
        expect(harness.video.playCalls).toBe(1);
        expect(harness.gameContainer.inert).toBe(true);
        expect(harness.gameContainer.getAttribute('aria-hidden')).toBe('true');
        expect(harness.skipButton.focused).toBe(true);
        expect(harness.windowObj.listeners[0].capture).toBe(true);
        expect(harness.timers.delays().some((delay) => delay >= 12000)).toBe(true);

        harness.video.dispatch('ended');
        harness.video.dispatch('ended');
        harness.video.dispatch('error');
        expect(harness.timers.delays()).toContain(400);
        expect(harness.getCompleteCalls()).toBe(0);

        harness.timers.runDelay(400);
        expect(harness.getCompleteCalls()).toBe(1);
        expect(harness.overlay.classList.contains('hidden')).toBe(true);
        expect(harness.video.paused).toBe(true);
        expect(harness.video.src).toBe('');
        expect(harness.video.getAttribute('src')).toBeNull();
        expect(harness.video.loadCalls).toBe(1);
        expect(harness.gameContainer.inert).toBe(false);
        expect(harness.gameContainer.getAttribute('inert')).toBeNull();
        expect(harness.gameContainer.getAttribute('aria-hidden')).toBeNull();
        expect(harness.startButton.focused).toBe(true);
        expect(harness.storage.getItem(STORAGE_KEY)).toBe('1');
        expect(harness.windowObj.listeners).toHaveLength(0);
    });

    it('encerra a intro em error sem travar a tela inicial', () => {
        const harness = createIntroHarness();
        harness.video.dispatch('error');
        harness.timers.runDelay(400);
        expect(harness.getCompleteCalls()).toBe(1);
        expect(harness.overlay.classList.contains('hidden')).toBe(true);
        expect(harness.video.getAttribute('src')).toBeNull();
        expect(harness.storage.getItem(STORAGE_KEY)).toBe('1');
        expect(harness.logs.some((line) => line.includes('Erro no vídeo da intro'))).toBe(true);
    });

    it('encerra a intro quando play() é rejeitado', async () => {
        const harness = createIntroHarness({
            play: () => Promise.reject(new Error('NotAllowedError'))
        });
        expect(harness.video.playCalls).toBe(1);
        await Promise.resolve();
        await Promise.resolve();
        harness.timers.runDelay(400);
        expect(harness.getCompleteCalls()).toBe(1);
        expect(harness.overlay.classList.contains('hidden')).toBe(true);
        expect(harness.video.paused).toBe(true);
        expect(harness.storage.getItem(STORAGE_KEY)).toBe('1');
        expect(harness.logs.some((line) => line.includes('video.play() rejeitado'))).toBe(true);
    });

    it('pula com Escape em fase de captura e bloqueia a propagação', () => {
        const harness = createIntroHarness();
        let prevented = false;
        let stopped = false;
        harness.windowObj.dispatchKeydown({
            key: 'Escape',
            code: 'Escape',
            preventDefault() {
                prevented = true;
            },
            stopImmediatePropagation() {
                stopped = true;
            }
        });
        expect(prevented).toBe(true);
        expect(stopped).toBe(true);
        harness.timers.runDelay(400);
        expect(harness.getCompleteCalls()).toBe(1);
        expect(harness.overlay.classList.contains('hidden')).toBe(true);
    });

    it('pula pelo botão Pular intro', () => {
        const harness = createIntroHarness();
        harness.skipButton.dispatch('click', {
            preventDefault() {}
        });
        harness.timers.runDelay(400);
        expect(harness.getCompleteCalls()).toBe(1);
        expect(harness.storage.getItem(STORAGE_KEY)).toBe('1');
    });

    it('permite replay forçado com ?intro=1 mesmo já tendo visto', () => {
        const storage = createFakeStorage({ [STORAGE_KEY]: '1' });
        const harness = createIntroHarness({ storage, search: '?intro=1' });
        expect(harness.video.playCalls).toBe(1);
        expect(harness.getCompleteCalls()).toBe(0);
        harness.video.dispatch('ended');
        harness.timers.runDelay(400);
        expect(harness.getCompleteCalls()).toBe(1);
    });
});
