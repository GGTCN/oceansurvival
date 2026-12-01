/* ============================================================================
   Ocean Survival: Deep Horizon  —  auth.js
   純本機模式：已完全移除 Google 登入、Firebase 與所有雲端後端。
   * 不載入任何 SDK、不發出任何網路請求
   * 所有人一律完整版、全部畫質解鎖
   * 進度只存 localStorage，可透過遊戲內「匯出／匯入存檔檔」備份
   ========================================================================== */
'use strict';
(function (OS) {
const ORDER = ['eco', 'low', 'medium', 'high', 'ultra', 'cinematic', 'rtx'];
const params = new URLSearchParams(location.search || '');
const testing = params.has('selftest') || params.has('debug') || params.has('gltrace');

const SNAPSHOT = {
  enabled: false,
  initialized: true,
  testing,
  user: null,
  uid: null,
  plan: 'full',
  tier: 'full',
  canSave: true
};

const Auth = OS.Auth = {
  enabled: false,
  initialized: true,
  ready: true,
  planReady: true,
  testing,
  user: null,
  db: null,
  plan: 'full',
  tier: 'full',
  listeners: [],

  init() { this.emit(); return Promise.resolve(false); },

  onChange(fn) {
    if (typeof fn === 'function') {
      this.listeners.push(fn);
      try { fn(this.snapshot()); } catch (_) {}
    }
    return () => {
      const i = this.listeners.indexOf(fn);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  },

  emit() {
    const s = this.snapshot();
    this.listeners.slice().forEach((fn) => { try { fn(s); } catch (_) {} });
  },

  snapshot() { return Object.assign({}, SNAPSHOT, { testing: this.testing }); },
  whenReady() { return Promise.resolve(true); },
  whenPlanReady() { return Promise.resolve(true); },
  recheck() { this.emit(); },

  canSave() { return true; },
  maxQuality() { return 'rtx'; },
  capQuality(q) { if (q === 'ultimate') return 'rtx'; return ORDER.indexOf(q) >= 0 ? q : 'medium'; },

  // 以下保留空實作，避免舊呼叫點出錯；不會有任何雲端行為
  signIn() { return Promise.resolve(null); },
  signOut() { return Promise.resolve(true); },
  getRedirectResult() { return Promise.resolve(null); }
};

})(window.OS = window.OS || {});
