import * as THREE from 'three';
import { disposeObject3DResources } from '../AssetManager.ts';

export type SceneLayerName =
  | 'environment'
  | 'terrain'
  | 'water'
  | 'structures'
  | 'foliage'
  | 'props'
  | 'explorer';

export interface SceneDisposeStats {
  disposedGeometries: number;
  disposedMaterials: number;
  disposedTextures: number;
}

/**
 * 场景容器与分层管理器：统一组织地形、水面、建筑、植被、道具与探索实体，
 * 确保卸载时完整清理全部子节点与 GPU 资源。
 */
export class SceneManager {
  public readonly scene: THREE.Scene;
  private readonly layers = new Map<SceneLayerName, THREE.Group>();

  constructor() {
    this.scene = new THREE.Scene();
    const layerNames: SceneLayerName[] = [
      'environment',
      'terrain',
      'water',
      'structures',
      'foliage',
      'props',
      'explorer',
    ];
    for (const name of layerNames) {
      const group = new THREE.Group();
      group.name = `layer_${name}`;
      this.layers.set(name, group);
      this.scene.add(group);
    }
  }

  getLayer(name: SceneLayerName): THREE.Group {
    const group = this.layers.get(name);
    if (!group) {
      throw new Error(`未知的场景层级: ${name}`);
    }
    return group;
  }

  addToLayer(name: SceneLayerName, object: THREE.Object3D): void {
    this.getLayer(name).add(object);
  }

  clearLayer(name: SceneLayerName): SceneDisposeStats {
    const group = this.getLayer(name);
    const stats = disposeObject3DResources(group);
    group.clear();
    return stats;
  }

  disposeAllContent(): SceneDisposeStats {
    let disposedGeometries = 0;
    let disposedMaterials = 0;
    let disposedTextures = 0;

    for (const group of this.layers.values()) {
      const stats = disposeObject3DResources(group);
      disposedGeometries += stats.disposedGeometries;
      disposedMaterials += stats.disposedMaterials;
      disposedTextures += stats.disposedTextures;
      group.clear();
    }

    this.scene.fog = null;
    this.scene.background = null;
    this.scene.environment = null;

    return { disposedGeometries, disposedMaterials, disposedTextures };
  }
}
