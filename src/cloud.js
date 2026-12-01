/* ============================================================================
   Ocean Survival: Deep Horizon  —  cloud.js
   雲端功能已完全移除。此檔只保留相容用的空 API，確保舊呼叫點不會報錯。
   進度只寫在本機 localStorage，並可透過遊戲內 JSON 檔匯出／匯入。
   ========================================================================== */
'use strict';
(function (OS) {
const Cloud = OS.Cloud = {
  enabled: false,
  ready() { return false; },
  init() {},
  whenDownloaded() { return Promise.resolve(false); },
  download() { return Promise.resolve(false); },
  upload() { return Promise.resolve(false); },
  onAuth() {},
  pending: null,
  forceNextDownload: false,
  lastSavedAt: 0,
  uid: null,
  notify() {}
};
})(window.OS = window.OS || {});
