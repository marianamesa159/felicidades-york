/**
 * Orquestador principal de la experiencia de graduación de York.
 */

import { audioEngine } from './audio.js';
import { particles } from './particles.js';
import { markGameCompleted } from './supabase-client.js';
import { TrapPhase } from './trap.js';
import { GraduationDinoGame } from './dino-game.js';
import { GraduationHub } from './hub.js';

async function bootstrap() {
  particles.init();
  audioEngine.init();

  const mainPhases = {
    trap: document.getElementById('phase-trap'),
    game: document.getElementById('phase-game'),
    congrats: document.getElementById('phase-congrats'),
    hub: document.getElementById('phase-hub'),
  };

  let gameInstance = null;
  let hubInstance = null;

  function setActivePhase(phase, subView = 'menu') {
    document.body.dataset.phase = phase;
    Object.entries(mainPhases).forEach(([key, el]) => {
      if (!el) return;
      const isTarget = key === phase;
      el.hidden = !isTarget;
      el.classList.toggle('is-active-phase', isTarget);
    });

    // Ocultar vistas secundarias del Hub al cambiar de fase principal
    ['view-letter', 'view-oracle', 'view-soundtrack'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && phase !== 'hub') {
        el.hidden = true;
        el.classList.remove('is-active-phase');
      }
    });

    if (phase === 'trap') {
      document.body.dataset.state = 'title';
      particles.setPaused(false);
      particles.enableCelebrationConfetti(false);
    } else if (phase === 'game') {
      document.body.dataset.state = 'playing';
      particles.setPaused(true);
      particles.enableCelebrationConfetti(false);
      gameInstance.start();
    } else if (phase === 'congrats') {
      document.body.dataset.state = 'congrats';
      particles.setPaused(false);
      particles.enableCelebrationConfetti(true);
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight * 0.36;
      particles.spawnExplosion(cx, cy, 52, ['#d4af37', '#e60000', '#f2efe9']);
      setTimeout(() => {
        particles.spawnExplosion(cx - 120, cy + 40, 28, ['#d4af37', '#f2efe9']);
        particles.spawnExplosion(cx + 120, cy + 40, 28, ['#d4af37', '#e60000']);
      }, 260);
    } else if (phase === 'hub') {
      document.body.dataset.state = 'hub';
      particles.setPaused(false);
      hubInstance.enter(subView);
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  const trapInstance = new TrapPhase({
    onAccept: () => {
      setActivePhase('game');
    },
  });

  gameInstance = new GraduationDinoGame({
    onVictory: () => {
      markGameCompleted();
      setActivePhase('congrats');
    },
  });

  hubInstance = new GraduationHub();

  trapInstance.init();
  gameInstance.init();
  hubInstance.init();

  const btnCongratsNext = document.getElementById('btn-congrats-next');
  if (btnCongratsNext) {
    btnCongratsNext.addEventListener('click', () => {
      audioEngine.unlock();
      audioEngine.playSfx('portal');
      particles.spawnExplosion(
        window.innerWidth / 2,
        window.innerHeight / 2,
        36,
        ['#d4af37', '#e60000', '#f2efe9']
      );
      setActivePhase('hub', 'menu');
    });
  }

  const params = new URLSearchParams(window.location.search);
  const requestedPhase = params.get('phase');
  if (requestedPhase === 'congrats') {
    setActivePhase('congrats');
  } else if (requestedPhase === 'hub') {
    const zone = params.get('zone');
    const subView =
      zone === 'letter' || zone === 'oracle' || zone === 'soundtrack' ? zone : 'menu';
    setActivePhase('hub', subView);
  } else if (params.get('autostart') === '1') {
    setActivePhase('game');
  } else {
    setActivePhase('trap');
  }
}

document.addEventListener('DOMContentLoaded', bootstrap);
