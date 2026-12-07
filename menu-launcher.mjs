/**
 * Adds non-floating entry points to SillyTavern's extension (wand) menu and
 * extension menu. No duplicate launcher is inserted into extension settings.
 */
export const MENU_ENTRY_ID='abop-extension-menu-entry';
export const SETTINGS_ENTRY_ID='abop-extension-settings-entry';

/** @param {Document} doc @param {()=>void} openPanel */
export function mountExtensionLaunchers(doc,openPanel,tr=x=>x){
 const menu=doc.getElementById('extensionsMenu');
 if(menu&&!doc.getElementById(MENU_ENTRY_ID)){
  const entry=doc.createElement('div');
  entry.id=MENU_ENTRY_ID;
  entry.className='list-group-item flex-container flexGap5 interactable';
  entry.setAttribute('role','button');
  entry.setAttribute('tabindex','0');
  entry.setAttribute('aria-label',tr('그날의 사정 열기'));
  entry.title=tr('그날의 사정 상태창·초기 분석·설정 열기');
  const glyph=doc.createElement('span');
  glyph.className='fa-solid fa-heart-pulse extensionsMenuExtensionButton';
  glyph.setAttribute('aria-hidden','true');
  const name=doc.createElement('span');
  name.className='abop-menu-entry-label';
  name.textContent=tr('그날의 사정');
  entry.append(glyph,name);
  entry.addEventListener('click',openPanel);
  entry.addEventListener('keydown',event=>{
   if(event.key!=='Enter'&&event.key!==' ')return;
   event.preventDefault();openPanel();
  });
  menu.appendChild(entry);
 }
 const label=doc.querySelector(`#${MENU_ENTRY_ID} .abop-menu-entry-label`);
 if(label){label.textContent=tr('그날의 사정');label.parentElement.title=tr('그날의 사정 상태창·초기 분석·설정 열기');label.parentElement.setAttribute('aria-label',tr('그날의 사정 열기'));}
 // Remove the redundant settings-area launcher, including one left by a previous version.
 doc.getElementById(SETTINGS_ENTRY_ID)?.remove();
 return {menu:!!menu,settings:true};
}
