/* ============================================================================
   Ocean Survival: Deep Horizon  —  core.js
   零依賴基礎層：數學、WebGL2 封裝、程序化貼圖、幾何批次、輸入、音效、存檔
   ========================================================================== */
'use strict';
window.OS = window.OS || {};
(function (OS) {

/* ---------------------------------------------------------------- logging */
OS.logs = [];
OS.log = function (msg, level) {
  const line = '[' + (level || 'info') + '] ' + msg;
  OS.logs.push(line);
  const el = document.getElementById('bootlog');
  if (el && (level === 'error' || level === 'shader')) el.textContent += '\n' + line;
  if (level === 'error' || level === 'shader') console.error(line); else console.log(line);
};
window.addEventListener('error', (e) => OS.log(e.message + ' @' + e.filename + ':' + e.lineno, 'error'));

/* ------------------------------------------------------------------- math */
const M = OS.M = {};
M.TAU = Math.PI * 2;
M.clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
M.lerp = (a, b, t) => a + (b - a) * t;
M.smoothstep = (e0, e1, x) => { const t = M.clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
M.rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
M.rndi = (a, b) => Math.floor(M.rnd(a, b + 1));
M.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
M.sign = (v) => v < 0 ? -1 : 1;
M.wrapAngle = (a) => { while (a > Math.PI) a -= M.TAU; while (a < -Math.PI) a += M.TAU; return a; };
M.damp = (a, b, lambda, dt) => M.lerp(a, b, 1 - Math.exp(-lambda * dt));

M.dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
M.dist = (ax, az, bx, bz) => Math.sqrt(M.dist2(ax, az, bx, bz));

M.hash = function (x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
M.noise2 = function (x, y) {                       // value noise, un-periodic
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = M.hash(xi, yi), b = M.hash(xi + 1, yi), c = M.hash(xi, yi + 1), d = M.hash(xi + 1, yi + 1);
  return M.lerp(M.lerp(a, b, u), M.lerp(c, d, u), v);
};
M.fbm2 = function (x, y, oct = 4, lac = 2.0, gain = 0.5) {
  let s = 0, a = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) { s += a * M.noise2(x * f, y * f); norm += a; a *= gain; f *= lac; }
  return s / norm;
};
M.periodicNoise = function (x, y, period) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const w = (v2) => ((v2 % period) + period) % period;
  const a = M.hash(w(xi), w(yi)), b = M.hash(w(xi + 1), w(yi));
  const c = M.hash(w(xi), w(yi + 1)), d = M.hash(w(xi + 1), w(yi + 1));
  return M.lerp(M.lerp(a, b, u), M.lerp(c, d, u), v);
};
M.fbmPeriodic = function (x, y, basePeriod, oct) {
  let s = 0, a = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    s += a * M.periodicNoise(x * f, y * f, basePeriod * f);
    norm += a; a *= 0.5; f *= 2;
  }
  return s / norm;
};

/* vec3 (plain objects, 遊戲層用) */
M.v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
M.vadd = (a, b) => M.v3(a.x + b.x, a.y + b.y, a.z + b.z);
M.vsub = (a, b) => M.v3(a.x - b.x, a.y - b.y, a.z - b.z);
M.vmul = (a, s) => M.v3(a.x * s, a.y * s, a.z * s);
M.vlen = (a) => Math.hypot(a.x, a.y, a.z);
M.vnorm = (a) => { const l = M.vlen(a) || 1; return M.v3(a.x / l, a.y / l, a.z / l); };
M.vdot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
M.vcross = (a, b) => M.v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
M.vlerp = (a, b, t) => M.v3(M.lerp(a.x, b.x, t), M.lerp(a.y, b.y, t), M.lerp(a.z, b.z, t));

/* mat4 : column-major，與 WebGL 一致 */
const M4 = OS.M4 = {};
M4.create = () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
M4.identity = (o) => { o.fill(0); o[0] = o[5] = o[10] = o[15] = 1; return o; };
M4.copy = (o, a) => { o.set(a); return o; };
M4.multiply = function (o, a, b) {
  const a00=a[0],a01=a[1],a02=a[2],a03=a[3], a10=a[4],a11=a[5],a12=a[6],a13=a[7];
  const a20=a[8],a21=a[9],a22=a[10],a23=a[11], a30=a[12],a31=a[13],a32=a[14],a33=a[15];
  for (let i = 0; i < 4; i++) {
    const b0=b[i*4], b1=b[i*4+1], b2=b[i*4+2], b3=b[i*4+3];
    o[i*4+0] = b0*a00 + b1*a10 + b2*a20 + b3*a30;
    o[i*4+1] = b0*a01 + b1*a11 + b2*a21 + b3*a31;
    o[i*4+2] = b0*a02 + b1*a12 + b2*a22 + b3*a32;
    o[i*4+3] = b0*a03 + b1*a13 + b2*a23 + b3*a33;
  }
  return o;
};
M4.perspective = function (o, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  o.fill(0);
  o[0] = f / aspect; o[5] = f;
  o[10] = (far + near) * nf; o[11] = -1;
  o[14] = 2 * far * near * nf;
  return o;
};
M4.ortho = function (o, l, r, b, t, n, f) {
  const lr = 1 / (l - r), bt = 1 / (b - t), nf = 1 / (n - f);
  o.fill(0);
  o[0] = -2 * lr; o[5] = -2 * bt; o[10] = 2 * nf; o[15] = 1;
  o[12] = (l + r) * lr; o[13] = (t + b) * bt; o[14] = (f + n) * nf;
  return o;
};
M4.lookAt = function (o, eye, center, up) {
  const z = M.vnorm(M.vsub(eye, center));
  let x = M.vcross(up, z);
  if (M.vlen(x) < 1e-5) x = M.v3(1, 0, 0);
  x = M.vnorm(x);
  const y = M.vcross(z, x);
  o[0]=x.x; o[1]=y.x; o[2]=z.x; o[3]=0;
  o[4]=x.y; o[5]=y.y; o[6]=z.y; o[7]=0;
  o[8]=x.z; o[9]=y.z; o[10]=z.z; o[11]=0;
  o[12]=-M.vdot(x,eye); o[13]=-M.vdot(y,eye); o[14]=-M.vdot(z,eye); o[15]=1;
  return o;
};
M4.invert = function (o, a) {
  const a00=a[0],a01=a[1],a02=a[2],a03=a[3],a10=a[4],a11=a[5],a12=a[6],a13=a[7];
  const a20=a[8],a21=a[9],a22=a[10],a23=a[11],a30=a[12],a31=a[13],a32=a[14],a33=a[15];
  const b00=a00*a11-a01*a10, b01=a00*a12-a02*a10, b02=a00*a13-a03*a10;
  const b03=a01*a12-a02*a11, b04=a01*a13-a03*a11, b05=a02*a13-a03*a12;
  const b06=a20*a31-a21*a30, b07=a20*a32-a22*a30, b08=a20*a33-a23*a30;
  const b09=a21*a32-a22*a31, b10=a21*a33-a23*a31, b11=a22*a33-a23*a32;
  let det = b00*b11 - b01*b10 + b02*b09 + b03*b08 - b04*b07 + b05*b06;
  if (!det) return M4.identity(o);
  det = 1 / det;
  o[0]=(a11*b11-a12*b10+a13*b09)*det; o[1]=(a02*b10-a01*b11-a03*b09)*det;
  o[2]=(a31*b05-a32*b04+a33*b03)*det; o[3]=(a22*b04-a21*b05-a23*b03)*det;
  o[4]=(a12*b08-a10*b11-a13*b07)*det; o[5]=(a00*b11-a02*b08+a03*b07)*det;
  o[6]=(a32*b02-a30*b05-a33*b01)*det; o[7]=(a20*b05-a22*b02+a23*b01)*det;
  o[8]=(a10*b10-a11*b08+a13*b06)*det; o[9]=(a01*b08-a00*b10-a03*b06)*det;
  o[10]=(a30*b04-a31*b02+a33*b00)*det; o[11]=(a21*b02-a20*b04-a23*b00)*det;
  o[12]=(a11*b07-a10*b09-a12*b06)*det; o[13]=(a00*b09-a01*b07+a02*b06)*det;
  o[14]=(a31*b01-a30*b03-a32*b00)*det; o[15]=(a20*b03-a21*b01+a22*b00)*det;
  return o;
};
M4.compose = function (o, t, rot, s) {
  const cx = Math.cos(rot.x), sx = Math.sin(rot.x);
  const cy = Math.cos(rot.y), sy = Math.sin(rot.y);
  const cz = Math.cos(rot.z), sz = Math.sin(rot.z);
  // R = Ry * Rx * Rz
  const m00 = cy*cz + sy*sx*sz, m01 = -cy*sz + sy*sx*cz, m02 = sy*cx;
  const m10 = cx*sz,            m11 = cx*cz,             m12 = -sx;
  const m20 = -sy*cz + cy*sx*sz,m21 = sy*sz + cy*sx*cz,  m22 = cy*cx;
  const sxv = s ? s.x : 1, syv = s ? s.y : 1, szv = s ? s.z : 1;
  o[0]=m00*sxv; o[1]=m10*sxv; o[2]=m20*sxv; o[3]=0;
  o[4]=m01*syv; o[5]=m11*syv; o[6]=m21*syv; o[7]=0;
  o[8]=m02*szv; o[9]=m12*szv; o[10]=m22*szv; o[11]=0;
  o[12]=t.x; o[13]=t.y; o[14]=t.z; o[15]=1;
  return o;
};
M4.transformPoint = function (o, a, p) {
  const x=p.x,y=p.y,z=p.z;
  o.x = a[0]*x + a[4]*y + a[8]*z + a[12];
  o.y = a[1]*x + a[5]*y + a[9]*z + a[13];
  o.z = a[2]*x + a[6]*y + a[10]*z + a[14];
  return o;
};

/* --------------------------------------------------------------- WebGL2 */
const G = OS.G = {};

G.createProgram = function (gl, vsSrc, fsSrc, name) {
  const compile = (type, src, label) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      OS.log('[' + name + '/' + label + '] ' + log, 'shader');
      const numbered = src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n');
      OS.log(numbered, 'shader');
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc, 'vs');
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc, 'fs');
  if (!vs || !fs) { if (vs) gl.deleteShader(vs); if (fs) gl.deleteShader(fs); return null; }
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    OS.log('[' + name + '] link: ' + gl.getProgramInfoLog(p), 'shader');
    gl.deleteProgram(p); gl.deleteShader(vs); gl.deleteShader(fs);
    return null;
  }
  gl.deleteShader(vs); gl.deleteShader(fs);
  const cache = new Map();
  const prog = {
    name, id: p,
    use() { gl.useProgram(p); return prog; },
    u(n) {
      let l = cache.get(n);
      if (l === undefined) { l = gl.getUniformLocation(p, n); cache.set(n, l); }
      return l;
    },
    f1(n, v) { const l = prog.u(n); if (l) gl.uniform1f(l, v); return prog; },
    i1(n, v) { const l = prog.u(n); if (l) gl.uniform1i(l, v | 0); return prog; },
    v2(n, a) { const l = prog.u(n); if (l) gl.uniform2f(l, a[0], a[1]); return prog; },
    v3(n, a) { const l = prog.u(n); if (l) gl.uniform3f(l, a[0], a[1], a[2]); return prog; },
    v4(n, a) { const l = prog.u(n); if (l) gl.uniform4f(l, a[0], a[1], a[2], a[3]); return prog; },
    // 同時接受 {x,y,z} 物件與 [r,g,b] 陣列，避免 uniform 收到 undefined → NaN
    v3o(n, o) {
      const l = prog.u(n);
      if (l) gl.uniform3f(l,
        o.x !== undefined ? o.x : o[0],
        o.y !== undefined ? o.y : o[1],
        o.z !== undefined ? o.z : o[2]);
      return prog;
    },
    v3v(n, a) { const l = prog.u(n); if (l) gl.uniform3fv(l, a); return prog; },
    v4v(n, a) { const l = prog.u(n); if (l) gl.uniform4fv(l, a); return prog; },
    fv(n, a) { const l = prog.u(n); if (l) gl.uniform1fv(l, a); return prog; },
    m4(n, m) { const l = prog.u(n); if (l) gl.uniformMatrix4fv(l, false, m); return prog; },
    tex(n, unit, tex) {
      const l = prog.u(n); if (!l) return prog;
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(l, unit); return prog;
    }
  };
  return prog;
};

