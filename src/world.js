/* ============================================================================
   Ocean Survival: Deep Horizon  —  world.js
   波浪取樣 / 天氣與天空 / 程序化世界生成 / 漂流物 / 海洋生物
   ========================================================================== */
'use strict';
(function (OS) {
const M = OS.M, M4 = OS.M4;
const TAU = M.TAU;

/* ------------------------------------------------------------------ 波浪 */
const Waves = OS.Waves = {
  // [dirX, dirZ, wavelength, steepness]
  defs: [
    [ 1.00,  0.30, 118.0, 0.155],
    [ 0.78, -0.62,  71.0, 0.130],
    [-0.32,  0.94,  44.0, 0.110],
    [ 0.52,  0.85,  26.0, 0.092],
    [-0.84, -0.28,  15.5, 0.072],
    [ 0.18, -0.97,   9.2, 0.058],
    [ 0.96,  0.12,   5.4, 0.044],
    [-0.42,  0.44,   3.1, 0.034]
  ],
  amp: 1.0,
  speed: 1.0,
  time: 0,
  uniforms: new Float32Array(32),
  update(dt) { this.time += dt * this.speed; },
  writeUniforms() {
    const u = this.uniforms, d = this.defs;
    for (let i = 0; i < 8; i++) {
      u[i * 4] = d[i][0]; u[i * 4 + 1] = d[i][1];
      u[i * 4 + 2] = d[i][2]; u[i * 4 + 3] = d[i][3];
    }
    return u;
  },
  // CPU 端與 GPU 完全一致的 Gerstner 取樣
  sample(x, z, out) {
    const t = this.time, amp = this.amp, d = this.defs;
    let px = 0, py = 0, pz = 0;
    let tx = 1, ty = 0, tz = 0, bx = 0, by = 0, bz = 1, jac = 1;
    for (let i = 0; i < 8; i++) {
      const w = d[i];
      const dl = Math.hypot(w[0], w[1]) || 1;
      const dx = w[0] / dl, dz = w[1] / dl;
      const k = TAU / w[2];
      const c = Math.sqrt(9.81 / k);
      const a = w[3] * amp * w[2] / TAU;
      const f = k * (dx * x + dz * z - c * t) + i * 1.71;
      const cf = Math.cos(f), sf = Math.sin(f);
      px += dx * a * cf; pz += dz * a * cf; py += a * sf;
      const wa = k * a, q = w[3] * sf * wa;
      tx += -q * dx * dx; ty += dx * wa * cf; tz += -q * dx * dz;
      bx += -q * dx * dz; by += dz * wa * cf; bz += -q * dz * dz;
      jac *= (1 - q);
    }
    // N = cross(tz, tx)
    const nx = tz * by - ty * bz;
    const ny = tz * bx - tx * bz;
    const nz = tx * by - ty * bx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    if (out) {
      out.x = x + px; out.y = py; out.z = z + pz;
      out.nx = nx / nl; out.ny = ny / nl; out.nz = nz / nl; out.jac = jac;
      return out;
    }
    return { x: x + px, y: py, z: z + pz, nx: nx / nl, ny: ny / nl, nz: nz / nl, jac };
  },
  height(x, z) { return this.sample(x, z, _tmp).y; }
};
const _tmp = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, jac: 1 };

/* ------------------------------------------------------------------ 天氣 */
const PRESETS = {
  clear:  { name: '晴朗',   wind: 0.26, cloud: 0.16, rain: 0.0, fog: 0.00050, temp: 31, amp: 0.52, storm: 0.0,  sun: 1.00 },
  cloudy: { name: '多雲',   wind: 0.48, cloud: 0.62, rain: 0.06, fog: 0.00072, temp: 27, amp: 0.72, storm: 0.15, sun: 0.72 },
  storm:  { name: '暴風雨', wind: 1.00, cloud: 0.97, rain: 1.0, fog: 0.00120, temp: 23, amp: 1.45, storm: 1.0,  sun: 0.42 },
  fog:    { name: '濃霧',   wind: 0.13, cloud: 0.55, rain: 0.0, fog: 0.00420, temp: 19, amp: 0.42, storm: 0.0,  sun: 0.55 },
  heat:   { name: '酷熱無風', wind: 0.04, cloud: 0.04, rain: 0.0, fog: 0.00040, temp: 41, amp: 0.34, storm: 0.0, sun: 1.15 },
  squall: { name: '狂風巨浪', wind: 0.92, cloud: 0.80, rain: 0.55, fog: 0.00130, temp: 24, amp: 1.25, storm: 0.72, sun: 0.58 }
};
const Weather = OS.Weather = {
  state: 'clear', target: Object.assign({}, PRESETS.clear),
  cur: Object.assign({}, PRESETS.clear),
  windDir: { x: 1, z: 0.25 },
  windSpeed: 0.26,
  night: 0, dayFactor: 1, flash: 0, lightningTimer: 12,
  temperature: 31,
  sky: {
    sunDir: { x: 0.4, y: 0.8, z: 0.25 }, sunColor: [1, 1, 1], zenith: [0, 0, 0], horizon: [0, 0, 0],
    ground: { x: 0, y: 0, z: 0 }, moonDir: { x: 0, y: 1, z: 0 }, night: 0, fogColor: { x: 0, y: 0, z: 0 },
    fogDensity: 0.0006, exposure: 1.1, cloud: 0.2
  },
  change(state) {
    if (!PRESETS[state] || state === this.state) return;
    this.state = state;
    this.target = Object.assign({}, PRESETS[state]);
  },
  update(dt, game) {
    // 天氣自行演化；rainDamp（下方）確保暴雨時不會仍是一片大太陽
    this._timer = (this._timer || 120) - dt;
    if (this._timer <= 0) {
      this._timer = M.rnd(95, 230);
      const pool = ['clear', 'clear', 'cloudy', 'cloudy', 'heat', 'fog', 'storm', 'squall'];
      let s = M.pick(pool);
      if (s === this.state) s = 'cloudy';
      this.change(s);
    }
    const k = 1 - Math.exp(-dt * 0.12);
    for (const key in this.target) {
      if (key === 'name') continue;
      this.cur[key] = M.lerp(this.cur[key], this.target[key], k);
    }
    const wa = Math.atan2(this.windDir.z, this.windDir.x);
    const targetAngle = M.wrapAngle(wa + Math.sin(game.time * 0.004) * 0.6 + (this.state === 'storm' ? Math.sin(game.time * 0.02) * 0.25 : 0));
    const na = M.wrapAngle(wa + M.wrapAngle(targetAngle - wa) * dt * 0.1);
    this.windDir.x = Math.cos(na); this.windDir.z = Math.sin(na);
    this.windSpeed = this.cur.wind;

    Waves.amp = this.cur.amp;
    Waves.speed = 0.85 + this.cur.storm * 0.28;
    this.temperature = this.cur.temp - Math.max(0, this.night) * 5.5;

    // 閃電
    if (this.cur.storm > 0.55) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = M.rnd(3.5, 11);
        this.flash = 1.0;
        if (OS.Audio && OS.Audio.ctx) {
          setTimeout(() => OS.Audio.thunder(), M.rnd(300, 1400));
        }
        if (game) game.onLightning && game.onLightning();
      }
    }
    this.flash = Math.max(0, this.flash - dt * 2.6);

    // 天空 / 光照
    const dayTime = game ? game.dayTime : 0.3;
    const a = (dayTime - 0.25) * TAU;
    const sunDir = M.vnorm({ x: Math.cos(a) * 0.86, y: Math.sin(a), z: 0.22 });
    const elev = sunDir.y;
    const day = M.smoothstep(-0.10, 0.16, elev);
    const night = 1 - day;
    const horizonGlow = 1 - Math.min(1, Math.abs(elev) / 0.30);
    // 雨越大、暴風越強，太陽光越弱；避免暴雨中仍是一片大太陽
    const rainDamp = Math.max(0.08, 1 - this.cur.rain * 0.82 - this.cur.storm * 0.16);
    const cloudDamp = (1 - this.cur.cloud * 0.55) * rainDamp;

    const s = this.sky;
    s.sunDir = sunDir;
    s.moonDir = { x: -sunDir.x * 0.8, y: Math.max(0.25, -sunDir.y * 0.9), z: -sunDir.z * 0.8 };
    const sunset = M.smoothstep(0.0, 0.95, horizonGlow) * M.smoothstep(-0.35, 0.05, elev);
    const sunBase = 3.15 * (0.35 + 0.65 * day) * this.cur.sun;
    s.sunColor = [
      sunBase * M.lerp(1.0, 1.05, sunset) * cloudDamp,
      sunBase * M.lerp(0.95, 0.52, sunset) * cloudDamp,
      sunBase * M.lerp(0.86, 0.24, sunset) * cloudDamp
    ];
    s.zenith = [
      M.lerp(0.010, 0.085, day),
      M.lerp(0.022, 0.280, day),
      M.lerp(0.060, 0.640, day)
    ];
    s.horizon = [
      M.lerp(0.030, 0.560, day) + sunset * 0.45,
      M.lerp(0.048, 0.700, day) + sunset * 0.20,
      M.lerp(0.085, 0.880, day) + sunset * 0.02
    ];
    s.ground = M.v3(0.006 + 0.010 * day, 0.020 + 0.055 * day, 0.035 + 0.085 * day);
    s.night = night;
    s.cloud = this.cur.cloud;
    s.fogDensity = this.cur.fog;
    s.exposure = M.lerp(2.35, 1.02, day);
    s.fogColor = M.v3(
      s.horizon[0] * 0.80 + 0.02,
      s.horizon[1] * 0.84 + 0.02,
      s.horizon[2] * 0.88 + 0.03
    );
    s.dayFactor = day;
    this.night = night;
    this.dayFactor = day;
    return s;
  }
};

