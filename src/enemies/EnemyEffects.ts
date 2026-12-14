import * as T from 'three'
import { get } from '../ui/HUD'
import type { EnemyManager } from './EnemyManager'
import type { EnemyBase } from './EnemyBase'
import { kinds, difficulty, zones, skills, types } from './EnemyConfig'
import './warzone.css'
const shell = new T.SphereGeometry(1, 20, 12),
  ring = new T.RingGeometry(0.963, 1, 48)
const yellow = new T.MeshBasicMaterial({
  color: 0xffd936,
  transparent: true,
  opacity: 0.15,
  depthWrite: false,
  side: T.DoubleSide,
})
const violet = yellow.clone()
violet.color.setHex(0xb37aff)
const red = new T.MeshBasicMaterial({ color: 0xff532a, transparent: true, opacity: 0.84, side: T.DoubleSide })
const trace = new T.LineBasicMaterial({ color: 0xff9455 }),
  nav = new T.LineBasicMaterial({ color: 0x45fff4, depthTest: false })
const xyz = (p: T.Vector3) =>
  p
    .toArray()
    .map((n) => n.toFixed(1))
    .join(' ')
function indicator() {
  const mark = new T.Mesh(ring, red),
    bubble = new T.Mesh(shell, yellow)
  const beam = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]), trace)
  const path = new T.Line(
    new T.BufferGeometry().setFromPoints(Array.from({ length: 80 }, () => new T.Vector3())),
    nav,
  )
  path.frustumCulled = beam.frustumCulled = false
  const group = new T.Group()
  group.add(mark, bubble, beam, path)
  return { group, mark, bubble, beam, path }
}
const cameraPoint = new T.Vector3(),
  z = new T.Vector3(0, 0, 1)
