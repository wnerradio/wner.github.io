'use strict';
// Las noticias y las dos líneas de la canción comparten el control de movimiento.
// El audio, el foco y el reloj de votación son independientes de la animación.
const WnerMotion=(()=>{
 const pref=window.matchMedia('(prefers-reduced-motion: reduce)');
 const control=document.getElementById('newsMotion');
 const labels=['track','artist'].map(id=>({el:document.getElementById(id)}));
 let active=!pref.matches,frame=0,measure=0;
 function stop(){
  if(frame)cancelAnimationFrame(frame);
  frame=0;
 }
 function tick(now){
  frame=0;
  if(!active||document.hidden)return;
  let moving=false;
  for(const row of labels){
   if(!row.distance)continue;
   moving=true;
   // Breve tiempo de lectura al principio de cada vuelta.
   const elapsed=Math.max(0,now-row.start)%(1350+1000*row.distance/32);
   // Un nombre corto permanece completamente visible durante el recorrido.
   const x=row.span?row.x+row.span*(1+Math.cos(Math.max(0,now-row.start-850)*Math.PI/3100))/2:
    -Math.max(0,elapsed-1350)*.032;
   row.band.style.transform='translate3d('+x+'px,0,0)';
  }
  if(moving)frame=requestAnimationFrame(tick);
 }
 function layout(){
  measure=0;
  const now=performance.now();
  for(const row of labels){
   const {el,band}=row;
   if(!band)continue;
   const width=el.clientWidth;
   if(!active||!width||!row.value||document.hidden){
    row.distance=0;band.style.transform='none';row.echo.hidden=true;
    continue;
   }
   const size=row.text.getBoundingClientRect().width;
   const distance=Math.ceil(Math.max(size,width))+Math.min(42,Math.round(width*.17));
   const room=Math.floor(width-size),span=room>=22?Math.min(room,62):0;
   const x=span&&window.innerWidth<1051?Math.floor((room-span)/2):0;
   if(row.distance!==distance||span!==row.span||x!==row.x){
    row.span=span;row.x=x;
    row.start=now;row.distance=distance;
    band.style.transform='translate3d(0,0,0)';
    row.echo.style.left=distance+'px';
   }
   row.echo.hidden=!!span;
  }
  if(!frame&&active&&!document.hidden&&labels.some(r=>r.distance))frame=requestAnimationFrame(tick);
 }
 function schedule(){
  if(!measure)measure=requestAnimationFrame(layout);
 }
 function song(title,artist){
  for(const [i,row] of labels.entries()){
   const value=(i?artist:title)||'';
   if(row.value===value)continue;
   row.value=value;row.distance=0;row.el.hidden=!value;
   row.band=document.createElement('span');row.band.className='songBand';
   row.text=document.createElement('span');row.text.textContent=value;
   row.echo=document.createElement('span');row.echo.className='songEcho';
   row.echo.setAttribute('aria-hidden','true');row.echo.dataset.copy=value;row.echo.hidden=true;
   row.band.append(row.text,row.echo);
   row.el.replaceChildren(row.band);
  }
  schedule();
 }
 function choose(value){
  active=value;
  control.title=(active?'Pausar':'Mover')+' titulares, título y artista';
  control.setAttribute('aria-label',control.title);
  control.querySelector('use').setAttribute('href',active?'#pause':'#play');
  if(!active)stop();
  layout();window.dispatchEvent(new Event('wnermotion'));
 }
 control.onclick=()=>choose(!active);
 const follow=()=>choose(!pref.matches);
 if(pref.addEventListener)pref.addEventListener('change',follow);else pref.addListener?.(follow);
 if(window.ResizeObserver){
  const observer=new ResizeObserver(schedule);
  for(const row of labels)observer.observe(row.el);
 }
 window.addEventListener('resize',schedule);
 document.fonts?.ready.then(schedule);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else schedule()});
 window.addEventListener('pageshow',schedule);
 choose(active);
 return {enabled:()=>active,song};
})();
