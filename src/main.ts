import './style.css'
import { Game } from './core/Game'

import { menu } from './campaign/Menu'
import { read } from './campaign/CampaignSaveSystem'
import './campaign/campaign.css'
const map = new URLSearchParams(location.search).get('map')
if (!map || map === 'menu') menu()
else {
  const data = map === 'campaign' ? readCampaign() : undefined
  if (map === 'campaign' && (!data || data.finished)) menu()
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
