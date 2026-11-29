/**
 * cube-loader.js
 * «Думающий» лоадер: оранжевый изометрический куб появляется с разворотом,
 * из него расходятся 5 лучей разной длины и ритма, по лучам бегут искры
 * и у кончиков рассыпаются звёздной пылью.
 *
 * Без зависимостей · Canvas 2D · работает в любом фреймворке (и в SSR: window трогается только в конструкторе).
 *
 *   import { CubeLoader } from './cube-loader.js';
 *   const loader = new CubeLoader(document.querySelector('#thinking'));
 *   loader.start();        // пользователь отправил запрос
 *   await loader.stop();   // ответ готов: куб сворачивается, промис резолвится, когда он исчез
 *   loader.destroy();      // при размонтировании
 */

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const DEG = Math.PI / 180;
const ISO_YAW = Math.PI / 4;
const ISO_PITCH = Math.atan(1 / Math.SQRT2); // 35.26° — классическая изометрия
const HEX_K = Math.sqrt(8 / 3); // радиус шестиугольника / половина ребра куба

const TURN_DUR = 1.05; // четверть-оборот «в раздумье»
const TURN_GAP = 1.35; // пауза между оборотами
const LIGHT = norm([-0.45, 0.8, 0.55]);
const EDGE_SIL = 1;
const EDGE_INNER = 0.5;
const EDGE_HIDDEN = 0.16;

/** Лучи по умолчанию. angle — градусы (0 = вправо, по часовой), length — доля доступного радиуса,
 *  period/wobble — «дыхание» длины, every — пауза между искрами (с), travel — полёт искры (с), burst — искр за раз. */
export const DEFAULT_LINES = [
  { angle: -132, length: 0.97, period: 3.2, wobble: 0.1, every: 0.85, travel: 1.15, burst: 1 },
  { angle: -70, length: 0.9, period: 2.4, wobble: 0.14, every: 1.3, travel: 0.85, burst: 2 },
  { angle: 10, length: 0.9, period: 4.0, wobble: 0.09, every: 0.6, travel: 1.3, burst: 1 },
  { angle: 72, length: 0.95, period: 2.9, wobble: 0.13, every: 1.0, travel: 0.9, burst: 1 },
  { angle: 160, length: 0.95, period: 3.6, wobble: 0.16, every: 1.55, travel: 1.0, burst: 3 },
];

const DEFAULTS = {
  color: '#FF5F00', // основной ярко-оранжевый
  colorDeep: '#662600', // тёмный оттенок того же оранжевого для дальних граней
  colorSpark: '#FFF4EA', // почти белый для искр
  intro: 'spin', // 'spin' — разворот, 'unfold' — сборка из развёртки
  tips: 'arrow', // 'arrow' | 'dot' | 'none'
  cubeSize: 'auto', // радиус шестиугольника в px или 'auto'
  lines: DEFAULT_LINES,
  grid: true, // точечная сетка и перекрестие
  orbit: true, // пунктирная орбита и дальнее кольцо
  turns: true, // четверть-обороты куба во время ожидания
  speed: 1,
  padding: 30,
  maxDpr: 2,
  reducedMotion: 'auto', // 'auto' (по настройке ОС) | true | false
};

