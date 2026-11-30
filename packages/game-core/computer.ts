import { arena, flight, HZ, hitsTerrain, move, radius, shotSpeed, type Command, type Match } from './duel.ts';

const choices = [-1, 0, 1];
const neutral = { x: 0, y: 0, fire: false };
const commitTicks = 10;
const brakingTicks = 28;
const fullDifficultyScore = 8;

function interpolate(start: number, end: number, progress: number) {
  return start + (end - start) * progress;
}

function brake(speed: number) {
  return Math.abs(speed) < 0.16 ? 0 : -Math.sign(speed);
}

// Keep reaction timing local to the solo controller, outside multiplayer snapshots.
export function createComputerController() {
  let round: Match['players'] | undefined;
  let ticksUntilDecision = 0;
  let movement = neutral;

  return (match: Match): Command => {
    if (match.delay || match.winner >= 0) return neutral;
    const progress = Math.min(1, match.score[0] / fullDifficultyScore);
    if (progress === 1) return computerCommand(match);

    if (round !== match.players) {
      round = match.players;
      ticksUntilDecision = Math.round(interpolate(HZ * 1.5, 0, progress));
      movement = neutral;
    }
    if (ticksUntilDecision > 0) {
      ticksUntilDecision--;
      return movement;
    }

    const command = computerCommand(match, progress);
    movement = { x: command.x, y: command.y, fire: false };
    ticksUntilDecision = Math.round(interpolate(HZ / 2, 1, progress)) - 1;
    return command;
  };
}

export function computerCommand(match: Match, progress = 1): Command {
  if (match.delay || match.winner >= 0) return neutral;

  const [human, computer] = match.players;
  const opponent = { ...human, vx: human.vx * progress, vy: human.vy * progress };
  const thrust = interpolate(0.2, 1, progress);
  const decisionTicks = Math.round(interpolate(HZ / 2, commitTicks, progress));
  const aimTolerance = interpolate(radius * 2, radius - 2, progress);
  const dodgeWeight = interpolate(30, 500, progress);
  const forecast = [{ ...opponent }];
  let incoming = match.shots.filter(shot => shot.owner === 0);
  const shotForecast = [incoming];
  const horizon = decisionTicks + brakingTicks;
  const forecastTicks = Math.ceil(arena.width / (shotSpeed - flight.maxSpeed));
  for (let tick = 1; tick <= forecastTicks; tick++) {
    const next = { ...opponent };
    move(next, neutral);
    if (!hitsTerrain(next, radius)) Object.assign(opponent, next);
    forecast.push({ ...opponent });

    if (tick <= horizon) {
      incoming = incoming.map(shot => ({ ...shot, x: shot.x + shot.vx }))
        .filter(shot => shot.y > 1 && !hitsTerrain(shot, 1));
      shotForecast.push(incoming);
    }
  }

  const side = Math.sign(computer.x - human.x) || 1;
  const lead = forecast[Math.min(30, Math.ceil(Math.abs(computer.x - human.x) / shotSpeed))];
  let targetX = Math.max(80, Math.min(arena.width - 80, lead.x + side * 175));
  let targetY = Math.max(radius + 8, Math.min(arena.height - 40, lead.y));
  const { island } = arena;
  const leftEdge = island.x - radius - 16;
  const rightEdge = island.x + island.w + radius + 16;
  const topLane = island.y - radius - 16;
  const bottomLane = island.y + island.h + radius + 16;
  if (Math.min(computer.x, targetX) < rightEdge && Math.max(computer.x, targetX) > leftEdge) {
    const useTopLane = targetY < island.y + island.h / 2;
    targetY = useTopLane ? Math.min(targetY, topLane) : Math.max(targetY, bottomLane);
    if (useTopLane ? computer.y > topLane + 4 : computer.y < bottomLane - 4) {
      // Clear the nearest end of the island before crossing to the firing lane.
      targetX = computer.x < island.x + island.w / 2 ? leftEdge : rightEdge;
    }
  }

  let best = neutral;
  let bestScore = -Infinity;
  for (const x of choices) {
    for (const y of choices) {
      const command = { x: x * thrust, y: y * thrust, fire: false };
      const path = { ...computer };
      move(path, command);
      command.fire = computer.cooldown <= 1 && canHit(path, forecast, aimTolerance);
      let score = command.fire ? 22 : 0;
      for (let tick = 1; tick <= horizon; tick++) {
        if (tick > 1) {
          move(path, tick <= decisionTicks ? command : { x: thrust * brake(path.vx), y: thrust * brake(path.vy) });
        }
        const enemy = forecast[tick];
        if (hitsTerrain(path, radius + 3) || Math.hypot(path.x - enemy.x, path.y - enemy.y) <= 2 * radius + 4) {
          score -= 2000 / tick;
          break;
        }
        for (const shot of shotForecast[tick]) {
          if (Math.hypot(path.x - shot.x, path.y - shot.y) <= radius + 5) {
            score -= dodgeWeight / tick;
          }
        }
      }
      score -= 0.35 * Math.abs(path.x - targetX) + 0.8 * Math.abs(path.y - targetY);
      if (score > bestScore) {
        bestScore = score;
        best = command;
      }
    }
  }
  return best;
}

function canHit(origin: Match['players'][number], forecast: Match['players'], aimTolerance: number) {
  const shot = { x: origin.x, y: origin.y };
  for (let tick = 1; tick < forecast.length; tick++) {
    shot.x += origin.facing * shotSpeed;
    if (shot.y <= 1 || hitsTerrain(shot, 1)) return false;
    const enemy = forecast[tick];
    if (Math.hypot(shot.x - enemy.x, shot.y - enemy.y) <= aimTolerance) return true;
    if ((shot.x - enemy.x) * origin.facing > radius) return false;
  }
  return false;
}
