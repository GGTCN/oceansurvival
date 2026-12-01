/* ============================================================================
   Ocean Survival: Deep Horizon  —  shelter.js
   海上庇護所：獨立浮台 / 連接木橋 / 床與跳夜 / 逐級外觀 / 燈火與神殿
   ========================================================================== */
'use strict';
(function (OS) {
const M = OS.M, M4 = OS.M4;
const P = OS.Progression;
const TAU = M.TAU;

const _m = M4.create(), _m2 = M4.create();
const ZERO = { x: 0, y: 0, z: 0 };
const ONE = { x: 1, y: 1, z: 1 };

const WOOD = [0.42, 0.31, 0.19];
const WOOD_D = [0.28, 0.20, 0.12];
const WOOD_L = [0.56, 0.43, 0.27];
const STONE = [0.46, 0.47, 0.45];
const GOLD = [0.82, 0.66, 0.28];
const TEAL = [0.24, 0.48, 0.52];
const CLOTH = [0.70, 0.66, 0.56];
const GLASS = [0.48, 0.74, 0.80];

OS.Shelter = class Shelter {
  constructor(game, tier, angle) {
    this.game = game;
    this.tier = M.clamp(Math.round(tier || 1), 1, P.SHELTER.length - 1);
    this.angle = angle === undefined ? -Math.PI / 2 : angle;
    const c = game.raft.center;
    this.offsetDist = 9;
    this.pos = M.v3(c.x + Math.cos(this.angle) * 9, 0, c.z + Math.sin(this.angle) * 9);
    this.y = game.raft.y + this.stats.deck;
    this.yaw = Math.atan2(Math.cos(this.angle), Math.sin(this.angle)); // local +Z 指向外海
    this.phase = Math.random() * TAU;
    this.spin = Math.random() * TAU;
    this.name = this.stats.name;
    this.lights = [];
    this.updatePlacement(0, game);
  }

  get stats() { return P.shelterStats(this.tier); }
  get next() { return P.nextShelter(this.tier); }

  get start() {
    // 木筏邊緣到庇護所平台的橋（世界座標）
    const c = this.game.raft.center;
    const ext = this.game.raft.extent();
    return M.v3(c.x + Math.cos(this.angle) * (ext * 0.92), 0, c.z + Math.sin(this.angle) * (ext * 0.92));
  }
  get end() {
    const r = this.stats.radius;
    return M.v3(this.pos.x - Math.cos(this.angle) * (r * 0.62), 0, this.pos.z - Math.sin(this.angle) * (r * 0.62));
  }

  updatePlacement(dt, game) {
    const c = game.raft.center;
    const ext = game.raft.extent();
    const need = ext + this.stats.radius * 0.72 + 1.8;
    this.offsetDist = M.lerp(this.offsetDist || need, need, dt > 0 ? Math.min(1, dt * 2.2) : 1);
    this.pos.x = c.x + Math.cos(this.angle) * this.offsetDist;
    this.pos.z = c.z + Math.sin(this.angle) * this.offsetDist;
    void dt;
  }

  update(dt, game) {
    this.updatePlacement(dt, game);
    this.phase += dt * 0.9;
    this.spin += dt * 0.55;
    const st = this.stats;
    // 跟隨木筏高度但保持水平，不再個別隨浪傾斜或上下劇烈晃動
    const bob = Math.sin(this.phase) * (0.008 + st.tier * 0.003);
    // 直接跟隨木筏高度，只保留極小的視覺呼吸感，避免平台與甲板錯位
    this.y = game.raft.y + st.deck + bob;
    this.yaw = Math.atan2(Math.cos(this.angle), Math.sin(this.angle));
  }

  /* 站立的平台或木橋高度 */
  surfaceAt(x, z) {
    const r = this.stats.radius;
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < (r * 0.86) * (r * 0.86)) return this.y + 0.02;
    // 木橋：由木筏邊緣延伸到平台
    const a = this.start, b = this.end;
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    if (len2 < 0.01) return -Infinity;
    const t = M.clamp(((x - a.x) * abx + (z - a.z) * abz) / len2, 0, 1);
    const px = a.x + abx * t, pz = a.z + abz * t;
    if (M.dist2(x, z, px, pz) < 0.72 * 0.72) {
      const rt = this.game.raft.y;
      return M.lerp(rt, this.y + 0.02, M.smoothstep(0, 1, t));
    }
    return -Infinity;
  }

  /* 庇護所與木橋的水平範圍：供鯊魚、床鋪與建造判定使用 */
  contains(x, z) {
    const r = this.stats.radius * 0.86;
    if (M.dist2(x, z, this.pos.x, this.pos.z) < r * r) return true;
    const a = this.start, b = this.end;
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    if (len2 < 0.01) return false;
    const t = M.clamp(((x - a.x) * abx + (z - a.z) * abz) / len2, 0, 1);
    return M.dist2(x, z, a.x + abx * t, a.z + abz * t) < 0.82 * 0.82;
  }

  interactables() {
    const st = this.stats;
    return [{
      pos: M.v3(this.pos.x, this.y + 1.05, this.pos.z), radius: st.radius * 0.72 + 1.2,
      type: 'shelter', shelter: this,
      label: '庇護所：' + st.name + ' Lv.' + this.tier + '（床 / 升級）'
    }];
  }

  render(R) {
    const t = this.tier, st = this.stats, r = st.radius;
    const x = this.pos.x, y = this.y, z = this.pos.z;
    this.base = M4.compose(this.base || M4.create(), M.v3(x, y, z), M.v3(0, this.yaw, 0), ONE);
    this.lights.length = 0;
    const night = OS.Weather.night;
    const box = (lx, ly, lz, sx, sy, sz, col, o) => {
      M4.compose(_m2, M.v3(lx, ly, lz), ZERO, M.v3(sx, sy, sz));
      R.box(M4.multiply(_m, this.base, _m2), col, o || {});
    };
    const cyl = (lx, ly, lz, rad, h, col, o) => {
      M4.compose(_m2, M.v3(lx, ly, lz), ZERO, M.v3(rad * 2, h, rad * 2));
      R.cylinder(M4.multiply(_m, this.base, _m2), col, o || {});
    };
    const sph = (lx, ly, lz, sx, sy, sz, col, o) => {
      M4.compose(_m2, M.v3(lx, ly, lz), ZERO, M.v3(sx, sy, sz));
      R.sphere(M4.multiply(_m, this.base, _m2), col, o || {});
    };

    /* --- 平台與浮筒 --- */
    cyl(0, -0.16, 0, r, 0.34, t >= 6 ? STONE : WOOD, { roughness: 0.82, wetness: 0.9 });
    cyl(0, -0.36, 0, r * 0.92, 0.24, WOOD_D, { roughness: 0.9, wetness: 1 });
    const pontoons = t >= 5 ? 6 : 4;
    for (let i = 0; i < pontoons; i++) {
      const a = i / pontoons * TAU + 0.4;
      cyl(Math.cos(a) * r * 0.72, -0.62, Math.sin(a) * r * 0.72, 0.42, 0.95, [0.36, 0.29, 0.19], { roughness: 0.92, metal: 0.1 });
      cyl(Math.cos(a) * r * 0.72, -0.30, Math.sin(a) * r * 0.72, 0.46, 0.12, [0.40, 0.23, 0.13], { roughness: 0.55, metal: 0.6 });
    }
    // 甲板縫隙
    for (let i = -2; i <= 2; i++) {
      box(0, 0.005, i * (r * 0.28), r * 1.55, 0.03, 0.06, WOOD_D, { roughness: 0.9 });
    }
    // 護欄
    const railN = t >= 4 ? 14 : 10;
    for (let i = 0; i < railN; i++) {
      const a = i / railN * TAU;
      if (Math.abs(M.wrapAngle(a - (this.yaw + Math.PI))) < 0.34) continue; // 面向木筏處留橋口
      box(Math.cos(a) * r * 0.92, 0.34, Math.sin(a) * r * 0.92, 0.07, 0.68, 0.07, WOOD_D, { roughness: 0.85 });
    }
    for (let i = 0; i < 2; i++) {
      const rr = r * (0.66 + i * 0.26);
      cyl(0, 0.68 + i * 0.0, 0, rr, 0.05, WOOD_D, { roughness: 0.8 });
    }

    /* --- 木橋 --- */
    const ext = this.game.raft.extent();
    const len = Math.max(0.6, this.offsetDist - ext * 0.92 - r * 0.62);
    const bz0 = -r * 0.62;
    const plankN = Math.max(3, Math.round(len / 0.42));
    for (let i = 0; i < plankN; i++) {
      const zz = bz0 - (i + 0.5) * (len / plankN);
      box(0, 0.02, zz, 1.15, 0.09, len / plankN * 0.92, i % 2 ? WOOD_L : WOOD, { roughness: 0.86 });
    }
    box(-0.58, 0.36, bz0 - len * 0.5, 0.05, 0.7, len, WOOD_D, { roughness: 0.85 });
    box(0.58, 0.36, bz0 - len * 0.5, 0.05, 0.7, len, WOOD_D, { roughness: 0.85 });

    /* --- 建築本體 --- */
    if (t >= 2) {
      const w = r * 0.78, hgt = 1.9 + t * 0.07, d = r * 0.62;
      const zc = -r * 0.05;
      // 牆體（留出面向橋的開口）
      box(0, hgt * 0.5, zc - d * 0.5, w * 2, hgt, 0.16, WOOD, { roughness: 0.84 });
      box(-w, hgt * 0.5, zc, 0.16, hgt, d, WOOD, { roughness: 0.84 });
      box(w, hgt * 0.5, zc, 0.16, hgt, d, WOOD, { roughness: 0.84 });
      box(-w * 0.55, hgt * 0.5, zc + d * 0.5, w * 0.9, hgt, 0.14, WOOD, { roughness: 0.84 });
      // 窗
      if (t >= 4) {
        box(-w, hgt * 0.58, zc, 0.06, hgt * 0.3, d * 0.5, GLASS, { roughness: 0.08, metal: 0.2, emissive: night > 0.35 ? 0.55 : 0.05, emissiveColor: [1, 0.74, 0.4] });
        box(w, hgt * 0.58, zc, 0.06, hgt * 0.3, d * 0.5, GLASS, { roughness: 0.08, metal: 0.2, emissive: night > 0.35 ? 0.55 : 0.05, emissiveColor: [1, 0.74, 0.4] });
        box(0, hgt * 0.6, zc - d * 0.5, w * 0.6, hgt * 0.28, 0.06, GLASS, { roughness: 0.1, emissive: night > 0.35 ? 0.4 : 0.02, emissiveColor: [1, 0.7, 0.4] });
      }
      /* --- 可走進去的室內：木地板、地毯、床、桌椅、貨架、壁燈 --- */
      box(0, 0.035, zc, w * 2 - 0.26, 0.07, d - 0.14, WOOD_L, { roughness: 0.88, wetness: 0 });
      for (let i = -3; i <= 3; i++) {
        box(i * (w * 0.42), 0.078, zc, 0.03, 0.012, d - 0.2, WOOD_D, { roughness: 0.95, wetness: 0 });
      }
      box(0, 0.09, zc + 0.12, w * 1.02, 0.025, d * 0.48,
        t >= 5 ? [0.20, 0.34, 0.40] : [0.42, 0.17, 0.13], { roughness: 1, wetness: 0 });

      // 床：木框、床墊、枕頭、折疊好的毛毯
      const bx = -w * 0.56, bz = zc - d * 0.05;
      box(bx, 0.21, bz, 1.42, 0.26, 1.78, WOOD_D, { roughness: 0.9, wetness: 0 });
      box(bx, 0.41, bz, 1.32, 0.18, 1.66, CLOTH, { roughness: 0.96, wetness: 0 });
      box(bx, 0.54, bz - 0.60, 1.02, 0.14, 0.40, [0.94, 0.92, 0.84], { roughness: 1, wetness: 0 });
      box(bx, 0.50, bz + 0.34, 1.26, 0.10, 0.86, t >= 5 ? TEAL : [0.30, 0.40, 0.47], { roughness: 0.92, wetness: 0 });
      for (const dz of [-0.78, 0.78]) box(bx, 0.44, bz + dz, 1.44, 0.42, 0.10, WOOD_D, { roughness: 0.9, wetness: 0 });

      // 木桌、四隻桌腳、兩張椅子
      const tx = w * 0.32, tz = zc + 0.02;
      box(tx, 0.64, tz, 1.02, 0.09, 0.72, WOOD_L, { roughness: 0.82, wetness: 0 });
      for (const dx of [-0.40, 0.40]) for (const dz of [-0.26, 0.26]) {
        cyl(tx + dx, 0.31, tz + dz, 0.05, 0.62, WOOD_D, { roughness: 0.9, wetness: 0 });
      }
      for (const cz of [tz - 0.82, tz + 0.82]) {
        box(tx, 0.42, cz, 0.52, 0.08, 0.46, WOOD, { roughness: 0.88, wetness: 0 });
        box(tx, 0.70, cz + (cz < tz ? -0.20 : 0.20), 0.52, 0.52, 0.07, WOOD, { roughness: 0.88, wetness: 0 });
      }
      // 桌上的煤油燈與筆記
      cyl(tx + 0.22, 0.76, tz, 0.09, 0.18, [0.82, 0.74, 0.52], { metal: 0.5, roughness: 0.5 });
      sph(tx + 0.22, 0.88, tz, 0.09, 0.11, 0.09, [1, 0.82, 0.46],
        { emissive: night > 0.25 ? 2.2 : 0.1, emissiveColor: [1, 0.72, 0.34], wetness: 0 });
      box(tx - 0.20, 0.70, tz, 0.30, 0.02, 0.22, [0.86, 0.84, 0.74], { roughness: 1, wetness: 0 });
      if (night > 0.25) this.lights.push({ x: tx + 0.22, y: 0.9, z: tz, c: [1, 0.74, 0.38], p: 2.2 });

      // 後牆貨架：兩層木板＋罐頭與瓶罐
      for (let s = 0; s < 2; s++) {
        const sy = 0.84 + s * 0.62;
        box(0, sy, zc - d * 0.5 + 0.24, w * 1.25, 0.09, 0.46, WOOD_D, { roughness: 0.9, wetness: 0 });
        for (let j = -2; j <= 2; j++) {
          const jx = j * w * 0.24;
          cyl(jx, sy + 0.16, zc - d * 0.5 + 0.24, 0.09, 0.24,
            j % 2 ? [0.52, 0.58, 0.50] : [0.68, 0.50, 0.32], { metal: 0.35, roughness: 0.5, wetness: 0 });
        }
      }
      // 壁燈與天花板橫樑：夜裡屋內是暖色的，不再是一片黑
      for (const lx of [-w * 0.66, w * 0.66]) {
        const ly = hgt * 0.66, lz = zc - d * 0.5 + 0.20;
        box(lx, ly, lz, 0.16, 0.22, 0.10, WOOD_D, { roughness: 0.8, wetness: 0 });
        sph(lx, ly, lz + 0.10, 0.11, 0.15, 0.11, [1, 0.76, 0.40],
          { emissive: night > 0.25 ? 3.0 : 0.12, emissiveColor: [1, 0.70, 0.32], wetness: 0 });
        if (night > 0.25) this.lights.push({ x: lx, y: ly, z: lz + 0.14, c: [1, 0.70, 0.34], p: 2.8 });
      }
      for (let i = -1; i <= 1; i++) {
        box(0, hgt - 0.12, zc + i * d * 0.32, w * 2, 0.11, 0.11, WOOD_D, { roughness: 0.9, wetness: 0 });
      }

      // 可裝飾的牆面：航海圖、魚拓、盆栽與掛鉤，讓室內更像住人的地方
      box(-w * 0.18, hgt * 0.58, zc - d * 0.5 + 0.13, 0.86, 0.56, 0.03,
        [0.84, 0.80, 0.66], { roughness: 1, wetness: 0 });
      box(-w * 0.18, hgt * 0.58, zc - d * 0.5 + 0.16, 0.72, 0.44, 0.01,
        [0.62, 0.72, 0.66], { roughness: 1, wetness: 0 });
      for (const dx of [-0.20, 0.08, 0.24]) {
        box(-w * 0.18 + dx, hgt * 0.57, zc - d * 0.5 + 0.18, 0.18, 0.012, 0.02,
          [0.28, 0.36, 0.34], { roughness: 1, wetness: 0 });
      }
      for (let i = 0; i < 2; i++) {
        const hx = w * (0.12 + i * 0.34);
        box(hx, hgt * 0.55, zc - d * 0.5 + 0.14, 0.46, 0.30, 0.04,
          [0.72, 0.66, 0.52], { roughness: 0.95, wetness: 0 });
        sph(hx, hgt * 0.55, zc - d * 0.5 + 0.18, 0.20, 0.09, 0.05,
          t >= 5 ? TEAL : [0.30, 0.44, 0.40], { roughness: 0.5, metal: 0.2, wetness: 0 });
      }
      if (t >= 3) {
        const px = -w * 0.78;
        cyl(px, 0.30, zc + d * 0.34, 0.24, 0.42, [0.44, 0.30, 0.20], { roughness: 0.9, wetness: 0 });
        for (let i = 0; i < 5; i++) {
          const a = i / 5 * TAU;
          sph(px + Math.cos(a) * 0.16, 0.62 + (i % 2) * 0.10, zc + d * 0.34 + Math.sin(a) * 0.14,
            0.14, 0.24, 0.14, [0.22 + (i % 2) * 0.08, 0.48, 0.28], { roughness: 0.9, wetness: 0 });
        }
      }

      // 屋頂
      const roofCol = t >= 7 ? TEAL : (t >= 4 ? [0.30, 0.42, 0.46] : CLOTH);
      if (t >= 7) {
        box(0, hgt + 0.26, zc, w * 2.3, 0.24, d * 1.5, roofCol, { roughness: 0.6, metal: 0.25 });
        box(0, hgt + 0.55, zc, w * 1.6, 0.3, d * 1.05, roofCol, { roughness: 0.6, metal: 0.25 });
        box(0, hgt + 0.82, zc, w * 0.9, 0.28, d * 0.6, roofCol, { roughness: 0.5, metal: 0.3 });
        for (let i = -1; i <= 1; i++) {
          cyl(i * w * 0.5, hgt + 0.95, zc, 0.05, 0.35, GOLD, { metal: 0.9, roughness: 0.25 });
          sph(i * w * 0.5, hgt + 1.14, zc, 0.09, 0.09, 0.09, [1, 0.8, 0.35], { emissive: 1.4, emissiveColor: [1, 0.72, 0.25] });
        }
      } else {
        box(0, hgt + 0.28, zc, w * 2.2, 0.16, d * 1.35, roofCol, { roughness: 0.9 });
        box(0, hgt + 0.42, zc, w * 1.5, 0.2, d * 0.95, roofCol, { roughness: 0.88 });
      }
      // 門
      box(0, 0.72, zc + d * 0.5 + 0.03, 0.7, 1.44, 0.08, WOOD_D, { roughness: 0.88 });
      // 門口燈
      if (night > 0.3) {
        this.lights.push({ x: 0, y: 1.55, z: zc + d * 0.5 + 0.15 });
        sph(0, 1.62, zc + d * 0.5 + 0.13, 0.1, 0.13, 0.1, [1, 0.78, 0.38],
          { emissive: 3.6, emissiveColor: [1, 0.66, 0.28], roughness: 0.4 });
      }
    } else {
      // 第一階：陽傘、補給箱與折疊床
      box(-r * 0.34, 0.3, -r * 0.2, 0.85, 0.45, 0.55, CLOTH, { roughness: 0.95 });
      box(r * 0.35, 0.25, -r * 0.24, 0.6, 0.5, 0.6, WOOD, { roughness: 0.9 });
      cyl(-r * 0.34, 1.1, -r * 0.2, 0.035, 1.7, WOOD_D, { roughness: 0.85 });
      cyl(-r * 0.34, 1.88, -r * 0.2, r * 0.46, 0.12, t >= 2 ? TEAL : CLOTH, { roughness: 0.9 });
    }

    /* --- 高階外觀 --- */
    if (t >= 3) {
      // 儲水槽
      cyl(-r * 0.55, 0.62, -r * 0.42, 0.34, 1.1, [0.36, 0.50, 0.54], { roughness: 0.35, metal: 0.3 });
      cyl(-r * 0.55, 1.18, -r * 0.42, 0.35, 0.08, STONE, { roughness: 0.5, metal: 0.6 });
    }
    if (t >= 5) {
      // 燈塔
      const lx = r * 0.58, lz = -r * 0.4;
      cyl(lx, 1.45, lz, 0.36, 2.9, [0.62, 0.60, 0.54], { roughness: 0.8 });
      cyl(lx, 2.95, lz, 0.42, 0.2, STONE, { roughness: 0.6 });
      cyl(lx, 3.3, lz, 0.28, 0.55, GLASS, { roughness: 0.06, metal: 0.3, emissive: night > 0.2 ? 1.4 : 0.12, emissiveColor: [1, 0.82, 0.42] });
      sph(lx, 3.64, lz, 0.22, 0.18, 0.22, GOLD, { metal: 0.9, roughness: 0.25 });
      if (night > 0.2) {
        this.lights.push({ x: lx, y: 3.3, z: lz });
        sph(lx, 3.3, lz, 0.5, 0.5, 0.5, [1, 0.9, 0.6],
          { emissive: 5.2, emissiveColor: [1, 0.8, 0.4], roughness: 0.3 });
      }
    }
    if (t >= 6) {
      // 要塞護牆與城垛
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU;
        const px = Math.cos(a) * r * 0.84, pz = Math.sin(a) * r * 0.84;
        box(px, 0.42, pz, 0.62, 0.84, 0.62, STONE, { roughness: 0.9 });
        box(px, 0.94, pz, 0.82, 0.24, 0.82, [0.52, 0.52, 0.49], { roughness: 0.88 });
      }
      // 旗幟
      cyl(r * 0.45, 2.2, r * 0.3, 0.05, 2.2, WOOD_D, { roughness: 0.8 });
      box(r * 0.45 + 0.42, 2.85, r * 0.3, 0.8, 0.5, 0.04, [0.5, 0.14, 0.14], { roughness: 0.9 });
    }
    if (t >= 7) {
      // 宮殿拱門與金色裝飾
      for (let i = -1; i <= 1; i += 2) {
        cyl(i * r * 0.55, 0.95, r * 0.18, 0.18, 1.9, [0.78, 0.76, 0.68], { roughness: 0.55 });
        cyl(i * r * 0.55, 1.9, r * 0.18, 0.28, 0.16, GOLD, { metal: 0.92, roughness: 0.22 });
      }
      box(0, 2.05, r * 0.18, r * 1.35, 0.2, 0.34, GOLD, { metal: 0.9, roughness: 0.25 });
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TAU + Math.PI / 4;
        sph(Math.cos(a) * r * 0.72, 0.32, Math.sin(a) * r * 0.72, 0.11, 0.11, 0.11,
          [1, 0.86, 0.5], { emissive: 1.1, emissiveColor: [1, 0.72, 0.3], roughness: 0.35 });
      }
    }
    if (t >= 8) {
      // 海中神殿：三層基座 + 立柱 + 黃金圓頂
      const layers = 3;
      for (let i = 0; i < layers; i++) {
        const w = r * (1.30 - i * 0.28);
        box(0, 0.38 + i * 0.5, -r * 0.05, w, 0.5, w * 0.82, [0.72, 0.71, 0.66], { roughness: 0.72 });
      }
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU;
        const px = Math.cos(a) * r * 0.62, pz = Math.sin(a) * r * 0.62;
        cyl(px, 2.0, pz, 0.13, 2.5, [0.82, 0.81, 0.75], { roughness: 0.5, metal: 0.15 });
        cyl(px, 3.25, pz, 0.2, 0.14, GOLD, { metal: 0.92, roughness: 0.2 });
      }
      cyl(0, 3.15, -r * 0.05, r * 0.72, 0.34, GOLD, { metal: 0.9, roughness: 0.24 });
      sph(0, 3.55, -r * 0.05, r * 0.62, r * 0.48, r * 0.62, GOLD, { metal: 0.95, roughness: 0.2 });
      sph(0, 3.98, -r * 0.05, 0.2, 0.3, 0.2, [1, 0.88, 0.5], { emissive: 2.8, emissiveColor: [1, 0.78, 0.3] });
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * TAU;
        sph(Math.cos(a) * r * 0.9, 0.18, Math.sin(a) * r * 0.9, 0.16, 0.16, 0.16,
          [1, 0.88, 0.5], { emissive: 2.2, emissiveColor: [1, 0.74, 0.3] });
      }
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * TAU + 0.5;
        box(Math.cos(a) * r * 0.66, 2.3, Math.sin(a) * r * 0.66, 0.06, 1.7, 0.7, [0.46, 0.16, 0.16], { roughness: 0.85 });
      }
      this.lights.push({ x: 0, y: 3.4, z: -r * 0.05 });
    }
  }
};

})(window.OS);
