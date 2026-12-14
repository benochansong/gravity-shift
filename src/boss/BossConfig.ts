import type { BossKind } from '../campaign/BossEncounter'
import { phases } from '../campaign/BossEncounter'
export type Mode =
  | 'melee'
  | 'slam'
  | 'dash'
  | 'beam'
  | 'bolt'
  | 'debris'
  | 'shield'
  | 'break'
  | 'shift'
  | 'field'
  | 'pull'
  | 'pulse'
  | 'drone'
  | 'warp'
  | 'clone'
  | 'reshape'
  | 'overload'
export interface Attack {
  name: string
  mode: Mode
  radius: number
  wind: number
  min: number
  duration: number
  recovery: number
  cooldown: number
  damage: number
  effect: string
  count: number
  block: boolean
  hint: string
}
// Radius, minimum warning, nominal warning, execution, recovery, cooldown, damage.
const tuning: Record<Mode, [number, number, number, number, number, number, number, string]> = {
  melee: [4, 0.55, 0.78, 0.4, 1.6, 5, 12, '주먹 바깥으로 대시'],
  slam: [10, 0.9, 1.2, 0.8, 2, 7, 16, '발밑 고리 밖으로 이탈'],
  dash: [3, 1, 1.4, 0.82, 2, 7, 15, '경로 옆으로 대시'],
  beam: [1.65, 1, 1.45, 0.8, 1.9, 6, 14, '조준선 옆으로 이동'],
  bolt: [0.63, 0.7, 1.05, 0.65, 1.7, 5, 10, '옆으로 이동 또는 C 방어'],
  debris: [1.1, 1, 1.45, 1, 2.2, 7, 13, '발사선 이탈 · 방어막'],
  shield: [6, 0.8, 1.1, 3, 1, 13, 0, '장갑 연결부 조준'],
  break: [8, 2, 2.6, 0.8, 2, 11, 16, '붕괴 지점 이탈'],
  shift: [0, 1.8, 2.25, 0.6, 2.6, 12, 0, '전환 뒤 1–6으로 복원'],
  field: [8, 1.5, 1.9, 4, 1.7, 9, 9, '표식 이탈 또는 E로 덮기'],
  pull: [9, 1.8, 2.2, 4, 2.35, 9, 13, '중심에서 바깥쪽으로 대시'],
  pulse: [9, 1, 1.4, 0.85, 2, 7, 14, '경계 밖으로 이탈'],
  drone: [3, 1.2, 1.6, 0.6, 1.8, 16, 0, '소형 드론부터 제압'],
  warp: [6, 1.6, 2, 0.6, 2, 10, 12, '균열 표식에서 이탈'],
  clone: [5, 1.2, 1.6, 3, 1.6, 11, 11, '반투명 잔상 뒤를 경계'],
  reshape: [8, 2, 2.7, 1, 2, 12, 14, '회랑과 분리벽에서 이탈'],
  overload: [15, 3, 3.8, 1, 6, 18, 24, '바깥으로 피한 뒤 핵 반격'],
}
function a(name: string, mode: Mode, effect = '', count = 1, scale = 1): Attack {
  const [r, min, wind, duration, recovery, cooldown, damage, hint] = tuning[mode]
  const final = mode === 'overload' || effect === 'mega' || effect === 'extinction'
  return {
    name,
    mode,
    effect,
    count,
    radius: r * scale,
    min: final ? 3 : min,
    wind: final ? 3.6 : wind,
    duration,
    recovery,
    cooldown,
    damage,
    block: ['melee', 'bolt', 'debris', 'beam', 'clone', 'dash'].includes(mode),
    hint,
  }
}
function phase(name: string, floor: number, ...attacks: Attack[]) {
  return { name, floor, attacks }
}
export interface Spec {
  id: BossKind
  stage: number
  hp: number
  resist: number
  reward: number
  limit: number
  color: number
  tone: number
  tip: string
  phases: ReturnType<typeof phase>[]
}
export const bosses: Spec[] = [
  {
    id: 'IRON WARDEN',
    stage: 3,
    hp: 3500,
    resist: 0.75,
    reward: 1000,
    limit: 360,
    color: 0xff4e26,
    tone: 65,
    tip: '금속 투척으로 어깨를 분리하고 등과 가슴을 노리세요.',
    phases: [
      phase(
        'IRON DEFENSE',
        0.7,
        a('TITAN PUNCH', 'melee'),
        a('GROUND SMASH', 'slam'),
        a('HEAVY CHARGE', 'dash'),
        a('ENERGY CANNON', 'bolt'),
        a('DEBRIS KICK', 'debris'),
      ),
      phase(
        'ARMOR BREAK',
        0.35,
        a('DOUBLE SMASH', 'slam', '', 2),
        a('METAL STORM', 'debris', 'orbit', 5),
        a('GRAVITY ANCHOR', 'shield'),
        a('REACTOR BURST', 'pulse', 'self'),
        a('ARMOR SHOCKWAVE', 'slam', '', 1, 1.35),
      ),
      phase(
        'OVERHEATED WARDEN',
        0,
        a('BERSERKER CHARGE', 'dash', 'rush', 2),
        a('REACTOR OVERLOAD', 'pulse', 'self', 1, 1.55),
        a('TITAN COLLAPSE', 'break'),
        a('FINAL HAMMER', 'overload', 'hammer'),
      ),
    ],
  },
  {
    id: 'SKY DEVOURER',
    stage: 4,
    hp: 4500,
    resist: 0.5,
    reward: 1500,
    limit: 420,
    color: 0x39dfff,
    tone: 198,
    tip: '날개 추진기를 끊어 고도를 낮추세요. F로 비행을 방해할 수 있습니다.',
    phases: [
      phase(
        'SKY HUNTER',
        0.7,
        a('AERIAL LASER', 'beam'),
        a('ENERGY BARRAGE', 'bolt', '', 5),
        a('SKY DIVE', 'dash', 'dive'),
        a('WING STRIKE', 'melee', 'wing', 1, 1.6),
        a('AIR BURST', 'pulse', 'self', 1, 1.3),
      ),
      phase(
        'AERIAL DOMINATION',
        0.35,
        a('GRAVITY MISSILE', 'bolt', 'gravity', 3),
        a('CYCLONE FIELD', 'pull', 'spin'),
        a('SKY DRONE RELEASE', 'drone'),
        a('PLATFORM STRIKE', 'break'),
        a('VORTEX CHARGE', 'dash', 'vortex'),
      ),
      phase(
        'FALLING DEVOURER',
        0,
        a('LAST FLIGHT', 'dash', 'flight'),
        a('SKY COLLAPSE', 'break', '', 2),
        a('CORE BEAM', 'beam', 'heavy', 1, 1.6),
      ),
    ],
  },
  {
    id: 'GRAVITY TITAN',
    stage: 6,
    hp: 6500,
    resist: 0.8,
    reward: 2500,
    limit: 540,
    color: 0xce70ff,
    tone: 44,
    tip: '양팔의 제어기를 파괴해 중력 전환 빈도와 힘을 줄이세요.',
    phases: [
      phase(
        'TITAN AWAKENING',
        0.75,
        a('TITAN FIST', 'melee', '', 1, 1.5),
        a('GRAVITY WAVE', 'beam', 'wave', 1, 2),
        a('MASS THROW', 'debris', 'heavy', 2),
        a('GRAVITY PULSE', 'pulse', 'self', 1, 1.6),
        a('TITAN STOMP', 'slam', '', 1, 1.4),
      ),
      phase(
        'GRAVITY DOMINATION',
        0.5,
        a('REVERSE GRAVITY', 'shift', 'reverse'),
        a('SIDE GRAVITY', 'shift', 'side'),
        a('HIGH GRAVITY ZONE', 'field', 'high'),
        a('ZERO GRAVITY ZONE', 'field', 'zero'),
        a('GRAVITY PRISON', 'field', 'side'),
      ),
      phase(
        'WORLD CONTROL',
        0.25,
        a('DUAL GRAVITY', 'field', 'dual', 2),
        a('TITAN CRUSH', 'field', 'crush'),
        a('ORBITAL DEBRIS', 'debris', 'orbit', 4),
        a('STRUCTURAL COLLAPSE', 'break'),
        a('GRAVITY STORM', 'shift', 'storm'),
      ),
      phase(
        'TITAN OVERLOAD',
        0,
        a('PLANETARY CRUSH', 'field', 'crush', 1, 1.5),
        a('REVERSE APOCALYPSE', 'shift', 'reverse', 2),
        a('TITAN COLLAPSE', 'break', '', 2),
        a('FINAL GRAVITY BEAM', 'beam', 'heavy', 1, 2),
      ),
    ],
  },
  {
    id: 'EVENT HORIZON',
    stage: 9,
    hp: 8000,
    resist: 0.65,
    reward: 3500,
    limit: 600,
    color: 0xc55bff,
    tone: 107,
    tip: '보라색 흡인장 밖으로 대시하고 흡인이 끝나면 특이점을 공격하세요.',
    phases: [
      phase(
        'SINGULARITY',
        0.75,
        a('VOID PROJECTILE', 'bolt', 'gravity'),
        a('SINGULARITY PULL', 'pull', 'self'),
        a('VOID PULSE', 'pulse', 'self'),
        a('ORBITAL STRIKE', 'debris', 'orbit', 4),
        a('DARK BEAM', 'beam'),
      ),
      phase(
        'EVENT HORIZON',
        0.5,
        a('MINI BLACK HOLE', 'pull', '', 1, 0.7),
        a('GRAVITY VORTEX', 'pull', 'spin'),
        a('VOID BURST', 'debris', 'radial', 6),
        a('HORIZON EXPANSION', 'pull', 'expand', 1, 1.5),
        a('DARK MATTER STORM', 'bolt', '', 7),
      ),
      phase(
        'DIMENSION BREAK',
        0.25,
        a('PORTAL SHIFT', 'warp'),
        a('RIFT ATTACK', 'beam', 'rift'),
        a('PLATFORM DIVISION', 'break'),
        a('MULTI GRAVITY', 'field', 'dual', 3),
        a('VOID DUPLICATE', 'clone'),
      ),
      phase(
        'FINAL HORIZON',
        0,
        a('MEGA BLACK HOLE', 'pull', 'mega', 1, 1.8),
        a('REALITY CRUSH', 'field', 'crush', 3),
        a('VOID APOCALYPSE', 'debris', 'radial', 8),
        a('DIMENSIONAL COLLAPSE', 'reshape'),
        a('FINAL SINGULARITY', 'overload'),
      ),
    ],
  },
  {
    id: 'GRAVITY CORE',
    stage: 10,
    hp: 12000,
    resist: 0.85,
    reward: 5000,
    limit: 900,
    color: 0x51fbff,
    tone: 82,
    tip: '금빛 링 장치와 외곽 연결부를 공격하세요. 과부하 직후 핵이 열립니다.',
    phases: [
      phase(
        phases[0],
        0.8,
        a('CORE LASER', 'beam', 'sweep'),
        a('GRAVITY MISSILE STORM', 'bolt', 'gravity', 6),
        a('GLOBAL SHIFT', 'shift', 'side'),
        a('ENERGY WAVE', 'pulse', 'self', 1, 2),
        a('ORBITAL DEFENSE', 'shield', 'orbit'),
      ),
      phase(
        phases[1],
        0.6,
        a('PLANETARY GRAVITY', 'field', 'high', 1, 2),
        a('ZERO WORLD', 'field', 'zero', 1, 1.5),
        a('SIX-AXIS CHAOS', 'shift', 'cycle', 6),
        a('GRAVITY CRUSH ZONE', 'field', 'crush'),
        a('TITAN DEBRIS', 'debris', 'heavy', 4),
      ),
      phase(
        phases[2],
        0.4,
        a('MULTIPLE BLACK HOLES', 'pull', '', 3, 0.8),
        a('CORE SINGULARITY', 'pull', 'self', 1, 1.65),
        a('DIMENSION BEAM', 'beam', 'rift'),
        a('VOID DEBRIS STORM', 'debris', 'radial', 8),
        a('REALITY COMPRESSION', 'field', 'crush', 2),
      ),
      phase(
        phases[3],
        0.2,
        a('WORLD BREAKER', 'break', '', 3),
        a('REALITY SHIFT', 'reshape'),
        a('GRAVITY APOCALYPSE', 'shift', 'storm', 2),
        a('DIMENSIONAL STORM', 'pulse', 'rift', 2),
        a('COLLAPSE WAVE', 'debris', 'orbit', 8),
      ),
      phase(
        phases[4],
        0,
        a('ABSOLUTE GRAVITY', 'field', 'high', 2, 1.7),
        a('FINAL BLACK HOLE', 'pull', 'mega', 1, 2),
        a('REALITY EXTINCTION', 'pulse', 'extinction', 3),
        a('CORE OVERLOAD', 'overload', 'final', 1, 1.35),
      ),
    ],
  },
]
export function difficulty(name: string) {
  const tier = Math.max(0, ['EASY', 'NORMAL', 'HARD', 'NIGHTMARE'].indexOf(name))
  return {
    tier,
    hp: [0.75, 1, 1.25, 1.5][tier],
    damage: [0.6, 1, 1.25, 1.5][tier],
    warning: [1.4, 1, 0.9, 0.8][tier],
    expose: [1.3, 1, 0.85, 0.75][tier],
    delay: [1.35, 1, 0.85, 0.72][tier],
    cells: [4, 3, 2, 1][tier],
  }
}
export function warn(a: Attack, d: ReturnType<typeof difficulty>) {
  return Math.max(a.min, a.wind * d.warning)
}
export function stepPhase(spec: Spec, index: number, hp: number, max: number) {
  return index + 1 < spec.phases.length && hp <= spec.phases[index].floor * max ? index + 1 : index
}
export const multiplier = (part: 'armor' | 'weak' | 'body' | 'core', exposed: boolean, overload: boolean) =>
  part === 'armor' ? 0.55 : part === 'weak' ? 1.5 : part === 'body' ? 1 : overload ? 2.5 : exposed ? 2 : 0.6
