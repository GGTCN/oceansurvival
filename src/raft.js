/* ============================================================================
   Ocean Survival: Deep Horizon  —  raft.js
   模組化海上庇護所：網格建造 / 浮力與吃水 / 結構損傷 / 維生設施生產
   ========================================================================== */
'use strict';
(function (OS) {
const M = OS.M, M4 = OS.M4;
const CELL = 2.0;
// 玩家與固定裝備的基準載重；build() 與 update() 共用同一套浮力公式
const BASE_LOAD = 68;
// 甲板高出浪峰的乾舷；波高改為中心與最高波混合，乾舷不必再墊那麼高
const FREEBOARD = 0.48;
const DECK_TOP = 0.06;

/* 模組定義表：成本、重量、耐久、類別 */
const MODULES = OS.MODULES = {
  foundation: { name: '浮筒底座', cat: '結構', cost: { wood: 4, plastic: 2 }, hp: 150, weight: 12, buoy: 92, layer: 'foundation', desc: '擴張庇護所面積，提供浮力。' },
  wall:       { name: '木板牆',   cat: '結構', cost: { wood: 3, cloth: 1 },  hp: 85,  weight: 4,  layer: 'wall', desc: '阻擋風雨，提供遮蔽與精神安定。' },
  roof:       { name: '帆布頂棚', cat: '結構', cost: { wood: 2, cloth: 3 },  hp: 65,  weight: 3,  layer: 'roof', desc: '遮陽避雨，暴雨中保護下方設施。' },
  purifier:   { name: '太陽能蒸餾器', cat: '維生', cost: { plastic: 5, metal: 3, cloth: 2 }, hp: 60, weight: 6, desc: '晴天時緩慢產出飲用水。' },
  rain:       { name: '雨水收集器', cat: '維生', cost: { plastic: 4, cloth: 3 }, hp: 55, weight: 5, desc: '雨天大量收集淡水。' },
  solar:      { name: '太陽能板', cat: '能源', cost: { metal: 4, electronics: 2, plastic: 2 }, hp: 45, weight: 7, desc: '白天為照明與設備充電。' },
  wind:       { name: '風力發電機', cat: '能源', cost: { metal: 6, electronics: 1, wood: 2 }, hp: 60, weight: 9, desc: '風越強發電越多，暴風時效率極高。' },
  farm:       { name: '垂直農場', cat: '維生', cost: { wood: 5, cloth: 3, plastic: 2 }, hp: 55, weight: 6, desc: '定期產出耐鹽作物，可採收食用。' },
  grill:      { name: '燒烤架',   cat: '維生', cost: { metal: 4, wood: 2 }, hp: 50, weight: 5, desc: '把生魚烤熟，大幅提升食物價值。' },
  sharkCage:  { name: '防鯊籠',   cat: '防禦', cost: { metal: 8, wood: 2 }, hp: 110, weight: 8, desc: '環繞庇護所的尖刺鋼架，降低被啃咬傷害。' },
  net:        { name: '打撈網',   cat: '工具', cost: { cloth: 3, wood: 2, fiber: 2 }, hp: 45, weight: 3, desc: '自動撈取漂過來的漂流物。' },
  lamp:       { name: '照明燈',   cat: '維生', cost: { metal: 2, electronics: 1, plastic: 1 }, hp: 35, weight: 2, desc: '夜間照明，減緩精神值下降。' },
  bed:        { name: '吊床',     cat: '維生', cost: { cloth: 5, wood: 2 }, hp: 45, weight: 3, desc: '睡覺可恢復體力與精神。' },
  workbench:  { name: '工作台',   cat: '工具', cost: { wood: 6, metal: 3 }, hp: 80, weight: 7, desc: '解鎖高階合成（快艇、魚叉槍…）。' },
  storage:    { name: '儲物箱',   cat: '工具', cost: { wood: 4, metal: 1 }, hp: 70, weight: 5, desc: '增加隨身資源上限。' },
  waterTank:  { name: '儲水槽',   cat: '維生', cost: { plastic: 6, metal: 2 }, hp: 55, weight: 6, desc: '增加飲水儲存上限。' },
  sail:       { name: '帆具',     cat: '載具', cost: { cloth: 6, wood: 3, fiber: 3 }, hp: 55, weight: 8, desc: '讓庇護所隨風緩慢移動。' },
  helm:       { name: '舵輪',     cat: '載具', cost: { wood: 4, metal: 4, cloth: 1 }, hp: 70, weight: 6, desc: '按 E 掌舵，親自駕駛整座船。W/S 油門、A/D 轉向。' },
  motor:      { name: '舷外機',   cat: '載具', cost: { metal: 8, electronics: 3, alloy: 2 }, hp: 65, weight: 12, desc: '消耗燃料推動庇護所。' },
  desalFilter:{ name: '海水過濾器', cat: '維生', cost: { metal: 10, plastic: 8, electronics: 5, cloth: 3 }, hp: 90, weight: 14,
    desc: '不分晝夜過濾海水，穩定產出飲用水；消耗少量電力。' },
  oilRig:     { name: '海上鑽油井', cat: '能源', cost: { metal: 18, alloy: 10, electronics: 6, plastic: 6 }, hp: 180, weight: 32,
    desc: '從海床抽取原油並精煉成燃料，支援整艘船的電力與航行。' },
  autoFisher: { name: '自動釣魚機', cat: '工具', cost: { metal: 8, electronics: 4, fiber: 4, wood: 4 }, hp: 90, weight: 10,
    desc: '全自動釣魚裝置。最多放置 20 台，可升級至 6 級。從正後方互動可領取漁獲與升級。' }
};
OS.AUTO_FISHER_MAX = 20;
OS.AUTO_FISHER_LEVELS = [
  null,
  { lv: 1, name: '基礎釣魚機', interval: 24, fish: 2, coins: 16,  cost: null },
  { lv: 2, name: '改良釣魚機', interval: 19, fish: 3, coins: 28, cost: { coins: 600, metal: 4, electronics: 2 } },
  { lv: 3, name: '精密釣魚機', interval: 15, fish: 4, coins: 44, cost: { coins: 1400, metal: 6, electronics: 4, alloy: 2 } },
  { lv: 4, name: '高效釣魚機', interval: 11, fish: 5, coins: 72, cost: { coins: 2600, alloy: 4, electronics: 6, fiber: 6 } },
  { lv: 5, name: '智慧釣魚機', interval: 8, fish: 7, coins: 112, cost: { coins: 4800, alloy: 8, electronics: 10, pearl: 1 } },
  { lv: 6, name: '深海釣魚機', interval: 6, fish: 9, coins: 168, cost: { coins: 8200, alloy: 14, electronics: 16, pearl: 3 } }
];
OS.CELL = CELL;

function plankDeck(b, x, y, z, w, d, color, rough) {
  const n = Math.max(3, Math.round(w / 0.42));
  for (let i = 0; i < n; i++) {
    const px = x - w / 2 + w * (i + 0.5) / n;
    const v = 0.86 + 0.22 * M.hash(i * 7, (z * 10) | 0);
    const bleached = 1 + 0.10 * M.hash(i * 3 + 11, (x * 10) | 0);
    b.box(M4.compose(_m, M.v3(px, y - 0.09, z), M.v3(0, 0, 0), M.v3(1, 1, 1)),
      0, 0, 0, w / n * 0.9, 0.18, d, [color[0] * v, color[1] * v * bleached, color[2] * v], rough || 0.82, 0);
    // 細縫與曬白邊：讓木板看起來有厚度、不是一整塊平坦色板
    b.box(M4.compose(_m, M.v3(px + w / n * 0.46, y + 0.006, z), M.v3(0, 0, 0), M.v3(1, 1, 1)),
      0, 0, 0, 0.018, 0.012, d * 0.98, WOOD_D, 0.95, 0);
    b.box(M4.compose(_m, M.v3(px - w / n * 0.30, y + 0.004, z - d * 0.30), M.v3(0, 0, 0), M.v3(1, 1, 1)),
      0, 0, 0, w / n * 0.24, 0.008, 0.012, WOOD_L, 0.9, 0);
  }
}
const _m = M4.create();

const WOOD = [0.40, 0.29, 0.17];
const WOOD_D = [0.27, 0.19, 0.11];
const WOOD_L = [0.50, 0.37, 0.22];
const METAL = [0.44, 0.46, 0.47];
const RUST = [0.40, 0.23, 0.13];
const CLOTH = [0.66, 0.63, 0.55];
const GLASS = [0.55, 0.78, 0.82];
const ROPE = [0.52, 0.43, 0.28];

/* 底座被摧毀後留下的破洞：只畫焦黑邊框與碎板，修復後會補回完整甲板 */
function brokenFoundation(b, x, z) {
  const m = _m;
  const at = (px, py, pz, ry) => M4.compose(m, M.v3(x + px, py, z + pz), M.v3(0, ry || 0, 0), M.v3(1, 1, 1));
  for (const s of [-1, 1]) {
    b.box(at(0, -0.10, s * 0.88), 0, 0, 0, CELL, 0.10, 0.20, [0.10, 0.07, 0.04], 0.98, 0);
    b.box(at(s * 0.88, -0.10, 0), 0, 0, 0, 0.20, 0.10, CELL, [0.10, 0.07, 0.04], 0.98, 0);
  }
  b.box(at(-0.42, -0.02, -0.40, 0.4), 0, 0, 0, 0.85, 0.07, 0.34, [0.24, 0.16, 0.09], 0.95, 0);
  b.box(at(0.38, -0.02, 0.44, -0.5), 0, 0, 0, 0.72, 0.07, 0.30, [0.24, 0.16, 0.09], 0.95, 0);
}

function moduleMesh(b, type, x, z, yaw, hpRatio) {
  const m = _m;
  const set = (px, py, pz, rx, ry, rz) => M4.compose(m, M.v3(x + px, py, z + pz), M.v3(rx || 0, (yaw || 0) + (ry || 0), rz || 0), M.v3(1, 1, 1));
  const dmg = hpRatio !== undefined && hpRatio < 0.45;
  switch (type) {
    case 'foundation': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      plankDeck(b, x, 0, z, CELL, CELL, WOOD, 0.85);
      for (const s of [-1, 1]) {
        b.box(M4.compose(m, M.v3(x, -0.24, z + s * 0.82), M.v3(0, 0, 0), M.v3(1, 1, 1)), 0, 0, 0, CELL, 0.13, 0.22, WOOD_D, 0.9, 0);
        b.box(M4.compose(m, M.v3(x + s * 0.82, -0.24, z), M.v3(0, 0, 0), M.v3(1, 1, 1)), 0, 0, 0, 0.22, 0.13, CELL, WOOD_D, 0.9, 0);
      }
      // 角落繩結：小面積深色綁帶，補上木筏「被組裝起來」的細節
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        b.box(M4.compose(m, M.v3(x + s * 0.72, 0.012, z + t * 0.72), M.v3(0, 0.55, 0), M.v3(1, 1, 1)),
          0, 0, 0, 0.10, 0.045, 0.34, ROPE, 0.96, 0);
      }
      // 側邊長條浮筒：取代原本四個黑圓桶，低調貼在筏身下，不擋中央視線
      for (const s of [-1, 1]) {
        b.cylinder(M4.compose(m, M.v3(x + s * 0.82, -0.46, z), M.v3(Math.PI / 2, 0, 0), M.v3(1, 1, 1)),
          0, 0, 0, 0.17, CELL * 0.94, 10, [0.20, 0.31, 0.34], 0.82, 0.12);
        b.cylinder(M4.compose(m, M.v3(x + s * 0.82, -0.46, z), M.v3(Math.PI / 2, 0, 0), M.v3(1, 1, 1)),
          0, 0, 0, 0.18, 0.10, 10, [0.58, 0.66, 0.68], 0.62, 0.28);
      }
      if (dmg) {
        b.box(set(0.2, 0.04, 0.2, 0, 0.6, 0), 0, 0, 0, 1.1, 0.12, 0.6, [0.20, 0.15, 0.09], 0.95, 0);
      }
      break;
    }
    case 'wall': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      const n = 7;
      for (let i = 0; i < n; i++) {
        const px = -0.9 + i * (1.8 / (n - 1));
        const v = 0.85 + 0.2 * M.hash(i, 3);
        b.box(M4.compose(m, M.v3(x + px, 1.05, z), M.v3(0, 0, 0), M.v3(1, 1, 1)), 0, 0, 0, 0.22, 2.05, 0.12, [WOOD[0]*v, WOOD[1]*v, WOOD[2]*v], 0.86, 0);
      }
      b.box(M4.compose(m, M.v3(x, 0.14, z), M.v3(0,0,0), M.v3(1,1,1)), 0, 0, 0, 2.0, 0.16, 0.2, WOOD_D, 0.9, 0);
      b.box(M4.compose(m, M.v3(x, 2.05, z), M.v3(0,0,0), M.v3(1,1,1)), 0, 0, 0, 2.0, 0.16, 0.2, WOOD_D, 0.9, 0);
      break;
    }
    case 'roof': {
      M4.compose(m, M.v3(x, 2.35, z), M.v3(0.06, yaw || 0, 0.05), M.v3(1, 1, 1));
      b.box(m, 0, 0, 0, 2.05, 0.1, 2.05, CLOTH, 0.9, 0);
      b.box(m, 0, -0.06, 0, 2.1, 0.06, 0.12, WOOD_D, 0.9, 0);
      b.box(m, 0, -0.06, 0, 0.12, 0.06, 2.1, WOOD_D, 0.9, 0);
      break;
    }
    case 'purifier': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.22, 0, 1.5, 0.44, 1.5, WOOD_D, 0.9, 0);
      b.cylinder(m, 0, 0.55, 0, 0.42, 0.35, 10, METAL, 0.55, 0.6);
      // 玻璃錐罩
      b.cylinder(m, 0, 1.12, 0, 0.72, 0.85, 12, GLASS, 0.08, 0.15);
      b.cylinder(m, 0, 1.58, 0, 0.16, 0.2, 6, GLASS, 0.05, 0.1);
      b.cylinder(m, 0, 0.72, 0, 0.05, 0.5, 6, METAL, 0.4, 0.8);
      break;
    }
    case 'rain': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.cylinder(m, 0, 0.5, 0, 0.75, 0.9, 12, [0.52, 0.54, 0.56], 0.6, 0.35);
      b.cylinder(m, 0, 1.18, 0, 0.98, 0.3, 12, CLOTH, 0.9, 0);
      b.cylinder(m, 0, 1.4, 0, 0.8, 0.14, 12, [0.42, 0.44, 0.46], 0.7, 0.3);
      b.box(m, 0, 1.5, 0, 0.12, 0.5, 0.12, METAL, 0.5, 0.7);
      break;
    }
    case 'solar': {
      M4.compose(m, M.v3(x, 0.35, z), M.v3(-0.42, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0, 0, 1.9, 0.08, 1.5, [0.05, 0.07, 0.12], 0.22, 0.35);
      for (let i = 0; i < 5; i++) b.box(m, -0.75 + i * 0.375, 0.06, 0, 0.02, 0.03, 1.4, [0.35, 0.45, 0.55], 0.2, 0.6);
      b.box(m, 0, 0.06, 0.6, 1.9, 0.03, 0.03, [0.55, 0.58, 0.6], 0.3, 0.8);
      b.cylinder(M4.compose(m, M.v3(x, 0.3, z), M.v3(0,0,0), M.v3(1,1,1)), 0, 0, 0, 0.08, 0.6, 6, METAL, 0.5, 0.8);
      break;
    }
    case 'wind': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.cylinder(m, 0, 1.6, 0, 0.09, 3.2, 7, METAL, 0.45, 0.85);
      b.box(m, 0, 3.2, 0, 0.28, 0.28, 0.5, [0.30, 0.32, 0.34], 0.5, 0.85);
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * M.TAU;
        const px = Math.cos(a) * 0.85, py = 3.2 + Math.sin(a) * 0.85;
        b.box(M4.compose(m, M.v3(x + px, py, z + 0.28), M.v3(0, 0, a), M.v3(1, 1, 1)), 0, 0, 0, 1.35, 0.13, 0.03, [0.78, 0.80, 0.82], 0.6, 0.2);
      }
      b.box(m, 0, 0.2, 0, 0.5, 0.4, 0.5, RUST, 0.8, 0.4);
      break;
    }
    case 'farm': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.9, 0, 1.7, 1.8, 0.5, WOOD_D, 0.9, 0);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const gx = -0.5 + c * 0.5, gy = 0.42 + r * 0.52;
          b.box(m, gx, gy, 0.28, 0.42, 0.14, 0.18, [0.28, 0.18, 0.12], 0.95, 0);
          b.box(m, gx, gy + 0.18, 0.32, 0.36, 0.24, 0.1, [0.22, 0.42, 0.18], 0.85, 0);
          b.box(m, gx + 0.05, gy + 0.32, 0.32, 0.32, 0.1, 0.08, [0.32, 0.52, 0.22], 0.8, 0);
        }
      }
      break;
    }
    case 'grill': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.5, 0, 1.1, 0.85, 0.85, [0.22, 0.22, 0.22], 0.7, 0.4);
      b.box(m, 0, 0.96, 0, 1.0, 0.1, 0.8, [0.30, 0.30, 0.30], 0.6, 0.6);
      for (let i = 0; i < 6; i++) b.box(m, -0.4 + i * 0.16, 1.02, 0, 0.035, 0.04, 0.72, [0.55, 0.55, 0.55], 0.4, 0.9);
      b.cylinder(m, 0, 1.15, 0, 0.28, 0.16, 8, [0.15, 0.15, 0.15], 0.5, 0.5);
      break;
    }
    case 'sharkCage': {
      M4.compose(m, V(0), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        b.cylinder(M4.compose(m, M.v3(x + sx * 0.92, 0.1, z + sz * 0.92), M.v3(0, 0, 0), M.v3(1, 1, 1)),
          0, 0, 0, 0.06, 2.2, 5, METAL, 0.5, 0.85);
      }
      for (let i = 0; i < 4; i++) {
        const yy = 0.35 + i * 0.55;
        b.box(M4.compose(m, M.v3(x, yy, z - 0.92), M.v3(0,0,0), M.v3(1,1,1)), 0, 0, 0, 1.9, 0.05, 0.05, METAL, 0.5, 0.85);
        b.box(M4.compose(m, M.v3(x, yy, z + 0.92), M.v3(0,0,0), M.v3(1,1,1)), 0, 0, 0, 1.9, 0.05, 0.05, METAL, 0.5, 0.85);
        b.box(M4.compose(m, M.v3(x - 0.92, yy, z), M.v3(0,0,0), M.v3(1,1,1)), 0, 0, 0, 0.05, 0.05, 1.9, METAL, 0.5, 0.85);
        b.box(M4.compose(m, M.v3(x + 0.92, yy, z), M.v3(0,0,0), M.v3(1,1,1)), 0, 0, 0, 0.05, 0.05, 1.9, METAL, 0.5, 0.85);
      }
      break;
    }
    case 'net': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.cylinder(m, -0.85, 1.0, -0.85, 0.06, 2.0, 5, WOOD_D, 0.9, 0);
      b.cylinder(m,  0.85, 1.0, -0.85, 0.06, 2.0, 5, WOOD_D, 0.9, 0);
      b.box(m, 0, 1.9, -0.85, 1.8, 0.06, 0.06, WOOD_D, 0.9, 0);
      b.box(m, 0, 1.15, -0.75, 1.8, 1.4, 0.04, [0.55, 0.52, 0.44], 0.95, 0);
      break;
    }
    case 'lamp': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.cylinder(m, 0, 0.8, 0, 0.07, 1.6, 6, METAL, 0.5, 0.8);
      b.box(m, 0, 1.62, 0, 0.36, 0.3, 0.36, [0.25, 0.25, 0.25], 0.5, 0.6);
      break;
    }
    case 'bed': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.35, 0, 1.9, 0.16, 1.0, CLOTH, 0.95, 0);
      b.box(m, 0, 0.2, 0, 1.9, 0.2, 0.1, WOOD_D, 0.9, 0);
      b.box(m, 0, 0.5, -0.35, 1.7, 0.14, 0.3, [0.72, 0.70, 0.62], 0.98, 0);
      b.cylinder(m, -0.95, 1.0, 0, 0.05, 2.0, 5, WOOD_D, 0.9, 0);
      b.cylinder(m,  0.95, 1.0, 0, 0.05, 2.0, 5, WOOD_D, 0.9, 0);
      break;
    }
    case 'workbench': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.92, 0, 1.8, 0.14, 0.9, WOOD_L, 0.85, 0);
      for (const sx of [-0.78, 0.78]) b.box(m, sx, 0.45, 0, 0.12, 0.9, 0.12, WOOD_D, 0.9, 0);
      b.box(m, 0.35, 1.05, 0.1, 0.5, 0.1, 0.25, METAL, 0.4, 0.8);
      b.box(m, -0.35, 1.06, -0.1, 0.4, 0.14, 0.3, RUST, 0.6, 0.6);
      b.box(m, 0, 1.3, -0.3, 1.2, 0.5, 0.08, [0.45, 0.40, 0.30], 0.9, 0);
      break;
    }
    case 'storage': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.45, 0, 1.4, 0.9, 1.1, WOOD, 0.88, 0);
      b.box(m, 0, 0.93, 0, 1.45, 0.1, 1.15, WOOD_D, 0.9, 0);
      b.box(m, 0, 0.55, 0.56, 0.3, 0.16, 0.06, METAL, 0.4, 0.8);
      break;
    }
    case 'waterTank': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.cylinder(m, 0, 0.95, 0, 0.7, 1.9, 14, [0.42, 0.56, 0.60], 0.35, 0.25);
      b.cylinder(m, 0, 1.93, 0, 0.72, 0.1, 14, METAL, 0.5, 0.6);
      b.cylinder(m, 0, 0.02, 0, 0.72, 0.1, 14, METAL, 0.5, 0.6);
      b.box(m, 0.6, 0.5, 0, 0.12, 0.7, 0.12, METAL, 0.5, 0.7);
      break;
    }
    case 'sail': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.cylinder(m, 0, 2.6, 0, 0.11, 5.2, 7, WOOD_D, 0.9, 0);
      b.box(m, 0, 3.7, 0.6, 0.08, 0.08, 2.4, WOOD_D, 0.9, 0);
      b.box(m, 0, 2.9, 0.55, 0.05, 3.4, 2.0, CLOTH, 0.95, 0);
      b.cylinder(m, 0, 0.2, 0, 0.5, 0.4, 8, RUST, 0.8, 0.4);
      break;
    }
    case 'helm': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.cylinder(m, 0, 0.85, 0, 0.11, 1.7, 7, WOOD_D, 0.85, 0.1);
      // 舵輪
      b.cylinder(M4.compose(m, M.v3(x, 1.72, z), M.v3(Math.PI / 2, 0, 0), M.v3(1, 1, 1)), 0, 0, 0, 0.42, 0.08, 12, WOOD, 0.8, 0.1);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * M.TAU;
        b.box(M4.compose(m, M.v3(x + Math.cos(a) * 0.22, 1.72 + Math.sin(a) * 0.22, z + 0.02),
          M.v3(0, 0, a), M.v3(1, 1, 1)), 0, 0, 0, 0.44, 0.05, 0.05, WOOD_L, 0.8, 0.1);
      }
      b.box(m, 0, 1.9, 0, 0.26, 0.12, 0.26, METAL, 0.4, 0.8);
      break;
    }
    case 'motor': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.7, 0, 0.8, 1.1, 0.7, [0.18, 0.20, 0.22], 0.6, 0.7);
      b.box(m, 0, 1.28, 0, 0.7, 0.16, 0.6, RUST, 0.7, 0.5);
      b.cylinder(m, 0, 0.1, 0.45, 0.09, 0.8, 6, METAL, 0.35, 0.9);
      b.box(m, 0, 0.1, 0.9, 0.5, 0.04, 0.25, [0.6, 0.6, 0.6], 0.4, 0.8);
      break;
    }
    case 'desalFilter': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.28, 0, 1.35, 0.36, 1.15, METAL, 0.5, 0.6);
      b.cylinder(m, -0.32, 0.86, 0, 0.26, 1.12, 10, [0.82, 0.86, 0.88], 0.35, 0.35);
      b.cylinder(m, 0.32, 0.86, 0, 0.26, 1.12, 10, [0.42, 0.68, 0.78], 0.3, 0.4);
      b.box(m, 0, 1.48, 0, 1.2, 0.12, 1.0, METAL, 0.4, 0.7);
      b.cylinder(m, -0.32, 1.74, 0, 0.12, 0.42, 8, [0.86, 0.94, 1.0], 0.2, 0.2);
      b.box(m, 0, 0.62, -0.6, 0.1, 0.72, 0.08, [0.30, 0.72, 0.86], 0.2, 0.5);
      break;
    }
    case 'oilRig': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.18, 0, 1.7, 0.3, 1.7, RUST, 0.85, 0.35);
      for (const dx of [-0.6, 0.6]) for (const dz of [-0.6, 0.6]) {
        b.cylinder(m, dx, 1.15, dz, 0.08, 1.9, 6, METAL, 0.6, 0.6);
      }
      b.box(m, 0, 2.15, 0, 1.5, 0.16, 1.5, METAL, 0.5, 0.7);
      b.cylinder(m, 0, 3.0, 0, 0.14, 1.8, 8, RUST, 0.7, 0.5);
      b.box(m, 0, 3.95, 0, 0.9, 0.5, 0.9, [0.86, 0.34, 0.18], 0.6, 0.4);
      b.box(m, 0, 4.35, 0, 1.1, 0.12, 1.1, METAL, 0.5, 0.6);
      b.cylinder(m, 0.62, 2.55, 0, 0.22, 0.6, 8, [0.24, 0.26, 0.27], 0.6, 0.5);
      break;
    }
    case 'autoFisher': {
      M4.compose(m, M.v3(x, 0, z), M.v3(0, yaw || 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0.18, 0, 1.2, 0.28, 1.2, [0.28, 0.30, 0.34], 0.55, 0.5);
      b.cylinder(m, 0, 0.95, 0, 0.08, 1.5, 7, METAL, 0.45, 0.8);
      b.box(m, 0, 1.72, 0.28, 0.18, 0.18, 0.7, [0.20, 0.22, 0.26], 0.5, 0.6);
      b.cylinder(M4.compose(m, M.v3(x, 1.72, z + 0.62), M.v3(Math.PI / 2, 0, 0), M.v3(1, 1, 1)), 0, 0, 0, 0.18, 0.12, 10, [0.55, 0.62, 0.68], 0.35, 0.7);
      b.box(m, 0, 1.38, 0.92, 0.04, 0.72, 0.04, [0.75, 0.78, 0.82], 0.4, 0.8);
      b.box(m, 0, 1.02, 0.92, 0.22, 0.06, 0.22, [0.86, 0.34, 0.22], 0.5, 0.3);
      b.box(m, -0.36, 0.45, -0.22, 0.34, 0.32, 0.5, [0.18, 0.42, 0.52], 0.35, 0.25);
      b.box(m, 0.36, 0.45, -0.22, 0.34, 0.32, 0.5, [0.18, 0.42, 0.52], 0.35, 0.25);
      b.box(m, 0, 0.08, -0.72, 0.55, 0.04, 0.25, [0.95, 0.82, 0.35], 0.4, 0.6);
      break;
    }
    default: {
      M4.compose(m, M.v3(x, 0.4, z), M.v3(0, 0, 0), M.v3(1, 1, 1));
      b.box(m, 0, 0, 0, 1.2, 0.8, 1.2, WOOD, 0.9, 0);
    }
  }
}
function V(x) { return M.v3(x, 0, 0); }

