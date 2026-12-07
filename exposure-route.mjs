/* Oral / surface deposition is not a reproductive-route exposure.
 * Shared by the analyzer (drops new events) and the engine (neutralizes already stored events on replay).
 * Deliberately tight: the location must be directly attached to the deposition verb, so a stray
 * "손"/"입술" earlier in the sentence cannot cancel a genuine internal exposure. */
const LOCATION=String.raw`(?:입\s*(?:안|속)?|혀|목구멍|목\s*안|얼굴|볼|뺨|가슴|배|등|엉덩이|허벅지|밖|바깥|체외|口(?:の中|内)?|舌|喉|顔|胸|腹)`;
const PARTICLE=String.raw`\s*(?:안|속|위)?\s*(?:에다가|에다|에\s*대고|에|으로|로|に|へ)?`;
const FILLER=String.raw`(?:\s*(?:그대로|전부|가득|듬뿍|한\s*번\s*더|결국|참지\s*못하고|마저|또))*`;
const VERB=String.raw`(?:사정|쌌|싸냈|뿌렸|쏟았|射精|出し|かけ)`;
const KOJA=new RegExp(`${LOCATION}${PARTICLE}${FILLER}\\s*${VERB}`,'u');
const ENGLISH=/\b(?:came|cum|cums|cumming|ejaculated|spilled|shot)\b[^.!?\n]{0,20}?\b(?:mouth|tongue|throat|face|chest|stomach|belly|back|outside)\b/i;
/* Chinese puts the verb first: "射在她嘴里", "射到了脸上", "全都射进喉咙". */
const ZH_LOCATION=String.raw`(?:嘴(?:里|中)?|口(?:中|腔|里)|舌头?|喉咙|喉间|脸(?:上|颊)?|胸(?:口|前|上)?|乳房|肚子|小腹上|腹部|背(?:上|部)|臀部|屁股|大腿|腿间|手(?:上|心|里)|体外|外面)`;
const ZH_RAW=new RegExp(String.raw`(?:射|射精|喷|浇|泄)(?:了)?\s*(?:在|到|进|满|上)(?:了)?\s*(?:[^\s，。！？,.!?]{0,4}?的)?\s*${ZH_LOCATION}|${ZH_LOCATION}(?:里|上)?\s*(?:射|射精)了?`,'u');
const ZH_INTERNAL=/(?:阴道|子宫|宫口|生殖腔|小穴|穴(?:里|内|中)|体内|内射|射(?:在|进)(?:了)?(?:她|他)?(?:的)?(?:里面|深处))/u;
const INTERNAL=/(?:질(?:\s*(?:안|속|내|구))?(?:에|으로|에서)|질\s*(?:안|속|내)|자궁|보지|膣|子宮|vagina|womb|cervix)/iu;
export function nonReproductiveDeposition(evidence){
 const t=String(evidence||'');
 return (KOJA.test(t)||ENGLISH.test(t)||ZH_RAW.test(t))&&!INTERNAL.test(t)&&!ZH_INTERNAL.test(t);
}
