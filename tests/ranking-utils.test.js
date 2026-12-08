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
    const hangingFetch = (_url, options) => new Promise((_resolve, reject) => {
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
  return {
    classes,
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
    firstChild: null,
    style: {},
    addEventListener() {},
    focus() {},
    appendChild() {},
    removeChild() {}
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
