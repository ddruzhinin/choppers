import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteInput } from '../apps/web/multiplayer.ts';
import { makeHandler } from '../infra/signalling/index.mjs';
import { validGame, otherPeer } from '../infra/signalling/pairing.mjs';
const id = 'a'.repeat(48);
function fixture() {
  const rows = new Map(), messages = [];
  const conflict = () => { const e = new Error(); e.name = 'ConditionalCheckFailedException'; throw e; };
  const store = {
    async get(key) { return rows.get(key); },
    async create(row) { if (rows.has(row.id)) conflict(); rows.set(row.id, { ...row }); },
    async claim(key, guest, now) { const row = rows.get(key); if (!row || row.expires <= now || row.guest) conflict(); row.guest = guest; },
    async remove(key) { rows.delete(key); }
  };
  const handler = makeHandler(store, async (to, body) => { messages.push({ to, ...body }); }, () => 100);
  return { rows, messages, call: (connectionId, body, routeKey = '$default') => handler({ requestContext: { connectionId, routeKey }, body: JSON.stringify(body) }) };
}
test('short fire survives release before a host tick; clear removes stale controls', () => {
  const input = new RemoteInput();
  input.receive({ x: 1, y: 0, fire: true }); input.receive({ x: 0, y: 0, fire: false });
  assert.equal(input.read().fire, true); assert.equal(input.read().fire, false);
  input.receive({ x: 1, y: -1, fire: true }); input.clear();
  assert.deepEqual(input.read(), { x: 0, y: 0, fire: false });
  input.receive({ x: 999, y: 0, fire: true }); assert.equal(input.read().x, 0);
});
test('atomic pairing accepts only one of simultaneous guests', async () => {
  const f = fixture(); await f.call('host', { action: 'create', game: id });
  await Promise.all(['guest1', 'guest2'].map(c => f.call(c, { action: 'join', game: id })));
  assert.equal(f.messages.filter(m => m.type === 'joined' && m.to !== 'host').length, 1);
  assert.equal(f.messages.filter(m => m.error === 'Invite full or expired').length, 1);
});
test('expiry is enforced before TTL cleanup and previews do not claim a seat', async () => {
  const f = fixture(); await f.call('preview', {}, '$connect'); assert.equal(f.rows.size, 0);
  f.rows.set(id, { id, host: 'host', expires: 100 });
  await f.call('guest', { action: 'join', game: id });
  assert.equal(f.messages.at(-1).error, 'Invite expired');
  assert.equal(validGame('guessable'), false); assert.equal(validGame(id), true);
});
test('forwarding derives identity from connection and ignores client destination', async () => {
  const f = fixture(); await f.call('host', { action: 'create', game: id }); await f.call('guest', { action: 'join', game: id });
  await f.call('host', { action: 'signal', to: 'victim', description: { type: 'offer', sdp: 'test' } });
  assert.equal(f.messages.at(-1).to, 'guest');
  await f.call('attacker', { action: 'signal', game: id, description: { type: 'offer', sdp: 'test' } });
  assert.ok(f.messages.at(-1).error);
  assert.equal(otherPeer({ host: 'host', guest: 'guest', expires: 99 }, 'host', 100), undefined);
  await f.call('guest', {}, '$disconnect'); assert.equal(f.rows.has(id), false); assert.equal(f.messages.at(-1).type, 'departed');
});
