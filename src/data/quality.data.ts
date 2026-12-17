import type { DeviceProfile, QualityPreset, QualityTier } from './types.ts';

/**
 * PC 与手机动态画质四档配置表，完整覆盖 9 项渲染维度：
 * 模型细节、纹理、植被密度、水面效果、光照、阴影、粒子、后处理、渲染分辨率
 */
export const QUALITY_PRESETS: Readonly<Record<QualityTier, QualityPreset>> = {
  low: {
    tier: 'low',
    label: '流畅',
    modelDetail: 'low',
    textureResolution: 256,
    textureAnisotropy: 1,
    foliageDensity: 0.35,
    waterQuality: 'simple',
    maxLights: 2,
    shadowMapSize: 0,
    maxParticles: 40,
    postProcessing: false,
    renderScale: 0.72,
    maxDpr: 1.0,
  },
  medium: {
    tier: 'medium',
    label: '均衡',
    modelDetail: 'medium',
    textureResolution: 512,
    textureAnisotropy: 2,
    foliageDensity: 0.6,
    waterQuality: 'standard',
    maxLights: 3,
    shadowMapSize: 512,
    maxParticles: 90,
    postProcessing: false,
    renderScale: 0.85,
    maxDpr: 1.5,
  },
  high: {
    tier: 'high',
    label: '精致',
    modelDetail: 'high',
    textureResolution: 1024,
    textureAnisotropy: 4,
    foliageDensity: 0.85,
    waterQuality: 'reflective',
    maxLights: 3,
    shadowMapSize: 1024,
    maxParticles: 160,
    postProcessing: true,
    renderScale: 0.95,
    maxDpr: 1.75,
  },
  ultra: {
    tier: 'ultra',
    label: '梦幻',
    modelDetail: 'high',
    textureResolution: 2048,
    textureAnisotropy: 8,
    foliageDensity: 1.0,
    waterQuality: 'reflective',
    maxLights: 4,
    shadowMapSize: 2048,
    maxParticles: 240,
    postProcessing: true,
    renderScale: 1.0,
    maxDpr: 2.0,
  },
};

export const QUALITY_ORDER: readonly QualityTier[] = ['low', 'medium', 'high', 'ultra'];

export function detectRecommendedQuality(params: {
  device: DeviceProfile;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  isSoftwareGl?: boolean;
}): QualityTier {
  if (params.isSoftwareGl) {
    return 'low';
  }
  const cores = params.hardwareConcurrency ?? 4;
  const mem = params.deviceMemoryGb ?? 4;

  if (params.device === 'mobile') {
    if (cores >= 8 && mem >= 6) return 'high';
    if (cores >= 6 && mem >= 4) return 'medium';
    return 'low';
  }

  if (cores >= 8 && mem >= 8) return 'ultra';
  if (cores >= 4 && mem >= 4) return 'high';
  return 'medium';
}

export function stepDownQuality(current: QualityTier): QualityTier {
  const idx = QUALITY_ORDER.indexOf(current);
  if (idx <= 0) return 'low';
  return QUALITY_ORDER[idx - 1];
}
