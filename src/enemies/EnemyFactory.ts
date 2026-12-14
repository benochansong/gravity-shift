import { enemyArmor } from '../presentation/Armor'
import * as T from 'three'
import { Body, Sphere } from 'cannon-es'
import { batch, box, metal, light, mesh, steel, trim, dark, glow } from '../utils/mesh'
import { types, type Kind } from './EnemyConfig'
import { EnemyBase } from './EnemyBase'
import type { EnemyManager } from './EnemyManager'
function fallback(kind: Kind) {
  const unit = new T.Group(),
    lamp = new T.MeshBasicMaterial({ color: types[kind].color })
  mesh(unit, new T.OctahedronGeometry(0.8), lamp).name = 'rotor'
  mesh(unit, new T.SphereGeometry(0.15, 6, 4), light(0xffffff), 0, 0, 0.65).name = 'core'
  mesh(unit, new T.OctahedronGeometry(0.8), lamp).name = 'far'
  for (let i = 0; i < 4; i++)
    box(unit, steel, ((i % 2) - 0.5) * 0.92, i < 2 ? 0.33 : -0.33, 0, 0.28, 0.4, 0.31).name = 'plate' + i
  unit.scale.setScalar(types[kind].radius)
  return unit
}
function model(kind: Kind, elite: boolean) {
  const root = new T.Group(),
    hull = new T.Group(),
    rotor = new T.Group()
  const heavy = kind === 'Guardian',
    drone = kind === 'Drone',
    anchor = kind === 'Anchor',
    swift = kind === 'Assassin'
  const paint = swift
    ? metal(0x512388)
    : kind === 'Controller'
      ? metal(0x7460c2)
      : heavy
        ? metal(0xa53527)
        : steel
  const color = types[kind].color,
    lamp = light(color)
  const w = heavy ? 0.93 : swift ? 0.44 : 0.63
  box(hull, paint, 0, 0.16, 0, w, 0.63, 0.48, 0.1)
  box(hull, dark, 0, 0.63, 0, 0.47, 0.42, 0.43, 0.08)
  box(hull, lamp, 0, 0.66, 0.224, 0.4, 0.076, 0.04)
  box(hull, trim, 0, 0.5, 0.17, 0.19, 0.07, 0.17)
  box(hull, dark, 0, -0.2, 0, w * 0.75, 0.23, 0.42, 0.04)
  const core = mesh(root, new T.OctahedronGeometry(heavy || drone ? 0.23 : 0.13), lamp, 0, 0.19, 0.28)
  core.name = 'core'
  glow(root, color, 0, 0.2, 0.37, 1.7, 0.62)
  for (const s of [-1, 1]) {
    if (!drone && !anchor) {
      const leg = new T.Group()
      box(leg, dark, 0, -0.27, 0, w * 0.4, 0.55, 0.27, 0.04)
      box(leg, paint, 0, -0.5, 0.06, w * 0.44, 0.34, 0.36, 0.04)
      box(leg, swift ? lamp : trim, 0, -0.69, 0.09, w * 0.46, 0.09, 0.4)
      batch(leg)
      leg.position.set(s * w * 0.34, -0.25, 0)
      leg.name = 'leg' + s
      root.add(leg)
    }
    if (drone) {
      const ring = mesh(rotor, new T.TorusGeometry(0.35, 0.075, 6, 20), lamp, s * 0.69, 0, 0)
      ring.rotation.x = Math.PI / 2
      box(rotor, trim, s * 0.68, 0, 0, 0.67, 0.08, 0.12)
      box(hull, steel, s * 0.56, 0, 0, 0.8, 0.23, 0.32)
    } else if (anchor) {
      box(hull, trim, s * 0.54, -0.52, 0, 0.28, 0.86, 0.48).rotation.z = 0.45 * s
      box(hull, lamp, s * 0.67, -0.89, 0, 0.48, 0.14, 0.64)
    } else {
      box(hull, dark, s * w * 0.78, 0.04, 0, heavy ? 0.49 : 0.25, 0.82, 0.37, 0.06).rotation.z = 0.19 * s
      const shoulder = box(
        root,
        paint,
        s * w * 0.79,
        0.43,
        0,
        heavy ? 0.65 : 0.32,
        heavy ? 0.46 : 0.3,
        0.55,
        0.055,
      )
      shoulder.name = 'plate' + (s < 0 ? 2 : 3)
      if (heavy) box(shoulder, lamp, 0, 0.04, 0.285, 0.45, 0.075, 0.04)
    }
    if (kind === 'Nullifier') {
      box(hull, trim, s * 0.38, 0.75, 0, 0.044, 0.95, 0.052)
      box(hull, lamp, s * 0.38, 1.24, 0, 0.09, 0.22, 0.09)
    }
    if (swift) box(hull, lamp, s * 0.43, 0.22, -0.29, 0.04, 1.07, 0.12).rotation.x = -0.52
    if (kind === 'Reflector') box(hull, paint, s * 0.64, 0.12, 0.25, 0.47, 1.31, 0.26, 0.09)
    if (kind === 'Soldier' || anchor) {
      box(hull, steel, s * 0.48, 0.02, 0.31, 0.27, 0.3, 0.79, 0.04)
      box(hull, lamp, s * 0.48, 0.02, 0.72, 0.16, 0.12, 0.07)
    }
    if (kind === 'Controller' || kind === 'Nullifier') {
      const ring = mesh(rotor, new T.TorusGeometry(0.83, 0.033, 5, 22), lamp, 0, s * 0.32, 0)
      ring.rotation.x = Math.PI * 0.5 + s * 0.4
    }
  }
  if (heavy) {
    box(root, trim, 0, 0.2, 0.245, 0.56, 0.47, 0.08).name = 'plate0'
    box(root, lamp, 0, 0.16, -0.3, 0.38, 0.53, 0.14).name = 'plate1'
  }
  enemyArmor(kind, elite, hull, rotor, paint, lamp)
  if (drone) hull.scale.y = 0.66
  rotor.name = 'rotor'
  root.add(batch(hull), batch(rotor))
  if (kind === 'Reflector') {
    const screen = mesh(
      root,
      new T.CircleGeometry(1.65, 6),
      new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, side: T.DoubleSide }),
      0,
      0,
      0.86,
    )
    screen.name = 'screen'
    mesh(screen, new T.RingGeometry(1.59, 1.65, 6), lamp)
  }
  const lod = mesh(root, new T.OctahedronGeometry(0.84), paint)
  lod.name = 'far'
  root.scale.setScalar(types[kind].radius)
  root.traverse((o) => (o.castShadow = false))
  return root
}
export class EnemyFactory {
  serial = 0
  constructor(private m: EnemyManager) {}
  create(kind: Kind, p: T.Vector3, up: T.Vector3, support?: number) {
    const { m } = this,
      { g } = m,
      s = types[kind]
    const enhanced = !!g.stage?.late || !!g.cycle || !!g.stage?.elite(kind)
    const elite = enhanced || (g.map === 'visual' && new URLSearchParams(location.search).has('elite'))
    const key = kind + Number(elite)
    const root = g.renderer.assets.instance(
      key,
      () => model(kind, elite),
      () => fallback(kind),
    )
    root.position.copy(p)
    g.renderer.scene.add(root)
    const o = g.physics.dynamic(root, new Sphere(s.radius), kind === 'Anchor' ? 0 : s.mass)
    o.bounds = g.city!.bounds
    o.maxSpeed = 45
    const e = new EnemyBase(
        kind,
        o,
        ++this.serial,
        Math.min(3, m.level.hp * (g.stage?.elite(kind) ? 1.45 : 1)),
        enhanced,
      ),
      b = e.body
    b.fixedRotation = true
    b.updateMassProperties()
    b.allowSleep = false
    b.material!.friction = 0
    b.material!.restitution = 0
    if (e.anchored) b.type = Body.STATIC
    e.up.copy(up)
    e.support = support
    e.forward.copy(m.player).sub(p).projectOnPlane(up).normalize()
    if (!e.forward.lengthSq()) e.forward.set(up.x ? 0 : 1, 0, up.x ? 1 : 0)
    root.up.copy(up)
    root.lookAt(p.clone().add(e.forward))
    b.quaternion.set(...root.quaternion.toArray())
    b.previousQuaternion.copy(b.quaternion)
    e.nextThink = m.time + (e.id % 12) * 0.011
    e.ready = m.time + 0.75
    e.last.copy(m.player)
    if (g.city!.zone !== 0) e.heardUntil = m.time + 6
    g.combat!.abilities.target.objects.set(b, o)
    g.fields!.register(b, e.resist)
    g.fields!.combos!.register(b)
    m.units.set(b, e)
    m.fx.bind(e)
    return e
  }
}