// ── геометрия куба ────────────────────────────────────────────────────────────
const CUBE = [
  [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
  [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
];
// вершины по часовой снаружи → нормаль наружу; h — шарнир развёртки (точка и ось)
const FACES = [
  { id: 'bottom', v: [0, 1, 5, 4], n: [0, -1, 0] },
  { id: 'front', v: [4, 5, 6, 7], n: [0, 0, 1], h: { c: [0, -1, 1], k: [1, 0, 0] } },
  { id: 'right', v: [5, 1, 2, 6], n: [1, 0, 0], h: { c: [1, -1, 0], k: [0, 0, -1] } },
  { id: 'back', v: [1, 0, 3, 2], n: [0, 0, -1], h: { c: [0, -1, -1], k: [-1, 0, 0] } },
  { id: 'left', v: [0, 4, 7, 3], n: [-1, 0, 0], h: { c: [-1, -1, 0], k: [0, 0, 1] } },
  { id: 'top', v: [3, 7, 6, 2], n: [0, 1, 0], h: { c: [0, 1, -1], k: [-1, 0, 0] } },
];
const HINGED = new Set(['0-1', '0-2', '0-3', '0-4', '3-5']);
const EDGES = FACES.map((F, i) =>
  F.v.map((a, e) => {
    const b = F.v[(e + 1) % 4];
    const j = FACES.findIndex((G, gi) => gi !== i && G.v.includes(a) && G.v.includes(b));
    return { j, hinge: HINGED.has(`${Math.min(i, j)}-${Math.max(i, j)}`) };
  })
);
const FOLDED = { front: 1, right: 1, back: 1, left: 1, top: 1 };

// ── мелкие помощники ─────────────────────────────────────────────────────────
function clamp(v, a = 0, b = 1) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function prog(t, start, dur) { return clamp((t - start) / dur); }
function smooth(a, b, t) { const x = clamp((t - a) / (b - a)); return x * x * (3 - 2 * x); }
function outCubic(t) { return 1 - (1 - t) ** 3; }
function inCubic(t) { return t * t * t; }
function inOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; }
function outBack(t, s = 1.70158) { return 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2; }
function inBack(t, s = 1.70158) { return (s + 1) * t * t * t - s * t * t; }
function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) * 2; }
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function rotAxis(p, c, k, ang) {
  const v = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  const cs = Math.cos(ang), sn = Math.sin(ang), kv = cross(k, v), kd = dot(k, v) * (1 - cs);
  return [c[0] + v[0] * cs + kv[0] * sn + k[0] * kd, c[1] + v[1] * cs + kv[1] * sn + k[1] * kd, c[2] + v[2] * cs + kv[2] * sn + k[2] * kd];
}
const ORIGIN = [0, 0, 0];
function hinge(f, H, amount) {
  const a = (1 - amount) * HALF_PI;
  if (a < 1e-4) return f;
  return { pts: f.pts.map((p) => rotAxis(p, H.c, H.k, a)), n: rotAxis(f.n, ORIGIN, H.k, a) };
}
function mix(a, b, t) { return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)); }
function rgba(c, a) { return `rgba(${c[0]},${c[1]},${c[2]},${clamp(a).toFixed(3)})`; }
function parseColor(str) {
  const cx = document.createElement('canvas').getContext('2d');
  cx.fillStyle = '#000';
  cx.fillStyle = String(str);
  const s = cx.fillStyle;
  if (s[0] === '#') { const n = parseInt(s.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const m = s.match(/[\d.]+/g) || [0, 0, 0];
  return [+m[0], +m[1], +m[2]];
}
function glowSprite(rgb) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, rgba(rgb, 1));
  r.addColorStop(0.22, rgba(rgb, 0.45));
  r.addColorStop(0.55, rgba(rgb, 0.1));
  r.addColorStop(1, rgba(rgb, 0));
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return c;
}

export class CubeLoader {
  /**
   * @param {HTMLElement} container — блок, который лоадер заполнит целиком (задайте ему высоту)
   * @param {Partial<typeof DEFAULTS>} [options]
   */
  constructor(container, options = {}) {
    if (!container) throw new Error('CubeLoader: нужен контейнер');
    this.el = container;
    this.o = { ...DEFAULTS, ...options };
    const canvas = (this.canvas = document.createElement('canvas'));
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    container.appendChild(canvas);
    this.ctx = canvas.getContext('2d');

    const white = [255, 255, 255];
    const a = parseColor(this.o.color), s = parseColor(this.o.colorSpark);
    this._c = {
      a, s,
      d: parseColor(this.o.colorDeep),
      peach: mix(a, white, 0.16),
      dust: [s, mix(s, a, 0.35), mix(a, white, 0.3), a, a],
    };
    this._sprite = glowSprite(a);

    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this._reduced = this.o.reducedMotion === 'auto' ? !!(mq && mq.matches) : !!this.o.reducedMotion;

    this._phase = 'hidden';
    this._t = 0;
    this._ot = 0;
    this._comets = [];
    this._dust = [];
    this._lines = (this.o.lines || DEFAULT_LINES).map((cfg, i) => ({
      cfg, i, rad: cfg.angle * DEG, dx: 1, dy: 0, base: 0, len: 0, vis: 0, grow: 0, snap: 0, next: 0, flash: 0,
      ph: Math.random() * TAU,
    }));
    this._raf = 0;
    this._tick = this._tick.bind(this);
    this._W = 0;
    this._H = 0;

    if (typeof ResizeObserver === 'function') {
      this._ro = new ResizeObserver(() => this._resize());
      this._ro.observe(container);
    } else {
      this._onWinResize = () => this._resize();
      addEventListener('resize', this._onWinResize);
    }
    this._resize();
  }

  /** true, пока куб на экране (включая анимацию сворачивания) */
  get visible() { return this._phase !== 'hidden'; }
  /** 'hidden' | 'intro' | 'loop' | 'outro' */
  get phase() { return this._phase; }

