import { natural, validArray, derive } from './Profile'
import { checkpoint, type CampaignProgress as Data } from '../campaign/CampaignSaveSystem'
import { stages, unlocked } from '../campaign/StageRegistry'

export const rush = ['STANDARD', 'CLASSIC', 'NIGHTMARE', 'TIME ATTACK']
export const arenas = ['GRAVITY WARZONE', 'IRON HELL', 'SKY BATTLEFIELD', 'VOID DIMENSION', 'APOCALYPSE CORE']
export const trials = [
  'PERFECT MOVEMENT',
  'KINETIC MASTER',
  'ZERO GRAVITY WAR',
  'BLACK HOLE CHAOS',
  'PERFECT DEFENDER',
  'GRAVITY ASSASSIN',
  'WORLD BREAKER',
  'ENERGY LIMIT',
  'NO DAMAGE MASTER',
  'GRAVITY GOD',
]
export const goals = [
  '바닥 → 왼벽 → 천장 → 바닥 · 전환 3회, 대시와 공중 점프',
  '투척으로만 전멸',
  '무중력 드론 편대 격파',
  '블랙홀과 연쇄 2회 · 600점',
  '완벽 방어 후 궤도 발사 · 25초 생존',
  '벽면 착지 · 대시 · 완벽 회피 · 적 섬멸',
  '구조물 8개 파괴 · 잔해 투척',
  '에너지 25로 시작 · 적 전멸',
  '피해 없이 적 전멸',
  '강화 보스 격파 · SSS · 복합 콤보',
]
export const grades = ['—', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'MASTER']
export const gifts = [0, 100, 200, 300, 500, 800]
export const buffs = [
  '체력 15% 회복',
  '최대 체력 +10',
  '회복 +10%',
  '밀기 범위 +10%',
  '충돌 +8%',
  '블랙홀 대기 −10%',
  '방어막 +1초',
  '대시 +1',
  '궁극기 +20',
  '회피 에너지 +3',
]
export const bosses = [3, 4, 6, 9, 10]
export const names = { rush, endless: arenas, master: trials }
export type Mode = keyof typeof names
export function start(kind: Mode, index: number) {
  return {
    kind,
    index,
    round: 1,
    token: crypto.randomUUID() as string,
    buffs: Array<number>(10).fill(0),
    hp: 0,
    energy: 0,
    gauge: 0,
    cd: [] as number[],
    splits: [] as number[],
    seconds: 0,
    taken: 0,
    score: 0,
    broken: 0,
    kills: 0,
    combo: 0,
    style: 0,
    blocks: 0,
    dodges: 0,
    ultimate: 0,
    impact: 0,
    environment: 0,
    gp: 0,
    xp: 0,
  }
}
export type Trial = ReturnType<typeof start>
export function validRun(r: Trial) {
  return (
    ['rush', 'endless', 'master'].includes(r.kind) &&
    natural(r.index) &&
    !!names[r.kind][r.index] &&
    typeof r.token === 'string' &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(r.token) &&
    validArray(r.buffs, 10, 3) &&
    natural(r.round) &&
    r.round > 0 &&
    (r.kind === 'endless' || r.round <= (r.kind === 'rush' ? 5 : 1)) &&
    Array.isArray(r.cd) &&
    (r.cd.length === 0 ||
      (r.cd.length === 13 &&
        r.cd.every((x) => x <= 180) &&
        [r.cd[10], r.cd[12]].every((x) => natural(x) && x <= 3))) &&
    Array.isArray(r.splits) &&
    [
      ...r.cd,
      ...r.splits,
      r.hp,
      r.energy,
      r.gauge,
      r.seconds,
      r.taken,
      r.score,
      r.broken,
      r.kills,
      r.combo,
      r.style,
      r.blocks,
      r.dodges,
      r.ultimate,
      r.impact,
      r.environment,
      r.gp,
      r.xp,
    ].every((x) => Number.isFinite(x) && x >= 0) &&
    r.hp <= 160 &&
    r.energy <= 130 &&
    r.gauge <= 100 &&
    natural(r.style) &&
    r.style <= 6
  )
}
export const clear = (d: Data) => d.campaignClear && d.coreDefeated && d.finalEscape
export const plusReady = (d: Data) => clear(d) && stages.every((s) => d.records[s.id])
export const classic = (r?: Trial | null) => r?.kind === 'rush' && r.index === 1
export const all = () => unlocked(10, 5)
export function project(d: Data, map: string | null) {
  const data = structuredClone(d)
  const r = d.run
  data.run = null
  if (map === 'plus' && d.ng) {
    Object.assign(data, structuredClone(d.ng))
    data.cp.powers = all()
    data.cp.replay = true
    data.powers = all()
  } else if (map === 'run' && r) {
    const boss =
      r.kind === 'rush'
        ? bosses[r.round - 1]
        : r.kind === 'master'
          ? r.index === 9
            ? 6
            : 0
          : r.round % 10 === 0
            ? bosses[(r.round / 10 - 1) % 5]
            : 0
    const id =
      boss || (r.kind === 'endless' ? [2, 3, 4, 9, 10][r.index] : [2, 3, 4, 2, 2, 2, 3, 2, 4][r.index])
    const zone = boss ? stages[id - 1].zones.findIndex((x) => x.elite) : 0
    const a = derive(d.growth, r.buffs, classic(r))
    data.cp = {
      ...checkpoint(id, zone),
      powers: all(),
      hp: r.round === 1 ? a.hp : r.hp,
      energy: r.round === 1 ? (r.kind === 'master' && r.index === 7 ? 25 : a.energy) : r.energy,
      gauge: r.gauge,
    }
    if (r.kind === 'rush' && r.index === 2) data.difficulty = 'NIGHTMARE'
  }
  return data
}
export function merge(d: Data, a: Data, map: string | null) {
  if (map === 'campaign') return a
  const next = { ...d, gp: a.gp, growth: a.growth, settings: a.settings, run: a.run }
  if (map === 'plus') {
    const { cp, seen, open, finished, records, bossRecords, logs } = a
    Object.assign(next, { ng: { cp, seen, open, finished }, records, bossRecords, logs })
  }
  return next
}
export function wave(n: number, arena: number) {
  const codes =
    n <= 5
      ? 'SSS'
      : n <= 10
        ? 'SDG'
        : n <= 15
          ? 'SRN'
          : n <= 20
            ? 'ACD'
            : n <= 25
              ? 'GIC'
              : n <= 30
                ? 'GAGNI'
                : 'GADRNIC'
  const count = Math.min(12, 2 + Math.ceil(n / 4))
  return {
    foes:
      n % 10 ? Array.from({ length: count }, (_, i) => codes[(i + n + arena) % codes.length]).join('') : '',
    hp: Math.min(2.25, 1 + n * 0.02),
    damage: Math.min(1.75, 1 + n * 0.015),
    delay: Math.max(0.65, 1 - 0.006 * n),
    event: n > 40 && n % 2 ? 5 : (n + arena) % 6,
  }
}
