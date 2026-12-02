/**
 * FASE 2: CLÁSICO JUEGO DEL DINOSAURIO DE CHROME (LITERAL EN BLANCO Y NEGRO PIXEL ART)
 * Conserva exactamente los 12 grados escolares (Preescolar a Undécimo) y la transición final estilo Geometry Dash.
 */

import { SCHOOL_GRADES } from './data.js';
import {
  GAME_CONSTANTS,
  checkRunnerCollision,
  createGradeObstacle,
  evaluateObstaclePass,
} from './game-logic.js';
import { audioEngine } from './audio.js';
import { markGameCompleted } from './supabase-client.js';

// Matriz pixel art del T-Rex clásico de Chrome (20 columnas x 22 filas)
// '.' = transparente, '#' = #535353, 'E' = ojo blanco
const TREX_HEAD_BODY = [
  '..........########..',
  '.........##########.',
  '.........##E#######.',
  '.........##########.',
  '.........##########.',
  '.........#####......',
  '.........########...',
  '........######......',
  '#......########.....',
  '#.....###########...',
  '##...############...',
  '###.###########.#...',
  '###############.....',
  '.##############.....',
  '..############......',
  '...##########.......',
  '....########........',
];

const TREX_LEGS_A = [
  '....##....##........',
  '....##....###.......',
  '....##..............',
  '....###.............',
];

const TREX_LEGS_B = [
  '....##....##........',
  '....###...##........',
  '..........##........',
  '..........###.......',
];

const TREX_LEGS_IDLE = [
  '....##....##........',
  '....##....##........',
  '....##....##........',
  '....###...###.......',
];

const TREX_DEAD_EYE = [
  '..........########..',
  '.........##########.',
  '.........#E#E######.',
  '.........##########.',
  '.........##########.',
  '.........#####......',
  '.........########...',
  '........######......',
  '#......########.....',
  '#.....###########...',
  '##...############...',
  '###.###########.#...',
  '###############.....',
  '.##############.....',
  '..############......',
  '...##########.......',
  '....########........',
];

const CHROME_INK = '#535353';
const CHROME_BG = '#f7f7f7';

export class GraduationDinoGame {
  constructor({ onVictory }) {
    this.onVictory = onVictory;
    this.active = false;
    this.rafId = null;
    this.lastTime = 0;

    this.gameState = 'idle'; // 'playing' | 'gameover' | 'portal' | 'victory'
    this.attempts = 1;
    this.clearedCount = 0;
    this.nextGradeIndex = 0;
    this.distance = 0;
    this.speed = GAME_CONSTANTS.BASE_SPEED;
    this.hasJumpedOnce = false;

    this.player = {
      x: 72,
      y: 0,
      vy: 0,
      width: GAME_CONSTANTS.PLAYER_WIDTH,
      height: GAME_CONSTANTS.PLAYER_HEIGHT,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      rotation: 0,
      scale: 1,
      runPhase: 0,
    };

    this.obstacles = [];
    this.spawnTimer = 1.05;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;

    this.fxParticles = [];
    this.clouds = [
      { x: 180, y: 58, w: 46 },
      { x: 480, y: 92, w: 54 },
      { x: 820, y: 48, w: 42 },
    ];
    this.bumps = [
      { x: 140, w: 18, h: 4 },
      { x: 410, w: 26, h: 5 },
      { x: 740, w: 14, h: 3 },
      { x: 990, w: 22, h: 4 },
    ];

    this.portal = null;
    this.shockwaves = [];
    this.victoryTimer = 0;
  }

