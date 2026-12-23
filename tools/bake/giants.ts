// The gods and demons of the causeway, sculpted from photographs of the real
// rows: squatting figures who face the road with the serpent across their
// forearms. Bodies and heads are separate so that old bodies can carry the
// paler replacement heads seen there today.
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'
import { ball, band, carve, egg, limb, melt, mesh, normals, openness, slab, type Field, type P } from './sculpt'

const { abs, min, max, sin, atan2 } = Math
const body: Field = (x, y, z) => {
  const a = abs(x)
  let d = egg(x, y, z, [0, 0.52, -0.16], [0.4, 0.3, 0.34]) // hips
  d = melt(d, egg(x, y, z, [0, 0.86, -0.13], [0.31, 0.36, 0.25]), 0.18)
  d = melt(d, egg(x, y, z, [0, 1.2, -0.12], [0.44, 0.3, 0.27]), 0.16) // chest
  d = melt(d, limb(a, y, z, [0.18, 1.37, -0.12], [0.47, 1.3, -0.1], 0.13, 0.15), 0.1) // shoulders
  d = melt(d, limb(x, y, z, [0, 1.3, -0.1], [0, 1.58, -0.05], 0.17, 0.15), 0.08) // neck
  // One knee raised, the other pressed out to the side.
  d = melt(d, limb(x, y, z, [0.16, 0.48, -0.1], [0.42, 0.78, 0.26], 0.2, 0.15), 0.08)
  d = melt(d, limb(x, y, z, [0.42, 0.78, 0.26], [0.36, 0.12, 0.2], 0.145, 0.1), 0.04)
  d = melt(d, limb(x, y, z, [-0.16, 0.44, -0.1], [-0.6, 0.42, 0.24], 0.2, 0.15), 0.08)
  d = melt(d, limb(x, y, z, [-0.6, 0.42, 0.24], [-0.3, 0.12, 0.3], 0.14, 0.1), 0.04)
  d = melt(d, slab(x, y, z, [0.36, 0.05, 0.32], [0.1, 0.06, 0.2], 0.05), 0.05)
  d = melt(d, slab(x, y, z, [-0.26, 0.05, 0.38], [0.1, 0.06, 0.18], 0.05), 0.05)
  // Arms reach forward and close over the serpent.
  d = melt(d, limb(a, y, z, [0.5, 1.28, -0.1], [0.6, 0.98, 0.08], 0.14, 0.115), 0.06)
  d = melt(d, limb(a, y, z, [0.6, 0.98, 0.08], [0.34, 1.0, 0.44], 0.115, 0.085), 0.05)
  d = melt(d, egg(a, y, z, [0.28, 1.02, 0.52], [0.12, 0.09, 0.1]), 0.05)
  // Necklace, armlets, belt and the pleated end of the loincloth.
  d = min(d, band(x, y - 0.18 * (z + 0.1), z, [0, 1.44, -0.08], 0.235, 0.028, 0.9))
  d = melt(d, band(x, y, z, [0, 0.66, -0.15], 0.385, 0.04, 0.85), 0.03)
  d = melt(d, slab(x, y, z, [0, 0.4, 0.2], [0.11, 0.24, 0.05], 0.03) - 0.008 * sin(x * 60), 0.04)
  return max(d, -y) + 0.006 * sin(x * 13 + y * 9) * sin(z * 15 - y * 7)
}
/** Heads are made at the origin, chin at y = 0, face towards +Z. */
function head(demon: boolean, crown: 'cone' | 'tiers' | 'crest' | 'helmet'): Field {
  return (x, y, z) => {
    const a = abs(x)
    let d = egg(x, y, z, [0, 0.27, 0], [0.225, 0.29, 0.235])
    d = melt(d, egg(x, y, z, [0, 0.12, 0.07], [demon ? 0.19 : 0.165, 0.13, 0.15]), 0.1) // jaw
    d = melt(d, limb(x, y, z, [0, -0.14, -0.05], [0, 0.1, -0.03], 0.15, 0.14), 0.05)
    // Nose
    d = melt(d, limb(x, y, z, [0, 0.33, 0.22], [0, 0.2, 0.262], 0.022, 0.036), 0.035)
    d = melt(d, ball(a, y, z, [0.036, 0.192, 0.243], demon ? 0.034 : 0.026), 0.02)
    if (demon) {
      // Round staring eyes under knotted brows, and a grim wide mouth.
      d = melt(d, limb(a, y, z, [0.02, 0.33, 0.232], [0.165, 0.405, 0.16], 0.03, 0.022), 0.03)
      d = carve(d, ball(a, y, z, [0.085, 0.302, 0.235], 0.05), 0.02)
      d = min(d, ball(a, y, z, [0.085, 0.302, 0.186], 0.045))
      d = melt(d, limb(a, y, z, [0, 0.128, 0.232], [0.1, 0.1, 0.178], 0.024, 0.016), 0.02)
      d = melt(d, limb(a, y, z, [0, 0.085, 0.226], [0.085, 0.072, 0.18], 0.022, 0.014), 0.018)
      d = melt(d, limb(a, y, z, [0.05, 0.2, 0.23], [0.115, 0.13, 0.19], 0.018, 0.012), 0.03)
    } else {
      // Long lowered lids and the faint smile.
      d = melt(d, limb(a, y, z, [0.03, 0.362, 0.222], [0.16, 0.372, 0.152], 0.017, 0.012), 0.03)
      d = carve(d, egg(a, y, z, [0.088, 0.31, 0.235], [0.062, 0.03, 0.036]), 0.02)
      d = melt(d, egg(a, y, z, [0.088, 0.307, 0.188], [0.056, 0.026, 0.03]), 0.012)
      d = melt(d, limb(a, y, z, [0, 0.127, 0.228], [0.082, 0.14, 0.186], 0.02, 0.01), 0.016)
      d = melt(d, limb(a, y, z, [0, 0.097, 0.222], [0.062, 0.112, 0.19], 0.02, 0.01), 0.016)
    }
    // Long ears with pendants
    d = melt(d, limb(a, y, z, [0.228, 0.34, -0.02], [0.236, 0.14, 0.0], 0.034, 0.028), 0.02)
    d = melt(d, ball(a, y, z, [0.236, 0.08, 0.0], 0.042), 0.02)
    // Diadem
    const r = Math.hypot(x, z)
    d = min(d, slab(r, y, 0, [0.12, 0.46, 0], [0.142, 0.05, 1], 0.02))
    d = min(d, band(x, y, z, [0, 0.415, 0], 0.243, 0.02), band(x, y, z, [0, 0.51, 0], 0.25, 0.02))
    const leaf = 0.02 * max(0, sin(atan2(x, z) * 8))
    if (crown === 'cone') {
      for (let i = 0; i < 5; i++) d = min(d, slab(r, y, 0, [0, 0.56 + i * 0.075, 0], [0.225 - i * 0.04 + leaf, 0.042, 1], 0.025))
      d = melt(d, egg(x, y, z, [0, 0.96, 0], [0.04, 0.09, 0.04]), 0.04)
    } else if (crown === 'tiers') {
      for (let i = 0; i < 3; i++) d = min(d, slab(r, y, 0, [0, 0.58 + i * 0.11, 0], [0.215 - i * 0.062 + leaf, 0.062, 1], 0.03))
      d = melt(d, ball(x, y, z, [0, 0.89, 0], 0.075), 0.04)
    } else if (crown === 'crest') {
      // Upright plates that flare outwards, tallest in front.
      d = min(d, slab(r, y, 0, [0, 0.6, 0], [0.215 + 0.12 * (y - 0.5) + 1.6 * leaf, 0.09, 1], 0.03))
      d = min(d, slab(r, y, 0, [0, 0.74, 0], [0.165 + 1.4 * leaf, 0.075, 1], 0.03))
      d = melt(d, egg(x, y, z, [0, 0.84, 0], [0.1, 0.13, 0.1]), 0.05)
    } else {
      d = min(d, egg(x, y, z, [0, 0.52, -0.01], [0.245 + leaf, 0.22, 0.25]))
      for (const k of [-0.1, 0.02, 0.13]) d = min(d, band(x, y, z, [0, 0.62 + k, 0], 0.2 - 0.75 * max(0, k), 0.022))
      d = melt(d, egg(x, y, z, [0, 0.79, 0], [0.07, 0.08, 0.07]), 0.04)
    }
    return max(d, -y - 0.13) + 0.004 * sin(x * 21 + y * 15) * sin(z * 23)
  }
}

