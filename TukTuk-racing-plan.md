# Angkor tuk-tuk racing game: plan

22 December 2026, updated 23 December. Phases 0 to 3 and the first track of phase 4 are built; see the [README](README.md).

## 1. The idea

An arcade racer in the browser. You drive a Cambodian *remork* (a motorbike pulling a two-wheeled passenger carriage) around the temples of Angkor and through the jungle between them. Races are short, the handling is loose and funny, and the setting is modelled with the care of the Bayon project.

**The hook is the trailer.** A remork is articulated, unlike the one-piece Thai tuk-tuk. The carriage swings wide in corners, can be flicked into a drift, and can jackknife if you overdo it. Few racing games handle this way.

**The second hook is the passengers.** Tourists in the back lean, cheer, hold their hats and lose patience. Smooth, fast driving fills a tip meter, which is spent as boost. Clipping a wall empties it.

### Ground rules for the setting

Angkor is a living religious site.

- Routes go around the temples and through road gates, never through sanctuaries.
- Carvings cannot be broken, and monks and pedestrians are never targets. People step clear before contact.
- Obstacles come from the road: roots, puddles, market baskets, chickens, sandbags, other remorks.

## 2. What Bayon gives us

I read the source and measured the current build on your M1 Pro (Chrome, 1440 × 900).

| Measured | Bayon today | Proposed game budget |
| --- | --- | --- |
| Triangles drawn per frame | 20.2 M (east esplanade) | 1.5 M or less |
| Draw calls per frame | about 1,370 | 250 or less |
| Frame time | 26 ms (about 38 fps) | under 16.7 ms (60 fps) |
| Load time from disk | 22.6 s | under 5 s to the menu |
| Download | 132 MB, one file | about 15 MB to start, tracks on demand |

The 2026 temple alone is about 17.1 M triangles. Tower 18 has 1.02 M and one walkable tree averages 25 k. That detail suits someone standing at a wall. At racing speed, from 15 m away, almost none of it is visible.

**So we reuse Bayon as the source of the assets, not as the engine.** Its generators already run in plain Node, so a build step can run them, simplify the result and save light game models.

| Bayon part | Use in the game |
| --- | --- |
| Temple generators (`temple`, `gopuras`, `corners`, `lotusStudies`) | Export, simplify to 3 detail levels, bake carving into normal maps |
| Baked sky visibility (`occlusion.mjs`) | Keep the technique; it gives stone its depth at almost no runtime cost |
| Causeway, naga rails, lions, Garuda (`causeway`, `guardians`) | Trackside landmarks and barriers |
| Trees and wind (`forest`, `plants`) | Keep the look and the wind shader; add light versions and flat distant trees |
| Parasols, stalls, fruit (`parasol`, `stalls`, `fruit`) | Market chicane, almost as is |
| Characters (`people`, `figure`, `gait`) | Spectators and passengers, simplified, with new seated poses |
| Sky, light, stone palette (`landscape`, `stonePalette`) | Direct reuse for a consistent look |
| Sound synthesis (`sound`) | Birds and bells; engine sound is new |
| c. 1200 / 2026 switch | A later feature, see section 6 |
| Navigation and walking code | Not reusable; driving needs its own |

## 3. Tracks

**Track 1: Bayon Ring.** A loop around the outside of the temple, passing the east end of the causeway. From the model's footprint this is roughly 760 m, or about 48 s a lap at 16 m/s (58 km/h). Three laps make a race of around two and a half minutes. It uses what you have already modelled, so it is the right first track.

1. Start on the east side, facing the face towers
2. Market chicane between parasols
3. Fast sweep along the north gallery wall
4. Jungle section on dirt and roots behind the west gate
5. Tight southern corners under the trees
6. Muddy run past the basins, back to the line

**Later tracks**, each adding one new landmark and one new driving idea:

| Track | New landmark | Driving idea |
| --- | --- | --- |
| Angkor Thom | South Gate and its causeway of gods and demons | Long straights, one narrow gate |
| Ta Prohm | Giant roots over ruined walls | Technical, low grip, blind corners |
| Angkor Wat at dawn | Moat and five towers | Wide, fast, reflections |

