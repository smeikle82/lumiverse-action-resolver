// Backend-only mechanics. Transcript is canonical for which outcomes exist.
const RESOLUTION_OUTCOMES=['yes_and','yes','no','no_and'];
const actionKey=a=>JSON.stringify([a.actor.trim().toLowerCase(),a.action.trim().toLowerCase()]);
const probabilityOK=p=>typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<=100;
function rollOutcome(p,e,random=Math.random){
  if(!probabilityOK(p)||!Number.isFinite(e)||e<0||e>50)throw new Error('Invalid roll probabilities.');
  const roll=random()*100;
  if(!Number.isFinite(roll)||roll<0||roll>=100)throw new Error('Invalid random sample.');
  const outcome=roll<p*e/100?'yes_and':roll<p?'yes':roll<100-(100-p)*e/100?'no':'no_and';
  return {roll,outcome,effectiveProbability:p,exceptionalFrequency:e,at:Date.now()};
}
const resolutionBlock=records=>OPEN+'\n'+JSON.stringify({actions:records.map(r=>({actor:r.actor,action:r.action,outcome:r.outcome}))},null,2).replace(/</g,'\\u003c')+'\n'+CLOSE;
function resolutionParts(content){
  const marks=[...content.matchAll(/<\/?action_resolution\b[^>]*(?:>|$)/gi)];
  if(!marks.length)return {kind:'none',base:content};
  const legacy=inspectBlock(content);if(legacy.kind==='test')return {kind:'test'};
  if(marks.length!==2||marks[0][0]!==OPEN||marks[1][0]!==CLOSE)return {kind:'protected'};
  const start=marks[0].index,end=marks[1].index+CLOSE.length;
  if(start<2||content.slice(start-2,start)!=='\n\n')return {kind:'protected'};
  try{const a=JSON.parse(content.slice(start+OPEN.length,end-CLOSE.length)).actions;
    if(!Array.isArray(a)||!a.length||!a.every(x=>x&&typeof x.actor==='string'&&x.actor.trim()&&typeof x.action==='string'&&x.action.trim()&&RESOLUTION_OUTCOMES.includes(x.outcome)))return {kind:'protected'};
    return {kind:'real',start,end,base:content.slice(0,start-2)+content.slice(end),block:content.slice(start,end)};
  }catch(_){return {kind:'protected'};}
}
const swipeKey=m=>JSON.stringify([m.swipe_id??0,m.swipe_dates?.[m.swipe_id??0]??null]);
const recordPath=(chatId,messageId)=>'resolutions/'+chatId+'/'+messageId+'.json';
async function readResolutionRecord(chatId,m,userId){
  const parts=resolutionParts(m.content);
  if(parts.kind!=='real')return {parts,records:[],owned:parts.kind==='none'};
  const journal=await spindle.userStorage.getJson(recordPath(chatId,m.id),{fallback:{versions:[]},userId});
  const versions=Array.isArray(journal?.versions)?journal.versions:[];
  const version=versions.find(v=>v.swipe===swipeKey(m)&&v.content===m.content&&Array.isArray(v.records)&&v.records.length&&resolutionBlock(v.records)===parts.block);
  return {parts,records:version?.records||[],owned:!!version};
}
async function describeWithResolution(chatId,m,ticket,userId){
  const base=describe(m,ticket),r=await readResolutionRecord(chatId,m,userId);
  return {...base,block:r.parts.kind==='real'?(r.owned?'resolved':'protected'):r.parts.kind,records:r.records};
}
function rewriteResolution(content,parts,records){
  if(parts.kind==='none')return records.length?content+'\n\n'+resolutionBlock(records):content;
  if(parts.kind!=='real')throw new Error('Existing resolution is protected or a legacy test fixture. Remove the fixture first.');
  return records.length?content.slice(0,parts.start)+resolutionBlock(records)+content.slice(parts.end):parts.base;
}
function freshSession(scope,m,ticket,rev,candidates=[],evidence=null){
  bounded(sessions,scope,{ticket,snapshot:snapshot(m),revision:rev,time:Date.now(),candidates,evidence});
}
function checkResolutionSession(saved,p,m,rev){
  if(!saved||saved.ticket!==p.ticket||saved.snapshot!==snapshot(m)||saved.revision!==rev||Date.now()-saved.time>300000)throw new Error('Message or swipe changed; close and reopen the resolver.');
}
async function stageResolution(chatId,m,userId,updated,records){
  const path=recordPath(chatId,m.id),journal=await spindle.userStorage.getJson(path,{fallback:{versions:[]},userId});
  const versions=Array.isArray(journal?.versions)?journal.versions:[];
  // Preserve the old committed version until the transcript write succeeds.
  // Staged records are visible only if their exact content and swipe match the transcript.
  const swipe=swipeKey(m),next={swipe,content:updated,records};
  const retained=versions.filter(v=>v.swipe!==swipe||v.content===m.content&&v.content!==updated);
  const staged={versions:[next,...retained]};
  await spindle.userStorage.setJson(path,staged,{userId});
  return {path,staged,final:{versions:[next,...retained.filter(v=>v.swipe!==swipe)]}};
}
async function handleRollOperation(p,userId,frontendSessionId,reply){
  if(![p.chatId,p.messageId].every(validId))throw new Error('Invalid message request.');
  const scope=JSON.stringify([userId,frontendSessionId||'',p.chatId,p.messageId]),key=JSON.stringify([scope,p.requestId]),lock=JSON.stringify([userId,p.chatId]);
  if(rollReceipts.has(key)){reply(rollReceipts.get(key));return;}
  if(busy.has(lock))throw new Error('Another resolver operation is running.');
  busy.add(lock);let staged=false,writing=false;
  try {
    ensureIdle(p.chatId);const rev=revision(p.chatId),m=await getLatest(p.chatId,p.messageId,userId);
    let saved=sessions.get(scope);
    if(p.command==='roll'&&saved?.evidence){
      // A late edit notice after the final assessment must not throw away the
      // assessed candidates. Revalidate before entering the write operation.
      const messages=await spindle.chat.getMessages(p.chatId);
      ensureIdle(p.chatId);
      if(revision(p.chatId)!==rev||snapshot(latestMessage(messages,m.id))!==snapshot(m))throw new Error('Chat changed while reading.');
      validateAnalysisSession(saved,p,m,messages,rev,structuralRevision(p.chatId));
      // Do not update the shared session yet. All subsequent write/staging
      // checks still require this exact revision; confirmation revalidates.
      saved={...saved,revision:rev};
    }
    checkResolutionSession(saved,p,m,rev);if(revision(p.chatId)!==rev)throw new Error('Chat changed while reading.');
    const state=await readResolutionRecord(p.chatId,m,userId);
    if(!state.owned)throw new Error('Existing resolution is protected. Remove the legacy test fixture or edit the unowned block manually.');
    let records=state.records.slice(),candidates=(saved.candidates||[]).slice(),cleanupPlan=null;
    if(p.command==='roll'){
      if(!Array.isArray(p.selections)||!p.selections.length||p.selections.length>20)throw new Error('Select at least one action.');
      const ids=new Set(),keys=new Set(records.map(actionKey)),settings=await loadAnalysisSettings(userId);
      for(const choice of p.selections){
        if(!Number.isInteger(choice?.index)||ids.has(choice.index)||!probabilityOK(choice.probability))throw new Error('Invalid action selection or probability.');
        const a=candidates[choice.index];if(!a||keys.has(actionKey(a)))throw new Error('Action already resolved or unavailable.');
        ids.add(choice.index);keys.add(actionKey(a));
      }
      if(state.parts.kind==='none'){
        const messages=await spindle.chat.getMessages(p.chatId);
        checkResolutionSession(saved,p,latestMessage(messages,m.id),revision(p.chatId));ensureIdle(p.chatId);
        cleanupPlan=planHistoricalCleanup(messages,m.id);
        if(cleanupPlan.pending&&p.confirmReplace!==true){reply({ok:false,confirmationRequired:true,pendingCount:cleanupPlan.pending,error:'Earlier action outcomes may not have been incorporated into the narrative. Replacing them will remove their resolution blocks.'});return;}
      }
      for(const choice of p.selections){const a=candidates[choice.index],r=rollOutcome(choice.probability,settings.exceptionalFrequency);records.push({actor:a.actor,action:a.action,assessedProbability:a.probability,reason:a.reason,...r,history:[r]});}
      candidates=candidates.filter((_,i)=>!ids.has(i));
    }else{
      if(!Number.isInteger(p.index)||p.index<0||p.index>=records.length)throw new Error('Resolution not found.');
      if(p.command==='reroll'){
        const old=records[p.index],prob=p.probability===undefined?old.effectiveProbability:p.probability;
        if(!probabilityOK(prob))throw new Error('Invalid probability.');
        // Preserve the original exceptional-frequency setting unless the user rerolls with changed settings.
        const settings=await loadAnalysisSettings(userId),r=rollOutcome(prob,settings.exceptionalFrequency);
        records[p.index]={...old,...r,history:[...(old.history||[]),r]};
      }else if(p.command==='remove_resolution'){records.splice(p.index,1);}
      else throw new Error('Unknown resolution operation.');
    }
    if(records.length>100)throw new Error('Too many resolutions on this message.');
    const updated=rewriteResolution(m.content,state.parts,records);
    // Re-read after storage I/O before mutating. There is no host CAS API.
    const before=await getLatest(p.chatId,p.messageId,userId);checkResolutionSession(saved,p,before,revision(p.chatId));
    const journal=await stageResolution(p.chatId,m,userId,updated,records);staged=true;
    const again=await getLatest(p.chatId,p.messageId,userId);checkResolutionSession(saved,p,again,revision(p.chatId));
    if(updated!==m.content){writing=true;await spindle.chat.updateMessage(p.chatId,m.id,{content:updated});}
    const actual=await getLatest(p.chatId,p.messageId,userId);
    if(actual.content!==updated||swipeKey(actual)!==swipeKey(m))throw new Error('Message changed during save; reopen and inspect the stored message.');
    let warning='';try{await spindle.userStorage.setJson(journal.path,journal.final,{userId});}catch(_){warning='Outcome saved; record cleanup failed. Reopening will recover matching staged records.';}
    const cleanup=cleanupPlan?await applyHistoricalCleanup(p.chatId,actual,userId,cleanupPlan):{removed:0,cleanedIds:[],warning:''};
    if(cleanup.warning)warning+=(warning?' ':'')+cleanup.warning;
    freshSession(scope,actual,p.requestId,revision(p.chatId),candidates);
    const result={ok:true,state:{...describe(actual,p.requestId),block:records.length?'resolved':'none',records,cleanupIds:cleanup.cleanedIds},actions:candidates,warning,cleaned:cleanup.removed};
    bounded(rollReceipts,key,result,32);reply(result);
  }catch(e){sessions.delete(scope);const result={ok:false,uncertain:writing||staged,staleSession:!!e?.staleSession,error:String(e?.message||e)};if(staged||writing)bounded(rollReceipts,key,result,32);reply(result);}
  finally{busy.delete(lock);}
}
const rollReceipts=new Map();
