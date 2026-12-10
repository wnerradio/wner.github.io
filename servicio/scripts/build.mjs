import {readFile,mkdir,writeFile} from 'node:fs/promises';
await import('./seo.mjs');
const page=await readFile('generated/index-preview.html','utf8');
const social=(await readFile('worker/assets/wner-social.jpg')).toString('base64');
const logic=(await readFile('worker/logic.mjs','utf8')).replace(/export \{ api, parseTrack, lookup, trackFor, STATIONS \};\s*$/,'');
await mkdir('dist/server',{recursive:true});
await writeFile('dist/server/index.js',logic+'\nconst PAGE='+JSON.stringify(page)+';\nconst SOCIAL='+JSON.stringify(social)+';\n'+`export default {fetch(request,env,ctx){
  const path=new URL(request.url).pathname;
  if(path==='/api/now-playing')return api(request,ctx);
  if(path==='/wner-social.jpg'&&(request.method==='GET'||request.method==='HEAD'))return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(SOCIAL),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=3600'}});
  if(path==='/'&&(request.method==='GET'||request.method==='HEAD'))return new Response(request.method==='HEAD'?null:PAGE,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache','X-Robots-Tag':'noindex, follow','X-Content-Type-Options':'nosniff'}});
  return new Response('No encontrado',{status:404});
}};\n`);
