import { Vector3 } from 'three'
import type { Game } from '../core/Game'
import type { StageLoader } from './StageLoader'
export const phases = [
  'ABSOLUTE CONTROL',
  'GRAVITY DOMINATION',
  'EVENT HORIZON',
  'WORLD COLLAPSE',
  'FINAL SINGULARITY',
]
export type BossKind = 'IRON WARDEN' | 'SKY DEVOURER' | 'GRAVITY TITAN' | 'EVENT HORIZON' | 'GRAVITY CORE'
export type BossPort = { start: (event: ReturnType<typeof encounter>) => void }
export function encounter(
  g: Game,
  s: StageLoader,
  id: BossKind,
  done: () => void,
  phase: (n: number) => void,
) {
  const radius = id === 'GRAVITY CORE' ? 40 : 30
  return {
    id,
    rushId: 'boss-' + s.stage.id,
    checkpoint: [s.stage.id, s.cp.zone],
    startCondition: 'sector-entry',
    spawn: new Vector3(0, 12, -5),
    camera: new Vector3(6, 5, 17),
    bounds: { radius, height: radius === 40 ? 40 : 27 },
    weakPoints: s.late?.links.length
      ? s.late.links.map((x) => x.center.clone())
      : [new Vector3(-3, 11, -5), new Vector3(3, 11, -5)],
    phases: id === 'GRAVITY CORE' ? phases : [],
    health: { fraction: 1 },
    phase,
    reshape: () => s.late?.arena.rebuild(g, g.campaign!.time),
    failed: () => g.campaign?.fail('전투 실패'),
    restore: () => g.campaign?.retry(),
    defeated: (reward = 0) => {
      if (!s.data.bosses.includes(id)) {
        s.data.bosses.push(id)
        if (Number.isSafeInteger(reward) && reward > 0) s.data.gp += reward
      }
      done()
    },
  }
}
