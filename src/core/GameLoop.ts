import { config } from '../config/GameConfig'

export class GameLoop {
  private last = 0
  maxFPS = 0
  timeScale = 1
  private accumulator = 0
  private id = 0
  constructor(
    private step: () => void,
    private draw: (alpha: number, dt: number) => void,
  ) {}

  start() {
    this.stop()
    this.last = performance.now()
    this.id = requestAnimationFrame(this.frame)
  }
  private frame = (now: number) => {
    if (this.maxFPS && now - this.last < 1000 / this.maxFPS - 0.5) {
      this.id = requestAnimationFrame(this.frame)
      return
    }
    this.advance(Math.max(0, Math.min(0.15, (now - this.last) / 1000)))
    this.last = now
    this.id = requestAnimationFrame(this.frame)
  }
  advance(dt: number) {
    dt *= this.timeScale
    this.accumulator += dt
    while (this.accumulator >= config.step) {
      this.step()
      this.accumulator -= config.step
    }
    this.draw(this.accumulator / config.step, dt)
  }
  stop() {
    cancelAnimationFrame(this.id)
  }
}
