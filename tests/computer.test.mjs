import assert from 'node:assert/strict';
import test from 'node:test';
import { computerCommand, createComputerController } from '../packages/game-core/computer.ts';
import { HZ, newMatch, step } from '../packages/game-core/duel.ts';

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

test('the human can score the first five points with ordinary shots from spawn', () => {
  const match = newMatch();
  const command = createComputerController();
  for (let point = 1; point <= 5; point++) {
    for (let tick = 0; tick < HZ * 1.5 && !match.delay; tick++) {
      step(match, [{ ...idle, fire: true }, command(match)]);
    }
    assert.deepEqual(match.score, [point, 0]);
    while (match.delay) step(match, [idle, command(match)]);
  }
});

test('the opening computer waits before reacting, uses less thrust and can misjudge a shot', () => {
  const match = newMatch();
  const command = createComputerController();
  match.players[0].y -= 18;
  for (let tick = 0; tick < HZ * 1.5; tick++) {
    assert.deepEqual(command(match), idle);
  }

  assert.equal(computerCommand(match).fire, false);
  const first = command(match);
  assert.equal(first.fire, true);
  assert.ok(Math.abs(first.x) <= 0.2 && Math.abs(first.y) <= 0.2);
  match.players[0].y += 100;
  for (let tick = 1; tick < HZ / 2; tick++) {
    assert.deepEqual(command(match), { ...first, fire: false });
  }
  assert.equal(command(match).fire, false);
});

test('each human point improves computer reaction and thrust until full difficulty at eight', () => {
  let previousWait = Infinity;
  let previousThrust = 0;
  for (let score = 0; score <= 8; score++) {
    const match = newMatch();
    match.score[0] = score;
    match.players[0].y -= 18;
    const command = createComputerController();

    let wait = 0;
    let first = command(match);
    while (wait < HZ * 1.5 && !first.x && !first.y && !first.fire) {
      wait++;
      first = command(match);
    }

    const thrust = Math.max(Math.abs(first.x), Math.abs(first.y));
    assert.ok(wait < previousWait);
    assert.ok(thrust > previousThrust);
    previousWait = wait;
    previousThrust = thrust;

    if (score === 4) assert.equal(first.fire, false, 'by mid-match the computer rejects the wide shot');
    if (score === 8) {
      assert.equal(wait, 0);
      assert.deepEqual(first, computerCommand(match));
    }
  }
});
