import { config } from '../config/GameConfig'

export class GameLoop {
  private last=0
  private accumulator=0
  private id=0
  constructor(private step:()=>void,private draw:(alpha:number,dt:number)=>void) {}

  start() {
    this.stop()
    this.last=performance.now()
    this.id=requestAnimationFrame(this.frame)
  }
  private frame=(now:number)=>{
    this.advance(Math.max(0,Math.min(.15,(now-this.last)/1000)))
    this.last=now
    this.id=requestAnimationFrame(this.frame)
  }
  advance(dt:number) {
    this.accumulator+=dt
    while(this.accumulator>=config.step) {
      this.step()
      this.accumulator-=config.step
    }
    this.draw(this.accumulator/config.step,dt)
  }
  stop(){ cancelAnimationFrame(this.id) }
}
