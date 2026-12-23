import * as T from 'three'
import { cos, sin } from './math'

/** Soft dust and tyre marks. Both reuse fixed buffers. */
export function effects(scene: T.Scene) {
  const size = 260
  const live = Array.from({ length: size }, () => ({ x: 0, y: -9, z: 0, vx: 0, vz: 0, age: 9, span: 1, big: 1, thick: 1 }))
  const cloud = new T.BufferGeometry()
  const spot = new T.BufferAttribute(new Float32Array(size * 3), 3), tint = new T.BufferAttribute(new Float32Array(size * 3), 3), shape = new T.BufferAttribute(new Float32Array(size * 3), 3)
  for (const [name, a] of [['position', spot], ['tint', tint], ['shape', shape]] as const) cloud.setAttribute(name, a.setUsage(T.DynamicDrawUsage))
  const height = { value: 900 }
  const puffs = new T.Points(cloud, new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { height },
    vertexShader: `attribute vec3 tint, shape; uniform float height; varying vec3 vTint; varying vec2 vShape, vRise;
      void main() { vTint = tint; vRise = vec2(position.y, shape.x * .5); vShape = shape.yz; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p;
        gl_PointSize = min(400., shape.x * height * projectionMatrix[1][1] / max(.1, -p.z));
        // Fade out before the camera flies through.
        vShape.x *= smoothstep(.6, 3., -p.z); }`,
    fragmentShader: `varying vec3 vTint; varying vec2 vShape, vRise;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.; float r = length(p);
        float n = noise(p * 2.2 + vShape.y) * .65 + noise(p * 5. + vShape.y * 2.) * .35;
        float a = smoothstep(1., .1, r + .5 * (n - .4)) * vShape.x;
        // Thin out towards the ground instead of being cut off by it.
        a *= smoothstep(.02, .45, vRise.x - p.y * vRise.y);
        if (a < .004) discard;
        gl_FragColor = vec4(vTint * (.82 + .3 * n - .16 * p.y), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  puffs.frustumCulled = false
  puffs.renderOrder = 5
  const color = new T.Color()
  let next = 0

  const quads = 1600
  const marks = new T.BufferGeometry()
  const place = new Float32Array(quads * 12)
  const ix: number[] = []
  for (let i = 0; i < quads; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3)
  marks.setAttribute('position', new T.BufferAttribute(place, 3).setUsage(T.DynamicDrawUsage))
  marks.setIndex(ix)
  const trail = new T.Mesh(
    marks,
    new T.MeshBasicMaterial({ color: 0x2b1f16, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false }),
  )
  trail.frustumCulled = false
  scene.add(puffs, trail)
  let quad = 0
  const last: (number[] | null)[] = []

  return {
    puff(x: number, z: number, tone: number, vx: number, vz: number, big = 1, thick = 1) {
      Object.assign(live[next], {
        x: x + (Math.random() - 0.5) * 0.4, y: 0.18, z: z + (Math.random() - 0.5) * 0.4,
        vx: vx * 0.22 + (Math.random() - 0.5) * 1.6, vz: vz * 0.22 + (Math.random() - 0.5) * 1.6,
        age: 0, span: 0.55 + Math.random() * 0.6, big, thick,
      })
      color.set(tone).toArray(tint.array, next * 3)
      tint.needsUpdate = true
      next = (next + 1) % size
    },
    /** Extend wheel `id`'s mark to a point, or lift it with `down` false. */
    mark(id: number, x: number, z: number, heading: number, down: boolean) {
      if (!down) {
        last[id] = null
        return
      }
      const lx = cos(heading) * 0.055,
        lz = -sin(heading) * 0.055
      const edge = [x + lx, 0.055, z + lz, x - lx, 0.055, z - lz]
      const from = last[id]
      if (from && (from[0] - edge[0]) ** 2 + (from[2] - edge[2]) ** 2 < 0.06) return
      if (from) {
        place.set([...from, ...edge], quad * 12)
        marks.attributes.position.needsUpdate = true
        quad = (quad + 1) % quads
      }
      last[id] = edge
    },
    clear() {
      place.fill(0)
      marks.attributes.position.needsUpdate = true
      last.length = 0
    },
    update(dt: number, viewHeight: number) {
      height.value = viewHeight
      live.forEach((p, i) => {
        p.age += dt
        const t = p.age / p.span, on = t < 1
        p.x += p.vx * dt
        p.z += p.vz * dt
        p.vx *= 1 - 1.6 * dt
        p.vz *= 1 - 1.6 * dt
        p.y += (0.35 + 0.5 * p.big) * dt
        spot.setXYZ(i, p.x, on ? p.y : -50, p.z)
        shape.setXYZ(i, on ? p.big * (0.35 + 1.5 * t ** 0.7) : 0, on ? 0.62 * p.thick * Math.min(1, t * 9) * (1 - t) ** 1.4 : 0, (i * 3.7) % 11)
      })
      spot.needsUpdate = shape.needsUpdate = true
    },
  }
}