export async function giants() {
  await M.ready
  const shapes: [string, Field, P, P, number, number[]][] = [
    ['body', body, [-0.9, -0.05, -0.65], [0.9, 1.68, 0.75], 0.022, [1700, 420]],
    ['deva-0', head(false, 'cone'), [-0.36, -0.16, -0.36], [0.36, 1.1, 0.36], 0.011, [1300, 260]],
    ['deva-1', head(false, 'tiers'), [-0.36, -0.16, -0.36], [0.36, 1.05, 0.36], 0.011, [1300, 260]],
    ['asura-0', head(true, 'crest'), [-0.4, -0.16, -0.4], [0.4, 1.0, 0.4], 0.011, [1300, 260]],
    ['asura-1', head(true, 'helmet'), [-0.36, -0.16, -0.36], [0.36, 0.95, 0.36], 0.011, [1300, 260]],
  ]
  const out: object[] = [], sizes: string[] = []
  for (const [name, field, low, high, step, goals] of shapes) {
    const fine = mesh(field, low, high, step)
    goals.forEach((goal, level) => {
      const index = M.simplify(fine.index, fine.position, 3, goal * 3, 0.2)[0]
      // Keep only the vertices in use.
      const to = new Map<number, number>(), position: number[] = []
      const ix = [...index].map((i) => to.get(i) ?? (position.push(...fine.position.subarray(i * 3, i * 3 + 3)), to.set(i, to.size), to.size - 1))
      const normal = normals(field, position), light = openness(field, { position, normal }, name === 'body' ? 0.5 : 0.3)
      out.push({ name: `${name}-${level}`, position, normal: [...normal], color: [...light].flatMap((v) => [v, v, v]), uv: position.flatMap((_, i) => (i % 3 ? [] : [0, 0])), index: ix })
      sizes.push(`${name}-${level} ${ix.length / 3}`)
    })
  }
  await fetch('/save/giants.json', { method: 'POST', body: JSON.stringify(out) })
  return sizes.join(', ')
}
