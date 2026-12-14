import { FlightHUD } from '../ui/FlightHUD'
import { settings, persist } from '../input/Bindings'
import { applyOptions, setup } from '../ui/Preferences'
import { visualLab } from '../presentation/VisualLab'
import { Presentation } from '../presentation/Presentation'
import { restoreQuality } from '../presentation/Settings'
import { classic, project } from '../progression/Modes'
import { derive } from '../progression/Profile'
import { BossManager } from '../boss/BossManager'
import { labProgress } from '../boss/BossLab'
import type { BossPort } from '../campaign/BossEncounter'
import { CampaignManager } from '../campaign/CampaignManager'
import { StageLoader } from '../campaign/StageLoader'
import { read } from '../campaign/CampaignSaveSystem'
import { CombatManager } from '../mastery/CombatManager'
import { Renderer } from './Renderer'
import { EnemyManager } from '../enemies/EnemyManager'
import { DestructionCity } from '../levels/DestructionCity'
import { DestructionSystem } from '../destruction/DestructionSystem'
import { ApocalypseLab } from '../levels/ApocalypseLab'
import { GravityAbilityCoordinator } from '../advanced/GravityAbilityCoordinator'
import { FieldLab } from '../levels/FieldLab'
import { GravityFieldManager } from '../fields/GravityFieldManager'
import { ContactShadows } from '../effects/ContactShadows'
import { CombatLab } from '../levels/CombatLab'
import { CombatSystem } from '../combat/CombatSystem'
import { Vector3 } from 'three'
import { Motion } from '../effects/Motion'
import { ParkourLab } from '../levels/ParkourLab'
import { MovementHUD } from '../ui/MovementHUD'
import { config } from '../config/GameConfig'
import { GameLoop } from './GameLoop'
import { PhysicsWorld } from '../physics/PhysicsWorld'
import { Player } from '../player/Player'
import { PlayerCamera } from '../player/PlayerCamera'
import { PlayerController } from '../player/PlayerController'
import { InputManager } from '../input/InputManager'
import { TestArena } from '../levels/TestArena'
import { ShiftWave } from '../effects/ShiftWave'
import { ShiftSound } from '../audio/ShiftSound'
import { HUD, get } from '../ui/HUD'

export class Game {
  readonly renderer = new Renderer()
  readonly physics = new PhysicsWorld()
  readonly map = new URLSearchParams(location.search).get('map')
  readonly lab = this.map === 'parkour' ? new ParkourLab(this.renderer.scene, this.physics) : null
  readonly fieldLab = this.map === 'field' ? new FieldLab(this.renderer.scene, this.physics) : null
  readonly boss?: BossManager
  readonly disk = ['campaign', 'plus', 'run'].includes(this.map || '') ? read() : null
  readonly trial = this.map === 'run' ? this.disk?.run : null
  readonly cycle = this.map === 'plus' ? Math.min(5, 1 + this.disk!.growth.cycles) : 0
  readonly progress = this.map === 'boss' ? labProgress() : this.disk ? project(this.disk, this.map) : null
  readonly upgrades = derive(this.progress?.growth, this.trial?.buffs, classic(this.trial))
  readonly stage = this.progress ? new StageLoader(this.progress, this.trial, this.cycle) : undefined
  readonly campaign?: CampaignManager
  readonly city =
    this.stage ||
    this.map === 'city' ||
    this.map === 'visual' ||
    this.map === 'warzone' ||
    this.map === 'mastery'
      ? new DestructionCity(
          this.renderer.scene,
          this.physics,
          this.map !== 'city',
          this.map === 'mastery',
          this.stage,
        )
      : null
  readonly enemies?: EnemyManager
  readonly battle?: CombatManager
  readonly destruction?: DestructionSystem
  readonly apocalypseLab =
    this.city ?? (this.map === 'apocalypse' ? new ApocalypseLab(this.renderer.scene, this.physics) : null)
  readonly advanced?: GravityAbilityCoordinator
  readonly combatLab =
    this.apocalypseLab ??
    this.fieldLab ??
    (this.map === 'combat' ? new CombatLab(this.renderer.scene, this.physics) : null)
  readonly fields?: GravityFieldManager
  readonly combat?: CombatSystem
  readonly arena = this.lab ?? this.combatLab ?? new TestArena(this.renderer.scene, this.physics)
  readonly player = new Player(
    this.physics,
    this.map === 'visual'
      ? Math.max(0, Math.min(5, Math.trunc(Number(new URLSearchParams(location.search).get('skin')) || 0)))
      : this.disk?.growth.skin,
  )
  readonly shadows = new ContactShadows(this.physics, this.player)
  readonly view = new PlayerCamera()
  readonly controller = new PlayerController(this.upgrades)
  readonly wave = new ShiftWave()
  readonly motion = new Motion(this.player.suit)
  readonly flight: FlightHUD
  readonly movementHUD: MovementHUD
  private pos = new Vector3()
  private wind = 0
  readonly sound = new ShiftSound()
  readonly hud = new HUD(this.physics.gravity, this.physics.objects.length)
  readonly input: InputManager
  readonly loop = new GameLoop(
    () => this.step(),
    (alpha, dt) => this.draw(alpha, dt),
  )
  private listeners = new AbortController()
  paused = false
  target = -1

