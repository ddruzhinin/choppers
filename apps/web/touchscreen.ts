import type { Command } from '../../packages/game-core/duel.ts';

const swipeThreshold = 20;
const tapDuration = 300;

export function createTouchscreen(surface: HTMLElement, excluded: HTMLElement[] = []) {
  let gesture: { id: number, x: number, y: number, started: number, swiped: boolean } | undefined;
  let x = 0, y = 0, pendingShots = 0;
  const axis = (distance: number) => Math.abs(distance) >= swipeThreshold ? Math.sign(distance) : 0;

  const isExcluded = (event: Event) => excluded.some(element => event.composedPath().includes(element));
  // Safari may still handle double taps through Touch Events. Cancel their
  // browser defaults explicitly while leaving native button activation intact.
  for (const name of ['touchstart', 'touchmove', 'touchend'] as const) {
    surface.addEventListener(name, event => {
      if (!isExcluded(event)) event.preventDefault();
    }, { passive: false });
  }
  surface.addEventListener('gesturestart', event => event.preventDefault());
  surface.addEventListener('contextmenu', event => event.preventDefault());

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
    if (id !== undefined && surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
  }
  surface.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || gesture || isExcluded(event)) return;
    event.preventDefault();
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY,
      started: event.timeStamp, swiped: false };
    surface.setPointerCapture(event.pointerId);
  });
  surface.addEventListener('pointermove', update);
  surface.addEventListener('pointerup', event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    update(event);
    if (!gesture.swiped && event.timeStamp - gesture.started <= tapDuration) pendingShots++;
    release();
  });
  for (const name of ['pointercancel', 'lostpointercapture'] as const) {
    surface.addEventListener(name, event => {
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
