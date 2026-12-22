/**
 * src/components/ObservatoryViewport.tsx
 * 观测站全景落地窗——双 Pass WebGL2 物理光学渲染管线
 *
 * Pass 1（离屏 FBO + 硬件 Mipmap）：
 *  - 按场景独立编译并缓存精简 Fragment Shader（严禁循环内噪声采样，单场景编译 < 5ms，零卡顿）
 *  - 场景 1: 行星轨道（蓝金气态巨行星、差分自转云带、瑞利散射大气）
 *  - 场景 2: 恒星日冕（3D 临边昏暗沸腾光球、黑子谱斑、流线盔状日冕与磁拱日珥）
 *  - 场景 3: 小行星带（土星状扁球环带巨行星 + C/B/卡西尼缝/A/恩克缝双投影光环 + 棱角刻面 3D 碎岩）
 *  - 场景 4: 星云深处（辐射电离空腔 + 金色亮边暗尘柱 + O/B 型年轻星团与衍射星芒）
 *  - 场景 5: 黑洞视界（3D 史瓦西测地线光线弯曲 + 多普勒相对论吸积盘 + 光子环与星场透镜）
 *
 * Pass 2（全幅电影光学景深 + 建筑级磨砂半漫反射石材地板 + 双 FBO 1.55s 零黑幕曲面引力滑移折跃）：
 *  - 上部天穹 100% 全幅无顶梁，3 平面阻尼云台视差 + 5-tap 旋转圆盘光学散景柔化右侧指令区，保留左中主天体锐度；
 *  - 底部以极细无框门槛衔接宽幅工字缝建筑精磨石板地板，借双 FBO 硬件 Mipmap 实现双瓣磨砂倒影与实时 Radiosity；
 *  - 切景时执行双 FBO 1.55s 零黑幕「曲面引力滑移折跃」（曲面折射波前无缝融景 + 8-tap 径向/螺旋速度模糊 + 棱镜色散 + 针尖星光细丝 + 可调轴倾角宽银幕折跃光带 + 减速弹性锁焦）。
 */

import { useEffect, useRef } from 'react';
import type { ObservatoryScene } from '../data/crew';

interface Props {
  scene: ObservatoryScene;
  /** 主题模式：dark 夜间深空 / light 白天高空晴昼 */
  theme?: 'dark' | 'light';
  /** 0–1 叠加不透明度，默认 0.94 */
  opacity?: number;
  /** 渲染首次启动完成回调 */
  onReady?: () => void;
  className?: string;
  /** 递增序号：每次递增触发一次 1.55s 零黑幕「星舰曲率折跃」场景切换特效 */
  transitSeq?: number;
  /** 页面是否可见：切到其他标签页时为 false，暂停渲染循环但保留 WebGL 上下文 */
  active?: boolean;
  /** 曲率折跃灭点归一化视口坐标 [x, y]（默认 [0.5, 0.5]，限幅至 [0.08, 0.92] x [0.08, 0.88]） */
  warpCenter?: [number, number];
  /** 宽银幕折跃滑移轴倾角（度，-90..90，默认 0） */
  warpAngle?: number;
  /** 螺旋涡旋旋度（-1..1，默认 0：0 为径向直跃，正值为顺时针螺旋涡旋，负值为逆时针） */
  warpSpin?: number;
}

const VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec2 position;
layout(location = 1) in vec2 texCoord;

out vec2 vTexCoord;

void main() {
  gl_Position = vec4(position, 0.0, 1.0);
  vTexCoord = texCoord;
}
`;

// ============================================================================
// 公共 GLSL 基础库（常量展开 FBM，零动态循环，Windows ANGLE/FXC 毫秒级编译）
// ============================================================================
const GLSL_COMMON = `#version 300 es
precision highp float;

in vec2 vTexCoord;
out vec4 outColor;

uniform float uTime;
uniform vec2 uResolution;
uniform float uDaylight;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 hash32(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yzz) * p3.zyx);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx);
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

float safeAtan(float y, float x) {
  return (abs(x) + abs(y) > 1e-6) ? atan(y, x) : 0.0;
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash13(i);
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

const mat2 FBM_ROT = mat2(0.80, -0.60, 0.60, 0.80);

float fbm2(vec2 p) {
  float v = 0.0;
  v += 0.5000 * noise2(p); p = FBM_ROT * p * 2.02 + vec2(13.1, 7.7);
  v += 0.2500 * noise2(p); p = FBM_ROT * p * 2.03 + vec2(5.3, 19.1);
  v += 0.1250 * noise2(p); p = FBM_ROT * p * 2.01 + vec2(17.9, 3.7);
  v += 0.0625 * noise2(p);
  return v;
}

float fbm3(vec3 p) {
  float v = 0.0;
  v += 0.5000 * noise3(p); p = p * 2.03 + vec3(11.3, 5.7, 17.9);
  v += 0.2500 * noise3(p); p = p * 2.02 + vec3(7.1, 19.3, 3.7);
  v += 0.1250 * noise3(p); p = p * 2.04 + vec3(13.7, 2.9, 23.1);
  v += 0.0625 * noise3(p);
  return v;
}

float ridged3(vec3 p) {
  float n0 = 1.0 - abs(noise3(p) * 2.0 - 1.0);
  n0 *= n0;
  p = p * 2.06 + vec3(7.1, 13.7, 3.9);
  float n1 = 1.0 - abs(noise3(p) * 2.0 - 1.0);
  n1 = n1 * n1 * clamp(n0 * 1.6, 0.25, 1.0);
  p = p * 2.05 + vec3(17.3, 5.1, 11.9);
  float n2 = 1.0 - abs(noise3(p) * 2.0 - 1.0);
  n2 = n2 * n2 * clamp(n1 * 1.6, 0.25, 1.0);
  return n0 * 0.54 + n1 * 0.30 + n2 * 0.16;
}

vec2 aspectOffset(vec2 uv, vec2 center) {
  return (uv - center) * vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
}

vec3 blackbody(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 c0 = vec3(0.28, 0.03, 0.006);
  vec3 c1 = vec3(0.95, 0.22, 0.035);
  vec3 c2 = vec3(1.00, 0.63, 0.17);
  vec3 c3 = vec3(1.00, 0.95, 0.84);
  vec3 c4 = vec3(0.74, 0.87, 1.00);
  if (t < 0.26) return mix(c0, c1, t / 0.26);
  if (t < 0.56) return mix(c1, c2, (t - 0.26) / 0.30);
  if (t < 0.82) return mix(c2, c3, (t - 0.56) / 0.26);
  return mix(c3, c4, (t - 0.82) / 0.18);
}

vec3 starTint(float h) {
  if (h < 0.15) return vec3(0.68, 0.82, 1.00);
  if (h < 0.48) return vec3(0.93, 0.96, 1.00);
  if (h < 0.80) return vec3(1.00, 0.92, 0.78);
  return vec3(1.00, 0.72, 0.48);
}

vec3 acesToneMapping(vec3 col) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((col * (a * col + b)) / (col * (c * col + d) + e), 0.0, 1.0);
}

vec3 starLayer(vec2 p, float scale, float density, float seedOffset, float twinkleSpeed) {
  vec2 gp = p * scale;
  vec2 id = floor(gp);
  vec2 gv = fract(gp) - 0.5;
  vec3 h = hash32(id + seedOffset);
  if (h.z > density) return vec3(0.0);

  vec2 jitter = (h.xy - 0.5) * 0.62;
  vec2 sp = gv - jitter;
  float d = length(sp);
  float size = mix(0.020, 0.064, pow(max(hash12(id + seedOffset + 19.3), 1e-4), 2.6));
  float core = smoothstep(size, 0.0, d);
  float glow = exp(-d * d / max(size * size * 1.8, 1e-5)) * 0.40;

  float phase = hash12(id + seedOffset + 41.7) * TAU;
  float twinkle = 0.85 + 0.15 * sin(uTime * twinkleSpeed + phase);
  float mag = mix(0.28, 1.35, pow(max(hash12(id + seedOffset + 73.1), 1e-4), 2.1));
  vec3 col = starTint(hash12(id + seedOffset + 97.3));

  float spike = 0.0;
  if (mag > 0.98) {
    spike = (exp(-abs(sp.y) * 90.0) * exp(-abs(sp.x) * 14.0)
           + exp(-abs(sp.x) * 90.0) * exp(-abs(sp.y) * 14.0)) * 0.32;
  }
  return col * (core + glow + spike) * mag * twinkle;
}

vec3 renderStarfield(vec2 uv, float starGain, float milkyWayGain) {
  vec2 p = aspectOffset(uv, vec2(0.5, 0.45));
  vec3 bg = vec3(0.004, 0.007, 0.014);

  if (milkyWayGain > 0.001) {
    vec2 mw = rot2(-0.42) * p;
    float band = exp(-mw.y * mw.y * 5.0);
    if (band > 0.012) {
      float cloud = fbm2(mw * vec2(1.9, 3.5) + vec2(uTime * 0.002, 0.0));
      float lane = smoothstep(0.44, 0.72, fbm2(mw * vec2(4.2, 7.0) + vec2(2.4, 1.1)));
      vec3 mwCol = mix(vec3(0.042, 0.066, 0.112), vec3(0.105, 0.082, 0.064), cloud);
      bg += mwCol * band * (0.35 + 0.75 * cloud) * (1.0 - lane * 0.62) * milkyWayGain;
    }
  }

  vec3 stars = starLayer(p, 26.0, 0.24, 11.0, 0.7) * 0.95
             + starLayer(p + vec2(0.31, 0.17), 56.0, 0.28, 137.0, 1.1) * 0.56
             + starLayer(p + vec2(0.73, 0.41), 110.0, 0.32, 283.0, 1.5) * 0.28;
  return bg + stars * starGain;
}

// 柔和肩部高光压缩（避免白昼叠加日晕/吸积盘/亮云带时硬截断成死白，同时保留色彩饱和度）
vec3 softRollDaylight(vec3 col) {
  vec3 c = max(col, 0.0);
  // 0.78 以下几乎完全线性保真，0.78 以上平滑渐近至 0.985，绝不硬截断失真
  vec3 excess = max(c - 0.78, 0.0);
  return min(c, 0.78) + excess / (1.0 + excess * 4.2) * 0.88;
}

// 白昼高空平流层底色（高对比度蔚蓝天穹 + 克制暖金日晕 + 高空立体丝状卷云）
// sunGlow: 太阳前向散射强度（恒星/黑洞场景自绘主光时可调低避免叠加过曝）
vec3 evalDaylightSky(
  vec2 uv,
  vec2 sunPos,
  vec3 zenithCol,
  vec3 midCol,
  vec3 horizonCol,
  float cloudGain,
  float sunGlow
) {
  float y = clamp(uv.y / 0.80, 0.0, 1.0);
  // 瑞利散射深空蓝天穹 -> 清透天青 -> 温润淡金地平雾带（保留充足动态余量不发白）
  vec3 sky = mix(zenithCol, midCol, smoothstep(0.0, 0.56, y));
  sky = mix(sky, horizonCol, smoothstep(0.48, 1.0, y));

  // 地平线近处微弱暖金高空大气层散射带
  float horizonGlow = exp(-pow((y - 0.94) / 0.18, 2.0));
  sky += vec3(0.045, 0.035, 0.015) * horizonGlow;

  // 太阳方向大气米氏前向散射光晕
  vec2 sunOff = aspectOffset(uv, sunPos);
  float sunDist = length(sunOff);
  if (sunGlow > 0.001) {
    sky += vec3(1.00, 0.93, 0.80) * (exp(-sunDist * 2.1) * 0.16 + exp(-sunDist * 6.0) * 0.12) * sunGlow;
  }

  // 高空薄透丝状卷云（双层斜风扭曲 + 受光面金白/背阴淡青蓝立体着色）
  if (cloudGain > 0.01) {
    vec2 cloudUV = vec2(uv.x * 2.3 + uTime * 0.007, uv.y * 4.4);
    float warp = fbm2(cloudUV * 0.78 + vec2(uTime * 0.004, 0.0));
    float c1 = fbm2(cloudUV + vec2(warp * 0.52, warp * 0.16));
    float c2 = fbm2(cloudUV * 2.1 - vec2(uTime * 0.005, warp * 0.30) + vec2(4.2, 1.7));
    float cloudField = c1 * 0.68 + c2 * 0.32;
    float cloudMask = smoothstep(0.50, 0.80, cloudField)
                    * smoothstep(0.04, 0.28, y)
                    * smoothstep(0.95, 0.56, y);

    vec2 toSun = normalize(sunPos - uv + vec2(1e-4));
    float cSun = fbm2(cloudUV + toSun * 0.08 + vec2(warp * 0.52, warp * 0.16));
    float cloudLit = clamp(0.54 + (c1 - cSun) * 2.4 + exp(-sunDist * 2.4) * 0.38, 0.0, 1.0);

    vec3 cloudShadow = mix(midCol * 0.80, vec3(0.60, 0.72, 0.86), 0.5);
    vec3 cloudBright = mix(vec3(0.91, 0.94, 0.97), vec3(0.97, 0.92, 0.82), exp(-sunDist * 1.8));
    vec3 cloudCol = mix(cloudShadow, cloudBright, cloudLit);
    sky = mix(sky, cloudCol, cloudMask * cloudGain);
  }

  return sky;
}

vec3 baseDaylightSky(vec2 uv) {
  return evalDaylightSky(
    uv,
    vec2(0.80, 0.16),
    vec3(0.15, 0.38, 0.74),
    vec3(0.44, 0.66, 0.88),
    vec3(0.84, 0.85, 0.83),
    0.40,
    1.0
  );
}

// 白昼微弱高空亮星（模拟平流层晴空偶见的金星/一等亮星针点）
vec3 daylightBrightStars(vec2 uv, float gain) {
  float y = clamp(uv.y / 0.80, 0.0, 1.0);
  float topMask = smoothstep(0.68, 0.06, y);
  if (topMask <= 0.001 || gain <= 0.001) return vec3(0.0);
  vec2 p = aspectOffset(uv, vec2(0.5, 0.45));
  vec3 s = starLayer(p, 22.0, 0.08, 19.0, 0.5);
  return s * topMask * gain;
}

void finishOutput(vec3 hdr) {
  vec3 mapped = acesToneMapping(max(hdr, 0.0));
  mapped = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
  outColor = vec4(mapped, 1.0);
}
`;

// ============================================================================
// 场景 1: 行星轨道（蓝金气态巨行星，构图上抬适配落地窗与地板倒影）
// ============================================================================
const SHADER_PLANET_ORBIT = `${GLSL_COMMON}

