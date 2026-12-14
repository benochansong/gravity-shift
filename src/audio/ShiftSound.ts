export class ShiftSound {
  enabled = true
  private context?: AudioContext
  unlock() {
    if (!this.enabled || !window.AudioContext) return
    this.context ??= new AudioContext()
    if (this.context.state === 'suspended') void this.context.resume()
  }
  tone(from: number, to: number, volume = 0.06, duration = 0.18, type: OscillatorType = 'sine', pan = 0) {
    const ctx = this.context
    if (!ctx || !this.enabled) return
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + duration)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    if (pan) {
      const panner = ctx.createStereoPanner()
      panner.pan.value = Math.max(-1, Math.min(1, pan))
      osc.connect(gain).connect(panner).connect(ctx.destination)
    } else osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(t + duration + 0.01)
  }
  play() {
    const ctx = this.context
    if (!ctx || !this.enabled) return
    const start = ctx.currentTime
    for (const [from, to, volume] of [
      [195, 44, 0.16],
      [460, 890, 0.032],
    ]) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain()
      osc.frequency.setValueAtTime(from, start)
      osc.frequency.exponentialRampToValueAtTime(to, start + 0.32)
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(volume, start + 0.022)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.39)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.41)
    }
  }
  dispose() {
    void this.context?.close()
  }
}
