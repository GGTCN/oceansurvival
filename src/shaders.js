/* ============================================================================
   Ocean Survival: Deep Horizon  —  shaders.js
   全部 GLSL ES 3.00：大氣天空 / Gerstner+細節法線海洋 / PBR / 陰影 / 粒子 / 後處理
   ========================================================================== */
'use strict';
(function (OS) {
const SH = OS.SH = {};

const HEAD = `#version 300 es
precision highp float;
precision highp int;
`;

/* ------------------------------------------------------------- 共用天空 */
SH.SKY_COMMON = `
uniform vec3  uSunDir;
uniform vec3  uSunColor;
uniform vec3  uZenith;
uniform vec3  uHorizon;
uniform vec3  uGround;
uniform vec3  uMoonDir;
uniform float uTime;
uniform float uCloudCover;
uniform float uRain;
uniform float uStorm;
uniform float uQuality;   // 1 = 電影級／RTX 高階畫質
uniform float uNight;
uniform float uFlash;
uniform float uReflectMode;
uniform vec2  uWindDir;
uniform float uWindSpeed;
uniform vec3  uPointPos[6];
uniform vec3  uPointColor[6];
uniform int   uPointCount;
// 內建模組開關（由 mods.js 控制，0/1）
uniform float uModMat;     // 光追材質包
uniform float uModLight;   // 真實光影
uniform float uModRain;    // 真實雨水
uniform float uModWet;     // 濕滑反射
uniform float uModBoost;   // 光影增強
uniform float uModDetail;  // 高清材質
uniform float uModAO;      // 環境光遮蔽
uniform float uModWood;    // 強化木紋
uniform float uModRust;    // 鏽蝕金屬
uniform float uModFabric;  // 帆布纖維
uniform float uModStone;   // 岩石裂紋
uniform float uModTile;    // 無縫平鋪

// 暴雨時太陽被雲層完全遮蔽：0=晴天，1=傾盆大雨
float sunOcclusion(){ return clamp(1.0 - uRain*0.92 - uStorm*0.12, 0.0, 1.0); }
float h11(float p){ p=fract(p*0.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  vec2 u=f*f*(3.0-2.0*f);
  float a=h12(i), b=h12(i+vec2(1,0)), c=h12(i+vec2(0,1)), d=h12(i+vec2(1,1));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
}
float fbm(vec2 p, int oct){
  float s=0.0, a=0.5;
  mat2 r=mat2(0.80,0.60,-0.60,0.80);
  for(int i=0;i<6;i++){
    if(i>=oct) break;
    s += a*vnoise(p);
    p = r*p*2.03 + 11.7;
    a *= 0.5;
  }
  return s;
}
vec3 atmosphere(vec3 dir){
  float h = clamp(dir.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.42));
  float sd = max(dot(dir, uSunDir), 0.0);
  col += uSunColor * (pow(sd, 5.0)*0.16 + pow(sd, 48.0)*0.30) * (1.0 - h*0.55) * sunOcclusion();
  // 高階畫質：低角度更強的瑞利散射與地平線薄霧
  if (uQuality > 0.5){
    float horizonHaze = pow(1.0 - h, 3.5) * smoothstep(-0.05, 0.35, uSunDir.y);
    col += mix(uHorizon, uSunColor * 0.45, 0.35) * horizonHaze * 0.16 * sunOcclusion();
  }
  col = mix(col, uGround, 1.0 - smoothstep(-0.22, 0.01, dir.y));
  return col;
}
vec3 starField(vec3 dir){
  if (dir.y < 0.02) return vec3(0.0);
  vec2 uv = dir.xz / (dir.y + 0.30) * 22.0;
  vec2 g = floor(uv), f = fract(uv) - 0.5;
  float hh = h12(g);
  float core = pow(max(0.0, 1.0 - length(f)*2.4), 9.0);
  float s = step(0.982, hh) * core;
  float tw = 0.65 + 0.35 * sin(uTime*2.1 + hh*97.0);
  vec3 tint = mix(vec3(0.75,0.85,1.0), vec3(1.0,0.85,0.65), h12(g+3.1));
  return tint * s * tw * 3.2;
}
vec4 cloudLayer(vec3 dir, int oct){
  if (dir.y <= 0.02) return vec4(0.0);
  float t = 1.0 / dir.y;
  vec2 w = normalize(uWindDir + vec2(0.0001, 0.00007));
  // 兩層不同高度／速度的雲：視差讓雲有體積感，而不是整片貼圖平移
  vec2 pA = dir.xz * t * 0.55 + w * uTime * (0.0105 + uWindSpeed * 0.0135);
  vec2 pB = dir.xz * t * 0.29 - w * uTime * (0.0050 + uWindSpeed * 0.0075) + vec2(13.7, -7.2);
  float nA = fbm(pA * 1.15, oct);
  float nB = fbm(pB * 0.80, max(2, oct - 2));
  float n = nA * 0.72 + nB * 0.28;
  float cov = smoothstep(0.60 - uCloudCover*0.42, 0.92 - uCloudCover*0.26, n);
  float detail = smoothstep(0.32, 0.86, nB);
  float fade = smoothstep(0.0, 0.30, dir.y);
  return vec4(cov*fade, n, fade, detail);
}
vec3 skyColor(vec3 dir, int oct, bool disc){
  vec3 col = atmosphere(dir);
  vec4 cl = cloudLayer(dir, oct);
  // 雲遮擋：日月圓盤與光暈都被雲衰減，不會「穿透」厚厚的雲層
  float occl = 1.0 - cl.x * 0.85;
  if (cl.x > 0.001){
    float sd = max(dot(dir, uSunDir), 0.0);
    vec3 lit = mix(uHorizon*1.35 + uSunColor*0.20, uSunColor*0.95 + uSunColor*sd*0.9, 0.35);
    vec3 shade = mix(vec3(0.10,0.12,0.15), uHorizon*0.75, 0.55);
    vec3 cc = mix(shade, lit, smoothstep(0.20, 0.90, cl.y*0.75 + cl.w*0.25));
    // 逆光銀邊：面向太陽的雲緣被照亮，雲不再像一片灰貼圖
    float back = pow(max(dot(dir, uSunDir), 0.0), 3.0);
    cc += uSunColor * back * cl.x * 0.42;
    cc += uFlash * vec3(1.4,1.5,1.7) * cl.x;
    col = mix(col, cc, cl.x * 0.94);
  }
  if (uNight > 0.01) col = mix(col, starField(dir) * occl, uNight * 0.9);
  if (uNight > 0.05){
    vec3 moonDir = normalize(uMoonDir);
    float md = max(dot(dir, moonDir), 0.0);
    float discM = smoothstep(0.99935, 0.99975, md);
    vec3 side = normalize(dir - moonDir * md + vec3(0.00013, 0.00007, -0.00011));
    float phase = smoothstep(-0.25, 0.35, dot(side, vec3(0.7, 0.1, -0.7)));
    col += vec3(0.62,0.68,0.82) * discM * (0.45 + 0.55*phase) * 2.4 * uNight * occl;
    col += vec3(0.20,0.26,0.40) * pow(md, 40.0) * 0.35 * uNight * occl;
    col += vec3(0.08,0.11,0.18) * pow(md, 8.0) * 0.12 * uNight * occl;
  }
  if (disc){
    float sd = dot(dir, uSunDir);
    float sunUp = smoothstep(-0.08, 0.05, uSunDir.y);
    // 即使太陽仍在畫面內，暴雨也要把圓盤與光暈幾乎完全抹掉
    float vis = occl * sunOcclusion();
    col += uSunColor * smoothstep(0.99955, 0.99985, sd) * 26.0 * sunUp * vis;
    col += uSunColor * pow(max(sd,0.0), 1400.0) * 3.0 * sunUp * vis;
    col += uSunColor * pow(max(sd,0.0), 180.0) * 0.22 * sunUp * vis;
  }
  // 暴雨整體壓暗天空，避免「下雨仍大太陽」的刺眼感
  col *= 1.0 - uRain*0.18 - uStorm*0.06;
  col += uFlash * vec3(0.9,1.0,1.2) * 0.55;
  return col;
}
vec3 skyAmbient(vec3 n){
  return mix(uGround*0.55, mix(uHorizon, uZenith, 0.55)*0.85, clamp(n.y*0.5+0.5, 0.0, 1.0));
}
`;

/* ---------------------------------------------------------------- 全螢幕 */
SH.fullscreenVS = HEAD + `
out vec2 vUV;
void main(){
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUV = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

/* ------------------------------------------------------------------- 天空 */
SH.skyFS = HEAD + SH.SKY_COMMON + `
in vec2 vUV;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform float uUnderwater;
out vec4 fragColor;
void main(){
  vec4 p = uInvViewProj * vec4(vUV*2.0-1.0, 1.0, 1.0);
  vec3 dir = normalize(p.xyz/p.w - uCamPos);
  vec3 col;
  if (uUnderwater > 0.5){
    // 水下朝上看：史涅爾窗 + 深綠環境
    float up = clamp(dir.y, 0.0, 1.0);
    vec3 deep = mix(vec3(0.008,0.055,0.075), vec3(0.02,0.15,0.19), pow(up, 1.6));
    vec3 win = skyColor(vec3(dir.x, max(dir.y,0.02), dir.z), 3, false);
    col = mix(deep, win*0.55, smoothstep(0.45, 0.92, up));
    col += uSunColor * pow(max(dot(dir,uSunDir),0.0), 220.0) * 0.8;
  } else {
    col = skyColor(dir, 5, true);
  }
  fragColor = vec4(col, 1.0);
}`;

/* ------------------------------------------------------------------- 海洋 */
SH.oceanVS = HEAD + `
in vec2 aGrid;
uniform mat4 uViewProj;
uniform vec3 uCamPos;
uniform float uTime;
uniform float uWaveAmp;
uniform float uOceanRadius;
uniform vec4 uWaves[8];
out vec3 vWorld;
out vec3 vNormal;
out float vJac;
out float vCrest;
out float vDist;
void main(){
  float r = length(aGrid);
  vec2 dir = (r > 1e-4) ? aGrid / r : vec2(0.0, 1.0);
  float rr = clamp(r, 0.0, 1.0);
  rr = rr * rr;
  float R = uOceanRadius;
  vec2 base = uCamPos.xz + dir * rr * R;

  vec3 p = vec3(base.x, 0.0, base.y);
  vec3 tx = vec3(1.0, 0.0, 0.0);
  vec3 tz = vec3(0.0, 0.0, 1.0);
  float jac = 1.0;
  for (int i = 0; i < 8; i++){
    vec4 w = uWaves[i];
    vec2 d = normalize(w.xy);
    float k = 6.2831853 / max(w.z, 0.001);
    float c = sqrt(9.81 / k);
    float amp = w.w * uWaveAmp * w.z / 6.2831853;
    float f = k * (dot(d, base) - c * uTime) + float(i) * 1.71;
    float cf = cos(f), sf = sin(f);
    p.x += d.x * amp * cf;
    p.z += d.y * amp * cf;
    p.y += amp * sf;
    float wa = k * amp;
    tx += vec3(-w.w * sf * wa * d.x * d.x,  d.x * wa * cf, -w.w * sf * wa * d.x * d.y);
    tz += vec3(-w.w * sf * wa * d.x * d.y,  d.y * wa * cf, -w.w * sf * wa * d.y * d.y);
    jac *= (1.0 - w.w * wa * sf);
  }
  vec3 n = normalize(cross(tz, tx));
  vWorld = p;
  vNormal = n;
  vJac = jac;
  vCrest = clamp(p.y / (uWaveAmp * 3.0 + 0.001), -1.0, 1.0);
  vec4 clip = uViewProj * vec4(p, 1.0);
  vDist = length(p - uCamPos);
  gl_Position = clip;
}`;

SH.oceanFS = HEAD + SH.SKY_COMMON + `
in vec3 vWorld;
in vec3 vNormal;
in float vJac;
in float vCrest;
in float vDist;
uniform vec3 uCamPos;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uFoamColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uUnderwater;
uniform float uIslandCount;
uniform vec4 uIslands[10];
uniform sampler2D uNormalTex;
out vec4 fragColor;

float D_GGX(float NoH, float a){
  float a2 = a*a;
  float d = NoH*NoH*(a2-1.0)+1.0;
  return a2 / max(3.14159265*d*d, 1e-5);
}

void main(){
  vec3 toCam = uCamPos - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / max(dist, 1e-4);

  // --- 雙層細節法線（風向驅動） ---
  vec2 wind = uWindDir;
  vec2 uv1 = vWorld.xz * 0.055 + wind * uTime * 0.010;
  vec2 uv2 = vWorld.xz * 0.210 - wind * uTime * 0.018;
  vec2 uv3 = vWorld.xz * 0.900 + wind * uTime * 0.055;
  vec3 n1 = texture(uNormalTex, uv1).xyz * 2.0 - 1.0;
  vec3 n2 = texture(uNormalTex, uv2).xyz * 2.0 - 1.0;
  vec3 n3 = texture(uNormalTex, uv3).xyz * 2.0 - 1.0;
  float detail = 0.55 + uStorm * 1.15;
  vec3 N = normalize(vNormal + vec3(n1.x + n2.x*0.6, 0.0, n1.y + n2.y*0.6) * detail);
  // 高頻細節隨距離淡出，避免遠處 shimmer／摩爾紋
  float hiFade = 1.0 - smoothstep(180.0, 700.0, dist);
  vec3 Ng = normalize(N + vec3(n3.x, 0.0, n3.y) * 0.34 * (1.0 + uStorm) * hiFade);
  // 雨滴打在海面：高頻法線擾動形成細碎雨波；真實雨水模組再疊一層細密雨漣
  if (uRain > 0.01){
    vec3 rn = texture(uNormalTex, vWorld.xz * 1.35 + wind * uTime * 0.10).xyz * 2.0 - 1.0;
    Ng = normalize(Ng + vec3(rn.x, 0.0, rn.y) * uRain * (0.30 + 0.35 * uModRain));
    if (uModRain > 0.5){
      vec3 rn2 = texture(uNormalTex, vWorld.xz * 3.1 - wind * uTime * 0.16).xyz * 2.0 - 1.0;
      Ng = normalize(Ng + vec3(rn2.x, 0.0, rn2.y) * uRain * 0.22 * hiFade);
    }
  }
  // 高階畫質：再多一層微觀毛細波，讓近景水面不再是平滑鏡面
  // 無縫平鋪：相鄰區塊以不同位移取樣，避免看出法線貼圖的重複節奏
  if (uQuality > 0.5 || uModDetail > 0.5 || uModMat > 0.5 || uModTile > 0.5){
    vec2 seaCell = floor(vWorld.xz / 14.0);
    vec2 seaShift = vec2(h12(seaCell), h12(seaCell + 19.0)) * 9.0 * uModTile;
    vec3 micro = texture(uNormalTex, (vWorld.xz + seaShift) * 2.35 + wind * uTime * 0.085).xyz * 2.0 - 1.0;
    Ng = normalize(Ng + vec3(micro.x, 0.0, micro.y) * (0.17 + 0.10 * uModDetail + 0.06 * uModMat) * hiFade);
  }

  // --- 島嶼淺灘遮罩 ---
  float shallow = 0.0, shore = 0.0;
  for (int i = 0; i < 10; i++){
    if (float(i) >= uIslandCount) break;
    vec4 m = uIslands[i];
    float d = distance(vWorld.xz, m.xy);
    shallow = max(shallow, 1.0 - smoothstep(m.z*0.55, m.z*1.85, d));
    shore   = max(shore,   1.0 - smoothstep(m.z*0.96, m.z*1.22, d));
  }

  // --- 基本水色 / 次表面散射 ---
  float sss = pow(clamp(dot(V, -uSunDir), 0.0, 1.0), 4.0);
  vec3 base = mix(uDeepColor, uShallowColor, clamp(shallow*0.95 + sss*0.18, 0.0, 1.0));
  base += uShallowColor * clamp(vCrest, 0.0, 1.0) * 0.20;
  vec3 col = base;

  if (gl_FrontFacing){
    // --- 菲涅爾 ---
    float NV = clamp(dot(N, V), 0.0, 1.0);
    float fres = 0.02 + 0.98 * pow(1.0 - NV, 5.0);
    vec3 R = reflect(-V, N);
    R.y = abs(R.y) * 0.55 + R.y * 0.45;
    vec3 refl = skyColor(normalize(R), uReflectMode > 0.5 ? 2 : 4, false);

    // --- 太陽高光 / 粼粼波光 ---
    vec3 L = uSunDir;
    vec3 H = normalize(L + V);
    float NoL = max(dot(Ng, L), 0.0);
    float NoH = max(dot(Ng, H), 0.0);
    float NoV = max(dot(Ng, V), 0.001);
    float rough = uQuality > 0.5 ? mix(0.085, 0.035, clamp(NoL,0.0,1.0)) : mix(0.115, 0.055, clamp(NoL,0.0,1.0));
    float spec = D_GGX(NoH, rough) * 0.02 / (4.0 * NoV + 0.15);
    float sparkle = uQuality > 0.5
      ? pow(max(dot(Ng, H), 0.0), 1500.0) * 52.0
      : pow(max(dot(Ng, H), 0.0), 900.0) * 30.0;
    vec3 sunSpec = uSunColor * (spec * 120.0 + sparkle) * smoothstep(-0.05, 0.15, L.y);
    sunSpec *= mix(1.0, 0.35, clamp(dist/1400.0, 0.0, 1.0));

    // --- 泡沫 ---
    float foamNoise = texture(uNormalTex, vWorld.xz * 0.085 + vec2(uTime*0.008, -uTime*0.006)).a;
    float foamNoise2 = texture(uNormalTex, vWorld.xz * 0.310 - vec2(uTime*0.021, uTime*0.013)).a;
    float crestFoam = 1.0 - smoothstep(0.78, 0.95, vJac);
    float waveTop = smoothstep(0.55, 0.95, vCrest) * (0.35 + uStorm);
    float foam = crestFoam * 1.15 + waveTop + shore * 1.05;
    foam *= smoothstep(0.18, 0.62, foamNoise * 0.65 + foamNoise2 * 0.55 + foam * 0.35);
    foam = clamp(foam, 0.0, 1.0);

    // 高階畫質／光追材質包：接近真實水的菲涅爾反射率（掠射角近乎全反射）
    col = mix(col, refl, fres * (uQuality > 0.5 || uModMat > 0.5 ? 0.97 : 0.88));
    col += sunSpec;
    // 營地燈／營火在海面上的暖色反光（WebGL2 近似的局部光）
    if (uPointCount > 0){
      for (int i = 0; i < 6; i++){
        if (i >= uPointCount) break;
        vec3 PL = uPointPos[i] - vWorld;
        float pd = length(PL);
        vec3 Pn = PL / max(pd, 0.001);
        float att = (1.0 / (1.0 + 0.10 * pd * pd)) * (1.0 - smoothstep(0.0, 120.0, pd));
        float glare = pow(max(dot(reflect(-Pn, Ng), V), 0.0), 18.0);
        col += uPointColor[i] * att * (0.10 + glare * 0.65);
      }
    }
    col = mix(col, uFoamColor * (0.75 + 0.35 * max(dot(N,L),0.0)), foam * 0.96);
    // 雨滴撞擊的白色閃點
    float rainHit = smoothstep(0.86, 0.99, texture(uNormalTex, vWorld.xz * 0.72 - wind * uTime * 0.12).a) * uRain;
    col += uFoamColor * rainHit * 0.16;
    // 島嶼岸邊亮帶
    col += uShallowColor * shore * 0.14;
  } else {
    // --- 水下視角：全反射 + 史涅爾窗 ---
    vec3 N2 = -vNormal;
    vec3 V2 = -V;
    float NV = clamp(dot(N2, V2), 0.0, 1.0);
    float tir = smoothstep(0.55, 0.95, 1.0 - NV);
    vec3 deep = mix(vec3(0.004,0.045,0.065), vec3(0.02,0.16,0.20), clamp(vCrest*0.5+0.5,0.0,1.0));
    vec3 win = skyColor(normalize(vec3(uSunDir.x, max(uSunDir.y,0.05), uSunDir.z)), 2, false);
    float winMask = smoothstep(0.62, 0.99, NV);
    col = mix(deep * 0.55, win * 0.75, winMask);
    col = mix(col, deep * 0.8, tir * 0.75);
    // 光柱
    float shaft = pow(max(dot(reflect(-V2, N2), uSunDir), 0.0), 24.0);
    col += uShallowColor * shaft * 0.6;
  }

  // --- 距離霧 / 水下吸收 ---
  float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.35));
  col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));
  if (uUnderwater > 0.5){
    float depthFade = 1.0 - exp(-dist * 0.045);
    col = mix(col, vec3(0.03,0.11,0.16), depthFade * 0.28);
    col.b *= 1.0 + depthFade * 0.02;
    col.g *= 1.0 + depthFade * 0.03;
    col.r *= 1.0 - depthFade * 0.18;
  }
  fragColor = vec4(col, 1.0);
}`;

/* ------------------------------------------------------------------- 物件 */
SH.objectVS = HEAD + `
in vec3 aPos;
in vec3 aNrm;
in vec3 aCol;
in vec2 aUV;
in vec2 aMat;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform float uTime;
uniform float uSway;
out vec3 vWorld;
out vec3 vN;
out vec3 vCol;
out vec2 vUV;
out vec2 vMat;
out float vDist;
void main(){
  vec3 p = aPos;
  vec4 wp = uModel * vec4(p, 1.0);
  if (uSway > 0.0){
    float s = sin(uTime * 1.35 + wp.x * 0.31 + wp.z * 0.23);
    float s2 = cos(uTime * 0.9 + wp.z * 0.52);
    wp.x += (s * 0.6 + s2 * 0.4) * uSway * max(p.y, 0.0);
    wp.z += (s2 * 0.5 - s * 0.3) * uSway * max(p.y, 0.0);
  }
  vWorld = wp.xyz;
  vN = mat3(transpose(inverse(uModel))) * aNrm;
  vCol = aCol;
  vUV = aUV;
  vMat = aMat;
  vDist = length(wp.xyz - uViewProj[3].xyz);
  gl_Position = uViewProj * wp;
}`;

SH.objectFS = HEAD + SH.SKY_COMMON + `
in vec3 vWorld;
in vec3 vN;
in vec3 vCol;
in vec2 vUV;
in vec2 vMat;
in float vDist;
uniform vec3 uCamPos;
uniform vec3 uSkyTint;
uniform vec3 uGroundTint;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uWetness;
uniform float uCaustics;
uniform float uUnderwater;
uniform float uWaterLevel;
uniform float uEmissive;
uniform vec3 uEmissiveColor;
uniform vec3 uTint;
uniform float uShadowStrength;
uniform mat4 uLightVP;
uniform sampler2D uShadowMap;
uniform vec2 uShadowTexel;
uniform float uShadowBias;
uniform float uShadowSoft;
out vec4 fragColor;