  /** Показать лоадер: куб разворачивается, лучи вырастают, дальше — цикл, пока не вызван stop(). */
  start() {
    if (this._phase === 'intro' || this._phase === 'loop') return this;
    if (this._resolveHidden) { this._resolveHidden(); this._resolveHidden = null; }
    const unfold = this.o.intro === 'unfold' && !this._reduced;
    this._introDur = this._reduced ? 0.4 : unfold ? 1.75 : 1.15;
    this._flashT = this._reduced ? -9 : unfold ? 1.5 : 0.9;
    this._linesT = this._reduced ? 0.1 : unfold ? 1.42 : 0.8;
    this._outroDur = this._reduced ? 0.35 : 0.95;
    this._phase = 'intro';
    this._t = 0;
    this._ot = 0;
    this._turnBase = 0;
    this._turnYaw = 0;
    this._turnP = 0;
    this._turnStart = null;
    this._comets.length = 0;
    for (const L of this._lines) { L.next = 0.02 + L.i * 0.09; L.first = true; L.flash = 0; L.grow = 0; L.vis = 0; }
    this._run();
    return this;
  }

  /** Свернуть лоадер. Промис резолвится, когда куб полностью исчез (~0.95 с). */
  stop() {
    if (this._phase === 'hidden') return Promise.resolve();
    if (this._phase === 'outro') return this._hiddenP;
    this._snap = this._cubeState();
    for (const L of this._lines) L.snap = L.len > 0 ? L.vis / L.len : 0;
    // искры, что были в полёте, рассыпаются там, где их застала остановка
    for (const c of this._comets) {
      if (c.u <= 0) continue;
      const p = this._cometPos(c);
      this._burst(p[0], p[1], c.L.dx, c.L.dy, 6, 26);
    }
    this._comets.length = 0;
    this._phase = 'outro';
    this._ot = 0;
    this._hiddenP = new Promise((r) => { this._resolveHidden = r; });
    this._run();
    return this._hiddenP;
  }

  /** Снять обработчики и убрать canvas. */
  destroy() {
    cancelAnimationFrame(this._raf);
    this._raf = 0;
    if (this._ro) this._ro.disconnect();
    if (this._onWinResize) removeEventListener('resize', this._onWinResize);
    this.canvas.remove();
    this._phase = 'hidden';
    if (this._resolveHidden) { this._resolveHidden(); this._resolveHidden = null; }
  }

  // ── цикл ────────────────────────────────────────────────────────────────────
  _run() {
    if (this._raf) return;
    this._last = performance.now();
    this._raf = requestAnimationFrame(this._tick);
  }

  _tick(now) {
    this._raf = 0;
    let dt = (now - this._last) / 1000;
    this._last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    this._update(dt * this.o.speed);
    this._draw();
    if (this._phase !== 'hidden' || this._dust.length) this._raf = requestAnimationFrame(this._tick);
  }

