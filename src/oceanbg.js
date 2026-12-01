/* ============================================================================
   Ocean Survival: Deep Horizon  —  oceanbg.js
   首頁 360 度環繞海景：2D 全景投影，滑鼠／手指拖曳可轉向，放開後自動緩慢漂移。
   完全獨立的 canvas 圖層，不依賴 WebGL，file:// 也能直接運行。
   ========================================================================== */
'use strict';
(function (OS) {
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

const OceanBG = OS.OceanBG = {
  canvas: null, ctx: null, w: 0, h: 0, dpr: 1,
  yaw: 0.35, time: 0, last: 0, running: false, active: true,
  dragging: false, dragX: 0, dragYaw: 0,
  lookX: 0, lookY: 0, px: 0, py: 0,

  init() {
    if (this.canvas) return;
    this.canvas = document.getElementById('oceanBg');
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    if (!this.ctx) return;
    // 固定方位的地標：拖曳／自動漂移時會從畫面兩側進出，形成 360 環繞感
    this.islands = [
      { az: -2.72, s: 0.85, h: 0.72, w: 0.22, tint: [46, 92, 92] },
      { az: -1.86, s: 0.55, h: 0.46, w: 0.17, tint: [62, 105, 96] },
      { az: -0.94, s: 1.15, h: 0.88, w: 0.26, tint: [38, 78, 82] },
      { az:  0.18, s: 0.62, h: 0.52, w: 0.19, tint: [52, 94, 88] },
      { az:  1.06, s: 1.28, h: 0.98, w: 0.29, tint: [32, 70, 76] },
      { az:  2.08, s: 0.72, h: 0.60, w: 0.20, tint: [48, 88, 84] },
      { az:  2.86, s: 1.02, h: 0.80, w: 0.24, tint: [40, 80, 80] }
    ];
    this.clouds = [];
    for (let i = 0; i < 26; i++) {
      this.clouds.push({
        az: -Math.PI + (i / 26) * TAU + Math.sin(i * 7.3) * 0.18,
        alt: 0.14 + Math.abs(Math.sin(i * 3.1)) * 0.52,
        s: 0.55 + Math.abs(Math.sin(i * 5.7)) * 1.05,
        a: 0.10 + Math.abs(Math.sin(i * 1.9)) * 0.20
      });
    }
    this.birds = [
      { az: 0.92, alt: 0.27, s: 1.0 }, { az: 1.02, alt: 0.22, s: 0.72 },
      { az: -1.42, alt: 0.31, s: 0.82 }, { az: 2.42, alt: 0.25, s: 0.66 }
    ];
    this.bind();
    this.resize();
    this.start();
  },

  setActive(v) {
    this.active = !!v;
    if (this.canvas) this.canvas.style.opacity = this.active ? '1' : '0';
  },

  bind() {
    const fit = () => this.resize();
    addEventListener('resize', fit, { passive: true });
    addEventListener('orientationchange', () => setTimeout(fit, 120));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.last = performance.now(); });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', fit);
      window.visualViewport.addEventListener('scroll', fit);
    }
    // 首頁文字區可直接拖曳轉向；按鈕、輸入框與連結保持原操作
    document.addEventListener('pointerdown', (e) => {
      if (!this.active || document.body.classList.contains('playing')) return;
      if (e.target && e.target.closest && e.target.closest('button,select,input,a,label,textarea')) return;
      this.dragging = true; this.dragX = e.clientX; this.dragYaw = this.yaw;
    }, true);
    document.addEventListener('pointermove', (e) => {
      if (!this.active || document.body.classList.contains('playing')) return;
      this.lookX = clamp((e.clientX / Math.max(1, this.w)) * 2 - 1, -1, 1);
      this.lookY = clamp((e.clientY / Math.max(1, this.h)) * 2 - 1, -1, 1);
      if (!this.dragging) return;
      this.yaw = wrap(this.dragYaw - (e.clientX - this.dragX) * 0.0042);
    }, true);
    addEventListener('blur', () => { this.dragging = false; this.lookX = 0; this.lookY = 0; });
    const stop = () => { this.dragging = false; };
    document.addEventListener('pointerup', stop, true);
    document.addEventListener('pointercancel', stop, true);
  },

  resize() {
    if (!this.canvas || !this.ctx) return;
    const vv = window.visualViewport;
    const w = Math.max(1, Math.round((vv && vv.width) || innerWidth || document.documentElement.clientWidth || 1));
    const h = Math.max(1, Math.round((vv && vv.height) || innerHeight || document.documentElement.clientHeight || 1));
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  },

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const frame = (now) => {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000 || 0.016));
      this.last = now;
      if (!this.active || document.hidden || !this.ctx) return;
      this.time += dt;
      if (!this.dragging) this.yaw = wrap(this.yaw + dt * 0.028);
      const ease = Math.min(1, dt * 3.6);
      this.px += (this.lookX - this.px) * ease;
      this.py += (this.lookY - this.py) * ease;
      const root = document.documentElement;
      root.style.setProperty('--lookX', (this.px * 12).toFixed(1) + 'px');
      root.style.setProperty('--lookY', (this.py * 9).toFixed(1) + 'px');
      this.draw();
    };
    requestAnimationFrame(frame);
  },

  fov() { return this.w < 620 ? 1.62 : 1.42; },

  project(az) {
    const d = wrap(az - this.yaw);
    const fov = this.fov();
    if (Math.abs(d) > fov * 0.5 + 0.02) return null;
    return this.w * 0.5 + Math.tan(d) / Math.tan(fov * 0.5) * this.w * 0.5;
  },

  drawForeground(horizon, depth) {
    const c = this.ctx, w = this.w, h = this.h;
    // 近景浪脊：比中景更粗、更快，製造鏡頭貼著水面的感覺
    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      const y0 = h - depth * (0.04 + t * 0.17);
      c.beginPath();
      for (let x = -20; x <= w + 20; x += 10) {
        const y = y0
          + Math.sin(x * (0.017 + t * 0.011) + this.time * (1.5 + t * 0.7) + i) * (4 + t * 8)
          + Math.sin(x * 0.005 - this.time * 0.8) * 3;
        if (x === -20) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.strokeStyle = `rgba(178,234,240,${(0.10 + t * 0.11).toFixed(3)})`;
      c.lineWidth = 1 + t * 3;
      c.stroke();
    }
    // 飄動的泡沫亮點
    const span = w + 80;
    for (let i = 0; i < 34; i++) {
      const raw = i * 97.3 + this.time * (7 + (i % 5) * 5);
      const x = ((raw % span) + span) % span - 40;
      const y = horizon + depth * (0.42 + ((i * 37) % 100) / 100 * 0.56);
      const r = 0.7 + (i % 5) * 0.34;
      c.fillStyle = `rgba(214,246,248,${(0.10 + (i % 4) * 0.035).toFixed(3)})`;
      c.beginPath(); c.arc(x, y + Math.sin(this.time * 1.6 + i) * 3, r, 0, TAU); c.fill();
    }
    // 底部纜繩剪影：像從船邊看出去，增加前景層次但不遮擋按鈕
    c.save();
    c.strokeStyle = 'rgba(3,16,24,.58)';
    c.lineWidth = Math.max(2, h * 0.004);
    c.beginPath();
    c.moveTo(-20, h * 0.96);
    c.quadraticCurveTo(w * 0.5, h * 0.89, w + 20, h * 0.97);
    c.stroke();
    c.strokeStyle = 'rgba(158,214,218,.16)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(-20, h * 0.96 - 2);
    c.quadraticCurveTo(w * 0.5, h * 0.89 - 2, w + 20, h * 0.97 - 2);
    c.stroke();
    c.restore();
  },

  draw() {
    const c = this.ctx, w = this.w, h = this.h;
    if (!w || !h) return;
    const horizon = Math.round(h * 0.47 + Math.sin(this.time * 0.35) * 2);
    const sunAz = 0.62;
    const sunX = this.project(sunAz);

    // 電影感鏡頭：緩慢推近、呼吸式上下漂移，滑鼠／手指位置造成輕微視差
    const zoom = 1.055 + Math.sin(this.time * 0.16) * 0.014;
    const camX = w * 0.5 - this.px * w * 0.014;
    const camY = h * 0.5 - this.py * h * 0.010 + Math.sin(this.time * 0.21) * h * 0.006;
    c.save();
    c.translate(camX, camY);
    c.scale(zoom, zoom);
    c.translate(-w * 0.5, -h * 0.5);

    // 天空：從深藍高空到暖色地平線
    const sky = c.createLinearGradient(0, 0, 0, horizon + 20);
    sky.addColorStop(0, '#04192d');
    sky.addColorStop(0.42, '#0c4266');
    sky.addColorStop(0.78, '#2a86a6');
    sky.addColorStop(1, '#9ecdd2');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, horizon + 24);

    // 太陽與光暈
    if (sunX !== null) {
      const sy = horizon - h * 0.115;
      const glow = c.createRadialGradient(sunX, sy, 2, sunX, sy, h * 0.46);
      glow.addColorStop(0, 'rgba(255,236,180,.52)');
      glow.addColorStop(0.22, 'rgba(255,205,128,.20)');
      glow.addColorStop(1, 'rgba(255,180,110,0)');
      c.fillStyle = glow;
      c.fillRect(0, 0, w, horizon + 20);
      c.fillStyle = 'rgba(255,246,213,.92)';
      c.beginPath(); c.arc(sunX, sy, Math.max(9, h * 0.026), 0, TAU); c.fill();
    }

    // 雲層：不同方位的雲會隨視角飄過
    for (const cl of this.clouds) {
      const x = this.project(cl.az + this.time * 0.0025);
      if (x === null) continue;
      const y = horizon - h * cl.alt;
      const s = h * 0.032 * cl.s;
      c.save();
      c.globalAlpha = cl.a;
      c.fillStyle = '#e7f5f4';
      c.beginPath();
      c.ellipse(x, y, s * 3.1, s * 0.72, 0, 0, TAU);
      c.ellipse(x - s * 1.5, y + s * 0.18, s * 1.7, s * 0.54, 0, 0, TAU);
      c.ellipse(x + s * 1.7, y + s * 0.12, s * 2.0, s * 0.60, 0, 0, TAU);
      c.fill();
      c.restore();
    }

    // 360 度遠方島嶼：近遠兩層剪影
    for (const layer of [0, 1]) {
      for (const isl of this.islands) {
        const x = this.project(isl.az);
        if (x === null) continue;
        const base = horizon + 3 + layer * 2;
        const half = w * isl.w * isl.s * (layer ? 1 : 1.35) * 0.5;
        const peak = h * isl.h * (layer ? 0.115 : 0.075) * isl.s;
        const tint = isl.tint;
        const alpha = layer ? 0.92 : 0.34;
        c.save();
        c.globalAlpha = alpha;
        c.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`;
        c.beginPath();
        c.moveTo(x - half, base);
        c.lineTo(x - half * 0.66, base - peak * 0.28);
        c.lineTo(x - half * 0.34, base - peak * 0.72);
        c.lineTo(x - half * 0.06, base - peak);
        c.lineTo(x + half * 0.30, base - peak * 0.62);
        c.lineTo(x + half * 0.62, base - peak * 0.24);
        c.lineTo(x + half, base);
        c.closePath();
        c.fill();
        if (layer) {
          // 島上的棕櫚剪影
          c.strokeStyle = 'rgba(16,42,38,.85)';
          c.lineWidth = Math.max(1, h * 0.002);
          for (let i = -2; i <= 2; i++) {
            const px = x + i * half * 0.22;
            const ph = peak * (0.20 + Math.abs(Math.sin(i * 2.2 + isl.az)) * 0.16);
            c.beginPath(); c.moveTo(px, base); c.lineTo(px + ph * 0.10, base - ph); c.stroke();
            c.beginPath();
            c.moveTo(px + ph * 0.10, base - ph);
            c.lineTo(px - ph * 0.22, base - ph * 0.88);
            c.moveTo(px + ph * 0.10, base - ph);
            c.lineTo(px + ph * 0.40, base - ph * 0.90);
            c.stroke();
          }
        }
        c.restore();
      }
    }

    // 遠方燈塔：偶爾閃過的燈光讓全景有故事感與深度
    const lx = this.project(1.06);
    if (lx !== null) {
      const base = horizon + 2;
      const lh = h * 0.105;
      c.fillStyle = 'rgba(226,236,232,.82)';
      c.fillRect(lx - lh * 0.11, base - lh, lh * 0.22, lh);
      c.fillStyle = 'rgba(176,54,42,.78)';
      c.fillRect(lx - lh * 0.11, base - lh * 0.72, lh * 0.22, lh * 0.16);
      c.fillRect(lx - lh * 0.11, base - lh * 0.38, lh * 0.22, lh * 0.16);
      c.fillStyle = 'rgba(40,52,56,.9)';
      c.fillRect(lx - lh * 0.17, base - lh * 1.10, lh * 0.34, lh * 0.12);
      const blink = Math.pow(Math.max(0, Math.sin(this.time * 1.35)), 8);
      if (blink > 0.02) {
        const lg = c.createRadialGradient(lx, base - lh * 1.04, 1, lx, base - lh * 1.04, h * 0.16);
        lg.addColorStop(0, `rgba(255,236,170,${(blink * 0.7).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(255,220,140,0)');
        c.fillStyle = lg;
        c.fillRect(lx - h * 0.16, base - lh * 1.04 - h * 0.16, h * 0.32, h * 0.32);
      }
    }

    // 海面
    const sea = c.createLinearGradient(0, horizon, 0, h);
    sea.addColorStop(0, '#206b83');
    sea.addColorStop(0.18, '#0e4d68');
    sea.addColorStop(0.58, '#063348');
    sea.addColorStop(1, '#021a29');
    c.fillStyle = sea;
    c.fillRect(0, horizon, w, h - horizon);
    c.strokeStyle = 'rgba(202,238,238,.24)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, horizon + 1); c.lineTo(w, horizon + 1); c.stroke();

    // 透視波浪：越靠近畫面下方，波長與振幅越大
    const depth = Math.max(1, h - horizon);
    for (let i = 0; i < 42; i++) {
      const t = i / 41;
      const y0 = horizon + Math.pow(t, 1.75) * depth;
      const amp = 0.7 + t * 7.5;
      const freq = 0.010 + t * 0.026;
      const phase = this.time * (0.55 + t * 1.45) + this.yaw * (1.4 + t * 1.1);
      c.beginPath();
      for (let x = -12; x <= w + 12; x += 12) {
        const y = y0 + Math.sin(x * freq + phase + Math.sin(x * 0.0035 + phase * 0.6) * 1.8) * amp;
        if (x === -12) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.strokeStyle = `rgba(163,224,231,${(0.035 + t * 0.13).toFixed(3)})`;
      c.lineWidth = 0.8 + t * 1.8;
      c.stroke();
    }

    // 陽光在海面上的反射路徑
    if (sunX !== null) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 46; i++) {
        const t = i / 45;
        const y = horizon + Math.pow(t, 1.5) * depth * 0.96;
        const spread = 6 + t * w * 0.22;
        const jitter = Math.sin(this.time * 2.1 + i * 2.7) * spread * 0.35;
        const len = (4 + t * 26) * (0.55 + 0.45 * Math.abs(Math.sin(i * 1.7 + this.time)));
        c.fillStyle = `rgba(255,226,160,${(0.16 * (1 - t * 0.6)).toFixed(3)})`;
        c.fillRect(sunX + jitter - len * 0.5, y, len, 1 + t * 2.2);
        c.fillStyle = `rgba(255,180,110,${(0.07 * (1 - t * 0.5)).toFixed(3)})`;
        c.fillRect(sunX + jitter + spread * 0.4 - len * 0.4, y + 2, len * 0.8, 1 + t);
      }
      c.restore();
    }

    this.drawForeground(horizon, depth);

    // 海鳥
    c.strokeStyle = 'rgba(230,246,244,.48)';
    c.lineWidth = Math.max(1, h * 0.0018);
    for (const bd of this.birds) {
      const x = this.project(bd.az);
      if (x === null) continue;
      const y = horizon - h * bd.alt + Math.sin(this.time * 0.9 + bd.az) * 5;
      const s = h * 0.008 * bd.s;
      c.beginPath();
      c.moveTo(x - s, y);
      c.quadraticCurveTo(x - s * 0.4, y - s * 0.7, x, y);
      c.quadraticCurveTo(x + s * 0.4, y - s * 0.7, x + s, y);
      c.stroke();
    }

    // 方位刻度：讓全景環繞更容易被察覺
    const dirs = [['北', 0], ['東', Math.PI / 2], ['南', Math.PI], ['西', -Math.PI / 2]];
    c.font = `600 ${Math.max(9, Math.round(h * 0.012))}px "Segoe UI","Microsoft JhengHei",sans-serif`;
    c.textAlign = 'center';
    for (const [label, az] of dirs) {
      const x = this.project(az);
      if (x === null) continue;
      c.fillStyle = label === '北' ? 'rgba(255,224,168,.7)' : 'rgba(206,236,240,.42)';
      c.fillText(label, x, horizon + 22);
    }

    c.restore(); // 電影鏡頭
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => OceanBG.init(), { once: true });
} else {
  OceanBG.init();
}
})(window.OS);