  init() {
    this.section = document.getElementById('phase-game');
    this.canvas = document.getElementById('dino-canvas');
    if (!this.section || !this.canvas) return;
    this.ctx = this.canvas.getContext('2d');

    this.hudGrade = document.getElementById('hud-grade');
    this.hudNext = document.getElementById('hud-next-grade');
    this.hudAttempts = document.getElementById('hud-attempts');
    this.controlsHint = document.getElementById('game-controls-hint');
    this.gameoverBanner = document.getElementById('game-over-banner');
    this.btnRetry = document.getElementById('btn-game-retry');
    this.victoryOverlay = document.getElementById('gd-victory-overlay');

    this.resizeCanvas();
    const ro = new ResizeObserver(() => this.resizeCanvas());
    ro.observe(this.canvas.parentElement || this.section);

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (e.repeat) return;
        if (this.gameState === 'gameover') {
          this.restartRun();
        } else if (this.gameState === 'playing') {
          this.triggerJumpPress();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (!this.active) return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.triggerJumpRelease();
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      e.preventDefault();
      audioEngine.unlock();
      if (this.gameState === 'gameover') {
        this.restartRun();
      } else if (this.gameState === 'playing') {
        this.triggerJumpPress();
      }
    });

    this.canvas.addEventListener('pointerup', () => {
      if (!this.active) return;
      this.triggerJumpRelease();
    });

    if (this.btnRetry) {
      this.btnRetry.addEventListener('click', (e) => {
        e.stopPropagation();
        this.restartRun();
      });
    }

