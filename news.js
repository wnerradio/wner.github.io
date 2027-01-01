(()=>{
'use strict';
const endpoint='https://romance106-android.drenpermar.chatgpt.site/noticias-cuba.json';
// Cada fuente aporta solo titulares, fechas y enlaces. El navegador recibe la selección de los cinco medios.
const limiteNoticias=10;
const vigencia=6*3600000, margenUrgente=3600000;
const mediosCuba = {
  'americateve.com': 'América TeVé',
  'periodicocubano.com': 'Periódico Cubano',
  'univistatv.com': 'UniVista TV',
  'cibercuba.com': 'CiberCuba',
  'cubanosporelmundo.com': 'Cubanos por el Mundo'
};
const apiUniVista = 'https://www.univistatv.com/wp-json/wp/v2/posts?categories=1182&search=cuba&per_page=36&_fields=date_gmt,link,title';

const apiMundo = 'https://cubanosporelmundo.com/wp-json/wp/v2/posts?per_page=40&_fields=date_gmt,link,title';
const rssAmericaTeVe = 'https://www.americateve.com/rss/pages/cuba.xml';
const rssPeriodico = 'https://www.periodicocubano.com/feed/';
const rssPeriodicoCuba = 'https://www.periodicocubano.com/noticias-de-cuba/feed/';
const rssCiber = 'https://www.cibercuba.com/rss.xml';

function textoTitular(s) {
  const entities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',hellip:'…',ndash:'–',mdash:'—',ldquo:'“',rdquo:'”',laquo:'«',raquo:'»',lsquo:'‘',rsquo:'’'};
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,' ')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(m,k)=>{
      if(k[0]!=='#')return Object.prototype.hasOwnProperty.call(entities,k)?entities[k]:m;
      const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));
      return n>0 && n<=0x10ffff ? String.fromCodePoint(n):'';
    }).replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069\s]+/g,' ').trim();
}

