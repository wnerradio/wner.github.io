'use strict';
// Una sesión por escucha continua. El asesor no controla el cursor ni el reproductor.
class WnerContinuity {
 constructor(){
  this.backoff=0;this.refill=new WnerRecovery();this.refillOwner=null;
  this.reset();
 }
 reset(){
  this.request?.abort();this.request=null;
  this.sid=null;this.sequence=0;this.next=0;this.earliest=0;this.lastRisk=0;this.plan=null;
  this.audio=null;this.channel=null;this.local=0;this.monitor=new WnerReception();this.forecast=null;this.predicted=false;
  this.mobile=false;this.confirmed=false;this.network='';this.previous=null;
  this.failed=false;this.usable=false;this.priority=false;this.bulletin=null;
 }
 networkType(){
  const type=navigator.connection?.type;
  return !type||type==='unknown'||type==='other'?'unknown':type;
 }
 confirmMobile(value){
  const {audio,channel,network,jump}=this;
  this.reset();this.audio=audio;this.channel=channel;this.network=network;this.jump=jump;
  this.confirmed=value&&network==='unknown';
 }
 update(engine,state,r,enabled,receive=enabled){
  const now=performance.now(),network=this.networkType();
  if(!engine||this.refillOwner!==engine||document.hidden||engine.paused||engine.closed||engine.audio?.seeking){
   this.refill.clear();this.refillOwner=engine||null;
  }
  const limited=navigator.connection?.saveData===true;
  // Un directo nativo puede leer el aviso del dial aunque no exponga tramas medibles.
  if(engine?.mode==='native'&&!engine.q){
   if(this.audio)this.reset();
   const a=engine.station?.assist;
   this.bulletin=receive&&navigator.onLine!==false&&!document.hidden&&state==='live'&&engine.played&&
    !engine.closed&&!engine.paused&&[1,2].includes(engine.station?.number)&&a?.until>Date.now()?a:null;
   return;
  }
  this.bulletin=null;
  if(!engine?.audio||!['live','buffering'].includes(state)||engine.paused||engine.closed||
     !engine.played||!engine.q||document.hidden||engine.audio.seeking||engine.q.changing){
   if(this.audio)this.reset();
   return;
  }
  const channel=engine.station.number;
  if(this.audio!==engine.audio||this.channel!==channel||this.network!==network||this.jump!==engine.jump||
     (this.previous!==null&&(now-this.previous>7500||now<this.previous))||((!enabled||limited)&&this.sid)){
   this.reset();this.audio=engine.audio;this.channel=channel;this.network=network;this.jump=engine.jump;
  }
  this.previous=now;
  const age=engine.frameAt==null?Infinity:now-engine.frameAt;
  const dvr=engine.mode==='dvr',online=navigator.onLine!==false;
  this.local=this.monitor.sample({now,at:r.at,right:r.right,ahead:r.ahead,dvr,
   lastFrameAge:age,waiting:state==='buffering',pending:engine.pending,online});
  // El pronóstico usa únicamente las tramas de esta escucha. No se comparte
  // ni se aplica a la siguiente emisora, aunque reutilice el elemento de audio.
  if(limited||!online||engine.pending||!receive)this.forecast=null;
  else if(!this.forecast)this.forecast=new WnerBufferForecast();
  this.predicted=!!this.forecast?.sample(now,r.at,r.ahead,age,state==='buffering',dvr);
  this.usable=!!(enabled&&!limited&&window.crypto?.getRandomValues&&window.AbortController&&
     [1,2].includes(channel)&&!engine.station.external&&!engine.station.dynamic);
  if(!this.usable||!online||engine.pending||this.plan&&now>=this.plan.until)this.plan=null;
  if((!online||engine.pending)&&this.request){this.request.abort();this.request=null}
  const alert=engine.station.assist;
  this.bulletin=receive&&online&&[1,2].includes(channel)&&alert&&alert.until>Date.now()?alert:null;
  const p=this.plan;
  const margin=p?.maintenance?Math.min(p.available,dvr?1800:240,p.maintenance.duration+30):0;
  this.goal=p?Math.max(margin,p.target):0;
  const recovering=this.refill.sample(now,r.at,r.right,!!(engine.pending||this.local===2||state==='buffering'));
  // Un aviso breve solo aplaza recursos secundarios si escasea la reserva.
  // Nunca se devuelve al servidor como si fuera un corte de este móvil.
  const brief=this.bulletin&&r.ahead<(this.bulletin.maintenance?45:15);
  this.priority=!!(brief||recovering||this.predicted||this.local||engine.pending||state==='buffering'||
   (p&&(p.level===2||((p.level||margin)&&r.ahead<this.goal))));
  const recent=age>=0&&age<8500;
  this.mobile=(network==='cellular'||this.confirmed)&&recent;
  const due=this.local>this.lastRisk&&!this.failed?this.earliest:this.next;
  if(!this.usable||this.request||now<Math.max(due,this.backoff)||!online||
     engine.pending||state!=='live'||r.ahead<8||!Number.isFinite(r.ahead)||r.ahead>3060||
     (!recent&&r.ahead<30)||!Number.isFinite(age))return;
  // El riesgo de salida siempre procede de observaciones locales. Un aviso
  // ajeno o de mantenimiento no se puede propagar como otra caída de reserva.
  this.send(channel,Math.floor(r.ahead),this.local,dvr,this.mobile&&!p?.maintenance,now);
 }
 async send(channel,ahead,risk,dvr,mobile,start){
  const request=this.request=new AbortController();
  const timer=setTimeout(()=>request.abort(),7500);
  this.next=this.earliest=start+15000;this.lastRisk=risk;
  try{
   if(!this.sid)this.sid=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
   const seq=++this.sequence;
   const body=['W1',channel,this.sid,seq,ahead,risk,+dvr,+mobile].join('|');
   const res=await fetch(WNER_API+'continuidad',{method:'POST',body,signal:request.signal,
    headers:{'Content-Type':'text/plain'},credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'origin'});
   if(request!==this.request||request.signal.aborted)return;
   if(!res.ok){
    if(res.status===429||res.status===503){
     const retry=Number(res.headers.get('Retry-After'));
     this.backoff=performance.now()+Math.max(120,Number.isSafeInteger(retry)?retry:0)*1000;
    }
    if(res.status===409){this.sid=null;this.sequence=0}
    throw Error();
   }
   const data=await res.json(),now=performance.now();
   if(request!==this.request||request.signal.aborted||document.hidden||!WnerPrivacy.allows('assistance'))return;
   const {available,target,level,ttl,shared,maintenance}=data;
   if(now-start>8000||data.seq!==seq||![available,target,level,ttl].every(Number.isInteger)||
      available>3600||target<20||target>Math.min(available,dvr?1800:240)||level<0||level>2||
      ttl<15||ttl>90||typeof shared!=='boolean'||(shared&&(!risk||!mobile))||
      (maintenance&&(!Number.isInteger(maintenance.lead)||!Number.isInteger(maintenance.duration)||
      maintenance.lead<1||maintenance.lead>900||maintenance.duration<15||maintenance.duration>600)))throw Error();
   this.plan={available,target,level,shared,maintenance,until:start+ttl*1000};
   this.next=start+Math.max(15,Math.min(60,ttl-3))*1000;
   this.failed=false;
  }catch{
   if(request===this.request){this.failed=true;this.next=performance.now()+30000}
  }finally{
   clearTimeout(timer);
   if(request===this.request)this.request=null;
  }
 }
}
