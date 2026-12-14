import { logical, settings, shared, binds } from './Bindings'
export class InputManager {
  readonly keys = new Set<string>()
  private jump = false
  private drag = false
  private moved = false
  private lockUnavailable = false
  modifier = 'KeyB'
  private listeners = new AbortController()

  constructor(
    canvas: HTMLCanvasElement,
    action: (code: string) => void,
    look: (x: number, y: number) => void,
    active: () => boolean,
    unlock: () => void,
    combat = false,
    state = () => ({ held: false, shield: false }),
  ) {
    const options = { signal: this.listeners.signal }
    const up = (a: string) => {
      if (!this.keys.delete(a) || !active()) return
      if (a === 'Attack' || a === 'Wave') action(a === 'Wave' ? 'ReleaseWave' : 'Release')
      else if (a === 'Pull') action('Drop')
      else if (['KeyE', 'KeyZ', 'KeyC', 'Crush', 'Volley'].includes(a)) action('End' + (shared[a] || a))
    }
    const toggled = (a: string) =>
      settings.toggle && ['Attack', 'Pull', 'KeyE', 'KeyZ', 'Wave', 'Crush', 'Volley', 'KeyC'].includes(a)
    const down = (a: string) => {
      if (!a || (!active() && !['KeyP', 'F2'].includes(a))) return
      if (this.keys.has(a) && toggled(a)) return up(a)
      const { held, shield } = state()
      if ((a === 'Throw' && !held) || (a === 'Wave' && held) || (a === 'Volley' && !shield)) return
      if (a === 'Attack' && held && binds.Throw) return
      if (a === 'KeyC' && shield && binds.Volley) return
      if (shared[a] && this.keys.has(shared[a])) return
      if (Object.keys(shared).some((k) => shared[k] === a && this.keys.has(k))) return
      unlock()
      this.keys.add(a)
      if (a === 'Space') this.jump = true
      else action(shared[a] || a)
      if ((a === 'Attack' && held) || a === 'Throw' || (settings.toggle && a === 'KeyC' && !shield))
        this.keys.delete(a)
    }
    const release = (a: string) => {
      if (!toggled(a)) up(a)
    }
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.defaultPrevented || e.metaKey || e.repeat || e.isComposing) return
        const code = logical(e.code)
        if (
          active() &&
          (e.altKey || this.keys.has(binds.KeyB ? 'KeyB' : this.modifier)) &&
          /^(Digit|Numpad)[1-6]$/.test(code)
        ) {
          e.preventDefault()
          action('Local' + code.at(-1))
          return
        }
        if (!active() && e.ctrlKey) return
        if (e.altKey || (e.ctrlKey && !this.keys.has('ControlLeft') && e.code !== 'ControlLeft')) return
        if (!active() && code !== 'KeyP' && code !== 'F2') return
        if (
          e.ctrlKey ||
          code === 'Space' ||
          code === 'F2' ||
          code === 'Escape' ||
          code.startsWith('Arrow') ||
          (code === 'Tab' && document.getElementById('master-panel'))
        )
          e.preventDefault()
        down(code)
      },
      options,
    )
    window.addEventListener('keyup', (e) => release(logical(e.code)), options)
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!active()) return
        e.preventDefault()
        action(e.deltaY < 0 ? 'Farther' : 'Nearer')
      },
      { ...options, passive: false },
    )
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options)
    canvas.addEventListener(
      'mousedown',
      (e) => {
        if (
          (combat || binds[logical('Mouse' + e.button)]) &&
          active() &&
          (document.pointerLockElement === canvas || this.lockUnavailable || e.button !== 0)
        ) {
          unlock()
          e.preventDefault()
          down(logical('Mouse' + e.button))
          return
        }
        if (e.button !== 0 || !active()) return
        unlock()
        this.drag = true
        this.moved = false
      },
      options,
    )
    window.addEventListener(
      'mouseup',
      (e) => {
        this.drag = false
        release(logical('Mouse' + e.button))
      },
      options,
    )
    canvas.addEventListener(
      'click',
      () => {
        if (!this.moved && active() && !document.pointerLockElement) this.lock(canvas)
      },
      options,
    )
    window.addEventListener(
      'mousemove',
      (e) => {
        if (!active() || !(document.pointerLockElement === canvas || this.drag || this.lockUnavailable))
          return
        this.moved = true
        look(e.movementX, e.movementY)
      },
      options,
    )
    window.addEventListener(
      'blur',
      () => {
        this.clear()
        action('Cancel')
        if (active()) action('Blur')
      },
      options,
    )
    document.addEventListener(
      'pointerlockchange',
      () => {
        document.getElementById('capture')!.hidden = !!document.pointerLockElement
        if (!document.pointerLockElement) {
          this.clear()
          if (active()) action('Escape')
        }
      },
      options,
    )
  }

  async lock(canvas: HTMLCanvasElement) {
    try {
      await canvas.requestPointerLock()
    } catch {
      this.lockUnavailable = true
      document.getElementById('capture')!.hidden = true
    }
  }
  consumeJump() {
    const value = this.jump
    this.jump = false
    return value
  }
  clear() {
    this.drag = false
    this.jump = false
    this.keys.clear()
  }
  dispose() {
    this.listeners.abort()
  }
}