/* ------------------------------------------------------- 世界生成工具函式 */
function addTri(b, p0, p1, p2, color, rough, metal) {
  const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
  const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l; ny /= l; nz /= l;
  const i0 = b.vertex(p0[0], p0[1], p0[2], nx, ny, nz, color[0], color[1], color[2], 0, 0, rough === undefined ? 0.85 : rough, metal || 0);
  const i1 = b.vertex(p1[0], p1[1], p1[2], nx, ny, nz, color[0], color[1], color[2], 1, 0, rough === undefined ? 0.85 : rough, metal || 0);
  const i2 = b.vertex(p2[0], p2[1], p2[2], nx, ny, nz, color[0], color[1], color[2], 1, 1, rough === undefined ? 0.85 : rough, metal || 0);
  b.idx.push(i0, i1, i2);
}

const COL = {
  sand:   [0.76, 0.69, 0.52],
  wetSand:[0.55, 0.50, 0.38],
  grass:  [0.24, 0.34, 0.16],
  grass2: [0.32, 0.42, 0.20],
  rock:   [0.34, 0.33, 0.31],
  rock2:  [0.26, 0.25, 0.24],
  wood:   [0.36, 0.25, 0.15],
  woodDark:[0.22, 0.15, 0.09],
  metal:  [0.42, 0.44, 0.46],
  rust:   [0.40, 0.22, 0.12],
  cloth:  [0.62, 0.60, 0.53],
  darkMetal: [0.20, 0.22, 0.24]
};

function palm(b, x, y, z, h, seed, sway) {
  const segs = 10;
  const m = M4.create();
  const leanX = M.rnd(-0.10, 0.10) + (sway || 0) * Math.sin(seed * 2.7) * 4;
  const leanZ = M.rnd(-0.10, 0.10) + (sway || 0) * Math.cos(seed * 1.9) * 4;
  // 樹幹：更多段 + 粗細／色澤變化，避免一眼看成圓柱
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const yy = y + h * t;
    const ox = leanX * h * t * t * 2.2, oz = leanZ * h * t * t * 2.2;
    M4.compose(m, M.v3(x + ox, yy + h / segs * 0.5, z + oz), M.v3(leanZ * 0.9, 0.4 + seed, -leanX * 0.9), M.v3(1, 1, 1));
    const r = M.lerp(0.32, 0.13, t) * (1 + 0.05 * Math.sin(i * 2.3 + seed));
    const v = 0.86 + 0.20 * M.hash(i * 3, (seed * 10) | 0);
    b.cylinder(m, 0, 0, 0, r, h / segs * 1.06, 8, [0.33 * v, 0.24 * v, 0.155 * v], 0.9, 0);
  }
  // 根部外張：讓棕櫚像是真正長在沙地上
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + seed;
    M4.compose(m, M.v3(x + Math.cos(a) * 0.34, y + 0.16, z + Math.sin(a) * 0.34),
      M.v3(-0.48, -a + Math.PI / 2, 0), M.v3(1, 1, 1));
    b.box(m, 0, 0, 0, 0.22, 0.28, 0.82, [0.29, 0.21, 0.13], 0.92, 0);
  }

  const topX = x + leanX * h * 2.2, topZ = z + leanZ * h * 2.2, topY = y + h;
  const n = 9;
  const strips = 4;
  for (let i = 0; i < n; i++) {
    const ang = i / n * TAU + seed;
    const droop = M.rnd(-0.55, -0.18);
    const len = M.rnd(2.4, 3.8);
    // 每片葉子拆成 4 段漸細三角帶，先拱起再下垂，比兩片 box 自然很多
    for (let s = 0; s < strips; s++) {
      const t0 = s / strips, t1 = (s + 1) / strips, tt = (t0 + t1) * 0.5;
      const arc = Math.sin(tt * Math.PI) * 0.30 - tt * tt * 0.25;
      const dx = Math.cos(ang) * len * tt, dz = Math.sin(ang) * len * tt;
      const dy = droop * len * tt + arc;
      const width = M.lerp(0.68, 0.14, tt);
      const rx = -droop - tt * 0.45;
      M4.compose(m, M.v3(topX + dx, topY + dy, topZ + dz), M.v3(rx, -ang + Math.PI / 2, 0), M.v3(1, 1, 1));
      const v = 0.88 + 0.18 * M.hash(i * 7 + s, (seed * 10) | 0);
      const green = s === strips - 1 ? [0.16 * v, 0.26 * v, 0.10 * v] : [0.20 * v, 0.32 * v, 0.13 * v];
      b.box(m, 0, 0, 0, width, 0.035, len / strips * 1.22, green, 0.72, 0);
    }
  }
  // 深色內葉：增加層次，不會九片葉都一樣亮
  for (let i = 0; i < 5; i++) {
    const ang = i / 5 * TAU + seed + 0.31;
    const len = M.rnd(1.3, 1.9);
    M4.compose(m, M.v3(topX + Math.cos(ang) * len * 0.45, topY + 0.18 - len * 0.10, topZ + Math.sin(ang) * len * 0.45),
      M.v3(0.22, -ang + Math.PI / 2, 0), M.v3(1, 1, 1));
    b.box(m, 0, 0, 0, 0.34, 0.04, len, [0.13, 0.22, 0.09], 0.76, 0);
  }
  // 椰子
  M4.identity(m);
  for (let i = 0; i < 4; i++) {
    M4.compose(m, M.v3(topX + M.rnd(-0.38, 0.38), topY - 0.34, topZ + M.rnd(-0.38, 0.38)), M.v3(0, 0, 0), M.v3(1, 1, 1));
    b.sphere(m, 0.17, 6, 5, [0.28, 0.20, 0.10], 0.8, 0);
  }
}

function rocks(b, x, y, z, scale, seed) {
  const m = M4.create();
  const n = M.rndi(2, 4);
  for (let i = 0; i < n; i++) {
    M4.compose(m, M.v3(x + M.rnd(-1.2, 1.2) * scale, y + M.rnd(-0.2, 0.4), z + M.rnd(-1.2, 1.2) * scale),
      M.v3(M.rnd(0, 3) + seed * 0.13, M.rnd(0, 3), M.rnd(0, 3) - seed * 0.11),
      M.v3(M.rnd(0.7, 1.4), M.rnd(0.5, 1.0), M.rnd(0.7, 1.4)));
    b.sphere(m, M.rnd(0.6, 1.5) * scale, 6, 4, i % 2 ? COL.rock : COL.rock2, 0.92, 0);
  }
}

function island(b, isl) {
  const R = isl.radius, SEG = 44, RING = 26;
  const heights = [];
  for (let ri = 0; ri <= RING; ri++) {
    const row = [];
    const rr = ri / RING;
    for (let si = 0; si <= SEG; si++) {
      const ang = si / SEG * TAU;
      const rad = rr * R * (0.92 + 0.16 * M.fbm2(Math.cos(ang) * 2 + isl.seed, Math.sin(ang) * 2 + isl.seed, 3));
      const px = isl.x + Math.cos(ang) * rad;
      const pz = isl.z + Math.sin(ang) * rad;
      const n = M.fbm2(px * 0.018 + isl.seed * 7.3, pz * 0.018 - isl.seed * 3.1, 5);
      const n2 = M.fbm2(px * 0.06 - isl.seed, pz * 0.06 + isl.seed, 3);
      const falloff = 1 - M.smoothstep(0.30, 1.02, rr);
      let h = (isl.peak * (0.35 + n * 0.95) + n2 * 2.2) * falloff;
      h -= 2.6;
      row.push({ x: px, y: h, z: pz, rr, ang });
    }
    heights.push(row);
  }
  for (let ri = 0; ri < RING; ri++) {
    for (let si = 0; si < SEG; si++) {
      const a = heights[ri][si], bb = heights[ri][si + 1], c = heights[ri + 1][si + 1], d = heights[ri + 1][si];
      const pick = (p) => {
        let col;
        if (p.y < 0.35) col = COL.wetSand;
        else if (p.y < 1.5) col = COL.sand;
        else if (p.y < 3.4) col = COL.grass2;
        else if (p.y < isl.peak * 0.62) col = COL.grass;
        else col = COL.rock;
        const v = 0.94 + 0.12 * M.hash((p.x * 10) | 0, (p.z * 10) | 0);
        return [col[0] * v, col[1] * v, col[2] * v];
      };
      addTri(b, [a.x, a.y, a.z], [bb.x, bb.y, bb.z], [c.x, c.y, c.z], pick(a), 0.9, 0);
      addTri(b, [a.x, a.y, a.z], [c.x, c.y, c.z], [d.x, d.y, d.z], pick(c), 0.9, 0);
    }
  }
  // 植被與岩石
  const m = M4.create();
  for (let i = 0; i < isl.palms; i++) {
    const ang = M.rnd(0, TAU), rr = Math.sqrt(Math.random()) * 0.72;
    const px = isl.x + Math.cos(ang) * rr * R, pz = isl.z + Math.sin(ang) * rr * R;
    const h = isl.heightAt(px, pz);
    if (h < 0.8) continue;
    palm(b, px, h - 0.1, pz, M.rnd(4.5, 9.5), M.rnd(0, 6), isl.sway || 0.01);
  }
  for (let i = 0; i < isl.rocks; i++) {
    const ang = M.rnd(0, TAU), rr = M.rnd(0.1, 0.95);
    const px = isl.x + Math.cos(ang) * rr * R, pz = isl.z + Math.sin(ang) * rr * R;
    const h = isl.heightAt(px, pz);
    rocks(b, px, h + 0.3, pz, M.rnd(0.5, 1.6), i);
    M4.identity(m);
  }
}

