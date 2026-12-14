import * as T from 'three'
import type { Game } from '../core/Game'
import type { StageLoader } from './StageLoader'
import type { DestructionCity } from '../levels/DestructionCity'
import type { DestructibleObject } from '../destruction/DestructibleObject'
import type { Goal, Point } from './StageConfig'
import type { ObjectiveManager } from './Objectives'
import { ChapterArt } from './ChapterArt'
import { chambers, EnvironmentGravity } from './EnvironmentGravity'
import { MovingArena } from './MovingArena'
import { GravityPortalSystem } from './GravityPortalSystem'
import { mesh, light } from '../utils/mesh'
const V = T.Vector3
const seals = { forceSeal: [14, 2, 4], spaceSeal: [-12, 2, -14], controlSeal: [0, 2, -20] } satisfies Record<
  string,
  Point
>
const sideLabels = [
  ['폭풍 무피해', '코어 8타', '발전 기록'],
  ['붕괴 무재시작', '공중 콤보', '신속 탈출'],
  ['30초 해제', 'SSS', '특수 부대'],
  ['황금 문', '3종 장 연계', '차원 기록'],
  ['세 봉인', '최종 콤보', '탈출 무재시작'],
]
export class LateSector {
  art: ChapterArt
  gravity: EnvironmentGravity
  arena: MovingArena
  portals: GravityPortalSystem
  links: DestructibleObject[] = []
  jamRing?: T.Mesh
  jam?: DestructibleObject
  barrier?: DestructibleObject
  nodes: T.Mesh[] = []
  solved = new Set<number>()
  private lastDamage = 0
  private hurt = false
  private kinds = new Set<string>()
  private stamps = new Set<number>()
  side: boolean[]
  labels: string[]
  constructor(
    private s: StageLoader,
    c: DestructionCity,
  ) {
    const { zone: z, stage, cp } = s
    this.labels = sideLabels[stage.id - 6]
    this.side = [...cp.side]
    this.art = new ChapterArt(s, c)
    this.gravity = new EnvironmentGravity(s, c.scene)
    this.arena = new MovingArena(s, c)
    this.portals = new GravityPortalSystem(s, c, this.gravity)
    if (z.jam) this.jam = c.node('교란기', 'lightMetal', 'connector', [15, 2, -8], [2, 4, 2], 6)
    if (this.jam) {
      const ring = mesh(c.scene, new T.TorusGeometry(16, 0.06, 6, 56), light(0xff5055), 15, 0.1, -8)
      ring.rotation.x = Math.PI / 2
      this.jamRing = ring
    }
    if (z.goals.includes('vacate'))
      this.barrier = c.node('폐쇄 격벽', 'lightMetal', 'wall', [0, 2, 11], [8, 4, 1], 7)
    if (z.elite === 'GRAVITY CORE')
      for (const x of [-15, 0, 15])
        this.links.push(c.node('중력 연결부', 'lightMetal', 'connector', [x, 2, x ? -9 : -19], [2, 4, 2], 7))
    if (z.goals.includes('districts') || z.goals.includes('network') || z.goals.includes('tune')) {
      const count = z.goals.includes('tune') ? 2 : z.goals.includes('network') ? 4 : 5
      for (const [i, p] of chambers.slice(0, count).entries()) {
        this.nodes.push(
          mesh(
            c.scene,
            new T.OctahedronGeometry(0.88),
            light([0x479aff, 0xff5262, 0x23ffc9, 0x23ffc9, 0xffffff][i]),
            ...p,
          ),
        )
        if (count === 4) c.label(['A / Z', 'B / E HOLD', 'C / E', 'D / E →'][i], p[0], p[1] + 2, p[2], 4)
      }
    }
    if (z.goals.includes('forceSeal'))
      for (const p of Object.values(seals))
        this.nodes.push(mesh(c.scene, new T.TorusKnotGeometry(0.86, 0.17, 48, 6), light(0xff9675), ...p))
  }
  suppressed(p: T.Vector3) {
    return this.jam && !this.jam.removed && this.jam.center.distanceTo(p) < 16
  }
  get next() {
    return this.nodes.findIndex((_, i) => !this.solved.has(i))
  }
  label(k: Goal | 'exit') {
    const i = this.next
    switch (k) {
      case 'network':
        return '코어 ' + this.solved.size + '/4 · ' + ['A에 Z', 'B에 E 길게', 'C에 E', 'D에 B+4 → E'][i]
      case 'tune':
        return (i ? '저중력 단자 · 2' : '고중력 단자 · 1') + ' 누른 뒤 L'
      case 'districts':
        return '중력 구역 조사 ' + this.solved.size + '/5'
      case 'dock':
        return '높이 ' + this.arena.deck.position.y.toFixed(1) + 'm / 4m 도달 시 L'
      case 'portal':
        return this.portals.progress ? '2로 천장 이동 · 청색 문' : '보라색 문 통과 · 1/2'
      case 'links':
        return '연결 장치 파괴 ' + this.links.filter((n) => n.removed).length + '/3'
      case 'reroute':
        if (!this.arena.phase) return '재배치 대기 · 회랑 외부로'
    }
  }
  point(k: Goal | 'exit') {
    switch (k) {
      case 'network':
      case 'tune':
      case 'districts':
        return this.nodes[this.next]?.position
      case 'forceSeal':
      case 'spaceSeal':
      case 'controlSeal':
        return new V(...seals[k])
      case 'vacate':
        return this.barrier?.center
      case 'jammer':
        return this.jam?.center
      case 'links':
        return this.links.find((n) => !n.removed)?.center
      case 'portal':
        return this.portals.gate
      case 'cargoGate':
        return new V().copy(this.s.cores.get(k)!.body.position)
      case 'ride':
      case 'dock':
        return this.arena.deck.position
      case 'reroute':
        return this.arena.phase ? this.arena.link : new V(10, 5, -3)
    }
  }
  private solve(i: number, g: Game) {
    if (i < 0 || this.solved.has(i)) return
    this.solved.add(i)
    const m = this.nodes[i]
    m.visible = false
    g.advanced!.effects.flash(m.position, 0x47ffcb, 4)
    this.art.rotor.scale.multiplyScalar(0.88)
    g.sound.tone(330, 1250, 0.08, 0.36)
  }
  check(k: Goal, g: Game, o: ObjectiveManager) {
    const p = g.player.body.position,
      axis = g.physics.gravity.index
    switch (k) {
      case 'network':
        this.nodes.forEach((node, i) => {
          if (
            g.fields!.fields.some(
              (f) =>
                f.active &&
                !f.hostile &&
                f.kind === ['zero', 'crush', 'local', 'local'][i] &&
                (i !== 3 || f.direction.x > 0.9) &&
                f.center.distanceTo(node.position) <= f.radius,
            )
          )
            this.solve(i, g)
        })
        return this.solved.size === 4
      case 'tune':
        if (o.interacted && this.next === axis && this.point(k)!.distanceTo(p) < 4) this.solve(axis, g)
        return this.solved.size === 2
      case 'districts':
        this.solve(this.gravity.visit(g), g)
        return this.solved.size === 5
      case 'forceSeal':
      case 'spaceSeal':
      case 'controlSeal':
        if (!o.interacted || this.point(k)!.distanceTo(p) > 3.5) return false
        this.solve(Object.keys(seals).indexOf(k), g)
        return true
      case 'ride':
        return this.arena.ridden > 0.35
      case 'dock':
        return o.interacted && this.arena.contact && this.arena.dock
      case 'reroute':
        return !!this.arena.phase && o.interacted && this.arena.link.distanceTo(p) < 3.5
      case 'portal':
        return this.portals.progress === 2
      case 'cargoGate':
        return this.portals.cargo
      case 'jammer':
        if (o.encounter.clear && !this.jam!.removed)
          g.destruction!.hit(this.jam!, {
            id: 'offline',
            point: this.jam!.center,
            direction: new V(0, 1, 0),
            depth: 0,
            amount: 2000,
          })
        return this.jam!.removed
      case 'links':
        return this.links.every((n) => n.removed)
      case 'vacate': {
        const n = this.barrier!,
          h = g.advanced!.hole
        if (!n.removed && h.active && h.center.distanceTo(n.center) < h.radius)
          g.destruction!.hit(n, {
            id: 'vacate',
            point: n.center,
            direction: new V(0, 1, 0),
            depth: 0,
            amount: 2000,
          })
        return n.removed
      }
    }
  }
  sound(g: Game, t: number, fast: boolean) {
    const pan = Math.sin(t * 0.7)
    switch (this.s.stage.id) {
      case 6:
        g.sound.tone(74, fast ? 112 : 72, 0.018, 0.84, 'sawtooth', pan)
        break
      case 7: {
        const speed = Math.min(30, Math.abs(g.player.body.velocity.y))
        g.sound.tone(95 + speed * 3, 60, 0.014 + speed * 0.0012, 0.95, 'triangle', pan)
        break
      }
      case 8:
        if (fast) g.sound.tone(156, 78, 0.024, 0.17, 'square', pan)
        break
      case 9:
        g.sound.tone(185 + pan * 28, 360, 0.022, 1.18, 'sine', pan)
        break
      case 10:
        g.sound.tone(fast ? 162 : 108, 54, 0.043, fast ? 0.32 : 1.15, 'triangle', pan)
        break
    }
  }
  before(g: Game, t: number, last: number) {
    if (this.jamRing) this.jamRing.visible = !this.jam!.removed
    this.gravity.tick(g, t, last)
    this.art.tick(t)
    this.arena.before(g, t)
    this.portals.tick(g, t, this.arena.phase)
    if (this.gravity.warning) return this.gravity.warning
    if (this.portals.blocked) return '출구 막힘 · 물체를 이동하세요'
    if (this.portals.closed && this.s.zone.timer) return '차원문 재충전 · ' + Math.ceil(13 - (t % 13)) + '초'
    return this.arena.warning
  }
  readout(g: Game, t: number) {
    const height =
      this.s.stage.id === 7
        ? '　고도 ' + Math.round(30 * (1 + this.s.cp.zone) + g.player.body.position.y) + 'm'
        : ''
    return (
      this.gravity.readout(g, t) +
      height +
      (this.s.zone.goals.includes('forceSeal') ? '　봉인 ' + this.solved.size + '/3' : '') +
      (this.suppressed(g.enemies!.player) ? '　교란 중' : '')
    )
  }
  track(g: Game, o: ObjectiveManager, t: number, left: number) {
    const { cp, stage, zone, data } = this.s,
      c = g.battle!.combo,
      m = g.enemies!,
      v = this.side
    const done = o.encounter.clear,
      logs = data.logs.some((i) => Math.floor(i / 2) === stage.id - 1)
    switch (stage.id) {
      case 6:
        if (this.gravity.active && m.damage.taken > this.lastDamage) this.hurt = true
        this.lastDamage = m.damage.taken
        v[0] ||= !!zone.foes && done && this.gravity.exposures > 0 && !this.hurt
        v[1] ||= c.count >= 8 && this.nodes.some((n) => n.position.distanceTo(g.player.body.position) < 9)
        v[2] = logs
        break
      case 7:
        v[0] ||= cp.zone === 3 && !cp.retries && o.current === 'exit'
        v[1] ||= !!zone.falling && c.unique.size > 0
        v[2] ||=
          !!zone.timer &&
          left > 45 &&
          o.current === 'exit' &&
          new V(...this.s.points.exit!).distanceTo(g.player.body.position) < 3.6
        break
      case 8:
        v[0] ||= t <= 30 && o.completed.has('jammer')
        v[1] ||= c.best >= 6
        v[2] ||= cp.zone === 4 && done
        break
      case 9:
        v[0] ||= this.portals.hidden
        if (!c.count) this.kinds.clear()
        for (const f of g.fields!.fields)
          if (!f.hostile && !this.stamps.has(f.id)) {
            this.stamps.add(f.id)
            this.kinds.add(f.kind)
          }
        v[1] ||= this.kinds.size >= 3 && c.count >= 3
        v[2] = logs
        break
      case 10:
        v[0] ||= o.completed.has('controlSeal')
        v[1] ||= !!zone.elite && c.unique.size > 0
        v[2] = !!zone.timer && !cp.retries && o.current === 'exit'
        break
    }
  }
}
