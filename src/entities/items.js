/* ==========================================================================
   ESCAPE DA ESCOLA — CHAVES, FRUTINHA E SISTEMA DE PARTÍCULAS (js/items.js)
   ========================================================================== */

class KeyItem {
    /**
     * @param {number} id
     * @param {number} tileX
     * @param {number} tileY
     * @param {string} color
     */
    constructor(id, tileX, tileY, color) {
        this.id = id;
        this.x = tileX * 40 + 20;
        this.y = tileY * 40 + 20;
        this.radius = 12;
        this.color = color;
        this.collected = false;
        this.bobTimer = Math.random() * Math.PI * 2;
    }

    /** @param {number} dt */
    update(dt) {
        this.bobTimer += dt * 4;
    }

    /** @param {CanvasRenderingContext2D} ctx */
    draw(ctx) {
        if (this.collected) return;

        ctx.save();
        const offsetY = Math.sin(this.bobTimer) * 4;
        ctx.translate(this.x, this.y + offsetY);

        // Brilho ao redor da chave
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 12;

        // Anel da chave
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -4, 6, 0, Math.PI * 2);
        ctx.stroke();

        // Haste da chave
        ctx.beginPath();
        ctx.moveTo(0, 2);
        ctx.lineTo(0, 10);
        ctx.lineTo(4, 10);
        ctx.moveTo(0, 6);
        ctx.lineTo(3, 6);
        ctx.stroke();

        ctx.restore();
    }
}

class FruitItem {
    /**
     * @param {number} tileX
     * @param {number} tileY
     */
    constructor(tileX, tileY) {
        this.x = tileX * 40 + 20;
        this.y = tileY * 40 + 20;
        this.radius = 14;
        this.collected = false;
        this.respawnTimer = 0;
        this.respawnDelay = 15; // Renasce após 15s se coletada
        this.bobTimer = 0;
    }

    /** @param {number} dt */
    update(dt) {
        this.bobTimer += dt * 5;
        if (this.collected) {
            this.respawnTimer -= dt;
            if (this.respawnTimer <= 0) {
                this.collected = false;
            }
        }
    }

    /** @param {CanvasRenderingContext2D} ctx */
    draw(ctx) {
        if (this.collected) return;

        ctx.save();
        const offsetY = Math.sin(this.bobTimer) * 5;
        ctx.translate(this.x, this.y + offsetY);

        // Glow Rosa
        ctx.shadowColor = '#f43f5e';
        ctx.shadowBlur = 15;

        // Corpo da Moranguinho / Frutinha Especial
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(0, 2, 10, 0, Math.PI * 2);
        ctx.fill();

        // Folhinha verde no topo
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.ellipse(0, -8, 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pinta pontinhos amarelos na fruta
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(-3, 0, 1, 0, Math.PI * 2);
        ctx.arc(3, 1, 1, 0, Math.PI * 2);
        ctx.arc(0, 5, 1, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}

class ParticleSystem {
    constructor() {
        this.particles = [];
    }

    /**
     * @param {number} x
     * @param {number} y
     */
    addDust(x, y) {
        this.particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 48,
            vy: (Math.random() - 0.5) * 48,
            size: Math.random() * 3 + 2,
            color: 'rgba(148, 163, 184, 0.4)',
            life: 1.0,
            decay: Math.random() * 3 + 1.8
        });
    }

    /**
     * @param {number} x
     * @param {number} y
     * @param {string} color
     */
    addSparkle(x, y, color) {
        this.particles.push({
            x: x,
            y: y,
            vx: (Math.random() - 0.5) * 90,
            vy: (Math.random() - 0.5) * 90 - 30,
            size: Math.random() * 4 + 2,
            color: color,
            life: 1.0,
            decay: Math.random() * 3.6 + 2.4
        });
    }

    /**
     * @param {number} x
     * @param {number} y
     * @param {string} color
     */
    addPickupBurst(x, y, color) {
        for (let i = 0; i < 24; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 240 + 120;
            this.particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: Math.random() * 5 + 3,
                color: color,
                life: 1.0,
                decay: Math.random() * 1.8 + 1.2
            });
        }
    }

    /** @param {number} dt */
    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= p.decay * dt;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
            }
        }
    }

    /** @param {CanvasRenderingContext2D} ctx */
    draw(ctx) {
        ctx.save();
        for (const p of this.particles) {
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
}
