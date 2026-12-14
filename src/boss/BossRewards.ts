import { log } from '../progression/Profile'
import type { CampaignProgress } from '../campaign/CampaignSaveSystem'
import type { Spec } from './BossConfig'
export type Run = {
  seconds: number
  taken: number
  combo: number
  style: number
  broken: number
  blocks: number
  dodges: number
  ultimate: number
  special: number
}
export type Book = {
  kills: number
  paid: boolean
  fastest: number
  combo: number
  style: number
  broken: number
  best: Record<string, Run>
}
export function award(d: CampaignProgress, spec: Spec, r: Run, total: number) {
  const id = spec.id
  const old = d.bossRecords[id]
  const b: Book = old ?? {
    kills: 0,
    paid: d.bosses.includes(id),
    fastest: r.seconds,
    combo: 0,
    style: 0,
    broken: 0,
    best: {},
  }
  const first = !b.paid,
    prior = b.best[d.difficulty],
    record = !prior || r.seconds < prior.seconds
  const bonus =
    Number(!r.taken) * 150 +
    Number(r.broken === total) * 120 +
    Number(r.special > 0) * 80 +
    Number(r.seconds <= spec.limit) * 70 +
    Number(r.style >= 5) * 100 +
    Math.min(100, 10 * (r.blocks + r.dodges)) +
    Number(r.ultimate > 0) * 50
  // Only personal bests improve a repeated payout. There is no passive farm reward.
  const gp = first ? spec.reward + bonus : record ? Math.min(150, bonus) : 0
  if (record) b.best[d.difficulty] = { ...r }
  b.kills++
  b.paid = true
  b.fastest = Math.min(b.fastest, r.seconds)
  b.combo = Math.max(b.combo, r.combo)
  b.style = Math.max(b.style, r.style)
  b.broken = Math.max(b.broken, r.broken)
  d.bossRecords[id] = b
  if (!d.bosses.includes(id)) d.bosses.push(id)
  if (spec.stage === 10) d.coreDefeated = true
  d.eligibility.rush = d.bosses.length >= 5
  log(d, (first ? 'BOSS ' : 'REPLAY ') + id, gp)
  return { first, record, gp }
}
