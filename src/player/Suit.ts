import * as T from 'three'
import { batch, box, cyan, dark, glow, ice, metal, steel, trim } from '../utils/mesh'

const shell = metal(0x27374a,.28)
const black = metal(0x060d15,.25)

export class Suit extends T.Group {
  private limbs: T.Group[] = []
  private torso = new T.Group()
  private phase = 0

  constructor() {
    super()
    const t = this.torso
    this.add(t)
    box(t,dark,0,.205,0,.48,.57,.32,.09)
    box(t,shell,0,.385,0,.59,.35,.385,.1)
    box(t,black,0,.564,0,.27,.18,.25,.05)
    box(t,shell,0,.748,-.018,.39,.405,.393,.126)
    box(t,black,0,.732,-.052,.405,.178,.375,.07)
    box(t,steel,0,.746,.145,.283,.155,.079,.034)
    box(t,cyan,0,.74,.19,.22,.027,.012)
    box(t,cyan,0,.39,-.2,.135,.135,.035,.016).rotation.z=Math.PI/4
    box(t,ice,0,.39,-.222,.075,.075,.012).rotation.z=Math.PI/4
    box(t,dark,0,.275,.217,.41,.51,.17,.055)
    box(t,steel,0,.32,.29,.29,.385,.093,.037)
    box(t,black,0,.317,.338,.142,.33,.04,.018)
    box(t,cyan,0,.333,.36,.068,.244,.012)
    box(t,ice,0,.333,.368,.022,.224,.01)
    for(let i=0;i<3;i++) box(t,trim,0,.157-i*.034,.307,.16,.013,.024)
    box(t,black,0,-.045,0,.5,.17,.36,.05)
    for (const s of [-1,1]) {
      box(t,steel,s*.199,.723,0,.056,.165,.133,.027)
      box(t,cyan,s*.223,.753,0,.015,.025,.093)
      box(t,shell,s*.189,.32,.274,.087,.415,.104,.027).rotation.z = -s*.12
      box(t,cyan,s*.182,.46,.327,.047,.066,.012)
      box(t,steel,s*.224,-.045,.09,.117,.153,.238,.022)
      const arm = new T.Group(), leg = new T.Group()
      t.add(arm)
      this.add(leg)
      arm.position.set(s*.357,.418,0)
      arm.rotation.z = s*.13
      leg.position.set(s*.148,-.09,0)
      leg.rotation.z = s*.07
      this.limbs.push(arm,leg)
      box(arm,dark,0,-.225,0,.176,.533,.208,.064)
      box(arm,shell,0,-.046,0,.244,.26,.303,.067)
      box(arm,steel,0,-.12,.148,.177,.033,.018)
      box(arm,cyan,0,-.065,.154,.133,.025,.012)
      box(arm,shell,0,-.452,-.059,.185,.282,.225,.048).rotation.x=.32
      box(arm,black,0,-.647,-.133,.169,.196,.189,.047)
      box(arm,cyan,0,-.556,-.091,.191,.025,.23,.009)
      box(leg,dark,0,-.375,0,.212,.73,.23,.06)
      box(leg,shell,0,-.164,0,.236,.29,.278,.053)
      box(leg,steel,0,-.178,.131,.141,.173,.042,.017)
      box(leg,shell,0,-.554,.017,.22,.28,.254,.045)
      box(leg,black,0,-.755,-.04,.239,.17,.365,.043)
      box(leg,trim,0,-.788,-.04,.245,.035,.375,.01)
      box(leg,cyan,s*.098,-.524,.144,.022,.16,.012)
      box(arm,steel,0,-.68,-.07,.177,.068,.123,.018)
      box(leg,cyan,0,-.717,.145,.124,.021,.012)
      batch(arm)
      batch(leg)
    }
    t.remove(this.limbs[0],this.limbs[2])
    batch(t)
    t.add(this.limbs[0],this.limbs[2])
    glow(t,0x00eaff,0,.34,.403,.6,.64)
    glow(t,0x00eaff,0,.74,.21,.4,.43)
  }

  action=''
  poseTime=0
  strike=0
  crouch=0
  animate(dt:number,speed:number,grounded:boolean) {
    this.poseTime+=dt
    this.strike=Math.max(0,this.strike-dt)
    const dash=this.action==='GRAVITY_DASH', jump=this.action==='JUMP'
    this.crouch=T.MathUtils.damp(this.crouch,0,8,dt)
    this.phase += dt*speed*2.15
    const stride = Math.sin(this.phase)*Math.min(1,speed/5)
    this.limbs.forEach((joint,i)=>{
      const sign = i===0 || i===3 ? 1 : -1
      let angle=sign*(grounded ? stride*(speed>7?.83:.55) : jump?.7:.32)
      if(dash)angle=i%2===0 ? -1.2 : sign*.34
      if(i===2 && this.strike>0)angle=1.6
      joint.rotation.x = T.MathUtils.damp(joint.rotation.x,angle,21,dt)
      if(i%2===0)joint.rotation.z=(i===0?-1:1)*(this.action==='FALL'?.84:.14)
      else joint.scale.y=1-this.crouch
    })
    this.position.y=-.8*this.crouch
    this.torso.rotation.x=T.MathUtils.damp(this.torso.rotation.x,dash?-.85:this.action==='SPRINT'?-.27:-this.crouch,14,dt)
    this.torso.position.y = .036*Math.abs(stride)+.009*Math.sin(this.poseTime*3)
  }
}
