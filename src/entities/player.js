/* ==========================================================================
   ESCAPE DA ESCOLA — ENTIDADE DO JOGADOR / ESTUDANTE (js/player.js)
   ========================================================================== */

class Player {
    /**
     * @param {number} x
     * @param {number} y
     */
    constructor(x, y) {
        this.x = x;
        this.y = y;

        // Tamanhos
        this.normalRadius = 14;
        this.smallRadius = 7;
        this.radius = this.normalRadius;

        // Velocidades (px por segundo)
        this.normalSpeed = 204;
        this.smallSpeed = 228;
        this.speed = this.normalSpeed;

        // Estado do Encolhimento (Frutinha)
        this.isSmall = false;
        this.shrinkTimer = 0;
        this.maxShrinkDuration = 10; // 10 segundos

        // Animação e Orientação
        this.angle = 0; // Radianos
        this.animTimer = 0;
        this.isMoving = false;

        // Inventário de chaves: um slot por chave declarada no nível.
        /** @type {Record<number, boolean>} */
        this.keys = {};
        const keyDefs =
            typeof SCHOOL_LEVEL !== 'undefined' && SCHOOL_LEVEL.keys
                ? SCHOOL_LEVEL.keys
                : [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
        for (const key of keyDefs) this.keys[key.id] = false;
        this.keyCount = 0;
    }

    /**
     * @param {number} keyId
     * @returns {boolean}
     */
    collectKey(keyId) {
        if (!this.keys[keyId]) {
            this.keys[keyId] = true;
            this.keyCount++;
            return true;
        }
        return false;
    }

    eatFruit() {
        this.isSmall = true;
        this.shrinkTimer = this.maxShrinkDuration;
        this.radius = this.smallRadius;
        this.speed = this.smallSpeed;
    }

    /**
     * @param {{up:boolean,down:boolean,left:boolean,right:boolean,x?:number,y?:number}} input
     * @param {SchoolMap} map
     * @param {number} dt
     * @param {ParticleSystem} particleSystem
     */
    update(input, map, dt, particleSystem) {
        let dx = 0;
        let dy = 0;

        // Entrada analógica do joystick tem prioridade; teclado continua
        // funcionando quando não há vetor (desktop).
        const analogX = Number(input.x) || 0;
        const analogY = Number(input.y) || 0;
        if (Math.hypot(analogX, analogY) > 0.05) {
            dx = analogX;
            dy = analogY;
        } else {
            if (input.up) dy -= 1;
            if (input.down) dy += 1;
            if (input.left) dx -= 1;
            if (input.right) dx += 1;
        }

        this.isMoving = dx !== 0 || dy !== 0;

        if (this.isMoving) {
            // Teclado diagonal chega a √2; o analógico já vem normalizado (≤ 1).
            const length = Math.hypot(dx, dy);
            if (length > 1) {
                dx /= length;
                dy /= length;
            }

            this.angle = Math.atan2(dy, dx);
            this.animTimer += dt * 12;

            // Movimentação com deslizamento nas paredes (Collision Sliding)
            // Velocidades em px/s: multiplicadas por dt para independência de FPS.
            const moveStepX = dx * this.speed * dt;
            const moveStepY = dy * this.speed * dt;

            // A posição de origem permite que as grades unidirecionais
            // saibam de que lado o jogador está tentando atravessar.
            // Tenta mover no eixo X
            if (!map.checkCollision(this.x + moveStepX, this.y, this.radius, this.isSmall, this.x, this.y)) {
                this.x += moveStepX;
            }

            // Tenta mover no eixo Y
            if (!map.checkCollision(this.x, this.y + moveStepY, this.radius, this.isSmall, this.x, this.y)) {
                this.y += moveStepY;
            }

            // Solta partículas sutis de poeira ao caminhar
            if (Math.random() < 0.2) {
                particleSystem.addDust(this.x, this.y + this.radius);
            }
        }

        // Atualiza Timer da Frutinha
        if (this.isSmall) {
            this.shrinkTimer -= dt;
            if (Math.random() < 0.4) {
                particleSystem.addSparkle(
                    this.x + (Math.random() - 0.5) * 16,
                    this.y + (Math.random() - 0.5) * 16,
                    '#f43f5e'
                );
            }

            if (this.shrinkTimer <= 0) {
                this.shrinkTimer = 0;

                // Se o raio normal colidir (por exemplo, dentro do duto), procura
                // o ponto livre mais próximo e empurra o jogador para fora.
                // Isso evita tanto o loop infinito de "pequeno" quanto ficar
                // preso dentro da parede ao voltar ao tamanho normal.
                const freeSpot = this.findFreeNormalPosition(map);
                if (freeSpot) {
                    this.x = freeSpot.x;
                    this.y = freeSpot.y;
                    this.isSmall = false;
                    this.radius = this.normalRadius;
                    this.speed = this.normalSpeed;
                }
            }
        }
    }

    /**
     * @param {SchoolMap} map
     * @returns {{x:number,y:number}|null}
     */
    findFreeNormalPosition(map) {
        if (!map.checkCollision(this.x, this.y, this.normalRadius, false)) {
            return { x: this.x, y: this.y };
        }

        // Anéis crescentes ao redor da posição atual; o primeiro ponto livre
        // encontrado é o mais próximo e representa a saída mais curta.
        for (let distance = 2; distance <= 64; distance += 2) {
            for (let i = 0; i < 16; i++) {
                const angle = (i / 16) * Math.PI * 2;
                const x = this.x + Math.cos(angle) * distance;
                const y = this.y + Math.sin(angle) * distance;

                if (!map.checkCollision(x, y, this.normalRadius, false)) {
                    return { x, y };
                }
            }
        }

        return null;
    }

    /** @param {CanvasRenderingContext2D} ctx */
    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        const currentScale = this.isSmall ? 0.55 : 1.0;
        ctx.scale(currentScale, currentScale);

        // Sombra suave do personagem
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 4, 16, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Animação de caminhada das pernas
        const legSwing = Math.sin(this.animTimer) * 8;
        ctx.fillStyle = '#1e293b'; // Calça jeans escura
        // Perna esquerda
        ctx.fillRect(-6, -10 + legSwing, 6, 8);
        // Perna direita
        ctx.fillRect(-6, 2 - legSwing, 6, 8);

        // Corpo / Uniforme Escolar (Jaqueta Azul)
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1d4ed8';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Mochila nas costas do estudante
        ctx.fillStyle = '#dc2626'; // Mochila vermelha
        ctx.fillRect(-14, -8, 7, 16);
        ctx.strokeStyle = '#991b1b';
        ctx.strokeRect(-14, -8, 7, 16);

        // Cabeça do Estudante (Pele)
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(2, 0, 10, 0, Math.PI * 2);
        ctx.fill();

        // Boné / Cabelo do Estudante (Visor apontando na direção do movimento)
        ctx.fillStyle = '#1e1b4b'; // Cabelo/Boné escuro
        ctx.beginPath();
        ctx.arc(0, 0, 10, -Math.PI / 2, Math.PI / 2);
        ctx.fill();

        // Aba do Boné (Direção)
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(8, -6, 5, 12);

        // Olhos
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(6, -3, 1.5, 0, Math.PI * 2);
        ctx.arc(6, 3, 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}