  _update(dt) {
    this._stepDust(dt);
    if (this._phase === 'hidden') return;
    this._t += dt;
    const T = this._t;
    if (this._phase === 'intro' && T >= this._introDur) this._phase = 'loop';
    if (this._phase === 'outro') {
      this._ot += dt;
      if (this._ot >= this._outroDur) {
        this._phase = 'hidden';
        const r = this._resolveHidden;
        this._resolveHidden = null;
        if (r) r();
        return;
      }
    }
    const outro = this._phase === 'outro';

    // четверть-обороты, пока идёт «размышление»
    this._turnP = 0;
    if (this._phase === 'loop' && this.o.turns && !this._reduced) {
      if (this._turnStart == null) this._turnStart = T + 0.5;
      const tp = prog(T, this._turnStart, TURN_DUR);
      this._turnP = tp;
      this._turnYaw = this._turnBase + HALF_PI * inOutCubic(tp);
      if (tp >= 1) { this._turnBase += HALF_PI; this._turnStart = T + TURN_GAP; this._turnP = 0; }
    }

    // лучи: рост, «дыхание» длины, выпуск искр
    for (const L of this._lines) {
      const c = L.cfg;
      L.len = L.base * (1 + (this._reduced ? 0 : c.wobble || 0) * Math.sin((TAU * T) / (c.period || 3) + L.ph));
      if (!outro) L.grow = outCubic(prog(T, this._linesT + L.i * 0.085, this._reduced ? 0.3 : 0.55));
      const k = outro ? L.snap * (1 - inCubic(prog(this._ot, L.i * 0.035, 0.3))) : L.grow;
      L.vis = L.len * k;
      L.flash = Math.max(0, L.flash - dt * 4.5);
      if (!outro && !this._reduced && L.grow > 0.6) {
        L.next -= dt;
        if (L.next <= 0) {
          // первая искра стартует ещё на растущем луче и летит чуть быстрее, чтобы пыль появилась уже к ~1,8 с
          const travel = (c.travel || 1) * (L.first ? 0.8 : 1);
          L.first = false;
          for (let b = 0; b < (c.burst || 1); b++) {
            this._comets.push({ L, u: (-b * 0.16) / travel, travel: travel * (0.92 + Math.random() * 0.16), size: 1.5 + Math.random() * 0.6, shed: 0 });
          }
          L.next = (c.every || 1) * (0.7 + Math.random() * 0.6);
        }
      }
    }

    // искры: летят к кончику, у самого кончика осыпаются и взрываются пылью
    for (let i = this._comets.length - 1; i >= 0; i--) {
      const c = this._comets[i];
      c.u += dt / c.travel;
      if (c.u <= 0) continue;
      const L = c.L;
      if (c.u >= 1) {
        this._burst(this._cx + L.dx * L.vis, this._cy + L.dy * L.vis, L.dx, L.dy, 16 + ((Math.random() * 10) | 0), 50, 1.1);
        L.flash = 1;
        this._comets.splice(i, 1);
        continue;
      }
      if (c.u > 0.8) {
        c.shed += dt * 60;
        while (c.shed >= 1) {
          c.shed -= 1;
          const p = this._cometPos(c);
          this._burst(p[0], p[1], -L.dx, -L.dy, 1, 10, 2.2);
        }
      }
    }
  }

  _cometPos(c) {
    const u = clamp(c.u);
    const s = 0.45 * u + 0.55 * inOutCubic(u);
    const d = s * c.L.vis;
    return [this._cx + c.L.dx * d, this._cy + c.L.dy * d, d];
  }

  _burst(x, y, dx, dy, n, speed, spread = 0.95) {
    if (this._dust.length > 700) return;
    const base = Math.atan2(dy, dx);
    for (let k = 0; k < n; k++) {
      const a = base + gauss() * spread;
      const v = speed * (0.2 + Math.random() * 0.95);
      this._dust.push({
        x, y,
        vx: Math.cos(a) * v + gauss() * 6,
        vy: Math.sin(a) * v + gauss() * 6,
        age: 0,
        life: 0.6 + Math.random() * 1.0,
        r: 0.5 + Math.random() ** 2 * 1.4,
        c: this._c.dust[(Math.random() * this._c.dust.length) | 0],
        tw: 9 + Math.random() * 24,
        ph: Math.random() * TAU,
        g: Math.random() < 0.18,
      });
    }
  }

