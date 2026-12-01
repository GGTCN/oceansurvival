/* ============================================================================
   Ocean Survival: Deep Horizon — gamepad.js
   P2P 手把：6 位數代碼配對（PeerJS 雲端信令僅用於建立連線，遊戲資料走 P2P DataChannel）
   ========================================================================== */
'use strict';
(function (OS) {
  const G = OS.Gamepad = {
    peer: null, conn: null, role: null, code: '', status: 'idle', enabled: true,
    _peerReady: false, _peerLoading: false, _queue: [], _lastSent: 0, _remote: null,
    init() {
      this.code = this._loadCode() || this._genCode();
      const q = new URLSearchParams(location.search);
      const pad = q.get('pad') || q.get('controller');
      if (pad) { this.role = 'controller'; this.code = String(pad).replace(/\D/g, '').slice(0, 6); this._showControllerUI(); this.connectAsController(this.code); }
    },
    _genCode() { return String(Math.floor(100000 + Math.random() * 900000)); },
    _loadCode() { try { return localStorage.getItem('os_pad_code') || ''; } catch (_) { return ''; } },
    _saveCode(c) { try { localStorage.setItem('os_pad_code', c); } catch (_) {} },
    regenerateCode() {
      if (this.conn) try { this.conn.close(); } catch (_) {}
      this.conn = null; this._remote = null;
      if (this.peer) try { this.peer.destroy(); } catch (_) {}
      this.peer = null; this._peerReady = false;
      this.code = this._genCode(); this._saveCode(this.code);
      this.status = 'idle';
      if (OS.UI && OS.UI.toast) OS.UI.toast('已重新產生手把代碼：' + this.code, 'info');
      if (this.role !== 'controller') this.startHost();
      this._syncUI();
    },
    peerId(code) { return 'osdh5-pad-' + String(code || this.code).replace(/\D/g, '').slice(0, 6); },
    controllerUrl() {
      const u = new URL(location.href);
      u.search = ''; u.hash = '';
      u.searchParams.set('pad', this.code);
      return u.toString();
    },
    async _ensurePeerJS() {
      if (window.Peer) return true;
      if (this._peerLoading) return new Promise(res => { const t = setInterval(() => { if (!this._peerLoading) { clearInterval(t); res(!!window.Peer); } }, 100); });
      this._peerLoading = true;
      try {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';
          s.onload = resolve; s.onerror = reject;
          document.head.appendChild(s);
        });
      } catch (e) {
        this._peerLoading = false;
        this.status = 'error';
        if (OS.UI && OS.UI.toast) OS.UI.toast('無法載入 P2P 連線元件，請確認網路可連線至信令服務。', 'bad');
        this._syncUI();
        return false;
      }
      this._peerLoading = false;
      return !!window.Peer;
    },
    async startHost() {
      if (this.role === 'controller') return;
      this.role = 'host';
      if (!(await this._ensurePeerJS())) return;
      if (this.peer) try { this.peer.destroy(); } catch (_) {}
      this.status = 'waiting';
      this._syncUI();
      try {
        this.peer = new window.Peer(this.peerId(this.code), { debug: 0 });
      } catch (e) {
        this.status = 'error'; this._syncUI(); return;
      }
      this.peer.on('open', () => { this._peerReady = true; this.status = this.conn ? 'connected' : 'waiting'; this._syncUI(); });
      this.peer.on('connection', (conn) => {
        if (this.conn) { try { this.conn.close(); } catch (_) {} }
        this.conn = conn;
        this._bindConn(conn);
      });
      this.peer.on('error', (err) => {
        console.warn('[Gamepad] peer error', err);
        if (err && err.type === 'unavailable-id') {
          // code in use, regenerate
          this.code = this._genCode(); this._saveCode(this.code);
          this.startHost();
          return;
        }
        this.status = 'error'; this._syncUI();
      });
      this.peer.on('disconnected', () => { this.status = 'waiting'; this._syncUI(); try { this.peer.reconnect(); } catch (_) {} });
    },
    async connectAsController(code) {
      this.role = 'controller';
      this.code = String(code || this.code).replace(/\D/g, '').slice(0, 6);
      if (!document.getElementById('padController')) this._showControllerUI();
      if (!(await this._ensurePeerJS())) { this._syncHomeStatus('無法載入連線元件'); return; }
      if (this.peer) try { this.peer.destroy(); } catch (_) {}
      this.status = 'connecting'; this._syncUI();
      this.peer = new window.Peer(undefined, { debug: 0 });
      this.peer.on('open', () => {
        const conn = this.peer.connect(this.peerId(this.code), { reliable: true });
        this.conn = conn;
        this._bindConn(conn);
      });
      this.peer.on('error', (err) => { console.warn('[Gamepad] controller peer error', err); this.status = 'error'; this._syncUI(); this._syncHomeStatus('連線失敗，請確認代碼正確'); });
    },
    _bindConn(conn) {
      conn.on('open', () => {
        this.status = 'connected'; this._syncUI();
        if (OS.UI && OS.UI.toast) OS.UI.toast(this.role === 'host' ? '手機手把已連線。' : '已連線到遊戲主機。', 'good');
        if (this.role === 'host') this._onHostConnected();
      });
      conn.on('data', (data) => this._onData(data));
      conn.on('close', () => { this._onDisconnect(); });
      conn.on('error', () => { this._onDisconnect(); });
    },
    _onDisconnect() {
      if (this.status === 'connected' && OS.UI && OS.UI.toast) OS.UI.toast('手把連線已中斷。', 'info');
      this.conn = null; this._remote = null;
      this.status = this.role === 'host' ? 'waiting' : 'idle';
      if (this.role === 'host') this._onHostDisconnected();
      this._syncUI();
    },
    _onHostConnected() {
      // hide touch UI when external controller connected
      document.body.classList.add('remote-pad-active');
      const t = document.getElementById('touchUI');
      if (t) t.style.display = 'none';
    },
    _onHostDisconnected() {
      document.body.classList.remove('remote-pad-active');
      const t = document.getElementById('touchUI');
      if (t) t.style.display = '';
      if (OS.Input) OS.Input.remotePad = null;
    },
    send(obj) {
      if (!this.conn || this.status !== 'connected') return;
      try { this.conn.send(obj); } catch (_) {}
    },
    _onData(data) {
      if (!data || typeof data !== 'object') return;
      if (this.role === 'host') {
        if (data.type === 'input') {
          this._remote = data;
          if (OS.Input) OS.Input.remotePad = data;
        }
      } else if (this.role === 'controller') {
        if (data.type === 'state') this._renderControllerState(data);
      }
    },
    hostSendState() {
      if (this.role !== 'host' || this.status !== 'connected') return;
      const now = performance.now();
      if (now - this._lastSent < 80) return; // ~12.5Hz
      this._lastSent = now;
      const g = OS.Game;
      const p = g && g.player;
      let ctx = null;
      let suggested = ['pause', 'inv'];
      if (g && p) {
        if (p.dead) { ctx = { label: '重生/互動', action: 'int' }; suggested.push('int'); }
        else if (g.build) { ctx = { label: '放置建築', action: 'atk', alt: { label: '取消', action: 'hook' } }; suggested.push('atk', 'rotate', 'hook', 'build'); }
        else if (g.fishing && g.fishing.state === 'cast') { ctx = { label: '收線', action: 'hook' }; suggested.push('hook'); }
        else if (g.fishing && g.fishing.state === 'wait') { ctx = { label: '收線', action: 'hook' }; suggested.push('hook'); }
        else if (g.fishing && g.fishing.state === 'bite') { ctx = { label: '收線！', action: 'atk' }; suggested.push('atk'); }
        else if (g.fishing && g.fishing.state === 'fight') { ctx = { label: '拉竿', action: 'atk' }; suggested.push('atk'); }
        else if (p.mode === 'ship' || p.mode === 'drive' || p.mode === 'car' || p.mode === 'sub' || p.mode === 'plane') {
          if (p.mode === 'car' && g.promptTarget && g.promptTarget.type === 'boat-loadcar') { ctx = { label: '將車開上船', action: 'int' }; suggested.push('int'); }
          else { ctx = { label: '離開載具', action: 'int' }; suggested.push('int', 'sprint'); }
        }
        else if (g.promptTarget) {
          const t = g.promptTarget;
          const map = { debris: '撿取', loot: '搜索', boat: '駕駛快艇', 'boat-board': '登船', 'boat-helm': '掌舵', 'boat-exit': '下船', 'boat-loadcar': '將車開上船', 'boat-unloadcar': '卸下載具', sub: '駕潛水艇', plane: '駕戰鬥機', wreck: '探索遺骸', shelter: '進入庇護所', shop: '交易', land: '登島', fishSpot: '釣魚', diver: '救援潛水員', autoFisher: '自動釣魚機', property: '地產互動' };
          ctx = { label: map[t.type] || '互動', action: 'int' };
          suggested.push('int');
          if (t.type === 'fishSpot') suggested.push('atk');
          if (t.type === 'shop') suggested.push('market');
          if (t.type === 'autoFisher') suggested.push('int');
        } else if (p.equip === 'rod' && p.hasTool && p.hasTool('rod')) { ctx = { label: '拋竿', action: 'atk' }; suggested.push('atk', 'hook'); }
        else {
          suggested.push('atk', 'int', 'use', 'jump');
          if (p.equip === 'hook') suggested.push('hook');
        }
        if (g && g.paused) { ctx = { label: '恢復遊戲', action: 'pause' }; suggested = ['pause','settings','inv','map','codex','market','build','craft']; }
        else if (OS.UI && OS.UI.open) { ctx = { label: '關閉面板', action: 'pause' }; suggested = ['pause','inv','use','settings','map']; }
      }
      this.send({ type: 'state', hp: p ? Math.round(p.hp) : 0, water: p ? Math.round(p.water) : 0, food: p ? Math.round(p.food) : 0, coins: g && g.prog ? Math.floor(g.prog.coins || 0) : 0, ctx, suggested, paused: !!(g && g.paused), ui: !!(OS.UI && OS.UI.open) });
    },
    _syncHomeStatus(text) { const el = document.getElementById('homePadStatus'); if (el) el.textContent = text; },
    _syncUI() {
      const codeEl = document.getElementById('padCodeText');
      if (codeEl) codeEl.textContent = this.code || '------';
      const map = { idle: '未連線', waiting: '等待手把連線…', connecting: '連線中…', connected: '已連線', error: '連線失敗' };
      const st = document.getElementById('padStatusText');
      if (st) { st.textContent = map[this.status] || this.status; st.className = 'padStatus ' + (this.status || 'idle'); }

      const hs = document.getElementById('homePadStatus');
      if (hs) {
        const hmap = { idle: '尚未連線', waiting: '等待手把連線…', connecting: '連線中…', connected: '已連線', error: '連線失敗，請確認代碼' };
        if (this.role === 'controller' || this.status === 'connecting' || this.status === 'connected' || this.status === 'error') hs.textContent = hmap[this.status] || this.status;
      }
      const cs = document.getElementById('padCtlStatus');
      if (cs) cs.textContent = map[this.status] || this.status;
      const tl = document.getElementById('touchLook');
      if (tl) tl.classList.toggle('trackpad', this.role === 'host' && this.status === 'connected');
    },
    /* ---------------------- Controller UI ---------------------- */
    _showControllerUI() {
      document.body.innerHTML = '';
      document.body.style.margin = '0'; document.body.style.background = '#08131d'; document.body.style.color = '#e8f7fd';
      document.body.style.fontFamily = 'system-ui,"Microsoft JhengHei",sans-serif'; document.body.style.overflow = 'hidden';
      const root = document.createElement('div');
      root.id = 'padController';
      const btns = [
        ['atk','攻擊'],['use','使用'],['jump','跳躍'],['dive','下潛'],
        ['int','互動'],['hook','撈鉤'],['sprint','疾走'],['inv','背包'],
        ['pause','暫停'],['phone','手機'],['build','建造'],['craft','合成'],
        ['market','市場'],['upgrade','升級'],['codex','圖鑑'],['settings','設定'],
        ['flashlight','手電'],['cycle','換裝'],['rotate','旋轉'],['repair','修復']
      ];
      root.innerHTML = `
        <div style="position:fixed;inset:0;display:flex;flex-direction:column;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:rgba(255,255,255,.04);font-size:14px;gap:8px">
            <div style="min-width:0">Ocean Survival 手把 <b id="padCtlCode"></b></div>
            <div style="display:flex;align-items:center;gap:8px">
              <div id="padCtlStatus">連線中…</div>
              <button id="padMouseModeBtn" style="padding:6px 10px;border-radius:8px;border:1px solid rgba(120,220,248,.35);background:rgba(255,255,255,.06);color:#dff6ff;font-size:12px">滑鼠模式</button>
              <button id="padExitBtn" style="padding:6px 10px;border-radius:8px;border:1px solid rgba(255,140,140,.35);background:rgba(255,80,80,.12);color:#ffd4d4;font-size:12px">退出</button>
            </div>
          </div>
          <div style="display:flex;justify-content:space-around;padding:6px 12px;font-size:13px;color:#9fd3e8">
            <span>HP <b id="padSHP">-</b></span><span>水 <b id="padSW">-</b></span><span>食 <b id="padSF">-</b></span><span>◈ <b id="padSC">-</b></span>
          </div>
          <div style="flex:1;display:flex;min-height:0;">
            <div id="padStickArea" style="flex:1;display:flex;align-items:center;justify-content:center;touch-action:none;">
              <div id="padStick" style="width:140px;height:140px;border-radius:50%;background:rgba(255,255,255,.06);border:1px solid rgba(120,220,248,.3);position:relative;touch-action:none;">
                <div id="padKnob" style="position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(99,226,255,.75);box-shadow:0 0 18px rgba(99,226,255,.35)"></div>
              </div>
            </div>
            <div id="padLookArea" style="flex:1;display:flex;align-items:center;justify-content:center;border-left:1px solid rgba(255,255,255,.06);touch-action:none;color:rgba(180,235,255,.35);font-size:13px">滑動視角</div>
          </div>
          <div id="padCtx" style="display:none;padding:0 12px 8px;gap:8px;">
            <button id="padCtxBtn" data-ctx-action="" style="flex:1;height:48px;border-radius:12px;border:1px solid rgba(120,220,248,.4);background:linear-gradient(180deg,rgba(99,226,255,.28),rgba(99,226,255,.12));color:#e8f7fd;font-size:15px;font-weight:700">互動</button>
            <button id="padCtxAlt" data-ctx-action="" style="display:none;min-width:92px;height:48px;border-radius:12px;border:1px solid rgba(255,180,120,.35);background:rgba(255,255,255,.06);color:#ffe2c8;font-size:14px">取消</button>
          </div>
          <div id="padPauseMenu" style="display:none;padding:8px 12px;gap:8px;grid-template-columns:repeat(2,1fr);max-height:38vh;overflow:auto;-webkit-overflow-scrolling:touch;background:rgba(4,18,28,.92);border-top:1px solid rgba(120,220,248,.18)">
            <button data-pad="resume" style="height:44px;border-radius:10px;border:1px solid rgba(99,226,255,.45);background:rgba(99,226,255,.16);color:#e8f7fd;font-size:14px;font-weight:700">繼續遊戲</button>
            <button data-pad="savegame" style="height:44px;border-radius:10px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#e8f7fd;font-size:14px">儲存進度</button>
            <button data-pad="market" style="height:44px;border-radius:10px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#e8f7fd;font-size:14px">市場/賭場</button>
            <button data-pad="upgrade" style="height:44px;border-radius:10px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#e8f7fd;font-size:14px">升級工坊</button>
            <button data-pad="codex" style="height:44px;border-radius:10px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#e8f7fd;font-size:14px">深海圖鑑</button>
            <button data-pad="wiki" style="height:44px;border-radius:10px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#e8f7fd;font-size:14px">遊戲百科</button>
            <button data-pad="settings" style="height:44px;border-radius:10px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#e8f7fd;font-size:14px">更多設定</button>
            <button data-pad="phone" style="height:44px;border-radius:10px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#e8f7fd;font-size:14px">手機</button>
            <button data-pad="progress" style="height:44px;border-radius:10px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#e8f7fd;font-size:14px">進度/世界</button>
            <button data-pad="quitgame" style="height:44px;border-radius:10px;border:1px solid rgba(255,140,140,.35);background:rgba(255,80,80,.10);color:#ffd4d4;font-size:14px">回主選單</button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:0 12px 6px;gap:8px;">
            <div id="padModeHint" style="font-size:12px;color:rgba(180,235,255,.72)">情境按鈕會自動顯示</div>
            <button id="padMoreBtn" style="padding:6px 10px;border-radius:8px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#dff6ff;font-size:12px">更多</button>
          </div>
          <div id="padBtnGrid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:10px 12px 14px;max-height:44vh;overflow:auto;-webkit-overflow-scrolling:touch;">
            ${btns.map(([id,lab])=>`<button data-pad="${id}" style="height:48px;border-radius:12px;border:1px solid rgba(120,220,248,.28);background:rgba(255,255,255,.06);color:#e8f7fd;font-size:14px">${lab}</button>`).join('')}
          </div>
        </div>`;
      document.body.appendChild(root);
      const code = root.querySelector('#padCtlCode'); if (code) code.textContent = this.code;
      this._bindControllerInput(root);
    },
    _renderControllerState(d) {
      this._lastCtlState = d || {};
      const s = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
      s('padSHP', d.hp); s('padSW', d.water); s('padSF', d.food); s('padSC', d.coins);
      s('padCtlStatus', d.paused ? '已暫停' : (d.ui ? '面板開啟' : '已連線'));
      const ctx = d.ctx;
      const bar = document.getElementById('padCtx');
      const btn = document.getElementById('padCtxBtn');
      const alt = document.getElementById('padCtxAlt');
      if (bar && btn) {
        if (ctx && ctx.label) {
          bar.style.display = 'flex';
          btn.textContent = ctx.label;
          btn.dataset.ctxAction = ctx.action || 'int';
          if (alt) {
            if (ctx.alt && ctx.alt.label) { alt.style.display = ''; alt.textContent = ctx.alt.label; alt.dataset.ctxAction = ctx.alt.action || 'hook'; }
            else { alt.style.display = 'none'; alt.dataset.ctxAction = ''; }
          }
        } else {
          bar.style.display = 'none';
          btn.dataset.ctxAction = '';
          if (alt) { alt.style.display = 'none'; alt.dataset.ctxAction = ''; }
        }
      }
      const sug = Array.isArray(d.suggested) ? d.suggested : [];
      const ctxAction = ctx && ctx.action ? ctx.action : '';
      const ctxAlt = ctx && ctx.alt && ctx.alt.action ? ctx.alt.action : '';
      const showAll = !!this._ctlMore;
      const pauseMenu = document.getElementById('padPauseMenu');
      const grid = document.getElementById('padBtnGrid');
      if (pauseMenu) pauseMenu.style.display = d.paused ? 'grid' : 'none';
      if (grid) grid.style.display = d.paused ? 'none' : '';
      document.querySelectorAll('#padController #padBtnGrid [data-pad]').forEach(b => {
        const id = b.getAttribute('data-pad');
        const on = sug.indexOf(id) >= 0 || id === ctxAction || id === ctxAlt || id === 'pause';
        b.style.borderColor = on ? 'rgba(99,226,255,.72)' : 'rgba(120,220,248,.28)';
        b.style.background = on ? 'rgba(99,226,255,.18)' : 'rgba(255,255,255,.06)';
        b.style.boxShadow = on ? '0 0 0 1px rgba(99,226,255,.18) inset' : '';
        b.style.display = (showAll || on || sug.length === 0) ? '' : 'none';
      });
      const hint = document.getElementById('padModeHint');
      if (hint) hint.textContent = d.paused ? '暫停選單：可直接在手把操作' : (showAll ? '顯示全部按鈕' : '已精簡顯示情境按鈕');
    },
    _bindControllerInput(root) {
      const state = { mx: 0, my: 0, lookDx: 0, lookDy: 0, cursorDx: 0, cursorDy: 0, cursorClick: false, mouseMode: false, buttons: {} };
      const sendInput = () => this.send({ type: 'input', mx: state.mx, my: state.my, lookDx: state.lookDx, lookDy: state.lookDy, cursorDx: state.cursorDx, cursorDy: state.cursorDy, cursorClick: state.cursorClick, mouseMode: !!this._mouseMode, buttons: { ...state.buttons } });
      this._ctlState = state; this._ctlSend = sendInput;
      const exitBtn = root.querySelector('#padExitBtn');
      if (exitBtn) exitBtn.addEventListener('click', () => { if (confirm('確定要退出搖桿模式嗎？')) this.exitControllerMode(); });
      const mmBtn = root.querySelector('#padMouseModeBtn');
      const syncMouseMode = () => {
        if (!mmBtn) return;
        mmBtn.textContent = this._mouseMode ? '視角模式' : '滑鼠模式';
        mmBtn.style.background = this._mouseMode ? 'rgba(99,226,255,.22)' : 'rgba(255,255,255,.06)';
        mmBtn.style.borderColor = this._mouseMode ? 'rgba(99,226,255,.72)' : 'rgba(120,220,248,.35)';
        const look = root.querySelector('#padLookArea');
        if (look) look.textContent = this._mouseMode ? '滑動滑鼠 / 點擊' : '滑動視角';
      };
      if (mmBtn) mmBtn.addEventListener('click', () => { this._mouseMode = !this._mouseMode; syncMouseMode(); sendInput(); });
      syncMouseMode();
      this._ctlMore = false;
      const moreBtn = root.querySelector('#padMoreBtn');
      const syncMore = () => { if (moreBtn) moreBtn.textContent = this._ctlMore ? '精簡' : '更多'; };
      if (moreBtn) moreBtn.addEventListener('click', () => { this._ctlMore = !this._ctlMore; syncMore(); this._renderControllerState(this._lastCtlState || {}); });
      syncMore();
      const bindCtxBtn = (id) => {
        const btn = root.querySelector('#' + id);
        if (!btn) return;
        let pressedAction = '';
        const down = e => { e.preventDefault(); const a = btn.dataset.ctxAction; if (!a) return; pressedAction = a; btn.style.filter = 'brightness(1.3)'; state.buttons[a] = true; sendInput(); };
        const up = () => { btn.style.filter = ''; const a = pressedAction || btn.dataset.ctxAction; pressedAction = ''; if (a) { state.buttons[a] = false; sendInput(); } };
        btn.addEventListener('pointerdown', down); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('pointerleave', up);
      };
      bindCtxBtn('padCtxBtn'); bindCtxBtn('padCtxAlt');
      // stick
      const stick = root.querySelector('#padStick'); const knob = root.querySelector('#padKnob');
      let stickId = null;
      const setStick = (dx, dy) => {
        const max = 42; const len = Math.hypot(dx, dy) || 1; const k = len > max ? max / len : 1;
        const sx = dx * k, sy = dy * k;
        knob.style.transform = `translate(${sx}px,${sy}px)`;
        state.mx = sx / max; state.my = sy / max; sendInput();
      };
      stick.addEventListener('pointerdown', e => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); const r = stick.getBoundingClientRect(); setStick(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); });
      stick.addEventListener('pointermove', e => { if (e.pointerId !== stickId) return; const r = stick.getBoundingClientRect(); setStick(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); });
      const endStick = e => { if (e.pointerId !== stickId) return; stickId = null; knob.style.transform = 'translate(0,0)'; state.mx = 0; state.my = 0; sendInput(); };
      stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
      // look
      const look = root.querySelector('#padLookArea'); let lookId = null, lx = 0, ly = 0, lDownX = 0, lDownY = 0, lDownT = 0, lMoved = false;
      look.addEventListener('pointerdown', e => { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; lDownX = e.clientX; lDownY = e.clientY; lDownT = performance.now(); lMoved = false; look.setPointerCapture(e.pointerId); });
      look.addEventListener('pointermove', e => {
        if (e.pointerId !== lookId) return;
        const dx = e.clientX - lx, dy = e.clientY - ly;
        if (Math.abs(e.clientX - lDownX) + Math.abs(e.clientY - lDownY) > 8) lMoved = true;
        lx = e.clientX; ly = e.clientY;
        if (this._mouseMode) { state.cursorDx += dx * 1.8; state.cursorDy += dy * 1.8; }
        else { state.lookDx += dx * 1.5; state.lookDy += dy * 1.5; }
        sendInput();
      });
      const endLook = e => {
        if (e.pointerId !== lookId) return;
        const tap = this._mouseMode && !lMoved && (performance.now() - lDownT) < 280;
        lookId = null;
        if (tap) { state.cursorClick = true; sendInput(); state.cursorClick = false; }
      };
      look.addEventListener('pointerup', endLook); look.addEventListener('pointercancel', e => { if (e.pointerId === lookId) lookId = null; });
      setInterval(() => {
        if (state.lookDx || state.lookDy || state.cursorDx || state.cursorDy) {
          sendInput(); state.lookDx = 0; state.lookDy = 0; state.cursorDx = 0; state.cursorDy = 0; state.cursorClick = false;
        }
      }, 33);
      // buttons
      root.querySelectorAll('[data-pad]').forEach(btn => {
        const id = btn.dataset.pad;
        const down = e => { e.preventDefault(); btn.style.filter = 'brightness(1.4)'; state.buttons[id] = true; sendInput(); };
        const up = () => { btn.style.filter = ''; state.buttons[id] = false; sendInput(); };
        btn.addEventListener('pointerdown', down); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up); btn.addEventListener('pointerleave', up);
      });
    }
    ,
    _prevRemoteButtons: {},
    applyRemoteInput() {
      const I = OS.Input; if (!I) return;
      const r = I.remotePad;
      const prev = this._prevRemoteButtons || (this._prevRemoteButtons = {});
      if (!r) {
        this._setRemoteCursorVisible(false);
        if (this._remoteMoveActive) {
          delete I.touchKeys.KeyW; delete I.touchKeys.KeyS; delete I.touchKeys.KeyA; delete I.touchKeys.KeyD;
          if (prev.jump) delete I.touchKeys.Space;
          if (prev.dive) delete I.touchKeys.KeyC;
          if (prev.sprint) { delete I.touchKeys.ShiftLeft; delete I.touchKeys.ShiftRight; }
          if (prev.atk) I.mouse.left = false;
          if (prev.hook) I.mouse.right = false;
          this._remoteMoveActive = false;
        }
        this._prevRemoteButtons = {};
        return;
      }
      this._remoteMoveActive = true;
      const b = r.buttons || {};
      const inMouseMode = !!r.mouseMode;
      this._setRemoteCursorVisible(inMouseMode);
      if (inMouseMode) {
        if (r.cursorDx) { this._moveRemoteCursor(r.cursorDx, 0); r.cursorDx = 0; }
        if (r.cursorDy) { this._moveRemoteCursor(0, r.cursorDy); r.cursorDy = 0; }
        if (r.cursorClick) { this._clickRemoteCursor(); r.cursorClick = false; }
      } else {
        if (r.lookDx) { I.mouse.dx += r.lookDx; r.lookDx = 0; }
        if (r.lookDy) { I.mouse.dy += r.lookDy; r.lookDy = 0; }
      }
      const mx = Number(r.mx) || 0, my = Number(r.my) || 0;
      const setMove = (code, on) => { if (on) I.touchKeys[code] = true; else delete I.touchKeys[code]; };
      setMove('KeyW', my < -0.24); setMove('KeyS', my > 0.24);
      setMove('KeyA', mx < -0.24); setMove('KeyD', mx > 0.24);
      const edge = (k) => !!b[k] && !prev[k];
      // held
      if (edge('atk')) { I.mouse.left = true; I.mouse.leftPressed = true; }
      if (prev.atk && !b.atk) I.mouse.left = false;
      if (edge('hook')) { I.mouse.right = true; I.mouse.rightPressed = true; }
      if (prev.hook && !b.hook) I.mouse.right = false;
      if (edge('use')) I.actions.use = true;
      if (edge('int')) I.actions.interact = true;

      if (edge('repair')) I.actions.repair = true;
      if (edge('cycle')) I.actions.cycle = true;
      if (edge('rotate')) I.actions.rotate = true;
      if (edge('flashlight')) { if (OS.Game && OS.Game.player) { OS.Game.player.flashlight = !OS.Game.player.flashlight; OS.Audio && OS.Audio.ui && OS.Audio.ui(); } }
      if (edge('pause')) {
        if (OS.UI && OS.UI.open) { OS.UI.closeAll(); if (OS.Game && OS.Game.started && !OS.Game.paused) OS.Input.lock(OS.Game.canvas); }
        else if (OS.Game && OS.Game.started && !OS.Game.paused) OS.Game.pause();
        else if (OS.Game && OS.Game.paused) OS.Game.resume();
      }
      if (edge('resume') && OS.Game && OS.Game.paused) OS.Game.resume();
      if (edge('savegame') && OS.Game) { OS.Game.save && OS.Game.save(); }
      if (edge('quitgame') && OS.Game && OS.Game.quitToMenu) OS.Game.quitToMenu();
      if (edge('progress')) { if (OS.UI) { if (OS.UI.open === 'progress' || OS.UI.open === 'worlds') { OS.UI.closeAll(); if (OS.Game && OS.Game.started && !OS.Game.paused) OS.Input.lock(OS.Game.canvas); } else OS.UI.openProgress && OS.UI.openProgress(); } }
      if (edge('wiki')) { if (OS.UI) { if (OS.UI.open === 'wiki') { OS.UI.closeAll(); if (OS.Game && OS.Game.started && !OS.Game.paused) OS.Input.lock(OS.Game.canvas); } else OS.UI.openWiki && OS.UI.openWiki(); } }
      const togglePanel = (name, openFn) => {
        if (!OS.UI) return;
        if (OS.UI.open === name) { OS.UI.closeAll(); if (OS.Game && OS.Game.started && !OS.Game.paused) OS.Input.lock(OS.Game.canvas); }
        else { OS.UI[openFn] && OS.UI[openFn](); }
      };
      if (edge('build')) togglePanel('build', 'openBuild');
      if (edge('craft')) togglePanel('craft', 'openCraft');
      if (edge('market')) togglePanel('market', 'openMarket');
      if (edge('upgrade')) togglePanel('upgrade', 'openUpgrade');
      if (edge('codex')) togglePanel('codex', 'openCodex');
      if (edge('settings')) togglePanel('settings', 'openSettings');
      if (edge('phone')) togglePanel('phone', 'openPhone');
      if (edge('inv')) togglePanel('inv', 'openInv');
      if (b.jump) I.touchKeys.Space = true; else if (prev.jump) delete I.touchKeys.Space;
      if (b.dive) I.touchKeys.KeyC = true; else if (prev.dive) delete I.touchKeys.KeyC;
      if (b.sprint) { I.touchKeys.ShiftLeft = true; I.touchKeys.ShiftRight = true; }
      else if (prev.sprint) { delete I.touchKeys.ShiftLeft; delete I.touchKeys.ShiftRight; }
      for (const k in b) prev[k] = !!b[k];
      for (const k in prev) if (!(k in b)) prev[k] = false;
    },

    _ensureRemoteCursor() {
      if (this._remoteCursorEl) return this._remoteCursorEl;
      const el = document.createElement('div');
      el.id = 'remoteCursor';
      el.style.cssText = 'position:fixed;left:0;top:0;width:22px;height:22px;margin-left:-3px;margin-top:-2px;z-index:99999;pointer-events:none;display:none;filter:drop-shadow(0 1px 2px rgba(0,0,0,.8))';
      el.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="white" stroke="black" stroke-width="1"><path d="M4 2l14 12h-7l-3 8-2-1 3-8z"/></svg>';
      document.body.appendChild(el);
      this._remoteCursorEl = el;
      this._remoteCursorX = window.innerWidth / 2;
      this._remoteCursorY = window.innerHeight / 2;
      return el;
    },
    _setRemoteCursorVisible(on) {
      const el = this._ensureRemoteCursor();
      el.style.display = on ? 'block' : 'none';
      if (on) el.style.transform = 'translate(' + this._remoteCursorX + 'px,' + this._remoteCursorY + 'px)';
    },
    _moveRemoteCursor(dx, dy) {
      const el = this._ensureRemoteCursor();
      this._remoteCursorX = Math.max(0, Math.min(window.innerWidth - 1, (this._remoteCursorX || 0) + (Number(dx) || 0)));
      this._remoteCursorY = Math.max(0, Math.min(window.innerHeight - 1, (this._remoteCursorY || 0) + (Number(dy) || 0)));
      el.style.display = 'block';
      el.style.transform = 'translate(' + this._remoteCursorX + 'px,' + this._remoteCursorY + 'px)';
    },
    _clickRemoteCursor() {
      this._ensureRemoteCursor();
      const x = this._remoteCursorX || 0, y = this._remoteCursorY || 0;
      const el = this._remoteCursorEl;
      const prev = el.style.display;
      el.style.display = 'none';
      const target = document.elementFromPoint(x, y);
      el.style.display = prev || 'block';
      if (!target) return;
      const opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: 1, pointerId: 1, pointerType: 'mouse', isPrimary: true };
      try { target.dispatchEvent(new PointerEvent('pointerdown', opts)); } catch (_) { target.dispatchEvent(new MouseEvent('mousedown', opts)); }
      try { target.dispatchEvent(new PointerEvent('pointerup', { ...opts, buttons: 0 })); } catch (_) { target.dispatchEvent(new MouseEvent('mouseup', { ...opts, buttons: 0 })); }
      try { target.dispatchEvent(new MouseEvent('click', { ...opts, buttons: 0 })); } catch (_) {}
    },

    exitControllerMode() {
      try { if (this.conn) this.conn.close(); } catch (_) {}
      try { if (this.peer) this.peer.destroy(); } catch (_) {}
      this.conn = null; this.peer = null; this.role = null; this.status = 'idle';
      location.reload();
    }
  };

  // integrate remote input into OS.Input
  if (OS.Input) {
    OS.Input.remotePad = null;
    const oldDown = OS.Input.down.bind(OS.Input);
    OS.Input.down = function (code) {
      if (oldDown(code)) return true;
      const r = this.remotePad; if (!r) return false;
      const b = r.buttons || {};
      if (code === 'KeyW') return (r.my || 0) < -0.25;
      if (code === 'KeyS') return (r.my || 0) > 0.25;
      if (code === 'KeyA') return (r.mx || 0) < -0.25;
      if (code === 'KeyD') return (r.mx || 0) > 0.25;
      if (code === 'Space') return !!b.jump;
      if (code === 'KeyC') return !!b.dive;
      if (code === 'ShiftLeft' || code === 'ShiftRight') return !!b.sprint;
      return false;
    };
  }

  // auto-init
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => G.init());
  else G.init();
})(window.OS);