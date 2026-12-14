import { settings } from '../input/Bindings'
import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Game } from '../core/Game'
import { prefs } from './Settings'

const fragmentShader = `
uniform sampler2D frame,depth;
uniform vec2 pixel,focus;
uniform float aspect,clock,gravity,bloom,impulse,chromatic,well,travel,cine,edge,shadow,flare,high;
varying vec2 st;
float perceived(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float occlusion(vec2 u,float d){
 float delta=d-texture2D(depth,u).r;
 return smoothstep(.00012,.0015,delta)*(1.-smoothstep(.003,.018,delta));
}
void main(){
 vec2 ratio=vec2(aspect,1.),v=(st-focus)*ratio,uv=st;
 float r=length(v),d=length((st-.5)*ratio);
 float z=texture2D(depth,st).r;
 float nearMask=smoothstep(.972,.996,z);
 vec2 n=v/max(r,.0001);
 float bend=well*exp(-r*r*18.)*(.009+.012*high)*sin(25.*r-2.*clock);
 float ripple=impulse*exp(-140.*pow(abs(d-(1.-impulse)*.92),2.))*.015;
 uv-=nearMask*(n*bend/ratio+(st-.5)*ripple);
 vec3 c=texture2D(frame,uv).rgb;
 vec2 px=pixel;
 vec3 sides=texture2D(frame,uv-vec2(px.x,0.)).rgb+texture2D(frame,uv+vec2(px.x,0.)).rgb+
 texture2D(frame,uv-vec2(0.,px.y)).rgb+texture2D(frame,uv+vec2(0.,px.y)).rgb;
 float diff=abs(perceived(c-sides*.25));
 c=mix(c,sides*.25,edge*min(.42,diff*.88));
 if(bloom>.001||cine>.0){
 vec3 halo=vec3(0.),blur=vec3(0.);
 for(int i=0;i<12;i++){
 if(high<.5&&i>=6)break;
 float a=float(i)*2.39996;
 vec2 tap=vec2(cos(a),sin(a))*px*(2.+float(i)*1.29);
 vec3 col=texture2D(frame,uv+tap).rgb;
 halo+=col*smoothstep(.42,.89,max(col.b,max(col.g,col.r)))*(.7+.3*perceived(col));
 blur+=col;
 }
 float total=6.+6.*high;
 c=mix(c,blur/total,cine*.54*smoothstep(.35,1.,d));
 c+=halo*bloom/total;
 }
 if(shadow>.0){
 vec2 o=px*4.;
 float shade=occlusion(uv+o,z)+occlusion(uv-o,z)+occlusion(uv+vec2(o.x,-o.y),z)+occlusion(uv+vec2(-o.x,o.y),z);
 c*=1.-.115*shadow*shade;
 }
 if(travel>.0){
 vec2 f=(st-.5)*travel*.036;
 c=mix(c,(texture2D(frame,uv-f).rgb+texture2D(frame,uv-2.*f).rgb)*.5,smoothstep(.22,.92,d)*.45);
 }
 if(chromatic>.0){
 vec2 delta=n*px*chromatic;
 c.rb+=.36*(vec2(texture2D(frame,uv+delta).r,texture2D(frame,uv-delta).b)-c.rb);
 }
 // Arc around a dark event horizon, masked by foreground depth.
 if(well>0.){
 vec2 q=mat2(.954,.3,-.3,.954)*v;
 float disk=length(q*vec2(1.,4.6));
 float theta=atan(q.y*4.6,q.x);
 float stripes=.7+.3*sin(theta*4.+clock*4.+disk*150.);
 c+=nearMask*well*vec3(.55,.17,1.)*stripes*exp(-abs(disk-.126)*48.);
 }
 c+=vec3(.06,.5,.69)*gravity*pow(d,3.);
 c+=vec3(.23,.37,.58)*flare;
 c*=1.-.31*smoothstep(.23,1.,d);
 c=pow(max(c,vec3(0.)),vec3(1.055,1.04,1.02));
 c=mix(vec3(perceived(c)),c,1.08);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`
