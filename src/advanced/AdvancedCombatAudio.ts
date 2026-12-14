import type { Game } from '../core/Game'
import type { GravityVolume } from './GravityVolume'

const cues = { ready: [490, 980], block: [1220, 340], volley: [780, 45], shield: [180, 640] }
export class AdvancedCombatAudio {
  private next = 0
  constructor(private g: Game) {}
  stop() {
    this.next = 0.25
    this.g.sound.silence()
  }
  play(name: keyof typeof cues) {
    const [a, b] = cues[name]
    this.g.sound.tone(a, b, 0.082, 0.38, 'triangle', 0, true)
  }
  phase(v: GravityVolume) {
    const ult = v.kind === 'collapse'
    const sound = this.g.sound
    if (v.phase === 3) {
      sound.tone(190, 22, 0.27, 1.15, 'sine', 0, true)
      sound.tone(940, 65, 0.12, 0.47, 'triangle', 0, true)
      sound.tone(165, 44, 0.09, 1.55, 'triangle', -0.35, true)
    } else if (v.phase === 4) sound.tone(880, 440, 0.04, 0.78)
    else {
      sound.tone(ult ? 770 : 360, ult ? 144 : 45, 0.07, 0.68, 'triangle', 0, true)
      sound.tone(38, 90 + v.phase * 50, 0.11, 0.8)
    }
  }
  update(dt: number, v: GravityVolume) {
    if (dt <= 0 || this.g.paused || !this.g.combat!.left) return
    this.next -= dt
    if (this.next > 0) return
    const ult = v.kind === 'collapse' && v.active
    this.next = ult ? 0.25 : 0.5
    const volume = v.active
      ? 0.042 * Math.min(1, 14 / Math.max(1, this.g.view.camera.position.distanceTo(v.focus)))
      : 0.009
    const f = ult ? 48 + v.phase * 12 : v.active ? 65 : 55
    this.g.sound.tone(f, f * 1.06, volume, this.next * 1.5)
    this.g.sound.tone(f * 1.5, f * 2, volume * 0.4, this.next, 'triangle')
  }
}
