import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type {
  AssetManifest,
  ModelAssetManifestEntry,
  RealmId,
} from '../data/types.ts';

export type AssetScope = 'global' | RealmId;

export interface LoadedModelAsset {
  readonly key: string;
  readonly scope: AssetScope;
  readonly source: 'glb' | 'procedural';
  readonly scene: THREE.Object3D;
  readonly animations: THREE.AnimationClip[];
}

export interface ProceduralModelResult {
  scene: THREE.Object3D;
  animations?: THREE.AnimationClip[];
}

export type ProceduralModelFactory = () => ProceduralModelResult;

export interface ReleaseScopeStats {
  scope: AssetScope;
  releasedModels: number;
  releasedTextures: number;
  disposedGeometries: number;
  disposedMaterials: number;
  disposedTextures: number;
}

interface CachedModelTemplate {
  entry: ModelAssetManifestEntry;
  source: 'glb' | 'procedural';
  scene: THREE.Object3D;
  animations: THREE.AnimationClip[];
}

interface CachedTextureRecord {
  scope: AssetScope;
  texture: THREE.Texture;
}

const MATERIAL_TEXTURE_SLOTS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
  'clearcoatMap',
  'clearcoatNormalMap',
  'clearcoatRoughnessMap',
] as const;

export function disposeObject3DResources(root: THREE.Object3D): {
  disposedGeometries: number;
  disposedMaterials: number;
  disposedTextures: number;
} {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      geometries.add(mesh.geometry);
    }

    const rawMaterial = mesh.material;
    const matList = Array.isArray(rawMaterial)
      ? rawMaterial
      : rawMaterial
        ? [rawMaterial]
        : [];

    for (const mat of matList) {
      materials.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const slot of MATERIAL_TEXTURE_SLOTS) {
        const tex = record[slot];
        if (tex && typeof (tex as THREE.Texture).dispose === 'function') {
          textures.add(tex as THREE.Texture);
        }
      }
    }
  });

  for (const tex of textures) {
    tex.dispose();
  }
  for (const mat of materials) {
    mat.dispose();
  }
  for (const geo of geometries) {
    geo.dispose();
  }

  return {
    disposedGeometries: geometries.size,
    disposedMaterials: materials.size,
    disposedTextures: textures.size,
  };
}

function hasSkinnedMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      found = true;
    }
  });
  return found;
}

/**
 * 内置离线资源清单兜底副本（与 public/assets/manifest.json 保持一致）：
 * - 所有模型与音频 externalEnabled 均为 false，核心玩法 100% 依赖本地程序化构建器与 Web Audio 合成；
 * - 当浏览器断网或服务器不可用导致 /assets/manifest.json 拉取失败时，仍可零阻塞启动游戏。
 */