  _stepDust(dt) {
    const D = this._dust, drag = Math.exp(-2.2 * dt);
    for (let i = D.length - 1; i >= 0; i--) {
      const p = D[i];
      p.age += dt;
      if (p.age >= p.life) { D[i] = D[D.length - 1]; D.pop(); continue; }
      p.vx = p.vx * drag + gauss() * 22 * dt;
      p.vy = p.vy * drag + gauss() * 22 * dt - 5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  // ── состояние куба во времени ───────────────────────────────────────────────
  _cubeState() {
    const T = this._t;
    const st = { yaw: ISO_YAW + this._turnYaw, pitch: ISO_PITCH, scale: 1, persp: 0, fold: FOLDED, trace: 1, fill: 1, alpha: 1, two: 0, core: 1, decor: 1, flash: 0 };
    if (this._phase === 'outro') {
      const s = this._snap, ot = this._ot;
      if (this._reduced) {
        const a = 1 - prog(ot, 0, 0.3);
        return { ...s, alpha: s.alpha * a, core: s.core * a, decor: s.decor * a, flash: 0 };
      }
      const q = prog(ot, 0.16, 0.56);
      return {
        ...s,
        yaw: s.yaw - 1.25 * Math.PI * inCubic(q),
        pitch: lerp(s.pitch, HALF_PI, inCubic(q)),
        scale: s.scale * Math.max(0, 1 - inBack(q, 2.2)),
        persp: lerp(s.persp, 0.18, q),
        alpha: s.alpha * (1 - prog(ot, 0.55, 0.2)),
        core: s.core * (1 - prog(ot, 0.74, 0.2)),
        decor: s.decor * (1 - smooth(0.1, 0.7, ot)),
        flash: Math.sin(Math.PI * prog(ot, 0.5, 0.36)),
      };
    }
    if (this._reduced) {
      st.alpha = st.core = st.decor = prog(T, 0, 0.35);
      return st;
    }
    st.decor = smooth(0.1, this._introDur + 0.2, T);
    st.flash = Math.sin(Math.PI * prog(T, this._flashT - 0.06, 0.42));
    if (T < this._introDur) {
      const p = clamp(T / this._introDur);
      if (this.o.intro === 'unfold') {
        // сборка из развёртки: крест из шести граней складывается в коробку и поворачивается в изометрию
        st.fold = {
          front: inOutCubic(prog(p, 0.12, 0.34)),
          right: inOutCubic(prog(p, 0.19, 0.34)),
          back: inOutCubic(prog(p, 0.26, 0.34)),
          left: inOutCubic(prog(p, 0.33, 0.34)),
          top: inOutCubic(prog(p, 0.55, 0.3)),
        };
        st.pitch = lerp(HALF_PI, ISO_PITCH, inOutCubic(prog(p, 0.22, 0.68)));
        st.yaw = lerp(HALF_PI, ISO_YAW, inOutCubic(prog(p, 0.08, 0.84)));
        st.scale = lerp(0.84, 1, outCubic(prog(p, 0.35, 0.65)));
        st.persp = 0.09 * Math.sin(Math.PI * prog(p, 0.1, 0.85));
        st.trace = prog(p, 0, 0.3);
        st.fill = smooth(0.05, 0.45, p);
        st.alpha = prog(p, 0, 0.06);
        st.two = 1 - smooth(0.6, 0.92, p);
        st.core = smooth(0.7, 0.95, p);
      } else {
        // разворот: плоский ромб раскручивается, наклоняется и «раскрывается» в объёмный куб
        st.yaw = ISO_YAW - 1.5 * Math.PI * (1 - outCubic(p));
        st.pitch = lerp(HALF_PI, ISO_PITCH, inOutCubic(clamp(p / 0.88)));
        st.scale = lerp(0.12, 1, outBack(clamp(p / 0.92), 1.5));
        st.persp = 0.22 * (1 - outCubic(p));
        st.trace = clamp(p / 0.6);
        st.fill = smooth(0.25, 0.85, p);
        st.alpha = clamp(p / 0.1);
        st.core = clamp(p / 0.2);
      }
      return st;
    }
    st.persp = 0.1 * Math.sin(Math.PI * this._turnP);
    st.scale = 1 + 0.012 * Math.sin(T * 2.2);
    return st;
  }

  _computeFaces(st) {
    const s = this._h * st.scale, cx = this._cx, cy = this._cy, persp = st.persp;
    const cyw = Math.cos(st.yaw), syw = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
    const rot = (p) => {
      const x1 = p[0] * cyw + p[2] * syw, z1 = -p[0] * syw + p[2] * cyw;
      return [x1, p[1] * cp - z1 * sp, p[1] * sp + z1 * cp];
    };
    const fold = st.fold;
    const folded = FACES.map((F) => {
      let f = { pts: F.v.map((vi) => CUBE[vi]), n: F.n };
      if (F.id === 'top') { f = hinge(f, F.h, fold.top); f = hinge(f, FACES[3].h, fold.back); }
      else if (F.h) f = hinge(f, F.h, fold[F.id]);
      return f;
    });
    // центр масс развёртки держим в центре сцены (у собранного куба он и так в нуле)
    const mc = [0, 0, 0];
    for (const f of folded) for (const p of f.pts) for (let k = 0; k < 3; k++) mc[k] += p[k] / 24;
    const faces = FACES.map((F, i) => {
      const f = folded[i];
      let z = 0;
      const scr = f.pts.map((p0) => {
        const r = rot([p0[0] - mc[0], p0[1] - mc[1], p0[2] - mc[2]]);
        const k = s / Math.max(0.35, 1 - r[2] * persp);
        z += r[2];
        return [cx + r[0] * k, cy - r[1] * k];
      });
      const n = rot(f.n);
      const front = smooth(-0.14, 0.14, n[2]);
      const nl = dot(n, LIGHT);
      return {
        i, scr, n, z: z / 4,
        vis: lerp(front, 1, st.two),
        lit: front * Math.max(0, nl) + (1 - front) * Math.max(0, -nl) * 0.7,
        fold: F.id === 'bottom' ? 1 : F.id === 'top' ? Math.min(fold.top, fold.back) : fold[F.id],
      };
    });
    faces.order = faces.slice().sort((a, b) => a.z - b.z);
    return faces;
  }

  // ── отрисовка ───────────────────────────────────────────────────────────────
  _draw() {
    const ctx = this.ctx, d = this._dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this._W) return;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (this._phase !== 'hidden') {
      const st = this._cubeState();
      const faces = this._computeFaces(st);
      this._drawDecor(st);
      this._drawShock();
      this._drawCubePass(faces, st, 0);
      this._drawLines();
      this._drawCore(st);
      this._drawComets();
      this._drawCubePass(faces, st, 1);
    }
    this._drawDust();
  }

  _drawDecor(st) {
    const a = st.decor;
    if (a <= 0.003) return;
    const ctx = this.ctx, cx = this._cx, cy = this._cy, R = this._R, A = this._c.a;
    if (this.o.grid && this._grid) {
      ctx.globalAlpha = a;
      ctx.drawImage(this._grid, 0, 0, this._W, this._H);
      ctx.globalAlpha = 1;
    }
    const pulse = 0.5 + 0.5 * Math.sin(this._t * 2.4);
    const gr = R * 3.4;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, gr);
    g.addColorStop(0, rgba(A, (0.13 + 0.04 * pulse + 0.1 * st.flash) * a));
    g.addColorStop(0.42, rgba(A, 0.04 * a));
    g.addColorStop(1, rgba(A, 0));
    ctx.fillStyle = g;
    ctx.fillRect(cx - gr, cy - gr, gr * 2, gr * 2);
    if (this.o.orbit) {
      ctx.lineWidth = 1;
      ctx.setLineDash([1.5, 5.5]);
      ctx.lineDashOffset = -this._t * 7;
      ctx.strokeStyle = rgba(A, 0.26 * a);
      ctx.beginPath();
      ctx.arc(cx, cy, R * 2.3, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = rgba(A, 0.08 * a);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(this._ay * 0.96, R * 4.3), 0, TAU);
      ctx.stroke();
    }
  }

