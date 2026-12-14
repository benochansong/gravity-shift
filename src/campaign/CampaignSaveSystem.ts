import { levels, stages, unlocked, spawn } from './StageRegistry'
import type { Power } from './StageConfig'
import { balance, rank } from '../mastery/CombatBalanceConfig'

export const empty = () => ({
  score: 0,
  seconds: 0,
  kills: 0,
  combo: 0,
  style: 0,
  taken: 0,
  blocks: 0,
  dodges: 0,
  environment: 0,
  clean: false,
})
export type Stats = ReturnType<typeof empty>
export const checkpoint = (stage = 1, zone = 0) => ({
  stage,
  zone,
  position: [...spawn] as number[],
  heading: [0, 0, 0, 1],
  gravity: 0,
  hp: 100,
  energy: 100,
  gauge: 0,
  stats: empty(),
  completed: [] as string[],
  broken: [] as string[],
  devices: [] as string[],
  powers: unlocked(stage, zone),
  replay: false,
})
type RecordBook = { score: number; time: number; grade: number; bonus: boolean[] }
export const fresh = () => ({
  version: 1,
  difficulty: 'NORMAL',
  settings: {} as Record<string, string | boolean>,
  open: 1,
  cp: checkpoint(),
  powers: [] as Power[],
  logs: [] as number[],
  seen: [] as string[],
  records: {} as Record<number, RecordBook>,
  gp: 0,
  finished: false,
})
export type CampaignProgress = ReturnType<typeof fresh>
export const key = 'gravity-shift.campaign.v1'
export function read(): CampaignProgress | null {
  const raw = localStorage.getItem(key)
  if (raw === null) return null
  const d = JSON.parse(raw) as CampaignProgress,
    c = d.cp,
    s = stages[c.stage - 1]
  if (
    d.version !== 1 ||
    !s?.zones[c.zone] ||
    !levels.includes(d.difficulty) ||
    !Number.isInteger(d.open) ||
    d.open < c.stage ||
    d.open > stages.length ||
    !d.records ||
    !d.settings ||
    !Number.isSafeInteger(d.gp) ||
    d.gp < 0 ||
    ![d.logs, d.seen, d.powers, c.powers, c.broken, c.devices, c.completed, c.position, c.heading].every(
      Array.isArray,
    ) ||
    c.position.length !== 3 ||
    c.heading.length !== 4 ||
    ![
      c.hp,
      c.energy,
      c.gauge,
      ...c.position,
      ...c.heading,
      ...Object.keys(empty())
        .filter((k) => k !== 'clean')
        .map((k) => c.stats[k as keyof Stats]),
    ].every(Number.isFinite) ||
    !Number.isInteger(c.gravity) ||
    c.gravity < 0 ||
    c.gravity > 5 ||
    Object.values(d.records).some(
      (r) => !r || !Array.isArray(r.bonus) || ![r.time, r.grade, r.score].every(Number.isFinite),
    )
  )
    throw Error('손상되었거나 호환되지 않는 저장본')
  return d
}
export function save(d: CampaignProgress) {
  try {
    localStorage.setItem(key, JSON.stringify(d))
    return true
  } catch {
    return false
  }
}
export function selectStage(d: CampaignProgress, id: number, replay = false) {
  if (!stages[id - 1] || id > d.open) return false
  d.finished = false
  d.cp = checkpoint(id)
  d.cp.replay = replay
  if (replay) d.cp.powers = [...new Set([...d.powers, ...d.cp.powers])]
  return true
}
export function optional(d: CampaignProgress, t: Stats) {
  const id = d.cp.stage
  return [d.logs.some((i) => Math.floor(i / 2) === id - 1), t.combo >= 4 + id * 2, t.clean]
}
export function result(d: CampaignProgress, t: Stats) {
  const id = d.cp.stage,
    s = stages[id - 1],
    old = d.records[id]
  const bonus = optional(d, t),
    count = bonus.filter(Boolean).length,
    logs = d.logs.filter((i) => Math.floor(i / 2) === id - 1).length
  const score = t.score + count * 500
  const grade = rank(Math.min(4000, score / (3 + id)) + t.style * 350 + 950 - Math.min(1300, t.taken * 3))
  const record = !old || score > old.score
  const gp =
    (old ? Math.floor(s.reward * 0.2) : s.reward) +
    grade * 20 +
    count * 50 +
    logs * 25 +
    (t.taken === 0 ? 100 : 0) +
    (record ? 50 : 0)
  d.records[id] = {
    score: Math.max(score, old?.score || 0),
    grade: Math.max(grade, old?.grade || 0),
    time: Math.min(t.seconds, old?.time ?? Infinity),
    bonus: bonus.map((v, i) => v || !!old?.bonus[i]),
  }
  d.gp += gp
  d.open = Math.min(stages.length, Math.max(d.open, id + 1))
  if (id < stages.length) selectStage(d, id + 1)
  else {
    d.finished = true
    d.cp = checkpoint(id)
  }
  return { score, grade: balance.ranks[grade], gp, record, count, logs, first: !old }
}
