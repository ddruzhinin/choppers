// Local signalling adapter exercises the production handler; gameplay uses real Chromium WebRTC.
import { chromium } from 'playwright';
import { WebSocketServer, WebSocket } from 'ws';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { makeHandler } from '../infra/signalling/index.mjs';
const rows = new Map(), clients = new Map();
const conflict = () => { const e = new Error(); e.name = 'ConditionalCheckFailedException'; throw e; };
const handler = makeHandler({
  async get(id) { return rows.get(id); },
  async create(item) { if (rows.has(item.id)) conflict(); rows.set(item.id, { ...item }); },
  async claim(id, guest, now) { const row = rows.get(id); if (!row || row.expires <= now || row.guest) conflict(); row.guest = guest; },
  async remove(id) { rows.delete(id); }
}, async (id, data) => { if (clients.get(id)?.readyState === WebSocket.OPEN) clients.get(id).send(JSON.stringify(data)); });
const wss = new WebSocketServer({ port: 18765 });
let serial = 0;
wss.on('connection', ws => {
  const connectionId = String(++serial); clients.set(connectionId, ws);
  const call = (routeKey, body) => handler({ requestContext: { connectionId, routeKey }, body });
  ws.on('message', body => call('$default', body.toString()));
  ws.on('close', () => { clients.delete(connectionId); void call('$disconnect'); });
});
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'apps/web', '--host', '127.0.0.1', '--port', '18766'], {
  env: { ...process.env, VITE_SIGNAL_URL: 'ws://127.0.0.1:18765' }, stdio: 'pipe'
});
let browser;
try {
  await new Promise((resolve, reject) => { vite.stdout.on('data', chunk => { if (chunk.toString().includes('18766')) resolve(); }); vite.on('error', reject); });
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  async function page() {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      window.focused = true;
      document.hasFocus = () => window.focused;
      window.snapshots = [];
      const send = RTCDataChannel.prototype.send;
      RTCDataChannel.prototype.send = function(data) {
        const packet = JSON.parse(data);
        if (packet.type === 'snapshot') window.snapshots.push(packet.match);
        return send.call(this, data);
      };
    });
    return context.newPage();
  }
  const host = await page(), guest = await page();
  await host.goto('http://127.0.0.1:18766'); await host.click('#online');
  const invite = host.url();
  await host.evaluate(() => { window.focused = false; window.dispatchEvent(new Event('blur')); });
  await guest.goto(invite);
  await guest.waitForFunction(() => document.querySelector('#status').textContent.includes('Connected'));
  await host.waitForTimeout(200);
  assert.equal(await host.evaluate(() => window.snapshots.length), 0, 'host stays paused while sharing invite');
  await host.evaluate(() => { window.focused = true; window.dispatchEvent(new Event('focus')); });
  await host.waitForFunction(() => window.snapshots.length > 3);
  await guest.keyboard.down('ArrowLeft'); await guest.waitForTimeout(150); await guest.keyboard.up('ArrowLeft');
  await host.waitForFunction(() => window.snapshots.some(m => m.players[1].x < 645));
  await guest.keyboard.press('Space');
  await host.waitForFunction(() => window.snapshots.some(m => m.shots.some(s => s.owner === 1)));
  await guest.keyboard.down('ArrowDown');
  await host.waitForFunction(() => window.snapshots.at(-1).score[0] > 0);
  await guest.keyboard.up('ArrowDown');
  const score = await host.locator('#score').textContent();
  await guest.waitForFunction(score => document.querySelector('#score').textContent === score, score);
  const third = await page(); await third.goto(invite);
  await third.waitForFunction(() => document.querySelector('#status').textContent.includes('full'));
  await guest.close();
  await host.waitForFunction(() => /departed|disconnected/.test(document.querySelector('#status').textContent));
  const failed = await page(); await failed.goto('http://127.0.0.1:18766'); await failed.click('#online');
  const silentGuest = new WebSocket('ws://127.0.0.1:18765');
  await new Promise(resolve => silentGuest.once('open', resolve));
  silentGuest.send(JSON.stringify({ action: 'join', game: new URL(failed.url()).hash.slice(6) }));
  await failed.waitForFunction(() => document.querySelector('#status').textContent.includes('Failed to connect'), null, { timeout: 35000 });
  silentGuest.close();
  await failed.click('#restart'); assert.equal(await failed.locator('#status').textContent(), 'Choose a game mode');
  console.log('PASS real WebRTC: readiness pause/resume, guest movement/fire, same score, full invite, departure, timeout and exit (two isolated Chromium contexts, local signalling).');
} finally {
  await browser?.close(); vite.kill(); for (const client of clients.values()) client.terminate(); await new Promise(resolve => wss.close(resolve));
}
