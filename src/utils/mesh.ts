import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const metal = (color: number, roughness = 0.44) =>
  new T.MeshStandardMaterial({ color, roughness, metalness: 0.48 })
export const light = (color: number) => new T.MeshBasicMaterial({ color })
export const dark = metal(0x101925),
  steel = metal(0x435469),
  trim = metal(0x889cb1)
export const cyan = light(0x59faff),
  violet = light(0xbc83ff),
  ice = light(0xe1fcff)

export function mesh<M extends T.Material>(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  mat: M,
  x = 0,
  y = 0,
  z = 0,
) {
  const part = new T.Mesh(geo, mat)
  part.position.set(x, y, z)
  parent.add(part)
  return part
}
export function box(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  return mesh(parent, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), mat, x, y, z)
}

// Batch rigid details once, keeping moving joints in separate groups.
export function batch(group: T.Group) {
  group.updateWorldMatrix(true, true)
  const inverse = group.matrixWorld.clone().invert()
  const parts = new Map<T.Material, T.BufferGeometry[]>()
  group.traverse((child) => {
    if (!(child instanceof T.Mesh)) return
    const geo = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone()
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, child.matrixWorld))
    if (!parts.has(child.material)) parts.set(child.material, [])
    parts.get(child.material)!.push(geo)
    child.geometry.dispose()
  })
  group.clear()
  parts.forEach((geos, mat) => {
    const m = mesh(group, mergeGeometries(geos), mat)
    m.castShadow = m.receiveShadow = mat instanceof T.MeshStandardMaterial
    geos.forEach((g) => g.dispose())
  })
  return group
}

export function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

const halo = texture(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [t, a] of [
    [0, 1],
    [0.12, 0.65],
    [0.32, 0.25],
    [0.65, 0.06],
    [1, 0],
  ])
    g.addColorStop(t, `rgba(255,255,255,${a})`)
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
})
export function glow(
  parent: T.Object3D,
  color: number,
  x: number,
  y: number,
  z: number,
  size: number,
  opacity = 0.5,
) {
  const s = new T.Sprite(
    new T.SpriteMaterial({ map: halo, color, blending: T.AdditiveBlending, opacity, depthWrite: false }),
  )
  s.position.set(x, y, z)
  s.scale.setScalar(size)
  parent.add(s)
  return s
}
