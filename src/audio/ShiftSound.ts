import { Vector3 } from 'three'
import type { Game } from '../core/Game'
import { prefs, channels, type Channel } from '../presentation/Settings'
export const tracks = [
  'ORBITAL DAWN',
  'THE EXPERIMENT',
  'NEON RAIN',
  'FOUNDRY',
  'SKY GARDEN',
  'EARTHLIGHT',
  'RUNAWAY',
  'AFTER THE FALL',
  'FORTRESS',
  'REFRACTION',
  'CHAINS',
  'STEEL AWAKENING',
  'SKY PREDATOR',
  'THE LAW OF FORCE',
  'BEYOND THE VOID',
  'THE END OF REALITY',
  'A WORLD WITHOUT CHAINS',
]
const scores: [number, number, number[], number[]][] = [
  [50, 84, [0, -4, -7, -2], [12, 19, 26, 22, 19, 14]],
  [48, 68, [0, -1, 0, 5], [12, 19, 13, 24]],
  [41, 106, [0, 0, -5, -2], [19, 15, 14, 12, 24]],
  [38, 123, [0, 1, 0, -2], [12, 13, 19, 18]],
  [55, 91, [0, 7, 4, 5], [24, 19, 28, 26, 31, 23]],
  [52, 62, [0, -5, 2, -3], [12, 26, 21, 28]],
  [40, 144, [0, 1, 6, 3], [12, 18, 24, 13, 19]],
  [45, 138, [0, -4, -2, 3], [19, 22, 24, 27, 26, 15]],
  [37, 100, [0, 0, 3, -2], [12, 15, 12, 18]],
  [49, 74, [0, 6, 3, 1], [19, 25, 30, 18, 13]],
  [43, 112, [0, 3, -2, -5], [24, 19, 22, 31, 29, 27]],
  [36, 108, [0, 0, 1, -2], [12, 12, 19, 13]],
  [53, 152, [0, -2, 3, 5], [24, 31, 29, 26, 34, 36]],
  [35, 98, [0, 7, 6, 3], [19, 12, 24, 18, 27]],
  [45, 118, [0, 6, -1, 5], [12, 18, 25, 31, 30, 15, 24]],
  [38, 142, [0, 3, 7, 5], [24, 27, 31, 34, 36, 26, 29, 31]],
  [50, 77, [0, 5, 9, 7], [24, 28, 31, 35, 33, 31, 26, 24]],
]
export const sounds: Record<string, [number, number, number]> = {
  shift: [184, 39, 0.42],
  dash: [720, 53, 0.32],
  push: [368, 42, 0.18],
  pull: [58, 221, 0.59],
  throw: [930, 70, 0.26],
  wave: [136, 27, 0.68],
  zero: [247, 494, 1.2],
  local: [177, 132, 0.51],
  crush: [111, 28, 0.49],
  hole: [98, 32, 1.45],
  burst: [182, 27, 1],
  shield: [532, 804, 0.33],
  volley: [1240, 130, 0.51],
  collapse: [55, 247, 2],
  reinforced: [705, 93, 0.46],
  alloy: [1287, 413, 0.53],
  hurt: [221, 54, 0.23],
  steel: [843, 142, 0.32],
  lightMetal: [1114, 438, 0.21],
  glass: [2772, 791, 0.29],
  concrete: [164, 43, 0.47],
  energy: [1420, 117, 0.42],
  wood: [241, 71, 0.17],
  stone: [194, 32, 0.38],
  plastic: [383, 112, 0.12],
  block: [523, 1046, 0.22],
  dodge: [440, 987, 0.31],
}
export class ShiftSound {
  private context?: AudioContext
  private voices = new Set<AudioScheduledSourceNode>()
  private bus = {} as Record<Channel, GainNode>
  private master?: GainNode
  private noise?: AudioBuffer
  private on = true
  private next = 0
  private bar = 0
  private air = 0
  private lastTrack = -1
  private force = -1
  private listener = new Vector3()
  private right = new Vector3(1, 0, 0)
  private delta = new Vector3()
  private lastImpact = -1
  state = 'OFF'
  track = 0
  pan = 0
  get active() {
    return this.voices.size
  }
  get enabled() {
    return this.on
  }
  set enabled(value: boolean) {
    this.on = value
    this.mix()
    if (!value) this.silence()
  }
  mix() {
    const ctx = this.context
    if (!ctx || !this.master) return
    this.master.gain.setTargetAtTime(this.on ? prefs.master / 100 : 0, ctx.currentTime, 0.03)
    for (const k of channels) this.bus[k].gain.setTargetAtTime(prefs[k] / 100, ctx.currentTime, 0.06)
  }
  silence() {
    for (const voice of this.voices) {
      voice.disconnect()
      try {
        voice.stop()
      } catch {}
    }
    this.voices.clear()
    this.next = this.air = 0
  }
  unlock() {
    if (!this.on || !window.AudioContext) return
    try {
      if (!this.context) {
        const c = (this.context = new AudioContext())
        const comp = c.createDynamicsCompressor()
        this.master = c.createGain()
        this.master.connect(comp).connect(c.destination)
        for (const k of channels) {
          this.bus[k] = c.createGain()
          this.bus[k].connect(this.master)
        }
        this.mix()
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
        const samples = this.noise.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch {
      this.on = false
    }
  }
  private route(
    src: AudioScheduledSourceNode,
    seconds: number,
    vol: number,
    pan: number,
    bus: Channel,
    filter?: BiquadFilterNode,
  ) {
    const c = this.context!,
      t = c.currentTime,
      gain = c.createGain()
    this.voices.add(src)
    const panner = c.createStereoPanner()
    panner.pan.value = Math.max(-1, Math.min(1, pan))
    gain.gain.setValueAtTime(0.00001, t)
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.00001, vol),
      t +
        Math.min(seconds * 0.38, bus === 'ambient' ? 0.26 : bus === 'music' && seconds > 0.8 ? 0.15 : 0.012),
    )
    gain.gain.exponentialRampToValueAtTime(0.00001, t + seconds)
    if (filter) src.connect(filter).connect(gain)
    else src.connect(gain)
    gain.connect(panner).connect(this.bus[bus])
    src.onended = () => {
      this.voices.delete(src)
      src.disconnect()
      filter?.disconnect()
      gain.disconnect()
      panner.disconnect()
    }
    src.start()
    src.stop(t + seconds + 0.01)
  }
  tone(
    from: number,
    to: number,
    volume = 0.06,
    duration = 0.18,
    type: OscillatorType = 'sine',
    pan = 0,
    priority = false,
    bus: Channel = 'fx',
  ) {
    const ctx = this.context
    if (!ctx || !this.on || !prefs[bus] || this.active >= (priority ? 16 : 12)) return
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(1, from), ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), ctx.currentTime + duration)
    this.route(osc, duration, volume, prefs.spatial ? pan : 0, bus)
  }
  private hiss(hz: number, length: number, volume: number, bus: Channel, pan = 0) {
    const c = this.context
    if (!c || !this.noise || !this.on || !prefs[bus] || this.active >= 12) return
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter()
    source.buffer = this.noise
    source.loop = true
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = 0.9
    this.route(source, length, volume, prefs.spatial ? pan : 0, bus, filter)
  }
  position(p: Vector3) {
    this.delta.copy(p).sub(this.listener)
    const d = this.delta.length()
    this.pan = prefs.spatial ? this.delta.normalize().dot(this.right) : 0
    return prefs.spatial ? Math.max(0, 1 - d / Math.max(1, prefs.range)) ** 2 : 1
  }
  cue(name: string, p?: Vector3, intensity = 1) {
    const cue = sounds[name]
    if (!cue || !this.context) return
    const [a, b, len] = cue
    const vol = (p ? this.position(p) : 1) * Math.min(1.5, intensity),
      pan = p ? this.pan : 0
    if (vol < 0.01) return
    this.tone(a, b, 0.115 * vol, len, 'triangle', pan, true)
    if (['push', 'throw', 'dash', 'burst', 'wave', 'volley', 'collapse'].includes(name))
      this.hiss(a * 3, len * 0.7, 0.13 * vol, 'fx', pan)
    else this.tone(a * 2, b * 2, 0.031 * vol, len * 0.83, 'sine', -pan * 0.46)
  }
  impact(name: string, p: Vector3, scale: number) {
    if (!this.context || this.lastImpact > this.context.currentTime) return
    this.lastImpact = this.context.currentTime + 0.065
    this.cue(sounds[name] ? name : 'steel', p, scale)
    this.hiss(name === 'glass' ? 5800 : 340, 0.19, 0.13 * scale * this.position(p), 'fx', this.pan)
  }
  radio() {
    this.hiss(1950, 0.26, 0.091, 'radio')
    this.tone(1008, 740, 0.065, 0.16, 'sine', 0, true, 'radio')
  }
  click() {
    this.tone(724, 1370, 0.065, 0.14, 'sine', 0, true, 'ui')
  }
  play() {
    this.cue('shift')
    this.tone(460, 890, 0.032, 0.4)
  }
  select(i: number) {
    this.force = i
    this.next = this.air = 0
  }
  update(g?: Game) {
    if (g) {
      const camera = g.view.camera
      this.listener.copy(camera.position)
      this.right.set(1, 0, 0).applyQuaternion(camera.quaternion)
    }
    const ctx = this.context
    if (!ctx || !this.on || ctx.state !== 'running') return
    const boss = g?.boss,
      stage = g?.stage?.stage.id ?? (g ? 2 : 0),
      ending = !!g?.campaign?.ending
    this.state = ending
      ? 'ENDING'
      : !g
        ? 'MENU'
        : boss?.run || g.campaign?.panel.textContent
          ? 'VICTORY'
          : boss
            ? 'BOSS'
            : g.stage?.zone.timer
              ? 'ESCAPE'
              : g.battle?.engaged
                ? 'COMBAT'
                : 'EXPLORE'
    const fight = ['BOSS', 'ESCAPE', 'COMBAT'].includes(this.state)
    const track =
      this.force >= 0
        ? this.force
        : ending || this.state === 'VICTORY'
          ? 16
          : boss
            ? 11 + [3, 4, 6, 9, 10].indexOf(stage)
            : stage
    if (this.lastTrack !== track) {
      this.next = this.air = this.bar = 0
      this.lastTrack = track
    }
    this.track = track
    const now = ctx.currentTime
    if (now >= this.air) {
      const hz = [190, 260, 780, 104, 1450, 310, 84, 850, 166, 490, 205][
        this.force >= 1 && this.force <= 10 ? this.force : stage
      ]
      this.hiss(hz, 4.8, 0.115, 'ambient', -0.32)
      this.tone(hz * 0.32, hz * 0.31, 0.036, 4.4, 'sine', 0.3, false, 'ambient')
      this.air = now + 2.9
    }
    if (now < this.next) return
    const [key, bpm, roots, sequence] = scores[track],
      k = this.bar++,
      rate = 30 / (bpm + (boss?.index ?? 0) * 5 + (fight ? 8 : 0))
    this.next = now + rate
    const root = 440 * 2 ** ((key + roots[(k >> 3) % 4] - 69) / 12)
    const note = (
      interval: number,
      duration: number,
      vol: number,
      type: OscillatorType = 'sine',
      pan = 0,
    ) => {
      const hz = root * 2 ** (interval / 12)
      this.tone(hz, hz * 1.002, vol, duration, type, pan, false, 'music')
    }
    if (k % 8 === 0) {
      note(0, rate * 11, 0.155)
      note(19, rate * 10, 0.063, 'triangle', -0.33)
      note(track === 16 ? 16 : 15, rate * 9, 0.051, 'sine', 0.24)
    }
    if (k % 2 === 0 || fight)
      note(
        sequence[k % sequence.length],
        rate * (fight ? 1.65 : 4),
        0.073,
        track === 3 || track === 11 ? 'triangle' : 'sine',
        0.4 * Math.sin(k),
      )
    if (fight || this.force > 0) {
      if (k % 2 === 0) this.tone(113, 34, 0.245, 0.29, 'sine', 0, false, 'music')
      if (k % 4 === 2) this.hiss(1220, 0.2, 0.115, 'music')
      if (k % 2) this.hiss(7420, 0.072, 0.046, 'music', 0.38)
      if ((boss?.index ?? 0) > 1 && k % 2) note(-5, rate, 0.09, 'triangle')
    }
  }
  dispose() {
    this.silence()
    void this.context?.close().catch(() => {})
  }
}
