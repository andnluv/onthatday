import {recoverHistoryTime,applyHistorySync,syncedHistoryEventCount} from './time-sync.mjs';
import {collectHistorySources,historySnapshot,buildHistoryCandidates,appendHistorySelections,countHistoryStateEvents,matchingRecordedEvents,eventIdentity,buildMultiHistoryCandidates,appendMultiHistorySelections,applyHistoryPresence} from './history-state.mjs';
import {DEFAULT_CONFIG, VERSION,hash,uniqKey,realignLedger,sortedRecords,replay,inferExplicit,formatPrompt,cycleDisplay,cycleForecast,cycleMode,bondEffects,bondSeparationStress,effectivePheromoneResponse,pressureScore,clamp,pregnancyBlocked} from './core.mjs';
import {parseModelOutput,buildAnalyzerUserPrompt,bondStateSummary,analyzerSystem,parseModelResult,buildMultiAnalyzerUserPrompt} from './analyzer.mjs';
import {ROSTER_LIMIT,personIdForTarget,targetIdForPerson,upgradeTracking,addToRoster,removeFromRoster,buildMultiCanon,buildMultiOverrides,multiRecords,presenceCandidates,analyzerPeople,multiExistingState,unverifiedSceneEvents,scenePresence,isMultiV2,trackingKey,rosterPersonIds,isTrackedPerson,multiAnalysisRecord,appendManualRecord} from './multi-npc.mjs';
import {profileSystem,PROFILE_FIELDS,SetupJsonFormatError,normalizeSetupProposal,completeInitialIdentityProposal,alignInitialPhysiologyProposal,missingInitialSecondaryRoles,mergeSelectedPreferences,anatomyChoices,anatomyDefault} from './profile.mjs';
import {user_avatar} from '/scripts/personas.js';
import {ConnectionManagerRequestService} from '/scripts/extensions/shared.js';
import {requestUsingProfile,extractedText,readableProfileError,profileErrorHint,redactErrorSecrets} from './connection.mjs';
import {OPTION_CANDIDATES} from './profile.mjs';
import {preferenceLabel,preferenceDisplayLabel,preferenceIdFromEdit,preferenceLevelLabel,attitudeLabel,cyclePhaseLabel,pregnancyLabel,sceneDisplayLabel,sceneRecordSummary,cycleModeLabel,drugLabel,adverseLabel,rateLabel,eventKindLabel,personRoleLabel} from './preference-labels.mjs';
import {readCurrentPersona,personaIdentity,syncPersonaProfile,filterRowsByPersona} from './persona-sync.mjs';
import {normalizeSetupOutputTokens,MIN_SETUP_OUTPUT_TOKENS,MAX_SETUP_OUTPUT_TOKENS,normalizeAnalysisOutputTokens,MAX_ANALYSIS_OUTPUT_TOKENS} from './setup-options.mjs';
import {buildProfileSetupInput} from './profile-setup-input.mjs';
import {MAIN_TARGET,npcCanon,discoverNpcProfilesDetailed,mergeNpcCandidates,makeNpcReviewBatches,buildNpcReviewPrompt,parseNpcAiSuggestions,NPC_AI_SYSTEM,namedTarget,sharedEvent,combineNpcRecords} from './npc-tracking.mjs';
import {getRequestHeaders,saveSettingsDebounced} from '/script.js';
import {extension_settings} from '/scripts/extensions.js';
import {ensureSharedAnalysisSettings,setSharedAnalysisSetting} from './global-analysis-settings.mjs';
import {mountExtensionLaunchers} from './menu-launcher.mjs';
import {BUNDLED_WORLDINFO_DRUG_CATALOG} from './worldinfo-drug-catalog.mjs';
import {preferenceLocalizationSystem,localizationItems,localizationPrompt,parseLocalizationOutput} from './preference-localization.mjs';
import {POSTPROCESS_SCOPES,DEFAULT_POSTPROCESS,normalizedPostprocessSettings,displayCacheText,collectDisplayCandidates,choosePostprocessCandidates,postprocessKey,ruleDisplayText,batchPostprocess,postprocessPrompt,parsePostprocessReply,displayPostprocessSystem} from './display-postprocess.mjs';
import {FILTER_ALL,normalizeFilter,filterPeople,orderPeople,presenceOf,sceneOrder,windowsFor,relationshipRows} from './multi-npc-view.mjs';
import {sceneHasDetails,hasUsableScene,hasSceneHistory} from './scene-visibility.mjs';
import {openingMenstruationEvidence} from './menstruation-evidence.mjs';
import {RESETTABLE_FIELDS,resetProfileChoices} from './profile-reset.mjs';
import {resolveInitialLanguage,setLanguage,language as uiLanguage,translateHtml,translateText,LANGUAGE_SETTINGS_KEY} from './i18n.mjs';
import './i18n-zh.mjs';
import {outputLanguage,hasUserLabelScript} from './output-language.mjs';
const STORAGE='abo_pixel_tracker_independent_v1';
const PROMPT='ABO_PIXEL_TRACKER_CONTINUITY_V1';
const S=()=>SillyTavern.getContext();
let active=false, working=false, state=null, status='준비됨',panelOpen=false, tab='status', lastKey='';
let timeSyncPreview=null,historyStatePreview=null,historyScanCancelled=false;
let postprocessBusy=false,postprocessCancel=false,postprocessPending=false;
const autoPostprocessFailures=new Set();
let sessionApiKey=''; // Never serialized or persisted. Cleared on page reload.
// Stage 3b view state (per page, not saved): person filter and which summary rows are open.
let personFilter='all',personFilterChat='',openKeys=new Set(),closedKeys=new Set();
let npcCandidates=[], npcScanChatId='', npcSearch='', npcReviewEntries=[], npcScanStats=null, npcPreviewId='', npcAiBatchOffset=0;
const html=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const el=(id)=>document.getElementById(id);
const fmt=(n)=>Number.isFinite(n)?Math.round(n*10)/10:0;
function log(...v){console.log('[그날의 사정]',...v);}
function displayAlertKo(message,hideTruth=false){
 const raw=String(message??'');
 const confirmed=raw.match(/^(.+): internally confirmed conception \(character awareness remains separate\)$/);
 if(confirmed)return hideTruth?'':`${confirmed[1]}: 임신 판정 내부 확정 (인물의 인지 상태와 별개)`;
 const reason=raw.match(/^Exposure not rolled: (.+)$/);
 if(reason){
  const reasons={
   pregnancy_disabled:'임신 기능 비활성',
   gate_failed:'필수 성립 조건 불충족',
   already_pregnant:'이미 임신 상태',
   ovulation_suppressed:'배란 억제',
   outside_fertile_window:'가임 기간 밖 (임신 확률 0%)',
   ovulation_unknown:'배란 시점 미확정',
   non_reproductive_route:'구강·체외 사정'
  };
  return `임신 판정 없음 · ${reasons[reason[1]]||reason[1]}`;
 }
 return raw;
}
function eventHiddenByPrivacy(kind,config){return config?.hideTruth===true&&['exposure','pregnancy_reveal','pregnancy_end','delivery'].includes(kind);}
// Registered/rostered NPC person IDs show the person's name instead of the raw ID.
function personLabel(id){return id==='char'||id==='user'?personRoleLabel(id):state?.people?.[id]?.name||personRoleLabel(id);}
function personTag(id){return id==='char'?'CHAR':id==='user'?'USER':'NPC';}
function eventSummaryKo(e){
 const person=personLabel(e.person);
 const kind=e.kind==='vital_observation'?'신체·페로몬 상태 변화':localizedText('events','shared','kind',String(e.kind||''),eventKindLabel(e.kind));
 if(e.kind==='time_advance'&&Number.isFinite(e.hours))return `${kind} · ${fmt(e.hours)}시간`;
 return e.person?`${person} · ${kind}`:kind;
}

// Display-only reference compiled from the World Info included in this release.
// No separate browser request to extension .json assets is needed.
function worldInfoDrugReferenceHtml(){
  const catalog=BUNDLED_WORLDINFO_DRUG_CATALOG;
  const headline=`동봉된 월드 인포 약물 종류 · ${catalog.count}종`;
  const groups=catalog.groups.map(group=>`<div class="abop-drug-group"><h4>${html(group.name)} <small>${html(group.source)}${group.disabled?' · 항목 비활성':''}</small></h4>${group.items.map(item=>`<div class="abop-drug-line"><b>${html(item.title)}</b><p>${html(item.description)}</p></div>`).join('')}</div>`).join('');
  return `<details class="abop-drug-reference"><summary>${headline}</summary>${groups||'<p class="abop-muted">약물 분류를 찾을 수 없습니다.</p>'}</details>`;
}