G.createTexture = function (gl, w, h, data, opts) {
  opts = opts || {};
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  const ifmt = opts.internalFormat || gl.RGBA8;
  const fmt = opts.format || gl.RGBA;
  const type = opts.type || gl.UNSIGNED_BYTE;
  const align = gl.getParameter(gl.UNPACK_ALIGNMENT);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data || null);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, align);
  const wrap = opts.wrap === undefined ? gl.REPEAT : opts.wrap;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opts.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (opts.mip) gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return t;
};

G.RenderTarget = class {
  constructor(gl, w, h, opts) {
    opts = opts || {};
    this.gl = gl; this.w = w; this.h = h;
    this.fbo = gl.createFramebuffer();
    this.fallback = false;
    const build = (internalFormat, type) => {
      if (this.color) { gl.deleteTexture(this.color); this.color = null; }
      if (this.depth) { gl.deleteRenderbuffer(this.depth); this.depth = null; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      this.color = G.createTexture(gl, w, h, null, {
        internalFormat: internalFormat,
        format: opts.format || gl.RGBA,
        type: type,
        wrap: gl.CLAMP_TO_EDGE
      });
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.color, 0);
      if (opts.depth) {
        this.depth = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
      }
      return gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    };
    let status = build(opts.internalFormat || gl.RGBA8, opts.type || gl.UNSIGNED_BYTE);
    // 浮點／半浮點緩衝在部分 GPU 或驅動上不完整：自動退回 RGBA8，避免整片黑畫面
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      OS.log('FBO incomplete 0x' + status.toString(16) + '，改用 RGBA8 後備緩衝', 'warn');
      this.fallback = true;
      status = build(gl.RGBA8, gl.UNSIGNED_BYTE);
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        OS.log('RGBA8 FBO 仍不完整 0x' + status.toString(16), 'error');
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.depthOnly = false;
  }
  bind() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h); }
  dispose() {
    const gl = this.gl;
    if (this.fbo) { gl.deleteFramebuffer(this.fbo); this.fbo = null; }
    if (this.color) { gl.deleteTexture(this.color); this.color = null; }
    if (this.depth) { gl.deleteRenderbuffer(this.depth); this.depth = null; }
  }
};

