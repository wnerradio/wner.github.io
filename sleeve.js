// Portada del reproductor. Los tiempos se exportan de CoverTurn de la aplicación.
function WnerSleeve(button,picture,badge){
 const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 let station=null,art=null,status='',timer=0,frame=0,epoch=0,logoSince=0;
 let album=false,container=null,loaded=null,lastTrack='',trackArt='',canCycle=false;
 const clear=()=>{
  epoch++;clearTimeout(timer);cancelAnimationFrame(frame);
  button.classList.remove('turning');
  button.style.removeProperty('transform');button.style.removeProperty('--shade');
 };
 function identity(){
  return station.number+'|'+station.cover+'|'+station.badge;
 }
 function face(isAlbum){
  album=!!(isAlbum&&art&&loaded);
  const src=album?art.src:station.cover;
  button.dataset.face=album?'album':'station';
  picture.alt=album?art.kind==='album'?'Portada de '+(art.album||station.song?.title||station.full):'Foto de '+(station.song?.artist||station.full):station.full;
  if(picture.getAttribute('src')!==src)picture.src=src;
  badge.hidden=!album;
  if(album&&badge.getAttribute('src')!==station.badge)WnerVisual.swap(badge,station.badge,station.originalBadge);
 }
 function dwell(){
  if(!canCycle||!loaded)return;
  timer=setTimeout(()=>turn(!album),album?WNER.albumMs:WNER.stationMs);
 }
 function turn(toAlbum){
  const revision=epoch;
  if(!loaded||document.hidden){face(true);return}
  if(toAlbum)WnerPalette.show(station.palette,loaded);
  if(motion.matches){face(toAlbum);dwell();return}
  let start=0,changed=false;
  const depth=10*Math.max(1,button.offsetWidth);
  button.classList.add('turning');
  const step=now=>{
   if(revision!==epoch)return;
   if(!start)start=now;
   const p=Math.min(1,(now-start)/WNER.turnMs);
   if(p>=.5&&!changed){
    changed=true;face(toAlbum);
   }
   if(p>=1){
    button.classList.remove('turning');button.style.removeProperty('transform');
    button.style.removeProperty('--shade');dwell();return;
   }
   const d=Math.sin(Math.PI*p);
   const y=(p<.5?0:180)-90*(1-Math.cos(Math.PI*p));
   button.style.transform='perspective('+depth+'px) translate('+(-2.6*Math.sin(2*Math.PI*p))+'%,'+(-1.4*d)+'%) rotateX('+(3.2*d)+'deg) rotateY('+y+'deg) scale('+(1-.095*d)+')';
   button.style.setProperty('--shade',String(50*d*d/255));
   frame=requestAnimationFrame(step);
  };
  frame=requestAnimationFrame(step);
 }
 function show(force=false){
  clear();
  canCycle=status==='live'&&!document.hidden;
  if(!loaded){face(false);WnerPalette.show(station.palette,null);return}
  if(status==='loading'&&!album){face(false);return}
  if(!force&&!album&&!motion.matches&&!document.hidden&&['live','idle'].includes(status)){
   timer=setTimeout(()=>turn(true),Math.max(0,logoSince+WNER.tuneMs-performance.now()));
  }else{
   face(true);WnerPalette.show(station.palette,loaded);dwell();
  }
 }
 function render(s,state){
  const fresh=!station||container!==s.number+'|'+s.cover+'|'+s.badge;
  const song=s.signature||'',url=s.art?.src||'';
  const trackChanged=lastTrack!==song||url!==trackArt;
  const stateChanged=state!==status;
  station=s;status=state;art=s.art;
  if(!fresh&&!trackChanged&&!stateChanged)return;
  lastTrack=song;trackArt=url;container=identity();
  if(fresh||trackChanged){
   if(fresh)logoSince=performance.now();
   loaded=null;show();
   if(!art)return;
   const image=new Image(),key=container;
   image.referrerPolicy='no-referrer';image.decoding='async';
   image.onload=()=>{
    if(station!==s||container!==key||trackArt!==url||!art||!WnerPrivacy.allows('art'))return;
    loaded=image;show();
   };
   image.onerror=()=>{
    if(station!==s||container!==key||trackArt!==url||!art||!WnerPrivacy.allows('art'))return;
    if(image.hasAttribute('crossorigin')){
     image.removeAttribute('crossorigin');image.src=url;return;
    }
    loaded=null;show();
   };
   const host=new URL(url,location.href).hostname;
   if(host==='1ylqfxg.cserverhost.cloud'||host.endsWith('.mzstatic.com')||host===location.hostname)
    image.crossOrigin='anonymous';
   image.src=url;
  }else if(stateChanged){
   show(state==='paused'||state==='buffering'||state==='error'||state==='retry'||album);
  }
 }
 picture.addEventListener('error',()=>{
  if(!station)return;
  const src=picture.getAttribute('src');
  if(album&&src===trackArt){loaded=null;show()}
  else if(src===station.cover&&station.originalCover&&src!==station.originalCover)picture.src=station.originalCover;
  else if(station.logo&&src!==station.logo&&station.logo!==station.cover)picture.src=station.logo;
 });
 function resume(){if(station)show(true)}
 document.addEventListener('visibilitychange',resume);
 if(motion.addEventListener)motion.addEventListener('change',resume);
 else motion.addListener?.(resume);
 return {render};
}
