/** AI output language. It follows the UI display language; Korean prompts are returned unchanged. */
import {language} from './i18n.mjs';

export function outputLanguage(){return language()==='zh'?'zh':'ko';}

const HANGUL=/[가-힣]/u, HAN=/\p{Script=Han}/u;
/** True when AI-written display text is in the given output language (ko: Hangul; zh: Han without Hangul). */
export function hasOutputScript(text,lang=outputLanguage()){
 const s=String(text??'');
 return lang==='zh'?HAN.test(s)&&!HANGUL.test(s):HANGUL.test(s);
}
/** Labels the user typed by hand: Korean always counts; Chinese counts while the output language is zh. */
export function hasUserLabelScript(text,lang=outputLanguage()){
 const s=String(text??'');
 return HANGUL.test(s)||(lang==='zh'&&HAN.test(s));
}

/** Stored labels (ledger replay is language-independent): Korean or Chinese both count. */
export function hasLabelScript(text){const s=String(text??'');return HANGUL.test(s)||HAN.test(s);}

/** Asserted replacements so an edit of a Korean base prompt cannot silently desync its zh variant. */
export function derivePrompt(base,pairs,name='prompt'){
 let out=String(base);
 for(const [from,to,all] of pairs){
  if(!out.includes(from))throw new Error(`[그날의 사정] ${name} zh prompt drift: ${String(from).slice(0,40)}`);
  out=all?out.split(from).join(to):out.replace(from,to);
 }
 return out;
}

/* Terms confirmed during the zh pack work (2026-12-07 handoff, stage 2). Kept identical to the UI pack. */
export const ZH_OUTPUT_GUIDE=`
OUTPUT LANGUAGE: SIMPLIFIED CHINESE (简体中文). Every human-readable value you write must be natural Simplified Chinese, even when the source chat, card or persona is in Korean or English. Never leave Korean (Hangul) in a written value. JSON keys, machine IDs and enum values stay in English exactly as specified. Quoted evidence and verbatim speech keep their original language.
Terminology (use these established terms; do not substitute your own wording):
- ABO: Alpha / Beta / Omega (keep in English), 第二性别, 信息素, 发情期 (Omega heat), 易感期 (Alpha rut), 标记, 永久标记, 解除标记 (loss of a bond), 后颈腺体, 抑制剂, 信息素阻隔贴, 诱导剂, 筑巢, 成结, 生殖腔.
- Relationship / BDSM: 支配, 臣服, switch, 权力交换（D/s）, 绑缚, 调教, 角色扮演, 感官游戏, 感官剥夺, 占有欲, 言语挑逗.
- Chinese with the English term in full-width parentheses: 言语调教（verbal play）, 言语羞辱（humiliation/degradation play）, 赞美（praise kink）, 污言秽语（dirty talk）, 事后安抚（aftercare）, 指令与服从（command play）.
- Keep in English (no established Chinese term): edging, pet play, impact play, temperature play, blindfold play, breath play, fear play, exhibitionism, embarrassment play.
- The "restricted" level is shown as 警戒: a boundary or caution, not a ban.`;
