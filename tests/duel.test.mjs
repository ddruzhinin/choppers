import test from 'node:test';
import assert from 'node:assert/strict';
import {newMatch, step, HZ, arena, radius} from '../packages/game-core/duel.ts';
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
  for(let i=0;i<HZ;i++) step(m,[idle,idle]);
  assert.deepEqual(m.players,newMatch().players);
  assert.deepEqual(m.score,[1,0]);
});
test('a double crash awards neither player a point',()=>{
  const m = newMatch();
  m.players.forEach(p=>p.y=1);
  step(m,[idle,idle]);
  assert.deepEqual(m.score,[0,0]);
  assert.ok(m.delay>0);
});
test('an island crash ends a first-to-ten match',()=>{
  const m = newMatch();
  m.score[1]=9;
  Object.assign(m.players[0],{x:arena.island.x-radius,y:arena.island.y+10});
  step(m,[idle,idle]);
  assert.equal(m.winner,1);
  step(m,[idle,idle]);
  assert.deepEqual(m.score,[0,10]);
});
