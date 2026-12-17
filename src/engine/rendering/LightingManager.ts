import * as THREE from 'three';
import type { RealmVisualTheme } from '../../data/types.ts';
import type { QualityRuntimeInfo } from './QualityManager.ts';

/**
 * 童话暖冷光照管理器：
 * - 暖阳主方向光（柔和阴影，按画质档位调节阴影贴图分辨率）
 * - 天空蓝/草地绿半球光（营造清透童话暗部）
 * - 高档位辅以柔和逆光轮廓补光，严格遵守 preset.maxLights 上限
 */
export class LightingManager {
  private readonly group = new THREE.Group();
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;

  constructor(scene: THREE.Scene, theme: RealmVisualTheme, qualityInfo: QualityRuntimeInfo) {
    this.group.name = 'lighting_rig';

    const skyFill = new THREE.Color(theme.skyTop).lerp(new THREE.Color('#9EDFFF'), 0.45);
    const groundFill = new THREE.Color(theme.groundTint).lerp(new THREE.Color('#3F7A4D'), 0.48);
    const sunTint = new THREE.Color(theme.sunColor).lerp(new THREE.Color('#FFEFCA'), 0.45);

    this.hemiLight = new THREE.HemisphereLight(skyFill, groundFill, 0.68);
    this.hemiLight.position.set(0, 60, 0);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(sunTint, 1.52);
    this.sunLight.position.set(46, 62, 34);
    this.sunLight.target.position.set(0, 0, 8);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 175;
    const shadowBound = 62;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.035;
    this.sunLight.shadow.radius = 2.5;
    this.group.add(this.sunLight);
    this.group.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#9AD8FF', 0.32);
    this.rimLight.position.set(-48, 28, -55);
    this.rimLight.castShadow = false;
    this.group.add(this.rimLight);

    scene.add(this.group);
    this.applyQuality(qualityInfo);
  }

  applyQuality(info: QualityRuntimeInfo): void {
    const shadowSize = info.isSoftwareGl ? 0 : info.preset.shadowMapSize;
    const enableShadows = shadowSize > 0;
    this.sunLight.castShadow = enableShadows;

    if (enableShadows) {
      if (
        this.sunLight.shadow.mapSize.width !== shadowSize ||
        this.sunLight.shadow.mapSize.height !== shadowSize
      ) {
        this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
    } else if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }

    this.rimLight.visible = info.preset.maxLights >= 3;
  }

  getSunDirection(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.sunLight.position).sub(this.sunLight.target.position).normalize();
  }

  dispose(scene: THREE.Scene): void {
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    scene.remove(this.group);
    this.group.clear();
  }
}
