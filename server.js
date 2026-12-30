// @ts-nocheck — CommonJS do Node sem @types/node instalado; o runtime é validado pelos testes.
/* ==========================================================================
   ESCAPE DA ESCOLA — SERVIDOR HTTP E RANKING (server.js)
   Node.js nativo, sem dependências: estáticos + API /api/ranking + JSON.
   ========================================================================== */

'use strict';

const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const PACKAGE_VERSION = require('./package.json').version;
const DEFAULT_RANKING_FILE = path.join(ROOT, 'data', 'ranking.json');
const MAX_ENTRIES = 1000;
const TOP_SIZE = 10;
const MAX_BODY_BYTES = 1024;
const MAX_TIME_MS = 86_400_000; // 24 h
const RANKING_VERSION = 1;
const DEVICE_TYPES = ['PC', 'Celular', 'Tablet', 'Outro'];

const CONTENT_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.md': 'text/markdown; charset=utf-8',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.ogg': 'video/ogg'
};

/* --------------------------------------------------------------------------
   Validação e formatação
   -------------------------------------------------------------------------- */

/**
 * Normaliza o nome: NFC + trim. Não remove conteúdo, apenas espaços externos.
 * @param {unknown} raw
 * @returns {string}
 */
function sanitizeName(raw) {
    if (typeof raw !== 'string') return '';
    return raw.normalize('NFC').trim();
}

/**
 * Valida o nome do jogador (2–15 caracteres, sem controles nem tags HTML).
 * @param {unknown} raw
 * @returns {{ ok: boolean, name: string, error?: string }}
 */
function validateName(raw) {
    const name = sanitizeName(raw);
    if (name.length < 2 || name.length > 15) {
        return { ok: false, name, error: 'O nome deve ter entre 2 e 15 caracteres.' };
    }
    if (/\p{C}/u.test(name)) {
        return { ok: false, name, error: 'O nome contém caracteres inválidos.' };
    }
    if (/[<>]/.test(name)) {
        return { ok: false, name, error: 'O nome não pode conter tags HTML.' };
    }
    return { ok: true, name };
}

/**
 * @param {unknown} raw
 * @returns {{ ok: boolean, timeMs: number, error?: string }}
 */
function validateTime(raw) {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
        return { ok: false, timeMs: 0, error: 'Tempo inválido.' };
    }
    const timeMs = Math.round(raw);
    if (timeMs < 0 || timeMs > MAX_TIME_MS) {
        return { ok: false, timeMs, error: 'Tempo fora do intervalo permitido.' };
    }
    return { ok: true, timeMs };
}

/**
 * @param {number} timeMs
 * @returns {string} MM:SS.mmm
 */
