import * as THREE from 'three';
import type { QualityPreset } from '../../data/types.ts';

const _shardMat4 = new THREE.Matrix4();
const _shardPos = new THREE.Vector3();
const _shardQuat = new THREE.Quaternion();
const _shardScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();

/**
 * 天空神殿（SCENE 10）多层外太空宇宙背景系统
 * - 第一层：远景深空穹顶与蓝紫/深蓝/淡紫红/金色/青蓝星云气团（GLSL clipPos.xyww 远平面渲染，绝不被 camera.far 裁切）
 * - 第二层：数千颗不同亮度、大小与光谱色（蓝白、纯白、金黄、橙红、淡紫、青蓝）的繁星粒子场
 * - 第三层：5 座倾斜发光旋涡星系盘（GLSL 旋臂着色器）
 * - 第四层：2 颗中子星（极亮蓝白核心 + 辉光 + 细长两极能量喷流）与 2 座黑洞（漆黑事件视界 + 炽亮吸积盘 + 引力透镜光环）
 * - 空间稳定性约束：
 *   - 仅随相机位置平移（保持无限远视差且在四档画质 camera.far = 355~420m 内 100% 可见）
 *   - 严禁同步相机旋转/四元数，严禁挂在相机子节点下，保证镜头旋转时宇宙星海方向绝对静止稳定
 */

export interface SkyTempleCosmosSystem {
  group: THREE.Group;
  starfield: THREE.Points;
  maxStarCount: number;
  nebulaDome: THREE.Mesh;
  galaxies: THREE.Mesh[];
  neutronStars: THREE.Group[];
  blackHoles: THREE.Group[];
  cosmicEyes: THREE.Mesh[];
  shatteredPlanets: THREE.Group[];
  update: (elapsedSec: number, cameraPos?: THREE.Vector3) => void;
  applyQuality: (preset: QualityPreset) => void;
  dispose: () => void;
}

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function createCosmicNebulaDome(): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  // 半径 310m 严格小于最低画质 camera.far (355m)，并通过 clipPos.xyww + LessEqualDepth 稳固贴合远平面
  const geo = new THREE.SphereGeometry(310, 48, 32);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uRichness: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = clipPos.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uRichness;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(
            mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
            mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x),
            f.y
          ),
          mix(
            mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
            mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x),
            f.y
          ),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec3(1.7, 9.2, 4.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        // 深邃却通透的宇宙蓝紫基底
        vec3 baseSpace = mix(vec3(0.024, 0.034, 0.092), vec3(0.052, 0.066, 0.168), clamp(d.y * 0.5 + 0.5, 0.0, 1.0));

        // 倾斜银河光带
        float galacticPlane = exp(-abs(d.y * 0.72 + d.x * 0.42 - d.z * 0.24) * 3.8);

        float t = uTime * 0.008;
        float n1 = fbm(d * 2.6 + vec3(t, -t * 0.6, 0.5));
        float n2 = fbm(d * 4.8 + vec3(-t * 0.8, 1.4, t * 0.4));
        float n3 = fbm(d * 3.4 + vec3(2.3, t * 0.5, -1.7));

        vec3 blueVioletNebula = vec3(0.24, 0.28, 0.68) * smoothstep(0.36, 0.82, n1) * (0.48 + galacticPlane * 0.85);
        vec3 cyanNebula = vec3(0.14, 0.58, 0.78) * smoothstep(0.45, 0.86, n2) * (0.34 + galacticPlane * 0.65);
        vec3 magentaNebula = vec3(0.62, 0.28, 0.66) * smoothstep(0.48, 0.88, n3) * (0.30 + galacticPlane * 0.58);
        vec3 goldDust = vec3(0.86, 0.68, 0.34) * smoothstep(0.56, 0.90, n1 * 0.6 + n3 * 0.5) * galacticPlane * 0.42;

        vec3 col = baseSpace + (blueVioletNebula + cyanNebula + magentaNebula + goldDust) * uRichness;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'sky_temple_cosmic_nebula_dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -950;
  return { mesh, material };
}