export const DEFAULT_ASSET_MANIFEST: AssetManifest = {
  manifestVersion: '0.2.0',
  models: [
    {
      key: 'hero_base',
      scope: 'global',
      category: 'hero',
      glbUrl: '/assets/models/hero/hero_boy_sword_shield.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_hero_boy',
      scale: 1.0,
      maxTrianglesBudget: 10000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 'enemy_lake_bubble_sprite',
      scope: 'lake_secret',
      category: 'enemy',
      glbUrl: '/assets/models/lake_secret/lake_bubble_sprite.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_lake_bubble_sprite',
      scale: 1.0,
      maxTrianglesBudget: 4500,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's01_mon_001',
      scope: 'lake_secret',
      category: 'enemy',
      glbUrl: '/assets/models/lake_secret/s01_mon_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s01_mon_001',
      scale: 1.0,
      maxTrianglesBudget: 2500,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's01_mon_002',
      scope: 'lake_secret',
      category: 'enemy',
      glbUrl: '/assets/models/lake_secret/s01_mon_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s01_mon_002',
      scale: 1.0,
      maxTrianglesBudget: 3000,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's01_mon_003',
      scope: 'lake_secret',
      category: 'enemy',
      glbUrl: '/assets/models/lake_secret/s01_mon_003.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s01_mon_003',
      scale: 1.0,
      maxTrianglesBudget: 3600,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's01_elite_001',
      scope: 'lake_secret',
      category: 'enemy',
      glbUrl: '/assets/models/lake_secret/s01_elite_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s01_elite_001',
      scale: 1.0,
      maxTrianglesBudget: 6000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 's01_elite_002',
      scope: 'lake_secret',
      category: 'enemy',
      glbUrl: '/assets/models/lake_secret/s01_elite_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s01_elite_002',
      scale: 1.0,
      maxTrianglesBudget: 6200,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 'boss_deep_lake_croc',
      scope: 'lake_secret',
      category: 'boss',
      glbUrl: '/assets/models/lake_secret/deep_lake_crocodile.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_deep_lake_croc',
      scale: 1.0,
      maxTrianglesBudget: 16000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 's02_mon_001',
      scope: 'whisper_meadow',
      category: 'enemy',
      glbUrl: '/assets/models/heavenfall_valley/s02_mon_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s02_mon_001',
      scale: 1.0,
      maxTrianglesBudget: 3800,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's02_mon_002',
      scope: 'whisper_meadow',
      category: 'enemy',
      glbUrl: '/assets/models/heavenfall_valley/s02_mon_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s02_mon_002',
      scale: 1.0,
      maxTrianglesBudget: 3200,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's02_mon_003',
      scope: 'whisper_meadow',
      category: 'enemy',
      glbUrl: '/assets/models/heavenfall_valley/s02_mon_003.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s02_mon_003',
      scale: 1.0,
      maxTrianglesBudget: 4200,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's02_elite_001',
      scope: 'whisper_meadow',
      category: 'enemy',
      glbUrl: '/assets/models/heavenfall_valley/s02_elite_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s02_elite_001',
      scale: 1.0,
      maxTrianglesBudget: 7200,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 's02_elite_002',
      scope: 'whisper_meadow',
      category: 'enemy',
      glbUrl: '/assets/models/heavenfall_valley/s02_elite_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s02_elite_002',
      scale: 1.0,
      maxTrianglesBudget: 7000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 'boss_waterfall_water_wyrm',
      scope: 'whisper_meadow',
      category: 'boss',
      glbUrl: '/assets/models/heavenfall_valley/waterfall_water_wyrm.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_waterfall_water_wyrm',
      scale: 1.0,
      maxTrianglesBudget: 18000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 's03_mon_001',
      scope: 'crystal_grove',
      category: 'enemy',
      glbUrl: '/assets/models/crystal_dew_forest/s03_mon_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s03_mon_001',
      scale: 1.0,
      maxTrianglesBudget: 4400,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's03_mon_002',
      scope: 'crystal_grove',
      category: 'enemy',
      glbUrl: '/assets/models/crystal_dew_forest/s03_mon_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s03_mon_002',
      scale: 1.0,
      maxTrianglesBudget: 4200,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's03_mon_003',
      scope: 'crystal_grove',
      category: 'enemy',
      glbUrl: '/assets/models/crystal_dew_forest/s03_mon_003.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s03_mon_003',
      scale: 1.0,
      maxTrianglesBudget: 3800,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's03_elite_001',
      scope: 'crystal_grove',
      category: 'enemy',
      glbUrl: '/assets/models/crystal_dew_forest/s03_elite_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s03_elite_001',
      scale: 1.0,
      maxTrianglesBudget: 7000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 's03_elite_002',
      scope: 'crystal_grove',
      category: 'enemy',
      glbUrl: '/assets/models/crystal_dew_forest/s03_elite_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s03_elite_002',
      scale: 1.0,
      maxTrianglesBudget: 7800,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 'boss_ancient_treant_guardian',
      scope: 'crystal_grove',
      category: 'boss',
      glbUrl: '/assets/models/crystal_dew_forest/ancient_treant_guardian.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_ancient_treant_guardian',
      scale: 1.0,
      maxTrianglesBudget: 20000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 's04_mon_001',
      scope: 'amber_canyon',
      category: 'enemy',
      glbUrl: '/assets/models/amber_canyon/s04_mon_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s04_mon_001',
      scale: 1.0,
      maxTrianglesBudget: 3800,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's04_mon_002',
      scope: 'amber_canyon',
      category: 'enemy',
      glbUrl: '/assets/models/amber_canyon/s04_mon_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s04_mon_002',
      scale: 1.0,
      maxTrianglesBudget: 4200,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's04_mon_003',
      scope: 'amber_canyon',
      category: 'enemy',
      glbUrl: '/assets/models/amber_canyon/s04_mon_003.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s04_mon_003',
      scale: 1.0,
      maxTrianglesBudget: 3400,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's04_elite_001',
      scope: 'amber_canyon',
      category: 'enemy',
      glbUrl: '/assets/models/amber_canyon/s04_elite_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s04_elite_001',
      scale: 1.0,
      maxTrianglesBudget: 7200,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 's04_elite_002',
      scope: 'amber_canyon',
      category: 'enemy',
      glbUrl: '/assets/models/amber_canyon/s04_elite_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s04_elite_002',
      scale: 1.0,
      maxTrianglesBudget: 6800,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 'boss_amber_rock_drake',
      scope: 'amber_canyon',
      category: 'boss',
      glbUrl: '/assets/models/amber_canyon/amber_rock_drake.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_amber_rock_drake',
      scale: 1.0,
      maxTrianglesBudget: 22000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 's05_mon_001',
      scope: 'frost_mirror',
      category: 'enemy',
      glbUrl: '/assets/models/ice_kingdom/s05_mon_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s05_mon_001',
      scale: 1.0,
      maxTrianglesBudget: 2700,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's05_mon_002',
      scope: 'frost_mirror',
      category: 'enemy',
      glbUrl: '/assets/models/ice_kingdom/s05_mon_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s05_mon_002',
      scale: 1.0,
      maxTrianglesBudget: 3400,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's05_mon_003',
      scope: 'frost_mirror',
      category: 'enemy',
      glbUrl: '/assets/models/ice_kingdom/s05_mon_003.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s05_mon_003',
      scale: 1.0,
      maxTrianglesBudget: 4200,
      maxTextureSizeBudget: 512,
    },
    {
      key: 's05_elite_001',
      scope: 'frost_mirror',
      category: 'enemy',
      glbUrl: '/assets/models/ice_kingdom/s05_elite_001.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s05_elite_001',
      scale: 1.0,
      maxTrianglesBudget: 7400,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 's05_elite_002',
      scope: 'frost_mirror',
      category: 'enemy',
      glbUrl: '/assets/models/ice_kingdom/s05_elite_002.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_s05_elite_002',
      scale: 1.0,
      maxTrianglesBudget: 6800,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 'boss_glacier_yeti_lord',
      scope: 'frost_mirror',
      category: 'boss',
      glbUrl: '/assets/models/ice_kingdom/glacier_yeti_lord.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_glacier_yeti_lord',
      scale: 1.0,
      maxTrianglesBudget: 32000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 'prop_lake_wooden_bridge',
      scope: 'lake_secret',
      category: 'prop',
      glbUrl: '/assets/models/lake_secret/wooden_bridge.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_wooden_bridge',
      scale: 1.0,
      maxTrianglesBudget: 3000,
      maxTextureSizeBudget: 1024,
    },
    {
      key: 'prop_fairy_tree',
      scope: 'lake_secret',
      category: 'environment',
      glbUrl: '/assets/models/lake_secret/fairy_tree.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_fairy_tree',
      scale: 1.0,
      maxTrianglesBudget: 2500,
      maxTextureSizeBudget: 512,
    },
    {
      key: 'prop_realm_portal',
      scope: 'global',
      category: 'prop',
      glbUrl: '/assets/models/common/realm_portal.glb',
      externalEnabled: false,
      proceduralFallbackKey: 'procedural_realm_portal',
      scale: 1.0,
      maxTrianglesBudget: 3500,
      maxTextureSizeBudget: 1024,
    },
  ],
  audio: [
    {
      key: 'bgm_lake_secret',
      scope: 'lake_secret',
      category: 'bgm',
      url: '/assets/audio/bgm/lake_secret.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_bgm_lake_secret',
      loop: true,
    },
    {
      key: 'bgm_boss_deep_lake_croc',
      scope: 'lake_secret',
      category: 'boss_bgm',
      url: '/assets/audio/bgm/boss_deep_lake_croc.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_bgm_boss_deep_lake_croc',
      loop: true,
    },
    {
      key: 'sfx_sword_swing',
      scope: 'global',
      category: 'sfx',
      url: '/assets/audio/sfx/sword_swing.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_sword_swing',
      loop: false,
    },
    {
      key: 'sfx_heavy_charge',
      scope: 'global',
      category: 'sfx',
      url: '/assets/audio/sfx/heavy_charge.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_heavy_charge',
      loop: false,
    },
    {
      key: 'sfx_heavy_release',
      scope: 'global',
      category: 'sfx',
      url: '/assets/audio/sfx/heavy_release.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_heavy_release',
      loop: false,
    },
    {
      key: 'sfx_sword_hit',
      scope: 'global',
      category: 'sfx',
      url: '/assets/audio/sfx/sword_hit.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_sword_hit',
      loop: false,
    },
    {
      key: 'sfx_shield_block',
      scope: 'global',
      category: 'sfx',
      url: '/assets/audio/sfx/shield_block.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_shield_block',
      loop: false,
    },
    {
      key: 'sfx_player_hit',
      scope: 'global',
      category: 'sfx',
      url: '/assets/audio/sfx/player_hit.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_player_hit',
      loop: false,
    },
    {
      key: 'sfx_dodge_whoosh',
      scope: 'global',
      category: 'sfx',
      url: '/assets/audio/sfx/dodge_whoosh.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_dodge_whoosh',
      loop: false,
    },
    {
      key: 'sfx_boss_awakening',
      scope: 'lake_secret',
      category: 'sfx',
      url: '/assets/audio/sfx/boss_awakening.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_boss_awakening',
      loop: false,
    },
    {
      key: 'sfx_boss_bite',
      scope: 'lake_secret',
      category: 'sfx',
      url: '/assets/audio/sfx/boss_bite.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_boss_bite',
      loop: false,
    },
    {
      key: 'sfx_boss_tail_sweep',
      scope: 'lake_secret',
      category: 'sfx',
      url: '/assets/audio/sfx/boss_tail_sweep.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_boss_tail_sweep',
      loop: false,
    },
    {
      key: 'sfx_boss_water_wave',
      scope: 'lake_secret',
      category: 'sfx',
      url: '/assets/audio/sfx/boss_water_wave.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_boss_water_wave',
      loop: false,
    },
    {
      key: 'sfx_boss_hit',
      scope: 'lake_secret',
      category: 'sfx',
      url: '/assets/audio/sfx/boss_hit.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_boss_hit',
      loop: false,
    },
    {
      key: 'sfx_boss_roar',
      scope: 'lake_secret',
      category: 'sfx',
      url: '/assets/audio/sfx/boss_roar.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_boss_roar',
      loop: false,
    },
    {
      key: 'sfx_boss_death',
      scope: 'lake_secret',
      category: 'sfx',
      url: '/assets/audio/sfx/boss_death.ogg',
      externalEnabled: false,
      proceduralSynthKey: 'synth_sfx_boss_death',
      loop: false,
    },
  ],
};