void main() {
  vec2 uv = vTexCoord;
  // 行星场景：最快星空移动速度（模拟快速公转）
  vec2 starOffset = vec2(sin(uTime * 0.15) * 0.08, cos(uTime * 0.12) * 0.08);
  if (uDaylight > 0.5) {
    // 晴昼平流层蔚蓝天穹 + 左上方偏暖日光散射
    vec3 sky = evalDaylightSky(
      uv,
      vec2(0.18, 0.14),
      vec3(0.13, 0.36, 0.72),
      vec3(0.41, 0.64, 0.87),
      vec3(0.83, 0.85, 0.84),
      0.36,
      0.90
    );
    sky += daylightBrightStars(uv + starOffset * 0.25, 0.20);

    vec2 planetPos = vec2(0.74, 0.51);
    vec2 off = aspectOffset(uv, planetPos);
    float d = length(off);
    float pr = 0.325;
    float pxAA = 1.5 / max(1.0, uResolution.y);
    // 与夜间保持一致的左上偏前太阳光向，让行星呈现清晰立体的白昼月相/弯月明暗面
    vec3 sunDir = normalize(vec3(-0.62, -0.48, 0.42));

    // 行星外层天青大气散射薄晕（向阳边呈现洁白冰蓝弧光）
    if (d < pr + 0.14) {
      float atmDist = max(0.0, d - pr);
      float atmFade = exp(-atmDist / 0.032) * smoothstep(0.14, 0.0, atmDist);
      vec2 dir2 = off / max(d, 1e-4);
      float sunSide = smoothstep(-0.35, 0.78, dot(dir2, normalize(sunDir.xy)));
      vec3 atmGlow = mix(vec3(0.48, 0.72, 0.96), vec3(0.92, 0.96, 1.00), sunSide);
      sky += atmGlow * atmFade * (0.06 + 0.30 * sunSide);
    }

    float mask = smoothstep(pr + pxAA, pr - pxAA, d);
    if (mask > 0.0001) {
      vec2 local = off / pr;
      float sz = sqrt(max(0.0, 1.0 - min(dot(local, local), 0.9999)));
      vec3 normal = normalize(vec3(local, sz));

      float ct = cos(0.28), st = sin(0.28);
      vec3 pN = vec3(normal.x * ct - normal.y * st, normal.x * st + normal.y * ct, normal.z);
      float latBand = pN.y;

      float windSpeed = 0.55 + 0.45 * (1.0 - abs(latBand));
      float rot = uTime * 0.042 * windSpeed;
      float cr = cos(rot), sr = sin(rot);
      vec3 rotP = vec3(pN.x * cr + pN.z * sr, pN.y, -pN.x * sr + pN.z * cr);

      float swirl = fbm3(rotP * 3.4 + vec3(0.0, uTime * 0.012, 0.0)) - 0.5;
      float bandCoord = latBand * 5.3 + swirl * 0.85;
      float bandWave = 0.5 + 0.5 * sin(bandCoord * PI);
      float zoneFlow = fbm3(vec3(rotP.x * 1.6, bandCoord * 0.9, rotP.z * 1.6));
      float cloudDetail = fbm3(rotP * 5.8 + vec3(swirl * 1.1, -swirl * 0.6, 0.0));

      vec3 stormCenter = normalize(vec3(0.42, -0.25, 0.87));
      float stormD = length((rotP - stormCenter) * vec3(0.85, 1.85, 0.85));
      float storm = exp(-stormD * stormD * 28.0);

      // 白昼高空下的高雅气态巨行星配色：暖琥珀香槟赤道 + 群青钢蓝中纬 + 银蓝极冠 + 杏铜风暴眼
      vec3 eqCol = vec3(0.92, 0.77, 0.56);
      vec3 midCol = vec3(0.32, 0.54, 0.82);
      vec3 poleCol = vec3(0.64, 0.78, 0.92);
      vec3 baseBand = mix(eqCol, midCol, smoothstep(0.06, 0.72, abs(latBand)));
      baseBand = mix(baseBand, poleCol, smoothstep(0.66, 0.98, abs(latBand)));
      baseBand = mix(baseBand, vec3(0.92, 0.62, 0.40), storm * 0.58);
      vec3 cloudColor = baseBand * (0.68 + bandWave * 0.16 + zoneFlow * 0.16 + cloudDetail * 0.12);

      float sunAmount = dot(normal, sunDir);
      float diffuse = max(sunAmount, 0.0);
      float cloudNoise = (cloudDetail - 0.5) * 0.14;
      float terminator = smoothstep(-0.22, 0.32, sunAmount + cloudNoise);

      // 物理白昼光学：行星暗面被地球前向天光自然“填蓝”（类似白天看月亮暗面融入蓝天），
      // 亮面以清晰饱和的云带纹理突出于天穹之前，晨昏线带有微妙的暖金大气过渡
      float limb = pow(max(sz, 1e-4), 0.30);
      float rimFactor = max(1.0 - clamp(sz, 0.0, 1.0), 0.0);
      float rimLight = rimFactor * rimFactor * rimFactor * smoothstep(-0.18, 0.65, sunAmount);
      float duskBand = smoothstep(0.28, 0.0, abs(sunAmount));

      vec3 shadowTint = mix(sky * 0.90, sky * 0.76 + vec3(0.03, 0.07, 0.14), 0.60);
      vec3 dayLit = cloudColor * (0.34 + diffuse * 0.72) * (0.76 + 0.24 * limb);
      dayLit += vec3(0.14, 0.08, 0.03) * duskBand * 0.42;
      dayLit += vec3(0.62, 0.84, 1.00) * rimLight * 0.44;
      vec3 planetAtm = mix(shadowTint, mix(dayLit, sky, 0.10), terminator);

      float visMask = mask * mix(0.38, 0.97, smoothstep(-0.26, 0.22, sunAmount));
      sky = mix(sky, planetAtm, visMask);
    }

    // 几缕前景高空薄卷云轻轻掠过行星下方，增强远景巨行星的宏大尺度感
    float fgCloud = fbm2(vec2(uv.x * 3.1 + uTime * 0.011, uv.y * 6.5 + 1.8));
    float fgMask = smoothstep(0.60, 0.86, fgCloud) * smoothstep(0.45, 0.78, uv.y) * smoothstep(0.84, 0.72, uv.y);
    sky = mix(sky, vec3(0.92, 0.94, 0.97), fgMask * 0.32);

    outColor = vec4(softRollDaylight(sky), 1.0);
    return;
  }

  vec3 color = renderStarfield(uv + starOffset, 0.82, 0.50);
  vec2 planetPos = vec2(0.74, 0.52);
  vec2 offset = aspectOffset(uv, planetPos);
  float dist = length(offset);
  float pr = 0.325;
  float atmScale = 0.075;
  float pxAA = 1.5 / max(1.0, uResolution.y);
  vec3 sunDir = normalize(vec3(-0.60, -0.50, 0.38));

  if (dist < pr + atmScale * 2.5) {
    float atmDist = max(0.0, dist - pr);
    float atmFade = exp(-atmDist / (atmScale * 0.48)) * smoothstep(atmScale * 2.5, 0.0, atmDist);
    vec2 dir2 = offset / max(dist, 1e-4);
    float sunSide = smoothstep(-0.52, 0.72, dot(dir2, normalize(sunDir.xy)));
    vec3 atmCol = mix(vec3(0.26, 0.52, 0.94), vec3(0.46, 0.76, 1.00), sunSide);
    color += atmCol * atmFade * (0.16 + 0.66 * sunSide);
  }

  float mask = smoothstep(pr + pxAA, pr - pxAA, dist);
  if (mask > 0.0001) {
    vec2 local = offset / pr;
    float sphereZ = sqrt(max(0.0, 1.0 - min(dot(local, local), 0.9999)));
    vec3 normal = normalize(vec3(local, sphereZ));

    float ct = cos(0.28), st = sin(0.28);
    vec3 pNormal = vec3(normal.x * ct - normal.y * st, normal.x * st + normal.y * ct, normal.z);
    float latBand = pNormal.y;

    float windSpeed = 0.55 + 0.45 * (1.0 - abs(latBand));
    float rotAngle = uTime * 0.045 * windSpeed;
    float cr = cos(rotAngle), sr = sin(rotAngle);
    vec3 rotP = vec3(pNormal.x * cr + pNormal.z * sr, pNormal.y, -pNormal.x * sr + pNormal.z * cr);

    float swirl = fbm3(rotP * 3.4 + vec3(0.0, uTime * 0.012, 0.0)) - 0.5;
    float bandCoord = latBand * 5.3 + swirl * 0.85;
    float bandWave = 0.5 + 0.5 * sin(bandCoord * PI);
    float zoneFlow = fbm3(vec3(rotP.x * 1.6, bandCoord * 0.9, rotP.z * 1.6));
    float cloudDetail = fbm3(rotP * 5.8 + vec3(swirl * 1.1, -swirl * 0.6, 0.0));

    vec3 stormCenter = normalize(vec3(0.42, -0.25, 0.87));
    float stormD = length((rotP - stormCenter) * vec3(0.85, 1.85, 0.85));
    float storm = exp(-stormD * stormD * 28.0);

    vec3 equatorCol = vec3(0.92, 0.78, 0.58);
    vec3 midCol = vec3(0.42, 0.62, 0.86);
    vec3 poleCol = vec3(0.76, 0.84, 0.94);
    vec3 baseBand = mix(equatorCol, midCol, smoothstep(0.05, 0.72, abs(latBand)));
    baseBand = mix(baseBand, poleCol, smoothstep(0.68, 0.98, abs(latBand)));
    baseBand = mix(baseBand, vec3(0.95, 0.69, 0.46), storm * 0.45);
    vec3 cloudColor = baseBand * (0.66 + bandWave * 0.17 + zoneFlow * 0.24 + cloudDetail * 0.18);

    float sunAmount = dot(normal, sunDir);
    float diffuse = max(sunAmount, 0.0);
    float ambient = 0.10;
    float cloudNoise = (cloudDetail - 0.5) * 0.16;
    float termW = 0.26 + abs(cloudNoise) * 0.10;
    float terminator = smoothstep(-termW, termW, sunAmount + cloudNoise);

    float limb = pow(max(sphereZ, 1e-4), 0.34);
    float rimFactor = max(1.0 - clamp(sphereZ, 0.0, 1.0), 0.0);
    float rimLight = rimFactor * rimFactor * rimFactor * smoothstep(-0.2, 0.6, sunAmount);

    float innerGlow = 0.20 * (1.0 - terminator);
    vec3 innerColor = mix(vec3(0.24, 0.17, 0.11), vec3(0.35, 0.23, 0.14), abs(latBand));

    vec3 dayColor = cloudColor * (ambient + diffuse * 0.88) * (0.65 + 0.35 * limb);
    vec3 nightColor = cloudColor * ambient * 0.52 + innerColor * innerGlow * 0.42;
    vec3 litColor = mix(nightColor, dayColor, terminator);

    float duskBand = smoothstep(termW + 0.12, 0.0, abs(sunAmount));
    litColor += vec3(0.14, 0.09, 0.05) * duskBand * 0.55;
    litColor += vec3(0.38, 0.68, 1.00) * rimLight * 0.42;

    color = mix(color, litColor, mask);
  }

  finishOutput(color);
}
`;

// ============================================================================
// 场景 2: 恒星日冕（3D 临边昏暗沸腾光球 + 黑子谱斑 + 流线盔状日冕 + 磁拱日珥）
// ============================================================================
const SHADER_STELLAR_CORONA = `${GLSL_COMMON}

void main() {
  vec2 uv = vTexCoord;
  // 恒星场景：最慢星空移动速度（几乎静态但能感觉到缓慢移动）
  vec2 starOffset = vec2(sin(uTime * 0.04) * 0.08, cos(uTime * 0.03) * 0.08);
  if (uDaylight > 0.5) {
    // 白昼恒星观测模式（太阳观测站高空光学滤镜 + 冰晶 22° 彩虹日晕 + 真实恒星沸腾光球）
    vec2 starPos = vec2(0.50, 0.41);
    vec3 sky = evalDaylightSky(
      uv,
      starPos,
      vec3(0.11, 0.30, 0.64),
      vec3(0.35, 0.57, 0.82),
      vec3(0.84, 0.81, 0.74),
      0.30,
      0.22
    );

    vec2 off = aspectOffset(uv, starPos);
    float d = length(off);
    float sr = 0.165;
    float pxAA = 1.5 / max(1.0, uResolution.y);
    float rNorm = d / sr;
    float ang = safeAtan(off.y, off.x);

    // 1. 高空卷云冰晶折射 22° 彩虹日晕 + 幻日（Sundog）+ 水平光柱
    float rRing = exp(-pow((d - 0.318) / 0.013, 2.0));
    float gRing = exp(-pow((d - 0.330) / 0.015, 2.0));
    float bRing = exp(-pow((d - 0.344) / 0.019, 2.0));
    vec3 prismHalo = vec3(rRing * 1.08, gRing * 0.92, bRing * 0.86) * 0.28;
    // 22° 内侧暗区（真实冰晶最小偏向角物理效应：晕圈内侧略微沉静，让彩虹圈更清晰）
    float alexanderDark = smoothstep(0.19, 0.285, d) * smoothstep(0.322, 0.295, d);
    sky *= (1.0 - alexanderDark * 0.14);
    // 左右对称幻日与上切弧
    float dogL = exp(-length((off - vec2(-0.328, 0.0)) * vec2(1.0, 2.3)) * 16.0);
    float dogR = exp(-length((off - vec2(0.328, 0.0)) * vec2(1.0, 2.3)) * 16.0);
    float upperArc = exp(-pow((d - 0.332) / 0.017, 2.0)) * smoothstep(-0.55, -0.96, off.y / max(d, 1e-4));
    vec3 sundogs = vec3(1.00, 0.90, 0.72) * (dogL + dogR) * 0.34
                 + vec3(1.00, 0.93, 0.80) * upperArc * 0.24;
    // 轻微水平幻日环与十字镜头眩光
    float parhelic = exp(-abs(off.y) * 48.0) * exp(-d * 2.4) * 0.11;
    float sunCross = (exp(-abs(off.y) * 36.0) * exp(-abs(off.x) * 3.6)
                    + exp(-abs(off.x) * 36.0) * exp(-abs(off.y) * 4.0)) * 0.14;

    // 2. 柔金白昼日冕流线与大气散射内晕
    if (d > sr * 0.88 && d < sr * 4.4) {
      float outR = max(0.0, rNorm - 1.0);
      vec2 dir2 = off / max(d, 1e-4);
      float logR = log(max(rNorm, 0.95));
      float s1 = ridged3(vec3(dir2 * 2.8, logR * 0.85 - uTime * 0.065));
      float rays = pow(max(s1, 1e-4), 1.55);
      float eqWeight = pow(max(abs(dir2.x), 1e-4), 1.25);
      float radialDecay = exp(-outR * mix(2.2, 1.35, eqWeight)) / (1.0 + outR * 1.8);
      float innerHalo = exp(-outR * 5.0) * 0.44;
      float outerFade = smoothstep(4.4, 3.2, rNorm);
      vec3 coronaCol = mix(vec3(1.00, 0.90, 0.68), vec3(0.98, 0.64, 0.28), clamp(outR * 0.45, 0.0, 1.0));
      sky += coronaCol * (innerHalo + rays * radialDecay * 0.56) * outerFade;
    }

    // 3. 3 条清晰可见的白昼磁拱日珥（金橙色氢阿尔法滤镜透视感）
    if (d > sr * 0.92 && d < sr * 1.75) {
      float archTwist = fbm2(off * 11.0 + vec2(uTime * 0.10, -uTime * 0.07)) - 0.5;
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float baseAng = fi * 2.094 + 0.52 + uTime * 0.010 * (i == 1 ? -1.0 : 1.0);
        float halfSpan = 0.22 + 0.06 * fract(sin(fi * 19.1) * 37.3);
        float archH = sr * (0.20 + 0.18 * fract(sin(fi * 29.7) * 17.3));
        float da = safeAtan(sin(ang - baseAng), cos(ang - baseAng));
        if (abs(da) < halfSpan * 1.25) {
          float u = da / halfSpan;
          float archProfile = max(0.0, 1.0 - u * u);
          float targetR = sr * 0.99 + archH * pow(max(archProfile, 1e-4), 0.72) + archTwist * 0.03 * archProfile;
          float dArc = abs(d - targetR);
          float strand = exp(-(dArc * dArc) / (0.0085 * 0.0085));
          float endFade = smoothstep(1.20, 0.78, abs(u));
          sky = mix(sky, vec3(1.00, 0.60, 0.20), clamp(strand * endFade * 0.72, 0.0, 0.78));
        }
      }
    }

    sky += prismHalo + sundogs + vec3(1.00, 0.95, 0.85) * (parhelic + sunCross);

    // 4. 恒星沸腾光球本体（透过白昼减光观测窗清晰可见临边昏暗、米粒对流与黑子）
    float starMask = smoothstep(sr + pxAA, sr - pxAA, d);
    if (starMask > 0.0001) {
      vec2 local = off / sr;
      float mu = sqrt(max(0.0, 1.0 - min(dot(local, local), 0.9999)));
      vec3 normal = normalize(vec3(local, mu));
      vec3 pN = vec3(normal.x * 0.985 - normal.y * 0.174, normal.x * 0.174 + normal.y * 0.985, normal.z);
      float rot = uTime * 0.045;
      vec3 rotP = vec3(pN.x * cos(rot) + pN.z * sin(rot), pN.y, -pN.x * sin(rot) + pN.z * cos(rot));

      vec3 boil = vec3(0.0, uTime * 0.05, -uTime * 0.036);
      float gran1 = ridged3(rotP * 11.0 + boil);
      float gran2 = fbm3(rotP * 20.0 - boil * 1.2);
      float granulation = gran1 * 0.65 + gran2 * 0.35;

      float activeBelt = exp(-pow((abs(rotP.y) - 0.24) * 4.2, 2.0));
      float spotField = fbm3(rotP * 6.8 + vec3(2.3, 0.7, 5.1));
      float umbra = smoothstep(0.70, 0.80, spotField) * activeBelt;
      float penumbra = smoothstep(0.62, 0.72, spotField) * activeBelt * (1.0 - umbra);

      float limbDark = pow(max(mu, 1e-4), 0.50);
      // 暖象牙金核 -> 耀金中盘 -> 琥珀橙红临边，确保表面沸腾纹理与黑子在白昼下依旧纤毫毕现
      vec3 rimAmber = vec3(0.92, 0.44, 0.12);
      vec3 midGold = vec3(0.99, 0.78, 0.36);
      vec3 coreWhite = vec3(1.00, 0.96, 0.84);
      vec3 photoCol = mix(rimAmber, midGold, smoothstep(0.05, 0.64, limbDark));
      photoCol = mix(photoCol, coreWhite, smoothstep(0.58, 0.99, limbDark));
      photoCol *= (0.78 + 0.28 * granulation);
      photoCol *= (1.0 - penumbra * 0.36 - umbra * 0.70);

      // 细微色球红金亮边
      float chromoRim = pow(max(1.0 - mu, 0.0), 3.8);
      photoCol = mix(photoCol, vec3(0.98, 0.38, 0.12), chromoRim * 0.55);

      sky = mix(sky, photoCol, starMask);
    }

    outColor = vec4(softRollDaylight(sky), 1.0);
    return;
  }

  vec3 color = renderStarfield(uv + starOffset, 0.48, 0.16);
  vec2 starPos = vec2(0.50, 0.41);
  vec2 offset = aspectOffset(uv, starPos);
  float dist = length(offset);
  float sr = 0.185;
  float pxAA = 1.5 / max(1.0, uResolution.y);
  float rNorm = dist / sr;
  float ang = safeAtan(offset.y, offset.x);

  if (dist > sr * 0.86 && dist < sr * 4.8) {
    float outR = max(0.0, rNorm - 1.0);
    vec2 dir2 = offset / max(dist, 1e-4);
    float eqWeight = pow(max(abs(dir2.x), 1e-4), 1.35);
    float logR = log(max(rNorm, 0.95));

    float s1 = ridged3(vec3(dir2 * 2.9, logR * 0.85 - uTime * 0.075));
    float s2 = ridged3(vec3(dir2 * 6.4 + vec2(2.1, -1.4), logR * 1.4 - uTime * 0.13));
    float rays = pow(max(s1 * 0.66 + s2 * 0.46, 1e-4), 1.65);

    float radialDecay = exp(-outR * mix(2.35, 1.32, eqWeight)) / (1.0 + outR * 2.0);
    float innerHalo = exp(-outR * 5.0) * 1.35;
    float outerVeil = (1.0 / (1.0 + outR * outR * 5.2)) * 0.22;

    vec3 innerCol = blackbody(0.84 - min(outR * 0.34, 0.42));
    vec3 outerCol = mix(vec3(1.0, 0.54, 0.20), vec3(0.44, 0.62, 0.92), smoothstep(0.6, 2.8, outR));

    float outerFade = smoothstep(4.8, 3.5, rNorm);
    color += innerCol * (innerHalo + rays * radialDecay * 1.58) * outerFade;
    color += outerCol * outerVeil * (0.65 + 0.55 * s1) * outerFade;
  }

  if (dist > sr * 0.92 && dist < sr * 2.0) {
    float plasmaTurb = ridged3(vec3(offset * 16.0, uTime * 0.22));
    float archTwist = fbm2(offset * 12.0 + vec2(uTime * 0.12, -uTime * 0.08)) - 0.5;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float dirSign = (i == 0 || i == 2 || i == 4) ? 1.0 : -1.0;
      float baseAng = fi * 1.0472 + 0.38 + sin(fi * 2.7) * 0.26 + uTime * 0.012 * dirSign;
      float halfSpan = 0.18 + 0.08 * fract(sin(fi * 17.3) * 43.1);
      float archH = sr * (0.19 + 0.23 * fract(sin(fi * 31.7) * 19.3))
                  * (0.88 + 0.12 * sin(uTime * (0.42 + fi * 0.11) + fi * 1.9));

      float da = safeAtan(sin(ang - baseAng), cos(ang - baseAng));
      if (abs(da) < halfSpan * 1.3) {
        float u = da / halfSpan;
        float archProfile = max(0.0, 1.0 - u * u);
        float targetR = sr * 0.985 + archH * pow(max(archProfile, 1e-4), 0.72) + archTwist * 0.036 * archProfile;
        float dArc = abs(dist - targetR);
        float thickness = mix(0.012, 0.005, archProfile);
        float strand = exp(-(dArc * dArc) / (thickness * thickness));
        float endFade = smoothstep(1.22, 0.80, abs(u));
        float hNorm = clamp((dist - sr) / max(archH, 0.01), 0.0, 1.0);
        vec3 promCol = mix(vec3(1.0, 0.82, 0.38), vec3(0.96, 0.24, 0.07), pow(max(hNorm, 1e-4), 0.85));
        color += promCol * strand * endFade * (0.52 + 0.72 * plasmaTurb) * 0.92;
      }
    }
  }

  float starMask = smoothstep(sr + pxAA, sr - pxAA, dist);
  if (starMask > 0.0001) {
    vec2 local = offset / sr;
    float mu = sqrt(max(0.0, 1.0 - min(dot(local, local), 0.9999)));
    vec3 normal = normalize(vec3(local, mu));

    vec3 pN = vec3(normal.x * 0.985 - normal.y * 0.174, normal.x * 0.174 + normal.y * 0.985, normal.z);
    float rot = uTime * 0.052;
    vec3 rotP = vec3(pN.x * cos(rot) + pN.z * sin(rot), pN.y, -pN.x * sin(rot) + pN.z * cos(rot));

    vec3 boil = vec3(0.0, uTime * 0.055, -uTime * 0.04);
    float macro = fbm3(rotP * 4.2 + boil * 0.4);
    float gran1 = ridged3(rotP * 11.5 + boil + vec3(macro * 0.75));
    float gran2 = fbm3(rotP * 22.0 - boil * 1.3);
    float granulation = gran1 * 0.66 + gran2 * 0.34;

    float activeBelt = exp(-pow((abs(rotP.y) - 0.24) * 4.2, 2.0));
    float spotField = fbm3(rotP * 6.8 + vec3(2.3, 0.7, 5.1));
    float umbra = smoothstep(0.69, 0.79, spotField) * activeBelt;
    float penumbra = smoothstep(0.61, 0.71, spotField) * activeBelt * (1.0 - umbra);
    float faculae = smoothstep(0.54, 0.63, spotField) * (1.0 - smoothstep(0.63, 0.69, spotField)) * activeBelt;

    float limbDark = pow(max(mu, 1e-4), 0.48);
    float temp = 0.45 + 0.45 * limbDark + (granulation - 0.52) * 0.25 + faculae * 0.15;
    temp -= penumbra * 0.26 + umbra * 0.48;

    vec3 photoCol = blackbody(temp) * (0.72 + 1.16 * limbDark) * (0.82 + 0.36 * granulation);
    photoCol *= (1.0 - penumbra * 0.42 - umbra * 0.78);

    float chromoRim = pow(max(1.0 - mu, 0.0), 4.2);
    photoCol += vec3(1.0, 0.32, 0.10) * chromoRim * (0.75 + 0.45 * gran1);

    color = mix(color, photoCol, starMask);
  }

  finishOutput(color);
}
`;

// ============================================================================
// 场景 3: 小行星带（土星状丝绸条纹扁球巨行星 + 多缝双投影土星环 + 刻面棱角 3D 碎岩）
// ============================================================================
const SHADER_ASTEROID_BELT = `${GLSL_COMMON}

