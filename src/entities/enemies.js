/* ==========================================================================
   ESCAPE DA ESCOLA — INIMIGOS: ALUNOS, PROFESSORES E SEGURANÇAS (js/enemies.js)
   ========================================================================== */

/**
 * Marcador de alerta acima do NPC: "!" ao perseguir com visão direta e
 * "?" durante a contagem de busca após perder o jogador de vista.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {boolean} hasLineOfSight
 * @param {number} [pulse]
 */
function drawAlertMarker(ctx, x, y, hasLineOfSight, pulse = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = hasLineOfSight ? '#ef4444' : '#facc15';
    ctx.font = 'bold 18px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(hasLineOfSight ? '!' : '?', 0, 0);
    ctx.restore();
}

class StudentEnemy {
    /**
     * @param {Array<{x:number,y:number}>} waypoints
     * @param {number} [speed]
     */
    constructor(waypoints, speed = 120) {
        this.waypoints = waypoints;
        this.currentWP = 0;
        this.x = waypoints[0].x * 40 + 20;
        this.y = waypoints[0].y * 40 + 20;
        this.radius = 13;
        this.speed = speed; // px/s
        this.angle = 0;
        this.animTimer = 0;
    }

    /**
     * @param {number} dt
     * @param {SchoolMap} map
     */
    update(dt, map) {
        const target = this.waypoints[this.currentWP];
        const targetX = target.x * 40 + 20;
        const targetY = target.y * 40 + 20;

        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 4) {
            this.currentWP = (this.currentWP + 1) % this.waypoints.length;
        } else {
            this.angle = Math.atan2(dy, dx);
            const step = Math.min(this.speed * dt, dist);
            const stepX = (dx / dist) * step;
            const stepY = (dy / dist) * step;

            // Movimento com deslizamento e colisão com o mapa, evitando que
            // alunos atravessem paredes ou fiquem embutidos no cenário.
            if (map && !map.checkCollision(this.x + stepX, this.y, this.radius, false)) {
                this.x += stepX;
            }
            if (map && !map.checkCollision(this.x, this.y + stepY, this.radius, false)) {
                this.y += stepY;
            }

            this.animTimer += dt * 10;
        }
    }

    /** @param {CanvasRenderingContext2D} ctx */
    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        // Sombra
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(0, 4, 15, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pernas
        const legSwing = Math.sin(this.animTimer) * 7;
        ctx.fillStyle = '#334155';
        ctx.fillRect(-5, -9 + legSwing, 5, 7);
        ctx.fillRect(-5, 2 - legSwing, 5, 7);

        // Corpo (Uniforme Verde do Aluno)
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Cabeça
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(2, 0, 9, 0, Math.PI * 2);
        ctx.fill();

        // Cabelo Castanho
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.arc(-2, 0, 9, -Math.PI / 2, Math.PI / 2);
        ctx.fill();

        ctx.restore();
    }
}

class SecurityGuard {
    /**
     * @param {Array<{x:number,y:number}>} waypoints
     * @param {number} [speed]
     */
    constructor(waypoints, speed = 108) {
        this.waypoints = waypoints;
        this.currentWP = 0;
        this.x = waypoints[0].x * 40 + 20;
        this.y = waypoints[0].y * 40 + 20;
        this.radius = 15;
        this.patrolSpeed = speed; // px/s
        this.chaseSpeed = speed * 1.5;
        this.speed = this.patrolSpeed;
        this.angle = 0;
        this.animTimer = 0;

        // Visão do Lanterna/Cone do inspetor: 75° e 150 px.
        this.fovAngle = (Math.PI * 5) / 12;
        this.fovDistance = 150;
        this.state = 'PATROL'; // 'PATROL' ou 'CHASE'
        this.alertTimer = 0;
        this.canSeePlayer = false;
    }

