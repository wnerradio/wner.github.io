'use strict';
// Riesgo local de quedarse sin audio. El reloj y la edad de las tramas van
// en ms. La posición, el extremo recibido y la reserva se miden en segundos.
class WnerReception {
 constructor(){this.reset()}
 reset(point=null){
  this.last=this.base=point;
  this.since=point?.now;
  this.burst=null;
  this.deficits=this.risk=0;
  return 0;
 }
 sample({now,at,right,ahead,dvr,lastFrameAge,waiting,pending,online}={}){
  // Sin tramas observables (p. ej., audio nativo) no estimar la recepción.
  if(![now,at,right,ahead,lastFrameAge].every(Number.isFinite)||
     now<0||at<0||right<=0||ahead<0||lastFrameAge<0||
     Math.abs(right-at-ahead)>.15)return this.reset();
  const point={now,at,right,ahead,dvr,frame:now-lastFrameAge};
  const previous=this.last, grace=dvr?7400:4000;
  if(previous){
   const step=now-previous.now, played=at-previous.at;
   // Un salto, otro flujo o una pestaña suspendida no son pérdidas de red.
   if(step<0||step>(dvr?7400:6500)||previous.dvr!==dvr||
      right<previous.right||played<-.1||played>step/1000+.35)
    return this.reset(point);
  }else this.reset(point);
  this.last=point;

  // Un aviso de desconexión del navegador no basta mientras siga llegando audio.
  const age=Math.min(lastFrameAge,now-this.since);
  if(pending||age>=grace||(waiting&&ahead<.5&&(age>=900||online===false))){
   this.base=point;
   this.burst=null;
   this.deficits=0;
   return this.risk=2;
  }
  // Tras una pausa observada, no tomar el primer fragmento de una ráfaga
  // por el lote completo. Si vuelve un flujo continuo, acotar la espera.
  if(this.risk===0&&previous&&previous.now-previous.frame>=1000&&
     point.frame-previous.frame>=1500&&right>previous.right)
   this.burst=point.frame;
  if(this.burst!=null&&age<300&&now-this.burst<3500)return this.risk;
  this.burst=null;
  // Comparar en la llegada de las tramas, no al final de la pausa entre dos
  // lotes del DVR. Una ráfaga normal de seis segundos no consume margen neto.
  const start=this.base, elapsed=(point.frame-start.frame)/1000;
  if(elapsed<4||right===start.right)return this.risk;
  this.base=point;
  const wall=(now-start.now)/1000, played=at-start.at;
  if(elapsed>(dvr?7.4:6.5)||played<wall*.65||played>wall+.35){
   this.deficits=0;
   return this.risk=0;
  }
  const spent=start.ahead-ahead, supply=right-start.right;
  if(spent<=wall*.085||supply>=elapsed*.91){
   this.deficits=0;
   return this.risk=0;
  }
  // CoverageForecast de WNER. Tres ventanas adversas o vaciado rápido.
  // En DVR un primer lote incompleto todavía puede llegar en varias partes.
  this.deficits=Math.min(3,this.deficits+1);
  const runway=ahead*wall/spent;
  const fast=runway<=30&&supply<elapsed*.6&&(!dvr||this.deficits>=2);
  if(!fast&&this.deficits<3)return this.risk=0;
  return this.risk=runway<=45?2:1;
 }
}

