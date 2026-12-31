;(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const panel = el('weatherPanel');
  const key = 'wner.weather';
  const geocode = 'https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=es';
  const colors = {pin:'#a6c8ff', sun:'#ffcc5e', moon:'#f6e5ad', cloud:'#dce7ff', rain:'#a7c9f8', storm:'#c5bbff', snow:'#edf9ff'};
  const allowed = () => window.WnerPrivacy?.allows('weather') === true;
  const consentMessage = 'Para ver el pronóstico, activa el tiempo en las preferencias de privacidad. Mientras tanto se muestra solo la hora.';
  let enabled = false, mode = 'off', reason = '', active, due = 0, weatherTimer, clockTimer;

  function clock() {
    clearTimeout(clockTimer);
    const now = new Date();
    el('clock').textContent = new Intl.DateTimeFormat('es-ES', {
      hour:'2-digit', minute:'2-digit', hourCycle:'h23'
    }).format(now);
    if (!document.hidden) clockTimer = setTimeout(clock, 60000 - now.getTime() % 60000);
  }

  function show(city, message, ip = false, degrees = '', icon = 'pin') {
    el('localTitle').textContent = city || 'Hora local';
    el('localCity').textContent = city || 'Hora local';
    el('approx').hidden = !(city && ip);
    el('weather').title = [city, ip && city ? 'Ubicación aproximada por IP' : '', message, 'Cambiar ubicación'].filter(Boolean).join(' · ');
    el('degrees').textContent = degrees;
    el('fullWeather').textContent = [reason, message, ip ? 'Ubicación aproximada por IP.' : ''].filter(Boolean).join(' ');
    el('weatherIcon').style.color = colors[icon];
    el('weatherIcon').querySelector('use').setAttribute('href', '#' + icon);
  }

  function skyCode(current) {
    const code = current.weather_code, cover = current.cloud_cover;
    if (code === 0 || (cover === 0 && (code == null || [1,2,3].includes(code)))) return 0;
    if (code == null && Number.isFinite(cover) && cover > 0 && cover <= 100)
      return cover <= 25 ? 1 : cover < 80 ? 2 : 3;
    return code;
  }

  function conditions(code, day) {
    if (code === 0 || code === 1) return [day ? 'sun' : 'moon', code ? 'Casi despejado' : 'Cielo despejado'];
    if (code === 2 || code === 3) return ['cloud', code === 2 ? 'Parcialmente nublado' : 'Nublado'];
    if (code === 45 || code === 48) return ['cloud', 'Niebla'];
    if (code >= 51 && code <= 57) return ['rain', 'Llovizna'];
    if (code >= 61 && code <= 67) return ['rain', 'Lluvia'];
    if (code >= 80 && code <= 82) return ['rain', 'Chubascos'];
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['snow', 'Nieve'];
    if ([95, 96, 99].includes(code)) return ['storm', 'Tormenta'];
    return ['pin', ''];
  }

  // Cancelar una consulta también invalida los avisos tardíos del navegador.
  function limited(signal, ms, run) {
    const local = new AbortController();
    const cancel = () => local.abort();
    if (signal.aborted) return Promise.reject(new Error());
    signal.addEventListener('abort', cancel);
    const timer = setTimeout(cancel, ms);
    return new Promise((resolve, reject) => {
      local.signal.addEventListener('abort', () => reject(new Error()), {once:true});
      Promise.resolve(run(local.signal)).then(resolve, reject);
    }).finally(() => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    });
  }

  function json(url, signal) {
    return limited(signal, 6500, async guard => {
      if (!allowed() || navigator.onLine === false) throw new Error();
      const r = await fetch(url, {signal:guard, credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer'});
      if (!r.ok) throw new Error();
      return r.json();
    });
  }

  function coordinates(data) {
    const parse = n => typeof n === 'string' && n.trim() ? Number(n) : n;
    const lat = parse(data.latitude), lon = parse(data.longitude);
    if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) throw new Error();
    // Ni el geocodificador ni el cielo reciben la precisión original del dispositivo.
    return {lat:Number(lat.toFixed(2)), lon:Number(lon.toFixed(2))};
  }
  function cityOf(data) {
    return [data.city, data.locality, data.principalSubdivision, data.region].find(v => typeof v === 'string' && v.trim()) || 'Tu zona';
  }
  async function byIP(signal) {
    for (const url of [geocode, 'https://get.geojs.io/v1/ip/geo.json']) {
      try {
        const data = await json(url, signal);
        return {...coordinates(data), city:cityOf(data)};
      } catch (_) { if (signal.aborted) break; }
    }
    throw new Error();
  }

  async function locate(signal, requested) {
    if (!allowed() || mode !== 'gps') return null;
    if (!requested) {
      // Solo un toque en «Usar ubicación del dispositivo» puede iniciar una solicitud de permiso.
      const status = await limited(signal, 1800, () => navigator.permissions.query({name:'geolocation'})).catch(() => null);
      if (signal.aborted || !allowed() || !status) return null;
      if (status.state === 'denied' && mode === 'gps') reason = 'No se concedió permiso de ubicación.';
      if (status.state !== 'granted') return null;
    }
    try {
      const pos = await limited(signal, 16000, () => new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {enableHighAccuracy:false, timeout:9000, maximumAge:60000});
      }));
      return coordinates(pos.coords);
    } catch (e) {
      if (!signal.aborted) reason = e && e.code === 1 ? 'No se concedió permiso de ubicación.' : 'El dispositivo no pudo determinar tu ubicación.';
      return null;
    }
  }

  function reset() {
    clearTimeout(weatherTimer);
    active?.abort();
    active = null;
    due = 0;
    reason = '';
    el('forecast').replaceChildren();
    window.wnSky?.();
    show('', allowed() ? 'El tiempo y las consultas de ubicación están desactivados.' : consentMessage);
  }

  async function refresh(requested = false) {
    if (!allowed() || mode === 'off') return reset();
    clearTimeout(weatherTimer);
    active?.abort();
    active = null;
    el('forecast').replaceChildren();
    if (navigator.onLine === false) {
      window.wnSky?.();
      due = 0;
      return show('', 'Sin conexión. El tiempo se actualizará cuando vuelva Internet.');
    }
    const {signal} = active = new AbortController();
    let city = '', ip = false;
    if (requested || !el('degrees').textContent) show('', 'Consultando el tiempo…');
    try {
      const gps = await locate(signal, requested);
      if (signal.aborted || !allowed()) return;
      ip = !gps;
      if (gps) reason = '';
      const point = gps || await byIP(signal);
      if (signal.aborted || !allowed()) return;
      const {lat, lon} = point;
      city = point.city || 'Tu zona';
      const name = gps ? json(geocode + '&latitude=' + lat + '&longitude=' + lon, signal).then(cityOf).catch(() => city) : city;
      const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(2) + '&longitude=' + lon.toFixed(2)
        + '&current=temperature_2m,weather_code,is_day,cloud_cover,wind_speed_10m,relative_humidity_2m,wind_direction_10m&daily=sunrise,sunset&hourly=temperature_2m,weather_code&forecast_hours=24&timeformat=unixtime&timezone=auto';
      const [place, data] = await Promise.all([name, json(url, signal).catch(async()=>{
        if(signal.aborted)return null;
        const f=await json('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat='+lat.toFixed(1)+'&lon='+lon.toFixed(1),signal);
        const rows=f.properties.timeseries, m=rows[0].data.instant.details, symbol=rows[0].data.next_1_hours?.summary.symbol_code||'';
        return {met:true,current:{temperature_2m:m.air_temperature,relative_humidity_2m:m.relative_humidity,wind_speed_10m:m.wind_speed*3.6,wind_direction_10m:m.wind_from_direction,cloud_cover:m.cloud_area_fraction,is_day:symbol.includes('night')?0:1,weather_code:/thunder/.test(symbol)?95:/snow|sleet/.test(symbol)?71:/rain/.test(symbol)?61:/fog/.test(symbol)?45:/partly/.test(symbol)?2:/cloudy/.test(symbol)?3:/fair/.test(symbol)?1:/clearsky/.test(symbol)?0:null},hourly:{time:rows.map(r=>Date.parse(r.time)/1000),temperature_2m:rows.map(r=>r.data.instant.details.air_temperature)}}
      })]);
      if (signal.aborted || !allowed()) return;
      city = place;
      const c = data && data.current;
      if (!c || !Number.isFinite(c.temperature_2m)) throw new Error();
      const degrees = Math.round(c.temperature_2m) + '°C';
      const code=skyCode(c);
      const [icon, description] = conditions(code, c.is_day);
      window.wnSky?.({lat,lon,cloud:c.cloud_cover,wind:c.wind_speed_10m,direction:c.wind_direction_10m,offsetSeconds:data.utc_offset_seconds,day:c.is_day,code,sunrise:data.daily?.sunrise?.[0],sunset:data.daily?.sunset?.[0]});
      show(city, [degrees,description,Number.isFinite(c.wind_speed_10m)?'Viento de '+Math.round(c.wind_speed_10m)+' km/h':'',Number.isFinite(c.relative_humidity_2m)?'Humedad del '+c.relative_humidity_2m+' %':'',data.met?'MET Norway':'Open-Meteo'].filter(Boolean).join(' · '), ip, degrees, icon);
      const box=el('forecast');
      for(const i of [1,2,3,4,5]){
        const temp=data.hourly?.temperature_2m?.[i],at=data.hourly?.time?.[i];
        if(!Number.isFinite(temp)||!at)continue;
        const p=document.createElement('span'),b=document.createElement('b');
        p.textContent=new Date(at*1000).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
        b.textContent=Math.round(temp)+'°';p.append(b);box.append(p);
      }
    } catch (_) {
      if (!signal.aborted) window.wnSky?.();
      if (!signal.aborted) show(city, city ? 'No se pudo consultar el tiempo. Inténtalo más tarde.' : 'No se pudo estimar tu ubicación. Vuelve a intentarlo.', ip && !!city);
    } finally {
      if (!signal.aborted) {
        active = null;
        due = Date.now() + (!el('degrees').textContent ? 2 : mode === 'gps' ? 5 : 15) * 60000;
        schedule();
      }
    }
  }

  function schedule() {
    clearTimeout(weatherTimer);
    if (!allowed() || document.hidden || active || mode === 'off') return;
    const wait = due - Date.now();
    if (wait <= 0 && window.WnerAudioPriority?.()) weatherTimer = setTimeout(schedule, 15000);
    else if (wait <= 0) refresh();
    else weatherTimer = setTimeout(schedule, wait);
  }

  function choose(value) {
    if (!allowed()) {
      reset();
      if (value !== 'off') window.WnerPrivacy?.configure('weather');
      return;
    }
    window.wnSky?.();
    mode = value;
    reason = '';
    window.WnerPrivacy.set(key, mode);
    refresh(mode === 'gps');
  }

  function syncPrivacy(initial = false) {
    if (!allowed()) {
      mode = 'off';
      reset();
      if (enabled) {
        enabled = false;
        window.WnerPrivacy?.remove(key);
      }
      return;
    }
    if (!enabled) {
      enabled = true;
      const saved = initial ? window.WnerPrivacy.get(key) : null;
      mode = ['off', 'gps'].includes(saved) ? saved : 'ip';
      if (!initial) window.WnerPrivacy.set(key, mode);
      if (mode === 'off') return reset();
    }
    schedule();
  }
  el('weather').addEventListener('click', () => {
    if (panel.showModal) panel.showModal();
    else panel.setAttribute('open', '');
  });
  if (!panel.showModal) panel.querySelector('.dismiss').addEventListener('click', e => {
    e.preventDefault();
    panel.removeAttribute('open');
  });
  el('gps').addEventListener('click', () => choose('gps'));
  el('ip').addEventListener('click', () => choose('ip'));
  el('noWeather').addEventListener('click', () => choose('off'));
  window.addEventListener('offline', () => refresh());
  window.addEventListener('online', schedule);
  window.addEventListener('wnerprivacy', () => syncPrivacy());
  function resume() { clock(); syncPrivacy(); }
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pageshow', resume);
  clock();
  syncPrivacy(true);
})();

