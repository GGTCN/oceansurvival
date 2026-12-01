/* ============================================================================
   Ocean Survival: Deep Horizon  —  render.js
   WebGL2 前向渲染器：天空 / 海洋 / 陰影 / 物件 / 粒子 / Bloom / ACES 後處理
   ========================================================================== */
'use strict';
(function (OS) {
const M = OS.M, M4 = OS.M4, G = OS.G;

/* 七段畫質：保留舊 key 避免 URL / 存檔失效。
   RTX 是最高段，為 WebGL2 可達到的進階光影「近似」，不是硬體光追 / SSR / 光追 GI。
   舊的 ultimate 設定會自動對應到 RTX，不再單獨存在。 */
const QUALITY = {
  eco:       { ocean: 64,  shadow: 512,  dpr: 0.5,  bloom: false, particles: 600,  passes: 2, bloomAmount: 0.38, shadowSoft: 0.4, godray: 0.00, label: '省電' },
  low:       { ocean: 96,  shadow: 1024, dpr: 0.7,  bloom: false, particles: 900,  passes: 2, bloomAmount: 0.45, shadowSoft: 0.6, godray: 0.10, label: '低' },
  medium:    { ocean: 160, shadow: 1536, dpr: 1.0,  bloom: true,  particles: 1400, passes: 4, bloomAmount: 0.55, shadowSoft: 0.9, godray: 0.25, label: '中' },
  high:      { ocean: 224, shadow: 2048, dpr: 1.0,  bloom: true,  particles: 1900, passes: 4, bloomAmount: 0.62, shadowSoft: 1.1, godray: 0.35, label: '高' },
  ultra:     { ocean: 300, shadow: 2048, dpr: 1.0,  bloom: true,  particles: 2400, passes: 4, bloomAmount: 0.68, shadowSoft: 1.3, godray: 0.45, label: '極致' },
  cinematic: { ocean: 360, shadow: 3072, dpr: 1.25, bloom: true,  particles: 2600, passes: 6, bloomAmount: 0.78, shadowSoft: 1.6, godray: 0.60, label: '電影級' },
  rtx:       { ocean: 420, shadow: 4096, dpr: 1.5,  bloom: true,  particles: 2600, passes: 6, bloomAmount: 0.92, shadowSoft: 1.9, godray: 0.75, label: 'RTX 超真實（近似）' }
};

OS.Renderer = {
  gl: null, canvas: null, quality: 'medium', q: QUALITY.medium,
  W: 2, H: 2, ready: false,
  camPos: M.v3(0, 2, 0), camDir: M.v3(0, 0, -1),
  proj: M4.create(), view: M4.create(), vp: M4.create(), invVP: M4.create(),
  lightVP: M4.create(),
  underwater: 0, exposure: 1.1, exposureMul: 1, bloomAmount: 0.55,
  pointPos: new Float32Array(18), pointColor: new Float32Array(18), pointCount: 0,
  fov: 68, fovBoost: 0, renderDistance: 3200,
  sunScreen: [0.5, 0.85], sunVis: 0,
  // 每幀重置的繪製統計，供「繪製統計」模組讀取
  stats: { draws: 0, tris: 0 },
  mods: {}, modFlags: {},

  // 由 mods.js 呼叫；部分效果依畫質自動門檻，避免低階裝置過載
  setMods(state) {
    this.mods = state || {};
    const on = (id) => !!this.mods[id];
    const order = ['eco', 'low', 'medium', 'high', 'ultra', 'cinematic', 'rtx'];
    const qi = Math.max(0, order.indexOf(this.quality));
    const heavy = qi >= 4, extreme = qi >= 6;
    const f = this.modFlags;
    f.mat    = on('raymat') && extreme ? 1 : 0;
    f.light  = on('reallight') && heavy ? 1 : 0;
    f.rain   = on('realrain') ? 1 : 0;
    f.boost  = on('lightboost') ? 1 : 0;
    f.detail = on('hdtexture') && heavy ? 1 : 0;
    f.ao     = on('ssao') && heavy ? 1 : 0;
    f.dof    = on('dof') ? 1 : 0;
    f.mb     = on('motionblur') ? 1 : 0;
    f.vol    = on('volumetric') && heavy ? 1 : 0;
    f.wet    = on('wetdeck') ? 1 : 0;
    f.grain  = on('filmgrain') ? 1 : 0;
    f.cine   = on('cinematic') ? 1 : 0;
    f.aa     = on('antialias') ? 1 : 0;
    // 材質套件：木紋／帆布／無縫平鋪全畫質可用，鏽蝕／岩石需極致以上
    f.wood   = on('matWood') ? 1 : 0;
    f.rust   = on('matRust') && heavy ? 1 : 0;
    f.fabric = on('matFabric') ? 1 : 0;
    f.stone  = on('matStone') && heavy ? 1 : 0;
    f.tile   = on('matSeamless') ? 1 : 0;
    // 實用模組的渲染端倍率（工具／玩法類不受畫質門檻影響）
    this.exposureMul = on('brightness') ? 1.5 : 1;
    this.fovBoost = on('fov') ? 12 : 0;
  },

  init(canvas, quality) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: true });
    if (!gl) { OS.log('瀏覽器不支援 WebGL2', 'error'); return false; }
    this.gl = gl; this.canvas = canvas;
    this.quality = quality || 'medium';
    if (this.quality === 'ultimate') this.quality = 'rtx'; // 舊設定相容：第八段已移除
    this.q = QUALITY[this.quality] || QUALITY.medium;
    // 依實際開局畫質重新計算模組門檻（mods.js 載入時仍是預設 medium）
    this.setMods(this.mods);
    gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');

    // WebGL context 遺失時給出明確提示，而不是留下一片黑畫面
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      OS.log('WebGL context 遺失，渲染暫停。', 'error');
      let el = document.getElementById('glLost');
      if (!el) {
        el = document.createElement('div');
        el.id = 'glLost';
        el.innerHTML = '<b>顯示卡連線中斷</b><span>WebGL context 已遺失。請重新整理頁面（F5）恢復遊戲，存檔不會消失。</span>';
        document.body.appendChild(el);
      }
      el.classList.add('show');
    }, false);
    canvas.addEventListener('webglcontextrestored', () => {
      OS.log('WebGL context 已恢復，重新載入。', 'info');
      location.reload();
    }, false);

    const P = this.progs = {};
    P.sky = G.createProgram(gl, OS.SH.fullscreenVS, OS.SH.skyFS, 'sky');
    P.ocean = G.createProgram(gl, OS.SH.oceanVS, OS.SH.oceanFS, 'ocean');
    P.object = G.createProgram(gl, OS.SH.objectVS, OS.SH.objectFS, 'object');
    P.shadow = G.createProgram(gl, OS.SH.shadowVS, OS.SH.shadowFS, 'shadow');
    P.particle = G.createProgram(gl, OS.SH.particleVS, OS.SH.particleFS, 'particle');
    P.bright = G.createProgram(gl, OS.SH.fullscreenVS, OS.SH.brightFS, 'bright');
    P.blur = G.createProgram(gl, OS.SH.fullscreenVS, OS.SH.blurFS, 'blur');
    P.composite = G.createProgram(gl, OS.SH.fullscreenVS, OS.SH.compositeFS, 'composite');

    if (!P.sky || !P.ocean || !P.object || !P.shadow || !P.particle || !P.composite) {
      OS.log('必要著色器編譯失敗，無法啟動渲染器', 'error');
      return false;
    }
    // bloom 是可選效果：失敗時安全地略過，不要讓整個遊戲崩潰
    this.bloomOK = !!(P.bright && P.blur);
    if (!this.bloomOK) OS.log('Bloom 著色器不可用，已停用光暈效果', 'warn');

    this.tex = OS.makeNoiseTextures(gl);
    this.white = OS.makeWhiteTexture(gl);
    this.emptyVAO = gl.createVertexArray();

    this.buildOcean();
    this.buildPrims();
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    this.shadowTarget = new G.DepthTarget(gl, Math.min(this.q.shadow, maxTex));
    this.particles = new OS.Particles(gl, this.q.particles || 2600);
    this.bloomAmount = this.q.bloomAmount === undefined ? 0.55 : this.q.bloomAmount;
    this.resize();
    this.ready = true;
    return true;
  },

  setQuality(name) {
    if (name === 'ultimate') name = 'rtx'; // 舊設定相容：第八段已移除
    if (!QUALITY[name] || name === this.quality) return;
    this.quality = name; this.q = QUALITY[name];
    const gl = this.gl;
    this.bloomAmount = this.q.bloomAmount === undefined ? 0.55 : this.q.bloomAmount;
    if (this.shadowTarget) this.shadowTarget.dispose();
    this.buildOcean();
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    this.shadowTarget = new G.DepthTarget(gl, Math.min(this.q.shadow, maxTex));
    // 畫質改變會影響模組門檻，重新計算一次開關
    this.setMods(this.mods);
    this.resize();
  },

  buildOcean() {
    const gl = this.gl, N = this.q.ocean;
    const verts = new Float32Array((N + 1) * (N + 1) * 2);
    let o = 0;
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        verts[o++] = i / N * 2 - 1;
        verts[o++] = j / N * 2 - 1;
      }
    }
    const idx = new Uint32Array(N * N * 6);
    let k = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
        idx[k++] = a; idx[k++] = c; idx[k++] = b;
        idx[k++] = b; idx[k++] = c; idx[k++] = d;
      }
    }
    if (this.oceanMesh) this.oceanMesh.dispose();
    this.oceanMesh = new G.Mesh(gl, verts, idx, [{ name: 'aGrid', size: 2, loc: 0 }]);
    OS.log('海洋網格：' + (N + 1) * (N + 1) + ' 頂點 / ' + N * N * 2 + ' 三角形');
  },

  buildPrims() {
    const gl = this.gl;
    const white = [1, 1, 1];
    const box = new OS.Batch();
    box.box(M4.identity(M4.create()), 0, 0, 0, 1, 1, 1, white, 0.75, 0.05);
    this.prims = { box: box.build(gl) };

    const cyl = new OS.Batch();
    cyl.cylinder(M4.identity(M4.create()), 0, 0, 0, 0.5, 1, 12, white, 0.6, 0.4);
    this.prims.cyl = cyl.build(gl);

    const sph = new OS.Batch();
    sph.sphere(M4.identity(M4.create()), 0.5, 14, 10, white, 0.7, 0.1);
    this.prims.sphere = sph.build(gl);
  },

  resize() {
    const gl = this.gl, c = this.canvas;
    // 高階 preset 容許超取樣，但設總上限避免 4K / RTX 直接爆 VRAM
    const dpr = Math.min(Math.min(window.devicePixelRatio || 1, 2) * this.q.dpr, 2.5);
    // 不用像素下限鉗制，否則窄視窗下 drawing buffer 比例會和 CSS 尺寸不符而拉伸
    const w = Math.max(1, Math.floor(Math.max(1, c.clientWidth) * dpr));
    const h = Math.max(1, Math.floor(Math.max(1, c.clientHeight) * dpr));
    if (w === this.W && h === this.H && this.sceneRT) return;
    this.W = w; this.H = h;
    c.width = w; c.height = h;
    if (this.sceneRT) this.sceneRT.dispose();
    if (this.brightRT) { this.brightRT.dispose(); this.blurA.dispose(); this.blurB.dispose(); }
    this.sceneRT = new G.RenderTarget(gl, w, h, { depth: true, internalFormat: gl.RGBA16F, type: gl.HALF_FLOAT });
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1);
    const qw = Math.max(2, w >> 2), qh = Math.max(2, h >> 2);
    this.brightRT = new G.RenderTarget(gl, hw, hh, { internalFormat: gl.RGBA16F, type: gl.HALF_FLOAT });
    this.blurA = new G.RenderTarget(gl, qw, qh, { internalFormat: gl.RGBA16F, type: gl.HALF_FLOAT });
    this.blurB = new G.RenderTarget(gl, qw, qh, { internalFormat: gl.RGBA16F, type: gl.HALF_FLOAT });
  },

  // 取離相機最近的 6 盞島嶼營燈，供物件／海洋著色器做局部光近似
  updatePointLights(game) {
    const list = [];
    const cp = this.camPos;
    const push = (x, y, z, c) => {
      list.push({ x, y, z, c, d: (x - cp.x) ** 2 + (y - cp.y) ** 2 + (z - cp.z) ** 2 });
    };
    for (const b of (game.groundBuilds || [])) {
      const def = OS.GROUND_MODULES && OS.GROUND_MODULES[b.type];
      if (!def || !def.light) continue;
      const k = 0.22 + OS.Weather.night * 0.78;
      const h = b.type === 'groundLamp' ? 2.0 : 0.85;
      push(b.x, b.y + h, b.z, [def.light[0] * k, def.light[1] * k, def.light[2] * k]);
    }
    if (game.dungeon && game.dungeon.active && game.dungeon.lights) {
      for (const l of game.dungeon.lights()) push(l.x, l.y, l.z, l.c);
    }
    // 手電筒：以相機前方點光源近似，水下略增亮度與冷色
    const pl = game.player;
    if (pl && pl.flashlight && !pl.dead) {
      const d = this.camDir || pl.lookDir();
      const lvl = M.clamp(Math.round((OS.UI && OS.UI.phoneFlashLevel) || 2), 1, 3);
      const dist = pl.underwater ? 7.5 : 5.2 + lvl * 0.8;
      const k = (pl.underwater ? 1.35 : 1.0) * (0.72 + lvl * 0.18);
      push(cp.x + d.x * dist, cp.y + d.y * dist + 0.2, cp.z + d.z * dist, [1.45 * k, 1.55 * k, 1.7 * k]);
    }
    list.sort((a, b) => a.d - b.d);
    this.pointPos.fill(0); this.pointColor.fill(0);
    const n = Math.min(6, list.length);
    for (let i = 0; i < n; i++) {
      const l = list[i];
      this.pointPos.set([l.x, l.y, l.z], i * 3);
      this.pointColor.set(l.c, i * 3);
    }
    this.pointCount = n;
  },

  setSkyUniforms(p) {
    const s = OS.Weather.sky;
    p.v2('uWindDir', [OS.Weather.windDir.x, OS.Weather.windDir.z]);
    p.f1('uWindSpeed', OS.Weather.windSpeed || 0);
    p.v3v('uPointPos[0]', this.pointPos);
    p.v3v('uPointColor[0]', this.pointColor);
    p.i1('uPointCount', this.pointCount);
    p.v3('uSunDir', [s.sunDir.x, s.sunDir.y, s.sunDir.z]);
    p.v3('uSunColor', s.sunColor);
    p.v3('uZenith', s.zenith);
    p.v3('uHorizon', s.horizon);
    p.v3o('uGround', s.ground);
    p.v3('uMoonDir', [s.moonDir.x, s.moonDir.y, s.moonDir.z]);
    p.f1('uTime', OS.Waves.time);
    p.f1('uCloudCover', s.cloud);
    p.f1('uRain', OS.Weather.cur.rain || 0);
    p.f1('uStorm', OS.Weather.cur.storm || 0);
    const order = ['eco', 'low', 'medium', 'high', 'ultra', 'cinematic', 'rtx'];
    p.f1('uQuality', Math.max(0, order.indexOf(this.quality)) >= 5 ? 1 : 0);
    const f = this.modFlags || {};
    p.f1('uModMat', f.mat || 0);
    p.f1('uModLight', f.light || 0);
    p.f1('uModRain', f.rain || 0);
    p.f1('uModWet', f.wet || 0);
    p.f1('uModBoost', f.boost || 0);
    p.f1('uModDetail', f.detail || 0);
    p.f1('uModAO', f.ao || 0);
    p.f1('uModWood', f.wood || 0);
    p.f1('uModRust', f.rust || 0);
    p.f1('uModFabric', f.fabric || 0);
    p.f1('uModStone', f.stone || 0);
    p.f1('uModTile', f.tile || 0);
    p.f1('uNight', s.night);
    p.f1('uFlash', OS.Weather.flash);
    p.f1('uReflectMode', 0);
  },

  render(game, dt) {
    const gl = this.gl;
    if (!this.ready) return;
    const trace = window.__glTrace;
    this.resize();
    this.stats.draws = 0; this.stats.tris = 0;
    const p = game.player;
    const s = OS.Weather.sky;
    this.exposure = s.exposure;
    // 亮度模組倍率（天氣曝光每幀重算，這裡再疊加使用者設定）
    this.underwater = p.underwater ? 1 : 0;
    if (trace) { gl.getError(); }

    // 相機矩陣
    this.camPos = p.camPos;
    const dir = p.lookDir();
    this.camDir = dir;
    this.updatePointLights(game);
    const aspect = this.W / this.H;
    // 寬廣視野模組在顯示設定基底上增加角度（副本內不套用，避免畸變）
    const inDg = !!(game.dungeon && game.dungeon.active);
    let fovBase = M.clamp((this.fov || 68) + (inDg ? 0 : (this.fovBoost || 0)), 40, 150);
    // 手機全螢幕取景：以鏡頭倍率影響實際視角，提供更真實的取景感
    const phoneCam = !!(OS.UI && OS.UI.open === 'phone' && OS.UI.phoneApp === 'camera' && OS.UI.phoneCameraFullscreen);
    if (phoneCam) {
      const z = M.clamp(Number(OS.UI.phoneCameraZoom) || 1, 1, 3);
      fovBase = M.clamp(fovBase / z, 25, fovBase);
    }
    const fov = fovBase * Math.PI / 180;
    const far = M.clamp(this.renderDistance || 3200, 300, 20000);
    // near 隨渲染距離調整：避免遠景 z-fighting，同時保留近距離細節
    const near = M.clamp(far * 0.000045, 0.05, 0.55);
    this.far = far;
    M4.perspective(this.proj, fov, aspect, near, far);
    M4.lookAt(this.view, p.camPos, M.vadd(p.camPos, dir), { x: 0, y: 1, z: 0 });
    M4.multiply(this.vp, this.proj, this.view);
    M4.invert(this.invVP, this.vp);

    // 太陽螢幕座標：給後處理做體積光徑向取樣（vp 為 column-major）
    const sd = s.sunDir;
    const sfx = p.camPos.x + sd.x * 1200, sfy = p.camPos.y + sd.y * 1200, sfz = p.camPos.z + sd.z * 1200;
    const vpv = this.vp;
    const cw = vpv[3] * sfx + vpv[7] * sfy + vpv[11] * sfz + vpv[15];
    if (cw > 0.001) {
      const cx = vpv[0] * sfx + vpv[4] * sfy + vpv[8] * sfz + vpv[12];
      const cy = vpv[1] * sfx + vpv[5] * sfy + vpv[9] * sfz + vpv[13];
      this.sunScreen[0] = cx / cw * 0.5 + 0.5;
      this.sunScreen[1] = cy / cw * 0.5 + 0.5;
      const sunOpen = (sd.y > -0.08 && Math.abs(cx / cw) < 1.35 && Math.abs(cy / cw) < 1.35) ? 1 : 0;
      // 下雨時太陽可見度連續衰減：暴雨時幾乎完全看不到光暈與體積光
      const rainDim = Math.max(0, 1 - (OS.Weather.cur.rain || 0) * 0.92 - (OS.Weather.cur.storm || 0) * 0.12);
      this.sunVis = sunOpen * rainDim;
    } else this.sunVis = 0;

    // 光照矩陣（跟隨玩家，對齊 shadow texel 以消除移動時的陰影閃爍）
    const sun = s.sunDir;
    const sw = 96;
    const texel = sw * 2 / Math.max(1, this.shadowTarget.w);
    let fx = p.pos.x, fz = p.pos.z;
    if (texel > 0) {
      fx = Math.round(fx / texel) * texel;
      fz = Math.round(fz / texel) * texel;
    }
    const focus = M.v3(fx, 0, fz);
    const eye = M.vadd(focus, M.vmul(sun, 110));
    const lv = M4.lookAt(_lightView, eye, focus, { x: 0, y: 1, z: 0 });
    const lp = M4.ortho(_lightProj, -sw, sw, -sw, sw, 1, 220);
    M4.multiply(this.lightVP, lp, lv);

    this.shadowPass(game);
    if (window.__glTrace) this._gl('shadow');
    this.scenePass(game, dt);
    if (window.__glTrace) this._gl('scene');
    this.postPass(game, dt);
    if (window.__glTrace) this._gl('post');
  },

  _gl(tag) { const e = this.gl.getError(); if (e) console.log('GLERR ' + tag + ' 0x' + e.toString(16)); },

  shadowPass(game) {
    const gl = this.gl, P = this.progs;
    const st = this.shadowTarget;
    st.bind();
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.CULL_FACE);
    gl.colorMask(false, false, false, false);
    gl.depthMask(true);
    const p = P.shadow.use();
    p.m4('uLightVP', this.lightVP);
    p.m4('uModel', M4.identity(_id));
    if (OS.World.staticMesh) { OS.World.staticMesh.draw(); }
    if (game.raft.mesh) {
      p.m4('uModel', game.raft.modelMatrix()); game.raft.mesh.draw();
    }
    const _rboats = game.boats && game.boats.length ? game.boats : (game.boat ? [game.boat] : []);
    for (const bv of _rboats) {
      if (bv && bv.isCruise() && bv.cruiseMesh) { p.m4('uModel', bv.modelMatrix()); bv.cruiseMesh.draw(); }
    }
    if (game.renderShadowEntities) game.renderShadowEntities(this);
    gl.colorMask(true, true, true, true);
  },

  scenePass(game, dt) {
    const gl = this.gl, P = this.progs, s = OS.Weather.sky;
    const rt = this.sceneRT;
    rt.bind();
    gl.clearColor(0.02, 0.05, 0.08, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);

    /* --- 天空 --- */
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    const sky = P.sky.use();
    this.setSkyUniforms(sky);
    sky.m4('uInvViewProj', this.invVP);
    sky.v3o('uCamPos', game.player.camPos);
    sky.f1('uUnderwater', this.underwater);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (OS.countDraw) OS.countDraw(1);
    if (window.__glTrace) this._gl('sky');
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);

    const inDg = !!(game.dungeon && game.dungeon.active);
    // 統一轉成 [r,g,b] 陣列並用 v3()：v3o() 只吃 {x,y,z}，
    // 直接把副本的陣列傳進去會變成 NaN → 整螢幕黑畫面。
    let fogColor = inDg
      ? game.dungeon.fogColor
      : [s.fogColor.x, s.fogColor.y, s.fogColor.z];
    let fogDensity = inDg ? game.dungeon.fogDensity : s.fogDensity;
    if (!inDg && this.underwater > 0.5) {
      const depth = Math.max(0, OS.Waves.height(game.player.pos.x, game.player.pos.z) - game.player.camPos.y);
      const t = Math.min(1, depth / 45);
      // 水下霧調輕：保留深度感，但不再把整個畫面染成藍綠色
      fogColor = [0.030 + (1-t)*0.020, 0.075 + (1-t)*0.045, 0.110 + (1-t)*0.045];
      fogDensity = Math.max(fogDensity, 0.009 + t * 0.012);
    }

    /* --- 海洋（副本內跳過：地上 8m 的封閉石室不該看到海面） --- */
    if (!inDg) {
    const oc = P.ocean.use();
    this.setSkyUniforms(oc);
    oc.m4('uViewProj', this.vp);
    oc.v3o('uCamPos', game.player.camPos);
    oc.f1('uTime', OS.Waves.time);
    oc.f1('uWaveAmp', OS.Waves.amp);
    oc.v4v('uWaves', OS.Waves.writeUniforms());
    oc.f1('uOceanRadius', M.clamp((this.far || 3200) * 0.96, 600, this.far || 3200));
    oc.v3('uDeepColor', [0.004 + s.dayFactor * 0.010, 0.028 + s.dayFactor * 0.045, 0.070 + s.dayFactor * 0.075]);
    oc.v3('uShallowColor', [0.03 + s.dayFactor * 0.14, 0.16 + s.dayFactor * 0.42, 0.19 + s.dayFactor * 0.42]);
    oc.v3('uFoamColor', [0.72 + s.dayFactor * 0.24, 0.78 + s.dayFactor * 0.20, 0.82 + s.dayFactor * 0.18]);
    oc.v3('uFogColor', fogColor);
    oc.f1('uFogDensity', fogDensity);
    oc.f1('uStorm', OS.Weather.cur.storm);
    oc.f1('uUnderwater', this.underwater);
    oc.f1('uIslandCount', OS.World.shoreCount);
    oc.v4v('uIslands', OS.World.shoreMasks);
    oc.tex('uNormalTex', 0, this.tex.normal);
    oc.f1('uRain', OS.Weather.cur.rain);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.oceanMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.oceanMesh.count, gl.UNSIGNED_INT, 0);
    if (OS.countDraw) OS.countDraw(Math.floor(this.oceanMesh.count / 3));
    if (window.__glTrace) this._gl('ocean');
    }

    /* --- 物件 --- */
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    const ob = P.object.use();
    this.setSkyUniforms(ob);
    ob.m4('uViewProj', this.vp);
    ob.v3o('uCamPos', game.player.camPos);
    // 副本調亮：封閉石室沒有太陽，用明亮填充光 + 天空色環境光把場景打亮
    const dgSky = inDg ? (game.dungeon.map && game.dungeon.map.accent) || [0.45, 0.44, 0.52] : null;
    ob.v3('uSunColor', inDg ? [0.95, 0.94, 0.98] : s.sunColor);
    ob.v3('uSkyTint', inDg
      ? [0.30 + dgSky[0] * 0.35, 0.30 + dgSky[1] * 0.35, 0.34 + dgSky[2] * 0.35]
      : [s.zenith[0] * 0.5 + s.horizon[0] * 0.5, s.zenith[1] * 0.5 + s.horizon[1] * 0.5, s.zenith[2] * 0.5 + s.horizon[2] * 0.5]);
    ob.v3('uGroundTint', inDg ? [0.20, 0.19, 0.22] : [s.ground.x, s.ground.y, s.ground.z]);
    ob.v3('uFogColor', fogColor);
    ob.f1('uFogDensity', fogDensity);
    ob.f1('uUnderwater', this.underwater);
    // 水下不再疊全螢幕流動亮紋，避免物件被焦散網格覆蓋
    ob.f1('uCaustics', this.underwater > 0.5 ? 0.0 : 1.0);
    ob.f1('uWaterLevel', 0.0);
    const mf = this.modFlags || {};
    ob.f1('uShadowStrength', inDg ? 0.35 : (mf.light ? 1.0 : 0.88));
    ob.m4('uLightVP', this.lightVP);
    ob.tex('uShadowMap', 1, this.shadowTarget.tex);
    ob.v2('uShadowTexel', [1 / this.shadowTarget.w, 1 / this.shadowTarget.h]);
    ob.f1('uShadowSoft', inDg ? 0.7 : ((this.q.shadowSoft === undefined ? 1 : this.q.shadowSoft) + (mf.light ? 0.45 : 0)));
    ob.f1('uShadowBias', 0.00042 + 0.72 / this.shadowTarget.w);
    ob.f1('uFlash', OS.Weather.flash);
    ob.v3('uTint', [1, 1, 1]);
    ob.f1('uEmissive', 0);
    ob.v3('uEmissiveColor', [0, 0, 0]);
    ob.f1('uSway', 0);
    ob.f1('uWetness', 0.65);

    const id = M4.identity(_id);
    if (OS.World.staticMesh) {
      ob.m4('uModel', id);
      ob.f1('uWetness', 0.0);
      OS.World.staticMesh.draw();
    }
    if (game.raft.mesh) {
      ob.m4('uModel', game.raft.modelMatrix());
      ob.f1('uWetness', 0.75);
      game.raft.mesh.draw();
    }
    const _rboats2 = game.boats && game.boats.length ? game.boats : (game.boat ? [game.boat] : []);
    for (const bv of _rboats2) {
      if (bv && bv.isCruise() && bv.cruiseMesh) {
        ob.m4('uModel', bv.modelMatrix());
        ob.f1('uWetness', 0.55);
        bv.cruiseMesh.draw();
      }
    }
    if (game.renderEntities) game.renderEntities(this);
    if (window.__glTrace) this._gl('entities');

    /* --- 粒子 --- */
    this.renderParticles(game);
    if (window.__glTrace) this._gl('particles');
  },

  renderParticles(game) {
    const gl = this.gl, P = this.progs;
    const q = this.particles.quads;
    q.begin();
    const d = this.camDir;
    const right = M.vnorm(M.vcross(d, M.v3(0, 1, 0)));
    const up = M.vcross(right, d);
    game.particles.emit(q, right, up);
    if (!q.quads) return;
    q.upload();
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    const p = P.particle.use();
    const s = OS.Weather.sky;
    const inDg = !!(game.dungeon && game.dungeon.active);
    p.m4('uViewProj', this.vp);
    p.v3o('uCamPos', game.player.camPos);
    p.f1('uFogDensity', inDg ? game.dungeon.fogDensity : s.fogDensity);
    p.v3o('uFogColor', inDg ? game.dungeon.fogColor : s.fogColor);
    p.f1('uAdditive', 0);
    p.f1('uUnderwater', this.underwater);
    q.draw();
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  },

  /* 動態物件繪製 API（給 game.renderEntities 使用） */
  setObjectState(o) {
    const ob = this.progs.object;
    ob.f1('uSway', o.sway || 0);
    ob.f1('uEmissive', o.emissive || 0);
    ob.v3('uEmissiveColor', o.emissiveColor || [0, 0, 0]);
    ob.f1('uWetness', o.wetness === undefined ? 0.4 : o.wetness);
  },
  drawModel(mesh, model, color, o) {
    const ob = this.progs.object;
    ob.m4('uModel', model);
    ob.v3('uTint', color || [1, 1, 1]);
    this.setObjectState(o || {});
    mesh.draw();
  },
  box(model, color, o) { this.drawModel(this.prims.box, model, color, o); },
  sphere(model, color, o) { this.drawModel(this.prims.sphere, model, color, o); },
  cylinder(model, color, o) { this.drawModel(this.prims.cyl, model, color, o); },
  shadowDraw(mesh, model) { this.progs.shadow.m4('uModel', model); mesh.draw(); },

  postPass(game, dt) {
    const gl = this.gl, P = this.progs;
    const bloomOn = this.q.bloom && this.bloomOK;
    const inDg = !!(game.dungeon && game.dungeon.active);
    // 亮部擷取
    if (bloomOn) {
      this.brightRT.bind();
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      const b = P.bright.use();
      b.tex('uScene', 0, this.sceneRT.color);
      b.f1('uThreshold', 0.85);
      b.f1('uKnee', 0.55);
      gl.bindVertexArray(this.emptyVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (OS.countDraw) OS.countDraw(1);

      const blur = P.blur.use();
      this.blurA.bind();
      blur.tex('uTex', 0, this.brightRT.color);
      blur.v2('uDir', [1.2 / this.brightRT.w, 0]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (OS.countDraw) OS.countDraw(1);
      this.blurB.bind();
      blur.tex('uTex', 0, this.blurA.color);
      blur.v2('uDir', [0, 1.2 / this.blurA.h]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (OS.countDraw) OS.countDraw(1);
      // 額外模糊圈數：省電 2 次、中/高/極致 4 次、電影級/RTX 6 次
      for (let i = 1; i < Math.ceil((this.q.passes || 4) / 2); i++) {
        const k = 1.2 * (i + 1);
        this.blurA.bind();
        blur.tex('uTex', 0, this.blurB.color);
        blur.v2('uDir', [k / this.blurB.w, 0]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (OS.countDraw) OS.countDraw(1);
        this.blurB.bind();
        blur.tex('uTex', 0, this.blurA.color);
        blur.v2('uDir', [0, k / this.blurA.h]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (OS.countDraw) OS.countDraw(1);
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.W, this.H);
    gl.disable(gl.DEPTH_TEST);
    const c = P.composite.use();
    c.tex('uScene', 0, this.sceneRT.color);
    c.tex('uBloom', 1, bloomOn ? this.blurB.color : this.white);
    c.v2('uResolution', [this.W, this.H]);
    c.f1('uTime', OS.Waves.time);
    const uwExposure = this.underwater > 0.5 ? 0.82 : 1.0;
    c.f1('uExposure', this.exposure * (this.exposureMul || 1) * uwExposure);
    // 雨越大光暈越收斂：避免雨中物體仍帶刺眼陽光 bloom；水下也降低光暈避免發白
    const rainBloomDim = Math.max(0.25, 1 - (OS.Weather.cur.rain || 0) * 0.6);
    const uwBloomDim = this.underwater > 0.5 ? 0.45 : 1.0;
    c.f1('uBloomAmount', bloomOn ? this.bloomAmount * rainBloomDim * uwBloomDim : 0);
    // 體積光：副本內沒有太陽，直接關掉
    c.v2('uSunScreen', this.sunScreen);
    c.f1('uSunVis', inDg ? 0 : this.sunVis);
    // 水下關掉太陽體積光，避免與水面光柱疊成一片亮幕
    c.f1('uGodray', (bloomOn && this.underwater < 0.5) ? (this.q.godray === undefined ? 0 : this.q.godray) : 0);
    c.f1('uUnderwater', this.underwater);
    c.f1('uWaterY', 0);
    c.f1('uCamY', game.player.camPos.y);
    const order = ['eco', 'low', 'medium', 'high', 'ultra', 'cinematic', 'rtx'];
    c.f1('uQuality', Math.max(0, order.indexOf(this.quality)) >= 5 ? 1 : 0);
    const cf = this.modFlags || {};
    c.f1('uModBoost', cf.boost || 0);
    c.f1('uModDOF', cf.dof || 0);
    c.f1('uModMB', cf.mb || 0);
    c.f1('uModVol', cf.vol || 0);
    c.f1('uModGrain', cf.grain || 0);
    c.f1('uModCine', cf.cine || 0);
    c.f1('uModAA', cf.aa || 0);
    c.f1('uModRain', cf.rain || 0);
    c.f1('uSanity', game.player.sanity / 100);
    c.f1('uRain', OS.Weather.cur.rain);
    c.v2('uWindDir', [OS.Weather.windDir.x, OS.Weather.windDir.z]);
    c.f1('uFlash', OS.Weather.flash);
    c.f1('uDamage', game.player.hurtFlash);
    c.f1('uVignette', 0.85);
    c.f1('uFade', game.fade);
    c.f1('uDeath', game.player.dead ? Math.min(1, (game.deathTimer || 0) * 0.6) : 0);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (OS.countDraw) OS.countDraw(1);
    gl.enable(gl.DEPTH_TEST);
  }
};
const _id = M4.create();
const _lightView = M4.create(), _lightProj = M4.create();

/* ---------------------------------------------------------------- 粒子 */
OS.Particles = class {
  constructor(gl, max) {
    this.gl = gl;
    this.list = [];
    this.max = Math.min(max || 1400, 2600);
    this.quads = gl ? new G.DynQuads(gl, this.max) : null;
  }
  add(x, y, z, vx, vy, vz, life, size, color, gravity, drag) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, life, max: life, size, color, gravity: gravity === undefined ? -9 : gravity, drag: drag === undefined ? 1.2 : drag });
  }
  splash(x, y, z, n, color, power) {
    power = power || 1;
    const c = color || [0.85, 0.92, 0.98];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = M.rnd(0.4, 2.4) * power;
      this.add(x + M.rnd(-0.3, 0.3), y, z + M.rnd(-0.3, 0.3),
        Math.cos(a) * r, M.rnd(1.2, 4.8) * power, Math.sin(a) * r,
        M.rnd(0.5, 1.3), M.rnd(0.12, 0.34) * power, c, -11, 1.6);
    }
    for (let i = 0; i < n * 0.4; i++) {
      this.add(x + M.rnd(-0.5, 0.5), y + 0.2, z + M.rnd(-0.5, 0.5),
        M.rnd(-0.4, 0.4), M.rnd(0.2, 1.2), M.rnd(-0.4, 0.4),
        M.rnd(1.0, 2.4), M.rnd(0.4, 0.9) * power, [0.95, 0.97, 1.0], -0.3, 0.6);
    }
  }
  spray(x, y, z, dirX, dirZ, power) {
    for (let i = 0; i < 4; i++) {
      this.add(x, y, z, dirX * M.rnd(2, 6) * power + M.rnd(-1, 1), M.rnd(2, 5) * power, dirZ * M.rnd(2, 6) * power + M.rnd(-1, 1),
        M.rnd(0.4, 0.9), M.rnd(0.1, 0.25), [0.9, 0.95, 1.0], -8, 1.4);
    }
  }
  ember(x, y, z, color) {
    this.add(x, y, z, M.rnd(-0.3, 0.3), M.rnd(0.4, 1.2), M.rnd(-0.3, 0.3), M.rnd(1, 2.4), M.rnd(0.05, 0.14), color || [1, 0.6, 0.2], 0.15, 0.4);
  }
  update(dt) {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) { l.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const wy = OS.Waves.height(p.x, p.z);
      if (p.y < wy && p.gravity < 0) { p.y = wy; p.vy *= -0.25; p.vx *= 0.6; p.vz *= 0.6; }
    }
  }
  emit(q, right, up) {
    for (const p of this.list) {
      const t = p.life / p.max;
      const a = Math.min(1, t * 1.6);
      const s = p.size * (0.6 + t * 0.7);
      q.push(p.x, p.y, p.z, s, p.color[0] * a, p.color[1] * a, p.color[2] * a, right, up, p.life * 2.1, 1);
    }
  }
};

})(window.OS);