function elegirCuba(rows,now=Date.now()) {
  const candidates=[], seen=new Set();
  for(const row of rows){
    try{
      const url=new URL(row.link);
      const host=url.hostname.replace(/^www\./,'');
      if(!Object.prototype.hasOwnProperty.call(mediosCuba,host) || url.protocol!=='https:' || url.username || url.password || url.port || url.pathname==='/' || url.pathname.startsWith('/en/'))continue;
      if(host==='americateve.com')url.pathname=url.pathname.replace(/^\/{2,}/,'/');
      url.search=''; url.hash='';
      let title=textoTitular(row.title?.rendered || row.title);
      const published=Date.parse(row.date_gmt?row.date_gmt+'Z':row.date);
      if(!Number.isFinite(published) || published>now || now-published>=vigencia || !title || title.length>300 || seen.has(url.href))continue;
      const norm=title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
      const island=/\b(cuba|la habana|santa clara|bayamo|sagua la grande|cienaga de zapata|habaner[oa]s?|holguin|matanzas|camaguey|guantanamo|cienfuegos|pinar del rio|villa clara|ciego de avila|santiago de cuba|las tunas|sancti spiritus|mayabeque|isla de la juventud|diaz canel|etecsa|granma|artemisa|cubaxcuba|minfar|regimen castrista|banco central de cuba|cubana de aviacion)\b/.test(norm);
      if(!island && !/\b(cuban[oa]s?|cubanoamerican[oa]s?|habaner[oa]s?)\b/.test(norm))continue;
      if(/\b(patrocinad[oa]|publirreportaje|horoscopo|publicidad)\b/.test(norm))continue;
      seen.add(url.href);
      const urgent=(row.urgent===true || /^(ultima hora|urgente|de ultimo minuto|ultimo minuto|en desarrollo)\b/.test(norm)) && now-published<margenUrgente;
      if(!urgent)title=title.replace(/^(?:[¡!]*)?(?:[úu]ltima hora|urgente|(?:de )?[úu]ltimo minuto|en desarrollo)[!¡:.,\s–—-]+/i,'');
      if(!title)continue;
      const topics=[
        [/\b(frente frio|penetraciones del mar|marejadas?|huracan\w*|ciclon\w*|terremoto\w*|sismo\w*|alerta\w*|inundaci\w*|tormenta\w*|evacua\w*|derrumbe\w*|tiroteo\w*|incendio\w*|emergencia\w*)\b/,17],
        [/\b(apagon\w*|electri\w*|termoelectrica\w*|energia|combustible\w*|gasolina|generacion|sin agua|suministro de agua|abasto|internet|etecsa)\b/,15],
        [/\b(salud|medicamento\w*|hospital\w*|epidemia\w*|dengue|fiebre|virus|chikungunya|vacuna\w*)\b/,14],
        [/\b(migra\w*|inmigra\w*|deportacion\w*|deportad\w*|deportan|parole|visas?|visados?|i 220\w*|frontera\w*|embajada|consulado|uscis|ice|asilo|residencia|vuelos?|viaj\w*|aeropuerto\w*|pasaporte\w*|reunificacion|aduana\w*|balseros?)\b/,13],
        [/\b(econom\w*|precios?|inflacion|dolar\w*|divisas?|peso cubano|remesas?|escasez|alimentos?|salarios?|pensiones?|transporte|canasta|mipymes?)\b/,12],
        [/\b(aviso aereo|advertencia aerea|espacio aereo|guerra|militar\w*|gobierno|ley|decreto\w*|sancion\w*|derechos|protesta\w*|presos? politicos?|onu|acuerdo\w*|justicia|seguridad|rescate\w*|detenid\w*|desaparec\w*)\b/,8]
      ];
      const topic=topics.findIndex(([test])=>test.test(norm));
      const weight=(topic<0?0:topics[topic][1])+(island?5:1)+(/\b(miami|florida)\b/.test(norm)?3:0);
      const words=new Set(norm.split(' ').filter(w=>!['cuba','cubano','cubana','cubanos','cubanas','para','ante','sobre','tras','entre','desde','contra','esta','este','nuevo','nueva','como','dice','video','fotos','unos','unas','ultimo','ultima','urgente','minuto','desarrollo','reportan','informan','hora'].includes(w) && (w.length>=4 || /^\d+$/.test(w))).map(w=>w.replace(/s$/,'')));
      candidates.push({title,link:url.href,date:new Date(published).toISOString(),source:mediosCuba[host],published,norm,words,weight,topic,urgent});
    }catch{}
  }
  // Las alertas pasan primero, de más nueva a más antigua, también al eliminar duplicados.
  const prioridad=(a,b)=>Number(b.urgent)-Number(a.urgent) || b.published-a.published;
  candidates.sort(prioridad);
  const items=[], counts=new Map();
  for(const c of candidates){
    if(items.some(other=>{
      if(other.norm===c.norm)return true;
      if(Math.abs(other.published-c.published)>3*86400000)return false;
      const overlap=[...c.words].filter(w=>other.words.has(w)).length;
      return (overlap>=3 && overlap>=0.58*Math.min(c.words.size,other.words.size)) || (overlap>=2 && overlap===Math.max(c.words.size,other.words.size));
    }))continue;
    items.push(c);
  }
  const picked=[];
  while(items.length && picked.length<limiteNoticias){
    const score=x=>x.weight+(x.published-candidates[0].published)/3600000*0.52-(x.topic<0?0:(counts.get(x.topic)||0)*10);
    // Si no quedan alertas, garantiza la entrada de la novedad más reciente.
    // Para el resto se combinan actualidad, interés y variedad temática.
    if(picked.some(x=>!x.urgent))items.sort((a,b)=>score(b)-score(a) || b.published-a.published);
    const x=items.shift();
    counts.set(x.topic,(counts.get(x.topic)||0)+1);
    picked.push({title:x.title,link:x.link,date:x.date,source:x.source,urgent:x.urgent});
  }
  return picked;
}

function leerRSS(xml) {
  return (xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi)||[]).slice(0,50).map(item=>({
    title:item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1],
    link:textoTitular(item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1]),
    date:item.match(/<pubDate>([^<]+)<\/pubDate>/i)?.[1],
    urgent:[...item.matchAll(/<category\b[^>]*>([\s\S]*?)<\/category>/gi)]
      .some(m=>/^(?:[úu]ltima hora|urgente|[úu]ltimo minuto|en desarrollo)$/i.test(textoTitular(m[1])))
  }));
}

