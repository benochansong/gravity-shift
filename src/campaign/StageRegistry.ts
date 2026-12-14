import { lab } from './lab'
import { city } from './city'
import { forge } from './forge'
import { sky } from './sky'
import { orbit } from './orbit'
import type { Power } from './StageConfig'
import { overload } from './Overload'
import { skyline } from './Skyline'
import { fortress } from './Fortress'
import { rift } from './Rift'
import { core } from './Core'
export const stages = [lab, city, forge, sky, orbit, overload, skyline, fortress, rift, core]
export const stageName = (id: number) => 'STAGE ' + String(id).padStart(2, '0')
export const unlocked = (id: number, index: number): Power[] =>
  stages
    .slice(0, id)
    .flatMap((s) => s.zones.slice(0, s.id === id ? index + 1 : undefined).flatMap((z) => z.learn || []))
export const levels = ['EASY', 'NORMAL', 'HARD', 'NIGHTMARE']
export const duration = (seconds: number, difficulty: string) =>
  Math.ceil(seconds * ([1.4, 1, 0.91, 0.84][levels.indexOf(difficulty)] ?? 1))
export const spawn = [0, 1.12, 20] as const
export const settings = [
  'quality',
  'smooth',
  'shake',
  'sound',
  'reduce',
  'lines',
  'wide',
  'modifier',
  'sensitivity',
  'rotationSpeed',
  'baseDistance',
  'fov',
  'intensity',
  'alignment',
]
