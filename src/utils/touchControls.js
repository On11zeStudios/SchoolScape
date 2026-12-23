/* ==========================================================================
   ESCAPE DA ESCOLA — CONTROLES TOUCH (src/utils/touchControls.js)
   Joystick virtual flutuante e analógico baseado em Pointer Events.
   ========================================================================== */

const JOYSTICK_DEADZONE = 0.15;
const JOYSTICK_MAX_RADIUS = 48;
const JOYSTICK_BASE_RADIUS = 56;
const JOYSTICK_KNOB_RADIUS = 24;
const JOYSTICK_REST_MARGIN = 16;
const JOYSTICK_SCALE_MIN = 0.75;
const JOYSTICK_SCALE_MAX = 1.5;
const JOYSTICK_SCALE_DEFAULT = 1;
const JOYSTICK_SCALE_OPTIONS = [0.75, 1, 1.5];
const JOYSTICK_SCALE_STORAGE_KEY = 'schoolscape_joystick_scale';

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

/**
 * @param {unknown} value
 * @returns {number} Fator entre 0.75 e 1.5.
 */
function normalizeJoystickScale(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return JOYSTICK_SCALE_DEFAULT;
    return Math.min(JOYSTICK_SCALE_MAX, Math.max(JOYSTICK_SCALE_MIN, Math.round(numeric * 100) / 100));
}

/**
 * Dimensões proporcionais ao fator de escala.
 * @param {number} [scale]
 * @returns {{scale:number,baseRadius:number,knobRadius:number,maxDistance:number}}
 */
function getJoystickDimensions(scale = JOYSTICK_SCALE_DEFAULT) {
    const normalized = normalizeJoystickScale(scale);
    return {
        scale: normalized,
        baseRadius: Math.round(JOYSTICK_BASE_RADIUS * normalized),
        knobRadius: Math.round(JOYSTICK_KNOB_RADIUS * normalized),
        maxDistance: Math.round(JOYSTICK_MAX_RADIUS * normalized)
    };
}

/**
 * @param {number} scale
 * @returns {'P'|'M'|'G'}
 */
function joystickScaleLabel(scale) {
    const normalized = normalizeJoystickScale(scale);
    if (normalized <= JOYSTICK_SCALE_OPTIONS[0]) return 'P';
    if (normalized >= JOYSTICK_SCALE_OPTIONS[JOYSTICK_SCALE_OPTIONS.length - 1]) return 'G';
    return 'M';
}

/**
 * @param {Storage|null} [storage]
 * @returns {number}
 */
function loadJoystickScale(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return JOYSTICK_SCALE_DEFAULT;
    try {
        return normalizeJoystickScale(storage.getItem(JOYSTICK_SCALE_STORAGE_KEY));
    } catch {
        return JOYSTICK_SCALE_DEFAULT;
    }
}

/**
 * @param {number} scale
 * @param {Storage|null} [storage]
 * @returns {number} O fator efetivamente salvo.
 */
function saveJoystickScale(scale, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    const normalized = normalizeJoystickScale(scale);
    if (storage) {
        try {
            storage.setItem(JOYSTICK_SCALE_STORAGE_KEY, String(normalized));
        } catch {
            // Modo privado/quota: mantém o valor apenas em memória.
        }
    }
    return normalized;
}

class TouchJoystick {
    /**
     * @param {{zoneElement?:HTMLElement|null, baseElement?:HTMLElement|null, knobElement?:HTMLElement|null, containerElement?:HTMLElement|null, scale?:number, deadzone?:number}} [options]
     */
    constructor(options = {}) {
        this.zoneElement = options.zoneElement || null;
        this.baseElement = options.baseElement || null;
        this.knobElement = options.knobElement || null;
        this.containerElement = options.containerElement || null;
        this.deadzone = options.deadzone === undefined ? JOYSTICK_DEADZONE : options.deadzone;
        this.restMargin = JOYSTICK_REST_MARGIN;

        /** @type {number|null} Ponteiro ativo; ignora os demais (multitouch). */
        this.pointerId = null;
        this.originX = 0;
        this.originY = 0;
        /** @type {{x:number,y:number}} */
        this.vector = { x: 0, y: 0 };
        this.enabled = false;

        this.applyScale(options.scale);
        this.bind();
    }

    get isActive() {
        return this.pointerId !== null;
    }

    /**
     * Redimensiona base, knob e alcance de arraste proporcionalmente.
     * @param {number} [scale]
     */
    applyScale(scale = JOYSTICK_SCALE_DEFAULT) {
        const dimensions = getJoystickDimensions(scale);
        this.scale = dimensions.scale;
        this.baseRadius = dimensions.baseRadius;
        this.knobRadius = dimensions.knobRadius;
        this.maxDistance = dimensions.maxDistance;

        if (this.baseElement) {
            this.baseElement.style.width = `${this.baseRadius * 2}px`;
            this.baseElement.style.height = `${this.baseRadius * 2}px`;
        }
        if (this.knobElement) {
            this.knobElement.style.width = `${this.knobRadius * 2}px`;
            this.knobElement.style.height = `${this.knobRadius * 2}px`;
        }

        this.reset();
        if (this.enabled) this.resetPosition();
        return dimensions;
    }

