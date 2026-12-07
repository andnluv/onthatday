/** UI language packs. Korean source text is the key; the ko pack is the identity mapping. */
export const LANGUAGES=Object.freeze(['ko','zh']);
export const DEFAULT_LANGUAGE='ko';
export const LANGUAGE_SETTINGS_KEY='abo_pixel_tracker_language';
const LEGACY_SETTINGS_KEY='abo_pixel_tracker_analysis';

const PACKS={ko:null,zh:{}};
let current=DEFAULT_LANGUAGE;

export function registerPack(lang,entries){
 if(!LANGUAGES.includes(lang)||lang==='ko')return;
 PACKS[lang]={...(PACKS[lang]||{}),...entries};
}

/** Existing installs keep Korean. Only a brand-new install may follow the host UI language. */
export function resolveInitialLanguage(extensionStore,hostLocale=''){
 const saved=extensionStore?.[LANGUAGE_SETTINGS_KEY];
 if(LANGUAGES.includes(saved))return {lang:saved,created:false};
 const existing=extensionStore&&typeof extensionStore[LEGACY_SETTINGS_KEY]==='object';
 const lang=!existing&&/^zh/i.test(String(hostLocale||''))?'zh':DEFAULT_LANGUAGE;
 if(extensionStore)extensionStore[LANGUAGE_SETTINGS_KEY]=lang;
 return {lang,created:true};
}

export function setLanguage(lang){current=LANGUAGES.includes(lang)?lang:DEFAULT_LANGUAGE;return current;}
export function language(){return current;}

/** {n} matches a number only; other {x} match free text. t('원문') or t('{n}시간',{n:3}). Unknown keys fall back to the Korean source. */
export function t(source,params){
 const text=String(source??'');
 const pack=PACKS[current];
 const out=pack&&Object.hasOwn(pack,text)?pack[text]:text;
 if(!params)return out;
 return out.replace(/\{(\w+)\}/g,(m,k)=>Object.hasOwn(params,k)?String(params[k]):m);
}

/* Render-boundary translation. With ko the input is returned untouched, so Korean output cannot change. */
let compiled=null,compiledFor=null;
function rules(){
 const pack=PACKS[current];
 if(compiledFor===pack)return compiled;
 const plain=[],patterns=[];
 for(const [src,dst] of Object.entries(pack||{})){
  if(/\{\w+\}/.test(src)){
   const names=[];
   const parts=src.split(/(\{\w+\})/).filter(Boolean);
   const body=parts.map((part,i)=>{const m=part.match(/^\{(\w+)\}$/);if(m){names.push(m[1]);if(m[1]==='n')return '(\\d+(?:\\.\\d+)?)';return i===parts.length-1?'([^\\s·,()<]+)':'(.+?)';}return part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}).join('');
   patterns.push({re:new RegExp(body,'g'),names,dst,len:src.length});
  }else plain.push([src,dst]);
 }
 plain.sort((a,b)=>b[0].length-a[0].length);
 patterns.sort((a,b)=>b.len-a.len);
 compiled={plain,patterns};compiledFor=pack;
 return compiled;
}
export function translateText(text){
 const s=String(text??'');
 if(current==='ko'||!/[가-힣]/.test(s))return s;
 const {plain,patterns}=rules();
 let out=s;
 // long whole sentences first, so unit patterns ({n}명 …) cannot split a sentence that contains a literal number
 for(const [src,dst] of plain)if((src.length>=20||(src.length>=12&&/\d/.test(src)))&&out.includes(src))out=out.split(src).join(dst);
 for(const p of patterns)out=out.replace(p.re,(...m)=>p.dst.replace(/\{(\w+)\}/g,(x,k)=>{const i=p.names.indexOf(k);return i<0?x:m[i+1];}));
 for(const [src,dst] of plain)if(out.includes(src))out=out.split(src).join(dst);
 return out;
}
/** Translates text nodes and title/placeholder/aria-label values; tags and other attributes are kept. */
export function translateHtml(markup){
 const s=String(markup??'');
 if(current==='ko'||!/[가-힣]/.test(s))return s;
 let skip=0; // inside <textarea>/<script>/<style>: user-editable or code, never rewritten
 return s.replace(/(<[^>]*>)|([^<]+)/g,(m,tag,text)=>{
  if(text)return skip?text:translateText(text);
  if(/^<(textarea|script|style)\b/i.test(tag))skip++;
  else if(/^<\/(textarea|script|style)\b/i.test(tag))skip=Math.max(0,skip-1);
  return tag.replace(/(\s(?:title|placeholder|aria-label)=")([^"]*)(")/g,(x,a,v,b)=>a+translateText(v)+b);
 });
}
/** Hangul fragments left after translation, for coverage checks. */
export function untranslated(markup){
 const seen=new Set();
 for(const m of translateHtml(markup).matchAll(/[가-힣][가-힣0-9\s·,.()~%:!?'"·-]*/g))seen.add(m[0].trim());
 return [...seen];
}
