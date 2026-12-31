;(() => {
  'use strict';
  // CoverPalette y ArtworkBackdrop de WNER Android. Los carteles ya traen
  // sus tres colores. Solo se muestrean las carátulas que cambian al escuchar.
  const SIDE = 32, N = 36, W = 96, H = 192;
  const f = Math.fround;
  const red = c => c >> 16 & 255, green = c => c >> 8 & 255, blue = c => c & 255;
  const rgb = (r,g,b) => r << 16 | g << 8 | b;
  const css = (c,a=255) => 'rgba('+red(c)+','+green(c)+','+blue(c)+','+(a/255)+')';
  function blend(a,b,t) {
    const channel = get => Math.round(f(get(a)+f(f(t)*(get(b)-get(a)))));
    return rgb(channel(red),channel(green),channel(blue));
  }
  function tone(color,gain,limit) {
    const y = f(f(f(f(.213)*red(color))+f(f(.715)*green(color)))+f(f(.072)*blue(color)));
    return blend(0,color,Math.min(f(gain),f(limit/Math.max(1,y))));
  }

  function albumColors(pixels,station) {
    const bins = () => new Int32Array(N);
    const weight=bins(), rs=bins(), gs=bins(), bs=bins(), hits=bins();
    let count=0, coloured=0, light=0;
    for (let i=0; i<pixels.length; i+=4) {
      const alpha=pixels[i+3];
      if (alpha<160) continue;
      const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
      const max=Math.max(r,g,b), min=Math.min(r,g,b), d=max-min;
      ++count;
      light+=(54*r+183*g+19*b)>>8;
      if (d<14 || max<25 || d*8<max) continue;
      const hue=max===r ? f((g-b)/d) : max===g ? f(2+f((b-r)/d)) : f(4+f((r-g)/d));
      const bin=(Math.round(f(hue*(N/6)))+N)%N;
      const w=Math.floor((Math.min(d,190)+20)*Math.min(max,128)*alpha/(128*255));
      ++coloured;
      hits[bin]++;
      weight[bin]+=w; rs[bin]+=w*r; gs[bin]+=w*g; bs[bin]+=w*b;
    }
    if (!count) return [station[0],station[1],blend(station[0],0,.36)];
    if (coloured*100<count) {
      const v=58+Math.floor(light/count/4), primary=rgb(v,v,v);
      return [primary,rgb(v+56,v+56,v+56),blend(primary,station[0],.16)];
    }
    const sum = (values,i) => 2*values[i]+values[(i+1)%N]+values[(i+N-1)%N];
    const score = i => sum(weight,i);
    const distance = (i,j) => Math.min(Math.abs(i-j),N-Math.abs(i-j));
    let main=0;
    for (let i=1;i<N;i++) if (score(i)>score(main)) main=i;
    function accent(other) {
      let best=-1, high=0;
      for (let i=0;i<N;i++) {
        const gap=Math.min(distance(i,main),other<0 ? N : distance(i,other));
        if (gap<3 || !hits[i]) continue;
        const votes=hits[i]+hits[(i+1)%N]+hits[(i+N-1)%N];
        if (votes*200<count || score(i)*32<score(main)) continue;
        const value=score(i)*Math.min(gap,6);
        if (value>high) { high=value; best=i; }
      }
      return best;
    }
    function shade(i) {
      const r=sum(rs,i), g=sum(gs,i), b=sum(bs,i);
      const min=Math.min(r,g,b), max=Math.max(r,g,b);
      if (!score(i) || max===min) return station[0];
      const top=Math.min(218,132+Math.floor(Math.floor(max/score(i))*3/8));
      const low=Math.max(4,Math.floor(min*top*2/(max*3)));
      const stretch = n => low+Math.floor((n-min)*(top-low)/(max-min));
      return rgb(stretch(r),stretch(g),stretch(b));
    }
    const alt=accent(-1), third=alt<0 ? -1 : accent(alt), primary=shade(main);
    return [primary,alt>=0 ? shade(alt) : blend(primary,0xdadada,.27),
      third>=0 ? shade(third) : blend(primary,0,.36)];
  }

  function canvas(w=W,h=H) {
    const layer=document.createElement('canvas');
    layer.width=w; layer.height=h;
    return layer;
  }
  function texture(colors) {
    const layer=canvas(), ctx=layer.getContext('2d');
    const [a,b,d]=colors;
    const base=ctx.createLinearGradient(0,0,0,H);
    for (const [offset,gain,cap] of [[0,.60,72],[.19,.79,99],[.43,.82,96],
        [.64,.60,69],[.84,.48,58],[1,.44,52]]) {
      base.addColorStop(offset,css(tone(a,gain,cap)));
    }
    ctx.fillStyle=base;
    ctx.fillRect(0,0,W,H);
    function pool(color,x,y,radius,opacity) {
      const grad=ctx.createRadialGradient(W*x,H*y,0,W*x,H*y,W*radius);
      grad.addColorStop(0,css(color,opacity));
      grad.addColorStop(1,css(color,0));
      ctx.fillStyle=grad;
      ctx.fillRect(0,0,W,H);
    }
    pool(tone(b,.86,108),.98,.22,.77,206);
    pool(tone(a,.95,112),.01,.43,.76,225);
    pool(tone(d,.66,68),.98,.62,.60,157);
    pool(tone(a,.72,72),.05,.83,.72,194);
    pool(tone(b,.58,60),1,.96,.55,110);
    return layer;
  }

  function artwork(image,station) {
    const sample=canvas(SIDE,SIDE);
    const ctx=sample.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingEnabled=false;
    // Sin interpolación, se toma el píxel central de cada celda de la cuadrícula.
    ctx.drawImage(image,0,0,SIDE,SIDE);
    let data;
    try {
      data=ctx.getImageData(0,0,SIDE,SIDE).data;
    } catch (e) {
      if (e.name!=='SecurityError') throw e;
      // Sin CORS podemos dibujar la misma imagen ya cargada, pero no leerla.
      // Solo un velo de color muy difuso, sin copiar URLs ni hacer peticiones.
      const layer=texture(station), target=layer.getContext('2d');
      const wash=canvas(4,4);
      wash.getContext('2d').drawImage(sample,0,0,4,4);
      target.globalAlpha=.30;
      target.drawImage(wash,0,0,W,H);
      target.globalAlpha=.41;
      target.fillStyle='#000';
      target.fillRect(0,0,W,H);
      return layer;
    }
    return texture(albumColors(data,station));
  }

  let previous=null, current=null, lastKey='';
  function visibleMix() {
    if (!previous) return current;
    // Una sintonización rápida arranca en el color que se ve ahora.
    const opacity=Number(getComputedStyle(current).opacity);
    if (opacity>=1) return current;
    if (opacity<=0) return previous;
    const mix=canvas(), ctx=mix.getContext('2d');
    ctx.drawImage(previous,0,0);
    ctx.globalAlpha=opacity;
    ctx.drawImage(current,0,0);
    return mix;
  }
  function show(station,image=null) {
    const root=document.querySelector('.landscape');
    if (!root || !Array.isArray(station) || station.length!==3) return;
    if (!image?.complete || !image.naturalWidth || !image.naturalHeight) image=null;
    const key=station.join(',')+'|'+(image ? image.currentSrc||image.src : '');
    if (key===lastKey && current?.parentNode===root) return;
    try {
      const layer=image ? artwork(image,station) : texture(station);
      const animate=current && !document.hidden && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const from=animate ? visibleMix() : null;
      if (from) {
        from.className='';
        layer.className='wn-palette-start';
        root.replaceChildren(from,layer);
        // Fijar el primer estado para que el navegador aplique la transición CSS.
        void layer.offsetWidth;
        layer.className='wn-palette-fade';
      } else {
        root.replaceChildren(layer);
      }
      previous=from;
      current=layer;
      lastKey=key;
    } catch {
      // Un lienzo no disponible no afecta al reproductor ni deja el álbum anterior.
      root.replaceChildren();
      root.style.backgroundColor=css(tone(station[0],.60,69));
      previous=current=null;
      lastKey='';
    }
  }
  window.WnerPalette={show};
})();
