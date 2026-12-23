/* ==========================================================================
   ESCAPE DA ESCOLA — SERVIÇO DE RANKING (src/services/rankingService.js)
   Modal, API /api/ranking, fallback localStorage e exportação JSON.
   Todo texto do jogador é renderizado via textContent.
   ========================================================================== */

const RANKING_LOCAL_STORAGE_KEY = 'schoolEscape.ranking.v1';

class RankingService {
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
        this.element = {
            modal: byId('ranking-modal'),
            title: byId('ranking-title'),
            timeLabel: byId('ranking-time-label'),
            time: byId('ranking-time'),
            form: /** @type {HTMLFormElement|null} */ (byId('ranking-modal-form')),
            name: /** @type {HTMLInputElement|null} */ (byId('ranking-player-name')),
            error: byId('ranking-error-message'),
            submit: /** @type {HTMLButtonElement|null} */ (byId('ranking-submit-btn')),
            skip: /** @type {HTMLButtonElement|null} */ (byId('ranking-skip-btn')),
            badge: byId('ranking-badge'),
            tableBody: byId('ranking-table-body'),
            empty: byId('ranking-empty'),
            exportButton: /** @type {HTMLButtonElement|null} */ (byId('ranking-export-btn')),
            rankMessage: byId('ranking-rank-message'),
            historyModal: byId('ranking-history-modal'),
            historyTitle: byId('ranking-history-title'),
            historyCount: byId('ranking-history-count'),
            historyList: byId('ranking-history-list'),
            historyClose: /** @type {HTMLButtonElement|null} */ (byId('ranking-history-close')),
            menuButton: /** @type {HTMLButtonElement|null} */ (byId('ranking-menu-btn')),
            playAgainButton: /** @type {HTMLButtonElement|null} */ (byId('ranking-play-again-btn')),
            deviceSelector: byId('ranking-device-selector'),
            deviceButtons: [
                { device: 'PC', element: /** @type {HTMLButtonElement|null} */ (byId('ranking-device-pc')) },
                { device: 'Celular', element: /** @type {HTMLButtonElement|null} */ (byId('ranking-device-phone')) },
                { device: 'Tablet', element: /** @type {HTMLButtonElement|null} */ (byId('ranking-device-tablet')) },
                { device: 'Outro', element: /** @type {HTMLButtonElement|null} */ (byId('ranking-device-other')) }
            ]
        };
        this.selectedDevice = 'Outro';

