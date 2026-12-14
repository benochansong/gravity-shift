import * as T from 'three'
import { mesh, box, metal, light, batch, dark, trim } from '../utils/mesh'
import type { Kind } from '../enemies/EnemyConfig'
import type { BossModel } from '../boss/BossModel'

// A beveled octagonal shell formed from cross sections [height, half-width, half-depth, forward offset].
export function shell(root: T.Group, mat: T.Material, rows: number[][], x = 0, z = 0) {
  const shape = new T.CylinderGeometry(1, 1, 1, 8, rows.length - 1, false, Math.PI / 8)
  const pos = shape.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const [y, w, d, o = 0] = rows[Math.round((pos.getY(i) + 0.5) * (rows.length - 1))]
    pos.setXYZ(i, pos.getX(i) * w * 1.08, y, pos.getZ(i) * d * 1.08 + o)
  }
  shape.computeVertexNormals()
  return mesh(root, shape, mat, x, 0, z)
}
export function vent(root: T.Group, mat: T.Material, x: number, y: number, z: number, r: number, n = 12) {
  mesh(root, new T.TorusGeometry(r, r * 0.085, 5, n), mat, x, y, z)
  for (let i = 0; i < n; i++) {
    const a = (i * Math.PI * 2) / n
    box(root, mat, x + Math.sin(a) * r, y + Math.cos(a) * r, z, r * 0.08, r * 0.36, r * 0.18).rotation.z = -a
  }
}
export function enemyArmor(
  kind: Kind,
  elite: boolean,
  h: T.Group,
  rotor: T.Group,
  paint: T.Material,
  lamp: T.Material,
) {
  const edge = elite ? metal(0xf2a54c, 0.24) : trim
  const drone = kind === 'Drone',
    heavy = kind === 'Guardian',
    swift = kind === 'Assassin'
  const w = heavy ? 0.47 : swift ? 0.23 : 0.32
  shell(h, paint, [
    [-0.23, w * 0.63, 0.19],
    [0.04, w, 0.25],
    [0.32, w * 1.2, 0.28],
    [0.49, w, 0.22],
  ])
  shell(h, dark, [
    [0.46, 0.14, 0.16],
    [0.6, 0.28, 0.26],
    [0.78, 0.26, 0.23],
    [0.89, 0.16, 0.15],
  ])
  const optics = kind === 'Soldier' ? light(0xff3822) : lamp
  box(h, optics, 0, 0.66, 0.271, swift ? 0.12 : 0.38, 0.055, 0.04)
  for (const s of [-1, 1]) {
    const x = s * (w + 0.08)
    if (drone) {
      mesh(h, new T.TorusGeometry(0.32, 0.083, 6, 16), paint, x * 1.6, 0.06, 0).rotation.x = Math.PI / 2
      mesh(h, new T.TorusGeometry(0.25, 0.021, 5, 16), lamp, x * 1.6, 0.06, 0).rotation.x = Math.PI / 2
      shell(
        h,
        edge,
        [
          [-0.15, 0.09, 0.11],
          [0.12, 0.17, 0.34],
          [0.23, 0.04, 0.17],
        ],
        x * 1.6,
      )
    } else if (kind === 'Anchor') {
      for (const z of [-0.32, 0.32]) box(h, edge, s * 0.48, -0.62, z, 0.13, 0.72, 0.18).rotation.z = s * 0.64
    } else if (kind === 'Controller' || kind === 'Nullifier') {
      box(h, edge, x, 0.65, 0, 0.06, kind === 'Controller' ? 0.6 : 1.12, 0.065).rotation.z = -s * 0.24
      mesh(rotor, new T.TorusGeometry(0.74, 0.022, 6, 24), lamp, 0, s * 0.47, 0).rotation.x = 1.5 + s * 0.24
    } else {
      const wing = shell(
        h,
        paint,
        [
          [0.04, 0.1, 0.15],
          [0.38, heavy ? 0.31 : 0.18, 0.24],
          [swift ? 0.83 : 0.52, 0.1, 0.13],
        ],
        x,
      )
      wing.rotation.z = -s * (swift ? 0.56 : 0.22)
      box(h, edge, x, 0.34, 0.24, 0.2, 0.07, 0.065).rotation.z = s * 0.37
      if (heavy) vent(h, lamp, x * 1.28, -0.25, 0.27, 0.15, 6)
      if (kind === 'Reflector') mesh(h, new T.TorusGeometry(0.39, 0.05, 4, 6), lamp, s * 0.53, 0.16, 0.42)
    }
    if (elite) {
      shell(
        h,
        edge,
        [
          [0.56, 0.074, 0.12],
          [0.9, 0.054, 0.08],
          [1.16, 0.009, 0.02],
        ],
        s * 0.14,
      ).rotation.z = -s * 0.18
      for (let k = 0; k < 3; k++)
        box(h, edge, s * (w - 0.03), 0.19 + k * 0.081, 0.29, 0.16, 0.04, 0.04).rotation.z = s * 0.35
    }
  }
  if (elite) mesh(rotor, new T.TorusGeometry(0.39, 0.026, 4, 12), lamp, 0, 1.03, 0).rotation.x = Math.PI / 2
}
export function bossArmor(b: BossModel, id: number) {
  const alloy = metal(
    id === 3 ? 0x91372a : id === 4 ? 0xc6ebff : id === 6 ? 0x755f91 : id === 9 ? 0x322055 : 0x4a6f98,
    0.26,
  )
  const edge = light(
    id === 3 ? 0xff3925 : id === 4 ? 0x88ddff : id === 6 ? 0xffaa44 : id === 9 ? 0xc972ff : 0xb5ffff,
  )
  for (const p of b.parts) {
    if (p.owner) continue
    const detail = new T.Group(),
      r = p.sphere.radius / (id === 6 ? 1.875 : 1)
    p.node.add(detail)
    detail.name = 'machining'
    detail.scale.setScalar(r)
    if (p.kind === 'weak' || p.kind === 'core') {
      vent(detail, alloy, 0, 0, 0.5, 0.92, 18)
      for (const sign of [-1, 1])
        mesh(detail, new T.TorusGeometry(0.81, 0.04, 5, 32, 2.4), edge, 0, 0, 0.67).rotation.z =
          sign * 1.57 + 0.35
    } else if (id === 3 || id === 6) {
      for (const s of [-1, 1]) {
        const x = s * 0.73
        mesh(detail, new T.CylinderGeometry(0.14, 0.14, 1.5, 8), alloy, x, 0, 0.58).rotation.z = s * 0.18
        for (let i = 0; i < 5; i++)
          box(detail, i === 3 ? edge : alloy, s * 0.39, (i - 2) * 0.225, 0.84, 0.64, 0.108, 0.14).rotation.z =
            s * 0.2
        mesh(detail, new T.TorusGeometry(0.37, 0.06, 6, 12), alloy, s * 0.88, 0, 0).rotation.y = Math.PI / 2
      }
      if (id === 6) mesh(detail, new T.TorusGeometry(1.03, 0.043, 5, 24), edge).rotation.x = 1.23
    } else if (id === 4) {
      for (let i = 0; i < 6; i++)
        box(
          detail,
          i === 4 ? edge : alloy,
          (i - 2.5) * 0.28,
          0.3,
          -0.12,
          0.18,
          0.18,
          1.8 - Math.abs(i - 2) * 0.22,
        ).rotation.x = -0.2
      mesh(detail, new T.TorusGeometry(0.74, 0.08, 5, 14), edge, 0, 0, -0.55)
    } else {
      vent(detail, alloy, 0, 0, 0.24, 0.94, 10)
      mesh(detail, new T.TorusGeometry(0.69, 0.045, 4, 6), edge, 0, 0, 0.66)
    }
    batch(detail)
  }
  if (id >= 9) {
    const ringSet = new T.Group()
    for (let j = 0; j < 3; j++) {
      const ring = mesh(
        ringSet,
        new T.TorusGeometry((id === 9 ? 8 : 10) + j * 0.43, 0.03 + j * 0.02, 5, 96, 5.3),
        edge,
      )
      ring.rotation.x = 1.25 + j * 0.12
      ring.rotation.z = j * 2
    }
    if (id === 10) {
      const shield = new T.MeshBasicMaterial({
        color: 0x92eeff,
        transparent: true,
        opacity: 0.17,
        depthWrite: false,
        blending: T.AdditiveBlending,
      })
      for (let i = 0; i < 40; i++) {
        const y = 1 - (i + 0.5) / 20,
          u = Math.sqrt(1 - y * y),
          a = i * 2.4
        const cell = mesh(
          ringSet,
          new T.TorusGeometry(1.55, 0.045, 4, 6),
          shield,
          u * 8 * Math.sin(a),
          8 * y,
          u * 8 * Math.cos(a),
        )
        cell.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), cell.position.clone().normalize())
      }
    }
    b.shell.add(batch(ringSet))
  }
}