/* 陸地世界的道路與車庫：沿地形高度鋪設，提供基礎城市/道路可開車區域 */
function mainlandFeatures(b, isl) {
  const m = M4.create();
  const Z = { x: 0, y: 0, z: 0 };
  const road = [0.34, 0.35, 0.36], line = [0.86, 0.82, 0.42], sidewalk = [0.58, 0.58, 0.56];
  const put = (x, y, z, sx, sy, sz, col, rough=0.92, metal=0) => {
    M4.compose(m, M.v3(x, y, z), Z, M.v3(1, 1, 1));
    b.box(m, 0, 0, 0, sx, sy, sz, col, rough, metal);
  };
  const roadSeg = (x, z, sx, sz, dir) => {
    const y = isl.heightAt(x, z);
    if (y < 0.45) return false;
    put(x, y + 0.07, z, sx, 0.14, sz, road, 0.95, 0);
    if (dir === 'z') put(x, y + 0.16, z, 0.18, 0.04, Math.max(2.4, sz * 0.45), line, 0.6, 0);
    if (dir === 'x') put(x, y + 0.16, z, Math.max(2.4, sx * 0.45), 0.04, 0.18, line, 0.6, 0);
    return true;
  };
  // 主幹道
  for (let z = isl.z - isl.radius * 0.82; z <= isl.z + isl.radius * 0.82; z += 5) roadSeg(isl.x, z, 6.4, 5.4, 'z');
  for (let x = isl.x - isl.radius * 0.70; x <= isl.x + isl.radius * 0.70; x += 5) roadSeg(x, isl.z + 22, 5.4, 6.0, 'x');
  // 城市路網（簡易 3 條橫向 + 2 條縱向）
  const cityZ = [isl.z - 30, isl.z, isl.z + 44];
  const cityX = [isl.x - 34, isl.x + 34];
  for (const cz of cityZ) for (let x = isl.x - 60; x <= isl.x + 60; x += 5) roadSeg(x, cz, 5.4, 5.8, 'x');
  for (const cx of cityX) for (let z = isl.z - 55; z <= isl.z + 65; z += 5) roadSeg(cx, z, 5.8, 5.4, 'z');
  // 簡易建築街區（視覺模型 + 基礎碰撞資料）
  isl.cityBlocks = isl.cityBlocks || [];
  const blockCenters = [
    [isl.x - 17, isl.z - 15],[isl.x + 17, isl.z - 15],[isl.x - 17, isl.z + 11],[isl.x + 17, isl.z + 11],
    [isl.x - 51, isl.z - 15],[isl.x + 51, isl.z - 15],[isl.x - 51, isl.z + 33],[isl.x + 51, isl.z + 33],
    [isl.x - 17, isl.z - 45],[isl.x + 17, isl.z - 45],[isl.x - 51, isl.z - 45],[isl.x + 51, isl.z - 45],
    [isl.x - 17, isl.z + 59],[isl.x + 17, isl.z + 59]
  ];
  for (let i = 0; i < blockCenters.length; i++) {
    const [cx, cz] = blockCenters[i];
    const y = isl.heightAt(cx, cz);
    if (y < 0.6) continue;
    put(cx, y + 0.05, cz, 24, 0.12, 20, sidewalk, 0.9, 0);
    const h = 6 + (i % 4) * 3.2;
    const w = 8 + (i % 3) * 2.5;
    const d = 7 + ((i + 1) % 3) * 2.2;
    const body = [[0.72,0.74,0.78],[0.66,0.68,0.72],[0.78,0.76,0.72],[0.62,0.70,0.76]][i % 4];
    put(cx, y + h/2, cz, w, h, d, body, 0.82, 0.02);
    put(cx, y + h + 0.18, cz, w + 0.4, 0.36, d + 0.4, [0.32,0.34,0.36], 0.85, 0.05);
    for (let fy = 2.2; fy < h - 1.2; fy += 2.2) {
      for (const sx of [-w/2+0.8, w/2-0.8]) put(cx + sx, y + fy, cz, 0.08, 0.9, d * 0.72, [0.45,0.72,0.86], 0.2, 0.1);
      for (const sz of [-d/2+0.8, d/2-0.8]) put(cx, y + fy, cz + sz, w * 0.72, 0.9, 0.08, [0.45,0.72,0.86], 0.2, 0.1);
    }
    const enterable = i % 3 === 0;
    isl.cityBlocks.push({ x: cx, z: cz, hw: w / 2 + 0.5, hd: d / 2 + 0.5, y, enterable, name: ['海岸商行','市民中心','港務倉庫','咖啡館','維修站','旅館','觀景大樓','物流中心','社區商店','海港診所','車行展示間','市政廳','海景公寓','補給站'][i] || ('城市建築'+(i+1)) });
    if (enterable) {
      isl.enterables = isl.enterables || [];
      isl.enterables.push({ x: cx, z: cz + d/2 + 1.2, y, name: isl.cityBlocks[isl.cityBlocks.length-1].name, blockX: cx, blockZ: cz });
    }
  }
  // 道路節點供交通 AI 使用（簡易軸向路徑）
  isl.roadPaths = [
    { axis:'z', x: isl.x, z1: isl.z - isl.radius * 0.75, z2: isl.z + isl.radius * 0.75 },
    { axis:'x', z: isl.z + 22, x1: isl.x - isl.radius * 0.65, x2: isl.x + isl.radius * 0.65 },
    { axis:'x', z: isl.z - 30, x1: isl.x - 60, x2: isl.x + 60 },
    { axis:'x', z: isl.z, x1: isl.x - 60, x2: isl.x + 60 },
    { axis:'x', z: isl.z + 44, x1: isl.x - 60, x2: isl.x + 60 },
    { axis:'z', x: isl.x - 34, z1: isl.z - 55, z2: isl.z + 65 },
    { axis:'z', x: isl.x + 34, z1: isl.z - 55, z2: isl.z + 65 }
  ];
  // 小廣場/停車標線
  const px0 = isl.x - 2, pz0 = isl.z + 22;
  for (let i = -2; i <= 2; i++) {
    const x = px0 + i * 3.2;
    const y = isl.heightAt(x, pz0 - 10);
    if (y > 0.45) put(x, y + 0.12, pz0 - 10, 0.18, 0.03, 4.8, [0.92,0.92,0.92], 0.7, 0);
  }
  // 路燈（視覺）
  const lampPts = [[isl.x-8,isl.z-30],[isl.x+8,isl.z-30],[isl.x-8,isl.z],[isl.x+8,isl.z],[isl.x-8,isl.z+44],[isl.x+8,isl.z+44],[isl.x-34,isl.z+22],[isl.x+34,isl.z+22]];
  for (const [lx,lz] of lampPts) {
    const ly = isl.heightAt(lx, lz);
    if (ly < 0.45) continue;
    put(lx, ly + 2.2, lz, 0.16, 4.4, 0.16, [0.28,0.30,0.34], 0.6, 0.3);
    put(lx, ly + 4.45, lz, 0.55, 0.12, 0.55, [0.22,0.24,0.28], 0.5, 0.3);
    put(lx, ly + 4.25, lz, 0.34, 0.28, 0.34, [1.0,0.92,0.72], 0.2, 0.0);
  }
  const gx = isl.x + 15, gz = isl.z + 22;
  const gy = isl.heightAt(gx, gz);
  if (gy > 0.4) {
    put(gx, gy + 0.1, gz, 12, 0.2, 10, [0.45, 0.46, 0.47], 0.9, 0);
    for (const dx of [-5.4, 5.4]) for (const dz of [-4.4, 4.4]) put(gx + dx, gy + 2.1, gz + dz, 0.5, 4.2, 0.5, [0.52, 0.55, 0.58], 0.85, 0.1);
    put(gx, gy + 4.3, gz, 12.6, 0.35, 10.6, [0.24, 0.42, 0.52], 0.8, 0.15);
    put(gx, gy + 2.8, gz - 4.5, 5.0, 1.2, 0.2, [0.20, 0.34, 0.40], 0.5, 0.1);
  }
  return { type: 'garage', name: '陸地車庫', x: gx, y: gy, z: gz };
}

