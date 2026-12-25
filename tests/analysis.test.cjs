const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
const code=fs.readFileSync(require('node:path').join(__dirname,'../dist/backend.js'),'utf8');
const valid=JSON.stringify({actions:[{actor:'Mira',action:'Open the jammed door',probability:62.5,reason:'The door is damaged.'}]});
function harness(response=valid){let handler,config={connectionId:'profile',depth:2,timeout:30},provider=async()=>({content:response}),seq=0,writeAllowed=false;const replies=[],calls=[],writes=[],records=new Map(),events=new Map();const messages=[{id:'old',index_in_chat:0,role:'assistant',content:'EXCLUDED OLD TEXT'},{id:'prev',index_in_chat:1,role:'assistant',name:'Mira',content:'<tracker type="sim">{"injured":true}</tracker>',extra:{character_id:'c2'}},{id:'target',index_in_chat:2,role:'user',name:'Hero',content:'Mira attempts to open a jammed door.',swipe_id:0,swipes:['Mira attempts to open a jammed door.']}];const scope=(fn)=>(...args)=>{calls.push([fn,...args]);assert.equal(args.at(-1),'u');};const spindle={log:{info(){},error(){}},on:(e,f)=>events.set(e,f),onFrontendMessage:f=>handler=f,sendToFrontend:(p,u,s)=>{assert.equal(u,'u');assert.equal(s.frontendSessionId,'tab');replies.push(p);},chats:{get:async(id,u)=>{scope('chat')(id,u);return id==='chat'?{id,character_id:'c1',metadata:{group:true,character_ids:['c1','c2']}}:null;}},chat:{getMessages:async()=>structuredClone(messages),updateMessage:async(c,id,patch)=>{assert.ok(writeAllowed,'Analysis must not write');assert.equal(c,'chat');assert.equal(id,'target');writes.push(patch);const m=messages[2];m.content=patch.content;m.swipes[m.swipe_id]=m.content;events.get('MESSAGE_EDITED')({chatId:c});}},userStorage:{getJson:async(path,o)=>{assert.equal(o.userId,'u');return path==='analysis-settings.json'?config:structuredClone(records.get(path)||o.fallback);},setJson:async(path,v,o)=>{assert.equal(o.userId,'u');if(path==='analysis-settings.json')config=v;else records.set(path,structuredClone(v));}},connections:{list:async u=>{scope('profiles')(u);return [{id:'profile',name:'Test',provider:'openai',model:'model',api_key:'SECRET'}];},get:async(id,u)=>{scope('profile')(id,u);return id==='profile'?{id}:null;}},personas:{getActive:async u=>{scope('persona')(u);return {name:'Hero',description:'Athletic'};},getDefault:async()=>null},characters:{get:async(id,u)=>{scope('card')(id,u);return {name:id==='c1'?'Narrator':'Mira',description:'Character details',system_prompt:'DO NOT INCLUDE'};}},world_books:{getActivated:async(id,u)=>{scope('world')(id,u);return [{id:'l1'}];},entries:{get:async(id,u)=>{scope('entry')(id,u);return {comment:'Door lore',content:'Old hinges'};}}},generate:{quiet:async p=>{calls.push(['quiet',p]);return provider(p);}}};const context=vm.createContext({spindle,AbortController,setTimeout,clearTimeout});vm.runInContext(code,context);const req=async(command,extra={})=>{const p={type:command==='inspect'?'lar_request':'lar_analysis_request',command,requestId:'r'+(++seq),chatId:'chat',messageId:'target',...extra};await handler(p,'u','tab');return replies.at(-1);};return {req,messages,calls,events,context,setProvider:f=>provider=f,replies,writes,allowWrites:()=>writeAllowed=true};}
test('scoped settings expose only safe connection metadata and persist chosen settings',async()=>{const h=harness();let r=await h.req('settings');assert.equal(r.ok,true);assert.equal(r.profiles[0].api_key,undefined);assert.equal(r.settings.depth,2);r=await h.req('save_settings',{settings:{connectionId:'profile',depth:4,timeout:90}});assert.equal(r.ok,true);assert.equal(r.settings.depth,4);assert.equal((await h.req('settings')).settings.timeout,90);});
test('analysis uses explicit profile and user ID, only recent messages, group cards, tracker and activated lore',async()=>{const h=harness();const s=await h.req('inspect');const r=await h.req('analyze',{ticket:s.state.ticket});assert.equal(r.ok,true);assert.equal(r.actions[0].probability,62.5);const call=h.calls.find(x=>x[0]==='quiet')[1];assert.equal(call.userId,'u');assert.equal(call.connection_id,'profile');const c=JSON.parse(call.messages[1].content);assert.equal(c.target.actor,'Hero');assert.equal(c.previousMessages.length,1);assert.match(c.previousMessages[0].content,/<tracker/);assert.equal(c.characterCards.length,2);assert.equal(c.worldInfo[0].content,'Old hinges');assert.ok(!call.messages[1].content.includes('EXCLUDED OLD TEXT'));assert.ok(!call.messages[1].content.includes('DO NOT INCLUDE'));assert.equal(r.context.trackerBlocks,1);});
test('invalid, duplicate and boundary probability assessments are rejected; empty and fenced JSON accepted',()=>{const h=harness();const parse=s=>vm.runInContext('parseAssessment('+JSON.stringify(s)+')',h.context);assert.equal(parse('```json\n{"actions":[]}\n```').length,0);for(const raw of ['garbage','{"actions":[{"actor":"A","action":"B","reason":"C","probability":100}]}','{"actions":[{"actor":"A","action":"B","reason":"C","probability":"50"}]}',JSON.stringify({actions:[JSON.parse(valid).actions[0],JSON.parse(valid).actions[0]]})])assert.throws(()=>parse(raw));});
test('stale snapshot is rejected before provider call',async()=>{const h=harness();const s=await h.req('inspect');h.messages[2].content+=' changed';h.messages[2].swipes[0]=h.messages[2].content;const r=await h.req('analyze',{ticket:s.state.ticket});assert.equal(r.ok,false);assert.ok(!h.calls.some(x=>x[0]==='quiet'));});
test('edit during inference discards assessment',async()=>{const h=harness();const s=await h.req('inspect');h.setProvider(async()=>{h.events.get('MESSAGE_EDITED')({chatId:'chat'});return {content:valid};});const r=await h.req('analyze',{ticket:s.state.ticket});assert.equal(r.ok,false);assert.match(r.error,/changed/);});
test('invalid provider JSON fails without a transcript write',async()=>{const h=harness('not json');const s=await h.req('inspect');const r=await h.req('analyze',{ticket:s.state.ticket});assert.equal(r.ok,false);assert.match(r.error,/valid JSON/);});
test('cancellation aborts provider request and discards response',async()=>{const h=harness();const s=await h.req('inspect');let entered;const ready=new Promise(r=>entered=r);h.setProvider(p=>new Promise((resolve,reject)=>{entered();p.signal.addEventListener('abort',()=>reject(new Error('aborted')));}));const analysis=h.req('analyze',{requestId:'analysis',ticket:s.state.ticket});await ready;await h.req('cancel',{targetRequestId:'analysis'});const r=await analysis;assert.equal(r.ok,false);assert.match(r.error,/cancelled/);});

