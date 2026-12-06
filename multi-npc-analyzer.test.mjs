import test from 'node:test';
import assert from 'node:assert/strict';
import {replay,uniqKey,formatPrompt} from './core.mjs';
import {ANALYZER_SYSTEM,ANALYZER_SYSTEM_MULTI,analyzerSystem,parseModelOutput,parseModelResult,buildMultiAnalyzerUserPrompt} from './analyzer.mjs';
import {personIdForTarget,buildMultiCanon,buildMultiOverrides,multiRecords,presenceCandidates,analyzerPeople,multiExistingState,unverifiedSceneEvents,withPresence,scenePresence} from './multi-npc.mjs';
import {buildMultiHistoryCandidates,appendMultiHistorySelections,applyHistoryPresence,countHistoryStateEvents} from './history-state.mjs';

const T=(id,name,secondary,sex='male',aliases=[])=>({id,name,card:`이름: ${name}. 성격 설명 `.repeat(40),source:'test',aliases,sex,secondary,anatomy:null,overrides:{}});
const targets={npc_aaaa1111:T('npc_aaaa1111','로한 벨','alpha','male',['로한']),npc_bbbb2222:T('npc_bbbb2222','서나래','alpha','female',['나래']),npc_cccc3333:T('npc_cccc3333','하조','beta')};
const roster=['npc_aaaa1111','npc_bbbb2222','npc_cccc3333'];
const ids=roster.map(personIdForTarget);
const [ROHAN,NARAE,HAJO]=ids;
const A='로한이 그녀의 안쪽 깊숙이 사정했고 정액이 안에 그대로 남았다. 나래는 문가에 기대 서 있었다. 로한이 뒷목을 깊게 물었다.';
const U='나는 로한의 어깨를 붙잡았다.';
const J=o=>JSON.stringify(o);

test('single mode: system prompt, user prompt and parsing keep the v1.0.2 contract',()=>{
 assert.equal(analyzerSystem(),ANALYZER_SYSTEM);
 const raw=J({events:[{kind:'rut_start',person:'char',evidence:'로한이 뒷목을'},{kind:'rut_start',person:ROHAN,evidence:'로한이 뒷목을'}]});
 assert.deepEqual(parseModelOutput(raw,U,A).map(e=>e.person),['char']);
 assert.deepEqual(parseModelResult(raw,U,A).present,[]);
});

test('multi system prompt offers only user/npc IDs and asks for presence',()=>{
 assert.equal(analyzerSystem({multi:true}),ANALYZER_SYSTEM_MULTI);
 assert.ok(!ANALYZER_SYSTEM_MULTI.includes('"char"|"user"'));
 assert.ok(ANALYZER_SYSTEM_MULTI.includes('{"present": [ ... ], "events": [ ... ]}'));
 assert.ok(ANALYZER_SYSTEM_MULTI.includes('never output "char"'));
});

test('multi user prompt lists IDs, splits card budget and marks name hints',()=>{
 const people=analyzerPeople(targets,roster);
 const cand=presenceCandidates(A,targets,roster);
 assert.deepEqual(cand,[ROHAN,NARAE]);
 const p=buildMultiAnalyzerUserPrompt({people,candidates:cand,narratorCard:'세계관',userName:'민서',userText:U,assistantText:A,existingState:{}});
 for(const id of ids)assert.ok(p.includes(`- ${id} = `));
 assert.match(p,new RegExp(`NAME MATCHES.*${ROHAN} \\(로한 벨\\), ${NARAE} \\(서나래\\)`));
 assert.ok(!p.includes('Character name:'));
 const profile=p.split('\n').find(l=>l.includes('profile (background'));
 assert.ok(profile.length<1300); // 3600 / 3 people
});

test('multi parse: roster IDs only, narrator rejected, USER-centred relations only',()=>{
 const raw=J({present:[ROHAN,NARAE,'npc:zzzz9999'],events:[
  {kind:'exposure',gestator:'user',donor:ROHAN,penetration:true,deposition:true,depositions:1,evidence:'로한이 그녀의 안쪽 깊숙이 사정했고'},
  {kind:'exposure',gestator:NARAE,donor:ROHAN,penetration:true,deposition:true,depositions:1,evidence:'로한이 그녀의 안쪽 깊숙이 사정했고'},
  {kind:'bond',actor:ROHAN,target:'user',biteLocation:'pheromone_nape',biteConfirmed:true,evidence:'로한이 뒷목을 깊게 물었다'},
  {kind:'bond',actor:ROHAN,target:NARAE,biteLocation:'pheromone_nape',biteConfirmed:true,evidence:'로한이 뒷목을 깊게 물었다'},
  {kind:'scene',person:NARAE,posture:'문가에 기대 섬',evidence:'나래는 문가에 기대 서 있었다'},
  {kind:'scene',person:'char',posture:'x',evidence:'나래는 문가에 기대 서 있었다'},
  {kind:'rut_start',person:'npc:zzzz9999',evidence:'로한이 뒷목을'},
  {kind:'scene',person:'user',posture:'어깨를 붙잡음',evidence:'나래는 문가에 기대'} // USER scene from narration: rejected
 ]});
 const r=parseModelResult(raw,U,A,null,{roster:ids});
 assert.deepEqual(r.events.map(e=>`${e.kind}:${e.gestator||e.actor||e.person}`),[`exposure:user`,`bond:${ROHAN}`,`scene:${NARAE}`]);
 assert.equal(r.events[1].partner,'user');
 assert.deepEqual(r.present,[ROHAN,NARAE]);
 assert.equal(r.presenceSource,'model');
});

