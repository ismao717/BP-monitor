import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];
assert.ok(script,'Application script exists');
test('application JavaScript syntax',()=>{new vm.Script(script);});
const lines=script.split('\n');
const helpers=['const dayKey=','function planPart(','function planStats('].map(prefix=>{const line=lines.find(x=>x.startsWith(prefix));assert.ok(line,prefix);return line;}).join('\n');
const ctx=vm.createContext({});
new vm.Script(helpers+'\n globalThis.calculate=planStats;').runInContext(ctx);
const r=(day,time)=>({measurement_local:'2026-12-'+String(day).padStart(2,'0')+'T'+time});
const stats=rows=>JSON.parse(JSON.stringify(ctx.calculate(rows)));
test('repeats do not increase day or session counts',()=>assert.deepEqual(stats([r(1,'07:00'),r(1,'07:01'),r(1,'21:00'),r(2,'07:00')]),{days:1,slots:3,readings:4}));
test('twenty primary readings complete ten days',()=>assert.deepEqual(stats(Array.from({length:10},(_,i)=>[r(i+1,'07:00'),r(i+1,'21:00')]).flat()),{days:10,slots:20,readings:20}));
test('forty readings including repeats still count as ten days',()=>assert.deepEqual(stats(Array.from({length:10},(_,i)=>[r(i+1,'07:00'),r(i+1,'07:01'),r(i+1,'21:00'),r(i+1,'21:01')]).flat()),{days:10,slots:20,readings:40}));
test('ten mornings alone cannot complete the assessment',()=>assert.equal(stats(Array.from({length:10},(_,i)=>r(i+1,'07:00'))).days,0));
test('DASH is inline and empty assessment forms are progressive',()=>{assert.ok(script.includes('educationStrip()'));assert.ok(!script.includes('.showModal()'));assert.ok(!script.includes('while(drafts.length<10)'));});

test('four patient navigation destinations with one measurement entry',()=>{
  const nav=lines.find(x=>x.startsWith('function nav(){'));
  assert.ok(nav);
  assert.deepEqual([...nav.matchAll(/\['(home|add|history|reading|more)',t\(/g)].map(m=>m[1]),['home','history','reading','more']);
  assert.ok(script.includes("p=p==='add'?'home':p"));
});
test('onboarding cards have no decorative icons',()=>{
  const onboard=lines.find(x=>x.startsWith('function onboard(){'));
  assert.ok(onboard);
  assert.ok(!onboard.includes('class="mark"'));
  assert.ok(!onboard.includes('<svg'));
  assert.ok(onboard.includes('mode:assessment')&&onboard.includes('mode:routine'));
});
test('secondary pages stay accessible under their parent tabs',()=>{
  const navgroup=lines.find(x=>x.startsWith('function navGroup('));
  assert.ok(navgroup);
  const context=vm.createContext({});
  new vm.Script(navgroup+';globalThis.group=navGroup;').runInContext(context);
  assert.equal(context.group('reports'),'history');
  assert.equal(context.group('guide'),'reading');
  assert.equal(context.group('dash'),'reading');
  assert.equal(context.group('settings'),'more');
  assert.equal(context.group('id'),'more');
});

test('selected morning session is preserved even with an evening timestamp',()=>{
  assert.deepEqual(stats([{...r(1,'21:00'),assessment_part:'morning'},{...r(1,'07:00'),assessment_part:'evening'}]),{days:1,slots:2,readings:2});
});
test('same chosen session at different times does not complete a full day',()=>{
  assert.deepEqual(stats([{...r(1,'07:00'),assessment_part:'morning'},{...r(1,'21:00'),assessment_part:'morning'}]),{days:0,slots:1,readings:2});
});
test('timestamp is independent from selected session in save flow',()=>{
  assert.ok(!script.includes('part!==activePart'));
  assert.ok(script.includes("rpc('save_slotted_reading',args)"));
  assert.ok(script.includes('p_at:dt.toISOString()'));
});