test('analysis sends discovery-before-filtering instructions and preserves distinct related candidates',async()=>{
  const actions=[{actor:'Mira',action:'Hold the jammed door in place',probability:75,reason:'The hinge is damaged.'},{actor:'Mira',action:'Lift the latch while holding the door',probability:55,reason:'The latch is obstructed.'}];
  const h=harness(JSON.stringify({actions}));h.messages[2].content='Mira attempts to hold the jammed door in place while trying to lift the obstructed latch.';h.messages[2].swipes[0]=h.messages[2].content;const s=await h.req('inspect');const r=await h.req('analyze',{ticket:s.state.ticket});
  assert.equal(r.ok,true);assert.equal(r.actions.length,2);
  const prompt=h.calls.find(x=>x[0]==='quiet')[1].messages[0].content;
  assert.ok(prompt.indexOf('1. DISCOVER')<prompt.indexOf('2. CHECK RESOLUTION'));
  assert.ok(prompt.indexOf('2. CHECK RESOLUTION')<prompt.indexOf('3. CHECK RELEVANCE'));
  assert.ok(prompt.includes('reasonably inferred from the text and established context'));
  assert.ok(prompt.includes('even when related, sequential or dependent'));
  assert.ok(prompt.includes('favor presenting the candidate for the user to select'));
});
test('manual assessment retains the targeted-action-only contract with the broader prompt',async()=>{
  const h=harness();const s=await h.req('inspect');
  const r=await h.req('manual',{ticket:s.state.ticket,manual:{actor:'Mira',action:'Open the jammed door'}});
  assert.equal(r.ok,true);assert.equal(r.manualAdded,true);assert.equal(r.actions.length,1);
  const call=h.calls.find(x=>x[0]==='quiet')[1];
  assert.match(call.messages[0].content,/ONLY that action in the target context; do not enumerate or return other actions/);
  assert.equal(JSON.parse(call.messages[1].content).manualAction.action,'Open the jammed door');
});

