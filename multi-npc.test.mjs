import test from 'node:test';
import assert from 'node:assert/strict';
import {replay,uniqKey,formatPrompt} from './core.mjs';
import {personIdForTarget,remapEvent,migrateLegacyLedgers,buildMultiCanon,buildMultiOverrides,multiRecords,addToRoster,removeFromRoster,upgradeTracking,presenceCandidates,ROSTER_LIMIT} from './multi-npc.mjs';

const T=(id,name,secondary,sex='male',aliases=[])=>({id,name,card:`이름: ${name}`,source:'test',aliases,sex,secondary,anatomy:null,overrides:{}});
const targets={npc_aaaa1111:T('npc_aaaa1111','시엘 로웬','alpha'),npc_bbbb2222:T('npc_bbbb2222','하유리','alpha','female',['유리']),npc_cccc3333:T('npc_cccc3333','조조','beta'),npc_dddd4444:T('npc_dddd4444','관우','alpha'),npc_eeee5555:T('npc_eeee5555','여포','alpha')};
const chat=[{mes:'a'},{mes:'b'},{mes:'c'}];
const key=i=>uniqKey(chat[i],i);

test('person ID mapping is stable and engine-valid',()=>{
 assert.equal(personIdForTarget('npc_aaaa1111'),'npc:aaaa1111');
 assert.match(personIdForTarget('weird id!'),/^npc:[a-z0-9_-]{2,48}$/);
});

test('remap replaces only the legacy char slot and keeps IDs unique',()=>{
 const e=remapEvent({id:'k:0',kind:'exposure',gestator:'user',donor:'char'},'npc:aaaa1111');
 assert.equal(e.donor,'npc:aaaa1111');assert.equal(e.gestator,'user');
 assert.notEqual(e.id,remapEvent({id:'k:0'},'npc:bbbb2222').id);
});

test('migration merges per-NPC ledgers without losing or duplicating events',()=>{
 const shared={[key(0)]:{analyzed:true,events:[{id:'s0',kind:'time_advance',hours:5,evidence:'다섯 시간 뒤'},{id:'s1',kind:'scene',person:'char'}],manual:[]}};
 const npcLedgers={
  npc_aaaa1111:{[key(1)]:{analyzed:true,events:[{id:`${key(1)}:0`,kind:'rut_start',person:'char',evidence:'x'}],manual:[]}},
  npc_bbbb2222:{[key(1)]:{analyzed:true,events:[{id:`${key(1)}:0`,kind:'rut_start',person:'char',evidence:'x'}],manual:[]}},
  npc_gone:{[key(2)]:{events:[{id:'z',kind:'scene',person:'char'}]}}
 };
 const {ledger,report}=migrateLegacyLedgers(shared,npcLedgers,targets);
 assert.deepEqual(ledger[key(0)].events.map(e=>e.kind),['time_advance']); // narrator char scene dropped
 assert.deepEqual(ledger[key(1)].events.map(e=>e.person).sort(),['npc:aaaa1111','npc:bbbb2222']);
 assert.deepEqual(report.skippedTargets,['npc_gone']);
 assert.equal(ledger[key(2)],undefined);
});

test('replay tracks USER and several NPCs at once; narrator is excluded',()=>{
 const roster=['npc_aaaa1111','npc_bbbb2222','npc_cccc3333'];
 const s=replay('seed',buildMultiCanon({name:'유저',sex:'male',secondary:'omega'},targets,roster),{},[],buildMultiOverrides({},targets,roster));
 assert.deepEqual(Object.keys(s.people).sort(),['npc:aaaa1111','npc:bbbb2222','npc:cccc3333','user']);
 assert.equal(s.people['npc:bbbb2222'].secondary,'alpha');
});

test('overrides apply per NPC',()=>{
 const t={...targets,npc_cccc3333:{...targets.npc_cccc3333,overrides:{secondary:'omega'}}};
 const roster=['npc_cccc3333'];
 const s=replay('seed',buildMultiCanon({name:'유저'},t,roster),{},[],buildMultiOverrides({},t,roster));
 assert.equal(s.people['npc:cccc3333'].secondary,'omega');
});

