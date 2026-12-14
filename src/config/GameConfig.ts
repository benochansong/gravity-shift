export const config = {
  gravity: 9.81,
  step: 1 / 120,
  maxSpeed: 35,
  walk: 3, run: 6, sprint: 10, jump: 7,
  acceleration: 35, brake: 28, airAcceleration: 15, airSpeed: 12,
  jumpBuffer: .12, coyote: .1, extraJumps: 1, shiftCooldown: .25,
  dash: { speed: 25, duration: .3, cooldown: 1.2, charges: 2 },
  surf: 14, recoverImpact: 14, stunImpact: 23,
  spawn: [0, 1.06, 12] as const,
  camera: { distance: 4.3, rotationSpeed: 9, sensitivity: .0024, shake: .035 },
}

export const directions = [
  { name: '아래', axis: '−Y', vector: [0, -1, 0] },
  { name: '위', axis: '+Y', vector: [0, 1, 0] },
  { name: '왼쪽', axis: '−X', vector: [-1, 0, 0] },
  { name: '오른쪽', axis: '+X', vector: [1, 0, 0] },
  { name: '전방', axis: '−Z', vector: [0, 0, -1] },
  { name: '후방', axis: '+Z', vector: [0, 0, 1] },
] as const
