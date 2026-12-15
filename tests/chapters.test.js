import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,EXPANDED_ROUTES,expandedTask,expandedSteps,expandedEnding,expandedEpilogues,resolveEvent,availableChoice,applyChoice,restoreSavedState} from '../content.js';
import {harness,reach,choice} from './harness.js';

function start(route,variant,{prepared=false,mobile=false,standalone=false}={}){
 const h=harness(undefined,{mobile,standalone});h.click(`[data-route=${route}]`);h.click(`[data-variant=${variant}]`);
 if(prepared){reach(h,'bag');for(const item of ['water','food','flashlight','medicine','papers','radio'])h.click(`[data-item=${item}]`);h.click('#pack-confirm');h.click('#continue');for(const id of ['pantry','family','phone','neighbor']){reach(h,id);choice(h);}}
 reach(h,'door');if(!prepared)h.click('#go');return h;
}
function inspect(h){for(const id of ['sender','date','request'])h.click(`[data-evidence=${id}]`);h.click('#evidence-decide');}
function accessibleMarkers(h){
 const points=h.run('spots().map(p=>({id:p.id,x:p.x,y:p.y}))');
 for(const p of points){assert.equal(h.run(`walkable(${p.x},${p.y})`),true,`${h.state.route}/${p.id} must be on walkable ground`);}
 for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)assert.ok(Math.abs(points[i].x-points[j].x)>=130||Math.abs(points[i].y-points[j].y)>78,`${h.state.route}: ${points[i].id} overlaps ${points[j].id}`);
}
function journey(route,variant,options={}){
 let h=start(route,variant,options),count=0;const visited=[];
 while(!h.state.ended&&count++<25){
  const task=expandedTask(h.state);assert.ok(task);visited.push(task.id);
  if(!h.nodes.get('dialog').open){accessibleMarkers(h);if(options.pointer){h.run('viewZoom=1');const p=JSON.parse(h.run(`JSON.stringify(spots().find(p=>p.id==='${task.id}'))`)),cam=JSON.parse(h.run('JSON.stringify(camera())')),rect=h.nodes.get('world').getBoundingClientRect();h.nodes.get('world').handlers.pointerdown({clientX:rect.left+(p.x+cam.x)/960*rect.width,clientY:rect.top+(p.y+cam.y)/h.nodes.get('world').height*rect.height});let ticks=0;while(h.run('path.length')&&ticks++<400)h.run(`loop(${(h.clock=(h.clock??0)+40)})`);assert.equal(h.nodes.get('dialog').open,true,task.id);}else reach(h,task.id);if(task.id==='cInspect')inspect(h);}
  const e=resolveEvent(h.state,task.id),valid=e.choices.map((c,i)=>({c,i})).filter(({c})=>availableChoice(h.state,c));
  const selected=options.choices?.[task.id]??(options.bad?valid.at(-1).i:valid[0].i);
  h.click(`[data-choice=${selected}]`);
  if(options.reload){h=harness(JSON.stringify(h.state),options);}else h.click('#continue');
 }
 assert.equal(h.state.ended,true,`${route}/${variant} finishes`);
 assert.deepEqual(visited,expandedSteps(h.state).map(p=>p.id));
 assert.match(h.nodes.get('dialog-content').innerHTML,/每個人的後日談/);
 assert.equal(h.state.history.length,new Set(h.state.history.map(h=>h.id)).size);
 assert.equal(expandedEpilogues(h.state).length,4);
 assert.ok(restoreSavedState(h.state));
 return h;
}
for(const route of EXPANDED_ROUTES)for(const variant of [0,1]){
 test(`full chapter ${route}/${variant}: prepared, walk every marker, distinct layout`,()=>journey(route,variant,{prepared:true}));
 test(`full chapter ${route}/${variant}: empty pack, bad choices, mobile and reload at every feedback`,()=>journey(route,variant,{bad:true,mobile:true,reload:true}));
 test(`full chapter ${route}/${variant}: bundled offline controller`,()=>journey(route,variant,{standalone:true}));
}

test('air shelter locks keyboard, joystick and map until reliable clearance; interact still works',()=>{
 const h=start('air',1);choice(h);reach(h,'aRoute');choice(h);reach(h,'aEntry');choice(h);
 assert.equal(h.state.stage,'bunker');const before=[h.state.x,h.state.y];
 h.run("keys.add('d');loop(100);navigate(900,500)");assert.deepEqual([h.state.x,h.state.y],before);assert.equal(h.run('path.length'),0);assert.equal(h.run('movementLocked()'),true);
 h.run('interact()');assert.ok(h.buttons.some(b=>b.dataset.choice==='0'));choice(h);reach(h,'aRumor');choice(h);reach(h,'aClearance');choice(h);
 assert.equal(h.state.stage,'shelter');assert.equal(h.run('movementLocked()'),false);assert.ok(h.state.done.includes('aClearance'));
});

test('later markers and rules reject shortcuts, incorrect destinations and unavailable supplies',()=>{
 const h=start('typhoon',1);choice(h);
 const before=h.state.done.length;h.run("spots().find(p=>p.id==='tUpdate').action()");assert.equal(h.state.done.length,before);assert.equal(h.nodes.get('dialog').open,false);
 let s=h.state;assert.equal(applyChoice(s,'tUpdate',0),s);h.run("arrive('bunker')");assert.equal(h.state.stage,'crisis');
 s.stage='shelter';s.done=expandedSteps(s).map(p=>p.id).slice(0,7);assert.equal(expandedTask(s).id,'xNeeds');assert.equal(applyChoice(s,'xNeeds',0),s);assert.notEqual(applyChoice(s,'xNeeds',1),s);
});

