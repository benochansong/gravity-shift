import { prefs } from '../presentation/Settings'
import * as T from 'three'
import type { GravityAbilityCoordinator } from './GravityAbilityCoordinator'
import { advancedConfig as cfg, holePhases, collapsePhases } from './AdvancedCombatConfig'
import { get } from '../ui/HUD'
import { glow, mesh } from '../utils/mesh'
import './advanced.css'

const additive = { transparent: true, depthWrite: false, blending: T.AdditiveBlending }
function ring(parent: T.Group, color: number, size: number, width = 0.018) {
  return mesh(
    parent,
    new T.RingGeometry(size - width, size, 100),
    new T.MeshBasicMaterial({ ...additive, color, side: T.DoubleSide }),
  )
}
function buffer(count: number) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute(
    'position',
    new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage),
  )
  return geometry
}
// A procedural accretion disk. Bend the radial texture instead of copying the scene framebuffer.
function disk() {
  return new T.ShaderMaterial({
    ...additive,
    side: T.DoubleSide,
    uniforms: { time: { value: 0 }, power: { value: 1 } },
    vertexShader: `varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float time,power;varying vec2 p;
 void main(){
 float r=length(p);if(r>1.||r<.16)discard;
 float a=atan(p.y,p.x)+.78/r-time;
 float warp=.017*sin(4.*a+r*13.)+.012*cos(6.*a-r*19.);
 float d=r+warp;
 float rim=exp(-abs(d-.33)*16.);
 float filaments=pow(.5+.5*sin(d*180.+2.*sin(3.*a)+sin(d*65.-time)),4.);
 float dust=(.18+filaments*.65)*smoothstep(.2,.34,r)*(1.-smoothstep(.34,1.,r));
 vec3 col=mix(vec3(.57,.17,1.),vec3(.22,.85,1.),.5+.5*cos(a+r*7.));
 gl_FragColor=vec4(col*dust+rim*vec3(.74,.72,1.),power);
 }`,
  })
}

