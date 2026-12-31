'use strict';
// Un único catálogo de solo lectura para el reproductor, el teclado y el coche.
class WnerDial {
 constructor(stations){
  this.list=Object.values(stations).sort((a,b)=>a.number-b.number);
  this.checked=0;
  for(const s of this.list){s.dynamic=s.number>=3&&s.number<=17;s.dialOnline=null}
 }
 static valid(url){
  if(typeof url!=='string'||url.length>1024||/[^a-z0-9._~:/-]/i.test(url))return false;
  const m=/^https:\/\/((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*wner\.es|1ylqfxg\.cserverhost\.cloud|wner-radio-web\.drenpermar\.chatgpt\.site)(\/[a-z0-9._~/-]+)$/i.exec(url);
  return !!m&&!m[2].includes('//')&&!/(?:^|\/)\.{1,2}(?:\/|$)/.test(m[2])&&!/^\/v1\/(romance106|neonradio|caridad)(?:\/|$)/i.test(m[2]);
 }
 apply(snapshot,now=Date.now()){
  const {schema,checked,channels}=snapshot||{};
  if(schema!==1||!Number.isSafeInteger(checked)||checked<=this.checked||checked<=now-180000||checked>now+30000||
     !Array.isArray(channels)||!channels.length||channels.length>this.list.length)return null;
  const byId=new Map();
  for(const row of channels){
   if(!Number.isInteger(row?.number)||row.number<1||row.number>this.list.length||byId.has(row.number)||
      !(row.online===null||typeof row.online==='boolean'))return null;
   byId.set(row.number,row);
  }
  const added=[];
  for(const s of this.list){
   const row=byId.get(s.number);
   s.dialOnline=row?.online??null;
   if(s.dynamic){
    const url=row?.online===true&&WnerDial.valid(row.url)?row.url:'';
    if(this.checked&&now-this.checked<180000&&url&&!s.url)added.push(s);
    s.url=url;s.online=!!url;
   }
  }
  this.checked=checked;
  return added;
 }
 expire(now=Date.now()){
  if(!this.checked||(this.checked>now-180000&&this.checked<=now+30000))return false;
  this.checked=0;
  for(const s of this.list){s.dialOnline=null;if(s.dynamic){s.url='';s.online=null}}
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
