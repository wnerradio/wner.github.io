(()=>{
 const $=id=>document.getElementById(id);
 const code=114,build=21;let busy=false;
 const ua=navigator.userAgent||'',platform=navigator.platform||'';
 const mac=/Macintosh/.test(ua)||/^Mac/.test(platform);
 // iPadOS en modo de escritorio puede identificarse como un Mac táctil.
 const pad=/iPad/.test(ua+' '+platform)||mac&&
  (navigator.maxTouchPoints>0||window.matchMedia('(pointer: coarse)').matches);
 const ios=pad||/iPhone|iPod/.test(ua+' '+platform);
 const apple=ios||mac;
 const updates=$('updates');
 function showPanel(){
  if(updates.showModal)updates.showModal();else updates.setAttribute('open','');
  updates.scrollTop=0;
 }
 function openUpdates(){showPanel();check()}
 function appleControls(){
  const download=document.querySelector('.top .download');
  const footer=Array.from(document.querySelectorAll('footer a')).find(a=>a.href===download.href);
  $('releaseAction').href=location.href;$('releaseAction').target='_self';
  $('androidStatus').hidden=true;
  updates.querySelector('a.external')?.remove();
  const mode=window.matchMedia('(display-mode: standalone)');
  const installed=()=>navigator.standalone===true||mode.matches;
  const device=pad?'iPad':ios?'iPhone':'Mac';
  const installTitle=ios?'Añadir WNER a la pantalla de inicio':'Añadir WNER al Dock';
  const instructions=document.createElement('section');
  instructions.id='appleInstructions';
  const description=document.createElement('p');
  const steps=document.createElement('ol');
  const note=document.createElement('p');note.className='fine';
  const actions=ios?[
   'Toca Compartir en la barra o en el menú de Safari.',
   'Elige «Añadir a pantalla de inicio».',
   'Activa «Abrir como app web» si aparece y toca Añadir.'
  ]:[
   'En la barra de menús de Safari, elige Archivo y después «Añadir al Dock».',
   'Confirma el nombre WNER y pulsa Añadir.'
  ];
  for(const action of actions){
   const step=document.createElement('li');step.textContent=action;steps.append(step);
  }
  note.textContent=ios?'Si falta la opción, desplázate hasta «Editar acciones» en el menú Compartir.':
   'Disponible desde macOS Sonoma 14. En versiones anteriores puedes guardar WNER en Favoritos.';
  const done=document.createElement('button');
  done.type='button';done.className='primary';done.textContent='Entendido';
  done.onclick=()=>{if(updates.close)updates.close();else updates.removeAttribute('open')};
  instructions.append(description,steps,note,done);
  $('webStatus').before(instructions);
  const button=document.createElement('button');
  button.type='button';button.className='download';button.id='appleInstall';
  const icon=download.querySelector('svg').cloneNode(true);
  icon.setAttribute('aria-hidden','true');icon.querySelector('use').setAttribute('href','#share');
  const long=document.createElement('span'),short=document.createElement('span');
  long.className='long';short.className='short';
  button.append(icon,long,short);download.replaceWith(button);
  const bottom=document.createElement('button');bottom.type='button';
  if(footer)footer.replaceWith(bottom);
  function render(){
   const standalone=installed();
   button.title=standalone?'WNER en tu '+device:installTitle;
   button.setAttribute('aria-label',button.title);
   long.textContent=standalone?'Mi WNER':'Añadir WNER';
   short.textContent=standalone?'WNER':ios?'Inicio':'Dock';
   bottom.textContent=button.title;
   steps.hidden=note.hidden=standalone;
   description.textContent=standalone?'Ya estás usando WNER como aplicación web en tu '+device+'.':
    'Abre esta página en Safari desde tu '+device+'.';
   if(!instructions.hidden)$('updatesTitle').textContent=button.title;
  }
  for(const trigger of [button,bottom]){
   trigger.setAttribute('aria-haspopup','dialog');
   trigger.setAttribute('aria-controls','updates');
   trigger.onclick=()=>{
    instructions.hidden=false;$('webStatus').hidden=$('refreshBuild').hidden=true;
    render();showPanel();
   };
  }
  instructions.hidden=true;
  render();mode.addEventListener?.('change',render);
  window.addEventListener('pageshow',render);
  $('checkRelease').onclick=()=>{
   instructions.hidden=true;$('webStatus').hidden=$('refreshBuild').hidden=false;
   $('updatesTitle').textContent='Actualizaciones';openUpdates();
  };
  if(ios){
   // Algunos navegadores iOS aceptan la escritura pero no cambian el volumen.
   const gain=$('gain'),mute=$('muteBtn');
   try{
    const probe=document.createElement('audio');
    probe.volume=.5;if(probe.volume!==.5)gain.hidden=true;
   }catch{gain.hidden=true}
   const tip=document.createElement('span');
   tip.id='appleVolumeTip';tip.hidden=true;
   tip.textContent='Ajusta el volumen con los botones de tu '+device+'.';
   mute.after(tip);mute.setAttribute('aria-describedby',tip.id);mute.title=tip.textContent;
  }
 }
 function alertFor(kind,v){
  const key='wner.release.'+kind+v;
  try{if(WnerPrivacy.get(key))return}catch{}
  $('releaseText').textContent=kind==='web'?'Hay una nueva versión de la web.':'WNER para Android · Compilación '+v+' disponible';
  const link=$('releaseAction');
  if(kind==='web'){link.textContent='Recargar';link.href=location.href;link.target='_self';link.onclick=e=>{e.preventDefault();location.reload()}}
  $('hideRelease').onclick=()=>{try{WnerPrivacy.set(key,'1')}catch{}$('update').hidden=true};
  $('update').hidden=false;
 }
 async function check(){
  if(busy||document.hidden)return;
  busy=true;$('refreshBuild').disabled=true;
  $('webStatus').textContent='Comprobando la versión web…';
  if(!apple)$('androidStatus').textContent='Consultando la app de Android…';
  let web,apk;
  const urls=['./release.json'];
  urls.push(WNER_API+'version');
  await Promise.all(urls.map(async url=>{
   const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),12000);
   try{const r=await fetch(url,{signal:ac.signal,cache:'no-store'});if(!r.ok)return;const d=await r.json();if(url==='./release.json')web=d.build;else apk=d.code}catch{}finally{clearTimeout(timer)}
  }));
  $('webStatus').textContent=web===build?'La web está al día.':web>build?'Hay una nueva versión web. Recarga cuando termines de escuchar.':'No se pudo comprobar la versión web.';
  if(!apple)$('androidStatus').textContent=Number.isSafeInteger(apk)?'Última compilación de Android publicada por WNER · '+apk:'No se pudo comprobar la versión de Android.';
  if(apk>code)WnerVisual.sync(apk);
  if(web>build)alertFor('web',web);else if(!apple&&apk>code)alertFor('android',apk);
  busy=false;$('refreshBuild').disabled=false;
 }
 $('checkRelease').onclick=openUpdates;
 if(apple)appleControls();
 $('refreshBuild').onclick=check;
 setInterval(check,WNER.refreshMs);window.addEventListener('online',check);check()
})();
