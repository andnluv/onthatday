/* Simultaneous multi-NPC tracking (data layer, schema v2).
 * Pure functions only: no SillyTavern access, no mutation of inputs.
 * Single-target ledgers (v1) are never rewritten; migration builds a new unified ledger. */
import {hash,uniqKey,NPC_PERSON_ID} from './core.mjs';
import {npcCanon,sharedEvent} from './npc-tracking.mjs';

export const MULTI_SCHEMA=2;
export const ROSTER_LIMIT=4;
export const PERSON_FIELDS=Object.freeze(['person','actor','target','gestator','donor','partner','knower']);

/* npc_1a2b3c4d (saved target ID) -> npc:1a2b3c4d (engine person ID). */
export function personIdForTarget(targetId){
 const raw=String(targetId||'').replace(/^npc[_:]/i,'').toLowerCase().replace(/[^a-z0-9_-]/g,'');
 const id=`npc:${raw}`;
 return NPC_PERSON_ID.test(id)?id:`npc:${hash(String(targetId||'')).slice(0,12)}`;
}
export function targetIdForPerson(personId,targets={}){
 return Object.keys(targets).find(id=>personIdForTarget(id)===personId)||null;
}

/* Replace the legacy 'char' slot with the NPC's person ID. 'user' is untouched. */
export function remapEvent(event,personId){
 const out={...event};
 for(const f of PERSON_FIELDS)if(out[f]==='char')out[f]=personId;
 // Event IDs from different NPC ledgers can share `${key}:${n}`. Keep them unique.
 if(out.id)out.id=`${String(out.id).slice(0,70)}@${personId}`;
 return out;
}

const signature=e=>`${e.kind}|${e.person||''}|${e.gestator||''}|${e.donor||''}|${e.actor||''}|${e.target||''}|${e.evidence||''}|${e.hours??''}`;
function mergeRecord(into,record,events){
 const base=into||{analyzed:false,events:[],manual:[]};
 const seen=new Set(base.events.map(signature));
 const added=events.filter(e=>{const k=signature(e);if(seen.has(k))return false;seen.add(k);return true;});
 const manualIds=new Set((record.manual||[]).map(x=>x.id));
 return {...base,analyzed:base.analyzed||!!record.analyzed,
  events:[...base.events,...added],
  manual:[...base.manual,...added.filter(e=>manualIds.has(String(e.id).split('@')[0]))],
  ...(record.personaId&&!base.personaId?{personaId:record.personaId}:{}),
  at:Math.max(Number(base.at)||0,Number(record.at)||0)||undefined};
}

/* v1 -> v2. sharedLedger: m.ledger (only USER/time events are taken from it in multi mode,
 * because its 'char' events belong to the narrator card). npcLedgers: tracking.ledgers. */
export function migrateLegacyLedgers(sharedLedger={},npcLedgers={},targets={}){
 const ledger={};
 for(const [key,record] of Object.entries(sharedLedger||{})){
  const events=(record?.events||[]).filter(sharedEvent);
  if(events.length)ledger[key]=mergeRecord(ledger[key],record,events.map(e=>({...e})));
 }
 const report={npcs:0,events:0,skippedTargets:[]};
 for(const [targetId,npcLedger] of Object.entries(npcLedgers||{})){
  if(!targets[targetId]){report.skippedTargets.push(targetId);continue;}
  const pid=personIdForTarget(targetId);report.npcs++;
  for(const [key,record] of Object.entries(npcLedger||{})){
   const events=(record?.events||[]).map(e=>remapEvent(e,pid));
   if(!events.length)continue;
   report.events+=events.length;
   ledger[key]=mergeRecord(ledger[key],record,events);
  }
 }
 return {ledger,report};
}

/* Engine input for replay(): narrator excluded, rostered NPCs added. */
export function buildMultiCanon(userCanon,targets={},roster=[]){
 const npcs={};
 for(const targetId of roster.slice(0,ROSTER_LIMIT)){
  const t=targets[targetId];if(!t)continue;
  npcs[personIdForTarget(targetId)]={...npcCanon(t),id:t.id};
 }
 return {char:null,user:userCanon,npcs};
}
export function buildMultiOverrides(userOverrides={},targets={},roster=[]){
 const out={user:userOverrides||{}};
 for(const targetId of roster.slice(0,ROSTER_LIMIT)){
  const t=targets[targetId];if(t)out[personIdForTarget(targetId)]=t.overrides||{};
 }
 return out;
}

