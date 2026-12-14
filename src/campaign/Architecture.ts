import * as T from 'three'
import type { DestructionCity } from '../levels/DestructionCity'
import { box, dark, light, mesh, metal, steel, texture } from '../utils/mesh'
import type { StageLoader } from './StageLoader'

// Deterministic coastlines, cloud belts and a thin atmospheric rim on the night side.
export function earth(scene: T.Scene) {
  const map = texture(1024, 512, (c) => {
    const pixels = c.createImageData(1024, 512)
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 1024; x++) {
        const u = (x * Math.PI) / 512,
          v = (y * Math.PI) / 512
        const noise = (scale: number) =>
          Math.sin(scale * u + Math.sin(v * 9)) * Math.cos(scale * v * 1.6 + Math.sin(2 * u)) +
          0.5 * Math.sin(3 * scale * u + v * 15)
        const h = noise(5) + 0.42 * noise(13) + 0.23 * noise(32) + 0.1 * noise(121)
        const cloud = Math.max(0, Math.min(1, noise(11) + 0.39 * noise(48) + 0.15 * noise(92) - 0.58))
        const shade = Math.max(0.08, Math.min(1, 0.22 + Math.sin(u + 1.4) * 0.85 + Math.cos(v) * 0.42))
        const land = h > 0.45,
          ice = Math.abs(v - Math.PI / 2) > 1.3
        const pixel = ice
          ? [167, 206, 246]
          : land
            ? [38 + 30 * h, 109 + 21 * h, 114]
            : [10, 52 + h * 18, 143 + 22 * h]
        for (let i = 0; i < 3; i++)
          pixels.data[(x + y * 1024) * 4 + i] = shade * (pixel[i] + cloud * 158) + [0, 6, 22][i]
        pixels.data[(x + y * 1024) * 4 + 3] = 255
      }
    c.putImageData(pixels, 0, 0)
  })
  const world = mesh(
    scene,
    new T.SphereGeometry(36, 64, 36),
    new T.MeshBasicMaterial({ map, fog: false }),
    18,
    15,
    -87,
  )
  world.rotation.z = -0.44
  mesh(
    world,
    new T.SphereGeometry(36.45, 64, 36),
    new T.MeshBasicMaterial({ color: 0x50aaff, side: T.BackSide, fog: false }),
  )
}
export function architecture(s: StageLoader, c: DestructionCity, accent: T.Material) {
  const { zone: z, cp, rig: r, stage } = s
  const white = metal(0xc7e6ff),
    amber = light(0xffad43)
  const p = cp.zone,
    edge = stage.id === 4 ? white : steel
  for (const side of [-1, 1]) {
    if (stage.id === 1) {
      for (let i = 0; i < 4; i++) {
        const z = 14 - i * 11,
          x = side * (p === 0 ? 13 : 17)
        c.fixed([x, 12, z], [1, 24, 2], edge)
        box(r, accent, x - side * 0.54, 12, z, 0.08, 23, 0.19)
        if (p !== 0 && p !== 2) c.fixed([side * 6.5, 25.9, z], [13, 1.9, 2.6], dark)
        box(r, accent, side * 6.5, p === 0 || p === 2 ? 26.91 : 24.91, z, 9, 0.08, 0.42)
        for (const h of [2, 7, 19, 22]) box(r, white, x, h, z, 1.3, 0.36, 2.35)
      }
      if (p === 2) {
        for (let i = 0; i < 4; i++) c.fixed([side * 7, 22 - i * 3, 10 - i * 5], [5, 0.7, 4], white)
      }
    } else if (stage.id === 2) {
      for (let i = 0; i < 6; i++) {
        const x = side * (5 + (p === 1 ? 5 : 0))
        box(r, white, x, 0.026, 21 - i * 8, 0.14, 0.04, 4)
      }
      for (let i = 0; i < 5; i++) {
        c.fixed([side * 27, 10, 21 - i * 10], [2, 20, 4], dark)
        box(r, accent, side * 25.9, 14, 21 - i * 10, 0.22, 9, 1)
      }
      if (p === 3 || p === 4) {
        mesh(r, new T.CylinderGeometry(2, 4, 46, 8), dark, side * 10, 17, -34)
        for (let i = 0; i < 9; i++)
          mesh(r, new T.TorusGeometry(4 + (i % 2), 0.2, 8, 32), accent, side * 10, i * 4, -34).rotation.x =
            1.57
      }
    } else if (stage.id === 3) {
      for (const h of [3, 9, 14, 18]) {
        box(r, dark, side * 29.4, h, 0, 0.9, 1, 59)
        box(r, amber, side * 28.9, h, 0, 0.09, 0.14, 58)
      }
      for (let i = 0; i < 5; i++) {
        const z = 19 - i * 10
        mesh(r, new T.CylinderGeometry(1, 1, 27, 12), dark, side * 27.5, 13.5, z)
        for (const y of [2, 21])
          mesh(r, new T.CylinderGeometry(1.13, 1.13, 0.5, 12), accent, side * 27.5, y, z)
      }
    } else if (stage.id === 4) {
      if (z.foes) {
        for (const [i, h] of [3, 7, 12, 17].entries()) {
          const x = side * (10 + 4 * (i % 2)),
            w = 6 + i * 0.45,
            zz = 17 - i * 11
          c.fixed([x, h, zz], [w, 0.72, 6], white)
          box(r, accent, x, h - 0.19, zz, w + 0.1, 0.09, 6.1)
          mesh(r, new T.CylinderGeometry(1.4, 1.7, 0.25, 6), steel, x, h - 0.46, zz)
        }
      }
    } else if (stage.id === 5) {
      for (let i = 0; i < 6; i++) {
        c.fixed([side * 14, 1, 21 - i * 8], [0.9, 2, 3], edge)
        box(r, accent, side * 14, 2, 21 - i * 8, 0.7, 0.1, 2.6)
      }
      if (p === 1 || p === 6) {
        for (let i = 0; i < 3; i++) c.fixed([side * 18, 11, 12 - i * 14], [15, 22, 0.88], dark)
      }
    }
  }
  if (z.elite || (p === 5 && stage.id === 5)) {
    for (let k = 0; k < 3; k++)
      mesh(r, new T.TorusGeometry(10 + k * 0.26, 0.05, 6, 64), k ? accent : amber, 0, 0.04, 0).rotation.x =
        Math.PI / 2
  }
}
