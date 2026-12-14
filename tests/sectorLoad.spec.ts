import { test, expect } from '@playwright/test'
import { fresh, checkpoint, key } from '../src/campaign/CampaignSaveSystem'
test('campaign render samples with debris, physics, combat and JS heap', async ({ page }) => {
  test.setTimeout(360000)
  await page.goto('/')
  for (const [stage, zone] of [
    [1, 1],
    [2, 2],
    [3, 2],
    [4, 2],
    [5, 2],
    [6, 1],
    [7, 2],
    [8, 4],
    [9, 3],
    [10, 3],
  ]) {
    const d = { ...fresh(), cp: checkpoint(stage, zone), open: stage, seen: [stage + '-' + zone] }
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(d)])
    await page.goto('/?map=campaign')
    const stats = await page.evaluate(async () => {
      const g = window.game,
        m = g.enemies!,
        c = g.campaign!
      m.god = true
      const ready = performance.now()
      const frames: number[] = []
      const memory = () => Number((performance as any).memory?.usedJSHeapSize || 0) / 1e6
      let ai = 0,
        physics = 0,
        steps = 0,
        units = 0,
        debris = 0,
        mb = memory()
      const step = g.step.bind(g)
      g.step = () => {
        step()
        steps++
        ai += m.aiMs
        physics += m.physicsMs
        units = Math.max(units, m.units.size)
        debris = Math.max(debris, g.destruction!.debris.fragments.size)
      }
      const start = performance.now()
      let last = start,
        burst = false
      while (last - start < 6000) {
        await new Promise(requestAnimationFrame)
        const t = performance.now()
        if (!burst && t - start > 2100) {
          for (const n of g.stage!.supports.slice(0, 2))
            g.destruction!.hit(n, {
              amount: 9999,
              point: n.center,
              depth: 0,
              id: 'sample' + n.id,
              direction: n.center.clone().normalize(),
            })
          burst = true
        }
        frames.push(t - last)
        last = t
        mb = Math.max(mb, memory())
      }
      const fps = (frames.length * 1000) / (last - start)
      return {
        ready,
        stage: c.s.stage.id,
        fps,
        mean: 1000 / fps,
        p99: frames.sort((a, b) => a - b)[Math.floor(0.99 * frames.length)],
        physics: physics / steps,
        ai: ai / steps,
        units,
        debris,
        mb,
      }
    })
    console.log('sector-sample', JSON.stringify(stats))
    expect(stats.units).toBeGreaterThan(0)
    expect(stats.fps).toBeGreaterThan(0)
  }
})
