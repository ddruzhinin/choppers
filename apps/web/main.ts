import { readCommands, clearInput } from './keyboard.ts';
import { HZ, newMatch, step } from '../../packages/game-core/duel.ts';
import { createTouchscreen, combineCommands } from './touchscreen.ts';
import { createClouds, draw } from './render.ts';

const canvas = document.querySelector('canvas')!;
const touch = createTouchscreen(document.body, [document.querySelector('button')!]);
const ctx = canvas.getContext('2d')!;
const score = document.querySelector('output')!;
let match = newMatch();
let clouds = createClouds();
let last = performance.now();
let accumulated = 0;
function resetClock() {
  clearInput();
  touch.clearInput();
  last = performance.now();
  accumulated = 0;
}
window.addEventListener('blur', resetClock);
document.addEventListener('visibilitychange', resetClock);
document.querySelector('button')!.onclick = () => {
  match = newMatch();
  clouds = createClouds();
  resetClock();
};
function frame(now: number) {
  accumulated += Math.min(100, Math.max(0, now-last));
  last = now;
  while (accumulated >= 1000/HZ) {
    const commands = readCommands();
    commands[1] = combineCommands(commands[1], touch.readCommand());
    step(match,commands);
    accumulated -= 1000/HZ;
  }
  draw(ctx, match, clouds);
  score.value = match.score.join(' – ');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
