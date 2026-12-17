import * as THREE from 'three';
import type { QualityPreset } from '../../data/types.ts';
import { LAKE_SNOW_MOUNTAIN_SPECS } from './LakeSecretAssets.ts';
import { sampleLakeSecretTerrain } from './LakeSecretTerrain.ts';

export interface LakeWaterHandle {
  mesh: THREE.Mesh;
  update(elapsedSec: number): void;
  applyQuality(preset: QualityPreset): void;
}

const MAX_REFLECTED_PEAKS = 7;

/**
 * 将真实 3D 雪山主峰坐标投影为方位角与仰角参数，供湖泊水面着色器生成 1:1 方位对应的倒影
 */
export function computeMountainReflectionUniformData(): THREE.Vector4[] {
  const mainPeaks = LAKE_SNOW_MOUNTAIN_SPECS.filter((p) => !p.isFoothill).slice(
    0,
    MAX_REFLECTED_PEAKS,
  );
  const result: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_REFLECTED_PEAKS; i += 1) {
    const p = mainPeaks[i];
    if (p) {
      // 从湖泊中心 (0, 0) 望向山峰的方位角（以 -Z 正北为 0，向东为正，向西为负）
      const dist = Math.hypot(p.x, p.z);
      const azimuth = Math.atan2(p.x, -p.z);
      const angularHalfWidth = Math.atan2(p.radiusX * 0.82, Math.max(20, dist));
      const angularHeight = Math.atan2(p.height * 0.92, Math.max(20, dist));
      result.push(new THREE.Vector4(azimuth, angularHalfWidth, angularHeight, p.snowLine));
    } else {
      result.push(new THREE.Vector4(0, 0.1, 0, 1));
    }
  }
  return result;
}

/**
 * 模块 B：碧蓝清澈梦幻湖泊水面（Phase 03-B 商业品质升级）
 * - 使用 5 组非正交黄金角度低强度多尺度波纹 + 有机域扭曲平滑噪声，彻底消除机械平行条纹；
 * - 距离衰减法线高频分量，避免远处水面闪烁与锯齿；
 * - 浅滩清透薄荷青（含高档位柔和焦散光影） -> 中水澄澈碧蓝 -> 深水晶透蔚蓝；
 * - 雪山倒影直接读取 LAKE_SNOW_MOUNTAIN_SPECS 的真实山峰方位角与高度角，1:1 严格对齐；
 * - 按四档画质（simple / standard / reflective / ultra）平滑切换成本，零场景重建。
 */
