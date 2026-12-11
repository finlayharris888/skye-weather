// Skye — a weather site whose sky matches the weather.
// Data: Open-Meteo (forecast, air quality, geocoding) + BigDataCloud (reverse geocoding). No API keys.

import { Sky, SKY_PRESETS } from './sky.js';
import { icon } from './icons.js';

/* ───────────────────────── helpers ───────────────────────── */
const $ = (s, el = document) => el.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const D = (iso) => new Date(iso.length === 10 ? iso + 'T00:00Z' : iso + 'Z'); // Open-Meteo local time → Date in "UTC" frame
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('skye:' + k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem('skye:' + k, JSON.stringify(v)); } catch {} },
};
const flag = (cc) => (cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '📍');

const state = {
  unit: store.get('unit', 'c'),
  place: null,
  data: null,
  aqi: null,
  recents: store.get('recents', []),
};

/* ───────────────────────── units & formatting ───────────────────────── */
const isF = () => state.unit === 'f';
const toT = (c) => (isF() ? c * 9 / 5 + 32 : c);
const fmtT = (c) => `${Math.round(toT(c))}°`;
const fmtWind = (k) => (isF() ? `${Math.round(k * 0.621371)}` : `${Math.round(k)}`);
const windUnit = () => (isF() ? 'mph' : 'km/h');
const fmtDist = (m) => {
  const v = isF() ? m / 1609.34 : m / 1000;
  return `${v < 10 ? v.toFixed(1) : Math.round(v)}`;
};
const distUnit = () => (isF() ? 'mi' : 'km');
const fmtPrecip = (mm) => (isF() ? `${(mm / 25.4).toFixed(mm > 0 && mm < 2.5 ? 2 : 1)} in` : `${mm < 10 ? mm.toFixed(1) : Math.round(mm)} mm`);
const fmtPressure = (hpa) => (isF() ? `${(hpa * 0.02953).toFixed(2)}` : `${Math.round(hpa)}`);
const pressureUnit = () => (isF() ? 'inHg' : 'hPa');
const hour12 = () => isF();
const fmtHour = (iso) => D(iso).toLocaleTimeString([], { hour: 'numeric', hour12: hour12(), timeZone: 'UTC' }).replace(':00', '');
const fmtClock = (iso) => D(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: hour12(), timeZone: 'UTC' });
const dayName = (iso, i) => (i === 0 ? 'Today' : D(iso).toLocaleDateString([], { weekday: 'short', timeZone: 'UTC' }));

const WMO = {
  0: ['Clear', 'clear'], 1: ['Mostly clear', 'clear'], 2: ['Partly cloudy', 'partly'], 3: ['Overcast', 'cloudy'],
  45: ['Fog', 'fog'], 48: ['Freezing fog', 'fog'],
  51: ['Light drizzle', 'drizzle'], 53: ['Drizzle', 'drizzle'], 55: ['Heavy drizzle', 'drizzle'],
  56: ['Freezing drizzle', 'drizzle'], 57: ['Freezing drizzle', 'drizzle'],
  61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
  71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
  80: ['Light showers', 'rain'], 81: ['Showers', 'rain'], 82: ['Violent showers', 'rain'],
  85: ['Snow showers', 'snow'], 86: ['Heavy snow showers', 'snow'],
  95: ['Thunderstorms', 'storm'], 96: ['Thunderstorms with hail', 'storm'], 99: ['Severe thunderstorms', 'storm'],
};
const INTENSITY = { 51: .2, 53: .3, 55: .45, 56: .3, 57: .45, 61: .4, 63: .65, 65: 1, 66: .45, 67: .8, 80: .45, 81: .7, 82: 1, 71: .3, 73: .6, 75: 1, 77: .35, 85: .55, 86: .9, 95: .8, 96: .9, 99: 1 };
const describe = (code) => WMO[code]?.[0] ?? 'Unknown';
const kindOf = (code) => WMO[code]?.[1] ?? 'cloudy';
const isWet = (code) => ['drizzle', 'rain', 'snow', 'storm'].includes(kindOf(code));
const wetNoun = (code) => ({ drizzle: 'Drizzle', rain: 'Rain', snow: 'Snow', storm: 'Storms' }[kindOf(code)]);

