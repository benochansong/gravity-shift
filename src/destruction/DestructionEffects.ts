import * as T from 'three'
import { get } from '../ui/HUD'
import { texture, glow } from '../utils/mesh'
import { cfg, colors, labels, stages } from './DestructionConfig'
import type { DestructibleObject as Node } from './DestructibleObject'
import type { DestructionSystem } from './DestructionSystem'
import { DestructionAudio } from './DestructionAudio'
import './city.css'

function panel(stage: number) {
  return texture(256, 256, (c) => {
    c.fillStyle = '#d3dfed'
    c.fillRect(0, 0, 256, 256)
    c.strokeStyle = '#2b3546'
    c.lineWidth = 7
    c.strokeRect(3, 3, 250, 250)
    c.strokeStyle = '#8996ad'
    c.lineWidth = 3
    c.strokeRect(16, 16, 224, 224)
    c.fillStyle = '#546379'
    for (const x of [11, 245])
      for (const y of [11, 245]) {
        c.beginPath()
        c.arc(x, y, 4, 0, Math.PI * 2)
        c.fill()
      }
    for (let i = 0; i < 8; i++) c.fillRect(36 + i * 8, 37, 4, 8)
    c.fillStyle = '#354259'
    c.fillRect(168, 211, 53, 8)
    for (let i = 0; i < stage * 5; i++) {
      const a = i * 2.4
      c.strokeStyle = i % 2 ? '#1e2535' : '#3a3843'
      c.lineWidth = stage + 1
      c.beginPath()
      c.moveTo(128, 128)
      for (let j = 1; j < 10; j++) {
        const r = j * (5 + stage * 4)
        c.lineTo(128 + r * Math.cos(a + 0.14 * Math.sin(j)), 128 + r * Math.sin(a + 0.16 * Math.cos(j)))
      }
      c.stroke()
    }
    if (stage >= 2) {
      c.fillStyle = '#111b26'
      c.beginPath()
      c.arc(128, 128, stage * 9, 0, Math.PI * 2)
      c.fill()
    }
  })
}
function puff() {
  const geo = new T.BufferGeometry(),
    positions = []
  for (let i = 0; i < 58; i++) {
    const v = new T.Vector3().randomDirection().multiplyScalar(0.28 + Math.random() * 0.72)
    positions.push(v.x, v.y, v.z)
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const dots = new T.Points(geo, new T.PointsMaterial({ transparent: true, depthWrite: false }))
  const group = new T.Group()
  group.add(dots)
  const mist = glow(group, 0xb7dbff, 0, 0, 0, 4)
  group.visible = false
  return { group, dots, mist, time: 0, scale: 0, alpha: 0 }
}
export class DestructionEffects {
  private root = new T.Group()
  private geometry = new T.BoxGeometry()
  private chunks: T.InstancedMesh[] = []
  private pose = new T.Object3D()
  private pool = Array.from({ length: 18 }, puff)
  private audio
  private cursor = 0
  private timer = 0
  private chips = 0
  private color = new T.Color()
  private graph
  private rails = new T.InstancedMesh(this.geometry, new T.MeshBasicMaterial(), 256)
  private stats = document.createElement('div')
  private alert = document.createElement('div')
  private quality = get('quality') as HTMLSelectElement
  constructor(private d: DestructionSystem) {
    const g = d.g
    this.audio = new DestructionAudio(g)
    const materials = [0, 1, 2, 3].map(
      (i) =>
        new T.MeshStandardMaterial({
          map: panel(i),
          roughness: 0.49,
          metalness: 0.37,
          emissive: i === 3 ? 0x801305 : 0,
        }),
    )
    // Upload all four damage stages before the first wave to avoid hitches on first fracture.
    if (d.city.war) for (const mat of materials) g.renderer.gl.initTexture(mat.map!)
    const glass = new T.MeshStandardMaterial({
      color: 0xeeffff,
      transparent: true,
      opacity: 0.52,
      roughness: 0.18,
      metalness: 0.28,
    })
    for (const m of [...materials, glass, new T.MeshStandardMaterial({ roughness: 0.72 })]) {
      const part = new T.InstancedMesh(this.geometry, m, 250 + d.city.nodes.length)
      part.frustumCulled = false
      part.instanceMatrix.setUsage(T.DynamicDrawUsage)
      this.chunks.push(part)
      this.root.add(part)
    }
    for (const p of this.pool) this.root.add(p.group)
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(d.city.nodes.length * 24), 3))
    this.graph = new T.LineSegments(
      geo,
      new T.LineBasicMaterial({ color: 0x54ffb9, transparent: true, depthTest: false, opacity: 0.8 }),
    )
    this.graph.frustumCulled = false
    this.graph.renderOrder = 99
    this.root.add(this.graph)
    this.rails.frustumCulled = false
    this.root.add(this.rails)
    g.renderer.scene.add(this.root)
    this.stats.id = 'ruins'
    this.alert.id = 'danger'
    get('hud').append(this.stats, this.alert)
    document.body.classList.add('city')
  }
  hit(n: Node, pos: T.Vector3, loud: boolean) {
    this.audio.hit(n, loud)
    const quality = this.d.g.combat!.fx.reduced ? 0 : this.quality.selectedIndex
    const distance = this.d.g.view.camera.position.distanceTo(pos)
    if (distance > 45 && quality < 2) return
    const p = this.pool[this.cursor++ % cfg.particles[quality]]
    p.group.position.copy(pos)
    p.group.visible = true
    p.dots.geometry.setDrawRange(0, (quality + 1) * (distance > 26 ? 6 : 18))
    p.time = 1
    p.scale = loud ? Math.min(4, 1 + n.size.length() * 0.4) : 0.75
    p.dots.material.color.setHex(n.spec.metal ? 0xffad38 : n.spec.color)
    p.dots.material.size = n.material === 'concrete' ? 0.23 : n.spec.metal ? 0.066 : 0.11
    p.mist.material.color.setHex(n.role === 'generator' ? 0xad69ff : n.spec.color)
    p.alpha = (quality + 1) * (n.material === 'concrete' ? 0.21 : 0.13)
    if (loud && n.mass > 450 && !this.d.g.combat!.fx.reduced) this.d.g.view.hit(Math.min(0.85, 9 / distance))
  }
  reset() {
    this.timer = this.chips = this.cursor = 0
    this.audio.reset()
    for (const p of this.pool) {
      p.time = 0
      p.group.visible = false
    }
  }
  dispose() {
    this.stats.remove()
    this.alert.remove()
    document.body.classList.remove('city')
  }
  private instance(n: Node, slot: number) {
    const part = this.chunks[slot]
    this.pose.updateMatrix()
    part.setMatrixAt(part.count, this.pose.matrix)
    this.color.setHex(n.protected ? 0x526070 : n.spec.color)
    if (slot > 0 && slot < 4) this.color.lerp(new T.Color(colors[slot]), 0.45)
    part.setColorAt(part.count++, this.color)
  }
  draw(dt: number) {
    const d = this.d
    this.audio.update(dt)
    this.chips -= dt
    for (const p of this.pool)
      if (p.time) {
        p.time = Math.max(0, p.time - dt * 1.65)
        p.group.visible = !!p.time
        p.dots.material.opacity = p.time
        p.mist.material.opacity = p.alpha * p.time
        p.group.scale.setScalar((1.04 - p.time * p.time) * p.scale)
        p.group.rotation.y += dt * 0.65
      }
    for (const m of this.chunks) m.count = 0
    this.rails.count = 0
    this.pose.quaternion.identity()
    this.graph.visible = !get('debug').hidden
    const lines = this.graph.geometry.getAttribute('position')
    let i = 0
    for (const n of d.fixed.values()) {
      this.pose.position.copy(n.center)
      this.pose.scale.copy(n.size)
      if (n.stage >= 2 && n.spec.metal) this.pose.scale.multiplyScalar(0.981)
      this.instance(n, n.material === 'glass' && !n.stage ? 4 : n.stage)
      if (n.role !== 'prop' && n.role !== 'wall') {
        // Luminous load strips stay on the intact section and leave with its collider.
        for (const s of [-1, 1]) {
          const vertical = n.role === 'column' || n.role === 'connector' || n.role === 'generator'
          const { x, y, z } = n.size
          this.pose.scale.set(vertical ? 0.048 : x * 0.86, vertical ? y * 0.82 : 0.05, 0.025)
          this.pose.position.copy(n.center)
          if (vertical) this.pose.position.x += s * x * 0.35
          else this.pose.position.y += s * y * 0.32
          this.pose.position.z += z * 0.5
          this.pose.updateMatrix()
          this.rails.setMatrixAt(this.rails.count, this.pose.matrix)
          this.color.setHex(
            n.queued
              ? 0xff4229
              : n.stage
                ? colors[n.stage]
                : n.role === 'generator'
                  ? 0xdb8cff
                  : n.support
                    ? 0xff9844
                    : 0x52fbff,
          )
          this.rails.setColorAt(this.rails.count++, this.color)
        }
      }
      if (n.stage === 3 && this.chips <= 0) {
        this.hit(n, n.center, false)
        this.chips = 0.88
      }
      if (this.graph.visible) {
        for (const q of n.links)
          if (q.id > n.id && !q.removed) {
            lines.setXYZ(i++, n.center.x, n.center.y, n.center.z)
            lines.setXYZ(i++, q.center.x, q.center.y, q.center.z)
          }
        if (n.anchored) {
          lines.setXYZ(i++, n.center.x, n.center.y, n.center.z)
          lines.setXYZ(i++, n.center.x, n.center.y + 1, n.center.z)
        }
      }
    }
    this.rails.instanceMatrix.needsUpdate = true
    if (this.rails.instanceColor) this.rails.instanceColor.needsUpdate = true
    this.graph.geometry.setDrawRange(0, i)
    if (i) lines.needsUpdate = true
    for (const f of d.debris.fragments.values()) {
      const m = f.o.model
      this.pose.position.copy(m.position)
      this.pose.quaternion.copy(m.quaternion)
      this.pose.scale.copy(m.scale)
      this.instance(f.node, f.node.material === 'glass' ? 4 : f.whole ? 1 : 5)
    }
    for (const m of this.chunks) {
      m.visible = !!m.count
      m.castShadow = this.quality.selectedIndex === 2 && m === this.chunks[0]
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
    this.timer -= dt
    if (this.timer <= 0) {
      this.timer = 0.05
      this.hud()
    }
  }
  private hud() {
    const { g, combat: c, debris: b, collapse, escape, integrity, hazard } = this.d
    const a = g.combat!.abilities,
      t = a.target
    const n = t.surface && this.d.fixed.get(t.surface)
    const el = get('focus')
    if (!a.held && n) {
      el.textContent =
        (n.protected ? '▣ 보호' : '◇ 파괴 가능') +
        ' · ' +
        n.name +
        ' · ' +
        labels[n.material] +
        ' ' +
        n.hp +
        '/' +
        n.max +
        ' · ' +
        stages[n.stage] +
        (n.support ? ' · 지지부' : '')
      el.style.color = '#' + (n.protected ? colors[4] : colors[n.stage]).toString(16)
    } else if (!a.held && t.surface && b.fragments.has(t.surface)) {
      const f = b.fragments.get(t.surface)!
      el.textContent =
        labels[f.node.material] +
        ' · ' +
        f.kind +
        ' · ' +
        Math.round(f.mass) +
        'kg' +
        (a.target.light(f.o) ? ' · 당기기' : ' · 고중량')
    }
    get('count').textContent = String(g.physics.objects.filter((o) => o.body.mass).length)
    this.stats.innerHTML =
      '<b>' +
      c.rank +
      '　' +
      c.score +
      '</b><br>잔해 ' +
      b.fragments.size +
      '/' +
      b.limit +
      '　파괴 ' +
      c.destroyed +
      '　연쇄 ' +
      collapse.chains +
      '<br>' +
      (collapse.phase || (g.combat!.challenge ? '환경 최고 ' + this.d.best : ''))
    this.alert.textContent = hazard.until > c.now ? '⚠ ' + hazard.warning : ''
    if (!g.battle && c.until > c.now) get('combo').textContent = c.last
    if (escape.enabled) escape.draw()
    if (!get('debug').hidden) {
      const debug = get('debug')
      debug.textContent =
        (debug.textContent || '').split('\nCITY')[0] +
        '\nCITY　' +
        this.d.fixed.size +
        ' 고정 / ' +
        [...b.fragments.values()].filter((f) => f.whole).length +
        ' 분리\n잔해 ' +
        b.fragments.size +
        ' 대기 ' +
        (b.fracture.waiting + integrity.waiting) +
        ' 접촉 ' +
        this.d.collisions +
        '\n물리 ' +
        this.d.milliseconds.toFixed(2) +
        'ms　탐색 ' +
        integrity.graph.checks +
        (n
          ? '\n#' +
            n.id +
            (n.anchored
              ? ' 고정점'
              : ' 지지 ' +
                [...n.supports]
                  .filter((p) => !p.removed)
                  .map((p) => p.id)
                  .join(','))
          : '')
    }
    const summary = get('summary')
    if (!g.combat!.left && !g.battle)
      summary.innerHTML =
        'TOTAL DESTRUCTION<h2>' +
        c.impact.score +
        ' PTS</h2>최고 ' +
        g.combat!.best +
        ' · ' +
        c.rank +
        '<br>환경 ' +
        c.score +
        ' · 분리 ' +
        c.detached +
        ' · 연쇄 ' +
        collapse.chains +
        '<br>잔해 공격 ' +
        c.attacks +
        ' · 콤보 ' +
        c.combos.size +
        '<br>' +
        (g.advanced!.gauge.debug ? '연습 · 기록 제외　' : '') +
        'R 재도전'
  }
}
