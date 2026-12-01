/* ============================================================================
   Ocean Survival: Deep Horizon  —  game.js
   主迴圈 / 世界狀態 / 互動 / 建造 / 合成 / 載具 / 事件與存檔
   ========================================================================== */
'use strict';
(function (OS) {
const M = OS.M, M4 = OS.M4;
OS.isCarBuildType = (t) => !!(OS.GROUND_MODULES && OS.GROUND_MODULES[t] && OS.GROUND_MODULES[t].carType);
const DAY_LENGTH = 900;      // 一天 15 分鐘
// 難度固定為一般：不再有世界設定，保留常數避免舊呼叫失效
const DIFFICULTY = {
  normal: { dmg: 1.0, loot: 1.0, sharks: 1.0 }
};

/* Minecraft 式 9 格快捷欄：滾輪／數字鍵只選取，V 或右側按鈕才使用 */
const I = (id) => OS.Icons ? OS.Icons.html(id, 'ic') : '';
const HOTBAR_ITEMS = OS.HOTBAR_ITEMS = [
  { key: 'water',   label: '水',     icon: I('water'),   id: 'water' },
  { key: 'food',    label: '熟食',   icon: I('food'),    id: 'food' },
  { key: 'crop',    label: '作物',   icon: I('crop'),    id: 'crop' },
  { key: 'bandage', label: '繃帶',   icon: I('bandage'), id: 'bandage' },
  { key: 'flare',   label: '信號彈', icon: I('flare'),   id: 'flare' },
  { key: 'rod',     label: '釣竿',   icon: I('rod'),     id: 'rod' },
  { key: 'spear',   label: '魚叉',   icon: I('spear'),   id: 'spear' },
  { key: 'harpoon', label: '魚叉槍', icon: I('harpoon'), id: 'harpoon' },
  // 小刀是開局永久裝備，放在第九格；撈取鉤仍可用右鍵拋出，不必佔快捷欄
  { key: 'knife',   label: '小刀',   icon: I('knife'),   id: 'knife' }
];
const HOTBAR_PHONE = OS.HOTBAR_PHONE = { key: 'smartphone', label: '手機', icon: '📱', id: 'smartphone' };
const HOTBAR_POOL = OS.HOTBAR_POOL = HOTBAR_ITEMS.concat([HOTBAR_PHONE]);
const HOTBAR_KEYS = HOTBAR_ITEMS.map(it => it.key);
const EQUIP_SLOTS = { rod: true, spear: true, harpoon: true, hook: true, knife: true };
function defaultHotbarLayout() { return HOTBAR_KEYS.slice(); }
function findHotbarItem(key) {
  // 舊存檔的第九格可能是撈取鉤，自動轉成小刀，避免快捷欄變成水
  if (key === 'hook') return HOTBAR_ITEMS.find(it => it.key === 'knife') || HOTBAR_ITEMS[0];
  if (key === 'smartphone') return HOTBAR_PHONE;
  return HOTBAR_ITEMS.find(it => it.key === key) || HOTBAR_ITEMS[0];
}
OS.hotbarItems = function (layout) {
  const keys = Array.isArray(layout) && layout.length === HOTBAR_KEYS.length ? layout : HOTBAR_KEYS;
  return keys.map(k => findHotbarItem(k));
};

/* 島嶼地面建造：與 OS.MODULES／木筏分開，避免影響既有庇護所與舊存檔 */
const GROUND_MODULES = OS.GROUND_MODULES = {
  campfire: {
    name: '營火', cat: '島嶼', cost: { wood: 4, fiber: 2 }, hp: 80,
    light: [1.0, 0.46, 0.16],
    desc: '在沙地上升起營火，夜間提供暖色照明，也能照亮附近海面。'
  },
  groundLamp: {
    name: '營地燈', cat: '島嶼', cost: { metal: 3, plastic: 2, electronics: 1 }, hp: 70,
    light: [1.0, 0.80, 0.46],
    desc: '架設在島嶼上的信標燈，黃昏後自動亮起，比營火照得更遠。'
  },
  deck: {
    name: '木棧板', cat: '島嶼', cost: { wood: 5, fiber: 2 }, hp: 120,
    desc: '鋪平島嶼地面，當作營地通道或未來設施的基座。'
  },
  bridge: {
    name: '海上木橋', cat: '海上', cost: { wood: 8, fiber: 3, metal: 2 }, hp: 160,
    sea: true, walkable: true,
    desc: '架在水面上的木橋，可一路連到遠處島嶼與平台；可直接站在上面。'
  },
  seaPlatform: {
    name: '海上平台', cat: '海上', cost: { wood: 14, metal: 8, plastic: 6 }, hp: 260,
    sea: true, walkable: true,
    desc: '可搭建在海上的大型木鐵平台，能當作中繼站或建築地基。'
  },
  beaconTower: {
    name: '導航燈塔', cat: '海上', cost: { metal: 16, electronics: 8, plastic: 6 }, hp: 300,
    sea: true, walkable: false, light: [1.0, 0.82, 0.42],
    desc: '立在海上平台旁的高塔，夜裡自動亮燈，方便辨識回程方向。'
  },
  landfill: {
    name: '填海地塊', cat: '海上', cost: { wood: 10, metal: 6, plastic: 6, fiber: 4 }, hp: 320,
    sea: true, walkable: true,
    desc: '在海面鋪出 8 公尺見方的扎實陸地，可一路連成島嶼、直接在上面蓋房子。'
  },
  landHouse: {
    name: '陸地房屋', cat: '島嶼', cost: { wood: 26, metal: 12, cloth: 10, plastic: 8 }, hp: 420,
    walkable: true, light: [1.0, 0.78, 0.46],
    desc: '有門、有窗、有屋頂的真正房屋。可走進屋內，也能蓋在填海地塊上。'
  },
  groundCar: {
    name: '越野車', cat: '載具', cost: { metal: 18, electronics: 6, alloy: 6, plastic: 8 }, hp: 260,
    walkable: false, carType: 'suv',
    desc: '可建造、可駕駛的地面載具。靠近按 E 上車，W/S 油門、A/D 轉向，油耗盡只能慢慢滑行。'
  },
  carSedan: {
    name: '一般轎車', cat: '載具', cost: { metal: 14, electronics: 4, alloy: 4, plastic: 10 }, hp: 220,
    walkable: false, carType: 'sedan',
    desc: '城市道路常見的四門轎車，操控平穩，適合日常移動。'
  },
  carSuper: {
    name: '超跑', cat: '載具', cost: { metal: 16, electronics: 8, alloy: 12, plastic: 10 }, hp: 200,
    walkable: false, carType: 'super',
    desc: '高性能超跑，加速與極速更高，但車身較脆。'
  },
  carTruck: {
    name: '貨車', cat: '載具', cost: { metal: 24, electronics: 5, alloy: 6, plastic: 12 }, hp: 360,
    walkable: false, carType: 'truck',
    desc: '重型貨車，結構耐用，速度較慢但適合載運與崎嶇地形。'
  },
  carBus: {
    name: '遊覽車', cat: '載具', cost: { metal: 28, electronics: 6, alloy: 8, plastic: 14, cloth: 8 }, hp: 420,
    walkable: false, carType: 'bus',
    desc: '大型遊覽車，車身長、載重感強，適合平穩長途移動。'
  },
  islandVilla: {
    name: '海景別墅', cat: '島嶼', cost: { wood: 30, metal: 16, cloth: 12, plastic: 10 }, hp: 520,
    walkable: true, light: [1.0, 0.82, 0.50],
    desc: '私人海景別墅，有門廊、臥室與觀景平台。可作為島上安全休息點。'
  },
  islandGarage: {
    name: '島嶼車庫', cat: '島嶼', cost: { wood: 18, metal: 20, alloy: 4, plastic: 8 }, hp: 420,
    walkable: true,
    desc: '堅固車庫，可停放與取用越野車。'
  },
  islandDock: {
    name: '私人碼頭', cat: '海上', cost: { wood: 22, metal: 10, plastic: 8 }, hp: 360,
    sea: true, walkable: true, light: [0.75, 0.92, 1.0],
    desc: '延伸入海的私人碼頭，可停泊船隻並作為補給點。'
  },
  islandOutpost: {
    name: '貿易前哨站', cat: '島嶼', cost: { wood: 24, metal: 14, electronics: 6, cloth: 8 }, hp: 460,
    walkable: true, light: [0.85, 1.0, 0.75],
    desc: '島上貿易據點，可休息並獲得更好的補給交易氛圍。'
  },
  islandHouse: {
    name: '濱海小屋', cat: '島嶼', cost: { wood: 20, metal: 8, cloth: 8, plastic: 6 }, hp: 360,
    walkable: true, light: [1.0, 0.84, 0.58],
    desc: '溫馨的濱海小屋，可作為島上休息點與落腳處。'
  },
  islandShop: {
    name: '島嶼商店', cat: '島嶼', cost: { wood: 22, metal: 16, electronics: 8, plastic: 10 }, hp: 480,
    walkable: true, light: [0.95, 1.0, 0.85],
    desc: '島上私人商店，可快速補給並整理物資。'
  }
};

/* 商城可放置額度：買一件只能放一件。沒有對應商品的設施仍照原本材料建造。 */
const BUILD_PLACE_ITEMS = {
  groundCar: 'buyGroundCar',
  carSedan: 'buyCarSedan',
  carSuper: 'buyCarSuper',
  carTruck: 'buyCarTruck',
  carBus: 'buyCarBus',
  landfill: 'buyLandfill'
};
OS.buildPlaceItem = (type) => BUILD_PLACE_ITEMS[type] || null;
OS.canPlaceGround = function (game, type) {
  const itemId = OS.buildPlaceItem(type);
  if (!itemId) return !!(OS.GROUND_MODULES && OS.GROUND_MODULES[type] && game.canAfford(OS.GROUND_MODULES[type].cost));
  const free = OS.Cheats && (OS.Cheats.on('cheatCreative') || OS.Cheats.on('cheatFreeBuild'));
  if (free) return true;
  return ((game.prog && game.prog.catalog && game.prog.catalog.stock) || {})[itemId] > 0;
};
OS.placeBlockReason = function (game, type) {
  return OS.buildPlaceItem(type) ? '尚無可放置額度，請先在商城購買' : '材料不足';
};
OS.consumePlaceGround = function (game, type) {
  const itemId = OS.buildPlaceItem(type);
  if (!itemId) { const def = OS.GROUND_MODULES[type]; if (def) game.pay(def.cost); return true; }
  const free = OS.Cheats && (OS.Cheats.on('cheatCreative') || OS.Cheats.on('cheatFreeBuild'));
  if (free) return true;
  const stock = game.prog && game.prog.catalog && game.prog.catalog.stock;
  if (!stock || !(stock[itemId] > 0)) return false;
  stock[itemId]--;
  if (stock[itemId] <= 0) delete stock[itemId];
  if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(game);
  return true;
};

/* ------------------------------------------------------------------- 快艇 */
class Boat {
  constructor(x, z, rot, tier) {
    this.pos = M.v3(x, 0, z);
    this.rot = rot || 0;
    this.speed = 0;
    this.tier = M.clamp(Math.round(tier || 1), 1, 10);
    this.hp = this.maxHp();
    this.pitch = 0; this.roll = 0;
    this.sprayTimer = 0;
    this.damageCd = 0;
    this.paddlePhase = 0;
    this.paddling = false;
    this.delta = M.v3(0, 0, 0);
    this._lastPos = M.v3(x, 0, z);
    this.interiorFloors = [];
    this.interiorStairs = [];
    this.interiorColliders = [];
    this.cruiseMesh = null;
    this.cruiseBatch = null;
    this.cruiseLights = [];
    this._cruiseBuiltTier = 0;
    this.id = 'boat_' + Math.random().toString(36).slice(2, 10);
    this.name = '';
    this.anchored = true;
  }
  displayName() { return this.name || ((this.spec().name) || '小船'); }
  spec() { return (OS.Progression && OS.Progression.boatStats(this.tier)) || { speed: 5, turn: 1.1, hp: 60, row: true, scale: 1 }; }
  maxHp() { return this.spec().hp || 60; }
  isCruise() { return !!(this.spec().cruise); }
  scale() { return this.spec().scale || 1; }
  cruiseSize() {
    const s = this.scale();
    // 基準 tier5 scale 1.55 => deck half 7x10; scale up proportionally
    const k = s / 1.55;
    return { hx: 7 * k, hz: 10 * k, deckY: 0.18 };
  }
  forward() { return M.v3(Math.sin(this.rot), 0, Math.cos(this.rot)); }
  modelMatrix() {
    return M4.compose(M4.create(), this.pos, { x: this.pitch, y: this.rot, z: this.roll }, { x: 1, y: 1, z: 1 });
  }
  localAt(x, z) {
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const c = Math.cos(this.rot), s = Math.sin(this.rot);
    return { x: dx * c - dz * s, z: dx * s + dz * c };
  }
  worldAt(lx, lz) {
    const c = Math.cos(this.rot), s = Math.sin(this.rot);
    return { x: this.pos.x + lx * c + lz * s, z: this.pos.z - lx * s + lz * c };
  }
  localYToWorld(localY, x, z) { return this.pos.y + localY; }
  surfaceAt(x, z, refY) {
    let best = -Infinity;
    if (!this.isCruise()) return best;
    const sz = this.cruiseSize();
    if (refY === undefined || !this.interiorFloors.length) {
      const l = this.localAt(x, z);
      if (Math.abs(l.x) < sz.hx + 0.5 && Math.abs(l.z) < sz.hz + 0.5) best = this.pos.y + sz.deckY;
      return best;
    }
    const l = this.localAt(x, z);
    const maxY = refY + 0.45;
    for (const f of this.interiorFloors) {
      if (l.x < f.minX || l.x > f.maxX || l.z < f.minZ || l.z > f.maxZ) continue;
      const wy = this.localYToWorld(f.localY, x, z);
      if (wy <= maxY && wy > best) best = wy;
    }
    if (Math.abs(l.x) < sz.hx + 0.8 && Math.abs(l.z) < sz.hz + 0.8) {
      const wy = this.pos.y + sz.deckY;
      if (wy <= maxY && wy > best) best = wy;
    }
    return best;
  }
  interiorBlocked(x, z, y, nx, nz, r) {
    if (!this.isCruise() || !this.interiorColliders.length) return false;
    const l = this.localAt(nx, nz);
    const ol = this.localAt(x, z);
    const ly = y - this.pos.y;
    const minY = ly - 0.1, maxY = ly + 1.55;
    for (const c of this.interiorColliders) {
      if (maxY < c.minY || minY > c.maxY) continue;
      if (l.x + r < c.minX || l.x - r > c.maxX || l.z + r < c.minZ || l.z - r > c.maxZ) continue;
      if (ol.x + r >= c.minX && ol.x - r <= c.maxX && ol.z + r >= c.minZ && ol.z - r <= c.maxZ) continue;
      return true;
    }
    return false;
  }
  cruiseInteractables() {
    if (!this.isCruise()) return [];
    const out = [];
    for (const s of this.interiorStairs) {
      const w = this.worldAt(s.x, s.z);
      const wy = this.localYToWorld(s.fromY, w.x, w.z) + 1.0;
      out.push({ pos: M.v3(w.x, wy, w.z), radius: Math.max(2.0, this.scale() * 0.8), type: 'stair', stair: s, boat: this, label: s.label });
    }
    return out;
  }
  helmLocal() {
    const sz = this.cruiseSize();
    return { x: 0, z: sz.hz * 0.55, y: sz.deckY + 1.0 };
  }
  sternLocal() {
    const sz = this.cruiseSize();
    return { x: 0, z: -sz.hz - 0.8, y: sz.deckY + 0.8 };
  }
  boardLocal() {
    const sz = this.cruiseSize();
    return { x: 0, z: -sz.hz - 0.5, y: sz.deckY + 0.2 };
  }
  rebuildCruise(gl) {
    if (!this.isCruise()) { this.cruiseMesh = null; this.interiorFloors = []; this.interiorStairs = []; this.interiorColliders = []; this._cruiseBuiltTier = 0; return; }
    if (!gl) return;
    if (!this.cruiseBatch) this.cruiseBatch = new OS.Batch();
    const b = this.cruiseBatch;
    b.pos.length = 0; b.nrm.length = 0; b.col.length = 0; b.uv.length = 0; b.mat.length = 0; b.idx.length = 0; b.vcount = 0;
    this.cruiseLights.length = 0;
    const sz = this.cruiseSize();
    const hx = sz.hx, hz = sz.hz, dy = sz.deckY;
    const floors = [], stairs = [], colliders = [];
    const Z = { x: 0, y: 0, z: 0 };
    const box = (x, y, z, sx, sy, sz2, col, rough, metal, emit, ec) => {
      b.box(M4.compose(M4.create(), M.v3(x, y, z), Z, M.v3(1, 1, 1)), 0, 0, 0, sx, sy, sz2, col, rough == null ? 0.7 : rough, metal || 0, emit || 0, ec || col);
    };
    const addFloor = (minX, maxX, minZ, maxZ, localY) => { floors.push({ minX, maxX, minZ, maxZ, localY }); };
    const addCol = (minX, maxX, minZ, maxZ, minY, maxY) => { colliders.push({ minX, maxX, minZ, maxZ, minY, maxY }); };
    const addStair = (x, z, fromY, toY, label) => { stairs.push({ x, z, fromY, toY, label: label || '樓梯' }); };

    const WHITE=[0.86,0.88,0.87], WHITE_D=[0.62,0.66,0.68], GOLD=[0.84,0.68,0.30], GLASS=[0.22,0.40,0.46], DECK=[0.52,0.39,0.24], HULL=[0.34,0.36,0.40], DARK=[0.18,0.20,0.24];
    // Hull
    box(0, -0.25, 0, hx * 2.1, 1.5, hz * 2.2, HULL, 0.35, 0.2);
    box(0, 0.55, 0, hx * 2.0, 0.25, hz * 2.1, DECK, 0.8, 0.02);
    // Bow taper
    box(0, 0.15, hz * 0.95, hx * 1.2, 1.0, hz * 0.35, HULL, 0.35, 0.2);
    box(0, 0.15, -hz * 0.95, hx * 1.5, 1.0, hz * 0.3, HULL, 0.35, 0.2);
    // Railings
    for (const sx of [-1, 1]) box(sx * (hx + 0.1), 1.0, 0, 0.12, 0.9, hz * 2.0, WHITE_D, 0.4, 0.3);
    box(0, 1.0, hz + 0.1, hx * 2.2, 0.9, 0.12, WHITE_D, 0.4, 0.3);
    box(0, 1.0, -hz - 0.1, hx * 2.2, 0.9, 0.12, WHITE_D, 0.4, 0.3);

    // Main deck floor
    addFloor(-hx, hx, -hz, hz, dy);

    // Interior cabin (spacious)
    const cabW = hx * 1.2, cabD = hz * 0.9, cabH = 3.0, cabY = dy;
    box(0, cabY + cabH / 2, -hz * 0.05, cabW * 2, cabH, cabD * 2, WHITE, 0.55, 0.05);
    // Hollow out by making it a shell: floor/ceiling/walls with door openings
    box(0, cabY + 0.05, -hz * 0.05, cabW * 1.95, 0.1, cabD * 1.95, [0.45,0.33,0.20], 0.85, 0); // inner floor
    // Door openings front/back (leave gaps by not adding full walls at openings)
    const doorW = Math.max(1.6, hx * 0.35);
    // Front wall segments
    box(-cabW * 0.55, cabY + cabH/2, cabD - hz * 0.05, cabW * 0.9 - doorW, cabH, 0.18, WHITE_D, 0.5, 0.08);
    box( cabW * 0.55, cabY + cabH/2, cabD - hz * 0.05, cabW * 0.9 - doorW, cabH, 0.18, WHITE_D, 0.5, 0.08);
    box(0, cabY + cabH - 0.35, cabD - hz * 0.05, doorW, 0.7, 0.18, WHITE_D, 0.5, 0.08);
    // Back wall segments
    box(-cabW * 0.55, cabY + cabH/2, -cabD - hz * 0.05, cabW * 0.9 - doorW, cabH, 0.18, WHITE_D, 0.5, 0.08);
    box( cabW * 0.55, cabY + cabH/2, -cabD - hz * 0.05, cabW * 0.9 - doorW, cabH, 0.18, WHITE_D, 0.5, 0.08);
    box(0, cabY + cabH - 0.35, -cabD - hz * 0.05, doorW, 0.7, 0.18, WHITE_D, 0.5, 0.08);
    // Windows
    for (const sx of [-1, 1]) {
      for (let zi = -2; zi <= 2; zi++) {
        const wz = zi * (cabD * 0.35);
        box(sx * cabW, cabY + 1.6, wz, 0.08, 1.0, 1.2, GLASS, 0.1, 0.3, 0.15, [0.4,0.7,0.9]);
      }
    }
    // Corridor clear: colliders only at walls, wide corridor in middle
    addCol(-cabW, -cabW + 0.2, -cabD - hz*0.05, cabD - hz*0.05, cabY, cabY + cabH);
    addCol( cabW - 0.2,  cabW, -cabD - hz*0.05, cabD - hz*0.05, cabY, cabY + cabH);

    // Upper deck
    const upY = cabY + cabH;
    addFloor(-cabW * 0.85, cabW * 0.85, -cabD * 0.7, cabD * 0.7, upY);
    box(0, upY + 0.06, -hz * 0.05, cabW * 1.7, 0.12, cabD * 1.4, DECK, 0.8, 0.02);
    // Bridge
    const brW = cabW * 0.55, brD = cabD * 0.35, brH = 2.4;
    box(0, upY + brH/2, cabD * 0.35, brW * 2, brH, brD * 2, WHITE, 0.5, 0.05);
    box(0, upY + 1.3, cabD * 0.35 + brD, brW * 1.6, 1.1, 0.08, GLASS, 0.08, 0.3, 0.2, [0.5,0.8,1.0]);
    this.cruiseLights.push({ x: 0, y: upY + brH - 0.3, z: cabD * 0.35, c: [1,0.95,0.85], p: 3.5 });

    // Stairs
    addStair(cabW * 0.45, -cabD * 0.45, dy, upY, '上層甲板');
    addStair(-cabW * 0.45, -cabD * 0.45, dy, upY, '上層甲板');
    // Simple stair geometry
    for (const s of stairs) {
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        const t = i / steps;
        const sy2 = s.fromY + (s.toY - s.fromY) * t;
        const sz2 = s.z + (s.toY > s.fromY ? 1 : -1) * t * 1.6;
        box(s.x, sy2 + 0.1, sz2, 1.2, 0.15, 0.4, [0.55,0.42,0.26], 0.8, 0);
      }
    }

    // Lights
    for (let i = -2; i <= 2; i++) {
      this.cruiseLights.push({ x: i * (hx * 0.35), y: cabY + cabH - 0.2, z: 0, c: [1,0.92,0.75], p: 2.2 });
    }

    this.interiorFloors = floors;
    this.interiorStairs = stairs;
    this.interiorColliders = colliders;
    if (this.cruiseMesh && this.cruiseMesh.dispose) this.cruiseMesh.dispose();
    this.cruiseMesh = b.build(gl);
    this._cruiseBuiltTier = this.tier;
  }
  update(dt, game) {
    const prevX = this.pos.x, prevY = this.pos.y, prevZ = this.pos.z;
    const waveY = OS.Waves.height(this.pos.x, this.pos.z);
    this.pos.y = waveY + (this.isCruise() ? 0.18 : 0.12);
    const driven = (game.player.mode === 'drive' && game.boat === this);
    if (!driven) {
      // 固定在上次位置：不漂移、不亂轉；只保留波浪俯仰/橫搖
      this.speed = M.lerp(this.speed, 0, 1 - Math.exp(-dt * 4));
      if (Math.abs(this.speed) < 0.01) this.speed = 0;
      this.paddling = false;
      const hx = OS.Waves.height(this.pos.x + 2, this.pos.z) - OS.Waves.height(this.pos.x - 2, this.pos.z);
      const hz = OS.Waves.height(this.pos.x, this.pos.z + 2) - OS.Waves.height(this.pos.x, this.pos.z - 2);
      this.pitch = M.lerp(this.pitch, Math.atan2(hz, 4) * (this.isCruise() ? 0.25 : 0.6), dt * 3);
      this.roll = M.lerp(this.roll, -Math.atan2(hx, 4) * (this.isCruise() ? 0.25 : 0.6), dt * 3);
    }
    this.delta.x = this.pos.x - prevX; this.delta.y = this.pos.y - prevY; this.delta.z = this.pos.z - prevZ;
  }
  driveUpdate(dt, player, game) {
    const prevX = this.pos.x, prevY = this.pos.y, prevZ = this.pos.z;
    const inp = OS.Input;
    const spec = this.spec();
    const throttle = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0);
    const steer = (inp.down('KeyA') ? 1 : 0) - (inp.down('KeyD') ? 1 : 0);
    const canMotor = !!(spec.motor || spec.electric);
    const maxF = spec.speed || 6;
    const accel = canMotor ? Math.max(8.5, maxF * 0.9) : Math.max(3.2, maxF * 0.75);
    const drag = canMotor ? 0.72 : 0.68;
    this.speed += throttle * accel * dt;
    this.speed -= this.speed * dt * drag;
    this.speed = M.clamp(this.speed, -Math.max(3.5, maxF * 0.35), maxF);
    this.paddling = !!(spec.row && throttle !== 0);
    if (this.paddling) this.paddlePhase += dt * (3.2 + Math.abs(this.speed) * 0.35);
    const turnRate = (spec.turn || 1) * (0.45 + Math.abs(this.speed) / Math.max(6, maxF) * 0.55);
    this.rot += steer * dt * turnRate * (this.speed >= 0 ? 1 : -1);
    const f = this.forward();
    const nx = this.pos.x + f.x * this.speed * dt;
    const nz = this.pos.z + f.z * this.speed * dt;
    const ih = OS.World.heightAt(nx, nz);
    if (ih > -0.2) {
      this.speed *= -0.25;
      if (this.damageCd <= 0) { this.hp -= 8; this.damageCd = 1.2; game.shake(0.8, 0.5); OS.Audio.thud(); game.toast('擱淺！船體受損。', 'bad'); }
    } else {
      this.pos.x = nx; this.pos.z = nz;
    }
    this.damageCd -= dt;
    this.pos.y = OS.Waves.height(this.pos.x, this.pos.z) + (this.isCruise() ? 0.15 : 0.1);
    const t = Math.min(1, Math.abs(this.speed) / Math.max(8, spec.speed || 8));
    this.pitch = M.lerp(this.pitch, -0.04 + Math.sin(game.time * 4.2) * 0.015 * t, dt * 3);
    this.roll = M.lerp(this.roll, -steer * 0.14 * t, dt * 2.4);
    this.sprayTimer -= dt;
    if (this.sprayTimer <= 0 && Math.abs(this.speed) > 1.1) {
      this.sprayTimer = canMotor ? 0.05 : 0.14;
      const back = M.v3(-f.x, 0, -f.z);
      game.particles.spray(this.pos.x + back.x * 1.6, this.pos.y, this.pos.z + back.z * 1.6, back.x, back.z, Math.min(1.4, Math.abs(this.speed) / 9));
    }
    game.needFuelWarn = 0;
    this.hp = Math.max(0, this.hp);
    this.delta.x = this.pos.x - prevX; this.delta.y = this.pos.y - prevY; this.delta.z = this.pos.z - prevZ;
  }
}

/* --------------------------------------------------------------- 漂流者 */
const TRADE_BASE = {
  wood: 1.0, plastic: 0.7, metal: 1.7, cloth: 1.1, fiber: 0.6,
  electronics: 3.1, alloy: 4.8, water: 2.1, food: 2.5, crop: 1.4,
  fishRaw: 1.4, bandage: 1.8, repairKit: 4.2, fuel: 2.7, flare: 2.2, pearl: 6.5, depthCharge: 11.0
};
const SELL_GOODS = [
  { id: 'water',      qty: 2, title: '淡水補給',   flavor: '「乾淨的水比黃金值錢。你懂吧？」' },
  { id: 'food',       qty: 2, title: '熱食交易',   flavor: '「剛煮好的，還冒著煙。拿木頭來換。」' },
  { id: 'metal',      qty: 3, title: '金屬零件',   flavor: '「從沉船拆下來的，還帶著海鹽。」' },
  { id: 'cloth',      qty: 3, title: '帆布捲',     flavor: '「補帆、包傷口，都好用。」' },
  { id: 'electronics',qty: 2, title: '電子零件',   flavor: '「別碰到水。碰水就沒了。」' },
  { id: 'fuel',       qty: 2, title: '燃料桶',     flavor: '「引擎的聲音比鯊魚可靠。」' },
  { id: 'repairKit',  qty: 1, title: '維修工具箱', flavor: '「木筏撐不過下一次風暴，除非你收下這個。」' },
  { id: 'alloy',      qty: 1, title: '深海合金',   flavor: '「這東西不是給活人撿的。價格你看著辦。」' },
  { id: 'pearl',      qty: 1, title: '黑珍珠',     flavor: '「深海牡蠣裡的。有人為它送命。」' },
  { id: 'bandage',    qty: 2, title: '醫療包',     flavor: '「血止不住的時候，你不會問價錢。」' }
];
const PAY_GOODS = ['wood', 'plastic', 'fiber', 'fishRaw', 'crop', 'metal', 'pearl', 'cloth', 'flare'];
const DRIFTER_NAMES = ['老鹽', '阿默', '海鷗', '無名船長', '莉亞', '鐵鉤', '小男孩', '沉默的女人', '電台阿伯', '漂流的漁夫'];

class Drifter {
  constructor(game, kind, dist) {
    this.kind = kind;
    this.name = M.pick(DRIFTER_NAMES);
    const a = Math.random() * Math.PI * 2;
    const c = game.raft.center;
    const r = dist || M.rnd(42, 68);
    this.pos = M.v3(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r);
    this.dir = Math.atan2(c.x - this.pos.x, c.z - this.pos.z);
    this.phase = Math.random() * 10;
    this.speed = kind === 'trader' ? 1.5 : 0.75;
    this.life = kind === 'trader' ? 300 : 240;
    this.roll = 0; this.pitch = 0;
    this.dead = false;
    this.rescued = false;
    this.need = null;
    this.reward = null;
    this.story = '';
    this.offers = [];
    if (kind === 'trader') {
      this.offers = this.makeOffers(game);
    } else {
      const roll = Math.random();
      if (roll < 0.45) this.need = { water: 2 };
      else if (roll < 0.8) this.need = { food: 2 };
      else this.need = { wood: 6 };
      this.reward = { alloy: M.rndi(1, 2), electronics: 2, pearl: 1 };
      this.story = M.pick([
        '貨櫃翻覆後，他已經在太陽下泡了兩天。',
        '他的船底破了個洞，正在用頭盔舀水。',
        '他的無線電只剩下雜訊，嘴唇乾裂得說不出話。',
        '一群鯊魚繞著他的貨櫃轉，他不敢動。'
      ]);
    }
  }

  /* 動態行情：日期、天氣、聲望、品項共同決定 */
  makeOffers(game) {
    const pool = SELL_GOODS.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const offers = [];
    for (let i = 0; i < 3; i++) {
      const g = pool[i];
      const getPrice = TRADE_BASE[g.id] * game.marketPrice(g.id);
      const total = getPrice * g.qty;
      const payPool = PAY_GOODS.filter(k => k !== g.id);
      const payA = M.pick(payPool);
      let payB = M.pick(payPool.filter(k => k !== payA));
      const split = Math.random() < 0.45 && payB ? 0.68 : 1;
      const pay = {};
      const qtyA = Math.max(1, Math.round(total * 1.24 * split / (TRADE_BASE[payA] * game.marketPrice(payA))));
      pay[payA] = qtyA;
      if (split < 1) {
        const qtyB = Math.max(1, Math.round(total * 1.24 * (1 - split) / (TRADE_BASE[payB] * game.marketPrice(payB))));
        pay[payB] = qtyB;
      }
      // 大量收購：玩家手上的魚或珍珠
      offers.push({
        title: g.title,
        flavor: g.flavor,
        get: { [g.id]: g.qty },
        pay,
        best: game.marketPrice(g.id) < 0.9
      });
    }
    if (Math.random() < 0.65) {
      offers.push({
        title: '收購魚貨', flavor: '「我認識一個不敢上岸的廚子。活魚，他有興趣。」',
        get: { metal: 2, cloth: 1 }, pay: { fishRaw: 6 }, best: true
      });
    }
    return offers;
  }

  update(dt, game) {
    const c = game.raft.center;
    const dx = c.x - this.pos.x, dz = c.z - this.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    if (dist > 12) {
      this.dir = Math.atan2(dx, dz);
      this.pos.x += (dx / dist) * this.speed * dt;
      this.pos.z += (dz / dist) * this.speed * dt;
    } else {
      this.dir += Math.sin(game.time * 0.35 + this.phase) * dt * 0.22;
      this.pos.x += Math.sin(game.time * 0.2 + this.phase) * dt * 0.35;
      this.pos.z += Math.cos(game.time * 0.17 + this.phase) * dt * 0.35;
    }
    this.pos.y = OS.Waves.height(this.pos.x, this.pos.z) + 0.08;
    const hx = OS.Waves.height(this.pos.x + 1.4, this.pos.z) - OS.Waves.height(this.pos.x - 1.4, this.pos.z);
    const hz = OS.Waves.height(this.pos.x, this.pos.z + 1.4) - OS.Waves.height(this.pos.x, this.pos.z - 1.4);
    this.pitch = M.lerp(this.pitch, Math.atan2(hz, 2.8) * 0.75, dt * 2.2);
    this.roll = M.lerp(this.roll, -Math.atan2(hx, 2.8) * 0.75, dt * 2.2);
    this.life -= dt;
    if (this.kind === 'survivor' && !this.rescued && Math.random() < dt * 3.2) {
      game.particles.ember(this.pos.x, this.pos.y + 1.3, this.pos.z, [1, 0.22, 0.14]);
    }
    if (this.life <= 0) this.dead = true;
  }
}

