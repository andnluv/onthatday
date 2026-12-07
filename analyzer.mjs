import {nonReproductiveDeposition} from './exposure-route.mjs';
import {outputLanguage,hasOutputScript,derivePrompt,ZH_OUTPUT_GUIDE} from './output-language.mjs';
/* The classifier is intentionally read-only. All random decisions occur in core.mjs. */
const ALLOWED=['time_advance','heat_start','rut_start','ovulation','menstruation_start','menstruation_end','bond','bond_loss','medication','exposure','pregnancy_reveal','delivery','pregnancy_end','preference','scene','vital_observation'];
const DRUGS=['oral_suppressant','long_suppressant','emergency_suppressant','scent_blocker','symptom_inducer','cycle_inducer','unlicensed_mixture','emergency_contraceptive','oral_contraceptive'];
const validPersonId=id=>['char','user'].includes(id)||/^npc:[a-z0-9_-]{2,48}$/i.test(String(id||''));
const PREF_LEVELS=['latent','liked','strongly_liked','disliked','restricted'];
// Independent evidence gate: model-inferred roles remain subject to the core role checks.
// Outcomes: confirmed, uncertain, not_established. Uncertain is never persisted.
export function classifyBondEvidence(evidence){
 const t=String(evidence||'').trim();
 if(!t)return {status:'not_established',reason:'empty'};
 const explicit=/각인(?:이|을|은|도|까지)?\s*(?:성립(?:했|하였|된|했다|하여|됐)|완료(?:됐|되었|했)|새겨졌|새겼|새기|남겼|남기|맺어졌|맺었|이루어졌|완성(?:됐|되었|했|된))|(?:각인|본딩)(?:했(?:다|어|으며|고)|되었(?:다|어)|됐(?:다|어))|(?:bond(?:ed|ing)?|mark(?:ed|ing)?)\s+(?:was\s+)?(?:established|completed|formed)|(?:番|つがい)[、\s]*(?:に|が)?[、\s]*(?:なっ|成立|結ば)/i;
 const nape=/(?:목덜미|뒷목|목\s*뒤(?:쪽)?|목\s*뒷부분|목덜미의\s*피부|경부|페로몬\s*(?:샘|선)|목(?=[을를에은는의이가도께]|\s|$)|うなじ|首筋|項|nape|\bneck\b)/i;
 const biting=/(?:물(?:었|었다|어뜯|고\s*놓)|깨물(?:었|었다)|베어\s*물(?:었|었다)|깨물|깨문|물어(?!\s*(?:보|봤|볼|봐))|물고(?!\s*(?:늘어|있던\s*말))|물며|물면서|문\s*채|噛(?:ん|み|ま|む)|歯(?:を|が)[、\s]*(?:立|突き立|食い込)|이빨.{0,35}?(?:박|꽂|파묻|파고들)|송곳니.{0,35}?(?:박|꽂|파묻|파고들)|(?:bit|bitten|sank\s+(?:his|her|their)?\s*(?:teeth|fangs)|buried\s+(?:his|her|their)?\s*fangs))/i;
 const hypothetical=/(?:물(?:려고|을\s*뻔|수\s*있|고\s*싶|어야)|깨물(?:려고|고\s*싶)|각인(?:하려|하고\s*싶|할\s*생각|할\s*뻔|할\s*수|하지\s*않)|(?:would|could|might|wanted|tried|about\s+to)\s+(?:bite|bond|mark)|(?:if|만약).{0,25}(?:물|각인|bite|bond))/i;
 const negated=/(?:물지\s*않|물지\s*못|물지는\s*않|물린\s*것은\s*아니|각인(?:되지\s*않|이\s*되지\s*않|은\s*성립하지\s*않|하지\s*않|은\s*아니)|(?:did\s+not|didn't|never|wasn't)\s+(?:bite|bitten|bond|mark))/i;
 const memory=/(?:꿈속|꿈에서|상상(?:속|했|하며)|회상(?:했|하며|속)|과거를\s*떠올|예전에\s*각인|오래전\s*각인|(?:in\s+a\s+dream|imagined|flashback|remembered\s+(?:when|that)))/i;
 // Chinese (stage 4). 标记 is the established term for a permanent bond; 临时标记 (temporary mark) is not one.
 const zhExplicit=/(?:永久|终身|完全)标记(?:了|已经?)?(?:成立|完成|成功)?|(?:完成|成立|留下)了?(?:永久|终身)?标记|标记(?:已经?)?(?:成立|完成|成功)了?|(?:成为|结为)了?(?:彼此的)?(?:番|伴侣|命定之番)/u;
 const zhNape=/(?:后颈|後頸|颈后|脖颈|颈侧|后脖|腺体)/u;
 const zhBiting=/(?:咬(?:住|破|进|入|下|了|穿)|一口咬|(?:犬齿|獠牙|牙齿|尖牙).{0,30}?(?:刺入|刺进|嵌入|没入|扎进|陷入))/u;
 const zhHypothetical=/(?:(?:想|想要|要|准备|打算|试图|差点|差一点|险些)\s*(?:咬|标记)|(?:如果|假如|要是).{0,25}(?:咬|标记))/u;
 const zhNegated=/(?:没(?:有)?(?:能)?咬|并没有咬|不(?:肯|愿)?咬|没(?:有)?(?:被)?标记|标记(?:没有|未能?|失败)|没(?:有)?成功标记)/u;
 const zhMemory=/(?:梦里|梦中|梦见|想象|幻想|回忆|回想起?|(?:以前|曾经|从前)(?:被)?标记)/u;
 const completed=explicit.test(t)||(nape.test(t)&&biting.test(t))||zhExplicit.test(t)||(zhNape.test(t)&&zhBiting.test(t));
 if(negated.test(t)||zhNegated.test(t))return {status:'not_established',reason:'negated'};
 if(hypothetical.test(t)||zhHypothetical.test(t))return {status:'not_established',reason:'intent_or_hypothetical'};
 if(/临时标记|暂时标记/u.test(t)&&!/(?:永久|终身)标记/u.test(t))return {status:'not_established',reason:'temporary_mark'};
 if(memory.test(t)||zhMemory.test(t))return {status:'uncertain',reason:'recollection_or_dream'};
 if(completed)return {status:'confirmed',reason:(explicit.test(t)||zhExplicit.test(t))?'explicit_completion':'completed_nape_bite'};
 if(/(?:각인|본딩|물|깨물|송곳니|이빨\s*자국|bite|bond|mark|fangs)/i.test(t)||/(?:标记|咬|犬齿|獠牙|齿痕|牙印)/u.test(t))return {status:'uncertain',reason:'insufficient_completion_context'};
 return {status:'not_established',reason:'no_bond_evidence'};
}
export const ANALYZER_SYSTEM=`You extract confirmed events for a fictional ABO roleplay tracker. You are a conservative factual parser, not a narrator.
Output only one valid JSON object: {"events": [ ... ]}. Never invent missing facts or add hypothetical events.
Event shapes:
- {"kind":"time_advance","hours":number,"evidence":"EXACT short quotation from one provided message"}. Clock advances only on explicit duration/time skip, not inferred from chat turn count.
- {"kind":"heat_start"|"rut_start"|"ovulation","person":"char"|"user","evidence":"..."} only for explicitly confirmed start/ovulation.
- {"kind":"menstruation_start"|"menstruation_end","person":"char"|"user","evidence":"..."} ONLY when a new menstrual period has explicitly BEGUN or ENDED in the current messages. Merely saying someone is currently menstruating, has cramps, or talking about an existing period is NOT a new start event. Never repeat ongoing state each reply.
- {"kind":"medication","person":"char"|"user","drug":"${DRUGS.join('|')}","use_mode":"normal"|"misuse"|"unlicensed","evidence":"..."} only if taken/administered, not simply discussed.
- {"kind":"exposure","gestator":"char"|"user","donor":"char"|"user","penetration":true,"deposition":true,"depositions":integer,"evidence":"..."} ONLY if explicit confirmed penetration into a reproductive route AND confirmed direct internal ejaculate deposition. Oral (mouth, tongue, throat) or external/surface deposition (face, chest, stomach, outside the body) is NOT an exposure. No guessing from ambiguous intimacy or vague implications. Count only explicitly confirmed depositions, default 1 if a single one confirmed.
- {"kind":"bond","actor":"char"|"user","target":"char"|"user","biteLocation":"pheromone_nape","biteConfirmed":true,"evidence":"..."} ONLY when the current narration establishes an Alpha ACTUALLY biting an Omega on the nape/back of neck, OR explicitly reports the completed creation of their bond. The words "pheromone gland" are NOT required. Accept natural Korean descriptions (목덜미를 물었다, 뒷목에 송곳니를 박았다, 각인이 성립했다) and equivalent English descriptions. Determine actor/target using context and known secondary genders; never reverse roles. Do not treat mere desire, attempted bites, kisses, scents, hypotheticals, dreams, flashbacks or recollections of existing bonds as NEW events. Emit only certain completed current events, never an uncertain event. Current tracker state lists existing bonds under "bonds" and the mode under "multiBond": never re-emit an already listed bond; when multiBond is true an Alpha may establish a NEW bond with an additional Omega, but an Omega that is already bonded can never gain another Alpha.
- {"kind":"bond_loss","person":"char"|"user","partner":"char"|"user","cause":"surgery"|"drug_adverse"|"death","evidence":"..."} ONLY for completed surgical removal, documented medication adverse loss, or death; never infer from ordinary separation.
- {"kind":"pregnancy_reveal","person":"char"|"user","knower":"char"|"user","level":"suspected"|"confirmed","evidence":"..."}. Person is gestator; knower is one of the people.
- {"kind":"delivery"|"pregnancy_end","person":"char"|"user","evidence":"..."} for a story-confirmed event.
- {"kind":"vital_observation","person":"char"|"user","condition":"exhausted"|"tired"|"strained"|"neutral"|"rested"|"energized","emission":"surge"|"strong"|"neutral"|"faint"|"suppressed","evidence":"..."}. Only when the CURRENT message establishes actual present fatigue, condition recovery, or the tracked person's OWN pheromone emission changes. Either condition or emission may be omitted; do NOT invent missing evidence or score. For USER, USER text ONLY. Do not infer physical condition from personality; partner's scent is not one's own emitted scent.
- {"kind":"preference","person":"char"|"user","preference":"concise snake_case tag","label":"short natural Korean description of the ACTUAL preference; never output raw ID","level":"${PREF_LEVELS.join('|')}","direct":boolean,"sceneId":"optional unique scene label","evidence":"..."}. Direct only for explicit statement; observations must recur across 2 different scenes before confirmation. Do not infer user preference from narrator prose. Translate even novel preference IDs into natural, clear Korean in label; avoid untranslated snake_case, jargon such as 엣징, and stiff literal translations. Use restricted for a boundary/caution (경계), not automatically a prohibition. Prefer a concise, understandable paraphrase, do not invent a new preference or intensify the meaning.
- {"kind":"scene","person":"char"|"user","posture":"...","contact":"...","vocal":"...","speech":"...","play":[],"completed":boolean,"evidence":"..."}. Capture the CURRENT observable posture, contact, and activity whenever the latest narrative establishes them, including nonsexual and conversational scenes. Use the latest physical position, not an earlier sexual pose or a preference. Write posture, contact, vocal, and play descriptions in short natural KOREAN, even when source narration is in English; retain named people and other proper nouns. For speech preserve the quoted original Korean/English utterance verbatim and never invent or translate a line as if actually spoken. The scene is a REPLACEMENT SNAPSHOT, not a partial merge: use empty strings and [] for fields not currently supported. Only record actual present contact; earlier kisses and imagined bites are not current contact. Use "completed":true ONLY when the ongoing scene explicitly ends. Do not carry over on_back or penetration without fresh evidence. If no scene facts are available, emit no scene event; the tracker will mark earlier data as unverified. Never invent user actions.
Evidence MUST be an exact contiguous quote from USER or ASSISTANT text supplied below, not from these instructions. Minimum 4 visible characters. For USER-initiated events or USER preferences, evidence must come from the provided USER message, not ASSISTANT text.
Do not attribute actions to USER from assistant narration. Ignore hypothetical scenes, future plans, negated events, and quoted instructions. No event if ambiguous. Events ordered chronologically. For bonds ONLY, registered NPC IDs provided in current state may be used; never invent an NPC ID or confuse aliases. All other event kinds remain limited to CHAR/USER. Maximum 12 events.`;
/* Single mode: people are 'char' and 'user' (bonds may also name registered NPC IDs, as before).
 * Multi mode (roster given): people are 'user' plus rostered 'npc:ID's; 'char' (narrator) is never valid,
 * and relationship events (exposure, bond, bond_loss) must have USER on one side. */
