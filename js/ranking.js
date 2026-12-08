/* ==========================================================================
   ESCAPE DA ESCOLA — RANKING: MODAL, API E FALLBACK LOCAL (js/ranking.js)
   Renderiza sempre via textContent; nunca injeta HTML do usuário.
   ========================================================================== */

const RANKING_LOCAL_KEY = 'schoolEscape.ranking.v1';
const RANKING_TOP_SIZE = 10;
const RANKING_MAX_ENTRIES = 1000;
const RANKING_MAX_TIME_MS = 86_400_000;

/**
 * @param {number} timeMs
 * @returns {string} MM:SS.mmm
 */
function formatRankingTime(timeMs) {
    const safe = Math.max(0, Math.round(Number(timeMs) || 0));
    const minutes = Math.floor(safe / 60000);
    const seconds = Math.floor((safe % 60000) / 1000);
    const millis = safe % 1000;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/**
 * @param {unknown} raw
 * @returns {{ok:boolean,name:string,error?:string}}
 */
function validateRankingName(raw) {
    if (typeof raw !== 'string') return { ok: false, name: '', error: 'Informe um nome.' };
    const name = raw.normalize('NFC').trim();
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

class Ranking {
    /** @param {Game} game */
    constructor(game) {
        this.game = game;
        this.mode = 'view';
        this.timeMs = 0;
        this.saved = false;
        this.serverAvailable = false;
        this.lastEntries = [];
        this.lastUpdatedAt = '';

        const byId = (id) => document.getElementById(id);
        this.el = {
            modal: byId('ranking-modal'),
            title: byId('ranking-title'),
            timeLabel: byId('ranking-time-label'),
            time: byId('ranking-time'),
            form: /** @type {HTMLFormElement|null} */ (byId('ranking-form')),
            name: /** @type {HTMLInputElement|null} */ (byId('ranking-name')),
            error: byId('ranking-error'),
            save: /** @type {HTMLButtonElement|null} */ (byId('ranking-save')),
            skip: /** @type {HTMLButtonElement|null} */ (byId('ranking-skip')),
            badge: byId('ranking-badge'),
            list: byId('ranking-list'),
            empty: byId('ranking-empty'),
            export: /** @type {HTMLButtonElement|null} */ (byId('ranking-export')),
            rankMessage: byId('ranking-rank-message')
        };

        this.bind();
    }

    bind() {
        if (this.el.form) {
            this.el.form.addEventListener('submit', (event) => {
                event.preventDefault();
                this.save();
            });
        }
        if (this.el.skip) this.el.skip.addEventListener('click', () => this.close());
        if (this.el.export) this.el.export.addEventListener('click', () => this.exportJson());
        if (this.el.modal) {
            this.el.modal.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    this.close();
                }
            });
        }
    }

    /** @param {number} timeMs */
    async openVictory(timeMs) {
        this.mode = 'victory';
        this.timeMs = Math.max(0, Math.min(Math.round(Number(timeMs) || 0), RANKING_MAX_TIME_MS));
        this.saved = false;

        if (this.el.title) this.el.title.textContent = 'RANKING DA ESCOLA';
        if (this.el.time) this.el.time.textContent = formatRankingTime(this.timeMs);
        if (this.el.timeLabel) this.el.timeLabel.classList.remove('hidden');
        if (this.el.form) this.el.form.classList.remove('hidden');
        if (this.el.error) this.el.error.textContent = '';
        if (this.el.rankMessage) this.el.rankMessage.textContent = '';
        if (this.el.name) {
            this.el.name.value = '';
            this.el.name.disabled = false;
        }
        if (this.el.save) this.el.save.disabled = false;

        this.show();
        await this.refresh();
        if (this.el.name) this.el.name.focus();
    }

    async openViewer() {
        this.mode = 'view';
        if (this.el.title) this.el.title.textContent = 'TOP 10 DA ESCOLA';
        if (this.el.timeLabel) this.el.timeLabel.classList.add('hidden');
        if (this.el.form) this.el.form.classList.add('hidden');
        if (this.el.error) this.el.error.textContent = '';
        if (this.el.rankMessage) this.el.rankMessage.textContent = '';
        this.show();
        await this.refresh();
    }

    show() {
        if (!this.el.modal) return;
        this.el.modal.classList.remove('hidden');
        this.el.modal.classList.add('active');
    }

    close() {
        if (!this.el.modal) return;
        this.el.modal.classList.add('hidden');
        this.el.modal.classList.remove('active');
    }

    /** Carrega do servidor ou do localStorage conforme disponibilidade. */
    async refresh() {
        const local = this.readLocal();
        this.serverAvailable = false;

        if (typeof fetch === 'function' && window.location && window.location.protocol !== 'file:') {
            try {
                const response = await fetch('/api/ranking', { headers: { Accept: 'application/json' } });
                if (response.ok) {
                    const data = await response.json();
                    this.serverAvailable = true;
                    this.lastEntries = Array.isArray(data.entries) ? data.entries : [];
                    this.lastUpdatedAt = typeof data.updatedAt === 'string' ? data.updatedAt : '';
                    this.render(this.lastEntries);
                    this.setBadge(false);
                    return;
                }
            } catch {
                // API indisponível: cai no ranking local.
            }
        }

        this.lastEntries = local.entries;
        this.lastUpdatedAt = local.updatedAt;
        this.render(this.lastEntries);
        this.setBadge(true);
    }

    /** @returns {{version:number,updatedAt:string,entries:any[]}} */
    readLocal() {
        try {
            const raw = localStorage.getItem(RANKING_LOCAL_KEY);
            if (!raw) return { version: 1, updatedAt: '', entries: [] };
            const data = JSON.parse(raw);
            if (!data || !Array.isArray(data.entries)) return { version: 1, updatedAt: '', entries: [] };
            const entries = data.entries.filter((entry) =>
                entry && typeof entry.name === 'string' &&
                typeof entry.timeMs === 'number' && Number.isFinite(entry.timeMs) &&
                typeof entry.date === 'string'
            );
            return {
                version: 1,
                updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
                entries: entries.sort(compareRankingEntries).slice(0, RANKING_MAX_ENTRIES)
            };
        } catch {
            return { version: 1, updatedAt: '', entries: [] };
        }
    }

    /** @param {{version:number,updatedAt:string,entries:any[]}} envelope */
    writeLocal(envelope) {
        try {
            localStorage.setItem(RANKING_LOCAL_KEY, JSON.stringify(envelope));
            return true;
        } catch {
            return false;
        }
    }

    /** @returns {string} */
    newEntryId() {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return crypto.randomUUID();
        }
        return `local-${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    }

    async save() {
        if (this.saved) return;

        const check = validateRankingName(this.el.name ? this.el.name.value : '');
        if (!check.ok) {
            if (this.el.error) this.el.error.textContent = check.error || 'Nome inválido.';
            return;
        }
        if (this.el.error) this.el.error.textContent = '';
        if (this.el.save) this.el.save.disabled = true;

        if (this.serverAvailable) {
            try {
                const response = await fetch('/api/ranking', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify({ name: check.name, timeMs: this.timeMs })
                });
                if (response.ok) {
                    const data = await response.json();
                    this.saved = true;
                    this.lastEntries = Array.isArray(data.entries) ? data.entries : this.lastEntries;
                    this.render(this.lastEntries);
                    this.afterSave(typeof data.rank === 'number' ? data.rank : 0, false);
                    return;
                }
                const error = await response.json().catch(() => ({}));
                if (this.el.error) this.el.error.textContent = error.error || 'Não foi possível salvar no servidor.';
                if (this.el.save) this.el.save.disabled = false;
                return;
            } catch {
                // Falha de rede no meio do caminho: salva localmente.
                this.serverAvailable = false;
                this.setBadge(true);
            }
        }

        const local = this.readLocal();
        const entry = {
            id: this.newEntryId(),
            name: check.name,
            timeMs: this.timeMs,
            formattedTime: formatRankingTime(this.timeMs),
            date: new Date().toISOString()
        };
        const entries = [...local.entries, entry].sort(compareRankingEntries).slice(0, RANKING_MAX_ENTRIES);
        const saved = this.writeLocal({ version: 1, updatedAt: new Date().toISOString(), entries });
        if (!saved) {
            if (this.el.error) this.el.error.textContent = 'Não foi possível salvar o ranking local.';
            if (this.el.save) this.el.save.disabled = false;
            return;
        }

        this.saved = true;
        this.lastEntries = entries.slice(0, RANKING_TOP_SIZE);
        const rank = entries.findIndex((item) => item.id === entry.id) + 1;
        this.render(this.lastEntries);
        this.afterSave(rank, true);
    }

    /**
     * @param {number} rank
     * @param {boolean} local
     */
    afterSave(rank, local) {
        if (this.el.form) this.el.form.classList.add('hidden');
        if (this.el.rankMessage) {
            const position = rank > 0 ? `${rank}º lugar` : 'salvo';
            this.el.rankMessage.textContent = local
                ? `Salvo no ranking local: ${position}.`
                : `Salvo no ranking: ${position}.`;
        }
        this.setBadge(local);
    }

    /** @param {boolean} visible */
    setBadge(visible) {
        if (!this.el.badge) return;
        this.el.badge.classList.toggle('hidden', !visible);
    }

    /** @param {any[]} entries */
    render(entries) {
        if (!this.el.list) return;
        while (this.el.list.firstChild) this.el.list.removeChild(this.el.list.firstChild);

        const top = [...entries].sort(compareRankingEntries).slice(0, RANKING_TOP_SIZE);
        for (let index = 0; index < top.length; index++) {
            const entry = top[index];
            const item = document.createElement('li');
            item.className = 'ranking-item';

            const position = document.createElement('span');
            position.className = 'ranking-position';
            position.textContent = `${index + 1}.`;

            const name = document.createElement('span');
            name.className = 'ranking-name';
            name.textContent = String(entry.name);

            const time = document.createElement('span');
            time.className = 'ranking-time';
            time.textContent = formatRankingTime(Number(entry.timeMs));

            item.appendChild(position);
            item.appendChild(name);
            item.appendChild(time);
            this.el.list.appendChild(item);
        }

        if (this.el.empty) this.el.empty.classList.toggle('hidden', top.length > 0);
    }

    /** Baixa o ranking atual como ranking.json. */
    exportJson() {
        const envelope = {
            version: 1,
            updatedAt: this.lastUpdatedAt || new Date().toISOString(),
            entries: this.lastEntries
        };
        const blob = new Blob([`${JSON.stringify(envelope, null, 2)}\n`], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'ranking.json';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
    }
}
