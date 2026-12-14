import { test, expect } from '@playwright/test'
import type { Game } from '../src/core/Game'
declare global {
  interface Window {
    game: Game
  }
}

test('solve all five laboratory puzzles with actual key events, then reset', async ({ page }) => {
  for (let i = 1; i <= 5; i++) {
    await page.goto('/?map=field&zone=E&puzzle=' + i)
    const result = await page.evaluate((i) => {
      const g = window.game
      g.loop.stop()
      g.reset()
      const { player: p, fieldLab: l } = g
      const tick = (n: number) => {
        for (let i = 0; i < n; i++) {
          g.step()
          if (i % 8 === 0) {
            p.sync(1)
            g.view.update(p.model, g.physics.collisions, 0.066)
          }
        }
      }
      const press = (code: string, n = 0, altKey = false) => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code, altKey }))
        tick(n)
        window.dispatchEvent(new KeyboardEvent('keyup', { code }))
      }
      tick(60)
      if (i === 1 || i === 4) {
        press('Digit4', 0, true)
        press('KeyE')
        tick(104)
        if (i === 4) {
          press('Digit5', 0, true)
          press('KeyE')
          tick(200)
        }
      }
      if (i === 2) {
        press('Digit2', 0, true)
        press('KeyE')
        tick(130)
        press('KeyW', 63)
        press('KeyS', 63)
        tick(1200)
      }
      if (i === 3) {
        press('KeyZ')
        press('Space', 51)
        press('ControlLeft', 51)
        press('KeyW', 125)
      }
      if (i === 5) {
        g.view.look(0, 90)
        tick(120)
        press('KeyE', 240)
        tick(45)
      }
      const passed = l!.passed
      press('KeyR')
      return { passed, reset: !l!.passed && !l!.corner && !g.fields!.fields.length }
    }, i)
    expect(result, 'puzzle ' + i).toEqual({ passed: true, reset: true })
  }
})
