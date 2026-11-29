import type { Command, Match } from '../../packages/game-core/duel.ts';
export const idle = (): Command => ({ x: 0, y: 0, fire: false });
// Ordered reliable messages preserve a tap even when its release arrives before a tick.
export class RemoteInput {
  current = idle();
  shots = 0;
  receive(command: Command) {
    if (!command || ![-1, 0, 1].includes(command.x) || ![-1, 0, 1].includes(command.y) || typeof command.fire !== 'boolean') return;
    if (command.fire && !this.current.fire) this.shots++;
    this.current = command;
  }
  read() { const command = { ...this.current, fire: this.current.fire || this.shots > 0 }; this.shots = Math.max(0, this.shots - 1); return command; }
  clear() { this.current = idle(); this.shots = 0; }
}
export function connectOnline(options: {
  url: string; id: string; host: boolean; iceServers: RTCIceServer[];
  status: (text: string) => void; snapshot: (match: Match) => void;
}) {
  const remote = new RemoteInput();
  const ws = new WebSocket(options.url);
  const peer = new RTCPeerConnection({ iceServers: options.iceServers });
  let channel: RTCDataChannel | undefined;
  let localReady = false, remoteReady = false, stopped = false;
  let pending: RTCIceCandidateInit[] = [];
  const signal = (data: object) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); };
  const send = (data: object) => {
    if (channel?.readyState !== 'open') return;
    if (channel.bufferedAmount > 256000) { fail('Connection too slow. Retry or return to local play.'); return; }
    channel.send(JSON.stringify(data));
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  function armTimeout() { clearTimeout(timer); timer = setTimeout(() => fail('Failed to connect. Retry or return to local play.'), 30000); }
  if (!options.host) armTimeout();
  function showReadiness() { options.status(`Connected · You are ${options.host ? 'Pink' : 'Green'} · ${localReady && remoteReady ? 'Playing' : 'Paused: return to both game tabs'}`); }
  function fail(message: string) { if (stopped) return; close(); options.status(message); }
  function close() { stopped = true; clearTimeout(timer); remote.clear(); remoteReady = false; channel?.close(); peer.close(); ws.close(); }
  function attach(dc: RTCDataChannel) {
    channel = dc;
    dc.onopen = () => { clearTimeout(timer); showReadiness(); send({ type: 'ready', ready: localReady }); };
    dc.onclose = () => fail('Peer disconnected. Retry or return to local play.');
    dc.onmessage = event => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'ready') { remoteReady = data.ready === true; if (!remoteReady) remote.clear(); showReadiness(); }
        if (data.type === 'input' && options.host && remoteReady) remote.receive(data.command);
        if (data.type === 'snapshot' && !options.host) options.snapshot(data.match);
      } catch { fail('Invalid peer message. Retry or return to local play.'); }
    };
  }
  peer.ondatachannel = event => attach(event.channel);
  peer.onicecandidate = event => { if (event.candidate) signal({ action: 'signal', candidate: event.candidate.toJSON() }); };
  peer.onconnectionstatechange = () => { if (['failed', 'disconnected', 'closed'].includes(peer.connectionState)) fail('Peer disconnected or connection failed. Retry or return to local play.'); };
  ws.onopen = () => signal({ action: options.host ? 'create' : 'join', game: options.id });
  ws.onerror = () => fail('Signalling unavailable. Retry or return to local play.');
  ws.onclose = () => { if (!stopped) fail('Signalling disconnected. Retry or return to local play.'); };
  ws.onmessage = async event => {
    try {
      const data = JSON.parse(event.data);
      if (data.error) { fail(`${data.error}. Retry or return to local play.`); return; }
      if (data.type === 'created') options.status('Waiting for friend · Copy invite link');
      if (data.type === 'departed') { fail('Peer departed. Retry or return to local play.'); return; }
      if (data.type === 'joined' && options.host) {
        armTimeout();
        attach(peer.createDataChannel('duel', { ordered: true }));
        await peer.setLocalDescription(await peer.createOffer());
        signal({ action: 'signal', description: peer.localDescription });
      }
      if (data.description) {
        await peer.setRemoteDescription(data.description);
        for (const candidate of pending) await peer.addIceCandidate(candidate);
        pending = [];
        if (data.description.type === 'offer') {
          await peer.setLocalDescription(await peer.createAnswer());
          signal({ action: 'signal', description: peer.localDescription });
        }
      }
      if (data.candidate) { if (peer.remoteDescription) await peer.addIceCandidate(data.candidate); else pending.push(data.candidate); }
    } catch { fail('Connection setup failed. Retry or return to local play.'); }
  };
  return {
    remote,
    get running() { return !stopped && channel?.readyState === 'open' && localReady && remoteReady; },
    ready(value: boolean) { localReady = value; if (!value) remote.clear(); send({ type: 'ready', ready: value }); if (channel?.readyState === 'open') showReadiness(); },
    input(command: Command) { send({ type: 'input', command }); },
    snapshot(match: Match) { send({ type: 'snapshot', match }); },
    close
  };
}