const float SATURN_OBLATE = 0.905;
const float RING_SIN = 0.335;
const float RING_COS = 0.9422;

// 土星光环光学密度与分带配色（C 暗纱环、B 致密亮金环、卡西尼缝、A 银金环、恩克缝）
vec4 saturnRingProfile(float r) {
  if (r < 1.24 || r > 2.48) return vec4(0.0);

  // 高频微环纹（模拟无数同心冰粒细环）
  float micro1 = 0.5 + 0.5 * sin(r * 135.0 + sin(r * 28.0) * 1.4);
  float micro2 = 0.5 + 0.5 * sin(r * 290.0 - cos(r * 42.0) * 1.1);
  float ringlets = 0.68 + 0.22 * micro1 + 0.14 * micro2;

  // C 环（1.24 ~ 1.52）：半透明冷褐薄纱环
  float cBand = smoothstep(1.24, 1.30, r) * (1.0 - smoothstep(1.49, 1.53, r));
  // B 环（1.52 ~ 1.96）：最宽最明亮的丝绸奶油金主环
  float bBand = smoothstep(1.50, 1.54, r) * (1.0 - smoothstep(1.94, 1.975, r));
  float bMod = 0.82 + 0.22 * sin((r - 1.52) * 34.0) + 0.12 * cos((r - 1.52) * 82.0);
  // 卡西尼缝（1.96 ~ 2.06）：深邃清晰的暗缝
  float cassini = 1.0 - 0.94 * smoothstep(1.945, 1.975, r) * (1.0 - smoothstep(2.045, 2.075, r));
  // A 环（2.05 ~ 2.45）：温润淡银金外环
  float aBand = smoothstep(2.04, 2.08, r) * (1.0 - smoothstep(2.42, 2.48, r));
  // 恩克缝（~2.33）：A 环外缘一道极纤细的环缝
  float encke = 1.0 - 0.88 * exp(-pow((r - 2.33) / 0.012, 2.0));

  float alpha = cBand * 0.24 * ringlets
              + bBand * 0.88 * clamp(bMod, 0.55, 1.15) * ringlets
              + aBand * 0.62 * encke * ringlets;
  alpha = clamp(alpha * cassini, 0.0, 0.94);

  vec3 cCol = vec3(0.52, 0.47, 0.42);
  vec3 bCol = mix(vec3(0.86, 0.77, 0.61), vec3(0.98, 0.93, 0.81), clamp(micro1 * 0.7 + bMod * 0.3, 0.0, 1.0));
  vec3 aCol = mix(vec3(0.75, 0.71, 0.65), vec3(0.88, 0.84, 0.76), micro2);

  vec3 col = cCol * cBand + bCol * bBand + aCol * aBand;
  float wSum = max(cBand + bBand + aBand, 1e-4);
  col /= wSum;
  return vec4(col, alpha);
}

// 采样土星环（带精确 3D 行星本影投射与前向冰晶散射）
vec4 evalSaturnRing(vec2 dTilted, float pr, vec3 sunTilted) {
  float ringZ = dTilted.y * (RING_COS / RING_SIN);
  vec3 p3 = vec3(dTilted.x, dTilted.y, ringZ);
  float r = length(p3) / pr;
  vec4 prof = saturnRingProfile(r);
  if (prof.a < 0.002) return vec4(0.0);

  // 精确 3D 行星本影遮挡：光线从环点沿太阳方向回溯，判断是否穿过扁球体行星
  float shadow = 1.0;
  float tClosest = dot(-p3, sunTilted);
  if (tClosest > 0.0) {
    vec3 closest = p3 + sunTilted * tClosest;
    vec3 scaled = vec3(closest.x, closest.y / SATURN_OBLATE, closest.z);
    float dPerp = length(scaled) / pr;
    shadow = smoothstep(0.96, 1.045, dPerp);
  }

  // 轻微冰晶星辉闪烁 + 暗影区极弱的土星漫反射暖底光
  float sparkle = 0.92 + 0.14 * sin(r * 210.0 + dTilted.x * 18.0);
  vec3 litCol = prof.rgb * sparkle * mix(vec3(0.045, 0.042, 0.052), vec3(1.06, 0.99, 0.89), shadow);
  return vec4(litCol, prof.a);
}

// 优化后的 3D 棱角多面体翻滚碎岩（清晰刻面、坑洼肌理、向阳冷暖高光 + 土星反射暖补光）
void asteroidFieldLayer(
  inout vec3 color,
  vec2 bandP,
  float scale,
  float speed,
  float spread,
  float maxRad,
  float depthFade,
  float seed,
  vec2 rockTex,
  vec3 sunDir,
  vec3 bounceDir
) {
  vec2 gp = vec2(bandP.x + uTime * speed, bandP.y) * scale;
  vec2 id = floor(gp);
  vec2 gv = fract(gp) - 0.5;

  vec3 h1 = hash32(id + seed);
  vec3 h2 = hash32(id + seed + 57.3);
  vec3 h3 = hash32(id + seed + 131.7);

  float cellY = (id.y + 0.5) / scale;
  float beltProb = exp(-(cellY * cellY) / (spread * spread));
  if (h1.z > beltProb * 0.82) return;

  vec2 jitter = (h1.xy - 0.5) * 0.40;
  vec2 d = gv - jitter;
  float spin = h2.x * TAU + uTime * (h2.y - 0.5) * 0.72;
  vec2 rd = rot2(spin) * d;

  // 1. 刚性碎岩多面轮廓 + 粗粝凸起碎砾边缘（参考硬质小行星实拍剪影）
  float aspect = mix(0.66, 1.42, h2.z);
  vec2 shaped = vec2(rd.x / aspect, rd.y);
  float rBase = maxRad * mix(0.38, 0.96, pow(max(h3.y, 1e-4), 1.45));
  vec2 n2 = shaped / max(rBase, 1e-4);

  float polyDist = 0.0;
  vec2 edgeNormal = vec2(1.0, 0.0);
  for (int k = 0; k < 6; k++) {
    float fk = float(k);
    float angJitter = fract(sin(fk * 19.7 + h2.x * 37.3 + h1.y * 13.1) * 43.7) * 0.52;
    float angK = (fk + angJitter) * (TAU / 6.0) + h1.x * TAU;
    vec2 dirK = vec2(cos(angK), sin(angK));
    float cutScale = 0.74 + 0.36 * fract(sin(fk * 41.3 + h3.x * 23.9 + h2.z * 11.7) * 29.3);
    float dK = dot(shaped, dirK) / (rBase * cutScale);
    if (dK > polyDist) {
      polyDist = dK;
      edgeNormal = dirK;
    }
  }
  float chip = (fbm2(n2 * 3.0 + h1.z * 11.0) - 0.5) * 0.22
             + (noise2(n2 * 7.5 - h2.y * 9.0) - 0.5) * 0.08;
  float dist = polyDist + chip;
  float pxAA = 0.75 / max(1.0, uResolution.y) * scale / max(rBase, 1e-3);

  float mask = smoothstep(1.0 + pxAA, 1.0 - pxAA, dist);
  if (mask > 0.001) {
    // 2. 块状 3D 岩体宏观法线（多面体切面与粗砾岩体隆起结合，既有块面感又有立体弧度）
    float z1 = 99.0;
    float z2 = 99.0;
    vec3 fNorm1 = vec3(0.0, 0.0, 1.0);
    vec3 fNorm2 = vec3(0.0, 0.0, 1.0);
    for (int f = 0; f < 5; f++) {
      float ff = float(f);
      float fAng = ff * 1.2566 + h2.y * TAU + fract(sin(ff * 27.1 + h1.z * 19.3) * 53.1) * 0.65;
      float tilt = (f == 0) ? 0.22 : (0.58 + 0.50 * fract(sin(ff * 13.7 + h3.y * 31.7) * 41.9));
      vec2 g = vec2(cos(fAng), sin(fAng)) * tilt;
      float offsetZ = (f == 0) ? 0.84 : (0.86 + 0.24 * fract(sin(ff * 37.9 + h2.x * 17.3) * 29.7));
      float zPlane = offsetZ - dot(n2, g);
      vec3 pNorm = normalize(vec3(g, 1.0));
      if (zPlane < z1) {
        z2 = z1;
        fNorm2 = fNorm1;
        z1 = zPlane;
        fNorm1 = pNorm;
      } else if (zPlane < z2) {
        z2 = zPlane;
        fNorm2 = pNorm;
      }
    }
    float creaseBlend = 0.5 * (1.0 - smoothstep(0.0, 0.04, z2 - z1));
    vec3 facetN = normalize(mix(fNorm1, fNorm2, creaseBlend));
    float nzMacro = sqrt(max(0.0, 1.0 - min(dot(n2, n2) * 0.68, 0.96)));
    vec3 macroN = normalize(mix(facetN, normalize(vec3(n2 * 0.85, max(nzMacro, 0.25))), 0.36));
    float rimBevel = smoothstep(0.78, 0.99, polyDist);
    macroN = normalize(mix(macroN, normalize(vec3(edgeNormal * 1.15, 0.42)), rimBevel * 0.65));

  // 3. 简洁自然的坑洼撞击凹坑（3 处大小错落、边缘略微不规则的凹坑，有明确受光面与背阴阴影）
  //    (已抽取为单函数共用，避免昼夜分支重复展开导致 FXC 编译缓慢)
  vec2 craterGrad = vec2(0.0);
    float craterDepth = 0.0;
    for (int c = 0; c < 3; c++) {
      float fc = float(c);
      float cAng = fc * 2.094 + h3.x * TAU + fract(sin(fc * 23.1 + h1.y * 17.7) * 41.3) * 0.65;
      float cOff = 0.16 + 0.44 * fract(sin(fc * 31.9 + h2.z * 19.1) * 37.7);
      vec2 cPos = vec2(cos(cAng), sin(cAng)) * cOff;
      float cRad = (c == 0 ? 0.30 : 0.18) + 0.12 * fract(sin(fc * 47.3 + h1.x * 29.3) * 59.1);
      vec2 cd = n2 - cPos;
      float cl = length(cd);
      float dc = cl / cRad + (noise2(n2 * 4.2 + fc * 7.0) - 0.5) * 0.22;
      if (dc < 1.22 && cl > 1e-4) {
        vec2 cDir = cd / cl;
        float inBowl = smoothstep(1.0, 0.58, dc);
        float rimBump = exp(-pow((dc - 0.94) / 0.16, 2.0));
        craterGrad += cDir * (-1.30 * dc * inBowl + 0.55 * rimBump);
        craterDepth = max(craterDepth, (1.0 - dc * dc) * inBowl);
      }
    }

    // 4. 简洁岩体高低起伏法线（有限差分 FBM 岩面，无密集球状凸起）
    vec2 ruv = n2 * 3.6 + h1.xy * 13.0;
    float hC = fbm2(ruv) * 0.65 + fbm2(ruv * 2.1 + 4.3) * 0.35;
    float hX = fbm2(ruv + vec2(0.08, 0.0)) * 0.65 + fbm2((ruv + vec2(0.08, 0.0)) * 2.1 + 4.3) * 0.35;
    float hY = fbm2(ruv + vec2(0.0, 0.08)) * 0.65 + fbm2((ruv + vec2(0.0, 0.08)) * 2.1 + 4.3) * 0.35;
    vec2 rockSlope = vec2(hC - hX, hC - hY) * 7.5;

    vec3 localN = normalize(vec3(
      macroN.xy + craterGrad * 0.85 + rockSlope,
      max(macroN.z - craterDepth * 0.16, 0.18)
    ));
    vec3 worldN = normalize(vec3(rot2(-spin) * localN.xy, localN.z));

    // 5. 简洁哑光灰岩色阶（深灰玄武岩 / 浅灰硅酸盐岩，坑底自然压暗）
    vec3 cDarkGray = vec3(0.20, 0.21, 0.23);
    vec3 cMidGray = vec3(0.40, 0.41, 0.43);
    vec3 cWarmGray = vec3(0.36, 0.34, 0.31);
    vec3 albedo = mix(cDarkGray, cMidGray, h1.x);
    albedo = mix(albedo, cWarmGray, h2.z * 0.32);

    float surfaceVar = 0.72 + 0.52 * hC;
    albedo *= clamp(surfaceVar * (1.0 - craterDepth * 0.46), 0.18, 1.25);

    // 6. 太空硬朗明暗交界线光照（昼夜共用同一函数体：白昼自动融合天光冷蓝环境补光与高对比暖日光）
    float ndl = max(dot(worldN, sunDir), 0.0);
    float terminator = smoothstep(0.0, 0.07, ndl) * pow(max(ndl, 1e-4), 0.85);
    float saturnBounce = max(dot(worldN, bounceDir), 0.0) * 0.08;

    vec3 lit;
    if (uDaylight > 0.5) {
      vec3 skyAmb = vec3(0.46, 0.62, 0.82);
      vec3 sunWarm = vec3(1.06, 0.99, 0.88);
      vec3 dayAlbedo = mix(vec3(0.26, 0.28, 0.32), vec3(0.56, 0.55, 0.53), h1.x);
      dayAlbedo = mix(dayAlbedo, vec3(0.54, 0.49, 0.43), h2.z * 0.35);
      dayAlbedo *= clamp(surfaceVar * (1.0 - craterDepth * 0.44), 0.24, 1.25);
      lit = dayAlbedo * (skyAmb * 0.48 + sunWarm * terminator * 1.18)
          + dayAlbedo * vec3(0.98, 0.88, 0.72) * saturnBounce * 1.4;
      // 远景碎岩自然受高空大气空气透视，近景碎岩棱角锐利立体
      lit = mix(vec3(0.52, 0.70, 0.88), clamp(lit, 0.0, 1.0), mix(0.42, 0.96, depthFade));
    } else {
      lit = albedo * (0.018 + terminator * 1.15)
          + albedo * vec3(0.95, 0.84, 0.68) * saturnBounce;
      lit = mix(vec3(0.03, 0.04, 0.06), lit, depthFade);
    }
    color = mix(color, lit, mask);
  }
}

