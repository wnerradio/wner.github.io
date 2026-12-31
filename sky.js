(() => {
  'use strict';
  const header = document.querySelector('header#directo');
  if (!header || header.querySelector('.wn-sky')) return;
  const sky = document.createElement('div');
  sky.className = 'wn-sky';
  sky.setAttribute('aria-hidden', 'true');
  sky.innerHTML = '<div class="wn-dusk"></div><div class="wn-stars"></div><div class="wn-glow"></div>' +
    '<canvas class="wn-orb" width="100" height="100" hidden></canvas>' +
    '<div class="wn-cloud" hidden></div><div class="wn-cloud wn-near" hidden></div>' +
    '<div class="wn-mist"></div><canvas class="wn-rain" hidden></canvas><div class="wn-flash" hidden></div>';
  header.prepend(sky);
  const el = name => sky.querySelector('.wn-' + name);
  const style = (name, value) => sky.style.setProperty('--sky-' + name, String(value));
  const orb = el('orb'), rain = el('rain');
  const rad = Math.PI / 180;
  const sin = x => Math.sin(x * rad), cos = x => Math.cos(x * rad);
  const clamp = (x, lo=0, hi=1) => Math.min(hi, Math.max(lo,x));
  const wrap = x => x - Math.floor((x+180)/360)*360;
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

  // Versión web del cálculo de SkyOrbit de WNER. El rumbo avanza de este a oeste.
  function orbit(lat, lon, utc, offsetSeconds) {
    const d = utc / 86400000 - 10957.5, e = 23.43929 - .0000003563*d;
    const st = wrap(280.46061837+360.98564736629*d+lon);
    const zenith = [cos(lat)*cos(st),cos(lat)*sin(st),sin(lat)];
    function direction(l,b,p=0) {
      const v = [cos(b)*cos(l),cos(b)*sin(l)*cos(e)-sin(b)*sin(e),
        cos(b)*sin(l)*sin(e)+sin(b)*cos(e)].map((q,i) => q-p*zenith[i]);
      const len = Math.hypot(...v);
      return v.map(q => q/len);
    }
    function position(v,solar=false) {
      const hour = wrap(st - Math.atan2(v[1],v[0])/rad);
      const n = (sin(-.833)-sin(lat)*v[2])/Math.max(1e-12,cos(lat)*Math.hypot(v[0],v[1]));
      const half = Math.max(.001, Math.acos(clamp(n,-1,1))/rad);
      let x = n <= -1 ? .5+.46*sin(hour) : clamp(.5+.5*hour/half);
      // Como en la app, las 13 h marcan el centro visual si cae dentro del día.
      if (solar && n > -1) {
        const hours = (utc/1000+offsetSeconds)%86400/3600;
        const centre = .5+.5*wrap(hour-15*(hours-13))/half;
        if (centre>.08 && centre<.92) x=x*(1-centre)/(centre*(1-x)+x*(1-centre));
      }
      return {x,alt:Math.asin(clamp(dot(v,zenith),-1,1))/rad};
    }
    const g=357.529+.98560028*d;
    const sun = direction(280.459+.98564736*d+1.915*sin(g)+.020*sin(2*g),0);
    const l=218.3164477+13.17639648*d, f=93.272095+13.22935024*d;
    const m=134.9633964+13.06499295*d, a=297.850192+12.19074912*d;
    const ml=l+6.289*sin(m)+1.274*sin(2*a-m)+.658*sin(2*a)+.214*sin(2*m)-.186*sin(g)
        -.114*sin(2*f)+.059*sin(2*a-2*m)+.057*sin(2*a-g-m)+.053*sin(2*a+m)
        +.046*sin(2*a-g)+.041*sin(g-m)-.035*sin(a)-.031*sin(g+m)-.015*sin(2*f-2*a)+.011*sin(2*a-4*m);
    const mb=5.128*sin(f)+.280*sin(m+f)+.277*sin(m-f)+.173*sin(2*a-f)
        +.055*sin(2*a-m+f)+.046*sin(2*a-m-f)+.033*sin(2*a+f)+.017*sin(2*m+f);
    const dist=385001-20905*cos(m)-3699*cos(2*a-m)-2956*cos(2*a)-570*cos(2*m);
    const moon = direction(ml,mb,6378.14/dist);
    const ratio = dist/(149597870*(1-.01671*cos(g))), sep=clamp(dot(sun,direction(ml,mb)),-1,1);
    const light=clamp(.5+.5*(ratio-sep)/Math.sqrt(1+ratio*ratio-2*ratio*sep));
    const tilt=Math.atan2(dot(sun,moon)*dot(moon,zenith)-dot(sun,zenith),dot(sun,cross(moon,zenith)));
    return {sun:position(sun,true),moon:position(moon),light,tilt};
  }
  function moonFace(light, tilt) {
    const g = orb.getContext('2d');
    if (!g) return;
    g.clearRect(0,0,100,100);
    g.save();
    g.translate(50,50);
    g.rotate(tilt);
    g.beginPath();
    g.arc(0,0,49,0,Math.PI*2);
    g.fillStyle='#384567';
    g.fill();
    g.beginPath();
    g.arc(0,0,49,-Math.PI/2,Math.PI/2);
    // El terminador es la proyección de un semicírculo sobre el disco lunar.
    for(let i=0;i<=60;i++) {
      const t = Math.PI*i/60;
      g.lineTo(49*(1-2*light)*Math.sin(t),49*Math.cos(t));
    }
    g.closePath();
    const color = g.createRadialGradient(14,-18,4,0,0,50);
    color.addColorStop(0,'#fffcec'); color.addColorStop(1,'#e1e9ff');
    g.fillStyle=color;
    g.fill();
    g.restore();
  }

  // Si queda hueco entre el menú y el tiempo, el disco lo recorre sin tapar controles.
  function place(x) {
    const bounds = sky.getBoundingClientRect();
    const menu = header.querySelector('nav')?.getBoundingClientRect();
    const left = menu?.width ? menu.right : header.querySelector('.brand')?.getBoundingClientRect().right;
    const right = header.querySelector('.tools')?.getBoundingClientRect().left;
    const gap = right-left, narrow = !(gap >= 66);
    const diameter = narrow ? Math.min(15, bounds.height*.23) : Math.min(32, bounds.height*.42);
    const start = narrow ? bounds.width*.06 : left-bounds.left+24;
    const span = narrow ? bounds.width*.88 : gap-48;
    style('x',start+x*span+'px');
    style('y',narrow ? diameter/2+1+'px' : (65-29*Math.sin(Math.PI*x))+'%');
    style('gap',narrow ? '18px' : Math.min(92,gap*.38)+'px');
    style('d',diameter+'px');
  }
  let pattern = '';
  function precipitation(snow, heavy) {
    const width = Math.ceil(sky.clientWidth), height = Math.ceil(sky.clientHeight)+96;
    const key = [width,height,snow,heavy].join(':');
    if (pattern === key || !width) return;
    pattern = key;
    rain.width=width; rain.height=height;
    const g=rain.getContext('2d');
    if(!g) return;
    g.strokeStyle='#c2ddff'; g.fillStyle='#fff';
    for (let i=0;i<width/(heavy?8:17);i++) {
      const x=Math.random()*width, y=Math.random()*96, r=Math.random();
      g.globalAlpha=.13+r*.32;
      for(let j=y-96;j<height;j+=96) {
        g.beginPath();
        if (snow) { g.arc(x,j,.65+1.1*r,0,Math.PI*2); g.fill(); }
        else { g.moveTo(x,j); g.lineTo(x-1-2*r,j+4+7*r); g.stroke(); }
      }
    }
  }

  let data={}, timer, visible=true;
  function paint() {
    clearTimeout(timer);
    const paused = document.hidden || !visible;
    sky.dataset.paused = paused?'1':'0';
    if (paused) return;
    const {lat,lon,code,cloud,day,sunrise,sunset} = data;
    const now = new Date(), utc = now.getTime(), hour=now.getHours()+now.getMinutes()/60;
    const stars = Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat)<=90 && Math.abs(lon)<=180
      ? orbit(lat,lon,utc,data.offsetSeconds ?? -now.getTimezoneOffset()*60) : null;
    const hasTimes = Number.isFinite(sunrise) && Number.isFinite(sunset) && sunset>sunrise &&
      utc/1000>sunrise-43200 && utc/1000<sunset+43200;
    const isDay = hasTimes ? utc/1000>=sunrise && utc/1000<sunset :
      stars ? stars.sun.alt>=-.833 : day!=null ? !!day : hour>=7 && hour<19;
    const solar = stars?.sun.x ?? (hasTimes ? clamp((utc/1000-sunrise)/(sunset-sunrise)) : clamp((hour-7)/12));
    const showMoon = !isDay && stars && stars.moon.alt>=-.833 && stars.light>=.005;
    const x = isDay ? solar : showMoon ? stars.moon.x : .54;
    const twilight = stars ? clamp(1-Math.abs(stars.sun.alt-1)/10) :
        clamp(1-Math.min(Math.abs(hour-7),Math.abs(hour-19))/1.4);
    const storm=[95,96,99].includes(code), fog=code===45 || code===48;
    const snow=(code>=71 && code<=77) || code===85 || code===86;
    const wet=storm || snow || (code>=51 && code<=67) || (code>=80 && code<=82);
    // La señal de cielo despejado y una medición de 0 % anulan las nubes.
    const measured = Number.isFinite(cloud) && cloud >= 0 && cloud <= 100;
    const cover = code === 0 || (measured && cloud === 0) ? 0 : measured ? cloud/100 :
      code===1 ? .2 : code===2 ? .55 : code===3 || wet ? 1 : 0;
    const density = cover === 0 ? 0 : Math.max(cover,wet ? .66 : 0);
    // El desplazamiento recorre una tesela exacta. La segunda capa pasa más cerca.
    const wind = Number.isFinite(data.wind) ? clamp(data.wind,0,60) : 10;
    const speed = 7 + wind * .36;
    style('drift',(338 / speed).toFixed(2)+'s');
    style('float',(477 / (speed*1.72)).toFixed(2)+'s');
    sky.dataset.west = data.direction > 0 && data.direction < 180 ? '1' : '0';
    sky.dataset.day = isDay?'1':'0';
    sky.dataset.snow = snow?'1':'0';
    place(x);
    style('stars',isDay ? 0 : .88*(1-density)*(1-twilight*.6));
    style('tint',twilight*(1-.65*density));
    style('halo',(isDay ? .5 : showMoon ? .4 : .18)*(1-.7*density));
    style('orb',fog ? .13 : 1-.84*density**3);
    style('haze',fog ? .46 : storm ? .3 : density*.12);
    style('bank',density ? .18+.42*Math.sqrt(density) : 0);
    style('near',.40*density);
    el('cloud').hidden = density===0;
    el('near').hidden = density<.46;
    orb.hidden = !isDay && !showMoon;
    if (showMoon) moonFace(stars.light,stars.tilt);
    else orb.getContext('2d')?.clearRect(0,0,100,100);
    rain.hidden=!wet;
    if (wet) precipitation(snow,storm || [55,65,75,82,86].includes(code));
    el('flash').hidden=!storm;
    timer=setTimeout(paint,60000-utc%60000);
  }
  window.wnSky = values => {
    data=values||{};
    // Limpiar incluso si la cabecera está fuera de la pantalla cuando se retira el permiso.
    if (!values) {
      for (const name of ['cloud','near','rain','flash']) el(name).hidden=true;
      style('haze',0);
    }
    paint();
  };
  document.addEventListener('visibilitychange',paint);
  window.addEventListener('pageshow',paint);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(paint);
    for(const node of header.querySelectorAll('.top, .brand, nav, .tools')) observer.observe(node);
  } else window.addEventListener('resize',paint);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {visible=entry.isIntersecting; paint()}).observe(header);
  }
  paint();
})();
