import * as T from 'three'
import { texture } from '../utils/mesh'

export function tiles(w: number, h: number, floor = false) {
  const map = texture(1024, 1024, (c) => {
    c.fillStyle = floor ? '#2d4056' : '#243447'
    c.fillRect(0, 0, 1024, 1024)
    for (let y = 0; y < 1024; y += 256)
      for (let x = 0; x < 1024; x += 256) {
        c.fillStyle = 'rgba(5,11,22,.2)'
        c.fillRect(x + 7, y + 7, 242, 242)
        c.strokeStyle = '#0b1420'
        c.lineWidth = 4
        c.strokeRect(x + 2, y + 2, 252, 252)
        c.strokeStyle = '#4b6176'
        c.lineWidth = 1.8
        c.strokeRect(x + 5, y + 5, 246, 246)
        for (const a of [18, 238])
          for (const b of [18, 238]) {
            c.fillStyle = '#0b1421'
            c.fillRect(x + a - 3, y + b - 3, 6, 6)
          }
        c.fillStyle = '#557890'
        c.fillRect(x + 107, y + 11, 42, 2)
      }
    c.fillStyle = '#5899b0'
    for (let i = 0; i < 1024; i += 512) {
      c.fillRect(i, 0, 2, 1024)
      c.fillRect(0, i, 1024, 2)
      for (let j = 0; j < 1024; j += 512) {
        c.fillStyle = '#9ae2ef'
        c.fillRect(i, j, 24, 4)
        c.fillRect(i, j, 4, 24)
        c.fillStyle = '#5899b0'
      }
    }
    for (let i = 0; i < 65000; i++) {
      c.fillStyle = i % 2 ? '#ffffff0a' : '#0000001a'
      c.fillRect(Math.random() * 1024, Math.random() * 1024, 3, 1)
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(w / 8, h / 8)
  return new T.MeshStandardMaterial({ map, metalness: 0.52, roughness: floor ? 0.31 : 0.58 })
}

export function signage(number: string) {
  const map = texture(768, 512, (c) => {
    c.fillStyle = '#a1bace'
    c.textAlign = 'center'
    c.font = 'bold 356px Arial'
    c.fillText(number, 384, 367)
    c.fillStyle = '#65e7f7'
    c.font = 'bold 43px Arial'
    c.fillText('S E C T O R', 384, 438)
    c.fillRect(188, 67, 390, 7)
  })
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}

export function spill(color: number) {
  const map = texture(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.32, '#ffffff77')
    g.addColorStop(1, '#ffffff00')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 256)
  })
  return new T.MeshBasicMaterial({
    map,
    color,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    opacity: 0.54,
  })
}
