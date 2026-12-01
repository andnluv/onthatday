/* Stage 3b: display helpers for v2 simultaneous tracking (pure, no DOM/SillyTavern).
 * Relationships are USER-centred only: NPC↔NPC links are not shown. */
import {PERSON_FIELDS} from './multi-npc.mjs';

export const FILTER_ALL='all';

/* Person filter for the cycles/fertility/preferences/scenes tabs.
 * Unknown or stale IDs (removed NPC, other chat) fall back to everyone. */
export function normalizeFilter(filter,peopleIds=[]){
 return filter&&filter!==FILTER_ALL&&peopleIds.includes(filter)?filter:FILTER_ALL;
}
export function filterPeople(entries=[],filter=FILTER_ALL){
 return filter===FILTER_ALL?entries:entries.filter(([id])=>id===filter);
}
/* USER first, then the roster order. */
export function orderPeople(entries=[],rosterIds=[]){
 const rank=id=>id==='user'?-1:(rosterIds.indexOf(id)<0?rosterIds.length:rosterIds.indexOf(id));
 return entries.slice().sort((a,b)=>rank(a[0])-rank(b[0]));
}

/* presence: array of person IDs from the latest analyzed reply, or null when unknown. */
export function presenceOf(id,presence){
 if(id==='user')return 'user';
 if(!Array.isArray(presence))return 'unknown';
 return presence.includes(id)?'in':'out';
}
/* Scene tab order: present NPCs first, then the rest; roster order inside each group. */
export function sceneOrder(entries=[],presence,rosterIds=[]){
 const rank={in:0,unknown:1,out:2,user:3};
 return orderPeople(entries,rosterIds).sort((a,b)=>rank[presenceOf(a[0],presence)]-rank[presenceOf(b[0],presence)]);
}

const involves=(e,id)=>PERSON_FIELDS.some(f=>e?.[f]===id);
/* Windows touching a person: as gestator or as a donor of any exposure. */
export function windowsFor(windows={},id){
 return Object.values(windows||{}).filter(w=>w.gestator===id||(w.exposures||[]).some(x=>x.donor===id));
}

/* One row per rostered NPC. Counts only USER<->NPC exposure events. Pregnancy is reported
 * only where the recorded donor is the other side of the pair. */
/* rawEvents: ledger events (with actor/target/donor… fields) in chat order. state.events keeps
 * only `person`, so pair events are taken from rawEvents and timed by their state.events entry
 * (an event that replay() did not apply has no entry and is skipped). */
export function relationshipRows(state,rosterIds=[],{presence=null,rawEvents=[]}={}){
 if(!state?.people?.user)return [];
 const user=state.people.user;
 const applied=new Map((state.events||[]).map(e=>[e.id,e]));
 return rosterIds.filter(id=>state.people[id]).map(id=>{
  const npc=state.people[id];
  const pregnancy=[];
  if(user.pregnancy?.status&&user.pregnancy.status!=='none'&&user.pregnancy.donor===id)pregnancy.push({carrier:'user',status:user.pregnancy.status});
  if(npc.pregnancy?.status&&npc.pregnancy.status!=='none'&&npc.pregnancy.donor==='user')pregnancy.push({carrier:id,status:npc.pregnancy.status});
  const pair=(state.bonds||[]).find(p=>p.includes('user')&&p.includes(id))||null;
  const shared=rawEvents.filter(e=>applied.has(e.id)&&involves(e,'user')&&involves(e,id)).map(e=>({...e,at:applied.get(e.id).at}));
  // Recorded exposure events (inside or outside a fertile window), split by who could carry.
  const exposures=shared.filter(e=>e.kind==='exposure');
  const userCarries=exposures.filter(e=>e.gestator==='user').length,npcCarries=exposures.filter(e=>e.gestator===id).length;
  return {id,name:npc.name,presence:presenceOf(id,presence),
   bond:pair?{alpha:pair[0],omega:pair[1]}:null,
   exposures:{userCarries,npcCarries},pregnancy,
   lastShared:shared.length?shared.at(-1):null,sharedCount:shared.length};
 });
}
