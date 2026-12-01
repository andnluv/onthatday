import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverNpcProfilesDetailed} from './npc-tracking.mjs';

const E=(comment,content)=>({comment,content,key:[]});
const names=(...entries)=>discoverNpcProfilesDetailed([{name:'wi',data:{entries}}]).profiles.map(p=>p.name);

test('三國志 style: first-line "# 이름" with prose is a person when the title matches',()=>{
 assert.deepEqual(names(E('조운','# 조운\n자는 자룡. 상산 출신의 장수.\n성격은 과묵하다.')),['조운']);
 const [p]=discoverNpcProfilesDetailed([{name:'wi',data:{entries:[E('촉 · 조운','# 조운 (趙雲)\n상산 출신. 유비를 따른다.')]}}]).profiles;
 assert.equal(p.name,'조운');assert.ok(p.aliases.includes('趙雲'));
});

test('lore headings, mismatched titles and bullet lists are not single people',()=>{
 assert.deepEqual(names(E('낙양','# 낙양\n한의 수도. 인구가 많다.')),[]);
 assert.deepEqual(names(E('세계관','# 삼국시대\n한나라 말기, 천하가 셋으로 나뉘었다. 상산 출신 장수가 많다.')),[]);
 assert.deepEqual(names(E('장수 목록','# 조운\n상산 출신.')),[]);
 assert.deepEqual(names(E('촉 장수','# 촉 장수\n- 조운: 상산 출신\n- 관우: 하동 출신')),[]);
});

test('Hunter AETERNA style "[NPC] 이름" on the first content line',()=>{
 assert.deepEqual(names(E('레아 벨','[NPC] 레아 벨\n나이: 24\n성격: 냉정하다')),['레아 벨']);
 assert.deepEqual(names(E('Hunter','[NPC] 레아 벨 | 헌터 | 24세\n냉정한 헌터.')),['레아 벨']);
 assert.deepEqual(names(E('x','[NPC: 레아 벨 | 헌터]\n냉정.')),['레아 벨']);
 assert.deepEqual(names(E('[NPC] 레아 벨','헌터 길드 소속. 냉정하다.')),['레아 벨']);
});

test('[세력] / <세력> entries are not people, but their member lists are',()=>{
 assert.deepEqual(names(E('[세력] 위나라','이름: 위\n소속: 조조 휘하\n성격: 패도적')),[]);
 assert.deepEqual(names(E('<세력> 오','## 오\n이름: 손권 정권\n성격: 실리적')),[]);
 assert.deepEqual(names(E('[세력] 촉','- 조운: 상산 출신\n- 관우: 하동 출신')),['조운','관우']);
});

// Real format of 三國志 (삼국지-revised-v1), trimmed from the 2026-12-01 live test.
const GUAN=`# GUAN YU (關羽)

Courtesy name: Yunchang (雲長)

## Basic Information

- Current Office: No separately attested current office; formerly Separate-Command Major (別部司馬). Serves Liu Bei (劉備) as his foremost military commander and closest sworn companion.
- Age: Mid-thirties (exact birth year unknown)
- Sex: Male
- Sexuality: Heterosexual

---

## Character

A man who trusts mud more than seals.

## Appearance`;
const ZHAO=`# ZHAO YUN (趙雲)

Courtesy name: Zilong (子龍)

## Basic Information

- Current Office: None. Formerly a commander under Gongsun Zan (公孫瓚). Serves no lord.
- Age: Mid-twenties (exact birth year unknown)
- Sex: Male
- Sexuality: Bisexual

---

## Character

A man who left the stronger side on purpose.`;
test('三國志 revised: "# 관우" title + "# GUAN YU (關羽)" body is one person with aliases',()=>{
 const {profiles}=discoverNpcProfilesDetailed([{name:'삼국지-revised-v1',data:{entries:[E('# 관우',GUAN),E('# 조운',ZHAO),E('# 조조',GUAN.replace('GUAN YU (關羽)','CAO CAO (曹操)').replace('Yunchang (雲長)','Mengde (孟德)')),E('[에셋]','<img src="x">')]}},
  {name:'캐릭터 내장 월드 인포',data:{entries:[E('# 관우',GUAN)]}}]);
 assert.deepEqual(profiles.map(p=>p.name),['관우','조운','조조'],'조조 is a person, not a "~조" team');
 const guan=profiles[0];
 for(const a of ['GUAN YU','關羽','Yunchang','雲長'])assert.ok(guan.aliases.includes(a),a);
 assert.equal(guan.sex,'male');assert.equal(guan.sources.length,2,'same person from two books merged');
 assert.ok(!profiles.some(p=>/Current Office|^Sex|Sexuality/.test(p.name)),'attribute bullets are not people');
});
test('titled lore entries without person signals stay excluded',()=>{
 assert.deepEqual(names(E('# 낙양','# LUOYANG (洛陽)\n\nThe Han capital, burned in 190.\n\n## History\n\nRebuilt slowly.')),[]);
});
test('titled guideline pages are not people; AETERNA [NPC] lines use the short comment name',()=>{
 assert.deepEqual(names(E('# Roleplaying Guidelines/Notes','# Roleplaying Guidelines / Notes\n\n## Core Principles & Narration\n- Age: never state exact ages.\n## Character\nKeep secrets.')),[]);
 assert.deepEqual(names(E('[NDAS 학생] 하유리','[NPC] 하유리 河瑜璃 Ha Yuri 「자애의 성녀」 — NDAS high-school senior, Healer Sanctuary\nBasics: F, 18 · NDAS high Yr3')),['하유리']);
 assert.deepEqual(names(E('NDAS','[NPC] 선우겸 鮮于謙 Seonu Gyeom 「봄볕의 왕자」 — NDAS student council president\nBasics: M, 18')),['선우겸 鮮于謙 Seonu Gyeom']);
});