Layouts are inspired by the real roads but compressed. Real distances (Angkor Thom's walls are about 3 km a side) would leave long empty stretches.

## 4. Driving model

- **Custom arcade physics, no physics engine at first.** Bike and trailer are two linked bodies on a height map, updated at a fixed 120 Hz. This is easier to tune for fun and gives repeatable ghost laps.
- **Controls:** steer, throttle, brake/reverse, drift, boost. Keyboard and gamepad first.
- **Surfaces:** stone, dirt, mud and grass differ in grip, speed, dust and sound.
- **Collisions:** simple walls along the track edge, circles for tree trunks. You glance off and lose speed, and never stop dead.
- **Camera:** chase view that widens with speed and looks into the corner, plus a passenger-seat view.
- **Rivals:** 5 AI drivers following the racing line with their own habits, and mild catch-up.

## 5. Technical approach

- Vite, TypeScript and Three.js, in a new project separate from Bayon.
- **WebGL 2 renderer first.** Bayon's stone, leaf and cloth shaders patch GLSL directly and would need rewriting for Three.js's WebGPU renderer.
- **Track as data:** one curve with width, banking and surface. Road mesh, walls, AI line, lap checks, minimap and tree placement all derive from it.
- **Asset step:** Bayon generators → simplify (meshoptimizer) → bake → compressed glTF and KTX2 textures.
- **Jungle:** detailed trees within about 25 m, light ones to 80 m, flat images beyond, all instanced in chunks.
- **Shadows:** baked for the scenery, real-time only near the vehicles.
- **Checks:** automated tests for lap logic and physics repeatability, plus a frame-budget test on every build.

## 6. Phases

Each phase ends with something playable and a decision.

| Phase | Build | Move on when |
| --- | --- | --- |
| 0. Greybox | Remork made of boxes on a flat Bayon Ring, drift, boost, lap timer | Driving alone is fun for ten laps |
| 1. Asset test | One gopura, one face tower and 200 trees through the asset step | It still looks like Bayon and meets the budget |
| 2. Vertical slice | Bayon Ring fully dressed, modelled remork, passengers, sound, time trial with ghost | You would show it to a stranger |
| 3. Race | 5 rivals, tip meter, menus, results, gamepad | A full race works start to finish |
| 4. Expansion | Angkor Thom, then Ta Prohm, then Angkor Wat | One track at a time |
| 5. Extras | Mobile controls, custom remorks, c. 1200 mode | Optional |

**Phase 1 result (22 December 2026):** passed on both counts. The busiest frame of a lap has 455,000 triangles and 148 draw calls, shadows included. Download is the tight limit: good stone colour needs about 3.8 MB per unique building, so the start download (now about 10 MB) has room for one or two more. Later buildings should share textures or load per track.

**Phase 2 result (22 December 2026):** built. The whole temple is now one 7 MB file, because the sun is fixed and the player stays on the road: only visible stone is kept, with the light already in its colours. That replaces the 3.8 MB per building of phase 1 and leaves the start download at about 11 MB. The busiest place on the track has 1.27 million triangles and 228 draw calls, shadows included, plus about 16 for the ghost. Five full-detail rivals would not fit in the 250 draw-call limit, so phase 3 needs a simplified remork for the others. Whether you would show it to a stranger is for you to judge.

**Phase 3 result (22 December 2026):** a full race works from the start screen to the results. The rivals share one simplified remork (17,000 triangles, against 57,000 for the player's), drawn in about ten calls for all five. With the whole pack in view, the busiest place has 1.43 million triangles and 240 draw calls, so this track is full: later tracks need lighter scenery or fewer rivals. Level balance was set with simulated races and still needs a person to judge it. The gamepad was checked with a simulated one only.

**Music (23 December 2026):** races play Khmer boxing music, and a band plays beside the north gallery. Both are public-domain (CC0) recordings and add 1.2 MB. The busiest place on the track is unchanged. Rock from the 1960s needs permission from its owners before the game can include it.

**Phase 4, Angkor Thom (23 December 2026):** built. The track is 1,046 m, about 53 s a lap for a tidy driver, and is chosen from the start screen. Only the chosen track's scenery is loaded. Its buildings add 2.8 MB, because both gates share one texture. With the whole pack in view, the busiest place has 1.17 million triangles and 193 draw calls; joining the parts of the start banner also brought Bayon Ring down from 240 to 182. In simulated races a tidy driver wins on Gentle, wins by under a second on Fair and comes fifth on Fierce. The single file that opens from disk holds both tracks and is now 21 MB, so a published version should load each track's files separately.

**Remorks, second version (23 December 2026):** rebuilt after photographs of real Siem Reap remorks, for the player and the rivals: worn enamel, sagging canvas, creased vinyl, turned wooden armrests, red dust and soft shade in the corners. With the whole pack in view the busiest frame is 1.49 million triangles and 174 draw calls on Bayon Ring, and 1.23 million and 185 on Angkor Thom. Bayon Ring is now almost at the 1.5 million limit, so anything added there needs something removed.

**Riders, second version (23 December 2026):** the driver and passengers, yours and the rivals', were sculpted again with full-size faces, fingers, folded clothes, hats and a krama, and arms that bend at the elbow. They cast lighter shadow shapes, so Bayon Ring stays at 1.50 million triangles and 196 draw calls at its busiest.

**Fruit (23 December 2026):** passengers throw fruit in races, and the rivals throw back. In simulated races more than eight hits in ten put a rival off the road. Level balance was set by simulation and needs a person to judge it.

Phases 0 and 1 do not depend on each other. They answer the two questions that could sink the project: is it fun, and can Bayon's look survive a 13× cut in triangles?

**c. 1200 mode** is the most distinctive extra: cross a gate and the ruins become complete and freshly cut, with different shortcuts open. It roughly doubles the scenery work per track, so it waits.

## 7. Risks

| Risk | Response |
| --- | --- |
| Trailer handling is frustrating | Tune in phase 0 before any art; add automatic counter-steer |
| Faces lose their character when simplified | Test in phase 1; give the faces a larger share of the budget than plain walls |
| Jungle foliage overdraw slows the frame | Cap leaf layers, use flat distant trees early, scale resolution |
| Photo licences | Some of the relief and stone atlases use CC BY-SA photos, which require credit and may require sharing derived textures under the same licence. Prefer your own generated textures; check before any commercial release |
| Scope | Track 1 must be good before track 2 starts |

## 8. Assumptions to confirm

| Choice | Default in this plan | Alternative |
| --- | --- | --- |
| Vehicle | Remork with trailer | Three-wheeled auto-rickshaw (simpler, less distinctive) |
| Look | Realistic scenery, playful driving | Fully stylised, low-poly |
| Period | 2026 | c. 1200 from the start |
| Platform | Desktop browser | Mobile from day one (much tighter budget) |
| Players | Solo against AI and ghosts | Online multiplayer (a large addition) |

**Phase 4, Ta Prohm (23 December 2026):** built. The track is 730 m, about 47 s a lap for a tidy driver, and mostly dirt and mud. It runs along the outer wall, through a market and a gate with a four-faced tower, between the legs of a strangler fig, along the north gallery, between the gallery and the Hall of Dancers, round a shrine and out where a falling tree broke the wall. With the whole pack in view, the busiest place has 1.42 million triangles and 208 draw calls. In simulated races a tidy driver wins on Gentle, comes between first and third on Fair, and fifth or sixth on Fierce; throwing fruit is worth about one place on Fair and two on Fierce. As before, a person still has to judge the balance.

**Phase 5, phones (24 December 2026):** first version. Touch controls with automatic acceleration, menus and race display laid out for a phone on its side, and a lighter picture (see the README). In an imitated phone the busiest place has about 500,000 triangles, against a target of 400,000. It was checked with imitated touches in Chrome and in Safari's engine, not yet on a real phone, so speed, heat and memory there are still unknown. Next: load each track only when it is chosen, which should halve the download.

**Driver selection (26 December 2026):** built. An arcade-style screen before each race or time trial offers five invented drivers, each with their own clothes and remork colours. The choice changed only the look at first.

**Driver skills (26 December 2026):** built. Five ratings and one special skill set the drivers apart, and each has their own best laps. In simulated laps driven alone, averaged over the three tracks, the five are within 1.7% of each other. Sophak is quickest on Ta Prohm and Visoth on Angkor Thom. As before, a person still has to judge the balance.

**Insults (26 December 2026):** built. Drivers yell mild Khmer insults when overtaking, bumped or hit by fruit, with a translated speech bubble. The first synthetic voices turned out to be unintelligible and were replaced the same day by a better model, with a speech recogniser checking every clip. Recordings of real people would still be better, and a Khmer speaker should check the lines.