        this.bind();
    }

    bind() {
        if (this.element.form) {
            this.element.form.addEventListener('submit', (event) => {
                event.preventDefault();
                this.save();
            });
        }
        if (this.element.skip) this.element.skip.addEventListener('click', () => this.close());
        if (this.element.exportButton) this.element.exportButton.addEventListener('click', () => this.exportJson());
        if (this.element.historyClose) this.element.historyClose.addEventListener('click', () => this.closeHistory());
        for (const option of this.element.deviceButtons) {
            if (option.element) {
                option.element.addEventListener('click', () => {
                    this.selectedDevice = option.device;
                    this.updateDeviceSelection();
                });
            }
        }
        if (this.element.menuButton) this.element.menuButton.addEventListener('click', () => this.goToMainMenu());
        if (this.element.playAgainButton)
            this.element.playAgainButton.addEventListener('click', () => this.playAgain());

        const handleEscape = (event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            if (this.isHistoryOpen()) {
                this.closeHistory();
                return;
            }
            this.close();
        };
        if (this.element.modal) this.element.modal.addEventListener('keydown', handleEscape);
        if (this.element.historyModal) this.element.historyModal.addEventListener('keydown', handleEscape);
    }

    isHistoryOpen() {
        return Boolean(this.element.historyModal && this.element.historyModal.classList.contains('flex'));
    }

    /** Fecha o ranking e volta ao menu principal. */
    goToMainMenu() {
        this.closeHistory();
        this.close();
        if (this.game) this.game.showStartScreen();
    }

    /** Fecha o ranking e inicia uma nova partida imediatamente. */
    playAgain() {
        this.closeHistory();
        this.close();
        if (this.game) this.game.startGame();
    }

    /** @param {any} playerEntry */
    openHistory(playerEntry) {
        const modal = this.element.historyModal;
        if (!modal) return;

        const history =
            Array.isArray(playerEntry.history) && playerEntry.history.length
                ? [...playerEntry.history].sort(compareRankingAttempts)
                : [
                      {
                          timeMs: playerEntry.timeMs,
                          formattedTime: formatMatchTime(playerEntry.timeMs),
                          date: playerEntry.date
                      }
                  ];

        if (this.element.historyTitle) this.element.historyTitle.textContent = String(playerEntry.name);
        if (this.element.historyCount) {
            this.element.historyCount.textContent = `${history.length} fuga${history.length === 1 ? '' : 's'} registrada${history.length === 1 ? '' : 's'}`;
        }

        const list = this.element.historyList;
        if (list) {
            while (list.firstChild) list.removeChild(list.firstChild);
            history.forEach((attempt, index) => {
                const item = document.createElement('li');
                item.className =
                    'flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-slate-950/60 px-3 py-1.5 text-sm';

                const position = document.createElement('span');
                position.className = index === 0 ? 'text-base' : 'text-xs font-bold text-slate-500';
                position.textContent = index === 0 ? '🥇' : `${index + 1}º`;

                const time = document.createElement('span');
                time.className = 'font-heading font-bold text-amber-400';
                time.textContent = formatMatchTime(Number(attempt.timeMs));

                const device = document.createElement('span');
                device.className =
                    'rounded-full border border-white/10 bg-slate-800 px-2 py-0.5 text-[0.65rem] font-semibold text-slate-300';
                const deviceName =
                    typeof normalizeRankingDevice === 'function' ? normalizeRankingDevice(attempt.device) : 'Outro';
                const deviceIcon = typeof rankingDeviceIcon === 'function' ? rankingDeviceIcon(deviceName) : '🎮';
                device.textContent = `${deviceIcon} ${deviceName}`;

                const date = document.createElement('span');
                date.className = 'ml-auto text-xs text-slate-400';
                date.textContent = formatRankingDate(attempt.date);

                item.appendChild(position);
                item.appendChild(time);
                item.appendChild(device);
                item.appendChild(date);
                list.appendChild(item);
            });
        }

        modal.classList.remove('hidden');
        modal.classList.add('flex');
        if (this.element.historyClose) this.element.historyClose.focus();
    }

    closeHistory() {
        if (!this.element.historyModal) return;
        this.element.historyModal.classList.add('hidden');
        this.element.historyModal.classList.remove('flex');
    }

    updateDeviceSelection() {
        for (const option of this.element.deviceButtons) {
            if (!option.element) continue;
            const active = option.device === this.selectedDevice;
            option.element.classList.toggle('bg-indigo-500', active);
            option.element.classList.toggle('border-indigo-400', active);
            option.element.classList.toggle('text-white', active);
            option.element.classList.toggle('bg-slate-800', !active);
            option.element.classList.toggle('text-slate-300', !active);
        }
    }

    /** @param {number} timeMs */
    async openVictory(timeMs) {
        this.mode = 'victory';
        this.timeMs = Math.max(0, Math.min(Math.round(Number(timeMs) || 0), RANKING_MAX_TIME_MS));
        this.saved = false;
        this.closeHistory();
        this.selectedDevice = typeof detectDeviceType === 'function' ? detectDeviceType() : 'Outro';
        this.updateDeviceSelection();

        if (this.element.title) this.element.title.textContent = 'RANKING DA ESCOLA';
        if (this.element.time) this.element.time.textContent = formatMatchTime(this.timeMs);
        if (this.element.timeLabel) this.element.timeLabel.classList.remove('hidden');
        if (this.element.form) this.element.form.classList.remove('hidden');
        if (this.element.error) this.element.error.textContent = '';
        if (this.element.rankMessage) this.element.rankMessage.textContent = '';
        if (this.element.name) {
            this.element.name.value = '';
            this.element.name.disabled = false;
        }
        if (this.element.submit) this.element.submit.disabled = false;

        this.show();
        await this.refresh();
        if (this.element.name) this.element.name.focus();
    }

    async openViewer() {
        this.mode = 'view';
        this.closeHistory();
        if (this.element.title) this.element.title.textContent = 'TOP 10 DA ESCOLA';
        if (this.element.timeLabel) this.element.timeLabel.classList.add('hidden');
        if (this.element.form) this.element.form.classList.add('hidden');
        if (this.element.error) this.element.error.textContent = '';
        if (this.element.rankMessage) this.element.rankMessage.textContent = '';
        this.show();
        await this.refresh();
    }

    show() {
        if (!this.element.modal) return;
        this.element.modal.classList.remove('hidden');
        this.element.modal.classList.add('flex');
    }

    close() {
        if (!this.element.modal) return;
        this.element.modal.classList.add('hidden');
        this.element.modal.classList.remove('flex');
    }

    /** Carrega do servidor ou do localStorage conforme disponibilidade. */
    async refresh() {
        const local = this.readLocal();
        this.serverAvailable = false;

        if (typeof fetch === 'function' && window.location && window.location.protocol !== 'file:') {
            try {
                const response = await fetchWithTimeout('/api/ranking', { headers: { Accept: 'application/json' } });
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
            const raw = localStorage.getItem(RANKING_LOCAL_STORAGE_KEY);
            if (!raw) return { version: 1, updatedAt: '', entries: [] };
            const data = JSON.parse(raw);
            if (!data || !Array.isArray(data.entries)) return { version: 1, updatedAt: '', entries: [] };
            // Reidrata registros antigos e consolida duplicatas por jogador.
            const entries = consolidateRankingEntries(data.entries);
            return {
                version: 1,
                updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
                entries: entries.slice(0, RANKING_MAX_ENTRIES)
            };
        } catch {
            return { version: 1, updatedAt: '', entries: [] };
        }
    }

    /** @param {{version:number,updatedAt:string,entries:any[]}} envelope */
    writeLocal(envelope) {
        try {
            localStorage.setItem(RANKING_LOCAL_STORAGE_KEY, JSON.stringify(envelope));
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

        const check = validatePlayerName(this.element.name ? this.element.name.value : '');
        if (!check.ok) {
            if (this.element.error) this.element.error.textContent = check.error || 'Nome inválido.';
            return;
        }
        if (this.element.error) this.element.error.textContent = '';
        if (this.element.submit) this.element.submit.disabled = true;

        if (this.serverAvailable) {
            try {
                const response = await fetchWithTimeout('/api/ranking', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                    body: JSON.stringify({ name: check.name, timeMs: this.timeMs, device: this.selectedDevice })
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
                if (this.element.error)
                    this.element.error.textContent = error.error || 'Não foi possível salvar no servidor.';
                if (this.element.submit) this.element.submit.disabled = false;
                return;
            } catch {
                // Falha de rede no meio do caminho: salva localmente.
                this.serverAvailable = false;
                this.setBadge(true);
            }
        }

        const local = this.readLocal();
        const attempt = {
            id: this.newEntryId(),
            name: check.name,
            timeMs: this.timeMs,
            date: new Date().toISOString(),
            device: this.selectedDevice
        };
        const entries = recordRankingAttempt([...local.entries], attempt)
            .sort(compareRankingEntries)
            .slice(0, RANKING_MAX_ENTRIES);
        const saved = this.writeLocal({ version: 1, updatedAt: new Date().toISOString(), entries });
        if (!saved) {
            if (this.element.error) this.element.error.textContent = 'Não foi possível salvar o ranking local.';
            if (this.element.submit) this.element.submit.disabled = false;
            return;
        }

        this.saved = true;
        this.lastEntries = entries.slice(0, RANKING_TOP_SIZE);
        const playerKey = normalizeRankingName(check.name);
        const rank = entries.findIndex((item) => normalizeRankingName(item.name) === playerKey) + 1;
        this.render(this.lastEntries);
        this.afterSave(rank, true);
    }

    /**
     * @param {number} rank
     * @param {boolean} local
     */
    afterSave(rank, local) {
        if (this.element.form) this.element.form.classList.add('hidden');
        if (this.element.rankMessage) {
            const position = rank > 0 ? `${rank}º lugar` : 'salvo';
            this.element.rankMessage.textContent = local
                ? `Salvo no ranking local: ${position}.`
                : `Salvo no ranking: ${position}.`;
        }
        this.setBadge(local);
    }

    /** @param {boolean} visible */
    setBadge(visible) {
        if (!this.element.badge) return;
        this.element.badge.classList.toggle('hidden', !visible);
    }

    /** @param {any[]} entries */
    render(entries) {
        if (!this.element.tableBody) return;
        while (this.element.tableBody.firstChild) this.element.tableBody.removeChild(this.element.tableBody.firstChild);

        const top = [...entries].sort(compareRankingEntries).slice(0, RANKING_TOP_SIZE);
        for (let index = 0; index < top.length; index++) {
            const entry = top[index];
            const item = document.createElement('li');
            item.className = [
                'grid grid-cols-[2.2rem_1fr_auto] items-center gap-2.5 rounded-xl border px-3 py-2 text-left',
                index === 0 ? 'border-amber-400/60 bg-amber-400/10' : 'border-white/10 bg-slate-950/60'
            ].join(' ');

            const position = document.createElement('span');
            position.className = 'font-heading font-extrabold text-amber-400';
            position.textContent = `${index + 1}.`;

            const name = document.createElement('button');
            name.type = 'button';
            name.className =
                'min-w-0 truncate text-left font-semibold text-indigo-300 underline-offset-2 transition hover:text-indigo-200 hover:underline';
            name.textContent = String(entry.name);
            name.addEventListener('click', () => this.openHistory(entry));

            const time = document.createElement('span');
            time.className = 'font-heading font-bold tabular-nums text-slate-400';
            time.textContent = formatMatchTime(Number(entry.timeMs));

            item.appendChild(position);
            item.appendChild(name);
            item.appendChild(time);
            this.element.tableBody.appendChild(item);
        }

        if (this.element.empty) this.element.empty.classList.toggle('hidden', top.length > 0);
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
