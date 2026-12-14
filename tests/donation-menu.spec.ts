import { expect, test } from '@playwright/test'
import { fresh, key } from '../src/campaign/CampaignSaveSystem'

const donation = 'https://benochansong.itch.io/gravity-shift/donate'

test('optional support opens separately and preserves campaign and menu controls', async ({ page, context }) => {
  const save = JSON.stringify(fresh())
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [key, save])
  await context.route(donation, (route) => route.fulfill({ body: 'Support' }))
  await page.goto('/')
  const link = page.getByRole('link', { name: 'itch.io 후원하기' })
  await expect(link).toBeInViewport()
  await expect(link).toHaveAttribute('href', donation)
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('[data-cmd="0"]')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(link).toBeFocused()
  const opened = context.waitForEvent('page')
  await page.keyboard.press('Enter')
  const tab = await opened
  await expect(tab).toHaveURL(donation)
  expect(await tab.evaluate(() => window.opener === null)).toBe(true)
  await tab.close()
  await expect(page).toHaveURL('/')
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe(save)
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('[data-cmd="0"]')).toBeFocused()
  await page.locator('[data-cmd="2"]').click()
  await expect(link).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(link).toBeVisible()
})

test('English support link fits narrow screens and stays available across tabs', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    localStorage.setItem('gravity-shift.controls.v1', JSON.stringify({ settings: { language: 1 } }))
  })
  await page.goto('/')
  const link = page.getByRole('link', { name: 'Support on itch.io' })
  await expect(page.locator('[data-tab]')).toHaveCount(4)
  for (const tab of await page.locator('[data-tab]').all()) {
    await tab.click()
    await expect(link).toHaveAttribute('href', donation)
    await link.scrollIntoViewIfNeeded()
    await expect(link).toBeInViewport({ ratio: 0.99 })
    await link.click({ trial: true })
  }
})