/* 木筏升級後長出的船體上層結構（只影響外觀，不動玩家建造） */
function superstructure(b, cx, cz, st, level, lights, deck) {
  const Z = { x: 0, y: 0, z: 0 };
  const box = (x, y, z, sx, sy, sz, col, rough, metal) => {
    b.box(M4.compose(_m, M.v3(x, y, z), Z, M.v3(1, 1, 1)), 0, 0, 0, sx, sy, sz, col, rough === undefined ? 0.7 : rough, metal || 0);
  };
  // 船身大小直接跟著實際鋪設的甲板，而不是用格數開根號推算固定比例，
  // 否則玩家往 X 擴建時，外觀會比甲板窄一大截。
  const spanX = deck ? Math.max(CELL * 3, deck.maxX - deck.minX + CELL) : Math.sqrt(st.cells) * CELL;
  const spanZ = deck ? Math.max(CELL * 3, deck.maxZ - deck.minZ + CELL) : Math.sqrt(st.cells) * CELL * 0.7;
  const L = spanX * 0.94;
  const W = spanZ * 0.88;
  const WHITE = [0.84, 0.86, 0.85];
  const WHITE_D = [0.62, 0.66, 0.67];
  const GOLD = [0.82, 0.66, 0.28];
  const GLASS = [0.20, 0.38, 0.44];
  const DECK = [0.50, 0.37, 0.22];
  const HULL = [0.35, 0.20, 0.13];
  const CRUISE = st.hull >= 8;

  if (st.hull >= 1) {
    box(cx, 0.26, cz - W * 0.92, L * 0.86, 0.34, 0.16, DECK, 0.85, 0);
    box(cx, 0.26, cz + W * 0.92, L * 0.86, 0.34, 0.16, DECK, 0.85, 0);
    box(cx - L * 0.43, 0.26, cz, 0.16, 0.34, W * 1.84, DECK, 0.85, 0);
    box(cx + L * 0.43, 0.26, cz, 0.16, 0.34, W * 1.84, DECK, 0.85, 0);
  }
  if (st.hull >= 2) {
    // 舷側船殼
    for (const s of [-1, 1]) {
      box(cx, -0.08, cz + s * W * 0.99, L * 0.92, 0.52, 0.2, HULL, 0.78, 0.05);
      box(cx, 0.16, cz + s * W * 0.99, L * 0.94, 0.09, 0.26, WHITE_D, 0.5, 0.2);
    }
    // 船首斜削
    box(cx - L * 0.5, 0.06, cz, 1.0, 0.42, W * 1.2, HULL, 0.8, 0.05);
  }
  if (st.hull >= 3 && !CRUISE) {
    // 桅杆與帆（郵輪階段改由多層上層建築與雷達取代）
    const mx = cx + L * 0.12, mz = cz;
    box(mx, 2.6, mz, 0.14, 5.2, 0.14, DECK, 0.85, 0);
    box(mx, 3.55, mz, 0.1, 0.1, W * 1.7, DECK, 0.85, 0);
    box(mx, 2.75, mz, 0.05, 3.0, W * 1.55, [0.74, 0.70, 0.58], 0.95, 0);
    box(mx - 0.05, 4.5, mz, 0.04, 1.0, W * 0.9, [0.66, 0.62, 0.50], 0.95, 0);
  }
  if (st.hull >= 4) {
    // 船長艙：中空可走進去，有門口、儀表、桌、床與暖色照明
    const bx = cx - L * 0.16;
    const cw = 2.6, cd = W * 1.05, ch = 2.1;
    box(bx, 0.06, cz, cw + 0.2, 0.12, cd + 0.2, DECK, 0.86, 0);
    box(bx, ch * 0.5, cz - cd * 0.5, cw, ch, 0.14, WHITE, 0.62, 0.08);
    box(bx - cw * 0.5, ch * 0.5, cz, 0.14, ch, cd, WHITE, 0.62, 0.08);
    box(bx + cw * 0.5, ch * 0.5, cz, 0.14, ch, cd, WHITE, 0.62, 0.08);
    // 前牆留出 0.9 寬的門口
    box(bx - cw * 0.34, ch * 0.5, cz + cd * 0.5, cw * 0.32, ch, 0.14, WHITE, 0.62, 0.08);
    box(bx + cw * 0.34, ch * 0.5, cz + cd * 0.5, cw * 0.32, ch, 0.14, WHITE, 0.62, 0.08);
    box(bx, ch - 0.28, cz + cd * 0.5, cw * 0.36, 0.56, 0.14, WHITE, 0.62, 0.08);
    box(bx, ch + 0.07, cz, cw + 0.3, 0.14, cd + 0.24, WHITE_D, 0.55, 0.12);
    // 兩側舷窗與後窗（玻璃用偏藍金屬色近似）
    for (const s of [-1, 1]) {
      box(bx + s * cw * 0.5, 1.28, cz, 0.05, 0.95, cd * 0.44, [0.22, 0.36, 0.40], 0.15, 0.3);
      box(bx + s * (cw * 0.5 + 0.04), 1.28, cz - cd * 0.26, 0.02, 0.99, 0.06, WHITE_D, 0.55, 0.2);
    }
    box(bx, 1.32, cz - cd * 0.5, cw * 0.52, 0.82, 0.05, [0.22, 0.36, 0.40], 0.15, 0.3);
    // 室內：地毯、航海桌、椅子、折疊床、舵輪與儀表板
    box(bx, 0.14, cz + 0.12, cw * 0.62, 0.03, cd * 0.62, [0.34, 0.16, 0.12], 0.98, 0);
    box(bx + 0.45, 0.68, cz - 0.16, 0.92, 0.08, 0.58, WOOD_L, 0.78, 0);
    for (const dx of [-0.36, 0.36]) for (const dz of [-0.20, 0.20]) {
      box(bx + 0.45 + dx, 0.36, cz - 0.16 + dz, 0.06, 0.6, 0.06, WOOD_D, 0.9, 0);
    }
    box(bx + 0.45, 0.42, cz + 0.52, 0.50, 0.08, 0.44, WOOD, 0.86, 0);
    box(bx + 0.45, 0.68, cz + 0.72, 0.50, 0.48, 0.06, WOOD, 0.86, 0);
    box(bx - 0.82, 0.30, cz - 0.22, 0.96, 0.36, 1.44, WOOD_D, 0.9, 0);
    box(bx - 0.82, 0.52, cz - 0.22, 0.88, 0.16, 1.34, CLOTH, 0.96, 0);
    box(bx - 0.82, 0.63, cz - 0.68, 0.70, 0.12, 0.34, [0.92, 0.90, 0.82], 1, 0);
    // 舵輪：深色圓盤＋握桿
    b.cylinder(M4.compose(_m, M.v3(bx - 0.45, 1.18, cz - cd * 0.5 + 0.20), M.v3(Math.PI / 2, 0, 0), M.v3(1, 1, 1)),
      0, 0, 0, 0.34, 0.09, 14, WOOD_D, 0.82, 0.05);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      box(bx - 0.45 + Math.cos(a) * 0.40, 1.18 + Math.sin(a) * 0.40, cz - cd * 0.5 + 0.20,
        0.06, 0.06, 0.06, WOOD_L, 0.8, 0);
    }
    // 儀表板上的指示燈
    for (let i = -1; i <= 1; i++) {
      box(bx + i * 0.28, 1.16, cz - cd * 0.5 + 0.10, 0.14, 0.10, 0.03,
        i === 0 ? [0.30, 0.72, 0.52] : [0.72, 0.42, 0.18], 0.4, 0.3);
    }
    if (lights) {
      lights.push({ x: bx - 0.55, y: 1.70, z: cz - 0.10, power: true, c: [1, 0.72, 0.36] });
      lights.push({ x: bx + 0.72, y: 1.72, z: cz + 0.12, power: true, c: [1, 0.80, 0.48] });
    }
    // 煙囪
    box(cx + L * 0.22, 2.2, cz, 0.65, 2.4, 0.65, [0.24, 0.24, 0.25], 0.65, 0.2);
    box(cx + L * 0.22, 3.45, cz, 0.8, 0.2, 0.8, [0.64, 0.22, 0.16], 0.7, 0.2);
  }
  if (st.hull >= 5) {
    // 上層甲板與白欄杆
    box(cx + L * 0.16, 1.55, cz, L * 0.46, 0.18, W * 1.5, WHITE, 0.6, 0.08);
    for (let i = 0; i < 7; i++) {
      const px = cx + L * 0.16 - L * 0.2 + i * (L * 0.4 / 6);
      box(px, 1.95, cz - W * 0.72, 0.05, 0.7, 0.05, WHITE_D, 0.5, 0.4);
      box(px, 1.95, cz + W * 0.72, 0.05, 0.7, 0.05, WHITE_D, 0.5, 0.4);
    }
    box(cx + L * 0.16, 2.28, cz - W * 0.72, L * 0.42, 0.06, 0.06, WHITE_D, 0.4, 0.5);
    box(cx + L * 0.16, 2.28, cz + W * 0.72, L * 0.42, 0.06, 0.06, WHITE_D, 0.4, 0.5);
    // 吊燈柱
    box(cx + L * 0.3, 2.1, cz, 0.08, 1.1, 0.08, DECK, 0.8, 0);
  }
  if (st.hull >= 6 && !CRUISE) {
    // 第二層上層建築（郵輪階段由 tower 取代，避免與樓層幾何重疊）
    box(cx + L * 0.08, 2.3, cz, 2.6, 1.3, W * 0.95, WHITE, 0.6, 0.1);
    box(cx + L * 0.08, 3.02, cz, 2.9, 0.14, W * 1.15, WHITE_D, 0.5, 0.15);
    box(cx + L * 0.08, 2.35, cz - W * 0.5, 1.8, 0.55, 0.06, [0.24, 0.38, 0.42], 0.12, 0.3);
    box(cx + L * 0.08, 2.35, cz + W * 0.5, 1.8, 0.55, 0.06, [0.24, 0.38, 0.42], 0.12, 0.3);
    box(cx + L * 0.36, 2.7, cz, 0.55, 1.8, 0.55, [0.22, 0.22, 0.23], 0.6, 0.25);
    box(cx + L * 0.36, 3.6, cz, 0.7, 0.16, 0.7, [0.62, 0.20, 0.15], 0.7, 0.2);
  }
  if (st.hull >= 7) {
    // 郵輪的長白船身、金色飾條與艦橋
    const winN = Math.max(10, Math.min(30, Math.round(L / 2.6)));
    for (const s of [-1, 1]) {
      box(cx, 0.85, cz + s * W * 1.02, L, 1.1, 0.12, WHITE, 0.45, 0.15);
      box(cx, 1.38, cz + s * W * 1.02, L, 0.07, 0.16, GOLD, 0.3, 0.85);
      for (let i = 0; i < winN; i++) {
        const px = cx - L * 0.44 + i * (L * 0.88 / (winN - 1));
        box(px, 1.0, cz + s * W * 1.08, 0.55, 0.38, 0.05, GLASS, 0.12, 0.35);
      }
    }
    if (!CRUISE) {
      box(cx + L * 0.34, 3.4, cz, 1.8, 0.9, W * 0.8, WHITE, 0.55, 0.12);
      box(cx + L * 0.34, 3.9, cz, 2.0, 0.1, W * 0.95, WHITE_D, 0.5, 0.2);
      // 三根煙囪
      for (let i = 0; i < 3; i++) {
        const px = cx + L * (0.24 + i * 0.09);
        box(px, 3.0, cz, 0.5, 2.4, 0.5, [0.78, 0.30, 0.22], 0.55, 0.2);
        box(px, 4.24, cz, 0.62, 0.14, 0.62, [0.16, 0.16, 0.17], 0.6, 0.3);
      }
    }
    // 船尾旗
    box(cx - L * 0.46, 2.2, cz, 0.08, 2.2, 0.08, DECK, 0.8, 0);
    box(cx - L * 0.46 + 0.45, 2.9, cz, 0.9, 0.55, 0.04, [0.52, 0.14, 0.14], 0.9, 0);

    // 郵輪室內：中央走道、兩側座椅與餐桌、天花板扶手燈
    box(cx, 0.10, cz, L * 0.62, 0.03, 0.92, [0.36, 0.18, 0.14], 0.98, 0);
    for (let i = 0; i < 5; i++) {
      const px = cx - L * 0.28 + i * (L * 0.56 / 4);
      for (const s of [-1, 1]) {
        const pz = cz + s * W * 0.52;
        box(px, 0.62, pz, 0.76, 0.07, 0.62, WOOD_L, 0.78, 0);
        for (const dx of [-0.28, 0.28]) box(px + dx, 0.34, pz, 0.05, 0.54, 0.05, METAL, 0.5, 0.5);
        box(px, 0.38, pz + s * 0.56, 0.56, 0.07, 0.46, [0.30, 0.34, 0.38], 0.88, 0);
        box(px, 0.64, pz + s * 0.74, 0.56, 0.46, 0.06, [0.30, 0.34, 0.38], 0.88, 0);
        // 桌上的杯子
        b.cylinder(M4.compose(_m, M.v3(px, 0.74, pz), M.v3(0, 0, 0), M.v3(1, 1, 1)),
          0, 0, 0, 0.06, 0.14, 8, [0.86, 0.86, 0.80], 0.35, 0.1);
      }
      if (lights && i % 2 === 0) {
        lights.push({ x: px, y: 1.22, z: cz, power: true, c: [1, 0.80, 0.48] });
      }
    }
    for (const s of [-1, 1]) {
      box(cx, 1.30, cz + s * W * 0.28, L * 0.60, 0.06, 0.06, GOLD, 0.4, 0.7);
    }
  }

  /* --------------------------------------------------------------- 多層豪華郵輪（完整版）
     真實可進入的多層郵輪：大廳中庭、餐廳酒吧、客艙走廊、套房、觀景廊、艦橋。
     樓層可站立、樓梯/電梯可互動上下層，內部牆體與家具具備簡易碰撞。 */
  const floorsOut = [];
  const stairsOut = [];
  const collidersOut = [];
  const addCol = (minX, maxX, minZ, maxZ, minY, maxY) => { collidersOut.push({ minX, maxX, minZ, maxZ, minY, maxY }); };
  const addBoxCol = (cx0, cy0, cz0, sx, sy, sz) => addCol(cx0 - sx / 2, cx0 + sx / 2, cz0 - sz / 2, cz0 + sz / 2, cy0 - sy / 2, cy0 + sy / 2);
  if (CRUISE) {
    const floors = st.hull >= 18 ? 6 : st.hull >= 16 ? 5 : st.hull >= 14 ? 4
      : st.hull >= 12 ? 3 : st.hull >= 10 ? 2 : 1;
    const baseY = 2.55, floorH = 3.2;
    const tx = cx - L * 0.04;
    const tw0 = Math.min(L * 0.82, Math.max(9.6, L * 0.62));
    const td0 = Math.min(W * 1.45, Math.max(7.2, W * 1.05));
    const roomNames = ['皇家大廳中庭', '海平線餐廳酒吧', '豪華客艙走廊', '海景套房層', '空中觀景酒廊', '艦橋指揮層'];

    for (let f = 0; f < floors; f++) {
      const y = baseY + f * floorH;
      const k = 1 - f * 0.03;
      const tw = tw0 * k, td = td0 * k;
      const floorY = y + 0.08;
      const ceilY = y + floorH;
      const innerH = floorH - 0.16;
      const minX = tx - tw * 0.5, maxX = tx + tw * 0.5, minZ = cz - td * 0.5, maxZ = cz + td * 0.5;
      floorsOut.push({ minX, maxX, minZ, maxZ, localY: floorY, name: roomNames[f] || '豪華甲板' });

      // 垂直動線：電梯 + 樓梯
      const elevX = tx - tw * 0.28, elevZ = cz - td * 0.05;
      const stairX = tx + tw * 0.30, stairZ = cz - td * 0.05;
      if (f < floors - 1) {
        stairsOut.push({ x: stairX, z: stairZ, from: f, to: f + 1, fromY: floorY, toY: floorY + floorH, label: '樓梯上樓（' + (roomNames[f + 1] || '上層') + '）' });
        stairsOut.push({ x: elevX, z: elevZ, from: f, to: f + 1, fromY: floorY, toY: floorY + floorH, label: '電梯上樓（' + (roomNames[f + 1] || '上層') + '）' });
      }
      if (f > 0) {
        stairsOut.push({ x: stairX, z: stairZ, from: f, to: f - 1, fromY: floorY, toY: floorY - floorH, label: '樓梯下樓（' + (roomNames[f - 1] || '下層') + '）' });
        stairsOut.push({ x: elevX, z: elevZ, from: f, to: f - 1, fromY: floorY, toY: floorY - floorH, label: '電梯下樓（' + (roomNames[f - 1] || '下層') + '）' });
      }
      if (f === 0) {
        stairsOut.push({ x: tx, z: cz + td * 0.56, from: -1, to: 0, fromY: DECK_TOP, toY: floorY, label: '進入皇家大廳中庭' });
        stairsOut.push({ x: stairX, z: stairZ, from: 0, to: -1, fromY: floorY, toY: DECK_TOP, label: '下樓至主甲板' });
        stairsOut.push({ x: elevX, z: elevZ, from: 0, to: -1, fromY: floorY, toY: DECK_TOP, label: '電梯至主甲板' });
      }

      // 地板/天花/地毯
      box(tx, y, cz, tw + 0.9, 0.16, td + 0.9, WHITE_D, 0.55, 0.12);
      box(tx, ceilY, cz, tw + 1.0, 0.16, td + 1.0, WHITE, 0.5, 0.15);
      box(tx, y + 0.10, cz, tw * 0.96, 0.03, td * 0.96, f === 1 ? [0.42, 0.18, 0.16] : (f >= 2 ? [0.48, 0.38, 0.28] : [0.58, 0.46, 0.30]), 0.92, 0.02);
      box(tx, y + 0.115, cz, tw * 0.30, 0.02, td * 0.90, [0.78, 0.72, 0.62], 0.7, 0.08);
      box(tx, ceilY - 0.10, cz, tw * 0.94, 0.03, td * 0.94, [0.92, 0.91, 0.88], 0.45, 0.08);

      // 外牆（前門留門洞）與碰撞
      const doorW = Math.max(2.2, Math.min(3.6, tw * 0.22));
      const wallT = 0.16;
      box(tx - (tw / 4 + doorW / 4), y + innerH * 0.5, maxZ, tw / 2 - doorW / 2, innerH, wallT, WHITE, 0.52, 0.1);
      box(tx + (tw / 4 + doorW / 4), y + innerH * 0.5, maxZ, tw / 2 - doorW / 2, innerH, wallT, WHITE, 0.52, 0.1);
      box(tx, y + innerH - 0.35, maxZ, doorW, 0.7, wallT, WHITE, 0.52, 0.1);
      box(tx, y + innerH * 0.5, minZ, tw, innerH, wallT, WHITE, 0.52, 0.1);
      box(minX, y + innerH * 0.5, cz, wallT, innerH, td, WHITE, 0.52, 0.1);
      box(maxX, y + innerH * 0.5, cz, wallT, innerH, td, WHITE, 0.52, 0.1);
      addCol(minX, tx - doorW / 2, maxZ - wallT / 2, maxZ + wallT / 2, y, ceilY);
      addCol(tx + doorW / 2, maxX, maxZ - wallT / 2, maxZ + wallT / 2, y, ceilY);
      addCol(minX, maxX, minZ - wallT / 2, minZ + wallT / 2, y, ceilY);
      addCol(minX - wallT / 2, minX + wallT / 2, minZ, maxZ, y, ceilY);
      addCol(maxX - wallT / 2, maxX + wallT / 2, minZ, maxZ, y, ceilY);

      // 玻璃窗帶
      const panes = Math.max(7, Math.min(20, Math.round(tw / 0.9)));
      for (const s of [-1, 1]) {
        box(tx, y + floorH * 0.58, cz + s * (td * 0.5 + 0.02), tw * 0.92, 1.2, 0.05, GLASS, 0.08, 0.45);
        for (let i = 0; i < panes; i++) {
          const px = tx - tw * 0.46 + i * (tw * 0.92 / (panes - 1));
          box(px, y + floorH * 0.58, cz + s * (td * 0.5 + 0.05), 0.06, 1.26, 0.04, WHITE_D, 0.5, 0.2);
        }
      }
      box(minX - 0.02, y + floorH * 0.58, cz, 0.05, 1.2, td * 0.74, GLASS, 0.08, 0.45);
      box(maxX + 0.02, y + floorH * 0.58, cz, 0.05, 1.2, td * 0.74, GLASS, 0.08, 0.45);
      box(tx, y + floorH - 0.16, cz, tw + 0.7, 0.08, td + 0.7, GOLD, 0.32, 0.82);

      // 內部分區與門洞
      const hallW = Math.max(1.9, tw * 0.16);
      const partZ1 = cz - hallW * 0.55, partZ2 = cz + hallW * 0.55;
      const doorXs = [-tw * 0.34, -tw * 0.08, tw * 0.18];
      const segs = (z) => {
        const xs = [minX + 0.2, ...doorXs.map(d => tx + d - 0.7), ...doorXs.map(d => tx + d + 0.7), maxX - 0.2].sort((a, b) => a - b);
        for (let i = 0; i < xs.length - 1; i += 2) {
          const a = xs[i], b2 = xs[i + 1];
          if (b2 - a < 0.3) continue;
          const mid = (a + b2) / 2, w = b2 - a;
          box(mid, y + innerH * 0.5, z, w, innerH, 0.10, [0.93, 0.91, 0.87], 0.55, 0.05);
          addCol(a, b2, z - 0.08, z + 0.08, y, ceilY);
          box(mid, y + innerH - 0.3, z, Math.min(w, 1.4), 0.6, 0.12, [0.93, 0.91, 0.87], 0.55, 0.05);
        }
      };
      segs(partZ1); segs(partZ2);

      // 電梯井與樓梯間視覺/碰撞
      box(elevX, y + innerH * 0.5, elevZ, 1.8, innerH, 1.8, [0.82, 0.84, 0.86], 0.35, 0.25);
      box(elevX, y + innerH * 0.5, elevZ + 0.92, 1.2, innerH * 0.75, 0.08, [0.76, 0.80, 0.86], 0.2, 0.4); // 電梯門
      addCol(elevX - 0.95, elevX + 0.95, elevZ - 0.95, elevZ - 0.82, y, ceilY);
      addCol(elevX - 0.95, elevX - 0.82, elevZ - 0.95, elevZ + 0.95, y, ceilY);
      addCol(elevX + 0.82, elevX + 0.95, elevZ - 0.95, elevZ + 0.95, y, ceilY);
      box(stairX, y + innerH * 0.5, stairZ, 1.6, innerH, 2.4, [0.84, 0.82, 0.78], 0.6, 0.08);
      addCol(stairX - 0.85, stairX + 0.85, stairZ - 1.25, stairZ - 1.12, y, ceilY);
      addCol(stairX - 0.85, stairX - 0.72, stairZ - 1.25, stairZ + 1.25, y, ceilY);
      addCol(stairX + 0.72, stairX + 0.85, stairZ - 1.25, stairZ + 1.25, y, ceilY);
      for (let s = 0; s < 9; s++) box(stairX, y + 0.18 + s * (floorH / 10), stairZ - 0.9 + s * 0.2, 1.25, 0.08, 0.34, [0.58, 0.46, 0.30], 0.78, 0.05);

      // 照明
      const lampY = y + floorH - 0.45;
      for (let i = 0; i < 5; i++) {
        const px = tx - tw * 0.34 + i * (tw * 0.68 / 4);
        if (lights) lights.push({ x: px, y: lampY, z: cz, power: true, c: f === 1 ? [1, 0.86, 0.62] : [1, 0.93, 0.80] });
        box(px, ceilY - 0.16, cz, 0.7, 0.06, 0.7, [0.95, 0.88, 0.70], 0.25, 0.35);
      }

      // 樓層特色家具
      if (f === 0) {
        // 皇家大廳：中庭吊燈、接待櫃台、休憩沙發、鋼琴角
        box(tx, y + 0.18, cz + 0.2, 3.4, 0.08, 3.4, GOLD, 0.35, 0.75);
        b.cylinder(M4.compose(_m, M.v3(tx, y + 1.25, cz + 0.2), M.v3(0, 0, 0), M.v3(1, 1, 1)), 0, 0, 0, 0.75, 2.2, 14, [0.96, 0.94, 0.90], 0.3, 0.15);
        b.cylinder(M4.compose(_m, M.v3(tx, y + 2.35, cz + 0.2), M.v3(0, 0, 0), M.v3(1, 1, 1)), 0, 0, 0, 1.1, 0.12, 16, GOLD, 0.28, 0.8);
        if (lights) lights.push({ x: tx, y: y + 2.3, z: cz + 0.2, power: true, c: [1, 0.92, 0.74] });
        box(tx + tw * 0.18, y + 0.55, cz + td * 0.22, 3.0, 0.9, 0.9, [0.28, 0.20, 0.16], 0.55, 0.08); // 接待櫃台
        addBoxCol(tx + tw * 0.18, y + 0.55, cz + td * 0.22, 3.0, 0.9, 0.9);
        box(tx + tw * 0.18, y + 1.05, cz + td * 0.22, 3.1, 0.08, 1.0, [0.42, 0.32, 0.22], 0.45, 0.12);
        for (const s of [-1, 1]) {
          box(tx + s * 2.6, y + 0.45, cz - td * 0.24, 1.8, 0.45, 0.9, [0.35, 0.24, 0.40], 0.9, 0.02);
          box(tx + s * 2.6, y + 0.78, cz - td * 0.24 - s * 0.02, 1.8, 0.35, 0.18, [0.38, 0.27, 0.44], 0.9, 0.02);
          addBoxCol(tx + s * 2.6, y + 0.45, cz - td * 0.24, 1.8, 0.5, 0.9);
          box(tx + s * 3.8, y + 0.35, cz - td * 0.10, 0.5, 0.55, 0.5, [0.22, 0.32, 0.24], 0.95, 0); // 盆栽
        }
        box(tx - tw * 0.28, y + 0.5, cz - td * 0.22, 1.6, 0.8, 1.1, [0.12, 0.12, 0.13], 0.4, 0.2); // 鋼琴
        addBoxCol(tx - tw * 0.28, y + 0.5, cz - td * 0.22, 1.6, 0.8, 1.1);
      } else if (f === 1) {
        // 海平線餐廳酒吧：吧台、餐桌、廚房備餐台
        box(tx - tw * 0.08, y + 0.95, cz - td * 0.30, tw * 0.42, 0.9, 0.65, [0.22, 0.16, 0.14], 0.45, 0.15); // 吧台
        addBoxCol(tx - tw * 0.08, y + 0.95, cz - td * 0.30, tw * 0.42, 0.9, 0.65);
        box(tx - tw * 0.08, y + 1.45, cz - td * 0.30, tw * 0.44, 0.06, 0.75, [0.50, 0.38, 0.26], 0.4, 0.2);
        for (let i = -2; i <= 2; i++) {
          const sx = tx - tw * 0.22 + i * (tw * 0.11);
          box(sx, y + 0.45, cz - td * 0.30 + 0.45, 0.32, 0.45, 0.32, [0.36, 0.22, 0.18], 0.8, 0.02);
        }
        box(tx + tw * 0.28, y + 0.9, cz - td * 0.28, tw * 0.18, 0.9, 0.7, [0.86, 0.86, 0.84], 0.35, 0.18); // 備餐台
        addBoxCol(tx + tw * 0.28, y + 0.9, cz - td * 0.28, tw * 0.18, 0.9, 0.7);
        for (let i = -2; i <= 2; i++) {
          const px = tx + i * 1.9, pz = cz + td * 0.18;
          box(px, y + 0.78, pz, 1.4, 0.08, 0.85, WOOD_L, 0.72, 0.05);
          b.cylinder(M4.compose(_m, M.v3(px, y + 0.42, pz), M.v3(0, 0, 0), M.v3(1, 1, 1)), 0, 0, 0, 0.08, 0.64, 8, [0.55, 0.55, 0.58], 0.35, 0.5);
          for (const dz of [-0.58, 0.58]) { box(px, y + 0.42, pz + dz, 1.0, 0.08, 0.38, [0.40, 0.18, 0.16], 0.9, 0.02); addBoxCol(px, y + 0.42, pz + dz, 1.0, 0.45, 0.38); }
          addBoxCol(px, y + 0.78, pz, 1.4, 0.08, 0.85);
        }
      } else {
        // 客艙層：每側兩間艙房 + 衛浴隔間 + 走廊門框
        for (const s of [-1, 1]) {
          const sideMinZ = s < 0 ? minZ + 0.2 : partZ2 + 0.12;
          const sideMaxZ = s < 0 ? partZ1 - 0.12 : maxZ - 0.2;
          const sideMidZ = (sideMinZ + sideMaxZ) / 2;
          const roomDepth = Math.abs(sideMaxZ - sideMinZ);
          // 艙房分隔牆（中間留門洞）
          const divX = tx + tw * 0.08;
          box(divX, y + innerH * 0.5, sideMidZ - roomDepth * 0.28, 0.08, innerH, roomDepth * 0.44, [0.93, 0.91, 0.87], 0.55, 0.05);
          box(divX, y + innerH * 0.5, sideMidZ + roomDepth * 0.28, 0.08, innerH, roomDepth * 0.44, [0.93, 0.91, 0.87], 0.55, 0.05);
          box(divX, y + innerH - 0.32, sideMidZ, 0.08, 0.64, roomDepth * 0.12, [0.93, 0.91, 0.87], 0.55, 0.05);
          addCol(divX - 0.05, divX + 0.05, sideMinZ, sideMidZ - roomDepth * 0.06, y, ceilY);
          addCol(divX - 0.05, divX + 0.05, sideMidZ + roomDepth * 0.06, sideMaxZ, y, ceilY);
          for (let r = 0; r < 2; r++) {
            const bx = tx - tw * 0.12 + r * tw * 0.26;
            const bz = sideMidZ + (r === 0 ? -roomDepth * 0.24 : roomDepth * 0.24);
            // 床
            box(bx, y + 0.42, bz, 1.9, 0.28, 1.25, [0.86, 0.84, 0.78], 0.95, 0);
            box(bx, y + 0.62, bz, 1.8, 0.14, 1.15, [0.96, 0.95, 0.93], 0.96, 0);
            box(bx, y + 0.82, bz - s * 0.42, 1.3, 0.18, 0.28, [0.99, 0.98, 0.96], 0.98, 0);
            addBoxCol(bx, y + 0.45, bz, 1.9, 0.5, 1.25);
            // 床頭櫃 + 檯燈
            box(bx + 1.15, y + 0.55, bz - s * 0.12, 0.45, 0.9, 0.45, WOOD_D, 0.72, 0.04);
            addBoxCol(bx + 1.15, y + 0.55, bz - s * 0.12, 0.45, 0.9, 0.45);
            box(bx + 1.15, y + 1.05, bz - s * 0.12, 0.18, 0.22, 0.18, [1, 0.92, 0.72], 0.3, 0.2);
            // 衣櫃
            box(bx - 1.2, y + 1.0, bz, 0.55, 1.85, 1.0, WOOD_D, 0.7, 0.04);
            addBoxCol(bx - 1.2, y + 1.0, bz, 0.55, 1.85, 1.0);
            // 小書桌
            box(bx + 0.1, y + 0.74, bz + s * 0.72, 1.1, 0.06, 0.55, WOOD_L, 0.72, 0.05);
            addBoxCol(bx + 0.1, y + 0.74, bz + s * 0.72, 1.1, 0.06, 0.55);
            // 衛浴隔間（簡化）
            const bathX = tx + tw * 0.32, bathZ = bz;
            box(bathX, y + innerH * 0.5, bathZ - s * 0.55, 1.2, innerH, 0.08, [0.88, 0.92, 0.94], 0.35, 0.15);
            box(bathX - 0.56, y + innerH * 0.5, bathZ, 0.08, innerH, 1.1, [0.88, 0.92, 0.94], 0.35, 0.15);
            box(bathX + 0.56, y + innerH * 0.5, bathZ, 0.08, innerH, 1.1, [0.88, 0.92, 0.94], 0.35, 0.15);
            box(bathX, y + 0.22, bathZ, 0.9, 0.28, 0.7, [0.92, 0.94, 0.96], 0.2, 0.2); // 浴缸/淋浴底座
            addCol(bathX - 0.6, bathX + 0.6, bathZ - s * 0.55 - 0.04, bathZ - s * 0.55 + 0.04, y, ceilY);
            addCol(bathX - 0.6, bathX - 0.52, bathZ - 0.55, bathZ + 0.55, y, ceilY);
            addCol(bathX + 0.52, bathX + 0.6, bathZ - 0.55, bathZ + 0.55, y, ceilY);
          }
        }
      }

      // 外部觀景陽台欄杆
      const railN = Math.max(7, Math.min(20, Math.round(tw / 1.0)));
      for (let i = 0; i < railN; i++) {
        const px = tx - tw * 0.5 + i * (tw / (railN - 1));
        for (const s of [-1, 1]) box(px, y + floorH + 0.42, cz + s * (td * 0.5 + 0.28), 0.06, 0.68, 0.06, WHITE_D, 0.5, 0.4);
      }
      for (const s of [-1, 1]) box(tx, y + floorH + 0.75, cz + s * (td * 0.5 + 0.28), tw + 0.1, 0.07, 0.07, GOLD, 0.35, 0.7);
    }

    // 頂層陽光露天甲板 + 艦橋觀景台
    const topY = baseY + floors * floorH;
    const deckW = tw0 * 0.84, deckD = td0 * 0.80;
    const topFloorY = topY + 0.08;
    const lastFloorY = baseY + (floors - 1) * floorH + 0.08;
    floorsOut.push({ minX: tx - deckW * 0.5, maxX: tx + deckW * 0.5, minZ: cz - deckD * 0.5, maxZ: cz + deckD * 0.5, localY: topFloorY, name: '陽光露天甲板' });
    stairsOut.push({ x: tx + tw0 * 0.22, z: cz, from: floors - 1, to: floors, fromY: lastFloorY, toY: topFloorY, label: '上樓至陽光露天甲板' });
    stairsOut.push({ x: tx + tw0 * 0.22, z: cz, from: floors, to: floors - 1, fromY: topFloorY, toY: lastFloorY, label: '下樓至' + (roomNames[floors - 1] || '下層') });
    box(tx, topY, cz, deckW + 0.8, 0.16, deckD + 0.8, WHITE_D, 0.55, 0.12);
    box(tx, topY + 0.10, cz, deckW * 0.96, 0.03, deckD * 0.96, [0.76, 0.72, 0.66], 0.72, 0.06);
    // 玻璃欄杆
    const rN = Math.max(8, Math.min(22, Math.round(deckW / 0.9)));
    for (let i = 0; i < rN; i++) {
      const px = tx - deckW * 0.5 + i * (deckW / (rN - 1));
      for (const s of [-1, 1]) box(px, topY + 0.55, cz + s * (deckD * 0.5 + 0.12), 0.05, 0.9, 0.05, WHITE_D, 0.4, 0.4);
    }
    for (const s of [-1, 1]) {
      box(tx, topY + 1.0, cz + s * (deckD * 0.5 + 0.12), deckW + 0.1, 0.05, 0.05, GOLD, 0.35, 0.7);
      box(tx, topY + 0.72, cz + s * (deckD * 0.5 + 0.12), deckW * 0.92, 0.5, 0.03, GLASS, 0.08, 0.45);
    }
    // 無邊際泳池（池緣碰撞，池內可視為裝飾水面）
    const poolX = tx - deckW * 0.12, poolZ = cz + deckD * 0.12, poolW = deckW * 0.34, poolD = deckD * 0.28;
    box(poolX, topY + 0.14, poolZ, poolW, 0.08, poolD, [0.85, 0.87, 0.88], 0.35, 0.2);
    box(poolX, topY + 0.22, poolZ, poolW - 0.2, 0.12, poolD - 0.2, [0.18, 0.58, 0.78], 0.06, 0.25);
    for (const s of [-1, 1]) { addBoxCol(poolX, topY + 0.35, poolZ + s * (poolD / 2 - 0.08), poolW, 0.5, 0.16); addBoxCol(poolX + s * (poolW / 2 - 0.08), topY + 0.35, poolZ, 0.16, 0.5, poolD); }
    // 躺椅、遮陽傘與吧台
    for (let i = -2; i <= 2; i++) {
      const lx = tx - deckW * 0.32 + i * 1.3, lz = cz - deckD * 0.28;
      box(lx, topY + 0.28, lz, 0.72, 0.12, 1.8, [0.92, 0.90, 0.84], 0.9, 0.02);
      box(lx, topY + 0.82, lz - 0.15, 0.05, 1.1, 0.05, [0.72, 0.72, 0.74], 0.4, 0.4);
      box(lx, topY + 1.32, lz - 0.15, 0.9, 0.04, 0.9, [0.88, 0.36, 0.32], 0.85, 0.02);
      addBoxCol(lx, topY + 0.28, lz, 0.72, 0.12, 1.8);
    }
    box(tx + deckW * 0.28, topY + 0.95, cz - deckD * 0.18, 2.8, 0.9, 0.8, [0.22, 0.16, 0.14], 0.45, 0.15);
    addBoxCol(tx + deckW * 0.28, topY + 0.95, cz - deckD * 0.18, 2.8, 0.9, 0.8);
    for (let i = -1; i <= 1; i++) { box(tx + deckW * 0.28 + i * 0.7, topY + 0.45, cz - deckD * 0.18 + 0.55, 0.34, 0.45, 0.34, [0.36, 0.22, 0.18], 0.8, 0.02); }
    if (lights) lights.push({ x: tx, y: topY + 2.2, z: cz, power: true, c: [1, 0.95, 0.82] });

    // 艦橋觀景台（在露天甲板上方後段）
    const capW = tw0 * 0.52, capD = td0 * 0.36;
    const capX = tx, capZ = cz - deckD * 0.18;
    box(capX, topY + 0.72, capZ, capW, 1.2, capD, WHITE, 0.5, 0.12);
    box(capX, topY + 0.18, capZ, capW * 0.94, 0.04, capD * 0.94, [0.20, 0.24, 0.28], 0.55, 0.2);
    // 前後玻璃、側牆與門洞
    box(capX, topY + 0.95, capZ - capD * 0.5 - 0.02, capW * 0.92, 0.65, 0.05, GLASS, 0.08, 0.45);
    const capDoorW = 1.4;
    box(capX - capW * 0.28, topY + 0.95, capZ + capD * 0.5 + 0.02, capW * 0.36, 0.65, 0.05, GLASS, 0.08, 0.45);
    box(capX + capW * 0.28, topY + 0.95, capZ + capD * 0.5 + 0.02, capW * 0.36, 0.65, 0.05, GLASS, 0.08, 0.45);
    for (const s of [-1, 1]) box(capX + s * (capW * 0.5 + 0.02), topY + 0.72, capZ, 0.08, 1.2, capD, WHITE, 0.52, 0.1);
    box(capX, topY + 1.38, capZ, capW + 0.45, 0.12, capD + 0.45, WHITE_D, 0.5, 0.18);
    addCol(capX - capW * 0.5, capX + capW * 0.5, capZ - capD * 0.5 - 0.05, capZ - capD * 0.5 + 0.05, topY, topY + 1.35);
    addCol(capX - capW * 0.5, capX - capDoorW / 2, capZ + capD * 0.5 - 0.05, capZ + capD * 0.5 + 0.05, topY, topY + 1.35);
    addCol(capX + capDoorW / 2, capX + capW * 0.5, capZ + capD * 0.5 - 0.05, capZ + capD * 0.5 + 0.05, topY, topY + 1.35);
    addCol(capX - capW * 0.5 - 0.05, capX - capW * 0.5 + 0.05, capZ - capD * 0.5, capZ + capD * 0.5, topY, topY + 1.35);
    addCol(capX + capW * 0.5 - 0.05, capX + capW * 0.5 + 0.05, capZ - capD * 0.5, capZ + capD * 0.5, topY, topY + 1.35);
    // 艦橋內部控制台
    box(capX, topY + 0.72, capZ - capD * 0.22, capW * 0.62, 0.55, 0.45, [0.18, 0.20, 0.24], 0.45, 0.25);
    box(capX, topY + 1.02, capZ - capD * 0.22, capW * 0.58, 0.06, 0.38, [0.24, 0.46, 0.52], 0.2, 0.35);
    addBoxCol(capX, topY + 0.72, capZ - capD * 0.22, capW * 0.62, 0.55, 0.45);
    box(capX, topY + 2.6, capZ, 0.14, 2.4, 0.14, METAL, 0.5, 0.6);
    box(capX, topY + 3.55, capZ, 0.09, 0.09, capD * 1.6, METAL, 0.5, 0.6);
    box(capX, topY + 3.95, capZ, 0.8, 0.28, 0.8, GLASS, 0.2, 0.5);
    for (const s of [-1, 1]) {
      const fx = capX + s * capW * 0.46;
      box(fx, topY + 1.85, capZ - capD * 0.12, 0.7, 2.6, 0.7, [0.76, 0.28, 0.20], 0.6, 0.2);
      box(fx, topY + 3.18, capZ - capD * 0.12, 0.84, 0.16, 0.84, [0.16, 0.16, 0.17], 0.6, 0.3);
    }
    if (lights) lights.push({ x: capX, y: topY + 1.2, z: capZ, power: true, c: [1, 0.92, 0.72] });

    // 船首觀景台
    const bowX = cx + L * 0.46;
    box(bowX, 0.5, cz, 3.0, 0.16, W * 0.82, DECK, 0.85, 0);
    box(bowX + 0.5, 1.7, cz, 0.08, 2.4, 0.08, DECK, 0.8, 0);
    box(bowX + 1.0, 2.45, cz, 1.0, 0.56, 0.05, [0.52, 0.14, 0.14], 0.9, 0);
  }
  return { floors: floorsOut, stairs: stairsOut, colliders: collidersOut };
}