// A short-lived record of the current player's interruptions. Audio time,
// not byte rate, is used so that changing bitrate never multiplies the reserve.
class WnerRecovery {
 constructor(){this.clear()}
 clear(){
  this.cuts=[];this.cutAt=null;this.anchor=null;this.last=null;
  this.perSecond=null;this.until=0;this.target=0;this.gained=0;this.measuring=false;
 }
 sample(t,position,edge,missing){
  if(![t,position,edge].every(Number.isFinite)||position<0||edge<position){this.clear();return false}
  const p=this.last;
  if(p&&(t<p.t||t-p.t>10000||position<p.position-.2||edge<p.edge||
    position-p.position>(t-p.t)/1000+1)){this.clear()}
  this.last={t,position,edge};
  if(missing){
   if(this.cutAt==null)this.cutAt=t;
   this.anchor=null;this.measuring=false;return true;
  }
  if(this.cutAt!=null){
   const loss=(t-this.cutAt)/1000;
   this.cutAt=null;
   if(loss>=1){
    this.cuts.push(Math.min(loss,3600));
    if(this.cuts.length>8)this.cuts.shift();
    const sorted=this.cuts.slice().sort((a,b)=>a-b);
    this.target=Math.min(3600,Math.ceil(sorted[Math.ceil(sorted.length*.75)-1]*1.25));
    this.anchor=this.last;this.gained=0;this.measuring=true;
    // Leave room for nonessential requests again, even if a plain live
    // stream cannot refill faster than real time.
    this.until=t+Math.max(5000,Math.min(30000,1000*this.target/Math.max(.25,this.perSecond||1)));
   }
  }
  if(!this.anchor)return false;
  const seconds=(t-this.anchor.t)/1000;
  this.gained=Math.max(0,edge-position-(this.anchor.edge-this.anchor.position));
  if(seconds>=5){
   const rate=Math.min(100,this.gained/seconds);
   this.perSecond=this.perSecond===null?rate:.7*this.perSecond+.3*rate;
   this.measuring=false;
  }
  const prioritize=t<this.until&&(seconds<3 || edge-position<this.target);
  if(seconds>=5&&(!prioritize||seconds>=12))this.anchor=null;
  return prioritize;
 }
}

// Red local 3-4-1. Cada ejemplo solo se etiqueta después de observar si
// los próximos segundos agotaron la reserva. No recibe la identidad del canal,
// GPS, títulos, identificadores ni datos de otros oyentes.
class WnerBufferForecast {
 constructor(){
  this.w=[[.60,.45,.21,0],[.28,.6,.66,-.2],[.70,.20,.55,.09],[-.44,-.7,.31,.06]];
  this.out=[.24,.2,.31,-.23,-1.3];
  this.pending=[];this.used=0;this.events=0;this.broken=false;this.score=0;
 }
 run(x,label){
  const h=this.w.map(w=>Math.tanh(w[0]*x[0]+w[1]*x[1]+w[2]*x[2]+w[3]));
  const score=1/(1+Math.exp(-h.reduce((sum,v,i)=>sum+v*this.out[i],this.out[4])));
  if(label===undefined)return score;
  const clip=v=>Math.max(-2.5,Math.min(2.5,v));
  const error=label-score;
  h.forEach((v,i)=>{
   const step=.08*error*this.out[i]*(1-v*v);
   for(let j=0;j<4;j++)this.w[i][j]=clip(this.w[i][j]+step*(j===3?1:x[j]));
   this.out[i]=clip(this.out[i]+.16*error*v);
  });
  this.out[4]=clip(this.out[4]+.16*error);
  this.used++;
 }
 sample(now,at,ahead,age,waiting,dvr){
  if(![now,at,ahead,age].every(Number.isFinite)||Math.min(now,at,ahead,age)<0){
   this.pending=[];this.last=null;return false;
  }
  const last=this.last,dt=last?(now-last.now)/1000:0;
  if(last&&(dt<0||dt>3||at<last.at-.1||at-last.at>dt+.4||at+ahead<last.at+last.ahead-.15||last.dvr!==dvr)){
   this.pending=[];this.last=null;this.broken=false;this.score=0;return false;
  }
  const exhausted=waiting&&ahead<.6;
  if(exhausted&&!this.broken){
   this.events++;this.broken=true;
   // Una interrupción larga solo cuenta una vez.
   for(const p of this.pending)if(now-p.t<=4200)this.run(p.x,1);
   this.pending=[];this.last=null;
  }
  if(exhausted)return false;
  if(ahead>2)this.broken=false;
  if(last&&dt<.9)return this.alert&&ahead<12&&!this.broken;
  this.last={now,at,ahead,dvr};this.alert=false;
  if(!last||this.broken)return false;
  while(this.pending.length&&now-this.pending[0].t>=4000)this.run(this.pending.shift().x,0);
  const drain=Math.min(1,Math.max(-1,(last.ahead-ahead)/dt));
  const x=[Math.max(-1,1-ahead/8),drain,Math.min(1,age/(dvr?7400:3400))];
  this.score=this.run(x);
  this.pending.push({x,t:now});
  // No tocar la reproducción. Solo se aplazan tareas accesorias ante riesgo
  // repetido, con reserva escasa y señales actuales de pérdida de suministro.
  this.alert=this.used>=12&&this.events>=2&&this.score>=.56&&ahead<12&&drain>.35&&
    age>=(dvr?6400:1000);
  return this.alert;
 }
}
