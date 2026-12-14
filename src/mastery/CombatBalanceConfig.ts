import type { Kind } from '../enemies/EnemyConfig'
export const arenas = [
  'DAMAGE TEST LAB',
  'ENERGY MANAGEMENT LAB',
  'COMBO MASTER LAB',
  'STYLE RANK ARENA',
  'ELITE COMBAT ZONE',
  'GRAVITY GOD CHALLENGE',
]
export const teams: Kind[][] = [
  ['Soldier', 'Guardian'],
  [],
  ['Soldier', 'Soldier', 'Drone', 'Anchor', 'Drone'],
  ['Guardian', 'Soldier', 'Assassin', 'Drone', 'Soldier', 'Anchor', 'Reflector', 'Drone'],
  ['Guardian', 'Assassin', 'Reflector', 'Nullifier', 'Controller'],
]
export const balance = {
  duration: 300,
  goal: 10,
  player: { hp: 100, armor: 10, gravity: 0.15, impact: 0.2 },
  armor: {
    Soldier: 4,
    Drone: 0,
    Guardian: 35,
    Anchor: 18,
    Assassin: 6,
    Reflector: 12,
    Nullifier: 8,
    Controller: 15,
  },
  cost: {
    shift: 3,
    dash: 8,
    push: 6,
    pull: 3,
    throw: 8,
    wave: 12,
    zero: 18,
    local: 15,
    crush: 15,
    hole: 40,
    shield: 10,
    orbit: 2,
    volley: 8,
  },
  charge: { wave: 10, crush: 15 },
  recovery: { max: 100, normal: 8, battle: 5, delay: 0.75, emergency: 1.25, perSecond: 30 },
  damage: {
    push: 15,
    wave: 20,
    fullWave: 65,
    throw: 180,
    dash: 25,
    crush: 15,
    fullCrush: 40,
    hole: 12,
    burst: 70,
    fullBurst: 120,
    collapse: 350,
    fallThreshold: 30,
    minimum: 5,
  },
  kills: {
    Soldier: 100,
    Drone: 120,
    Guardian: 400,
    Anchor: 250,
    Assassin: 300,
    Reflector: 280,
    Nullifier: 350,
    Controller: 500,
  },
  points: { break: 150, block: 200, dodge: 150, environment: 200, wave: 500, clean: 1000 },
  bonuses: [300, 350, 450, 500, 550, 700, 850, 1000, 1500, 2500],
  ranks: ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'],
  thresholds: [0, 300, 700, 1500, 2500, 4000, 6000],
  titles: ['DISRUPTION', 'CONTROL', 'BRUTAL FORCE', 'ANOMALY', 'SINGULARITY', 'SPACE BREAKER', 'GRAVITY GOD'],
  tiers: { EASY: [1.3, 1.3, 6], NORMAL: [1, 1, 4], HARD: [0.9, 0.85, 3.5], NIGHTMARE: [0.8, 0.7, 3] },
}
export type Skill = keyof typeof balance.cost
export function cost(skill: Skill, power = 0) {
  return (
    balance.cost[skill] +
    (skill === 'wave' || skill === 'crush' ? balance.charge[skill] * Math.min(1, Math.max(0, power)) : 0)
  )
}
export function tier(name: string) {
  const [regen, supply, window] = balance.tiers[name as keyof typeof balance.tiers] ?? balance.tiers.NORMAL
  return { regen, supply, window }
}
export function multiplier(hits: number) {
  return [1, 1.2, 1.5, 1.8, 2, 2.5, 3, 4][[5, 10, 20, 30, 50, 75, 100].filter((n) => hits >= n).length]
}
export function rank(score: number) {
  return Math.max(0, balance.thresholds.filter((n) => score >= n).length - 1)
}
