/* ============================================================================
   Ocean Survival: Deep Horizon  —  mods.js
   內建模組管理。設定以「世界」為單位存放在獨立 key，
   完全不碰進度存檔與進度代碼；切換世界時只會載入該世界自己的模組。
   ========================================================================== */
'use strict';
(function (OS) {
const KEY = 'os_mods_v1';            // 舊的全域設定，僅供首次搬移
const WORLD_KEY = 'os_mods_world_v1';// 新格式：{ slots: [ {mods}, ... ] }

// 七大分類：tool=工具資訊、perf=效能監控、play=玩法輔助、
// texture=材質套件、gadget=小工具套件、visual=視覺強化、cheat=外掛模組（作弊）
const GROUPS = [
  { id: 'tool',    name: '工具與資訊',     icon: '🧭' },
  { id: 'perf',    name: '效能監控',       icon: '📈' },
  { id: 'play',    name: '玩法輔助',       icon: '⚙' },
  { id: 'texture', name: '材質套件',       icon: '❖' },
  { id: 'gadget',  name: '小工具套件',     icon: '🧰' },
  { id: 'visual',  name: '視覺強化',       icon: '✦' },
  { id: 'cheat',   name: '外掛模組（作弊）', icon: '☠' },
];

// 每張模組卡片：id / 名稱 / 圖示 / 說明 / 分類 / 效能影響 / 預設值
// perf: light=幾乎無感, medium=輕微, heavy=明顯, extreme=僅高階裝置建議
const MODS = [
  /* ------------------------------------------------ 工具與資訊 */
  { id: 'coords',      icon: '⌖', name: '座標顯示',     cat: 'tool', perf: 'light', def: false,
    desc: '即時顯示玩家 X／Y／Z 座標與所在區塊，方便定位與回程。' },
  { id: 'clock',       icon: '◷', name: '時間與天氣',   cat: 'tool', perf: 'light', def: false,
    desc: '顯示第幾天、晝夜時刻與目前天氣，不用再開設定查看。' },
  { id: 'compass',     icon: '➤', name: '指南針方位',   cat: 'tool', perf: 'light', def: false,
    desc: '顯示面向的方位（東西南北）與角度，出海不迷路。' },
  { id: 'autosave',    icon: '▣', name: '自動存檔',     cat: 'tool', perf: 'light', def: true,
    desc: '每 5 分鐘自動儲存一次進度，並在存檔時短暫提示，不怕忘記手動存檔。' },
  /* ------------------------------------------------ 效能監控 */
  { id: 'fps',         icon: '⏱', name: 'FPS 顯示',     cat: 'perf', perf: 'light', def: false,
    desc: '在畫面角落即時顯示幀率與渲染時間，方便調校畫質。' },
  { id: 'frametime',   icon: '⧗', name: '幀時間',       cat: 'perf', perf: 'light', def: false,
    desc: '顯示每幀耗時（毫秒）與最低／平均幀時間，精準找出卡頓。' },
  { id: 'drawcalls',   icon: '▤', name: '繪製統計',     cat: 'perf', perf: 'light', def: false,
    desc: '顯示 Draw Calls、批次數與三角形數量，判斷特效成本。' },
  { id: 'entities',    icon: '◌', name: '實體計數',     cat: 'perf', perf: 'light', def: false,
    desc: '統計鯊魚、鳥類、漂流物與粒子數量，怪物太多時可減量。' },
  { id: 'memory',      icon: '▥', name: '記憶體監視',   cat: 'perf', perf: 'light', def: false,
    desc: '顯示 JavaScript  heap 使用量與上限（需瀏覽器支援）。' },
  /* ------------------------------------------------ 玩法輔助 */
  { id: 'autopickup',  icon: '⊕', name: '自動撿拾',     cat: 'play', perf: 'light', def: false,
    desc: '靠近漂流物時自動撿起，不用一直按 E；水中也能直接收取。' },
  { id: 'bithint',     icon: '⚓', name: '咬鉤警示',     cat: 'play', perf: 'light', def: false,
    desc: '魚咬鉤時放大提示並搭配音效，專心看海面也不會錯過。' },
  { id: 'buildgrid',   icon: '▦', name: '建造網格',     cat: 'play', perf: 'light', def: false,
    desc: '放置模組時顯示 2 公尺對齊網格與吸附提示，建造更精準。' },
  { id: 'brightness',  icon: '☀', name: '亮度調整',     cat: 'play', perf: 'light', def: false,
    desc: '提高夜間與副本的曝光與環境光，看清楚暗處不被黑影吃掉。' },
  { id: 'fov',         icon: '◎', name: '寬廣視野',     cat: 'play', perf: 'light', def: false,
    desc: '加大視野角度，看到更多海面與周圍威脅，適合探索與導航。' },
  /* ------------------------------------------------ 材質套件 */
  { id: 'matWood',     icon: '▧', name: '強化木紋',     cat: 'texture', perf: 'medium', def: false,
    desc: '為甲板、棧板與島嶼木構加入程序化年輪與木纖維凹凸，近看不再是一片平色。' },
  { id: 'matRust',     icon: '◍', name: '鏽蝕金屬',     cat: 'texture', perf: 'heavy', def: false,
    desc: '金屬欄杆與船體出現不均勻鏽斑、鹽蝕色階與粗糙度變化，長期漂泊的痕跡更真實。' },
  { id: 'matFabric',   icon: '▨', name: '帆布纖維',     cat: 'texture', perf: 'light', def: false,
    desc: '為船帆、遮陽布與衣物加入交織纖維與污漬，布料不再像光滑塑膠。' },
  { id: 'matStone',    icon: '▩', name: '岩石裂紋',     cat: 'texture', perf: 'heavy', def: false,
    desc: '島礁與副本石牆加入裂紋、潮濕苔痕與礦物斑駁，增加地形層次。' },
  { id: 'matSeamless', icon: '◫', name: '無縫平鋪',     cat: 'texture', perf: 'medium', def: false,
    desc: '打散程序化貼圖的重複節奏，大面積海面與地面不再看出瓷磚感。' },
  /* ------------------------------------------------ 小工具套件 */
  { id: 'depthmeter',  icon: '⇅', name: '深度計',       cat: 'gadget', perf: 'light', def: false,
    desc: '在模組 HUD 顯示目前海拔與水深，下潛、海底搜刮與避開擱淺更直覺。' },
  { id: 'speedometer', icon: '⏩', name: '航速表',       cat: 'gadget', perf: 'light', def: false,
    desc: '顯示木筏與快艇的即時速度與風帆助力，航行效率一目了然。' },
  { id: 'windreader',  icon: '⌁', name: '風向儀',       cat: 'gadget', perf: 'light', def: false,
    desc: '顯示風向角度、風速與雨量，出海前判斷天氣與帆船航向。' },
  { id: 'waypoint',    icon: '⚑', name: '航點標記',     cat: 'gadget', perf: 'light', def: false,
    desc: '按 P 或手機選單記錄目前座標為航點，HUD 即時顯示距離與方位；資料獨立存放，不寫入進度檔。' },
  { id: 'boatMarker',  icon: '⛵', name: '船隻標記',     cat: 'gadget', perf: 'light', def: true,
    desc: '在 HUD 顯示所有船隻的方向、距離與名稱，避免燃料船或停泊船漂走後找不到。' },
  { id: 'catchStats',  icon: '⌾', name: '漁獲統計',     cat: 'gadget', perf: 'light', def: false,
    desc: '在 HUD 顯示本次出海捕獲數、最高單尾重量與已記錄魚種數。' },
  /* ------------------------------------------------ 視覺強化 */
  { id: 'raymat',      icon: '◈', name: '光追材質包',   cat: 'visual', perf: 'extreme', def: false,
    desc: 'PBR 金屬／粗糙度高階近似、GGX 鏡面反射與菲涅爾邊緣光，讓海面與船體出現真實材質層次。' },
  { id: 'reallight',   icon: '☀', name: '真實光影',     cat: 'visual', perf: 'heavy', def: false,
    desc: '連動太陽角度的體積光、瑞利散射與軟陰影，黃昏與暴雨的光線更接近真實攝影。' },
  { id: 'realrain',    icon: '☂', name: '真實雨水',     cat: 'visual', perf: 'heavy', def: false,
    desc: '暴雨時自動抑制太陽與光暈，加入雨絲、濕滑反射與水面漣漪；天氣不再是假太陽。' },
  { id: 'lightboost',  icon: '✦', name: '光影增強',     cat: 'visual', perf: 'medium', def: false,
    desc: '強化局部對比、色調映射與泛光，暗部更有層次、亮部不過曝。' },
  { id: 'hdtexture',   icon: '▦', name: '高清材質',     cat: 'visual', perf: 'heavy', def: false,
    desc: '提高程序化法線與毛細波頻率，近景表面不再平滑。' },
  { id: 'ssao',        icon: '◐', name: '環境光遮蔽',   cat: 'visual', perf: 'heavy', def: false,
    desc: '為物件接觸處補上陰影深度，船體、島嶼與副本場景更有立體感。' },
  { id: 'dof',         icon: '◎', name: '電影景深',     cat: 'visual', perf: 'medium', def: false,
    desc: '模擬淺景深，讓遠景柔和、主體更突出。' },
  { id: 'motionblur',  icon: '➤', name: '動態模糊',     cat: 'visual', perf: 'medium', def: false,
    desc: '高速移動與轉向時加入輕微拖影，動作更流暢。' },
  { id: 'volumetric',  icon: '☁', name: '體積霧光',     cat: 'visual', perf: 'heavy', def: false,
    desc: '在晨霧與夜色中加入可見光束與深度霧氣。' },
  { id: 'wetdeck',     icon: '≋', name: '濕滑反射',     cat: 'visual', perf: 'medium', def: false,
    desc: '雨後甲板與地面保留水膜反射，搭配真實雨水效果最佳。' },
  { id: 'filmgrain',   icon: '▚', name: '底片顆粒',     cat: 'visual', perf: 'light', def: false,
    desc: '加入極輕微的底片顆粒，畫面更有電影質感。' },
  { id: 'cinematic',   icon: '▣', name: '電影黑邊',     cat: 'visual', perf: 'light', def: false,
    desc: '加入 2.39:1 電影黑邊與暗角，構圖更接近電影。' },
  { id: 'antialias',   icon: '✧', name: '高階抗鋸齒',   cat: 'visual', perf: 'medium', def: false,
    desc: '降低海面與欄杆邊緣的閃爍與鋸齒。' },
  /* ------------------------------------------------ 外掛模組（作弊） */
  { id: 'cheatDoubleCoins', icon: '◈', name: '雙倍金幣', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '所有金幣收入自動翻倍：賣魚、任務、圖鑑、副本與被動收入都生效。' },
  { id: 'cheatCustomCoins', icon: '◈', name: '自訂金幣', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '把金幣鎖定為你在「進度與世界」設定的自訂數量。' },
  { id: 'cheatCustomRes', icon: '▦', name: '自訂物資數量', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '把所有物資數量鎖定為自訂值，並忽略載重上限。可在進度面板調整。' },
  { id: 'cheatTimeTool', icon: '◷', name: '時間自訂工具', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '凍結晝夜並直接指定時刻（0:00–24:00），想釣夜間魚或拍黃昏都方便。' },
  { id: 'cheatSpeed', icon: '⏩', name: '時間流速', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '自訂晝夜流速倍率，快速跳過夜晚或慢慢欣賞風景。' },
  { id: 'cheatAutoFish', icon: '⌁', name: '自動釣魚', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '自動拋竿、揚竿、搏鬥並收魚，掛著也能一直釣。' },
  { id: 'cheatAutoPlay', icon: '➤', name: '自動遊玩', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '自動撿拾漂流物、自動攻擊靠近的鯊魚並自動釣魚，完全解放雙手。' },
  { id: 'cheatNoSharks', icon: '✕', name: '無鯊魚', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '完全停止鯊魚與幻覺鯊生成，海上平靜無威脅；既有鯊魚會離開。' },
  { id: 'cheatNoClip', icon: '⇄', name: '穿透模式', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '忽略牆壁與障礙碰撞，可穿過木筏牆、庇護所與地形。' },
  { id: 'cheatSpectator', icon: '◉', name: '旁觀者模式', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '自由飛行視角、不受重力與水面限制，也不會被攻擊。' },
  { id: 'cheatCreative', icon: '✦', name: '創造模式', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '無敵、不餓不渴、不消耗氧氣，建造與升級都不需材料。' },
  { id: 'cheatAutoAttack', icon: '⚔', name: '自動攻擊模式', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '視線內的鯊魚會被自動鎖定並連續攻擊，無需一直按左鍵。' },
  { id: 'cheatNoDungeonCD', icon: '▣', name: '無副本冷卻', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '五張副本地圖隨時可進入，完全忽略 2 小時冷卻。' },
  { id: 'cheatFreeBuild', icon: '▤', name: '免費建造', cat: 'cheat', perf: 'light', def: false, cheat: true,
    desc: '建造、合成、升級都不扣材料與金幣；搭配創造模式更好用。' },
];
// 補上分類中文名，供模組卡片 meta 顯示（GROUPS 為單一來源）
for (const m of MODS) {
  const g = GROUPS.find(x => x.id === m.cat);
  m.catName = g ? g.name : '其他';
}

const Mods = OS.Mods = {
  list: MODS,
  groups: GROUPS,
  state: {},

  // 依分類回傳模組，供面板分組渲染
  byGroup(cat) { return MODS.filter(m => (m.cat || 'visual') === cat); },

  // 全體開關數量統計（已啟用／總數）
  counts() {
    let on = 0;
    for (const m of MODS) if (this.active(m.id)) on++;
    return { on, total: MODS.length };
  },

  defaults() {
    const o = {};
    for (const m of MODS) o[m.id] = !!m.def;
    return o;
  },

  /* 讀取某個世界的模組設定。舊的全域設定只會搬到第一個世界一次。 */
  loadForSlot(i) {
    const slot = Math.max(0, Math.min(7, (i | 0)));
    const d = this.defaults();
    let all = null;
    try {
      const raw = localStorage.getItem(WORLD_KEY);
      if (raw) all = JSON.parse(raw);
    } catch (e) { /* file:// 可能不允許 localStorage */ }
    const own = all && all.slots && all.slots[slot] && all.slots[slot].mods;
    let source = own;
    if (!source && slot === 0) {
      // 從舊版全域設定搬移，之後不再讀取它
      try {
        const legacy = localStorage.getItem(KEY);
        if (legacy) source = JSON.parse(legacy);
      } catch (e) {}
    }
    if (source && typeof source === 'object') for (const m of MODS) {
      if (typeof source[m.id] === 'boolean') d[m.id] = source[m.id];
    }
    this.slot = slot;
    this.state = d;
    this.save();
    this.apply();
    return d;
  },

  load() {
    const slot = OS.Save && OS.Save.currentSlot ? OS.Save.currentSlot() : 0;
    return this.loadForSlot(slot);
  },

  save() {
    const slot = this.slot || 0;
    let all = null;
    try {
      const raw = localStorage.getItem(WORLD_KEY);
      if (raw) all = JSON.parse(raw);
    } catch (e) {}
    if (!all || !Array.isArray(all.slots)) all = { slots: [] };
    all.slots[slot] = { mods: this.state, updated: Date.now() };
    try { localStorage.setItem(WORLD_KEY, JSON.stringify(all)); }
    catch (e) { /* 忽略：不影響遊戲 */ }
  },

  isOn(id) { return !!this.state[id]; },

  set(id, on) {
    const def = MODS.find(m => m.id === id);
    if (!def) return false;
    this.state[id] = !!on;
    this.save();
    // 只有外掛模組會把世界標記為作弊；一般工具與材質模組不影響進度類型
    if (def.cat === 'cheat' && on && OS.Save && OS.Save.markCheat) OS.Save.markCheat(this.slot || 0, true);
    this.apply();
    return true;
  },

  toggle(id) { return this.set(id, !this.isOn(id)); },

  reset() {
    this.state = this.defaults();
    this.save();
    // 作弊標記一旦產生就保留，避免關掉外掛後把作弊進度洗成一般進度
    this.apply();
  },

  // 把開關送給渲染器與 UI；渲染器不存在時只記狀態，開始遊戲後會再套用一次
  apply() {
    if (OS.Renderer && typeof OS.Renderer.setMods === 'function') {
      OS.Renderer.setMods(this.state);
    }
    if (OS.Renderer) {
      // 亮度／視野是倍率，渲染器每幀從天氣／顯示設定重新計算基底值
      OS.Renderer.exposureMul = this.active('brightness') ? 1.5 : 1;
      OS.Renderer.fovBoost = this.active('fov') ? 12 : 0;
    }
    if (OS.UI && typeof OS.UI.updateFpsMeter === 'function') {
      OS.UI.updateFpsMeter(this.active('fps'));
    }
    if (OS.UI && typeof OS.UI.updateModHud === 'function') {
      OS.UI.updateModHud(OS.game || { player: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 } });
    }
    // 外掛開關同步給 cheats.js，由各系統在執行時攔截
    if (OS.Cheats && typeof OS.Cheats.apply === 'function') OS.Cheats.apply(this.state);
  },

  // 特效是否實際生效（部分效果在低畫質下自動停用，避免裝置過載）
  active(id) {
    if (!this.isOn(id)) return false;
    const q = (OS.game && OS.game.quality) || 'medium';
    const order = ['eco', 'low', 'medium', 'high', 'ultra', 'cinematic', 'rtx'];
    const qi = Math.max(0, order.indexOf(q));
    const m = MODS.find(x => x.id === id);
    if (!m) return false;
    if (m.cat === 'cheat') return true;          // 外掛一律生效，不受畫質門檻影響
    if (m.perf === 'extreme') return qi >= 6;   // rtx
    if (m.perf === 'heavy') return qi >= 4;      // ultra 以上
    return true;
  }
};

Mods.load();
})(window.OS = window.OS || {});