// Temperature → colour (°C stops)
const TEMP_STOPS = [[-20, [129, 140, 248]], [-5, [96, 165, 250]], [5, [103, 232, 249]], [13, [134, 239, 172]], [20, [253, 224, 71]], [27, [251, 146, 60]], [35, [239, 68, 68]], [42, [190, 24, 93]]];
function tempColor(c) {
  if (c <= TEMP_STOPS[0][0]) return `rgb(${TEMP_STOPS[0][1]})`;
  for (let i = 1; i < TEMP_STOPS.length; i++) {
    const [t1, c1] = TEMP_STOPS[i];
    if (c <= t1) {
      const [t0, c0] = TEMP_STOPS[i - 1];
      const k = (c - t0) / (t1 - t0);
      return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * k))})`;
    }
  }
  return `rgb(${TEMP_STOPS.at(-1)[1]})`;
}

/* ───────────────────────── API ───────────────────────── */
async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  return r.json();
}

function fetchForecast({ lat, lon }) {
  const p = new URLSearchParams({
    latitude: lat, longitude: lon, timezone: 'auto', forecast_days: 10,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,uv_index,dew_point_2m',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,precipitation_sum',
  });
  return getJSON(`https://api.open-meteo.com/v1/forecast?${p}`);
}

function fetchAir({ lat, lon }) {
  return getJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5`).catch(() => null);
}

async function searchPlaces(q) {
  const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=7&language=${(navigator.language || 'en').slice(0, 2)}&format=json`);
  return (j.results || []).map((r) => ({
    name: r.name, region: [r.admin1, r.country].filter(Boolean).join(', '),
    cc: r.country_code, lat: +r.latitude.toFixed(4), lon: +r.longitude.toFixed(4),
  }));
}

