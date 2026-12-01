/* ============================================================================
   Ocean Survival: Deep Horizon  —  ui.js
   HUD / 指南針 / 小地圖 / 建造與合成面板 / 背包 / 提示
   ========================================================================== */
'use strict';
(function (OS) {
const M = OS.M;
const $ = (id) => document.getElementById(id);

const UI = OS.UI = {
  game: null,
  hudTimer: 0,
  mapTimer: 0,
  phoneTimer: 0,
  phoneFlashLevel: 2,
  open: null,
  toastCount: 0,
  dungeonMap: 'vault',

  init(game) {
    this.game = game;
    this.buildVitals();
    this.buildCompass();
    this.buildHotbar();
    this.bindProgress();
    this.bindPad();
    const bHotbar = $('btnHotbarAssign');
    if (bHotbar) bHotbar.addEventListener('click', () => this.openHotbar());
    const vfShot = $('phoneVfShot'); if (vfShot) vfShot.addEventListener('click', () => this.phoneTakePhoto());
    const vfRec = $('phoneVfRec'); if (vfRec) vfRec.addEventListener('click', () => this.phoneToggleRecord());
    const vfExit = $('phoneVfExit'); if (vfExit) vfExit.addEventListener('click', () => { this.phoneCameraFullscreen = false; this._applyPhoneCameraFullscreen(); this.renderPhone(); });
    const vf = $('phoneViewfinder');
    if (vf) vf.addEventListener('click', (e) => {
      if (!(this.open === 'phone' && this.phoneApp === 'camera' && this.phoneCameraFullscreen)) return;
      if (e.target.closest('.pv-actions')) return;
      const r = vf.getBoundingClientRect();
      const x = (e.clientX - r.left) / Math.max(1, r.width);
      const y = (e.clientY - r.top) / Math.max(1, r.height);
      this._phoneFocusPt = { x: Math.max(0.05, Math.min(0.95, x)), y: Math.max(0.05, Math.min(0.95, y)), t: Date.now() };
      this._phoneFocusPulse('lock');
    });
    document.addEventListener('wheel', (e) => {
      if (!(this.open === 'phone' && this.phoneApp === 'camera')) return;
      if (!this.phoneCameraFullscreen) {
        const panel = $('panel-phone');
        if (panel && panel.contains(e.target)) return;
      }
      e.preventDefault();
      const dir = e.deltaY > 0 ? -0.1 : 0.1;
      const z = (Number(this.phoneCameraZoom) || 1) + dir;
      this.phoneCameraZoom = Math.max(1, Math.min(3, z));
      const v = $('phoneCamZoomVal'); if (v) v.textContent = this.phoneCameraZoom.toFixed(1) + 'x';
      const zi = $('phoneCamZoom'); if (zi) zi.value = String(this.phoneCameraZoom);
      this._updatePhoneViewfinder();
      const now = Date.now();
      if (!this._phoneFocusLast || now - this._phoneFocusLast > 350) { this._phoneFocusLast = now; this._phoneFocusPulse('auto'); }
    }, { passive: false });

    const hasSave = () => OS.Save.exists();
    $('btnStart').addEventListener('click', () => {
      OS.Audio.init(); OS.Audio.ui();
      // 自動化（selftest / autostart / frames）維持直接開始，不被世界選單擋住
      if (window.__fastLoad) {
        const isSelfTest = new URLSearchParams(location.search).has('selftest');
        game.start(this.selectedQuality(), hasSave() && !isSelfTest);
        return;
      }
      this.openWorldMenu();
    });
    const btnNew = $('btnNew');
    if (btnNew) btnNew.addEventListener('click', () => { OS.Audio.ui(); this.openWorldMenu(); });
    const btnLoad = $('btnLoad');
    if (btnLoad) btnLoad.addEventListener('click', () => { OS.Audio.ui(); this.openWorldMenu(); });
    const bp = $('btnProgress'); if (bp) bp.addEventListener('click', () => this.openProgress());
    const bpp = $('btnProgressPause'); if (bpp) bpp.addEventListener('click', () => this.openProgress());
    const ba = $('btnAccount'); if (ba) ba.addEventListener('click', () => this.openProgress());
    const bpa = $('btnPauseAccount'); if (bpa) bpa.addEventListener('click', () => this.openProgress());
    this.onAuthChanged();
    $('optAudio').addEventListener('change', (e) => OS.Audio.setEnabled(e.target.checked));
    $('btnResume').addEventListener('click', () => game.resume());
    $('btnSave').addEventListener('click', () => { game.save(); OS.Audio.ui(); });
    $('btnPauseMarket').addEventListener('click', () => this.openMarket());
    $('btnPauseCodex').addEventListener('click', () => this.openCodex());
    $('btnWiki').addEventListener('click', () => this.openWiki());
    $('btnWikiPause').addEventListener('click', () => this.openWiki());
    $('btnPauseUpgrade').addEventListener('click', () => this.openUpgrade());
    $('btnPauseSettings').addEventListener('click', () => this.openSettings());
    const bpmm = $('btnPauseMods'); if (bpmm) bpmm.addEventListener('click', () => this.openMods());
    $('btnHelp').addEventListener('click', () => this.show('help'));
    $('btnQuit').addEventListener('click', () => game.quitToMenu());
    const enterDungeonPanel = async () => {
      if (!game.started && !window.__fastLoad && !this.hasAnyWorld()) {
        OS.Audio.init(); OS.Audio.ui();
        this.openWorldMenu();
        return;
      }
      if (!game.started) {
        OS.Audio.init(); OS.Audio.ui();
        const isSelfTest = new URLSearchParams(location.search).has('selftest');
        await game.start(this.selectedQuality(), OS.Save.exists() && !isSelfTest);
      }
      if (game.started) this.openDungeon();
    };
    const bd0 = $('btnDungeonStart'); if (bd0) bd0.addEventListener('click', enterDungeonPanel);
    const bd1 = $('btnPauseDungeon'); if (bd1) bd1.addEventListener('click', () => this.openDungeon());
    const bd2 = $('btnDungeon'); if (bd2) bd2.addEventListener('click', () => this.openDungeon());
    const bde = $('btnEnterDungeon'); if (bde) bde.addEventListener('click', () => {
      const dg = game.dungeon;
      if (dg && dg.cooldownLeft(this.dungeonMap) > 0) {
        this.toast('這張地圖還在冷卻：' + dg.cooldownText(this.dungeonMap), 'bad');
        this.renderDungeonMaps();
        return;
      }
      this.closeAll();
      if (dg && dg.enter(this.dungeonMap)) OS.Input.lock(game.canvas);
    });
    const dgMaps = $('dgMaps'); if (dgMaps) dgMaps.addEventListener('click', (e) => {
      // 先用材料提前解鎖：只清獨立冷卻 key，材料扣除寫進正常進度
      const unlock = e.target.closest('[data-unlock]');
      if (unlock) {
        e.stopPropagation();
        this.unlockDungeonCooldown(unlock.dataset.unlock);
        return;
      }
      const card = e.target.closest('[data-dgmap]');
      if (!card) return;
      this.dungeonMap = card.dataset.dgmap;
      this.renderDungeonMaps();
      OS.Audio.ui();
    });
    if (dgMaps) dgMaps.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = e.target.closest('[data-unlock],[data-dgmap]');
      if (!el) return;
      e.preventDefault();
      el.click();
    });
    const bdc = $('btnCloseDungeon'); if (bdc) bdc.addEventListener('click', () => {
      this.closeAll();
      if (game.started && !game.paused && !game.player.dead) OS.Input.lock(game.canvas);
    });
    const dgx = $('dgExit'); if (dgx) dgx.addEventListener('click', () => {
      if (game.dungeon && game.dungeon.active) game.dungeon.exit('leave');
    });
    $('btnRespawn').addEventListener('click', () => game.respawn());
    $('btnMenu').addEventListener('click', () => game.quitToMenu());
    document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => {
      this.closeAll();
      if (this.game && this.game.started && !this.game.paused && !this.game.player.dead) OS.Input.lock(this.game.canvas);
    }));

    // 手機版桌面功能列：暫停 + 乾淨視角 + 可展開選單
    this.touchMenuOpen = false;
    this.cleanView = false;
    const tc = $('touchClean');
    if (tc) tc.addEventListener('click', (e) => {
      e.preventDefault();
      this.setCleanView(!this.cleanView);
    });
    const tmBtn = $('touchMenuBtn'), tm = $('touchMenu'), tp = $('touchPause');
    const setTouchMenu = (v) => {
      this.touchMenuOpen = v;
      if (tm) tm.classList.toggle('hidden', !v);
      if (tmBtn) tmBtn.classList.toggle('on', v);
      // 選單展開時讓底層訊息與按鈕退開，避免視覺上互相擠壓
      document.body.classList.toggle('touch-menu-open', v);
      this._applyTouchMenu(v);
    };
    if (tp) tp.addEventListener('click', (e) => {
      e.preventDefault();
      setTouchMenu(false);
      if (this.game && this.game.started && !this.game.paused) this.game.pause();
      else if (this.game && this.game.paused) this.game.resume();
    });
    if (tmBtn) tmBtn.addEventListener('click', (e) => { e.preventDefault(); setTouchMenu(!this.touchMenuOpen); });
    if (tm) {
      tm.querySelectorAll('[data-menu]').forEach(b => b.addEventListener('click', (e) => {
        e.preventDefault();
        const m = b.dataset.menu;
        setTouchMenu(false);
        if (OS.Audio && OS.Audio.ui) OS.Audio.ui();
        if (m === 'close') return;
        if (m === 'pause' && this.game) { this.game.pause(); return; }
        if (m === 'flashlight' && this.game && this.game.player) {
          this.toggleFlashlight(true);
          return;
        }
        if (m === 'cycle' && this.game) { this.game.cycleEquip(); return; }
        if (m === 'waypoint' && this.game) { this.toggleWaypoint(this.game); return; }
        if (m === 'repair' && this.game) { this.game.repairNearest(); return; }
        if (m === 'rotate' && this.game && this.game.build) {
          this.game.build.yaw = (this.game.build.yaw + Math.PI / 2) % (Math.PI * 2);
          return;
        }
        const fn = { inv: 'openInv', build: 'openBuild', craft: 'openCraft', market: 'openMarket', upgrade: 'openUpgrade', codex: 'openCodex', wiki: 'openWiki', settings: 'openSettings', account: 'openAccount', dungeon: 'openDungeon', mods: 'openMods', casino: 'openCasino', phone: 'openPhone' }[m];
        if (fn && this[fn]) this[fn]();
        else if (m === 'help') this.show('help');
      }));
    }
    const look = $('touchLook');
    if (look) look.addEventListener('pointerdown', () => { if (this.touchMenuOpen) setTouchMenu(false); });

    // 分頁
    const tabs = $('buildTabs');
    ['結構', '維生', '能源', '防禦', '工具', '載具', '島嶼'].forEach(cat => {
      const b = document.createElement('button');
      b.textContent = cat; b.dataset.cat = cat;
      b.addEventListener('click', () => { this.buildTab = cat; this.renderBuild(); });
      tabs.appendChild(b);
    });
    this.buildTab = '結構';

    // 升級工坊分頁
    const upTabs = $('upTabs');
    if (upTabs) {
      [['rod', '釣竿'], ['knife', '小刀'], ['raft', '木筏'], ['boat', '船隻'], ['shelter', '庇護所']].forEach(([id, label]) => {
        const b = document.createElement('button');
        b.textContent = label; b.dataset.tab = id;
        b.addEventListener('click', () => { this.upTab = id; this.focusShelter = null; this.renderUpgrade(); });
        upTabs.appendChild(b);
      });
    }
    this.upTab = 'rod';
    this.focusShelter = null;

    // 遊戲百科分頁
    this.wikiTab = 'start';
    const wikiTabs = $('wikiTabs');
    if (wikiTabs) {
      [['start','開局'], ['controls','操作'], ['survival','生存'], ['fishing','釣魚'], ['build','建造'], ['travel','載具航行'], ['systems','系統裝置'], ['threat','威脅'], ['economy','經濟'], ['world','世界'], ['progress','養成'], ['about','關於']].forEach(([id, label]) => {
        const b = document.createElement('button');
        b.textContent = label; b.dataset.wiki = id;
        b.addEventListener('click', () => { this.wikiTab = id; this.renderWiki(); });
        wikiTabs.appendChild(b);
      });
    }

    // 市場分頁與商城篩選
    this.marketTab = 'sell';
    this.shopCat = 'all';
    this.shopQuery = '';
    this.shopSort = 'tier';
    this.shopPage = 0;
    const mt = $('marketTabs');
    if (mt) mt.querySelectorAll('button').forEach(b => {
      b.addEventListener('click', () => {
        this.marketTab = b.dataset.mtab;
        this.shopPage = 0;
        this.renderMarket();
      });
    });
    const sc = $('shopCats');
    if (sc && OS.Catalog) {
      const mk = (id, label) => {
        const b = document.createElement('button');
        b.textContent = label; b.dataset.cat = id;
        b.addEventListener('click', () => { this.shopCat = id; this.shopPage = 0; this.renderShop(); });
        sc.appendChild(b);
      };
      mk('all', '全部');
      for (const c of OS.Catalog.CATS) mk(c.id, c.name);
    }
    const ss = $('shopSearch');
    if (ss) ss.addEventListener('input', () => {
      this.shopQuery = ss.value.trim().toLowerCase();
      this.shopPage = 0;
      this.renderShop();
    });
    const so = $('shopSort');
    if (so) so.addEventListener('change', () => { this.shopSort = so.value; this.renderShop(); });

    // 模組管理與畫質選擇（開始選單 + 暫停畫面設定兩處同步）
    this.bindMods();
    ['quality', 'qualityPause'].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener('change', () => this.changeQuality(el.value));
    });

    // 畫面設定
    this.loadDisplay();
    const fov = $('fovRange'), dist = $('distRange');
    if (fov) fov.addEventListener('input', () => this.applyDisplay());
    if (dist) dist.addEventListener('input', () => this.applyDisplay());
    const shake = $('optShake');
    if (shake) shake.addEventListener('change', () => this.applyDisplay());
    const hints = $('optHints');
    if (hints) hints.addEventListener('change', () => this.applyDisplay());
    ['stickSize', 'btnSize', 'touchAlpha', 'touchSens'].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener('input', () => this.applyDisplay());
    });
    const editBtn = $('btnTouchEditLayout');
    if (editBtn) editBtn.addEventListener('click', () => this.toggleTouchLayoutEdit());
    const resetBtn = $('btnTouchResetLayout');
    if (resetBtn) resetBtn.addEventListener('click', () => this.resetTouchLayout());
    ['hudVitals', 'hudCoin', 'hudCompass', 'hudMinimap', 'hudQuest', 'hudHotbar'].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener('change', () => this.applyDisplay());
    });
  },

  /* 選單展開時用 inline 樣式強制淡化底層元件；
     CSS  descendant selector 在部分 WebView 更新不及時，inline 最可靠 */
  _applyTouchMenu(v) {
    ['toasts', 'fishHud', 'prompt', 'touchBtns', 'touchBtns2', 'touchTalk'].forEach(id => {
      const el = $(id);
      if (!el) return;
      if (v) {
        if (el.dataset.menuStyle === undefined) el.dataset.menuStyle = el.getAttribute('style') || '';
        if (id === 'fishHud' || id === 'prompt') {
          el.style.setProperty('display', 'none', 'important');
          return;
        }
        el.style.setProperty('opacity', '0.08', 'important');
        el.style.setProperty('pointer-events', 'none', 'important');
        if (id === 'toasts') {
          el.style.setProperty('left', 'calc(8px + var(--sal))', 'important');
          el.style.setProperty('max-width', '34vw', 'important');
          el.style.setProperty('transform', 'none', 'important');
        }
      } else if (el.dataset.menuStyle !== undefined) {
        const prev = el.dataset.menuStyle;
        delete el.dataset.menuStyle;
        if (prev) el.setAttribute('style', prev);
        else el.removeAttribute('style');
      }
    });
  },

  /* ------------------------------------------------ 手機乾淨視角 */
  setCleanView(v) {
    this.cleanView = !!v;
    document.body.classList.toggle('clean-view', this.cleanView);
    const tc = $('touchClean');
    if (tc) {
      tc.classList.toggle('on', this.cleanView);
      tc.title = this.cleanView ? '還原介面' : '乾淨視角：隱藏 HUD 與按鈕';
      const small = tc.querySelector('small');
      if (small) small.textContent = this.cleanView ? '還原' : '乾淨';
    }
    if (this.cleanView && this.touchMenuOpen) {
      this.touchMenuOpen = false;
      const tm = $('touchMenu'), tmBtn = $('touchMenuBtn');
      if (tm) tm.classList.add('hidden');
      if (tmBtn) tmBtn.classList.remove('on');
      document.body.classList.remove('touch-menu-open');
      this._applyTouchMenu(false);
    }
  },

  /* --------------------------------- 畫面設定（FOV / 距離 / 手機觸控自訂） */
  displayDefaults() {
    return {
      fov: 68, dist: 3200, shake: true, hints: true,
      stickSize: 0, btnSize: 0, touchAlpha: 100, touchSens: 100,
      touchLayout: {},
      hud: { vitals: true, coin: true, compass: true, minimap: true, quest: true, hotbar: true }
    };
  },
  loadDisplay() {
    let s = this.displayDefaults();
    try {
      const raw = localStorage.getItem('os_display_v1');
      if (raw) s = Object.assign(s, JSON.parse(raw));
    } catch (e) { /* file:// 可能不允許 localStorage */ }
    if (OS.Save && OS.Save.readPrefs) {
      const p = OS.Save.readPrefs();
      if (p) s = Object.assign(s, p, { hud: Object.assign({}, s.hud, p.hud || {}) });
    }
    this.display = s;
    this.applyDisplay(true);
  },
  saveDisplay() {
    const s = this.display || this.displayDefaults();
    if (OS.Save && OS.Save.writePrefs) OS.Save.writePrefs(s);
    try { localStorage.setItem('os_display_v1', JSON.stringify(s)); } catch (e) { /* ignore */ }
  },
  applyDisplay(initial) {
    const s = this.display || (this.display = this.displayDefaults());
    const fov = $('fovRange'), dist = $('distRange');
    if (fov && !initial) s.fov = parseInt(fov.value, 10) || 68;
    if (dist && !initial) s.dist = parseInt(dist.value, 10) || 3200;
    const sh = $('optShake'), hi = $('optHints');
    if (sh && !initial) s.shake = sh.checked;
    if (hi && !initial) s.hints = hi.checked;
    const stick = $('stickSize'), btn = $('btnSize'), alpha = $('touchAlpha'), sens = $('touchSens');
    if (stick && !initial) s.stickSize = parseInt(stick.value, 10) || 0;
    if (btn && !initial) s.btnSize = parseInt(btn.value, 10) || 0;
    if (alpha && !initial) s.touchAlpha = parseInt(alpha.value, 10) || 100;
    if (sens && !initial) s.touchSens = parseInt(sens.value, 10) || 100;
    const hudIds = { hudVitals: 'vitals', hudCoin: 'coin', hudCompass: 'compass', hudMinimap: 'minimap', hudQuest: 'quest', hudHotbar: 'hotbar' };
    for (const id in hudIds) {
      const el = $(id);
      if (el && !initial) s.hud[hudIds[id]] = el.checked;
    }
    // 0 代表沿用目前版面（含手機 media query）的預設尺寸
    const css = getComputedStyle(document.documentElement);
    const numVar = (name, fallback) => parseInt(css.getPropertyValue(name), 10) || fallback;
    if (!s.stickSize) s.stickSize = numVar('--stick-size', 112);
    if (!s.btnSize) s.btnSize = numVar('--touch-btn', 60);
    const knob = Math.round(s.stickSize * 0.41);
    const root = document.documentElement.style;
    root.setProperty('--stick-size', s.stickSize + 'px');
    root.setProperty('--stick-knob', knob + 'px');
    root.setProperty('--touch-btn', s.btnSize + 'px');
    root.setProperty('--touch-alpha', String((s.touchAlpha || 100) / 100));
    if (OS.Input && OS.Input.touch) OS.Input.touch.sens = (s.touchSens || 100) / 100;
    if (fov) fov.value = s.fov;
    if (dist) dist.value = s.dist;
    if (sh) sh.checked = s.shake;
    if (hi) hi.checked = s.hints;
    if (stick) stick.value = s.stickSize;
    if (btn) btn.value = s.btnSize;
    if (alpha) alpha.value = s.touchAlpha;
    if (sens) sens.value = s.touchSens || 100;
    for (const id in hudIds) {
      const el = $(id);
      if (el) el.checked = !!s.hud[hudIds[id]];
    }
    if ($('stickSizeVal')) $('stickSizeVal').textContent = s.stickSize + ' px';
    if ($('btnSizeVal')) $('btnSizeVal').textContent = s.btnSize + ' px';
    if ($('touchAlphaVal')) $('touchAlphaVal').textContent = s.touchAlpha + '%';
    if ($('touchSensVal')) $('touchSensVal').textContent = (s.touchSens || 100) + '%';
    if ($('fovVal')) $('fovVal').textContent = s.fov + '°';
    if ($('distVal')) $('distVal').textContent = s.dist + ' m';
    document.querySelectorAll('#hud [data-hud]').forEach(el => {
      el.classList.toggle('pref-hidden', s.hud[el.dataset.hud] === false);
    });
    if (OS.Renderer) {
      OS.Renderer.fov = s.fov;
      OS.Renderer.renderDistance = s.dist;
    }
    const q = $('questTrack');
    if (q) q.style.visibility = s.hints ? '' : 'hidden';
    this.applyTouchLayout();
    const eb = $('btnTouchEditLayout');
    if (eb) eb.textContent = this._touchEdit ? '完成佈局編輯' : '編輯觸控佈局';
    this.saveDisplay();
  },

  _touchLayoutIds() { return ['stick', 'touchBtns', 'touchBtns2', 'touchTop', 'touchRepair', 'touchTalk']; },
  applyTouchLayout() {
    const s = this.display || this.displayDefaults();
    const lay = s.touchLayout || {};
    this._touchLayoutIds().forEach(id => {
      const el = $(id); if (!el) return;
      const t = lay[id] || {};
      const dx = Number(t.dx) || 0, dy = Number(t.dy) || 0, sc = Number(t.scale) || 1;
      const parts = [];
      if (dx || dy) parts.push(`translate(${dx}px,${dy}px)`);
      if (sc && sc !== 1) parts.push(`scale(${sc})`);
      el.style.transform = parts.join(' ') || '';
      el.style.zIndex = this._touchEdit ? '60' : '';
      el.style.outline = this._touchEdit ? '2px dashed rgba(99,226,255,.7)' : '';
      el.style.outlineOffset = this._touchEdit ? '2px' : '';
    });
  },
  toggleTouchLayoutEdit() {
    this._touchEdit = !this._touchEdit;
    document.body.classList.toggle('touch-layout-edit', this._touchEdit);
    const eb = $('btnTouchEditLayout');
    if (eb) eb.textContent = this._touchEdit ? '完成佈局編輯' : '編輯觸控佈局';
    if (this._touchEdit) this._enableTouchLayoutDrag(); else this._disableTouchLayoutDrag();
    this.applyTouchLayout();
    this.toast(this._touchEdit ? '觸控佈局編輯已開啟：拖曳按鈕群組調整位置。' : '觸控佈局已儲存。', 'info');
  },
  resetTouchLayout() {
    const s = this.display || this.displayDefaults();
    s.touchLayout = {};
    this.saveDisplay();
    this.applyTouchLayout();
    this.toast('觸控佈局已重設。', 'good');
  },
  _enableTouchLayoutDrag() {
    if (this._touchDragBound) return;
    this._touchDragBound = true;
    this._touchDragHandlers = [];
    this._touchLayoutIds().forEach(id => {
      const el = $(id); if (!el) return;
      const onDown = (e) => {
        if (!this._touchEdit) return;
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault(); e.stopPropagation();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        const s = this.display || this.displayDefaults();
        s.touchLayout = s.touchLayout || {};
        const cur = s.touchLayout[id] || { dx: 0, dy: 0 };
        const startX = e.clientX, startY = e.clientY;
        const baseDx = Number(cur.dx) || 0, baseDy = Number(cur.dy) || 0;
        el.setPointerCapture && el.setPointerCapture(e.pointerId);
        const onMove = (ev) => {
          if (!this._touchEdit) return;
          cur.dx = Math.round(baseDx + (ev.clientX - startX));
          cur.dy = Math.round(baseDy + (ev.clientY - startY));
          s.touchLayout[id] = cur;
          this.applyTouchLayout();
        };
        const onUp = () => {
          el.removeEventListener('pointermove', onMove);
          el.removeEventListener('pointerup', onUp);
          el.removeEventListener('pointercancel', onUp);
          this.saveDisplay();
        };
        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerup', onUp);
        el.addEventListener('pointercancel', onUp);
      };
      el.addEventListener('pointerdown', onDown, true);
      this._touchDragHandlers.push({ el, onDown });
    });
  },
  _disableTouchLayoutDrag() {
    (this._touchDragHandlers || []).forEach(h => { try { h.el.removeEventListener('pointerdown', h.onDown, true); } catch (_) {} });
    this._touchDragHandlers = [];
    this._touchDragBound = false;
  },

  alertNoSave() {
    this.toast('找不到存檔。先開始新遊戲吧。', 'bad');
  },

  /* ------------------------------------------------------------- HUD 建構 */
  buildVitals() {
    const ico = (id) => OS.Icons ? OS.Icons.html(id, 'ui-icon') : '';
    const defs = [
      ['health', '生命', '#ff5b5b', ico('heart')],
      ['thirst', '口渴', '#48b7ff', ico('water')],
      ['hunger', '飢餓', '#ffb347', ico('food')],
      ['stamina', '體力', '#7dff9b', ico('bolt')],
      ['sanity', '精神', '#c48bff', ico('sanity')],
      ['warmth', '體溫', '#ff8f6b', ico('warmth')]
    ];
    const box = $('vitals');
    box.innerHTML = defs.map(d => `
      <div class="vital" id="v-${d[0]}">
        <span class="ico">${d[3]}</span>
        <div class="vwrap"><div class="vbar"><i style="background:${d[2]}"></i></div><span class="vlabel">${d[1]}</span></div>
        <b class="vnum">100</b>
      </div>`).join('') + `
      <div class="vital oxygen hidden" id="v-oxygen">
        <span class="ico">${ico('oxygen')}</span>
        <div class="vwrap"><div class="vbar"><i style="background:#8ff5ff"></i></div><span class="vlabel">氧氣</span></div>
        <b class="vnum">100</b>
      </div>`;
  },
  buildCompass() {
    const strip = $('compassStrip');
    const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    let html = '';
    for (let a = -360; a <= 720; a += 15) {
      const norm = ((a % 360) + 360) % 360;
      const label = names[norm];
      html += `<span class="ctick ${label ? 'major' : ''}" style="left:${(a + 360) * 4}px">${label || '·'}</span>`;
    }
    strip.innerHTML = html;
    strip.style.width = (720 * 4) + 'px';
  },
  buildHotbar() {
    const items = this.game && this.game.hotbarItems ? this.game.hotbarItems() : (OS.HOTBAR_ITEMS || []);
    $('hotbar').innerHTML = items.map((it, i) => {
      const icon = (it.key === 'rod' && this.game && this.game.prog)
        ? OS.Thumbs.inv('rod', 34, this.game.prog.rodTier)
        : (it.key === 'knife' && this.game && this.game.prog)
          ? OS.Thumbs.inv('knife', 34, this.game.prog.knifeTier) : it.icon;
      return `<div class="slot" data-item="${it.key}" data-index="${i}"><span class="num">${i + 1}</span><span class="ic">${icon}</span><span class="cnt"></span><span class="nm">${it.label}</span></div>`;
    }).join('');
    let lastTap = { i: -1, t: 0 };
    $('hotbar').querySelectorAll('.slot').forEach((el, i) => {
      // 用 pointerdown 自己判連點，行動瀏覽器的 dblclick 常常延遲或不觸發
      el.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        this.game.selectHotbar(i);
        const now = performance.now();
        if (lastTap.i === i && now - lastTap.t < 340) {
          lastTap = { i: -1, t: 0 };
          this.game.useSelectedItem();
          el.classList.add('used');
          setTimeout(() => el.classList.remove('used'), 220);
        } else {
          lastTap = { i, t: now };
        }
      });
      // 右鍵快速輪替這一格的物品，等同 Minecraft 創造模式選單的簡化版
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (!this.game || !this.game.assignHotbar) return;
        const defs = OS.HOTBAR_POOL || OS.HOTBAR_ITEMS || [];
        const cur = defs.findIndex(d => d.key === it.key);
        const next = defs[(cur + 1 + defs.length) % defs.length];
        if (!next) return;
        this.game.assignHotbar(i, next.key);
        this.buildHotbar();
        this.game.selectHotbar(i, true);
        this.toast('快捷欄 ' + (i + 1) + ' 已改為「' + next.label + '」。', 'info');
      });
    });
    this.hotItems = items;
  },

  openHotbar() {
    this.renderHotbarAssign();
    this.show('hotbar');
  },
  renderHotbarAssign() {
    const box = $('hotbarAssignList');
    if (!box || !this.game) return;
    const defs = OS.HOTBAR_POOL || OS.HOTBAR_ITEMS || [];
    const keys = this.game.hotbarKeys ? this.game.hotbarKeys() : (OS.HOTBAR_ITEMS || []).map(d => d.key);
    box.innerHTML = keys.map((key, i) => {
      const opts = defs.map(d => `<option value="${d.key}"${d.key === key ? ' selected' : ''}>${d.label}</option>`).join('');
      const item = defs.find(d => d.key === key) || (OS.HOTBAR_ITEMS || defs)[0];
      return `<label class="hotbarAssignRow"><b>${i + 1}</b><span class="hotbarAssignIcon">${item ? item.icon : ''}</span><select data-slot="${i}">${opts}</select></label>`;
    }).join('');
    box.onchange = (e) => {
      const sel = e.target.closest('select[data-slot]');
      if (!sel) return;
      const i = Number(sel.dataset.slot);
      this.game.assignHotbar(i, sel.value);
      this.renderHotbarAssign();
      this.toast('快捷欄 ' + (i + 1) + ' 已更新。', 'good');
    };
  },

  /* ------------------------------------------------------------- HUD 更新 */
  update(game, dt) {
    this.tickFps(dt, game);
    this.tickDungeonCooldowns(dt);
    this.hudTimer -= dt;
    this.mapTimer -= dt;
    this.phoneTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.12;
      this.updateVitals(game);
      this.updateFishing(game);
      this.updateCompass(game);
      this.updateHotbar(game);
      this.updateClock(game);
      this.updateShark(game);
      this.updateModHud(game);
      this.updateTouchRepair(game);
    }
    if (this.mapTimer <= 0) {
      this.mapTimer = 0.1;
      this.drawMinimap(game);
    }
    if (this.phoneTimer <= 0) {
      this.phoneTimer = 0.25;
      if (this.open === 'phone') this._updatePhoneLive(game);
    }
  },
  _updatePhoneLive(game) {
    const clock = $('phoneTime');
    if (clock) clock.textContent = this._phoneClockText();
    if (this.phoneApp === 'market') this._drawPhoneStockChart();
    else if (this.phoneApp === 'map' || this.phoneApp === 'nav') this._drawPhoneMap();
    else if (this.phoneApp === 'compass') {
      const d = game.player.lookDir();
      const bearing = (Math.atan2(d.x, d.z) * 180 / Math.PI + 360) % 360;
      const names = ['北','東北','東','東南','南','西南','西','西北'];
      const needle = $('phoneCompassNeedle');
      if (needle) {
        needle.style.transform = 'rotate(' + (-bearing).toFixed(1) + 'deg)';
        const card = needle.parentElement;
        const label = card && card.querySelector('b');
        if (label) label.textContent = Math.round(bearing) + '° ' + names[Math.round(bearing / 45) % 8];
      }
    }
  },

  updateVitals(game) {
    const p = game.player;
    const set = (id, val, max) => {
      const el = $('v-' + id);
      if (!el) return;
      const bar = el.querySelector('.vbar i');
      const num = el.querySelector('.vnum');
      const pct = M.clamp(val / (max || 100) * 100, 0, 100);
      bar.style.width = pct + '%';
      let txt;
      if (id === 'warmth') txt = p.temperature.toFixed(1) + '°';
      else txt = Math.round(val);
      num.textContent = txt;
      el.classList.toggle('low', pct < 25);
      el.classList.toggle('mid', pct >= 25 && pct < 50);
    };
    set('health', p.health, p.maxHealth);
    set('thirst', p.thirst);
    set('hunger', p.hunger);
    set('stamina', p.stamina);
    set('sanity', p.sanity);
    set('warmth', M.clamp((p.temperature - 31) / 8 * 100, 0, 100));
    const ox = $('v-oxygen');
    if (p.underwater || p.oxygen < p.maxOxygen - 1) {
      ox.classList.remove('hidden');
      const pct = p.oxygen / p.maxOxygen * 100;
      ox.querySelector('.vbar i').style.width = pct + '%';
      ox.querySelector('.vnum').textContent = Math.ceil(p.oxygen / p.maxOxygen * 100);
      ox.classList.toggle('low', pct < 30);
    } else ox.classList.add('hidden');

    const sub = game.submarine;
    const plane = game.plane;
    const depth = (p.mode === 'sub' && sub) ? Math.max(0, Math.round(-sub.y)) : (p.underwater ? Math.max(0, Math.round(p.depth || 0)) : 0);
    $('statusLine').textContent =
      '重量 ' + Math.round(p.carryWeight) + '/' + Math.round(p.capacity) +
      ' · 浮力 ' + (game.raft.buoyancy / 1000).toFixed(1) + 't' +
      ' · 電力 ' + Math.round(game.raft.stores.power) +
      ' · 儲水 ' + Math.round(game.raft.stores.water) +
      (game.boat ? ' · 快艇' : '') +
      (game.shelters && game.shelters.length ? ' · 庇護所 ' + game.shelters.length : '') +
      (p.mode === 'plane' && plane ? ' · 戰鬥機 ' + Math.round(plane.y) + 'm' : '') +
      (p.mode === 'sub' ? ' · 潛水艇 ' + depth + 'm' : (depth > 0 ? ' · 深度 ' + depth + 'm' : ''));
    const subHud = $('subHud');
    if (subHud) {
      if (p.mode === 'sub' && sub) {
        subHud.classList.remove('hidden');
        const hpPct = M.clamp((sub.hp / (sub.maxHp || 220)) * 100, 0, 100);
        const spd = Math.round(Math.abs(sub.speed || 0) * 10) / 10;
        const vy = sub.vy || 0;
        const att = vy < -0.8 ? '下潛中' : vy > 0.8 ? '上浮中' : Math.abs(sub.speed || 0) > 0.2 ? '航行中' : '平穩';
        const dEl = $('subDepth'); if (dEl) dEl.textContent = depth + 'm';
        const hEl = $('subHp'); if (hEl) hEl.textContent = Math.round(hpPct) + '%';
        const sEl = $('subSpd'); if (sEl) sEl.textContent = spd.toFixed(1);
        const aEl = $('subAtt'); if (aEl) aEl.textContent = att;
        const bar = $('subHpBar'); if (bar) { bar.style.width = hpPct + '%'; bar.classList.toggle('warn', hpPct < 35); }
        const hint = $('subHint');
        if (hint) {
          const surface = OS.Waves ? OS.Waves.height(sub.x, sub.z) : 0;
          const canRecover = sub.y >= surface - 0.6;
          hint.textContent = depth > 60
            ? '深海高壓區：注意船體與上浮路線。' + (canRecover ? 'R 回收 · ' : '') + 'E 離開'
            : 'W/S 前進後退 · A/D 轉向 · Space 上浮 · C 下潛 · E 離開' + (canRecover ? ' · R 回收' : '');
        }
      } else subHud.classList.add('hidden');
    }
    const planeHud = $('planeHud');
    if (planeHud) {
      if (p.mode === 'plane' && plane) {
        planeHud.classList.remove('hidden');
        const hpPct = M.clamp((plane.hp / (plane.maxHp || 500)) * 100, 0, 100);
        const spd = Math.round(Math.abs(plane.speed || 0) * 10) / 10;
        const fuelPct = M.clamp(((plane.fuel || 0) / (plane.maxFuel || 100)) * 100, 0, 100);
        const att = plane.grounded ? '地面' : (plane.vy || 0) > 1.5 ? '爬升' : (plane.vy || 0) < -1.5 ? '下降' : Math.abs(plane.speed || 0) > 1 ? '巡航' : '待命';
        const aEl = $('planeAlt'); if (aEl) aEl.textContent = Math.round(Math.max(0, plane.y)) + 'm';
        const sEl = $('planeSpd'); if (sEl) sEl.textContent = spd.toFixed(1);
        const fEl = $('planeFuel'); if (fEl) fEl.textContent = Math.round(fuelPct) + '%';
        const tEl = $('planeAtt'); if (tEl) tEl.textContent = att;
        const bar = $('planeHpBar'); if (bar) { bar.style.width = hpPct + '%'; bar.classList.toggle('warn', hpPct < 35); }
        const hint = $('planeHint');
        if (hint) hint.textContent = fuelPct < 10 ? '燃料不足：請儘快降落。E 離開' : 'W/S 油門 · A/D 轉向 · Space 拉升 · C 俯衝 · Shift 加速 · E 離開';
      } else planeHud.classList.add('hidden');
    }
    const w = OS.Weather;
    $('objective').innerHTML = '☁ ' + w.target.name + ' · 風 ' + Math.round(w.windSpeed * 100) + '% · ' +
      (OS.World.islands.length ? '最近島嶼 ' + Math.round(OS.World.nearestIsland(p.pos.x, p.pos.z).dist) + 'm' : '');
    this.updateEconomy(game);
  },

  /* --------------------------------------------------------- 釣魚搏鬥 HUD */
  updateFishing(game) {
    const box = $('fishHud');
    if (!box) return;
    const f = game.fishing;
    if (!f || (f.state !== 'fight' && f.state !== 'bite')) {
      box.classList.add('hidden');
      document.body.classList.remove('fishing');
      this._lastFishState = 'idle';
      return;
    }
    box.classList.remove('hidden');
    // 搏鬥 HUD 已含的操作提示與 #prompt 互斥，避免兩塊在中下方疊住
    document.body.classList.add('fishing');
    const title = $('fhTitle'), ten = $('fhTension'), sta = $('fhStamina'), hint = $('fhHint');
    if (f.state === 'bite') {
      const strong = !!(OS.Mods && OS.Mods.active('bithint'));
      box.classList.toggle('biteStrong', strong);
      box.classList.add('bite');
      title.textContent = strong ? '⚓ 魚咬鉤了！快揚竿！' : '魚咬鉤了！';
      ten.style.width = '0%';
      sta.style.width = '100%';
      hint.textContent = strong
        ? '立刻按一下左鍵揚竿！剩餘 ' + Math.max(0, f.biteTimer || 0).toFixed(1) + ' 秒'
        : '立刻按一下左鍵揚竿';
      if (strong && this._lastFishState !== 'bite' && OS.Audio && OS.Audio.pickup) OS.Audio.pickup();
      this._lastFishState = 'bite';
      return;
    }
    box.classList.remove('bite', 'biteStrong');
    this._lastFishState = 'fight';
    if (f.fish) title.textContent = f.fish.species.name + ' · ' + f.fish.weight.toFixed(1) + 'kg';
    const t = M.clamp(f.tension || 0, 0, 1);
    ten.style.width = Math.round(t * 100) + '%';
    ten.className = t > 0.88 ? 'danger' : (t < 0.22 ? 'slack' : 'safe');
    sta.style.width = Math.round(M.clamp(f.fishStamina || 0, 0, 1) * 100) + '%';
    if (t >= 0.88) hint.textContent = '張力過高！放開左鍵，讓線鬆一點';
    else if (t < 0.22) hint.textContent = '線太鬆了，按住左鍵收線';
    else hint.textContent = '保持在綠色區間，魚的體力會快速下降';
  },

  /* --------------------------------------------------------- 金幣與任務追蹤 */
  updateEconomy(game) {
    if (!game || !game.prog) return;
    const P = OS.Progression;
    const coinEl = $('coinValue');
    if (coinEl) {
      const txt = String(game.prog.coins);
      if (coinEl.textContent !== txt) {
        coinEl.textContent = txt;
        const box = $('coinHud');
        if (box) { box.classList.remove('pulse'); void box.offsetWidth; box.classList.add('pulse'); }
      }
    }
    const sub = $('coinSub');
    if (sub) {
      const rs = P.rodStats(game.prog.rodTier);
      const rt = P.raftStats(game.prog.raftLevel);
      sub.textContent = '釣竿 Lv.' + rs.lv + ' · 木筏 Lv.' + game.prog.raftLevel + '（' + rt.name + '）' +
        (game.shelters && game.shelters.length ? ' · 庇護所 ' + game.shelters.length : '') +
        (game.prog.catalog ? ' · 收藏 ' + Object.keys(game.prog.catalog.owned || {}).length : '');
    }
    const info = P.questInfo(game);
    const title = $('questTitle'), desc = $('questDesc'), bar = $('questBar'),
      step = $('questStep'), rw = $('questReward'), track = $('questTrack');
    if (!title) return;
    if (info.done) {
      title.textContent = '所有目標完成';
      desc.textContent = '你已經把這片海變成自己的航道。繼續釣魚、擴建、航行，沒有終點。';
      bar.style.width = '100%';
      step.textContent = P.QUESTS.length + ' / ' + P.QUESTS.length;
      rw.textContent = '';
      track.classList.add('done');
    } else {
      track.classList.remove('done');
      title.textContent = info.q.title;
      desc.textContent = info.q.desc;
      bar.style.width = Math.round(info.ratio * 100) + '%';
      step.textContent = info.cur + ' / ' + info.max + '　（' + (info.index + 1) + '/' + info.total + '）';
      rw.textContent = '◈ ' + info.q.reward;
    }
  },
  flashQuest() {
    const el = $('questTrack');
    if (!el) return;
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1200);
  },

  updateCompass(game) {
    const deg = ((-game.player.yaw * 180 / Math.PI) % 360 + 360) % 360;
    $('compassStrip').style.transform = 'translateX(' + (170 - (deg + 360) * 4) + 'px)';
  },

  updateHotbar(game) {
    const p = game.player;
    $('hotbar').querySelectorAll('.slot').forEach(el => {
      const k = el.dataset.item;
      const i = parseInt(el.dataset.index, 10);
      const cnt = el.querySelector('.cnt');
      const isTool = k === 'rod' || k === 'spear' || k === 'harpoon' || k === 'hook';
      if (isTool) cnt.textContent = p.hasTool(k) ? '✓' : '—';
      else cnt.textContent = (p.inv[k] || 0) > 0 ? (p.inv[k]) : '';
      el.classList.toggle('empty', isTool ? !p.hasTool(k) : !(p.inv[k] > 0));
      el.classList.toggle('selected', i === game.hotIndex);
      el.classList.toggle('equipped', p.equip === k && p.hasTool(k));
    });
  },

  updateClock(game) {
    const t = game.dayTime;
    const hh = Math.floor(t * 24), mm = Math.floor((t * 24 % 1) * 60);
    const time = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    // 相位直接由太陽高度推導（與天空用同一公式），和畫面明暗保持一致
    const elev = Math.sin((t - 0.25) * Math.PI * 2);
    const rising = Math.cos((t - 0.25) * Math.PI * 2) >= 0;
    let phase, icon, cls;
    if (elev > 0.18) { phase = '白天'; icon = '☀'; cls = 'day'; }
    else if (elev < -0.10) { phase = '夜晚'; icon = '🌙'; cls = 'night'; }
    else if (rising) { phase = '清晨'; icon = '🌅'; cls = 'dawn'; }
    else { phase = '黃昏'; icon = '🌇'; cls = 'dusk'; }
    const el = $('clock');
    if (!el) return;
    el.className = cls;
    el.innerHTML = '<span class="cIcon">' + icon + '</span><span class="cDay">DAY ' + game.day + '</span>' +
      '<span class="cTime">' + time + '</span><span class="cPhase">' + phase + '</span>' +
      '<span class="cTrack"><i style="left:' + (t * 100).toFixed(1) + '%"></i></span>';
  },

  setHitFlash(on) {
    const el = $('crosshair');
    if (el) el.classList.toggle('hit', !!on);
  },
  hitMarker() {
    const el = $('hitMarker');
    if (!el) return;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  },
  // 使用物品時的螢幕回饋：快捷欄／背包按鈕閃一下，中央浮出物品名稱
  itemPulse(key) {
    const name = (window.OS && OS.ITEM_NAME && OS.ITEM_NAME[key]) || key;
    const host = $('hud') || document.body;
    const p = document.createElement('div');
    p.className = 'itemPulse';
    p.textContent = name;
    host.appendChild(p);
    setTimeout(() => p.remove(), 760);
    const slot = document.querySelector('#hotbar .slot[data-item="' + key + '"]');
    if (slot) {
      slot.classList.remove('used');
      void slot.offsetWidth;
      slot.classList.add('used');
      setTimeout(() => slot.classList.remove('used'), 260);
    }
    const quick = { water: 'btnDrink', food: 'btnEat', fishRaw: 'btnRaw', bandage: 'btnBandage', repairKit: 'btnRepairKit', depthCharge: 'btnDepthCharge' }[key];
    const btn = quick && $(quick);
    if (btn) {
      btn.classList.add('flash');
      setTimeout(() => btn.classList.remove('flash'), 300);
    }
  },
  updateShark(game) {
    const box = $('sharkHud');
    if (!box) return;
    const p = game.player;
    // 與左鍵優先攻擊用同一個裝備判定，HUD 顯示的就是真的打得到的目標
    const spec = game.attackSpec ? game.attackSpec() : { range: 26, minDot: 0.78 };
    const best = game.sharkInSight ? game.sharkInSight(spec.range, spec.minDot) : null;
    if (!best || p.mode === 'drive' || p.mode === 'ship') { box.classList.add('hidden'); return; }
    const bd = M.dist(p.pos.x, p.pos.z, best.pos.x, best.pos.z);
    box.classList.remove('hidden');
    $('sharkHp').style.width = Math.max(0, M.clamp(best.hp, 0, 100)) + '%';
    $('sharkDist').textContent = Math.round(bd) + 'm';
  },

  /* --------------------------------------------------------------- 小地圖 */
  drawMinimap(game) {
    const c = $('minimap'), ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    const p = game.player;
    ctx.clearRect(0, 0, W, H);
    const R = 170;                       // 顯示半徑（公尺）
    const s = (W / 2) / R;
    const cx = W / 2, cy = H / 2;
    const px = p.pos.x, pz = p.pos.z;

    // 背景
    const grd = ctx.createRadialGradient(cx, cy, 6, cx, cy, W / 2);
    grd.addColorStop(0, 'rgba(8,30,44,0.92)');
    grd.addColorStop(1, 'rgba(3,12,20,0.96)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(cx, cy, W / 2 - 2, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, W / 2 - 3, 0, Math.PI * 2); ctx.clip();

    // 環
    ctx.strokeStyle = 'rgba(90,200,230,0.14)';
    for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx, cy, (W / 2) * i / 3, 0, Math.PI * 2); ctx.stroke(); }

    const map = (wx, wz) => [cx + (wx - px) * s, cy + (wz - pz) * s];

    // 島嶼
    for (const isl of OS.World.islands) {
      const [x, y] = map(isl.x, isl.z);
      const r = isl.radius * s;
      ctx.beginPath(); ctx.arc(x, y, Math.max(r, 2), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(74,110,60,0.75)'; ctx.fill();
      ctx.strokeStyle = 'rgba(190,220,170,0.35)'; ctx.stroke();
    }
    // 站點
    for (const site of OS.World.sites) {
      const [x, y] = map(site.x, site.z);
      ctx.fillStyle = '#ffcf6b';
      ctx.fillRect(x - 3, y - 3, 6, 6);
    }
    // 海底遺骸
    if (OS.World.wrecks) {
      const wc = (game.prog && game.prog.wreckCodex) ? game.prog.wreckCodex : {};
      for (const w of OS.World.wrecks) {
        const rec = wc[w.id];
        const [x, y] = map(w.x, w.z);
        ctx.fillStyle = rec && rec.looted ? 'rgba(120,170,190,0.35)' : (rec && rec.discovered ? 'rgba(90,220,255,0.85)' : 'rgba(255,190,90,0.85)');
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 島嶼地產
    if (OS.World.properties) {
      const owned = (game.prog && game.prog.islandProps) ? game.prog.islandProps : {};
      for (const pr of OS.World.properties) {
        const [x, y] = map(pr.x, pr.z);
        const isOwned = !!owned[pr.id] || pr.owned;
        ctx.fillStyle = isOwned ? 'rgba(120,255,170,0.9)' : 'rgba(210,140,255,0.85)';
        ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
      }
    }
    // 漂流物
    ctx.fillStyle = 'rgba(150,200,220,0.5)';
    for (const d of game.debris.items) {
      if (d.collected) continue;
      const [x, y] = map(d.pos.x, d.pos.z);
      ctx.fillRect(x, y, 1.5, 1.5);
    }
    // 木筏
    const [rx, ry] = map(game.raft.center.x, game.raft.center.z);
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(-game.raft.tiltZ * 3);
    ctx.fillStyle = 'rgba(210,170,110,0.95)';
    const rw = Math.max(6, 14 * s * 4);
    ctx.fillRect(-rw / 2, -rw / 2, rw, rw);
    ctx.restore();

    // 海上庇護所
    for (const sh of game.shelters || []) {
      const [x, y] = map(sh.pos.x, sh.pos.z);
      const rr = Math.max(3, sh.stats.radius * s);
      ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fillStyle = sh.tier >= 7 ? 'rgba(255,214,120,0.92)' : 'rgba(120,220,255,0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(210,245,255,0.5)'; ctx.stroke();
      if (sh.tier >= 5) {
        ctx.beginPath(); ctx.arc(x, y, rr + 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,214,120,0.3)'; ctx.stroke();
      }
    }

    // 鯊魚
    for (const sh of game.sharks) {
      if (sh.dead) continue;
      const [x, y] = map(sh.pos.x, sh.pos.z);
      ctx.beginPath(); ctx.arc(x, y, sh.scale * 2.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,70,70,0.9)'; ctx.fill();
    }
    // 船
    const boats = game.boats && game.boats.length ? game.boats : (game.boat ? [game.boat] : []);
    for (const b of boats) {
      if (!b) continue;
      const [x, y] = map(b.pos.x, b.pos.z);
      const active = game.boat === b;
      ctx.fillStyle = active ? '#7fe6ff' : 'rgba(127,230,255,0.7)';
      ctx.fillRect(x - 2, y - 2, 4, 4);
      if (active) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.strokeRect(x - 3, y - 3, 6, 6); }
    }
    // 漂流者
    if (game.drifter) {
      const [x, y] = map(game.drifter.pos.x, game.drifter.pos.z);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = game.drifter.kind === 'trader' ? '#ffd36e' : '#ff7b6b';
      ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
    // 潛水艇
    if (game.submarine) {
      const [x, y] = map(game.submarine.x, game.submarine.z);
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(40,30,10,0.8)'; ctx.stroke();
    }
    // 戰鬥機
    if (game.plane) {
      const [x, y] = map(game.plane.x, game.plane.z);
      ctx.fillStyle = '#ff8a5c';
      ctx.beginPath();
      ctx.moveTo(x, y - 4); ctx.lineTo(x + 3.5, y + 3); ctx.lineTo(x, y + 1.5); ctx.lineTo(x - 3.5, y + 3);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,10,0.8)'; ctx.stroke();
    }
    // 玩家箭頭
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-game.player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.restore();
    ctx.restore();

    // N
    ctx.fillStyle = 'rgba(160,220,240,0.85)';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 14);
  },

  /* ------------------------------------------------------------ 本機完整版 */
  selectedQuality() {
    const g = this.game;
    const q = (g && g.quality) || ($('quality') && $('quality').value) || 'medium';
    return (OS.Auth && OS.Auth.capQuality) ? OS.Auth.capQuality(q) : q;
  },

  // 開始選單與暫停「畫面設定」的畫質下拉同步；遊戲中可直接熱切換
  changeQuality(q) {
    if (!q) return;
    ['quality', 'qualityPause'].forEach(id => { const el = $(id); if (el) el.value = q; });
    if (this.game && this.game.started && OS.Renderer && typeof OS.Renderer.setQuality === 'function') {
      OS.Renderer.setQuality(q);
      this.game.quality = q;
      this.toast('畫質已切換為「' + (OS.Renderer.q.label || q) + '」。', 'good');
      if (OS.Mods) OS.Mods.apply();
      if (this.open === 'mods') this.renderMods();
    }
  },

  applyQualityCap() {
    const order = ['eco', 'low', 'medium', 'high', 'ultra', 'cinematic', 'rtx'];
    ['quality', 'qualityPause'].forEach(id => {
      const sel = $(id);
      if (!sel) return;
      Array.from(sel.options).forEach((opt) => {
        opt.disabled = false;
        opt.title = '本機完整版：全部畫質皆可使用';
      });
      if (order.indexOf(sel.value) < 0) sel.value = 'medium';
    });
    const hint = $('qualityHint');
    if (hint) hint.textContent = '本機完整版：7 段畫質全部可用，包含「RTX 超真實」。';
  },

  // 手機「修復船底」：附近有受損模組時才顯示，避免佔畫面
  updateTouchRepair(game) {
    const btn = $('touchRepair');
    if (!btn) return;
    const r = game && game.raft;
    if (!r || !r.allInstances || !game.player || (game.dungeon && game.dungeon.active)) {
      btn.classList.add('hidden');
      document.body.classList.remove('has-repair');
      return;
    }
    const p = game.player.pos;
    let near = false;
    for (const inst of r.allInstances()) {
      if (!inst.maxHp || inst.hp >= inst.maxHp - 0.5) continue;
      const w = r.worldPos(inst.gx, inst.gz, 0);
      if (M.dist(p.x, p.z, w.x, w.z) <= 14) { near = true; break; }
    }
    btn.classList.toggle('hidden', !near);
    btn.classList.toggle('no', (game.player.inv.wood || 0) < 1);
    // 修復鈕出現時讓左下訊息往右錯開，不遮住按鈕
    document.body.classList.toggle('has-repair', near);
  },

  /* ------------------------------------------------------ 航點（獨立存放） */
  // 航點不是開關而是座標，不能進 Mods.state，改用獨立 key
  loadWaypoint() {
    try {
      const raw = localStorage.getItem('os_mods_waypoint_v1');
      const w = raw ? JSON.parse(raw) : null;
      this.waypoint = (w && Number.isFinite(w.x) && Number.isFinite(w.z)) ? w : null;
    } catch (e) { this.waypoint = null; }
    return this.waypoint;
  },
  setWaypoint(x, y, z, label) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    this.waypoint = { x, y: Number.isFinite(y) ? y : 0, z };
    try { localStorage.setItem('os_mods_waypoint_v1', JSON.stringify(this.waypoint)); } catch (e) { /* 忽略 */ }
    this.toast((label ? label + ' ' : '') + '航點已設定：' + x.toFixed(0) + ', ' + z.toFixed(0), 'good');
    OS.Audio.ui();
  },
  toggleWaypoint(game) {
    if (!game || !game.player) return;
    if (this.waypoint) {
      this.waypoint = null;
      try { localStorage.removeItem('os_mods_waypoint_v1'); } catch (e) { /* file:// 可能不允許 */ }
      this.toast('航點已清除。', 'info');
    } else {
      const p = game.player.pos;
      this.waypoint = { x: p.x, y: p.y, z: p.z };
      try { localStorage.setItem('os_mods_waypoint_v1', JSON.stringify(this.waypoint)); } catch (e) { /* 忽略 */ }
      this.toast('航點已記錄：' + p.x.toFixed(0) + ', ' + p.z.toFixed(0), 'good');
    }
    OS.Audio.ui();
  },

  /* ------------------------------------------------------ 模組資訊 HUD */
  // 工具／效能／小工具模組的顯示全部集中在這裡，開關即時生效
  updateModHud(game) {
    if (!OS.Mods || !game || !game.player) return;
    const on = id => OS.Mods.active(id);
    const wrap = $('modHud'), info = $('modInfo'), stats = $('modStats');
    if (!wrap || !info || !stats) return;
    const tool = on('coords') || on('clock') || on('compass') ||
      on('depthmeter') || on('speedometer') || on('windreader') || on('waypoint') || on('catchStats') || on('boatMarker');
    const perf = on('frametime') || on('drawcalls') || on('entities') || on('memory');
    wrap.classList.toggle('hidden', !tool && !perf);
    info.classList.toggle('hidden', !tool);
    stats.classList.toggle('hidden', !perf);

    if (tool) {
      const p = game.player, pos = p.pos;
      const lines = [];
      if (on('coords')) {
        const chunk = OS.CELL || 2;
        lines.push('<b>XYZ</b> ' + pos.x.toFixed(1) + ' / ' + pos.y.toFixed(1) + ' / ' + pos.z.toFixed(1) +
          ' <span class="hi">[chunk ' + Math.floor(pos.x / (chunk * 8)) + ',' + Math.floor(pos.z / (chunk * 8)) + ']</span>');
      }
      if (on('clock')) {
        const mins = Math.floor(game.dayTime * 1440) % 1440;
        const hh = String(Math.floor(mins / 60)).padStart(2, '0');
        const mm = String(mins % 60).padStart(2, '0');
        const w = OS.Weather;
        lines.push('<b>DAY ' + game.day + '</b> ' + hh + ':' + mm + ' · ☁ ' + (w.cur.name || w.target.name || '—'));
      }
      if (on('compass')) {
        const deg = ((-p.yaw * 180 / Math.PI) % 360 + 360) % 360;
        const names = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
        const dir = names[Math.round(deg / 45) % 8];
        lines.push('<b>方位</b> ' + dir + ' ' + Math.round(deg) + '°');
      }
      const dirNames = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
      if (on('depthmeter')) {
        lines.push('<b>深度</b> ' + (pos.y >= 0
          ? '海拔 ' + pos.y.toFixed(1) + ' m'
          : '水深 ' + Math.max(0, -pos.y).toFixed(1) + ' m'));
      }
      if (on('speedometer')) {
        lines.push('<b>航速</b> ' + Math.max(0, game._raftSpeed || 0).toFixed(1) + ' m/s · 風力 ' +
          Math.round((OS.Weather.windSpeed || 0) * 100) + '%');
      }
      if (on('windreader')) {
        const w = OS.Weather;
        const deg = ((Math.atan2(w.windDir.x, -w.windDir.z) * 180 / Math.PI) % 360 + 360) % 360;
        lines.push('<b>風向</b> ' + dirNames[Math.round(deg / 45) % 8] + ' ' + Math.round(deg) + '° · ' +
          (w.windSpeed || 0).toFixed(2) + ' · 雨 ' + Math.round((w.cur.rain || 0) * 100) + '%');
      }
      if (on('waypoint')) {
        if (this.waypoint === undefined) this.loadWaypoint();
        const wp = this.waypoint;
        if (!wp) lines.push('<b>航點</b> <span class="hi">按 P 標記目前位置</span>');
        else {
          const dx = wp.x - pos.x, dz = wp.z - pos.z;
          const deg = ((Math.atan2(dx, -dz) * 180 / Math.PI) % 360 + 360) % 360;
          lines.push('<b>航點</b> ' + Math.hypot(dx, dz).toFixed(0) + ' m ' +
            dirNames[Math.round(deg / 45) % 8] + ' ' + Math.round(deg) + '°');
        }
      }
      if (on('catchStats')) {
        const counters = (game.prog && game.prog.counters) || {};
        const codex = (game.prog && game.prog.codex) || {};
        let best = 0;
        for (const id in codex) if (codex[id] && codex[id].best > best) best = codex[id].best;
        lines.push('<b>漁獲</b> ' + (counters.fishCaught || (game.stats && game.stats.fishCaught) || 0) +
          ' 尾 · 最大 ' + best.toFixed(1) + ' kg · 圖鑑 ' + (counters.codexFound || Object.keys(codex).length) + ' 種');
      }
      if (on('boatMarker')) {
        const boats = game.boats && game.boats.length ? game.boats : (game.boat ? [game.boat] : []);
        if (!boats.length) lines.push('<b>船隻</b> <span class="hi">目前沒有船隻</span>');
        else {
          for (let bi = 0; bi < boats.length; bi++) {
            const b = boats[bi]; if (!b) continue;
            const dx = b.pos.x - pos.x, dz = b.pos.z - pos.z;
            const dist = Math.hypot(dx, dz);
            const deg = ((Math.atan2(dx, -dz) * 180 / Math.PI) % 360 + 360) % 360;
            const dir = dirNames[Math.round(deg / 45) % 8];
            const nm = (b.spec().name || '小船');
            const active = game.boat === b ? ' <span class="hi">[目前]</span>' : '';
            lines.push('<b>船' + (bi + 1) + '</b> ' + nm + ' · ' + dist.toFixed(0) + 'm ' + dir + active);
          }
        }
      }
      info.innerHTML = lines.join('\n');
    }

    if (perf) {
      const lines = [];
      const f = this._fpsValue || 0;
      if (on('frametime')) {
        const avg = this._fpsMsAvg || 0;
        const worst = this._fpsMsWorst || 0;
        lines.push('<b>幀時間</b> ' + avg.toFixed(1) + ' ms <span class="hi">峰 ' + worst.toFixed(1) + '</span>');
      }
      if (on('drawcalls')) {
        const r = OS.Renderer;
        lines.push('<b>繪製</b> ' + (r.stats ? r.stats.draws : '—') + ' calls · 三角 ' +
          (r.stats ? (r.stats.tris / 1000).toFixed(1) + 'k' : '—'));
      }
      if (on('entities')) {
        const parts = [
          '鯊 ' + (game.sharks ? game.sharks.length : 0),
          '魚 ' + (game.fish ? game.fish.length : 0),
          '鳥 ' + (game.birds && game.birds.list ? game.birds.list.length : 0),
          '漂 ' + (game.debris && game.debris.items ? game.debris.items.length : 0)
        ];
        const pr = OS.Renderer && OS.Renderer.particles;
        lines.push('<b>實體</b> ' + parts.join(' ') + ' · 粒 ' + (pr ? pr.list.length : 0));
      }
      if (on('memory')) {
        const mem = performance.memory;
        lines.push('<b>記憶體</b> ' + (mem ? (mem.usedJSHeapSize / 1048576).toFixed(0) + ' / ' +
          (mem.jsHeapSizeLimit / 1048576).toFixed(0) + ' MB' : '瀏覽器不支援'));
      }
      stats.innerHTML = lines.join('\n');
    }
  },

  // FPS 顯示（由「FPS 顯示」模組控制）；統計始終累積，供其他效能模組讀取
  updateFpsMeter(on) {
    const el = $('fpsMeter');
    if (el) el.classList.toggle('hidden', !on);
    this._fpsOn = !!on;
  },
  tickFps(dt, game) {
    const el = $('fpsMeter');
    const ms = Math.min(500, dt * 1000);
    this._fpsAcc = (this._fpsAcc || 0) + dt;
    this._fpsFrames = (this._fpsFrames || 0) + 1;
    this._fpsMsSum = (this._fpsMsSum || 0) + ms;
    this._fpsMsPeak = Math.max(this._fpsMsPeak || 0, ms);
    if (this._fpsAcc >= 0.5) {
      this._fpsValue = Math.round(this._fpsFrames / this._fpsAcc);
      this._fpsMsAvg = this._fpsMsSum / this._fpsFrames;
      this._fpsMsWorst = this._fpsMsPeak;
      if (el && this._fpsOn) {
        el.textContent = this._fpsValue + ' FPS · ' + this._fpsMsAvg.toFixed(1) + ' ms';
      }
      this._fpsAcc = 0; this._fpsFrames = 0; this._fpsMsSum = 0; this._fpsMsPeak = 0;
    }
  },

  onAuthChanged() {
    const badge = $('tierBadge');
    if (badge) { badge.textContent = '完整版'; badge.className = 'tierBadge full'; }
    const authName = $('authName');
    if (authName) authName.textContent = '本機完整版';
    const hint = $('authHint');
    if (hint) hint.textContent = '無需登入：全部畫質與存檔功能已解鎖，進度只存這台裝置。';
    ['btnLogin', 'btnLogout'].forEach((id) => {
      const el = $(id);
      if (el) { el.hidden = true; el.classList.add('hidden'); }
    });
    const accountBtn = $('btnAccount');
    if (accountBtn) { accountBtn.hidden = false; accountBtn.classList.remove('hidden'); }
    // 世界的新增／讀取都改由「世界選單」處理，首頁只保留開始漂流入口
    ['btnLoad', 'btnNew'].forEach((id) => {
      const el = $(id);
      if (el) { el.hidden = true; el.classList.add('hidden'); }
    });
    const start = $('btnStart');
    if (start) {
      const label = start.querySelector('span'), tag = start.querySelector('b');
      if (label) label.textContent = '開始漂流';
      if (tag) tag.textContent = 'WORLD';
    }
    const saveBtn = $('btnSave');
    if (saveBtn) { saveBtn.disabled = false; saveBtn.title = '將進度儲存到這台裝置'; }
    const pause = $('pauseAccount');
    if (pause) pause.textContent = '本機完整版 · 進度只存這台裝置';
    this.applyQualityCap();
    const ver = $('appVersion');
    if (ver) ver.textContent = OS.VERSION || '5.0';
    this.renderProgress();
  },

  openAccount() {
    this.openProgress();
  },

  escapeHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },

  copyText(text, okMsg) {
    const done = () => this.toast(okMsg || '已複製。', 'good');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(text)).then(done, () => this._copyFallback(text, done));
    } else this._copyFallback(text, done);
  },
  _copyFallback(text, done) {
    const ta = document.createElement('textarea');
    ta.value = String(text);
    ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (_) { this.toast('複製失敗，請手動選取。', 'bad'); }
    document.body.removeChild(ta);
  },

  renderAccount() {
    const card = $('accountCard');
    const hint = $('accountHint');
    let data = null;
    try { data = OS.Save.read(); } catch (e) {}
    const savedAt = data && data.savedAt
      ? new Date(data.savedAt).toLocaleString('zh-TW', { hour12: false }) : '尚未儲存';
    const day = data && data.day ? 'DAY ' + data.day : '尚無進度';
    if (card) {
      card.innerHTML = `<div class="accountAvatar">◈</div>
        <div class="accountMeta">
          <div class="accountName">本機完整版 <span class="tierBadge full">完整版</span></div>
          <div class="small">無帳號 · 無雲端 · 所有功能已解鎖</div>
        </div>
        <div class="accountSync"><span>最後儲存</span><b>${this.escapeHtml(savedAt)}</b></div>`;
    }
    if (hint) hint.textContent = '目前進度：' + day + '。用「進度與世界」面板複製進度代碼或切換世界。';
  },

  /* ------------------------------------------------------------ 進度與世界 */
  bindProgress() {
    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
    on('btnCodeNormal', () => { this.makeCode(false); });
    on('btnCodeCheat', () => { this.makeCode(true); });
    on('btnCodeCopy', () => {
      const ta = $('progressCode');
      if (!ta || !ta.value.trim()) { this.toast('請先產生或貼上進度代碼。', 'bad'); return; }
      this.copyText(ta.value.trim(), '進度代碼已複製，可貼到其他裝置。');
    });
    on('btnCodePaste', () => this.pasteCode());
    on('btnCodePreview', async () => {
      const ta = $('progressCode');
      const info = $('progressCodeInfo');
      if (!ta || !ta.value.trim() || !info) return;
      info.textContent = '解析中…';
      const pv = OS.SaveCode ? await OS.SaveCode.preview(ta.value.trim()) : null;
      info.textContent = pv
        ? '預覽：第 ' + pv.day + ' 天 · ◈ ' + pv.coins + ' 金幣 · ' + (pv.cheat ? '作弊進度' : '一般進度') + '。'
        : '這串代碼看起來不完整或已被修改。';
    });
    on('btnSeedApply', () => this.applyWorldSettings());
    on('btnSeedRandom', () => {
      const el = $('worldSeed');
      if (el) { el.value = OS.Save.randomSeed(); this.applySeed(); }
    });
    on('btnOpenWorlds', () => this.openWorldMenu());
    on('btnMenuCreate', () => this.createWorldFromMenu());
    on('btnMenuPreview', async () => {
      const ta = $('newWorldCode'), info = $('newWorldInfo');
      if (!ta || !info) return;
      if (!ta.value.trim()) { info.textContent = '留空即建立全新世界；貼上進度代碼才會預覽。'; return; }
      info.textContent = '解析中…';
      const pv = OS.SaveCode ? await OS.SaveCode.preview(ta.value.trim()) : null;
      info.textContent = pv
        ? '預覽：第 ' + pv.day + ' 天 · ◈ ' + pv.coins + ' 金幣 · ' + (pv.cheat ? '作弊進度' : '一般進度') + ' · ' + OS.Save.worldTypeName(pv.world && pv.world.type) + '。'
        : '這串代碼看起來不完整或已被修改。';
    });
    on('btnCheatApply', () => {
      const set = (id, k) => { const el = $(id); if (el) OS.Cheats.setValue(k, el.value); };
      set('cfgCoins', 'customCoins'); set('cfgRes', 'customRes');
      set('cfgTime', 'time'); set('cfgSpeed', 'speed');
      OS.Cheats.applyNow();
      this.toast('外掛數值已套用。', 'good');
    });
    const ct = $('cfgTime');
    if (ct) ct.addEventListener('input', () => {
      const v = Number(ct.value);
      const hh = Math.floor(v * 24), mm = Math.floor((v * 24 - hh) * 60);
      const lab = $('cfgTimeVal');
      if (lab) lab.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    });
  },

  openProgress() {
    this.renderProgress();
    this.show('progress');
  },

  renderProgress() {
    const ver = $('appVersion');
    if (ver) ver.textContent = OS.VERSION || '5.0';
    const reg = OS.Save.registry();
    const cur = reg.slots[reg.current];
    const currentName = $('currentWorldName');
    if (currentName) currentName.textContent = cur.name;
    const seed = $('worldSeed');
    if (seed) seed.value = cur.seed || (this.game && this.game.world && this.game.world.seed) || 0;
    const currentType = OS.Save.worldType(
      (this.game && this.game.world && this.game.world.type) || cur.type || 'standard'
    );
    const worldType = $('worldType');
    if (worldType) worldType.value = currentType;
    const newType = $('menuWorldType');
    if (newType) newType.value = currentType;
    const cfg = (id, v) => { const el = $(id); if (el) el.value = v; };
    if (OS.Cheats) {
      cfg('cfgCoins', OS.Cheats.values.customCoins);
      cfg('cfgRes', OS.Cheats.values.customRes);
      cfg('cfgTime', OS.Cheats.values.time);
      cfg('cfgSpeed', OS.Cheats.values.speed);
      const t = $('cfgTimeVal');
      if (t) {
        const v = OS.Cheats.values.time, hh = Math.floor(v * 24), mm = Math.floor((v * 24 - hh) * 60);
        t.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
      }
    }
    const cheatEnabled = !!(OS.Cheats && (OS.Cheats.any() || cur.cheat));
    const cNormal = $('btnCodeNormal'), cCheat = $('btnCodeCheat');
    // 作弊世界不再出現無作弊按鈕；作弊按鈕只在啟用外掛或已標記作弊後出現
    if (cNormal) {
      cNormal.disabled = !!cur.cheat;
      cNormal.classList.toggle('hidden', !!cur.cheat);
    }
    if (cCheat) {
      cCheat.disabled = false;
      cCheat.classList.toggle('hidden', !cheatEnabled);
    }
    const info = $('progressCodeInfo');
    if (info) {
      info.textContent = cur.cheat
        ? '目前是作弊世界：只會自動產生作弊進度代碼，不能再產生無作弊代碼。'
        : (cheatEnabled
          ? '已啟用外掛，這個世界即將標記為作弊進度；只會自動產生作弊代碼。'
          : '一般世界：已自動填入無作弊進度代碼，可直接複製到其他裝置。');
    }
    this.refreshProgressCode(true);
  },

  worldDay(i) {
    const s = OS.Save.read(i);
    return s && s.day ? s.day : 1;
  },

  async makeCode(cheat, quiet) {
    const silent = quiet === true;
    if (this.game && this.game.started) this.game.save(silent);
    const reg = OS.Save.registry();
    const ta = $('progressCode');
    const info = $('progressCodeInfo');
    if (ta) ta.value = '產生中…';
    if (info) info.textContent = '正在壓縮並產生進度代碼…';
    let code = null;
    try { code = await OS.Save.exportCode(reg.current, !!cheat); }
    catch (e) { OS.log('exportCode failed: ' + (e && e.message), 'error'); }
    if (!code || !ta) {
      if (ta) ta.value = '';
      if (!silent) this.toast('目前世界還沒有進度可產生代碼，請先開始遊戲並儲存一次。', 'bad');
      return null;
    }
    ta.value = code;
    if (!silent) { ta.focus(); ta.select(); }
    if (info) {
      info.textContent = '已產生 ' + (cheat ? '作弊' : '無作弊') + '進度代碼（' + code.length + ' 字，壓縮＋128 位元檢查碼＋每段防竄改碼）。'
        + (cheat ? ' 貼到其他裝置會自動標記為作弊進度。' : ' 複製到其他裝置貼上即可繼續。');
    }
    if (!silent) this.toast('進度代碼已產生。', 'good');
    return code;
  },

  /* 建立／切換／貼上世界後，自動帶出該世界專屬的長進度代碼 */
  async refreshProgressCode(quiet) {
    const reg = OS.Save.registry();
    const cur = reg.slots[reg.current];
    const cheat = !!(cur.cheat || (OS.Cheats && OS.Cheats.any()));
    const code = await this.makeCode(cheat, quiet !== false);
    const ta = $('progressCode');
    const info = $('progressCodeInfo');
    if (ta && !ta.value.trim() && info) {
      info.textContent = '這是全新空白世界：開始遊戲並儲存一次後，就會自動產生這世界的進度代碼。';
    }
    return code;
  },

  /* 進度面板的代碼不會覆蓋已建立世界，只會帶到世界選單建立新世界 */
  pasteCode() {
    const ta = $('progressCode');
    const code = ta && ta.value.trim();
    if (!code) { this.toast('請先貼上進度代碼。', 'bad'); return; }
    const target = $('newWorldCode');
    if (target) target.value = code;
    this.openWorldMenu();
    this.toast('已把代碼帶入「建立新世界」，選個名稱即可建立。', 'info');
  },

  applyWorldSettings() {
    const el = $('worldSeed');
    if (!el) return;
    const seed = el.value | 0;
    const typeEl = $('worldType');
    const type = OS.Save.worldType(typeEl ? typeEl.value : 'standard');
    const reg = OS.Save.registry();
    const i = reg.current;
    OS.Save.setSeed(i, seed);
    OS.Save.setWorldType(i, type);
    const s = OS.Save.read(i);
    if (s) {
      s.world = s.world || {};
      s.world.seed = seed;
      s.world.type = type;
      OS.Save.write(s, i);
    }
    if (this.game && this.game.started) {
      this.game.world.type = type;
      // 不用 forceNew：只換地形，建造與進度都要保留
      this.game.applyWorld(i, false);
    }
    this.renderProgress();
    const name = OS.Save.worldTypeName(type);
    this.toast('世界代碼與型態（' + name + '）已套用，地形已重新生成，建造與進度保留。', 'good');
  },

  switchWorld(i) {
    if (this.game && this.game.started) this.game.save();
    OS.Save.setSlot(i);
    if (this.game && this.game.started) this.game.applyWorld(i, false);
    else this.onAuthChanged();
    this.renderProgress();
  },

  copyWorld(from) {
    const reg = OS.Save.registry();
    if (!reg.slots[from].hasSave) { this.toast('這個世界還沒有進度。', 'bad'); return; }
    let to = -1;
    for (let i = 0; i < reg.slots.length; i++) if (i !== from && !reg.slots[i].hasSave) { to = i; break; }
    if (to < 0) { this.toast('已經沒有空白世界可以複製過去了。', 'bad'); return; }
    const name = prompt('複製到空白世界，要叫什麼名字？', reg.slots[from].name + ' 副本');
    if (name == null) return;
    if (!OS.Save.duplicate(from, to)) { this.toast('複製失敗。', 'bad'); return; }
    OS.Save.rename(to, name);
    this.renderProgress();
    this.toast('存檔已複製到世界 ' + (to + 1) + '。', 'good');
  },

  deleteWorld(i) {
    const reg = OS.Save.registry();
    if (!reg.slots[i].hasSave) { this.toast('這個世界是空白的。', 'info'); return; }
    if (!confirm('確定刪除世界 ' + (i + 1) + '「' + reg.slots[i].name + '」的存檔嗎？此動作無法還原。')) return;
    OS.Save.clear(i);
    if (this.game && this.game.started && reg.current === i) this.game.applyWorld(i, true);
    this.renderProgress();
    this.onAuthChanged();
    this.toast('世界 ' + (i + 1) + ' 的存檔已刪除。', 'good');
  },

  /* ------------------------------------------------------------ 世界選單 */
  hasAnyWorld() {
    const reg = OS.Save.registry();
    return reg.slots.some(s => s.hasSave || s.created);
  },

  openWorldMenu() {
    this.renderWorldMenu();
    this.show('worlds');
  },

  renderWorldMenu() {
    const reg = OS.Save.registry();
    const list = $('menuWorldList');
    if (list) {
      const created = reg.slots.filter(s => s.hasSave || s.created);
      if (!created.length) {
        list.innerHTML = '<div class="worldMenuEmpty">還沒有任何世界。在下面填名稱（或貼上進度代碼）建立第一個世界吧。</div>';
      } else {
        list.innerHTML = created.map(s => {
          const active = s.index === reg.current;
          const when = s.updated ? new Date(s.updated).toLocaleDateString('zh-TW') : '—';
          const day = s.hasSave ? this.worldDay(s.index) : 1;
          return `<div class="worldRow${active ? ' active' : ''}">
            <div class="worldInfo"><b>${s.index + 1}. ${this.escapeHtml(s.name)}</b>
              <span>DAY ${day} · 種子 ${s.seed || '未設定'} · ${OS.Save.worldTypeName(s.type)} · ${when}</span>
              ${s.cheat ? '<em class="cheatTag">作弊進度</em>' : ''}
            </div>
            <div class="worldBtns">
              <button data-m="enter" data-i="${s.index}">${active && this.game && this.game.started ? '目前' : '進入'}</button>
              <button data-m="rename" data-i="${s.index}">重新命名</button>
              <button data-m="delete" data-i="${s.index}">刪除</button>
            </div>
          </div>`;
        }).join('');
      }
      list.onclick = (e) => {
        const b = e.target.closest('[data-m]');
        if (!b) return;
        const i = Number(b.dataset.i);
        if (b.dataset.m === 'enter') this.enterWorld(i);
        else if (b.dataset.m === 'rename') this.renameWorldFromMenu(i);
        else if (b.dataset.m === 'delete') this.deleteWorldFromMenu(i);
      };
    }
    const nameEl = $('newWorldName');
    if (nameEl && !nameEl.value.trim()) nameEl.value = '新航程';
    const typeEl = $('menuWorldType');
    if (typeEl) typeEl.value = OS.Save.worldType((this.game && this.game.world && this.game.world.type) || reg.slots[reg.current].type || 'standard');
    const info = $('newWorldInfo');
    const codeEl = $('newWorldCode');
    if (info) info.textContent = codeEl && codeEl.value.trim()
      ? '已貼上進度代碼：建立時會以代碼內容為準，名稱仍可自行輸入。'
      : '留空代碼會建立全新世界，地形由上面的型態與種子決定。';
  },

  renameWorldFromMenu(i) {
    const reg = OS.Save.registry();
    if (!reg.slots[i] || !(reg.slots[i].hasSave || reg.slots[i].created)) return;
    const name = prompt('輸入世界名稱：', reg.slots[i].name);
    if (name == null) return;
    OS.Save.rename(i, name);
    OS.Save.markCreated(i);
    this.renderWorldMenu();
    this.onAuthChanged();
    this.toast('世界已重新命名。', 'good');
  },

  enterWorld(i) {
    const reg = OS.Save.registry();
    if (!reg.slots[i] || !(reg.slots[i].hasSave || reg.slots[i].created)) {
      this.toast('請先建立世界。', 'bad'); return;
    }
    OS.Save.setSlot(i);
    this.closeAll();
    if (this.game && this.game.started) this.game.applyWorld(i, false);
    else this.game.start(this.selectedQuality(), true);
  },

  deleteWorldFromMenu(i) {
    const reg = OS.Save.registry();
    if (!reg.slots[i] || !(reg.slots[i].hasSave || reg.slots[i].created)) return;
    if (this.game && this.game.started && reg.current === i) {
      this.toast('請先按「返回主選單」再刪除正在遊玩的世界。', 'bad'); return;
    }
    if (!confirm('確定刪除世界「' + reg.slots[i].name + '」嗎？此動作無法還原。')) return;
    OS.Save.clear(i);
    this.renderWorldMenu();
    this.onAuthChanged();
    this.toast('世界已刪除，可以重新建立。', 'good');
  },

  async createWorldFromMenu() {
    const btn = $('btnMenuCreate');
    const btnText = btn ? btn.textContent : '';
    try {
      if (btn) { btn.disabled = true; btn.textContent = '建立中…'; }
      const reg = OS.Save.registry();
      let slot = -1;
      for (let i = 0; i < reg.slots.length; i++) {
        // 只找完全沒被建立過的空位，已存在世界永遠不會被覆蓋
        if (!reg.slots[i].hasSave && !reg.slots[i].created) { slot = i; break; }
      }
      if (slot < 0) { this.toast('世界已達上限，請先刪除一個再建立。', 'bad'); return; }
      const nameEl = $('newWorldName');
      const name = (nameEl && nameEl.value.trim()) || '新航程';
      const codeEl = $('newWorldCode');
      const code = codeEl && codeEl.value.trim();
      const typeEl = $('menuWorldType');
      const type = OS.Save.worldType(typeEl ? typeEl.value : 'standard');
      const seedEl = $('newWorldSeed');
      const seedRaw = seedEl && String(seedEl.value).trim();

      let imported = null;
      if (code) {
        this.toast('正在解析進度代碼…', 'info');
        let r;
        try { r = await OS.Save.importCode(code, slot); }
        catch (e) { r = { ok: false, error: (e && e.message) || '進度代碼無法讀取' }; }
        if (!r.ok) { this.toast(r.error || '進度代碼無法讀取。', 'bad'); return; }
        imported = r.save;
      } else {
        const seed = seedRaw ? (Number(seedRaw) | 0) : OS.Save.randomSeed();
        OS.Save.setSeed(slot, seed);
        OS.Save.setWorldType(slot, type);
      }

      OS.Save.rename(slot, name);
      OS.Save.markCreated(slot);
      // 進度代碼優先使用代碼內的世界型態/種子，避免被選單預設值覆蓋
      if (imported && imported.world) {
        if (Number.isFinite(imported.world.seed)) OS.Save.setSeed(slot, imported.world.seed | 0);
        if (imported.world.type) OS.Save.setWorldType(slot, OS.Save.worldType(imported.world.type));
      }
      OS.Save.setSlot(slot);

      this.closeAll();
      if (codeEl) codeEl.value = '';
      if (nameEl) nameEl.value = '';
      this.onAuthChanged();
      this.toast('已建立世界「' + name + '」（' + (code ? '使用進度代碼' : OS.Save.worldTypeName(type)) + '）。', 'good');

      if (this.game && this.game.started) {
        this.game.applyWorld(slot, !code);
      } else {
        await this.game.start(this.selectedQuality(), !!code);
      }
    } catch (e) {
      OS.log('createWorldFromMenu failed: ' + (e && e.message) + '\n' + (e && e.stack), 'error');
      this.toast('建立世界失敗：' + ((e && e.message) || '未知錯誤'), 'bad');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = btnText || '建立並進入世界'; }
    }
  },

  /* ------------------------------------------------------------------ 提示 */
  toast(msg, kind) {
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    box.appendChild(el);
    this.toastCount++;
    while (box.children.length > 6) box.removeChild(box.firstChild);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 450);
    }, 3800);
  },

  setPrompt(text) {
    const el = $('prompt');
    if (!text) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.innerHTML = text;
  },

  /* ------------------------------------------------------------------ 面板 */
  show(name) {
    if (name) this.setCleanView(false);
    ['build', 'craft', 'inv', 'help', 'start', 'pause', 'death', 'trade', 'market', 'upgrade', 'settings', 'codex', 'wiki', 'account', 'progress', 'worlds', 'hotbar', 'dungeon', 'mods', 'autoFisher', 'casino', 'phone', 'cityInterior'].forEach(n => {
      const el = $('panel-' + n) || $('screen-' + n);
      if (el) el.classList.add('hidden');
    });
    const el = $('panel-' + name) || $('screen-' + name);
    if (el) el.classList.remove('hidden');
    this.open = name;
    // 點擊面板的那一下不該同時被當成釣竿／武器輸入
    if (OS.Input) OS.Input.mouse.leftPressed = OS.Input.mouse.rightPressed = false;
    document.getElementById('hud').classList.toggle('dim', !!name);
    if (name) OS.Input.unlock();
    if (name !== 'phone') {
      this.phoneCameraFullscreen = false;
      document.body.classList.remove('phone-camera-fullscreen');
      const pp = $('panel-phone'); if (pp) pp.classList.remove('camera-fullscreen');
      const pv = $('phoneViewfinder'); if (pv) { pv.classList.add('hidden'); pv.classList.remove('fullscreen'); }
    }
  },
  closeAll() {
    if (this._phoneCamRaf) { cancelAnimationFrame(this._phoneCamRaf); this._phoneCamRaf = 0; }
    if (this._phoneRecording) this._stopPhoneRecording();
    this._phoneRecStart = 0;
    clearTimeout(this._phoneFocusT); this._phoneFocusT = 0; this._phoneAutoFocusAt = 0; this._phoneFocusPt = null; this._phoneFocusMode = 'auto';
    this.phoneCameraFullscreen = false;
    document.body.classList.remove('phone-camera-fullscreen');
    const phonePanel = $('panel-phone'); if (phonePanel) phonePanel.classList.remove('camera-fullscreen');
    const cross = $('crosshair'); if (cross) cross.style.opacity = '';
    const wasCityInterior = this.open === 'cityInterior';
    ['build', 'craft', 'inv', 'help', 'trade', 'market', 'upgrade', 'settings', 'codex', 'wiki', 'account', 'progress', 'worlds', 'hotbar', 'dungeon', 'mods', 'autoFisher', 'casino', 'phone', 'cityInterior'].forEach(n => {
      const el = $('panel-' + n) || $('screen-' + n);
      if (el) el.classList.add('hidden');
    });
    this.open = null;
    if (OS.Input) OS.Input.mouse.leftPressed = OS.Input.mouse.rightPressed = false;
    document.getElementById('hud').classList.remove('dim');
    const pv = $('phoneViewfinder'); if (pv) { pv.classList.add('hidden'); pv.classList.remove('fullscreen'); }
    if (wasCityInterior && this.game) { this.game.cityInterior = null; return; }
    // 從暫停選單開啟的面板：關閉後回到暫停選單，而不是卡在半透明的遊戲畫面
    if (this.game && this.game.started && this.game.paused) this.showPause(true);
    else if (!this.game || !this.game.started) this.showStart(true);
  },
  hideHUD(v) {
    $('hud').classList.toggle('hidden', v);
    const touch = $('touchUI');
    if (touch) touch.classList.toggle('hidden', v || !(OS.Input && OS.Input.touch.enabled));
  },

  // 用材料提前解除該圖冷卻：材料照常扣，冷卻只寫獨立 key
  unlockDungeonCooldown(mapId) {
    const game = this.game, dg = game && game.dungeon;
    if (!dg || !game.player) return;
    const cost = dg.unlockCost(mapId);
    if (dg.cooldownLeft(mapId) <= 0) { this.toast('這張地圖目前沒有冷卻。', 'info'); return; }
    if (!game.canAfford(cost)) {
      const need = Object.keys(cost).map(k => (OS.ITEM_NAME[k] || k) + ' ' + cost[k]).join('、');
      this.toast('材料不足，需要：' + need, 'bad');
      return;
    }
    game.pay(cost);
    dg.clearCooldown(mapId);
    OS.Audio.ui && OS.Audio.ui();
    const m = OS.DUNGEON_MAPS.find(x => x.id === mapId);
    this.toast((m ? m.name : mapId) + '已用材料提前解鎖！', 'good');
    this.renderDungeonMaps();
  },

  renderDungeonMaps() {
    const box = $('dgMaps');
    if (!box || !OS.DUNGEON_MAPS) return;
    const dg = this.game && this.game.dungeon;
    const g = this.game;
    const costText = cost => Object.keys(cost).map(k => (OS.ITEM_NAME[k] || k) + ' ' + cost[k]).join(' · ');
    box.innerHTML = OS.DUNGEON_MAPS.map(m => {
      const on = m.id === this.dungeonMap;
      const cd = dg ? dg.cooldownText(m.id) : '';
      const cost = m.unlockCost || {};
      const afford = g ? g.canAfford(cost) : false;
      const stars = '✦'.repeat(m.tier) + '✧'.repeat(5 - m.tier);
      const hex = c => '#' + c.map(v => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('');
      return `<div role="button" tabindex="0" class="dgMap ${on ? 'on' : ''} ${cd ? 'cool' : ''}" data-dgmap="${m.id}"
        style="--dgA:${hex(m.accent)};--dgB:${hex(m.torch)}">
        <span class="dgMapTop"><b>${m.name}</b><small>${m.en}</small></span>
        <span class="dgMapDesc">${this.escapeHtml(m.desc)}</span>
        <span class="dgMapDiff"><i>${stars}</i><small>難度 ×${m.difficulty}</small></span>
        <span class="dgMapCd">${cd ? '冷卻 ' + this.escapeHtml(cd) : '可進入'}</span>
        <span role="button" tabindex="0" class="dgUnlock ${afford ? '' : 'no'}" data-unlock="${m.id}" title="消耗材料立即解除冷卻">◈ 提前解鎖：${this.escapeHtml(costText(cost))}</span>
      </div>`;
    }).join('');
    // 更新進入按鈕文字，讓玩家一眼看到選中的地圖是否可打
    const btn = $('btnEnterDungeon');
    if (btn) {
      const chosen = OS.DUNGEON_MAPS.find(m => m.id === this.dungeonMap);
      const cd = dg && chosen ? dg.cooldownText(chosen.id) : '';
      btn.innerHTML = cd ? '冷卻中 ' + this.escapeHtml(cd) : '進入副本 <b>ENTER</b>';
      btn.classList.toggle('disabled', !!cd);
    }
  },

  // 每秒重新整理副本卡片冷卻倒數（不重建 DOM，避免焦點／hover 跳動）
  tickDungeonCooldowns(dt) {
    if (this.open !== 'dungeon') return;
    this._dgCdTick = (this._dgCdTick || 0) + dt;
    if (this._dgCdTick < 1) return;
    this._dgCdTick = 0;
    const dg = this.game && this.game.dungeon;
    if (!dg) return;
    const box = $('dgMaps');
    if (!box) return;
    box.querySelectorAll('[data-dgmap]').forEach(card => {
      const id = card.dataset.dgmap;
      const el = card.querySelector('.dgMapCd');
      const txt = dg.cooldownText(id);
      if (el) el.textContent = txt ? '冷卻 ' + txt : '可進入';
      card.classList.toggle('cool', !!txt);
      const unlock = card.querySelector('.dgUnlock');
      if (unlock) unlock.classList.toggle('no', !this.game.canAfford(dg.unlockCost(id)));
    });
    const chosen = OS.DUNGEON_MAPS && OS.DUNGEON_MAPS.find(m => m.id === this.dungeonMap);
    const cd = chosen ? dg.cooldownText(chosen.id) : '';
    const btn = $('btnEnterDungeon');
    if (btn) {
      btn.innerHTML = cd ? '冷卻中 ' + cd : '進入副本 <b>ENTER</b>';
      btn.classList.toggle('disabled', !!cd);
    }
  },

  openDungeon() {
    if (!this.game || !this.game.started) { this.toast('先開始遊戲，才能進入深淵副本。', 'info'); return; }
    if (this.game.dungeon && this.game.dungeon.active) { this.toast('已經在副本裡了。', 'info'); return; }
    OS.Audio.ui();
    this.renderDungeonMaps();
    this.show('dungeon');
  },

  openBuild() {
    this.renderBuild();
    this.show('build');
  },
  renderBuild() {
    const game = this.game, p = game.player;
    const tabs = $('buildTabs');
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.cat === this.buildTab));
    const grid = $('buildGrid');
    grid.innerHTML = '';
    const isGround = this.buildTab === '島嶼';
    const table = isGround ? (OS.GROUND_MODULES || {}) : OS.MODULES;
    for (const id in table) {
      const def = table[id];
      if (!isGround && def.cat !== this.buildTab) continue;
      const placeId = isGround ? OS.buildPlaceItem(id) : null;
      const placeLeft = placeId ? ((game.prog.catalog.stock || {})[placeId] || 0) : 0;
      const can = isGround ? OS.canPlaceGround(game, id) : game.canAfford(def.cost);
      const card = document.createElement('div');
      card.className = 'card' + (can ? '' : ' disabled');
      const costHtml = placeId
        ? `<div class="cost"><span class="${placeLeft > 0 ? 'ok' : 'no'}">商城額度 · 剩餘 ×${placeLeft}</span></div>`
        : `<div class="cost">${Object.keys(def.cost).map(k => `<span class="${(p.inv[k] || 0) >= def.cost[k] ? 'ok' : 'no'}">${OS.ITEM_NAME[k] || k} ${def.cost[k]}</span>`).join('')}</div>`;
      card.innerHTML = `<div class="cardTop"><b>${def.name}</b><span class="tag">${def.cat}</span></div>
        <p>${def.desc || ''}</p>${costHtml}`;
      card.addEventListener('click', () => {
        if (!can) { this.toast(OS.placeBlockReason(game, id) + '。', 'bad'); return; }
        if (game.beginBuild(id)) { this.closeAll(); OS.Audio.ui(); }
      });
      grid.appendChild(card);
    }
    $('buildHint').textContent = isGround
      ? '島嶼地面建造：左鍵放置 · R 旋轉 · 右鍵取消 · 2 m 格線吸附 · 需平坦地面'
      : '左鍵放置 · R 旋轉 · 右鍵取消 · 必須相鄰既有底座';
  },

  openCraft() {
    this.renderCraft();
    this.show('craft');
  },
  renderCraft() {
    const game = this.game, p = game.player;
    const grid = $('craftGrid');
    grid.innerHTML = '';
    for (const r of OS.RECIPES) {
      const owned = r.unique && p.hasTool(r.id);
      const benchOk = !r.bench || game.nearWorkbench();
      const can = game.canAfford(r.cost) && benchOk && !owned;
      const card = document.createElement('div');
      card.className = 'card' + (can ? '' : ' disabled') + (owned ? ' owned' : '');
      card.innerHTML = `<div class="cardTop"><b>${r.name}</b>${owned ? '<span class="tag ok">已擁有</span>' : r.bench ? '<span class="tag">需工作台</span>' : ''}</div>
        <p>${r.desc || ''}</p>
        <div class="cost">${Object.keys(r.cost).map(k => `<span class="${(p.inv[k] || 0) >= r.cost[k] ? 'ok' : 'no'}">${OS.ITEM_NAME[k] || k} ${r.cost[k]}</span>`).join('')}</div>`;
      card.addEventListener('click', () => {
        if (owned) return;
        if (!benchOk) { this.toast('需要靠近工作台。', 'bad'); return; }
        if (!can) { this.toast('材料不足。', 'bad'); return; }
        game.craft(r.id);
        this.renderCraft();
      });
      grid.appendChild(card);
    }
  },

  /* ------------------------------------------------------------ 自動釣魚機 */
  openAutoFisher(inst) {
    this.autoFisherInst = inst;
    this.renderAutoFisher();
    this.show('autoFisher');
  },
  renderAutoFisher() {
    const game = this.game, inst = this.autoFisherInst;
    const box = $('autoFisherBody');
    if (!box) return;
    if (!inst || inst.destroyed || game.raft.allInstances().indexOf(inst) < 0) { box.innerHTML = '<p class="emptyText">這台釣魚機已損壞或不存在。</p>'; return; }
    const lv = M.clamp(inst.afLevel || 1, 1, 6);
    const def = (OS.AUTO_FISHER_LEVELS || [])[lv] || OS.AUTO_FISHER_LEVELS[1];
    const nx = (OS.AUTO_FISHER_LEVELS || [])[lv + 1];
    const canUp = !!nx && OS.Progression && OS.Progression.canPay(game, nx.cost);
    const fish = Math.max(0, Math.floor(inst.afFish || 0));
    const coins = Math.max(0, Math.floor(inst.afCoins || 0));
    const eff = Math.round((Number.isFinite(inst.afEff) ? inst.afEff : 1) * 100);
    const progress = M.clamp(((inst.afTimer || 0) / Math.max(1, def.interval)) * 100, 0, 100);
    box.innerHTML = `<div class="card" style="margin-bottom:10px">
      <div class="cardTop"><b>${def.name}</b><span class="tag ok">Lv.${lv} / 6</span></div>
      <p>單機獨立運作 · 位置 (${inst.gx}, ${inst.gz}) · 自身效率 ${eff}%</p>
      <p>每 ${def.interval} 秒產出約 ${def.fish} 條魚與 ◈ ${def.coins}；其他釣魚機不會影響這一台。</p>
      <div style="height:6px;border-radius:6px;background:rgba(255,255,255,.10);overflow:hidden;margin:8px 0"><i style="display:block;height:100%;width:${progress.toFixed(1)}%;background:linear-gradient(90deg,#38bdf8,#22c55e)"></i></div>
      <div class="cost" style="margin-top:8px">
        <span class="ok">待領取魚：${fish}</span>
        <span class="ok">待領取金幣：◈ ${coins}</span>
      </div>
      <div class="cardBtns" style="margin-top:10px">
        <button id="btnAfCollect" class="gold" ${(fish > 0 || coins > 0) ? '' : 'disabled'}>領取漁獲</button>
      </div>
    </div>
    <div class="card">
      <div class="cardTop"><b>${nx ? '升級至 Lv.' + nx.lv + ' · ' + nx.name : '已達最高等級'}</b>${nx ? '' : '<span class="tag ok">MAX</span>'}</div>
      <p>${nx ? `產出間隔 ${nx.interval} 秒，每次約 ${nx.fish} 條魚與 ◈ ${nx.coins}。` : '這台釣魚機已是最高等級。'}</p>
      ${nx ? `<div class="cost" style="margin-top:8px">${this.costHtml(game, nx.cost)}</div>` : ''}
      <div class="cardBtns" style="margin-top:10px">
        <button id="btnAfUpgrade" class="gold" ${canUp ? '' : 'disabled'}>${nx ? '升級 ◈ ' + (nx.cost.coins || 0) : '最高等級'}</button>
      </div>
    </div>`;
    const bc = $('btnAfCollect');
    if (bc) bc.onclick = () => { if (game.collectAutoFisher(inst)) this.renderAutoFisher(); };
    const bu = $('btnAfUpgrade');
    if (bu) bu.onclick = () => { if (game.upgradeAutoFisher(inst)) this.renderAutoFisher(); };
  },

  openCityInterior(info) {
    this.cityInteriorInfo = info || null;
    this.renderCityInterior();
    this.show('cityInterior');
  },
  renderCityInterior() {
    const game = this.game;
    const box = $('cityInteriorBody');
    if (!box || !game) return;
    const info = this.cityInteriorInfo || (game.cityInterior) || {};
    const name = info.name || (info.building && info.building.name) || '城市建築';
    const p = game.player;
    const coins = game.prog ? game.prog.coins : 0;
    const shop = [
      { id:'water', name:'瓶裝水', cost:30, give:{water:2} },
      { id:'food', name:'罐頭食物', cost:45, give:{food:2} },
      { id:'bandage', name:'繃帶', cost:60, give:{bandage:1} },
      { id:'fuel', name:'燃料', cost:80, give:{fuel:1} },
      { id:'repairKit', name:'維修包', cost:120, give:{repairKit:1} }
    ];
    const qi = OS.Progression ? OS.Progression.questInfo(game) : null;
    const q = qi && qi.q ? qi.q : null;
    const qDone = !!(qi && qi.done && !q);
    const qReady = !!(qi && q && qi.cur >= qi.max);
    const qLine = q
      ? `<div class="card" style="margin-bottom:10px"><div class="cardTop"><b>城市任務櫃台</b><span class="tag ${qReady?'ok':''}">${qReady ? '已達成' : '進行中'}</span></div><p><b>${q.title}</b>：${q.desc}</p><p class="small">${q.hint || ''}</p><div class="cost" style="margin-top:8px"><span class="${qReady?'ok':'no'}">進度 ${qi.cur}/${qi.max}</span><span class="ok">獎勵 ◈ ${q.reward}</span></div></div>`
      : `<div class="card" style="margin-bottom:10px"><div class="cardTop"><b>城市任務櫃台</b></div><p class="small">${qDone ? '目前所有任務已完成。' : '目前沒有可領取的任務。'}</p></div>`;
    box.innerHTML = `
      <div class="card" style="margin-bottom:10px">
        <div class="cardTop"><b>${name}</b><span class="tag ok">室內</span></div>
        <p>你已進入城市建築內部。這裡可以短暫休息、補給物資，並確認目前任務進度。</p>
        <div class="cost" style="margin-top:8px">
          <span class="ok">HP ${Math.floor(p.health)}/${Math.floor(p.maxHealth)}</span>
          <span class="ok">飢餓 ${Math.floor(p.hunger)}</span>
          <span class="ok">口渴 ${Math.floor(p.thirst)}</span>
          <span class="ok">◈ ${coins}</span>
        </div>
        <div class="cardBtns" style="margin-top:10px">
          <button id="btnCityRest" class="gold">休息補給</button>
          <button id="btnCityExit">離開建築</button>
        </div>
      </div>
      ${qLine}
      <div class="card">
        <div class="cardTop"><b>室內補給站</b><span class="tag">以金幣購買</span></div>
        <div class="tradeList">
          ${shop.map(s => `<div class="tradeRow"><div><b>${s.name}</b><div class="small">${Object.entries(s.give).map(([k,v])=> ((OS.ITEM_NAME && OS.ITEM_NAME[k]) || k)+' +'+v).join('、')}</div></div><button class="gold" data-city-buy="${s.id}" ${coins>=s.cost?'':'disabled'}>◈ ${s.cost}</button></div>`).join('')}
        </div>
      </div>`;
    const rest = $('btnCityRest');
    if (rest) rest.onclick = () => {
      const p2 = game.player;
      p2.health = Math.min(p2.maxHealth, p2.health + 18);
      p2.hunger = Math.min(100, p2.hunger + 10);
      p2.thirst = Math.min(100, p2.thirst + 12);
      game.dayTime = Math.min(0.999, game.dayTime + 18 / ((OS.TUNING && OS.TUNING.DAY_LENGTH) || 1320));
      if (OS.Progression && OS.Progression.updateQuests) OS.Progression.updateQuests(game);
      this.toast('在建築內休息了一會，狀態稍有恢復。', 'good');
      this.renderCityInterior();
    };
    const exit = $('btnCityExit');
    if (exit) exit.onclick = () => { game.exitCityBuilding(); };
    box.querySelectorAll('[data-city-buy]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.cityBuy;
        const item = shop.find(x => x.id === id);
        if (!item) return;
        if ((game.prog.coins || 0) < item.cost) { this.toast('金幣不足。', 'bad'); return; }
        game.prog.coins -= item.cost;
        for (const [k,v] of Object.entries(item.give)) p.inv[k] = (p.inv[k] || 0) + v;
        if (game.prog.counters) game.prog.counters.cityTrades = (game.prog.counters.cityTrades || 0) + 1;
        if (OS.Progression && OS.Progression.updateQuests) OS.Progression.updateQuests(game);
        this.toast('購買了 ' + item.name + '。', 'good');
        this.renderCityInterior();
        if (this.buildHotbar) this.buildHotbar(game);
      };
    });
  },

  /* ------------------------------------------------------------ 賭場 */
  openCasino() {
    this.renderCasino();
    this.show('casino');
  },
  renderCasino(result, container) {
    const game = this.game;
    const box = container || $('casinoBody');
    if (!box) return;
    const coins = Math.floor((game.prog && game.prog.coins) || 0);
    const bets = [10000, 50000, 100000, 500000, 1000000];
    const curBet = Math.max(10000, Math.floor(Number(this._casinoBet) || 10000));
    this._casinoBet = curBet;
    box.innerHTML = `<div class="card" style="margin-bottom:10px">
      <div class="cardTop"><b>幸運抽獎</b><span class="tag ok">最低 ◈ 10,000</span></div>
      <p>選擇下注金額後抽獎。獎勵會隨下注倍率放大，小獎可能是金幣或物品，中獎機率較高，傳奇大獎機率極低。所有金額皆為整數。</p>
      <div class="cost" style="margin-top:8px"><span class="ok">目前金幣：◈ ${coins.toLocaleString()}</span></div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px" data-casino-bets>
        ${bets.map(b => `<button class="btn ${b===curBet?'gold':''}" data-bet="${b}" ${coins<b?'disabled':''}>◈ ${b.toLocaleString()}</button>`).join('')}
      </div>
      <div class="cardBtns" style="margin-top:10px">
        <button data-casino-play class="gold" ${coins>=curBet ? '' : 'disabled'}>下注 ◈ ${curBet.toLocaleString()} 抽獎</button>
      </div>
    </div>
    <div class="card"><div class="cardTop"><b>開獎結果</b></div>
      <div data-casino-result class="casinoResult" style="min-height:40px;display:flex;align-items:center;font-size:18px;font-weight:700">${result ? result.label : '尚未開獎。'}</div>
      <div style="margin-top:8px;font-size:12px;opacity:.75">提示：下注越高，金幣獎勵倍率越大；物品獎也可能增加數量。</div>
    </div>`;
    box.querySelectorAll('[data-bet]').forEach(btn => {
      btn.onclick = () => { this._casinoBet = Math.max(10000, Math.floor(Number(btn.dataset.bet) || 10000)); this.renderCasino(result, box); };
    });
    const playBtn = box.querySelector('[data-casino-play]');
    if (playBtn) playBtn.onclick = () => {
      const bet = Math.max(10000, Math.floor(Number(this._casinoBet) || 10000));
      if ((game.prog.coins || 0) < bet) { this.toast('金幣不足。', 'bad'); return; }
      playBtn.disabled = true;
      box.querySelectorAll('button').forEach(b => b.disabled = true);
      const resEl = box.querySelector('[data-casino-result]');
      const pool = ['◈ ◈ ◈', '補給箱…', '稀有物資…', '大獎？', '回本？', '傳奇？！', '安慰獎…', '中獎…'];
      let i = 0;
      const anim = setInterval(() => {
        if (resEl) { resEl.textContent = pool[i++ % pool.length]; resEl.style.opacity = (i % 2) ? '1' : '.55'; }
      }, 90);
      setTimeout(() => {
        clearInterval(anim);
        if (resEl) resEl.style.opacity = '1';
        const r = game.casinoPlay(bet);
        this.renderCasino(r, box);
      }, 1200);
    };
  },

  /* ------------------------------------------------------------ 智慧型手機 */
  toggleFlashlight(silent) {
    const p = this.game && this.game.player;
    if (!p) return;
    p.flashlight = !p.flashlight;
    if (!silent && OS.Audio && OS.Audio.ui) OS.Audio.ui();
    if (this.open === 'phone' && this.phoneApp === 'flashlight') this.renderPhone();
  },
  openPhone() {
    const g = this.game, p = g && g.player, prog = g && g.prog;
    const owned = !!(p && (p.inv.smartphone || (prog && prog.catalog && prog.catalog.owned && prog.catalog.owned.smartphone)));
    if (!owned) { this.toast('你還沒有智慧型手機，請先在商城購買。', 'bad'); return; }
    this.phoneApp = this.phoneApp || 'home';
    this.renderPhone();
    this.show('phone');
    const close = $('phoneCloseBtn');
    if (close) close.onclick = () => this.closeAll();
  },
  renderPhone() {
    const game = this.game;
    const body = $('phoneBody');
    if (!body) return;
    if (this.phoneApp !== 'camera') { this.phoneCameraFullscreen = false; this._applyPhoneCameraFullscreen(); }
    const coins = Math.floor((game.prog && game.prog.coins) || 0);
    const t = $('phoneTime'); if (t) t.textContent = this._phoneClockText();
    const s = $('phoneStatus'); if (s) s.textContent = '◈ ' + coins;
    const app = this.phoneApp || 'home';
    if (app !== 'camera' && this._phoneCamRaf) { cancelAnimationFrame(this._phoneCamRaf); this._phoneCamRaf = 0; }
    const clock = this._phoneClockText();

    if (app === 'home') {
      const apps = [
        ['market','📈','股市'], ['map','🗺️','地圖'], ['nav','🧭','導航'], ['camera','📷','相機'],
        ['weather','🌤️','天氣'], ['estate','🏝️','地產'], ['vehicles','🚗','載具'], ['flashlight','🔦','手電筒'],
        ['compass','🧭','指南針'], ['tasks','📋','任務'], ['album','🖼️','相簿'], ['notes','📝','筆記']
      ];
      body.innerHTML = `<div class="phoneHome">
        <div class="phoneHomeHead"><small>OCEAN OS · DAY ${game.day}</small><b>${clock}</b><span>${this._phoneNearestIsland(game)}</span></div>
        <div class="phoneAppGrid">${apps.map(a => `<button class="phoneApp" data-app="${a[0]}"><span>${a[1]}</span><b>${a[2]}</b></button>`).join('')}</div>
        <div class="phoneDock"><button data-app="phoneSearch">🔍</button><button data-app="camera">📷</button><button data-app="nav">🧭</button></div>
      </div>`;
    } else if (app === 'weather') {
      const w = OS.Weather || {};
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>天氣預報</b></div>
        <div class="phoneCard phoneWeatherHero"><b>${(w.cur && w.cur.name) || '晴朗'}</b><span>${clock}</span></div>
        <div class="phoneCard"><div class="phoneStatRow"><span>風速</span><b>${Math.round((w.cur && w.cur.wind || 0) * 10) / 10}</b></div>
          <div class="phoneStatRow"><span>降雨</span><b>${Math.round((w.cur && w.cur.rain || 0) * 100)}%</b></div>
          <div class="phoneStatRow"><span>時段</span><b>${(w.night || 0) > 0.5 ? '夜晚' : '白天'}</b></div></div>
        <div class="phoneCard"><b>預報</b><div>未來數小時：${this._phoneForecast()}</div></div></div>`;
    } else if (app === 'market') {
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>漁價股市</b></div>
        <div class="phoneCard"><div class="phoneStatRow"><span>漁價指數</span><b id="phoneStockNow">${this._phoneStockPrice()}</b></div>
          <canvas id="phoneStockChart" class="phoneChart" width="640" height="240"></canvas>
          <div class="phoneCard small">波形由遊戲時間推演，離線也能查看；持股會隨進度保存。</div></div>
        <div class="phoneCard"><button id="phoneStockBuy" class="gold">買入 ◈ 500</button> <button id="phoneStockSell">賣出</button></div>
        <div class="phoneCard small">持有漁價券：${Math.floor((game.prog.phoneStock||0))} 張</div></div>`;
    } else if (app === 'map' || app === 'nav') {
      const navTargets = this._phoneNavTargets(game).slice(0, 10);
      const navHtml = app === 'nav'
        ? '<div class="phoneCard"><b>地點搜尋</b>' + navTargets.map((v, i) =>
          '<button data-map-target="' + i + '" data-x="' + v.x + '" data-z="' + v.z + '" data-name="' + encodeURIComponent(v.name) + '">' +
          this.escapeHtml(v.icon + ' ' + v.name) + ' · ' + v.d + 'm</button>').join('') + '</div>'
        : '';
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>${app==='map'?'地圖':'導航'}</b></div>
        <div class="phoneCard phoneMapCard">
          <canvas id="phoneMapCanvas" class="phoneMapCanvas" width="640" height="560"></canvas>
          <div class="phoneMapTools"><button data-map-zoom="in">＋</button><button data-map-zoom="out">－</button><button id="phoneMapReset">定位</button><button id="phoneMapWaypoint">清除航點</button></div>
          <div id="phoneMapInfo" class="phoneCard small">拖曳地圖、滾輪縮放；點選地點即可導航。</div>
        </div>
        ${navHtml}
        <div class="phoneCard small">座標 X ${game.player.pos.x.toFixed(1)} / Z ${game.player.pos.z.toFixed(1)} · 地圖完全由遊戲世界資料繪製，不需網路。</div></div>`;
    } else if (app === 'camera') {
      const zoom = Math.max(1, Math.min(3, Number(this.phoneCameraZoom) || 1));
      this.phoneCameraZoom = zoom;
      const rec = !!this._phoneRecording;
      const full = !!this.phoneCameraFullscreen;
      const grid = this.phoneCameraGrid !== false;
      const ev = Math.max(-1, Math.min(1, Number(this.phoneCameraExposure) || 0));
      this.phoneCameraExposure = ev;
      const recSec = rec && this._phoneRecStart ? Math.floor((Date.now() - this._phoneRecStart) / 1000) : 0;
      const recTxt = rec ? `錄影中 ${String(Math.floor(recSec / 60)).padStart(2,'0')}:${String(recSec % 60).padStart(2,'0')}` : '待機中';
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>相機</b></div>
        <div class="phoneCard">
          <div style="font-weight:700;margin-bottom:6px">鏡頭預覽</div>
          <div style="font-size:12px;opacity:.75;margin-bottom:8px">真實取景：倍率、曝光、格線、全螢幕取景、PNG 拍照、MP4 錄影（不支援時退回 WebM）。</div>
          <canvas id="phoneCamPreview" width="320" height="180" style="width:100%;border-radius:12px;background:#000;display:block"></canvas>
        </div>
        <div class="phoneCard">
          <label style="display:block;font-size:12px;margin-bottom:6px">倍率 <b id="phoneCamZoomVal">${zoom.toFixed(1)}x</b></label>
          <input id="phoneCamZoom" type="range" min="1" max="3" step="0.1" value="${zoom}" style="width:100%">
          <label style="display:block;font-size:12px;margin:10px 0 6px">曝光補償 <b id="phoneCamEvVal">${ev > 0 ? '+' : ''}${ev.toFixed(1)}</b></label>
          <input id="phoneCamEv" type="range" min="-1" max="1" step="0.1" value="${ev}" style="width:100%">
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
            <button id="phoneCameraShot" class="gold">拍照</button>
            <button id="phoneCameraRec">${rec ? '停止錄影' : '開始錄影'}</button>
            <button id="phoneCameraView">${full ? '退出全螢幕取景' : '全螢幕取景'}</button>
            <button id="phoneCameraGrid">${grid ? '隱藏格線' : '顯示格線'}</button>
          </div>
          <div id="phoneCamRecState" style="font-size:12px;opacity:.8;margin-top:8px">${recTxt}${full ? ' · 全螢幕取景中' : ''}</div>
          <div style="display:flex;align-items:center;gap:10px;margin-top:10px">
            <img id="phoneCamLastPhoto" alt="上次拍照縮圖" style="width:72px;height:40px;object-fit:cover;border-radius:8px;background:#111;border:1px solid rgba(255,255,255,.12);${this._phoneLastPhoto ? '' : 'display:none'}" ${this._phoneLastPhoto ? `src="${this._phoneLastPhoto}"` : ''}>
            <div style="font-size:12px;opacity:.75">${this._phoneLastPhoto ? '已儲存上次拍照縮圖' : '尚未拍照'}</div>
          </div>
        </div></div>`;
    } else if (app === 'estate') {
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>島嶼地產</b></div>${this._phonePropertyList(game)}</div>`;
    } else if (app === 'vehicles') {
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>載具管理</b></div>${this._phoneVehicleList(game)}</div>`;
    } else if (app === 'flashlight') {
      const on = !!game.player.flashlight;
      const level = M.clamp(Math.round(this.phoneFlashLevel || 2), 1, 3);
      this.phoneFlashLevel = level;
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>手電筒</b></div>
        <div class="phoneTorch ${on ? 'on' : ''}" id="phoneTorchBtn"><div class="phoneTorchLamp">🔦</div><b>${on ? '已開啟' : '已關閉'}</b><span>${clock}</span></div>
        <div class="phoneCard"><div class="phoneStatRow"><span>亮度</span><b id="phoneFlashLevelTxt">${level} / 3</b></div>
          <input id="phoneFlashLevel" type="range" min="1" max="3" step="1" value="${level}" style="width:100%"></div>
        <div class="phoneCard small">手電筒會照亮鏡頭前方；亮度只影響遊戲內光源，不影響真實裝置。</div></div>`;
    } else if (app === 'compass') {
      const d = game.player.lookDir();
      const bearing = (Math.atan2(d.x, d.z) * 180 / Math.PI + 360) % 360;
      const names = ['北','東北','東','東南','南','西南','西','西北'];
      const name = names[Math.round(bearing / 45) % 8];
      const wp = this.waypoint;
      const info = wp ? `航點距離 ${Math.round(Math.hypot(wp.x-game.player.pos.x, wp.z-game.player.pos.z))} m` : '尚未設定航點';
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>指南針</b></div>
        <div class="phoneCard phoneCompass"><div class="phoneCompassNeedle" id="phoneCompassNeedle" style="transform:rotate(${(-bearing).toFixed(1)}deg)">↑</div>
          <b>${Math.round(bearing)}° ${name}</b><span>${clock}</span></div>
        <div class="phoneCard"><div class="phoneStatRow"><span>座標</span><b>X ${game.player.pos.x.toFixed(1)} / Z ${game.player.pos.z.toFixed(1)}</b></div>
          <div class="phoneStatRow"><span>航點</span><b>${info}</b></div></div>
        <div class="phoneCard"><button id="phoneCompassWp" class="gold">標記最近島嶼為航點</button></div></div>`;
    } else if (app === 'tasks') {
      const P = OS.Progression;
      const start = game.prog.questIndex || 0;
      const list = (P && P.QUESTS) ? P.QUESTS.slice(start, start + 4) : [];
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>任務日誌</b></div>
        <div class="phoneCard small">已完成 ${game.prog.questsDone || 0} 項 · 目前進度會隨遊戲保存。</div>
        ${list.length ? list.map(q => { const pr = q.progress ? q.progress(game) : null; return `<div class="phoneCard"><b>${q.title}</b><div class="small">${q.desc || ''}</div>${pr ? `<div class="phoneStatRow"><span>進度</span><b>${Math.min(pr.cur || 0, pr.max || 0)} / ${pr.max || 0}</b></div>` : ''}<div class="small">報酬 ◈ ${q.reward || 0}</div></div>`; }).join('') : '<div class="phoneCard">目前沒有待辦任務。</div>'}</div>`;
    } else if (app === 'album') {
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>相簿</b></div>
        <div class="phoneCard">${this._phoneLastPhoto ? `<img src="${this._phoneLastPhoto}" alt="最近照片" style="width:100%;border-radius:12px;display:block">` : '<div class="small">尚未拍照。相簿只保留本次遊戲的最近一張照片，不會寫入進度代碼。</div>'}</div>
        <div class="phoneCard"><button data-app="camera" class="gold">開啟相機</button></div></div>`;
    } else if (app === 'notes') {
      let note = '';
      try { note = localStorage.getItem('os_phone_notes_v1') || ''; } catch (e) { note = ''; }
      body.innerHTML = `<div class="phoneAppPage"><div class="phoneAppBar"><button data-app="home">←</button><b>筆記</b></div>
        <div class="phoneCard"><textarea id="phoneNoteText" class="phoneNote" placeholder="記錄島嶼座標、航線或待辦事項…">${this.escapeHtml(note)}</textarea></div>
        <div class="phoneCard"><button id="phoneNoteSave" class="gold">儲存筆記</button> <button id="phoneNoteClear">清空</button></div>
        <div class="phoneCard small">筆記保存在此裝置，不會寫入進度代碼。</div></div>`;
    }

    body.querySelectorAll('[data-app]').forEach(b => b.onclick = () => {
      const next = b.dataset.app;
      if (next === 'phoneSearch') { this.toast('可使用導航 App 搜尋島嶼與地標。', 'info'); return; }
      this.phoneApp = next; this.renderPhone();
    });
    body.querySelectorAll('[data-buy-prop]').forEach(b => b.onclick = () => {
      const id = b.dataset.buyProp;
      const pr = (OS.World.properties || []).find(x => x.id === id);
      if (pr) { game.buyIslandProperty(pr); this.renderPhone(); if (this.updateEconomy) this.updateEconomy(game); }
    });
    body.querySelectorAll('[data-vehicle-loc]').forEach(b => b.onclick = () => {
      const x = Number(b.dataset.x), z = Number(b.dataset.z);
      const name = decodeURIComponent(b.dataset.name || '載具');
      this.setWaypoint(x, 0, z, name);
    });
    const buy = $('phoneStockBuy'); if (buy) buy.onclick = () => { if ((game.prog.coins||0) >= 500) { game.prog.coins -= 500; game.prog.phoneStock = (game.prog.phoneStock||0)+1; this.toast('買入漁價券 +1', 'good'); this.renderPhone(); if(this.updateEconomy)this.updateEconomy(game);} else this.toast('金幣不足', 'bad'); };
    const sell = $('phoneStockSell'); if (sell) sell.onclick = () => { const n = Math.floor(game.prog.phoneStock||0); if (n<=0){this.toast('沒有漁價券','bad');return;} const price = this._phoneStockPriceValue(); game.prog.phoneStock=n-1; game.addCoins(price,true); this.toast('賣出漁價券 +◈ '+price,'good'); this.renderPhone(); if(this.updateEconomy)this.updateEconomy(game); };
    body.querySelectorAll('[data-map-zoom]').forEach(b => b.onclick = () => {
      const v = this._phoneMapState(game);
      const k = b.dataset.mapZoom === 'in' ? 0.78 : 1.28;
      v.scale = M.clamp(v.scale / k, 0.025, 0.65);
      this._drawPhoneMap();
    });
    const mapReset = $('phoneMapReset'); if (mapReset) mapReset.onclick = () => { const v=this._phoneMapState(game); v.cx=game.player.pos.x; v.cz=game.player.pos.z; this._drawPhoneMap(); };
    const clearWp = $('phoneMapWaypoint'); if (clearWp) clearWp.onclick = () => { this.waypoint = null; try { localStorage.removeItem('os_mods_waypoint_v1'); } catch (e) {} this.toast('航點已清除。', 'info'); this._drawPhoneMap(); };
    body.querySelectorAll('[data-map-target]').forEach(b => b.onclick = () => {
      const x = Number(b.dataset.x), z = Number(b.dataset.z);
      const name = decodeURIComponent(b.dataset.name || '地點');
      this.setWaypoint(x, 0, z, name);
      this.phoneMapTarget = { x, z, name };
      this._drawPhoneMap();
    });
    const tor = $('phoneTorchBtn'); if (tor) tor.onclick = () => this.toggleFlashlight();
    const flashLv = $('phoneFlashLevel'); if (flashLv) flashLv.oninput = () => {
      this.phoneFlashLevel = M.clamp(Math.round(Number(flashLv.value) || 2), 1, 3);
      const v = $('phoneFlashLevelTxt'); if (v) v.textContent = this.phoneFlashLevel + ' / 3';
    };
    const compassWp = $('phoneCompassWp'); if (compassWp) compassWp.onclick = () => {
      const near = OS.World.nearestIsland ? OS.World.nearestIsland(game.player.pos.x, game.player.pos.z) : null;
      const isl = near && near.isl;
      if (isl) this.setWaypoint(isl.x, 0, isl.z, isl.name || '島嶼');
      else this.toast('找不到島嶼。', 'bad');
    };
    const noteSave = $('phoneNoteSave'); if (noteSave) noteSave.onclick = () => {
      const ta = $('phoneNoteText');
      try { localStorage.setItem('os_phone_notes_v1', ta ? ta.value : ''); this.toast('筆記已保存在此裝置。', 'good'); }
      catch (e) { this.toast('此瀏覽器不允許儲存筆記。', 'bad'); }
    };
    const noteClear = $('phoneNoteClear'); if (noteClear) noteClear.onclick = () => {
      const ta = $('phoneNoteText'); if (ta) ta.value = '';
      try { localStorage.removeItem('os_phone_notes_v1'); } catch (e) {}
      this.toast('筆記已清空。', 'info');
    };
    const shot = $('phoneCameraShot'); if (shot) shot.onclick = () => this.phoneTakePhoto();
    const zoom = $('phoneCamZoom');
    if (zoom) zoom.oninput = () => { this.phoneCameraZoom = Math.max(1, Math.min(3, Number(zoom.value) || 1)); const v = $('phoneCamZoomVal'); if (v) v.textContent = this.phoneCameraZoom.toFixed(1) + 'x'; this._updatePhoneViewfinder(); };
    const evIn = $('phoneCamEv');
    if (evIn) evIn.oninput = () => { this.phoneCameraExposure = Math.max(-1, Math.min(1, Number(evIn.value) || 0)); const v = $('phoneCamEvVal'); if (v) v.textContent = (this.phoneCameraExposure > 0 ? '+' : '') + this.phoneCameraExposure.toFixed(1); };
    const gridBtn = $('phoneCameraGrid');
    if (gridBtn) gridBtn.onclick = () => { this.phoneCameraGrid = this.phoneCameraGrid === false; this.renderPhone(); };
    const rec = $('phoneCameraRec'); if (rec) rec.onclick = () => this.phoneToggleRecord();
    const prev = $('phoneCamPreview');
    if (prev) prev.onclick = (e) => {
      const r = prev.getBoundingClientRect();
      const x = (e.clientX - r.left) / Math.max(1, r.width);
      const y = (e.clientY - r.top) / Math.max(1, r.height);
      this._phoneFocusPt = { x: Math.max(0.1, Math.min(0.9, x)), y: Math.max(0.1, Math.min(0.9, y)), t: Date.now() };
      this._phoneFocusPulse('lock');
    };
    const viewBtn = $('phoneCameraView');
    if (viewBtn) viewBtn.onclick = () => {
      this.phoneCameraFullscreen = !this.phoneCameraFullscreen;
      this._applyPhoneCameraFullscreen();
      this.renderPhone();
    };
    const mapCanvas = $('phoneMapCanvas');
    if (mapCanvas) {
      const v = this._phoneMapState(game);
      mapCanvas.addEventListener('pointerdown', (e) => {
        try { mapCanvas.setPointerCapture(e.pointerId); } catch (_) {}
        this._phoneMapDrag = { x: e.clientX, y: e.clientY, cx: v.cx, cz: v.cz };
      });
      mapCanvas.addEventListener('pointermove', (e) => {
        if (!this._phoneMapDrag) return;
        const r = mapCanvas.getBoundingClientRect();
        const sx = mapCanvas.width / Math.max(1, r.width), sy = mapCanvas.height / Math.max(1, r.height);
        v.cx = this._phoneMapDrag.cx - (e.clientX - this._phoneMapDrag.x) * sx / v.scale;
        v.cz = this._phoneMapDrag.cz - (e.clientY - this._phoneMapDrag.y) * sy / v.scale;
        this._drawPhoneMap();
      });
      const endDrag = () => { this._phoneMapDrag = null; };
      mapCanvas.addEventListener('pointerup', endDrag);
      mapCanvas.addEventListener('pointercancel', endDrag);
      mapCanvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        v.scale = M.clamp(v.scale * (e.deltaY < 0 ? 1.12 : 0.89), 0.025, 0.65);
        this._drawPhoneMap();
      }, { passive: false });
    }
    this._applyPhoneCameraFullscreen();
    this._startPhoneCameraPreview();
    this._updatePhoneViewfinder();
    if (app === 'market') this._drawPhoneStockChart();
    if (app === 'map' || app === 'nav') this._drawPhoneMap();
  },
  _phoneFocusPulse(mode) {
    const el = $('phoneViewfinderFocus');
    if (!el) return;
    if (mode) this._phoneFocusMode = mode;
    const fp = this._phoneFocusPt;
    const lock = this._phoneFocusMode === 'lock' && fp && Date.now() - fp.t < 1800;
    const x = (lock ? fp.x : 0.5) * 100;
    const y = (lock ? fp.y : 0.5) * 100;
    el.style.left = x + '%';
    el.style.top = y + '%';
    el.style.margin = '0';
    el.classList.toggle('lock', !!lock);
    const label = el.querySelector('.pv-af-label');
    if (label) label.textContent = lock ? 'AF LOCK' : 'AF';
    el.classList.remove('show');
    el.style.transform = 'translate(-50%,-50%) scale(1.18)';
    void el.offsetWidth;
    el.classList.add('show');
    el.style.transform = 'translate(-50%,-50%) scale(1)';
    clearTimeout(this._phoneFocusT);
    this._phoneFocusT = setTimeout(() => {
      if (this._phoneFocusMode === 'lock' && this._phoneFocusPt && Date.now() - this._phoneFocusPt.t < 1800) {
        el.classList.add('show');
        el.style.transform = 'translate(-50%,-50%) scale(1)';
      } else {
        el.classList.remove('show');
        if (this._phoneFocusMode === 'lock') this._phoneFocusMode = 'auto';
      }
    }, lock ? 900 : 650);
  },
  _applyPhoneCameraFullscreen() {
    const on = !!(this.open === 'phone' && this.phoneApp === 'camera' && this.phoneCameraFullscreen);
    document.body.classList.toggle('phone-camera-fullscreen', on);
    const panel = $('panel-phone');
    if (panel) panel.classList.toggle('camera-fullscreen', on);
    const hud = document.getElementById('hud');
    if (hud) hud.classList.toggle('dim', !!(this.open && !on));
    const cross = $('crosshair');
    if (cross) cross.style.opacity = on ? '0' : '';
  },
  _updatePhoneViewfinder() {
    const el = $('phoneViewfinder');
    if (!el) return;
    const camOn = this.open === 'phone' && this.phoneApp === 'camera';
    const full = !!(camOn && this.phoneCameraFullscreen);
    el.classList.toggle('hidden', !full);
    el.classList.toggle('fullscreen', full);
    const grid = el.querySelector('.pv-grid');
    if (grid) grid.style.display = this.phoneCameraGrid === false ? 'none' : '';
    const rec = $('phoneViewfinderRec');
    if (rec) {
      rec.classList.toggle('hidden', !this._phoneRecording);
      if (this._phoneRecording) {
        const sec = this._phoneRecStart ? Math.floor((Date.now() - this._phoneRecStart) / 1000) : 0;
        const mm = String(Math.floor(sec / 60)).padStart(2, '0');
        const ss = String(sec % 60).padStart(2, '0');
        rec.textContent = '● REC ' + mm + ':' + ss;
      } else rec.textContent = '● REC';
    }
    const z = $('phoneViewfinderZoom');
    if (z) z.textContent = (Number(this.phoneCameraZoom) || 1).toFixed(1) + 'x';
    const evEl = $('phoneViewfinderEv');
    if (evEl) { const ev = Math.max(-1, Math.min(1, Number(this.phoneCameraExposure) || 0)); evEl.textContent = 'EV ' + (ev > 0 ? '+' : '') + ev.toFixed(1); }
    const vfRec = $('phoneVfRec');
    if (vfRec) vfRec.textContent = this._phoneRecording ? '停止錄影' : '錄影';
  },
  /* 手機 App 的離線資料源：全部由遊戲狀態推導，不連外部 API */
  _phoneClockText() {
    const g = this.game || {};
    const t = M.clamp(Number(g.dayTime) || 0, 0, 0.999999);
    const mins = Math.floor(t * 24 * 60);
    const hh = Math.floor(mins / 60), mm = mins % 60;
    return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  },
  _phoneStockSample(t) {
    return 350 + Math.floor(200 * (0.5 + 0.5 * Math.sin(t * 0.7)) + 80 * Math.cos(t * 0.23));
  },
  _phoneNavTargets(game) {
    const p = game.player.pos, out = [];
    const add = (name, x, z, icon, type) => {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      out.push({ name: String(name || type), x, z, icon, type, d: Math.round(Math.hypot(x - p.x, z - p.z)) });
    };
    const islands = (OS.World && OS.World.islands) || [];
    for (const isl of islands) add(isl.name || '島嶼', isl.x, isl.z, '🏝️', '島嶼');
    const sites = (OS.World && OS.World.sites) || [];
    for (const s of sites) add(s.name || '海上設施', s.x, s.z, '⚓', '設施');
    const wrecks = (OS.World && OS.World.wrecks) || [];
    for (const w of wrecks) if (w.discovered) add(w.name || '沉船遺骸', w.x, w.z, '🧭', '遺骸');
    const props = (OS.World && OS.World.properties) || [];
    for (const pr of props) add(pr.name || '島嶼地產', pr.x, pr.z, '🏠', '地產');
    for (const b of (game.boats || (game.boat ? [game.boat] : []))) {
      if (b && b.pos) add(b.displayName ? b.displayName() : '船隻', b.pos.x, b.pos.z, '⛵', '船隻');
    }
    for (const c of (game.groundBuilds || [])) {
      if (OS.isCarBuildType && OS.isCarBuildType(c.type)) add(c.name || '地面載具', c.x, c.z, '🚗', '載具');
    }
    if (this.waypoint && Number.isFinite(this.waypoint.x) && Number.isFinite(this.waypoint.z)) {
      add(this.waypoint.label || '自訂航點', this.waypoint.x, this.waypoint.z, '📍', '航點');
    }
    out.sort((a, b) => a.d - b.d);
    return out;
  },
  _phoneMapState(game) {
    const v = this._phoneMapView || (this._phoneMapView = { cx: game.player.pos.x, cz: game.player.pos.z, scale: 0.055 });
    if (v.seed !== OS.World.seed) {
      v.seed = OS.World.seed;
      v.cx = game.player.pos.x;
      v.cz = game.player.pos.z;
      v.scale = 0.055;
    }
    return v;
  },
  _drawPhoneMap() {
    const c = $('phoneMapCanvas');
    if (!c || !this.game) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const game = this.game, p = game.player.pos, v = this._phoneMapState(game);
    const w = c.width, h = c.height;
    const toX = (x) => w / 2 + (x - v.cx) * v.scale;
    const toY = (z) => h / 2 + (z - v.cz) * v.scale;
    const visible = (x, z, pad) => {
      pad = pad || 80;
      return x > v.cx - w / (2 * v.scale) - pad && x < v.cx + w / (2 * v.scale) + pad &&
        z > v.cz - h / (2 * v.scale) - pad && z < v.cz + h / (2 * v.scale) + pad;
    };

    const sea = ctx.createLinearGradient(0, 0, w, h);
    sea.addColorStop(0, '#082235'); sea.addColorStop(0.55, '#0b3550'); sea.addColorStop(1, '#071b2b');
    ctx.fillStyle = sea; ctx.fillRect(0, 0, w, h);

    // 經緯格線：縮放時自動換間距，並標上世界座標
    const spacing = v.scale >= 0.18 ? 100 : v.scale >= 0.075 ? 250 : 500;
    ctx.strokeStyle = 'rgba(160,210,235,.13)';
    ctx.lineWidth = 1;
    ctx.font = '10px sans-serif';
    ctx.fillStyle = 'rgba(190,225,245,.55)';
    const left = Math.floor((v.cx - w / (2 * v.scale)) / spacing) * spacing;
    const top = Math.floor((v.cz - h / (2 * v.scale)) / spacing) * spacing;
    for (let x = left; x <= v.cx + w / (2 * v.scale); x += spacing) {
      const sx = toX(x);
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
      ctx.fillText(String(x), sx + 4, 14);
    }
    for (let z = top; z <= v.cz + h / (2 * v.scale); z += spacing) {
      const sy = toY(z);
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
      ctx.fillText(String(z), 4, sy - 4);
    }

    // 島嶼：以半徑畫出輪廓，近景才補城市街區
    for (const isl of ((OS.World && OS.World.islands) || [])) {
      if (!visible(isl.x, isl.z, isl.radius + 40)) continue;
      const sx = toX(isl.x), sy = toY(isl.z);
      const r = Math.max(7, Math.min(220, isl.radius * v.scale));
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.84, 0, 0, Math.PI * 2);
      ctx.fillStyle = isl.mainland ? '#4c7050' : '#5f8060';
      ctx.fill();
      ctx.strokeStyle = 'rgba(212,240,205,.65)'; ctx.lineWidth = 1.5; ctx.stroke();
      if (r > 18 && isl.cityBlocks) {
        ctx.fillStyle = 'rgba(20,45,52,.42)';
        for (const b of isl.cityBlocks) {
          const bx = toX(b.x), by = toY(b.z);
          ctx.fillRect(bx - b.hw * v.scale, by - b.hd * v.scale, b.hw * v.scale * 2, b.hd * v.scale * 2);
        }
      }
      if (r > 12 || v.scale > 0.12) {
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        ctx.font = '600 12px sans-serif';
        ctx.fillText(isl.name || '島嶼', sx + r * 0.55, sy - r * 0.35);
      }
    }

    const marker = (x, z, color, label, icon) => {
      if (!visible(x, z)) return;
      const sx = toX(x), sy = toY(z);
      ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2);
      ctx.fillStyle = color; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.font = '600 11px sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(icon || '•', sx - 4, sy + 4);
      if (label && v.scale > 0.09) {
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.fillText(label, sx + 11, sy + 4);
      }
    };
    for (const s of ((OS.World && OS.World.sites) || [])) marker(s.x, s.z, '#d97706', s.name, '⚓');
    for (const wr of ((OS.World && OS.World.wrecks) || [])) if (wr.discovered) marker(wr.x, wr.z, '#a855f7', wr.name, '🧭');
    for (const pr of ((OS.World && OS.World.properties) || [])) marker(pr.x, pr.z, '#22c55e', pr.name, '🏠');
    for (const b of (game.boats || (game.boat ? [game.boat] : []))) {
      if (b && b.pos) marker(b.pos.x, b.pos.z, '#38bdf8', b.displayName ? b.displayName() : '船隻', '⛵');
    }
    for (const car of (game.groundBuilds || [])) {
      if (OS.isCarBuildType && OS.isCarBuildType(car.type)) marker(car.x, car.z, '#f59e0b', car.name || '車輛', '🚗');
    }
    if (this.waypoint && Number.isFinite(this.waypoint.x) && Number.isFinite(this.waypoint.z)) {
      const wx = toX(this.waypoint.x), wy = toY(this.waypoint.z);
      ctx.save(); ctx.translate(wx, wy); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#f43f5e'; ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = '600 11px sans-serif';
      ctx.fillText(this.waypoint.label || '航點', wx + 10, wy + 4);
    }

    // 玩家：箭頭永遠指向目前視線方位
    if (visible(p.x, p.z)) {
      const d = game.player.lookDir();
      ctx.save();
      ctx.translate(toX(p.x), toY(p.z));
      ctx.rotate(Math.atan2(d.x, -d.z));
      ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.strokeStyle = '#0ea5e9'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }

    // 比例尺與資訊列
    const barM = spacing, barPx = barM * v.scale;
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, h - 18); ctx.lineTo(14 + barPx, h - 18); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '11px sans-serif';
    ctx.fillText(barM + ' m', 16 + barPx, h - 14);
    const info = $('phoneMapInfo');
    if (info) info.textContent = '拖曳地圖、滾輪縮放 · 目前比例 1 格 ' + barM + ' m · 藍點是你，紅色菱形是航點。';
  },
  _drawPhoneStockChart() {
    const c = $('phoneStockChart');
    if (!c || !this.game) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const now = Math.floor((this.game.time || 0) / 30);
    const vals = [];
    for (let i = 59; i >= 0; i--) vals.push(this._phoneStockSample(now - i));
    let lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (hi - lo < 20) { const mid = (hi + lo) / 2; lo = mid - 10; hi = mid + 10; }
    const w = c.width, h = c.height, pad = 16;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(3,12,22,.72)'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(140,190,220,.14)'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = pad + (h - pad * 2) * i / 4;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    const point = (i) => ({
      x: pad + (w - pad * 2) * i / (vals.length - 1),
      y: pad + (h - pad * 2) * (1 - (vals[i] - lo) / (hi - lo))
    });
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(56,189,248,.38)'); grad.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.beginPath(); ctx.moveTo(pad, h - pad);
    for (let i = 0; i < vals.length; i++) { const q = point(i); ctx.lineTo(q.x, q.y); }
    ctx.lineTo(w - pad, h - pad); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < vals.length; i++) { const q = point(i); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 2.5; ctx.stroke();
    const last = point(vals.length - 1);
    ctx.beginPath(); ctx.arc(last.x, last.y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#e0f2fe'; ctx.fill();
    ctx.fillStyle = 'rgba(224,242,254,.82)'; ctx.font = '12px sans-serif';
    ctx.fillText('高 ' + Math.round(hi), 8, 20);
    ctx.fillText('低 ' + Math.round(lo), 8, h - 8);
    ctx.fillText('現在 ' + this._phoneStockPrice(), w - 118, 20);
    const label = $('phoneStockNow');
    if (label) label.textContent = this._phoneStockPrice();
  },
  _phoneForecast() { const w = OS.Weather; if (!w) return '資料不足'; const names=['晴朗','多雲','降雨','強風','暴雨']; const i=Math.floor((w.time||0)/60)%names.length; return names[i]+' → '+names[(i+1)%names.length]+' → '+names[(i+2)%names.length]; },
  _phoneStockPriceValue() { return this._phoneStockSample(Math.floor((this.game.time||0)/30)); },
  _phoneStockPrice() { return '◈ ' + this._phoneStockPriceValue(); },
  _phoneNearestBoat(game) { const boats=game.boats||[]; if(!boats.length) return '無'; let best=null,bd=1e9; for(const b of boats){const d=Math.hypot(b.pos.x-game.player.pos.x,b.pos.z-game.player.pos.z); if(d<bd){bd=d;best=b;}} return best? (best.displayName?best.displayName():'船隻')+' · '+Math.round(bd)+'m' : '無'; },
  _phoneNearestIsland(game) { const isls=(OS.World&&OS.World.islands)||[]; if(!isls.length) return '無'; let best=null,bd=1e9; for(const i of isls){const d=Math.hypot(i.x-game.player.pos.x,i.z-game.player.pos.z); if(d<bd){bd=d;best=i;}} return best? (best.name||'島嶼')+' · '+Math.round(bd)+'m' : '無'; },
  _phonePropertyList(game) {
    const props = (OS.World && OS.World.properties) ? OS.World.properties.slice() : [];
    if (!props.length) return '<div class="phoneCard small">這片海域目前沒有可購買地產。</div>';
    const p = game.player.pos;
    props.sort((a,b)=> (Math.hypot(a.x-p.x,a.z-p.z) - Math.hypot(b.x-p.x,b.z-p.z)));
    return props.slice(0, 12).map(pr => {
      const owned = !!(game.prog.islandProps && game.prog.islandProps[pr.id]) || pr.owned;
      const d = Math.round(Math.hypot(pr.x-p.x, pr.z-p.z));
      return `<div class="phoneCard"><div><b>${pr.name}</b> ${owned ? '<span class="ok">已擁有</span>' : ''}</div><div class="small">${pr.desc || ''}</div><div class="small">距離 ${d}m · ${owned ? '可前往互動' : '◈ ' + pr.price}</div>${owned ? '' : `<button class="gold" data-buy-prop="${pr.id}">購買</button>`}</div>`;
    }).join('');
  },
  _phoneVehicleList(game) {
    const p = game.player.pos;
    const items = [];
    const cars = (game.groundBuilds || []).filter(b => OS.isCarBuildType && OS.isCarBuildType(b.type));
    for (const c of cars) {
      const def = OS.GROUND_MODULES[c.type] || {};
      const d = Math.round(Math.hypot(c.x - p.x, c.z - p.z));
      const active = game.driveCar === c ? ' · 駕駛中' : '';
      const maxHp = (OS.GROUND_MODULES[c.type] && OS.GROUND_MODULES[c.type].hp) || 260;
      const hp = Number.isFinite(c.hp) ? c.hp : maxHp;
      const status = hp <= 0 ? ' · 已損毀' : '';
      items.push({ name: c.name || def.name || '車輛', type: '地面載具', info: `${def.name || c.carType || '車輛'} · HP ${Math.floor(hp)}/${maxHp} · 燃料 ${Math.max(0, Math.floor(c.fuel || 0))}${active}${status}`, x: c.x, z: c.z, d });
    }
    const boats = (game.boats && game.boats.length) ? game.boats : (game.boat ? [game.boat] : []);
    for (const b of boats) {
      const d = Math.round(Math.hypot(b.pos.x - p.x, b.pos.z - p.z));
      const tier = b.tier || 1;
      const active = (game.player.onBoat && game.boat === b) ? ' · 使用中' : '';
      items.push({ name: b.displayName ? b.displayName() : ('船隻 Lv.' + tier), type: '船隻', info: `Lv.${tier} · HP ${Math.floor(b.hp || 0)}/${Math.floor(b.maxHp ? b.maxHp() : 0)}${active}`, x: b.pos.x, z: b.pos.z, d });
    }
    if (game.submarine) {
      const s = game.submarine;
      const d = Math.round(Math.hypot(s.x - p.x, s.z - p.z));
      const active = game.player.mode === 'sub' ? ' · 駕駛中' : '';
      items.push({ name: '潛水艇', type: '潛水載具', info: `燃料 ${Math.max(0, Math.floor(s.fuel || 0))} · 耐久 ${Math.floor(s.hp || 0)}${active}`, x: s.x, z: s.z, d });
    }
    if (game.plane) {
      const pl = game.plane;
      const d = Math.round(Math.hypot(pl.x - p.x, pl.z - p.z));
      const active = game.player.mode === 'plane' ? ' · 駕駛中' : '';
      items.push({ name: '戰鬥機', type: '空中載具', info: `燃料 ${Math.max(0, Math.floor(pl.fuel || 0))} · 機體 ${Math.floor(pl.hp || 0)}${active}`, x: pl.x, z: pl.z, d });
    }
    if (!items.length) return '<div class="phoneCard small">目前沒有可管理的載具。建造或購買車輛、船隻、潛水艇、戰鬥機後會顯示在這裡。</div>';
    items.sort((a,b)=>a.d-b.d);
    return items.map((it, idx) => `<div class="phoneCard"><div><b>${it.name}</b> <span class="small">${it.type}</span></div><div class="small">${it.info}</div><div class="small">距離 ${it.d}m · 座標 X ${it.x.toFixed(1)} / Z ${it.z.toFixed(1)}</div><button data-vehicle-loc="${idx}" data-x="${it.x}" data-z="${it.z}" data-name="${encodeURIComponent(it.name)}">設為航點</button></div>`).join('');
  },
  _phoneCameraSourceCanvas() { return document.getElementById('gl'); },
  _drawPhoneCameraTo(ctx, w, h, capture) {
    const src = this._phoneCameraSourceCanvas();
    if (!src || !ctx) return false;
    const zoom = Math.max(1, Math.min(3, Number(this.phoneCameraZoom) || 1));
    const sw = src.width / zoom, sh = src.height / zoom;
    const sx = (src.width - sw) / 2, sy = (src.height - sh) / 2;
    ctx.clearRect(0, 0, w, h);
    const ev = Math.max(-1, Math.min(1, Number(this.phoneCameraExposure) || 0));
    const bright = 1 + ev * 0.45;
    ctx.save();
    ctx.filter = `brightness(${bright.toFixed(3)})`;
    ctx.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
    ctx.restore();

    // 照片只保留畫面本身與左下浮水印；取景器才疊格線、手動對焦與 REC
    if (!capture) {
      ctx.save();
      if (this.phoneCameraGrid !== false) {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        for (let i = 1; i <= 2; i++) {
          const gx = (w * i) / 3, gy = (h * i) / 3;
          ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
        }
      }
      const fp = this._phoneFocusPt;
      if (this._phoneFocusMode === 'lock' && fp && Date.now() - fp.t < 1800) {
        const age = M.clamp((Date.now() - fp.t) / 1800, 0, 1);
        const a = 1 - age;
        const fx = fp.x * w, fy = fp.y * h, fs = 18 + age * 6;
        ctx.strokeStyle = `rgba(255,220,120,${0.9 * a})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(fx - fs, fy - fs, fs * 2, fs * 2);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '12px sans-serif';
      ctx.fillText(zoom.toFixed(1) + 'x  EV ' + (ev > 0 ? '+' : '') + ev.toFixed(1), 10, 20);
      if (this._phoneRecording) {
        const sec = this._phoneRecStart ? Math.floor((Date.now() - this._phoneRecStart) / 1000) : 0;
        const mm = String(Math.floor(sec / 60)).padStart(2, '0');
        const ss = String(sec % 60).padStart(2, '0');
        const blink = Math.floor(Date.now() / 500) % 2 === 0;
        if (blink) {
          ctx.fillStyle = 'rgba(255,60,60,0.95)';
          ctx.beginPath(); ctx.arc(w - 18, 18, 6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillText((blink ? '● ' : '  ') + 'REC ' + mm + ':' + ss, w - 100, 22);
      }
      ctx.restore();
    } else {
      // 左下遊戲浮水印：照片與縮圖都會保留，不進入進度存檔
      const title = 'Ocean Survival: Deep Horizon';
      const sub = '海洋生存：深淵地平線';
      const mainSize = Math.max(13, Math.round(w * 0.026));
      const subSize = Math.max(10, Math.round(mainSize * 0.72));
      ctx.save();
      ctx.font = `700 ${mainSize}px Arial, sans-serif`;
      const tw = Math.max(ctx.measureText(title).width, subSize * sub.length * 0.95);
      const padX = Math.round(mainSize * 0.7), padY = Math.round(mainSize * 0.45);
      const boxW = Math.min(w - 12, tw + padX * 2);
      const boxH = mainSize + subSize + padY * 2 + 3;
      const x = Math.max(6, Math.round(w * 0.018));
      const y = h - boxH - x;
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(x, y, boxW, boxH);
      ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = 4;
      ctx.fillStyle = 'rgba(255,255,255,.96)';
      ctx.font = `700 ${mainSize}px Arial, sans-serif`;
      ctx.fillText(title, x + padX, y + padY + mainSize);
      ctx.font = `${subSize}px sans-serif`;
      ctx.fillStyle = 'rgba(190,225,245,.92)';
      ctx.fillText(sub, x + padX, y + padY + mainSize + subSize + 2);
      ctx.restore();
    }
    return true;
  },
  _startPhoneCameraPreview() {
    if (this._phoneCamRaf) cancelAnimationFrame(this._phoneCamRaf);
    const tick = () => {
      if (!(OS.UI && OS.UI.open === 'phone' && OS.UI.phoneApp === 'camera')) { this._phoneCamRaf = 0; return; }
      const c = document.getElementById('phoneCamPreview');
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) this._drawPhoneCameraTo(ctx, c.width, c.height);
      }
      this._updatePhoneViewfinder();
      const st = $('phoneCamRecState');
      if (st) {
        const rec = !!this._phoneRecording;
        const sec = rec && this._phoneRecStart ? Math.floor((Date.now() - this._phoneRecStart) / 1000) : 0;
        const recTxt = rec ? `錄影中 ${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}` : '待機中';
        st.textContent = recTxt + (this.phoneCameraFullscreen ? ' · 全螢幕取景中' : '');
      }
      this._phoneCamRaf = requestAnimationFrame(tick);
    };
    this._phoneCamRaf = requestAnimationFrame(tick);
  },
  _phoneCanvasLooksBlack(canvas) {
    try {
      const w = canvas.width, h = canvas.height;
      if (!w || !h) return true;
      const s = document.createElement('canvas');
      s.width = 16; s.height = 9;
      const ctx = s.getContext('2d', { willReadFrequently: true });
      if (!ctx) return false;
      ctx.drawImage(canvas, 0, 0, s.width, s.height);
      const d = ctx.getImageData(0, 0, s.width, s.height).data;
      let sum = 0, count = 0;
      for (let i = 0; i < d.length; i += 4) { sum += (d[i] + d[i + 1] + d[i + 2]) / 3; count++; }
      return count > 0 && (sum / count) < 2;
    } catch (_) { return false; }
  },
  phoneTakePhoto() {
    try {
      const src = this._phoneCameraSourceCanvas();
      if (!src || !src.width || !src.height) { this.toast('找不到畫面。', 'bad'); return; }
      const out = document.createElement('canvas');
      out.width = src.width; out.height = src.height;
      const ctx = out.getContext('2d');
      if (!this._drawPhoneCameraTo(ctx, out.width, out.height, true)) { this.toast('拍照失敗。', 'bad'); return; }
      if (this._phoneCanvasLooksBlack(out)) {
        this.toast('畫面尚未準備好，請稍後再拍。', 'info');
        return;
      }
      const flash = $('phoneViewfinderFlash');
      const vf = $('phoneViewfinder');
      if (flash) {
        if (vf) vf.classList.remove('hidden');
        flash.classList.remove('hidden'); flash.classList.add('show');
        setTimeout(() => {
          flash.classList.remove('show');
          setTimeout(() => { flash.classList.add('hidden'); this._updatePhoneViewfinder(); }, 180);
        }, 60);
      }
      this.phoneShutterUntil = Date.now() + 220;
      this._phoneFocusPulse(this._phoneFocusMode || 'auto');
      if (OS.game && OS.game.shake) OS.game.shake(0.08, 0.08);
      if (navigator.vibrate) try { navigator.vibrate(18); } catch (_) {}
      if (OS.Audio && OS.Audio.tick) try { OS.Audio.tick(); } catch (_) {}
      try {
        const thumb = document.createElement('canvas');
        thumb.width = 160; thumb.height = 90;
        const tctx = thumb.getContext('2d');
        if (tctx) { tctx.drawImage(out, 0, 0, 160, 90); this._phoneLastPhoto = thumb.toDataURL('image/jpeg', 0.72); }
      } catch (_) {}
      const name = 'ocean-survival-photo-' + Date.now() + '.png';
      const download = (href) => {
        const a = document.createElement('a');
        a.download = name; a.href = href; a.click();
        const lp = $('phoneCamLastPhoto');
        if (lp && this._phoneLastPhoto) { lp.src = this._phoneLastPhoto; lp.style.display = ''; const lt = lp.nextElementSibling; if (lt) lt.textContent = '已儲存上次拍照縮圖'; }
        this.toast('照片已下載。', 'good');
      };
      if (out.toBlob) {
        out.toBlob((blob) => {
          if (!blob) { download(out.toDataURL('image/png')); return; }
          const url = URL.createObjectURL(blob);
          download(url);
          setTimeout(() => URL.revokeObjectURL(url), 4000);
        }, 'image/png');
      } else {
        download(out.toDataURL('image/png'));
      }
    } catch (e) { this.toast('拍照失敗：' + (e && e.message || e), 'bad'); }
  },
  phoneToggleRecord() {
    if (this._phoneRecording) { this._stopPhoneRecording(); return; }
    try {
      const src = this._phoneCameraSourceCanvas();
      if (!src || !src.captureStream) { this.toast('此裝置不支援畫面錄影。', 'bad'); return; }
      const stream = src.captureStream(30);
      const chunks = [];
      let mime = '';
      // 優先使用瀏覽器原生 MP4（H.264），不支援時才退回 WebM；不依賴第三方編碼器
      const types = [
        'video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4',
        'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'
      ];
      if (window.MediaRecorder && MediaRecorder.isTypeSupported) {
        for (const m of types) { if (MediaRecorder.isTypeSupported(m)) { mime = m; break; } }
      }
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      this._phoneRecorder = rec;
      this._phoneRecChunks = chunks;
      this._phoneRecording = true;
      this._phoneRecStart = Date.now();
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = () => {
        try {
          const type = rec.mimeType || mime || 'video/webm';
          const blob = new Blob(chunks, { type });
          const url = URL.createObjectURL(blob);
          const ext = /mp4/i.test(type) ? 'mp4' : 'webm';
          const a = document.createElement('a');
          a.href = url; a.download = 'ocean-survival-video-' + Date.now() + '.' + ext;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          this.toast('影片已下載（' + ext.toUpperCase() + '）。', 'good');
        } catch (err) { this.toast('影片下載失敗：' + (err && err.message || err), 'bad'); }
        this._phoneRecording = false; this._phoneRecorder = null; this._phoneRecChunks = null; this._phoneRecStart = 0;
        const st = $('phoneCamRecState'); if (st) st.textContent = '待機中' + (this.phoneCameraFullscreen ? ' · 全螢幕取景中' : '');
        const btn = $('phoneCameraRec'); if (btn) btn.textContent = '開始錄影';
        const vfRec = $('phoneVfRec'); if (vfRec) vfRec.textContent = '錄影';
        this._updatePhoneViewfinder();
      };
      rec.start(250);
      this.toast('開始錄影。', 'info');
      const st = $('phoneCamRecState'); if (st) st.textContent = '錄影中…' + (this.phoneCameraFullscreen ? ' · 全螢幕取景中' : '');
      const btn = $('phoneCameraRec'); if (btn) btn.textContent = '停止錄影';
      const vfRec = $('phoneVfRec'); if (vfRec) vfRec.textContent = '停止錄影';
      this._updatePhoneViewfinder();
    } catch (e) { this._phoneRecording = false; this.toast('錄影失敗：' + (e && e.message || e), 'bad'); }
  },
  _stopPhoneRecording() {
    try { if (this._phoneRecorder && this._phoneRecorder.state !== 'inactive') this._phoneRecorder.stop(); } catch (_) { this._phoneRecording = false; }
  },

  /* ------------------------------------------------------------ 漂流交易 */
  openTrade(drifter) {
    this.tradeDrifter = drifter;
    this.renderTrade();
    this.show('trade');
  },
  renderTrade() {
    const game = this.game, p = game.player, d = this.tradeDrifter || game.drifter;
    const grid = $('tradeGrid');
    if (!d || !grid) { this.closeAll(); return; }
    if (d.kind !== 'trader') {
      $('tradeSub').textContent = '求救訊號：' + d.story;
      if (d.rescued) {
        grid.innerHTML = `<div class="card"><div class="cardTop"><b>已救援</b><span class="tag ok">安全</span></div>
          <p>${d.name} 已經把船划向最近的航道。他會記得你的燈。 </p></div>`;
        $('tradeHint').textContent = '聲望 +12 · 精神 +12';
        return;
      }
      const need = d.need;
      const can = Object.keys(need).every(k => (p.inv[k] || 0) >= need[k]);
      grid.innerHTML = `<div class="card ${can ? '' : 'disabled'}">
        <div class="cardTop"><b>給予物資</b><span class="tag">遇難者</span></div>
        <p>${d.name} 抓著半沉的貨櫃，嘴唇發白。再過不久，鯊魚就會找到他。</p>
        <div class="cost">${Object.keys(need).map(k => `<span class="${(p.inv[k] || 0) >= need[k] ? 'ok' : 'no'}">${OS.ITEM_NAME[k] || k} ${need[k]}</span>`).join('')}</div>
        <div class="cost" style="margin-top:8px">${Object.keys(d.reward).map(k => `<span class="ok">可獲得 ${OS.ITEM_NAME[k] || k} ${d.reward[k]}</span>`).join('')}</div>
      </div>`;
      $('tradeHint').textContent = can ? '聲望 +12 · 精神 +12 · 他會記住你。' : '你身上的物資不夠。先回去準備。';
      const card = grid.firstChild;
      if (card && can) card.onclick = () => { if (game.rescueDrifter()) this.closeAll(); };
      return;
    }
    const mult = game.tradeMul();
    $('tradeSub').textContent = '「' + d.name + '」的船靠了過來。聲望 ' + Math.round(game.rep) +
      ' · 今日行情 ' + (mult >= 1 ? '+' : '') + Math.round((mult - 1) * 100) + '% · ' +
      (OS.Weather.cur.storm > 0.5 ? '風暴中價格偏高。' : '海面還算平靜。');
    grid.innerHTML = '';
    d.offers.forEach((o, i) => {
      const can = game.canAfford(o.pay);
      const card = document.createElement('div');
      card.className = 'card' + (can ? '' : ' disabled');
      card.innerHTML = `<div class="cardTop"><b>${o.title}</b><span class="tag ${o.best ? 'ok' : ''}">${o.best ? '划算' : '交易'}</span></div>
        <p>${o.flavor}</p>
        <div class="cost"><span class="no">付出</span>${Object.keys(o.pay).map(k => `<span class="${(p.inv[k] || 0) >= o.pay[k] ? 'ok' : 'no'}">${OS.ITEM_NAME[k] || k} ${o.pay[k]}</span>`).join('')}</div>
        <div class="cost" style="margin-top:6px"><span class="ok">獲得</span>${Object.keys(o.get).map(k => `<span class="ok">${OS.ITEM_NAME[k] || k} ${o.get[k]}</span>`).join('')}</div>`;
      card.onclick = () => {
        if (!can) { this.toast('你的物資不夠。', 'bad'); return; }
        game.doTrade(i);
        this.renderTrade();
      };
      grid.appendChild(card);
    });
    $('tradeHint').textContent = '行情每日、每場天氣都會變動；聲望越高，付出的材料越少。';
  },

  /* ------------------------------------------------------------ 海上市場 */
  openMarket(tab) {
    if (tab) this.marketTab = tab;
    this.renderMarket();
    this.show('market');
  },
  renderMarket() {
    const game = this.game, P = OS.Progression;
    if (!P) return;
    $('marketCoin').textContent = game.prog.coins;
    const mult = game.tradeMul();
    const cs = game.catStats ? game.catStats() : null;
    const bait = OS.Catalog ? OS.Catalog.activeBait(game) : null;
    $('marketSub').textContent = '今日行情 ' + (mult >= 1 ? '+' : '') + Math.round((mult - 1) * 100) +
      '%　聲望 ' + Math.round(game.rep) +
      '　·　商城 ' + (OS.Catalog ? OS.Catalog.count : 0) + ' 件' +
      (cs ? '　·　收藏 ' + cs._owned + ' / ' + cs._total : '') +
      (bait ? '　·　餌料：' + bait.item.name + ' ×' + bait.uses : '');
    const tabs = $('marketTabs');
    if (tabs) tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.mtab === this.marketTab));
    const sellPane = $('marketSellPane'), shopPane = $('marketShopPane'), casinoPane = $('marketCasinoPane');
    if (sellPane) sellPane.classList.toggle('hidden', this.marketTab !== 'sell');
    if (shopPane) shopPane.classList.toggle('hidden', this.marketTab !== 'shop');
    if (casinoPane) casinoPane.classList.toggle('hidden', this.marketTab !== 'casino');
    if (this.marketTab === 'shop') {
      this.renderShop();
    } else if (this.marketTab === 'casino') {
      this.renderCasino(null, $('marketCasinoBody'));
      $('marketHint').textContent = '最低下注 ◈ 10,000。小獎可能是金幣或物品，大獎最高 ◈ 1,000,000。';
    } else {
      this.renderSell();
      $('marketHint').textContent = '價格每天與天氣變動。稀有魚、珍藏與圖鑑完成度都會提高售價。';
    }
  },
  renderSell() {
    const game = this.game, p = game.player, P = OS.Progression;
    const sell = $('marketSell');
    const keys = Object.keys(P.PRICES).filter(k => (p.inv[k] || 0) > 0);
    keys.sort((a, b) => P.sellPrice(game, b) * (p.inv[b] || 0) - P.sellPrice(game, a) * (p.inv[a] || 0));
    sell.innerHTML = '';
    if (!keys.length) {
      sell.innerHTML = '<p class="emptyText">目前沒有可賣的東西。拿起釣竿（6），或出海打撈漂流物。</p>';
      return;
    }
    for (const k of keys) {
      const price = P.sellPrice(game, k), qty = p.inv[k];
      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `<div class="cardTop"><b>${OS.ITEM_NAME[k] || k}</b><span class="tag ok">◈ ${price} / 個</span></div>
        <p>持有 ${qty}　·　全部可換 ◈ ${price * qty}</p>
        <div class="cardBtns">
          <button data-n="1">賣出 1</button>
          <button data-n="${qty}" class="gold">全部賣出</button>
        </div>`;
      card.querySelectorAll('button').forEach(btn => {
        btn.onclick = () => {
          const n = Math.min(qty, parseInt(btn.dataset.n, 10) || 1);
          game.sellItem(k, n);
          this.renderMarket();
        };
      });
      sell.appendChild(card);
    }
  },
  renderShop() {
    const game = this.game, C = OS.Catalog;
    if (!C) return;
    const cats = $('shopCats');
    if (cats) cats.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.cat === this.shopCat));
    const countEl = $('shopCount');
    if (countEl) countEl.textContent = '(' + C.count + ')';
    const cs = game.catStats ? game.catStats() : { _owned: 0, _total: C.permanentCount, _pct: 0 };
    const specials = C.specialIds(game);
    const q = this.shopQuery || '';
    let list = C.items.filter(it => {
      if (this.shopCat !== 'all' && it.cat !== this.shopCat) return false;
      if (!q) return true;
      return (it.name + ' ' + it.catName + ' ' + it.effectText + ' ' + (it.desc || '')).toLowerCase().indexOf(q) >= 0;
    });
    const rar = id => C.rarityOrder(id);
    if (this.shopSort === 'priceAsc') list.sort((a, b) => C.price(game, a) - C.price(game, b));
    else if (this.shopSort === 'priceDesc') list.sort((a, b) => C.price(game, b) - C.price(game, a));
    else if (this.shopSort === 'rarity') list.sort((a, b) => rar(b.rarity) - rar(a.rarity) || C.price(game, a) - C.price(game, b));
    else if (this.shopSort === 'owned') {
      const own = it => (game.prog.catalog.owned[it.id] ? 1 : 0);
      list.sort((a, b) => own(b) - own(a) || rar(b.rarity) - rar(a.rarity));
    } else {
      const catIdx = {};
      C.CATS.forEach((c, i) => catIdx[c.id] = i);
      list.sort((a, b) => {
        const sa = specials.indexOf(a.id) >= 0 ? 0 : 1, sb = specials.indexOf(b.id) >= 0 ? 0 : 1;
        return sa - sb || (catIdx[a.cat] - catIdx[b.cat]) || (a.tier - b.tier);
      });
    }
    const per = 24;
    const pages = Math.max(1, Math.ceil(list.length / per));
    if (this.shopPage >= pages) this.shopPage = pages - 1;
    if (this.shopPage < 0) this.shopPage = 0;
    const start = this.shopPage * per;
    const page = list.slice(start, start + per);
    const buy = $('marketBuy');
    buy.innerHTML = '';
    if (!list.length) {
      buy.innerHTML = '<p class="emptyText">找不到符合條件的商品。試試其他關鍵字或分類。</p>';
    }
    for (const item of page) {
      const price = C.price(game, item);
      const owned = !!item.permanent && !!game.prog.catalog.owned[item.id];
      const placeStock = (game.prog.catalog.stock || {})[item.id] || 0;
      const can = game.prog.coins >= price && !owned;
      const special = specials.indexOf(item.id) >= 0;
      const stock = game.prog.catalog.bait[item.id] || 0;
      const active = game.prog.catalog.activeBait === item.id;
      const stateText = owned ? '已擁有'
        : item.placeType ? '可放置 ×' + placeStock
          : item.effect && item.effect.key === 'createSeaLand' ? '立即填海造陸'
            : item.consumable ? '庫存 ' + stock + ' · ×' + item.uses + ' 次'
              : item.instant ? '立即使用' : '永久';
      const card = document.createElement('div');
      card.className = 'card shopCard rar-' + item.rarity + (owned ? ' owned' : '') + (can ? '' : ' disabled');
      card.innerHTML = `<div class="shopHead"><span class="shopThumb">${OS.Thumbs.item(item, 48)}</span>
          <div class="shopTitle"><div class="cardTop"><b>${item.name}</b><span class="tag rarityTag">${item.rarityName}</span></div>
          <span class="tiny catTag">${item.catName} · T${item.tier}</span></div></div>
        <p class="shopDesc">${item.effectText}</p>
        <div class="shopFoot">
          <span class="tag ${special ? 'gold' : ''}">◈ ${price}${special ? ' 特價' : ''}</span>
          <span class="tiny">${stateText}</span>
        </div>
        <div class="cardBtns">
          <button class="gold" ${can ? '' : 'disabled'}>${owned ? '已收藏' : item.placeType && placeStock > 0 ? '再買一件' : '購買'}</button>
          ${item.consumable && stock > 0 ? `<button data-use>${active ? '使用中' : '設為餌料'}</button>` : ''}
        </div>`;
      card.querySelector('button').onclick = () => {
        if (!can) { if (owned) this.toast('已擁有這件收藏。', 'info'); else this.toast('金幣不足。', 'bad'); return; }
        game.buyCatalogItem(item);
        this.renderMarket();
      };
      const use = card.querySelector('[data-use]');
      if (use) use.onclick = () => {
        game.prog.catalog.activeBait = item.id;
        this.toast('已選用餌料：' + item.name, 'good');
        this.renderMarket();
      };
      buy.appendChild(card);
    }
    const meta = $('shopMeta');
    if (meta) {
      meta.innerHTML = `顯示 <b>${list.length ? start + 1 : 0}–${Math.min(start + per, list.length)}</b> / 共 <b>${list.length}</b> 件` +
        `　·　已收藏 <b>${cs._owned}</b> / ${cs._total}（${Math.round(cs._pct * 100)}%）` +
        `　·　收藏聲望 <b>${cs._prestige}</b>　·　今日特價 <b>${specials.length}</b> 件`;
    }
    const pager = $('shopPager');
    if (pager) {
      pager.innerHTML = '';
      const mk = (label, target, disabled) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.disabled = !!disabled;
        b.onclick = () => { this.shopPage = target; this.renderShop(); };
        pager.appendChild(b);
      };
      mk('‹ 上一頁', this.shopPage - 1, this.shopPage <= 0);
      const info = document.createElement('span');
      info.textContent = '第 ' + (this.shopPage + 1) + ' / ' + pages + ' 頁';
      pager.appendChild(info);
      mk('下一頁 ›', this.shopPage + 1, this.shopPage >= pages - 1);
    }
    $('marketHint').textContent = '車輛與填海地塊採商城額度：買一件只能放一件，放置時扣一張；永久收藏不重複扣款，餌料每次拋竿消耗一次。';
  },

  /* -------------------------------------------------------------- 遊戲百科 */
  openWiki() {
    this.renderWiki();
    this.show('wiki');
  },
  renderWiki() {
    const tabs = $('wikiTabs');
    if (tabs) tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.wiki === this.wikiTab));
    $('wikiBody').querySelectorAll('.wikiPage').forEach(sec => {
      if (!sec.querySelector('.wikiArt')) {
        const art = document.createElement('div');
        art.className = 'wikiArt';
        art.innerHTML = OS.Thumbs.wiki(sec.dataset.wiki, 76);
        sec.insertBefore(art, sec.firstChild);
      }
      sec.classList.toggle('hidden', sec.dataset.wiki !== this.wikiTab);
    });
  },

  /* ------------------------------------------------------------ 深海圖鑑 */
  openCodex(tab) {
    if (tab) this.codexTab = tab;
    this.codexTab = this.codexTab || 'fish';
    this.renderCodex();
    this.show('codex');
  },
  renderCodex() {
    const game = this.game, P = OS.Progression, list = OS.FISH_TABLE || [];
    if (!P) return;
    this.codexTab = this.codexTab || 'fish';
    const tabs = $('codexTabs');
    if (tabs && !tabs._bound) {
      tabs._bound = true;
      tabs.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ctab]');
        if (!b) return;
        this.codexTab = b.dataset.ctab;
        this.renderCodex();
      });
    }
    if (tabs) tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.ctab === this.codexTab));
    const fishPane = $('codexFishPane'), wreckPane = $('codexWreckPane');
    if (fishPane) fishPane.classList.toggle('hidden', this.codexTab !== 'fish');
    if (wreckPane) wreckPane.classList.toggle('hidden', this.codexTab !== 'wreck');

    if (this.codexTab === 'wreck') {
      this.renderWreckCodex();
      return;
    }

    if (!list.length) return;
    const found = P.codexCount(game);
    const total = list.length;
    const pct = total ? found / total : 0;
    $('codexTitle').textContent = '已記錄 ' + found + ' / ' + total + ' 種';
    $('codexPct').textContent = Math.round(pct * 100) + '%';
    $('codexSub').textContent = '圖鑑完成度會提高所有漁獲售價（目前 +' +
      (Math.min(15, found * 0.5)).toFixed(1) + '%）。新物種與 10 / 20 / 30 種里程碑都有金幣獎勵。';
    let best = 0, rarest = null, deepest = 0;
    for (const f of list) {
      const r = game.prog.codex[f.id];
      if (!r) continue;
      if (r.best > best) best = r.best;
      if (f.rare) rarest = f;
      deepest = Math.max(deepest, f.depth[1]);
    }
    const stats = $('codexStats');
    if (stats) {
      stats.innerHTML = `<span>最大紀錄 <b>${best ? best.toFixed(1) + ' kg' : '—'}</b></span>
        <span>稀有物種 <b>${rarest ? rarest.name : '尚未記錄'}</b></span>
        <span>最深棲地 <b>${deepest} m</b></span>
        <span>收藏聲望 <b>${(game.catStats ? game.catStats()._prestige : 0)}</b></span>`;
    }
    const grid = $('codexGrid');
    grid.innerHTML = '';
    for (const f of list) {
      const r = game.prog.codex[f.id];
      const known = r && r.n > 0;
      const card = document.createElement('div');
      card.className = 'card codexCard' + (known ? ' known' : ' unknown') + (f.rare ? ' rareFish' : '');
      if (known) {
        card.innerHTML = `<div class="codexHead"><span class="codexThumb">${OS.Thumbs.fish(f, true, 50)}</span>
          <div class="cardTop"><b>${f.name}</b><span class="tag ${f.rare ? 'gold' : ''}">${f.rare ? '稀有' : '常見'}</span></div></div>
          <p class="shopDesc">${f.desc || ''}</p>
          <div class="codexMeta">
            <span>捕獲 <b>${r.n}</b></span>
            <span>最大 <b>${r.best.toFixed(1)} kg</b></span>
            <span>深度 <b>${f.depth[0]}–${f.depth[1]} m</b></span>
          </div>`;
      } else {
        card.innerHTML = `<div class="codexHead"><span class="codexThumb">${OS.Thumbs.fish(f, false, 50)}</span>
          <div class="cardTop"><b>？？？</b><span class="tag">未記錄</span></div></div>
          <p class="shopDesc">在 ${f.depth[0]}–${f.depth[1]} m 的水層可能遇到。</p>
          <div class="codexMeta">
            <span>釣竿需求 <b>Lv.${f.minRod || 1}</b></span>
            <span>${f.rare ? '稀有物種' : '常見物種'}</span>
          </div>`;
      }
      grid.appendChild(card);
    }
  },
  renderWreckCodex() {
    const game = this.game;
    const defs = OS.WRECK_DEFS || [];
    const wc = (game.prog && game.prog.wreckCodex) ? game.prog.wreckCodex : {};
    const found = defs.filter(d => wc[d.id] && wc[d.id].discovered).length;
    const total = defs.length || 20;
    const pct = total ? found / total : 0;
    const t = $('wreckCodexTitle'); if (t) t.textContent = '已發現 ' + found + ' / ' + total;
    const p = $('wreckCodexPct'); if (p) p.textContent = Math.round(pct * 100) + '%';
    const sub = $('wreckCodexSub'); if (sub) sub.textContent = '潛入深海探索遺骸，首次發現與搜索可獲得補給與金幣。';
    const stats = $('wreckCodexStats');
    if (stats) {
      const looted = defs.filter(d => wc[d.id] && wc[d.id].looted).length;
      stats.innerHTML = `<span>已發現 <b>${found}</b></span><span>已搜索 <b>${looted}</b></span><span>總遺骸 <b>${total}</b></span><span>完成度 <b>${Math.round(pct*100)}%</b></span>`;
    }
    const grid = $('wreckCodexGrid');
    if (!grid) return;
    grid.innerHTML = '';
    for (const d of defs) {
      const r = wc[d.id] || {};
      const known = !!r.discovered;
      const card = document.createElement('div');
      card.className = 'card codexCard' + (known ? ' known' : ' unknown');
      if (known) {
        const reward = d.reward || {};
        const rewardTxt = Object.keys(reward).map(k => k === 'coins' ? ('◈'+reward[k]) : ((OS.ITEM_NAME[k]||k)+'×'+reward[k])).join(' · ');
        card.innerHTML = `<div class="codexHead"><div class="cardTop"><b>${d.name}</b><span class="tag ${r.looted?'':'gold'}">${r.looted?'已搜索':'已發現'}</span></div></div>
          <p class="shopDesc">${d.desc || ''}</p>
          <div class="codexMeta">
            <span>深度 <b>${d.depth} m</b></span>
            <span>獎勵 <b>${rewardTxt || '—'}</b></span>
          </div>`;
      } else {
        card.innerHTML = `<div class="codexHead"><div class="cardTop"><b>？？？</b><span class="tag">未發現</span></div></div>
          <p class="shopDesc">深海中可能存在未知遺骸，駕駛潛水艇探索可解鎖。</p>
          <div class="codexMeta"><span>深度 <b>${d.depth} m</b></span><span>狀態 <b>未知</b></span></div>`;
      }
      grid.appendChild(card);
    }
  },

  /* ------------------------------------------------------------ 升級工坊 */
  openUpgrade(tab) {
    if (tab) this.upTab = tab;
    this.renderUpgrade();
    this.show('upgrade');
  },
  openShelter(shelter) {
    this.focusShelter = shelter || null;
    this.upTab = 'shelter';
    this.renderUpgrade();
    this.show('upgrade');
  },
  costHtml(game, cost) {
    const P = OS.Progression;
    return P.costText(game, cost, true).map(c =>
      `<span class="${c.ok ? 'ok' : 'no'}">${c.name} ${c.need}</span>`).join('');
  },
  renderUpgrade() {
    const game = this.game, p = game.player, P = OS.Progression;
    if (!P) return;
    $('upCoin').textContent = game.prog.coins;
    const tabs = $('upTabs');
    if (tabs) tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === this.upTab));
    const body = $('upBody');
    const hint = $('upHint');
    body.innerHTML = '';
    hint.textContent = '所有升級都是永久累加，不會覆蓋你既有的建造、設施與佈置。';

    if (this.upTab === 'rod') {
      const cur = P.rodStats(game.prog.rodTier);
      const next = P.nextRod(game.prog.rodTier);
      const can = !!next && P.canPay(game, next.cost);
      body.innerHTML = `<div class="upNext">
        <div>
          <div class="lv">目前 Lv.${cur.lv} · ${cur.name}</div>
          <h3>${next ? '升級至 Lv.' + next.lv + ' · ' + next.name : '已達最高階'}</h3>
          <p>${next ? next.desc : cur.desc}</p>
          <div class="cost" style="margin-top:8px">
            <span class="ok">拋投距離 +${cur.reach}m</span>
            <span class="ok">咬鉤時間 ×${cur.bite.toFixed(2)}</span>
            <span class="ok">張力上升 ×${cur.tension.toFixed(2)}</span>
            <span class="ok">稀有魚 ${Math.round(cur.rare * 100)}%</span>
            <span class="ok">鬆線容許 ${cur.slack.toFixed(1)}s</span>
          </div>
          ${next ? `<div class="cost" style="margin-top:8px">${this.costHtml(game, next.cost)}</div>` : ''}
        </div>
        <div class="cardBtns" style="flex-direction:column;align-items:center">
          <div class="rodPreview">
            ${OS.Thumbs.inv('rod', 72, cur.lv)}
            ${next ? '<span class="rodArrow">➜</span>' + OS.Thumbs.inv('rod', 72, next.lv) : ''}
          </div>
          <span class="small">${next ? 'Lv.' + cur.lv + ' ➜ Lv.' + next.lv + ' 外觀同步進化' : '已達最高外觀'}</span>
          <button id="btnUpRod" class="gold" ${can ? '' : 'disabled'}>${next ? '升級 ◈ ' + next.cost.coins : '最高階'}</button>
        </div>
      </div>
      <p class="small">那支永久不壞的舊釣竿會一直保留；每次升級都會換上更精緻的竿身、更多導環與更先進的捲線器，外觀也看得出來愈來愈高級。</p>`;
      const b = $('btnUpRod');
      if (b) b.onclick = () => {
        if (game.upgradeRod()) {
          this.renderUpgrade();
          if (this.buildHotbar) this.buildHotbar(game);
        }
      };
      return;
    }

    if (this.upTab === 'knife') {
      const cur = P.knifeStats(game.prog.knifeTier);
      const next = P.nextKnife(game.prog.knifeTier);
      const can = !!next && P.canPay(game, next.cost);
      body.innerHTML = `<div class="upNext">
        <div>
          <div class="lv">目前 Lv.${cur.lv} · ${cur.name}</div>
          <h3>${next ? '升級至 Lv.' + next.lv + ' · ' + next.name : '已達最高階'}</h3>
          <p>${next ? next.desc : cur.desc}</p>
          <div class="cost" style="margin-top:8px">
            <span class="ok">揮砍傷害 ${cur.dmg}</span>
            <span class="ok">攻擊距離 ${cur.reach.toFixed(1)}m</span>
            <span class="ok">揮砍間隔 ${cur.cd.toFixed(2)}s</span>
          </div>
          ${next ? `<div class="cost" style="margin-top:8px">
            <span class="ok">傷害 +${next.dmg - cur.dmg}</span>
            <span class="ok">間隔 −${(cur.cd - next.cd).toFixed(2)}s</span>
          </div><div class="cost" style="margin-top:8px">${this.costHtml(game, next.cost)}</div>` : ''}
        </div>
        <div class="cardBtns" style="flex-direction:column;align-items:center">
          <div class="rodPreview">
            ${OS.Thumbs.inv('knife', 72, cur.lv)}
            ${next ? '<span class="rodArrow">➜</span>' + OS.Thumbs.inv('knife', 72, next.lv) : ''}
          </div>
          <span class="small">${next ? 'Lv.' + cur.lv + ' ➜ Lv.' + next.lv + ' 刀身同步進化' : '已達最高外觀'}</span>
          <button id="btnUpKnife" class="gold" ${can ? '' : 'disabled'}>${next ? '升級 ◈ ' + next.cost.coins : '最高階'}</button>
        </div>
      </div>
      <p class="small">這把小刀永遠不會壞，開局就會一直在背包裡。升級只會換上更銳利的刀身與更精美的護手，並提升對鯊魚的揮砍傷害。按 V 或點快捷欄第九格即可拿在手上。</p>`;
      const kb = $('btnUpKnife');
      if (kb) kb.onclick = () => {
        if (game.upgradeKnife()) {
          this.renderUpgrade();
          if (this.buildHotbar) this.buildHotbar(game);
        }
      };
      return;
    }

    if (this.upTab === 'raft') {
      const cur = P.raftStats(game.prog.raftLevel);
      const next = P.nextRaft(game.prog.raftLevel);
      const can = !!next && P.canPay(game, next.cost);
      body.innerHTML = `<div class="upNext">
        <div>
          <div class="lv">目前 Lv.${game.prog.raftLevel} · ${cur.name}</div>
          <h3>${next ? '升級至 Lv.' + next.lv + ' · ' + next.name : '已達最高階 · 深海地平線號'}</h3>
          <p>${next ? next.desc : cur.desc}</p>
          <div class="cost" style="margin-top:8px">
            <span class="ok">甲板 ${game.raft.cells.size} / ${game.raft.maxCells()} 格</span>
            <span class="ok">浮力 ×${cur.buoy.toFixed(2)}</span>
            <span class="ok">航速 ×${cur.speed.toFixed(2)}</span>
            <span class="ok">船體階級 ${cur.hull}</span>
          </div>
          ${next ? `<div class="cost" style="margin-top:8px">${this.costHtml(game, next.cost)}</div>` : ''}
        </div>
        <div class="cardBtns" style="flex-direction:column">
          <button id="btnUpRaft" class="gold" ${can ? '' : 'disabled'}>${next ? '升級 ◈ ' + next.cost.coins : '最高階'}</button>
        </div>
      </div>
      <p class="small">升級會自動向外擴建甲板，只新增空格，不會覆蓋你已建造的設施。木筏是你的行動基地；豪華郵輪請從「船隻」分頁獨立升級。</p>`;
      const b = $('btnUpRaft');
      if (b) b.onclick = () => { if (game.upgradeRaft()) this.renderUpgrade(); };
      return;
    }

    if (this.upTab === 'boat') {
      const tier = game.prog.boatTier || 0;
      const boats = game.boats || (game.boat ? [game.boat] : []);
      const fleetMaxTier = boats.reduce((m, b) => Math.max(m, b ? (b.tier || 1) : 0), tier);
      const lv1 = P.boatStats(1);
      const lv1Cost = lv1 ? lv1.cost : null;
      const canBuyLv1 = !!lv1Cost && P.canPay(game, lv1Cost);
      const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      let html = `<div class="upNext">
        <div>
          <div class="lv">艦隊管理 · 已解鎖最高階 Lv.${fleetMaxTier || 0}</div>
          <h3>船隻艦隊（${boats.length} 艘）</h3>
          <p>每艘船可獨立升級、命名、賣出。Lv.1 小木船可無限購買（上限 60 艘）；其他階級有數量上限。船隻不需燃料、固定停泊，不會亂飄。</p>
          ${lv1Cost ? `<div class="cost" style="margin-top:8px">${this.costHtml(game, lv1Cost)}</div>` : ''}
        </div>
        <div class="cardBtns" style="flex-direction:column;gap:8px">
          <button id="btnBuyLv1Boat" class="gold" ${canBuyLv1 ? '' : 'disabled'}>購買 Lv.1 小木船 ◈ ${lv1Cost ? lv1Cost.coins : 0}</button>
        </div>
      </div>
      <div class="shelterList">`;
      if (!boats.length) {
        html += '<p class="emptyText">還沒有船隻。先購買一艘 Lv.1 小木船，再逐艘升級。</p>';
      }
      boats.forEach((b, i) => {
        if (!b) return;
        const spec = b.spec ? b.spec() : (P.boatStats(b.tier || 1) || {});
        const nx = P.nextBoat(b.tier || 1);
        const canUp = !!nx && P.canPay(game, nx.cost);
        const selected = game.boat === b;
        const name = esc(b.displayName ? b.displayName() : (spec.name || '小船'));
        const hpPct = Math.max(0, Math.min(100, (b.hp / (b.maxHp ? b.maxHp() : (spec.hp || 1))) * 100));
        html += `<div class="shelterCard${selected ? ' focus' : ''}">
          <div class="scTitle"><b>${name}</b><span>Lv.${b.tier || 1} · ${esc(spec.name || '船隻')}</span></div>
          <p>${esc(spec.desc || '')}</p>
          <div class="cost">
            <span>船速 ${Number(spec.speed || 0).toFixed(1)}</span>
            <span>轉向 ${Number(spec.turn || 0).toFixed(2)}</span>
            <span>船體 ${Math.round(b.hp || 0)}/${b.maxHp ? b.maxHp() : (spec.hp || 0)}</span>
            <span>${spec.electric ? '電動' : (spec.motor ? '動力' : '划槳')}</span>
            ${selected ? '<span class="ok">目前駕駛</span>' : ''}
          </div>
          <div style="margin:6px 0;height:6px;background:rgba(255,255,255,.08);border-radius:999px;overflow:hidden"><div style="width:${hpPct}%;height:100%;background:linear-gradient(90deg,#5dd6a0,#78dcf8)"></div></div>
          ${nx ? `<div class="cost" style="margin-top:6px">${this.costHtml(game, nx.cost)}</div>` : '<div class="small" style="margin-top:6px">已達最高階</div>'}
          <div class="cardBtns">
            <button data-boat-sel="${i}" ${selected ? 'disabled' : ''}>${selected ? '已選取' : '選取'}</button>
            <button data-boat-name="${i}">命名</button>
            <button data-boat-up="${i}" class="gold" ${canUp ? '' : 'disabled'}>${nx ? '升級 ◈ ' + nx.cost.coins : '最高階'}</button>
            <button data-boat-sell="${i}" ${boats.length <= 1 ? 'disabled' : ''}>賣出</button>
          </div>
        </div>`;
      });
      html += '</div><p class="small">操作：W 前進、A 左轉、S 後退、D 右轉。船隻無需燃料，離開後會固定在原地。賣出會回收約 45% 建造材料。</p>';
      body.innerHTML = html;
      const buyBtn = $('btnBuyLv1Boat');
      if (buyBtn) buyBtn.onclick = () => { if (game.buyExtraBoat(1)) this.renderUpgrade(); };
      body.querySelectorAll('[data-boat-sel]').forEach(btn => {
        btn.onclick = () => { const b = boats[parseInt(btn.dataset.boatSel, 10)]; if (b) { game.boat = b; game._playerBoatId = b.id; this.toast('已選取 ' + (b.displayName ? b.displayName() : '船隻'), 'info'); this.renderUpgrade(); } };
      });
      body.querySelectorAll('[data-boat-name]').forEach(btn => {
        btn.onclick = () => {
          const b = boats[parseInt(btn.dataset.boatName, 10)];
          if (!b) return;
          const n = window.prompt('為這艘船命名（最多 24 字）', b.name || (b.spec ? b.spec().name : ''));
          if (n == null) return;
          if (game.renameBoat(b.id, n)) this.renderUpgrade();
        };
      });
      body.querySelectorAll('[data-boat-up]').forEach(btn => {
        btn.onclick = () => { const b = boats[parseInt(btn.dataset.boatUp, 10)]; if (b && game.upgradeBoat(b.id)) this.renderUpgrade(); };
      });
      body.querySelectorAll('[data-boat-sell]').forEach(btn => {
        btn.onclick = () => {
          const b = boats[parseInt(btn.dataset.boatSell, 10)];
          if (!b) return;
          const ok = window.confirm('確定要賣出「' + (b.displayName ? b.displayName() : '船隻') + '」嗎？將回收約 45% 建造材料。');
          if (ok && game.sellBoat(b.id)) this.renderUpgrade();
        };
      });
      return;
    }

    // --- 庇護所 ---
    const list = game.shelters || [];
    let html = '';
    if (list.length < P.MAX_SHELTERS) {
      const t1 = P.SHELTER[1];
      const can = P.canPay(game, t1.cost);
      html += `<div class="upNext">
        <div>
          <div class="lv">新建庇護所 · Lv.1</div>
          <h3>${t1.name}</h3>
          <p>${t1.desc}（目前 ${list.length} / ${P.MAX_SHELTERS} 座）</p>
          <div class="cost" style="margin-top:8px">${this.costHtml(game, t1.cost)}</div>
        </div>
        <div class="cardBtns" style="flex-direction:column">
          <button id="btnBuyShelter" class="gold" ${can ? '' : 'disabled'}>建造 ◈ ${t1.cost.coins}</button>
        </div>
      </div>`;
    } else {
      html += `<p class="small">已達庇護所數量上限（${P.MAX_SHELTERS} 座）。每座都能各自獨立升級。</p>`;
    }
    html += '<div class="shelterList">';
    if (!list.length) {
      html += '<p class="emptyText">還沒有海上庇護所。它會建在木筏旁，以木橋相連，裡面有可以跳過夜晚的床。</p>';
    }
    list.forEach((s, i) => {
      const st = s.stats, nx = s.next;
      const can = !!nx && P.canPay(game, nx.cost);
      html += `<div class="shelterCard${this.focusShelter === s ? ' focus' : ''}">
        <div class="scTitle"><b>${st.name}</b><span>Lv.${s.tier}</span></div>
        <p>${nx ? nx.desc : '已達最高階。海中神殿的燈火會一直亮著。'}</p>
        <div class="cost">
          <span>平台半徑 ${st.radius.toFixed(1)}m</span>
          <span>甲板高度 ${st.deck.toFixed(2)}m</span>
        </div>
        ${nx ? `<div class="cost" style="margin-top:6px">${this.costHtml(game, nx.cost)}</div>` : ''}
        <div class="cardBtns">
          <button data-up="${i}" class="gold" ${can ? '' : 'disabled'}>${nx ? '升級 ◈ ' + nx.cost.coins : '已最高'}</button>
          <button data-sleep="${i}">睡一覺</button>
        </div>
      </div>`;
    });
    html += '</div>';
    body.innerHTML = html;
    const buyBtn = $('btnBuyShelter');
    if (buyBtn) buyBtn.onclick = () => { if (game.buyShelter()) this.renderUpgrade(); };
    body.querySelectorAll('[data-up]').forEach(b => {
      b.onclick = () => {
        const s = list[parseInt(b.dataset.up, 10)];
        if (s && game.upgradeShelter(s)) this.renderUpgrade();
      };
    });
    body.querySelectorAll('[data-sleep]').forEach(b => {
      b.onclick = () => {
        const s = list[parseInt(b.dataset.sleep, 10)];
        if (!s) return;
        const p = game.player;
        if (M.dist(p.pos.x, p.pos.z, s.pos.x, s.pos.z) > s.stats.radius * 0.95 + 1.4 || !p.onShelter) {
          this.toast('請先走到庇護所的床邊再互動。', 'bad'); return;
        }
        game.sleepAt(s); this.closeAll();
      };
    });
  },


  /* ------------------------------------------------------------ 模組管理 */
  openMods() {
    this.renderMods();
    this.show('mods');
  },
  renderMods() {
    const box = $('modsGrid');
    if (!box || !OS.Mods) return;
    const perfLabel = { light: '輕微', medium: '中等', heavy: '較高', extreme: '極高' };
    const q = (this.game && this.game.quality) || 'medium';
    const order = ['eco', 'low', 'medium', 'high', 'ultra', 'cinematic', 'rtx'];
    const qi = Math.max(0, order.indexOf(q));
    const card = (m) => {
      const on = OS.Mods.isOn(m.id);
      let need = '';
      if (m.perf === 'extreme' && qi < 6) need = '<small class="modNeed">需 RTX 畫質</small>';
      else if (m.perf === 'heavy' && qi < 4) need = '<small class="modNeed">需極致以上畫質</small>';
      const inactive = on && m.perf !== 'light' && ((m.perf === 'extreme' && qi < 6) || (m.perf === 'heavy' && qi < 4));
      const isCheat = m.cat === 'cheat';
      return `<button type="button" class="modCard ${on ? 'on' : ''} ${inactive ? 'inactive' : ''} ${isCheat ? 'cheat' : ''}" data-mod="${m.id}" aria-pressed="${on}">
        <span class="modIco">${m.icon}</span>
        <span class="modBody"><b>${this.escapeHtml(m.name)}${isCheat ? ' <em class="cheatMark">作弊</em>' : ''}</b>
          <span class="modDesc">${this.escapeHtml(m.desc)}</span>
          <span class="modMeta">${this.escapeHtml(m.catName || '')} · 效能 ${perfLabel[m.perf] || m.perf}${need}</span>
        </span>
        <span class="modSwitch"><i></i></span>
      </button>`;
    };
    box.innerHTML = (OS.Mods.groups || []).map(g => {
      const list = OS.Mods.byGroup(g.id);
      if (!list.length) return '';
      return `<div class="modGroup">
        <div class="modGroupTitle"><span>${g.icon}</span> ${this.escapeHtml(g.name)} <small>${list.length} 項</small></div>
        <div class="modGroupGrid">${list.map(card).join('')}</div>
      </div>`;
    }).join('');
    const cnt = $('modsCount');
    if (cnt) {
      const c = OS.Mods.counts();
      cnt.textContent = '已生效 ' + c.on + ' / ' + c.total + ' 項模組';
    }
  },
  /* 模組／外掛安裝載入動畫：純色進度條，測試模式自動加速 */
  async runInstallLoading(label, fn) {
    if (this._installBusy) return false;
    this._installBusy = true;
    const scale = window.__fastLoad ? 0 : 1;
    const step = async (txt, pct, ms) => {
      this.setLoading(txt, pct);
      if (ms) await new Promise(r => setTimeout(r, ms * scale));
    };
    try {
      await step(label, 12, 260);
      await step(label, 48, 320);
      if (fn) fn();
      await step('正在校對設定…', 78, 360);
      await step('安裝完成', 100, 260);
      this.setLoading(null);
      return true;
    } catch (e) {
      this.setLoading(null);
      OS.log('install failed: ' + e.message, 'error');
      return false;
    } finally {
      this._installBusy = false;
    }
  },

  bindMods() {
    const box = $('modsGrid');
    if (box) box.addEventListener('click', async (e) => {
      const card = e.target.closest('[data-mod]');
      if (!card || !OS.Mods || this._installBusy) return;
      const id = card.dataset.mod;
      const m = OS.Mods.list.find(x => x.id === id);
      const turningOn = !OS.Mods.isOn(id);
      if (turningOn && m && m.cat === 'cheat') {
        if (!confirm('即將啟用作弊外掛「' + m.name + '」。\n啟用後這個世界的進度會被標記為作弊進度，不再產生無作弊進度代碼。\n確定要繼續嗎？')) return;
        if (!confirm('最後確認：你確定要啟用這個作弊外掛嗎？')) return;
      }
      await this.runInstallLoading((turningOn ? '正在安裝 ' : '正在卸載 ') + (m ? m.name : id) + '…', () => {
        OS.Mods.toggle(id);
        this.renderMods();
      });
      if (OS.Cheats && OS.Cheats.any()) {
        const slot = OS.Save.currentSlot();
        OS.Save.markCheat(slot, true);
        this.renderProgress();
      }
      this.toast((m ? m.name : id) + (OS.Mods.isOn(id) ? ' 已啟用' : ' 已關閉'), OS.Mods.isOn(id) ? 'good' : 'info');
      OS.Audio.ui && OS.Audio.ui();
    });
    const reset = $('modsReset');
    if (reset) reset.addEventListener('click', async () => {
      if (!OS.Mods || this._installBusy) return;
      if (OS.Cheats && OS.Cheats.any() && !confirm('還原模組會關閉所有作弊外掛，確定嗎？')) return;
      await this.runInstallLoading('正在還原所有模組…', () => {
        OS.Mods.reset();
        this.renderMods();
      });
      this.toast('模組已還原為預設。', 'info');
    });
  },

  /* ------------------------------------------------------------ 畫面設定 */
  bindPad() {
    const regen = $('btnPadRegen');
    if (regen) regen.addEventListener('click', () => { if (OS.Gamepad) OS.Gamepad.regenerateCode(); });
    const host = $('btnPadHost');
    if (host) host.addEventListener('click', () => { if (OS.Gamepad) { OS.Gamepad.startHost(); this.toast('配對已啟動，請在另一台裝置輸入 6 位數代碼。', 'info'); } });
    const homeBtn = $('btnHomePadConnect');
    if (homeBtn) homeBtn.addEventListener('click', () => {
      const code = String(($('homePadCode') && $('homePadCode').value) || '').replace(/\D/g, '').slice(0, 6);
      const st = $('homePadStatus');
      if (code.length !== 6) { this.toast('請輸入 6 位數代碼。', 'bad'); if (st) st.textContent = '請輸入 6 位數代碼'; return; }
      if (OS.Gamepad) { if (st) st.textContent = '連線中…'; OS.Gamepad.connectAsController(code); }
    });
    const homeCode = $('homePadCode');
    if (homeCode) homeCode.addEventListener('input', () => { homeCode.value = homeCode.value.replace(/\D/g, '').slice(0, 6); });
  },

  openSettings() {
    this.applyDisplay();
    this.show('settings');
    if (OS.Gamepad) {
      if (OS.Gamepad.role !== 'controller') OS.Gamepad.startHost();
      if (OS.Gamepad._syncUI) OS.Gamepad._syncUI();
    }
  },

  openInv() {
    this.renderInv();
    this.show('inv');
  },
  renderInv() {
    const p = this.game.player;
    const grid = $('invGrid');
    const rows = [];
    for (const k in p.inv) {
      if (!p.inv[k]) continue;
      rows.push(`<div class="invRow"><span class="invThumb">${OS.Thumbs.inv(k, 30)}</span><span>${OS.ITEM_NAME[k] || k}</span><b>${p.inv[k]}</b>
        <span class="w">${((OS.ITEM_WEIGHT[k] || 0.5) * p.inv[k]).toFixed(1)}kg</span></div>`);
    }
    if (!rows.length) rows.push('<p class="emptyText">背包是空的。用撈取鉤（右鍵）打撈漂流物。</p>');
    const tools = [];
    for (const t in p.tools) if (p.tools[t]) {
      const icon = (t === 'rod' && this.game.prog)
        ? OS.Thumbs.inv('rod', 24, this.game.prog.rodTier) : OS.Thumbs.inv(t, 24);
      tools.push(`<span class="chip">${icon}${this.toolName(t)}${t === 'rod' ? ' Lv.' + this.game.prog.rodTier : ''}</span>`);
    }
    grid.innerHTML = `<div class="invList">${rows.join('')}</div>
      <div class="invSide">
        <h4>裝備</h4><div class="chips">${tools.join('') || '<span class="emptyText">尚未製作工具</span>'}</div>
        <h4>狀態</h4>
        <p class="small">載重 ${Math.round(p.carryWeight)} / ${Math.round(p.capacity)} kg</p>
        <p class="small">木筏浮力 ${(this.game.raft.buoyancy / 1000).toFixed(2)} t · 目前負載 ${Math.round(this.game.raft.weight)} kg</p>
        <p class="small">精神值低於 35 時會出現幻覺，靠近燈光或睡眠可恢復。</p>
        <div class="quickBtns">
          <button id="btnDrink">喝水</button><button id="btnEat">吃熟食</button>
          <button id="btnRaw">吃生魚</button><button id="btnBandage">用繃帶</button>
          <button id="btnRepairKit">用維修包</button><button id="btnDepthCharge">深水炸彈</button>
          ${p.inv.smartphone ? '<button id="btnUsePhone">智慧型手機</button>' : ''}
        </div>
        <p class="small">睡覺：請走近木筏吊床或庇護所床鋪按 E 互動。</p>
      </div>`;
    $('invHint').textContent = '';
    const bind = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    const use = (key) => () => { this.game.useItem(key); this.renderInv(); };
    bind('btnDrink', use('water'));
    bind('btnEat', use('food'));
    bind('btnRaw', use('fishRaw'));
    bind('btnBandage', use('bandage'));
    bind('btnRepairKit', use('repairKit'));
    bind('btnDepthCharge', use('depthCharge'));
    bind('btnUsePhone', use('smartphone'));
  },
  toolName(id) {
    return { hook: '撈取鉤', rod: '釣竿', knife: '小刀', spear: '魚叉', diveGear: '潛水裝備', harpoon: '魚叉槍', helm: '舵輪' }[id] || id;
  },

  /* ------------------------------------------------------------------ 載入畫面 */
  // Minecraft 純色載入：進度百分比與簡潔提示
  setLoading(label, pct) {
    const el = $('screen-loading');
    if (!el) return;
    if (label === null) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const p = Math.max(0, Math.min(100, pct || 0));
    const step = $('loadStep'), bar = $('loadBar');
    if (step && label) step.textContent = label;
    if (bar) {
      const fill = bar.firstElementChild;
      if (fill) fill.style.width = p + '%';
    }
    const pctEl = $('loadPct');
    if (pctEl) pctEl.textContent = Math.round(p) + '%';
    const tips = [
      '提示：按 WASD 移動，滑鼠轉視角。',
      '提示：靠漂流物按 E 打撈，木筏上的打撈網會自動收集。',
      '提示：模組設定存於獨立位置，絕不影響進度存檔。',
      '提示：副本每張圖冷卻 2 小時，也可用木材與布料提前解鎖。',
      '提示：七段畫質全部可用，手機橫向也能在選單切換。',
      '提示：按 G 開啟深淵副本，五張地圖各有不同場景與角色。'
    ];
    const tip = $('loadTip');
    if (tip) tip.textContent = tips[Math.min(tips.length - 1, Math.floor(p / 100 * tips.length))];
    const list = $('loadList');
    if (list) {
      const active = p >= 100 ? list.children.length : Math.floor(p / 100 * list.children.length);
      Array.prototype.forEach.call(list.children, (li, i) => {
        li.classList.toggle('done', i < active);
        li.classList.toggle('on', i === active);
      });
    }
  },

  /* ------------------------------------------------------------------ 畫面 */
  showStart(v) {
    this.hideHUD(v); // 顯示開始畫面時隱藏 HUD
    if (v) { const t = $('touchUI'); if (t) t.classList.add('hidden'); }
    $('screen-start').classList.toggle('hidden', !v);
  },
  showPause(v) { $('screen-pause').classList.toggle('hidden', !v); this.open = v ? 'pause' : null; },
  showDeath(cause) {
    if (this.game) this.game.cityInterior = null;
    ['build', 'craft', 'inv', 'help', 'trade', 'market', 'upgrade', 'settings', 'codex', 'wiki', 'account', 'progress', 'worlds', 'hotbar', 'dungeon', 'mods', 'autoFisher', 'casino', 'phone', 'cityInterior'].forEach(n => {
      const el = $('panel-' + n); if (el) el.classList.add('hidden');
    });
    $('deathCause').textContent = cause;
    $('screen-death').classList.remove('hidden');
    this.open = 'death';
    this.hideHUD(true);
  },
  hideDeath() { $('screen-death').classList.add('hidden'); },
  setCrosshair(v) { $('crosshair').classList.toggle('hidden', !v); }
};

})(window.OS);
