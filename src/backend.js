// blocks.js is prepended by build.cjs; backend runs in Spindle's injected scope.
// Prevent raw tag flashes on hosts supporting the readiness declaration.
try { spindle.frontendCapabilities?.declare?.('message_tag_interceptor'); } catch (_) { /* older host: frontend registration still attempted */ }
const busy = new Set();
const generations = new Map();
const sessions = new Map();
const receipts = new Map();
const revisions = new Map();
const structuralRevisions = new Map();
const validId = v => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const bounded = (map, key, value, max = 256) => { map.set(key, value); if (map.size > max) map.delete(map.keys().next().value); };
const revision = id => revisions.get(id) || 0;
const structuralRevision = id => structuralRevisions.get(id) || 0;
const bump = id => { if (id) bounded(revisions, id, revision(id)+1, 2048); };
for (const event of ['MESSAGE_SENT','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','SWIPE_EDITED','GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED']) {
  spindle.on(event, e => {
    const id = e?.chatId;
    if (!id) return;
    bump(id);
    // Edits can be harmless duplicate notifications. Navigation/generation events cannot.
    if (event !== 'MESSAGE_EDITED' && event !== 'SWIPE_EDITED') bounded(structuralRevisions,id,structuralRevision(id)+1,2048);
    if (event === 'GENERATION_STARTED') {
      const active = generations.get(id) || new Set();
      active.add(e.generationId || 'unknown'); generations.set(id,active);
    } else if (event === 'GENERATION_ENDED' || event === 'GENERATION_STOPPED') {
      const active = generations.get(id);
      if (active) {
        if (e.generationId) active.delete(e.generationId); else active.clear();
        if (!active.size) generations.delete(id);
      }
    }
  });
}
function ensureIdle(chatId) { if (generations.has(chatId)) throw new Error('Wait for generation to finish.'); }
async function getLatest(chatId, messageId, userId) {
  // Chat mutation derives owner from chat ID; explicitly authorize against sender first.
  const chat = await spindle.chats.get(chatId, userId);
  if (!chat || chat.id !== chatId) throw new Error('Chat not found or inaccessible.');
  ensureIdle(chatId);
  return latestMessage(await spindle.chat.getMessages(chatId), messageId);
}
const describe = (m, ticket) => ({ ticket, messageId: m.id, role: m.role, actor: m.name || m.role,
  swipe: m.swipe_id ?? 0, content: m.content, block: inspectBlock(m.content).kind,
  variant: inspectBlock(m.content).variant || null });
spindle.onFrontendMessage(async (p, userId, frontendSessionId) => {
  if (p?.type === 'lar_analysis_request') return handleAnalysisRequest(p,userId,frontendSessionId);
  if (p?.type !== 'lar_request') return;
  if (typeof userId !== 'string' || !userId) { spindle.log.error('[Lumi Action Resolver] Missing authenticated userId; rejected.'); return; }
  const reply = data => spindle.sendToFrontend({type:'lar_result', requestId:p.requestId, chatId:p.chatId, messageId:p.messageId, ...data}, userId, frontendSessionId ? {frontendSessionId} : undefined);
  if (![p.requestId,p.chatId,p.messageId].every(validId) || !['inspect','a','b','remove'].includes(p.command)) { reply({ok:false,error:'Invalid request.'}); return; }
  const scope = JSON.stringify([userId, frontendSessionId || '', p.chatId, p.messageId]);
  const key = JSON.stringify([scope,p.requestId]);
  const lock = JSON.stringify([userId,p.chatId]);
  if (receipts.has(key)) { reply(receipts.get(key)); return; }
  if (busy.has(lock)) { reply({ok:false,error:'Another resolver request is running.'}); return; }
  busy.add(lock);
  let writing = false;
  try {
    ensureIdle(p.chatId);
    const beforeRevision = revision(p.chatId);
    const m = await getLatest(p.chatId,p.messageId,userId);
    ensureIdle(p.chatId);
    if (revision(p.chatId) !== beforeRevision) throw new Error('Chat changed while reading. Reopen the resolver.');
    if (p.command !== 'inspect') {
      const saved = sessions.get(scope);
      if (!saved || saved.ticket !== p.ticket || saved.snapshot !== snapshot(m) || saved.revision !== beforeRevision || Date.now() - saved.time > 300000) throw new Error('Message, swipe, or chat changed; reopen the resolver.');
      const updated = rewriteBlock(m.content,p.command);
      if (updated !== m.content) {
        ensureIdle(p.chatId);
        writing = true;
        // content-only patch: host mirrors to active swipe; preserves all other fields.
        await spindle.chat.updateMessage(p.chatId,m.id,{content:updated});
      }
      sessions.delete(scope);
      const actual = await getLatest(p.chatId,p.messageId,userId);
      if (actual.content !== updated || (actual.swipe_id ?? 0) !== (m.swipe_id ?? 0)) throw new Error('Saved state changed; inspect the message before retrying.');
      const result = {ok:true, written:updated!==m.content, state:await describeWithResolution(p.chatId,actual,p.requestId,userId)};
      bounded(sessions,scope,{ticket:p.requestId,snapshot:snapshot(actual),revision:revision(p.chatId),time:Date.now()});
      bounded(receipts,key,result,32); reply(result);
    } else {
      bounded(sessions,scope,{ticket:p.requestId,snapshot:snapshot(m),revision:beforeRevision,time:Date.now()});
      reply({ok:true,state:await describeWithResolution(p.chatId,m,p.requestId,userId)});
    }
  } catch(e) {
    sessions.delete(scope);
    const result={ok:false,uncertain:writing,error:e instanceof Error?e.message:String(e)};
    if (writing) bounded(receipts,key,result,32);
    reply(result);
  } finally { busy.delete(lock); }
});
spindle.log.info('[Lumi Action Resolver] v0.3.1 loaded.');
