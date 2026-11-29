import test from 'node:test';
import assert from 'node:assert/strict';
test('keyboard taps survive a tick gap and blur clearing removes held and queued input', async () => {
  const listeners = {};
  globalThis.window = { addEventListener(name, callback) { listeners[name] = callback; } };
  const { readCommands, clearInput } = await import('../apps/web/keyboard.ts');
  const key = code => ({ code, preventDefault() {} });
  listeners.keydown(key('KeyF')); listeners.keyup(key('KeyF'));
  assert.equal(readCommands()[0].fire, true); assert.equal(readCommands()[0].fire, false);
  listeners.keydown(key('KeyF')); assert.equal(readCommands()[0].fire, true);
  listeners.keyup(key('KeyF')); assert.equal(readCommands()[0].fire, false);
  listeners.keydown(key('ArrowRight')); listeners.keydown(key('Slash')); clearInput();
  assert.deepEqual(readCommands()[1], { x: 0, y: 0, fire: false });
  delete globalThis.window;
});
