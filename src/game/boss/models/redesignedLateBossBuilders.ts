import * as THREE from 'three';
import {
  SculptBuilder,
  makeCrystalSpike,
  makeLathe,
  makeTaperedTube,
  makeWingPlate,
} from '../../enemies/models/sculptHelpers.ts';
import {
  attachSculptToGroup,
  createMaterialSet,
  type BuiltLateBossRig,
} from './lateBossBuilders.ts';

function buildSkyScrollWingFeatherLayer(
  b: SculptBuilder,
  dir: 1 | -1,
  span: number,
  height: number,
  baseHex: number,
  tipHex: number,
  trimHex: number,
  glowHex: number,
): void {
  // Primary upper wing plate + layered feather blades for majestic ~19m total wingspan
  b.add('matte', makeWingPlate(span, height, height * 0.72, 0.22), baseHex, {
    x: dir * 0.18,
    y: 0.12,
    z: 0,
    sx: dir,
    topColor: tipHex,
  });
  // Royal-gold leading-edge scroll spine
  b.add(
    'metal',
    makeTaperedTube(
      [
        [0, 0.08, 0.14],
        [dir * span * 0.34, height * 0.38, 0.08],
        [dir * span * 0.72, height * 0.52, -0.05],
        [dir * span * 0.96, height * 0.34, -0.2],
      ],
      0.24,
      0.04,
      10,
      8,
    ),
    trimHex,
  );
  // 5 Individual articulated feather pinions fanning along the wing span
  for (let i = 0; i < 5; i += 1) {
    const frac = (i + 1) / 5;
    const fx = dir * span * (0.28 + frac * 0.62);
    const fy = height * (0.14 + (1 - frac) * 0.18) - i * 0.14;
    const fLen = span * (0.34 - i * 0.032);
    b.add('matte', makeCrystalSpike(0.24, fLen, 4), i % 2 === 0 ? baseHex : tipHex, {
      x: fx,
      y: fy,
      z: -0.08 - i * 0.05,
      rz: dir * (-1.18 - i * 0.14),
      ry: dir * -0.18,
      sz: 0.22,
      topColor: glowHex,
    });
    if (i <= 2) {
      b.add('glow', makeCrystalSpike(0.08, fLen * 0.55, 4), glowHex, {
        x: fx + dir * 0.22,
        y: fy - 0.08,
        z: -0.08 - i * 0.05,
        rz: dir * (-1.22 - i * 0.14),
        sz: 0.16,
      });
    }
  }
}

/**
 * S07-BOSS-001 沧澜幻影 · 渊海镜像 (abyssal_mirror_hero)
 * - 主角 S07「碧海航风装」同源体态与剑盾比例放大 (~2.60m)，脚掌严密贴地 y = 0
 * - 深渊靛紫板甲 + 暗黑曜钢衬甲 + 复古暗金海浪纹 + 绯红珊瑚晶芒 + 暗紫红金海浪披风 + 琥珀金瞳
 * - P2：紫白渊海坚毅气泡护罩 + 4枚环绕暗盾；P3：绯金炽烈双翼 + 赤星十字暴击光轮
 */
