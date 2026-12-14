import { profile, valid, log, check, derive } from '../progression/Profile'
import { validRun, type Trial } from '../progression/Modes'
import type { Book } from '../boss/BossRewards'
import { levels, stages, unlocked, spawn } from './StageRegistry'
import type { Power } from './StageConfig'
import { balance, rank } from '../mastery/CombatBalanceConfig'

export const empty = () => ({
  impact: 0,
  ultimate: 0,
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
  position: stage === 7 && zone === 4 ? [0, 23, 18] : ([...spawn] as number[]),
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
  retries: 0,
  formal: false,
  side: [false, false, false],
  advanced: 0,
})
type RecordBook = { score: number; time: number; grade: number; bonus: boolean[] }
export const fresh = () => ({
  version: 4,
  growth: profile(),
  run: null as Trial | null,
  ng: null as { cp: ReturnType<typeof checkpoint>; seen: string[]; open: number; finished: boolean } | null,
  coreDefeated: false,
  finalEscape: false,
  bossRecords: {} as Record<string, Book>,
  campaignClear: false,
  endingSeen: false,
  previewClear: false,
  elite: [] as string[],
  bosses: [] as string[],
  totals: empty(),
  eligibility: { plus: false, rush: false, endless: false, master: false },
  milestones: {} as Record<number, string[]>,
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
  return decode(raw)
}
export function decode(raw: string): CampaignProgress {
  const d = JSON.parse(raw, (k, v) => {
    if (['__proto__', 'constructor', 'prototype'].includes(k)) throw Error('Invalid key')
    return v
  }) as CampaignProgress
  if (d.version === 1) {
    const c = d.cp
    const prior = { ...d }
    Object.assign(d, fresh(), prior, { version: 2 })
    d.cp = { ...checkpoint(c.stage, c.zone), ...c }
    if (d.records?.[5]) {
      d.open = Math.max(6, d.open)
      if (d.finished) {
        d.cp = checkpoint(6)
        d.finished = false
      }
      d.powers = [...new Set([...d.powers, ...unlocked(6, 0)])]
    }
  }
  if (d.version === 2) {
    d.previewClear ||= d.campaignClear
    d.campaignClear = d.finalEscape = d.coreDefeated = d.cp.formal = false
    d.bossRecords = {}
    d.eligibility = { ...fresh().eligibility }
    d.version = 3
  }
  const c = d.cp,
    s = stages[c.stage - 1]
  if (d.run) {
    d.run.impact ??= 0
    d.run.environment ??= 0
  }
  for (const stats of [d.totals, c.stats, d.ng?.cp?.stats]) {
    if (stats) {
      stats.impact ??= 0
      stats.ultimate ??= 0
    }
  }
  if (d.version === 3) {
    d.growth = profile(d.gp)
    d.ng = null
    d.run = null
    d.version = 4
  }
  const list = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string')
  if (
    d.version !== 4 ||
    ![d.elite, d.bosses, d.seen, c.completed, c.broken, c.devices, ...Object.values(d.milestones)].every(
      list,
    ) ||
    Object.values(d.settings).some((v) => typeof v !== 'boolean' && typeof v !== 'string') ||
    typeof c.replay !== 'boolean' ||
    typeof c.stats.clean !== 'boolean' ||
    typeof d.endingSeen !== 'boolean' ||
    typeof d.previewClear !== 'boolean' ||
    Object.keys(fresh().eligibility).some(
      (k) => typeof d.eligibility[k as keyof typeof d.eligibility] !== 'boolean',
    ) ||
    (d.ng && Object.keys(d.ng).some((k) => !['open', 'cp', 'seen', 'finished'].includes(k))) ||
    !valid(d) ||
    (d.run !== null && !validRun(d.run)) ||
    (d.ng !== null &&
      (!Array.isArray(d.ng.seen) || typeof d.ng.finished !== 'boolean' || !d.campaignClear)) ||
    typeof d.finished !== 'boolean' ||
    c.hp <= 0 ||
    c.hp > 160 ||
    c.energy < 0 ||
    c.energy > 130 ||
    c.gauge < 0 ||
    c.gauge > 100 ||
    d.logs.some((i) => !Number.isInteger(i) || i < 0 || i >= 20) ||
    !Number.isInteger(c.zone) ||
    !Number.isInteger(c.stage) ||
    !d.bossRecords ||
    Array.isArray(d.bossRecords) ||
    typeof d.bossRecords !== 'object' ||
    Object.values(d.bossRecords).some(
      (r) =>
        !r ||
        !r.best ||
        Array.isArray(r.best) ||
        typeof r.best !== 'object' ||
        ![r.combo, r.style, r.broken].every(Number.isFinite) ||
        Object.entries(r.best).some(
          ([mode, v]) =>
            !levels.includes(mode) ||
            ![
              v.seconds,
              v.taken,
              v.combo,
              v.style,
              v.broken,
              v.blocks,
              v.dodges,
              v.ultimate,
              v.special,
            ].every(Number.isFinite),
        ) ||
        !Number.isSafeInteger(r.kills) ||
        !Number.isFinite(r.fastest) ||
        typeof r.paid !== 'boolean',
    ) ||
    [d.cp.formal, d.coreDefeated, d.finalEscape, d.campaignClear].some((x) => typeof x !== 'boolean') ||
    d.campaignClear !== (d.coreDefeated && d.finalEscape) ||
    !d.totals ||
    !d.milestones ||
    !Array.isArray(d.elite) ||
    !Array.isArray(d.bosses) ||
    !Array.isArray(d.cp.side) ||
    !d.eligibility ||
    d.cp.side.length !== 3 ||
    d.cp.side.some((x) => typeof x !== 'boolean') ||
    !Number.isFinite(d.cp.retries) ||
    !Number.isFinite(d.cp.advanced) ||
    !Object.entries(empty()).every(
      ([k, v]) => typeof v === 'boolean' || Number.isFinite(d.totals[k as keyof Stats]),
    ) ||
    !s?.zones[c.zone] ||
    !Array.isArray(d.bosses) ||
    !Array.isArray(d.logs) ||
    new Set(d.logs).size !== d.logs.length ||
    ![d.records, d.settings, d.bossRecords, d.milestones].every(
      (x) => x && typeof x === 'object' && !Array.isArray(x),
    ) ||
    ![...d.cp.powers, ...d.powers].every((x) => unlocked(10, 5).includes(x)) ||
    !d.cp.position.every((v) => Math.abs(v) <= 100) ||
    Math.abs(Math.hypot(...d.cp.heading) - 1) > 0.01 ||
    !d.seen.every((v) => typeof v === 'string') ||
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
    Object.keys(d.records).some((id) => !stages[Number(id) - 1] || String(Number(id)) !== id) ||
    Object.values(d.records).some(
      (r) =>
        !r ||
        !Array.isArray(r.bonus) ||
        r.bonus.some((x) => typeof x !== 'boolean') ||
        !balance.ranks[r.grade] ||
        ![r.time, r.grade, r.score].every(Number.isFinite),
    )
  )
    throw Error('손상되었거나 호환되지 않는 저장본')
  if (d.ng) decode(JSON.stringify({ ...d, ...d.ng, ng: null }))
  return d
}
export function save(d: CampaignProgress) {
  try {
    const prior = localStorage.getItem(key)
    const next = JSON.stringify(d)
    decode(next)
    if (prior === next) return true
    if (prior) {
      decode(prior)
      localStorage.setItem(key + '.previous', prior)
    }
    localStorage.setItem(key, next)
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
  if (id >= 6) return [...d.cp.side]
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
    (record ? 50 : 0) +
    (id >= 6 ? Math.min(300, 5 * (t.blocks + t.dodges) + 20 * d.cp.advanced) : 0)
  d.records[id] = {
    score: Math.max(score, old?.score || 0),
    grade: Math.max(grade, old?.grade || 0),
    time: Math.min(t.seconds, old?.time ?? Infinity),
    bonus: bonus.map((v, i) => v || !!old?.bonus[i]),
  }
  const a = d.totals
  for (const k of ['kills', 'seconds', 'blocks', 'dodges', 'environment', 'taken'] as const) a[k] += t[k]
  a.impact = Math.max(a.impact, t.impact ?? 0)
  a.ultimate += t.ultimate ?? 0
  a.score += score
  a.combo = Math.max(a.combo, t.combo)
  a.style = Math.max(a.style, t.style)
  d.milestones[id] = [...new Set([...(d.milestones[id] || []), ...d.cp.completed])]
  log(d, (old ? 'REPLAY ' : 'STAGE ') + id, gp, 300 + Math.floor(((id - 1) * 1200) / 9) + count * 50)
  d.open = Math.min(stages.length, Math.max(d.open, id + 1))
  if (id < stages.length) selectStage(d, id + 1)
  else {
    d.finished = true
    if (d.cp.formal && d.coreDefeated) {
      d.finalEscape = d.campaignClear = true
      d.eligibility = { plus: true, rush: d.bosses.length >= 5, endless: true, master: true }
    } else d.previewClear = true
    d.cp = checkpoint(id)
  }
  check(d)
  if (!d.finished) {
    const a = derive(d.growth)
    d.cp.hp = a.hp
    d.cp.energy = a.energy
  }
  return { score, grade: balance.ranks[grade], gp, record, count, logs, first: !old }
}
