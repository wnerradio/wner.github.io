/* WNER · los metadatos nunca inician ni duplican una conexión de audio. */
'use strict';
const Catalogo = (()=>{
 const iHeart='https://us.api.iheart.com/api/v3/';
 const missing=/^(?:artista desconocido|desconocido|unknown(?: artist)?|n\/a|sin artista|various artists|s\/d|null|undefined|offline|no title|stream offline|sin t[ií]tulo|\W+)$/i;
 const promo=/whats?\s*app|\b(?:romance\s*106|neon\s*radio\s*xl|radio mar[ií]a de la caridad|wner|sweeper|ad break|commercial break|publicidad|tunein|jingle|anuncios?|comerciales?|station id)\b|https?:|www\.|@|\d(?:[\s()+.-]*\d){7}|\.com\b|\.es\b/i;
 function clean(x){
  if(typeof x!=='string')return '';
  return x.replace(/<[^>]*>/g,' ').replace(/&(?:amp|#38);/gi,'&').replace(/&(?:quot|#34);/gi,'"').replace(/&(?:apos|#39|#039|#x27);/gi,"'").replace(/&nbsp;/gi,' ').replace(/[\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,240);
 }
 const norm=x=>clean(x).toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’'´]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const short=x=>clean(x).split(/\s+(?:feat(?:uring)?\.?|ft\.?|con|x|&|y|vs\.?)\s+|,\s*|\s*\(feat\.?\s/i)[0].trim();
 const songBase=x=>norm(clean(x).replace(/\s*(?:\(|\[)?(?:featuring |feat\.? |ft\.? ).*$/i,'').replace(/\s+[-–—]\s+(love theme|from |remaster|album version|radio edit).*$/i,'').replace(/\s+[\[(](?:remastered|radio edit|album version|original mix|single version|from ).*/i,''));
 function millis(n){n=Number(n);return Number.isFinite(n)&&n>0?(n<1e11?n*1000:n):0}
 function prettyArtist(x){
  const name=clean(x);
  const parts=name.split(/,\s+/);
  const seen=new Set();
  return parts.filter(a=>{const key=norm(a);if(!key||seen.has(key))return false;seen.add(key);return true}).join(', ');
 }
 function track(raw,when=0,artist='',title='',station=''){
  raw=clean(raw);artist=clean(artist);title=clean(title);
  if(!raw)raw=[artist,title].filter(Boolean).join(' - ');
  if(!raw||missing.test(raw)||promo.test(raw))return null;
  const fields=raw.split(/\s+[-–—|]\s+/);
  if(fields.length>1){
   artist=fields.shift();title=fields.join(' - ');
  }else if(!artist||!title){artist='';title=raw;}
  if(missing.test(artist))artist='';
  if(promo.test(artist)||promo.test(title)||missing.test(title)||!title)return null;
  artist=prettyArtist(artist);
  return {title,artist,time:millis(when),kind:artist?'music':'title'};
 }
 function fromList(list,k,now=Date.now()){
  if(!Array.isArray(list))throw Error('Formato de emisión');
  for(const [i,row] of list.slice(0,12).entries()){
   const t=track(row?.title,row?.playedat,row?.metadata?.tpe1,row?.metadata?.tit2,k);
   if(!t||t.time>now+90000)continue;
   if(i===0&&(!t.time||now-t.time<20*60000))return t;
   if(t.kind==='music'&&t.time>0&&now-t.time<7*86400000)return {...t,previous:true};
  }
  return null;
 }
 const id=v=>Number.isSafeInteger(Number(v))&&Number(v)>0?Number(v):null;
 const mediaJobs=new Set();
 let leaving=false;
 function cancelMedia(){
  for(const abort of mediaJobs)abort();
  mediaJobs.clear();cache.clear();covers.clear();
 }
 window.addEventListener('wnerprivacy',()=>{if(!WnerPrivacy.allows('art'))cancelMedia()});
 window.addEventListener('pagehide',()=>{leaving=true;cancelMedia()});
 window.addEventListener('pageshow',()=>{leaving=false});
 async function json(url,ms=9000){
  const media=!url.startsWith(catalogUrl)&&!url.includes('.myradiostream.com/');
  if(leaving||media&&!WnerPrivacy.allows('art'))throw Error('Carátulas desactivadas');
  const ac=typeof AbortController==='function'?new AbortController():null;
  const abort=()=>ac?.abort();if(media)mediaJobs.add(abort);
  let timer;
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{if(ac)ac.abort();reject(Error('Tiempo agotado'))},ms)});
  try{
   return await Promise.race([deadline,fetch(url,{signal:ac?.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}).then(r=>{
    if(!r.ok)throw Error('Respuesta '+r.status);
    return r.json();
   })]);
  }finally{clearTimeout(timer);mediaJobs.delete(abort)}
 }
 // Conservar la atribución de Commons incluso si la pista llega por la fuente de respaldo.
 function creditedImage(a){
  if(!a||!['album','artist'].includes(a.kind))return null;
  const license=clean(a.license),credit=clean(a.credit),licenseUrl=a.licenseUrl||'';
  if(!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(a.source))return null;
  const open=/^(?:public domain|dominio público)$/i.test(license);
  if(!open&&(!credit||!license||!/^https:\/\/(?:www\.)?creativecommons\.org\//.test(licenseUrl)))return null;
  const src=String(a.url||'').replace('https://thumb.wikimedia.org/','https://upload.wikimedia.org/').replace(/\/\d+px-(?=[^/]+$)/,'/960px-');
  if(!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(src))return null;
  return {src,kind:a.kind,source:a.source,credit:credit||'Wikimedia Commons',license:open?'Dominio público':license,licenseUrl:open?'':licenseUrl};
 }
 const catalogUrl='https://wner-radio-nocturna.drenpermar.chatgpt.site/api/now-playing?station=';
 async function backup(k){
  const row=await json(catalogUrl+k,15500);
  if(row?.station&&row.station!==k)return null;
  const info=row?.track;
  const t=track(info?.text,0,info?.artist,info?.title,k);
  if(t&&row.art)t.credited=creditedImage(row.art);
  return t;
 }

 async function read(k){
  if(!['romance','neon'].includes(k))return null;
  try {const u=k==='neon'?'https://s12.myradiostream.com/16754/':'https://s13.myradiostream.com/41400/';return fromList(await json(u+'played?sid=1&type=json',4600),k)}
  catch{return backup(k)}
 }
 function picture(type,number,t,album=''){
  if(!id(number))return null;
  const base='https://i.iheart.com/v3/catalog/'+type+'/'+id(number);
  const artist=type==='artist';
  const query=artist?t.artist:t.artist+' '+t.title;
  return {src:base+'?ops=fit(1200%2C1200)',kind:artist?'artist':'album',album:artist?'':album,
   source:'https://www.iheart.com/search/?q='+encodeURIComponent(query)};
 }
 const cache=new Map();
 function search(term){
  const q=norm(term);
  if(!q||promo.test(term)||term.length>180)return Promise.resolve({});
  const old=cache.get(q);
  if(old&&old.until>Date.now())return old.job;
  const job=json(iHeart+'search/all?keywords='+encodeURIComponent(term)+'&maxRows=15',5600).then(r=>r?.results||{}).catch(()=>{cache.delete(q);return {}});
  if(cache.size>=80)cache.delete(cache.keys().next().value);
  cache.set(q,{until:Date.now()+1800000,job});return job;
 }
 function match(t,results){
  const artist=norm(t.artist),solo=norm(short(t.artist)),title=norm(t.title),base=songBase(t.title);
  if(!artist||!title)return null;
  let best=null,high=0;const credited=new Set();
  for(const x of (Array.isArray(results?.tracks)?results.tracks:[])){
   if(!x)continue;
   const a=norm(x.artistName),name=norm(x.title);
   if(!a||!name||(!id(x.albumId)&&!id(x.id)))continue;
   if(a!==artist&&!(solo.length>=3&&norm(short(x.artistName))===solo&&
       (artist===solo||a===solo)))continue;
   if(name!==title&&(!base||base!==songBase(x.title)))continue;
   if(/tribute|karaoke|in the style|made famous|instrumental version|cover band/.test(norm(x.albumName+' '+x.artistName)))continue;
   if(/\b(remix|live|acoustic|en vivo|remix version)\b/.test(norm(x.version))&&!/\b(remix|live|acoustic|en vivo)\b/.test(title))continue;
   const score=(t.album&&norm(t.album)===norm(x.albumName)?110:0)+(a===artist?50:20)+(name===title?30:15)+(norm(x.albumName)===name?9:0)+(x.artistId&&x.artistId===t.artistId?80:0);
   credited.add(a);
   if(score>high){high=score;best=x}
  }
  if(best&&norm(best.artistName)!==artist&&credited.size>1)return null;
  return best;
 }
 function findArtist(t,results){
  const list=Array.isArray(results?.artists)?results.artists.filter(Boolean):[];
  return list.find(x=>norm(x.name)===norm(t.artist)&&id(x.id))||
   list.find(x=>norm(x.name)===norm(short(t.artist))&&id(x.id));
 }
 // Los identificadores de Apple no se mezclan con los de iHeart.
 async function appleCover(t){
  const q=new URLSearchParams({country:'ES',entity:'song',limit:12,term:t.artist+' '+t.title});
  const response=await json('https://itunes.apple.com/search?'+q,5400);
  if(!Array.isArray(response?.results))return null;
  const tracks=response.results.filter(x=>x&&x.artworkUrl100&&(!x.kind||x.kind==='song')).map(x=>({
   artistName:x.artistName,title:x.trackName,albumName:x.collectionName,id:x.trackId,albumId:x.collectionId,
   link:x.collectionViewUrl||x.trackViewUrl,image:x.artworkUrl100
  }));
  const item=match(t,{tracks});
  if(!item||!/^https:\/\/(?:music|itunes)\.apple\.com\//i.test(item.link))return null;
  const url=new URL(item.image);
  if(url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname.endsWith('.mzstatic.com'))return null;
  const pattern=/\/\d{1,4}x\d{1,4}((?:bb|cc)?(?:-\d{1,3})?\.(?:jpe?g|png|webp))$/i;
  if(!pattern.test(url.pathname))return null;
  url.pathname=url.pathname.replace(pattern,'/1200x1200$1');
  return {src:url.href,kind:'album',source:item.link,album:clean(item.albumName)};
 }
 async function valid(p){
  if(leaving||!p||typeof Image==='undefined'||!WnerPrivacy.allows('art'))return null;
  return new Promise(resolve=>{
   const img=new Image();
   const abort=()=>{finish(false);img.removeAttribute('src')};
   const finish=ok=>{clearTimeout(timer);mediaJobs.delete(abort);img.onload=img.onerror=null;resolve(ok&&WnerPrivacy.allows('art')?p:null)};
   mediaJobs.add(abort);
   const timer=setTimeout(()=>{finish(false);img.removeAttribute?.('src')},6800);
   img.onload=()=>finish(Math.min(img.naturalWidth,img.naturalHeight)>=350);
   img.onerror=()=>finish(false);
   img.referrerPolicy='no-referrer';img.decoding='async';img.src=p.src;
  });
 }
 const musicPerson=/\b(cantante|compositor|compositora|m[uú]sic[oa]s?|int[ée]rprete|d[uú]o|cantautor|cantautora|orquesta|raper[oa]|banda|grupo musical|musician|singer|songwriter|composer|rapper|musical group|band|duo|vocalist|dj)\b/i;
 async function portrait(t){
  if(t?.kind!=='music'||!t.artist||promo.test(t.artist))return null;
  const artist=short(t.artist);
  if(!artist||artist.length>90||artist.includes('|'))return null;
  const params={action:'query',redirects:1,formatversion:2,format:'json',origin:'*'};
  for(const lang of ['es','en']){
   try{
    const options=new URLSearchParams({...params,titles:artist,prop:'pageimages|pageterms',piprop:'name',pilicense:'free',wbptterms:'description'});
    const page=(await json('https://'+lang+'.wikipedia.org/w/api.php?'+options,6500))?.query?.pages?.[0];
    if(!page?.pageimage||norm(page.title)!==norm(artist)||!musicPerson.test(page.terms?.description?.[0]||''))continue;
    const detail=new URLSearchParams({...params,titles:'File:'+page.pageimage,prop:'imageinfo',iiprop:'url|extmetadata|mime|size',iiurlwidth:960});
    const info=(await json('https://commons.wikimedia.org/w/api.php?'+detail,7400))?.query?.pages?.[0]?.imageinfo?.[0];
    if(!info||!/^image\/(?:jpeg|png|webp)$/.test(info.mime))continue;
    const meta=name=>clean(info.extmetadata?.[name]?.value);
    const license=meta('LicenseShortName'),credit=meta('Artist')||meta('Attribution'),licenseUrl=meta('LicenseUrl');
    if(meta('Restrictions')||!/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(info.descriptionurl))continue;
    const publicFile=license==='Public domain';
    if(!publicFile&&(!credit||!/^CC (BY(-SA)?|0) [1-4]\.\d(?: [a-z]{2})?$/i.test(license)||!/^https:\/\/(?:www\.)?creativecommons\.org\//.test(licenseUrl)))continue;
    const src=String(info.thumburl||'').replace('https://thumb.wikimedia.org/','https://upload.wikimedia.org/').split('?')[0];
    if(!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(src))continue;
    return {src,kind:'artist',source:info.descriptionurl,credit:credit||'Wikimedia Commons',license:publicFile?'Dominio público':license,licenseUrl:publicFile?'':licenseUrl};
   }catch{}
  }
  return null;
 }
 async function resolveCover(t){
  let album=t.albumId,trackId=t.trackId,artist=t.artistId,albumName=clean(t.album);
  if(!album&&!trackId){
   const results=await search(t.artist+' '+t.title);
   const item=match(t,results);
   if(item){album=item.albumId;trackId=item.id;albumName=clean(item.albumName);if(norm(item.artistName)===norm(t.artist))artist=item.artistId}
   artist=artist||findArtist(t,results)?.id;
  }
  for(const candidate of [picture('album',album,t,albumName),picture('track',trackId,t,albumName)]){
   const p=await valid(candidate);if(p)return p;
  }
  const apple=await appleCover(t).catch(()=>null);
  const cover=await valid(apple);if(cover)return cover;
  if(t.credited?.kind==='album'){const p=await valid(t.credited);if(p)return p}
  if(!artist)artist=findArtist(t,await search(short(t.artist)))?.id;
  const photo=await valid(picture('artist',artist,t));if(photo)return photo;
  if(t.credited?.kind==='artist'){const p=await valid(t.credited);if(p)return p}
  return valid(await portrait(t));
 }
 const covers=new Map();
 async function cover(t){
  if(leaving||!WnerPrivacy.allows('art'))return null;
  if(t?.kind!=='music'||!t.artist||!t.title||promo.test(t.artist+' '+t.title))return null;
  const key=[norm(t.artist),norm(t.title),norm(t.album),t.albumId,t.trackId,t.artistId].join('|');
  const old=covers.get(key);
  if(old&&old.until>Date.now())return old.job;
  // Compartir promesas entre llamadas concurrentes. Guardar enlaces, no píxeles.
  const item={until:Date.now()+1800000,job:resolveCover(t).catch(()=>null)};
  if(covers.size>=32)covers.delete(covers.keys().next().value);
  covers.set(key,item);
  item.job.then(p=>{if(!p)item.until=Date.now()+90000});
  return item.job;
 }
 return {read,cover,track,json,valid,norm};
})();
