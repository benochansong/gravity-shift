import { advancedConfig as cfg } from './AdvancedCombatConfig'
import type { Source } from '../combat/ImpactSystem'

export class UltimateGauge {
  value = 0
  debug = false
  uses = 0
  get full() {
    return this.value >= cfg.collapse.required
  }
  reset() {
    this.debug = false
    this.value = this.uses = 0
  }
  fill() {
    this.value = cfg.collapse.required
    this.debug = true
  }
  consume() {
    this.value = 0
    this.uses++
  }
  hit(source: Source, rank: number, killed: boolean, combo: boolean) {
    if (source.ability === 'collapse') return
    const c = cfg.charge
    const amount = Math.max(
      rank >= 3 ? c.critical : rank >= 2 ? c.heavy : c.hit,
      source.count === 3 ? c.chain : 0,
      killed ? c.destroy : 0,
      combo ? c.combo : 0,
    )
    this.value = Math.min(cfg.collapse.required, this.value + amount)
  }
}