test('analysis prompt supports grounded deliberate inaction and unresolved social effectiveness without deciding voluntary choices',async()=>{
  const actions=[{actor:'Mira',action:'Remain silent to avoid drawing attention to the clue',probability:70,reason:'Speaking could reveal the clue, but the other participant is watching.'},{actor:'Mira',action:'Maintain a composed appearance to conceal observable signs of worry',probability:60,reason:'She has spoken calmly but may show visible tension.'}];
  const h=harness(JSON.stringify({actions}));h.messages[2].content='Mira deliberately does not answer the question, hoping to avoid drawing attention to the clue. She speaks calmly about another topic to hide her worry while the visitor watches.';h.messages[2].swipes[0]=h.messages[2].content;
  const s=await h.req('inspect');const r=await h.req('analyze',{ticket:s.state.ticket});
  assert.equal(r.ok,true);assert.equal(r.actions.length,2);
  const prompt=h.calls.find(x=>x[0]==='quiet')[1].messages[0].content;
  assert.match(prompt,/Include deliberate inaction/);
  assert.match(prompt,/Do not infer intent from ordinary absence of activity or an unanswered stimulus alone/);
  assert.match(prompt,/A completed performance is not proof that its intended effect was achieved/);
  assert.match(prompt,/Do not reject a grounded social attempt merely because its later consequences involve someone else's decisions/);
  assert.match(prompt,/without dictating another participant's private thoughts, consent, agreement or other voluntary choice/);
});

const manualRequest=(h,ticket,action)=>h.req('manual',{ticket,manual:{actor:'Mira',action}});
test('consecutive manual additions accumulate despite unrelated and duplicate edit notifications',async()=>{
  const h=harness();const inspected=await h.req('inspect');
  const initial=await h.req('analyze',{ticket:inspected.state.ticket});assert.equal(initial.ok,true);
  const first=await manualRequest(h,initial.ticket,'Try the latch');assert.equal(first.ok,true);assert.equal(first.actions.length,2);
  // A real edit outside the assessed 2-message window cannot invalidate its evidence.
  h.messages[0].content='Updated old text';h.events.get('MESSAGE_EDITED')({chatId:'chat',message:h.messages[0]});
  const second=await manualRequest(h,first.ticket,'Hold the door');assert.equal(second.ok,true);assert.equal(second.manualAdded,true);
  assert.deepEqual(Array.from(second.actions,a=>a.action),['Open the jammed door','Try the latch','Hold the door']);
  // A late/duplicate host notification does not change any transcript bytes.
  h.events.get('SWIPE_EDITED')({chatId:'chat',message:h.messages[2]});
  const third=await manualRequest(h,second.ticket,'Brace the hinge');assert.equal(third.ok,true);assert.equal(third.actions.length,4);
  assert.notEqual(third.ticket,second.ticket);
});
test('manual additions reject actual target edits, swipe changes, and edits to prior assessed context',async()=>{
  for(const change of [
    h=>{h.messages[2].content+=' Edited.';h.messages[2].swipes[0]=h.messages[2].content;},
    h=>{h.messages[2].swipes.push(h.messages[2].content);h.messages[2].swipe_id=1;},
    h=>{h.messages[1].content+=' New relevant context.';}
  ]){
    const h=harness(),s=await h.req('inspect'),first=await manualRequest(h,s.state.ticket,'Open the door');assert.equal(first.ok,true);
    change(h);h.events.get('MESSAGE_EDITED')({chatId:'chat'});
    const calls=h.calls.filter(x=>x[0]==='quiet').length;
    const r=await manualRequest(h,first.ticket,'Try the latch');assert.equal(r.ok,false);assert.equal(r.staleSession,true);
    assert.match(r.error,/target message or swipe changed|Recent messages used for assessment changed/);
    assert.equal(h.calls.filter(x=>x[0]==='quiet').length,calls);
  }
});
test('a genuine swipe event or completed generation still invalidates manual assessment',async()=>{
  for(const ev of ['MESSAGE_SWIPED','GENERATION_ENDED']){
    const h=harness(),s=await h.req('inspect'),first=await manualRequest(h,s.state.ticket,'Open the door');assert.equal(first.ok,true);
    h.events.get(ev)({chatId:'chat',generationId:'g'});
    const r=await manualRequest(h,first.ticket,'Try the latch');assert.equal(r.ok,false);assert.equal(r.staleSession,true);assert.match(r.error,/Chat activity changed/);
  }
});
test('outdated and expired tickets are diagnosed separately, even with an unchanged message',async()=>{
  const h=harness(),s=await h.req('inspect'),first=await manualRequest(h,s.state.ticket,'Open the door');assert.equal(first.ok,true);
  let r=await manualRequest(h,s.state.ticket,'Try the latch');assert.equal(r.ok,false);assert.match(r.error,/ticket is out of date/);
  vm.runInContext('for(const s of sessions.values())s.time-=300001',h.context);
  r=await manualRequest(h,first.ticket,'Try the latch');assert.equal(r.ok,false);assert.match(r.error,/session expired/);
});
test('empty missed-action result retains previous candidates and renews the ticket',async()=>{
  const h=harness(),s=await h.req('inspect'),first=await manualRequest(h,s.state.ticket,'Open the door');assert.equal(first.ok,true);
  h.setProvider(async()=>({content:'{"actions":[]}'}));
  const none=await manualRequest(h,first.ticket,'Ineligible action');assert.equal(none.ok,true);assert.equal(none.manualAdded,false);assert.equal(none.actions.length,1);
  h.setProvider(async()=>({content:valid}));
  const next=await manualRequest(h,none.ticket,'Try the latch');assert.equal(next.ok,true);assert.equal(next.actions.length,2);
});
test('candidate evidence survives reducing configured analysis depth',async()=>{
  const h=harness();await h.req('save_settings',{settings:{connectionId:'profile',depth:3,timeout:30}});
  const s=await h.req('inspect'),first=await manualRequest(h,s.state.ticket,'Open the door');assert.equal(first.ok,true);
  await h.req('save_settings',{settings:{connectionId:'profile',depth:2,timeout:30}});
  const second=await manualRequest(h,first.ticket,'Try the latch');assert.equal(second.ok,true);
  h.messages[0].content='Changed original depth';h.events.get('MESSAGE_EDITED')({chatId:'chat'});
  const third=await manualRequest(h,second.ticket,'Hold the door');assert.equal(third.ok,false);assert.match(third.error,/Recent messages used for assessment changed/);
});
test('roll after consecutive manual additions revalidates harmless late edits and preserves selected odds',async()=>{
  const h=harness(),s=await h.req('inspect'),first=await manualRequest(h,s.state.ticket,'Open the door');
  const next=await manualRequest(h,first.ticket,'Try the latch');assert.equal(next.ok,true);
  h.events.get('MESSAGE_EDITED')({chatId:'chat',message:{id:'old'}});
  h.allowWrites();
  const roll=await h.req('roll',{ticket:next.ticket,selections:[{index:1,probability:37.25}]});
  assert.equal(roll.ok,true);assert.equal(roll.state.records.length,1);assert.equal(roll.state.records[0].action,'Try the latch');
  assert.equal(roll.state.records[0].effectiveProbability,37.25);assert.equal(h.writes.length,1);assert.equal(roll.actions.length,1);
});
test('roll rejects changed recent transcript evidence even after successful manual assessment',async()=>{
  const h=harness(),s=await h.req('inspect'),first=await manualRequest(h,s.state.ticket,'Open the door');assert.equal(first.ok,true);
  h.messages[1].content+=' Changed recent context.';h.events.get('MESSAGE_EDITED')({chatId:'chat'});
  h.allowWrites();
  const roll=await h.req('roll',{ticket:first.ticket,selections:[{index:0,probability:37.25}]});
  assert.equal(roll.ok,false);assert.match(roll.error,/Recent messages used for assessment changed/);assert.equal(h.writes.length,0);
});