function oilRig(b, x, z) {
  const m = M4.create();
  const deck = 9.5;
  // 四根支柱 + 斜撐
  for (let i = 0; i < 4; i++) {
    const ang = i / 4 * TAU + Math.PI / 4;
    const lx = Math.cos(ang) * 7, lz = Math.sin(ang) * 7;
    M4.compose(m, M.v3(x + lx, (deck - 46) / 2, z + lz), M.v3(0,0,0), M.v3(1,1,1));
    b.cylinder(m, 0, 0, 0, 0.85, deck + 46, 10, [0.30, 0.32, 0.30], 0.72, 0.7);
    for (let k = 0; k < 4; k++) {
      const yy = -38 + k * 12;
      M4.compose(m, M.v3(x + lx * 0.86, yy, z + lz * 0.86), M.v3(0.7, ang + Math.PI/4, 0.2), M.v3(1,1,1));
      b.box(m, 0, 0, 0, 0.45, 7.5, 0.45, [0.28, 0.28, 0.26], 0.8, 0.6);
    }
  }
  // 主甲板
  M4.compose(m, M.v3(x, deck, z), M.v3(0,0,0), M.v3(1,1,1));
  b.box(m, 0, 0, 0, 19, 1.1, 19, [0.30, 0.31, 0.29], 0.78, 0.55);
  b.box(m, 0, 0.7, 0, 18, 0.16, 18, [0.36, 0.33, 0.26], 0.85, 0.25);
  // 欄杆
  for (let i = 0; i < 4; i++) {
    const ang = i / 4 * TAU;
    M4.compose(m, M.v3(x + Math.cos(ang) * 9.2, deck + 1.4, z + Math.sin(ang) * 9.2), M.v3(0, -ang, 0), M.v3(1,1,1));
    b.box(m, 0, 0, 0, 0.14, 0.14, 18, [0.55, 0.42, 0.10], 0.5, 0.8);
  }
  // 鑽井架
  M4.compose(m, M.v3(x - 2, deck + 9, z + 1), M.v3(0, 0.3, 0), M.v3(1,1,1));
  for (let i = 0; i < 4; i++) {
    const px = (i % 2 ? 1 : -1) * 2.2, pz = (Math.floor(i / 2) ? 1 : -1) * 2.2;
    b.box(m, px, 0, pz, 0.3, 16, 0.3, [0.42, 0.30, 0.13], 0.75, 0.6);
  }
  b.box(m, 0, 8, 0, 4.8, 0.4, 4.8, [0.36, 0.30, 0.18], 0.8, 0.5);
  // 貨櫃
  M4.compose(m, M.v3(x + 4.5, deck + 1.7, z - 4.5), M.v3(0, 0.25, 0), M.v3(1,1,1));
  b.box(m, 0, 0, 0, 6.0, 2.6, 2.5, [0.42, 0.26, 0.14], 0.82, 0.5);
  M4.compose(m, M.v3(x + 4.5, deck + 4.2, z - 4.5), M.v3(0, -0.1, 0), M.v3(1,1,1));
  b.box(m, 0, 0, 0, 5.5, 2.4, 2.4, [0.20, 0.34, 0.36], 0.84, 0.45);
  // 起重機
  M4.compose(m, M.v3(x - 6, deck + 3.5, z - 5), M.v3(0, 0.8, 0), M.v3(1,1,1));
  b.box(m, 0, 0, 0, 0.9, 5, 0.9, [0.50, 0.36, 0.10], 0.6, 0.7);
  b.box(m, 0, 2.2, -2.2, 0.5, 0.5, 7.0, [0.50, 0.36, 0.10], 0.6, 0.7);
  // 燈塔信標
  M4.compose(m, M.v3(x + 2, deck + 2.2, z + 6), M.v3(0,0,0), M.v3(1,1,1));
  b.cylinder(m, 0, 0, 0, 0.35, 3.4, 8, [0.28, 0.28, 0.30], 0.4, 0.85);
  b.sphere(m, 0.5, 8, 6, [1.0, 0.75, 0.35], 0.2, 0.1);
  return { x, z, deck };
}

function shipwreck(b, x, z, rotY) {
  const m = M4.create();
  const tilt = M.v3(0.16, rotY, 0.28);
  // 船殼
  M4.compose(m, M.v3(x, 1.2, z), tilt, M.v3(1,1,1));
  b.box(m, 0, 0, 0, 6.5, 3.2, 22, [0.24, 0.20, 0.17], 0.86, 0.15);
  b.box(m, 0, -1.9, 0, 4.8, 1.6, 19, [0.19, 0.16, 0.14], 0.9, 0.1);
  // 甲板
  M4.compose(m, M.v3(x, 3.1, z), tilt, M.v3(1,1,1));
  b.box(m, 0, 0, 0, 6.0, 0.3, 20, [0.34, 0.27, 0.18], 0.88, 0.05);
  // 上層建築
  M4.compose(m, M.v3(x + 0.5, 5.6, z - 3.5), tilt, M.v3(1,1,1));
  b.box(m, 0, 0, 0, 5.0, 3.0, 6.0, [0.56, 0.54, 0.48], 0.82, 0.2);
  b.box(m, 0, 1.7, 0, 4.2, 0.2, 5.2, [0.30, 0.30, 0.28], 0.9, 0.3);
  // 桅杆
  M4.compose(m, M.v3(x - 0.5, 10, z + 3), M.v3(0.25, 0, 0.12), M.v3(1,1,1));
  b.cylinder(m, 0, 0, 0, 0.16, 12, 6, [0.26, 0.20, 0.13], 0.9, 0.1);
  return { x, z, rotY };
}

function planeWreck(b, x, y, z) {
  const m = M4.create();
  M4.compose(m, M.v3(x, y, z), M.v3(0.12, 0.7, 0.05), M.v3(1,1,1));
  // 機身
  b.cylinder(m, 0, 0, 0, 1.5, 14, 12, [0.44, 0.45, 0.44], 0.55, 0.85);
  b.sphere(m, 1.6, 12, 8, [0.42, 0.44, 0.44], 0.5, 0.85);
  // 機翼
  b.box(m, 0, 0.2, 0.6, 20, 0.28, 3.6, [0.40, 0.42, 0.42], 0.6, 0.8);
  b.box(m, 0, 0.4, -3.2, 7.5, 0.24, 1.8, [0.40, 0.42, 0.42], 0.6, 0.8);
  // 引擎
  M4.compose(m, M.v3(-3.4, 0.1, 1.2), M.v3(0,0,0), M.v3(1,1,1));
  b.cylinder(m, 0, 0, 0, 0.9, 2.6, 10, [0.30, 0.30, 0.30], 0.5, 0.9);
  M4.compose(m, M.v3(3.4, 0.1, 1.2), M.v3(0,0,0), M.v3(1,1,1));
  b.cylinder(m, 0, 0, 0, 0.9, 2.6, 10, [0.30, 0.30, 0.30], 0.5, 0.9);
}

function seaLab(b, x, y, z) {
  const m = M4.create();
  M4.compose(m, M.v3(x, y, z), M.v3(0, 0.4, 0), M.v3(1,1,1));
  b.cylinder(m, 0, 0, 0, 8.0, 3.2, 18, [0.30, 0.34, 0.34], 0.55, 0.6);
  b.sphere(m, 7.6, 18, 9, [0.26, 0.36, 0.38], 0.30, 0.35);
  // 連接艙：位移要加上實驗室底座標，否則會跑到世界原點
  M4.compose(m, M.v3(x + 11, y, z + 3), M.v3(0, 0.2, 0), M.v3(1,1,1));
  b.cylinder(m, 0, 0, 0, 2.2, 14, 12, [0.32, 0.33, 0.32], 0.6, 0.6);
  // 觀景窗
  for (let i = 0; i < 5; i++) {
    const ang = i / 5 * TAU;
    M4.compose(m, M.v3(x + Math.cos(ang) * 7.4, y + 0.6, z + Math.sin(ang) * 7.4), M.v3(0, -ang, 0), M.v3(1,1,1));
    b.box(m, 0, 0, 0, 1.6, 1.0, 0.2, [0.55, 0.85, 0.90], 0.05, 0.0);
  }
}