    /**
     * @param {Player} player
     * @param {SchoolMap} map
     * @param {number} dt
     * @param {Function} [onAlertCallback]
     * @param {{x:number,y:number,width:number,height:number}} [camera]
     */
    update(player, map, dt, onAlertCallback, camera) {
        // Culling: se o guarda está longe da câmera, evita o raycast de visão.
        const nearCamera = !camera || this.isNearCamera(camera);
        const canSeePlayer = nearCamera && this.checkVisionCone(player, map);
        this.canSeePlayer = canSeePlayer;

        if (canSeePlayer) {
            if (this.state !== 'CHASE') {
                this.state = 'CHASE';
                if (onAlertCallback) onAlertCallback();
            }
            this.alertTimer = 4.0; // Persegue por 4 segundos após perder de vista
        } else if (this.state === 'CHASE') {
            this.alertTimer -= dt;
            if (this.alertTimer <= 0) {
                this.state = 'PATROL';
            }
        }

        if (this.state === 'CHASE') {
            this.speed = this.chaseSpeed;
            // Movimenta em direção direta ao jogador
            const dx = player.x - this.x;
            const dy = player.y - this.y;
            const dist = Math.hypot(dx, dy);

            if (dist > 5) {
                this.angle = Math.atan2(dy, dx);
                const step = Math.min(this.speed * dt, dist);
                const stepX = (dx / dist) * step;
                const stepY = (dy / dist) * step;

                // Tenta mover com deslizamento
                if (!map.checkCollision(this.x + stepX, this.y, this.radius, false)) {
                    this.x += stepX;
                }
                if (!map.checkCollision(this.x, this.y + stepY, this.radius, false)) {
                    this.y += stepY;
                }
            }
        } else {
            // PATROL
            this.speed = this.patrolSpeed;
            const target = this.waypoints[this.currentWP];
            const targetX = target.x * 40 + 20;
            const targetY = target.y * 40 + 20;

            const dx = targetX - this.x;
            const dy = targetY - this.y;
            const dist = Math.hypot(dx, dy);

            if (dist < 6) {
                this.currentWP = (this.currentWP + 1) % this.waypoints.length;
            } else {
                this.angle = Math.atan2(dy, dx);
                const step = Math.min(this.speed * dt, dist);
                const stepX = (dx / dist) * step;
                const stepY = (dy / dist) * step;

                if (!map.checkCollision(this.x + stepX, this.y, this.radius, false)) {
                    this.x += stepX;
                }
                if (!map.checkCollision(this.x, this.y + stepY, this.radius, false)) {
                    this.y += stepY;
                }
            }
        }

        this.animTimer += dt * 10;
    }

    /** @param {{x:number,y:number,width:number,height:number}} camera */
    isNearCamera(camera) {
        const margin = this.fovDistance;
        return (
            this.x >= camera.x - margin &&
            this.x <= camera.x + camera.width + margin &&
            this.y >= camera.y - margin &&
            this.y <= camera.y + camera.height + margin
        );
    }

    /**
     * @param {Player} player
     * @param {SchoolMap} map
     * @returns {boolean}
     */
    checkVisionCone(player, map) {
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        const dist = Math.hypot(dx, dy);

        if (dist > this.fovDistance) return false;

        const angleToPlayer = normalizeAngle(Math.atan2(dy, dx) - this.angle);
        if (Math.abs(angleToPlayer) > this.fovAngle / 2) return false;

        // Raycasting test para ver se paredes bloqueiam a visão
        const steps = 15;
        for (let i = 1; i <= steps; i++) {
            const testX = this.x + dx * (i / steps);
            const testY = this.y + dy * (i / steps);
            if (map.checkCollision(testX, testY, 2, false)) {
                return false; // Parede bloqueia visão!
            }
        }

        return true;
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {SchoolMap} map
     */
    drawFlashlightCone(ctx, map) {
        ctx.save();
        ctx.translate(this.x, this.y);

        const rayCount = 30;
        const halfFov = this.fovAngle / 2;
        const points = [{ x: 0, y: 0 }];

        for (let i = 0; i <= rayCount; i++) {
            const rayAngle = this.angle - halfFov + (i / rayCount) * this.fovAngle;
            let rayLength = this.fovDistance;

            // Testa colisão dos raios da luz nas paredes
            for (let step = 10; step <= this.fovDistance; step += 10) {
                const testX = this.x + Math.cos(rayAngle) * step;
                const testY = this.y + Math.sin(rayAngle) * step;
                if (map.checkCollision(testX, testY, 2, false)) {
                    rayLength = step;
                    break;
                }
            }

            points.push({
                x: Math.cos(rayAngle) * rayLength,
                y: Math.sin(rayAngle) * rayLength
            });
        }

        // Desenha o polígono do feixe da lanterna
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
            ctx.lineTo(points[i].x, points[i].y);
        }
        ctx.closePath();

        const beamColor = this.state === 'CHASE' ? 'rgba(239, 68, 68, 0.45)' : 'rgba(253, 224, 71, 0.3)';
        ctx.fillStyle = beamColor;
        ctx.fill();

        ctx.restore();
    }

    /** @param {CanvasRenderingContext2D} ctx */
    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        // Sombra
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.beginPath();
        ctx.ellipse(0, 4, 18, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pernas
        const legSwing = Math.sin(this.animTimer) * 8;
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-6, -10 + legSwing, 6, 8);
        ctx.fillRect(-6, 2 - legSwing, 6, 8);

        // Corpo (Uniforme Azul Escuro de Segurança)
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = this.state === 'CHASE' ? '#ef4444' : '#4338ca';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Crachá/Distintivo Dourado
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(6, -6, 3, 0, Math.PI * 2);
        ctx.fill();

