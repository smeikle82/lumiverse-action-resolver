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