function cloneManifest(manifest: AssetManifest): AssetManifest {
  return {
    manifestVersion: manifest.manifestVersion,
    models: manifest.models.map((item) => ({ ...item })),
    audio: manifest.audio.map((item) => ({ ...item })),
  };
}

/**
 * 统一资源与 GLB 管理器：
 * 1. 优先支持单文件 glTF 2.0 Binary (.glb) 加载（含骨骼动画克隆与阴影配置）；
 * 2. 当外部 GLB 尚未启用或加载失败时，自动平滑回退到已注册的程序化 3D 构建器（零 404）；
 * 3. 按作用域（global / realmId）缓存与显式 dispose 释放 GPU 资源，支撑十区域独立加载切换。
 */
export class AssetManager {
  private readonly loadingManager: THREE.LoadingManager;
  private readonly gltfLoader: GLTFLoader;
  private readonly textureLoader: THREE.TextureLoader;
  private readonly modelEntries = new Map<string, ModelAssetManifestEntry>();
  private readonly modelCache = new Map<string, CachedModelTemplate>();
  private readonly textureCache = new Map<string, CachedTextureRecord>();
  private readonly proceduralFactories = new Map<string, ProceduralModelFactory>();
  private manifest: AssetManifest | null = null;

  constructor(options?: {
    loadingManager?: THREE.LoadingManager;
    gltfLoader?: GLTFLoader;
    textureLoader?: THREE.TextureLoader;
  }) {
    this.loadingManager = options?.loadingManager ?? new THREE.LoadingManager();
    this.gltfLoader = options?.gltfLoader ?? new GLTFLoader(this.loadingManager);
    this.textureLoader = options?.textureLoader ?? new THREE.TextureLoader(this.loadingManager);
  }