// Consulta únicamente las URL fijas de los medios, sin credenciales.
const pendingFeeds=new Set();
async function pedirNoticias(url,esRSS=false,timeout=6000){
  if(!WnerPrivacy.allows('news'))return [];
  const controller=new AbortController();
  pendingFeeds.add(controller);
  const timer=setTimeout(()=>controller.abort(),timeout);
  try{
    const response=await fetch(url,{signal:controller.signal,credentials:'omit',
      headers:url===rssAmericaTeVe
        ?{'User-Agent':'WNER Radio/1.0 RSS Reader (+https://www.wner.es/)',Accept:'application/rss+xml, application/xml, text/xml, */*;q=0.1'}
        :{Accept:esRSS?'application/rss+xml, application/xml, text/xml':'application/json'}});
    if(!response.ok)throw Error('Medio no disponible');
    const data=esRSS?leerRSS(await response.text()):await response.json();
    if(!Array.isArray(data))return [];
    const site=new URL(url).hostname.replace(/^www\./,'');
    return data.filter(r=>{try{return new URL(r.link).hostname.replace(/^www\./,'')===site}catch{return false}});
  }finally{clearTimeout(timer);pendingFeeds.delete(controller)}
}


// Cada agencia tiene su propio cupo. Las diez plazas de las fuentes cubanas se conservan.
const porAgencia=5;
const limitePanel=limiteNoticias+2*porAgencia;
const agenciaAP='https://apnews.com/hub/noticias';
const agenciaEFE='https://efe.com/wp-json/wp/v2/posts?per_page=80&_fields=date_gmt,link,title';
const nombresAgencias={'apnews.com':'AP','elnuevodia.com':'AP','efe.com':'EFE'};

function normalizarNoticia(title){
  return title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}

