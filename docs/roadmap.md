# nekomu implementation roadmap

First published December 16, 2026 · [Simulator guide](../README.md) · [Motion studies](motion-notes.md) · [Developer guide](development.md)

R01–R28 are complete. See [Room size and distance between cats](#room-size-and-distance-between-cats) for ways to try the features, [contact and movement checks](development.md#contact-and-movement-checks) for measurements and [visits between homes](visits.md) for current online features and proposed extensions.

## Goals and background

This plan takes the qualities identified in [a comment about the ideal cat simulator](https://x.com/koguGameDev/status/2133013230612295826) and works them into the architecture of `nekomu` in stages.

The focus is on the gestures, independence and endearing habits of companion cats. This world leaves out aging, illness, death and the unpleasant aspects of waste.

---

## Status

| ID | Feature | Phase | Feasibility | Status | Main files |
| --- | --- | --- | --- | --- | --- |
| R01 | Loaf and side sit | Phase 1 | High | Complete | `rest.js`, `pose.js`, `behavior.js`, `index.html`, `ui.js` |
| R02 | Forward stretch, upward stretch and yawn | Phase 1 | High | Complete | `pose.js`, `behavior.js`, `objects.js`, `ui.js` |
| R03 | Tracking, narrowed eyes, staring into space and flehmen | Phase 1 | High | Complete | `gaze.js`, `pose.js`, `behavior.js`, `bundle.mjs` |
| R04 | Looking down from a height, swinging and flicking the tail | Phase 1 | High | Complete | `tower.js`, `pose.js`, `behavior.js` |
| R05 | Hunger, affection, play, sleepiness and curiosity | Phase 2 | High | Complete | `needs.js`, `behavior.js`, `bundle.mjs` |
| R06 | Different responses to people and cats | Phase 2 | Medium to high | Complete | `social.js`, `behavior.js`, `pose.js`, `audio.js` |
| R07 | Gathering in groups and around someone with food | Phase 2 | Medium to high | Complete | `social.js`, `behavior.js` |
| R08 | Seeking height and enclosed spaces | Phase 2 | High | Complete | `needs.js`, `behavior.js` |
| R09 | Pressing the head into a petting hand | Phase 3 | Medium | Complete | `hand.js`, `pose.js`, `behavior.js`, `ui.js`, `replay.js` |
| R10 | Catching or holding down a hand with a paw | Phase 3 | Medium | Complete | `hand.js`, `pose.js`, `behavior.js` |
| R11 | Figure-eight rubbing | Phase 3 | Medium | Complete | `nuisance.js`, `behavior.js`, `pose.js`, `gaze.js` |
| R12 | Getting in the way and interrupting work | Phase 3 | Medium | Complete | `nuisance.js`, `behavior.js`, `rest.js`, `replay.js` |
| R13 | Finding scents and triggering flehmen | Phase 4 | High | Complete | `litter.js`, `behavior.js`, `gaze.js` |
| R14 | Litter box routine with a solemn face | Phase 4 | Medium | Complete | `litter.js`, `pose.js`, `behavior.js`, `travel.js` |
| R15 | Sudden calls with Web Audio and mouth and throat movement | Phase 4 | Medium | Complete | `audio.js`, `pose.js`, `behavior.js`, `gaze.js`, `index.html`, `ui.js` |
| R16 | Vertex shader fur response to petting | Phase 5 | Low / research | Complete | `furfx.js`, `skin.js`, `pose.js`, `behavior.js` |
| R17 | Drifting hair particles | Phase 5 | Medium | Complete | `shed.js`, `behavior.js`, `replay.js`, `bundle.mjs` |
| R18 | Flattened fur and recovery after sleep | Phase 5 | Low / research | Complete | `furfx.js`, `skin.js`, `pose.js`, `behavior.js` |
| R19 | Time and weather, sun angle, clouds, rain, drops and lightning | Phase 6 | High | Complete | `sky.js`, `room.js`, `index.html`, `ui.js` |
| R20 | Following a patch of sun to nap | Phase 6 | High | Complete | `climate.js`, `needs.js`, `behavior.js` |
| R21 | Moving away from cold windows and changing sleep poses | Phase 6 | High | Complete | `climate.js`, `behavior.js` |
| R22 | Individual responses to thunder, hiding and cautious return | Phase 6 | Medium | Complete | `climate.js`, `pose.js`, `behavior.js`, `sky.js` |
| R23 | Dawn and dusk activity, birds, raindrops and the night sky | Phase 6 | High | Complete | `window.js`, `needs.js`, `gaze.js`, `pose.js` |
| R24 | A larger room in Arrange room | Layout | Medium | Complete | `room-size.js`, `room.js`, `layout.js`, `decorate.js` |
| R25 | Carpet, tatami room and garden | Layout | High | Complete | `finish.js`, `garden.js`, `furnishings.js`, `decorate.js`, `climate.js`, `sky.js` |
| R26 | Running through a tunnel, peeking out, climbing on top and snuggling inside | Furniture and play | Medium | Complete | `tunnel.js`, `tunnel-rest.js`, `layout.js`, `behavior.js`, `pose.js`, `clips.js` |
| R27 | Sleeping in close contact | Social motion | Medium | Complete | `social.js`, `pass.js`, `nuisance.js` |
| R28 | From swatting to wrestling | Social motion | High | Complete | `wrestle.js`, `behavior.js`, `objects.js`, `pose.js` |

---

## Room size and distance between cats

Two cats can spend the day racing from one end of a large room to the other, then choose the same corner to sleep pressed together. Seeing how much space each cat wants makes rearranging the room more rewarding. All of the following work offline. The numbers identify features independently of implementation order.

In Replay, find R26 under Play and R27 and R28 under Pair. The finishes in R25 and tunnel in R26 work in both room sizes from R24.

### R24 Room for a full run

Large (9.6 m × 8.0 m) joins Standard (6.6 m × 5.6 m). Cats and furniture keep their size. The default large layout leaves room behind the sofa and a straight run of about 8.4 m across the center.

- Rendering, walkable areas, camera and editor plan share one definition of dimensions and fixed locations such as the window, cat door and wall steps. Destinations extend into the extra floor space. Time allowances for distant beds include detours.
- Each size remembers its layout. Earlier saves open in Standard. We moved the bed into a far corner of Large and verified both layouts after switching sizes and round trips from door to bed.

### R25 Carpet, tatami and garden

Arrange room offers Wood, Carpet, Tatami and Garden. The tatami room follows mat orientation for weave and edging, with a wood-framed glass window for watching birds and rain. An indigo floor cushion takes the bed’s place.

- The hall side has two shoji screens with lower wood panels in Standard and four in Large. An indigo split curtain swings with the direction of travel through the cat entrance.
- Following [Yoshihara Woodworks’ sliding door cross section](https://yoshiharawoodworks.com/wp-content/uploads/2026/01/50590fa49c15d1e049d5fad6aca0ebaa.pdf), the screens are 33 mm thick, track centers 38 mm apart and stile overlap 30 mm. As in [Oyama Kenko’s installation](https://www.ooyamano-ie.jp/blog/5571), viewed from inside, the right screen of two or the center pair of four sits closest.
- Following the [Yokohama Skills and Culture Center guide](https://gibun.jp/gibun/takumi/job/tatami.html), the traditional festive layout avoids four corners meeting at one point. Standard uses 21 mats and Large 40. Only long edges have borders.
- Cats climb, leap at the screens or punch a line of holes along the bottom row. The lattice remains intact. Each screen starts repairing itself 2–3 room minutes after its first tear.
- Walking along the sill, a cat sweeps sideways with the nearer paw. With an open path it can target every lower pane, varying pace, windup, hesitation and pauses to inspect the damage.
- Damage includes pinholes, radial tears, three claw marks, hanging flaps and diagonal slits. A nose-first breach leaves a hole large enough to put a head through and look around.
- Changing only the finish preserves furniture and rug positions, orientations and ongoing actions. All floors share a height. Scratch marks match the material.
- Styles & colors controls sofa color, shelf and floor woods, and shades of carpet, tatami and grass. Swap shelves and mats in place. Indoors the defaults are a bookshelf and laptop, outdoors a plant shelf and picnic blanket. Top heights and sitting points on mats stay consistent.
- In the garden a level veranda leads to a lawn surrounded by flowers and a wooden fence. Sun direction and shadows from fence and furniture determine sunny spots. Rain sends lounging cats back to a free patch of veranda. Player directions take priority over shelter.

### R26 Cat tunnel

A cat peers in and ducks, leaving only the tail in view. A face appears at the other end, meets the eyes of a waiting cat and bursts out.

- Place one straight tunnel, move it and rotate in 90° steps. Keep both ends clear for entry and the side clear for jumping. Older saves start without a tunnel.
- One cat runs through at a time and backs up on meeting another at the exit. An ambusher outside can aim for a face or tail.
- Cats look through the center opening, sometimes ducking and reappearing. A cat jumping on top lands just before or beyond the hole.
- In Nap together, cats enter opposite ends and face the same way, cheek to cheek. In Squeeze in, a third taps a tail from outside and slips between them to sleep.
- A dive rolls the tube a little before it returns. With a cat on top it stays put and the fabric sinks underfoot.

### R27 Sleeping shoulder to shoulder or back to back

A friend circles behind a cat curled up on the floor and settles back to back. The first cat keeps its orientation and sleep duration. If it lies stretched out or has little room behind, the newcomer rests in nearby free space.

[Choosing a spot](../src/social.js) accounts for both builds and the width of curled backs. Only this pair gets adjusted [contact separation](../src/pass.js). See [contact and movement checks](development.md#contact-and-movement-checks) for surface measurements, recall and waking.

### R28 From swatting to wrestling

Komugi and Kuro stare each other down, trade a few blows and close the gap. Paws hook over shoulders. One cat rolls sideways and kicks back. They spring apart and stare again. The stillness after the burst of speed gives it much of its force.

- Incompatible cats sometimes progress from spontaneous swats to wrestling when there is floor space. Starting with Spar always progresses under those conditions. Food disputes start when another face crowds a feeding cat’s nose. Cats threaten, swat a cheek or shoulder each other aside. The one left at the dish keeps eating. Disputes on high platforms retain their earlier behavior. There are no injuries.
- Both cats share a start time and path. Release the grapple if another cat enters the landing area, on recall or on departure. See [contact checks](development.md#contact-and-movement-checks) for the criteria.

---

## From walking to rest

The first round of adjustments is complete.

- During walking the shoulder on the supporting side rises. During running the back extends from pelvis to chest in sequence.
- The hips in sitting, belly in a loaf and flank in rolling spread along the floor. Frame stepping reproduces pose and shadow.
- Sit shows the last step, descent, rise and next step. See [quantitative regression results](development.md#quantitative-regression-results) for measurement conditions.

## Display languages

The simulator supports Japanese, English, Simplified Chinese, Traditional Chinese, French, Spanish, Russian, Korean and German. The language button shows the active language by its native name even in Auto mode.

- Explicit Traditional Chinese script tags and regional settings for Taiwan, Hong Kong and Macao select Traditional Chinese, including default cat names.
- French and Spanish share romanized names with English, distinguish singular and plural counts and show dates day first. German also uses romanized names. Russian uses Cyrillic and three count forms. Korean uses Hangul.
- Switching languages preserves custom names and journal records. The README and published research notes are in English. See [UI typography](ui-design.md#1-typography-and-languages) for the font families used by each language.

## Work by phase

### Phase 1. Posture, gestures, gaze and expression

Feasibility was high. Extending the [skeleton](../src/pose.js), [rest poses](../src/rest.js) and [face, eyes and tongue](../src/face.js) directly gave the cats a more recognizable presence.

- **R01. Loaf and side sit.** From `sit` or rest, fold the front paws beneath the chest (`loaf`) or settle the hips with both hind legs to one side (`sideSit`). Offer both under Relax and during spontaneous rest.
- **R02. Stretch and yawn.** Extend `stretch` into a sequence. Reach forward with hips high, round and lift the back, then tilt the head back a little, open the mouth wide, extend the tongue and narrow the eyes. Connect the steps on waking and in manual Stretch.
- **R03. Gaze and expression.**
  - Neck, eyes and ears immediately track a crossing cat, ball or wand.
  - Repeated exposure to the same target or toy builds boredom. The eyelids half close and the gaze drifts away.
  - In `stare`, suddenly fix on empty space near the ceiling or high on a wall, point the ears and hold for several seconds.
  - After `sniff`, occasionally raise the face and freeze with the mouth ajar for several seconds (`flehmen`).
- **R04. Looking down.** On a catwalk, wall steps or the highest tree platform (`perch` or `highNap`), look down at another cat or the camera while slowly swinging the tail or flicking its tip downward.

### Phase 2. Needs and social behavior

Feasibility ranged from medium to high. Let internal state and surroundings drive behavior.

- **R05. Needs.** Combine hunger, affection, play, sleepiness, curiosity and preferences for height and enclosure with personality to choose actions.
- **R06. People and cats.** Rub, call and seek attention from the human presence (camera, pointer or hand). With other cats, adjust distance, warn, groom and chase.
- **R07. Gathering.** Interest in food, a noise or a high place spreads to nearby cats. Several may crowd around a food-bearing player or bowl.
- **R08. Height and enclosure.** Score narrow gaps, boxes and high perches for appeal and favor them when free.

### Phase 3. Hands and interruptions

Feasibility was medium. Extend the [feather wand interaction](../src/wand.js) to give the cats a human hand to respond to.

- **R09. Leaning in.** Let the cat press its head and cheek toward the hand’s actual pointer position.
- **R10. Catching a hand.** During affection, begging or play, reach for a retreating hand and hold it down.
- **R11. Figure eights.** Circle feet or a hand in an arc, rubbing head, flank and tail in turn.
- **R12. Interruptions.** Deliberately cross or sit on a work area such as a keyboard or book, or in the middle of the viewer’s line of sight.

### Phase 4. Objects, litter and sound

Feasibility ranged from medium to high.

- **R13. Scent search.** Find and sniff scent spots in the room, leading into the R03 flehmen response.
- **R14. Litter box.** Dig, squat, hold an unusually serious expression, then cover the spot. Leave waste out of the picture.
- **R15. Unexpected calls.** Coordinate short trills and exclamations with mouth and throat motion using lightweight Web Audio synthesis.

### Phase 5. Fur, particles and bedhead

Feasibility ranged from medium to exploratory.

- **R16. Stroking fur.** Bend guard hairs (`fuzz`) in [src/skin.js](../src/skin.js) with a vertex shader driven by hand position and movement vector.
- **R17. Loose hair.** Emit fine, slowly drifting hairs from the stroked area, on a shake and on landing.
- **R18. Bedhead.** After a long side nap, leave fur on the sleeping side raised or flattened for a while, then gradually restore it.

### Phase 6. The world outside and responses to weather

Feasibility ranged from medium to high. [src/sky.js](../src/sky.js) manages outdoor time and weather. Cats read the environment through `outside`.

| Value | Meaning |
| --- | --- |
| `outside.sunEl` / `sunAz` | Solar elevation and azimuth in radians. Azimuth is zero due south and positive westward. |
| `outside.moonEl` / `moonLit` | Lunar elevation in radians and visible illuminated fraction (0–1). |
| `outside.daylight` | Brightness from 0 at night to 1 by day. |
| `outside.cloud` / `rain` / `storm` | Smoothly varying cloud cover, rain and storm intensity (0–1). |
| `outside.patch` / `patchLight` | Center of sunlight on the floor through the window and its intensity. |
| `outside.thunderAt` / `thunderLoud` | Most recent arrival of thunder in simulation seconds and its loudness. |
| `thunderHooks` | Array of functions called as `(loud) => {}` when thunder arrives. |

- **R19. Outside the window.** Sun position follows real time or the time and fast-forward controls in Sky. Light direction, color and window shadows change. Render sunsets, stars, moonlight, clouds, rain, beads on the glass and sliding drops. Convey lightning through a brief intense flash into the room followed by delayed thunder.
- **R20. Basking.** [src/climate.js](../src/climate.js) determines which floor points receive sunlight through the window from the sun direction. Cold seasons increase its appeal. Sleepy cats or those choosing a new activity walk into sunlight and lie down, rolling belly up more often. Once the patch moves away, they stretch and resettle in the sun.
- **R21. Cold.** Estimate room chill from season, night, rain and clouds, increasing it near glass. A cat about to sleep near a cold window may move away or choose a bed or box. Colder cats curl up more and sleep belly up less.
- **R22. Thunder.** Nearby lightning causes a blink and constricted pupils. Thunder brings freezing, crouching or a dash for cover or a box according to loudness and cat state. Strong surprise dilates pupils and puffs up the lowered tail before it slowly settles. Light alone never triggers flight.
- **R23. Dawn, dusk and watching the window.** Sunrise and sunset favor play and exploration. Watch the window shows neck, ears, eyes and brief chatter following a bird, a paw following drops on glass and an upward gaze at the night sky. One cat uses the window at a time.

#### Window light and shadows

- We used [NASA’s moon phase guide](https://science.nasa.gov/moon/moon-phases/), [approximate lunar position equations](https://www.aa.quae.nl/en/reken/hemelpositie.html) and [the US Naval Observatory’s solar approximation](https://aa.usno.navy.mil/faq/sun_approx). Sun direction determines the bright side of the moon and contributes to moonlight intensity. The scene assumes a south-facing window in a town near 36° N. We compress the displayed elevation range to fit the window. The model lacks the precision of a site-specific ephemeris.
- Following [visibility tests toward a light source](https://www.pbr-book.org/4ed/Introduction/Photorealistic_Rendering_and_the_Ray-Tracing_Algorithm), check intersections from candidate floor points toward the sun as far as the window. Avoid shadows of fixed objects such as the frame, shelves, boxes, pots and leaves. Ignore moving shadows cast by other cats.
- [Window tests](../test/window.mjs) compare four points in the [December 2026 moon phase table](https://eclipse.gsfc.nasa.gov/phase/phases2001.html), midnight in fast-forward, and winter sun and shade. See the [motion studies](motion-notes.md) for behavioral sources and animation decisions.

#### Research notes from December 2026

- **Stronger evidence.** Awake acoustic startle latency of 6–12 ms ([Wu et al., 1988](https://teams.semel.ucla.edu/sites/default/files/publications/88_reticular_startle_wu_suzuki_siegel.pdf)). About 58% of cats showing fearful behavior and about 56% hiding in thunderstorms or heavy rain ([Palestrini et al., 2022](https://www.frontiersin.org/journals/veterinary-science/articles/10.3389/fvets.2022.973574/full)). Hiding places reducing stress ([Vinke et al., 2014](https://ufl.pb.unizin.org/app/uploads/sites/49/2019/10/Vinke.Hiding-box-stress-reduction-for-shelter-cats.2014.pdf)). Activity peaks at dawn and dusk ([Parker et al., 2019](https://link.springer.com/10.1186/s40317-019-0188-0)).
- **Veterinary and behavioral guidance.** Fear signals such as flattened ears and a puffed tail ([University of Edinburgh](https://vet.ed.ac.uk/sites/default/files/2024-09/Feline%20body%20language.pdf)), qualities of hiding places ([AAFP/ISFM](https://catvets.com/wp-content/uploads/2024/01/EnvironmentalNeedsGLS.pdf)) and a high thermoneutral range of 30–38°C.
- **Design assumptions without quantitative support.** Time in hiding (10–30 s for bold cats, several minutes or until the storm passes for timid cats), low scanning on return, transmission of fear (a nearby escape raises alertness only slightly), response to lightning itself, frequency of following sunlight and changes in sleep posture with temperature. [Smit, 2025](https://www.mdpi.com/2076-2615/15/5/637) found no support for longer sleep on rainy days, so we omitted that effect.
- **Footage to seek.** The first 0.5 s of a thunder startle (flinch, jump, ears flatten) and changes of position and posture while following sunlight. Both would make useful comparison films.

---

## Parallel development

[scripts/bundle.mjs](../scripts/bundle.mjs) combines `src/*.js` into a single scope. When implementing multiple features in parallel, follow these steps.

1. Use a separate branch or worktree for each task and verify it with `npm test`.
2. Isolate new logic in dedicated helpers where possible. Minimize edits to `pose.js`, `behavior.js` and `ui.js` to reduce merge conflicts.
3. After integration run `npm test` and `npm run test:browser`, check behavior and appearance together and update this roadmap.