function formatTime(timeMs) {
    const safe = Math.max(0, Math.round(Number(timeMs) || 0));
    const minutes = Math.floor(safe / 60000);
    const seconds = Math.floor((safe % 60000) / 1000);
    const millis = safe % 1000;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * Ordena por tempo, depois pela data mais antiga e depois pelo nome.
 * @param {{name:string,timeMs:number,date:string}} a
 * @param {{name:string,timeMs:number,date:string}} b
 * @returns {number}
 */
function compareEntries(a, b) {
    if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
    const dateA = Date.parse(a.date) || 0;
    const dateB = Date.parse(b.date) || 0;
    if (dateA !== dateB) return dateA - dateB;
    return a.name.localeCompare(b.name);
}

/**
 * @template T
 * @param {T[]} entries
 * @returns {T[]}
 */
function sortEntries(entries) {
    return [...entries].sort(compareEntries);
}

/**
 * @template T
 * @param {T[]} entries
 * @param {number} [size]
 * @returns {T[]}
 */
function topEntries(entries, size = TOP_SIZE) {
    return sortEntries(entries).slice(0, size);
}

/**
 * Chave de identidade do jogador: NFC, trim e minúsculas.
 * @param {string} name
 * @returns {string}
 */
function normalizePlayerName(name) {
    return String(name || '')
        .normalize('NFC')
        .trim()
        .toLocaleLowerCase('pt-BR');
}

/**
 * Valida o dispositivo; ausente/inválido tenta inferir pelo User-Agent.
 * @param {unknown} value
 * @param {string} [userAgent]
 * @returns {'PC'|'Celular'|'Tablet'|'Outro'}
 */
function normalizeDeviceType(value, userAgent = '') {
    const device = typeof value === 'string' ? value.trim() : '';
    const match = DEVICE_TYPES.find((allowed) => allowed.toLowerCase() === device.toLowerCase());
    if (match) return /** @type {'PC'|'Celular'|'Tablet'|'Outro'} */ (match);

    const ua = String(userAgent || '');
    if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'Tablet';
    if (/iPhone|iPod|Android|Mobile|Windows Phone/i.test(ua)) return 'Celular';
    if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return 'PC';
    return 'Outro';
}

/**
 * @param {{timeMs:number,date:string,id:string}} a
 * @param {{timeMs:number,date:string,id:string}} b
 * @returns {number}
 */
function compareAttempts(a, b) {
    if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
    const dateA = Date.parse(a.date) || 0;
    const dateB = Date.parse(b.date) || 0;
    if (dateA !== dateB) return dateA - dateB;
    return String(a.id).localeCompare(String(b.id));
}

/**
 * @param {string} name
 * @param {number} timeMs
 * @param {string} [date]
 * @param {string} [id]
 * @returns {{id:string,name:string,timeMs:number,formattedTime:string,date:string}}
 */
function createAttempt(name, timeMs, date = new Date().toISOString(), id = crypto.randomUUID(), device = 'Outro') {
    return { id, name, timeMs, formattedTime: formatTime(timeMs), date, device: normalizeDeviceType(device) };
}

/**
 * Insere uma tentativa consolidando por jogador (nome case-insensitive).
 * Mantém o melhor tempo como recorde principal e todos os tempos no histórico.
 * @param {any[]} entries
 * @param {{name:string,timeMs:number,date?:string,id?:string}} attempt
 * @returns {any[]}
 */
function recordAttempt(entries, attempt) {
    const name = sanitizeName(attempt.name);
    const timeMs = Math.max(0, Math.round(attempt.timeMs));
    const record = createAttempt(name, timeMs, attempt.date, attempt.id, attempt.device);
    const key = normalizePlayerName(name);
    const player = entries.find((entry) => normalizePlayerName(entry.name) === key);

    if (!player) {
        entries.push({
            id: record.id,
            name,
            timeMs,
            bestTime: timeMs,
            formattedTime: record.formattedTime,
            date: record.date,
            device: record.device,
            lastPlayedAt: record.date,
            attempts: 1,
            history: [record]
        });
        return entries;
    }

    player.history.push(record);
    player.history.sort(compareAttempts);
    player.attempts = player.history.length;
    player.lastPlayedAt = record.date;

    const best = player.history[0];
    player.timeMs = best.timeMs;
    player.bestTime = best.timeMs;
    player.formattedTime = best.formattedTime;
    player.date = best.date;
    player.device = best.device;
    if (best.id === record.id) {
        player.id = record.id;
        player.name = name;
    }
    return entries;
}

/* --------------------------------------------------------------------------
   Persistência em JSON com fila de escrita
   -------------------------------------------------------------------------- */

/**
 * @param {unknown} raw
 * @returns {{version:number,updatedAt:string,entries:any[]}}
 */
function normalizeEnvelope(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(/** @type {any} */ (raw).entries)) {
        return { version: RANKING_VERSION, updatedAt: new Date().toISOString(), entries: [] };
    }
    const data = /** @type {any} */ (raw);
    /** @type {any[]} */
    const entries = [];

    // Retrocompatível: entradas antigas (sem history) viram uma tentativa;
    // entradas novas reidratam todo o histórico.
    for (const entry of data.entries) {
        if (!entry || typeof entry.name !== 'string' || typeof entry.date !== 'string') continue;

        if (Array.isArray(entry.history) && entry.history.length) {
            for (const attempt of entry.history) {
                if (!attempt || typeof attempt.timeMs !== 'number' || !Number.isFinite(attempt.timeMs)) continue;
                recordAttempt(entries, {
                    name: entry.name,
                    timeMs: attempt.timeMs,
                    date: typeof attempt.date === 'string' ? attempt.date : entry.date,
                    id: typeof attempt.id === 'string' ? attempt.id : undefined,
                    device: attempt.device || entry.device
                });
            }
        } else if (typeof entry.timeMs === 'number' && Number.isFinite(entry.timeMs)) {
            recordAttempt(entries, {
                name: entry.name,
                timeMs: entry.timeMs,
                date: entry.date,
                id: typeof entry.id === 'string' ? entry.id : undefined,
                device: entry.device
            });
        }
    }

    return {
        version: RANKING_VERSION,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
        entries: sortEntries(entries).slice(0, MAX_ENTRIES)
    };
}

