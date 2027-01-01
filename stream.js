'use strict';
// Un receptor por sesión. La barra se alimenta de intervalos de audio reales.
class RadioStream {
 static supported(){
  try{return !!(window.MediaSource?.isTypeSupported?.('audio/mpeg') && RadioStream.canRead())}catch{return false}
 }
 static canRead(){
  return !!(window.ReadableStream && window.Response && 'body' in Response.prototype &&
   window.AbortController && window.URL?.createObjectURL && window.fetch);
 }
 static canUseClips(){
  try{return !!(RadioStream.canRead() && window.Blob && new Audio().canPlayType('audio/mpeg'))}catch{return false}
 }
 constructor(channel,notify) {
  if(!Number.isInteger(channel?.number)||channel.number<1||channel.number>17)throw RangeError('Canal no disponible');
  this.station=channel; this.notify=notify;this.closed=false;this.paused=false;
  this.mode='direct';this.audio=null;this.attempt=0;this.cues=[];this.pending=false;this.startup=0;
 }
 clear(){
  clearTimeout(this.timer);clearTimeout(this.watchdog);clearTimeout(this.firstFrameTimer);
  this.pending=false;this.needsGesture=false;this.startup=0;this.refilling=false;this.tryAfter=0;this.windowFailures=0;this.cutPoints=[];this.directLossAt=0;
  this.controller?.abort();this.controller=null;this.q?.close();this.q=null;
  const a=this.audio; this.audio=null;
  if(a){a.pause();a.removeAttribute('src');a.load()}
  if(this.objectURL)URL.revokeObjectURL(this.objectURL);
  this.ms=null;this.objectURL=null;this.cues=[];this.lastData=0;this.frameAt=null;this.started=0;this.played=false;
 }
 stop(){this.closed=true;this.clear()}
 announce(state,msg=''){this.state=state;this.notify(state,msg)}
 start(reserve=false,native=false,message='',clips=false){
  if(this.closed)return;
  this.clear();
  if(this.station.dynamic&&!this.station.url||this.station.number===14&&
     (this.station.key!=='noticias'||this.station.url!==WnerDial.newsURL)){
   this.announce('error','Este canal aún no ha recuperado la señal.');return;
  }
  const mse=!native&&!clips&&RadioStream.supported();
  this.clips=!!(reserve&&!mse&&!native&&RadioStream.canUseClips());
  this.mode=this.clips?'dvr':!mse?'native':reserve?'dvr':'direct';
  this.msFailed=false;this.edge=this.mode!=='dvr';
  this.paused=false; this.pending=false;
  const a=this.audio=new Audio();
  a.preload='none'; this.began=Date.now();
  const owned=()=>a===this.audio&&!this.closed;
  a.onplaying=()=>{
   if(!owned()||a.paused)return;
   this.played=true;this.attempt=0;clearTimeout(this.timer);
   this.announce('live');
  };
  a.onpause=()=>{
   if(!owned()||a.error||a.ended||!a.paused||this.q?.changing||this.needsGesture)return;
   this.paused=true;clearTimeout(this.timer);this.announce('paused');
  };
  a.onerror=()=>{if(owned())this.fail(a,true)};
  a.onended=()=>{
   if(!owned())return;
   if(this.clips&&this.q){
    if(this.q.advance())return;
    if(!this.paused){if(this.pending)this.rejoin();else this.start()}
   }else this.fail(a,true);
  };
  a.onwaiting=()=>{
   if(!owned()||this.paused||!this.played)return;
   this.announce('buffering');
   this.timeout(a,15500);
  };
  this.announce('loading',message);
  this.timeout(a,this.mode==='dvr'?24500:14000);
  if(this.mode==='native'){
   a.src=this.attempt%2?this.station.url.replace(/\.com\/(\d+)\//,'.com:$1/'):this.station.url;
  }else if(this.clips){
   this.receive(null,a).catch(()=>this.fail(a));
   return;
  }else try{
   const ms=this.ms=new MediaSource();
   ms.addEventListener('sourceopen',()=>{if(owned())this.receive(ms,a).catch(()=>this.fail(a))},{once:true});
   this.objectURL=URL.createObjectURL(ms);
   a.src=this.objectURL;
  }catch{this.msFailed=true;this.fail(a);return}
  this.play(a);
 }
 timeout(a,ms){
  clearTimeout(this.timer);
  this.timer=setTimeout(()=>{if(this.audio===a&&!this.paused)this.fail(a,true)},ms);
 }
 play(a=this.audio){
  if(!a||this.closed||this.needsGesture)return;
  this.paused=false;
  const src=a.src;
  const rejected=e=>{
   if(this.audio!==a||a.src!==src||this.paused||e.name==='AbortError')return;
   if(e.name==='NotAllowedError'){
    clearTimeout(this.timer);
    // Conserva el mismo elemento y la reserva hasta el siguiente gesto del oyente.
    this.needsGesture=true;this.paused=true;
    this.announce('paused',this.clips?'Reserva lista. Pulsa Reanudar para escucharla.':'Pulsa Reanudar para escuchar la radio.');
    return;
   }
   this.fail(a,true);
  };
  try{a.play()?.catch(rejected)}catch(e){rejected(e)}
 }
 toggle(){
  if(!this.audio||this.closed)return;
  if(this.paused){
   if(!this.needsGesture&&(this.mode==='native'||this.pending&&!this.range().ahead)){this.start();return}
   this.needsGesture=false;
   this.announce('loading');this.timeout(this.audio,16000);this.play();
  }else{
   this.paused=true;clearTimeout(this.timer);this.audio.pause();this.announce('paused');
  }
 }
 fail(a,mediaFailure=false){
  if(this.closed||a!==this.audio)return;
  // Un error al abrir un objeto local no invalida el audio ya verificado.
  if(mediaFailure&&this.clips&&this.q?.recover())return;
  const broken=mediaFailure||a.error||a.ended||this.msFailed;
  if(this.pending&&!broken)return;
  clearTimeout(this.timer);clearTimeout(this.watchdog);
  this.controller?.abort();
  // Un corte de red no invalida las tramas ya recibidas. El decodificador
  // puede estar saltando de posición o esperando el primer toque de Reanudar.
  if(!broken&&this.q&&this.range().ahead>1){
   this.pending=true;
   // Reconnect only the same direct source, never splice unverified DVR audio.
   this.directLossAt=this.lastData||Date.now();this.tryAfter=Date.now()+1000;
   if(!this.paused&&(!this.played||this.state==='buffering'))this.timeout(a,16000);
   const check=()=>{
    if(a!==this.audio||this.closed||!this.pending)return;
    if(a.error||this.msFailed){this.fail(a,true);return}
    if(this.paused||this.range().ahead>0.5){
     this.refillDirect();
     this.watchdog=setTimeout(check,450);return
    }
    this.pending=false;this.rejoin();
   };
   check();return;
  }
  if(this.paused){
   this.clear();this.announce('error','Pulsa Reintentar para recuperar la señal.');return;
  }
  if(this.mode==='dvr'&&!this.played){
   if(!this.clips&&this.msFailed&&RadioStream.canUseClips()){
    this.msFailed=false;this.start(true,false,'Preparando reserva…',true);return;
   }
   this.start(false,false,'Reserva no disponible. Conectando al directo…');return}
  // Si el lector pudo inspeccionar Noticias, no reintentar un flujo rechazado
  // en el reproductor nativo, que no permite comprobar las cabeceras.
  if(this.mode==='direct'&&!this.played&&this.station.number!==14&&navigator.onLine!==false){this.start(false,true);return}
  this.rejoin();
 }
 refillDirect(immediate=false){
  if(!this.pending||!this.q||this.mode!=='direct'||this.refilling||this.paused||
     this.closed||!this.audio||navigator.onLine===false||(!immediate&&Date.now()<this.tryAfter))return;
  const a=this.audio,q=this.q;
  this.refilling=true;
  this.receive(this.ms,a,q).catch(()=>{
   if(this.closed||a!==this.audio||q!==this.q)return;
   this.refilling=false;
   if(!this.pending){this.fail(a);return}
   this.controller?.abort();
   this.tryAfter=Date.now()+[1500,3000,6000,12000,24000,30000][Math.min(5,this.windowFailures++)];
  });
 }
 rejoin(){
  this.clear();this.pending=false;
  // Solo cuentan los fallos con red. El primer evento playing reinicia la cuenta.
  const online=navigator.onLine!==false;
  const ms=online?[1200,3000,6000,12000,24000,30000][Math.min(5,this.attempt++)]:0;
  this.announce('retry',online?'Recuperando la señal…':'Sin Internet. Esperando conexión…');
  if(!online)return;
  this.timer=setTimeout(()=>this.start(false,this.station.number!==14&&this.attempt%2===1),ms);
 }
 range(){
  const a=this.audio,at=this.q?.position??a?.currentTime??0;
  let left=0,right=0;
  try{
   const r=a?.buffered;
   if(r?.length){right=r.end(r.length-1);left=Math.max(r.start(r.length-1),right-WNER.limit)}
  }catch{}
  if(this.q){right=this.q.end;left=Math.max(this.q.left,Math.min(at,right-WNER.limit))}
  const ahead=Math.max(0,right-at),elapsed=(Date.now()-this.began)/1000;
  const long=this.mode==='dvr'&&!this.edge;
  const holes=this.mode==='direct'?(this.cutPoints||[]).reduce((sum,p)=>sum+(p.at>at?p.missed:0),0):0;
  const delay=long?Math.max(ahead,(this.startup||WNER.limit)+12+elapsed-at):this.mode==='native'?0:ahead+holes;
  return {at,left,right,ahead,delay,length:Math.max(0,right-left),long,startup:this.startup}
 }
 seek(target){
  if(!this.audio||this.mode==='native')return;
  const {left,right}=this.range(); if(right-left<.4)return;
  this.jump=(this.jump||0)+1;
  this.stableAt=performance.now()+350;
  this.q?.seek(Math.max(left+.05,Math.min(target,right-.32)));
 }
 live(){
  const r=this.range();
  if(this.mode==='native'&&this.audio&&!this.paused&&this.state==='live')return;
  if(this.clips||this.pending||r.long||!this.audio||this.mode==='native'||Date.now()-this.lastData>9500){this.start();return}
  this.seek(r.right-1.6);if(this.paused)this.toggle();
 }
 async receive(ms,a,existing=null){
  const reserve=this.mode==='dvr';
  this.edge=!reserve;
  const controller=this.controller=new AbortController(),signal=controller.signal;
  const n=this.station.number;
  const station=n===1?'romance106':n===2?'neonradio':n===14?'canal14':null;
  if(n===14&&(this.station.key!=='noticias'||this.station.url!==WnerDial.newsURL||
     reserve&&!WnerDial.reservation(this.station)))throw Error('Noticias no disponible');
  if(reserve&&!station)throw Error('Canal sin reserva');
  const url=reserve?WNER_API+'reserva?channel='+n:this.station.url;
  if(!url)throw Error('Canal sin señal');
  if(existing){
   const stop=setTimeout(()=>controller.abort(),8500);
   signal.addEventListener('abort',()=>clearTimeout(stop),{once:true});
   this.firstFrameTimer=stop;
  }
  const reply=await fetch(url,{signal,cache:'no-store',credentials:'omit',method:reserve?'POST':'GET',redirect:reserve||n===14?'error':'follow',referrerPolicy:reserve?'origin':'no-referrer'});
  if(!reply.ok||!reply.body||signal.aborted||a!==this.audio)throw Error('Sin flujo');
  if(!reserve&&!/^audio\/mpeg/i.test(reply.headers.get('Content-Type')||''))throw Error('Formato');
  if(n===14&&!reserve&&(reply.status!==200||reply.redirected||reply.headers.get('X-WNER-Station')!==station||
     reply.headers.get('X-WNER-Live')!=='v1')){
   controller.abort();throw Error('Directo de Noticias sin confirmar');
  }
  let icy;
  if(reserve){
   const h=reply.headers,startup=h.get('X-WNER-Startup'),rate=h.get('icy-br');
   // El inicio confirmado es independiente del límite de memoria local.
   if(reply.status!==200||reply.redirected||h.get('X-WNER-Station')!==station||
      (startup!=='3600'&&startup!=='1800')||
      h.get('icy-metaint')!=='4096'||(n===14&&rate!=='192')){
    controller.abort();throw Error('Reserva sin confirmar para este canal');
   }
   this.startup=Number(startup);
   icy=new WnerIcy(h.get('icy-metaint'),rate,cue=>{
    if(this.cues[this.cues.length-1]?.label!==cue.label)this.cues.push(cue);
    if(this.cues.length>512)this.cues.shift();
   });
  }
  const reader=reply.body.getReader();
  let q;
  try{
   if(existing)q=existing;else q=this.q=this.clips?new WnerClips(a,this):new WnerQueue(a,ms,()=>{
    this.msFailed=true;this.fail(a);
   });
   if(reserve)q.expectedRate=Number(reply.headers.get('icy-br'));
   if(n===14)q.news=true;
  }catch(e){this.msFailed=!!ms;throw e}
  let init=reserve,initial=[],bytes=0,probe=null;
  while(!signal.aborted&&this.audio===a){
   if(!existing){
    clearTimeout(this.watchdog);this.watchdog=setTimeout(()=>this.fail(a),16500);
   }
   const {value,done}=await reader.read();
   if(done||signal.aborted)throw Error('Fin del flujo');
   this.lastData=Date.now();
   let data=icy?icy.push(value):value;
   if(!data.length)continue;
   if(init){
    initial.push(data);bytes+=data.length;
    if(bytes<Number(reply.headers.get('icy-br'))*125*WNER.start)continue;
    data=new Uint8Array(bytes);let pos=0;for(const b of initial){data.set(b,pos);pos+=b.length}
    initial=[];init=false;
   }
   if(existing){
    // Never glue a partial MP3 frame to a later broadcast. Verify the
    // resumed stream frequency once before handing it to the live queue.
    if(!this.pending||q!==this.q||this.closed)return;
    probe=probe||new WnerFrames();
    if(n===14)probe.news=true;
    probe.push(data);
    if(!probe.frequency)continue;
    const trial=probe;
    const parts=[...trial.packets.map(x=>x.data),trial.tail];
    data=new Uint8Array(parts.reduce((n,x)=>n+x.length,0));
    let offset=0;
    for(const part of parts){data.set(part,offset);offset+=part.length}
    probe=null;
    if(q.frequency&&q.frequency!==trial.frequency)throw Error('Cambio de frecuencia');
    q.tail=new Uint8Array(0);
   }
   const before=q.end;
   q.push(data);
   if(existing&&q.end>before){
    clearTimeout(this.firstFrameTimer);this.pending=false;this.refilling=false;
    // Keep an explicit boundary for the gap in the direct broadcast.
    this.cutPoints=(this.cutPoints||[]).filter(p=>p.at>=q.left).slice(-23);
    this.cutPoints.push({at:before,missed:Math.max(0,(Date.now()-this.directLossAt)/1000)});
    this.windowFailures=0;existing=null;
   }
   if(q.end>before)this.frameAt=performance.now();
   if(reserve&&q.end>=this.startup+9+(this.lastData-this.began)/1000)this.edge=true;
  }
 }
}
// LiveRamQueue para navegador. Tramas completas de MPEG-1/2/2.5 Layer III en memoria,
// con un tramo reducido en SourceBuffer para no expulsar audio aún no oído.
class WnerFrames {
 pump(){}
 constructor(){
  this.packets=[];this.tail=new Uint8Array(0);this.end=0;this.next=0;this.counter=0;
 }
 get left(){return this.packets[0]?.start||0}
 push(bytes){
  const rates=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320,0];
  const lowRates=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160,0];
  const hz=[44100,48000,32000,0];
  const b=new Uint8Array(this.tail.length+bytes.length);b.set(this.tail);b.set(bytes,this.tail.length);
  let p=0,base=0,start=this.end;
  const cut=()=>{
   if(p>base&&this.end>start){
    this.packets.push({start,end:this.end,data:b.slice(base,p),id:this.counter++});
   }
   base=p;start=this.end;
  };
  while(p+4<=b.length){
   // Noticias entrega MP3 de tramas independientes de 576 bytes a 48 kHz y 192 kb/s.
   if(this.news&&(b[p]!==255||b[p+1]!==251||(b[p+2]&254)!==180||(b[p+3]&3)===2||
      b[p+4]||(b[p+5]&128)))throw Error('Trama de Noticias incompatible');
   const version=(b[p+1]>>3)&3,low=version!==3,h=b[p+2];
   const f=hz[(h>>2)&3]/(version===0?4:low?2:1),rate=(low?lowRates:rates)[h>>4];
   if(b[p]!==255||(b[p+1]&0xe6)!==0xe2||version===1||!rate||!f||
      (this.expectedRate&&rate!==this.expectedRate)||(this.frequency&&this.frequency!==f)){
    cut();p++;base=p;continue
   }
   // MPEG-2 y 2.5 codifican 576 muestras por trama, frente a 1152 en MPEG-1.
   const length=Math.floor((low?72000:144000)*rate/f)+((h>>1)&1);
   if(p+length>b.length)break;
   if(!this.news&&!this.frequency&&p+length+3>b.length)break;
   if(!this.news&&!this.frequency&&(b[p+length]!==255||(b[p+length+1]&254)!==(b[p+1]&254)||
      (b[p+length+2]&12)!==(h&12))){p++;base=p;continue}
   this.frequency=f;this.end+=(low?576:1152)/f;p+=length;
   if(this.end-start>=.96)cut();
  }
  cut();this.tail=b.slice(p);
  const boundary=this.end-WNER.limit-24;
  while(this.packets[0]?.end<boundary)this.packets.shift();
  if(this.position<this.left)this.seek(this.left+1);
  this.pump();
 }
}
class WnerQueue extends WnerFrames {
 constructor(audio,ms,stop){
  super();this.a=audio;this.ms=ms;this.stop=stop;
  this.sb=ms.addSourceBuffer('audio/mpeg');
  if(this.sb.mode!=='sequence')this.sb.mode='sequence';
  ms.duration=Infinity;
  this.sb.onupdateend=()=>this.pump();
  this.sb.onerror=()=>{if(!this.closed)this.stop()};
  this.a.ontimeupdate=()=>this.pump();
 }
 get position(){return this.target??this.a.currentTime}
 close(){
  this.closed=true;this.a.ontimeupdate=null;this.sb.onupdateend=this.sb.onerror=null;
  this.packets=[];this.tail=new Uint8Array(0);
 }
 seek(t){
  const r=this.sb.buffered;
  if(this.target==null&&r.length&&t>r.start(0)+.08&&t<r.end(r.length-1)-.02){
   this.a.currentTime=t;this.pump();return
  }
  this.target=t;this.reset=true;this.pump();
 }
 pump(){
  const sb=this.sb,a=this.a;
  if(this.closed||sb.updating||!this.packets.length||this.ms.readyState!=='open')return;
  try{
   if(this.reset){
    this.reset=false;
    const at=Math.max(this.left,this.target-1);
    const packet=this.packets.find(x=>x.end>at)||this.packets[this.packets.length-1];
    this.next=packet.id;sb.abort();sb.timestampOffset=packet.start;
    if(sb.buffered.length){sb.remove(0,Infinity);return}
   }
   const r=sb.buffered;
   if(this.target!=null&&r.length&&r.end(r.length-1)>this.target){
    a.currentTime=this.target;this.target=null;
   }
   if(this.ms.setLiveSeekableRange)this.ms.setLiveSeekableRange(this.left,this.end);
   const position=this.position;
   if(r.length&&r.start(0)<position-55){sb.remove(0,position-35);return}
   const idx=this.next-this.packets[0].id;
   if(idx<0){this.seek(Math.max(position,this.left+.15));return}
   if(idx>=this.packets.length||this.packets[idx].start>position+48)return;
   let high=idx,total=0;
   while(high<this.packets.length&&total<120000){total+=this.packets[high++].data.length}
   const chunk=new Uint8Array(total);let offset=0;
   for(let i=idx;i<high;i++){const b=this.packets[i].data;chunk.set(b,offset);offset+=b.length}
   sb.appendBuffer(chunk);this.next+=high-idx;
  }catch{if(!this.closed)this.stop()}
 }
}

