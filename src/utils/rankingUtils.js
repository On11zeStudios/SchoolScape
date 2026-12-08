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
        return { ok: false, name, error: `O nome deve ter entre ${RANKING_NAME_MIN_LENGTH} e ${RANKING_NAME_MAX_LENGTH} caracteres.` };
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
