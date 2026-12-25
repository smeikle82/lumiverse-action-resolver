// Presentation only: never writes to the transcript or initiates generation.
const LAR_OUTCOMES = Object.freeze({yes_and:'Yes, and…',yes:'Yes',no:'No',no_and:'No, and…'});
const LAR_CARD_CSS = `
.lar-resolution {margin:10px 0;border:1px solid var(--lumiverse-border,rgba(128,128,128,.22));border-radius:14px;background:var(--lumiverse-surface-raised,var(--lumiverse-bg-elevated,transparent));color:var(--lumiverse-text,inherit);overflow:hidden;font-size:14px;min-width:0;}
.lar-resolution summary {display:flex;align-items:center;gap:11px;padding:13px 14px;cursor:pointer;list-style:none;}
.lar-resolution summary::-webkit-details-marker {display:none;}
.lar-resolution summary:focus-visible {outline:2px solid var(--lumiverse-primary-text,var(--lumiverse-accent,#a78bfa));outline-offset:-3px;}
.lar-res-icon {display:grid;place-items:center;width:34px;height:34px;flex-shrink:0;border-radius:10px;background:var(--lumiverse-primary-light,rgba(147,112,219,.15));color:var(--lumiverse-primary-text,var(--lumiverse-accent,#a78bfa));font-size:22px;line-height:1;}
.lar-res-heading {flex:1;min-width:0;display:grid;gap:3px;}
.lar-res-title {font-size:14px;font-weight:650;}
.lar-res-meta,.lar-res-actor {font-size:12px;color:var(--lumiverse-text-muted,inherit);overflow-wrap:anywhere;}
.lar-res-arrow {color:var(--lumiverse-text-muted,inherit);transition:transform .15s;font-size:18px;line-height:1;}
.lar-resolution[open] .lar-res-arrow {transform:rotate(180deg);}
.lar-res-body {border-top:1px solid var(--lumiverse-border,rgba(128,128,128,.22));padding:0 14px;}
.lar-res-row {display:flex;align-items:center;gap:11px;padding:13px 0;}
.lar-res-row+.lar-res-row {border-top:1px solid var(--lumiverse-border,rgba(128,128,128,.22));}
.lar-res-mark {display:grid;place-items:center;width:28px;height:28px;flex-shrink:0;border-radius:8px;font-size:15px;font-weight:700;}
.lar-res-action {flex:1;min-width:0;overflow-wrap:anywhere;display:grid;gap:4px;}
.lar-res-action strong {font-weight:600;line-height:1.4;}
.lar-res-outcome,.lar-outcome-pill {font-size:12px;font-weight:650;line-height:1.4;text-align:center;padding:5px 9px;border-radius:8px;flex-shrink:0;max-width:100%;overflow-wrap:anywhere;}
.lar-res-success {color:var(--lumiverse-success,#65a986);}
.lar-res-failure {color:var(--lumiverse-danger,#df8585);}
.lar-res-mark.lar-res-success,.lar-res-outcome.lar-res-success,.lar-outcome-pill.lar-res-success {background:var(--lumiverse-success-015,rgba(64,170,105,.14));}
.lar-res-mark.lar-res-failure,.lar-res-outcome.lar-res-failure,.lar-outcome-pill.lar-res-failure {background:var(--lumiverse-danger-015,rgba(220,100,100,.14));}
.lar-res-invalid {white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;max-height:240px;overflow:auto;}
@media(max-width:480px) {.lar-resolution summary {padding:11px;gap:8px;}.lar-res-body {padding:0 11px;}.lar-res-row {flex-wrap:wrap;gap:8px;}.lar-res-action {flex:1 1 55%;}.lar-res-outcome {margin-left:36px;}}
@media(prefers-reduced-motion:reduce) {.lar-res-arrow {transition:none;}}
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
    if(a)for(const action of a){const row=el('div','lar-res-row'),left=el('div','lar-res-action'),success=action.outcome.startsWith('yes'),status=success?'success':'failure';row.appendChild(el('span',`lar-res-mark lar-res-${status}`,success?'✓':'×'));left.appendChild(el('strong',null,action.action));left.appendChild(el('span','lar-res-actor',action.actor));row.appendChild(left);row.appendChild(el('span',`lar-res-outcome lar-res-${status}`,LAR_OUTCOMES[action.outcome]));body.appendChild(row);}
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