void main() {
  vec2 uv = vTexCoord;
  bool isDay = uDaylight > 0.5;
  // 小行星场景：中等星空移动速度（介于行星与恒星之间）
  vec2 starOffset = vec2(sin(uTime * 0.09) * 0.08, cos(uTime * 0.07) * 0.08);

  vec3 color;
  if (isDay) {
    color = evalDaylightSky(
      uv,
      vec2(0.14, 0.16),
      vec3(0.13, 0.36, 0.72),
      vec3(0.41, 0.64, 0.86),
      vec3(0.84, 0.83, 0.80),
      0.28,
      0.82
    );
    color += daylightBrightStars(uv + starOffset * 0.25, 0.18);
  } else {
    color = renderStarfield(uv + starOffset, 0.86, 0.32);
  }

  vec2 p = aspectOffset(uv, vec2(0.50, 0.44));
  vec2 bandP = rot2(0.28) * p;
  // 星空/尘带使用带偏移的坐标，行星/环形保持原 p 坐标
  vec2 starBandP = rot2(0.28) * aspectOffset(uv + starOffset, vec2(0.50, 0.44));
  vec3 sunDir = normalize(vec3(-0.74, -0.34, 0.58));

  // 全视口平滑渐变黄道尘带与微岩层（无任何硬边斜切截断）
  float beltFade = smoothstep(0.92, 0.18, abs(starBandP.y));
  vec2 rockTex = vec2(0.5);
  if (beltFade > 0.002) {
    float beltCore = exp(-starBandP.y * starBandP.y * 16.0);
    float beltWide = exp(-starBandP.y * starBandP.y * 2.8);
    float dust1 = fbm2(vec2(starBandP.x * 2.5 + uTime * 0.010, starBandP.y * 7.5));
    float dust2 = fbm2(vec2(starBandP.x * 6.0 + uTime * 0.018, starBandP.y * 14.0 + 3.1));
    if (isDay) {
      vec3 iceDust = mix(vec3(0.84, 0.92, 0.99), vec3(1.00, 0.95, 0.85), smoothstep(0.32, 0.76, dust1));
      float dustMask = (beltWide * 0.15 + beltCore * (0.24 + 0.34 * dust2)) * smoothstep(0.26, 0.76, dust1) * beltFade;
      color = mix(color, iceDust, clamp(dustMask, 0.0, 0.46));
    } else {
      vec3 dustCol = mix(vec3(0.08, 0.12, 0.20), vec3(0.28, 0.22, 0.15), smoothstep(0.34, 0.78, dust1));
      color += dustCol * (beltWide * 0.34 + beltCore * (0.44 + 0.64 * dust2)) * (0.45 + 0.65 * dust1) * beltFade;
    }
  }

  vec2 saturnCenter = vec2(0.65, 0.43);
  vec2 dOff = aspectOffset(uv, saturnCenter);
  vec3 bounceDir = normalize(vec3(-dOff.x, -dOff.y, 0.35));

  // 2. 主视觉核心：土星状扁球丝绸云带巨行星 + 多缝双投影光环（昼夜共用 3D 几何与精确双投影）
  float axialTilt = 0.33; // ~19° 经典土星倾角
  vec2 dTilted = rot2(axialTilt) * dOff;
  float pr = 0.195;
  float pxAA = 1.5 / max(1.0, uResolution.y);
  vec3 sunTilted = normalize(vec3(rot2(axialTilt) * sunDir.xy, sunDir.z));
  // 环平面单位法线（在 dTilted 屏下坐标中，北极指向 -Y 且朝相机倾斜 ~19.5°）
  vec3 ringNormal = vec3(0.0, -RING_COS, RING_SIN);

  // 2a. 后半土星环（dTilted.y < 0，穿过行星后方，承接行星本影）
  if (dTilted.y < 0.0) {
    vec4 backRing = evalSaturnRing(dTilted, pr, sunTilted);
    if (backRing.a > 0.001) {
      if (isDay) {
        vec3 dayRingCol = mix(color * 0.84, clamp(backRing.rgb * 1.08 + vec3(0.06, 0.08, 0.10), 0.0, 1.0), 0.88);
        color = mix(color, dayRingCol, backRing.a * 0.88);
      } else {
        color = mix(color, backRing.rgb, backRing.a);
      }
    }
  }

  // 2b. 土星微弱暖金大气外晕
  vec2 ell = vec2(dTilted.x, dTilted.y / SATURN_OBLATE) / pr;
  float ellDist = length(ell);
  if (ellDist < 1.16) {
    float atm = exp(-max(0.0, ellDist - 1.0) * 24.0);
    float sunSide = smoothstep(-0.35, 0.78, dot(ell / max(ellDist, 1e-4), normalize(sunTilted.xy)));
    color += (isDay ? vec3(0.98, 0.94, 0.84) : vec3(0.88, 0.78, 0.58)) * atm * sunSide * 0.22;
  }

  // 2c. 土星扁球本体（丝绸奶油金与暖褐纬向条带 + 卡西尼极冠青灰 + 光环投影！）
  float saturnMask = smoothstep(1.0 + pxAA / pr, 1.0 - pxAA / pr, ellDist);
  if (saturnMask > 0.0001) {
    float sz = sqrt(max(0.0, 1.0 - min(ellDist * ellDist, 0.9999)));
    vec3 normal = normalize(vec3(ell.x, ell.y / SATURN_OBLATE, sz));

    // 将表面法线旋转回土星自转轴坐标（考虑北极向相机倾斜 19.5°，呈现优雅的弧形纬线）
    vec3 pEq = vec3(
      normal.x,
      normal.y * RING_COS - normal.z * RING_SIN,
      normal.y * RING_SIN + normal.z * RING_COS
    );
    float lat = clamp(-pEq.y, -1.0, 1.0); // +1 为北极（上方），-1 为南极（下方）

    // 土星高速差分自转（赤道急流略快）
    float rot = uTime * (0.042 + 0.025 * (1.0 - abs(lat)));
    float cr = cos(rot), sr = sin(rot);
    vec3 rotP = vec3(pEq.x * cr + pEq.z * sr, pEq.y, -pEq.x * sr + pEq.z * cr);

    // 丝绸状平行云带：多频率纬向条带 + 极柔丝状湍流 + 一道标志性中纬急流波纹
    float shear = fbm3(vec3(rotP.x * 2.2, lat * 6.5, rotP.z * 2.2)) - 0.5;
    float fineHaze = fbm3(vec3(rotP.x * 4.8, lat * 15.0 + shear * 1.2, rotP.z * 4.8));
    float ribbonWave = sin(safeAtan(rotP.z, rotP.x) * 10.0 + uTime * 0.25) * exp(-pow((lat - 0.36) * 9.0, 2.0)) * 0.032;

    float latW = lat + shear * 0.055 + ribbonWave;
    float b1 = 0.5 + 0.5 * sin(latW * 16.0);
    float b2 = 0.5 + 0.5 * sin(latW * 38.0 + 1.1);
    float b3 = 0.5 + 0.5 * cos(latW * 74.0 - 0.5);

    // 真实卡西尼土星色阶：明亮香槟奶油赤道 -> 温润赭石/浅棕中纬 -> 柔和橄榄灰高纬 -> 淡蓝灰北极冠
    vec3 colEq    = vec3(0.96, 0.89, 0.72);
    vec3 colTrop  = vec3(0.84, 0.72, 0.52);
    vec3 colMid   = vec3(0.73, 0.63, 0.48);
    vec3 colHigh  = vec3(0.58, 0.56, 0.52);
    vec3 colPolar = vec3(0.42, 0.53, 0.62);

    float aLat = abs(latW);
    vec3 bandCol = mix(colEq, colTrop, smoothstep(0.06, 0.32, aLat));
    bandCol = mix(bandCol, colMid, smoothstep(0.28, 0.62, aLat));
    bandCol = mix(bandCol, colHigh, smoothstep(0.58, 0.84, aLat));
    // 北极（上方）略带卡西尼著名的冷青蓝极地涡旋色调
    bandCol = mix(bandCol, colPolar, smoothstep(0.74, 0.96, latW) * 0.78);

    // 细密丝绸条纹对比调制
    float stripeMod = 0.84 + 0.12 * b1 + 0.08 * b2 + 0.05 * b3 + (fineHaze - 0.5) * 0.14;
    // 赤道云带微亮突出
    float eqBright = exp(-latW * latW * 32.0) * 0.12;
    vec3 albedo = bandCol * (stripeMod + eqBright);

    // 精确 3D 土星环投射在行星云层上的条纹阴影（连卡西尼缝透光也清晰可见！）
    vec3 surfP = vec3(dTilted.x, dTilted.y, sz * pr);
    float ringShadow = 1.0;
    float denom = dot(sunTilted, ringNormal);
    if (abs(denom) > 1e-4) {
      float tRing = -dot(surfP, ringNormal) / denom;
      if (tRing > 0.0) {
        vec3 hitRing = surfP + sunTilted * tRing;
        float rHit = length(hitRing) / pr;
        vec4 shProf = saturnRingProfile(rHit);
        ringShadow = 1.0 - shProf.a * (isDay ? 0.64 : 0.80);
      }
    }

    // 柔软的氨云大气光照（临边微柔暗 + 暖金向阳散射边）
    float ndl = dot(normal, sunTilted);
    float term = smoothstep(-0.20, 0.24, ndl);
    float diffuse = max(ndl, 0.0);
    float limb = pow(max(sz, 1e-4), 0.30);
    float rim = pow(max(1.0 - sz, 0.0), 3.0) * smoothstep(-0.15, 0.65, ndl);

    if (isDay) {
      // 白昼：暗面自然融入蓝天并保留轻微剪影，亮面保留清晰条带、环影与天青空气透视
      vec3 dayNightCol = mix(color * 0.90, color * 0.78 + vec3(0.05, 0.07, 0.12), 0.55);
      vec3 dayLitCol = albedo * (0.34 + diffuse * 0.82 * ringShadow) * (0.76 + 0.24 * limb)
                     + vec3(0.98, 0.91, 0.76) * rim * 0.34;
      vec3 saturnDay = mix(dayNightCol, mix(dayLitCol, color, 0.10), term);
      float vis = saturnMask * mix(0.36, 0.97, smoothstep(-0.24, 0.22, ndl));
      color = mix(color, saturnDay, vis);
    } else {
      // 夜间：环反射回行星暗面的极淡暖金“环照光（Ringshine）”
      vec3 nightCol = albedo * vec3(0.055, 0.058, 0.072) + albedo * vec3(0.09, 0.075, 0.055) * smoothstep(0.0, -0.5, lat);
      vec3 dayCol = albedo * vec3(1.04, 0.98, 0.90) * (0.08 + diffuse * 0.94 * ringShadow) * (0.68 + 0.32 * limb);
      vec3 saturnCol = mix(nightCol, dayCol, term);
      saturnCol += vec3(0.95, 0.84, 0.64) * rim * 0.34;
      color = mix(color, saturnCol, saturnMask);
    }
  }

  // 2d. 前半土星环（dTilted.y >= 0，横跨在土星赤道前方）
  if (dTilted.y >= 0.0) {
    vec4 frontRing = evalSaturnRing(dTilted, pr, sunTilted);
    if (frontRing.a > 0.001) {
      if (isDay) {
        vec3 dayRingCol = mix(color * 0.84, clamp(frontRing.rgb * 1.10 + vec3(0.06, 0.08, 0.10), 0.0, 1.0), 0.90);
        color = mix(color, dayRingCol, frontRing.a * 0.92);
      } else {
        color = mix(color, frontRing.rgb, frontRing.a);
      }
    }
  }

  // 3. 中景与前景 3D 翻滚碎岩（叠画在远景行星与光环之上，z 序在最前层，仅调用一次 4 层避免冗余编译开销）
  if (beltFade > 0.002) {
    asteroidFieldLayer(color, starBandP, 24.0, 0.010, 0.34, 0.22, 0.50, 13.0, rockTex, sunDir, bounceDir);
    asteroidFieldLayer(color, starBandP, 14.5, 0.018, 0.29, 0.24, 0.68, 53.0, rockTex, sunDir, bounceDir);
    asteroidFieldLayer(color, starBandP, 11.2, 0.026, 0.24, 0.22, 0.86, 107.0, rockTex, sunDir, bounceDir);
    asteroidFieldLayer(color, starBandP, 6.2,  0.044, 0.18, 0.22, 1.00, 223.0, rockTex, sunDir, bounceDir);
  }

  // 4. 4 枚远距测绘航标脉冲微光
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    vec2 bp = vec2(fract(0.16 + fi * 0.24 + uTime * 0.007) * 1.6 - 0.8, (hash12(vec2(fi, 9.1)) - 0.5) * 0.20);
    float d = length(bandP - bp);
    if (d < 0.05) {
      float cyc = fract(uTime * 0.38 + fi * 0.27);
      float pulse = exp(-pow((cyc - 0.08) * 32.0, 2.0)) + exp(-pow((cyc - 0.19) * 36.0, 2.0)) * 0.7;
      vec3 bCol = (i == 0 || i == 2)
        ? (isDay ? vec3(1.00, 0.84, 0.42) : vec3(0.96, 0.74, 0.34))
        : (isDay ? vec3(0.78, 0.95, 1.00) : vec3(0.44, 0.84, 1.00));
      color += bCol * (exp(-d * d / 0.000016) + exp(-d * d / 0.00024) * 0.42) * (0.14 + (isDay ? 0.68 : 1.10) * pulse);
    }
  }

  if (isDay) {
    outColor = vec4(softRollDaylight(color), 1.0);
  } else {
    finishOutput(color);
  }
}
`;

// ============================================================================
// 场景 4: 星云深处（辐射吹蚀电离空腔 + 金色电离锋面暗尘柱 + 年轻 O/B 星团）
// ============================================================================
const SHADER_NEBULA_CORE = `${GLSL_COMMON}

vec2 nebWarp(vec2 p) {
  vec2 q = vec2(
    fbm2(p + vec2(0.0, uTime * 0.012)),
    fbm2(p + vec2(5.2, 1.3 - uTime * 0.010))
  );
  vec2 r = vec2(
    fbm2(p + 1.5 * q + vec2(1.7, 9.2)),
    fbm2(p + 1.5 * q + vec2(8.3, 2.8))
  );
  return r - 0.5;
}

float pillarDensity(vec2 p, vec2 warp, float rCore) {
  float cavityWall = smoothstep(0.20, 0.68, rCore);
  float ang = safeAtan(p.y, p.x);
  float a1 = safeAtan(sin(ang - 2.32), cos(ang - 2.32));
  float a2 = safeAtan(sin(ang - 0.68), cos(ang - 0.68));
  float a3 = safeAtan(sin(ang + 1.18), cos(ang + 1.18));
  float arms = exp(-a1 * a1 * 4.8) * 0.56 + exp(-a2 * a2 * 6.0) * 0.50 + exp(-a3 * a3 * 7.2) * 0.36;

  float n1 = fbm2((p + warp * 0.40) * 2.8 + vec2(1.4, -0.8));
  float n2 = fbm2((p + warp * 0.24) * 6.2 - vec2(uTime * 0.004, 0.0));
  float ridge = n1 * 0.72 + n2 * 0.28;
  return smoothstep(0.45, 0.75, ridge * (0.68 + 0.52 * cavityWall + arms * 0.46) - exp(-rCore * rCore * 8.5) * 0.34);
}

void main() {
  vec2 uv = vTexCoord;
  if (uDaylight > 0.5) {
    // 白昼星云空腔：平流层深蓝与晨曦微紫交界 + 清晰高饱和电离空腔 + 立体背光暗尘柱与金色电离亮边 + 钻石级星团
    vec3 sky = evalDaylightSky(
      uv,
      vec2(0.50, 0.40),
      vec3(0.12, 0.27, 0.58),
      vec3(0.36, 0.54, 0.80),
      vec3(0.84, 0.79, 0.78),
      0.20,
      0.32
    );
    sky += daylightBrightStars(uv, 0.26);

    vec2 corePos = vec2(0.50, 0.41);
    vec2 p = aspectOffset(uv, corePos) * 1.50;
    float rCore = length(p);

    vec2 w = nebWarp(p * 1.35);
    vec2 wp = p + w * 0.26;
    float gasBase = fbm2(wp * 2.4 + vec2(uTime * 0.005, -uTime * 0.004));
    float gasFila = fbm2(wp * 5.6 - vec2(uTime * 0.007, uTime * 0.004));
    float gasRidge = ridged3(vec3(wp * 3.8, uTime * 0.012));

    float outerEnv = exp(-rCore * rCore * 1.50);
    float cavityCore = exp(-rCore * rCore * 4.8);
    float shellRing = exp(-pow(rCore - 0.37, 2.0) * 6.4);

    // 1. 晴昼霓虹虹彩气体层次：清澈海蓝青电离泻湖 + 暖珊瑚琥珀壳层 + 深鸢尾紫云幕
    vec3 lagCol = mix(vec3(0.18, 0.64, 0.84), vec3(0.76, 0.95, 0.99), gasFila);
    vec3 shellCol = mix(vec3(0.88, 0.38, 0.48), vec3(0.98, 0.68, 0.34), smoothstep(0.28, 0.78, gasRidge));
    vec3 veilCol = vec3(0.38, 0.30, 0.66);

    sky = mix(sky, veilCol, smoothstep(0.26, 0.78, gasBase) * outerEnv * 0.50);
    sky = mix(sky, lagCol, cavityCore * (0.38 + 0.52 * gasBase) * 0.72);
    sky = mix(sky, shellCol, shellRing * (0.32 + 0.68 * gasRidge) * 0.74);

    // 2. 立体背光暗尘云柱（在晴昼天光下呈现清晰深靛蓝紫剪影 + 明亮香槟金电离亮边）
    float dust = pillarDensity(p, w, rCore) * smoothstep(1.08, 0.16, rCore);
    vec2 toCore = -p / max(rCore, 1e-3);
    float dustInward = pillarDensity(p + toCore * 0.032, w, max(0.0, rCore - 0.032)) * smoothstep(1.08, 0.16, rCore);
    float ionRim = clamp((dust - dustInward) * 3.2, 0.0, 1.0) * exp(-rCore * 1.45);

    vec3 pillarShadow = mix(vec3(0.14, 0.20, 0.38), vec3(0.28, 0.22, 0.42), gasBase);
    sky = mix(sky, pillarShadow, pow(max(dust, 1e-4), 1.05) * 0.78);
    vec3 rimCol = mix(vec3(1.00, 0.68, 0.30), vec3(1.00, 0.94, 0.76), ionRim);
    sky += rimCol * ionRim * (0.56 + 0.44 * gasRidge);

    // 3. 中心年轻 O/B 型超亮星团（白昼仍可见的钻石级锐利星点与十字星芒）
    float dustAtten = mix(1.0, 0.28, dust);
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec3 h = hash32(vec2(fi * 3.7 + 1.1, fi * 7.3 + 2.9));
      float rad = 0.05 + pow(max(h.x, 1e-4), 1.25) * 0.34;
      float a = h.y * TAU;
      vec2 dp = p - vec2(cos(a), sin(a)) * rad;
      float d = length(dp);
      if (d < 0.12) {
        float twinkle = 0.88 + 0.12 * sin(uTime * (0.6 + h.z * 0.8) + fi * 2.1);
        float lum = mix(0.42, 0.92, pow(max(1.0 - h.x, 1e-4), 1.4)) * dustAtten * twinkle;
        float core = exp(-d * d / 0.000018) * 1.2;
        float halo = exp(-d * d / 0.00012) * 0.28;
        vec2 rp = rot2(0.18) * dp;
        float spikes = (exp(-abs(rp.y) * 280.0) * exp(-abs(rp.x) * 48.0)
                      + exp(-abs(rp.x) * 280.0) * exp(-abs(rp.y) * 48.0)) * (i < 4 ? 0.58 : 0.22);
        vec3 sCol = mix(vec3(0.90, 0.96, 1.00), vec3(1.00, 0.96, 0.84), h.z);
        sky += sCol * (core + halo + spikes) * lum;
      }
    }

    outColor = vec4(softRollDaylight(sky), 1.0);
    return;
  }

  // 星云场景：Z轴旋转星空移动（模拟星云缓慢自转）
  vec2 starOffset = vec2(cos(uTime * 0.030) * 0.06, sin(uTime * 0.030) * 0.06);
  vec3 color = renderStarfield(uv + starOffset, 0.86, 0.16);
  vec2 corePos = vec2(0.50, 0.41);
  // 适度缩小星云主体，使整团星云与暗尘柱舒展在中央落地窗内、四周留有深空星场呼吸感
  vec2 p = aspectOffset(uv, corePos) * 1.55;
  float rCore = length(p);

  vec2 w = nebWarp(p * 1.35);
  vec2 wp = p + w * 0.26;

  float gasBase = fbm2(wp * 2.4 + vec2(uTime * 0.005, -uTime * 0.004));
  float gasFila = fbm2(wp * 5.6 - vec2(uTime * 0.007, uTime * 0.004));
  float gasRidge = ridged3(vec3(wp * 3.8, uTime * 0.012));

  // 克制的径向包络与饱和色彩对比（彻底避免中央叠加过曝成一片白光）
  float outerEnv = exp(-rCore * rCore * 1.65);
  float cavityCore = exp(-rCore * rCore * 5.2);
  float shellRing = exp(-pow(rCore - 0.36, 2.0) * 6.8);

  // 核心深邃青蓝 [OIII] 电离泻湖
  vec3 oiiiCol = mix(vec3(0.05, 0.22, 0.44), vec3(0.18, 0.56, 0.78), gasFila);
  // 壳层赤铜玫瑰与琥珀金 H-alpha/[SII] 气脊
  vec3 haCol = mix(vec3(0.42, 0.09, 0.18), vec3(0.84, 0.36, 0.14), smoothstep(0.28, 0.76, gasRidge));
  // 外围深靛紫星云丝缕
  vec3 veilCol = vec3(0.10, 0.07, 0.22);

  vec3 nebula = veilCol * smoothstep(0.26, 0.78, gasBase) * outerEnv * 0.65
              + oiiiCol * cavityCore * (0.28 + 0.55 * gasBase) * 0.72
              + haCol * shellRing * (0.26 + 0.72 * gasRidge) * 0.68
              + vec3(0.26, 0.52, 0.82) * exp(-rCore * 4.5) * 0.18;

  // 立体分子暗尘柱：深邃剪影 + 锐利纤细的金色光电离亮边（宇宙悬崖层次）
  float dust = pillarDensity(p, w, rCore) * smoothstep(1.05, 0.18, rCore);
  vec2 toCore = -p / max(rCore, 1e-3);
  float dustInward = pillarDensity(p + toCore * 0.032, w, max(0.0, rCore - 0.032)) * smoothstep(1.05, 0.18, rCore);
  float ionRim = clamp((dust - dustInward) * 3.2, 0.0, 1.0) * exp(-rCore * 1.55);

  float trans = mix(1.0, 0.07, pow(max(dust, 1e-4), 1.10));
  color = color * trans + nebula * trans;

  vec3 rimCol = mix(vec3(0.92, 0.44, 0.16), vec3(1.00, 0.80, 0.46), ionRim);
  color += vec3(0.020, 0.009, 0.015) * dust * outerEnv + rimCol * ionRim * (0.42 + 0.38 * gasRidge);

  // 年轻 O/B 型疏散星团：针尖级锐利恒星核 + 纤细十字星芒（取消宽大白雾光晕，彻底杜绝洗白）
  float dustAtten = mix(1.0, 0.20, dust);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    vec3 h = hash32(vec2(fi * 3.7 + 1.1, fi * 7.3 + 2.9));
    float rad = 0.05 + pow(max(h.x, 1e-4), 1.25) * 0.36;
    float a = h.y * TAU;
    vec2 dp = p - vec2(cos(a), sin(a)) * rad;
    float d = length(dp);

    if (d < 0.14) {
      vec3 sCol = blackbody(mix(0.84, 1.00, h.z) - dust * 0.22);
      float twinkle = 0.88 + 0.12 * sin(uTime * (0.6 + h.z * 0.8) + fi * 2.1);
      float lum = mix(0.28, 0.72, pow(max(1.0 - h.x, 1e-4), 1.5)) * dustAtten * twinkle;

      float core = exp(-d * d / 0.000012) * 1.45;
      float halo = exp(-d * d / 0.00006) * 0.28;
      float spikes = 0.0;
      if (i < 4) {
        vec2 rp = rot2(0.18) * dp;
        spikes = (exp(-abs(rp.y) * 340.0) * exp(-abs(rp.x) * 60.0)
                + exp(-abs(rp.x) * 340.0) * exp(-abs(rp.y) * 60.0)) * 0.62;
      }
      color += sCol * (core + halo + spikes) * lum;
    }
  }

  // 修复3：低频恒星闪光（偶发30%概率，亮度20-50倍，白蓝色调，四尖星芒形状）
  // 用 floor(uTime / 12.0) 控制生成周期，每12秒才有一次30%概率出现
  float flashSlot = floor(uTime / 12.0);
  vec3 flashHash = hash32(vec2(flashSlot * 17.3 + 5.1, flashSlot * 31.7 + 2.9));
  if (flashHash.x > 0.70) { // 30% 概率出现闪光
    float flashPosA = flashHash.z * TAU;
    float flashRad = 0.05 + flashHash.y * 0.30;
    vec2 flashPos = p - vec2(cos(flashPosA), sin(flashPosA)) * flashRad;
    float flashDist = length(flashPos);

    // 白蓝色调：vec3(0.80, 0.90, 1.00) 到 vec3(1.00, 1.00, 1.00)
    vec3 flashCol = mix(vec3(0.80, 0.90, 1.00), vec3(1.00, 1.00, 1.00), flashHash.y);

    // 亮度峰值：普通恒星的 20-50 倍
    float flashLum = mix(20.0, 50.0, pow(max(flashHash.z, 1e-4), 1.4)) * dustAtten;

    // 四尖星芒形状（参考 L982-989 的 spikes 实现）
    float flashSize = (0.00004 + flashHash.y * 0.00009);
    float core = exp(-flashDist * flashDist / flashSize);
    float spikes = (exp(-abs(flashPos.y) * 90.0) * exp(-abs(flashPos.x) * 14.0)
                  + exp(-abs(flashPos.x) * 90.0) * exp(-abs(flashPos.y) * 14.0)) * 0.32;

    // 闪光衰减：0.5秒内升到峰值，然后 pow 曲线平滑归零（T_MAX=10秒时恰好=0）
    float t_in_slot = fract(uTime / 12.0) * 12.0;
    float T_MAX = 10.0;
    float rise = min(t_in_slot * 2.0, 1.0);
    float fade = pow(max(1.0 - t_in_slot / T_MAX, 0.0), 1.5);
    float envelope = rise * fade;

    color += flashCol * (core + spikes) * flashLum * envelope;
  }

  finishOutput(color);
}
`;

// ============================================================================
// 场景 5: 黑洞视界（纯数学 36 步史瓦西零测地线 + 循环外相对论多普勒吸积盘）
// ============================================================================
const SHADER_EVENT_HORIZON = `${GLSL_COMMON}

