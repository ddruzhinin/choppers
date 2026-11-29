import type { Command } from '../../packages/game-core/duel.ts';

const swipeThreshold = 20;
const tapDuration = 300;

export function createTouchscreen(canvas: HTMLElement) {
  let gesture: { id: number, x: number, y: number, started: number, swiped: boolean } | undefined;
  let x = 0, y = 0, pendingShots = 0;
  const axis = (distance: number) => Math.abs(distance) >= swipeThreshold ? Math.sign(distance) : 0;

  function update(event: PointerEvent) {
    if (!gesture || event.pointerId !== gesture.id) return;
    x = axis(event.clientX - gesture.x);
    y = axis(event.clientY - gesture.y);
    gesture.swiped ||= x !== 0 || y !== 0;
  }
  function release() {
    const id = gesture?.id;
    gesture = undefined;
    x = y = 0;
    if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || gesture) return;
    event.preventDefault();
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY,
      started: event.timeStamp, swiped: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', update);
  canvas.addEventListener('pointerup', event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    update(event);
    if (!gesture.swiped && event.timeStamp - gesture.started <= tapDuration) pendingShots++;
    release();
  });
  for (const name of ['pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(name, event => {
      if (event.pointerId === gesture?.id) release();
    });
  }
  return {
    // Read only at simulation ticks so taps aren't lost between frames.
    readCommand(): Command {
      const fire = pendingShots > 0;
      if (fire) pendingShots--;
      return { x, y, fire };
    },
    clearInput() { release(); pendingShots = 0; }
  };
}

export function combineCommands(keyboard: Command, touch: Command): Command {
  const clamp = (value: number) => Math.max(-1, Math.min(1, value));
  return { x: clamp(keyboard.x + touch.x), y: clamp(keyboard.y + touch.y),
    fire: keyboard.fire || touch.fire };
}
