/* ==========================================================================
   ESCAPE DA ESCOLA — SERVIÇO DE INTRO (src/services/introService.js)
   Exibe a intro 2D da On11zeStudios na abertura do jogo, com skip acessível,
   fallbacks de autoplay/erro e watchdog para nunca travar a tela inicial.
   ========================================================================== */

(function (root) {
    'use strict';

    const STORAGE_KEY = 'schoolscape_intro_seen_v1';
    const FADE_MS = 400;
    const MIN_WATCHDOG_MS = 12000;
    const WATCHDOG_MARGIN_MS = 2000;

    /**
     * @param {string} message
     * @param {unknown} [detail]
     */
    function warn(message, detail) {
        if (typeof console === 'undefined' || typeof console.warn !== 'function') return;
        try {
            if (detail === undefined) console.warn(`[Intro On11ze] ${message}`);
            else console.warn(`[Intro On11ze] ${message}`, detail);
        } catch {
            // Logs de diagnóstico nunca devem interromper a intro.
        }
    }

    /**
     * @param {Storage|null|undefined} storage
     * @param {string} [search]
     * @returns {boolean}
     */
    function shouldPlayIntro(storage, search = '') {
        const query = String(search || '');
        if (/[?&]intro=0(?:&|$)/.test(query)) return false;
        if (/[?&]intro=1(?:&|$)/.test(query)) return true;
        if (!storage) return true;
        try {
            return storage.getItem(STORAGE_KEY) !== '1';
        } catch {
            return true;
        }
    }

    /** @returns {Storage|null} */
    function getSessionStorage() {
        try {
            return typeof root.sessionStorage !== 'undefined' ? root.sessionStorage : null;
        } catch {
            return null;
        }
    }

    /** @returns {string} */
    function getSearch() {
        try {
            return root.location && typeof root.location.search === 'string' ? root.location.search : '';
        } catch {
            return '';
        }
    }

    /** @returns {boolean} */
    function prefersReducedMotion() {
        try {
            return (
                typeof root.matchMedia === 'function' &&
                root.matchMedia('(prefers-reduced-motion: reduce)').matches === true
            );
        } catch {
            return false;
        }
    }

    /**
     * @param {number} duration
     * @returns {number}
     */
    function getWatchdogDelay(duration) {
        const numeric = Number(duration);
        const mediaDelay = Number.isFinite(numeric) && numeric > 0 ? numeric * 1000 + WATCHDOG_MARGIN_MS : 0;
        return Math.max(MIN_WATCHDOG_MS, mediaDelay);
    }

    /**
     * @typedef {Object} IntroOptions
     * @property {() => void} [onComplete]
     * @property {Storage|null} [storage]
     * @property {string} [search]
     * @property {boolean} [reducedMotion]
     * @property {Document} [document]
     * @property {Window} [window]
     * @property {HTMLElement} [overlay]
     * @property {HTMLVideoElement} [video]
     * @property {HTMLButtonElement} [skipButton]
     * @property {HTMLElement} [gameContainer]
     * @property {HTMLButtonElement} [startButton]
     * @property {(handler: () => void, delay: number) => unknown} [setTimeout]
     * @property {(id: any) => void} [clearTimeout]
     */

    /**
     * Exibe a intro quando aplicável. Sempre chama onComplete exatamente uma vez.
     * @param {IntroOptions} [options]
     * @returns {{finishIntro: () => void}|null}
     */
    function maybePlay(options = {}) {
        const onComplete = typeof options.onComplete === 'function' ? options.onComplete : () => {};
        const storage = options.storage !== undefined ? options.storage : getSessionStorage();
        const search = options.search !== undefined ? options.search : getSearch();
        const reducedMotion = options.reducedMotion !== undefined ? options.reducedMotion : prefersReducedMotion();

        if (!shouldPlayIntro(storage, search)) {
            if (/[?&]intro=0(?:&|$)/.test(String(search || ''))) {
                warn('Intro desativada por ?intro=0; indo para o menu.');
            } else {
                warn('Intro já exibida nesta sessão (schoolscape_intro_seen_v1); indo para o menu.');
            }
            onComplete();
            return null;
        }
        if (reducedMotion) {
            warn('prefers-reduced-motion ativo: intro será exibida sem fade-out.');
        }

        const doc = options.document || (typeof document !== 'undefined' ? document : null);
        const win = options.window || (typeof window !== 'undefined' ? window : root);
        const overlay =
            options.overlay || (doc ? /** @type {HTMLElement|null} */ (doc.getElementById('intro-overlay')) : null);
        const video =
            options.video || (doc ? /** @type {HTMLVideoElement|null} */ (doc.getElementById('intro-video')) : null);
        const skipButton =
            options.skipButton ||
            (doc ? /** @type {HTMLButtonElement|null} */ (doc.getElementById('intro-skip-btn')) : null);
        const gameContainer =
            options.gameContainer ||
            (doc ? /** @type {HTMLElement|null} */ (doc.getElementById('game-container')) : null);
        const startButton =
            options.startButton ||
            (doc ? /** @type {HTMLButtonElement|null} */ (doc.getElementById('start-game-btn')) : null);

        if (!overlay || !video) {
            warn('Overlay (#intro-overlay) ou vídeo (#intro-video) não encontrado; indo para o menu.');
            onComplete();
            return null;
        }
        if (!video.dataset || !video.dataset.src) {
            warn('Vídeo da intro sem data-src; indo para o menu.');
            onComplete();
            return null;
        }

        const schedule =
            typeof options.setTimeout === 'function' ? options.setTimeout : (fn, delay) => setTimeout(fn, delay);
        const cancel = typeof options.clearTimeout === 'function' ? options.clearTimeout : (id) => clearTimeout(id);

        let finishing = false;
        let completed = false;
        /** @type {any} */
        let watchdogId = null;
        /** @type {any} */
        let fadeId = null;
        /** @type {((event: Event) => void)|null} */
        let transitionHandler = null;

        /** @param {any} id */
        function clearTimer(id) {
            if (id !== null && id !== undefined) cancel(id);
        }

        function markSeen() {
            if (!storage) return;
            try {
                storage.setItem(STORAGE_KEY, '1');
            } catch {
                // sessionStorage pode estar indisponível (modo privado/sandbox).
            }
        }

        function scheduleWatchdog() {
            clearTimer(watchdogId);
            watchdogId = schedule(
                () => {
                    warn('Watchdog da intro disparado; indo para o menu.');
                    finishIntro();
                },
                getWatchdogDelay(Number(video.duration))
            );
        }

        function finalize() {
            if (completed) return;
            completed = true;
            clearTimer(fadeId);
            fadeId = null;
            if (transitionHandler) {
                overlay.removeEventListener('transitionend', transitionHandler);
                transitionHandler = null;
            }

            overlay.classList.add('hidden');
            overlay.classList.remove('flex');
            if (typeof video.pause === 'function') video.pause();
            if (typeof video.removeAttribute === 'function') video.removeAttribute('src');
            if (typeof video.load === 'function') video.load();

            if (gameContainer) {
                gameContainer.inert = false;
                if (typeof gameContainer.removeAttribute === 'function') {
                    gameContainer.removeAttribute('inert');
                    gameContainer.removeAttribute('aria-hidden');
                }
            }
            if (startButton && typeof startButton.focus === 'function') {
                try {
                    startButton.focus();
                } catch {
                    // Foco é apenas um refinamento de acessibilidade.
                }
            }
            onComplete();
        }

        function finishIntro() {
            if (finishing || completed) return;
            finishing = true;
            markSeen();
            clearTimer(watchdogId);
            watchdogId = null;

            if (win && typeof win.removeEventListener === 'function') {
                win.removeEventListener('keydown', handleKeyDown, true);
            }
            if (skipButton && typeof skipButton.removeEventListener === 'function') {
                skipButton.removeEventListener('click', handleSkipClick);
            }
            if (typeof video.removeEventListener === 'function') {
                video.removeEventListener('ended', finishIntro);
                video.removeEventListener('error', handleVideoError);
                video.removeEventListener('abort', handleVideoAbort);
                video.removeEventListener('loadedmetadata', scheduleWatchdog);
            }
            if (typeof video.pause === 'function') video.pause();

            if (reducedMotion) {
                finalize();
                return;
            }

            transitionHandler = (event) => {
                if (event && event.target && event.target !== overlay) return;
                finalize();
            };
            overlay.addEventListener('transitionend', transitionHandler);
            overlay.classList.remove('opacity-100');
            overlay.classList.add('opacity-0');
            fadeId = schedule(() => finalize(), FADE_MS);
        }

        /** @param {KeyboardEvent} event */
        function handleKeyDown(event) {
            const key = event.key;
            const code = event.code;
            const isSkip =
                code === 'Escape' ||
                code === 'Space' ||
                code === 'Enter' ||
                key === 'Escape' ||
                key === ' ' ||
                key === 'Spacebar' ||
                key === 'Enter';
            if (!isSkip) return;
            if (typeof event.preventDefault === 'function') event.preventDefault();
            if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
            warn(`Intro pulada pelo teclado (${key || code}).`);
            finishIntro();
        }

        /** @param {Event} [event] */
        function handleSkipClick(event) {
            if (event && typeof event.preventDefault === 'function') event.preventDefault();
            warn('Intro pulada pelo botão Pular intro.');
            finishIntro();
        }

        function handleVideoError() {
            const mediaError = video.error;
            warn(
                'Erro no vídeo da intro; indo para o menu.',
                mediaError ? `code=${mediaError.code}${mediaError.message ? ` (${mediaError.message})` : ''}` : ''
            );
            finishIntro();
        }

        function handleVideoAbort() {
            warn('Carregamento do vídeo da intro abortado; indo para o menu.');
            finishIntro();
        }

        overlay.classList.remove('hidden');
        overlay.classList.add('flex');
        overlay.classList.remove('opacity-0');
        overlay.classList.add('opacity-100');

        if (gameContainer) {
            gameContainer.inert = true;
            if (typeof gameContainer.setAttribute === 'function') {
                gameContainer.setAttribute('inert', '');
                gameContainer.setAttribute('aria-hidden', 'true');
            }
        }

        video.muted = true;
        video.defaultMuted = true;

        // Handlers sempre registrados antes de play() para não perder ended/error.
        if (typeof video.addEventListener === 'function') {
            video.addEventListener('ended', finishIntro);
            video.addEventListener('error', handleVideoError);
            video.addEventListener('abort', handleVideoAbort);
            video.addEventListener('loadedmetadata', scheduleWatchdog);
        }
        if (skipButton && typeof skipButton.addEventListener === 'function') {
            skipButton.addEventListener('click', handleSkipClick);
        }
        if (win && typeof win.addEventListener === 'function') {
            win.addEventListener('keydown', handleKeyDown, true);
        }
        if (skipButton && typeof skipButton.focus === 'function') {
            try {
                skipButton.focus();
            } catch {
                // Foco é apenas um refinamento de acessibilidade.
            }
        }

        // Lazy-load: o MP4 só é baixado quando a intro realmente vai ser exibida.
        video.src = video.dataset.src;
        scheduleWatchdog();

        try {
            const playResult = video.play();
            if (playResult && typeof playResult.then === 'function') {
                playResult.then(undefined, (error) => {
                    warn(
                        'video.play() rejeitado; indo para o menu.',
                        error && error.name ? `${error.name}: ${error.message}` : String(error)
                    );
                    finishIntro();
                });
            }
        } catch (error) {
            warn('video.play() lançou exceção; indo para o menu.', String(error));
            finishIntro();
        }

        return { finishIntro };
    }

    const IntroService = {
        STORAGE_KEY,
        shouldPlayIntro,
        maybePlay
    };

    root.IntroService = IntroService;
})(typeof window !== 'undefined' ? window : globalThis);
