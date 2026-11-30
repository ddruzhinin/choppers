import { computerCommand } from '../../packages/game-core/computer.ts';
import { connectOnline } from './multiplayer.ts';
import { readCommands, clearInput } from './keyboard.ts';
import { HZ, newMatch, step } from '../../packages/game-core/duel.ts';
import { createTouchscreen, combineCommands } from './touchscreen.ts';
import { createClouds, draw } from './render.ts';

const canvas = document.querySelector('canvas')!;
const touch = createTouchscreen(document.body, Array.from(document.querySelectorAll('button')));
const ctx = canvas.getContext('2d')!;
const score = document.querySelector('output')!;
const env = (import.meta as unknown as { env: Record<string, string> }).env;
declare const __GAME_VERSION__: string;
const version = document.querySelector<HTMLElement>('#version')!;
version.textContent = __GAME_VERSION__;
const rightControls = document.querySelector<HTMLElement>('#right-controls')!;
const computerControls = document.querySelector<HTMLElement>('#computer-controls')!;
let mode: 'menu' | 'local' | 'computer' | 'online' = 'menu';
function setMode(next: typeof mode) {
  mode = next;
  rightControls.hidden = mode === 'computer';
  computerControls.hidden = mode !== 'computer';
  if (mode === 'local' || mode === 'computer') version.hidden = true;
}

const status = document.querySelector<HTMLElement>('#status')!;
const start = document.querySelector<HTMLButtonElement>('#online')!;
const copy = document.querySelector<HTMLButtonElement>('#copy')!;
const retry = document.querySelector<HTMLButtonElement>('#retry')!;
let online: ReturnType<typeof connectOnline> | undefined;
let host = true;
let gameId = '';
let match = newMatch();
function begin(id: string, isHost: boolean) {
  online?.close();
  online = undefined;
  setMode('online');
  resetClock();
  match = newMatch();
  host = isHost;
  gameId = id;
  status.textContent = 'Connecting… Arena paused until both game tabs are ready.';
  copy.hidden = !host; retry.hidden = false;
  online = connectOnline({ url: env.VITE_SIGNAL_URL, id, host,
    iceServers: [{ urls: env.VITE_STUN_URL || 'stun:stun.l.google.com:19302' }],
    status: text => { status.textContent = text; }, snapshot: state => { match = state; }
  });
  online.ready(!document.hidden && document.hasFocus());
}
start.disabled = !env.VITE_SIGNAL_URL;
start.onclick = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const id = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  history.replaceState(null, '', '#game=' + id); begin(id, true);
};
copy.onclick = async () => { try { await navigator.clipboard.writeText(location.href); status.textContent = 'Invite copied · Waiting for both game tabs to be ready'; } catch { status.textContent = 'Copy the invite from your browser address bar'; } };
retry.onclick = () => { if (host) start.click(); else begin(gameId, false); };
const invite = /^#game=([a-f0-9]{48})$/.exec(location.hash);
status.textContent = env.VITE_SIGNAL_URL ? 'Local play · Start multiplayer to invite a friend' : 'Local play · Online configuration unavailable';
let clouds = createClouds();
let last = performance.now();
let accumulated = 0;
function resetClock() {
  clearInput();
  touch.clearInput();
  last = performance.now();
  accumulated = 0;
  online?.input({ x: 0, y: 0, fire: false });
  online?.ready(!document.hidden && document.hasFocus());
}
window.addEventListener('blur', resetClock);
window.addEventListener('focus', resetClock);
document.addEventListener('visibilitychange', resetClock);
function startOffline(next: 'local' | 'computer') {
  online?.close();
  online = undefined;
  history.replaceState(null, '', location.pathname + location.search);
  copy.hidden = retry.hidden = true;
  setMode(next);
  status.textContent = next === 'computer' ? 'You are Pink · Green is the computer' : 'Local play';
  match = newMatch();
  clouds = createClouds();
  resetClock();
}
document.querySelector<HTMLButtonElement>('#restart')!.onclick = () => startOffline('local');
document.querySelector<HTMLButtonElement>('#computer')!.onclick = () => startOffline('computer');

function frame(now: number) {
  accumulated += Math.min(100, Math.max(0, now-last));
  last = now;
  while (accumulated >= 1000/HZ) {
    const [left, right] = readCommands();
    const touchscreen = touch.readCommand();
    if (mode === 'local') {
      step(match, [left, combineCommands(right, touchscreen)]);
    } else if (mode === 'computer') {
      step(match, [combineCommands(left, touchscreen), computerCommand(match)]);
    } else if (online) {
      const own = combineCommands(combineCommands(left, right), touchscreen);
      if (online.running) {
        version.hidden = true;
        if (host) {
          step(match, [own, online.remote.read()]);
          online.snapshot(match);
        }
      }
      if (!host) online.input(online.running ? own : { x: 0, y: 0, fire: false });
    }
    accumulated -= 1000/HZ;
  }
  draw(ctx, match, clouds);
  score.value = match.score.join(' – ');
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if (invite && env.VITE_SIGNAL_URL) begin(invite[1], false);
