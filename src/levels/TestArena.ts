import * as T from 'three'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import { batch, box, cyan, dark, glow, ice, mesh, steel, trim, violet } from '../utils/mesh'
import { addCargo } from './Cargo'
import { signage, spill, tiles } from './Materials'

export class TestArena {
  private structure = new T.Group()
  private rotor = new T.Group()
  private core: T.Mesh
  private purple = spill(0x7024ff)
  private blue = spill(0x007fe5)

  constructor(private scene:T.Scene, private physics:PhysicsWorld) {
    const floor = tiles(40,40,true)
    const wall = tiles(40,24)
    const fixed = (x:number,y:number,z:number,w:number,h:number,d:number) =>
      physics.fixed(new T.Vector3(x,y,z),new T.Vector3(w,h,d))
    for(const y of [0,24]) {
      fixed(0,y===0 ? -.5 : 24.5,0,40,1,40)
      const plane = mesh(scene,new T.PlaneGeometry(40,40),floor,0,y,0)
      plane.receiveShadow = true
      plane.rotation.x = y===0 ? -Math.PI/2 : Math.PI/2
    }
    for(let i=0;i<4;i++) {
      const side = new T.Group()
      this.structure.add(side)
      side.rotation.y = i*Math.PI/2
      const sign = i<2 ? -1 : 1
      if (i%2===0) fixed(0,12,20.5*sign,40,24,1)
      else fixed(20.5*sign,12,0,1,24,40)
      mesh(side,new T.PlaneGeometry(40,24),wall,0,12,-20)
      for (const h of [.35,9,17,23.6]) {
        box(side,dark,0,h,-19.94,40,.54,.12)
        box(side,steel,0,h+.2,-19.88,40,.08,.08)
        box(side,cyan,0,h-.15,-19.86,39.7,.044,.05)
      }
      for (const x of [-18,-12,-6,0,6,12,18]) {
        box(side,dark,x,12,-19.94,.91,24,.12)
        box(side,steel,x,12,-19.87,.59,24,.06)
        for(const h of [4.6,13,20]) {
          box(side,dark,x,h,-19.82,.39,6,.07)
          box(side,cyan,x,h,-19.78,.122,5.5,.03)
          box(side,ice,x,h,-19.75,.052,5.45,.02)
          for (const s of [-1,1]) box(side,trim,x,h+2.95*s,-19.77,.48,.16,.09)
        }
      }
      for (const x of [-15,-9,-3,3,9,15]) {
        for (const y of [1.3,8.2,15.7,22.6]) {
          box(side,dark,x,y,-19.91,4.4,.52,.13)
          box(side,ice,x,y,-19.83,3.6,.117,.05)
          for (const s of [-1,1]) box(side,cyan,x+s*2,y,-19.83,.21,.14,.05)
        }
      }
      for (const x of [-9,9]) {
        mesh(side,new T.PlaneGeometry(5.5,3.67),signage('0'+(i+1)),x,5.32,-19.91)
      }
      for(const x of [-15,15]) {
        for(let j=0;j<9;j++) box(side,steel,x,3+j*.39,-19.92,3.6,.23,.13)
      }
    }

    // Recessed runway strips and segmented ceiling lights.
    for (const s of [-1,1]) {
      for (const x of [3.03*s,10.4*s,18.9*s]) {
        box(this.structure,dark,x,.004,0,.36,.008,39.8)
        for(let z=-18;z<=18;z+=4) {
          box(this.structure,cyan,x,.013,z,.078,.008,3.74)
          box(this.structure,ice,x,.019,z,.023,.003,3.72)
          box(this.structure,trim,x+.24*s,.012,z,.023,.01,3.64)
          for(let i=0;i<3;i++) box(this.structure,trim,x-.32*s,.01,z+i*.12,.14,.012,.054).rotation.y=s*.43
        }
        for (const y of [0,1]) {
          mesh(scene,new T.PlaneGeometry(1.8,24),this.blue,x,.022,y ? 10 : -10).rotation.x=-Math.PI/2
        }
      }
      for (let z=-16;z<=16;z+=8) {
        box(this.structure,ice,6*s,23.96,z,2,.06,5)
        box(this.structure,cyan,13*s,23.96,z,.31,.06,7.2)
      }
      for (const z of [-8,5]) this.pillar(12.8*s,z)
      this.platform(16.3*s,-1.5,6.2,3.42,8)
      this.platform(14.5*s,-13.7,5,1.9,5)
      this.platform(11*s,18,6,2.4,3.8)
      for (let i=0;i<18;i++) {
        const h = (i+1)*.19
        const z = 9.5-(i+.5)*(7/18)
        fixed(16.35*s,h/2,z,4,h,7/18)
        box(this.structure,steel,16.35*s,h/2,z,4,h,7/18)
        box(this.structure,i%3===0 ? cyan : trim,16.35*s,h-.042,z+.196,3.96,.032,.022)
      }
      const lamp = new T.PointLight(0x27cfff,100,11)
      lamp.position.set(10*s,5,1)
      scene.add(lamp)
    }
    this.platform(0,-18,9.5,.94,3.9)
    this.core = this.reactor()
    scene.add(batch(this.structure))
    addCargo(scene,physics)
  }