    window.addEventListener('blur', () => {
      this.player.jumpBufferTimer = 0;
    });
  }

  resizeCanvas() {
    if (!this.canvas) return;
    const container = this.canvas.parentElement;
    const rect = container ? container.getBoundingClientRect() : { width: 960, height: 380 };
    const width = Math.max(320, Math.floor(rect.width));
    const height = Math.max(260, Math.min(440, Math.floor(rect.height || 380)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.viewWidth = width;
    this.viewHeight = height;
    this.groundY = height - GAME_CONSTANTS.GROUND_HEIGHT;

    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
    }

    if (this.player.grounded) {
      this.player.y = this.groundY - this.player.height;
    }
    this.player.x = width < 520 ? 36 : 74;
  }

  start() {
    this.active = true;
    this.resizeCanvas();
    this.attempts = 1;
    this.hasJumpedOnce = false;
    this.resetWorld();
    this.lastTime = performance.now();
    if (!this.rafId) {
      this.rafId = requestAnimationFrame((t) => this.loop(t));
    }
  }

  stop() {
    this.active = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resetWorld() {
    this.gameState = 'playing';
    document.body.dataset.state = 'playing';
    this.clearedCount = 0;
    this.nextGradeIndex = 0;
    this.distance = 0;
    this.speed = GAME_CONSTANTS.BASE_SPEED;
    this.obstacles = [];
    this.fxParticles = [];
    this.shockwaves = [];
    this.portal = null;
    this.spawnTimer = 1.0;
    this.hitstopTimer = 0;
    this.shakeTrauma = 0;
    this.victoryTimer = 0;

    this.player.y = this.groundY - this.player.height;
    this.player.vy = 0;
    this.player.grounded = true;
    this.player.coyoteTimer = 0;
    this.player.jumpBufferTimer = 0;
    this.player.rotation = 0;
    this.player.scale = 1;

    if (this.gameoverBanner) this.gameoverBanner.hidden = true;
    if (this.victoryOverlay) this.victoryOverlay.hidden = true;
    if (this.controlsHint && !this.hasJumpedOnce) {
      this.controlsHint.classList.remove('is-hidden');
    }
    this.updateHud();
  }

  restartRun() {
    this.attempts += 1;
    this.resetWorld();
  }

  triggerJumpPress() {
    this.player.jumpBufferTimer = GAME_CONSTANTS.JUMP_BUFFER;
    if (!this.hasJumpedOnce) {
      this.hasJumpedOnce = true;
      if (this.controlsHint) this.controlsHint.classList.add('is-hidden');
    }
  }

  triggerJumpRelease() {
    if (this.player.vy < -180) {
      this.player.vy *= 0.48;
    }
  }

  executeJump() {
    this.player.vy = GAME_CONSTANTS.JUMP_VELOCITY;
    this.player.grounded = false;
    this.player.coyoteTimer = 0;
    this.player.jumpBufferTimer = 0;
    audioEngine.playSfx('jump');
  }

  emitBurst(x, y, count, palette) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 240;
      this.fxParticles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 60,
        size: 4 + Math.random() * 5,
        life: 1,
        decay: 1.4 + Math.random() * 1.1,
        color: palette[Math.floor(Math.random() * palette.length)],
        shape: Math.random() > 0.5 ? 'rect' : 'tri',
      });
    }
  }

  updateHud() {
    if (this.hudGrade) {
      this.hudGrade.textContent = `${this.clearedCount} / ${SCHOOL_GRADES.length}`;
    }
    if (this.hudNext) {
      const nextLabel =
        this.clearedCount >= SCHOOL_GRADES.length
          ? 'PORTAL FINAL'
          : SCHOOL_GRADES[this.clearedCount];
      this.hudNext.textContent = nextLabel;
    }
    if (this.hudAttempts) {
      this.hudAttempts.textContent = String(this.attempts);
    }
  }

  loop(now) {
    if (!this.active) return;
    this.rafId = requestAnimationFrame((t) => this.loop(t));

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    this.update(dt);
    this.render(now * 0.001);
  }

  update(dt) {
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
    }

    for (let i = this.fxParticles.length - 1; i >= 0; i -= 1) {
      const p = this.fxParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 480 * dt;
      p.life -= p.decay * dt;
      if (p.life <= 0) this.fxParticles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
      const s = this.shockwaves[i];
      s.radius += s.speed * dt;
      s.alpha -= dt * 1.2;
      if (s.alpha <= 0) this.shockwaves.splice(i, 1);
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.gameState === 'playing') {
      this.updatePlaying(dt);
    } else if (this.gameState === 'portal') {
      this.updatePortalSequence(dt);
    } else if (this.gameState === 'victory') {
      this.victoryTimer += dt;
      if (this.victoryTimer >= 2.2) {
        this.stop();
        this.onVictory();
      }
    }
  }

  updatePlaying(dt) {
    const targetSpeed = Math.min(
      GAME_CONSTANTS.MAX_SPEED,
      GAME_CONSTANTS.BASE_SPEED + this.clearedCount * 16
    );
    this.speed += (targetSpeed - this.speed) * dt * 2;
    this.distance += this.speed * dt;

    // Mover nubes y relieves clásicos
    for (let i = 0; i < this.clouds.length; i += 1) {
      this.clouds[i].x -= 36 * dt;
      if (this.clouds[i].x + this.clouds[i].w < -20) {
        this.clouds[i].x = this.viewWidth + 40;
      }
    }
    for (let i = 0; i < this.bumps.length; i += 1) {
      this.bumps[i].x -= this.speed * dt;
      if (this.bumps[i].x + this.bumps[i].w < -20) {
        this.bumps[i].x = this.viewWidth + 40 + (i * 57) % 120;
      }
    }

    if (this.player.grounded) {
      this.player.coyoteTimer = GAME_CONSTANTS.COYOTE_TIME;
    } else {
      this.player.coyoteTimer = Math.max(0, this.player.coyoteTimer - dt);
    }

    if (this.player.jumpBufferTimer > 0) {
      this.player.jumpBufferTimer = Math.max(0, this.player.jumpBufferTimer - dt);
      if (this.player.coyoteTimer > 0) {
        this.executeJump();
      }
    }

    this.player.vy += GAME_CONSTANTS.GRAVITY * dt;
    this.player.y += this.player.vy * dt;

    const floorTop = this.groundY - this.player.height;
    if (this.player.y >= floorTop) {
      this.player.y = floorTop;
      this.player.vy = 0;
      this.player.grounded = true;
    } else {
      this.player.grounded = false;
    }

    this.player.runPhase += (this.speed * dt) / 26;

    if (this.nextGradeIndex < SCHOOL_GRADES.length) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const obs = createGradeObstacle(
          this.nextGradeIndex,
          SCHOOL_GRADES,
          this.viewWidth,
          this.groundY
        );
        this.obstacles.push(obs);
        this.nextGradeIndex += 1;
        this.spawnTimer = obs.isFinal ? 99 : Math.max(1.05, 1.45 - this.clearedCount * 0.028);
      }
    }

    for (let i = this.obstacles.length - 1; i >= 0; i -= 1) {
      const obs = this.obstacles[i];
      obs.x -= this.speed * dt;

      if (checkRunnerCollision(this.player, obs)) {
        this.triggerDefeat();
        return;
      }

      const { justCleared, triggersPortal } = evaluateObstaclePass(
        obs,
        this.player.x,
        SCHOOL_GRADES.length
      );
      if (justCleared) {
        obs.passed = true;
        this.clearedCount += 1;
        this.updateHud();
        audioEngine.playSfx('clear');

        if (triggersPortal) {
          this.triggerGeometryDashPortal();
          return;
        }
      }

      if (obs.x + obs.width < -140) {
        this.obstacles.splice(i, 1);
      }
    }
  }

  triggerDefeat() {
    this.gameState = 'gameover';
    document.body.dataset.state = 'gameover';
    this.hitstopTimer = 0.06;
    this.shakeTrauma = 0.9;
    audioEngine.playSfx('crash');
    if (this.gameoverBanner) {
      this.gameoverBanner.hidden = false;
    }
  }

  triggerGeometryDashPortal() {
    this.gameState = 'portal';
    document.body.dataset.state = 'portal';
    audioEngine.playSfx('portal');

    this.portal = {
      x: this.viewWidth - 96,
      y: this.groundY - 120,
      radius: 54,
      angle: 0,
    };

    this.shockwaves.push({
      x: this.portal.x,
      y: this.portal.y,
      radius: 14,
      speed: 260,
      alpha: 0.9,
      color: '#d4af37',
    });
  }

  updatePortalSequence(dt) {
    if (!this.portal) return;
    this.portal.angle += dt * 7;

    for (let i = 0; i < this.obstacles.length; i += 1) {
      this.obstacles[i].x -= this.speed * 1.4 * dt;
    }

    const targetX = this.portal.x - this.player.width / 2;
    const targetY = this.portal.y - this.player.height / 2;
    const dx = targetX - this.player.x;
    const dy = targetY - this.player.y;
    const dist = Math.hypot(dx, dy);

    this.player.x += dx * Math.min(1, dt * 4.4);
    this.player.y += dy * Math.min(1, dt * 4.4);
    this.player.rotation += dt * 20;
    this.player.scale = Math.max(0.14, Math.min(1, dist / 240));

    if (Math.random() > 0.35) {
      this.emitBurst(
        this.player.x + this.player.width / 2,
        this.player.y + this.player.height / 2,
        2,
        ['#d4af37', '#b30000']
      );
    }

    if (dist < 18) {
      this.gameState = 'victory';
      document.body.dataset.state = 'victory';
      this.shakeTrauma = 0.85;
      audioEngine.playSfx('explosion');
      this.emitBurst(this.portal.x, this.portal.y, 70, ['#d4af37', '#e60000', '#535353']);
      this.shockwaves.push(
        { x: this.portal.x, y: this.portal.y, radius: 10, speed: 640, alpha: 1, color: '#e60000' },
        { x: this.portal.x, y: this.portal.y, radius: 10, speed: 480, alpha: 1, color: '#d4af37' }
      );
      if (this.victoryOverlay) {
        this.victoryOverlay.hidden = false;
      }
      markGameCompleted();
    }
  }

  render(timeSec) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const w = this.viewWidth;
    const h = this.viewHeight;

    ctx.save();

    if (this.shakeTrauma > 0) {
      const mag = this.shakeTrauma * this.shakeTrauma * 12;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Fondo clásico Chrome blanco/hueso
    ctx.fillStyle = CHROME_BG;
    ctx.fillRect(0, 0, w, h);

    // 2. Nubes pixeladas clásicas
    for (let i = 0; i < this.clouds.length; i += 1) {
      this.drawPixelCloud(ctx, this.clouds[i].x, this.clouds[i].y);
    }

    // 3. Marcador clásico estilo Chrome en esquina superior derecha del canvas
    ctx.fillStyle = CHROME_INK;
    ctx.font = 'bold 15px "Courier Prime", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(
      `HI 00012   ${String(this.clearedCount).padStart(5, '0')}`,
      w - 18,
      28
    );

    // 4. Línea de horizonte clásica + pequeños relieves y piedritas pixeladas
    ctx.fillStyle = CHROME_INK;
    ctx.fillRect(0, this.groundY, w, 2);

    for (let i = 0; i < this.bumps.length; i += 1) {
      const b = this.bumps[i];
      ctx.fillStyle = CHROME_BG;
      ctx.fillRect(b.x, this.groundY, b.w, 2);
      ctx.fillStyle = CHROME_INK;
      ctx.fillRect(b.x, this.groundY - b.h, b.w, 2);
      ctx.fillRect(b.x, this.groundY - b.h, 2, b.h);
      ctx.fillRect(b.x + b.w - 2, this.groundY - b.h, 2, b.h);
    }

    const pebbleOffset = this.distance % 90;
    ctx.fillStyle = CHROME_INK;
    for (let px = -pebbleOffset; px < w + 90; px += 90) {
      ctx.fillRect(px + 10, this.groundY + 10, 6, 2);
      ctx.fillRect(px + 42, this.groundY + 18, 3, 2);
      ctx.fillRect(px + 68, this.groundY + 8, 10, 2);
    }

    // 5. Obstáculos cactus pixelados con los 12 grados escolares
    for (let i = 0; i < this.obstacles.length; i += 1) {
      this.drawCactusObstacle(ctx, this.obstacles[i], timeSec);
    }

    // 6. Portal Geometry Dash al final
    if (this.portal) {
      this.drawPortal(ctx, this.portal, timeSec);
    }

    // 7. Dinosaurio T-Rex clásico de Chrome
    if (this.gameState !== 'victory') {
      this.drawTRex(ctx);
    }

    // 8. Ondas expansivas y partículas de victoria
    for (let i = 0; i < this.shockwaves.length; i += 1) {
      const s = this.shockwaves[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.alpha);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < this.fxParticles.length; i += 1) {
      const p = this.fxParticles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      if (p.shape === 'tri') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size, p.size);
        ctx.lineTo(-p.size, p.size);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  drawPixelCloud(ctx, x, y) {
    ctx.fillStyle = '#dcdcdc';
    ctx.fillRect(x, y + 6, 46, 8);
    ctx.fillRect(x + 8, y + 2, 26, 4);
    ctx.fillRect(x + 14, y - 2, 12, 4);
  }

  drawCactusObstacle(ctx, obs, timeSec) {
    const { x, y, width, height, label, isFinal } = obs;

    ctx.save();

    // Cactus pixelado clásico (#535353, y en Undécimo llamas épicas detrás)
    if (isFinal) {
      for (let f = 0; f < 5; f += 1) {
        const fx = x + 6 + (f * (width - 12)) / 4;
        const flicker = Math.sin(timeSec * 16 + f * 1.7) * 6;
        ctx.fillStyle = f % 2 === 0 ? '#b30000' : '#d4af37';
        ctx.fillRect(fx - 4, y - 16 + flicker, 8, 18);
      }
    }

    ctx.fillStyle = CHROME_INK;
    // Tronco central del cactus
    const trunkW = Math.max(10, Math.floor(width * 0.34));
    const trunkX = Math.floor(x + width / 2 - trunkW / 2);
    ctx.fillRect(trunkX, y + 2, trunkW, height - 2);
    ctx.fillRect(trunkX + 2, y, trunkW - 4, 2);

    // Brazo izquierdo
    const armW = Math.max(6, Math.floor(width * 0.2));
    ctx.fillRect(x + 2, y + Math.floor(height * 0.3), armW, Math.floor(height * 0.34));
    ctx.fillRect(x + 2, y + Math.floor(height * 0.54), Math.floor(width * 0.45), armW);

    // Brazo derecho
    ctx.fillRect(x + width - armW - 2, y + Math.floor(height * 0.2), armW, Math.floor(height * 0.38));
    ctx.fillRect(x + Math.floor(width * 0.5), y + Math.floor(height * 0.48), Math.floor(width * 0.45), armW);

    // En Undécimo añadimos un segundo cactus pequeño al lado para hacerlo épico
    if (isFinal) {
      ctx.fillRect(x + 2, y + 18, 8, height - 18);
      ctx.fillRect(x + width - 10, y + 14, 8, height - 14);
    }

    // Cartel visible con el nombre del grado escolar
    ctx.font = isFinal
      ? 'bold 14px "Courier Prime", monospace'
      : 'bold 12px "Courier Prime", monospace';
    const textWidth = ctx.measureText(label).width;
    const signW = Math.max(textWidth + 16, width + 18);
    const signH = 22;
    const signX = x + width / 2 - signW / 2;
    const signY = y - (isFinal ? 46 : 32);

    ctx.fillStyle = CHROME_INK;
    ctx.fillRect(x + width / 2 - 1, signY + signH, 2, y - (signY + signH));

    ctx.fillStyle = isFinal ? '#b30000' : '#ffffff';
    ctx.strokeStyle = isFinal ? '#d4af37' : CHROME_INK;
    ctx.lineWidth = 2;
    ctx.fillRect(signX, signY, signW, signH);
    ctx.strokeRect(signX, signY, signW, signH);

    ctx.fillStyle = isFinal ? '#ffffff' : CHROME_INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + width / 2, signY + signH / 2 + 1);

    ctx.restore();
  }

  drawPortal(ctx, portal, timeSec) {
    ctx.save();
    ctx.translate(portal.x, portal.y);

    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, portal.radius * 1.5);
    glow.addColorStop(0, 'rgba(212, 175, 55, 0.8)');
    glow.addColorStop(0.55, 'rgba(179, 0, 0, 0.45)');
    glow.addColorStop(1, 'rgba(179, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, portal.radius * 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(portal.angle);
    ctx.strokeStyle = '#b30000';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, portal.radius * 0.52, portal.radius, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(-portal.angle * 1.7 + timeSec);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.ellipse(0, 0, portal.radius * 0.34, portal.radius * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  drawTRex(ctx) {
    const p = this.player;
    const cx = p.x + p.width / 2;
    const cy = p.y + p.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.rotation);
    ctx.scale(p.scale, p.scale);

    const px = 2.4;
    const spriteW = 20 * px;
    const spriteH = 21 * px;
    const startX = -spriteW / 2;
    const startY = -spriteH / 2 + 4;

    const headGrid = this.gameState === 'gameover' ? TREX_DEAD_EYE : TREX_HEAD_BODY;
    const legFrame = Math.floor(p.runPhase) % 2 === 0 ? TREX_LEGS_A : TREX_LEGS_B;
    const legsGrid = !p.grounded || this.gameState === 'gameover' ? TREX_LEGS_IDLE : legFrame;
    const fullGrid = [...headGrid, ...legsGrid];

    for (let r = 0; r < fullGrid.length; r += 1) {
      const row = fullGrid[r];
      for (let c = 0; c < row.length; c += 1) {
        const ch = row[c];
        if (ch === '.') continue;
        ctx.fillStyle = ch === 'E' ? CHROME_BG : CHROME_INK;
        ctx.fillRect(
          Math.floor(startX + c * px),
          Math.floor(startY + r * px),
          Math.ceil(px),
          Math.ceil(px)
        );
      }
    }

    ctx.restore();
  }
}
