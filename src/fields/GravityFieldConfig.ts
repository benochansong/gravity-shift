export const fieldConfig = {
  zero: {
    range: 25,
    radius: 8,
    strength: 0,
    lifetime: 8,
    cooldown: 12,
    limit: 1,
    targets: 50,
    priority: 200,
    color: 0x479aff,
  },
  local: {
    range: 30,
    radius: 10,
    strength: 19.62,
    lifetime: 10,
    cooldown: 8,
    limit: 3,
    targets: 64,
    priority: 100,
    color: 0x23ffc9,
  },
  crush: {
    range: 25,
    radius: 12,
    minRadius: 4,
    strength: 60,
    lifetime: 2.5,
    cooldown: 15,
    limit: 1,
    targets: 35,
    priority: 300,
    threshold: 0.3,
    charge: 2,
    color: 0xff477c,
  },
  maxAcceleration: 60,
  airDistance: 6,
  edgeTolerance: 0.14,
  zeroThrust: 18,
  zeroSpeed: 13,
  challenge: 120,
  resistance: { light: 0, crate: 0.05, part: 0.15, A: 0.05, B: 0.15, C: 0.4, D: 1 },
}
export type FieldKind = 'zero' | 'local' | 'crush'
export const kinds: FieldKind[] = ['zero', 'local', 'crush']
export const levels = ['GRAVITY PRESS', 'GRAVITY CRUSH', 'GRAVITY IMPLOSION']
export const level = (power: number) => (power >= 1 ? 2 : power >= 0.5 ? 1 : 0)
export const radiusFor = (kind: FieldKind, power: number) =>
  kind === 'crush'
    ? fieldConfig.crush.minRadius + power * (fieldConfig.crush.radius - fieldConfig.crush.minRadius)
    : fieldConfig[kind].radius