  private pillar(x:number,z:number) {
    this.physics.fixed(new T.Vector3(x,12,z),new T.Vector3(2.4,24,2.4))
    const g=this.structure
    box(g,dark,x,12,z,2.35,24,2.35,.18)
    for (const k of [-1,1]) {
      for(const y of [3.8,12,20.2]) {
        box(g,steel,x,y,z+k*1.12,1.64,6.9,.15)
        box(g,steel,x+k*1.12,y,z,.15,6.9,1.64)
        for(const s of [-1,1]) {
          box(g,cyan,x+.85*s,y,z+k*1.19,.082,6.32,.052)
          box(g,cyan,x+k*1.19,y,z+.85*s,.052,6.32,.082)
        }
      }
    }
    for (const h of [.55,7.84,16.16,23.45]) {
      box(g,steel,x,h,z,2.43,1.06,2.43,.08)
      box(g,dark,x,h,z,2.45,.5,2.45)
      box(g,cyan,x,h,z,2.46,.063,2.46)
    }
  }

  private platform(x:number,z:number,w:number,h:number,d:number) {
    this.physics.fixed(new T.Vector3(x,h/2,z),new T.Vector3(w,h,d))
    box(this.structure,dark,x,h/2,z,w,h,d,.08)
    box(this.structure,steel,x,h-.19,z,w+.02,.35,d+.02)
    box(this.structure,cyan,x,h-.27,z,w+.04,.042,d+.04)
    for(let i=1;i<w;i++) box(this.structure,steel,x-w/2+i,h/2-.1,z+d/2,.19,h-.4,.07)
  }

  private reactor() {
    const mount = new T.Group()
    mount.position.set(0,5.65,-18.85)
    this.structure.add(mount)
    this.physics.fixed(new T.Vector3(0,5.65,-19.06),new T.Vector3(9.4,9.4,1.88))
    box(mount,dark,0,0,-.52,9.4,9.4,1.3,.48)
    for(const [r,t,m] of [[4.32,.27,steel],[4.05,.058,violet],[3.85,.16,dark],[3.5,.04,violet],[2.9,.026,violet]] as const)
      mesh(mount,new T.TorusGeometry(r,t,8,96),m,0,0,.23)
    for(let i=0;i<48;i++) {
      const a = Math.PI*2*i/48
      box(mount,i%4===0 ? ice : trim,4.36*Math.sin(a),4.36*Math.cos(a),.5,.12,.36,.09).rotation.z=-a
    }
    this.rotor.position.copy(mount.position)
    this.rotor.position.z+=.48
    for(let i=0;i<6;i++) {
      const arc = mesh(this.rotor,new T.TorusGeometry(3.29,.104,8,28,.78),violet)
      arc.rotation.z=i*Math.PI/3
      const cap = mesh(this.rotor,new T.TorusGeometry(3.29,.112,8,10,.17),ice)
      cap.rotation.z=i*Math.PI/3
    }
    const crystal = mesh(this.rotor,new T.OctahedronGeometry(1.46),new T.MeshStandardMaterial({
      color:0x773aff,emissive:0x6f1aff,emissiveIntensity:1.35,flatShading:true,
    }))
    mesh(crystal,new T.OctahedronGeometry(1.5),new T.MeshBasicMaterial({color:0xf2e4ff,wireframe:true}))
    const lamp = new T.PointLight(0x9235ff,420,16)
    lamp.position.set(0,5,-15)
    this.scene.add(lamp,this.rotor)
    glow(this.scene,0x811dff,0,5.65,-16.7,16,1)
    glow(this.scene,0xc976ff,0,5.65,-16.6,6,.84)
    mesh(this.scene,new T.PlaneGeometry(10,27),this.purple,0,.024,-7).rotation.x=-Math.PI/2
    return crystal
  }

  update(dt:number) {
    this.rotor.rotation.z+=dt*.19
    this.core.rotation.z-=dt*.19
    this.core.rotation.y+=dt*.84
  }
}
