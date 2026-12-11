// Skye — hand-drawn weather icons (inline SVG, no dependencies)

const DEFS = `
<defs>
  <linearGradient id="wi-sun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe17a"/><stop offset="1" stop-color="#ff9f40"/></linearGradient>
  <linearGradient id="wi-moon" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdfbf2"/><stop offset="1" stop-color="#c9cbe6"/></linearGradient>
  <linearGradient id="wi-cloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9e2ee"/></linearGradient>
  <linearGradient id="wi-dark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b6c0cf"/><stop offset="1" stop-color="#7d889b"/></linearGradient>
  <mask id="wi-crescent"><rect width="64" height="64" fill="#fff"/><circle cx="42" cy="20" r="14" fill="#000"/></mask>
</defs>`;

const CLOUD = 'M17 50a11 11 0 0 1-1.6-21.9A15 15 0 0 1 44 24a12 12 0 0 1 3 26z';

const sun = (cx = 32, cy = 32, r = 11) => {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const x1 = cx + Math.cos(a) * (r + 5), y1 = cy + Math.sin(a) * (r + 5);
    const x2 = cx + Math.cos(a) * (r + 10), y2 = cy + Math.sin(a) * (r + 10);
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  }).join('');
  return `<g stroke="#ffc24a" stroke-width="3.2" stroke-linecap="round">${rays}</g><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#wi-sun)"/>`;
};
const moon = (cx = 30, cy = 32, r = 17) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#wi-moon)" mask="url(#wi-crescent)"/>`;

const cloud = (dark = false, dy = 0) =>
  `<path d="${CLOUD}" transform="translate(0 ${dy})" fill="url(#${dark ? 'wi-dark' : 'wi-cloud'})"/>`;

const drops = (n = 3, color = '#6cc0ff', short = false) =>
  Array.from({ length: n }, (_, i) => {
    const x = 22 + i * 10;
    return `<line x1="${x}" y1="${short ? 50 : 48}" x2="${x - 4}" y2="${short ? 56 : 60}" stroke="${color}" stroke-width="3.2" stroke-linecap="round"/>`;
  }).join('');

const flakes = () =>
  [[22, 52], [32, 58], [42, 52]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#fff" stroke="#cfe3ff" stroke-width="1"/>`).join('');

export function icon(code, isDay = true, cls = 'wi') {
  let body;
  const small = (g) => `<g transform="translate(-6 -8) scale(.75)">${g}</g>`;
  switch (true) {
    case code === 0:
      body = isDay ? sun() : moon(); break;
    case code === 1:
      body = isDay ? sun() + `<path d="M30 56a7 7 0 0 1-1-13.9A9.5 9.5 0 0 1 47 39a7.5 7.5 0 0 1 2 17z" fill="url(#wi-cloud)" opacity=".95"/>`
                   : moon() + `<path d="M30 56a7 7 0 0 1-1-13.9A9.5 9.5 0 0 1 47 39a7.5 7.5 0 0 1 2 17z" fill="url(#wi-cloud)" opacity=".85"/>`;
      break;
    case code === 2:
      body = small(isDay ? sun() : moon()) + cloud(false, 4); break;
    case code === 3:
      body = `<path d="${CLOUD}" transform="translate(10 -8) scale(.8)" fill="url(#wi-dark)"/>` + cloud(false, 4); break;
    case code === 45 || code === 48:
      body = cloud(false, -6) + `<g stroke="#e8eef5" stroke-width="3.2" stroke-linecap="round"><line x1="12" y1="52" x2="52" y2="52"/><line x1="18" y1="59" x2="46" y2="59"/></g>`; break;
    case code >= 51 && code <= 57:
      body = cloud(false, -8) + drops(3, '#8fd0ff', true); break;
    case (code >= 61 && code <= 67) || (code >= 80 && code <= 82):
      body = (code === 80 && isDay ? small(sun()) : '') + cloud(code >= 65 && code !== 80, -8) + drops(3); break;
    case (code >= 71 && code <= 77) || code === 85 || code === 86:
      body = cloud(false, -8) + flakes(); break;
    case code >= 95:
      body = cloud(true, -8) + `<path d="M34 40 24 54h8l-4 10 12-16h-8l4-8z" fill="#ffd24a" stroke="#ffb020" stroke-width="1" stroke-linejoin="round"/>` + (code > 95 ? `<circle cx="16" cy="54" r="2.5" fill="#e6f2ff"/><circle cx="48" cy="56" r="2.5" fill="#e6f2ff"/>` : '');
      break;
    default:
      body = cloud();
  }
  return `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true">${DEFS}${body}</svg>`;
}
