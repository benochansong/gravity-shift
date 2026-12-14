import * as T from 'three'

// One owner per renderer. A despawned unit may still share its mesh with a live clone.
export class AssetManager {
  private templates = new Map<string, T.Group>()
  private warnings = new Set<string>()
  instance(key: string, build: () => T.Group, fallback: () => T.Group) {
    let asset = this.templates.get(key)
    if (!asset) {
      try {
        asset = build()
      } catch (error) {
        if (!this.warnings.has(key)) console.warn('Model fallback', key, error)
        this.warnings.add(key)
        asset = fallback()
      }
      this.templates.set(key, asset)
    }
    return asset.clone()
  }
  dispose(scene: T.Scene) {
    const objects = new Set<T.Object3D>(),
      materials = new Set<T.Material>(),
      geometry = new Set<T.BufferGeometry>(),
      textures = new Set<T.Texture>()
    const visit = (obj: T.Object3D) => {
      if (objects.has(obj)) return
      objects.add(obj)
      if (obj instanceof T.Light || obj instanceof T.InstancedMesh) obj.dispose()
      if (
        obj instanceof T.Mesh ||
        obj instanceof T.Sprite ||
        obj instanceof T.Points ||
        obj instanceof T.Line
      ) {
        geometry.add(obj.geometry)
        for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(m)
      }
    }
    scene.traverse(visit)
    for (const t of this.templates.values()) t.traverse(visit)
    for (const geo of geometry) geo.dispose()
    for (const m of materials) {
      for (const v of Object.values(m)) if (v instanceof T.Texture) textures.add(v)
      m.dispose()
    }
    for (const map of textures) map.dispose()
    scene.clear()
    this.templates.clear()
  }
}
