# Remork

**[Play it in the browser](https://lucjodet.github.io/Remork/)** (computer, tablet or phone; about 25 MB to load)

A tuk-tuk racing game in the temples of Angkor, built up to the second track of phase 4 in the [game plan](TukTuk-racing-plan.md): three-lap races against five rivals at three levels, a split screen for two players, and a time trial against the ghost of your best lap, on three tracks. In a race, your passengers throw fruit at the rivals, and theirs throw back.

| Track | Length | Character |
| --- | --- | --- |
| Bayon Ring | 747 m | Around the face towers and through the jungle behind them |
| Angkor Thom | 1,046 m | Up the causeway of gods and demons, through the South Gate, out by the East Gate and back along the moat |
| Ta Prohm | 730 m | Mud, blind corners and giant roots: through a face-tower gate, between the legs of a fig, round the ruined galleries and out over a broken wall |

```bash
npm install
npm run dev
```

`npm run build` writes `dist/index.html`, a single file that opens from disk. Every push to `main` tests, builds and publishes it (`.github/workflows/pages.yml`). `npm test` checks the track, the physics, the ghost, ten autopilot laps and whole races at every level, fruit included. Add `?auto` to the address to watch the autopilot in a time trial, `?auto=race` to watch a race, or `?auto=two` to watch one on a split screen. `?track=bayon`, `?track=angkor` or `?track=taprohm` opens a track directly.

## Title and start screen

The game opens on its title, with a race that drives itself behind it (`src/attract.ts` holds the camera shots). Any key, button or tap opens the start screen; left alone for 45 seconds, that goes back to the title. Esc does the same. With reduced motion switched on in the system settings, the title keeps still. The three tiles choose the track; choosing the current one again goes on to the drivers. The logo is drawn as SVG in `index.html`.

The build puts the script at the end of the page (`vite.config.ts`), so the loading screen and its progress bar show while the rest is still downloading.

If WebGL 2 cannot start, a track fails to load or the game stops unexpectedly, **Reload game** restarts the page. Reloading ends the current race and keeps your saved records and preferences.

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Steer, accelerate, brake or reverse | Arrows or WASD | Left stick, RT, LT |
| Drift (hold while steering) | Space | A or RB |
| Trick (on the ramp or early in the air) | Space, optionally with ← or → | A or RB, optionally with left or right |
| Boost | Shift | X or B |
| Throw fruit (in a race) | F | LB |
| Passenger view | C | Y |
| Back on the road | R | View |
| Pause | Esc or P | Menu |
| Restart | Backspace | from the pause screen |
| Ghost on or off (time trial) | G | |
| Sound on or off | M | |
| Music on or off | N | |
| Handling sliders | T | |

On a phone or tablet, slide your left thumb to steer; the remork accelerates by itself. The right thumb has Throw, Boost, Brake and Drift, and can roll from one to the next. Boost fills with gold as tips come in, and Throw turns gold when a rival is in range. Phones are played sideways. A key or a gamepad hides the touch controls until the next touch.

Drifting fills the tip meter quickly and clean driving fills it slowly. Hitting things, other remorks included, and jackknifing drain it. Menus work with the arrows and Enter, a gamepad or a mouse. The best lap and its ghost are saved in the browser, only on the default handling and never from the autopilot. The same goes for your best finish at each level. Each track keeps its own records, with a best lap for each driver. Choosing another track reloads the page, because only one track's scenery is loaded at a time.

The hitch can bend up to 82°. The jackknife slider and each driver's Steady bonus respect that limit. Older settings above the limit load at 82°.

## Two players

**Two players** on the start screen splits the screen down the middle. Each player chooses a driver, not the same one twice, and four rivals fill the rest of the grid. The players start last, side by side, and can throw fruit at each other. The results come up once both have finished.

| Action | Player 1, left | Player 2, right |
| --- | --- | --- |
| Steer, accelerate, brake or reverse | WASD | Arrows |
| Drift, trick | Space | Enter |
| Boost | Left Shift | / |
| Throw fruit | F | . |
| Passenger view | C | K |
| Back on the road | R | L |

With one gamepad connected, player 2 can use it and player 1 keeps the keyboard. With two, each player has one. The keys keep working as well. Some keyboards miss a key when many are held at once; a gamepad avoids that. Restart is only on the pause screen, and two-player races do not count towards your best finishes. The mode is hidden while touch controls are in use.

Both halves draw the full picture, so a split screen costs about twice the triangles of a race alone. `Race` takes any number of players and one set of controls for each, with no drawing or keyboard in it.

## Jumps

Follow the gold chevron on the map to the red ramp. There’s one per lap, in the North gallery on Bayon Ring, on Royal avenue in Angkor Thom and in the Market at Ta Prohm. Drive up the middle at speed for more airtime, or pass alongside it.

Tap Drift on the ramp or early in the jump. On touchscreens the button changes to **Trick**. Use no steering for a **backflip**, left for a **whip** or right for a **barrel roll**. Release Drift to steer in the air. Each jump allows one trick. Land both the bike and carriage on the road without a hard knock or fruit hit to earn a $0.75 tip and a quarter tank of boost. Sotheara earns half as much again.

## Drivers

**Race** and **Time trial** first ask who drives: Kosal, Sotheara, Sophak, Oddom, Visoth or Samma. Left and right choose, Enter starts; with a mouse or a thumb, a second tap on the same portrait starts too. The game remembers the choice. The six are invented people, each with strengths, weaknesses and one special skill:

| Driver | Speed | Pickup | Corners | Steady | Fruit | Special skill |
| --- | --- | --- | --- | --- | --- | --- |
| Kosal | 3 | 1 | 3 | 5 | 3 | Old hand: recovers from crashes and fruit in half the time |
| Sotheara | 3 | 2 | 3 | 2 | 5 | Crowd favourite: tips fill the boost half as fast again |
| Sophak | 2 | 3 | 5 | 3 | 2 | Grass cutter: grass hardly slows the remork |
| Oddom | 3 | 5 | 3 | 1 | 3 | Always late: sets off with a full tank of boost |
| Visoth | 5 | 3 | 1 | 3 | 3 | Long sprint: boost lasts a third longer |
| Samma | 2 | 4 | 3 | 5 | 1 | No carriage: nothing to jackknife, and it fits through small gaps |

Samma is a baby in a motorised stroller instead of a remork. `src/stroller.ts` builds the stroller. `npm run bake:samma` sculpts the baby (`tools/bake/samma.ts`, into `src/assets/samma.glb`) and wraps the face from `photos/samma.jpg` round the head; it takes under a minute and needs neither Chrome nor Bayon. Run it after changing Samma's clothes or hair in `src/drivers.ts`. `single` on the driver's skill tells the physics that nothing is towed: the stroller is shorter and narrower, and a lower target. Samma throws the fruit, and C shows the road from the seat.

A rating of 3 is the standard remork. Steady is how firmly the carriage follows and how far it may swing before it folds; Fruit is the number in the basket at the start and how well the passengers aim. Everyone has 15 points. `src/skills.ts` turns ratings into handling, on top of the values in the tuning panel, so the bars on the screen are the real thing. Rivals keep their own habits. Each driver has a best lap and a ghost on every track; the best finish at each level is shared. `TRACK=taprohm npx vitest run --dir tools skills --silent=false` prints lap times and races for everyone after a change.

`src/drivers.ts` holds their ratings, clothes, hair colour and the colours of their remorks. `src/people.ts` dresses them and `src/vehicle.ts` repaints the remork, so a new driver on a remork needs only a new head. `npm run bake:heads` sculpts the five adults' heads (`tools/bake/heads.ts`, into `src/assets/heads.glb`), wraps Bayon's generated portraits of nobody real round them and combs their hair; it takes under a minute and needs Bayon but not Chrome. Run it after changing a hair colour. The faces in the game are therefore not quite those on the tiles. `npm run bake:party` does the same for the rivals and passengers (`src/assets/party.glb`): five men and four women, mixed from the same portraits, on three heads. `npm run bake:portraits` replaces every portrait on the tiles (`src/assets/drivers.webp`) with pictures of the game's own models.

`npm run preview:photos` (Mac only) makes portraits from the images in `photos/`, named after the drivers, and writes `photos/portraits.webp` for previewing in `npm run dev`. Copying it to `src/assets/drivers.webp` updates the portraits in the built game as well. Publishing photographs of people needs a licence and their consent. `photos/samma.jpg` is a generated picture of nobody real.

## Phones

Phones and tablets draw a lighter picture: fewer pixels, a smaller shadow map, nearer changes to simple trees, less grass, plain stone blocks, textures at half size and the rivals' simpler remork for the player. `src/device.ts` holds all of these numbers. If frames still come too slowly, the game lowers its sharpness in steps, and takes the last step back if it did not help. The busiest places draw 400,000 to 500,000 triangles, against 1.2 to 1.5 million on a computer.

To try it on a computer, add `?touch` to the address for both the controls and the lighter picture, or `?light` for the picture alone. `?full` gives a phone the computer's picture.

## Fruit

Press F and a passenger throws a mango, a dragon fruit or a coconut at the nearest rival up to 30 m ahead, or up to 15 m behind if nobody is ahead. The rival with the gold name tag is the next target. Throws lead the target but do not follow it, so a change of line dodges them. A hit pulls the bars towards the nearer edge of the road until the rival is on the grass, and earns you $0.50 and some boost. You start with one for each point of the driver's Fruit rating, from two to five, and carry up to five; every stall you pass hands up one more. Nobody throws in the first three seconds or at anyone who was just hit, and spectators and monks are never targets.

The rules are in `src/fruit.ts` and `src/race.ts`; how often rivals throw (`throws`) and how far they miss by (`wild`) are set per level in `src/rivals.ts`. `npx vitest run --dir tools balance --silent=false` prints how much throwing is worth.

## Rivals

The five rivals drive the same physics as you, through the same controls. `src/rivals.ts` holds their habits and the three levels: `pace` sets the speed of everyone at a level and `chase` how much they ease off in front of you or push from behind. As a guide from six to ten simulated races per level and track, a tidy driver who never drifts, boosts or throws wins Gentle on every track. On Fair they usually win on Angkor Thom, come between first and third on Ta Prohm and between first and fifth on Bayon Ring; throwing fruit wins most of those races. On Fierce they come fifth or sixth on Ta Prohm, or about fourth with fruit. On Fierce they also come fifth or sixth on Bayon Ring and third to sixth on Angkor Thom. `npx vitest run --dir tools race --silent=false` prints a race at each level after a change.

## Assets

`npm run bake` rebuilds `src/assets/` from the Bayon project (about three minutes; needs Chrome). Add `temple`, `gates`, `giants`, `taprohm`, `roots`, `vista`, `crowd`, `riders` or `trees` to rebuild only that. It only reads Bayon, from `~/Code/Bayon/outputs/Bayon` or the folder in `BAYON`. `npm run compare -- <folder>` writes side-by-side sheets of the trees.

| File | Contents | Triangles | Size |
| --- | --- | --- | --- |
| `temple.glb` | The whole temple as seen from the road | 17.1 million → 294,000 | 7.0 MB |
| `gates.glb` | Angkor Thom's South and East Gates | 1.8 million → 92,000 | 2.7 MB |
| `giants.glb` | A squatting body and four heads for the causeway, at two distances | 1,700 and 420 a body, 1,300 and 260 a head | 0.1 MB |
| `taprohm.glb` | Ta Prohm's gate, galleries, towers, Hall of Dancers and shrine | 3.0 million → 203,000 | 6.0 MB |
| `roots.glb` | Four great trees with their roots, at two distances | 3,600 to 19,000, and 800 to 4,000 | 0.4 MB |
| `vista.webp` | Bayon from afar, for the end of the avenue | | 0.03 MB |
| `trees.glb` | Five trees at three distances | about 26,000 → 7,000, 800 and 2 each | 1.6 MB |
| `riders.glb` | The rivals' driver, two bodies for the player's five adult drivers and two passengers, with bending arms and hats but no heads, at two distances and a shadow shape | about 12,000, 3,500 and 700 each | 0.8 MB |
| `party.glb` | Heads for the rivals, the passengers and everyone beside the road, with nine faces and two monks', at two distances and a shadow shape | about 8,000, 1,700 and 200 each | 1.1 MB |
| `crowd.glb` | Bodies for four spectators, a monk and two sellers, at two distances. The stalls and the band's shelter are built in code (`src/stalls.ts`, `src/band.ts`) | about 6,000 and 1,000 each | 0.6 MB |
| `heads.glb` | The five adult drivers' heads and hair, at two distances and a shadow shape | about 12,000, 2,800 and 480 each, plus hair | 2.3 MB |
| `samma.glb` | Samma, in movable pieces at three levels of detail | see the bake log | 0.7 MB |
| `sky.jpg`, `leaves.webp` | Bayon's sky and undergrowth | | 0.5 MB |
| `boxing.m4a`, `band.m4a` | Race music and the roadside band | | 1.2 MB |
| `shouts.m4a` | Eight insults in five voices | | 0.2 MB |

**Temple.** The sun never moves and the player never leaves the road, so the bake keeps only what the road can see, sharpest where the road is closest, and stores Bayon's sunlight and shadows in the colours. Each track has its own sun direction in `src/courses.ts`, shared with the game's live lights: change it and that track's buildings need a new bake.

**Angkor Thom.** The gates use Bayon's stone blocks, carvings and face portraits, arranged after photographs of the real ones. The giants are new sculptures (`tools/bake/sculpt.ts`, `giants.ts`): gods on the left as you arrive, demons on the right, 54 a side, some without heads and some with paler replacements. The corner of the city is compressed, and the gateways are 5.4 m wide instead of 3.5 m so that two remorks can pass.

**Ta Prohm.** The ruins are built from Bayon's blocks and carvings (`tools/bake/taprohm.ts`), with walls that have come down where trees grew. The plan is a compressed version of the temple's south-west quarter, and which stones have fallen is invented. The roots are sculpted (`tools/bake/roots.ts`): each strand follows the vault, wall and ground it grows over. The fig that arches over the road is invented too, after the real ones that hold doorways in their roots. The trees shade the stones while those are photographed, so moving a tree in `src/courses.ts` needs a new `taprohm` bake.

**Remorks.** They are modelled in code after photographs of real ones, and use no image files. `src/surface.ts` gives each material its wear and lays red dust where it would settle; at load it also works out how much light reaches each corner. The number plate is invented.

**Music.** Races play Khmer boxing music, whose drums come in on "Go!" and which runs a little faster on the last lap. A band plays beside the north gallery, and the race music gives way to it as you pass. `npm run bake:music` cuts and loops both from the originals in `tools/bake/music/` (needs a Mac) and writes the loop points to `src/music.json`.

**Insults.** Drivers yell at each other in Khmer when they overtake, get bumped or are hit by fruit, at most once every six seconds, with a speech bubble that translates. The words are in `src/insults.json`. The voices are synthetic: `tools/bake/shouts/shouts.py` has the Khmer voice model VoxPocket shout each line many times in five designed voices, lets a separate speech recogniser write down what it hears, and keeps only the clips that come back exactly right; a driver never yells a line their voice has no clip for. That checks the words, not how natural they sound: a Khmer speaker has not checked them. M turns them off with the rest of the sound; the bubbles stay.

Everything else is made in code: road, water, moat, laterite walls, rails, grass, start gate, remork, the band and its instruments, and all other sound.

## Licences

This repository does not specify a licence for the game’s source code. The following credits and licences cover the named assets.

The temple's textures adapt 181 Creative Commons photographs by 23 people, listed in the game under **Credits** and in `src/credits.json`. Keep that list with any copy you share. The adapted textures carry CC BY-SA 4.0.

Both recordings were uploaded as CC0 (public domain): [Kun Khmer fight music](https://commons.wikimedia.org/wiki/File:Kun_Khmer_fight_music.wav) by Kke802 on Wikimedia Commons, and [musicians near Neak Pean temple](https://freesound.org/people/rucisko/sounds/469546/) by rucisko on Freesound. The musicians are not named. The boxing track's page says little about its origin, and it has not been confirmed with the uploader.

The drivers' shouts (`shouts.m4a`) were made with [VoxPocket](https://huggingface.co/muyleanging/VoxPocket-TTS-Khmer) by Ing Muyleang (Apache 2.0), built on VoxCPM by OpenBMB. The voices were designed from descriptions and are nobody's in particular.

## Source

| File | Responsibility |
| --- | --- |
| `src/courses.ts` | The tracks as data: control points, surfaces, sun, obstacles, rival pace |
| `src/track.ts` | The chosen track's centre line, walls and obstacles. Everything else derives from this |
| `src/jump.ts`, `src/ramp.ts` | Takeoff, airtime, tricks and the painted ramp |
| `src/remork.ts` | Bike, carriage and collisions, stepped at 120 Hz with no rendering code |
| `src/tuning.ts` | Handling sliders, default values and the hitch limit |
| `src/race.ts`, `src/rivals.ts`, `src/line.ts` | Start, positions, finish and tips; how rivals drive; the racing line |
| `src/laps.ts`, `src/ghost.ts`, `src/autopilot.ts` | Timing and splits; recording and replaying the best lap; a simple driver |
| `src/fruit.ts`, `src/orchard.ts` | Who gets fruit thrown at them, how it flies and what it does; how it looks |
| `src/drivers.ts`, `src/skills.ts` | The six drivers to choose from: names, clothes, paint and ratings; what a rating is worth |
| `src/people.ts` | The riders: skin, cloth and straw, bending arms, throwing |
| `src/vehicle.ts`, `src/workshop.ts` | The remork; the kit that builds its parts |
| `src/stroller.ts` | Samma's stroller, and how Samma moves |
| `src/surface.ts` | What the remorks are made of: enamel, canvas, vinyl, steel, wood and rubber, with wear, dust and shade |
| `src/fleet.ts` | All five rivals in about a dozen draw calls |
| `src/sound.ts` | Synthesised effects and independent loading of race music, roadside band and voices |
| `src/banter.ts` | Who yells which insult at whom, and when |
| `src/attract.ts` | The camera shots of the race behind the title |
| `src/band.ts` | The roadside band and its shelter |
| `src/effects.ts` | Dust and tyre marks |
| `src/scenery.ts` | Where trees, stalls and spectators stand |
| `src/ground.ts`, `src/rails.ts`, `src/gate.ts`, `src/water.ts`, `src/undergrowth.ts` | Road and grass; balustrades; start gate; basins; plants |
| `src/causeway.ts`, `src/moat.ts` | Angkor Thom's giants, serpents and city wall; its moat, banks and causeways |
| `src/ruins.ts` | Ta Prohm's laterite walls, fallen blocks and giant trees |
| `src/look.ts`, `src/library.ts`, `src/sun.ts` | Light, sky and fog; asset loading; sun direction |
| `src/jungle.ts`, `src/roadside.ts` | Trees, stalls and people, with detail by distance |
| `src/device.ts`, `src/touch.ts` | Which picture a device gets; steering and buttons for thumbs |
| `src/block.ts` | One stone block, rounded on computers and plain on phones |
| `src/hud.ts` | Everything written over the picture, once for each player |
| `src/main.ts` | Game setup, race and menu transitions, rendering and error recovery |
| `src/loop.ts` | Fixed physics steps, frame timing and adaptive resolution |
| `src/camera.ts`, `src/minimap.ts` | Camera views for each player and the shared map |
| `src/records.ts`, `src/storage.ts` | Best finishes, personal bests, ghosts and saved preferences |
| `src/controls.ts`, `src/menu.ts`, `src/panel.ts`, `src/credits.ts` | Input, screens, sliders and credits |
| `tools/bake/` | Asset step |
| `tools/telemetry.test.ts` | Prints handling traces and compares driving styles |

To see the telemetry: `npx vitest run --dir tools --silent=false --reporter=verbose`
