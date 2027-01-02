;(()=>{
'use strict';
const $=id=>document.getElementById(id);
const continuity=new WnerContinuity();
window.WnerAudioPriority=()=>continuity.priority;
const useMSE=RadioStream.supported(),canBook=useMSE||RadioStream.canUseClips();
const stations=Object.fromEntries(WNER.channels.filter(s=>Number.isInteger(s.number)&&s.number>=1&&s.number<=17).map(x=>[x.key,{...x,logo:x.logo||x.cover,tracks:[],online:null}]));
const api=async(path,ms=12000)=>{
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),ms);
 try{const r=await fetch(WNER_API+path,{credentials:'omit',cache:'no-store',signal:ac.signal});if(!r.ok)throw Error('Sin respuesta');return await r.json()}finally{clearTimeout(timer)}
};
let engine=null,scrub=false,ballot='',asked='',expiry=0,flash=0;
const time=n=>Math.floor(Math.max(0,n)/60)+':'+String(Math.floor(Math.max(0,n))%60).padStart(2,'0');
const keys=Object.keys(stations);
const hashKey=()=>keys.includes(location.hash.slice(1))?location.hash.slice(1):'';
const landing=stations[document.body.dataset.landing]?document.body.dataset.landing:'romance';
const landingTitle=document.title;
let selected=hashKey()||landing, modalStation='', state='idle', audio=null, volume=80,muted=false;
const node=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt)x.textContent=txt;return x};
const icon=(button,id)=>button.querySelector('use').setAttribute('href','#'+id);
const imageFor=st=>st.art?.src||st.cover;
function paint(img,st){
 const src=imageFor(st);
 img.alt=st.art?((st.art.kind==='album'?'Portada de ':'Foto de ')+(st.art.kind==='album'?(st.art.album||st.song.title):st.song.artist)):st.full;
 if(img.getAttribute('src')===src)return;
 img.onerror=()=>{img.onerror=null;if(st.art&&imageFor(st)===src){st.art=null;img.src=st.cover;renderInfo(st)}};
 img.src=src;
}
function show(dialog){
 if(dialog.open)return;
 if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
}
function hide(dialog){if(dialog.close)dialog.close();else dialog.removeAttribute('open')}
document.querySelectorAll('dialog:not(#privacyPanel)').forEach(d=>{
 d.addEventListener('click',e=>{if(e.target!==d)return;const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)hide(d)});
 if(!d.close)d.querySelector('.dismiss').onclick=e=>{e.preventDefault();hide(d)};
});
$('info').onclick=()=>show($('infoPanel'));
$('manage').onclick=()=>{hide($('infoPanel'));$('weather').click()};
const current=()=>stations[selected];
// Un enlace de navegación nunca es una señal del dial. Si la señal propia
// caduca durante la escucha, no sustituir los controles de la sesión activa.
const manualAccess=s=>s.url||s===current()&&engine&&state!=='error'?null:s.manualAudio;
const glyph=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const rack=$('cards');
const partnerLabel='Emisora colaboradora de WNER';
const stationTitle=s=>'Canal '+s.number+' · '+s.full+(s.partner?' · Colaboradora':'');
let lastGroup=null;
$('all').querySelector('span').textContent=keys.length+' canales';
$('all').setAttribute('aria-label','Ver los '+keys.length+' canales');
$('dialTitle').textContent='Los '+keys.length+' canales';
for(const s of Object.values(stations)){
 if(lastGroup!==s.partner){
  $('chooser').append(node('h3','dial-group',s.partner?'Emisoras colaboradoras':'Emisoras de WNER'));
  lastGroup=s.partner;
 }
 const play=s.play=node('button','station');play.type='button';play.dataset.station=s.key;
 play.dataset.affiliation=WNER.affiliation(s.number);
 play.style.setProperty('--ink-station',s.ink);play.style.setProperty('--wash',s.ink+'24');
 const thumb=node('span','thumb'),img=node('img');img.src=s.cover;img.loading=s.number<5?'eager':'lazy';img.alt='';thumb.append(img);
 const info=node('span','stationText');info.append(node('b','',s.full),s.caption=node('span','caption'));
 const disc=node('span','discBtn');disc.innerHTML=glyph(s.url?'play':s.manualAudio?'arr':'muted-signal');
 play.append(thumb,info,disc);play.onclick=()=>choose(s.key);rack.append(play);
 const tile=s.tile=node('button','tile'),poster=node('img');poster.alt='';poster.loading='lazy';poster.src=s.cover;
 tile.append(poster,node('b','',s.full),s.sub=node('span'));tile.onclick=()=>{hide($('dial'));choose(s.key)};$('chooser').append(tile);
}
function reveal(){
 const card=current().play,pad=card.getBoundingClientRect().left-rack.getBoundingClientRect().left+rack.scrollLeft;
 if(pad<rack.scrollLeft-1||pad+card.offsetWidth>rack.scrollLeft+rack.clientWidth+1)
  rack.scrollTo({left:Math.max(0,pad),behavior:'auto'});
}
function moveRack(dir){
 const last=rack.scrollWidth-rack.clientWidth,pos=rack.scrollLeft;
 const card=stations.romance.play,step=stations.neon.play.offsetLeft-card.offsetLeft;
 const n=Math.max(1,Math.round(rack.clientWidth/step));
 const x=dir>0&&pos>=last-1?0:dir<0&&pos<1?last:pos+step*n*dir;
 rack.scrollTo({left:x,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
$('rackPrev').onclick=()=>moveRack(-1);$('rackNext').onclick=()=>moveRack(1);
$('all').onclick=$('stationsLink').onclick=e=>{e.preventDefault();show($('dial'));current().tile.focus({preventScroll:true});current().tile.scrollIntoView({block:'nearest'})};
function indicators(){
 for(const s of Object.values(stations)){
  const chosen=s===current(),active=chosen&&state==='live',loading=chosen&&['loading','buffering','retry'].includes(state);
  const manual=manualAccess(s);
  const caption=manual?manual.name:loading?'Conectando':active?'En escucha':!s.url?'Sin señal':s.online===true?'En directo':s.online===false?'Sin señal':s.manualAudio?.name||(s.number===1?'Baladas':'Variada');
  s.caption.textContent='C'+String(s.number).padStart(2,'0')+' · '+(s.partner?'Colaboradora':caption);
  s.sub.textContent='Canal '+s.number+' · '+caption+(manual?' ↗':'');
  if(s.partner){s.play.title=stationTitle(s)+' · '+caption;s.tile.setAttribute('aria-label',stationTitle(s)+' · '+caption)}
  else if(manual)s.tile.setAttribute('aria-label',stationTitle(s)+' · Ver enlace externo a '+manual.name);
  else s.tile.removeAttribute('aria-label');
  s.play.classList.toggle('chosen',chosen);s.tile.classList.toggle('chosen',chosen);
  s.play.classList.toggle('tuning',loading);s.play.classList.toggle('unavailable',!s.url&&!manual);
  s.play.setAttribute('aria-current',String(chosen));s.play.setAttribute('aria-pressed',String(!!(active||loading)));
  const verb=active?'Pausar':loading?'Cancelar':s.url?'Escuchar':'Ver';
  s.play.setAttribute('aria-label',verb+' canal '+s.number+', '+s.full+(s.partner?', '+partnerLabel:'')+(manual?', enlace externo a '+manual.name:!s.url?', sin señal':''));
  icon(s.play,manual?'arr':active?'pause':loading?'close':!s.url?'muted-signal':'play');
 }
}
let mediaKey='';
function syncMetadata(){
 if(!navigator.mediaSession)return;
 const s=current(),t=s.song;
 try{
  navigator.mediaSession.playbackState=state==='live'?'playing':state==='paused'?'paused':'none';
  if(manualAccess(s)){navigator.mediaSession.metadata=null;mediaKey='';return}
  const hd=new URL(s.cover,location.href).href;
  const artwork=[{src:hd,sizes:'1280x1280',type:'image/webp'}];
  // El álbum audible va primero. La portada HD de la emisora es la reserva.
  if(s.art?.src)artwork.unshift({src:new URL(s.art.src,location.href).href});
  const data={title:t?.title||s.full,artist:t?.artist||s.full,
    album:[s.art?.album,t?s.full:s.partner?partnerLabel:'WNER Radio'].filter(Boolean).join(' · '),artwork};
  const key=JSON.stringify(data);
  if(mediaKey===key&&navigator.mediaSession.metadata)return;
  navigator.mediaSession.metadata=new MediaMetadata(data);mediaKey=key;
 }catch{}
}
document.documentElement.style.setProperty('--wn-fade',WNER.fadeMs+'ms');
const sleeve=WnerSleeve($('sleeve'),$('mainArt'),$('cornerBadge'));
function flip(){
 const s=current();
 sleeve.render(s,state);
}
window.addEventListener('wnervisual', e=>{
 const updated=WnerVisual.apply(stations,e.detail);
 if(!updated.length)return;
 for(const s of updated){
  const thumb=s.play.querySelector('img'),poster=s.tile.querySelector('img');
  WnerVisual.swap(thumb,s.cover,s.originalCover);
  WnerVisual.swap(poster,s.cover,s.originalCover);
 }
 if(updated.includes(current())){flip();syncMetadata()}
});
function drawDetails(s){
 const t=s.song,a=s.art;
 $('detailStation').textContent=stationTitle(s);
 $('detailTitle').textContent=t?.title||s.full;
 $('detailCredits').textContent=t?[t.artist,a?.album].filter(Boolean).join(' · '):s.genre||'WNER Radio';
 const c=$('artCredit');c.replaceChildren();
 if(a){
  const origin=a.credit||(/\.apple\.com\//.test(a.source)?'Apple Music':'iHeart');
  c.append(a.kind==='album'?'Portada · ':'Fotografía · ',creditURL(a.source,origin));
  if(a.license)c.append(' · ',creditURL(a.licenseUrl,a.license));
 }else if(t)c.textContent='Imagen de la emisora';
 const official=s.manualAudio,outside=$('outside');
 if(manualAccess(s))$('detailCredits').textContent=official.name+' · Reproductor externo de solo audio';
 outside.textContent=official?'Abrir '+official.name+' en otra pestaña ↗':'Abrir señal de audio';
 outside.hidden=!s.url&&!official;
 if(official||s.url)outside.href=official?.player||s.url;else outside.removeAttribute('href');
 paint($('large'),s);
}
function creditURL(url,title){
 if(!url||!/^https:\/\//.test(url))return document.createTextNode(title);
 const a=node('a','',title);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
}
function details(k){modalStation=k;drawDetails(stations[k]);show($('details'));latidos?.sync()}
const latidos=window.WnerLatidos?.(()=>({engine,state,station:current(),scrub,priority:continuity.priority,detailMatches:modalStation===selected,
 audibleSong:()=>{
  const row=audible(current());
  return row&&!row.program?Catalogo.track(row.label):null;
 }}),()=>details(selected));
$('sleeve').onclick=e=>{if(!latidos?.onCover(e))details(selected)};
const nonMusic=new RegExp(WNER.NON_MUSIC,'u'),contact=new RegExp(WNER.CONTACT,'iu'),generic=new RegExp('^(?:'+WNER.GENERIC+')$','u');
function voteKey(s){
 if(!s.song?.artist||s.song.kind!=='music'||s.song.artist.length>100||s.song.title.length>140)return '';
 function words(raw){
  const val=raw.normalize('NFKD').toLowerCase(),k=val.replace(/\p{M}+/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  return k.length>200||contact.test(val)||nonMusic.test(k)||generic.test(k)||k===Catalogo.norm(s.full)?'':k;
 }
 const a=words(s.song.artist),t=words(s.song.title);
 return !a||!t||a===t?'':'WNER-LIKE-1\n'+s.number+'\n'+a+'\n'+t;
}
const voting=new Set(),sessionTokens=new Map(),sessionVotes=new Map();
function voteFor(k){
 if(!k)return '';
 try{const item=sessionVotes.has(k)?sessionVotes.get(k):WnerPrivacy.get('wner.choice.'+k);return item==='up'||item==='down'?item:''}catch{return ''}
}
function ballotId(k,create){
 const field='wner.ballot.'+k;
 let token=sessionTokens.get(k)||WnerPrivacy.get(field);
 if(!token&&create){
  token=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  WnerPrivacy.set(field,token);
 }
 if(!/^[a-f0-9]{32}$/.test(token||''))throw Error('storage');
 sessionTokens.set(k,token);
 return token;
}
function ballotLayout(){
 const active=!$('voteBox').hidden||!$('voteResult').hidden;
 $('voteBox').parentElement.classList.toggle('with-ballot',active);
 $('player').classList.toggle('vote-open',active);
}
function closeVote(){clearTimeout(expiry);$('voteBox').hidden=true;ballot='';ballotLayout()}
function notice(text){clearTimeout(flash);$('voteResult').textContent=text;$('voteResult').hidden=false;ballotLayout();flash=setTimeout(()=>{$('voteResult').hidden=true;ballotLayout()},3200)}
async function changeVote(k,dir){
 if(!k||k!==voteKey(current())||dir&&(dir!=='up'||state!=='live')||voting.has(k))return;
 const s=current(),channel=s.number,{artist,title}=s.song,direction=dir||'clear';
 closeVote();
 let token;
 try{token=ballotId(k,!!dir)}catch{notice('No se pudo identificar tu voto en este navegador.');return}
 voting.add(k);
 notice(dir?'Enviando tu voto…':'Retirando tu voto…');
 const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),17500);
 let result='No se pudo confirmar. Mantén pulsada la canción para reintentar.';
 try{
  const response=await fetch(WNER_API+'vote',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
   signal:ac.signal,referrerPolicy:'origin',headers:{'Content-Type':'text/plain;charset=UTF-8'},
   body:JSON.stringify({channel,artist,title,direction,token})});
  if(response.status!==200)throw Error('Voto no confirmado');
  const ack=await response.json();
  if(ack?.token!==token||ack?.channel!==channel||ack?.direction!==direction||Object.keys(ack).length!==3||
     ballotId(k,false)!==token)throw Error('Respuesta inesperada');
  sessionVotes.set(k,dir);
  if(dir){WnerPrivacy.set('wner.ballot.'+k,token);WnerPrivacy.set('wner.choice.'+k,dir)}
  else WnerPrivacy.remove('wner.choice.'+k);
  result=dir?'Gracias por votar en '+s.full+'.':'Has retirado tu voto.';
 }catch{}finally{
  clearTimeout(timer);voting.delete(k);
  if(current()===s&&voteKey(s)===k){notice(result);offerVote()}
 }
}
let deferredVote=false;
function offerVote(manual=false){
 const s=current(),k=voteKey(s),el=$('voteBox'),valid=k&&state==='live'&&!document.hidden;
 deferredVote=false;
 if(!valid){closeVote();return}
 const vote=voteFor(k);
 if(voting.has(k)||!manual&&(asked===k||vote))return;
 if(document.querySelector('dialog[open]'))return;
 // El cambio de posición puede adelantar el título al inicio real del nuevo audio.
 // El plazo de voto cuenta desde que el reproductor vuelve a estar listo.
 if(!manual&&(scrub||engine?.q?.target!=null||audio?.seeking||audio?.readyState<3||performance.now()<(engine?.stableAt||0))){
  deferredVote=true;return;
 }
 closeVote();asked=ballot=k;$('voteTitle').textContent=s.song.title+' · '+s.song.artist;
 $('voteResult').hidden=true;
 el.hidden=false;ballotLayout();el.style.setProperty('--expiry',WNER.voteMs+'ms');
 const deadline=Date.now()+WNER.voteMs;
 // Un gesto iniciado en la imagen u otro botón no puede acabar votando.
 // El teclado y los lectores de pantalla conservan la activación semántica.
 const like=$('love');
 let start=null;
 like.onpointerdown=e=>{
  start=e.isPrimary&&e.button===0&&!latidos?.guardVote(e)?{x:e.clientX,y:e.clientY}:null;
 };
 like.onpointercancel=()=>{start=null};
 like.onclick=e=>{
  const began=start;start=null;
  if(e.detail&&((window.PointerEvent&&(!began||Math.hypot(e.clientX-began.x,e.clientY-began.y)>18))||latidos?.guardVote(e)))return;
  if(Date.now()>=deadline||ballot!==k||el.hidden)return;
  changeVote(k,'up');
 };
 expiry=setTimeout(closeVote,WNER.voteMs);
}
$('dismissVote').onclick=closeVote;
let held,press=false;
$('detailBtn').onpointerdown=()=>{press=false;held=setTimeout(()=>{if(state==='live'&&voteKey(current())){press=true;offerVote(true)}},550)};
for(const name of ['pointerup','pointercancel','pointerleave'])$('detailBtn').addEventListener(name,()=>clearTimeout(held));
$('detailBtn').onclick=()=>{if(!press)details(selected);press=false};
document.querySelectorAll('dialog').forEach(x=>x.addEventListener('close',()=>offerVote()));
if(!window.HTMLDialogElement||!HTMLDialogElement.prototype.showModal){
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented)return;
  const open=document.querySelector('dialog[open]:not(#privacyPanel)');
  if(open&&!$('privacyPanel').hasAttribute('open')){e.preventDefault();hide(open)}
 });
}
// Tanto los títulos recientes como los votos pertenecen al número de dial.
let listVersion=0,rankingStation=null;
function recentTitles(s){
 const now=Date.now()+(s.clock||0),rows=[];
 for(const mark of s.tracks){
  if(!Number.isFinite(mark.time)||mark.time>now+400||now-mark.time>3600000)continue;
  const item=mark.program?{title:mark.label,artist:'Programa',kind:'program'}:Catalogo.track(mark.label);
  if(!mark.program&&item?.kind!=='music')continue;
  const last=rows[rows.length-1];
  if(last&&last.title===item.title&&last.artist===item.artist&&last.time-mark.time<30000)continue;
  rows.push({...item,time:mark.time});
  if(rows.length===10)break;
 }
 return rows;
}
async function showStationList(recent){
 if(manualAccess(current()))return;
 const version=++listVersion,s=current(),k=voteKey(s),mine=voteFor(k);
 const valid=()=>version===listVersion&&s===current()&&$('ranking').hasAttribute('open');
 rankingStation=s;
 $('rankingTitle').textContent=stationTitle(s);
 $('best').setAttribute('aria-pressed',String(!recent));
 $('recent').setAttribute('aria-pressed',String(recent));
 $('recent').textContent='Últimas canciones';
 $('rankMessage').textContent=recent?'Consultando las últimas canciones…':'Consultando la clasificación…';
 $('rankList').replaceChildren();
 $('myChoice').textContent=mine&&!recent?(mine==='up'?'Te gusta «'+s.song.title+'».':'Tienes un voto anterior para «'+s.song.title+'».'):'';
 $('undoVote').hidden=!mine||recent;
 $('undoVote').onclick=()=>{if(current()===s)changeVote(k,'');hide($('ranking'))};
 show($('ranking'));
 const row=(item,note)=>{
  const li=node('li');
  li.append(node('b','',note),node('strong','',item.title),node('span','',item.artist));
  $('rankList').append(li);
 };
 try{
  if(recent){
   if(s.url)await refresh(s,true);
   if(!valid())return;
   const items=recentTitles(s);
   $('rankMessage').textContent=items.length?'Última hora de emisión · Hora de tu dispositivo.':
    s.url?'Aún no hay canciones identificadas en la última hora.':'La lista aparecerá cuando esta emisora comience a emitir.';
   for(const item of items)row(item,new Date(item.time).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'}));
   return;
  }
  const d=await api('top?channel='+s.number);
  if(d.channel!==s.number||!Array.isArray(d.items))throw Error();
  if(!valid())return;
  $('rankMessage').textContent=d.items.length?'Las canciones con más votos positivos en esta emisora, en la app y en la web.':s.url?'Todavía no hay votos en esta emisora.':'Esta emisora tendrá su propio Top 10 cuando empiece a emitir.';
  for(const item of d.items.slice(0,10))row(item,item.votes+(item.votes===1?' voto':' votos'));
 }catch{if(valid())$('rankMessage').textContent='No se ha podido actualizar la lista.'}
}
$('topBtn').onclick=$('best').onclick=()=>showStationList(false);
$('recent').onclick=()=>showStationList(true);
$('ranking').addEventListener('close',()=>{if(!$('ranking').hasAttribute('open')){listVersion++;rankingStation=null}});
function renderInfo(s){
 if(s!==current())return;
 const t=s.song;
 $('detailBtn').parentElement.classList.toggle('has-song',!!t);
 $('detailBtn').hidden=!t;
 WnerMotion.song(t?.title,t?[t.artist,s.art?.album].filter(Boolean).join(' · '):'');
 flip();syncMetadata();offerVote();
}
function audible(s){
 const r=engine?.range(),now=Date.now()+(s.clock||0);
 if(engine?.mode==='dvr'){
  let cue;for(let i=engine.cues.length-1;i>=0;i--){if(engine.cues[i].seconds<=r.at+.08){cue=engine.cues[i];break}}
  if(!cue)return null;
  const item=s.tracks.find(x=>x.label===cue.label);
  return {...item,label:cue.label,time:cue.seconds*1000};
 }
 if(!s.url||s.online===false&&(!engine||!engine.played))return null;
 const when=now-(r?.delay||0)*1000, row=s.tracks.find(x=>x.time<=when+400);
 if(!row||when-row.time>1200000)return null;
 return row;
}
function syncSong(){
 const s=current(),row=audible(s),signature=row?row.label+'|'+row.time:'';
 if(signature!==s.signature){
  closeVote();$('voteResult').hidden=true;ballotLayout();
  s.signature=signature;s.song=row?.program?{title:row.label,artist:'',kind:'program'}:row?Catalogo.track(row.label):null;s.art=null;s.searching=false;s.nextCover=0;
  renderInfo(s);
 }
 if(continuity.priority||!WnerPrivacy.allows('art')||!s.song||s.song.kind!=='music'||s.art||s.searching||Date.now()<s.nextCover||document.hidden||state==='loading'||state==='buffering'||engine?.pending)return;
 s.searching=true;
 const job=async()=>{
  if(row.art&&/^https:\/\/1ylqfxg\.cserverhost\.cloud\/v1\//.test(row.art)){
   const a=await Catalogo.valid({src:row.art,source:'https://www.wner.es/',kind:'album',credit:'WNER',album:row.album||''});
   if(a)return a;
  }
  return Catalogo.cover(s.song);
 };
 job().catch(()=>null).then(a=>{if(!WnerPrivacy.allows('art')||s.signature!==signature)return;s.searching=false;s.nextCover=Date.now()+90000;if(a&&s===current()){s.art=a;renderInfo(s)}});
}
window.addEventListener('wnerprivacy',()=>{
 if(!WnerPrivacy.allows('assistance'))continuity.reset();
 else if(!receiveEnabled())WnerPrivacy.set(receiveKey,'on');
 progress();
 for(const s of Object.values(stations)){
  if(!WnerPrivacy.allows('art')){s.art=null;s.searching=false;s.nextCover=0}
 }
 if(!WnerPrivacy.allows('art'))$('large').removeAttribute('src');
 renderInfo(current());syncSong();
});
async function refresh(s,urgent=false){
 if(continuity.priority&&s!==current())return;
 if(s.dynamic||!s.url||s.busy||navigator.onLine===false||document.hidden&&(!engine||s!==current()))return;
 if(Date.now()-(s.checked||0)<(urgent?5500:s===current()?12500:40000))return;
 s.checked=Date.now();s.busy=true;
 try{
  const d=await api('status?channel='+s.number);
  if(d.channel!==s.number||!Array.isArray(d.tracks))throw Error();
  s.online=d.online;s.rate=d.bitrate;s.clock=Number(d.checked)-Date.now();s.recency=Date.now();
  if(d.tracks.length)s.tracks=d.tracks;
 }catch{
  s.online=null;s.rate=null;
  const t=engine&&s===current()?await Catalogo.read(s.key).catch(()=>null):null;
  if(t&&!t.previous){
   const label=[t.artist,t.title].filter(Boolean).join(' - ');
   s.clock=0;
   if(s.tracks[0]?.label!==label)s.tracks=[{label,time:t.time||Date.now()},...s.tracks.slice(0,75)];
  }
 }finally{s.busy=false;indicators();if(s===current()){syncSong();progress()}}
}
function poll(urgent=false){for(const s of Object.values(stations))refresh(s,urgent)}
function renderManualAccess(manual){
 $('player').classList.toggle('manual-audio',!!manual);
 $('listen').hidden=$('topBtn').hidden=!!manual;
 for(const id of ['manualListen','manualPage']){
  const link=$(id);
  link.hidden=!manual;
  if(!manual){link.removeAttribute('href');link.removeAttribute('aria-label');link.querySelector('span').textContent='';continue}
  const player=id==='manualListen',text=(player?'Abrir ':'Página oficial de ')+manual.name;
  link.href=player?manual.player:manual.page;
  link.querySelector('span').textContent=text;
  link.setAttribute('aria-label',text+(player?', reproductor externo de solo audio':'')+', en otra pestaña');
 }
 if(manual){
  if($('reserve').hasAttribute('open'))hide($('reserve'));
  $('voteResult').hidden=true;ballotLayout();
 }
}
function setState(next,message=''){
 state=next;audio=engine?.audio||null;syncVolume();if(next==='loading')scrub=false;
 const s=current(),tuned=!!s.url||!!engine&&s.dynamic&&next!=='error',loading=['loading','retry','buffering'].includes(state),live=state==='live';
 const label=!tuned?'Ver canales':live?'Pausar':loading?'Cancelar':state==='paused'?'Reanudar':state==='error'?'Reintentar':'Escuchar';
 document.body.classList.toggle('playing',live);document.body.classList.toggle('connecting',loading);
 document.body.classList.toggle('silent',!tuned);document.body.dataset.radio=s.key;document.body.dataset.affiliation=WNER.affiliation(s.number);document.body.dataset.state=state;
 document.documentElement.style.setProperty('--accent',s.ink);
 const base=s.suffix?s.full.slice(0,-s.suffix.length):s.full;
 $('headline').replaceChildren(base,node('span','',s.suffix));$('headline').classList.toggle('long-name',s.full.length>12);
 const manual=manualAccess(s);
 renderManualAccess(manual);
 $('genre').textContent=manual?'Reproductor externo en otra pestaña':s.partner?partnerLabel:tuned?s.genre:[s.genre,'Pendiente de emisión'].filter(x=>x&&!s.full.endsWith(' · '+x)).join(' · ');
 $('locationName').textContent='Cuba · Canal '+s.number;
 $('listen').querySelector('span').textContent=label;$('listen').setAttribute('aria-label',label+' · '+s.full);
 icon($('listen'),!tuned?'tuner':live?'pause':loading?'close':'play');
 // Un catálogo vigente no garantiza que este navegador pueda leer el directo.
 // Mantener Cancelar y la reconexión hasta que el oyente elija salir de WNER.
 const backup=!manual&&s.manualAudio&&(next==='error'||loading&&engine?.attempt>=3&&navigator.onLine!==false);
 const alternate=$('alternate'),href=s.manualAudio?.player||s.url;
 $('feedback').hidden=!!manual||(!message&&!backup);
 $('feedbackText').textContent=manual?'':message||(backup?'Recuperando la señal…':'');
 alternate.hidden=!backup&&(next!=='error'||!s.url);
 alternate.textContent=s.manualAudio?'Abrir '+s.manualAudio.name+' ↗':'Abrir señal';
 if(backup)alternate.setAttribute('aria-label','Abrir '+s.manualAudio.name+', reproductor oficial de solo audio en otra pestaña');
 else alternate.removeAttribute('aria-label');
 if(href)alternate.href=href;else alternate.removeAttribute('href');
 $('transport').hidden=!tuned;$('signal').hidden=!tuned;
 if((manual||rankingStation&&rankingStation!==s)&&$('ranking').hasAttribute('open'))hide($('ranking'));
 if(modalStation===selected&&$('details').hasAttribute('open'))drawDetails(s);
 $('topBtn').setAttribute('aria-label','Top 10 y últimas canciones de '+s.full);
 const contact=$('requests'), phone=s.whatsapp||'', digits=phone.replace(/ /g,'').slice(1);
 contact.hidden=!tuned||!/^\+[1-9][0-9 ]+$/.test(phone)||!/^\d{8,15}$/.test(digits);
 contact.querySelector('b').textContent=contact.hidden?'':phone;
 if(contact.hidden){
  contact.removeAttribute('href');contact.removeAttribute('aria-label');contact.removeAttribute('title');
 }else{
  contact.href='https://wa.me/'+digits+'?text='+encodeURIComponent('¡Hola, '+s.full+'! Me gustaría pedir la canción ');
  contact.title='Pedir una canción en '+s.full;
  contact.setAttribute('aria-label',contact.title+' por WhatsApp al '+phone);
 }
 document.title=manual?s.full+' · Canal '+s.number+' | WNER Radio Cuba':selected===landing?landingTitle:s.full+(s.url?' en vivo':' · Sin señal')+(s.partner?' · Colaboradora de WNER':' | WNER Radio Cuba');indicators();syncSong();renderInfo(s);progress();
}
function stop(){engine?.stop();engine=null;asked='';closeVote();setState('idle')}
function leaveForAudio(e){
 if(e.defaultPrevented||e.type==='auxclick'&&e.button!==1)return;
 if(engine&&e.currentTarget.href===current().manualAudio?.player)stop();
}
for(const link of [$('alternate'),$('outside')]){
 link.rel='noopener noreferrer';
 link.addEventListener('click',leaveForAudio);
 link.addEventListener('auxclick',leaveForAudio);
}
function start(k,reserve=false){
 if(k!==selected||!engine||(engine.mode==='dvr')!==reserve)asked='';
 closeVote();
 engine?.stop();engine=null;selected=k;$('voteResult').hidden=true;ballotLayout();
 try{history.replaceState(history.state,'','#'+k)}catch{}
 reveal();
 if(!current().url){setState('idle');return}
 engine=new RadioStream(current(),setState);engine.start(reserve);refresh(current(),true);
}
function choose(k){
 if(!stations[k])return;
 if(k===selected&&engine){
  if(['live','paused'].includes(state)){engine.toggle();return}
  if(state!=='error'){stop();return}
 }
 start(k);
}
const dial=new WnerDial(stations);
let reading=false;
const announced=new Set();
function renderDial(before){
 indicators();
 if(before!==current().url&&(!engine||state==='error'))setState(engine?'error':'idle');
}
function expireDial(){
 const before=current().url;
 if(dial.expire())renderDial(before);
}
async function scanDial(){
 expireDial();
 if(reading||document.hidden||navigator.onLine===false)return;
 reading=true;
 try{
  const snapshot=await api('dial',8000),before=current().url;
  const added=dial.apply(snapshot);
  if(!added)return;
  renderDial(before);
  const first=added.find(s=>!announced.has(s.number));
  for(const s of Object.values(stations))if(s.dynamic&&s.url)announced.add(s.number);
  if(first&&!document.querySelector('dialog[open]')){
   const text='Canal '+first.number+' · '+first.full+' ya está en vivo';
   if(!ballot)notice(text);
   else setTimeout(()=>{if(first.url&&!document.hidden&&!ballot&&$('voteResult').hidden)notice(text)},WNER.voteMs+300);
  }
 }catch{}finally{reading=false}
}
function cycle(step){
 expireDial();
 const key=dial.next(selected,step);
 if(key===selected)return false;
 if(engine&&!['paused','error'].includes(state))start(key);
 else{
  engine?.stop();engine=null;closeVote();asked='';$('voteResult').hidden=true;ballotLayout();
  selected=key;setState('idle');reveal();
  try{history.replaceState(history.state,'','#'+key)}catch{}
 }
 return true;
}
$('listen').onclick=()=>current().url||engine&&state!=='error'?choose(selected):$('all').click();
// The presentation is independent of the audio session. Reconnects never reopen it.
let wide=false, lastPress=null, swipe=null, suppressClickUntil=0;
const root=document.documentElement;
let nativeScreen=!!(root.requestFullscreen && document.fullscreenEnabled);
const isNative=()=>document.fullscreenElement===root;
function topOfPage(){window.scrollTo(0,0)}
function updateStage(){
 const expand=$('stage'),maximize=wide&&nativeScreen&&!isNative();
 const label=!wide?'Ampliar reproductor':maximize?'Pantalla completa':isNative()?'Salir de pantalla completa':'Volver a las emisoras';
 expand.title=label;
 expand.setAttribute('aria-label',label);
 expand.setAttribute('aria-pressed',String(isNative()||wide&&!nativeScreen));
 icon(expand,wide&&!maximize?'shrink':'screen');
}
function setView(next,source){
 if(wide===next)return;
 wide=next;
 if(next)lastPress=source||$('listen');
 document.body.classList.toggle('expanded',wide);
 if(!wide && isNative())document.exitFullscreen().catch(()=>{});
 if(!wide && source!==$('listen')){
   const origin=lastPress?.classList.contains('station')?stations[selected].play:lastPress;
   if(origin?.isConnected)origin.focus({preventScroll:true});
 }
 updateStage();
 topOfPage();
}
$('backToList').onclick=()=>setView(false);
$('stage').onclick=()=>{
 if(!wide){setView(true,$('stage'));return}
 if(!nativeScreen){setView(false);return}
 if(isNative()){document.exitFullscreen().catch(()=>{});return}
 root.requestFullscreen().catch(()=>{nativeScreen=false;updateStage()});
};
document.addEventListener('fullscreenchange',updateStage);
$("homeBrand").onclick=e=>{if(document.body.dataset.landing&&!wide&&!engine)return;e.preventDefault();if(wide)setView(false);topOfPage();reveal()};
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'&&wide&&!isNative()){e.preventDefault();setView(false);return}
 if(e.target.matches('input,textarea,select,[contenteditable]')||e.repeat)return;
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
  e.preventDefault();cycle(e.key==='ArrowRight'?1:-1);
  if(e.target.classList.contains('station'))stations[selected].play.focus({preventScroll:true});
 }
});
const platter=$('turntable');
const cover=$('sleeve');
const gentle=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let movement;
function finishDrag(){
 if(swipe?.moved){latidos?.resetCover();suppressClickUntil=performance.now()+400}
 swipe=null;platter.style.removeProperty('transform');
}
window.addEventListener('pointerdown',e=>{
 if(swipe&&e.pointerId!==swipe.id){swipe.moved=true;finishDrag()}
 const zoom=e.target.closest?.('#ampliarPortada');
 // El carril de los corazones y la portada conservan la misma zona táctil durante el giro.
 const inside=!!zoom||cover.contains(e.target)||e.target===platter;
 if(!inside||!e.isPrimary||e.button!==0)return;
 movement?.cancel();suppressClickUntil=0;
 swipe={time:performance.now(),x:e.clientX,y:e.clientY,id:e.pointerId,key:selected,zoom,slop:e.pointerType==='mouse'?11:20,min:Math.max(38,Math.min(64,cover.clientWidth*.17))};
 try{(zoom||cover).setPointerCapture(e.pointerId)}catch{}
},true);
cover.addEventListener('dragstart',e=>e.preventDefault());
window.addEventListener('pointermove',e=>{
 if(!swipe||swipe.id!==e.pointerId)return;
 const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;
 if(Math.hypot(dx,dy)<swipe.slop)return;
 swipe.moved=true;
 if(!swipe.axis)swipe.axis=Math.abs(dx)>Math.abs(dy)*1.4?'x':'y';
 if(swipe.axis!=='x')return;
 if(!gentle())platter.style.transform='translateX('+Math.max(-24,Math.min(24,dx*.22))+'px)';
 if(!swipe.warm&&Math.abs(dx)>28&&state==='live'&&!continuity.priority&&!navigator.connection?.saveData){
  swipe.warm=true;
  const target=dial.next(selected,dx>0?1:-1);
  if(target!==selected){
   const link=document.createElement('link');
   link.rel='preconnect';link.crossOrigin='anonymous';link.href=new URL(stations[target].url).origin;
   document.head.append(link);setTimeout(()=>link.remove(),4500);
  }
 }
},true);
platter.addEventListener('contextmenu',e=>{if(swipe&&state==='live'&&swipe.slop===20)e.preventDefault()});
window.addEventListener('pointercancel',e=>{
 if(swipe?.id===e.pointerId){swipe.moved=true;finishDrag()}
},true);
window.addEventListener('blur',finishDrag);
window.addEventListener('pointerup',e=>{
 if(!swipe||swipe.id!==e.pointerId)return;
 const dx=e.clientX-swipe.x,dy=e.clientY-swipe.y,dir=dx>0?1:-1;
 const valid=swipe.key===selected&&swipe.axis!=='y'&&Math.abs(dx)>=swipe.min&&Math.abs(dx)>Math.abs(dy)*1.6;
 swipe.moved=swipe.moved||Math.hypot(dx,dy)>=swipe.slop;
 const zoom=swipe.zoom,start=swipe;
 const tapped=!swipe.moved&&swipe.key===selected;
 finishDrag();
 // Cada toque se procesa al soltar. Omitimos el clic de compatibilidad para
 // no contar un solo toque como dos. La lupa conserva su clic nativo.
 if(zoom)latidos?.resetCover();
 if(!tapped||(!zoom&&latidos?.onCover(e,start)))suppressClickUntil=performance.now()+550;
 if(valid&&cycle(dir)){
  if(!gentle()&&platter.animate)movement=platter.animate([{transform:'translateX('+(-20*dir)+'px)',opacity:.78},{transform:'translateX(0)',opacity:1}],{duration:205,easing:'ease-out'});
  if(e.pointerType==='touch')try{navigator.vibrate?.(12)}catch{}
 }
},true);
platter.addEventListener('click',e=>{
 if((e.detail||e.pointerType)&&performance.now()<suppressClickUntil){e.stopImmediatePropagation();e.preventDefault()}
},true);
try{
 const n=WnerPrivacy.get('wner.volume');
 if(n!==null&&Number(n)>0&&Number(n)<=100)volume=Number(n);
}catch{}
function syncVolume(){
 const value=muted?0:volume;
 $('gain').value=value;$('gain').style.setProperty('--vol',value+'%');
 icon($('muteBtn'),value?'volume':'mute');
 $('muteBtn').setAttribute('aria-label',value?'Silenciar':'Activar sonido');
 if(audio){
  try{
   audio.volume=volume/100;
   if(volume>0&&volume<100&&Math.abs(audio.volume-volume/100)>.02)$('gain').hidden=true;
  }catch{$('gain').hidden=true}
  audio.muted=value===0;
 }
}
$('gain').oninput=e=>{volume=Number(e.target.value);muted=false;syncVolume();try{WnerPrivacy.set('wner.volume',String(volume))}catch{}};
$('muteBtn').onclick=()=>{if(!volume){volume=80;muted=false}else muted=!muted;syncVolume()};
$('shareBtn').onclick=async()=>{
 const url='https://www.wner.es/'+({romance:'romance106.html',neon:'neonradio-xl.html'}[selected]||'#'+selected),title=stations[selected].full;
 const text=manualAccess(current())?stationTitle(current())+' en WNER Radio':'Escucha '+title+' en WNER Radio';
 if(navigator.share){try{await navigator.share({title,text,url});return}catch(e){if(e.name==='AbortError')return}}
 $('shareTitle').textContent=title;$('link').value=url;$('copyLink').textContent='Copiar enlace';
 $('sendWhatsApp').href='https://wa.me/?text='+encodeURIComponent(text+' '+url);show($('sharePanel'));
};
$('link').onclick=()=>$('link').select();
$('copyLink').onclick=async()=>{
 try{await navigator.clipboard.writeText($('link').value);$('copyLink').textContent='Enlace copiado'}
 catch{$('link').focus();$('link').select();$('copyLink').textContent='Selecciona «Copiar» en tu dispositivo'}
};
function previous(r){
 if(!r||!engine||engine.mode==='native')return null;
 const s=current(),now=Date.now()+(s.clock||0);
 const marks=engine.mode==='dvr'?engine.cues.map(c=>({at:c.seconds,label:c.label})):s.tracks.map(c=>({at:r.right-(now-c.time)/1000,label:c.label})).reverse();
 const eligible=marks.filter((c,i)=>c.at>=r.left&&c.at<r.at-1&&marks[i+1]?.at<=r.at&&marks[i+1]?.at-c.at>=WNER.minTrack&&Catalogo.track(c.label)?.kind==='music').slice(-WNER.songs);
 return eligible[eligible.length-1]?.at??null;
}
const receiveKey='wner.choice.receive.v1';
function receiveEnabled(){return WnerPrivacy.get(receiveKey)!=='off'}
function assistView(r,enabled,receiving){
 const c=continuity,p=c.plan;
 $('assistToggle').checked=receiving;
 $('assistSend').checked=enabled;
 $('confirmNetwork').hidden=!c.usable||c.network!=='unknown';
 $('mobileNow').checked=c.confirmed;
 const note=$('protection');
 note.classList.toggle('caution',c.priority);
 let text='';
 if(enabled){
  text=!engine?'La asistencia se conecta al escuchar.':state==='paused'?'Asistencia en pausa.':
   navigator.connection?.saveData?'Asistencia local para ahorrar datos.':
   engine.mode==='native'?'El directo nativo no permite medir las tramas. Usa la reserva para activar la asistencia.':
   current().dynamic?(c.forecast?'Predicción de cortes en este dispositivo.':'Asistencia local.'):
   engine.pending||navigator.onLine===false?'Sin conexión con el asesor.':
   p?(p.maintenance?'Mantenimiento previsto.':p.shared?'Aviso compartido en esta emisora.':'Asistencia de WNER conectada.')+
    ' Reserva aconsejada '+time(c.goal)+'.':
   c.failed?'Asistencia local. WNER volverá a intentarlo.':
   c.request?'Consultando la reserva con WNER…':r?.ahead<8?'Se necesitan 8 segundos de audio por escuchar para consultar a WNER.':'Esperando audio para consultar a WNER.';
 }
 if(receiving&&c.bulletin){
  text=c.bulletin.maintenance?'WNER avisa de mantenimiento próximo.':'WNER ha detectado cortes de recepción en este canal.';
 }else if(receiving&&!enabled&&c.predicted)text='La reserva podría agotarse. Se dará prioridad al audio.';
 if(c.priority)text=(text?text+' ':'')+'El audio tiene prioridad. Las carátulas y otras consultas pueden esperar.';
 note.textContent=text;note.hidden=!text;
}
$('assistToggle').onchange=e=>{
 WnerPrivacy.set(receiveKey,e.target.checked?'on':'off');
 if(!e.target.checked&&WnerPrivacy.allows('assistance'))WnerPrivacy.assistance(false);
 continuity.reset();progress();
};
$('assistSend').onchange=e=>{
 if(e.target.checked)WnerPrivacy.set(receiveKey,'on');
 WnerPrivacy.assistance(e.target.checked);
 progress();
};
$('mobileNow').onchange=e=>{continuity.confirmMobile(e.target.checked);progress()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)continuity.reset()});
window.addEventListener('offline',()=>continuity.reset());
navigator.connection?.addEventListener?.('change',()=>{
 if(continuity.confirmed||continuity.network!==continuity.networkType()||navigator.connection.saveData)continuity.reset();
 progress();
});
function progress(){
 const s=current(),r=engine?.range(),seek=$('seek');
 const assistance=WnerPrivacy.allows('assistance');
 const seconds=WnerDial.reservation(s),bookable=canBook&&seconds>0;
 const halfAvailable=seconds===1800;
 const receiving=receiveEnabled();
 continuity.update(engine,state,r,assistance,receiving);
 latidos?.sync();
 if(manualAccess(s)){
  $('liveText').textContent='Solo audio';
  $('signalText').textContent=$('length').textContent=$('delay').textContent='';
  $('goLive').disabled=$('book').hidden=$('book').disabled=true;
  return;
 }
 const native=engine?engine.mode==='native':!useMSE;
 const manual=native||!!engine?.clips;
 const online=navigator.onLine!==false,net=online&&!engine?.pending;
 const shifting=!!(r&&r.length>.8&&!native),delay=r?.delay||0;
 const reception=!online?'Sin conexión':engine?.pending?'En reserva':state==='retry'?'Reconectando':state==='buffering'?'Cargando':state==='live'?(continuity.priority?'Prioridad al audio':'Recibiendo'):s.online===true?'Disponible':s.online===false?'Sin señal':'Recepción';
 const rate=s.rate?s.rate+' kb/s':'';
 $('signal').dataset.level=!net?'0':state==='buffering'||continuity.local===2?'1':continuity.priority?'2':state==='live'?'4':s.online&&state!=='retry'?'3':'0';
 $('signalText').textContent=rate&&net&&s.online&&!continuity.priority?rate:continuity.priority&&net?'Reserva':reception;
 $('signal').title=reception+' · Consultar la reserva';
 $('signal').setAttribute('aria-label',[reception,rate,'Consultar la reserva'].filter(Boolean).join(' · '));
 $('liveText').textContent=!s.url?'Sin señal':({loading:'Conectando',retry:'Reconectando',buffering:'Cargando',error:'Sin conexión',paused:'En pausa'})[state]||(delay>9?'Diferido':state==='idle'?(s.online===false?'Sin señal':'Disponible'):'En directo');
 if(!scrub){
  seek.min=r?.left||0;seek.max=r?.right||0;seek.value=r?.at||0;
  seek.style.setProperty('--pos',(shifting?Math.max(0,Math.min(100,(r.at-r.left)/r.length*100)):0)+'%');
  seek.setAttribute('aria-valuetext',delay>1?time(delay)+' detrás del directo':'En vivo');
 }
 seek.disabled=!shifting;
 $('rewind').disabled=!shifting||r.at-r.left<1;
 $('forward').disabled=!shifting||r.ahead<2;
 $('prevSong').disabled=previous(r)==null;
 $('goLive').disabled=!online||!s.url;
 $('length').textContent='TimeShift · '+(!native&&r?.length?time(Math.min(WNER.limit,r.length)):bookable?(halfAvailable||engine?.startup===1800?'30 min':'Hasta 1 h'):'Directo');
 if(!scrub)$('delay').textContent=engine?.pending?(online?'Reserva · ':'Sin red · ')+time(r.ahead)+' restantes':r?.long?'Llenando reserva…':delay>9?'−'+time(delay)+' del directo':state==='paused'?'En pausa':'';
 if($('reserve').hasAttribute('open')){
  document.querySelector('.assistBox').hidden=s.dynamic;
  assistView(r,assistance,receiving);
  $('reserveTitle').textContent=stationTitle(s);
  $('reception').textContent=[reception,rate].filter(Boolean).join(' · ');
  $('bufferStats').textContent=r&&!native?'En memoria '+time(r.length)+' · Por escuchar '+time(r.ahead):'';
  const half=engine?.startup===1800;
  $('book').textContent=halfAvailable?'Usar reserva de 30 min':half&&s.number!==14?'Volver a consultar la reserva':'Usar reserva de hasta 1 h';
  $('explain').textContent=half?'El servidor ha ofrecido 30 minutos. En «Por escuchar» puedes ver cuánto se ha cargado para un corte de cobertura.':!canBook?'La reserva no está disponible en este navegador. Puedes escuchar en directo.':manual?'Elige la reserva para escuchar en diferido y volver hasta una hora, según la reserva disponible. Puede haber una pausa breve entre tramos. En vivo vuelve al directo.':'La escucha en directo acumula hasta una hora desde que empiezas. La pausa conserva el punto de escucha mientras haya espacio.';
  if(halfAvailable&&canBook)$('explain').textContent='Noticias tiene 30 minutos de reserva. Pulsa «En vivo» para regresar al directo.';
  if(s.number===14&&!bookable&&canBook)$('explain').textContent='El servidor no ofrece una grabación previa del canal '+s.number+' en este momento. '+(r?.length&&!native?'Puedes volver al audio que ya recibió este dispositivo.':'Puedes escuchar en directo.');
  $('book').hidden=!bookable;$('book').disabled=!online;$('directMode').disabled=navigator.onLine===false;
  $('quota').hidden=!bookable;
  $('quota').textContent=(halfAvailable?'Media hora usa unos 43 MB a 192 kb/s':'Una hora usa unos 86 MB a 192 kb/s')+'. Sin red solo se puede escuchar el audio ya cargado. Al cambiar de emisora se vacía la memoria del canal anterior.';
 }
}
$('seek').oninput=e=>{scrub=true;const r=engine.range();$('delay').textContent='−'+time(r.right-e.target.value)+' del último audio';e.target.style.setProperty('--pos',(e.target.value-r.left)/r.length*100+'%')};
$('seek').onchange=e=>{scrub=false;engine?.seek(+e.target.value);tick()};
$('seek').onpointercancel=$('seek').onblur=()=>scrub=false;
$('rewind').onclick=()=>engine?.seek(engine.range().at-15);
$('forward').onclick=()=>engine?.seek(engine.range().at+15);
$('prevSong').onclick=()=>{const t=previous(engine?.range());if(t!=null)engine.seek(t+.1)};
$('goLive').onclick=()=>engine?engine.live():start(selected);
$('bufferInfo').onclick=$('signal').onclick=()=>{if(manualAccess(current()))return;show($('reserve'));progress();if(current().number===14)scanDial()};
$('book').onclick=()=>{if(!canBook||!WnerDial.reservation(current())||navigator.onLine===false)return;hide($('reserve'));start(selected,true)};
$('directMode').onclick=()=>{hide($('reserve'));$('goLive').click()};
window.addEventListener('hashchange',()=>{const k=hashKey();if(k&&k!==selected){stop();selected=k;setState('idle');reveal()}});
window.addEventListener('online',()=>{if(state==='retry')start(selected);else engine?.refillDirect?.(true);poll(true)});
window.addEventListener('offline',()=>{for(const s of Object.values(stations)){s.rate=null;s.online=null}indicators();progress()});
window.addEventListener('pagehide',stop);
window.addEventListener('resize',()=>requestAnimationFrame(reveal));
if(navigator.mediaSession){
 const skip=cycle;
 for(const [action,handler] of Object.entries({play:()=>{if(state==='paused')engine.toggle();else if(!audio&&current().url)start(selected)},pause:()=>{if(state==='live')engine.toggle()},stop,previoustrack:()=>skip(-1),nexttrack:()=>skip(1),seekbackward:()=>$('rewind').click(),seekforward:()=>$('forward').click()})){
  try{navigator.mediaSession.setActionHandler(action,handler)}catch{}
 }
}
function tick(){if(!document.hidden||engine){progress();syncSong();if(deferredVote)offerVote()}}
scanDial();setInterval(scanDial,60000);window.addEventListener('online',scanDial);
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishDrag();else scanDial()});
syncVolume();setState('idle');reveal();poll();setInterval(()=>poll(),5000);setInterval(tick,600);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){poll(true);tick();offerVote()}else closeVote()});
})();
