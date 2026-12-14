import * as T from 'three'
import type { Game } from '../core/Game'
import { box, mesh, glow, metal, light, batch, texture } from '../utils/mesh'
import { prefs } from './Settings'

const palette = [
  0x41f7ee, 0x68d5ff, 0xff681e, 0xffd185, 0x719aff, 0xfa4876, 0xffbf77, 0xff3838, 0xba6aff, 0x94eeff,
]
const sky = [
  0x101d2e, 0x29154e, 0x380e06, 0x89d5ee, 0x050820, 0x370b39, 0x66485f, 0x1b1028, 0x130527, 0x071635,
]
export function orbitalCore(root: T.Group, final = false) {
  const iron = metal(0x17253b, 0.2),
    steel = metal(0x455576, 0.31),
    neon = light(final ? 0x9ffeff : 0x9e76ff),
    frost = light(0xf1ffff)
  mesh(root, new T.IcosahedronGeometry(1.42, 3), iron)
  const fins = new T.Group()
  for (let j = -3; j <= 3; j++) {
    const y = j * 0.34,
      r = Math.sqrt(1.44 ** 2 - y * y)
    for (let i = 0; i < 22; i++) {
      const a = (i * 2 * Math.PI) / 22 + j * 0.21,
        mat = (j + i) % 3 === 0 ? iron : steel
      const plate = box(fins, mat, Math.sin(a) * r, y, Math.cos(a) * r, 0.35, 0.29, 0.12)
      plate.rotation.order = 'YXZ'
      plate.rotation.set(-y * 0.7, a, 0)
    }
    mesh(fins, new T.TorusGeometry(r, 0.014, 4, 72), neon, 0, y + 0.155, 0).rotation.x = 1.57
  }
  root.add(batch(fins))
  mesh(root, new T.SphereGeometry(0.54, 32, 16), frost, 0, 0, 1.43)
  glow(root, 0x49eaff, 0, 0, 1.98, 3, 0.99)
  for (let j = 0; j < 6; j++) {
    const r = 1.66 + j * 0.29,
      ring = new T.Group()
    mesh(ring, new T.TorusGeometry(r, 0.029, 6, 112), j % 2 ? neon : frost)
    for (let i = 0; i < 9; i++) {
      mesh(ring, new T.TorusGeometry(r, 0.069, 6, 10, 0.43), iron).rotation.z = i * 0.698
      mesh(ring, new T.TorusGeometry(r + 0.061, 0.016, 4, 10, 0.28), j % 2 ? frost : neon).rotation.z =
        i * 0.698
    }
    batch(ring)
    ring.name = 'orb' + j
    root.add(ring)
  }
}
export function rotateCore(root: T.Group, time: number, breakup = 0) {
  for (let i = 0; i < 6; i++) {
    const ring = root.getObjectByName('orb' + i)!
    ring.rotation.set(
      0.58 + i * 0.47 + Math.sin(time * 0.27 + i) * 0.42,
      i * 0.57 + time * 0.13,
      time * (i % 2 ? 0.21 : -0.27),
    )
    ring.position.y = breakup * (i % 2 ? 1 : -1) * i * 2
    ring.scale.setScalar(1 + breakup * 0.62)
  }
}
function skyline(parent: T.Group, id: number, opening = false) {
  const map = texture(256, 512, (c) => {
    c.fillStyle = '#111d33'
    c.fillRect(0, 0, 256, 512)
    for (let y = 4; y < 512; y += 9)
      for (let x = 4; x < 256; x += 12) {
        const v = Math.sin(x * 26 + y * 83)
        c.fillStyle = v > 0.81 ? '#ffcb80' : v > 0.55 ? '#8fd6ff' : v > 0.1 ? '#325581' : '#1d2841'
        c.fillRect(x, y, 8, 4)
      }
    for (let x = 0; x < 256; x += 48) {
      c.fillStyle = '#090d17'
      c.fillRect(x, 0, 5, 512)
    }
    c.fillStyle = '#85cdff'
    c.fillRect(2, 0, 2, 512)
  })
  const buildings = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ map }), 120)
  const o = new T.Object3D()
  for (let i = 0; i < 120; i++) {
    const angle = i * 2.4,
      r = 54 + (i % 11) * 4.6,
      w = 5 + (i % 6),
      h = 28 + ((i * 57) % 49)
    o.position.set(Math.sin(angle) * r, (opening ? -38 : -29) + h * 0.5, Math.cos(angle) * r)
    o.rotation.set(0, angle, id === 7 || id === 9 ? Math.sin(i) * 0.24 : 0)
    o.scale.set(w, h, w * 0.83)
    o.updateMatrix()
    buildings.setMatrixAt(i, o.matrix)
  }
  parent.add(buildings)
}
export class EnvironmentArt {
  private group = new T.Group()
  private moving = new T.Group()
  private lamp = new T.PointLight(0x93edff, 120, 26)
  private clock = 0
  private id
  private backdrop?: T.Group
  private satellite?: T.Group
  private shuttle?: T.Group
  constructor(private g: Game) {
    const id = (this.id = g.stage?.stage.id ?? 0)
    if (!id) return
    const scene = g.renderer.scene,
      hue = palette[id - 1],
      lit = light(hue),
      steel = metal([4, 7].includes(id) ? 0xacbace : 0x1a283e, 0.31)
    const deck = this.group,
      rotor = this.moving
    scene.add(deck, rotor, this.lamp)
    this.lamp.position.set(2, 9, 11)
    this.lamp.color.setHex(hue)
    scene.background = new T.Color(sky[id - 1])
    const structure = new T.Group()
    if ([2, 7, 9].includes(id)) skyline(deck, id)
    if ([1, 3, 6, 8].includes(id)) {
      // Ribbed service gantries outside the collision shell.
      for (const s of [-1, 1]) {
        for (let k = -3; k <= 3; k++) {
          const z = k * 9
          box(structure, steel, s * 32, 14, z, 3, 31, 1.8)
          box(structure, lit, s * 30.3, 16, z, 0.2, 17, 0.21)
          for (let j = 0; j < 4; j++) box(structure, steel, s * 34, 4 + j * 6, z, 8, 0.52, 9)
          if (id === 1) {
            for (let j = 0; j < 3; j++)
              mesh(structure, new T.TorusGeometry(2.8, 0.07, 6, 24), lit, s * 34, 3 + 4 * j, z).rotation.x =
                1.57
          } else if (id === 8) {
            for (let j = 0; j < 4; j++)
              mesh(
                structure,
                new T.TorusGeometry(3.1, 0.08, 4, 6),
                lit,
                s * 31,
                4 + j * 6,
                z + (j % 2) * 3,
              ).rotation.y = Math.PI / 2
          } else mesh(structure, new T.CylinderGeometry(1.37, 1.37, 54, 12), steel, s * 35, 13, z)
        }
      }
      for (let i = 0; i < 24; i++) {
        const a = (i * Math.PI) / 12
        const fin = box(rotor, i % 3 ? steel : lit, Math.sin(a) * 9, Math.cos(a) * 9, 0, 1.4, 10, 1)
        fin.rotation.z = -a + 0.23
      }
      for (const r of [4, 5, 13.7, 14]) mesh(rotor, new T.TorusGeometry(r, 0.17, 8, 60), lit)
      rotor.position.set(0, 13, -36)
    } else if (id === 4) {
      for (let j = 0; j < 32; j++) {
        const x = Math.sin(j * 2.4) * 62,
          z = Math.cos(j * 2.4) * 62,
          y = 8 + Math.sin(j * 17) * 12
        mesh(structure, new T.CylinderGeometry(5, 0.4, 13, 6), steel, x, y, z)
        mesh(structure, new T.CylinderGeometry(5.2, 5.2, 0.3, 12), lit, x, y + 6, z)
        for (let k = 0; k < 4; k++)
          box(structure, steel, x + Math.sin(k * 3) * 2, y + 10, z + Math.cos(k * 3) * 2, 1.8, 7 + k * 3, 2)
      }
      box(rotor, steel, 0, 0, 0, 8, 1, 1, 0.3)
      box(rotor, lit, 0, 0, 0.55, 5, 0.2, 0.2)
    } else {
      const count = id === 10 ? 6 : id === 9 ? 10 : 4
      for (let j = 0; j < count; j++) {
        const r = 43 + j * 3
        const t = mesh(rotor, new T.TorusGeometry(r, j % 2 ? 0.11 : 0.54, 6, 112), j % 2 ? lit : steel)
        t.rotation.set(j * 0.7, j * 0.41, 0.18)
      }
      for (let j = 0; j < 40; j++) {
        const a = j * 2.4
        const x = Math.sin(a) * 52,
          z = Math.cos(a) * 52
        const tile = box(
          structure,
          j % 4 === 0 ? lit : steel,
          x,
          Math.sin(j * 5) * 34 + 10,
          z,
          1,
          2 + (j % 9),
          2,
        )
        tile.rotation.set(j * 0.68, a, j * 0.47)
      }
      rotor.position.y = 14
    }
    batch(structure)
    deck.add(structure)
    batch(rotor)
    if (id === 1 || id === 10) {
      const bg = (this.backdrop = new T.Group()),
        orb = (this.satellite = new T.Group()),
        jet = (this.shuttle = new T.Group())
      skyline(bg, 2, true)
      orb.position.set(0, 11, -15)
      orb.scale.setScalar(3)
      orbitalCore(orb, id === 10)
      box(jet, steel, 0, 0, 0, 5, 0.72, 1.2, 0.2)
      box(jet, lit, 0, 0, 0.61, 4, 0.16, 0.14)
      bg.add(orb, jet)
      bg.position.y = 100
      bg.visible = false
      scene.add(bg)
    }
  }
  animate(dt: number) {
    if (!this.id) return
    const t = (this.clock += dt)
    this.group.visible = prefs.detail > 0
    this.moving.visible = this.group.visible && this.g.presentation.pipeline.quality > 0
    this.lamp.visible = prefs.effects && this.g.presentation.pipeline.quality > 0
    if (this.id === 1) this.lamp.position.set(2, 9, 11)
    this.lamp.intensity = 86 + Math.sin(t * 2) * 14 + (this.g.battle?.engaged && prefs.flash ? 50 : 0)
    if (this.id === 4) this.moving.position.set(Math.sin(t * 0.2) * 46, 17 + Math.sin(t) * 2, -42)
    else this.moving.rotation.z = t * (this.id === 6 ? 0.64 : this.id >= 9 ? 0.038 : 0.16)
    if (this.backdrop) this.backdrop.visible = false
  }
  cinematic(opening: boolean, ending: boolean, u: number) {
    const bg = this.backdrop,
      orb = this.satellite,
      jet = this.shuttle
    if (!bg || !orb || !jet) return
    const g = this.g,
      cam = g.view.camera
    if ((opening && u < 1 / 3) || (ending && u < 0.34)) {
      bg.visible = true
      jet.position.set(-28 + u * 185, 7 + Math.sin(u * 30) * 4, 7)
      rotateCore(orb, this.clock, ending ? Math.min(1, u * 4) : 0)
      orb.scale.setScalar(ending ? Math.max(0.1, 3 - u * 9) : 3)
      cam.position.set(26 * Math.cos(u * 12), 115 + Math.sin(u * 16) * 5, 30 - u * 72)
      cam.lookAt(0, 110, -15)
    } else if (opening) {
      const k = (u - 1 / 3) * 1.5
      cam.position.set(Math.sin(k * 7) * 3, 2.3 + Math.cos(k * 6), 14 + k * 3.5)
      cam.lookAt(0, 1.35, 20)
      const lift = Math.sin(Math.max(0, k - 0.2) * Math.PI * 1.25)
      for (const o of g.physics.objects) o.model.position.y += lift * (2 + (o.body.id % 4))
      this.lamp.position.set(1, 4, 18)
      this.lamp.intensity = 180 + Math.max(0, lift) * 180
    }
  }
}
