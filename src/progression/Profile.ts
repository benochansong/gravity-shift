import type { CampaignProgress as Data } from '../campaign/CampaignSaveSystem'
import type { Power } from '../campaign/StageConfig'

export const branches = ['POWER', 'MOTION', 'DEFENSE', 'ENERGY', 'MASTERY']
export const colors = ['#ff867a', '#77ffbc', '#80beff', '#ffda68', '#c6a4ff']
export const builds = ['GRAVITY BERSERKER', 'PHANTOM WALKER', 'IRON ORBIT', 'INFINITE CORE', 'VOID EMPEROR']
export const costs = [[250, 500, 750], [400, 700, 1000], [600, 1000, 1500], [900, 1400, 2100], [1600]]
export const skills = [
  'FORCE AMPLIFIER',
  'KINETIC MASTER',
  'CRUSH SPECIALIST',
  'CRITICAL GRAVITY',
  'GRAVITY DESTROYER',
  'LIGHT STEP',
  'DASH ACCELERATOR',
  'AIR WALKER',
  'GRAVITY SURFER',
  'PHANTOM SHIFT',
  'GRAVITY ARMOR',
  'IMPACT RESISTANCE',
  'ORBITAL GUARD',
  'PERFECT GUARD',
  'ABSOLUTE SHIELD',
  'ENERGY CAPACITY',
  'RAPID RECHARGE',
  'ENERGY EFFICIENCY',
  'ULTIMATE ACCELERATOR',
  'OVERDRIVE CORE',
  'FIELD EXPANSION',
  'ZERO EXTENSION',
  'BLACK HOLE EVOLUTION',
  'COLLAPSE AMPLIFIER',
  'SINGULARITY GOD',
]
export const requires: Partial<Record<number, Power>> = {
  1: 'throw',
  2: 'crush',
  6: 'dash',
  12: 'shield',
  20: 'local',
  21: 'zero',
  22: 'hole',
  23: 'collapse',
}
export const effects = [
  '밀기 · 충격파 +5%',
  '투척 · 충돌 +8%',
  '압축 +10%',
  '약점 배율 +0.1',
  '강한 물체 충돌 처치 시 6m 파동 · 5초',
  '이동 +5%',
  '대시 대기 −10%',
  '공중 가속 +10%',
  '운동량 유지|서핑 가속 추가|공중 점프 +1',
  '완벽 회피 시 대시 +1 · 3초 가속 20% · 10초',
  '최대 체력 +10',
  '충돌 저항 +5%p',
  '궤도 물체 +1',
  '방어 +0.05초|방어 +0.10초|방어 +0.10초 · 에너지 +6',
  '치명상 시 HP 1 · 무적 2초 · 180초',
  '최대 에너지 +10',
  '자연 회복 +10%',
  '소비 −5%',
  '궁극기 충전 +10%',
  '에너지 15 이하 시 +25 · 8초 회복 +50% · 90초',
  '국소장 반경 +10%',
  '무중력 +1초',
  '반경 +10%|폭발 +15% 추가|흡수 +2초 추가',
  '궁극기 +10%',
  '궁극기 이후 12m 추가 파동 · 잔해 가속',
]
export function effect(i: number, n: number) {
  if (!n) return '기본'
  const e = effects[i]
  return e.includes('|')
    ? i === 13
      ? e.split('|')[n - 1]
      : e.split('|').slice(0, n).join(' · ')
    : i % 5 === 4
      ? e
      : e.replace(/[\d.]+/, (x) => String(Math.round(+x * n * 10) / 10))
}
export const need = (level: number) => 250 + level * 55
const zeros = (n: number) => Array<number>(n).fill(0)
export type Best = {
  time: number
  score: number
  wave: number
  grade: number
  impact: number
  combo: number
  splits: number[]
}
export const profile = (gp = 0) => ({
  level: 1,
  xp: 0,
  earned: gp,
  spent: 0,
  refunds: 0,
  resets: 0,
  serial: 0,
  ledger: [] as { id: number; event: string; gp: number; xp: number }[],
  ranks: zeros(25),
  paid: zeros(25),
  masters: [] as number[],
  presets: [[], [], []] as number[][],
  deadlines: zeros(5),
  skin: 0,
  skins: [0],
  stats: {} as Record<string, number>,
  trophies: [] as string[],
  best: {} as Record<string, Best>,
  grades: zeros(10),
  cycles: 0,
})
export type Profile = ReturnType<typeof profile>
export const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0)
export function derive(p = profile(), b = zeros(10), classic = false) {
  const { ranks: r, masters, level } = classic ? profile() : p
  return {
    r,
    masters,
    hp: Math.min(160, 99 + level + r[10] * 10 + b[1] * 10),
    energy: 100 + r[15] * 10,
    force: 1 + 0.05 * r[0],
    kinetic: Math.min(1.4, 1 + 0.08 * (r[1] + b[4])),
    crush: 1 + 0.1 * r[2],
    critical: 0.1 * r[3],
    speed: 1 + 0.05 * r[5],
    dash: 1 - 0.1 * r[6],
    air: 1 + 0.1 * r[7],
    surf: r[8],
    charges: 2 + Math.min(1, b[7]),
    resist: 0.05 * r[11],
    slots: 8 + r[12],
    guard: 0.05 * Math.min(2, r[13]),
    regen: Math.min(1.6, 1 + 0.1 * (r[16] + b[2])),
    cost: Math.max(0.65, 1 - 0.05 * r[17]),
    gauge: 1 + 0.1 * r[18],
    radius: 1 + 0.1 * r[20],
    zero: r[21],
    hole: r[22],
    ultimate: 1 + 0.1 * r[23],
    range: 1 + 0.1 * b[3],
    holeCD: 1 - 0.1 * b[5],
    shield: b[6],
    dodge: b[9] * 3,
    phantom: 0,
    overdrive: 0,
    invincible: 0,
  }
}
export function log(d: Data, event: string, gp = 0, xp = 0) {
  const p = d.growth
  if (!Number.isSafeInteger(gp) || d.gp + gp < 0 || !Number.isSafeInteger(xp) || xp < 0)
    throw Error('Invalid transaction')
  d.gp += gp
  if (gp < 0) p.spent -= gp
  else if (event === 'REFUND') p.refunds += gp
  else p.earned += gp
  p.ledger.unshift({ id: ++p.serial, event, gp, xp })
  if (p.ledger.length > 160) p.ledger.pop()
  p.xp += xp
  while (p.level < 30 && p.xp >= need(p.level)) {
    p.xp -= need(p.level)
    p.level++
    log(d, 'LEVEL ' + p.level, 50)
  }
  if (p.level === 30) p.xp = 0
}
export function locked(d: Data, i: number) {
  const r = d.growth.ranks,
    t = i % 5,
    ability = requires[i]
  if (!skills[i] || !costs[t][r[i]]) return 'MAX'
  if (ability && !d.powers.includes(ability)) return '본편 ' + ability.toUpperCase() + ' 필요'
  if (t === 4 && sum(r.slice(i - 4, i)) !== 12) return '계열 일반 기술 모두 MAX 필요'
  if (t && !r[i - 1]) return skills[i - 1] + ' 필요'
  if (d.gp < costs[t][r[i]]) return 'GP 부족'
  return ''
}
export function buy(d: Data, i: number) {
  if (locked(d, i)) return false
  const p = d.growth,
    c = costs[i % 5][p.ranks[i]]
  p.ranks[i]++
  p.paid[i] += c
  log(d, skills[i] + ' LV ' + p.ranks[i], -c)
  check(d)
  return true
}
export function equip(p: Profile, a: number[]) {
  if (a.length > 2 || new Set(a).size !== a.length || a.some((i) => i % 5 !== 4 || !p.ranks[i])) return false
  p.masters = [...a]
  return true
}
export function respec(d: Data) {
  const p = d.growth,
    n = sum(p.paid),
    fee = p.resets ? 500 : 0
  if (!n || n + d.gp < fee) return false
  log(d, 'REFUND', n)
  log(d, 'RESPEC', fee ? -fee : 0)
  p.resets++
  p.ranks.fill(0)
  p.paid.fill(0)
  p.presets = [[], [], []]
  p.masters = []
  return true
}
export const suits = [
  'ORIGINAL GRAVITY SUIT',
  'CRIMSON DESTROYER',
  'PHANTOM SHADOW',
  'IRON GUARDIAN',
  'VOID EMPEROR',
  'GRAVITY GOD',
]
export const conditions = [
  '기본',
  '공격 완성 또는 Lv 10',
  '이동 완성 또는 Lv 15',
  '방어 완성 또는 WAVE 25',
  '특수 완성 또는 보스 러시 클리어',
  'NEW GAME+ 완료 또는 모든 도전 MASTER',
]
export const bossNames = ['IRON WARDEN', 'SKY DEVOURER', 'GRAVITY TITAN', 'EVENT HORIZON', 'GRAVITY CORE']
type Trophy = [string, string, number, number]
export function trophies(d: Data): Trophy[] {
  const p = d.growth,
    s = p.stats,
    r = p.ranks
  const list: Trophy[] = [
    ['FIRST BLOOD', '처치', s.kills, 1],
    ['GRAVITY WARRIOR', '처치', s.kills, 100],
    ['GRAVITY DESTROYER', '처치', s.kills, 1000],
    ['CHAIN MASTER', '콤보', s.combo, 50],
    ['GRAVITY GOD', '스타일', s.style, 6],
    ['PERFECT GUARDIAN', '완벽 방어', s.blocks, 100],
    ['UNTOUCHABLE', '무피해 승리', s.clean, 1],
    ['CRITICAL MASTER', '약점', s.weak, 100],
    ['SKY WALKER', '천장 착지', s.sky, 1],
    ['GRAVITY SURFER', '고속 서핑', s.surf, 1],
    ['ZERO MASTER', '무중력 처치', s.zero, 50],
    ['BLACK HOLE LORD', '블랙홀', s.holes, 100],
    ['ORBITAL KING', '연속 궤도 처치', s.volley, 2],
    ['WORLD BREAKER', '구역 내 파괴', s.breaks, 15],
    ['COLLAPSE MASTER', '궁극기', s.ultimate, 50],
    ['BOSS MASTER', '러시 승리', s.rush, 1],
    ['PERFECT BOSS', '무피해 보스', s.perfect, 1],
    ['FIRST UPGRADE', '강화', sum(r), 1],
    ['SKILL SPECIALIST', '단일 기술', Math.max(...r), 3],
    ['FULL EVOLUTION', '강화', sum(r), 65],
    ['SURVIVOR', '완료 웨이브', s.wave, 10],
    ['ELITE SURVIVOR', '완료 웨이브', s.wave, 25],
    ['ENDLESS LEGEND', '완료 웨이브', s.wave, 50],
    ['BEYOND GRAVITY', '완료 웨이브', s.wave, 100],
    ['SECOND AWAKENING', 'NG+', p.cycles, 1],
    ['REALITY LEGEND', 'NG+', p.cycles, 5],
    ['MASTER OF ALL', 'MASTER', p.grades.filter((g) => g === 5).length, 10],
    ['ARCHIVE COMPLETE', '로그', d.logs.length, 20],
    ['EVASION', '완벽 회피', s.dodges, 25],
    ['REFLEX', '완벽 방어', s.blocks, 1],
    ['SINGULARITY', '블랙홀', s.holes, 1],
    ['EVENTIDE', '궁극기', s.ultimate, 1],
    ['WRECKER', '누적 파괴', s.destroyed, 100],
    ['METEOR', '단일 충돌', s.impact, 120],
    ['ORBIT', '레벨', p.level, 10],
    ['ZENITH', '레벨', p.level, 30],
    ['TRIAL', '도전 완료', p.grades.filter(Boolean).length, 1],
    ['DECATHLON', '도전 완료', p.grades.filter(Boolean).length, 10],
    ['LIBERATION', '정식 엔딩', Number(d.campaignClear), 1],
    ['PACEMAKER', '누적 피해', s.damage, 10000],
    ['NIGHT RUN', '악몽 러시', s.nightmare, 1],
    ['ORIGIN', '클래식 러시', s.classic, 1],
    ['AFTERIMAGE', '콤보', s.combo, 15],
  ]
  bossNames.forEach((id, i) =>
    list.push([
      ['IRON BREAKER', 'SKY CONQUEROR', 'TITAN SLAYER', 'VOID WALKER', 'REALITY SAVIOR'][i],
      id,
      Number(d.bosses.includes(id) || !!s[id]),
      1,
    ]),
  )
  branches.forEach((name, i) =>
    list.push([name + ' MASTER', '계열 강화', sum(r.slice(i * 5, i * 5 + 5)), 13]),
  )
  return list
}
export function check(d: Data) {
  const p = d.growth
  for (const [name, , value, goal] of trophies(d))
    if (value >= goal && !p.trophies.includes(name)) {
      p.trophies.push(name)
      log(d, '★ ' + name, 25, 20)
    }
  ;[
    true,
    p.level >= 10 || p.ranks[4],
    p.level >= 15 || p.ranks[9],
    p.ranks[14] || p.stats.wave >= 25,
    p.ranks[24] || p.stats.rush,
    p.cycles || p.grades.every((g) => g === 5),
  ].forEach((ok, i) => {
    if (ok && !p.skins.includes(i)) p.skins.push(i)
  })
}