vec3 sampleSky3D(vec3 dir) {
  dir = normalize(dir);
  vec3 galDir = vec3(dir.x * 0.92 - dir.y * 0.39, dir.x * 0.39 + dir.y * 0.92, dir.z);
  float galBand = exp(-galDir.y * galDir.y * 14.0);
  float galCloud = fbm3(galDir * 3.4 + vec3(1.2, 0.4, 2.1));
  vec3 sky = vec3(0.003, 0.005, 0.011)
           + mix(vec3(0.042, 0.064, 0.108), vec3(0.095, 0.072, 0.054), galCloud) * galBand * galCloud * 0.72;

  for (int layer = 0; layer < 2; layer++) {
    float sc = (layer == 0) ? 42.0 : 86.0;
    vec3 gp = dir * sc;
    vec3 id = floor(gp);
    vec3 f = fract(gp) - 0.5;
    vec3 h = hash33(id + float(layer) * 71.0);
    if (h.x < ((layer == 0) ? 0.12 : 0.15)) {
      vec3 c = (hash33(id + 17.3 + float(layer) * 31.0) - 0.5) * 0.62;
      float d = length(f - c);
      float rad = mix(0.048, 0.12, h.y * h.y);
      float b = exp(-d * d / (rad * rad * 0.28));
      float mag = mix(0.35, 1.45, h.z * h.z) * ((layer == 0) ? 1.0 : 0.52);
      sky += starTint(fract(h.x * 37.1 + h.y * 13.7)) * b * mag;
    }
  }
  return sky;
}

vec4 shadeAccretionDisk(vec3 hitPos, vec3 rayDir, float diskInner, float diskOuter) {
  float r = length(hitPos.xz);
  if (r < diskInner || r > diskOuter) return vec4(0.0);

  float u = (r - diskInner) / (diskOuter - diskInner);
  float angle = safeAtan(hitPos.z, hitPos.x);

  // 差分开普勒旋流 + 无周期摩尔纹的宽带有机等离子流丝（按掠射角自动限带抑制混叠）
  float omega = 0.68 + 1.55 * pow(max(diskInner / max(r, 0.1), 1e-4), 1.05);
  float spiral1 = angle - uTime * omega * 0.56 + log(max(r / diskInner, 1.0)) * 4.2;
  float spiral2 = angle * 2.0 - uTime * omega * 0.80 + log(max(r / diskInner, 1.0)) * 6.4;

  // 随径向距离与光线掠射角平滑衰减高频，彻底消除大倾角与远景处的环形摩尔纹
  float grazingDamp = smoothstep(0.04, 0.32, abs(rayDir.y));
  float distDamp = smoothstep(10.8, 3.2, r);
  float detailMix = grazingDamp * (0.45 + 0.55 * distDamp);

  vec3 sc1 = vec3(cos(spiral1) * 2.1, sin(spiral1) * 2.1, r * 0.42);
  vec3 sc2 = vec3(cos(spiral2) * 3.2, sin(spiral2) * 3.2, r * 0.72);
  float filament = fbm3(sc1);
  float clump = mix(0.5, fbm3(sc2), detailMix);

  // 最外层动态波纹边界：柔和起伏的等离子流丝外缘
  float outerUndulate = (filament - 0.5) * 0.24 + (clump - 0.5) * 0.14;

  float edgeOuter = smoothstep(1.06, 0.84, u + outerUndulate);
  float outerMask = smoothstep(diskOuter, diskOuter * 0.84, r);
  float radialFade = smoothstep(0.0, 0.05, u) * edgeOuter * outerMask * pow(max(1.0 - u * 0.56, 1e-4), 0.48);

  // 宽带有机螺旋等离子流束（无高频正弦同心环，彻底消灭摩尔纹）
  float streams = smoothstep(0.20, 0.82, filament * 0.64 + clump * 0.36);
  float outerContrast = mix(0.42 + 0.68 * streams, 0.24 + 1.05 * streams, smoothstep(0.28, 0.80, u));
  float density = radialFade * outerContrast;

  vec3 tangent = normalize(vec3(-hitPos.z, 0.0, hitPos.x));
  float beta = clamp(sqrt(0.5 / max(r, 1.0)) * 0.82, 0.0, 0.58);
  float vDotSight = dot(tangent, -normalize(rayDir));
  float doppler = 1.0 / (sqrt(1.0 - beta * beta) * (1.0 - beta * vDotSight));
  float beaming = clamp(pow(max(doppler, 0.1), 2.05), 0.36, 2.65);

  // 内层炽白金 -> 中层琥珀金 -> 最外层熔铜金橙（不过曝洗白）
  float temp = pow(max(1.0 - u * 0.74, 0.05), 0.68) * 0.60 + 0.20;
  temp = clamp(temp + (doppler - 1.0) * 0.22 + (clump - 0.5) * 0.14, 0.16, 0.96);

  float innerHot = exp(-u * 10.5) * 0.65;
  vec3 diskCol = blackbody(temp) * (0.60 + innerHot) * beaming;
  return vec4(diskCol * density * 1.15, clamp(density * 0.92, 0.0, 0.96));
}

void main() {
  vec2 uv = vTexCoord;
  vec2 p = rot2(-0.19) * aspectOffset(uv, vec2(0.50, 0.41));

  // 近景黑洞视距：既贴近视界又能完整展现外层高速旋转的等离子流丝与色阶层次
  float camDist = 12.4;
  float pitch = 0.185;
  vec3 ro = vec3(0.0, camDist * sin(pitch), camDist * cos(pitch));
  vec3 forward = normalize(-ro);
  vec3 right = normalize(cross(forward, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, forward);
  vec3 rd = normalize(forward * 1.24 + right * p.x + up * (-p.y));

  // 白昼黑洞视界：真 3D 史瓦西光线弯曲 + 晴昼全食式深钴天穹透镜扭曲 + 高亮白金琥珀吸积盘
  bool isDay = uDaylight > 0.5;
  float tMid = dot(-ro, rd);
  float b2 = max(0.0, dot(ro, ro) - tMid * tMid);
  float pLen = length(p);

  if (b2 > 11.8 * 11.8) {
    vec2 defl = -p * (0.036 / max(pLen * pLen, 0.025));
    if (isDay) {
      // 白昼弱场引力透镜：让远方高空云层与天穹渐变随黑洞引力轻微弧向弯曲
      vec2 lensedUv = clamp(uv + rot2(0.19) * defl * 0.48, vec2(0.001), vec2(0.999));
      vec3 dayBg = evalDaylightSky(
        lensedUv,
        vec2(0.50, 0.41),
        vec3(0.10, 0.24, 0.52),
        vec3(0.32, 0.50, 0.74),
        vec3(0.84, 0.79, 0.70),
        0.34,
        0.26
      );
      dayBg += daylightBrightStars(lensedUv, 0.28);
      dayBg += vec3(0.98, 0.82, 0.58) * exp(-pLen * 3.4) * 0.10;
      outColor = vec4(softRollDaylight(dayBg), 1.0);
      return;
    }
    vec3 fastDir = normalize(rd + right * defl.x + up * (-defl.y));
    float driftXf = sin(uTime * 0.018) * 0.04;
    float driftYf = cos(uTime * 0.018) * 0.04;
    fastDir = normalize(fastDir + vec3(driftXf, driftYf, 0.0));
    vec3 bgFast = sampleSky3D(fastDir) + vec3(0.88, 0.56, 0.28) * exp(-pLen * 3.8) * 0.048;
    finishOutput(bgFast);
    return;
  }

  // 解析推进至包围球入口后再做 56 步纯向量测地线积分（昼夜共用真物理光线弯曲与相对论吸积盘）
  float tEnter = max(0.0, tMid - sqrt(max(0.0, 13.0 * 13.0 - b2)));
  vec3 pos = ro + rd * tEnter;
  vec3 vel = rd;
  vec3 L = cross(pos, vel);
  float h2 = dot(L, L);

  float diskInner = 2.35;
  float diskOuter = 10.40;

  bool captured = false;
  bool hasHit1 = false;
  bool hasHit2 = false;
  vec3 hit1 = vec3(0.0), vel1 = vel;
  vec3 hit2 = vec3(0.0), vel2 = vel;
  float minR = camDist;
  float totalBend = 0.0;

  for (int i = 0; i < 56; i++) {
    float r = length(pos);
    minR = min(minR, r);
    if (r < 1.03) {
      captured = true;
      break;
    }
    if (r > 14.2 && dot(pos, vel) > 0.0) {
      break;
    }

    // 步长平滑精细，确保穿越前后盘无积分阶梯波纹
    float dt = clamp(r * 0.115, 0.08, 0.78);

    float r2 = max(r * r, 0.25);
    vec3 acc = -1.5 * h2 * pos / (r2 * r2 * r);
    vec3 prevPos = pos;
    vec3 prevVel = vel;
    vel = normalize(vel + acc * dt);
    pos += (prevVel + vel) * (0.5 * dt);
    totalBend += length(vel - prevVel);

    if (prevPos.y * pos.y <= 0.0 && abs(prevPos.y - pos.y) > 1e-6) {
      float frac = abs(prevPos.y) / (abs(prevPos.y) + abs(pos.y));
      vec3 hit = mix(prevPos, pos, frac);
      float hr = length(hit.xz);
      if (hr >= diskInner * 0.96 && hr <= diskOuter * 1.04) {
        if (!hasHit1) {
          hasHit1 = true;
          hit1 = hit;
          vel1 = vel;
        } else if (!hasHit2) {
          hasHit2 = true;
          hit2 = hit;
          vel2 = vel;
        }
      }
    }
  }

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  if (hasHit1) {
    vec4 s1 = shadeAccretionDisk(hit1, vel1, diskInner, diskOuter);
    accumLight += s1.rgb;
    transmittance *= (1.0 - clamp(s1.a * 1.08, 0.0, 0.96));
  }
  if (hasHit2 && transmittance > 0.03) {
    vec4 s2 = shadeAccretionDisk(hit2, vel2, diskInner, diskOuter);
    accumLight += transmittance * s2.rgb;
    transmittance *= (1.0 - clamp(s2.a * 1.02, 0.0, 0.94));
  }

  if (!captured && minR < 2.30) {
    float photonRing = exp(-pow((minR - 1.53) / 0.18, 2.0)) * smoothstep(0.65, 2.2, totalBend);
    float asym = 0.76 + 0.48 * smoothstep(0.35, -0.35, p.x);
    float outerFade = smoothstep(2.3, 1.8, minR);
    accumLight += transmittance * vec3(1.00, 0.90, 0.72) * photonRing * asym * 1.25 * outerFade;
  }

  if (isDay) {
    // 将光线偏折量映射回白昼天穹坐标，真实呈现黑洞周围天空与卷云的爱因斯坦环弯曲畸变
    vec3 deltaVel = vel - rd;
    vec2 bendOffset = vec2(dot(deltaVel, right), -dot(deltaVel, up)) * 0.24;
    vec2 lensedUv = clamp(uv + rot2(0.19) * bendOffset, vec2(0.001), vec2(0.999));

    vec3 daySky = evalDaylightSky(
      lensedUv,
      vec2(0.50, 0.41),
      vec3(0.10, 0.24, 0.52),
      vec3(0.32, 0.50, 0.74),
      vec3(0.84, 0.79, 0.70),
      0.34,
      0.26
    );
    daySky += daylightBrightStars(lensedUv, 0.28);

    // 统一在物理线性 HDR 空间合成：背景天穹/事件视界深渊 + 相对论多普勒吸积盘 + 光子环，
    // 再通过 ACES Filmic 色调映射保留熔金/琥珀/流丝细节，彻底杜绝多普勒增亮侧过曝成死白
    vec3 shadowVoidLin = vec3(0.004, 0.010, 0.028);
    vec3 bgDayLin = captured ? shadowVoidLin : pow(clamp(daySky, 0.0, 1.0), vec3(2.2));

    // 吸积盘按真实光学透射率与背景线性融合，保持外层暗铜流丝在蓝天前的立体存在感与内盘白金灼亮感
    float diskAlpha = clamp(1.0 - transmittance, 0.0, 1.0);
    vec3 hdrDay = bgDayLin * mix(1.0, 0.22, diskAlpha) + accumLight * 0.92;
    hdrDay += vec3(0.88, 0.62, 0.34) * exp(-pLen * 3.4) * 0.08 * (captured ? 0.15 : 1.0);
    finishOutput(hdrDay);
    return;
  }

  // 黑洞场景：慢速横向星空漂移（模拟观测站在黑洞附近的运动视差）
  float driftX = sin(uTime * 0.018) * 0.04;
  float driftY = cos(uTime * 0.018) * 0.04;
  vec3 driftedVel = normalize(vel + vec3(driftX, driftY, 0.0));
  vec3 bg = captured ? vec3(0.0) : sampleSky3D(driftedVel);
  vec3 color = accumLight + transmittance * bg;
  float outerGlowFade = smoothstep(3.0, 2.0, length(p));
  color += vec3(0.88, 0.56, 0.28) * exp(-length(p) * 3.4) * 0.055 * (captured ? 0.0 : 1.0) * outerGlowFade;

  finishOutput(color);
}
`;

// ============================================================================
// Pass 2: 全幅光学景深合成器 + 建筑级磨砂反光石材地板 + 双 FBO 1.55s 曲面引力滑移折跃
// ============================================================================
const SHADER_OBSERVATORY_COMPOSITE = `#version 300 es
precision highp float;

in vec2 vTexCoord;
out vec4 outColor;

uniform sampler2D uSceneTex;
uniform sampler2D uPrevSceneTex;
uniform vec2 uResolution;
uniform float uTime;
uniform float uDaylight;
uniform float uWarp;
uniform float uWarpFlash;
uniform float uWarpDir;
uniform float uWarpMix;
uniform vec2 uWarpCenter;
uniform float uWarpAngle;
uniform float uWarpSpin;
uniform vec2 uParallax;

// 屏幕空间（+X 向右、+Y 向下）顺时针旋转矩阵，与 CSS rotate(+deg) 旋向严格一致
mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, s, -s, c);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

const mat2 FBM_ROT = mat2(0.80, -0.60, 0.60, 0.80);

float fbm2(vec2 p) {
  float v = 0.0;
  v += 0.5000 * noise2(p); p = FBM_ROT * p * 2.03 + vec2(13.1, 7.7);
  v += 0.2500 * noise2(p); p = FBM_ROT * p * 2.02 + vec2(5.3, 19.1);
  v += 0.1250 * noise2(p);
  return v;
}

vec3 sampleSceneLin(vec2 suv, float lod) {
  vec2 c = clamp(suv, vec2(0.002, 0.002), vec2(0.998, 0.998));
  vec3 srgb = textureLod(uSceneTex, vec2(c.x, 1.0 - c.y), lod).rgb;
  return pow(max(srgb, 0.0), vec3(2.2));
}

vec3 samplePrevLin(vec2 suv, float lod) {
  vec2 c = clamp(suv, vec2(0.002, 0.002), vec2(0.998, 0.998));
  vec3 srgb = textureLod(uPrevSceneTex, vec2(c.x, 1.0 - c.y), lod).rgb;
  return pow(max(srgb, 0.0), vec3(2.2));
}

vec3 sampleBlendedLin(vec2 suv, float lod, float mixT) {
  vec3 res = vec3(0.0);
  if (mixT >= 0.999) {
    res = sampleSceneLin(suv, lod);
  } else if (mixT <= 0.001) {
    res = samplePrevLin(suv, lod);
  } else {
    res = mix(samplePrevLin(suv, lod), sampleSceneLin(suv, lod), mixT);
  }
  return res;
}

vec3 sampleScenePrismaticLin(vec2 suv, vec2 cOff, float lod) {
  vec2 cR = clamp(suv - cOff, vec2(0.002, 0.002), vec2(0.998, 0.998));
  vec2 cG = clamp(suv,        vec2(0.002, 0.002), vec2(0.998, 0.998));
  vec2 cB = clamp(suv + cOff, vec2(0.002, 0.002), vec2(0.998, 0.998));
  float r = textureLod(uSceneTex, vec2(cR.x, 1.0 - cR.y), lod).r;
  float g = textureLod(uSceneTex, vec2(cG.x, 1.0 - cG.y), lod).g;
  float b = textureLod(uSceneTex, vec2(cB.x, 1.0 - cB.y), lod).b;
  return pow(max(vec3(r, g, b), 0.0), vec3(2.2));
}

vec3 samplePrevPrismaticLin(vec2 suv, vec2 cOff, float lod) {
  vec2 cR = clamp(suv - cOff, vec2(0.002, 0.002), vec2(0.998, 0.998));
  vec2 cG = clamp(suv,        vec2(0.002, 0.002), vec2(0.998, 0.998));
  vec2 cB = clamp(suv + cOff, vec2(0.002, 0.002), vec2(0.998, 0.998));
  float r = textureLod(uPrevSceneTex, vec2(cR.x, 1.0 - cR.y), lod).r;
  float g = textureLod(uPrevSceneTex, vec2(cG.x, 1.0 - cG.y), lod).g;
  float b = textureLod(uPrevSceneTex, vec2(cB.x, 1.0 - cB.y), lod).b;
  return pow(max(vec3(r, g, b), 0.0), vec3(2.2));
}

