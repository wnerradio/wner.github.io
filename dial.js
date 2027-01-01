'use strict';
// Un único catálogo de solo lectura para el reproductor, el teclado y el coche.
class WnerDial {
 static get newsURL(){return 'https://1ylqfxg.cserverhost.cloud/v1/canal14/live.mp3'}
 static reservation(s,now=Date.now()){
  if(s.number===14){
   if(s.key!=='noticias'||s.url!==WnerDial.newsURL||s.online!==true||
      !Number.isSafeInteger(s.dvrChecked)||now-s.dvrChecked>=90000||s.dvrChecked>now+30000)return 0;
   return [1800,3600].includes(s.dvrSeconds)?s.dvrSeconds:0;
  }
  return s.number===1||s.number===2?3600:0;
 }
 constructor(stations){
  this.list=Object.values(stations).filter(s=>Number.isInteger(s.number)&&s.number>=1&&s.number<=17).sort((a,b)=>a.number-b.number);
  this.checked=0;
  for(const s of this.list){s.assist=null;s.dynamic=s.number>=3&&s.number<=17;s.dialOnline=null}
 }
 static valid(url,number){
  if(Number.isInteger(number)&&number>=3&&number<=17&&number!==14&&
     url==='https://1ylqfxg.cserverhost.cloud:'+(9200+number)+'/live.mp3')return true;
  if(typeof url!=='string'||url.length>1024||/[^a-z0-9._~:/-]/i.test(url))return false;
  const m=/^https:\/\/((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*wner\.es|1ylqfxg\.cserverhost\.cloud|wner-radio-web\.drenpermar\.chatgpt\.site)(\/[a-z0-9._~/-]+)$/i.exec(url);
  if(!m||m[2].includes('//')||/(?:^|\/)\.{1,2}(?:\/|$)/.test(m[2]))return false;
  if(!/^\/v1\//i.test(m[2]))return true;
  const live=/^\/v1\/canal(0[3-9]|1[0-7])\/live\.mp3$/.exec(m[2]);
  return !!live&&(number===undefined||Number(live[1])===number);
 }
 apply(snapshot,now=Date.now()){
  const {schema,checked,channels}=snapshot||{};
  if(schema!==1||!Number.isSafeInteger(checked)||checked<this.checked||checked<=now-180000||checked>now+30000||
     !Array.isArray(channels)||!channels.length||channels.length>this.list.length)return null;
  const byId=new Map();
  for(const row of channels){
   if(!Number.isInteger(row?.number)||row.number<1||row.number>this.list.length||byId.has(row.number)||
      !(row.online===null||typeof row.online==='boolean'))return null;
   byId.set(row.number,row);
  }
  // El estado de la emisión se puede cachear más tiempo que un aviso.
  // El boletín público se recibe con el dial sin consultar desde cada oyente.
  for(const s of this.list){
   const row=byId.get(s.number),a=row?.assist;
   s.assist=row?.online===true && (s.number===1||s.number===2) && a &&
    Number.isSafeInteger(a.until) && a.until>now && a.until<=now+90000 &&
    typeof a.shared==='boolean' && typeof a.maintenance==='boolean' && (a.shared||a.maintenance)
     ? {until:a.until,shared:a.shared,maintenance:a.maintenance}:null;
  }
  if(checked===this.checked)return null;
  const added=[];
  for(const s of this.list){
   const row=byId.get(s.number);
   s.dialOnline=row?.online??null;
   if(s.dynamic){
    const news=s.number===14;
    const url=row?.online===true&&WnerDial.valid(row.url,s.number)&&
      (news?s.key==='noticias'&&row.url===WnerDial.newsURL:!/^https:\/\/[^/]+\/v1\/canal14(?:\/|$)/i.test(row.url))?row.url:'';
    if(this.checked&&now-this.checked<180000&&url&&!s.url)added.push(s);
    s.url=url;s.online=!!url;
    if(news){
     s.rate=url?192:null;s.dvrChecked=checked;
     s.dvrSeconds=url&&[1800,3600].includes(row.dvrSeconds)?row.dvrSeconds:0;
    }
   }
  }
  this.checked=checked;
  return added;
 }
 expire(now=Date.now()){
  if(!this.checked||(this.checked>now-180000&&this.checked<=now+30000))return false;
  this.checked=0;
  for(const s of this.list){s.assist=null;s.dialOnline=null;if(s.dynamic){s.url='';s.online=null}}
  const news=this.list.find(s=>s.number===14);
  if(news){news.rate=null;news.dvrSeconds=0;news.dvrChecked=0}
  return true;
 }
 next(key,direction){
  const n=this.list.length,at=this.list.findIndex(s=>s.key===key);
  for(let i=1;i<n;i++){
   const s=this.list[(at+i*direction+n)%n];
   if(s.url&&s.dialOnline!==false&&s.online!==false)return s.key;
  }
  return key;
 }
}
