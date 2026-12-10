const STATIONS = Object.freeze({
  romance:'https://s13.myradiostream.com/41400/currentsong?sid=1',
  neon:'https://s12.myradiostream.com/16754/currentsong?sid=1',
  caridad:'https://usa6.fastcast4u.com/proxy/aserranog/currentsong?sid=1'
});
const WIKIDATA='https://www.wikidata.org/w/api.php';
const COMMONS='https://commons.wikimedia.org/w/api.php';
const AGENT='WNER Radio Cover Preview/1.0 (https://www.wner.es/)';
const LICENSE_HOSTS=new Set(['creativecommons.org','www.creativecommons.org']);
const IMAGE_HOSTS=new Set(['thumb.wikimedia.org','upload.wikimedia.org']);
const MUSIC=/singer|musician|musical|music group|singer-songwriter|rapper|composer|vocalist|pop duo|ballad duo|recording artist|reggaet[oó]n|hip.hop|salsa (?:group|band|duo)|vocal group|vocal duo|pop group|rock band|musical group|cantante|cantautor|compositor|música|musical|dúo|banda|músico|rapero|orquesta/i;
const RELEASE=/album|álbum|single|sencillo|extended play/i;
const curated = Object.freeze({
  'gente de zona':{
    kind:'artist',url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2c/Gente_de_Zona_2022.jpg/330px-Gente_de_Zona_2022.jpg',
    source:'https://commons.wikimedia.org/wiki/File:Gente_de_Zona_2022.jpg',
    credit:'Magnus Media',license:'CC BY-SA 4.0',licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/'
  },
  'boney m':{
    kind:'artist',url:'https://upload.wikimedia.org/wikipedia/commons/c/c8/Boney_M_1981.jpg',
    source:'https://commons.wikimedia.org/wiki/File:Boney_M_1981.jpg',
    credit:'TROS · Beeld en Geluid',license:'CC BY-SA 3.0 NL',licenseUrl:'https://creativecommons.org/licenses/by-sa/3.0/nl/'
  },
  pimpinela:{
    kind:'artist',
    url:'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Festival_del_Huaso_de_Olmu%C3%A9_2019_-_2019-01-20_-_02.jpg/250px-Festival_del_Huaso_de_Olmu%C3%A9_2019_-_2019-01-20_-_02.jpg',
    source:'https://commons.wikimedia.org/wiki/File:Festival_del_Huaso_de_Olmu%C3%A9_2019_-_2019-01-20_-_02.jpg',
    credit:'Carlos Figueroa Rojas', license:'CC BY-SA 4.0', licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/'
  }
});
function plain(input){
  return String(input??'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim().slice(0,250);
}
function norm(input){
  return plain(input).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function parseTrack(raw){
  const text=plain(raw);
  if(!text || /^(-|unknown|n\/a|stream offline|offline)$/i.test(text))return null;
  const [artist,...rest]=text.split(/\s+[-–—]\s+/);
  return {text,artist:rest.length?artist.trim():'',title:rest.join(' - ').trim()||text};
}
function allowedHttps(raw,hosts){
  try{const u=new URL(raw);return u.protocol==='https:'&&hosts.has(u.hostname)&&!u.username&&!u.password&&!u.port?u.href:null;}catch{return null;}
}
async function request(url,ms=3800,extra={}){
  return fetch(url,{headers:{'User-Agent':AGENT},signal:AbortSignal.timeout(ms),...extra});
}
async function json(url,params){
  const u=new URL(url);
  for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);
  const r=await request(u);
  if(!r.ok)throw Error('catalog unavailable');
  return r.json();
}
async function trackFor(station){
  const u=new URL(STATIONS[station]); u.searchParams.set('_', String(Math.floor(Date.now()/30000)));
  try{
    const r=await request(u,4200);
    if(!r.ok||!r.headers.get('content-type')?.includes('text/plain'))return null;
    const track=parseTrack(await r.text());
    if(station==='caridad'&&track&&/^(desconocido|unknown|artista desconocido|sin artista)$/i.test(track.artist)){
      return {text:track.title,artist:'',title:track.title};
    }
    return track;
  }catch{return null;}
}
async function wikidataImage(id){
  if(!/^Q\d{1,15}$/.test(id))return null;
  const r=await json(WIKIDATA,{action:'wbgetentities',ids:id,props:'claims',format:'json'});
  return r.entities?.[id]?.claims?.P18?.find(c=>c.rank!=='deprecated')?.mainsnak?.datavalue?.value??null;
}
async function searchEntity(term,accept){
  for(const language of ['en','es']){
    const r=await json(WIKIDATA,{action:'wbsearchentities',search:term,language,format:'json',limit:7});
    const item=r.search?.find(accept);
    if(item)return item;
  }
  return null;
}
async function licensedFile(name,kind){
  if(typeof name!=='string'||name.length>250)return null;
  const r=await json(COMMONS,{action:'query',titles:'File:'+name,prop:'imageinfo',iiprop:'url|extmetadata|mime',iiurlwidth:250,format:'json',formatversion:2});
  const data=r.query?.pages?.[0]?.imageinfo?.[0];
  if(!/^image\/(jpeg|png|webp)$/.test(data?.mime??''))return null;
  const get=k=>data.extmetadata?.[k]?.value;
  const license=plain(get('LicenseShortName'));
  const credit=plain(get('Artist')||get('Attribution'));
  const licenseUrl=allowedHttps(get('LicenseUrl'),LICENSE_HOSTS);
  const src=allowedHttps(data.thumburl??data.url,IMAGE_HOSTS);
  const source=allowedHttps(data.descriptionurl,new Set(['commons.wikimedia.org']));
  if(!src||!source||plain(get('Restrictions')))return null;
  if(/^CC BY(?:-SA)? [1-4]\.\d(?: [a-z]{2})?$/i.test(license)){if(!credit||!licenseUrl)return null;}
  else if(!licenseUrl||!/^CC0(?: 1\.0)?$/.test(license))return null;
  return {kind,url:src,source,credit,license,licenseUrl};
}
async function lookup(track){
  const artist=norm(track.artist), song=norm(track.title);
  if(!artist||!song)return null;
  // Only release artwork with exact title, identified artist, and Commons reuse metadata.
  try{
    const match=await searchEntity(track.title, x=>norm(x.label)===song&&RELEASE.test(x.description??'')&&(' '+norm(x.description)+' ').includes(' '+artist+' '));
    if(match){const image=await licensedFile(await wikidataImage(match.id),'album');if(image)return image;}
  }catch{}
  if(Object.hasOwn(curated,artist))return curated[artist];
  try{
    const match=await searchEntity(track.artist,x=>(norm(x.label)===artist||norm(x.match?.text)===artist)&&MUSIC.test(x.description??'')&&!RELEASE.test(x.description??''));
    return match?await licensedFile(await wikidataImage(match.id),'artist'):null;
  }catch{return null;}
}
const cache=()=>globalThis.caches?.default;
function cacheKey(request,scope,term){
  const u=new URL(request.url);u.pathname='/__wner_cache/v3/'+scope;u.search='';u.searchParams.set('k',term);
  return new Request(u.href);
}
function response(data,ttl=25){
  return new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age='+ttl,'Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff'}});
}
async function cached(key, job, ttl, ctx){
  const c=cache();
  if(c){try{const hit=await c.match(key); if(hit)return hit.json();}catch{}}
  const out=await job();
  if(c&&ctx?.waitUntil)ctx.waitUntil(c.put(key,response(out,typeof ttl==='function'?ttl(out):ttl)).catch(()=>{}));
  return out;
}
async function api(req,ctx){
  if(req.method!=='GET')return new Response('Method not allowed',{status:405,headers:{Allow:'GET'}});
  const station=new URL(req.url).searchParams.get('station');
  if(!Object.hasOwn(STATIONS,station))return new Response('Unknown station',{status:404});
  const data=await cached(cacheKey(req,'station',station),async()=>{
    const track=await trackFor(station);
    if(!track)return {station,track:null,art:null};
    const artKey=norm(track.artist)+'|'+norm(track.title);
    const art=await cached(cacheKey(req,'art',artKey),()=>lookup(track),x=>x?43200:1800,ctx);
    return {station,track,art};
  },x=>x.track?25:10,ctx);
  return response(data,data.track?25:5);
}
export { api, parseTrack, lookup, trackFor, STATIONS };
