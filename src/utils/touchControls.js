/* ==========================================================================
   ESCAPE DA ESCOLA — CONTROLES TOUCH (src/utils/touchControls.js)
   Joystick virtual analógico baseado em Pointer Events.
   ========================================================================== */

const JOYSTICK_DEADZONE = 0.15;
const JOYSTICK_MAX_RADIUS = 48;

/**
 * Converte o deslocamento do ponteiro em um vetor normalizado com deadzone.
 * A magnitude é reescalada para que a borda da deadzone seja 0 e o raio
 * máximo seja 1, preservando a direção para movimento em 360°.
 * @param {number} deltaX
 * @param {number} deltaY
 * @param {number} [maxRadius]
 * @param {number} [deadzone]
 * @returns {{x:number,y:number}}
 */
function computeJoystickVector(deltaX, deltaY, maxRadius = JOYSTICK_MAX_RADIUS, deadzone = JOYSTICK_DEADZONE) {
    const distance = Math.hypot(deltaX, deltaY);
    if (distance === 0 || maxRadius <= 0) return { x: 0, y: 0 };

    const normalizedDistance = Math.min(distance / maxRadius, 1);
    if (normalizedDistance <= deadzone) return { x: 0, y: 0 };

    const magnitude = (normalizedDistance - deadzone) / (1 - deadzone);
    return {
        x: (deltaX / distance) * magnitude,
        y: (deltaY / distance) * magnitude
    };
}

class TouchJoystick {
    /**
     * @param {{baseElement?:HTMLElement|null, knobElement?:HTMLElement|null, maxRadius?:number, deadzone?:number}} [options]
     */
    constructor(options = {}) {
        this.baseElement = options.baseElement || null;
        this.knobElement = options.knobElement || null;
        this.maxRadius = options.maxRadius || JOYSTICK_MAX_RADIUS;
        this.deadzone = options.deadzone === undefined ? JOYSTICK_DEADZONE : options.deadzone;

        /** @type {number|null} Ponteiro ativo; ignora os demais (multitouch). */
        this.pointerId = null;
        this.originX = 0;
        this.originY = 0;
        /** @type {{x:number,y:number}} */
        this.vector = { x: 0, y: 0 };
        this.enabled = false;

        this.bind();
    }

    get isActive() {
        return this.pointerId !== null;
    }

    /** @param {boolean} enabled */
    setEnabled(enabled) {
        this.enabled = Boolean(enabled);
        if (!this.enabled) this.reset();
        if (this.baseElement) {
            this.baseElement.classList.toggle('hidden', !this.enabled);
            this.baseElement.classList.toggle('flex', this.enabled);
        }
    }

    bind() {
        if (!this.baseElement) return;
        this.baseElement.addEventListener('pointerdown', (event) => this.handlePointerDown(event));
        window.addEventListener('pointermove', (event) => this.handlePointerMove(event));
        window.addEventListener('pointerup', (event) => this.handlePointerEnd(event));
        window.addEventListener('pointercancel', (event) => this.handlePointerEnd(event));
    }

    /** @param {PointerEvent} event */
    handlePointerDown(event) {
        if (!this.enabled || this.pointerId !== null) return;
        if (event.pointerType === 'mouse') return;

        this.pointerId = event.pointerId;
        if (this.baseElement) {
            const rect = this.baseElement.getBoundingClientRect();
            this.originX = rect.left + rect.width / 2;
            this.originY = rect.top + rect.height / 2;
            if (this.baseElement.setPointerCapture) {
                this.baseElement.setPointerCapture(event.pointerId);
            }
        }
        this.updateFromEvent(event);
    }

    /** @param {PointerEvent} event */
    handlePointerMove(event) {
        if (event.pointerId !== this.pointerId) return;
        this.updateFromEvent(event);
    }

    /** @param {PointerEvent} event */
    handlePointerEnd(event) {
        if (event.pointerId !== this.pointerId) return;
        this.reset();
    }

    /** @param {PointerEvent} event */
    updateFromEvent(event) {
        const deltaX = event.clientX - this.originX;
        const deltaY = event.clientY - this.originY;
        this.vector = computeJoystickVector(deltaX, deltaY, this.maxRadius, this.deadzone);

        if (this.knobElement) {
            const distance = Math.hypot(deltaX, deltaY);
            const scale = distance > this.maxRadius ? this.maxRadius / distance : 1;
            this.knobElement.style.transform = `translate(${deltaX * scale}px, ${deltaY * scale}px)`;
        }
    }

    reset() {
        this.pointerId = null;
        this.vector = { x: 0, y: 0 };
        if (this.knobElement) this.knobElement.style.transform = 'translate(0px, 0px)';
    }
}