test('conception remembers which NPC it came from',()=>{
 const roster=['npc_aaaa1111','npc_dddd4444'];
 const canon=buildMultiCanon({name:'유저',sex:'male',secondary:'omega'},targets,roster);
 const config={windowCap:1,rate:{active:1,prodrome:1,quiet:1,recovery:1}};
 let found=null;
 for(let n=0;n<40&&!found;n++){
  const seed=`s${n}`;
  const rows=[{index:0,events:[{id:'h',kind:'heat_start',person:'user',evidence:'e'},{id:'o',kind:'ovulation',person:'user',evidence:'e'},
   {id:'x1',kind:'exposure',gestator:'user',donor:'npc:aaaa1111',penetration:true,deposition:true,depositions:1,evidence:'e'},
   {id:'x2',kind:'exposure',gestator:'user',donor:'npc:dddd4444',penetration:true,deposition:true,depositions:1,evidence:'e'},
   {id:'t',kind:'time_advance',hours:24*12,evidence:'e'}]}];
  const s=replay(seed,canon,config,rows,{});
  if(s.people.user.pregnancy.status!=='none')found=s;
 }
 assert.ok(found,'no conception across 40 seeds with cap=1');
 const pr=found.people.user.pregnancy;
 assert.ok(['npc:aaaa1111','npc:dddd4444'].includes(pr.donor));
 assert.deepEqual([...pr.candidateDonors].sort(),['npc:aaaa1111','npc:dddd4444']);
 assert.match(formatPrompt(found),/conceived with NPC:/);
 assert.doesNotMatch(formatPrompt(found,true),/conceived with/);
});

test('records outside the roster are not replayed',()=>{
 const ledger={[key(0)]:{events:[{id:'a',kind:'rut_start',person:'npc:eeee5555'},{id:'b',kind:'rut_start',person:'npc:aaaa1111'},{id:'c',kind:'time_advance',hours:1}]}};
 const rows=multiRecords(chat,ledger,['npc_aaaa1111'],'');
 assert.deepEqual(rows[0].events.map(e=>e.id),['b','c']);
});

test('roster is capped',()=>{
 let r=[];for(const id of Object.keys(targets).slice(0,ROSTER_LIMIT))r=addToRoster(r,id,targets);
 assert.throws(()=>addToRoster(r,'npc_eeee5555',targets),/최대 4명/);
 assert.deepEqual(removeFromRoster(r,'npc_aaaa1111').length,ROSTER_LIMIT-1);
});

test('upgrade is idempotent and keeps legacy data',()=>{
 const v1={mode:'multi',activeId:'npc_bbbb2222',targets,ledgers:{npc_aaaa1111:{[key(1)]:{events:[{id:'q',kind:'scene',person:'char'}]}}},pending:{}};
 const {tracking,report}=upgradeTracking(v1,{});
 assert.deepEqual(tracking.roster,['npc_bbbb2222','npc_aaaa1111']);
 assert.equal(tracking.ledgers,v1.ledgers);
 assert.equal(upgradeTracking(tracking,{}).tracking,tracking);
 assert.equal(report.overflow,0);
});

test('presence candidates use names and aliases',()=>{
 assert.deepEqual(presenceCandidates('유리가 웃었다.',targets,['npc_aaaa1111','npc_bbbb2222']),['npc:bbbb2222']);
});

test('focused prompt keeps off-scene NPCs to one line',()=>{
 const roster=['npc_aaaa1111','npc_bbbb2222'];
 const s=replay('seed',buildMultiCanon({name:'유저'},targets,roster),{},[],{});
 const text=formatPrompt(s,false,{focus:['npc:aaaa1111']});
 assert.match(text,/NPC:BBBB2222 하유리 \(not in current scene\)/);
 assert.match(text,/NPC:AAAA1111 시엘 로웬: sex=/);
});
