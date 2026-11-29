import test from 'node:test';
import assert from 'node:assert/strict';
import { createTouchscreen, combineCommands } from '../apps/web/touchscreen.ts';

const idle = { x: 0, y: 0, fire: false };
function setup() {
  const canvas = new EventTarget();
  const captured = new Set();
  canvas.setPointerCapture = id => captured.add(id);
  canvas.hasPointerCapture = id => captured.has(id);
  canvas.releasePointerCapture = id => captured.delete(id);
  const touch = createTouchscreen(canvas);
  function send(type, x = 0, y = 0, time = 0, id = 1, pointerType = 'touch') {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { clientX: x, clientY: y, pointerId: id, pointerType });
    Object.defineProperty(event, 'timeStamp', { value: time });
    canvas.dispatchEvent(event);
  }
  return { touch, send, captured };
}

test('cardinal and diagonal swipes independently hold each axis until release', () => {
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
    if (!x && !y) continue;
    const { touch, send, captured } = setup();
    send('pointerdown', 100, 100);
    send('pointermove', 100 + x * 20, 100 + y * 20, 50);
    assert.deepEqual(touch.readCommand(), { x, y, fire: false });
    assert.deepEqual(touch.readCommand(), { x, y, fire: false });
    send('pointerup', 100 + x * 20, 100 + y * 20, 100);
    assert.deepEqual(touch.readCommand(), idle);
    assert.equal(captured.size, 0);
  }
});

test('jitter, direction changes and returning to the origin never turn a swipe into a tap', () => {
  const { touch, send } = setup();
  send('pointerdown');
  send('pointermove', 19, -19);
  assert.deepEqual(touch.readCommand(), idle);
  send('pointermove', 20, -19);
  assert.deepEqual(touch.readCommand(), { ...idle, x: 1 });
  send('pointermove', -25, 25);
  assert.deepEqual(touch.readCommand(), { ...idle, x: -1, y: 1 });
  send('pointerup', 0, 0, 100);
  assert.deepEqual(touch.readCommand(), idle);
});

test('a short tap queues fire until a simulation read and consumes it once', () => {
  const { touch, send } = setup();
  send('pointerdown');
  send('pointerup', 5, 5, 300);
  // Rendering does not read touch input; the queued tap remains available.
  assert.deepEqual(touch.readCommand(), { ...idle, fire: true });
  assert.deepEqual(touch.readCommand(), idle);
  send('pointerdown', 0, 0, 400);
  send('pointerup', 0, 0, 701);
  assert.deepEqual(touch.readCommand(), idle);
});

test('release displacement is checked even without a pointermove', () => {
  const { touch, send } = setup();
  send('pointerdown');
  send('pointerup', 25, 0, 100);
  assert.deepEqual(touch.readCommand(), idle);
});

for (const ending of ['pointercancel', 'lostpointercapture', 'reset']) {
  test(`${ending} clears movement without firing`, () => {
    const { touch, send } = setup();
    send('pointerdown');
    send('pointermove', 30, -30);
    if (ending === 'reset') touch.clearInput();
    else send(ending);
    send('pointerup', 0, 0, 100);
    assert.deepEqual(touch.readCommand(), idle);
  });
}

test('reset discards queued fire', () => {
  const { touch, send } = setup();
  send('pointerdown');
  send('pointerup', 0, 0, 100);
  touch.clearInput();
  assert.deepEqual(touch.readCommand(), idle);
});

test('additional fingers and mouse input cannot change the active gesture', () => {
  const { touch, send } = setup();
  send('pointerdown', 0, 0, 0, 9, 'mouse');
  send('pointermove', 40, 40, 10, 9, 'mouse');
  assert.deepEqual(touch.readCommand(), idle);
  send('pointerdown');
  send('pointerdown', 0, 0, 0, 2);
  send('pointermove', 40, 40, 10, 2);
  send('pointerup', 40, 40, 20, 2);
  assert.deepEqual(touch.readCommand(), idle);
  send('pointermove', -30, -30, 30);
  assert.deepEqual(touch.readCommand(), { ...idle, x: -1, y: -1 });
});

test('keyboard and touch combine axes with clamping and either input can fire', () => {
  const keyboard = { x: 1, y: -1, fire: false };
  assert.deepEqual(combineCommands(keyboard, { x: 1, y: 0, fire: true }),
    { x: 1, y: -1, fire: true });
  assert.deepEqual(combineCommands(keyboard, { x: -1, y: 1, fire: false }), idle);
  assert.deepEqual(combineCommands({ ...idle, fire: true }, idle), { ...idle, fire: true });
  assert.deepEqual(keyboard, { x: 1, y: -1, fire: false });
});

test('browser touch defaults, zoom gestures and context menus are suppressed', () => {
  const surface = new EventTarget();
  createTouchscreen(surface);
  for (const type of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'contextmenu']) {
    const event = new Event(type, { cancelable: true });
    surface.dispatchEvent(event);
    assert.equal(event.defaultPrevented, true, type);
  }
});

test('excluded buttons keep native taps and never start game gestures', () => {
  const surface = new EventTarget();
  const button = new EventTarget();
  const touch = createTouchscreen(surface, [button]);
  for (const type of ['pointerdown', 'touchstart', 'touchend']) {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 0 });
    event.composedPath = () => [button, surface];
    surface.dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
  }
  assert.deepEqual(touch.readCommand(), idle);
});
