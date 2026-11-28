import { arena, explosionTicks, type Match } from '../../packages/game-core/duel.ts';

export function draw(ctx: CanvasRenderingContext2D, match: Match) {
  ctx.fillStyle = '#244866';
  ctx.fillRect(0, 0, arena.width, arena.height);
  const {x,y,w,h} = arena.island;
  ctx.fillStyle = '#aa794c';
  ctx.fillRect(x,y,w,h);
  ctx.fillStyle = '#b9cf6f';
  ctx.fillRect(x,y,w,5);
  for (const [i,p] of match.players.entries()) {
    if (p.destroyed) continue;
    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y));
    ctx.scale(p.facing, 1);
    ctx.fillStyle = i === 0 ? '#ffa3ae' : '#b5f398';
    ctx.fillRect(-7,-5,16,10);
    ctx.fillRect(-14,-3,9,3);
    ctx.fillRect(-15,-6,3,6);
    ctx.fillRect(-2,-9,2,5);
    ctx.fillRect(-12,-10,23,2);
    ctx.fillRect(-6,5,2,3);
    ctx.fillRect(5,5,2,3);
    ctx.fillRect(-9,8,19,2);
    ctx.fillStyle = '#203444';
    ctx.fillRect(3,-4,5,4);
    ctx.restore();
  }
  ctx.fillStyle = '#fff4ce';
  for (const s of match.shots) ctx.fillRect(s.x-2,s.y-1,4,2);
  for (const e of match.explosions) {
    const progress = e.age / explosionTicks;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.globalAlpha = 1 - progress;
    // Smoke expands behind the fireball as sparks and fragments scatter.
    ctx.fillStyle = '#53616a';
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * progress * 18, Math.sin(angle) * progress * 18 - progress * 15, 7 + progress * 12, 0, Math.PI * 2);
      ctx.fill();
    }
    const size = (10 + Math.sin(progress * Math.PI) * 20) * (1 - progress);
    for (const [color, scale] of [['#f35b25', 1], ['#ffb637', 0.7], ['#fff4ce', 0.35]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, size * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI * 2 / 12;
      const distance = 5 + progress * (32 + i % 3 * 10);
      ctx.fillStyle = i % 2 ? '#ffcf62' : '#203444';
      ctx.fillRect(Math.cos(angle) * distance - 2, Math.sin(angle) * distance + progress * progress * 22 - 2, 4, 4);
    }
    ctx.restore();
  }
  if (match.message) {
    ctx.fillStyle = '#102336';
    ctx.fillRect(240,72,320,50);
    ctx.fillStyle = 'white';
    ctx.textAlign = 'center';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(match.message,400,105);
  }
}
