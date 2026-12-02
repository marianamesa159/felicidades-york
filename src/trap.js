/**
 * FASE 1: LA TRAMPA INICIAL
 * Maneja la física de huida del botón "NOOOO", insultos colombianos flotantes,
 * conteo persistente en Supabase/localStorage y explosión al 5to intento.
 */

import { COLOMBIAN_INSULTS } from './data.js';
import {
  MAX_NO_ATTEMPTS,
  computeNoButtonScale,
  computeSafeTeleportPosition,
  shouldNoButtonExplode,
} from './game-logic.js';
import { audioEngine } from './audio.js';
import { particles } from './particles.js';
import { saveNoAttempt } from './supabase-client.js';

export class TrapPhase {
  constructor({ onAccept }) {
    this.onAccept = onAccept;
    this.attempts = 0;
    this.lastHoverAt = 0;
    this.exploded = false;
    this.lastInsultIdx = -1;
  }

  init() {
    this.section = document.getElementById('phase-trap');
    this.btnYes = document.getElementById('btn-yes');
    this.btnNo = document.getElementById('btn-no');
    this.insultsLayer = document.getElementById('insults-layer');
    this.attemptsReadout = document.getElementById('trap-attempts-readout');

    if (!this.section || !this.btnYes || !this.btnNo) return;

    this.updateAttemptsReadout();

    // Efecto hover magnético sutil en el botón SIIIIII
    this.btnYes.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const rect = this.btnYes.getBoundingClientRect();
      const dx = ((e.clientX - (rect.left + rect.width / 2)) / rect.width) * 14;
      const dy = ((e.clientY - (rect.top + rect.height / 2)) / rect.height) * 10;
      this.btnYes.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.04)`;
    });

    this.btnYes.addEventListener('pointerleave', () => {
      this.btnYes.style.transform = '';
    });

    this.btnYes.addEventListener('click', () => {
      const rect = this.btnYes.getBoundingClientRect();
      particles.spawnExplosion(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        48,
        ['#e60000', '#d4af37', '#f2efe9', '#b30000']
      );
      audioEngine.unlock();
      audioEngine.playSfx('portal');
      this.onAccept();
    });

    // 1) Clic / toque directo
    this.btnNo.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.handleNoAttempt('click');
    });

    // 2) Pasar el cursor rápido con mouse
    this.btnNo.addEventListener('mouseenter', () => {
      if (window.matchMedia('(hover: none)').matches) return;
      this.handleNoAttempt('hover');
    });
  }

  pickInsult() {
    let idx = Math.floor(Math.random() * COLOMBIAN_INSULTS.length);
    if (idx === this.lastInsultIdx) {
      idx = (idx + 1) % COLOMBIAN_INSULTS.length;
    }
    this.lastInsultIdx = idx;
    return COLOMBIAN_INSULTS[idx];
  }

  handleNoAttempt(source = 'click') {
    if (this.exploded || !this.btnNo) return;

    const now = Date.now();
    if (source === 'hover' && now - this.lastHoverAt < 320) return;
    if (source === 'click' && now - this.lastHoverAt < 520) return;
    this.lastHoverAt = now;

    audioEngine.unlock();
    this.attempts += 1;
    const isExplosion = shouldNoButtonExplode(this.attempts);

    const rect = this.btnNo.getBoundingClientRect();
    const originX = rect.left + rect.width / 2;
    const originY = rect.top + rect.height / 2;

    this.spawnInsultPopup(this.pickInsult(), originX, originY);
    this.updateAttemptsReadout();
    saveNoAttempt(this.attempts, isExplosion);

    if (isExplosion) {
      this.explodeNoButton(originX, originY);
      return;
    }

    audioEngine.playSfx('spin');

    // Reducir tamaño progresivamente y teletransportar dentro de la pantalla
    const scale = computeNoButtonScale(this.attempts);
    const yesRect = this.btnYes.getBoundingClientRect();
    const pos = computeSafeTeleportPosition({
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      buttonWidth: Math.max(110, rect.width),
      buttonHeight: Math.max(46, rect.height),
      protectedZone: yesRect,
    });

    this.btnNo.classList.add('is-escaping');
    this.btnNo.style.position = 'fixed';
    this.btnNo.style.left = `${pos.x}px`;
    this.btnNo.style.top = `${pos.y}px`;
    this.btnNo.style.transform = `scale(${scale}) rotate(${(Math.random() - 0.5) * 14}deg)`;
    this.btnNo.style.zIndex = '40';

    // Pequeña chispa en el punto de salida
    particles.spawnExplosion(originX, originY, 12, ['#b30000', '#f2efe9']);
  }

  explodeNoButton(x, y) {
    this.exploded = true;
    audioEngine.playSfx('explosion');
    particles.spawnExplosion(x, y, 56, ['#e60000', '#b30000', '#d4af37', '#f2efe9']);

    // Sacudida breve de pantalla
    this.section.classList.add('is-shaking');
    setTimeout(() => this.section.classList.remove('is-shaking'), 360);

    // Eliminar botón NOOOO y dejar SIIIIII palpitando en el centro
    this.btnNo.remove();
    this.btnYes.classList.add('is-dominant-pulse');
  }

  spawnInsultPopup(text, x, y) {
    if (!this.insultsLayer) return;
    const el = document.createElement('div');
    el.className = 'insult-popup';
    el.textContent = text;
    el.setAttribute('role', 'status');

    const safeX = Math.max(90, Math.min(window.innerWidth - 90, x));
    const safeY = Math.max(60, Math.min(window.innerHeight - 70, y - 36));
    const tilt = ((Math.random() - 0.5) * 18).toFixed(1);

    el.style.left = `${safeX}px`;
    el.style.top = `${safeY}px`;
    el.style.setProperty('--tilt', `${tilt}deg`);

    this.insultsLayer.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 1750);
  }

  updateAttemptsReadout() {
    if (!this.attemptsReadout) return;
    if (this.attempts <= 0) {
      this.attemptsReadout.textContent = '';
      return;
    }
    this.attemptsReadout.textContent = `Intentos de escape: ${this.attempts} / ${MAX_NO_ATTEMPTS}`;
  }
}