  setManifest(manifest: AssetManifest): void {
    this.manifest = manifest;
    this.modelEntries.clear();
    for (const model of manifest.models) {
      this.modelEntries.set(model.key, model);
    }
  }

  getManifest(): AssetManifest | null {
    return this.manifest;
  }

  /**
   * 加载同源静态资源清单；断网、超时或接口不可用时自动平滑回退内置离线清单，绝不阻塞游戏启动。
   */
  async loadManifest(url = '/assets/manifest.json'): Promise<AssetManifest> {
    try {
      const response = await fetch(url, { cache: 'default' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const parsed = (await response.json()) as AssetManifest;
      if (!parsed || !Array.isArray(parsed.models) || !Array.isArray(parsed.audio)) {
        throw new Error('资源清单格式无效');
      }
      this.setManifest(parsed);
      return parsed;
    } catch {
      const fallback = cloneManifest(DEFAULT_ASSET_MANIFEST);
      this.setManifest(fallback);
      return fallback;
    }
  }

  registerProceduralModel(key: string, factory: ProceduralModelFactory): void {
    this.proceduralFactories.set(key, factory);
  }

  hasProceduralModel(key: string): boolean {
    return this.proceduralFactories.has(key);
  }

  registerScopedTexture(key: string, scope: AssetScope, texture: THREE.Texture): THREE.Texture {
    const existing = this.textureCache.get(key);
    if (existing && existing.texture !== texture) {
      existing.texture.dispose();
    }
    this.textureCache.set(key, { scope, texture });
    return texture;
  }

  async loadTexture(
    key: string,
    url: string,
    scope: AssetScope,
    options?: { colorSpace?: THREE.ColorSpace; anisotropy?: number },
  ): Promise<THREE.Texture> {
    const cached = this.textureCache.get(key);
    if (cached) {
      return cached.texture;
    }

    const texture = await new Promise<THREE.Texture>((resolve, reject) => {
      this.textureLoader.load(url, resolve, undefined, reject);
    });

    if (options?.colorSpace) {
      texture.colorSpace = options.colorSpace;
    }
    if (options?.anisotropy !== undefined) {
      texture.anisotropy = options.anisotropy;
    }

    this.textureCache.set(key, { scope, texture });
    return texture;
  }

  async loadModel(key: string): Promise<LoadedModelAsset> {
    const existing = this.modelCache.get(key);
    if (existing) {
      return this.instantiateFromTemplate(existing);
    }

    const entry = this.modelEntries.get(key);
    if (!entry) {
      throw new Error(`未在资源清单中找到模型配置: ${key}`);
    }

    if (entry.externalEnabled && entry.glbUrl) {
      try {
        const gltf = await this.loadGlbWithTimeout(entry.glbUrl, 20_000);
        const normalized = this.normalizeGlbRoot(gltf.scene, entry.scale);
        const template: CachedModelTemplate = {
          entry,
          source: 'glb',
          scene: normalized,
          animations: gltf.animations ?? [],
        };
        this.modelCache.set(key, template);
        return this.instantiateFromTemplate(template);
      } catch (err) {
        console.warn(`[AssetManager] 外部 GLB 加载失败，自动切换程序化兜底 (${key}):`, err);
      }
    }

    const factory = this.proceduralFactories.get(entry.proceduralFallbackKey);
    if (!factory) {
      throw new Error(
        `模型 ${key} 未启用外部 GLB 且未注册程序化兜底构建器 (${entry.proceduralFallbackKey})`,
      );
    }

    const built = factory();
    if (entry.scale !== 1) {
      built.scene.scale.multiplyScalar(entry.scale);
    }

    const template: CachedModelTemplate = {
      entry,
      source: 'procedural',
      scene: built.scene,
      animations: built.animations ?? [],
    };
    this.modelCache.set(key, template);
    return this.instantiateFromTemplate(template);
  }

  async preloadScope(scope: AssetScope): Promise<LoadedModelAsset[]> {
    const entries = Array.from(this.modelEntries.values()).filter(
      (entry) => entry.scope === scope,
    );
    return Promise.all(entries.map((entry) => this.loadModel(entry.key)));
  }

  getCachedModelCount(scope?: AssetScope): number {
    if (!scope) return this.modelCache.size;
    let count = 0;
    for (const template of this.modelCache.values()) {
      if (template.entry.scope === scope) count += 1;
    }
    return count;
  }

  /**
   * 区域切换时严格释放对应作用域的几何体、材质与贴图，防止显存泄漏
   */
  releaseScope(scope: AssetScope): ReleaseScopeStats {
    let releasedModels = 0;
    let releasedTextures = 0;
    let disposedGeometries = 0;
    let disposedMaterials = 0;
    let disposedTextures = 0;

    for (const [key, template] of this.modelCache.entries()) {
      if (template.entry.scope === scope) {
        const stats = disposeObject3DResources(template.scene);
        disposedGeometries += stats.disposedGeometries;
        disposedMaterials += stats.disposedMaterials;
        disposedTextures += stats.disposedTextures;
        this.modelCache.delete(key);
        releasedModels += 1;
      }
    }

    for (const [key, record] of this.textureCache.entries()) {
      if (record.scope === scope) {
        record.texture.dispose();
        this.textureCache.delete(key);
        releasedTextures += 1;
        disposedTextures += 1;
      }
    }

    return {
      scope,
      releasedModels,
      releasedTextures,
      disposedGeometries,
      disposedMaterials,
      disposedTextures,
    };
  }

  disposeAll(): void {
    const scopes = new Set<AssetScope>();
    for (const template of this.modelCache.values()) {
      scopes.add(template.entry.scope);
    }
    for (const record of this.textureCache.values()) {
      scopes.add(record.scope);
    }
    for (const scope of scopes) {
      this.releaseScope(scope);
    }
  }

  private instantiateFromTemplate(template: CachedModelTemplate): LoadedModelAsset {
    const clonedScene = hasSkinnedMesh(template.scene)
      ? SkeletonUtils.clone(template.scene)
      : template.scene.clone(true);

    return {
      key: template.entry.key,
      scope: template.entry.scope,
      source: template.source,
      scene: clonedScene,
      animations: template.animations.map((clip) => clip.clone()),
    };
  }

  private normalizeGlbRoot(root: THREE.Object3D, scale: number): THREE.Object3D {
    root.scale.setScalar(scale);
    root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    return root;
  }

  private loadGlbWithTimeout(url: string, timeoutMs: number): Promise<GLTF> {
    return new Promise<GLTF>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error(`GLB 加载超时: ${url}`));
        }
      }, timeoutMs);

      this.gltfLoader.load(
        url,
        (gltf) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(gltf);
          }
        },
        undefined,
        (err) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        },
      );
    });
  }
}
