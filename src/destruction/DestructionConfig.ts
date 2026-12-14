export const materials = {
  glass: { hp: 20, density: 14, resistance: 0, color: 0x86e9ff, tone: 1700, metal: false },
  wood: { hp: 50, density: 20, resistance: 0, color: 0xd48649, tone: 244, metal: false },
  plastic: { hp: 60, density: 12, resistance: 0, color: 0xf0db94, tone: 485, metal: false },
  lightMetal: { hp: 100, density: 31, resistance: 0.04, color: 0x77c6dd, tone: 910, metal: true },
  concrete: { hp: 180, density: 92, resistance: 0.09, color: 0xa9b0be, tone: 110, metal: false },
  steel: { hp: 300, density: 78, resistance: 0.14, color: 0x7896b7, tone: 570, metal: true },
  reinforced: { hp: 600, density: 110, resistance: 0.28, color: 0xf08b46, tone: 370, metal: true },
  alloy: { hp: 1000, density: 96, resistance: 0.65, color: 0xba82ff, tone: 1220, metal: true },
}
export type Material = keyof typeof materials
export const labels: Record<Material, string> = {
  glass: '유리',
  wood: '목재',
  plastic: '플라스틱',
  lightMetal: '경금속',
  concrete: '콘크리트',
  steel: '강철',
  reinforced: '강화 철골',
  alloy: '중력 합금',
}
export const stages = ['INTACT', 'DAMAGED', 'CRACKED', 'CRITICAL', 'DESTROYED']
export const colors = [0xf4faff, 0xffdc54, 0xff8828, 0xff3557, 0x8899aa]
export type Role =
  | 'foundation'
  | 'anchor'
  | 'column'
  | 'beam'
  | 'wall'
  | 'floor'
  | 'ceiling'
  | 'platform'
  | 'connector'
  | 'generator'
  | 'prop'
  | 'machine'
  | 'bridge'
export const cfg = {
  limits: [80, 150, 250],
  particles: [4, 10, 18],
  spawn: 10,
  detach: 5,
  maxSpeed: 45,
  minContact: 3.6,
  escape: 90,
  points: { glass: 30, prop: 50, wall: 150, support: 250, detach: 500, collapse: 1000, debris: 100 },
  ranks: [
    'BREAK',
    'CRUSH',
    'DEMOLITION',
    'CHAIN COLLAPSE',
    'MASS DESTRUCTION',
    'WORLD BREAKER',
    'TOTAL DEVASTATION',
  ],
  levels: [0, 300, 900, 2000, 4500, 9000, 16000],
  combos: [
    'WALL BREAKER',
    'SKY COLLAPSE',
    'DEBRIS STORM',
    'RUIN SHIELD',
    'ZERO DESTRUCTION',
    'GRAVITY DOMINO',
    'WORLD BREAKER',
  ],
  bonus: [300, 700, 800, 650, 750, 1000, 1500],
}
export const phases = [
  'STRUCTURAL DAMAGE',
  'CRITICAL FAILURE',
  'CHAIN COLLAPSE',
  'MASSIVE DESTRUCTION',
  'RUINED ENVIRONMENT',
]