async function reverseGeocode(lat, lon) {
  try {
    const j = await getJSON(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
    const name = j.city || j.locality || j.principalSubdivision;
    if (name) return { name, region: [j.principalSubdivision !== name ? j.principalSubdivision : '', j.countryName].filter(Boolean).join(', '), cc: j.countryCode };
  } catch {}
  return { name: 'My location', region: `${lat.toFixed(2)}, ${lon.toFixed(2)}`, cc: '' };
}

/* ───────────────────────── sky ───────────────────────── */
const sky = new Sky($('#sky-canvas'));
const LIGHT_THEMES = new Set(['snow-day', 'fog-day']);

function pickTheme(d) {
  const { current: c, daily } = d;
  const kind = kindOf(c.weather_code);
  const night = !c.is_day;
  const now = D(c.time).getTime();
  const near = (iso) => Math.abs(now - D(iso).getTime()) < 50 * 60 * 1000;
  const golden = near(daily.sunrise[0]) || near(daily.sunset[0]);
  if ((kind === 'clear' || kind === 'partly') && golden) return 'golden';
  const tod = night ? 'night' : 'day';
  switch (kind) {
    case 'clear': return `clear-${tod}`;
    case 'partly': return `partly-${tod}`;
    case 'cloudy': return `cloudy-${tod}`;
    case 'fog': return `fog-${tod}`;
    case 'drizzle': case 'rain': return `rain-${tod}`;
    case 'snow': return `snow-${tod}`;
    case 'storm': return 'storm';
  }
  return `cloudy-${tod}`;
}

function applySky(theme, { intensity = 1, wind = 0 } = {}) {
  const html = document.documentElement;
  html.dataset.theme = theme;
  html.dataset.tone = LIGHT_THEMES.has(theme) ? 'light' : 'dark';
  html.dataset.orb = SKY_PRESETS[theme]?.orb || 'none';
  sky.set({ preset: theme, intensity, wind });
  requestAnimationFrame(() => {
    const c1 = getComputedStyle(html).getPropertyValue('--c1').trim();
    $('meta[name="theme-color"]').setAttribute('content', c1);
  });
}

/* ───────────────────────── render ───────────────────────── */
let clockTimer;

function render() {
  const d = state.data, p = state.place;
  if (!d || !p) return;
  const c = d.current, day = d.daily, h = d.hourly;
  const i0 = Math.max(0, h.time.findIndex((t) => t.slice(0, 13) === c.time.slice(0, 13)));

  // Sky
  const override = new URLSearchParams(location.search).get('sky');
  const theme = override && SKY_PRESETS[override] ? override : pickTheme(d);
  const intensity = override ? (theme.includes('rain') || theme === 'storm' || theme.includes('snow') ? .8 : 1) : INTENSITY[c.weather_code] ?? .6;
  const wind = clamp(c.wind_speed_10m / 70, .05, .7) * (-Math.sin((c.wind_direction_10m * Math.PI) / 180) >= 0 ? 1 : -1);
  applySky(theme, { intensity, wind });

  // Hero
  document.title = `${Math.round(toT(c.temperature_2m))}° ${p.name} — Skye`;
  $('#place-name').textContent = p.name;
  $('#place-region').textContent = p.region || '';
  $('#temp').textContent = fmtT(c.temperature_2m);
  $('#condition').textContent = describe(c.weather_code);
  $('#hilo').textContent = `H:${fmtT(day.temperature_2m_max[0])}  L:${fmtT(day.temperature_2m_min[0])}`;
  $('#summary').textContent = summarize(d, i0);
  tickClock();
  clearInterval(clockTimer);
  clockTimer = setInterval(tickClock, 15000);

  renderHourly(d, i0);
  renderDaily(d);
  renderTiles(d, i0);
  renderPlaces();

  const main = $('#app');
  if (main.classList.contains('is-loading')) {
    main.classList.remove('is-loading');
    main.querySelectorAll('.hero > *, .card, .tile').forEach((el, i) => {
      el.classList.add('reveal');
      el.style.animationDelay = `${Math.min(i, 14) * 40}ms`;
    });
    // Safety net: never leave content invisible if animations are paused/throttled
    setTimeout(() => main.querySelectorAll('.reveal').forEach((el) => el.classList.remove('reveal')), 1600);
  }
}

function localNowISO() {
  const d = state.data;
  return new Date(Date.now() + d.utc_offset_seconds * 1000).toISOString().slice(0, 16);
}

function tickClock() {
  if (!state.data) return;
  const iso = localNowISO();
  const label = D(iso).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit', hour12: hour12(), timeZone: 'UTC' });
  $('#local-time').textContent = label;
}

function summarize(d, i0) {
  const { current: c, hourly: h, daily } = d;
  const parts = [];
  const window = 12;
  if (isWet(c.weather_code)) {
    let end = -1;
    for (let i = i0 + 1; i < Math.min(h.time.length, i0 + window); i++) {
      if (!isWet(h.weather_code[i]) && h.precipitation_probability[i] < 40) { end = i; break; }
    }
    parts.push(end > 0 ? `${wetNoun(c.weather_code)} easing around ${fmtHour(h.time[end])}.` : `${wetNoun(c.weather_code)} continuing for the next several hours.`);
  } else {
    let start = -1;
    for (let i = i0 + 1; i < Math.min(h.time.length, i0 + window); i++) {
      if (isWet(h.weather_code[i]) && h.precipitation_probability[i] >= 45) { start = i; break; }
    }
    if (start > 0) parts.push(`${wetNoun(h.weather_code[start])} likely around ${fmtHour(h.time[start])}.`);
    else {
      const counts = {};
      h.weather_code.slice(i0 + 1, i0 + 8).forEach((w) => { const k = kindOf(w); counts[k] = (counts[k] || 0) + 1; });
      const mostly = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
      const phrase = { clear: 'Clear skies', partly: 'Partly cloudy skies', cloudy: 'Cloudy conditions', fog: 'Foggy conditions' }[mostly] || 'Settled conditions';
      parts.push(`${phrase} for the next few hours.`);
    }
  }
  if (c.wind_gusts_10m >= 45) parts.push(`Gusts up to ${fmtWind(c.wind_gusts_10m)} ${windUnit()}.`);
  else if (Math.abs(c.apparent_temperature - c.temperature_2m) >= 3) parts.push(`Feels like ${fmtT(c.apparent_temperature)}.`);
  else if (daily.uv_index_max[0] >= 6 && c.is_day) parts.push(`High UV today — wear sunscreen.`);
  return parts.join(' ');
}

function renderHourly(d, i0) {
  const h = d.hourly, day = d.daily;
  const end = Math.min(h.time.length, i0 + 25);
  const startT = D(h.time[i0]).getTime(), endT = D(h.time[end - 1]).getTime();
  // Sun events inside the window
  const events = [];
  for (let k = 0; k < Math.min(3, day.time.length); k++) {
    for (const [iso, label] of [[day.sunrise[k], 'Sunrise'], [day.sunset[k], 'Sunset']]) {
      const t = D(iso).getTime();
      if (t > startT && t < endT) events.push({ t, iso, label });
    }
  }
  const items = [];
  for (let i = i0; i < end; i++) {
    const t = D(h.time[i]).getTime();
    items.push({ type: 'hour', i, t });
    events.filter((e) => e.t > t && e.t < t + 3600e3).forEach((e) => items.push({ type: 'sun', ...e }));
  }
  const html = items.map((it, n) => {
    if (it.type === 'sun') {
      const rise = it.label === 'Sunrise';
      return `<div class="hour is-sun">
        <span class="hour-time">${fmtClock(it.iso)}</span>
        <svg class="hour-icon" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="40" r="10" fill="#ffc84a"/><path d="M8 44h48" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".7"/><path d="M32 ${rise ? '28V12m-7 7 7-7 7 7' : '12v16m-7-7 7 7 7-7'}" stroke="#ffd98a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span class="hour-pop"></span><div class="hour-curve"></div>
        <span class="hour-temp" style="font-size:13px">${it.label}</span>
      </div>`;
    }
    const i = it.i, pop = h.precipitation_probability[i];
    return `<div class="hour${n === 0 ? ' is-now' : ''}" data-i="${i}">
      <span class="hour-time">${n === 0 ? 'Now' : fmtHour(h.time[i])}</span>
      ${icon(h.weather_code[i], !!h.is_day[i], 'hour-icon wi')}
      <span class="hour-pop">${pop >= 20 ? pop + '%' : ''}</span>
      <div class="hour-curve"></div>
      <span class="hour-temp">${n === 0 ? fmtT(d.current.temperature_2m) : fmtT(h.temperature_2m[i])}</span>
    </div>`;
  }).join('');
  const track = $('#hourly');
  track.innerHTML = html;

  // Temperature curve across hour columns
  const cols = [...track.querySelectorAll('.hour')];
  const pts = [];
  cols.forEach((el, n) => {
    const it = items[n];
    let temp;
    if (it.type === 'hour') temp = n === 0 ? d.current.temperature_2m : h.temperature_2m[it.i];
    else {
      const prev = items[n - 1];
      temp = h.temperature_2m[prev.i] + (h.temperature_2m[Math.min(prev.i + 1, h.time.length - 1)] - h.temperature_2m[prev.i]) * ((it.t - prev.t) / 3600e3);
    }
    pts.push({ x: el.offsetLeft + el.offsetWidth / 2, temp });
  });
  const curveEl = cols[0].querySelector('.hour-curve');
  const top = curveEl.offsetTop, H = curveEl.offsetHeight;
  const temps = pts.map((p) => p.temp);
  const lo = Math.min(...temps), hi = Math.max(...temps), span = Math.max(hi - lo, 1);
  const y = (t) => top + 8 + (1 - (t - lo) / span) * (H - 16);
  const xy = pts.map((p) => [p.x, y(p.temp)]);
  let path = `M${xy[0][0]},${xy[0][1]}`;
  for (let k = 1; k < xy.length; k++) {
    const [x0, y0] = xy[k - 1], [x1, y1] = xy[k];
    const mx = (x0 + x1) / 2;
    path += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  const W = track.scrollWidth;
  const stops = pts.map((p, k) => `<stop offset="${(p.x / W).toFixed(4)}" stop-color="${tempColor(p.temp)}"/>`).filter((_, k) => k % 2 === 0 || k === pts.length - 1).join('');
  track.insertAdjacentHTML('beforeend', `
    <svg class="hourly-curve" width="${W}" height="${top + H}" style="top:0" aria-hidden="true">
      <defs><linearGradient id="curve-grad" x1="0" x2="${W}" y1="0" y2="0" gradientUnits="userSpaceOnUse">${stops}</linearGradient></defs>
      <path d="${path}" fill="none" stroke="url(#curve-grad)" stroke-width="3" stroke-linecap="round"/>
      ${xy.filter((_, k) => items[k].type === 'hour').map(([x, yy], k) => `<circle cx="${x}" cy="${yy}" r="${k === 0 ? 5 : 2.5}" fill="${k === 0 ? '#fff' : 'currentColor'}" opacity="${k === 0 ? 1 : .6}"/>`).join('')}
    </svg>`);
}

function renderDaily(d) {
  const day = d.daily;
  const lo = Math.min(...day.temperature_2m_min), hi = Math.max(...day.temperature_2m_max), span = Math.max(hi - lo, 1);
  const pct = (t) => ((t - lo) / span) * 100;
  $('#daily').innerHTML = day.time.map((iso, i) => {
    const a = day.temperature_2m_min[i], b = day.temperature_2m_max[i];
    const pop = day.precipitation_probability_max[i];
    const now = i === 0 ? `<span class="bar-now" style="left:${clamp(pct(d.current.temperature_2m), 0, 100)}%"></span>` : '';
    return `<li class="day">
      <span class="day-name">${dayName(iso, i)}</span>
      ${icon(day.weather_code[i], true, 'day-icon wi')}
      <span class="day-pop">${pop >= 20 ? pop + '%' : ''}</span>
      <span class="day-range">
        <span class="day-lo">${fmtT(a)}</span>
        <span class="bar"><span class="bar-fill" style="left:${pct(a)}%;right:${100 - pct(b)}%;background:linear-gradient(90deg,${tempColor(a)},${tempColor(b)})"></span>${now}</span>
        <span class="day-hi">${fmtT(b)}</span>
      </span>
    </li>`;
  }).join('');
}

const ICONS = {
  feels: '<path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
  humidity: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
  uv: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  sun: '<path d="M17 18a5 5 0 0 0-10 0M12 2v7M4.2 10.2l1.4 1.4M1 18h2M21 18h2M18.4 11.6l1.4-1.4M23 22H1M8 6l4-4 4 4"/>',
  rain: '<path d="M16 13v8M8 13v8M12 15v8M20 16.6A5 5 0 0 0 18 7h-1.3A8 8 0 1 0 4 15.3"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  gauge: '<path d="M12 14l4-4"/><path d="M3.3 19a10 10 0 1 1 17.4 0"/>',
  air: '<path d="M8 9h.01M12 6h.01M16 9h.01M7 14h.01M12 12h.01M17 14h.01M12 18h.01"/><circle cx="12" cy="12" r="10"/>',
};
const tileTitle = (k, label) => `<h3 class="card-title"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${label}</h3>`;
const tile = (k, label, body) => `<section class="card tile tile-${k}">${tileTitle(k, label)}${body}</section>`;

const compassDir = (deg) => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(deg / 22.5) % 16];
const uvLevel = (u) => (u < 3 ? 'Low' : u < 6 ? 'Moderate' : u < 8 ? 'High' : u < 11 ? 'Very high' : 'Extreme');
const aqiLevel = (a) => (a <= 50 ? ['Good', 'Air quality is ideal for outdoor time.'] : a <= 100 ? ['Moderate', 'Acceptable for most people.'] : a <= 150 ? ['Unhealthy for some', 'Sensitive groups should take it easy outdoors.'] : a <= 200 ? ['Unhealthy', 'Consider limiting time outdoors.'] : a <= 300 ? ['Very unhealthy', 'Avoid prolonged outdoor exertion.'] : ['Hazardous', 'Stay indoors if you can.']);

function renderTiles(d, i0) {
  const c = d.current, day = d.daily;
  const nowISO = localNowISO();
  const nowT = D(nowISO).getTime();

  // Feels like
  const diff = c.apparent_temperature - c.temperature_2m;
  const feelsNote = diff <= -2 ? (c.wind_speed_10m > 12 ? 'Wind is making it feel colder.' : 'Feels colder than the actual temperature.')
    : diff >= 2 ? (c.relative_humidity_2m > 60 ? 'Humidity is making it feel warmer.' : 'Feels warmer than the actual temperature.')
    : 'Similar to the actual temperature.';

  // Humidity
  const filled = Math.round(c.relative_humidity_2m / 10);
  const drops = Array.from({ length: 10 }, (_, i) => `<span class="${i < filled ? 'on' : ''}"></span>`).join('');

  // Wind compass
  const ticks = Array.from({ length: 36 }, (_, i) => {
    const a = (i * 10 * Math.PI) / 180, r1 = i % 9 === 0 ? 34 : 38;
    return `<line x1="${50 + Math.sin(a) * r1}" y1="${50 - Math.cos(a) * r1}" x2="${50 + Math.sin(a) * 42}" y2="${50 - Math.cos(a) * 42}"/>`;
  }).join('');
  const compass = `<svg class="compass" viewBox="0 0 100 100" aria-hidden="true">
    <circle class="ring" cx="50" cy="50" r="46"/><g class="ticks">${ticks}</g>
    <text x="50" y="22" text-anchor="middle">N</text><text x="80" y="53" text-anchor="middle">E</text>
    <text x="50" y="84" text-anchor="middle">S</text><text x="20" y="53" text-anchor="middle">W</text>
    <g class="arrow" style="transform:rotate(${c.wind_direction_10m + 180}deg)"><path d="M50 14 56 30h-4v40h-4V30h-4z"/><circle cx="50" cy="50" r="4"/></g>
  </svg>`;

  // Sun arc
  const rise = day.sunrise[0], set = day.sunset[0];
  const riseT = D(rise).getTime(), setT = D(set).getTime();
  const frac = clamp((nowT - riseT) / (setT - riseT), 0, 1);
  const up = nowT > riseT && nowT < setT;
  const ax = 10 + frac * 180, ay = 62 - 208 * frac * (1 - frac);
  const sunArc = `<svg class="sun-arc" viewBox="0 0 200 70" aria-hidden="true">
    <line class="horizon" x1="0" y1="62" x2="200" y2="62"/>
    <path class="track" d="M10 62 Q100 -42 190 62"/>
    ${up ? `<path class="done" d="${arcPath(frac)}"/><circle class="sun" cx="${ax}" cy="${ay}" r="6"/>` : ''}
  </svg>`;
  let sunMain, sunNote;
  if (nowT < riseT) { sunMain = ['Sunrise', fmtClock(rise)]; sunNote = `Sunset: ${fmtClock(set)}`; }
  else if (nowT < setT) { sunMain = ['Sunset', fmtClock(set)]; sunNote = `Sunrise was ${fmtClock(rise)}`; }
  else { sunMain = ['Sunrise', fmtClock(day.sunrise[1] || rise)]; sunNote = `Sunset was ${fmtClock(set)}`; }
  const dayLen = (setT - riseT) / 3600e3;

  // Precip
  const p0 = day.precipitation_sum[0], p1 = day.precipitation_sum[1] ?? 0;
  const precipNote = p1 > 0.2 ? `${fmtPrecip(p1)} expected tomorrow.` : `${day.precipitation_probability_max[0] ?? 0}% chance today. Dry tomorrow.`;

  // Visibility
  const vis = c.visibility;
  const visNote = vis >= 20000 ? 'Perfectly clear view.' : vis >= 10000 ? 'Good visibility.' : vis >= 4000 ? 'Light haze is reducing visibility.' : vis >= 1000 ? 'Mist is limiting visibility.' : 'Very poor visibility — take care.';

  // Pressure
  const pr = c.pressure_msl;
  const prNote = pr > 1022 ? 'High pressure — typically settled weather.' : pr < 1005 ? 'Low pressure — unsettled weather likely.' : 'Normal pressure.';

  // UV
  const uv = c.uv_index ?? 0;

  // AQI
  const aqi = state.aqi?.current?.us_aqi;
  const [aqiLabel, aqiNote] = aqi != null ? aqiLevel(aqi) : ['Unavailable', 'No air quality data for this spot.'];

  $('#tiles').innerHTML = [
    tile('feels', 'Feels like', `<div class="tile-value">${fmtT(c.apparent_temperature)}</div><p class="tile-note">${feelsNote}</p>`),
    tile('wind', 'Wind', `<div class="wind-wrap">${compass}<div><div class="tile-value">${fmtWind(c.wind_speed_10m)}<small>${windUnit()}</small></div><div class="tile-label" style="color:var(--fg-soft);font-size:14px">from ${compassDir(c.wind_direction_10m)}</div></div></div><p class="tile-note">Gusts up to ${fmtWind(c.wind_gusts_10m)} ${windUnit()}.</p>`),
    tile('sun', sunMain[0], `<div class="tile-value">${sunMain[1]}</div><div class="tile-viz">${sunArc}</div><p class="tile-note">${sunNote} · ${Math.floor(dayLen)}h ${Math.round((dayLen % 1) * 60)}m of daylight</p>`),
    tile('humidity', 'Humidity', `<div class="tile-value">${c.relative_humidity_2m}%</div><div class="humid-drops">${drops}</div><p class="tile-note">The dew point is ${fmtT(c.dew_point_2m)} right now.</p>`),
    tile('uv', 'UV index', `<div class="tile-value">${Math.round(uv)}</div><div class="tile-label">${uvLevel(uv)}</div><div class="scale uv"><span class="scale-dot" style="left:${clamp(uv / 11, 0, 1) * 100}%"></span></div><p class="tile-note">Peaks at ${Math.round(day.uv_index_max[0] ?? 0)} today.</p>`),
    tile('air', 'Air quality', `<div class="tile-value">${aqi ?? '—'}</div><div class="tile-label">${aqiLabel}</div>${aqi != null ? `<div class="scale aqi"><span class="scale-dot" style="left:${clamp(aqi / 300, 0, 1) * 100}%"></span></div>` : ''}<p class="tile-note">${aqiNote}</p>`),
    tile('rain', 'Precipitation', `<div class="tile-value">${fmtPrecip(p0)}</div><div class="tile-label" style="color:var(--fg-soft);font-size:14px">today</div><p class="tile-note">${precipNote}</p>`),
    tile('eye', 'Visibility', `<div class="tile-value">${fmtDist(vis)}<small>${distUnit()}</small></div><p class="tile-note">${visNote}</p>`),
    tile('gauge', 'Pressure', `<div class="tile-value">${fmtPressure(pr)}<small>${pressureUnit()}</small></div><p class="tile-note">${prNote}</p>`),
  ].join('');
}

// Partial quadratic bezier (de Casteljau) for the elapsed part of the sun arc
function arcPath(t) {
  const P0 = [10, 62], P1 = [100, -42], P2 = [190, 62];
  const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const Q0 = lerp(P0, P1, t), B = lerp(Q0, lerp(P1, P2, t), t);
  return `M${P0[0]} ${P0[1]} Q${Q0[0]} ${Q0[1]} ${B[0]} ${B[1]}`;
}

/* ───────────────────────── places ───────────────────────── */
function samePlace(a, b) { return a && b && Math.abs(a.lat - b.lat) < .02 && Math.abs(a.lon - b.lon) < .02; }

function rememberPlace(p, temp) {
  const list = state.recents.filter((r) => !samePlace(r, p));
  list.unshift({ ...p, temp });
  state.recents = list.slice(0, 6);
  store.set('recents', state.recents);
  store.set('last', p);
}

function renderPlaces() {
  const nav = $('#places');
  nav.innerHTML = state.recents.map((r, i) => `
    <button class="chip${samePlace(r, state.place) ? ' is-active' : ''}" data-i="${i}" type="button">
      <span>${flag(r.cc)} ${esc(r.name)}</span>
      ${r.temp != null ? `<span class="chip-temp">${fmtT(r.temp)}</span>` : ''}
      <span class="chip-x" data-remove="${i}" role="button" aria-label="Remove ${esc(r.name)}">×</span>
    </button>`).join('');
}

$('#places').addEventListener('click', (e) => {
  const rm = e.target.closest('[data-remove]');
  if (rm) {
    e.stopPropagation();
    state.recents.splice(+rm.dataset.remove, 1);
    store.set('recents', state.recents);
    renderPlaces();
    return;
  }
  const chip = e.target.closest('.chip');
  if (chip) load(state.recents[+chip.dataset.i]);
});

/* ───────────────────────── load ───────────────────────── */
let loadSeq = 0;
async function load(place, { silent = false } = {}) {
  const seq = ++loadSeq;
  try {
    const [data, aqi] = await Promise.all([fetchForecast(place), fetchAir(place)]);
    if (seq !== loadSeq) return;
    state.place = place; state.data = data; state.aqi = aqi;
    rememberPlace(place, data.current.temperature_2m);
    const url = new URL(location.href);
    url.searchParams.set('lat', place.lat); url.searchParams.set('lon', place.lon); url.searchParams.set('name', place.name);
    if (place.region) url.searchParams.set('region', place.region); else url.searchParams.delete('region');
    if (place.cc) url.searchParams.set('cc', place.cc); else url.searchParams.delete('cc');
    history.replaceState(null, '', url);
    render();
    if (!silent) scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    toast("Couldn't load the forecast. Check your connection and try again.");
  }
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), 4200);
}

