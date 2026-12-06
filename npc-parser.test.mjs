import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverNpcProfilesDetailed} from './npc-tracking.mjs';

const E=(comment,content)=>({comment,content,key:[]});
const names=(...entries)=>discoverNpcProfilesDetailed([{name:'wi',data:{entries}}]).profiles.map(p=>p.name);

test('heading style: first-line "# 이름" with prose is a person when the title matches',()=>{
 assert.deepEqual(names(E('서진','# 서진\n자는 백야. 북령 출신의 장수.\n성격은 과묵하다.')),['서진']);
 const [p]=discoverNpcProfilesDetailed([{name:'wi',data:{entries:[E('북령 · 서진','# 서진 (徐瑞)\n북령 출신. 단공을 따른다.')]}}]).profiles;
 assert.equal(p.name,'서진');assert.ok(p.aliases.includes('徐瑞'));
});

test('lore headings, mismatched titles and bullet lists are not single people',()=>{
 assert.deepEqual(names(E('은성','# 은성\n왕국의 수도. 인구가 많다.')),[]);
 assert.deepEqual(names(E('세계관','# 분열시대\n왕조 말기, 대륙이 셋으로 나뉘었다. 북령 출신 장수가 많다.')),[]);
 assert.deepEqual(names(E('장수 목록','# 서진\n북령 출신.')),[]);
 assert.deepEqual(names(E('북령 장수','# 북령 장수\n- 서진: 북령 출신\n- 도윤: 남해 출신')),[]);
});

test('tag style "[NPC] 이름" on the first content line',()=>{
 assert.deepEqual(names(E('레아 벨','[NPC] 레아 벨\n나이: 24\n성격: 냉정하다')),['레아 벨']);
 assert.deepEqual(names(E('Hunter','[NPC] 레아 벨 | 헌터 | 24세\n냉정한 헌터.')),['레아 벨']);
 assert.deepEqual(names(E('x','[NPC: 레아 벨 | 헌터]\n냉정.')),['레아 벨']);
 assert.deepEqual(names(E('[NPC] 레아 벨','헌터 길드 소속. 냉정하다.')),['레아 벨']);
});

test('[세력] / <세력> entries are not people, but their member lists are',()=>{
 assert.deepEqual(names(E('[세력] 흑기단','이름: 흑기\n소속: 하조 휘하\n성격: 패도적')),[]);
 assert.deepEqual(names(E('<세력> 해원','## 해원\n이름: 해원 상회\n성격: 실리적')),[]);
 assert.deepEqual(names(E('[세력] 북령','- 서진: 북령 출신\n- 도윤: 남해 출신')),['서진','도윤']);
});

// English profile format: "# NAME (漢字)" + "Courtesy name: …" + basic-information bullets (sample data).
const DOYUN=`# RYU DOYUN (柳道允)

Courtesy name: Hyeonbo (玄甫)

## Basic Information

- Current Office: None at present; formerly a captain of the city watch (巡城校尉). Serves Lord Danhyeon (丹玄) as his chief commander.
- Age: Mid-thirties (exact birth year unknown)
- Sex: Male
- Sexuality: Heterosexual

---

## Character

A man who keeps his word longer than his temper.

## Appearance`;
const SEOJIN=`# SEO JIN (徐瑞)

Courtesy name: Baekya (白夜)

## Basic Information

- Current Office: None. Formerly an officer under Lord Mugang (武岡). Serves no lord.
- Age: Mid-twenties (exact birth year unknown)
- Sex: Male
- Sexuality: Bisexual

---

## Character

A man who walked away from an easy victory.`;
test('English profile: "# 도윤" title + "# RYU DOYUN (柳道允)" body is one person with aliases',()=>{
 const {profiles}=discoverNpcProfilesDetailed([{name:'sample-lore-v1',data:{entries:[E('# 도윤',DOYUN),E('# 서진',SEOJIN),E('# 하조',DOYUN.replace('RYU DOYUN (柳道允)','HA JO (河祚)').replace('Hyeonbo (玄甫)','Gyeongmun (景文)')),E('[에셋]','<img src="x">')]}},
  {name:'캐릭터 내장 월드 인포',data:{entries:[E('# 도윤',DOYUN)]}}]);
 assert.deepEqual(profiles.map(p=>p.name),['도윤','서진','하조'],'하조 is a person, not a "~조" team');
 const doyun=profiles[0];
 for(const a of ['RYU DOYUN','柳道允','Hyeonbo','玄甫'])assert.ok(doyun.aliases.includes(a),a);
 assert.equal(doyun.sex,'male');assert.equal(doyun.sources.length,2,'same person from two books merged');
 assert.ok(!profiles.some(p=>/Current Office|^Sex|Sexuality/.test(p.name)),'attribute bullets are not people');
});
test('titled lore entries without person signals stay excluded',()=>{
 assert.deepEqual(names(E('# 은성','# EUNSEONG (銀城)\n\nThe old royal capital, burned in the last war.\n\n## History\n\nRebuilt slowly.')),[]);
});
test('titled guideline pages are not people; [NPC] lines use the short comment name',()=>{
 assert.deepEqual(names(E('# Roleplaying Guidelines/Notes','# Roleplaying Guidelines / Notes\n\n## Core Principles & Narration\n- Age: never state exact ages.\n## Character\nKeep secrets.')),[]);
 assert.deepEqual(names(E('[학원 학생] 윤가람','[NPC] 윤가람 尹嘉嵐 Yun Garam 「새벽의 기사」 — academy senior, healer ward\nBasics: F, 18 · academy Yr3')),['윤가람']);
 assert.deepEqual(names(E('학원','[NPC] 남궁현 南宮玄 Namgung Hyeon 「겨울의 왕자」 — student council president\nBasics: M, 18')),['남궁현 南宮玄 Namgung Hyeon']);
});

