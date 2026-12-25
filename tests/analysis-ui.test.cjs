const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/resolution-card.js'),'utf8')+'\n'+fs.readFileSync(require('node:path').join(__dirname,'../src/analysis-ui.js'),'utf8')+'\nsetupAnalysisUI(ctx,getCurrent,isCurrent,redraw);';
class El{constructor(tag){this.tag=tag;this.children=[];this.handlers={};this.disabled=false;this.style={};this.attrs={};}setAttribute(n,v){this.attrs[n]=v;} appendChild(e){this.children.push(e);return e;}addEventListener(n,f){this.handlers[n]=f;}click(){if(!this.disabled)this.handlers.click?.();}}
function harness(){const sent=[];let n=0,valid=true,draws=0;const c={chatId:'c',messageId:'m',data:{ticket:'t'}};const ctx={dom:{createElement:t=>new El(t),addStyle:()=>()=>{}},uuid:{v4:()=>`r${++n}`},sendToBackend:p=>sent.push(p)};const api=vm.runInNewContext(source,{ctx,getCurrent:()=>c,isCurrent:()=>valid,redraw:()=>draws++,setTimeout:()=>1,clearTimeout(){}});const find=(e,p)=>p(e)?e:e.children.map(x=>find(x,p)).find(Boolean);const response=(extra)=>{const p=sent.at(-1);api.receive({type:'lar_analysis_result',requestId:p.requestId,command:p.command,chatId:'c',messageId:'m',ok:true,...extra});};return {api,sent,c,find,response,invalid:()=>{valid=false;}};}
const config={connectionId:'profile',depth:2,timeout:120},profiles=[{id:'profile',name:'Existing profile',model:'model'}];
test('loads profiles and only analyzes on explicit click; selects candidates without writing',()=>{const h=harness();h.api.render();assert.equal(h.sent.length,1);assert.equal(h.sent[0].command,'settings');h.response({settings:config,profiles});const panel=h.api.render();h.find(panel,e=>e.textContent==='Analyze actions').click();assert.equal(h.sent.at(-1).command,'analyze');assert.equal(h.sent.at(-1).ticket,'t');h.response({actions:[{actor:'Mira',action:'Open door',probability:65,reason:'Jammed door'}],context:{messages:2,persona:'Hero',characters:['Mira'],worldInfo:1,trackerBlocks:1}});const result=h.api.render();assert.ok(h.find(result,e=>e.textContent==='65%'));assert.ok(h.find(result,e=>e.textContent==='Jammed door'));const check=h.find(result,e=>e.type==='checkbox');assert.equal(check.checked,true);check.checked=false;check.handlers.change();assert.ok(h.find(result,e=>e.textContent?.startsWith('0 of 1 selected')));assert.equal(h.sent.length,2);h.api.dispose();});
test('no selected profile disables analysis; save persists explicit choice',()=>{const h=harness();h.api.render();h.response({settings:{...config,connectionId:''},profiles});const p=h.api.render();assert.ok(h.find(p,e=>e.textContent==='Analysis & dice settings'));h.find(p,e=>e.textContent==='Actions').click();assert.equal(h.find(h.api.render(),e=>e.textContent==='Analyze actions').disabled,true);h.find(h.api.render(),e=>e.textContent==='⚙ Settings').click();const settings=h.api.render();const select=h.find(settings,e=>e.tag==='select');select.value='profile';select.handlers.change();h.find(settings,e=>e.textContent==='Save settings').click();assert.equal(h.sent.at(-1).command,'save_settings');assert.equal(h.sent.at(-1).settings.connectionId,'profile');h.api.dispose();});
test('closing an in-flight assessment sends cancellation; late responses ignored',()=>{const h=harness();h.api.render();h.response({settings:config,profiles});h.find(h.api.render(),e=>e.textContent==='Analyze actions').click();const id=h.sent.at(-1).requestId;h.api.close();assert.equal(h.sent.at(-1).command,'cancel');assert.equal(h.sent.at(-1).targetRequestId,id);assert.equal(h.api.receive({type:'lar_analysis_result',requestId:id,ok:true}),true);h.api.dispose();});
const candidate={actor:'Mira',action:'Open door',probability:65,reason:'Jammed door'};
const context={messages:2,persona:'Hero',characters:['Mira'],worldInfo:1,trackerBlocks:1,warnings:['Example warning']};
function ready(h,actions=[candidate],exceptionalFrequency=10){
  h.api.render();h.response({settings:{...config,exceptionalFrequency},profiles});
  h.find(h.api.render(),e=>e.textContent==='Analyze actions').click();
  h.response({actions,context});
  return h.api.render();
}
test('exact input and slider update four-tier odds and preserve override across tabs',()=>{
  const h=harness();let p=ready(h);
  const range=h.find(p,e=>e.type==='range'),number=h.find(p,e=>e.type==='number');
  assert.ok(h.find(p,e=>e.textContent==='6.5%'));assert.ok(h.find(p,e=>e.textContent==='58.5%'));
  range.value='80.5';range.handlers.input();assert.equal(number.value,'80.5');
  assert.ok(h.find(p,e=>e.textContent==='80.5%'));assert.ok(h.find(p,e=>e.textContent==='8.05%'));assert.ok(h.find(p,e=>e.textContent==='72.45%'));
  number.value='37.25';number.handlers.input();assert.equal(range.value,'37.25');
  h.find(p,e=>e.textContent==='Context').click();p=h.api.render();assert.ok(h.find(p,e=>e.textContent==='Example warning'));
  h.find(p,e=>e.textContent==='Actions (1)').click();p=h.api.render();assert.equal(h.find(p,e=>e.type==='number').value,'37.25');
  h.find(p,e=>e.textContent==='Roll selected actions').click();assert.equal(h.sent.at(-1).command,'roll');assert.equal(h.sent.at(-1).selections[0].probability,37.25);h.api.dispose();
});
test('empty/invalid odds do not write; reset restores assessed value, zero odds remain valid',()=>{
  const h=harness();let p=ready(h,[candidate],50);
  const precise=h.find(p,e=>e.type==='number');precise.value='';precise.handlers.input();
  assert.equal(precise.attrs['aria-invalid'],'true');h.find(p,e=>e.textContent==='Roll selected actions').click();assert.equal(h.sent.at(-1).command,'analyze');
  p=h.api.render();h.find(p,e=>e.textContent==='Reset').click();assert.equal(h.find(p,e=>e.type==='number').value,'65');
  const exact=h.find(p,e=>e.type==='number');exact.value='0';exact.handlers.input();assert.ok(h.find(p,e=>e.textContent==='50%'));
  h.find(p,e=>e.textContent==='Roll selected actions').click();assert.equal(h.sent.at(-1).selections[0].probability,0);h.api.dispose();
});
test('select all / clear and individual selections preserve candidate-index payloads',()=>{
  const h=harness();let p=ready(h,[candidate,{...candidate,action:'Try the window'}]);
  h.find(p,e=>e.textContent==='Clear selection').click();p=h.api.render();assert.equal(h.find(p,e=>e.textContent==='Roll selected actions').disabled,true);
  h.find(p,e=>e.textContent==='Select all').click();p=h.api.render();const check=h.find(p,e=>e.type==='checkbox');check.checked=false;check.handlers.change();
  h.find(p,e=>e.textContent==='Roll selected actions').click();assert.equal(h.sent.at(-1).selections.length,1);assert.equal(h.sent.at(-1).selections[0].index,1);h.api.dispose();
});
test('roll confirmation is explicit and Results tab exposes stored mechanics, reroll and removal',()=>{
  const h=harness();let p=ready(h);h.find(p,e=>e.textContent==='Roll selected actions').click();
  h.response({ok:false,confirmationRequired:true,pendingCount:1,error:'Earlier resolution may be pending'});
  p=h.api.render();assert.ok(!h.find(p,e=>e.textContent==='Reroll'));h.find(p,e=>e.textContent==='Replace earlier results and roll').click();assert.equal(h.sent.at(-1).confirmReplace,true);
  const rec={...candidate,assessedProbability:65,effectiveProbability:65,exceptionalFrequency:10,outcome:'yes_and',roll:2.1,history:[]};
  h.response({state:{ticket:'roll-ticket',records:[rec]},actions:[]});p=h.api.render();
  assert.ok(h.find(p,e=>e.textContent==='Yes, and…'));assert.ok(h.find(p,e=>e.textContent==='2.1000'));
  const range=h.find(p,e=>e.type==='range');range.value='25';range.handlers.input();h.find(p,e=>e.textContent==='Reroll').click();assert.equal(h.sent.at(-1).probability,25);assert.equal(h.sent.at(-1).index,0);
  h.response({state:{ticket:'reroll-ticket',records:[{...rec,history:[rec]}]},actions:[]});p=h.api.render();assert.ok(h.find(p,e=>e.textContent==='Roll history (1)'));
  h.find(p,e=>e.textContent==='Remove resolution').click();assert.equal(h.sent.at(-1).command,'remove_resolution');h.api.dispose();
});
test('manual action uses explicit assessment and draft survives switching tabs',()=>{
  const h=harness();h.api.render();h.response({settings:config,profiles});let p=h.api.render();
  const field=h.find(p,e=>e.type==='text');field.value='Mira';field.handlers.input();
  h.find(p,e=>e.textContent==='Context').click();h.find(h.api.render(),e=>e.textContent==='Actions').click();p=h.api.render();
  assert.equal(h.find(p,e=>e.type==='text').value,'Mira');const second=h.find(p,e=>e.type==='text'&&e.value==='');second.value='Try a window';second.handlers.input();
  h.find(p,e=>e.textContent==='Assess manual action').click();assert.equal(h.sent.at(-1).command,'manual');assert.equal(h.sent.at(-1).manual.actor,'Mira');assert.equal(h.sent.at(-1).manual.action,'Try a window');h.api.dispose();
});

