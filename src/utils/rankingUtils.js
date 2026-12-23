/* ==========================================================================
   ESCAPE DA ESCOLA — UTILITÁRIOS DE RANKING (src/utils/rankingUtils.js)
   Funções puras compartilhadas entre o modal e o fallback local.
   ========================================================================== */

const RANKING_TOP_SIZE = 10;
const RANKING_MAX_ENTRIES = 1000;
const RANKING_MAX_TIME_MS = 86_400_000;
const RANKING_NAME_MIN_LENGTH = 2;
const RANKING_NAME_MAX_LENGTH = 15;
const RANKING_REQUEST_TIMEOUT_MS = 4000;
const RANKING_DEVICE_TYPES = ['PC', 'Celular', 'Tablet', 'Outro'];
const RANKING_DEVICE_ICONS = { PC: '💻', Celular: '📱', Tablet: '📟', Outro: '🎮' };

/**
 * Valida o dispositivo contra a lista permitida; ausente/inválido vira 'Outro'.
 * @param {unknown} value
 * @returns {'PC'|'Celular'|'Tablet'|'Outro'}
 */
function normalizeRankingDevice(value) {
    const device = typeof value === 'string' ? value.trim() : '';
    const match = RANKING_DEVICE_TYPES.find((allowed) => allowed.toLowerCase() === device.toLowerCase());
    return /** @type {'PC'|'Celular'|'Tablet'|'Outro'} */ (match || 'Outro');
}

/**
 * @param {string} device
 * @returns {string}
 */
function rankingDeviceIcon(device) {
    return RANKING_DEVICE_ICONS[normalizeRankingDevice(device)] || RANKING_DEVICE_ICONS.Outro;
}

/**
 * Detecta o tipo de dispositivo combinando user agent, touch e tela.
 * @param {{navigator?:any, window?:any}} [environment]
 * @returns {'PC'|'Celular'|'Tablet'|'Outro'}
 */
function detectDeviceType(environment = {}) {
    const navigatorObject = environment.navigator || (typeof navigator !== 'undefined' ? navigator : null);
    const windowObject = environment.window || (typeof window !== 'undefined' ? window : null);
    if (!navigatorObject && !windowObject) return 'Outro';

    const userAgent = String(navigatorObject?.userAgent || '');
    const mobileHint = navigatorObject?.userAgentData?.mobile === true;
    const touchPoints = Number(navigatorObject?.maxTouchPoints) || 0;
    const coarsePointer = Boolean(windowObject?.matchMedia?.('(pointer: coarse)')?.matches);
    const isTouch = touchPoints > 0 || coarsePointer;
    const screenWidth = Number(windowObject?.screen?.width || windowObject?.innerWidth) || 0;

    if (/iPad|Tablet/i.test(userAgent)) return 'Tablet';
    if (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent)) return 'Tablet';
    if (/Macintosh/i.test(userAgent) && touchPoints > 1) return 'Tablet';
    if (mobileHint || /iPhone|iPod|Android|Mobile|Windows Phone/i.test(userAgent)) return 'Celular';
    if (isTouch && screenWidth >= 768) return 'Tablet';
    if (isTouch) return 'Celular';
    if (userAgent || windowObject) return 'PC';
    return 'Outro';
}

/**
 * Executa um fetch com timeout curto. Em timeout, aborta a requisição e
 * rejeita, permitindo que o chamador caia no fallback local sem travar a UI.
 * @param {string} url
 * @param {RequestInit} [options]
 * @param {number} [timeoutMs]
 * @returns {Promise<Response>}
 */