function fichaAgencia(row,now){
  try{
    const url=new URL(row.link);
    const host=url.hostname.replace(/^www\./,'');
    if(!Object.prototype.hasOwnProperty.call(nombresAgencias,host) || url.protocol!=='https:' || url.username || url.password || url.port)return;
    const source=nombresAgencias[host];
    if(host==='elnuevodia.com' ? !/^\/(?:noticias|deportes|negocios|ciencia-ambiente|estilos-de-vida)\/[a-z0-9-]+\/notas\/[a-z0-9-]+\/?$/i.test(url.pathname)
       : source==='AP' ? !/^\/article\/[^/]+\/?$/.test(url.pathname)
       : !/^\/[a-z0-9-]+\/\d{4}-\d{2}-\d{2}\/[^/]+\/?$/i.test(url.pathname) || /^\/(en|pt|english|portugues)\//i.test(url.pathname))return;
    url.search='';url.hash='';
    const time=Date.parse(row.date_gmt?row.date_gmt+'Z':row.date);
    const hours=(now-time)/3600000;
    let title=textoTitular(row.title?.rendered || row.title);
    if(!Number.isFinite(hours) || hours<0 || now-time>=vigencia || !title || title.length>300)return;
    const t=normalizarNoticia(title);
    if(/\b(patrocinad[oa]|publirreportaje|horoscopo|publicidad|efemerides)\b/.test(t))return;
    const cuba=/\b(cuba|cubanos?|cubanas?|cubanoamerican[oa]s?|la habana|santiago de cuba|pinar del rio|camaguey|guantanamo|matanzas|diaz canel|raul castro|holguin|villa clara|cienfuegos|etecsa)\b/.test(t);
    const urgent=now-time<margenUrgente && (row.urgent===true || /^(ultima hora|urgente|de ultimo minuto|ultimo minuto|en desarrollo)\b/.test(t));
    if(!urgent)title=title.replace(/^[¡!]*(?:[úu]ltima hora|urgente|(?:de )?[úu]ltimo minuto|en desarrollo)[!¡:.,\s–—-]+/i,'');
    if(!title)return;
    const recuerdo=/\b(aniversario|homenajes?|simulacro|prevencion|riesgo de incendio|recuerda|a los? \d+ anos|un ano del|anos despues|anos del)\b/.test(t);
    const disaster=!recuerdo && /\b(huracan\w*|ciclon\w*|terremoto\w*|sismo\w*|maremoto|tsunami|incendio\w*|explosion\w*|erupcion\w*|inundaci\w*|deslizamiento\w*|alud\w*|crecidas?|estampida\w*|derrumbe\w*|catastrofe\w*|desastre\w*|naufragio\w*|avalancha\w*|tornado\w*|tormenta\w*|evacuacion\w*|emergencia\w*|brotes?|epidemia\w*|alerta roja|bombardeo\w*|apag[o]n\w*|muertos|fallecidos|victimas mortales|mueren \d+|mata a \d+)\b/.test(t);
    const positive=hours<24 && !recuerdo && !/\b(muertos?|falleci\w*|homicidio|asesinat\w*|fracasa\w*|sin exito|suspend\w*|cancel\w*|no logran|no consigue)\b/.test(t) &&
      /\b(solidaridad|solidari[oa]s?|sanos? y salvos?|con vida|rescatad[oa]s?|rescatan a|rescate exitoso|salvan a|salva la vida|evacuar a \d+ civiles|recibe el alta|vuelven a casa|regresan a casa|reencuentro|reunificacion familiar|alta medica|restablecen|reabren|se recupera de|ayuda humanitaria|cura para|avance medico|avance cientifico|erradican|liberan a|paz duradera|reconstruyen|reabre|becas para|recuperan la vista)\b/.test(t);
    const region=/\b(caribe|haiti|mexico|miami|florida|venezuela|puerto rico|america latina|colombia|republica dominicana|bahamas|latinoamerica|peru|ecuador|migrantes?|inmigraci\w*|deportacion\w*)\b/.test(t);
    const world=/^\/(mundo|salud|economia|ciencia-y-tecnologia|medio-ambiente|america)\//.test(url.pathname) || /\b(eeuu|gobierno|onu|oms|guerra|paz|salud|medicamentos|vacunas?|sanciones|energia|presidente|inflacion|elecciones|economia|humanitaria|conflicto)\b/.test(t);
    const lighter=/^\/(deportes|cultura)\//.test(url.pathname) || /\b(nba|nfl|playoffs?|liga|gol|partido|futbol|baloncesto|victoria ante|peliculas?|taquilla|cine|lakers|knicks|anota|touchdowns?|pelicula|oscar|goya)\b/.test(t);
    const score=(cuba?125:0)+(disaster?55:0)+(positive?40:0)+(region?14:0)+(world?12:0)-(lighter&&!positive?32:0)-hours*1.7;
    return {link:url.href,title,source,date:new Date(time).toISOString(),urgent,cuba,disaster,positive,time,score};
  }catch{return null}
}

function huellaNoticia(titulo){
  const texto=normalizarNoticia(titulo)
    .replace(/\b(?:fallecidos?|muertos?|mueren|murieron|muertas?|fallecidas?)\b/g,'victimas')
    .replace(/\b(?:estados unidos|ee uu)\b/g,'eeuu')
    .replace(/\b(?:avistaron|avista|avistados|avistan)\b/g,'avistar');
  const words=new Set(texto.split(' ').filter(x=>!['cuba','cubano','cubana','cubanos','cubanas','eeuu','ante','entre','desde','para','hacia','sobre','tras','contra','este','esta','ultimo','ultima','hora','urgente','anos','personas','menos','gobierno'].includes(x) && (x.length>3 || /^\d+$/.test(x))).map(x=>x.replace(/s$/,'')));
  return {texto,words};
}
function coincideNoticia(a,b){
  if(a.texto===b.texto)return true;
  let common=0;
  for(const w of a.words)if(b.words.has(w))common++;
  const menores=Math.min(a.words.size,b.words.size);
  const cifras=[...a.words].filter(w=>/^\d+$/.test(w) && b.words.has(w));
  if(common>=3 && (cifras.length>=2 || (cifras.length && a.words.has('victima') && b.words.has('victima'))))return true;
  return common>=3 && common>=0.50*menores;
}

function seleccionarPanel(rows,now=Date.now()){
  const local=elegirCuba(rows,now);
  const pool=rows.map(row=>fichaAgencia(row,now)).filter(Boolean);
  if(!pool.length)return local;
  const firmas=local.map(x=>huellaNoticia(x.title));
  const links=new Set(local.map(x=>x.link));
  const cupos={AP:[],EFE:[]};
  const orden=(a,b)=>Number(b.urgent)-Number(a.urgent) || (a.urgent?b.time-a.time:b.score-a.score) || b.time-a.time;
  // Si dos agencias cubren lo mismo, elige primero la alerta o el parte más nuevo.
  pool.sort((a,b)=>Number(b.urgent)-Number(a.urgent) || b.time-a.time);
  const distintas=[];
  for(const noticia of pool){
    const firma=huellaNoticia(noticia.title);
    if(!distintas.some(x=>coincideNoticia(x,firma))){
      distintas.push(firma);
      noticia.unica=true;
    }
  }
  pool.sort(orden);
  // Favorece un relato de ayuda o recuperación del último día si hay uno disponible.
  const buena=pool.find(x=>x.unica && x.positive && !x.disaster && !x.urgent);
  if(buena)buena.score+=50;
  pool.sort(orden);
  for(const x of pool){
    if(!x.unica)continue;
    const cupo=cupos[x.source];
    if(cupo.length>=porAgencia || links.has(x.link))continue;
    const firma=huellaNoticia(x.title);
    if(firmas.some(f=>coincideNoticia(f,firma)))continue;
    links.add(x.link);
    firmas.push(firma);
    cupo.push(x);
  }
  const agencias=cupos.AP.concat(cupos.EFE).sort(orden);
  const urgentes=local.concat(agencias).filter(x=>x.urgent).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  const cuba=local.filter(x=>!x.urgent);
  const isla=agencias.filter(x=>x.cuba && !x.urgent);
  const mundo=agencias.filter(x=>!x.cuba && !x.urgent);
  const panel=[...urgentes];
  // Abre con Cuba y distribuye las noticias de agencia a lo largo del ciclo.
  const inicio=[cuba.shift(),...isla].filter(Boolean).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  panel.push(...inicio);
  while(cuba.length || mundo.length){
    if(mundo.length)panel.push(mundo.shift());
    if(cuba.length)panel.push(cuba.shift());
  }
  return panel.map(({link,title,source,date,urgent})=>({link,title,source,date,urgent}));
}
// La animación solo mueve el texto. Jamás recarga la página ni toca el audio.
const bar=document.querySelector('.cuba-bar');
const viewport=bar.querySelector('.cuba-window');
const track=bar.querySelector('.cuba-track');
const original=track.firstElementChild.cloneNode(true);
let fmt;
try{fmt=new Intl.DateTimeFormat('es-ES',{timeZone:'America/Havana',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}
catch{fmt=new Intl.DateTimeFormat('es-ES',{day:'numeric',month:'short',timeZone:'UTC'})}
// Se mide en píxeles CSS por segundo, independiente de los Hz de la pantalla.
const pixelsPerSecond=65;
let current='',keyboard=false,expiryTimer=0;
let loading=false,nextCheck=0,refreshTimer=0;
let frameId=0,previous=null,offset=0,period=0,watchdog=0,lastPaint=0;
const clock=()=>performance.now();
const nextFrame=typeof requestAnimationFrame==='function'
  ? fn=>requestAnimationFrame(fn) : fn=>setTimeout(fn,32);
const cancelFrame=typeof cancelAnimationFrame==='function'
  ? id=>cancelAnimationFrame(id) : id=>clearTimeout(id);
function position(){
  track.style.transform='translate3d('+(-offset)+'px,0,0)';
}
function stop(){
  if(frameId)cancelFrame(frameId);
  frameId=0;
  previous=null;
}
function tick(){
  frameId=0;
  if(!period||document.hidden||keyboard){stop();return}
  // El desplazamiento de lectura es independiente de las animaciones
  // decorativas del teléfono. Se conserva la fase al cambiar de emisora.
  const time=clock();
  if(previous!==null){
    const elapsed=Math.min(250,Math.max(0,time-previous));
    offset=(offset+pixelsPerSecond*elapsed/1000)%period;
    position();
  }
  previous=lastPaint=time;
  frameId=nextFrame(tick);
}
function run(){
  if(!period||document.hidden||keyboard){stop();return}
  if(!frameId)frameId=nextFrame(tick);
}
// Algunos navegadores dejan pendiente un fotograma al volver del bloqueo,
// de otra pestaña o del modo de pantalla completa. Un solo temporizador
// recupera el ciclo sin recargar titulares ni iniciar otro reproductor.
function watch(){
  watchdog=0;
  if(document.hidden)return;
  if(!keyboard&&(!period||!frameId||clock()-lastPaint>650)){
    if(!period)resize();
    if(period){
      if(frameId)cancelFrame(frameId);
      tick();
    }
  }
  watchdog=setTimeout(watch,750);
}
// El último lote del servidor puede estar en caché. Los plazos se calculan aquí
// con la hora de publicación y siguen venciendo aunque no haya conexión.
function expire(){
  clearTimeout(expiryTimer);
  if(!current)return;
  const now=Date.now(),items=JSON.parse(current);
  const due=items.some(x=>{const age=now-Date.parse(x.date);return age<0||age>=vigencia||(x.urgent&&age>=margenUrgente)});
  if(due){paint(seleccionarPanel(items,now));return}
  const next=Math.min(60000,...items.map(x=>Date.parse(x.date)+(x.urgent?margenUrgente:vigencia)-now));
  expiryTimer=setTimeout(expire,Math.max(1,next));
}
function paint(items){
  if(!items.length){
    if(!current)return;
    clearTimeout(expiryTimer);
    stop();current='';keyboard=false;period=offset=0;
    track.replaceChildren(original.cloneNode(true));resize();return;
  }
  const key=JSON.stringify(items);
  if(current===key){run();return}
  const group=document.createElement('div');
  group.className='cuba-items';
  for(const item of items){
    const a=document.createElement('a');
    a.href=item.link;
    a.target='_blank';
    a.rel='noopener noreferrer';
    a.title=item.title+' · '+item.source;
    if(item.urgent){
      const label=document.createElement('strong');
      label.textContent='Última hora';
      a.append(label);
    }
    const name=document.createElement('span');
    name.textContent=item.urgent?item.title.replace(/^(?:[¡!]*)?(?:[úu]ltima hora|urgente|(?:de )?[úu]ltimo minuto|en desarrollo)[!¡:.,\s–—-]+/i,''):item.title;
    const source=document.createElement('small');
    source.textContent=new URL(item.link).hostname==='www.elnuevodia.com'?'AP · El Nuevo Día':item.source;
    const when=document.createElement('time');
    when.dateTime=item.date;
    when.textContent=fmt.format(new Date(item.date));
    when.title='Hora de Cuba';
    a.append(name,source,when);
    group.append(a);
  }
  // Las revisiones ordinarias no reinician un ciclo largo por la primera noticia.
  // Una alerta recién llegada toma el primer puesto de inmediato.
  const nuevaAlerta=items[0]?.urgent && (!current || items[0].link!==JSON.parse(current)[0]?.link);
  stop();
  if(!current || nuevaAlerta)offset=0;
  current=key;
  keyboard=false;
  track.replaceChildren(group);
  viewport.scrollLeft=0;
  resize();expire();
}
function resize(){
  const group=track.firstElementChild;
  const width=group.getBoundingClientRect().width;
  if(!width || !viewport.clientWidth){
    period=0;stop();
    return;
  }
  if(width!==period)stop();
  period=width;
  offset%=period;
  const copies=1+Math.ceil(viewport.clientWidth/period);
  while(track.children.length<copies){
    const copy=group.cloneNode(true);
    copy.setAttribute('aria-hidden','true');
    for(const a of copy.children)a.tabIndex=-1;
    track.append(copy);
  }
  while(track.children.length>copies)track.lastElementChild.remove();
  viewport.scrollLeft=0;
  position();
  run();
}
// Solo el teclado inmoviliza el enlace que se está leyendo. Algunos
// navegadores táctiles conservan :focus-visible tras abrir una noticia.
let pointerAt=-Infinity;
function release(){
  if(!keyboard)return;
  keyboard=false;
  viewport.scrollLeft=0;
  run();
}
function pointer(){pointerAt=clock();release()}
window.addEventListener('pointerdown',pointer,{capture:true,passive:true});
window.addEventListener('touchstart',pointer,{capture:true,passive:true});
window.addEventListener('keydown',()=>{pointerAt=-Infinity},true);
viewport.addEventListener('focusin',e=>{
  if(clock()-pointerAt<1200)return;
  try{if(!e.target.matches(':focus-visible'))return}catch{}
  const a=e.target.closest('a');
  if(!a||!period)return;
  keyboard=true;
  stop();
  viewport.scrollLeft=0;
  offset=(a.getBoundingClientRect().left-track.getBoundingClientRect().left+period)%period;
  position();
});
viewport.addEventListener('focusout',release);
window.addEventListener('blur',release);
bar.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight')e.stopPropagation()});
if('ResizeObserver' in window)new ResizeObserver(resize).observe(viewport);
window.addEventListener('resize',resize);
document.addEventListener('fullscreenchange',resize);
document.fonts?.ready.then(resize);
function suspend(){
  clearTimeout(watchdog);watchdog=0;
  keyboard=false;
  stop();
}
function resume(){
  suspend();
  expire();
  if(document.hidden)return;
  lastPaint=clock();
  resize();
  watchdog=setTimeout(watch,750);
}
window.addEventListener('focus',resume);
window.addEventListener('pagehide',suspend);
resume();

// La consulta de datos es independiente del movimiento, del ratón y de los controles de radio.
async function refreshCuba(){
  clearTimeout(refreshTimer);
  if(loading || document.hidden)return;
  if(window.WnerAudioPriority?.()){refreshTimer=setTimeout(refreshCuba,15000);return}
  const now=Date.now();
  if(nextCheck>now){
    refreshTimer=setTimeout(refreshCuba,nextCheck-now);
    return;
  }
  loading=true;
  let delay=30000;
  try{
    let items=[];
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),11000);
    try{
      const response=await fetch(endpoint+'?edicion='+limitePanel,{credentials:'omit',cache:'no-store',signal:controller.signal});
      if(response.ok){
        const data=await response.json();
        if(Array.isArray(data?.items))items=seleccionarPanel(data.items,Date.now());
      }
    }catch{}finally{clearTimeout(timeout)}
    if(items.length&&!current)paint(items);
    if(WnerPrivacy.allows('news')&&(!items.length || items.filter(x=>x.source!=='AP' && x.source!=='EFE').length<limiteNoticias)){
      const feeds=await Promise.allSettled([pedirNoticias(apiUniVista),pedirNoticias(apiMundo)]);
      if(WnerPrivacy.allows('news'))items=seleccionarPanel(items.concat(feeds.flatMap(r=>r.status==='fulfilled'?r.value:[])));
    }
    if(items.length)delay=60000;
    if(items.length<limitePanel && current)items=items.concat(JSON.parse(current));
    paint(seleccionarPanel(items));
  }finally{
    loading=false;
    nextCheck=now+delay;
    if(!document.hidden)refreshTimer=setTimeout(refreshCuba,Math.max(1000,nextCheck-Date.now()));
  }
}
document.addEventListener('visibilitychange',()=>{resume();refreshCuba()});
window.addEventListener('pageshow',()=>{resume();refreshCuba()});
window.addEventListener('online',()=>{expire();nextCheck=0;refreshCuba()});
window.addEventListener('wnerprivacy',()=>{
 if(!WnerPrivacy.allows('news')){for(const c of pendingFeeds)c.abort();return}
 nextCheck=0;refreshCuba();
});
refreshCuba();

})();
