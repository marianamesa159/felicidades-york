/**
 * FASE 3: EL MURO DE YORK Y SUS VISTAS INDEPENDIENTES
 * - Menú Hub principal con acceso animado a 3 interfaces completamente distintas.
 * - Vista A: La Carta para York (diseño editorial de libreta).
 * - Vista B: El Oráculo del Futuro (diseño teatral oscuro/dorado con carta 3D, sin historial).
 * - Vista C: Soundtrack (interfaz estilo Spotify con las 3 canciones y letra sincronizada paso a paso).
 */

import {
  LETTER_CLOSING,
  LETTER_PARAGRAPHS,
  ORACLE_PREDICTIONS,
  SOUNDTRACK_TRACKS,
} from './data.js';
import { getActiveLyricIndex, pickRandomPrediction } from './game-logic.js';
import { audioEngine } from './audio.js';
import { particles } from './particles.js';

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function buildAlbumCoverSvg(track) {
  const { bg1, bg2, accent, badge, motif } = track.coverPalette;
  let artwork = '';
  if (motif === 'sunburst') {
    artwork = `
      <circle cx="80" cy="76" r="36" fill="none" stroke="${accent}" stroke-width="2.5" opacity="0.9"/>
      <circle cx="80" cy="76" r="18" fill="${accent}" opacity="0.22"/>
      <path d="M80 26 L80 46 M80 106 L80 126 M30 76 L50 76 M110 76 L130 76 M45 41 L59 55 M101 97 L115 111 M115 41 L101 55 M59 97 L45 111" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>
    `;
  } else if (motif === 'waves') {
    artwork = `
      <path d="M22 92 Q50 56 80 82 T138 66" fill="none" stroke="${accent}" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M22 108 Q50 72 80 98 T138 82" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.55" stroke-linecap="round"/>
      <circle cx="114" cy="44" r="14" fill="${accent}" opacity="0.85"/>
    `;
  } else {
    artwork = `
      <circle cx="80" cy="74" r="38" fill="none" stroke="${accent}" stroke-width="2.5" opacity="0.85"/>
      <line x1="80" y1="74" x2="80" y2="48" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
      <line x1="80" y1="74" x2="102" y2="86" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="80" cy="74" r="4" fill="${accent}"/>
    `;
  }

  return `
    <svg class="album-cover-svg" viewBox="0 0 160 160" aria-hidden="true">
      <defs>
        <linearGradient id="grad-${track.id}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${bg1}"/>
          <stop offset="100%" stop-color="${bg2}"/>
        </linearGradient>
      </defs>
      <rect width="160" height="160" rx="8" fill="url(#grad-${track.id})"/>
      ${artwork}
      <text x="14" y="142" fill="#ffffff" font-family="'Plus Jakarta Sans', sans-serif" font-size="10" font-weight="700" letter-spacing="1.4" opacity="0.88">${badge}</text>
    </svg>
  `;
}

export class GraduationHub {
  constructor() {
    this.currentView = 'menu'; // 'menu' | 'letter' | 'oracle' | 'soundtrack'
    this.lastPredictionIndex = -1;
    this.isSpinningOracle = false;
    this.renderedLyricsTrackId = null;
    this.lastActiveLyricIdx = -1;
  }

  init() {
    this.views = {
      menu: document.getElementById('phase-hub'),
      letter: document.getElementById('view-letter'),
      oracle: document.getElementById('view-oracle'),
      soundtrack: document.getElementById('view-soundtrack'),
    };

    this.initNavigation();
    this.initLetterView();
    this.initOracleView();
    this.initSpotifyView();
  }

  enter(initialSubView = 'menu') {
    this.openView(initialSubView);
  }

