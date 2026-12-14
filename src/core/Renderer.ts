import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

export class Renderer {
  readonly scene = new T.Scene()
  readonly gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  private environment: T.WebGLRenderTarget
  constructor() {
    const { gl, scene } = this
    document.body.prepend(gl.domElement)
    gl.shadowMap.enabled = true
    gl.shadowMap.type = T.PCFShadowMap
    scene.background = new T.Color(0x091526)
    scene.fog = new T.FogExp2(0x162840, 0.019)
    const room = new RoomEnvironment()
    const pmrem = new T.PMREMGenerator(gl)
    this.environment = pmrem.fromScene(room)
    scene.environment = this.environment.texture
    scene.environmentIntensity = 0.38
    room.dispose()
    pmrem.dispose()
    const key = new T.DirectionalLight(0xbfeaff, 2.35)
    key.position.set(-9, 25, 8)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 0.2, far: 60 })
    key.shadow.normalBias = 0.023
    key.shadow.bias = -0.00015
    const rim = new T.DirectionalLight(0x7f91ff, 2.1)
    rim.position.set(3, 6, -10)
    scene.add(key, rim, new T.HemisphereLight(0x99dbff, 0x8471da, 0.72))
  }

  resize(camera: T.PerspectiveCamera) {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 1.6))
    this.gl.setSize(innerWidth, innerHeight)
  }

  dispose() {
    const materials = new Set<T.Material>()
    this.scene.traverse((obj) => {
      if (obj instanceof T.Light || obj instanceof T.InstancedMesh) obj.dispose()
      if (
        obj instanceof T.Mesh ||
        obj instanceof T.Sprite ||
        obj instanceof T.Points ||
        obj instanceof T.Line
      ) {
        obj.geometry.dispose()
        materials.add(obj.material)
      }
    })
    for (const m of materials) {
      for (const v of Object.values(m)) if (v instanceof T.Texture) v.dispose()
      m.dispose()
    }
    this.scene.clear()
    this.environment.dispose()
    this.gl.dispose()
    this.gl.domElement.remove()
  }
}