G.DepthTarget = class {
  constructor(gl, size) {
    this.gl = gl; this.w = size; this.h = size;
    this.fbo = gl.createFramebuffer();
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    // PCF 在 shader 手動做 3×3，深度貼圖用 NEAREST 才符合規範且跨 driver 一致
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) OS.log('DepthTarget FBO incomplete 0x' + status.toString(16), 'error');
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  bind() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h); }
  dispose() {
    const gl = this.gl;
    if (this.fbo) { gl.deleteFramebuffer(this.fbo); this.fbo = null; }
    if (this.tex) { gl.deleteTexture(this.tex); this.tex = null; }
  }
};

/* Mesh：interleaved 頂點 + index + VAO */
G.Mesh = class {
  constructor(gl, verts, indices, layout, mode) {
    this.gl = gl; this.count = indices ? indices.length : (verts.length / strideOf(layout));
    this.mode = mode || gl.TRIANGLES;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    const stride = strideOf(layout) * 4;
    let off = 0;
    for (const a of layout) {
      gl.enableVertexAttribArray(a.loc);
      gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, stride, off * 4);
      off += a.size;
    }
    this.ibo = null;
    if (indices) {
      this.ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    this.vbo = vbo;
  }
  dispose() {
    const gl = this.gl;
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.ibo) gl.deleteBuffer(this.ibo);
    this.vao = this.vbo = this.ibo = null;
    this.count = 0;
  }
  draw() {
    const gl = this.gl;
    if (!this.vao || !this.count) return;
    gl.bindVertexArray(this.vao);
    if (this.ibo) gl.drawElements(this.mode, this.count, gl.UNSIGNED_INT, 0);
    else gl.drawArrays(this.mode, 0, this.count);
    if (OS.countDraw) OS.countDraw(Math.floor(this.count / 3));
  }
};
// 統一把.draw() 的繪製量回報給 Renderer 統計（工具類模組用）
OS.countDraw = function (tris) {
  const r = OS.Renderer;
  if (r && r.stats) { r.stats.draws++; r.stats.tris += tris || 0; }
};
function strideOf(layout) { let s = 0; for (const a of layout) s += a.size; return s; }

/* 動態 billboard 粒子緩衝（CPU 展開四邊形，indexed 三角形） */
G.DynQuads = class {
  constructor(gl, maxQuads) {
    this.gl = gl; this.max = maxQuads;
    this.data = new Float32Array(maxQuads * 4 * 8);   // pos3 uv2 color3
    const indices = new Uint32Array(maxQuads * 6);
    for (let q = 0; q < maxQuads; q++) {
      const b = q * 4, o = q * 6;
      indices[o] = b; indices[o + 1] = b + 1; indices[o + 2] = b + 2;
      indices[o + 3] = b; indices[o + 4] = b + 2; indices[o + 5] = b + 3;
    }
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    const stride = 8 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 20);
    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.quads = 0;
  }
  begin() { this.quads = 0; }
  push(x, y, z, size, r, g, b, right, up, rot, stretch) {
    if (this.quads >= this.max) return;
    const d = this.data, o = this.quads * 32;
    const cr = Math.cos(rot || 0), sr = Math.sin(rot || 0);
    const sx = size * (stretch || 1), sy = size;
    const corners = [-1, -1, 1, -1, 1, 1, -1, 1];
    for (let i = 0; i < 4; i++) {
      const cx = corners[i * 2], cy = corners[i * 2 + 1];
      const lx = (cx * cr - cy * sr) * sx * 0.5;
      const ly = (cx * sr + cy * cr) * sy * 0.5;
      const b0 = o + i * 8;
      d[b0]     = x + right.x * lx + up.x * ly;
      d[b0 + 1] = y + right.y * lx + up.y * ly;
      d[b0 + 2] = z + right.z * lx + up.z * ly;
      d[b0 + 3] = cx * 0.5 + 0.5;
      d[b0 + 4] = 1 - (cy * 0.5 + 0.5);
      d[b0 + 5] = r; d[b0 + 6] = g; d[b0 + 7] = b;
    }
    this.quads++;
  }
  upload() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.quads * 32);
  }
  draw() {
    if (!this.quads) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.drawElements(gl.TRIANGLES, this.quads * 6, gl.UNSIGNED_INT, 0);
    if (OS.countDraw) OS.countDraw(this.quads * 2);
  }
};

