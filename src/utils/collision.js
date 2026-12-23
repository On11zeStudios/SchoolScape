/* ==========================================================================
   ESCAPE DA ESCOLA — GEOMETRIA E COLISÃO (src/utils/collision.js)
   Funções puras compartilhadas por mapa, entidades e jogo.
   ========================================================================== */

/**
 * Interseção círculo × retângulo de tile (algoritmo do ponto mais próximo).
 * @param {number} x
 * @param {number} y
 * @param {number} radius
 * @param {number} tileX
 * @param {number} tileY
 * @param {number} tileSize
 * @returns {boolean}
 */
function circleIntersectsTile(x, y, radius, tileX, tileY, tileSize) {
    const closestX = Math.max(tileX, Math.min(x, tileX + tileSize));
    const closestY = Math.max(tileY, Math.min(y, tileY + tileSize));
    const distanceX = x - closestX;
    const distanceY = y - closestY;
    return distanceX * distanceX + distanceY * distanceY < radius * radius;
}

/**
 * @param {number} ax
 * @param {number} ay
 * @param {number} ar
 * @param {number} bx
 * @param {number} by
 * @param {number} br
 * @returns {boolean}
 */
function circlesOverlap(ax, ay, ar, bx, by, br) {
    const dx = ax - bx;
    const dy = ay - by;
    const reach = ar + br;
    return dx * dx + dy * dy < reach * reach;
}

/**
 * Projeta um alvo fora da câmera na borda interna do viewport.
 * @param {{x:number,y:number}} target
 * @param {{x:number,y:number,width:number,height:number}} camera
 * @param {number} [margin]
 * @returns {{x:number,y:number,angle:number,offscreen:boolean,distance:number}}
 */
function computeEdgePointer(target, camera, margin = 32) {
    const centerX = camera.x + camera.width / 2;
    const centerY = camera.y + camera.height / 2;
    const deltaX = target.x - centerX;
    const deltaY = target.y - centerY;
    const distance = Math.hypot(deltaX, deltaY);
    const offscreen =
        target.x < camera.x ||
        target.x > camera.x + camera.width ||
        target.y < camera.y ||
        target.y > camera.y + camera.height;

    if (distance === 0) {
        return { x: centerX, y: centerY, angle: 0, offscreen, distance: 0 };
    }

    const halfWidth = Math.max(1, camera.width / 2 - margin);
    const halfHeight = Math.max(1, camera.height / 2 - margin);
    const scale = Math.min(
        Math.abs(deltaX) > 0 ? halfWidth / Math.abs(deltaX) : Infinity,
        Math.abs(deltaY) > 0 ? halfHeight / Math.abs(deltaY) : Infinity
    );

    return {
        x: centerX + deltaX * scale,
        y: centerY + deltaY * scale,
        angle: Math.atan2(deltaY, deltaX),
        offscreen,
        distance
    };
}

/**
 * Normaliza um ângulo para o intervalo (-PI, PI].
 * @param {number} angle
 * @returns {number}
 */
function normalizeAngle(angle) {
    let normalized = angle;
    while (normalized < -Math.PI) normalized += Math.PI * 2;
    while (normalized > Math.PI) normalized -= Math.PI * 2;
    return normalized;
}
