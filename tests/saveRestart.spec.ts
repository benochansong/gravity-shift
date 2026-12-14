import { test, expect, chromium } from '@playwright/test'
import { fresh, key, checkpoint } from '../src/campaign/CampaignSaveSystem'
test('persistent browser profile resumes after Chrome shutdown, failed writes are visible', async ({}, info) => {
  const dir = info.outputPath('chrome')
  const launch = () =>
    chromium.launchPersistentContext(dir, {
      channel: process.env.CHROME_CHANNEL || 'chrome',
      baseURL: info.project.use.baseURL,
      args: ['--enable-unsafe-swiftshader'],
    })
  const first = await launch()
  try {
    const p = await first.newPage()
    await p.goto('/')
    const d = fresh()
    d.open = 3
    d.cp = checkpoint(3, 3)
    d.logs = [0, 3]
    d.gp = d.growth.earned = 1540
    d.difficulty = 'HARD'
    await p.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
    await p.goto('/?map=campaign')
    await p.keyboard.press('Enter')
    await p.waitForFunction(() => window.game?.campaign?.time! > 0)
  } finally {
    await first.close()
  }
  const second = await launch()
  try {
    const p = await second.newPage()
    await p.goto('/')
    await p.locator('[data-cmd="1"]').click()
    await p.waitForFunction(() => window.game?.campaign?.time! > 0)
    expect(
      await p.evaluate(() => {
        const g = window.game,
          d = g.stage!.data
        return [g.stage!.zone.name, d.logs, d.gp, g.enemies!.level.name]
      }),
    ).toEqual(['UNDERGROUND REACTOR', [0, 3], 1540, 'HARD'])
    await p.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new Error('quota')
      }
      document.getElementById('sound')!.click()
    })
    await expect(p.locator('#save-warning')).toContainText('저장 실패')
  } finally {
    await second.close()
  }
})