export class Pipeline {
  private target?: T.WebGLRenderTarget
  private mat = new T.ShaderMaterial({
    uniforms: {
      frame: { value: null },
      depth: { value: null },
      pixel: { value: new T.Vector2() },
      focus: { value: new T.Vector2() },
    },
    vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  })
  private quad = new FullScreenQuad(this.mat)
  private clock = 0
  private tier = -1
  private frames = 0
  private sum = 0
  private last = 0
  private hold = 0
  private density = 0
  private eye = new T.Vector3()
  private failed = false
  private shadow = -1
  private texture = -1
  private fallback = 0
  calls = 0
  triangles = 0
  fps = 0
  active = false
  pulse = 0
  flash = 0
  get quality() {
    return Math.max(0, prefs.quality - (prefs.auto ? this.fallback : 0))
  }
  constructor(private g: Game) {
    // Three reports GLSL link errors via a hook, even when render() does not throw.
    const debug = g.renderer.gl.debug
    const prev = debug.onShaderError
    debug.onShaderError = (gl, program, vs, fs) => {
      if (gl.getShaderSource(fs)?.includes('float perceived(')) this.failed = true
      if (prev) prev(gl, program, vs, fs)
      else
        console.error(
          'Shader link error',
          gl.getProgramInfoLog(program),
          gl.getShaderInfoLog(fs),
          gl.getShaderInfoLog(vs),
        )
    }
    const fog = g.renderer.scene.fog
    if (fog instanceof T.FogExp2) this.density = fog.density
    for (const k of [
      'clock',
      'aspect',
      'gravity',
      'bloom',
      'well',
      'impulse',
      'chromatic',
      'travel',
      'cine',
      'edge',
      'shadow',
      'flare',
      'high',
    ])
      this.mat.uniforms[k] = { value: 0 }
  }
  private tune(now: number) {
    if (this.last && now - this.last < 250) {
      this.sum += now - this.last
      this.frames++
    }
    this.last = now
    if (this.sum >= 1600) {
      this.fps = Math.round((1000 * this.frames) / this.sum)
      if (prefs.auto && now > this.hold && !prefs.limit) {
        const next = T.MathUtils.clamp(
          this.fallback + (this.fps < 47 ? 1 : this.fps > 71 ? -1 : 0),
          0,
          prefs.quality,
        )
        if (next !== this.fallback) {
          this.fallback = next
          this.hold = now + 7000
        }
      }
      this.frames = this.sum = 0
    }
    const { gl, scene } = this.g.renderer,
      q = this.quality
    const scale = Math.min(
      Math.sqrt(4147200 / (innerWidth * innerHeight)),
      Math.min(devicePixelRatio, prefs.dpr / 100) * [0.72, 0.9, 1][q] * Math.max(0.6, prefs.scale / 100),
    )
    if (Math.abs(scale - gl.getPixelRatio()) > 0.002) gl.setPixelRatio(scale)
    const shadow = Math.min(q, prefs.shadow)
    if (this.shadow !== shadow) {
      gl.shadowMap.enabled = shadow > 0
      scene.traverse((o) => {
        if (o instanceof T.DirectionalLight && o.castShadow) {
          o.shadow.mapSize.setScalar(shadow === 2 ? 2048 : 1024)
          o.shadow.map?.dispose()
          o.shadow.map = null
          o.shadow.needsUpdate = true
        }
        if (o instanceof T.Mesh && o.material) o.material.needsUpdate = true
      })
      this.shadow = shadow
    }
    if (this.tier !== q || this.texture !== prefs.texture) {
      this.texture = prefs.texture
      this.tier = q
      const maps = new Set<T.Texture>()
      scene.traverse((o) => {
        if (o instanceof T.Mesh && o.material.map) maps.add(o.material.map)
      })
      for (const map of maps) {
        map.anisotropy = [1, 4, 8][Math.min(q, prefs.texture)]
        map.needsUpdate = true
      }
    }
    if (scene.fog instanceof T.FogExp2 && this.density && !this.g.campaign?.frozen)
      scene.fog.density = (this.density * prefs.fog) / 100
  }
  render(dt: number, cinema: boolean) {
    const g = this.g,
      { gl, scene } = g.renderer,
      cam = g.view.camera,
      q = this.quality
    this.tune(performance.now())
    this.clock += dt
    this.pulse = Math.max(0, this.pulse - dt * 1.8)
    this.flash = Math.max(0, this.flash - dt * 3.5)
    this.active = q > 0 && prefs.effects && !this.failed
    if (this.active) {
      try {
        const w = gl.domElement.width,
          h = gl.domElement.height
        if (!this.target)
          this.target = new T.WebGLRenderTarget(w, h, {
            depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType),
          })
        const target = this.target
        target.setSize(w, h)
        const u = this.mat.uniforms,
          v = g.advanced?.volume
        const safe = settings.comfort || !!g.combat?.fx.reduced
        const boss = g.boss?.spec.stage === 9 ? g.boss.model.pos : null
        const center = v?.focus ?? boss
        const pos = this.eye
        if (center) pos.copy(center).project(cam)
        const well =
          center && pos.z > 0 && pos.z < 1
            ? Math.max(0, 1 - Math.max(0, Math.abs(pos.x) - 1, Math.abs(pos.y) - 1) * 3)
            : 0
        u.pixel.value.set(1 / w, 1 / h)
        u.aspect.value = w / h
        u.clock.value = this.clock
        u.focus.value.set(pos.x * 0.5 + 0.5, pos.y * 0.5 + 0.5)
        u.well.value = prefs.lens && !safe ? well : 0
        u.bloom.value = (prefs.bloom / 100) * (safe || !prefs.flash ? 0.15 : q === 1 ? 0.35 : 0.67)
        u.shadow.value = Number(prefs.ao && q === 2)
        u.edge.value = Number(prefs.aa)
        u.cine.value = Number(cinema && !safe)
        u.high.value = Number(q === 2)
        u.gravity.value = safe ? 0 : this.pulse
        u.impulse.value = prefs.lens && !safe ? this.pulse : 0
        u.chromatic.value = safe || !prefs.lens ? 0 : 1.7 * (this.pulse + well * 0.65)
        u.flare.value = safe || !prefs.flash ? 0 : this.flash * 0.28
        u.travel.value = prefs.blur && !safe ? (g.controller.remaining ? 1 : g.controller.surf ? 0.5 : 0) : 0
        gl.setRenderTarget(target)
        gl.render(scene, cam)
        this.calls = gl.info.render.calls + 1
        this.triangles = gl.info.render.triangles + 1
        gl.setRenderTarget(null)
        u.frame.value = target.texture
        u.depth.value = target.depthTexture
        this.quad.render(gl)
        if (!this.failed) return
        this.active = false
      } catch (err) {
        console.warn('Lightweight renderer', err)
        this.failed = true
        this.active = false
        gl.setRenderTarget(null)
      }
    }
    if (this.target) {
      this.target.dispose()
      this.target = undefined
    }
    gl.render(scene, cam)
    this.calls = gl.info.render.calls
    this.triangles = gl.info.render.triangles
  }
  dispose() {
    this.target?.dispose()
    this.mat.dispose()
    this.quad.dispose()
  }
}