// 5-tap 旋转圆盘光学散景采样（消除单次 Mipmap 方形颗粒，呈现奶油级电影镜头景深）
vec3 sampleBokehLin(vec2 suv, float lod, float aspect) {
  float r = max(0.0, lod - 0.35) * 0.0030;
  float invAspect = 1.0 / max(aspect, 0.5);
  vec2 o1 = vec2(0.9239 * invAspect, 0.3827) * r;
  vec2 o2 = vec2(-0.3827 * invAspect, 0.9239) * r;
  float tapLod = max(0.0, lod - 0.22 * smoothstep(0.35, 1.15, lod));

  vec3 c0 = sampleSceneLin(suv, lod);
  vec3 c1 = sampleSceneLin(suv + o1, tapLod);
  vec3 c2 = sampleSceneLin(suv - o1, tapLod);
  vec3 c3 = sampleSceneLin(suv + o2, tapLod);
  vec3 c4 = sampleSceneLin(suv - o2, tapLod);
  return c0 * 0.32 + (c1 + c2 + c3 + c4) * 0.17;
}

vec3 samplePrevBokehLin(vec2 suv, float lod, float aspect) {
  float r = max(0.0, lod - 0.35) * 0.0030;
  float invAspect = 1.0 / max(aspect, 0.5);
  vec2 o1 = vec2(0.9239 * invAspect, 0.3827) * r;
  vec2 o2 = vec2(-0.3827 * invAspect, 0.9239) * r;
  float tapLod = max(0.0, lod - 0.22 * smoothstep(0.35, 1.15, lod));

  vec3 c0 = samplePrevLin(suv, lod);
  vec3 c1 = samplePrevLin(suv + o1, tapLod);
  vec3 c2 = samplePrevLin(suv - o1, tapLod);
  vec3 c3 = samplePrevLin(suv + o2, tapLod);
  vec3 c4 = samplePrevLin(suv - o2, tapLod);
  return c0 * 0.32 + (c1 + c2 + c3 + c4) * 0.17;
}

// 针尖级超光速星光细丝层（极坐标均匀分格，跨 ±PI 无缝衔接）
float evalFilamentLayer(float uAng, float dist, float logR, float nCells, float seed, float warp, float time) {
  float cellPos = uAng * nCells;
  float cellId = floor(cellPos);
  float cellF = fract(cellPos) - 0.5;

  float h0 = hash12(vec2(cellId, seed));
  if (h0 > 0.26) return 0.0;

  float h1 = hash12(vec2(cellId + 31.7, seed + 11.3));
  float h2 = hash12(vec2(cellId + 73.1, seed + 29.9));
  float h3 = hash12(vec2(cellId + 119.3, seed + 53.7));

  float jitter = (h1 - 0.5) * 0.36;
  float angDist = abs(cellF - jitter);
  float needleW = clamp(0.032 / max(dist, 0.14), 0.048, 0.14);
  float angNorm = angDist / needleW;
  float angProfile = exp(-(angNorm * angNorm));

  float flow = fract(logR * (1.55 + h2 * 1.15) - time * (2.6 + h2 * 1.8) + h2 * 17.3);
  float tailLen = mix(0.24, 0.78, warp);
  float head = smoothstep(0.0, 0.07, flow);
  float tail = 1.0 - smoothstep(0.07, tailLen, flow);
  float pulse = head * tail;

  float brightness = mix(0.45, 1.15, h3 * h3);
  return angProfile * pulse * brightness;
}

// 柔和肩部高光滚降（0.88 以下线性无损，以上渐近 1.0 保留亮区色相层次）
vec3 softHighlightRoll(vec3 c) {
  vec3 x = max(c, 0.0);
  vec3 over = max(x - 0.88, 0.0);
  return min(x, 0.88) + (0.12 * over) / (vec3(0.12) + over);
}