/* --------------------------------------------------------- 水下遺骸 / 潛水 */
const WRECK_DEFS = OS.WRECK_DEFS = [
  { id:'titanic', name:'鐵達尼號殘骸', en:'RMS Titanic', depth:38, scale:2.8, reward:{coins:12000, alloy:8, relic:1}, desc:'1912 年沉沒的豪華郵輪，斷成兩截靜臥深海，船體覆滿鏽蝕與海生物。', shape:'titanic' },
  { id:'bismarck', name:'俾斯麥號戰艦', en:'Bismarck', depth:34, scale:2.2, reward:{coins:8500, alloy:6, electronics:2}, desc:'二戰德國戰艦殘骸，厚重裝甲在深海中仍隱約可見。', shape:'warship' },
  { id:'yamato', name:'大和號戰艦', en:'Yamato', depth:36, scale:2.3, reward:{coins:9000, alloy:7, metal:12}, desc:'巨型戰艦的殘骸，炮座與裝甲板散落海床。', shape:'warship' },
  { id:'ussYorktown', name:'約克鎮號航空母艦', en:'USS Yorktown', depth:32, scale:2.4, reward:{coins:8200, alloy:5, electronics:4}, desc:'航空母艦殘骸，飛行甲板斷裂，海流穿過機庫。', shape:'carrier' },
  { id:'uBoat', name:'U 型潛艇殘骸', en:'U-Boat Wreck', depth:28, scale:1.2, reward:{coins:4200, metal:10, electronics:3}, desc:'鏽蝕的潛艇靜躺海底，魚雷管仍朝向黑暗。', shape:'sub' },
  { id:'cargoEmpire', name:'帝國貨輪', en:'Empire Freighter', depth:22, scale:1.8, reward:{coins:3600, metal:8, cloth:6}, desc:'滿載貨物的沉船，貨艙散落著木箱與金屬桶。', shape:'cargo' },
  { id:'pirateGalleon', name:'海盜大帆船', en:'Pirate Galleon', depth:18, scale:1.7, reward:{coins:5000, pearl:2, relic:1}, desc:'古老帆船殘骸，傳說曾載滿黃金與寶石。', shape:'galleon' },
  { id:'romanGalley', name:'羅馬戰船', en:'Roman Galley', depth:16, scale:1.3, reward:{coins:4500, relic:2, alloy:2}, desc:'古羅馬時期的戰船，木質船身已被海砂半掩。', shape:'galleon' },
  { id:'mingTreasure', name:'明代寶船', en:'Ming Treasure Ship', depth:20, scale:1.9, reward:{coins:6800, pearl:3, relic:1}, desc:'巨大的古代寶船殘骸，瓷器碎片散落四周。', shape:'galleon' },
  { id:'airliner', name:'客機殘骸', en:'Sunken Airliner', depth:24, scale:1.4, reward:{coins:3200, electronics:5, alloy:3}, desc:'斷裂的客機機身沉在海床，座椅與行李漂散。', shape:'plane' },
  { id:'fighterJet', name:'戰鬥機殘骸', en:'Fighter Jet Wreck', depth:26, scale:1.0, reward:{coins:2800, electronics:4, alloy:4}, desc:'墜海戰鬥機，機翼扭曲，座艙玻璃破裂。', shape:'plane' },
  { id:'spaceCapsule', name:'太空艙殘骸', en:'Space Capsule', depth:30, scale:0.9, reward:{coins:7500, electronics:8, alloy:5}, desc:'神秘的回收艙殘骸，外殼燒灼痕跡清晰可見。', shape:'capsule' },
  { id:'researchSub', name:'深海研究潛艇', en:'Research Submersible', depth:35, scale:1.1, reward:{coins:5200, electronics:6, alloy:4}, desc:'科學研究潛艇，機械臂仍緊握著採樣器。', shape:'sub' },
  { id:'oilTanker', name:'油輪殘骸', en:'Oil Tanker Wreck', depth:21, scale:2.0, reward:{coins:3800, fuel:12, metal:10}, desc:'巨大的油輪斷成數截，油管與閥門鏽蝕。', shape:'cargo' },
  { id:'fishingTrawler', name:'拖網漁船', en:'Fishing Trawler', depth:14, scale:1.2, reward:{coins:1800, cloth:8, metal:4}, desc:'廢棄漁船，漁網纏繞著船體，成為魚群庇護所。', shape:'cargo' },
  { id:'luxuryYacht', name:'沉沒遊艇', en:'Luxury Yacht', depth:17, scale:1.3, reward:{coins:4600, electronics:3, pearl:1}, desc:'奢華遊艇沉入海底，甲板家具仍隱約可辨。', shape:'yacht' },
  { id:'containerShip', name:'貨櫃輪', en:'Container Ship', depth:25, scale:2.1, reward:{coins:5200, metal:14, plastic:10}, desc:'貨櫃輪殘骸，貨櫃散落海床形成金屬迷宮。', shape:'cargo' },
  { id:'ancientTemple', name:'海底神殿遺跡', en:'Sunken Temple', depth:27, scale:1.6, reward:{coins:9800, relic:3, pearl:2}, desc:'沉沒的古代神殿，石柱與雕刻被珊瑚包覆。', shape:'temple' },
  { id:'steamLiner', name:'蒸汽郵輪', en:'Steam Liner', depth:23, scale:1.8, reward:{coins:4100, metal:8, alloy:2}, desc:'舊時代蒸汽郵輪，煙囪倒塌，鍋爐房仍有氣泡逸出。', shape:'cargo' },
  { id:'coralArk', name:'珊瑚方舟', en:'Coral Ark', depth:19, scale:1.5, reward:{coins:5500, relic:1, pearl:2}, desc:'被珊瑚完全覆蓋的神秘方舟，彷彿海洋本身將其收藏。', shape:'galleon' }
];

function wreckMesh(b, def, x, y, z, rotY) {
  const m = M4.create();
  const s = def.scale || 1;
  const rust = [0.36, 0.24, 0.16], dark = [0.20, 0.22, 0.24], wood = [0.28, 0.20, 0.13], pale = [0.52, 0.56, 0.58];
  const add = (ox,oy,oz,sx,sy,sz,col,rx,ry,rz,rough,metal) => {
    M4.compose(m, M.v3(x+ox*s, y+oy*s, z+oz*s), M.v3(rx||0, (ry||0)+rotY, rz||0), M.v3(s,s,s));
    b.box(m,0,0,0,sx,sy,sz,col,rough==null?0.88:rough,metal||0.08);
  };
  const addCyl = (ox,oy,oz,r,h,col,rx,ry,rz,rough,metal) => {
    M4.compose(m, M.v3(x+ox*s, y+oy*s, z+oz*s), M.v3(rx||0,(ry||0)+rotY,rz||0), M.v3(s,s,s));
    b.cylinder(m,0,0,0,r,h,10,col,rough==null?0.85:rough,metal||0.15);
  };
  if (def.shape === 'titanic') {
    add(0,0,4,5.2,2.6,18,rust,0.08,0,0.05,0.9,0.12);
    add(0,0.2,-11,4.8,2.2,12,rust,-0.05,0.08,0.1,0.9,0.12);
    add(0,1.8,5,4.2,0.3,15,wood,0.08,0,0.05,0.92,0.02);
    add(0,2.8,4,3.0,1.8,7,[0.34,0.30,0.26],0.08,0,0.04,0.88,0.1);
    add(0,4.2,4.5,2.2,1.0,4.5,[0.30,0.28,0.24],0.1,0,0.04,0.88,0.1);
    addCyl(-1.2,4.8,6,0.35,2.4,dark,0.08,0,0.05,0.75,0.35);
    addCyl(1.2,4.8,6,0.35,2.4,dark,0.08,0,0.05,0.75,0.35);
    addCyl(-1.2,4.6,2.5,0.35,2.2,dark,0.08,0,0.05,0.75,0.35);
    addCyl(1.2,4.6,2.5,0.35,2.2,dark,0.08,0,0.05,0.75,0.35);
    add(0,-1.4,3,4.0,0.8,14,[0.22,0.16,0.12],0.08,0,0.05,0.95,0.05);
  } else if (def.shape === 'warship') {
    add(0,0,0,4.2,2.4,16,[0.28,0.30,0.32],0.04,0,0.12,0.82,0.25);
    add(0,1.6,0,3.2,0.4,12,[0.24,0.26,0.28],0.04,0,0.1,0.85,0.2);
    add(0,2.8,-1,2.2,2.0,4.5,[0.30,0.32,0.34],0.04,0,0.08,0.8,0.25);
    addCyl(0,3.2,4.5,0.55,3.2,[0.26,0.28,0.30],1.45,0,0,0.7,0.35);
    addCyl(0,3.0,-6,0.5,2.8,[0.26,0.28,0.30],1.55,0,0,0.7,0.35);
  } else if (def.shape === 'carrier') {
    add(0,0,0,6.0,2.6,20,[0.30,0.32,0.34],0.03,0,0.08,0.84,0.22);
    add(0,1.8,0,7.5,0.3,22,[0.34,0.36,0.38],0.03,0,0.08,0.88,0.18);
    add(4.2,3.2,-2,1.6,2.6,5,[0.28,0.30,0.32],0.03,0,0.06,0.82,0.22);
  } else if (def.shape === 'sub') {
    addCyl(0,0,0,1.4,10,[0.34,0.36,0.38],Math.PI/2,0,0.12,0.65,0.45);
    add(0,1.2,-1,0.8,1.0,1.8,[0.30,0.32,0.34],0,0,0.1,0.7,0.4);
    addCyl(0,0,5.2,0.9,1.5,[0.32,0.34,0.36],Math.PI/2,0,0.12,0.65,0.45);
  } else if (def.shape === 'cargo') {
    add(0,0,0,4.0,2.2,12,rust,0.06,0,0.1,0.9,0.12);
    add(0,1.5,0,3.4,0.3,10,wood,0.06,0,0.1,0.92,0.03);
    add(0,2.4,-3,2.4,1.8,3.5,[0.40,0.38,0.34],0.05,0,0.08,0.86,0.1);
    for (let i=0;i<3;i++) add(-1.2+i*1.2,2.0,2.5,1.0,1.0,1.2,i%2?rust:dark,0.1,0.2*i,0.05,0.85,0.2);
  } else if (def.shape === 'galleon') {
    add(0,0,0,3.4,2.4,11,wood,0.1,0,0.15,0.92,0.02);
    add(0,1.8,0,3.0,0.25,9.5,[0.34,0.24,0.14],0.1,0,0.15,0.92,0.02);
    addCyl(0,4.5,1.5,0.18,7,[0.30,0.22,0.14],0.12,0,0.08,0.9,0.02);
    addCyl(0,3.5,-3,0.15,5.5,[0.30,0.22,0.14],0.18,0,0.1,0.9,0.02);
    add(0,1.2,5.5,2.2,1.8,2.5,wood,0.12,0,0.15,0.92,0.02);
  } else if (def.shape === 'plane') {
    addCyl(0,0,0,1.1,9,pale,Math.PI/2,0.2,0.15,0.6,0.55);
    add(0,0.2,1.5,12,0.18,2.6,pale,0.15,0.2,0.1,0.62,0.5);
    add(0,0.8,-3.5,4.5,0.15,1.6,pale,0.1,0.2,0.1,0.62,0.5);
  } else if (def.shape === 'capsule') {
    M4.compose(m, M.v3(x, y, z), M.v3(0.5, rotY, 0.3), M.v3(s,s,s));
    b.sphere(m,2.2,12,8,[0.58,0.60,0.62],0.45,0.6);
    add(0,-1.8,0,2.4,1.2,2.4,[0.36,0.38,0.40],0.4,0,0.2,0.7,0.4);
  } else if (def.shape === 'yacht') {
    add(0,0,0,2.8,1.8,9,[0.72,0.74,0.76],0.08,0,0.12,0.55,0.25);
    add(0,1.2,0,2.4,0.3,7.5,[0.56,0.44,0.28],0.08,0,0.12,0.75,0.05);
    add(0,2.0,-1.5,1.8,1.2,3.2,[0.82,0.84,0.86],0.08,0,0.1,0.5,0.2);
  } else if (def.shape === 'temple') {
    add(0,0.5,0,8,1.0,8,[0.42,0.40,0.36],0,0,0,0.95,0.02);
    for (let i=0;i<4;i++) for (let j=0;j<4;j++) if (i===0||i===3||j===0||j===3) addCyl(-3+i*2,2.5,-3+j*2,0.45,4,[0.48,0.46,0.42],0,0,0,0.92,0.02);
    add(0,5.0,0,7,0.8,7,[0.38,0.36,0.32],0,0,0,0.95,0.02);
    add(0,1.2,0,2.0,1.4,2.0,[0.52,0.48,0.30],0,0,0,0.8,0.1);
  } else {
    add(0,0,0,3.5,2.0,10,rust,0.05,0,0.1,0.88,0.15);
  }
}

