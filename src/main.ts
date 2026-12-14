import { clear, plusReady } from './progression/Modes'
import './style.css'
import { Game } from './core/Game'

import { menu } from './campaign/Menu'
import { read } from './campaign/CampaignSaveSystem'
import './campaign/campaign.css'
import './presentation/display.css'
import './ui/interface.css'
document.getElementById('boot')?.remove()
const map = new URLSearchParams(location.search).get('map')
if (!map || map === 'menu') menu()
else {
  const story = ['campaign', 'plus', 'run'].includes(map)
  const data = story ? readCampaign() : undefined
  if (
    story &&
    (!data ||
      (map === 'campaign'
        ? data.finished
        : map === 'plus'
          ? !plusReady(data) || !data.ng || data.ng.finished
          : !clear(data) ||
            !data.run ||
            data.run.token !== new URLSearchParams(location.search).get('ticket')))
  )
    menu()
  else {
    const loader = document.createElement('section')
    loader.id = 'loading'
    loader.innerHTML =
      '<strong>GRAVITY <em>SHIFT</em></strong><p></p><small>표면을 조준해 중력을 바꾸세요 · ESC 설정</small>'
    loader.querySelector('p')!.textContent =
      (data
        ? map === 'run'
          ? data.run?.kind
          : 'STAGE ' + (map === 'plus' ? data.ng?.cp.stage : data.cp.stage)
        : map) + '　 /　 물리 공간 준비 중'
    document.body.append(loader)
    try {
      const game = new Game()
      loader.remove()
      if (map === 'combat' && new URLSearchParams(location.search).get('zone') === 'F') game.combat?.select(5)
      if (import.meta.env.DEV) Object.assign(window, { game })
      if (import.meta.hot) import.meta.hot.dispose(() => game.dispose())
      window.addEventListener(
        'pagehide',
        (e) => {
          if (!e.persisted) game.dispose()
        },
        { once: true },
      )
    } catch (e) {
      loader.innerHTML =
        '<h2>실행 오류 · WebGL과 저장소를 확인하세요</h2><button>다시 시도</button>　<a href="/">메뉴</a>'
      loader.querySelector('button')!.onclick = () => location.reload()
      console.error(e)
    }
  }
}
function readCampaign() {
  try {
    return read() ?? undefined
  } catch {
    return undefined
  }
}
