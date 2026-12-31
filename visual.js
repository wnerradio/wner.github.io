// Cada actualización de Android publica huellas y gráficos ya incluidos en la APK firmada.
const WnerVisual=(()=>{
 const origin='https://romance106-android.drenpermar.chatgpt.site/visual/';
 let applied=WNER.visualCode,waiting=0;
 function swap(img,url,fallback){
  if(!img||img.getAttribute('src')===url)return;
  img.onerror=()=>{img.onerror=null;if(fallback&&url!==fallback)img.src=fallback};
  img.src=url;
 }
 function apply(stations,data){
  if(data?.schema!==1||!Number.isSafeInteger(data.code)||data.code<=applied||
     !Array.isArray(data.channels)||data.channels.length!==WNER.channels.length)return [];
  const valid=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
  if(!data.channels.every((v,i)=>v?.number===i+1&&valid(v.cover)&&valid(v.badge)))return [];
  const changes=[];
  for(const s of Object.values(stations)){
   const ch=data.channels[s.number-1];
   if(ch.cover===s.coverHash&&ch.badge===s.badgeHash)continue;
   if(!s.originalCover)s.originalCover=s.cover;
   if(!s.originalBadge)s.originalBadge=s.badge;
   const source=WNER.channels[s.number-1];
   s.cover=ch.cover===source.coverHash?s.originalCover:origin+ch.cover+'.webp';
   s.badge=ch.badge===source.badgeHash?s.originalBadge:origin+ch.badge+'.png';
   s.coverHash=ch.cover;s.badgeHash=ch.badge;
   changes.push(s);
  }
  applied=data.code;
  return changes;
 }
 async function sync(version){
  if(waiting||version<=applied||document.hidden||window.WnerAudioPriority?.())return;
  const controller=new AbortController();
  waiting=setTimeout(()=>controller.abort(),9000);
  try{
   const r=await fetch(WNER_API+'visual',{cache:'no-store',credentials:'omit',signal:controller.signal});
   if(!r.ok||r.redirected)return;
   const data=await r.json();
   if(data?.code===version)window.dispatchEvent(new CustomEvent('wnervisual',{detail:data}));
  }catch{}finally{clearTimeout(waiting);waiting=0}
 }
 return {apply,swap,sync};
})();
