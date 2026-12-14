import * as T from 'three'
import * as C from 'cannon-es'
import type { PhysicsWorld } from '../physics/PhysicsWorld'
import { batch, box, cyan, dark, mesh, metal, steel, trim, violet } from '../utils/mesh'

function crate() {
  const group = new T.Group()
  box(group,dark,0,0,0,.99,.99,.99,.07)
  for (let i=0;i<6;i++) {
    const side = new T.Group()
    group.add(side)
    if (i<4) side.rotation.y=i*Math.PI/2
    else side.rotation.x=i===4 ? Math.PI/2 : -Math.PI/2
    box(side,steel,0,0,.49,.83,.83,.026,.012)
    box(side,dark,0,0,.51,.68,.61,.018)
    box(side,steel,0,0,.52,.59,.52,.012)
    for (const s of [-1,1]) {
      box(side,trim,0,s*.43,.49,.63,.062,.049)
      box(side,cyan,0,s*.343,.51,.32,.033,.019)
      box(side,dark,0,0,.53,.058,.733,.012).rotation.z=s*.84
      for (const k of [-1,1]) box(side,trim,k*.39,s*.39,.49,.138,.138,.066,.02)
    }
    box(side,dark,0,0,.537,.177,.175,.024)
    box(side,cyan,0,0,.55,.08,.08,.01)
  }
  group.scale.setScalar(.925)
  return batch(group)
}

function sphere() {
  const group = new T.Group()
  mesh(group,new T.SphereGeometry(.5,32,20),metal(0x96adc5,.17))
  for (const y of [-.12,0,.12]) {
    const radius = y===0 ? .499 : .484
    mesh(group,new T.TorusGeometry(radius,.013,6,40),y===0 ? violet : dark,0,y).rotation.x=Math.PI/2
  }
  return batch(group)
}

function drum() {
  const group = new T.Group()
  mesh(group,new T.CylinderGeometry(.43,.43,1.4,24),steel)
  for (const s of [-1,1]) {
    mesh(group,new T.CylinderGeometry(.5,.5,.178,24),dark,0,s*.604)
    mesh(group,new T.CylinderGeometry(.47,.47,.063,24),violet,0,s*.45)
    mesh(group,new T.CylinderGeometry(.33,.33,.046,24),trim,0,s*.68)
  }
  for (let i=0;i<8;i++) {
    const a=i*Math.PI/4
    box(group,dark,.43*Math.sin(a),0,.43*Math.cos(a),.075,.78,.06).rotation.y=a
  }
  return batch(group)
}

export function addCargo(scene:T.Scene, physics:PhysicsWorld) {
  const prototypes = [crate(),sphere(),drum()]
  const positions = [
    [-3.55,7],[4.3,8.5],[7.4,5], [5.5,2],[-5,1],[-8,4],
    [-6.6,-3],[2.8,-3],[-9,-7],[8,-5],[-2,-9],[10,1],
    [-18.8,4],[19,5],[17,-6.8],[-17,-6.8],[13,9],[-13,8],
    [-5,16],[7,14],[-11,14],[16,17],[-16,17],[2,18],
    [6,17],[-8,12],[16,11],[-16,12],[10,11],[-10,9],
    [7,-11],[-7,-13],[10,-16],[-9,-17],[18,-17.8],[-18,-17.8],
  ]
  positions.forEach(([x,z],i)=>{
    const kind = i%3
    const size = i===0 ? 1.64 : i===1 ? 1.39 : .92 + ((i*7)%9)*.085
    const r = size/2
    const model = prototypes[kind].clone()
    model.scale.multiplyScalar(size)
    model.rotation.set(0,0,0)
    model.position.set(x,(kind===2 ? 1.4 : 1)*r+.035+(i%4)*.21,z)
    scene.add(model)
    const shape = kind===0 ? new C.Box(new C.Vec3(r,r,r)) : kind===1 ?
      new C.Sphere(r) : new C.Cylinder(r,r,size*1.4,16)
    physics.dynamic(model,shape, size**3*[24,14,19][kind])
  })
}