float D_GGX(float NoH, float a){
  float a2=a*a; float d=NoH*NoH*(a2-1.0)+1.0;
  return a2/max(3.14159265*d*d, 1e-5);
}
float caustic(vec2 p, float t){
  float a = vnoise(p*1.7 + vec2(t*0.13, t*0.09));
  float b = vnoise(p*2.3 - vec2(t*0.11, t*0.15));
  float c = vnoise(p*3.1 + vec2(t*0.07, -t*0.05));
  float v = 1.0 - abs(a - b);
  v = pow(clamp(v, 0.0, 1.0), 7.0);
  return (v * 1.8 + pow(max(0.0, a*b - 0.16), 2.0) * 1.4) * (0.65 + 0.35*c);
}
float shadowFactor(vec3 wp, vec3 n){
  vec4 lp = uLightVP * vec4(wp + n * 0.05, 1.0);
  vec3 pc = lp.xyz / lp.w * 0.5 + 0.5;
  if (pc.x < 0.002 || pc.x > 0.998 || pc.y < 0.002 || pc.y > 0.998 || pc.z < 0.0 || pc.z > 0.999) return 1.0;
  // 依表面傾角調整 bias，減少斜面 shadow acne 造成的破圖條紋
  float slope = 1.0 - 0.55 * abs(dot(n, uSunDir));
  float bias = uShadowBias * (1.0 + slope * 2.0);
  float sum = 0.0;
  for (int y = -1; y <= 1; y++){
    for (int x = -1; x <= 1; x++){
      float d = texture(uShadowMap, pc.xy + vec2(float(x), float(y)) * uShadowTexel * uShadowSoft).r;
      sum += (pc.z - bias > d) ? 0.0 : 1.0;
    }
  }
  return sum / 9.0;
}