/* ------------------------------------------------------------- 幾何批次 */
function Batch() {
  this.pos = []; this.nrm = []; this.col = []; this.uv = []; this.mat = []; this.idx = [];
  this.vcount = 0;
}
Batch.prototype.vertex = function (x, y, z, nx, ny, nz, r, g, b, u, v, rough, metal) {
  this.pos.push(x, y, z); this.nrm.push(nx, ny, nz);
  this.col.push(r, g, b); this.uv.push(u, v); this.mat.push(rough, metal);
  return this.vcount++;
};
Batch.prototype.quad = function (p, n, c, uv, r, m) {
  // p: 4 points, n: normal, c: color[3], uv: [4][2]
  const i0 = this.vertex(p[0][0], p[0][1], p[0][2], n[0], n[1], n[2], c[0], c[1], c[2], uv ? uv[0][0] : 0, uv ? uv[0][1] : 0, r, m);
  const i1 = this.vertex(p[1][0], p[1][1], p[1][2], n[0], n[1], n[2], c[0], c[1], c[2], uv ? uv[1][0] : 1, uv ? uv[1][1] : 0, r, m);
  const i2 = this.vertex(p[2][0], p[2][1], p[2][2], n[0], n[1], n[2], c[0], c[1], c[2], uv ? uv[2][0] : 1, uv ? uv[2][1] : 1, r, m);
  const i3 = this.vertex(p[3][0], p[3][1], p[3][2], n[0], n[1], n[2], c[0], c[1], c[2], uv ? uv[3][0] : 0, uv ? uv[3][1] : 1, r, m);
  this.idx.push(i0, i1, i2, i0, i2, i3);
};
Batch.prototype.box = function (mat, cx, cy, cz, sx, sy, sz, color, rough, metal) {
  if (rough === undefined) rough = 0.8;
  if (metal === undefined) metal = 0.0;
  const c = color;
  const rot = (x, y, z) => {
    const o = { x: 0, y: 0, z: 0 };
    const tx = mat[0] * x + mat[4] * y + mat[8] * z + mat[12];
    const ty = mat[1] * x + mat[5] * y + mat[9] * z + mat[13];
    const tz = mat[2] * x + mat[6] * y + mat[10] * z + mat[14];
    o.x = tx; o.y = ty; o.z = tz; return o;
  };
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const m3 = (vx, vy, vz) => {
    const x = mat[0] * vx + mat[4] * vy + mat[8] * vz;
    const y = mat[1] * vx + mat[5] * vy + mat[9] * vz;
    const z = mat[2] * vx + mat[6] * vy + mat[10] * vz;
    const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l];
  };
  const F = [
    // +X
    [m3(1,0,0), [rot(hx,-hy,-hz), rot(hx,-hy,hz), rot(hx,hy,hz), rot(hx,hy,-hz)]],
    // -X
    [m3(-1,0,0), [rot(-hx,-hy,hz), rot(-hx,-hy,-hz), rot(-hx,hy,-hz), rot(-hx,hy,hz)]],
    // +Y
    [m3(0,1,0), [rot(-hx,hy,hz), rot(hx,hy,hz), rot(hx,hy,-hz), rot(-hx,hy,-hz)]],
    // -Y
    [m3(0,-1,0), [rot(-hx,-hy,-hz), rot(hx,-hy,-hz), rot(hx,-hy,hz), rot(-hx,-hy,hz)]],
    // +Z
    [m3(0,0,1), [rot(-hx,-hy,hz), rot(hx,-hy,hz), rot(hx,hy,hz), rot(-hx,hy,hz)]],
    // -Z
    [m3(0,0,-1), [rot(hx,-hy,-hz), rot(-hx,-hy,-hz), rot(-hx,hy,-hz), rot(hx,hy,-hz)]]
  ];
  const uvs = [[0,0],[1,0],[1,1],[0,1]];
  const dims = [[sz,sy],[sz,sy],[sx,sz],[sx,sz],[sx,sy],[sx,sy]];
  for (let f = 0; f < 6; f++) {
    const uv = uvs.map((q, i) => [q[0] * dims[f][0] * 0.7, q[1] * dims[f][1] * 0.7]);
    this.quad(F[f][1].map(p => [p.x, p.y, p.z]), F[f][0], c, uv, rough, metal);
  }
  return this;
};
Batch.prototype.cylinder = function (mat, cx, cy, cz, radius, height, seg, color, rough, metal) {
  const rot = (x, y, z) => ({
    x: mat[0] * x + mat[4] * y + mat[8] * z + mat[12],
    y: mat[1] * x + mat[5] * y + mat[9] * z + mat[13],
    z: mat[2] * x + mat[6] * y + mat[10] * z + mat[14]
  });
  const nrm = (x, y, z) => {
    const nx = mat[0] * x + mat[4] * y + mat[8] * z;
    const ny = mat[1] * x + mat[5] * y + mat[9] * z;
    const nz = mat[2] * x + mat[6] * y + mat[10] * z;
    const l = Math.hypot(nx, ny, nz) || 1; return [nx / l, ny / l, nz / l];
  };
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * M.TAU, a1 = (i + 1) / seg * M.TAU;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const p0b = rot(cx + c0 * radius, cy - height / 2, cz + s0 * radius);
    const p1b = rot(cx + c1 * radius, cy - height / 2, cz + s1 * radius);
    const p0t = rot(cx + c0 * radius, cy + height / 2, cz + s0 * radius);
    const p1t = rot(cx + c1 * radius, cy + height / 2, cz + s1 * radius);
    const n0 = nrm(c0, 0, s0), n1 = nrm(c1, 0, s1);
    const i0 = this.vertex(p0b.x, p0b.y, p0b.z, n0[0], n0[1], n0[2], color[0], color[1], color[2], 0, 0, rough, metal);
    const i1 = this.vertex(p1b.x, p1b.y, p1b.z, n1[0], n1[1], n1[2], color[0], color[1], color[2], 1, 0, rough, metal);
    const i2 = this.vertex(p1t.x, p1t.y, p1t.z, n1[0], n1[1], n1[2], color[0], color[1], color[2], 1, 1, rough, metal);
    const i3 = this.vertex(p0t.x, p0t.y, p0t.z, n0[0], n0[1], n0[2], color[0], color[1], color[2], 0, 1, rough, metal);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }
  return this;
};
Batch.prototype.build = function (gl) {
  const n = this.vcount;
  const verts = new Float32Array(n * 13);
  for (let i = 0; i < n; i++) {
    const o = i * 13;
    verts[o] = this.pos[i*3]; verts[o+1] = this.pos[i*3+1]; verts[o+2] = this.pos[i*3+2];
    verts[o+3] = this.nrm[i*3]; verts[o+4] = this.nrm[i*3+1]; verts[o+5] = this.nrm[i*3+2];
    verts[o+6] = this.col[i*3]; verts[o+7] = this.col[i*3+1]; verts[o+8] = this.col[i*3+2];
    verts[o+9] = this.uv[i*2]; verts[o+10] = this.uv[i*2+1];
    verts[o+11] = this.mat[i*2]; verts[o+12] = this.mat[i*2+1];
  }
  const indices = new Uint32Array(this.idx);
  const layout = [
    { name: 'aPos', size: 3, loc: 0 }, { name: 'aNrm', size: 3, loc: 1 },
    { name: 'aCol', size: 3, loc: 2 }, { name: 'aUV', size: 2, loc: 3 },
    { name: 'aMat', size: 2, loc: 4 }
  ];
  return new G.Mesh(gl, verts, indices, layout);
};
Batch.prototype.sphere = function (mat, radius, segU, segV, color, rough, metal) {
  const grid = [];
  for (let v = 0; v <= segV; v++) {
    const row = [];
    const phi = v / segV * Math.PI;
    for (let u = 0; u <= segU; u++) {
      const th = u / segU * M.TAU;
      const x = Math.sin(phi) * Math.cos(th);
      const y = Math.cos(phi);
      const z = Math.sin(phi) * Math.sin(th);
      const nx = mat[0] * x + mat[4] * y + mat[8] * z;
      const ny = mat[1] * x + mat[5] * y + mat[9] * z;
      const nz = mat[2] * x + mat[6] * y + mat[10] * z;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const px = mat[0] * x * radius + mat[4] * y * radius + mat[8] * z * radius + mat[12];
      const py = mat[1] * x * radius + mat[5] * y * radius + mat[9] * z * radius + mat[13];
      const pz = mat[2] * x * radius + mat[6] * y * radius + mat[10] * z * radius + mat[14];
      row.push({
        p: [px, py, pz], n: [nx / nl, ny / nl, nz / nl],
        uv: [u / segU, v / segV]
      });
    }
    grid.push(row);
  }
  for (let v = 0; v < segV; v++) {
    for (let u = 0; u < segU; u++) {
      const a = grid[v][u], b = grid[v][u + 1], c = grid[v + 1][u + 1], d = grid[v + 1][u];
      const push = (q) => this.vertex(q.p[0], q.p[1], q.p[2], q.n[0], q.n[1], q.n[2], color[0], color[1], color[2], q.uv[0], q.uv[1], rough, metal);
      const ia = push(a), ib = push(b), ic = push(c), id = push(d);
      this.idx.push(ia, ib, ic, ia, ic, id);
    }
  }
  return this;
};
OS.Batch = Batch;