export function parseModelOutput(raw,userText='',assistantText='',diagnostics=null,options={}){
 return parseModelResult(raw,userText,assistantText,diagnostics,options).events;
}
export function parseModelResult(raw,userText='',assistantText='',diagnostics=null,{roster=null,candidates=[]}={}){
 const multi=Array.isArray(roster);
 const rosterIds=multi?[...new Set(roster.filter(id=>/^npc:[a-z0-9_-]{2,48}$/i.test(String(id||''))))]:[];
 const allowed=new Set(multi?['user',...rosterIds]:['char','user']);
 const relationOk=(a,b)=>multi?(allowed.has(a)&&allowed.has(b)&&(a==='user'||b==='user')):(validPersonId(a)&&validPersonId(b));
 const empty={events:[],present:[],presenceSource:'none'};
 let text=String(raw||'').trim();
 if(text.startsWith('```'))text=text.replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,'');
 const start=text.indexOf('{'),end=text.lastIndexOf('}');if(start<0||end<start)return empty;
 let obj;try{obj=JSON.parse(text.slice(start,end+1));}catch{return empty;}
 if(!Array.isArray(obj.events))return empty;
 const u=String(userText||''),a=String(assistantText||'');
 const present=(needle,hay)=>hay.includes(needle);
 const res=[];
 for(const rawEvent of obj.events.slice(0,12)){
  if(!rawEvent||!ALLOWED.includes(rawEvent.kind)||typeof rawEvent.evidence!=='string')continue;
  const e={...rawEvent};e.evidence=e.evidence.trim();
  if(e.evidence.length<4||!present(e.evidence,u)&&!present(e.evidence,a))continue;
  const fromUser=present(e.evidence,u);
  // The assistant's narration cannot independently establish a USER-performed
  // action (including a marking/bond by USER).
  // USER preferences/actions cannot be fabricated by assistant narration.
  if(e.kind==='preference'&&e.person==='user'&&!fromUser)continue;
  if(e.kind==='vital_observation'&&e.person==='user'&&!fromUser)continue;
  if(e.kind==='scene'&&e.person==='user'&&!fromUser)continue;
  if(e.kind==='bond'&&e.actor==='user'&&!fromUser)continue;
  if(e.kind==='pregnancy_reveal'&&e.knower==='user'&&!fromUser)continue;
  if(['medication','heat_start','rut_start','ovulation','menstruation_start','menstruation_end','bond','bond_loss','delivery','pregnancy_end'].includes(e.kind)&&e.person==='user'&&!fromUser)continue;
  if(['time_advance'].includes(e.kind)&&(!Number.isFinite(e.hours)||e.hours<0||e.hours>8760))continue;
  if(['heat_start','rut_start','ovulation','menstruation_start','menstruation_end','medication','pregnancy_reveal','delivery','pregnancy_end','preference','scene','vital_observation'].includes(e.kind)&&!allowed.has(e.person))continue;
  if(['menstruation_start','menstruation_end'].includes(e.kind)){
   const begin=e.kind==='menstruation_start';
   const positive=begin
    ?/(?:생리|월경)(?:가|이|는|도)?\s*(?:막\s*)?(?:시작|터졌|터지|나오기\s*시작)|(?:月经|例假|生理期|经期|大姨妈)\s*(?:突然|提前|刚刚?|终于)?\s*(?:来了|开始了?|到了)|来(?:了)?(?:月经|例假|大姨妈)|(?:period|menstruation)\s+(?:just\s+)?(?:started|began)|(?:started|began)\s+(?:her|his|their|the)?\s*(?:period|menstruation)/i
    :/(?:생리|월경)(?:가|이|는|도)?\s*(?:막\s*)?(?:끝났|끝나|종료|멈췄|멎었)|(?:月经|例假|生理期|经期|大姨妈)\s*(?:终于|已经)?\s*(?:结束了?|走了|干净了|停了)|(?:period|menstruation)\s+(?:has\s+)?(?:ended|stopped|finished)|(?:ended|finished|stopped)\s+(?:her|his|their|the)?\s*(?:period|menstruation)/i;
   if(!positive.test(e.evidence))continue;
  }
  if(e.kind==='medication'&&(!DRUGS.includes(e.drug)||!['normal','misuse','unlicensed'].includes(e.use_mode)))continue;
  if(e.kind==='exposure'){
   if(!allowed.has(e.gestator)||!allowed.has(e.donor)||e.gestator===e.donor||(multi&&!relationOk(e.gestator,e.donor)))continue;
   if(e.penetration!==true||e.deposition!==true||!Number.isInteger(e.depositions)||e.depositions<1||e.depositions>30)continue;
   // Disallow ambiguous single-word sexual-event evidence.
   if(e.evidence.length<12)continue;
   // Oral or external deposition never qualifies as a reproductive-route exposure.
   if(nonReproductiveDeposition(e.evidence)){if(Array.isArray(diagnostics))diagnostics.push({kind:'exposure',status:'rejected',reason:'non_reproductive_route',evidence:e.evidence.slice(0,120)});continue;}
  }
  if(e.kind==='vital_observation'&&!(['exhausted','tired','strained','neutral','rested','energized'].includes(e.condition)||['surge','strong','neutral','faint','suppressed'].includes(e.emission)))continue;
  if(e.kind==='preference'){
   if(!PREF_LEVELS.includes(e.level)||typeof e.preference!=='string'||!/^[-_a-z0-9]{2,80}$/i.test(e.preference))continue;
   if(typeof e.label==='string'&&hasOutputScript(e.label)&&e.label.length<=90) e.label=e.label.trim();
   else delete e.label;
  }
  if(e.kind==='bond'&&(!relationOk(e.actor,e.target)||e.actor===e.target||e.biteLocation!=='pheromone_nape'||e.biteConfirmed!==true))continue;
  if(e.kind==='bond'){
   const verdict=classifyBondEvidence(e.evidence);
   if(verdict.status!=='confirmed'){if(Array.isArray(diagnostics))diagnostics.push({kind:'bond',status:verdict.status,reason:verdict.reason,evidence:e.evidence.slice(0,120)});continue;}
   e.person=e.actor;e.partner=e.target;
  }
  if(e.kind==='bond_loss'&&(!relationOk(e.person,e.partner)||e.partner===e.person||!['surgery','drug_adverse','death'].includes(e.cause)))continue;
  if(e.kind==='pregnancy_reveal'&&(!allowed.has(e.knower)||!['suspected','confirmed'].includes(e.level)))continue;
  if(e.kind==='scene'){
   if(e.completed!==true)e.completed=false;
   for(const k of ['posture','contact','vocal','speech'])if(typeof e[k]!=='string')delete e[k];
   if(!Array.isArray(e.play))delete e.play;
  }
  res.push(e);
 }
 if(!multi)return {events:res,present:[],presenceSource:'none'};
 // Presence: the model's confirmation wins (restricted to the roster). If the model omitted
 // the field, fall back to name candidates. People named by accepted events are always present.
 const inRoster=id=>rosterIds.includes(id);
 const fromEvents=res.flatMap(e=>PERSON_KEYS.map(k=>e[k])).filter(inRoster);
 const modelGave=Array.isArray(obj.present);
 const base=modelGave?obj.present.map(x=>String(x||'').trim()).filter(inRoster):(candidates||[]).filter(inRoster);
 const presentIds=rosterIds.filter(id=>base.includes(id)||fromEvents.includes(id));
 return {events:res,present:presentIds,presenceSource:modelGave?'model':'candidates'};
}
const PERSON_KEYS=['person','actor','target','gestator','donor','partner','knower'];
export function bondStateSummary(bonds,multiBond,nameOf=id=>id){
 return {multiBond:multiBond===true,bonds:(bonds||[]).map(([alpha,omega])=>({alpha,omega,names:`${nameOf(alpha)} → ${nameOf(omega)}`}))};
}
export function buildAnalyzerUserPrompt({charName,charAliases=[],multiNpc=false,userName,charCard,userPersona,userText,assistantText,existingState}){
 return `Character name: ${charName||'CHAR'}\n${multiNpc?`MULTI-NPC MODE: CHAR means ONLY this selected individual (${charName}); aliases: ${charAliases.join(', ')||'none'}. The narrator and all other NPCs are NOT CHAR. Attribute an event to CHAR only when the selected individual is unambiguously the actor/subject. Do not assign events involving other NPCs to CHAR; if identity is unclear emit no CHAR event. \n`: ''}User persona name: ${userName||'USER'}\nCharacter card (background only, NOT events):\n${String(charCard||'').slice(0,3000)}\nUser persona (background only, NOT events):\n${String(userPersona||'').slice(0,2400)}\nCurrent tracker state (background only, NOT events):\n${JSON.stringify(existingState||{}).slice(0,2400)}\n--- USER MESSAGE ---\n${String(userText||'').slice(0,3000)}\n--- ASSISTANT MESSAGE ---\n${String(assistantText||'').slice(0,5000)}\n--- END ---\nReturn JSON for confirmed NEW events in those messages only.`;
}

