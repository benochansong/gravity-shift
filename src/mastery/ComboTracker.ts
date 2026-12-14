import { balance as cfg, rank, multiplier } from './CombatBalanceConfig'
export const recipes = [
  ['GRAVITY HAMMER', '상향 · 부유 · 하향 압축 · 강한 착지', 'up lift down land'],
  ['ORBITAL STRIKE', '공중 대시 · 당기기 · 투척 · 공중 명중', 'dashAir pull launch aerial'],
  ['ZERO BOMB', '무중력 부유 · 최대 파동 2기', 'float doubleWave'],
  ['REVERSE EXECUTION', '반전 · 낙하 · 재전환 · 잔해 명중', 'reverse falling turn debris'],
  ['PERFECT COUNTER', '완벽 방어 · 일제 발사 · 처치', 'block volley orbitKill'],
  ['BLACK HOLE STORM', '다중 흡수 · 폭발 · 연쇄 충돌', 'mass burst chain'],
  ['SKY COLLAPSE', '반전 · 지지대 파괴 · 붕괴 · 적 피해', 'reverse support collapse rubbleHit'],
  ['DEBRIS APOCALYPSE', '파괴 · 파편 방어 · 대시 · 발사 · 2기 처치', 'break scrap dash volley multiKill'],
  ['WORLD BREAKER', '붕괴 · 잔해 흡수 · 폭발 · 추가 붕괴', 'collapse swallow burst more'],
  [
    'TOTAL GRAVITY COLLAPSE',
    '무중력 · 국소장 · 블랙홀 흡수 · 궁극기 2기',
    'zero field absorb ultimate finish',
  ],
].map(([name, hint, sequence], i) => ({ name, hint, steps: sequence.split(' '), points: cfg.bonuses[i] }))
type Proof = { time: number; tag: string; target: number; root: number }
export class ComboTracker {
  proofs: Proof[] = []
  awards: string[] = []
  private paid = new Map<number, { time: number; index: number; points: number }>()
  unique = new Set<string>()
  recent = new Map<string, number>()
  count = 0
  max = 0
  until = 0
  style = 0
  best = 0
  last = -100
  hold = 0
  goal = false
  category = ''
  private previous = ''
  private repeats = 0
  private air = 0
  private debris = 0
  private guard = -10
  get grade() {
    return rank(this.style)
  }
  get multiplier() {
    return multiplier(this.count)
  }
  get diversity() {
    return this.recent.size
  }
  get progress() {
    return recipes.map((_, i) => this.sequence(i).length)
  }
  private sequence(i: number) {
    const rule = recipes[i],
      proof: Proof[] = []
    for (let k = this.proofs.length - 1; k >= 0 && proof.length < rule.steps.length; k--) {
      const p = this.proofs[k]
      if (p.tag !== rule.steps[rule.steps.length - proof.length - 1]) continue
      if (proof.length) {
        const end = proof[0]
        if ([0, 2, 3].includes(i) && p.target && end.target && p.target !== end.target) continue
        if ([1, 4, 5, 7, 8, 9].includes(i) && p.root && end.root && p.root !== end.root) continue
      }
      proof.push(p)
    }
    return proof
  }
  mark(tag: string, time: number, target = 0, root = 0) {
    if (tag === 'block') this.guard = time
    if (
      this.proofs.some((p) => p.tag === tag && p.root === root && p.target === target && time - p.time < 0.18)
    )
      return
    this.proofs.push({ tag, time, target, root })
    if (this.proofs.length > 256) this.proofs.shift()
    for (let i = recipes.length - 1; i >= 0; i--) {
      const r = recipes[i]
      if (r.steps.at(-1) !== tag) continue
      const proof = this.sequence(i)
      if (proof.length === r.steps.length && time - proof.at(-1)!.time <= 16) return r
    }
  }
  paidPoints(root: number) {
    return this.paid.get(root)?.points ?? 0
  }
  grant(name: string, root: number, time: number, points = 1) {
    const prev = this.paid.get(root)
    if (prev && prev.points >= points) return false
    const index = prev?.index ?? this.awards.length
    this.paid.set(root, { time, index, points })
    this.awards[index] = name
    return true
  }
  hit(
    time: number,
    window: number,
    ability: string,
    points: number,
    options: {
      air?: boolean
      debris?: boolean
      structure?: boolean
      critical?: boolean
      chain?: boolean
      wall?: boolean
      clean?: boolean
    } = {},
  ) {
    if (time >= this.until) this.count = 0
    this.count++
    this.max = Math.max(this.count, this.max)
    this.until = time + window
    this.last = time
    const fresh = !this.recent.has(ability)
    this.recent.set(ability, time)
    this.repeats = this.previous === ability ? this.repeats + 1 : 0
    this.air = options.air ? this.air + 1 : 0
    this.debris = options.debris ? this.debris + 1 : 0
    this.category =
      time - this.guard < 3 && ability !== 'block'
        ? 'DEFENSE'
        : ability === 'collapse' && this.count > 1
          ? 'ULTIMATE'
          : options.structure
            ? 'ENVIRONMENT'
            : options.chain
              ? 'CHAIN'
              : this.debris >= 2
                ? 'DEBRIS'
                : this.air >= 2
                  ? 'AIR'
                  : this.previous && this.previous !== ability
                    ? 'GRAVITY'
                    : 'HIT'
    this.previous = ability
    const boost =
      (fresh ? 90 : 0) +
      (options.air ? 45 : 0) +
      (options.wall ? 55 : 0) +
      (options.structure ? 90 : 0) +
      (options.debris ? 45 : 0) +
      (options.chain ? 80 : 0) +
      (options.critical ? 100 : 0) +
      (options.clean ? 25 : 0)
    const gain =
      ability === 'dodge' ? 150 : (120 + boost + Math.min(160, points * 0.3)) / (1 + 0.6 * this.repeats)
    this.raise(gain)
    return Math.round(points * this.multiplier * (1 + Math.min(0.4, (this.diversity - 1) * 0.08)))
  }
  raise(n: number) {
    this.style = Math.max(0, Math.min(9000, this.style + n))
    this.best = Math.max(this.best, this.grade)
  }
  hurt() {
    this.count = this.air = this.debris = 0
    this.until = 0
    this.raise(-Math.max(150, this.style * 0.18))
  }
  tick(time: number, dt: number, combat: boolean) {
    if (time >= this.until) this.count = this.air = this.debris = 0
    for (const [k, t] of this.recent) if (time - t > 10) this.recent.delete(k)
    for (const [k, t] of this.paid) if (time - t.time > 20) this.paid.delete(k)
    while (this.proofs.length && time - this.proofs[0].time > 16) this.proofs.shift()
    if (time - this.last > 10) this.previous = ''
    if (combat && time - this.last > 3) this.raise(-dt * 135)
    this.hold = this.grade === 6 && time - this.last <= 4 && combat ? this.hold + dt : 0
    if (this.hold >= cfg.goal) this.goal = true
  }
}
