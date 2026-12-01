/* ============================================================================
   Ocean Survival: Deep Horizon  —  dungeon.js
   深淵副本：5 個截然不同的場景、專屬角色外觀、刀戰波次、金幣獎勵與傳送門
   每個副本進入後冷卻 2 小時（獨立 localStorage key，不碰進度存檔）
   完全使用既有 WebGL 物件批次（R.box / sphere / cylinder），無新渲染管線
   ========================================================================== */
'use strict';
(function (OS) {
const M = OS.M, M4 = OS.M4;

const FLOOR = 8;          // 副本地板高度（高於海面，完全封閉）
const CEIL = 21;
const HALF = 17;          // 方形競技場半徑
const SPAWN = { x: 0, y: FLOOR, z: 10 };
const PORTAL = { x: 0, y: FLOOR, z: -14.2 };
// 副本冷卻：獨立 key，完全不寫入進度存檔，避免設定異動損毀存檔
const CD_KEY = 'os_dungeon_cooldown_v1';
const CD_MS = OS.DUNGEON_COOLDOWN_MS = 2 * 60 * 60 * 1000;
const _a = M4.create(), _b = M4.create(), _c = M4.create(), _d = M4.create();

function tr(base, x, y, z, sx, sy, sz, rx, ry, rz) {
  return M4.multiply(_c, base, M4.compose(_a, M.v3(x, y, z),
    { x: rx || 0, y: ry || 0, z: rz || 0 }, M.v3(sx, sy, sz)));
}
function put(R, base, x, y, z, sx, sy, sz, col, opt, rx, ry, rz) {
  R.box(tr(base, x, y, z, sx, sy, sz, rx, ry, rz), col, opt);
}
function angLerp(a, b, t) {
  let d = M.wrapAngle(b - a);
  return a + d * t;
}

/* 怪物定義：血量、速度、傷害、間隔、賞金、體型 */
const TYPES = OS.DUNGEON_TYPES = {
  slime:  { name: '深淵史萊姆', hp: 36,  speed: 2.0, dmg: 8,  atk: 1.25, reward: 14, scale: 0.85, color: [0.20, 0.72, 0.48], eye: [0.75, 1.0, 0.55] },
  zombie: { name: '溺水船員',   hp: 74,  speed: 1.55, dmg: 14, atk: 1.45, reward: 26, scale: 1.00, color: [0.30, 0.48, 0.46], eye: [1.0, 0.35, 0.22] },
  wraith: { name: '怨靈',       hp: 58,  speed: 2.55, dmg: 11, atk: 1.05, reward: 32, scale: 0.95, color: [0.42, 0.30, 0.66], eye: [0.45, 0.92, 1.0] },
  brute:  { name: '金庫守衛',   hp: 230, speed: 1.20, dmg: 26, atk: 1.70, reward: 180, scale: 1.55, color: [0.44, 0.20, 0.18], eye: [1.0, 0.62, 0.12] }
};
const WAVES = [
  ['slime', 'slime', 'slime'],
  ['slime', 'slime', 'zombie', 'zombie'],
  ['zombie', 'zombie', 'wraith', 'wraith', 'slime'],
  ['wraith', 'wraith', 'wraith', 'zombie', 'zombie', 'slime'],
  ['brute', 'wraith', 'wraith', 'zombie', 'zombie', 'slime', 'slime']
];

/* 五張地圖：各自不同的場景結構、天花板高度、柱位、火把配置、
   專屬角色外觀（skin/sleeve/blade）與怪物色調（mobTint）*/
const MAPS = OS.DUNGEON_MAPS = [
  { id:'vault', name:'沉沒金庫', en:'THE SUNKEN VAULT', desc:'海淵下的古老金庫，青色符文與暖橙火把交織。入門首選。', tier:1,
    floor:[0.35,0.34,0.39], floorEdge:[0.31,0.38,0.34], wall:[0.35,0.35,0.41], wallLow:[0.29,0.38,0.33],
    fog:[0.085,0.080,0.105], fogDensity:0.0058, torch:[1.00,0.62,0.28], accent:[0.18,0.80,0.95],
    decor:'rune', difficulty:1, swap:{}, scene:'vault', ceil:21,
    unlockCost:{ wood:4, cloth:2 },
    pillars:[[-12,-12],[12,-12],[-12,12],[12,12]],
    torches:[[-13,-13],[0,-13],[13,-13],[-13,0],[13,0],[-13,13],[0,13],[13,13]],
    hero:{ name:'沉庫潛行者', skin:[0.74,0.55,0.40], sleeve:[0.11,0.13,0.18], blade:[0.98,0.99,1.0] },
    mobTint:[1,1,1] },
  { id:'reef', name:'珊瑚神殿', en:'CORAL SANCTUM', desc:'被珊瑚吞沒的淺海神殿，水光通透；溺水船員化為怨靈。', tier:2,
    floor:[0.40,0.47,0.45], floorEdge:[0.31,0.53,0.51], wall:[0.37,0.51,0.49], wallLow:[0.27,0.56,0.57],
    fog:[0.10,0.19,0.19], fogDensity:0.0050, torch:[0.55,1.00,0.78], accent:[0.35,1.00,0.82],
    decor:'coral', difficulty:1.12, swap:{ zombie:'wraith' }, scene:'reef', ceil:18,
    unlockCost:{ wood:8, cloth:4 },
    pillars:[[-11,0],[-5.5,-9.5],[5.5,-9.5],[11,0],[5.5,9.5],[-5.5,9.5]],
    torches:[[-13,0],[-6.5,-11.3],[6.5,-11.3],[13,0],[6.5,11.3],[-6.5,11.3]],
    hero:{ name:'珊瑚守衛', skin:[0.62,0.78,0.70], sleeve:[0.10,0.30,0.28], blade:[0.72,1.0,0.86] },
    mobTint:[0.72,1.06,0.94] },
  { id:'wreck', name:'冰封沉船', en:'FROZEN WRECK', desc:'北極海沉船，冰層反射冷光；史萊姆換成更耐打的船員。', tier:3,
    floor:[0.45,0.51,0.57], floorEdge:[0.39,0.49,0.61], wall:[0.43,0.51,0.61], wallLow:[0.37,0.51,0.67],
    fog:[0.12,0.16,0.22], fogDensity:0.0052, torch:[0.62,0.86,1.00], accent:[0.62,0.92,1.00],
    decor:'ice', difficulty:1.25, swap:{ slime:'zombie' }, scene:'wreck', ceil:17,
    unlockCost:{ wood:12, cloth:6, metal:4 },
    pillars:[[-10,-8],[10,-8],[-10,6],[10,6]],
    torches:[[-14,-10],[14,-10],[-14,10],[14,10],[0,-14],[0,14]],
    hero:{ name:'冰封船員', skin:[0.78,0.84,0.90], sleeve:[0.16,0.26,0.38], blade:[0.86,0.96,1.0] },
    mobTint:[0.84,0.94,1.16] },
  { id:'foundry', name:'熔岩鑄造廠', en:'MAGMA FOUNDRY', desc:'海底火山工廠，岩漿照亮每個角落；怨靈被守衛取代。', tier:4,
    floor:[0.47,0.37,0.33], floorEdge:[0.53,0.31,0.23], wall:[0.47,0.35,0.31], wallLow:[0.56,0.29,0.21],
    fog:[0.18,0.10,0.08], fogDensity:0.0056, torch:[1.00,0.52,0.18], accent:[1.00,0.48,0.12],
    decor:'lava', difficulty:1.45, swap:{ wraith:'brute' }, scene:'foundry', ceil:20,
    unlockCost:{ wood:18, cloth:10, metal:8 },
    pillars:[[-13,-6],[13,-6],[-13,6],[13,6]],
    torches:[[-14,-12],[0,-12],[14,-12],[-14,12],[0,12],[14,12]],
    hero:{ name:'熔爐工匠', skin:[0.82,0.62,0.46], sleeve:[0.30,0.12,0.08], blade:[1.0,0.78,0.42] },
    mobTint:[1.16,0.80,0.68] },
  { id:'abyss', name:'深淵神殿', en:'ABYSSAL TEMPLE', desc:'終極試煉，紫黑空間中只有符文發光；最危險的怪物組合。', tier:5,
    floor:[0.39,0.35,0.49], floorEdge:[0.35,0.33,0.47], wall:[0.39,0.35,0.51], wallLow:[0.33,0.31,0.47],
    fog:[0.14,0.10,0.20], fogDensity:0.0054, torch:[0.80,0.58,1.00], accent:[0.72,0.50,1.00],
    decor:'obelisk', difficulty:1.7, swap:{ slime:'wraith', zombie:'brute' }, scene:'abyss', ceil:26,
    unlockCost:{ wood:25, cloth:15, metal:10, alloy:1 },
    pillars:[[-10,-10],[10,-10],[-10,10],[10,10],[0,-13],[0,13]],
    torches:[[-14,-14],[14,-14],[-14,14],[14,14],[-7,0],[7,0]],
    hero:{ name:'深淵行者', skin:[0.62,0.55,0.78], sleeve:[0.16,0.10,0.28], blade:[0.86,0.72,1.0] },
    mobTint:[0.92,0.76,1.18] }
];

class Dungeon {
  constructor(game) {
    this.game = game;
    this.active = false;
    this.map = MAPS[0];
    this.mapId = MAPS[0].id;
    this.phase = 'idle';          // idle | spawn | fight | intermission | clear
    this.wave = 0;
    this.monsters = [];
    this.effects = [];
    this.coinsEarned = 0;
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.elapsed = 0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.phaseTimer = 0;
    this.attackCd = 0;
    this.dmgCd = 0;
    this.swing = 0;
    this.bob = 0;
    this.snapshot = null;
    this.fogColor = [0.035, 0.030, 0.045];
    this.fogDensity = 0.011;
    this._lanternPhase = Math.random() * 10;
    this._portalSpin = 0;
    this._bannerTimer = 0;
  }

  /* ------------------------------------------------------------ 副本冷卻 */
  // 讀寫獨立 key，完全不碰進度存檔；任何例外都安全降級為「無冷卻」
  _readCooldowns() {
    try {
      const raw = localStorage.getItem(CD_KEY);
      const o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { return {}; }
  }
  _writeCooldowns(o) {
    try { localStorage.setItem(CD_KEY, JSON.stringify(o)); } catch (e) { /* file:// 或隱私模式忽略 */ }
  }
  cooldownLeft(mapId) {
    if (OS.Cheats && OS.Cheats.on('cheatNoDungeonCD')) return 0;
    const t = this._readCooldowns()[mapId || this.mapId];
    return typeof t === 'number' ? Math.max(0, t + CD_MS - Date.now()) : 0;
  }
  cooldownText(mapId) {
    const ms = this.cooldownLeft(mapId);
    if (ms <= 0) return '';
    const total = Math.ceil(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return h + ' 小時 ' + m + ' 分';
    if (m > 0) return m + ' 分 ' + s + ' 秒';
    return s + ' 秒';
  }
  markCooldown(mapId) {
    try {
      const cd = this._readCooldowns();
      cd[mapId || this.mapId] = Date.now();
      this._writeCooldowns(cd);
    } catch (e) { /* 忽略 */ }
  }
  // 用材料提前解除冷卻：只改獨立冷卻 key，完全不碰進度存檔
  clearCooldown(mapId) {
    const id = mapId || this.mapId;
    try {
      const cd = this._readCooldowns();
      delete cd[id];
      this._writeCooldowns(cd);
    } catch (e) { /* 忽略 */ }
    return this.cooldownLeft(id) <= 0;
  }
  // 該圖提前解鎖所需材料（UI 直接讀這份資料顯示）
  unlockCost(mapId) {
    const m = MAPS.find(x => x.id === (mapId || this.mapId));
    return m && m.unlockCost ? m.unlockCost : {};
  }

  /* ------------------------------------------------------------ 進出副本 */
  enter(mapId) {
    if (this.active || !this.game || !this.game.started) return false;
    const g = this.game, p = g.player;
    const chosen = MAPS.find(m => m.id === mapId) || MAPS[0];
    const left = this.cooldownLeft(chosen.id);
    if (left > 0) {
      if (g.toast) g.toast(chosen.name + '尚在冷卻，' + this.cooldownText(chosen.id) + '後可再次挑戰。', 'bad');
      return false;
    }
    this.map = chosen;
    this.mapId = this.map.id;
    // 進入即標記 2 小時冷卻（不寫入進度存檔）
    this.markCooldown(this.mapId);
    this.fogColor = this.map.fog.slice();
    this.fogDensity = this.map.fogDensity;
    this.snapshot = {
      pos: M.v3(p.pos.x, p.pos.y, p.pos.z), yaw: p.yaw, pitch: p.pitch,
      health: p.health, hunger: p.hunger, thirst: p.thirst, stamina: p.stamina,
      equip: p.equip, tools: Object.assign({}, p.tools), dead: p.dead
    };
    this.active = true;
    this.phase = 'spawn';
    this.wave = 0; this.kills = 0; this.coinsEarned = 0; this.combo = 0;
    this.comboTimer = 0; this.elapsed = 0; this.monsters.length = 0;
    this.effects.length = 0; this.spawnQueue.length = 0;
    this.spawnTimer = 0; this.phaseTimer = 1.2; this.attackCd = 0;
    this.dmgCd = 1.2; this.swing = 0; this.bob = 0;
    p.dead = false;
    p.mode = 'walk';
    p.equip = 'knife';
    p.tools.knife = 1;
    p.underwater = false; p.inWater = false; p.onRaft = false;
    p.pos = M.v3(SPAWN.x, SPAWN.y, SPAWN.z);
    p.vel = M.v3(0, 0, 0);
    // forward = (-sin yaw, ·, -cos yaw)，yaw=0 才會看向北方的出口傳送門（z = -14.2）
    p.yaw = 0; p.pitch = -0.04;
    p.camPos = M.v3(p.pos.x, p.pos.y + p.height, p.pos.z);
    if (OS.UI) { OS.UI.closeAll(); OS.UI.setCrosshair(true); }
    g.shake(0.7, 0.5);
    g.toast('你踏進了' + this.map.name + '。只有一把刀，活下來。', 'good');
    this.banner(this.map.name, this.map.en);
    this.showHUD(true);
    this.nextWave();
    return true;
  }

  exit(reason) {
    if (!this.active) return;
    const g = this.game, p = g.player, s = this.snapshot;
    this.active = false;
    this.phase = 'idle';
    this.monsters.length = 0;
    this.effects.length = 0;
    this.showHUD(false);
    if (s) {
      p.pos = M.v3(s.pos.x, s.pos.y, s.pos.z);
      p.yaw = s.yaw; p.pitch = s.pitch;
      p.health = reason === 'dead' ? Math.max(28, s.health * 0.45) : s.health;
      p.hunger = s.hunger; p.thirst = s.thirst; p.stamina = s.stamina;
      p.equip = s.equip; p.tools = s.tools; p.dead = !!s.dead;
      p.underwater = false; p.inWater = false;
      p.camPos = M.v3(p.pos.x, p.pos.y + p.height, p.pos.z);
    }
    if (reason === 'dead') {
      const lost = Math.round(this.coinsEarned * 0.3);
      if (lost > 0 && g.prog) g.prog.coins = Math.max(0, g.prog.coins - lost);
      g.toast('你被拖出副本，失去了 ◈ ' + lost + '。', 'bad');
    } else if (reason === 'clear') {
      const bonus = 120 + this.wave * 40;
      g.addCoins(bonus, true);
      g.toast(this.map.name + '已清空！通關獎勵 ◈ ' + bonus, 'good');
    } else {
      g.toast('已離開' + this.map.name + '。', 'info');
    }
    g.shake(0.4, 0.4);
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(g);
    this.snapshot = null;
  }

  die() {
    this.game.toast('你倒在了' + this.map.name + '深處。', 'bad');
    this.exit('dead');
  }

  /* ---------------------------------------------------------------- 波次 */
  waveList() {
    const swap = (this.map && this.map.swap) || {};
    return WAVES.map(w => w.map(t => swap[t] || t));
  }

  nextWave() {
    const waves = this.waveList();
    this.wave++;
    if (this.wave > waves.length) { this.clear(); return; }
    this.spawnQueue = waves[this.wave - 1].slice();
    this.phase = 'spawn';
    this.spawnTimer = 0.4;
    const label = this.wave === waves.length ? '最終波 · 守衛甦醒' : '第 ' + this.wave + ' 波';
    this.banner(label, '剩餘 ' + this.spawnQueue.length + ' 隻敵人');
    OS.Audio.thunder();
  }

  spawn(type) {
    const def = TYPES[type];
    const diff = (this.map && this.map.difficulty) || 1;
    const a = Math.random() * Math.PI * 2;
    const d = M.rnd(10.5, 15);
    const hp = Math.round(def.hp * diff);
    const m = {
      type, def,
      x: M.clamp(Math.cos(a) * d, -HALF + 2, HALF - 2),
      z: M.clamp(Math.sin(a) * d, -HALF + 2, HALF - 2),
      y: FLOOR + (type === 'wraith' ? 0.9 : 0),
      dmgMul: diff, rewardMul: 1 + (diff - 1) * 0.8,
      hp, maxHp: hp,
      yaw: 0, anim: Math.random() * 10, atkCd: M.rnd(0.4, 1.2),
      hitFlash: 0, dying: false, dieT: 0, attackAnim: 0,
      spawnT: 0, bob: Math.random() * 6
    };
    m.yaw = Math.atan2(this.game.player.pos.x - m.x, this.game.player.pos.z - m.z);
    this.monsters.push(m);
    for (let i = 0; i < 14; i++) {
      const aa = Math.random() * Math.PI * 2;
      this.game.particles.add(m.x, FLOOR + 0.2, m.z,
        Math.cos(aa) * M.rnd(1, 3), M.rnd(1.5, 4), Math.sin(aa) * M.rnd(1, 3),
        M.rnd(0.4, 0.9), M.rnd(0.08, 0.2), def.eye, 2.5, 1.4);
    }
    return m;
  }

  clear() {
    this.phase = 'clear';
    this.banner(this.map.name + '已清空！', '傳送門已啟動 · 前往北方出口');
    OS.Audio.pickup();
    this.game.shake(1.0, 0.9);
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2, d = M.rnd(0, 6);
      this.game.particles.add(PORTAL.x + Math.cos(a) * d, FLOOR + M.rnd(0.2, 5), PORTAL.z + Math.sin(a) * d,
        Math.cos(a) * M.rnd(-2, 2), M.rnd(2, 7), Math.sin(a) * M.rnd(-2, 2),
        M.rnd(1.2, 2.6), M.rnd(0.08, 0.24), [1, 0.82, 0.32], -2, 0.7);
    }
  }

  banner(title, sub) {
    this._bannerTitle = title; this._bannerSub = sub;
    this._bannerTimer = 2.4;
    const t = document.getElementById('dgBannerTitle'), s = document.getElementById('dgBannerSub');
    if (t) t.textContent = title;
    if (s) s.textContent = sub;
    const el = document.getElementById('dgBanner');
    if (el) el.classList.remove('show');
    void el && el.offsetWidth;
    if (el) el.classList.add('show');
  }

  /* ------------------------------------------------------------ 玩家控制 */
  updatePlayer(p, dt) {
    const inp = OS.Input;
    if (inp.locked || inp.touch.enabled) {
      const sens = 0.0022;
      p.yaw -= inp.mouse.dx * sens;
      p.pitch = M.clamp(p.pitch - inp.mouse.dy * sens, -1.35, 1.35);
      p.yaw = M.wrapAngle(p.yaw);
    }
    let mf = 0, ms = 0;
    if (inp.down('KeyW')) mf += 1;
    if (inp.down('KeyS')) mf -= 1;
    if (inp.down('KeyD')) ms += 1;
    if (inp.down('KeyA')) ms -= 1;
    const len = Math.hypot(mf, ms) || 1;
    mf /= len; ms /= len;
    const sprint = inp.down('ShiftLeft') || inp.down('ShiftRight');
    const sp = (sprint && p.stamina > 2 ? 5.0 : 3.25) * (1 + this.combo * 0.012);
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
    let nx = p.pos.x + (-sin * mf + cos * ms) * sp * dt;
    let nz = p.pos.z + (-cos * mf - sin * ms) * sp * dt;
    // 牆壁碰撞
    const lim = HALF - 1.1;
    nx = M.clamp(nx, -lim, lim); nz = M.clamp(nz, -lim, lim);
    // 與怪物保持距離（避免被卡進模型）
    for (const m of this.monsters) {
      if (m.dying || m.type === 'wraith') continue;
      const dx = nx - m.x, dz = nz - m.z, d = Math.hypot(dx, dz), min = 1.05 * m.def.scale;
      if (d > 0.001 && d < min) { nx += dx / d * (min - d); nz += dz / d * (min - d); }
    }
    p.pos.x = M.clamp(nx, -lim, lim);
    p.pos.z = M.clamp(nz, -lim, lim);
    if (inp.hit('Space') && p.pos.y <= FLOOR + 0.01) p.vel.y = 4.4;
    p.vel.y -= 17 * dt;
    p.pos.y += p.vel.y * dt;
    if (p.pos.y < FLOOR) { p.pos.y = FLOOR; p.vel.y = 0; }
    if (sprint && (Math.abs(mf) + Math.abs(ms)) > 0.2) p.stamina = Math.max(0, p.stamina - 9 * dt);
    else p.stamina = Math.min(100, p.stamina + 12 * dt);
    const moving = Math.abs(mf) + Math.abs(ms) > 0.2;
    this.bob += dt * (sprint ? 13 : 9) * (moving ? 1 : 0.12);
    const bobY = moving ? Math.abs(Math.sin(this.bob)) * 0.045 : Math.sin(this.bob * 0.3) * 0.012;
    p.camPos.x = p.pos.x;
    p.camPos.y = p.pos.y + p.height + bobY;
    p.camPos.z = p.pos.z;
    p.walkPhase = this.bob;
    if (moving && Math.random() < dt * 2.4) {
      this.game.particles.add(p.pos.x, FLOOR + 0.06, p.pos.z,
        M.rnd(-0.3, 0.3), M.rnd(0.1, 0.5), M.rnd(-0.3, 0.3),
        0.5, 0.06, [0.42, 0.40, 0.38], 0.2, 1.6);
    }
    p.underwater = false; p.inWater = false; p.onRaft = false;
    p.oxygen = p.maxOxygen;
    p.hurtFlash = Math.max(0, p.hurtFlash - dt * 1.4);
  }

  /* ------------------------------------------------------------ 主更新 */
  update(dt, game) {
    const p = game.player;
    this.elapsed += dt;
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.dmgCd = Math.max(0, this.dmgCd - dt);
    this.swing = Math.max(0, this.swing - dt);
    game.attackCd = this.attackCd;
    game.swing = this.swing;
    game.hitFlash = Math.max(0, game.hitFlash - dt);
    OS.UI.setHitFlash(game.hitFlash > 0);
    game.shakeTime = Math.max(0, game.shakeTime - dt);
    if (game.shakeTime <= 0) game.shakeAmp = 0;
    this._portalSpin += dt * 0.8;
    this._lanternPhase += dt;
    if (this._bannerTimer > 0) {
      this._bannerTimer -= dt;
      const el = document.getElementById('dgBanner');
      if (el && this._bannerTimer <= 0) el.classList.remove('show');
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    this.updatePlayer(p, dt);

    // 進入／離開：E 或「互動」
    if (OS.Input.action('interact') && this.phase === 'clear') {
      if (M.dist(p.pos.x, p.pos.z, PORTAL.x, PORTAL.z) < 3.2) { this.exit('clear'); return; }
      game.toast('先走到北方的傳送門。', 'info');
    }
    if (OS.Input.hit('KeyG')) { this.exit('leave'); return; }
    // 離開按鈕
    if (OS.UI.open && OS.UI.open !== 'dungeon') { OS.Input.mouse.leftPressed = false; OS.Input.mouse.left = false; }
    // 按住左鍵／觸控大揮刀鈕可自動連砍；attack() 以 attackCd 控制節奏
    if (OS.Input.mouse.leftPressed || OS.Input.mouse.left) {
      OS.Input.mouse.leftPressed = false;
      this.attack(game);
    }

    if (this.phase === 'spawn') {
      this.phaseTimer -= dt;
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.spawnQueue.length) {
        this.spawn(this.spawnQueue.shift());
        this.spawnTimer = 0.55;
      }
      if (!this.spawnQueue.length && this.phaseTimer <= 0) this.phase = 'fight';
    } else if (this.phase === 'fight') {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.spawnQueue.length) {
        this.spawn(this.spawnQueue.shift());
        this.spawnTimer = 0.55;
      }
      const alive = this.monsters.some(m => !m.dying);
      if (!alive && !this.spawnQueue.length) {
        if (this.wave >= this.waveList().length) this.clear();
        else { this.phase = 'intermission'; this.phaseTimer = 3.0; this.banner('波次清除', '下一波即將到來'); OS.Audio.pickup(); }
      }
    } else if (this.phase === 'intermission') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.nextWave();
    }

    this.updateMonsters(dt, game);
    this.updateEffects(dt);

    game.particles.update(dt);
    OS.Renderer.particles.list = game.particles.list;
    if (this.phase === 'clear' && Math.random() < dt * 22) {
      const a = Math.random() * Math.PI * 2, d = M.rnd(0.2, 2.4);
      game.particles.add(PORTAL.x + Math.cos(a) * d, FLOOR + M.rnd(0.1, 4.5), PORTAL.z + Math.sin(a) * d,
        Math.cos(a) * 0.6, M.rnd(1.2, 3), Math.sin(a) * 0.6,
        M.rnd(0.6, 1.4), M.rnd(0.06, 0.16), [0.35, 0.92, 1.0], -0.6, 0.9);
    }
    this.updateHUD();
  }

  updateMonsters(dt, game) {
    const p = game.player;
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      m.anim += dt;
      m.hitFlash = Math.max(0, m.hitFlash - dt * 5);
      m.attackAnim = Math.max(0, m.attackAnim - dt * 2.5);
      if (m.dying) {
        m.dieT += dt;
        m.spawnT = Math.max(0, m.spawnT - dt);
        if (m.dieT > 0.6) this.monsters.splice(i, 1);
        continue;
      }
      m.spawnT = Math.min(1, m.spawnT + dt * 2.2);
      const dx = p.pos.x - m.x, dz = p.pos.z - m.z;
      const dist = Math.hypot(dx, dz);
      m.yaw = angLerp(m.yaw, Math.atan2(dx, dz), Math.min(1, dt * 5));
      const reach = 1.5 + m.def.scale * 0.5;
      if (dist > reach) {
        let vx = dx / (dist || 1), vz = dz / (dist || 1);
        // 簡單的分離力，避免怪物疊在一起
        for (const o of this.monsters) {
          if (o === m || o.dying) continue;
          const ox = m.x - o.x, oz = m.z - o.z, od = Math.hypot(ox, oz);
          if (od > 0.01 && od < 1.7) { vx += ox / od * 0.55; vz += oz / od * 0.55; }
        }
        const l = Math.hypot(vx, vz) || 1;
        const sp = m.def.speed * (0.86 + Math.sin(m.anim * 2 + m.bob) * 0.14) * m.spawnT;
        m.x += vx / l * sp * dt;
        m.z += vz / l * sp * dt;
        m.x = M.clamp(m.x, -HALF + 1.2, HALF - 1.2);
        m.z = M.clamp(m.z, -HALF + 1.2, HALF - 1.2);
      } else {
        m.atkCd -= dt;
        if (m.atkCd <= 0) {
          m.atkCd = m.def.atk;
          m.attackAnim = 1;
          if (this.dmgCd <= 0) {
            this.dmgCd = 0.72;
            p.health -= m.def.dmg * (m.dmgMul || 1);
            p.hurtFlash = Math.min(1, p.hurtFlash + m.def.dmg * (m.dmgMul || 1) / 24);
            game.shake(Math.min(1, m.def.dmg / 18), 0.35);
            OS.Audio.bite();
            if (p.health <= 0) { this.die(); return; }
          }
        }
      }
      m.y = FLOOR + (m.type === 'wraith' ? 0.85 + Math.sin(m.anim * 2.2 + m.bob) * 0.28 : 0);
    }
  }

  /* -------------------------------------------------------------- 戰鬥 */
  attack(game) {
    if (this.attackCd > 0 || !this.active) return;
    const p = game.player;
    this.attackCd = 0.34;
    this.swing = 0.28;
    p.equip = 'knife';
    const dir = p.lookDir();
    const hits = [];
    for (const m of this.monsters) {
      if (m.dying) continue;
      const dx = m.x - p.pos.x, dz = m.z - p.pos.z;
      const dy = (m.y + 1.0 * m.def.scale) - p.camPos.y;
      const d = Math.hypot(dx, dz);
      if (d > 2.9) continue;
      const to = M.vnorm(M.v3(dx, dy, dz));
      const dot = M.vdot(to, dir);
      if (dot < 0.52) continue;
      hits.push({ m, score: d - dot * 1.6, dot });
    }
    hits.sort((a, b) => a.score - b.score);
    game.shake(0.22, 0.16);
    if (!hits.length) { OS.Audio.thud(); return; }
    OS.Audio.bite();
    const maxHits = Math.min(2, hits.length);
    for (let i = 0; i < maxHits; i++) {
      const { m } = hits[i];
      const dmg = Math.round(30 * (i === 0 ? 1 : 0.65) * (1 + this.combo * 0.015));
      m.hp -= dmg;
      m.hitFlash = 1;
      m.x += dir.x * 0.28; m.z += dir.z * 0.28;
      for (let k = 0; k < 10; k++) {
        game.particles.add(m.x, m.y + M.rnd(0.5, 1.6), m.z,
          M.rnd(-3, 3), M.rnd(1, 4), M.rnd(-3, 3),
          M.rnd(0.25, 0.6), M.rnd(0.05, 0.13), i ? [1, 0.7, 0.3] : [1, 0.25, 0.18], -8, 1.5);
      }
      this.effects.push({ type: 'spark', x: m.x, y: m.y + 1.1, z: m.z, t: 0, life: 0.28 });
      if (m.hp <= 0) this.kill(m, game);
    }
    this.combo++;
    this.comboTimer = 2.2;
    game.hitFlash = 0.16;
    if (OS.UI && OS.UI.hitMarker) OS.UI.hitMarker();
  }

  kill(m, game) {
    if (m.dying) return;
    m.dying = true; m.dieT = 0;
    this.kills++;
    const reward = Math.round(m.def.reward * (m.rewardMul || 1));
    this.coinsEarned += reward;
    game.addCoins(reward, true);
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2;
      game.particles.add(m.x, m.y + M.rnd(0.3, 1.8), m.z,
        Math.cos(a) * M.rnd(1, 4), M.rnd(2, 6), Math.sin(a) * M.rnd(1, 4),
        M.rnd(0.5, 1.2), M.rnd(0.06, 0.16), m.def.eye, -6, 1.2);
    }
    for (let i = 0; i < 5; i++) {
      game.particles.add(m.x + M.rnd(-0.4, 0.4), m.y + 1, m.z + M.rnd(-0.4, 0.4),
        M.rnd(-0.6, 0.6), M.rnd(2.5, 4.5), M.rnd(-0.6, 0.6),
        1.2, 0.12, [1, 0.78, 0.22], 3.2, 0.8);
    }
    if (m.type === 'brute') { game.shake(1.4, 0.8); OS.Audio.thunder(); }
    else OS.Audio.pickup();
    this.effects.push({ type: 'coin', x: m.x, y: m.y + 1.6, z: m.z, t: 0, life: 1.0, amount: reward });
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.t += dt;
      if (e.t >= e.life) this.effects.splice(i, 1);
    }
  }

  /* ------------------------------------------------------------ 燈光 */
  lights() {
    const out = [];
    const c = (this.map && this.map.torch) || [1, 0.55, 0.22];
    const k = (2.6 + Math.sin(this._lanternPhase * 7) * 0.18);
    for (const [x, z] of this.torchSpots()) out.push({ x, y: FLOOR + 3.1, z, c: [c[0] * k, c[1] * k, c[2] * k] });
    const ac = (this.map && this.map.accent) || [0.2, 0.8, 1];
    out.push({ x: PORTAL.x, y: FLOOR + 2.2, z: PORTAL.z, c: this.phase === 'clear'
      ? [ac[0] * 1.6, ac[1] * 1.6, ac[2] * 1.6]
      : [ac[0] * 0.35, ac[1] * 0.35, ac[2] * 0.35] });
    return out;
  }
  torchSpots() {
    return (this.map && this.map.torches) || [[-13, -13], [0, -13], [13, -13], [-13, 0], [13, 0], [-13, 13], [0, 13], [13, 13]];
  }

  /* ------------------------------------------------------------ 畫面 */
  render(R, game) {
    this.renderRoom(R, game);
    for (const m of this.monsters) this.drawMonster(R, m, game);
    this.drawEffects(R, game);
  }

  renderRoom(R, game) {
    const t = this._lanternPhase;
    const mp = this.map || MAPS[0];
    // 每張地圖的天花板高度不同，讓空間感有明顯差異
    const ceil = mp.ceil || CEIL;
    // 地板：4m 石磚（合併批次，手機也穩）+ 底層填縫板
    const base = M4.identity(_b);
    put(R, base, 0, FLOOR - 0.55, 0, 35, 0.4, 35, mp.floor.map(v => v * 0.55), { roughness: 1 });
    for (let ix = -4; ix <= 4; ix++) {
      for (let iz = -4; iz <= 4; iz++) {
        const x = ix * 4 + 2, z = iz * 4 + 2;
        const n = (Math.sin(ix * 12.9898 + iz * 78.233) * 43758.5453) % 1;
        const v = Math.abs(n) * 0.06;
        const edge = (Math.abs(x) > 13 || Math.abs(z) > 13);
        const src = edge ? mp.floorEdge : mp.floor;
        const col = [src[0] + v, src[1] + v, src[2] + v];
        put(R, base, x, FLOOR - 0.25, z, 3.9, 0.5, 3.9, col, { roughness: 0.94, wetness: 0.18 });
        if (v > 0.052) put(R, base, x + 0.6, FLOOR + 0.012, z - 0.8, 1.1, 0.02, 0.06, [0.07, 0.08, 0.10], { roughness: 1 });
      }
    }
    // 中央符文圓
    const rune = this.phase === 'clear' ? 1.4 : 0.42;
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      put(R, base, Math.cos(a) * 4.2, FLOOR + 0.02, Math.sin(a) * 4.2, 0.62, 0.04, 0.16,
        mp.accent, { emissive: rune, emissiveColor: mp.accent }, 0, -a, 0);
    }
    // 牆：4m 錯縫石塊，4 層（兼顧質感與效能）
    for (let side = 0; side < 4; side++) {
      for (let i = -4; i <= 4; i++) {
        for (let row = 0; row < 4; row++) {
          const off = row % 2 ? 2 : 0;
          const along = i * 4 + off;
          if (Math.abs(along) > HALF + 2) continue;
          const y = FLOOR + 1.5 + row * 3.0;
          const v = (Math.abs(Math.sin(i * 4.3 + row * 7.7 + side)) * 0.07);
          const src = row === 0 ? mp.wallLow : mp.wall;
          const col = [src[0] + v, src[1] + v, src[2] + v];
          const nx = side === 0 ? HALF : side === 1 ? -HALF : along;
          const nz = side === 2 ? HALF : side === 3 ? -HALF : along;
          const sx = side < 2 ? 1.0 : 3.94, sz = side < 2 ? 3.94 : 1.0;
          put(R, base, nx, y, nz, sx, 2.95, sz, col, { roughness: 0.95, wetness: 0.12 });
        }
      }
    }
    // 天花板與橫梁：高度隨地圖變化
    for (let x = -16; x <= 16; x += 16) put(R, base, x, ceil + 0.4, 0, 0.8, 0.9, 34, [0.11, 0.11, 0.14], { roughness: 1 });
    for (let z = -16; z <= 16; z += 16) put(R, base, 0, ceil + 0.9, z, 34, 0.7, 0.7, [0.09, 0.09, 0.12], { roughness: 1 });
    for (let x = -12; x <= 12; x += 12) {
      for (let z = -12; z <= 12; z += 12) put(R, base, x, ceil - 0.05, z, 11.4, 0.35, 11.4, [0.13, 0.13, 0.17], { roughness: 1 });
    }
    // 石柱：位置隨地圖變化
    for (const [px, pz] of (mp.pillars || [[-12, -12], [12, -12], [-12, 12], [12, 12]])) {
      for (let y = 0; y < 6; y++) put(R, base, px, FLOOR + 1 + y * 2.0, pz, 1.7, 1.95, 1.7,
        y % 2 ? mp.wall : mp.wallLow, { roughness: 0.9 });
      put(R, base, px, FLOOR + 12.2, pz, 2.5, 0.6, 2.5, mp.wall, { roughness: 0.85 });
      put(R, base, px, FLOOR + 6.2, pz, 1.78, 0.24, 1.78, mp.accent, { emissive: 1.4, emissiveColor: mp.accent });
    }
    // 火把（顏色隨地圖）
    const tc = mp.torch;
    for (const [tx, tz] of this.torchSpots()) {
      const fl = 0.82 + Math.sin(t * 9 + tx * 0.7 + tz * 0.3) * 0.12 + Math.sin(t * 17 + tz) * 0.06;
      put(R, base, tx, FLOOR + 2.4, tz, 0.22, 0.9, 0.22, [0.34, 0.26, 0.20], { roughness: 0.9 });
      put(R, base, tx, FLOOR + 2.95, tz, 0.5, 0.22, 0.5, [0.46, 0.38, 0.28], { metal: 0.4, roughness: 0.5 });
      R.sphere(tr(base, tx, FLOOR + 3.25, tz, 0.28 * fl, 0.42 * fl, 0.28 * fl),
        tc, { emissive: 5.5, emissiveColor: tc, wetness: 0 });
      R.sphere(tr(base, tx, FLOOR + 3.48, tz, 0.13 * fl, 0.22 * fl, 0.13 * fl),
        [Math.min(1, tc[0] + 0.25), Math.min(1, tc[1] + 0.3), Math.min(1, tc[2] + 0.3)],
        { emissive: 8.0, emissiveColor: tc, wetness: 0 });
    }
    // 每張地圖獨立的大型場景結構（真正的幾何差異，不只是換色）
    this.renderLayout(R, base, mp);
    this.renderDecor(R, base);
    this.drawPortal(R, game, base);
  }

  /* 五張地圖各自的大型場景結構：通道、祭壇、沉船、熔爐、懸空方尖碑 */
  renderLayout(R, base, mp) {
    const ac = mp.accent, tc = mp.torch;
    const glow = k => ({ emissive: k, emissiveColor: ac, wetness: 0 });
    const scene = mp.scene || mp.decor;
    if (scene === 'vault') {
      // 金庫：中央步步高升的寶藏平台 + 四角金條堆
      for (let i = 0; i < 3; i++) {
        const s = 6.4 - i * 1.6;
        put(R, base, 0, FLOOR + 0.12 + i * 0.22, 0, s, 0.24 + i * 0.22, s,
          i === 2 ? mp.floorEdge : mp.floor, { roughness: 0.85, metal: 0.1 });
      }
      put(R, base, 0, FLOOR + 1.1, 0, 1.6, 1.3, 1.6, [0.86, 0.68, 0.24],
        { metal: 0.85, roughness: 0.3, emissive: 0.4, emissiveColor: [1, 0.82, 0.32] });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        for (let k = 0; k < 4; k++) put(R, base, sx * (14 + k * 0.4), FLOOR + 0.25 + k * 0.3, sz * 14,
          0.9, 0.26, 0.55, [0.92, 0.72, 0.26], { metal: 0.9, roughness: 0.25 });
      }
    } else if (scene === 'reef') {
      // 神殿：環形祭壇階梯 + 六根珊瑚尖塔（與柱位交錯）
      for (let i = 0; i < 3; i++) {
        const rr = 5.6 - i * 1.4;
        for (let k = 0; k < 18; k++) {
          const a = k / 18 * Math.PI * 2;
          put(R, base, Math.cos(a) * rr, FLOOR + 0.12 + i * 0.2, Math.sin(a) * rr,
            1.0, 0.22 + i * 0.2, 0.7, mp.floorEdge, { roughness: 0.8, wetness: 0.25 }, 0, -a, 0);
        }
      }
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2 + 0.5;
        const x = Math.cos(a) * 13.2, z = Math.sin(a) * 13.2;
        for (let k = 0; k < 4; k++) R.sphere(tr(base, x, FLOOR + 0.8 + k * 1.1, z,
          1.3 - k * 0.22, 1.2, 1.3 - k * 0.22), [0.32, 0.70 + k * 0.04, 0.64], { roughness: 0.65, wetness: 0.35 });
        R.sphere(tr(base, x, FLOOR + 5.0, z, 0.45, 0.8, 0.45), ac, glow(1.3));
      }
    } else if (scene === 'wreck') {
      // 冰封沉船：傾斜的船體、折斷的桅杆、冰柱
      put(R, base, -3.5, FLOOR + 1.4, -4, 9, 2.6, 5.5, [0.30, 0.42, 0.54],
        { roughness: 0.55, metal: 0.2, wetness: 0.3 }, 0, 0.38, 0.12);
      put(R, base, -3.5, FLOOR + 3.0, -4, 7.5, 0.5, 4.6, [0.62, 0.78, 0.92],
        { roughness: 0.25, wetness: 0.3 }, 0, 0.38, 0.12);
      put(R, base, 2.5, FLOOR + 4.5, 2, 0.55, 8.5, 0.55, [0.34, 0.30, 0.28],
        { roughness: 0.9 }, 0.28, 0, 0.22);
      for (let i = 0; i < 8; i++) {
        const x = -14 + (i % 4) * 9, z = i < 4 ? -14 : 14;
        const h = 1.6 + (i % 3) * 0.7;
        put(R, base, x, FLOOR + h * 0.5, z, 0.5, h, 0.5, [0.74, 0.88, 0.98],
          { roughness: 0.2, metal: 0.1, wetness: 0.25 }, 0, 0, (i % 2 ? 1 : -1) * 0.1);
      }
    } else if (scene === 'foundry') {
      // 熔爐：中央高爐、輸送帶與岩漿溝槽
      put(R, base, 0, FLOOR + 2.0, 0, 3.6, 4.0, 3.6, [0.32, 0.24, 0.20], { roughness: 0.95 });
      put(R, base, 0, FLOOR + 3.2, 1.85, 1.8, 1.6, 0.2, [1.0, 0.42, 0.08], glow(3.2));
      for (const sz of [-1, 1]) {
        for (let k = 0; k < 4; k++) put(R, base, k * 4 - 6, FLOOR + 0.06, sz * 5.2,
          3.4, 0.1, 0.9, [1.0, 0.34, 0.06], { emissive: 2.4, emissiveColor: tc, wetness: 0 });
      }
      for (const sx of [-1, 1]) {
        put(R, base, sx * 9, FLOOR + 1.2, 9, 2.2, 2.4, 2.2, [0.38, 0.28, 0.22], { roughness: 0.9 });
        put(R, base, sx * 9, FLOOR + 2.6, 9, 1.4, 0.3, 1.4, [1.0, 0.5, 0.1], glow(2.0));
      }
    } else if (scene === 'abyss') {
      // 深淵：漂浮的破碎平台與環繞的懸空方尖碑
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        const x = Math.cos(a) * 8.5, z = Math.sin(a) * 8.5;
        const y = FLOOR + 0.5 + Math.sin(i * 2.3) * 0.35;
        put(R, base, x, y, z, 3.2, 0.55, 3.2, mp.wallLow, { roughness: 0.9 }, 0, a, 0.08 * (i % 2 ? 1 : -1));
        R.sphere(tr(base, x, y + 1.4, z, 0.32, 0.6, 0.32), ac, glow(1.8));
      }
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * Math.PI * 2 + 0.8;
        const x = Math.cos(a) * 14, z = Math.sin(a) * 14;
        put(R, base, x, FLOOR + 5.5, z, 1.1, 9, 1.1, mp.wall, { roughness: 0.8 }, 0, a, 0);
        put(R, base, x, FLOOR + 10.3, z, 0.8, 0.9, 0.8, ac, glow(2.6));
      }
    }
  }

  /* 各地圖專屬裝飾：純物件批次，手機也可穩定繪製 */
  renderDecor(R, base) {
    const mp = this.map || MAPS[0];
    const ac = mp.accent, tc = mp.torch;
    const glow = k => ({ emissive: k, emissiveColor: ac, wetness: 0 });
    const warm = k => ({ emissive: k, emissiveColor: tc, wetness: 0 });
    if (mp.decor === 'coral') {
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2, rr = 8 + (i % 3) * 2.2;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        R.sphere(tr(base, x, FLOOR + 0.7, z, 1.1, 1.4, 1.1), [0.26, 0.72, 0.62], { roughness: 0.7, wetness: 0.3 });
        R.sphere(tr(base, x + 0.8, FLOOR + 1.7, z - 0.3, 0.55, 1.0, 0.55), [0.92, 0.44, 0.56], glow(0.9));
        R.sphere(tr(base, x - 0.7, FLOOR + 1.4, z + 0.4, 0.48, 0.85, 0.48), [0.38, 0.88, 0.80], glow(0.7));
      }
    } else if (mp.decor === 'ice') {
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2, rr = 8 + (i % 2) * 3;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        put(R, base, x, FLOOR + 1.1, z, 1.5, 2.2, 1.5, [0.62, 0.78, 0.92],
          { roughness: 0.25, metal: 0.1, wetness: 0.2 }, 0, a, (i % 3 - 1) * 0.12);
        R.sphere(tr(base, x, FLOOR + 2.4, z, 0.5, 0.8, 0.5), [0.82, 0.94, 1.0], glow(1.1));
      }
    } else if (mp.decor === 'lava') {
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2, rr = 7 + (i % 3) * 2.4;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        put(R, base, x, FLOOR + 0.04, z, 3.4, 0.08, 3.4, [1.0, 0.36, 0.06], warm(2.6));
        put(R, base, x + 1.6, FLOOR + 0.55, z - 1.2, 1.1, 1.0, 1.1, [0.30, 0.24, 0.22], { roughness: 1 });
      }
    } else if (mp.decor === 'obelisk') {
      for (const [x, z] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) {
        for (let y = 0; y < 4; y++) put(R, base, x, FLOOR + 1 + y * 1.8, z,
          1.4 - y * 0.12, 1.75, 1.4 - y * 0.12, mp.wallLow, { roughness: 0.85 });
        put(R, base, x, FLOOR + 8.0, z, 0.9, 0.9, 0.9, ac, glow(2.4));
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2, rr = 7 + (i % 2) * 3;
        put(R, base, Math.cos(a) * rr, FLOOR + 0.2, Math.sin(a) * rr, 1.5, 0.35, 1.1,
          [0.86, 0.68, 0.24], { metal: 0.75, roughness: 0.35, emissive: 0.25, emissiveColor: [1, 0.8, 0.3] });
      }
    }
  }

  drawPortal(R, game, base) {
    const ready = this.phase === 'clear';
    const a0 = this._portalSpin;
    // 門框
    for (const sx of [-1, 1]) {
      put(R, base, PORTAL.x + sx * 1.9, FLOOR + 2.0, PORTAL.z, 0.7, 4.0, 0.9, [0.25, 0.23, 0.29], { roughness: 0.85 });
      put(R, base, PORTAL.x + sx * 1.9, FLOOR + 3.9, PORTAL.z, 0.9, 0.35, 1.1, [0.30, 0.28, 0.34], { roughness: 0.8 });
    }
    put(R, base, PORTAL.x, FLOOR + 4.15, PORTAL.z, 4.5, 0.8, 1.1, [0.28, 0.26, 0.32], { roughness: 0.85 });
    const glow = ready ? 3.6 : 0.5;
    const ac = (this.map && this.map.accent) || [0.24, 0.86, 1.0];
    const col = ready ? ac : ac.map(v => v * 0.38);
    R.sphere(tr(base, PORTAL.x, FLOOR + 2.05, PORTAL.z, 1.55, 1.95, 0.16), col,
      { emissive: glow, emissiveColor: col, wetness: 0 });
    for (let i = 0; i < 14; i++) {
      const a = a0 + i / 14 * Math.PI * 2;
      const rr = 1.1 + Math.sin(a * 3 + a0) * 0.18;
      put(R, base, PORTAL.x + Math.cos(a) * rr, FLOOR + 2.05 + Math.sin(a) * 1.5, PORTAL.z + 0.2,
        0.12, 0.12, 0.12, ready ? [0.65, 0.96, 1.0] : [0.20, 0.38, 0.45],
        { emissive: ready ? 4 : 0.5, emissiveColor: col, wetness: 0 });
    }
    // 門前箭頭指示
    if (ready) {
      put(R, base, PORTAL.x, FLOOR + 0.05, PORTAL.z + 3.2, 1.2, 0.05, 0.35,
        [0.2, 0.9, 1.0], { emissive: 1.6, emissiveColor: [0.2, 0.9, 1.0] });
    }
  }

  drawMonster(R, m, game) {
    const d = m.def, s = d.scale;
    const shrink = m.dying ? Math.max(0.02, 1 - m.dieT / 0.6) : m.spawnT;
    const base = M4.compose(_d, M.v3(m.x, m.y, m.z),
      { x: 0, y: m.yaw, z: m.dying ? m.dieT * 2.2 : 0 },
      M.v3(s * shrink, s * shrink, s * shrink));
    const flash = m.hitFlash;
    const mix = (a, b) => [M.lerp(a[0], b[0], flash), M.lerp(a[1], b[1], flash), M.lerp(a[2], b[2], flash)];
    // 每個副本的怪物色調不同，讓同一種敵人在不同場景也有全新外觀
    const tint = (this.map && this.map.mobTint) || [1, 1, 1];
    const tc = c => [M.clamp(c[0] * tint[0], 0, 1), M.clamp(c[1] * tint[1], 0, 1), M.clamp(c[2] * tint[2], 0, 1)];
    const tColor = tc(d.color), tEye = tc(d.eye);
    const body = mix(tColor, [1, 1, 1]);
    const dark = mix(tColor.map(v => v * 0.55), [1, 1, 1]);
    const eye = mix(tEye, [1, 1, 1]);
    const mat = { roughness: m.type === 'wraith' ? 0.45 : 0.86, wetness: m.type === 'slime' ? 0.7 : 0.2 };
    const em = (c, k) => ({ emissive: k + flash * 2, emissiveColor: c, wetness: 0 });

    if (m.type === 'slime') {
      const wob = Math.sin(m.anim * 5) * 0.07;
      put(R, base, 0, 0.45 + wob, 0, 1.15, 0.85 - wob, 1.15, body, mat);
      put(R, base, 0, 0.95 - wob, 0, 0.85, 0.62, 0.85, mix(tColor.map(v => v * 1.15), [1, 1, 1]), mat);
      put(R, base, 0, 0.55, 0.52, 0.62, 0.42, 0.12, [0.12, 0.42, 0.30], { roughness: 0.5 });
      put(R, base, -0.22, 0.72, 0.56, 0.14, 0.16, 0.06, eye, em(tEye,2.2));
      put(R, base, 0.22, 0.72, 0.56, 0.14, 0.16, 0.06, eye, em(tEye,2.2));
      put(R, base, 0, 1.28, 0, 0.22, 0.22, 0.22, [0.55, 1, 0.65], em([0.4, 1, 0.5], 1.5));
    } else if (m.type === 'wraith') {
      const fl = Math.sin(m.anim * 4 + m.bob) * 0.12;
      put(R, base, 0, 0.95, 0, 0.9, 1.2, 0.8, body, mat);
      put(R, base, 0, 0.28 + fl, 0, 1.05, 0.5, 0.95, dark, mat);
      put(R, base, 0, -0.15 - fl, 0, 0.7, 0.42, 0.7, dark, mat);
      put(R, base, 0, 1.75, 0, 0.86, 0.78, 0.82, body, mat);
      put(R, base, 0, 1.72, 0.42, 0.62, 0.45, 0.06, [0.06, 0.04, 0.12], { roughness: 1 });
      put(R, base, -0.17, 1.76, 0.47, 0.13, 0.13, 0.06, eye, em(tEye,3.4));
      put(R, base, 0.17, 1.76, 0.47, 0.13, 0.13, 0.06, eye, em(tEye,3.4));
      for (const sx of [-1, 1]) {
        const sw = Math.sin(m.anim * 3 + sx) * 0.2;
        put(R, base, sx * 0.7, 1.0 + sw, 0.1, 0.18, 0.9, 0.18, dark, mat, sw, 0, sx * 0.3);
        put(R, base, sx * 0.82, 0.4 + sw, 0.2, 0.12, 0.2, 0.12, eye, em(tEye,2.0));
      }
    } else {
      const brute = m.type === 'brute';
      const swing = m.attackAnim * 1.1;
      const step = Math.sin(m.anim * (brute ? 5 : 7)) * 0.35;
      const legY = 0.42;
      // 腿
      for (const sx of [-1, 1]) {
        put(R, base, sx * 0.27, legY, step * sx * 0.4, 0.34, 0.85, 0.36, dark, mat, step * sx, 0, 0);
        put(R, base, sx * 0.27, 0.07, step * sx * 0.5 + 0.14, 0.38, 0.18, 0.58, [0.16, 0.15, 0.17], mat);
      }
      // 軀幹
      put(R, base, 0, 1.45, 0, brute ? 1.5 : 1.05, brute ? 1.5 : 1.15, brute ? 0.95 : 0.65, body, mat);
      put(R, base, 0, 1.5, (brute ? 0.5 : 0.36), brute ? 0.9 : 0.6, 0.45, 0.08, dark, mat);
      // 手臂
      for (const sx of [-1, 1]) {
        const armSw = sx > 0 ? swing : Math.sin(m.anim * 6) * 0.12;
        put(R, base, sx * (brute ? 1.02 : 0.74), 1.42, 0, brute ? 0.46 : 0.3, brute ? 1.3 : 1.0, brute ? 0.46 : 0.3,
          dark, mat, -armSw, 0, sx * 0.16);
        put(R, base, sx * (brute ? 1.12 : 0.82), 0.82, 0.12 + armSw * 0.3, brute ? 0.5 : 0.34, 0.28, brute ? 0.5 : 0.34, body, mat);
        if (brute) for (let c = -1; c <= 1; c++) put(R, base, sx * 1.12 + c * 0.14, 0.66, 0.36 + armSw * 0.3, 0.07, 0.32, 0.3, [0.72, 0.74, 0.78], { metal: 0.8, roughness: 0.3 });
      }
      // 頭
      put(R, base, 0, brute ? 2.55 : 2.3, 0, brute ? 0.95 : 0.72, brute ? 0.85 : 0.7, brute ? 0.9 : 0.7, body, mat);
      put(R, base, 0, brute ? 2.58 : 2.32, (brute ? 0.47 : 0.37), brute ? 0.66 : 0.5, 0.28, 0.06, [0.05, 0.05, 0.06], { roughness: 1 });
      put(R, base, -0.18, brute ? 2.62 : 2.36, (brute ? 0.52 : 0.41), 0.14, 0.11, 0.05, eye, em(tEye,brute ? 3.8 : 2.8));
      put(R, base, 0.18, brute ? 2.62 : 2.36, (brute ? 0.52 : 0.41), 0.14, 0.11, 0.05, eye, em(tEye,brute ? 3.8 : 2.8));
      if (brute) {
        for (const sx of [-1, 1]) {
          put(R, base, sx * 0.42, 3.02, -0.05, 0.18, 0.6, 0.18, [0.68, 0.62, 0.48], mat, 0, 0, sx * 0.4);
          put(R, base, sx * 0.55, 3.32, -0.1, 0.06, 0.3, 0.06, [0.9, 0.8, 0.55], em([1, 0.6, 0.2], 1.2), 0, 0, sx * 0.4);
        }
        // 胸口岩漿裂縫
        for (let i = -1; i <= 1; i++) put(R, base, i * 0.28, 1.4 + Math.abs(i) * 0.2, 0.5, 0.09, 0.5, 0.05, [1, 0.38, 0.08], em([1, 0.35, 0.05], 2.0), 0, 0, i * 0.3);
      }
    }
    // 血條（面向玩家）
    const hp = M.clamp(m.hp / m.maxHp, 0, 1);
    if (!m.dying && hp < 1) {
      const y = m.y + (bruteLike(m) ? 3.5 : m.type === 'slime' ? 1.7 : 2.75) * s;
      const face = { x: 0, y: game.player.yaw, z: 0 };
      const bm = M4.compose(_b, M.v3(m.x, y, m.z), face, M.v3(1, 1, 1));
      put(R, bm, 0, 0, 0, 1.25, 0.14, 0.04, [0.05, 0.05, 0.06], { emissive: 0.1, wetness: 0 });
      put(R, bm, -(1 - hp) * 0.59, 0, 0.03, 1.2 * hp, 0.09, 0.04,
        hp > 0.4 ? [0.30, 0.92, 0.42] : [1, 0.32, 0.22], { emissive: 1.1, emissiveColor: hp > 0.4 ? [0.2, 1, 0.3] : [1, 0.2, 0.1], wetness: 0 });
    }
  }

  drawEffects(R, game) {
    const base = M4.identity(_b);
    for (const e of this.effects) {
      const k = e.t / e.life;
      if (e.type === 'spark') {
        const col = [1, M.lerp(0.8, 0.2, k), 0.18];
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + e.t * 4;
          R.sphere(tr(base, e.x + Math.cos(a) * k * 0.8, e.y + Math.sin(a) * k * 0.8, e.z,
            0.09 * (1 - k) + 0.02, 0.09 * (1 - k) + 0.02, 0.09 * (1 - k) + 0.02),
            col, { emissive: 3.5, emissiveColor: col, wetness: 0 });
        }
      } else if (e.type === 'coin') {
        const col = [1, 0.82, 0.25];
        put(R, base, e.x, e.y + k * 1.5, e.z, 0.18, 0.24, 0.05, col,
          { emissive: 2.4, emissiveColor: col, metal: 0.8, roughness: 0.25 }, 0, k * 9, 0);
      }
    }
    // 揮刀殘影
    if (this.swing > 0) {
      const p = game.player;
      const d = p.lookDir();
      const right = M.vnorm(M.vcross(d, M.v3(0, 1, 0)));
      const up = M.vcross(right, d);
      const t = 1 - this.swing / 0.28;
      for (let i = 0; i < 5; i++) {
        const a = -0.8 + (i / 4) * 1.6;
        const off = M.vadd(M.vadd(M.vmul(right, Math.sin(a) * 0.85), M.vmul(up, Math.cos(a) * 0.5 - 0.1)), M.vmul(d, 1.5));
        const pos = M.vadd(p.camPos, off);
        const col = [0.72, 0.92, 1.0];
        put(R, base, pos.x, pos.y, pos.z, 0.05, 0.65 - t * 0.35, 0.10, col,
          { emissive: 2.6 * (1 - t), emissiveColor: col, wetness: 0 }, 0, p.yaw + a, a * 0.5);
      }
    }
  }

  /* -------------------------------------------------------------- HUD */
  showHUD(v) {
    const el = document.getElementById('dgHud');
    if (el) el.classList.toggle('hidden', !v);
    if (v && this.map) {
      const n = document.getElementById('dgBrandName'), en = document.getElementById('dgBrandEn');
      if (n) n.textContent = this.map.name;
      if (en) en.textContent = this.map.en;
    }
    const body = document.body;
    if (body) body.classList.toggle('in-dungeon', !!v);
    // 副本內隱藏海上 HUD，避免干擾
    for (const id of ['minimapWrap', 'questTrack', 'fishHud', 'sharkHud']) {
      const e = document.getElementById(id);
      if (e) e.classList.toggle('dg-hidden', !!v);
    }
  }

  updateHUD() {
    const set = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v; };
    set('dgWave', this.wave + ' / ' + this.waveList().length);
    set('dgEnemies', String(this.monsters.filter(m => !m.dying).length + this.spawnQueue.length));
    set('dgCoins', '◈ ' + this.coinsEarned);
    set('dgKills', String(this.kills));
    set('dgCombo', 'x' + this.combo);
    const p = this.game.player;
    const hp = M.clamp(p.health / p.maxHealth, 0, 1);
    set('dgHpText', Math.max(0, Math.round(p.health)) + ' / ' + Math.round(p.maxHealth));
    const bar = document.getElementById('dgHpBar');
    if (bar) {
      bar.style.width = (hp * 100).toFixed(1) + '%';
      bar.style.background = hp > 0.5 ? 'linear-gradient(90deg,#2fd39a,#8ff5c0)' : hp > 0.25 ? 'linear-gradient(90deg,#f0b13a,#ffd97a)' : 'linear-gradient(90deg,#ef4d4d,#ff9a8a)';
    }
    const time = document.getElementById('dgTime');
    if (time) {
      const s = Math.floor(this.elapsed);
      set('dgTime', String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'));
    }
  }
}

function bruteLike(m) { return m.type === 'brute'; }

OS.Dungeon = Dungeon;
OS.DUNGEON_WAVES = WAVES.length;
})(window.OS);
