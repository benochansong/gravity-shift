import { encounter, type BossPort } from './BossEncounter'
export type { BossPort } from './BossEncounter'
import { Vector3 } from 'three'
import type { Game } from '../core/Game'
import { enemyCodes, hints, type Goal, type Point } from './StageConfig'
import type { StageLoader } from './StageLoader'
import { config } from '../config/GameConfig'
import { duration } from './StageRegistry'
export const titles: Record<Goal | 'exit', string> = {
  network: '발전 코어 차단',
  tune: '단자 조율',
  ride: '녹색 원반 위에 탑승',
  dock: '원반 높이 4m 이상에서 L',
  reroute: '새 회랑 위에서 L · 경로 고정',
  portal: '차원문 통과',
  cargoGate: '녹색 구체를 보라색 문에 투척',
  links: '외곽 연결 장치 파괴',
  jammer: '교란기 파괴 또는 부대 전멸',
  districts: '중력 구역 조사',
  forceSeal: 'L · 힘의 봉인 해제',
  spaceSeal: 'L · 공간의 봉인 해제',
  controlSeal: 'L · 통제의 봉인 해제',
  vacate: 'F · 붉은 장벽에 블랙홀 생성',
  train: '조작 훈련',
  wall: '3 · 왼쪽 벽면 착지',
  roof: '2 · 천장의 표식에 착지',
  tower: '고층 제어실 옥상에 착지',
  fight: '경비 부대 제압',
  glass: '청색 격벽에 밀기 또는 투척',
  field: 'B+4 → 녹색 구체 근처에 E · 오른쪽으로 이동',
  press: '주황 구체 아래 바닥에 E 길게 · 압축',
  carry: '녹색 구체를 우클릭으로 잡아 표식에 옮기기',
  zero: '표식 근처에서 Z 무중력장 안으로 진입',
  rise: '2 · 상승 게이트',
  drop: '1 · 하강 게이트',
  cross: '중앙 통로 돌파',
  drift: '공중 항로 통과',
  switch: 'L · 통제 장치 해제',
  uplink: 'L · 외부 연결선 복구',
  data: 'L · GRAVITY CORE 좌표 복사',
  power: '전력 공급',
  exit: '다음 구역으로',
}
export class EncounterManager {
  waves: string[]
  total = 0
  next = 1
  intro = ''
  boss = false
  defeated = false
  private wave = 0
  constructor(
    private g: Game,
    private stage: StageLoader,
    private port?: BossPort,
  ) {
    if (stage.zone.elite) this.next = 0
    this.waves = stage.zone.foes?.split(' ') || []
    if (g.cycle && this.waves.length && !stage.zone.elite)
      this.waves.push(['IR', 'NG', 'ICD', 'GAN', 'GRIC'][stage.data.growth.cycles % 5])
    this.total = this.waves.join('').length
  }
  get clear() {
    return this.stage.zone.elite && this.port
      ? this.defeated
      : this.g.enemies!.kills >= this.total && !this.g.enemies!.waves.left
  }
  tick() {
    const m = this.g.enemies!,
      z = this.stage.zone
    if (this.boss || m.waves.left || m.time < this.next) return
    if (z.elite && this.port) {
      this.boss = true
      this.port.start(
        encounter(
          this.g,
          this.stage,
          z.elite,
          () => (this.defeated = true),
          (n) => (this.intro = 'PHASE ' + n),
        ),
      )
      return
    }
    if (!this.waves.length) return
    const squad = this.waves.shift()!
    const newType = Array.from(squad)
      .reverse()
      .find((t) => !this.stage.data.seen.includes('unit' + t))
    if (newType) this.intro = hints[newType as keyof typeof hints]
    for (const t of squad) {
      if (!this.stage.data.seen.includes('unit' + t)) this.stage.data.seen.push('unit' + t)
      m.waves.spawn.queue.push(enemyCodes[t as keyof typeof enemyCodes])
    }
    if (this.wave++ > 0) {
      m.damage.health = Math.min(this.g.upgrades.hp, m.damage.health + 22)
      this.g.battle!.energy.add(28, '구역 보급')
      this.g.battle!.cells.spawn(0, new Vector3(2, 1, -3))
    }
    this.next = m.time + 4
  }
}
export class ObjectiveManager {
  completed = new Set<Goal>()
  activated = new Set<Goal>()
  carried = false
  jumped = false
  moved = false
  directions = new Set<number>()
  aimed = false
  interacted = false
  skip = false
  target = new Vector3()
  constructor(
    private g: Game,
    private stage: StageLoader,
    public encounter: EncounterManager,
  ) {}
  get tasks() {
    return this.stage.zone.goals
  }
  get current(): Goal | 'exit' {
    return this.tasks.find((k) => !this.completed.has(k)) ?? 'exit'
  }
  get training() {
    return !this.moved
      ? 'WASD · 출발점에서 2m 이동'
      : !this.g.campaign?.looked
        ? '클릭 후 마우스로 시점 이동'
        : !this.jumped
          ? 'Space · 점프'
          : this.directions.size < 2
            ? '1–6 · 다른 방향으로 두 번 전환 ' + this.directions.size + '/2'
            : !this.aimed
              ? '다른 면을 조준하고 Q로 전환'
              : '완료'
  }
  get label() {
    const k = this.current
    if (k === 'train') return this.training + '　[H 생략]'
    if (k === 'carry' && !this.carried) return '우클릭 유지 · 녹색 구체 잡기'
    if (k === 'fight' && this.encounter.boss) return this.stage.zone.elite!
    if (k === 'fight')
      return (
        (this.stage.zone.elite ? '엘리트 부대' : '경비 부대') +
        ' 제압 ' +
        this.g.enemies!.kills +
        '/' +
        this.encounter.total
      )
    return this.stage.late?.label(k) ?? titles[k]
  }
  position(k = this.current) {
    const m = this.g.enemies!,
      p = this.target
    const late = this.stage.late?.point(k)
    if (late) return p.copy(late)
    if (k === 'fight') {
      if (this.g.boss) return p.copy(this.g.boss.model.core.sphere.center)
      let min = Infinity
      for (const e of m.units.values()) {
        const dist = e.pos.distanceTo(m.player)
        if (dist < min) {
          min = dist
          p.copy(e.pos)
        }
      }
      if (min !== Infinity) return p
      return p.set(0, 2, 0)
    }
    if (k === 'carry' && !this.carried) return p.copy(this.stage.cores.get(k)!.body.position)
    if (k === 'field' && !this.activated.has(k)) return p.copy(this.stage.cores.get(k)!.body.position)
    return p.fromArray(this.stage.points[k]!)
  }
  reset() {
    for (const [k, o] of this.stage.cores)
      if (!this.completed.has(k)) {
        if (this.g.combat!.abilities.held === o) this.g.combat!.abilities.action('Drop')
        this.g.advanced!.forget(o.body)
        o.reset()
        this.activated.delete(k)
      }
    this.carried = false
  }
  prepare() {
    for (const [k, o] of this.stage.cores) {
      const b = o.body
      if (k === 'press' && !this.activated.has(k)) o.reset()
      if (k === 'field' && !this.activated.has(k)) o.reset()
      if (k === 'carry' && this.g.combat!.abilities.held === o) this.carried = true
      if (k === 'field' && Math.abs(b.position.x + 10) > 13 && !this.completed.has(k)) {
        o.reset()
        this.activated.delete(k)
      }
    }
  }
  tick() {
    const { g, stage } = this,
      p = new Vector3().copy(g.player.body.position),
      axis = g.physics.gravity.index
    if (g.controller.state.state === 'JUMP') this.jumped = true
    if (
      (g.input.keys.has('KeyW') ||
        g.input.keys.has('KeyA') ||
        g.input.keys.has('KeyS') ||
        g.input.keys.has('KeyD')) &&
      p.distanceTo(new Vector3(...(stage.cp.position as Point))) > 2
    )
      this.moved = true
    const near = (k: Goal | 'exit', r = 3.2) => p.distanceTo(new Vector3(...stage.points[k]!)) < r
    const check = (k: Goal) => {
      const extra = stage.late?.check(k, g, this)
      if (extra !== undefined) return extra
      const o = stage.cores.get(k)
      if (o) {
        const f = g.physics.gravity.resolver.field(o.body)
        if (
          f &&
          f.owner === g.player.body.id &&
          ((k === 'field' && f.kind === 'local' && 'direction' in f && f.direction.x > 0.8) ||
            (k === 'press' && f.kind === 'crush'))
        )
          this.activated.add(k)
        const d = new Vector3().copy(o.body.position).distanceTo(new Vector3(...stage.points[k]!))
        return k === 'carry'
          ? this.carried && d < 2.3
          : this.activated.has(k) && d < (k === 'press' ? 0.48 : 1.6)
      }
      switch (k) {
        case 'train':
          return this.skip || this.training === '완료'
        case 'fight':
          return this.encounter.clear
        case 'glass':
          return stage.glass?.removed
        case 'wall':
          return axis === 2 && g.player.grounded && p.x < -28
        case 'roof':
          return axis === 1 && g.player.grounded && near(k, 5)
        case 'tower':
          return g.player.grounded && near(k, 5)
        case 'zero':
          return (
            g.controller.zero &&
            near(k, 4) &&
            g.fields!.fields.some((f) => !f.hostile && f.kind === 'zero' && f.targets.has(g.player.body))
          )
        case 'rise':
          return axis === 1 && near(k, 5)
        case 'drop':
          return axis === 0 && near(k, 5)
        case 'cross':
        case 'drift':
          return near(k, 4)
        default:
          return this.interacted && near(k)
      }
    }
    const before = this.current
    for (const k of stage.zone.parallel ? this.tasks : [before])
      if (k !== 'exit' && !this.completed.has(k) && check(k)) this.completed.add(k)
    this.interacted = false
    if (before !== this.current) g.sound.tone(520, 1100, 0.1, 0.28)
    return before === 'exit' && near('exit', 3.6)
  }
}

