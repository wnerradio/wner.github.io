'use strict';
// Solo la decisión de privacidad se conserva antes de habilitar preferencias.
window.WnerPrivacy=(()=>{
 const $=id=>document.getElementById(id);
 const key='wner.consent.v1',duration=180*864e5;
 const types=['weather','art','news','preferences','assistance'],session=new Map();
 const panel=$('privacyPanel'),options=$('privacyOptions'),summary=$('privacySummary');
 const defaults=()=>({weather:false,art:false,news:false,preferences:false,assistance:false,until:0});
 function load(){
  try{
   const p=JSON.parse(localStorage.getItem(key));
   if(p&&typeof p==="object"&&!Object.prototype.hasOwnProperty.call(p,"assistance"))p.assistance=false;
   if(p&&Number.isSafeInteger(p.until)&&p.until>Date.now()&&p.until<=Date.now()+duration+60000&&types.every(n=>typeof p[n]==='boolean'))return p;
  }catch{}
  return defaults();
 }
 let selection=load(),timer,lastFocus;
 const allows=n=>selection.until>Date.now()&&types.includes(n)&&selection[n]===true;
 function remove(k){session.delete(k);try{localStorage.removeItem(k)}catch{}}
 function get(k){
  if(session.has(k))return session.get(k);
  if(allows('preferences'))try{return localStorage.getItem(k)}catch{}
  return null;
 }
 function set(k,value){
  session.set(k,String(value));
  if(allows('preferences')){
   try{localStorage.setItem(k,String(value));if(localStorage.getItem(k)===String(value)){session.delete(k);return true}}catch{}
  }
  return false;
 }
 function cleanup(){
  if(!allows('preferences')){
   try{
    for(let i=localStorage.length-1;i>=0;i--){
     const k=localStorage.key(i);
     if(/^wner\.(?:volume$|weather$|choice\.|ballot\.|release\.)/.test(k))localStorage.removeItem(k);
    }
   }catch{}
  }else if(!allows('weather'))remove('wner.weather');
 }
 function show(config,requested){
  const wasOpen=panel.hasAttribute('open');
  if(!wasOpen)lastFocus=document.activeElement;
  $('privacyTitle').textContent=config?'Configura tu privacidad':'Cookies y privacidad';
  options.hidden=!config;summary.hidden=config;
  $('privacyConfig').hidden=config;$('privacySave').hidden=!config;
  for(const name of types){
   const el=$('allow-'+name);el.checked=allows(name);
   el.parentElement.classList.toggle('requested',requested===name);
  }
  if(!wasOpen){
   if(panel.showModal)panel.showModal();
   else{panel.setAttribute('open','');panel.classList.add('privacyFallback')}
  }
  $('privacyTitle').focus({preventScroll:true});panel.scrollTop=0;
 }
 function configure(requested){show(true,requested)}
 function assistance(value){
  if(selection.until<=Date.now()){configure('assistance');return}
  selection.assistance=value===true;
  try{localStorage.setItem(key,JSON.stringify(selection))}catch{try{localStorage.removeItem(key)}catch{}}
  announce();
 }
 function close(){
  if(panel.close)panel.close();else panel.removeAttribute('open');
  if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
 }
 function checkExpiry(){
  clearTimeout(timer);
  if(!selection.until)return;
  if(selection.until<=Date.now()){
   selection=defaults();cleanup();
   try{localStorage.removeItem(key)}catch{}
   announce();show(false);return;
  }
  timer=setTimeout(checkExpiry,Math.min(864e5,selection.until-Date.now()+1));
 }
 function announce(){window.dispatchEvent(new Event('wnerprivacy'))}
 function decide(all){
  const p=defaults();p.until=Date.now()+duration;
  for(const n of types)p[n]=all==null?$('allow-'+n).checked:all;
  // Aceptar todo incluye compartir la recepción. Configurar conserva la elección individual.
  selection=p;cleanup();
  try{localStorage.setItem(key,JSON.stringify(p))}catch{try{localStorage.removeItem(key)}catch{}}
  close();checkExpiry();announce();
 }
 $('privacyAccept').onclick=()=>decide(true);
 $('privacyReject').onclick=()=>decide(false);
 $('privacyConfig').onclick=()=>configure();
 $('privacySave').onclick=()=>decide(null);
 $('cookies').onclick=()=>show(false);
 $('privacyMore').onclick=()=>{
  const d=$('infoPanel');if(d.close)d.close();else d.removeAttribute('open');
  show(false);
 };
 panel.addEventListener('cancel',e=>{e.preventDefault();close()});
 if(!panel.showModal)panel.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();close();return}
  if(e.key!=='Tab')return;
  const items=Array.from(panel.querySelectorAll('button,input,summary,a')).filter(x=>x.getClientRects().length);
  const a=items[0],b=items[items.length-1];
  if(e.shiftKey&&(document.activeElement===a||document.activeElement===$('privacyTitle'))){e.preventDefault();b.focus()}
  else if(!e.shiftKey&&document.activeElement===b){e.preventDefault();a.focus()}
 });
 window.addEventListener('storage',e=>{
  if(e.key!==key&&e.key!==null)return;
  selection=load();cleanup();checkExpiry();announce();
  if(selection.until){if(panel.hasAttribute('open'))close()}else show(false);
 });
 window.addEventListener('pageshow',e=>{
  if(e.persisted){
   let saved=selection;
   try{void localStorage.length;saved=load()}catch{}
   if(JSON.stringify(saved)!==JSON.stringify(selection)){selection=saved;cleanup();announce();if(!selection.until)show(false)}
  }
  checkExpiry();
 });
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkExpiry()});
 if(selection.until){cleanup();checkExpiry()}else show(false);
 return Object.freeze({allows,configure,get,set,remove,assistance});
})();
