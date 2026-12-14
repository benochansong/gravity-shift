import { test, expect } from '@playwright/test'
import { Vector3 } from 'three'
import { damage, DestructibleObject as Node } from '../src/destruction/DestructibleObject'
import { StructuralIntegritySystem } from '../src/destruction/StructuralIntegritySystem'
import { FractureManager } from '../src/destruction/FractureManager'
const v = new Vector3(1, 2, 3)
const create = (id: number, parents: Node[] = []) =>
  new Node(id, 'beam', 'steel', 'beam', v, v, 12, 'tower', parents)
test('support cycles keep an alternative foundation and schedule each orphan once', () => {
  const a = create(0),
    b = create(1)
  const beam = create(2, [a, b]),
    floor = create(3, [beam]),
    wall = create(4, [floor, beam])
  const system = new StructuralIntegritySystem()
  a.removed = true
  expect(system.cut(a)).toBe(0)
  b.removed = true
  expect(system.cut(b)).toBe(3)
  expect(system.cut(b)).toBe(0)
  const order: number[] = []
  system.drain(2, (n) => order.push(n.id))
  expect(system.waiting).toBe(1)
  system.drain(2, (n) => order.push(n.id))
  expect(order.sort()).toEqual([beam.id, floor.id, wall.id])
  system.reset()
  expect(system.waiting).toBe(0)
})

test('invalid and duplicate damage, mass and disjoint fragment cells', () => {
  const n = create(2)
  const hit = { id: 'one', point: v, direction: v, depth: 0, amount: 75 }
  expect(damage(n, { ...hit, amount: Infinity })).toBe(false)
  expect(damage(n, hit)).toBe(true)
  expect(n.stage).toBe(1)
  expect(damage(n, hit)).toBe(false)
  expect(n.hp).toBe(225)
  const f = new FractureManager()
  f.fracture(n)
  const pieces = Array.from({ length: f.waiting }, () => f.next()!)
  expect(pieces.length).toBe(12)
  expect(pieces.reduce((sum, p) => sum + p.mass, 0)).toBeCloseTo(n.mass)
  for (const a of pieces)
    for (const b of pieces)
      if (a !== b) {
        const separate = [0, 1, 2].some(
          (i) =>
            Math.abs(a.center.getComponent(i) - b.center.getComponent(i)) >=
            (a.size.getComponent(i) + b.size.getComponent(i)) / 2 - 1e-9,
        )
        expect(separate).toBe(true)
      }
})