void main() {
  vec2 uv = vTexCoord;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  float invAspect = 1.0 / max(aspect, 0.5);
  float isDay = step(0.5, uDaylight);
  float warp = clamp(uWarp, 0.0, 1.0);
  float warpFlash = clamp(uWarpFlash, 0.0, 1.0);
  float warpMix = clamp(uWarpMix, 0.0, 1.0);
  float morphEase = smoothstep(0.0, 1.0, warpMix);
  vec2 vp = uWarpCenter;

  // 极简无框全景落地窗分界线（上方 100% 全幅无顶梁，底部为极细无框门槛与磨砂反光石材甲板）
  float floorY = 0.785;
  float seamHalf = 0.0022;
  float seamTop = floorY - seamHalf;
  float seamBot = floorY + seamHalf;

  vec3 metalBase = mix(vec3(0.014, 0.018, 0.026), vec3(0.22, 0.23, 0.25), isDay);
  vec3 finalLin = vec3(0.0);
  float applyTopScrim = 0.0;

  if (uv.y < seamTop) {
    // ==========================================================
    // A. 上部全幅全景天穹视窗（无顶梁 + 3平面阻尼视差 + 5-tap 散景 + 双 FBO 曲面引力滑移折跃）
    // ==========================================================
    applyTopScrim = 1.0;

    vec2 uvSky = clamp(
      (uv - 0.5) * 0.984 + 0.5 + vec2(uParallax.x * 0.007, uParallax.y * 0.0045),
      vec2(0.002),
      vec2(0.998)
    );

    vec2 focusDelta = vec2((uv.x - 0.38) * 1.15, (uv.y - 0.38) * 1.35);
    float radialSoft = smoothstep(0.18, 0.78, length(focusDelta));
    float baseLod = mix(0.30, 0.60, radialSoft);

    float rightBlur = smoothstep(0.54, 0.88, uv.x);
    float topEdgeSoft = 1.0 - smoothstep(0.0, 0.16, uv.y);
    float bokehField = 1.0 - (1.0 - rightBlur) * (1.0 - topEdgeSoft * 0.16);
    float dofLod = mix(baseLod, 2.05, clamp(bokehField, 0.0, 1.0));

    vec3 sceneLin;
    vec2 bloomUv = uvSky;
    float bloomMix = morphEase;

    if (warp > 0.001 || warpFlash > 0.001 || warpMix < 0.999) {
      vec2 rel = uvSky - vp;
      vec2 relAsp = rel * vec2(aspect, 1.0);
      float dist = length(relAsp);
      float ang = (abs(relAsp.x) + abs(relAsp.y) > 1e-6) ? atan(relAsp.y, relAsp.x) : 0.0;
      float swirl = uWarpSpin * warp * 0.78 * smoothstep(0.04, 0.85, dist);
      bool hasSpin = abs(uWarpSpin) > 0.001;

      float zoomAmt = (uWarpDir > 0.0) ? 0.095 : 0.055;
      float zoom = 1.0 - warp * zoomAmt * smoothstep(0.05, 0.85, dist);
      vec2 baseUv = vp + rel * zoom;
      bloomUv = baseUv;

      // 曲面引力滑移波前（双 FBO 无缝折跃：波前内揭示新宇宙，波前外滑出旧宇宙，波锋附带折射与棱镜玻璃边）
      float newReveal = 1.0;
      float waveEdge = 0.0;
      vec2 waveRefract = vec2(0.0);
      vec2 radDirUv = (dist > 1e-4) ? ((relAsp / dist) * vec2(invAspect, 1.0)) : vec2(0.0);
      float centerSafe = smoothstep(0.02, 0.14, dist);

      if (warpMix < 0.999) {
        float waveCurl = hasSpin
          ? sin(ang * 2.0 - swirl * 1.6) * 0.042 * abs(uWarpSpin) * warp * smoothstep(0.04, 0.28, dist)
          : 0.0;
        float rWave = max(0.0, dist + waveCurl);
        float maxCornerR = max(
          1.45,
          length(vec2(max(vp.x, 1.0 - vp.x) * aspect, max(vp.y, 1.0 - vp.y))) + 0.24
        );
        float waveR = mix(-0.18, maxCornerR, morphEase);
        float rawReveal = 1.0 - smoothstep(waveR - 0.16, waveR + 0.16, rWave);
        newReveal = mix(rawReveal, 1.0, smoothstep(0.90, 1.0, warpMix));
        float waveEnv = smoothstep(0.0, 0.08, warpMix) * (1.0 - smoothstep(0.90, 1.0, warpMix));
        waveEdge = exp(-pow((rWave - waveR) / 0.14, 2.0)) * waveEnv;
        waveRefract = radDirUv * (waveEdge * 0.024 * centerSafe);
        bloomMix = newReveal;
      }

      if (warp > 0.001) {
        // 8-tap 径向/螺旋速度模糊 + 棱镜横向 RGB 色散 + 减速期弹性对焦锁焦
        float radialSpan = warp * (0.042 + 0.115 * smoothstep(0.06, 0.92, dist));
        float chroma = warp * 0.014 * smoothstep(0.12, 0.95, dist);
        vec2 cOff = rel * chroma + radDirUv * (waveEdge * 0.0085 * centerSafe);

        // 减速弹性对焦凝焦（uWarpDir < 0 时从高光速柔焦弹性回拉至锐利清晰，再无缝归位至 dofLod）
        float decelSoft = mix(dofLod, max(dofLod, 1.42), pow(max(warp, 1e-4), 1.35) * 0.72);
        float snapPulse = smoothstep(0.0, 0.14, warp) * (1.0 - smoothstep(0.14, 0.38, warp));
        float warpLod = (uWarpDir < 0.0)
          ? max(0.0, decelSoft - snapPulse * 0.18)
          : mix(dofLod, max(dofLod, 1.08), warp * 0.56);
        float trailOffset = (uWarpDir >= 0.0) ? 0.06 : 0.18;

        vec3 accumNew = vec3(0.0);
        vec3 accumPrev = vec3(0.0);
        float wSum = 0.0;
        bool needNew = newReveal > 0.001;
        bool needPrev = newReveal < 0.999;

        for (int i = 0; i < 8; i++) {
          float fi = float(i) / 7.0;
          float frac = fi - trailOffset;
          vec2 tapRel = hasSpin
            ? (rot2(-swirl * frac) * relAsp) * vec2(invAspect, 1.0)
            : rel;
          vec2 tapUv = vp + tapRel * (zoom - radialSpan * frac);
          float w = 1.0 - 0.52 * abs(fi - 0.28);
          if (needNew) {
            accumNew += sampleScenePrismaticLin(tapUv + waveRefract * 0.75, cOff, warpLod) * w;
          }
          if (needPrev) {
            accumPrev += samplePrevPrismaticLin(tapUv - waveRefract, cOff, warpLod) * w;
          }
          wSum += w;
        }
        float invWSum = 1.0 / max(wSum, 1e-4);
        vec3 warpLin;
        if (!needPrev) {
          warpLin = accumNew * invWSum;
        } else if (!needNew) {
          warpLin = accumPrev * invWSum;
        } else {
          warpLin = mix(accumPrev * invWSum, accumNew * invWSum, newReveal);
        }

        float warpBlend = smoothstep(0.0, 0.12, warp);
        if (warpBlend < 0.999) {
          vec3 idleLin;
          if (!needPrev) {
            idleLin = sampleBokehLin(baseUv, dofLod, aspect);
          } else if (!needNew) {
            idleLin = samplePrevBokehLin(baseUv, dofLod, aspect);
          } else {
            idleLin = mix(
              samplePrevBokehLin(baseUv - waveRefract, dofLod, aspect),
              sampleBokehLin(baseUv + waveRefract * 0.75, dofLod, aspect),
              newReveal
            );
          }
          sceneLin = mix(idleLin, warpLin, warpBlend);
        } else {
          sceneLin = warpLin;
        }

        // 针尖级超光速星光细丝（支持 uWarpSpin 螺旋扭曲，与 8-tap 螺旋速度模糊旋向一致）
        float angTwisted = ang - swirl * 0.65;
        float uAng = fract(angTwisted / 6.28318530718);
        float logR = log(max(dist, 0.04));
        float f1 = evalFilamentLayer(uAng, dist, logR, 108.0, 7.1, warp, uTime);
        float f2 = evalFilamentLayer(uAng, dist, logR, 176.0, 43.9, warp, uTime);
        float centerClear = smoothstep(0.09, 0.34, dist);
        float outerGain = 0.62 + 0.38 * smoothstep(0.22, 0.88, dist);
        float filamentAmt = (f1 + f2 * 0.58) * centerClear * outerGain;

        float tintHash = hash12(vec2(floor(uAng * 108.0), 91.3));
        vec3 nightFilaCol = mix(vec3(0.68, 0.84, 1.00), vec3(0.96, 0.98, 1.00), tintHash);
        vec3 dayFilaCol = mix(vec3(0.82, 0.95, 1.00), vec3(1.00, 0.97, 0.88), tintHash);
        vec3 filaCol = mix(nightFilaCol, dayFilaCol, isDay);
        float warpCurve = warp * mix(0.85, 1.0, warp);
        sceneLin += filaCol * filamentAmt * warpCurve * mix(0.42, 0.32, isDay);
      } else {
        if (newReveal >= 0.999) {
          sceneLin = sampleBokehLin(baseUv, dofLod, aspect);
        } else if (newReveal <= 0.001) {
          sceneLin = samplePrevBokehLin(baseUv, dofLod, aspect);
        } else {
          sceneLin = mix(
            samplePrevBokehLin(baseUv - waveRefract, dofLod, aspect),
            sampleBokehLin(baseUv + waveRefract * 0.75, dofLod, aspect),
            newReveal
          );
        }
      }

      // 曲面引力波前棱镜玻璃亮边（克制高雅的曲率光学折射光弧）
      if (waveEdge > 0.001) {
        vec3 waveFringeNight = mix(vec3(0.48, 0.76, 1.00), vec3(0.94, 0.97, 1.00), waveEdge);
        vec3 waveFringeDay = mix(vec3(0.72, 0.90, 1.00), vec3(1.00, 0.96, 0.88), waveEdge);
        vec3 waveFringeCol = mix(waveFringeNight, waveFringeDay, isDay);
        sceneLin += waveFringeCol * waveEdge * (0.12 + 0.16 * warp) * mix(1.0, 0.56, isDay);
      }

      // 克制变形宽银幕折跃光带（支持 uWarpCenter 偏移与 uWarpAngle 轴倾角旋转，零黑幕、不过曝）
      if (warpFlash > 0.001) {
        vec2 relRot = rot2(-uWarpAngle) * relAsp;
        float dyRibbon = relRot.y;
        float rWide = dyRibbon / 0.055;
        float rCore = dyRibbon / 0.007;
        float ribbonWide = exp(-(rWide * rWide));
        float ribbonCore = exp(-(rCore * rCore));

        float dxVp = relRot.x / 0.92;
        float horizEnv = 0.32 + 0.68 * exp(-(dxVp * dxVp));

        vec3 flareHaloCol = mix(vec3(0.56, 0.78, 1.00), vec3(0.76, 0.90, 1.00), isDay);
        vec3 flareCoreCol = mix(vec3(0.92, 0.96, 1.00), vec3(1.00, 0.98, 0.95), isDay);
        vec3 anamorphic = (flareHaloCol * (ribbonWide * 0.28) + flareCoreCol * (ribbonCore * 0.58)) * horizEnv;
        sceneLin += anamorphic * warpFlash * mix(0.78, 0.52, isDay);

        float dyLift = dyRibbon / 0.34;
        float liftEnv = exp(-(dxVp * dxVp) * 0.45) * exp(-(dyLift * dyLift));
        vec3 liftCol = mix(vec3(0.14, 0.19, 0.28), vec3(0.18, 0.21, 0.24), isDay);
        sceneLin += liftCol * (0.35 + 0.65 * liftEnv) * warpFlash * 0.42;
      }
    } else {
      sceneLin = sampleBokehLin(uvSky, dofLod, aspect);
    }

    // 天体光学泛光（白昼按感知亮度克制，确保晴昼蓝天清澈通透不发灰）
    vec3 bloomSample = sampleBlendedLin(bloomUv, 3.6, bloomMix);
    float bloomLum = dot(bloomSample, vec3(0.2126, 0.7152, 0.0722));
    float bloomPeak = max(bloomSample.r, max(bloomSample.g, bloomSample.b));
    float nightHighlight = smoothstep(0.24, 0.90, mix(bloomLum, bloomPeak, 0.45));
    float dayHighlight = smoothstep(0.62, 0.95, bloomLum);

    float nightBloom = 0.048 + nightHighlight * 0.135;
    float dayBloom = dayHighlight * 0.050;
    sceneLin += bloomSample * mix(nightBloom, dayBloom, isDay);

    if (isDay < 0.5) {
      vec3 airScatter = sampleBlendedLin(bloomUv, 5.2, bloomMix);
      sceneLin += airScatter * (0.022 * nightHighlight);
    }

    // 厚玻璃落地底缘（floorY 上方 ~12px）微弱折射色边，让无框巨幕玻璃真实嵌入石材地面
    float distAboveFloor = max(floorY - uv.y, 0.0);
    if (distAboveFloor < 0.055) {
      vec3 sillEnvSky = sampleBlendedLin(vec2(uvSky.x, min(seamTop - 0.035, 0.74)), 4.2, morphEase);
      float glassEdgeTint = exp(-distAboveFloor / 0.009);
      vec3 glassTint = mix(vec3(0.028, 0.052, 0.068), vec3(0.06, 0.09, 0.11), isDay);
      sceneLin += (sillEnvSky * mix(0.36, 0.16, isDay) + glassTint) * glassEdgeTint * 0.34;
      if (warp > 0.001 || warpFlash > 0.001) {
        vec3 edgeWarpTint = mix(vec3(0.68, 0.84, 1.00), vec3(0.95, 0.92, 0.84), isDay);
        sceneLin += edgeWarpTint * glassEdgeTint * (warp * 0.10 + warpFlash * 0.22);
      }
    }

    // 克制四角电影暗角（白昼极轻收边，绝不发灰脏污）
    vec2 vigCoord = (uv - vec2(0.48, 0.42)) * vec2(1.16, 1.08);
    float vigMask = smoothstep(0.48, 1.10, length(vigCoord));
    float vigGain = mix(1.0, mix(0.76, 0.92, isDay), vigMask);
    sceneLin *= vigGain;

    finalLin = sceneLin;
  } else if (uv.y < seamBot) {
    // ==========================================================
    // B. 极简无框玻璃-石材嵌入式门槛细缝（~2px 暗槽 + 天光微掠高光 + 折跃细脉冲）
    // ==========================================================
    float tSeam = clamp((uv.y - seamTop) / max(seamBot - seamTop, 1e-4), 0.0, 1.0);
    float sillX = clamp((uv.x - 0.5) * 0.984 + 0.5 + uParallax.x * 0.007, 0.002, 0.998);
    vec3 sillEnv = sampleBlendedLin(vec2(sillX, min(seamTop - 0.035, 0.74)), 4.2, morphEase);

    float dSlot = (tSeam - 0.45) / 0.24;
    float recess = exp(-(dSlot * dSlot));
    float dTop = (tSeam - 0.14) / 0.14;
    float topGleam = exp(-(dTop * dTop));
    float dBot = (tSeam - 0.86) / 0.14;
    float botLip = exp(-(dBot * dBot));

    vec3 seamLin = metalBase * (1.0 - recess * 0.62);
    seamLin += sillEnv * topGleam * mix(0.62, 0.34, isDay);
    seamLin += (sillEnv * 0.22 + mix(vec3(0.025, 0.032, 0.044), vec3(0.12, 0.12, 0.115), isDay)) * botLip * 0.55;

    if (warp > 0.001 || warpFlash > 0.001) {
      float dxPulse = (uv.x - vp.x) / 0.58;
      float pulseArc = 0.42 + 0.58 * exp(-(dxPulse * dxPulse));
      float dPulse = (tSeam - 0.45) / 0.22;
      float pulseCore = exp(-(dPulse * dPulse));
      vec3 seamWarpCol = mix(vec3(0.74, 0.88, 1.00), vec3(1.00, 0.96, 0.88), isDay);
      seamLin += seamWarpCol * pulseCore * pulseArc * (warp * 0.32 + warpFlash * 0.62) * mix(1.0, 0.72, isDay);
    }

    finalLin = seamLin;
  } else {
    // ==========================================================
    // C. 整块建筑级磨砂半漫反射观测石材甲板（宽幅工字缝大石板 + 丝绸拉丝质感 + 双 FBO 倒影融合）
    // ==========================================================
    float dyFromSill = max(uv.y - floorY, 0.001);
    float distFromSill = clamp((uv.y - seamBot) / max(1.0 - seamBot, 0.01), 0.0, 1.0);
    float distFade = smoothstep(0.0, 0.22, distFromSill);

    float eyeH = max(uv.y - 0.48, 0.05);
    float zWorld = 2.05 / eyeH;
    vec2 floorPos = vec2((uv.x - 0.5) * aspect * zWorld + uParallax.x * 0.14, zWorld);

    // 宽幅建筑级工字错缝大石板（消除棋盘格砖块感，呈现整石馆藏大厅尺度）
    vec2 slabScale = vec2(0.34, 0.44);
    vec2 slabCoord = floorPos * slabScale;
    slabCoord.x += 0.5 * mod(floor(slabCoord.y), 2.0);
    vec2 slabId = floor(slabCoord);
    vec2 slabF = fract(slabCoord);
    float slabRnd = hash12(slabId);
    float slabRnd2 = hash12(slabId + 41.7);

    // 极细发丝建筑伸缩嵌缝（远景随 distFade 平滑融化无摩尔纹，绝无粗黑沟槽）
    float seamWx = clamp(0.0036 * (1.0 + zWorld * 0.045), 0.0036, 0.013);
    float seamWy = clamp(0.0042 * (1.0 + zWorld * 0.075), 0.0042, 0.018);
    float sx = smoothstep(0.0, seamWx, slabF.x) * smoothstep(0.0, seamWx, 1.0 - slabF.x);
    float sy = smoothstep(0.0, seamWy, slabF.y) * smoothstep(0.0, seamWy, 1.0 - slabF.y);
    float rawSeamMask = sx * sy;
    float seamMask = mix(1.0, rawSeamMask, distFade);

    // 极微拉丝钛金倒角微光（兼顾横向 slabF.y 主边与克制纵向 slabF.x 副边）
    float dBevelY = (slabF.y - seamWy * 1.45) / max(seamWy * 0.85, 1e-4);
    float dBevelX = (slabF.x - seamWx * 1.45) / max(seamWx * 0.85, 1e-4);
    float seamBevel = (exp(-(dBevelY * dBevelY)) + exp(-(dBevelX * dBevelX)) * 0.42) * distFade;

    // 宏观石脉 + 横向微拉丝缎面各向异性 + 细矿物霜粒（奶油级磨砂半漫反射粗糙度 0.28..0.50）
    float stoneMacro = fbm2(floorPos * 1.65 + vec2(slabRnd * 3.2, slabRnd2 * 2.4));
    float satinBrush = noise2(floorPos * vec2(14.0, 62.0) + vec2(slabRnd * 7.0, 1.3));
    float frostGrain = noise2(floorPos * 46.0 + vec2(slabRnd2 * 13.0, 2.7));
    float roughness = clamp(
      0.38
      + (slabRnd - 0.5) * 0.08
      + (stoneMacro - 0.5) * 0.12
      + (satinBrush - 0.5) * 0.06
      + (frostGrain - 0.5) * 0.05,
      0.28,
      0.50
    );

    // 实时窗外宇宙天光环境照度（双 FBO 折跃期间随 morphEase 平滑融合）
    float envX = clamp((uv.x - 0.5) * 0.984 + 0.5 + uParallax.x * 0.007, 0.002, 0.998);
    vec3 globalEnv = sampleBlendedLin(vec2(0.50, 0.42), 7.5, morphEase);
    vec3 colEnv = sampleBlendedLin(vec2(envX, 0.44), 5.8, morphEase);
    vec3 sillEnv = sampleBlendedLin(vec2(envX, min(seamTop - 0.035, 0.74)), 4.2, morphEase);

    // 右侧指令列下方轻微柔化倒影，保证底部胶囊/抽屉清晰轻盈
    float rightSoft = smoothstep(0.54, 0.88, uv.x);

    // 1. 双瓣磨砂镜面反射（紧致缎面瓣 + 纵向拉丝漫展瓣 + 双 FBO 丝滑融合）
    float refY = floorY - dyFromSill * 1.48 - 0.018;
    vec2 microJitter = vec2(
      (frostGrain - 0.5) * 0.72 + (satinBrush - 0.5) * 0.35,
      (stoneMacro - 0.5) * 1.65 + (satinBrush - 0.5) * 0.95
    ) * (0.0046 + distFromSill * 0.0135) * roughness;
    vec2 refUV = vec2(uv.x + uParallax.x * 0.0085, refY) + microJitter;

    float lodTight = mix(1.42, 3.55, pow(max(distFromSill, 1e-4), 0.62))
                   + (roughness - 0.38) * 2.1
                   + rightSoft * 0.95;
    float stretch = (0.018 + distFromSill * 0.052) * (0.72 + roughness);

    vec3 reflTight;
    vec3 reflBroad;
    if (warp > 0.001) {
      vec2 refRel = refUV - vp;
      float refSwirl = uWarpSpin * warp * 0.042;
      vec2 warpPull = vec2(refRel.x * 0.055 + refSwirl, -0.055 - distFromSill * 0.075) * warp;
      float warpStreak = stretch * (1.0 + warp * 1.55);
      float warpRefLod = lodTight + warp * 0.82;

      reflTight = sampleBlendedLin(refUV, warpRefLod, morphEase) * mix(1.0, 0.55, warp)
                + sampleBlendedLin(refUV + warpPull * 0.65, warpRefLod + 0.45 * warp, morphEase) * (0.45 * warp);
      reflBroad = sampleBlendedLin(refUV + vec2(warpPull.x, -warpStreak), warpRefLod + 1.05 + 0.25 * warp, morphEase) * 0.60
                + sampleBlendedLin(refUV + vec2(-warpPull.x * 0.45, warpStreak * 0.85), warpRefLod + 0.90 + 0.20 * warp, morphEase) * 0.40;
    } else {
      reflTight = sampleBlendedLin(refUV, lodTight, morphEase);
      reflBroad = sampleBlendedLin(refUV + vec2(0.0, -stretch), lodTight + 1.05, morphEase) * 0.60
                + sampleBlendedLin(refUV + vec2(0.0,  stretch * 0.85), lodTight + 0.90, morphEase) * 0.40;
    }
    vec3 refl = mix(reflTight, reflBroad, clamp(0.46 + roughness * 0.32 + warp * 0.16, 0.0, 0.94));

    // 曲率折跃光带在磨砂石面上的真实宽银幕倒影（联动 uWarpCenter 与 uWarpAngle）
    if (warp > 0.001 || warpFlash > 0.001) {
      vec2 refRibbonRel = vec2((uv.x - vp.x) * aspect, refY - vp.y);
      vec2 refRibbonRot = rot2(-uWarpAngle) * refRibbonRel;
      float dxRef = refRibbonRot.x / 0.96;
      float horizRef = 0.35 + 0.65 * exp(-(dxRef * dxRef));
      float dyRefRibbon = refRibbonRot.y / (0.16 + roughness * 0.28 + distFromSill * 0.14);
      float ribbonRefl = exp(-(dyRefRibbon * dyRefRibbon));
      float sillWash = exp(-distFromSill * 3.8) * 0.55;
      vec3 warpReflCol = mix(vec3(0.74, 0.88, 1.00), vec3(0.98, 0.96, 0.92), isDay);
      refl += warpReflCol * (ribbonRefl * 0.72 + sillWash) * horizRef * (warpFlash * 0.78 + warp * 0.18);
    }

    // 2. 实时窗外宇宙天光全局漫反射（Radiosity）
    vec3 diffuseLight = colEnv * 0.48 + sillEnv * 0.34 + globalEnv * 0.18;
    if (warpFlash > 0.001) {
      vec3 flashAmb = mix(vec3(0.32, 0.44, 0.62), vec3(0.45, 0.48, 0.52), isDay);
      diffuseLight += flashAmb * warpFlash * 0.35;
    }
    float windowReach = mix(1.22, 0.38, pow(max(distFromSill, 1e-4), 0.68));

    // 3. 建筑精磨石材本色（夜间深邃哑光黑曜玄武岩；白昼温润浅米洞石/石灰岩）
    float slabMix = clamp(stoneMacro * 0.64 + satinBrush * 0.22 + slabRnd * 0.14, 0.0, 1.0);
    vec3 darkSlab = mix(vec3(0.034, 0.041, 0.054), vec3(0.058, 0.066, 0.082), slabMix);
    vec3 lightSlab = mix(vec3(0.39, 0.39, 0.385), vec3(0.49, 0.475, 0.455), slabMix);
    vec3 floorAlbedo = mix(darkSlab, lightSlab, isDay);

    // 4. 物理菲涅尔项 + 缎面各向异性微光泽 + 克制发丝嵌缝遮蔽（绝不黑断倒影）
    float grazing = pow(max(1.0 - distFromSill, 1e-4), 2.15);
    float satinAniso = 0.94 + 0.12 * satinBrush;
    float fresnel = mix(0.15, 0.74, grazing) * (1.16 - roughness * 0.74) * satinAniso;
    float reflGain = mix(0.94, 0.64, isDay) * mix(1.0, 0.82, rightSoft);

    float contactAO = smoothstep(0.0, 0.042, distFromSill);
    float grooveAO = mix(0.76, 1.0, seamMask);
    float seamSpecAtten = mix(0.66, 1.0, seamMask);
    vec3 roomFill = mix(vec3(0.0036, 0.0054, 0.010), vec3(0.145, 0.148, 0.15), isDay);

    vec3 diffusePart = floorAlbedo * (roomFill + diffuseLight * windowReach * mix(1.72, 0.86, isDay));
    vec3 specularPart = refl * fresnel * reflGain * seamSpecAtten;
    vec3 titaniumTint = mix(vec3(0.78, 0.84, 0.94), vec3(0.96, 0.95, 0.92), isDay);
    vec3 bevelPart = (diffuseLight * 0.72 + sillEnv * 0.28) * titaniumTint * seamBevel * mix(0.12, 0.085, isDay) * windowReach;

    vec3 floorLin = (diffusePart + specularPart + bevelPart) * grooveAO * mix(0.46, 1.0, contactAO);
    floorLin *= mix(1.0, mix(0.76, 0.86, isDay), smoothstep(0.56, 1.0, distFromSill));

    // 5. 曲率折跃期地板嵌缝克制能量波纹（自窗台向观测者平滑荡漾）
    if (warp > 0.001 || warpFlash > 0.001) {
      float gapCore = 1.0 - seamMask;
      float haloWx = seamWx * 4.8;
      float haloWy = seamWy * 4.8;
      float hx = smoothstep(0.0, haloWx, slabF.x) * smoothstep(0.0, haloWx, 1.0 - slabF.x);
      float hy = smoothstep(0.0, haloWy, slabF.y) * smoothstep(0.0, haloWy, 1.0 - slabF.y);
      float gapHalo = (1.0 - hx * hy) * rawSeamMask * distFade;

      float wavePhase = (distFromSill * 1.15 - uTime * 1.15) * 6.28318530718;
      float waveC = max(0.5 + 0.5 * cos(wavePhase), 0.0);
      float waveCrest = waveC * waveC * waveC;
      float waveEnvelope = (0.28 + 0.72 * waveCrest) * (1.0 - 0.60 * smoothstep(0.30, 1.0, distFromSill));

      float dSill = (distFromSill - 0.008) / 0.012;
      float sillLine = exp(-(dSill * dSill));

      vec3 waveSilver = mix(vec3(0.70, 0.85, 1.00), vec3(0.96, 0.90, 0.78), isDay);
      vec3 waveCore   = mix(vec3(0.95, 0.98, 1.00), vec3(1.00, 0.97, 0.90), isDay);
      float energyAmt = clamp(warp * 0.72 + warpFlash * 0.55, 0.0, 1.0);
      vec3 seamWave = (waveCore * gapCore * 0.85 + waveSilver * gapHalo * 0.28) * waveEnvelope
                    + waveCore * sillLine * 0.52;
      floorLin += seamWave * energyAmt * mix(0.68, 0.42, isDay);
    }

    finalLin = floorLin;
  }

  // 柔和肩部高光滚降 + 线性转 sRGB（覆盖天穹、门槛与地板全画面）
  vec3 colSrgb = pow(clamp(softHighlightRoll(finalLin), 0.0, 1.0), vec3(1.0 / 2.2));

  // 顶部无框 HUD 保护微渐变（仅作用于上部天穹）
  if (applyTopScrim > 0.5) {
    float topT = 1.0 - smoothstep(0.0, 0.16, uv.y);
    vec3 topScrimTint = mix(vec3(0.020, 0.030, 0.055), vec3(0.955, 0.950, 0.935), isDay);
    float topScrimAlpha = mix(0.22, 0.16, isDay) * topT;
    colSrgb = mix(colSrgb, topScrimTint, topScrimAlpha);
  }

  // 超细确定性三角分布胶片微粒（跨天穹与地板防 8-bit 色彩断层）
  vec2 grainPos = gl_FragCoord.xy;
  float g1 = hash12(grainPos + vec2(17.13, 31.71));
  float g2 = hash12(grainPos + vec2(73.41, 11.29));
  float grain = g1 + g2 - 1.0;
  float grainStrength = mix(0.0075, 0.0045, isDay);
  colSrgb = clamp(colSrgb + grain * grainStrength, 0.0, 1.0);

  outColor = vec4(colSrgb, 1.0);
}
`;

const SCENE_SHADERS: Record<ObservatoryScene, string> = {
  planet_orbit: SHADER_PLANET_ORBIT,
  stellar_corona: SHADER_STELLAR_CORONA,
  asteroid_belt: SHADER_ASTEROID_BELT,
  nebula_core: SHADER_NEBULA_CORE,
  event_horizon: SHADER_EVENT_HORIZON,
};

interface CompiledScene {
  program: WebGLProgram;
  time: WebGLUniformLocation | null;
  resolution: WebGLUniformLocation | null;
  daylight: WebGLUniformLocation | null;
}

interface CompiledComposite {
  program: WebGLProgram;
  sceneTex: WebGLUniformLocation | null;
  prevSceneTex: WebGLUniformLocation | null;
  resolution: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  daylight: WebGLUniformLocation | null;
  warp: WebGLUniformLocation | null;
  warpFlash: WebGLUniformLocation | null;
  warpDir: WebGLUniformLocation | null;
  warpMix: WebGLUniformLocation | null;
  warpCenter: WebGLUniformLocation | null;
  warpAngle: WebGLUniformLocation | null;
  warpSpin: WebGLUniformLocation | null;
  parallax: WebGLUniformLocation | null;
}

function clampFinite(value: number | undefined, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function extractCompositeUniforms(gl: WebGL2RenderingContext, program: WebGLProgram): CompiledComposite {
  return {
    program,
    sceneTex: gl.getUniformLocation(program, 'uSceneTex'),
    prevSceneTex: gl.getUniformLocation(program, 'uPrevSceneTex'),
    resolution: gl.getUniformLocation(program, 'uResolution'),
    time: gl.getUniformLocation(program, 'uTime'),
    daylight: gl.getUniformLocation(program, 'uDaylight'),
    warp: gl.getUniformLocation(program, 'uWarp'),
    warpFlash: gl.getUniformLocation(program, 'uWarpFlash'),
    warpDir: gl.getUniformLocation(program, 'uWarpDir'),
    warpMix: gl.getUniformLocation(program, 'uWarpMix'),
    warpCenter: gl.getUniformLocation(program, 'uWarpCenter'),
    warpAngle: gl.getUniformLocation(program, 'uWarpAngle'),
    warpSpin: gl.getUniformLocation(program, 'uWarpSpin'),
    parallax: gl.getUniformLocation(program, 'uParallax'),
  };
}

function compileShader(gl: WebGL2RenderingContext, source: string, type: number): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'Unknown error';
    gl.deleteShader(shader);
    throw new Error(`Shader compilation failed:\n${log}`);
  }
  return shader;
}

function linkProgram(gl: WebGL2RenderingContext, vs: WebGLShader, fsSource: string): WebGLProgram {
  const fs = compileShader(gl, fsSource, gl.FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(fs);
    throw new Error('Failed to create program');
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || 'Unknown error';
    gl.deleteProgram(program);
    throw new Error(`Program linking failed:\n${log}`);
  }
  return program;
}

function buildSceneProgram(gl: WebGL2RenderingContext, vs: WebGLShader, fsSource: string): CompiledScene {
  const program = linkProgram(gl, vs, fsSource);
  return {
    program,
    time: gl.getUniformLocation(program, 'uTime'),
    resolution: gl.getUniformLocation(program, 'uResolution'),
    daylight: gl.getUniformLocation(program, 'uDaylight'),
  };
}

function buildCompositeProgram(gl: WebGL2RenderingContext, vs: WebGLShader): CompiledComposite {
  const program = linkProgram(gl, vs, SHADER_OBSERVATORY_COMPOSITE);
  return extractCompositeUniforms(gl, program);
}

export function ObservatoryViewport({
  scene,
  theme = 'dark',
  opacity = 0.94,
  onReady,
  className,
  transitSeq = 0,
  active = true,
  warpCenter,
  warpAngle = 0,
  warpSpin = 0,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startTimeRef = useRef<number | null>(null);
  const sceneRef = useRef<ObservatoryScene>(scene);
  const themeRef = useRef<'dark' | 'light'>(theme);
  const transitStartRef = useRef<number | null>(null);
  const transitSeqRef = useRef<number>(transitSeq);
  const redrawRef = useRef<(() => void) | null>(null);
  const readySentRef = useRef(false);
  const activeRef = useRef(active);
  const resumeRef = useRef<(() => void) | null>(null);

  const clampedCenterX = clampFinite(warpCenter?.[0], 0.5, 0.08, 0.92);
  const clampedCenterY = clampFinite(warpCenter?.[1], 0.5, 0.08, 0.88);
  const clampedAngle = clampFinite(warpAngle, 0, -90, 90);
  const clampedSpin = clampFinite(warpSpin, 0, -1, 1);

  const warpCenterRef = useRef<[number, number]>([clampedCenterX, clampedCenterY]);
  const warpAngleRef = useRef<number>(clampedAngle);
  const warpSpinRef = useRef<number>(clampedSpin);
  const targetParallaxRef = useRef<[number, number]>([0, 0]);
  const currParallaxRef = useRef<[number, number]>([0, 0]);

  useEffect(() => {
    sceneRef.current = scene;
    redrawRef.current?.();
  }, [scene]);

  useEffect(() => {
    themeRef.current = theme;
    redrawRef.current?.();
  }, [theme]);

  useEffect(() => {
    warpCenterRef.current = [clampedCenterX, clampedCenterY];
    redrawRef.current?.();
  }, [clampedCenterX, clampedCenterY]);

  useEffect(() => {
    warpAngleRef.current = clampedAngle;
    redrawRef.current?.();
  }, [clampedAngle]);

  useEffect(() => {
    warpSpinRef.current = clampedSpin;
    redrawRef.current?.();
  }, [clampedSpin]);

  useEffect(() => {
    transitSeqRef.current = transitSeq;
    if (transitSeq > 0) {
      transitStartRef.current = performance.now();
    }
  }, [transitSeq]);

  useEffect(() => {
    activeRef.current = active;
    if (active) resumeRef.current?.();
  }, [active]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: true,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
    });

    let timeoutId: number | null = null;

    // WebGL2 不可用或着色器预编译失败时，超时后释放 loading overlay（静默降级）
    const fireFallback = () => {
      if (!readySentRef.current && onReady) {
        readySentRef.current = true;
        onReady();
      }
    };

    if (!gl) {
      // WebGL2 不可用：立即释放 loading overlay，让静态背景接管
      fireFallback();
      console.warn('[ObservatoryViewport] WebGL2 not available; static background shown');
      return;
    }

    timeoutId = window.setTimeout(fireFallback, 3000);

    let vs: WebGLShader | null = null;
    let composite: CompiledComposite | null = null;
    const cache = new Map<ObservatoryScene, CompiledScene>();
    const failed = new Set<ObservatoryScene>();
    let lastActive: CompiledScene | null = null;
    let disposed = false;
    let rafStart = 0;
    let idleHandle: number | null = null;

    const ALL_SCENES: ObservatoryScene[] = [
      'planet_orbit',
      'stellar_corona',
      'asteroid_belt',
      'nebula_core',
      'event_horizon',
    ];

    // KHR_parallel_shader_compile：驱动在后台线程编译着色器，主线程不再被巨型 FXC 编译阻塞
    const parallelExt = gl.getExtension('KHR_parallel_shader_compile') as
      | { COMPLETION_STATUS_KHR: number }
      | null;
    const COMPLETION_STATUS = parallelExt ? parallelExt.COMPLETION_STATUS_KHR : null;
    const pending: { program: WebGLProgram; scene?: ObservatoryScene }[] = [];

    const finalizeProgram = (entry: { program: WebGLProgram; scene?: ObservatoryScene }) => {
      if (!gl.getProgramParameter(entry.program, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(entry.program) || 'Unknown error';
        gl.deleteProgram(entry.program);
        if (entry.scene) {
          failed.add(entry.scene);
          console.error(`Failed to compile observatory scene "${entry.scene}":\n${log}`);
        } else {
          console.error(`Failed to compile observatory composite:\n${log}`);
        }
        return;
      }
      if (entry.scene) {
        cache.set(entry.scene, {
          program: entry.program,
          time: gl.getUniformLocation(entry.program, 'uTime'),
          resolution: gl.getUniformLocation(entry.program, 'uResolution'),
          daylight: gl.getUniformLocation(entry.program, 'uDaylight'),
        });
      } else {
        composite = extractCompositeUniforms(gl, entry.program);
      }
    };

    // 只查询非阻塞的完成状态；程序就绪后才读取 LINK_STATUS 与 uniform 位置
    const pollPending = () => {
      if (COMPLETION_STATUS === null || pending.length === 0) return;
      for (let i = pending.length - 1; i >= 0; i--) {
        const entry = pending[i];
        if (!gl.getProgramParameter(entry.program, COMPLETION_STATUS)) continue;
        pending.splice(i, 1);
        finalizeProgram(entry);
      }
    };

    const enqueueProgram = (fsSource: string, scene?: ObservatoryScene) => {
      if (!vs) return;
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      const program = gl.createProgram();
      if (!fs || !program) {
        if (fs) gl.deleteShader(fs);
        if (program) gl.deleteProgram(program);
        if (scene) failed.add(scene);
        return;
      }
      gl.shaderSource(fs, fsSource);
      gl.compileShader(fs);
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.deleteShader(fs);
      pending.push({ program, scene });
    };

    const startCompilation = () => {
      if (disposed) return;
      try {
        vs = compileShader(gl, VERTEX_SHADER, gl.VERTEX_SHADER);
      } catch (err) {
        console.error('WebGL initialization error:', err);
        return;
      }

      if (COMPLETION_STATUS !== null) {
        // 六个程序全部交给驱动并行编译，挂载阶段主线程零阻塞
        for (const scene of ALL_SCENES) enqueueProgram(SCENE_SHADERS[scene], scene);
        enqueueProgram(SHADER_OBSERVATORY_COMPOSITE);
        return;
      }

      // 无并行编译扩展：只同步编译合成 Pass 与当前场景，其余场景空闲时逐个补编
      try {
        composite = buildCompositeProgram(gl, vs);
      } catch (err) {
        console.error('Failed to compile observatory composite:', err);
      }
      const first = sceneRef.current;
      try {
        cache.set(first, buildSceneProgram(gl, vs, SCENE_SHADERS[first]));
      } catch (err) {
        failed.add(first);
        console.error(`Failed to compile observatory scene "${first}":`, err);
      }
      const rest = ALL_SCENES.filter((s) => s !== first);
      const compileNext = () => {
        idleHandle = null;
        if (disposed || !vs || rest.length === 0) return;
        const next = rest.shift() as ObservatoryScene;
        try {
          cache.set(next, buildSceneProgram(gl, vs, SCENE_SHADERS[next]));
        } catch (err) {
          failed.add(next);
          console.error(`Failed to compile observatory scene "${next}":`, err);
        }
        idleHandle = window.setTimeout(compileNext, 120);
      };
      idleHandle = window.setTimeout(compileNext, 120);
    };

    try {
      const positionBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

      const texCoordBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), gl.STATIC_DRAW);

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      gl.enableVertexAttribArray(0);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      gl.enableVertexAttribArray(1);
      gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

      // 双离屏 FBO 与支持硬件 Mipmap 的场景纹理对（Pass 2 磨砂地板反射 + 双 FBO 曲面引力滑移无缝折跃）
      const fboA = gl.createFramebuffer();
      const texA = gl.createTexture();
      const fboB = gl.createFramebuffer();
      const texB = gl.createTexture();
      if (!fboA || !texA || !fboB || !texB) {
        if (fboA) gl.deleteFramebuffer(fboA);
        if (texA) gl.deleteTexture(texA);
        if (fboB) gl.deleteFramebuffer(fboB);
        if (texB) gl.deleteTexture(texB);
        throw new Error('Failed to create dual FBO/texture');
      }

      const slots = [
        { fbo: fboA, tex: texA },
        { fbo: fboB, tex: texB },
      ] as const;

      for (const slot of slots) {
        gl.bindTexture(gl.TEXTURE_2D, slot.tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      gl.bindTexture(gl.TEXTURE_2D, null);

      let fboW = 0;
      let fboH = 0;
      let activeSlot: 0 | 1 = 0;
      let activeSlotPopulated = false;
      let renderedScene: ObservatoryScene | null = null;
      let hasPrevSnapshot = false;
      let morphStart: number | null = null;
      let lockedFlightCenter: [number, number] | null = null;
      let lastTransitSeq = transitSeqRef.current;
      let lastFrameNow = 0;

      const ensureFboSize = (w: number, h: number) => {
        // Pass 1 离屏天体以 0.78x 渲染（像素量降约 40%），Pass 2 窗框与地板保持 1.0x 原生锐度
        const rw = Math.max(1, Math.floor(w * 0.78));
        const rh = Math.max(1, Math.floor(h * 0.78));
        if (fboW === rw && fboH === rh) return;
        fboW = rw;
        fboH = rh;
        // 尺寸重建会清空纹理与 Mipmap，重置快照标记防止采样未初始化纹理
        activeSlotPopulated = false;
        hasPrevSnapshot = false;
        morphStart = null;
        for (const slot of slots) {
          gl.bindTexture(gl.TEXTURE_2D, slot.tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, rw, rh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gl.bindFramebuffer(gl.FRAMEBUFFER, slot.fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, slot.tex, 0);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, null);
      };

      // 同步编译：只在驱动不支持并行编译、且场景尚未进入异步队列时作为兜底
      const getSceneProgram = (target: ObservatoryScene): CompiledScene | null => {
        const hit = cache.get(target);
        if (hit) return hit;
        if (failed.has(target) || !vs || COMPLETION_STATUS !== null) return null;
        try {
          const compiled = buildSceneProgram(gl, vs, SCENE_SHADERS[target]);
          cache.set(target, compiled);
          return compiled;
        } catch (err) {
          failed.add(target);
          console.error(`Failed to compile observatory scene "${target}":`, err);
          return null;
        }
      };

      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
        const width = Math.max(1, Math.ceil(rect.width * dpr));
        const height = Math.max(1, Math.ceil(rect.height * dpr));
        const changed = canvas.width !== width || canvas.height !== height;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        ensureFboSize(width, height);
        return changed;
      };

      let frame = 0;

      const drawFrame = (now: number) => {
        if (document.hidden) return;

        startTimeRef.current ??= now;
        const elapsed = (now - startTimeRef.current) / 1000;
        const time = reduced ? 12 : elapsed;

        const dt = lastFrameNow > 0 ? Math.min(0.1, Math.max(0, (now - lastFrameNow) / 1000)) : 1 / 60;
        lastFrameNow = now;
        if (reduced) {
          currParallaxRef.current[0] = 0;
          currParallaxRef.current[1] = 0;
        } else {
          const damp = 1 - Math.exp(-dt * 5.5);
          currParallaxRef.current[0] += (targetParallaxRef.current[0] - currParallaxRef.current[0]) * damp;
          currParallaxRef.current[1] += (targetParallaxRef.current[1] - currParallaxRef.current[1]) * damp;
          if (Math.abs(currParallaxRef.current[0]) < 1e-5 && targetParallaxRef.current[0] === 0) {
            currParallaxRef.current[0] = 0;
          }
          if (Math.abs(currParallaxRef.current[1]) < 1e-5 && targetParallaxRef.current[1] === 0) {
            currParallaxRef.current[1] = 0;
          }
        }

        if (canvas.width === 0 || canvas.height === 0 || fboW === 0) resize();

        if (transitSeqRef.current !== lastTransitSeq) {
          lastTransitSeq = transitSeqRef.current;
          hasPrevSnapshot = false;
          morphStart = null;
          // 跃迁启动瞬时锁死当前灭点，1.55s 全程绝不发生偏移或跳变
          lockedFlightCenter = [warpCenterRef.current[0], warpCenterRef.current[1]];
        }

        let warp = 0;
        let warpFlash = 0;
        let warpDir = 0;
        let activeWarpCenter: [number, number] = warpCenterRef.current;
        if (reduced) {
          transitStartRef.current = null;
          hasPrevSnapshot = false;
          morphStart = null;
          lockedFlightCenter = null;
        } else if (transitStartRef.current !== null) {
          const t = (now - transitStartRef.current) / 1000;
          if (t >= 1.55) {
            transitStartRef.current = null;
            hasPrevSnapshot = false;
            morphStart = null;
            lockedFlightCenter = null;
          } else if (t >= 0) {
            if (lockedFlightCenter) activeWarpCenter = lockedFlightCenter;
            if (t < 0.55) {
              // Phase 1 (0..0.55s): Outbound Spool & Slip Acceleration
              const p = t / 0.55;
              warp = Math.min(1, Math.max(0, p * p * (2.2 - 1.2 * p)));
              warpDir = 1.0;
            } else {
              // Phase 2 (0.55..1.55s): Inbound Deceleration & Orbital Lock
              const q = (t - 0.55) / 1.0;
              warp = Math.pow(Math.max(0, 1.0 - q), 2.4);
              warpDir = -1.0;
            }
            // Peak Anamorphic Horizon Slip centered on scene swap (t = 0.55s)
            warpFlash = Math.exp(-Math.pow((t - 0.55) / 0.13, 2.0));
          }
        }

        // Clear to transparent each frame; static CSS background shows through
        // when no scene program is active (shader compile failure, etc.)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        pollPending();
        const sceneProg = getSceneProgram(sceneRef.current);
        const comp = composite;
        const drewScene = !!(sceneProg && comp && fboW > 0 && fboH > 0);
        if (drewScene && sceneProg && comp) {
          if (sceneRef.current !== renderedScene) {
            if (renderedScene !== null && activeSlotPopulated && transitStartRef.current !== null && !reduced) {
              // 旧槽位已保有上一帧最新场景及其完整 Mipmap，切换活动槽零额外 Pass 1 开销
              activeSlot = activeSlot === 0 ? 1 : 0;
              hasPrevSnapshot = true;
              morphStart = now;
            }
            renderedScene = sceneRef.current;
          }

          let warpMix = 1.0;
          if (hasPrevSnapshot && morphStart !== null) {
            const morphT = Math.min(1, Math.max(0, (now - morphStart) / 420));
            warpMix = morphT;
            if (morphT >= 1.0) {
              hasPrevSnapshot = false;
              morphStart = null;
            }
          }

          const activeFboSlot = slots[activeSlot];
          const prevFboSlot = slots[activeSlot === 0 ? 1 : 0];
          const daylight = themeRef.current === 'light' ? 1.0 : 0.0;

          // Pass 1: 将当前宇宙天体场景渲染至活动离屏 FBO
          gl.bindFramebuffer(gl.FRAMEBUFFER, activeFboSlot.fbo);
          gl.viewport(0, 0, fboW, fboH);
          gl.useProgram(sceneProg.program);
          gl.bindVertexArray(vao);
          gl.uniform1f(sceneProg.time, time);
          gl.uniform2f(sceneProg.resolution, fboW, fboH);
          gl.uniform1f(sceneProg.daylight, daylight);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

          // 硬件生成全套 Mipmap 金字塔，供 Pass 2 磨砂地板做粗糙度模糊反射与动态全局漫反射
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, activeFboSlot.tex);
          gl.generateMipmap(gl.TEXTURE_2D);
          activeSlotPopulated = true;

          // Pass 2: 合成全幅光学景深、极简无框门槛、建筑磨砂石材地板与双 FBO 1.55s 曲面引力滑移折跃
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.useProgram(comp.program);
          gl.bindVertexArray(vao);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, activeFboSlot.tex);
          gl.uniform1i(comp.sceneTex, 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, hasPrevSnapshot ? prevFboSlot.tex : activeFboSlot.tex);
          gl.uniform1i(comp.prevSceneTex, 1);
          gl.uniform2f(comp.resolution, canvas.width, canvas.height);
          gl.uniform1f(comp.time, time);
          gl.uniform1f(comp.daylight, daylight);
          gl.uniform1f(comp.warp, warp);
          gl.uniform1f(comp.warpFlash, warpFlash);
          gl.uniform1f(comp.warpDir, warpDir);
          gl.uniform1f(comp.warpMix, warpMix);
          gl.uniform2f(comp.warpCenter, activeWarpCenter[0], activeWarpCenter[1]);
          gl.uniform1f(comp.warpAngle, (warpAngleRef.current * Math.PI) / 180);
          gl.uniform1f(comp.warpSpin, warpSpinRef.current);
          gl.uniform2f(comp.parallax, currParallaxRef.current[0], currParallaxRef.current[1]);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }

        // 首帧真正绘制出宇宙场景后才释放加载遮罩，避免用户看到空画布
        if (drewScene && !readySentRef.current && onReady) {
          readySentRef.current = true;
          onReady();
        }
      };

      const render = (now: number) => {
        frame = 0;
        if (document.hidden) return;
        // 切到其他标签页时暂停渲染循环，回到观测大厅再继续
        if (!activeRef.current) return;
        drawFrame(now);
        if (!reduced) frame = requestAnimationFrame(render);
      };

      const schedule = () => {
        if (!reduced && !document.hidden && activeRef.current && frame === 0) {
          frame = requestAnimationFrame(render);
        }
      };

      const resume = () => {
        if (document.hidden) return;
        // 隐藏期间容器尺寸可能归零（canvas 会被压到 1px），回来时必须重新同步尺寸
        resize();
        if (reduced) {
          drawFrame(performance.now());
          return;
        }
        // 暂停期间动画时钟仍在走，重绘一帧即可直接追上画面
        drawFrame(performance.now());
        schedule();
      };
      resumeRef.current = resume;

      const onVisibilityChange = () => {
        if (document.hidden) {
          if (frame) {
            cancelAnimationFrame(frame);
            frame = 0;
          }
        } else {
          resume();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      const onPointerMove = (e: PointerEvent) => {
        if (e.pointerType === 'touch') return;
        const w = Math.max(1, window.innerWidth);
        const h = Math.max(1, window.innerHeight);
        targetParallaxRef.current[0] = Math.min(1, Math.max(-1, (e.clientX / w - 0.5) * 2));
        targetParallaxRef.current[1] = Math.min(1, Math.max(-1, (e.clientY / h - 0.5) * 2));
      };
      const onPointerLeave = () => {
        targetParallaxRef.current[0] = 0;
        targetParallaxRef.current[1] = 0;
      };
      if (!reduced) {
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('pointerleave', onPointerLeave, { passive: true });
        document.documentElement.addEventListener('pointerleave', onPointerLeave, { passive: true });
        window.addEventListener('blur', onPointerLeave);
      }

      const syncResizeAndDraw = () => {
        if (resize()) {
          drawFrame(performance.now());
        }
      };
      window.addEventListener('obs:porthole-resize', syncResizeAndDraw);

      redrawRef.current = () => {
        if (reduced) drawFrame(performance.now());
      };

      resize();

      // 首帧绘制后再启动着色器编译：优先让静态星空兜底层与空帧先上屏，避免初始化阻塞首屏
      rafStart = requestAnimationFrame(() => {
        rafStart = 0;
        if (disposed) return;
        startCompilation();
        if (reduced) drawFrame(performance.now());
        else schedule();
      });

      const ro = new ResizeObserver(() => {
        syncResizeAndDraw();
      });
      ro.observe(canvas);

      return () => {
        disposed = true;
        resumeRef.current = null;
        if (timeoutId) window.clearTimeout(timeoutId);
        if (idleHandle !== null) window.clearTimeout(idleHandle);
        if (rafStart) cancelAnimationFrame(rafStart);
        redrawRef.current = null;
        if (!reduced) {
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerleave', onPointerLeave);
          document.documentElement.removeEventListener('pointerleave', onPointerLeave);
          window.removeEventListener('blur', onPointerLeave);
        }
        window.removeEventListener('obs:porthole-resize', syncResizeAndDraw);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (frame) cancelAnimationFrame(frame);
        ro.disconnect();
        for (const item of cache.values()) {
          gl.deleteProgram(item.program);
        }
        cache.clear();
        for (const entry of pending) gl.deleteProgram(entry.program);
        pending.length = 0;
        if (composite) gl.deleteProgram(composite.program);
        gl.deleteFramebuffer(fboA);
        gl.deleteTexture(texA);
        gl.deleteFramebuffer(fboB);
        gl.deleteTexture(texB);
        if (vs) gl.deleteShader(vs);
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(positionBuffer);
        gl.deleteBuffer(texCoordBuffer);
      };
    } catch (error) {
      disposed = true;
      if (timeoutId) window.clearTimeout(timeoutId);
      if (idleHandle !== null) window.clearTimeout(idleHandle);
      if (rafStart) cancelAnimationFrame(rafStart);
      if (vs) gl.deleteShader(vs);
      console.error('WebGL initialization error:', error);
    }
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={className ? `observatory-canvas ${className}` : 'observatory-canvas'}
      style={{ opacity, display: 'block', width: '100%', height: '100%' }}
      aria-hidden="true"
    />
  );
}
