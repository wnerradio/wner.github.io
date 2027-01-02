'use strict';
// Reacciones de la escucha actual. No se guardan en el navegador ni comparten identificadores con los votos.
window.WnerLatidos=function(getPlayer,showDetails){
 const button=document.getElementById('latido'),cover=document.getElementById('sleeve'),lane=document.getElementById('latidos');
 if(!button||!cover||!lane)return;
 const canSend=!!(window.fetch&&window.AbortController&&window.crypto?.getRandomValues);
 const help=document.getElementById('latidoAyuda'),originalHelp=help?.textContent;
 const detail=document.getElementById('details'),large=document.getElementById('large');
 const extra=document.createElement('button'),extraLane=document.createElement('span');
 extra.type='button';extra.id='latidoDetalle';extra.hidden=true;
 extra.append(button.querySelector('svg').cloneNode(true));
 extraLane.className='latidosDetalle';extraLane.setAttribute('aria-hidden','true');
 large?.parentElement.append(extra,extraLane);
 // Capas independientes del giro de la imagen y del carril de la sala.
 function centerLayer(parent){
  const layer=document.createElement('span');
  layer.className='latidosCentro';layer.setAttribute('aria-hidden','true');
  parent?.append(layer);
  return layer;
 }
 const center=centerLayer(cover.parentElement),bigCenter=centerLayer(large?.parentElement);
 // La lupa es hermana de la portada. Tiene su propio foco y no gira con el disco.
 const zoom=document.createElement('button'),coverLabel=cover.getAttribute('aria-label');
 zoom.id='ampliarPortada';zoom.type='button';zoom.hidden=true;
 zoom.title='Ampliar portada y ver detalles';
 zoom.setAttribute('aria-label',zoom.title);zoom.setAttribute('aria-haspopup','dialog');
 zoom.append(cover.querySelector('.expand svg').cloneNode(true));
 cover.parentElement.append(zoom);
 zoom.addEventListener('click',showDetails);
 const endpoint=WNER_API+'latidos',motion=matchMedia('(prefers-reduced-motion: reduce)');
 // Esta preferencia visual se aplica a todas las emisoras del navegador.
 // Sin permiso para recordar preferencias solo dura mientras esté abierta la página.
 const motionKey='wner.choice.motion.v1';
 const choice=document.createElement('select'),setting=document.createElement('label');
 setting.className='movimientoWner';
 for(const [value,title] of [['on','Con movimiento'],['off','Sin movimiento'],['system','Según el sistema']]){
  const opt=document.createElement('option');
  opt.value=value;opt.textContent=title;choice.append(opt);
 }
 setting.append('Nubes y corazones',choice);
 detail?.querySelector('.modal-core')?.append(setting);
 function reduced(){
  return choice.value==='off'||(choice.value!=='on'&&motion.matches);
 }
 function applyMotion(value){
  choice.value=value==='system'||value==='off'?value:'on';
  document.documentElement.dataset.wnMotion=choice.value;
  if(reduced()){lane.replaceChildren();extraLane.replaceChildren();center.replaceChildren();bigCenter.replaceChildren()}
 }
 function restoreMotion(){applyMotion(window.WnerPrivacy?.get(motionKey))}
 choice.addEventListener('change',()=>{
  applyMotion(choice.value);
  window.WnerPrivacy?.set(motionKey,choice.value);
 });
 window.addEventListener('storage',e=>{if(e.key===motionKey||e.key===null)restoreMotion()});
 window.addEventListener('wnerprivacy',restoreMotion);
 window.addEventListener('pageshow',restoreMotion);
 const adapt=()=>applyMotion(choice.value);
 if(motion.addEventListener)motion.addEventListener('change',adapt);
 else motion.addListener?.(adapt);
 restoreMotion();
 const headers={'Content-Type':'text/plain;charset=UTF-8'};
 const options={cache:'no-store',credentials:'omit',referrerPolicy:'origin',redirect:'error'};
 const contact=new RegExp(WNER.CONTACT,'iu');
 // Solo claves aleatorias de ráfagas recientes. Una clave nunca identifica
 // al móvil y no se adjunta al envío de estadísticas de tres segundos.
 const recent=new Map();
 function remember(canal,id){
  const key=canal+':'+id,now=performance.now();
  for(const [k,end] of recent){
   if(end>now)break;
   recent.delete(k);
  }
  if(recent.has(key))return false;
  recent.set(key,now+12000);
  if(recent.size>1024)recent.delete(recent.keys().next().value);
  return true;
 }
 function randomKey(size){
  return Array.from(crypto.getRandomValues(new Uint8Array(size)),b=>b.toString(16).padStart(2,'0')).join('');
 }
 let session=null,flashTimer,touchTimer,firstTap=null,lastTouch=null;
 // El toque se confirma en el propio equipo incluso cuando la red se reserva para el audio.
 function listening({engine,state,station}){
  return !!(Number.isInteger(station?.number)&&station.number>=1&&station.number<=17&&
   (state==='live'||state==='buffering')&&engine?.station===station&&engine.played&&
   !engine.closed&&!engine.paused&&engine.audio&&!engine.audio.error&&!document.hidden);
 }
 function moving({engine,scrub}){
  return !!(scrub||engine.q?.changing||engine.q?.target!=null||engine.audio?.seeking);
 }
 function shareable(p,joined=false){
  const {engine,state}=p;
  const a=engine?.audio;
  // Sin MSE, WebKit puede declarar una duración de milisegundos
  // y marcar ended mientras el reloj sigue avanzando más allá de ese valor.
  const pastEstimate=(engine?.mode==='native'||engine?.clips)&&a&&a.currentTime>a.duration+.1;
  // Cambiar la posición no cambia la sala. Conserva la conexión durante el
  // salto del reproductor, pero no la abre hasta que se ha oído el canal.
  const shifting=joined&&moving(p);
  return !!(canSend&&!engine.pending&&a&&!a.error&&
   (shifting||state==='live'&&!a.paused&&(!a.ended||pastEstimate)&&a.readyState>=3)&&
   navigator.onLine!==false&&!navigator.connection?.saveData&&!['2g','slow-2g'].includes(navigator.connection?.effectiveType));
 }
 function valid(s){
  const p=getPlayer();
  return !!s&&s===session&&p.engine===s.engine&&p.station.number===s.canal&&listening(p)&&shareable(p,true);
 }
 const mode=engine=>engine.range().delay>9?'diferido':'directo';
 function disconnect(s){
  s.room?.close();s.room=null;
  clearTimeout(s.batch);s.batch=null;s.pending.length=0;
  s.write?.abort();s.write=null;
 }
 function stop(){
  clearTimeout(touchTimer);resetCover();lastTouch=null;
  if(!session)return;
  const s=session;session=null;
  disconnect(s);clearTimeout(flashTimer);
  lane.replaceChildren();extraLane.replaceChildren();center.replaceChildren();bigCenter.replaceChildren();
  button.classList.remove('encendido');extra.classList.remove('encendido');
 }
 function hearts(target){
  const still=reduced();
  target.replaceChildren();
  for(let i=0;i<(still?1:3);i++){
   const h=button.querySelector('svg').cloneNode(true);
   if(still)h.classList.add('fijo');
   target.append(h);
   setTimeout(()=>h.remove(),still?520:1150);
  }
 }
 function glow(amount,fromCover=false){
  clearTimeout(flashTimer);
  const enlarged=detail?.hasAttribute('open')&&!extra.hidden;
  const target=enlarged?extraLane:lane;
  button.classList.add('encendido');extra.classList.add('encendido');
  flashTimer=setTimeout(()=>{
   button.classList.remove('encendido');extra.classList.remove('encendido');
  },reduced()?460:290);
  if(fromCover){hearts(enlarged?bigCenter:center);return}
  if(reduced())return;
  for(let i=0;i<amount;i++){
   if(target.childElementCount>=12)target.firstElementChild.remove();
   const heart=document.createElement('span');
   heart.append(button.querySelector('svg').cloneNode(true));
   heart.style.setProperty('--vaiven',(Math.random()*32-16)+'%');
   heart.style.setProperty('--latido-espera',i*155+'ms');
   target.append(heart);
   setTimeout(()=>heart.remove(),2200);
  }
 }
 // Una sala por emisora, con independencia de la posición de escucha.
 // WebSocket y HTTPS usan la misma
 // instantánea breve para tolerar solapamientos, duplicados y cortes.
 function join(s){
  const url=endpoint+'/sala?canal='+s.canal,joined=performance.now(),posts=new Set();
  let closed=false,socket=null,live=false,retry,watch,poll,reader,throttle,burst=0;
  let reconnectDelay=1000,readDelay=1000;
  const active=()=>!closed&&valid(s);
  function closeSocket(){
   const ws=socket;socket=null;live=false;clearTimeout(watch);
   if(ws){
    ws.onmessage=ws.onerror=ws.onclose=null;
    try{ws.close()}catch{}
   }
  }
  function stopReading(){
   clearTimeout(poll);reader?.abort();reader=null;
  }
  function close(){
   closed=true;closeSocket();stopReading();
   clearTimeout(retry);clearTimeout(throttle);
   for(const ac of posts)ac.abort();
   posts.clear();
  }
  function receive(data){
   if(!active()||data?.canal!==s.canal||!Array.isArray(data.eventos)||data.eventos.length>256)return false;
   const elapsed=performance.now()-joined;
   let amount=0;
   for(const e of data.eventos){
    if(typeof e?.id!=='string'||!/^[0-9a-f]{16}$/.test(e.id)||
       !Number.isInteger(e.pulso)||e.pulso<1||e.pulso>3||
       !Number.isInteger(e.edad)||e.edad<0||e.edad>5000||e.edad>elapsed)continue;
    if(remember(s.canal,e.id))amount+=e.pulso;
   }
   if(amount)glow(Math.min(3,amount));
   return true;
  }
  function fallback(delay){
   clearTimeout(poll);
   if(!live&&!reader&&active())poll=setTimeout(read,delay);
  }
  async function read(){
   if(live||reader||!active())return;
   const ac=reader=new AbortController(),timeout=setTimeout(()=>ac.abort(),7000);
   const started=performance.now();
   try{
    const r=await fetch(url,{...options,signal:ac.signal});
    if(!r.ok||Number(r.headers?.get?.('Content-Length'))>32768)throw Error();
    const data=await r.json();
    if(ac!==reader||ac.signal.aborted||live)return;
    if(performance.now()-started>5000||!receive(data))throw Error();
    readDelay=1000;
   }catch{
    if(ac===reader)readDelay=Math.min(12000,readDelay*2);
   }finally{
    clearTimeout(timeout);
    if(ac===reader){
     reader=null;
     fallback(readDelay===1000?Math.max(120,1000-(performance.now()-started)):readDelay);
    }
   }
  }
  function lost(){
   closeSocket();
   if(!active())return;
   fallback(0);
   clearTimeout(retry);
   retry=setTimeout(connect,reconnectDelay+Math.floor(Math.random()*250));
   reconnectDelay=Math.min(60000,reconnectDelay*2);
  }
  function connect(){
   if(!active()||socket)return;
   if(!window.WebSocket){fallback(0);return}
   let ws;
   try{ws=socket=new WebSocket(url.replace(/^https:/,'wss:'))}
   catch{lost();return}
   watch=setTimeout(lost,9500);
   ws.onclose=ws.onerror=()=>{if(socket===ws)lost()};
   ws.onmessage=event=>{
    if(socket!==ws||!active())return;
    if(typeof event.data!=='string'||event.data.length>32768){lost();return}
    try{if(!receive(JSON.parse(event.data))){lost();return}}
    catch{lost();return}
    // OPEN por sí solo no confirma que la sala esté recibiendo datos.
    if(!live){live=true;stopReading();readDelay=1000}
    reconnectDelay=1000;
    clearTimeout(watch);watch=setTimeout(lost,17000);
   };
  }
  async function sendHttp(body){
   // Nunca acumular una cola de toques si está fallando la conexión.
   if(posts.size>=3||!active())return;
   const ac=new AbortController(),timeout=setTimeout(()=>ac.abort(),5000);
   posts.add(ac);
   try{await fetch(url,{...options,method:'POST',headers,body,signal:ac.signal})}
   catch{}finally{clearTimeout(timeout);posts.delete(ac)}
  }
  function emit(pulso){
   if(!active())return;
   const id=randomKey(8),body=JSON.stringify({id,pulso});
   remember(s.canal,id);
   // Cada ráfaga sale una sola vez. Un fallo tras send no genera un POST.
   if(socket?.readyState===1){
    if(socket.bufferedAmount>1024){lost();sendHttp(body);return}
    try{socket.send(body)}catch{lost()}
   }else sendHttp(body);
  }
  function release(){
   throttle=null;
   const count=burst;burst=0;
   if(count&&active()){emit(count);throttle=setTimeout(release,350)}
  }
  function tap(){
   if(throttle!=null){burst=Math.min(3,burst+1);return}
   emit(1);throttle=setTimeout(release,350);
  }
  fallback(950);
  connect();
  return {tap,close};
 }
 function sync(){
  const p=getPlayer(),show=!!(p.engine?.played&&!p.engine.closed&&['live','paused','buffering'].includes(p.state));
  const active=show&&listening(p);
  const canReactInDetail=active&&p.detailMatches;
  if(extra.hidden===canReactInDetail){
   extra.hidden=!canReactInDetail;
   large?.classList.toggle('con-latido',canReactInDetail);
  }
  if(button.hidden===show){
   button.hidden=!show;document.body.classList.toggle('con-latidos',show);
  }
  if(button.disabled===active){
   button.disabled=!active;
  }
  if(zoom.hidden===active){
   zoom.hidden=!active;
   if(active){
    cover.removeAttribute('aria-haspopup');
    cover.setAttribute('aria-describedby','latidoAyuda');
    cover.setAttribute('aria-label','Enviar un corazón. Toca dos veces en el centro para enviar un latido. Desliza a la izquierda para el canal anterior o a la derecha para el siguiente');
   }else{
    cover.removeAttribute('aria-describedby');
    cover.setAttribute('aria-haspopup','dialog');
    cover.setAttribute('aria-label',coverLabel);
   }
  }
  if(!active){stop();return}
  if(!session||session.engine!==p.engine||session.canal!==p.station.number){
   stop();
   session={engine:p.engine,canal:p.station.number,serie:0,pending:[]};
  }
  const s=session,online=shareable(p,!!s.room);
  if(s.online!==online){
   s.online=online;
   button.setAttribute('aria-label',online?'Enviar un latido a '+p.station.full:'Mostrar un latido solo en este dispositivo');
   extra.setAttribute('aria-label',button.getAttribute('aria-label'));
   if(help)help.textContent=online?originalHelp:'Pulsa el corazón o toca dos veces el centro de la portada. Los latidos se muestran solo en este dispositivo para dar prioridad al audio.';
   if(!online)disconnect(s);
  }
  if(online&&!s.room)s.room=join(s);
 }
 function track(s){
  if(s.canal!==1&&s.canal!==2)return;
  // Una portada puede seguir mostrando el tema anterior tras un salto.
  // Solo se atribuye el toque a la pista que corresponde al cursor de audio.
  const p=getPlayer();
  if(moving(p)||performance.now()<(s.engine.stableAt||0))return;
  let song;
  try{song=p.audibleSong?.()}catch{return}
  if(song?.kind!=='music'||!song.title||!song.artist)return;
  const label=song.title+' - '+song.artist;
  if(label.length<=160&&!contact.test(label))return label;
 }
 // Estadísticas privadas y efímeras. El servidor admite un lote por sesión
 // cada dos segundos. Separa por modo y pista, sin tocar la conexión pública.
 function schedule(s){
  if(!s.write&&s.batch==null&&s.pending.length)s.batch=setTimeout(()=>flush(s),3000);
 }
 async function flush(s){
  s.batch=null;
  if(!valid(s)){s.pending.length=0;return}
  const data=s.pending.shift();
  if(!data||s.write)return;
  const ac=s.write=new AbortController(),timeout=setTimeout(()=>ac.abort(),2800);
  const body=JSON.stringify({canal:s.canal,sesion:s.id,serie:++s.serie,...data});
  try{await fetch(endpoint,{...options,method:'POST',headers,body,signal:ac.signal})}
  catch{}finally{
   clearTimeout(timeout);
   if(s.write===ac){s.write=null;schedule(s)}
  }
 }
 function react(fromCover=false){
  sync();
  const s=session;
  if(!s)return;
  glow(1,fromCover);
  if(!valid(s))return;
  s.room?.tap();
  if(!s.id)s.id=randomKey(16);
  const pista=track(s),modo=mode(s.engine);
  let data=s.pending.find(d=>d.modo===modo&&d.pista===pista);
  if(!data){
   // Limita la memoria incluso si se salta de canción continuamente.
   if(s.pending.length>=6){
    data=s.pending.find(d=>d.modo===modo);
    if(!data)return;
    delete data.pista;
   }else{
    data={toques:0,modo,pista};
    s.pending.push(data);
   }
  }
  data.toques=Math.min(24,data.toques+1);
  schedule(s);
 }
 // Los puntos de contacto son efímeros y nunca entran en la sala ni en las estadísticas.
 function resetCover(){firstTap=null}
 function touch(e){
  clearTimeout(touchTimer);
  touchTimer=setTimeout(()=>{resetCover();lastTouch=null},500);
  lastTouch={x:e.clientX,y:e.clientY,time:performance.now()};
  return lastTouch;
 }
 function guardVote(e){
  return !!lastTouch&&performance.now()-lastTouch.time<=480&&
   Math.hypot(e.clientX-lastTouch.x,e.clientY-lastTouch.y)<=40;
 }
 function onButton(e){
  resetCover();
  if(e.detail)touch(e);
  react();
 }
 button.addEventListener('click',onButton);
 extra.addEventListener('click',onButton);
 large?.addEventListener('click',e=>{if(!extra.hidden)onCover(e,null,true)});
 detail?.addEventListener('close',()=>{resetCover();extraLane.replaceChildren();bigCenter.replaceChildren()});
 // El centro geométrico del contenedor no se deforma al girar el logo.
 // En pausa se mantiene la acción original de abrir los detalles.
 function onCover(e,start=null,enlarged=false){
  sync();
  if(!session)return false;
  if(!start&&!e.detail&&!e.pointerType){resetCover();react(true);return true} // Activación por teclado o lector.
  const prev=firstTap,point=touch(e);
  resetCover();
  const box=(enlarged?large:cover.parentElement).getBoundingClientRect();
  const x=box.left+box.width/2,y=box.top+box.height/2,radius=Math.max(24,.23*Math.min(box.width,box.height));
  if(!box.width||!box.height||Math.hypot(point.x-x,point.y-y)>radius||
   (start&&(point.time-start.time>420||Math.hypot(start.x-x,start.y-y)>radius)))return true;
  if(prev&&prev.enlarged===enlarged&&point.time-prev.time<=400&&
     Math.hypot(point.x-prev.x,point.y-prev.y)<=Math.min(radius,40)){
   react(true);
  }else firstTap={...point,enlarged};
  return true;
 }
 window.addEventListener('blur',resetCover);
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',sync);
 for(const event of ['offline','online'])window.addEventListener(event,sync);
 navigator.connection?.addEventListener?.('change',sync);
 return {sync,onCover,resetCover,guardVote};
};
