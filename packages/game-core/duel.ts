export const HZ = 60;
export const explosionTicks = 45;
export const arena = { width: 800, height: 450, island: { x: 310, y: 205, w: 180, h: 44 } };
export const radius = 12;
export const shotSpeed = 8;
export const flight = { acceleration: 0.16, drag: 0.98, maxSpeed: 4 };
export type Command = { x: number, y: number, fire: boolean };
type Point = { x: number, y: number };
const spawn = (x: number, facing: number) => ({ x, y: 175, vx: 0, vy: 0, facing, cooldown: 0, destroyed: false });
const pair = () => [spawn(150, 1), spawn(650, -1)];
type Shot = Point & { owner: number, vx: number };
type Explosion = Point & { age: number };
export function newMatch() {
  return { players: pair(), shots: [] as Shot[], explosions: [] as Explosion[], score: [0, 0], delay: 0, winner: -1, message: '' };
}
export type Match = ReturnType<typeof newMatch>;
export function hitsTerrain(p: Point, r: number) {
  const { width, height, island } = arena;
  if (p.x-r <= 0 || p.x+r >= width || p.y+r >= height) return true;
  const dx = p.x - Math.max(island.x, Math.min(p.x, island.x + island.w));
  const dy = p.y - Math.max(island.y, Math.min(p.y, island.y + island.h));
  return dx*dx + dy*dy <= r*r;
}
function velocity(v: number, input: number) {
  const next = (v + input * flight.acceleration) * flight.drag;
  return Math.max(-flight.maxSpeed, Math.min(flight.maxSpeed, next));
}
export function move(p: Match["players"][number], c: Pick<Command, "x" | "y">) {
  p.vx = velocity(p.vx, c.x);
  p.vy = velocity(p.vy, c.y);
  p.x += p.vx;
  p.y += p.vy;
  if (p.y <= radius) {
    p.y = radius;
    p.vy = Math.max(0, p.vy);
  }
  if (c.x) p.facing = Math.sign(c.x);
}
export function step(m: Match, commands: readonly [Command, Command]) {
  m.explosions = m.explosions.filter(e => ++e.age < explosionTicks);
  if (m.winner >= 0) return;
  if (m.delay > 0) {
    if (--m.delay === 0) {
      m.players = pair();
      m.message = '';
    }
    return;
  }
  const lost = [false, false];
  for (const [i, p] of m.players.entries()) {
    const c = commands[i];
    move(p, c);
    lost[i] = hitsTerrain(p, radius);
    p.cooldown = Math.max(0, p.cooldown - 1);
    if (c.fire && !p.cooldown) {
      m.shots.push({ owner: i, x: p.x, y: p.y, vx: p.facing * shotSpeed });
      p.cooldown = 15;
    }
  }
  const [a,b] = m.players;
  if (Math.hypot(a.x-b.x,a.y-b.y) <= 2*radius) lost.fill(true);
  m.shots = m.shots.filter(s => {
    s.x += s.vx;
    if (s.y <= 1 || hitsTerrain(s, 1)) return false;
    const target = m.players[1-s.owner];
    if (Math.hypot(target.x-s.x,target.y-s.y) > radius+1) return true;
    lost[1-s.owner] = true;
    return false;
  });
  if (!lost.some(Boolean)) return;
  for (const [i, p] of m.players.entries()) {
    if (!lost[i]) continue;
    p.destroyed = true;
    m.explosions.push({ x: p.x, y: p.y, age: 0 });
  }
  m.shots = [];
  m.delay = HZ;
  m.message = 'Double knockout';
  if (lost[0] === lost[1]) return;
  const scorer = lost[0] ? 1 : 0;
  m.message = 'Player ' + (scorer+1) + ' scores';
  if (++m.score[scorer] === 10) {
    m.winner = scorer;
    m.message = 'Player ' + (scorer+1) + ' wins';
  }
}
