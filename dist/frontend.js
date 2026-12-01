// Presentation only: never writes to the transcript or initiates generation.
const LAR_OUTCOMES = Object.freeze({yes_and:'Yes, and…',yes:'Yes',no:'No',no_and:'No, and…'});
const LAR_CARD_CSS = `
.lar-resolution {margin:8px 0;border:1px solid var(--lumiverse-border,#555);border-top:2px solid var(--lumiverse-accent,#a78bfa);border-radius:var(--lumiverse-radius,10px);background:var(--lumiverse-fill-subtle,transparent);color:var(--lumiverse-text,inherit);overflow:hidden;font-size:13px;}
.lar-resolution summary {display:flex;align-items:center;gap:8px;padding:10px 12px;cursor:pointer;list-style:none;}
.lar-resolution summary::-webkit-details-marker {display:none;}
.lar-resolution summary:focus-visible {outline:2px solid var(--lumiverse-accent,#a78bfa);outline-offset:-3px;}
.lar-res-heading {flex:1;min-width:0;display:grid;gap:3px;}
.lar-res-title {font-weight:600;}
.lar-res-meta,.lar-res-actor {font-size:11px;color:var(--lumiverse-text-muted,inherit);}
.lar-res-arrow {color:var(--lumiverse-text-muted,inherit);transition:transform .15s;}
.lar-resolution[open] .lar-res-arrow {transform:rotate(180deg);}
.lar-res-body {border-top:1px solid var(--lumiverse-border,#555);padding:0 12px;}
.lar-res-row {display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;}
.lar-res-row+.lar-res-row {border-top:1px solid var(--lumiverse-border,#555);}
.lar-res-action {min-width:0;overflow-wrap:anywhere;display:grid;gap:3px;}
.lar-res-outcome {font-weight:600;text-align:right;flex-shrink:0;}
.lar-res-success {color:var(--lumiverse-success,#65a986);}
.lar-res-failure {color:var(--lumiverse-danger,#df8585);}
.lar-res-invalid {white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;max-height:240px;overflow:auto;}
`;
function parseResolutionCard(raw) {
  try {
    const data=JSON.parse(raw);
    if(!Array.isArray(data?.actions)||!data.actions.length||!data.actions.every(a=>a&&typeof a.actor==='string'&&a.actor.trim()&&typeof a.action==='string'&&a.action.trim()&&Object.prototype.hasOwnProperty.call(LAR_OUTCOMES,a.outcome)))throw new Error('Invalid resolution');
    return {actions:data.actions.map(a=>({actor:a.actor,action:a.action,outcome:a.outcome})),raw};
  } catch (_) {return {actions:null,raw};}
}
function setupResolutionCards(ctx) {
  // Older hosts keep the raw JSON visible rather than silently losing the outcome.
  if(typeof ctx.messages?.registerTagInterceptor!=='function')return {refresh(){},dispose(){}};
  const cards=new Map(), waiting=new Set(), unsub=[];
  let chatId=null, disposed=false;
  const activeChat=()=>ctx.composer.getState().chatId||null;
  const el=(tag,cls,text)=>{const e=ctx.dom.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const drop=id=>{const c=cards.get(id);if(c?.mount)ctx.dom.uninject(c.mount);cards.delete(id);waiting.delete(id);};
  const syncChat=()=>{const id=activeChat();if(id!==chatId){for(const key of cards.keys())drop(key);chatId=id;}return id;};
  function paint(id) {
    const c=cards.get(id);if(!c||disposed||c.mount)return;
    const bubble=ctx.dom.findMessageElement(id);if(!bubble){waiting.add(id);return;}
    const mount=ctx.dom.inject(bubble,'<div class="lar-resolution-host"></div>','beforeend');
    if(!mount){waiting.add(id);return;}
    const details=el('details','lar-resolution');details.open=Boolean(c.open);
    const summary=el('summary');summary.appendChild(el('span','lar-res-icon','⚄'));
    const heading=el('span','lar-res-heading');heading.appendChild(el('span','lar-res-title','Action Resolution'));
    const a=c.data.actions;
    const wins=a?a.filter(x=>x.outcome==='yes'||x.outcome==='yes_and').length:0;
    heading.appendChild(el('span','lar-res-meta',a?`${a.length} resolved ${a.length===1?'action':'actions'} · ${wins} success · ${a.length-wins} failure`:'Unreadable resolution · expand to inspect'));
    summary.appendChild(heading);summary.appendChild(el('span','lar-res-arrow','⌄'));details.appendChild(summary);
    const body=el('div','lar-res-body');
    if(a)for(const action of a){const row=el('div','lar-res-row'),left=el('div','lar-res-action');left.appendChild(el('strong',null,action.action));left.appendChild(el('span','lar-res-actor',action.actor));row.appendChild(left);row.appendChild(el('span',`lar-res-outcome lar-res-${action.outcome.startsWith('yes')?'success':'failure'}`,LAR_OUTCOMES[action.outcome]));body.appendChild(row);}
    else body.appendChild(el('pre','lar-res-invalid',c.data.raw));
    details.appendChild(body);mount.appendChild(details);c.mount=mount;c.details=details;waiting.delete(id);
  }
  function put(id,raw) {
    const old=cards.get(id);if(old?.data.raw===raw){paint(id);return;}
    const open=old?.details?.open||false;drop(id);cards.set(id,{data:parseResolutionCard(raw),open,mount:null,details:null});waiting.add(id);paint(id);
  }
  const removeStyle=ctx.dom.addStyle(LAR_CARD_CSS);
  try {
    unsub.push(ctx.messages.registerTagInterceptor({tagName:'action_resolution',removeFromMessage:true},p=>{
      if(disposed||p?.isStreaming||!p?.messageId||!p.chatId||p.chatId!==syncChat()||typeof p.content!=='string')return;
      put(p.messageId,p.content);
    }));
  } catch (_) {removeStyle();return {refresh(){},dispose(){}};}
  for(const event of ['MESSAGE_SENT','MESSAGE_EDITED','MESSAGE_SWIPED','SWIPE_EDITED'])unsub.push(ctx.events.on(event,p=>{
    if(p?.chatId!==syncChat())return;
    const m=p.message;if(!m?.id||typeof m.content!=='string')return;
    const matches=[...m.content.matchAll(/<action_resolution\b[^>]*>([\s\S]*?)<\/action_resolution>/gi)];
    if(matches.length===1)put(m.id,matches[0][1]);else if(!matches.length)drop(m.id);else put(m.id,matches.map(x=>x[0]).join('\n'));
  }));
  unsub.push(ctx.events.on('MESSAGE_DELETED',p=>{if(p?.chatId===syncChat()&&p.messageId)drop(p.messageId);}));
  for(const event of ['CHARACTER_MESSAGE_RENDERED','USER_MESSAGE_RENDERED'])unsub.push(ctx.events.on(event,p=>{if(p?.chatId===syncChat()&&p.messageId)paint(p.messageId);}));
  unsub.push(ctx.events.on('CHAT_SWITCHED',()=>syncChat()));
  return {refresh(){if(disposed)return;syncChat();for(const id of waiting)paint(id);},dispose(){disposed=true;for(const u of unsub)u();for(const id of cards.keys())drop(id);removeStyle();}};
}

// Interactive assessment and resolution UI. All random draws and writes happen on the backend.
function setupAnalysisUI(ctx,getCurrent,isCurrent,redraw){
  let cfg=null,profiles=[],draft=null,pending=null,result=null,error='',notice='',selected=new Set(),overrides=new Map(),rerollOdds=new Map(),owner=null,disposed=false,manualActor='',manualAction='',settingsOpen=false,confirmation=null;
  const el=(tag,text,cls)=>{const e=ctx.dom.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  const btn=(text,fn,disabled=false)=>{const e=el('button',text,'lar-control');e.type='button';e.disabled=disabled;e.addEventListener('click',fn);return e;};
  const key=a=>JSON.stringify([a.actor,a.action]);
  const isWrite=cmd=>['roll','reroll','remove_resolution'].includes(cmd);
  const isInference=cmd=>['analyze','manual'].includes(cmd);
  const validOdds=p=>typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<=100;
  const removeStyle=ctx.dom.addStyle(`
    .lar-analysis {display:grid;gap:10px;min-width:0;}
    .lar-analysis-settings,.lar-candidate {border:1px solid var(--lumiverse-border,#555);border-radius:8px;padding:10px;}
    .lar-analysis-settings summary {cursor:pointer;font-weight:600;}
    .lar-analysis-settings label,.lar-field {display:grid;gap:4px;margin-top:8px;font-size:12px;}
    .lar-analysis select,.lar-analysis input:not([type=checkbox]) {width:100%;box-sizing:border-box;padding:7px;border:1px solid var(--lumiverse-border,#555);border-radius:6px;background:var(--lumiverse-fill-subtle,#333);color:var(--lumiverse-text,inherit);}
    .lar-candidate {display:grid;gap:7px;}
    .lar-candidate-head {display:flex;gap:8px;align-items:flex-start;}
    .lar-candidate-head span {flex:1;overflow-wrap:anywhere;}
    .lar-odds {color:var(--lumiverse-accent,#a78bfa);font-size:18px;font-weight:600;white-space:nowrap;}
    .lar-analysis-error {color:var(--lumiverse-danger,#df8585);overflow-wrap:anywhere;}
    .lar-roll-controls {display:flex;gap:8px;flex-wrap:wrap;}
    .lar-roll-history {font-size:12px;overflow-wrap:anywhere;}
  `);
  function cancel(){if(isInference(pending?.command)){try{ctx.sendToBackend({type:'lar_analysis_request',command:'cancel',requestId:ctx.uuid.v4(),targetRequestId:pending.requestId});}catch(_){}}}
  function close(){cancel();if(pending)clearTimeout(pending.timer);pending=null;owner=null;cfg=null;draft=null;profiles=[];result=null;error='';notice='';selected.clear();overrides.clear();rerollOdds.clear();manualActor=manualAction='';settingsOpen=false;confirmation=null;}
  function send(command,extra={}){
    const c=getCurrent();if(disposed||pending||!c||!isCurrent()||c.invalid)return;
    const p={type:'lar_analysis_request',command,requestId:ctx.uuid.v4(),chatId:c.chatId,messageId:c.messageId,ticket:c.data?.ticket,...extra};
    pending={...p,timer:null};error='';notice='';confirmation=null;
    pending.timer=setTimeout(()=>{if(pending?.requestId!==p.requestId)return;cancel();pending=null;if(isWrite(command)){c.invalid=true;error='Save status unknown. Inspect the stored message before retrying.';}else error='No response from backend. Check the extension logs.';redraw();},isInference(command)?((cfg?.timeout||120)+45)*1000:30000);
    try{ctx.sendToBackend(p);}catch(e){clearTimeout(pending.timer);pending=null;if(isWrite(command))c.invalid=true;error=String(e);}
    if(command!=='settings')redraw();
  }
  function updateCandidates(actions,keep){
    const old=result?.actions||[],chosen=new Set(old.filter((_,i)=>selected.has(i)).map(key));
    const oldOdds=new Map(old.map((a,i)=>[key(a),overrides.get(i)]));
    selected=new Set();overrides=new Map();
    actions.forEach((a,i)=>{if(!keep||chosen.has(key(a))||!oldOdds.has(key(a)))selected.add(i);if(keep&&oldOdds.get(key(a))!==undefined)overrides.set(i,oldOdds.get(key(a)));});
    result={...result,actions};
  }
  function receive(p){
    if(p?.type!=='lar_analysis_result')return false;
    if(!pending||p.requestId!==pending.requestId||p.chatId!==pending.chatId||p.messageId!==pending.messageId)return true;
    const request=pending;clearTimeout(pending.timer);pending=null;
    const c=getCurrent();if(!c||!isCurrent()||c.invalid){result=null;error='Message changed. Close and reopen the resolver.';redraw();return true;}
    if(p.confirmationRequired&&request.command==='roll'){confirmation={selections:request.selections,count:p.pendingCount};error=p.error;redraw();return true;}
    if(!p.ok){error=p.error||'Request failed.';if(isWrite(p.command)){c.invalid=true;error+=(p.uncertain?' Check the stored message before retrying.':' Close and reopen the resolver.');}}
    else if(p.command==='settings'||p.command==='save_settings'){cfg={exceptionalFrequency:10,...p.settings};draft={...cfg};profiles=Array.isArray(p.profiles)?p.profiles:[];settingsOpen=!cfg.connectionId;if(p.command==='save_settings')notice='Settings saved.';}
    else if(isInference(p.command)){
      if(p.ticket)c.data={...c.data,ticket:p.ticket};
      updateCandidates(p.actions,p.command==='manual');result.context=p.context;
      if(p.command==='manual'){notice=p.manualAdded?'Manual action assessed.':'No eligible action found for that request.';if(p.manualAdded)manualActor=manualAction='';}
    }else if(isWrite(p.command)){
      c.data=p.state;updateCandidates(p.actions||[],true);rerollOdds.clear();notice=p.warning||(p.cleaned?`Resolution saved. Removed ${p.cleaned} previous resolution block(s).`:'Resolution saved to the message.');
    }
    redraw();return true;
  }
  function numeric(label,value,min,max,step,change,disabled){
    const l=el('label',label,'lar-field'),i=el('input');i.type='number';i.min=String(min);i.max=String(max);i.step=String(step);i.value=String(value);i.disabled=disabled;
    i.addEventListener('input',()=>change(i.value.trim()===''?NaN:Number(i.value)));l.appendChild(i);return l;
  }
  function render(){
    const c=getCurrent(),panel=el('section',undefined,'lar-analysis');
    if(!c?.data)return panel;
    if(owner!==c){close();owner=c;send('settings');}
    if(c.invalid||!isCurrent()){panel.appendChild(el('p',error||'Message changed. Close and reopen the resolver.','lar-analysis-error'));return panel;}
    panel.appendChild(el('p','Analyze, choose and roll unresolved actions. No narrative generation is started.'));
    if(error)panel.appendChild(el('p',error,'lar-analysis-error'));
    if(notice)panel.appendChild(el('p',notice,'lar-status'));
    if(confirmation){
      const bar=el('div',undefined,'lar-roll-controls');
      bar.appendChild(btn('Replace earlier results and roll',()=>send('roll',{selections:confirmation.selections,confirmReplace:true})));
      bar.appendChild(btn('Keep earlier results (cancel)',()=>{confirmation=null;error='';redraw();}));
      panel.appendChild(el('p','Confirm discarding the earlier unresolved results. No roll or cleanup has occurred yet.','lar-analysis-error'));panel.appendChild(bar);return panel;
    }
    if(!cfg){panel.appendChild(el('p',pending?'Loading connection profiles…':'Settings unavailable.'));if(!pending)panel.appendChild(btn('Retry settings',()=>send('settings')));return panel;}
    const blocked=c.data.block==='protected'||c.data.block==='test';
    const details=el('details',undefined,'lar-analysis-settings');details.open=settingsOpen||!cfg.connectionId;details.addEventListener('toggle',()=>{settingsOpen=details.open;});details.appendChild(el('summary','Analysis & dice settings'));
    const pl=el('label','Connection profile'),select=el('select'),empty=el('option','Choose a saved profile');empty.value='';select.appendChild(empty);
    for(const profile of profiles){const opt=el('option',`${profile.name||profile.id} · ${profile.model||profile.provider||''}`);opt.value=profile.id;select.appendChild(opt);}
    select.value=draft.connectionId;select.disabled=!!pending;select.addEventListener('change',()=>{draft.connectionId=select.value;});pl.appendChild(select);details.appendChild(pl);
    for(const [label,k,min,max,step] of [['Recent messages (including target)','depth',2,20,1],['Provider timeout (seconds)','timeout',30,300,1],['Exceptional outcome frequency (%)','exceptionalFrequency',0,50,1]])details.appendChild(numeric(label,draft[k],min,max,step,v=>draft[k]=v,!!pending));
    details.appendChild(btn('Save settings',()=>{if(!draft.connectionId||!Number.isInteger(draft.depth)||draft.depth<2||draft.depth>20||!Number.isInteger(draft.timeout)||draft.timeout<30||draft.timeout>300||!Number.isFinite(draft.exceptionalFrequency)||draft.exceptionalFrequency<0||draft.exceptionalFrequency>50){error='Choose a profile and valid context, timeout and exceptional frequency.';redraw();return;}send('save_settings',{settings:{...draft}});},!!pending));panel.appendChild(details);
    const profile=profiles.find(x=>x.id===cfg.connectionId);panel.appendChild(el('p',profile?`Using ${profile.name} · ${cfg.depth} messages · ${cfg.exceptionalFrequency}% exceptional frequency`:'Save a connection profile before analyzing.','lar-status'));
    if(blocked){panel.appendChild(el('p',c.data.block==='test'?'Remove the legacy test block below before resolving actions.':'Existing resolution has no matching mechanical record or was modified externally. It is protected.','lar-analysis-error'));return panel;}
    const records=c.data.records||[];
    if(records.length){
      panel.appendChild(el('strong','Resolved actions'));
      records.forEach((r,i)=>{
        const card=el('div',undefined,'lar-candidate');
        card.appendChild(el('strong',r.action));card.appendChild(el('p',r.actor,'lar-status'));
        card.appendChild(el('strong',`${LAR_OUTCOMES[r.outcome]||r.outcome} · roll ${r.roll.toFixed(4)}`,r.outcome.startsWith('yes')?'lar-res-success':'lar-res-failure'));
        card.appendChild(el('p',`Assessed ${r.assessedProbability}% · effective ${r.effectiveProbability}% · exceptional ${r.exceptionalFrequency}%`,'lar-status'));
        card.appendChild(el('p',r.reason));
        card.appendChild(numeric('Reroll success probability (%)',rerollOdds.has(i)?rerollOdds.get(i):r.effectiveProbability,0,100,'any',v=>rerollOdds.set(i,v),!!pending));
        const bar=el('div',undefined,'lar-roll-controls');
        bar.appendChild(btn('Reroll',()=>{const p=rerollOdds.has(i)?rerollOdds.get(i):r.effectiveProbability;if(!validOdds(p)){error='Enter a probability from 0 to 100.';redraw();return;}send('reroll',{index:i,probability:p});},!!pending));
        bar.appendChild(btn('Remove resolution',()=>send('remove_resolution',{index:i}),!!pending));card.appendChild(bar);
        const history=el('details',undefined,'lar-roll-history');history.appendChild(el('summary',`Roll history (${r.history?.length||0})`));
        for(const h of r.history||[])history.appendChild(el('p',`${LAR_OUTCOMES[h.outcome]||h.outcome} · roll ${h.roll.toFixed(4)} · ${h.effectiveProbability}% success`));
        card.appendChild(history);panel.appendChild(card);
      });
    }
    if(isInference(pending?.command)){panel.appendChild(el('p','Retrieving context and assessing actions…'));panel.appendChild(btn('Cancel analysis',cancel));}
    else if(isWrite(pending?.command))panel.appendChild(el('p','Saving resolution…'));
    else panel.appendChild(btn(result?'Analyze again':'Analyze actions',()=>send('analyze'),!!pending||!profile));
    if(result?.context){const info=result.context;panel.appendChild(el('p',`Context: ${info.messages} messages · persona: ${info.persona||'none'} · cards: ${info.characters.join(', ')||'none'} · ${info.worldInfo} World Info entries · ${info.trackerBlocks} tracker blocks`,'lar-status'));for(const warning of info.warnings||[])panel.appendChild(el('p',warning,'lar-analysis-error'));}
    if(result){
      if(!result.actions.length)panel.appendChild(el('p','No eligible unresolved actions found.'));
      else{
        const count=el('p',`${selected.size} of ${result.actions.length} selected`,'lar-status');panel.appendChild(count);
        result.actions.forEach((a,i)=>{
          const card=el('div',undefined,'lar-candidate'),head=el('label',undefined,'lar-candidate-head'),check=el('input');check.type='checkbox';check.checked=selected.has(i);check.disabled=!!pending;
          check.addEventListener('change',()=>{if(check.checked)selected.add(i);else selected.delete(i);count.textContent=`${selected.size} of ${result.actions.length} selected`;});
          head.appendChild(check);head.appendChild(el('span',a.action));head.appendChild(el('strong',`${a.probability}%`,'lar-odds'));card.appendChild(head);card.appendChild(el('p',a.actor,'lar-status'));card.appendChild(el('p',a.reason));
          card.appendChild(numeric('Effective success probability (%)',overrides.has(i)?overrides.get(i):a.probability,0,100,'any',v=>overrides.set(i,v),!!pending));panel.appendChild(card);
        });
        panel.appendChild(btn('Roll selected actions',()=>{const choices=[...selected].sort((a,b)=>a-b).map(index=>({index,probability:overrides.has(index)?overrides.get(index):result.actions[index].probability}));if(!choices.length||!choices.every(a=>validOdds(a.probability))){error='Select at least one action with a valid probability.';redraw();return;}send('roll',{selections:choices});},!!pending));
      }
    }
    const manual=el('details',undefined,'lar-analysis-settings');manual.open=!!manualActor||!!manualAction;manual.appendChild(el('summary','Add missed action'));
    for(const [label,value,change] of [['Actor',manualActor,v=>manualActor=v],['Attempted action',manualAction,v=>manualAction=v]]){const l=el('label',label,'lar-field'),i=el('input');i.type='text';i.maxLength=500;i.value=value;i.disabled=!!pending;i.addEventListener('input',()=>change(i.value));l.appendChild(i);manual.appendChild(l);}
    manual.appendChild(btn('Assess manual action',()=>{if(!manualActor.trim()||!manualAction.trim()){error='Enter an actor and attempted action.';redraw();return;}send('manual',{manual:{actor:manualActor,action:manualAction}});},!!pending||!profile));panel.appendChild(manual);
    return panel;
  }
  return {render,receive,close,isWriting:()=>isWrite(pending?.command),dispose(){disposed=true;close();removeStyle();}};
}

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
    panel.appendChild(element('p','v0.3.1 — contextual action resolution')); 
    if(status)panel.appendChild(element('p',status,'lar-status'));
    const d=current.data;
    if(d){
      panel.appendChild(element('p',`${d.actor} · ${d.role} · swipe ${d.swipe+1}`));
      panel.appendChild(analysisUI.render());
      if(d.block==='test')panel.appendChild(button('Remove legacy test block',()=>request('remove')));

    }
    const close=button(pending?'Close (request still running)':'Close',()=>modal?.dismiss());panel.appendChild(close);
    modal.root.replaceChildren(panel);
  }
  function open(chatId,messageId){
    if(pending||modal||!idle(chatId)||state().chatId!==chatId||latest()!==messageId)return;
    current={chatId,messageId,data:null,invalid:false};
    modal=ctx.ui.showModal({title:'Lumi Action Resolver · v0.3.1',width:560,maxHeight:620});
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
        const ownWrite=analysisUI.isWriting()&&['MESSAGE_EDITED','SWIPE_EDITED'].includes(ev);
        const cleanupAck=['MESSAGE_EDITED','SWIPE_EDITED'].includes(ev)&&current.data?.cleanupIds?.includes(m?.id)&&typeof m?.content==='string'&&!/<\/?action_resolution\b/i.test(m.content);
        if(!sameAck&&!ownWrite&&!cleanupAck){current.invalid=true;render('Chat changed. Close and reopen the resolver.');}
      }
      refresh();
    }));
  }
  const timer=setInterval(()=>{try{refresh();}catch(e){/* Host remount; retry on next tick. */}},750);
  refresh();
  return ()=>{disposed=true;analysisUI.dispose();resolutionCards.dispose();clearInterval(timer);if(pending)clearTimeout(pending.timer);pending=null;for(const u of unsub)u();if(modal)modal.dismiss();detach();removeStyle();};
}