export function buildAbyssalMirrorHero(): BuiltLateBossRig {
  const geos: THREE.BufferGeometry[] = [];
  const mats = createMaterialSet(0xf43f5e, 0xfb7185, 0.72);
  const S = 1.56; // 1.56 × ~1.68m 英雄骨架 ≈ 2.62m 镜像首领身高

  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'abyssal_mirror_hero_root';

  const bodyScaleGroup = new THREE.Group();
  bodyScaleGroup.scale.setScalar(S);
  torsoPivot.add(bodyScaleGroup);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(0.135, 0.56, 0);
  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(-0.135, 0.56, 0);
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.35, 1.04, 0);
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(-0.35, 1.04, 0);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.18, 0.01);
  const capeGroup = new THREE.Group();
  capeGroup.position.set(0, 1.08, -0.2);

  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 1.06, -0.26);
  const phase2Group = new THREE.Group();
  const phase2OrbitGroup = new THREE.Group();
  phase2Group.add(phase2OrbitGroup);
  const phase3Group = new THREE.Group();
  const phase3LeftWing = new THREE.Group();
  phase3LeftWing.position.set(0.24, 1.08, -0.22);
  const phase3RightWing = new THREE.Group();
  phase3RightWing.position.set(-0.24, 1.08, -0.22);
  const phase3CrownHalo = new THREE.Group();
  phase3CrownHalo.position.set(0, 1.24, -0.34);
  phase3Group.add(phase3LeftWing, phase3RightWing, phase3CrownHalo);

  bodyScaleGroup.add(
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    headGroup,
    capeGroup,
    haloGroup,
    phase2Group,
    phase3Group,
  );

  // ── 1. 躯干靛紫胸甲 + 暗金领喉圈 + 绯红心核 + 四片雕花战裙 ───────────────────
  const tb = new SculptBuilder();
  // 内衬暗曜战衣
  tb.add('matte', new THREE.CylinderGeometry(0.19, 0.21, 0.44, 14), 0x1e1b4b, {
    y: 0.85,
    sx: 1.06,
    sz: 0.86,
  });
  // S07 同款立体弧面金属胸甲
  tb.add(
    'metal',
    makeLathe(
      [
        [0.01, 0.6],
        [0.23, 0.64],
        [0.245, 0.84],
        [0.225, 1.05],
        [0.16, 1.12],
        [0.01, 1.13],
      ],
      16,
    ),
    0x312e81,
    { sx: 1.12, sz: 0.9, topColor: 0x4338ca },
  );
  // 领口古金护喉（Gorget）与 V 型金饰边
  tb.add('metal', new THREE.TorusGeometry(0.19, 0.036, 8, 18), 0xd97706, {
    y: 1.08,
    z: 0.01,
    rx: Math.PI / 2,
    sx: 1.1,
    sy: 0.96,
  });
  for (const side of [-1, 1]) {
    tb.add('metal', new THREE.BoxGeometry(0.13, 0.032, 0.028), 0xfbbf24, {
      x: side * 0.1,
      y: 0.96,
      z: 0.22,
      ry: -side * 0.24,
      rz: side * 0.28,
    });
  }
  // 绯红珊瑚菱形胸核宝石
  tb.add('glow', new THREE.OctahedronGeometry(0.058, 0), 0xf43f5e, {
    y: 0.93,
    z: 0.235,
    sx: 0.95,
    sy: 1.32,
    sz: 0.55,
  });
  // 腰带 + 前后左右四片分片装甲战裙
  tb.add('metal', new THREE.TorusGeometry(0.22, 0.032, 8, 18), 0xb45309, {
    y: 0.65,
    rx: Math.PI / 2,
    sx: 1.08,
    sy: 0.92,
  });
  for (const [tx, tz, ry, w] of [
    [0, 0.22, 0, 0.19],
    [0, -0.22, Math.PI, 0.2],
    [0.245, 0.02, Math.PI * 0.48, 0.22],
    [-0.245, 0.02, -Math.PI * 0.48, 0.22],
  ] as const) {
    tb.add('metal', new THREE.BoxGeometry(w, 0.24, 0.032), 0x1e1b4b, {
      x: tx,
      y: 0.54,
      z: tz,
      ry,
    });
    tb.add('metal', new THREE.BoxGeometry(w + 0.02, 0.028, 0.038), 0xd97706, {
      x: tx,
      y: 0.43,
      z: tz,
      ry,
    });
  }
  attachSculptToGroup(bodyScaleGroup, tb, mats, geos);

  // ── 2. 头部（深渊靛紫开面海浪羽脊盔 + 幽暗短发 + 琥珀金瞳 + 绯红额珠） ────────
  const hb = new SculptBuilder();
  // 头颅脸庞（幽暗月影肤色 + 下颌）
  hb.add('matte', new THREE.SphereGeometry(0.225, 14, 12), 0xc7c2d6, { y: 0.24, sz: 0.98 });
  // 琥珀金双瞳（镜像宿敌标志）
  for (const side of [-1, 1]) {
    hb.add('glow', new THREE.SphereGeometry(0.032, 8, 8), 0xfbbf24, {
      x: side * 0.088,
      y: 0.245,
      z: 0.205,
      sx: 1.1,
      sy: 0.78,
      sz: 0.6,
    });
  }
  // 幽暗碎刘海与鬓发
  hb.add('matte', new THREE.SphereGeometry(0.238, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), 0x17153b, {
    y: 0.27,
    z: -0.02,
  });
  for (const [fx, fz, rz] of [
    [-0.1, 0.2, 0.3],
    [0, 0.215, 0],
    [0.1, 0.2, -0.3],
  ] as const) {
    hb.add('matte', makeCrystalSpike(0.055, 0.14, 5), 0x1e1b4b, {
      x: fx,
      y: 0.3,
      z: fz,
      rx: 2.8,
      rz,
    });
  }
  // 开面海浪铁盔罩体
  hb.add(
    'metal',
    new THREE.SphereGeometry(0.258, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    0x312e81,
    { y: 0.28, z: -0.015, sx: 1.04, sy: 1.02, sz: 1.06, topColor: 0x4f46e5 },
  );
  // 盔沿金边 + 双耳绯红珊瑚珍珠
  hb.add('metal', new THREE.TorusGeometry(0.248, 0.024, 8, 22), 0xd97706, {
    y: 0.295,
    z: 0.005,
    rx: Math.PI / 2 - 0.18,
    sx: 1.04,
  });
  // S07 同款高耸暗金海浪凤冠脊（ExtrudeGeometry）
  const crestShape = new THREE.Shape();
  crestShape.moveTo(-0.18, 0);
  crestShape.quadraticCurveTo(-0.08, 0.24, 0.11, 0.22);
  crestShape.quadraticCurveTo(0.25, 0.17, 0.16, 0.03);
  crestShape.quadraticCurveTo(0.05, 0.06, -0.18, 0);
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
    curveSegments: 6,
  });
  crestGeo.translate(0, 0, -0.018);
  crestGeo.rotateY(Math.PI / 2);
  hb.add('metal', crestGeo, 0xfbbf24, { y: 0.57, z: -0.02 });
  // 额心与耳侧绯红发光珍珠
  hb.add('glow', new THREE.SphereGeometry(0.044, 10, 8), 0xf43f5e, {
    y: 0.34,
    z: 0.25,
  });
  for (const side of [-1, 1]) {
    hb.add('glow', new THREE.SphereGeometry(0.032, 8, 6), 0xf43f5e, {
      x: side * 0.265,
      y: 0.22,
      z: 0.02,
    });
  }
  attachSculptToGroup(headGroup, hb, mats, geos);

  // ── 3. 双腿（膝关节 + 靛紫金属护胫 + 暗曜重靴严密接地 y = 0） ──────────────
  for (const legPivot of [leftLegPivot, rightLegPivot]) {
    const lb = new SculptBuilder();
    lb.add('matte', new THREE.CylinderGeometry(0.072, 0.062, 0.24, 10), 0x1e1b4b, { y: -0.12 });
    // 暗金护膝甲
    lb.add('metal', new THREE.SphereGeometry(0.068, 10, 8), 0xd97706, {
      y: -0.22,
      z: 0.046,
      sx: 0.95,
      sy: 1.05,
      sz: 0.68,
    });
    // 靛紫金属护胫 + 金脊
    lb.add('metal', new THREE.CylinderGeometry(0.076, 0.068, 0.2, 10), 0x312e81, { y: -0.34 });
    lb.add('metal', new THREE.BoxGeometry(0.026, 0.16, 0.028), 0xfbbf24, { y: -0.34, z: 0.066 });
    // 暗曜战靴（底部正好贴合 y = -0.56 即世界坐标 y = 0）
    lb.add('matte', new THREE.BoxGeometry(0.115, 0.11, 0.19), 0x111827, {
      y: -0.505,
      z: 0.03,
    });
    lb.add('metal', new THREE.BoxGeometry(0.122, 0.024, 0.2), 0xb45309, { y: -0.455, z: 0.03 });
    attachSculptToGroup(legPivot, lb, mats, geos);
  }

  // ── 4. 左手（层叠靛紫肩甲 + 碧海圆盾改渊海暗盾） ───────────────────────────
  // Note: leftLegPivot at +x, rightArmPivot at -x — match Boss rig arm convention:
  // rightArmPivot holds main weapon (sword), leftArmPivot holds shield.
  const shB = new SculptBuilder();
  // 多层护肩甲 + 绯红宝石
  shB.add(
    'metal',
    new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    0x312e81,
    { x: 0.04, y: 0.05, rz: -0.32, sx: 1.24, sy: 0.86, sz: 1.16, topColor: 0x4338ca },
  );
  shB.add('metal', new THREE.TorusGeometry(0.135, 0.02, 8, 18), 0xd97706, {
    x: 0.045,
    y: 0.01,
    rx: Math.PI / 2,
    ry: 0.34,
  });
  shB.add('glow', new THREE.OctahedronGeometry(0.038, 0), 0xf43f5e, {
    x: 0.145,
    y: 0.045,
    z: 0.04,
  });
  // 手臂护腕
  shB.add('metal', new THREE.CylinderGeometry(0.068, 0.06, 0.36, 10), 0x1e1b4b, { y: -0.18 });
  // S07 圆润卷草海盾轮廓（渊海镜像紫盾体 + 暗金外框 + 绯红珍珠盾心）
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.3);
  shieldShape.quadraticCurveTo(0.27, 0.26, 0.25, 0.02);
  shieldShape.quadraticCurveTo(0.21, -0.24, 0, -0.32);
  shieldShape.quadraticCurveTo(-0.21, -0.24, -0.25, 0.02);
  shieldShape.quadraticCurveTo(-0.27, 0.26, 0, 0.3);
  const shieldBody = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 1,
    curveSegments: 6,
  });
  shieldBody.translate(0, 0, -0.021);
  shB.add('metal', shieldBody, 0x312e81, {
    x: 0.14,
    y: -0.24,
    z: 0.1,
    ry: Math.PI * 0.42,
    topColor: 0x4f46e5,
  });
  shB.add('metal', new THREE.TorusGeometry(0.245, 0.025, 8, 22), 0xd97706, {
    x: 0.16,
    y: -0.24,
    z: 0.105,
    ry: Math.PI * 0.42,
    sx: 1.04,
    sy: 1.24,
  });
  shB.add('glow', new THREE.SphereGeometry(0.066, 10, 8), 0xf43f5e, {
    x: 0.175,
    y: -0.24,
    z: 0.115,
    sx: 0.6,
    sy: 1.0,
    sz: 0.9,
  });
  attachSculptToGroup(leftArmPivot, shB, mats, geos);

  // ── 5. 右手（层叠靛紫肩甲 + 绯红棱晶渊海长剑） ─────────────────────────────
  const swB = new SculptBuilder();
  swB.add(
    'metal',
    new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    0x312e81,
    { x: -0.04, y: 0.05, rz: 0.32, sx: 1.24, sy: 0.86, sz: 1.16, topColor: 0x4338ca },
  );
  swB.add('metal', new THREE.TorusGeometry(0.135, 0.02, 8, 18), 0xd97706, {
    x: -0.045,
    y: 0.01,
    rx: Math.PI / 2,
    ry: -0.34,
  });
  swB.add('glow', new THREE.OctahedronGeometry(0.038, 0), 0xf43f5e, {
    x: -0.145,
    y: 0.045,
    z: 0.04,
  });
  swB.add('metal', new THREE.CylinderGeometry(0.068, 0.06, 0.36, 10), 0x1e1b4b, { y: -0.18 });

  // 绯潮棱晶渊海剑（沿右手向前方自然伸展）
  const swordRotX = Math.PI * 0.42;
  swB.add('matte', new THREE.CylinderGeometry(0.026, 0.024, 0.22, 8), 0x111827, {
    x: -0.02,
    y: -0.38,
    z: 0.04,
    rx: swordRotX,
  });
  swB.add('metal', new THREE.BoxGeometry(0.28, 0.05, 0.064), 0xfbbf24, {
    x: -0.02,
    y: -0.4,
    z: 0.14,
    rx: swordRotX,
  });
  swB.add('glow', new THREE.OctahedronGeometry(0.045, 0), 0xf43f5e, {
    x: -0.02,
    y: -0.4,
    z: 0.15,
  });
  // 双翼护手尖角
  for (const side of [-1, 1]) {
    swB.add('metal', new THREE.ConeGeometry(0.038, 0.14, 4), 0xd97706, {
      x: -0.02 + side * 0.14,
      y: -0.39,
      z: 0.17,
      rx: swordRotX,
      rz: -side * 0.72,
    });
  }
  // 绯红发光结晶主刃 + 暗金脊棱
  swB.add('glow', new THREE.BoxGeometry(0.088, 0.74, 0.026), 0xf43f5e, {
    x: -0.02,
    y: -0.46,
    z: 0.56,
    rx: swordRotX,
    topColor: 0xfda4af,
  });
  swB.add('metal', new THREE.BoxGeometry(0.024, 0.62, 0.034), 0xfbbf24, {
    x: -0.02,
    y: -0.45,
    z: 0.52,
    rx: swordRotX,
  });
  swB.add('glow', makeCrystalSpike(0.064, 0.18, 4), 0xfda4af, {
    x: -0.02,
    y: -0.52,
    z: 0.96,
    rx: swordRotX,
    sz: 0.42,
  });
  attachSculptToGroup(rightArmPivot, swB, mats, geos);

  // ── 6. 暗紫红金海浪披风 + 背部海浪徽章 ──────────────────────────────────────
  const cb = new SculptBuilder();
  const capeGeo = new THREE.PlaneGeometry(0.62, 0.76, 8, 8);
  const cPos = capeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i += 1) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const t = (0.38 - y) / 0.76;
    const widen = 0.68 + t * 0.68;
    const wave = Math.sin((x / 0.31) * Math.PI * 1.5) * 0.024 * t;
    const curveBack = -t * t * 0.22 - Math.abs(x) * 0.15 + wave;
    cPos.setXYZ(i, x * widen, y - 0.38, curveBack);
  }
  capeGeo.computeVertexNormals();
  cb.add('matte', capeGeo, 0x1e1038, { topColor: 0x311042 });
  // 披风背面赤金骇浪圆弧与中心绯红珠徽
  cb.add('metal', new THREE.TorusGeometry(0.14, 0.02, 6, 18, Math.PI * 1.45), 0xfbbf24, {
    y: -0.34,
    z: -0.1,
    rz: 0.4,
  });
  cb.add('glow', new THREE.SphereGeometry(0.056, 10, 8), 0xf43f5e, {
    y: -0.34,
    z: -0.11,
  });
  attachSculptToGroup(capeGroup, cb, mats, geos);

  // 基础背环（镜像渊海星环）
  const hbRing = new SculptBuilder();
  hbRing.add('anim', new THREE.TorusGeometry(0.46, 0.022, 8, 28), 0xf43f5e, {
    topColor: 0xfbbf24,
  });
  attachSculptToGroup(haloGroup, hbRing, mats, geos);

  // ── 7. P2 渊海坚毅觉醒（紫白护盾气泡 + 四枚环绕暗盾） ────────────────────────
  const p2b = new SculptBuilder();
  p2b.add('anim', new THREE.TorusGeometry(0.86, 0.028, 8, 32), 0xa855f7, {
    y: 0.85,
    rx: Math.PI / 2,
    topColor: 0xfda4af,
  });
  p2b.add('anim', new THREE.SphereGeometry(0.95, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.72), 0x818cf8, {
    y: 0.78,
    topColor: 0xf43f5e,
  });
  attachSculptToGroup(phase2Group, p2b, mats, geos);

  const p2Orb = new SculptBuilder();
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2;
    const ox = Math.cos(a) * 0.78;
    const oz = Math.sin(a) * 0.78;
    p2Orb.add('metal', new THREE.BoxGeometry(0.16, 0.24, 0.036), 0x312e81, {
      x: ox,
      y: 0.92,
      z: oz,
      ry: -a + Math.PI / 2,
    });
    p2Orb.add('glow', new THREE.OctahedronGeometry(0.055, 0), 0xf43f5e, {
      x: ox * 1.04,
      y: 0.92,
      z: oz * 1.04,
    });
  }
  attachSculptToGroup(phase2OrbitGroup, p2Orb, mats, geos);

  // ── 8. P3 绯星狂暴终结（炽烈金红斗气翼 + 赤星十字终结轮） ───────────────────
  for (const [wingGroup, dir] of [
    [phase3LeftWing, 1],
    [phase3RightWing, -1],
  ] as const) {
    const wb = new SculptBuilder();
    wb.add('anim', makeWingPlate(1.05, 0.72, 0.54, 0.06), 0xf43f5e, {
      x: dir * 0.06,
      y: 0.06,
      z: -0.08,
      sx: dir,
      topColor: 0xfef08a,
    });
    wb.add('glow', makeCrystalSpike(0.09, 0.85, 4), 0xfbbf24, {
      x: dir * 0.34,
      y: 0.26,
      z: -0.1,
      rz: dir * -1.05,
      sz: 0.25,
    });
    attachSculptToGroup(wingGroup, wb, mats, geos);
  }
  const p3Halo = new SculptBuilder();
  p3Halo.add('glow', new THREE.TorusGeometry(0.76, 0.036, 8, 32), 0xfbbf24, {
    topColor: 0xf43f5e,
  });
  for (let i = 0; i < 4; i += 1) {
    const ang = (i * Math.PI) / 2;
    p3Halo.add('glow', makeCrystalSpike(0.075, 0.52, 4), 0xf43f5e, {
      x: Math.cos(ang) * 0.82,
      y: Math.sin(ang) * 0.82,
      rz: ang - Math.PI / 2,
      topColor: 0xfef08a,
    });
  }
  attachSculptToGroup(phase3CrownHalo, p3Halo, mats, geos);

  return {
    torsoPivot,
    headGroup,
    capeGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    haloGroup,
    phase2Group,
    phase2OrbitGroup,
    phase3Group,
    phase3LeftWing,
    phase3RightWing,
    phase3CrownHalo,
    geometries: geos,
    materials: mats,
    baseGlowHex: 0xf43f5e,
    phase2GlowHex: 0xfb7185,
    phase3GlowHex: 0xfbbf24,
    dualWieldStyle: 'single_right',
    rigArchetype: 'mirror_hero',
  };
}