async function fetchWithTimeout(url, options = {}, timeoutMs = RANKING_REQUEST_TIMEOUT_MS) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    /** @type {ReturnType<typeof setTimeout>|undefined} */
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
            // Rejeita primeiro para que o erro observável seja o timeout,
            // e depois aborta a requisição pendente.
            reject(new Error('Tempo de resposta esgotado.'));
            if (controller) controller.abort();
        }, timeoutMs);
    });
    const request = fetch(url, controller ? { ...options, signal: controller.signal } : options);
    try {
        return await Promise.race([request, timeout]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

/**
 * @param {number} timeMs
 * @returns {string} MM:SS.mmm
 */
function formatMatchTime(timeMs) {
    const safe = Math.max(0, Math.round(Number(timeMs) || 0));
    const minutes = Math.floor(safe / 60000);
    const seconds = Math.floor((safe % 60000) / 1000);
    const millis = safe % 1000;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * @param {string} dateString ISO 8601
 * @returns {string} dd/mm/aaaa hh:mm
 */
function formatRankingDate(dateString) {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

/**
 * Normaliza para NFC e remove espaços externos.
 * @param {unknown} raw
 * @returns {string}
 */
function sanitizePlayerName(raw) {
    if (typeof raw !== 'string') return '';
    return raw.normalize('NFC').trim();
}

/**
 * @param {unknown} raw
 * @returns {{ok:boolean,name:string,error?:string}}
 */
function validatePlayerName(raw) {
    const name = sanitizePlayerName(raw);
    if (name.length < RANKING_NAME_MIN_LENGTH || name.length > RANKING_NAME_MAX_LENGTH) {
        return {
            ok: false,
            name,
            error: `O nome deve ter entre ${RANKING_NAME_MIN_LENGTH} e ${RANKING_NAME_MAX_LENGTH} caracteres.`
        };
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
 * Ordena por tempo, depois pela data mais antiga e depois pelo nome.
 * @param {{name:string,timeMs:number,date:string}} a
 * @param {{name:string,timeMs:number,date:string}} b
 * @returns {number}
 */
function compareRankingEntries(a, b) {
    if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
    const dateA = Date.parse(a.date) || 0;
    const dateB = Date.parse(b.date) || 0;
    if (dateA !== dateB) return dateA - dateB;
    return a.name.localeCompare(b.name);
}

/**
 * Chave de identidade do jogador: NFC, trim e minúsculas.
 * @param {string} name
 * @returns {string}
 */
function normalizeRankingName(name) {
    return String(name || '')
        .normalize('NFC')
        .trim()
        .toLocaleLowerCase('pt-BR');
}

/**
 * @param {{timeMs:number,date:string,id:string}} a
 * @param {{timeMs:number,date:string,id:string}} b
 * @returns {number}
 */
function compareRankingAttempts(a, b) {
    if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
    const dateA = Date.parse(a.date) || 0;
    const dateB = Date.parse(b.date) || 0;
    if (dateA !== dateB) return dateA - dateB;
    return String(a.id).localeCompare(String(b.id));
}

/**
 * Consolida uma tentativa no array por jogador, mantendo o melhor tempo e o
 * histórico completo. Muta e devolve o array.
 * @param {any[]} entries
 * @param {{name:string,timeMs:number,date?:string,id?:string,device?:string}} attempt
 * @returns {any[]}
 */
function recordRankingAttempt(entries, attempt) {
    const name = sanitizePlayerName(attempt.name);
    const timeMs = Math.max(0, Math.round(Number(attempt.timeMs) || 0));
    const date = typeof attempt.date === 'string' ? attempt.date : new Date().toISOString();
    const id = attempt.id || `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const device = normalizeRankingDevice(attempt.device);
    const record = { id, name, timeMs, formattedTime: formatMatchTime(timeMs), date, device };

    const key = normalizeRankingName(name);
    const player = entries.find((entry) => normalizeRankingName(entry.name) === key);

    if (!player) {
        entries.push({
            id,
            name,
            timeMs,
            bestTime: timeMs,
            formattedTime: record.formattedTime,
            date,
            device,
            lastPlayedAt: date,
            attempts: 1,
            history: [record]
        });
        return entries;
    }

    player.history.push(record);
    player.history.sort(compareRankingAttempts);
    player.attempts = player.history.length;
    player.lastPlayedAt = date;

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

/**
 * Reidrata registros antigos (sem history) e mescla duplicatas por jogador.
 * @param {any[]} entries
 * @returns {any[]}
 */
function consolidateRankingEntries(entries) {
    /** @type {any[]} */
    const consolidated = [];
    for (const entry of entries || []) {
        if (!entry || typeof entry.name !== 'string') continue;

        if (Array.isArray(entry.history) && entry.history.length) {
            for (const attempt of entry.history) {
                if (!attempt || typeof attempt.timeMs !== 'number' || !Number.isFinite(attempt.timeMs)) continue;
                recordRankingAttempt(consolidated, {
                    name: entry.name,
                    timeMs: attempt.timeMs,
                    date: typeof attempt.date === 'string' ? attempt.date : entry.date,
                    id: typeof attempt.id === 'string' ? attempt.id : undefined,
                    device: attempt.device || entry.device
                });
            }
        } else if (typeof entry.timeMs === 'number' && Number.isFinite(entry.timeMs)) {
            recordRankingAttempt(consolidated, {
                name: entry.name,
                timeMs: entry.timeMs,
                date: typeof entry.date === 'string' ? entry.date : undefined,
                id: typeof entry.id === 'string' ? entry.id : undefined,
                device: entry.device
            });
        }
    }
    return consolidated.sort(compareRankingEntries);
}