function locate({ quiet = false } = {}) {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { if (!quiet) toast('Location isn’t available in this browser.'); return resolve(false); }
    const btn = $('#locate'); btn.classList.add('is-busy');
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const lat = +pos.coords.latitude.toFixed(4), lon = +pos.coords.longitude.toFixed(4);
      const info = await reverseGeocode(lat, lon);
      btn.classList.remove('is-busy');
      await load({ ...info, lat, lon });
      resolve(true);
    }, () => {
      btn.classList.remove('is-busy');
      if (!quiet) toast('Location permission was denied — search for a place instead.');
      resolve(false);
    }, { timeout: 9000, maximumAge: 10 * 60 * 1000 });
  });
}
$('#locate').addEventListener('click', () => locate());

/* ───────────────────────── units ───────────────────────── */
function syncUnits() {
  document.querySelectorAll('.units button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.unit === state.unit)));
}
document.querySelector('.units').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-unit]');
  if (!b || b.dataset.unit === state.unit) return;
  state.unit = b.dataset.unit; store.set('unit', state.unit);
  syncUnits(); render();
});

/* ───────────────────────── search ───────────────────────── */
const input = $('#search'), list = $('#results');
let results = [], active = -1, searchTimer, searchSeq = 0;

function showResults(items, empty) {
  results = items; active = items.length ? 0 : -1;
  list.innerHTML = items.length
    ? items.map((r, i) => `<li role="option" id="opt-${i}" data-i="${i}" aria-selected="${i === active}">
        <span class="flag">${flag(r.cc)}</span>
        <span><div class="r-name">${esc(r.name)}</div><div class="r-meta">${esc(r.region)}</div></span></li>`).join('')
    : `<li class="r-empty">${esc(empty || 'No places found')}</li>`;
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
}
function hideResults() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; }
function highlight(i) {
  active = (i + results.length) % results.length;
  list.querySelectorAll('li[role=option]').forEach((li, n) => li.setAttribute('aria-selected', String(n === active)));
  input.setAttribute('aria-activedescendant', `opt-${active}`);
}
function choose(i) {
  const r = results[i]; if (!r) return;
  hideResults(); input.value = ''; input.blur();
  load(r);
}

