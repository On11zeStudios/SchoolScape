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
    return (distanceX * distanceX + distanceY * distanceY) < (radius * radius);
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
    return (dx * dx + dy * dy) < (reach * reach);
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