function createStarfield(): { points: THREE.Points; maxCount: number; material: THREE.PointsMaterial } {
  const maxCount = 2600;
  const positions = new Float32Array(maxCount * 3);
  const colors = new Float32Array(maxCount * 3);
  const rand = seeded(101010);

  const palette = [
    new THREE.Color(0xdbeeff), // 蓝白巨星
    new THREE.Color(0xffffff), // 纯白恒星
    new THREE.Color(0xffe7a8), // 金黄恒星
    new THREE.Color(0xffb580), // 橙红巨星
    new THREE.Color(0xd8c4ff), // 淡紫星体
    new THREE.Color(0x9be7ff), // 青蓝新星
  ];

  // 繁星分布半径 230~298m：完全位于最低画质 camera.far (355m) 内且在所有神殿结构之后
  for (let i = 0; i < maxCount; i += 1) {
    const u = rand();
    const v = rand();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const radius = 230 + rand() * 68;

    const i3 = i * 3;
    positions[i3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i3 + 1] = radius * Math.cos(phi);
    positions[i3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

    const baseCol = palette[Math.floor(rand() * palette.length)];
    const brightness = 0.55 + Math.pow(rand(), 1.55) * 0.45;
    colors[i3] = Math.min(1, baseCol.r * brightness);
    colors[i3 + 1] = Math.min(1, baseCol.g * brightness);
    colors[i3 + 2] = Math.min(1, baseCol.b * brightness);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 1.85,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    sizeAttenuation: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  const points = new THREE.Points(geo, material);
  points.name = 'sky_temple_starfield';
  points.frustumCulled = false;
  points.renderOrder = -940;
  return { points, maxCount, material };
}

function createSpiralGalaxy(
  name: string,
  pos: [number, number, number],
  radius: number,
  tilt: [number, number, number],
  coreHex: number,
  armHex: number,
): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(coreHex) },
      uArmColor: { value: new THREE.Color(armHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uArmColor;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;
        float angle = atan(p.y, p.x);
        float twist = angle + r * 5.2 - uTime * 0.06;
        float arms = pow(0.5 + 0.5 * cos(twist * 2.0), 2.4);
        float core = exp(-r * r * 11.0);
        float disc = exp(-r * 2.7) * (0.28 + 0.72 * arms);
        float fade = smoothstep(1.0, 0.65, r);
        vec3 col = uCoreColor * core * 1.45 + uArmColor * disc * 0.95;
        float alpha = clamp((core + disc) * fade * 0.92, 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(tilt[0], tilt[1], tilt[2]);
  mesh.frustumCulled = false;
  mesh.renderOrder = -930;
  return { mesh, material };
}

function createNeutronStar(
  name: string,
  pos: [number, number, number],
  scale: number,
  tiltZ: number,
): { group: THREE.Group; haloMat: THREE.ShaderMaterial; jetMat: THREE.ShaderMaterial } {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(pos[0], pos[1], pos[2]);
  group.rotation.z = tiltZ;

  // 极亮蓝白致密核心
  const coreMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.0 * scale, 20, 14),
    new THREE.MeshBasicMaterial({ color: 0xeefbff, fog: false, depthWrite: false }),
  );
  coreMesh.frustumCulled = false;
  coreMesh.renderOrder = -925;
  group.add(coreMesh);

  // 多层径向脉冲辉光
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float pulse = 0.9 + 0.1 * sin(uTime * 3.4);
        float glow = exp(-r * 3.8) * pulse;
        float crossRays = exp(-abs(p.x) * 16.0) * exp(-r * 1.9) + exp(-abs(p.y) * 16.0) * exp(-r * 1.9);
        vec3 col = mix(vec3(0.45, 0.85, 1.0), vec3(0.95, 0.99, 1.0), glow);
        float alpha = clamp((glow + crossRays * 0.45) * smoothstep(1.0, 0.35, r), 0.0, 0.96);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const haloA = new THREE.Mesh(new THREE.PlaneGeometry(26 * scale, 26 * scale), haloMat);
  const haloB = new THREE.Mesh(new THREE.PlaneGeometry(26 * scale, 26 * scale), haloMat);
  haloB.rotation.y = Math.PI * 0.5;
  haloA.frustumCulled = false;
  haloB.frustumCulled = false;
  haloA.renderOrder = -924;
  haloB.renderOrder = -924;
  group.add(haloA, haloB);

  // 两极相对论细长能量喷流（上下双束）
  const jetMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float radial = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float beam = pow(max(0.0, radial), 2.8);
        float along = sin(vUv.y * 3.14159265);
        float flow = 0.72 + 0.28 * sin(vUv.y * 22.0 - uTime * 5.2);
        vec3 col = mix(vec3(0.32, 0.78, 1.0), vec3(0.92, 0.98, 1.0), beam);
        float alpha = beam * pow(along, 0.65) * flow * 0.85;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const jetLen = 60 * scale;
  const jetW = 5.6 * scale;
  for (const rotY of [0, Math.PI * 0.5]) {
    const jet = new THREE.Mesh(new THREE.PlaneGeometry(jetW, jetLen), jetMat);
    jet.rotation.y = rotY;
    jet.frustumCulled = false;
    jet.renderOrder = -923;
    group.add(jet);
  }

  return { group, haloMat, jetMat };
}

function createBlackHole(
  name: string,
  pos: [number, number, number],
  scale: number,
  tilt: [number, number, number],
): { group: THREE.Group; diskMat: THREE.ShaderMaterial; haloMat: THREE.ShaderMaterial } {
  const group = new THREE.Group();
  group.name = name;
  group.position.set(pos[0], pos[1], pos[2]);
  group.rotation.set(tilt[0], tilt[1], tilt[2]);

  // 深黑事件视界球体
  const horizon = new THREE.Mesh(
    new THREE.SphereGeometry(8.8 * scale, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0x020206, fog: false, depthWrite: false }),
  );
  horizon.frustumCulled = false;
  horizon.renderOrder = -926;
  group.add(horizon);

  // 炽热发光吸积盘（暖金橙 -> 炽白内缘 -> 紫蓝外晕）
  const diskMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r < 0.31 || r > 1.0) discard;
        float ang = atan(p.y, p.x);
        float swirl = 0.62 + 0.38 * sin(ang * 4.0 + r * 15.0 - uTime * 1.45);
        float innerEdge = smoothstep(0.31, 0.42, r);
        float outerEdge = smoothstep(1.0, 0.48, r);
        float hotBand = exp(-pow((r - 0.43) * 8.5, 2.0));
        vec3 outerCol = vec3(0.48, 0.32, 0.86);
        vec3 midCol = vec3(1.0, 0.68, 0.28);
        vec3 hotCol = vec3(1.0, 0.96, 0.88);
        vec3 col = mix(outerCol, midCol, smoothstep(0.95, 0.46, r));
        col = mix(col, hotCol, hotBand);
        float alpha = innerEdge * outerEdge * (0.45 + 0.55 * swirl) * 0.95;
        gl_FragColor = vec4(col * (1.0 + hotBand * 0.5), alpha);
      }
    `,
  });

  const disk = new THREE.Mesh(new THREE.PlaneGeometry(58 * scale, 58 * scale), diskMat);
  disk.rotation.x = Math.PI * 0.5;
  disk.frustumCulled = false;
  disk.renderOrder = -925;
  group.add(disk);

  // 引力透镜垂直光子环（环绕事件视界边缘的明亮弯曲光环）
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float photonRing = exp(-pow((r - 0.56) * 14.0, 2.0));
        float outerLens = exp(-pow((r - 0.68) * 5.2, 2.0)) * 0.45;
        float shimmer = 0.88 + 0.12 * sin(atan(p.y, p.x) * 3.0 + uTime * 0.8);
        vec3 col = mix(vec3(0.62, 0.72, 1.0), vec3(1.0, 0.88, 0.66), photonRing);
        float alpha = (photonRing + outerLens) * shimmer * smoothstep(1.0, 0.75, r);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const lensingRing = new THREE.Mesh(new THREE.PlaneGeometry(34 * scale, 34 * scale), haloMat);
  lensingRing.frustumCulled = false;
  lensingRing.renderOrder = -924;
  group.add(lensingRing);

  return { group, diskMat, haloMat };
}

function createCosmicEye(
  name: string,
  pos: [number, number, number],
  width: number,
  height: number,
  irisHex: number,
  glowHex: number,
  blinkPeriod: number,
  blinkOffset: number,
): { mesh: THREE.Mesh; material: THREE.ShaderMaterial } {
  const geo = new THREE.PlaneGeometry(width, height);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uIrisColor: { value: new THREE.Color(irisHex) },
      uGlowColor: { value: new THREE.Color(glowHex) },
      uBlinkPeriod: { value: blinkPeriod },
      uBlinkOffset: { value: blinkOffset },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uIrisColor;
      uniform vec3 uGlowColor;
      uniform float uBlinkPeriod;
      uniform float uBlinkOffset;
      varying vec2 vUv;

      void main() {
        // 归一化局部坐标：x ∈ [-1, 1], y ∈ [-1, 1]
        vec2 p = (vUv - 0.5) * 2.0;

        // 周期性自然眨眼曲线（清晰闭眼再睁开，错峰异步）
        float phase = fract((uTime + uBlinkOffset) / uBlinkPeriod);
        float blinkClose = smoothstep(0.84, 0.90, phase) * (1.0 - smoothstep(0.92, 0.99, phase));
        float openness = mix(1.0, 0.025, blinkClose);

        // 杏仁眼眶上下睑轮廓
        float xClamped = clamp(abs(p.x), 0.0, 1.0);
        float almond = pow(max(0.0, 1.0 - xClamped * xClamped), 0.72) * 0.72;
        float lidHeight = almond * openness;
        float absY = abs(p.y);

        // 眼周神圣星辉外晕
        float outerAura = exp(-((p.x * p.x) * 1.35 + (p.y * p.y) * 2.6)) * 0.34;
        // 眼睑发光轮廓线（眨眼闭合瞬间亦清晰可见发光眼缝）
        float lidEdgeDist = abs(absY - lidHeight);
        float lidRim = exp(-lidEdgeDist * 26.0) * smoothstep(1.02, 0.82, xClamped);

        if (absY > lidHeight + 0.14 && outerAura < 0.015) discard;

        // 眼球内部区域（平滑抗锯齿裁剪）
        float insideEye = smoothstep(lidHeight + 0.025, lidHeight - 0.025, absY) * smoothstep(0.98, 0.88, xClamped);

        // 略微随时间游移的凝视微动
        vec2 gaze = vec2(sin(uTime * 0.32 + uBlinkOffset) * 0.045, cos(uTime * 0.25 + uBlinkOffset) * 0.025);
        vec2 ep = vec2((p.x - gaze.x) * 1.48, (p.y - gaze.y) * 1.0);
        float r = length(ep);
        float ang = atan(ep.y, ep.x);

        // 宇宙星辉巩膜
        vec3 scleraCol = mix(vec3(0.88, 0.94, 1.0), uGlowColor * 0.65, smoothstep(0.32, 0.95, r));
        float scleraEdgeShade = smoothstep(0.92, 0.38, absY / max(0.05, lidHeight));
        scleraCol *= (0.58 + 0.42 * scleraEdgeShade);

        // 精致放射状虹膜纤维与发光外环
        float irisMask = smoothstep(0.49, 0.44, r);
        float fibers = 0.55 + 0.45 * sin(ang * 26.0 + r * 14.0 - uTime * 0.65)
                     + 0.22 * cos(ang * 13.0 - r * 18.0 + uTime * 0.4);
        float limbus = smoothstep(0.46, 0.39, r) * smoothstep(0.28, 0.41, r);
        vec3 irisCol = mix(uIrisColor * 0.55, uIrisColor * 1.38, clamp(fibers * 0.72, 0.0, 1.0));
        irisCol += uGlowColor * limbus * 0.65;

        // 深邃宇宙星瞳（微纵椭圆）+ 璀璨双星高光
        float pupilR = length(vec2(ep.x * 1.32, ep.y * 0.92));
        float pupilMask = smoothstep(0.19, 0.14, pupilR);
        float innerStar = exp(-pupilR * 12.0) * 0.55;
        vec3 pupilCol = vec3(0.02, 0.02, 0.07) + uGlowColor * innerStar;

        // 双星辰高光点
        float spec1 = exp(-length(ep - vec2(-0.14, 0.14)) * 22.0);
        float spec2 = exp(-length(ep - vec2(0.16, -0.10)) * 30.0) * 0.6;

        vec3 eyeInterior = mix(scleraCol, irisCol, irisMask);
        eyeInterior = mix(eyeInterior, pupilCol, pupilMask);
        eyeInterior += vec3(1.0, 0.98, 0.92) * (spec1 * 1.25 + spec2);

        vec3 lidCol = mix(uGlowColor, vec3(1.0, 0.95, 0.84), 0.55) * (1.05 + blinkClose * 0.55);
        vec3 finalCol = eyeInterior * insideEye + lidCol * lidRim * 1.2 + uGlowColor * outerAura;
        float alpha = clamp(insideEye * 0.96 + lidRim * 0.95 + outerAura * 0.75, 0.0, 0.98);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.lookAt(0, 0, 0);
  mesh.frustumCulled = false;
  mesh.renderOrder = -921;
  return { mesh, material };
}

export function createSkyTempleCosmos(): SkyTempleCosmosSystem {
  const group = new THREE.Group();
  group.name = 'sky_temple_cosmos_root';

  const disposableMaterials: THREE.Material[] = [];
  const disposableGeometries: THREE.BufferGeometry[] = [];

  // 1. 多彩宇宙星云穹顶（310m 半径 + clipPos.xyww，绝不被 camera.far 裁切）
  const dome = createCosmicNebulaDome();
  group.add(dome.mesh);
  disposableMaterials.push(dome.material);
  disposableGeometries.push(dome.mesh.geometry);

  // 2. 繁星粒子场（230~298m 球壳，固定世界方向，绝不随镜头旋转）
  const stars = createStarfield();
  group.add(stars.points);
  disposableMaterials.push(stars.material);
  disposableGeometries.push(stars.points.geometry);

  // 3. 远景旋涡星系群（250~290m 球壳，在四档画质 camera.far 内 100% 可见）
  const galaxySpecs: Array<{
    name: string;
    pos: [number, number, number];
    radius: number;
    tilt: [number, number, number];
    core: number;
    arm: number;
  }> = [
    { name: 'galaxy_north_west', pos: [-122, 98, -218], radius: 34, tilt: [0.35, 0.42, 0.25], core: 0xfff2d2, arm: 0x6ba6ff },
    { name: 'galaxy_north_east', pos: [152, 76, -206], radius: 30, tilt: [-0.28, -0.5, 0.15], core: 0xffe6f6, arm: 0xc07cff },
    { name: 'galaxy_east_high', pos: [242, 102, -44], radius: 33, tilt: [0.42, -1.2, 0.2], core: 0xe6f8ff, arm: 0x4fd2ff },
    { name: 'galaxy_west_low', pos: [-248, 52, -34], radius: 32, tilt: [0.3, 1.3, -0.2], core: 0xfff0c8, arm: 0xf4a261 },
    { name: 'galaxy_south_sky', pos: [88, 120, 224], radius: 34, tilt: [0.5, 2.8, 0.18], core: 0xf0e8ff, arm: 0x8f9bff },
  ];

  const galaxies: THREE.Mesh[] = [];
  const galaxyMats: THREE.ShaderMaterial[] = [];
  for (const spec of galaxySpecs) {
    const g = createSpiralGalaxy(spec.name, spec.pos, spec.radius, spec.tilt, spec.core, spec.arm);
    group.add(g.mesh);
    galaxies.push(g.mesh);
    galaxyMats.push(g.material);
    disposableMaterials.push(g.material);
    disposableGeometries.push(g.mesh.geometry);
  }

  // 4. 远景中子星（2 颗，位于 255~270m 球壳，含蓝白致密核心、脉冲光晕与双极细长喷流）
  const neutronSpecs: Array<{ name: string; pos: [number, number, number]; scale: number; tiltZ: number }> = [
    { name: 'sky_temple_neutron_star_alpha', pos: [-152, 90, -186], scale: 1.25, tiltZ: 0.42 },
    { name: 'sky_temple_neutron_star_beta', pos: [232, 74, 56], scale: 1.05, tiltZ: -0.52 },
  ];
  const neutronStars: THREE.Group[] = [];
  const neutronHaloMats: THREE.ShaderMaterial[] = [];
  const neutronJetMats: THREE.ShaderMaterial[] = [];
  for (const ns of neutronSpecs) {
    const built = createNeutronStar(ns.name, ns.pos, ns.scale, ns.tiltZ);
    group.add(built.group);
    neutronStars.push(built.group);
    neutronHaloMats.push(built.haloMat);
    neutronJetMats.push(built.jetMat);
  }

  // 5. 远景黑洞（2 座，位于 260~278m 球壳，含深黑事件视界、旋转炽亮吸积盘与引力透镜光环）
  const blackHoleSpecs: Array<{
    name: string;
    pos: [number, number, number];
    scale: number;
    tilt: [number, number, number];
  }> = [
    { name: 'sky_temple_black_hole_prime', pos: [128, 96, -214], scale: 1.35, tilt: [0.22, -0.35, -0.26] },
    { name: 'sky_temple_black_hole_distant', pos: [-230, 60, 92], scale: 1.0, tilt: [0.18, 0.72, 0.24] },
  ];
  const blackHoles: THREE.Group[] = [];
  const bhDiskMats: THREE.ShaderMaterial[] = [];
  const bhHaloMats: THREE.ShaderMaterial[] = [];
  for (const bh of blackHoleSpecs) {
    const built = createBlackHole(bh.name, bh.pos, bh.scale, bh.tilt);
    group.add(built.group);
    blackHoles.push(built.group);
    bhDiskMats.push(built.diskMat);
    bhHaloMats.push(built.haloMat);
  }

  // 6. 远景发光恒星点缀（8 颗不同色温大型远景恒星，合批为 1 个 InstancedMesh，节省 7 DC）
  const luminousStarGroup = new THREE.Group();
  luminousStarGroup.name = 'sky_temple_luminous_stars';
  const brightStarData: Array<[number, number, number, number, number]> = [
    [-76, 120, -242, 2.8, 0xd8f3ff],
    [50, 128, -236, 3.1, 0xffe6a3],
    [206, 112, -132, 2.7, 0xffad7a],
    [-214, 100, -118, 2.8, 0xd6b8ff],
    [186, 48, -176, 2.3, 0x9de6ff],
    [-132, 50, 210, 2.6, 0xffe49e],
    [126, 112, 198, 2.5, 0xc7dcff],
    [-34, 194, -154, 2.4, 0xffffff],
  ];
  const starSphereGeo = new THREE.SphereGeometry(1, 12, 10);
  const starInstMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, depthWrite: false });
  disposableGeometries.push(starSphereGeo);
  disposableMaterials.push(starInstMat);
  const starInst = new THREE.InstancedMesh(starSphereGeo, starInstMat, brightStarData.length);
  starInst.name = 'sky_temple_luminous_stars_instanced';
  starInst.frustumCulled = false;
  starInst.renderOrder = -928;
  _shardQuat.identity();
  for (let i = 0; i < brightStarData.length; i += 1) {
    const [sx, sy, sz, sr, hex] = brightStarData[i];
    _shardPos.set(sx, sy, sz);
    _shardScale.setScalar(sr);
    _shardMat4.compose(_shardPos, _shardQuat, _shardScale);
    starInst.setMatrixAt(i, _shardMat4);
    _tmpColor.setHex(hex);
    starInst.setColorAt(i, _tmpColor);
  }
  starInst.instanceMatrix.needsUpdate = true;
  if (starInst.instanceColor) starInst.instanceColor.needsUpdate = true;
  luminousStarGroup.add(starInst);
  group.add(luminousStarGroup);

  // 7. 宇宙背景 6 只非常巨大的会眨眼宇宙巨眼（360° 均匀分布于 245~260m 球壳，错峰眨眼）
  const cosmicEyeConfigs: Array<{
    name: string;
    azimuthDeg: number;
    elevDeg: number;
    dist: number;
    iris: number;
    glow: number;
    period: number;
    offset: number;
  }> = [
    { name: 'sky_temple_cosmic_eye_1', azimuthDeg: 0, elevDeg: 32, dist: 252, iris: 0xffb838, glow: 0xffe488, period: 6.2, offset: 0.4 },
    { name: 'sky_temple_cosmic_eye_2', azimuthDeg: 60, elevDeg: 38, dist: 256, iris: 0x38e4ff, glow: 0x9cf3ff, period: 7.4, offset: 1.9 },
    { name: 'sky_temple_cosmic_eye_3', azimuthDeg: 120, elevDeg: 30, dist: 250, iris: 0xb66cff, glow: 0xe3b8ff, period: 5.8, offset: 3.1 },
    { name: 'sky_temple_cosmic_eye_4', azimuthDeg: 180, elevDeg: 40, dist: 258, iris: 0xff5476, glow: 0xffa6b8, period: 8.0, offset: 4.6 },
    { name: 'sky_temple_cosmic_eye_5', azimuthDeg: 240, elevDeg: 33, dist: 252, iris: 0x3de89e, glow: 0xa2ffd4, period: 6.8, offset: 2.3 },
    { name: 'sky_temple_cosmic_eye_6', azimuthDeg: 300, elevDeg: 36, dist: 254, iris: 0x8cc8ff, glow: 0xd8eeff, period: 7.1, offset: 5.4 },
  ];

  const cosmicEyes: THREE.Mesh[] = [];
  const cosmicEyeMats: THREE.ShaderMaterial[] = [];
  for (const ec of cosmicEyeConfigs) {
    const az = (ec.azimuthDeg * Math.PI) / 180;
    const el = (ec.elevDeg * Math.PI) / 180;
    const ex = Math.cos(el) * Math.sin(az) * ec.dist;
    const ey = Math.sin(el) * ec.dist;
    const ez = -Math.cos(el) * Math.cos(az) * ec.dist;
    const built = createCosmicEye(ec.name, [ex, ey, ez], 94, 56, ec.iris, ec.glow, ec.period, ec.offset);
    group.add(built.mesh);
    cosmicEyes.push(built.mesh);
    cosmicEyeMats.push(built.material);
    disposableMaterials.push(built.material);
    disposableGeometries.push(built.mesh.geometry);
  }

  const shatteredPlanets: THREE.Group[] = [];

  return {
    group,
    starfield: stars.points,
    maxStarCount: stars.maxCount,
    nebulaDome: dome.mesh,
    galaxies,
    neutronStars,
    blackHoles,
    cosmicEyes,
    shatteredPlanets,
    update(elapsedSec: number, cameraPos?: THREE.Vector3) {
      // 仅平移至相机位置以保持无限远宇宙视差与完整裁切安全，严禁同步任何相机旋转
      if (cameraPos) {
        group.position.copy(cameraPos);
      }
      group.rotation.set(0, 0, 0);
      group.quaternion.identity();

      dome.material.uniforms.uTime.value = elapsedSec;
      for (const gm of galaxyMats) {
        gm.uniforms.uTime.value = elapsedSec;
      }
      for (const hm of neutronHaloMats) {
        hm.uniforms.uTime.value = elapsedSec;
      }
      for (const jm of neutronJetMats) {
        jm.uniforms.uTime.value = elapsedSec;
      }
      for (const dm of bhDiskMats) {
        dm.uniforms.uTime.value = elapsedSec;
      }
      for (const bhm of bhHaloMats) {
        bhm.uniforms.uTime.value = elapsedSec;
      }
      for (const cem of cosmicEyeMats) {
        cem.uniforms.uTime.value = elapsedSec;
      }
    },
    applyQuality(preset: QualityPreset) {
      const starRatio =
        preset.tier === 'low' ? 0.42 : preset.tier === 'medium' ? 0.68 : preset.tier === 'high' ? 0.88 : 1.0;
      stars.points.geometry.setDrawRange(0, Math.round(stars.maxCount * starRatio));
      dome.material.uniforms.uRichness.value =
        preset.tier === 'low' ? 0.72 : preset.tier === 'medium' ? 0.88 : 1.0;

      // 低画质仍保留核心黑洞、中子星与 6 只巨眼，只隐藏次要远景星系
      for (let i = 0; i < galaxies.length; i += 1) {
        galaxies[i].visible = preset.tier === 'low' ? i < 2 : preset.tier === 'medium' ? i < 4 : true;
      }
      neutronStars[1].visible = preset.tier !== 'low';
      blackHoles[1].visible = preset.tier !== 'low';
    },
    dispose() {
      for (const g of disposableGeometries) {
        g.dispose();
      }
      for (const m of disposableMaterials) {
        m.dispose();
      }
      const disposeGroup = (grp: THREE.Group) => {
        const disposedMats = new Set<THREE.Material>();
        grp.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              for (const mt of obj.material) {
                if (!disposedMats.has(mt)) {
                  disposedMats.add(mt);
                  mt.dispose();
                }
              }
            } else if (!disposedMats.has(obj.material)) {
              disposedMats.add(obj.material);
              obj.material.dispose();
            }
          }
        });
      };
      for (const ns of neutronStars) disposeGroup(ns);
      for (const bh of blackHoles) disposeGroup(bh);
      for (const sp of shatteredPlanets) disposeGroup(sp);
    },
  };
}
