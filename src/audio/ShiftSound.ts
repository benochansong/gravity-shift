export class ShiftSound {
  enabled = true
  private context?:AudioContext
  unlock() {
    if (!this.enabled || !window.AudioContext) return
    this.context ??= new AudioContext()
    if (this.context.state==='suspended') void this.context.resume()
  }
  tone(from:number,to:number,volume=.06,duration=.18,type:OscillatorType='sine'){
    const ctx=this.context
    if(!ctx||!this.enabled)return
    const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime
    osc.type=type
    osc.frequency.setValueAtTime(from,t)
    osc.frequency.exponentialRampToValueAtTime(to,t+duration)
    gain.gain.setValueAtTime(.0001,t)
    gain.gain.exponentialRampToValueAtTime(volume,t+.012)
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(t+duration+.01)
  }
  play() {
    const ctx = this.context
    if (!ctx || !this.enabled) return
    const start = ctx.currentTime
    for (const [from,to,volume] of [[195,44,.16],[460,890,.032]]) {
      const osc = ctx.createOscillator(), gain=ctx.createGain()
      osc.frequency.setValueAtTime(from,start)
      osc.frequency.exponentialRampToValueAtTime(to,start+.32)
      gain.gain.setValueAtTime(0,start)
      gain.gain.linearRampToValueAtTime(volume,start+.022)
      gain.gain.exponentialRampToValueAtTime(.0001,start+.39)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start)
      osc.stop(start+.41)
    }
  }
  dispose() { void this.context?.close() }
}
