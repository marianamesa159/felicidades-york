/**
 * Sistema de Audio Real:
 * - Música de fondo secuencial global:
 *   1) Primero suena "Extremoduro - Dulce Introducción al Caos".
 *   2) Al finalizar, prosigue automáticamente "Extremoduro - Mi voluntad" en bucle continuo.
 * - Al reproducir cualquiera de las 3 canciones en Soundtrack (estilo Spotify),
 *   pausa automáticamente la música de fondo y la reanuda al pausar o salir de Soundtrack.
 */

import { BACKGROUND_SEQUENCE, SOUNDTRACK_TRACKS } from './data.js';
import { getNextBackgroundIndex } from './game-logic.js';

class AppAudioManager {
  constructor() {
    this.bgEl = null;
    this.playerAudio = null;
    this.sfxCtx = null;

    this.bgIndex = 0;
    this.isMuted = false;
    this.isUnlocked = false;
    this.spotifyPlaying = false;
    this.currentTrackIndex = 0;

    this.listeners = new Set();
  }

  init() {
    this.bgEl = document.getElementById('audio-bg-player');
    this.toggleBtn = document.getElementById('audio-toggle-btn');
    this.toggleLabel = document.getElementById('audio-toggle-label');

    if (this.bgEl) {
      const initialBg = BACKGROUND_SEQUENCE[0];
      this.bgEl.src = initialBg.src;
      this.bgEl.loop = Boolean(initialBg.loop);
      this.bgEl.volume = 0.42;

      this.bgEl.addEventListener('ended', () => {
        const nextBgIdx = getNextBackgroundIndex(this.bgIndex, BACKGROUND_SEQUENCE.length);
        if (nextBgIdx !== this.bgIndex) {
          this.bgIndex = nextBgIdx;
          const nextTrack = BACKGROUND_SEQUENCE[this.bgIndex];
          this.bgEl.src = nextTrack.src;
          this.bgEl.loop = Boolean(nextTrack.loop);
          this.bgEl.currentTime = 0;
          if (this.isUnlocked && !this.isMuted && !this.spotifyPlaying) {
            this.bgEl.play().catch(() => {});
          }
          this.notify();
        }
      });
    }

    this.playerAudio = new Audio();
    this.playerAudio.preload = 'metadata';
    this.playerAudio.volume = 0.78;
    this.playerAudio.src = SOUNDTRACK_TRACKS[0].src;

    this.playerAudio.addEventListener('timeupdate', () => this.notify());
    this.playerAudio.addEventListener('loadedmetadata', () => this.notify());
    this.playerAudio.addEventListener('ended', () => {
      const next = (this.currentTrackIndex + 1) % SOUNDTRACK_TRACKS.length;
      this.playSpotifyTrack(next);
    });

    if (this.toggleBtn) {
      this.toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!this.isUnlocked) {
          this.unlock();
          this.isMuted = false;
        } else {
          this.toggleMute();
        }
        this.updateToggleUI();
      });
    }

    const unlockOnce = () => {
      if (!this.isUnlocked) {
        this.unlock();
      }
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    this.updateToggleUI();
  }

  unlock() {
    this.isUnlocked = true;
    if (!this.isMuted && !this.spotifyPlaying) {
      this.playBackground();
    }
    this.updateToggleUI();
  }

  playBackground() {
    if (!this.bgEl || this.isMuted || this.spotifyPlaying) return;
    this.bgEl.muted = false;
    this.bgEl.volume = 0.42;
    this.bgEl.play().catch(() => {});
  }

  pauseBackground() {
    if (!this.bgEl) return;
    this.bgEl.pause();
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.bgEl) this.bgEl.muted = this.isMuted;
    if (this.playerAudio) this.playerAudio.muted = this.isMuted;

    if (this.isMuted) {
      this.pauseBackground();
    } else if (!this.spotifyPlaying) {
      this.playBackground();
    }

    this.updateToggleUI();
    this.notify();
  }

  updateToggleUI() {
    if (!this.toggleBtn) return;
    const active = this.isUnlocked && !this.isMuted;
    this.toggleBtn.classList.toggle('is-active', active);
    this.toggleBtn.classList.toggle('is-muted', !active);
    this.toggleBtn.setAttribute('aria-pressed', String(active));
    this.toggleBtn.setAttribute(
      'aria-label',
      active ? 'Silenciar sonido' : 'Activar sonido'
    );
    if (this.toggleLabel) {
      this.toggleLabel.textContent = active ? 'Sonido ON' : 'Silenciado';
    }
  }

  selectSpotifyTrack(index) {
    const safeIdx =
      ((index % SOUNDTRACK_TRACKS.length) + SOUNDTRACK_TRACKS.length) %
      SOUNDTRACK_TRACKS.length;
    if (
      safeIdx !== this.currentTrackIndex ||
      !this.playerAudio.src.includes(SOUNDTRACK_TRACKS[safeIdx].src.slice(-20))
    ) {
      this.currentTrackIndex = safeIdx;
      this.playerAudio.src = SOUNDTRACK_TRACKS[safeIdx].src;
      this.playerAudio.currentTime = 0;
    }
    this.notify();
  }

  async playSpotifyTrack(index = this.currentTrackIndex) {
    this.isUnlocked = true;
    this.selectSpotifyTrack(index);
    this.pauseBackground();
    this.spotifyPlaying = true;
    this.playerAudio.muted = this.isMuted;
    try {
      await this.playerAudio.play();
    } catch {
      // Silencio seguro si el navegador bloquea antes de interacción
    }
    this.updateToggleUI();
    this.notify();
  }

  pauseSpotify() {
    this.spotifyPlaying = false;
    if (this.playerAudio) {
      this.playerAudio.pause();
    }
    if (this.isUnlocked && !this.isMuted) {
      this.playBackground();
    }
    this.notify();
  }

  toggleSpotifyPlay() {
    if (this.spotifyPlaying) {
      this.pauseSpotify();
    } else {
      this.playSpotifyTrack(this.currentTrackIndex);
    }
  }

  seekSpotify(ratio) {
    if (
      !this.playerAudio ||
      !Number.isFinite(this.playerAudio.duration) ||
      this.playerAudio.duration <= 0
    ) {
      return;
    }
    const clamped = Math.max(0, Math.min(1, ratio));
    this.playerAudio.currentTime = clamped * this.playerAudio.duration;
    this.notify();
  }

  async seekSpotifyTime(seconds) {
    if (!this.playerAudio || !Number.isFinite(seconds) || seconds < 0) return;
    this.playerAudio.currentTime = seconds;
    if (!this.spotifyPlaying) {
      await this.playSpotifyTrack(this.currentTrackIndex);
    } else {
      this.notify();
    }
  }

  getSpotifyState() {
    const track = SOUNDTRACK_TRACKS[this.currentTrackIndex] || SOUNDTRACK_TRACKS[0];
    const duration =
      this.playerAudio && Number.isFinite(this.playerAudio.duration)
        ? this.playerAudio.duration
        : 0;
    const currentTime = this.playerAudio ? this.playerAudio.currentTime || 0 : 0;
    return {
      track,
      trackIndex: this.currentTrackIndex,
      playing: this.spotifyPlaying && !this.isMuted,
      currentTime,
      duration,
    };
  }

  getBackgroundState() {
    return {
      bgIndex: this.bgIndex,
      track: BACKGROUND_SEQUENCE[this.bgIndex] || BACKGROUND_SEQUENCE[0],
      paused: this.bgEl ? this.bgEl.paused : true,
    };
  }

  ensureSfxCtx() {
    if (this.sfxCtx) return this.sfxCtx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    this.sfxCtx = new Ctx();
    return this.sfxCtx;
  }

  playSfx(type) {
    if (this.isMuted) return;
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'jump') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.08);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === 'clear') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(783.99, now + 0.05);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === 'crash' || type === 'explosion') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.24);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (type === 'portal') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.exponentialRampToValueAtTime(990, now + 0.5);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.start(now);
      osc.stop(now + 0.56);
    } else if (type === 'spin') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(360 + Math.random() * 120, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.045);
    } else if (type === 'reveal') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(330, now);
      osc.frequency.setValueAtTime(440, now + 0.08);
      osc.frequency.setValueAtTime(660, now + 0.16);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.start(now);
      osc.stop(now + 0.44);
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    this.listeners.forEach((fn) => fn(this));
  }
}

export const audioEngine = new AppAudioManager();