  openView(viewKey) {
    const targetKey = this.views[viewKey] ? viewKey : 'menu';
    const leavingSoundtrack =
      this.currentView === 'soundtrack' && targetKey !== 'soundtrack';
    this.currentView = targetKey;

    if (leavingSoundtrack) {
      audioEngine.pauseSpotify();
    }

    Object.entries(this.views).forEach(([key, el]) => {
      if (!el) return;
      const active = key === targetKey;
      el.hidden = !active;
      el.classList.toggle('is-active-phase', active);
      if (active) {
        el.classList.remove('view-transition-in');
        void el.offsetWidth;
        el.classList.add('view-transition-in');
      }
    });

    document.body.dataset.subview = targetKey;
    particles.enableCelebrationConfetti(targetKey === 'menu');

    if (targetKey === 'letter') {
      this.animateLetterLines();
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  initNavigation() {
    document.querySelectorAll('[data-open-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-open-view');
        if (target) this.openView(target);
      });
    });

    document.querySelectorAll('[data-back-hub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openView('menu');
      });
    });
  }

  /* ========================================================================
   * VISTA A: LA CARTA PARA YORK (TEXTO LITERAL)
   * ======================================================================== */
  initLetterView() {
    this.letterBodyEl = document.getElementById('letter-body');
    if (!this.letterBodyEl) return;

    this.letterBodyEl.innerHTML = '';
    LETTER_PARAGRAPHS.forEach((paragraph, idx) => {
      const p = document.createElement('p');
      p.className = 'letter-paragraph';
      p.style.setProperty('--stagger', `${idx * 110}ms`);
      p.textContent = paragraph;
      this.letterBodyEl.appendChild(p);
    });

    const closing = document.createElement('p');
    closing.className = 'letter-closing';
    closing.style.setProperty('--stagger', `${LETTER_PARAGRAPHS.length * 110}ms`);
    const strong = document.createElement('strong');
    strong.textContent = LETTER_CLOSING;
    closing.appendChild(strong);
    this.letterBodyEl.appendChild(closing);
  }

  animateLetterLines() {
    if (!this.letterBodyEl) return;
    const lines = this.letterBodyEl.querySelectorAll('.letter-paragraph, .letter-closing');
    lines.forEach((el) => {
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    });
  }

  /* ========================================================================
   * VISTA B: ORÁCULO DE PREDICCIONES (SIN HISTORIAL)
   * ======================================================================== */
  initOracleView() {
    this.oracleBtn = document.getElementById('btn-oracle-spin');
    this.oracleCard = document.getElementById('oracle-tarot-card');
    this.oracleTicker = document.getElementById('oracle-reel-ticker');
    this.oracleResultText = document.getElementById('oracle-result-text');

    if (this.oracleBtn) {
      this.oracleBtn.addEventListener('click', () => this.spinOracle());
    }
  }

  spinOracle() {
    if (this.isSpinningOracle) return;
    this.isSpinningOracle = true;
    audioEngine.unlock();

    if (this.oracleBtn) {
      this.oracleBtn.disabled = true;
      this.oracleBtn.textContent = 'Consultando al destino...';
    }
    if (this.oracleCard) {
      this.oracleCard.classList.remove('is-flipped');
      this.oracleCard.classList.add('is-spinning');
    }

    let ticks = 0;
    const totalTicks = 18;
    const tickerInterval = setInterval(() => {
      ticks += 1;
      const preview =
        ORACLE_PREDICTIONS[Math.floor(Math.random() * ORACLE_PREDICTIONS.length)];
      if (this.oracleTicker) {
        this.oracleTicker.textContent = preview;
      }
      audioEngine.playSfx('spin');

      if (ticks >= totalTicks) {
        clearInterval(tickerInterval);
        this.revealOraclePrediction();
      }
    }, 80);
  }

  revealOraclePrediction() {
    const picked = pickRandomPrediction(ORACLE_PREDICTIONS, this.lastPredictionIndex);
    this.lastPredictionIndex = picked.index;

    if (this.oracleCard) {
      this.oracleCard.classList.remove('is-spinning');
      this.oracleCard.classList.add('is-flipped');
      const rect = this.oracleCard.getBoundingClientRect();
      particles.spawnExplosion(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
        48,
        ['#d4af37', '#e60000', '#f2efe9']
      );
    }

    if (this.oracleTicker) {
      this.oracleTicker.textContent = 'Destino sellado';
    }
    if (this.oracleResultText) {
      this.oracleResultText.textContent = picked.text;
    }

    audioEngine.playSfx('reveal');

    this.isSpinningOracle = false;
    if (this.oracleBtn) {
      this.oracleBtn.disabled = false;
      this.oracleBtn.textContent = 'Volver a tirar';
    }
  }

  /* ========================================================================
   * VISTA C: SOUNDTRACK ESTILO SPOTIFY + LETRA SINCRONIZADA PASO A PASO
   * ======================================================================== */
  initSpotifyView() {
    this.spCoverBox = document.getElementById('sp-cover-art');
    this.spTitle = document.getElementById('sp-track-title');
    this.spArtist = document.getElementById('sp-track-artist');
    this.spAlbum = document.getElementById('sp-track-album');
    this.spProgressBar = document.getElementById('sp-progress-bar');
    this.spProgressFill = document.getElementById('sp-progress-fill');
    this.spTimeCurrent = document.getElementById('sp-time-current');
    this.spTimeTotal = document.getElementById('sp-time-total');
    this.spPlayBtn = document.getElementById('sp-btn-play');
    this.spPrevBtn = document.getElementById('sp-btn-prev');
    this.spNextBtn = document.getElementById('sp-btn-next');
    this.spTrackList = document.getElementById('sp-track-list');

    this.spLyricsHeading = document.getElementById('sp-lyrics-song-heading');
    this.spLyricsViewport = document.getElementById('sp-lyrics-viewport');
    this.spLyricsList = document.getElementById('sp-lyrics-list');

    if (this.spTrackList) {
      this.spTrackList.innerHTML = '';
      SOUNDTRACK_TRACKS.forEach((track, idx) => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sp-track-row';
        btn.style.setProperty('--row-delay', `${idx * 80}ms`);
        btn.dataset.trackIdx = String(idx);

        const num = document.createElement('span');
        num.className = 'sp-row-index';
        num.textContent = String(idx + 1);

        const thumb = document.createElement('span');
        thumb.className = 'sp-row-thumb';
        thumb.innerHTML = buildAlbumCoverSvg(track);

        const info = document.createElement('span');
        info.className = 'sp-row-info';
        const titleEl = document.createElement('strong');
        titleEl.textContent = track.title;
        const subEl = document.createElement('small');
        subEl.textContent = track.artist;
        info.appendChild(titleEl);
        info.appendChild(subEl);

        const albumCol = document.createElement('span');
        albumCol.className = 'sp-row-album';
        albumCol.textContent = `${track.album} (${track.year})`;

        const dur = document.createElement('span');
        dur.className = 'sp-row-duration';
        dur.textContent = track.durationLabel;

        btn.appendChild(num);
        btn.appendChild(thumb);
        btn.appendChild(info);
        btn.appendChild(albumCol);
        btn.appendChild(dur);

        btn.addEventListener('click', () => {
          audioEngine.playSpotifyTrack(idx);
        });

        li.appendChild(btn);
        this.spTrackList.appendChild(li);
      });
    }

    if (this.spPlayBtn) {
      this.spPlayBtn.addEventListener('click', () => {
        audioEngine.toggleSpotifyPlay();
      });
    }

    if (this.spPrevBtn) {
      this.spPrevBtn.addEventListener('click', () => {
        const { trackIndex } = audioEngine.getSpotifyState();
        const prev =
          (trackIndex - 1 + SOUNDTRACK_TRACKS.length) % SOUNDTRACK_TRACKS.length;
        audioEngine.playSpotifyTrack(prev);
      });
    }

    if (this.spNextBtn) {
      this.spNextBtn.addEventListener('click', () => {
        const { trackIndex } = audioEngine.getSpotifyState();
        const next = (trackIndex + 1) % SOUNDTRACK_TRACKS.length;
        audioEngine.playSpotifyTrack(next);
      });
    }

    if (this.spProgressBar) {
      this.spProgressBar.addEventListener('click', (e) => {
        const rect = this.spProgressBar.getBoundingClientRect();
        const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
        audioEngine.seekSpotify(ratio);
      });
    }

    audioEngine.subscribe(() => this.syncSpotifyUI());
    this.syncSpotifyUI();
  }

  renderLyricsForTrack(track) {
    if (!this.spLyricsList) return;
    this.renderedLyricsTrackId = track.id;
    this.lastActiveLyricIdx = -1;
    this.spLyricsList.innerHTML = '';

    if (this.spLyricsHeading) {
      this.spLyricsHeading.textContent = track.title;
    }

    (track.lyrics || []).forEach((line, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sp-lyric-line is-upcoming';
      btn.dataset.lyricIdx = String(idx);
      btn.dataset.time = String(line.time);
      btn.textContent = line.text;

      btn.addEventListener('click', () => {
        audioEngine.seekSpotifyTime(line.time);
      });

      li.appendChild(btn);
      this.spLyricsList.appendChild(li);
    });

    if (this.spLyricsViewport) {
      this.spLyricsViewport.scrollTop = 0;
    }
  }

  syncLyricsUI(track, currentTime) {
    if (!this.spLyricsList) return;

    if (this.renderedLyricsTrackId !== track.id) {
      this.renderLyricsForTrack(track);
    }

    const activeIdx = getActiveLyricIndex(track.lyrics || [], currentTime);
    const lines = this.spLyricsList.querySelectorAll('.sp-lyric-line');

    lines.forEach((btn, idx) => {
      btn.classList.toggle('is-active', idx === activeIdx);
      btn.classList.toggle('is-past', idx < activeIdx);
      btn.classList.toggle('is-upcoming', idx > activeIdx);
      btn.setAttribute('aria-current', idx === activeIdx ? 'true' : 'false');
    });

    if (
      activeIdx !== this.lastActiveLyricIdx &&
      activeIdx >= 0 &&
      lines[activeIdx] &&
      this.spLyricsViewport
    ) {
      this.lastActiveLyricIdx = activeIdx;
      const activeEl = lines[activeIdx];
      const viewport = this.spLyricsViewport;
      const targetTop =
        activeEl.offsetTop - viewport.clientHeight / 2 + activeEl.clientHeight / 2;
      viewport.scrollTo({
        top: Math.max(0, targetTop),
        behavior: 'smooth',
      });
    }
  }

  syncSpotifyUI() {
    const { track, trackIndex, playing, currentTime, duration } =
      audioEngine.getSpotifyState();

    if (this.spCoverBox) {
      if (this.spCoverBox.dataset.trackId !== track.id) {
        this.spCoverBox.dataset.trackId = track.id;
        this.spCoverBox.innerHTML = buildAlbumCoverSvg(track);
      }
      this.spCoverBox.classList.toggle('is-playing', playing);
    }

    if (this.spTitle) this.spTitle.textContent = track.title;
    if (this.spArtist) this.spArtist.textContent = track.artist;
    if (this.spAlbum) this.spAlbum.textContent = `${track.album} · ${track.year}`;

    if (this.spTimeCurrent) this.spTimeCurrent.textContent = formatTime(currentTime);
    if (this.spTimeTotal) {
      this.spTimeTotal.textContent =
        duration > 0 ? formatTime(duration) : track.durationLabel;
    }

    const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
    if (this.spProgressFill) {
      this.spProgressFill.style.width = `${pct.toFixed(1)}%`;
    }

    if (this.spPlayBtn) {
      this.spPlayBtn.setAttribute(
        'aria-label',
        playing ? 'Pausar canción' : 'Reproducir canción'
      );
      this.spPlayBtn.classList.toggle('is-playing', playing);
    }

    if (this.spTrackList) {
      const rows = this.spTrackList.querySelectorAll('.sp-track-row');
      rows.forEach((row, idx) => {
        const active = idx === trackIndex;
        row.classList.toggle('is-active', active);
        row.classList.toggle('is-playing', active && playing);
      });
    }

    this.syncLyricsUI(track, currentTime);
  }
}