/* ------------------------------------------------------------------- 遊戲 */
const Game = OS.Game = {
  started: false, paused: true, time: 0, dayTime: 0.30, day: 1,
  fade: 1, deathTimer: 0, blood: 0, stats: { fishCaught: 0, sharksKilled: 0, built: 0 },
  sharks: [], fish: [], birds: null, leviathan: null, phantom: null,
  boat: null, driveCar: null, submarine: null, plane: null, build: null, groundBuilds: [], interactables: [], promptTarget: null,
  drifter: null, rep: 0, eventTimer: 150, tradeTimer: 0,
  shakeAmp: 0, shakeTime: 0, lastToast: {}, coinAcc: 0, _catCache: null,
  needFuelWarn: 0,
  // 世界狀態：難度固定一般；種子與型態寫入／讀取存檔，避免舊檔地形錯位
  world: { seed: 1337, type: 'standard' },
  worldSlot: 0,
  hotbarLayout: null,
  difficulty: DIFFICULTY.normal,
  hotIndex: 5, attackCd: 0, swing: 0, swingLen: 0.34, hitFlash: 0,
  castAnim: 0,   // 釣竿甩動／彎曲動畫剩餘時間（秒）

  init() {
    this.canvas = document.getElementById('gl');
    OS.Input.init(this.canvas);
    this.player = new OS.Player(this);
    this.raft = new OS.Raft(this);
    this.prog = OS.Progression.createState();
    this.shelters = [];
    this.debris = new OS.Debris();
    this.fishing = new OS.Fishing(this);
    this.hook = new OS.Hook(this);
    this.birds = new OS.Birds(9);
    this.particles = new OS.Particles(null, 2600);   // 真正緩衝在 renderer 內建立
    this.stats.fishCaught = 0;
    if (OS.Icons) OS.Icons.install();
    if (OS.OceanBG) OS.OceanBG.init();
    OS.UI.init(this);
    OS.game = this;
    this.dungeon = new OS.Dungeon(this);
    if (OS.Cheats) { OS.Cheats.game = this; OS.Cheats.apply(OS.Mods ? OS.Mods.state : {}); }
    // dungeon 建立後再套一次模組，確保作弊 Hook 讀得到完整物件
    if (OS.Mods) OS.Mods.apply();

    this.canvas.addEventListener('click', () => {
      if (this.started && !this.paused && !OS.UI.open && !OS.Input.locked) OS.Input.lock(this.canvas);
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('resize', () => { if (OS.Renderer.ready) OS.Renderer.resize(); });
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));

    const loadBtn = document.getElementById('btnLoad');
    if (loadBtn && OS.Save.exists()) { loadBtn.hidden = false; loadBtn.classList.remove('hidden'); }
    OS.log('初始化完成，等待開始。');
  },

  /* ------------------------------------------------------------- 生命週期 */
  async start(quality, loadSave) {
    if (this.started || this._starting) return;
    this._starting = true;
    // 所有人一開始就是完整版：不等待方案判定，也不限制畫質
    this.quality = (OS.Auth && OS.Auth.capQuality) ? OS.Auth.capQuality(quality || 'medium') : (quality || 'medium');
    const qEl = document.getElementById('quality');
    if (qEl) qEl.value = this.quality;
    const qEl2 = document.getElementById('qualityPause');
    if (qEl2) qEl2.value = this.quality;
    // 兩個 rAF 之間瀏覽器有機會真的把這一步的文字畫出來；
    // headless / 背景分頁可能不發 rAF，所以用計時器當保險，避免卡住。
    const nextFrame = () => new Promise(res => {
      let done = false;
      const fin = () => { if (!done) { done = true; res(); } };
      requestAnimationFrame(() => requestAnimationFrame(fin));
      setTimeout(fin, 50);
    });
    // Minecraft 純色載入：一般玩家每段停留更久，讓載入動畫完整呈現；
    // 測試用 ?selftest/?debug/?autostart 的路徑即時通過
    const slow = !window.__fastLoad;
    // 一般玩家約 11 秒走完整個載入流程，測試路徑即時通過
    const loadScale = window.__loadingScale || 3.6;
    const step = async (label, pct, ms, fn) => {
      OS.UI.setLoading(label, pct);
      if (fn) fn();
      await nextFrame();
      if (slow && ms) await new Promise(res => setTimeout(res, ms * loadScale));
    };
    try {
      await step('初始化引擎…', 5, 180);
      let rendererOk = true;
      await step('建立 WebGL2 渲染器與著色器…', 14, 220, () => {
        rendererOk = OS.Renderer.init(this.canvas, this.quality);
      });
      if (!rendererOk) {
        OS.UI.setLoading(null);
        OS.log('無法建立 WebGL2 渲染器', 'error');
        OS.UI.toast('此瀏覽器或顯示卡不支援 WebGL2，請更新 Chrome / Edge，或啟用硬體加速。', 'bad');
        return;
      }
      OS.log('renderer ok');
      // 粒子上限跟著畫質等級走（邏輯端與渲染端保持一致，避免緩衝溢位）
      this.particles = new OS.Particles(null, OS.Renderer.q.particles || 2600);
      const modTotal = OS.Mods && OS.Mods.counts ? OS.Mods.counts().total : (OS.Mods ? OS.Mods.list.length : 0);
      await step('載入 ' + modTotal + ' 項內建模組…', 23, 320, () => {
        if (OS.Mods) OS.Mods.apply();
      });
      // 先讀檔才能用存檔裡的種子生成地形，避免地圖與進度不符
      const slot = OS.Save.currentSlot();
      this.worldSlot = slot;
      let loaded = null;
      await step('讀取本機存檔…', 32, 220, () => {
        if (loadSave && OS.Save.canProgress()) loaded = OS.Save.read(slot);
      });
      const regSlot = OS.Save.registry().slots[slot];
      const genSeed = (loaded && loaded.world && isFinite(loaded.world.seed))
        ? (loaded.world.seed | 0)
        : (regSlot.seed || (slot === 0 ? 1337 : OS.Save.randomSeed()));
      const genType = (loaded && loaded.world && loaded.world.type)
        ? OS.Save.worldType(loaded.world.type)
        : OS.Save.worldType(regSlot.type);
      if (!loaded && !regSlot.seed) OS.Save.setSeed(slot, genSeed);
      if (!loaded) OS.Save.setWorldType(slot, genType);
      this.world.seed = genSeed;
      this.world.type = genType;
      await step('生成島嶼、洋流與海底地形…', 41, 420, () => {
        OS.World.generate(OS.Renderer.gl, genSeed, genType);
        this.spawnTrafficCars();
        OS.log('world ok');
      });
      await step('建立木筏與初始物品…', 50, 320, () => {
        this.raft.reset(OS.Renderer.gl);
        OS.log('raft ok');
      });
      await step('載入生物與副本場景…', 59, 260, () => {
        if (this.dungeon) this.dungeon.reset && this.dungeon.reset();
      });
      await step('準備海面材質與光影…', 68, 260);
      await step('讀取存檔或開始新遊戲…', 77, 300, () => {
        if (loaded) {
          try {
            this.applySave(loaded);
          } catch (e) {
            OS.log('applySave failed: ' + (e && e.message) + '\n' + (e && e.stack), 'error');
            OS.UI.toast('存檔讀取失敗，已回到首頁：' + ((e && e.message) || '未知錯誤'), 'bad');
            throw e;
          }
        } else {
          this.newGame();
          // 新遊戲立刻存一次：每個世界從一開始就有可複製的進度代碼
          this.save(true);
        }
        this.ensureOwnedProperties();
      });
      await step('校對模組與介面…', 86, 240, () => {
        if (OS.Mods) OS.Mods.apply();
      });
      await step('完成，準備出海', 100, 320);
      this.started = true;
      this.paused = false;
      document.body.classList.add('playing');
      if (OS.OceanBG) OS.OceanBG.setActive(false);
      this.fade = 1;
      // 建立世界時 game.start() 是非同步的：等真正開始後再補一次進度代碼自動填入
      if (OS.UI && OS.UI.refreshProgressCode) OS.UI.refreshProgressCode(true);
      document.getElementById('screen-start').classList.add('hidden');
      OS.UI.setLoading(null);
      OS.UI.hideHUD(false);
      OS.UI.setCrosshair(true);
      setTimeout(() => { OS.Input.lock(this.canvas); }, 60);
      OS.log('開始遊戲（' + OS.Renderer.q.label + ' 畫質）');
    } catch (err) {
      OS.UI.setLoading(null);
      OS.log('start failed: ' + err.message + '\n' + err.stack, 'error');
      const msg = '遊戲啟動失敗：' + ((err && err.message) || '未知錯誤');
      if (OS.UI && OS.UI.toast) OS.UI.toast(msg, 'bad');
      const ss = document.getElementById('screen-start');
      if (ss) ss.classList.remove('hidden');
      document.body.classList.remove('playing');
      if (OS.OceanBG) OS.OceanBG.setActive(true);
    } finally {
      this._starting = false;
    }
  },

  newGame() {
    this.day = 1; this.dayTime = 0.30; this.time = 0;
    OS.Weather.change('clear');
    OS.Weather.cur = Object.assign({}, OS.Weather.target);
    this.player.pos = M.v3(2, 1.2, 2);
    this.player.yaw = 0.8; this.player.pitch = -0.05;
    this.debris.reset();
    const sharkCount = Math.max(1, Math.round(2 * this.difficulty.sharks));
    this.sharks = [];
    for (let i = 0; i < sharkCount; i++) {
      const a = (i / sharkCount) * Math.PI * 2;
      this.sharks.push(new OS.Shark(Math.cos(a) * 18, Math.sin(a) * 18, 0.9));
    }
    this.fish = [];
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, d = M.rnd(12, 55);
      this.fish.push(new OS.Fish(Math.cos(a) * d, Math.sin(a) * d, -M.rnd(1.5, 6), i));
    }
    this.blood = 0;
    this.boat = null;
    this.boats = [];
    this.driveCar = null;
    this.submarine = null; this.plane = null;
    this.groundBuilds = [];
    this.trafficCars = [];
    this.cityInterior = null;
    this.player.inv = { wood: 2, plastic: 1, metal: 0, cloth: 0, fiber: 0, electronics: 0, alloy: 0, water: 1, food: 0, crop: 0, fishRaw: 0, bandage: 0, repairKit: 0, fuel: 0, flare: 0, pearl: 0, depthCharge: 0 };
    // 永久不壞的基本釣竿與小刀：兩件工具都不會損壞，小刀可升級
    this.player.tools = { rod: 1, knife: 1 };
    this.player.equip = 'rod';
    this.hotIndex = 5; this.attackCd = 0; this.swing = 0; this.hitFlash = 0;
    this.player.health = 100;
    this.player.hunger = 78;
    this.player.thirst = 74;
    this.player.sanity = 82;
    this.player.temperature = 37;
    this.player.dead = false;
    this.player.mode = 'walk';
    this.player.onShelter = false;
    document.body.classList.remove('ship-mode');
    // 進度：金幣、釣竿、木筏、任務全部歸零
    this.prog = OS.Progression.createState();
    this._catCache = null;
    this.coinAcc = 0;
    this.shelters = [];
    this.raft.level = 0;
    this.raft.reset(OS.Renderer.gl);
    this.leviathan = null;
    this.phantom = null;
    this.build = null;
    this.drifter = null;
    this.rep = 0;
    this.eventTimer = 150;
    this.tradeTimer = 0;
    this.time = 0;
    this.toast('你在一塊破爛的浮板上醒來。身邊只剩永遠不會壞的舊釣竿與生鏽小刀。', 'info');
    const touchMode = !!(OS.Input && OS.Input.touch && OS.Input.touch.enabled);
    setTimeout(() => this.toast(touchMode
      ? '手機操作：左側搖桿移動，右側空白處拖曳轉視角；選取釣竿後按右側「使用」或連點快捷欄拿在手上。'
      : '你手上已經握著那支舊釣竿：對海面按住左鍵蓄力、放開拋竿；魚咬鉤時按一下左鍵揚竿，再按住收線。', 'info'), 5200);
    setTimeout(() => this.toast(touchMode
      ? '右上角「選單」有背包、市場、建造與百科；按「乾淨」可隱藏 HUD，專心看畫面。'
      : '釣到魚後按 T 到海上市場換金幣，再按 U 升級釣竿、木筏與庇護所。', 'info'), 11000);
  },

  resume() {
    OS.UI.showPause(false);
    this.paused = false;
    OS.UI.closeAll();
    OS.Input.lock(this.canvas);
  },
  pause() {
    this.paused = true;
    OS.UI.showPause(true);
    OS.Input.unlock();
  },
  onPointerUnlock() {
    if (!this.started) return;
    if (this.paused || (this.player && this.player.dead)) return;
    if (OS.UI.open) return;
    this.pause();
  },
  quitToMenu() {
    if (this.dungeon && this.dungeon.active) this.dungeon.exit('leave');
    this.started = false;
    this.paused = true;
    document.body.classList.remove('playing');
    if (OS.OceanBG) OS.OceanBG.setActive(true);
    OS.Input.unlock();
    OS.UI.showPause(false);
    OS.UI.closeAll();
    OS.UI.hideHUD(true);
    OS.UI.hideDeath();
    OS.UI.showStart(true);
    if (OS.Renderer.particles) OS.Renderer.particles.list.length = 0;
  },

  onKey(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const code = e.code;
    if (code === 'Escape') {
      if (OS.UI.open) { OS.UI.closeAll(); if (this.started && !this.paused) OS.Input.lock(this.canvas); }
      else if (this.started && !this.paused) this.pause();
      return;
    }
    if (OS.UI.open) return;
    if (!this.started || this.paused) return;
    if (this.player && this.player.dead) return;
    if (e.repeat) return;
    if (code === 'Tab') { if (OS.UI.open === 'inv') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.openInv(); }
    if (code === 'KeyB') { if (OS.UI.open === 'build') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.openBuild(); }
    if (code === 'KeyQ') { if (OS.UI.open === 'craft') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.openCraft(); }
    if (code === 'KeyT') { if (OS.UI.open === 'market') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.openMarket(); }
    if (code === 'KeyU') { if (OS.UI.open === 'upgrade') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.openUpgrade(); }
    if (code === 'KeyJ') { if (OS.UI.open === 'codex') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.openCodex(); }
    if (code === 'KeyK') { if (OS.UI.open === 'wiki') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.openWiki(); }
    if (code === 'KeyO') { if (OS.UI.open === 'settings') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.openSettings(); }
    if (code === 'KeyE') this.interact();
    if (code === 'KeyF') { this.player.flashlight = !this.player.flashlight; OS.Audio.ui(); }
    if (code === 'KeyR' && this.player && this.player.mode === 'sub') { this.recoverSub(); return; }
    if (code === 'KeyR' && this.player && this.player.mode !== 'sub' && !this.build && this.promptTarget && this.promptTarget.type === 'car' && this.promptTarget.car) {
      const car = this.promptTarget.car;
      const cur = car.name || (OS.GROUND_MODULES[car.type] && OS.GROUND_MODULES[car.type].name) || '車輛';
      const next = (typeof window.prompt === 'function') ? window.prompt('為車輛命名（最多 16 字）', cur) : null;
      if (next !== null) {
        const name = String(next).replace(/\s+/g, ' ').trim().slice(0, 16);
        if (name) { car.name = name; this.toast('車輛已命名為「' + name + '」', 'good'); OS.Audio && OS.Audio.ui && OS.Audio.ui(); }
      }
      return;
    }
    if (code === 'KeyR' && this.build) this.build.yaw = (this.build.yaw + Math.PI / 2) % (Math.PI * 2);
    if (code === 'KeyX') this.cycleEquip();
    if (code === 'KeyV') this.useSelectedItem();
    if (code === 'KeyH') { if (OS.UI.open === 'help') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.show('help'); }
    if (code === 'KeyG' && !(this.dungeon && this.dungeon.active)) OS.UI.openDungeon();
    if (code === 'KeyP' && OS.Mods && OS.Mods.active('waypoint')) { OS.UI.toggleWaypoint(this); return; }
    if (/^Digit[1-9]$/.test(code)) this.selectHotbar(parseInt(code.slice(5), 10) - 1);
  },

  /* --------------------------------------------------------------- 主迴圈 */
  loop(now) {
    const dt = Math.min(0.08, (now - this.lastTime) / 1000 || 0.016);
    this.lastTime = now;
    if (window.__maxFrames && this.started && (this.frameCount || 0) >= window.__maxFrames) {
      requestAnimationFrame((t) => this.loop(t));
      return;
    }
    if (this.started) {
      this.frameCount = (this.frameCount || 0) + 1;
      // 自動存檔模組：真實時間每 5 分鐘存一次；不寫任何模組設定進度檔
      if (!this.paused && OS.Mods && OS.Mods.active('autosave')) {
        const nowMs = Date.now();
        if (!this._autosaveAt) this._autosaveAt = nowMs + 300000;
        if (nowMs >= this._autosaveAt) {
          this._autosaveAt = nowMs + 300000;
          const ok = OS.Save.write(this.buildSaveData());
          this.toast(ok ? '自動存檔完成。' : '自動存檔失敗（瀏覽器限制）。', ok ? 'good' : 'bad');
        }
      }
      if (OS.Gamepad) { OS.Gamepad.applyRemoteInput(); OS.Gamepad.hostSendState(); }
      if (!this.paused && !this.player.dead) this.update(dt);
      else if (!this.paused && this.player.dead) { this.deathTimer += dt; this.particles.update(dt); }
      if (OS.Renderer.ready && !window.__noRender) {
        OS.Renderer.particles.list = this.particles.list;
        OS.Renderer.render(this, dt);
      }
      OS.UI.update(this, dt);
    }
    OS.Input.endFrame();
    requestAnimationFrame((t) => this.loop(t));
  },

  update(dt) {
    this.time += dt;
    this.fade = Math.max(0, this.fade - dt * 1.4);
    this.deathTimer = 0;

    // 時間推進：外掛可凍結／指定時刻／調整流速
    const ch = OS.Cheats;
    if (ch && ch.timeTool()) this.dayTime = ch.timeValue();
    else {
      const speed = (ch && ch.speedMul()) || 1;
      this.dayTime += (dt * speed) / DAY_LENGTH;
      if (this.dayTime >= 1) { this.dayTime -= 1; this.day++; this.stats.days = this.day; OS.UI.toast('第 ' + this.day + ' 天開始。', 'info'); }
    }

    // 觸控動作 / 快捷欄滾輪 / 攻擊動畫計時
    const inp = OS.Input;
    const doInteract = inp.action('interact') | inp.action('talk'); // consume both
    if (doInteract) this.interact();
    if (inp.action('collect')) this.collectNearby();
    if (inp.action('use')) {
      // 建造中按「使用」先取消建造，避免誤喝水和誤用消耗品
      if (this.build) this.build = null;
      else this.useSelectedItem();
    }
    // 手機版把原本藏在選單的 R / X / F / 滾輪也做成可直接按的動作鍵
    if (inp.action('rotate') && this.build) this.build.yaw = (this.build.yaw + Math.PI / 2) % (Math.PI * 2);
    if (inp.action('cycle')) this.cycleEquip();
    if (inp.action('flashlight')) { this.player.flashlight = !this.player.flashlight; OS.Audio.ui(); }
    if (inp.action('prevSlot')) this.selectHotbar(this.hotIndex - 1, true);
    if (inp.action('nextSlot')) this.selectHotbar(this.hotIndex + 1, true);
    if (inp.action('cancelBuild') && this.build) this.build = null;
    if (inp.action('repair')) this.repairNearest();
    if (inp.action('inv')) { if (OS.UI.open === 'inv') { OS.UI.closeAll(); OS.Input.lock(this.canvas); } else OS.UI.openInv(); }
    if (inp.mouse.wheel && !OS.UI.open) {
      this.selectHotbar(this.hotIndex + (inp.mouse.wheel > 0 ? 1 : -1), true);
      inp.mouse.wheel = 0;
    }
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.swing = Math.max(0, this.swing - dt);
    this.castAnim = Math.max(0, (this.castAnim || 0) - dt * 1.6);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    OS.UI.setHitFlash(this.hitFlash > 0);

    // 副本是全包模式：玩家移動、怪物 AI、戰鬥、特效都在 Dungeon 內處理
    if (this.dungeon && this.dungeon.active) {
      this._raftSpeed = 0;
      this.dungeon.update(dt, this);
      return;
    }

    // 商城被動收入（珍藏 / 奢華）
    const cs = this.catStats();
    if (cs.coinTrickle > 0) {
      this.coinAcc += dt * cs.coinTrickle / 60;
      if (this.coinAcc >= 1) {
        const n = Math.floor(this.coinAcc);
        this.coinAcc -= n;
        this.addCoins(n, true);
      }
    }

    OS.Weather.update(dt, this);
    OS.Waves.update(dt);

    // 先更新木筏/船隻，再用最新支撐高度更新玩家，避免角色穿模
    this.raft.update(dt, this);
    const _boats = this.boats && this.boats.length ? this.boats : (this.boat ? [this.boat] : []);
    for (const b of _boats) b.update(dt, this);
    const p = this.player;
    if (this.cityInterior && OS.UI.open === 'cityInterior') {
      p.vel.x = p.vel.y = p.vel.z = 0;
    } else {
      p.update(dt, this);
      this.handleToolInput();
    }
    // 航速表快取：raft.delta 是單幀位移，除以真實 dt 才是不受暫停影響的速度
    if (this.raft.delta) this._raftSpeed = Math.hypot(this.raft.delta.x, this.raft.delta.z) / Math.max(dt, 0.001);
    if (this.raft.dirty) this.raft.build(OS.Renderer.gl);
    for (const s of this.shelters) s.update(dt, this);

    this.debris.update(dt, this);
    // 自動撿拾模組／自動遊玩：靠近漂流物時直接收取（水中也可）
    const autoPlay = !!(OS.Cheats && OS.Cheats.on('cheatAutoPlay'));
    if (autoPlay || (OS.Mods && OS.Mods.active('autopickup'))) {
      const d = this.debris.nearest(p.pos.x, p.pos.z, 3.2);
      if (d) {
        this.debris.collect(d);
        p.addResources(d.type.res);
        if (OS.Progression) OS.Progression.countDebris(this);
        OS.Audio.pickup();
        if (autoPlay) this.toast('自動遊玩：' + d.type.label, 'info');
      }
    }
    this.autoPlayTick(dt);
    this.fishing.update(dt, this);
    this.hook.update(dt, this);
    this.updateSharks(dt);
    this.updateFish(dt);
    this.birds.update(dt, this);
    if (this.leviathan) this.leviathan.update(dt, this);
    this.updateDrifter(dt);
    this.updateTrafficCars(dt);
    if (this.phantom) {
      this.phantom.life -= dt;
      this.phantom.shark.pos.x += Math.cos(this.phantom.shark.dir) * 5 * dt;
      this.phantom.shark.pos.z += Math.sin(this.phantom.shark.dir) * 5 * dt;
      this.phantom.shark.dir += dt * 0.6;
      this.phantom.shark.pos.y = OS.Waves.height(this.phantom.shark.pos.x, this.phantom.shark.pos.z) - 1.2;
      if (this.phantom.life <= 0) this.phantom = null;
    }
    this.updateLoot(dt);
    // 水下氣泡回饋：移動/呼吸感
    if (p.underwater) {
      const moving = OS.Input && (OS.Input.down('KeyW') || OS.Input.down('KeyA') || OS.Input.down('KeyS') || OS.Input.down('KeyD') || OS.Input.down('Space') || OS.Input.down('KeyC') || OS.Input.down('ShiftLeft'));
      const chance = moving ? 0.12 : 0.025;
      if (Math.random() < chance) {
        const ox = (Math.random()-0.5)*0.5, oy = (Math.random()-0.5)*0.5, oz = (Math.random()-0.5)*0.5;
        this.particles.add(p.camPos.x + ox, p.camPos.y - 0.15 + oy, p.camPos.z + oz,
          (Math.random()-0.5)*0.10, M.rnd(0.15,0.65), (Math.random()-0.5)*0.10, M.rnd(1.0,2.4), M.rnd(0.010,0.030), [0.72,0.92,1.0], 1.2, 1.0);
      }
      // 偶發遠處懸浮微粒，增加水體深度感
      if (Math.random() < 0.012) {
        const d = p.lookDir();
        this.particles.add(p.camPos.x + d.x*2 + (Math.random()-0.5)*1.5, p.camPos.y + (Math.random()-0.5)*1.2, p.camPos.z + d.z*2 + (Math.random()-0.5)*1.5,
          (Math.random()-0.5)*0.04, M.rnd(0.03,0.12), (Math.random()-0.5)*0.04, M.rnd(1.8,3.2), M.rnd(0.008,0.018), [0.62,0.82,0.95], 0.25, 0.6);
      }
      // 遺骸探索回饋：附近遺骸散發微光粒子，未發現遺骸偶發聲納提示
      if (OS.World.wrecks && Math.random() < 0.035) {
        for (const w of OS.World.wrecks) {
          const dx = w.x - p.pos.x, dz = w.z - p.pos.z;
          const d2 = dx*dx + dz*dz;
          if (d2 < 45*45) {
            const wy = (w.y || OS.Waves.height(w.x,w.z)) + 1.2;
            this.particles.add(w.x + (Math.random()-0.5)*2.2, wy + Math.random()*1.8, w.z + (Math.random()-0.5)*2.2,
              (Math.random()-0.5)*0.05, M.rnd(0.08,0.22), (Math.random()-0.5)*0.05, M.rnd(1.2,2.2), M.rnd(0.018,0.035), [0.45,0.95,1.0], 0.35, 0.5);
            const wc = this.prog && this.prog.wreckCodex ? this.prog.wreckCodex : {};
            if (!wc[w.id] && Math.random() < 0.08 && (!this._wreckPingT || this.time - this._wreckPingT > 8)) {
              this._wreckPingT = this.time;
              if (OS.Audio && OS.Audio.ping) OS.Audio.ping();
            }
            break;
          }
        }
      }
    }
    this.particles.update(dt);
    OS.Renderer.particles.list = this.particles.list;

    // 血水消散
    this.blood = Math.max(0, this.blood - dt * 0.012);

    // 建造預覽
    this.updateBuild();

    // 互動提示
    this.scanInteractables();
    this.updatePrompt();

    // 環境音
    OS.Audio.setEnv(OS.Weather.windSpeed, OS.Weather.cur.storm, p.underwater, OS.Weather.night, p.depth);

    // 精神幻覺
    if (p.sanity < 38) {
      if (Math.random() < dt * 0.035) {
        OS.Audio.whisper();
        OS.UI.toast(M.pick(['你聽見有人在海裡呼喚你的名字。', '浮板邊緣好像站著一個人影。', '水面下有東西跟著你。', '那不是你的倒影。']), 'bad');
      }
      if (p.sanity < 26 && !this.phantom && Math.random() < dt * 0.02) {
        const a = Math.random() * Math.PI * 2;
        const sh = new OS.Shark(this.raft.center.x + Math.cos(a) * 22, this.raft.center.z + Math.sin(a) * 22, 1.3);
        sh.dir = a;
        this.phantom = { shark: sh, life: 9 };
        OS.Audio.heartbeat();
      }
    }
    // 深海的東西
    if (!this.leviathan && p.sanity < 40 && OS.Weather.night > 0.6 && this.day >= 2 && Math.random() < dt * 0.004) {
      this.leviathan = new OS.Leviathan(this);
      this.toast('海面下傳來低頻的震動。有什麼東西醒了。', 'bad');
      OS.Audio.thunder();
      this.shake(2.2, 3);
    }
    if (this.leviathan && OS.Weather.night < 0.25) {
      this.leviathan = null;
      this.toast('那東西退回深處了。', 'info');
    }

    // 風暴濺浪
    if (OS.Weather.cur.storm > 0.5 && Math.random() < dt * 6) {
      const c = this.raft;
      const a = Math.random() * Math.PI * 2;
      const x = c.center.x + Math.cos(a) * 5, z = c.center.z + Math.sin(a) * 5;
      this.particles.spray(x, OS.Waves.height(x, z), z, Math.cos(a), Math.sin(a), 0.7);
    }
    // 夜間螢光
    if (OS.Weather.night > 0.7 && Math.random() < dt * 1.5) {
      const a = Math.random() * Math.PI * 2, d = M.rnd(3, 30);
      const x = p.pos.x + Math.cos(a) * d, z = p.pos.z + Math.sin(a) * d;
      this.particles.add(x, OS.Waves.height(x, z) + 0.1, z, 0, 0.15, 0, M.rnd(2, 5), M.rnd(0.03, 0.08), [0.25, 0.9, 0.8], 0, 0.1);
    }

    this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.shakeTime <= 0) this.shakeAmp = 0;
    p.hurtFlash = Math.max(0, p.hurtFlash - dt * 1.2);
  },

  /* 外掛自動化：自動釣魚、自動鎖定並攻擊鯊魚 */
  autoPlayTick(dt) {
    const ch = OS.Cheats;
    if (!ch || this.player.dead) return;
    if (ch.on('cheatAutoFish') || ch.on('cheatAutoPlay')) {
      const f = this.fishing;
      if (f && f.state === 'idle' && this.player.hasTool('rod')) {
        if (f.startCharge()) { f.power = 1; f.releaseCharge(); }
      }
    }
    if (ch.on('cheatAutoAttack') || ch.on('cheatAutoPlay')) {
      if (this.attackCd <= 0) {
        const p = this.player, spec = this.attackSpec();
        let best = null, bd = spec.range;
        for (const s of this.sharks) {
          if (s.dead) continue;
          const d = M.dist(p.pos.x, p.pos.z, s.pos.x, s.pos.z);
          if (d < bd && Math.abs(s.pos.y - p.pos.y) < 5) { bd = d; best = s; }
        }
        if (best) {
          const dx = best.pos.x - p.pos.x, dz = best.pos.z - p.pos.z;
          const dy = best.pos.y - (p.pos.y + p.height);
          const len = Math.hypot(dx, dy, dz) || 1;
          p.yaw = M.wrapAngle(Math.atan2(-dx, -dz));
          p.pitch = M.clamp(Math.asin(M.clamp(dy / len, -1, 1)), -1.2, 1.2);
          this.attack();
        }
      }
    }
    // 自訂金幣／物資在每一幀重新鎖定，避免被消費或交易扣掉
    if (ch.lockCoins() && this.prog) this.prog.coins = ch.coinValue();
    if (ch.lockRes()) {
      for (const k in this.player.inv) this.player.inv[k] = ch.resValue();
    }
    void dt;
  },

  /* 庇護所與木橋範圍：鯊魚不能進入，也不能隔著筏身咬人 */
  insideShelter(x, z) {
    for (const s of (this.shelters || [])) {
      const r = s.stats.radius * 0.92;
      if (M.dist2(x, z, s.pos.x, s.pos.z) < r * r) return true;
      const a = s.start, b = s.end;
      const abx = b.x - a.x, abz = b.z - a.z;
      const len2 = abx * abx + abz * abz;
      if (len2 > 0.01) {
        const t = M.clamp(((x - a.x) * abx + (z - a.z) * abz) / len2, 0, 1);
        if (M.dist2(x, z, a.x + abx * t, a.z + abz * t) < 1.2 * 1.2) return true;
      }
    }
    return false;
  },

  updateSharks(dt) {
    const p = this.player;
    // 無鯊魚外掛：停止生成，既有鯊魚淡出
    if (OS.Cheats && OS.Cheats.on('cheatNoSharks')) {
      for (const s of this.sharks) { s.dead = true; s.removeTimer = 1; }
      this.sharks = this.sharks.filter(s => (s.removeTimer -= dt) > 0);
      return;
    }
    // 生成
    this.sharkSpawnTimer = (this.sharkSpawnTimer || 20) - dt;
    if (this.sharkSpawnTimer <= 0) {
      this.sharkSpawnTimer = 30;
      const alive = this.sharks.filter(s => !s.dead).length;
      const want = Math.max(1, Math.round((2 + Math.min(4, Math.floor(this.day / 2)) + (this.blood > 0.5 ? 1 : 0)) * this.difficulty.sharks));
      if (alive < want && this.sharks.length < want + 1) {
        const a = Math.random() * Math.PI * 2;
        this.sharks.push(new OS.Shark(p.pos.x + Math.cos(a) * 80, p.pos.z + Math.sin(a) * 80, M.rnd(0.7, 1.3)));
      }
    }
    const def = this.raft.defense;
    for (const s of this.sharks) {
      s.update(dt, this);
      if (s.dead && !s.removed) {
        s.removed = true;
        s.removeTimer = 30;
      }
      if (s.state === 'attackRaft' && def > 0 && Math.random() < dt * def) {
        s.biteCd = 2.4;
        s.pos.x -= Math.cos(s.dir) * 2.5;
        s.pos.z -= Math.sin(s.dir) * 2.5;
        this.particles.splash(s.pos.x, s.pos.y, s.pos.z, 8, [0.9, 0.9, 0.95]);
        if (Math.random() < 0.3) this.toast('防鯊籠擋下了一次啃咬。', 'good');
      }
    }
    this.sharks = this.sharks.filter(s => !(s.dead && (s.removeTimer -= dt) <= 0));
  },

  updateFish(dt) {
    for (const f of this.fish) f.update(dt, this);
    // 魚群換位置
    if (Math.random() < dt * 0.06) {
      const a = Math.random() * Math.PI * 2, d = M.rnd(14, 60);
      const f = M.pick(this.fish);
      if (f) f.home = M.v3(this.raft.center.x + Math.cos(a) * d, -M.rnd(1.2, 6), this.raft.center.z + Math.sin(a) * d);
    }
  },

  /* ------------------------------------------------------------- 掉落物浮力 */
  updateLoot(dt) {
    if (!OS.World || !OS.World.loot) return;
    for (const l of OS.World.loot) {
      if (l.taken) continue;
      if (l.phase === undefined) {
        l.phase = Math.random() * Math.PI * 2;
        l.rot = Math.random() * Math.PI * 2;
        l.spin = 0.12 + Math.random() * 0.22;
        l.vel = 0; l.tilt = 0; l.baseY = l.pos.y;
      }
      l.phase += dt;
      l.rot += l.spin * dt;
      const deep = l.deep ? 0.06 : 0.14;
      const target = l.baseY + Math.sin(l.phase * 1.05) * deep;
      l.vel += (target - l.pos.y) * 9 * dt;
      l.vel *= Math.exp(-4.5 * dt);
      l.pos.y += l.vel * dt;
      l.tilt = Math.sin(l.phase * 0.72) * 0.1;
    }
  },

  /* ------------------------------------------------------------- 漂流者 */
  updateDrifter(dt) {
    if (this.tradeTimer > 0) {
      this.tradeTimer -= dt;
      if (this.tradeTimer <= 0) this.spawnDrifter('trader', 52);
    }
    this.eventTimer -= dt;
    if (!this.drifter && this.eventTimer <= 0) {
      this.eventTimer = M.rnd(115, 195);
      const harsh = OS.Weather.night > 0.55 || OS.Weather.cur.storm > 0.5;
      const kind = Math.random() < (harsh ? 0.62 : 0.38) ? 'survivor' : 'trader';
      this.spawnDrifter(kind);
    }
    if (this.drifter) {
      this.drifter.update(dt, this);
      if (this.drifter.dead) this.drifter = null;
    }
  },

  spawnDrifter(kind, dist) {
    if (this.drifter) return this.drifter;
    if (!this.started || this.player.dead) return null;
    const d = new Drifter(this, kind, dist);
    this.drifter = d;
    if (kind === 'trader') {
      this.toast('一艘掛著破帆的小船朝你駛來。船上的人揮了揮手。', 'info');
      OS.Audio.ui();
    } else {
      this.toast('遠處傳來斷斷續續的呼救聲。有個人在海面上。', 'bad');
      OS.Audio.heartbeat();
    }
    return d;
  },

  tradeMul() {
    const w = OS.Weather.cur;
    return M.clamp(1 + (w.storm || 0) * 0.24 + (w.rain || 0) * 0.07 +
      Math.sin(this.day * 1.7) * 0.05 - (this.rep || 0) * 0.0022, 0.72, 1.75);
  },

  marketPrice(item) {
    const base = this.tradeMul();
    const seed = this.day * 97 + item.charCodeAt(0) * 31 + item.length * 17;
    let m = base * (1 + Math.sin(seed * 0.73) * 0.16);
    if (item === 'water' && OS.Weather.cur.temp > 34) m *= 1.18;
    if (item === 'fuel' && OS.Weather.cur.storm > 0.5) m *= 1.12;
    return Math.max(0.5, m);
  },

  doTrade(i) {
    const d = this.drifter, p = this.player;
    if (!d || d.kind !== 'trader') return;
    const offer = d.offers[i];
    if (!offer || !this.canAfford(offer.pay)) { this.toast('你的物資不夠。', 'bad'); return; }
    for (const k in offer.pay) p.consume(k, offer.pay[k]);
    for (const k in offer.get) p.inv[k] = (p.inv[k] || 0) + offer.get[k];
    this.rep = M.clamp((this.rep || 0) + 3, 0, 100);
    d.offers = d.makeOffers(this);
    OS.Audio.pickup();
    this.toast('交易完成。聲望 +3（目前 ' + Math.round(this.rep) + '）', 'good');
  },

  rescueDrifter() {
    const d = this.drifter, p = this.player;
    if (!d || d.kind !== 'survivor' || d.rescued) return false;
    if (!Object.keys(d.need).every(k => (p.inv[k] || 0) >= d.need[k])) {
      this.toast('你身上的物資不夠。', 'bad');
      return false;
    }
    for (const k in d.need) p.consume(k, d.need[k]);
    for (const k in d.reward) p.inv[k] = (p.inv[k] || 0) + d.reward[k];
    this.rep = M.clamp((this.rep || 0) + 12, 0, 100);
    p.sanity = Math.min(100, p.sanity + 12);
    this.stats.rescued = (this.stats.rescued || 0) + 1;
    d.rescued = true;
    d.life = 10;
    OS.Audio.pickup();
    this.toast(d.name + ' 抹了把臉，把船上的補給推給你。「我會記住你的。」', 'good');
    return true;
  },

  onDrifterInteract() {
    const d = this.drifter;
    if (!d) return;
    if (d.kind === 'trader') { OS.Audio.ui(); OS.UI.openTrade(d); }
    else OS.UI.openTrade(d);
  },

  /* --------------------------------------------------------------- 互動 */
  scanInteractables() {
    const p = this.player;
    const list = [];
    for (const it of this.raft.interactables()) list.push(it);
    for (const s of this.shelters) for (const it of s.interactables()) list.push(it);
    for (const l of OS.World.loot) {
      if (l.taken) continue;
      list.push({ pos: l.pos, radius: l.radius + 1.0, type: 'loot', loot: l, label: l.label });
    }
    if (OS.World.wrecks) {
      for (const w of OS.World.wrecks) {
        const dy = Math.abs(p.pos.y - w.y);
        const near = M.dist(p.pos.x, p.pos.z, w.x, w.z) < w.radius + 8;
        if (!near && dy > 18) continue;
        const rec = this.prog && this.prog.wreckCodex ? this.prog.wreckCodex[w.id] : null;
        const discovered = !!(rec && rec.discovered);
        const looted = !!(rec && rec.looted) || w.looted;
        const label = (discovered ? (looted ? '再次查看 ' : '搜索 ') : '探索 ') + w.name;
        list.push({ pos: M.v3(w.x, w.y + 2.5, w.z), radius: w.radius + 2.5, type: 'wreck', wreck: w, label });
      }
    }
    if (OS.World.properties) {
      for (const pr of OS.World.properties) {
        const owned = !!(this.prog.islandProps && this.prog.islandProps[pr.id]) || pr.owned;
        const action = owned ? (pr.type === 'villa' || pr.type === 'house' ? '休息' : pr.type === 'garage' ? '整備車庫' : pr.type === 'dock' ? '查看碼頭' : pr.type === 'shop' ? '進入商店' : '使用前哨站') : ('購買 ' + pr.name + ' ◈' + pr.price);
        const label = owned ? (pr.name + '（' + action + '）') : action;
        list.push({ pos: M.v3(pr.x, pr.y + 1.2, pr.z), radius: pr.radius, type: 'property', prop: pr, label });
      }
    }
    const boats = this.boats && this.boats.length ? this.boats : (this.boat ? [this.boat] : []);
    if (p.mode !== 'drive') {
      for (const bv of boats) {
        if (!bv) continue;
        const bname = bv.displayName ? bv.displayName() : ((bv.spec().name) || '小船');
        if (bv.isCruise()) {
          let onThis = !!(p.onBoat && this._playerBoatId === bv.id);
          if (p.onBoat && !this._playerBoatId) {
            const d2 = (p.pos.x-bv.pos.x)*(p.pos.x-bv.pos.x) + (p.pos.z-bv.pos.z)*(p.pos.z-bv.pos.z);
            if (d2 < Math.pow(bv.scale()*12, 2)) { this._playerBoatId = bv.id; this.boat = bv; onThis = true; }
          }
          if (onThis) {
            const hl = bv.helmLocal();
            const helm = bv.worldAt(hl.x, hl.z);
            list.push({ pos: M.v3(helm.x, bv.pos.y + hl.y, helm.z), radius: Math.max(2.6, bv.scale()*1.2), type: 'boat-helm', boat: bv, label: '駕駛 ' + bname });
            const sl = bv.sternLocal();
            const stern = bv.worldAt(sl.x, sl.z);
            list.push({ pos: M.v3(stern.x, bv.pos.y + sl.y, stern.z), radius: Math.max(2.8, bv.scale()*1.2), type: 'boat-exit', boat: bv, label: '下船' });
            if (bv.carriedCar) list.push({ pos: M.v3(stern.x, bv.pos.y + sl.y, stern.z), radius: Math.max(3.0, bv.scale()*1.3), type: 'boat-unloadcar', boat: bv, label: '卸下載具' });
            for (const it of bv.cruiseInteractables()) list.push(it);
          } else if (!p.onBoat) {
            list.push({ pos: M.v3(bv.pos.x, bv.pos.y + 0.8, bv.pos.z), radius: Math.max(7.0, bv.scale() * 4.5), type: 'boat-board', boat: bv, label: '登上 ' + bname });
          }
        } else if (!p.onBoat) {
          list.push({ pos: M.v3(bv.pos.x, bv.pos.y + 0.8, bv.pos.z), radius: 3.4, type: 'boat', boat: bv, label: '駕駛 ' + bname });
        }
      }
    }
    if (p.mode === 'car' && this.driveCar) {
      for (const bv of boats) {
        if (!bv || !bv.isCruise || !bv.isCruise()) continue;
        if (bv.tier < 5) continue;
        if (bv.carriedCar) continue;
        const sl = bv.sternLocal ? bv.sternLocal() : { x: 0, y: 0.8, z: -4 };
        const stern = bv.worldAt(sl.x, sl.z);
        const d2 = (this.driveCar.x - stern.x) * (this.driveCar.x - stern.x) + (this.driveCar.z - stern.z) * (this.driveCar.z - stern.z);
        if (d2 < Math.pow(Math.max(5, bv.scale() * 3.2), 2)) {
          list.push({ pos: M.v3(stern.x, bv.pos.y + (sl.y || 0.8), stern.z), radius: Math.max(4.0, bv.scale()*1.5), type: 'boat-loadcar', boat: bv, label: '將車開上 ' + (bv.displayName ? bv.displayName() : '郵輪') });
        }
      }
    }
    if (p.mode !== 'car') {
      for (const b of this.groundBuilds) {
        if (!OS.isCarBuildType(b.type)) continue;
        const cdef = OS.GROUND_MODULES[b.type] || {};
        const cname = b.name || cdef.name || '車輛';
        const maxHp = cdef.hp || 260;
        const hp = Number.isFinite(b.hp) ? b.hp : maxHp;
        const broken = hp <= 0;
        list.push({
          pos: M.v3(b.x, b.y + 0.9, b.z), radius: 3.6, type: 'car', car: b,
          label: broken
            ? (cname + '（已損毀，需維修包） · R 改名')
            : ('駕駛 ' + cname + '（HP ' + Math.floor(hp) + '/' + maxHp + ' · 燃料 ' + Math.max(0, Math.floor(b.fuel || 0)) + '） · R 改名')
        });
      }
    }
    if (this.submarine && p.mode !== 'sub') {
      const s = this.submarine;
      list.push({ pos: M.v3(s.x, s.y + 0.8, s.z), radius: 4.2, type: 'sub', label: '駕駛潛水艇' });
    }
    if (this.plane && p.mode !== 'plane') {
      const pl = this.plane;
      list.push({ pos: M.v3(pl.x, pl.y + 1.0, pl.z), radius: 5.0, type: 'plane', label: '駕駛戰鬥機（燃料 ' + Math.max(0, Math.floor(pl.fuel || 0)) + '%）' });
    }
    if (this.drifter) {
      const d = this.drifter;
      if (!d.rescued) list.push({
        pos: M.v3(d.pos.x, d.pos.y + 0.9, d.pos.z), radius: 8.5, type: 'drifter', drifter: d,
        label: d.kind === 'trader' ? '與漂流商人交易' : '查看求救者'
      });
    }
    // 水中直接撿漂流物
    if (p.inWater) {
      const d = this.debris.nearest(p.pos.x, p.pos.z, 2.0);
      if (d) list.push({ pos: d.pos, radius: 2.4, type: 'debris', debris: d, label: '撈起' + d.type.label });
    }
    // 大陸城市建築入口
    if (!p.inWater && p.mode === 'walk' && !this.cityInterior) {
      for (const isl of OS.World.islands) {
        if (!isl.enterables || !isl.enterables.length) continue;
        if (Math.abs(p.pos.x - isl.x) > isl.radius * 1.4 || Math.abs(p.pos.z - isl.z) > isl.radius * 1.4) continue;
        for (const e of isl.enterables) {
          const d = Math.hypot(p.pos.x - e.x, p.pos.z - e.z);
          if (d < 3.2) list.push({ pos: M.v3(e.x, e.y + 1.0, e.z), radius: 3.4, type: 'cityBuilding', building: e, island: isl, label: '進入 ' + (e.name || '建築') });
        }
      }
    }
    this.interactables = list;

    let best = null, bd = 1e9;
    for (const it of list) {
      const dx = it.pos.x - p.camPos.x, dy = it.pos.y - p.camPos.y, dz = it.pos.z - p.camPos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < it.radius + 1.2 && d < bd) { bd = d; best = it; }
    }
    this.promptTarget = best;
  },

  nearIsland() {
    const p = this.player;
    let best = null, bd = 1e9;
    for (const isl of OS.World.islands) {
      const d = Math.hypot(p.pos.x - isl.x, p.pos.z - isl.z) - isl.radius;
      if (d < 26 && d < bd) { bd = d; best = isl; }
    }
    return best;
  },

  updatePrompt() {
    const talkBtn = document.getElementById('touchTalk');
    const touch = !!(OS.Input && OS.Input.touch.enabled);
    if (talkBtn) talkBtn.classList.toggle('hidden', !(touch && this.promptTarget && this.promptTarget.type === 'drifter'));
    const key = (k) => touch ? '' : '<b>' + k + '</b> ';
    if (this.build) {
      const g = this.build;
      const def = (g.ground ? OS.GROUND_MODULES : OS.MODULES)[g.type];
      const where = g.ground ? '島嶼地面 · 2 m 格線吸附' : '木筏甲板 · 需相鄰底座';
      OS.UI.setPrompt(g.valid
        ? key(touch ? '攻擊' : '左鍵') + '建造 ' + (def ? def.name : g.type) + ' · ' + key(touch ? '換裝備' : 'R') + '旋轉 · ' + key(touch ? '撈鉤' : '右鍵') + '取消 · ' + where
        : '<span class="bad">' + (g.why || '無法建造') + '</span> · ' + key(touch ? '撈鉤' : '右鍵') + '取消');
      return;
    }
    if (this.promptTarget) {
      const t = this.promptTarget;
      const act = touch ? (t.type === 'drifter' ? '對話' : '互動') : 'E';
      OS.UI.setPrompt(key(act) + t.label);
      return;
    }
    // 島嶼提示：讓玩家知道上岸要做什麼
    const isl = this.nearIsland();
    if (isl) {
      OS.UI.setPrompt('島嶼「' + isl.name + '」：上岸找補給箱' + (touch ? '按「互動」' : '按 <b>E</b>') + '搜刮，棕櫚可採纖維與椰子');
      return;
    }
    // 漂流物提示：靠近時說明用途
    if (!this.player.inWater) {
      const deb = this.debris.nearest(this.player.pos.x, this.player.pos.z, 11);
      if (deb) {
        const parts = [];
        for (const k in deb.type.res) parts.push((OS.Catalog && OS.Catalog.grantName ? OS.Catalog.grantName(k) : k) + ' +' + deb.type.res[k]);
        OS.UI.setPrompt('漂流物「' + deb.type.label + '」：靠近撈起可獲得 ' + parts.join('、'));
        return;
      }
    }
    if (this.player.mode === 'ship') {
      OS.UI.setPrompt(key('W/S') + '油門 · ' + key('A/D') + '轉向 · ' + key(touch ? '互動' : 'E') + '放開舵輪');
      return;
    }
    if (this.player.mode === 'drive') {
      OS.UI.setPrompt(key('WASD') + '駕駛船隻 · ' + key(touch ? '互動' : 'E') + '離開駕駛');
      return;
    }
    if (this.player.mode === 'car') {
      const c = this.driveCar;
      const left = Math.max(0, Math.floor(c ? (c.fuel || 0) : 0));
      OS.UI.setPrompt(key('W/S') + '油門 · ' + key('A/D') + '轉向 · ' + key(touch ? '互動' : 'E') + '下車 · 燃料 ' + left
        + (left <= 0 ? ' · <span class="bad">沒油了，只能慢慢滑行</span>' : ''));
      return;
    }
    if (this.player.mode === 'sub') {
      const s = this.submarine;
      const depth = s ? Math.max(0, Math.round(-s.y)) : 0;
      const surface = s ? OS.Waves.height(s.x, s.z) : 0;
      const canRecover = s && s.y >= surface - 0.6;
      OS.UI.setPrompt(key('W/S') + '前進後退 · ' + key('A/D') + '轉向 · ' + key('Space') + '上浮 · ' + key('C') + '下潛 · ' + key(touch ? '互動' : 'E') + '離開' + (canRecover ? ' · ' + key('R') + '回收' : '') + ' · 深度 ' + depth + 'm');
      return;
    }
    if (this.player.mode === 'plane') {
      const pl = this.plane;
      const alt = pl ? Math.max(0, Math.round(pl.y)) : 0;
      const fuel = pl ? Math.max(0, Math.round(pl.fuel || 0)) : 0;
      OS.UI.setPrompt(key('W/S') + '油門 · ' + key('A/D') + '轉向 · ' + key('Space') + '拉升 · ' + key('C') + '俯衝 · ' + key('Shift') + '加速 · ' + key(touch ? '互動' : 'E') + '離開 · 高度 ' + alt + 'm · 燃料 ' + fuel + '%');
      return;
    }
    if (this.fishing.state === 'cast') { OS.UI.setPrompt('<span class="good">拋竿中……</span> · ' + key(touch ? '撈鉤' : '右鍵') + '收線'); return; }
    if (this.fishing.state === 'wait') { OS.UI.setPrompt('等待魚訊…… · ' + key(touch ? '撈鉤' : '右鍵') + '收線'); return; }
    if (this.fishing.state === 'bite') { OS.UI.setPrompt('<span class="good">魚咬鉤了！</span> 按 ' + key(touch ? '攻擊' : '左鍵') + '收線'); return; }
    if (this.fishing.state === 'fight') { OS.UI.setPrompt('按住 ' + key(touch ? '攻擊' : '左鍵') + '收線，張力不要爆表'); return; }
    if (this.player.equip === 'rod') {
      OS.UI.setPrompt(key(touch ? '攻擊' : '左鍵') + '蓄力拋竿／近距離攻擊鯊魚' + (this.player.hasTool('hook') ? ' · ' + key(touch ? '撈鉤' : '右鍵') + '撈漂流物' : '') + ' · ' + (touch ? '用快捷欄或選單' : '<b>滾輪</b> 選格 · <b>V</b> 使用'));
      return;
    }
    if (this.player.hasTool('hook')) { OS.UI.setPrompt(key(touch ? '撈鉤' : '右鍵') + '拋出撈取鉤 · ' + key(touch ? '攻擊' : '左鍵') + '揮擊 · ' + (touch ? '按「使用」' : '<b>V</b> 使用選取物')); return; }
    OS.UI.setPrompt(key(touch ? '攻擊' : '左鍵') + '揮擊 · ' + (touch ? '用快捷欄或選單' : '<b>滾輪</b> 選格 · <b>V</b> 使用選取物'));
  },

  interact() {
    const t = this.promptTarget;
    const p = this.player;
    if (p.mode === 'ship') { this.exitShip(); return; }
    if (p.mode === 'drive') { this.exitBoat(); return; }
    if (p.mode === 'car') { this.exitCar(); return; }
    if (p.mode === 'sub') { this.exitSub(); return; }
    if (p.mode === 'plane') { this.exitPlane(); return; }
    if (!t) return;
    if (t.type === 'shelter') { OS.UI.openShelter(t.shelter); OS.Audio.ui(); return; }
    if (t.type === 'debris') {
      this.debris.collect(t.debris);
      p.addResources(t.debris.type.res);
      if (OS.Progression) OS.Progression.countDebris(this);
      OS.Audio.pickup();
      return;
    }
    if (t.type === 'loot') { this.lootNode(t.loot); return; }
    if (t.type === 'boat') { this.enterBoat(t.boat); return; }
    if (t.type === 'boat-board') { this.boardCruiseBoat(t.boat); return; }
    if (t.type === 'boat-helm') { this.enterBoat(t.boat); return; }
    if (t.type === 'boat-exit') { this.exitCruiseBoat(t.boat); return; }
    if (t.type === 'boat-loadcar') { this.loadCarOntoBoat(t.boat); return; }
    if (t.type === 'boat-unloadcar') { this.unloadCarFromBoat(t.boat); return; }
    if (t.type === 'car') { this.enterCar(t.car); return; }
    if (t.type === 'sub') { this.enterSub(); return; }
    if (t.type === 'drifter') { this.onDrifterInteract(); return; }
    if (t.type === 'repair') { this.repairModule(t.module); return; }
    if (t.type === 'stair') { this.useStair(t.stair, t.boat); return; }
    if (t.type === 'autoFisher') { if (OS.UI && OS.UI.openAutoFisher) OS.UI.openAutoFisher(t.module); OS.Audio.ui(); return; }
    if (t.type === 'device') { this.useDevice(t.module); return; }
    if (t.type === 'wreck') { this.exploreWreck(t.wreck); return; }
    if (t.type === 'property') { this.buyIslandProperty(t.prop); return; }
    if (t.type === 'cityBuilding') { this.enterCityBuilding(t.building, t.island); return; }
  },

  enterCityBuilding(building, island) {
    if (!building) return;
    this.cityInterior = { building, island, name: building.name || '城市建築' };
    if (this.prog && this.prog.counters) this.prog.counters.cityVisits = (this.prog.counters.cityVisits || 0) + 1;
    if (OS.Progression && OS.Progression.updateQuests) OS.Progression.updateQuests(this);
    if (OS.UI && OS.UI.openCityInterior) OS.UI.openCityInterior(this.cityInterior);
    OS.Audio && OS.Audio.ui && OS.Audio.ui();
  },
  exitCityBuilding() {
    this.cityInterior = null;
    if (OS.UI && OS.UI.open === 'cityInterior') OS.UI.closeAll();
  },

  useStair(stair, boat) {
    if (!stair) return;
    const p = this.player;
    if (boat && boat.isCruise && boat.isCruise()) {
      const w = boat.worldAt(stair.x, stair.z);
      const wy = boat.localYToWorld(stair.toY, w.x, w.z);
      p.pos.x = w.x; p.pos.z = w.z; p.pos.y = wy + 0.05;
      p.vel.x = p.vel.y = p.vel.z = 0;
      p.onBoat = true; p.grounded = true;
      this.toast(stair.label, 'info');
      OS.Audio && OS.Audio.thud && OS.Audio.thud();
      return;
    }
    const wx = this.raft.origin.x + stair.x;
    const wz = this.raft.origin.z + stair.z;
    const wy = this.raft.localYToWorld(stair.toY, wx, wz);
    p.pos.x = wx;
    p.pos.z = wz;
    p.pos.y = wy + 0.05;
    p.vel.x = p.vel.y = p.vel.z = 0;
    p.onRaft = true;
    p.grounded = true;
    this.toast(stair.label, 'info');
    OS.Audio && OS.Audio.thud && OS.Audio.thud();
  },

  // 手機版「打撈」一鍵入口：水中直接撿，筏上用撈鉤勾回來
  collectNearby() {
    const p = this.player;
    if (this.build) { this.build = null; return; }
    const t = this.promptTarget;
    if (t && (t.type === 'debris' || t.type === 'loot')) { this.interact(); return; }
    const d = this.debris.nearest(p.pos.x, p.pos.z, 11);
    if (!d) { this.toast('附近沒有可打撈的漂流物。', 'info'); return; }
    const dx = d.pos.x - p.pos.x, dz = d.pos.z - p.pos.z;
    const dist = Math.hypot(dx, dz);
    if (p.inWater && dist < 2.4) {
      this.debris.collect(d);
      p.addResources(d.type.res);
      if (OS.Progression) OS.Progression.countDebris(this);
      OS.Audio.pickup();
      this.toast('打撈成功：' + d.type.label, 'good');
      return;
    }
    if (p.hasTool('hook')) { this.hook.throwHook(); return; }
    this.toast('先靠近漂流物，或合成撈取鉤再打撈。', 'bad');
  },

  lootNode(l) {
    const p = this.player;
    const give = (res) => {
      const mul = this.difficulty.loot, out = {};
      for (const k in res) out[k] = Math.max(1, Math.round(res[k] * mul));
      p.addResources(out);
    };
    l.taken = true;
    OS.Audio.pickup();
    for (let i = 0; i < 18; i++) {
      this.particles.ember(l.pos.x + (Math.random() - 0.5) * 0.8, l.pos.y + 0.4,
        l.pos.z + (Math.random() - 0.5) * 0.8, [0.55, 0.9, 1.0]);
    }
    switch (l.kind) {
      case 'crate': {
        const res = { wood: M.rndi(2, 5), cloth: M.rndi(1, 3), metal: M.rndi(1, 3), plastic: M.rndi(1, 2) };
        give(res);
        if (Math.random() < 0.3) { p.inv.water++; this.toast('找到一瓶乾淨的水。', 'good'); }
        break;
      }
      case 'scrap': give({ metal: M.rndi(3, 6), wood: M.rndi(1, 3) }); break;
      case 'fiber': give({ fiber: M.rndi(4, 8), cloth: M.rndi(1, 2) }); break;
      case 'alloy': give({ alloy: M.rndi(2, 4), electronics: M.rndi(1, 3) }); break;
      case 'blueprint':
        give({ alloy: 3, electronics: 4 });
        this.toast('取得技術資料：你理解了更複雜的機構。', 'good');
        p.sanity = Math.min(100, p.sanity + 6);
        break;
      case 'safe': {
        give({ alloy: M.rndi(4, 7), electronics: M.rndi(2, 4), metal: 4 });
        this.toast('保險箱裡有乾燥的電子零件與合金。', 'good');
        break;
      }
      case 'beacon': {
        this.toast('你啟動了無線電信標。遠處似乎有船回應……', 'good');
        this.beaconOn = true;
        this.tradeTimer = 45;
        p.sanity = Math.min(100, p.sanity + 10);
        break;
      }
    }
  },

  wreckCodexCount() {
    const wc = this.prog && this.prog.wreckCodex ? this.prog.wreckCodex : {};
    let n = 0;
    for (const k in wc) if (wc[k] && wc[k].discovered) n++;
    return n;
  },
  exploreWreck(w) {
    if (!w) return;
    const p = this.player;
    if (!p.inWater && !p.underwater && p.pos.y > w.y + 10) {
      this.toast('需要潛入水中才能探索遺骸。', 'bad');
      return;
    }
    const wc = this.prog.wreckCodex || (this.prog.wreckCodex = {});
    const rec = wc[w.id] || (wc[w.id] = { discovered: false, looted: false, day: this.day });
    const first = !rec.discovered;
    rec.discovered = true;
    if (first) {
      rec.day = this.day;
      this.toast('發現遺骸：' + w.name + '（' + this.wreckCodexCount() + '/' + ((OS.WRECK_DEFS||[]).length) + '）', 'good');
      p.sanity = Math.min(100, p.sanity + 6);
      OS.Audio.pickup();
    }
    if (!rec.looted) {
      rec.looted = true; w.looted = true;
      const reward = w.reward || {};
      for (const k in reward) {
        if (k === 'coins') this.addCoins(reward[k], true);
        else p.inv[k] = (p.inv[k] || 0) + reward[k];
      }
      if (reward.coins) this.toast('搜索完成：獲得 ◈' + reward.coins + ' 與補給。', 'good');
      else this.toast('搜索完成：獲得遺骸補給。', 'good');
      for (let i = 0; i < 16; i++) this.particles.ember(w.x + (Math.random()-0.5)*3, w.y + 2 + Math.random()*2, w.z + (Math.random()-0.5)*3, [0.5,0.85,1.0]);
    } else if (!first) {
      this.toast(w.name + '：已記錄於遺骸圖鑑。', 'info');
    }
    if (OS.UI && OS.UI.renderCodex && OS.UI.open === 'codex') OS.UI.renderCodex();
  },
  buyIslandProperty(pr) {
    if (!pr) return;
    const owned = !!(this.prog.islandProps && this.prog.islandProps[pr.id]) || pr.owned;
    if (owned) {
      const p = this.player;
      if (pr.type === 'villa' || pr.type === 'outpost' || pr.type === 'house') {
        p.health = Math.min(p.maxHealth, p.health + 25);
        p.sanity = Math.min(100, p.sanity + 20);
        p.hunger = Math.min(100, p.hunger + 15);
        p.thirst = Math.min(100, p.thirst + 15);
        this.toast(pr.name + '：休息完成，狀態已恢復。', 'good');
      } else if (pr.type === 'shop') {
        p.inv.bandage = (p.inv.bandage || 0) + 1;
        p.inv.water = (p.inv.water || 0) + 1;
        p.inv.food = (p.inv.food || 0) + 1;
        this.toast(pr.name + '：補給完成，獲得繃帶、水與食物各 1。', 'good');
      } else if (pr.type === 'garage') {
        const car = this.groundBuilds.find(b => b.propertyId === pr.id && OS.isCarBuildType(b.type));
        if (car) { car.fuel = Math.max(car.fuel || 0, 30); car.hp = Math.max(car.hp || 0, 260); this.toast(pr.name + '：越野車已整備，加滿燃料。', 'good'); }
        else { this.spawnPropertyBuilds(pr, { quiet: true }); this.toast(pr.name + '：已重新配置車庫設施。', 'good'); }
      } else if (pr.type === 'dock') {
        const b = this.boat || (this.boats && this.boats[0]);
        if (b) { b.hp = b.maxHp ? b.maxHp() : (b.hp || 100); this.toast(pr.name + '：碼頭已整備附近船隻。', 'good'); }
        else this.toast(pr.name + '：私人碼頭可作為出海據點。', 'info');
      } else {
        this.toast(pr.name + ' 已是你的地產。', 'info');
      }
      OS.Audio.ui();
      return;
    }
    if ((this.prog.coins || 0) < pr.price) { this.toast('金幣不足，需要 ◈' + pr.price, 'bad'); return; }
    this.prog.coins -= pr.price;
    this.prog.islandProps = this.prog.islandProps || {};
    this.prog.islandProps[pr.id] = true;
    pr.owned = true;
    this.spawnPropertyBuilds(pr, { quiet: true });
    this.toast('已購買 ' + pr.name + ' · −◈' + pr.price, 'good');
    OS.Audio.pickup();
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
  },

  spawnPropertyBuilds(pr, opts) {
    if (!pr) return;
    const CELL = OS.CELL || 2;
    const type = pr.type === 'villa' ? 'islandVilla'
      : pr.type === 'garage' ? 'islandGarage'
      : pr.type === 'dock' ? 'islandDock'
      : pr.type === 'outpost' ? 'islandOutpost'
      : pr.type === 'house' ? 'islandHouse'
      : pr.type === 'shop' ? 'islandShop'
      : 'landHouse';
    const def = OS.GROUND_MODULES[type];
    if (!def) return;
    if (this.groundBuilds.some(b => b.propertyId === pr.id)) return;
    let x = pr.x, z = pr.z, y = pr.y;
    if (def.sea) {
      const isl = (OS.World.islands || []).find(i => i.index === pr.island);
      if (isl) {
        const ang = Math.atan2(pr.z - isl.z, pr.x - isl.x);
        x = pr.x + Math.cos(ang) * 6;
        z = pr.z + Math.sin(ang) * 6;
      }
      y = OS.Waves.height(x, z) + 0.42;
    } else {
      y = this.groundSurfaceAt(x, z);
      if (!isFinite(y) || y < 0.25) y = OS.World.heightAt(x, z);
    }
    const gx = Math.round(x / CELL), gz = Math.round(z / CELL);
    x = gx * CELL; z = gz * CELL;
    const inst = { type, gx, gz, x, y: isFinite(y) ? y : (pr.y || 1), z, yaw: pr.yaw || 0, hp: def.hp || 200, propertyId: pr.id, propertyType: pr.type };
    this.groundBuilds.push(inst);
    if (pr.type === 'garage') {
      const carX = x + 3.2, carZ = z + 1.2;
      const cy = this.groundSurfaceAt(carX, carZ);
      const car = {
        type: 'groundCar', gx: Math.round(carX / CELL), gz: Math.round(carZ / CELL),
        x: carX, y: isFinite(cy) && cy > 0.25 ? cy : inst.y, z: carZ, yaw: inst.yaw || 0,
        hp: 260, fuel: 30, speed: 0, propertyId: pr.id,
        bodyColor: [[0.24,0.46,0.52],[0.58,0.24,0.20],[0.34,0.50,0.28],[0.68,0.58,0.26]][(pr.island||0)%4]
      };
      this.groundBuilds.push(car);
    }
    if (!opts || !opts.quiet) this.toast(pr.name + ' 建設完成。', 'good');
  },

  ensureOwnedProperties() {
    const props = (OS.World && OS.World.properties) ? OS.World.properties : [];
    const owned = this.prog.islandProps || {};
    for (const pr of props) {
      if (owned[pr.id] || pr.owned) {
        pr.owned = true;
        this.spawnPropertyBuilds(pr, { quiet: true });
      }
    }
  },

  useDevice(inst) {
    const p = this.player, st = this.raft.stores;
    switch (inst.type) {
      case 'purifier':
      case 'rain':
      case 'waterTank':
      case 'desalFilter': {
        if (st.water >= 1) {
          const n = Math.floor(st.water);
          st.water -= n;
          p.inv.water = (p.inv.water || 0) + n;
          this.toast('裝了 ' + n + ' 瓶飲用水。', 'good');
          OS.Audio.pickup();
        } else {
          this.toast('還沒有儲水。等晴天（蒸餾器）、雨天（收集器）或過濾器運轉。', 'bad');
        }
        break;
      }
      case 'oilRig': {
        if (st.fuel >= 1) {
          const n = Math.floor(st.fuel);
          st.fuel -= n;
          p.inv.fuel = (p.inv.fuel || 0) + n;
          this.toast('從鑽油井提取了 ' + n + ' 桶燃料。', 'good');
          OS.Audio.pickup();
        } else {
          this.toast('原油槽還是空的，等鑽油井提煉。', 'bad');
        }
        break;
      }
      case 'grill': {
        if ((p.inv.fishRaw || 0) > 0) {
          const n = Math.min(3, p.inv.fishRaw);
          p.inv.fishRaw -= n;
          p.inv.food = (p.inv.food || 0) + n;
          this.toast('烤熟了 ' + n + ' 份魚肉。', 'good');
          OS.Audio.pickup();
          for (let i = 0; i < 6; i++) this.particles.ember(this.raft.center.x, this.raft.y + 1, this.raft.center.z);
        } else this.toast('沒有生魚可以烤。', 'bad');
        break;
      }
      case 'workbench': OS.UI.openCraft(); break;
      case 'bed': this.sleep(); break;
      case 'helm': this.enterShip(); break;
      case 'farm': {
        if ((p.inv.crop || 0) < 1) this.toast('農場還在生長。', 'bad');
        else this.toast('農場運作中，會定期自動收成。', 'info');
        break;
      }
      case 'storage': this.toast('儲物箱：隨身容量 +45 kg。', 'info'); break;
      case 'lamp': this.toast(st.power > 1 ? '燈亮著。' : '沒有電力。建造太陽能板或風力發電機。', st.power > 1 ? 'good' : 'bad'); break;
      case 'sharkCage': this.toast('防鯊籠覆蓋率 ' + Math.round(this.raft.defense * 100) + '%。', 'info'); break;
      case 'solar': this.toast('太陽能板：目前電力 ' + Math.round(st.power) + '。', 'info'); break;
      case 'wind': this.toast('風力發電機：目前電力 ' + Math.round(st.power) + '。', 'info'); break;
      case 'motor': this.toast('舷外機：燃料 ' + Math.round(st.fuel || 0) + '。投燃料可加速。', 'info'); break;
      case 'sail': this.toast('帆具讓庇護所隨風漂移。', 'info'); break;
      default: this.toast(OS.MODULES[inst.type].name + '運作中。', 'info');
    }
  },

  repairModule(inst) {
    if ((this.player.inv.wood || 0) < 1) { this.toast('需要 1 木材修理。', 'bad'); return; }
    this.player.inv.wood--;
    const wasHole = !!inst.destroyed;
    // 單次補上 60% 耐久，底座一次木材就能補回破洞並恢復浮力
    const amount = Math.max(45, Math.round((inst.maxHp || 60) * 0.6));
    if (inst.layer === 'foundation' && this.raft.repairFoundation) this.raft.repairFoundation(inst, amount);
    else {
      inst.hp = Math.min(inst.maxHp, inst.hp + amount);
      this.raft.dirty = true;
    }
    this.toast(wasHole
      ? '破洞已補好，浮力恢復（' + Math.ceil(inst.hp) + '/' + inst.maxHp + '）'
      : '修理完成（' + Math.ceil(inst.hp) + '/' + inst.maxHp + '）', 'good');
    OS.Audio.thud();
  },

  // 手機「修復船底」一鍵修復：找附近受損最嚴重的木筏模組
  repairNearest() {
    if (this.dungeon && this.dungeon.active) { this.toast('副本中無法修理木筏。', 'bad'); return; }
    if (!this.raft || !this.raft.allInstances) return;
    const p = this.player;
    if ((p.inv.wood || 0) < 1) { this.toast('需要 1 木材修理。', 'bad'); return; }
    let best = null, bestScore = -Infinity;
    for (const inst of this.raft.allInstances()) {
      if (!inst.maxHp || inst.hp >= inst.maxHp - 0.5) continue;
      const w = this.raft.worldPos(inst.gx, inst.gz, 0);
      const dist = M.dist(p.pos.x, p.pos.z, w.x, w.z);
      if (dist > 14) continue;
      // 優先修受損比例最高的，其次選較近的
      const score = (1 - inst.hp / inst.maxHp) * 10 - dist * 0.1;
      if (score > bestScore) { bestScore = score; best = inst; }
    }
    if (!best) { this.toast('附近沒有受損的船體模組。', 'info'); return; }
    this.repairModule(best);
  },

  sleep() {
    if (OS.Weather.night < 0.35) { this.toast('現在還不適合睡覺。', 'bad'); return; }
    if (this.raft.shelter < 0.15) { this.toast('沒有遮蔽，睡著會失溫。先建牆與頂棚。', 'bad'); return; }
    const p = this.player;
    p.sanity = Math.min(100, p.sanity + 32);
    p.stamina = 100;
    p.health = Math.min(p.maxHealth, p.health + 12);
    this.dayTime = 0.27;
    this.day++;
    this.stats.days = this.day;
    this.toast('你在潮聲中醒來。精神與體力恢復了。', 'good');
    this.fade = 0.8;
    this.blood = Math.max(0, this.blood - 1);
  },

  /* ----------------------------------------------------------- 金幣與升級 */
  catStats() {
    if (!this._catCache) {
      this._catCache = OS.Catalog ? OS.Catalog.stats(this) : { _owned: 0, _total: 0, _pct: 0, _prestige: 0 };
    }
    return this._catCache;
  },
  applyCatalogStats() {
    const p = this.player;
    if (!p) return;
    const cs = this.catStats();
    p.maxOxygen = (p.hasTool && p.hasTool('diveGear') ? 170 : 100) + (cs.maxOxygen || 0);
    if (p.health > p.maxHealth) p.health = p.maxHealth;
  },
  invalidateCatalog() {
    this._catCache = null;
    this.applyCatalogStats();
    if (this.raft) this.raft.dirty = true;
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
  },
  takeBait() {
    const C = OS.Catalog, st = this.prog && this.prog.catalog;
    if (!C || !st || !st.activeBait) return null;
    const item = C.byId[st.activeBait];
    const left = st.bait[st.activeBait] || 0;
    if (!item || left <= 0) { st.activeBait = null; return null; }
    st.bait[st.activeBait] = left - 1;
    if (st.bait[st.activeBait] <= 0) st.activeBait = null;
    const b = { name: item.name, bite: 0, rare: 0, tension: 0, slack: 0, usesLeft: Math.max(0, left - 1) };
    if (item.effect) {
      const k = item.effect.key;
      if (k === 'baitBite') b.bite = item.effect.value;
      else if (k === 'baitRare') b.rare = item.effect.value;
      else if (k === 'baitTension') b.tension = item.effect.value;
      else if (k === 'baitSlack') b.slack = item.effect.value;
    }
    return b;
  },
  buyCatalogItem(item) {
    const C = OS.Catalog, P = OS.Progression, st = this.prog && this.prog.catalog;
    if (!C || !item || !st) return false;
    if (item.permanent && st.owned[item.id]) { this.toast('你已經擁有這件收藏。', 'info'); return false; }
    const price = C.price(this, item);
    if (this.prog.coins < price) { this.toast('金幣不足。', 'bad'); return false; }
    this.prog.coins -= price;
    if (item.permanent) {
      st.owned[item.id] = 1;
      this.prog.counters.catalogOwned = Object.keys(st.owned).length;
      if (item.id === 'smartphone') this.player.inv.smartphone = 1;
      if (item.id === 'fighterJet') { this.player.inv.fighterJet = 1; if (this.spawnPlane) this.spawnPlane({ quiet: false }); }
    } else if (item.consumable) {
      st.bait[item.id] = (st.bait[item.id] || 0) + item.uses;
      if (!st.activeBait) st.activeBait = item.id;
    } else if (item.placeType) {
      // 商城邏輯：購買只增加一張放置額度，實際放幾台由建造時扣額度決定
      st.stock[item.id] = (st.stock[item.id] || 0) + 1;
    } else if (item.effect && item.effect.key === 'createSeaLand') {
      if (!this.createSeaLand()) {
        this.prog.coins += price;
        this.toast('附近沒有足夠海面，款項已退回。', 'bad');
        return false;
      }
    } else if (item.instant) {
      this.applyCatalogInstant(item);
    }
    this.toast('購買「' + item.name + '」 · −◈ ' + price, 'good');
    OS.Audio.pickup();
    this.invalidateCatalog();
    P.updateQuests(this);
    return true;
  },
  applyCatalogInstant(item) {
    const p = this.player;
    if (!item) return;
    if (item.grant) {
      p.inv[item.grant] = (p.inv[item.grant] || 0) + item.grantQty;
      return;
    }
    const e = item.effect;
    if (!e) return;
    if (e.key === 'placeGround' || e.key === 'createSeaLand') return;
    const v = e.value || 0;
    if (e.key === 'heal') p.health = Math.min(p.maxHealth, p.health + v);
    else if (e.key === 'thirst') p.thirst = Math.min(100, p.thirst + v);
    else if (e.key === 'hunger') p.hunger = Math.min(100, p.hunger + v);
    else if (e.key === 'stamina') p.stamina = Math.min(100, p.stamina + v);
    else if (e.key === 'sanity') p.sanity = Math.min(100, p.sanity + v);
    else if (e.key === 'oxygen') {
      p.maxOxygen = Math.max(p.maxOxygen, (p.hasTool('diveGear') ? 170 : 100));
      p.oxygen = Math.min(p.maxOxygen, p.oxygen + v);
    }
  },
  recordCatch(species, weight) {
    if (!species || !species.id || !this.prog) return;
    const codex = this.prog.codex;
    const rec = codex[species.id];
    const isNew = !rec || !rec.n;
    if (!rec) codex[species.id] = { n: 0, best: 0, first: this.day };
    const r = codex[species.id];
    r.n++;
    const newBest = weight > r.best;
    if (newBest) r.best = weight;
    const total = OS.FISH_TABLE ? OS.FISH_TABLE.length : 36;
    const count = OS.Progression.codexCount(this);
    this.prog.counters.codexFound = count;
    if (isNew) {
      const reward = 25 + (species.rare ? 120 : 0);
      this.addCoins(reward, true);
      this.toast('圖鑑新增：' + species.name + '（' + count + '/' + total + '） · +◈ ' + reward, 'good');
      if (count === 10 || count === 20 || count === 30 || count === total) {
        const bonus = count === total ? 8000 : count * 120;
        this.addCoins(bonus, true);
        this.toast('圖鑑里程碑 ' + count + ' 種 · 額外 +◈ ' + bonus, 'good');
        if (OS.Audio && OS.Audio.pickup) OS.Audio.pickup();
      }
    } else if (newBest) {
      this.toast('圖鑑紀錄更新：' + species.name + ' ' + weight.toFixed(1) + 'kg', 'info');
    }
    OS.Progression.updateQuests(this);
  },

  addCoins(n, quiet) {
    const ch = OS.Cheats;
    const amt = Math.max(0, Math.round((n || 0) * ((ch && ch.coinMul()) || 1)));
    if (!amt && !(ch && ch.lockCoins())) return 0;
    this.prog.coins += amt;
    this.prog.totalEarned = (this.prog.totalEarned || 0) + amt;
    if (!quiet) {
      this.toast('+◈ ' + amt + ' 金幣', 'good');
      if (OS.Audio && OS.Audio.pickup) OS.Audio.pickup();
    }
    if (ch && ch.lockCoins()) this.prog.coins = ch.coinValue();
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return amt;
  },

  sellItem(item, n) {
    const P = OS.Progression;
    const have = this.player.inv[item] || 0;
    const qty = Math.max(0, Math.min(Math.round(n || 0), have));
    if (!qty) return false;
    const price = P.sellPrice(this, item) * qty;
    this.player.inv[item] = have - qty;
    this.addCoins(price, true);
    P.countSold(this, item, qty);
    this.toast('賣出 ' + (OS.ITEM_NAME[item] || item) + ' ×' + qty + ' · +◈ ' + price, 'good');
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },

  buyItem(entry) {
    const P = OS.Progression;
    if (!entry) return false;
    const price = P.buyPrice(this, entry);
    if (this.prog.coins < price) { this.toast('金幣不足。', 'bad'); return false; }
    this.prog.coins -= price;
    this.player.inv[entry.id] = (this.player.inv[entry.id] || 0) + (entry.qty || 1);
    this.toast('購買 ' + entry.name + ' · −◈ ' + price, 'good');
    OS.Audio.pickup();
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },

  upgradeRod() {
    const P = OS.Progression;
    const nx = P.nextRod(this.prog.rodTier);
    if (!nx) { this.toast('釣竿已達最高階。', 'info'); return false; }
    if (!P.canPay(this, nx.cost)) { this.toast('金幣或材料不足。', 'bad'); return false; }
    P.pay(this, nx.cost);
    this.prog.rodTier = nx.lv;
    this.prog.counters.upgrades = (this.prog.counters.upgrades || 0) + 1;
    this.toast('釣竿升級：Lv.' + nx.lv + ' ' + nx.name, 'good');
    OS.Audio.thud();
    P.updateQuests(this);
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },

  upgradeKnife() {
    const P = OS.Progression;
    const nx = P.nextKnife(this.prog.knifeTier);
    if (!nx) { this.toast('小刀已達最高階。', 'info'); return false; }
    if (!P.canPay(this, nx.cost)) { this.toast('金幣或材料不足。', 'bad'); return false; }
    P.pay(this, nx.cost);
    this.prog.knifeTier = nx.lv;
    this.prog.counters.upgrades = (this.prog.counters.upgrades || 0) + 1;
    this.toast('小刀升級：Lv.' + nx.lv + ' ' + nx.name + '（傷害 ' + nx.dmg + '）', 'good');
    OS.Audio.thud();
    P.updateQuests(this);
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },

  upgradeRaft() {
    const P = OS.Progression;
    const nx = P.nextRaft(this.prog.raftLevel);
    if (!nx) { this.toast('木筏已達最終型態。', 'info'); return false; }
    if (!P.canPay(this, nx.cost)) { this.toast('金幣或材料不足。', 'bad'); return false; }
    if (this.player.mode === 'ship') { this.player.mode = 'walk'; this.raft.helm = false; document.body.classList.remove('ship-mode'); }
    P.pay(this, nx.cost);
    this.prog.raftLevel = nx.lv;
    this.prog.counters.upgrades = (this.prog.counters.upgrades || 0) + 1;
    this.raft.setLevel(nx.lv, OS.Renderer.gl);
    const c = this.raft.center;
    for (let i = 0; i < 24; i++) this.particles.splash(c.x + M.rnd(-5, 5), this.raft.y, c.z + M.rnd(-5, 5), 3, [0.85, 0.93, 1], 1);
    this.toast('木筏升級：Lv.' + nx.lv + ' ' + nx.name + '（' + nx.cells + ' 格甲板）', 'good');
    OS.Audio.thud();
    P.updateQuests(this);
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },

  upgradeBoat(boatId) {
    const P = OS.Progression;
    if (!this.boats) this.boats = [];
    const b = boatId ? this.boats.find(x => x && x.id === boatId) : this.boat;
    if (!b) {
      // no boat - buy first lv1
      const first = P.boatStats(1);
      if (!first || !P.canPay(this, first.cost)) { this.toast('金幣或材料不足。', 'bad'); return false; }
      P.pay(this, first.cost);
      this.prog.boatTier = Math.max(1, this.prog.boatTier || 0);
      this.spawnBoat(1);
      this.toast('已打造小木船。', 'good');
      P.updateQuests(this);
      if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
      return true;
    }
    const cur = b.tier || 1;
    const nx = P.nextBoat(cur);
    if (!nx) { this.toast(b.displayName() + ' 已達最高階。', 'info'); return false; }
    if (!P.canPay(this, nx.cost)) { this.toast('金幣或材料不足。', 'bad'); return false; }
    if (this.player.mode === 'drive' && this.boat === b) this.exitBoat();
    P.pay(this, nx.cost);
    b.tier = nx.tier;
    b.hp = b.maxHp();
    if (b.isCruise()) b.rebuildCruise(OS.Renderer.gl);
    else { b.cruiseMesh = null; b.interiorFloors = []; b.interiorStairs = []; b.interiorColliders = []; }
    if (nx.tier > (this.prog.boatTier || 0)) this.prog.boatTier = nx.tier;
    this.prog.counters.upgrades = (this.prog.counters.upgrades || 0) + 1;
    const c = b.pos;
    for (let i = 0; i < 20; i++) this.particles.splash(c.x + M.rnd(-3, 3), OS.Waves.height(c.x, c.z), c.z + M.rnd(-3, 3), 3, [0.85, 0.93, 1], 1);
    this.toast(b.displayName() + ' 升級：Lv.' + nx.tier + ' ' + nx.name, 'good');
    OS.Audio.thud();
    P.updateQuests(this);
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },
  buyExtraBoat(tier) {
    const P = OS.Progression;
    if (!this.boats) this.boats = [];
    const t = M.clamp(Math.round(tier || 1), 1, Math.max(1, this.prog.boatTier || 1));
    const spec = P.boatStats(t);
    if (!spec) { this.toast('無法購買此船隻。', 'bad'); return false; }
    // Lv.1 boats can be bought unlimitedly (generous cap to prevent abuse/memory issues)
    const max = t === 1 ? 60 : 12;
    const countTier = this.boats.filter(b => b && b.tier === t).length;
    if (countTier >= max) { this.toast('此階船隻數量已達上限（' + max + ' 艘）。', 'bad'); return false; }
    const cost = {};
    for (const k in (spec.cost || {})) cost[k] = Math.max(1, Math.round(spec.cost[k] * (t === 1 ? 1 : 0.6)));
    if (!P.canPay(this, cost)) { this.toast('金幣或材料不足，無法購買船隻。', 'bad'); return false; }
    P.pay(this, cost);
    const b = this.spawnBoat(t);
    if (b && t === 1 && !b.name) b.name = '小木船-' + (this.boats.filter(x => x.tier === 1).length);
    this.toast('已購買船隻：' + (b ? b.displayName() : spec.name), 'good');
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },
  sellBoat(id) {
    if (!this.boats) this.boats = [];
    const idx = this.boats.findIndex(b => b && b.id === id);
    if (idx < 0) { this.toast('找不到這艘船。', 'bad'); return false; }
    if (this.boats.length <= 1) { this.toast('至少要保留一艘船。', 'bad'); return false; }
    const b = this.boats[idx];
    if (this.player.mode === 'drive' && this.boat === b) this.exitBoat();
    if (this.player.onBoat && this._playerBoatId === b.id) this.exitCruiseBoat(b);
    const spec = b.spec();
    const refund = {};
    for (const k in (spec.cost || {})) refund[k] = Math.max(1, Math.floor(spec.cost[k] * 0.45));
    for (const k in refund) {
      if (k === 'coins') this.addCoins(refund[k], true);
      else this.player.inv[k] = (this.player.inv[k] || 0) + refund[k];
    }
    this.boats.splice(idx, 1);
    if (this.boat === b) this.boat = this.boats[0] || null;
    this.toast('已賣出 ' + b.displayName() + '，回收部分材料。', 'info');
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },
  renameBoat(id, name) {
    if (!this.boats) return false;
    const b = this.boats.find(x => x && x.id === id);
    if (!b) return false;
    const n = String(name || '').trim().slice(0, 24);
    if (!n) { this.toast('名稱不能空白。', 'bad'); return false; }
    b.name = n;
    this.toast('船隻已命名為「' + n + '」。', 'good');
    return true;
  },

  collectAutoFisher(inst) {
    if (!inst || inst.type !== 'autoFisher' || this.raft.allInstances().indexOf(inst) < 0) return false;
    const fish = Math.max(0, Math.floor(inst.afFish || 0));
    const coins = Math.max(0, Math.floor(inst.afCoins || 0));
    if (fish <= 0 && coins <= 0) { this.toast('目前沒有可領取的漁獲。', 'bad'); return false; }
    if (fish > 0) this.player.inv.fishRaw = (this.player.inv.fishRaw || 0) + fish;
    if (coins > 0) this.addCoins(coins, true);
    inst.afFish = 0;
    inst.afCoins = 0;
    this.toast('領取自動釣魚機漁獲：魚 +' + fish + '、金幣 +◈ ' + coins, 'good');
    OS.Audio.pickup();
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },
  upgradeAutoFisher(inst) {
    if (!inst || inst.type !== 'autoFisher' || this.raft.allInstances().indexOf(inst) < 0) return false;
    const lv = M.clamp(inst.afLevel || 1, 1, 6);
    const nx = (OS.AUTO_FISHER_LEVELS || [])[lv + 1];
    if (!nx) { this.toast('這台釣魚機已達最高等級。', 'info'); return false; }
    const P = OS.Progression;
    if (!P.canPay(this, nx.cost)) { this.toast('金幣或材料不足。', 'bad'); return false; }
    P.pay(this, nx.cost);
    inst.afLevel = nx.lv;
    this.toast('釣魚機升級至 Lv.' + nx.lv + ' ' + nx.name, 'good');
    OS.Audio.thud();
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },

  casinoPlay(bet) {
    const b = Math.max(10000, Math.floor(Number(bet) || 0));
    if ((this.prog.coins || 0) < b) { this.toast('金幣不足，最低下注 ◈ 10,000。', 'bad'); return null; }
    this.prog.coins -= b;
    const mult = b / 10000;
    const scale = (base) => Math.max(0, Math.floor(base * mult));
    const roll = Math.random();
    let prize = { type: 'coins', amount: 0, label: '銘謝惠顧', tier: 'lose' };
    // Probabilities: big jackpot very low, mid amounts higher; rewards scale with bet.
    if (roll < 0.002) { const a = scale(1000000); prize = { type: 'coins', amount: a, label: '傳奇大獎 ◈ ' + a.toLocaleString(), tier: 'jackpot' }; }
    else if (roll < 0.010) { const a = scale(200000); prize = { type: 'coins', amount: a, label: '超級大獎 ◈ ' + a.toLocaleString(), tier: 'epic' }; }
    else if (roll < 0.035) { const a = scale(50000); prize = { type: 'coins', amount: a, label: '大獎 ◈ ' + a.toLocaleString(), tier: 'rare' }; }
    else if (roll < 0.085) { const a = scale(25000); prize = { type: 'coins', amount: a, label: '中獎 ◈ ' + a.toLocaleString(), tier: 'rare' }; }
    else if (roll < 0.185) { const a = scale(15000); prize = { type: 'coins', amount: a, label: '中獎 ◈ ' + a.toLocaleString(), tier: 'good' }; }
    else if (roll < 0.335) { const a = scale(12000); prize = { type: 'coins', amount: a, label: '小獎 ◈ ' + a.toLocaleString(), tier: 'good' }; }
    else if (roll < 0.485) { const a = scale(10000); prize = { type: 'coins', amount: a, label: '回本 ◈ ' + a.toLocaleString(), tier: 'ok' }; }
    else if (roll < 0.585) { const a = scale(5000); prize = { type: 'coins', amount: a, label: '安慰獎 ◈ ' + a.toLocaleString(), tier: 'ok' }; }
    else if (roll < 0.685) {
      // item prize
      const item = this._randomCasinoItem();
      if (item) {
        const qty = Math.max(1, Math.floor(1 + mult * 0.15));
        prize = { type: 'item', itemId: item.id, amount: qty, label: '物品獎：' + (item.name || item.id) + (qty > 1 ? ' x' + qty : ''), tier: 'good' };
      } else { const a = scale(8000); prize = { type: 'coins', amount: a, label: '小獎 ◈ ' + a.toLocaleString(), tier: 'ok' }; }
    } else if (roll < 0.785) { const a = scale(2000); prize = { type: 'coins', amount: a, label: '安慰獎 ◈ ' + a.toLocaleString(), tier: 'ok' }; }
    else prize = { type: 'coins', amount: 0, label: '銘謝惠顧', tier: 'lose' };

    if (prize.type === 'coins' && prize.amount > 0) this.addCoins(prize.amount, true);
    if (prize.type === 'item' && prize.itemId) {
      this.player.inv[prize.itemId] = (this.player.inv[prize.itemId] || 0) + (prize.amount || 1);
      if (OS.UI && OS.UI.toast) this.toast('獲得物品：' + prize.label, 'good');
    }
    if (prize.type === 'coins') {
      if (prize.amount >= b) this.toast('賭場開獎：' + prize.label, 'good');
      else if (prize.amount > 0) this.toast('賭場開獎：' + prize.label, 'info');
      else this.toast('賭場開獎：' + prize.label, 'bad');
    }
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    prize.bet = b;
    return prize;
  },
  _randomCasinoItem() {
    const C = OS.Catalog;
    const items = (C && C.items) ? C.items : [];
    if (items.length) return items[Math.floor(Math.random() * items.length)];
    const fallback = ['wood','plastic','metal','cloth','fiber','electronics','alloy','pearl','food','water','repairKit','bandage'];
    const id = fallback[Math.floor(Math.random() * fallback.length)];
    return { id, name: OS.ITEM_NAME && OS.ITEM_NAME[id] || id };
  },

  buyShelter() {
    const P = OS.Progression;
    if (this.shelters.length >= P.MAX_SHELTERS) { this.toast('已達庇護所數量上限。', 'bad'); return false; }
    const t1 = P.SHELTER[1];
    if (!P.canPay(this, t1.cost)) { this.toast('金幣或材料不足。', 'bad'); return false; }
    // 選一個與既有庇護所角度差距最大的方位
    let bestAngle = -Math.PI / 2, bestGap = -1;
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI / 2 + i / 16 * Math.PI * 2;
      let gap = Math.PI * 2;
      for (const s of this.shelters) gap = Math.min(gap, Math.abs(M.wrapAngle(a - s.angle)));
      if (gap > bestGap) { bestGap = gap; bestAngle = a; }
    }
    P.pay(this, t1.cost);
    const s = new OS.Shelter(this, 1, bestAngle);
    this.shelters.push(s);
    this.prog.counters.sheltersBuilt = (this.prog.counters.sheltersBuilt || 0) + 1;
    this.prog.counters.upgrades = (this.prog.counters.upgrades || 0) + 1;
    this.particles.splash(s.pos.x, s.y, s.pos.z, 22, [0.8, 0.95, 1], 1.4);
    this.toast('海上庇護所完成：' + s.stats.name + '。木橋已連接木筏。', 'good');
    OS.Audio.thud();
    P.updateQuests(this);
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },

  upgradeShelter(s) {
    const P = OS.Progression;
    if (!s) return false;
    const nx = s.next;
    if (!nx) { this.toast('這座庇護所已達最高階。', 'info'); return false; }
    if (!P.canPay(this, nx.cost)) { this.toast('金幣或材料不足。', 'bad'); return false; }
    P.pay(this, nx.cost);
    s.tier = nx.tier;
    s.name = nx.name;
    this.prog.counters.upgrades = (this.prog.counters.upgrades || 0) + 1;
    for (let i = 0; i < 16; i++) this.particles.ember(s.pos.x + M.rnd(-3, 3), s.y + M.rnd(0.5, 4), s.pos.z + M.rnd(-3, 3));
    this.toast('庇護所升級：Lv.' + nx.tier + ' ' + nx.name, 'good');
    OS.Audio.thud();
    P.updateQuests(this);
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
    return true;
  },

  sleepAt(s) {
    if (!s) return;
    const p = this.player;
    if (OS.Weather.night < 0.3) { this.toast('天色還亮，等晚上再睡。', 'bad'); return; }
    const bonus = s.tier * 4;
    p.sanity = Math.min(100, p.sanity + 30 + bonus);
    p.stamina = 100;
    p.health = Math.min(p.maxHealth, p.health + 10 + bonus);
    p.temperature = M.lerp(p.temperature, 37, 0.8);
    this.dayTime = 0.27;
    this.day++;
    this.stats.days = this.day;
    this.prog.counters.sleptShelter = (this.prog.counters.sleptShelter || 0) + 1;
    this.fade = 0.8;
    this.blood = Math.max(0, this.blood - 1);
    this.toast('在「' + s.stats.name + '」的床上醒來。DAY ' + this.day + '。', 'good');
    OS.Progression.updateQuests(this);
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
  },

  /* --------------------------------------------------------------- 掌舵 */
  enterShip() {
    const helm = this.raft.moduleAt('helm');
    if (!helm) { this.toast('需要先在木筏上建造舵輪。', 'bad'); return; }
    const p = this.player;
    p.mode = 'ship';
    this.raft.helm = true;
    const hp = this.raft.worldPos(helm.gx, helm.gz);
    p.pos.x = hp.x; p.pos.z = hp.z;
    p.pos.y = this.raft.surfaceAt(hp.x, hp.z);
    p.vel.y = 0;
    document.body.classList.add('ship-mode');
    this.toast('你握住舵輪。W/S 油門 · A/D 轉向 · E 放開', 'good');
    OS.Audio.thud();
  },

  exitShip() {
    const p = this.player;
    p.mode = 'walk';
    this.raft.helm = false;
    this.raft.throttle = 0;
    p.vel.y = 0;
    document.body.classList.remove('ship-mode');
    this.toast('你放開舵輪。', 'info');
  },

  /* --------------------------------------------------------------- 建造 */
  canAfford(cost) {
    if (OS.Cheats && (OS.Cheats.on('cheatCreative') || OS.Cheats.on('cheatFreeBuild'))) return true;
    for (const k in cost) {
      if (k === 'coins') {
        if ((this.prog.coins || 0) < cost[k]) return false;
      } else if ((this.player.inv[k] || 0) < cost[k]) return false;
    }
    return true;
  },
  pay(cost) {
    if (OS.Cheats && (OS.Cheats.on('cheatCreative') || OS.Cheats.on('cheatFreeBuild'))) return;
    for (const k in cost) {
      if (k === 'coins') {
        this.prog.coins = Math.max(0, (this.prog.coins || 0) - cost[k]);
        if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy(this);
      } else this.player.inv[k] = Math.max(0, (this.player.inv[k] || 0) - cost[k]);
    }
  },
  nearWorkbench() {
    for (const c of this.raft.cells.values()) {
      if (c.device && c.device.type === 'workbench') {
        const w = this.raft.worldPos(c.gx, c.gz, 0);
        if (M.dist(w.x, w.z, this.player.pos.x, this.player.pos.z) < 7) return true;
      }
    }
    return false;
  },

  beginBuild(type) {
    const ground = !!(OS.GROUND_MODULES && OS.GROUND_MODULES[type]);
    if (ground && !OS.canPlaceGround(this, type)) {
      this.toast(OS.placeBlockReason(this, type) + '。', 'bad');
      return false;
    }
    this.build = { type, yaw: 0, x: 0, z: 0, y: 0, valid: false, why: '', ground };
    this.fishing.reset();
    return true;
  },

  /* ------------------------------------------------------------- 工具輸入 */
  // 把滑鼠左／右鍵接到釣竿、撈取鉤與近戰武器。放在 update() 中，
  // 避免只定義了 startCharge / throwHook 卻沒有任何地方呼叫。
  handleToolInput() {
    const inp = OS.Input, m = inp.mouse, p = this.player, f = this.fishing;

    // 面板開啟時吃掉點擊，避免關閉面板的那一下誤觸發拋竿
    if (OS.UI.open) { m.leftPressed = m.rightPressed = false; return; }
    if (this.build || p.dead) return;
    if (p.mode === 'drive' || p.mode === 'ship') return;

    // 右鍵：釣線進行中 → 收竿；否則拋出撈取鉤（需先合成）
    if (m.rightPressed) {
      if (f.state !== 'idle') {
        f.reset();
        this.toast('收回釣線。', 'info');
      } else if (p.hasTool('hook')) {
        this.hook.throwHook();
      }
      m.rightPressed = false;
    }

    // 左鍵：瞄準範圍內真的打得到鯊魚才優先攻擊，否則照原本釣魚／近戰行為
    if (m.leftPressed) {
      const spec = this.attackSpec();
      const threat = this.sharkInSight(spec.range, spec.minDot);
      // 咬鉤與搏鬥保留給釣魚；等待／蓄力時若鯊魚進場，先收竿保護自己
      const canInterrupt = f.state === 'idle' || f.state === 'wait' || f.state === 'charge' || f.state === 'cast';
      if (threat && canInterrupt && this.attackCd <= 0) {
        if (f.state !== 'idle') { f.reset(); this.toast('收起釣線，先處理鯊魚。', 'info'); }
        if (this.attack()) m.leftPressed = false;
        return;
      }
      if (f.state === 'bite' || f.state === 'fight') return;
      if (f.state === 'idle') {
        if (p.equip === 'rod' && p.hasTool('rod') && !p.underwater) {
          if (f.startCharge()) m.leftPressed = false;
        } else if (this.attack()) m.leftPressed = false;
      }
    }
  },

  updateBuild() {
    const b = this.build;
    if (!b) return;
    if (b.ground) { this.updateGroundBuild(); return; }
    const p = this.player;
    const dir = p.lookDir();
    const cpos = p.camPos;
    let hit = null;
    // 先打木筏平面
    if (Math.abs(dir.y) > 0.001) {
      let t = (this.raft.y - cpos.y) / dir.y;
      if (t > 0.4 && t < 40) {
        const x = cpos.x + dir.x * t, z = cpos.z + dir.z * t;
        const c = this.raft.cellAtWorld(x, z);
        if (c) hit = { x, z, y: this.raft.y, onRaft: true };
      }
      if (!hit) {
        t = (0 - cpos.y) / dir.y;
        if (t > 0.4 && t < 45) hit = { x: cpos.x + dir.x * t, z: cpos.z + dir.z * t, y: 0, onRaft: false };
      }
    }
    if (!hit) { b.valid = false; b.why = '對準海面或甲板'; return; }
    b.x = hit.x; b.z = hit.z; b.y = hit.y;
    const gx = Math.round((hit.x - this.raft.origin.x) / OS.CELL);
    const gz = Math.round((hit.z - this.raft.origin.z) / OS.CELL);
    const center = this.raft.worldPos(gx, gz, 0);
    b.gx = gx; b.gz = gz;
    b.worldX = center.x; b.worldZ = center.z;
    b.dist = M.dist(p.pos.x, p.pos.z, center.x, center.z);
    const res = this.raft.canPlace(b.type, gx, gz);
    b.valid = res.ok && this.canAfford(OS.MODULES[b.type].cost) && b.dist < 14;
    b.why = !res.ok ? res.why : (!this.canAfford(OS.MODULES[b.type].cost) ? '材料不足' : (b.dist >= 14 ? '距離太遠' : ''));
    if (OS.Input.mouse.rightPressed) { this.build = null; OS.Input.mouse.rightPressed = false; return; }
    if (OS.Input.mouse.leftPressed) {
      OS.Input.mouse.leftPressed = false;
      if (b.valid) this.placeModule(b.type, b.gx, b.gz, b.yaw);
      else this.toast(b.why || '無法建造', 'bad');
    }
  },

  // 沿視線步進找島嶼地面（heightAt 是程序化地形，沒有解析交點）
  // 同一格若已有可站立基座（填海地塊／平台）可以往上蓋，但同類設施不可重複
  groundCellBlocked(type, gx, gz) {
    const base = this.groundBuilds.find(o => o.gx === gx && o.gz === gz);
    if (!base) return false;
    if (type === base.type) return true;
    const def = OS.GROUND_MODULES[base.type];
    return !(def && def.walkable && !OS.isCarBuildType(base.type));
  },

  // 地面可建造表面：地形本身加上已鋪好的填海地塊、木棧板與房屋地板
  groundSurfaceAt(x, z) {
    let best = OS.World.heightAt(x, z);
    for (const b of this.groundBuilds) {
      const def = OS.GROUND_MODULES[b.type];
      if (!def || !def.walkable) continue;
      const half = b.type === 'landfill' ? 3.4
        : b.type === 'seaPlatform' ? 2.7
          : b.type === 'landHouse' ? 4.2
          : b.type === 'islandVilla' ? 5.2
          : b.type === 'islandGarage' ? 3.8
          : b.type === 'islandDock' ? 3.2
          : b.type === 'islandOutpost' ? 4.0
          : b.type === 'islandHouse' ? 3.6
          : b.type === 'islandShop' ? 4.2 : 1.5;
      if (Math.abs(x - b.x) <= half && Math.abs(z - b.z) <= half) {
        const h = b.y + 0.06;
        if (!isFinite(best) || h > best) best = h;
      }
    }
    return best;
  },

  groundRayHit() {
    const p = this.player, cpos = p.camPos, dir = p.lookDir();
    if (p.inWater || p.underwater || cpos.y < 0.6) return null;
    const maxT = 24, step = 0.4;
    let prevT = 0.3;
    for (let t = 0.7; t <= maxT; t += step) {
      const x = cpos.x + dir.x * t, z = cpos.z + dir.z * t;
      const h = this.groundSurfaceAt(x, z);
      const y = cpos.y + dir.y * t;
      if (isFinite(h) && h > 0.25 && y <= h + 0.08) {
        let lo = prevT, hi = t;
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) * 0.5;
          const mx = cpos.x + dir.x * mid, mz = cpos.z + dir.z * mid;
          const mh = this.groundSurfaceAt(mx, mz);
          const my = cpos.y + dir.y * mid;
          if (isFinite(mh) && mh > 0.25 && my <= mh + 0.08) hi = mid; else lo = mid;
        }
        const fx = cpos.x + dir.x * hi, fz = cpos.z + dir.z * hi;
        const fh = this.groundSurfaceAt(fx, fz);
        if (isFinite(fh) && fh > 0.25) return { x: fx, z: fz, y: fh };
      }
      prevT = t;
    }
    return null;
  },

  /* 沿視線找海面，用來架設木橋與海上平台 */
  seaRayHit() {
    const p = this.player, cpos = p.camPos, dir = p.lookDir();
    if (dir.y > -0.02) return null;
    let prevT = 0.4;
    for (let t = 1.2; t <= 28; t += 0.5) {
      const x = cpos.x + dir.x * t, z = cpos.z + dir.z * t;
      const y = cpos.y + dir.y * t;
      const h = OS.Waves.height(x, z) + 0.35;
      if (y <= h) {
        let lo = prevT, hi = t;
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) * 0.5;
          const mx = cpos.x + dir.x * mid, mz = cpos.z + dir.z * mid;
          const my = cpos.y + dir.y * mid;
          if (my <= OS.Waves.height(mx, mz) + 0.35) hi = mid; else lo = mid;
        }
        const fx = cpos.x + dir.x * hi, fz = cpos.z + dir.z * hi;
        return { x: fx, z: fz, y: OS.Waves.height(fx, fz) + 0.35 };
      }
      prevT = t;
    }
    return null;
  },

  updateGroundBuild() {
    const b = this.build, def = OS.GROUND_MODULES[b.type];
    if (!def) { this.build = null; return; }
    const p = this.player, CELL = OS.CELL || 2;
    const hit = def.sea ? this.seaRayHit() : this.groundRayHit();
    if (!hit) {
      b.gx = undefined;
      b.valid = false;
      b.why = def.sea ? '請對準海面' : '請對準島嶼地面';
    } else if (def.sea) {
      const gx = Math.round(hit.x / CELL), gz = Math.round(hit.z / CELL);
      const x = gx * CELL, z = gz * CELL;
      const y = OS.Waves.height(x, z) + 0.42;
      const dist = M.dist(p.pos.x, p.pos.z, x, z);
      const occupied = this.groundCellBlocked(b.type, gx, gz);
      b.gx = gx; b.gz = gz; b.x = x; b.y = y; b.z = z;
      b.worldX = x; b.worldZ = z; b.dist = dist;
      const canPlace = OS.canPlaceGround(this, b.type);
      b.valid = dist < 14 && !occupied && !this.raft.contains(x, z) && !this.insideShelter(x, z) && canPlace;
      b.why = dist >= 14 ? '距離太遠'
        : occupied ? '這裡已有海上設施'
        : this.raft.contains(x, z) || this.insideShelter(x, z) ? '不要蓋在木筏或庇護所上'
        : !canPlace ? OS.placeBlockReason(this, b.type) : '';
    } else {
      const gx = Math.round(hit.x / CELL), gz = Math.round(hit.z / CELL);
      const x = gx * CELL, z = gz * CELL;
      const y = this.groundSurfaceAt(x, z);
      let lo = Infinity, hi = -Infinity, flat = isFinite(y);
      for (const [ox, oz] of [[0, 0], [CELL * 0.45, 0], [-CELL * 0.45, 0], [0, CELL * 0.45], [0, -CELL * 0.45]]) {
        const h = this.groundSurfaceAt(x + ox, z + oz);
        if (!isFinite(h)) { flat = false; break; }
        lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      const dist = M.dist(p.pos.x, p.pos.z, x, z);
      const occupied = this.groundCellBlocked(b.type, gx, gz);
      b.gx = gx; b.gz = gz;
      b.x = x; b.y = isFinite(y) ? y : hit.y; b.z = z;
      b.worldX = x; b.worldZ = z;
      b.dist = dist;
      const canPlace = OS.canPlaceGround(this, b.type);
      b.valid = flat && y > 0.25 && hi - lo <= 1.2 && dist < 14 &&
        !occupied && !this.raft.contains(x, z) && canPlace;
      b.why = !flat || y <= 0.25 ? '那裡不是可建造的島嶼地面'
        : hi - lo > 1.2 ? '地面太陡，換個平坦位置'
        : dist >= 14 ? '距離太遠'
        : occupied ? '這裡已有島嶼設施'
        : this.raft.contains(x, z) ? '請在島嶼地面建造，而非木筏'
        : !canPlace ? OS.placeBlockReason(this, b.type) : '';
    }
    if (OS.Input.mouse.rightPressed) {
      this.build = null;
      OS.Input.mouse.rightPressed = false;
      return;
    }
    if (OS.Input.mouse.leftPressed) {
      OS.Input.mouse.leftPressed = false;
      if (b.valid) this.placeGroundModule(b.type, b.gx, b.gz, b.y, b.yaw);
      else this.toast(b.why || '無法建造', 'bad');
    }
  },

  placeGroundModule(type, gx, gz, y, yaw) {
    const def = OS.GROUND_MODULES[type];
    if (!def) return;
    if (!OS.canPlaceGround(this, type)) { this.toast(OS.placeBlockReason(this, type) + '。', 'bad'); return; }
    if (this.groundCellBlocked(type, gx, gz)) { this.toast('這裡已有島嶼設施。', 'bad'); return; }
    if (!OS.consumePlaceGround(this, type)) { this.toast(OS.placeBlockReason(this, type) + '。', 'bad'); return; }
    const CELL = OS.CELL || 2;
    const inst = { type, gx, gz, x: gx * CELL, y, z: gz * CELL, yaw: yaw || 0, hp: def.hp || 80 };
    if (OS.isCarBuildType(type)) {
      inst.fuel = 20;
      inst.speed = 0;
      inst.carType = def.carType || 'suv';
      const palette = {
        suv: [[0.24,0.46,0.52],[0.58,0.24,0.20],[0.34,0.50,0.28],[0.68,0.58,0.26]],
        sedan: [[0.62,0.62,0.66],[0.18,0.20,0.24],[0.72,0.72,0.74],[0.40,0.18,0.18]],
        super: [[0.78,0.18,0.16],[0.95,0.72,0.18],[0.12,0.12,0.14],[0.20,0.62,0.78]],
        truck: [[0.36,0.42,0.34],[0.52,0.46,0.38],[0.30,0.34,0.40],[0.60,0.56,0.50]],
        bus: [[0.20,0.38,0.62],[0.72,0.72,0.74],[0.26,0.52,0.40],[0.62,0.34,0.20]]
      };
      const colors = palette[inst.carType] || palette.suv;
      inst.bodyColor = colors[this.groundBuilds.length % colors.length];
      const baseName = def.name || '車輛';
      const n = this.groundBuilds.filter(b => OS.isCarBuildType(b.type) && (b.carType || 'suv') === inst.carType).length + 1;
      inst.name = baseName + ' #' + n;
    }
    this.groundBuilds.push(inst);
    this.stats.built++;
    OS.Audio.thud();
    this.particles.splash(inst.x, inst.y + 0.2, inst.z, 10, [0.86, 0.80, 0.66], 0.9);
    this.toast('島嶼建造：' + def.name, 'good');
  },

  placeModule(type, gx, gz, yaw) {
    const def = OS.MODULES[type];
    if (!this.canAfford(def.cost)) { this.toast('材料不足。', 'bad'); return; }
    const inst = this.raft.addInstance(type, gx, gz, yaw);
    if (!inst) { this.toast('這裡不能建造。', 'bad'); return; }
    this.pay(def.cost);
    this.raft.build(OS.Renderer.gl);
    this.stats.built++;
    OS.Audio.thud();
    const w = this.raft.worldPos(gx, gz, this.raft.y);
    this.particles.splash(w.x, w.y, w.z, 10, [0.9, 0.9, 0.88], 0.9);
    this.toast('建造：' + def.name, 'good');
  },

  /* --------------------------------------------------------------- 合成 */
  craft(id) {
    const r = OS.RECIPES.find(x => x.id === id);
    if (!r) return;
    if (r.unique && this.player.hasTool(id)) return;
    if (!this.canAfford(r.cost)) { this.toast('材料不足。', 'bad'); return; }
    if (r.bench && !this.nearWorkbench()) { this.toast('需要靠近工作台。', 'bad'); return; }
    if (id === 'water') {
      if (this.raft.stores.water < 1) { this.toast('庇護所沒有儲水。', 'bad'); return; }
      this.pay(r.cost);
      this.raft.stores.water -= 1;
      this.player.inv.water++;
      this.toast('裝了一瓶水。', 'good');
      OS.Audio.pickup();
      return;
    }
    this.pay(r.cost);
    if (r.unique) {
      this.player.tools[id] = 1;
      if (id === 'hook' || id === 'rod') this.player.equip = id;
      if (id === 'boat') { if (!this.prog.boatTier) this.prog.boatTier = 1; this.spawnBoat(); }
      if (id === 'submarine') { this.spawnSubmarine(); }
      if (id === 'diveGear') this.applyCatalogStats(); // 立即更新氧氣上限，不必等下水
      this.toast('完成：' + r.name, 'good');
    } else {
      const k = id === 'repairKit' ? 'repairKit' : id;
      this.player.inv[k] = (this.player.inv[k] || 0) + (r.amount || 1);
      this.toast('合成：' + r.name, 'good');
    }
    OS.Audio.pickup();
  },

  spawnBoat(tier, opts) {
    if (!this.boats) this.boats = [];
    const c = this.raft.center;
    const t = M.clamp(Math.round(tier || this.prog.boatTier || 1), 1, 10);
    const spec = OS.Progression.boatStats(t) || {};
    const scale = spec.scale || 1;
    const clearR = Math.max(4.5, 3.5 * scale);
    let bx = c.x + 8, bz = c.z + 8, ba = 0;
    let found = false;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 8 + scale * 4 + i * 0.8;
      const x = c.x + Math.cos(a) * dist, z = c.z + Math.sin(a) * dist;
      const ih = OS.World.heightAt(x, z);
      if (ih > -0.5) continue;
      // avoid raft footprint
      const rl = this.raft.localAt(x, z);
      if (Math.abs(rl.x) < (this.raft.radiusX + clearR) && Math.abs(rl.z) < (this.raft.radiusZ + clearR)) continue;
      let bad = false;
      for (const ob of this.boats) {
        const dx = ob.pos.x - x, dz = ob.pos.z - z;
        const minD = clearR + Math.max(4.5, 3.5 * (ob.scale ? ob.scale() : 1));
        if (dx * dx + dz * dz < minD * minD) { bad = true; break; }
      }
      if (bad) continue;
      bx = x; bz = z; ba = a + Math.PI; found = true; break;
    }
    if (!found) { bx = c.x + 10 + scale * 3; bz = c.z; ba = Math.PI; }
    const boat = new Boat(bx, bz, ba, t);
    boat.pos.y = OS.Waves.height(boat.pos.x, boat.pos.z);
    if (boat.isCruise()) boat.rebuildCruise(OS.Renderer.gl);
    this.boats.push(boat);
    this.boat = boat;
    if (this.prog.boatTier < t) this.prog.boatTier = t;
    const name = spec.name || '小船';
    if (!opts || !opts.quiet) this.toast(name + ' 已下水，靠近按 E ' + (boat.isCruise() ? '登船/駕駛' : '駕駛') + '。', 'good');
    this.particles.splash(boat.pos.x, boat.pos.y, boat.pos.z, 26, [0.9, 0.95, 1], 1.6);
    return boat;
  },
  enterBoat(boat) {
    const b = boat || this.boat;
    if (!b) return;
    this.boat = b;
    this._playerBoatId = b.id;
    this.player.mode = 'drive';
    this.player.onBoat = b.isCruise();
    const spec = b.spec();
    const msg = 'W/S 前進後退 · A/D 轉向 · E 離開駕駛';
    this.toast('駕駛 ' + b.displayName() + '。' + msg, 'info');
  },
  exitBoat() {
    const b = this.boat;
    if (!b) { this.player.mode = 'walk'; this._playerBoatId = null; return; }
    this.player.mode = 'walk';
    if (b.isCruise()) {
      const hl = b.helmLocal();
      const deck = b.worldAt(hl.x, hl.z - 1.2);
      this.player.pos.x = deck.x; this.player.pos.z = deck.z;
      this.player.pos.y = b.pos.y + hl.y - 0.5;
      this.player.vel.y = 0;
      this.player.onBoat = true;
      this._playerBoatId = b.id;
      this.toast('已離開駕駛位，你可以在郵輪內走動。按 E 靠近船尾可下船。', 'info');
      return;
    }
    this.player.pos.x = b.pos.x + Math.sin(b.rot) * (2.0 * (b.scale ? b.scale() : 1));
    this.player.pos.z = b.pos.z + Math.cos(b.rot) * (2.0 * (b.scale ? b.scale() : 1));
    this.player.pos.y = OS.Waves.height(this.player.pos.x, this.player.pos.z);
    this.player.vel.y = 0;
    this.player.onBoat = false;
    this._playerBoatId = null;
    this.toast('你跳下船。', 'info');
  },
  boardCruiseBoat(boat) {
    const b = boat || this.boat;
    if (!b || !b.isCruise()) { this.enterBoat(b); return; }
    this.boat = b;
    this._playerBoatId = b.id;
    this.player.mode = 'walk';
    const bl = b.boardLocal();
    const deck = b.worldAt(bl.x, bl.z);
    this.player.pos.x = deck.x; this.player.pos.z = deck.z;
    this.player.pos.y = b.pos.y + bl.y;
    this.player.vel.x = this.player.vel.y = this.player.vel.z = 0;
    this.player.onBoat = true;
    this.toast('已登上 ' + (b.spec().name || '豪華郵輪') + '。靠近樓梯可上下層，艦橋可駕駛。', 'info');
  },
  exitCruiseBoat(boat) {
    const b = boat || this.boat;
    if (!b) return;
    this.player.mode = 'walk';
    const sz = b.cruiseSize();
    const out = b.worldAt(0, -sz.hz - 2.5);
    this.player.pos.x = out.x; this.player.pos.z = out.z;
    this.player.pos.y = OS.Waves.height(out.x, out.z);
    this.player.vel.x = this.player.vel.y = this.player.vel.z = 0;
    this.player.onBoat = false;
    this._playerBoatId = null;
    this.toast('你已離開 ' + (b.spec().name || '郵輪') + '。', 'info');
  },

  loadCarOntoBoat(boat) {
    const b = boat || this.boat;
    const car = this.driveCar;
    if (!b || !car) return;
    if (!b.isCruise || !b.isCruise() || b.tier < 5) { this.toast('這艘船無法載運車輛。', 'bad'); return; }
    if (b.carriedCar) { this.toast('船上已有車輛。', 'bad'); return; }
    // 移除地面車輛並存到船上
    this.driveCar = null;
    this.player.mode = 'walk';
    this.groundBuilds = (this.groundBuilds || []).filter(g => g !== car);
    b.carriedCar = {
      type: car.type || 'groundCar', carType: car.carType || (OS.GROUND_MODULES[car.type] && OS.GROUND_MODULES[car.type].carType) || 'suv',
      x: car.x, y: car.y, z: car.z, yaw: car.yaw || 0,
      fuel: Number.isFinite(car.fuel) ? car.fuel : 20, hp: Number.isFinite(car.hp) ? car.hp : 260,
      name: car.name || '', bodyColor: car.bodyColor || car.color || null
    };
    const sl = b.sternLocal ? b.sternLocal() : { x: 0, y: 0.8, z: -4 };
    const stern = b.worldAt(sl.x, sl.z);
    this.player.pos.x = stern.x; this.player.pos.z = stern.z;
    this.player.pos.y = b.pos.y + (sl.y || 0.8) + 0.1;
    this.player.vel.x = this.player.vel.y = this.player.vel.z = 0;
    this.player.onBoat = true;
    this._playerBoatId = b.id;
    this.boat = b;
    this.toast('車輛已載上 ' + (b.displayName ? b.displayName() : '郵輪') + '。', 'good');
    OS.Audio && OS.Audio.ui && OS.Audio.ui();
  },

  unloadCarFromBoat(boat) {
    const b = boat || this.boat;
    if (!b || !b.carriedCar) return;
    const sl = b.sternLocal ? b.sternLocal() : { x: 0, y: 0.8, z: -4 };
    const stern = b.worldAt(sl.x, sl.z);
    const fx = Math.sin(b.rot || 0), fz = Math.cos(b.rot || 0);
    const outX = stern.x - fx * 5, outZ = stern.z - fz * 5;
    let h = OS.World.heightAt(outX, outZ);
    let fill = null;
    for (const g of (this.groundBuilds || [])) {
      if (g.type !== 'landfill') continue;
      if (Math.abs(g.x - outX) <= 3.4 && Math.abs(g.z - outZ) <= 3.4) { fill = g; break; }
    }
    const onLand = isFinite(h) && h > 0.25;
    const support = Math.max(onLand ? h : -Infinity, fill ? fill.y + 0.1 : -Infinity);
    if (!isFinite(support)) { this.toast('船尾附近需要陸地或填海地塊才能卸下車輛。', 'bad'); return; }
    const c = b.carriedCar;
    const car = {
      type: c.type || 'groundCar', gx: Math.round(outX / (OS.CELL || 2)), gz: Math.round(outZ / (OS.CELL || 2)),
      x: outX, y: support, z: outZ, yaw: (b.rot || 0) + Math.PI, hp: Number.isFinite(c.hp) ? c.hp : 260,
      fuel: Number.isFinite(c.fuel) ? c.fuel : 20, speed: 0,
      name: c.name || '', carType: c.carType || (OS.GROUND_MODULES[c.type] && OS.GROUND_MODULES[c.type].carType) || 'suv',
      bodyColor: c.bodyColor || c.color || null
    };
    this.groundBuilds.push(car);
    b.carriedCar = null;
    this.toast('車輛已卸下。靠近按 E 可駕駛。', 'good');
    OS.Audio && OS.Audio.ui && OS.Audio.ui();
  },

  // 直接購買大型海上土地：一次鋪設 3×3、間隔 8m 的填海地塊（24×24m）
  createSeaLand() {
    const CELL = OS.CELL || 2;
    const STEP = 8;
    const p = this.player;
    const baseA = (p && p.yaw) || 0;
    for (const dist of [18, 24, 14, 30, 10]) {
      for (let i = 0; i < 16; i++) {
        const a = baseA + (i / 16) * Math.PI * 2;
        const cx = p.pos.x + Math.sin(a) * dist;
        const cz = p.pos.z + Math.cos(a) * dist;
        const gx0 = Math.round(cx / CELL), gz0 = Math.round(cz / CELL);
        const cells = [];
        let ok = true;
        for (let oz = -1; oz <= 1 && ok; oz++) {
          for (let ox = -1; ox <= 1 && ok; ox++) {
            const gx = gx0 + ox * (STEP / CELL), gz = gz0 + oz * (STEP / CELL);
            const x = gx * CELL, z = gz * CELL;
            if (isFinite(OS.World.heightAt(x, z)) && OS.World.heightAt(x, z) > 0.25) { ok = false; break; }
            if (this.groundCellBlocked('landfill', gx, gz) || this.raft.contains(x, z) || this.insideShelter(x, z)) { ok = false; break; }
            cells.push({ gx, gz, x, z });
          }
        }
        if (!ok || cells.length !== 9) continue;
        const y = OS.Waves.height(gx0 * CELL, gz0 * CELL) + 0.42;
        for (const c of cells) {
          this.groundBuilds.push({ type: 'landfill', gx: c.gx, gz: c.gz, x: c.x, y, z: c.z, yaw: 0, hp: 320 });
        }
        this.stats.built += 9;
        OS.Audio && OS.Audio.thud && OS.Audio.thud();
        this.toast('海上土地已填海完成：24×24 公尺，可直接蓋屋與停車。', 'good');
        return true;
      }
    }
    this.toast('附近找不到足夠的空海面，無法填海。', 'bad');
    return false;
  },

  spawnPurchasedCar(type) {
    const def = OS.GROUND_MODULES[type];
    if (!def || !OS.isCarBuildType(type)) { this.toast('車輛類型無效。', 'bad'); return false; }
    const p = this.player;
    const baseA = (p && p.yaw) || 0;
    const CELL = OS.CELL || 2;
    for (let ring = 0; ring < 8; ring++) {
      const dist = 4 + ring * 2.2;
      for (let i = 0; i < 12; i++) {
        const a = baseA + (i / 12) * Math.PI * 2;
        const x = p.pos.x + Math.sin(a) * dist, z = p.pos.z + Math.cos(a) * dist;
        const gx = Math.round(x / CELL), gz = Math.round(z / CELL);
        const wx = gx * CELL, wz = gz * CELL;
        let h = OS.World.heightAt(wx, wz);
        let fill = null;
        for (const g of (this.groundBuilds || [])) {
          if (g.type !== 'landfill') continue;
          if (Math.abs(g.x - wx) <= 3.4 && Math.abs(g.z - wz) <= 3.4) { fill = g; break; }
        }
        const onLand = isFinite(h) && h > 0.25;
        const support = Math.max(onLand ? h : -Infinity, fill ? fill.y + 0.1 : -Infinity);
        if (!isFinite(support)) continue;
        if (this.groundCellBlocked(type, gx, gz)) continue;
        const inst = { type, gx, gz, x: wx, y: support, z: wz, yaw: a + Math.PI, hp: def.hp || 260, fuel: 24, speed: 0, carType: def.carType || 'suv' };
        const palette = { suv:[[0.24,0.46,0.52],[0.58,0.24,0.20],[0.34,0.50,0.28]], sedan:[[0.62,0.62,0.66],[0.18,0.20,0.24],[0.72,0.72,0.74]], super:[[0.78,0.18,0.16],[0.95,0.72,0.18],[0.12,0.12,0.14]], truck:[[0.36,0.42,0.34],[0.52,0.46,0.38],[0.30,0.34,0.40]], bus:[[0.20,0.38,0.62],[0.72,0.72,0.74],[0.26,0.52,0.40]] };
        const colors = palette[inst.carType] || palette.suv;
        inst.bodyColor = colors[this.groundBuilds.length % colors.length];
        const n = this.groundBuilds.filter(b => OS.isCarBuildType(b.type) && (b.carType || 'suv') === inst.carType).length + 1;
        inst.name = (def.name || '車輛') + ' #' + n;
        this.groundBuilds.push(inst);
        this.toast(def.name + ' 已生成在附近。', 'good');
        OS.Audio && OS.Audio.pickup && OS.Audio.pickup();
        return true;
      }
    }
    this.toast('附近沒有可放置車輛的陸地或填海地塊。', 'bad');
    return false;
  },

  /* ----------------------------------------------------------- 越野車駕駛 */
  enterCar(car) {
    if (!car) return;
    const carMaxHp = (OS.GROUND_MODULES[car.type] && OS.GROUND_MODULES[car.type].hp) || 260;
    const carHp = Number.isFinite(car.hp) ? car.hp : carMaxHp;
    if (carHp <= 0) { this.toast('這台車輛已損毀，請先使用維修包修理。', 'bad'); return; }
    if (!Number.isFinite(car.hp)) car.hp = carHp;
    this.driveCar = car;
    this.player.mode = 'car';
    this.toast('上車了。W/S 油門 · A/D 轉向 · E 下車', 'info');
    OS.Audio.ui();
  },

  exitCar() {
    const car = this.driveCar;
    this.driveCar = null;
    this.player.mode = 'walk';
    if (car) {
      car.speed = 0;
      // 從車側下車；若旁邊是海就退回車輛原地，避免直接掉進水裡
      const side = car.yaw + Math.PI / 2;
      const x = car.x + Math.sin(side) * 2.5, z = car.z + Math.cos(side) * 2.5;
      let h = OS.World.heightAt(x, z);
      if (!isFinite(h) || h < 0.25) { h = OS.World.heightAt(car.x, car.z); }
      if (!isFinite(h) || h < 0.25) h = car.y;
      this.player.pos.x = isFinite(h) && h >= 0.25 ? x : car.x;
      this.player.pos.z = isFinite(h) && h >= 0.25 ? z : car.z;
      this.player.pos.y = h + 0.05;
      this.player.vel.y = 0;
    }
    this.toast('你下車了。', 'info');
  },

  /* ----------------------------------------------------------- 潛水艇 */
  spawnSubmarine(opts) {
    if (this.submarine) return this.submarine;
    const p = this.player.pos;
    const a = this.player.yaw || 0;
    const x = p.x + Math.sin(a) * 8, z = p.z + Math.cos(a) * 8;
    this.submarine = { x, y: OS.Waves.height(x, z), z, rot: a, speed: 0, vy: 0, hp: 220, maxHp: 220, dive: 0 };
    if (!opts || !opts.quiet) this.toast('潛水艇已部署，靠近按 E 駕駛。Space 上浮、C 下潛。', 'good');
    this.particles.splash(x, this.submarine.y, z, 20, [0.85,0.95,1], 1.2);
    return this.submarine;
  },
  enterSub() {
    if (!this.submarine) return;
    this.player.mode = 'sub';
    this._inSub = true;
    this.toast('駕駛潛水艇：W/S 前進後退 · A/D 轉向 · Space 上浮 · C 下潛 · E 離開', 'info');
  },
  exitSub() {
    const s = this.submarine;
    this.player.mode = 'walk';
    this._inSub = false;
    if (s) {
      const side = s.rot + Math.PI / 2;
      this.player.pos.x = s.x + Math.sin(side) * 2.6;
      this.player.pos.z = s.z + Math.cos(side) * 2.6;
      this.player.pos.y = Math.max(OS.Waves.height(this.player.pos.x, this.player.pos.z), s.y + 0.8);
      this.player.vel.x = this.player.vel.y = this.player.vel.z = 0;
    }
    this.toast('已離開潛水艇。', 'info');
  },
  recoverSub() {
    const s = this.submarine;
    if (!s || !this.player) return;
    const surface = OS.Waves.height(s.x, s.z);
    if (s.y < surface - 0.6) { this.toast('潛水艇需先上浮到海面才能回收。', 'bad'); return; }
    if (this.player.mode === 'sub') this.exitSub();
    const inv = this.player.inv || (this.player.inv = {});
    inv.submarine = (inv.submarine || 0) + 1;
    this.submarine = null; this.plane = null;
    this._inSub = false;
    this.toast('潛水艇已回收至背包。', 'good');
    OS.Audio && OS.Audio.ui && OS.Audio.ui();
  },
  subUpdate(dt, player) {
    const s = this.submarine;
    if (!s) { player.mode = 'walk'; return; }
    const inp = OS.Input;
    const throttle = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0);
    const steer = (inp.down('KeyA') ? 1 : 0) - (inp.down('KeyD') ? 1 : 0);
    const rise = (inp.down('Space') ? 1 : 0) - (inp.down('KeyC') ? 1 : 0);
    s.speed += throttle * 8 * dt;
    s.speed -= s.speed * dt * 1.2;
    s.speed = M.clamp(s.speed, -3.5, 7.5);
    s.rot = M.wrapAngle(s.rot + steer * dt * (0.8 + Math.abs(s.speed) * 0.04) * (s.speed >= 0 ? 1 : -1));
    s.vy += rise * 5.5 * dt;
    s.vy -= s.vy * dt * 2.2;
    s.vy = M.clamp(s.vy, -4.5, 4.5);
    s.x += Math.sin(s.rot) * s.speed * dt;
    s.z += Math.cos(s.rot) * s.speed * dt;
    s.y += s.vy * dt;
    const surface = OS.Waves.height(s.x, s.z);
    const minY = -55;
    if (s.y > surface + 0.2) { s.y = surface + 0.2; s.vy = Math.min(0, s.vy); }
    if (s.y < minY) { s.y = minY; s.vy = Math.max(0, s.vy); }
    // 碰到島嶼地形就推回
    const land = OS.World.heightAt(s.x, s.z);
    if (isFinite(land) && s.y < land + 1.2) { s.y = land + 1.2; s.speed *= 0.4; s.vy = Math.max(0, s.vy); }
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.pos.x = s.x; player.pos.y = s.y; player.pos.z = s.z;
    player.underwater = s.y < surface - 0.8;
    player.inWater = s.y < surface - 0.2;
    player.onRaft = false; player.onBoat = false; player.grounded = false;
  },

  /* ----------------------------------------------------------- 戰鬥機 */
  spawnPlane(opts) {
    if (this.plane) return this.plane;
    const p = this.player && this.player.pos ? this.player.pos : { x: 0, z: 0 };
    const a = (this.player && this.player.yaw) || 0;
    const x = p.x + Math.sin(a) * 12, z = p.z + Math.cos(a) * 12;
    const gy = OS.World.heightAt(x, z);
    const baseY = (isFinite(gy) && gy > 0.2) ? gy : OS.Waves.height(x, z);
    this.plane = { x, y: baseY + 1.2, z, rot: a, pitch: 0, speed: 0, vy: 0, hp: 500, maxHp: 500, fuel: 100, maxFuel: 100, grounded: true };
    if (!opts || !opts.quiet) this.toast('戰鬥機已就位，靠近按 E 駕駛。W/S 油門 · A/D 轉向 · Space 拉升 · C 俯衝/降落 · E 離開', 'good');
    return this.plane;
  },
  enterPlane() {
    if (!this.plane) return;
    this.player.mode = 'plane';
    this._inPlane = true;
    this.toast('駕駛戰鬥機：W/S 油門 · A/D 轉向 · Space 拉升 · C 俯衝 · Shift 加速 · E 離開', 'info');
    OS.Audio && OS.Audio.ui && OS.Audio.ui();
  },
  exitPlane() {
    const pl = this.plane;
    this.player.mode = 'walk';
    this._inPlane = false;
    if (pl) {
      const side = pl.rot + Math.PI / 2;
      const x = pl.x + Math.sin(side) * 4.5, z = pl.z + Math.cos(side) * 4.5;
      let h = OS.World.heightAt(x, z);
      if (!isFinite(h) || h < 0.25) h = OS.Waves.height(x, z);
      this.player.pos.x = x; this.player.pos.z = z; this.player.pos.y = Math.max(h, OS.Waves.height(x, z)) + 0.1;
      this.player.vel.x = this.player.vel.y = this.player.vel.z = 0;
      pl.speed = Math.min(pl.speed, 0);
      pl.vy = 0;
    }
    this.toast('已離開戰鬥機。', 'info');
  },
  planeUpdate(dt, player) {
    const pl = this.plane;
    if (!pl) { player.mode = 'walk'; return; }
    const inp = OS.Input;
    const throttle = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 0.7 : 0);
    const steer = (inp.down('KeyA') ? 1 : 0) - (inp.down('KeyD') ? 1 : 0);
    const pitchIn = (inp.down('Space') ? 1 : 0) - (inp.down('KeyC') ? 1 : 0);
    const boost = inp.down('ShiftLeft') || inp.down('ShiftRight');
    if ((pl.fuel || 0) < 15 && (player.inv.fuel || 0) > 0 && (pl.grounded || pl.speed < 2)) {
      player.inv.fuel = Math.max(0, (player.inv.fuel || 0) - 1);
      pl.fuel = Math.min(pl.maxFuel || 100, (pl.fuel || 0) + 35);
      this.toast('已從背包消耗 1 燃料為戰鬥機加油。', 'info');
    }
    const hasFuel = (pl.fuel || 0) > 0;
    const maxSpd = hasFuel ? (boost ? 62 : 46) : 8;
    pl.speed += throttle * (hasFuel ? (boost ? 18 : 12) : 2) * dt;
    pl.speed -= pl.speed * dt * (throttle ? 0.15 : 0.6);
    pl.speed = M.clamp(pl.speed, 0, maxSpd);
    if (hasFuel && pl.speed > 1) pl.fuel = Math.max(0, (pl.fuel || 0) - (0.8 + pl.speed * 0.03 + (boost ? 0.8 : 0)) * dt);
    const turnRate = (0.55 + Math.min(1, pl.speed / 30) * 0.35);
    pl.rot = M.wrapAngle(pl.rot + steer * dt * turnRate);
    pl.pitch = M.clamp((pl.pitch || 0) + pitchIn * dt * 0.8 - (pl.pitch || 0) * dt * 1.5, -0.7, 0.7);
    const fx = Math.sin(pl.rot), fz = Math.cos(pl.rot);
    pl.x += fx * pl.speed * dt;
    pl.z += fz * pl.speed * dt;
    const lift = (pl.speed / 46) * 12;
    const targetVy = pl.pitch * pl.speed * 0.35 + (lift - 5.5);
    pl.vy += (targetVy - pl.vy) * dt * 1.8;
    pl.y += pl.vy * dt;
    const ground = OS.World.heightAt(pl.x, pl.z);
    const sea = OS.Waves.height(pl.x, pl.z);
    const minY = Math.max(isFinite(ground) ? ground : -Infinity, sea) + 1.0;
    pl.grounded = pl.y <= minY + 0.05 && pl.speed < 8;
    if (pl.y < minY) { pl.y = minY; pl.vy = Math.max(0, pl.vy); if (pl.speed > 25) pl.speed *= 0.85; }
    if (pl.y > 220) { pl.y = 220; pl.vy = Math.min(0, pl.vy); }
    player.vel.x = player.vel.y = player.vel.z = 0;
    player.pos.x = pl.x; player.pos.y = pl.y + 0.8; player.pos.z = pl.z;
    player.underwater = false; player.inWater = pl.y < sea + 0.3;
    player.onRaft = false; player.onBoat = false; player.grounded = !!pl.grounded;
  },

  // 每幀由 player.update 呼叫：車子的油門、轉向、油耗與地形支撐
  driveCarUpdate(dt, player) {
    const car = this.driveCar;
    if (!car) { player.mode = 'walk'; return; }
    const inp = OS.Input;
    const CELL = OS.CELL || 2;
    if ((car.fuel || 0) < 5 && (player.inv.fuel || 0) > 0) {
      player.inv.fuel = Math.max(0, (player.inv.fuel || 0) - 1);
      car.fuel = Math.min(30, (car.fuel || 0) + 20);
      this.toast('已從背包消耗 1 燃料為車輛加油。', 'info');
    }
    const hasFuel = (car.fuel || 0) > 0;
    const throttle = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0);
    const steer = (inp.down('KeyA') ? 1 : 0) - (inp.down('KeyD') ? 1 : 0);
    const ct = car.carType || (OS.GROUND_MODULES[car.type] && OS.GROUND_MODULES[car.type].carType) || 'suv';
    const spec = ({ suv:{max:16,acc:11,turn:0.55,cons:1.0}, sedan:{max:18,acc:10,turn:0.60,cons:0.9}, super:{max:28,acc:16,turn:0.50,cons:1.35}, truck:{max:13,acc:8,turn:0.45,cons:1.15}, bus:{max:14,acc:7,turn:0.42,cons:1.25} })[ct] || {max:16,acc:11,turn:0.55,cons:1.0};
    const maxF = hasFuel ? spec.max : 4.5;
    car.speed += throttle * (hasFuel ? spec.acc : 2.4) * dt;
    car.speed -= car.speed * dt * (hasFuel ? 1.05 : 0.8);
    car.speed = M.clamp(car.speed, -5, maxF);
    if (hasFuel && Math.abs(car.speed) > 0.1) {
      car.fuel = Math.max(0, car.fuel - (0.14 + Math.abs(car.speed) * 0.018) * spec.cons * dt);
    }
    // 倒車時方向盤相反，與快艇一致
    car.yaw = M.wrapAngle(car.yaw + steer * dt * (spec.turn + Math.abs(car.speed) * 0.05) * (car.speed >= 0 ? 1 : -1));
    const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
    const nx = car.x + fx * car.speed * dt, nz = car.z + fz * car.speed * dt;
    // 只能在島嶼、大陸或填海地塊上行駛；遇到海就煞停，不能在水上開車
    const landY = OS.World.heightAt(nx, nz);
    let fill = null;
    for (const b of this.groundBuilds) {
      if (b.type !== 'landfill') continue;
      if (Math.abs(b.x - nx) <= 3.4 && Math.abs(b.z - nz) <= 3.4) { fill = b; break; }
    }
    const onLand = isFinite(landY) && landY > 0.25;
    const support = Math.max(onLand ? landY : -Infinity, fill ? fill.y + 0.1 : -Infinity);
    let blocked = !isFinite(support);
    if (!blocked) {
      if (OS.World && OS.World.collidesCity && OS.World.collidesCity(nx, nz, 1.2)) blocked = true;
      if (!blocked && this.collidesTraffic(nx, nz, 1.5, null)) blocked = true;
      if (!blocked) {
        for (const b of this.groundBuilds) {
          if (b === car || b.type === 'landfill') continue;
          if (OS.isCarBuildType(b.type)) { // avoid driving through other cars
            const dx = nx - b.x, dz = nz - b.z;
            if (dx * dx + dz * dz < 6.5) { blocked = true; break; }
            continue;
          }
          const def = OS.GROUND_MODULES[b.type];
          if (!def) continue;
          // block solid/large ground builds; allow small walkable decor? be conservative
          const r = def.walkable ? 1.2 : 1.4;
          if (Math.abs(nx - b.x) <= r && Math.abs(nz - b.z) <= r) { blocked = true; break; }
        }
      }
    }
    if (blocked) {
      const impact = Math.abs(car.speed);
      if (impact > 6) {
        const maxHp = (OS.GROUND_MODULES[car.type] && OS.GROUND_MODULES[car.type].hp) || 260;
        const hp = Number.isFinite(car.hp) ? car.hp : maxHp;
        const dmg = Math.min(40, (impact - 6) * 2.2);
        car.hp = Math.max(0, hp - dmg);
        if (dmg > 2) this.toast('車輛碰撞受損 -' + dmg.toFixed(0) + ' HP', 'bad');
      }
      car.speed *= 0.25;
      if ((Number.isFinite(car.hp) ? car.hp : ((OS.GROUND_MODULES[car.type] && OS.GROUND_MODULES[car.type].hp) || 260)) <= 0) {
        this.toast((car.name || '車輛') + ' 已嚴重損毀，請使用維修包修理。', 'bad');
        this.exitCar();
        return;
      }
    } else {
      car.x = nx; car.z = nz;
      car.gx = Math.round(nx / CELL); car.gz = Math.round(nz / CELL);
      car.y = support;
    }
    player.vel.x = player.vel.y = player.vel.z = 0;
  },

  spawnTrafficCars() {
    this.trafficCars = [];
    const isls = (OS.World && OS.World.islands) ? OS.World.islands : [];
    let id = 0;
    for (const isl of isls) {
      const paths = isl.roadPaths || [];
      for (const path of paths) {
        const count = 2;
        for (let i = 0; i < count; i++) {
          const t = (i + 1) / (count + 1);
          const x = path.axis === 'x' ? M.lerp(path.x1, path.x2, t) : path.x + (i % 2 ? 2.1 : -2.1);
          const z = path.axis === 'z' ? M.lerp(path.z1, path.z2, t) : path.z + (i % 2 ? 2.1 : -2.1);
          const dir = i % 2 ? 1 : -1;
          const color = [[0.72, 0.22, 0.20], [0.20, 0.35, 0.62], [0.86, 0.86, 0.84], [0.25, 0.52, 0.35], [0.88, 0.68, 0.20]][id % 5];
          this.trafficCars.push({ id: id++, path, x, z, y: 0, rot: path.axis === 'z' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2), baseSpeed: 6 + (id % 3) * 1.5, speed: 6 + (id % 3) * 1.5, dir, color, w: 1.9, l: 4.2, h: 1.4 });
        }
      }
    }
  },
  collidesTraffic(x, z, r = 1.2, ignoreId = null) {
    const cars = this.trafficCars || [];
    for (const c of cars) {
      if (ignoreId != null && c.id === ignoreId) continue;
      if (Math.abs(x - c.x) <= r + c.w * 0.55 && Math.abs(z - c.z) <= r + c.l * 0.55) return c;
    }
    // also block by player-driven car? handled elsewhere
    return null;
  },
  updateTrafficCars(dt) {
    if (!this.trafficCars || !this.trafficCars.length) return;
    const playerCar = this.driveCar;
    for (const c of this.trafficCars) {
      const p = c.path; if (!p) continue;
      // simple AI: slow down if vehicle/player car ahead
      let targetSpeed = c.baseSpeed || 7;
      const look = 7;
      const fx = p.axis === 'z' ? 0 : c.dir;
      const fz = p.axis === 'z' ? c.dir : 0;
      const ax = c.x + fx * look * 0.5, az = c.z + fz * look * 0.5;
      for (const o of this.trafficCars) {
        if (o === c) continue;
        const dx = o.x - c.x, dz = o.z - c.z;
        const ahead = dx * fx + dz * fz;
        if (ahead > 0 && ahead < 7 && Math.abs(dx * fz - dz * fx) < 2.6) { targetSpeed = Math.min(targetSpeed, 0); break; }
      }
      if (targetSpeed > 0 && playerCar) {
        const dx = playerCar.x - c.x, dz = playerCar.z - c.z;
        const ahead = dx * fx + dz * fz;
        if (ahead > -2 && ahead < 8 && Math.abs(dx * fz - dz * fx) < 3.2) targetSpeed = 0;
      }
      c.speed += (targetSpeed - c.speed) * Math.min(1, dt * 3);
      const move = c.speed * c.dir * dt;
      if (p.axis === 'z') {
        c.z += move;
        if (c.z > p.z2) { c.z = p.z2; c.dir = -1; c.rot = Math.PI; }
        if (c.z < p.z1) { c.z = p.z1; c.dir = 1; c.rot = 0; }
        c.x = p.x + (c.dir > 0 ? 2.1 : -2.1);
      } else {
        c.x += move;
        if (c.x > p.x2) { c.x = p.x2; c.dir = -1; c.rot = -Math.PI / 2; }
        if (c.x < p.x1) { c.x = p.x1; c.dir = 1; c.rot = Math.PI / 2; }
        c.z = p.z + (c.dir > 0 ? -2.1 : 2.1);
      }
      const gy = OS.World.heightAt(c.x, c.z);
      c.y = (isFinite(gy) && gy > 0.2) ? gy : c.y;
    }
  },
  drawTrafficCars(R) {
    if (!this.trafficCars || !this.trafficCars.length) return;
    const night = OS.Weather.night || 0;
    for (const c of this.trafficCars) {
      const y = c.y || 0; if (y < 0.2) continue;
      const base = M4.compose(_m, M.v3(c.x, y, c.z), { x: 0, y: c.rot, z: 0 }, { x: 1, y: 1, z: 1 });
      R.box(M4.multiply(_m2, base, _t(0, 0.55, 0, c.w, 0.55, c.l)), c.color, { roughness: 0.45, metal: 0.3 });
      R.box(M4.multiply(_m2, base, _t(0, 1.0, -0.2, c.w * 0.85, 0.35, c.l * 0.45)), [0.2, 0.35, 0.45], { roughness: 0.1, metal: 0.2 });
      for (const sx of [-0.72, 0.72]) for (const sz of [-1.3, 1.3]) R.cylinder(M4.multiply(_m2, base, M4.compose(_m3, M.v3(sx, 0.32, sz), { x: 0, y: 0, z: Math.PI / 2 }, { x: 0.62, y: 0.24, z: 0.62 })), [0.12, 0.13, 0.14], { roughness: 0.95 });
      for (const sx of [-0.55, 0.55]) R.box(M4.multiply(_m2, base, _t(sx, 0.58, c.l / 2, 0.32, 0.18, 0.08)), [1, 0.95, 0.8], { emissive: night > 0.2 ? 2.5 : 0.4, emissiveColor: [1, 0.9, 0.7] });
      for (const sx of [-0.55, 0.55]) R.box(M4.multiply(_m2, base, _t(sx, 0.58, -c.l / 2, 0.32, 0.16, 0.08)), [1, 0.2, 0.15], { emissive: night > 0.2 ? 1.2 : 0.2, emissiveColor: [1, 0.2, 0.15] });
    }
  },

  /* --------------------------------------------------------------- 工具 */
  /* Minecraft 式可指派快捷欄：配置只存 9 個 key，icon／label 仍由定義表取得 */
  hotbarKeys() {
    if (Array.isArray(this.hotbarLayout) && this.hotbarLayout.length === HOTBAR_KEYS.length) return this.hotbarLayout.slice();
    return defaultHotbarLayout();
  },
  hotbarItems() { return OS.hotbarItems(this.hotbarLayout); },
  hotItem(i) { return findHotbarItem(this.hotbarKeys()[((i % HOTBAR_KEYS.length) + HOTBAR_KEYS.length) % HOTBAR_KEYS.length]); },
  assignHotbar(index, key) {
    const allowed = HOTBAR_KEYS.includes(key) || key === 'smartphone';
    if (!allowed) return false;
    const layout = this.hotbarKeys();
    layout[index] = key;
    this.setHotbarLayout(layout);
    this.save();
    return true;
  },

  selectHotbar(index, silent) {
    const i = ((index % HOTBAR_KEYS.length) + HOTBAR_KEYS.length) % HOTBAR_KEYS.length;
    this.hotIndex = i;
    const key = this.hotItem(i).key;
    if (EQUIP_SLOTS[key]) {
      if (key !== 'rod' && !this.player.hasTool(key)) this.player.equip = 'none';
      else this.player.equip = key;
    }
    if (OS.UI && OS.UI.updateHotbar) OS.UI.updateHotbar(this);
    if (!silent) OS.Audio.ui();
  },

  useSelectedItem() { this.useHotbar(this.hotItem(this.hotIndex).key); },

  cycleEquip() {
    const order = ['rod', 'knife', 'spear', 'harpoon', 'hook', 'none'];
    let i = order.indexOf(this.player.equip || 'none');
    for (let n = 0; n < order.length; n++) {
      i = (i + 1) % order.length;
      const id = order[i];
      if (id === 'none' || this.player.hasTool(id)) {
        this.player.equip = id;
        const slot = this.hotbarKeys().indexOf(id);
        if (slot >= 0) this.hotIndex = slot;
        if (OS.UI && OS.UI.updateHotbar) OS.UI.updateHotbar(this);
        this.toast('裝備：' + (id === 'none' ? '空手' : OS.UI.toolName(id)), 'info');
        return;
      }
    }
  },

  useHotbar(key) { this.useItem(key); },

  // 物品使用回饋：細小粒子往上升，搭配 HUD 的短暫名稱浮字
  itemFeedback(key, ok) {
    if (!ok || !this.particles) return;
    const p = this.player;
    const colors = {
      water: [0.48, 0.86, 1.0], food: [1.0, 0.72, 0.42], crop: [0.5, 1.0, 0.7],
      fishRaw: [0.62, 0.85, 0.95], bandage: [1.0, 0.55, 0.65]
    };
    const c = colors[key];
    if (!c) return;
    const n = key === 'bandage' ? 10 : 14;
    for (let i = 0; i < n; i++) {
      this.particles.ember(p.pos.x + (Math.random() - 0.5) * 1.1,
        p.pos.y + 1.1 + Math.random() * 0.7, p.pos.z + (Math.random() - 0.5) * 1.1, c);
    }
    if (OS.UI && OS.UI.itemPulse) OS.UI.itemPulse(key);
  },

  // 統一的物品使用入口：快捷欄、背包按鈕、手機「使用」都走這裡
  useItem(key) {
    const p = this.player;
    switch (key) {
      case 'water': this.itemFeedback(key, p.drink()); break;
      case 'food': this.itemFeedback(key, p.eat('food')); break;
      case 'crop': this.itemFeedback(key, p.eat('crop')); break;
      case 'fishRaw': this.itemFeedback(key, p.eat('fishRaw')); break;
      case 'bandage': this.itemFeedback(key, p.useBandage()); break;
      case 'flare':
        if (!p.consume('flare', 1)) { this.toast('沒有信號彈。', 'bad'); return; }
        this.blood = Math.max(0, this.blood - 1.2);
        this.fade = Math.min(this.fade, 0.35);
        this.shake(1.2, 1);
        this.toast('信號彈照亮海面，掠食者暫時退開。', 'good');
        for (let i = 0; i < 30; i++) this.particles.ember(p.pos.x, p.pos.y + 2, p.pos.z, [1, 0.35, 0.12]);
        if (OS.UI && OS.UI.itemPulse) OS.UI.itemPulse(key);
        break;
      case 'repairKit':
        if (!p.consume('repairKit', 1)) { this.toast('沒有維修包。', 'bad'); return; }
        // 維修包一次把附近所有受損模組修到滿血，包含被摧毀的底座破洞
        if (this.dungeon && this.dungeon.active) { p.inv.repairKit++; this.toast('副本中無法修理木筏。', 'bad'); return; }
        if (!this.raft || !this.raft.allInstances) { p.inv.repairKit++; return; }
        let fixed = 0, holes = 0, fixedCars = 0;
        for (const inst of this.raft.allInstances()) {
          if (!inst.maxHp || inst.hp >= inst.maxHp - 0.5) continue;
          const w = this.raft.worldPos(inst.gx, inst.gz, 0);
          if (M.dist(p.pos.x, p.pos.z, w.x, w.z) > 16) continue;
          if (inst.destroyed) holes++;
          if (inst.layer === 'foundation' && this.raft.repairFoundation) this.raft.repairFoundation(inst, inst.maxHp);
          else { inst.hp = inst.maxHp; this.raft.dirty = true; }
          fixed++;
        }
        for (const c of (this.groundBuilds || [])) {
          if (!OS.isCarBuildType(c.type)) continue;
          const maxHp = (OS.GROUND_MODULES[c.type] && OS.GROUND_MODULES[c.type].hp) || 260;
          if ((c.hp || maxHp) >= maxHp - 0.5) continue;
          if (M.dist(p.pos.x, p.pos.z, c.x, c.z) > 16) continue;
          c.hp = maxHp;
          fixedCars++;
        }
        if (this.submarine && this.submarine.hp < (this.submarine.maxHp || 220) && M.dist(p.pos.x, p.pos.z, this.submarine.x, this.submarine.z) < 18) { this.submarine.hp = this.submarine.maxHp || 220; fixedCars++; }
        if (this.plane && this.plane.hp < (this.plane.maxHp || 500) && M.dist(p.pos.x, p.pos.z, this.plane.x, this.plane.z) < 20) { this.plane.hp = this.plane.maxHp || 500; fixedCars++; }
        if (!fixed && !fixedCars) { p.inv.repairKit++; this.toast('附近沒有受損的船體或載具。', 'info'); return; }
        this.raft.dirty = true;
        this.shake(0.2, 0.3);
        const parts = [];
        if (fixed) parts.push('修復了 ' + fixed + ' 處船體' + (holes ? '（含 ' + holes + ' 個破洞）' : ''));
        if (fixedCars) parts.push('修復了 ' + fixedCars + ' 台附近載具');
        this.toast('維修包' + parts.join('，') + '。', 'good');
        for (let i = 0; i < 20; i++) this.particles.ember(p.pos.x, p.pos.y + 1, p.pos.z, [0.9, 0.75, 0.4]);
        OS.Audio.thud();
        if (OS.UI && OS.UI.itemPulse) OS.UI.itemPulse(key);
        break;
      case 'submarine':
        if (this.submarine) { this.toast('潛水艇已在海面上。', 'info'); return; }
        if (!p.consume('submarine', 1)) { this.toast('沒有潛水艇，請先在工作檯製作。', 'bad'); return; }
        this.spawnSubmarine();
        if (OS.UI && OS.UI.itemPulse) OS.UI.itemPulse(key);
        break;
      case 'depthCharge':
        if (!p.consume('depthCharge', 1)) { this.toast('沒有深水炸彈。', 'bad'); return; }
        // 對附近水下掠食者造成大量傷害，並暫時壓低血水
        let hit = 0;
        const cx = p.pos.x, cz = p.pos.z;
        for (const s of (this.sharks || [])) {
          if (s.dead || !s.pos) continue;
          if (M.dist(cx, cz, s.pos.x, s.pos.z) < 26) {
            if (s.hurt) s.hurt(140, this); else s.hp = (s.hp || 100) - 140;
            hit++;
          }
        }
        if (this.leviathan && this.leviathan.pos &&
            M.dist(cx, cz, this.leviathan.pos.x, this.leviathan.pos.z) < 40) {
          this.leviathan.hp = (this.leviathan.hp || 1000) - 260;
          hit++;
        }
        this.blood = Math.max(0, this.blood - 1.5);
        this.shake(1.6, 1.2);
        this.fade = Math.min(this.fade, 0.4);
        this.toast(hit ? ('深水炸彈爆開，重創 ' + hit + ' 隻掠食者！') : '深水炸彈在遠處悶響。', hit ? 'good' : 'info');
        for (let i = 0; i < 60; i++) {
          this.particles.splash(cx + (Math.random() - 0.5) * 6, p.pos.y, cz + (Math.random() - 0.5) * 6,
            4, [0.85, 0.92, 1.0], 2.4);
        }
        OS.Audio.thunder();
        if (OS.UI && OS.UI.itemPulse) OS.UI.itemPulse(key);
        break;
      case 'fuel':
        // 燃料本身就是油箱存量（快艇／舷外機直接從 player.inv.fuel 消耗）
        // 這裡不再扣 1 再補 40，避免無意義的自我循環；改為明確提示其被動用途
        if ((p.inv.fuel || 0) <= 0) { this.toast('沒有燃料。可用塑膠與布料合成。', 'bad'); return; }
        this.toast('燃料充足（' + Math.round(p.inv.fuel) + '）：駕駛快艇時會自動消耗。', 'info');
        break;
      case 'smartphone':
        if (!p.inv.smartphone && !(this.prog && this.prog.catalog && this.prog.catalog.owned && this.prog.catalog.owned.smartphone)) {
          this.toast('你還沒有智慧型手機，可在商城以 ◈ 50,000 購買。', 'bad'); return;
        }
        p.inv.smartphone = 1;
        if (OS.UI && OS.UI.openPhone) OS.UI.openPhone();
        break;
      case 'rod':
      case 'knife':
      case 'spear':
      case 'harpoon':
      case 'hook':
        if (key !== 'rod' && key !== 'knife' && !p.hasTool(key)) { this.toast('先合成' + OS.UI.toolName(key) + '。', 'bad'); return; }
        p.equip = key;
        this.toast('手持' + OS.UI.toolName(key), 'info');
        if (OS.UI && OS.UI.itemPulse) OS.UI.itemPulse(key);
        break;
      default:
        this.toast('「' + (OS.ITEM_NAME[key] || key) + '」不能直接使用。', 'info');
        return;
    }
    OS.Audio.ui();
  },

  /* 攻擊裝備共用數值：左鍵優先判定、實際攻擊與 HUD 都用同一份 */
  attackSpec() {
    const p = this.player, eq = p.equip;
    if (eq === 'knife' && p.hasTool('knife')) {
      const ks = OS.Progression.knifeStats(this.prog ? this.prog.knifeTier : 1);
      return { dmg: ks.dmg, range: ks.reach, cd: ks.cd, minDot: 0.66, label: '小刀揮砍' };
    }
    if (eq === 'rod' && p.hasTool('rod')) return { dmg: 11, range: 4.6, cd: 0.46, minDot: 0.68, label: '釣竿敲擊' };
    if (eq === 'spear' && p.hasTool('spear')) return { dmg: 28, range: 5.8, cd: 0.65, minDot: 0.68, label: '魚叉刺擊' };
    if (eq === 'harpoon' && p.hasTool('harpoon')) return { dmg: 58, range: 20, cd: 0.8, minDot: 0.82, label: '魚叉槍射擊' };
    if (eq === 'hook' && p.hasTool('hook')) return { dmg: 12, range: 4.8, cd: 0.5, minDot: 0.68, label: '撈取鉤揮擊' };
    return { dmg: 8, range: 4.2, cd: 0.42, minDot: 0.68, label: '空手揮擊' };
  },

  /* 鯊魚是否在揮擊方向上；供左鍵優先攻擊與 HUD 使用 */
  sharkInSight(range, minDot) {
    const p = this.player, dir = p.lookDir();
    let best = null, bd = range;
    for (const s of this.sharks) {
      if (s.dead) continue;
      // 用玩家身體位置量水平距離，避免 camPos 高出水面 2–3 m 時「看得到卻打不到」
      const d = M.dist(p.pos.x, p.pos.z, s.pos.x, s.pos.z);
      if (d >= bd || Math.abs(s.pos.y - p.pos.y) > 5) continue;
      const to = M.vnorm(M.vsub(s.pos, p.camPos));
      if (M.vdot(to, dir) > (minDot || 0.82)) { bd = d; best = s; }
    }
    return best;
  },

  attack() {
    if (this.attackCd > 0 || this.player.dead) return false;
    const p = this.player;
    const spec = this.attackSpec();
    const dmg = spec.dmg, range = spec.range, label = spec.label;
    this.attackCd = spec.cd;
    this.swing = this.swingLen;
    const dir = p.lookDir();
    const best = this.sharkInSight(range, spec.minDot);
    if (best) {
      best.hurt(dmg, this);
      this.hitFlash = 0.18;
      if (OS.UI && OS.UI.hitMarker) OS.UI.hitMarker();
      this.shake(0.5, 0.25);
      OS.Audio.bite();
      this.blood = Math.min(3, this.blood + 0.3);
      this.toast(label + '命中鯊魚！', 'good');
    } else {
      if (range > 8) {
        this.particles.splash(p.camPos.x + dir.x * 6, OS.Waves.height(p.camPos.x, p.camPos.z), p.camPos.z + dir.z * 6, 6, [0.8, 0.9, 1]);
        OS.Audio.splash(0.2);
      } else OS.Audio.thud();
    }
    if (this.leviathan && M.vlen(M.vsub(this.leviathan.pos, p.camPos)) < range * 1.4) {
      this.toast('魚叉根本刺不穿牠的皮。', 'bad');
    }
    return true;
  },

  onSharkKilled(shark) {
    this.blood = Math.min(3, this.blood + 1.2);
    this.addCoins(10, true);
    this.toast('擊斃鯊魚，獲得 10 金幣。血水會引來更多掠食者。', 'good');
    this.player.inv.fishRaw = (this.player.inv.fishRaw || 0) + 3;
    this.stats.sharksKilled++;
  },

  /* --------------------------------------------------------------- 畫面 */
  renderEntities(R) {
    const p = this.player;

    // 副本：完全封閉的競技場，跳過海上世界與海上 HUD 物件
    if (this.dungeon && this.dungeon.active) {
      this.dungeon.render(R, this);
      this.drawHand(R, p);
      return;
    }

    // 木筏燈光：跟著木筏一起移動／旋轉，不再固定在世界原點
    if (OS.Weather.night > 0.35 && this.raft.stores.power > 0.4) {
      const rm = this.raft.modelMatrix();
      for (const l of this.raft.lights) {
        if (l.power === false) continue;
        const local = M4.compose(M4.create(), M.v3(l.x, l.y, l.z), { x: 0, y: 0, z: 0 }, { x: 0.18, y: 0.18, z: 0.18 });
        const col = l.c || [1, 0.82, 0.55];
        R.sphere(M4.multiply(_m, rm, local), col, { emissive: 4.5, emissiveColor: col, wetness: 0 });
      }
    }

    // 海上庇護所
    for (const s of this.shelters) {
      s.render(R);
      for (const l of s.lights) {
        M4.compose(_m3, M.v3(l.x, l.y, l.z), { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 });
        const col = l.c || [1, 0.86, 0.52];
        R.sphere(M4.multiply(_m, s.base, _m3), col,
          { emissive: l.p === undefined ? 4.2 : l.p, emissiveColor: col, wetness: 0 });
      }
    }

    // 島嶼營地設施（營火／營地燈／木棧板）
    this.drawGroundBuilds(R);
    // 每台釣魚機獨立的拋線／等待／收線動畫
    this.drawAutoFisherLines(R);
    this.drawTrafficCars(R);

    // 漂流物
    for (const d of this.debris.items) {
      if (d.collected) continue;
      const s = d.type.size;
      const m = M4.compose(_m, d.pos, { x: Math.sin(d.phase * 0.8) * 0.12, y: d.rot, z: Math.cos(d.phase * 0.7) * 0.1 }, { x: s[0], y: s[1], z: s[2] });
      if (d.type.kind === 'barrel' || d.type.kind === 'buoy') R.cylinder(m, d.type.color, { wetness: 1, roughness: 0.4 });
      else R.box(m, d.type.color, { wetness: 1 });
    }

    // 戰利品：各自相位漂浮、慢速旋轉與微微傾斜，自發光也會隨呼吸起伏
    for (const l of OS.World.loot) {
      if (l.taken) continue;
      const bob = l.pos.y - l.baseY;
      const glow = 0.5 + 0.5 * Math.sin(l.phase * 2.1);
      const rot = { x: l.tilt || 0, y: l.rot || 0, z: -(l.tilt || 0) * 0.6 };
      const m = M4.compose(_m, M.v3(l.pos.x, l.pos.y + 0.35, l.pos.z), rot, { x: 0.7, y: 0.7, z: 0.7 });
      if (l.kind === 'beacon') {
        R.cylinder(m, [0.4, 0.42, 0.45], { metal: 0.7, roughness: 0.4 });
        R.sphere(M4.compose(_m2, M.v3(l.pos.x, l.pos.y + 0.9 + bob, l.pos.z), { x: 0, y: 0, z: 0 }, { x: 0.25 + glow * 0.03, y: 0.25 + glow * 0.03, z: 0.25 + glow * 0.03 }), [1, 0.3, 0.2], { emissive: 2.4 + glow * 1.4, emissiveColor: [1, 0.25, 0.15] });
      } else if (l.kind === 'safe') {
        R.box(m, [0.30, 0.32, 0.33], { metal: 0.6, roughness: 0.5 });
      } else if (l.kind === 'alloy' || l.kind === 'blueprint') {
        R.box(m, [0.55, 0.60, 0.65], { metal: 0.9, roughness: 0.25, emissive: 0.18 + glow * 0.16, emissiveColor: [0.3, 0.7, 0.9] });
      } else {
        R.box(m, [0.45, 0.32, 0.18], { roughness: 0.85 });
      }
    }

    // 水下遺骸標記：未搜索遺骸在海面上方顯示微弱信標
    if (OS.World.wrecks) {
      const wc = this.prog.wreckCodex || {};
      for (const w of OS.World.wrecks) {
        const rec = wc[w.id];
        const discovered = !!(rec && rec.discovered);
        const looted = !!(rec && rec.looted) || w.looted;
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.2 + w.x * 0.01);
        if (!looted) {
          const col = discovered ? [0.35, 0.85, 1.0] : [1.0, 0.75, 0.35];
          R.sphere(M4.compose(_m, M.v3(w.x, 1.2 + pulse * 0.4, w.z), {x:0,y:0,z:0}, {x:0.35,y:0.35,z:0.35}), col,
            { emissive: discovered ? 1.8 + pulse : 2.8 + pulse * 1.2, emissiveColor: col, wetness: 1 });
        }
        // 水下遺骸本體發光輪廓（近距離更容易看見）
        const d2 = M.dist(p.pos.x, p.pos.z, w.x, w.z);
        if (d2 < 120) {
          const e = looted ? 0.08 : 0.22 + pulse * 0.08;
          R.sphere(M4.compose(_m, M.v3(w.x, w.y + 2.5, w.z), {x:0,y:0,z:0}, {x:0.6,y:0.6,z:0.6}),
            [0.25,0.65,0.85], { emissive: e, emissiveColor: [0.25,0.65,0.85], wetness: 1 });
        }
      }
    }

    // 島嶼地產標記：未購買地產顯示紫色信標，已擁有顯示綠色淡光
    if (OS.World.properties) {
      const owned = this.prog.islandProps || {};
      for (const pr of OS.World.properties) {
        const isOwned = !!owned[pr.id] || pr.owned;
        const d2 = M.dist(p.pos.x, p.pos.z, pr.x, pr.z);
        if (d2 > 220) continue;
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 1.8 + pr.x * 0.02);
        const col = isOwned ? [0.35, 0.95, 0.55] : [0.78, 0.45, 1.0];
        const e = isOwned ? 0.7 + pulse * 0.25 : 1.8 + pulse * 0.8;
        R.sphere(M4.compose(_m, M.v3(pr.x, pr.y + 2.2 + pulse * 0.25, pr.z), {x:0,y:0,z:0}, {x:0.28,y:0.28,z:0.28}), col,
          { emissive: e, emissiveColor: col, wetness: 0 });
      }
    }

    // 漂流者
    if (this.drifter) this.drawDrifter(R, this.drifter);

    // 船隻（豪華郵輪/遊輪由獨立 mesh 繪製）
    const _drawBoats = this.boats && this.boats.length ? this.boats : (this.boat ? [this.boat] : []);
    for (const b of _drawBoats) {
      if (!b || b.isCruise()) continue;
      const s = b.scale ? b.scale() : 1;
      const m = M4.compose(_m, M.v3(b.pos.x, b.pos.y, b.pos.z), { x: b.pitch, y: b.rot, z: b.roll }, { x: s, y: s, z: s });
      const spec = b.spec();
      const hullCol = spec.electric ? [0.22,0.24,0.28] : [0.62, 0.46, 0.28];
      const deckCol = spec.electric ? [0.32,0.34,0.38] : [0.52, 0.38, 0.22];
      // hull
      R.box(M4.multiply(_m2, m, _t(0, 0.12, 0, 2.0, 0.75, 4.8)), hullCol, { roughness: spec.electric?0.35:0.72, metal: spec.electric?0.45:0.05, wetness: 1 });
      R.box(M4.multiply(_m2, m, _t(0, 0.52, -0.15, 1.7, 0.22, 3.6)), deckCol, { roughness: 0.75 });
      R.box(M4.multiply(_m2, m, _t(0, 0.78, -0.7, 0.55, 0.55, 0.95)), [0.35, 0.28, 0.20], { roughness: 0.6 });
      // bow
      R.box(M4.multiply(_m2, m, _t(0, 0.18, 2.5, 1.2, 0.55, 0.8)), hullCol, { roughness: 0.6, metal: spec.electric?0.4:0.05, wetness: 1 });
      if (b.tier >= 3) { // sail
        R.box(M4.multiply(_m2, m, _t(0, 1.6, 0.2, 0.07, 1.9, 0.07)), [0.55, 0.42, 0.24], { roughness: 0.8 });
        R.box(M4.multiply(_m2, m, _t(0, 1.6, 0.2, 0.04, 1.3, 1.6)), [0.90, 0.88, 0.80], { roughness: 0.9 });
      }
      if (b.tier >= 4) { // motor
        R.box(M4.multiply(_m2, m, _t(0, 0.55, -2.6, 0.4, 0.65, 0.4)), [0.2, 0.2, 0.22], { metal: 0.75, roughness: 0.35 });
      }
      if (spec.electric) {
        R.box(M4.multiply(_m2, m, _t(0, 0.65, -2.5, 0.55, 0.45, 0.55)), [0.15,0.55,0.95], { metal: 0.6, roughness: 0.2, emissive: 0.8, emissiveColor: [0.2,0.7,1.0] });
        R.box(M4.multiply(_m2, m, _t(0.75, 0.35, 0.8, 0.12, 0.12, 1.4)), [0.12,0.12,0.14], { metal: 0.8, roughness: 0.2 });
        R.box(M4.multiply(_m2, m, _t(-0.75, 0.35, 0.8, 0.12, 0.12, 1.4)), [0.12,0.12,0.14], { metal: 0.8, roughness: 0.2 });
      }
      // oars for rowable boats
      if (spec.row) {
        for (const side of [-1, 1]) {
          const stroke = b.paddling ? Math.sin(b.paddlePhase + (side > 0 ? Math.PI : 0)) : 0;
          const local = M4.compose(M4.create(), M.v3(side * 1.1, 0.48, -0.15), { x: stroke * 0.55, y: side * 0.16, z: side * 0.3 + stroke * 0.18 }, { x: 1, y: 1, z: 1 });
          R.box(M4.multiply(_m2, m, M4.multiply(M4.create(), local, _t(0, 0, 0.75, 0.05, 0.05, 1.6))), [0.42, 0.30, 0.16], { roughness: 0.85 });
          R.box(M4.multiply(_m2, m, M4.multiply(M4.create(), local, _t(0, 0, 1.6, 0.24, 0.05, 0.55))), [0.36, 0.28, 0.16], { roughness: 0.85 });
        }
      }
    }

    // 潛水艇
    if (this.submarine) {
      const s = this.submarine;
      const sm = M4.compose(_m, M.v3(s.x, s.y, s.z), { x: 0, y: s.rot, z: 0 }, { x: 1, y: 1, z: 1 });
      const sPart = (x,y,z,rx,ry,rz,sx,sy,sz) => M4.multiply(_m2, sm, M4.compose(M4.create(), M.v3(x,y,z), {x:rx,y:ry,z:rz}, {x:sx,y:sy,z:sz}));
      // hull - cylinder along Z
      R.cylinder(sPart(0, 0, 0, Math.PI/2, 0, 0, 1.35, 5.4, 1.35), [0.82,0.74,0.30], { metal: 0.45, roughness: 0.38, wetness: 1 });
      R.sphere(sPart(0, 0, 2.7, 0,0,0, 1.32,1.32,1.5), [0.78,0.70,0.28], { metal: 0.45, roughness: 0.38, wetness: 1 });
      R.sphere(sPart(0, 0, -2.7, 0,0,0, 1.32,1.32,1.5), [0.74,0.66,0.26], { metal: 0.45, roughness: 0.4, wetness: 1 });
      // conning tower
      R.box(sPart(0, 1.0, -0.1, 0,0,0, 1.1,0.8,1.8), [0.70,0.64,0.26], { metal: 0.4, roughness: 0.45, wetness: 1 });
      R.box(sPart(0, 1.45, 0.15, 0,0,0, 0.7,0.35,0.9), [0.28,0.58,0.72], { emissive: 0.25, emissiveColor: [0.25,0.7,0.9], roughness: 0.15, metal: 0.1 });
      // tail fins
      R.box(sPart(0, 0.0, -3.35, 0,0,0, 0.16,1.6,0.9), [0.62,0.56,0.24], { metal: 0.45, roughness: 0.45 });
      R.box(sPart(0, 0.0, -3.35, 0,0,0, 1.6,0.16,0.9), [0.62,0.56,0.24], { metal: 0.45, roughness: 0.45 });
      // propeller
      R.cylinder(sPart(0, 0, -3.95, Math.PI/2, 0, 0, 0.18,0.25,0.18), [0.55,0.55,0.58], { metal: 0.8, roughness: 0.25 });
      R.box(sPart(0, 0.35, -4.0, 0,0,0, 0.08,0.55,0.12), [0.60,0.60,0.62], { metal: 0.8, roughness: 0.25 });
      R.box(sPart(0, -0.35, -4.0, 0,0,0, 0.08,0.55,0.12), [0.60,0.60,0.62], { metal: 0.8, roughness: 0.25 });
      // portholes
      for (const pz of [-1.4, -0.4, 0.6, 1.6]) {
        R.sphere(sPart(0.95, 0.1, pz, 0,0,0, 0.16,0.16,0.08), [0.45,0.75,0.85], { emissive: 0.3, emissiveColor: [0.3,0.7,0.9], roughness: 0.1 });
        R.sphere(sPart(-0.95, 0.1, pz, 0,0,0, 0.16,0.16,0.08), [0.45,0.75,0.85], { emissive: 0.3, emissiveColor: [0.3,0.7,0.9], roughness: 0.1 });
      }
      // headlight
      R.sphere(sPart(0, -0.15, 3.35, 0,0,0, 0.18,0.18,0.12), [1.0,0.95,0.75], { emissive: 2.5, emissiveColor: [1.0,0.95,0.7] });
    }

    // 戰鬥機
    if (this.plane) {
      const pl = this.plane;
      const pm = M4.compose(_m, M.v3(pl.x, pl.y, pl.z), { x: pl.pitch || 0, y: pl.rot, z: 0 }, { x: 1, y: 1, z: 1 });
      const pPart = (x,y,z,rx,ry,rz,sx,sy,sz) => M4.multiply(_m2, pm, M4.compose(M4.create(), M.v3(x,y,z), {x:rx,y:ry,z:rz}, {x:sx,y:sy,z:sz}));
      const body = [0.52,0.56,0.60], dark = [0.22,0.24,0.28], glass = [0.35,0.72,0.95], accent = [0.85,0.22,0.18];
      // fuselage
      R.cylinder(pPart(0, 0, 0, Math.PI/2, 0, 0, 0.72, 8.8, 0.72), body, { metal: 0.55, roughness: 0.32 });
      R.sphere(pPart(0, 0, 4.5, 0,0,0, 0.70,0.62,1.8), body, { metal: 0.55, roughness: 0.32 });
      R.sphere(pPart(0, 0.05, -4.4, 0,0,0, 0.62,0.55,1.4), body, { metal: 0.55, roughness: 0.34 });
      // cockpit
      R.sphere(pPart(0, 0.55, 1.6, -0.15,0,0, 0.52,0.42,1.15), glass, { emissive: 0.35, emissiveColor: [0.25,0.65,0.95], roughness: 0.08, metal: 0.1, wetness: 0.2 });
      R.box(pPart(0, 0.38, 1.55, -0.1,0,0, 0.85,0.18,1.8), dark, { metal: 0.6, roughness: 0.3 });
      // wings
      R.box(pPart(0, -0.05, -0.2, 0,0,0, 7.8,0.14,2.1), body, { metal: 0.5, roughness: 0.35 });
      R.box(pPart(0, -0.05, -0.2, 0,0,0, 7.9,0.08,1.2), dark, { metal: 0.45, roughness: 0.4 });
      // wing tips
      R.box(pPart(3.85, 0.02, -0.25, 0,0,0.08, 0.18,0.22,1.2), accent, { emissive: 0.25, emissiveColor: accent, roughness: 0.4 });
      R.box(pPart(-3.85, 0.02, -0.25, 0,0,-0.08, 0.18,0.22,1.2), accent, { emissive: 0.25, emissiveColor: accent, roughness: 0.4 });
      // tail
      R.box(pPart(0, 0.75, -3.8, -0.12,0,0, 0.12,1.45,1.2), body, { metal: 0.5, roughness: 0.35 });
      R.box(pPart(1.35, 0.15, -3.9, 0,0,0.35, 2.4,0.12,1.0), body, { metal: 0.5, roughness: 0.35 });
      R.box(pPart(-1.35, 0.15, -3.9, 0,0,-0.35, 2.4,0.12,1.0), body, { metal: 0.5, roughness: 0.35 });
      // engine / exhaust
      R.cylinder(pPart(0.55, -0.05, -4.7, Math.PI/2, 0, 0, 0.34,0.9,0.34), dark, { metal: 0.75, roughness: 0.25 });
      R.cylinder(pPart(-0.55, -0.05, -4.7, Math.PI/2, 0, 0, 0.34,0.9,0.34), dark, { metal: 0.75, roughness: 0.25 });
      const thrust = M.clamp((pl.speed || 0) / 50, 0, 1);
      if (thrust > 0.02) {
        const ec = [1.0, 0.55 + thrust*0.25, 0.18];
        R.sphere(pPart(0.55, -0.05, -5.25, 0,0,0, 0.22,0.22,0.35+thrust*0.45), ec, { emissive: 2.5 + thrust*3.5, emissiveColor: ec });
        R.sphere(pPart(-0.55, -0.05, -5.25, 0,0,0, 0.22,0.22,0.35+thrust*0.45), ec, { emissive: 2.5 + thrust*3.5, emissiveColor: ec });
      }
      // landing gear hint when grounded
      if (pl.grounded) {
        R.cylinder(pPart(0.9, -0.72, 0.6, 0,0,0, 0.08,0.55,0.08), dark, { metal: 0.7, roughness: 0.35 });
        R.cylinder(pPart(-0.9, -0.72, 0.6, 0,0,0, 0.08,0.55,0.08), dark, { metal: 0.7, roughness: 0.35 });
        R.cylinder(pPart(0, -0.72, 2.8, 0,0,0, 0.07,0.5,0.07), dark, { metal: 0.7, roughness: 0.35 });
        R.sphere(pPart(0.9, -1.02, 0.6, 0,0,0, 0.18,0.18,0.12), [0.12,0.12,0.12], { roughness: 0.9 });
        R.sphere(pPart(-0.9, -1.02, 0.6, 0,0,0, 0.18,0.18,0.12), [0.12,0.12,0.12], { roughness: 0.9 });
        R.sphere(pPart(0, -1.0, 2.8, 0,0,0, 0.14,0.14,0.1), [0.12,0.12,0.12], { roughness: 0.9 });
      }
    }

    // 鯊魚
    for (const s of this.sharks) this.drawShark(R, s, false);
    if (this.phantom) this.drawShark(R, this.phantom.shark, true);
    if (this.leviathan) this.drawShark(R, this.leviathan, true, true);

    // 魚群
    for (const f of this.fish) this.drawFish(R, f);

    // 海鳥
    for (const b of this.birds.list) {
      const m = M4.compose(_m, b.pos, { x: 0, y: b.phase * 2, z: Math.sin(b.phase * 6) * 0.25 }, { x: 1, y: 1, z: 1 });
      R.box(M4.multiply(_m2, m, _t(0, 0, 0, 1.6, 0.08, 0.25)), [0.9, 0.9, 0.86], {});
    }

    // 撈取鉤
    if (this.hook.state !== 'idle') {
      const m = M4.compose(_m, this.hook.pos, { x: 0, y: 0, z: 0 }, { x: 0.16, y: 0.16, z: 0.16 });
      R.sphere(m, [0.7, 0.72, 0.75], { metal: 0.8, roughness: 0.3 });
    }
    // 浮標與釣線：拋竿飛行 / 等待 / 咬鉤 / 搏鬥都可見
    const fs = this.fishing.state;
    if (fs === 'cast' || fs === 'wait' || fs === 'bite' || fs === 'fight') {
      const f = this.fishing, b = f.bobber;
      // 竿尖：第一人稱視角前方偏下，隨相機移動，看起來就像從手上延伸出去
      const d = p.lookDir();
      const upv = M.v3(0, 1, 0);
      const rv = M.vnorm(M.vcross(d, upv));
      const uuv = M.vcross(rv, d);
      // 高階竿視覺上更長，線色也隨材質改變（碳纖維／深藍編織／發光）
      const rodTier = this.prog ? this.prog.rodTier : 1;
      const rodVis = (OS.Progression && OS.Progression.rodVisual)
        ? OS.Progression.rodVisual(rodTier) : null;
      const rodReach = (this.prog && OS.Progression.rodStats)
        ? (OS.Progression.rodStats(rodTier).reach || 0) : 0;
      const tipDist = 1.05 + rodReach * 0.012;
      const tip = M.vadd(M.vadd(M.vadd(p.camPos, M.vmul(d, tipDist)), M.vmul(rv, 0.16)), M.vmul(uuv, -0.12));
      // 張力越大線越繃直；放空時明顯下垂
      const taut = fs === 'fight' ? M.clamp(f.tension || 0.3, 0, 1)
        : (fs === 'bite' ? 0.7 : (fs === 'cast' ? 0.55 : 0.25));
      const sag = (1 - taut) * Math.min(2.4, M.dist(tip.x, tip.z, b.x, b.z) * 0.12);
      const mid = M.v3((tip.x + b.x) / 2, (tip.y + b.y) / 2 - sag, (tip.z + b.z) / 2);
      const lineCol = (rodVis && rodVis.line) || [0.86, 0.92, 0.95];
      const lineR = Math.max(0.007, 0.012 - rodTier * 0.0004);
      const lineOpt = { roughness: 0.6, wetness: 0.5, emissive: rodTier >= 10 ? 0.35 : 0, emissiveColor: lineCol };
      R.cylinder(_line(_m, tip, mid, lineR), lineCol, lineOpt);
      R.cylinder(_line(_m2, mid, b, lineR), lineCol, lineOpt);
      // 咬鉤與搏鬥時線泛紅，提醒玩家收竿
      if (fs === 'bite' || fs === 'fight') {
        R.cylinder(_line(_m3, mid, b, 0.02), [1, 0.35, 0.2],
          { emissive: 0.6, emissiveColor: [1, 0.2, 0.1], roughness: 0.5 });
      }
      // 浮標本體：咬鉤時下沉抖動
      const bob = (fs === 'bite' || fs === 'fight') ? Math.sin(this.time * 22) * 0.06 : 0;
      const bm = M4.compose(_m, M.v3(b.x, b.y + bob, b.z), { x: 0, y: 0, z: 0 }, { x: 0.14, y: 0.22, z: 0.14 });
      const hot = fs === 'bite' || fs === 'fight';
      R.sphere(bm, hot ? [1, 0.35, 0.22] : [0.92, 0.25, 0.2],
        { emissive: hot ? 1.2 : 0.4, emissiveColor: [1, 0.2, 0.15], roughness: 0.5 });
      // 水面漣漪圈
      const ripple = 0.24 + (this.time % 1) * 0.4;
      R.box(M4.compose(_m2, M.v3(b.x, OS.Waves.height(b.x, b.z) + 0.02, b.z),
        { x: 0, y: this.time * 1.4, z: 0 }, { x: ripple, y: 0.015, z: ripple }),
      [0.75, 0.9, 1.0], { emissive: 0.35, emissiveColor: [0.5, 0.9, 1.0], roughness: 0.4 });
    }

    // 建造預覽（木筏／島嶼共用同一個 this.build）
    if (this.build && this.build.gx !== undefined) {
      const b = this.build;
      const col = b.valid ? [0.15, 1.0, 0.75] : [1.0, 0.25, 0.25];
      const y = (b.ground ? b.y : this.raft.y) + 0.06;
      // 建造網格模組：顯示 2m 對齊格線，方便對準格子
      if (OS.Mods && OS.Mods.active('buildgrid')) {
        const CELL = OS.CELL || 2;
        const gc = b.valid ? [0.15, 0.85, 1.0] : [1.0, 0.35, 0.35];
        const gy = y + 0.09;
        const gm = { emissive: 0.9, emissiveColor: gc, wetness: 0 };
        for (let i = -2; i <= 2; i++) {
          R.box(M4.compose(_m2, M.v3(b.worldX + i * CELL, gy, b.worldZ), { x: 0, y: 0, z: 0 }, { x: 0.035, y: 0.02, z: CELL * 5 }), gc, gm);
          R.box(M4.compose(_m2, M.v3(b.worldX, gy, b.worldZ + i * CELL), { x: 0, y: 0, z: 0 }, { x: CELL * 5, y: 0.02, z: 0.035 }), gc, gm);
        }
      }
      const m = M4.compose(_m, M.v3(b.worldX, y, b.worldZ), { x: 0, y: b.yaw, z: 0 }, { x: OS.CELL * 0.92, y: 0.16, z: OS.CELL * 0.92 });
      R.box(m, col, { emissive: 1.6, emissiveColor: col, wetness: 0 });
      if (b.ground) {
        if (b.type === 'groundLamp') {
          R.cylinder(M4.compose(_m2, M.v3(b.worldX, y + 1.0, b.worldZ), { x: 0, y: 0, z: 0 }, { x: 0.10, y: 2.0, z: 0.10 }), col, { emissive: 0.9, emissiveColor: col, wetness: 0 });
        } else if (b.type === 'campfire') {
          R.sphere(M4.compose(_m2, M.v3(b.worldX, y + 0.55, b.worldZ), { x: 0, y: 0, z: 0 }, { x: 0.34, y: 0.55, z: 0.34 }), col, { emissive: 1.1, emissiveColor: col, wetness: 0 });
        }
      } else if (b.type === 'wall' || b.type === 'roof') {
        const m2 = M4.compose(_m2, M.v3(b.worldX, y + 1.1, b.worldZ), { x: 0, y: b.yaw, z: 0 }, { x: OS.CELL, y: 2.0, z: 0.12 });
        R.box(m2, col, { emissive: 0.7, emissiveColor: col });
      }
    }

    this.drawHand(R, p);
    void R;
  },

  /* 第一人稱手持模型：Minecraft 方塊手 + 工具（含副本專用刀）
     抽出成獨立方法，讓副本畫面也能共用同一套手部與揮擊動畫。 */
  drawHand(R, p) {
    if (p.mode === 'drive' || p.mode === 'plane' || p.mode === 'sub' || p.mode === 'car' || p.mode === 'ship') return;
    const d = p.lookDir();
    const right = M.vnorm(M.vcross(d, M.v3(0, 1, 0)));
    const up = M.vcross(right, d);
    const t = this.swing > 0 ? M.clamp(1 - this.swing / this.swingLen, 0, 1) : 0;
    const sw = Math.sin(t * Math.PI);
    // 釣魚竿身動畫：蓄力後仰 → 甩竿前送 → 等待 → 咬鉤抖動 → 搏鬥彎竿
    const fs = this.fishing.state, f = this.fishing;
    let fx = 0, fy = 0, fz = 0, fForward = 0, fDown = 0;
    const ca = M.clamp(this.castAnim || 0, 0, 1);
    if (fs === 'charge') {
      const pw = f.power;
      fx = -0.85 * pw; fDown = -0.05 * pw;
    } else if (fs === 'cast') {
      const k = 1 - ca;                       // 0 → 1，竿由後仰甩到前送
      fx = M.lerp(-1.05, 0.55, k);
      fForward = 0.30 * Math.sin(k * Math.PI);
      fDown = 0.06 * Math.sin(k * Math.PI);
    } else if (fs === 'bite') {
      fx = 0.32 + Math.sin(this.time * 24) * 0.13;
      fy = Math.sin(this.time * 19) * 0.07;
    } else if (fs === 'fight') {
      const ten = M.clamp(f.tension || 0.3, 0, 1);
      fx = -0.22 - ten * 0.5 + Math.sin(this.time * 16) * 0.10 * ten;
      fy = Math.sin(this.time * 11) * 0.14 * ten;
      fz = Math.cos(this.time * 13) * 0.08 * ten;
      fDown = -0.04 * ten;
    }
    const base = M.vadd(M.vadd(p.camPos, M.vmul(d, 0.55 + sw * 0.42 + fForward)), M.vmul(right, 0.28 - sw * 0.14));
    const bp = M.vadd(base, M.vmul(up, -0.26 + sw * 0.2 + fDown));
    const rot = { x: -0.5 + p.pitch * 0.5 - sw * 1.35 + fx, y: p.yaw + 0.3 + fy, z: 0.35 + sw * 0.5 + fz };
    const eq = p.equip || 'none';
    const inDg = !!(this.dungeon && this.dungeon.active);
    // 每個副本有專屬角色外觀：皮膚、袖口與刀身配色隨地圖改變
    const hero = inDg && this.dungeon.map ? this.dungeon.map.hero : null;
    // Minecraft 風格：方塊手掌＋四根方塊手指＋拇指，不用奇怪的圓柱手指
    const skin = hero ? hero.skin : (inDg ? [0.74, 0.55, 0.40] : [0.82, 0.60, 0.42]);
    const sleeve = hero ? hero.sleeve : (inDg ? [0.11, 0.13, 0.18] : [0.14, 0.20, 0.25]);
    const blade = hero ? hero.blade : [0.98, 0.99, 1.0];
    const skinShade = [skin[0] * 0.83, skin[1] * 0.80, skin[2] * 0.74];
    const skinMat = { roughness: 0.92, metal: 0, wetness: inDg ? 0.28 : 0.12 };
    const hand = M4.compose(_m, M.vadd(bp, M.vmul(right, 0.10)), rot, { x: 1, y: 1, z: 1 });
    const hb = (x, y, z, sx, sy, sz, c) =>
      R.box(M4.multiply(_m3, hand, _t(x, y, z, sx, sy, sz)), c || skin, skinMat);
    hb(0, -0.03, -0.17, 0.15, 0.12, 0.20, sleeve);
    hb(0, -0.01, -0.06, 0.13, 0.11, 0.26, skinShade);
    hb(0, 0.01, 0.055, 0.155, 0.10, 0.16);
    for (let f = 0; f < 4; f++) {
      const fx = -0.055 + f * 0.037;
      const fl = (f === 1 || f === 2) ? 0.072 : 0.058;
      hb(fx, 0.042, 0.10, 0.030, 0.075, fl);
    }
    R.box(M4.multiply(_m3, hand, M4.compose(_m2, M.v3(-0.090, 0.012, 0.075), { x: 0, y: 0, z: -0.55 }, M.v3(0.032, 0.075, 0.042))), skin, skinMat);
    if (OS.UI && OS.UI.open === 'phone') {
      if (OS.UI.phoneApp === 'camera' && OS.UI.phoneCameraFullscreen) return; // 全螢幕取景：不遮擋鏡頭視角
      // 3D 手持智慧型手機：強化模型、握持姿勢、螢幕狀態與鏡頭取景動畫
      const tNow = this.time || 0;
      const walk = Math.sin((p.walkPhase || 0) * 1.0) * 0.008 * (p.grounded ? 1 : 0.3);
      const shutterMs = Math.max(0, (OS.UI.phoneShutterUntil || 0) - Date.now());
      const shutter = shutterMs > 0 ? shutterMs / 220 : 0;
      const bob = Math.sin(tNow * 1.8) * 0.004 + Math.sin(tNow * 0.7) * 0.002 + walk * 0.2;
      const sway = Math.cos(tNow * 1.2) * 0.003 + Math.cos((p.walkPhase || 0) * 0.5) * 0.004;
      const phoneRot = { x: rot.x - 0.08 + bob * 0.8 - shutter * 0.05, y: rot.y + sway, z: rot.z - 0.04 + walk * 0.15 };
      const phonePos = M.vadd(bp, M.vadd(M.vmul(up, 0.02 + bob - shutter * 0.008), M.vmul(right, 0.03 + sway)));
      const pm = M4.compose(_m2, phonePos, phoneRot, { x: 1, y: 1, z: 1 });
      const atS = (x,y,z,rx,ry,rz,sx,sy,sz) => M4.multiply(_m3, pm, M4.compose(M4.create(), M.v3(x,y,z), {x:rx,y:ry,z:rz}, {x:sx,y:sy,z:sz}));
      const frame = [0.13, 0.14, 0.16];
      const darkGlass = [0.03, 0.04, 0.06];
      const app = OS.UI.phoneApp || 'home';
      const rec = !!OS.UI._phoneRecording;
      const shotFlash = shutter > 0 ? shutter : 0;
      const screenCol = app === 'camera' ? [0.08 + shotFlash*0.7, 0.12 + shotFlash*0.7, 0.14 + shotFlash*0.7] : [0.06, 0.20, 0.34];
      const screenEm = app === 'camera' ? [0.25 + shotFlash*0.8, 0.75 + shotFlash*0.3, 0.85 + shotFlash*0.2] : [0.18, 0.55, 0.95];
      // 手部握持
      const grip = M4.compose(M4.create(), M.vadd(phonePos, M.vadd(M.vmul(right, -0.01), M.vmul(up, -0.06))), phoneRot, { x: 1, y: 1, z: 1 });
      const atG = (x,y,z,rx,ry,rz,sx,sy,sz,c,mat) => R.box(M4.multiply(_m3, grip, M4.compose(M4.create(), M.v3(x,y,z), {x:rx,y:ry,z:rz}, {x:sx, y:sy, z:sz})), c || skin, mat || skinMat);
      atG(0.00, -0.02, 0.00, 0.2,0.0,0.0, 0.20,0.11,0.18, skinShade);
      atG(-0.095, 0.03, 0.02, 0.2,0.1,-0.4, 0.035,0.10,0.05);
      atG(0.105, 0.01, 0.02, 0.2,-0.1,0.35, 0.035,0.11,0.05);
      // 機身與邊框
      R.box(atS(0.02, 0.10, 0.18, -0.15, 0.1, 0.0, 0.242, 0.462, 0.032), frame, { metal: 0.86, roughness: 0.16 });
      R.box(atS(0.02, 0.10, 0.183, -0.15, 0.1, 0.0, 0.236, 0.456, 0.028), [0.09,0.10,0.12], { metal: 0.68, roughness: 0.24 });
      R.box(atS(0.02, 0.10, 0.164, -0.15, 0.1, 0.0, 0.238, 0.458, 0.010), [0.10,0.11,0.13], { metal: 0.55, roughness: 0.28 });
      // 螢幕
      R.box(atS(0.02, 0.10, 0.199, -0.15, 0.1, 0.0, 0.218, 0.434, 0.006), darkGlass, { roughness: 0.04, metal: 0.12 });
      R.box(atS(0.02, 0.10, 0.202, -0.15, 0.1, 0.0, 0.210, 0.422, 0.003), screenCol, { emissive: 1.25, emissiveColor: screenEm, roughness: 0.03 });
      if (app === 'camera') {
        R.box(atS(0.02, 0.10, 0.204, -0.15, 0.1, 0.0, 0.185, 0.002, 0.001), [0.8,0.95,1.0], { emissive: 0.8, emissiveColor: [0.6,0.9,1.0] });
        R.box(atS(0.02, 0.10, 0.204, -0.15, 0.1, 0.0, 0.002, 0.34, 0.001), [0.8,0.95,1.0], { emissive: 0.8, emissiveColor: [0.6,0.9,1.0] });
        R.box(atS(0.02, 0.10, 0.204, -0.15, 0.1, 0.0, 0.04, 0.04, 0.001), [0.9,1,1], { emissive: 0.6, emissiveColor: [0.7,0.95,1.0] });
        if (rec) R.sphere(atS(0.095, 0.285, 0.204, 0,0,0, 0.010,0.010,0.003), [1,0.2,0.2], { emissive: 2.2, emissiveColor: [1,0.15,0.15] });
      }
      // 動態島/聽筒
      R.box(atS(0.02, 0.292, 0.203, -0.15, 0.1, 0.0, 0.074, 0.018, 0.004), [0.01,0.01,0.015], { roughness: 0.35 });
      R.box(atS(0.02, 0.292, 0.205, -0.15, 0.1, 0.0, 0.040, 0.004, 0.002), [0.12,0.12,0.14], { roughness: 0.5 });
      // 側邊按鍵
      R.box(atS(0.141, 0.19, 0.18, -0.15, 0.1, 0.0, 0.006, 0.060, 0.012), [0.22,0.23,0.25], { metal: 0.75, roughness: 0.22 });
      R.box(atS(-0.101, 0.225, 0.18, -0.15, 0.1, 0.0, 0.006, 0.034, 0.012), [0.22,0.23,0.25], { metal: 0.75, roughness: 0.22 });
      R.box(atS(-0.101, 0.175, 0.18, -0.15, 0.1, 0.0, 0.006, 0.034, 0.012), [0.22,0.23,0.25], { metal: 0.75, roughness: 0.22 });
      // 背面鏡頭模組
      R.box(atS(-0.045, 0.235, 0.162, -0.15, 0.1, 0.0, 0.092, 0.102, 0.014), [0.18,0.19,0.22], { metal: 0.58, roughness: 0.22 });
      for (const [lx,ly,r,em] of [[-0.064,0.257,0.021,0.35],[-0.026,0.257,0.021,0.25],[-0.045,0.220,0.017,0.20]]) {
        R.cylinder(atS(lx, ly, 0.156, -0.15+Math.PI/2, 0.1, 0.0, r*2, 0.012, r*2), [0.10,0.11,0.13], { metal: 0.65, roughness: 0.22 });
        R.sphere(atS(lx, ly, 0.152, 0,0,0, r*0.55, r*0.55, 0.006), [0.12,0.24,0.34], { emissive: em, emissiveColor: [0.25,0.45,0.7], roughness: 0.08 });
      }
      R.sphere(atS(-0.026, 0.220, 0.153, 0,0,0, 0.010,0.010,0.005), [0.95,0.97,1.0], { emissive: rec ? 1.6 : 1.0, emissiveColor: rec ? [1,0.3,0.3] : [0.9,0.95,1.0] });
      return;
    }
    if (eq === 'none') return;
    const m = M4.compose(_m2, bp, rot, { x: 1, y: 1, z: 1 });
    if (eq === 'knife') {
      // 小刀：皮革握柄 + 護手 + 反射刀身 + 刀脊高光，外觀隨升級進化。
      // 副本沿用角色專屬刀色，主世界則讀取小刀等級的配色與長度。
      const kn = this.prog ? (this.prog.knifeTier || 1) : 1;
      const kv = (OS.Progression && OS.Progression.knifeVisual)
        ? OS.Progression.knifeVisual(kn)
        : { blade:[0.72,0.75,0.78], guard:[0.46,0.38,0.26], grip:[0.34,0.24,0.17], glow:0, len:1 };
      const bladeCol = hero ? hero.blade : kv.blade;
      const guardCol = hero ? [0.66, 0.48, 0.20] : kv.guard;
      const gripCol = hero ? [0.24, 0.15, 0.10] : kv.grip;
      const glow = kv.glow || 0;
      const bladeLen = 0.42 * (kv.len || 1);
      const bladeZ = 0.25 + bladeLen * 0.5;
      R.cylinder(M4.multiply(_m3, m, _t(0, -0.02, 0.10, 0.045, 0.30, 0.045)), gripCol, { roughness: 0.88 });
      R.box(M4.multiply(_m3, m, _t(0, 0.00, 0.25, 0.24 + Math.min(kn, 30) * 0.004, 0.045, 0.07)), guardCol,
        { metal: 0.55 + Math.min(kn, 30) * 0.012, roughness: 0.28 });
      R.box(M4.multiply(_m3, m, _t(0, 0.055, bladeZ, 0.015, 0.14, bladeLen)), bladeCol,
        { metal: 0.95, roughness: Math.max(0.06, 0.16 - kn * 0.003) });
      R.box(M4.multiply(_m3, m, _t(0, 0.13, bladeZ, 0.008, 0.02, bladeLen * 0.95)), bladeCol.map(v => v * 0.9),
        { emissive: 0.2 + glow * 0.5, emissiveColor: bladeCol, metal: 0.9, roughness: 0.1 });
      R.box(M4.multiply(_m3, m, _t(0, 0.055, 0.25 + bladeLen + 0.06, 0.008, 0.10, 0.12)), bladeCol,
        { metal: 0.95, roughness: 0.08 });
      // Lv4 起出現血槽與發光刀柄，越高級越亮，一眼就能分辨等級
      if (kn >= 4) {
        R.box(M4.multiply(_m3, m, _t(0.009, 0.055, bladeZ, 0.004, 0.05, bladeLen * 0.7)), [0.92, 0.96, 1.0],
          { emissive: glow * 0.6, emissiveColor: bladeCol, metal: 0.9, roughness: 0.12 });
      }
      if (kn >= 7) {
        const gr = 0.022 + glow * 0.014;
        R.sphere(M4.multiply(_m3, m, _t(0, 0.005, 0.25, gr, gr, gr)), bladeCol,
          { emissive: 0.6 + glow, emissiveColor: bladeCol, metal: 0.8, roughness: 0.15 });
      }
    } else if (eq === 'rod') {
      // 竿身隨等級進化：主色、導環數、捲線器型式、發光與竿長都不同，
      // 讓 Lv.1 舊木竿到 Lv.10 深淵支配者的外觀一眼就能分辨。
      const tier = this.prog ? this.prog.rodTier : 1;
      const rv = (OS.Progression && OS.Progression.rodVisual)
        ? OS.Progression.rodVisual(tier)
        : { shaft:[0.36,0.26,0.16], metal:0, rough:0.86, guides:1, reel:0, glow:0, length:0.9, line:[0.86,0.92,0.95] };
      // 高階竿更硬，搏鬥時彎幅更小
      const stiff = Math.max(0.45, 1 - (tier - 1) * 0.055);
      const bend = (fs === 'bite' || fs === 'fight')
        ? ((0.10 + M.clamp(f.tension || 0.3, 0, 1) * 0.18) + Math.sin(this.time * 20) * 0.035) * stiff : 0;
      const len = 0.9 * (rv.length || 1);
      const tipY = 0.06 - bend;
      const shaftR = 0.055 * (tier >= 8 ? 0.82 : 1);
      R.cylinder(M4.multiply(_m3, m, _t(0, 0, 0.28 + (len - 0.9) * 0.35, shaftR, len, shaftR)), rv.shaft,
        { metal: rv.metal || 0, roughness: rv.rough || 0.8 });
      // Lv2 起加防滑握柄
      if (tier >= 2) {
        R.cylinder(M4.multiply(_m3, m, _t(0, -0.01, 0.10, shaftR * 1.25, 0.28, shaftR * 1.25)),
          [0.20 + tier * 0.008, 0.15 + tier * 0.006, 0.11 + tier * 0.004], { roughness: 0.78 });
      }
      // 捲線器：Lv6 起換成電動馬達
      const reelCol = rv.reel === 2 ? [0.14, 0.18, 0.24] : (tier >= 4 ? [0.40, 0.46, 0.54] : [0.55, 0.60, 0.64]);
      R.cylinder(M4.multiply(_m3, m, _t(0, -0.09, 0.02, 0.13, 0.16, 0.13)), reelCol,
        { metal: 0.7 + Math.min(tier, 10) * 0.02, roughness: Math.max(0.12, 0.32 - tier * 0.015) });
      if (rv.reel === 2) {
        R.cylinder(M4.multiply(_m3, m, _t(0.105, -0.09, 0.02, 0.07, 0.10, 0.07)), [0.22, 0.30, 0.40],
          { metal: 0.85, roughness: 0.2 });
        R.sphere(M4.multiply(_m3, m, _t(0.105, -0.04, 0.02, 0.028, 0.028, 0.028)), [0.35, 0.9, 1.0],
          { emissive: 0.5 + (rv.glow || 0), emissiveColor: [0.2, 0.8, 1.0] });
      }
      // 導環數量隨等級增加：Lv1 一顆 → Lv9/10 六顆
      const gn = rv.guides || 1;
      for (let i = 0; i < gn; i++) {
        const t = (i + 1) / (gn + 1);
        const gz = 0.30 + t * len * 0.70;
        const gy = 0.02 - bend * t * 0.55;
        const gr = 0.085 - t * 0.035;
        R.sphere(M4.multiply(_m3, m, _t(0, gy, gz, gr, gr, gr)),
          tier >= 7 ? [0.86, 0.93, 1.0] : [0.72, 0.76, 0.80],
          { metal: 0.82, roughness: 0.22, emissive: tier >= 9 ? 0.3 : 0, emissiveColor: [0.5, 0.85, 1.0] });
      }
      // 竿尖導線與高階發光珠
      R.box(M4.multiply(_m3, m, _t(0, tipY, 0.28 + len * 0.62, 0.012, 0.16 + len * 0.04, 0.012)),
        rv.line || [0.86, 0.90, 0.94], { metal: 0.3, roughness: 0.4 });
      if (rv.glow > 0) {
        const gz = 0.28 + len * 0.64, gr = 0.04 + rv.glow * 0.035;
        R.sphere(M4.multiply(_m3, m, _t(0, tipY, gz, gr, gr, gr)), [0.65, 0.92, 1.0],
          { emissive: rv.glow, emissiveColor: [0.3, 0.8, 1.0], roughness: 0.2 });
      }
      // 蓄力時捲線器反光
      if (fs === 'charge') {
        R.sphere(M4.multiply(_m3, m, _t(0.10, -0.09, 0.02, 0.03 + f.power * 0.02, 0.06, 0.06)),
          [0.9, 0.95, 1.0], { emissive: 0.3 + f.power * 0.5 + (rv.glow || 0) * 0.4, emissiveColor: [0.6, 0.9, 1.0], metal: 0.9, roughness: 0.2 });
      }
    } else if (eq === 'spear') {
      R.cylinder(M4.multiply(_m3, m, _t(0, 0, 0.18, 0.052, 1.35, 0.052)), [0.38, 0.27, 0.17], { roughness: 0.82 });
      R.cylinder(M4.multiply(_m3, m, _t(0, 0, 0.92, 0.055, 0.28, 0.055)), [0.70, 0.74, 0.78], { metal: 0.85, roughness: 0.22 });
      R.cylinder(M4.multiply(_m3, m, _t(0, 0, 1.12, 0.001, 0.24, 0.001)), [0.86, 0.90, 0.94], { metal: 0.9, roughness: 0.18 });
      R.box(M4.multiply(_m3, m, _t(0.07, 0, 0.98, 0.09, 0.018, 0.16)), [0.55, 0.58, 0.60], { metal: 0.7, roughness: 0.35 });
    } else if (eq === 'hook') {
      R.box(M4.multiply(_m3, m, _t(0, 0, 0.12, 0.14, 0.12, 0.7)), [0.50, 0.44, 0.34], { metal: 0.7, roughness: 0.45 });
      R.cylinder(M4.multiply(_m3, m, _t(0, 0, 0.58, 0.018, 0.55, 0.018)), [0.72, 0.75, 0.78], { metal: 0.85, roughness: 0.3 });
      R.sphere(M4.multiply(_m3, m, _t(0, 0, 0.86, 0.11, 0.11, 0.11)), [0.80, 0.84, 0.86], { metal: 0.9, roughness: 0.22 });
    } else {
      // 魚叉槍：機匣 + 雙叉尖 + 握把
      R.box(M4.multiply(_m3, m, _t(0, 0, 0.16, 0.15, 0.16, 0.72)), [0.28, 0.31, 0.34], { metal: 0.7, roughness: 0.4 });
      R.box(M4.multiply(_m3, m, _t(0, -0.14, -0.02, 0.10, 0.24, 0.12)), [0.22, 0.20, 0.18], { roughness: 0.8 });
      R.cylinder(M4.multiply(_m3, m, _t(-0.045, 0, 0.68, 0.022, 0.42, 0.022)), [0.78, 0.82, 0.86], { metal: 0.85, roughness: 0.25 });
      R.cylinder(M4.multiply(_m3, m, _t(0.045, 0, 0.68, 0.022, 0.42, 0.022)), [0.78, 0.82, 0.86], { metal: 0.85, roughness: 0.25 });
    }
  },

  // 每台自動釣魚機依照自己的 afTimer／afPhase 播放拋線、等待、收線
  drawAutoFisherLines(R) {
    const raft = this.raft;
    if (!raft || !raft.allInstances || !OS.Waves) return;
    const rm = raft.modelMatrix();
    const ppos = this.player.pos;
    const zero = M.v3(0, 0, 0);
    const one = { x: 1, y: 1, z: 1 };
    for (const inst of raft.allInstances()) {
      if (inst.type !== 'autoFisher' || inst.destroyed) continue;
      const lv = M.clamp(Math.round(inst.afLevel || 1), 1, 6);
      const def = (OS.AUTO_FISHER_LEVELS || [])[lv];
      if (!def) continue;
      const cycle = Math.max(1, def.interval || 20);
      const raw = ((inst.afTimer || 0) / cycle + (inst.afPhase || 0)) % 1;
      const phase = raw < 0 ? raw + 1 : raw;
      // 0~18% 拋線、18~82% 等待、82~100% 收線
      let reach, arc = 0, sag = 0.55;
      if (phase < 0.18) {
        reach = phase / 0.18;
        arc = Math.sin(reach * Math.PI) * 1.1;
        sag = 0.15 + (1 - reach) * 0.2;
      } else if (phase < 0.82) {
        reach = 1;
      } else {
        const u = (phase - 0.82) / 0.18;
        reach = 1 - u;
        arc = Math.sin(u * Math.PI) * 0.55;
        sag = 0.12 + (1 - reach) * 0.18;
      }
      M4.compose(_afLocal, M.v3(0, 1.72, 0.62), zero, one);
      M4.multiply(_afBase, rm, _afLocal);
      M4.transformPoint(_afTip, _afBase, zero);
      if (M.dist(_afTip.x, _afTip.z, ppos.x, ppos.z) > 95) continue;
      const dx = Math.sin(inst.yaw || 0), dz = Math.cos(inst.yaw || 0);
      const bx = _afTip.x + dx * (1.2 + reach * 7.2);
      const bz = _afTip.z + dz * (1.2 + reach * 7.2);
      const waterY = OS.Waves.height(bx, bz);
      const bob = M.v3(bx, waterY + 0.18 + arc, bz);
      const tip = M.v3(_afTip.x, _afTip.y - 0.06, _afTip.z);
      const mid = M.v3((tip.x + bob.x) / 2, (tip.y + bob.y) / 2 - sag, (tip.z + bob.z) / 2);
      const casting = phase < 0.18, reeling = phase >= 0.82;
      const lineCol = casting ? [0.85, 0.95, 1.0] : reeling ? [1.0, 0.86, 0.45] : [0.78, 0.84, 0.88];
      const lineOpt = { roughness: 0.65, wetness: 0.4, emissive: reeling ? 0.28 : 0, emissiveColor: lineCol };
      R.cylinder(_line(_afLineA, tip, mid, 0.012), lineCol, lineOpt);
      R.cylinder(_line(_afLineB, mid, bob, 0.012), lineCol, lineOpt);
      R.sphere(M4.compose(_afBase, bob, zero, { x: 0.13, y: 0.19, z: 0.13 }),
        reeling ? [1.0, 0.80, 0.28] : [0.92, 0.25, 0.20],
        { emissive: reeling ? 0.9 : 0.35, emissiveColor: [1, 0.35, 0.18], roughness: 0.5 });
      if (reach > 0.82) {
        R.box(M4.compose(_afBase, M.v3(bx, waterY + 0.02, bz), { x: 0, y: this.time * 1.2, z: 0 }, { x: 0.28, y: 0.015, z: 0.28 }),
          [0.72, 0.88, 0.96], { emissive: 0.22, emissiveColor: [0.5, 0.9, 1.0], roughness: 0.4 });
      }
    }
  },

  // 島嶼地面設施模型：使用物件著色器的局部光 uniformly 由 Renderer 提供
  drawGroundBuilds(R) {
    const night = OS.Weather.night || 0;
    const flicker = 0.82 + Math.sin(this.time * 9.3) * 0.10 + Math.sin(this.time * 17.7) * 0.06;
    for (const b of this.groundBuilds) {
      if (!OS.GROUND_MODULES[b.type]) continue;
      const base = M4.compose(_m, M.v3(b.x, b.y, b.z), { x: 0, y: b.yaw || 0, z: 0 }, { x: 1, y: 1, z: 1 });
      const at = (x, y, z, sx, sy, sz) => M4.multiply(_m2, base, _t(x, y, z, sx, sy, sz));
      const part = (x, y, z, rx, ry, rz, sx, sy, sz) =>
        M4.multiply(_m2, base, M4.compose(_m3, M.v3(x, y, z), { x: rx, y: ry, z: rz }, { x: sx, y: sy, z: sz }));

      if (b.type === 'bridge') {
        // 海上木橋：交叉木板、護欄與浮筒
        for (let i = -2; i <= 2; i++) {
          R.box(at(0, 0.06, i * 0.38, 1.92, 0.14, 0.32),
            i % 2 ? [0.48, 0.34, 0.20] : [0.40, 0.28, 0.16], { roughness: 0.88, wetness: 0.35 });
        }
        for (const sx of [-0.92, 0.92]) {
          R.box(at(sx, 0.52, 0, 0.09, 0.92, 2.0), [0.30, 0.21, 0.12], { roughness: 0.9 });
          R.box(at(sx, 0.86, 0, 0.07, 0.06, 2.0), [0.52, 0.39, 0.24], { roughness: 0.85 });
        }
        for (const sz of [-0.72, 0.72]) {
          R.cylinder(at(sz, -0.30, 0, 0.28, 0.42, 0.28), [0.36, 0.29, 0.19], { roughness: 0.9, wetness: 0.8 });
        }
      } else if (b.type === 'seaPlatform') {
        // 海上平台：厚木甲板、鐵框與角柱
        R.box(at(0, 0.02, 0, 4.1, 0.28, 4.1), [0.42, 0.31, 0.19], { roughness: 0.88, wetness: 0.35 });
        for (let i = -3; i <= 3; i++) {
          R.box(at(i * 0.58, 0.17, 0, 0.05, 0.025, 4.08), [0.26, 0.18, 0.10], { roughness: 0.95 });
        }
        for (const sx of [-1.95, 1.95]) for (const sz of [-1.95, 1.95]) {
          R.cylinder(at(sx, -0.24, sz, 0.22, 0.80, 0.22), [0.42, 0.44, 0.45], { metal: 0.6, roughness: 0.5 });
        }
        for (const sz of [-1.95, 1.95]) R.box(at(0, 0.62, sz, 4.0, 0.08, 0.08), [0.44, 0.46, 0.48], { metal: 0.55 });
      } else if (b.type === 'beaconTower') {
        // 導航燈塔：錐形塔身與旋轉燈室
        R.cylinder(at(0, 1.35, 0, 0.62, 2.7, 0.62), [0.72, 0.72, 0.70], { roughness: 0.85, wetness: 0.25 });
        R.cylinder(at(0, 2.76, 0, 0.78, 0.22, 0.78), [0.40, 0.43, 0.44], { metal: 0.6 });
        R.cylinder(at(0, 3.12, 0, 0.52, 0.52, 0.52), [0.70, 0.86, 0.88], { roughness: 0.1, metal: 0.25, emissive: night > 0.25 ? 0.45 : 0.05 });
        R.sphere(at(0, 3.16, 0, 0.34, 0.34, 0.34), [1, 0.84, 0.46],
          { emissive: 2.4 * flicker, emissiveColor: [1, 0.72, 0.30] });
        R.cylinder(at(0, 3.48, 0, 0.64, 0.16, 0.64), [0.36, 0.38, 0.40], { metal: 0.7 });
      } else if (b.type === 'campfire') {
        // 石圈
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2;
          const sx = 0.22 + 0.05 * Math.sin(i * 2.1), sz = 0.22 + 0.04 * Math.cos(i * 1.7);
          R.box(at(Math.cos(a) * 0.72, 0.12, Math.sin(a) * 0.72, sx, 0.22, sz),
            [0.36 + (i % 3) * 0.03, 0.35 + (i % 2) * 0.04, 0.33], { roughness: 0.95, wetness: 0.2 });
        }
        // 交叉木柴
        for (let i = 0; i < 3; i++) {
          const a = i / 3 * Math.PI;
          R.box(part(0, 0.20, 0, 0.18, a, 0, 0.16, 0.16, 1.5), [0.27, 0.17, 0.09], { roughness: 0.94, wetness: 0.15 });
        }
        // 炭火與跳動的火焰
        R.sphere(at(0, 0.14, 0, 0.40, 0.09, 0.40), [0.16, 0.08, 0.04],
          { emissive: 1.8 * flicker, emissiveColor: [1, 0.36, 0.08], wetness: 0 });
        const glow = 1.6 + night * 2.6;
        R.sphere(at(0, 0.48, 0, 0.30, 0.55, 0.28), [1.0, 0.42, 0.08],
          { emissive: glow * flicker, emissiveColor: [1, 0.34, 0.05], wetness: 0 });
        R.sphere(at(0.04, 0.62, 0.02, 0.18, 0.42, 0.16), [1.0, 0.86, 0.28],
          { emissive: glow * 1.4 * flicker, emissiveColor: [1, 0.82, 0.30], wetness: 0 });
      } else if (b.type === 'groundLamp') {
        // 底座、燈柱、橫臂
        R.cylinder(at(0, 0.10, 0, 0.48, 0.20, 0.48), [0.30, 0.32, 0.34], { metal: 0.5, roughness: 0.5, wetness: 0.3 });
        R.cylinder(at(0, 1.10, 0, 0.10, 2.0, 0.10), [0.42, 0.45, 0.47], { metal: 0.8, roughness: 0.35, wetness: 0.4 });
        R.box(at(0, 2.02, 0, 0.62, 0.08, 0.08), [0.44, 0.46, 0.48], { metal: 0.75, roughness: 0.4 });
        R.cylinder(at(0, 1.82, 0, 0.24, 0.12, 0.24), [0.32, 0.34, 0.36], { metal: 0.7, roughness: 0.4 });
        // 黃昏後才點亮，白天仍有玻璃燈罩
        const on = 0.9 + night * 4.2;
        R.sphere(at(0, 1.66, 0, 0.23, 0.28, 0.23), night > 0.2 ? [1.0, 0.86, 0.55] : [0.62, 0.68, 0.70],
          { emissive: on, emissiveColor: [1, 0.78, 0.42], roughness: 0.2, wetness: 0 });
        R.cylinder(at(0, 1.92, 0, 0.18, 0.06, 0.18), [0.26, 0.28, 0.30], { metal: 0.7, roughness: 0.4 });
      } else if (b.type === 'deck') {
        const wood = [0.40, 0.29, 0.17];
        const dark = [0.26, 0.19, 0.11];
        for (const x of [-0.72, 0.72]) R.box(at(x, 0.10, 0, 0.16, 0.20, 1.86), dark, { roughness: 0.92, wetness: 0.2 });
        for (let i = 0; i < 6; i++) {
          const z = -0.78 + i * 0.31;
          const v = 0.90 + 0.14 * Math.sin(i * 2.7);
          R.box(at(0, 0.24, z, 1.84, 0.10, 0.27), [wood[0] * v, wood[1] * v, wood[2] * v], { roughness: 0.88, wetness: 0.25 });
        }
      } else if (b.type === 'landfill') {
        // 填海地塊：厚實的沙土與草皮，邊緣用石塊擋浪
        R.box(at(0, -0.15, 0, 7.8, 0.4, 7.8), [0.52, 0.44, 0.31], { roughness: 0.95, wetness: 0.55 });
        R.box(at(0, 0.04, 0, 7.6, 0.12, 7.6), [0.31, 0.45, 0.24], { roughness: 0.96 });
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * Math.PI * 2;
          R.box(at(Math.cos(a) * 3.75, 0.02, Math.sin(a) * 3.75, 0.62, 0.38, 0.62),
            [0.38 + (i % 3) * 0.04, 0.39, 0.36], { roughness: 0.95, wetness: 0.5 });
        }
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + 0.4;
          R.box(at(Math.cos(a) * 2.4, 0.22, Math.sin(a) * 2.4, 0.10, 0.36, 0.10), [0.32, 0.52, 0.22], { roughness: 0.95 });
        }
      } else if (b.type === 'landHouse') {
        // 陸地房屋：水泥地基、四面牆（前方留門）、窗戶與斜屋頂
        R.box(at(0, 0.06, 0, 9.4, 0.16, 8.4), [0.52, 0.52, 0.50], { roughness: 0.9 });
        R.box(at(0, 1.6, -4.0, 9.0, 3.0, 0.18), [0.82, 0.79, 0.71], { roughness: 0.85 });
        for (const sx of [-4.4, 4.4]) {
          R.box(at(sx, 1.6, 0, 0.18, 3.0, 8.0), [0.84, 0.80, 0.72], { roughness: 0.85 });
          R.box(at(sx - Math.sign(sx) * 0.10, 1.8, -1.0, 0.06, 1.1, 1.8), [0.24, 0.44, 0.52], { roughness: 0.18, metal: 0.3 });
          R.box(at(sx - Math.sign(sx) * 0.10, 1.8, 2.0, 0.06, 1.1, 1.8), [0.24, 0.44, 0.52], { roughness: 0.18, metal: 0.3 });
        }
        for (const dx of [-3.3, 3.3]) R.box(at(dx, 1.6, 4.0, 2.3, 3.0, 0.18), [0.82, 0.79, 0.71], { roughness: 0.85 });
        R.box(at(0, 2.55, 4.0, 4.2, 0.9, 0.18), [0.82, 0.79, 0.71], { roughness: 0.85 });
        R.box(at(0, 0.92, 4.06, 1.9, 1.85, 0.12), [0.36, 0.24, 0.16], { roughness: 0.88 });
        R.box(at(0, 4.9, 0, 10.2, 0.24, 9.4), [0.28, 0.42, 0.48], { roughness: 0.72, wetness: 0.25 });
        for (const sz of [-3.6, 3.6]) R.box(at(0, 5.55, sz, 4.6, 0.16, 2.6), [0.32, 0.46, 0.52], { roughness: 0.72 });
        const lightOn = night > 0.2 ? 3.2 : 0.35;
        R.box(at(0, 2.5, 3.95, 1.0, 0.1, 0.1), [1.0, 0.82, 0.48], { emissive: lightOn, emissiveColor: [1, 0.75, 0.40] });
      } else if (OS.isCarBuildType(b.type)) {
        // 地面載具：依 carType 繪製不同車型，位置跟著 b.x/b.z/yaw
        const ct = b.carType || (OS.GROUND_MODULES[b.type] && OS.GROUND_MODULES[b.type].carType) || 'suv';
        const defColor = { suv:[0.24,0.46,0.52], sedan:[0.62,0.62,0.66], super:[0.78,0.18,0.16], truck:[0.36,0.42,0.34], bus:[0.20,0.38,0.62] }[ct] || [0.24,0.46,0.52];
        const body = b.bodyColor || defColor;
        const glass = [0.22, 0.40, 0.48];
        const wheel = (x,y,z,rx,ry,rz,sx,sy,sz) => R.cylinder(part(x,y,z,rx,ry,rz,sx,sy,sz), [0.13,0.14,0.15], { roughness: 0.95 });
        const head = (sx,sy,sz) => R.box(at(sx,sy,sz,0.42,0.22,0.10), [1.0,0.92,0.70], { emissive: night > 0.2 ? 3.4 : 0.6, emissiveColor: [1,0.88,0.60] });
        const tail = (sx,sy,sz) => R.box(at(sx,sy,sz,0.38,0.18,0.08), [0.82,0.18,0.12], { emissive: 0.9, emissiveColor: [1,0.15,0.10] });
        if (ct === 'super') {
          R.box(at(0, 0.48, 0.1, 2.1, 0.45, 4.5), body, { roughness: 0.35, metal: 0.55 });
          R.box(at(0, 0.82, -0.35, 1.72, 0.42, 1.7), body, { roughness: 0.32, metal: 0.55 });
          R.box(at(0, 0.86, -0.35, 1.74, 0.30, 0.05), glass, { roughness: 0.1, metal: 0.3 });
          for (const sx of [-1.02,1.02]) { R.box(at(sx,0.86,-0.35,0.05,0.30,1.55), glass, { roughness: 0.1, metal: 0.3 }); wheel(sx,0.32,-1.45,0,0,Math.PI/2,0.68,0.28,0.68); wheel(sx,0.34,1.55,0,0,Math.PI/2,0.72,0.30,0.72); }
          R.box(at(0, 0.62, -2.25, 1.8, 0.18, 0.45), [0.18,0.18,0.20], { roughness: 0.5, metal: 0.4 });
          for (const sx of [-0.72,0.72]) { head(sx,0.44,2.28); tail(sx,0.46,-2.28); }
        } else if (ct === 'truck') {
          R.box(at(0, 0.72, -0.4, 2.2, 0.85, 5.0), body, { roughness: 0.72, metal: 0.2 });
          R.box(at(0, 1.35, 1.55, 2.05, 0.95, 1.7), body, { roughness: 0.68, metal: 0.2 });
          R.box(at(0, 1.38, 1.75, 1.95, 0.55, 0.06), glass, { roughness: 0.12, metal: 0.25 });
          for (const sx of [-1.08,1.08]) { R.box(at(sx,1.38,1.55,0.06,0.55,1.45), glass, { roughness: 0.12, metal: 0.25 }); wheel(sx,0.40,-1.65,0,0,Math.PI/2,0.78,0.30,0.78); wheel(sx,0.40,1.75,0,0,Math.PI/2,0.78,0.30,0.78); }
          R.box(at(0, 1.15, -1.35, 2.15, 1.55, 2.7), [0.58,0.56,0.52], { roughness: 0.85 });
          for (const sx of [-0.74,0.74]) { head(sx,0.72,2.95); tail(sx,0.72,-2.95); }
        } else if (ct === 'bus') {
          R.box(at(0, 1.05, 0, 2.35, 1.55, 7.2), body, { roughness: 0.62, metal: 0.25 });
          R.box(at(0, 1.45, 0.2, 2.25, 0.75, 6.4), glass, { roughness: 0.1, metal: 0.2 });
          for (const sx of [-1.16,1.16]) { for (const sz of [-2.4,-0.8,0.8,2.4]) wheel(sx,0.38,sz,0,0,Math.PI/2,0.74,0.28,0.74); }
          R.box(at(0, 0.55, 3.62, 1.5, 0.95, 0.08), [0.22,0.24,0.26], { roughness: 0.6 });
          for (const sx of [-0.82,0.82]) { head(sx,0.72,3.62); tail(sx,0.72,-3.62); }
        } else if (ct === 'sedan') {
          R.box(at(0, 0.56, 0, 1.95, 0.52, 4.4), body, { roughness: 0.48, metal: 0.38 });
          R.box(at(0, 1.02, -0.15, 1.68, 0.58, 2.0), body, { roughness: 0.45, metal: 0.4 });
          R.box(at(0, 1.06, -0.15, 1.72, 0.42, 0.05), glass, { roughness: 0.12, metal: 0.3 });
          for (const sx of [-0.96,0.96]) { R.box(at(sx,1.06,-0.15,0.05,0.42,1.8), glass, { roughness: 0.12, metal: 0.3 }); wheel(sx,0.34,-1.35,0,0,Math.PI/2,0.68,0.24,0.68); wheel(sx,0.34,1.35,0,0,Math.PI/2,0.68,0.24,0.68); }
          for (const sx of [-0.64,0.64]) { head(sx,0.58,2.22); tail(sx,0.58,-2.22); }
        } else {
          // suv / default
          R.box(at(0, 0.62, 0, 2.0, 0.62, 4.2), body, { roughness: 0.55, metal: 0.35 });
          R.box(at(0, 1.16, -0.28, 1.78, 0.72, 2.2), body, { roughness: 0.5, metal: 0.4 });
          R.box(at(0, 1.20, -0.28, 1.82, 0.48, 0.06), glass, { roughness: 0.12, metal: 0.35 });
          for (const sx of [-0.98, 0.98]) {
            R.box(at(sx, 1.20, -0.28, 0.06, 0.48, 2.0), glass, { roughness: 0.12, metal: 0.35 });
            for (const sz of [-1.35, 1.35]) wheel(sx, 0.36, sz, 0, 0, Math.PI / 2, 0.72, 0.26, 0.72);
          }
          for (const sx of [-0.66, 0.66]) { head(sx,0.66,2.12); tail(sx,0.66,-2.12); }
          R.box(at(0, 0.30, 0, 1.7, 0.14, 3.8), [0.16, 0.17, 0.18], { roughness: 0.9 });
        }
      } else if (b.type === 'islandVilla') {
        R.box(at(0, 0.08, 0, 10.4, 0.18, 9.2), [0.56, 0.54, 0.50], { roughness: 0.9 });
        R.box(at(0, 1.7, -4.3, 10.0, 3.2, 0.22), [0.90, 0.88, 0.82], { roughness: 0.82 });
        for (const sx of [-4.9, 4.9]) R.box(at(sx, 1.7, 0, 0.22, 3.2, 8.6), [0.90, 0.88, 0.82], { roughness: 0.82 });
        for (const dx of [-3.6, 3.6]) R.box(at(dx, 1.7, 4.3, 2.6, 3.2, 0.22), [0.90, 0.88, 0.82], { roughness: 0.82 });
        R.box(at(0, 2.75, 4.3, 4.8, 1.1, 0.22), [0.90, 0.88, 0.82], { roughness: 0.82 });
        R.box(at(0, 1.0, 4.38, 2.2, 2.0, 0.14), [0.34, 0.22, 0.14], { roughness: 0.86 });
        R.box(at(0, 3.55, 0, 11.2, 0.28, 10.0), [0.22, 0.38, 0.46], { roughness: 0.7, wetness: 0.2 });
        R.box(at(0, 4.35, 0, 6.4, 0.20, 5.2), [0.26, 0.42, 0.50], { roughness: 0.72 });
        for (const sx of [-4.2, 4.2]) for (const sz of [-2.2, 1.6]) R.box(at(sx - Math.sign(sx)*0.08, 2.0, sz, 0.06, 1.2, 1.8), [0.30, 0.52, 0.62], { roughness: 0.15, metal: 0.25 });
        R.box(at(0, 0.55, 5.2, 4.2, 0.12, 1.8), [0.48, 0.36, 0.22], { roughness: 0.88 });
        for (const sx of [-1.8, 1.8]) R.cylinder(at(sx, 1.35, 5.9, 0.12, 1.5, 0.12), [0.82, 0.80, 0.74], { roughness: 0.8 });
        const vLight = night > 0.2 ? 3.6 : 0.4;
        R.box(at(0, 2.7, 4.24, 1.2, 0.12, 0.1), [1.0,0.86,0.55], { emissive: vLight, emissiveColor: [1,0.78,0.42] });
        R.sphere(at(3.6, 4.7, 3.2, 0.22,0.22,0.22), [1.0,0.90,0.62], { emissive: night>0.2?2.8:0.2, emissiveColor:[1,0.82,0.45] });
      } else if (b.type === 'islandGarage') {
        R.box(at(0, 0.08, 0, 8.2, 0.16, 6.6), [0.50, 0.50, 0.48], { roughness: 0.92 });
        R.box(at(0, 1.55, -3.1, 7.8, 2.9, 0.20), [0.62, 0.64, 0.66], { roughness: 0.85, metal: 0.1 });
        for (const sx of [-3.8, 3.8]) R.box(at(sx, 1.55, 0, 0.20, 2.9, 6.2), [0.62, 0.64, 0.66], { roughness: 0.85, metal: 0.1 });
        R.box(at(0, 3.05, 0, 8.4, 0.22, 6.8), [0.38, 0.40, 0.42], { roughness: 0.7, metal: 0.25 });
        R.box(at(0, 1.2, 3.1, 5.2, 2.2, 0.16), [0.34, 0.36, 0.38], { roughness: 0.6, metal: 0.35 });
        R.box(at(-2.7, 2.0, 3.02, 1.2, 0.8, 0.06), [0.28,0.52,0.60], { roughness: 0.15, metal: 0.25 });
        R.box(at(0, 2.55, 3.02, 1.8, 0.18, 0.06), [1.0,0.9,0.6], { emissive: night>0.2?2.2:0.2, emissiveColor:[1,0.85,0.45] });
      } else if (b.type === 'islandDock') {
        for (let i=-2;i<=2;i++) R.box(at(0, 0.10, i*0.85, 4.2, 0.18, 0.72), [0.46,0.33,0.20], { roughness:0.88, wetness:0.35 });
        R.box(at(0, 0.02, 0, 4.4, 0.24, 4.6), [0.40,0.29,0.17], { roughness:0.9, wetness:0.4 });
        for (const sx of [-2.0,2.0]) R.box(at(sx, 0.55, 0, 0.10, 0.9, 4.4), [0.34,0.24,0.14], { roughness:0.9 });
        for (const sx of [-2.0,2.0]) for (const sz of [-1.8,0,1.8]) R.cylinder(at(sx, -0.45, sz, 0.16, 1.2, 0.16), [0.30,0.32,0.34], { metal:0.45, roughness:0.6, wetness:0.8 });
        R.cylinder(at(1.5, 1.2, -1.6, 0.08, 2.2, 0.08), [0.50,0.52,0.54], { metal:0.7, roughness:0.4 });
        R.sphere(at(1.5, 2.35, -1.6, 0.18,0.18,0.18), [1.0,0.88,0.55], { emissive: night>0.2?3.2:0.3, emissiveColor:[1,0.78,0.40] });
      } else if (b.type === 'islandOutpost') {
        R.box(at(0, 0.08, 0, 8.8, 0.18, 7.6), [0.54,0.52,0.48], { roughness:0.92 });
        R.box(at(0, 1.5, -3.6, 8.4, 2.8, 0.20), [0.76,0.72,0.62], { roughness:0.86 });
        for (const sx of [-4.1,4.1]) R.box(at(sx, 1.5, 0, 0.20, 2.8, 7.2), [0.76,0.72,0.62], { roughness:0.86 });
        for (const dx of [-2.8,2.8]) R.box(at(dx, 1.5, 3.6, 2.0, 2.8, 0.20), [0.76,0.72,0.62], { roughness:0.86 });
        R.box(at(0, 2.5, 3.6, 3.2, 0.8, 0.20), [0.76,0.72,0.62], { roughness:0.86 });
        R.box(at(0, 0.95, 3.66, 1.8, 1.9, 0.12), [0.38,0.26,0.16], { roughness:0.86 });
        R.box(at(0, 3.2, 0, 9.6, 0.24, 8.4), [0.30,0.46,0.34], { roughness:0.78 });
        R.box(at(0, 2.0, 3.55, 2.4, 0.5, 0.08), [0.85,0.74,0.42], { roughness:0.5, metal:0.2 });
        R.box(at(0, 2.0, 3.52, 2.2, 0.35, 0.02), [0.18,0.22,0.20], { emissive: night>0.2?1.6:0.2, emissiveColor:[0.5,1.0,0.6] });
        R.sphere(at(3.2, 3.55, 2.8, 0.18,0.18,0.18), [1.0,0.9,0.6], { emissive: night>0.2?2.6:0.2, emissiveColor:[1,0.85,0.5] });
      } else if (b.type === 'islandHouse') {
        R.box(at(0, 0.06, 0, 7.2, 0.14, 6.4), [0.52,0.50,0.46], { roughness:0.92 });
        R.box(at(0, 1.35, 0, 6.4, 2.5, 5.6), [0.88,0.82,0.72], { roughness:0.86 });
        R.box(at(0, 2.85, 0, 7.2, 0.22, 6.4), [0.46,0.30,0.20], { roughness:0.82 });
        R.box(at(0, 3.35, 0, 5.0, 0.18, 4.4), [0.42,0.28,0.18], { roughness:0.84 });
        R.box(at(0, 0.95, 2.86, 1.4, 1.9, 0.12), [0.36,0.24,0.14], { roughness:0.86 });
        R.box(at(0, 2.0, 2.82, 0.9, 0.1, 0.08), [1.0,0.85,0.55], { emissive: night>0.2?2.0:0.2, emissiveColor:[1,0.78,0.42] });
        for (const sx of [-2.2, 2.2]) R.box(at(sx, 1.55, 2.82, 1.0, 0.8, 0.06), [0.30,0.52,0.62], { roughness:0.15, metal:0.25 });
        R.box(at(-2.4, 0.45, 3.5, 1.8, 0.1, 1.2), [0.44,0.32,0.20], { roughness:0.88 });
        R.sphere(at(2.5, 3.55, 1.8, 0.16,0.16,0.16), [1.0,0.90,0.62], { emissive: night>0.2?2.4:0.2, emissiveColor:[1,0.82,0.45] });
      } else if (b.type === 'islandShop') {
        R.box(at(0, 0.08, 0, 8.6, 0.18, 7.2), [0.54,0.52,0.48], { roughness:0.92 });
        R.box(at(0, 1.55, 0, 7.8, 2.9, 6.4), [0.92,0.90,0.86], { roughness:0.82 });
        R.box(at(0, 3.15, 0, 8.8, 0.22, 7.2), [0.22,0.42,0.58], { roughness:0.72, metal:0.08 });
        R.box(at(0, 0.95, 3.26, 2.0, 1.9, 0.12), [0.34,0.22,0.14], { roughness:0.86 });
        R.box(at(0, 2.25, 3.22, 4.8, 0.55, 0.18), [0.85,0.28,0.22], { roughness:0.7 });
        R.box(at(0, 2.25, 3.16, 4.4, 0.35, 0.02), [1.0,0.96,0.88], { emissive: night>0.2?1.8:0.3, emissiveColor:[1.0,0.95,0.8] });
        for (const sx of [-2.8, 2.8]) R.box(at(sx, 1.6, 3.22, 1.4, 1.0, 0.06), [0.28,0.50,0.60], { roughness:0.15, metal:0.25 });
        R.box(at(-2.6, 0.65, 3.7, 1.4, 0.8, 0.8), [0.46,0.34,0.22], { roughness:0.88 });
        R.box(at(2.6, 0.65, 3.7, 1.4, 0.8, 0.8), [0.46,0.34,0.22], { roughness:0.88 });
        R.sphere(at(3.3, 3.45, 2.6, 0.18,0.18,0.18), [1.0,0.92,0.65], { emissive: night>0.2?2.8:0.2, emissiveColor:[1,0.85,0.5] });
      }
    }
  },

  drawDrifter(R, d) {
    const trader = d.kind === 'trader';
    const base = M4.compose(_m, d.pos, { x: d.pitch, y: d.dir + Math.PI / 2, z: d.roll }, { x: 1, y: 1, z: 1 });
    const hull = trader ? [0.34, 0.26, 0.18] : [0.30, 0.28, 0.25];
    // 船體
    R.box(M4.multiply(_m2, base, _t(0, 0.12, 0, 2.0, 0.55, 4.2)), hull, { roughness: 0.82, wetness: 1 });
    R.box(M4.multiply(_m2, base, _t(0, 0.34, 0.2, 1.5, 0.34, 2.6)), [0.42, 0.33, 0.22], { roughness: 0.9 });
    if (trader) {
      // 貨箱與遮雨布
      R.box(M4.multiply(_m2, base, _t(-0.42, 0.62, -0.9, 0.7, 0.55, 0.7)), [0.45, 0.34, 0.22], { roughness: 0.9 });
      R.box(M4.multiply(_m2, base, _t(0.35, 0.58, -1.15, 0.55, 0.45, 0.55)), [0.38, 0.30, 0.20], { roughness: 0.9 });
      R.box(M4.multiply(_m2, base, _t(0, 0.82, 0.55, 1.7, 0.08, 1.5)), [0.30, 0.36, 0.34], { roughness: 0.8 });
      // 桅杆與帆
      R.box(M4.multiply(_m2, base, _t(0, 1.5, 0.35, 0.09, 2.4, 0.09)), [0.32, 0.26, 0.18], { roughness: 0.85 });
      R.box(M4.multiply(_m2, base, _t(0, 1.65, 0.3, 1.7, 1.3, 0.05)), [0.74, 0.68, 0.54], { roughness: 0.95 });
      // 燈籠
      R.sphere(M4.multiply(_m2, base, _t(0, 1.15, -1.35, 0.18, 0.18, 0.18)), [1, 0.72, 0.32],
        { emissive: OS.Weather.night > 0.3 ? 3.5 : 0.5, emissiveColor: [1, 0.65, 0.28] });
    } else {
      // 半沉的貨櫃與求救紅光
      R.box(M4.multiply(_m2, base, _t(0.2, 0.22, -0.4, 1.1, 0.75, 1.3)), [0.42, 0.34, 0.22], { roughness: 0.95, wetness: 1 });
      R.sphere(M4.multiply(_m2, base, _t(0, 1.15, 0.3, 0.16, 0.16, 0.16)), [1, 0.2, 0.12],
        { emissive: 4.0, emissiveColor: [1, 0.15, 0.1] });
    }
    // 船上的人
    const coat = trader ? [0.20, 0.26, 0.30] : [0.38, 0.20, 0.16];
    R.box(M4.multiply(_m2, base, _t(-0.18, 0.95, 0.75, 0.42, 0.72, 0.28)), coat, { roughness: 0.9 });
    R.sphere(M4.multiply(_m2, base, _t(-0.18, 1.42, 0.75, 0.19, 0.22, 0.19)), [0.72, 0.56, 0.42], { roughness: 0.8 });
    if (!trader) {
      // 舉起的手
      R.box(M4.multiply(_m2, base, _t(0.18, 1.42, 0.75, 0.12, 0.7, 0.12)), coat, { roughness: 0.9 });
      R.sphere(M4.multiply(_m2, base, _t(0.18, 1.82, 0.75, 0.12, 0.12, 0.12)), [0.72, 0.56, 0.42], { roughness: 0.8 });
    }
  },

  drawShark(R, s, phantom, huge) {
    const scale = s.scale || 1;
    const yaw = -(s.dir) + Math.PI / 2;
    const phase = s.phase || 0;
    const sway = Math.sin(phase * 2) * 0.18;
    // 死亡動畫：紅色受傷閃光只作用在活鯊；死鯊緩慢翻肚、下沉並失去光澤
    const dead = !!(s.dead && !phantom && !huge);
    const deathT = s.deathT || 0;
    const rawBody = phantom ? (huge ? [0.04, 0.05, 0.07] : [0.12, 0.14, 0.16]) : [0.32, 0.38, 0.42];
    const rawBelly = phantom ? (huge ? [0.11, 0.13, 0.16] : [0.27, 0.31, 0.34]) : [0.86, 0.88, 0.85];
    const gillCol = phantom ? [0.05, 0.06, 0.07] : [0.16, 0.19, 0.20];
    const hurt = (!phantom && !dead) ? M.clamp((s.flash || 0) / 0.35, 0, 1) : 0;
    const fade = dead ? M.clamp(deathT / 4.5, 0, 0.55) : 0;
    const shade = (c) => dead
      ? [M.lerp(c[0], 0.11, fade), M.lerp(c[1], 0.15, fade), M.lerp(c[2], 0.18, fade)]
      : c;
    const bodyCol = hurt > 0 ? shade([
      M.lerp(rawBody[0], 0.95, hurt * 0.75),
      M.lerp(rawBody[1], 0.16, hurt * 0.75),
      M.lerp(rawBody[2], 0.12, hurt * 0.75)
    ]) : shade(rawBody);
    const bellyCol = shade(rawBelly);
    const skin = { roughness: dead ? 0.72 : 0.38, metal: dead ? 0 : 0.12, wetness: 1, emissive: hurt * 0.9, emissiveColor: [1, 0.15, 0.1] };
    const pale = Object.assign({}, skin, { roughness: 0.48, metal: 0.02 });
    const dark = Object.assign({}, skin, { roughness: 0.55, metal: 0.05 });
    // 翻肚：沿身體長軸（z）滾轉到 180°，活鯊只保留輕微擺盪
    const roll = dead ? Math.min(1, deathT / 1.1) * Math.PI : Math.sin(phase * 0.7) * 0.05;
    const base = M4.compose(_m, s.pos, { x: 0, y: yaw, z: roll }, { x: scale, y: scale, z: scale });
    // at：單純平移縮放；fin：可旋轉的薄片（背鰭、胸鰭、尾鰭都靠它）
    const at = (x, y, z, sx, sy, sz) => M4.multiply(_m2, base, _t(x, y, z, sx, sy, sz));
    const fin = (x, y, z, rx, ry, rz, sx, sy, sz) =>
      M4.multiply(_m2, base, M4.compose(_m3, M.v3(x, y, z), { x: rx, y: ry, z: rz }, { x: sx, y: sy, z: sz }));

    // 分層身形：厚實軀幹 → 肩部 → 尖吻，再加上白腹與尾柄
    R.sphere(at(0, 0, 0.10, 0.72, 0.62, 2.10), bodyCol, skin);
    R.sphere(at(0, 0.02, 0.95, 0.60, 0.55, 0.95), bodyCol, skin);
    R.sphere(at(0, -0.02, 1.72, 0.30, 0.27, 0.62), bodyCol, skin);
    R.sphere(at(0, -0.30, 0.35, 0.64, 0.32, 1.62), bellyCol, pale);
    R.sphere(at(0, 0, -1.32, 0.24, 0.24, 0.86), bodyCol, skin);

    // 第一背鰭向後掠、第二背鰭與臀鰭讓輪廓更像真鯊
    R.box(fin(0, 0.54, -0.24, -0.30, 0, 0, 0.06, 0.82, 0.62), bodyCol, skin);
    R.box(fin(0, 0.31, -1.03, -0.42, 0, 0, 0.05, 0.38, 0.32), bodyCol, skin);
    R.box(fin(0, -0.37, -1.00, 0.42, 0, 0, 0.05, 0.34, 0.34), bellyCol, pale);

    // 胸鰭／腹鰭：向兩側伸展並略為下傾
    for (const side of [-1, 1]) {
      R.box(fin(side * 0.68, -0.12, 0.55, 0, side * 0.30, -side * 0.20, 1.25, 0.06, 0.42), bodyCol, skin);
      R.box(fin(side * 0.42, -0.34, -0.55, 0, side * 0.22, -side * 0.12, 0.62, 0.05, 0.28), bodyCol, skin);
      // 鰓裂
      for (let i = 0; i < 4; i++) {
        R.box(fin(side * 0.58, 0.02, 0.78 + i * 0.13, 0, 0, side * 0.22, 0.025, 0.27, 0.045), gillCol, dark);
      }
    }

    // 尾鰭：上下葉往復擺動
    R.box(fin(0, 0.28, -1.62 - sway * 0.15, -0.45, 0, 0, 0.06, 0.96, 0.42), bodyCol, skin);
    R.box(fin(0, -0.26, -1.68 + sway * 0.15, 0.46, 0, 0, 0.05, 0.64, 0.34), bodyCol, skin);

    // 嘴、眼睛與高光
    R.box(at(0, -0.16, 2.02, 0.34, 0.06, 0.08), gillCol, dark);
    for (const side of [-1, 1]) {
      R.sphere(at(side * 0.30, 0.16, 1.40, 0.14, 0.14, 0.14), [0.82, 0.84, 0.82], pale);
      R.sphere(at(side * 0.33, 0.16, 1.45, 0.085, 0.085, 0.085), [0.01, 0.01, 0.01], {
        emissive: dead ? 0 : (phantom || huge ? 2.2 : 0.25), emissiveColor: huge ? [0.4, 1, 1] : [1, 0.3, 0.1]
      });
    }
  },

  drawFish(R, f) {
    const base = M4.compose(_m, f.pos, { x: 0, y: -f.dir + Math.PI / 2, z: 0 },
      { x: f.size, y: f.size, z: f.size });
    const col = f.species ? f.species.color : [0.55, 0.65, 0.72];
    const mix = (a, b, t) => M.lerp(a, b, t);
    const pale = [mix(col[0], 0.94, 0.55), mix(col[1], 0.96, 0.55), mix(col[2], 0.98, 0.55)];
    const stripe = [col[0] * 0.62, col[1] * 0.66, col[2] * 0.72];
    const fishMat = { roughness: 0.24, metal: 0.42, wetness: 1 };
    const soft = Object.assign({}, fishMat, { roughness: 0.42, metal: 0.08 });
    const at = (x, y, z, sx, sy, sz) => M4.multiply(_m2, base, _t(x, y, z, sx, sy, sz));
    const fin = (x, y, z, rx, ry, rz, sx, sy, sz) =>
      M4.multiply(_m2, base, M4.compose(_m3, M.v3(x, y, z), { x: rx, y: ry, z: rz }, { x: sx, y: sy, z: sz }));
    const tail = Math.sin(this.time * 6 + (f.seed || f.pos.x)) * 0.24;

    // 紡錘形身體 + 頭部 + 白腹，取代原本的單一橢圓
    R.sphere(at(0, 0, 0, 0.72, 0.42, 1.32), col, fishMat);
    R.sphere(at(0, 0.02, 0.92, 0.48, 0.36, 0.52), col, fishMat);
    R.sphere(at(0, -0.16, 0.02, 0.62, 0.20, 1.02), pale, soft);
    R.sphere(at(0, 0.18, 0.10, 0.70, 0.07, 1.00), stripe, soft);
    // 背鰭、胸鰭、臀鰭
    R.box(fin(0, 0.38, -0.20, -0.22, 0, 0, 0.05, 0.34, 0.58), col, fishMat);
    for (const side of [-1, 1]) {
      R.box(fin(side * 0.50, -0.06, 0.26, 0, side * 0.35, -side * 0.16, 0.52, 0.035, 0.24), pale, soft);
    }
    R.box(fin(0, -0.30, -0.52, 0.30, 0, 0, 0.04, 0.24, 0.28), pale, soft);
    // 分叉尾鰭
    R.box(fin(0, 0.10, -1.20 + tail * 0.10, -0.40, 0, 0, 0.05, 0.44, 0.30), col, fishMat);
    R.box(fin(0, -0.12, -1.24 - tail * 0.10, 0.40, 0, 0, 0.04, 0.34, 0.26), pale, soft);
    // 眼睛
    for (const side of [-1, 1]) {
      R.sphere(at(side * 0.32, 0.12, 1.08, 0.09, 0.09, 0.09), [0.92, 0.93, 0.90], soft);
      R.sphere(at(side * 0.35, 0.12, 1.12, 0.05, 0.05, 0.05), [0.01, 0.02, 0.02], { emissive: 0.15, emissiveColor: [0.4, 0.6, 0.7] });
    }
  },

  renderShadowEntities(R) {
    if (this.dungeon && this.dungeon.active) return;
    for (const b of this.groundBuilds) {
      const size = b.type === 'groundLamp' ? [0.7, 2.2, 0.7]
        : b.type === 'deck' ? [1.9, 0.3, 1.9] : [1.5, 0.8, 1.5];
      R.shadowDraw(R.prims.box, M4.compose(M4.create(),
        M.v3(b.x, b.y + size[1] * 0.5, b.z), { x: 0, y: b.yaw || 0, z: 0 },
        { x: size[0], y: size[1], z: size[2] }));
    }
    for (const d of this.debris.items) {
      if (d.collected) continue;
      const s = d.type.size;
      R.shadowDraw(R.prims.box, M4.compose(M4.create(), d.pos, { x: 0, y: d.rot, z: 0 }, { x: s[0], y: s[1], z: s[2] }));
    }
    const _sb = this.boats && this.boats.length ? this.boats : (this.boat ? [this.boat] : []);
    for (const b of _sb) {
      if (!b || b.isCruise()) continue;
      const sc = b.scale ? b.scale() : 1;
      R.shadowDraw(R.prims.box, M4.compose(M4.create(), b.pos, { x: 0, y: b.rot, z: 0 }, { x: 2.2 * sc, y: 1.2 * sc, z: 5.2 * sc }));
    }
    if (this.submarine) {
      const sub = this.submarine;
      R.shadowDraw(R.prims.box, M4.compose(M4.create(), M.v3(sub.x, sub.y, sub.z), { x: 0, y: sub.rot, z: 0 }, { x: 1.8, y: 1.4, z: 5.8 }));
    }
    if (this.plane) {
      const pl = this.plane;
      R.shadowDraw(R.prims.box, M4.compose(M4.create(), M.v3(pl.x, pl.y, pl.z), { x: pl.pitch || 0, y: pl.rot, z: 0 }, { x: 7.2, y: 1.2, z: 8.5 }));
    }
    if (this.drifter) {
      const d = this.drifter;
      R.shadowDraw(R.prims.box, M4.compose(M4.create(), M.v3(d.pos.x, d.pos.y, d.pos.z), { x: 0, y: d.dir, z: 0 }, { x: 2.2, y: 1.2, z: 4.4 }));
    }
    for (const s of this.shelters) {
      const st = s.stats;
      R.shadowDraw(R.prims.cyl, M4.compose(M4.create(), M.v3(s.pos.x, s.y - 0.4, s.pos.z), { x: 0, y: 0, z: 0 },
        { x: st.radius * 2, y: 1.6, z: st.radius * 2 }));
    }
    for (const s of this.sharks) {
      if (s.dead) continue;
      R.shadowDraw(R.prims.box, M4.compose(M4.create(), s.pos, { x: 0, y: -s.dir, z: 0 }, { x: 1.2 * s.scale, y: 1.2 * s.scale, z: 3.6 * s.scale }));
    }
  },

  /* --------------------------------------------------------------- 事件 */
  toast(msg, kind) {
    const now = performance.now();
    if (this.lastToast[msg] && now - this.lastToast[msg] < 1400) return;
    this.lastToast[msg] = now;
    OS.UI.toast(msg, kind);
  },
  shake(amp, dur) {
    if (OS.UI && OS.UI.display && OS.UI.display.shake === false) return;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeTime = Math.max(this.shakeTime, dur);
  },
  shakeApply(pos, dt) {
    if (this.shakeTime <= 0) return;
    const k = Math.min(1, this.shakeTime) * this.shakeAmp;
    pos.x += Math.sin(this.time * 61) * 0.06 * k;
    pos.y += Math.cos(this.time * 53) * 0.06 * k;
    pos.z += Math.sin(this.time * 47) * 0.04 * k;
    void dt;
  },
  onLightning() {
    this.shake(0.5, 0.4);
  },
  onPlayerDeath(cause) {
    const p = this.player;
    if (p.mode === 'ship' || p.mode === 'car' || p.mode === 'drive' || p.mode === 'sub' || p.mode === 'plane') p.mode = 'walk';
    this.raft.helm = false;
    this.raft.throttle = 0;
    this.driveCar = null;
    this._inSub = false;
    this._inPlane = false;
    if (this.submarine) { this.submarine.speed = 0; this.submarine.vy = 0; }
    if (this.plane) { this.plane.speed = 0; this.plane.vy = 0; }
    document.body.classList.remove('ship-mode');
    OS.UI.showDeath(cause);
    OS.UI.setCrosshair(false);
    OS.Input.unlock();
    OS.Audio.thunder();
    this.fade = 0.2;
  },
  onRaftDestroyed() {
    this.player.die('庇護所沉沒');
  },
  respawn() {
    const p = this.player;
    p.dead = false;
    p.health = 55; p.hunger = 40; p.thirst = 40; p.sanity = 55; p.temperature = 36.6;
    p.oxygen = p.maxOxygen;
    p.vel = M.v3(0, 0, 0);
    p.mode = 'walk';
    this.driveCar = null;
    this.submarine = this.submarine || null;
    if (this.submarine) { this.submarine.speed = 0; this.submarine.vy = 0; }
    if (this.plane) { this.plane.speed = 0; this.plane.vy = 0; this.plane.grounded = true; }
    this._inSub = false;
    this._inPlane = false;
    this.build = null;
    this.raft.helm = false;
    this.raft.throttle = 0;
    document.body.classList.remove('ship-mode');
    this.fade = 0.9;
    this.blood = 0;
    this.leviathan = null;
    this.phantom = null;
    this.deathTimer = 0;
    if (this.raft.cells.size === 0) {
      this.raft.reset(OS.Renderer.gl);
      p.addResources({ wood: 4, plastic: 2 });
    }
    p.pos = M.v3(this.raft.center.x, this.raft.y + 0.6, this.raft.center.z);
    this.paused = false;
    OS.UI.showPause(false);
    OS.UI.hideDeath();
    OS.UI.hideHUD(false);
    OS.UI.setCrosshair(true);
    OS.UI.toast('你在殘骸上咳著水醒來。', 'info');
    OS.Input.lock(this.canvas);
  },

  /* --------------------------------------------------------------- 存檔 */
  buildSaveData() {
    const p = this.player;
    const slot = OS.Save.currentSlot();
    const worldCheat = !!OS.Save.registry().slots[slot].cheat;
    return {
      v: 2,
      // 本機存檔：只有時間與地形種子，沒有帳號、雲端或世界設定欄位
      savedAt: Date.now(),
      time: this.time, day: this.day, dayTime: this.dayTime,
      // 種子與世界型態一起保存，跨裝置貼上進度代碼後地形才會一致
      world: {
        seed: this.world.seed || 1337,
        type: OS.Save.worldType(this.world.type),
        slot: this.worldSlot || 0
      },
      // 外掛開啟或世界已被標記作弊，都不能在下次存檔時被沖掉
      cheat: !!(OS.Cheats && OS.Cheats.any()) || worldCheat,
      hotbarLayout: this.hotbarLayout ? this.hotbarLayout.slice() : null,
      weather: { state: OS.Weather.state },
      player: {
        pos: p.pos, yaw: p.yaw, pitch: p.pitch, health: p.health, hunger: p.hunger, thirst: p.thirst,
        stamina: p.stamina, sanity: p.sanity, temperature: p.temperature, inv: p.inv, tools: p.tools, equip: p.equip,
        hotIndex: this.hotIndex, mode: p.mode
      },
      raft: this.raft.toJSON(),
      prog: this.prog,
      groundBuilds: this.groundBuilds.map(b => ({
        t: b.type, gx: b.gx, gz: b.gz, x: b.x, y: b.y, z: b.z, yaw: b.yaw, hp: b.hp,
        fuel: b.fuel, bodyColor: b.bodyColor, name: b.name || undefined, carType: b.carType || undefined,
        propertyId: b.propertyId || undefined, propertyType: b.propertyType || undefined
      })),
      shelters: this.shelters.map(s => ({ tier: s.tier, angle: s.angle })),
      boats: (this.boats && this.boats.length ? this.boats : (this.boat ? [this.boat] : [])).map(b => ({ x: b.pos.x, z: b.pos.z, rot: b.rot, hp: b.hp, tier: b.tier || 1, name: b.name || '', id: b.id, carriedCar: b.carriedCar ? { type: b.carriedCar.type || 'groundCar', carType: b.carriedCar.carType || 'suv', x: b.carriedCar.x, y: b.carriedCar.y, z: b.carriedCar.z, yaw: b.carriedCar.yaw || 0, fuel: b.carriedCar.fuel, hp: b.carriedCar.hp, name: b.carriedCar.name || '', bodyColor: b.carriedCar.bodyColor || b.carriedCar.color || null } : null })),
      boat: this.boat ? { x: this.boat.pos.x, z: this.boat.pos.z, rot: this.boat.rot, hp: this.boat.hp, tier: this.boat.tier || 1, name: this.boat.name || '' } : null,
      submarine: this.submarine ? { x: this.submarine.x, y: this.submarine.y, z: this.submarine.z, rot: this.submarine.rot, hp: this.submarine.hp } : null,
      plane: this.plane ? { x: this.plane.x, y: this.plane.y, z: this.plane.z, rot: this.plane.rot, pitch: this.plane.pitch||0, hp: this.plane.hp, fuel: this.plane.fuel, speed: this.plane.speed||0, grounded: !!this.plane.grounded } : null,
      rep: this.rep,
      stats: this.stats
    };
  },

  save(quiet) {
    const data = this.buildSaveData();
    const ok = OS.Save.write(data);
    if (!quiet) {
      if (ok) this.toast('進度已儲存在這台裝置。', 'good');
      else this.toast('儲存失敗（瀏覽器限制）。', 'bad');
    }
    return ok;
  },

  // 用來判斷兩份本機存檔是否有「實質差異」（只比對種子）。
  _progressFingerprint(d) {
    const p = d.player || {}, prog = d.prog || {};
    return [
      d.day, d.rep || 0,
      (d.world && d.world.seed) || 1337,
      (d.world && d.world.type) || 'standard',
      JSON.stringify(p.inv || {}), JSON.stringify(p.tools || {}),
      p.equip, p.hotIndex,
      Math.round(p.health), Math.round(p.hunger), Math.round(p.thirst), Math.round(p.sanity),
      JSON.stringify(d.raft || {}), JSON.stringify(prog),
      JSON.stringify(d.groundBuilds || []), JSON.stringify(d.shelters || []),
      JSON.stringify(d.boat || null), JSON.stringify(d.stats || {})
    ].join('|');
  },
  applySave(d, opts) {
    if (!d) return;
    this.time = d.time || 0;
    this.day = d.day || 1;
    // 還原地形種子與型態（若舊檔有）；作弊標記同步到世界註冊表
    if (d.world && isFinite(d.world.seed)) this.world.seed = d.world.seed | 0;
    if (d.world && d.world.type) this.world.type = OS.Save.worldType(d.world.type);
    if (d.hotbarLayout && d.hotbarLayout.length === HOTBAR_ITEMS.length) this.setHotbarLayout(d.hotbarLayout);
    if (d.cheat) {
      const slot = (d.world && Number.isFinite(d.world.slot)) ? d.world.slot : this.worldSlot;
      OS.Save.markCheat(slot || 0, true);
    }
    this.dayTime = d.dayTime === undefined ? 0.30 : M.clamp(d.dayTime, 0, 1);
    if (d.weather) OS.Weather.change(d.weather.state);
    const p = this.player;
    // 讀檔一律回到步行狀態，避免卡在 drive/ship/car 卻沒有對應載具
    p.mode = 'walk';
    this.driveCar = null;
    this.submarine = null; this.plane = null;
    this._inSub = false;
    this.raft.helm = false;
    this.raft.throttle = 0;
    document.body.classList.remove('ship-mode');
    if (d.player) {
      p.pos = M.v3(d.player.pos.x, d.player.pos.y, d.player.pos.z);
      p.yaw = d.player.yaw; p.pitch = d.player.pitch;
      p.health = d.player.health; p.hunger = d.player.hunger; p.thirst = d.player.thirst;
      p.stamina = d.player.stamina; p.sanity = d.player.sanity; p.temperature = d.player.temperature;
      p.inv = d.player.inv;
      // 向後相容：舊存檔缺少的列舉物品補 0，不影響既有數值
      const INV_KEYS = ['wood','plastic','metal','cloth','fiber','electronics','alloy',
        'water','food','crop','fishRaw','bandage','repairKit','fuel','flare','pearl','depthCharge'];
      for (const k of INV_KEYS) if (!(k in p.inv)) p.inv[k] = 0;
      p.tools = d.player.tools || { rod: 1, knife: 1 }; p.equip = d.player.equip || 'rod';
      // 舊存檔沒有小刀時自動補發，保證永久工具不會因為更新而消失
      if (!p.tools.rod) { p.tools.rod = 1; p.equip = 'rod'; }
      if (!p.tools.knife) p.tools.knife = 1;
      // 驗證讀入的裝備確實持有，避免出現「拿著不存在的工具」
      if (p.equip !== 'none' && (!EQUIP_SLOTS[p.equip] || !p.hasTool(p.equip))) p.equip = 'rod';
      this.hotIndex = M.clamp(d.player.hotIndex === undefined ? 5 : d.player.hotIndex, 0, HOTBAR_ITEMS.length - 1) | 0;
      this.attackCd = 0; this.swing = 0; this.hitFlash = 0;
    }
    this.prog = OS.Progression.ensure(d.prog);
    this.prog.counters.catalogOwned = Object.keys(this.prog.catalog.owned || {}).length;
    this.prog.counters.codexFound = OS.Progression.codexCount(this);
    if (this.prog.catalog && this.prog.catalog.owned && this.prog.catalog.owned.fighterJet) this.player.inv.fighterJet = 1;
    this._catCache = null;
    this.coinAcc = 0;
    this.shelters = [];
    // 島嶼設施為獨立欄位，舊存檔沒有這個 key 時安全退回空陣列
    this.groundBuilds = [];
    this.trafficCars = [];
    this.cityInterior = null;
    for (const b of (d.groundBuilds || [])) {
      try {
        if (!b || !OS.GROUND_MODULES[b.t] || !isFinite(b.x) || !isFinite(b.z)) continue;
        const CELL = OS.CELL || 2;
        const gx = b.gx === undefined ? Math.round(b.x / CELL) : b.gx;
        const gz = b.gz === undefined ? Math.round(b.z / CELL) : b.gz;
        const terrainY = OS.World.heightAt(gx * CELL, gz * CELL);
        const y = isFinite(terrainY) && terrainY > 0.25 ? terrainY : b.y;
        if (!isFinite(y)) continue;
        this.groundBuilds.push({
          type: b.t, gx, gz, x: gx * CELL, z: gz * CELL, y,
          yaw: b.yaw || 0, hp: b.hp || (OS.GROUND_MODULES[b.t].hp || 80),
          fuel: OS.isCarBuildType(b.t) ? (Number.isFinite(b.fuel) ? b.fuel : 20) : undefined,
          speed: 0,
          name: b.name || undefined,
          carType: b.carType || (OS.GROUND_MODULES[b.t] && OS.GROUND_MODULES[b.t].carType) || undefined,
          bodyColor: Array.isArray(b.bodyColor) ? b.bodyColor : undefined,
          propertyId: b.propertyId || undefined,
          propertyType: b.propertyType || undefined
        });
      } catch (e) { OS.log('groundBuild load fail: ' + e.message, 'warn'); }
    }
    for (const s of (d.shelters || [])) {
      try { this.shelters.push(new OS.Shelter(this, s.tier || 1, s.angle)); }
      catch (e) { OS.log('shelter load fail: ' + e.message, 'warn'); }
    }
    try {
      if (d.raft) this.raft.loadJSON(d.raft, OS.Renderer.gl);
      this.prog.raftLevel = this.raft.level || 0;
      this.raft.setLevel(this.prog.raftLevel, OS.Renderer.gl);
    } catch (e) { OS.log('raft load fail: ' + e.message, 'error'); }
    for (const s of this.shelters) { try { s.updatePlacement(0, this); } catch (e) { OS.log('shelter place fail: ' + e.message, 'warn'); } }
    // Boats: support new boats[] array and legacy single boat
    this.boats = [];
    try {
      const rawBoats = Array.isArray(d.boats) ? d.boats : (d.boat ? [d.boat] : []);
      for (const rb of rawBoats) {
        if (!rb) continue;
        const bx = Number(rb.x), bz = Number(rb.z);
        if (!isFinite(bx) || !isFinite(bz)) continue;
        const bt = M.clamp(Math.round(rb.tier || 1), 1, 10);
        const boat = new Boat(bx, bz, Number(rb.rot) || 0, bt);
        if (isFinite(Number(rb.hp))) boat.hp = M.clamp(Number(rb.hp), 0, boat.maxHp());
        if (rb.name) boat.name = String(rb.name).slice(0, 24);
        if (rb.id) boat.id = String(rb.id);
        if (rb.carriedCar && typeof rb.carriedCar === 'object') {
          boat.carriedCar = {
            type: rb.carriedCar.type || 'groundCar',
            carType: rb.carriedCar.carType || (OS.GROUND_MODULES[rb.carriedCar.type] && OS.GROUND_MODULES[rb.carriedCar.type].carType) || 'suv',
            x: Number(rb.carriedCar.x) || 0, y: Number(rb.carriedCar.y) || 0, z: Number(rb.carriedCar.z) || 0,
            yaw: Number(rb.carriedCar.yaw) || 0,
            fuel: Number.isFinite(rb.carriedCar.fuel) ? rb.carriedCar.fuel : 20,
            hp: Number.isFinite(rb.carriedCar.hp) ? rb.carriedCar.hp : 260,
            name: rb.carriedCar.name ? String(rb.carriedCar.name).slice(0, 24) : '',
            bodyColor: rb.carriedCar.bodyColor || rb.carriedCar.color || null
          };
        }
        this.boats.push(boat);
      }
    } catch (e) { OS.log('boat load fail: ' + e.message, 'warn'); this.boats = []; }
    this.boat = this.boats[0] || null;
    for (const b of this.boats) {
      try { if (b.isCruise()) b.rebuildCruise(OS.Renderer.gl); } catch (e) { OS.log('cruise rebuild fail: ' + e.message, 'warn'); }
    }
    if (this.boats.length && this.boats.some(b => b.isCruise())) { try { this.raft.rebuild(OS.Renderer.gl); } catch(e){} }
    if (!this.boats.length && (this.prog.boatTier || 0) > 0) { try { this.spawnBoat(); } catch(e){ OS.log('spawnBoat fail: '+e.message,'warn'); } }
    this.submarine = null; this.plane = null;
    if (d.submarine && isFinite(d.submarine.x) && isFinite(d.submarine.z)) {
      const sy = isFinite(d.submarine.y) ? d.submarine.y : OS.Waves.height(d.submarine.x, d.submarine.z);
      this.submarine = { x:d.submarine.x, y:sy, z:d.submarine.z, rot:Number(d.submarine.rot)||0, speed:0, vy:0, hp:isFinite(d.submarine.hp)?d.submarine.hp:220, maxHp:220, dive:0 };
    } else if (this.player && this.player.hasTool && this.player.hasTool('submarine')) {
      try { this.spawnSubmarine({ quiet: true }); } catch(e) {}
    }
    if (d.plane && isFinite(d.plane.x) && isFinite(d.plane.z)) {
      const py = isFinite(d.plane.y) ? d.plane.y : Math.max(OS.World.heightAt(d.plane.x,d.plane.z)||0, OS.Waves.height(d.plane.x,d.plane.z)) + 1.2;
      this.plane = { x:d.plane.x, y:py, z:d.plane.z, rot:Number(d.plane.rot)||0, pitch:Number(d.plane.pitch)||0, speed:0, vy:0, hp:isFinite(d.plane.hp)?d.plane.hp:500, maxHp:500, fuel:isFinite(d.plane.fuel)?d.plane.fuel:100, maxFuel:100, grounded: !!d.plane.grounded };
    } else if (this.player && (this.player.inv.fighterJet || (this.prog && this.prog.catalog && this.prog.catalog.owned && this.prog.catalog.owned.fighterJet))) {
      try { this.spawnPlane({ quiet: true }); } catch(e) {}
    }
    this.leviathan = null;
    this.phantom = null;
    this.rep = d.rep || 0;
    this.drifter = null;
    this.build = null;
    this.stats = d.stats || this.stats;
    const loadSharks = Math.max(1, Math.round(2 * this.difficulty.sharks));
    this.sharks = [];
    for (let i = 0; i < loadSharks; i++) {
      const a = (i / loadSharks) * Math.PI * 2;
      this.sharks.push(new OS.Shark(p.pos.x + Math.cos(a) * 24, p.pos.z + Math.sin(a) * 24, 1));
    }
    this.debris.reset();
    this.fish = [];
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, dd = M.rnd(12, 55);
      this.fish.push(new OS.Fish(this.raft.center.x + Math.cos(a) * dd, this.raft.center.z + Math.sin(a) * dd, -M.rnd(1.5, 6), i));
    }
    if (!(opts && opts.quiet)) this.toast('讀取存檔。DAY ' + this.day, 'info');
    this.applyCatalogStats();
    this.ensureOwnedProperties();
    this.selectHotbar(this.hotIndex, true); // 同步 equip 與快捷欄.highlight
  },

  /* 切換／重新生成世界：依世界槽的種子重建地形並讀入該世界進度 */
  applyWorld(i, forceNew) {
    const slot = Math.max(0, Math.min(OS.Save.WORLD_COUNT - 1, i | 0));
    OS.Save.setSlot(slot);
    this.worldSlot = slot;
    const save = (!forceNew) ? OS.Save.read(slot) : null;
    const regSlot = OS.Save.registry().slots[slot];
    const seed = (save && save.world && isFinite(save.world.seed))
      ? (save.world.seed | 0)
      : (regSlot.seed || (slot === 0 ? 1337 : OS.Save.randomSeed()));
    const type = (save && save.world && save.world.type)
      ? OS.Save.worldType(save.world.type)
      : OS.Save.worldType(regSlot.type);
    if (!regSlot.seed) OS.Save.setSeed(slot, seed);
    this.world.seed = seed;
    this.world.type = type;
    if (OS.Renderer && OS.Renderer.ready) { OS.World.generate(OS.Renderer.gl, seed, type); this.spawnTrafficCars(); }
    if (save) this.applySave(save, { quiet: true });
    else {
      this.newGame();
      this.world.seed = seed;
      this.world.type = type;
      this.save(true);
    }
    this.ensureOwnedProperties();
    if (OS.Cheats) OS.Cheats.apply(OS.Mods ? OS.Mods.state : {});
    if (OS.UI) {
      if (OS.UI.buildHotbar) OS.UI.buildHotbar();
      if (OS.UI.updateEconomy) OS.UI.updateEconomy();
      if (OS.UI.renderProgress) OS.UI.renderProgress();
    }
    this.toast('已切換到世界 ' + (slot + 1) + '：' + regSlot.name, 'info');
    return true;
  },

  /* 貼上進度代碼後直接套用到正在進行的遊戲 */
  adoptImportedSave(save, i) {
    const slot = Math.max(0, Math.min(OS.Save.WORLD_COUNT - 1, i | 0));
    this.worldSlot = slot;
    OS.Save.setSlot(slot);
    const seed = (save.world && isFinite(save.world.seed)) ? (save.world.seed | 0) : OS.Save.randomSeed();
    const type = (save.world && save.world.type) ? OS.Save.worldType(save.world.type) : 'standard';
    this.world.seed = seed;
    this.world.type = type;
    if (OS.Renderer && OS.Renderer.ready) { OS.World.generate(OS.Renderer.gl, seed, type); this.spawnTrafficCars(); }
    this.applySave(save, { quiet: true });
    this.ensureOwnedProperties();
    this.save(true);
    if (OS.UI && OS.UI.buildHotbar) OS.UI.buildHotbar();
    return true;
  },

  /* 快捷欄每格物品的自訂配置，長度固定 9 */
  setHotbarLayout(layout) {
    const valid = Array.isArray(layout) && layout.length === HOTBAR_ITEMS.length;
    this.hotbarLayout = valid ? layout.slice() : null;
    if (valid && OS.UI && OS.UI.buildHotbar) OS.UI.buildHotbar();
    return valid;
  }
};

