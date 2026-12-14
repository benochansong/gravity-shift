import { derive } from '../progression/Profile'
import { balance as cfg, cost, type Skill } from './CombatBalanceConfig'
export class EnergySystem {
  mods = derive()
  price(skill: Skill, power = 0) {
    return Math.round(cost(skill, power) * this.mods.cost * 100) / 100
  }
  value = cfg.recovery.max
  spent = 0
  recovered = 0
  delay = 0
  emergency = 0
  warning = 0
  boost = 0
  rate = 0
  reason = '시작'
  private credits: { amount: number; time: number }[] = []
  can(skill: Skill, power = 0) {
    const ok = this.value + 1e-8 >= this.price(skill, power)
    if (!ok) this.warning = 0.75
    return ok
  }
  pay(skill: Skill, power = 0) {
    if (!this.can(skill, power)) return false
    this.use(this.price(skill, power), true)
    return true
  }
  shift() {
    if (this.value >= this.price('shift')) return this.pay('shift')
    if (this.emergency > 0) return false
    this.emergency = cfg.recovery.emergency
    return true
  }
  use(amount: number, paid = false) {
    if (!paid) amount *= this.mods.cost
    const used = Math.min(amount, this.value)
    this.spent += used
    this.value = Math.max(0, this.value - used)
    this.delay = cfg.recovery.delay
    return this.value > 1e-8
  }
  add(amount: number, reason: string, time?: number) {
    if (time !== undefined) {
      this.credits = this.credits.filter((c) => time - c.time < 1)
      amount = Math.max(
        0,
        Math.min(amount, cfg.recovery.perSecond - this.credits.reduce((n, c) => n + c.amount, 0)),
      )
    }
    const delta = Math.min(amount, this.mods.energy - this.value)
    if (delta > 0) {
      this.reason = reason
      this.value += delta
      this.recovered += delta
      if (time !== undefined) this.credits.push({ time, amount: delta })
    }
    return delta
  }
  tick(dt: number, fighting: boolean, regen: number) {
    const usable = Math.max(0, dt - this.delay)
    this.warning = Math.max(0, this.warning - dt)
    this.delay = Math.max(0, this.delay - dt)
    this.emergency = Math.max(0, this.emergency - dt)
    this.rate = this.delay
      ? 0
      : (fighting ? cfg.recovery.battle : cfg.recovery.normal) *
        regen *
        this.mods.regen *
        (this.mods.overdrive > 0 ? 1.5 : 1) *
        (this.boost > 0 ? 1.75 : 1)
    this.boost = Math.max(0, this.boost - dt)
    if (usable > 0) this.add(this.rate * usable, '자연 회복')
  }
}