/* ------------------------------------------------------------- 世界物件 */
const World = OS.World = {
  islands: [], loot: [], sites: [], wrecks: [], properties: [], staticMesh: null, shoreMasks: new Float32Array(40),
  shoreCount: 0, seed: 1337,

  generate(gl, seed, type) {
    this.seed = seed || 1337;
    const wtype = (OS.Save && OS.Save.worldType) ? OS.Save.worldType(type) : 'standard';
    const typeName = (OS.Save && OS.Save.worldTypeName) ? OS.Save.worldTypeName(wtype) : '標準海洋';
    // 標準海洋保持原本數值；其他型態只調整島嶼規模與外海密度
    const isLand = wtype === 'land';
    const peakScale = wtype === 'amplified' ? 1.55 : (wtype === 'flat' ? 0.42 : (isLand ? 0.55 : 1));
    const radiusScale = wtype === 'archipelago' ? 0.62 : (wtype === 'amplified' ? 1.16 : 1);
    const outerCount = wtype === 'archipelago' ? 12 : 8;
    const outerBase = wtype === 'archipelago' ? 1180 : 1420;
    this.type = wtype;
    const b = new OS.Batch();
    let rng = this.seed;
    const rr = () => { rng = (rng * 1664525 + 1013904223) % 4294967296; return rng / 4294967296; };

    this.islands = [];
    this.loot = [];
    this.sites = [];
    this.wrecks = [];
    this.properties = [];
    // 每個掉落物帶自己的相位、旋轉與浮力速度，讓漂浮不再整齊畫一
    const addLoot = (o) => this.loot.push(Object.assign({
      baseY: o.pos.y, phase: rr() * Math.PI * 2, rot: rr() * Math.PI * 2,
      spin: 0.12 + rr() * 0.22, vel: 0, tilt: 0
    }, o));
    if (this.staticMesh && this.staticMesh.dispose) this.staticMesh.dispose();
    const names = ['白骨礁', '沉鐘島', '綠蔭環礁', '黑岩群島', '潮汐墳場', '遺忘沙洲', '斜陽嶼', '斷桅島'];
    const layout = [
      { a: -0.35, d: 300, r: 62, peak: 24, palms: 26, rocks: 16 },
      { a: 1.70, d: 520, r: 84, peak: 38, palms: 34, rocks: 24 },
      { a: 3.05, d: 720, r: 48, peak: 16, palms: 16, rocks: 12 },
      { a: 4.30, d: 470, r: 70, peak: 30, palms: 28, rocks: 18 },
      { a: 5.35, d: 880, r: 110, peak: 52, palms: 44, rocks: 30 },
      { a: 2.36, d: 1080, r: 58, peak: 20, palms: 20, rocks: 14 }
    ];
    // 陸地世界：出生點正前方是一大片可開車、可蓋房子的新手大陸
    if (isLand) {
      layout.unshift({ a: Math.PI / 2, d: 132, r: 120, peak: 30, palms: 72, rocks: 36, mainland: true });
    }
    // 外海程序化群島：沒有隱形邊界，越往外航行仍有島嶼、淺灘與地標
    for (let k = 0; k < outerCount; k++) {
      const a = k / outerCount * TAU + rr() * 0.55;
      const d = outerBase + k * 210 + rr() * 260;
      layout.push({
        a, d,
        r: 62 + rr() * 64,
        peak: 18 + rr() * 34,
        palms: 14 + Math.floor(rr() * 18),
        rocks: 10 + Math.floor(rr() * 16)
      });
    }
    layout.forEach((L, idx) => {
      const x = Math.cos(L.a) * L.d, z = Math.sin(L.a) * L.d;
      const radius = L.r * radiusScale;
      const peak = L.peak * peakScale;
      const isl = {
        x, z, radius, peak, seed: (idx + 1) * 3.77 + 1.1,
        palms: wtype === 'flat' ? Math.max(4, Math.round(L.palms * 0.6)) : L.palms,
        rocks: L.rocks, name: L.mainland ? '新手大陸' : names[idx % names.length], index: idx
      };
      isl.heightAt = (px, pz) => {
        const dist = Math.hypot(px - isl.x, pz - isl.z);
        const rr2 = dist / isl.radius;
        const n = M.fbm2(px * 0.018 + isl.seed * 7.3, pz * 0.018 - isl.seed * 3.1, 5);
        const n2 = M.fbm2(px * 0.06 - isl.seed, pz * 0.06 + isl.seed, 3);
        const falloff = 1 - M.smoothstep(0.30, 1.02, rr2);
        return (isl.peak * (0.35 + n * 0.95) + n2 * 2.2) * falloff - 2.6;
      };
      this.islands.push(isl);
      island(b, isl);
      if (L.mainland) {
        const site = mainlandFeatures(b, isl);
        if (site && site.y > 0.4) this.sites.push(site);
      }
      // 島上戰利品
      const nLoot = 2 + (idx % 3);
      for (let i = 0; i < nLoot; i++) {
        const ang = rr() * TAU, rad = (0.15 + rr() * 0.6) * radius;
        const px = x + Math.cos(ang) * rad, pz = z + Math.sin(ang) * rad;
        const py = isl.heightAt(px, pz);
        if (py < 0.6) continue;
        addLoot({
          pos: M.v3(px, py + 0.4, pz), kind: rr() < 0.25 ? 'crate' : (rr() < 0.6 ? 'scrap' : 'fiber'),
          taken: false, radius: 2.2, label: rr() < 0.3 ? '廢棄補給箱' : '可搜刮的殘骸'
        });
      }
    });

    // 鑽油平台
    const rig = oilRig(b, 620, -340);
    this.sites.push(Object.assign({ type: 'rig', name: '廢棄鑽油平台' }, rig));
    addLoot({ pos: M.v3(rig.x + 5, rig.deck + 1.2, rig.z - 4), kind: 'blueprint', taken: false, radius: 2.5, label: '鏽蝕工具箱' });
    addLoot({ pos: M.v3(rig.x - 4, rig.deck + 1.2, rig.z + 4), kind: 'alloy', taken: false, radius: 2.5, label: '合金儲藏箱' });
    addLoot({ pos: M.v3(rig.x + 1, rig.deck + 1.2, rig.z + 6), kind: 'beacon', taken: false, radius: 2.5, label: '無線電信標' });

    // 沉船
    shipwreck(b, -430, 520, 0.7);
    addLoot({ pos: M.v3(-430, 4.4, 520), kind: 'crate', taken: false, radius: 3.0, label: '船長艙補給箱' });
    addLoot({ pos: M.v3(-427, 4.0, 514), kind: 'safe', taken: false, radius: 3.0, label: '鏽蝕保險箱' });
    this.sites.push({ type: 'wreck', name: '擱淺貨輪', x: -430, z: 520 });

    // 海底遺跡：二戰戰機
    planeWreck(b, -180, -17, -290);
    addLoot({ pos: M.v3(-180, -15.0, -290), kind: 'alloy', taken: false, radius: 4.0, label: '戰機殘骸（合金）', deep: 17 });
    // 海底實驗室
    seaLab(b, 350, -34, 240);
    addLoot({ pos: M.v3(350, -31.0, 240), kind: 'blueprint', taken: false, radius: 5.0, label: '海底實驗室資料庫', deep: 34 });
    this.sites.push({ type: 'lab', name: '海底實驗室', x: 350, z: 240 });

    // 水下遺骸：20 種，含鐵達尼號，分散於海底
    const wreckDefs = OS.WRECK_DEFS || [];
    const wreckUsed = [];
    for (let wi = 0; wi < wreckDefs.length; wi++) {
      const wd = wreckDefs[wi];
      let wx = 0, wz = 0, ok = false;
      for (let tries = 0; tries < 80 && !ok; tries++) {
        const ang = rr() * TAU;
        const dist = 260 + rr() * 1700 + wi * 35;
        wx = Math.cos(ang) * dist;
        wz = Math.sin(ang) * dist;
        ok = true;
        for (const isl of this.islands) {
          if (M.dist(wx, wz, isl.x, isl.z) < isl.radius + 80) { ok = false; break; }
        }
        if (ok) for (const u of wreckUsed) { if (M.dist(wx, wz, u.x, u.z) < 120) { ok = false; break; } }
      }
      if (!ok) { wx = Math.cos(wi * 0.9) * (500 + wi * 90); wz = Math.sin(wi * 0.9) * (500 + wi * 90); }
      wreckUsed.push({ x: wx, z: wz });
      const wy = -Math.max(12, wd.depth || 20) + M.rnd(-1.5, 1.5);
      const rotY = rr() * TAU;
      wreckMesh(b, wd, wx, wy, wz, rotY);
      this.wrecks.push({
        id: wd.id, defId: wd.id, name: wd.name, en: wd.en, desc: wd.desc,
        x: wx, y: wy, z: wz, rotY, depth: Math.abs(wy),
        radius: 6 + (wd.scale || 1) * 4,
        reward: Object.assign({}, wd.reward || {}),
        discovered: false, looted: false
      });
    }

    // 島嶼地產：每座島嶼生成可購買地產點（GTA 式開發）
    const propTypes = [
      { id:'villa', name:'海景別墅', price:18000, desc:'私人別墅，可休息恢復狀態並作為展示基地。' },
      { id:'dock', name:'私人碼頭', price:8500, desc:'可停泊與整備船隻的專屬碼頭。' },
      { id:'garage', name:'島嶼車庫', price:12000, desc:'停放越野車並可整備補給的車庫。' },
      { id:'outpost', name:'貿易前哨站', price:15000, desc:'島上商業據點，可休息並管理補給。' },
      { id:'house', name:'濱海小屋', price:9800, desc:'溫馨小屋，可作為島上落腳點與休息處。' },
      { id:'shop', name:'島嶼商店', price:22000, desc:'私人商店，可快速補給並獲得交易便利。' }
    ];
    for (const isl of this.islands) {
      if (isl.radius < 45) continue;
      const nProps = Math.min(3, 1 + ((isl.index || 0) % 3));
      for (let pi = 0; pi < nProps; pi++) {
        const pt = propTypes[(isl.index + pi) % propTypes.length];
        const ang = (pi / nProps) * TAU + isl.seed;
        const rad = isl.radius * M.rnd(0.28, 0.55);
        const px = isl.x + Math.cos(ang) * rad;
        const pz = isl.z + Math.sin(ang) * rad;
        const py = isl.heightAt(px, pz);
        if (py < 1.2) continue;
        this.properties.push({
          id: 'prop_' + isl.index + '_' + pi,
          island: isl.index, islandName: isl.name,
          type: pt.id, name: isl.name + '・' + pt.name,
          desc: pt.desc, price: pt.price + (isl.index * 600),
          x: px, y: py, z: pz, radius: 4.5,
          owned: false
        });
      }
    }

    this.staticMesh = b.build(gl);

    // 海洋著色器用的島嶼遮罩
    this.shoreMasks = new Float32Array(40);
    this.shoreCount = 0;
    for (const isl of this.islands) {
      if (this.shoreCount >= 10) break;
      const i = this.shoreCount * 4;
      this.shoreMasks[i] = isl.x; this.shoreMasks[i + 1] = isl.z;
      this.shoreMasks[i + 2] = isl.radius; this.shoreMasks[i + 3] = 0;
      this.shoreCount++;
    }
    OS.log('世界生成完成（' + typeName + '）：' + this.islands.length + ' 島嶼 · ' + this.loot.length + ' 戰利品點 · ' + b.vcount + ' 頂點');
  },

  heightAt(x, z) {
    // 島嶼地形高度（用於著陸 / 碰撞）
    let best = -999;
    for (const isl of this.islands) {
      if (Math.abs(x - isl.x) > isl.radius * 1.2 || Math.abs(z - isl.z) > isl.radius * 1.2) continue;
      if (isl.heightAt) best = Math.max(best, isl.heightAt(x, z));
    }
    if (best > -0.5) return best;
    // 邊緣緩衝：避免島嶼邊緣因浮點/半徑判定落差穿透，但不把玩家拉到水下
    return best > -2.0 ? -0.5 : -Infinity;
  },
  collidesCity(x, z, r = 0.8) {
    for (const isl of this.islands) {
      const blocks = isl.cityBlocks;
      if (!blocks || !blocks.length) continue;
      if (Math.abs(x - isl.x) > isl.radius * 1.3 || Math.abs(z - isl.z) > isl.radius * 1.3) continue;
      for (const b of blocks) {
        const dx = Math.abs(x - b.x) - (b.hw + r);
        const dz = Math.abs(z - b.z) - (b.hd + r);
        if (dx < 0 && dz < 0) return b;
      }
    }
    return null;
  },
  nearestIsland(x, z) {
    let best = null, bd = 1e9;
    for (const isl of this.islands) {
      const d = M.dist(x, z, isl.x, isl.z) - isl.radius;
      if (d < bd) { bd = d; best = isl; }
    }
    return { isl: best, dist: bd };
  }
};

