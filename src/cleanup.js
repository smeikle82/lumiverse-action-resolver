// Historical cleanup is planned before rolling and applied only after the new block is saved.
function historicalResolutionText(text){
  const parts=resolutionParts(text);
  if(parts.kind==='none')return {text,removed:0};
  if(parts.kind==='test')return {text:rewriteBlock(text,'remove'),removed:1};
  if(parts.kind!=='real')return {text,removed:0,protected:true};
  const actions=JSON.parse(parts.block.slice(OPEN.length,-CLOSE.length)).actions;
  if(resolutionBlock(actions)!==parts.block)return {text,removed:0,protected:true};
  return {text:parts.base,removed:1};
}
function planHistoricalCleanup(messages,targetId){
  latestMessage(messages,targetId);
  const ordered=messages.every(m=>Number.isFinite(m.index_in_chat))?[...messages].sort((a,b)=>a.index_in_chat-b.index_in_chat):messages;
  const edits=[];let pending=0,protectedInactive=0;
  for(let i=0;i<ordered.length-1;i++){
    const m=ordered[i];if(!['user','assistant'].includes(m.role)||typeof m.content!=='string')continue;
    const active=historicalResolutionText(m.content);
    if(active.protected)throw new Error('An older active resolution block is malformed or not resolver-generated. Remove it manually before replacing it.');
    const hasSwipes=Array.isArray(m.swipes)&&m.swipes.length>0;
    if(hasSwipes&&(!Number.isInteger(m.swipe_id)||m.swipes[m.swipe_id]!==m.content||!m.swipes.every(s=>typeof s==='string')))throw new Error('An older message has inconsistent swipe data. Reopen the chat before rolling.');
    let swipes,removed=active.removed;
    if(hasSwipes){swipes=m.swipes.map((s,j)=>{if(j===m.swipe_id)return active.text;const r=historicalResolutionText(s);if(r.protected)protectedInactive++;removed+=r.removed;return r.text;});}
    if(!removed)continue;
    if(active.removed&&!ordered.slice(i+1).some(n=>n.role==='assistant'&&typeof n.content==='string'&&historicalResolutionText(n.content).text.trim()))pending++;
    const patch=hasSwipes?{swipes}:{content:active.text};
    const expected={...m,content:active.text,...(hasSwipes?{swipes}:{})};
    edits.push({id:m.id,before:snapshot(m),after:snapshot(expected),patch,removed});
  }
  return {edits,pending,protectedInactive};
}
async function applyHistoricalCleanup(chatId,target,userId,plan){
  let removed=0;const cleanedIds=[];let warning='';
  for(const edit of plan.edits){
    try{
      const rev=revision(chatId);ensureIdle(chatId);
      const messages=await spindle.chat.getMessages(chatId);ensureIdle(chatId);
      if(revision(chatId)!==rev||snapshot(latestMessage(messages,target.id))!==snapshot(target))throw new Error('Chat or target changed.');
      const old=messages.find(m=>m.id===edit.id);
      if(!old||snapshot(old)!==edit.before)throw new Error('Older message changed.');
      await spindle.chat.updateMessage(chatId,edit.id,edit.patch);
      const actual=(await spindle.chat.getMessages(chatId)).find(m=>m.id===edit.id);
      if(!actual||snapshot(actual)!==edit.after)throw new Error('Cleanup could not be verified.');
      removed+=edit.removed;cleanedIds.push(edit.id);
    }catch(e){warning='New resolution saved, but historical cleanup stopped: '+String(e?.message||e)+' Some older blocks may remain.';break;}
  }
  if(plan.protectedInactive)warning+=(warning?' ':'')+'Unrecognized inactive resolution blocks were preserved.';
  return {removed,cleanedIds,warning};
}
