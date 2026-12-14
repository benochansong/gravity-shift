import { DirectionalLight, Vector3 } from 'three'
import type { Game } from '../core/Game'
import { sounds, tracks } from '../audio/ShiftSound'
import { suits, bossNames } from '../progression/Profile'
import { kinds } from '../enemies/EnemyConfig'

export const visualZone = () => {
  const zone = new URLSearchParams(location.search).get('zone')
  return zone && /^[A-F]$/.test(zone) ? zone : 'A'
}
export function visualLab(g: Game, signal: AbortSignal) {
  const zone = visualZone(),
    m = g.enemies!,
    a = g.advanced!,
    snd = g.sound
  const panel = document.createElement('details')
  panel.id = 'visual-lab'
  panel.open = true
  const clean = 'AF'.includes(zone)
  document.body.classList.toggle('showcase', clean)
  document.body.append(panel)
  signal.addEventListener('abort', () => {
    panel.remove()
    document.body.classList.remove('showcase')
  })
  const titles = ['CHARACTER', 'ENEMY', 'BOSS', 'GRAVITY', 'DESTRUCTION', 'AUDIO STUDIO']
  const i = 'ABCDEF'.indexOf(zone)
  panel.innerHTML =
    '<summary>VISUAL LAB　　 ' +
    zone +
    '　/　' +
    titles[i] +
    '　　 M 설정　·　F2 측정</summary><div>' +
    [...'ABCDEF']
      .map(
        (z) =>
          '<a class="' + (zone === z ? 'selected' : '') + '" href="?map=visual&zone=' + z + '">' + z + '</a>',
      )
      .join('') +
    '<a href="./">MENU</a></div>'
  const select = (items: string[], change: (n: number) => void, initial = 0) => {
    const s = document.createElement('select')
    for (const item of items) s.add(new Option(item))
    s.selectedIndex = initial
    s.onchange = () => change(s.selectedIndex)
    panel.append(s)
    return s
  }
  const button = (title: string, fn: () => void) => {
    const b = document.createElement('button')
    b.textContent = title
    b.onclick = () => {
      snd.unlock()
      fn()
      b.blur()
    }
    panel.append(b)
  }
  const link = (name: string, url: string) => {
    const a = document.createElement('a')
    a.textContent = name
    a.href = url
    panel.append(a)
  }
  m.clear()
  m.practice = m.god = true
  if (zone === 'A') {
    select(suits, (n) => location.assign('?map=visual&zone=A&skin=' + n), g.player.suit.variant)
    const light = new DirectionalLight(0xff805e, 0)
    light.position.set(-3, 3, 8)
    g.renderer.scene.add(light)
    button('조명', () => {
      light.intensity = (light.intensity + 2) % 8
    })
    button('회전 / 정지', () => {
      g.presentation.orbit = !g.presentation.orbit
    })
    button('공격', () => g.presentation.cue('push'))
  } else if (zone === 'B') {
    const elite = new URLSearchParams(location.search).has('elite')
    const spawn = (n: number) => {
      m.clear()
      m.mode = 1
      const group = n === 0 ? kinds : [kinds[n - 1]]
      group.forEach((k, j) =>
        m.factory.create(
          k,
          new Vector3(
            n ? 0 : ((j % 4) - 1.5) * 3,
            k === 'Drone' ? 3 : 1.2,
            n ? 8 : 5 - 5 * Math.floor(j / 4),
          ),
          g.player.up,
        ),
      )
    }
    select(['전체', ...kinds], spawn)
    spawn(0)
    link(elite ? '일반형' : '강화형', '?map=visual&zone=B' + (elite ? '' : '&elite=1'))
    button('AI 전환', () => {
      m.mode = m.mode ? 0 : 1
    })
    button('피격', () => {
      for (const e of m.units.values()) m.damage.hit(e, 75, 'lab' + m.time, e.pos.clone())
    })
  } else if (zone === 'C') {
    bossNames.forEach((name, j) => link(name, '?map=boss&god=1&free=1&intro=1&stage=' + [3, 4, 6, 9, 10][j]))
    panel.append('M 키로 페이즈와 패턴 선택')
  } else if (zone === 'D') {
    const charge = () => {
      g.battle!.energy.value = 100
      a.gauge.fill()
    }
    charge()
    button('충전', charge)
    button('블랙홀', () => a.action('KeyF'))
    button('방어막', () => a.action('KeyC'))
    button('COLLAPSE', () => {
      charge()
      a.action('KeyX')
    })
    panel.append('Z 무중력 · E 길게 압축')
  } else if (zone === 'E') {
    button('구조물 붕괴', () =>
      g.destruction!.blast(g.combat!.abilities.impact.source('wave'), new Vector3(8, 3, -12), 14, 1900),
    )
    button('AI 8기', () => m.waves.spawn.queue.push(...kinds))
    link('재질별 실험', '?map=city&zone=A')
  } else {
    const track = select(['자동', ...tracks], (n) => {
      snd.unlock()
      snd.select(n - 1)
    })
    button('재생', () => {
      snd.enabled = true
      snd.select(track.selectedIndex - 1)
    })
    button('음소거', () => {
      snd.enabled = !snd.enabled
    })
    const fx = select(Object.keys(sounds), () => {})
    for (const [j, title] of ['좌', '중앙', '우'].entries()) {
      button(title, () => {
        const cam = g.view.camera
        snd.cue(fx.value, new Vector3((j - 1) * 9, 0, -2).applyQuaternion(cam.quaternion).add(cam.position))
      })
    }
    button('통신', () => snd.radio())
  }
}
