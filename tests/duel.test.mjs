import test from 'node:test';
import assert from 'node:assert/strict';
import {newMatch, step, HZ, arena, radius, explosionTicks} from '../packages/game-core/duel.ts';
const idle = {x:0,y:0,fire:false};
test('release preserves drift and gradually slows the helicopter',()=>{
  const m = newMatch(), p = m.players[0];
  step(m,[{...idle,x:1},idle]);
  const {x,vx} = p;
  for(let i=0;i<10;i++) step(m,[idle,idle]);
  assert.ok(p.x>x && p.vx>0 && p.vx<vx);
});
test('a shot scores once and the next round resets both players',()=>{
  const m = newMatch();
  m.players[1].x = 200;
  step(m,[{...idle,fire:true},idle]);
  for(let i=0;i<6;i++) step(m,[idle,idle]);
  assert.deepEqual(m.score,[1,0]);
  assert.equal(m.players[1].destroyed,true);
  assert.equal(m.players[0].destroyed,false);
  assert.equal(m.explosions.length,1);
  for(let i=0;i<HZ;i++) step(m,[idle,idle]);
  assert.deepEqual(m.players,newMatch().players);
  assert.deepEqual(m.explosions,[]);
  assert.deepEqual(m.score,[1,0]);
});
test('a double crash awards neither player a point',()=>{
  const m = newMatch();
  m.players.forEach(p=>p.y=arena.height-radius);
  step(m,[idle,idle]);
  assert.deepEqual(m.score,[0,0]);
  assert.ok(m.delay>0);
  assert.equal(m.explosions.length,2);
  assert.ok(m.players.every(p=>p.destroyed));
});
test('an island crash ends a first-to-ten match',()=>{
  const m = newMatch();
  m.score[1]=9;
  Object.assign(m.players[0],{x:arena.island.x-radius,y:arena.island.y+10});
  step(m,[idle,idle]);
  assert.equal(m.winner,1);
  step(m,[idle,idle]);
  assert.deepEqual(m.score,[0,10]);
  assert.equal(m.players[0].destroyed,true);
  assert.equal(m.explosions.length,1);
  for(let i=0;i<explosionTicks;i++) step(m,[idle,idle]);
  assert.deepEqual(m.explosions,[]);
  assert.equal(m.players[0].destroyed,true);
});
test('the side walls and floor destroy the helicopter at its collision position',()=>{
  for(const position of [
    {x:radius,y:100}, {x:arena.width-radius,y:100},
    {x:100,y:arena.height-radius}
  ]) {
    const m = newMatch();
    Object.assign(m.players[0],position);
    step(m,[idle,idle]);
    assert.equal(m.players[0].destroyed,true);
    assert.deepEqual(m.explosions,[{...position,age:0}]);
    assert.deepEqual(m.score,[0,1]);
  }
});

test('a helicopter can slide along the ceiling and fly away safely',()=>{
  const m = newMatch(), p = m.players[0];
  Object.assign(p,{y:radius+1,vx:2,vy:-3});
  const x = p.x;
  for(let i=0;i<3;i++) step(m,[{...idle,y:-1},idle]);
  assert.equal(p.y,radius);
  assert.equal(p.vy,0);
  assert.ok(p.x>x);
  assert.equal(p.destroyed,false);
  assert.equal(m.delay,0);
  assert.deepEqual(m.score,[0,0]);
  assert.deepEqual(m.explosions,[]);
  step(m,[{...idle,y:1},idle]);
  assert.ok(p.y>radius);
});
