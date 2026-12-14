export class InputManager {
  readonly keys = new Set<string>()
  private jump = false
  private drag = false
  private moved = false
  private lockUnavailable = false
  private listeners = new AbortController()

  constructor(
    canvas: HTMLCanvasElement,
    action: (code: string) => void,
    look: (x: number, y: number) => void,
    active: () => boolean,
    unlock: () => void,
    combat = false,
  ) {
    const options = { signal: this.listeners.signal }
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.altKey || e.metaKey || e.repeat) return
        if (e.ctrlKey && !/^(Key[WASDQRV]|Digit[1-6]|Space|ControlLeft|ShiftLeft)$/.test(e.code)) return
        if (e.ctrlKey) e.preventDefault()
        const code = e.code
        if (!active() && !['KeyP', 'F2'].includes(code)) return
        if (code === 'Space' || code === 'F2') e.preventDefault()
        unlock()
        this.keys.add(code)
        if (code === 'Space') this.jump = true
        else action(code)
      },
      options,
    )
    window.addEventListener('keyup', (e) => this.keys.delete(e.code), options)
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options)
    canvas.addEventListener(
      'mousedown',
      (e) => {
        if (
          combat &&
          active() &&
          (document.pointerLockElement === canvas || this.lockUnavailable || e.button === 2)
        ) {
          unlock()
          if (e.button === 0) action('Attack')
          if (e.button === 2) action('Pull')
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
        if (combat && active() && (e.button === 0 || e.button === 2))
          action(e.button === 0 ? 'Release' : 'Drop')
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