// Martial-world profile format (sample data).
const MUKYEON=`
## 묵연 (墨淵) / Mukyeon
### Basic Information
- Age: 200+ years old (appears early 30s)
- Realm: Mythic — sealed at half strength
- Path: Demonic
- Titles: 혈왕 (血王) / 흑월주 (黑月主)

### Martial Arts
- 잔월검: sword art
- 유운보: footwork`;
const HANYUL=`
## 한율 (韓律) / Han Yul
### Basic Information
- Age: 35
- Realm: Second-rate
- Path: Neutral`;
test('martial-world: "등장인물 - 묵연" profiles, roster index lines, no attribute or martial-art names',()=>{
 const {profiles}=discoverNpcProfilesDetailed([{name:'card',data:{entries:[
  E('등장인물 - 묵연',MUKYEON),E('등장인물 - 한율',HANYUL),E('등장인물 - 도화','\n## 도화 / Dohwa\n### Basic Information\n- Age: 28\n- Realm: Peak\n- Path: Neutral'),
  E('# 세계관: 등장인물','## Notable NPCs (Name: age / sex / realm)\n### 정의회\n석무진: 60 / Male / Transcendent / Grey beard\n연소화: 30 / Female / Supreme Peak / Short hair'),
  E('[S] 상태창','<STATUS>Realm: {{getvar::realm}}|Path: x</STATUS>\n- Realm: shown\n- Path: shown')]}}]);
 const byName=Object.fromEntries(profiles.map(p=>[p.name,p]));
 assert.deepEqual(Object.keys(byName).sort(),['묵연','한율','도화','석무진','연소화'].sort());
 for(const a of ['墨淵','Mukyeon'])assert.ok(byName['묵연'].aliases.includes(a),a);
 assert.equal(byName['연소화'].sex,'female');
});
test('GM directives, sheet templates and lower-case labels are not NPCs',()=>{
 assert.deepEqual(names(E('(Main) GM 지침 — 로어 운용','[GM Directives]\n1. Named cast first: prefer listed NPCs.\n2. Secrets: never narrate.\n3. Tone: light.')),[]);
 assert.deepEqual(names(E('NPC 캐릭터 시트 작성','### Source rules\n- Listed NPC (their profile is loaded): copy.\n- New NPC: build.\n- World laws hold: ranks E~S.')),[]);
 assert.deepEqual(names(E('[세력] 별의 회','[Faction] Star Circle\n- No true names: they are titles.\n- Mood axis: each feeds on one feeling.')),[]);
 assert.deepEqual(names(E('[세력] 북령','[Faction] 북령\n- 서진: 북령 출신\n- 도윤: 남해 출신')),['서진','도윤'],'real faction members stay');
});