/* --------------------------------------------------------------- 漂流物 */
const DEBRIS_TYPES = [
  { kind: 'plank',   w: 26, res: { wood: 2 },            color: [0.38, 0.27, 0.16], size: [1.6, 0.16, 0.45], label: '漂流木板' },
  { kind: 'plank',   w: 20, res: { wood: 2 },            color: [0.33, 0.23, 0.14], size: [1.2, 0.14, 0.4], label: '漂流木板' },
  { kind: 'plastic', w: 16, res: { plastic: 3 },         color: [0.62, 0.66, 0.68], size: [0.8, 0.2, 0.6], label: '塑膠殘塊' },
  { kind: 'cloth',   w: 10, res: { cloth: 2 },           color: [0.68, 0.66, 0.58], size: [0.9, 0.08, 0.9], label: '帆布碎片' },
  { kind: 'barrel',  w: 8,  res: { metal: 3, plastic: 1 }, color: [0.45, 0.30, 0.14], size: [0.5, 0.9, 0.5], label: '金屬油桶' },
  { kind: 'crate',   w: 6,  res: { wood: 1, metal: 1, cloth: 1 }, color: [0.42, 0.30, 0.17], size: [0.9, 0.8, 0.9], label: '漂浮補給箱' },
  { kind: 'buoy',    w: 3,  res: { plastic: 4 },         color: [0.75, 0.20, 0.16], size: [0.55, 0.7, 0.55], label: '浮球' }
];
function pickDebrisType() {
  const total = DEBRIS_TYPES.reduce((a, t) => a + (t.w || 1), 0);
  let r = Math.random() * total;
  for (const t of DEBRIS_TYPES) { r -= (t.w || 1); if (r <= 0) return t; }
  return DEBRIS_TYPES[0];
}

OS.Debris = class {
  constructor() {
    this.items = [];
    this.spawnTimer = 0;
  }
  spawnOne(x, z, forceKind) {
    const t = forceKind ? (DEBRIS_TYPES.find(d => d.kind === forceKind) || pickDebrisType()) : pickDebrisType();
    const item = {
      type: t, pos: M.v3(x, 0, z), rot: M.rnd(0, TAU), rotSpeed: M.rnd(-0.09, 0.09),
      phase: M.rnd(0, TAU), life: 420, collected: false, bob: M.rnd(0, TAU), sink: M.rnd(0.35, 0.7)
    };
    this.items.push(item);
    return item;
  }
  /* 以 2–4 件一撮的方式生成，間隔很久，不再滿海都是垃圾 */
  spawnCluster(cx, cz) {
    const n = M.rndi(2, 4);
    const baseRot = M.rnd(0, TAU);
    for (let i = 0; i < n; i++) {
      const d = M.rnd(0.5, 3.5), a = baseRot + M.rnd(-0.9, 0.9);
      this.spawnOne(cx + Math.cos(a) * d, cz + Math.sin(a) * d);
    }
  }
  reset() {
    this.items.length = 0;
    for (let g = 0; g < 4; g++) {
      const a = Math.random() * TAU, d = M.rnd(28, 115);
      this.spawnCluster(Math.cos(a) * d, Math.sin(a) * d);
    }
    this.spawnTimer = M.rnd(12, 24);
  }
  update(dt, game) {
    const p = game.player.pos;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.items.length < 30) {
      this.spawnTimer = M.rnd(16, 34);
      const a = M.rnd(0, TAU), d = M.rnd(55, 120);
      this.spawnCluster(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d);
    }
    const w = OS.Weather;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.phase += dt;
      it.rot += it.rotSpeed * dt;
      const drift = 0.22 + w.windSpeed * 1.15;
      it.pos.x += w.windDir.x * drift * dt + Math.sin(it.phase * 0.31 + it.bob) * 0.035 * dt;
      it.pos.z += w.windDir.z * drift * dt + Math.cos(it.phase * 0.27 + it.bob) * 0.035 * dt;
      const h = OS.Waves.height(it.pos.x, it.pos.z);
      it.pos.y = h + 0.05 + Math.sin(it.phase * 1.2 + it.bob) * 0.035;
      if (it.collected) { it.life -= dt; if (it.life <= 0) this.items.splice(i, 1); continue; }
      if (M.dist(it.pos.x, it.pos.z, p.x, p.z) > 175) { this.items.splice(i, 1); }
    }
  }
  nearest(x, z, maxDist) {
    let best = null, bd = maxDist * maxDist;
    for (const it of this.items) {
      if (it.collected) continue;
      const d = M.dist2(x, z, it.pos.x, it.pos.z);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
  collect(it) {
    it.collected = true;
    it.life = 0.01;
  }
};

/* --------------------------------------------------------------- 海洋生物 */
OS.Fish = class {
  constructor(x, z, depth, seed) {
    this.pos = M.v3(x, depth, z);
    this.home = M.v3(x, depth, z);
    this.dir = M.rnd(0, TAU);
    this.speed = M.rnd(0.6, 1.6);
    this.size = M.rnd(0.25, 0.75);
    this.phase = M.rnd(0, TAU);
    this.fleeTimer = 0;
  }
  update(dt, game) {
    const p = game.player;
    let target = this.home;
    const dx = this.pos.x - p.pos.x, dz = this.pos.z - p.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 9 && p.inWater) {
      this.fleeTimer = 3;
      target = M.v3(this.pos.x + dx * 3, this.pos.y, this.pos.z + dz * 3);
    }
    this.fleeTimer -= dt;
    const ang = Math.atan2(target.z - this.pos.z, target.x - this.pos.x) + Math.sin(this.phase * 0.7) * 0.8;
    this.dir = M.wrapAngle(this.dir + M.wrapAngle(ang - this.dir) * Math.min(1, dt * 0.8));
    const sp = this.speed * (this.fleeTimer > 0 ? 3.2 : 1);
    this.pos.x += Math.cos(this.dir) * sp * dt;
    this.pos.z += Math.sin(this.dir) * sp * dt;
    this.pos.y = this.home.y + Math.sin(this.phase * 0.9) * 0.6 + Math.sin(game.time * 0.5 + this.phase) * 0.3;
    this.phase += dt * 2.2;
    if (M.dist(this.home.x, this.home.z, this.pos.x, this.pos.z) > 26) {
      this.dir = Math.atan2(this.home.z - this.pos.z, this.home.x - this.pos.x);
    }
  }
};