        // Cabeça
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(2, 0, 10, 0, Math.PI * 2);
        ctx.fill();

        // Quepe de Segurança
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 11, -Math.PI / 2, Math.PI / 2);
        ctx.fill();
        // Aba do Quepe
        ctx.fillStyle = '#000000';
        ctx.fillRect(8, -7, 6, 14);

        ctx.restore();

        if (this.state === 'CHASE') {
            const pulse = this.canSeePlayer ? 1 + Math.sin(this.animTimer * 4) * 0.12 : 1;
            drawAlertMarker(ctx, this.x, this.y - this.radius - 14, this.canSeePlayer, pulse);
        }
    }
}

/**
 * Professor: patrulha devagar, para 1,5 s nos waypoints e enxerga em um cone
 * estreito e curto. A perseguição é limitada à bounding box do setor onde ele
 * patrulha, impedindo que atravesse o mapa atrás do jogador.
 */
class ProfessorEnemy {
    /**
     * @param {Array<{x:number,y:number}>} waypoints
     * @param {number} [speed]
     * @param {{x:number,y:number,w:number,h:number}} [sector] Em tiles.
     */
    constructor(waypoints, speed = 100, sector) {
        this.waypoints = waypoints;
        this.currentWP = 0;
        this.x = waypoints[0].x * 40 + 20;
        this.y = waypoints[0].y * 40 + 20;
        this.radius = 14;
        this.patrolSpeed = speed;
        this.chaseSpeed = speed * 1.45;
        this.speed = this.patrolSpeed;
        this.angle = 0;
        this.animTimer = 0;

        // Pausa de 1,5 s ao alcançar cada waypoint.
        this.pauseDuration = 1.5;
        this.pauseTimer = 0;

        // Cone de visão estreito e curto do professor: 50° e 125 px.
        this.fovAngle = (Math.PI * 5) / 18;
        this.fovDistance = 125;
        this.state = 'PATROL';
        this.alertTimer = 0;
        this.canSeePlayer = false;

        /** @type {{minX:number,minY:number,maxX:number,maxY:number}|null} */
        this.bounds = sector
            ? {
                  minX: sector.x * 40,
                  minY: sector.y * 40,
                  maxX: (sector.x + sector.w) * 40,
                  maxY: (sector.y + sector.h) * 40
              }
            : null;
    }

    /**
     * @param {Player} player
     * @param {SchoolMap} map
     * @param {number} dt
     * @param {Function} [onAlertCallback]
     * @param {{x:number,y:number,width:number,height:number}} [camera]
     */
    update(player, map, dt, onAlertCallback, camera) {
        // Culling antes de qualquer raycast de visão.
        const nearCamera = !camera || this.isNearCamera(camera);
        const playerInSector = this.isInsideSector(player.x, player.y);
        const canSeePlayer = nearCamera && playerInSector && this.checkVisionCone(player, map);
        this.canSeePlayer = canSeePlayer;

        if (canSeePlayer) {
            if (this.state !== 'CHASE') {
                this.state = 'CHASE';
                if (onAlertCallback) onAlertCallback();
            }
            this.alertTimer = 3.0;
        } else if (this.state === 'CHASE') {
            this.alertTimer -= dt;
            if (this.alertTimer <= 0) this.state = 'PATROL';
        }

        if (this.state === 'CHASE') {
            this.pauseTimer = 0;
            this.speed = this.chaseSpeed;
            this.moveToward(player.x, player.y, map, dt);
        } else {
            this.speed = this.patrolSpeed;

            if (this.pauseTimer > 0) {
                this.pauseTimer -= dt;
                // Olha em volta lentamente durante a pausa.
                this.angle += dt * 0.8;
            } else {
                const target = this.waypoints[this.currentWP];
                const targetX = target.x * 40 + 20;
                const targetY = target.y * 40 + 20;

                if (Math.hypot(targetX - this.x, targetY - this.y) < 5) {
                    this.currentWP = (this.currentWP + 1) % this.waypoints.length;
                    this.pauseTimer = this.pauseDuration;
                } else {
                    this.moveToward(targetX, targetY, map, dt);
                }
            }
        }

        this.animTimer += dt * 9;
    }

    /**
     * Move uma entidade respeitando colisão e a bounding box do setor.
     * @param {number} targetX
     * @param {number} targetY
     * @param {SchoolMap} map
     * @param {number} dt
     */
    moveToward(targetX, targetY, map, dt) {
        const clampX = (value) =>
            this.bounds
                ? Math.max(this.bounds.minX + this.radius, Math.min(value, this.bounds.maxX - this.radius))
                : value;
        const clampY = (value) =>
            this.bounds
                ? Math.max(this.bounds.minY + this.radius, Math.min(value, this.bounds.maxY - this.radius))
                : value;

        const dx = targetX - this.x;
        const dy = targetY - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) return;

