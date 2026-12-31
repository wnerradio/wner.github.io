(()=>{
 const $=id=>document.getElementById(id);
 const code=99,build=3;let busy=false;
 function alertFor(kind,v){
  const key='wner.release.'+kind+v;
  try{if(localStorage.getItem(key))return}catch{}
  $('releaseText').textContent=kind==='web'?'Hay una nueva versión de la web.':'WNER para Android · Compilación '+v+' disponible';
  const link=$('releaseAction');
  if(kind==='web'){link.textContent='Recargar';link.href=location.href;link.target='_self';link.onclick=e=>{e.preventDefault();location.reload()}}
  $('hideRelease').onclick=()=>{try{localStorage.setItem(key,'1')}catch{}$('update').hidden=true};
  $('update').hidden=false;
 }
 async function check(){
  if(busy||document.hidden)return;
  busy=true;$('refreshBuild').disabled=true;
  $('webStatus').textContent='Comprobando la versión web…';$('androidStatus').textContent='Consultando la app de Android…';
  let web,apk;
  await Promise.all([WNER_API+'version','./release.json'].map(async(url,i)=>{
   const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),12000);
   try{const r=await fetch(url,{signal:ac.signal,cache:'no-store'});if(!r.ok)return;const d=await r.json();if(i)web=d.build;else apk=d.code}catch{}finally{clearTimeout(timer)}
  }));
  $('webStatus').textContent=web===build?'La web está al día.':web>build?'Hay una nueva versión web. Recarga cuando termines de escuchar.':'No se pudo comprobar la versión web.';
  $('androidStatus').textContent=Number.isSafeInteger(apk)?'Última compilación de Android publicada por WNER · '+apk:'No se pudo comprobar la versión de Android.';
  if(web>build)alertFor('web',web);else if(apk>code)alertFor('android',apk);
  busy=false;$('refreshBuild').disabled=false;
 }
 $('checkRelease').onclick=()=>{const d=$('updates');if(d.showModal)d.showModal();else d.setAttribute('open','');check()};
 $('refreshBuild').onclick=check;
 setInterval(check,WNER.refreshMs);window.addEventListener('online',check);check()
})();
