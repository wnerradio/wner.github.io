import {readFile,mkdir,writeFile} from 'node:fs/promises';
const page=await readFile('worker/page.html','utf8');
const prod='https://wnerradio.github.io/wner.github.io/';
const preview='https://wner-radio-nocturna.drenpermar.chatgpt.site/';
const title='WNER Radio de Cuba en directo | Romance106 y NeonRadio XL';
const desc='Escucha Romance106 y NeonRadio XL en WNER Radio Online: música romántica y variada para Cuba, Miami y el mundo, con Radio María de la Caridad como emisora colaboradora.';
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function seo(input,live){
  const url=live?prod:preview;
  const social=new URL('wner-social.jpg',url).href;
  const socialTitle=live?title:'Vista previa · '+title;
  const meta=(key,value,attr='property')=>`<meta ${attr}="${key}" content="${esc(value)}">`;
  const graph={
    '@context':'https://schema.org','@graph':[
      {'@type':'Organization','@id':url+'#wner',name:'WNER Radio Online',url},
      {'@type':'WebSite','@id':url+'#website',url,name:'WNER Radio Online',inLanguage:'es',publisher:{'@id':url+'#wner'}},
      {'@type':'RadioBroadcastService','@id':url+'#romance',name:'Romance106',url:url+'#romance',broadcaster:{'@id':url+'#wner'},description:'Emisora en línea de música romántica.'},
      {'@type':'RadioBroadcastService','@id':url+'#neon',name:'NeonRadio XL',url:url+'#neon',broadcaster:{'@id':url+'#wner'},description:'Emisora en línea de música variada.'},
      {'@type':'RadioBroadcastService','@id':url+'#caridad',name:'Radio María de la Caridad',url:url+'#caridad',sameAs:'https://www.atom.bio/radiomariadelacaridad',description:'Emisora católica cubana colaboradora de WNER Radio Online.'}
    ]
  };
  const tags=[
    `<title>${esc(socialTitle)}</title>`,
    meta('description',desc,'name'),
    meta('robots',live?'index, follow, max-image-preview:large':'noindex, follow','name'),
    ...(live?[`<link rel="canonical" href="${url}">`]:[]),
    meta('og:type','website'),meta('og:site_name','WNER Radio Online'),
    meta('og:locale','es_ES'),meta('og:title',socialTitle),meta('og:description',desc),meta('og:url',url),
    meta('og:image',social),meta('og:image:secure_url',social),meta('og:image:type','image/jpeg'),
    meta('og:image:width','1200'),meta('og:image:height','630'),
    meta('og:image:alt','WNER Radio Online con la bandera de Cuba, el mapa de la isla y los nombres de las emisoras'),
    meta('twitter:card','summary_large_image','name'),meta('twitter:title',socialTitle,'name'),
    meta('twitter:description',desc,'name'),meta('twitter:image',social,'name'),
    ...(live?[`<script type="application/ld+json">${JSON.stringify(graph).replaceAll('<','\\u003c')}</script>`]:[])
  ];
  return input.replace(/^\s*<meta name="(?:keywords|description|robots)"[^>]*>\r?$/gm,'')
    .replace(/<title>[^<]*<\/title>/,()=>tags.join('\n    '))
    .replace(/        <div class="seo-text">[^]*?<\/div>|    <div class="seo-text">[^]*?<\/div>/,'');
}
await mkdir('generated',{recursive:true});
await writeFile('generated/index-preview.html',seo(page,false));
await writeFile('generated/index.html',seo(page,true));
await writeFile('generated/sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${prod}</loc></url></urlset>\n`);
