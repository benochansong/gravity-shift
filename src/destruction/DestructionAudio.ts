import type { Game } from '../core/Game'
import type { DestructibleObject as Node } from './DestructibleObject'
export class DestructionAudio {
  private cue?: { n: Node; weight: number; loud: boolean }
  private next = 0
  constructor(private g: Game) {}
  hit(n: Node, loud: boolean) {
    const weight =
      ((loud ? 2 : 0.6) * Math.log2(n.mass + 1)) / (6 + n.center.distanceTo(this.g.view.camera.position))
    if (!this.cue || weight > this.cue.weight) this.cue = { n, weight, loud }
  }
  update(dt: number) {
    this.next -= dt
    if (this.next > 0 || !this.cue || this.g.paused) return
    const { n, loud, weight } = this.cue
    const gain = Math.min(0.13, weight * 0.11),
      tone = n.spec.tone
    this.g.sound.tone(
      tone,
      n.material === 'glass' ? 800 : 57,
      gain,
      loud ? 0.39 : 0.16,
      n.spec.metal ? 'triangle' : 'sine',
      0,
      loud,
    )
    if (loud)
      this.g.sound.tone(
        n.role === 'generator' ? 630 : n.detached ? 86 : 154,
        29,
        gain,
        0.6,
        'triangle',
        0,
        true,
      )
    this.next = 0.085
    this.cue = undefined
  }
  reset() {
    this.next = 0
    this.cue = undefined
  }
}
