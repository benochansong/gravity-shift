import { clear, plusReady } from './progression/Modes'
import './style.css'
import { Game } from './core/Game'

import { menu } from './campaign/Menu'
import { read } from './campaign/CampaignSaveSystem'
import './campaign/campaign.css'
import './presentation/display.css'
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
    const game = new Game()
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
  }
}
function readCampaign() {
  try {
    return read() ?? undefined
  } catch {
    return undefined
  }
}