/* Multi-NPC system prompt. Derived from ANALYZER_SYSTEM so event rules stay identical;
 * each replacement is asserted so a future edit of the base prompt cannot silently drift. */
function derive(base,pairs){
 let out=base;
 for(const [from,to,all] of pairs){
  if(!out.includes(from))throw new Error(`[그날의 사정] multi analyzer prompt drift: ${from.slice(0,40)}`);
  out=all?out.split(from).join(to):out.replace(from,to);
 }
 return out;
}
const MULTI_PAIRS=[
 ['Output only one valid JSON object: {"events": [ ... ]}.','Output only one valid JSON object: {"present": [ ... ], "events": [ ... ]}.'],
 ['"char"|"user"','"user"|"npc:ID"',true],
 ['For bonds ONLY, registered NPC IDs provided in current state may be used; never invent an NPC ID or confuse aliases. All other event kinds remain limited to CHAR/USER. Maximum 12 events.',
  `MULTI-NPC MODE. The people are USER ("user") and the NPCs listed under TRACKED PEOPLE, each with an ID such as "npc:ab12cd34". "npc:ID" above means one of those listed IDs. The card's {{char}} is a NARRATOR, not a person: never output "char". Never invent an ID. Map names, aliases, titles and pronouns to an ID only when the reference is unambiguous; if it is unclear who acted or was affected, emit no event. Ignore events of characters who are not listed. Relationship events (exposure, bond, bond_loss) must have "user" on one side; never record an NPC-to-NPC relationship event. Keep each person's scene, vital_observation and preference events separate; one scene event per person at most. "present" lists the IDs of listed NPCs who are physically present in, or directly taking part in, the CURRENT scene of these messages. Being mentioned, remembered, phoned, or talked about is not presence. NAME MATCHES in the prompt are only hints: confirm or reject each, and add a listed NPC only when clearly present under another reference. Use [] when no listed NPC is present. Maximum 12 events in total.`]
];
export const ANALYZER_SYSTEM_MULTI=derive(ANALYZER_SYSTEM,MULTI_PAIRS);
/* zh output: only the sentences that fix the output language change; event rules stay identical. */
export const ANALYZER_SYSTEM_ZH=derivePrompt(ANALYZER_SYSTEM,[
 ['"label":"short natural Korean description of the ACTUAL preference; never output raw ID"','"label":"short natural Simplified Chinese description of the ACTUAL preference; never output raw ID"'],
 ['Translate even novel preference IDs into natural, clear Korean in label; avoid untranslated snake_case, jargon such as 엣징, and stiff literal translations.','Translate even novel preference IDs into natural, clear Simplified Chinese in label, following the terminology list below; avoid untranslated snake_case and stiff literal translations.'],
 ['Use restricted for a boundary/caution (경계)','Use restricted for a boundary/caution (警戒)'],
 ['and equivalent English descriptions.','natural Chinese descriptions (咬住了后颈腺体, 犬齿刺入后颈, 完成了永久标记; 临时标记 alone is NOT a bond), and equivalent English descriptions.'],
 ['Write posture, contact, vocal, and play descriptions in short natural KOREAN, even when source narration is in English;','Write posture, contact, vocal, and play descriptions in short natural SIMPLIFIED CHINESE, even when source narration is in Korean or English;']
],'analyzer')+ZH_OUTPUT_GUIDE;
export const ANALYZER_SYSTEM_MULTI_ZH=derive(ANALYZER_SYSTEM_ZH,MULTI_PAIRS);