export class EnemyEffects {
  private slots = new Map<EnemyBase, ReturnType<typeof indicator>>()
  private spare: ReturnType<typeof indicator>[] = []
  private zones: T.Mesh[] = []
  private beacons: T.Mesh[] = []
  private next = 0
  private voice = 0
  private frame = 0
  private scale = 1
  private frustum = new T.Frustum()
  private matrix = new T.Matrix4()
  private sphere = new T.Sphere(new T.Vector3(), 2.6)
  constructor(
    private m: EnemyManager,
    signal: AbortSignal,
  ) {
    document.body.classList.add('warzone')
    document.querySelector('header small')!.textContent = 'GRAVITY WARZONE'
    document.querySelector('#vitals .note')!.textContent = '에너지 시험 표시 · R 재시작'
    for (const id of ['intel', 'warning', 'telemetry']) {
      const el = document.createElement('div')
      el.id = id
      document.querySelector('main')!.append(el)
    }
    const label = document.createElement('label'),
      select = document.createElement('select')
    select.id = 'difficulty'
    label.textContent = '워존 난이도 · 선택 시 재시작'
    difficulty.forEach((d) => select.add(new Option(d.name, d.name, false, d === m.level)))
    label.append(select)
    get('training').after(label)
    select.addEventListener(
      'change',
      () => {
        const u = new URL(location.href)
        u.searchParams.set('difficulty', select.value)
        location.assign(u)
      },
      { signal },
    )
  }
  bind(e: EnemyBase) {
    const slot = this.spare.pop() ?? indicator()
    this.slots.set(e, slot)
    this.m.g.renderer.scene.add(slot.group)
    this.sound(e, 'spawn')
  }
  unbind(e: EnemyBase) {
    const s = this.slots.get(e)!
    s.group.removeFromParent()
    s.beam.geometry.dispose()
    s.path.geometry.dispose()
    this.slots.delete(e)
    this.spare.push(s)
  }
  sound(e: EnemyBase, event: 'spawn' | 'warn' | 'fire' | 'death' | 'special' | 'step') {
    const { g, time, player } = this.m
    if (this.voice > time && this.voice - time < 0.12) return
    this.voice = time + 0.052
    const freq = e.spec.tone,
      pan = cameraPoint
        .copy(e.pos)
        .sub(player)
        .normalize()
        .dot(z.clone().set(1, 0, 0).applyQuaternion(g.view.camera.quaternion))
    g.sound.tone(
      freq,
      event === 'death' || event === 'step' ? 42 : event === 'fire' ? freq * 0.4 : freq * 2,
      0.06 / (1 + e.pos.distanceTo(player) * 0.055),
      event === 'warn' ? 0.36 : 0.2,
      event === 'special' ? 'sawtooth' : 'triangle',
      pan,
    )
  }
  animate(e: EnemyBase, debug: boolean, dt: number) {
    const { time, player, g } = this.m
    const s = this.slots.get(e)!,
      root = e.object.model,
      dist = e.pos.distanceTo(player)
    const far = dist > 30 && !debug
    const close = dist < 16 || debug || !!e.attack
    this.sphere.center.copy(e.pos)
    root.visible = this.frustum.intersectsSphere(this.sphere)
    if (root.visible) {
      for (const child of root.children) child.visible = child.name === 'far' ? far : !far
      if (!far) {
        if (!close) for (const child of root.children) if (child instanceof T.Sprite) child.visible = false
        const walk = e.steer.length() * (e.grounded ? 1 : 0),
          swing = Math.sin(time * e.spec.speed * 2.3) * walk
        for (const sign of [-1, 1]) {
          const leg = root.getObjectByName('leg' + sign)
          if (leg) leg.rotation.x = sign * (e.grounded ? 0.5 * swing : 0.42)
        }
        const rotor = root.getObjectByName('rotor')!
        rotor.rotation.y += dt * (e.attack ? 15 : 5)
        const core = root.getObjectByName('core')!
        core.scale.setScalar(
          e.blink > time ? 2.5 : e.attack ? 1.8 + Math.sin(time * 32) * 0.45 : 1 + 0.1 * Math.sin(time * 3),
        )
        const screen = root.getObjectByName('screen')
        if (screen) {
          screen.visible = e.specialEnd > time
          screen.quaternion.setFromUnitVectors(
            z,
            e.shield.clone().applyQuaternion(root.quaternion.clone().invert()).normalize(),
          )
        }
        if (e.kind === 'Guardian')
          for (let i = 0; i < 4; i++) root.getObjectByName('plate' + i)!.visible = e.plates[i] > 0
        root.rotateX(e.stagger > time ? -0.32 : e.rush > time ? 0.46 : e.attack ? -0.14 : 0)
        if (e.plan === 'DODGE') root.rotateZ(0.22)
      }
    }
    const charging = !!e.attack,
      area = e.attack === 'slam' || e.attack === 'pulse' || e.attack === 'strike'
    s.bubble.visible = e.kind === 'Nullifier' && e.specialEnd > time
    if (s.bubble.visible) {
      s.bubble.position.copy(e.pos)
      s.bubble.scale.setScalar(skills.jam.radius)
    }
    s.mark.visible = s.beam.visible = charging
    if (charging) {
      s.mark.position
        .copy(area ? e.pos : e.aim)
        .addScaledVector(area ? e.up : g.player.up, area ? -e.radius + 0.09 : -0.92)
      s.mark.quaternion.setFromUnitVectors(z, area ? e.up : g.player.up)
      s.mark.scale.setScalar(
        e.attack === 'field'
          ? 7
          : e.attack === 'pulse'
            ? 6
            : e.attack === 'slam'
              ? 5
              : e.attack === 'strike'
                ? 3
                : e.attack === 'orb'
                  ? 2.6
                  : 0.93,
      )
      s.beam.geometry.setFromPoints([e.pos, e.aim])
    }
    s.path.visible = debug && !!e.path.length
    if (s.path.visible) {
      const a = s.path.geometry.attributes.position
      a.setXYZ(0, e.pos.x, e.pos.y, e.pos.z)
      e.path.slice(0, 79).forEach(({ point: p }, i) => a.setXYZ(i + 1, p.x, p.y, p.z))
      s.path.geometry.setDrawRange(0, Math.min(80, e.path.length + 1))
      a.needsUpdate = true
    }
  }
  update(dt: number) {
    const m = this.m,
      { g, time, player, waves: w, damage: d } = m,
      debug = !get('debug').hidden
    const cam = g.view.camera
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
    )
    const renderer = g.renderer.gl
    const shadows = renderer.shadowMap
    const scale =
      m.units.size >= 20 && g.destruction!.debris.fragments.size >= 80
        ? 0.85
        : m.units.size < 15 || g.destruction!.debris.fragments.size < 50
          ? 1
          : this.scale
    if (scale !== this.scale || renderer.getPixelRatio() !== scale * Math.min(devicePixelRatio, 1.6)) {
      this.scale = scale
      renderer.setPixelRatio(scale * Math.min(devicePixelRatio, 1.6))
    }
    shadows.autoUpdate = m.units.size < 15
    if (!shadows.autoUpdate) shadows.needsUpdate = this.frame++ % 3 === 0
    for (const e of m.units.values()) this.animate(e, debug, dt)
    let i = 0
    for (const f of g.fields!.fields)
      if (f.hostile) {
        if (!this.zones[i]) {
          const mesh = new T.Mesh(shell, violet)
          this.zones.push(mesh)
          g.renderer.scene.add(mesh)
        }
        const o = this.zones[i++]
        o.visible = true
        o.position.copy(f.center)
        o.scale.setScalar(f.radius)
      }
    while (i < this.zones.length) this.zones[i++].visible = false
    i = 0
    for (const spawn of w.spawn.pending) {
      if (!this.beacons[i]) {
        const beacon = new T.Mesh(ring, red)
        this.beacons.push(beacon)
        g.renderer.scene.add(beacon)
      }
      const beacon = this.beacons[i++]
      beacon.position.copy(spawn.p).addScaledVector(spawn.up, spawn.at - time - 0.5)
      beacon.visible = true
      beacon.quaternion.setFromUnitVectors(z, spawn.up)
      beacon.scale.setScalar(1 + (spawn.at - time) * 1.2)
    }
    while (i < this.beacons.length) this.beacons[i++].visible = false
    if ((this.next -= dt) > 0 && dt && !m.done) return
    this.next = 0.045
    const zone = g.city!.zone,
      impact = g.combat!.abilities.impact,
      q = g.advanced!.gauge
    const list = [...m.units.values()].sort(
      (a, b) => a.pos.distanceToSquared(player) - b.pos.distanceToSquared(player),
    )
    const t = g.combat!.abilities.target.target,
      e = (t && m.units.get(t.body)) || list[0]
    const trainer = zone === 0 || debug
    const mode = ['ON', 'OFF', '공격만'][m.mode]
    const line = w.challenge
      ? 'WAVE ' +
        w.number +
        ' / 10　' +
        (w.next > time ? '준비 ' + (w.next - time).toFixed(1) + 's' : '최고 ' + w.best)
      : 'G 구역 변경　J 생존전'
    get('race').innerHTML =
      '<strong>' +
      'ABCDEF'[zone] +
      ' / ' +
      zones[zone] +
      '</strong>　' +
      m.level.name +
      '<br>' +
      line +
      '　<b>' +
      m.score +
      ' PTS</b><br>남은 적 ' +
      w.left +
      '　처치 ' +
      m.kills +
      '　' +
      time.toFixed(1) +
      's　연쇄 ' +
      impact.lastChain +
      '　환경 ' +
      g.destruction!.combat.score +
      (trainer ? '<br>[ ] ' + kinds[m.selected] + ' · N 생성　I AI ' + mode : '')
    if (trainer && m.mode === 1) {
      const spec = types[kinds[m.selected]]
      get('race').innerHTML +=
        '<br>HP ' +
        spec.hp +
        ' · ' +
        spec.mass +
        'kg · ' +
        spec.speed +
        'm/s · 저항 ' +
        Math.round(spec.resist * 100) +
        '% · ATK ' +
        spec.damage
    }
    const danger = list.find((x) => x.attack)
    const arrow = (enemy: EnemyBase) => {
      const v = cameraPoint
        .copy(enemy.pos)
        .sub(g.view.camera.position)
        .applyQuaternion(g.view.camera.quaternion.clone().invert())
      return ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][
        Math.round((Math.atan2(v.x, -v.z) * 4) / Math.PI + 8) % 8
      ]
    }
    get('warning').textContent = m.done
      ? ''
      : [
          d.health < 28 ? '♡ 체력 위험' : '',
          m.suppressed ? '⊘ 중력 방해 −40%' : '',
          danger
            ? arrow(danger) + ' ' + danger.kind + ' ▸ ' + danger.attack!.toUpperCase()
            : w.left === 1 && e
              ? arrow(e) + ' ' + e.kind + ' ' + Math.round(e.pos.distanceTo(player)) + 'm'
              : '',
        ]
          .filter(Boolean)
          .join('　')
    get('intel').textContent =
      !m.done && e && (debug || e.object === t || e.pos.distanceTo(player) < 6)
        ? e.spec.name +
          '   ' +
          e.hp +
          ' / ' +
          e.max +
          '   저항 ' +
          Math.round(g.fields!.resistanceOf(e.body) * 100) +
          '%\n' +
          e.state +
          (e.anchored
            ? ' · 고정 ' + Math.ceil(e.mount)
            : e.kind === 'Guardian'
              ? ' · 장갑 ' + e.plates.filter((x) => x > 0).length + '/4'
              : e.specialEnd > time
                ? ' · ' + (e.kind === 'Reflector' ? '반사' : '방해')
                : '')
        : ''
    document.querySelector('#vitals b')!.innerHTML = d.health + ' <span>/ 100</span>'
    const bar = document.querySelector('#vitals .bar') as HTMLElement
    bar.style.clipPath = 'inset(0 ' + (100 - d.health) + '% 0 0)'
    bar.style.color = d.health < 28 ? '#ff533a' : ''
    get('telemetry').textContent = !debug
      ? ''
      : 'AI ' +
        m.aiMs.toFixed(2) +
        'ms   PHYS ' +
        m.physicsMs.toFixed(2) +
        'ms\n' +
        list.length +
        ' HOSTILES  ' +
        m.combat.count +
        ' SHOTS  ' +
        (m.god ? 'GOD' : '') +
        '\n' +
        kinds.map((k) => k.slice(0, 2) + list.filter((e) => e.kind === k).length).join(' ') +
        (e
          ? '\n#' +
            e.id +
            ' ' +
            e.state +
            ' ' +
            (e.target ? 'PLAYER' : '—') +
            '\nLAST ' +
            xyz(e.last) +
            '\nG ' +
            xyz(e.gravity) +
            '  CD ' +
            Math.max(0, e.special - time).toFixed(1) +
            '\nPATH ' +
            e.path.length +
            ' ' +
            (e.path[0]?.kind ?? '') +
            ' LINKS ' +
            (e.path[0]?.links.length ?? 0)
          : '') +
        '\nDEL 조준 제거 · ⌫ 전체 · K 무적\nU 충전 · PgUp/Dn 웨이브'
    if (m.done) {
      get('phase').textContent = ''
      const summary = get('summary')
      summary.hidden = false
      summary.innerHTML =
        m.done +
        '　' +
        m.level.name +
        '　' +
        (m.practice || q.debug ? '연습 · 기록 제외' : '') +
        '<h2>' +
        (d.health ? (d.taken < 100 ? 'S' : 'A') : w.number > 5 ? 'B' : 'C') +
        '　' +
        m.score +
        ' PTS</h2>WAVE ' +
        w.number +
        ' / 10　처치 ' +
        m.kills +
        '　' +
        time.toFixed(1) +
        '초　피해 ' +
        d.taken +
        '<br>최대 연쇄 ' +
        impact.bestChain +
        '　환경 ' +
        g.destruction!.combat.score +
        '　궁극기 ' +
        q.uses +
        '<br>최고 ' +
        w.best +
        '　<kbd>R</kbd> 재도전'
    }
  }
}