/* 小工具矩陣 */
const _m = M4.create(), _m2 = M4.create(), _m3 = M4.create();
const _afBase = M4.create(), _afLocal = M4.create(), _afLineA = M4.create(), _afLineB = M4.create();
const _afTip = { x: 0, y: 0, z: 0 };
function _t(x, y, z, sx, sy, sz) {
  return M4.compose(M4.create(), M.v3(x, y, z), { x: 0, y: 0, z: 0 }, { x: sx, y: sy, z: sz });
}
// 世界空間「從 a 到 b 的細長圓柱」模型矩陣：圓柱本體沿 Y 軸、中心在 original
// 用來畫釣線（竿尖 → 浮標），可帶一點下垂呈現張力。
function _line(o, a, b, radius) {
  const d = M.vsub(b, a), len = M.vlen(d) || 0.0001;
  const y = M.vmul(d, 1 / len);
  const hint = Math.abs(y.y) > 0.94 ? M.v3(1, 0, 0) : M.v3(0, 1, 0);
  const x = M.vnorm(M.vcross(hint, y));
  const z = M.vcross(y, x);
  const mid = M.v3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  o[0] = x.x * radius; o[1] = x.y * radius; o[2] = x.z * radius; o[3] = 0;
  o[4] = y.x * len; o[5] = y.y * len; o[6] = y.z * len; o[7] = 0;
  o[8] = z.x * radius; o[9] = z.y * radius; o[10] = z.z * radius; o[11] = 0;
  o[12] = mid.x; o[13] = mid.y; o[14] = mid.z; o[15] = 1;
  return o;
}

window.addEventListener('load', async () => {
  const fast = !!window.__fastLoad;
  const wait = (ms) => new Promise(r => setTimeout(r, fast ? 0 : ms));
  OS.UI.setLoading('初始化引擎…', 5);
  await wait(300);
  try {
    Game.init();
    OS.UI.setLoading('讀取模組與外掛設定…', 38);
    await wait(420);
    OS.UI.setLoading('準備海面與世界資料…', 68);
    await wait(380);
    OS.UI.setLoading('準備就緒', 100);
    // 讓首頁前的載入動畫停留更久；rAF 被節流時用計時器收尾
    let hidden = false;
    const finish = () => {
      if (hidden || Game.started || Game._starting) return;
      hidden = true; OS.UI.setLoading(null);
    };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    setTimeout(finish, fast ? 60 : 1500);
  } catch (err) {
    OS.UI.setLoading(null);
    OS.UI.showStart(true);
    OS.log('boot error: ' + err.message + '\n' + err.stack, 'error');
  }
});

})(window.OS);