/* ------------------------------------------------------- 程序化雜訊貼圖 */
OS.makeNoiseTextures = function (gl) {
  const S = 256;
  const noise = new Uint8Array(S * S * 4);
  const nrm = new Uint8Array(S * S * 4);
  const height = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const h = M.fbmPeriodic(u * 8, v * 8, 8, 5);
      height[y * S + x] = h;
      const i = (y * S + x) * 4;
      noise[i] = Math.floor(M.clamp(M.fbmPeriodic(u * 16 + 3.3, v * 16 + 7.1, 16, 4), 0, 1) * 255);
      noise[i+1] = Math.floor(M.clamp(M.fbmPeriodic(u * 32 + 1.7, v * 32 + 2.9, 32, 3), 0, 1) * 255);
      noise[i+2] = Math.floor(M.hash(x, y) * 255);
      noise[i+3] = Math.floor(M.clamp(h, 0, 1) * 255);
    }
  }
  const strength = 6.0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const xm = (x - 1 + S) % S, xp = (x + 1) % S, ym = (y - 1 + S) % S, yp = (y + 1) % S;
      const dx = (height[y * S + xp] - height[y * S + xm]) * strength;
      const dy = (height[yp * S + x] - height[ym * S + x]) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * S + x) * 4;
      nrm[i] = Math.floor((nx * 0.5 + 0.5) * 255);
      nrm[i+1] = Math.floor((ny * 0.5 + 0.5) * 255);
      nrm[i+2] = Math.floor((nz * 0.5 + 0.5) * 255);
      nrm[i+3] = Math.floor(M.clamp(height[y * S + x] * 0.5 + 0.5, 0, 1) * 255);
    }
  }
  return {
    noise: G.createTexture(gl, S, S, noise, { mip: true }),
    normal: G.createTexture(gl, S, S, nrm, { mip: true })
  };
};

OS.makeWhiteTexture = function (gl) {
  return G.createTexture(gl, 1, 1, new Uint8Array([255, 255, 255, 255]));
};

