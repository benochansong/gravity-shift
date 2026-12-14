import './style.css'
import { Game } from './core/Game'

const game = new Game()
if (import.meta.env.DEV) Object.assign(window, { game })
if (import.meta.hot) import.meta.hot.dispose(() => game.dispose())