// 강호유람록 / Hunter AETERNA formats (2026-12-01 live check).
const GUYA=`
## 구야 (久夜) / Guya
### Basic Information
- Age: 200+ years old (appears early 30s)
- Realm: Mythic — currently at 60% recovery
- Path: Demonic
- Titles: 천마 (天魔) / 칠야지주 (七夜之主)

### Martial Arts
- 허영신공: shadow art
- 식월환영보: footwork`;
const BAEK=`
## 백헌 (白憲) / Baek Heon
### Basic Information
- Age: 35
- Realm: Second-rate
- Path: Neutral`;
test('강호유람록: "등장인물 - 구야" profiles, roster index lines, no attribute or martial-art names',()=>{
 const {profiles}=discoverNpcProfilesDetailed([{name:'card',data:{entries:[
  E('등장인물 - 구야',GUYA),E('등장인물 - 백헌',BAEK),E('등장인물 - 야신','\n## 야신 / Yasin\n### Basic Information\n- Age: 28\n- Realm: Peak\n- Path: Neutral'),
  E('# 세계관: 등장인물','## Notable NPCs (Name: age / sex / realm)\n### 무림맹\n진천희: 62 / Male / Transcendent / Long white hair\n척소영: 31 / Female / Supreme Peak / Black ponytail'),
  E('[S] 상태창','<STATUS>Realm: {{getvar::realm}}|Path: x</STATUS>\n- Realm: shown\n- Path: shown')]}}]);
 const byName=Object.fromEntries(profiles.map(p=>[p.name,p]));
 assert.deepEqual(Object.keys(byName).sort(),['구야','백헌','야신','진천희','척소영'].sort());
 for(const a of ['久夜','Guya'])assert.ok(byName['구야'].aliases.includes(a),a);
 assert.equal(byName['척소영'].sex,'female');
});
test('Hunter AETERNA: GM directives, sheet templates and lower-case labels are not NPCs',()=>{
 assert.deepEqual(names(E('(Main) GM 지침 — 로어 운용','[GM Directives]\n1. Canon cast first: prefer named NPCs.\n2. Identity secrets: never narrate.\n3. Tone: light.')),[]);
 assert.deepEqual(names(E('NPC 캐릭터 시트 작성','### Source rules\n- Canon NPC (their lorebook profile is loaded): copy.\n- AI-created NPC: build.\n- World laws hold: ranks F~SS.')),[]);
 assert.deepEqual(names(E('[세력] 성좌·대성좌','[Faction] Constellations\n- No true names: they are titles.\n- Emotional axis: each feeds on one feeling.')),[]);
 assert.deepEqual(names(E('[세력] 촉','[Faction] 촉\n- 조운: 상산 출신\n- 관우: 하동 출신')),['조운','관우'],'real faction members stay');
});