/* ---------------------------------------------------------------- Input */
OS.Input = {
  keys: Object.create(null),
  pressed: Object.create(null),
  mouse: { dx: 0, dy: 0, left: false, right: false, leftPressed: false, rightPressed: false, wheel: 0 },
  locked: false,
  touch: { enabled: false, lookId: null, stickId: null, lastX: 0, lastY: 0, sens: 1 },
  touchKeys: Object.create(null),
  actions: Object.create(null),
  init(canvas) {
    const I = this;
    const editable = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    // iOS Safari：加入主畫面後仍禁止雙指縮放／雙擊放大，避免和操作手勢衝突
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
    window.addEventListener('keydown', (e) => {
      if (editable(e.target)) return; // 在搜尋框／表單打字時不觸發遊戲熱鍵
      if (!I.keys[e.code]) I.pressed[e.code] = true;
      I.keys[e.code] = true;
      const block = ['Space','Tab','KeyB','KeyQ','KeyT','KeyU','KeyJ','KeyK','KeyO','KeyE','KeyF','KeyR','KeyX','KeyV','KeyH','KeyC','KeyG'];
      if (block.includes(e.code) || /^Digit[1-9]$/.test(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { I.keys[e.code] = false; });
    window.addEventListener('blur', () => {
      I.keys = Object.create(null);
      I.touchKeys = Object.create(null);
      I.actions = Object.create(null);
      I.endFrame();
      I.mouse.left = I.mouse.right = false;
      I.touch.lookId = I.touch.stickId = null;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { I.mouse.left = true; I.mouse.leftPressed = true; }
      if (e.button === 2) { I.mouse.right = true; I.mouse.rightPressed = true; }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) I.mouse.left = false;
      if (e.button === 2) I.mouse.right = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (I.locked) { I.mouse.dx += e.movementX || 0; I.mouse.dy += e.movementY || 0; }
    });
    window.addEventListener('wheel', (e) => { I.mouse.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => {
      I.locked = document.pointerLockElement === canvas;
      if (!I.locked) OS.game && OS.game.onPointerUnlock && OS.game.onPointerUnlock();
    });
    I.initTouch();
  },
  initTouch() {
    const I = this;
    const root = document.getElementById('touchUI');
    if (!root) return;
    const params = new URLSearchParams(location.search);
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const hasTouch = params.has('touch') || (!params.has('notouch') && (coarse || (navigator.maxTouchPoints || 0) > 1));
    if (!hasTouch) return;
    I.touch.enabled = true;

    const stick = document.getElementById('stick');
    const knob = document.getElementById('stickKnob');
    const setStick = (x, y) => {
      // 半徑跟著玩家自訂的搖桿大小走，不能寫死 46
      const r = (stick ? stick.getBoundingClientRect().width : 112) * 46 / 112 || 46;
      const len = Math.hypot(x, y);
      if (len > r) { x = x / len * r; y = y / len * r; }
      if (knob) knob.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
      const nx = M.clamp(x / r, -1, 1), ny = M.clamp(y / r, -1, 1);
      const set = (code, on) => { if (on) I.touchKeys[code] = true; else delete I.touchKeys[code]; };
      set('KeyW', ny < -0.24); set('KeyS', ny > 0.24);
      set('KeyA', nx < -0.24); set('KeyD', nx > 0.24);
    };
    if (stick) {
      stick.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        I.touch.stickId = e.pointerId;
        if (stick.setPointerCapture) stick.setPointerCapture(e.pointerId);
        const r = stick.getBoundingClientRect();
        setStick(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      });
      stick.addEventListener('pointermove', (e) => {
        if (I.touch.stickId !== e.pointerId) return;
        e.preventDefault();
        const r = stick.getBoundingClientRect();
        setStick(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      });
      const release = (e) => {
        if (I.touch.stickId !== e.pointerId) return;
        I.touch.stickId = null;
        setStick(0, 0);
      };
      stick.addEventListener('pointerup', release);
      stick.addEventListener('pointercancel', release);
    }

    const look = document.getElementById('touchLook');
    if (look) {
      look.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const prevPE = look.style.pointerEvents;
        look.style.pointerEvents = 'none';
        const under = document.elementFromPoint(e.clientX, e.clientY);
        look.style.pointerEvents = prevPE;
        const hotbarSlot = under && under.closest ? under.closest('#hotbar .slot') : null;
        if (hotbarSlot) {
          e.preventDefault();
          hotbarSlot.dispatchEvent(new PointerEvent('pointerdown', {
            bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: e.pointerType,
            button: e.button, clientX: e.clientX, clientY: e.clientY, pressure: e.pressure
          }));
          return;
        }
        I.touch.lookId = e.pointerId;
        I.touch.lastX = e.clientX; I.touch.lastY = e.clientY;
        if (look.setPointerCapture) look.setPointerCapture(e.pointerId);
      });
      look.addEventListener('pointermove', (e) => {
        if (I.touch.lookId !== e.pointerId) return;
        const k = 1.5 * (I.touch.sens || 1);
        I.mouse.dx += (e.clientX - I.touch.lastX) * k;
        I.mouse.dy += (e.clientY - I.touch.lastY) * k;
        I.touch.lastX = e.clientX; I.touch.lastY = e.clientY;
      });
      const endLook = (e) => { if (I.touch.lookId === e.pointerId) I.touch.lookId = null; };
      look.addEventListener('pointerup', endLook);
      look.addEventListener('pointercancel', endLook);
    }

    root.querySelectorAll('[data-act]').forEach((b) => {
      const act = b.dataset.act;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (b.setPointerCapture) b.setPointerCapture(e.pointerId);
        b.classList.add('down');
        if (act === 'attack') { I.mouse.left = true; I.mouse.leftPressed = true; }
        else if (act === 'hook') { I.mouse.right = true; I.mouse.rightPressed = true; }
        else if (act === 'jump') { I.touchKeys.Space = true; I.pressed.Space = true; }
        else if (act === 'dive') { I.touchKeys.KeyC = true; I.pressed.KeyC = true; }
        else if (act === 'sprint') { I.touchKeys.ShiftLeft = true; I.touchKeys.ShiftRight = true; }
        else if (act === 'interact' || act === 'use' || act === 'talk' ||
                 act === 'collect' || act === 'rotate' || act === 'cycle' ||
                 act === 'flashlight' || act === 'prevSlot' || act === 'nextSlot' ||
                 act === 'cancelBuild' || act === 'repair') I.actions[act] = true;
      });
      const up = (e) => {
        b.classList.remove('down');
        if (act === 'attack') I.mouse.left = false;
        else if (act === 'hook') I.mouse.right = false;
        else if (act === 'jump') delete I.touchKeys.Space;
        else if (act === 'dive') delete I.touchKeys.KeyC;
        else if (act === 'sprint') { delete I.touchKeys.ShiftLeft; delete I.touchKeys.ShiftRight; }
        void e;
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
    });
  },
  lock(canvas) { if (canvas.requestPointerLock) canvas.requestPointerLock(); },
  unlock() { if (document.exitPointerLock) document.exitPointerLock(); },
  down(code) { return !!this.keys[code] || !!this.touchKeys[code]; },
  hit(code) { return !!this.pressed[code]; },
  action(name) { const v = !!this.actions[name]; this.actions[name] = false; return v; },
  endFrame() {
    this.pressed = Object.create(null);
    this.actions = Object.create(null);
    this.mouse.dx = this.mouse.dy = 0;
    this.mouse.leftPressed = false;
    this.mouse.rightPressed = false;
    this.mouse.wheel = 0;
  }
};

