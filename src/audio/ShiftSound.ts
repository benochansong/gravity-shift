export class ShiftSound {
  enabled = true
  private context?: AudioContext
  private voices = new Set<OscillatorNode>()
  get active() {
    return this.voices.size
  }
  silence() {
    for (const voice of this.voices) {
      voice.disconnect()
      voice.stop()
    }
    this.voices.clear()
  }
  unlock() {
    if (!this.enabled || !window.AudioContext) return
    this.context ??= new AudioContext()
    if (this.context.state === 'suspended') void this.context.resume()
  }
  tone(
    from: number,
    to: number,
    volume = 0.06,
    duration = 0.18,
    type: OscillatorType = 'sine',
    pan = 0,
    priority = false,
  ) {
    const ctx = this.context
    if (!ctx || !this.enabled || this.active >= (priority ? 16 : 12)) return
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime
    this.voices.add(osc)
    osc.onended = () => {
      osc.disconnect()
      this.voices.delete(osc)
    }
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
    this.tone(195, 44, 0.16, 0.4)
    this.tone(460, 890, 0.032, 0.4)
  }
  dispose() {
    this.silence()
    void this.context?.close()
  }
}
