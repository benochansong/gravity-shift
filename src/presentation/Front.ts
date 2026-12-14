import { settings } from '../input/Bindings'
import { AssetManager } from './AssetManager'
import * as T from 'three'
import { ShiftSound } from '../audio/ShiftSound'
import { metal, glow } from '../utils/mesh'
import { orbitalCore, rotateCore } from './Environment'
import { prefs } from './Settings'

export function front(root: HTMLElement) {
  const audio = new ShiftSound()
  root.addEventListener('pointerdown', () => {
    audio.unlock()
    audio.click()
  })
  root.addEventListener('keydown', () => audio.unlock())
  let renderer: T.WebGLRenderer
  try {
    renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  } catch {
    const warning = document.createElement('div')
    warning.role = 'alert'
    warning.style.cssText = 'position:fixed;top:0;left:0;background:#291725;color:white;padding:8px;z-index:99'
    warning.textContent = 'WebGL 2를 사용할 수 없습니다. 브라우저의 그래픽 가속을 확인하세요. 설정에서 저장본 내보내기는 가능합니다.'
    document.body.append(warning)
    return
  }
  const camera = new T.PerspectiveCamera(42, 1, 0.1, 100)
  const scene = new T.Scene(),
    core = new T.Group(),
    sky = new T.Group()
  camera.position.z = 12
  renderer.domElement.id = 'orbit'
  document.body.prepend(renderer.domElement)
  const light = new T.DirectionalLight(0xffe4de, 4.6)
  light.position.set(-7, 8, 1)
  const rim = new T.DirectionalLight(0x5cffff, 6)
  rim.position.set(6, 1, -2)
  scene.add(new T.HemisphereLight(0xcdfbff, 0x876ad3, 1.6), light, rim, sky)
  sky.add(core)
  orbitalCore(core)
  glow(sky, 0x4cceff, -1, 0, -2, 12, 0.98)
  glow(sky, 0x7734ff, 1, 0, -2, 11, 0.97)
  const rocks = new T.InstancedMesh(new T.DodecahedronGeometry(0.17), metal(0x424368, 0.36), 240)
  const dummy = new T.Object3D()
  for (let i = 0; i < rocks.count; i++) {
    const r = 3.4 + (i % 15) * 0.4
    dummy.position.set(
      Math.sin(i * 2.4) * r,
      Math.cos(i * 2.4) * r * 0.3 + Math.sin(i) * 1.2,
      -4 + Math.cos(i * 2.4) * r * 0.68,
    )
    dummy.scale.set(0.14 + (i % 7) * 0.22, 0.14 + (i % 3) * 0.36, 0.6)
    dummy.rotation.set(i, i * 0.17, i * 0.67)
    dummy.updateMatrix()
    rocks.setMatrixAt(i, dummy.matrix)
  }
  sky.add(rocks)
  const points = new T.BufferGeometry(),
    coords = new Float32Array(6600)
  for (let i = 0; i < coords.length; i += 3) {
    coords[i] = Math.random() * 44 - 22
    coords[i + 1] = Math.random() * 27 - 13
    coords[i + 2] = -Math.random() * 22
  }
  points.setAttribute('position', new T.BufferAttribute(coords, 3))
  const stars = new T.Points(points, new T.PointsMaterial({ size: 0.029, color: 0xc3eaff }))
  scene.add(stars)
  const resize = () => {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, prefs.dpr / 100, 1.4, Math.sqrt(3690000 / (innerWidth * innerHeight))),
    )
    renderer.setSize(innerWidth, innerHeight)
    sky.position.set(1.65 * camera.aspect, 0.3, 0)
    sky.scale.setScalar(1.21)
  }
  resize()
  window.addEventListener('resize', resize)
  let last = -Infinity,
    id = 0
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const frame = (now: number) => {
    id = requestAnimationFrame(frame)
    if (now - last < (prefs.quality ? 32 : 65)) return
    audio.update()
    const t = motion.matches || settings.comfort ? 0 : now * 0.001
    last = now
    rotateCore(core, t)
    rocks.rotation.z = 0.34 + t * 0.023
    core.rotation.set(0.24, 0.28 * Math.sin(t * 0.36) - 0.42, -0.35)
    stars.rotation.z = t * 0.004
    renderer.render(scene, camera)
  }
  renderer.domElement.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(id)
    audio.silence()
  })
  frame(0)
  window.addEventListener('pagehide', (e) => {
    audio.silence()
    if (e.persisted) return
    cancelAnimationFrame(id)
    audio.dispose()
    new AssetManager().dispose(scene)
    renderer.dispose()
  })
}
