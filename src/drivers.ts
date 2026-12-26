// The drivers a player can choose from. They are invented people, with their own
// clothes, remorks, strengths and weaknesses. src/skills.ts says what a rating is worth.
import type { Skill } from './skills'

export interface Livery {
  body: number; roof: number; inside: number; bike: number; seat: number
  line: number // the pinstripes, and the scrollwork on the tail
  petal: number
}
export interface Look {
  name: string
  about: string
  /** Shown on the driver's tile, the map and the positions. */
  color: number
  build: 'ace0' | 'ace1' // short sleeves and sandals, or rolled sleeves and shoes
  shirt: number
  cuffs?: 'plaid'
  trousers: number
  stripes?: boolean
  shoes: number
  hair: number
  cap?: number
  watch?: boolean
  face: number // place on the sheet of faces
  tan: [number, number, number]
  moustache: number
  stubble: number
  livery: Livery
  skill: Skill
  voice: Voice
}
/** One of the recorded voices, 0 to 4, and how much higher it plays. */
export interface Voice { who: number; pitch: number }
export const cast: Look[] = [
  {
    name: 'Kosal', about: 'Thirty years on these roads, and never once in a hurry.', color: 0x0d5a30,
    build: 'ace0', shirt: 0x7d6248, trousers: 0x25272c, shoes: 0x3a332d, hair: 0x4b4844, face: 0, tan: [1.08, 1.08, 1.08], moustache: 0.1, stubble: 0.3,
    livery: { body: 0x0b6b3c, roof: 0xd9a015, inside: 0x07402a, bike: 0xc48c0c, seat: 0x3a2417, line: 0xf0c23a, petal: 0xe8a81c },
    skill: { id: 'oldhand', rated: { speed: 3, pickup: 1, corners: 3, steady: 5, fruit: 3 }, special: 'Old hand', does: 'Recovers from crashes and fruit in half the time.', daze: 0.5 },
    voice: { who: 0, pitch: 0.92 },
  },
  {
    name: 'Sotheara', about: 'Greets every passenger, and overtakes with a smile.', color: 0x9ccc28,
    build: 'ace0', shirt: 0xe4dfd2, trousers: 0x9a7748, shoes: 0x22262c, hair: 0x171514, cap: 0xb59d7c, watch: true, face: 1, tan: [0.92, 0.9, 0.88], moustache: 0.9, stubble: 0.05,
    livery: { body: 0x6f9c0c, roof: 0x24262a, inside: 0x34500a, bike: 0x5b850c, seat: 0x1e1f22, line: 0xf2ecc8, petal: 0x2c56b8 },
    skill: { id: 'favourite', rated: { speed: 3, pickup: 2, corners: 3, steady: 2, fruit: 5 }, special: 'Crowd favourite', does: 'Tips fill the boost half as fast again.', tips: 1.5 },
    voice: { who: 1, pitch: 0.96 },
  },
  {
    name: 'Sophak', about: 'Knows every short cut in town. Sadly, there are none here.', color: 0x6fb4e6,
    build: 'ace1', shirt: 0x7fa9c9, trousers: 0x2b3444, shoes: 0x2a211b, hair: 0x141312, face: 2, tan: [1.12, 1.1, 1.08], moustache: 0.55, stubble: 0.55,
    livery: { body: 0x151517, roof: 0x4a4d50, inside: 0x6e4c08, bike: 0xd69a0c, seat: 0x2a2a2c, line: 0xf2b61e, petal: 0xd6780c },
    skill: { id: 'grass', rated: { speed: 2, pickup: 3, corners: 5, steady: 3, fruit: 2 }, special: 'Grass cutter', does: 'Grass hardly slows this remork.', grass: 0.3 },
    voice: { who: 2, pitch: 1 },
  },
  {
    name: 'Oddom', about: 'New to the job, and already late for the next fare.', color: 0xffcf33,
    build: 'ace1', shirt: 0x8a6536, cuffs: 'plaid', trousers: 0x3a3d42, shoes: 0x4a3524, hair: 0x100f0f, face: 3, tan: [1.05, 1.04, 1.03], moustache: 1, stubble: 1,
    livery: { body: 0xdf9a06, roof: 0x17181a, inside: 0x5e1410, bike: 0x17181a, seat: 0x8f1a14, line: 0x17181a, petal: 0xa81c14 },
    skill: { id: 'late', rated: { speed: 3, pickup: 5, corners: 3, steady: 1, fruit: 3 }, special: 'Always late', does: 'Sets off with a full tank of boost.', tank: 1 },
    voice: { who: 3, pitch: 1.06 },
  },
  {
    name: 'Visoth', about: 'Sells handbags on Mondays. Wins races the other six days.', color: 0xb06ad0,
    build: 'ace1', shirt: 0xa9c8da, trousers: 0x5c4632, stripes: true, shoes: 0xa8743a, hair: 0x211f1d, face: 0, tan: [0.98, 0.95, 0.92], moustache: 0.1, stubble: 0.55,
    livery: { body: 0x17161a, roof: 0x4c1c62, inside: 0x3a1348, bike: 0x4c1c62, seat: 0x541a3c, line: 0xf0c23a, petal: 0x9a48c0 },
    skill: { id: 'sprint', rated: { speed: 5, pickup: 3, corners: 1, steady: 3, fruit: 3 }, special: 'Long sprint', does: 'Boost lasts a third longer.', burn: 0.75 },
    voice: { who: 3, pitch: 0.95 },
  },
]
export const driverKey = 'remork.driver'
