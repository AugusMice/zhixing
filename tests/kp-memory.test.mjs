import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveNegativeEntropy as N, daysUntilEntropyThreshold as cross, computeKpMemoryStats as replay, memoryHistory, memoryCurve } from '../src/engine/kpMemory.ts';
const D=86_400_000;
const kps=[{id:'a'},{id:'b'}];
const qs=[{id:'q',kpIds:['a','a']},{id:'both',kpIds:['a','b']}];
const a=(id,day,correct,extra={})=>({id,qid:'q',ts:day*D,correct,grade:correct?4:1,...extra});
const run=(attempts,now=10)=>replay(kps,qs,attempts,now*D).get('a');

test('threshold is the inverse of decay (6S only when peak=1 at 60%)',()=>{
  assert.ok(Math.abs(N(1,6,1)-.6)<1e-10); assert.ok(Math.abs(cross(1,3)-18)<1e-10);
  assert.equal(cross(.3,2),0); assert.ok(Math.abs(N(.88,cross(.88,2),2)-.6)<1e-10);
});
test('no synthetic data for an untouched KP, a future event or an unrelated question',()=>{
  const s=run([a('future',11,true),a('orphan',3,false,{qid:'removed'})]);
  assert.equal(s.retention,null);assert.equal(s.dueAt,null);assert.deepEqual(memoryCurve(s),[]);assert.deepEqual(memoryHistory(s),[]);
});
test('old unannotated attempts replay deterministically without mutating or double-counting them',()=>{
  const old=[a('2',6,true),a('1',2,true),a('1',2,true)]; const copy=structuredClone(old);
  const s=run(old); assert.deepEqual(old,copy);assert.deepEqual(s,run([...old].reverse()));assert.equal(s.evidenceCount,2);assert.equal(s.confidence,'low');
  assert.ok(s.stabilityDays>1);assert.equal(memoryCurve(s)[0].value,s.retention);
  assert.ok(memoryCurve(s).every((p,i,arr)=>!i||p.value<=arr[i-1].value));
  assert.ok(memoryHistory(s,14).every(p=>p.day>=-8));
  assert.ok(memoryHistory(s,7).some((p,i,arr)=>i&&p.day===arr[i-1].day&&p.value>arr[i-1].value));
  assert.equal(memoryHistory(s).at(-1).value,s.retention);
});
test('misses lower estimates immediately; careless slips do not erase memory',()=>{
  const initial=[a('1',1,true)]; const base=run(initial,3);
  for (const reason of ['signal','compute']) assert.deepEqual(run([...initial,a('e',3,false,{errorCause:reason})],3),base);
  const miss=cause=>run([...initial,a('e',3,false,{errorCause:cause})],3);
  assert.ok(miss('core').stabilityDays<miss('model').stabilityDays); assert.ok(miss('model').retention<base.retention);
  assert.ok(run([a('e',3,false)],3).retention < .6);
});
test('same-day repetitions only weakly raise the peak and never grow stability or confidence',()=>{
  const single=run([a('one',1,true)],10);
  const repeated=run(Array.from({length:12},(_,i)=>a(String(i),1,true)),10);
  assert.equal(repeated.stabilityDays,1);
  assert.equal(repeated.confidence,'low');
  assert.ok(repeated.peak <= single.peak + 1e-12);
  assert.ok(Math.abs(repeated.peak - single.peak) < 1e-12);
  assert.ok(run([a('shared',1,true,{qid:'both'})],1).retention<run([a('one',1,true)],1).retention);
});
