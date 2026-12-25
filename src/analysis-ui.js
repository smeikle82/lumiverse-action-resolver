// Interactive assessment and resolution UI. All random draws and writes happen on the backend.
function setupAnalysisUI(ctx,getCurrent,isCurrent,redraw){
  let cfg=null,profiles=[],draft=null,pending=null,result=null,error='',notice='',selected=new Set(),overrides=new Map(),rerollOdds=new Map(),owner=null,disposed=false,manualActor='',manualAction='',tab='actions',manualOpen=false,confirmation=null;
  const el=(tag,text,cls)=>{const e=ctx.dom.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  const btn=(text,fn,disabled=false,variant='')=>{const e=el('button',text,'lar-control'+(variant?' lar-'+variant:''));e.type='button';e.disabled=disabled;e.addEventListener('click',fn);return e;};
  const key=a=>JSON.stringify([a.actor,a.action]);
  const isWrite=cmd=>['roll','reroll','remove_resolution'].includes(cmd);
  const isInference=cmd=>['analyze','manual'].includes(cmd);
  const validOdds=p=>typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<=100;
  const removeStyle=ctx.dom.addStyle(`
    .lar-analysis {display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0;flex:1;}
    .lar-tabs {display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:4px;border:1px solid var(--lar-border);border-radius:12px;background:var(--lumiverse-fill-subtle,transparent);flex-shrink:0;}
    .lar-tab {flex:1 1 auto;min-height:38px;background:transparent;border-color:transparent;color:var(--lar-muted);padding:8px 11px;font-size:13px;}
    .lar-tab[aria-pressed="true"] {background:var(--lar-accent-bg);color:var(--lar-accent);border-color:var(--lumiverse-primary-020,var(--lar-border));}
    .lar-tab-settings {margin-left:auto;flex:0 1 auto;}
    .lar-workspace {display:grid;align-content:start;gap:14px;min-height:0;min-width:0;overflow:auto;overscroll-behavior:contain;padding:3px 3px 9px;scrollbar-width:thin;}
    .lar-toolbar,.lar-footer {display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;}
    .lar-footer {flex-shrink:0;border-top:1px solid var(--lar-border);padding-top:12px;}
    .lar-footer .lar-primary {min-height:42px;padding-inline:18px;}
    .lar-section-title {font-size:16px;font-weight:650;line-height:1.35;}
    .lar-heading-stack {display:grid;gap:3px;min-width:0;overflow-wrap:anywhere;}
    .lar-candidate,.lar-surface,.lar-analysis-settings {box-sizing:border-box;min-width:0;border:1px solid var(--lar-border);border-radius:14px;padding:16px;background:var(--lar-raised);display:grid;gap:12px;}
    .lar-candidate[data-selected="true"] {border-color:var(--lumiverse-primary-muted,var(--lar-accent));}
    .lar-candidate-head {display:flex;gap:12px;align-items:flex-start;cursor:pointer;min-width:0;}
    .lar-candidate-head .lar-heading-stack {flex:1;}
    .lar-candidate-head input[type=checkbox] {width:18px;height:18px;flex-shrink:0;margin:3px 0 0;accent-color:var(--lar-accent);}
    .lar-action-name {font-weight:650;font-size:16px;line-height:1.4;overflow-wrap:anywhere;}
    .lar-actor {font-size:12px;color:var(--lar-muted);overflow-wrap:anywhere;}
    .lar-reason {color:var(--lumiverse-text,inherit);overflow-wrap:anywhere;white-space:pre-wrap;}
    .lar-odds {font-size:25px;font-weight:650;line-height:1;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--lar-accent);}
    .lar-prob-editor {display:grid;gap:9px;}
    .lar-prob-line {display:grid;grid-template-columns:minmax(0,1fr) 90px auto;gap:9px;align-items:end;}
    .lar-prob-line input[type=range] {width:100%;min-width:0;accent-color:var(--lar-accent);min-height:34px;margin:0;}
    .lar-prob-line .lar-control {min-height:38px;}
    .lar-field {display:grid;gap:5px;font-size:12px;color:var(--lar-muted);min-width:0;}
    .lar-analysis select,.lar-analysis input[type=number],.lar-analysis input[type=text] {width:100%;box-sizing:border-box;min-height:38px;padding:8px 10px;border:1px solid var(--lar-border);border-radius:8px;background:var(--lumiverse-input-bg,var(--lumiverse-fill-subtle,transparent));color:var(--lumiverse-text,inherit);font:inherit;font-size:14px;}
    .lar-analysis select option {background:var(--lumiverse-bg-opaque,#282431);color:var(--lumiverse-text,inherit);}
    .lar-analysis input:disabled,.lar-analysis select:disabled {opacity:.6;}
    .lar-analysis input[aria-invalid="true"] {border-color:var(--lumiverse-danger,#df8585);}
    .lar-distribution {display:grid;gap:8px;padding:12px;border:1px solid var(--lar-border);border-radius:10px;background:var(--lumiverse-fill-subtle,transparent);}
    .lar-distribution-bar {display:flex;gap:0;height:9px;border-radius:6px;overflow:hidden;background:var(--lumiverse-secondary,rgba(128,128,128,.2));}
    .lar-segment {min-width:0;flex-basis:0;}
    .lar-segment-0 {background:var(--lumiverse-success,#3fa66e);}
    .lar-segment-1 {background:var(--lumiverse-success,#3fa66e);opacity:.55;}
    .lar-segment-2 {background:var(--lumiverse-danger,#df8585);opacity:.55;}
    .lar-segment-3 {background:var(--lumiverse-danger,#df8585);}
    .lar-distribution-legend {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}
    .lar-distribution-cell {display:grid;gap:3px;font-size:11px;color:var(--lar-muted);overflow-wrap:anywhere;}
    .lar-distribution-cell strong {font-size:14px;color:var(--lumiverse-text,inherit);font-variant-numeric:tabular-nums;}
    .lar-legend-label {display:flex;gap:5px;align-items:center;}
    .lar-legend-dot {height:7px;width:7px;border-radius:50%;flex-shrink:0;}
    .lar-analysis-error,.lar-analysis-notice,.lar-pending {padding:11px 13px;border:1px solid var(--lar-border);border-radius:10px;background:var(--lumiverse-fill-subtle,transparent);overflow-wrap:anywhere;}
    .lar-analysis-error {border-color:var(--lumiverse-danger-050,var(--lumiverse-danger,#df8585));color:var(--lumiverse-danger,#df8585);}
    .lar-analysis-notice {border-color:var(--lumiverse-primary-020,var(--lar-border));}
    .lar-pending {display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
    .lar-pending-text {flex:1;min-width:0;}
    .lar-spinner {width:16px;height:16px;border:2px solid var(--lar-border);border-top-color:var(--lar-accent);border-radius:50%;animation:lar-spin .85s linear infinite;flex-shrink:0;}
    @keyframes lar-spin {to {transform:rotate(360deg);}}
    .lar-roll-controls {display:flex;gap:8px;flex-wrap:wrap;}
    .lar-roll-history {font-size:12px;overflow-wrap:anywhere;border-top:1px solid var(--lar-border);padding-top:10px;color:var(--lar-muted);}
    .lar-roll-history summary,.lar-analysis-settings summary {cursor:pointer;font-weight:600;}
    .lar-roll-history p {padding:5px 0;}
    .lar-analysis-settings .lar-field {margin-top:10px;}
    .lar-analysis-settings .lar-control {margin-top:10px;}
    .lar-outcome-pill {font-size:12px;font-weight:650;line-height:1.4;text-align:center;padding:5px 9px;border-radius:8px;flex-shrink:0;}
    .lar-outcome-pill.lar-res-success {color:var(--lumiverse-success,#65a986);background:var(--lumiverse-success-015,rgba(64,170,105,.14));}
    .lar-outcome-pill.lar-res-failure {color:var(--lumiverse-danger,#df8585);background:var(--lumiverse-danger-015,rgba(220,100,100,.14));}
    .lar-result-meta,.lar-settings-grid,.lar-context-grid {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px;}
    .lar-metric {background:var(--lumiverse-fill-subtle,transparent);border-radius:9px;padding:10px;display:grid;gap:3px;overflow-wrap:anywhere;min-width:0;}
    .lar-metric strong {font-size:15px;font-variant-numeric:tabular-nums;}
    .lar-empty {text-align:center;padding:24px 14px;color:var(--lar-muted);}
    .lar-empty strong {color:var(--lumiverse-text,inherit);font-size:16px;}
    @media (max-width:480px) {
      .lar-candidate,.lar-surface,.lar-analysis-settings {padding:12px;}
      .lar-tab {flex:1 1 42%;min-height:36px;}
      .lar-prob-line {grid-template-columns:minmax(0,1fr) 74px;}
      .lar-prob-line .lar-control {grid-column:1/-1;justify-self:end;}
      .lar-distribution-legend {grid-template-columns:repeat(2,minmax(0,1fr));}
      .lar-odds {font-size:21px;}
      .lar-footer .lar-primary {flex:1 1 100%;}
    }
    @media (prefers-reduced-motion:reduce) {.lar-spinner {animation:none;}}
  `);
  function cancel(){if(isInference(pending?.command)){try{ctx.sendToBackend({type:'lar_analysis_request',command:'cancel',requestId:ctx.uuid.v4(),targetRequestId:pending.requestId});}catch(_){}}}
  function close(){cancel();if(pending)clearTimeout(pending.timer);pending=null;owner=null;cfg=null;draft=null;profiles=[];result=null;error='';notice='';selected.clear();overrides.clear();rerollOdds.clear();manualActor=manualAction='';tab='actions';manualOpen=false;confirmation=null;}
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
    if(!p.ok){error=p.error||'Request failed.';if(p.staleSession){c.invalid=true;}else if(isWrite(p.command)){c.invalid=true;error+=(p.uncertain?' Check the stored message before retrying.':' Close and reopen the resolver.');}}
    else if(p.command==='settings'||p.command==='save_settings'){cfg={exceptionalFrequency:10,...p.settings};draft={...cfg};profiles=Array.isArray(p.profiles)?p.profiles:[];if(p.command==='settings')tab=profiles.some(x=>x.id===cfg.connectionId)?(c.data.records?.length?'results':'actions'):'settings';if(p.command==='save_settings'){notice='Settings saved.';tab=c.data.records?.length?'results':'actions';}}
    else if(isInference(p.command)){
      if(p.ticket)c.data={...c.data,ticket:p.ticket};
      updateCandidates(p.actions,p.command==='manual');result.context=p.context;tab='actions';
      if(p.command==='manual'){notice=p.manualAdded?'Manual action assessed.':'No eligible action found for that request.';if(p.manualAdded){manualActor=manualAction='';manualOpen=false;}}
    }else if(isWrite(p.command)){
      c.data=p.state;updateCandidates(p.actions||[],true);rerollOdds.clear();if(p.command==='roll'||p.command==='reroll')tab='results';notice=p.warning||(p.cleaned?`Resolution saved. Removed ${p.cleaned} previous resolution block(s).`:'Resolution saved to the message.');
    }
    redraw();return true;
  }
  function numeric(label,value,min,max,step,change,disabled){
    const l=el('label',label,'lar-field'),i=el('input');i.type='number';i.min=String(min);i.max=String(max);i.step=String(step);i.value=Number.isFinite(value)?String(value):'';i.disabled=disabled;
    i.addEventListener('input',()=>change(i.value.trim()===''?NaN:Number(i.value)));l.appendChild(i);return l;
  }
  function metric(label,value){
    const box=el('div',undefined,'lar-metric');box.appendChild(el('span',label,'lar-status'));box.appendChild(el('strong',String(value)));return box;
  }
  function heading(title,subtitle){
    const box=el('div',undefined,'lar-heading-stack');box.appendChild(el('strong',title,'lar-section-title'));if(subtitle)box.appendChild(el('span',subtitle,'lar-status'));return box;
  }
  function message(text,cls){
    const p=el('p',text,cls);p.setAttribute('role',cls==='lar-analysis-error'?'alert':'status');return p;
  }
  function empty(title,desc){
    const box=el('div',undefined,'lar-surface lar-empty');box.appendChild(el('strong',title));box.appendChild(el('p',desc));return box;
  }
  // Same four-tier distribution as rollOutcome; display only, never samples randomness.
  function probabilityEditor(label,value,baseline,change,disabled,headline){
    const wrap=el('div',undefined,'lar-prob-editor'),line=el('div',undefined,'lar-prob-line');
    const sliderLabel=el('label',label,'lar-field'),slider=el('input');slider.type='range';slider.min='0';slider.max='100';slider.step='any';slider.disabled=disabled;sliderLabel.appendChild(slider);
    const preciseLabel=el('label','Exact %','lar-field'),precise=el('input');precise.type='number';precise.min='0';precise.max='100';precise.step='any';precise.disabled=disabled;precise.setAttribute('aria-label',label+' (exact percentage)');preciseLabel.appendChild(precise);
    const reset=btn('Reset',()=>setValue(baseline,true),disabled,'quiet');
    line.appendChild(sliderLabel);line.appendChild(preciseLabel);line.appendChild(reset);wrap.appendChild(line);
    const distribution=el('div',undefined,'lar-distribution'),bar=el('div',undefined,'lar-distribution-bar'),legend=el('div',undefined,'lar-distribution-legend');
    bar.setAttribute('aria-hidden','true');
    const labels=['Yes, and','Yes','No','No, and'],segments=[],figures=[];
    for(let i=0;i<labels.length;i++){
      const segment=el('span',undefined,`lar-segment lar-segment-${i}`);segments.push(segment);bar.appendChild(segment);
      const cell=el('div',undefined,'lar-distribution-cell'),label=el('span',undefined,'lar-legend-label');label.appendChild(el('span',undefined,`lar-legend-dot lar-segment-${i}`));label.appendChild(el('span',labels[i]));cell.appendChild(label);
      const figure=el('strong');figures.push(figure);cell.appendChild(figure);legend.appendChild(cell);
    }
    distribution.appendChild(bar);distribution.appendChild(legend);wrap.appendChild(distribution);
    const sync=(p,updatePrecise)=>{
      const valid=validOdds(p);precise.setAttribute('aria-invalid',String(!valid));
      if(updatePrecise)precise.value=Number.isFinite(p)?String(p):'';
      if(valid)slider.value=String(p);
      if(headline)headline.textContent=valid?`${p}%`:'—';
      const e=cfg.exceptionalFrequency/100,weights=valid?[p*e,p*(1-e),(100-p)*(1-e),(100-p)*e]:[0,0,0,0];
      weights.forEach((w,i)=>{segments[i].style.flexGrow=String(w);figures[i].textContent=valid?`${Number(w.toFixed(2))}%`:'—';});
      reset.disabled=disabled||p===baseline;
    };
    function setValue(p,updatePrecise){change(p);sync(p,updatePrecise);}
    slider.addEventListener('input',()=>setValue(Number(slider.value),true));
    precise.addEventListener('input',()=>setValue(precise.value.trim()===''?NaN:Number(precise.value),false));
    sync(value,true);
    return wrap;
  }
  function renderSettings(workspace){
    workspace.appendChild(heading('Analysis & dice settings','Changes apply after saving.'));
    const card=el('div',undefined,'lar-surface');
    const pl=el('label','Connection profile','lar-field'),select=el('select'),placeholder=el('option','Choose a saved profile');placeholder.value='';select.appendChild(placeholder);
    for(const profile of profiles){const opt=el('option',`${profile.name||profile.id} · ${profile.model||profile.provider||''}`);opt.value=profile.id;select.appendChild(opt);}
    select.value=draft.connectionId;select.disabled=!!pending;select.addEventListener('change',()=>{draft.connectionId=select.value;});pl.appendChild(select);card.appendChild(pl);
    const grid=el('div',undefined,'lar-settings-grid');
    for(const [label,k,min,max,step] of [['Recent messages (including target)','depth',2,20,1],['Provider timeout (seconds)','timeout',30,300,1],['Exceptional outcome frequency (%)','exceptionalFrequency',0,50,1]])grid.appendChild(numeric(label,draft[k],min,max,step,v=>draft[k]=v,!!pending));card.appendChild(grid);
    card.appendChild(el('p','The exceptional frequency is the chance of an additional benefit or complication within a success or failure.','lar-status'));
    card.appendChild(btn('Save settings',()=>{if(!draft.connectionId||!Number.isInteger(draft.depth)||draft.depth<2||draft.depth>20||!Number.isInteger(draft.timeout)||draft.timeout<30||draft.timeout>300||!Number.isFinite(draft.exceptionalFrequency)||draft.exceptionalFrequency<0||draft.exceptionalFrequency>50){error='Choose a profile and valid context, timeout and exceptional frequency.';redraw();return;}send('save_settings',{settings:{...draft}});},!!pending,'primary'));workspace.appendChild(card);
  }
  function renderContext(workspace){
    workspace.appendChild(heading('Assessment context','Sources included in the latest assessment.'));
    const info=result?.context;
    if(!info){workspace.appendChild(empty('No assessment context yet','Analyze actions to see the context used.'));return;}
    const grid=el('div',undefined,'lar-context-grid');
    for(const [label,value] of [['Messages',info.messages],['World Info entries',info.worldInfo],['Tracker blocks',info.trackerBlocks],['Character cards',info.characters.length]])grid.appendChild(metric(label,value));workspace.appendChild(grid);
    const sources=el('div',undefined,'lar-surface');sources.appendChild(metric('Persona',info.persona||'None'));sources.appendChild(metric('Character cards',info.characters.join(', ')||'None'));workspace.appendChild(sources);
    for(const warning of info.warnings||[])workspace.appendChild(message(warning,'lar-analysis-error'));
  }
  function renderResults(workspace,records){
    const successes=records.filter(r=>r.outcome.startsWith('yes')).length;
    workspace.appendChild(heading('Resolved actions',records.length?`${records.length} resolved · ${successes} success · ${records.length-successes} failure`:''));
    if(!records.length){workspace.appendChild(empty('No resolutions yet','Select and roll actions to see the results here.'));return;}
    records.forEach((r,i)=>{
      const card=el('article',undefined,'lar-candidate'),head=el('div',undefined,'lar-toolbar');
      const title=el('div',undefined,'lar-heading-stack');title.appendChild(el('span',r.actor,'lar-actor'));title.appendChild(el('strong',r.action,'lar-action-name'));head.appendChild(title);
      head.appendChild(el('span',LAR_OUTCOMES[r.outcome]||r.outcome,`lar-outcome-pill lar-res-${r.outcome.startsWith('yes')?'success':'failure'}`));card.appendChild(head);
      const metrics=el('div',undefined,'lar-result-meta');for(const [label,value] of [['Roll',r.roll.toFixed(4)],['Assessed',r.assessedProbability+'%'],['Effective',r.effectiveProbability+'%'],['Exceptional',r.exceptionalFrequency+'%']])metrics.appendChild(metric(label,value));card.appendChild(metrics);
      if(r.reason)card.appendChild(el('p',r.reason,'lar-reason'));
      card.appendChild(probabilityEditor('Reroll success probability (%)',rerollOdds.has(i)?rerollOdds.get(i):r.effectiveProbability,r.effectiveProbability,v=>rerollOdds.set(i,v),!!pending));
      const bar=el('div',undefined,'lar-roll-controls');
      bar.appendChild(btn('Reroll',()=>{const p=rerollOdds.has(i)?rerollOdds.get(i):r.effectiveProbability;if(!validOdds(p)){error='Enter a probability from 0 to 100.';redraw();return;}send('reroll',{index:i,probability:p});},!!pending,'primary'));
      bar.appendChild(btn('Remove resolution',()=>send('remove_resolution',{index:i}),!!pending,'danger'));card.appendChild(bar);
      const history=el('details',undefined,'lar-roll-history');history.appendChild(el('summary',`Roll history (${r.history?.length||0})`));
      for(const h of r.history||[])history.appendChild(el('p',`${LAR_OUTCOMES[h.outcome]||h.outcome} · roll ${h.roll.toFixed(4)} · ${h.effectiveProbability}% success`));
      card.appendChild(history);workspace.appendChild(card);
    });
  }
  function renderActions(workspace,panel,profile){
    const tools=el('div',undefined,'lar-toolbar');
    tools.appendChild(heading('Unresolved actions',profile?`Using ${profile.name||profile.id} · ${cfg.depth} messages · ${cfg.exceptionalFrequency}% exceptional frequency`:'Save a connection profile before analyzing.'));
    tools.appendChild(btn(result?'Analyze again':'Analyze actions',()=>send('analyze'),!!pending||!profile,result?'':'primary'));workspace.appendChild(tools);
    if(!result){workspace.appendChild(empty('Ready when you are','Analyze the latest message to find actions with uncertain outcomes.'));}
    else if(!result.actions.length){workspace.appendChild(empty('No eligible unresolved actions found.','You can still add a missed action manually.'));}
    else{
      const footer=el('div',undefined,'lar-footer');
      const count=el('p',undefined,'lar-status');count.setAttribute('aria-live','polite');
      const roll=btn('Roll selected actions',()=>{
        const choices=[...selected].sort((a,b)=>a-b).map(index=>({index,probability:overrides.has(index)?overrides.get(index):result.actions[index].probability}));
        if(!choices.length||!choices.every(a=>validOdds(a.probability))){error='Select at least one action with a valid probability.';redraw();return;}send('roll',{selections:choices});
      },!!pending,'primary');
      const updateCount=()=>{count.textContent=`${selected.size} of ${result.actions.length} selected`;roll.disabled=!!pending||!selected.size;};
      const selection=el('div',undefined,'lar-roll-controls');
      const all=btn('Select all',()=>{result.actions.forEach((_,i)=>selected.add(i));redraw();},!!pending,'quiet');
      const none=btn('Clear selection',()=>{selected.clear();redraw();},!!pending,'quiet');
      selection.appendChild(all);selection.appendChild(none);workspace.appendChild(selection);
      result.actions.forEach((a,i)=>{
        const card=el('article',undefined,'lar-candidate'),head=el('label',undefined,'lar-candidate-head'),check=el('input');check.type='checkbox';check.checked=selected.has(i);check.disabled=!!pending;card.setAttribute('data-selected',String(check.checked));
        check.addEventListener('change',()=>{if(check.checked)selected.add(i);else selected.delete(i);card.setAttribute('data-selected',String(check.checked));updateCount();});
        const title=el('span',undefined,'lar-heading-stack');title.appendChild(el('span',a.actor,'lar-actor'));title.appendChild(el('strong',a.action,'lar-action-name'));
        const odds=el('strong',undefined,'lar-odds');head.appendChild(check);head.appendChild(title);head.appendChild(odds);card.appendChild(head);
        if(a.reason)card.appendChild(el('p',a.reason,'lar-reason'));
        card.appendChild(el('p',`Assessed probability: ${a.probability}%`,'lar-status'));
        card.appendChild(probabilityEditor('Effective success probability (%)',overrides.has(i)?overrides.get(i):a.probability,a.probability,v=>overrides.set(i,v),!!pending,odds));workspace.appendChild(card);
      });
      updateCount();footer.appendChild(count);footer.appendChild(roll);panel.appendChild(footer);
    }
    const manual=el('details',undefined,'lar-analysis-settings');manual.open=manualOpen||!!manualActor||!!manualAction;manual.addEventListener('toggle',()=>{manualOpen=manual.open;});manual.appendChild(el('summary','+ Add missed action'));
    for(const [label,value,change] of [['Actor',manualActor,v=>manualActor=v],['Attempted action',manualAction,v=>manualAction=v]]){const l=el('label',label,'lar-field'),i=el('input');i.type='text';i.maxLength=500;i.value=value;i.disabled=!!pending;i.addEventListener('input',()=>change(i.value));l.appendChild(i);manual.appendChild(l);}
    manual.appendChild(btn('Assess manual action',()=>{if(!manualActor.trim()||!manualAction.trim()){error='Enter an actor and attempted action.';redraw();return;}send('manual',{manual:{actor:manualActor,action:manualAction}});},!!pending||!profile));workspace.appendChild(manual);
  }
  function render(){
    const c=getCurrent(),panel=el('section',undefined,'lar-analysis');
    if(!c?.data)return panel;
    if(owner!==c){close();owner=c;send('settings');}
    if(c.invalid||!isCurrent()){panel.appendChild(message(error||'Message changed. Close and reopen the resolver.','lar-analysis-error'));return panel;}
    if(error)panel.appendChild(message(error,'lar-analysis-error'));
    if(notice)panel.appendChild(message(notice,'lar-analysis-notice'));
    if(confirmation){
      const box=el('div',undefined,'lar-surface'),bar=el('div',undefined,'lar-roll-controls');
      box.appendChild(heading('Replace earlier resolutions?','Confirm discarding the earlier unresolved results. No roll or cleanup has occurred yet.'));
      bar.appendChild(btn('Replace earlier results and roll',()=>send('roll',{selections:confirmation.selections,confirmReplace:true}),false,'primary'));
      bar.appendChild(btn('Keep earlier results (cancel)',()=>{confirmation=null;error='';redraw();}));box.appendChild(bar);panel.appendChild(box);return panel;
    }
    if(pending){
      const status=el('div',undefined,'lar-pending');status.setAttribute('role','status');
      status.appendChild(el('span',undefined,'lar-spinner'));
      const label=isInference(pending.command)?'Retrieving context and assessing actions…':isWrite(pending.command)?'Saving resolution…':pending.command==='save_settings'?'Saving settings…':'Loading connection profiles…';
      status.appendChild(el('span',label,'lar-pending-text'));
      if(isInference(pending.command))status.appendChild(btn('Cancel analysis',cancel,false,'quiet'));panel.appendChild(status);
    }
    if(!cfg){if(!pending){panel.appendChild(el('p','Settings unavailable.'));panel.appendChild(btn('Retry settings',()=>send('settings')));}return panel;}
    const records=c.data.records||[],profile=profiles.find(x=>x.id===cfg.connectionId),blocked=c.data.block==='protected'||c.data.block==='test';
    const tabs=el('nav',undefined,'lar-tabs');tabs.setAttribute('aria-label','Action Resolver workspace');
    for(const [id,label,count] of [['actions','Actions',result?.actions?.length],['results','Results',records.length],['context','Context',null],['settings','⚙ Settings',null]]){
      const b=btn(count?label+' ('+count+')':label,()=>{tab=id;redraw();},blocked&&id!=='settings','tab');
      b.setAttribute('aria-pressed',String(tab===id));if(id==='settings')b.className+=' lar-tab-settings';tabs.appendChild(b);
    }
    panel.appendChild(tabs);
    if(tab!=='context'&&result?.context?.warnings?.length){
      const warning=el('div',undefined,'lar-toolbar lar-analysis-error');warning.appendChild(el('span',`${result.context.warnings.length} context warning(s)`));warning.appendChild(btn('View context',()=>{tab='context';redraw();},false,'quiet'));panel.appendChild(warning);
    }
    const workspace=el('div',undefined,'lar-workspace');panel.appendChild(workspace);
    if(blocked){workspace.appendChild(message(c.data.block==='test'?'Remove the legacy test block below before resolving actions.':'Existing resolution has no matching mechanical record or was modified externally. It is protected.','lar-analysis-error'));if(tab!=='settings')return panel;}
    if(tab==='settings')renderSettings(workspace);
    else if(tab==='results')renderResults(workspace,records);
    else if(tab==='context')renderContext(workspace);
    else renderActions(workspace,panel,profile);
    return panel;
  }
  return {render,receive,close,isWriting:()=>isWrite(pending?.command),dispose(){disposed=true;close();removeStyle();}};
}
