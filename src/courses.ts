// The tracks as data. World units are metres, east is +X and south is +Z.
import type { Surface } from './track'

/** A width, surface, name or verge holds until a later knot changes it. */
export type Knot = [x: number, z: number, half?: number, surface?: Surface, name?: string, verge?: number]
export interface Course {
  id: 'bayon' | 'angkor' | 'taprohm'
  name: string
  khmer: string // on the start banner
  blurb: string
  knots: Knot[]
  /** Metres either side over which a change of width is spread. */
  ease: number
  /** Where market stalls narrow the road from alternating sides: the zone, metres
   *  before the first, and metres between them. */
  stalls: { zone: string; from: number; gap: number }
  /** Where the road passes through a building or a wall, and no kerb stands. */
  gates: [x: number, z: number][]
  /** Zones where trunks stand in the verge. */
  trunks: string[]
  /** How hard the rivals drive here, against Bayon Ring. Long straights suit the player. */
  pace: number
  /** Towards the sun. Baked buildings carry this light, so a change needs a new bake. */
  sun: [number, number, number]
  /** Metres from the start to the lip of the jump. */
  jump: number
  /** Metres along the track where the band plays, and on which side. */
  band: [s: number, side: 1 | -1]
  /** Where the start screen looks from and to, when not from behind the grid. */
  lobby?: [eye: [number, number, number], look: [number, number, number]]
}

/** Around the outside of the temple, with the central sanctuary at the origin:
 *  the same frame as the Bayon project. */
const bayon: Course = {
  id: 'bayon',
  name: 'Bayon Ring',
  khmer: 'ប្រាសាទបាយ័ន', // "Prasat Bayon": Bayon temple
  blurb: 'Around the face towers and through the jungle behind them.',
  ease: 12,
  stalls: { zone: 'Market', from: 10, gap: 13 },
  gates: [],
  trunks: ['West jungle', 'South turns'],
  pace: 1,
  // A June morning: the sun stands north of overhead and lights the north and
  // east faces, the two sides the road follows most closely.
  sun: [24, 25, -17],
  jump: 200,
  band: [266, 1],
  knots: [
    [163, 14, 6, 'stone', 'East approach', 2.6],
    [163, -18],
    [151, -52],
    [125, -63, 6.5, 'stone', 'Market'],
    [103, -75],
    [78, -75],
    [44, -80, 6.5, 'stone', 'North gallery'],
    [0, -84],
    [-42, -82],
    [-73, -73, 5.5, 'dirt', 'West jungle'],
    [-91, -48],
    [-87, -20],
    [-95, 6],
    [-86, 32],
    [-91, 56],
    [-78, 77, 5.5, 'dirt', 'South turns'],
    [-52, 80],
    [-24, 89],
    [4, 80],
    [32, 89],
    [58, 84],
    [86, 72, 5.5, 'mud', 'Basin run'],
    [114, 65],
    [142, 58],
    [159, 40, 6, 'stone', 'East approach'],
  ],
}

/** The city's south-east corner, much compressed, with the South Gate at the
 *  origin. The real walls are about 3 km a side and the real gateway is 3.5 m
 *  wide; here it is 5.4 m so that two remorks can just squeeze through. */
export const city = {
  /** The laterite wall runs along z = 0 and x = `east`. */
  east: 150,
  wall: 8,
  /** Water between these lines, south and east of the wall. */
  south: [13, 101] as const,
  moat: [163, 213] as const,
  /** Where the East Gate and its causeway stand. */
  gate: -130,
  /** Half width of the solid causeways. */
  bank: 8.6,
  water: -1.5,
}
const angkor: Course = {
  id: 'angkor',
  name: 'Angkor Thom',
  khmer: 'អង្គរធំ', // "Angkor Thom": the great city
  blurb: 'Over the causeway of gods and demons and through the South Gate.',
  ease: 6,
  stalls: { zone: 'Village', from: 42, gap: 21 },
  gates: [[0, 0], [city.east, city.gate]],
  trunks: ['East woods'],
  pace: 1.03,
  // A December morning: a low sun in the south-east lights the outside of the
  // South and East gates.
  sun: [17, 23, 25],
  jump: 180,
  band: [905, 1],
  lobby: [[12, 2.5, 163], [2.6, 3.7, 145.3]],
  knots: [
    [0, 124, 5.8, 'stone', 'South road', 2.6],
    [0, 112],
    [0, 100, 4.7, 'stone', 'Causeway', 0.6],
    [0, 78],
    [0, 50],
    [0, 18, 2.35, 'stone', 'South Gate', 0.3],
    [0, 0],
    [0, -18, 6, 'stone', 'Royal avenue', 2.6],
    [0, -50],
    [0, -90],
    [0, -128],
    [9, -160, 5.5, 'dirt', 'East woods'],
    [34, -178],
    [61, -166],
    [78, -142],
    [104, -132],
    [130, -130, 2.35, 'dirt', 'East Gate', 0.3],
    [150, -130],
    [168, -130, 4.7, 'dirt', 'East causeway', 0.6],
    [192, -130],
    [212, -130],
    [228, -124, 5.8, 'dirt', 'Moat road', 2.6],
    [235, -106],
    [235, -60],
    [235, -10],
    [235, 40],
    [235, 78],
    [225, 108, 6.5, 'stone', 'Village'],
    [198, 124],
    [168, 126],
    [138, 142],
    [106, 144],
    [76, 160],
    [44, 168, 5.8, 'stone', 'South road'],
    [15, 172],
    [1, 158],
    [0, 140],
  ],
}