test('cyber evidence inspection persists mid-interaction, gates judgement, and contains no credential fields',()=>{
 let h=start('cyber',1);choice(h);reach(h,'cInspect');
 assert.doesNotMatch(h.nodes.get('dialog-content').innerHTML,/<input|<iframe|<form/);assert.equal(h.buttons.find(b=>b.id==='evidence-decide').disabled,true);
 h.click('[data-evidence=sender]');h.click('[data-evidence=date]');assert.equal(applyChoice(h.state,'cInspect',0).done.includes('cInspect'),false);
 h=harness(JSON.stringify(h.state));reach(h,'cInspect');assert.deepEqual(h.state.chapter.evidence,['sender','date']);h.click('[data-evidence=request]');h.click('#evidence-decide');choice(h);assert.equal(expandedTask(h.state).id,'cOfficial');
 const exposed=initialState('cyber');exposed.chapter.variant=1;assert.match(resolveEvent(exposed,'cAccount').text,/先前已/);
 const prevented=initialState('cyber');prevented.chapter.variant=0;prevented.flags=['cyberAware'];assert.match(resolveEvent(prevented,'cAccount').text,/尚未交出/);
});

test('variants preserve hazard-specific destinations and authored changes in conditions',()=>{
 const stay=journey('typhoon',0),leave=journey('typhoon',1);assert.ok(stay.state.done.includes('tStay'));assert.ok(!stay.state.done.includes('tRoad'));assert.ok(leave.state.done.includes('tArrival'));
 const high=journey('tsunami',0),transfer=journey('tsunami',1);assert.ok(!high.state.done.includes('nTransfer'));assert.ok(transfer.state.done.includes('nTransfer'));assert.match(resolveEvent(high.state,'nUpdate').text,/尚未解除/);assert.match(resolveEvent(transfer.state,'nUpdate').text,/正式解除/);
});

test('new chapter metadata rejects corrupt variants and evidence without breaking legacy saves',()=>{
 for(const route of EXPANDED_ROUTES){for(const modify of [c=>c.variant=7,c=>c.kind='quake',c=>c.evidence=['sender','sender'],c=>c.evidence=['password']]){const s=initialState(route);modify(s.chapter);assert.equal(restoreSavedState(s),null);}
 const old=initialState(route);old.chapter=null;assert.ok(restoreSavedState(old));old.version=2;assert.equal(restoreSavedState(old).chapter,null);}
});

test('all five endings per new chapter are reachable through actual controller choices',()=>{
 for(const route of EXPANDED_ROUTES){
  const titles=new Set();
  const base=route==='cyber'?{}:{choices:{xNeeds:2}};
  for(const variant of [0,1])titles.add(expandedEnding(journey(route,variant,base).state).title);
  titles.add(expandedEnding(journey(route,0,{prepared:true}).state).title);
  titles.add(expandedEnding(journey(route,0,{bad:true}).state).title);
  titles.add(expandedEnding(journey(route,0,route==='cyber'?{choices:{cAccount:2}}:{}).state).title);
  assert.equal(titles.size,5,route);
 }
});

test('actual mobile map pointer reaches every new chapter marker without selecting a neighbouring label',()=>{
 for(const route of EXPANDED_ROUTES)for(const variant of [0,1])journey(route,variant,{mobile:true,pointer:true});
});

test('random start enters all six chapters directly and persists a sampled branch',()=>{
 const routes=['quake','air','tsunami','typhoon','military','cyber'];
 const original=Math.random;try{routes.forEach((route,i)=>{Math.random=()=>(i+.5)/6;const h=harness();h.click('[data-route=random]');assert.equal(h.state.route,route);assert.equal(h.nodes.get('dialog').open,false);if(EXPANDED_ROUTES.includes(route))assert.ok([0,1].includes(h.state.chapter.variant));});}finally{Math.random=original;}
});

test('completed typhoon save is backfilled once, and both branches survive replay',()=>{
 const old=journey('typhoon',0,{prepared:true});
 const h=harness(JSON.stringify(old.state),{standalone:true});
 const records=()=>JSON.parse(h.store.get('together-safe-completions-v1'));
 assert.equal(records().length,1);
 assert.ok(records()[0].notes.includes('有家庭聯絡約定'));
 h.click('#records-end');
 assert.match(h.nodes.get('dialog-content').innerHTML,/颱風來臨 · 已完成 1／2/);
 h.click('#records-back');
 assert.equal(records().length,1);
 h.click('#other-typhoon');
 assert.equal(h.state.chapter.variant,1);
 assert.equal(h.state.ended,false);
 reach(h,'door');h.click('#go');
 while(!h.state.ended){
  const task=expandedTask(h.state);
  if(!h.nodes.get('dialog').open)reach(h,task.id);
  const index=resolveEvent(h.state,task.id).choices.findIndex(c=>availableChoice(h.state,c));
  h.click(`[data-choice=${index}]`);
  if(task.id==='tFamily')assert.match(h.nodes.get('dialog-content').innerHTML,/怎麼讓爸爸知道/);
  h.click('#continue');
 }
 assert.equal(records().length,2);
 assert.ok(!h.buttons.some(b=>b.id==='other-typhoon'));
 h.click('#records-end');
 assert.match(h.nodes.get('dialog-content').innerHTML,/颱風來臨 · 已完成 2／2/);
 h.click('#records-back');h.click('#again');h.click('[data-route=quake]');
 h.nodes.get('completions').click();
 assert.match(h.nodes.get('dialog-content').innerHTML,/颱風來臨 · 已完成 2／2/);
});