export const natural = (v: number) => Number.isSafeInteger(v) && v >= 0
export const validArray = (a: number[], n: number, max: number) =>
  Array.isArray(a) && a.length === n && a.every((x) => natural(x) && x <= max)
export function valid(d: Data) {
  const p = d.growth
  if (
    !p ||
    ![p.level, p.xp, p.serial, p.earned, p.spent, p.refunds, p.cycles, p.resets, p.skin].every(natural) ||
    p.level < 1 ||
    p.level > 30 ||
    p.xp >= need(p.level) ||
    p.earned + p.refunds - p.spent !== d.gp ||
    !validArray(p.ranks, 25, 3) ||
    !validArray(p.paid, 25, 100000) ||
    sum(p.paid) + p.refunds + 500 * Math.max(0, p.resets - 1) !== p.spent ||
    !validArray(p.grades, 10, 5) ||
    !validArray(p.deadlines, 5, Number.MAX_SAFE_INTEGER) ||
    !Array.isArray(p.skins) ||
    !p.skins.includes(p.skin) ||
    !p.skins.every((i) => natural(i) && !!suits[i]) ||
    !Array.isArray(p.trophies) ||
    new Set(p.trophies).size !== p.trophies.length ||
    !p.trophies.every((x) => typeof x === 'string') ||
    !Array.isArray(p.ledger) ||
    p.ledger.length > 160 ||
    p.ledger.some(
      (l, i) =>
        l.id !== p.serial - i ||
        !natural(l.id) ||
        typeof l.event !== 'string' ||
        !Number.isSafeInteger(l.gp) ||
        !natural(l.xp),
    ) ||
    !Array.isArray(p.presets) ||
    p.presets.length !== 3 ||
    [p.masters, ...p.presets].some((a) => !Array.isArray(a) || !equip({ ...p }, a)) ||
    typeof p.stats !== 'object' ||
    !p.stats ||
    Array.isArray(p.stats) ||
    Object.values(p.stats).some((v) => !Number.isFinite(v) || v < 0) ||
    typeof p.best !== 'object' ||
    !p.best ||
    Array.isArray(p.best) ||
    Object.values(p.best).some(
      (v) =>
        ![v.wave, v.time, v.grade, v.score, v.combo, v.impact].every((x) => Number.isFinite(x) && x >= 0) ||
        !Array.isArray(v.splits) ||
        !v.splits.every(Number.isFinite),
    )
  )
    return false
  return p.ranks.every((n, i) =>
    !n
      ? !p.paid[i]
      : p.paid[i] > 0 &&
        n <= costs[i % 5].length &&
        (i % 5 === 0 || p.ranks[i - 1]) &&
        (i % 5 !== 4 || sum(p.ranks.slice(i - 4, i)) === 12) &&
        (!requires[i] || d.powers.includes(requires[i]!)),
  )
}
