// Read-only assessment UI. Selections are intentionally local until the dice milestone.
function setupAnalysisUI(ctx, getCurrent, isCurrent, redraw) {
  let cfg=null, profiles=[], draft=null, pending=null, result=null, error='', selected=new Set(), owner=null, disposed=false;
  const el=(tag,text,cls)=>{const e=ctx.dom.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  const btn=(text,fn,disabled=false)=>{const e=el('button',text,'lar-control');e.type='button';e.disabled=disabled;e.addEventListener('click',fn);return e;};
  const removeStyle=ctx.dom.addStyle(`
    .lar-analysis {display:grid;gap:10px;min-width:0;}
    .lar-analysis-settings {border:1px solid var(--lumiverse-border,#555);border-radius:8px;padding:10px;}
    .lar-analysis-settings summary {cursor:pointer;font-weight:600;}
    .lar-analysis-settings label {display:grid;gap:4px;margin-top:10px;font-size:12px;}
    .lar-analysis-settings select,.lar-analysis-settings input {width:100%;box-sizing:border-box;padding:7px;border:1px solid var(--lumiverse-border,#555);border-radius:6px;background:var(--lumiverse-fill-subtle,#333);color:var(--lumiverse-text,inherit);}
    .lar-candidate {display:grid;gap:7px;border:1px solid var(--lumiverse-border,#555);border-radius:8px;padding:10px;}
    .lar-candidate-head {display:flex;gap:8px;align-items:flex-start;}
    .lar-candidate-head span {flex:1;overflow-wrap:anywhere;}
    .lar-odds {color:var(--lumiverse-accent,#a78bfa);font-size:18px;font-weight:600;white-space:nowrap;}
    .lar-analysis-error {color:var(--lumiverse-danger,#df8585);overflow-wrap:anywhere;}
  `);
  function close(){
    if(pending?.command==='analyze'){try{ctx.sendToBackend({type:'lar_analysis_request',command:'cancel',requestId:ctx.uuid.v4(),targetRequestId:pending.requestId});}catch(_){}}
    if(pending)clearTimeout(pending.timer);pending=null;owner=null;cfg=null;draft=null;profiles=[];result=null;error='';selected.clear();
  }
  function send(command,extra={}){
    const c=getCurrent();if(disposed||pending||!c||!isCurrent()||c.invalid)return;
    const p={type:'lar_analysis_request',command,requestId:ctx.uuid.v4(),chatId:c.chatId,messageId:c.messageId,ticket:c.data?.ticket,...extra};
    pending={...p,timer:null};error='';
    pending.timer=setTimeout(()=>{if(pending?.requestId!==p.requestId)return;if(command==='analyze'){try{ctx.sendToBackend({type:'lar_analysis_request',command:'cancel',requestId:ctx.uuid.v4(),targetRequestId:p.requestId});}catch(_){}}pending=null;error='No response from the backend. Retry after checking the extension logs.';redraw();},command==='analyze'?((cfg?.timeout||120)+45)*1000:30000);
    try{ctx.sendToBackend(p);}catch(e){clearTimeout(pending.timer);pending=null;error=String(e);}
    if(command!=='settings')redraw();
  }
  function receive(p){
    if(p?.type!=='lar_analysis_result')return false;
    if(!pending||p.requestId!==pending.requestId||p.chatId!==pending.chatId||p.messageId!==pending.messageId)return true;
    clearTimeout(pending.timer);pending=null;
    const c=getCurrent();if(!c||!isCurrent()||c.invalid){result=null;error='Message changed. Close and reopen the resolver.';redraw();return true;}
    if(!p.ok){error=p.error||'Analysis request failed.';result=null;}
    else if(p.command==='settings'||p.command==='save_settings'){cfg=p.settings;draft={...cfg};profiles=Array.isArray(p.profiles)?p.profiles:[];result=null;selected.clear();}
    else if(p.command==='analyze'){result=p;selected=new Set(p.actions.map((_,i)=>i));}
    redraw();return true;
  }
  function render(){
    const c=getCurrent(),panel=el('section',undefined,'lar-analysis');
    if(!c?.data)return panel;
    if(owner!==c){close();owner=c;send('settings');}
    if(c.invalid||!isCurrent()){panel.appendChild(el('p','Message changed. Close and reopen to analyze.','lar-analysis-error'));return panel;}
    panel.appendChild(el('p','Contextual analysis preview — no rolls, outcomes or message changes.'));
    if(error)panel.appendChild(el('p',error,'lar-analysis-error'));
    if(!cfg){panel.appendChild(el('p',pending?'Loading connection profiles…':'Settings unavailable.'));if(!pending)panel.appendChild(btn('Retry settings',()=>send('settings')));return panel;}
    const details=el('details',undefined,'lar-analysis-settings');details.open=!cfg.connectionId||Boolean(error&&pending?.command!=='analyze');details.appendChild(el('summary','Analysis settings'));
    const pl=el('label','Connection profile'),select=el('select');const empty=el('option','Choose a saved profile');empty.value='';select.appendChild(empty);
    for(const profile of profiles){const opt=el('option',`${profile.name||profile.id} · ${profile.model||profile.provider||''}`);opt.value=profile.id;select.appendChild(opt);}
    select.value=draft.connectionId;select.disabled=!!pending;select.addEventListener('change',()=>{draft.connectionId=select.value;});pl.appendChild(select);details.appendChild(pl);
    for(const [label,key,min,max] of [['Recent messages (including target)','depth',2,20],['Provider timeout (seconds)','timeout',30,300]]){const l=el('label',label),i=el('input');i.type='number';i.min=String(min);i.max=String(max);i.step='1';i.value=String(draft[key]);i.disabled=!!pending;i.addEventListener('input',()=>{draft[key]=Number(i.value);});l.appendChild(i);details.appendChild(l);}
    details.appendChild(btn('Save settings',()=>{if(!draft.connectionId||!Number.isInteger(draft.depth)||draft.depth<2||draft.depth>20||!Number.isInteger(draft.timeout)||draft.timeout<30||draft.timeout>300){error='Choose a profile, 2–20 messages and a 30–300 second timeout.';redraw();return;}send('save_settings',{settings:{...draft}});},!!pending));panel.appendChild(details);
    const profile=profiles.find(x=>x.id===cfg.connectionId);panel.appendChild(el('p',profile?`Using ${profile.name} · ${cfg.depth} recent messages`:'Save a connection profile before analyzing.','lar-status'));
    if(pending?.command==='analyze'){panel.appendChild(el('p','Retrieving context and assessing actions…'));panel.appendChild(btn('Cancel analysis',()=>{try{ctx.sendToBackend({type:'lar_analysis_request',command:'cancel',requestId:ctx.uuid.v4(),targetRequestId:pending.requestId});}catch(e){error=String(e);redraw();}}));}
    else panel.appendChild(btn(result?'Analyze again':'Analyze actions',()=>{result=null;selected.clear();send('analyze');},!!pending||!profile));
    if(result){const info=result.context;panel.appendChild(el('p',`Context: ${info.messages} messages · persona: ${info.persona||'none'} · cards: ${info.characters.join(', ')||'none'} · ${info.worldInfo} World Info entries · ${info.trackerBlocks} tracker blocks`,'lar-status'));for(const warning of info.warnings||[])panel.appendChild(el('p',warning,'lar-analysis-error'));
      if(!result.actions.length)panel.appendChild(el('p','No eligible unresolved actions found.'));
      else {const count=el('p',`${selected.size} of ${result.actions.length} selected · rolling arrives in v0.3.0`,'lar-status');panel.appendChild(count);result.actions.forEach((a,i)=>{const card=el('div',undefined,'lar-candidate'),head=el('label',undefined,'lar-candidate-head'),check=el('input');check.type='checkbox';check.checked=selected.has(i);check.addEventListener('change',()=>{if(check.checked)selected.add(i);else selected.delete(i);count.textContent=`${selected.size} of ${result.actions.length} selected · rolling arrives in v0.3.0`;});head.appendChild(check);head.appendChild(el('span',a.action));head.appendChild(el('strong',`${a.probability}%`,'lar-odds'));card.appendChild(head);card.appendChild(el('p',a.actor,'lar-status'));card.appendChild(el('p',a.reason));panel.appendChild(card);});}}
    return panel;
  }
  return {render,receive,close,dispose(){disposed=true;close();removeStyle();}};
}
