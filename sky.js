// Skye — animated sky renderer (canvas). Rain, snow, stars, drifting clouds, fog and lightning.

const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

const TINTS = {
  light: [255, 255, 255],
  grey: [214, 221, 230],
  night: [112, 122, 150],
  storm: [58, 64, 80],
  golden: [255, 210, 190],
};

export const SKY_PRESETS = {
  'clear-day':    { clouds: 2,  tint: 'light',  cloudAlpha: .45, orb: 'sun' },
  'clear-night':  { clouds: 1,  tint: 'night',  cloudAlpha: .22, orb: 'moon', stars: 1 },
  'golden':       { clouds: 4,  tint: 'golden', cloudAlpha: .55, orb: 'sunset' },
  'partly-day':   { clouds: 6,  tint: 'light',  cloudAlpha: .8,  orb: 'sun' },
  'partly-night': { clouds: 5,  tint: 'night',  cloudAlpha: .5,  orb: 'moon', stars: .55 },
  'cloudy-day':   { clouds: 11, tint: 'grey',   cloudAlpha: .75 },
  'cloudy-night': { clouds: 10, tint: 'night',  cloudAlpha: .55 },
  'fog-day':      { clouds: 4,  tint: 'light',  cloudAlpha: .5,  fog: 1 },
  'fog-night':    { clouds: 4,  tint: 'night',  cloudAlpha: .4,  fog: .7 },
  'rain-day':     { clouds: 10, tint: 'grey',   cloudAlpha: .6,  rain: 1 },
  'rain-night':   { clouds: 9,  tint: 'night',  cloudAlpha: .5,  rain: 1 },
  'snow-day':     { clouds: 7,  tint: 'light',  cloudAlpha: .7,  snow: 1 },
  'snow-night':   { clouds: 6,  tint: 'night',  cloudAlpha: .45, snow: 1 },
  'storm':        { clouds: 11, tint: 'storm',  cloudAlpha: .85, rain: 1.25, lightning: 1 },
};

