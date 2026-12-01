/* ============================================================================
   Ocean Survival: Deep Horizon  —  cheats.js
   外掛模組（作弊）核心。所有開關由 mods.js 的 os_mods_v1 獨立管理，
   自訂數值存於 os_cheat_values_v1，完全不寫進進度存檔。
   只有玩家在模組面板「確定啟用作弊」後才會開啟。
   ========================================================================== */
'use strict';
(function (OS) {
const VALUE_KEY = 'os_cheat_values_v1';

const DEFAULTS = {
  customCoins: 99999,
  customRes: 999,
  time: 0.5,
  speed: 2
};

const Cheats = OS.Cheats = {
  state: {},
  values: Object.assign({}, DEFAULTS),
  game: null,

  /* mods.apply() 會把整份開關狀態丟進來 */
  apply(state) {
    this.state = state || {};
    this.loadValues();
    return this.state;
  },

  loadValues() {
    try {
      const raw = localStorage.getItem(VALUE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object') for (const k in DEFAULTS) {
          if (p[k] != null && isFinite(p[k])) this.values[k] = p[k];
        }
      }
    } catch (e) {}
    return this.values;
  },

  saveValues() {
    try { localStorage.setItem(VALUE_KEY, JSON.stringify(this.values)); }
    catch (e) {}
  },

  setValue(k, v) {
    if (!(k in DEFAULTS)) return false;
    const n = Number(v);
    if (!isFinite(n)) return false;
    this.values[k] = n;
    this.saveValues();
    return true;
  },

  /* 某個外掛是否生效（作弊皆為 light，不受畫質門檻影響） */
  on(id) { return !!(this.state && this.state[id]); },

  /* 是否有任何外掛開啟（用來顯示作弊提示、禁止產生無作弊代碼） */
  any() {
    // 只認外掛分類：自動存檔等正規模組不能被誤判為作弊
    const list = (OS.Mods && OS.Mods.list) || [];
    if (list.length) {
      for (const m of list) if (m.cat === 'cheat' && this.on(m.id)) return true;
    } else {
      for (const k in this.state) if (/^cheat/.test(k) && this.state[k]) return true;
    }
    return false;
  },

  activeList() {
    const out = [];
    const list = (OS.Mods && OS.Mods.list) || [];
    for (const m of list) if (m.cat === 'cheat' && this.on(m.id)) out.push(m.name);
    return out;
  },

  /* 金幣倍率：雙倍金幣開啟時所有收入 ×2 */
  coinMul() { return this.on('cheatDoubleCoins') ? 2 : 1; },

  /* 金幣是否鎖定為自訂值 */
  lockCoins() { return this.on('cheatCustomCoins'); },
  coinValue() { return Math.max(0, Math.floor(this.values.customCoins)); },

  /* 物資是否鎖定為自訂值 */
  lockRes() { return this.on('cheatCustomRes'); },
  resValue() { return Math.max(0, Math.floor(this.values.customRes)); },

  /* 時間工具：凍結／指定時刻 */
  timeTool() { return this.on('cheatTimeTool'); },
  timeValue() { return Math.max(0, Math.min(1, this.values.time)); },
  speedMul() { return this.on('cheatSpeed') ? Math.max(0.1, this.values.speed) : 1; },

  /* 把自訂值立刻套用到正在遊戲的角色（作弊面板呼叫） */
  applyNow() {
    const g = this.game || OS.game;
    if (!g || !g.started) return false;
    if (this.lockCoins() && g.prog) g.prog.coins = this.coinValue();
    if (this.lockRes() && g.player) {
      for (const k in g.player.inv) g.player.inv[k] = this.resValue();
    }
    if (this.timeTool()) g.dayTime = this.timeValue();
    if (OS.UI && OS.UI.updateEconomy) OS.UI.updateEconomy();
    if (OS.UI && OS.UI.renderInv) OS.UI.renderInv();
    return true;
  }
};

/* 各作弊功能的實際攔截。以 OS.Cheats.on(id) 形式被其他模組呼叫，
   因此本檔只需定義物件，不必在載入時觸碰尚未定義的類別。 */
})(window.OS = window.OS || {});