OS.Shark = class {
  constructor(x, z, scale) {
    this.pos = M.v3(x, -0.6, z);
    this.vel = M.v3(0, 0, 0);
    this.dir = M.rnd(0, TAU);
    this.scale = scale || 1;
    this.hp = 100;
    this.state = 'patrol';
    this.biteCd = 0;
    this.phase = M.rnd(0, TAU);
    this.target = null;
    this.attackCd = 0;
    this.stunned = 0;
    this.flash = 0;
    this.dead = false;
    this.deathT = 0;
  }
  update(dt, game) {
    if (this.dead) {
      // 死亡後不再攻擊：紅色傷害閃光快速消退，緩慢翻肚下沉而不是懸在水面
      this.deathT = (this.deathT || 0) + dt;
      this.flash = Math.max(0, this.flash - dt * 4.5);
      this.stunned = Math.max(0, this.stunned - dt);
      const seabed = OS.Waves.height(this.pos.x, this.pos.z) - 6.5;
      this.pos.y = M.lerp(this.pos.y, seabed, Math.min(1, dt * 0.8));
      return;
    }
    this.flash = Math.max(0, this.flash - dt * 2.6);
    const p = game.player;
    const raft = game.raft;
    this.phase += dt * (1.6 + this.scale * 0.3);
    this.biteCd -= dt;
    this.attackCd -= dt;
    this.stunned -= dt;
    if (this.stunned > 0) {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      return;
    }
    const blood = game.blood || 0;
    // 站在木筏甲板、庇護所或木橋上的玩家受到保護，鯊魚不能隔著船體咬人
    const playerProtected = !!(p.onRaft || p.onShelter || (game.insideShelter && game.insideShelter(p.pos.x, p.pos.z)));
    const playerInWater = p.inWater && !playerProtected;
    const dp = M.dist(this.pos.x, this.pos.z, p.pos.x, p.pos.z);
    let tx = this.pos.x + Math.cos(this.dir) * 10, tz = this.pos.z + Math.sin(this.dir) * 10;
    let speed = 1.6 * this.scale;

    if (playerInWater && (dp < 26 + blood * 12) && blood > 0.05) {
      this.state = 'hunt';
      tx = p.pos.x; tz = p.pos.z; speed = 4.4 * this.scale;
      if (dp < 1.8 && this.biteCd <= 0) {
        p.hurt(12 + this.scale * 8, '被鯊魚咬傷');
        this.biteCd = 1.6;
        game.particles.splash(p.pos.x, p.pos.y, p.pos.z, 16, [0.8, 0.12, 0.1]);
        OS.Audio.bite();
      }
    } else if (blood > 0.15 && raft && raft.allInstances().length > 0) {
      this.state = 'attackRaft';
      const mod = raft.randomModuleNear(this.pos.x, this.pos.z);
      if (mod) {
        tx = mod.x; tz = mod.z; speed = 2.6 * this.scale;
        const dm = M.dist(this.pos.x, this.pos.z, mod.x, mod.z);
        if (dm < 2.4 && this.biteCd <= 0) {
          raft.damageModule(mod.inst, 6 + this.scale * 5);
          this.biteCd = 2.0;
          game.particles.splash(mod.x, OS.Waves.height(mod.x, mod.z), mod.z, 14, [0.85, 0.9, 0.95]);
          OS.Audio.bite();
        }
      }
    } else {
      this.state = 'patrol';
      if (dp < 14) { tx = this.pos.x - (p.pos.x - this.pos.x); tz = this.pos.z - (p.pos.z - this.pos.z); speed = 2.2 * this.scale; }
      else {
        // 環繞木筏
        const baseX = raft ? raft.center.x : 0, baseZ = raft ? raft.center.z : 0;
        const ang = this.phase * 0.35;
        tx = baseX + Math.cos(ang) * (18 + this.scale * 6);
        tz = baseZ + Math.sin(ang) * (18 + this.scale * 6);
        speed = 1.5 * this.scale;
      }
    }
    // 鯊魚繞開庇護所與木橋，不會從平台中間穿過去
    if (game.insideShelter && game.insideShelter(this.pos.x, this.pos.z)) {
      let sx = raft ? raft.center.x : 0, sz = raft ? raft.center.z : 0, sd = Infinity;
      for (const s of (game.shelters || [])) {
        const d = M.dist2(this.pos.x, this.pos.z, s.pos.x, s.pos.z);
        if (d < sd) { sd = d; sx = s.pos.x; sz = s.pos.z; }
      }
      tx = this.pos.x + (this.pos.x - sx) * 3;
      tz = this.pos.z + (this.pos.z - sz) * 3;
      speed = Math.max(speed, 3.4 * this.scale);
    }
    const ang = Math.atan2(tz - this.pos.z, tx - this.pos.x);
    this.dir = M.wrapAngle(this.dir + M.wrapAngle(ang - this.dir) * dt * 1.6);
    const bob = OS.Waves.height(this.pos.x, this.pos.z);
    const targetY = (this.state === 'patrol' ? bob - 0.9 : bob - 0.5);
    this.pos.y = M.lerp(this.pos.y, targetY + Math.sin(this.phase * 0.6) * 0.25, dt * 2.2);
    this.vel.x = Math.cos(this.dir) * speed; this.vel.z = Math.sin(this.dir) * speed;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
  }
  hurt(dmg, game) {
    this.hp -= dmg;
    this.flash = 0.35;
    this.stunned = 0.7;
    game.particles.splash(this.pos.x, this.pos.y, this.pos.z, 18, [0.7, 0.05, 0.05]);
    if (this.hp <= 0) {
      this.dead = true;
      game.onSharkKilled(this);
    }
  }
};

OS.Leviathan = class {
  constructor(game) {
    this.pos = M.v3(game.player.pos.x + M.rnd(-60, 60), -4, game.player.pos.z + M.rnd(-60, 60));
    this.phase = 0;
    this.state = 'circle';
    this.hp = 9999;
    this.scale = 4.2;
    this.dir = 0;
    this.ramCd = 6;
  }
  update(dt, game) {
    this.phase += dt;
    const raft = game.raft;
    const cx = raft ? raft.center.x : 0, cz = raft ? raft.center.z : 0;
    this.ramCd -= dt;
    if (this.state === 'circle') {
      const ang = this.phase * 0.18;
      const r = 46;
      const tx = cx + Math.cos(ang) * r, tz = cz + Math.sin(ang) * r;
      this.dir = Math.atan2(tz - this.pos.z, tx - this.pos.x);
      this.pos.x += Math.cos(this.dir) * 5 * dt;
      this.pos.z += Math.sin(this.dir) * 5 * dt;
      this.pos.y = OS.Waves.height(this.pos.x, this.pos.z) - 2.4 + Math.sin(this.phase) * 0.4;
      if (this.ramCd <= 0) { this.state = 'ram'; this.ramCd = 14; }
    } else if (this.state === 'ram') {
      const tx = cx, tz = cz;
      this.dir = Math.atan2(tz - this.pos.z, tx - this.pos.x);
      const speed = 15;
      this.pos.x += Math.cos(this.dir) * speed * dt;
      this.pos.z += Math.sin(this.dir) * speed * dt;
      this.pos.y = OS.Waves.height(this.pos.x, this.pos.z) - 1.6;
      game.particles.splash(this.pos.x, this.pos.y, this.pos.z, 6, [0.8, 0.85, 0.9], 2);
      if (M.dist(this.pos.x, this.pos.z, cx, cz) < 7) {
        this.state = 'circle';
        game.shake(1.6, 1.2);
        game.raft.applyDamageAll(16);
        game.player.sanity = Math.max(0, game.player.sanity - 9);
        game.toast('某種巨大的東西撞上了你的庇護所。', 'bad');
        if (game.player.sanity < 25) game.player.sanity = 0;
        OS.Audio.thunder();
        game.particles.splash(cx, 0, cz, 40, [0.9, 0.95, 1.0], 2.2);
      }
    }
  }
};

OS.Birds = class {
  constructor(n) {
    this.list = [];
    for (let i = 0; i < n; i++) {
      this.list.push({ pos: M.v3(M.rnd(-200, 200), M.rnd(18, 40), M.rnd(-200, 200)), phase: M.rnd(0, TAU), speed: M.rnd(4, 7), cx: M.rnd(-200, 200), cz: M.rnd(-200, 200), r: M.rnd(20, 60) });
    }
  }
  update(dt, game) {
    for (const b of this.list) {
      b.phase += dt * 0.3;
      b.pos.x = b.cx + Math.cos(b.phase) * b.r;
      b.pos.z = b.cz + Math.sin(b.phase) * b.r;
      b.pos.y += Math.sin(game.time * 0.8 + b.phase) * dt * 0.6;
    }
  }
};

})(window.OS);
