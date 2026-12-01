/* ============================================================================
   Ocean Survival: Deep Horizon  —  catalog.js
   海上市場商城：2,000+ 件商品 / 稀有度 / 每日特價 / 永久加成 / 餌料消耗
   ========================================================================== */
'use strict';
(function (OS) {
const C = OS.Catalog = {};

/* --------------------------------------------------------------- 稀有度 */
C.RARITY = {
  common:    { id: 'common',    name: '普通', mul: 1.0,  order: 0, color: '#9fb3c8' },
  uncommon:  { id: 'uncommon',  name: '優良', mul: 2.4,  order: 1, color: '#63d68a' },
  rare:      { id: 'rare',      name: '稀有', mul: 6.0,  order: 2, color: '#5db6ff' },
  epic:      { id: 'epic',      name: '史詩', mul: 15.0, order: 3, color: '#b98bff' },
  legendary: { id: 'legendary', name: '傳說', mul: 38.0, order: 4, color: '#ffc857' },
  mythic:    { id: 'mythic',    name: '神話', mul: 95.0, order: 5, color: '#ff6fae' }
};
const ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

/* 效果顯示與上限 */
C.CAPS = {
  rodRare: 0.40, rodBite: 0.38, rodTension: 0.32, rodReach: 24, rodSlack: 3.5,
  sellBonus: 0.85, fishValue: 0.90, luck: 0.65, coinTrickle: 8,
  capacity: 160, maxHealth: 80, maxOxygen: 90, oxygenDrain: 0.45, swimSpeed: 0.50,
  defense: 0.60, raftSpeed: 0.35, raftBuoy: 0.30, sanityRegen: 0.020, comfort: 1.20
};
const LABEL = {
  rodRare: '稀有魚機率', rodBite: '咬鉤速度', rodTension: '搏鬥張力', rodReach: '拋投距離', rodSlack: '鬆線容錯',
  sellBonus: '販售加成', fishValue: '漁獲價值', luck: '幸運', coinTrickle: '被動收入',
  capacity: '載重上限', maxHealth: '生命上限', maxOxygen: '氧氣上限', oxygenDrain: '耗氧減免',
  swimSpeed: '游泳速度', defense: '防鯊能力', raftSpeed: '航速', raftBuoy: '浮力', sanityRegen: '精神恢復', comfort: '舒適度',
  prestige: '收藏聲望', baitBite: '誘魚速度', baitRare: '稀有魚誘引', baitTension: '搏鬥穩定', baitSlack: '鬆線容錯',
  heal: '立即治療', thirst: '立即解渴', hunger: '立即飽食', stamina: '立即恢復體力', sanity: '立即恢復精神', oxygen: '立即補充氧氣'
};
const PCT = {
  rodRare: 1, rodBite: 1, rodTension: 1, sellBonus: 1, fishValue: 1, luck: 1,
  oxygenDrain: 1, swimSpeed: 1, defense: 1, raftSpeed: 1, raftBuoy: 1,
  baitBite: 1, baitRare: 1, baitTension: 1, baitSlack: 1
};

C.fmtEffect = function (key, value) {
  const label = LABEL[key] || key;
  if (key === 'prestige') return label + ' +' + Math.round(value);
  if (key === 'coinTrickle') return label + ' +' + value.toFixed(2) + ' 金/分';
  if (key === 'sanityRegen') return label + ' +' + (value * 100).toFixed(2) + ' /秒';
  if (key === 'comfort') return label + ' +' + (value * 100).toFixed(0);
  if (key === 'capacity') return label + ' +' + Math.round(value) + ' kg';
  if (PCT[key]) return label + ' +' + (value * 100).toFixed(1) + '%';
  return label + ' +' + (Math.round(value * 10) / 10);
};

/* ------------------------------------------------------------ 等級樣板 */
const G5 = [
  { suffix: '粗製', rarity: 'common' },
  { suffix: '精製', rarity: 'uncommon' },
  { suffix: '上選', rarity: 'rare' },
  { suffix: '特級', rarity: 'epic' },
  { suffix: '傳奇', rarity: 'legendary' }
];
const G4 = [
  { suffix: '精製', rarity: 'uncommon' },
  { suffix: '上選', rarity: 'rare' },
  { suffix: '特級', rarity: 'epic' },
  { suffix: '傳奇', rarity: 'legendary' }
];
const G6 = G5.concat([{ suffix: '神話', rarity: 'mythic' }]);
const G8 = [
  { suffix: '初階', rarity: 'common' },
  { suffix: '標準', rarity: 'common' },
  { suffix: '精良', rarity: 'uncommon' },
  { suffix: '稀有', rarity: 'rare' },
  { suffix: '史詩', rarity: 'epic' },
  { suffix: '傳說', rarity: 'legendary' },
  { suffix: '神話', rarity: 'mythic' },
  { suffix: '永恆', rarity: 'mythic' }
];

/* ------------------------------------------------------------- 分類定義 */
C.CATS = [
  {
    id: 'bait', name: '釣餌', icon: '🪱', price: 26, consumable: true,
    desc: '出海時消耗一份，提升下一竿的誘魚效果。',
    series: [
      { name: '磷光蝦餌', key: 'baitBite', base: 0.05, step: 0.035, uses: 7 },
      { name: '深海魷魚餌', key: 'baitRare', base: 0.02, step: 0.018, uses: 6 },
      { name: '血水誘餌', key: 'baitTension', base: 0.05, step: 0.040, uses: 6 },
      { name: '彈性蠶絲餌', key: 'baitSlack', base: 0.30, step: 0.220, uses: 8 },
      { name: '發光橈足餌', key: 'baitBite', base: 0.06, step: 0.038, uses: 7 },
      { name: '鯖魚切塊餌', key: 'baitRare', base: 0.025, step: 0.020, uses: 6 },
      { name: '發酵蟹膏餌', key: 'baitTension', base: 0.055, step: 0.042, uses: 6 },
      { name: '蜘蛛絲擬餌', key: 'baitSlack', base: 0.34, step: 0.240, uses: 9 },
      { name: '聲納震動餌', key: 'baitBite', base: 0.07, step: 0.042, uses: 8 },
      { name: '鯨脂香餌', key: 'baitRare', base: 0.03, step: 0.022, uses: 7 },
      { name: '電流刺激餌', key: 'baitTension', base: 0.06, step: 0.045, uses: 7 },
      { name: '深淵蠕蟲餌', key: 'baitSlack', base: 0.38, step: 0.260, uses: 10 }
    ]
  },
  {
    id: 'supply', name: '補給', icon: '📦', price: 36, instant: true,
    desc: '購買後立即使用，補充生存數值。',
    series: [
      { name: '椰子水', key: 'thirst', base: 18, step: 5 },
      { name: '淡化海水', key: 'thirst', base: 22, step: 6 },
      { name: '機能飲料', key: 'stamina', base: 15, step: 5 },
      { name: '鹽醃魚乾', key: 'hunger', base: 20, step: 6 },
      { name: '熱帶水果罐', key: 'hunger', base: 16, step: 5 },
      { name: '能量棒', key: 'stamina', base: 18, step: 6 },
      { name: '鎮定茶', key: 'sanity', base: 12, step: 4 },
      { name: '家鄉味道', key: 'sanity', base: 15, step: 5 },
      { name: '急救口糧', key: 'heal', base: 10, step: 4 },
      { name: '維生素錠', key: 'heal', base: 8, step: 4 },
      { name: '冰鎮果汁', key: 'thirst', base: 26, step: 7 },
      { name: '船長特餐', key: 'hunger', base: 30, step: 8 }
    ]
  },
  {
    id: 'medical', name: '醫療', icon: '🩺', price: 52, instant: true,
    desc: '購買後立即使用。深海作業的保命用品。',
    series: [
      { name: '消毒繃帶', key: 'heal', base: 12, step: 5 },
      { name: '止血粉', key: 'heal', base: 16, step: 6 },
      { name: '止痛藥', key: 'heal', base: 10, step: 4 },
      { name: '抗生素', key: 'heal', base: 20, step: 7 },
      { name: '純氧罐', key: 'oxygen', base: 25, step: 9 },
      { name: '減壓膠囊', key: 'oxygen', base: 18, step: 8 },
      { name: '腎上腺素針', key: 'stamina', base: 25, step: 8 },
      { name: '神經穩定劑', key: 'sanity', base: 20, step: 7 }
    ]
  },
  {
    id: 'material', name: '材料', icon: '⚙️', price: 64, instant: true,
    desc: '購買後立即放進背包，換算成實際材料。',
    series: [
      { name: '漂流木捆', key: 'grant', grant: 'wood', grantQty: 5 },
      { name: '塑膠回收包', key: 'grant', grant: 'plastic', grantQty: 5 },
      { name: '金屬廢料箱', key: 'grant', grant: 'metal', grantQty: 3 },
      { name: '帆布捲', key: 'grant', grant: 'cloth', grantQty: 3 },
      { name: '纖維繩束', key: 'grant', grant: 'fiber', grantQty: 6 },
      { name: '電子零件盒', key: 'grant', grant: 'electronics', grantQty: 2 },
      { name: '合金錠禮盒', key: 'grant', grant: 'alloy', grantQty: 1 },
      { name: '珍珠貝盒', key: 'grant', grant: 'pearl', grantQty: 1 }
    ]
  },
  {
    id: 'rodmod', name: '釣竿改裝', icon: '🎣', price: 190, grades: G4,
    desc: '安裝在釣竿上的永久改裝，效果會持續累加。',
    series: [
      { name: '導環套件', key: 'rodReach', base: 0.7, step: 1.1 },
      { name: '碳纖維前節', key: 'rodBite', base: 0.010, step: 0.013 },
      { name: '防爆線組', key: 'rodTension', base: 0.010, step: 0.013 },
      { name: '精密捲線器', key: 'rodSlack', base: 0.18, step: 0.20 },
      { name: '聲納探頭', key: 'rodRare', base: 0.008, step: 0.011 },
      { name: '夜光竿尾', key: 'rodBite', base: 0.012, step: 0.014 },
      { name: '鈦合金導環', key: 'rodReach', base: 0.9, step: 1.3 },
      { name: '雙軸煞車', key: 'rodTension', base: 0.012, step: 0.015 },
      { name: '熱感魚訊器', key: 'rodRare', base: 0.010, step: 0.012 },
      { name: '深淵塗層', key: 'rodSlack', base: 0.22, step: 0.24 }
    ]
  },
  {
    id: 'shipmod', name: '船艦改裝', icon: '🚢', price: 280,
    desc: '永久強化木筏與船艦性能，會隨船艦等級一起成長。',
    series: [
      { name: '流線型船首', key: 'raftSpeed', base: 0.006, step: 0.005 },
      { name: '側舷浮筒', key: 'raftBuoy', base: 0.007, step: 0.005 },
      { name: '防鯊鋼板', key: 'defense', base: 0.010, step: 0.008 },
      { name: '擴充貨艙', key: 'capacity', base: 3.5, step: 3.0 },
      { name: '省油噴嘴', key: 'raftSpeed', base: 0.006, step: 0.005 },
      { name: '潛水氣瓶架', key: 'maxOxygen', base: 2.5, step: 2.5 },
      { name: '蛙鞋推進器', key: 'swimSpeed', base: 0.008, step: 0.007 },
      { name: '循環呼吸器', key: 'oxygenDrain', base: 0.008, step: 0.008 },
      { name: '甲板暖燈', key: 'sanityRegen', base: 0.0006, step: 0.0005 },
      { name: '漁獲冷鏈', key: 'fishValue', base: 0.008, step: 0.007 },
      { name: '拍賣無線電', key: 'sellBonus', base: 0.008, step: 0.007 },
      { name: '船貓', key: 'luck', base: 0.006, step: 0.006 }
    ]
  },
  {
    id: 'furniture', name: '家具', icon: '🛋️', price: 360, grades: G6,
    desc: '放在庇護所裡的永久家具，提升舒適度與各項被動能力。',
    series: [
      { name: '吊床', key: 'comfort', base: 0.020, step: 0.014 },
      { name: '藤椅', key: 'comfort', base: 0.018, step: 0.013 },
      { name: '書櫃', key: 'sanityRegen', base: 0.0006, step: 0.0005 },
      { name: '留聲機', key: 'sanityRegen', base: 0.0008, step: 0.0006 },
      { name: '酒櫃', key: 'sellBonus', base: 0.006, step: 0.005 },
      { name: '盆栽', key: 'maxHealth', base: 1.8, step: 1.6 },
      { name: '藥櫃', key: 'maxHealth', base: 2.2, step: 1.8 },
      { name: '健身器材', key: 'capacity', base: 3.0, step: 2.6 },
      { name: '工具箱', key: 'capacity', base: 2.6, step: 2.4 },
      { name: '地毯', key: 'comfort', base: 0.016, step: 0.012 },
      { name: '壁爐', key: 'sanityRegen', base: 0.0009, step: 0.0007 },
      { name: '觀景窗', key: 'maxOxygen', base: 2.0, step: 1.8 },
      { name: '水族箱', key: 'sanityRegen', base: 0.0010, step: 0.0008 },
      { name: '鋼琴', key: 'sanityRegen', base: 0.0012, step: 0.0009 },
      { name: '船長王座', key: 'comfort', base: 0.024, step: 0.016 }
    ]
  },
  {
    id: 'luxury', name: '奢華', icon: '💎', price: 760, grades: G8,
    desc: '純粹的奢華收藏。除了聲望，還會帶來實質的經濟與生存加成。',
    series: [
      { name: '黃金酒具', key: 'sellBonus', base: 0.008, step: 0.006 },
      { name: '珍珠吊燈', key: 'prestige', base: 6, step: 5 },
      { name: '絲綢壁掛', key: 'comfort', base: 0.020, step: 0.014 },
      { name: '象牙雕像', key: 'prestige', base: 8, step: 6 },
      { name: '古董航海鐘', key: 'coinTrickle', base: 0.012, step: 0.010 },
      { name: '鑽石頭冠', key: 'prestige', base: 12, step: 9 },
      { name: '香檳塔', key: 'sellBonus', base: 0.010, step: 0.008 },
      { name: '私人畫廊', key: 'prestige', base: 14, step: 10 },
      { name: '水晶吊燈', key: 'coinTrickle', base: 0.016, step: 0.012 },
      { name: '白金餐具', key: 'sellBonus', base: 0.012, step: 0.009 },
      { name: '皇家地毯', key: 'comfort', base: 0.024, step: 0.016 },
      { name: '星空天窗', key: 'sanityRegen', base: 0.0010, step: 0.0008 },
      { name: '名琴收藏', key: 'prestige', base: 16, step: 12 },
      { name: '海神噴泉', key: 'comfort', base: 0.028, step: 0.018 },
      { name: '王冠珠寶', key: 'prestige', base: 20, step: 15 }
    ]
  },
  {
    id: 'treasure', name: '珍藏', icon: '🏺', price: 1250, grades: G8,
    desc: '從沉船與深海帶回來的珍品。永久生效，並計入收藏聲望。',
    series: [
      { name: '黃金羅盤', key: 'luck', base: 0.008, step: 0.007 },
      { name: '海盜金幣', key: 'fishValue', base: 0.010, step: 0.008 },
      { name: '沉船瓷器', key: 'sellBonus', base: 0.010, step: 0.008 },
      { name: '龍涎香', key: 'luck', base: 0.010, step: 0.008 },
      { name: '藍鯨骨雕', key: 'prestige', base: 24, step: 18 },
      { name: '墜星石', key: 'rodRare', base: 0.008, step: 0.007 },
      { name: '深海黑珍珠', key: 'fishValue', base: 0.012, step: 0.009 },
      { name: '古代海圖', key: 'luck', base: 0.012, step: 0.009 },
      { name: '海神三叉戟', key: 'defense', base: 0.012, step: 0.010 },
      { name: '深淵之心', key: 'rodRare', base: 0.012, step: 0.010 }
    ]
  },
  {
    id: 'blueprint', name: '藍圖', icon: '📜', price: 820,
    desc: '古老的設計圖。購買後永久提升對應系統。',
    series: [
      { name: '改良導環圖', key: 'rodBite', base: 0.008, step: 0.010 },
      { name: '輕量竿身圖', key: 'rodTension', base: 0.008, step: 0.010 },
      { name: '船體流線圖', key: 'raftSpeed', base: 0.006, step: 0.006 },
      { name: '模組化貨艙圖', key: 'capacity', base: 3.0, step: 3.0 },
      { name: '防鯊結構圖', key: 'defense', base: 0.008, step: 0.008 },
      { name: '深水釣組圖', key: 'rodRare', base: 0.007, step: 0.009 },
      { name: '節能主機圖', key: 'raftBuoy', base: 0.006, step: 0.006 },
      { name: '舒適艙房圖', key: 'sanityRegen', base: 0.0008, step: 0.0007 },
      { name: '冷鏈系統圖', key: 'fishValue', base: 0.008, step: 0.008 },
      { name: '聲納陣列圖', key: 'luck', base: 0.008, step: 0.008 }
    ]
  }
];

/* --------------------------------------------------------------- 生成器 */
C.hash = function (str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

C.generate = function () {
  const items = [];
  const seen = {};
  let permanent = 0;
  for (const cat of C.CATS) {
    const grades = cat.grades || G5;
    cat.series.forEach((se, si) => {
      for (let gi = 0; gi < grades.length; gi++) {
        const gr = grades[gi];
        const id = cat.id + '_' + si + '_' + gi;
        let name = se.name + '·' + gr.suffix;
        if (seen[name]) { name += ' ' + (gi + 1); }
        seen[name] = 1;
        const rarity = C.RARITY[gr.rarity] || C.RARITY.common;
        const price = Math.max(4, Math.round(cat.price * rarity.mul * (0.50 + gi * 0.30)));
        const value = (se.base || 0) + (se.step || 0) * gi;
        const isInstant = !!cat.instant;
        const isConsumable = !!cat.consumable;
        let effectText;
        if (se.key === 'grant') {
          effectText = '立即獲得 ' + C.grantName(se.grant) +
            ' ×' + Math.round((se.grantQty || 1) * (1 + gi * 1.15));
        } else {
          effectText = C.fmtEffect(se.key, value);
        }
        const item = {
          id, name, cat: cat.id, catName: cat.name, icon: cat.icon,
          rarity: gr.rarity, rarityName: rarity.name, tier: gi + 1,
          price, value,
          desc: se.desc || cat.desc,
          effect: se.key === 'grant' ? null : { key: se.key, value },
          effectText,
          consumable: isConsumable,
          instant: isInstant,
          permanent: !isConsumable && !isInstant,
          uses: isConsumable ? Math.max(1, Math.round((se.uses || 5) * (1 + gi * 0.42))) : 0,
          grant: se.grant || null,
          grantQty: se.grant ? Math.max(1, Math.round((se.grantQty || 1) * (1 + gi * 1.15))) : 0
        };
        if (item.permanent) permanent++;
        items.push(item);
      }
    });
  }
  C.items = items;
  C.count = items.length;
  C.permanentCount = permanent;
  C.byId = {};
  for (const it of items) C.byId[it.id] = it;
  C.ids = items.map(it => it.id);
  return items;
};

/* ------------------------------------------------------------- 價格／特價 */
C.specialIds = function (game) {
  const day = (game && game.day) || 1;
  if (C._specialDay === day && C._specialCache) return C._specialCache;
  const arr = C.items.slice().sort((a, b) => {
    const ha = C.hash(a.id + '#' + day), hb = C.hash(b.id + '#' + day);
    return ha === hb ? (a.id < b.id ? -1 : 1) : ha - hb;
  });
  C._specialDay = day;
  C._specialCache = arr.slice(0, 3).map(it => it.id);
  return C._specialCache;
};

C.price = function (game, item) {
  if (!item) return 0;
  const day = (game && game.day) || 1;
  const fluct = 0.93 + ((C.hash(item.id) + day * 37) % 29) / 100;
  let p = item.price * fluct;
  if (C.specialIds(game).indexOf(item.id) >= 0) p *= 0.62;
  return Math.max(1, Math.round(p));
};

C.isSpecial = function (game, item) {
  return C.specialIds(game).indexOf(item.id) >= 0;
};

/* ----------------------------------------------------------- 永久加成統計 */
C.stats = function (game) {
  const out = { _owned: 0, _total: C.permanentCount, _pct: 0, _prestige: 0, _bait: 0 };
  for (const k in C.CAPS) out[k] = 0;
  const st = game && game.prog && game.prog.catalog;
  if (!st || !st.owned) return out;
  for (const id in st.owned) {
    if (!st.owned[id]) continue;
    const it = C.byId[id];
    if (!it || !it.permanent) continue;
    out._owned++;
    const e = it.effect;
    if (!e) continue;
    if (e.key === 'prestige') out._prestige += e.value;
    else if (e.key in C.CAPS) out[e.key] += e.value;
  }
  let prestige = out._prestige + out._owned * 2;
  for (const k in C.CAPS) {
    if (typeof out[k] === 'number') out[k] = Math.min(C.CAPS[k], out[k]);
  }
  out._prestige = Math.round(prestige);
  out._pct = C.permanentCount ? out._owned / C.permanentCount : 0;
  if (st.bait) for (const b in st.bait) out._bait += st.bait[b] || 0;
  return out;
};

C.activeBait = function (game) {
  const st = game && game.prog && game.prog.catalog;
  if (!st || !st.activeBait) return null;
  const item = C.byId[st.activeBait];
  if (!item) return null;
  return { item, uses: st.bait[st.activeBait] || 0 };
};

C.effectLabel = function (key) { return LABEL[key] || key; };
C.rarityOrder = function (id) { return (C.RARITY[id] || C.RARITY.common).order; };
C.maxRarity = function () { return ORDER[ORDER.length - 1]; };

// catalog.js 在 player.js 之前載入，這裡自帶一份材料名稱，避免生成時顯示英文 id
C.GRANT_NAME = {
  wood: '木材', plastic: '塑膠', metal: '金屬', cloth: '布料', fiber: '纖維',
  electronics: '電子零件', alloy: '稀有合金', pearl: '珍珠', fuel: '燃料',
  repairKit: '維修包', bandage: '繃帶', water: '飲用水', food: '熟食'
};
C.grantName = function (id) { return (OS.ITEM_NAME && OS.ITEM_NAME[id]) || C.GRANT_NAME[id] || id; };

C.generate();
(function expandV5() {
  const rar = C.RARITY;
  const RKEYS = ['common','uncommon','rare','epic','legendary','mythic'];
  const cats = [
    { id: 'weapon', name: '武器', icon: '⚔️', base: 220, desc: '戰鬥與防身武器，購買後永久收藏並提供加成。', kind: 'perm',
      names: ['碳鋼短刀','珊瑚刺劍','深海魚槍','潮汐戰斧','鯊牙長矛','暴風弩','船錨錘','漩渦雙刃','海蛇匕首','龍骨大刀','珍珠刺針','暗潮鐮刀','雷鳴魚叉','磷光標槍','沉船彎刀','黑曜石匕首','破浪戰戟','巨鯨骨槌','寒鐵長槍','火珊瑚劍','深淵爪刃','颶風飛刀','潮汐鏈錘','海神刺槍','雷暴戰弓','冰晶短劍','熔岩斬刀','星隕長戟','幽藍彎刃','白鯨骨刀'] },
    { id: 'armor', name: '裝備', icon: '🛡️', base: 260, desc: '防護與功能裝備，購買後永久生效。', kind: 'perm',
      names: ['潛水頭盔','防鯊背心','潮汐護腕','深海靴','珊瑚護肩','海風斗篷','救生腰帶','耐壓手套','浮力護甲','夜視護目鏡','防寒潛水衣','防水背包','海鹽護腿','龍鱗胸甲','珍珠護符','船長護手','暴風雨衣','暗潮面罩','磷光護膝','巨浪護胸','深潛氧氣罩','珊瑚盾牌','海神護腿','鯨皮外套','雷紋頭盔','冰霧護腕','熔岩防護靴','星光護肩','幽潮斗篷','白浪護甲'] },
    { id: 'effect', name: '效果', icon: '✨', base: 180, desc: '特殊效果物品，提供永久或消耗性增益。', kind: 'perm',
      names: ['幸運羅盤','潮汐護符','海風鈴','漁神雕像','穩流陀螺','深海燈籠','珊瑚符石','鯨歌貝殼','星光沙漏','海霧水晶','雷電瓶','冰霜結晶','熔火核心','暗流寶珠','晨曦羽毛','夜潮墨滴','珍珠粉末','龍涎香囊','海圖碎片','航海六分儀','風暴號角','潮汐懷錶','深淵之眼','珊瑚王冠','鯨骨圖騰','海神徽章','星辰指南','幽藍火焰','白浪羽翼','黎明號角'] },
    { id: 'relic', name: '遺物', icon: '🏺', base: 320, desc: '海底遺骸中發現的珍貴遺物，永久收藏。', kind: 'perm',
      names: ['鐵達尼號銅鈴','船長懷錶','沉船航海圖','古代羅盤','皇家銀匙','海軍望遠鏡','沉沒王冠','舊世界硬幣','黃銅 sextant','船醫藥箱','水手日記','象牙棋子','瓷器花瓶','青銅燭台','沉船指南針','艦長佩劍','海圖卷軸','古董提燈','寶石胸針','金邊望遠鏡'] },
    { id: 'foodkit', name: '高級補給', icon: '🥫', base: 90, desc: '購買後立即補充生存數值。', kind: 'instant',
      names: ['豪華海鮮飯','深海魚湯','椰奶燉飯','烤龍蝦餐','海藻能量餐','珍珠奶茶','珊瑚果汁','船長便當','熱帶水果盤','煙燻鮪魚餐','海鹽烤魚','潮汐湯包','補給口糧箱','維生素果凍','能量蛋白棒'] },
    { id: 'toolkit', name: '工具包', icon: '🧰', base: 150, desc: '實用工具，購買後放入背包或立即生效。', kind: 'instant',
      names: ['修繕工具箱','潛水補給包','釣魚線組','防水火柴盒','應急信號包','淨水濾芯','備用電池組','繩索工具包','航海維修組','照明燈組','急救補給包','烹飪工具組','採集工具包','防鯊噴霧','船體補丁包'] }
  ];
  const permEffs = [
    { key: 'rodRare', base: 0.006, step: 0.004, label: '稀有魚率' },
    { key: 'rodBite', base: 0.008, step: 0.005, label: '咬鉤率' },
    { key: 'rodTension', base: 0.008, step: 0.005, label: '張力容錯' },
    { key: 'rodSlack', base: 0.12, step: 0.08, label: '鬆線容錯' },
    { key: 'sellBonus', base: 0.008, step: 0.005, label: '售價' },
    { key: 'fishValue', base: 0.008, step: 0.005, label: '魚價' },
    { key: 'luck', base: 0.005, step: 0.004, label: '幸運' },
    { key: 'defense', base: 0.006, step: 0.004, label: '防禦' },
    { key: 'capacity', base: 2.0, step: 1.5, label: '載重' },
    { key: 'maxOxygen', base: 1.5, step: 1.2, label: '氧氣' }
  ];
  const instEffs = [
    { key: 'heal', base: 12, step: 5, label: '生命' },
    { key: 'hunger', base: 14, step: 6, label: '飢餓' },
    { key: 'thirst', base: 14, step: 6, label: '口渴' },
    { key: 'stamina', base: 14, step: 6, label: '體力' },
    { key: 'sanity', base: 10, step: 4, label: '精神' },
    { key: 'oxygen', base: 16, step: 8, label: '氧氣' }
  ];

  // register categories for UI filters
  for (const cat of cats) {
    if (!C.CATS.find(c => c.id === cat.id)) {
      C.CATS.push({ id: cat.id, name: cat.name, icon: cat.icon, price: cat.base, desc: cat.desc, series: [], permanent: cat.kind === 'perm', instant: cat.kind === 'instant' });
    }
  }
  // 載具與土地只使用直接定義的商品，不額外程序生成同名系列
  if (!C.CATS.find(c => c.id === 'vehicle')) C.CATS.push({ id: 'vehicle', name: '載具', icon: '🚗', price: 18000, desc: '買一件獲得一台車的可放置額度。', series: [], instant: true });
  if (!C.CATS.find(c => c.id === 'land')) C.CATS.push({ id: 'land', name: '土地', icon: '🏝️', price: 12000, desc: '填海地塊與大型海上土地。', series: [], instant: true });
  let added = 0;
  for (const cat of cats) {
    for (let ni = 0; ni < cat.names.length; ni++) {
      const name = cat.names[ni];
      for (let gi = 0; gi < RKEYS.length; gi++) {
        const rk = RKEYS[gi];
        const r = rar[rk];
        const id = 'v5_' + cat.id + '_' + ni + '_' + rk;
        if (C.byId[id]) continue;
        const tier = gi + 1;
        const price = Math.max(10, Math.round(cat.base * r.mul * (1 + ni * 0.035) + gi * 17 + ni * 3));
        const item = {
          id, name: name + '·' + r.name, cat: cat.id, catName: cat.name, icon: cat.icon,
          rarity: rk, rarityName: r.name, tier,
          price, value: price, desc: cat.desc,
          effect: null, effectText: '',
          consumable: false, instant: cat.kind === 'instant', permanent: cat.kind === 'perm',
          uses: 0, grant: null, grantQty: 0
        };
        if (cat.kind === 'perm') {
          const ef = permEffs[(ni + gi) % permEffs.length];
          const val = +(ef.base + ef.step * gi + (ni % 3) * ef.step * 0.15).toFixed(4);
          item.effect = { key: ef.key, value: val };
          item.effectText = ef.label + ' +' + (val < 1 ? (val * 100).toFixed(1) + '%' : val.toFixed(1));
        } else {
          const ef = instEffs[(ni + gi) % instEffs.length];
          const val = +(ef.base + ef.step * gi).toFixed(1);
          item.effect = { key: ef.key, value: val };
          item.effectText = ef.label + ' +' + val;
        }
        C.items.push(item); C.byId[id] = item; C.ids.push(id);
        if (item.permanent) C.permanentCount++;
        added++;
      }
    }
  }

  // ensure no duplicate base prices (same product different price confusion) by nudging
  const seenPrice = new Set();
  for (const it of C.items) {
    let p = Math.max(1, Math.round(it.price));
    while (seenPrice.has(p)) p++;
    it.price = p; it.value = p;
    seenPrice.add(p);
  }

  // smartphone
  const sid = 'smartphone';
  if (!C.byId[sid]) {
    const it = {
      id: sid, name: '智慧型手機', cat: 'tech', catName: '科技', icon: '📱',
      rarity: 'legendary', rarityName: '傳說', tier: 1,
      price: 50000, value: 50000,
      desc: '拿著按使用可開啟智慧型手機，內建漁價股市、地圖、導航、相機與天氣預報。',
      effect: null, effectText: '開啟智慧型手機介面',
      consumable: false, instant: false, permanent: true, uses: 0, grant: null, grantQty: 0
    };
    // keep price unique
    while (seenPrice.has(it.price)) it.price++;
    it.value = it.price;
    C.items.push(it); C.byId[sid] = it; C.ids.push(sid); C.permanentCount++;
  } else {
    C.byId[sid].price = 50000; C.byId[sid].value = 50000;
  }

  // fighter jet
  const jid = 'fighterJet';
  if (!C.byId[jid]) {
    const it = {
      id: jid, name: '戰鬥機', cat: 'vehicle', catName: '載具', icon: '✈️',
      rarity: 'legendary', rarityName: '傳說', tier: 1,
      price: 220000, value: 220000,
      desc: '可購買並駕駛的戰鬥機。具備飛行儀表板，可在空中巡航與降落。僅在開闊區域操作。',
      effect: null, effectText: '解鎖戰鬥機載具',
      consumable: false, instant: false, permanent: true, uses: 0, grant: null, grantQty: 0
    };
    while (seenPrice.has(it.price)) it.price++;
    it.value = it.price; seenPrice.add(it.price);
    C.items.push(it); C.byId[jid] = it; C.ids.push(jid); C.permanentCount++;
  } else {
    C.byId[jid].price = 220000; C.byId[jid].value = 220000;
  }

  // 載具與土地：買一件獲得一個可放置額度，與商城邏輯一致
  const placeDefs = [
    { id:'buyGroundCar', name:'越野車', icon:'🚙', price:22000, placeType:'groundCar', desc:'購買後在建造選單放置一台越野車，買幾台就能放幾台。' },
    { id:'buyCarSedan', name:'一般轎車', icon:'🚗', price:18000, placeType:'carSedan', desc:'購買後在建造選單放置一台一般轎車，買幾台就能放幾台。' },
    { id:'buyCarSuper', name:'超跑', icon:'🏎️', price:65000, placeType:'carSuper', desc:'購買後在建造選單放置一台超跑，買幾台就能放幾台。' },
    { id:'buyCarTruck', name:'貨車', icon:'🚚', price:26000, placeType:'carTruck', desc:'購買後在建造選單放置一台貨車，買幾台就能放幾台。' },
    { id:'buyCarBus', name:'遊覽車', icon:'🚌', price:38000, placeType:'carBus', desc:'購買後在建造選單放置一台遊覽車，買幾台就能放幾台。' },
    { id:'buyLandfill', name:'填海地塊', icon:'🏝️', price:12000, placeType:'landfill', desc:'購買後在海上放置一塊 8 公尺見方的填海陸地，可在上面蓋房子與停車。' }
  ];
  for (const cd of placeDefs) {
    if (!C.byId[cd.id]) {
      const it = { id:cd.id, name:cd.name, cat:cd.placeType === 'landfill' ? 'land' : 'vehicle', catName:cd.placeType === 'landfill' ? '土地' : '載具', icon:cd.icon, rarity:'rare', rarityName:'稀有', tier:1, price:cd.price, value:cd.price, desc:cd.desc, effect:{ key:'placeGround', type:cd.placeType }, effectText:'可放置 ' + cd.name, consumable:false, instant:true, permanent:false, uses:0, grant:null, grantQty:0, placeType:cd.placeType };
      while (seenPrice.has(it.price)) it.price++;
      it.value = it.price; seenPrice.add(it.price);
      C.items.push(it); C.byId[cd.id] = it; C.ids.push(cd.id);
    } else {
      C.byId[cd.id].placeType = cd.placeType;
      C.byId[cd.id].effect = { key:'placeGround', type:cd.placeType };
      C.byId[cd.id].effectText = '可放置 ' + C.byId[cd.id].name;
      C.byId[cd.id].desc = cd.desc;
    }
  }

  // 直接購買一大塊海上土地：在玩家附近鋪設 3×3 填海地塊
  const seaLandId = 'buySeaEstate';
  if (!C.byId[seaLandId]) {
    const it = { id:seaLandId, name:'海上私人島嶼', icon:'🏖️', cat:'land', catName:'土地', iconName:'🏖️', rarity:'epic', rarityName:'史詩', tier:1,
      price:95000, value:95000, desc:'直接購買一大塊海上土地：在附近海面一次鋪出 24×24 公尺的穩固陸地，可蓋屋、停車與延伸道路。',
      effect:{ key:'createSeaLand' }, effectText:'立即填海造陸', consumable:false, instant:true, permanent:false, uses:0, grant:null, grantQty:0 };
    while (seenPrice.has(it.price)) it.price++;
    it.value = it.price; seenPrice.add(it.price);
    C.items.push(it); C.byId[seaLandId] = it; C.ids.push(seaLandId);
  }

  C.count = C.items.length;
  // re-enforce unique prices after smartphone/fighterJet/cars
  const seen2 = new Set();
  for (const it of C.items) {
    let p = Math.max(1, Math.round(it.price));
    while (seen2.has(p)) p++;
    it.price = p; it.value = p; seen2.add(p);
  }
})();

})(window.OS);
