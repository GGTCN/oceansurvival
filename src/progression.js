/* ============================================================================
   Ocean Survival: Deep Horizon  —  progression.js
   金幣經濟 / 釣竿 50 級 / 小刀 30 級 / 木筏 100 級 / 小船 5 階 / 庇護所 30 級 / 任務鏈 / 市場資料
   ========================================================================== */
'use strict';
(function (OS) {
const M = OS.M;
const P = OS.Progression = {};

P.MAX_SHELTERS = 6;
P.START_COINS = 0;

/* ------------------------------------------------------------- 釣竿前 10 級 */
P.ROD = [
  null,
  { lv: 1,  name: '漂流木釣竿', reach: 0,  bite: 1.00, tension: 1.00, slack: 0.0, rare: 0.06, drain: 1.00,
    desc: '用舊木桿與生鏽魚鉤綁成的釣竿。永遠不會壞，但效率很差。', cost: null },
  { lv: 2,  name: '加固釣竿',   reach: 4,  bite: 0.92, tension: 0.96, slack: 0.5, rare: 0.09, drain: 1.06,
    desc: '纏上纖維與布條，拋得更遠，也比較不容易斷線。', cost: { coins: 60, wood: 4, cloth: 2 } },
  { lv: 3,  name: '複合纖維竿', reach: 8,  bite: 0.85, tension: 0.92, slack: 1.0, rare: 0.12, drain: 1.12,
    desc: '輕量纖維竿身，咬鉤更快，搏鬥時張力上升更慢。', cost: { coins: 150, metal: 4, fiber: 4 } },
  { lv: 4,  name: '碳纖維竿',   reach: 12, bite: 0.78, tension: 0.88, slack: 1.5, rare: 0.15, drain: 1.18,
    desc: '高模數碳纖維，能承受大魚的衝刺。', cost: { coins: 320, metal: 6, plastic: 6 } },
  { lv: 5,  name: '遠投競技竿', reach: 17, bite: 0.72, tension: 0.84, slack: 2.0, rare: 0.18, drain: 1.24,
    desc: '加長竿身與精密導環，拋投距離大幅提升。', cost: { coins: 620, electronics: 3, cloth: 6 } },
  { lv: 6,  name: '電動捲線器', reach: 22, bite: 0.66, tension: 0.81, slack: 2.5, rare: 0.21, drain: 1.30,
    desc: '小型電動捲線器會輔助收線，搏鬥變得輕鬆。', cost: { coins: 1150, electronics: 5, alloy: 2 } },
  { lv: 7,  name: '聲納釣竿',   reach: 27, bite: 0.61, tension: 0.78, slack: 3.0, rare: 0.24, drain: 1.36,
    desc: '竿柄上的聲納會顯示魚群深度，稀有魚更容易上鉤。', cost: { coins: 2000, alloy: 4, metal: 10 } },
  { lv: 8,  name: '深藍獵手',   reach: 32, bite: 0.57, tension: 0.75, slack: 3.5, rare: 0.27, drain: 1.42,
    desc: '為遠洋巨物設計的重裝釣竿，可以硬拉旗魚。', cost: { coins: 3400, alloy: 7, electronics: 8 } },
  { lv: 9,  name: '颶風級釣具', reach: 38, bite: 0.54, tension: 0.72, slack: 4.0, rare: 0.30, drain: 1.48,
    desc: '在暴風雨中也能穩定收線的軍規釣具。', cost: { coins: 5600, alloy: 11, electronics: 12 } },
  { lv: 10, name: '深淵支配者', reach: 45, bite: 0.50, tension: 0.69, slack: 4.5, rare: 0.34, drain: 1.55,
    desc: '傳說中的釣竿。據說它釣起過不屬於這個世界的東西。', cost: { coins: 9000, alloy: 18, electronics: 16, pearl: 6 } }
];

/* ------------------------------------------------ 釣竿外觀分級（前 10 級） */
/* 每級竿身配色、導環數、捲線器型式、發光、竿長與釣線色都不同，
   讓升級不只是數值，而是「看得出來愈來越高級」。 */
const ROD_VISUAL = [
  null,
  { shaft:[0.36,0.26,0.16], metal:0.00, rough:0.86, guides:1, reel:0, glow:0, length:0.90, line:[0.86,0.92,0.95] },
  { shaft:[0.52,0.42,0.28], metal:0.05, rough:0.76, guides:2, reel:0, glow:0, length:0.98, line:[0.90,0.92,0.88] },
  { shaft:[0.32,0.55,0.45], metal:0.15, rough:0.56, guides:2, reel:1, glow:0, length:1.05, line:[0.82,0.94,0.86] },
  { shaft:[0.16,0.18,0.22], metal:0.35, rough:0.36, guides:3, reel:1, glow:0, length:1.12, line:[0.82,0.88,0.96] },
  { shaft:[0.18,0.32,0.45], metal:0.50, rough:0.28, guides:4, reel:1, glow:0, length:1.25, line:[0.80,0.90,1.00] },
  { shaft:[0.22,0.28,0.36], metal:0.65, rough:0.22, guides:4, reel:2, glow:0.15, length:1.32, line:[0.72,0.90,1.00] },
  { shaft:[0.16,0.42,0.52], metal:0.70, rough:0.20, guides:5, reel:2, glow:0.30, length:1.40, line:[0.55,0.88,1.00] },
  { shaft:[0.10,0.22,0.42], metal:0.78, rough:0.18, guides:5, reel:2, glow:0.42, length:1.48, line:[0.28,0.58,0.98] },
  { shaft:[0.20,0.22,0.28], metal:0.85, rough:0.15, guides:6, reel:2, glow:0.58, length:1.55, line:[0.40,0.70,1.00] },
  { shaft:[0.38,0.20,0.46], metal:0.92, rough:0.11, guides:6, reel:2, glow:1.00, length:1.65, line:[0.62,0.92,1.00] }
];
for (let i = 1; i < P.ROD.length; i++) {
  if (P.ROD[i]) P.ROD[i].visual = ROD_VISUAL[i] || ROD_VISUAL[1];
}
P.rodVisual = function (tier) {
  const r = P.rodStats(tier);
  return (r && r.visual) || ROD_VISUAL[1];
};

/* -------------------------------------------------------------- 小刀 1–30 級 */
/* 開局那只小刀永不損壞；升級只提升傷害、範圍、攻速與外觀，不會消耗本體。 */
P.KNIFE = [
  null,
  { lv: 1,  name: '生鏽小刀',   dmg: 18,  reach: 4.4, cd: 0.42,
    desc: '開局附贈的舊小刀。刀柄已經裂開，但它永遠不會壞。', cost: null,
    visual: { blade:[0.70,0.73,0.76], guard:[0.46,0.38,0.26], grip:[0.34,0.24,0.17], glow:0, len:1.00 } },
  { lv: 2,  name: '磨利小刀',   dmg: 24,  reach: 4.5, cd: 0.40,
    desc: '在磨石上來回磨過，刀鋒終於能切開魚皮。', cost: { coins: 60, metal: 3, fiber: 2 },
    visual: { blade:[0.82,0.86,0.90], guard:[0.52,0.44,0.30], grip:[0.38,0.27,0.19], glow:0, len:1.03 } },
  { lv: 3,  name: '合金短刀',   dmg: 32,  reach: 4.6, cd: 0.38,
    desc: '刀身摻入合金，重量更輕，揮砍也更快。', cost: { coins: 140, metal: 5, cloth: 2 },
    visual: { blade:[0.76,0.86,0.92], guard:[0.58,0.60,0.64], grip:[0.24,0.28,0.32], glow:0, len:1.06 } },
  { lv: 4,  name: '潛水刀',     dmg: 42,  reach: 4.8, cd: 0.36,
    desc: '專為水下設計，刀柄防滑，刀尖能撬開貝殼。', cost: { coins: 280, alloy: 2, metal: 8 },
    visual: { blade:[0.62,0.84,0.90], guard:[0.26,0.44,0.52], grip:[0.12,0.20,0.24], glow:0.06, len:1.10 } },
  { lv: 5,  name: '軍用刺刀',   dmg: 55,  reach: 5.0, cd: 0.34,
    desc: '軍規刺刀，血槽導流，刺入後更容易拔出。', cost: { coins: 520, alloy: 4, electronics: 3 },
    visual: { blade:[0.54,0.60,0.66], guard:[0.20,0.22,0.26], grip:[0.16,0.18,0.20], glow:0, len:1.14 } },
  { lv: 6,  name: '鈦合金刀',   dmg: 70,  reach: 5.2, cd: 0.32,
    desc: '鈦合金刀身幾乎不會鈍，反射著冷光。', cost: { coins: 900, alloy: 6, electronics: 5 },
    visual: { blade:[0.88,0.92,0.98], guard:[0.52,0.58,0.66], grip:[0.22,0.26,0.30], glow:0.12, len:1.18 } },
  { lv: 7,  name: '聲納獵刀',   dmg: 88,  reach: 5.4, cd: 0.30,
    desc: '刀柄內藏聲納，靠近掠食者時刀脊會微微發亮。', cost: { coins: 1500, alloy: 9, pearl: 1 },
    visual: { blade:[0.60,0.90,1.00], guard:[0.20,0.52,0.68], grip:[0.10,0.22,0.30], glow:0.35, len:1.22 } },
  { lv: 8,  name: '深淵之刃',   dmg: 110, reach: 5.6, cd: 0.28,
    desc: '深海合金鍛造，刀鋒泛著幽藍色的光。', cost: { coins: 2500, alloy: 13, electronics: 10, pearl: 2 },
    visual: { blade:[0.42,0.76,1.00], guard:[0.16,0.34,0.54], grip:[0.08,0.14,0.24], glow:0.60, len:1.26 } },
  { lv: 9,  name: '潮汐彎刀',   dmg: 138, reach: 5.9, cd: 0.26,
    desc: '如浪般彎曲的刀身，揮砍時留下一道水色殘影。', cost: { coins: 4200, alloy: 18, pearl: 4 },
    visual: { blade:[0.46,1.00,0.88], guard:[0.24,0.52,0.46], grip:[0.10,0.24,0.22], glow:0.80, len:1.32 } },
  { lv: 10, name: '海王短劍',   dmg: 170, reach: 6.2, cd: 0.24,
    desc: '傳說中的短劍。據說它曾經斬開過海怪的甲殼。', cost: { coins: 7000, alloy: 25, electronics: 18, pearl: 6 },
    visual: { blade:[0.78,0.92,1.00], guard:[0.62,0.50,0.24], grip:[0.18,0.14,0.10], glow:1.00, len:1.38 } }
];
const KNIFE_PREFIX = ['深淵', '虛空', '潮汐', '極光', '星隕', '蒼穹', '永夜', '雷鳴', '霜寒', '熾焰'];
const KNIFE_SUFFIX = ['之刃', '短劍', '彎刀', '傳奇'];
for (let lv = 11; lv <= 30; lv++) {
  const n = lv - 10;
  P.KNIFE[lv] = {
    lv,
    name: KNIFE_PREFIX[(n - 1) % KNIFE_PREFIX.length] + KNIFE_SUFFIX[Math.floor((n - 1) / KNIFE_PREFIX.length)],
    dmg: Math.round(170 * Math.pow(1.13, n)),
    reach: +(6.2 + n * 0.12).toFixed(2),
    cd: Math.max(0.16, +(0.24 - n * 0.004).toFixed(3)),
    desc: '第 ' + lv + ' 級獵刀。刀鋒銳到連深淵的水壓都難以冷卻。',
    cost: { coins: Math.round(7000 * Math.pow(1.12, n)), alloy: 25 + n * 3, electronics: 18 + n * 2, pearl: 6 + n },
    visual: {
      blade: [0.55 + (n % 5) * 0.09, 0.78 + (n % 4) * 0.05, 1.0],
      guard: [0.20 + (n % 4) * 0.12, 0.34 + (n % 3) * 0.12, 0.46 + (n % 5) * 0.08],
      grip: [0.10 + (n % 3) * 0.05, 0.12 + (n % 4) * 0.04, 0.18 + (n % 3) * 0.05],
      glow: Math.min(1, 0.5 + n * 0.035),
      len: +(1.38 + n * 0.02).toFixed(2)
    }
  };
}
P.knifeStats = function (tier) {
  return P.KNIFE[M.clamp(tier || 1, 1, P.KNIFE.length - 1)] || P.KNIFE[1];
};
P.nextKnife = function (tier) {
  const n = (tier || 1) + 1;
  return n < P.KNIFE.length ? P.KNIFE[n] : null;
};
P.knifeVisual = function (tier) {
  return (P.knifeStats(tier) || {}).visual || P.KNIFE[1].visual;
};

/* ------------------------------------------------------------ 木筏前 20 級 */
/* cells = 可鋪設的底座格數；buoy = 浮力倍率；speed = 航行倍率 */
P.RAFT = [
  { lv: 0,  name: '殘破木筏',       cells: 4,   buoy: 1.000, speed: 1.00, hull: 0,
    desc: '四塊用繩子綁起來的浮板。海水從縫隙裡滲上來。', cost: null },
  { lv: 1,  name: '加固浮板',       cells: 10,  buoy: 1.045, speed: 1.02, hull: 1,
    desc: '加裝橫樑與浮筒，甲板終於踩起來像個平台。', cost: { coins: 90, wood: 10 } },
  { lv: 2,  name: '木筏平台',       cells: 16,  buoy: 1.090, speed: 1.04, hull: 1,
    desc: '鋪滿木板的平台，可以容納更多設施。', cost: { coins: 160, wood: 16, plastic: 6 } },
  { lv: 3,  name: '雙層甲板',       cells: 22,  buoy: 1.135, speed: 1.06, hull: 1,
    desc: '下層儲物、上層活動，木筏開始像個家。', cost: { coins: 260, wood: 20, metal: 6 } },
  { lv: 4,  name: '舷側浮筒',       cells: 28,  buoy: 1.180, speed: 1.08, hull: 2,
    desc: '兩側綁上密閉浮筒，抗浪能力明顯提升。', cost: { coins: 420, metal: 10, cloth: 8 } },
  { lv: 5,  name: '小型船屋',       cells: 34,  buoy: 1.225, speed: 1.10, hull: 2,
    desc: '有屋頂的船屋。下雨時終於有地方躲。', cost: { coins: 650, metal: 14, plastic: 12 } },
  { lv: 6,  name: '穩定壓艙',       cells: 40,  buoy: 1.270, speed: 1.12, hull: 2,
    desc: '加入壓艙與龍骨，不再被每一道浪掀翻。', cost: { coins: 950, electronics: 4, wood: 24 } },
  { lv: 7,  name: '帆布艙房',       cells: 46,  buoy: 1.315, speed: 1.14, hull: 3,
    desc: '帆布艙房與固定桅杆，開始能借風航行。', cost: { coins: 1400, electronics: 6, cloth: 14 } },
  { lv: 8,  name: '單桅帆船',       cells: 52,  buoy: 1.360, speed: 1.16, hull: 3,
    desc: '真正的帆船船身，破浪時會發出低沉的回響。', cost: { coins: 2000, alloy: 3, wood: 30 } },
  { lv: 9,  name: '龍骨結構',       cells: 58,  buoy: 1.405, speed: 1.18, hull: 3,
    desc: '木製龍骨穿過整艘船，結構強度大增。', cost: { coins: 2800, alloy: 5, metal: 20 } },
  { lv: 10, name: '中型帆船',       cells: 64,  buoy: 1.450, speed: 1.20, hull: 4,
    desc: '有船長艙與雙桅的中型帆船。', cost: { coins: 3900, alloy: 8, electronics: 10 } },
  { lv: 11, name: '船長艙',         cells: 70,  buoy: 1.495, speed: 1.22, hull: 4,
    desc: '鑲著玻璃窗的船長艙，海圖鋪滿整張桌子。', cost: { coins: 5300, alloy: 12, metal: 28 } },
  { lv: 12, name: '蒸汽動力',       cells: 76,  buoy: 1.540, speed: 1.24, hull: 4,
    desc: '改裝鍋爐與明輪，不再完全依賴風向。', cost: { coins: 7200, alloy: 16, electronics: 14 } },
  { lv: 13, name: '鐵殼船身',       cells: 82,  buoy: 1.585, speed: 1.26, hull: 5,
    desc: '包覆鐵板的船身，能撞開小型漂流物。', cost: { coins: 9500, alloy: 22, metal: 36 } },
  { lv: 14, name: '遠洋漁船',       cells: 88,  buoy: 1.630, speed: 1.28, hull: 5,
    desc: '冷凍艙、起重臂與探照燈，真正的遠洋作業船。', cost: { coins: 12500, alloy: 30, electronics: 20 } },
  { lv: 15, name: '豪華遊艇',       cells: 94,  buoy: 1.675, speed: 1.30, hull: 5,
    desc: '白色船身與柚木甲板。在這片海上，奢侈是一種宣言。', cost: { coins: 16000, alloy: 40, metal: 48 } },
  { lv: 16, name: '大型郵輪',       cells: 100, buoy: 1.720, speed: 1.32, hull: 6,
    desc: '多層上層建築，甲板上甚至能蓋一座花園。', cost: { coins: 20500, alloy: 52, electronics: 28 } },
  { lv: 17, name: '上層甲板',       cells: 106, buoy: 1.765, speed: 1.34, hull: 6,
    desc: '加蓋觀景甲板與雷達桅杆，視野遼闊。', cost: { coins: 26000, alloy: 66, metal: 60 } },
  { lv: 18, name: '宴會廳',         cells: 112, buoy: 1.810, speed: 1.36, hull: 6,
    desc: '有吊燈與舞池的宴會廳，夜裡燈火通明。', cost: { coins: 33000, alloy: 82, electronics: 36 } },
  { lv: 19, name: '遠洋郵輪',       cells: 118, buoy: 1.855, speed: 1.38, hull: 6,
    desc: '兩座煙囪、三層甲板，足以橫渡整片海。', cost: { coins: 42000, alloy: 100, metal: 80 } },
  { lv: 20, name: '深海地平線號',   cells: 124, buoy: 1.900, speed: 1.40, hull: 7,
    desc: '木筏最終型態：巨大的海上移動基地。豪華郵輪請從獨立小船升級取得。',
    cost: { coins: 55000, alloy: 130, electronics: 50, pearl: 10 } }
];

/* --------------------------------------------------------------- 小船 / 郵輪線 */
P.BOAT = [
  null,
  { tier: 1, name: '小木船', speed: 5.2, turn: 1.35, hp: 60, row: true, scale: 1.0,
    desc: '一艘能真正划槳的小木船。沒有燃料也能靠雙臂前進。', cost: { coins: 120, wood: 8, fiber: 4 } },
  { tier: 2, name: '加固划艇', speed: 6.8, turn: 1.25, hp: 95, row: true, scale: 1.08,
    desc: '加寬船身與加固龍骨，划起來更穩、更快。', cost: { coins: 320, wood: 14, metal: 6, cloth: 4 } },
  { tier: 3, name: '風帆快艇', speed: 10.5, turn: 1.10, hp: 140, row: true, sail: true, scale: 1.18,
    desc: '裝上帆與舵，能借風航行；沒風時仍可划槳。', cost: { coins: 900, wood: 20, cloth: 12, metal: 10 } },
  { tier: 4, name: '機動遊艇', speed: 14.5, turn: 1.00, hp: 190, row: true, motor: true, scale: 1.28,
    desc: '小型引擎帶來穩定動力，燃料耗盡時仍能划槳回航。', cost: { coins: 2600, alloy: 8, electronics: 8, metal: 18 } },
  { tier: 5, name: '豪華郵輪', speed: 12.0, turn: 0.72, hp: 460, row: false, motor: true, cruise: true, scale: 1.55,
    desc: '可進入內部艙區的豪華郵輪：樓梯電梯上下層、陽光甲板與艦橋，空間更寬敞。', cost: { coins: 18000, alloy: 60, electronics: 30, pearl: 8 } },
  { tier: 6, name: '電動快艇', speed: 22.0, turn: 1.15, hp: 240, row: false, motor: true, electric: true, scale: 1.35,
    desc: '高扭力電動推進，海上移動極快，轉向靈敏。', cost: { coins: 32000, alloy: 35, electronics: 55, metal: 30 } },
  { tier: 7, name: '遠洋遊艇', speed: 18.0, turn: 0.85, hp: 560, row: false, motor: true, cruise: true, scale: 1.85,
    desc: '更大的遠洋遊艇，內部走道更寬，適合長途航行。', cost: { coins: 52000, alloy: 80, electronics: 45, pearl: 12 } },
  { tier: 8, name: '豪華遊輪', speed: 16.0, turn: 0.68, hp: 720, row: false, motor: true, cruise: true, scale: 2.35,
    desc: '大型豪華遊輪，甲板寬闊、艙房充足。', cost: { coins: 86000, alloy: 120, electronics: 70, pearl: 18 } },
  { tier: 9, name: '旗艦遊輪', speed: 15.0, turn: 0.56, hp: 980, row: false, motor: true, cruise: true, scale: 3.10,
    desc: '旗艦級巨型遊輪，擁有寬敞公共空間與高聳艦橋。', cost: { coins: 140000, alloy: 180, electronics: 110, pearl: 28 } },
  { tier: 10, name: '深海巨型遊輪', speed: 14.0, turn: 0.44, hp: 1500, row: false, motor: true, cruise: true, scale: 5.00,
    desc: '5 倍級深海巨型遊輪：超寬甲板、宏偉艙區、海上移動宮殿。', cost: { coins: 260000, alloy: 320, electronics: 180, pearl: 50 } }
];
P.boatStats = function (tier) { return P.BOAT[M.clamp(tier || 0, 0, P.BOAT.length - 1)] || null; };
P.nextBoat = function (tier) { const n = (tier || 0) + 1; return n < P.BOAT.length ? P.BOAT[n] : null; };

/* --------------------------------------------------------- 庇護所前 8 級 */
P.SHELTER = [
  null,
  { tier: 1, name: '漂流平台', radius: 5.0, deck: 0.65, water: 0.0, desc: '以浮筒固定的大平台，至少能把物資放在乾燥的地方。',
    cost: { coins: 500, wood: 20, cloth: 10 } },
  { tier: 2, name: '海上小屋', radius: 5.8, deck: 0.75, water: 1.0, desc: '有牆、有屋頂、有一張床的小屋。夜晚終於能安心闔眼。',
    cost: { coins: 1200, wood: 30, metal: 12 } },
  { tier: 3, name: '高腳屋',   radius: 6.6, deck: 0.90, water: 1.6, desc: '架高的木屋與儲水槽，浪打上來也不會淹進屋內。',
    cost: { coins: 2400, metal: 20, cloth: 16 } },
  { tier: 4, name: '珊瑚別墅', radius: 7.6, deck: 1.05, water: 2.2, desc: '白色牆面與藍色屋瓦，屋簷下掛著曬乾的漁網。',
    cost: { coins: 4200, alloy: 6, electronics: 6 } },
  { tier: 5, name: '燈塔莊園', radius: 8.8, deck: 1.20, water: 3.0, desc: '附設燈塔的海上莊園。黑夜裡，那道光能照得很遠。',
    cost: { coins: 7000, alloy: 12, electronics: 10 } },
  { tier: 6, name: '海上要塞', radius: 10.2, deck: 1.40, water: 3.8, desc: '厚牆、瞭望塔與火砲平台。這裡不再只是避難所。',
    cost: { coins: 11000, alloy: 20, metal: 30 } },
  { tier: 7, name: '潮汐宮殿', radius: 11.8, deck: 1.60, water: 4.6, desc: '拱門、藍瓦與金色裝飾。潮水似乎在向它行禮。',
    cost: { coins: 17000, alloy: 34, electronics: 18 } },
  { tier: 8, name: '海中神殿', radius: 13.6, deck: 1.85, water: 5.4, desc: '最高殿堂。多層城堡、黃金圓頂與長年不滅的燈火，像是一座從海底升起的王國。',
    cost: { coins: 28000, alloy: 50, electronics: 30, pearl: 12 } }
];

/* ---------------------------------------------------------------------------
   4.4 延伸成長曲線：釣竿 1–50、木筏 0–100、庇護所 1–30。
   前段仍使用上面逐一設計的數值，這裡用公式補上後段，舊存檔等級不受影響。
   --------------------------------------------------------------------------- */
const ROD_PREFIX = ['深淵', '虛空', '潮汐', '極光', '星隕', '蒼穹', '永夜', '雷鳴', '霜寒', '熾焰'];
const ROD_SUFFIX = ['探測者', '追獵者', '馭海者', '傳奇'];
const SHIP_PREFIX = ['遠洋', '星海', '深藍', '極地', '蒼穹', '黃昏', '黎明', '幻海', '永恆', '地平線'];
const SHIP_SUFFIX = ['號', '之星', '旗艦', '傳奇'];
const SHELTER_NAME = ['珊瑚堡', '潮汐城', '海上燈塔', '深藍宮殿', '群星要塞', '滄海龍宮', '雲上港灣', '永晝聖殿', '深淵王座', '海之神殿'];

for (let lv = 11; lv <= 50; lv++) {
  const n = lv - 10;
  const name = ROD_PREFIX[(n - 1) % ROD_PREFIX.length] + ROD_SUFFIX[Math.floor((n - 1) / ROD_PREFIX.length)];
  P.ROD[lv] = {
    lv, name,
    reach: Math.round(45 + n * 1.4),
    bite: Math.max(0.26, +(0.50 * Math.pow(0.972, n)).toFixed(3)),
    tension: Math.max(0.36, +(0.69 * Math.pow(0.980, n)).toFixed(3)),
    slack: +(4.5 + n * 0.20).toFixed(1),
    rare: Math.min(0.88, +(0.34 + n * 0.013).toFixed(3)),
    drain: Math.max(1.05, +(1.55 - n * 0.012).toFixed(2)),
    desc: '第 ' + lv + ' 級釣具。竿身已接近傳說，連深淵裡的東西都會被它吸引。',
    cost: { coins: Math.round(9000 * Math.pow(1.10, n)), alloy: 18 + n * 3, electronics: 16 + Math.round(n * 2.5), pearl: 6 + Math.floor(n / 4) },
    visual: {
      shaft: [0.20 + (n % 5) * 0.09, 0.18 + (n % 4) * 0.10, 0.32 + (n % 3) * 0.16],
      metal: Math.min(1, 0.55 + n * 0.012), rough: Math.max(0.05, 0.30 - n * 0.005),
      guides: Math.min(12, 6 + Math.floor(n / 4)), reel: 2,
      glow: Math.min(1, 0.25 + n * 0.020), length: +(1.65 + n * 0.025).toFixed(2),
      line: [0.45 + (n % 3) * 0.16, 0.78 + (n % 4) * 0.05, 1.0]
    }
  };
}

for (let lv = 21; lv <= 100; lv++) {
  const n = lv - 20;
  const gen = Math.floor((n - 1) / (SHIP_PREFIX.length * SHIP_SUFFIX.length));
  const name = SHIP_PREFIX[(n - 1) % SHIP_PREFIX.length]
    + SHIP_SUFFIX[Math.floor((n - 1) / SHIP_PREFIX.length) % SHIP_SUFFIX.length]
    + (gen ? ' ' + (gen + 1) + '世' : '');
  P.RAFT[lv] = {
    lv, name,
    cells: 124 + n * 8,
    buoy: +(1.900 + n * 0.012).toFixed(3),
    speed: +(1.400 + n * 0.006).toFixed(3),
    hull: 7 + Math.floor(n / 7),
    desc: '第 ' + lv + ' 級船體。更寬闊的多層船身，甲板之下是綿延的艙室。',
    cost: { coins: Math.round(55000 * Math.pow(1.055, n)), alloy: 130 + n * 4, electronics: 50 + n * 2, pearl: 10 + Math.floor(n / 4) }
  };
}

for (let tier = 9; tier <= 30; tier++) {
  const n = tier - 8;
  P.SHELTER[tier] = {
    tier,
    name: SHELTER_NAME[(n - 1) % SHELTER_NAME.length] + (n > SHELTER_NAME.length ? ' ' + Math.ceil(n / SHELTER_NAME.length) + '代' : ''),
    radius: +(13.6 + n * 1.1).toFixed(1),
    deck: +(1.85 + n * 0.08).toFixed(2),
    water: +(5.4 + n * 0.35).toFixed(2),
    desc: '第 ' + tier + ' 級庇護所。殿堂逐層向外擴張，像一座從海上升起的海王國。',
    cost: { coins: Math.round(28000 * Math.pow(1.11, n)), alloy: 50 + n * 3, electronics: 30 + n * 2, pearl: 12 + Math.floor(n / 3) }
  };
}

/* --------------------------------------------------------------- 市場價格 */
P.PRICES = {
  wood: 2.2, plastic: 1.5, metal: 4.6, cloth: 2.6, fiber: 1.2,
  electronics: 7.5, alloy: 12.0, pearl: 18.0,
  water: 4.5, food: 6.0, crop: 3.0, fishRaw: 9.0,
  bandage: 4.0, repairKit: 11.0, fuel: 6.0, flare: 5.0, depthCharge: 28.0
};

P.BUY = [
  { id: 'water',      qty: 1, price: 13, name: '飲用水' },
  { id: 'food',       qty: 1, price: 22, name: '熱食' },
  { id: 'wood',       qty: 5, price: 19, name: '木材 ×5' },
  { id: 'plastic',    qty: 5, price: 15, name: '塑膠 ×5' },
  { id: 'fiber',      qty: 5, price: 12, name: '纖維 ×5' },
  { id: 'cloth',      qty: 3, price: 16, name: '布料 ×3' },
  { id: 'metal',      qty: 3, price: 26, name: '金屬 ×3' },
  { id: 'fuel',       qty: 2, price: 32, name: '燃料 ×2' },
  { id: 'repairKit',  qty: 1, price: 36, name: '維修包' },
  { id: 'bandage',    qty: 2, price: 18, name: '繃帶 ×2' },
  { id: 'depthCharge', qty: 1, price: 88, name: '深水炸彈' }
];

/* ------------------------------------------------------------- 任務鏈 16 */
P.QUESTS = [
  { id: 'catch', title: '第一條魚', desc: '用那支永遠不會壞的舊釣竿，釣到一條魚。',
    hint: '按 6 拿起釣竿，按住左鍵蓄力、放開拋竿；魚咬鉤時按左鍵收線。', reward: 25,
    progress: g => ({ cur: Math.min(1, g.prog.counters.fishCaught), max: 1 }) },
  { id: 'sell', title: '把漁獲換成金幣', desc: '在海上市場賣出 3 份魚貨。',
    hint: '按 T 開啟海上市場，把生魚換成金幣。', reward: 40,
    progress: g => ({ cur: Math.min(3, g.prog.counters.soldFish), max: 3 }) },
  { id: 'hook', title: '打撈漂流物', desc: '用撈取鉤或游泳撿起 5 件漂流物。',
    hint: '按 Q 合成撈取鉤（金屬 2、布 1），選取後按 V 拋出。', reward: 45,
    progress: g => ({ cur: Math.min(5, g.prog.counters.debris), max: 5 }) },
  { id: 'rod2', title: '更好的釣竿', desc: '把釣竿升級到 Lv.2。',
    hint: '按 U 開啟升級工坊。升級不會消耗你的永久釣竿。', reward: 60,
    progress: g => ({ cur: Math.min(g.prog.rodTier, 2), max: 2 }) },
  { id: 'rain', title: '接住雨水', desc: '在木筏上建造一座雨水收集器。',
    hint: '按 B 建造 → 維生 → 雨水收集器。', reward: 50,
    progress: g => ({ cur: Math.min(1, g.raft.count('rain')), max: 1 }) },
  { id: 'shelter', title: '海上的家', desc: '購買第一座海上庇護所。',
    hint: '按 U → 庇護所。庇護所會建在木筏旁，有橋相連。', reward: 300,
    progress: g => ({ cur: Math.min(1, g.shelters.length), max: 1 }) },
  { id: 'sleep', title: '安穩的一夜', desc: '在庇護所的床上跳過夜晚。',
    hint: '走到庇護所，按 E 打開床邊選單，選擇睡覺。', reward: 80,
    progress: g => ({ cur: Math.min(1, g.prog.counters.sleptShelter), max: 1 }) },
  { id: 'raft5', title: '不再只是浮板', desc: '把木筏升級到 Lv.5。',
    hint: '按 U → 木筏。升級會自動擴建甲板，並提升浮力與航速。', reward: 150,
    progress: g => ({ cur: Math.min(g.prog.raftLevel, 5), max: 5 }) },
  { id: 'shelter2', title: '擴建庇護所', desc: '把任一座庇護所升級到 Lv.2。',
    hint: '按 E 靠近庇護所的床，或在 U → 庇護所升級。', reward: 120,
    progress: g => ({ cur: Math.min(P.maxShelterTier(g), 2), max: 2 }) },
  { id: 'rod5', title: '遠投高手', desc: '把釣竿升級到 Lv.5。',
    hint: '更遠的拋投距離能釣到更大的魚。', reward: 200,
    progress: g => ({ cur: Math.min(g.prog.rodTier, 5), max: 5 }) },
  { id: 'raft10', title: '中型帆船', desc: '把木筏升級到 Lv.10。',
    hint: '船身會隨著等級慢慢長出桅杆、船艙與上層甲板。', reward: 300,
    progress: g => ({ cur: Math.min(g.prog.raftLevel, 10), max: 10 }) },
  { id: 'shelter4', title: '珊瑚別墅', desc: '把任一座庇護所升級到 Lv.4。',
    hint: '升級只會增添內容，不會覆蓋你原本的佈置。', reward: 400,
    progress: g => ({ cur: Math.min(P.maxShelterTier(g), 4), max: 4 }) },
  { id: 'raft15', title: '豪華遊艇', desc: '把木筏升級到 Lv.15。',
    hint: '你已經不再是漂流者，而是船長。', reward: 600,
    progress: g => ({ cur: Math.min(g.prog.raftLevel, 15), max: 15 }) },
  { id: 'shelter6', title: '海上要塞', desc: '把任一座庇護所升級到 Lv.6。',
    hint: '多座庇護所可以各自升級，互不覆蓋。', reward: 800,
    progress: g => ({ cur: Math.min(P.maxShelterTier(g), 6), max: 6 }) },
  { id: 'rod10', title: '深淵支配者', desc: '把釣竿升級到 Lv.10。',
    hint: '最高階釣竿能大幅提升稀有魚機率。', reward: 700,
    progress: g => ({ cur: Math.min(g.prog.rodTier, 10), max: 10 }) },
  { id: 'cruise', title: '豪華郵輪', desc: '把獨立小船一路升級到 Lv.5 豪華郵輪。',
    hint: '豪華郵輪是獨立船隻，可進入內部艙區；空間寬敞、可上下層。', reward: 1500,
    progress: g => ({ cur: Math.min(g.prog.boatTier || 0, 5), max: 5 }) },
  { id: 'megacruise', title: '深海巨型遊輪', desc: '把船隻升級到 Lv.10 深海巨型遊輪。',
    hint: '最高階 5 倍級巨型遊輪，甲板寬闊、艦橋視野開闊。', reward: 6000,
    progress: g => ({ cur: Math.min(g.prog.boatTier || 0, 10), max: 10 }) },
  { id: 'temple', title: '海中神殿', desc: '建造並升級一座海中神殿（庇護所 Lv.8）。',
    hint: '最高殿堂。讓這片海記住你的名字。', reward: 2500,
    progress: g => ({ cur: Math.min(P.maxShelterTier(g), 8), max: 8 }) },
  { id: 'codex10', title: '初識深海', desc: '在圖鑑中記錄 10 種不同的魚。',
    hint: '按 J 開啟深海圖鑑。不同深度與餌料會帶來不同魚種。', reward: 350,
    progress: g => ({ cur: Math.min(g.prog.counters.codexFound || 0, 10), max: 10 }) },
  { id: 'catalog25', title: '品味收藏家', desc: '在商城購買 25 件永久收藏。',
    hint: '按 T → 商城。家具、珍藏、藍圖與改裝都會永久生效。', reward: 500,
    progress: g => ({ cur: Math.min(g.prog.counters.catalogOwned || 0, 25), max: 25 }) },
  { id: 'codex20', title: '海洋學家', desc: '在圖鑑中記錄 20 種不同的魚。',
    hint: '試試更深的水層、更好的餌料與更高的釣竿等級。', reward: 900,
    progress: g => ({ cur: Math.min(g.prog.counters.codexFound || 0, 20), max: 20 }) },
  { id: 'catalog100', title: '海上博物館', desc: '在商城購買 100 件永久收藏。',
    hint: '收藏會累積聲望，也會實際強化釣竿、船艦與生存能力。', reward: 1600,
    progress: g => ({ cur: Math.min(g.prog.counters.catalogOwned || 0, 100), max: 100 }) },
  { id: 'codex30', title: '深淵博物志', desc: '在圖鑑中記錄 30 種不同的魚。',
    hint: '圖鑑完成度越高，稀有魚與被動收入也會越強。', reward: 2600,
    progress: g => ({ cur: Math.min(g.prog.counters.codexFound || 0, 30), max: 30 }) },
  { id: 'cityVisit', title: '城市來客', desc: '進入大陸城市建築 1 次。',
    hint: '在新手大陸找到可進入的建築，靠近後按 E 進入室內。', reward: 220,
    progress: g => ({ cur: Math.min(g.prog.counters.cityVisits || 0, 1), max: 1 }) },
  { id: 'cityTrade', title: '城市補給', desc: '在城市室內補給站完成 2 次交易。',
    hint: '進入城市建築後，在室內補給站用金幣購買物資。', reward: 320,
    progress: g => ({ cur: Math.min(g.prog.counters.cityTrades || 0, 2), max: 2 }) },
  { id: 'cityExplorer', title: '街區探索者', desc: '進入大陸城市建築 4 次。',
    hint: '探索不同街區的可進入建築，熟悉道路與城市區域。', reward: 520,
    progress: g => ({ cur: Math.min(g.prog.counters.cityVisits || 0, 4), max: 4 }) }
];

/* ------------------------------------------------------------------ 狀態 */
P.createState = function () {
  return {
    coins: P.START_COINS,
    rodTier: 1,
    knifeTier: 1,
    raftLevel: 0,
    boatTier: 0,
    questIndex: 0,
    questsDone: 0,
    totalEarned: 0,
    counters: { fishCaught: 0, soldFish: 0, soldCoins: 0, sleptShelter: 0, sheltersBuilt: 0, upgrades: 0, debris: 0, codexFound: 0, catalogOwned: 0, cityVisits: 0, cityTrades: 0 },
    seen: {},
    catalog: { owned: {}, bait: {}, stock: {}, activeBait: null },
    phoneStock: 0,
    codex: {},
    wreckCodex: {},
    islandProps: {}
  };
};

P.ensure = function (s) {
  const base = P.createState();
  if (!s || typeof s !== 'object') return base;
  const out = Object.assign(base, s);
  out.counters = Object.assign(base.counters, s.counters || {});
  out.seen = Object.assign({}, s.seen || {});
  out.coins = Math.max(0, Number(out.coins) || 0);
  out.rodTier = M.clamp(Math.round(out.rodTier || 1), 1, P.ROD.length - 1);
  out.knifeTier = M.clamp(Math.round(out.knifeTier || 1), 1, P.KNIFE.length - 1);
  out.raftLevel = M.clamp(Math.round(out.raftLevel || 0), 0, P.RAFT.length - 1);
  out.boatTier = M.clamp(Math.round(out.boatTier || 0), 0, (P.BOAT?P.BOAT.length-1:0));
  out.questIndex = M.clamp(Math.round(out.questIndex || 0), 0, P.QUESTS.length);

  // 商城狀態（舊存檔會自動補齊）
  const cat = (s.catalog && typeof s.catalog === 'object') ? s.catalog : {};
  const C = OS.Catalog;
  out.catalog = { owned: {}, bait: {}, stock: {}, activeBait: null };
  for (const id in (cat.owned || {})) {
    if (!C || !C.byId[id]) continue;
    if (!C.byId[id].permanent) continue;
    out.catalog.owned[id] = 1;
  }
  for (const id in (cat.bait || {})) {
    if (!C || !C.byId[id]) continue;
    out.catalog.bait[id] = Math.max(0, Math.round(cat.bait[id] || 0));
  }
  // 商城購買的可放置額度：買一件才能放一件，讀檔時向後相容
  for (const id in (cat.stock || {})) {
    if (!C || !C.byId[id]) continue;
    const n = Math.max(0, Math.round(cat.stock[id] || 0));
    if (n > 0) out.catalog.stock[id] = n;
  }
  if (cat.activeBait && out.catalog.bait[cat.activeBait] > 0) out.catalog.activeBait = cat.activeBait;
  out.phoneStock = Math.max(0, Math.floor(Number(out.phoneStock) || 0));

  // 圖鑑紀錄
  out.codex = {};
  if (s.codex && typeof s.codex === 'object') {
    for (const id in s.codex) {
      const r = s.codex[id];
      if (!r) continue;
      out.codex[id] = {
        n: Math.max(0, Math.round(r.n || 0)),
        best: Math.max(0, Number(r.best) || 0),
        first: Math.max(1, Math.round(r.first || 1))
      };
    }
  }
  out.wreckCodex = {};
  if (s.wreckCodex && typeof s.wreckCodex === 'object') {
    for (const id in s.wreckCodex) {
      const r = s.wreckCodex[id];
      if (!r) continue;
      out.wreckCodex[id] = { discovered: !!r.discovered, looted: !!r.looted, day: Math.max(1, Math.round(r.day || 1)) };
    }
  }
  out.islandProps = {};
  if (s.islandProps && typeof s.islandProps === 'object') {
    for (const id in s.islandProps) if (s.islandProps[id]) out.islandProps[id] = true;
  }
  return out;
};

P.rodStats = function (tier) {
  return P.ROD[M.clamp(tier || 1, 1, P.ROD.length - 1)] || P.ROD[1];
};
P.raftStats = function (level) {
  return P.RAFT[M.clamp(level || 0, 0, P.RAFT.length - 1)] || P.RAFT[0];
};
P.shelterStats = function (tier) {
  return P.SHELTER[M.clamp(tier || 1, 1, P.SHELTER.length - 1)] || P.SHELTER[1];
};
P.nextRod = function (tier) {
  const n = (tier || 1) + 1;
  return n < P.ROD.length ? P.ROD[n] : null;
};
P.nextRaft = function (level) {
  const n = (level || 0) + 1;
  return n < P.RAFT.length ? P.RAFT[n] : null;
};
P.nextShelter = function (tier) {
  const n = (tier || 1) + 1;
  return n < P.SHELTER.length ? P.SHELTER[n] : null;
};
P.maxShelterTier = function (game) {
  let t = 0;
  for (const s of game.shelters || []) t = Math.max(t, s.tier || 0);
  return t;
};
P.raftMaxCells = function (level) {
  return P.raftStats(level).cells;
};

/* ------------------------------------------------------------ 經濟輔助 */
P.canPay = function (game, cost) {
  if (!cost) return true;
  if (window.OS && OS.Cheats && (OS.Cheats.on('cheatCreative') || OS.Cheats.on('cheatFreeBuild'))) return true;
  for (const k in cost) {
    if (k === 'coins') { if ((game.prog.coins || 0) < cost[k]) return false; }
    else if ((game.player.inv[k] || 0) < cost[k]) return false;
  }
  return true;
};
P.pay = function (game, cost) {
  if (!cost) return;
  if (window.OS && OS.Cheats && (OS.Cheats.on('cheatCreative') || OS.Cheats.on('cheatFreeBuild'))) return;
  for (const k in cost) {
    if (k === 'coins') game.prog.coins = Math.max(0, (game.prog.coins || 0) - cost[k]);
    else game.player.inv[k] = Math.max(0, (game.player.inv[k] || 0) - cost[k]);
  }
};
P.sellPrice = function (game, item) {
  const base = P.PRICES[item];
  if (!base) return 0;
  let mul = game.marketPrice ? game.marketPrice(item) : 1;
  const cat = game.catStats ? game.catStats() : null;
  if (cat) {
    mul *= 1 + (cat.sellBonus || 0);
    if (item === 'fishRaw') mul *= 1 + (cat.fishValue || 0);
  }
  const known = P.codexCount(game);
  mul *= 1 + Math.min(0.15, known * 0.005);
  return Math.max(1, Math.round(base * mul));
};
P.codexCount = function (game) {
  if (!game || !game.prog || !game.prog.codex) return 0;
  let n = 0;
  for (const id in game.prog.codex) if (game.prog.codex[id] && game.prog.codex[id].n > 0) n++;
  return n;
};
P.codexBest = function (game, id) {
  return (game && game.prog && game.prog.codex && game.prog.codex[id]) ? game.prog.codex[id].best || 0 : 0;
};
P.buyPrice = function (game, entry) {
  const mul = game.marketPrice ? game.marketPrice(entry.id) : 1;
  return Math.max(1, Math.round(entry.price * mul));
};
P.costText = function (game, cost, includeCoins) {
  const out = [];
  if (!cost) return out;
  for (const k in cost) {
    if (k === 'coins' && !includeCoins) continue;
    const need = cost[k];
    const have = k === 'coins' ? (game.prog.coins || 0) : (game.player.inv[k] || 0);
    out.push({ key: k, name: k === 'coins' ? '金幣' : (OS.ITEM_NAME[k] || k), need, ok: have >= need });
  }
  return out;
};

/* ------------------------------------------------------------ 任務狀態 */
P.countDebris = function (game) {
  if (!game || !game.prog) return;
  game.prog.counters.debris = (game.prog.counters.debris || 0) + 1;
  P.updateQuests(game);
};
P.countSold = function (game, item, n) {
  if (!game || !game.prog) return;
  const q = Math.max(0, n || 0);
  if (item === 'fishRaw') game.prog.counters.soldFish = (game.prog.counters.soldFish || 0) + q;
  game.prog.counters.soldCoins = (game.prog.counters.soldCoins || 0) + q;
  P.updateQuests(game);
};
P.questInfo = function (game) {
  const st = game.prog;
  const i = st.questIndex;
  const q = P.QUESTS[i];
  if (!q) return { done: true, index: i, total: P.QUESTS.length, cur: 1, max: 1, ratio: 1 };
  let pr;
  try { pr = q.progress(game) || { cur: 0, max: 1 }; }
  catch (e) { pr = { cur: 0, max: 1 }; }
  const cur = M.clamp(pr.cur, 0, pr.max);
  return { q, index: i, total: P.QUESTS.length, cur, max: pr.max, ratio: pr.max ? cur / pr.max : 0, done: false };
};

P.updateQuests = function (game) {
  if (!game || !game.prog) return;
  for (let guard = 0; guard < 32; guard++) {
    const info = P.questInfo(game);
    if (info.done || info.cur < info.max) break;
    const q = info.q;
    game.prog.questIndex++;
    game.prog.questsDone = (game.prog.questsDone || 0) + 1;
    game.addCoins(q.reward, true);
    game.toast('目標完成：' + q.title + ' · +' + q.reward + ' 金幣', 'good');
    if (OS.Audio && OS.Audio.pickup) OS.Audio.pickup();
    if (OS.UI && OS.UI.flashQuest) OS.UI.flashQuest();
  }
};

})(window.OS);
