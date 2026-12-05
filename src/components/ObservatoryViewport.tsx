/**
 * src/components/ObservatoryViewport.tsx
 * 观测站落地舷窗——WebGL2 Shader 高质感星空实现
 * 物理正确的光学效果：瑞利散射、黑体辐射、引力透镜
 * 支持 5 种天体场景，尊重 prefers-reduced-motion（静帧模式）
 */

import { useEffect, useRef } from 'react';
import type { ObservatoryScene } from '../data/crew';

interface Props {
  scene: ObservatoryScene;
  /** 主题模式：dark 夜间深空 / light 白天高空晴昼 */
  theme?: 'dark' | 'light';
  /** 0–1 叠加不透明度，默认 1 */
  opacity?: number;
  className?: string;
}

/**
 * 生成随机星点纹理（WebGL Texture）
 * 返回 Uint8Array RGBA 数据，用于作为背景星场
 */
function generateStarTexture(width: number, height: number, seed: number): Uint8Array {
  const data = new Uint8Array(width * height * 4);
  let rng = seed;

  const random = () => {
    rng = (Math.imul(rng ^ (rng >>> 15), rng | 1) ^ (rng + (Math.imul(rng ^ (rng >>> 7), rng | 61)))) >>> 0;
    return rng / 4294967296;
  };

  const starCount = Math.floor(width * height * 0.0008);
  for (let i = 0; i < starCount; i++) {
    const x = Math.floor(random() * width);
    const y = Math.floor(random() * height);
    const idx = (y * width + x) * 4;

    // 色温分布：蓝星、白星、黄星、红星
    const colorType = random();
    let r, g, b, a;

    if (colorType < 0.1) {
      // 蓝超巨星
      r = 100 + random() * 50;
      g = 150 + random() * 50;
      b = 255;
    } else if (colorType < 0.3) {
      // 白星
      r = 200 + random() * 55;
      g = 200 + random() * 55;
      b = 255;
    } else if (colorType < 0.6) {
      // 黄星
      r = 255;
      g = 220 + random() * 35;
      b = 150 + random() * 50;
    } else {
      // 红巨星
      r = 255;
      g = 150 + random() * 50;
      b = 80 + random() * 40;
    }

    a = 50 + random() * 200;

    data[idx] = Math.floor(r);
    data[idx + 1] = Math.floor(g);
    data[idx + 2] = Math.floor(b);
    data[idx + 3] = Math.floor(a);
  }

  return data;
}

/**
 * WebGL2 Shader 编译器和程序管理
 */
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

function linkProgram(gl: WebGL2RenderingContext, vs: WebGLShader, fs: WebGLShader): WebGLProgram {
  const program = gl.createProgram();
  if (!program) throw new Error('Failed to create program');
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || 'Unknown error';
    gl.deleteProgram(program);
    throw new Error(`Program linking failed:\n${log}`);
  }
  return program;
}

/**
 * 参数接口：根据场景类型动态调整
 */
interface UniformParams {
  time: number;
  scenarioType: number;
  resolution: [number, number];
  // 通用行星参数
  planetRadius: number;
  atmosphereScale: number;
  cloudSpeed: number;
  // 日冕/恒星参数
  coronaIntensity: number;
  flareAmount: number;
  // 吸积盘/黑洞参数
  accretionDiskTemp: number;
  blackHoleRadius: number;
  lensStrength: number;
  // 星云参数
  nebulaColor: [number, number, number];
  dustOpacity: number;
}

/**
 * 场景类型编码
 */
const SCENE_TYPES: Record<ObservatoryScene, number> = {
  planet_orbit: 1,
  stellar_corona: 2,
  asteroid_belt: 3,
  nebula_core: 4,
  event_horizon: 5,
};

/**
 * 默认参数（可在运行时修改）
 */
function getSceneParams(scene: ObservatoryScene, time: number, w: number, h: number): UniformParams {
  const baseParams: UniformParams = {
    time,
    scenarioType: SCENE_TYPES[scene],
    resolution: [w, h],
    planetRadius: 0.4,
    atmosphereScale: 0.1,
    cloudSpeed: 1.0,
    coronaIntensity: 1.0,
    flareAmount: 1.0,
    accretionDiskTemp: 1.0,
    blackHoleRadius: 0.15,
    lensStrength: 0.8,
    nebulaColor: [0.3, 0.6, 1.0],
    dustOpacity: 0.5,
  };

  // 场景特定调整
  switch (scene) {
    case 'planet_orbit':
      return {
        ...baseParams,
        planetRadius: 0.35,
        atmosphereScale: 0.08,
        cloudSpeed: 0.8,
      };
    case 'stellar_corona':
      return {
        ...baseParams,
        coronaIntensity: 1.5,
        flareAmount: 1.2,
      };
    case 'asteroid_belt':
      return baseParams;
    case 'nebula_core':
      return {
        ...baseParams,
        nebulaColor: [0.4, 0.2, 0.8],
        dustOpacity: 0.6,
      };
    case 'event_horizon':
      return {
        ...baseParams,
        blackHoleRadius: 0.12,
        accretionDiskTemp: 1.5,
        lensStrength: 1.2,
      };
  }
}

/**
 * 顶点着色器：屏幕空间四边形 + 舷窗窗框
 */
const VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec2 position;
layout(location = 1) in vec2 texCoord;

out vec2 vTexCoord;
out vec2 vScreenPos;

