import { config } from '../config/GameConfig'

// Keep physics at 120 Hz. Bound catch-up work after a GPU stall, a suspended tab,
// or a dense pile-up. Never combine fixed steps into a larger collision interval.
export class GameLoop {
  private last = 0
  maxFPS = 0
  timeScale = 1
  private accumulator = 0
  private id: number | null = null
  private running = false
  droppedSeconds = 0
  constructor(
    private step: () => void,
    private draw: (alpha: number, dt: number) => void,
  ) {}

  start() {
    this.stop()
    this.last = performance.now()
    this.running = true
    this.id = requestAnimationFrame(this.frame)
  }
  private frame = (now: number) => {
    this.id = null
    if (!this.running) return
    const elapsed = now - this.last
    if (!this.maxFPS || elapsed >= 1000 / this.maxFPS - 0.5) {
      this.last = now
      this.advance(Math.max(0, elapsed / 1000))
    }
    // A step can pause the game or schedule a fresh loop.
    if (this.running && this.id === null) this.id = requestAnimationFrame(this.frame)
  }
  advance(dt: number) {
    const requested = dt * this.timeScale
    // At the 30 fps cap, 33–50 ms alternation is normal on variable-refresh displays.
    const budget = Math.min(requested, config.step * (this.maxFPS === 30 ? 6 : 4))
    this.droppedSeconds += requested - budget
    this.accumulator += budget
    const active = this.running
    while (this.accumulator >= config.step) {
      this.accumulator -= config.step
      this.step()
      if (active && !this.running) return
    }
    this.draw(this.accumulator / config.step, budget)
  }
  stop() {
    this.running = false
    if (this.id !== null) cancelAnimationFrame(this.id)
    this.id = null
  }
}