/* Rows for replay(). Events about people outside the roster are dropped so a removed
 * NPC cannot leave orphan exposures or bonds in the computed state. */
export function multiRecords(chat=[],ledger={},roster=[],personaId=''){
 const allowed=new Set(['user',...roster.slice(0,ROSTER_LIMIT).map(personIdForTarget)]);
 const involved=e=>PERSON_FIELDS.every(f=>e[f]===undefined||e[f]===null||e[f]===''||allowed.has(e[f]));
 const rows=[];
 for(let i=0;i<chat.length;i++){
  const msg=chat[i];if(!msg)continue;
  const record=ledger[uniqKey(msg,i)];
  if(!record)continue;
  // Another USER persona: keep the shared clock and NPC-only events, as single mode does.
  const foreign=!!(record.personaId&&personaId&&record.personaId!==personaId);
  const events=(record.events||[]).filter(e=>e.kind==='time_advance'||involved(e)&&!(foreign&&PERSON_FIELDS.some(f=>e[f]==='user')));
  if(events.length)rows.push({index:i,events});
 }
 return rows;
}

/* Roster editing: returns a new roster or throws a Korean, user-facing error. */
export function addToRoster(roster=[],targetId,targets={}){
 if(!targets[targetId])throw new Error('저장된 NPC가 아닙니다. 먼저 NPC를 찾거나 추가하세요');
 if(roster.includes(targetId))return [...roster];
 if(roster.length>=ROSTER_LIMIT)throw new Error(`동시 추적은 최대 ${ROSTER_LIMIT}명입니다. 다른 인물을 먼저 명단에서 빼 주세요`);
 return [...roster,targetId];
}
export function removeFromRoster(roster=[],targetId){return roster.filter(id=>id!==targetId);}

/* v1 tracking object -> v2, idempotent. Legacy ledgers/activeId stay as a backup. */
export function upgradeTracking(tracking={},sharedLedger={}){
 if(tracking.schema===MULTI_SCHEMA)return {tracking,report:null};
 const {ledger,report}=migrateLegacyLedgers(sharedLedger,tracking.ledgers||{},tracking.targets||{});
 const legacyActive=tracking.activeId&&tracking.targets?.[tracking.activeId]?[tracking.activeId]:[];
 const used=Object.keys(tracking.ledgers||{}).filter(id=>tracking.targets?.[id]&&Object.keys(tracking.ledgers[id]||{}).length);
 const roster=[...new Set([...legacyActive,...used])].slice(0,ROSTER_LIMIT);
 return {tracking:{...tracking,schema:MULTI_SCHEMA,roster,multiLedger:ledger,
  legacy:{activeId:tracking.activeId||'',migratedAt:Date.now(),report}},report:{...report,roster,overflow:Math.max(0,used.length-ROSTER_LIMIT)}};
}

/* Scene presence, step 1 (cheap candidates). Step 2 is the analysis model's confirmation. */
export function presenceCandidates(text,targets={},roster=[]){
 const t=String(text||'').normalize('NFKC');
 const out=[];
 for(const targetId of roster.slice(0,ROSTER_LIMIT)){
  const n=targets[targetId];if(!n)continue;
  const names=[n.name,...(n.aliases||[])].map(x=>String(x||'').normalize('NFKC').trim()).filter(x=>x.length>=2);
  if(names.some(x=>t.includes(x)))out.push(personIdForTarget(targetId));
 }
 return out;
}

/* ---- Stage 2: analysis helpers (pure). ---- */

/* Roster -> analyzer people list (IDs are engine person IDs). */
export function analyzerPeople(targets={},roster=[]){
 return roster.slice(0,ROSTER_LIMIT).map(targetId=>{
  const t=targets[targetId];if(!t)return null;
  return {id:personIdForTarget(targetId),name:t.name,aliases:t.aliases||[],sex:t.sex||'unknown',secondary:t.secondary||'unknown',card:t.card||''};
 }).filter(Boolean);
}