/* ---------------------------------------------------------------- Audio */
OS.Audio = {
  enabled: true, ctx: null, master: null, oceanGain: null, windFilter: null, windGain: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    const master = this.master = ctx.createGain();
    master.gain.value = this.enabled ? 0.75 : 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 4;
    const muffle = this.underwaterFilter = ctx.createBiquadFilter();
    muffle.type = 'lowpass'; muffle.frequency.value = 18000; muffle.Q.value = 0.7;
    master.connect(comp); comp.connect(muffle); muffle.connect(ctx.destination);

    // 共用噪音緩衝（粉紅噪音）
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.0555;
      b1 = 0.985 * b1 + w * 0.0750;
      b2 = 0.950 * b2 + w * 0.1538;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.5;
    }
    this.noiseBuf = buf;

    // 海浪層
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.7;
    const og = this.oceanGain = ctx.createGain(); og.gain.value = 0.25;
    src.connect(lp); lp.connect(og); og.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.09;
    lfo.connect(lfoGain); lfoGain.connect(og.gain);
    src.start(); lfo.start();

    // 風層
    const src2 = ctx.createBufferSource(); src2.buffer = buf; src2.loop = true;
    const bp = this.windFilter = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    const wg = this.windGain = ctx.createGain(); wg.gain.value = 0.06;
    src2.connect(bp); bp.connect(wg); wg.connect(master);
    src2.start();
    // 水下環境層：低頻隆隆與氣泡感
    const src3 = ctx.createBufferSource(); src3.buffer = buf; src3.loop = true;
    const uwLp = this.uwFilter = ctx.createBiquadFilter(); uwLp.type = 'lowpass'; uwLp.frequency.value = 380; uwLp.Q.value = 0.9;
    const uwG = this.uwGain = ctx.createGain(); uwG.gain.value = 0.0;
    src3.connect(uwLp); uwLp.connect(uwG); uwG.connect(master);
    src3.start();
    this.disabledCleanup = true;
  },
  setEnv(wind, storm, underwater, night, depth) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const uw = underwater ? 1 : 0;
    const dep = Math.max(0, Number(depth) || 0);
    const depK = Math.min(1, dep / 45);
    if (this.oceanGain) this.oceanGain.gain.setTargetAtTime(uw ? 0.06 : 0.18 + wind * 0.25, t, 0.6);
    if (this.windGain) this.windGain.gain.setTargetAtTime(uw ? 0.004 : 0.015 + wind * 0.3 + storm * 0.15, t, 0.8);
    if (this.windFilter) this.windFilter.frequency.setTargetAtTime(uw ? 180 : 450 + wind * 900 + night * 100, t, 1.2);
    if (this.underwaterFilter) this.underwaterFilter.frequency.setTargetAtTime(uw ? (850 - depK * 350) : 18000, t, uw ? 0.35 : 0.5);
    if (this.uwGain) this.uwGain.gain.setTargetAtTime(uw ? (0.035 + depK * 0.025) : 0.0, t, 0.8);
    if (this.uwFilter) this.uwFilter.frequency.setTargetAtTime(uw ? (320 - depK * 120) : 180, t, 1.0);
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? (uw ? (0.56 - depK * 0.08) : 0.75) : 0, t, 0.4);
  },
  _burst(dur, type, freq, gain, decay) {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = M.rnd(0.8, 1.2);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.25), t + dur);
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.05);
    void decay;
  },
  splash(size) { this._burst(0.35 + size * 0.5, 'lowpass', 1600 + size * 800, 0.18 + size * 0.2); },
  thud() { this._burst(0.2, 'lowpass', 260, 0.3); },
  bite() { this._burst(0.25, 'bandpass', 900, 0.32); },
  creak() { this._burst(0.9, 'bandpass', 320, 0.09); },
  thunder() {
    this._burst(1.8, 'lowpass', 180, 0.5);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(55, t); o.frequency.exponentialRampToValueAtTime(28, t + 1.6);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 1.9);
  },
  pickup() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [520, 780].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.12, t + i * 0.06 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.06 + 0.28);
      o.connect(g); g.connect(this.master); o.start(t + i * 0.06); o.stop(t + i * 0.06 + 0.3);
    });
  },
  ui() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1100;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.07);
  },
  ping() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(1320, t + 0.08);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.6);
  },
  whisper() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 8;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.5); g.gain.linearRampToValueAtTime(0.0001, t + 2.2);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 2.4);
  },
  heartbeat() {
    if (!this.ctx || !this.enabled) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [0, 0.22].forEach((dt, i) => {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(62, t + dt); o.frequency.exponentialRampToValueAtTime(38, t + dt + 0.18);
      const g = ctx.createGain(); g.gain.setValueAtTime(i ? 0.16 : 0.24, t + dt);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.25);
      o.connect(g); g.connect(this.master); o.start(t + dt); o.stop(t + dt + 0.3);
    });
  },
  setEnabled(v) {
    this.enabled = v;
    if (this.master) this.master.gain.value = v ? 0.75 : 0;
  }
};

/* ----------------------------------------------------------------- Save */
OS.VERSION = '5.0';

const SAVE_KEY = 'ocean_survival_deep_horizon_v1';
const WORLD_KEY = 'os_worlds_v1';
const WORLD_COUNT = 8;
const WORLD_NAMES = ['新手港', '珊瑚群島', '沉船海域', '風暴之眼', '深淵裂谷', '晨霧群島', '失落燈塔', '地平線盡頭'];
const WORLD_TYPES = [
  { id: 'standard', name: '標準海洋', desc: '原有島嶼與地標，適合探險與建造。' },
  { id: 'archipelago', name: '群島', desc: '更多小島，適合跳島探索。' },
  { id: 'flat', name: '平坦海洋', desc: '低平地形，適合大規模海上建築。' },
  { id: 'amplified', name: '放大地形', desc: '更高山勢與更寬島嶼，適合挑戰。' },
  { id: 'land', name: '陸地世界', desc: '出生點前方就是大片大陸，可蓋房屋、填海並開車探索。' }
];