export class Sky {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cfg = { ...SKY_PRESETS['clear-day'], intensity: 1, wind: 0 };
    this.stars = []; this.drops = []; this.flakes = []; this.clouds = []; this.fogs = [];
    this.sprites = new Map();
    this.flash = 0; this.bolt = null; this.nextBolt = performance.now() + 2500;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.last = performance.now();
    addEventListener('resize', () => { clearTimeout(this._rt); this._rt = setTimeout(() => this.resize(), 120); });
    this.resize();
    requestAnimationFrame(this.frame);
  }

  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = innerWidth; this.h = innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.populate();
  }

  /** @param {{preset:string, intensity?:number, wind?:number}} opts  wind: -1..1 (sign = direction) */
  set({ preset, intensity = 1, wind = 0 }) {
    const base = SKY_PRESETS[preset] || SKY_PRESETS['clear-day'];
    this.cfg = { ...base, intensity, wind };
    this.populate();
  }

  populate() {
    const { w, h, cfg } = this;
    const area = Math.max(.35, (w * h) / (1440 * 900));
    const k = cfg.intensity;

    this.stars = cfg.stars
      ? Array.from({ length: Math.round(260 * area * cfg.stars) }, () => ({
          x: rand(w), y: Math.pow(rand(), 1.6) * h * .8, r: rand(.3, 1.3), p: rand(Math.PI * 2), s: rand(.6, 2.2),
        }))
      : [];

    const rainCount = cfg.rain ? Math.round((90 + 520 * k) * area * cfg.rain) : 0;
    this.drops = Array.from({ length: rainCount }, () => this.newDrop(true));

    const snowCount = cfg.snow ? Math.round((60 + 340 * k) * area) : 0;
    this.flakes = Array.from({ length: snowCount }, () => this.newFlake(true));

    const n = cfg.clouds;
    this.clouds = Array.from({ length: n }, (_, i) => {
      const s = rand(.7, 1.6);
      return {
        x: rand(-500, w), y: rand(-140, h * (cfg.orb === 'sunset' ? .5 : .42)), s,
        v: rand(5, 14) * (0.6 + s * .4), sprite: i % 4,
        a: rand(.65, 1),
      };
    }).sort((a, b) => a.s - b.s);

    this.fogs = cfg.fog
      ? Array.from({ length: 7 }, (_, i) => ({ y: h * (.3 + i * .11), x: rand(-w, 0), v: rand(8, 22), a: rand(.18, .32) * cfg.fog, hgt: rand(120, 220) }))
      : [];
  }

  newDrop(anywhere) {
    const { w, h } = this;
    const v = rand(900, 1400);
    return { x: rand(-100, w + 100), y: anywhere ? rand(h) : rand(-200, -20), v, len: rand(12, 26) * (v / 1100), a: rand(.25, .6) };
  }

  newFlake(anywhere) {
    const { w, h } = this;
    const r = Math.pow(rand(), 2) * 3 + .8;
    return { x: rand(w), y: anywhere ? rand(h) : rand(-40, -5), r, v: 22 + r * 16, p: rand(Math.PI * 2), sw: rand(.6, 1.6) };
  }

  sprite(tint, idx) {
    const key = tint + idx;
    if (this.sprites.has(key)) return this.sprites.get(key);
    const W = 640, H = 300;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const [r, gg, b] = TINTS[tint];
    // seeded-ish puffs so each sprite looks different
    let seed = idx * 9301 + 49297;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const puffs = 16 + idx * 3;
    for (let i = 0; i < puffs; i++) {
      const t = i / puffs;
      const px = 90 + t * (W - 180) + (rnd() - .5) * 60;
      const py = H * .62 - Math.sin(t * Math.PI) * (50 + rnd() * 40) + (rnd() - .5) * 30;
      const pr = 50 + Math.sin(t * Math.PI) * 55 + rnd() * 35;
      const grad = g.createRadialGradient(px, py, 0, px, py, pr);
      grad.addColorStop(0, `rgba(${r},${gg},${b},.55)`);
      grad.addColorStop(.55, `rgba(${r},${gg},${b},.28)`);
      grad.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      g.fillStyle = grad;
      g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
    }
    this.sprites.set(key, c);
    return c;
  }

  makeBolt() {
    const { w, h } = this;
    let x = rand(w * .15, w * .85), y = -10;
    const pts = [[x, y]];
    while (y < h * rand(.45, .75)) {
      x += rand(-40, 40); y += rand(20, 55);
      pts.push([x, y]);
    }
    return pts;
  }

  frame = (now) => {
    const still = this.motion.matches;
    const dt = still ? 0 : Math.min((now - this.last) / 1000, .05);
    this.last = now;
    const { ctx, w, h, cfg } = this;
    const t = now / 1000;
    ctx.clearRect(0, 0, w, h);

    // Stars
    if (this.stars.length) {
      ctx.fillStyle = '#fff';
      for (const s of this.stars) {
        ctx.globalAlpha = still ? .7 : .35 + .65 * Math.abs(Math.sin(t * s.s * .6 + s.p));
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Clouds
    const windMul = 1 + Math.abs(cfg.wind) * 3;
    const dir = cfg.wind < 0 ? -1 : 1;
    for (const c of this.clouds) {
      const img = this.sprite(cfg.tint, c.sprite);
      const cw = img.width * c.s, ch = img.height * c.s;
      c.x += c.v * windMul * dir * dt;
      if (dir > 0 && c.x > w + 40) c.x = -cw - rand(200);
      if (dir < 0 && c.x < -cw - 40) c.x = w + rand(200);
      ctx.globalAlpha = cfg.cloudAlpha * c.a;
      ctx.drawImage(img, c.x, c.y, cw, ch);
    }
    ctx.globalAlpha = 1;

    // Fog banks
    for (const f of this.fogs) {
      f.x += f.v * dt;
      if (f.x > 0) f.x -= w;
      const grad = ctx.createLinearGradient(0, f.y - f.hgt / 2, 0, f.y + f.hgt / 2);
      const col = cfg.tint === 'night' ? '150,160,175' : '255,255,255';
      grad.addColorStop(0, `rgba(${col},0)`);
      grad.addColorStop(.5, `rgba(${col},${f.a})`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(f.x, f.y - f.hgt / 2, w * 2, f.hgt);
    }

    // Rain
    if (this.drops.length) {
      const slant = cfg.wind * .35;
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = cfg.tint === 'light' || cfg.tint === 'grey' ? 'rgba(225,235,248,.55)' : 'rgba(170,190,215,.5)';
      ctx.beginPath();
      for (const d of this.drops) {
        d.y += d.v * dt; d.x += d.v * slant * dt;
        if (d.y > h + 20 || d.x < -120 || d.x > w + 120) Object.assign(d, this.newDrop(false));
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * slant, d.y - d.len);
      }
      ctx.stroke();
    }

    // Snow
    if (this.flakes.length) {
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath();
      for (const f of this.flakes) {
        f.y += f.v * dt;
        f.x += (Math.sin(t * f.sw + f.p) * 18 + cfg.wind * 60) * dt;
        if (f.y > h + 10) Object.assign(f, this.newFlake(false));
        if (f.x > w + 10) f.x = -10; else if (f.x < -10) f.x = w + 10;
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Lightning
    if (cfg.lightning && !still) {
      if (now > this.nextBolt) {
        this.flash = 1;
        this.bolt = Math.random() < .6 ? this.makeBolt() : null;
        this.nextBolt = now + rand(3500, 10000);
        this.reflash = now + rand(90, 180);
      }
      if (this.reflash && now > this.reflash) { this.flash = Math.max(this.flash, .8); this.reflash = 0; }
      if (this.flash > 0) {
        ctx.fillStyle = `rgba(220,225,255,${this.flash * .28})`;
        ctx.fillRect(0, 0, w, h);
        if (this.bolt) {
          ctx.strokeStyle = `rgba(255,255,255,${this.flash})`;
          ctx.shadowColor = 'rgba(180,200,255,.9)'; ctx.shadowBlur = 18;
          ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
          ctx.beginPath();
          this.bolt.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
        this.flash -= dt * 3.2;
      }
    }

    requestAnimationFrame(this.frame);
  };
}