/**
 * S08-BOSS-001 噬星沙海巨兽 (stellar_sand_behemoth)
 * - 体长 ~12.5m · 肩高 ~5.8m · 蝎尾高举 ~8.4m 的超巨型沙漠圣甲蝎龙怪兽
 * - 四足巨爪全部严密接地 (y = 0)，胸背嵌入天蓝星盘晶核，尾端悬擎旋转黄金黑日蚀星环
 */
export function buildStellarSandBehemoth(): BuiltLateBossRig {
  const geos: THREE.BufferGeometry[] = [];
  const mats = createMaterialSet(0xf59e0b, 0x38bdf8, 0.8);

  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'stellar_sand_behemoth_root';

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 3.05, 3.35);
  const capeGroup = new THREE.Group(); // unused compat slot
  const leftLegPivot = new THREE.Group(); // Front Left
  leftLegPivot.position.set(2.15, 2.45, 1.85);
  const rightLegPivot = new THREE.Group(); // Front Right
  rightLegPivot.position.set(-2.15, 2.45, 1.85);
  const rearLeftLegPivot = new THREE.Group();
  rearLeftLegPivot.position.set(2.0, 2.35, -1.95);
  const rearRightLegPivot = new THREE.Group();
  rearRightLegPivot.position.set(-2.0, 2.35, -1.95);

  const leftArmPivot = new THREE.Group(); // Massive Left Pincer Fore-arm
  leftArmPivot.position.set(2.45, 2.6, 2.55);
  const rightArmPivot = new THREE.Group(); // Massive Right Pincer Fore-arm
  rightArmPivot.position.set(-2.45, 2.6, 2.55);

  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 3.45, -3.45);
  const tailTipGroup = new THREE.Group();
  tailTipGroup.position.set(0, 4.45, 1.45);
  const extraSpinGroup = new THREE.Group(); // Spinning Solar Eclipse Stinger Ring
  extraSpinGroup.position.set(0, 0.72, 0.78);
  tailTipGroup.add(extraSpinGroup);
  tailGroup.add(tailTipGroup);

  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 4.45, 0.2);

  const phase2Group = new THREE.Group();
  const phase2OrbitGroup = new THREE.Group();
  phase2Group.add(phase2OrbitGroup);

  const phase3Group = new THREE.Group();
  const phase3LeftWing = new THREE.Group();
  phase3LeftWing.position.set(2.1, 4.45, -0.3);
  const phase3RightWing = new THREE.Group();
  phase3RightWing.position.set(-2.1, 4.45, -0.3);
  const phase3CrownHalo = new THREE.Group();
  phase3CrownHalo.position.set(0, 5.75, -0.6);
  phase3Group.add(phase3LeftWing, phase3RightWing, phase3CrownHalo);

  torsoPivot.add(
    headGroup,
    capeGroup,
    leftLegPivot,
    rightLegPivot,
    rearLeftLegPivot,
    rearRightLegPivot,
    leftArmPivot,
    rightArmPivot,
    tailGroup,
    haloGroup,
    phase2Group,
    phase3Group,
  );

  // ── 1. 巨型圣甲虫玄岩重躯与熔金沙焰缝隙 ───────────────────────────────────────
  const body = new SculptBuilder();
  // 下腹玄岩厚壳
  body.add('matte', new THREE.SphereGeometry(2.65, 18, 12), 0x0f172a, {
    y: 2.95,
    z: 0.1,
    sx: 1.08,
    sy: 0.68,
    sz: 1.68,
    topColor: 0x1e293b,
  });
  // 多层层叠圣甲虫穹顶背甲 + 古铜鎏金边缘
  for (let i = 0; i < 4; i += 1) {
    const zOff = 1.65 - i * 1.15;
    const rad = 2.48 - Math.abs(i - 1.2) * 0.22;
    body.add('metal', new THREE.SphereGeometry(rad, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), 0x1e293b, {
      y: 3.45 - i * 0.12,
      z: zOff,
      sx: 1.14,
      sy: 0.72,
      sz: 0.92,
      topColor: 0x334155,
    });
    body.add('metal', new THREE.TorusGeometry(rad * 0.96, 0.12, 8, 22, Math.PI), 0xd97706, {
      y: 3.38 - i * 0.12,
      z: zOff + 0.08,
      rx: -0.25,
      sx: 1.14,
      sy: 0.85,
    });
    // 甲壳缝隙熔金沙焰（glow）
    body.add('glow', new THREE.TorusGeometry(rad * 0.92, 0.065, 6, 20, Math.PI), 0xf59e0b, {
      y: 3.32 - i * 0.12,
      z: zOff - 0.14,
      rx: -0.25,
      sx: 1.12,
      sy: 0.82,
    });
  }
  // 胸口与背壳嵌合的天蓝星盘晶核 + 青铜星环底座
  body.add('metal', new THREE.TorusGeometry(0.95, 0.12, 8, 24), 0xd97706, {
    y: 2.85,
    z: 3.55,
    rx: 0.2,
  });
  body.add('anim', new THREE.OctahedronGeometry(0.84, 1), 0x38bdf8, {
    y: 2.85,
    z: 3.62,
    sx: 1.0,
    sy: 1.0,
    sz: 0.55,
    topColor: 0xe0f2fe,
  });
  body.add('metal', new THREE.TorusGeometry(1.15, 0.13, 8, 24), 0xfbbf24, {
    y: 4.82,
    z: 0.35,
    rx: Math.PI / 2 - 0.12,
  });
  body.add('anim', new THREE.OctahedronGeometry(0.92, 1), 0x38bdf8, {
    y: 4.85,
    z: 0.35,
    sx: 1.1,
    sy: 0.55,
    sz: 1.1,
    topColor: 0xbae6fd,
  });
  // 背脊圣甲虫棘刺
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k += 1) {
      body.add('metal', makeCrystalSpike(0.28, 0.95, 5), 0xb45309, {
        x: side * (1.75 - k * 0.2),
        y: 4.15 - k * 0.18,
        z: 1.0 - k * 1.1,
        rz: -side * 0.52,
        rx: -0.25,
      });
    }
  }
  attachSculptToGroup(torsoPivot, body, mats, geos);

  // ── 2. 圣甲蝎龙头颅（独角圣甲冠 + 4枚琥珀复眼 + 双齿大颚） ────────────────────
  const hb = new SculptBuilder();
  hb.add('metal', new THREE.BoxGeometry(2.35, 1.45, 2.05), 0x1e293b, {
    y: 0.1,
    z: 0.55,
    topColor: 0x334155,
  });
  hb.add('metal', new THREE.BoxGeometry(2.45, 0.24, 2.12), 0xd97706, {
    y: 0.72,
    z: 0.55,
  });
  // 巨型上翘独角圣甲冲角
  hb.add(
    'metal',
    makeTaperedTube(
      [
        [0, 0.5, 1.0],
        [0, 0.85, 2.15],
        [0, 1.75, 2.85],
        [0, 2.55, 2.95],
      ],
      0.48,
      0.05,
      12,
      8,
    ),
    0x0f172a,
  );
  hb.add('glow', makeCrystalSpike(0.18, 0.95, 4), 0xf59e0b, {
    y: 2.1,
    z: 2.82,
    rx: 0.32,
    topColor: 0xfef08a,
  });
  // 四枚炽琥珀复眼 + 双锯齿巨颚
  for (const side of [-1, 1]) {
    hb.add('glow', new THREE.SphereGeometry(0.22, 8, 8), 0xfbbf24, {
      x: side * 0.78,
      y: 0.22,
      z: 1.52,
      sx: 1.2,
      sy: 0.75,
    });
    hb.add('glow', new THREE.SphereGeometry(0.14, 8, 8), 0xf59e0b, {
      x: side * 1.05,
      y: 0.35,
      z: 1.28,
    });
    hb.add('metal', makeCrystalSpike(0.32, 1.65, 5), 0xd97706, {
      x: side * 0.75,
      y: -0.35,
      z: 1.55,
      rx: 1.38,
      ry: -side * 0.34,
    });
  }
  attachSculptToGroup(headGroup, hb, mats, geos);

  // ── 3. 四只超重装玄岩巨爪支柱腿（爪尖严格接地 y = 0） ─────────────────────────
  const buildMonsterLeg = (pivot: THREE.Group, sideSign: 1 | -1, rootY: number, isFront: boolean) => {
    const lb = new SculptBuilder();
    const s = isFront ? 1.08 : 0.96;
    // 肩/髋部圆盾甲
    lb.add('metal', new THREE.SphereGeometry(0.95 * s, 12, 10), 0x1e293b, {
      x: sideSign * 0.25,
      y: 0.1,
      sx: 1.15,
      sy: 0.85,
    });
    lb.add('metal', new THREE.TorusGeometry(0.88 * s, 0.1, 6, 16), 0xd97706, {
      x: sideSign * 0.25,
      y: 0.08,
      ry: sideSign * 0.7,
    });
    // 上肢粗柱 + 熔沙肘棘
    lb.add('matte', new THREE.CylinderGeometry(0.62 * s, 0.54 * s, 1.25, 10), 0x0f172a, {
      x: sideSign * 0.55,
      y: -0.58,
      rz: sideSign * 0.32,
    });
    // 下肢柱直落到 y = -rootY + 0.35
    const lowerLen = Math.max(1.0, rootY - 1.05);
    lb.add('metal', new THREE.CylinderGeometry(0.56 * s, 0.68 * s, lowerLen, 10), 0x1e293b, {
      x: sideSign * 0.82,
      y: -rootY + lowerLen * 0.5 + 0.18,
    });
    lb.add('glow', new THREE.TorusGeometry(0.58 * s, 0.055, 6, 14), 0xf59e0b, {
      x: sideSign * 0.82,
      y: -rootY * 0.48,
      rx: Math.PI / 2,
    });
    // 三枚紧贴地面的重装黑金巨爪（底面贴合 y = -rootY => 世界 y = 0）
    lb.add('matte', new THREE.CylinderGeometry(0.82 * s, 0.96 * s, 0.34, 10), 0x0f172a, {
      x: sideSign * 0.84,
      y: -rootY + 0.17,
    });
    for (let c = -1; c <= 1; c += 1) {
      lb.add('metal', makeCrystalSpike(0.22 * s, 0.95 * s, 4), 0xd97706, {
        x: sideSign * 0.84 + c * 0.46,
        y: -rootY + 0.18,
        z: 0.72,
        rx: 1.44,
        ry: c * 0.18,
      });
    }
    attachSculptToGroup(pivot, lb, mats, geos);
  };

  buildMonsterLeg(leftLegPivot, 1, 2.45, true);
  buildMonsterLeg(rightLegPivot, -1, 2.45, true);
  buildMonsterLeg(rearLeftLegPivot, 1, 2.35, false);
  buildMonsterLeg(rearRightLegPivot, -1, 2.35, false);

  // ── 4. 前侧重型双螯臂（挥扫攻击枢轴 leftArmPivot / rightArmPivot） ───────────
  for (const [armPivot, side] of [
    [leftArmPivot, 1],
    [rightArmPivot, -1],
  ] as const) {
    const ab = new SculptBuilder();
    ab.add('metal', new THREE.CylinderGeometry(0.45, 0.56, 1.85, 10), 0x1e293b, {
      x: side * 0.45,
      y: -0.35,
      z: 0.85,
      rx: Math.PI * 0.38,
      rz: side * -0.25,
    });
    ab.add('metal', new THREE.BoxGeometry(0.92, 0.46, 1.55), 0xd97706, {
      x: side * 0.72,
      y: -0.82,
      z: 1.85,
    });
    for (const clawSide of [-1, 1]) {
      ab.add('metal', makeCrystalSpike(0.28, 1.45, 5), 0x0f172a, {
        x: side * 0.72 + clawSide * 0.34,
        y: -0.84,
        z: 2.65,
        rx: Math.PI * 0.48,
        ry: clawSide * -0.22,
      });
    }
    ab.add('glow', new THREE.SphereGeometry(0.28, 8, 8), 0xf59e0b, {
      x: side * 0.72,
      y: -0.78,
      z: 1.85,
    });
    attachSculptToGroup(armPivot, ab, mats, geos);
  }

  // ── 5. 高耸多节蝎尾与旋转黄金黑日蚀星环炮口 ───────────────────────────────────
  const tailSegB = new SculptBuilder();
  tailSegB.add(
    'metal',
    makeTaperedTube(
      [
        [0, 0, 0],
        [0, 1.35, -1.35],
        [0, 3.05, -1.05],
        [0, 4.35, 0.35],
        [0, 4.45, 1.45],
      ],
      1.18,
      0.44,
      14,
      10,
    ),
    0x1e293b,
  );
  // 5 节金边背甲环
  const segPts: ReadonlyArray<[number, number, number, number]> = [
    [0.95, -0.95, 0.78, 0.95],
    [2.05, -1.25, 0.25, 0.85],
    [3.18, -0.85, -0.35, 0.74],
    [4.05, 0.05, -0.95, 0.62],
    [4.42, 0.95, -1.32, 0.5],
  ];
  for (const [py, pz, rx, r] of segPts) {
    tailSegB.add('metal', new THREE.TorusGeometry(r, 0.11, 8, 18), 0xd97706, {
      y: py,
      z: pz,
      rx,
    });
    tailSegB.add('glow', new THREE.TorusGeometry(r * 0.94, 0.05, 6, 16), 0xf59e0b, {
      y: py,
      z: pz + 0.08,
      rx,
    });
  }
  attachSculptToGroup(tailGroup, tailSegB, mats, geos);

  // 蝎尾末端晶刺底座
  const tipB = new SculptBuilder();
  tipB.add('metal', new THREE.SphereGeometry(0.62, 12, 10), 0x0f172a, { z: 0.2 });
  tipB.add('anim', makeCrystalSpike(0.32, 1.35, 6), 0x38bdf8, {
    y: 0.25,
    z: 0.75,
    rx: 1.25,
    topColor: 0xe0f2fe,
  });
  attachSculptToGroup(tailTipGroup, tipB, mats, geos);

  // 黄金黑日蚀星盘光轮（在 applyPose 中持续自转）
  const ecB = new SculptBuilder();
  ecB.add('matte', new THREE.CylinderGeometry(0.88, 0.88, 0.12, 24), 0x020617, {
    rx: Math.PI / 2,
  });
  ecB.add('glow', new THREE.TorusGeometry(1.12, 0.11, 8, 28), 0xfbbf24, {
    topColor: 0xfef08a,
  });
  ecB.add('metal', new THREE.TorusGeometry(1.48, 0.08, 8, 32), 0xd97706);
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    ecB.add('glow', makeCrystalSpike(0.14, 0.62, 4), 0xf59e0b, {
      x: Math.cos(a) * 1.56,
      y: Math.sin(a) * 1.56,
      rz: a - Math.PI / 2,
      topColor: 0xfef08a,
    });
  }
  attachSculptToGroup(extraSpinGroup, ecB, mats, geos);

  // 基础背环（微弱天蓝星环）
  const bHalo = new SculptBuilder();
  bHalo.add('anim', new THREE.TorusGeometry(1.45, 0.05, 8, 28), 0x38bdf8, {
    rx: Math.PI / 2,
  });
  attachSculptToGroup(haloGroup, bHalo, mats, geos);

  // ── 6. P2 日蚀星甲沸腾 & P3 噬星沙暴天灾形态 ───────────────────────────────
  const p2b = new SculptBuilder();
  p2b.add('anim', new THREE.TorusGeometry(4.4, 0.12, 8, 40), 0xf59e0b, {
    y: 0.18,
    rx: Math.PI / 2,
    topColor: 0xfef08a,
  });
  attachSculptToGroup(phase2Group, p2b, mats, geos);

  const p2Orb = new SculptBuilder();
  p2Orb.add('glow', new THREE.TorusGeometry(3.4, 0.09, 8, 36), 0xfbbf24, {
    y: 3.9,
    rx: Math.PI / 2 - 0.18,
  });
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    p2Orb.add('glow', makeCrystalSpike(0.24, 1.05, 4), 0xf59e0b, {
      x: Math.cos(a) * 3.4,
      y: 3.95,
      z: Math.sin(a) * 3.4,
    });
  }
  attachSculptToGroup(phase2OrbitGroup, p2Orb, mats, geos);

  for (const [wg, dir] of [
    [phase3LeftWing, 1],
    [phase3RightWing, -1],
  ] as const) {
    const wb = new SculptBuilder();
    // 展开的背壳青铜天蓝星盘双翼光轮
    wb.add('metal', new THREE.TorusGeometry(1.65, 0.11, 8, 28), 0xd97706, {
      x: dir * 1.15,
      ry: dir * 0.45,
    });
    wb.add('anim', makeWingPlate(3.2, 1.85, 1.45, 0.14), 0x38bdf8, {
      x: dir * 0.25,
      y: 0.15,
      sx: dir,
      topColor: 0xfbbf24,
    });
    attachSculptToGroup(wg, wb, mats, geos);
  }
  const p3Crown = new SculptBuilder();
  p3Crown.add('glow', new THREE.TorusGeometry(2.75, 0.14, 8, 36), 0xfbbf24, {
    topColor: 0x38bdf8,
  });
  p3Crown.add('anim', new THREE.TorusGeometry(3.45, 0.08, 8, 36), 0xf59e0b);
  attachSculptToGroup(phase3CrownHalo, p3Crown, mats, geos);

  return {
    torsoPivot,
    headGroup,
    capeGroup,
    leftLegPivot,
    rightLegPivot,
    rearLeftLegPivot,
    rearRightLegPivot,
    leftArmPivot,
    rightArmPivot,
    tailGroup,
    tailTipGroup,
    extraSpinGroup,
    haloGroup,
    phase2Group,
    phase2OrbitGroup,
    phase3Group,
    phase3LeftWing,
    phase3RightWing,
    phase3CrownHalo,
    geometries: geos,
    materials: mats,
    baseGlowHex: 0xf59e0b,
    phase2GlowHex: 0xfbbf24,
    phase3GlowHex: 0x38bdf8,
    dualWieldStyle: 'heavy_twohand',
    rigArchetype: 'scorpion_behemoth',
  };
}