OS.Save = {
  KEY: SAVE_KEY,
  PREF_KEY: 'ocean_survival_deep_horizon_v1_prefs',
  WORLD_KEY,
  WORLD_COUNT,
  WORLD_NAMES,
  WORLD_TYPES,
  slot: 0,
  _registry: null,

  canProgress() {
    return !(OS.Auth && OS.Auth.canSave && !OS.Auth.canSave());
  },

  /* 第 0 格沿用原本的 key，確保舊存檔直接變成世界 1 */
  keyFor(i) {
    const n = Math.max(0, Math.min(WORLD_COUNT - 1, (i | 0)));
    return n === 0 ? this.KEY : this.KEY + '_w' + (n + 1);
  },

  _loadRegistry() {
    if (this._registry) return this._registry;
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(WORLD_KEY) || 'null'); } catch (e) {}
    const slots = [];
    for (let i = 0; i < WORLD_COUNT; i++) {
      const s = (raw && raw.slots && raw.slots[i]) || {};
      slots.push({
        name: s.name || WORLD_NAMES[i],
        seed: Number.isFinite(s.seed) ? (s.seed | 0) : 0,
        type: this.worldType(s.type),
        cheat: !!s.cheat,
        created: s.created || 0,
        updated: s.updated || 0
      });
    }
    const cur = raw && Number.isFinite(raw.current) ? (raw.current | 0) : 0;
    this.slot = Math.max(0, Math.min(WORLD_COUNT - 1, cur));
    this._registry = { current: this.slot, slots };
    return this._registry;
  },

  _saveRegistry() {
    try { localStorage.setItem(WORLD_KEY, JSON.stringify(this._registry)); return true; }
    catch (e) { return false; }
  },

  /* 取得 8 個世界的完整資訊（給「進度」面板用） */
  registry() {
    const r = this._loadRegistry();
    r.slots.forEach((s, i) => {
      s.hasSave = this.exists(i);
      s.index = i;
    });
    return r;
  },

  currentSlot() { this._loadRegistry(); return this.slot; },
  setSlot(i) {
    this._loadRegistry();
    this.slot = Math.max(0, Math.min(WORLD_COUNT - 1, (i | 0)));
    this._registry.current = this.slot;
    this._saveRegistry();
    // 模組與外掛設定跟著世界走，切換世界後立刻換成該世界的設定
    if (OS.Mods && typeof OS.Mods.loadForSlot === 'function') OS.Mods.loadForSlot(this.slot);
    return this.slot;
  },

  randomSeed() { return (Math.random() * 0x7fffffff) | 0; },
  worldType(id) { return WORLD_TYPES.some(t => t.id === id) ? id : 'standard'; },
  worldTypeName(id) {
    const t = WORLD_TYPES.find(x => x.id === this.worldType(id));
    return t ? t.name : '標準海洋';
  },
  rename(i, name) {
    const r = this._loadRegistry();
    r.slots[i].name = String(name || '').slice(0, 20) || WORLD_NAMES[i];
    this._saveRegistry();
  },
  setSeed(i, seed) {
    const r = this._loadRegistry();
    r.slots[i].seed = (seed | 0);
    this._saveRegistry();
  },
  setWorldType(i, type) {
    const r = this._loadRegistry();
    r.slots[i].type = this.worldType(type);
    this._saveRegistry();
  },
  markCheat(i, on) {
    const r = this._loadRegistry();
    r.slots[i].cheat = !!on;
    this._saveRegistry();
  },
  /* 標記為使用者親自建立的世界：世界選單只顯示有此標記或已有存檔的欄位 */
  markCreated(i) {
    const r = this._loadRegistry();
    r.slots[i].created = Date.now();
    r.slots[i].updated = Date.now();
    this._saveRegistry();
  },
  duplicate(from, to) {
    const s = this.read(from);
    if (!s) return false;
    try {
      localStorage.setItem(this.keyFor(to), JSON.stringify(s));
      const r = this._loadRegistry();
      r.slots[to].seed = r.slots[from].seed;
      r.slots[to].type = r.slots[from].type;
      r.slots[to].cheat = r.slots[from].cheat;
      r.slots[to].updated = Date.now();
      this._saveRegistry();
      return true;
    } catch (e) { return false; }
  },

  write(data, slot) {
    if (!this.canProgress()) return false;
    const i = (slot == null ? this.slot : (slot | 0));
    try {
      localStorage.setItem(this.keyFor(i), JSON.stringify(data));
      const r = this._loadRegistry();
      r.slots[i].updated = Date.now();
      if (data && data.world && Number.isFinite(data.world.seed)) r.slots[i].seed = data.world.seed | 0;
      if (data && data.world && data.world.type) r.slots[i].type = this.worldType(data.world.type);
      if (data && data.cheat != null) r.slots[i].cheat = !!data.cheat;
      this._saveRegistry();
      return true;
    } catch (e) { OS.log('save failed: ' + e.message, 'error'); return false; }
  },
  read(slot) {
    if (!this.canProgress()) return null;
    const i = (slot == null ? this.slot : (slot | 0));
    try { const s = localStorage.getItem(this.keyFor(i)); return s ? JSON.parse(s) : null; }
    catch (e) { return null; }
  },
  exists(slot) {
    if (!this.canProgress()) return false;
    try { return !!localStorage.getItem(this.keyFor(slot == null ? this.slot : (slot | 0))); }
    catch (e) { return false; }
  },
  clear(slot) {
    const i = (slot == null ? this.slot : (slot | 0));
    try {
      localStorage.removeItem(this.keyFor(i));
      const r = this._loadRegistry();
      r.slots[i] = { name: WORLD_NAMES[i], seed: 0, type: 'standard', cheat: false, created: 0, updated: 0 };
      this._saveRegistry();
      return true;
    } catch (e) { return false; }
  },

  validate(data) {
    // time=0 是正常開局時間，不能用真值判斷，否則新世界無法產生進度代碼
    return !!(data && data.v >= 2 && data.player && data.raft && Number.isFinite(data.time));
  },

  /* 複製用：把指定世界打包成一串長代碼 */
  async exportCode(slot, cheat) {
    const data = this.read(slot);
    if (!this.validate(data)) return null;
    if (!OS.SaveCode) return null;
    return OS.SaveCode.encode(data, !!cheat);
  },

  /* 貼上用：解碼後直接覆蓋指定世界。作弊代碼會永久標記該世界。 */
  async importCode(code, slot) {
    if (!OS.SaveCode) return { ok: false, error: '進度代碼模組尚未載入' };
    if (!this.canProgress()) return { ok: false, error: '瀏覽器不允許儲存' };
    const r = await OS.SaveCode.decode(code);
    if (!r.ok) return r;
    if (!this.validate(r.save)) return { ok: false, error: '進度內容缺少必要的遊戲資料' };
    const i = (slot == null ? this.slot : (slot | 0));
    try {
      if (r.cheat) {
        r.save.cheat = true;
        this.markCheat(i, true);
      }
      localStorage.setItem(this.keyFor(i), JSON.stringify(r.save));
      const reg = this._loadRegistry();
      reg.slots[i].updated = Date.now();
      if (r.save.world && Number.isFinite(r.save.world.seed)) reg.slots[i].seed = r.save.world.seed | 0;
      if (r.save.world && r.save.world.type) reg.slots[i].type = this.worldType(r.save.world.type);
      this._saveRegistry();
      return { ok: true, save: r.save, cheat: r.cheat, slot: i };
    } catch (e) {
      return { ok: false, error: '寫入失敗：' + e.message };
    }
  },

  /* 顯示／手機操作偏好獨立存放，調整設定不會覆蓋遊戲進度 */
  readPrefs() {
    try { const s = localStorage.getItem(this.PREF_KEY); return s ? JSON.parse(s) : null; }
    catch (e) { return null; }
  },
  writePrefs(data) {
    try { localStorage.setItem(this.PREF_KEY, JSON.stringify(data)); return true; }
    catch (e) { return false; }
  }
};

})(window.OS);