  _drawShock() {
    const ft = this._t - this._flashT;
    if (this._phase === 'outro' || ft <= 0 || ft >= 1.05) return;
    const ctx = this.ctx;
    for (const [delay, k] of [[0, 1], [0.1, 0.5]]) {
      const qq = clamp((ft - delay) / 0.95);
      if (qq <= 0 || qq >= 1) continue;
      const r = this._R * lerp(1.02, 2.8, outCubic(qq));
      ctx.strokeStyle = rgba(this._c.a, 0.42 * k * (1 - qq) ** 1.8);
      ctx.lineWidth = 0.5 + 0.9 * (1 - qq);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = -HALF_PI + (i * Math.PI) / 3;
        const x = this._cx + Math.cos(ang) * r, y = this._cy + Math.sin(ang) * r;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  _drawCubePass(faces, st, pass) {
    const ctx = this.ctx, C = this._c, a0 = st.alpha;
    if (a0 <= 0.003 || st.scale <= 0.001) return;
    const breathe = 0.9 + 0.1 * Math.sin(this._t * 5.2);
    // грани
    if (st.fill > 0) {
      for (const f of faces.order) {
        const amt = (pass ? f.vis : 1 - f.vis) * st.fill * a0;
        if (amt < 0.01) continue;
        const P = f.scr;
        let iMin = 0, best = Infinity;
        for (let i = 0; i < 4; i++) { const sc = P[i][0] * 0.6 + P[i][1]; if (sc < best) { best = sc; iMin = i; } }
        const p0 = P[iMin], p1 = P[(iMin + 2) % 4];
        const col = pass ? C.a : C.d;
        const A = amt * breathe * (pass ? 0.04 + 0.44 * f.lit ** 1.2 : 0.13 + 0.08 * f.lit);
        const g = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
        g.addColorStop(0, rgba(col, A * 1.4));
        g.addColorStop(1, rgba(col, A * 0.4));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(P[0][0], P[0][1]);
        for (let i = 1; i < 4; i++) ctx.lineTo(P[i][0], P[i][1]);
        ctx.closePath();
        ctx.fill();
      }
    }
    // рёбра: силуэт ярко, внутренние мягче, задние — пунктиром
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (pass) {
      ctx.shadowColor = rgba(C.a, 0.85);
      ctx.shadowBlur = 9 * this._dpr;
    } else {
      ctx.setLineDash([2, 3]);
    }
    for (const f of faces.order) {
      const tf = clamp(st.trace * 1.3 - f.i * 0.06);
      if (tf <= 0) continue;
      for (let e = 0; e < 4; e++) {
        const part = clamp(tf * 4 - e);
        if (part <= 0) break;
        const E = EDGES[f.i][e], g = faces[E.j];
        const vi = f.vis, vj = g.vis;
        const attached = E.hinge ? 1 : smooth(0.9, 1, Math.min(f.fold, g.fold));
        const ef = lerp(vi, Math.max(vi, vj), attached);
        if ((ef >= 0.5 ? 1 : 0) !== pass) continue;
        const solo = vi * EDGE_SIL + (1 - vi) * EDGE_HIDDEN;
        const both = vi * vj * EDGE_INNER + (vi * (1 - vj) + vj * (1 - vi)) * EDGE_SIL + (1 - vi) * (1 - vj) * EDGE_HIDDEN;
        const alpha = lerp(solo, 1 - Math.sqrt(1 - both), attached) * a0;
        if (alpha < 0.01) continue;
        const p = f.scr[e], q = f.scr[(e + 1) % 4];
        const lit = Math.max(f.lit, g.lit * attached);
        ctx.strokeStyle = pass ? rgba(mix(C.a, C.s, 0.2 * lit), alpha) : rgba(mix(C.d, C.a, 0.6), alpha * 1.3);
        ctx.lineWidth = pass ? 1.35 : 1;
        ctx.beginPath();
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(lerp(p[0], q[0], part), lerp(p[1], q[1], part));
        ctx.stroke();
      }
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.setLineDash([]);
  }

  _drawLines() {
    const ctx = this.ctx, C = this._c, cx = this._cx, cy = this._cy, R = this._R, tips = this.o.tips;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const L of this._lines) {
      const len = L.vis;
      if (len < 1) continue;
      const x2 = cx + L.dx * len, y2 = cy + L.dy * len;
      const s1 = clamp((R * 0.3) / len, 0.01, 0.5);
      const s2 = clamp((R * 1.15) / len, s1 + 0.01, 0.95);
      const g = ctx.createLinearGradient(cx, cy, x2, y2);
      g.addColorStop(0, rgba(C.peach, 0));
      g.addColorStop(s1, rgba(C.peach, 0.3));
      g.addColorStop(s2, rgba(C.peach, 0.82));
      g.addColorStop(1, rgba(C.peach, 0.62 + 0.38 * L.flash));
      ctx.strokeStyle = g;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const tipA = smooth(0.75, 1, L.len > 0 ? len / L.len : 0);
      if (tipA <= 0) continue;
      if (L.flash > 0.01) {
        const gs = 22 * (0.6 + 0.4 * L.flash);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55 * L.flash * tipA;
        ctx.drawImage(this._sprite, x2 - gs / 2, y2 - gs / 2, gs, gs);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.strokeStyle = rgba(mix(C.peach, C.s, L.flash * 0.6), (0.85 + 0.15 * L.flash) * tipA);
      if (tips === 'arrow') {
        const ah = 6, w = 0.46, bx = -L.dx, by = -L.dy, c = Math.cos(w), s = Math.sin(w);
        ctx.beginPath();
        ctx.moveTo(x2 + (bx * c - by * s) * ah, y2 + (bx * s + by * c) * ah);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 + (bx * c + by * s) * ah, y2 + (-bx * s + by * c) * ah);
        ctx.stroke();
      } else if (tips === 'dot') {
        ctx.beginPath();
        ctx.arc(x2, y2, 2.3, 0, TAU);
        ctx.stroke();
      }
    }
  }

  _drawCore(st) {
    const a = st.core * st.alpha;
    if (a <= 0.003) return;
    const ctx = this.ctx, cx = this._cx, cy = this._cy, t = this._t;
    const pulse = 0.5 + 0.5 * Math.sin(t * 5.2);
    const k = Math.max(0.35, Math.min(1, st.scale));
    const gr = this._R * (0.68 + 0.1 * pulse + 0.9 * st.flash) * k;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = a * (0.3 + 0.12 * pulse + 0.45 * st.flash);
    ctx.drawImage(this._sprite, cx - gr, cy - gr, gr * 2, gr * 2);
    ctx.globalAlpha = a;
    ctx.fillStyle = rgba(this._c.s, 1);
    ctx.beginPath();
    ctx.arc(cx, cy, (1.9 + 0.5 * pulse + 2 * st.flash) * k, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  _drawComets() {
    const ctx = this.ctx, C = this._c, R = this._R;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const c of this._comets) {
      if (c.u <= 0) continue;
      const [x, y, d] = this._cometPos(c);
      const L = c.L;
      const a = smooth(0, R * 0.8, d) * (1 - smooth(0.8, 1, c.u) * 0.7);
      if (a <= 0.01) continue;
      const tl = Math.min(d, 26);
      const tx = x - L.dx * tl, ty = y - L.dy * tl;
      const g = ctx.createLinearGradient(tx, ty, x, y);
      g.addColorStop(0, rgba(C.a, 0));
      g.addColorStop(1, rgba(C.peach, 0.85 * a));
      ctx.strokeStyle = g;
      ctx.lineWidth = c.size * 1.1;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(x, y);
      ctx.stroke();
      const gs = 20;
      ctx.globalAlpha = 0.6 * a;
      ctx.drawImage(this._sprite, x - gs / 2, y - gs / 2, gs, gs);
      ctx.globalAlpha = a;
      ctx.fillStyle = rgba(C.s, 1);
      ctx.beginPath();
      ctx.arc(x, y, c.size * (0.55 + 0.45 * (1 - smooth(0.8, 1, c.u))), 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  _drawDust() {
    const D = this._dust;
    if (!D.length) return;
    const ctx = this.ctx;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of D) {
      const k = 1 - p.age / p.life;
      const a = k * k * (0.55 + 0.45 * Math.sin(p.ph + p.age * p.tw));
      if (a <= 0.01) continue;
      if (p.g) {
        // искорка-«звёздочка» с четырьмя лучиками
        const l = p.r * 3.8 * (0.5 + 0.5 * k);
        ctx.strokeStyle = rgba(p.c, a * 0.85);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(p.x - l, p.y);
        ctx.lineTo(p.x + l, p.y);
        ctx.moveTo(p.x, p.y - l);
        ctx.lineTo(p.x, p.y + l);
        ctx.stroke();
      }
      ctx.fillStyle = rgba(p.c, a);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.45 + 0.55 * k), 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // ── размеры ─────────────────────────────────────────────────────────────────
  _resize() {
    const W = this.el.clientWidth, H = this.el.clientHeight;
    // A zero-sized box (collapsed or not laid out yet) draws nothing until it gets a size.
    this._W = W && H ? W : 0;
    this._H = W && H ? H : 0;
    if (!this._W) return;
    const dpr = Math.min(this.o.maxDpr, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1);
    this._dpr = dpr;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    this._cx = W / 2;
    this._cy = H / 2;
    const pad = this.o.padding;
    this._ay = Math.max(20, H / 2 - pad);
    this._ax = Math.max(20, Math.min(W / 2 - pad, this._ay * 2.6));
    this._R = this.o.cubeSize === 'auto' ? clamp(Math.min(W, H * 1.7) * 0.085, 20, 60) : +this.o.cubeSize;
    this._h = this._R / HEX_K;
    for (const L of this._lines) {
      L.dx = Math.cos(L.rad);
      L.dy = Math.sin(L.rad);
      const reach = 1 / Math.sqrt((L.dx / this._ax) ** 2 + (L.dy / this._ay) ** 2);
      L.base = Math.max(this._R * 1.4, (reach * (L.cfg.length ?? 1)) / (1 + (L.cfg.wobble || 0)));
    }
    if (this.o.grid) this._makeGrid();
    if (!this._raf) this._draw();
  }

  _makeGrid() {
    const W = this._W, H = this._H, d = this._dpr, cx = this._cx, cy = this._cy, ax = this._ax * 1.15, ay = this._ay * 1.25;
    const cv = this._grid || (this._grid = document.createElement('canvas'));
    cv.width = Math.round(W * d);
    cv.height = Math.round(H * d);
    const g = cv.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    const step = 16;
    for (let y = cy % step; y < H; y += step) {
      for (let x = cx % step; x < W; x += step) {
        const r = Math.hypot((x - cx) / ax, (y - cy) / ay);
        const a = 0.13 * Math.max(0, 1 - r) ** 1.4;
        if (a < 0.006) continue;
        g.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
        g.fillRect(x - 0.6, y - 0.6, 1.2, 1.2);
      }
    }
    const h = g.createLinearGradient(cx - ax, 0, cx + ax, 0);
    h.addColorStop(0, 'rgba(255,255,255,0)');
    h.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    h.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = h;
    g.fillRect(cx - ax, Math.round(cy) - 0.5, ax * 2, 1);
    const v = g.createLinearGradient(0, cy - ay, 0, cy + ay);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(0.5, 'rgba(255,255,255,0.07)');
    v.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = v;
    g.fillRect(Math.round(cx) - 0.5, cy - ay, 1, ay * 2);
  }
}

export default CubeLoader;