void main(){
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorld);
  vec3 L = uSunDir;
  vec3 albedo = vCol * uTint;
  float rough = clamp(vMat.x, 0.03, 1.0);
  float metal = clamp(vMat.y, 0.0, 1.0);

  // 微小表面紋理：讓木板、塑膠與金屬都有細微不均勻，減少「一整塊色板」的塑膠感
  // 無縫平鋪：依區塊給取樣座標一個固定錯位，打散大面積重複的瓷磚感
  vec2 tileCell = floor(vWorld.xz / 8.0);
  vec2 tileShift = vec2(h12(tileCell), h12(tileCell + 37.0)) * 6.0 * uModTile;
  vec2 grainP = vWorld.xz + tileShift;
  // 高清材質：提高取樣頻率並疊一層更細的毛細紋理，近景不再平滑
  float dScale = mix(11.0, 19.0, uModDetail);
  float grainA = vnoise(grainP * dScale + vWorld.y * 4.2);
  float grainB = vnoise(vWorld.xy * (dScale * 0.64) - vWorld.z * 3.6 + tileShift.x);
  float micro = grainA * 0.62 + grainB * 0.38 - 0.5;
  if (uModDetail > 0.5){
    float fine = vnoise(grainP * 53.0 + vWorld.y * 17.0) - 0.5;
    micro = micro * 0.72 + fine * 0.28;
  }
  albedo *= 1.0 + micro * (0.11 + 0.05 * uModDetail);
  rough = clamp(rough + micro * (0.08 + 0.04 * uModDetail), 0.03, 1.0);

  // 材質套件：依金屬度／粗糙度加權，避免把玻璃與發光物也染成木頭或鏽鐵
  float matte = (1.0 - metal) * smoothstep(0.18, 0.72, rough);
  if (uModWood > 0.5){
    float ring = sin(vWorld.y * 8.0 + vnoise(grainP * 2.2) * 4.5);
    float fiber = vnoise(vec2(grainP.x * 0.8, grainP.y * 15.0)) - 0.5;
    albedo *= 1.0 + matte * (ring * 0.07 + fiber * 0.20);
    rough = clamp(rough + matte * abs(fiber) * 0.16, 0.03, 1.0);
  }
  if (uModFabric > 0.5){
    float weave = sin(grainP.x * 48.0) * sin(grainP.y * 48.0);
    float stain = vnoise(grainP * 1.4 + vWorld.y * 0.7) - 0.5;
    albedo *= 1.0 + matte * (weave * 0.07 + stain * 0.12);
    rough = clamp(rough - matte * weave * 0.04, 0.03, 1.0);
  }
  if (uModStone > 0.5){
    float sn = vnoise(grainP * 4.6 + vWorld.y * 2.1);
    float cracks = 1.0 - smoothstep(0.015, 0.075, abs(sn - 0.5));
    float moss = smoothstep(0.62, 0.84, vnoise(grainP * 1.8 - vWorld.y * 0.4));
    albedo *= 1.0 - matte * cracks * 0.30;
    albedo = mix(albedo, vec3(0.16, 0.28, 0.13), matte * moss * 0.22);
    rough = clamp(rough + matte * cracks * 0.14, 0.03, 1.0);
  }
  if (uModRust > 0.5){
    float rust = smoothstep(0.46, 0.76, vnoise(grainP * 3.4 + vWorld.y * 1.7));
    float w = rust * smoothstep(0.15, 0.65, metal);
    albedo = mix(albedo, vec3(0.42, 0.17, 0.08) * (0.7 + 0.6 * rust), w * 0.78);
    rough = clamp(rough + w * 0.30, 0.03, 1.0);
  }

  // 環境光遮蔽近似：朝下與側面的接觸處變暗，讓船體、島嶼與角色更有重量感
  float ao = mix(1.0, 0.66 + 0.34 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0), uModAO);
  albedo *= ao;

  // 濕潤：變暗、變光滑（真實雨水模組在下雨時自動提高濕度）
  float wet = uWetness * clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  wet = clamp(wet + uRain * uModRain * 0.42 + uModWet * 0.22, 0.0, 1.0);
  albedo *= mix(1.0, 0.62, wet);
  rough = mix(rough, rough * 0.32, wet);
  // 光追材質包：更窄的粗糙度分布讓金屬與濕表面反射更銳利（GGX 近似）
  if (uModMat > 0.5) rough = clamp(rough * 0.78, 0.025, 1.0);

  float NoL = max(dot(N, L), 0.0);
  float NoV = max(dot(N, V), 0.001);
  vec3 H = normalize(L + V);
  float NoH = max(dot(N, H), 0.0);
  float VoH = max(dot(V, H), 0.0);
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - VoH, 5.0);
  float D = D_GGX(NoH, max(rough*rough, 0.002));
  // Smith-Schlick 幾何項 + 正規化，避免掠射角 G>1 造成高光爆白
  float kG = max(rough * rough * 0.5, 0.002);
  float gV = NoV / (NoV * (1.0 - kG) + kG);
  float gL = NoL / (NoL * (1.0 - kG) + kG);
  float G = gV * gL / max(4.0 * NoV * NoL, 0.001);
  vec3 spec = F * D * G;
  vec3 diff = albedo * (1.0 - metal);

  float sh = shadowFactor(vWorld, N);
  sh = mix(1.0, sh, uShadowStrength);
  vec3 direct = uSunColor * NoL * sh;
  // 島嶼營燈／營火的局部照明：最多 6 盞，取離相機最近的
  if (uPointCount > 0){
    for (int i = 0; i < 6; i++){
      if (i >= uPointCount) break;
      vec3 PL = uPointPos[i] - vWorld;
      float pd = length(PL);
      vec3 Pn = PL / max(pd, 0.001);
      float att = 1.0 / (1.0 + 0.10 * pd * pd);
      direct += uPointColor[i] * att * max(dot(N, Pn), 0.0);
    }
  }

  // 水下焦散
  if (uCaustics > 0.5 && vWorld.y < uWaterLevel + 0.4){
    float depthK = clamp((uWaterLevel - vWorld.y) / 12.0, 0.0, 1.0);
    float c = caustic(vWorld.xz * 0.55 + N.xz * 0.35, uTime);
    direct += uSunColor * c * NoL * sh * (0.72 - depthK * 0.30);
    albedo *= mix(1.0, 0.72, depthK);
  }

  vec3 amb = mix(uGroundTint, uSkyTint, N.y * 0.5 + 0.5) * (0.65 + 0.35 * albedo);
  amb += uFlash * vec3(0.25,0.3,0.38);

  vec3 col = diff * (direct + amb) + spec * direct * 1.2;
  col += F0 * amb * 0.25 * metal;
  // 天空環境反射：金屬與濕滑表面會反射環境色，不再是一塊死板的固有色
  float envF = (1.0 - rough) * (0.35 + 0.65 * metal);
  col += F0 * uSkyTint * envF * 0.18;
  // 陰影補光：影子裡帶一點天空色，避免死黑並強化潮濕質感
  col += (1.0 - sh) * uSkyTint * (0.02 + 0.05 * wet) * (0.4 + 0.6 * clamp(N.y, 0.0, 1.0));
  // 濕潤邊緣反光：掠射角補一點天空色，讓濕木／濕金屬更立體
  float rim = pow(1.0 - NoV, 3.0);
  col += rim * uSkyTint * (0.025 + 0.055 * wet) * (1.0 - metal * 0.45);
  // 光追材質包：菲涅爾邊緣光 + 金屬環境反射，接近 PBR 材質的層次
  if (uModMat > 0.5){
    float fres = pow(1.0 - NoV, 5.0);
    col += mix(vec3(0.035, 0.055, 0.075), uSkyTint, 0.6) * fres * (0.35 + 0.65 * metal) * 0.55;
    col += F0 * uSkyTint * (1.0 - rough) * 0.22 * metal;
    // 光影增強：拉開明暗對比並稍微提高飽和度
    if (uModBoost > 0.5){
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(lum), col, 1.18);
      col *= 0.92 + 0.16 * smoothstep(0.18, 0.85, lum);
    }
  }
  col += uEmissiveColor * uEmissive * (1.0 + 0.15*sin(uTime*7.0 + vWorld.x));

  // 水下吸收：距離越遠紅光越快衰減，呈現真實水體散射
  if (uUnderwater > 0.5){
    float d = length(uCamPos - vWorld);
    vec3 waterCol = vec3(0.018, 0.095, 0.135);
    float kR = 1.0 - exp(-d * 0.065);
    float kG = 1.0 - exp(-d * 0.038);
    float kB = 1.0 - exp(-d * 0.028);
    col.r = mix(col.r, waterCol.r, kR * 0.45);
    col.g = mix(col.g, waterCol.g, kG * 0.40);
    col.b = mix(col.b, waterCol.b, kB * 0.35);
    col *= mix(1.0, 0.86, clamp(d / 60.0, 0.0, 1.0));
  }
  float fog = 1.0 - exp(-pow(length(uCamPos - vWorld) * uFogDensity, 1.4));
  col = mix(col, uFogColor, clamp(fog, 0.0, 1.0));

  fragColor = vec4(col, 1.0);
}`;

/* ------------------------------------------------------------------- 陰影 */
SH.shadowVS = HEAD + `
in vec3 aPos;
uniform mat4 uLightVP;
uniform mat4 uModel;
void main(){ gl_Position = uLightVP * uModel * vec4(aPos, 1.0); }`;

SH.shadowFS = HEAD + `
out vec4 fragColor;
void main(){ fragColor = vec4(1.0); }`;

/* ------------------------------------------------------------------- 粒子 */
SH.particleVS = HEAD + `
in vec3 aPos;
in vec2 aUV;
in vec3 aColor;
uniform mat4 uViewProj;
out vec2 vUV;
out vec3 vCol;
out vec3 vWorld;
void main(){
  vUV = aUV; vCol = aColor; vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

SH.particleFS = HEAD + `
in vec2 vUV;
in vec3 vCol;
in vec3 vWorld;
uniform vec3 uCamPos;
uniform float uFogDensity;
uniform vec3 uFogColor;
uniform float uAdditive;
uniform float uUnderwater;
out vec4 fragColor;
void main(){
  vec2 q = vUV - 0.5;
  float r = length(q);
  float a = 1.0 - smoothstep(0.06, 0.5, r);
  a *= a;
  if (a < 0.01) discard;
  vec3 c = vCol;
  float fog = 1.0 - exp(-length(uCamPos - vWorld) * uFogDensity * 0.7);
  c = mix(c, uFogColor, clamp(fog, 0.0, 1.0));
  if (uUnderwater > 0.5) c *= vec3(0.78, 0.94, 1.0);
  fragColor = vec4(c, a * (uAdditive > 0.5 ? 1.0 : 0.72));
}`;

/* --------------------------------------------------------------- 後處理 */
SH.brightFS = HEAD + `
in vec2 vUV;
uniform sampler2D uScene;
uniform float uThreshold;
uniform float uKnee;
out vec4 fragColor;
void main(){
  vec3 c = texture(uScene, vUV).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = smoothstep(uThreshold, uThreshold + uKnee, l);
  fragColor = vec4(c * k, 1.0);
}`;

SH.blurFS = HEAD + `
in vec2 vUV;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 fragColor;
void main(){
  vec3 s = vec3(0.0);
  float w[5];
  w[0]=0.227027; w[1]=0.1945946; w[2]=0.1216216; w[3]=0.054054; w[4]=0.016216;
  s += texture(uTex, vUV).rgb * w[0];
  for (int i = 1; i < 5; i++){
    s += texture(uTex, vUV + uDir * float(i) * 1.35).rgb * w[i];
    s += texture(uTex, vUV - uDir * float(i) * 1.35).rgb * w[i];
  }
  fragColor = vec4(s, 1.0);
}`;

SH.compositeFS = HEAD + `
in vec2 vUV;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uDepth;
uniform vec2 uResolution;
uniform float uTime;
uniform float uExposure;
uniform float uBloomAmount;
uniform vec2  uSunScreen;
uniform float uSunVis;
uniform float uGodray;
uniform float uUnderwater;
uniform float uWaterY;
uniform float uCamY;
uniform float uSanity;
uniform float uRain;
uniform float uQuality;
uniform vec2  uWindDir;
uniform float uFlash;
uniform float uDamage;
uniform float uVignette;
uniform float uFade;
uniform float uDeath;
uniform float uDepthNear;
uniform float uDepthFar;
// 內建模組開關
uniform float uModBoost;
uniform float uModDOF;
uniform float uModMB;
uniform float uModVol;
uniform float uModGrain;
uniform float uModCine;
uniform float uModAA;
uniform float uModRain;
out vec4 fragColor;

float hash11(float p){ p = fract(p*0.1031); p *= p+33.33; p *= p+p; return fract(p); }
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*0.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec3 aces(vec3 x){
  return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0);
}
float rainLayer(vec2 uv, float speed, float density){
  // 連續隨風斜飄，不再用 floor(uTime) 那種一格一格跳動的假動畫
  vec2 p = uv * vec2(150.0, 26.0);
  p.x += uWindDir.x * uTime * speed * 0.34;
  p.y += uTime * speed * (1.0 + abs(uWindDir.y) * 0.35);
  vec2 cell = floor(p);
  vec2 f = fract(p);
  float h = hash12(cell);
  float on = step(1.0 - density, h);
  float streak = smoothstep(0.0, 0.30, f.y) * (1.0 - smoothstep(0.58, 1.0, f.y));
  float slant = uWindDir.x * 0.20 + (h - 0.5) * 0.16;
  float line = 1.0 - smoothstep(0.0, 0.38, abs(f.x - 0.5 - slant));
  return on * streak * line;
}
void main(){
  vec2 uv = vUV;
  vec2 nuv = uv;

  // 水下折射扭曲
  if (uUnderwater > 0.5){
    float w1 = 0.0005 + 0.0002 * sin(uTime * 1.7);
    nuv += vec2(sin(uv.y * 28.0 + uTime * 1.6), cos(uv.x * 24.0 - uTime * 1.3)) * w1;
  }
  // 低精神值扭曲
  float san = clamp(uSanity, 0.0, 1.0);
  if (san < 0.65){
    float k = (0.65 - san) / 0.65;
    nuv += vec2(sin(uv.y * 12.0 + uTime * 2.1), cos(uv.x * 9.0 + uTime * 1.7)) * 0.0028 * k;
  }
  // 受擊 / 撕裂
  nuv += vec2(hash12(vec2(floor(uTime*24.0),1.0))-0.5) * 0.004 * uDamage;

  vec3 col = texture(uScene, nuv).rgb;
  if (uUnderwater > 0.5) {
    vec2 caOff = vec2(0.0004, 0.0002) * (1.0 + clamp((uWaterY - uCamY) / 30.0, 0.0, 1.0) * 0.5);
    col.r = texture(uScene, nuv + caOff).r;
    col.b = texture(uScene, nuv - caOff).b;
  }

  // 高階抗鋸齒（FXAA 近似）：在亮度邊緣做小半徑混合，抑制欄杆與海面閃爍
  if (uModAA > 0.5){
    vec2 px = 1.0 / uResolution;
    vec3 cx = (texture(uScene, nuv + vec2(px.x, 0.0)).rgb + texture(uScene, nuv - vec2(px.x, 0.0)).rgb) * 0.5;
    vec3 cy = (texture(uScene, nuv + vec2(0.0, px.y)).rgb + texture(uScene, nuv - vec2(0.0, px.y)).rgb) * 0.5;
    float eg = length(cx - cy);
    col = mix(col, (col * 2.0 + cx + cy) * 0.25, clamp(eg * 1.6, 0.0, 0.55));
  }
  // 電影景深：邊緣柔和、中央主體銳利
  if (uModDOF > 0.5){
    vec2 px = 1.0 / uResolution * 2.4;
    vec3 soft = (texture(uScene, nuv + vec2( px.x,  px.y)).rgb
               + texture(uScene, nuv + vec2(-px.x,  px.y)).rgb
               + texture(uScene, nuv + vec2( px.x, -px.y)).rgb
               + texture(uScene, nuv + vec2(-px.x, -px.y)).rgb) * 0.25;
    col = mix(col, soft, smoothstep(0.20, 0.72, length(uv - 0.5)) * 0.55);
  }
  // 動態模糊：沿風向的輕微單向拖影，高速轉向時更有速度感
  if (uModMB > 0.5){
    vec2 px = 1.0 / uResolution;
    vec2 dirBlur = normalize(uWindDir + vec2(0.0001)) * px * 2.6;
    vec3 mb = col;
    for (int i = 1; i <= 4; i++) mb += texture(uScene, clamp(nuv + dirBlur * float(i), 0.0, 1.0)).rgb;
    col = mix(col, mb / 5.0, 0.30);
  }

  vec3 bloom = texture(uBloom, nuv).rgb;
  col += bloom * uBloomAmount;

  // 體積光：沿太陽方向徑向取樣 bloom，模擬光線穿過雲層與薄霧的散射
  if (uSunVis > 0.001 && uGodray > 0.001){
    vec2 delta = (uv - uSunScreen) * (0.85 / 14.0);
    vec2 suv = uv;
    float w = 1.0;
    vec3 shafts = vec3(0.0);
    for (int i = 0; i < 14; i++){
      suv -= delta;
      shafts += texture(uBloom, clamp(suv, 0.0, 1.0)).rgb * w;
      w *= 0.90;
    }
    shafts /= 9.0;
    float fall = 1.0 - smoothstep(0.10, 0.95, length(uv - uSunScreen));
    // 暴雨時體積光也跟著消失，不再從雲縫射出刺眼光束
    col += shafts * uSunVis * uGodray * (1.0 + uModVol * 0.65) * fall * clamp(1.0 - uRain*0.92, 0.0, 1.0);
  }

  // 水下色調 + 光線：更真實的深度吸收、散射與表面光柱
  if (uUnderwater > 0.5){
    float depth = max(0.0, uWaterY - uCamY);
    float depthK = clamp(depth / 45.0, 0.0, 1.0);
    // 水體吸收：只保留輕微色偏，避免整螢幕被藍綠覆蓋
    vec3 absorb = exp(-vec3(0.28, 0.10, 0.055) * (1.0 + depth * 0.045));
    col *= mix(vec3(0.88, 0.97, 1.0), absorb, 0.42 + depthK * 0.18);
    col = mix(col, vec3(0.03, 0.10, 0.15), 0.07 + depthK * 0.24);
    // 水墨感暗角大幅收斂，保留能見度
    float vigU = smoothstep(0.98, 0.28, length(uv - vec2(0.5)));
    col *= mix(0.86 + (1.0 - depthK) * 0.06, 1.0, vigU);
    col = mix(vec3(dot(col, vec3(0.299,0.587,0.114))), col, 0.96 + (1.0 - depthK) * 0.03);
  }

  // 曝光 & ACES
  col *= uExposure;
  col = aces(col);
  // 電影級色調：暗部偏冷青、亮部偏暖，拉開層次但不過度染色
  float gradeL = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, col * vec3(0.92, 1.00, 1.08), (1.0 - gradeL) * 0.28);
  col = mix(col, col * vec3(1.06, 1.01, 0.94), gradeL * 0.18);
  // 高階畫質：更細的微對比曲線，保留暗部細節而不過曝
  if (uQuality > 0.5){
    col = clamp(col, 0.0, 1.0);
    col = col * 0.84 + (col * col * (3.0 - 2.0 * col)) * 0.16;
  }
  // 光影增強模組：獨立的微對比與飽和度提升，不受畫質限制皆可用
  if (uModBoost > 0.5){
    col = clamp(col, 0.0, 1.0);
    float bl = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(bl), col, 1.16);
    col = pow(col, vec3(0.945));
  }

  // 輕微色分離
  float edge = length(uv - 0.5);
  float ca = 0.0012 + edge * 0.0035 * (1.0 + (1.0 - san) * 2.0);
  if (ca > 0.0){
    vec2 dir = (uv - 0.5) * ca;
    col.r = mix(col.r, texture(uScene, nuv + dir).r, 0.55);
    col.b = mix(col.b, texture(uScene, nuv - dir).b, 0.55);
  }

  // 精神壓迫：抽色 + 紅黑邊
  if (san < 0.55){
    float k = (0.55 - san) / 0.55;
    float lum = dot(col, vec3(0.299,0.587,0.114));
    col = mix(col, vec3(lum) * vec3(0.92, 0.96, 1.02), k * 0.5);
    col *= 1.0 - k * smoothstep(0.25, 0.75, edge) * 0.55;
  }
  // 雨：遠層細雨 + 近層水滴高光，會隨風向傾斜
  if (uRain > 0.01){
    float farRain = rainLayer(uv, 9.0, 0.13 + 0.06 * uModRain);
    float nearRain = rainLayer(uv * 1.37 + vec2(0.21, 0.07), 13.0, 0.08 + 0.05 * uModRain);
    float glint = pow(nearRain, 5.0) * (1.8 + 0.9 * uModRain);
    col += mix(vec3(0.52, 0.60, 0.70), vec3(0.92, 0.97, 1.0), clamp(glint, 0.0, 1.0))
      * (farRain + nearRain * (1.2 + 0.5 * uModRain)) * uRain * (0.38 + 0.12 * uModRain);
    col *= 1.0 - uRain * (0.07 + 0.05 * uModRain);
  }
  // 閃電
  col += vec3(0.85, 0.92, 1.0) * uFlash * 0.55;
  // 受傷
  if (uDamage > 0.001){
    col = mix(col, vec3(0.45, 0.02, 0.02), uDamage * smoothstep(0.12, 0.68, edge) * 0.85);
  }
  // 死亡
  if (uDeath > 0.001) col = mix(col, vec3(0.02, 0.03, 0.04), uDeath);
  // 暈影
  float vig = 1.0 - smoothstep(0.28, 0.98, edge * (1.15 + (1.0 - san) * 0.25));
  col *= mix(1.0, vig, uVignette);
  // 電影黑邊：2.39:1 構圖，搭配更深的暗角
  if (uModCine > 0.5){
    float bar = 0.105;
    float inside = step(bar, uv.y) * step(uv.y, 1.0 - bar);
    col *= inside;
    col *= 1.0 - smoothstep(0.34, 0.92, edge) * 0.32;
  }
  col = mix(col, vec3(0.0), uFade);

  // 微噪點（避免色帶）；底片顆粒模組可提高強度，全黑淡出時一併淡出避免暗閃點
  float grainAmt = uQuality > 0.5 ? 0.006 : 0.012;
  grainAmt += uModGrain * 0.010;
  col += (hash12(uv * uResolution + uTime) - 0.5) * grainAmt * (1.0 - uFade);
  fragColor = vec4(col, 1.0);
}`;

})(window.OS);
