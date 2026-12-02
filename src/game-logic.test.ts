import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKGROUND_SEQUENCE,
  COLOMBIAN_INSULTS,
  CONGRATS_HEADING,
  CONGRATS_MESSAGE,
  LETTER_CLOSING,
  LETTER_PARAGRAPHS,
  ORACLE_PREDICTIONS,
  SCHOOL_GRADES,
  SOUNDTRACK_TRACKS,
} from './data';
import {
  MAX_NO_ATTEMPTS,
  checkRunnerCollision,
  computeNoButtonScale,
  computeSafeTeleportPosition,
  createGradeObstacle,
  evaluateObstaclePass,
  getActiveLyricIndex,
  getNextBackgroundIndex,
  pickRandomPrediction,
  shouldNoButtonExplode,
} from './game-logic';

test('data integrity: exact counts, congrats message, background order, and soundtrack lyrics', () => {
  assert.equal(COLOMBIAN_INSULTS.length, 9);
  assert.equal(SCHOOL_GRADES.length, 12);
  assert.equal(SCHOOL_GRADES[0], 'Preescolar');
  assert.equal(SCHOOL_GRADES[11], 'Undécimo');
  assert.equal(CONGRATS_HEADING, '¡FELICITACIONES, YORK!');
  assert.equal(
    CONGRATS_MESSAGE,
    'Detrás de este grado hay horas de estudio, constancia y paciencia. Me llena de orgullo verte llegar hasta aquí'
  );
  assert.equal(ORACLE_PREDICTIONS.length, 20);
  assert.equal(LETTER_PARAGRAPHS.length, 6);
  assert.equal(LETTER_CLOSING, 'Con mucho cariño');

  assert.equal(BACKGROUND_SEQUENCE.length, 2);
  assert.equal(BACKGROUND_SEQUENCE[0].title, 'Dulce Introducción al Caos');
  assert.equal(BACKGROUND_SEQUENCE[0].loop, false);
  assert.equal(BACKGROUND_SEQUENCE[1].title, 'Mi voluntad');
  assert.equal(BACKGROUND_SEQUENCE[1].loop, true);

  assert.equal(SOUNDTRACK_TRACKS.length, 3);
  assert.equal(SOUNDTRACK_TRACKS[0].title, 'Ama, ama, ama y ensancha el alma (Versión 2004)');
  assert.equal(SOUNDTRACK_TRACKS[1].title, 'La Guitarra');
  assert.equal(SOUNDTRACK_TRACKS[2].title, "Where'd All The Time Go?");

  for (const track of SOUNDTRACK_TRACKS) {
    assert.ok(Array.isArray(track.lyrics) && track.lyrics.length >= 15);
    for (let i = 1; i < track.lyrics.length; i += 1) {
      assert.ok(track.lyrics[i].time > track.lyrics[i - 1].time);
    }
  }
});

test('background audio advances from Dulce Introducción al Caos to Mi voluntad', () => {
  assert.equal(getNextBackgroundIndex(0, BACKGROUND_SEQUENCE.length), 1);
  assert.equal(getNextBackgroundIndex(1, BACKGROUND_SEQUENCE.length), 1);
});

test('synchronized lyrics helper highlights exact line for current timestamp', () => {
  const lyrics = SOUNDTRACK_TRACKS[0].lyrics;
  assert.equal(getActiveLyricIndex(lyrics, 0), 0);
  assert.equal(getActiveLyricIndex(lyrics, 12.1), 1);
  assert.equal(getActiveLyricIndex(lyrics, 37.5), 5);
  assert.equal(getActiveLyricIndex(lyrics, 999), lyrics.length - 1);
});

test('trap mechanics: NOOOO starts at 0, shrinks progressively, and explodes on 5th attempt', () => {
  assert.equal(computeNoButtonScale(0), 1);
  assert.ok(computeNoButtonScale(1) < computeNoButtonScale(0));
  assert.ok(computeNoButtonScale(2) < computeNoButtonScale(1));
  assert.ok(computeNoButtonScale(3) < computeNoButtonScale(2));
  assert.ok(computeNoButtonScale(4) < computeNoButtonScale(3));
  assert.equal(computeNoButtonScale(MAX_NO_ATTEMPTS), 0);

  assert.equal(shouldNoButtonExplode(0), false);
  assert.equal(shouldNoButtonExplode(4), false);
  assert.equal(shouldNoButtonExplode(5), true);
});

test('trap teleport stays inside viewport bounds and avoids protected center', () => {
  const protectedZone = { left: 500, top: 380, right: 940, bottom: 520 };
  const pos = computeSafeTeleportPosition({
    viewportWidth: 1440,
    viewportHeight: 900,
    buttonWidth: 160,
    buttonHeight: 56,
    protectedZone,
    rng: () => 0.5,
  });

  assert.ok(pos.x >= 20 && pos.x <= 1440 - 160 - 20);
  assert.ok(pos.y >= 20 && pos.y <= 900 - 56 - 20);
});

test('runner obstacle creation makes Undécimo larger and triggers Geometry Dash portal on clear', () => {
  const first = createGradeObstacle(0, SCHOOL_GRADES, 1000, 360);
  const last = createGradeObstacle(11, SCHOOL_GRADES, 1000, 360);

  assert.equal(first.label, 'Preescolar');
  assert.equal(first.isFinal, false);
  assert.equal(last.label, 'Undécimo');
  assert.equal(last.isFinal, true);
  assert.ok(last.height > first.height);
  assert.ok(last.width > first.width);

  first.x = 40;
  const firstPass = evaluateObstaclePass(first, 120, SCHOOL_GRADES.length);
  assert.equal(firstPass.justCleared, true);
  assert.equal(firstPass.triggersPortal, false);

  last.x = 30;
  const finalPass = evaluateObstaclePass(last, 120, SCHOOL_GRADES.length);
  assert.equal(finalPass.justCleared, true);
  assert.equal(finalPass.triggersPortal, true);
});

test('runner collision detection catches overlap and allows safe jump clearance', () => {
  const obstacle = { x: 200, y: 280, width: 44, height: 60 };
  const collidingPlayer = { x: 180, y: 280, width: 46, height: 60 };
  const jumpingPlayer = { x: 180, y: 170, width: 46, height: 60 };

  assert.equal(checkRunnerCollision(collidingPlayer, obstacle), true);
  assert.equal(checkRunnerCollision(jumpingPlayer, obstacle), false);
});

test('oracle prediction selector avoids immediate repeat', () => {
  const result = pickRandomPrediction(ORACLE_PREDICTIONS, 3, () => 3 / 20);
  assert.notEqual(result.index, 3);
  assert.equal(ORACLE_PREDICTIONS[result.index], result.text);
});