function sharedAnalysisSettings(){
 const legacy=meta(false)?.config||{};
 const {shared,created}=ensureSharedAnalysisSettings(extension_settings,legacy,DEFAULT_CONFIG);
 if(created)saveSettingsDebounced();
 return shared;
}
function analysisConfig(){return {...(meta(false)?.config||DEFAULT_CONFIG),...sharedAnalysisSettings()};}
function saveSharedAnalysisSetting(key,value){
 setSharedAnalysisSetting(extension_settings,key,value,meta(false)?.config||{},DEFAULT_CONFIG);
 saveSettingsDebounced();
}
function connectionValue(config){return String(config?.analysisConnection||'');} // empty = current connection
function supportedProfiles(){
 try{return ConnectionManagerRequestService.getSupportedProfiles()||[];}
 catch(e){console.debug('[그날의 사정] profile listing unavailable',readableProfileError(e));return [];}
}
function connectionOptions(config){
 const current=connectionValue(config), profiles=supportedProfiles();
 let htmlOptions='<option value="" '+(!current?'selected':'')+'>현재 연결 사용 (기본)</option>';
 for(const p of [...profiles].sort((a,b)=>String(a.name).localeCompare(String(b.name)))){
  const v=`profile:${p.id}`;
  htmlOptions+=`<option value="${html(v)}" ${current===v?'selected':''}>저장됨 · ${html(p.name||p.id)} (${html(p.model||p.api||'')})</option>`;
 }
 if(current.startsWith('profile:')&&!profiles.some(p=>`profile:${p.id}`===current))htmlOptions+=`<option value="${html(current)}" selected>선택한 프로필을 찾을 수 없음</option>`;
 htmlOptions+=`<option value="custom" ${current==='custom'?'selected':''}>직접 API 연결 (OpenAI 호환)</option>`;
 return htmlOptions;
}
function postprocessConnectionOptions(current){
 let result=`<option value="same" ${current==='same'?'selected':''}>분석 연결 그대로 사용</option><option value="current" ${current==='current'?'selected':''}>현재 SillyTavern 연결</option>`;
 for(const p of [...supportedProfiles()].sort((a,b)=>String(a.name).localeCompare(String(b.name)))){
  const id=`profile:${p.id}`;
  result+=`<option value="${html(id)}" ${current===id?'selected':''}>별도 프로필 · ${html(p.name||p.id)}</option>`;
 }
 if(current.startsWith('profile:')&&!supportedProfiles().some(p=>`profile:${p.id}`===current))result+=`<option value="${html(current)}" selected>선택한 후처리 프로필을 찾을 수 없음</option>`;
 return result;
}
function directEndpoint(raw){
 const url=new URL(String(raw).trim());
 if(!['https:','http:'].includes(url.protocol))throw new Error('http(s) API 주소만 사용 가능합니다');
 if(url.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&url.origin!==location.origin)throw new Error('API 키 보호를 위해 원격 서버는 HTTPS를 사용하세요');
 const path=url.pathname.replace(/\/+$/,'');
 url.pathname=/\/chat\/completions$/.test(path)?path:`${path||''}/chat/completions`;
 return url.toString();
}
// Per-message analysis uses the larger of the built-in default and the user's configured floor (reasoning models need headroom).
function analysisTokens(base){return Math.max(base,normalizeAnalysisOutputTokens(sharedAnalysisSettings().analysisMaxTokens));}
async function analysisRequest(systemPrompt,prompt,maxTokens=2200,connectionOverride=null){
 const config=analysisConfig(), chosen=connectionOverride===null?connectionValue(config):connectionOverride;
 if(!chosen){
  if(typeof S().generateRaw!=='function')throw new Error('현재 SillyTavern 연결의 generateRaw가 없습니다');
  const raw=extractedText(await S().generateRaw({systemPrompt,prompt,responseLength:maxTokens}));
  // An empty answer must surface as an error: otherwise the message is stored as analyzed with zero events.
  if(!raw.trim())throw new Error('현재 연결에서 빈 텍스트 응답을 반환했습니다. 모델 출력 한도(추론 모델은 사고 토큰 포함)를 확인하세요.');
  return raw;
 }
 if(chosen.startsWith('profile:')){
  const id=chosen.slice(8);
  if(!supportedProfiles().some(p=>p.id===id))throw new Error('선택한 저장 연결 프로필이 없거나 지원되지 않습니다');
  return await requestUsingProfile(ConnectionManagerRequestService,id,systemPrompt,prompt,maxTokens);
 }
 if(chosen==='custom'){
  if(!config.customApiUrl||!config.customModel)throw new Error('직접 API 주소와 모델명을 입력하세요');
  const endpoint=directEndpoint(config.customApiUrl);
  const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',...(sessionApiKey?{'Authorization':`Bearer ${sessionApiKey}`}:{})},body:JSON.stringify({model:config.customModel,stream:false,temperature:0.1,max_tokens:maxTokens,messages:[{role:'system',content:systemPrompt},{role:'user',content:prompt}]})});
  if(!r.ok)throw new Error(`직접 API 오류 HTTP ${r.status} (브라우저 CORS 정책/모델 설정 확인)`);
  const j=await r.json();
  const content=extractedText(j);
  if(typeof content!=='string'||!content.trim())throw new Error('직접 API에서 텍스트 응답이 없습니다');
  return content;
 }
 throw new Error('알 수 없는 분석 연결 설정입니다');
}
function postprocessSettings(){
 const shared=sharedAnalysisSettings();
 return normalizedPostprocessSettings({mode:shared.postprocessMode,connection:shared.postprocessConnection,scopes:shared.postprocessScopes});
}
function localizedText(scope,role,field,source,fallback){
 const m=meta(false),opt=postprocessSettings();
 if(opt.mode==='none'||!opt.scopes.includes(scope))return fallback;
 const ruled=ruleDisplayText(scope,field,source,fallback);
 if(opt.mode==='rules')return ruled;
 return displayCacheText(m?.displayPostprocessCache,scope,role,field,source,ruled);
}
/* Display-name translations per output language. ko keeps the original field so existing data is untouched. */
function prefTranslations(m,lang=outputLanguage()){return (lang==='ko'?m?.preferenceTranslations:m?.preferenceTranslationsByLang?.[lang])||{};}
function setPrefTranslations(m,value,lang=outputLanguage()){
 if(lang==='ko'){m.preferenceTranslations=value;return;}
 m.preferenceTranslationsByLang={...(m.preferenceTranslationsByLang||{}),[lang]:value};
}
function localizedPreference(pref,m,role){
 const base=preferenceDisplayLabel(pref,prefTranslations(m));
 if(['custom','user_added_setup'].includes(pref?.source))return base;
 return localizedText('preference',role,`preference:${pref.id}`,pref.label||pref.id,base);
}
function localizedScene(scope,role,field,raw){
 return localizedText(scope,role,field,raw,sceneDisplayLabel(raw));
}
function localizedSceneSummary(scene,role){
 if(!scene||typeof scene!=='object')return '기록 없음';
 const pieces=['posture','contact','vocal','speech'].filter(k=>scene[k]).map(k=>localizedScene('history',role,k,scene[k]));
 for(const play of (Array.isArray(scene.play)?scene.play:[]))pieces.push(localizedScene('history',role,'play',play));
 return [...new Set(pieces.filter(Boolean))].join(' · ')||'세부 내용 없음';
}
function postprocessMatches(m,origin){
 return S()?.chatId===origin.chatId&&meta(false)===m&&m.userPersonaIdentity===origin.persona&&trackKey(m)===origin.target;
}
async function runDisplayPostprocess({automatic=false}={}){
 if(postprocessBusy){if(automatic)postprocessPending=true;return;}
 if(working||!state)return;
 const m=meta(false);if(!m)return;
 const settings=postprocessSettings();
 if(['none','rules'].includes(settings.mode)){
  if(!automatic)setStatus('현재 모드에서는 AI 후처리가 비활성화되어 있습니다. 설정에서 자동 또는 AI 윤문을 선택하세요.');
  return;
 }
 const lang=outputLanguage();
 const list=choosePostprocessCandidates(state,m.displayPostprocessCache||{},prefTranslations(m,lang),settings,{lang})
  .filter(x=>!(x.scope==='events'&&eventHiddenByPrivacy(x.source,m.config)))
  .filter(x=>!automatic||!autoPostprocessFailures.has(`${S().chatId}:${x.scope}:${x.role}:${x.field}:${x.source}`));
 // The explicit button uses consecutive batches; auto-mode only considers the latest state.
 if(!list.length){if(!automatic)setStatus('한국어로 정리할 새 항목이 없습니다.');return;}
 if(!automatic&&!uiConfirm(`현재 표시에서 한국어 후처리가 필요한 ${list.length}개 항목을 AI로 정리할까요? 추가 API 호출과 비용이 발생할 수 있습니다. 원본 기록은 변경되지 않습니다.`))return;
 const origin={chatId:S().chatId,persona:m.userPersonaIdentity,target:trackKey(m)};
 const connection=settings.connection==='same'?null:settings.connection==='current'?'':settings.connection;
 const batches=batchPostprocess(list);
 postprocessBusy=true;postprocessCancel=false;
 if(!automatic){setStatus(`한국어 후처리 0/${list.length}개`);render();}
 let changed=0,failed=0,processed=0;
 try{
  for(const chunk of batches){
   if(postprocessCancel)break;
   if(!postprocessMatches(m,origin))throw new Error('채팅·페르소나·NPC가 변경되어 후처리 중단');
   try{
    const raw=await analysisRequest(displayPostprocessSystem(lang),postprocessPrompt(chunk,lang),Math.min(3200,Math.max(800,chunk.length*175)),connection);
    if(!postprocessMatches(m,origin))throw new Error('채팅·페르소나·NPC 변경');
    const translated=parsePostprocessReply(raw,chunk,lang);
    if(Object.keys(translated).length){
     const previous=m.displayPostprocessCache||{};
     m.displayPostprocessCache=Object.fromEntries(Object.entries({...previous,...translated}).slice(-1500));
     if(!await persist()){m.displayPostprocessCache=previous;throw new Error('표시 캐시 저장 실패');}
     changed+=Object.keys(translated).length;
    }
    failed+=chunk.length-Object.keys(translated).length;
    if(automatic)for(const entry of chunk)if(!Object.hasOwn(translated,postprocessKey(entry)))autoPostprocessFailures.add(`${origin.chatId}:${entry.scope}:${entry.role}:${entry.field}:${entry.source}`);
   }catch(err){
    if(!postprocessMatches(m,origin))throw err;
    console.warn('[그날의 사정] Korean postprocessing skipped batch',err);
    failed+=chunk.length;
    if(automatic)for(const entry of chunk)autoPostprocessFailures.add(`${origin.chatId}:${entry.scope}:${entry.role}:${entry.field}:${entry.source}`);
   }
   processed+=chunk.length;
   if(!automatic)setStatus(`한국어 후처리 ${processed}/${list.length}개 · 적용 ${changed} · 미처리 ${failed}`);
  }
  if(!automatic)setStatus(`${postprocessCancel?'후처리 중단':'후처리 완료'} · 한국어 ${changed}개 · 미처리 ${failed}개 (원본 보존)`);
  else if(failed){console.warn('[그날의 사정] postprocessing skipped',failed,'items');setStatus(`분석 완료 · 한국어 표시 ${failed}개 미처리 (원본 유지)`);}
 }catch(err){if(!automatic)setStatus(`한국어 후처리 중단: ${err.message}`);}
 finally{postprocessBusy=false;postprocessCancel=false;if(postprocessMatches(m,origin))refresh();if(postprocessPending){postprocessPending=false;void runDisplayPostprocess({automatic:true});}}
}
function meta(create=true){
 const c=S(); if(!c?.chatId||!c.chatMetadata)return null;
 if(!c.chatMetadata[STORAGE]&&create){
  const seed=(globalThis.crypto?.randomUUID?.()||`${Date.now()}:${Math.random()}`).replace(/-/g,'');
  const canon=readCanon();
  c.chatMetadata[STORAGE]={schema:VERSION,seed,config:structuredClone(DEFAULT_CONFIG),canon,ledger:{},overrides:{char:{},user:{}},profileInitialized:false,initialProposal:null,userPersonaIdentity:personaIdentity(canon.user),personaProfiles:{}};
  c.saveMetadata?.();
 }
 return c.chatMetadata[STORAGE]||null;
}
function npcTracking(m){
 if(!m.npcTracking)m.npcTracking={mode:'single',activeId:MAIN_TARGET,targets:{},ledgers:{},pending:{}};
 return m.npcTracking;
}
// In v2 simultaneous tracking, activeId is only the initial-setup target; the tracked
// people are the roster. Async results are checked against trackKey(), not activeId.
function selectedNpcId(m){const t=npcTracking(m);return t.mode==='multi'?t.activeId:MAIN_TARGET;}
function multiV2(m){return !!m&&isMultiV2(npcTracking(m));}
// Ledger that replay() actually reads in the current mode.
function clockLedger(m){return multiV2(m)?(npcTracking(m).multiLedger??={}):(m.ledger??={});}
function trackKey(m){return trackingKey(npcTracking(m),selectedNpcId(m));}
// Engine view (replay/injection). Single and v1 modes: identical to effectiveCanon/Overrides.
function engineCanon(m){if(!multiV2(m))return effectiveCanon(m);const t=npcTracking(m);return buildMultiCanon(m.canon.user,t.targets,t.roster);}
function engineOverrides(m){if(!multiV2(m))return effectiveOverrides(m);const t=npcTracking(m);return buildMultiOverrides(m.overrides.user,t.targets,t.roster);}
function canonFor(m,id){const c=engineCanon(m);return c?.[id]||c?.npcs?.[id]||null;}
// Roles accepted from panel buttons: char/user, or user + rostered npc:ID in v2.
function trackedRole(m,role){return multiV2(m)?isTrackedPerson(npcTracking(m),role):['char','user'].includes(role);}
function selectedNpc(m){const id=selectedNpcId(m);return id===MAIN_TARGET?null:npcTracking(m).targets[id]||null;}
function effectiveCanon(m){const t=selectedNpc(m);return t?{char:npcCanon(t),user:m.canon.user}:m.canon;}
function effectiveOverrides(m){const t=selectedNpc(m);return t?{char:t.overrides||{},user:m.overrides.user||{}}:m.overrides;}
function currentRoleOverrides(m,role){if(multiV2(m)&&/^npc:/.test(String(role))){const t=npcTracking(m),id=targetIdForPerson(role,t.targets);if(id)return t.targets[id].overrides??={};}if(role==='char'){const t=selectedNpc(m);if(t)return t.overrides??={};}m.overrides[role]??={};return m.overrides[role];}
function currentCharLedger(m){const t=selectedNpc(m);return t?(npcTracking(m).ledgers[t.id]??={}):m.ledger;}
function clearProposalOnTargetChange(m,nextId){
 const t=npcTracking(m),current=selectedNpcId(m);
 if(m.initialProposal)t.pending[current]=m.initialProposal;
 t.activeId=nextId;
 m.initialProposal=t.pending[nextId]||null;
}
function currentNpcReady(m){if(multiV2(m))return rosterPersonIds(npcTracking(m)).length>0;return npcTracking(m).mode!=='multi'||!!selectedNpc(m);}
async function readWorldBook(name){
 const res=await fetch('/api/worldinfo/get',{method:'POST',headers:getRequestHeaders(),body:JSON.stringify({name}),cache:'no-cache'});
 if(!res.ok)throw new Error(`${name}: HTTP ${res.status}`);
 return res.json();
}
async function scanNpcSources(){
 const c=S(),m=meta(),chatId=c.chatId;
 if(!m||working)return;
 working=true;setStatus('현재 캐릭터·채팅 월드 인포에서 NPC 검색 중…');render();
 try{
  const ch=c.characters?.[c.characterId]||c.characters?.[c.this_chid]||{};
  const data=ch.data||{},sources=[];
  for(const [label,book] of [['캐릭터 내장 월드 인포',data.character_book||ch.character_book],['현재 채팅 내장 월드 인포',c.chatMetadata?.character_book]]){
   if(book)sources.push({name:label,data:book});
  }
  const nameSources=[c.chatMetadata?.world_info,data.extensions?.world,ch.extensions?.world,data.extensions?.worlds,ch.extensions?.worlds];
  const names=nameSources.flat(Infinity).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim());
  let failed=[];
  for(const name of [...new Set(names)]){
   try{sources.push({name,data:await readWorldBook(name)});}catch(e){failed.push(`${name}: ${e.message}`);}
  }
  if(S().chatId!==chatId)return setStatus('채팅이 바뀌어 NPC 검색 결과를 폐기했습니다');
  const result=discoverNpcProfilesDetailed(sources);
  npcCandidates=result.profiles;npcReviewEntries=result.reviewEntries;npcScanStats=result.stats;npcScanChatId=chatId;npcSearch='';npcPreviewId='';npcAiBatchOffset=0;
  setStatus(!sources.length?'연결된 캐릭터북 또는 읽을 수 있는 월드 인포가 없습니다':`1차 NPC 후보 ${npcCandidates.length}명 · AI 보조 탐색 대상 ${npcReviewEntries.length}개 항목${failed.length?` · 읽지 못한 월드 인포 ${failed.length}개`:''}`);
  if(failed.length)console.warn('[그날의 사정] NPC book read warnings:',failed);
 }catch(e){console.error('[그날의 사정] NPC discovery failed',e);setStatus(`NPC 검색 실패: ${e.message}`);}finally{working=false;render();}
}
/** Stage 2 never runs automatically: using the current analysis model may incur fees. */
async function scanNpcWithAI(){
 const c=S(),chatId=c.chatId,m=meta();
 if(!m||working)return;
 if(npcScanChatId!==chatId)return setStatus('먼저 1차 월드 인포 검색을 실행해 주세요');
 if(!npcReviewEntries.length)return setStatus('추가 AI 보조 탐색 대상이 없습니다');
 const plan=makeNpcReviewBatches(npcReviewEntries,Number.MAX_SAFE_INTEGER);
 const start=npcAiBatchOffset;
 const currentBatches=plan.batches.slice(start,start+8);
 if(!currentBatches.length)return setStatus(start?'AI 보조 탐색을 모두 마쳤습니다':'AI가 분석할 유효한 월드 인포 항목이 없습니다');
 working=true;let added=0,rejected=0,errors=0,completed=0;
 try{
  for(let i=0;i<currentBatches.length;i++){
   if(S().chatId!==chatId){setStatus('채팅이 바뀌어 AI 보조 탐색을 중단했습니다');return;}
   const batch=currentBatches[i];
   setStatus(`AI 보조 NPC 탐색 ${start+i+1}/${plan.totalBatches} · 추가 API 비용 발생 가능`);render();
   try{
    const answer=await analysisRequest(NPC_AI_SYSTEM,buildNpcReviewPrompt(batch),analysisTokens(2400));
    if(S().chatId!==chatId){setStatus('채팅이 바뀌어 AI 보조 탐색 결과를 폐기했습니다');return;}
    const result=parseNpcAiSuggestions(answer,batch,npcCandidates);
    added+=result.profiles.length-npcCandidates.length;
    rejected+=result.rejected;
    npcCandidates=result.profiles;completed++;
   }catch(e){errors++;console.warn('[그날의 사정] NPC AI 보조 탐색 항목 오류:',readableProfileError(e));}
  }
  if(npcScanChatId===chatId){
   npcAiBatchOffset=start+currentBatches.length;
   const more=npcAiBatchOffset<plan.totalBatches?` · 남은 ${plan.totalBatches-npcAiBatchOffset}묶음 (버튼을 다시 누르면 계속)`:'';
   setStatus(`NPC 총 ${npcCandidates.length}명 (AI 추가 ${added}명) · 검사 ${completed}/${currentBatches.length}묶음 · 근거 미확인 제외 ${rejected}건${errors?` · 오류 ${errors}묶음`:''}${more}`);
  }
 }finally{working=false;render();}
}
async function switchNpc(targetId){
 const m=meta(),t=npcTracking(m);if(working)return setStatus('분석 완료 후 추적 대상을 변경하세요');
 if(targetId!==MAIN_TARGET&&!t.targets[targetId])return setStatus('NPC를 찾을 수 없습니다. 다시 검색해 주세요');
 clearProposalOnTargetChange(m,targetId);t.mode=targetId===MAIN_TARGET?'single':'multi';
 await persist();refresh();setStatus(targetId===MAIN_TARGET?'단일 캐릭터 추적으로 전환 완료':`CHAR 추적 대상: ${t.targets[targetId].name}`);
}
async function addRosterTarget(m,id){
 const t=npcTracking(m);
 if(working)return setStatus('진행 중인 분석이 끝난 뒤 변경하세요');
 try{t.roster=addToRoster(t.roster,id,t.targets);}catch(err){await persist();refresh();return setStatus(`${err.message} (NPC 정보는 저장됨)`);}
 if(!t.targets[t.activeId])clearProposalOnTargetChange(m,id);
 await persist();refresh();setStatus(`동시 추적 명단에 추가: ${t.targets[id].name} · ${rosterPersonIds(t).length}/${ROSTER_LIMIT}명`);
}
function renderNpcTarget(){
 const m=meta(false);if(!m)return '';
 const t=npcTracking(m),active=selectedNpc(m),candidateOptions=npcCandidates.filter(x=>npcSearch&&!(x.name.toLowerCase().includes(npcSearch.toLowerCase())||(x.sources||[x.source]).some(source=>source.toLowerCase().includes(npcSearch.toLowerCase())))?false:true);
 const registered=Object.values(t.targets).sort((a,b)=>Number(b.id===active?.id)-Number(a.id===active?.id));
 // Prefer the active saved record if older versions saved the same NPC twice.
 // Preserve existing saved target IDs; collapse duplicate discovery hits only in the selector.
 const options=mergeNpcCandidates(registered,candidateOptions);
 const preview=options.find(x=>x.id===npcPreviewId)||null;
 const v2=isMultiV2(t),roster=(t.roster||[]).filter(id=>t.targets[id]);
 const current=v2?`<div class="abop-roster"><p class="abop-muted">동시 추적 명단 <b>${roster.length}/${ROSTER_LIMIT}명</b> · USER와의 관계만 추적합니다. 장면에 나온 인물은 분석 모델이 응답마다 확인합니다.</p>
 ${roster.map(id=>{const n=t.targets[id];return `<div class="abop-line abop-roster-row"><b>${html(n.name)}</b> <small>${html(n.source||'직접 추가')}${t.activeId===id?' · 초기 설정 대상':''}</small><span class="abop-actions"><button type="button" data-action="setupTarget" data-target="${html(id)}" ${t.activeId===id?'disabled':''}>초기 설정</button><button type="button" data-action="rosterRemove" data-target="${html(id)}">명단에서 빼기</button></span></div>`;}).join('')||'<p class="abop-muted">명단이 비어 있습니다. 아래에서 NPC를 찾아 추가하세요.</p>'}</div>`
  :`<p class="abop-muted">현재 대상: <b>${html(active?.name||'선택되지 않음')}</b> ${active?`· ${html(active.source||'')}`:''}</p>`;
 const upgrade=t.mode==='multi'&&!v2?`<div class="abop-npc-upgrade"><p><b>여러 NPC 동시 추적 (최대 ${ROSTER_LIMIT}명)</b></p><p class="abop-muted">누르기 전까지는 지금처럼 1명만 추적합니다. 전환하면 NPC별로 따로 쌓인 기록을 하나로 합치고(원래 기록은 백업으로 보존), 응답마다 등장 인물을 한 번에 분석합니다.</p><button type="button" data-action="upgradeMulti" ${working?'disabled':''}>동시 추적으로 전환</button></div>`:'';
 return `<section class="abop-frame abop-npc"><header>◇ ${v2?'NPC · 동시 추적':'CHAR · 추적 대상'} <small>USER 페르소나는 유지</small></header>
 <p class="abop-muted">다인·세계관 봇에서는 {{char}}가 서술자일 수 있습니다. NPC를 직접 지정하면 해당 인물의 설정과 사건만 CHAR로 관리합니다.</p>
 <div class="abop-actions"><button type="button" data-action="singleNpc" ${t.mode==='single'?'disabled':''}>일반 캐릭터</button><button type="button" data-action="multiNpc" ${t.mode==='multi'?'disabled':''}>다인 봇</button></div>
 ${upgrade}${t.mode==='multi'?`<div class="abop-npc-controls">${current}
 <div class="abop-actions"><button type="button" data-action="scanNPCs" ${working?'disabled':''}>1차 · NPC 찾기</button><button type="button" data-action="scanNPCsAI" ${working||npcScanChatId!==S().chatId||!npcReviewEntries.length?'disabled':''}>2차 · AI 보조 탐색</button></div>
 <p class="abop-muted">${npcScanChatId===S().chatId?`NPC 후보 ${npcCandidates.length}명 · 검토 가능 항목 ${npcReviewEntries.length}개 / 전체 ${npcScanStats?.entryCount||0}개`:'검색 전'} · AI 보조 탐색은 수동 실행이며 추가 API 비용이 발생할 수 있습니다. AI 후보는 원문 근거를 확인한 후 선택하세요.</p>
 <label class="abop-fieldlabel">이름 검색<input type="search" id="abop-npc-search" data-npc-search value="${html(npcSearch)}" placeholder="이름 또는 월드 인포 이름" /></label>
 <label class="abop-fieldlabel">검색/저장된 인물<select id="abop-npc-select"><option value="">NPC 선택…</option>${options.map(x=>`<option value="${html(x.id)}" ${(npcPreviewId||active?.id)===x.id?'selected':''}>${html(x.name)} · ${html(x.source||'직접 추가')}${x.sources?.length>1?` (+${x.sources.length-1}개 출처)`:''}${t.targets[x.id]?' · 저장됨':x.needsReview?' · AI 후보(확인 필요)':''}</option>`).join('')}</select></label>
 ${preview?`<details class="abop-advanced"><summary>선택한 후보 정보 확인${preview.needsReview?' · AI 보조 후보':''}</summary><p class="abop-muted">원본: ${html((preview.sources?.length?preview.sources:[preview.source]).join(' / '))} · 선택하기 전 내용 확인 가능</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:240px;overflow-y:auto">${html(String(preview.card||'').slice(0,2200))}</pre></details>`:''}
 <div class="abop-actions"><button type="button" class="abop-primary" data-action="selectNpc">${v2?'명단에 추가':'이 NPC 추적'}</button></div>
 <details data-open-key="npcAdd"${openAttr('npcAdd')}><summary>＋ NPC 직접 추가</summary><label class="abop-fieldlabel">이름<input id="abop-npc-name" maxlength="100" placeholder="캐릭터 이름" /></label>
 <label class="abop-fieldlabel">다른 이름·호칭 (쉼표로 구분)<input id="abop-npc-aliases" placeholder="영문명, 별명" /></label>
 <label class="abop-fieldlabel">프로필 설명 (선택)<textarea id="abop-npc-description" rows="6" placeholder="월드 인포에 없거나 직접 수정하고 싶은 설정을 입력하세요"></textarea></label>
 <button type="button" data-action="addNpc">${v2?'NPC 추가하고 명단에 넣기':'NPC 추가하고 추적'}</button></details></div>`:''}
 <p class="abop-muted">현재 채팅의 메타데이터에 NPC별 설정·분석 기록을 저장합니다. 월드 인포 원본은 수정하지 않습니다. ${v2?`명단의 NPC ${ROSTER_LIMIT}명까지 USER와의 임신·각인 사건을 함께 계산합니다. NPC끼리의 관계는 기록하지 않습니다.`:'한 번에 선택한 NPC 1명만 추적하며, 여러 상대의 임신·관계 사건을 합산하는 기능은 아직 지원하지 않습니다.'}</p></section>`;
}
async function persist(){try{if(typeof S().saveMetadata!=='function')throw new Error('SillyTavern 메타데이터 저장 기능이 없습니다');await S().saveMetadata();return true;}catch(e){console.warn('[그날의 사정] Metadata saving failed',e);setStatus('저장 실패: 개발자 콘솔 확인');return false;}}
function readCanon(){
 const c=S(), character=c.characters?.[c.characterId]||c.characters?.[c.this_chid]||{};
 const cd=character.data||{};
 const card=[cd.description||character.description,cd.personality||character.personality,cd.scenario||character.scenario].filter(Boolean).join('\n');
 const user=readCurrentPersona(c,user_avatar,inferExplicit);
 const a=inferExplicit(card);
 return {char:{...a,name:character.name||cd.name||c.name2||'CHAR',card:card.slice(0,7000)},user};
}
/** SillyTavern can auto-switch the active persona AFTER CHAT_CHANGED. Refresh
 * canon from the live persona source, not only from chat metadata creation. */
