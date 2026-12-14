import { expect, test } from '@playwright/test'
import { Vector3 as V } from 'three'
import { balance, cost, multiplier, tier } from '../src/mastery/CombatBalanceConfig'
import { EnergySystem } from '../src/mastery/EnergySystem'
import { kinetic, calculate, DamageSystem, impactGrade } from '../src/mastery/DamageSystem'
import { ComboTracker, recipes } from '../src/mastery/ComboTracker'
test('B C M · pre-impact energy, angle, duplicate ids, release shares ultimate budget', () => {
  const hit = (mass: number, speed: number, relative = speed) =>
    kinetic({ mass, speed, relative, material: 1 }).raw
  expect(hit(200, 4)).toBe(0)
  expect(hit(12, 22)).toBeLessThan(hit(55, 22))
  expect(hit(140, 12)).toBeLessThan(hit(140, 28))
  expect(hit(140, 12, 20)).toBeLessThan(hit(140, 12))
  expect([10, 11, 65, 66, 150, 280].map(impactGrade)).toEqual([
    'LIGHT',
    'MEDIUM',
    'HEAVY',
    'CRITICAL',
    'DEVASTATING',
    'TITAN',
  ])
  const d = new DamageSystem()
  expect(d.accept('a', 0)).toBe(true)
  expect(d.accept('a', 0.2)).toBe(false)
  expect(d.duplicates).toBe(1)
  const damage = [1, 2, 3].map((id) => {
    const ev = calculate(
      {
        id: String(id),
        attacker: 1,
        target: 3,
        kind: 'ultimate',
        ability: 'collapse',
        source: {
          id,
          ability: 'collapse',
          root: 1,
          count: 0,
          pairs: new Set(),
          total: 0,
          credited: 0,
          expires: 8,
        },
        base: 200,
        point: new V(),
        direction: new V(),
      },
      0,
      0,
      0,
    )
    d.limit(ev, id)
    return ev.final
  })
  expect(damage).toEqual([200, 150, 0])
})
test('E F P · energy economy is independent of update frequency and bounded', () => {
  expect([cost('wave'), cost('wave', 1), cost('crush'), cost('crush', 1)]).toEqual([12, 22, 15, 30])
  for (const hz of [30, 60, 120]) {
    const e = new EnergySystem()
    e.pay('hole')
    for (let i = 0; i < 2 * hz; i++) e.tick(1 / hz, false, 1)
    expect(e.value).toBeCloseTo(70, 5)
    e.use(100)
    expect(e.pay('push')).toBeFalsy()
    expect(e.shift()).toBeTruthy()
    expect(e.shift()).toBeFalsy()
    for (let i = 0; i < 2 * hz; i++) e.tick(1 / hz, true, 1)
    expect(e.value).toBeCloseTo(6.25, 5)
    e.add(20, 'kill', 2)
    e.add(20, 'kill', 2)
    expect(e.value).toBeCloseTo(36.25)
  }
  const rows = ['EASY', 'NORMAL', 'HARD', 'NIGHTMARE'].map((name) => Object.values(tier(name)))
  expect(rows).toEqual([
    [1.3, 1.3, 6],
    [1, 1, 4],
    [0.9, 0.85, 3.5],
    [0.8, 0.7, 3],
  ])
})
test('J K L · score thresholds, event order, attack credit, diversity, decay and SSS hold', () => {
  const t = new ComboTracker()
  expect([1, 4, 5, 10, 20, 30, 50, 75, 100].map(multiplier)).toEqual([1, 1, 1.2, 1.5, 1.8, 2, 2.5, 3, 4])
  const ranks = new Set<number>([0])
  for (let i = 0; i < 110; i++) {
    t.hit(i * 0.2, 4, 'ability' + (i % 7), 100)
    t.tick(i * 0.2, 0.2, true)
    ranks.add(t.grade)
  }
  expect([...ranks]).toEqual([0, 1, 2, 3, 4, 5, 6])
  expect(t.goal).toBe(true)
  expect(t.multiplier).toBe(4)
  const before = t.style
  t.tick(32, 1, false)
  expect(t.style).toBe(before)
  t.tick(33, 1, true)
  expect(t.style).toBeLessThan(before)
  expect(t.count).toBe(0)
  const same = new ComboTracker()
  for (let i = 0; i < 8; i++) same.hit(i, 4, 'push', 100)
  expect(same.style).toBeLessThan(1000)
  for (const recipe of recipes) {
    const t = new ComboTracker()
    expect(t.mark(recipe.steps.at(-1)!, 0, 2, 42)).toBeUndefined()
    const events = recipe.steps.map((tag, i) => t.mark(tag, i + 1, 2, 42))
    expect(events.at(-1)?.name).toBe(recipe.name)
    expect(t.grant(recipe.name, 42, 10)).toBe(true)
    expect(t.grant('other', 42, 10)).toBe(false)
  }
  expect(recipes.map((x) => x.points)).toEqual(balance.bonuses)
  const failed = new ComboTracker()
  failed.mark('float', 0, 4)
  expect(failed.mark('doubleWave', 1, 8)).toBeUndefined()
})
