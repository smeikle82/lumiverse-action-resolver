const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),test=require('node:test');
const code=fs.readFileSync(require('node:path').join(__dirname,'../dist/frontend.js'),'utf8').replace('export function setup','function setup')+'\nsetup(ctx);';
class El {constructor(tag){this.tag=tag;this.children=[];this.handlers={};this.disabled=false;this.style={};this.attrs={};} setAttribute(n,v){this.attrs[n]=v;} appendChild(e){this.children.push(e);return e;} replaceChildren(...e){this.children=e;} addEventListener(n,f){this.handlers[n]=f;} querySelector(){return this.children[0];} click(){if(!this.disabled)this.handlers.click?.();}}
function harness(){const events=new Map(),sent=[],injected=[],removed=[];let backend,stateHandler,modal,chat='c',id='m',seq=0,cleanup;const ctx={composer:{getState:()=>({chatId:chat,mounted:!!chat}),onChange:f=>(stateHandler=f,()=>{})},messages:{getLatestMessageId:()=>id},dom:{createElement:t=>new El(t),addStyle:()=>()=>{},findMessageElement:()=>new El('bubble'),inject:()=>{let w=new El('wrapper');w.appendChild(new El('button'));injected.push(w);return w;},uninject:w=>removed.push(w)},ui:{showModal:()=>{modal={root:new El('root'),onDismiss:f=>modal.cb=f,dismiss:()=>modal.cb?.()};return modal;}},events:{on:(e,f)=>(events.set(e,f),()=>events.delete(e))},uuid:{v4:()=>`req${++seq}`},sendToBackend:p=>{if(p.type==='lar_request')sent.push(p);},onBackendMessage:f=>(backend=f,()=>{})};cleanup=vm.runInNewContext(code,{ctx,setInterval:()=>1,clearInterval(){},setTimeout:()=>2,clearTimeout(){}});const find=(e,t)=>e.textContent===t?e:e.children.map(c=>find(c,t)).find(Boolean);return {events,sent,injected,removed,cleanup,click:()=>injected.at(-1).children[0].click(),find:t=>find(modal.root,t),reply:(data)=>backend({type:'lar_result',requestId:sent.at(-1).requestId,chatId:sent.at(-1).chatId,messageId:sent.at(-1).messageId,...data}),switch:(c,m)=>{chat=c;id=m;stateHandler();},modal:()=>modal};}
const initial={actor:'A',role:'assistant',swipe:0,content:'Narrative',block:'none',ticket:'req1'};
test('button is manual, reads latest message and moves with message progression',()=>{const h=harness();assert.equal(h.sent.length,0);h.click();assert.equal(h.sent[0].command,'inspect');h.reply({ok:true,state:initial});assert.equal(h.find('Insert test A'),undefined);h.modal().dismiss();h.switch('c','m2');assert.equal(h.removed.length,1);assert.equal(h.injected.length,2);h.cleanup();assert.equal(h.removed.length,2);});
test('generation disables button, chat switch prevents writes',()=>{const h=harness();h.events.get('GENERATION_STARTED')({chatId:'c',generationId:'g'});h.click();assert.equal(h.sent.length,0);h.events.get('GENERATION_ENDED')({chatId:'c',generationId:'g'});h.click();h.reply({ok:true,state:initial});h.switch('d','x');assert.ok(h.find('Message changed. Close and reopen the resolver.')||h.find('Message or chat changed. Close and reopen the resolver.'));assert.equal(h.sent.length,1);h.cleanup();});

test('unrelated and duplicate edit events no longer invalidate the open resolver',()=>{
  const h=harness();h.click();h.reply({ok:true,state:initial});
  for(const [event,payload] of [
    ['MESSAGE_EDITED',{chatId:'c',message:{id:'older',content:'Updated old message'}}],
    ['SWIPE_EDITED',{chatId:'c',message:{id:'m',content:'Narrative',swipe_id:0}}],
    ['MESSAGE_EDITED',{chatId:'c',messageId:'m'}]
  ]){
    h.events.get(event)(payload);
    assert.equal(h.find('Chat changed. Close and reopen the resolver.'),undefined);
    assert.equal(h.find('Message changed. Close and reopen the resolver.'),undefined);
  }
  // A known real target edit is still rejected immediately.
  h.events.get('MESSAGE_EDITED')({chatId:'c',message:{id:'m',content:'Changed',swipe_id:0}});
  assert.ok(h.find('Chat changed. Close and reopen the resolver.'));
  h.cleanup();
});