export class HazardManager {
  left = 0
  warning = ''
  private turn = 0
  private alarm = -1
  private lastHit = -1
  private fallen = 0
  constructor(
    private g: Game,
    private s: StageLoader,
  ) {
    this.left = duration(s.zone.timer ?? 0, s.data.difficulty)
  }
  tick(time: number, last: number) {
    const { zone: z, machine } = this.s,
      { g } = this,
      p = g.player.body.position
    this.warning = ''
    if (z.timer) this.left = Math.max(0, this.left - config.step)
    const period = z.hazard === 'pulse' ? 10 : 14
    const cycle = time % period
    if (!this.s.late && (z.timer || z.hazard === 'pulse')) {
      if (cycle > period - 3) {
        this.warning =
          '⚠ ' +
          (this.turn % 2 ? '바닥 ↓' : '천장 ↑') +
          ' 전환 ' +
          Math.ceil(period - cycle) +
          '초 · 1–6 수동 우선'
        if (this.alarm !== this.turn) {
          this.alarm = this.turn
          g.sound.tone(380, 800, 0.09, 0.6)
        }
      }
      if (time >= (this.turn + 1) * period) {
        this.turn++
        if (time - last > 1.2) g.campaign?.automatic(this.turn % 2 ? 1 : 0)
      }
    }
    if ((z.timer || z.hazard === 'fall') && this.fallen < 3) {
      const at = 6 + 7 * this.fallen
      if (time > at - 2) this.warning = '붕괴 임박 · 중앙 회랑 이탈'
      if (time > at) {
        if (this.s.late) g.sound.tone(185, 34, 0.11, 0.65, 'sawtooth')
        const n = this.s.supports[this.fallen++]
        if (n && !n.removed)
          g.destruction!.hit(n, {
            id: 'fall' + n.id,
            direction: new Vector3(0, -1, 0),
            point: n.center,
            amount: 10000,
            depth: 0,
          })
      }
    }
    if (this.s.late) this.warning = this.s.late.before(g, time, last) || this.warning
    const shuttle = this.s.shuttle
    if (shuttle) {
      this.s.update(time)
      g.physics.collisions.updateBox(shuttle.box, shuttle.model.position, shuttle.size)
    }
    const t = time % 5
    let danger = false
    if (z.hazard === 'spin') {
      machine.rotation.z = time * 0.9
      const angle = Math.atan2(p.y - 4, p.x) - machine.rotation.z
      if (Math.abs(p.z - 3) < 8) this.warning = '회전 날 · 외곽으로 우회'
      danger = Math.abs(p.z - 3) < 0.9 && Math.hypot(p.x, p.y - 4) < 7 && Math.abs(Math.sin(angle * 4)) < 0.5
    }
    if (z.hazard === 'press') {
      machine.position.y = 1.5 + Math.min(1, Math.abs(t - 3) * 2) * 8
      if (t > 1 && t < 3.5) this.warning = '프레스 하강 · 중앙 이탈'
      danger = Math.abs(p.x) < 4 && Math.abs(p.z - 3) < 3 && Math.abs(p.y - machine.position.y) < 2.4
    }
    if (danger && time - this.lastHit > 1) {
      g.battle!.receive(18, 'environment')
      this.lastHit = time
    }
    return !!z.timer && !this.left
  }
}