  readonly presentation: Presentation
  constructor(boss?: BossPort) {
    restoreQuality()
    this.renderer.scene.add(this.player.model, this.wave, this.motion, this.shadows)
    if (this.lab) {
      this.player.bounds = { x: 24, y: 44, z: 54 }
      const { x, y, z } = this.lab.spawn
      this.player.spawn.set(x, y, z)
      this.player.reset()
    }
    if (this.combatLab) this.combat = new CombatSystem(this, this.listeners.signal)
    this.movementHUD = new MovementHUD(this, this.listeners.signal)
    this.controller.onDashEnd = () => this.wave.start(this.player.model, this.physics.gravity.up)
    this.controller.onImpact = (e) => {
      const power = Math.min(1.5, e.speed / 18)
      this.view.hit(power)
      this.sound.tone(135, 34, power * 0.12, 0.25)
      this.wave.start(this.player.model, e.normal)
      this.wave.position.copy(e.point).addScaledVector(e.normal, 0.08)
      this.wave.scale.setScalar(Math.max(0.13, power))
    }
    this.input = new InputManager(
      this.renderer.gl.domElement,
      (code) => this.handle(code),
      (x, y) => {
        if (!this.campaign?.frozen) {
          this.view.look(x, y, true)
          if (this.campaign && (x || y)) this.campaign.looked = true
        }
      },
      () => !this.paused,
      () => this.sound.unlock(),
      !!this.combat,
      () => ({ held: !!this.combat?.abilities.held, shield: !!this.advanced?.shield.active }),
    )
    if (!this.lab) this.fields = new GravityFieldManager(this, this.listeners.signal)
    if (this.apocalypseLab) {
      this.controller.specialKeys = true
      this.advanced = new GravityAbilityCoordinator(this)
      if (this.city) this.destruction = new DestructionSystem(this, this.city)
      if (this.city?.war) {
        this.enemies = new EnemyManager(this, this.listeners.signal)
        this.battle = new CombatManager(this, this.listeners.signal)
      }
    }
    const options = { signal: this.listeners.signal }
    const resize = () => this.renderer.resize(this.view.camera)
    window.addEventListener(
      'resize',
      () => {
        resize()
        if (this.paused) this.draw(1, 0)
      },
      options,
    )
    resize()
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) this.pause(true)
      },
      options,
    )
    const toggle = (id: string, change: (v: boolean) => void) => {
      const input = get(id) as HTMLInputElement
      input.addEventListener('change', () => change(input.checked), options)
      change(input.checked)
    }
    toggle('smooth', (v) => (this.view.smooth = v))
    toggle('shake', (v) => (this.view.shake = v))
    toggle('sound', (v) => (this.sound.enabled = v))
    toggle('stats', (v) => {
      get('debug').hidden = !v
      this.enemies?.debug(v)
      this.battle?.hud.debug(v)
    })
    get('pause').addEventListener('click', () => this.pause(true), options)
    get('settings').addEventListener('click', () => this.pause(true, true), options)
    get('resume').addEventListener('click', () => this.pause(false), options)
    get('reset').addEventListener(
      'click',
      () => {
        this.reset()
        this.pause(false)
      },
      options,
    )
    this.hud.dialog.addEventListener(
      'cancel',
      (e) => {
        e.preventDefault()
        this.pause(false)
      },
      options,
    )
    if (this.stage?.zone.elite && !boss) {
      this.boss = new BossManager(this)
      this.physics.collisions.bossLimit = (o, d, t) => this.boss!.cameraLimit(o, d, t)
    }
    if (this.stage) this.campaign = new CampaignManager(this, this.stage, boss ?? this.boss)
    this.presentation = new Presentation(this, this.listeners.signal)
    setup(this)
    this.flight = new FlightHUD(this)
    if (this.map === 'visual') visualLab(this, this.listeners.signal)
    this.draw(1, 0)
    this.loop.start()
  }

  private handle(code: string) {
    if (code === 'Blur') {
      if (!this.enemies?.done && (!this.campaign?.frozen || this.campaign.playing)) this.pause(true)
      return
    }
    if (code === 'KeyO') {
      settings.hud = (settings.hud + 1) % 4
      persist()
      applyOptions()
      return
    }
    if (this.map === 'visual' && code === 'KeyR') {
      location.reload()
      return
    }
    if (this.campaign?.action(code)) return
    if (this.enemies?.done && code === 'Escape') return
    if (this.battle?.hud.action(code) || this.enemies?.action(code)) return
    if (/^(Digit|Numpad)[1-6]$/.test(code)) this.shift(Number(code.at(-1)) - 1)
    if (code === 'KeyQ') this.shift(this.city ? this.physics.collisions.aim(this.view.camera) : this.target)
    if (code === 'KeyR') this.reset()
    if (code === 'KeyP' || code === 'Escape') this.pause(!this.paused)
    if (code === 'KeyV') this.view.cycle()
    if (code === 'KeyT' && (this.lab || this.destruction?.escape.enabled)) this.respawn()
    if (code === 'KeyN' && this.fieldLab?.zone === 4) this.fieldLab.select(4, (this.fieldLab.puzzle % 5) + 1)
    if (
      code === 'ShiftLeft' &&
      (!this.battle || this.battle.energy.can('dash')) &&
      this.controller.dash(this.view, this.input.keys, this.player.up)
    ) {
      this.battle?.energy.pay('dash')
      this.battle?.dash()
      this.campaign?.performed.add('dash')
      this.fields?.combos?.dashed()
      this.advanced?.combos.dashed()
      this.destruction?.combat.dash()
      this.presentation.cue('dash', undefined, 2)
    }
    if (code === 'F2') get('stats').click()
    if (code === 'KeyM') {
      this.pause(true, true)
      return
    }
    if (this.advanced?.action(code)) return
    this.fields?.action(code)
    this.combat?.action(code)
  }

  pause(value: boolean, settings = false) {
    if (this.paused === value) return
    this.paused = value
    if (value) this.sound.silence()
    this.input.clear()
    if (value) {
      this.fields?.cancel()
      this.advanced?.cancel()
      this.combat?.cancel()
      this.loop.stop()
      if (document.pointerLockElement) document.exitPointerLock()
      this.hud.dialog.querySelector('h2')!.textContent = settings ? '설정' : '일시 정지'
      this.hud.dialog.showModal()
    } else {
      this.hud.dialog.close()
      if (this.campaign?.frozen && !this.campaign.playing) {
        this.loop.start()
        return
      }
      this.sound.unlock()
      this.loop.start()
    }
  }

  shift(index: number) {
    const { gravity } = this.physics
    if (this.controller.shiftDelay || this.controller.state.locked) return
    const old = gravity.up.clone()
    if (index < 0 || index >= 6 || gravity.index === index || (this.battle && !this.battle.energy.shift()))
      return
    if (!gravity.set(index)) return
    this.campaign?.shifted(index)
    this.battle?.shift(old.dot(gravity.up) < -0.99)
    if (this.enemies) this.enemies.group.shifted++
    if (old.dot(gravity.up) < -0.99) {
      this.fields?.combos?.reversed()
      this.advanced?.combos.reversed()
    }
    if (!this.fields?.localPlayer) {
      this.view.turn(this.player.up, gravity.up)
      this.player.align()
      this.controller.shifted()
    } else this.controller.shiftDelay = config.shiftCooldown
    this.wave.scale.setScalar(1)
    this.hud.direction()
    this.wave.start(this.player.model, gravity.up)
    this.presentation.cue('shift', undefined, 4)
    this.sound.play()
  }

  respawn() {
    this.advanced?.stop()
    this.fields?.reset()
    this.combat?.cancel()
    this.input.clear()
    this.controller.reset()
    this.controller.state.set('RESPAWN', 0.14)
    this.player.reset()
    this.view.reset()
    const axis = this.lab?.gravity ?? 0
    this.physics.gravity.set(axis)
    if (this.lab) {
      const { x, y, z } = this.lab.checkpoint
      this.player.body.position.set(x, y, z)
    }
    this.destruction?.escape.recover()
    this.player.align()
    if (axis) this.view.turn(new Vector3(0, 1, 0), this.physics.gravity.up)
    this.hud.direction()
  }

  reset() {
    if (this.campaign) {
      this.campaign.retry()
      return
    }
    this.enemies?.clear()
    this.advanced?.reset()
    this.lab?.reset()
    this.fields?.reset()
    this.fieldLab?.reset()
    this.combat?.reset()
    this.destruction?.reset()
    this.controller.reset()
    this.input.clear()
    this.physics.gravity.set(0)
    this.player.reset()
    this.physics.objects.forEach((o) => o.reset())
    this.view.reset()
    this.wave.visible = false
    this.motion.reset()
    this.presentation?.reset()
    this.enemies?.reset()
    this.battle?.reset()
    this.player.suit.action = ''
    this.player.suit.crouch = this.player.suit.strike = 0
    this.hud.direction()
    this.draw(1, 0)
  }

  step() {
    if (this.campaign?.before()) return
    if (this.enemies?.done) return
    const { physics, player } = this
    this.destruction?.begin()
    this.advanced?.prepare()
    this.destruction?.flush()
    this.fields?.before()
    this.advanced?.control()
    this.controller.move(
      player,
      player.up,
      this.view.heading,
      this.input.keys,
      this.input.consumeJump(),
      this.view.camera.quaternion,
    )
    this.stage?.late?.arena.carry(this)
    this.battle?.before()
    this.enemies?.before()
    this.combat?.before()
    const start = this.enemies ? performance.now() : 0
    physics.step()
    if (this.enemies) this.enemies.physicsMs = performance.now() - start
    if (this.advanced) for (const { body } of physics.objects) physics.collisions.sweep(body)
    this.advanced?.shield.contacts()
    this.enemies?.contacts()
    this.destruction?.contacts()
    this.combat?.after()
    // Detaching armor unregisters the pre-step velocity needed by other contact handlers.
    this.boss?.contacts()
    if (player.recover() || this.lab?.step(this.pos.copy(player.body.position), this.input.keys.size > 0)) {
      if (this.boss?.run) this.player.reset()
      else if (this.campaign) this.campaign.fail('귀환 신호 감지')
      else this.respawn()
      return
    }
    this.controller.after(player, physics)
    this.stage?.late?.arena.after(this)
    this.fieldLab?.step(this)
    this.destruction?.end()
    this.enemies?.after()
    this.campaign?.after()
    this.wind -= config.step
    if (this.controller.surf && this.wind <= 0) {
      this.sound.tone(62 + this.controller.speed * 3, 55, 0.04, 0.26, 'triangle')
      this.wind = 0.16
    }
  }

  draw(alpha: number, dt: number) {
    this.player.sync(alpha)
    const suit = this.player.suit
    suit.holding = !!this.combat?.abilities.held
    suit.charging = !!this.combat?.abilities.charging || !!this.fields?.chargeTime
    suit.orbit = !!this.advanced?.shield.active
    suit.lean = Number(this.input.keys.has('KeyD')) - Number(this.input.keys.has('KeyA'))
    if (this.controller.surf) suit.action = 'GRAVITY_SURF'
    if (this.advanced?.collapse.active) suit.cue('collapse')
    if (this.enemies && this.enemies.damage.health <= 0) suit.cue('death')
    this.player.pose(this.view.heading, dt)
    for (const object of this.physics.objects) object.sync(alpha)
    this.shadows.update()
    this.arena.update(dt)
    this.wave.update(dt)
    const c = this.controller
    this.motion.update(this.player.model, dt, !!c.remaining, c.surf)
    this.view.boost = c.remaining ? 10 : c.surf ? Math.min(7, c.speed * 0.23) : 0
    this.target = this.view.update(this.player.model, this.physics.collisions, dt)
    this.hud.update(this.target, this.player, dt)
    this.movementHUD.update(this, dt)
    this.combat?.draw(dt)
    this.fields?.draw(dt)
    this.advanced?.draw(dt)
    this.destruction?.draw(dt)
    this.enemies?.draw(dt)
    this.battle?.hud.update(dt)
    this.campaign?.draw()
    this.boss?.hud.draw()
    this.flight.update(dt)
    this.presentation.render(dt)
  }

  dispose() {
    if (this.listeners.signal.aborted) return
    this.boss?.cleanup()
    this.enemies?.clear()
    this.advanced?.stop()
    this.advanced?.effects.dispose()
    this.destruction?.dispose()
    this.loop.stop()
    this.fields?.reset()
    this.listeners.abort()
    this.input.dispose()
    this.presentation.dispose()
    this.sound.dispose()
    this.renderer.dispose()
    for (const b of this.physics.world.bodies.slice()) this.physics.world.removeBody(b)
  }
}