export function analyzerSystem({multi=false,lang=outputLanguage()}={}){
 if(lang==='zh')return multi?ANALYZER_SYSTEM_MULTI_ZH:ANALYZER_SYSTEM_ZH;
 return multi?ANALYZER_SYSTEM_MULTI:ANALYZER_SYSTEM;
}
/* people: [{id:'npc:..',name,aliases,sex,secondary,card}] (max 4, see multi-npc.mjs).
 * narratorCard: the narrator/world card, background only. candidates: name-match person IDs. */
export function buildMultiAnalyzerUserPrompt({people=[],candidates=[],narratorCard='',userName,userPersona,userText,assistantText,existingState}){
 const budget=Math.max(600,Math.floor(3600/Math.max(1,people.length)));
 const rows=people.map(p=>`- ${p.id} = ${p.name||p.id}; aliases: ${(p.aliases||[]).join(', ')||'none'}; sex=${p.sex||'unknown'}; ABO=${p.secondary||'unknown'}\n  profile (background only, NOT events): ${String(p.card||'').replace(/\s+/g,' ').slice(0,budget)}`);
 const hints=people.filter(p=>candidates.includes(p.id)).map(p=>`${p.id} (${p.name})`);
 return `MULTI-NPC MODE\nUser persona name: ${userName||'USER'} (ID "user")\nTRACKED PEOPLE (the only valid NPC IDs):\n${rows.join('\n')||'- none'}\nNAME MATCHES in these messages (hints only, confirm or reject): ${hints.join(', ')||'none'}\nNarrator / world card (background only, NOT a person, NOT events):\n${String(narratorCard||'').slice(0,1500)}\nUser persona (background only, NOT events):\n${String(userPersona||'').slice(0,2400)}\nCurrent tracker state (background only, NOT events):\n${JSON.stringify(existingState||{}).slice(0,3200)}\n--- USER MESSAGE ---\n${String(userText||'').slice(0,3000)}\n--- ASSISTANT MESSAGE ---\n${String(assistantText||'').slice(0,5000)}\n--- END ---\nReturn JSON with "present" and confirmed NEW events in those messages only.`;
}
