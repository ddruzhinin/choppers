import test from 'node:test';
import assert from 'node:assert/strict';

test('arrow keys and Space control the player and clearing drops held and queued input', async () => {
  const listeners = {};
  globalThis.window = { addEventListener(name, callback) { listeners[name] = callback; } };
  const { readCommand, clearInput, setKeyboardActive } = await import('../apps/web/keyboard.ts');
  const key = code => ({ code, preventDefault() {} });

  listeners.keydown({ code: 'Space', preventDefault() { assert.fail('Space is available to the menu'); } });
  setKeyboardActive(true);
  listeners.keydown(key('KeyD'));
  listeners.keydown(key('KeyF'));
  listeners.keydown(key('Slash'));
  assert.deepEqual(readCommand(), { x: 0, y: 0, fire: false });

  listeners.keydown(key('ArrowRight'));
  listeners.keydown(key('ArrowUp'));
  listeners.keydown(key('Space'));
  listeners.keyup(key('Space'));
  assert.deepEqual(readCommand(), { x: 1, y: -1, fire: true });
  assert.equal(readCommand().fire, false);

  listeners.keydown(key('Space'));
  assert.equal(readCommand().fire, true);
  assert.equal(readCommand().fire, true);
  listeners.keyup(key('Space'));
  listeners.keydown(key('Space'));
  clearInput();
  assert.deepEqual(readCommand(), { x: 0, y: 0, fire: false });
  delete globalThis.window;
});
