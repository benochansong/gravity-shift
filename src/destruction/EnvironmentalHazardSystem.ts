import type { Game } from '../core/Game'
import type { Body } from 'cannon-es'
import type { Fragment } from './DebrisManager'
import type { Vector3 } from 'three'
export type EnvironmentalDamageEvent = {
  target: number
  structure: number
  speed: number
  mass: number
  ability?: string
  energy: boolean
}
export type EnvironmentChanged = {
  id: number
  center: Vector3
  size: Vector3
  change: 'fracture' | 'detach' | 'restore'
  cause: string
}
export class EnvironmentalHazardSystem {
  warning = ''
  until = 0
  hits = 0
  private toneAt = 0
  constructor(private g: Game) {}
  warn(text: string) {
    const now = this.g.fields!.combos!.time
    this.warning = text
    this.until = now + 1.45
    if (now > this.toneAt) {
      this.g.sound.tone(880, 415, 0.046, 0.3, 'triangle', 0, true)
      this.toneAt = now + 0.8
    }
  }
  contact(f: Fragment, target: Body, speed: number, energy = false) {
    if (speed < 4 && !energy) return
    const detail: EnvironmentalDamageEvent = {
      target: target.id,
      structure: f.node.id,
      speed,
      mass: f.mass,
      ability: f.hit.source?.ability,
      energy,
    }
    window.dispatchEvent(new CustomEvent('EnvironmentalDamageEvent', { detail }))
    if (target === this.g.player.body) {
      this.hits++
      this.warn(energy ? '코어 방출' : '잔해 충돌 · ' + speed.toFixed(1) + ' m/s')
      if (!this.g.combat!.fx.reduced) this.g.view.hit(Math.min(1, speed / 20))
    }
  }
}
