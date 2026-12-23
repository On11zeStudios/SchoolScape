const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..', '..');
const FILES = [
    'src/data/levelData.js',
    'src/utils/collision.js',
    'src/utils/touchControls.js',
    'src/services/audioService.js',
    'src/map.js',
    'src/entities/player.js',
    'src/entities/items.js',
    'src/entities/enemies.js',
    'src/game.js'
];

function makeContext(tag) {
    const store = {};
    return new Proxy(store, {
        get(target, prop) {
            if (prop in target) return target[prop];
            if (prop === 'canvas') return { width: 960, height: 600 };
            if (prop === 'createRadialGradient' || prop === 'createLinearGradient') {
                return () => ({ addColorStop() {} });
            }
            if (prop === 'measureText') return () => ({ width: 10 });
            return () => {};
        },
        set(target, prop, value) {
            target[prop] = value;
            return true;
        }
    });
}

function makeElement() {
    const classes = new Set();
    return {
        classList: {
            add: (value) => classes.add(value),
            remove: (value) => classes.delete(value),
            contains: (value) => classes.has(value),
            toggle: (value, force) => {
                const enabled = force === undefined ? !classes.has(value) : force;
                if (enabled) classes.add(value);
                else classes.delete(value);
                return enabled;
            }
        },
        style: {},
        innerText: '',
        width: 960,
        height: 600,
        addEventListener() {},
        getContext() {
            return makeContext('canvas');
        }
    };
}

function FakeAudioContext() {
    this.currentTime = 0;
    this.state = 'running';
    this.destination = {};
    this.resume = () => {};
    this.createOscillator = () => ({
        frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
        connect() {},
        start() {},
        stop() {}
    });
    this.createGain = () => ({
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} },
        connect() {}
    });
}

function loadApi() {
    const elements = new Map();
    const sandbox = {
        console,
        document: {
            hidden: false,
            getElementById(id) {
                if (!elements.has(id)) elements.set(id, makeElement());
                return elements.get(id);
            },
            addEventListener() {},
            querySelector() {
                return makeElement();
            },
            createElement() {
                return makeElement();
            }
        },
        window: {
            devicePixelRatio: 1,
            addEventListener() {},
            AudioContext: FakeAudioContext
        },
        performance: { now: () => 0 },
        requestAnimationFrame: () => 0,
        setTimeout: () => 0,
        clearTimeout: () => {},
        Math,
        Object,
        Array,
        Date,
        Number,
        String,
        JSON,
        Set,
        Map,
        Infinity
    };

    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);

    for (const file of FILES) {
        vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), sandbox, { filename: file });
    }

    return vm.runInContext(
        '({ Game, SchoolMap, Player, ParticleSystem, StudentEnemy, ProfessorEnemy, SecurityGuard, KeyItem, FruitItem, TouchJoystick, computeJoystickVector, getJoystickDimensions, normalizeJoystickScale, joystickScaleLabel, loadJoystickScale, saveJoystickScale, JOYSTICK_DEADZONE, JOYSTICK_MAX_RADIUS, JOYSTICK_SCALE_OPTIONS, JOYSTICK_SCALE_STORAGE_KEY, computeEdgePointer, SCHOOL_LEVEL, TILE })',
        sandbox
    );
}

let cachedApi = null;

function getApi() {
    if (!cachedApi) cachedApi = loadApi();
    return cachedApi;
}

function createGame() {
    const api = getApi();
    return new api.Game();
}

module.exports = {
    loadApi,
    createGame,
    getApi,
    ROOT,
    get SCHOOL_LEVEL() {
        return getApi().SCHOOL_LEVEL;
    },
    get TILE() {
        return getApi().TILE;
    },
    get ProfessorEnemy() {
        return getApi().ProfessorEnemy;
    }
};