test('presence: events imply presence; missing field falls back to name candidates',()=>{
 const withEvent=parseModelResult(J({present:[],events:[{kind:'scene',person:HAJO,posture:'앉음',evidence:'나래는 문가에'}]}),U,A,null,{roster:ids});
 assert.deepEqual(withEvent.present,[HAJO]);
 const missing=parseModelResult(J({events:[]}),U,A,null,{roster:ids,candidates:[NARAE,'npc:zzzz9999']});
 assert.deepEqual(missing.present,[NARAE]);
 assert.equal(missing.presenceSource,'candidates');
 assert.deepEqual(parseModelResult('not json',U,A,null,{roster:ids}),{events:[],present:[],presenceSource:'none'});
});

test('scene freshness: every rostered NPC and USER without a new scene is unverified',()=>{
 const ev=[{kind:'scene',person:NARAE}];
 const out=unverifiedSceneEvents(ev,roster,{hasUserText:true,idFor:n=>`k:${n}`,sceneId:'k'});
 assert.deepEqual(out.map(e=>e.person),[ROHAN,HAJO,'user']);
 assert.deepEqual(out.map(e=>e.id),['k:1','k:2','k:3']);
});

test('end to end: parsed multi events replay per NPC and presence focuses the prompt',()=>{
 const chat=[{mes:U,is_user:true},{mes:A}];
 const key=uniqKey(chat[1],1);
 const r=parseModelResult(J({present:[ROHAN,NARAE],events:[{kind:'exposure',gestator:'user',donor:ROHAN,penetration:true,deposition:true,depositions:2,evidence:'로한이 그녀의 안쪽 깊숙이 사정했고'}]}),U,A,null,{roster:ids});
 const events=[...r.events.map((e,i)=>({...e,id:`${key}:${i}`})),...unverifiedSceneEvents(r.events,roster,{idFor:n=>`${key}:${n}`})];
 const ledger={[key]:withPresence({analyzed:true,events,manual:[],personaId:'p'},r.present)};
 const user={name:'민서',sex:'female',secondary:'omega'};
 const s=replay('seed',buildMultiCanon(user,targets,roster),{},multiRecords(chat,ledger,roster,'p'),buildMultiOverrides({},targets,roster));
 assert.ok(!s.people.char);
 const focus=scenePresence(chat,ledger,roster,'p');
 assert.deepEqual(focus,[ROHAN,NARAE]);
 const prompt=formatPrompt(s,false,{focus});
 assert.match(prompt,new RegExp(`${HAJO.toUpperCase()} 하조 \\(not in current scene\\)`));
 assert.ok(!prompt.includes(`${ROHAN.toUpperCase()} 로한 벨 (not in current scene)`));
 assert.equal(scenePresence(chat,{},roster,'p'),null);
 assert.equal(scenePresence(chat,ledger,roster,'other'),null);
 const st=multiExistingState(s,false);
 assert.deepEqual(Object.keys(st.people).sort(),[...ids,'user'].sort());
});

test('history rescan on the unified ledger: per-NPC facts are distinct, re-runs are duplicates',()=>{
 const chat=[{mes:U,is_user:true},{mes:A}];
 const key=uniqKey(chat[1],1);
 const sources=[{index:1,key,userText:U,assistantText:A,speaker:'char'}];
 const results={[key]:{events:[{kind:'scene',person:ROHAN,evidence:'로한이'},{kind:'scene',person:NARAE,evidence:'나래는'}],present:[ROHAN,NARAE],presenceSource:'model'}};
 const ledger={};
 const first=buildMultiHistoryCandidates(sources,results,ledger,'p');
 assert.equal(first.pending.length,2);
 const n=appendMultiHistorySelections({ledger,personaId:'p',config:{},candidates:first.pending,selectedIds:new Set(first.pending.map(x=>`${x.key}#${x.ordinal}`))});
 assert.equal(n,2);
 assert.equal(countHistoryStateEvents(ledger),2);
 assert.ok(ledger[key].events.every(e=>e.id.startsWith('history-state-review:multi:')));
 const again=buildMultiHistoryCandidates(sources,results,ledger,'p');
 assert.equal(again.pending.length,0);assert.equal(again.duplicates.length,2);
 assert.equal(applyHistoryPresence(ledger,sources,results,'p'),1);
 assert.deepEqual(ledger[key].present,[ROHAN,NARAE]);
 // additions only: an existing presence is never replaced
 assert.equal(applyHistoryPresence(ledger,sources,{[key]:{events:[],present:[HAJO]}},'p'),0);
 assert.deepEqual(ledger[key].present,[ROHAN,NARAE]);
});
