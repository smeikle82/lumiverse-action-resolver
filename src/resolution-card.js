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