/* Compact tracker state for the analysis prompt (same fields the single mode sends). */
export function multiExistingState(state,asymmetricBond=false){
 if(!state)return null;
 const nameOf=id=>state.people[id]?.name||id;
 return {multiBond:asymmetricBond===true,
  bonds:(state.bonds||[]).map(([alpha,omega])=>({alpha,omega,names:`${nameOf(alpha)} → ${nameOf(omega)}`})),
  clockHours:state.clockHours,
  people:Object.fromEntries(Object.entries(state.people).map(([id,p])=>[id,{name:p.name,sex:p.sex,secondary:p.secondary,phase:p.cycle?.phase,pregnancy:p.pregnancy?.status,condition:p.body?.condition,pheromoneEmission:p.pheromone?.emission}]))};
}

/* Fresh-evidence rule for scenes, per person. Every rostered NPC (present or not) and USER
 * (when the turn has USER text) without a new scene event gets scene_unverified, so an old
 * pose is never shown as current. idFor(n) returns the n-th new event ID. */
export function unverifiedSceneEvents(events=[],roster=[],{hasUserText=false,idFor=n=>`unverified:${n}`,sceneId}={}){
 const people=[...roster.slice(0,ROSTER_LIMIT).map(personIdForTarget),...(hasUserText?['user']:[])];
 const out=[];
 for(const person of people){
  if(events.some(e=>e.kind==='scene'&&e.person===person))continue;
  out.push({id:idFor(events.length+out.length),kind:'scene_unverified',person,...(sceneId?{sceneId}:{})});
 }
 return out;
}

/* Presence is stored on the ledger record (not as an event), so it never changes replay(). */
export function withPresence(record={},present=[],source='model'){
 return {...record,present:[...new Set(present)],presenceSource:source};
}

/* Person IDs present in the latest analyzed bot message, for formatPrompt({focus}).
 * null = unknown (caller then injects everyone in full). */
export function scenePresence(chat=[],ledger={},roster=[],personaId=''){
 const allowed=new Set(roster.slice(0,ROSTER_LIMIT).map(personIdForTarget));
 for(let i=chat.length-1;i>=0;i--){
  const msg=chat[i];if(!msg||msg.is_user||msg.is_system)continue;
  const record=ledger[uniqKey(msg,i)];
  if(!record||!Array.isArray(record.present))return null;
  if(record.personaId&&personaId&&record.personaId!==personaId)return null;
  return record.present.filter(id=>allowed.has(id));
 }
 return null;
}

/* ---- Stage 3: wiring helpers for index.js (pure). ---- */

/* v2 simultaneous tracking is active only in multi mode after the manual upgrade. */
export function isMultiV2(tracking){return tracking?.mode==='multi'&&tracking?.schema===MULTI_SCHEMA;}
/* Identity of what is being tracked, for discarding stale async results.
 * v2: the roster (order-sensitive); otherwise the single target ID passed in. */
export function trackingKey(tracking,singleId){
 return isMultiV2(tracking)?`v2:${(tracking.roster||[]).slice(0,ROSTER_LIMIT).join(',')}`:singleId;
}
export function rosterPersonIds(tracking){return (tracking?.roster||[]).slice(0,ROSTER_LIMIT).filter(id=>tracking?.targets?.[id]).map(personIdForTarget);}
export function isTrackedPerson(tracking,personId){return personId==='user'||rosterPersonIds(tracking).includes(personId);}
/* A fresh analysis replaces earlier automatic events of the record; manual events are kept. */
export function multiAnalysisRecord(existing={},events=[],{present=[],presenceSource='model',personaId,at=Date.now()}={}){
 const manual=existing.manual||[];
 return withPresence({analyzed:true,events:[...events,...manual],manual,...(personaId?{personaId}:{}),at},present,presenceSource);
}
/* Manual rows are appended (events + manual). Presence fields are preserved. */
export function appendManualRecord(existing,rows=[],personaId){
 const base=existing||{analyzed:false,events:[],manual:[]};
 return {...base,events:[...(base.events||[]),...rows],manual:[...(base.manual||[]),...rows],...(personaId?{personaId}:{})};
}
