import test from 'node:test';
import assert from 'node:assert/strict';
import {FILTER_ALL,normalizeFilter,filterPeople,orderPeople,presenceOf,sceneOrder,windowsFor,relationshipRows} from './multi-npc-view.mjs';

const P=(name,extra={})=>({name,pregnancy:{status:'none'},...extra});
const entries=[['npc:b',P('B')],['user',P('U')],['npc:a',P('A')]];

test('filter falls back to everyone for unknown IDs and keeps one person otherwise',()=>{
 assert.equal(normalizeFilter('npc:gone',['user','npc:a']),FILTER_ALL);
 assert.equal(normalizeFilter(undefined,['user']),FILTER_ALL);
 assert.equal(normalizeFilter('npc:a',['user','npc:a']),'npc:a');
 assert.deepEqual(filterPeople(entries,'npc:a').map(([id])=>id),['npc:a']);
 assert.equal(filterPeople(entries,FILTER_ALL),entries);
});

test('USER first, then roster order; scene order puts present NPCs first',()=>{
 assert.deepEqual(orderPeople(entries,['npc:a','npc:b']).map(([id])=>id),['user','npc:a','npc:b']);
 assert.equal(presenceOf('npc:a',null),'unknown');
 assert.equal(presenceOf('npc:a',['npc:b']),'out');
 assert.deepEqual(sceneOrder(entries,['npc:b'],['npc:a','npc:b']).map(([id])=>id),['npc:b','npc:a','user']);
});

test('relationship rows count only USER<->NPC pairs',()=>{
 const state={people:{user:P('U',{pregnancy:{status:'pregnant_unaware',donor:'npc:a'}}),'npc:a':P('A'),'npc:b':P('B',{pregnancy:{status:'pregnant_aware',donor:'npc:a'}})},
  windows:{
   'user:1':{gestator:'user',exposures:[{id:'e1',donor:'npc:a'},{id:'e2',donor:'npc:a'},{id:'e3',donor:'npc:b'}]},
   'npc:b:1':{gestator:'npc:b',exposures:[{id:'e4',donor:'user'},{id:'e5',donor:'npc:a'}]}},
  bonds:[['npc:a','user'],['npc:a','npc:b']],
  events:[{id:'e1',at:30},{id:'e2',at:31},{id:'e3',at:32},{id:'e4',at:50},{id:'x9',at:60}]};
 const raw=[{id:'e1',kind:'exposure',gestator:'user',donor:'npc:a'},{id:'e2',kind:'exposure',gestator:'user',donor:'npc:a'},{id:'e3',kind:'exposure',gestator:'user',donor:'npc:b'},{id:'e4',kind:'exposure',gestator:'npc:b',donor:'user'},
  {id:'x9',kind:'bond',actor:'npc:a',target:'npc:b'},{id:'skipped',kind:'exposure',gestator:'user',donor:'npc:b'}];
 const [a,b]=relationshipRows(state,['npc:a','npc:b'],{presence:['npc:a'],rawEvents:raw});
 assert.equal(a.presence,'in');assert.equal(b.presence,'out');
 assert.deepEqual(a.exposures,{userCarries:2,npcCarries:0});
 assert.deepEqual(b.exposures,{userCarries:1,npcCarries:1});
 assert.deepEqual(a.bond,{alpha:'npc:a',omega:'user'});
 assert.equal(b.bond,null,'NPC<->NPC bond is not a USER relationship');
 assert.deepEqual(a.pregnancy,[{carrier:'user',status:'pregnant_unaware'}]);
 assert.deepEqual(b.pregnancy,[],'B is pregnant by A, not by USER');
 assert.equal(a.lastShared.at,31);assert.equal(a.sharedCount,2);
 assert.equal(b.lastShared.id,'e4');assert.equal(b.sharedCount,2,'unapplied event is skipped');
 assert.deepEqual(windowsFor(state.windows,'npc:a').length,2);
 assert.deepEqual(relationshipRows({people:{}},['npc:a']),[]);
});