/* ------------------------------------------------------------------- Raft */
OS.Raft = class {
  constructor(game) {
    this.game = game;
    this.cells = new Map();
    this.dirty = true;
    this.mesh = null;
    this.lights = [];
    this.origin = { x: 0, z: 0 };
    this.centerLocal = M.v3(0, 0, 0);
    this.center = M.v3(0, 0, 0);
    this.y = 0; this.prevY = 0; this.tiltX = 0; this.tiltZ = 0;
    this.lastDamage = 0;
    this.stores = { power: 0, water: 0, fuel: 0 };
    this.prodTimer = 0;
    this.netTimer = 6;
    this.buoyancy = 0; this.weight = 0; this.ratio = 0;
    this.speedMul = 1;
    this.nextId = 1;
    this.delta = { x: 0, z: 0 };
    this.level = 0;
    this.heading = 0;
    this.throttle = 0;
    this.helm = false;
    this.velY = 0;
    this.tiltVelX = 0; this.tiltVelZ = 0;
    this._extent = 3;
    this.current = { x: 0, z: 0 };
    this.interiorFloors = [];
    this.interiorStairs = [];
    this.interiorColliders = [];
  }

  stats() { return OS.Progression.raftStats(this.level); }
  maxCells() { return this.stats().cells; }
  extent() { return this._extent || 3; }
  key(gx, gz) { return gx + ',' + gz; }
  cell(gx, gz) { return this.cells.get(this.key(gx, gz)); }
  cellAtWorld(x, z) {
    return this.cell(Math.round((x - this.origin.x) / CELL), Math.round((z - this.origin.z) / CELL));
  }

  reset(gl) {
    this.cells.clear();
    const start = [[0,0],[1,0],[0,1],[1,1]];
    for (const [gx, gz] of start) {
      this.addInstance('foundation', gx, gz);
    }
    this.expandTo(this.maxCells());
    this.velY = 0; this.heading = 0; this.throttle = 0; this.helm = false;
    this.build(gl);
  }

  /* 升級木筏：擴建甲板，不覆蓋既有設施；只新增空格。 */
  expandTo(target) {
    let guard = 0;
    while (this.cells.size < target && guard++ < 400) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const c of this.cells.values()) {
        minX = Math.min(minX, c.gx); maxX = Math.max(maxX, c.gx);
        minZ = Math.min(minZ, c.gz); maxZ = Math.max(maxZ, c.gz);
      }
      if (!isFinite(minX)) { this.addInstance('foundation', 0, 0); continue; }
      const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
      let best = null, bd = 1e9;
      for (let gx = minX - 1; gx <= maxX + 1; gx++) {
        for (let gz = minZ - 1; gz <= maxZ + 1; gz++) {
          if (this.cell(gx, gz)) continue;
          const adj = this.cell(gx + 1, gz) || this.cell(gx - 1, gz) || this.cell(gx, gz + 1) || this.cell(gx, gz - 1);
          if (!adj) continue;
          // 偏好沿船身長軸（X）擴張，避免變成正方形
          const d = Math.hypot((gx - cx) * 0.72, gz - cz) + (gx < cx ? 0.02 : 0);
          if (d < bd) { bd = d; best = [gx, gz]; }
        }
      }
      if (!best) break;
      this.addInstance('foundation', best[0], best[1]);
    }
    this.dirty = true;
  }

  setLevel(level, gl, expand) {
    const P = OS.Progression;
    this.level = M.clamp(Math.round(level || 0), 0, P.RAFT.length - 1);
    if (expand !== false) this.expandTo(this.maxCells());
    this.dirty = true;
    if (gl) this.build(gl);
  }

  addInstance(type, gx, gz, yaw) {
    const def = MODULES[type];
    if (!def) return null;
    const k = this.key(gx, gz);
    const c = this.cells.get(k) || { gx, gz, foundation: null, device: null, wall: null, roof: null };
    const layer = def.layer || 'device';
    // 先驗證所有條件，通過後才建立 cell，避免讀檔的髒資料留下空 cell
    if (layer === 'foundation' && c.foundation) return null;
    if (layer === 'wall' && c.wall) return null;
    if (layer === 'roof' && c.roof) return null;
    if (layer === 'device' && (c.device || !c.foundation)) return null;
    const inst = { id: this.nextId++, type, gx, gz, yaw: yaw || 0, hp: def.hp, maxHp: def.hp, layer };
    if (type === 'autoFisher') {
      // 以格座標產生固定相位與效率：每台機器的節奏不同，但讀檔後仍一致
      const seed = (Math.abs((gx * 73856093) ^ (gz * 19349663)) % 1000) / 1000;
      inst.afLevel = 1;
      inst.afFish = 0;
      inst.afCoins = 0;
      inst.afTimer = seed * 6;
      inst.afPhase = seed;
      inst.afEff = 0.92 + seed * 0.16;
    }
    if (layer === 'foundation') c.foundation = inst;
    else if (layer === 'wall') c.wall = inst;
    else if (layer === 'roof') c.roof = inst;
    else c.device = inst;
    if (!this.cells.has(k)) this.cells.set(k, c);
    this.dirty = true;
    return inst;
  }

  /* 仍完好的底座數量；全部被摧毀時才判定庇護所沉沒 */
  intactFoundations() {
    let n = 0;
    for (const c of this.cells.values()) if (c.foundation && !c.foundation.destroyed) n++;
    return n;
  }

  allInstances() {
    const out = [];
    for (const c of this.cells.values()) {
      if (c.foundation) out.push(c.foundation);
      if (c.device) out.push(c.device);
      if (c.wall) out.push(c.wall);
      if (c.roof) out.push(c.roof);
    }
    return out;
  }
  count(type) {
    let n = 0;
    for (const inst of this.allInstances()) if (inst.type === type) n++;
    return n;
  }
  moduleAt(type) {
    for (const inst of this.allInstances()) if (inst.type === type) return inst;
    return null;
  }

  /* 建造規則：底座需相鄰既有底座；設施需在底座上 */
  canPlace(type, gx, gz) {
    const def = MODULES[type];
    if (!def) return { ok: false, why: '未知模組' };
    const c = this.cell(gx, gz);
    if (def.layer === 'foundation') {
      if (c && c.foundation) return { ok: false, why: '此處已有底座' };
      if (this.cells.size >= this.maxCells()) return { ok: false, why: '甲板格數已滿，請在升級工坊升級木筏' };
      const adj = this.cell(gx + 1, gz) || this.cell(gx - 1, gz) || this.cell(gx, gz + 1) || this.cell(gx, gz - 1);
      if (!adj) return { ok: false, why: '必須緊鄰既有庇護所' };
      return { ok: true };
    }
    if (def.layer === 'wall') {
      if (!c || !c.foundation) return { ok: false, why: '需要底座' };
      if (c.wall) return { ok: false, why: '已有牆體' };
      return { ok: true };
    }
    if (def.layer === 'roof') {
      if (!c || !c.foundation) return { ok: false, why: '需要底座' };
      if (!c.wall) return { ok: false, why: '需要先建牆體' };
      if (c.roof) return { ok: false, why: '已有頂棚' };
      return { ok: true };
    }
    if (!c || !c.foundation) return { ok: false, why: '需要底座' };
    if (c.device) return { ok: false, why: '此格已有設施' };
    if (type === 'autoFisher' && this.count('autoFisher') >= (OS.AUTO_FISHER_MAX || 20)) {
      return { ok: false, why: '自動釣魚機最多放置 ' + (OS.AUTO_FISHER_MAX || 20) + ' 台' };
    }
    return { ok: true };
  }

  build(gl) {
    if (!this.mesh) this.batch = new OS.Batch();
    const b = this.batch;
    b.pos.length = 0; b.nrm.length = 0; b.col.length = 0;
    b.uv.length = 0; b.mat.length = 0; b.idx.length = 0; b.vcount = 0;
    this.lights.length = 0;
    let sx = 0, sz = 0, n = 0;
    this.buoyancy = 0; this.weight = 0;
    const st = OS.Progression.raftStats(this.level);
    const cat = this.game && this.game.catStats ? this.game.catStats() : null;
    const buoyMul = 1 + (cat ? cat.raftBuoy : 0);
    for (const c of this.cells.values()) {
      sx += c.gx; sz += c.gz; n++;
      const wx = c.gx * CELL, wz = c.gz * CELL;
      if (c.foundation) {
        if (c.foundation.destroyed) {
          // 破洞仍有殘骸重量，但不再提供浮力；補回底座後才會恢復
          this.weight += MODULES.foundation.weight * 0.3;
          brokenFoundation(b, wx, wz);
        } else {
          this.buoyancy += MODULES.foundation.buoy * st.buoy * buoyMul;
          this.weight += MODULES.foundation.weight;
          moduleMesh(b, 'foundation', wx, wz, 0, c.foundation.hp / c.foundation.maxHp);
        }
      }
      for (const inst of [c.device, c.wall, c.roof]) {
        if (!inst) continue;
        const def = MODULES[inst.type];
        this.weight += def.weight || 0;
        moduleMesh(b, inst.type, wx, wz, inst.yaw, inst.hp / inst.maxHp);
        if (inst.type === 'lamp') this.lights.push({ x: wx, y: 1.65, z: wz, power: inst.hp > 0 });
      }
    }
    this.centerLocal.x = n ? sx / n * CELL : 0;
    this.centerLocal.z = n ? sz / n * CELL : 0;
    this.interiorFloors = [];
    this.interiorStairs = [];
    this.interiorColliders = [];
    if (st.hull > 0) {
      let mnx = Infinity, mxx = -Infinity, mnz = Infinity, mxz = -Infinity;
      for (const c of this.cells.values()) {
        mnx = Math.min(mnx, c.gx); mxx = Math.max(mxx, c.gx);
        mnz = Math.min(mnz, c.gz); mxz = Math.max(mxz, c.gz);
      }
      const deck = Number.isFinite(mnx)
        ? { minX: mnx * CELL, maxX: mxx * CELL, minZ: mnz * CELL, maxZ: mxz * CELL }
        : null;
      // 豪華郵輪改為獨立船隻，不再在木筏上層建築生成
      const stForBuild = Object.assign({}, st, { hull: Math.min(st.hull, 7) });
      const interior = superstructure(b, this.centerLocal.x, this.centerLocal.z, stForBuild, this.level, this.lights, deck) || {};
      this.interiorFloors = interior.floors || [];
      this.interiorStairs = interior.stairs || [];
      this.interiorColliders = interior.colliders || [];
    }
    // 船體範圍（供海上庇護所與橋樑定位）
    let ext = 2.4;
    for (const c of this.cells.values()) {
      const dx = c.gx * CELL - this.centerLocal.x;
      const dz = c.gz * CELL - this.centerLocal.z;
      ext = Math.max(ext, Math.hypot(dx, dz) + CELL * 0.5);
    }
    this._extent = ext;
    this.ratio = this.buoyancy > 0 ? (this.weight + BASE_LOAD) / this.buoyancy : 2;
    this.speedMul = M.clamp(1.15 - this.ratio * 0.55, 0.3, 1.15);
    if (this.mesh && this.mesh.dispose) this.mesh.dispose();
    this.mesh = b.build(gl);
    this.dirty = false;
  }

  worldPos(gx, gz, ly) {
    return M.v3(this.origin.x + gx * CELL, (ly === undefined ? this.y : ly), this.origin.z + gz * CELL);
  }
  modelMatrix() {
    const m = this._model || (this._model = M4.create());
    M4.compose(m, M.v3(this.origin.x, this.y, this.origin.z), M.v3(this.tiltX, 0, this.tiltZ), M.v3(1, 1, 1));
    return m;
  }

  update(dt, game) {
    const w = OS.Weather;
    this.center.x = this.origin.x + this.centerLocal.x;
    this.center.z = this.origin.z + this.centerLocal.z;
    const cx = this.center.x, cz = this.center.z;
    // 波高以中心為主、最高波為輔：全用 Math.max 會讓取樣點一直跳動，
    // 筏體跟著抖；混合作為目標可以留住「浮在浪上」的感覺又不晃。
    const ext = this.extent();
    const hCenter = OS.Waves.height(cx, cz);
    let hMax = hCenter;
    const span = Math.min(Math.max(ext, 3), 22);
    for (const [ox, oz] of [[span, 0], [-span, 0], [0, span], [0, -span]]) {
      hMax = Math.max(hMax, OS.Waves.height(cx + ox, cz + oz));
    }
    for (const c of this.cells.values()) {
      if (!c.foundation || c.foundation.destroyed) continue;
      const wx = this.origin.x + c.gx * CELL, wz = this.origin.z + c.gz * CELL;
      hMax = Math.max(hMax, OS.Waves.height(wx, wz));
    }
    const hc = hCenter * 0.72 + hMax * 0.28;
    // 傾斜取樣距離隨船身放大：大船不再用中心 ±4m 的坡度外推到船端
    const sd = Math.max(4, Math.min(ext, 22));
    const hx1 = OS.Waves.height(cx + sd, cz), hx2 = OS.Waves.height(cx - sd, cz);
    const hz1 = OS.Waves.height(cx, cz + sd), hz2 = OS.Waves.height(cx, cz - sd);
    const load = this.weight + BASE_LOAD;
    const ratio = this.buoyancy > 0 ? load / this.buoyancy : 2;
    const draft = M.clamp(ratio * 0.35, 0.06, 1.0);
    // 視覺吃水有上限：重載仍會降低航速，但不會讓甲板沉進浪裡
    const visualDraft = Math.min(draft, 0.26);
    this.ratio = ratio;
    this.prevY = this.y;
    const targetY = hc - visualDraft + FREEBOARD - DECK_TOP;
    // 柔性彈簧 + 阻尼：單一平滑、減弱過衝，船體跟浪但不會上下劇烈抖動
    this.velY += (targetY - this.y) * 12.0 * dt;
    this.velY *= Math.exp(-dt * 6.5);
    this.y += this.velY * dt;
    this.y = M.lerp(this.y, targetY, 1 - Math.exp(-dt * 2.0));
    // 最低甲板高度：浪峰變化時也不讓水蓋過木板
    const minY = targetY - 0.02;
    if (this.y < minY) { this.y = minY; if (this.velY < 0) this.velY = 0; }
    const sx = (hx1 - hx2) / (2 * sd), sz = (hz1 - hz2) / (2 * sd);
    // 傾斜方向必須與波浪坡度一致；原本符號相反的結果是船邊壓進浪裡、玩家被判落水
    const tiltTargetX = -Math.atan(sz) * 0.55;
    const tiltTargetZ = Math.atan(sx) * 0.55;
    this.tiltVelX += (tiltTargetX - this.tiltX) * 5.0 * dt;
    this.tiltVelZ += (tiltTargetZ - this.tiltZ) * 5.0 * dt;
    this.tiltVelX *= Math.exp(-dt * 5.0);
    this.tiltVelZ *= Math.exp(-dt * 5.0);
    this.tiltX += this.tiltVelX * dt;
    this.tiltZ += this.tiltVelZ * dt;
    this.center.y = this.y;
    const st = this.stats();
    const cat = game && game.catStats ? game.catStats() : null;
    this.speedMul = M.clamp(1.15 - ratio * 0.55, 0.3, 1.15) * st.speed * (1 + (cat ? cat.raftSpeed : 0));

    // 洋流：所有東西都緩慢朝同一個方向漂
    const curAng = Math.sin(game.time * 0.004) * 0.7 + 2.15;
    const curSpd = 0.055 + w.windSpeed * 0.035;
    this.current.x = M.lerp(this.current.x, Math.cos(curAng) * curSpd, dt * 0.4);
    this.current.z = M.lerp(this.current.z, Math.sin(curAng) * curSpd, dt * 0.4);

    // 帆 / 馬達：讓整座庇護所移動（座標原點位移）
    const hasSail = this.count('sail') > 0;
    const hasMotor = this.count('motor') > 0;
    let speed = 0, dirx = w.windDir.x, dirz = w.windDir.z;
    if (hasSail) speed += w.windSpeed * 0.9 + Math.max(0, this.throttle) * 2.1;
    if (hasMotor && this.stores.fuel > 0) {
      speed += 1.6 + Math.max(0, this.throttle) * 1.4;
      this.stores.fuel = Math.max(0, this.stores.fuel - dt * 0.012);
      const ma = this.heading;
      dirx = Math.sin(ma); dirz = Math.cos(ma);
    } else if (this.helm) {
      dirx = Math.sin(this.heading); dirz = Math.cos(this.heading);
    }
    if (this.throttle < 0) speed *= 0.35;
    this.delta.x = (dirx * speed * this.speedMul + this.current.x) * dt;
    this.delta.z = (dirz * speed * this.speedMul + this.current.z) * dt;
    if (!isFinite(this.delta.x) || !isFinite(this.delta.z)) {
      OS.log('RAFT delta NaN: dt=' + dt + ' speedMul=' + this.speedMul + ' speed=' + speed +
        ' dir=' + dirx + ',' + dirz + ' cur=' + this.current.x + ',' + this.current.z +
        ' wind=' + w.windSpeed + ' heading=' + this.heading + ' throttle=' + this.throttle);
      this.delta.x = 0; this.delta.z = 0;
      this.current.x = 0; this.current.z = 0;
    }
    this.origin.x += this.delta.x;
    this.origin.z += this.delta.z;

    // 自動釣魚機逐台獨立計時：不共用 prodTimer，也不受玩家距離影響
    this.updateAutoFishers(dt, game);

    // 生產
    this.prodTimer -= dt;
    if (this.prodTimer <= 0) {
      this.prodTimer = 1.0;
      const sun = M.clamp(OS.Weather.dayFactor, 0, 1);
      const rain = M.clamp(OS.Weather.cur.rain, 0, 1);
      const wind = M.clamp(OS.Weather.cur.wind, 0, 1.2);
      const purifiers = this.count('purifier'), rains = this.count('rain');
      const solars = this.count('solar'), winds = this.count('wind');
      const farms = this.count('farm');
      const filters = this.count('desalFilter'), rigs = this.count('oilRig');
      const p = game.player;
      const near = this.isNear(p.pos.x, p.pos.z, 14);
      if (near) {
        if (purifiers > 0) this.stores.water += purifiers * 0.055 * sun;
        if (rains > 0) this.stores.water += rains * 0.32 * rain;
        if (solars > 0) this.stores.power += solars * 0.55 * sun;
        if (winds > 0) this.stores.power += winds * 0.75 * wind;
        // 海水過濾器全天候產飲用水；鑽油井抽油提煉成燃料，兩者都吃電
        if (filters > 0 && this.stores.power >= filters * 0.03) {
          this.stores.power -= filters * 0.03;
          this.stores.water += filters * 0.24;
        }
        if (rigs > 0 && this.stores.power >= rigs * 0.06) {
          this.stores.power -= rigs * 0.06;
          this.stores.fuel += rigs * 0.10;
        }
        if (farms > 0) {
          this.farmTimer = (this.farmTimer || 0) + 1;
          if (this.farmTimer > 45) { this.farmTimer = 0; p.inv.crop = (p.inv.crop || 0) + farms; game.toast('農場收成：+' + farms + ' 作物'); }
        }
      }
      const lamps = this.count('lamp');
      if (lamps > 0 && OS.Weather.night > 0.4) {
        this.stores.power = Math.max(0, this.stores.power - lamps * 0.02);
      }
      this.stores.power = Math.min(this.stores.power, 999);
      this.stores.water = Math.min(this.stores.water, 999);
      this.stores.fuel = Math.min(this.stores.fuel, 999);

      // 打撈網自動收集
      if (this.count('net') > 0) {
        this.netTimer -= 1;
        if (this.netTimer <= 0) {
          this.netTimer = 7;
          const d = game.debris.nearest(this.center.x, this.center.z, 22);
          if (d) {
            game.debris.collect(d);
            game.player.addResources(d.type.res);
            if (OS.Progression && game.prog) OS.Progression.countDebris(game);
            game.toast('打撈網撈到：' + d.type.label, 'good');
            OS.Audio.pickup();
          }
        }
      }
    }

    // 結構警告
    if (ratio > 1.05 && game.time - (this._warn || 0) > 20) {
      this._warn = game.time;
      game.toast('浮力不足！庇護所正在下沉，建造更多底座。', 'bad');
    }
  }

  // 每台釣魚機用自己的 dt 累積週期，升級只影響傳入的那一台實體
  updateAutoFishers(dt, game) {
    const step = Math.max(0, Math.min(0.25, Number(dt) || 0));
    for (const inst of this.allInstances()) {
      if (inst.type !== 'autoFisher' || inst.destroyed) continue;
      const lv = M.clamp(Math.round(inst.afLevel || 1), 1, 6);
      const def = (OS.AUTO_FISHER_LEVELS || [])[lv];
      if (!def) continue;
      const interval = Math.max(1, def.interval || 20);
      const eff = Number.isFinite(inst.afEff) ? M.clamp(inst.afEff, 0.5, 2) : 1;
      inst.afTimer = (Number.isFinite(inst.afTimer) ? inst.afTimer : 0) + step * eff;
      let guard = 0;
      while (inst.afTimer >= interval && guard++ < 6) {
        inst.afTimer -= interval;
        inst.afFish = Math.min(999, (inst.afFish || 0) + (def.fish || 1));
        inst.afCoins = Math.min(999999, (inst.afCoins || 0) + (def.coins || 0));
      }
      if (guard >= 6) inst.afTimer = Math.min(inst.afTimer, interval * 0.5);
    }
  }

  isNear(x, z, r) {
    for (const c of this.cells.values()) {
      const wx = this.worldPos(c.gx, c.gz, 0);
      if (M.dist2(x, z, wx.x, wx.z) < r * r) return true;
    }
    return false;
  }

  /* 甲板世界高度：含傾斜補償，玩家永遠站在木板上方 */
  deckYAt(x, z) {
    const dx = x - this.origin.x, dz = z - this.origin.z;
    return this.y + DECK_TOP + Math.tan(this.tiltZ) * dx - Math.tan(this.tiltX) * dz;
  }
  localAt(x, z) {
    return { x: x - this.origin.x, z: z - this.origin.z };
  }
  localYToWorld(localY, x, z) {
    const dx = x - this.origin.x, dz = z - this.origin.z;
    return this.y + localY + Math.tan(this.tiltZ) * dx - Math.tan(this.tiltX) * dz;
  }
  /* 站立高度（世界座標）：破洞沒有木板，不能再支撐玩家。refY 存在時也考慮郵輪內部樓層。 */
  surfaceAt(x, z, refY) {
    const c = this.cellAtWorld(x, z);
    let best = -Infinity;
    if (c && c.foundation && !c.foundation.destroyed) best = this.deckYAt(x, z);
    if (refY === undefined || !this.interiorFloors || !this.interiorFloors.length) return best;
    const local = this.localAt(x, z);
    const maxY = refY + 0.45;
    for (const f of this.interiorFloors) {
      if (local.x < f.minX || local.x > f.maxX || local.z < f.minZ || local.z > f.maxZ) continue;
      const wy = this.localYToWorld(f.localY, x, z);
      if (wy <= maxY && wy > best) best = wy;
    }
    return best;
  }
  interiorBlocked(x, z, y, nx, nz, r) {
    if (!this.interiorColliders || !this.interiorColliders.length) return false;
    const lx = nx - this.origin.x, lz = nz - this.origin.z;
    const ly = y - this.y;
    const minY = ly - 0.1, maxY = ly + 1.55;
    for (const c of this.interiorColliders) {
      if (maxY < c.minY || minY > c.maxY) continue;
      if (lx + r < c.minX || lx - r > c.maxX || lz + r < c.minZ || lz - r > c.maxZ) continue;
      // allow if currently inside collider (prevent getting stuck)
      const olx = x - this.origin.x, olz = z - this.origin.z;
      if (olx + r >= c.minX && olx - r <= c.maxX && olz + r >= c.minZ && olz - r <= c.maxZ) continue;
      return true;
    }
    return false;
  }
  contains(x, z) {
    const c = this.cellAtWorld(x, z);
    return !!(c && c.foundation && !c.foundation.destroyed);
  }

  /* 取得可互動設施 */
  interactables() {
    const out = [];
    for (const c of this.cells.values()) {
      if (!c.device) continue;
      const def = MODULES[c.device.type];
      if (c.device.type === 'autoFisher') {
        const yaw = c.device.yaw || 0;
        const bx = this.origin.x + c.gx * CELL - Math.sin(yaw) * 0.95;
        const bz = this.origin.z + c.gz * CELL - Math.cos(yaw) * 0.95;
        const lv = c.device.afLevel || 1;
        out.push({
          pos: M.v3(bx, this.y + 0.9, bz), radius: 2.2, type: 'autoFisher', module: c.device,
          label: '自動釣魚機 Lv.' + lv + '（E 開啟選單）'
        });
      } else {
        out.push({
          pos: this.worldPos(c.gx, c.gz, this.y + 1.0), radius: 2.6, type: 'device', module: c.device,
          label: def.name + '（' + Math.ceil(c.device.hp) + '/' + c.device.maxHp + '）'
        });
      }
    }
    for (const c of this.cells.values()) {
      if (c.foundation && c.foundation.hp < c.foundation.maxHp * 0.7) {
        out.push({ pos: this.worldPos(c.gx, c.gz, this.y + 0.4), radius: 2.2, type: 'repair', module: c.foundation, label: '修理底座' });
      }
    }
    for (const s of (this.interiorStairs || [])) {
      const wx = this.origin.x + s.x;
      const wz = this.origin.z + s.z;
      const wy = this.localYToWorld(s.fromY, wx, wz) + 1.0;
      out.push({ pos: M.v3(wx, wy, wz), radius: 2.0, type: 'stair', stair: s, label: s.label });
    }
    return out;
  }

  damageModule(inst, dmg) {
    inst.hp -= dmg;
    this.lastDamage = 0.6;
    // 受傷當下就重建網格，深色的破損木板不會等到下一次事件才出現
    this.dirty = true;
    if (inst.hp <= 0) this.removeInstance(inst);
  }
  removeInstance(inst) {
    const c = this.cell(inst.gx, inst.gz);
    if (!c) return;
    if (inst.layer === 'foundation') {
      // 保留格子與底座資料，只標記為破洞：否則修復時根本找不到這一格，
      // 玩家會覺得「修了還是有洞」；木材／維修包能直接把洞補回來。
      inst.hp = 0;
      inst.destroyed = true;
      this.game.toast('底座被摧毀，出現破洞！快用木材修復。', 'bad');
      if (this.intactFoundations() === 0) this.game.onRaftDestroyed();
    } else {
      c[inst.layer === 'wall' ? 'wall' : inst.layer === 'roof' ? 'roof' : 'device'] = null;
    }
    this.dirty = true;
  }
  /* 修復底座：補血並清除破洞標記，浮力與完整甲板會一起回來 */
  repairFoundation(inst, amount) {
    inst.hp = Math.min(inst.maxHp, inst.hp + amount);
    if (inst.hp > 0) inst.destroyed = false;
    this.dirty = true;
    return inst.hp;
  }
  applyDamageAll(dmg) {
    for (const inst of this.allInstances()) {
      // 已經是破洞的底座不用重複扣血，否則每次受損都會再跳一次摧毀提示
      if (inst.destroyed) continue;
      if (inst.layer === 'foundation' || inst.layer === 'device') inst.hp -= dmg;
    }
    const dead = this.allInstances().filter(i => !i.destroyed && i.hp <= 0);
    for (const d of dead) this.removeInstance(d);
    this.dirty = true;
  }
  randomModuleNear(x, z) {
    let best = null, bd = 1e9;
    for (const c of this.cells.values()) {
      if (!c.foundation) continue;
      const wx = this.worldPos(c.gx, c.gz, 0);
      const d = M.dist2(x, z, wx.x, wx.z);
      if (d < bd) { bd = d; best = { x: wx.x, z: wx.z, cell: c, inst: c.foundation }; }
    }
    return (best && Math.sqrt(bd) < 12) ? best : null;
  }
  get defense() {
    const cat = this.game && this.game.catStats ? this.game.catStats() : null;
    return M.clamp(this.count('sharkCage') * 0.2 + (cat ? cat.defense : 0), 0, 0.9);
  }
  get shelter() {
    return Math.min(1, this.count('wall') * 0.16 + this.count('roof') * 0.18);
  }
  toJSON() {
    return {
      level: this.level,
      heading: this.heading,
      cells: this.allInstances().map(i => {
        const o = { t: i.type, gx: i.gx, gz: i.gz, yaw: i.yaw, hp: i.hp, d: i.destroyed ? 1 : 0 };
        if (i.type === 'autoFisher') {
          o.afLevel = i.afLevel || 1; o.afFish = Math.floor(i.afFish || 0); o.afCoins = Math.floor(i.afCoins || 0);
          o.afTimer = i.afTimer || 0; o.afPhase = i.afPhase || 0; o.afEff = i.afEff || 1;
        }
        return o;
      }),
      stores: this.stores, origin: this.origin
    };
  }
  loadJSON(data, gl) {
    this.cells.clear();
    if (!data) return;
    this.level = (OS.Progression && data.level) ? M.clamp(data.level, 0, OS.Progression.RAFT.length - 1) : 0;
    this.heading = data.heading || 0;
    for (const i of data.cells) {
      const inst = this.addInstance(i.t, i.gx, i.gz, i.yaw);
      if (inst && i.hp !== undefined) {
        inst.hp = M.clamp(i.hp, 0, inst.maxHp);
        if (i.d || inst.hp <= 0) { inst.hp = 0; inst.destroyed = true; }
      }
      if (inst && inst.type === 'autoFisher') {
        inst.afLevel = M.clamp(Math.round(i.afLevel || 1), 1, 6);
        inst.afFish = Math.max(0, Math.floor(i.afFish || 0));
        inst.afCoins = Math.max(0, Math.floor(i.afCoins || 0));
        inst.afTimer = Math.max(0, Number(i.afTimer) || 0);
        const seed = (Math.abs((i.gx * 73856093) ^ (i.gz * 19349663)) % 1000) / 1000;
        inst.afPhase = Number.isFinite(i.afPhase) ? M.clamp(i.afPhase, 0, 1) : seed;
        inst.afEff = Number.isFinite(i.afEff) ? M.clamp(i.afEff, 0.5, 2) : (0.92 + seed * 0.16);
      }
    }
    // 合併預設值：舊存檔缺少新欄位時不能讓後續 += 變成 NaN
    this.stores = Object.assign({ power: 0, water: 0, fuel: 0 }, data.stores || {});
    for (const k of ['power', 'water', 'fuel']) {
      if (!Number.isFinite(this.stores[k])) this.stores[k] = 0;
    }
    if (data.origin) { this.origin.x = data.origin.x; this.origin.z = data.origin.z; }
    this.build(gl);
  }
};
OS.Raft.buildSuperstructure = superstructure;

})(window.OS);
