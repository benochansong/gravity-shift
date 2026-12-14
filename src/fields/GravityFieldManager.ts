import { binds } from '../input/Bindings'
import { radiusFor } from './GravityFieldConfig'
import { Body, Box, Cylinder } from 'cannon-es'
import { Vector3 } from 'three'
import type { Game } from '../core/Game'
import { config, directions } from '../config/GameConfig'
import { fieldConfig as cfg, kinds, type FieldKind } from './GravityFieldConfig'
import { GravityField } from './GravityField'
import { GravityFieldTargeting } from './GravityFieldTargeting'
import { FieldCombos } from './FieldCombos'
import { GravityFieldEffects } from './GravityFieldEffects'
import { FieldHUD } from './FieldHUD'

const dt = config.step
export class GravityFieldManager {
  readonly fields: GravityField[] = []
  readonly cooldown = { zero: 0, local: 0, crush: 0 }
  readonly targeting: GravityFieldTargeting
  readonly combos?: FieldCombos
  readonly effects: GravityFieldEffects
  readonly hud: FieldHUD
  readonly modifiers = new Map<Body, number>()
  charges = cfg.local.limit
  selected = 1
  preview?: FieldKind
  chargeTime = 0
  private serial = 0
  private nextUp = new Vector3()
  private playerField?: GravityField
  private resistance = new Map<Body, number>()
  private resolver
  constructor(
    private g: Game,
    signal: AbortSignal,
  ) {
    this.targeting = new GravityFieldTargeting(g)
    this.effects = new GravityFieldEffects(g)
    this.hud = new FieldHUD(g, this, signal)
    if (g.combat) this.combos = new FieldCombos(g, g.combat.abilities.impact)
    for (const obj of g.physics.objects) {
      const unit = g.combatLab?.units.get(obj)
      const shape = obj.body.shapes[0]
      this.resistance.set(
        obj.body,
        unit
          ? cfg.resistance[unit.type]
          : shape instanceof Cylinder
            ? cfg.resistance.part
            : shape instanceof Box
              ? cfg.resistance.crate
              : cfg.resistance.light,
      )
    }
    this.resolver = g.physics.gravity.resolver
    this.resolver.onChange = (b, volume, old) => {
      const f = volume instanceof GravityField ? volume : undefined
      this.combos?.apply(b, f?.hostile ? undefined : f)
      if (b === g.player.body) {
        this.playerField = f
        this.syncPlayer()
        if (f?.kind === 'zero') g.sound.tone(300, 100, 0.038, 0.28)
        else if (old?.kind === 'zero') g.sound.tone(115, 280, 0.038, 0.28)
      }
    }
    const removed = (e: { body: Body }) => {
      this.resolver.unregister(e.body)
      this.modifiers.delete(e.body)
      this.resistance.delete(e.body)
      this.combos?.unregister(e.body)
      g.advanced?.forget(e.body)
      g.combat?.abilities.impact.unregister(e.body)
    }
    g.physics.world.addEventListener('removeBody', removed)
    signal.addEventListener('abort', () => g.physics.world.removeEventListener('removeBody', removed))
  }
  register(body: Body, resistance: number) {
    this.resistance.set(body, resistance)
  }
  resistanceOf = (body: Body) =>
    Math.max(0, Math.min(1, (this.resistance.get(body) ?? 0) + (this.modifiers.get(body) ?? 0)))
  get power() {
    return Math.max(
      0,
      Math.min(1, (this.chargeTime - cfg.crush.threshold) / (cfg.crush.charge - cfg.crush.threshold)),
    )
  }
  get localPlayer() {
    return !!this.playerField
  }
  private syncPlayer() {
    const { player, view, controller, physics } = this.g
    const f = this.playerField
    controller.zero = f?.kind === 'zero'
    player.body.material!.restitution = controller.zero ? 0.55 : 0
    controller.jumpBuffer = controller.grace = 0
    player.grounded = false
    if (controller.zero) controller.state.set('ZERO_GRAVITY')
    else if (controller.state.state === 'ZERO_GRAVITY') controller.state.set('FALL')
    // In free flight and radial compression preserve the last stable horizon.
    if (f && (controller.zero || f.radial)) return
    const next = this.nextUp.copy(f ? f.direction : physics.gravity.up)
    if (f) next.negate()
    if (next.dot(player.up) < 0.99999) {
      view.turn(player.up, next)
      player.align(next)
    }
  }
  available(kind: FieldKind) {
    return (kind === 'local' ? this.charges > 0 : !this.cooldown[kind]) && this.g.combat?.left !== 0
  }
  action(code: string) {
    if (code === 'Cancel') {
      this.cancel()
      return
    }
    if (this.g.combat?.left === 0) return
    if (code.startsWith('Local')) {
      this.selected = Number(code.at(-1)) - 1
      this.hud.show()
    }
    if (code === 'Farther' || code === 'Nearer') {
      this.targeting.depth = Math.max(
        2,
        Math.min(
          this.g.advanced ? 35 : 30,
          (this.targeting.depth || cfg.airDistance) + (code === 'Farther' ? 1 : -1),
        ),
      )
      this.hud.show()
    }
    if (code === 'KeyT' && !this.g.lab) {
      this.targeting.depth = 0
      this.hud.show()
    }
    if (!this.preview && (code === 'KeyZ' || code === 'KeyE')) {
      this.hud.show()
      this.preview = code === 'KeyZ' ? 'zero' : 'local'
      this.chargeTime = 0
    }
    if (
      this.preview &&
      ((code === 'EndKeyZ' && this.preview === 'zero') || (code === 'EndKeyE' && this.preview !== 'zero'))
    ) {
      const kind = this.preview
      const aim = this.targeting.aim(kind)
      if (aim.valid && this.available(kind)) {
        const direction = new Vector3()
        if (kind === 'local') direction.fromArray(directions[this.selected].vector)
        if (kind === 'crush' && aim.surface) direction.copy(aim.normal).negate()
        this.cast(kind, aim.point, direction, kind === 'crush' ? this.power : 1)
      }
      this.cancel()
    }
  }
  cast(kind: FieldKind, center: Vector3, dir: Vector3, power = 1) {
    if (
      !this.available(kind) ||
      !Number.isFinite(center.lengthSq() + dir.lengthSq() + power) ||
      (kind === 'local' && !dir.lengthSq())
    )
      return
    if (this.g.battle && !this.g.battle.energy.pay(kind, power)) return
    const spec = cfg[kind]
    const same = this.fields.filter((f) => !f.hostile && f.kind === kind)
    if (same.length >= spec.limit) this.remove(same.reduce((a, b) => (a.id < b.id ? a : b)))
    const f = new GravityField(
      ++this.serial,
      kind,
      center,
      dir,
      this.g.player.body.id,
      Math.max(0, Math.min(1, power)),
      false,
      kind === 'local' ? radiusFor(kind, power) * this.g.upgrades.radius : undefined,
      kind === 'zero' ? spec.lifetime + this.g.upgrades.zero : undefined,
    )
    this.fields.push(f)
    this.g.presentation?.cue(kind, f.center, f.radius)
    if (kind === 'local') {
      this.charges--
      if (!this.cooldown.local) this.cooldown.local = spec.cooldown
    } else this.cooldown[kind] = spec.cooldown
    const combat = this.g.combat
    if (combat?.challenge) combat.active = true
    this.g.advanced?.combos.field(f)
    this.g.destruction?.field(f)
    this.effects.start(f)
    return f
  }
  hostile(owner: Body, center: Vector3, dir: Vector3, radius: number, lifetime: number) {
    const f = new GravityField(++this.serial, 'local', center, dir, owner.id, 1, true, radius, lifetime)
    this.fields.push(f)
    return f
  }
  releaseOwner(b: Body) {
    for (const f of this.fields.slice()) if (f.hostile && f.owner === b.id) this.remove(f)
  }
  clearPlayerFields() {
    for (const f of this.fields.slice()) if (!f.hostile) this.remove(f)
    this.cancel()
  }
  private remove(f: GravityField) {
    f.end()
    this.combos?.end(f)
    this.fields.splice(this.fields.indexOf(f), 1)
    this.effects.end(f)
  }
  before() {
    if (this.combos) this.combos.time += dt
    for (const kind of kinds)
      if (this.cooldown[kind]) {
        this.cooldown[kind] = Math.max(0, this.cooldown[kind] - dt - 1e-12)
        if (kind === 'local' && !this.cooldown.local && ++this.charges < cfg.local.limit)
          this.cooldown.local = cfg.local.cooldown
      }
    if (this.preview && this.preview !== 'zero') {
      this.chargeTime = Math.min(cfg.crush.charge, this.chargeTime + dt + 1e-12)
      if (
        (!binds.Crush || this.g.input.keys.has('Crush')) &&
        this.chargeTime >= cfg.crush.threshold &&
        (!this.g.campaign || this.g.campaign.has('crush'))
      )
        this.preview = 'crush'
    }
    for (let i = this.fields.length - 1; i >= 0; i--) {
      const f = this.fields[i]
      if (f.remaining < 1e-8) this.remove(f)
      else f.remaining -= dt
    }
    const { world } = this.g.physics
    this.resolver.solve(
      world.bodies,
      this.g.stage?.ambient.length ? [...this.fields, ...this.g.stage.ambient] : this.fields,
      world.gravity,
      this.resistanceOf,
      this.g.combat?.abilities.held?.body,
      this.g.advanced,
    )
  }
  draw(dt: number) {
    if (this.preview) this.targeting.aim(this.preview)
    this.effects.update(this, dt)
    this.hud.update(dt)
  }
  cancel() {
    this.preview = undefined
    this.chargeTime = 0
    this.effects.cancel()
  }
  reset() {
    this.cancel()
    while (this.fields.length) this.remove(this.fields[0])
    this.resolver.clear()
    this.playerField = undefined
    this.g.player.body.material!.restitution = 0
    this.combos?.reset()
    this.targeting.depth = 0
    this.modifiers.clear()
    this.charges = cfg.local.limit
    for (const k of kinds) this.cooldown[k] = 0
    this.hud.reset()
  }
}
