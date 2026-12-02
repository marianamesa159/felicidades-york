/**
 * Capa global de partículas ambientales (cenizas, chispas rojas, explosiones y confeti rockero).
 * Usa un canvas fijo con pointer-events: none y pool de tamaño acotado para 60fps estables.
 */

const COLORS_SPARK = ['#e60000', '#b30000', '#d4af37', '#f2efe9'];
const COLORS_CONFETTI = ['#0d0d0d', '#e60000', '#b30000', '#d4af37', '#f2efe9'];

class ParticleOverlay {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.embers = [];
    this.bursts = [];
    this.confetti = [];
    this.confettiEnabled = false;
    this.rafId = null;
    this.reducedMotion = false;
  }

  init() {
    this.canvas = document.getElementById('ambient-particles');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.resize();
    window.addEventListener('resize', () => this.resize());

    // Poblar cenizas ambientales iniciales
    const count = this.reducedMotion ? 10 : 34;
    for (let i = 0; i < count; i += 1) {
      this.embers.push(this.createEmber(true));
    }

    this.loop();
  }

  resize() {
    if (!this.canvas) return;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width);
    this.canvas.height = Math.floor(this.height);
    if (this.ctx) {
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused && this.ctx) {
      this.ctx.clearRect(0, 0, this.width, this.height);
    }
  }

  createEmber(randomY = false) {
    return {
      x: Math.random() * (this.width || 1280),
      y: randomY ? Math.random() * (this.height || 800) : (this.height || 800) + 16,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(0.35 + Math.random() * 0.9),
      size: 1.4 + Math.random() * 2.6,
      alpha: 0.25 + Math.random() * 0.65,
      color: COLORS_SPARK[Math.floor(Math.random() * COLORS_SPARK.length)],
      phase: Math.random() * Math.PI * 2,
    };
  }

  spawnExplosion(x, y, count = 36, palette = ['#e60000', '#b30000', '#d4af37', '#f2efe9']) {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 2.5 + Math.random() * 9.5;
      this.bursts.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        size: 3 + Math.random() * 5,
        life: 1,
        decay: 0.018 + Math.random() * 0.02,
        color: palette[Math.floor(Math.random() * palette.length)],
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 0.25,
      });
    }
  }

  enableCelebrationConfetti(active = true) {
    this.confettiEnabled = active;
    if (active && !this.reducedMotion && this.confetti.length === 0) {
      for (let i = 0; i < 65; i += 1) {
        this.confetti.push({
          x: Math.random() * (this.width || 1280),
          y: Math.random() * -(this.height || 800),
          vx: (Math.random() - 0.5) * 1.4,
          vy: 1.4 + Math.random() * 2.4,
          w: 6 + Math.random() * 7,
          h: 3 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.12,
          color: COLORS_CONFETTI[Math.floor(Math.random() * COLORS_CONFETTI.length)],
        });
      }
    }
  }

  enableRockConfetti(active = true) {
    this.enableCelebrationConfetti(active);
  }

  loop() {
    this.rafId = requestAnimationFrame(() => this.loop());
    if (!this.ctx || this.paused) return;

    this.ctx.clearRect(0, 0, this.width, this.height);

    // 1. Cenizas y chispas flotantes
    for (let i = 0; i < this.embers.length; i += 1) {
      const p = this.embers[i];
      if (!this.reducedMotion) {
        p.phase += 0.03;
        p.x += p.vx + Math.sin(p.phase) * 0.28;
        p.y += p.vy;
        if (p.y < -20) {
          this.embers[i] = this.createEmber(false);
        }
      }
      this.ctx.globalAlpha = p.alpha;
      this.ctx.fillStyle = p.color;
      this.ctx.beginPath();
      this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      this.ctx.fill();
    }

    // 2. Confeti rockero en Fase 3
    if (this.confettiEnabled && !this.reducedMotion) {
      for (let i = 0; i < this.confetti.length; i += 1) {
        const c = this.confetti[i];
        c.x += c.vx + Math.sin(c.y * 0.02) * 0.6;
        c.y += c.vy;
        c.rot += c.vrot;
        if (c.y > this.height + 24) {
          c.y = -20;
          c.x = Math.random() * this.width;
        }
        this.ctx.save();
        this.ctx.globalAlpha = 0.85;
        this.ctx.translate(c.x, c.y);
        this.ctx.rotate(c.rot);
        this.ctx.fillStyle = c.color;
        this.ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        this.ctx.restore();
      }
    }

    // 3. Explosiones de partículas
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const b = this.bursts[i];
      b.x += b.vx;
      b.y += b.vy;
      b.vy += 0.22;
      b.rot += b.vrot;
      b.life -= b.decay;
      if (b.life <= 0) {
        this.bursts.splice(i, 1);
        continue;
      }
      this.ctx.save();
      this.ctx.globalAlpha = Math.max(0, b.life);
      this.ctx.translate(b.x, b.y);
      this.ctx.rotate(b.rot);
      this.ctx.fillStyle = b.color;
      this.ctx.fillRect(-b.size / 2, -b.size / 2, b.size, b.size);
      this.ctx.restore();
    }

    this.ctx.globalAlpha = 1;
  }
}

export const particles = new ParticleOverlay();
