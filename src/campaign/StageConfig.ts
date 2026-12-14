export type Point = [number, number, number]
export type Power =
  | 'shift'
  | 'dash'
  | 'push'
  | 'pull'
  | 'throw'
  | 'wave'
  | 'local'
  | 'crush'
  | 'shield'
  | 'volley'
  | 'zero'
  | 'hole'
  | 'collapse'
export type Goal =
  | 'train'
  | 'wall'
  | 'roof'
  | 'fight'
  | 'glass'
  | 'carry'
  | 'switch'
  | 'rise'
  | 'drop'
  | 'field'
  | 'press'
  | 'zero'
  | 'cross'
  | 'uplink'
  | 'data'
  | 'tower'
  | 'drift'
  | 'power'
  | 'network'
  | 'tune'
  | 'ride'
  | 'dock'
  | 'reroute'
  | 'portal'
  | 'cargoGate'
  | 'links'
  | 'jammer'
  | 'districts'
  | 'forceSeal'
  | 'spaceSeal'
  | 'controlSeal'
  | 'vacate'
export interface Zone {
  name: string
  radio: string
  goals: Goal[]
  foes?: string
  learn?: Power[]
  parallel?: boolean
  hazard?: 'fall' | 'press' | 'spin' | 'pulse'
  timer?: number
  vacuum?: boolean
  storm?: boolean
  moving?: boolean
  rebuild?: boolean
  falling?: boolean
  singularity?: boolean
  jam?: boolean
  elite?: 'IRON WARDEN' | 'SKY DEVOURER' | 'GRAVITY TITAN' | 'EVENT HORIZON' | 'GRAVITY CORE'
}
export interface StageConfig {
  id: number
  name: string
  region: string
  story: string
  minutes: string
  reward: number
  opening: string[]
  ending: string[]
  logs: string[]
  zones: Zone[]
}
export const keys: Record<Power, string> = {
  shift: '1–6 / Q 중력 전환',
  push: '좌클릭 밀기',
  pull: '우클릭 유지 당기기',
  throw: '잡고 좌클릭 투척',
  dash: 'Shift 대시',
  wave: '좌클릭 길게 충격파',
  local: 'B+방향 숫자 → E 국소장',
  crush: 'E 길게 압축',
  shield: 'C 방어막',
  volley: '다시 C 길게 일제 발사',
  zero: 'Z 무중력',
  hole: 'F 블랙홀',
  collapse: 'X GRAVITY COLLAPSE',
}
export const enemyCodes = {
  S: 'Soldier',
  D: 'Drone',
  A: 'Anchor',
  G: 'Guardian',
  I: 'Assassin',
  R: 'Reflector',
  C: 'Controller',
  N: 'Nullifier',
} as const
export const hints = {
  S: '병사 · 흉부를 조준하세요',
  D: '드론 · 측면 추진기가 약점입니다',
  A: '고정 유닛 · 하단 고정부를 노리세요',
  G: '중장갑 · 잔해로 장갑을 깨세요',
  I: '암살자 · 돌진을 피한 직후 반격하세요',
  R: '반사기 · 뒤로 돌아가세요',
  C: '제어기 · 중력장 밖에서 코어를 맞히세요',
  N: '교란기 · 방해 반경 밖에서 상단을 노리세요',
}
export const logTypes = [
  'RESEARCH LOG',
  'GRAVITY DATA',
  'SECURITY RECORD',
  'CORPORATE MESSAGE',
  'GRAVITY CORE FRAGMENT',
]
