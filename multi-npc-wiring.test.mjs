import test from 'node:test';
import assert from 'node:assert/strict';
import {isMultiV2,trackingKey,rosterPersonIds,isTrackedPerson,multiAnalysisRecord,appendManualRecord,MULTI_SCHEMA} from './multi-npc.mjs';

const targets={npc_a1:{id:'npc_a1',name:'A'},npc_b2:{id:'npc_b2',name:'B'}};

test('v2 is active only in multi mode after the manual upgrade',()=>{
 assert.equal(isMultiV2({mode:'multi',schema:MULTI_SCHEMA}),true);
 assert.equal(isMultiV2({mode:'single',schema:MULTI_SCHEMA}),false);
 assert.equal(isMultiV2({mode:'multi'}),false);
});

test('tracking key follows the roster in v2 and the single target otherwise',()=>{
 const v2={mode:'multi',schema:MULTI_SCHEMA,roster:['npc_a1','npc_b2'],targets};
 assert.equal(trackingKey(v2,'npc_a1'),'v2:npc_a1,npc_b2');
 assert.notEqual(trackingKey(v2,'x'),trackingKey({...v2,roster:['npc_b2','npc_a1']},'x'));
 assert.equal(trackingKey({mode:'multi',activeId:'npc_a1'},'npc_a1'),'npc_a1');
});

test('tracked people are USER and rostered, saved NPCs only',()=>{
 const t={roster:['npc_a1','npc_missing'],targets};
 assert.deepEqual(rosterPersonIds(t),['npc:a1']);
 assert.equal(isTrackedPerson(t,'user'),true);
 assert.equal(isTrackedPerson(t,'npc:a1'),true);
 assert.equal(isTrackedPerson(t,'npc:b2'),false);
 assert.equal(isTrackedPerson(t,'char'),false);
});

test('fresh analysis replaces automatic events but keeps manual ones and presence',()=>{
 const manual=[{id:'m1',kind:'medication',person:'user'}];
 const old={analyzed:true,events:[{id:'e0',kind:'scene',person:'npc:a1'},...manual],manual,present:['npc:a1'],personaId:'p'};
 const next=multiAnalysisRecord(old,[{id:'e1',kind:'scene_unverified',person:'npc:a1'}],{present:[],presenceSource:'model',personaId:'p',at:1});
 assert.deepEqual(next.events.map(e=>e.id),['e1','m1']);
 assert.deepEqual(next.present,[]);assert.equal(next.presenceSource,'model');assert.equal(next.analyzed,true);
 const added=appendManualRecord(next,[{id:'m2',kind:'time_advance',hours:1}],'p');
 assert.deepEqual(added.manual.map(e=>e.id),['m1','m2']);
 assert.deepEqual(added.present,[]);
 assert.deepEqual(appendManualRecord(undefined,[{id:'x'}],'p'),{analyzed:false,events:[{id:'x'}],manual:[{id:'x'}],personaId:'p'});
});
