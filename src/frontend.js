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
    .lar-anchor {display:flex;justify-content:flex-end;margin:8px 4px 4px;}
    .lar-modal,.lar-anchor {
      --lar-accent:var(--lumiverse-primary-text,var(--lumiverse-accent,#a78bfa));
      --lar-accent-bg:var(--lumiverse-primary-light,rgba(147,112,219,.12));
      --lar-border:var(--lumiverse-border,rgba(128,128,128,.25));
      --lar-raised:var(--lumiverse-surface-raised,var(--lumiverse-bg-elevated,transparent));
      --lar-muted:var(--lumiverse-text-muted,inherit);
      color:var(--lumiverse-text,inherit);
    }
    .lar-control,.lar-dice {box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:8px 14px;border:1px solid var(--lar-border);border-radius:10px;background:var(--lumiverse-fill-subtle,transparent);color:inherit;cursor:pointer;font:inherit;font-weight:600;line-height:1.3;transition:background .15s,border-color .15s;}
    .lar-control:hover:not(:disabled),.lar-dice:hover:not(:disabled) {background:var(--lumiverse-surface-hover,var(--lumiverse-fill-hover,rgba(128,128,128,.15)));border-color:var(--lar-accent);}
    .lar-control:disabled,.lar-dice:disabled {opacity:.45;cursor:default;}
    .lar-control:focus-visible,.lar-dice:focus-visible,.lar-modal input:focus-visible,.lar-modal select:focus-visible,.lar-modal summary:focus-visible {outline:2px solid var(--lar-accent);outline-offset:2px;}
    .lar-dice {font-size:12px;min-height:34px;color:var(--lar-accent);background:var(--lar-accent-bg);border-color:var(--lumiverse-primary-020,var(--lar-border));}
    .lar-dice svg {pointer-events:none;}
    .lar-primary {background:var(--lumiverse-primary-deep,var(--lar-accent-bg));color:var(--lumiverse-primary-deep-contrast,var(--lar-accent));border-color:var(--lumiverse-primary-muted,var(--lar-accent));}
    .lar-primary:hover:not(:disabled) {background:var(--lumiverse-primary-deep-hover,var(--lar-accent-bg));}
    .lar-danger {color:var(--lumiverse-danger,#df8585);}
    .lar-quiet {background:transparent;border-color:transparent;}
    .lar-modal {display:flex;flex-direction:column;gap:14px;font-size:14px;line-height:1.5;min-width:0;max-height:min(680px,calc(100dvh - 150px));}
    .lar-modal p {margin:0;line-height:1.5;}
    .lar-modal-header {display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:8px;flex-shrink:0;}
    .lar-message-meta {display:grid;gap:2px;min-width:0;overflow-wrap:anywhere;}
    .lar-message-meta strong {font-size:15px;font-weight:650;}
    .lar-status {color:var(--lar-muted);font-size:12px;overflow-wrap:anywhere;}
    .lar-modal-status {padding:10px 12px;border-radius:10px;background:var(--lumiverse-fill-subtle,transparent);border:1px solid var(--lar-border);}
    @media (max-width:480px) {.lar-modal {font-size:13px;gap:10px;max-height:min(680px,calc(100dvh - 132px));}.lar-control {padding:8px 11px;}}
    @media (prefers-reduced-motion:reduce) {.lar-control,.lar-dice {transition:none;}}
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
    const d=current.data;
    const header=element('div',undefined,'lar-modal-header');
    if(d){
      const meta=element('div',undefined,'lar-message-meta');
      meta.appendChild(element('strong',d.actor));
      meta.appendChild(element('span',`${d.role} · Swipe ${d.swipe+1}`,'lar-status'));
      header.appendChild(meta);
    }
    const close=button(pending?'Close (request still running)':'Close',()=>modal?.dismiss());close.className='lar-control lar-quiet';
    header.appendChild(close);panel.appendChild(header);
    if(status && status!=='Ready.')panel.appendChild(element('p',status,'lar-status lar-modal-status'));
    if(d){
      panel.appendChild(analysisUI.render());
      if(d.block==='test')panel.appendChild(button('Remove legacy test block',()=>request('remove')));
    }
    modal.root.replaceChildren(panel);
  }
  function open(chatId,messageId){
    if(pending||modal||!idle(chatId)||state().chatId!==chatId||latest()!==messageId)return;
    current={chatId,messageId,data:null,invalid:false};
    modal=ctx.ui.showModal({title:'Action Resolver',width:780,maxHeight:800});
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
        const edit=['MESSAGE_EDITED','SWIPE_EDITED'].includes(ev);
        const targetChanged=m?.id===current.messageId&&(
          (typeof m.content==='string'&&m.content!==current.data?.content)||
          (Number.isInteger(m.swipe_id)&&m.swipe_id!==current.data?.swipe));
        const ownWrite=analysisUI.isWriting()&&edit;
        // An edit notification alone does not prove the target/context changed.
        // The backend revalidates transcript evidence before further assessment;
        // the roll entry also revalidates evidence, then requires strict write checks.
        if(!ownWrite&&(!edit||targetChanged)){current.invalid=true;render('Chat changed. Close and reopen the resolver.');}
      }
      refresh();
    }));
  }
  const timer=setInterval(()=>{try{refresh();}catch(e){/* Host remount; retry on next tick. */}},750);
  refresh();
  return ()=>{disposed=true;analysisUI.dispose();resolutionCards.dispose();clearInterval(timer);if(pending)clearTimeout(pending.timer);pending=null;for(const u of unsub)u();if(modal)modal.dismiss();detach();removeStyle();};
}
