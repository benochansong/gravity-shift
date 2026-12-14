import { config } from '../config/GameConfig'
function type(
  name: string,
  hp: number,
  speed: number,
  mass: number,
  resist: number,
  damage: number,
  cooldown: number,
  sight: number,
  range: number,
  fov: number,
  impact: number,
  radius: number,
  parts: number,
  color: number,
  tone: number,
) {
  return {
    name,
    hp,
    speed,
    mass,
    resist,
    damage,
    cooldown,
    sight,
    range,
    fov,
    impact,
    radius,
    parts,
    color,
    tone,
  }
}
export const types = {
  Soldier: type('GRAVITY SOLDIER', 100, 4.5, 70, 0.1, 10, 1.5, 25, 16, 135, 0.1, 0.95, 5, 0xff3849, 390),
  Drone: type('GRAVITY DRONE', 60, 8, 25, 0.35, 8, 1.2, 35, 18, 190, 0.05, 0.65, 4, 0xff932b, 810),
  Guardian: type('HEAVY GUARDIAN', 350, 2.8, 350, 0.65, 25, 2.5, 30, 5, 125, 0.52, 1.48, 10, 0xff3320, 88),
  Anchor: type('ANCHOR UNIT', 180, 0, 120, 1, 15, 2, 40, 38, 270, 0.25, 0.9, 7, 0xff673a, 245),
  Assassin: type('GRAVITY ASSASSIN', 130, 10, 55, 0.25, 18, 1.8, 38, 9, 165, 0.1, 0.98, 5, 0xc165ff, 1160),
  Reflector: type('REFLECTOR', 160, 4, 100, 0.4, 12, 2, 32, 14, 150, 0.24, 1.08, 7, 0x36beff, 570),
  Nullifier: type('NULLIFIER', 140, 3.5, 90, 0.45, 9, 2.4, 32, 16, 175, 0.14, 0.97, 5, 0xffdb26, 710),
  Controller: type(
    'GRAVITY CONTROLLER',
    280,
    5.5,
    110,
    0.55,
    20,
    2.2,
    40,
    22,
    185,
    0.25,
    1.14,
    8,
    0xac81ff,
    180,
  ),
}
export const skills = {
  mount: 65,
  plate: 55,
  dash: 18,
  reflect: { duration: 3, cd: 8, cone: 0.58 },
  jam: { duration: 5, cd: 12, radius: 8, power: 0.4 },
  field: { duration: 4, cd: 10, radius: 7 },
  flight: 18,
}
export const projectiles = {
  bolt: { speed: 21, range: 40, gravity: false },
  orb: { speed: 17, range: 43, gravity: true },
}
export type Kind = keyof typeof types
export const kinds = Object.keys(types) as Kind[]
export const difficulty = [
  { name: 'EASY', hp: 0.8, damage: 0.65, delay: 1.4 },
  { name: 'NORMAL', hp: 1, damage: 1, delay: 1 },
  { name: 'HARD', hp: 1.2, damage: 1.25, delay: 0.8 },
  { name: 'NIGHTMARE', hp: 1.4, damage: 1.5, delay: 0.65 },
]
export const budgets = [12, 20, 30]
export const waves = [
  [4],
  [5, 2],
  [4, 2, 1],
  [4, 0, 0, 2, 2],
  [4, 3, 0, 0, 0, 2],
  [4, 0, 2, 0, 2, 0, 1],
  [0, 4, 0, 0, 3, 2, 1],
  [4, 3, 2, 0, 0, 0, 0, 2],
  [0, 0, 0, 0, 4, 3, 2, 2],
  [4, 3, 2, 2, 3, 2, 2, 2],
]
export const zones = [
  'ENEMY TRAINING LAB',
  'ZERO GRAVITY BATTLEFIELD',
  'VERTICAL COMBAT ZONE',
  'URBAN DESTRUCTION WARZONE',
  'GRAVITY WARFARE ARENA',
  'GRAVITY SURVIVAL CHALLENGE',
]
export const dt = config.step