input.addEventListener('input', () => {
  const q = input.value.trim();
  clearTimeout(searchTimer);
  if (q.length < 2) return hideResults();
  searchTimer = setTimeout(async () => {
    const seq = ++searchSeq;
    try {
      const r = await searchPlaces(q);
      if (seq === searchSeq && input.value.trim() === q) showResults(r);
    } catch { showResults([], 'Search is unavailable right now'); }
  }, 220);
});
input.addEventListener('keydown', (e) => {
  if (list.hidden || !results.length) { if (e.key === 'Escape') { input.value = ''; hideResults(); input.blur(); } return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); highlight(active + 1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); highlight(active - 1); }
  else if (e.key === 'Enter') { e.preventDefault(); choose(active); }
  else if (e.key === 'Escape') hideResults();
});
list.addEventListener('mousedown', (e) => { const li = e.target.closest('li[data-i]'); if (li) { e.preventDefault(); choose(+li.dataset.i); } });
input.addEventListener('blur', () => setTimeout(hideResults, 120));
addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement !== input) { e.preventDefault(); input.focus(); }
});

/* ───────────────────────── niceties ───────────────────────── */
// Drag-to-scroll the hourly strip with a mouse
(() => {
  const el = $('#hourly-scroll'); let down = false, x0 = 0, s0 = 0;
  el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; down = true; x0 = e.clientX; s0 = el.scrollLeft; el.classList.add('is-dragging'); });
  addEventListener('pointermove', (e) => { if (down) el.scrollLeft = s0 - (e.clientX - x0); });
  addEventListener('pointerup', () => { down = false; el.classList.remove('is-dragging'); });
})();

// Frosted top bar once scrolled
addEventListener('scroll', () => $('.topbar').classList.toggle('is-stuck', scrollY > 10), { passive: true });

// Refresh every 10 minutes, and when coming back to the tab
setInterval(() => state.place && load(state.place, { silent: true }), 10 * 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.data && Date.now() - (state._t || 0) > 5 * 60 * 1000) load(state.place, { silent: true });
  state._t = Date.now();
});

/* ───────────────────────── boot ───────────────────────── */
(async function boot() {
  syncUnits();
  renderPlaces();
  const q = new URLSearchParams(location.search);
  const lat = parseFloat(q.get('lat')), lon = parseFloat(q.get('lon'));
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    return load({ lat, lon, name: q.get('name') || 'Pinned location', region: q.get('region') || '', cc: q.get('cc') || '' }, { silent: true });
  }
  const last = store.get('last', null);
  if (last) return load(last, { silent: true });
  const ok = await locate({ quiet: true });
  if (!ok) load({ name: 'London', region: 'England, United Kingdom', cc: 'GB', lat: 51.5085, lon: -0.1257 }, { silent: true });
})();
