/* Conservative, deterministic recovery of explicit story time from existing chat.
 * No inferred duration from turn counts, wall-clock timestamps, or message ordering. */
import {uniqKey} from './core.mjs';
const PREFIX='history-time-sync:';
const UNIT={시간:1,일:24,주:168,개월:720,달:720,분:1/60,hour:1,hours:1,day:24,days:24,week:168,weeks:168};
const SKIP=/^(?:\s*(?:<|\{|\[)(?:script|style|system|metadata|ooc|설정|작가노트|设定|作者注))/i;
// Exact-duration phrases are candidates; approximate time-of-day changes are review-only.
const KOREAN_NUM={하루:24,이틀:48,사흘:72,나흘:96,닷새:120,엿새:144,이레:168,일주일:168,보름:360,반나절:12,한나절:12};
const LEXICAL=[
 [/\b(?:the\s+)?next\s+day\b/gi,null], [/\b(?:a|one)\s+day\s+later\b/gi,24],
 [/\b(?:the\s+)?following\s+morning\b/gi,null],
 [/\b(?:an|one)\s+hour\s+later\b/gi,1],
 [/(?:그\s*)?다음\s*날|이튿날|익일/g,null],
 [/하룻밤이\s*지나(?:고|서)?|하루가\s*(?:지나|흐르)(?:고|자)?/g,24],
 [/(?:이틀|사흘|나흘|닷새|엿새|이레|일주일|보름|반나절|한나절)\s*(?:뒤|후|지나(?:고|서)?|흐른\s*뒤)/g,null],
 [/(?:다음\s*날\s*아침|다음\s*아침|이튿날\s*아침|날이\s*(?:밝(?:았|아)|새(?:었|고))|밤이\s*지나(?:고|자)|다음\s*날\s*저녁|며칠\s*(?:뒤|후)|몇\s*(?:시간|분|일|주|달)\s*(?:뒤|후)|한참\s*(?:뒤|후)|잠시\s*(?:뒤|후)|곧이어)/g,null],
];
/* Chinese chats (stage 4). Kept in separate patterns so Korean matching is byte-for-byte unchanged. */
const ZH_UNIT={小时:1,个小时:1,钟头:1,个钟头:1,天:24,日:24,周:168,个周:168,星期:168,个星期:168,礼拜:168,个礼拜:168,月:null,个月:null,分钟:1/60,分:1/60};
const ZH_DIGIT={零:0,〇:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
/** "3", "十二", "二十", "两", "半" -> number; anything else (几, 数, 多) -> NaN. */
export function zhNumber(raw){
 const v=String(raw||'').trim();
 if(/^\d+(?:\.\d+)?$/.test(v))return Number(v);
 if(v==='半')return 0.5;
 if(!/^[零〇一二两三四五六七八九十百]+$/u.test(v))return NaN;
 let total=0,cur=0;
 for(const c of v){
  if(c==='百'){total+=(cur||1)*100;cur=0;}
  else if(c==='十'){total+=(cur||1)*10;cur=0;}
  else cur=ZH_DIGIT[c];
 }
 return total+cur;
}
const ZH_NUM=String.raw`(\d+(?:\.\d+)?|[零〇一二两三四五六七八九十百]{1,4}|半)`;
const ZH_UNIT_RE=String.raw`(个?小时|个?钟头|天|日|个?星期|个?礼拜|个?周|个?月|分钟|分)`;
// "三天后", "两个小时之后", "过了三天", "经过了五个小时", "一周过去了"
const ZH_NUMERICAL=new RegExp(String.raw`(?:(?:又)?(?:过了|经过了?|度过了)\s*${ZH_NUM}\s*${ZH_UNIT_RE}(?:之?后|以后|过后)?|${ZH_NUM}\s*${ZH_UNIT_RE}(?:之后|以后|过后|后|过去了?))(?![的里内])`,'gu');
const ZH_LEXICAL=[
 [/一夜过去|过了一夜|一晚过去|过了一晚|一天过去了?|过了一天/gu,24],
 [/第二天|次日|翌日|隔天|隔日/gu,null],
 [/(?:第二天|次日|翌日)(?:早上|清晨|一早|晚上|傍晚)|天亮了|天(?:已经)?亮了|几(?:个)?(?:小时|天|日|周|星期|个月)(?:之?后|以后|过后)|过了(?:一会儿?|片刻|许久|好久|很久|半晌)|(?:一会儿?|片刻|许久|好久|很久|半晌)(?:之?后|以后)|不久(?:之?后|以后)|紧接着/gu,null],
];
const ZH_UNSURE=/(?:大约|大概|约莫|差不多|左右|上下|将近|似乎|好像|也许|多(?=[个小时钟头天日周星期礼拜月分]))/u;
const ZH_CONTEXT=/(?:梦里|梦中|梦见|回忆|回想|记忆(?:中|里)|以前|曾经|从前|如果|假如|假设|要是|比如|或许|也许|小说里|台词里)/u;
const ZH_CYCLE=/(?:^|[\s\n.!?。！？，,])(?:(CHAR|USER|角色|用户|对方|我的?|他的?|她的?)\s*的?\s*)?(发情期|发情热|热潮期|易感期)\s*(?:终于|突然|提前)?\s*(?:开始了?|来了|到了|爆发了?|发作了?|来临了?)/gu;
const UNSURE=/(?:약|대략|대충|정도|쯤|가량|남짓|무렵|즈음|아마|것\s*같|듯(?:했|하다)|쯤|쯤|쯤)/;
const CONTEXT=/(?:꿈(?:속|에서)|회상|기억(?:속|에서)|과거|예전에|옛날|만약|가정(?:하면|해)|예를\s*들|했을\s*텐데|일지도|소설\s*속|대사\s*속)/;
/* "3일 뒤에 보자", "two days later we will leave": a plan is not elapsed time. */
const ELAPSED=/지나|지난|지났|흘러|흘렀|흐른|흐르|경과|passed|elapsed|过了|過了|度过|过去|过后/i;
const QUOTES=[['“','”'],['「','」'],['『','』'],['‘','’']];
/** Whether offset is inside spoken dialogue in its own paragraph. */
function inQuote(text,at){
 const head=text.slice(text.lastIndexOf('\n',at-1)+1,at);
 if((head.match(/"/g)||[]).length%2)return true;
 return QUOTES.some(([a,b])=>head.lastIndexOf(a)>head.lastIndexOf(b));
}
/** 할/갈/볼 + 것이다·거야·게: the syllable before must carry a final ㄹ. */
const futureKo=tail=>{
 if(/(?:[가-힣]자(?:고|꾸나)?|까(?:요|지)?|[ㄱ-ㅎ가-힣]래(?:요)?|(?:으)?세요|십시오|겠[가-힣]*|예정[가-힣\s]*|기로\s*[가-힣]*|(?:하|가|오|보|만나|돌아오|떠나)려(?:고|는|면)[가-힣\s]*)$/.test(tail))return true;
 if(/겠다(?:고|는)|(?:하|가|오|보|만나)자(?:고|는)/.test(tail))return true;
 const m=/([가-힣])\s*(?:게(?:요)?|거(?:야|예요|다|지)|것(?:이다|입니다|이며|이고)?|테니[가-힣]*)$/.exec(tail);
 return !!m&&(m[1].charCodeAt(0)-0xac00)%28===8;
};
/** A plan, promise or deadline ("in three days we leave"), judged from its own sentence. */
function plannedTime(text,start,end){
 const rest=text.slice(end,end+90),stop=rest.search(/[.!?。！？…\n"”」』]/);
 const tail=(stop<0?rest:rest.slice(0,stop)).trim();
 if(futureKo(tail))return true;
 const before=text.slice(Math.max(0,start-40),start).split(/[.!?。！？…\n"“「『]/).pop();
 return /\b(?:will|shall|going to|gonna|let's|let us)\b|['’]ll\b/i.test(before+' '+tail)||/(?:会|将|要|打算|准备|再见|见面|吧$|出发$)/u.test(tail);
}
function overlap(a,b){return a.start<b.end&&b.start<a.end;}
export function recoverHistoryTime(chat){
 const matches=[],warnings=[],uncertain=[];
 for(let i=0;i<(chat||[]).length;i++){
  const message=chat[i];
  if(!message||message.is_system||typeof message.mes!=='string')continue;
  const text=message.mes.slice(0,45000), key=uniqKey(message,i), occupied=[];
  if(SKIP.test(text.trim()))continue;
  function addTime(start,end,hours,evidence,reason=''){
   if(occupied.some(r=>overlap({start,end},r)))return;
   occupied.push({start,end});
   const context=text.slice(Math.max(0,start-75),Math.min(text.length,end+60));
   const caution=(CONTEXT.test(context)||ZH_CONTEXT.test(context))?'회상/가정 등 비현재 서술일 수 있음':reason
    ||(!ELAPSED.test(evidence)&&(inQuote(text,start)||plannedTime(text,start,end))?'앞으로의 약속·예정일 수 있음':'');
   if(hours===null||caution){
    uncertain.push({key,index:i,offset:start,evidence,reason:caution||'정확한 경과 시간을 확정할 수 없음'});
    return;
   }
   if(!Number.isFinite(hours)||hours<=0||hours>8760){warnings.push(`메시지 ${i+1}: 처리 범위를 벗어난 시간 기록`);return;}
   matches.push({key,index:i,offset:start,kind:'time_advance',hours:Math.round(hours*100)/100,evidence,speaker:message.is_user?'USER':'CHAR'});
  }
  // Numerical phrases with explicit passage of time, including "3시간이 흘러", "2일이 지난 후".
  const numerical=/\b(\d+(?:\.\d+)?)\s*(hours?|days?|weeks?)\s*(?:later|passed|elapsed)\b|(?:그로부터\s*)?(\d+(?:\.\d+)?)\s*(시간|일|주|개월|달|분)\s*(?:이|가)?\s*(?:지난\s*(?:뒤|후)|흐른\s*(?:뒤|후)|후|뒤|경과(?:했다|해|함)?|지났다|흘렀다|흘러(?:서|가)?|지나(?:고|서)?)/gi;
  for(const m of text.matchAll(numerical)){
   const amount=Number(m[1]??m[3]), unit=(m[2]??m[4]).toLowerCase();
   let hours=amount*UNIT[unit];
   // Calendar months do not have an exact duration without a calendar anchor.
   if(unit==='개월'||unit==='달')hours=null;
   const snippet=text.slice(Math.max(0,m.index-8),Math.min(text.length,m.index+m[0].length+12));
   addTime(m.index,m.index+m[0].length,hours,m[0],UNSURE.test(snippet)?'대략적인 시간 표현':(hours===null?'달/개월 길이는 기준 날짜가 없어 확정 불가':''));
  }
  // Calendar transitions are not automatically equal to 24 elapsed hours.
  for(const m of text.matchAll(/(?:한|두|세|네|몇)\s*(?:달|개월|주|시간|분|일)\s*(?:뒤|후)/g)) {
   if(occupied.some(r=>overlap({start:m.index,end:m.index+m[0].length},r)))continue;
   addTime(m.index,m.index+m[0].length,null,m[0],'정확한 기간이나 달력 기준 날짜가 없음');
  }
  // Korean lexical durations and day-boundary cues.
  for(const [pattern,value] of LEXICAL){
   for(const m of text.matchAll(pattern)){
    let h=value;
    if(h===null){const label=Object.keys(KOREAN_NUM).find(k=>m[0].startsWith(k));if(label)h=KOREAN_NUM[label];}
    addTime(m.index,m.index+m[0].length,h,m[0]);
   }
  }
  // Chinese numerical durations ("三天后", "过了两个小时").
  for(const m of text.matchAll(ZH_NUMERICAL)){
   const amount=zhNumber(m[1]??m[3]), unit=m[2]??m[4];
   let hours=Number.isFinite(amount)?amount*ZH_UNIT[unit]:null;
   if(ZH_UNIT[unit]===null)hours=null;
   const snippet=text.slice(Math.max(0,m.index-6),Math.min(text.length,m.index+m[0].length+6));
   addTime(m.index,m.index+m[0].length,hours,m[0],ZH_UNSURE.test(snippet)?'대략적인 시간 표현':(ZH_UNIT[unit]===null?'달/개월 길이는 기준 날짜가 없어 확정 불가':''));
  }
  for(const [pattern,value] of ZH_LEXICAL)for(const m of text.matchAll(pattern))addTime(m.index,m.index+m[0].length,value,m[0]);
  for(const m of text.matchAll(ZH_CYCLE)){
   const role=m[1],person=/^(?:USER|用户)$/i.test(role||'')?'user':/^(?:CHAR|角色)$/i.test(role||'')?'char':null;
   if(!person){warnings.push(`메시지 ${i+1}: 주기 시작 주체가 불명확하여 제외 (${m[0].trim().slice(0,55)})`);continue;}
   matches.push({key,index:i,offset:m.index,kind:/易感/u.test(m[2])?'rut_start':'heat_start',person,evidence:m[0].trim(),speaker:message.is_user?'USER':'CHAR'});
  }
  const cycle=/(?:^|[\s\n.!?])(?:(CHAR|USER|캐릭터|유저|상대|나(?:는|의)?|그(?:는|의)?|그녀(?:는|의)?)\s*(?:의|가|는)?\s*)?(히트|러트|heat|rut)\s*(?:가|이|는)?\s*(?:시작(?:됐다|되었다|했다|함)?|발현(?:됐다|되었다|했다)?)/gi;
  for(const m of text.matchAll(cycle)){
   const role=m[1],person=/^(?:USER|유저)$/i.test(role||'')?'user':/^(?:CHAR|캐릭터)$/i.test(role||'')?'char':null;
   if(!person){warnings.push(`메시지 ${i+1}: 주기 시작 주체가 불명확하여 제외 (${m[0].trim().slice(0,55)})`);continue;}
   matches.push({key,index:i,offset:m.index,kind:/러트|rut/i.test(m[2])?'rut_start':'heat_start',person,evidence:m[0].trim(),speaker:message.is_user?'USER':'CHAR'});
  }
 }
 matches.sort((a,b)=>a.index-b.index||a.offset-b.offset);
 uncertain.sort((a,b)=>a.index-b.index||a.offset-b.offset);
 const counts=new Map();for(const x of matches)counts.set(x.index,(counts.get(x.index)||0)+1);
 for(const [i,n] of counts)if(n>1)warnings.push(`메시지 ${i+1}: ${n}개 시간/주기 단서가 발견됨. 중복 서술인지 확인하세요.`);
 return {matches,warnings,uncertain,scanned:(chat||[]).length};
}
export function removeHistorySync(ledger){
 for(const [key,rec] of Object.entries(ledger||{})){
  if(!rec)continue;
  const hadSync=(rec.events||[]).some(x=>String(x.id||'').startsWith(PREFIX));
  for(const field of ['events','manual'])if(Array.isArray(rec[field]))rec[field]=rec[field].filter(x=>!String(x.id||'').startsWith(PREFIX));
  if(hadSync&&!rec.events?.length&&!rec.manual?.length&&!rec.analyzed)delete ledger[key];
 }
}
export function applyHistorySync(ledger,result,personaId){
 removeHistorySync(ledger);
 for(let i=0;i<result.matches.length;i++){
  const x=result.matches[i];
  const event={id:`${PREFIX}${x.key}:${i}`,kind:x.kind,...(x.hours?{hours:x.hours}:{}),...(x.person?{person:x.person}:{})};
  const rec=ledger[x.key]||{analyzed:false,events:[],manual:[]};
  if(rec.personaId&&rec.personaId!==personaId)continue;
  rec.events=[...rec.events||[],event];
  rec.manual=[...rec.manual||[],event];
  rec.personaId=personaId;
  ledger[x.key]=rec;
 }
}
export function syncedHistoryEventCount(ledger){return Object.values(ledger||{}).reduce((n,r)=>n+(r?.events||[]).filter(e=>String(e.id||'').startsWith(PREFIX)).length,0);}