/** Ta Prohm's south-west quarter, much compressed, with the middle of the temple
 *  near the origin. The real outer wall is about 1 km by 650 m. */
export const ruin = {
  /** The laterite wall runs along x = `west` and z = `south`. */
  west: -118,
  south: 90,
  wall: 5.4,
  /** Outer faces of the gallery round the temple. */
  gallery: { west: -40, east: 34, north: -34, south: 30 },
  /** The Hall of Dancers, east of the gallery. */
  hall: { west: 58, east: 84, north: -18, south: 12 },
  /** A fig that swallowed a doorway: its roots still stand over the road. */
  arch: [-61, -10] as const,
  /** Where a falling tree took the south wall with it. */
  breach: 58,
  /** Trees over the stones: model, place, turn, size. Turn 0 faces +Z. */
  giants: [
    ['rider', -22, -34, Math.PI, 1],
    ['rider', 34, -13, Math.PI / 2, 0.98],
    ['rider', -40, 14, -Math.PI / 2, 1.04],
    ['arch', -61, -10, 2.84, 1],
    ['fallen', 47, 80, -0.9, 1],
    ['buttress', -91, -9.5, 0.3, 1],
    ['buttress', -80, 18.5, 1.4, 1.1],
    ['buttress', -100, 13, 2.2, 0.9],
    ['buttress', -48, -7, 4, 0.85],
    ['buttress', -14, -61, 0.9, 1.1],
    ['buttress', 24, -63, 2.9, 1],
    ['buttress', -56, -52, 5, 0.95],
    ['buttress', 60, -37, 1.1, 1.15],
    ['buttress', 97, 30, 3.3, 1],
    ['buttress', 88, 66, 0.2, 1.1],
    ['buttress', 43, 70, 2.5, 0.9],
    ['buttress', 72, 100, 4.4, 1],
    ['buttress', -20, 97, 5.2, 1.05],
    ['buttress', -70, 97.5, 0.7, 1],
    ['buttress', -174, 96, 1.9, 1.1],
  ] as [model: 'rider' | 'arch' | 'fallen' | 'buttress', x: number, z: number, turn: number, size: number][],
  /** A small shrine the road doubles round. */
  shrine: { west: 59, east: 72, north: 34, south: 49 },
}
const taprohm: Course = {
  id: 'taprohm',
  name: 'Ta Prohm',
  khmer: 'ប្រាសាទតាព្រហ្ម', // "Prasat Ta Prohm": Ta Prohm temple
  blurb: 'Mud, blind corners and giant roots among the ruined galleries.',
  ease: 5,
  stalls: { zone: 'Market', from: 8, gap: 17 },
  gates: [[ruin.west, 0], [...ruin.arch], [ruin.breach, ruin.south]],
  trunks: ['South road'],
  // Two gates and few places to pass: a driver behind loses more here.
  pace: 0.96,
  // A June afternoon: the sun stands in the north-west, lights the front of the
  // West Gate and rakes along the north gallery.
  sun: [-20, 25, -16],
  jump: 224,
  band: [140, 1],
  knots: [
    [14, 113, 5.6, 'dirt', 'South road', 2.6],
    [-14, 111],
    [-40, 117],
    [-66, 109],
    [-94, 116],
    [-124, 115],
    [-149, 104],
    [-161, 82, 6.2, 'stone', 'Market', 2.6],
    [-161, 52],
    [-161, 24, 5.2, 'dirt', 'Gate road', 2],
    [-153, 6],
    [-138, 0, 2.35, 'dirt', 'West Gate', 0.3],
    [-128, 0],
    [-118, 0],
    [-108, 0.2],
    [-100, 2.4, 4.4, 'dirt', 'Forest walk', 2],
    [-87, 7.5],
    [-73, 6],
    [-66, -0.5, 2.9, 'mud', 'Root gate', 0.5],
    [-61, -10],
    [-59, -22, 4.2, 'mud', 'North gallery', 1],
    [-50, -42],
    [-31, -51],
    [-8, -46],
    [14, -51],
    [34, -47, 3.7, 'stone', "Dancers' court", 0.9],
    [45, -33],
    [45, -14],
    [46, 4],
    [55, 18],
    [70, 21, 4.4, 'dirt', 'East terrace', 1.6],
    [83, 32],
    [83, 49],
    [70, 61, 3.6, 'mud', 'Broken wall', 0.8],
    [60, 74],
    [58, 91],
    [52, 106, 5.6, 'dirt', 'South road', 2.6],
    [36, 114],
  ],
}
export const courses = { bayon, angkor, taprohm }
