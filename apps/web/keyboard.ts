import type { Command } from '../../packages/game-core/duel.ts';

const keys = new Set<string>();
const taps = new Set<string>();
const bindings = [
  ['KeyA','KeyD','KeyW','KeyS','KeyF'],
  ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Slash']
];
const bound = new Set(bindings.flat());
function command([left,right,up,down,fire]: string[]) {
  const tapped = taps.delete(fire);
  return { x: Number(keys.has(right))-Number(keys.has(left)),
    y: Number(keys.has(down))-Number(keys.has(up)), fire: keys.has(fire) || tapped };
}
for (const name of ['keydown','keyup'] as const) {
  window.addEventListener(name, e => {
    if (!bound.has(e.code)) return;
    e.preventDefault();
    if (name === 'keydown') { if (!keys.has(e.code)) taps.add(e.code); keys.add(e.code); }
    else keys.delete(e.code);
  });
}

export function readCommands(): [Command, Command] {
  return [command(bindings[0]), command(bindings[1])];
}
export function clearInput() { keys.clear(); taps.clear(); }
