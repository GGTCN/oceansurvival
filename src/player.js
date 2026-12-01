/* ============================================================================
   Ocean Survival: Deep Horizon  —  player.js
   第一人稱控制器 / 生存數值 / 背包與合成 / 撈取鉤 / 釣魚搏鬥
   ========================================================================== */
'use strict';
(function (OS) {
const M = OS.M;

const ITEM_WEIGHT = {
  wood: 0.9, plastic: 0.3, metal: 1.4, cloth: 0.4, fiber: 0.2,
  electronics: 0.6, alloy: 2.2, water: 1.0, food: 0.5, crop: 0.3,
  fishRaw: 1.2, bandage: 0.2, fuel: 1.6, repairKit: 1.5, flare: 0.4, pearl: 0.3,
  depthCharge: 2.4
};
const ITEM_NAME = {
  wood: '木材', plastic: '塑膠', metal: '金屬', cloth: '布料', fiber: '纖維',
  electronics: '電子零件', alloy: '稀有合金', water: '飲用水', food: '熟食', crop: '作物',
  fishRaw: '生魚', bandage: '繃帶', fuel: '燃料', repairKit: '維修包', flare: '信號彈', pearl: '珍珠',
  depthCharge: '深水炸彈', smartphone: '智慧型手機'
};
OS.ITEM_NAME = ITEM_NAME;
OS.ITEM_WEIGHT = ITEM_WEIGHT;

const RECIPES = OS.RECIPES = [
  { id: 'hook', name: '撈取鉤', cost: { metal: 2, cloth: 1 }, unique: true, desc: '右鍵拋出，把漂流物勾回腳邊。' },
  { id: 'rod', name: '釣竿', cost: { wood: 3, fiber: 2, cloth: 1 }, unique: true, desc: '拋竿釣魚，血水會引來鯊魚。' },
  { id: 'spear', name: '魚叉', cost: { wood: 2, metal: 2, fiber: 1 }, unique: true, desc: '近距離刺擊鯊魚，也可自衛。' },
  { id: 'diveGear', name: '潛水裝備', cost: { cloth: 3, plastic: 3, metal: 2 }, unique: true, desc: '氧氣上限 +70 秒。' },
  { id: 'bandage', name: '繃帶', cost: { cloth: 2, fiber: 1 }, amount: 1, desc: '恢復 25 生命。' },
  { id: 'repairKit', name: '維修包', cost: { wood: 2, metal: 1, cloth: 1 }, amount: 1, desc: '修理受損的底座與設施。' },
  { id: 'water', name: '裝水（1）', cost: { plastic: 1 }, amount: 1, requires: 'water', desc: '需要庇護所有儲水，靠近蒸餾器或收集器。' },
  { id: 'fuel', name: '燃料', cost: { plastic: 2, cloth: 1 }, amount: 1, desc: '快艇與舷外機的燃料。' },
  { id: 'flare', name: '信號彈', cost: { metal: 1, cloth: 1, plastic: 1 }, amount: 1, desc: '短暫照亮周圍，並讓鯊魚退避。' },
  { id: 'harpoon', name: '魚叉槍', cost: { metal: 6, electronics: 2, wood: 3 }, unique: true, bench: true, desc: '中距離射擊，對鯊魚造成大量傷害。' },
  { id: 'boat', name: '小木船', cost: { wood: 8, fiber: 4, cloth: 2 }, unique: true, bench: true, desc: '打造一艘可真正划槳的小木船。之後可在升級工坊升級為更大的船，最終成為豪華郵輪。' },
  { id: 'depthCharge', name: '深水炸彈', cost: { metal: 6, electronics: 2, fuel: 1 }, amount: 1, bench: true, desc: '丟入海中驅離深海掠食者。' },
  { id: 'submarine', name: '潛水艇', cost: { alloy: 12, electronics: 10, metal: 18, plastic: 12, fuel: 6 }, unique: true, bench: true, desc: '可下潛探索深海與遺骸的載具。靠近按 E 駕駛，Space 上浮、C 下潛。' }
];

/* ------------------------------------------------------------------ 釣魚 */
const FISH_TABLE = [
  { id: 'sardine', name: '沙丁魚', min: 0.2, max: 0.5, depth: [0, 8], power: 0.25, food: 12, color: [0.62, 0.70, 0.78], desc: '成群結隊的小魚，是海上最容易取得的蛋白質。' },
  { id: 'anchovy', name: '鯷魚', min: 0.05, max: 0.2, depth: [0, 10], power: 0.20, food: 8, color: [0.58, 0.66, 0.70], desc: '銀色的小魚，魚群像一片會移動的金屬。' },
  { id: 'herring', name: '鯡魚', min: 0.2, max: 0.8, depth: [0, 18], power: 0.28, food: 14, color: [0.48, 0.60, 0.66], desc: '常見的表層魚，醃漬後能放很久。' },
  { id: 'mackerel', name: '鯖魚', min: 0.6, max: 1.8, depth: [0, 14], power: 0.35, food: 18, color: [0.42, 0.55, 0.62], desc: '背部有虎斑條紋，肉質結實。' },
  { id: 'mahi', name: '鬼頭刀', min: 6, max: 22, depth: [2, 30], power: 0.62, food: 38, color: [0.30, 0.52, 0.42], desc: '在陽光下閃著金綠色，躍出水面的樣子像一把刀。' },
  { id: 'grouper', name: '石斑', min: 3, max: 14, depth: [4, 40], power: 0.55, food: 32, color: [0.36, 0.30, 0.22], desc: '躲在礁石縫隙裡的厚實魚類。' },
  { id: 'seaBass', name: '海鱸', min: 1, max: 6, depth: [0, 25], power: 0.40, food: 22, color: [0.50, 0.55, 0.48], desc: '近表層的掠食者，咬餌乾脆。' },
  { id: 'snapper', name: '紅笛鯛', min: 1, max: 8, depth: [2, 35], power: 0.45, food: 24, color: [0.72, 0.32, 0.28], desc: '鮮紅色的魚身，在市場上很受歡迎。' },
  { id: 'bonito', name: '鰹魚', min: 2, max: 10, depth: [5, 40], power: 0.50, food: 26, color: [0.34, 0.42, 0.52], desc: '速度快、耐力好，是釣魚人的日常對手。' },
  { id: 'cod', name: '鱈魚', min: 2, max: 12, depth: [5, 45], power: 0.50, food: 28, color: [0.52, 0.48, 0.40], desc: '冷水層的厚實魚種，油脂豐富。' },
  { id: 'barracuda', name: '梭魚', min: 4, max: 18, depth: [3, 35], power: 0.60, food: 30, color: [0.40, 0.46, 0.44], desc: '身體細長、牙齒銳利，會突然衝刺。' },
  { id: 'amberjack', name: '紅甘鰺', min: 5, max: 30, depth: [5, 45], power: 0.65, food: 34, color: [0.46, 0.38, 0.26], desc: '強壯的迴游魚，搏鬥時會不斷往下鑽。' },
  { id: 'yellowtail', name: '黃尾鰺', min: 4, max: 20, depth: [8, 50], power: 0.60, food: 30, color: [0.44, 0.50, 0.36], desc: '尾鰭帶著一道鮮黃，速度快又狡猾。' },
  { id: 'tuna', name: '鮪魚', min: 18, max: 65, depth: [8, 60], power: 0.78, food: 55, color: [0.22, 0.30, 0.40], desc: '海上的魚雷。第一次拉到牠，你會記得很久。' },
  { id: 'yellowfin', name: '黃鰭鮪', min: 10, max: 45, depth: [10, 70], power: 0.72, food: 46, color: [0.26, 0.34, 0.44], desc: '鰭上的一抹黃色，是遠洋的記號。' },
  { id: 'bluefin', name: '黑鮪魚', min: 30, max: 180, depth: [20, 100], power: 0.85, food: 70, color: [0.16, 0.22, 0.32], rare: true, minRod: 5, desc: '遠洋頂級掠食者，油脂像雪花一樣分布。' },
  { id: 'swordfish', name: '旗魚', min: 30, max: 95, depth: [15, 80], power: 0.88, food: 62, color: [0.26, 0.28, 0.34], desc: '吻部像一柄長劍，能劃開整片海面。' },
  { id: 'marlin', name: '黑皮旗魚', min: 40, max: 160, depth: [15, 90], power: 0.90, food: 70, color: [0.18, 0.22, 0.30], rare: true, minRod: 4, desc: '深藍色的背脊與長吻，是海明威筆下的對手。' },
  { id: 'sailfish', name: '雨傘旗魚', min: 20, max: 80, depth: [10, 70], power: 0.84, food: 60, color: [0.30, 0.40, 0.58], desc: '張開背鰭時像一把紫色的帆。' },
  { id: 'sunfish', name: '翻車魚', min: 50, max: 300, depth: [5, 80], power: 0.80, food: 65, color: [0.58, 0.62, 0.60], rare: true, minRod: 3, desc: '巨大而溫和的圓盤狀魚類，曬太陽時像一張桌子。' },
  { id: 'oarfish', name: '皇帶魚', min: 40, max: 120, depth: [30, 200], power: 0.95, food: 70, color: [0.62, 0.66, 0.70], rare: true, minRod: 4, desc: '銀白色的長帶，被水手稱為海中的龍。' },
  { id: 'manta', name: '鬼蝠魟', min: 80, max: 400, depth: [10, 120], power: 0.90, food: 75, color: [0.20, 0.22, 0.28], rare: true, minRod: 5, desc: '像一片會飛的黑色斗篷，從船底無聲掠過。' },
  { id: 'hammerhead', name: '雙髻鯊', min: 40, max: 200, depth: [20, 150], power: 0.92, food: 72, color: [0.30, 0.34, 0.38], rare: true, minRod: 6, desc: '頭部像一把錘子，能感應埋在沙裡的獵物。' },
  { id: 'whaleShark', name: '鯨鯊', min: 300, max: 1200, depth: [10, 100], power: 0.95, food: 120, color: [0.26, 0.34, 0.40], rare: true, minRod: 7, desc: '海裡最大的魚。牠不吃人，只吃浮游生物。' },
  { id: 'gulper', name: '深海巨口魚', min: 5, max: 22, depth: [60, 300], power: 0.70, food: 26, color: [0.18, 0.16, 0.20], rare: true, desc: '嘴巴能張得比身體還大，像一個黑洞。' },
  { id: 'anglerfish', name: '鮟鱇魚', min: 2, max: 25, depth: [50, 300], power: 0.70, food: 30, color: [0.20, 0.18, 0.16], desc: '額前掛著一盞燈，等著獵物自己靠近。' },
  { id: 'viperfish', name: '蝰魚', min: 1, max: 8, depth: [60, 350], power: 0.65, food: 24, color: [0.14, 0.16, 0.24], desc: '牙齒長到無法合嘴的深海掠食者。' },
  { id: 'hatchetfish', name: '斧頭魚', min: 0.3, max: 2, depth: [80, 400], power: 0.55, food: 18, color: [0.36, 0.40, 0.50], desc: '身體薄如刀刃，腹部會發出冷光。' },
  { id: 'lanternfish', name: '燈籠魚', min: 0.1, max: 0.8, depth: [100, 500], power: 0.40, food: 14, color: [0.28, 0.32, 0.44], desc: '深海最常見的燈火，像倒映在水裡的小星星。' },
  { id: 'glassSquid', name: '玻璃魷魚', min: 0.5, max: 4, depth: [150, 500], power: 0.55, food: 20, color: [0.52, 0.70, 0.74], desc: '身體幾乎透明，內臟像一顆漂浮的寶石。' },
  { id: 'coelacanth', name: '腔棘魚', min: 20, max: 90, depth: [80, 300], power: 0.88, food: 80, color: [0.20, 0.28, 0.34], rare: true, minRod: 5, desc: '被認為滅絕了四億年的活化石。' },
  { id: 'goblinShark', name: '哥布林鯊', min: 30, max: 150, depth: [100, 400], power: 0.95, food: 90, color: [0.42, 0.32, 0.30], rare: true, minRod: 6, desc: '粉紅色的深海鯊魚，吻部像一支長鏟。' },
  { id: 'megamouth', name: '巨口鯊', min: 100, max: 500, depth: [120, 500], power: 0.96, food: 110, color: [0.24, 0.22, 0.24], rare: true, minRod: 8, desc: '極少被目擊的巨型濾食鯊，嘴裡像一片發光的洞穴。' },
  { id: 'giantSquid', name: '大王魷魚', min: 50, max: 300, depth: [100, 500], power: 0.93, food: 90, color: [0.52, 0.26, 0.26], rare: true, minRod: 6, desc: '觸腕上滿是吸盤，據說能拖走一整艘小船。' },
  { id: 'dragonfish', name: '深海龍魚', min: 2, max: 12, depth: [200, 700], power: 0.80, food: 40, color: [0.12, 0.14, 0.20], rare: true, minRod: 6, desc: '牙齒透明、身體漆黑，是深淵裡的幽靈。' },
  { id: 'dumbo', name: '小飛象章魚', min: 1, max: 6, depth: [150, 600], power: 0.60, food: 26, color: [0.64, 0.44, 0.42], rare: true, minRod: 4, desc: '鰭像一對耳朵，在海底拍動時像在飛。' },
  { id: 'leviathanFry', name: '深淵幼體', min: 20, max: 120, depth: [300, 900], power: 0.99, food: 120, color: [0.20, 0.34, 0.30], rare: true, minRod: 9, desc: '牠還只是幼體。牠的母親可能就在附近。' },
  { id: 'sprat', name: '黍鯡', min: 0.05, max: 0.3, depth: [0, 12], power: 0.18, food: 7, color: [0.66, 0.72, 0.76], desc: '比沙丁魚更小的銀色魚群，常跟著浪花一起出現。' },
  { id: 'needlefish', name: '針魚', min: 0.3, max: 1.5, depth: [0, 10], power: 0.30, food: 12, color: [0.48, 0.62, 0.52], desc: '吻部又細又長，受驚時會整條躍出水面。' },
  { id: 'halfbeak', name: '鱵魚', min: 0.2, max: 1.2, depth: [0, 14], power: 0.26, food: 11, color: [0.54, 0.68, 0.64], desc: '下顎比上顎長，像永遠合不攏的小嘴。' },
  { id: 'silverBream', name: '銀鯛', min: 1, max: 6, depth: [2, 30], power: 0.42, food: 22, color: [0.70, 0.74, 0.72], desc: '扁平的銀色魚身，在礁石邊閃得像一面鏡子。' },
  { id: 'blackSeabream', name: '黑鯛', min: 2, max: 12, depth: [3, 45], power: 0.52, food: 26, color: [0.22, 0.26, 0.28], desc: '暗灰色的大型鯛魚，咬鉤後會貼著礁石猛鑽。' },
  { id: 'redGrouper', name: '紅石斑', min: 5, max: 28, depth: [6, 60], power: 0.62, food: 36, color: [0.66, 0.30, 0.24], desc: '躲在珊瑚洞裡的紅色巨口，力氣比外表更大。' },
  { id: 'yellowGrouper', name: '黃石斑', min: 4, max: 22, depth: [4, 50], power: 0.58, food: 32, color: [0.76, 0.62, 0.24], desc: '黃褐色斑紋像曬乾的樹葉，是礁區的伏擊者。' },
  { id: 'coralTrout', name: '珊瑚鱒', min: 1, max: 8, depth: [2, 28], power: 0.44, food: 24, color: [0.78, 0.44, 0.38], desc: '身上有橘子色的斑點，常貼著珊瑚隨水流晃動。' },
  { id: 'moray', name: '海鰻', min: 3, max: 18, depth: [5, 50], power: 0.60, food: 30, color: [0.36, 0.32, 0.22], desc: '從裂縫裡探出頭，像一條布滿花紋的繩子。' },
  { id: 'wolfEel', name: '狼鰻', min: 8, max: 35, depth: [10, 70], power: 0.72, food: 42, color: [0.42, 0.46, 0.44], desc: '顎部異常有力，能咬碎貝殼與不小心伸過去的手指。' },
  { id: 'stonefish', name: '石魚', min: 0.8, max: 4, depth: [2, 30], power: 0.48, food: 18, color: [0.42, 0.36, 0.28], rare: true, minRod: 2, desc: '偽裝成石頭，背棘的毒性能讓人再也握不住釣竿。' },
  { id: 'lionfish', name: '獅子魚', min: 0.5, max: 3, depth: [3, 35], power: 0.42, food: 16, color: [0.78, 0.30, 0.22], rare: true, desc: '張開的鰭像一圈紅色羽毛，美麗而危險。' },
  { id: 'clownfish', name: '小丑魚', min: 0.1, max: 0.5, depth: [1, 20], power: 0.18, food: 9, color: [0.94, 0.48, 0.16], desc: '在海葵觸手間穿梭，白色條紋像三道小小的浪。' },
  { id: 'parrotfish', name: '鸚鵡魚', min: 1, max: 7, depth: [2, 25], power: 0.40, food: 20, color: [0.28, 0.68, 0.62], desc: '用鳥喙狀的牙齒啃珊瑚，排泄物會變成細白的沙。' },
  { id: 'surgeonfish', name: '刺尾魚', min: 0.6, max: 4, depth: [2, 30], power: 0.38, food: 17, color: [0.30, 0.46, 0.66], desc: '尾柄兩側藏著像手術刀一樣的硬刺。' },
  { id: 'butterflyfish', name: '蝶魚', min: 0.2, max: 1.2, depth: [1, 22], power: 0.24, food: 12, color: [0.92, 0.76, 0.30], desc: '黃黑相間的側身像一片會游泳的葉子。' },
  { id: 'seahare', name: '海兔', min: 0.3, max: 2, depth: [3, 30], power: 0.22, food: 13, color: [0.72, 0.46, 0.62], rare: true, desc: '柔軟得像一團粉色果凍，遇到危險會放出紫色墨汁。' },
  { id: 'fireflySquid', name: '螢火魷', min: 0.1, max: 0.6, depth: [80, 400], power: 0.30, food: 14, color: [0.36, 0.72, 0.86], desc: '全身布滿藍色發光器，像一小片會移動的星空。' },
  { id: 'vampireSquid', name: '吸血魷', min: 0.5, max: 3, depth: [150, 600], power: 0.48, food: 20, color: [0.48, 0.16, 0.26], rare: true, minRod: 4, desc: '披著暗紅色斗篷，受驚時會把八條腕翻成刺球。' },
  { id: 'barreleye', name: '桶眼魚', min: 0.3, max: 2, depth: [200, 700], power: 0.44, food: 18, color: [0.42, 0.62, 0.68], rare: true, minRod: 5, desc: '透明的額頭裡有兩管綠色的眼睛，永遠朝上看。' }
];
OS.FISH_TABLE = FISH_TABLE;
OS.FISH_BY_ID = {};
for (const f of FISH_TABLE) OS.FISH_BY_ID[f.id] = f;

OS.Fishing = class {
  constructor(game) {
    this.game = game;
    this.reset();
  }
  reset() {
    this.state = 'idle';
    this.power = 0;
    this.bobber = M.v3(0, 0, 0);
    this.wait = 0;
    this.biteTimer = 0;
    this.tension = 0;
    this.fishStamina = 1;
    this.fish = null;
    this.slack = 0;
    this.depth = 0;
    this.hint = '';
    this.bait = null;
    // 拋竿動畫：浮標從竿尖沿抛物線飛到落點
    this.castT = 0;
    this.castDur = 0;
    this.castTarget = null;
    this.castFrom = M.v3(0, 0, 0);
  }
  get active() { return this.state !== 'idle'; }

  startCharge() {
    if (this.state !== 'idle') return false;
    if (!this.game.player.hasTool('rod')) { this.game.toast('你需要先合成釣竿。', 'bad'); return false; }
    this.state = 'charge';
    this.power = 0;
    return true;
  }
  releaseCharge() {
    if (this.state !== 'charge') return;
    const g = this.game, p = g.player;
    const tier = (g.prog && g.prog.rodTier) || 1;
    const rs = OS.Progression.rodStats(tier);
    const cat = g.catStats ? g.catStats() : null;
    const bait = g.takeBait ? g.takeBait() : null;
    this.bait = bait;
    const dir = p.lookDir();
    const reach = rs.reach + (cat ? cat.rodReach : 0);
    const dist = 9 + this.power * 26 + reach * (0.45 + this.power * 0.55);
    const tx = p.pos.x + dir.x * dist, tz = p.pos.z + dir.z * dist;
    this.castFrom = M.v3(p.camPos.x + dir.x * 0.6, p.camPos.y - 0.1, p.camPos.z + dir.z * 0.6);
    this.castTarget = M.v3(tx, OS.Waves.height(tx, tz) + 0.1, tz);
    this.bobber = M.v3(this.castFrom.x, this.castFrom.y, this.castFrom.z);
    this.castT = 0;
    this.castDur = 0.42 + this.power * 0.26;
    // 拋得越遠、釣竿越好，魚鉤能到達更深的水層
    this.depth = M.clamp(1.5 + this.power * 18 + reach * 1.55, 1, 320);
    this.state = 'cast';
    g.castAnim = 1;   // 觸發第一人稱甩竿動作
    const w = OS.Weather;
    const newbie = ((g.prog && g.prog.counters && g.prog.counters.fishCaught) || 0) < 5;
    const biteMul = Math.max(0.40,
      rs.bite * (1 - (cat ? cat.rodBite : 0)) * (bait ? 1 - Math.min(0.6, bait.bite || 0) : 1));
    let base = M.rnd(2.0, 6.2) * biteMul;
    if (newbie) base *= 0.62;
    if (w.cur.rain > 0.4) base *= 0.85;
    if (w.state === 'heat') base *= 1.20;
    this.wait = Math.max(0.9, base);
    this.biteTimer = 0;
    this.slack = 0;
    this.fish = null;
    if (bait) g.toast('使用餌料：' + bait.name + '（剩 ' + (bait.usesLeft || 0) + ' 次）', 'info');
    OS.Audio.splash(0.3);
    g.toast('拋竿 ' + Math.round(dist) + 'm……等待魚訊。', 'info');
  }
  bite() {
    const tier = (this.game.prog && this.game.prog.rodTier) || 1;
    const newbie = ((this.game.prog && this.game.prog.counters && this.game.prog.counters.fishCaught) || 0) < 5;
    this.state = 'bite';
    this.biteTimer = 2.2 + (tier - 1) * 0.10 + (newbie ? 1.2 : 0);
    OS.Audio.splash(0.7);
    this.game.particles.splash(this.bobber.x, this.bobber.y, this.bobber.z, 8, [0.95, 0.85, 0.55], 1.2);
    this.game.shake(0.25, 0.4);
    this.game.castAnim = 0.75;   // 竿尖下壓抖動
    this.game.toast('魚咬鉤了！按左鍵揚竿收線！', 'good');
  }
  hookFish() {
    const g = this.game;
    const tier = (g.prog && g.prog.rodTier) || 1;
    const rs = OS.Progression.rodStats(tier);
    const cat = g.catStats ? g.catStats() : null;
    const depth = M.clamp(this.depth * M.rnd(0.75, 1.3), 1, 400);
    const pool = FISH_TABLE.filter(f => depth >= f.depth[0] - 6 && depth <= f.depth[1]);
    const rareChance = M.clamp(
      rs.rare + (cat ? cat.rodRare + cat.luck * 0.5 : 0) + (this.bait ? (this.bait.rare || 0) : 0),
      0, 0.95);
    let cand;
    if (Math.random() < rareChance) {
      const rarePool = FISH_TABLE.filter(f => f.rare && (!f.minRod || tier >= f.minRod) &&
        depth >= f.depth[0] - 12 && depth <= f.depth[1] + 12);
      cand = rarePool.length ? M.pick(rarePool) : (pool.length ? M.pick(pool) : FISH_TABLE[0]);
    } else {
      const normal = pool.filter(f => !f.rare);
      cand = normal.length ? M.pick(normal) : (pool.length ? M.pick(pool) : FISH_TABLE[0]);
    }
    const weight = M.rnd(cand.min, cand.max) * (1 + (tier - 1) * 0.025);
    const newbie = ((g.prog && g.prog.counters && g.prog.counters.fishCaught) || 0) < 5;
    this.fish = {
      species: cand, weight,
      power: cand.power * M.rnd(0.85, 1.2) * M.lerp(0.85, 1.3, Math.min(weight / cand.max, 1)) * (newbie ? 0.72 : 1),
      depth, color: cand.color
    };
    this.state = 'fight';
    g.castAnim = 1;
    g.particles.splash(this.bobber.x, this.bobber.y, this.bobber.z, 10, [0.9, 0.95, 1.0], 1.4);
    this.tension = 0.30;
    this.fishStamina = 1;
    this.fightTime = 0;
    this.game.toast('中魚！' + cand.name + '（' + weight.toFixed(1) + 'kg）', 'good');
  }
  land() {
    const g = this.game, p = g.player;
    const f = this.fish;
    const count = Math.max(1, Math.round(f.weight / 1.8));
    p.inv.fishRaw = (p.inv.fishRaw || 0) + count;
    if (f.species.rare && Math.random() < 0.35) {
      p.inv.pearl = (p.inv.pearl || 0) + 1;
      g.toast('從魚腹中掉出一顆珍珠。', 'good');
    }
    g.blood = Math.min(3, g.blood + 0.35 + f.weight * 0.01);
    g.toast('釣到了 ' + f.species.name + ' ×' + count + '（生魚）', 'good');
    OS.Audio.pickup();
    g.stats.fishCaught++;
    if (g.prog) g.prog.counters.fishCaught++;
    if (g.recordCatch) g.recordCatch(f.species, f.weight);
    if (OS.Progression && g.prog) OS.Progression.updateQuests(g);
    this.reset();
  }
  fail(reason) {
    this.game.toast(reason, 'bad');
    this.reset();
  }
  update(dt, game) {
    const p = game.player;
    const inp = OS.Input;
    const auto = !!(OS.Cheats && (OS.Cheats.on('cheatAutoFish') || OS.Cheats.on('cheatAutoPlay')));
    switch (this.state) {
      case 'charge':
        if (auto) { this.power = 1; this.releaseCharge(); break; }
        this.power = Math.min(1, this.power + dt * 1.25);
        if (!inp.mouse.left) this.releaseCharge();
        break;
      case 'cast': {
        // 浮標沿抛物線飛向落點，尾段加速下墜
        this.castT += dt;
        const u = M.clamp(this.castT / this.castDur, 0, 1);
        const tgt = this.castTarget || this.bobber;
        const arc = Math.sin(u * Math.PI) * (2.2 + this.power * 2.6);
        this.bobber.x = M.lerp(this.castFrom.x, tgt.x, u);
        this.bobber.z = M.lerp(this.castFrom.z, tgt.z, u);
        this.bobber.y = M.lerp(this.castFrom.y, tgt.y, u) + arc;
        if (u >= 1) {
          this.bobber = M.v3(tgt.x, tgt.y, tgt.z);
          this.state = 'wait';
          this.castTarget = null;
          game.particles.splash(tgt.x, tgt.y, tgt.z, 5, [0.85, 0.93, 1.0], 0.8);
          OS.Audio.splash(0.22);
        }
        break;
      }
      case 'wait': {
        const h = OS.Waves.height(this.bobber.x, this.bobber.z);
        this.bobber.y = M.lerp(this.bobber.y, h + 0.12, 1 - Math.exp(-dt * 6));
        this.wait -= dt;
        if (this.wait <= 0) this.bite();
        break;
      }
      case 'bite':
        this.biteTimer -= dt;
        if (auto || inp.mouse.leftPressed) this.hookFish();
        else if (this.biteTimer <= 0) this.fail('魚跑了。');
        break;
      case 'fight': {
        this.fightTime += dt;
        const tier = (game.prog && game.prog.rodTier) || 1;
        const rs = OS.Progression.rodStats(tier);
        const cat = game.catStats ? game.catStats() : null;
        const bait = this.bait;
        const newbie = ((game.prog && game.prog.counters && game.prog.counters.fishCaught) || 0) < 5;
        const pulling = auto || inp.mouse.left;
        const tScale = rs.tension * (1 - (cat ? cat.rodTension : 0)) *
          (bait ? 1 - Math.min(0.55, bait.tension || 0) : 1) * (newbie ? 0.72 : 1);
        if (pulling) {
          this.tension += (0.26 + this.fish.power * 0.50) * tScale * dt;
          const safe = this.tension > 0.22 && this.tension < 0.88;
          const drain = (safe ? 0.42 : 0.18) * (1.25 - this.fish.power * 0.45) *
            (1 + (tier - 1) * 0.045) * (newbie ? 1.25 : 1);
          this.fishStamina -= drain * dt;
          this.slack = 0;
        } else {
          this.tension -= (0.62 + (1 - rs.tension) * 0.8) * dt;
          this.slack += dt;
          this.fishStamina -= 0.015 * dt;
        }
        this.tension = M.clamp(this.tension, 0, 1.2);
        // 新手前五條魚不會斷線，只會進入危險區警告
        if (newbie && this.tension > 0.93) this.tension = 0.93;
        if (this.tension >= 1.0) { this.fail('線斷了！'); break; }
        const slackLimit = (6.5 + rs.slack + (cat ? cat.rodSlack : 0) +
          (bait ? (bait.slack || 0) : 0)) * (newbie ? 1.6 : 1);
        if (this.slack > slackLimit) { this.fail('魚脫鉤了。'); break; }
        if (this.fishStamina <= 0) { this.land(); break; }
        if (pulling && Math.random() < dt * 1.6) {
          game.particles.splash(this.bobber.x, this.bobber.y, this.bobber.z, 3, [0.8, 0.9, 1.0], 1);
        }
        break;
      }
    }
  }
};

/* ---------------------------------------------------------------- 撈取鉤 */
OS.Hook = class {
  constructor(game) { this.game = game; this.reset(); }
  reset() {
    this.state = 'idle'; this.pos = M.v3(0, 0, 0); this.vel = M.v3(0, 0, 0);
    this.life = 0; this.target = null;
  }
  throwHook() {
    if (this.state !== 'idle') return;
    if (!this.game.player.hasTool('hook')) { this.game.toast('你需要先合成撈取鉤。', 'bad'); return; }
    const p = this.game.player;
    const dir = p.lookDir();
    this.pos = M.v3(p.camPos.x, p.camPos.y, p.camPos.z);
    const speed = 26;
    this.vel = M.v3(dir.x * speed, dir.y * speed + 2.5, dir.z * speed);
    this.state = 'flying';
    this.life = 2.2;
    OS.Audio.splash(0.2);
  }
  update(dt, game) {
    if (this.state === 'idle') return;
    this.life -= dt;
    if (this.state === 'flying') {
      this.vel.y -= 11 * dt;
      this.pos.x += this.vel.x * dt;
      this.pos.y += this.vel.y * dt;
      this.pos.z += this.vel.z * dt;
      const d = game.debris.nearest(this.pos.x, this.pos.z, 2.4);
      if (d && Math.abs(d.pos.y - this.pos.y) < 2.0) {
        this.target = d;
        this.state = 'reel';
        game.debris.collect(d);
        game.toast('勾住了：' + d.type.label, 'good');
      } else if (this.pos.y < OS.Waves.height(this.pos.x, this.pos.z)) {
        this.state = 'reel';
      } else if (this.life <= 0) {
        this.state = 'return';
      }
    } else if (this.state === 'reel' || this.state === 'return') {
      const p = game.player;
      const to = M.v3(p.camPos.x, p.camPos.y - 0.4, p.camPos.z);
      const dir = M.vsub(to, this.pos);
      const dist = M.vlen(dir);
      const sp = 16;
      if (dist < 1.4) {
        if (this.target && this.target.collected) {
          game.player.addResources(this.target.type.res);
          if (OS.Progression && game.prog) OS.Progression.countDebris(game);
          OS.Audio.pickup();
        }
        this.reset();
      } else {
        this.pos.x += dir.x / dist * sp * dt;
        this.pos.y += dir.y / dist * sp * dt;
        this.pos.z += dir.z / dist * sp * dt;
      }
    }
  }
};

/* ------------------------------------------------------------------ 玩家 */
OS.Player = class {
  constructor(game) {
    this.game = game;
    this.pos = M.v3(1, 1.0, 1);
    this.vel = M.v3(0, 0, 0);
    this.yaw = 0.6; this.pitch = -0.06;
    this.height = 1.72;
    this.camPos = M.v3(1, 2.7, 1);
    this.mode = 'walk';
    this.inWater = false;
    this.underwater = false;
    this.depth = 0;
    this.onRaft = true;
    this.onShelter = false;
    this.onBoat = false;
    this.grounded = false;
    this.bob = 0;
    this.health = 100; this.hunger = 78; this.thirst = 72; this.stamina = 100;
    this.sanity = 82; this.temperature = 37.0; this.oxygen = 100; this.maxOxygen = 100;
    this.inv = { wood: 0, plastic: 0, metal: 0, cloth: 0, fiber: 0, electronics: 0, alloy: 0, water: 1, food: 0, crop: 0, fishRaw: 0, bandage: 0, repairKit: 0, fuel: 0, flare: 0, pearl: 0, depthCharge: 0 };
    // 永久不壞的基本釣竿與小刀：開局即持有，小刀可用於近戰反擊鯊魚
    this.tools = { rod: 1, knife: 1 };
    this.equip = 'rod';
    this.flashlight = false;
    this.stats = { distance: 0, fishCaught: 0, days: 1 };
    this.hurtFlash = 0;
    this.dead = false;
    this.deathCause = '';
    this.stepTimer = 0;
    this.wetness = 0;
    this.walkPhase = 0;
    this.baseWeight = 120;
    this.lastGroundY = 1;
  }

  get capacity() {
    if (OS.Cheats && (OS.Cheats.lockRes() || OS.Cheats.on('cheatCreative'))) return 1e9;
    const cat = this.game && this.game.catStats ? this.game.catStats() : null;
    return this.baseWeight + this.game.raft.count('storage') * 45 + (cat ? cat.capacity : 0);
  }
  get maxHealth() {
    const cat = this.game && this.game.catStats ? this.game.catStats() : null;
    return 100 + (cat ? cat.maxHealth : 0);
  }
  get carryWeight() {
    let w = 0;
    for (const k in this.inv) w += (this.inv[k] || 0) * (ITEM_WEIGHT[k] || 0.5);
    return w;
  }
  hasTool(id) { return (this.tools[id] || 0) > 0; }

  lookDir() {
    const cp = Math.cos(this.pitch);
    return M.v3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }
  eye() { return M.v3(this.pos.x, this.pos.y + this.height, this.pos.z); }

  addResources(res) {
    if (OS.Cheats && OS.Cheats.lockRes()) {
      for (const k in res) this.inv[k] = OS.Cheats.resValue();
      return [];
    }
    const out = [];
    let total = this.carryWeight;
    for (const k in res) {
      const amt = res[k];
      const w = (ITEM_WEIGHT[k] || 0.5) * amt;
      if (total + w > this.capacity) {
        out.push(ITEM_NAME[k] || k);
        continue;
      }
      total += w;
      this.inv[k] = (this.inv[k] || 0) + amt;
      this.game.toast('+' + amt + ' ' + (ITEM_NAME[k] || k), 'good');
    }
    if (out.length) this.game.toast('背包已滿，丟棄了：' + out.join('、'), 'bad');
    return out;
  }
  consume(k, n) {
    if (OS.Cheats && (OS.Cheats.on('cheatCreative') || OS.Cheats.on('cheatFreeBuild') || OS.Cheats.lockRes())) return true;
    if ((this.inv[k] || 0) < n) return false;
    this.inv[k] -= n;
    return true;
  }
  heal(n) { this.health = Math.min(this.maxHealth, this.health + n); }
  hurt(n, cause) {
    if (this.dead || (OS.Cheats && (OS.Cheats.on('cheatCreative') || OS.Cheats.on('cheatSpectator')))) return;
    // 世界難度：傷害倍率由 game.difficulty 提供（極限難度一擊致命）
    const amount = n * ((this.game && this.game.difficulty) ? this.game.difficulty.dmg : 1);
    this.health -= amount;
    this.hurtFlash = Math.min(1, this.hurtFlash + amount / 28);
    this.game.shake(Math.min(1, amount / 22), 0.35);
    if (cause) this.game.toast(cause + ' -' + Math.round(amount), 'bad');
    if (this.health <= 0) this.die(cause || '傷重不治');
  }
  die(cause) {
    if (this.dead) return;
    this.dead = true;
    this.deathCause = cause;
    this.game.onPlayerDeath(cause);
  }

  update(dt, game) {
    if (this.dead) return;
    const inp = OS.Input;
    const raft = game.raft;
    const cheats = OS.Cheats;
    const noClip = !!(cheats && (cheats.on('cheatNoClip') || cheats.on('cheatSpectator')));
    const spectator = !!(cheats && cheats.on('cheatSpectator'));

    // 視角
    if (inp.locked || inp.touch.enabled) {
      const sens = 0.0022;
      this.yaw -= inp.mouse.dx * sens;
      this.pitch = M.clamp(this.pitch - inp.mouse.dy * sens, -1.45, 1.45);
      this.yaw = M.wrapAngle(this.yaw);
    }

    // 水中判定
    const waveY = OS.Waves.height(this.pos.x, this.pos.z);
    const eyeY = this.pos.y + this.height;
    const wasUW = !!this.underwater;
    const wasInWater = !!this.inWater;
    this.inWater = this.pos.y < waveY - 0.05;
    this.underwater = eyeY < waveY - 0.1;
    this.depth = Math.max(0, waveY - eyeY);
    if (!wasInWater && this.inWater && this.mode === 'walk' && !this.onBoat) {
      OS.Audio.splash(0.35);
      if (game.particles) game.particles.splash(this.pos.x, waveY, this.pos.z, 8, [0.85,0.93,1.0], 0.8);
    }
    if (wasUW !== this.underwater && this.mode === 'walk') {
      if (this.underwater) OS.Audio.splash(0.18);
      else OS.Audio.splash(0.12);
    }

    // 支撐高度（木筏 + 海上庇護所平台 / 木橋 + 島嶼 + 豪華郵輪）
    const CELL = OS.CELL || 2;
    const calcSupport = () => {
      let spt = -Infinity;
      const rH = raft.surfaceAt(this.pos.x, this.pos.z, this.pos.y);
      if (rH > -Infinity) spt = Math.max(spt, rH);
      let shH = -Infinity;
      for (const s of game.shelters || []) {
        const h = s.surfaceAt(this.pos.x, this.pos.z);
        if (h > -Infinity) shH = Math.max(shH, h);
      }
      if (shH > -Infinity) spt = Math.max(spt, shH);
      let bH = -Infinity;
      if (game.boat && game.boat.isCruise()) {
        const bh = game.boat.surfaceAt(this.pos.x, this.pos.z, this.pos.y);
        if (bh > -Infinity) bH = Math.max(bH, bh);
      }
      if (bH > -Infinity) spt = Math.max(spt, bH);
      this.onSeaBuild = false;
      for (const b of (game.groundBuilds || [])) {
        const def = OS.GROUND_MODULES && OS.GROUND_MODULES[b.type];
        if (!def || !def.walkable) continue;
        const half = b.type === 'seaPlatform' ? CELL * 1.35
          : (b.type === 'landfill' ? CELL * 2 : (b.type === 'landHouse' ? CELL * 2.4 : b.type === 'islandVilla' ? CELL * 2.6 : b.type === 'islandGarage' ? CELL * 1.9 : b.type === 'islandDock' ? CELL * 1.8 : b.type === 'islandOutpost' ? CELL * 2.1 : b.type === 'islandHouse' ? CELL * 1.9 : b.type === 'islandShop' ? CELL * 2.2 : CELL * 0.75));
        if (Math.abs(this.pos.x - b.x) <= half && Math.abs(this.pos.z - b.z) <= half) {
          spt = Math.max(spt, b.y + 0.06);
          this.onSeaBuild = true;
        }
      }
      const iH = OS.World.heightAt(this.pos.x, this.pos.z);
      let walkableIh = -Infinity;
      if (iH > -0.5) walkableIh = iH;
      else if (iH > -2.0) walkableIh = -0.45; // 島嶼邊緣緩衝，避免穿透
      if (walkableIh > -Infinity) spt = Math.max(spt, walkableIh);
      this.onBoat = bH > -Infinity && Math.abs(this.pos.y - bH) < 1.5;
      this.onRaft = rH > -Infinity && Math.abs(this.pos.y - rH) < 1.2 && !(this.onBoat && bH >= rH - 0.05);
      this.onShelter = shH > -Infinity && Math.abs(this.pos.y - shH) < 1.5;
      const onPlat = spt > -Infinity && Math.abs(this.pos.y - spt) < 0.4;
      if (onPlat) { this.inWater = false; this.underwater = false; this.depth = 0; }
      return { support: spt, raftH: rH, shelterH: shH, boatH: bH, islH: walkableIh };
    };
    let _sup = calcSupport();

    // 帆 / 馬達位移帶動站在甲板或庇護所上的人
    let movedByVehicle = false;
    if (this.onBoat && game.boat) {
      this.pos.x += game.boat.delta.x;
      this.pos.z += game.boat.delta.z;
      movedByVehicle = game.boat.delta.x !== 0 || game.boat.delta.z !== 0;
    } else if (this.onRaft || this.onShelter) {
      this.pos.x += raft.delta.x;
      this.pos.z += raft.delta.z;
      movedByVehicle = raft.delta.x !== 0 || raft.delta.z !== 0;
    }
    // 位置被載具帶動後，支撐面可能改變（例如被推到甲板邊緣/破洞），需重算避免跳針與穿模
    if (movedByVehicle) _sup = calcSupport();
    let support = _sup.support;
    const raftH = _sup.raftH;
    const shelterH = _sup.shelterH;
    const boatH = _sup.boatH;
    let islH = _sup.islH;

    // 移動輸入
    let mf = 0, ms = 0;
    if (inp.down('KeyW')) mf += 1;
    if (inp.down('KeyS')) mf -= 1;
    if (inp.down('KeyD')) ms += 1;
    if (inp.down('KeyA')) ms -= 1;
    const sprint = inp.down('ShiftLeft') || inp.down('ShiftRight');
    const len = Math.hypot(mf, ms) || 1;
    mf /= len; ms /= len;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wishX = (-sin * mf + cos * ms);
    const wishZ = (-cos * mf - sin * ms);

    if (this.mode === 'drive' && game.boat) {
      game.boat.driveUpdate(dt, this, game);
      if (game.boat.isCruise()) {
        const hl = game.boat.helmLocal();
        const helm = game.boat.worldAt(hl.x, hl.z);
        this.pos.x = helm.x;
        this.pos.y = game.boat.pos.y + hl.y + 0.7;
        this.pos.z = helm.z;
      } else {
        this.pos.x = game.boat.pos.x;
        this.pos.y = game.boat.pos.y + 0.5;
        this.pos.z = game.boat.pos.z;
      }
      this.onRaft = false;
      this.onShelter = false;
      this.onBoat = false;
      this.inWater = false;
      this.grounded = false;
      this.underwater = false;
    } else if (this.mode === 'car' && game.driveCar) {
      // 坐在車裡：位置跟著車走，視角仍可自由轉動看風景
      game.driveCarUpdate(dt, this);
      const car = game.driveCar;
      this.pos.x = car.x;
      this.pos.y = car.y + 0.85;
      this.pos.z = car.z;
      this.onRaft = false;
      this.onShelter = false;
      this.onBoat = false;
      this.inWater = false;
      this.grounded = false;
      this.underwater = false;
    } else if (this.mode === 'plane' && game.plane) {
      game.planeUpdate(dt, this);
      const pl = game.plane;
      this.pos.x = pl.x;
      this.pos.y = pl.y + 0.9;
      this.pos.z = pl.z;
      this.onRaft = false;
      this.onShelter = false;
      this.onBoat = false;
      this.inWater = false;
      this.grounded = !!pl.grounded;
      this.underwater = false;
    } else if (this.mode === 'sub' && game.submarine) {
      game.subUpdate(dt, this);
      const s = game.submarine;
      this.pos.x = s.x; this.pos.y = s.y + 0.4; this.pos.z = s.z;
      this.onRaft = false; this.onShelter = false; this.onBoat = false;
      this.grounded = false;
    } else if (this.mode === 'ship') {
      // 掌舵：駕駛整座木筏 / 船
      const helm = raft.moduleAt('helm');
      if (!helm) {
        this.mode = 'walk';
        raft.helm = false;
        raft.throttle = 0;
        document.body.classList.remove('ship-mode');
      } else {
        raft.helm = true;
        const fwd = inp.down('KeyW') ? 1 : (inp.down('KeyS') ? -1 : 0);
        raft.throttle = M.lerp(raft.throttle, fwd, 1 - Math.exp(-dt * 2.4));
        let turn = 0;
        if (inp.down('KeyA')) turn += 1;
        if (inp.down('KeyD')) turn -= 1;
        if (turn !== 0) {
          const authority = 0.35 + Math.abs(raft.throttle) * 0.72;
          raft.heading = M.wrapAngle(raft.heading + turn * dt * authority * (raft.throttle < -0.05 ? -1 : 1));
        }
        const hp = raft.worldPos(helm.gx, helm.gz);
        this.pos.x = hp.x;
        this.pos.z = hp.z;
        this.pos.y = raft.surfaceAt(hp.x, hp.z);
        this.vel.y = 0;
        this.onRaft = true;
        this.onShelter = false;
        this.onBoat = false;
        this.inWater = false;
        this.underwater = false;
        this.grounded = true;
        this.stamina = Math.min(100, this.stamina + dt * 6);
      }
    } else if (spectator) {
      // 旁觀者：完全自由飛行，不受重力、水面或碰撞限制
      const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      let mf = 0, ms = 0;
      if (inp.down('KeyW')) mf += 1;
      if (inp.down('KeyS')) mf -= 1;
      if (inp.down('KeyD')) ms += 1;
      if (inp.down('KeyA')) ms -= 1;
      const len = Math.hypot(mf, ms) || 1;
      const sp = inp.down('ShiftLeft') ? 22 : 11;
      this.pos.x += (-sin * mf + cos * ms) / len * sp * dt;
      this.pos.z += (-cos * mf - sin * ms) / len * sp * dt;
      if (inp.down('Space')) this.pos.y += sp * dt;
      if (inp.down('KeyC')) this.pos.y -= sp * dt;
      this.vel.x = this.vel.y = this.vel.z = 0;
      this.grounded = false; this.onRaft = false; this.onShelter = false; this.onBoat = false;
      this.inWater = false; this.underwater = false; this.depth = 0;
    } else {
      // 平台／甲板稍微晃動時仍視為站穩，避免一幀高於支撐面就誤判成空中或落水
      const onGround = support > -Infinity && (this.pos.y <= support + 0.45 || (this.onRaft && this.pos.y <= support + 0.8) || (this.onShelter && this.pos.y <= support + 0.8) || (this.onBoat && this.pos.y <= support + 0.8));
      this.grounded = onGround;
      if (onGround) {
        // 碰撞：牆體阻擋
        const nx = this.pos.x + wishX * 0.55, nz = this.pos.z + wishZ * 0.55;
        const cell = raft.cellAtWorld(nx, nz);
        const blockedByWall = !noClip && (
          (cell && cell.wall && this.pos.y < raft.y + 2.2 && raft.contains(this.pos.x, this.pos.z)) ||
          raft.interiorBlocked(this.pos.x, this.pos.z, this.pos.y, nx, nz, 0.28) ||
          (this.onBoat && game.boat && game.boat.isCruise() && game.boat.interiorBlocked(this.pos.x, this.pos.z, this.pos.y, nx, nz, 0.28)) ||
          (OS.World && OS.World.collidesCity && OS.World.collidesCity(nx, nz, 0.32)) ||
          (OS.game && OS.game.collidesTraffic && OS.game.collidesTraffic(nx, nz, 0.45))
        );
        if (!blockedByWall) {
          const sp = (sprint && this.stamina > 2 ? 4.6 : 2.9) * (this.inv.crop + this.inv.food > 0 ? 1 : 0.94);
          this.pos.x += wishX * sp * dt;
          this.pos.z += wishZ * sp * dt;
          const _sg = calcSupport(); support = _sg.support; islH = _sg.islH;
        }
        if (sprint && (Math.abs(wishX) + Math.abs(wishZ)) > 0.2 && this.stamina > 0) this.stamina -= 11 * dt;
        this.vel.y = -2;
        if (inp.hit('Space')) { this.vel.y = 4.6; this.pos.y += 0.05; }
        this.pos.y = Math.max(this.pos.y + this.vel.y * dt, support);
        if (this.pos.y > support && this.pos.y <= support + 0.45 && this.vel.y <= 0) this.pos.y = support;
        this.stepTimer += dt * (sprint ? 9 : 5.5);
        this.walkPhase += dt * (sprint ? 10 : 6);
      } else if (this.inWater || this.pos.y < waveY + 0.25) {
        // 游泳 / 水下移動：增加阻力與浮力感
        const cat = game.catStats ? game.catStats() : null;
        const uw = !!this.underwater;
        const sp = ((sprint ? 4.2 : 2.7) * (1 + (cat ? cat.swimSpeed : 0))) * (uw ? 0.82 : 1.0);
        this.pos.x += wishX * sp * dt;
        this.pos.z += wishZ * sp * dt;
        const dive = inp.down('KeyC');
        const up = inp.down('Space');
        if (up) this.vel.y += (uw ? 6.2 : 7.5) * dt;
        else if (dive) this.vel.y -= (uw ? 6.8 : 7.5) * dt;
        else {
          const surfaceTarget = waveY - 0.55;
          const buoy = uw ? 1.2 : 3.4;
          this.vel.y += (surfaceTarget - this.pos.y) * buoy * dt;
        }
        const maxRise = uw ? 2.8 : 3.6;
        const maxFall = uw ? -3.2 : -4.2;
        this.vel.y = M.clamp(this.vel.y, maxFall, maxRise);
        this.vel.y *= 1 - dt * (uw ? 2.8 : 2.3);
        this.pos.y += this.vel.y * dt;
        if (sprint) this.stamina -= (uw ? 5.5 : 4) * dt;
        this.wetness = Math.min(1, this.wetness + dt * 0.35);
      } else {
        // 空中
        this.vel.y -= 19 * dt;
        this.pos.x += wishX * 2.4 * dt;
        this.pos.z += wishZ * 2.4 * dt;
        this.pos.y += this.vel.y * dt;
        // 甲板／平台快速起伏時，避免一幀判定成空中造成跳針
        if (support > -Infinity && this.vel.y <= 0 && this.pos.y <= support + 0.12 && this.pos.y >= support - 1.0) {
          this.pos.y = support;
          this.vel.y = 0;
          this.grounded = true;
        }
      }
      // 站到島上；穿透與旁觀者可無視地形與平台碰撞
      if (!noClip) {
        const _sup2 = calcSupport();
        islH = _sup2.islH; support = _sup2.support;
        if (islH > -Infinity && this.pos.y < islH) { this.pos.y = islH; this.vel.y = 0; }
        if (support > -Infinity && this.pos.y < support) { this.pos.y = support; this.vel.y = 0; }
        // 安全夾：避免玩家穿過實體甲板卡在木筏/郵輪與水面之間
        const baseDeck = raft.surfaceAt(this.pos.x, this.pos.z);
        if (baseDeck > -Infinity && this.pos.y < baseDeck - 0.08 && this.pos.y > baseDeck - 4.0) {
          this.pos.y = baseDeck; this.vel.y = Math.max(0, this.vel.y);
        }
        if (game.boat && game.boat.isCruise()) {
          const bLocal = game.boat.localAt(this.pos.x, this.pos.z);
          const nearBoat = Math.abs(bLocal.x) < 8.5 && Math.abs(bLocal.z) < 11;
          if (nearBoat) {
            const bDeck = game.boat.surfaceAt(this.pos.x, this.pos.z, this.pos.y);
            const bBase = bDeck > -Infinity ? bDeck : game.boat.pos.y + 0.18;
            if (this.pos.y < bBase - 0.08 && this.pos.y > bBase - 6.0) {
              this.pos.y = bBase; this.vel.y = Math.max(0, this.vel.y);
            }
          }
        }
      }
      if (this.pos.y < -80 && !spectator) { this.die('沉入深海'); return; }
    }

    // 氧氣
    const cat = game.catStats ? game.catStats() : null;
    if (this.underwater && this.mode !== 'sub') {
      const maxO = (this.hasTool('diveGear') ? 170 : 100) + (cat ? cat.maxOxygen : 0);
      this.maxOxygen = maxO;
      const press = Math.max(1, 1 + this.depth / 30);
      this.oxygen = Math.max(0, this.oxygen - dt * 5.2 * press * (1 - (cat ? cat.oxygenDrain : 0)));
      if (this.oxygen <= 0) this.hurt(dt * 14, '缺氧');
      else if (this.oxygen < this.maxOxygen * 0.25 && Math.random() < dt * 0.15) game.toast('氧氣不足，快上浮！', 'bad');
    } else {
      this.oxygen = Math.min(this.maxOxygen, this.oxygen + dt * 26);
    }
    if (this.depth > 30 && this.mode !== 'sub') {
      this.hurt(dt * (this.depth - 30) * 0.10 / 10, '水壓擠壓');
      if (Math.random() < dt * 0.4) game.toast('水壓正在擠壓你的耳膜……', 'bad');
      if (Math.random() < dt * 0.25 && game.shake) game.shake(0.12, 0.12);
    }

    // 生存數值
    const w = OS.Weather;
    const heat = Math.max(0, w.temperature - 33) * 0.012;
    this.thirst = Math.max(0, this.thirst - dt * (0.030 + heat) * (sprint ? 1.35 : 1));
    this.hunger = Math.max(0, this.hunger - dt * 0.020);
    this.temperature = M.lerp(this.temperature, 37.0, dt * 0.05);
    if (this.wetness > 0.3) {
      const cold = (16 - w.temperature) * 0.004 + (w.night > 0.5 ? 0.05 : 0);
      if (w.temperature < 30) this.temperature -= dt * (0.02 + cold) * this.wetness;
    }
    if (w.temperature > 36) this.temperature += dt * 0.02 * this.wetness;
    this.temperature = M.clamp(this.temperature, 30, 41);
    this.wetness = Math.max(0, this.wetness - dt * (w.temperature > 30 ? 0.035 : 0.012));

    // 精神值
    const shelter = Math.min(1, raft.shelter + (this.onShelter ? 0.55 : 0));
    const lamp = raft.count('lamp') > 0 && raft.stores.power > 0.5;
    let sanityRate = 0.004 + shelter * 0.006 + (cat ? cat.sanityRegen + cat.comfort * 0.004 : 0);
    if (w.night > 0.4) sanityRate -= 0.020 * w.night;
    if (lamp && w.night > 0.4) sanityRate += 0.030;
    if (this.underwater) sanityRate -= 0.02;
    if (this.thirst < 15 || this.hunger < 15) sanityRate -= 0.012;
    this.sanity = M.clamp(this.sanity + sanityRate * dt, 0, 100);

    // 體力
    if ((!sprint || this.mode === 'drive') && this.mode !== 'ship' && this.mode !== 'car') this.stamina = Math.min(100, this.stamina + dt * (this.hunger > 10 && this.thirst > 10 ? 9 : 2.5));
    this.stamina = M.clamp(this.stamina, 0, 100);

    // 生命
    if (this.thirst <= 0) this.hurt(dt * 1.1, '脫水');
    if (this.hunger <= 0) this.hurt(dt * 0.5, '飢餓');
    if (this.temperature < 35) this.hurt(dt * (35 - this.temperature) * 0.28, '失溫');
    if (this.health > 25 && this.hunger > 30 && this.thirst > 30) this.health = Math.min(this.maxHealth, this.health + dt * 0.06);
    if (cheats && cheats.on('cheatCreative')) {
      this.thirst = 100; this.hunger = 100; this.stamina = 100;
      this.oxygen = this.maxOxygen; this.temperature = 37;
      this.health = this.maxHealth; this.sanity = Math.max(this.sanity, 80);
    }
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.6);

    // 相機
    if (this.mode === 'drive' && game.boat) {
      const b = game.boat;
      const d = this.lookDir();
      const sc = b.scale ? b.scale() : 1;
      const dist = b.isCruise() ? Math.max(12, 8 * sc) : 7.0;
      const camH = b.isCruise() ? Math.max(5.5, 3.2 * sc) : 2.6;
      this.camPos.x = this.pos.x - d.x * dist;
      this.camPos.y = this.pos.y + camH - d.y * dist * 0.35;
      this.camPos.z = this.pos.z - d.z * dist;
      const minCamY = OS.Waves.height(this.camPos.x, this.camPos.z) + 1.2;
      if (this.camPos.y < minCamY) this.camPos.y = minCamY;
      game.shakeApply(this.camPos, dt);
      return;
    }
    if (this.mode === 'car' && game.driveCar) {
      // 車用較近的第三人稱視角，集中在車身而不是頭頂
      const d = this.lookDir();
      this.camPos.x = this.pos.x - d.x * 6.2;
      this.camPos.y = this.pos.y + 1.7 - d.y * 6.2;
      this.camPos.z = this.pos.z - d.z * 6.2;
      game.shakeApply(this.camPos, dt);
      return;
    }
    if (this.mode === 'sub' && game.submarine) {
      const d = this.lookDir();
      this.camPos.x = this.pos.x - d.x * 8.5;
      this.camPos.y = this.pos.y + 2.2 - d.y * 8.5 * 0.3;
      this.camPos.z = this.pos.z - d.z * 8.5;
      game.shakeApply(this.camPos, dt);
      return;
    }
    const uw = !!this.underwater;
    const t = (game && game.time) || 0;
    const bobAmt = this.grounded ? Math.sin(this.walkPhase) * 0.045 : (uw ? Math.sin(t * 1.6) * 0.018 : 0);
    const bobAmt2 = this.grounded ? Math.cos(this.walkPhase * 2) * 0.022 : (uw ? Math.cos(t * 1.1) * 0.012 : 0);
    this.camPos.x = this.pos.x - Math.cos(this.yaw) * bobAmt2 + (uw ? Math.sin(t * 0.7) * 0.01 : 0);
    this.camPos.y = this.pos.y + this.height + bobAmt + (uw ? -0.08 + Math.sin(t * 0.9) * 0.012 : 0);
    this.camPos.z = this.pos.z + Math.sin(this.yaw) * bobAmt2 + (uw ? Math.cos(t * 0.6) * 0.01 : 0);
    game.shakeApply(this.camPos, dt);
  }

  nearWaterSurface() {
    const wy = OS.Waves.height(this.pos.x, this.pos.z);
    return Math.abs(this.pos.y - wy) < 0.8;
  }

  drink() {
    if (!this.consume('water', 1)) { this.game.toast('沒有飲用水。用蒸餾器或收集器取得。', 'bad'); return false; }
    this.thirst = Math.min(100, this.thirst + 34);
    this.temperature = Math.max(this.temperature, 36.4);
    this.game.toast('喝了水，水分 +34。', 'good');
    OS.Audio.pickup();
    return true;
  }
  eat(kind) {
    const food = { crop: [this.inv.crop, 16, 0, '作物'], food: [this.inv.food, 42, 3, '熟食'], fishRaw: [this.inv.fishRaw, 14, -6, '生魚'] }[kind];
    if (!food || food[0] <= 0) { this.game.toast('沒有可吃的東西。', 'bad'); return false; }
    this.consume(kind, 1);
    this.hunger = Math.min(100, this.hunger + food[1]);
    this.health = Math.max(1, this.health + food[2]);
    this.sanity = Math.min(100, this.sanity + (kind === 'food' ? 4 : 1));
    this.game.toast('吃了' + food[3] + '，飽食度 +' + food[1] + (food[2] < 0 ? '，衛生不良 -' + (-food[2]) : ''), food[2] < 0 ? 'bad' : 'good');
    OS.Audio.pickup();
    return true;
  }
  useBandage() {
    if (!this.consume('bandage', 1)) return false;
    this.heal(25);
    this.game.toast('包紮傷口，生命 +25。', 'good');
    OS.Audio.pickup();
    return true;
  }
};
})(window.OS);