function syncCanon(){
 const m=meta(false);if(!m)return false;
 const live=readCanon();
 const previousChar=m.canon.char||{};
 const result=syncPersonaProfile(m,live.user);
 // Edited character cards are also refreshed; manual overrides remain authoritative.
 const charUpdated=previousChar.name!==live.char.name||previousChar.card!==live.char.card;
 if(charUpdated){
  const prefs=m.canon.char.preferences;
  m.canon.char={...live.char,...(prefs?{preferences:prefs}:{})};
  m.initialProposal=null;
 }
 if(result.changed){
  setStatus(`USER 페르소나 동기화: ${live.user.name}`);
  log('Active persona changed:',live.user.name);
 }
 if(result.updated || charUpdated){
  void persist();
 }
 return result.changed;
}
function setStatus(s){status=redactErrorSecrets(s);const node=el('abop-statusline');if(node)node.textContent=translateText(status);}
function uiConfirm(message){return window.confirm(translateText(message));}
function uiPrompt(message,value){return window.prompt(translateText(message),value);}
function branchState(){
 const m=meta(false);if(!m)return null;
 const chat=S().chat||[];
 if(multiV2(m)){
  // v2: narrator excluded, rostered NPCs + USER from the unified ledger.
  const tr=npcTracking(m);
  return replay(m.seed,engineCanon(m),m.config||DEFAULT_CONFIG,multiRecords(chat,tr.multiLedger||{},tr.roster,m.userPersonaIdentity),engineOverrides(m));
 }
 const t=selectedNpc(m);
 const rows=t?combineNpcRecords(chat,m.ledger||{},currentCharLedger(m),m.userPersonaIdentity):filterRowsByPersona(sortedRecords(chat,m.ledger||{}),m.userPersonaIdentity);
 const canon=effectiveCanon(m);
 // Only the opening message is eligible; later roleplay does not silently reset a period.
 const opening=chat.find(message=>message&&!message.is_user&&!message.is_system&&String(message.mes||'').trim());
 if(opening&&openingMenstruationEvidence(opening.mes)&&!openingMenstruationEvidence(canon.char?.card)){
  canon.char={...canon.char,openingMenstruationText:String(opening.mes).slice(0,6000)};
 }
 return replay(m.seed,canon,m.config||DEFAULT_CONFIG,rows,effectiveOverrides(m));
}
function updatePrompt(){
 try{
  const c=S();if(typeof c.setExtensionPrompt!=='function')return;
  const m=meta(false);
  const v2=multiV2(m),t=v2?npcTracking(m):null;
  // v2: NPCs outside the latest analyzed scene get one continuity line (null = unknown → everyone in full).
  const focus=v2?scenePresence(c.chat||[],t.multiLedger||{},t.roster,m.userPersonaIdentity):null;
  const body=state&&m?.config?.enabled&&m?.config?.injectState&&currentNpcReady(m)?formatPrompt(state,false,{focus}):'';
  c.setExtensionPrompt(PROMPT,body,0,0,false,0);
 }catch(e){console.warn('[그날의 사정] prompt injection unavailable',e);}
}
// Records are keyed by message number + text. When an earlier message is deleted, later
// records are moved to the new number of the same text instead of dropping out of the state.
function realignLedgers(){
 const m=meta(false);if(!m)return;
 const chat=S().chat||[],t=m.npcTracking;
 const moved=[m.ledger,t?.multiLedger,...Object.values(t?.ledgers||{})].reduce((n,ledger)=>n+realignLedger(chat,ledger),0);
 if(moved)void persist();
 knownKeys={chatId:S().chatId,keys:chat.map((x,i)=>x?uniqKey(x,i):'')};
}
// Editing a message changes its key. Move its records to the new key so a typo fix does not drop them.
let knownKeys={chatId:'',keys:[]};
function onEdited(id){
 const m=meta(false),i=Number(id),msg=S().chat?.[i];let kept=0;
 if(m&&msg&&knownKeys.chatId===S().chatId){
  const old=knownKeys.keys[i],next=uniqKey(msg,i),t=m.npcTracking;
  // Same number and swipe only: a different swipe is a different response, not an edit.
  if(old&&old!==next&&old.split(':')[1]===next.split(':')[1]){
   for(const ledger of [m.ledger,t?.multiLedger,...Object.values(t?.ledgers||{})]){
    if(!ledger?.[old]||ledger[next])continue;
    ledger[next]=ledger[old];delete ledger[old];kept+=(ledger[next].events||[]).filter(e=>e.kind!=='scene_unverified').length;
   }
   if(kept)void persist();
  }
 }
 onEvent();
 if(kept)setStatus(`편집한 메시지의 기록 ${kept}건을 유지했습니다. 내용이 달라졌으면 다시 분석하세요`);
}
function refresh(){meta();syncCanon();realignLedgers();state=branchState();updatePrompt();render();}
function eventIDFor(messageKey,i){return `${messageKey}/e${i}`;}
// Resolve the response that a chat message number belongs to: an assistant message is itself,
// a USER message maps to the response right after it (analysis records are keyed by the response).
function sourceAtIndex(n){
 const chat=S().chat||[];
 if(!Number.isInteger(n)||n<0||n>=chat.length)return null;
 for(let i=n;i<chat.length;i++){
  const m=chat[i];
  // Messages hidden from the prompt (/hide, context-trimming extensions) carry is_system=true but are still
  // ordinary roleplay turns, so an explicit pick may target them. Real system/narrator notes have extra.type.
  if(!m||m.is_user||!String(m.mes||'').trim()||(m.is_system&&m.extra?.type))continue;
  const pair=chat[i-1]?.is_user?chat[i-1]:null;
  return {m,i,key:uniqKey(m,i),userText:String(pair?.mes||''),assistantText:String(m.mes||'')};
 }return null;
}
// Returns {cancel:true} or {index:number|null}; blank = the latest response (previous behavior).
function askMessageIndex(){
 const raw=uiPrompt('이 사건이 일어난 메시지 번호(SillyTavern의 #번호)를 입력하세요.\n사용자 메시지 번호면 그 바로 다음 응답에 기록됩니다.\n비워 두면 가장 최근 응답에 기록합니다.','');
 if(raw===null)return {cancel:true};
 const text=String(raw).trim().replace(/^#/,'');
 if(!text)return {index:null};
 const n=Number(text);
 if(!Number.isInteger(n)||n<0){setStatus('메시지 번호는 0 이상의 정수로 입력하세요');return {cancel:true};}
 if(!sourceAtIndex(n)){setStatus(`#${n} 이후에 기록할 응답 메시지가 없습니다`);return {cancel:true};}
 return {index:n};
}
function sourceForCurrent(){
 const c=S(),chat=c.chat||[];
 for(let i=chat.length-1;i>=0;i--){
  const m=chat[i];if(!m||m.is_system||m.is_user||!String(m.mes||'').trim())continue;
  const pair=chat[i-1]?.is_user?chat[i-1]:null;
  return {m,i,key:uniqKey(m,i),userText:String(pair?.mes||''),assistantText:String(m.mes||'')};
 }return null;
}
async function analyzeLatest({force=false}={}){
 if(working)return;
 let analyzeSucceeded=false;
 const m=meta();syncCanon();const src=sourceForCurrent();if(!m||!src)return setStatus('분석할 CHAR 메시지가 없습니다');
 if(!m.config.enabled)return setStatus('확장이 비활성화됨');
 if(!force&&!m.config.autoAnalyze)return;
 if(!currentNpcReady(m))return setStatus(multiV2(m)?'먼저 동시 추적 명단에 NPC를 추가하세요':'먼저 CHAR 추적 NPC를 선택하세요');
 if(multiV2(m))return analyzeLatestMulti(m,src,force);
 const originTarget=selectedNpcId(m), ledger=currentCharLedger(m);
 if(ledger[src.key]?.analyzed&&ledger[src.key]?.personaId===m.userPersonaIdentity&&!force)return;
 const originChat=S().chatId, originKey=src.key, originPersona=m.userPersonaIdentity;
 const c=S();
 working=true;setStatus('별도 모델로 사건 분석 중…');render();
 try{
  const last=branchState();
  const ec=effectiveCanon(m);
  const prompt=buildAnalyzerUserPrompt({charName:ec.char.name,charAliases:ec.char.aliases||[],multiNpc:originTarget!==MAIN_TARGET,userName:ec.user.name,charCard:ec.char.card,userPersona:ec.user.card,userText:src.userText,assistantText:src.assistantText,existingState:last?{...bondStateSummary(last.bonds,m.config.asymmetricBond,id=>last.people[id]?.name||id),clockHours:last.clockHours,people:Object.fromEntries(Object.entries(last.people).map(([k,p])=>[k,{name:p.name,sex:p.sex,secondary:p.secondary,phase:p.cycle.phase,pregnancy:p.pregnancy.status}]))}:null});
  const reply=await analysisRequest(analyzerSystem(),prompt,analysisTokens(2200));
  syncCanon();
  if(S().chatId!==originChat||m.userPersonaIdentity!==originPersona||selectedNpcId(m)!==originTarget||!sourceForCurrent()||sourceForCurrent().key!==originKey){setStatus('채팅/페르소나/응답 변경으로 분석 결과 폐기');return;}
  const parseDiag=[];
  const events=parseModelOutput(reply,src.userText,src.assistantText,parseDiag).map((e,i)=>({...e,id:eventIDFor(originKey,i),sceneId:e.sceneId||originKey,...(e.kind==='bond'?{allowMultipleAtCreation:m.config.asymmetricBond===true}:{})}));
  // A newly analyzed CHAR response without a scene snapshot must not leave a stale
  // earlier posture/activity visible as the current scene.
  // Each analyzed speaker's scene snapshot must have fresh evidence. In particular,
  // a previous USER pose must not linger as the current scene when the new USER turn
  // contains no supported scene event.
  for(const role of ['char',...(src.userText.trim()?['user']:[])]){
   if(!events.some(e=>e.kind==='scene'&&e.person===role))events.push({
    id:eventIDFor(originKey,events.length),kind:'scene_unverified',person:role,
    sceneId:originKey
   });
  }
  const existing=ledger[originKey]||{};
  if(existing.personaId&&existing.personaId!==originPersona){setStatus('이 응답은 이전 USER 페르소나의 기록입니다. 새 응답에서 다시 분석하세요.');return;}
  if(originTarget===MAIN_TARGET){
   ledger[originKey]={analyzed:true,events:[...events,...(existing.manual||[])],manual:existing.manual||[],personaId:originPersona,at:Date.now()};
  }else{
   const charEvents=events.filter(e=>!sharedEvent(e)), userEvents=events.filter(sharedEvent);
   ledger[originKey]={analyzed:true,events:[...charEvents,...(existing.manual||[])],manual:existing.manual||[],personaId:originPersona,at:Date.now()};
   const common=m.ledger[originKey]||{};
   if(!common.personaId||common.personaId===originPersona){
    const oldEvents=common.events||[];
    const signature=e=>`${e.kind}|${e.person||''}|${e.evidence||''}|${e.hours||''}`;
    const seen=new Set(oldEvents.map(signature));
    const additional=userEvents.filter(e=>{const k=signature(e);if(seen.has(k))return false;seen.add(k);return true;});
    m.ledger[originKey]={...common,events:[...oldEvents,...additional],personaId:originPersona,at:Date.now()};
   }
  }
  if(!await persist())throw new Error('분석 결과 저장 실패');const heldBonds=parseDiag.filter(d=>d.kind==='bond');
  if(heldBonds.length)console.debug('[그날의 사정] 각인 후보 보류',heldBonds);
  setStatus(`분석 완료 · 확인된 사건 ${events.length}건${heldBonds.length?` · 각인 후보 ${heldBonds.length}건 보류(근거 불충분 — 실제 각인이면 '각인 / 각인 상실 기록'으로 직접 기록)`:''}`);refresh();analyzeSucceeded=true;
 }catch(e){console.error('[그날의 사정] generation error',e);setStatus(`분석 실패: ${e.message||'모델/API 연결 확인'}`);}finally{working=false;render();if(analyzeSucceeded)void runDisplayPostprocess({automatic:true});}
}
// Output headroom for one call that covers up to four NPCs + USER (stage 2 left 2200 unverified).
const MULTI_ANALYSIS_TOKENS=2800, MULTI_HISTORY_TOKENS=3000;
function multiPromptInput(m,src,existingState){
 const t=npcTracking(m),people=analyzerPeople(t.targets,t.roster);
 const candidates=presenceCandidates(`${src.userText}\n${src.assistantText}`,t.targets,t.roster);
 return {people,roster:people.map(p=>p.id),candidates,prompt:buildMultiAnalyzerUserPrompt({people,candidates,narratorCard:m.canon.char?.card||'',
  userName:m.canon.user?.name,userPersona:m.canon.user?.card,userText:src.userText,assistantText:src.assistantText,existingState})};
}
/** v2: one call analyzes USER + every rostered NPC and confirms who is in the scene. */
async function analyzeLatestMulti(m,src,force){
 const t=npcTracking(m),ledger=t.multiLedger??={};
 if(ledger[src.key]?.analyzed&&ledger[src.key]?.personaId===m.userPersonaIdentity&&!force)return;
 const originChat=S().chatId,originKey=src.key,originPersona=m.userPersonaIdentity,originTrack=trackKey(m);
 let analyzeSucceeded=false;
 working=true;setStatus('별도 모델로 등장 인물 사건 분석 중…');render();
 try{
  const last=branchState();
  const input=multiPromptInput(m,src,multiExistingState(last,m.config.asymmetricBond));
  const reply=await analysisRequest(analyzerSystem({multi:true}),input.prompt,analysisTokens(MULTI_ANALYSIS_TOKENS));
  syncCanon();
  if(S().chatId!==originChat||meta(false)!==m||m.userPersonaIdentity!==originPersona||trackKey(m)!==originTrack||sourceForCurrent()?.key!==originKey){setStatus('채팅/페르소나/명단/응답 변경으로 분석 결과 폐기');return;}
  const parseDiag=[];
  const result=parseModelResult(reply,src.userText,src.assistantText,parseDiag,{roster:input.roster,candidates:input.candidates});
  const events=result.events.map((e,i)=>({...e,id:eventIDFor(originKey,i),sceneId:e.sceneId||originKey,...(e.kind==='bond'?{allowMultipleAtCreation:m.config.asymmetricBond===true}:{})}));
  // Every rostered NPC (present or not) and USER without a fresh scene event is marked unverified.
  events.push(...unverifiedSceneEvents(events,t.roster,{hasUserText:!!src.userText.trim(),idFor:n=>eventIDFor(originKey,n),sceneId:originKey}));
  const existing=ledger[originKey]||{};
  if(existing.personaId&&existing.personaId!==originPersona){setStatus('이 응답은 이전 USER 페르소나의 기록입니다. 새 응답에서 다시 분석하세요.');return;}
  ledger[originKey]=multiAnalysisRecord(existing,events,{present:result.present,presenceSource:result.presenceSource,personaId:originPersona});
  if(!await persist())throw new Error('분석 결과 저장 실패');
  const heldBonds=parseDiag.filter(d=>d.kind==='bond');
  if(heldBonds.length)console.debug('[그날의 사정] 각인 후보 보류',heldBonds);
  const names=result.present.map(id=>last?.people?.[id]?.name||id);
  setStatus(`분석 완료 · 확인된 사건 ${result.events.length}건 · 장면 등장 ${names.join(', ')||'없음'}${result.presenceSource==='candidates'?' (이름 일치로 추정)':''}${heldBonds.length?` · 각인 후보 ${heldBonds.length}건 보류`:''}`);
  refresh();analyzeSucceeded=true;
 }catch(e){console.error('[그날의 사정] generation error',e);setStatus(`분석 실패: ${e.message||'모델/API 연결 확인'}`);}finally{working=false;render();if(analyzeSucceeded)void runDisplayPostprocess({automatic:true});}
}
/** An opt-in, never-auto-applied, chronological historical scan.
 * All model responses remain in memory until an explicit preview confirmation. */
function matchingHistoryExists(ledger,npcLedger,multi,item){
 return [...matchingRecordedEvents(ledger[item.key],npcLedger[item.key],multi),
 ...(item.parentKey!==item.key?matchingRecordedEvents(ledger[item.parentKey],npcLedger[item.parentKey],multi):[])].some(e=>eventIdentity(e)===item.identity);
}
async function previewHistoryState(){
 if(working)return;
 const m=meta();syncCanon();
 if(!m?.config?.enabled)return setStatus('확장을 활성화한 뒤 재분석할 수 있습니다');
 if(!currentNpcReady(m))return setStatus(multiV2(m)?'먼저 동시 추적 명단에 NPC를 추가하세요':'먼저 CHAR 추적 NPC를 선택하세요');
 if(multiV2(m))return previewHistoryStateMulti(m);
 const c=S(),target=selectedNpcId(m),personaId=m.userPersonaIdentity;
 const chat=c.chat||[],sources=collectHistorySources(chat);
 if(!sources.length)return setStatus('재분석할 기존 대화 메시지가 없습니다');
 if(!uiConfirm(`기존 메시지 ${sources.length}개를 순서대로 AI에 전송해 재분석합니다. 분석 요청마다 API 비용이 발생할 수 있습니다. 기존 기록은 이 단계에서 변경하지 않습니다. 시작할까요?`))return;
 const chatId=c.chatId,fingerprint=historySnapshot(chat),canonFingerprint=JSON.stringify(effectiveCanon(m)),bondMode=m.config.asymmetricBond===true;
 const existingShared=structuredClone(m.ledger||{}),existingNpc=structuredClone(target===MAIN_TARGET?{}:currentCharLedger(m));
 let results={};
 historyStatePreview=null;historyScanCancelled=false;
 working=true;setStatus(`과거 기록 재분석 중 · 0/${sources.length}개`);render();
 try{
  const ec=effectiveCanon(m),multi=target!==MAIN_TARGET;
  for(let i=0;i<sources.length;i++){
   if(historyScanCancelled)throw new Error('사용자가 분석을 취소했습니다');
   if(S().chatId!==chatId||historySnapshot(S().chat||[])!==fingerprint||meta(false)!==m||m.userPersonaIdentity!==personaId||selectedNpcId(m)!==target||JSON.stringify(effectiveCanon(m))!==canonFingerprint)throw new Error('채팅·메시지·페르소나·추적 대상이 변경되어 분석을 중단했습니다');
   const src=sources[i];
   try{
    // Do not feed future messages into the historical state context.
    const earlierChat=chat.slice(0,src.index);
    const cand=buildHistoryCandidates(sources.slice(0,i),results,existingShared,existingNpc,multi,personaId);
    const tempShared=structuredClone(existingShared),tempNpc=structuredClone(existingNpc);
    appendHistorySelections({ledger:tempShared,npcLedger:tempNpc,multiNpc:multi,personaId,targetId:target,config:m.config,
      candidates:cand.pending,selectedIds:new Set(cand.pending.map(item=>`${item.key}#${item.ordinal}`))});
    const rows=multi?combineNpcRecords(earlierChat,tempShared,tempNpc,personaId):filterRowsByPersona(sortedRecords(earlierChat,tempShared),personaId);
    const prior=replay(m.seed,ec,m.config||DEFAULT_CONFIG,rows,effectiveOverrides(m));
    const existingState={...bondStateSummary(prior.bonds,m.config.asymmetricBond,id=>prior.people[id]?.name||id),clockHours:prior.clockHours,people:Object.fromEntries(Object.entries(prior.people).map(([id,person])=>[id,{name:person.name,sex:person.sex,secondary:person.secondary,phase:person.cycle.phase,pregnancy:person.pregnancy.status,condition:person.body.condition,pheromoneEmission:person.pheromone.emission}]))};
    const prompt=buildAnalyzerUserPrompt({charName:ec.char.name,charAliases:ec.char.aliases||[],multiNpc:multi,
      userName:ec.user.name,charCard:ec.char.card,userPersona:ec.user.card,
      userText:src.userText,assistantText:src.assistantText,existingState});
    const raw=await analysisRequest(analyzerSystem(),prompt,analysisTokens(2600));
    // An invalid JSON reply is a failed scan, not a confirmed zero-event message.
    const envelope=String(raw||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');
    const decoded=JSON.parse(envelope.slice(envelope.indexOf('{'),envelope.lastIndexOf('}')+1));
    if(!Array.isArray(decoded?.events))throw new Error('모델이 events 배열을 반환하지 않았습니다');
    const events=parseModelOutput(raw,src.userText,src.assistantText).map(e=>{
     if(src.userKey&&e.evidence&&src.userText.includes(e.evidence)&&(e.person==='user'||e.kind==='time_advance'||!src.assistantText.includes(e.evidence)))
      return {...e,__sourceKey:src.userKey,__sourceIndex:src.userIndex};
     return e;
    });
    results[src.key]={events,capped:decoded.events.length>=12};
   }catch(err){
    results[src.key]={error:String(err?.message||err).slice(0,200)};
    console.warn('[그날의 사정] Historical message analysis failed',src.index+1,err);
   }
   setStatus(`과거 기록 재분석 중 · ${i+1}/${sources.length}개 · 취소 가능`);
   if(i%3===2||i===sources.length-1)render();
  }
  if(historyScanCancelled)throw new Error('사용자가 분석을 취소했습니다');
  if(S().chatId!==chatId||historySnapshot(S().chat||[])!==fingerprint||meta(false)!==m||m.userPersonaIdentity!==personaId||selectedNpcId(m)!==target||JSON.stringify(effectiveCanon(m))!==canonFingerprint)throw new Error('채팅·페르소나·추적 대상이 변경돼 분석 결과를 폐기했습니다');
  const reviewed=buildHistoryCandidates(sources,results,existingShared,existingNpc,target!==MAIN_TARGET,personaId);
  historyStatePreview={chatId,fingerprint,canonFingerprint,bondMode,personaId,target,reviewed,total:sources.length,capped:Object.values(results).filter(r=>r.capped).length,createdAt:new Date().toISOString()};
  setStatus(`재분석 완료 · 신규 후보 ${reviewed.pending.length}건 / 기존 중복 ${reviewed.duplicates.length}건 / 실패 ${reviewed.errors.length}개 · 적용 전 검토`);
 }catch(err){historyStatePreview=null;setStatus(`재분석 결과 미적용: ${err.message}`);}
 finally{working=false;historyScanCancelled=false;render();}
}
/** v2 historical scan: unified ledger, one call per message for USER + roster, presence kept for injection. */
async function previewHistoryStateMulti(m){
 const c=S(),t=npcTracking(m),personaId=m.userPersonaIdentity,track=trackKey(m);
 const chat=c.chat||[],sources=collectHistorySources(chat);
 if(!sources.length)return setStatus('재분석할 기존 대화 메시지가 없습니다');
 if(!uiConfirm(`기존 메시지 ${sources.length}개를 순서대로 AI에 전송해 명단의 ${rosterPersonIds(t).length}명과 USER를 함께 재분석합니다. 분석 요청마다 API 비용이 발생할 수 있습니다. 기존 기록은 이 단계에서 변경하지 않습니다. 시작할까요?`))return;
 const chatId=c.chatId,fingerprint=historySnapshot(chat),canonFingerprint=JSON.stringify(engineCanon(m)),bondMode=m.config.asymmetricBond===true;
 const existing=structuredClone(t.multiLedger||{});
 const changed=()=>S().chatId!==chatId||historySnapshot(S().chat||[])!==fingerprint||meta(false)!==m||m.userPersonaIdentity!==personaId||trackKey(m)!==track||JSON.stringify(engineCanon(m))!==canonFingerprint;
 const results={};
 historyStatePreview=null;historyScanCancelled=false;
 working=true;setStatus(`과거 기록 재분석 중 · 0/${sources.length}개`);render();
 try{
  for(let i=0;i<sources.length;i++){
   if(historyScanCancelled)throw new Error('사용자가 분석을 취소했습니다');
   if(changed())throw new Error('채팅·메시지·페르소나·명단이 변경되어 분석을 중단했습니다');
   const src=sources[i];
   try{
    // Do not feed future messages into the historical state context.
    const earlierChat=chat.slice(0,src.index);
    const cand=buildMultiHistoryCandidates(sources.slice(0,i),results,existing,personaId);
    const temp=structuredClone(existing);
    appendMultiHistorySelections({ledger:temp,personaId,config:m.config,candidates:cand.pending,selectedIds:new Set(cand.pending.map(item=>`${item.key}#${item.ordinal}`))});
    const prior=replay(m.seed,engineCanon(m),m.config||DEFAULT_CONFIG,multiRecords(earlierChat,temp,t.roster,personaId),engineOverrides(m));
    const input=multiPromptInput(m,src,multiExistingState(prior,m.config.asymmetricBond));
    const raw=await analysisRequest(analyzerSystem({multi:true}),input.prompt,analysisTokens(MULTI_HISTORY_TOKENS));
    // An invalid JSON reply is a failed scan, not a confirmed zero-event message.
    const envelope=String(raw||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');
    const decoded=JSON.parse(envelope.slice(envelope.indexOf('{'),envelope.lastIndexOf('}')+1));
    if(!Array.isArray(decoded?.events))throw new Error('모델이 events 배열을 반환하지 않았습니다');
    const parsed=parseModelResult(raw,src.userText,src.assistantText,null,{roster:input.roster,candidates:input.candidates});
    const events=parsed.events.map(e=>{
     if(src.userKey&&e.evidence&&src.userText.includes(e.evidence)&&(e.person==='user'||e.kind==='time_advance'||!src.assistantText.includes(e.evidence)))
      return {...e,__sourceKey:src.userKey,__sourceIndex:src.userIndex};
     return e;
    });
    results[src.key]={events,present:parsed.present,presenceSource:parsed.presenceSource,capped:decoded.events.length>=12};
   }catch(err){
    results[src.key]={error:String(err?.message||err).slice(0,200)};
    console.warn('[그날의 사정] Historical message analysis failed',src.index+1,err);
   }
   setStatus(`과거 기록 재분석 중 · ${i+1}/${sources.length}개 · 취소 가능`);
   if(i%3===2||i===sources.length-1)render();
  }
  if(historyScanCancelled)throw new Error('사용자가 분석을 취소했습니다');
  if(changed())throw new Error('채팅·페르소나·명단이 변경돼 분석 결과를 폐기했습니다');
  const reviewed=buildMultiHistoryCandidates(sources,results,existing,personaId);
  const presence=sources.filter(src=>src.speaker==='char'&&Array.isArray(results[src.key]?.present)&&!Array.isArray(existing[src.key]?.present)).length;
  historyStatePreview={chatId,fingerprint,canonFingerprint,bondMode,personaId,target:track,multi:true,sources,results,presence,reviewed,total:sources.length,capped:Object.values(results).filter(r=>r.capped).length,createdAt:new Date().toISOString()};
  setStatus(`재분석 완료 · 신규 후보 ${reviewed.pending.length}건 / 기존 중복 ${reviewed.duplicates.length}건 / 실패 ${reviewed.errors.length}개 · 적용 전 검토`);
 }catch(err){historyStatePreview=null;setStatus(`재분석 결과 미적용: ${err.message}`);}
 finally{working=false;historyScanCancelled=false;render();}
}
async function initialProfileAnalyze(){
 const m=meta();syncCanon();if(!m||working)return;
 if(!currentNpcReady(m))return setStatus('먼저 CHAR 추적 NPC를 선택하세요');
 if(multiV2(m)&&!selectedNpc(m))return setStatus('초기 설정할 NPC를 먼저 고르세요');
 const targetId=selectedNpcId(m);
 working=true;tab='setup';setStatus('CHAR·USER 프로필 제안 생성 중…');render();
 const chatId=S().chatId, originalPersona=m.userPersonaIdentity;
 try{
  const setupInput=buildProfileSetupInput(effectiveCanon(m),effectiveOverrides(m));
  const setupMax=normalizeSetupOutputTokens(sharedAnalysisSettings().setupMaxTokens);
  const lang=outputLanguage(),system=profileSystem(lang);
  let draft;
  try{
   const result=await analysisRequest(system,setupInput,setupMax);
   draft=normalizeSetupProposal(result,chatId);
   completeInitialIdentityProposal(draft,{canon:effectiveCanon(m),overrides:effectiveOverrides(m),seed:`${m.seed}:${targetId}:${originalPersona}`});
  }catch(firstError){
   // Only malformed model output gets a format retry; API failures must retain their actual cause.
   if(!(firstError instanceof SetupJsonFormatError))throw firstError;
   setStatus('초기 분석 응답 형식 오류 · 간결한 JSON으로 1회 재시도 중…');render();
   const brief='FORMAT RETRY: Preserve the same role fields, confirmed/latent evidence rules and candidate counts. Output a COMPLETE valid JSON object only; no markdown or trailing prose. Write values, reasons and candidate labels in natural '+(lang==='zh'?'Simplified Chinese':'Korean')+', keep machine IDs and enums in English. Keep each reason under 65 '+(lang==='zh'?'Chinese':'Korean')+' characters. Omit unsupported fields rather than adding filler.\n'+system;
   try{
    const retry=await analysisRequest(brief,setupInput,setupMax);
    draft=normalizeSetupProposal(retry,chatId);
    completeInitialIdentityProposal(draft,{canon:effectiveCanon(m),overrides:effectiveOverrides(m),seed:`${m.seed}:${targetId}:${originalPersona}`});
   }catch(secondError){
    if(secondError instanceof SetupJsonFormatError)throw new Error(`초기 분석 JSON이 2회 연속 불완전합니다. 실제 모델 출력 한도와 분석 연결을 확인하세요. (재시도: ${secondError.message})`,{cause:secondError});
    throw secondError;
   }
  }
  syncCanon();
  if(S().chatId!==chatId||m.userPersonaIdentity!==originalPersona||selectedNpcId(m)!==targetId){setStatus('채팅/페르소나 변경으로 분석 결과 폐기');return;}
  // AI secondary choice is preserved; compatible anatomy is assigned from the permitted pool.
  draft.personaIdentity=originalPersona;draft.targetId=targetId;
  // Models can be wrong. Explicit manual settings always start unchecked/locked.
  for(const role of ['char','user']){
   const locked=effectiveOverrides(m)?.[role]||{};
   for(const field of draft.roles[role].fields)if(Object.hasOwn(locked,field.key))field.checked=false;
  }
  m.initialProposal=draft;await persist();
  setStatus('제안 생성 완료 · 선택 후 적용해야 반영됩니다');refresh();
 }catch(e){console.error('[그날의 사정] initial proposal failed',e);setStatus(`초기 프로필 제안 실패: ${readableProfileError(e)}`);}
 finally{working=false;render();}
}
const PROPOSAL_SELECT={
 sex:[['male','남성'],['female','여성'],['nonbinary','기타']],
 secondary:[['alpha','알파'],['beta','베타'],['omega','오메가']],
};
const LEVELS=[['latent','잠재적 관심'],['liked','선호'],['strongly_liked','강한 선호'],['disliked','비선호'],['restricted','경계']];
const choiceHTML=(arr,chosen)=>arr.map(([v,label])=>`<option value="${html(v)}" ${String(chosen)===String(v)?'selected':''}>${html(label)}</option>`).join('');
function renderSetup(){
 const m=meta(false);if(!m)return '';
 const draft=m.initialProposal;
 const hint='<p class="abop-muted">카드·페르소나의 확정 정보와 성격 기반 제안을 구분합니다. 체크한 항목만 실제 프로필에 적용됩니다. 수동으로 이미 고정한 항목은 보호됩니다.</p>';
 const owns=effectiveOverrides(m),roleReset=['char','user'].map(r=>{
  const list=Object.keys(owns?.[r]||{}).filter(k=>RESETTABLE_FIELDS.includes(k));
  return `<div class="abop-reset-row"><b>${r.toUpperCase()} · 수동 고정 ${list.length}개</b><div class="abop-actions"><select id="abop-clear-field-${r}" aria-label="${r} 고정 해제할 항목"><option value="">고정 항목 선택</option>${list.map(k=>`<option value="${html(k)}">${html(({sex:'성별',secondary:'알파·베타·오메가',anatomy:'신체 유형',menstruationEnabled:'월경 여부',cycleEnabled:'히트·러트',cycleMode:'히트·러트 모드',baseCondition:'기초 컨디션',basePheromone:'기초 페로몬'})[k]||k)}</option>`).join('')}</select><button data-action="clearFixedField" data-role="${r}" ${list.length?'':'disabled'}>선택 고정 해제</button><button data-action="resetInitialProfile" data-role="${r}">프로필 초기화</button></div></div>`;
 }).join('');
 const resetBlock=`<section class="abop-frame"><header>◇ 프로필 초기화 · 현재 채팅</header><p class="abop-muted">항목 고정 해제 또는 초기 셋업만 다시 시작합니다. RP 채팅·분석 사건·주기 사건 기록은 삭제하지 않습니다. 전체 초기화는 CHAR 및 현재 USER 페르소나의 설정을 대상으로 합니다.</p>${roleReset}<div class="abop-actions"><button data-action="resetInitialProfile" data-role="both">CHAR + USER 프로필 함께 초기화</button></div></section>`;
 if(!draft||draft.chatId!==S().chatId||draft.personaIdentity!==m.userPersonaIdentity||draft.targetId!==selectedNpcId(m))return `<section class="abop-frame"><header>◇ 초기 프로필 설정</header><h3 class="abop-title">초기 프로필 통합 분석</h3>${hint}<p>신체 구조·생식 능력·페로몬·접촉·발성·언어와 친밀 취향을 한 번에 분석해 제안합니다. 카드와 수동 설정에 없는 제2성별은 성격·취향을 분석해 제안하고, 성기 형태는 해당 유형의 후보군에서 배정합니다. 기존 상태는 선택해 적용하기 전에는 변경되지 않습니다.</p><button data-action="init">CHAR + USER 분석 제안 만들기</button></section>${resetBlock}`;
 const missingABO=missingInitialSecondaryRoles(draft,{canon:effectiveCanon(m),overrides:effectiveOverrides(m)});
 if(missingABO.length)return `<section class="abop-frame"><header>◇ 초기 프로필 제안 <small>갱신 필요</small></header>${hint}<p>저장된 이전 분석 초안에 ${missingABO.map(x=>x.toUpperCase()).join(' · ')} 제2성별이 누락되어 있어 적용을 차단했습니다. 다시 분석하면 성격·취향 기반 ABO 제안과 해당 유형의 생식·주기 기본값이 함께 표시됩니다.</p><button data-action="init" class="abop-primary">CHAR + USER 다시 분석</button></section>${resetBlock}`;
 let out=`<section class="abop-frame"><header>◇ 초기 프로필 제안 <small>미적용 초안</small></header>${hint}
 <div class="abop-actions"><button data-action="init">다시 분석</button><button data-action="discardProposal">제안 버리기</button><button data-action="proposalSelectAll" data-role="all" data-on="1">전체 선택 (CHAR+USER)</button><button data-action="proposalSelectAll" data-role="all" data-on="0">전체 해제</button></div></section>`;
 for(const role of ['char','user']){
  const d=draft.roles[role],own=effectiveOverrides(m)?.[role]||{};
  out+=`<section class="abop-frame"><header>◇ ${role.toUpperCase()} · ${html(effectiveCanon(m)[role]?.name||'')}</header>
  <p class="abop-muted">왼쪽 체크 = 적용 여부 · 제안 내용을 자유롭게 수정할 수 있습니다.</p>
  <div class="abop-actions"><button data-action="proposalSelectAll" data-role="${role}" data-on="1">${role.toUpperCase()} 전체 선택</button><button data-action="proposalSelectAll" data-role="${role}" data-on="0">${role.toUpperCase()} 전체 해제</button></div><div class="abop-proposal-fields">`;
  for(const [i,f] of d.fields.entries()){
   const disabled=Object.hasOwn(own,f.key),checked=f.checked&&!disabled;
   const inferredSex=own.sex||d.fields.find(x=>x.key==='sex')?.value||state?.people[role]?.sex||'unknown';
   const inferredABO=own.secondary||d.fields.find(x=>x.key==='secondary')?.value||state?.people[role]?.secondary||'unknown';
   const choices=f.key==='anatomy'?anatomyChoices(inferredSex,inferredABO):PROPOSAL_SELECT[f.key];
   const options=choices&&choices.some(([v])=>v===f.value)?choices:choices?[...choices,[f.value,'제안값: '+f.value]]:null;
   const edit=typeof f.value==='boolean'?`<select data-proposal-value="${role}" data-i="${i}">${choiceHTML([['true','있음'],['false','없음']],f.value)}</select>`:
    typeof f.value==='number'?`<input type="number" min="0" max="100" step="1" data-proposal-value="${role}" data-i="${i}" value="${fmt(f.value)}" />`:
    options?`<select data-proposal-value="${role}" data-i="${i}">${choiceHTML(options,f.value)}</select>`:
    `<input type="text" data-proposal-value="${role}" data-i="${i}" value="${html(f.value)}" />`;
   out+=`<div class="abop-proposal-row"><label class="abop-check abop-proposal-check"><input type="checkbox" data-proposal-check="${role}" data-i="${i}" ${checked?'checked':''} ${disabled?'disabled':''}/><span class="abop-sr-only">${html(f.label)} 적용</span></label>
    <div class="abop-proposal-content"><div class="abop-rowhead"><b>${html(f.label)}</b><span class="abop-basis ${f.basis}">${f.basis==='explicit'?'카드 명시':f.source==='arbitrary'?'후보군 배정':f.source==='abo_default'?'ABO 규칙 제안':'성격·취향 분석 제안'}</span>${disabled?'<span class="abop-basis">수동 고정</span>':''}</div>${edit}<small>${html(f.reason||'카드·페르소나 분석')}</small></div></div>`;
  }
  out+=`</div><h3 class="abop-setup-subtitle">친밀 성향·취향 후보 <span>잠재 후보 3~5개 · 확정 후보 별도</span></h3>`;
  for(const [kind,list] of [['confirmed',d.confirmed],['latent',d.latent]]){
   for(const [i,pref] of list.entries()){
    out+=`<div class="abop-proposal-row"><label class="abop-check abop-proposal-check"><input type="checkbox" data-pref-check="${role}" data-kind="${kind}" data-i="${i}" ${pref.checked?'checked':''}/><span class="abop-sr-only">${html(preferenceDisplayLabel(pref,prefTranslations(m)))} 적용</span></label>
     <div class="abop-proposal-content"><div class="abop-rowhead"><b>${kind==='confirmed'?'카드 확정':pref.source==='optional'?'선택 후보':'잠재 취향'}</b><span class="abop-basis ${kind==='confirmed'?'explicit':'suggested'}">${kind==='confirmed'?'확정 제안':pref.source==='optional'?'선택 후보':pref.source==='custom'?'직접 추가':'잠재 제안'}</span></div>
     <input data-pref-id="${role}" data-kind="${kind}" data-i="${i}" type="text" value="${html(preferenceDisplayLabel(pref,prefTranslations(m)))}" title="원본 ID: ${html(pref.id)}" aria-label="취향 이름" />
     ${kind==='confirmed'?`<select data-pref-level="${role}" data-i="${i}">${choiceHTML(LEVELS.filter(x=>x[0]!=='latent'),pref.level)}</select>`:''}
     <small>${html(pref.reason||'캐릭터의 성격·설정 기반 제안')}</small></div></div>`;
   }
  }
  out+=`<div class="abop-pref-add"><label>후보 직접 추가<input id="abop-newpref-${role}" type="text" placeholder="예: 애프터케어, 역할극, 노출 플레이" maxlength="80" /></label><button data-action="addPref" data-role="${role}" type="button">+ 후보 추가</button></div><p class="abop-muted">선택을 돕기 위해 제공되는 일반 후보입니다. 체크 시에만 적용됩니다.</p>`;
  out+=`<div class="abop-rowhead abop-attitude"><label class="abop-check"><input type="checkbox" data-pref-attitude-check="${role}" ${d.useAttitude?'checked':''}/> 성향 적용</label>
   <select data-pref-attitude="${role}">${choiceHTML([['open','열려 있음'],['reserved','소극적임'],['curious','호기심만 있음']],d.attitude)}</select></div></section>`;
 }
 return out+`<section class="abop-frame abop-applybar"><p class="abop-muted">적용 전까지 월드 인포, 임신 계산 및 RP에 영향을 주지 않습니다.</p><button data-action="applyProposal" class="abop-primary">✓ 선택한 제안 적용</button></section>${resetBlock}`;
}
async function applyProfileProposal(){
 const m=meta(),draft=m?.initialProposal;
 syncCanon();
 if(!draft||draft.chatId!==S().chatId||draft.personaIdentity!==m.userPersonaIdentity||draft.targetId!==selectedNpcId(m))return setStatus('페르소나가 변경되어 이전 제안은 적용할 수 없습니다');
 const missingABO=missingInitialSecondaryRoles(draft,{canon:effectiveCanon(m),overrides:effectiveOverrides(m)});
 if(missingABO.length)return setStatus(`${missingABO.join('·').toUpperCase()} 제2성별이 누락된 이전 분석 결과입니다. 다시 분석하세요.`);
 // Physiological defaults are contingent on an applied, explicit, or manually
 // fixed ABO type. Never commit them against a hidden provisional STATUS roll.
 for(const role of ['char','user']){
  const rec=draft.roles?.[role],canon=effectiveCanon(m)?.[role]||{},own=effectiveOverrides(m)?.[role]||{};
  const approved=['alpha','beta','omega'].includes(own.secondary)||['alpha','beta','omega'].includes(canon.secondary)||rec?.fields?.some(f=>f.key==='secondary'&&f.checked);
  if(!approved&&rec?.fields?.some(f=>f.checked&&['anatomy','gestate','impregnate','menstruationEnabled','cycleEnabled'].includes(f.key))){
   return setStatus(`${role.toUpperCase()} 제2성별을 먼저 체크해야 신체 유형·생식·주기 제안을 함께 적용할 수 있습니다.`);
  }
 }
 let applied=0;
 for(const role of ['char','user']){
  const rec=draft.roles?.[role];if(!rec)continue;
  const own=currentRoleOverrides(m,role);
  for(const f of rec.fields){
   if(!f.checked||Object.hasOwn(own,f.key))continue;
   own[f.key]=f.value;applied++;
  }
  const chosen=[...(rec.confirmed||[]),...(rec.latent||[])].some(p=>p.checked);
  if(chosen||rec.useAttitude){
   const target=role==='char'?selectedNpc(m):null;
   if(target)target.preferences=mergeSelectedPreferences(target.preferences,rec);
   else m.canon[role].preferences=mergeSelectedPreferences(m.canon[role].preferences,rec);
   applied += [...(rec.confirmed||[]),...(rec.latent||[])].filter(p=>p.checked).length;
  }
 }
 m.profileInitialized=true;m.initialProposal=null;
 await persist();tab='status';refresh();setStatus(`선택한 제안 ${applied}개 적용 완료`);
}
/** Do not present dormant interval timings as an active heat/rut cycle.
 * Non-ABO menstruation is a separate flag (e.g. female Beta). */
function remainingLabel(hours){
 if(!Number.isFinite(hours))return '계산할 수 없음';
 const minutes=Math.max(0,Math.ceil(hours*60));if(minutes===0)return '지금';
 const d=Math.floor(minutes/1440),h=Math.floor((minutes%1440)/60),min=minutes%60;
 return [d?`${d}일`:'',h?`${h}시간`:'',min?`${min}분`:''].filter(Boolean).join(' ')+' 남음';
}
function cycleOverview(p,clock,seed,hideTruth=false){
 const f=cycleForecast(p,clock,seed);const m=f.mode;
 const category=p.secondary==='omega'?'히트':p.secondary==='alpha'?'러트':'히트·러트';
 const fertility=`<p class="abop-muted">월경 추적: ${p.menstruation.enabled?'사용 중':'사용 안 함'} · 임신 능력: ${p.fertile.gestate?'있음':'없음'}</p>`;
 const label={enabled:'사용 중',disabled:'추적 비활성',absent:'주기 없음',unset:'미설정'}[m]||'미설정';
 const row=(name,h)=>`<div class="abop-line"><span>${name}</span> <b>${html(remainingLabel(h))}</b></div>`;
 let lines=`<p>현재 상태: <b>${f.paused?(hideTruth?'주기 일시 중단 (사유 숨김)':'임신·출산 관련 주기 중단'):m==='enabled'?cyclePhaseLabel(f.phase):label}</b></p>`;
 if(m==='enabled'&&!f.paused){
  lines+=row('현재 단계 종료',f.currentEndHours);
  lines+=row('다음 전조',f.nextProdromeHours);
  lines+=row(`다음 ${category}`,f.nextActiveHours);
  lines+=row(`${category} 종료 · 회복 시작`,f.nextRecoveryHours);
  lines+=row('회복 완료 · 안정기 시작',f.nextQuietHours);
 }else if(m!=='enabled')lines+=`<p class="abop-muted">${label} — ${category}의 남은 시간을 계산하지 않습니다.</p>`;
 if(f.menstruationStatus==='active')lines+=`<p class="abop-menstruating"><b>● 월경 중</b>${p.menstruation.source==='opening'?' · 도입부 설정 반영':p.menstruation.source==='manual'?' · 직접 기록':''}</p>${row('현재 월경 종료',f.menstruationEndHours)}${row('다음 월경',f.nextMenstruationHours)}`;
 else if(f.menstruationStatus==='waiting')lines+=row('다음 월경',f.nextMenstruationHours);
 else if(f.menstruationStatus==='paused')lines+=hideTruth?'<p>월경: 일시 중단 (사유 숨김)</p>':'<p>월경: 임신·출산 관련 중단 (재개일 미확정)</p>';
 else if(f.menstruationStatus==='unknown')lines+='<p>다음 월경: 기준 시점 미확정</p>';
 else lines+='<p>다음 월경: 해당 없음</p>';
 lines+=fertility;
 if(m==='enabled')lines+=`<details><summary>주기 설정값</summary><p>간격: ${fmt(p.cycle.intervalHours/24)}일 · 전조: ${fmt(p.cycle.prodromeHours)}시간 · 활성: ${fmt(p.cycle.activeHours/24)}일 · 회복: ${fmt(p.cycle.recoveryHours)}시간</p></details>`;
 return lines;
}
function projectedHistoryStateHtml(m,selectedIds){
 try{
  const preview=historyStatePreview;
  if(!preview||!state)return '<p class="abop-muted">예상 상태를 계산할 수 없습니다.</p>';
  const target=selectedNpcId(m),multi=target!==MAIN_TARGET,v2=multiV2(m);
  const selected=preview.reviewed.pending.filter(x=>selectedIds.has(`${x.key}#${x.ordinal}`));
  const chat=S().chat||[];let count,rows;
  if(v2){
   const tr=npcTracking(m),unified=structuredClone(tr.multiLedger||{});
   count=appendMultiHistorySelections({ledger:unified,personaId:m.userPersonaIdentity,config:m.config,candidates:selected,selectedIds});
   rows=multiRecords(chat,unified,tr.roster,m.userPersonaIdentity);
  }else{
   const shared=structuredClone(m.ledger||{}),npc=multi?structuredClone(currentCharLedger(m)):{};
   count=appendHistorySelections({ledger:shared,npcLedger:npc,multiNpc:multi,personaId:m.userPersonaIdentity,
    targetId:target,config:m.config,candidates:selected,selectedIds});
   rows=multi?combineNpcRecords(chat,shared,npc,m.userPersonaIdentity):filterRowsByPersona(sortedRecords(chat,shared),m.userPersonaIdentity);
  }
  const next=replay(m.seed,engineCanon(m),m.config||DEFAULT_CONFIG,rows,engineOverrides(m));
  const parts=Object.entries(state.people).map(([id,person])=>{
   const after=next.people[id];if(!after)return '';
   return `${v2?person.name:id.toUpperCase()} 컨디션 ${fmt(person.body.condition)} → ${fmt(after.body.condition)}, 페로몬 ${fmt(person.pheromone.emission)} → ${fmt(after.pheromone.emission)}`;
  });
  return `<p class="abop-muted">선택한 신규 사건 ${count}건 적용 시 예상: 서사 시간 ${fmt(state.clockHours)} → ${fmt(next.clockHours)}시간</p><p class="abop-muted">${parts.map(html).join('<br>')}</p>`;
 }catch(e){return `<p class="abop-muted">예상 수치 계산 실패: ${html(e.message)}</p>`;}
}
function renderHistoryStatePreview(m){
 const saved=m.historyStateReviewInfo;
 const last=saved?`<p class="abop-muted">마지막 재분석 적용: ${html(saved.appliedAt||'알 수 없음')} · ${Number(saved.count)||0}건</p>`:'';
 const p=historyStatePreview;
 if(!p||p.chatId!==S().chatId||p.target!==trackKey(m)||p.personaId!==m.userPersonaIdentity)return last;
 const {pending,duplicates,errors}=p.reviewed,hideTruth=m.config.hideTruth===true;
 const label=e=>`${e.person?`${personLabel(e.person)} · `:''}${e.kind==='vital_observation'?'신체·페로몬 변화':eventKindLabel(e.kind)}${e.kind==='time_advance'&&Number.isFinite(e.hours)?` · +${fmt(e.hours)}시간`:''}`;
 const concealed=e=>hideTruth&&['exposure','pregnancy_reveal','pregnancy_end','delivery'].includes(e.kind);
 return `<section class="abop-frame"><header>기존 채팅 상태 재분석 · 미리보기</header>
 <p>검색한 메시지 ${p.total}개 · 신규 후보 ${pending.length}건 · 기존 기록 중복 ${duplicates.length}건 · 분석 실패 ${errors.length}개 · 이전 재분석 기록 ${multiV2(m)?countHistoryStateEvents(npcTracking(m).multiLedger||{},{}):countHistoryStateEvents(m.ledger,selectedNpcId(m)===MAIN_TARGET?{}:currentCharLedger(m))}건${p.multi?` · 장면 등장 정보 추가 ${p.presence||0}개 메시지`:''}</p>
 ${p.capped?`<p class="abop-muted">일부 메시지 ${p.capped}개에서 분석기 출력 최대 12건에 도달했습니다. 모든 사건이 추출됐다고 보장할 수 없습니다.</p>`:''}
 <p class="abop-muted">기본값은 신규 후보만 선택됩니다. 시간 동기화·수동 기록·기존 사건은 삭제하거나 덮어쓰지 않습니다. 원문에 명시되지 않은 시간을 턴 수로 계산하지 않습니다.</p>
 <div id="abop-history-projection">${projectedHistoryStateHtml(m,new Set(pending.map(x=>`${x.key}#${x.ordinal}`)))}</div>
 ${pending.length?`<div class="abop-sync-results">${pending.map(item=>`<label class="abop-line"><input type="checkbox" data-history-state="${html(`${item.key}#${item.ordinal}`)}" checked> 메시지 ${item.index+1} · ${html(concealed(item.event)?'비공개 상태 사건':label(item.event))} — ${html(concealed(item.event)?'설정에 따라 근거 숨김':(item.event.evidence||'근거 없음').slice(0,220))}</label>`).join('')}</div>`:'<p>적용할 신규 후보가 없습니다.</p>'}
 ${duplicates.length?`<p class="abop-muted">이미 기록된 사건 ${duplicates.length}건은 중복 적용에서 제외했습니다.</p>`:''}
 ${errors.slice(0,12).map(x=>`<p class="abop-muted">분석 제외 · 메시지 ${x.index+1}: ${html(x.message)}</p>`).join('')}
 ${errors.length>12?`<p class="abop-muted">그 외 분석 실패 ${errors.length-12}개</p>`:''}
 <div class="abop-actions"><button data-action="applyHistoryState" ${pending.length||(p.multi&&p.presence)?'':'disabled'}>선택한 사건만 적용</button><button data-action="cancelHistoryState">결과 폐기</button></div></section>${last}`;
}
function renderTimeSyncPreview(m){
 const saved=m.timeSyncInfo;
 const note=saved?`<p class="abop-muted">마지막 적용: ${html(saved.appliedAt||'알 수 없음')} · ${Number(saved.count)||0}건</p>`:'';
 const p=timeSyncPreview;
 if(!p||p.chatId!==S().chatId)return note;
 const r=p.result,items=r.matches;
 return `<section class="abop-frame"><header>동기화 분석 미리보기</header>
 <p>확정 후보 ${items.length}건 · 시간 확인 필요 ${(r.uncertain||[]).length}건 / 검색 메시지 ${r.scanned}건 · 기존 동기화 기록 ${syncedHistoryEventCount(clockLedger(m))}건</p>
 <p class="abop-muted">아래 단서는 확정 사실이 아닌 문자열 기반 후보입니다. 대사·회상·중복 서술을 포함할 수 있습니다. 잘못된 항목이 있으면 체크를 해제하세요.</p>
 ${items.length?`<div class="abop-sync-results">${items.map((x,i)=>`<label class="abop-line"><input type="checkbox" data-sync-index="${i}" checked> 메시지 ${x.index+1} · ${html(x.speaker)} · ${html(x.kind==='time_advance'?`+${x.hours}시간`:`${personRoleLabel(x.person)} ${eventKindLabel(x.kind)}`)} — ${html(x.evidence)}</label>`).join('')}</div>`:'<p>확실한 시간 단서를 찾지 못했습니다. 기존 기록은 변경되지 않습니다.</p>'}
 ${(r.uncertain||[]).slice(0,25).map(x=>`<p class="abop-muted">시간 확인 필요 · 메시지 ${x.index+1}: ${html(x.evidence)} — ${html(x.reason)}</p>`).join('')}
 ${r.warnings.slice(0,15).map(w=>`<p class="abop-muted">주의: ${html(w)}</p>`).join('')}
 ${r.warnings.length>15?`<p class="abop-muted">추가 주의 ${r.warnings.length-15}건</p>`:''}
 <div class="abop-actions"><button data-action="applyTimeSync" ${items.length?'':'disabled'}>선택 항목 적용</button><button data-action="cancelTimeSync">취소</button></div>
 <p class="abop-muted">기존 수동/자동 사건은 유지합니다. 동일 시간의 기존 사건이 존재하면 중복 계산될 수 있으니 적용 전 확인하세요.</p></section>${note}`;
}
function sceneDetailRows(scene,role){
 const fields=[['자세','posture',scene.posture],['접촉','contact',scene.contact],['발성','vocal',scene.vocal],['대화·발화','speech',scene.speech]];
 if(Array.isArray(scene.play)&&scene.play.length)for(const raw of scene.play)fields.push(['기타 활동','play',raw]);
 return fields.filter(([,field,value])=>String(value??'').trim()).map(([name,field,value])=>`<div class="abop-line"><span class="abop-scene-key">${name}</span><span>${html(localizedScene('scene',role,field,value))}</span></div>`).join('');
}
// CHAR is the primary scene view. USER scenes are shown only when they have
// independently supported current details or stored completed scenes.
function renderSceneHistory(person,role){
 const recent=Array.isArray(person?.recentScenes)?person.recentScenes:[];
 return `<hr/><p class="abop-muted">완료된 장면: ${recent.length}건 (최근 최대 3건 보관)</p>${recent.length?`<details class="abop-scene-history"><summary>완료된 장면 기록 보기</summary>${recent.slice().reverse().map((scene,i)=>`<div class="abop-line"><small>${i+1}.</small> ${html(localizedSceneSummary(scene,role))}</div>`).join('')}</details>`:'<p class="abop-muted">완료된 장면 없음</p>'}`;
}
function renderCurrentScene(person,role){
 if(person?.scene?.verified===false)return '<p class="abop-muted">최신 서술에서 현재 장면이 확인되지 않았습니다.</p>';
 return hasUsableScene(person)?`<div class="abop-scene-details">${sceneDetailRows(person.scene,role)}</div>`:'<p class="abop-muted">확인된 자세·접촉 정보가 없습니다.</p>';
}
function renderSceneTab(people){
 const user=people.find(([id])=>id==='user')?.[1];
 // Single/v1 only (v2 uses renderSceneTabV2): CHAR is the primary scene.
 const primaries=people.filter(([id])=>id==='char');
 const primary=primaries.map(([id,p])=>`<section class="abop-frame abop-scene-primary"><header>${personTag(id)} · 현재 장면</header><div class="abop-title">${html(p.name)}</div>${renderCurrentScene(p,id)}${renderSceneHistory(p,id)}</section>`).join('');
 // Avoid an equally-sized empty USER card. Do not invent USER scene evidence
 // from the assistant's narration; the event parser protects USER agency.
 const supplemental=user&&(hasUsableScene(user)||hasSceneHistory(user))?`<details class="abop-frame abop-scene-user"><summary>USER · ${html(user.name)} · 장면 기록 보기</summary>${hasUsableScene(user)?`<div class="abop-scene-details">${sceneDetailRows(user.scene,'user')}</div>`:''}${renderSceneHistory(user,'user')}</details>`:'';
 return `<div class="abop-scenes-char-first">${primary}${supplemental}</div>`;
}
/* ---- Stage 3b: v2 simultaneous-tracking layout ---- */
// Shared per-render view: USER first then roster order, latest scene presence, active filter.
function v2View(m,people){
 const tr=npcTracking(m),rosterIds=rosterPersonIds(tr);
 const presence=scenePresence(S().chat||[],tr.multiLedger||{},tr.roster,m.userPersonaIdentity);
 const ordered=orderPeople(people,rosterIds);
 if(personFilterChat!==S().chatId){personFilterChat=S().chatId;personFilter=FILTER_ALL;openKeys=new Set();closedKeys=new Set();}
 personFilter=normalizeFilter(personFilter,ordered.map(([id])=>id));
 return {tr,rosterIds,presence,people:ordered,filter:personFilter};
}
const PRESENCE_LABEL={in:'장면 등장',out:'장면 밖',unknown:'등장 미확인',user:''};
function presenceBadge(id,presence){
 const k=presenceOf(id,presence);
 return k==='user'?'':`<span class="abop-presence abop-presence-${k}">${PRESENCE_LABEL[k]}</span>`;
}
function personFilterBar(view){
 const chip=(id,label)=>`<button type="button" data-action="personFilter" data-target="${html(id)}" class="abop-chip${view.filter===id?' selected':''}" aria-pressed="${view.filter===id}">${label}</button>`;
 return `<div class="abop-filterbar" role="group" aria-label="인물 필터">${chip(FILTER_ALL,'전원')}${view.people.map(([id,p])=>chip(id,`${id==='user'?'USER · ':''}${html(p.name)}`)).join('')}</div>`;
}
function openAttr(key,fallback=false){return openKeys.has(key)||(fallback&&!closedKeys.has(key))?' open':'';}
// One collapsed line per person; the full editable card opens below it.
function personSummaryRow(id,p,m,presence){
 const own=engineOverrides(m)?.[id]||{},canonical=canonFor(m,id)?.secondary;
 const abo=own.secondary||(['alpha','beta','omega'].includes(canonical)?canonical:'unknown');
 const meta=[({alpha:'알파',beta:'베타',omega:'오메가'})[abo]||'ABO 미설정',p.cycle.enabled?cyclePhaseLabel(p.cycle.phase):cycleModeLabel(cycleMode(p))];
 // Tile: tag + presence / name / ABO·cycle / condition·pheromone. Opening spans the full grid row.
 return `<details class="abop-person-row" data-open-key="person:${html(id)}"${openAttr(`person:${id}`)}><summary><span class="abop-row-head"><span class="abop-row-tag">${personTag(id)}</span>${presenceBadge(id,presence)}${p.menstruation.phase==='menstruating'?'<span class="abop-menses-tag">● 월경 중</span>':''}</span><b class="abop-row-name">${html(p.name)}</b><span class="abop-row-stats">${meta.map(html).join(' · ')}</span><span class="abop-row-nums"><span>컨디션<b>${fmt(p.body.condition)}</b></span><span class="abop-num-p">페로몬<b>${fmt(p.pheromone.emission)}</b></span></span></summary>${personCard(id,p,m,{embedded:true})}</details>`;
}
function relationshipTable(m,view){
 const chat=S().chat||[],tr=view.tr;
 const rawEvents=multiRecords(chat,tr.multiLedger||{},tr.roster,m.userPersonaIdentity).flatMap(r=>r.events);
 const rows=relationshipRows(state,view.rosterIds,{presence:view.presence,rawEvents});
 if(!rows.length)return '<section class="abop-frame"><header>◈ USER 기준 관계표</header><p class="abop-muted">명단에 NPC가 없습니다.</p></section>';
 const hide=m.config.hideTruth===true,blocked=pregnancyBlocked(m.config),userName=state.people.user?.name||'USER';
 const nameOf=id=>id==='user'?userName:state.people[id]?.name||id;
 const exposureCell=r=>{const parts=[r.exposures.userCarries?`${html(userName)} 쪽 ${r.exposures.userCarries}건`:'',r.exposures.npcCarries?`${html(r.name)} 쪽 ${r.exposures.npcCarries}건`:''].filter(Boolean);return parts.join('<br>')||'—';};
 const pregnancyCell=r=>blocked?'<span class="abop-muted">기능 꺼짐</span>':!r.pregnancy.length?'—':hide?'●●●● (숨김)':r.pregnancy.map(x=>`${html(nameOf(x.carrier))} · ${html(pregnancyLabel(x.status))}`).join('<br>');
 const lastCell=r=>{const e=r.lastShared;if(!e)return '—';return `${Math.floor(e.at/24)}일 차 · ${html(eventHiddenByPrivacy(e.kind,m.config)?'비공개 상태 사건':eventKindLabel(e.kind))}${r.sharedCount>1?` <small>(총 ${r.sharedCount}건)</small>`:''}`;};
 return `<section class="abop-frame abop-relations"><header>USER 기준 관계표 <small>${html(userName)} ↔ 각 NPC</small></header>
 <div class="abop-table-wrap"><table class="abop-reltable"><thead><tr><th scope="col">인물</th><th scope="col">장면</th><th scope="col">각인</th><th scope="col">임신 가능 사건</th><th scope="col">임신</th><th scope="col">최근 공동 사건</th></tr></thead><tbody>
 ${rows.map(r=>`<tr><th scope="row">${html(r.name)}</th><td data-label="장면">${PRESENCE_LABEL[r.presence]||'—'}</td><td data-label="각인">${r.bond?`${html(nameOf(r.bond.alpha))} → ${html(nameOf(r.bond.omega))}`:'—'}</td><td data-label="임신 가능 사건">${exposureCell(r)}</td><td data-label="임신">${pregnancyCell(r)}</td><td data-label="최근 공동 사건">${lastCell(r)}</td></tr>`).join('')}
 </tbody></table></div>
 <p class="abop-muted">USER와 명단 NPC 사이 기록만 셉니다. NPC끼리의 관계는 기록하지 않습니다. 장면은 가장 최근에 분석된 응답 기준입니다.${hide?' 임신 결과는 설정에 따라 숨깁니다.':''}</p></section>`;
}
function renderStatusV2(m,people){
 const view=v2View(m,people),npcCount=view.rosterIds.length;
 const rows=view.people.map(([id,p])=>personSummaryRow(id,p,m,view.presence)).join('');
 return `<section class="abop-frame abop-summary"><header>추적 인물 <small>USER 1 · NPC ${npcCount}/${ROSTER_LIMIT}</small></header>
 <div class="abop-tiles">${rows}</div><p class="abop-muted">인물을 누르면 성별·ABO·주기·기초 상태값을 고치는 카드가 열립니다.</p></section>
 ${relationshipTable(m,view)}
 <details class="abop-roster-manage" data-open-key="roster"${openAttr('roster',npcCount===0)}><summary>명단 관리 · NPC 찾기·추가·빼기·초기 설정 대상</summary>${renderNpcTarget()}</details>
 `;
}
// v2 scenes: present NPCs first, each with a presence badge; USER below when it has a scene.
function renderSceneTabV2(view){
 const entries=filterPeople(sceneOrder(view.people,view.presence,view.rosterIds),view.filter);
 const npcs=entries.filter(([id])=>id!=='user'),user=entries.find(([id])=>id==='user')?.[1];
 const npcHtml=npcs.map(([id,p])=>`<section class="abop-frame abop-scene-primary"><header>NPC · 현재 장면 ${presenceBadge(id,view.presence)}</header><div class="abop-title">${html(p.name)}</div>${renderCurrentScene(p,id)}${renderSceneHistory(p,id)}</section>`).join('');
 const userHtml=user?(hasUsableScene(user)||hasSceneHistory(user)?`<section class="abop-frame abop-scene-user"><header>USER · 장면 기록</header><div class="abop-title">${html(user.name)}</div>${hasUsableScene(user)?`<div class="abop-scene-details">${sceneDetailRows(user.scene,'user')}</div>`:''}${renderSceneHistory(user,'user')}</section>`:view.filter==='user'?'<section class="abop-frame"><p class="abop-muted">USER의 확인된 장면 기록이 없습니다.</p></section>':''):'';
 return `<div class="abop-scenes-char-first">${npcHtml}${userHtml}</div>`;
}
function selectedSection(){
 const m=meta(false);if(!state||!m)return `<p class="abop-muted">채팅을 연 뒤 사용할 수 있습니다.</p>`;
 const people=Object.entries(state.people);
 if(!currentNpcReady(m)&&tab!=='settings')return renderNpcTarget()+`<section class="abop-frame"><p class="abop-muted">${multiV2(m)?'동시 추적 명단에 NPC를 1명 이상 추가해 주세요.':'다인 봇 모드에서는 추적할 NPC를 먼저 선택해 주세요.'} 선택하기 전에는 내레이터를 CHAR로 분석하지 않습니다.</p></section>`;
 if(tab==='setup'){
  if(!multiV2(m))return renderSetup();
  // v2: the setup proposal still works on one NPC (CHAR slot) + USER at a time.
  const t=npcTracking(m),roster=(t.roster||[]).filter(id=>t.targets[id]);
  const picker=`<section class="abop-frame"><header>◇ 초기 설정 대상 NPC</header><p class="abop-muted">초기 프로필 제안은 NPC 1명과 USER를 함께 분석합니다. 아래 화면의 CHAR는 선택한 NPC입니다.</p><div class="abop-actions">${roster.map(id=>`<button type="button" data-action="setupTarget" data-target="${html(id)}" ${t.activeId===id?'disabled':''}>${html(t.targets[id].name)}</button>`).join('')}</div></section>`;
  return picker+(selectedNpc(m)?renderSetup():'<section class="abop-frame"><p class="abop-muted">초기 설정할 NPC를 고르세요.</p></section>');
 }
 if(tab==='status'){
  const timeline=renderTimelineFrame(m);
  return multiV2(m)?renderStatusV2(m,people)+timeline:`${renderNpcTarget()}<div class="abop-people">${people.map(([id,p])=>personCard(id,p,m)).join('')}</div>
  ${timeline}`;
 }
 const v2=multiV2(m),view=v2?v2View(m,people):null;
 const shown=v2?filterPeople(view.people,view.filter):people,filterBar=v2?personFilterBar(view):'';
 if(tab==='cycles')return `${filterBar}<div class="abop-people">${shown.map(([id,p])=>`<section class="abop-frame"><header>${personTag(id)} · ${p.cycle.enabled?'주기 현황':p.menstruation.enabled?'월경 현황 · 약물':`${cycleModeLabel(cycleMode(p))} · 약물`}</header><p class="abop-title">${html(p.name)}</p>${cycleOverview(p,state.clockHours,state.seed,m.config.hideTruth===true)}<div class="abop-actions"><button data-action="recordMenstruationStart" data-role="${id}" ${!p.menstruation.enabled?'disabled':''}>월경 시작 기록</button><button data-action="recordMenstruationEnd" data-role="${id}" ${cycleForecast(p,state.clockHours,state.seed).menstruationStatus!=='active'?'disabled':''}>월경 종료 기록</button></div><p class="abop-muted">실제로 이야기에서 확인된 시점에만 기록하세요. 도입부의 명시적 월경은 시작 상태로 자동 반영됩니다.</p>
 <details><summary>약물 · 부작용 · 내성</summary><p class="abop-muted">복용 ${p.medication.length}건 · 부작용 기록 ${p.adverse.length}건</p>
 ${(p.adverse||[]).slice(-4).map(x=>`<div class="abop-line">${html(drugLabel(x.drug))} · ${html((x.symptoms||[x.type||'기타']).map(adverseLabel).join(', '))}${Number.isFinite(x.until)&&x.until<state.clockHours?' (경과)':''}</div>`).join('')||'<p class="abop-muted">부작용 기록 없음</p>'}
 <p class="abop-muted">내성: ${html(Object.entries(p.tolerance||{}).map(([k,v])=>`${drugLabel(k)} ${v}`).join(' · ')||'기록 없음')}</p>
 <div class="abop-actions"><select id="abop-drug-${id}" aria-label="${id} 약물 종류">${[['oral_suppressant','경구 억제제'],['long_suppressant','장기 억제제'],['emergency_suppressant','응급 억제제'],['scent_blocker','페로몬 차단제'],['oral_contraceptive','일반 피임약'],['emergency_contraceptive','응급 피임약'],['symptom_inducer','증상 유도제'],['cycle_inducer','주기 유도제'],['unlicensed_mixture','비승인 혼합약물']].map(([v,label])=>`<option value="${v}">${label}</option>`).join('')}</select>
 <select id="abop-drug-mode-${id}" aria-label="${id} 사용 방식"><option value="normal">정상 사용</option><option value="misuse">오남용</option><option value="unlicensed">비승인 사용</option></select>
 <button data-action="recordMedication" data-role="${id}">확인된 복용 기록</button></div>
 <p class="abop-muted">실제로 복용한 것으로 확인된 사건만 기록하세요. 자동 분석에서 이미 기록한 복용은 중복 입력하지 마세요. 발생 확률과 증상은 가상의 세계관 규칙에 따라 결정됩니다.</p></details></section>`).join('')}</div>`;
 if(tab==='fertility')return `${m.config.noPregnancyEver===true?'<section class="abop-frame"><header>임신 절대 불가 세계관</header><p>이 채팅에서는 어떤 경우에도 임신이 일어나지 않으며, 이 규칙이 RP에 항상 주입됩니다. 기록은 삭제되지 않으며 설정을 끄면 기존 사건도 재계산됩니다.</p></section>':pregnancyBlocked(m.config)?'<section class="abop-frame"><header>임신 기능 OFF</header><p>임신 판정 및 RP 주입이 비활성화되어 있습니다. 기록은 삭제되지 않으며 다시 켜면 기존 사건도 재계산됩니다.</p></section>':''}${filterBar}<div class="abop-people">${shown.map(([id,p])=>`<section class="abop-frame"><header>${personTag(id)} · 실제 신체 상태</header><div class="abop-title">${html(p.name)}</div><p>임신 상태: <b>${m.config.hideTruth?'●●●● (스포일러 숨김)':html(pregnancyLabel(p.pregnancy.status))}</b></p><p>인지 상태: ${html(pregnancyLabel(p.awareness.pregnancy))}</p><p>출산 예정: ${p.pregnancy.dueAt===null?'—':`${Math.floor(p.pregnancy.dueAt/24)}일 차 · ${fmt(p.pregnancy.dueAt%24)}시간`}</p><p>결합: ${html((p.bondPartners||[]).map(pid=>state.people[pid]?.name||pid).join(', ')||'없음')}</p></section>`).join('')}</div><section class="abop-frame"><header>◈ 가임·임신 가능성 기록${v2&&view.filter!==FILTER_ALL?` · ${html(state.people[view.filter]?.name||'')} 관련`:''}</header>${(v2&&view.filter!==FILTER_ALL?windowsFor(state.windows,view.filter):Object.values(state.windows)).map(w=>`<div class="abop-line">${html(state.people[w.gestator]?.name||personRoleLabel(w.gestator))} · 노출 ${w.exposures.length}건 · 누적 ${(w.total*100).toFixed(1)}% · ${m.config.hideTruth?'결과 숨김':`고정 난수 ${w.roll.toFixed(4)}`}</div>`).join('')||'<p>판정 기록 없음</p>'}<button data-action="exposure" ${m.config.pregnancyEnabled===false?'disabled title="임신 기능이 꺼져 있습니다"':''}>임신 가능 사건 수동 기록</button></section>`;
 if(tab==='preferences')return `<section class="abop-frame"><div class="abop-actions"><button data-action="translatePreferences" ${working?'disabled':''}>AI로 한국어 표시명 정리</button></div><p class="abop-muted">알 수 없는 영어 코드와 어색한 한국어 표현을 한 번에 정리합니다. 별도 AI 호출이 발생하며 추가 API 비용이 들 수 있습니다. </p><p class="abop-muted">[경계]: 해당 인물이 조심스럽게 접근하거나 경계를 두는 요소. 금지나 비선호와는 별도 분류입니다.</p></section>${filterBar}<div class="abop-people">${shown.map(([id,p])=>`<section class="abop-frame"><header>${personTag(id)} · 취향</header><div class="abop-title">${html(p.name)}</div><p class="abop-muted">성향: ${html(attitudeLabel(p.preferences.attitude))}</p><h4 class="abop-minihead">확정·관찰된 취향</h4>${p.preferences.confirmed.map(x=>`<div class="abop-line">${html(localizedPreference(x,m,id))} <small>[${html(preferenceLevelLabel(x.level))}]</small></div>`).join('')||'<p class="abop-muted">기록 없음</p>'}<h4 class="abop-minihead">잠재적 관심 및 후보</h4>${p.preferences.latent.map(x=>`<div class="abop-line">${html(localizedPreference(x,m,id))} <small>[${html(preferenceLevelLabel(x.level))}]</small></div>`).join('')||'<p class="abop-muted">후보 없음</p>'}</section>`).join('')}</div>`;
 if(tab==='scenes')return v2?filterBar+renderSceneTabV2(view):renderSceneTab(people);
 return renderSettingsTab(m);
}
function renderTimelineFrame(m){
 return `<section class="abop-frame"><header>◈ 서사 시간 · 사건</header><p class="abop-meta">${Math.floor(state.clockHours/24)}일 차 · ${fmt(state.clockHours%24)}시간 / 기록 ${state.events.length}건</p>
  <div class="abop-actions"><button data-action="registerBondNpc" ${multiV2(m)?'disabled title="동시 추적에서는 명단에 추가하세요"':''}>각인 NPC 등록</button><button data-action="manualBond">각인 / 각인 상실 기록</button></div>
  ${state.alerts.slice(-3).map(x=>displayAlertKo(x,m.config.hideTruth===true)).filter(Boolean).map(x=>`<p class="abop-note">${html(x)}</p>`).join('')}
  <details><summary>최근 사건</summary>${state.events.slice(-14).reverse().map(e=>`<div class="abop-line">${Math.floor(e.at/24)}일 차 · ${html(eventHiddenByPrivacy(e.kind,m.config)?'비공개 상태 사건':eventSummaryKo(e))}</div>`).join('')||'기록 없음'}</details></section>
  <details class="abop-tools" data-open-key="tools"${openAttr('tools',!!(timeSyncPreview||historyStatePreview||working))}><summary>기록 관리 · 시간 적용·동기화·재분석</summary>
  <div class="abop-actions"><input id="abop-hours" type="number" min="0" step="1" placeholder="진행 시간(h)" aria-label="진행 시간"/><button data-action="advance" class="abop-primary">시간 적용</button><button data-action="rebuild">다시 계산</button></div>
  <div class="abop-actions"><button data-action="previewTimeSync" ${working?'disabled':''}>기존 채팅 시간 동기화</button></div>
  <p class="abop-muted">숫자·자연어로 적힌 시간 경과와 주기 시작을 찾습니다. 불명확한 시간은 빼고, 적용 전에 미리 보여 줍니다.</p>
  ${renderTimeSyncPreview(m)}
  <div class="abop-actions"><button data-action="previewHistoryState" ${working?'disabled':''}>기존 채팅 상태 재분석</button>${working?'<button data-action="cancelHistoryScan">재분석 중단</button>':''}</div>
  <p class="abop-muted">과거 메시지를 오래된 순서로 AI 분석합니다(추가 API 비용 가능). 고른 항목만 적용합니다.</p>
  ${renderHistoryStatePreview(m)}
  </details>`;
}
function renderSettingsTab(m){
 const shared=sharedAnalysisSettings();
 return `<section class="abop-frame"><header>◈ 설정</header>
  <div class="abop-title">디자인 설정</div>
  <label class="abop-fieldlabel">색상 테마<select data-theme-choice>${choiceHTML([['auto','시스템 설정에 맞춤'],['light','라이트 · 밝은 테마'],['dark','다크 · 어두운 테마']],m.config.uiTheme||'auto')}</select></label>
  <p class="abop-muted">화면 테마와 시뮬레이션 설정은 채팅별로 저장됩니다. 분석 연결·토큰 값은 모든 채팅에서 공통으로 사용합니다.</p><hr/>
  <div class="abop-title">분석 모델 연결</div>
  <label class="abop-fieldlabel">분석에 사용할 API / 저장 연결 프로필
  <select id="abop-connection" data-connection>${connectionOptions(shared)}</select></label>
  <p class="abop-muted">선택하지 않으면 현재 SillyTavern 연결을 사용합니다. 연결 오류가 나면 SillyTavern에서 해당 공급자와 API 인증 정보를 먼저 확인하고 저장된 연결 프로필을 갱신하세요.</p>
  ${connectionValue(shared)==='custom'?`<div class="abop-api-fields">
    <label class="abop-fieldlabel">OpenAI 호환 API 주소<input type="url" data-custom="customApiUrl" value="${html(shared.customApiUrl||'')}" placeholder="https://api.example.com/v1" /></label>
    <label class="abop-fieldlabel">모델 이름<input type="text" data-custom="customModel" value="${html(shared.customModel||'')}" placeholder="model-id" /></label>
    <label class="abop-fieldlabel">API 키 (메모리에만 저장)<input type="password" data-secret placeholder="${sessionApiKey?'등록됨 · 바꾸려면 새 키 입력':'API 키 입력'}" autocomplete="off" /></label>
    <p class="abop-muted">키는 채팅·설정·내보내기에 저장하지 않습니다. 새로고침하면 다시 입력해야 합니다. 직접 API 호출은 제공 업체의 브라우저 CORS 허용이 필요하며, 지원하지 않으면 저장된 연결 프로필을 사용하세요.</p>
    <button data-action="clearKey">임시 API 키 지우기</button>
  </div>`:''}
  <label class="abop-fieldlabel">초기 셋업 최대 출력 토큰<input type="number" min="${MIN_SETUP_OUTPUT_TOKENS}" max="${MAX_SETUP_OUTPUT_TOKENS}" step="1" data-custom="setupMaxTokens" value="${html(normalizeSetupOutputTokens(shared.setupMaxTokens))}" /></label>
  <label class="abop-fieldlabel">사건 분석 최소 출력 토큰 (0 = 기본값)<input type="number" min="0" max="${MAX_ANALYSIS_OUTPUT_TOKENS}" step="1" data-custom="analysisMaxTokens" value="${html(normalizeAnalysisOutputTokens(shared.analysisMaxTokens))}" /></label>
  <p class="abop-muted">추론(thinking) 모델에서 분석 응답이 자주 비면 4000~8000 정도로 올려 보세요. 빈 응답이면 자동으로 1회 더 큰 한도로 재시도합니다.</p>
  <p class="abop-muted">모델·제공업체의 실제 최대 출력 토큰은 다를 수 있습니다. 현재 연결 사용 시에는 SillyTavern의 현재 연결에 응답 길이 값을 전달합니다.</p>
  <button data-action="refreshProfiles">프로필 목록 새로고침</button><button data-action="testConnection">분석 연결 테스트</button><p class="abop-muted">연결 프로필·직접 API 주소/모델·초기 분석 토큰 값은 전 채팅 공통으로 보존됩니다. API 키는 보안상 브라우저 메모리에만 유지되며 새로고침하면 사라집니다.</p>
  <hr/><div class="abop-title">한국어 표시 후처리</div>
  <label class="abop-fieldlabel">처리 방식<select data-postprocess="mode">${choiceHTML([['none','사용 안 함 (기존 화면 유지)'],['rules','기본 번역 사전만 사용 · AI 없음'],['auto','자동 · 필요한 표현만 AI로 번역'],['full','AI 번역 및 한국어 윤문']],postprocessSettings().mode)}</select></label>
  <label class="abop-fieldlabel">후처리용 모델<select data-postprocess="connection">${postprocessConnectionOptions(postprocessSettings().connection)}</select></label>
  <p class="abop-muted">저장 연결 프로필을 별도로 선택할 수 있습니다. 직접 API 연결은 기존 분석 연결을 재사용합니다. 자동 처리는 신규 분석이 끝난 뒤 필요한 표현에만 수행하며 API 비용이 발생할 수 있습니다.</p>
  <div class="abop-title">후처리 적용 범위</div>
  ${[['preference','취향'],['scene','현재 장면'],['history','완료된 장면'],['events','최근 사건 유형'],['status','상태 설명']].map(([key,label])=>`<label class="abop-check"><input type="checkbox" data-postprocess-scope="${key}" ${postprocessSettings().scopes.includes(key)?'checked':''}/> ${label}</label>`).join('')}
  <div class="abop-actions"><button data-action="postprocessExisting" ${postprocessBusy?'disabled':''}>현재 채팅 기존 표시 한국어 정리</button><button data-action="resetPostprocessCache" ${postprocessBusy?'disabled':''}>번역 캐시 초기화</button>${postprocessBusy?'<button data-action="cancelPostprocess">후처리 중단</button>':''}</div>
  <p class="abop-muted">기존 기록은 버튼으로 일괄 정리합니다. 번역 결과는 현재 채팅에 캐시하고 화면에만 적용합니다. 내부 ID·사건·상태 수치는 변경하지 않습니다. 실패 시 원래 표시가 유지됩니다.</p>
  <hr/><label class="abop-fieldlabel">표시 언어 · 显示语言<select data-ui-language>${[['ko','한국어'],['zh','简体中文']].map(([v,l])=>`<option value="${v}" ${uiLanguage()===v?'selected':''}>${l}</option>`).join('')}</select></label>
  <hr/><label class="abop-check"><input type="checkbox" data-config="enabled" ${m.config.enabled?'checked':''}/> 확장 활성화</label><label class="abop-check"><input type="checkbox" data-config="autoAnalyze" ${m.config.autoAnalyze?'checked':''}/> 응답마다 별도 분석 호출 (추가 API 비용 발생 가능)</label><label class="abop-check"><input type="checkbox" data-config="injectState" ${m.config.injectState?'checked':''}/> 다음 RP에 내부 상태 주입</label><label class="abop-check"><input type="checkbox" data-config="hideTruth" ${m.config.hideTruth?'checked':''}/> 화면에서 임신 결과 숨기기 (모델 주입에는 유지)</label>
  <label class="abop-check"><input type="checkbox" data-config="pregnancyEnabled" ${m.config.pregnancyEnabled!==false?'checked':''}/> 임신 시뮬레이션 ON/OFF (채팅별)</label>
  <label class="abop-check"><input type="checkbox" data-config="noPregnancyEver" ${m.config.noPregnancyEver===true?'checked':''}/> 절대 임신 금지 (세계관 법칙: ABO·성별·히트/러트와 무관하게 임신이 불가능하며, 이 규칙이 항상 RP에 주입됩니다)</label>
  <label class="abop-check"><input type="checkbox" data-config="asymmetricBond" ${m.config.asymmetricBond?'checked':''}/> 비대칭 각인 ON/OFF (OFF: 알파·오메가 상호 영향 / ON: 알파 복수 각인 허용, 오메가에게만 페로몬·분리 스트레스 적용)</label>
  <p class="abop-muted">OFF: 새 임신 확률·진행·RP 주입을 계산하지 않습니다. 사건 기록은 유지하므로 다시 ON이면 기존 사건까지 결정적 난수로 재계산됩니다. 이미 진행 중인 채팅에서는 먼저 백업을 권장합니다.</p>
  <hr/><div class="abop-title">월드 인포 약물 안내</div>
  ${worldInfoDrugReferenceHtml()}
  <hr/><div class="abop-title">기본 임신 확률 (%)</div>${Object.entries(m.config.rate).map(([k,v])=>`<label class="abop-number">${html(rateLabel(k))} <input type="number" min="0" max="100" step="1" data-rate="${k}" value="${fmt(v*100)}" /></label>`).join('')}<hr/><div class="abop-title">약물 시뮬레이션 확률 (%)</div>
  <p class="abop-muted">세계관 설정용 가상 확률입니다. 현실 의학에서 사용하는 실제 약물의 효과·복용법을 의미하지 않습니다.</p>
  ${[['oralContraceptiveEffectiveness','일반 피임약 유효 중 임신 위험 감소'],['emergencyContraceptiveReduction','72시간 이내 응급 피임 위험 감소'],['longSuppressantSuccess','장기 억제제 배란 억제 성공']].map(([key,label])=>`<label class="abop-number">${label} <input type="number" min="0" max="100" step="1" data-probability="${key}" value="${fmt((m.config[key]??DEFAULT_CONFIG[key])*100)}" /></label>`).join('')}
  <label class="abop-number">전체 부작용 발생 확률 배율 (%) <input type="number" min="0" max="300" step="5" data-probability="sideEffectScale" value="${fmt((m.config.sideEffectScale??1)*100)}" /></label>
  <p class="abop-muted">약물별 기본 부작용 확률: 경구 억제제 8% · 장기 억제제 12% · 응급 억제제 10% · 페로몬 차단제 4% · 일반 피임약 8% · 응급 피임약 10%. 배율은 개별 약물의 부작용 확률에만 적용됩니다.</p>
  <hr/><button data-action="openSetup">초기 프로필 셋업 열기</button><button data-action="reanalyze">최근 응답 재분석</button><button data-action="export">채팅 데이터 내보내기</button><p class="abop-muted">수동 변경은 자동 판독보다 우선합니다. 선택된 응답에 속한 분석 사건만 적용됩니다.</p></section>`;
}
function personCard(id,p,m,{embedded=false}={}){
 const own=engineOverrides(m)?.[id]||{};
 const options=(val,items)=>items.map(([k,v])=>`<option value="${k}" ${val===k?'selected':''}>${v}</option>`).join('');
 const canonicalABO=canonFor(m,id)?.secondary;
 const displayedABO=own.secondary||(['alpha','beta','omega'].includes(canonicalABO)?canonicalABO:'unknown');
 return `<section class="abop-frame abop-person${embedded?' abop-person-embedded':''}">${embedded?'':`<header><span class="abop-icon">${id==='user'?'◆':'◇'}</span> ${id==='char'||id==='user'?id.toUpperCase():'NPC'} <small>${id==='char'?'캐릭터':id==='user'?'페르소나':multiV2(m)?'동시 추적':'등록 NPC'}</small></header>
 <div class="abop-title">${html(p.name)}</div>`}
 <div class="abop-fields"><label>성별<select data-person="${id}" data-field="sex">${options(p.sex,[['unknown','미설정'],['male','남성'],['female','여성'],['nonbinary','기타']])}</select></label>
 <label>알파·베타·오메가<select data-person="${id}" data-field="secondary">${options(displayedABO,[['unknown','미설정 · AI 제안 받기'],['alpha','알파'],['beta','베타'],['omega','오메가']])}</select></label>
 <label>신체 유형<select data-person="${id}" data-field="anatomy">${options(p.anatomy||anatomyDefault(p.sex,p.secondary),anatomyChoices(p.sex,p.secondary))}</select></label>
 <label>러트/히트 상태<select data-person="${id}" data-field="cycleMode">${options(cycleMode(p),[['enabled','사용 · 현재 주기 계산'],['disabled','사용 안 함 · 추적 중지'],['absent','생리적으로 없음'],['unset','미설정 · 판단 보류']])}</select></label></div>
 <div class="abop-savebar"><small>항목 변경 시 자동 저장됩니다. 자동 배정된 ABO도 확정할 수 있습니다.</small><button type="button" data-action="saveABO" data-role="${id}">ABO 선택 저장</button></div>
 <details class="abop-advanced"><summary>기초 상태값 · 직접 수정</summary><p class="abop-muted">현재 수치는 기초값에 주기·복용·부작용·명시된 서사 상태를 반영한 가상 지표입니다. 이전 버전의 일괄 70/50은 자동으로 고정하지 않습니다.</p><div class="abop-fields"><label>기초 컨디션 (0~100)<input type="number" min="0" max="100" step="1" data-person="${id}" data-field="baseCondition" value="${fmt(p.vitalBaseline.condition)}" /></label><label>기초 페로몬 (0~100)<input type="number" min="0" max="100" step="1" data-person="${id}" data-field="basePheromone" value="${fmt(p.vitalBaseline.emission)}" /></label></div><p class="abop-muted">기초 산정: ${html(localizedText('status',id,'baseline',p.vitalBaseline.source||'',p.vitalBaseline.source||'개별 기초 추정'))}</p></details>
 <div class="abop-meterlabel">현재 컨디션 <b>${fmt(p.body.condition)}</b></div><div class="abop-meter"><i style="width:${clamp(p.body.condition,0,100)}%"></i></div>
 <div class="abop-meterlabel">현재 페로몬 발산 <b>${fmt(p.pheromone.emission)}</b></div><div class="abop-meter mint"><i style="width:${clamp(p.pheromone.emission,0,100)}%"></i></div>
 <div class="abop-tagrow"><span>${p.cycle.enabled?html(cyclePhaseLabel(p.cycle.phase)):html(cycleModeLabel(cycleMode(p)))}</span>${p.menstruation.phase==='menstruating'?'<span class="abop-menses-tag">● 월경 중</span>':''}<span>${html(({alpha:'알파',beta:'베타',omega:'오메가'})[displayedABO]||'미설정 · AI 제안 대기')}</span><span>${p.bondWith?'결합 ♥':'미결합'}</span></div>
 <div class="abop-muted">각인 상대: ${html((p.bondPartners||[]).map(pid=>state.people[pid]?.name||pid).join(', ')||'없음')} · ${html(cycleModeLabel(cycleMode(p)))}</div>
 ${bondEffects(state,id)?`<div class="abop-muted">각인 페로몬: 상대 ${bondEffects(state,id).partnerScentSensitivity>=0?'+':''}${bondEffects(state,id).partnerScentSensitivity} · 타인 ${bondEffects(state,id).otherScentSensitivity} · 불쾌감 +${bondEffects(state,id).otherScentDiscomfort} · 실제 민감도(상대/타인) ${effectivePheromoneResponse(state,id).partnerSensitivity}/${effectivePheromoneResponse(state,id).otherSensitivity} · 분리 스트레스 (기본/현재 히트·러트) ${bondSeparationStress(state,id,{separated:true}).total}</div>`:''}
 <div class="abop-muted">지속 상태: ${p.medication.filter(x=>x.until>=state.clockHours).map(x=>html(drugLabel(x.drug))).join(', ')||'없음'}</div>
 ${p.anatomy==='custom'?`<label class="abop-fieldlabel">특수 생식 구조<textarea data-person="${id}" data-field="anatomyDetail" rows="2" placeholder="구조 설명">${html(p.anatomyDetail||'')}</textarea></label>`:''}
 ${p.sex==='female'&&p.secondary==='alpha'?`<details class="abop-advanced"><summary>여성 Alpha · 가상 생식기관</summary><label class="abop-fieldlabel">생식기관·전달 경로 설명<textarea data-person="${id}" data-field="inseminationOrgan" rows="2" placeholder="외형과 별도로 임신 능력 유지">${html(p.inseminationOrgan||'')}</textarea></label></details>`:''}
 </section>`;
}
/** Keep the mobile dialog wholly inside the *visible* viewport. On iOS Safari,
 * 100vh can extend behind browser controls; visualViewport tracks that space. */
function syncTrackerViewport(){
 const node=el('abop-panel');if(!node)return;
 const v=window.visualViewport;
 const width=v?.width||window.innerWidth;
 const height=v?.height||window.innerHeight;
 const left=v?.offsetLeft||0;
 const top=v?.offsetTop||0;
 node.style.setProperty('--abop-viewport-width',`${Math.max(1,Math.round(width))}px`);
 node.style.setProperty('--abop-viewport-height',`${Math.max(1,Math.round(height))}px`);
 node.style.setProperty('--abop-viewport-left',`${Math.max(0,Math.round(left))}px`);
 node.style.setProperty('--abop-viewport-top',`${Math.max(0,Math.round(top))}px`);
}
// Re-rendering replaces every field, and an analysis can finish while the user is still typing.
// Fields without an autosave, unchecked review rows and the focused field are carried over.
const DRAFT_FIELDS='#abop-npc-name,#abop-npc-aliases,#abop-npc-description,[id^="abop-newpref-"],#abop-hours,select[id^="abop-drug-"]';
let shownPreview={time:null,history:null,chatId:null},composing=false,renderLater=false;
function clearDrafts(...ids){for(const id of ids){const node=el(id);if(node)node.value='';}}
function takeDrafts(root){
 const fields=[...root.querySelectorAll(DRAFT_FIELDS)].filter(x=>x.value).map(x=>[x.id,x.value]);
 const off=name=>[...root.querySelectorAll(`input[${name}]:not(:checked)`)].map(x=>x.getAttribute(name));
 const a=document.activeElement;let focus=null;
 if(a&&root.contains(a)&&a.matches('input:not([type="checkbox"]),textarea')){
  const attrs=[...a.attributes].filter(x=>x.name==='id'||x.name.startsWith('data-')).map(x=>`[${x.name}="${CSS.escape(x.value)}"]`).join('');
  let range=null;try{range=[a.selectionStart,a.selectionEnd];}catch{}
  if(attrs)focus={selector:a.tagName.toLowerCase()+attrs,value:a.value,changed:a.value!==a.defaultValue,range};
 }
 return {fields,focus,syncOff:shownPreview.time&&shownPreview.time===timeSyncPreview?off('data-sync-index'):[],historyOff:shownPreview.history&&shownPreview.history===historyStatePreview?off('data-history-state'):[]};
}
function putDrafts(root,d){
 for(const [id,value] of d.fields){const node=el(id);if(node&&root.contains(node))node.value=value;}
 for(const [name,list] of [['data-sync-index',d.syncOff],['data-history-state',d.historyOff]])for(const v of list){const node=[...root.querySelectorAll(`input[${name}]`)].find(x=>x.getAttribute(name)===v);if(node)node.checked=false;}
 const f=d.focus,node=f&&root.querySelector(f.selector);if(!node)return;
 if(f.changed&&node.value!==f.value){
  node.value=f.value;
  // A value set from code does not raise change on blur, so an autosave field would lose it.
  if(!node.matches(DRAFT_FIELDS))node.addEventListener('blur',()=>{if(node.isConnected&&node.value!==node.defaultValue)node.dispatchEvent(new Event('change',{bubbles:true}));},{once:true});
 }
 node.focus({preventScroll:true});try{if(f.range?.[0]!=null)node.setSelectionRange(...f.range);}catch{}
}
function render(){
 const root=el('abop-panel');if(!root)return;
 // Replacing the field in the middle of Hangul/Hanzi composition would break the character being typed.
 if(panelOpen&&composing){renderLater=true;return;}
 renderLater=false;
 // Drafts belong to the chat they were typed in.
 const drafts=panelOpen&&(!shownPreview.chatId||shownPreview.chatId===S()?.chatId)?takeDrafts(root):null;
 const previousScroll=root.querySelector('.abop-main')?.scrollTop||0;
 root.classList.toggle('abop-visible',panelOpen);
 if(panelOpen)syncTrackerViewport();
 const m=meta(false);
 const theme=m?.config?.uiTheme||'auto';
 root.dataset.theme=theme==='light'||theme==='dark'?theme:(window.matchMedia?.('(prefers-color-scheme: dark)')?.matches?'dark':'light');
 root.innerHTML=translateHtml(`<div class="abop-window"><div class="abop-top"><span class="abop-brandmark" aria-hidden="true"></span><strong>그날의 사정 <small>ON THAT DAY</small></strong><span class="abop-version">v1.3.1</span><button title="테마 전환" aria-label="테마 전환" data-action="themeCycle" class="abop-theme-button">◐</button><button title="닫기" aria-label="닫기" data-action="close">✕</button></div>
 <div class="abop-shell"><nav class="abop-nav">${[['status','상태','▦'],['setup','초기 설정','◈'],['cycles','주기','◷'],['fertility','임신','✦'],['preferences','취향','♥'],['scenes','장면','▣'],['settings','설정','⚙']].map(([id,label,icon])=>`<button data-tab="${id}" class="${tab===id?'selected':''}"><span>${icon}</span><small>${label}</small></button>`).join('')}</nav>
 <main class="abop-main"><div class="abop-subhead"><span>◈ ${({'status':'상태','setup':'초기 설정','cycles':'주기','fertility':'임신','preferences':'취향','scenes':'장면','settings':'설정'}[tab]||tab.toUpperCase())} / ${html(S()?.chatId?'현재 채팅':'채팅 없음')}</span><span class="abop-dot">● ${working?'분석 중':'준비됨'}</span></div>${selectedSection()}</main></div><footer class="abop-statusbar" id="abop-statusline" role="status" aria-live="polite">${html(status)}</footer></div>`);
 if(drafts)putDrafts(root,drafts);
 shownPreview={time:timeSyncPreview,history:historyStatePreview,chatId:S()?.chatId||null};
 const scrollArea=root.querySelector('.abop-main');if(scrollArea)scrollArea.scrollTop=previousScroll;
}
function openTrackerPanel(){
 panelOpen=true;
 syncTrackerViewport();
 refresh();
 requestAnimationFrame(()=>el('abop-panel')?.querySelector('[data-action="close"]')?.focus({preventScroll:true}));
}
function buildUI(){
 // Remove a surviving old floating launcher if extensions hot-reload in place.
 el('abop-open')?.remove();
 if(!el('abop-panel')){
  const panel=document.createElement('div');panel.id='abop-panel';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label',translateText('그날의 사정'));panel.addEventListener('click',handlePanelClick);panel.addEventListener('change',handlePanelChange);panel.addEventListener('toggle',handlePanelToggle,true);
  panel.addEventListener('compositionstart',()=>{composing=true;});panel.addEventListener('compositionend',()=>{composing=false;if(renderLater)setTimeout(render);});document.body.appendChild(panel);
 }
 if(!window.__abopViewportListenerInstalled){
  window.__abopViewportListenerInstalled=true;
  window.addEventListener('resize',syncTrackerViewport,{passive:true});
  window.visualViewport?.addEventListener('resize',syncTrackerViewport,{passive:true});
  window.visualViewport?.addEventListener('scroll',syncTrackerViewport,{passive:true});
  document.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||!panelOpen)return;
   panelOpen=false;render();
  });
 }
 syncTrackerViewport();
 const ready=()=>{
  const result=mountExtensionLaunchers(document,openTrackerPanel,translateText);
  return result.menu&&result.settings;
 };
 if(ready())return;
 // The host may inject its extension menu after an extension script is loaded.
 // Observe only briefly, to avoid a persistent observer during roleplay.
 if(typeof MutationObserver==='function'){
  const observer=new MutationObserver(()=>{if(ready())observer.disconnect();});
  observer.observe(document.body,{childList:true,subtree:true});
  setTimeout(()=>{observer.disconnect();ready();},15000);
 }else{
  setTimeout(ready,500);
  setTimeout(ready,2000);
 }
}
// <details> open state survives re-render (toggle does not bubble, so it is captured).
function handlePanelToggle(e){
 const key=e.target?.dataset?.openKey;if(!key)return;
 if(e.target.open){openKeys.add(key);closedKeys.delete(key);}else{openKeys.delete(key);closedKeys.add(key);}
}
async function handlePanelChange(e){
 const t=e.target;
 if(t.hasAttribute('data-ui-language')){extension_settings[LANGUAGE_SETTINGS_KEY]=setLanguage(t.value);saveSettingsDebounced();mountExtensionLaunchers(document,openTrackerPanel,translateText);el('abop-panel')?.setAttribute('aria-label',translateText('그날의 사정'));refresh();return;}
 const m=meta();if(!m)return;
 if(t.hasAttribute('data-history-state')){
  const node=el('abop-history-projection');
  if(node)node.innerHTML=translateHtml(projectedHistoryStateHtml(m,new Set([...el('abop-panel').querySelectorAll('[data-history-state]:checked')].map(x=>x.dataset.historyState))));
  return;
 }
 if(t.hasAttribute('data-npc-search')){npcSearch=t.value;render();return;}
 if(t.id==='abop-npc-select'){npcPreviewId=t.value;render();return;}
 if(t.hasAttribute('data-theme-choice')){m.config.uiTheme=t.value;
 }else if(t.dataset.proposalCheck){const field=m.initialProposal?.roles?.[t.dataset.proposalCheck]?.fields?.[Number(t.dataset.i)];if(field)field.checked=t.checked;
 }else if(t.dataset.proposalValue){
  const role=t.dataset.proposalValue,rec=m.initialProposal?.roles?.[role],f=rec?.fields?.[Number(t.dataset.i)];
  if(f){
   if(typeof f.value==='number'){const n=Number(t.value);if(!Number.isFinite(n)||t.value.trim()===''||n<0||n>100)return setStatus('기초 수치는 0~100으로 입력하세요');f.value=Math.round(n);}
   else f.value=typeof f.value==='boolean'?t.value==='true':t.value;
   if(['sex','secondary','anatomy'].includes(f.key)){
    const source=effectiveCanon(m)?.[role]||{},manual=effectiveOverrides(m)?.[role]||{};
    const sex=(['male','female','nonbinary'].includes(manual.sex)?manual.sex:null)||rec.fields.find(x=>x.key==='sex')?.value||source.sex||'unknown';
    const abo=manual.secondary||rec.fields.find(x=>x.key==='secondary')?.value||source.secondary||'unknown';
    const anatomy=rec.fields.find(x=>x.key==='anatomy');
    if(anatomy&&!Object.hasOwn(manual,'anatomy')){
     if(f.key==='anatomy')anatomy.source='user_edited';
     else if(!anatomyChoices(sex,abo).some(([value])=>value===anatomy.value)){
      anatomy.value=anatomyChoices(sex,abo)[0]?.[0]||anatomyDefault(sex,abo);
      anatomy.source='arbitrary';anatomy.reason='제2성별·성별 변경에 따라 허용된 ABO 신체 유형 후보군에서 다시 선택했다.';
     }
    }
    alignInitialPhysiologyProposal(rec,{source,manual});
   }
  }
 }else if(t.dataset.prefCheck){const pref=m.initialProposal?.roles?.[t.dataset.prefCheck]?.[t.dataset.kind]?.[Number(t.dataset.i)];if(pref)pref.checked=t.checked;
 }else if(t.dataset.prefId){
  const pref=m.initialProposal?.roles?.[t.dataset.prefId]?.[t.dataset.kind]?.[Number(t.dataset.i)];
  if(pref){
   const original=pref.id, shown=preferenceDisplayLabel(pref,prefTranslations(m)), edited=String(t.value||'').trim();
   pref.id=edited===shown?original:preferenceIdFromEdit(edited,original,pref.label);
   if(edited!==shown){pref.label=hasUserLabelScript(edited)?edited:'';const saved=prefTranslations(m);if(Object.hasOwn(saved,original)){const next={...saved};delete next[original];setPrefTranslations(m,next);}}
  }
 }else if(t.dataset.prefLevel){const pref=m.initialProposal?.roles?.[t.dataset.prefLevel]?.confirmed?.[Number(t.dataset.i)];if(pref&&LEVELS.some(x=>x[0]===t.value))pref.level=t.value;
 }else if(t.dataset.prefAttitude){const d=m.initialProposal?.roles?.[t.dataset.prefAttitude];if(d)d.attitude=t.value;
 }else if(t.dataset.prefAttitudeCheck){const d=m.initialProposal?.roles?.[t.dataset.prefAttitudeCheck];if(d)d.useAttitude=t.checked;
 }else if(t.dataset.person){
  const id=t.dataset.person,field=t.dataset.field;
  let value=field==='cycleEnabled'?t.value==='true':t.value;
  if(['baseCondition','basePheromone'].includes(field)){
   const n=Number(t.value);if(!Number.isFinite(n)||t.value.trim()===''||n<0||n>100)return setStatus('기초 수치는 0~100으로 입력하세요');value=Math.round(n);
  }
  if(field==='secondary'&&value==='unknown')delete currentRoleOverrides(m,id).secondary;
  else currentRoleOverrides(m,id)[field]=value;
 }else if(t.dataset.config){m.config[t.dataset.config]=!!t.checked;
 }else if(t.dataset.postprocess){
  if(t.dataset.postprocess==='mode')saveSharedAnalysisSetting('postprocessMode',t.value);
  else if(t.dataset.postprocess==='connection')saveSharedAnalysisSetting('postprocessConnection',t.value);
  else return;
 }else if(t.hasAttribute('data-postprocess-scope')){
  const scope=t.dataset.postprocessScope;
  if(!POSTPROCESS_SCOPES.includes(scope))return;
  const previous=postprocessSettings().scopes;
  saveSharedAnalysisSetting('postprocessScopes',t.checked?[...new Set([...previous,scope])]:previous.filter(x=>x!==scope));
 }else if(t.hasAttribute('data-connection')){
  saveSharedAnalysisSetting('analysisConnection',t.value);
 }else if(t.dataset.custom){
  saveSharedAnalysisSetting(t.dataset.custom,t.dataset.custom==='setupMaxTokens'?normalizeSetupOutputTokens(t.value):t.dataset.custom==='analysisMaxTokens'?normalizeAnalysisOutputTokens(t.value):t.value.trim());
 }else if(t.hasAttribute('data-secret')){
  // Never write keys to metadata, world info, backups, or console logs.
  sessionApiKey=t.value.trim();t.value='';setStatus(sessionApiKey?'임시 API 키가 메모리에 등록됨':'임시 API 키가 비어 있음');
 }else if(t.dataset.rate){m.config.rate[t.dataset.rate]=clamp(Number(t.value)/100,0,1);
 }else if(t.dataset.probability){const key=t.dataset.probability;if(!['oralContraceptiveEffectiveness','emergencyContraceptiveReduction','longSuppressantSuccess','sideEffectScale'].includes(key))return;const n=Number(t.value),max=key==='sideEffectScale'?300:100;if(!Number.isFinite(n)||n<0||n>max)return setStatus(`확률 설정 범위: 0~${max}%`);m.config[key]=n/100;
 }else return;
 const saved=(t.hasAttribute('data-connection')||t.dataset.custom||t.dataset.postprocess||t.hasAttribute('data-postprocess-scope'))?true:await persist();refresh();
 if(t.dataset.person)setStatus(saved?`${multiV2(m)?(state?.people?.[t.dataset.person]?.name||t.dataset.person):t.dataset.person.toUpperCase()} ${t.dataset.field==='secondary'?'ABO':'설정'} 변경 자동 저장 완료`:'채팅 설정 저장 실패 · 콘솔 확인');
}
// Ask which message the event belongs to, record it there, and report where it landed.
async function recordManualAt(events,label){
 const where=askMessageIndex();if(where.cancel)return false;
 const done=await addManualEvents(events,where.index);if(!done)return false;
 setStatus(`${label} · #${done.index} 응답에 기록됨`);return true;
}
async function addManualEvents(events,atIndex=null){
 const m=meta(),src=atIndex==null?sourceForCurrent():sourceAtIndex(atIndex);syncCanon();if(!m||!src)return setStatus(atIndex==null?'먼저 대화를 시작하세요':`#${atIndex} 이후에 기록할 응답 메시지가 없습니다`);
 if(!currentNpcReady(m))return setStatus(multiV2(m)?'먼저 동시 추적 명단에 NPC를 추가하세요':'먼저 CHAR 추적 NPC를 선택하세요');
 if(multiV2(m)){
  // v2: every manual event goes to the unified ledger (person IDs are already user/npc:ID).
  const ledger=npcTracking(m).multiLedger??={},key=src.key,old=ledger[key];
  if(old?.personaId&&old.personaId!==m.userPersonaIdentity)return setStatus('이 응답은 이전 USER 페르소나의 기록입니다. 새 응답 뒤에 사건을 기록하세요.');
  const rows=events.map((e,i)=>({...e,id:`${key}/manual:${Date.now()}:${i}`,...(e.kind==='bond'?{allowMultipleAtCreation:m.config.asymmetricBond===true}:{})}));
  ledger[key]=appendManualRecord(old,rows,m.userPersonaIdentity);
  const saved=await persist();refresh();
  return saved?{index:src.i}:false;
 }
 const key=src.key,target=selectedNpcId(m),ledger=currentCharLedger(m);let rec=ledger[key]||{analyzed:false,events:[],manual:[]};
 if(rec.personaId&&rec.personaId!==m.userPersonaIdentity)return setStatus('이 응답은 이전 USER 페르소나의 기록입니다. 새 응답 뒤에 사건을 기록하세요.');
 const rows=events.map((e,i)=>({...e,id:`${key}/manual:${Date.now()}:${i}`,...(e.kind==='bond'?{allowMultipleAtCreation:m.config.asymmetricBond===true}:{})}));
 if(target!==MAIN_TARGET){
  const shared=rows.filter(sharedEvent),local=rows.filter(e=>!sharedEvent(e));
  if(shared.length){const base=m.ledger[key]||{events:[],manual:[]};base.events??=[];base.manual??=[];base.events.push(...shared);base.manual.push(...shared);base.personaId=m.userPersonaIdentity;m.ledger[key]=base;}
  rec.manual.push(...local);rec.events.push(...local);
 }else{rec.manual.push(...rows);rec.events.push(...rows);}
 rec.personaId=m.userPersonaIdentity;ledger[key]=rec;const saved=await persist();refresh();
 return saved?{index:src.i}:false;
}
async function handlePanelClick(e){
 const t=e.target.closest('button');if(!t)return;
 if(t.dataset.tab){tab=t.dataset.tab;render();const a=el('abop-panel')?.querySelector('.abop-main');if(a)a.scrollTop=0;return;}
 const act=t.dataset.action;if(!act)return;
 if(act==='close'){panelOpen=false;render();return;}
 if(act==='personFilter'){personFilter=t.dataset.target||FILTER_ALL;render();return;}
 if(act==='themeCycle'){const m=meta();m.config.uiTheme=m.config.uiTheme==='dark'?'light':'dark';await persist();refresh();return;}
 if(act==='singleNpc'){await switchNpc(MAIN_TARGET);return;}
 if(act==='multiNpc'){const m=meta(),t=npcTracking(m);if(m.initialProposal)t.pending[MAIN_TARGET]=m.initialProposal;t.mode='multi';t.activeId=t.activeId===MAIN_TARGET?'':t.activeId;
  // v2 keeps a setup target among the roster so the setup tab is usable right away.
  if(isMultiV2(t)&&!t.targets[t.activeId])t.activeId=t.roster?.find(id=>t.targets[id])||'';
  m.initialProposal=t.pending[t.activeId]||null;await persist();refresh();setStatus(isMultiV2(t)?`다인 봇 · 동시 추적 ${rosterPersonIds(t).length}명`:'다인 봇 모드 · NPC를 선택하거나 직접 추가하세요');return;}
 if(act==='upgradeMulti'){
  if(working)return setStatus('진행 중인 분석이 끝난 뒤 전환하세요');
  const m=meta(),t=npcTracking(m);if(isMultiV2(t))return;
  if(!uiConfirm(`여러 NPC 동시 추적(최대 ${ROSTER_LIMIT}명)으로 전환할까요?\n\n· 지금까지 NPC별로 따로 쌓인 분석 기록을 하나로 합칩니다. 원래 기록은 백업으로 남습니다.\n· 기록이 있는 NPC와 현재 대상이 명단에 들어갑니다(최대 ${ROSTER_LIMIT}명).\n· 전환 후에는 한 번의 분석 호출로 장면에 등장한 인물을 함께 분석합니다.`))return;
  const before=structuredClone(t);
  const {tracking,report}=upgradeTracking(t,m.ledger||{});
  m.npcTracking=tracking;
  if(!tracking.targets[tracking.activeId])tracking.activeId=tracking.roster[0]||'';
  if(!await persist()){m.npcTracking=before;refresh();return setStatus('동시 추적 전환 저장 실패 · 이전 상태 유지');}
  refresh();setStatus(`동시 추적 전환 완료 · 명단 ${report.roster.length}명 · 옮긴 NPC 사건 ${report.events}건${report.overflow?` · 기록이 있는 NPC ${report.overflow}명은 명단 초과로 저장만 유지`:''}`);return;
 }
 if(act==='rosterRemove'||act==='setupTarget'){
  const m=meta(),tr=npcTracking(m),id=t.dataset.target;
  if(!isMultiV2(tr)||!tr.targets[id])return;
  if(working)return setStatus('진행 중인 분석이 끝난 뒤 변경하세요');
  if(act==='rosterRemove'){
   if(!uiConfirm(`${tr.targets[id].name}을(를) 동시 추적 명단에서 뺄까요? 분석 기록은 지우지 않으며, 다시 추가하면 그대로 반영됩니다.`))return;
   tr.roster=removeFromRoster(tr.roster,id);
   if(tr.activeId===id)clearProposalOnTargetChange(m,tr.roster[0]||'');
  }else{clearProposalOnTargetChange(m,id);tab='setup';}
  await persist();refresh();setStatus(act==='rosterRemove'?`명단에서 뺌 · 동시 추적 ${rosterPersonIds(tr).length}명`:`초기 설정 대상: ${tr.targets[id].name}`);return;
 }
 if(act==='scanNPCs'){await scanNpcSources();return;}
 if(act==='scanNPCsAI'){await scanNpcWithAI();return;}
 if(act==='selectNpc'){
  const id=el('abop-npc-select')?.value,m=meta();if(!id)return setStatus('NPC를 먼저 선택하세요');
  const t=npcTracking(m),candidate=npcCandidates.find(x=>x.id===id);
  if(!t.targets[id]&&candidate)t.targets[id]={...npcCanon(candidate),overrides:{}};
  if(isMultiV2(t))return addRosterTarget(m,id);
  await switchNpc(id);return;
 }
 if(act==='addNpc'){
  const m=meta(),name=el('abop-npc-name')?.value,description=el('abop-npc-description')?.value;
  const aliases=(el('abop-npc-aliases')?.value||'').split(',').map(x=>x.trim()).filter(Boolean);
  let target;try{target=namedTarget(name,description,'직접 추가',aliases);}catch(e){return setStatus(e.message);}
  const t=npcTracking(m);if(t.targets[target.id])return setStatus('이미 추가된 NPC입니다. 목록에서 해당 인물을 선택해 주세요');
  t.targets[target.id]={...target,overrides:{}};
  clearDrafts('abop-npc-name','abop-npc-aliases','abop-npc-description');
  if(isMultiV2(t))return addRosterTarget(m,target.id);
  await switchNpc(target.id);return;
 }
 if(act==='registerBondNpc'){
  if(multiV2(meta()))return setStatus('동시 추적에서는 NPC를 명단에 추가해 주세요. 명단 밖 인물의 사건은 계산하지 않습니다.');
  const raw=uiPrompt('고유 NPC ID (영문/숫자/밑줄/하이픈, 2~48자)','');
  if(raw===null)return;
  if(!/^[a-z0-9_-]{2,48}$/i.test(raw))return setStatus('유효한 NPC ID가 아닙니다');
  const personId=`npc:${raw.toLowerCase()}`;
  if(branchState()?.people[personId])return setStatus('동일 NPC ID가 이미 등록되어 있습니다');
  const name=uiPrompt('NPC 이름','');if(!name?.trim())return;
  const secondary=uiPrompt('ABO: alpha / omega / beta','omega');
  if(!['alpha','omega','beta'].includes(secondary))return;
  await addManualEvents([{kind:'npc_register',person:personId,name:name.trim(),secondary}]);
  setStatus('NPC 등록 완료');return;
 }
 if(act==='manualBond'){
  const kind=uiPrompt('사건: bond (각인) / bond_loss (상실)','bond');
  if(!['bond','bond_loss'].includes(kind))return;
  const v2=multiV2(meta()),s=branchState();
  const idHint=v2?Object.entries(s.people).map(([id,p])=>`${id} = ${p.name}`).join('\n'):'char / user / 등록된 npc:ID';
  const firstNpc=Object.keys(s.people).find(id=>id!=='user')||'char';
  const actor=uiPrompt(`알파 ID\n${idHint}`,v2?firstNpc:'char');
  const target=uiPrompt(`오메가 ID\n${idHint}`,'user');
  if(!s.people[actor]||!s.people[target]||actor===target)return setStatus('등록된 인물 ID를 입력하세요');
  if(v2&&actor!=='user'&&target!=='user')return setStatus('동시 추적에서는 USER와 NPC 사이의 각인만 기록합니다');
  if(kind==='bond'){
   if(s.people[actor].secondary!=='alpha'||s.people[target].secondary!=='omega')return setStatus('각인은 알파 → 오메가만 가능합니다');
   if(!uiConfirm('알파가 오메가의 목덜미 페로몬선을 실제로 물어 각인이 성립했습니까?'))return;
   const where=askMessageIndex();if(where.cancel)return;
   const done=await addManualEvents([{kind:'bond',actor,target,person:actor,partner:target,biteLocation:'pheromone_nape',biteConfirmed:true}],where.index);
   if(!done)return;
   setStatus(`각인 사건 저장 완료 · #${done.index} 응답에 기록됨`);return;
  }else{
   const cause=uiPrompt('상실 원인: surgery / drug_adverse / death','surgery');
   if(!['surgery','drug_adverse','death'].includes(cause))return;
   if(!uiConfirm('각인 상실 사건이 서사에서 실제로 발생했습니까?'))return;
   const where=askMessageIndex();if(where.cancel)return;
   const done=await addManualEvents([{kind:'bond_loss',person:actor,partner:target,cause}],where.index);
   if(!done)return;
   setStatus(`각인 상실 사건 저장 완료 · #${done.index} 응답에 기록됨`);return;
  }
 }
 if(act==='clearFixedField'||act==='resetInitialProfile'){
  if(working||postprocessBusy)return setStatus('진행 중인 분석·후처리가 끝난 뒤 초기화하세요.');
  const m=meta(),role=t.dataset.role;
  if(!m||!['char','user','both'].includes(role))return;
  const field=act==='clearFixedField'?el(`abop-clear-field-${role}`)?.value:null;
  if(act==='clearFixedField'&&!field)return setStatus('해제할 고정 항목을 선택해 주세요.');
  const message=field?`${role.toUpperCase()}의 ${field} 고정을 해제할까요?`:`${role==='both'?'CHAR + USER':role.toUpperCase()}의 초기 프로필 설정을 초기화할까요? RP 기록과 분석 사건은 삭제되지 않습니다.`;
  if(!uiConfirm(message))return;
  const before=structuredClone({overrides:m.overrides,canon:m.canon,profileInitialized:m.profileInitialized,initialProposal:m.initialProposal,personaProfiles:m.personaProfiles,npcTracking:m.npcTracking});
  let n=0;
  try{n=resetProfileChoices(m,{role,field,target:selectedNpc(m)});}catch(err){return setStatus(err.message);}
  if(!await persist()){
   Object.assign(m,before);refresh();return setStatus('프로필 초기화 저장 실패 · 이전 설정 복원');
  }
  refresh();setStatus(field?`고정 해제 완료 · ${role.toUpperCase()} ${field}`:`초기 프로필 설정 초기화 완료 · ${n}개 수동 고정 해제`);return;
 }
 if(act==='recordMenstruationStart'||act==='recordMenstruationEnd'){
  if(working)return setStatus('진행 중인 분석이 끝난 뒤 기록하세요.');
  const role=t.dataset.role,s=branchState();
  if(!trackedRole(meta(),role)||!s?.people?.[role]?.menstruation.enabled)return setStatus('월경 추적이 활성화된 대상만 기록할 수 있습니다.');
  const isEnd=act==='recordMenstruationEnd';
  if(isEnd&&cycleForecast(s.people[role],s.clockHours,s.seed).menstruationStatus!=='active')return setStatus('현재 월경 중인 기록이 없습니다.');
  const who=multiV2(meta())?s.people[role].name:role.toUpperCase();
  if(!uiConfirm(`${who}의 월경 ${isEnd?'종료':'시작'}를 기록할까요? (다음 창에서 기록할 메시지를 고를 수 있습니다)`))return;
  await recordManualAt([{kind:isEnd?'menstruation_end':'menstruation_start',person:role}],`${who} 월경 ${isEnd?'종료':'시작'} 사건 기록 완료`);return;
 }
 if(act==='resetPostprocessCache'){
  if(postprocessBusy||working)return setStatus('진행 중인 후처리가 끝난 뒤 초기화하세요.');
  const m=meta();if(!m)return;
  if(!uiConfirm('이 채팅의 한국어 후처리 번역 캐시를 초기화할까요? 원본 사건·취향·장면은 유지되며, 다시 번역하면 API 비용이 발생할 수 있습니다.'))return;
  const backup=m.displayPostprocessCache||{};
  m.displayPostprocessCache={};
  if(!await persist()){m.displayPostprocessCache=backup;return setStatus('번역 캐시 초기화 저장 실패');}
  for(const key of [...autoPostprocessFailures])if(key.startsWith(`${S().chatId}:`))autoPostprocessFailures.delete(key);
  refresh();setStatus('현재 채팅의 후처리 번역 캐시 초기화 완료');return;
 }
 if(act==='cancelPostprocess'){postprocessCancel=true;setStatus('진행 중인 요청이 완료된 뒤 후처리를 중단합니다. 원본 데이터는 변경되지 않습니다.');return;}
 if(act==='postprocessExisting'){await runDisplayPostprocess();return;}
 if(act==='translatePreferences'){
  const m=meta();if(!m||!state||working)return;
  const sourceChat=S().chatId,sourcePersona=m.userPersonaIdentity,sourceNpc=trackKey(m);
  const prefs=Object.values(state.people).flatMap(p=>[...(p.preferences?.confirmed||[]),...(p.preferences?.latent||[])]);
  const lang=outputLanguage();
  const items=localizationItems(prefs,prefTranslations(m,lang));
  if(!items.length)return setStatus('정리할 취향 항목이 없습니다');
  working=true;setStatus(`한국어 표시명 정리 중 · ${items.length}개 항목`);render();
  try{
   const translated={};
   for(let i=0;i<items.length;i+=30){
    const chunk=items.slice(i,i+30);
    setStatus(`한국어 표시명 정리 중 · ${Math.min(i+chunk.length,items.length)}/${items.length}개`);
    const raw=await analysisRequest(preferenceLocalizationSystem(lang),localizationPrompt(chunk,lang),Math.max(900,chunk.length*55));
    Object.assign(translated,parseLocalizationOutput(raw,chunk,lang));
   }
   if(S().chatId!==sourceChat||meta(false)!==m||m.userPersonaIdentity!==sourcePersona||trackKey(m)!==sourceNpc){setStatus('채팅·페르소나가 변경되어 번역 결과를 적용하지 않았습니다');return;}
   if(!Object.keys(translated).length)throw new Error('검증을 통과한 한국어 표시명이 없습니다');
   setPrefTranslations(m,{...prefTranslations(m,lang),...translated},lang);
   await persist();setStatus(`한국어 표시명 ${Object.keys(translated).length}개 정리 완료 · 원본 취향/등급 유지`);
  }catch(err){setStatus(`표시명 정리 실패: ${err.message||'모델 연결을 확인하세요'}`);}
  finally{working=false;refresh();}
  return;
 }
 if(act==='openSetup'){tab='setup';render();return;}
 if(act==='saveABO'){
  const role=t.dataset.role;if(!trackedRole(meta(),role))return;
  const m=meta();const selected=el('abop-panel')?.querySelector(`select[data-person="${role}"][data-field="secondary"]`)?.value;
  if(!['alpha','beta','omega'].includes(selected))return setStatus('ABO 선택값이 올바르지 않습니다');
  currentRoleOverrides(m,role).secondary=selected;
  const saved=await persist();refresh();setStatus(saved?`${multiV2(m)?(state?.people?.[role]?.name||role):role.toUpperCase()} ABO ${selected.toUpperCase()} 선택 저장 완료`:'ABO 설정 저장 실패 · 콘솔 확인');return;
 }
 if(act==='proposalSelectAll'){
  const m=meta(),proposal=m?.initialProposal;if(!proposal?.roles)return;
  const on=t.dataset.on==='1',roles=t.dataset.role==='all'?['char','user']:[t.dataset.role];
  for(const role of roles){
   const d=proposal.roles[role];if(!d)continue;
   const own=effectiveOverrides(m)?.[role]||{};
   // Fields the user pinned manually stay locked, exactly like their disabled checkboxes.
   for(const f of d.fields||[])if(!Object.hasOwn(own,f.key))f.checked=on;
   for(const kind of ['confirmed','latent'])for(const pref of d[kind]||[])pref.checked=on;
   d.useAttitude=on;
  }
  await persist();refresh();setStatus(on?'제안 항목을 전체 선택했습니다 (수동 고정 항목 제외)':'제안 항목 선택을 모두 해제했습니다');return;
 }
 if(act==='applyProposal'){await applyProfileProposal();return;}
 if(act==='addPref'){
  const role=t.dataset.role;
  if(!['char','user'].includes(role))return;
  const m=meta(),d=m?.initialProposal?.roles?.[role];if(!d)return;
  const input=el(`abop-newpref-${role}`);
  const tag=preferenceIdFromEdit(input?.value||'');
  if(!/^[\p{L}\p{N}_ -]{2,80}$/u.test(tag))return setStatus('취향 이름은 글자·숫자·공백·밑줄로 2~80자 입력하세요');
  if([...d.confirmed,...d.latent].some(p=>p.id.toLowerCase()===tag.toLowerCase()))return setStatus('이미 제안된 취향입니다');
  d.latent.push({id:tag,level:'latent',reason:'사용자가 직접 추가한 후보',source:'custom',checked:true});
  if(input)input.value='';
  await persist();refresh();setStatus(`새 취향 후보 추가: ${preferenceLabel(tag)}`);return;
 }

 if(act==='discardProposal'){const m=meta();m.initialProposal=null;await persist();refresh();setStatus('미적용 제안 폐기됨');return;}
 if(act==='refreshProfiles'){refresh();setStatus('연결 프로필 목록 새로고침 완료');return;}
 if(act==='clearKey'){sessionApiKey='';setStatus('임시 API 키 삭제됨');refresh();return;}
 if(act==='testConnection'){
  if(working)return;working=true;setStatus('분석 모델 연결 테스트 중…');render();
  try{const reply=await analysisRequest('Answer using only the word OK.','Connection test.',64);setStatus(`연결 성공 (${String(reply).trim().slice(0,48)})`);}
  catch(err){console.warn('[그날의 사정] connection test failed',readableProfileError(err));setStatus(`연결 실패: ${readableProfileError(err)} | ${profileErrorHint(err)}`);}
  finally{working=false;render();}return;
 }
 if(act==='cancelHistoryScan'){historyScanCancelled=true;setStatus('현재 AI 요청 완료 후 재분석을 중단합니다. 기존 데이터는 변경하지 않습니다.');return;}
 if(act==='previewHistoryState'){await previewHistoryState();return;}
 if(act==='cancelHistoryState'){historyStatePreview=null;render();setStatus('재분석 결과를 폐기했습니다. 기존 데이터 변경 없음');return;}
 if(act==='applyHistoryState'){
  if(working)return;
  const m=meta(),p=historyStatePreview,c=S();
  if(!m||!p||p.chatId!==c.chatId||p.personaId!==m.userPersonaIdentity||p.target!==trackKey(m)||!!p.multi!==multiV2(m)||p.fingerprint!==historySnapshot(c.chat||[])||p.canonFingerprint!==JSON.stringify(engineCanon(m))||p.bondMode!==(m.config.asymmetricBond===true))return setStatus('채팅·페르소나·추적 명단·각인 설정이 변경되어 재분석 미리보기를 다시 만들어야 합니다');
  const selectedIds=new Set([...el('abop-panel').querySelectorAll('[data-history-state]:checked')].map(x=>x.dataset.historyState));
  if(!selectedIds.size&&!(p.multi&&p.presence))return setStatus('적용할 사건을 선택하세요');
  if(p.multi){
   const tr=npcTracking(m),ledger=tr.multiLedger??={};
   const toApply=p.reviewed.pending.filter(x=>selectedIds.has(`${x.key}#${x.ordinal}`)&&!matchingHistoryExists(ledger,{},false,x));
   if(!toApply.length&&!p.presence)return setStatus('신규로 적용할 사건이 없습니다');
   if(!uiConfirm(`선택한 신규 사건 ${toApply.length}건${p.presence?`과 장면 등장 정보(${p.presence}개 메시지)`:''}를 현재 채팅 기록에 추가할까요? 기존 사건·수동 기록은 유지합니다.${p.reviewed.errors.length?` 분석 실패 ${p.reviewed.errors.length}개 메시지는 제외됩니다.`:''}`))return;
   const backup=structuredClone(ledger),prior=m.historyStateReviewInfo;
   try{
    const added=appendMultiHistorySelections({ledger,personaId:m.userPersonaIdentity,config:m.config,candidates:toApply,selectedIds:new Set(toApply.map(x=>`${x.key}#${x.ordinal}`))});
    // Scene presence is only added to messages that have none (never overwritten).
    const presence=applyHistoryPresence(ledger,p.sources,p.results,m.userPersonaIdentity);
    m.historyStateReviewInfo={appliedAt:new Date().toISOString(),count:added,presence,scanned:p.total,failed:p.reviewed.errors.length,chatId:c.chatId,target:p.target};
    if(!await persist())throw new Error('메타데이터 저장 실패');
    historyStatePreview=null;refresh();setStatus(`기존 채팅 상태 재분석 · 신규 사건 ${added}건 · 장면 등장 정보 ${presence}개 메시지 적용 완료`);
   }catch(err){tr.multiLedger=backup;m.historyStateReviewInfo=prior;refresh();setStatus(`재분석 적용 실패: ${err.message}`);}
   return;
  }
  const target=selectedNpcId(m),sharedLedger=m.ledger||{},npcLedger=target===MAIN_TARGET?{}:currentCharLedger(m);
  // Guard even if the preview has become stale due to non-chat metadata edits.
  const toApply=p.reviewed.pending.filter(x=>selectedIds.has(`${x.key}#${x.ordinal}`)&&!matchingHistoryExists(sharedLedger,npcLedger,target!==MAIN_TARGET,x));
  if(!toApply.length)return setStatus('신규로 적용할 사건이 없습니다');
  if(!uiConfirm(`선택한 신규 사건 ${toApply.length}건을 현재 채팅 기록에 추가할까요? 기존 사건·수동 기록은 유지합니다.${p.reviewed.errors.length?` 분석 실패 ${p.reviewed.errors.length}개 메시지는 제외됩니다.`:''}`))return;
  const backupShared=structuredClone(m.ledger||{}),backupNpc=target===MAIN_TARGET?null:structuredClone(npcLedger),prior=m.historyStateReviewInfo;
  try{
   const added=appendHistorySelections({ledger:m.ledger,npcLedger,multiNpc:target!==MAIN_TARGET,
    personaId:m.userPersonaIdentity,targetId:target,config:m.config,candidates:toApply,
    selectedIds:new Set(toApply.map(x=>`${x.key}#${x.ordinal}`))});
   m.historyStateReviewInfo={appliedAt:new Date().toISOString(),count:added,scanned:p.total,failed:p.reviewed.errors.length,chatId:c.chatId,target};
   if(!await persist())throw new Error('메타데이터 저장 실패');
   historyStatePreview=null;refresh();setStatus(`기존 채팅 상태 재분석 · 신규 사건 ${added}건 적용 완료`);
  }catch(err){m.ledger=backupShared;if(backupNpc)npcTracking(m).ledgers[target]=backupNpc;m.historyStateReviewInfo=prior;refresh();setStatus(`재분석 적용 실패: ${err.message}`);}
  return;
 }
 if(act==='previewTimeSync'){
  const c=S();if(!c?.chatId)return setStatus('현재 채팅이 없습니다');
  timeSyncPreview={chatId:c.chatId,result:recoverHistoryTime(c.chat||[])};
  render();setStatus(`명시적 시간 단서 ${timeSyncPreview.result.matches.length}건 · 검토 후 적용하세요`);return;
 }
 if(act==='cancelTimeSync'){timeSyncPreview=null;render();setStatus('동기화를 취소했습니다. 데이터 변경 없음');return;}
 if(act==='applyTimeSync'){
  const m=meta(),c=S(),p=timeSyncPreview;
  if(!p||p.chatId!==c.chatId)return setStatus('현재 채팅과 동기화 분석 대상이 다릅니다');
  const selected=new Set([...el('abop-panel').querySelectorAll('input[data-sync-index]:checked')].map(t=>Number(t.dataset.syncIndex)));
  // v2 has no CHAR slot, so cycle events without a named NPC cannot be attributed there.
  const v2=multiV2(m),ledger=clockLedger(m);
  const matches=p.result.matches.filter((x,i)=>selected.has(i)&&!(v2&&x.person==='char'));
  if(!matches.length)return setStatus('적용할 단서를 선택하세요');
  // Historical state reanalysis may already have restored this event. Do not
  // count the same message's time skip (or cycle start) a second time.
  const uniqueMatches=matches.filter(x=>{
   const next=(S().chat||[])[x.index+1];
   const adjacentBotKey=next&&!next.is_user&&!next.is_system?uniqKey(next,x.index+1):null;
   const recorded=[...(ledger[x.key]?.events||[]),...(adjacentBotKey?(ledger[adjacentBotKey]?.events||[]):[])];
   return !recorded.some(e=>!String(e.id||'').startsWith('history-time-sync:')&&eventIdentity(e)===eventIdentity(x));
  });
  if(!uniqueMatches.length)return setStatus('선택한 단서는 이미 다른 사건 기록에 반영되어 있습니다. 중복 적용하지 않았습니다.');
  const existing=Object.values(ledger).flatMap(r=>r?.events||[]).filter(e=>e.kind==='time_advance'&&!String(e.id).startsWith('history-time-sync:'));
  if(existing.length&&!uiConfirm(`이미 시간 진행 사건 ${existing.length}건이 기록되어 있습니다. 중복 시간 산정 가능성이 있습니다. 계속할까요?`))return;
  if(!uiConfirm(`검토한 ${uniqueMatches.length}개 기록을 적용하고 이전 동기화 기록은 대체할까요?${uniqueMatches.length!==matches.length?` 중복 ${matches.length-uniqueMatches.length}건은 제외됩니다.`:''}`))return;
  const backup=structuredClone(ledger),previous=m.timeSyncInfo;
  try{
   applyHistorySync(ledger,{matches:uniqueMatches},m.userPersonaIdentity);
   m.timeSyncInfo={count:uniqueMatches.length,appliedAt:new Date().toISOString(),chatId:c.chatId};
   if(!await persist())throw new Error('메타데이터 저장 실패');
   timeSyncPreview=null;refresh();setStatus(`기존 채팅 시간 동기화 ${uniqueMatches.length}건 적용 완료`);
  }catch(err){if(v2)npcTracking(m).multiLedger=backup;else m.ledger=backup;m.timeSyncInfo=previous;refresh();setStatus(`동기화 실패: ${err.message}`);}
  return;
 }
 if(act==='rebuild'){refresh();setStatus('선택 분기 상태 재계산 완료');return;}
 if(act==='reanalyze'){await analyzeLatest({force:true});return;}
 if(act==='init'){await initialProfileAnalyze();return;}
 if(act==='advance'){
  const n=Number(el('abop-hours')?.value);
  if(!Number.isFinite(n)||n<=0||n>8760)return setStatus('0보다 크고 8760 이하인 시간 입력');
  clearDrafts('abop-hours');
  await addManualEvents([{kind:'time_advance',hours:n}]);setStatus(`시간 +${n}h 반영`);return;
 }
 if(act==='recordMedication'){
  const role=t.dataset.role;if(!trackedRole(meta(),role))return;
  const drug=el(`abop-drug-${role}`)?.value,mode=el(`abop-drug-mode-${role}`)?.value;
  if(!['oral_suppressant','long_suppressant','emergency_suppressant','scent_blocker','oral_contraceptive','emergency_contraceptive','symptom_inducer','cycle_inducer','unlicensed_mixture'].includes(drug))return;
  if(!['normal','misuse','unlicensed'].includes(mode))return;
  await recordManualAt([{kind:'medication',person:role,drug,use_mode:mode}],`${multiV2(meta())?(state?.people?.[role]?.name||role):role.toUpperCase()} 약물 복용 사건 기록 완료`);return;
 }
 if(act==='exposure'){
  if(pregnancyBlocked(meta()?.config))return setStatus(meta()?.config?.noPregnancyEver===true?'절대 임신 금지가 켜져 있어 임신 기록을 추가할 수 없습니다':'임신 기능이 꺼져 있습니다. 설정에서 ON으로 변경하세요');
  let gestator,donor;
  if(multiV2(meta())){
   // v2: relationship events always involve USER and one rostered NPC.
   const s=branchState(),npcs=Object.entries(s.people).filter(([id])=>id!=='user');
   const hint=npcs.map(([id,p])=>`${id} = ${p.name}`).join('\n');
   gestator=uiPrompt(`임신 대상 ID (user 또는 NPC)\n${hint}`,'user');if(!gestator||!trackedRole(meta(),gestator))return;
   donor=gestator==='user'?uiPrompt(`상대 NPC ID\n${hint}`,npcs[0]?.[0]||''):'user';
   if(!donor||!trackedRole(meta(),donor)||donor===gestator||(gestator!=='user'&&donor!=='user'))return setStatus('USER와 명단 NPC 사이의 사건만 기록할 수 있습니다');
  }else{
   gestator=uiPrompt('임신 대상: char / user (취소 가능)','char');if(!['char','user'].includes(gestator))return;
   donor=gestator==='char'?'user':'char';
  }
  const n=Number(uiPrompt('이 장면에서 확인된 생식기관 내부 사정 횟수 (1~30)','1'));
  if(!Number.isInteger(n)||n<1||n>30)return setStatus('횟수는 1~30의 정수');
  if(!uiConfirm('유효한 삽입과 생식기관 내부 사정이 모두 확인되었습니까?'))return;
  await recordManualAt([{kind:'exposure',gestator,donor,penetration:true,deposition:true,depositions:n}],'노출 사건 기록 완료');return;
 }
 if(act==='export'){
  const m=meta(false);if(!m)return;
  const blob=new Blob([JSON.stringify(m,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='abo-tracker-chat-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
 }
}
function onEvent(){if(npcScanChatId!==S().chatId){npcCandidates=[];npcReviewEntries=[];npcScanStats=null;npcPreviewId='';npcAiBatchOffset=0;npcScanChatId='';npcSearch='';}refresh();
 // CHAT_CHANGED may precede SillyTavern's persona auto-selection. Recheck after
 // its own synchronous/async persona-lock handlers have finished.
 setTimeout(()=>refresh(),0);
 setTimeout(()=>refresh(),300);
}
function onMessage(){
 refresh();const m=meta(false);if(!m?.config?.autoAnalyze||!m.config.enabled||!currentNpcReady(m))return;
 // Allow the host to finish appending and selecting the final swipe before analysis.
 // If another analysis is still running, wait for it instead of dropping this response.
 const run=(tries=0)=>{if(working&&tries<240)return void setTimeout(run,500,tries+1);analyzeLatest().catch(err=>console.error(err));};
 setTimeout(run,350);
}
function subscribe(){
 const c=S(),source=c.eventSource,t=c.event_types||{};if(!source?.on)return;
 for(const name of ['CHAT_CHANGED','CHAT_CREATED','MESSAGE_SWIPED','MESSAGE_DELETED','PERSONA_CHANGED','PERSONA_UPDATED','PERSONA_RENAMED','CHARACTER_EDITED','WORLDINFO_UPDATED','WORLDINFO_SETTINGS_UPDATED'])if(t[name])source.on(t[name],onEvent);
 if(t.MESSAGE_EDITED)source.on(t.MESSAGE_EDITED,onEdited);
 if(t.MESSAGE_RECEIVED)source.on(t.MESSAGE_RECEIVED,onMessage);
 if(t.GENERATION_STARTED)source.on(t.GENERATION_STARTED,updatePrompt);
}
function initLanguage(){
 let host='';try{host=localStorage.getItem('language')||navigator.language||'';}catch{}
 const {lang,created}=resolveInitialLanguage(extension_settings,host);
 setLanguage(lang);if(created)saveSettingsDebounced();
}
function boot(){if(active)return;active=true;initLanguage();buildUI();subscribe();refresh();log('Loaded (no third-party dependencies)');}
// Module evaluation occurs after SillyTavern resolves its extension entrypoint.
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
