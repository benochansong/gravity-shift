import { Renderer } from './Renderer'
import { GameLoop } from './GameLoop'
import { PhysicsWorld } from '../physics/PhysicsWorld'
import { Player } from '../player/Player'
import { PlayerCamera } from '../player/PlayerCamera'
import { PlayerController } from '../player/PlayerController'
import { InputManager } from '../input/InputManager'
import { TestArena } from '../levels/TestArena'
import { ShiftWave } from '../effects/ShiftWave'
import { ShiftSound } from '../audio/ShiftSound'
import { HUD, get } from '../ui/HUD'

export class Game {
  readonly renderer = new Renderer()
  readonly physics = new PhysicsWorld()
  readonly arena = new TestArena(this.renderer.scene,this.physics)
  readonly player = new Player(this.physics)
  readonly view = new PlayerCamera()
  readonly controller = new PlayerController()
  readonly wave = new ShiftWave()
  readonly sound = new ShiftSound()
  readonly hud = new HUD(this.physics.gravity,this.physics.objects.length)
  readonly input:InputManager
  readonly loop = new GameLoop(()=>this.step(),(alpha,dt)=>this.draw(alpha,dt))
  private listeners=new AbortController()
  paused=false
  target=-1

  constructor() {
    this.renderer.scene.add(this.player.model,this.wave)
    this.input=new InputManager(this.renderer.gl.domElement,code=>this.handle(code),
      (x,y)=>this.view.look(x,y),()=>!this.paused,()=>this.sound.unlock())
    const options={signal:this.listeners.signal}
    const resize=()=>this.renderer.resize(this.view.camera)
    window.addEventListener('resize',()=>{
      resize()
      if(this.paused) this.draw(1,0)
    },options)
    resize()
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden) this.pause(true)
    },options)
    const toggle=(id:string,change:(v:boolean)=>void)=>{
      const input=get(id) as HTMLInputElement
      input.addEventListener('change',()=>change(input.checked),options)
      change(input.checked)
    }
    toggle('smooth',v=>this.view.smooth=v)
    toggle('shake',v=>this.view.shake=v)
    toggle('sound',v=>this.sound.enabled=v)
    toggle('stats',v=>get('debug').hidden=!v)
    get('pause').addEventListener('click',()=>this.pause(true),options)
    get('settings').addEventListener('click',()=>this.pause(true,true),options)
    get('resume').addEventListener('click',()=>this.pause(false),options)
    get('reset').addEventListener('click',()=>{this.reset();this.pause(false)},options)
    this.hud.dialog.addEventListener('cancel',e=>{e.preventDefault();this.pause(false)},options)
    this.draw(1,0)
    this.loop.start()
  }

  private handle(code:string) {
    if (/^(Digit|Numpad)[1-6]$/.test(code)) this.shift(Number(code.at(-1))-1)
    if (code==='KeyQ') this.shift(this.target)
    if (code==='KeyR') this.reset()
    if (code==='KeyP') this.pause(!this.paused)
    if (code==='F2') get('stats').click()
  }

  pause(value:boolean,settings=false) {
    if (this.paused===value) return
    this.paused=value
    this.input.clear()
    if (value) {
      this.loop.stop()
      if (document.pointerLockElement) document.exitPointerLock()
      this.hud.dialog.querySelector('h2')!.textContent=settings?'설정':'일시 정지'
      this.hud.dialog.showModal()
    } else {
      this.hud.dialog.close()
      this.sound.unlock()
      this.loop.start()
    }
  }

  shift(index:number) {
    const {gravity}=this.physics
    const old=gravity.up.clone()
    if (!gravity.set(index)) return
    this.player.align()
    this.view.turn(old,gravity.up)
    this.hud.direction()
    this.wave.start(this.player.model,gravity.up)
    this.sound.play()
  }

  reset() {
    this.input.clear()
    this.physics.gravity.set(0)
    this.player.reset()
    this.physics.objects.forEach(o=>o.reset())
    this.view.reset()
    this.wave.visible=false
    this.hud.direction()
    this.draw(1,0)
  }

  step() {
    const {physics,player}=this
    this.controller.move(player,physics.gravity.up,this.view.heading,this.input.keys,this.input.consumeJump())
    physics.step()
    if (player.recover()) return
    player.grounded=physics.collisions.grounded(player.body,physics.gravity.up,physics.world.contacts)
  }

  draw(alpha:number,dt:number) {
    this.player.sync(alpha)
    this.player.pose(this.view.heading,dt)
    for(const object of this.physics.objects) object.sync(alpha)
    this.arena.update(dt)
    this.wave.update(dt)
    this.target=this.view.update(this.player.model,this.physics.collisions,dt)
    this.hud.update(this.target,this.player,dt)
    this.renderer.gl.render(this.renderer.scene,this.view.camera)
  }

  dispose() {
    this.loop.stop()
    this.listeners.abort()
    this.input.dispose()
    this.sound.dispose()
    this.renderer.dispose()
    for (const b of [...this.physics.world.bodies]) this.physics.world.removeBody(b)
  }
}