// Alternativa para motores que leen MP3 nativo pero no lo admiten en MediaSource.
// Conserva tramas completas y cambia de objeto solo al saltar fuera del tramo o al agotarlo.
class WnerClips extends WnerFrames {
 constructor(audio,owner){
  super();this.a=audio;this.owner=owner;this.offset=0;this.until=0;
 }
 get position(){return this.target??(this.offset+this.a.currentTime)}
 close(){
  this.closed=true;clearTimeout(this.batch);
  this.a.onloadedmetadata=this.a.onseeked=null;
  if(this.url)URL.revokeObjectURL(this.url);
  this.packets=[];this.tail=null;
 }
 pump(){
  if(this.closed||this.url||this.batch||this.end<1)return;
  // Agrupa la ráfaga inicial sin esperar a descargar toda la reserva.
  this.batch=setTimeout(()=>{
   if(!this.closed&&!this.url)this.open(this.left);
  },650);
 }
 canSeek(t){
  // En WebKit, loadedmetadata puede llegar antes que la duración del MP3.
  // Asignar currentTime fuera del intervalo disponible lo recorta a su extremo.
  const r=this.a.seekable;
  if(!r)return true;
  for(let i=0;i<r.length;i++)if(t>=r.start(i)&&t<r.end(i))return true;
  return false;
 }
 seek(t){
  if(this.closed||!this.packets.length)return;
  const a=this.a,delta=t-this.offset;
  if(!this.changing&&this.url&&delta>=0&&t<this.until-.05&&this.canSeek(delta)){
   const src=this.url;
   a.onseeked=()=>{
    if(this.closed||this.url!==src||a.seeking)return;
    a.onseeked=null;
    if(Math.abs(a.currentTime-delta)>.25)this.open(t);
   };
   try{a.currentTime=delta;return}catch{}
  }
  this.open(t);
 }
 advance(){
  if(this.closed||this.end-this.until<.3)return false;
  this.open(Math.max(this.left,this.until));return true;
 }
 // El tramo comienza en la trama que contiene el punto solicitado. Así el
 // salto funciona aunque el motor todavía no pueda buscar dentro del Blob.
 firstFrame(packet,at){
  const {data,start}=packet;
  const low=this.frequency<32000,step=(low?576:1152)/this.frequency;
  const rates=low?[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]:[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
  const count=Math.max(0,Math.min(Math.round((packet.end-start)/step)-1,Math.floor((at-start+1e-7)/step)));
  let pos=0;
  for(let i=0;i<count;i++){
   const h=data[pos+2],rate=rates[h>>4];
   pos+=Math.floor((low?72000:144000)*rate/this.frequency)+((h>>1)&1);
  }
  return {start:start+count*step,data:data.subarray(pos)};
 }
 recover(){
  if(this.closed||this.retried||!this.changing||!this.url||this.target==null||
     this.a!==this.owner.audio||this.a.src!==this.url)return false;
  this.open(this.target,true);
  return true;
 }
 open(at,retry=false){
  const a=this.a,owner=this.owner;
  if(this.closed||a!==owner.audio)return;
  this.retried=retry;
  try{
   at=Math.max(this.left,at);
   // Evitar repetir la última trama por el redondeo de los segundos acumulados.
   const from=this.packets.findIndex(p=>p.end>at+1e-7);
   if(from<0)throw Error('Tramo agotado');
   // Safari crea una copia al construir un Blob. Cada salto reutiliza la cola
   // y solo materializa los próximos cinco minutos, no una segunda hora entera.
   let to=from+1;
   const span=retry?30:300;
   while(to<this.packets.length&&this.packets[to].start<at+span)to++;
   const first=this.firstFrame(this.packets[from],at);
   const part=this.packets.slice(from+1,to).map(p=>p.data);
   part.unshift(first.data);
   const src=URL.createObjectURL(new Blob(part,{type:'audio/mpeg'}));
   const previous=this.url;
   this.url=src;this.offset=first.start;this.until=this.packets[to-1].end;
   this.target=at;this.changing=true;
   a.onseeked=null;
   a.onloadedmetadata=()=>{
    if(this.closed||this.url!==src)return;
    const delta=Math.max(0,at-this.offset);
    if(at>0&&this.canSeek(delta))try{a.currentTime=delta}catch{}
    this.target=null;this.changing=false;
   };
   a.preload='auto';a.src=src;
   if(previous)URL.revokeObjectURL(previous);
   if(!owner.paused){owner.timeout(a,16000);owner.play(a)}
  }catch{this.changing=false;owner.fail(a,true)}
 }
}
