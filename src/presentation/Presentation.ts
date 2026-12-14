import { settings } from '../input/Bindings'
import * as T from 'three'
import type { Game } from '../core/Game'
import { EnvironmentArt } from './Environment'
import { Pipeline } from './Pipeline'
import { bind, prefs } from './Settings'
import { tracks } from '../audio/ShiftSound'

const colors: Record<string, number> = {
  shift: 0x5efffa,
  zero: 0x6295ff,
  local: 0x59ffc3,
  crush: 0xff603b,
  hole: 0xb065ff,
  burst: 0xf889ff,
  collapse: 0xa9faff,
  block: 0xffd558,
  dodge: 0x75ffae,
}
class Sparks {
  private count = 480
  private pos = new T.BufferAttribute(new Float32Array(this.count * 3), 3)
  private col = new T.BufferAttribute(new Float32Array(this.count * 3), 3)
  private pool = Array.from({ length: this.count }, () => ({
    v: new T.Vector3(),
    life: 0,
    p: new T.Vector3(),
    tint: new T.Color(),
  }))
  private points = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      size: 0.098,
    }),
  )
  private cursor = 0
  active = 0
  constructor(private g: Game) {
    this.points.geometry.setAttribute('position', this.pos)
    this.points.geometry.setAttribute('color', this.col)
    this.points.frustumCulled = false
    g.renderer.scene.add(this.points)
  }
  emit(p: T.Vector3, color: number, count: number, force = 1) {
    if (!prefs.effects || settings.comfort || this.g.combat?.fx.reduced) return
    const n = Math.floor(
      count * [0.2, 0.55, 1][Math.min(prefs.particles, this.g.presentation.pipeline.quality)],
    )
    for (let i = 0; i < n; i++) {
      const o = this.pool[this.cursor++ % this.count]
      o.p.copy(p)
      o.life = 0.35 + Math.random() * 0.6
      o.v.randomDirection().multiplyScalar((2 + Math.random() * 8) * force)
      o.tint.setHex(color)
    }
  }
  reset() {
    for (const o of this.pool) o.life = 0
    this.cursor = 0
  }
  tick(dt: number) {
    this.active = 0
    for (const o of this.pool) {
      if (o.life <= 0) continue
      o.life -= dt
      o.v.addScaledVector(this.g.physics.gravity.up, -dt * 4)
      o.p.addScaledVector(o.v, dt)
      this.pos.setXYZ(this.active, o.p.x, o.p.y, o.p.z)
      const a = Math.min(1, Math.max(0, o.life * 3))
      this.col.setXYZ(this.active++, o.tint.r * a, o.tint.g * a, o.tint.b * a)
    }
    this.points.visible = this.active > 0 && prefs.effects
    if (!this.points.visible) return
    this.points.geometry.setDrawRange(0, this.active)
    this.pos.needsUpdate = this.col.needsUpdate = true
  }
}
export class Presentation {
  readonly pipeline
  readonly art
  readonly sparks
  private glow = new T.PointLight(0x44ffff, 0, 13)
  private meter = document.createElement('pre')
  private debugTime = 0
  private lastRadio = ''
  private cooldown = 0
  private halo = new T.Mesh(
    new T.IcosahedronGeometry(3, 1),
    new T.MeshBasicMaterial({
      color: 0x51e8ff,
      wireframe: true,
      transparent: true,
      depthWrite: false,
      opacity: 0.13,
      blending: T.AdditiveBlending,
    }),
  )
  private ringGeometry = new T.TorusGeometry(1, 0.017, 5, 52)
  private pulses = Array.from({ length: 8 }, () => ({
    life: 0,
    max: 1,
    mesh: new T.Mesh(
      this.ringGeometry,
      new T.MeshBasicMaterial({ transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
    ),
  }))
  private slot = 0
  private pos = new T.Vector3()
  private phase = -1
  private index = -1
  private zone = new URLSearchParams(location.search).get('zone')
  orbit = true
  private shot = Math.PI / 0.52
  constructor(
    private g: Game,
    signal: AbortSignal,
  ) {
    this.pipeline = new Pipeline(g)
    this.art = new EnvironmentArt(g)
    this.sparks = new Sparks(g)
    this.meter.id = 'av-meter'
    document.body.append(this.meter)
    const scene = g.renderer.scene
    scene.add(this.glow, this.halo, ...this.pulses.map((p) => p.mesh))
    bind(g, signal)
  }
  cue(name: string, p?: T.Vector3, scale = 1) {
    const g = this.g,
      center = p ?? this.pos.copy(g.player.body.position),
      color = colors[name] ?? g.player.suit.color
    if (name !== 'shift') g.sound.cue(name, p)
    g.player.suit.cue(name)
    if (!prefs.effects) return
    if (['shift', 'wave', 'burst', 'collapse', 'block', 'dodge'].includes(name))
      this.pipeline.pulse = name === 'shift' || name === 'collapse' ? 1 : 0.6
    if (!settings.comfort && !g.combat?.fx.reduced) {
      const ring = this.pulses[this.slot++ % 8]
      ring.mesh.position.copy(center)
      ring.mesh.material.color.setHex(color)
      ring.mesh.quaternion.copy(g.view.camera.quaternion)
      if (name === 'wave' || name === 'shift')
        ring.mesh.quaternion.setFromUnitVectors(this.pos.set(0, 0, 1), g.physics.gravity.up)
      ring.life = 0.54
      ring.max = scale
      this.light(ring.mesh.position, color, scale)
      this.sparks.emit(ring.mesh.position, color, 32 + scale * 4, 1.4)
    }
  }
  private light(p: T.Vector3, color: number, size: number) {
    this.glow.position.copy(p)
    this.glow.color.setHex(color)
    this.glow.intensity = Math.min(170, size * 35)
  }
  hit(pos: T.Vector3, rank: number, material = 'steel') {
    const color = material === 'glass' ? 0xbcffff : rank > 3 ? 0xff5671 : 0xffb061
    this.sparks.emit(pos, color, 6 + rank * 12, 0.45 + rank * 0.25)
    this.g.sound.impact(material, pos, 0.4 + rank * 0.2)
    if (rank >= 2) {
      this.light(pos, color, rank)
      this.pipeline.flash = Math.min(0.72, 0.1 * rank)
    }
  }
  render(dt: number) {
    const g = this.g,
      c = g.campaign,
      b = g.boss,
      a = g.advanced,
      pipe = this.pipeline
    const time = c?.mode?.paused ? 0 : dt
    this.art.animate(time)
    if (c?.playing) this.art.cinematic(c.opening, c.ending, c.progress)
    this.sparks.tick(time)
    const s = a?.shield,
      v = a?.collapse
    this.halo.visible = !!s?.active && prefs.effects && pipe.quality > 0
    if (this.halo.visible) {
      this.halo.position.copy(g.player.model.position)
      this.halo.rotation.y += time * 0.78
      this.halo.material.color.setHex(g.player.suit.color)
      this.halo.material.opacity = 0.09 + (s?.charge ?? 0) * 0.17
    }
    this.glow.visible =
      prefs.effects && !settings.comfort && prefs.flash && !g.combat?.fx.reduced && pipe.quality > 0
    this.glow.intensity *= Math.exp(-time * 7)
    for (const ring of this.pulses) {
      ring.mesh.visible = prefs.effects && ring.life > 0
      if (!ring.mesh.visible) continue
      ring.life -= time
      ring.mesh.scale.setScalar(0.12 + ring.max * (1 - Math.max(0, ring.life / 0.54) ** 2))
      ring.mesh.material.opacity = Math.max(0, ring.life * 1.3)
    }
    if (v?.running && this.phase !== v.phase) {
      this.phase = v.phase
      if (v.phase === 3) {
        pipe.pulse = 1
        pipe.flash = 1
        this.sparks.emit(v.focus, g.player.suit.variant === 5 ? 0xffd160 : 0xabfaff, 250, 2.6)
      }
    } else if (!v?.running) this.phase = -1
    if (b && b.index !== this.index) {
      if (this.index >= 0) {
        pipe.pulse = 1
        this.sparks.emit(b.model.pos, b.spec.color, 144, 2)
      }
      this.index = b.index
    }
    if (c && c.radio.textContent !== this.lastRadio) {
      this.lastRadio = c?.radio.textContent || ''
      if (this.lastRadio && this.cooldown <= 0) {
        g.sound.radio()
        this.cooldown = 3
      }
    }
    this.cooldown -= dt
    if (dt > 0 && !g.paused && !c?.mode?.paused) g.sound.update(g)
    if (g.map === 'visual') this.showcase(dt)
    pipe.render(dt, !!c?.playing || !!b?.run)
    this.meter.hidden = document.getElementById('debug')!.hidden
    if (!this.meter.hidden && (this.debugTime -= dt) <= 0) {
      this.debugTime = 0.25
      const { gl, scene } = g.renderer
      let lights = 0,
        meshes = 0
      scene.traverseVisible((o) => {
        if (o instanceof T.Light) lights++
        if (o instanceof T.Mesh) meshes++
      })
      this.meter.textContent = [
        pipe.fps +
          ' FPS · ' +
          (1000 / Math.max(1, pipe.fps)).toFixed(2) +
          ' ms · ' +
          gl.domElement.width +
          '×' +
          gl.domElement.height +
          ' ' +
          ['LOW', 'MEDIUM', 'HIGH'][pipe.quality],
        meshes + ' meshes · ' + pipe.calls + ' calls · ' + pipe.triangles + ' tris',
        this.sparks.active +
          ' sparks · ' +
          lights +
          ' lights · SH ' +
          Math.min(pipe.quality, prefs.shadow) +
          ' · POST ' +
          Number(pipe.active),
        g.physics.world.bodies.length +
          ' bodies · ' +
          (g.destruction?.debris.fragments.size ?? 0) +
          ' debris · ' +
          (g.fields?.fields.length ?? 0) +
          ' fields',
        (g.enemies?.units.size ?? 0) +
          ' AI · ' +
          Number(!!b) +
          ' boss · AI ' +
          (g.enemies?.aiMs ?? 0).toFixed(2) +
          ' · SIM ' +
          (g.enemies?.physicsMs ?? 0).toFixed(2) +
          ' ms',
        tracks[g.sound.track] + ' · ' + g.sound.state + ' · ' + g.sound.active + '/16 voices',
        '3D ' +
          Number(prefs.spatial) +
          ' · mix ' +
          [prefs.master, prefs.music, prefs.fx, prefs.ambient, prefs.radio, prefs.ui].join('/'),
      ].join('\n')
    }
  }
  private showcase(dt: number) {
    const g = this.g,
      zone = this.zone
    if (zone && zone !== 'A') return
    if (this.orbit) this.shot += dt
    const p = g.player.model.position,
      cam = g.view.camera
    cam.position.set(
      p.x + Math.sin(this.shot * 0.52) * 2.95,
      p.y + 0.44,
      p.z + Math.cos(this.shot * 0.52) * 2.95,
    )
    cam.lookAt(p.x, p.y, p.z)
    cam.updateMatrixWorld()
  }
  reset() {
    this.glow.intensity = this.slot = this.pipeline.pulse = this.pipeline.flash = 0
    this.phase = -1
    this.sparks.reset()
    this.g.sound.silence()
    for (const ring of this.pulses) ring.life = 0
  }
  dispose() {
    this.meter.remove()
    this.pipeline.dispose()
  }
}
