/**
 * Lógica pura desacoplada para la Trampa Inicial, el Minijuego Escolar y el Oráculo.
 * Fácil de testear determinísticamente con node:test.
 */

export const MAX_NO_ATTEMPTS = 5;

export const GAME_CONSTANTS = {
  GRAVITY: 2150,
  JUMP_VELOCITY: -760,
  BASE_SPEED: 380,
  MAX_SPEED: 620,
  COYOTE_TIME: 0.09,
  JUMP_BUFFER: 0.12,
  GROUND_HEIGHT: 74,
  PLAYER_WIDTH: 46,
  PLAYER_HEIGHT: 60,
};

/**
 * Calcula la escala del botón "NOOOO" según el número de intentos (0 a 5).
 */
export function computeNoButtonScale(attempts) {
  if (attempts >= MAX_NO_ATTEMPTS) return 0;
  const scales = [1, 0.86, 0.72, 0.58, 0.44];
  const idx = Math.max(0, Math.min(attempts, scales.length - 1));
  return scales[idx];
}

/**
 * Determina si en este intento el botón "NOOOO" debe explotar y desaparecer.
 */
export function shouldNoButtonExplode(nextAttemptCount) {
  return nextAttemptCount >= MAX_NO_ATTEMPTS;
}

/**
 * Genera una posición aleatoria segura dentro del viewport evitando salirse de los bordes
 * y evitando el rectángulo central protegido del botón "SIIIIII".
 */
export function computeSafeTeleportPosition({
  viewportWidth,
  viewportHeight,
  buttonWidth,
  buttonHeight,
  protectedZone,
  rng = Math.random,
}) {
  const margin = 20;
  const maxX = Math.max(margin, viewportWidth - buttonWidth - margin);
  const maxY = Math.max(margin, viewportHeight - buttonHeight - margin);

  for (let i = 0; i < 16; i += 1) {
    const x = Math.round(margin + rng() * (maxX - margin));
    const y = Math.round(margin + rng() * (maxY - margin));

    if (!protectedZone) {
      return { x, y };
    }

    const overlapsProtected =
      x < protectedZone.right + 16 &&
      x + buttonWidth > protectedZone.left - 16 &&
      y < protectedZone.bottom + 16 &&
      y + buttonHeight > protectedZone.top - 16;

    if (!overlapsProtected) {
      return { x, y };
    }
  }

  return {
    x: margin,
    y: margin,
  };
}

/**
 * Crea un obstáculo escolar para el índice de grado dado (0..11).
 */
export function createGradeObstacle(gradeIndex, gradesList, canvasWidth, groundY) {
  const isFinal = gradeIndex === gradesList.length - 1;
  const label = gradesList[gradeIndex];
  const width = isFinal ? 58 : 34 + (gradeIndex % 3) * 6;
  const height = isFinal ? 84 : 44 + Math.min(gradeIndex, 9) * 2.5;

  return {
    index: gradeIndex,
    label,
    isFinal,
    x: canvasWidth + 60,
    y: groundY - height,
    width,
    height,
    passed: false,
  };
}

/**
 * Detección de colisión AABB con hitbox ligeramente perdonadora para sensación justa.
 */
export function checkRunnerCollision(playerRect, obstacleRect) {
  const padX = 8;
  const padY = 6;

  return (
    playerRect.x + padX < obstacleRect.x + obstacleRect.width - 4 &&
    playerRect.x + playerRect.width - padX > obstacleRect.x + 4 &&
    playerRect.y + padY < obstacleRect.y + obstacleRect.height - 2 &&
    playerRect.y + playerRect.height - padY > obstacleRect.y + 4
  );
}

/**
 * Verifica si un obstáculo fue superado por el jugador y si era el obstáculo final (Undécimo).
 */
export function evaluateObstaclePass(obstacle, playerX, totalGrades) {
  const justCleared = !obstacle.passed && obstacle.x + obstacle.width < playerX;
  const triggersPortal = justCleared && obstacle.index === totalGrades - 1;
  return { justCleared, triggersPortal };
}

/**
 * Selecciona una predicción aleatoria evitando repetir inmediatamente la anterior.
 */
export function pickRandomPrediction(predictions, lastIndex = -1, rng = Math.random) {
  if (!predictions.length) {
    return { index: -1, text: '' };
  }
  if (predictions.length === 1) {
    return { index: 0, text: predictions[0] };
  }

  let index = Math.floor(rng() * predictions.length);
  if (index === lastIndex) {
    index = (index + 1) % predictions.length;
  }

  return { index, text: predictions[index] };
}

/**
 * Calcula qué verso de la letra sincronizada corresponde al segundo actual de reproducción.
 */
export function getActiveLyricIndex(lyrics, currentTime) {
  if (!Array.isArray(lyrics) || lyrics.length === 0) return -1;
  const t = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;

  let active = 0;
  for (let i = 0; i < lyrics.length; i += 1) {
    if (lyrics[i].time <= t + 0.15) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Calcula el siguiente índice en la secuencia de fondo al terminar una canción.
 * Al terminar "Dulce Introducción al Caos" (0), pasa a "Mi voluntad" (1) y ahí permanece en bucle.
 */
export function getNextBackgroundIndex(currentIndex, totalTracks) {
  if (totalTracks <= 0) return 0;
  if (currentIndex + 1 < totalTracks) {
    return currentIndex + 1;
  }
  return totalTracks - 1;
}
