import type { DestructibleObject as Node } from './DestructibleObject'
import { phases } from './DestructionConfig'
export class BuildingCollapseSystem {
  readonly buildings = new Map<string, { phase: number; count: number; last: number }>()
  phase = ''
  chains = 0
  private age = 0
  progress(n: Node, index: number) {
    if (!n.building) return false
    const state = this.buildings.get(n.building) ?? { phase: 0, count: 0, last: 0 }
    if (index === 1) state.count++
    const large = index === 1 && state.count === 3
    if (index === 2) this.chains++
    if (state.phase === 4) state.phase = 0
    state.phase = Math.max(state.phase, index, large ? 3 : 0)
    state.last = this.age
    this.phase = phases[state.phase]
    this.buildings.set(n.building, state)
    return large
  }
  tick(dt: number) {
    this.age += dt
    for (const s of this.buildings.values()) {
      if (s.phase > 0 && s.phase < 4 && this.age - s.last > 3) {
        s.phase = 4
        this.phase = phases[4]
      }
    }
  }
  reset() {
    this.buildings.clear()
    this.chains = this.age = 0
    this.phase = ''
  }
}
