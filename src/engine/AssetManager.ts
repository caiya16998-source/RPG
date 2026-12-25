import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type {
  AssetManifest,
  ModelAssetManifestEntry,
  RealmId,
} from '../data/types.ts';
import { DEFAULT_ASSET_MANIFEST, cloneAssetManifest } from './AssetManifest.ts';
export { DEFAULT_ASSET_MANIFEST };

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
  const instancedMeshes = new Set<THREE.InstancedMesh>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      instancedMeshes.add(obj as THREE.InstancedMesh);
    }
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

  for (const inst of instancedMeshes) {
    if (typeof inst.dispose === 'function') {
      inst.dispose();
    }
  }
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

const cloneManifest = cloneAssetManifest;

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
