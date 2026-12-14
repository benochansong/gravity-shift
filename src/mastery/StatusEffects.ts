import type { EnemyBase } from '../enemies/EnemyBase'
export class StatusEffects {
  freeze = 0
  weak = 0
  armor = 0
  lock = 0
  protectedUntil = 0
  lastPull = 0
  lastTick = -1
  volume = -1
  wasAir = false
  lifted = false
  apply(e: EnemyBase, time: number, amount: number, critical: boolean, broken: boolean) {
    if (critical) this.weak = time + 5
    if (broken) this.armor = time + 8
    if ((amount < 6 && !broken) || time < this.protectedUntil || e.anchored) return
    const duration = amount >= 65 ? Math.min(2, 1 + amount / 250) : Math.min(0.8, 0.3 + amount / 120)
    const heavy = e.kind === 'Guardian'
    const end = time + duration * (heavy ? 0.72 : 1)
    this.protectedUntil = end + (heavy ? 1.1 : 0.48)
    e.stagger = end
    if (broken) {
      e.disable = time + 2
      this.protectedUntil = e.disable + 0.8
    }
    e.interrupt()
  }
  names(e: EnemyBase, time: number) {
    return [
      this.weak > time ? 'GRAVITY WEAKNESS' : '',
      this.armor > time ? 'ARMOR BREAK' : '',
      this.lock > time ? 'GRAVITY LOCK' : '',
      e.disable > time ? 'DISABLED' : e.stagger > time ? 'STAGGER' : '',
      e.state === 'ZERO_GRAVITY' ? 'ZERO G' : !e.grounded && !e.anchored ? 'AIRBORNE' : '',
    ].filter(Boolean)
  }
}