class RankingStore {
    /** @param {string} [file] */
    constructor(file = DEFAULT_RANKING_FILE) {
        this.file = file;
        /** @type {{version:number,updatedAt:string,entries:any[]}|null} */
        this.envelope = null;
        /** @type {Promise<any>} */
        this.queue = Promise.resolve();
    }

    /** Lê o arquivo tolerando ausência e JSON corrompido. */
    async ensureLoaded() {
        if (this.envelope) return this.envelope;
        try {
            const text = await fsp.readFile(this.file, 'utf8');
            this.envelope = normalizeEnvelope(JSON.parse(text));
        } catch (error) {
            if (/** @type {any} */ (error).code === 'ENOENT') {
                this.envelope = { version: RANKING_VERSION, updatedAt: new Date().toISOString(), entries: [] };
            } else {
                // JSON inválido: isola o arquivo ruim e recomeça vazio.
                try {
                    await fsp.rename(this.file, `${this.file}.bak`);
                } catch {
                    // Sem permissão/arquivo: segue com ranking vazio em memória.
                }
                this.envelope = { version: RANKING_VERSION, updatedAt: new Date().toISOString(), entries: [] };
            }
        }
        return this.envelope;
    }

    /** Grava de forma atômica: arquivo temporário + rename. */
    async persist() {
        const envelope = /** @type {{version:number,updatedAt:string,entries:any[]}} */ (this.envelope);
        envelope.updatedAt = new Date().toISOString();
        await fsp.mkdir(path.dirname(this.file), { recursive: true });
        const tmp = `${this.file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        await fsp.writeFile(tmp, `${JSON.stringify(envelope, null, 2)}\n`, 'utf8');
        await fsp.rename(tmp, this.file);
    }

    /**
     * Serializa operações de escrita para evitar corrida entre POSTs.
     * @template T
     * @param {() => Promise<T>} task
     * @returns {Promise<T>}
     */
    enqueue(task) {
        const run = this.queue.then(task, task);
        // A fila nunca fica rejeitada: o erro é propagado ao chamador.
        this.queue = run.then(
            () => undefined,
            () => undefined
        );
        return run;
    }

    /**
     * @param {string} name Nome já validado.
     * @param {number} timeMs Tempo já validado.
     * @param {string} [device] Dispositivo já normalizado.
     * @returns {Promise<{entry:any,rank:number,entries:any[],updatedAt:string}>}
     */
    add(name, timeMs, device = 'Outro') {
        return this.enqueue(async () => {
            const envelope = await this.ensureLoaded();
            const attempt = createAttempt(name, timeMs, undefined, undefined, device);
            recordAttempt(envelope.entries, attempt);
            envelope.entries = sortEntries(envelope.entries).slice(0, MAX_ENTRIES);
            await this.persist();

            const key = normalizePlayerName(name);
            const entry = envelope.entries.find((item) => normalizePlayerName(item.name) === key);
            const rank = envelope.entries.indexOf(entry) + 1;
            return { entry, attempt, rank, entries: topEntries(envelope.entries), updatedAt: envelope.updatedAt };
        });
    }

    /** @returns {Promise<{entries:any[],updatedAt:string}>} */
    list() {
        return this.enqueue(async () => {
            const envelope = await this.ensureLoaded();
            return { entries: topEntries(envelope.entries), updatedAt: envelope.updatedAt };
        });
    }

    /** Aguarda toda a fila de escrita pendente (usado no shutdown). */
    flush() {
        return this.queue;
    }
}

/* --------------------------------------------------------------------------
   HTTP
   -------------------------------------------------------------------------- */

const SECURITY_HEADERS = {
    // Tailwind CSS via CDN compila utilitários em runtime, exigindo eval/inline.
    'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.tailwindcss.com; img-src 'self' data:; media-src 'self'; connect-src 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
};

// Apenas o entrypoint e os estáticos de src/ são expostos pelo servidor.
const STATIC_ALLOWLIST = [path.join(ROOT, 'index.html'), path.join(ROOT, 'src')];

/**
 * @param {string} target
 * @returns {boolean}
 */
function isAllowedStatic(target) {
    return STATIC_ALLOWLIST.some((allowed) => target === allowed || target.startsWith(allowed + path.sep));
}

/**
 * @param {http.ServerResponse} res
 * @param {number} status
 * @param {unknown} payload
 * @param {Record<string,string>} [headers]
 */
function sendJson(res, status, payload, headers = {}) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        ...SECURITY_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(body),
        ...headers
    });
    res.end(body);
}

/**
 * Lê o corpo limitando o tamanho; rejeita com código 413 se exceder.
 * @param {http.IncomingMessage} req
 * @returns {Promise<string>}
 */
function readBody(req) {
    return new Promise((resolve, reject) => {
        /** @type {Buffer[]} */
        const chunks = [];
        let size = 0;
        let tooLarge = false;
        req.on('data', (chunk) => {
            if (tooLarge) return;
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                // Drena o restante sem armazenar e responde 413 no fim.
                tooLarge = true;
                chunks.length = 0;
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            if (tooLarge) {
                const error = new Error('Corpo grande demais.');
                /** @type {any} */ (error).statusCode = 413;
                reject(error);
                return;
            }
            resolve(Buffer.concat(chunks).toString('utf8'));
        });
        req.on('error', reject);
    });
}

/**
 * Resolve um caminho estático com proteção contra path traversal.
 * @param {string} urlPath
 * @returns {string|null}
 */
function resolveStaticPath(urlPath) {
    let decoded;
    try {
        decoded = decodeURIComponent(urlPath.split('?')[0]);
    } catch {
        return null;
    }
    if (decoded === '/' || decoded === '') decoded = '/index.html';
    const target = path.normalize(path.join(ROOT, decoded));
    if (target !== ROOT && !target.startsWith(ROOT + path.sep)) return null;
    if (!isAllowedStatic(target)) return null;
    return target;
}

/**
 * Interpreta um único intervalo HTTP (`Range: bytes=...`).
 * Retorna null quando o header não foi enviado, 'unsatisfiable' quando é
 * inválido/está fora do arquivo e { start, end } quando pode ser servido.
 * @param {string|undefined} rangeHeader
 * @param {number} size
 * @returns {null|'unsatisfiable'|{start: number, end: number}}
 */
function parseRangeHeader(rangeHeader, size) {
    if (typeof rangeHeader !== 'string' || rangeHeader.trim() === '') return null;
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (!match) return 'unsatisfiable';
    const [, rawStart, rawEnd] = match;
    if (rawStart === '' && rawEnd === '') return 'unsatisfiable';
    if (!Number.isSafeInteger(size) || size <= 0) return 'unsatisfiable';

    if (rawStart === '') {
        const suffixLength = Number(rawEnd);
        if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return 'unsatisfiable';
        return { start: Math.max(0, size - suffixLength), end: size - 1 };
    }

    const start = Number(rawStart);
    if (!Number.isSafeInteger(start) || start < 0 || start >= size) return 'unsatisfiable';
    const end = rawEnd === '' ? size - 1 : Number(rawEnd);
    if (!Number.isSafeInteger(end) || end < start) return 'unsatisfiable';
    return { start, end: Math.min(end, size - 1) };
}

/**
 * @param {{rankingFile?: string}} [options]
 * @returns {http.Server}
 */
function createServer(options = {}) {
    const store = new RankingStore(options.rankingFile || process.env.RANKING_FILE || DEFAULT_RANKING_FILE);

    const server = http.createServer(async (req, res) => {
        const method = req.method || 'GET';
        const url = new URL(req.url || '/', 'http://localhost');

        try {
            if (url.pathname === '/health') {
                if (method !== 'GET' && method !== 'HEAD') {
                    sendJson(res, 405, { error: 'Método não permitido.' }, { Allow: 'GET, HEAD' });
                    return;
                }
                sendJson(res, 200, { status: 'ok', version: PACKAGE_VERSION });
                return;
            }

            if (url.pathname === '/api/ranking') {
                if (method === 'GET') {
                    const data = await store.list();
                    sendJson(res, 200, { entries: data.entries, updatedAt: data.updatedAt, source: 'server' });
                    return;
                }

                if (method === 'POST') {
                    const contentType = String(req.headers['content-type'] || '')
                        .split(';')[0]
                        .trim()
                        .toLowerCase();
                    if (contentType !== 'application/json') {
                        sendJson(res, 415, { error: 'Content-Type deve ser application/json.' });
                        return;
                    }

                    const rawBody = await readBody(req);
                    let payload;
                    try {
                        payload = JSON.parse(rawBody);
                    } catch {
                        sendJson(res, 400, { error: 'JSON inválido.' });
                        return;
                    }

                    const nameCheck = validateName(payload && payload.name);
                    if (!nameCheck.ok) {
                        sendJson(res, 400, { error: nameCheck.error });
                        return;
                    }
                    const timeCheck = validateTime(payload && payload.timeMs);
                    if (!timeCheck.ok) {
                        sendJson(res, 400, { error: timeCheck.error });
                        return;
                    }

                    const device = normalizeDeviceType(
                        payload && payload.device,
                        String(req.headers['user-agent'] || '')
                    );
                    const result = await store.add(nameCheck.name, timeCheck.timeMs, device);
                    sendJson(res, 201, result);
                    return;
                }

                sendJson(res, 405, { error: 'Método não permitido.' }, { Allow: 'GET, POST' });
                return;
            }

            if (method !== 'GET' && method !== 'HEAD') {
                sendJson(res, 405, { error: 'Método não permitido.' }, { Allow: 'GET, HEAD' });
                return;
            }

            const filePath = resolveStaticPath(url.pathname);
            if (!filePath) {
                sendJson(res, 403, { error: 'Acesso negado.' });
                return;
            }

            let stat;
            try {
                stat = await fsp.stat(filePath);
            } catch {
                sendJson(res, 404, { error: 'Arquivo não encontrado.' });
                return;
            }
            if (!stat.isFile()) {
                sendJson(res, 404, { error: 'Arquivo não encontrado.' });
                return;
            }

            const ext = path.extname(filePath).toLowerCase();
            const range = parseRangeHeader(req.headers.range, stat.size);
            const headers = {
                ...SECURITY_HEADERS,
                'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream',
                'Accept-Ranges': 'bytes'
            };

            if (range === 'unsatisfiable') {
                res.writeHead(416, {
                    ...headers,
                    'Content-Range': `bytes */${stat.size}`,
                    'Content-Length': 0
                });
                res.end();
                return;
            }

            const start = range ? range.start : 0;
            const end = range ? range.end : stat.size - 1;
            const contentLength = stat.size === 0 ? 0 : end - start + 1;
            headers['Content-Length'] = contentLength;
            if (range) headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;

            const status = range ? 206 : 200;
            res.writeHead(status, headers);
            if (method === 'HEAD' || contentLength === 0) {
                res.end();
                return;
            }

            const stream = fs.createReadStream(filePath, { start, end });
            stream.on('error', () => res.destroy());
            stream.pipe(res);
        } catch (error) {
            const status = /** @type {any} */ (error).statusCode || 500;
            sendJson(res, status, { error: status === 413 ? 'Corpo grande demais.' : 'Erro interno.' });
        }
    });

    // Exposto para o shutdown gracioso aguardar a fila de escrita.
    /** @type {any} */ (server).rankingStore = store;
    return server;
}

if (require.main === module) {
    const port = Number(process.env.PORT) || 3000;
    const server = createServer();
    const store = /** @type {any} */ (server).rankingStore;

    server.listen(port, () => {
        console.error(`School Escape disponível em http://localhost:${port}`);
    });

    let shuttingDown = false;
    /** @param {string} signal */
    const shutdown = (signal) => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.error(`Recebido ${signal}; encerrando após a fila de escrita...`);

        // Limite de segurança para não deixar o processo preso em conexões abertas.
        const forceExit = setTimeout(() => process.exit(1), 10_000);
        forceExit.unref();

        server.close(async () => {
            try {
                await store.flush();
            } finally {
                clearTimeout(forceExit);
                process.exit(0);
            }
        });
        if (typeof server.closeIdleConnections === 'function') server.closeIdleConnections();
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = {
    createServer,
    parseRangeHeader,
    RankingStore,
    sanitizeName,
    validateName,
    validateTime,
    formatTime,
    compareEntries,
    sortEntries,
    topEntries,
    normalizePlayerName,
    normalizeDeviceType,
    DEVICE_TYPES,
    compareAttempts,
    createAttempt,
    recordAttempt,
    normalizeEnvelope,
    DEFAULT_RANKING_FILE,
    MAX_ENTRIES,
    MAX_TIME_MS,
    TOP_SIZE
};