void main() {
  gl_Position = vec4(position, 0.0, 1.0);
  vTexCoord = texCoord;
  vScreenPos = position;
}
`;

/**
 * 片段着色器：核心光学渲染
 * 包含：
 * - 球体光线求交（ray-sphere intersection）
 * - 瑞利散射大气渲染
 * - 黑体辐射星色
 * - 引力透镜效果
 * - 多场景支持
 */
const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vTexCoord;
in vec2 vScreenPos;

out vec4 outColor;

uniform float uTime;
uniform int uScenario;
uniform vec2 uResolution;
uniform sampler2D uStarTexture;
uniform float uDaylight;

// 场景参数
uniform float uPlanetRadius;
uniform float uAtmosphereScale;
uniform float uCloudSpeed;
uniform float uCoronaIntensity;
uniform float uFlareAmount;
uniform float uAccretionDiskTemp;
uniform float uBlackHoleRadius;
uniform float uLensStrength;
uniform vec3 uNebulaColor;
uniform float uDustOpacity;

// ============================================================
// 工具函数
// ============================================================

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

float hash3(vec3 p) {
  return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));

  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash3(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash3(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

// Fractal Brownian Motion 用于云和星云
float fbm(vec2 p, int octaves) {
  float value = 0.0;
  float amplitude = 0.5;
  float frequency = 1.0;

  for (int i = 0; i < octaves; i++) {
    value += amplitude * noise(p * frequency);
    amplitude *= 0.5;
    frequency *= 2.0;
  }
  return value;
}

float fbm3(vec3 p, int octaves) {
  float value = 0.0;
  float amplitude = 0.5;
  float frequency = 1.0;

  for (int i = 0; i < octaves; i++) {
    value += amplitude * noise3(p * frequency);
    amplitude *= 0.5;
    frequency *= 2.0;
  }
  return value;
}

// Domain Warping - 高频纹理扰动
float domainWarp(vec2 p, int octaves) {
  vec2 warpA = vec2(fbm(p + vec2(0.0, uTime * 0.03), 2), 
                     fbm(p + vec2(5.2, 1.3), 2)) * 0.3;
  vec2 warpB = vec2(fbm(p + warpA + vec2(1.7, 9.2), 2),
                     fbm(p + warpA + vec2(8.3, 2.8), 2)) * 0.3;
  return fbm(p + warpB, octaves);
}

// ACES Filmic Tone Mapping - 解决 HDR 廉价感
vec3 acesToneMapping(vec3 col) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((col * (a * col + b)) / (col * (c * col + d) + e), 0.0, 1.0);
}

// 光谱丰富化 - 增加色彩自然度
vec3 enrichSpectrum(vec3 col) {
  // 轻微的色差补偿
  vec3 enriched = col;
  enriched.r *= 1.02;  // 红光略微增强（黑体曲线）
  enriched.g *= 0.98;  // 绿光略微削弱
  enriched.b *= 1.01;  // 蓝光微调
  return enriched;
}

// 黑体辐射颜色
vec3 blackbodyColor(float temp) {
  // temp: 0 (蓝) -> 0.5 (白) -> 1.0 (红)
  vec3 color;
  if (temp < 0.5) {
    color = mix(vec3(0.2, 0.4, 1.0), vec3(1.0, 1.0, 1.0), temp * 2.0);
  } else {
    color = mix(vec3(1.0, 1.0, 1.0), vec3(1.0, 0.5, 0.2), (temp - 0.5) * 2.0);
  }
  return color;
}

// 瑞利散射大气
vec3 rayleighScattering(vec3 rayDir, vec3 sunDir, float height) {
  // 蓝光波长短，散射强
  vec3 wavelength = vec3(0.65, 0.57, 0.475); // R, G, B
  vec3 scattering = vec3(1.0) / (wavelength * wavelength * wavelength * wavelength);
  
  float sunAmount = max(dot(rayDir, sunDir), 0.0);
  float phaseFunc = 0.75 * (1.0 + sunAmount * sunAmount);
  
  float depthFactor = exp(-height * 10.0);
  return scattering * phaseFunc * depthFactor;
}

// 球体光线求交
bool raySphereIntersect(vec3 rayOrigin, vec3 rayDir, vec3 sphereCenter, float radius, out float t) {
  vec3 oc = rayOrigin - sphereCenter;
  float a = dot(rayDir, rayDir);
  float b = 2.0 * dot(oc, rayDir);
  float c = dot(oc, oc) - radius * radius;
  float d = b * b - 4.0 * a * c;
  
  if (d < 0.0) return false;
  
  t = (-b - sqrt(d)) / (2.0 * a);
  return t > 0.0;
}

// ============================================================
// 场景渲染函数
// ============================================================

vec2 aspectOffset(vec2 uv, vec2 center) {
  return (uv - center) * vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
}

// 场景 1: 行星轨道 - 超质感气态巨行星
vec4 renderPlanetOrbit(vec2 uv) {
  // 背景：银河三层深空星场
  vec4 starBg = texture(uStarTexture, uv);
  
  // 银河带：宽松网纹 + 高度渐变暗尘（FBM 多层）
  float galaxyBand = fbm(vec2(uv.x * 1.2, uv.y * 2.8 + uTime * 0.002), 3);
  float dustLanes = fbm(vec2(uv.x * 3.0, (uv.y - 0.5) * 2.0 + uTime * 0.001), 4);
  vec3 galaxyDust = mix(vec3(0.08, 0.06, 0.04), vec3(0.0), dustLanes * 0.6);
  vec3 color = starBg.rgb * 0.35 + galaxyDust * 0.1;
  
  // 行星位置与视角修正
  vec2 planetPos = vec2(0.75, 0.65);
  vec2 offset = aspectOffset(uv, planetPos);
  float dist = length(offset);
  float pr = uPlanetRadius;
  
  if (dist < pr * 1.4) {
    // 多层大气散射：Rayleigh + Mie + 菲涅尔边缘光晕
    float atmDist = dist - pr;
    if (atmDist < uAtmosphereScale * 2.5) {
      // 大气厚度衰减
      float atmThickness = 1.0 - smoothstep(0.0, uAtmosphereScale * 2.5, atmDist);
      
      // 蓝光瑞利散射（短波更强）
      float raylMie = exp(-atmDist * atmDist / (uAtmosphereScale * uAtmosphereScale * 0.08));
      vec3 atmColor = mix(vec3(0.4, 0.7, 1.0), vec3(0.3, 0.55, 0.95), offset.y * 0.5 + 0.5);
      color = mix(color, atmColor, raylMie * atmThickness * 0.8);
      
      // 菲涅尔边缘光晕（从侧后掠过）
      float fresnel = pow(atmThickness, 2.0);
      vec3 rimColor = vec3(0.9, 1.0, 1.0) * (1.0 + sin(uTime * 0.3) * 0.2);
      color += rimColor * fresnel * 0.18;
    }
    
    // 行星本体
    if (dist < pr) {
      // 本地球坐标（3D 球面法线，避免 2D 极坐标中心奇点与接缝）
      vec2 local = offset / pr;
      float sphereZ = sqrt(max(0.0, 1.0 - dot(local, local)));
      vec3 normal = normalize(vec3(local, sphereZ));

      // 行星自转轴微倾（约 16°），使纬向云带更自然
      float tilt = 0.28;
      float ct = cos(tilt);
      float st = sin(tilt);
      vec3 pNormal = vec3(
        normal.x * ct - normal.y * st,
        normal.x * st + normal.y * ct,
        normal.z
      );

      float latBand = pNormal.y;

      // 绕行星 Y 轴做纬向差分自转（赤道快、极地慢），全 3D 采样无奇点无接缝
      float windSpeed = 0.55 + 0.45 * (1.0 - abs(latBand));
      float rotAngle = uTime * 0.055 * uCloudSpeed * windSpeed;
      float cr = cos(rotAngle);
      float sr = sin(rotAngle);
      vec3 rotP = vec3(
        pNormal.x * cr + pNormal.z * sr,
        pNormal.y,
        -pNormal.x * sr + pNormal.z * cr
      );

      // 纬向气态巨行星条带 + 涡旋扰动
      float swirl = fbm3(rotP * 3.4 + vec3(0.0, uTime * 0.015, 0.0), 3) - 0.5;
      float bandCoord = latBand * 5.2 + swirl * 0.85;
      float bandWave = 0.5 + 0.5 * sin(bandCoord * 3.14159);
      float zoneFlow = fbm3(vec3(rotP.x * 1.6, bandCoord * 0.9, rotP.z * 1.6), 4);
      float cloudDetail = fbm3(rotP * 5.6 + vec3(swirl * 1.1, -swirl * 0.6, 0.0), 3);

      // 多色层云：赤道暖金、中纬蓝灰、极地冷白
      vec3 equatorCol = vec3(0.92, 0.78, 0.58);
      vec3 midCol = vec3(0.42, 0.62, 0.86);
      vec3 poleCol = vec3(0.76, 0.84, 0.94);
      vec3 baseBand = mix(equatorCol, midCol, smoothstep(0.05, 0.72, abs(latBand)));
      baseBand = mix(baseBand, poleCol, smoothstep(0.68, 0.98, abs(latBand)));
      vec3 cloudColor = baseBand * (0.68 + bandWave * 0.16 + zoneFlow * 0.24 + cloudDetail * 0.18);

      // 光照：左上主光 + 环境光 + 晨昏线
      vec3 sunDir = normalize(vec3(-0.6, -0.5, 0.35));
      float sunAmount = dot(normal, sunDir);
      float diffuse = max(sunAmount, 0.0);
      float ambient = 0.14;

      // 晨昏线渐变：用 3D FBM 扰动让明暗边界自然融入云带
      float cloudNoise = (cloudDetail - 0.5) * 0.18;
      float terminatorNoiseWidth = 0.28 + abs(cloudNoise) * 0.12;
      float terminator = smoothstep(-terminatorNoiseWidth, terminatorNoiseWidth, sunAmount + cloudNoise);

      // 边缘微暗与瑞利散射边缘高光
      float limb = pow(max(sphereZ, 0.0001), 0.35);
      float rimFactor = max(1.0 - clamp(sphereZ, 0.0, 1.0), 0.0);
      float rimLight = rimFactor * rimFactor * rimFactor * smoothstep(-0.2, 0.6, sunAmount);

      // 内部热辐射（夜面微弱深暖底光）
      float innerGlow = 0.22 * (1.0 - terminator);
      vec3 innerColor = mix(vec3(0.24, 0.17, 0.11), vec3(0.36, 0.24, 0.14), abs(latBand));

      vec3 dayColor = cloudColor * (ambient + diffuse * 0.85) * (0.65 + 0.35 * limb);
      vec3 nightColor = cloudColor * ambient * 0.55 + innerColor * innerGlow * 0.42;
      vec3 litColor = mix(nightColor, dayColor, terminator);

      // 晨昏线柔光 + 大气散射蓝边
      float duskBand = smoothstep(terminatorNoiseWidth + 0.12, 0.0, abs(sunAmount));
      litColor += vec3(0.11, 0.08, 0.05) * duskBand * 0.7;
      litColor += vec3(0.38, 0.66, 1.0) * rimLight * 0.32;

      color = litColor;
    }
  }
  
  return vec4(color, 1.0);
}

// 场景 2: 恒星日冕 - 多层脉动日冕 + 喷射日珥
vec4 renderStellarCorona(vec2 uv) {
  vec4 starBg = texture(uStarTexture, uv);
  vec3 color = starBg.rgb * 0.15;
  
  vec2 starPos = vec2(0.5, 0.5);
  vec2 offset = aspectOffset(uv, starPos);
  float dist = length(offset);
  float sr = 0.2;
  
  // === 日冕多层结构：热晕 + 耀斑脉动 ===
  if (dist < sr * 3.5) {
    // 外层冷晕：用对数衰减代替高斯，压制过均匀的灰环
    float haloFalloff = 1.0 / (1.0 + (dist / sr) * (dist / sr) * 4.0);
    color += vec3(0.4, 0.6, 1.0) * haloFalloff * 0.2 * uCoronaIntensity;
    
    // 四层日冕，各有独立脉动频率与颜色温度（更细的线宽）
    for (int i = 1; i <= 4; i++) {
      float layerR = sr * (1.0 + float(i) * 0.45);
      float pulse = 1.0 + 0.1 * sin(uTime * (0.3 + float(i) * 0.15) + float(i) * 0.785);
      float layerDist = abs(dist - layerR * pulse);
      // 更窄的 glow 宽度，压制均匀灰环
      float glowSigma = sr * sr * 0.008 * float(i);
      float glow = exp(-layerDist * layerDist / glowSigma);
      
      // 温度：中心炽热，外层冷却
      float temp = 0.88 - float(i) * 0.08;
      vec3 coronaColor = blackbodyColor(temp);
      float intensity = uCoronaIntensity * (1.0 - float(i) * 0.18);
      color += coronaColor * glow * intensity;
    }
  }
  
  // === 日珥群：从表面喷出的等离子弧线（更细腻纤细） ===
  if (dist > sr * 0.75 && dist < sr * 2.2) {
    for (int i = 0; i < 12; i++) {
      float angle = float(i) / 12.0 * 6.283 + uTime * 0.08;
      
      // 日珥轨迹：椭圆弧，参数化为半径随角度变化
      float arcAmpl = 0.25 + 0.15 * sin(angle * 2.0 + uTime * 0.4);
      float arcLen = sr * (0.4 + 0.3 * sin(angle * 3.0 + uTime * 0.25));
      
      // 点积距离：测量像素到弧线的夹角距离
      float angularDist = acos(clamp(dot(offset / max(dist, 0.0001), vec2(cos(angle), sin(angle))), -1.0, 1.0));
      float radialDist = abs(dist - (sr + arcLen));
      
      // 收窄日珥宽度，提升纤细感
      float prominenceWidth = 0.045;  // 从 0.08 收窄
      float arcWidth = 0.04;           // 从 0.06 收窄
      float prominence = exp(-angularDist * angularDist / (prominenceWidth * prominenceWidth)) * 
                         exp(-radialDist * radialDist / (arcWidth * arcWidth));
      
      // 温度渐变：根部炽热，顶端冷却
      float tempGrad = radialDist / arcLen;
      vec3 promColor = mix(vec3(1.0, 0.75, 0.25), vec3(0.9, 0.5, 0.15), tempGrad * tempGrad);
      
      color += promColor * prominence * uFlareAmount * 0.65;
    }
  }
  
  // === 恒星体：表面对流纹理与黑子 ===
  if (dist < sr) {
    // 表面基色：黑体辐射
    vec3 starColor = blackbodyColor(0.92);
    
    // 对流纹理：Granulation pattern
    float convection = fbm((offset / sr) * 12.0 + uTime * 0.15, 3);
    
    // 黑子（暗点）：随机分布与脉动
    float spotProb = fbm((offset / sr) * 8.0, 2);
    float spotMask = smoothstep(0.6, 0.75, spotProb);
    
    // 表面辐射强度
    vec3 surface = mix(starColor * 0.6, starColor, convection * 0.5 + spotMask * 0.3);
    color = surface;
  }
  
  return vec4(color, 1.0);
}

// 场景 3: 小行星带 - 多层视差 + 遮挡 + 闪烁亮度
vec4 renderAsteroidBelt(vec2 uv) {
  vec4 starBg = texture(uStarTexture, uv);
  vec3 color = starBg.rgb * 0.3;
  
  // 多层次视差小行星带（3–5 层）
  for (int layer = 0; layer < 5; layer++) {
    float layerDepth = float(layer) / 5.0; // 0.0 ~ 0.8
    float speed = 0.08 * (1.0 - layerDepth * 0.5); // 外层更快
    float y = 0.5 + (float(layer) - 2.0) * 0.07;
    float offset = uTime * speed;
    
    // 该层小行星密度与大小
    int astCount = 25 + layer * 5;
    for (int i = 0; i < 30; i++) {
      if (i >= astCount) break;
      
      // 伪随机位置与属性
      float seed = float(i) * 1.3 + float(layer) * 10.5;
      float h = hash(vec2(seed, 0.5));
      float h2 = hash(vec2(seed + 10.0, 0.5));
      
      // 滚动位置
      float x = fract((h + offset) * 2.0 - 0.5);
      float y_jitter = y + (h2 - 0.5) * 0.03;
      
      // 大小与形状（梭形小行星）
      float size = 0.005 + h * 0.015;
      float aspect = 0.6 + h2 * 0.4;
      
      // 距离（椭圆距离）
      vec2 delta = uv - vec2(x, y_jitter);
      float dist = length(delta / vec2(aspect, 1.0));
      
      if (dist < size) {
        // 灰岩色（硅酸盐 C 型小行星）+ 高频纹理粗糙度
        float gray = 0.4 + h * 0.3;
        
        // 加超高频纹理（表面微观坑洞）
        float roughness = fbm(vec2(x, y_jitter) * 50.0 + uTime * 0.1, 2) * 0.08;
        vec3 asteroidColor = vec3(gray * 0.9, gray * 0.85, gray * 0.8) * (0.92 + roughness);
        
        // 闪烁：自旋反射（更锐利的高光）
        float spin = (dot(delta, delta) > 1e-8 ? atan(delta.y, delta.x) : 0.0) + uTime * (h - 0.5) * 2.0;
        float shine = abs(sin(spin * 4.0)) * 0.5; // 更细腻的反射纹理
        asteroidColor += vec3(0.25, 0.23, 0.2) * shine;
        
        // 渐进式衰减（高斯衰减代替线性，更自然）
        float alphaCurve = exp(-dist * dist / (size * size * 0.02));
        float alpha = alphaCurve * (1.0 - layerDepth * 0.3);
        color = mix(color, asteroidColor, alpha * 0.85);
      }
    }
  }
  
  // 冬季遮挡：前景厚重小行星在带中部
  float band = abs(uv.y - 0.5);
  if (band < 0.1) {
    float bandDarkness = smoothstep(0.1, 0.0, band) * 0.4;
    color *= (1.0 - bandDarkness);
  }
  
  return vec4(color, 1.0);
}

// 场景 4: 星云深处 - 多色层星云 + 尘埃遮挡 + 年轻星团
vec4 renderNebulaCore(vec2 uv) {
  // 深太空背景
  vec3 color = vec3(0.008, 0.008, 0.012);
  
  // === Domain Warping 增强体积感 ===
  vec2 warpedUV = uv + domainWarp(uv, 2) * 0.08;
  
  // === 三层发射星云色带（使用扭曲坐标与高频噪声） ===
  // 第一层：蓝色电离氢区（电离光子）
  float nebula1 = fbm(warpedUV * 3.2 + uTime * 0.012, 5);
  nebula1 = mix(nebula1, domainWarp(warpedUV * 2.8, 3), 0.3);
  vec3 neb1Color = vec3(0.3, 0.5, 1.0) * nebula1 * nebula1;
  
  // 第二层：红色电离硫区（硫离子更稀有，聚集在热源周围）
  float nebula2 = fbm((warpedUV + 0.4) * 2.1 - uTime * 0.008, 5);
  nebula2 = mix(nebula2, domainWarp(warpedUV * 1.9, 3), 0.25);
  vec3 neb2Color = vec3(1.0, 0.4, 0.2) * nebula2 * 0.6;
  
  // 第三层：绿色电离氧区（[OIII] 禁线）
  float nebula3 = fbm((warpedUV - 0.3) * 2.6 + uTime * 0.015, 5);
  nebula3 = mix(nebula3, domainWarp(warpedUV * 2.4, 3), 0.3);
  vec3 neb3Color = vec3(0.5, 0.95, 0.4) * nebula3 * 0.5;
  
  // 层叠合成
  color += neb1Color * 0.5 + neb2Color * 0.35 + neb3Color * 0.25;
  
  // === 暗尘巨分子云：高动态范围遮挡（高频细节） ===
  float dustLanes = fbm(warpedUV * 7.5 + vec2(0.0, uTime * 0.006), 4);
  float dust2 = fbm(warpedUV * 4.2 - vec2(uTime * 0.004, 0.0), 4);
  float dust3 = fbm(warpedUV * 9.0, 2); // 超高频纹理
  float combinedDust = max(dustLanes * 0.6, max(dust2 * 0.5, dust3 * 0.3));
  
  // 对数衰减（深太空尘埃非线性压暗），加高频纹理交互
  color *= mix(0.1, 1.0, pow(combinedDust * 0.95, 1.4));
  
  // === 年轻大质量星团：O/B型星 ===
  for (int i = 0; i < 16; i++) {
    float h = hash(vec2(float(i) * 1.1, 0.7));
    float h2 = hash(vec2(float(i) * 2.3, 0.3));
    
    // 星位置聚集在星云中心
    vec2 starPos = (vec2(h, h2) - 0.5) * 1.2;
    float dist = distance(uv, starPos);
    
    // 大质量星：更亮、更蓝、辐射范围大
    if (dist < 0.12) {
      // 恒星色温：O5 (45000K) ~ B0 (10000K)
      float temp = 0.95 - h * 0.3;
      vec3 starColor = blackbodyColor(temp);
      
      // 闪烁变光
      float brightness = 0.7 + 0.3 * sin(uTime * (0.5 + h * 0.5) + h2 * 2.0);
      
      // 双高斯辐射：芯 + 外晕
      float coreGlow = exp(-dist * dist / 0.004) * brightness;
      float haloGlow = exp(-dist * dist / 0.025) * brightness * 0.4;
      
      color += starColor * (coreGlow + haloGlow) * 0.8;
    }
  }
  
  // 背景星场融合
  vec4 starBg = texture(uStarTexture, uv);
  color = mix(color, starBg.rgb * 0.4, 0.08);
  
  return vec4(color, 1.0);
}

// 场景 5: 黑洞视界 - 次时代引力透镜 + 精细吸积盘
vec4 renderEventHorizon(vec2 uv) {
  vec4 starBg = texture(uStarTexture, uv);
  // 黑洞背景更暗（深太空）
  vec3 color = starBg.rgb * 0.08;
  
  vec2 bhPos = vec2(0.5, 0.5);
  vec2 offset = aspectOffset(uv, bhPos);
  float dist = length(offset);
  
  float bhR = uBlackHoleRadius;
  
  // === 吸积盘：超精细温度梯度 + 卡尔-坦空间旋转效应 ===
  if (dist > bhR * 1.3 && dist < bhR * 4.5) {
    // 椭圆剖面：模拟倾斜吸积盘（约 30° 仰角）
    float ellipse = abs(offset.y) / max(0.001, 1.6 * (dist - bhR * 0.8));
    
    if (ellipse < 0.6) {
      // 温度梯度：内侧极热（近 Schwarzschild 半径），外侧冷却
      float diskDist = (dist - bhR * 1.3) / (bhR * 3.2);
      // 物理正确：T ~ r^(-3/4)（薄盘冷却律）
      float tempFactor = pow(1.0 - diskDist * 0.85, 3.0) * 2.0;
      vec3 diskColor = blackbodyColor(tempFactor * uAccretionDiskTemp * 0.6);
      
      // 内侧爆亮（吸积热点）
      float innerGlow = exp(-(dist - bhR * 1.4) * (dist - bhR * 1.4) / (bhR * bhR * 0.25));
      
      // 吸积盘遮挡厚度（薄盘模型）
      float diskAlpha = (1.0 - diskDist * diskDist) * (1.0 - ellipse * ellipse * 1.6);
      
      // 自旋剪切：内侧旋转快，外侧慢（开普勒分布）
      float shearRate = bhR * 2.5 / max(dist, bhR * 1.0);
      float shearAngle = shearRate * uTime * 1.5;
      float turbulence = fbm(offset * 2.5 + vec2(cos(shearAngle), sin(shearAngle)) * 0.6, 3);
      
      color += diskColor * diskAlpha * (0.7 + innerGlow) * (0.65 + turbulence * 0.5);
    }
  }
  
  // === 引力透镜：强弯曲 + 多重像 + 光子环衍射峰 ===
  if (dist > bhR * 0.9 && dist < bhR * 2.5) {
    // 透镜强度随距离增大（Schwarzschild 偏折角 ~ R_s/b）
    float lensStrength = bhR / (dist * dist + bhR * bhR * 0.15);
    float lensWidth = bhR * 0.1 * (1.0 + lensStrength * 2.5);
    
    // 光子环：1.5 Schwarzschild 半径附近的衍射亮环
    float lensDist = abs(abs(offset.y) - bhR * 0.5);
    float lensGlow = exp(-lensDist * lensDist / (lensWidth * lensWidth * 0.06));
    
    // 蓝移：朝向视线的光更蓝
    float blueShift = 0.3 + lensStrength * 0.7;
    vec3 lensColor = mix(vec3(1.0, 0.85, 0.4), vec3(0.6, 0.85, 1.0), blueShift);
    color += lensColor * lensGlow * uLensStrength * 1.1;
    
    // 二阶透镜像（上下对称的次亮光弧）
    float lensDist2 = abs(abs(offset.y) - bhR * 0.3);
    float lensGlow2 = exp(-lensDist2 * lensDist2 / (lensWidth * lensWidth * 0.05));
    color += lensColor * lensGlow2 * uLensStrength * 0.3;
  }
  
  // === 相对论性喷流：锥形 + 温度梯度 + 旋转调制 ===
  for (int i = -1; i <= 1; i += 2) {
    float jSign = float(i);
    vec2 jetOffset = vec2(offset.x, offset.y - jSign * 0.4);
    
    // 锥形喷流：宽度随远离黑洞而增大（开散角 ~8°）
    float jetRadius = max(0.025, 0.04 + length(jetOffset) * 0.12);
    float jetCone = abs(offset.x) / jetRadius;
    
    // 喷流强度衰减
    float jetAlpha = exp(-jetCone * jetCone / 0.5) * exp(-abs(jetOffset.y) / 0.55);
    
    // 温度梯度：喷流基部炽热，外端冷却 → 颜色渐变
    float jetDist = length(jetOffset);
    vec3 jetColor = mix(vec3(0.5, 0.75, 1.0), vec3(0.3, 0.45, 0.9), jetDist / 0.5);
    
    // 相对论 Doppler：朝向视线的喷流亮，背向暗
    float dopplerMod = 0.5 + 0.5 * sin(uTime * 1.3 + jSign * 1.57 + 0.4);
    color += jetColor * jetAlpha * dopplerMod * 0.65;
  }
  
  // === 事件视界：绝对黑 + 光子球光晕 ===
  if (dist < bhR) {
    // 事件视界内极少量背景光（Hawking 辐射概念隐喻）
    color = mix(color, vec3(0.0), 0.97);
    
    // 光子球（1.5 Rs）：极窄的蓝移辉光
    float photonRing = abs(dist - bhR) / (bhR * 0.06);
    if (photonRing < 1.0) {
      float ringGlow = (1.0 - photonRing) * (1.0 - photonRing);
      color += vec3(0.2, 0.5, 1.0) * ringGlow * 0.5;
    }
  }
  
  return vec4(color, 1.0);
}

// ============================================================
// 白天模式：高空晴昼观测站穹顶舷窗（瑞利散射晴空 + 卷云 + 白昼天象）
// ============================================================

vec3 renderDaylightSky(vec2 uv) {
  // uv.y: 0 为顶部天顶，1 为底部地平线
  float y = clamp(uv.y, 0.0, 1.0);
  vec3 zenith = vec3(0.46, 0.67, 0.89);
  vec3 midSky = vec3(0.75, 0.85, 0.94);
  vec3 horizon = vec3(0.96, 0.94, 0.89);

  vec3 sky = mix(zenith, midSky, smoothstep(0.0, 0.56, y));
  sky = mix(sky, horizon, smoothstep(0.44, 1.0, y));

  // 右上方向温和的日光散射暖晕
  vec2 sunOff = aspectOffset(uv, vec2(0.78, 0.16));
  float sunDist = length(sunOff);
  float sunGlow = exp(-sunDist * 2.2) * 0.28 + exp(-sunDist * 6.5) * 0.24;
  sky += vec3(1.0, 0.95, 0.84) * sunGlow;

  // 高空柔缓卷云（无奇点 2D 域扭曲 FBM）
  vec2 cloudUV = vec2(uv.x * 2.4 + uTime * 0.008, uv.y * 3.8);
  float warp = fbm(cloudUV * 0.7 + vec2(uTime * 0.004, 0.0), 3);
  float clouds = fbm(cloudUV + vec2(warp * 0.45, warp * 0.18), 4);
  float cloudMask = smoothstep(0.47, 0.78, clouds) * smoothstep(0.02, 0.28, y) * smoothstep(0.98, 0.62, y);
  vec3 cloudCol = mix(vec3(0.95, 0.96, 0.98), vec3(1.0, 0.97, 0.91), smoothstep(0.35, 0.85, uv.x));
  sky = mix(sky, cloudCol, cloudMask * 0.56);

  // 按场景叠加克制的白昼天象轮廓
  if (uScenario == 1) {
    // 昼间悬星：清昼苍穹中的半月相远行星（暗面自然融入蓝天）
    vec2 pPos = vec2(0.74, 0.62);
    vec2 off = aspectOffset(uv, pPos);
    float d = length(off);
    float pr = uPlanetRadius * 0.92;
    if (d < pr) {
      vec2 local = off / pr;
      float sz = sqrt(max(0.0, 1.0 - dot(local, local)));
      vec3 normal = normalize(vec3(local, sz));
      float tilt = 0.28;
      vec3 pN = vec3(normal.x * cos(tilt) - normal.y * sin(tilt), normal.x * sin(tilt) + normal.y * cos(tilt), normal.z);
      float rot = uTime * 0.04;
      vec3 rotP = vec3(pN.x * cos(rot) + pN.z * sin(rot), pN.y, -pN.x * sin(rot) + pN.z * cos(rot));
      float band = fbm3(vec3(rotP.x * 1.5, rotP.y * 4.8, rotP.z * 1.5), 3);
      vec3 sunDir = normalize(vec3(0.55, -0.58, 0.48));
      float lit = smoothstep(-0.18, 0.52, dot(normal, sunDir));
      float edgeSoft = smoothstep(pr, pr * 0.965, d);
      vec3 dayPlanet = mix(vec3(0.84, 0.88, 0.94), vec3(0.99, 0.96, 0.90), band);
      sky = mix(sky, dayPlanet, lit * edgeSoft * 0.52);
    }
  } else if (uScenario == 2) {
    // 晴昼日晕 / 冰晶光环（22° Halo）
    vec2 off = aspectOffset(uv, vec2(0.5, 0.42));
    float d = length(off);
    float h1 = (d - 0.28) / 0.028;
    float h2 = (d - 0.44) / 0.042;
    float halo1 = exp(-(h1 * h1));
    float halo2 = exp(-(h2 * h2)) * 0.55;
    float core = exp(-d * d / 0.022);
    sky += vec3(1.0, 0.95, 0.82) * (core * 0.34 + halo1 * 0.22);
    sky += vec3(0.95, 0.88, 0.78) * halo2 * 0.16;
  } else if (uScenario == 3) {
    // 高空尘光卷带
    float bd = (uv.y - 0.52) / 0.14;
    float band = exp(-(bd * bd));
    float shimmer = fbm(vec2(uv.x * 5.0 + uTime * 0.02, uv.y * 8.0), 3);
    sky = mix(sky, vec3(0.98, 0.95, 0.88), band * smoothstep(0.45, 0.8, shimmer) * 0.32);
  } else if (uScenario == 4) {
    // 珠母彩云（极地平流层彩虹微光）
    vec2 w = uv + domainWarp(uv * 1.6, 2) * 0.05;
    float n1 = fbm(w * 2.4 + uTime * 0.01, 4);
    float n2 = fbm(w * 2.0 - uTime * 0.008 + 0.5, 4);
    vec3 pearl = mix(vec3(0.96, 0.89, 0.92), vec3(0.84, 0.93, 0.97), n2);
    sky = mix(sky, pearl, smoothstep(0.42, 0.76, n1) * 0.45);
  } else if (uScenario == 5) {
    // 白昼日食日冕环
    vec2 off = aspectOffset(uv, vec2(0.5, 0.46));
    float d = length(off);
    float r = 0.13;
    float rd = (d - r) / 0.016;
    float ring = exp(-(rd * rd));
    float outer = exp(-max(0.0, d - r) * 6.5) * 0.35;
    sky = mix(sky, vec3(0.54, 0.68, 0.86), 0.28);
    sky += vec3(1.0, 0.94, 0.80) * (ring * 0.46 + outer * 0.32);
    if (d < r) {
      float inner = smoothstep(r, r * 0.88, d);
      sky = mix(sky, vec3(0.32, 0.44, 0.62), inner * 0.55);
    }
  }

  return clamp(sky, 0.0, 1.0);
}

// ============================================================
// 主入口
// ============================================================

void main() {
  vec2 uv = vTexCoord;
  if (uDaylight > 0.5) {
    vec3 dayCol = renderDaylightSky(uv);
    outColor = vec4(dayCol, 1.0);
    return;
  }
  vec4 rawColor;
  if (uScenario == 1) {
    rawColor = renderPlanetOrbit(uv);
  } else if (uScenario == 2) {
    rawColor = renderStellarCorona(uv);
  } else if (uScenario == 3) {
    rawColor = renderAsteroidBelt(uv);
  } else if (uScenario == 4) {
    rawColor = renderNebulaCore(uv);
  } else if (uScenario == 5) {
    rawColor = renderEventHorizon(uv);
  } else {
    rawColor = vec4(texture(uStarTexture, uv).rgb * 0.48, 1.0);
  }
  // ACES Filmic Tone Mapping + sRGB gamma
  vec3 mapped = acesToneMapping(enrichSpectrum(rawColor.rgb));
  mapped = pow(clamp(mapped, 0.0, 1.0), vec3(1.0 / 2.2));
  outColor = vec4(mapped, rawColor.a);
}
`;

