// What the game runs on, and how much picture that can carry. Phones and
// tablets get touch controls and a lighter picture. For checking on another
// device: ?touch shows the controls, ?light and ?full choose the picture.
const page = typeof document === 'object' // the tests run without one
const query = new URLSearchParams(page ? location.search : '')
export const touch = query.has('touch') || (page && matchMedia('(pointer: coarse)').matches)
export const light = query.has('light') || (touch && !query.has('full'))

/** Distances in metres, sizes in pixels. */
export const detail = light
  ? {
      pixels: 1_300_000, // drawn at most, before stretching to the screen
      shadow: { size: 1024, reach: 30, ahead: 19 }, // map, half its width on the ground, how far it leads the player
      tree: { near: 7, mid: 30 }, // full mesh, light mesh; photographs beyond
      grass: { share: 0.4, reach: 34 }, // of the tufts
      plants: { share: 0.55, reach: 48 },
      closer: 0.45, // people, stalls and statues change to their light shapes this much sooner
      texture: 2048, // the widest a picture may be
    }
  : {
      pixels: 4_200_000,
      shadow: { size: 2048, reach: 48, ahead: 22 },
      tree: { near: 26, mid: 78 },
      grass: { share: 1, reach: 62 },
      plants: { share: 1, reach: 85 },
      closer: 1,
      texture: 4096,
    }