        this.angle = Math.atan2(dy, dx);
        const step = Math.min(this.speed * dt, dist);
        const stepX = (dx / dist) * step;
        const stepY = (dy / dist) * step;

        const nextX = clampX(this.x + stepX);
        if (!map.checkCollision(nextX, this.y, this.radius, false, this.x, this.y)) {
            this.x = nextX;
        }
        const nextY = clampY(this.y + stepY);
        if (!map.checkCollision(this.x, nextY, this.radius, false, this.x, this.y)) {
            this.y = nextY;
        }
    }

    /** @param {number} x @param {number} y @returns {boolean} */
    isInsideSector(x, y) {
        if (!this.bounds) return true;
        return x >= this.bounds.minX && x <= this.bounds.maxX && y >= this.bounds.minY && y <= this.bounds.maxY;
    }

    /** @param {{x:number,y:number,width:number,height:number}} camera */
    isNearCamera(camera) {
        return (
            this.x >= camera.x - this.fovDistance &&
            this.x <= camera.x + camera.width + this.fovDistance &&
            this.y >= camera.y - this.fovDistance &&
            this.y <= camera.y + camera.height + this.fovDistance
        );
    }

    /**
     * @param {Player} player
     * @param {SchoolMap} map
     * @returns {boolean}
     */
    checkVisionCone(player, map) {
        const dx = player.x - this.x;
        const dy = player.y - this.y;
        const dist = Math.hypot(dx, dy);
        if (dist > this.fovDistance) return false;

        const angleToPlayer = normalizeAngle(Math.atan2(dy, dx) - this.angle);
        if (Math.abs(angleToPlayer) > this.fovAngle / 2) return false;

        const steps = 18;
        for (let i = 1; i <= steps; i++) {
            const testX = this.x + dx * (i / steps);
            const testY = this.y + dy * (i / steps);
            if (map.checkCollision(testX, testY, 2, false)) return false;
        }
        return true;
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {SchoolMap} map
     */
    drawFlashlightCone(ctx, map) {
        // O professor não usa lanterna; o cone é um campo de visão sutil.
        ctx.save();
        ctx.translate(this.x, this.y);

        const rayCount = 22;
        const halfFov = this.fovAngle / 2;
        const points = [{ x: 0, y: 0 }];

        for (let i = 0; i <= rayCount; i++) {
            const rayAngle = this.angle - halfFov + (i / rayCount) * this.fovAngle;
            let rayLength = this.fovDistance;
            for (let step = 10; step <= this.fovDistance; step += 10) {
                const testX = this.x + Math.cos(rayAngle) * step;
                const testY = this.y + Math.sin(rayAngle) * step;
                if (map.checkCollision(testX, testY, 2, false)) {
                    rayLength = step;
                    break;
                }
            }
            points.push({ x: Math.cos(rayAngle) * rayLength, y: Math.sin(rayAngle) * rayLength });
        }

        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
        ctx.closePath();
        ctx.fillStyle = this.state === 'CHASE' ? 'rgba(239, 68, 68, 0.22)' : 'rgba(168, 85, 247, 0.14)';
        ctx.fill();
        ctx.restore();
    }

    /** @param {CanvasRenderingContext2D} ctx */
    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        // Sombra
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(0, 4, 16, 11, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pernas
        const legSwing = Math.sin(this.animTimer) * 6;
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(-5, -9 + legSwing, 5, 8);
        ctx.fillRect(-5, 2 - legSwing, 5, 8);

        // Corpo: blazer vinho com gravata
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = this.state === 'CHASE' ? '#ef4444' : '#991b1b';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Gravata
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(8, -4);
        ctx.lineTo(15, 0);
        ctx.lineTo(8, 4);
        ctx.closePath();
        ctx.fill();

        // Cabeça
        ctx.fillStyle = '#fcd9b6';
        ctx.beginPath();
        ctx.arc(2, 0, 10, 0, Math.PI * 2);
        ctx.fill();

        // Cabelo grisalho
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(0, 0, 11, -Math.PI / 2, Math.PI / 2);
        ctx.fill();

        // Óculos
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(5, -4);
        ctx.lineTo(10, -4);
        ctx.moveTo(5, 4);
        ctx.lineTo(10, 4);
        ctx.moveTo(10, -4);
        ctx.lineTo(10, 4);
        ctx.stroke();

        ctx.restore();

        if (this.state === 'CHASE') {
            const pulse = this.canSeePlayer ? 1 + Math.sin(this.animTimer * 4) * 0.12 : 1;
            drawAlertMarker(ctx, this.x, this.y - this.radius - 14, this.canSeePlayer, pulse);
        }
    }
}
