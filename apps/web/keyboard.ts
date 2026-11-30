import type { Command } from '../../packages/game-core/duel.ts';

const keys = new Set<string>();
const bound = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);
let fireTapped = false;
let active = false;

window.addEventListener('keydown', event => {
  if (!active || !bound.has(event.code)) return;
  event.preventDefault();
  if (event.code === 'Space' && !keys.has('Space')) fireTapped = true;
  keys.add(event.code);
});
window.addEventListener('keyup', event => {
  if (!active || !bound.has(event.code)) return;
  event.preventDefault();
  keys.delete(event.code);
});

export function readCommand(): Command {
  const fire = keys.has('Space') || fireTapped;
  fireTapped = false;
  return {
    x: Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')),
    y: Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp')),
    fire
  };
}

export function clearInput() {
  keys.clear();
  fireTapped = false;
}

export function setKeyboardActive(enabled: boolean) {
  active = enabled;
  clearInput();
}