/**
 * S09-BOSS-001 苍穹雷翼神兽 (celestial_thunder_qilin)
 * - 体长 ~13.8m · 肩高 ~6.4m · 四翼翼展 ~19.0m 的超巨型天穹云麒麟神兽
 * - 珍珠雪白圣鳞 + 皇家鎏金云铠 + 晶透电青雷电双角 + 蔚蓝风暴长鬃 + 踏云四蹄 (y = 0)
 * - P1 常驻四重白蓝金丝巨型羽翼；P2 环身雷云与电弧；P3 背后展开巨大金色符文神圣天环
 */
export function buildCelestialThunderQilin(): BuiltLateBossRig {
  const geos: THREE.BufferGeometry[] = [];
  const mats = createMaterialSet(0x38bdf8, 0x7dd3fc, 0.82);

  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'celestial_thunder_qilin_root';

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 4.95, 3.65);
  const capeGroup = new THREE.Group();
  const leftLegPivot = new THREE.Group(); // Front Left
  leftLegPivot.position.set(1.32, 3.05, 2.25);
  const rightLegPivot = new THREE.Group(); // Front Right
  rightLegPivot.position.set(-1.32, 3.05, 2.25);
  const rearLeftLegPivot = new THREE.Group();
  rearLeftLegPivot.position.set(1.26, 2.98, -2.15);
  const rearRightLegPivot = new THREE.Group();
  rearRightLegPivot.position.set(-1.26, 2.98, -2.15);

  const leftArmPivot = new THREE.Group();
  const rightArmPivot = new THREE.Group();

  // 常驻四重白蓝金丝雷羽巨翼（翼展达 ~19m）
  const p1LeftWing = new THREE.Group();
  p1LeftWing.position.set(1.28, 4.35, 1.15);
  const p1RightWing = new THREE.Group();
  p1RightWing.position.set(-1.28, 4.35, 1.15);
  const p1LeftWingLower = new THREE.Group();
  p1LeftWingLower.position.set(1.18, 3.88, 0.15);
  const p1RightWingLower = new THREE.Group();
  p1RightWingLower.position.set(-1.18, 3.88, 0.15);

  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 3.92, -3.55);

  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 5.1, -0.4);

  const phase2Group = new THREE.Group();
  const phase2OrbitGroup = new THREE.Group();
  phase2Group.add(phase2OrbitGroup);

  const phase3Group = new THREE.Group();
  const phase3LeftWing = new THREE.Group();
  phase3LeftWing.position.set(1.35, 4.5, 1.15);
  const phase3RightWing = new THREE.Group();
  phase3RightWing.position.set(-1.35, 4.5, 1.15);
  const phase3CrownHalo = new THREE.Group();
  phase3CrownHalo.position.set(0, 6.25, -0.8);
  phase3Group.add(phase3LeftWing, phase3RightWing, phase3CrownHalo);

  torsoPivot.add(
    headGroup,
    capeGroup,
    leftLegPivot,
    rightLegPivot,
    rearLeftLegPivot,
    rearRightLegPivot,
    leftArmPivot,
    rightArmPivot,
    p1LeftWing,
    p1RightWing,
    p1LeftWingLower,
    p1RightWingLower,
    tailGroup,
    haloGroup,
    phase2Group,
    phase3Group,
  );

  // ── 1. 珍珠雪白圣鳞修长健硕神兽躯干与皇家鎏金云铠 ───────────────────────────
  const body = new SculptBuilder();
  body.add('matte', new THREE.SphereGeometry(2.15, 20, 14), 0xf8fafc, {
    y: 3.65,
    z: 0.15,
    sx: 0.92,
    sy: 0.88,
    sz: 1.98,
    topColor: 0xe0f2fe,
  });
  // 健硕颈部上拱衔接龙麒头颅
  body.add(
    'matte',
    makeTaperedTube(
      [
        [0, 3.85, 2.35],
        [0, 4.45, 3.05],
        [0, 4.95, 3.55],
      ],
      1.38,
      0.92,
      10,
      12,
    ),
    0xf8fafc,
    { topColor: 0xe0f2fe },
  );
  // 皇家鎏金云纹胸甲、鞍铠与两侧护腰金甲
  body.add('metal', new THREE.SphereGeometry(1.78, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), 0xeab308, {
    y: 3.55,
    z: 2.38,
    rx: 0.72,
    sx: 0.96,
    sy: 0.82,
    sz: 0.95,
    topColor: 0xfef08a,
  });
  body.add('metal', new THREE.TorusGeometry(1.48, 0.14, 8, 22), 0xfacc15, {
    y: 3.72,
    z: 2.3,
    rx: 0.72,
  });
  // 胸心电青天雷晶核
  body.add('glow', new THREE.OctahedronGeometry(0.62, 1), 0x38bdf8, {
    y: 3.42,
    z: 3.62,
    sx: 0.92,
    sy: 1.18,
    sz: 0.56,
    topColor: 0xe0f2fe,
  });
  // 背鞍鎏金云纹甲 + 蔚蓝脊鬃
  body.add('metal', new THREE.BoxGeometry(2.45, 0.36, 3.35), 0xeab308, {
    y: 4.55,
    z: 0.15,
  });
  for (let i = 0; i < 6; i += 1) {
    body.add('anim', makeCrystalSpike(0.28, 1.15 - i * 0.08, 4), 0x38bdf8, {
      y: 4.95 - i * 0.1,
      z: 2.85 - i * 0.85,
      rx: -0.78,
      topColor: 0xf0f9ff,
    });
  }
  attachSculptToGroup(torsoPivot, body, mats, geos);

  // ── 2. 威严东方龙麒麟头颅（蔚蓝流光风暴长鬃 + 晶透电青雷电双角） ──────────────
  const hb = new SculptBuilder();
  hb.add('matte', new THREE.SphereGeometry(0.95, 16, 12), 0xf8fafc, {
    y: 0.25,
    z: 0.45,
    sx: 0.92,
    sy: 0.9,
    sz: 1.38,
    topColor: 0xe0f2fe,
  });
  // 吻部龙颚 + 金冠额饰
  hb.add('matte', new THREE.BoxGeometry(0.92, 0.72, 1.18), 0xf1f5f9, {
    y: 0.08,
    z: 1.38,
  });
  hb.add('metal', new THREE.BoxGeometry(0.98, 0.24, 0.92), 0xfacc15, {
    y: 0.78,
    z: 0.65,
    rx: -0.18,
  });
  // 炽烈电青神兽眼瞳 + 飘逸龙须 + 风暴鬃毛
  for (const side of [-1, 1]) {
    hb.add('glow', new THREE.SphereGeometry(0.18, 8, 8), 0x38bdf8, {
      x: side * 0.56,
      y: 0.34,
      z: 1.15,
      sx: 1.1,
      sy: 0.72,
      topColor: 0xffffff,
    });
    // 飘逸金青双须
    hb.add(
      'anim',
      makeTaperedTube(
        [
          [side * 0.42, 0.05, 1.65],
          [side * 0.95, -0.15, 1.95],
          [side * 1.45, -0.55, 1.55],
        ],
        0.09,
        0.02,
        8,
        6,
      ),
      0x7dd3fc,
    );
    // 晶透电青分支雷电双角（高耸优雅分支）
    hb.add(
      'glow',
      makeTaperedTube(
        [
          [side * 0.36, 0.78, 0.45],
          [side * 0.72, 1.65, -0.15],
          [side * 0.96, 2.55, -0.65],
          [side * 1.08, 3.25, -0.85],
        ],
        0.16,
        0.02,
        12,
        8,
      ),
      0x38bdf8,
      { topColor: 0xffffff },
    );
    hb.add('glow', makeCrystalSpike(0.1, 0.95, 4), 0x7dd3fc, {
      x: side * 0.76,
      y: 2.05,
      z: 0.05,
      rx: 0.45,
      rz: -side * 0.38,
    });
    // 两侧蔚蓝耳羽风暴鬃
    hb.add('anim', makeCrystalSpike(0.24, 1.25, 5), 0x0284c7, {
      x: side * 0.72,
      y: 0.52,
      z: -0.25,
      rx: -1.1,
      rz: -side * 0.42,
      topColor: 0xe0f2fe,
    });
  }
  attachSculptToGroup(headGroup, hb, mats, geos);

  // ── 3. 四足踏云神蹄（鎏金护胫 + 缭绕雷云踝环 + 严密接地 y = 0） ──────────────
  const buildQilinLeg = (pivot: THREE.Group, sideSign: 1 | -1, rootY: number, isFront: boolean) => {
    const lb = new SculptBuilder();
    const s = isFront ? 1.0 : 0.98;
    // 鎏金肩/胯云铠
    lb.add('metal', new THREE.SphereGeometry(0.68 * s, 12, 10), 0xeab308, {
      x: sideSign * 0.12,
      y: 0.15,
      sx: 1.05,
      sy: 0.9,
    });
    // 上肢肌肉
    lb.add('matte', new THREE.CylinderGeometry(0.46 * s, 0.36 * s, 1.38, 10), 0xf8fafc, {
      x: sideSign * 0.14,
      y: -0.68,
    });
    // 下肢胫骨与金护胫
    const lowerLen = Math.max(1.1, rootY - 1.45);
    lb.add('matte', new THREE.CylinderGeometry(0.35 * s, 0.32 * s, lowerLen, 10), 0xf1f5f9, {
      x: sideSign * 0.16,
      y: -rootY + lowerLen * 0.5 + 0.36,
    });
    lb.add('metal', new THREE.BoxGeometry(0.32 * s, lowerLen * 0.72, 0.38 * s), 0xfacc15, {
      x: sideSign * 0.16,
      y: -rootY + lowerLen * 0.5 + 0.4,
      z: 0.12,
    });
    // 环绕脚踝的飘浮雷云簇
    for (let c = 0; c < 4; c += 1) {
      const ang = (c * Math.PI) / 2;
      lb.add('anim', new THREE.SphereGeometry(0.32 * s, 8, 8), 0xe0f2fe, {
        x: sideSign * 0.16 + Math.cos(ang) * 0.28,
        y: -rootY + 0.42,
        z: Math.sin(ang) * 0.28,
        sx: 1.25,
        sy: 0.68,
        topColor: 0x38bdf8,
      });
    }
    // 金边神蹄严密踩地（底面精确位于 y = -rootY => 世界 y = 0）
    lb.add('metal', new THREE.CylinderGeometry(0.36 * s, 0.48 * s, 0.32, 10), 0xd97706, {
      x: sideSign * 0.16,
      y: -rootY + 0.16,
    });
    attachSculptToGroup(pivot, lb, mats, geos);
  };

  buildQilinLeg(leftLegPivot, 1, 3.05, true);
  buildQilinLeg(rightLegPivot, -1, 3.05, true);
  buildQilinLeg(rearLeftLegPivot, 1, 2.98, false);
  buildQilinLeg(rearRightLegPivot, -1, 2.98, false);

  // ── 4. 永久四重白蓝金丝雷羽巨翼（翼展 19m） ──────────────────────────────────
  const wUL = new SculptBuilder();
  buildSkyScrollWingFeatherLayer(wUL, 1, 8.2, 4.1, 0xf8fafc, 0x38bdf8, 0xeab308, 0x7dd3fc);
  attachSculptToGroup(p1LeftWing, wUL, mats, geos);

  const wUR = new SculptBuilder();
  buildSkyScrollWingFeatherLayer(wUR, -1, 8.2, 4.1, 0xf8fafc, 0x38bdf8, 0xeab308, 0x7dd3fc);
  attachSculptToGroup(p1RightWing, wUR, mats, geos);

  const wLL = new SculptBuilder();
  buildSkyScrollWingFeatherLayer(wLL, 1, 5.8, 2.8, 0xe0f2fe, 0x0284c7, 0xfacc15, 0x38bdf8);
  attachSculptToGroup(p1LeftWingLower, wLL, mats, geos);

  const wLR = new SculptBuilder();
  buildSkyScrollWingFeatherLayer(wLR, -1, 5.8, 2.8, 0xe0f2fe, 0x0284c7, 0xfacc15, 0x38bdf8);
  attachSculptToGroup(p1RightWingLower, wLR, mats, geos);

  // ── 5. 流云天雷丝带尾 ────────────────────────────────────────────────────────
  const tailB = new SculptBuilder();
  tailB.add(
    'anim',
    makeTaperedTube(
      [
        [0, 0, 0],
        [0.45, 0.35, -1.45],
        [-0.35, 0.85, -2.95],
        [0.15, 1.45, -4.35],
      ],
      0.56,
      0.14,
      12,
      10,
    ),
    0x38bdf8,
    { topColor: 0xf8fafc },
  );
  tailB.add('metal', new THREE.TorusGeometry(0.45, 0.08, 6, 16), 0xfacc15, {
    y: 0.38,
    z: -1.45,
    rx: 0.4,
  });
  attachSculptToGroup(tailGroup, tailB, mats, geos);

  // 基础苍穹背环
  const hB = new SculptBuilder();
  hB.add('anim', new THREE.TorusGeometry(1.65, 0.055, 8, 28), 0x38bdf8, {
    rx: Math.PI / 2,
  });
  attachSculptToGroup(haloGroup, hB, mats, geos);

  // ── 6. P2 四翼雷云觉醒 ───────────────────────────────────────────────────────
  const p2b = new SculptBuilder();
  p2b.add('anim', new THREE.TorusGeometry(4.8, 0.12, 8, 40), 0x38bdf8, {
    y: 0.22,
    rx: Math.PI / 2,
    topColor: 0xe0f2fe,
  });
  attachSculptToGroup(phase2Group, p2b, mats, geos);

  const p2Orb = new SculptBuilder();
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    const cx = Math.cos(a) * 3.6;
    const cz = Math.sin(a) * 3.6;
    p2Orb.add('anim', new THREE.SphereGeometry(0.62, 10, 8), 0xe0f2fe, {
      x: cx,
      y: 4.15 + (i % 2) * 0.45,
      z: cz,
      sx: 1.4,
      sy: 0.72,
      topColor: 0x38bdf8,
    });
    p2Orb.add('glow', makeCrystalSpike(0.14, 1.35, 4), 0x38bdf8, {
      x: cx,
      y: 3.35,
      z: cz,
      rx: Math.PI,
    });
  }
  attachSculptToGroup(phase2OrbitGroup, p2Orb, mats, geos);

  // ── 7. P3 万雷苍穹神罚（巨大鎏金符文神圣天环 + 电青灵翼光羽） ─────────────────
  for (const [wg, dir] of [
    [phase3LeftWing, 1],
    [phase3RightWing, -1],
  ] as const) {
    const wb = new SculptBuilder();
    wb.add('anim', makeWingPlate(8.8, 4.4, 3.2, 0.14), 0x7dd3fc, {
      x: dir * 0.2,
      y: 0.25,
      z: -0.22,
      sx: dir,
      topColor: 0xfef08a,
    });
    attachSculptToGroup(wg, wb, mats, geos);
  }
  const p3Crown = new SculptBuilder();
  p3Crown.add('glow', new THREE.TorusGeometry(3.4, 0.16, 10, 44), 0xfde047, {
    topColor: 0xffffff,
  });
  p3Crown.add('anim', new THREE.TorusGeometry(4.15, 0.1, 8, 44), 0x38bdf8);
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6;
    p3Crown.add('glow', makeCrystalSpike(0.16, i % 2 === 0 ? 1.15 : 0.75, 4), 0xfef08a, {
      x: Math.cos(a) * 4.25,
      y: Math.sin(a) * 4.25,
      rz: a - Math.PI / 2,
      topColor: 0x38bdf8,
    });
  }
  attachSculptToGroup(phase3CrownHalo, p3Crown, mats, geos);

  return {
    torsoPivot,
    headGroup,
    capeGroup,
    leftLegPivot,
    rightLegPivot,
    rearLeftLegPivot,
    rearRightLegPivot,
    leftArmPivot,
    rightArmPivot,
    p1LeftWing,
    p1RightWing,
    p1LeftWingLower,
    p1RightWingLower,
    tailGroup,
    haloGroup,
    phase2Group,
    phase2OrbitGroup,
    phase3Group,
    phase3LeftWing,
    phase3RightWing,
    phase3CrownHalo,
    geometries: geos,
    materials: mats,
    baseGlowHex: 0x38bdf8,
    phase2GlowHex: 0x7dd3fc,
    phase3GlowHex: 0xfde047,
    dualWieldStyle: 'heavy_twohand',
    rigArchetype: 'winged_qilin',
  };
}