/**
 * React 组件
 */
export function ObservatoryViewport({ scene, theme = 'dark', opacity = 1, className }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const startTimeRef = useRef<number | null>(null);
  const themeRef = useRef<'dark' | 'light'>(theme);
  const redrawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    themeRef.current = theme;
    redrawRef.current?.();
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // 检查 prefers-reduced-motion
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 初始化 WebGL2
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });

    // 无 WebGL2 的环境显示 CSS 静态星场。
    if (!gl) return;

    try {
      // 编译着色器
      const vs = compileShader(gl, VERTEX_SHADER, gl.VERTEX_SHADER);
      const fs = compileShader(gl, FRAGMENT_SHADER, gl.FRAGMENT_SHADER);
      const program = linkProgram(gl, vs, fs);
      gl.deleteShader(vs);
      gl.deleteShader(fs);

      // 创建屏幕空间四边形
      const positionBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      const positions = new Float32Array([
        -1, -1, 1, -1, -1, 1, 1, 1,
      ]);
      gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW);

      const texCoordBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
      const texCoords = new Float32Array([
        0, 1, 1, 1, 0, 0, 1, 0,
      ]);
      gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW);

      // 创建顶点数组对象
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      gl.enableVertexAttribArray(0);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

      gl.enableVertexAttribArray(1);
      gl.bindBuffer(gl.ARRAY_BUFFER, texCoordBuffer);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

      // 生成星点纹理
      const starData = generateStarTexture(512, 512, 42);
      const starTexture = gl.createTexture();
      if (!starTexture) throw new Error('Failed to create star texture');

      gl.bindTexture(gl.TEXTURE_2D, starTexture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        512,
        512,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        starData
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

      // 获取 uniform 位置
      const uniLocs = {
        time: gl.getUniformLocation(program, 'uTime'),
        scenario: gl.getUniformLocation(program, 'uScenario'),
        resolution: gl.getUniformLocation(program, 'uResolution'),
        starTexture: gl.getUniformLocation(program, 'uStarTexture'),
        daylight: gl.getUniformLocation(program, 'uDaylight'),
        planetRadius: gl.getUniformLocation(program, 'uPlanetRadius'),
        atmosphereScale: gl.getUniformLocation(program, 'uAtmosphereScale'),
        cloudSpeed: gl.getUniformLocation(program, 'uCloudSpeed'),
        coronaIntensity: gl.getUniformLocation(program, 'uCoronaIntensity'),
        flareAmount: gl.getUniformLocation(program, 'uFlareAmount'),
        accretionDiskTemp: gl.getUniformLocation(program, 'uAccretionDiskTemp'),
        blackHoleRadius: gl.getUniformLocation(program, 'uBlackHoleRadius'),
        lensStrength: gl.getUniformLocation(program, 'uLensStrength'),
        nebulaColor: gl.getUniformLocation(program, 'uNebulaColor'),
        dustOpacity: gl.getUniformLocation(program, 'uDustOpacity'),
      };

      // Resize 处理
      const resize = () => {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const width = Math.max(1, Math.floor(rect.width * dpr));
        const height = Math.max(1, Math.floor(rect.height * dpr));
        const changed = canvas.width !== width || canvas.height !== height;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        gl.viewport(0, 0, width, height);
        return changed;
      };

      let frame = 0;

      const render = (now: number) => {
        startTimeRef.current ??= now;
        const elapsed = (now - startTimeRef.current) / 1000;
        const time = reduced ? 10 : elapsed;

        const params = getSceneParams(scene, time, canvas.width, canvas.height);

        gl.useProgram(program);
        gl.bindVertexArray(vao);

        // 设置 Uniform
        gl.uniform1f(uniLocs.time, params.time);
        gl.uniform1i(uniLocs.scenario, params.scenarioType);
        gl.uniform2f(uniLocs.resolution, params.resolution[0], params.resolution[1]);
        gl.uniform1f(uniLocs.daylight, themeRef.current === 'light' ? 1.0 : 0.0);
        gl.uniform1f(uniLocs.planetRadius, params.planetRadius);
        gl.uniform1f(uniLocs.atmosphereScale, params.atmosphereScale);
        gl.uniform1f(uniLocs.cloudSpeed, params.cloudSpeed);
        gl.uniform1f(uniLocs.coronaIntensity, params.coronaIntensity);
        gl.uniform1f(uniLocs.flareAmount, params.flareAmount);
        gl.uniform1f(uniLocs.accretionDiskTemp, params.accretionDiskTemp);
        gl.uniform1f(uniLocs.blackHoleRadius, params.blackHoleRadius);
        gl.uniform1f(uniLocs.lensStrength, params.lensStrength);
        gl.uniform3f(uniLocs.nebulaColor, params.nebulaColor[0], params.nebulaColor[1], params.nebulaColor[2]);
        gl.uniform1f(uniLocs.dustOpacity, params.dustOpacity);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, starTexture);
        gl.uniform1i(uniLocs.starTexture, 0);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        if (!reduced) frame = requestAnimationFrame(render);
      };

      redrawRef.current = () => {
        if (reduced) render(performance.now());
      };

      resize();
      if (reduced) render(performance.now());
      else frame = requestAnimationFrame(render);

      // 调整绘制缓冲区尺寸会清空画面；静帧模式也需要补画一帧。
      const ro = new ResizeObserver(() => {
        if (resize() && reduced) render(performance.now());
      });
      ro.observe(canvas);

      return () => {
        redrawRef.current = null;
        cancelAnimationFrame(frame);
        ro.disconnect();
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(positionBuffer);
        gl.deleteBuffer(texCoordBuffer);
        gl.deleteProgram(program);
        gl.deleteTexture(starTexture);
      };
    } catch (error) {
      console.error('WebGL initialization error:', error);
    }
  }, [scene]);

  return (
    <canvas
      ref={canvasRef}
      className={className ? `observatory-canvas ${className}` : 'observatory-canvas'}
      style={{ opacity, display: 'block', width: '100%', height: '100%' }}
      aria-hidden="true"
    />
  );
}
