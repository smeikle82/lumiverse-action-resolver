export function setup(ctx) {
  let root=null, attachedId=null, attachedChat=null, modal=null, pending=null, current=null, disposed=false;
  const resolutionCards=setupResolutionCards(ctx);
  const analysisUI=setupAnalysisUI(ctx,()=>current,()=>matches(),()=>render());
  const active = new Map();
  const unsub=[];
  const state=()=>ctx.composer.getState();
  const latest=()=>ctx.messages.getLatestMessageId();
  const element=(tag,text,cls)=>{const el=ctx.dom.createElement(tag); if(text!==undefined) el.textContent=text; if(cls) el.className=cls; return el;};
  const button=(label,fn)=>{const b=element('button',label,'lar-control'); b.type='button'; b.addEventListener('click',fn); return b;};
  const removeStyle=ctx.dom.addStyle(`
    .lar-anchor {display:flex;justify-content:flex-end;margin:4px 8px 8px;}
    .lar-control,.lar-dice {border:1px solid var(--lumiverse-border,#666);border-radius:8px;padding:7px 11px;background:var(--lumiverse-fill-subtle,#333);color:var(--lumiverse-text,inherit);cursor:pointer;}
    .lar-control:hover,.lar-dice:hover {background:var(--lumiverse-fill,#555);}
    .lar-control:disabled,.lar-dice:disabled {opacity:.45;cursor:default;}
    .lar-dice {display:inline-flex;align-items:center;gap:6px;font-size:12px;}
    .lar-dice svg {pointer-events:none;}
    .lar-modal {display:grid;gap:12px;font-size:13px;}
    .lar-modal p {margin:0;line-height:1.5;}
    .lar-preview {white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow:auto;padding:10px;border:1px solid var(--lumiverse-border,#666);border-radius:8px;font-size:12px;}
    .lar-actions {display:flex;flex-wrap:wrap;gap:8px;}
    .lar-status {color:var(--lumiverse-text-muted,inherit);font-size:12px;}
  `);
  function idle(chatId) {return !active.has(chatId);}
  function matches() {const s=state(); return current && s.chatId===current.chatId && latest()===current.messageId && idle(s.chatId);}
  function detach(){if(root)ctx.dom.uninject(root);root=null;attachedId=null;attachedChat=null;}
  function refresh(){
    if(disposed)return;
    resolutionCards.refresh();
    const s=state(), id=latest();
    if(root && (id!==attachedId || s.chatId!==attachedChat)) detach();
    if(!s.chatId||!id)return;
    if(!root){
      const bubble=ctx.dom.findMessageElement(id);if(!bubble)return;
      root=ctx.dom.inject(bubble,`<div class="lar-anchor"><button class="lar-dice" type="button" title="Resolve Actions" aria-label="Resolve Actions"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-linecap="round" d="M7 7h.01M17 7h.01M12 12h.01M7 17h.01M17 17h.01" stroke-width="3"/></svg>Resolve Actions</button></div>`,'beforeend');
      attachedId=id;attachedChat=s.chatId;
      const b=root?.querySelector('.lar-dice');if(!b){detach();return;}
      b.addEventListener('click',()=>open(s.chatId,id));
    }
    const b=root.querySelector('.lar-dice');if(b)b.disabled=!idle(s.chatId)||Boolean(pending);
    if(modal && !pending && !matches() && current?.data && !current.invalid){current.invalid=true;render('Message or chat changed. Close and reopen the resolver.');}
  }
  function render(status){
    if(!modal||!current)return;
    const panel=element('div',undefined,'lar-modal');
    panel.appendChild(element('p','v0.2.0 — contextual action assessment')); 
    if(status)panel.appendChild(element('p',status,'lar-status'));
    const d=current.data;
    if(d){
      panel.appendChild(element('p',`${d.actor} · ${d.role} · swipe ${d.swipe+1}`));
      panel.appendChild(analysisUI.render());
      const diagnostics=element('details');diagnostics.appendChild(element('summary','Message integration diagnostics (test fixtures only)'));
      diagnostics.appendChild(element('pre',d.content,'lar-preview'));
      diagnostics.appendChild(element('p',d.block==='test'?`Test block present (fixture ${d.variant.toUpperCase()}).`:d.block==='protected'?'Existing resolution is protected; this build will not alter it.':'No resolution block.'));
      const bar=element('div',undefined,'lar-actions');
      for(const [label,cmd] of [[d.block==='test'?'Replace with test A':'Insert test A','a'],['Replace with test B','b'],['Remove test block','remove']]){
        const b=button(label,()=>request(cmd));b.disabled=Boolean(pending||current.invalid||d.block==='protected'||(cmd==='remove'&&d.block!=='test')||(cmd==='b'&&d.block!=='test'));bar.appendChild(b);
      }
      diagnostics.appendChild(bar);panel.appendChild(diagnostics);
    }
    const close=button(pending?'Close (request still running)':'Close',()=>modal?.dismiss());panel.appendChild(close);
    modal.root.replaceChildren(panel);
  }
  function open(chatId,messageId){
    if(pending||modal||!idle(chatId)||state().chatId!==chatId||latest()!==messageId)return;
    current={chatId,messageId,data:null,invalid:false};
    modal=ctx.ui.showModal({title:'Lumi Action Resolver · v0.2.0',width:560,maxHeight:620});
    modal.onDismiss(()=>{analysisUI.close();modal=null;current=null;});
    request('inspect');
  }
  function request(command){
    if(pending||!matches()||current.invalid)return;
    const p={type:'lar_request',requestId:ctx.uuid.v4(),chatId:current.chatId,messageId:current.messageId,command,ticket:current.data?.ticket};
    pending={...p,timer:null};
    render(command==='inspect'?'Retrieving saved message…':'Saving test change…');refresh();
    const requestId=p.requestId;
    pending.timer=setTimeout(()=>{if(pending?.requestId===requestId){pending.timedOut=true;if(current){current.invalid=true;render('Server response not received. Check the chat before retrying. Reload if necessary.');}}},30000);
    try{ctx.sendToBackend(p);}catch(e){clearTimeout(pending.timer);pending=null;current.invalid=true;render(String(e));refresh();}
  }
  unsub.push(ctx.onBackendMessage(p=>{
    if(analysisUI.receive(p))return;
    if(p?.type!=='lar_result'||!pending||p.requestId!==pending.requestId||p.chatId!==pending.chatId||p.messageId!==pending.messageId)return;
    const op=pending;clearTimeout(op.timer);pending=null;
    if(current&&current.chatId===p.chatId&&current.messageId===p.messageId){
      if(!p.ok){current.invalid=true;render((p.error||'Request failed.')+(p.uncertain?' Check the stored message before retrying.':'')+' Close and reopen.');}
      else if(!matches()){current.invalid=true;render('Chat changed; inspect the saved message before continuing.');}
      else{current.data=p.state;current.invalid=false;render(op.command==='inspect'?'Ready.':p.written?'Saved. The host should refresh the chat via MESSAGE_EDITED.':'No change needed.');}
    }
    refresh();
  }));
  unsub.push(ctx.composer.onChange(()=>refresh()));
  for(const ev of ['MESSAGE_SENT','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','SWIPE_EDITED','CHAT_SWITCHED','GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED']){
    unsub.push(ctx.events.on(ev,e=>{
      const id=e?.chatId;
      if(id&&ev==='GENERATION_STARTED'){const a=active.get(id)||new Set();a.add(e.generationId||'unknown');active.set(id,a);}
      if(id&&(ev==='GENERATION_ENDED'||ev==='GENERATION_STOPPED')){const a=active.get(id);if(a){if(e.generationId)a.delete(e.generationId);else a.clear();if(!a.size)active.delete(id);}}
      if(current&&!pending&&id===current.chatId){
        // The host may deliver our own MESSAGE_EDITED event after the RPC acknowledgement.
        const m=e?.message;
        const sameAck=ev==='MESSAGE_EDITED' && m?.id===current.messageId && m.content===current.data?.content && (m.swipe_id??0)===current.data?.swipe;
        if(!sameAck){current.invalid=true;render('Chat changed. Close and reopen the resolver.');}
      }
      refresh();
    }));
  }
  const timer=setInterval(()=>{try{refresh();}catch(e){/* Host remount; retry on next tick. */}},750);
  refresh();
  return ()=>{disposed=true;analysisUI.dispose();resolutionCards.dispose();clearInterval(timer);if(pending)clearTimeout(pending.timer);pending=null;for(const u of unsub)u();if(modal)modal.dismiss();detach();removeStyle();};
}
