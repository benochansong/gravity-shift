import { directions } from '../config/GameConfig'
import type { GravitySystem } from '../physics/GravitySystem'
import type { Player } from '../player/Player'

export const get = (id: string) => document.getElementById(id)!
const arrows = [
  'M27 13h6v19l9-9 4 5-16 17-16-17 4-5 9 9z',
  'M27 47h6V28l9 9 4-5-16-17-16 17 4 5 9-9z',
  'M47 27v6H28l9 9-5 4-17-16 17-16 5 4-9 9z',
  'M13 27v6h19l-9 9 5 4 17-16-17-16-5 4 9 9z',
  'M30 12 46 32 30 25 14 32z M30 30 46 48 30 41 14 48z',
  'M30 48 46 28 30 35 14 28z M30 30 46 12 30 19 14 12z',
]

export class HUD {
  readonly dialog = document.querySelector('dialog')!
  private frames = 0
  private elapsed = 0
  private target = -2
  constructor(
    private gravity: GravitySystem,
    count: number,
  ) {
    get('count').textContent = String(count)
    get('force').textContent = gravity.strength.toFixed(2)
    get('keys').innerHTML = directions
      .map((d, i) => `<div class="key"><b>${i + 1}</b>${d.name}</div>`)
      .join('')
    this.direction()
  }
  direction() {
    const i = this.gravity.index
    get('name').textContent = directions[i].name
    get('axis').textContent = directions[i].axis
    get('arrow').innerHTML = `<path d="${arrows[i]}"/>`
    get('direction').animate(
      [
        { transform: 'scale(.6)', opacity: 0.4 },
        { transform: 'scale(1)', opacity: 1 },
      ],
      { duration: 260 },
    )
    document.querySelectorAll('.key').forEach((el, j) => el.classList.toggle('active', i === j))
  }
  update(target: number, player: Player, dt: number) {
    if (this.target !== target) {
      this.target = target
      get('target').textContent = target < 0 ? '' : `Q  ·  ${directions[target].name}`
    }
    this.frames++
    this.elapsed += dt
    if (this.elapsed < 0.25) return
    if (!get('debug').hidden) {
      const vec = (v: number[]) => v.map((n) => n.toFixed(2)).join('  ')
      get('debug').textContent = [
        `${Math.round(this.frames / this.elapsed)} FPS     ${player.grounded ? '접지' : '공중'}`,
        'G   ' + vec(this.gravity.up.clone().multiplyScalar(-this.gravity.strength).toArray()),
        'POS ' + vec(player.body.position.toArray()),
        'VEL ' + vec(player.body.velocity.toArray()),
      ].join('\n')
    }
    this.elapsed = this.frames = 0
  }
}
