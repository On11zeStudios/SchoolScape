/* ==========================================================================
   ESCAPE DA ESCOLA — PONTO DE ENTRADA PRINCIPAL (src/main.js)
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    const bootGame = () => {
        const game = new Game();
        game.init();
    };

    const introService = /** @type {any} */ (window).IntroService;
    if (introService && typeof introService.maybePlay === 'function') {
        introService.maybePlay({ onComplete: bootGame });
    } else {
        bootGame();
    }
});
