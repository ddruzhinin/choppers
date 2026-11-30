import assert from 'node:assert/strict';
import test from 'node:test';
import { computerCommand } from '../packages/game-core/computer.ts';
import { newMatch, step } from '../packages/game-core/duel.ts';

const idle = { x: 0, y: 0, fire: false };

function playRound(match, humanCommand = idle) {
  for (let tick = 0; tick < 600 && !match.delay; tick++) {
    step(match, [humanCommand, computerCommand(match)]);
  }
}

test('computer scores with ordinary projectiles against a stationary opponent', () => {
  const match = newMatch();
  const before = structuredClone(match);
  assert.equal(computerCommand(match).fire, true);
  assert.deepEqual(match, before);
  playRound(match);
  assert.deepEqual(match.score, [0, 1]);
});

test('computer holds fire when the island blocks an otherwise aligned shot', () => {
  const match = newMatch();
  for (const player of match.players) player.y = 230;
  assert.equal(computerCommand(match).fire, false);
});

test('computer leaves the firing lane against sustained fire and lands a hit', () => {
  const match = newMatch();
  playRound(match, { ...idle, fire: true });
  assert.deepEqual(match.score, [0, 1]);
  assert.ok(Math.abs(match.players[1].y - 175) > 13);
});

test('computer recovers from drift towards terrain and navigates out from below the island', () => {
  for (const position of [
    { x: 737, y: 380, vx: 4, vy: 4 },
    { x: 545, y: 230, vx: -4 },
    { x: 400, y: 290, vx: -4 }
  ]) {
    const match = newMatch();
    Object.assign(match.players[1], position);
    playRound(match);
    assert.deepEqual(match.score, [0, 1]);
  }
});
