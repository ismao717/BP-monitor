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

test('daily recording sections are independent and repeats expand only on request', async () => {
  const context=vm.createContext({document:{querySelector:()=>null},navigator:{language:'en'},crypto:globalThis.crypto,clearTimeout,setTimeout,confirm:()=>true,alert:()=>{}});
  const appScript=script.slice(0,script.indexOf("window.addEventListener('beforeunload'"));
  new vm.Script(appScript+"\nrender=()=>{}; globalThis.run=async()=>{api=demoApi();profile=api.profile();await rpc('set_mode',{p_mode:'assessment'});await loadPatient();activeDay=localDate().slice(0,10);activePart='morning';return assessment()};").runInContext(context);
  let html=await context.run();
  assert.match(html,/id="measurement-morning"/);
  assert.match(html,/id="measurement-evening"/);
  assert.doesNotMatch(html,/slot-tabs|slot-tab /);
  assert.equal((html.match(/data-reading="/g)||[]).length,1);
  assert.match(html,/data-act="slot:evening"/);
  await new vm.Script("drafts[0].s='123';drafts[0].d='78';saveDraft(drafts[0])").runInContext(context);
  html=new vm.Script('assessment()').runInContext(context);
  assert.equal((html.match(/data-reading="/g)||[]).length,0);
  assert.match(html,/data-act="repeat:morning"/);
  assert.match(html,/Wait at least 1 minute/);
  new vm.Script("chooseSlot('evening');assessment()").runInContext(context);
  await new vm.Script("drafts[0].s='125';drafts[0].d='80';saveDraft(drafts[0])").runInContext(context);
  html=new vm.Script('assessment()').runInContext(context);
  assert.match(html,/1 of 10 days complete/);
  assert.equal((html.match(/class="measurement-complete"/g)||[]).length,2);
  html=new vm.Script("chooseSlot('morning',activeDay,true);assessment()").runInContext(context);
  assert.equal((html.match(/data-reading="/g)||[]).length,1);
  assert.match(html,/Skip second reading/);
  await new vm.Script("drafts[0].s='126';drafts[0].d='81';saveDraft(drafts[0])").runInContext(context);
  html=new vm.Script('assessment()').runInContext(context);
  assert.match(html,/1 of 10 days complete/);
  assert.match(html,/Repeat reading/);
  assert.doesNotMatch(html,/data-act="repeat:morning"/);
  assert.match(html,/data-act="repeat:evening"/);
  html=new vm.Script("lang='ar';assessment()").runInContext(context);
  assert.match(html,/الصباح/);
  assert.match(html,/المساء/);
  assert.match(html,/تم إكمال 1 من 10 أيام/);
});

test('blank reading prepopulates selected date without creating an unsaved draft',()=>{
  const context=vm.createContext({document:{querySelector:()=>null},navigator:{language:'en'},crypto:globalThis.crypto});
  new vm.Script(script.slice(0,script.indexOf("window.addEventListener('beforeunload'"))).runInContext(context);
  const value=new vm.Script("profile={patient:{mode:'assessment'}};activeDay='2026-01-01';drafts=[blank()];[draftDate(drafts[0]),unsaved()]").runInContext(context);
  assert.ok(value[0].startsWith('2026-01-01T'));
  assert.equal(value[1],false);
});

test('all measurement advice is preserved in three localized expandable groups',()=>{
  const context=vm.createContext({document:{querySelector:()=>null},navigator:{language:'en'},crypto:globalThis.crypto});
  new vm.Script(script.slice(0,script.indexOf("window.addEventListener('beforeunload'"))).runInContext(context);
  const english=new vm.Script('guide()').runInContext(context);
  assert.equal((english.match(/class="guide-group"/g)||[]).length,3);
  assert.equal((english.match(/class="guide-topic"/g)||[]).length,6);
  assert.match(english,/Choose a cuff that fits your upper arm/);
  assert.match(english,/Do not watch television/);
  assert.match(english,/before taking your morning medications/);
  assert.match(english,/Share your measurements with your treating physician/);
  assert.match(english,/assets\/illustrations\/device.webp/);
  assert.match(english,/assets\/illustrations\/posture.webp/);
  assert.doesNotMatch(english,/<svg/);
  const arabic=new vm.Script("lang='ar';guide()").runInContext(context);
  assert.match(arabic,/الاستعداد للقياس/);
  assert.match(arabic,/لا تشاهد التلفاز/);
  assert.match(arabic,/alt="رسم توضيحي لمريض/);
  assert.doesNotMatch(arabic,/<svg/);
  const education=new vm.Script('educationStrip()').runInContext(context);
  assert.doesNotMatch(education,/<svg|<img/);
  assert.match(education,/nav:dash/);
  assert.match(education,/nav:hypertension/);
});
test('education artwork and self-hosted fonts exist and build preserves them',()=>{
  for (const name of ['device','posture','dash']){
    const image = readFileSync(new URL('../assets/illustrations/'+name+'.webp',import.meta.url));
    assert.equal(image.subarray(0,4).toString(),'RIFF');
    assert.equal(image.subarray(8,12).toString(),'WEBP');
  }
  for (const name of ['noto-sans-regular','noto-sans-bold','noto-sans-arabic-regular','noto-sans-arabic-bold']){
    assert.equal(readFileSync(new URL('../assets/fonts/'+name+'.woff',import.meta.url)).subarray(0,4).toString(),'wOFF');
    assert.ok(html.includes('./assets/fonts/'+name+'.woff'));
  }
  assert.match(readFileSync(new URL('../build.mjs',import.meta.url),'utf8'),/cp\('assets','dist\/assets'/);
});