test('consecutive manual assessments use renewed tickets and retain selections and exact odds',()=>{
  const h=harness();
  h.api.render();h.response({settings:config,profiles});
  h.find(h.api.render(),e=>e.textContent==='Analyze actions').click();
  const second={...candidate,action:'Try the latch'},third={...candidate,action:'Hold the door'},fourth={...candidate,action:'Brace the hinge'};
  h.response({actions:[candidate,second],context,ticket:'analysis-ticket'});
  let p=h.api.render();
  const all=(e,predicate)=>[...(predicate(e)?[e]:[]),...e.children.flatMap(c=>all(c,predicate))];
  const checks=all(p,e=>e.type==='checkbox');
  checks[0].checked=false;checks[0].handlers.change();
  p=h.api.render();const exact=all(p,e=>e.type==='number')[1];exact.value='37.25';exact.handlers.input();
  const add=(a,ticket,actions,nextTicket)=>{
    p=h.api.render();
    const fields=all(p,e=>e.type==='text');
    fields[0].value=a.actor;fields[0].handlers.input();fields[1].value=a.action;fields[1].handlers.input();
    h.find(p,e=>e.textContent==='Assess manual action').click();
    assert.equal(h.sent.at(-1).ticket,ticket);
    h.response({actions,context,ticket:nextTicket,manualAdded:true});
  };
  add(third,'analysis-ticket',[candidate,second,third],'manual-ticket1');
  add(fourth,'manual-ticket1',[candidate,second,third,fourth],'manual-ticket2');
  p=h.api.render();
  assert.deepEqual(all(p,e=>e.type==='checkbox').map(e=>e.checked),[false,true,true,true]);
  assert.equal(all(p,e=>e.type==='number')[1].value,'37.25');
  h.find(p,e=>e.textContent==='Roll selected actions').click();
  const roll=h.sent.at(-1);assert.equal(roll.ticket,'manual-ticket2');
  assert.deepEqual(Array.from(roll.selections,x=>x.index),[1,2,3]);assert.equal(roll.selections[0].probability,37.25);
  h.api.dispose();
});
test('specific stale-session error is displayed and prevents further assessment',()=>{
  const h=harness();let p=ready(h);h.find(p,e=>e.textContent==='Analyze again').click();
  h.response({ok:false,staleSession:true,error:'Resolver session expired. Close and reopen the resolver.'});
  p=h.api.render();assert.ok(h.find(p,e=>e.textContent==='Resolver session expired. Close and reopen the resolver.'));
  assert.equal(h.find(p,e=>e.textContent==='Assess manual action'),undefined);h.api.dispose();
});
