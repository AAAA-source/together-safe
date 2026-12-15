import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from '../content.js';
import {harness} from './harness.js';

for(const offline of [false,true])for(const entry of ['again','replay-top'])test(`replay using ${entry}, offline=${offline}: completed save to chapter selection to playable new save`,()=>{
 for(const route of ['quake','military','air','tsunami','typhoon','cyber']){
  const completed=initialState(route);completed.stage='shelter';completed.ended=true;
  const h=harness(JSON.stringify(completed),{standalone:offline,mobile:true});
  h.nodes.get('dialog').scrollTop=1800;h.click(`#${entry}`);
  assert.match(h.nodes.get('dialog-content').innerHTML,/今天，會遇見什麼/);
  assert.equal(h.nodes.get('dialog').scrollTop,0);
  assert.equal(h.state.ended,false);assert.equal(h.run('active'),false);
  assert.equal(h.store.has('together-safe-v2'),false);
  const reloaded=harness(h.store.get('together-safe-v2'));assert.match(reloaded.nodes.get('dialog-content').innerHTML,/今天，會遇見什麼/);
  h.click('[data-route=tsunami]');h.click('[data-variant=1]');
  assert.equal(h.state.route,'tsunami');assert.equal(h.state.chapter.variant,1);
  assert.equal(h.state.stage,'prepare');assert.equal(h.state.done.length,0);assert.equal(h.state.ended,false);assert.equal(h.nodes.get('dialog').open,false);assert.equal(h.run('active'),true);
  assert.equal(JSON.parse(h.store.get('together-safe-v2')).route,'tsunami');
  const x=h.state.x;h.run("keys.add('d');loop(100)");assert.ok(h.state.x>x);
 }
});

test('restart confirmation preserves save when cancelled, and clears it only on confirmation',()=>{
 const s=initialState('cyber');const h=harness(JSON.stringify(s));
 h.nodes.get('restart').click();h.click('#cancel');assert.equal(h.state.route,'cyber');assert.ok(h.store.has('together-safe-v2'));
 h.nodes.get('restart').click();h.click('#new');assert.equal(h.store.has('together-safe-v2'),false);assert.equal(h.state.ended,false);assert.match(h.nodes.get('dialog-content').innerHTML,/今天，會遇見什麼/);
 h.click('#military-routes');h.click('[data-scenario=stay]');assert.equal(h.state.route,'military');assert.equal(h.state.stage,'prepare');
});