    /** @param {number} scale */
    setScale(scale) {
        return this.applyScale(scale);
    }

    bind() {
        if (this.zoneElement) {
            this.zoneElement.addEventListener('pointerdown', (event) => this.handlePointerDown(event));
        }
        if (typeof window !== 'undefined') {
            window.addEventListener('pointermove', (event) => this.handlePointerMove(event));
            window.addEventListener('pointerup', (event) => this.handlePointerEnd(event));
            window.addEventListener('pointercancel', (event) => this.handlePointerEnd(event));
        }
    }

    /** @param {boolean} enabled */
    setEnabled(enabled) {
        this.enabled = Boolean(enabled);
        if (!this.enabled) this.reset();

        for (const element of [this.zoneElement, this.baseElement]) {
            if (!element) continue;
            element.classList.toggle('hidden', !this.enabled);
        }
        if (this.zoneElement) {
            this.zoneElement.classList.toggle('pointer-events-none', !this.enabled);
        }
        if (this.enabled) this.resetPosition();
    }

    /** @returns {{left:number,top:number,right:number,bottom:number}} */
    getBounds() {
        const rect =
            this.zoneElement && typeof this.zoneElement.getBoundingClientRect === 'function'
                ? this.zoneElement.getBoundingClientRect()
                : { left: 0, top: 0, width: 0, height: 0 };
        return {
            left: rect.left,
            top: rect.top,
            right: rect.left + rect.width,
            bottom: rect.top + rect.height
        };
    }

    /** Lê as safe areas aplicadas como padding na zona de toque. */
    getSafeInsets() {
        if (typeof window === 'undefined' || !this.zoneElement || typeof window.getComputedStyle !== 'function') {
            return { left: 0, right: 0, bottom: 0 };
        }
        const style = window.getComputedStyle(this.zoneElement);
        return {
            left: parseFloat(style.paddingLeft) || 0,
            right: parseFloat(style.paddingRight) || 0,
            bottom: parseFloat(style.paddingBottom) || 0
        };
    }

    /**
     * Mantém a base inteira dentro da metade esquerda, respeitando bordas e
     * safe areas, mesmo quando o dedo toca perto do limite.
     * @param {number} clientX
     * @param {number} clientY
     * @returns {{x:number,y:number}}
     */
    clampOrigin(clientX, clientY) {
        const bounds = this.getBounds();
        const insets = this.getSafeInsets();
        const margin = 8;

        const minX = bounds.left + insets.left + this.baseRadius + margin;
        const maxX = bounds.right - insets.right - this.baseRadius - margin;
        const minY = bounds.top + this.baseRadius + margin;
        const maxY = bounds.bottom - insets.bottom - this.baseRadius - margin;

        return {
            x: maxX >= minX ? Math.min(Math.max(clientX, minX), maxX) : (bounds.left + bounds.right) / 2,
            y: maxY >= minY ? Math.min(Math.max(clientY, minY), maxY) : (bounds.top + bounds.bottom) / 2
        };
    }

    /**
     * @param {number} clientX
     * @param {number} clientY
     */
    setBasePosition(clientX, clientY) {
        if (!this.baseElement) return;
        const container =
            this.containerElement && typeof this.containerElement.getBoundingClientRect === 'function'
                ? this.containerElement.getBoundingClientRect()
                : { left: 0, top: 0 };
        const x = clientX - container.left;
        const y = clientY - container.top;
        this.baseElement.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    }

    /** Reposiciona a base no descanso (canto inferior esquerdo). */
    resetPosition() {
        const bounds = this.getBounds();
        const insets = this.getSafeInsets();
        const x = bounds.left + insets.left + this.restMargin + this.baseRadius;
        const y = bounds.bottom - insets.bottom - this.restMargin - this.baseRadius;
        this.setBasePosition(x, y);

        if (this.baseElement) {
            this.baseElement.classList.remove('opacity-100');
            this.baseElement.classList.add('opacity-40');
        }
    }

    /** @param {PointerEvent} event */
    handlePointerDown(event) {
        if (!this.enabled || this.pointerId !== null) return;
        if (event.pointerType === 'mouse') return;

        this.pointerId = event.pointerId;
        const origin = this.clampOrigin(event.clientX, event.clientY);
        this.originX = origin.x;
        this.originY = origin.y;
        this.setBasePosition(origin.x, origin.y);

        if (this.baseElement) {
            this.baseElement.classList.remove('opacity-40');
            this.baseElement.classList.add('opacity-100');
        }
        if (this.zoneElement && this.zoneElement.setPointerCapture) {
            this.zoneElement.setPointerCapture(event.pointerId);
        }
        this.vector = { x: 0, y: 0 };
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
        this.vector = computeJoystickVector(deltaX, deltaY, this.maxDistance, this.deadzone);

        if (this.knobElement) {
            const distance = Math.hypot(deltaX, deltaY);
            const scale = distance > this.maxDistance ? this.maxDistance / distance : 1;
            this.knobElement.style.transform = `translate(${deltaX * scale}px, ${deltaY * scale}px)`;
        }
    }

    reset() {
        this.pointerId = null;
        this.vector = { x: 0, y: 0 };
        if (this.knobElement) this.knobElement.style.transform = 'translate(0px, 0px)';
        if (this.enabled) this.resetPosition();
    }
}
