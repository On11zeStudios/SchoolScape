/* ==========================================================================
   ESCAPE DA ESCOLA — ÁUDIO PROCEDURAL (src/services/audioService.js)
   Sons sintetizados com Web Audio API; nenhum asset externo.
   ========================================================================== */

class AudioEngine {
    constructor() {
        /** @type {AudioContext|null} */
        this.context = null;
        this.enabled = true;
    }

    init() {
        if (!this.context) {
            const AudioCtor = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
            if (AudioCtor) this.context = new AudioCtor();
        }
        if (this.context && this.context.state === 'suspended') {
            this.context.resume();
        }
    }

    /**
     * @param {OscillatorType} type
     * @param {number} startFrequency
     * @param {number} endFrequency
     * @param {number} duration
     * @param {number} volume
     */
    playTone(type, startFrequency, endFrequency, duration, volume = 0.2) {
        if (!this.enabled || !this.context) return;
        const now = this.context.currentTime;
        const oscillator = this.context.createOscillator();
        const gain = this.context.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(startFrequency, now);
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + duration);
        oscillator.connect(gain);
        gain.connect(this.context.destination);
        oscillator.start();
        oscillator.stop(now + duration);
    }

    playKeySound() {
        this.playTone('triangle', 587.33, 880, 0.2, 0.2);
    }

    playFruitSound() {
        if (!this.enabled || !this.context) return;
        const now = this.context.currentTime;
        const frequencies = [330, 440, 554, 659, 880];
        frequencies.forEach((frequency, index) => {
            const oscillator = this.context.createOscillator();
            const gain = this.context.createGain();
            const start = now + index * 0.05;
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(frequency, start);
            gain.gain.setValueAtTime(0.15, start);
            gain.gain.exponentialRampToValueAtTime(0.01, start + 0.1);
            oscillator.connect(gain);
            gain.connect(this.context.destination);
            oscillator.start(start);
            oscillator.stop(start + 0.1);
        });
    }

    playDoorUnlockSound() {
        this.playTone('sawtooth', 150, 300, 0.2, 0.25);
    }

    playAlertSound() {
        this.playTone('sawtooth', 800, 400, 0.3, 0.2);
    }

    playGameOverSound() {
        this.playTone('sawtooth', 300, 80, 0.6, 0.3);
    }

    playVictorySound() {
        if (!this.enabled || !this.context) return;
        const now = this.context.currentTime;
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((frequency, index) => {
            const oscillator = this.context.createOscillator();
            const gain = this.context.createGain();
            const start = now + index * 0.12;
            oscillator.type = 'triangle';
            oscillator.frequency.setValueAtTime(frequency, start);
            gain.gain.setValueAtTime(0.25, start);
            gain.gain.exponentialRampToValueAtTime(0.01, start + 0.4);
            oscillator.connect(gain);
            gain.connect(this.context.destination);
            oscillator.start(start);
            oscillator.stop(start + 0.4);
        });
    }
}