export function buildLakeSecretWater(
  sunDirection: THREE.Vector3,
  initialQuality: QualityPreset,
): LakeWaterHandle {
  const size = 162;
  const segments = 76;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  // 将真实水深预烘焙到顶点属性 aDepth
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const depths = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const terrainY = sampleLakeSecretTerrain(x, z).height;
    depths[i] = Math.max(-0.5, 0.0 - terrainY);
  }
  geo.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

  const qualityModeValue = (preset: QualityPreset): number => {
    if (preset.tier === 'ultra') return 3.0;
    if (preset.waterQuality === 'reflective') return 2.0;
    if (preset.waterQuality === 'standard') return 1.0;
    return 0.0;
  };

  const peakUniforms = computeMountainReflectionUniformData();

  const uniforms = {
    uTime: { value: 0 },
    uQualityMode: { value: qualityModeValue(initialQuality) },
    uSunDir: { value: sunDirection.clone().normalize() },
    uShallowColor: { value: new THREE.Color('#6CEAD9') },
    uTurquoiseColor: { value: new THREE.Color('#27C8DF') },
    uMidColor: { value: new THREE.Color('#139ED8') },
    uDeepColor: { value: new THREE.Color('#0B5AA8') },
    uSkyZenithColor: { value: new THREE.Color('#42AFF2') },
    uSkyHorizonColor: { value: new THREE.Color('#BCE7FF') },
    uSnowColor: { value: new THREE.Color('#F2F8FF') },
    uMountainRockColor: { value: new THREE.Color('#5A8BC2') },
    uFogColor: { value: new THREE.Color('#C4E9FF') },
    uFogDensity: { value: 0.0027 },
    uPeaks: { value: peakUniforms },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      attribute float aDepth;
      uniform float uTime;
      uniform float uQualityMode;
      varying vec3 vWorldPos;
      varying float vDepth;

      void main() {
        vDepth = aDepth;
        vec3 p = position;

        float waveAmp = uQualityMode > 1.5 ? 0.036 : (uQualityMode > 0.5 ? 0.026 : 0.015);
        float depthMask = smoothstep(0.0, 0.65, aDepth);
        // 非正交多方向轻柔起伏，避免规则网格波浪
        float w1 = sin(dot(p.xz, vec2(0.27, 0.19)) + uTime * 1.05);
        float w2 = sin(dot(p.xz, vec2(-0.18, 0.31)) - uTime * 0.92);
        float w3 = cos(dot(p.xz, vec2(0.35, -0.24)) + uTime * 0.78);
        p.y += (w1 * 0.45 + w2 * 0.35 + w3 * 0.2) * waveAmp * depthMask;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uQualityMode;
      uniform vec3 uSunDir;
      uniform vec3 uShallowColor;
      uniform vec3 uTurquoiseColor;
      uniform vec3 uMidColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyZenithColor;
      uniform vec3 uSkyHorizonColor;
      uniform vec3 uSnowColor;
      uniform vec3 uMountainRockColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec4 uPeaks[7];

      varying vec3 vWorldPos;
      varying float vDepth;

      // 轻量平滑二维值噪声（用于打破周期性波纹与岸边水沫机械感）
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      // 多方向非平行柔和波高场（通过解析导数计算顺滑自然法线）
      vec2 organicWaterSlope(vec2 xz, float t, float detailAtten) {
        vec2 slope = vec2(0.0);

        // 第 1 层：宽广柔和微风波（无理频率 + 黄金角偏转，绝无重复条纹）
        vec2 d1 = vec2(0.86, 0.51);
        float ph1 = dot(xz, d1) * 0.42 + t * 0.92;
        slope += d1 * cos(ph1) * 0.24;

        vec2 d2 = vec2(-0.44, 0.90);
        float ph2 = dot(xz, d2) * 0.53 - t * 0.81;
        slope += d2 * cos(ph2) * 0.21;

        vec2 d3 = vec2(0.31, -0.95);
        float ph3 = dot(xz, d3) * 0.69 + t * 1.12;
        slope += d3 * cos(ph3) * 0.16;

        if (uQualityMode > 0.5) {
          // 第 2 层：中等尺度交叉涟漪（带轻微低频噪声域偏移，进一步消除周期重复）
          float warp = valueNoise(xz * 0.14 + vec2(t * 0.08, -t * 0.06)) * 2.2;
          vec2 d4 = vec2(-0.92, -0.39);
          float ph4 = dot(xz, d4) * 1.08 + warp - t * 1.38;
          slope += d4 * cos(ph4) * 0.12 * detailAtten;

          vec2 d5 = vec2(0.62, -0.78);
          float ph5 = dot(xz, d5) * 1.37 - warp * 0.7 + t * 1.54;
          slope += d5 * cos(ph5) * 0.09 * detailAtten;
        }

        if (uQualityMode > 2.5) {
          // 梦幻档：近景超细腻柔和微涟漪（严格随距离衰减，零远处闪烁）
          vec2 d6 = vec2(-0.74, 0.67);
          float ph6 = dot(xz, d6) * 2.15 + t * 1.85;
          slope += d6 * cos(ph6) * 0.055 * detailAtten * detailAtten;
        }

        return slope;
      }

      // 与真实 3D 雪山群方位角 1:1 对应的反射轮廓采样
      vec2 sampleAlignedMountain(float azim, float rippleJitter) {
        float bestHeight = 0.0;
        float bestSnowLine = 0.55;
        for (int i = 0; i < 7; i++) {
          vec4 pk = uPeaks[i];
          float dx = (azim - pk.x) / max(0.04, pk.y);
          float d2 = dx * dx;
          if (d2 < 2.8) {
            // 柔和自然山脊曲线（非尖刺三角）
            float ridge = exp(-d2 * 1.35) * pk.z * (0.94 + 0.06 * sin(dx * 4.5 + float(i)));
            if (ridge > bestHeight) {
              bestHeight = ridge;
              bestSnowLine = pk.w;
            }
          }
        }
        return vec2(bestHeight + rippleJitter * 0.015, bestSnowLine);
      }

      void main() {
        if (vDepth < -0.05) discard;

        vec3 viewVec = cameraPosition - vWorldPos;
        float dist = length(viewVec);
        vec3 V = viewVec / max(dist, 0.0001);

        // 随观察距离柔和衰减高频微法线，彻底消除远水噪点与高频闪烁
        float detailAtten = 1.0 - smoothstep(18.0, 92.0, dist);
        vec2 slope = organicWaterSlope(vWorldPos.xz, uTime, detailAtten);
        float rippleScale = uQualityMode > 1.5 ? 0.14 : (uQualityMode > 0.5 ? 0.10 : 0.065);
        vec3 N = normalize(vec3(-slope.x * rippleScale, 1.0, -slope.y * rippleScale));

        // 清澈分层水色：浅滩薄荷青 -> 柔蓝绿 -> 碧蓝 -> 深湖宝石蓝
        float t1 = smoothstep(0.02, 0.42, vDepth);
        float t2 = smoothstep(0.35, 1.25, vDepth);
        float t3 = smoothstep(1.10, 2.85, vDepth);
        vec3 waterCol = mix(uShallowColor, uTurquoiseColor, t1);
        waterCol = mix(waterCol, uMidColor, t2);
        waterCol = mix(waterCol, uDeepColor, t3);

        // 精致/梦幻档：浅滩水底柔和日光焦散斑纹
        if (uQualityMode > 1.5) {
          float shallowMask = (1.0 - smoothstep(0.08, 0.95, vDepth)) * smoothstep(0.0, 0.12, vDepth) * detailAtten;
          float c1 = valueNoise(vWorldPos.xz * 1.15 + vec2(uTime * 0.35, -uTime * 0.25));
          float c2 = valueNoise(vWorldPos.xz * 1.45 - vec2(uTime * 0.28, uTime * 0.32));
          float caustic = pow(clamp(1.0 - abs(c1 - c2) * 3.2, 0.0, 1.0), 3.0);
          waterCol += vec3(0.32, 0.52, 0.46) * caustic * shallowMask * 0.45;
        }

        // Fresnel 反射（自然过渡天空渐变与方位对齐的雪山倒影）
        float ndv = max(dot(N, V), 0.0);
        float fresnel = clamp(0.11 + pow(1.0 - ndv, 3.4) * 0.68, 0.0, 0.82);

        vec3 R = reflect(-V, N);
        vec3 skyRefl = mix(uSkyHorizonColor, uSkyZenithColor, smoothstep(0.0, 0.55, max(R.y, 0.0)));
        vec3 reflCol = skyRefl;

        if (uQualityMode > 0.5) {
          // 使用真实水平反射方位角匹配北侧与东西侧雪山群峰
          float reflAzim = atan(R.x, -R.z) + slope.x * 0.045;
          float northArcMask = smoothstep(2.05, 1.35, abs(reflAzim));
          if (northArcMask > 0.01) {
            vec2 mInfo = sampleAlignedMountain(reflAzim, slope.y);
            float ridgeElev = mInfo.x;
            float snowLine = mInfo.y;
            float reflElev = atan(max(R.y, 0.0), max(0.001, length(R.xz)));
            float inMountain = 1.0 - smoothstep(ridgeElev - 0.025, ridgeElev + 0.02, reflElev);
            float snowRatio = smoothstep(ridgeElev * (snowLine - 0.06), ridgeElev * (snowLine + 0.14), reflElev);
            vec3 mountainCol = mix(uMountainRockColor, uSnowColor, snowRatio);
            float reflStrength = inMountain * northArcMask * (uQualityMode > 1.5 ? 0.84 : 0.54);
            reflCol = mix(skyRefl, mountainCol, reflStrength);
          }
        }

        float reflDepthFade = smoothstep(0.08, 0.72, vDepth);
        vec3 col = mix(waterCol, reflCol, fresnel * reflDepthFade);

        // 柔和暖阳水面高光（适度清亮，绝不过曝刺眼）
        vec3 H = normalize(normalize(uSunDir) + V);
        float specSharp = pow(max(dot(N, H), 0.0), 140.0) * (uQualityMode > 0.5 ? 0.68 : 0.38);
        float specSoft = pow(max(dot(N, H), 0.0), 26.0) * 0.09;
        col += vec3(1.0, 0.96, 0.84) * (specSharp + specSoft) * (0.4 + 0.6 * detailAtten);

        // 岸边柔和有机水沫过渡（通过低频噪声打断机械直线）
        float shoreNoise = valueNoise(vWorldPos.xz * 0.65 + vec2(uTime * 0.14, -uTime * 0.11));
        float shoreBand = (1.0 - smoothstep(0.0, 0.24, vDepth)) * smoothstep(-0.04, 0.04, vDepth);
        float gentlePulse = sin(vDepth * 14.0 - uTime * 1.7 + shoreNoise * 4.2) * 0.5 + 0.5;
        float foamMask = shoreBand * (0.35 + 0.65 * shoreNoise) * (0.65 + 0.35 * gentlePulse);
        col = mix(col, vec3(0.92, 0.98, 0.99), foamMask * 0.62);

        // 地平线指数雾效融合
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        col = mix(col, uFogColor, clamp(fogFactor, 0.0, 0.9));

        // 浅滩清透见沙底，深水饱满通透
        float alpha = clamp(0.32 + smoothstep(0.0, 0.82, vDepth) * 0.56 + foamMask * 0.18, 0.0, 0.91);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'lake_secret_water';
  mesh.position.y = 0;
  mesh.renderOrder = 2;

  return {
    mesh,
    update(elapsedSec: number) {
      uniforms.uTime.value = elapsedSec;
    },
    applyQuality(preset: QualityPreset) {
      uniforms.uQualityMode.value = qualityModeValue(preset);
      uniforms.uFogDensity.value =
        preset.tier === 'low'
          ? 0.0038
          : preset.tier === 'medium'
            ? 0.0032
            : preset.tier === 'high'
              ? 0.0027
              : 0.0024;
    },
  };
}