export class AdvancedCombatEffects {
  private group = new T.Group()
  private core = new T.Group()
  private lens = disk()
  private disk = mesh(this.core, new T.PlaneGeometry(10, 10), this.lens)
  private horizon = ring(this.core, 0xbdbaff, 1.19, 0.074)
  private star = glow(this.group, 0x8eeeff, 0, 0, 0, 3)
  private particles = new T.Points(
    buffer(420),
    new T.PointsMaterial({ ...additive, size: 0.086, color: 0xd4bcff }),
  )
  private sphere = new T.SphereGeometry(1, 36, 24)
  private range = mesh(
    this.group,
    this.sphere,
    new T.MeshBasicMaterial({ ...additive, wireframe: true, color: 0x9874ff, opacity: 0.095 }),
  )
  private orbit = ring(this.group, 0x53ffe6, cfg.shield.radius, 0.045)
  private links = new T.LineLoop(
    buffer(11),
    new T.LineBasicMaterial({ ...additive, color: 0x60ffff, opacity: 0.62 }),
  )
  private trails = new T.LineSegments(
    buffer(180),
    new T.LineBasicMaterial({ ...additive, color: 0x9aeaff, opacity: 0.68 }),
  )
  private pulse = new T.Group()
  private wave = mesh(this.pulse, this.sphere, new T.MeshBasicMaterial({ ...additive, opacity: 0.18 }))
  private rings = [0, 1, 2].map((i) => ring(this.pulse, 0xa8ddff, 1, 0.007 + i * 0.002))
  private blast = 0
  private radius = 0
  private ui = 0
  private quality = get('quality') as HTMLSelectElement
  private panel = document.createElement('div')
  private message = document.createElement('div')
  private result = document.createElement('div')
  private edge = document.createElement('div')
  constructor(private a: GravityAbilityCoordinator) {
    document.body.classList.add('apocalypse')
    get('apocOptions').hidden = false
    for (const [el, id] of [
      [this.edge, 'warp'],
      [this.panel, 'advanced'],
      [this.message, 'phase'],
      [this.result, 'summary'],
    ] as const) {
      el.id = id
      get('hud').append(el)
    }
    const black = mesh(this.core, this.sphere, new T.MeshBasicMaterial({ color: 0x030112, fog: false }))
    black.scale.setScalar(1.13)
    this.disk.rotation.x = 1.21
    this.disk.rotation.y = 0.26
    this.group.add(this.core, this.pulse, this.particles, this.links, this.trails)
    for (const m of [this.links, this.trails]) m.frustumCulled = false
    this.particles.geometry.boundingSphere = new T.Sphere(new T.Vector3(), 26)
    a.g.renderer.scene.add(this.group)
  }
  dispose() {
    for (const el of [this.edge, this.panel, this.message, this.result]) el.remove()
    document.body.classList.remove('apocalypse')
    get('apocOptions').hidden = true
  }
  reset() {
    this.ui = this.blast = 0
    this.pulse.visible = false
  }
  flash(p: T.Vector3, color: number, radius: number) {
    this.wave.material.color.setHex(color)
    this.pulse.position.copy(p)
    this.blast = 1
    this.radius = radius
  }
  update(dt: number) {
    const { hole: h, shield: s, collapse: u, g } = this.a
    const v = u.running ? u : h
    const low = g.combat!.fx.reduced
    const quality =
      low || !prefs.effects
        ? 0
        : Math.min(this.quality.selectedIndex, prefs.particles, g.presentation?.pipeline.quality ?? 2)
    this.core.visible = h.active
    this.star.visible = u.active
    this.range.visible = v.active
    this.particles.visible = v.active && quality > 0
    const cam = g.view.camera
    if (v.active) {
      const phase = v.phase
      this.range.position.copy(v.center)
      const radius = h.active && phase === 2 ? cfg.hole.burstRadius : v.radius
      this.range.scale.setScalar(radius)
      this.range.material.color.setHex(u.active ? 0x5eeaff : phase === 2 ? 0xff5288 : 0x9f8aff)
      this.range.material.opacity = low ? 0.032 : 0.1
      const scale = Math.min(1, 0.16 + v.elapsed * 1.6)
      this.core.position.copy(v.focus)
      this.core.quaternion.copy(cam.quaternion)
      this.core.scale.setScalar(scale * (1 + h.power * 0.27))
      this.star.position.copy(phase === 0 ? g.player.model.position : u.focus)
      this.star.scale.setScalar(phase === 0 ? 2 : phase === 1 ? 6 : 14)
      this.star.material.opacity = low ? 0.2 : 0.88
      this.horizon.scale.setScalar(1 + 0.02 * Math.sin(v.elapsed * 10))
      this.lens.uniforms.time.value = v.elapsed * (phase === 2 ? 3 : 1.5)
      this.lens.uniforms.power.value = low ? 0.36 : phase === 2 ? 1.6 : 1
      this.disk.visible = quality > 0
      if (u.active) {
        this.rings.forEach((r, i) => {
          r.rotation.x = i * 1.1 + u.elapsed
          r.material.opacity = low ? 0.16 : 0.66
        })
        this.pulse.position.copy(u.focus)
        this.pulse.scale.setScalar(
          phase === 0
            ? scale * 3
            : phase === 1
              ? 16
              : Math.max(2, 16 - 6 * (u.elapsed - cfg.collapse.compression)),
        )
        this.wave.material.opacity = low ? 0.025 : 0.085
        this.wave.material.color.setHex(0x7149ff)
      }
      if (this.particles.visible) {
        this.particles.position.copy(v.focus)
        const geometry = this.particles.geometry,
          p = geometry.getAttribute('position')
        const n = cam.position.distanceTo(v.focus) > 26 ? 80 : quality * 210
        for (let i = 0; i < n; i++) {
          const t = (i * 0.618 + v.elapsed * 0.36) % 1,
            r = (1 - t) * v.radius * 0.8 + 1
          const a = i * 17 + v.elapsed * 2 + t * t * 6
          p.setXYZ(i, Math.cos(a) * r, Math.sin(i * 4) * r * 0.36, Math.sin(a) * r)
        }
        p.needsUpdate = true
        geometry.setDrawRange(0, n)
      }
    }
    this.orbit.visible = this.links.visible = s.active
    if (s.active) {
      this.orbit.position.copy(g.player.model.position)
      this.orbit.quaternion.copy(s.axis)
      this.orbit.rotateX(-Math.PI / 2)
      this.orbit.material.color.setHex(s.charge ? 0xf0ffff : 0x51ffe8)
      const p = this.links.geometry.getAttribute('position')
      let i = 0
      for (const b of s.slots.keys()) {
        const { x, y, z } = g.combat!.abilities.target.objects.get(b)!.model.position
        p.setXYZ(i++, x, y, z)
      }
      p.needsUpdate = true
      this.links.geometry.setDrawRange(0, i)
    }
    const lines = this.trails.geometry.getAttribute('position')
    let count = 0
    if (quality)
      for (const { body: b, model } of g.physics.objects) {
        if (count + 2 > lines.count) break
        if (!s.has(b) && b.velocity.lengthSquared() < 175) continue
        const p = model.position,
          d = s.has(b) ? 0.15 : 0.062
        lines.setXYZ(count++, p.x, p.y, p.z)
        lines.setXYZ(count++, p.x - b.velocity.x * d, p.y - b.velocity.y * d, p.z - b.velocity.z * d)
      }
    lines.needsUpdate = true
    this.trails.geometry.setDrawRange(0, count)
    this.blast = Math.max(0, this.blast - dt * 1.45)
    this.pulse.visible = this.blast > 0 || u.active
    if (this.blast) {
      this.pulse.scale.setScalar(0.25 + this.radius * (1 - this.blast ** 2))
      this.wave.material.opacity = this.blast * (low ? 0.04 : 0.25)
      this.rings.forEach((r, i) => {
        r.rotation.x = i * 1.1 + this.blast
        r.material.opacity = this.blast
      })
    }
    this.edge.style.opacity = low
      ? '0'
      : String(u.running ? (u.phase === 3 ? 1 : u.phase === 4 ? u.remaining : 0.33) : 0)
    this.ui -= dt
    if (this.ui <= 0) {
      this.ui = 0.05
      this.hud()
    }
  }
  private hud() {
    const { hole: h, shield: s, collapse: u, g, gauge: q, combos } = this.a
    const c = g.combat!,
      impact = c.abilities.impact
    const time = (t: number) => (t > 0 ? t.toFixed(1) + 's' : '준비')
    const ready = q.full && !u.cooldown && !u.running
    const hint = h.active ? (h.elapsed >= cfg.hole.early ? 'F 조기 폭발' : '흡수 중') : '휠 거리 조절'
    if (!document.body.classList.contains('warzone'))
      this.panel.innerHTML = `<div><kbd>F</kbd> BLACK HOLE <b>${time(h.running ? h.remaining : h.cooldown)}</b></div>
 <small>${h.targets.size}개 · ${h.active ? Math.round(h.mass) : 0}kg　${hint}</small>
 <div><kbd>C</kbd> SHIELD <b>${time(s.active ? s.remaining : s.cooldown)}</b></div>
 <small>${s.slots.size}/${g.upgrades.slots}　차단 ${s.blocks}　${s.hold < 0 ? 'C 길게 발사' : Math.floor(s.charge * 100) + '%'}</small>
 <div><kbd>X</kbd> COLLAPSE <b>${Math.floor(q.value)}% ${u.running ? time(u.remaining) : u.cooldown ? time(u.cooldown) : ready ? '준비' : ''}</b></div>
 <div class="meter"><i style="width:${q.value}%"></i></div><small>${q.debug ? '연습 · ' : ''}${this.a.ultimateScore} PTS　최대 연쇄 ${this.a.ultimateChain}</small>`
    this.message.textContent = !c.left
      ? ''
      : u.running
        ? collapsePhases[u.phase]
        : h.running
          ? holePhases[h.phase] + (ready ? ' · GRAVITY COLLAPSE READY' : '')
          : ready
            ? 'GRAVITY COLLAPSE READY'
            : ''
    this.message.classList.toggle('charged', ready && !c.fx.reduced)
    if (!g.battle && combos.until > combos.now)
      get('combo').textContent = combos.last + '　+' + cfg.comboScore
    this.result.hidden = !!c.left
    if (!c.left && !g.battle)
      this.result.innerHTML = `APOCALYPSE CHALLENGE<h2>${impact.score} PTS</h2>최고 ${c.best}　최대 연쇄 ${impact.bestChain}<br>차단 ${s.blocks}　콤보 ${combos.awards.length}　궁극기 ${q.uses}<br>${q.debug ? '디버그 기록 제외　' : ''}<kbd>R</kbd> 재도전`
  }
}
