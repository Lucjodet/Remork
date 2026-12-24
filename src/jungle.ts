// Bayon's trees at three distances: a light mesh nearby, a lighter one further
// out, and beyond that a card showing one of eight photographs of the original.
import * as T from 'three'
import { detail } from './device'
import type { loadTrees } from './library'
import { TAU } from './math'

export interface Site { x: number; z: number; height: number; turn: number }
export const reach = detail.tree

function barkMaterial(grain: T.Texture) {
  const m = new T.MeshLambertMaterial({ map: grain, vertexColors: true })
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 woodPosition;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n woodPosition = position;')
    s.fragmentShader = 'varying vec3 woodPosition;\n' + s.fragmentShader.replace(
      '#include <map_fragment>',
      `float mottling = texture2D(map, vMapUv).g;
      float fibres = texture2D(map, vMapUv * vec2(3.8, .61)).r;
      vec2 lightUV = woodPosition.xz + woodPosition.y * vec2(.75, -1.167);
      float light = texture2D(map, lightUV * .13).g;
      float shade = smoothstep(.053, .24, light) * .76 + .31;
      diffuseColor.rgb = vec3(2. * shade) * mix(vec3(.028,.022,.014), vec3(.26,.203,.155), clamp(1.35 * mottling + .79 * fibres, 0., 1.));`,
    )
  }
  return m
}
function leafMaterial(spray: T.Texture, time: { value: number }) {
  // Leaf colour already contains the sun and sky that reach each spray.
  const m = new T.MeshBasicMaterial({ map: spray, vertexColors: true, side: T.DoubleSide, alphaTest: 0.31, alphaToCoverage: true })
  m.onBeforeCompile = (s) => {
    s.uniforms.breezeTime = time
    s.vertexShader = 'uniform float breezeTime; varying float leafFacing;\n' + s.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 world = modelMatrix * instanceMatrix * vec4(transformed, 1.);
      float wave = dot(world.xz, vec2(.67, .42)) + breezeTime * 1.47;
      float gust = sin(wave) + .42 * sin(wave * 2.35 + world.y);
      float flutter = sin(breezeTime * 4.45 + dot(world.xyz, vec3(3., 1.8, 2.5)));
      world.xyz += vec3(.055, .017, .025) * uv.y * (gust + .32 * flutter);
      vec4 mvPosition = viewMatrix * world;
      leafFacing = abs(dot(normalize(mvPosition.xyz), normalize(normalMatrix * mat3(instanceMatrix) * normal)));
      gl_Position = projectionMatrix * mvPosition;`,
    )
    s.fragmentShader = 'varying float leafFacing;\n' + s.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      diffuseColor.a *= smoothstep(.015, .24, leafFacing);
      diffuseColor.rgb = 2. * mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.299, .587, .114))), .105);`,
    )
  }
  return m
}
function cardMaterial(cards: T.Texture, rows: number) {
  const m = new T.MeshBasicMaterial({ map: cards, alphaTest: 0.36, alphaToCoverage: true, side: T.DoubleSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec2 card;\n' + s.vertexShader
      .replace(
        '#include <uv_vertex>',
        `vec3 foot = instanceMatrix[3].xyz;
        vec2 toEye = cameraPosition.xz - foot.xz;
        float bearing = atan(toEye.x, toEye.y);
        float shot = floor(mod((bearing - card.y) / ${TAU.toFixed(6)} * 8. + .5, 8.));
        // Stay clear of the neighbouring photographs, even in the small mipmaps.
        vec2 inside = clamp(uv, .012, .988);
        vMapUv = vec2((shot + inside.x) / 8., (card.x + inside.y) / ${rows.toFixed(1)});`,
      )
      .replace(
        '#include <project_vertex>',
        `vec3 at = foot + vec3(cos(bearing), 0., -sin(bearing)) * position.x * instanceMatrix[0].x + vec3(0., position.y * instanceMatrix[1].y, 0.);
        vec4 mvPosition = viewMatrix * vec4(at, 1.);
        gl_Position = projectionMatrix * mvPosition;`,
      )
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 2.;')
  }
  return m
}

export function jungle(assets: Awaited<ReturnType<typeof loadTrees>>, sites: Site[], always?: number) {
  const group = new T.Group(), time = { value: 0 }
  for (const t of [assets.grain, assets.spray]) t.wrapS = t.wrapT = T.MirroredRepeatWrapping
  assets.grain.anisotropy = 4
  const bark = barkMaterial(assets.grain), leaf = leafMaterial(assets.spray, time)
  const depth = new T.MeshDepthMaterial({ map: assets.spray, alphaTest: 0.5, side: T.DoubleSide, depthPacking: T.RGBADepthPacking })
  const kinds = assets.sizes.length
  // Short trees for short sites, tall ones for tall sites.
  const byHeight = assets.sizes.map(([, top], k) => ({ top, k })).sort((a, b) => a.top - b.top)
  const trees = sites.map((s, i) => {
    const fits = byHeight.filter((b) => s.height / b.top > 0.72 && s.height / b.top < 1.35)
    const { k, top } = always !== undefined ? { k: always, top: assets.sizes[always][1] } : fits.length ? fits[i % fits.length] : byHeight[kinds - 1]
    const scale = s.height / top
    const m = new T.Matrix4().compose(new T.Vector3(s.x, -0.05, s.z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), s.turn), new T.Vector3(scale, scale, scale))
    const card = new T.Matrix4().makeScale(2 * assets.sizes[k][0] * scale, top * scale, 1).setPosition(s.x, -0.05, s.z)
    return { ...s, k, m, card, sphere: new T.Sphere(new T.Vector3(s.x, s.height / 2, s.z), s.height * 0.72) }
  })
  const batch = (g: T.BufferGeometry, m: T.Material, n: number) => {
    const mesh = new T.InstancedMesh(g, m, n)
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.count = 0
    group.add(mesh)
    return mesh
  }
  const levels = assets.kinds.map((k) =>
    (['near', 'mid'] as const).map((level) => {
      const wood = batch(k[level].wood, bark, 80), leaves = batch(k[level].leaves, leaf, 80)
      wood.receiveShadow = true
      leaves.customDepthMaterial = depth
      return [wood, leaves]
    }),
  )
  const quad = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  const info = new T.InstancedBufferAttribute(new Float32Array(trees.length * 2), 2)
  quad.setAttribute('card', info)
  const cards = batch(quad, cardMaterial(assets.cards, kinds), trees.length)
  cards.castShadow = false

  const frustum = new T.Frustum(), clip = new T.Matrix4()
  const tally = { near: 0, mid: 0, cards: 0 }
  return {
    group,
    leaf: { material: leaf, depth },
    tally,
    update(camera: T.Camera, now: number) {
      time.value = now
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      const n = levels.map(() => [0, 0])
      tally.near = tally.mid = tally.cards = 0
      for (const t of trees) {
        const d = Math.hypot(t.x - camera.position.x, t.z - camera.position.z)
        // Trees just out of view still throw shadows into it.
        if (d > 34 && !frustum.intersectsSphere(t.sphere)) continue
        const level = d < reach.near ? 0 : d < reach.mid ? 1 : 2
        const slot = level < 2 ? n[t.k][level] : 0
        if (level < 2 && slot < 80) {
          for (const mesh of levels[t.k][level]) mesh.setMatrixAt(slot, t.m)
          n[t.k][level]++
          tally[level ? 'mid' : 'near']++
        } else {
          cards.setMatrixAt(tally.cards, t.card)
          info.setXY(tally.cards++, t.k, t.turn)
        }
      }
      levels.forEach((pair, k) => pair.forEach((meshes, l) => meshes.forEach((mesh) => {
        mesh.count = n[k][l]
        mesh.instanceMatrix.needsUpdate = true
      })))
      cards.count = tally.cards
      cards.instanceMatrix.needsUpdate = info.needsUpdate = true
    },
  }
}
