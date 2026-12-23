# Developer guide

This guide covers the source tree, builds and tests, how we refine movement, and how to update and publish the notes and comparison videos.

- [Repository and documentation conventions](../AGENTS.md)
- [UI, CSS and responsive design](ui-design.md)
- [Feature roadmap and the `outside` environment state](roadmap.md)
- [Public observations and design notes](motion-notes.md)
- [Desktop app for Windows and macOS](desktop.md)
- [The cat in C++](core.md)

---

## 1. Source layout and bundling

The files in `src/*.js` share the simulation clock (`t`), random seed (`seed`), Three.js scene, cat state array (`cats`) and other variables in one scope.

1. [scripts/bundle.mjs](../scripts/bundle.mjs) concatenates the files in the initialization order given by `parts`. esbuild bundles and minifies them with Three.js in one private scope. **Update the order in `parts` whenever you add or split a JS file.**
2. [scripts/build.mjs](../scripts/build.mjs) combines `src/index.html`, `src/style.css`, the bundle, the full project and Three.js licenses, the version and the Git commit ID. A label indicates uncommitted changes. The result, `dist/nekomu.html`, runs offline on its own.

### File guide

| Files | Responsibilities |
| --- | --- |
| [src/scene.js](../src/scene.js), [src/room-size.js](../src/room-size.js), [src/room.js](../src/room.js) | WebGL 2 renderer, lighting, room dimensions, fixtures and geometry for rooms and furniture. The floor extends rightward and toward the viewer from the window and cat door walls. |
| [src/face.js](../src/face.js), [src/shape.js](../src/shape.js), [src/skin.js](../src/skin.js) | Face (continuous iris and pupil surface, muzzle and whiskers), body shape, skeleton, coat patterns and guard hairs (`fuzz`). |
| [src/collar.js](../src/collar.js) | Collar and bell, following the neck surface with the same bone weights. |
| [src/markings.js](../src/markings.js), [src/portrait.js](../src/portrait.js) | Generate coat patterns, render saved colors and parameters and preview both sides in the editor. |
| [src/furfx.js](../src/furfx.js), [src/shed.js](../src/shed.js) | Vertex shader deformation for petting and flattened fur after sleep, plus drifting shed hairs. |
| [src/cats.js](../src/cats.js) | Fixed IDs for 100 cats, names, sex, paw preference, colors, personality traits and interest in other cats. |
| [src/household.js](../src/household.js), [src/roster.js](../src/roster.js) | Family saves, the Cat list combining family cats and cats in the room, and profile editing. |
| [src/journal.js](../src/journal.js) | Cat journal. Records actual visits, grooming and snuggling for each cat. |
| [src/travel.js](../src/travel.js), [src/stride.js](../src/stride.js), [src/jump.js](../src/jump.js), [src/pose.js](../src/pose.js), [src/roles.js](../src/roles.js) | Planted paws, steps, low rims, jumps, climbing and descent, and what the room adds to a pose. The pose itself is in [core/](../core). |
| [src/core.js](../src/core.js), `src/core.wasm` | The poses, computed in C++. See [core.md](core.md). After a change in `core/`, run `node scripts/core.mjs` and commit `src/core.wasm`. [src/start.js](../src/start.js) starts it before the page. |
| [src/idle.js](../src/idle.js) | How breathing, whisker motion, weight shifts and skin twitches at rest begin. Each cat has a random stream independent of action selection. |
| [src/rest.js](../src/rest.js), [src/gaze.js](../src/gaze.js) | Listening, rolling, tail, loaf and side sit, tracking, squinting, staring into space and flehmen. |
| [src/needs.js](../src/needs.js), [src/social.js](../src/social.js), [src/behavior.js](../src/behavior.js) | Hunger, affection, play, sleepiness, curiosity, height and enclosure preferences. Attitudes to people and cats, affinity, gathering, action selection and state changes. |
| [src/door.js](../src/door.js), [src/noren.js](../src/noren.js) | Entry and exit at the cat door. In the tatami room the two panels of the hanging curtain bend around the passing cat according to position, direction and build. |
| [src/tower.js](../src/tower.js) | Climbing and descending shelves, wall steps and cat trees, including disputes over sleeping spots. |
| [src/floor.js](../src/floor.js) | Walkable areas from furniture poses and dimensions, correction of tap positions and routes around obstacles. Check passage widths and corners when rearranging. |
| [src/finish.js](../src/finish.js), [src/garden.js](../src/garden.js) | Floor patterns, screens, floor cushions, veranda, fences, outdoor rain, sun and shelter selection. Plan and room use matching patterns. Rendering uses separate randomness. |
| [src/shoji.js](../src/shoji.js) | Tatami room tracks, lintels and shoji assembly, pane targets, climbing, leaping, sideways swats while walking, poking through, tearing and repair. Each door has a temporary alpha mask excluded from saved layouts. |
| [src/tunnel.js](../src/tunnel.js) | Tunnel fabric and rings, placement search, entry, exit, waiting outside and jumping on top. Reserve passage and top berth separately. Replay records rotation and compression. |
| [src/tunnel-rest.js](../src/tunnel-rest.js) | Positions and poses for cats meeting from opposite ends and a third joining. Waiting at entrances, tight turns, tail play and ordered exits on commands or departure. |
| [src/furnishings.js](../src/furnishings.js) | Plant shelf, picnic blanket and nap mat geometry, wood grain, colors and furniture changes. `look` in `nekomu.layout.v2` stores sofa color, shelf material, floor and color by finish, and separate indoor and garden shelves and mats. Unknown fields fall back individually. |
| [src/layout.js](../src/layout.js), [src/decorate.js](../src/decorate.js) | Dimensions and origins, route generation and reachability, overhead editing. `nekomu.layout.v2` stores size (`active`), per-size arrangements (`rooms`) and shared `finish`. Each piece has center coordinates and clockwise quarter turns. Read `nekomu.layout.v1` as the standard layout and migrate on save. Missing or unknown finishes open as wood. |
| [src/pass.js](../src/pass.js), [src/objects.js](../src/objects.js) | Passing and congestion avoidance, boxes, beds, balls, mice and swats. |
| [src/meals.js](../src/meals.js) | Snacks and milk, remaining portions, positions, sharing or guarding based on affinity, and returning to a meal after a dispute. Spilled water is separate. |
| [src/wrestle.js](../src/wrestle.js) | Standing moves, hits, dodges, pins, reversals, rolls and counterkicks. Landing a pounce and ordinary grappling share shoulder and hip poses. |
| [src/skirmish.js](../src/skirmish.js) | Scuffles shared by the room and spectator mode. Pursuit or letting go, retreat, circling, hopping back, charging, pouncing from floor or furniture, evasion, counters, path reservations and the transition to ground wrestling. |
| [src/fighter.js](../src/fighter.js) | Paw Fighters tournament and two-cat camera. Update meters at contact and move on to the next pairing without changing affinity. |
| [src/mischief.js](../src/mischief.js) | Starting pranks across heights, checking landing spots, cancellation and responses based on affinity. |
| [src/snatch.js](../src/snatch.js) | Toy thief and owner paths and poses through the last step, grip transfer, escape, dodge and counter. [test/mischief.mjs](../test/mischief.mjs) checks outcomes and ownership after interruption on the actual floor. |
| [src/encounters.js](../src/encounters.js) | Grooming rhythm, forehead contact, return licks and escalation from teasing to chasing off or wrestling. |
| [src/litter.js](../src/litter.js), [src/nuisance.js](../src/nuisance.js) | Scent investigation, litter box, figure-eight rubs and intrusions into the laptop workspace or field of view. |
| [src/props.js](../src/props.js), [src/claws.js](../src/claws.js), [src/plush.js](../src/plush.js) | Falling and restoring shelf objects (plant, vase and spills, chick, photo frame), scratching (surface, alternating paws, marks, tears and repair), carrying, tugging, tearing, cuddling and finding favorite toys. |
| [src/outfits.js](../src/outfits.js) | Colors and shapes of ribbons and clothes and decorations by seam. |
| [src/wand.js](../src/wand.js), [src/hand.js](../src/hand.js) | Feather wand reactions, petting paths and one-paw responses to a hand in front of the chest. |
| [src/audio.js](../src/audio.js) | Web Audio calls and mouth synchronization. Embed four regular calls and three growls from [cat-calls.mp3](../src/cat-calls.mp3) as bytes at build time. Fall back to synthesis on decode failure. See [README](../README.md) for credits. |
| [src/sky.js](../src/sky.js), [src/climate.js](../src/climate.js), [src/window.js](../src/window.js) | Time, sun and moon phases, weather, Lights out, sun patches, responses to cold and storms, watching birds, drops and the night sky. |
| [src/season.js](../src/season.js), [src/surprises.js](../src/surprises.js) | Window decorations follow the date in Sky and the room finish. Brief visits use room time, with the first after 12–22 seconds and a gap of 85–165 seconds after each 12-second visit. The seasonal scene comes first and returns at the turn of the year. |
| [src/clips.js](../src/clips.js), [src/replay.js](../src/replay.js), [src/ui.js](../src/ui.js) | Replay setup, phase captions, recording cats and props, slow motion, stepping, paths, prints, hind legs, camera, UI events and update loop. |
| [src/index.html](../src/index.html), [src/style.css](../src/style.css) | Simulator screen, controls and How to play dialog. |
| [src/notes/index.html](../src/notes/index.html), [src/notes/notes.css](../src/notes/notes.css), [src/notes/notes.js](../src/notes/notes.js) | Public research notes template, typography and layout, comparison player and synchronized contents. |

---

## 2. Building and testing

### Commands

- `npm run build` generates the standalone offline `dist/nekomu.html`.
- `npm run build:pages` builds the standalone file and runs [scripts/pages.mjs](../scripts/pages.mjs) to assemble the simulator and research notes in `dist/site/`.
- `npm run build:online` then runs [scripts/online.mjs](../scripts/online.mjs) to produce `dist/cloud/` for the main site and `dist/redirect/` for redirects.
- `npm test` runs `build:pages` and the following tests.
  - [test/build.test.mjs](../test/build.test.mjs) checks for external `script`, `link` and `img` references with `src` or `href`, embedded script syntax, both full licenses, unique UI IDs, version information in the guide and relative links in Markdown.
  - [test/pages.test.mjs](../test/pages.test.mjs) checks shared tab icons across `dist/site/`, page languages, font imports, notebook links, anchors, `?replay=` values, media, credits in `docs/films.json` and two-way links to headings.
  - [Translation tests](../test/translations.test.mjs) check the dictionaries as described below.
- `npm run test:browser` runs `build:pages` and [test/browser.mjs](../test/browser.mjs) in an installed Chrome browser offline. The simulation checks run up to six at a time. Set `BROWSER_CHANNEL=msedge` for Edge.

### Display language

- [src/language.js](../src/language.js) uses Japanese source strings as keys for [English](../src/en.js), [Simplified Chinese](../src/zh-CN.js), [Traditional Chinese](../src/zh-Hant.js), [French](../src/fr.js), [Spanish](../src/es.js), [Russian](../src/ru.js), [Korean](../src/ko.js) and [German](../src/de.js). It translates template text, titles and accessible labels at startup. Use `tr()` for dynamic text. For example, `tr(source, displayName(cat))` looks up the full sentence by its Japanese source string, then replaces `{0}` in the English translation `Going to {0}` with the cat’s display name.
- The [translation tests](../test/translations.test.mjs) in `npm test` check keys against the Japanese interface and source, placeholders such as `{0}` and default name mappings. Static checks can miss sentences assembled from variables. Use one key per sentence.
- Localize default names only for display. English, French, Spanish and German share romanization. Russian uses Cyrillic and Korean uses Hangul. Saved names and journal event IDs are independent of language. When adding translations, verify switching and persistence in [test/i18n.mjs](../test/i18n.mjs).
- For tight layouts, `locales` supports `shortName` for the language name and `replayLabels` keyed by `data-pass` for Replay buttons. Keep full translations in tooltips and other views. At 360×640 the settings button must clear the count at 40 cats. At 667×375 keep the cat selector and rightmost controls visible.
- Selection order is URL `?lang=` (`auto`, `ja`, `en`, `zh-CN`, `zh-Hant`, `fr`, `es`, `ru`, `ko`, `de`), manual preference in `nekomu.language`, then automatic detection. Auto deletes the saved choice. If storage is unavailable, switching retains the language in the URL.
- Auto checks `navigator.languages` in preference order and falls back to English. Regional tags also work in the URL. Explicit `zh-Hant` or `zh-Hans` takes precedence. Otherwise Taiwan, Hong Kong and Macao (`zh-TW`, `zh-HK`, `zh-MO`) use Traditional Chinese and other Chinese regions use Simplified Chinese. See [UI typography](ui-design.md#1-typography-and-languages) for local font selection.

### My cats, persistence, arrivals and departures

- `profiles` IDs are fixed at 0–99. They determine build, walking speed, motion phase, paw preference, interest in other cats and initial affinity. The original five use their original generation seeds for build and speed. Reordering never renumbers cats.
- In [visitor and arrival scheduling](../src/visitors.js), the first `ownedCount` cats are family. `requested` counts regular places including family members out for a walk. A new room starts with no family cats and five strays. Up to ten guests can visit. They displace strays only as needed to keep the total at 40. Cats passing through the door may temporarily push the actual count above the target. Guests receive temporary numbers starting at 100.
- `nekomu.household.v3` stores order, regular count, family count, names, faces, builds, markings, personalities, collars, bells, favorites and affinities. Earlier family and journal formats are no longer loaded. Stop before overwriting the current save if appearance data is unsupported or another tab has changed it.
- Only strays in the room are eligible for adoption. Choose a name on adoption and edit the collar and bell later. Face and build stay as they were at the first meeting. The room, preview and Replay share shape and color data.
- For the Exotic face, use the distance between eye centers in front views to scale eye width and nose and mouth height. Profile depth and coat thickness are estimates informed by the [CFA Exotic description](https://cfa.org/breed/exotic/). Both detail levels share the surface. Fur roots follow the dip from forehead to nose, both whisker pads and the chin.
- Following the [WSAVA body condition chart](https://wsava.org/wp-content/uploads/2020/01/Cat-Body-Condition-Scoring-2017.pdf), vary waist width from above and the lower belly curve in profile. Reduce the standing bulge as a reclining belly approaches the floor.
- [Coat generation](../src/markings.js) uses versioned rendering. V1 has 12 coefficients and V2 has 24. V2 adds variation around the eyes and nose bridge, on the flanks, paws and tail, and in the eyes themselves. Reproduce saved patterns from actual colors and coefficients even in another home. If two strays in a room look too similar, reroll up to eight times before introducing the newcomer.
- Choose plush clothing only on a new drop. `outfit` 0 is the original and subsequent IDs follow the [toy catalog](../src/toy-catalog.js), with three variants per color. Never reuse IDs. Head and body share an ID so each half keeps its fabric and ribbon after tearing. Favorites record item ID, type, outfit and fragment. Restore them to free floor space when the owner enters. Omit coordinates and action progress.
- Save confirmed edits and count changes immediately. Batch affinity and favorite changes during play in intervals of up to 0.5 seconds and flush when the page becomes hidden. Without storage, play continues for the session. Changes do not synchronize across tabs or between the hosted and standalone versions.
- `nekomu.journal.v2` records per-cat counts by location, grooming and snuggling counts by partner ID, and the six latest events with local timestamps. After updating the room, count an activity once when it lasts 1.25 simulation seconds. Exclude initial affinity and Replay. Combine birds, sky and drops into window visits. Show a place or partner after two occurrences.
- On journal open and save, add this tab’s pending events to any updates from another tab. Concurrent writes have no lock. Preserve corrupt records and keep new events in memory for the session. Profile and coat saves remain independent.

### Coat and paw detail

We used Chikohamu’s calico as a visual reference. In [a walk from four directions](https://x.com/hama1667324/status/2131987637552746848) we compared how patch edges flow across back and flank. In [a low head pose](https://x.com/hama1667324/status/2133183067401654390) we looked at hair length from shoulder to foreleg. In [a chin resting on paws](https://x.com/hama1667324/status/2133562239986933835) we studied round toes and inner ears. Here is how nekomu renders these features.

- Each close-up hair is one triangle. All three vertices use the root position for markings, so tips crossing into a neighboring patch keep their original color. `rootOffset` stores the displacement from each undeformed vertex to its root as signed 8-bit integers in 0.1 mm units. Check quantization error and range in [test/cats.mjs](../test/cats.mjs) when lengthening hair.
- Mold the four toes and sole together. Add shallow grooves after smoothing at high detail only. `checkSleepingFeet` in [test/contact.mjs](../test/contact.mjs) checks sole contact at both resolutions.
- Join the final tail ring to a single vertex. With 14 coincident vertices, displacement along the normals for the Exotic coat opened a hole. `checkProfiles` renders Suzu along the tail axis at both detail levels and checks opacity 2 mm to either side of center.
- At low detail reduce the eye circumference from 96 divisions to 24 and mirror the triangle diagonals between eyes. `checkEyes` in [test/rest-rig.mjs](../test/rest-rig.mjs) checks for folds at the inner corners at full dilation.

These `renderer.info.render` counts are for Azuki alone without shadows, collar or floor. The room may omit fur even at high detail depending on distance and population.

| View | Triangles before | Triangles after | Draw calls in both |
| --- | ---: | ---: | ---: |
| Near with fur | 205,072 | 195,399 | 2 |
| Far without fur | 27,150 | 23,006 | 1 |

Shared vertex attribute and index arrays for `modelHigh`, `modelLow` and `fuzz` fell from 22.66 MiB to 20.80 MiB. Count arrays differing only in draw range by sex once. Bone indices now take 8 bits instead of 16. One padding byte brings each three-axis root offset to four bytes for GPU reads.

In Chrome on Windows with a GeForce RTX 5080, we alternated versions using copies of Azuki in the same pose on a 640 × 420 target. Each run drew 32 frames (8 for 100 cats), then read one pixel back. After discarding the first run we compared median times per frame over 25 runs. One near cat took 0.094 → 0.091 ms, one near and 11 far took 0.219 → 0.219 ms, and four near and 96 far took 1.50 → 1.45 ms. The measurement ranges overlap in all three cases. These figures exclude room and shadow rendering and behavior and pose updates.

### Inner ear color

We compared fur and visible skin from rim to interior in photographs close to the eight original coat types. Lighting and fur density vary, so these are rendering guidelines.

- [Black cats](https://unsplash.com/photos/two-black-cats-with-yellow-eyes-look-up--r-6lJDt1nc) and [Siamese](https://siamesebreedersgroup.weebly.com/siamese.html) show a trace of reddish brown inside a dark rim. Siamese [points include the ears](https://vgl.ucdavis.edu/resources/cat-coat-color), so matching the bright torso makes the ears stand out.
- Use pale cherry pink through white fur on [white cats](https://tsurumineko.blog.fc2.com/blog-entry-3108.html) and a warmer yellowish pink on [ginger tabbies](https://www.livescience.com/animals/domestic-cats/scientists-solve-mystery-of-how-orange-cats-got-their-coats-and-why-so-many-are-male).
- Keep some gray for [blue](https://unsplash.com/photos/russian-blue-cat-in-close-up-photography-u_lm35U6cUE) and [silver tabby and white](https://chapelboro.com/town-square/adopt-a-pet-winnie), some brown for [brown tabby and white](https://unsplash.com/photos/white-and-brown-tabby-cat-eO80LPWoiPs). Ears can differ in black and brown as in [Acadia the calico](https://kitkatplayroom.com/parks).

Inside the ear, the blue vertex color channel is negative. Its magnitude represents exposed skin. Red and green feed the pattern calculation. `src/skin.js` computes each vertex’s coat color including saved markings, then blends in skin that darkens toward the base. The back retains the normal coat. [test/cats.mjs](../test/cats.mjs) renders both ear centers at both detail levels for black, white, Siamese and a calico with different patches on each side.

### In-bundle test harness (`test/rest-rig.mjs`)

On an offline test page [test/rest-rig.mjs](../test/rest-rig.mjs) calls `bundle(extraSource)` to inject checks at the end of the private scope and advance the simulation clock directly. This keeps debug state and test functions private to the tests and out of `dist/nekomu.html`.

| Test files | Coverage |
| --- | --- |
| [test/stride.mjs](../test/stride.mjs) | Contact and shoulder height in walking and running, foreleg length, spinal flex and pelvis-to-chest delay. Compare footfall order, ipsilateral delay, stride length, paw lift and neck angle across cats, fatigue, low targets and sounds. |
| [test/transitions.mjs](../test/transitions.mjs) | Paw continuity from walk to sit, order of rising from rest, slip and turns on redirection. |
| [test/weight.mjs](../test/weight.mjs) | Contact area and penetration viewed from below, release of compression and a side view of the lower abdomen at both mesh resolutions. |
| [test/rest-rig.mjs](../test/rest-rig.mjs) | Shed hair at startup, iris mesh orientation across pupil widths and gaze directions (cross products), ear fur skinning to bones `40` and `41`, listening, tail joints, rolls both ways, lower paw exchange, head lifts and recalls mid-roll (`checkRolling`), paw responses when curled, on one side or rolling. |
| [test/room.mjs](../test/room.mjs) | Furniture, routes, pair actions near walls, crowded passing and deadlock recovery. Neck jitter in narrow passages and at contact, switching gaze between cats on either side (`checkNeckStability`). |
| [test/taps.mjs](../test/taps.mjs) | Project seats, steps and four floor corners to the screen for mouse and touch guidance. Distinguish cushion corners from the round bed. Test movement after sitting on three rugs, detours around the bed both ways, mid-jump changes, full and free sofa seats and return to floor. |
| [test/layout.mjs](../test/layout.mjs) | Dragging, touch, undo, layout migration and per-size restoration, finish, furniture, color and wood selection and persistence, long paths and destination distribution in large rooms, door-to-bed trips, positions on shrinking, climbing, scratching and entry on rotated furniture. |
| [test/jump-steps.mjs](../test/jump-steps.mjs) | Steep shelf jumps and stepping over a low bed rim. `checkJumpForms` compares takeoff angle, crouch and recovery from 0.12 to 1.9 m, and checks that the hind feet follow the hips down. |
| [test/cats.mjs](../test/cats.mjs) | Stepwise descent and detours on wall steps and cat trees, all 100 profiles. |
| [test/household.mjs](../test/household.mjs) | File reload, edit and cancel, reorder, individual arrival and exit, complete replacement, old saves, persistence of build, coat, collar, bell, personality, affinity and torn favorite outfits, matching previews in the same pose, corruption and unavailable storage. |
| [test/journal.mjs](../test/journal.mjs) | Journal events, deduplication, both perspectives, rename and reorder, save and reload, protection of corrupt data and draft edits. |
| [test/fighter.mjs](../test/fighter.mjs) | Turning after a tap, retreat and approach timing and distance, contact and scoring for a planted counter, orientation, foot contact and routes while circling, pursuit or release, sideways dodge and defense during jumps, chest overlap on landing, standing exchanges, standing and ground clinches, reversals, rolls and third-party interruptions. In spectator mode check pursuit, misses, room and affinity preservation, framing, winner and challenger, two-cat rematches and release on exit. |
| [test/window.mjs](../test/window.mjs), [test/climate.mjs](../test/climate.mjs) | December 2026 moon phases, sun and shade, basking, site choices in cold weather and tracking birds and drops. |
| [test/surprises.mjs](../test/surprises.mjs) | Date boundaries, New Year’s midnight, changing room finish, event spacing, visible gaze targets, sleeping cats, commands and Replay isolation. |
| [test/finishes.mjs](../test/finishes.mjs) | Floor, scratch marks, beds and fixtures at both sizes, trips to floor cushions, passage through curtains and mid-passage finish changes, grass to veranda as rain starts, command priority in rain. |
| [test/shoji.mjs](../test/shoji.mjs) | Tatami proportions and seams, screen overlap and handles, walking direction along lower panes, paw and nose contact, tears and repair, taps on the hall side only, commands and finish changes in flight. |
| [test/tunnel.mjs](../test/tunnel.mjs) | Passage in both sizes and orientations, center opening and head height, simultaneous use above and inside, paired naps and a third entrant, tail clearance, waiting and backing out of blocked exits, release on removal, new commands or departure. |
| [test/reactions.mjs](../test/reactions.mjs) | Blinks and catchlights, nose and mouth while sniffing, flehmen, calls and lower jaw, yawns, eyelid, head tilt and one-paw responses to petting, distinct lightning and thunder reactions and elbow clearance when crouching. |
| [test/social.mjs](../test/social.mjs) | Affinity (snuggling friends, warnings and solitary independence), sparring poses, back and neck outline, mouth opening and raised fur, swat direction and contact for right-angle encounters and different builds head-on (`checkSparContact`), wrestling support and kicks (`checkWrestle`). |
| [test/plush.mjs](../test/plush.mjs), [test/claws.mjs](../test/claws.mjs) | Plush carrying, tugging, damage, cuddling and search, toy drops and level dish descent (`checkSkyDrops`), scratching contact, interruption and repair on each surface (`checkClaws`). |
| [test/sleep.mjs](../test/sleep.mjs), [test/activity.mjs](../test/activity.mjs) | Positioning before floor naps and immediate sleep on furniture, looking around, rest, sleep and recall on sofa and bookshelf (`checkFurnitureRest`), sleep poses over 500 trials per personality, lower wrist contact, falls from the top, righting in flight and licking after landing (`checkSleepingPoses`), room activity settings. |

### Quantitative regression results

We keep detailed conditions here so the [research notes](motion-notes.md) can focus on the observations.

- **Shoulder and spine (W01).** For straight steady walks at 0.39 m/s (60 Hz) and 0.54 m/s (120 Hz) and sprints at 1.95 m/s (60 and 120 Hz), check planted front paw drift below 0.1 mm per frame and foreleg segments of 97, 93 and 39 mm, each within ±0.5 mm. The scapula peaks during stance. In a run, pelvis height peaks before chest height.
- **Sitting and rising (R01).** In the same Sit sequence for the first cat at 60 Hz, compare forward displacement of a front paw from frame 63 to 64, counting from zero. Resetting all four limbs on command moved the paw 125 mm. Inheriting its last landing reduced that to 17 mm. Gathering the paws takes about 0.68 s and rising about 0.43 s. New destinations and keyboard commands defer forward movement and turning while weight remains on the hips.
- **Contact area (R01).** Render only the torso from below at 2 × 2 mm per pixel. Measure area 0–3 mm above the floor and penetration beyond 1 mm. Check sitting, side sit, loaf, curl, listening and rolling at both resolutions. Exclude hair tips, paws and tail. Minimum areas and durations are animation regression targets.
- **Cheek contact (R01).** In the same view, isolate the cheek for both face shapes and all three builds. The cheek should hang before the head lands. With the bones held still, the contact area should increase while the full outline from below stays the same. Check the lowest point of the posed head within 0.2 mm of the floor before deformation. With all coat thickness and guard hairs removed, measure the area within 0.01 mm of the plane. The animation targets are 400–1,200 mm² for regular, 1,200–2,100 mm² for plump and 1,900–3,200 mm² for round. Check for gradual settling, no penetration beyond 1 mm and release of both pressure and shadow on rising.
- **Large room (R24).** With the default large layout and seed 24, all 500 calls to `randomPoint()` returned walkable points. Of these, 231 lay outside the standard floor (x > 3.3 m or z > 2.8 m). This measures candidate distribution. `test/layout.mjs` checks actual travel separately. We verified straight stretches of 3.3 m behind the sofa and 8.4 m in the center, and a run of at least 5 m rightward from center at 60 Hz. Door-to-bed round trips worked at the default bed position and at front right (x = 5.62 m, z = 3.2 m).
- **Turning contact (T01).** In `2c3c1e7`, gait and turning requested steps independently. In Turn (60 fps, zero-based) the outside hind paw landed on frame 52, lifted on 54 and moved about 5 mm. Both hind paws could lift together late in the turn. After separating fore and hind step decisions we ran 108 trials. We crossed three initial speeds (rest, 0.38 and 0.54 m/s), six targets (90°, 155° and 179° left and right), three start times and two rates (60 and 120 Hz). In the 2.65 s after each command there were zero cases of either pair lifting together. This excludes sprints and jumps.
- **Ear silhouette and guard hairs (R01).** Attaching `fuzz` to the head bone left a double triangle when ears flattened. We assigned each ear’s hair to its own `skinIndex` (40 or 41), closed the underside of the jaw and redirected whisker tips touching the floor. See issues `#10`–`#13`, initial records `#2`–`#4`, sleep positioning `#15` and activity `#16`.
- **Thunder crouch (R03).** Repeated reactions with 20 cats showed that some paw positions after a sprint let elbows sink below the floor. The pose now folds the wrists with toes fixed. `test/reactions.mjs` checks elbow height.

---

### Contact and movement checks

These [contact tests](../test/contact.mjs) and additions to the existing suite protect movement as cats and furniture change in the [visits roadmap](visits.md). All measurements and timing choices below refer to the simulation.

| Scene | Regression checks and observations |
| --- | --- |
| Raised legs | [`checkSeatedCare`](../test/contact.mjs) compares the side view with and without the drape on the lifted leg at 60 Hz. At frame 59 of paw licking the elbow outline dropped 9 mm on the regular build and 12–13 mm on the round build. At frame 54 of scratching the underside between knee and hock dropped 8 mm and 10–12 mm respectively, across both sides and mesh resolutions. The supporting leg stayed fixed. [`checkMotionViewer`](../test/rest-rig.mjs) checks all four legs when seeking through a roll and knee continuity during kicks at 120 Hz. |
| Breathing | [`checkIdle`](../test/idle.mjs) checks idle gestures and continuous breathing through sleep onset and walking. In the seated replay check chest-to-belly delay, limb drift under 1 mm during weight shifts, fixed whisker roots on both face types and restoration of back deformation after seeking. |
| Tunnel naps | [`checkTunnel`](../test/tunnel.mjs) tracks the chin relative to the inside forepaw and chest over four seconds of breathing, then checks the response to a tail tap and the third cat’s chin height. Contact uses landmarks on the rig. In a separate check of 32 combinations (each cat at scale 0.84 or 1.075, all regular or all round, both sides), the chin was 5–8 mm above the paw centre. [`checkEyes`](../test/rest-rig.mjs) compares the centre of the closed lid with both corners during blinks and sleep on both faces at both detail levels. |
| Sleeping contact and dreams | [`checkSleepingFeet`](../test/contact.mjs) also samples the cheek surface on both face shapes at both detail levels during a sleeping turn and the following stretch. Allow 1 mm below the floor and 3.5 mm above it, excluding guard hairs and whiskers. [`checkDreams`](../test/sleep.mjs) checks curled and side naps for closed eyes, no exposed mouth interior, separate jaw pulses, a single reaching paw and recovery after a shoulder twitch. Replay → Rest → Nap shows all three gestures in order. Room naps use an independent motion sequence. |
| Fur against floor and seats | [`checkWeight`](../test/weight.mjs) places a round, long-haired cat on floor, sofa and bookshelf. Render the body and guard hairs separately from below at both resolutions. No pixel should sit 1 mm or more below support and the body must come within 3 mm. A tail crossing the circular tree platform rests inside and hangs outside. |
| Furniture sides | Derive facing surfaces from sofa and bookshelf orientation and position. Pull the neck back by the deeper penetration of cheek or nose. [`checkNeckStability`](../test/room.mjs) checks face vertices clear furniture while feet stay fixed. |
| Snuggling by size and coat | Once while sitting or curling, add undercoat thickness to the posed low-detail torso and bin its surface by height and length in 10 mm increments. Adjust the newcomer once, keeping position fixed during later breathing. Adjust back clearance for naps. For seated cats pull the newcomer closer by up to 24 mm only if needed for shoulder fur overlap. Long fur alone never widens seating distance. |
| Picking up and putting down toys | Work back from the seam on the floor to the head position in both directions. [`checkPlushPickup`](../test/plush.mjs) varies build, face, all three toys and fragments, checking jaw movement, upper lip contact, stillness before lifting and after landing and left/right orientation before and after carrying. |
| Sleeping with toys | Use the same compressed, oriented head and body ellipsoids for rendering and placing cheeks, wrists and paws. [`checkSnugHug`](../test/plush.mjs) checks face surface, seam-to-mouth distance and both paws while holding and after releasing bear, bunny and fish. |
| Individual gestures | Choose tempo and rests from personality, playfulness and sleepiness at action start. `motionRandom` uses cat and start time without affecting other cats’ draws. `checkProfiles` checks mood variation and consistency within a motion. `checkTugOutcomes` checks that whichever cat yields, the other leaves with the same toy and outfit. Replay fixes tempo for comparisons. |
| Looking around at rest | [`checkRestGaze`](../test/reactions.mjs) measures fixation, gaze shifts and return to half-closed eyes in loaf and side sit. Include listening while tracking a ball moving sideways and vertically. Keep hip movement below 5 mm and lower front paw movement below 6 mm. Check cats ahead and behind, pauses between rolls versus belly up, and sleep onset. `checkMotionViewer` checks recorded head turns early in Loaf and horizontal nose alignment with yarn later. |
| Listening at rest | [`checkRestEars`](../test/reactions.mjs) checks the nearer ear moves first for sounds on either side of a loafing cat. Face direction changes by less than 0.01 radian and front paws by less than 3 mm. Check cheek height on hearing a call or a nearby falling object while reclining, eyelids and ear tip clearance during naps. `checkMotionViewer` measures face direction as each ear moves in Side sit. |
| Paw asymmetry | `pawBalance` selects the leading paw and offset using paw preference, holding them for the action. Replay fixes the choice to preference. `checkPawBalance` measures fore-aft differences and floor clearance in stretching, sitting, sniffing, aiming and loafing. |
| Chase | Choose one to three legs of a shared chase at the start. Find free floor just before each. Swap roles only within 1.5 m with a clear line between cats. End after 8 s from the original start even after swaps. `checkPursuit` covers turns, glances back, swaps, recall and separation from solo flight. |
| Toys | Recheck toys dropped during a bed crossing every 0.25 s for up to 12 s from drop onset. Cancel on another command. In 12 single-cat trials, swatting began within 30 s in 10 before and 12 after. Fix the base to measure first touch, downward and sideways contact. Rediscovered balls and mice retain type and position and start moving at paw extension. |
| Drinking | [`checkLapping`](../test/contact.mjs) measures the lowest deformed tongue point at scales 0.84, 1 and 1.075 at both detail levels. For milk and puddles, the folded tip must touch the surface over multiple frames during extension, with less than 1 mm immersion and at least 9 mm clearance after withdrawal. Ripples start only after the neck lowers, remain centered at contact and stay within the liquid. Check that milk is visible at the center of the dish from above and that a cat can reposition to drink when water spills underfoot. |
| Sharing a dish | [test/meals.mjs](../test/meals.mjs) checks head spacing and dish distance for three cats, consumption and subsequent affinity for snacks and milk. In disputes check nose approach before warnings, paw-to-cheek distance, steps and displacement in shoulder pushes from both sides, planted paw clearance, remaining food, winner resumption, retries against a monopolist and interruption by guidance or serving again. `?replay=treat` records at 120 Hz. `checkMotionViewer` checks arrival order and head spacing for two and three cats, grooming, rewind quantities and room restoration for both foods. Extended tongues must stay within the milk surface and less than 1 mm from its height. Check restored ripples, winners and swat contact in three snack disputes. |
| Sprinting and crowds | Sample 120 points per sprint cycle. Shoulder advance follows pelvic push-off and the spine extends before rounding. Alongside head-on collisions, [room tests](../test/room.mjs) check the first 30 s after 100 cats enter. No unpaired floor cats may keep centers less than 10 cm apart for 0.1 s or more. Exclude brief contact, crossings in flight and overlapping fur tips. |
| Blocked by sleepers | [`checkBlockedWalk`](../test/room.mjs) approaches two sleepers 36 cm apart center to center. Under continuous forward input for 1.5 s after stopping, paws stay down and movement stays within 2 mm. Walking resumes when one leaves. Floor taps test both detouring around the pair to arrive and stopping short of a sleeping occupant. |
| Falling objects | [`checkShelfHits`](../test/reactions.mjs) checks head and body rebounds, eye opening, tail and back fur, calls and recovery time for four shelf items and falling yarn. Check nearby listeners and a missed vase. Fix reactions in Bonk! and ensure vase water, bouquet and ball velocity stay out of the room on return. |
| Escaping the bookshelf | [`checkShelfChase`](../test/reactions.mjs) tests warnings alone, post-landing pursuit and release, a pursuer switching actions and minimum activity. New commands override post-landing actions. Pair only with an escape route available. |
| Passing sleepers | Vary start time for one cat in [`checkSleeperPass`](../test/room.mjs) to exercise detour, jump and poke. A jump leaves the sleeper still. A poke requires waiting for the sleeper to wake and step aside. Both reach the original target. If the landing becomes blocked before takeoff, obey a new command without jumping. |
| Neck and gaze | At 60 fps pass the tree and meet another cat by the sofa. Limit sideways head movement relative to the torso to 16 mm per walking frame. Fail if neck and head bones reverse laterally by more than 2° each across consecutive frames. Check looking into the turn and reaching the destination. |
| Sleep and scratching | Wait 0.18 s after the last turning step lands. Check that standard and plump curled bodies clear the floor with belly close to it. Fabric tears open mid-stroke with shoulder recoil immediately afterward. |
| Sleeping hind paws | Both paws once rose about 2–7 cm with the rotating hips in a side stretch. [`checkSleepingFeet`](../test/contact.mjs) measures each side separately for all 100 cats from belly up to side and in a curl. The lowest skinned paw vertex must be within 1.5 mm of the floor near and 3.5 mm far, with penetration at most 1 mm. |
| Licking and scratching | [`checkSeatedCare`](../test/contact.mjs) checks standard and plump cats, both sides and both resolutions for a rump gap under 3 mm and penetration under 1 mm. To catch a pointed skin fold pulled by the shin, keep the height difference between knee center and the top of the fold in front below 12 mm. |
| Weight during grooming | `checkSeatedCare` checks load transfer to hips before lifting a front or hind paw and chest-to-hip separation along the body within 18 cm. Project the torso alone orthographically from below at 1 mm² per pixel. Target at least 75 cm² within 3 mm of the floor beneath the hips before individual scaling. |
| Back-to-back naps (R27) | The original search starts at 38 cm center separation for standard cats. Bring curled cats to about 24 cm according to back width and shoulders. [`checkSnuggleContact`](../test/social.mjs) swaps occupant and newcomer for standard pairs and scales 0.84 and 1.075. Compare deformed torsos in 8 mm height and length bins. At closest approach allow a gap of 3 mm or overlap of 8 mm. Check one journal entry each, waking, recall, interrupted sleep onset and another cat behind the sleeper. |
| Sitting and playing together | Approach an awake seated friend (`sit`, `stare` or `windowWatch`) from around the side. Twist inward about 25° over the 0.85 s descent, closing shoulders, chest and head while hips and tails stay out. Align gaze and ears on a bird, another cat or the camera. The inside paw taps cheek or shoulder. With mouth slightly open, the thin extended tongue curls upward from cheek to ear. Face-to-face grooming and paw licking share the sweep. `checkSnuggleContact` checks at least ten 8 × 8 mm shoulder contact cells, hip overlap within 8 mm, head proximity, shared gaze, seated play, tongue contact, interruption and journal entries. |
| Swatting another cat | Choose one shared sequence when facing off. At most one cat threatens. Select flurries, feints, scoops, rising downward blows, upright exchanges or probes and counters. Record the latest pattern for both. Sideways swings take 35 ms and downward ones 41 ms. [`checkSparContact`](../test/social.mjs) checks different stances and every hit. Interpolate the pose two frames before contact from adjacent 60 Hz samples. A sweep must travel at least 80 mm inward and at least 1.5 times the fore-aft distance. |
| Wrestling (R28) | After standing moves choose a facing retreat, pounce from floor or furniture, or grapple. Check landing and exit before jumping. Join landing to grappling as paws reach shoulders. Ground moves include alternating kicks, a two-foot push against a pin, reversals and rolling swats. A pin has a 42% chance of a scruff grab. Vary side and build in `checkWrestle`. Before rolling and at each kick, front paw centers must be within 24 mm of opposing shoulder surfaces and the kicking paw within 25 mm of the chest. Check penetration, supporting hind paw slip, clearance between heads and between head and leg, position continuity, recall, departure and blocked exits. Replay records exchanges of three then four blows (2.65 s) and a four-kick wrestle (2.34 s) at 120 Hz and plays at normal speed. |
| Replay | `data-pass` matches direct `?replay=` values. Record only the selected scene with dedicated cats. Store object position and orientation per frame and restore original state on switching. [`checkMotionViewer`](../test/rest-rig.mjs) checks every scene’s poses and props, rewind, naps together and wrestling, and restoration of the room clock, randomness, affinity, journal and objects. |
| Grooming | Above 0.18 affinity, roles can swap once according to the partner’s desire for affection. `checkEncounters` varies relative size. At full extension require the tongue within 7 mm of the forehead. After sitting, recipient head vertical speed must stay below 35 mm/s and angular speed below 0.65 rad/s. |
| Teasing | On the first tap to a standing cat in the room, a pair on reasonable terms may separate as the recipient turns away. Verify retreat before release and leave affinity unchanged. Sleepers get one to three regular taps, a single followed by doubles or a timid tap. Pause after the first and each double, up to two doubles or until rebuffed. Use swatting preferences for stroke direction. Timid cats check escape before approaching and fleeing. Quiet naps or the quiet setting limit this to one tap. |
| Tap targets | Rank candidates by sleeping pose, walk distance and randomness on approach. Check free space and escape routes. Side sleepers expose front paw, hind paw, rump, torso, head and cheek. Curled cats expose head, torso and rump. Derive contact from the skeleton when rolling stops and fix it throughout the visit to avoid tracking a retaliating paw or face. `checkMotionViewer` checks six targets and sleeper position on both sides. |
| Swatting arm and footwork | Cats, spring toys and teasing share `strikeArm`. Solve the elbow from contact and wrist flexion, aligning wrist and paw in the plane of forearm rotation. `checkSparContact` checks pad direction for downward and sideways blows, wrist-to-toe length and toe direction. One cat rises for a downward blow. Both rise with a delay in an upright exchange. `checkMotionViewer` checks hind contact during steps, slip after rising, chest height and both front paw heights. |
| Upright exchanges | At scales of 1 the center gap shrinks from 0.516 m to 0.31 m. Stagger hind steps by 0.132 s and subtract forward travel from paw coordinates during support. Room flurries have three to four hits in less than 0.9 s from first to last contact. `checkSkirmish` checks chest and hip position, hind travel and landing delay. `checkSparContact` swaps builds to measure cheek-to-pad contact. Time steps and landings around fixed hit times for the final four replay strokes. |
| Pursuit and clinches | When resetting distance face to face, try backing away 58%, circling 34% and hopping back 8%. The observer advances after a delay when pursuing and in some cases when awaiting a counter. At each front step use current and target retreat distances to leave space to reverse. Only close to striking range if the retreating cat stops early to counter. Put the sideways counter first in the next exchange and score contact normally. Check both arcs around the opponent, then try backing away if blocked. `stepPaws` holds contacts as in tugging. Pursuers track the target, aiming at face or hips by orientation. Fix jump targets and let the dodger leap elsewhere while facing the attacker. Clinches last 0.86–1.35 s upright or 1.25–2.45 s just after rolling. Maintain shoulder pressure and delay kicks and scoring equally. |
| Chasing off | From the second tap onward, affinity and mood influence pursuit. A fight requires irritation above 0.57. Begin exchanging blows only after at least 0.85 s of flight and 0.95 m from the start, with cats within 0.8 m and space to face off. Check exit before grappling. [Replay tests](../test/rest-rig.mjs) check horizontal pelvic movement in sleep, contact counts, range, vertical and sideways stances, initial escape direction and order from chase to standoff. |
| Plush toys | [Tug tests](../test/contact.mjs) use scales 0.84 and 1.075. With both ends held, the return pull must move the cloth center at least 6 cm within 1 s of the start. Check neck swing and tilt, steps forward and back, bracing near walls, mouth-to-end distance and cloth position across the tear. [Replay tests](../test/rest-rig.mjs) seek both ways across seam failure to check fabric and stuffing restoration and unchanged room inventory. [Cuddle tests](../test/plush.mjs) check both sleeping sides and all three toys for inward pull, deformation, mouth contact, paw placement after release and shape recovery on waking. Decide once at sleep onset whether to hold the cloth, using affectionate disposition, current mood and favorite status. |

Inspect neck angle, paw contact and overlap between the lower paw and toy from a low side view and diagonally above. Watch the first few seconds of settling at normal speed, then review in slow motion.

---

## 3. Refining motion and working in parallel

### Recording a change

1. [Open an issue](https://github.com/espresso3389/nekomu/issues/new?template=motion.md) for each movement or concern using the [motion template](../.github/ISSUE_TEMPLATE/motion.md). Give viewing angle, timestamps and visible facts for any footage. Label interpretations and staging choices as hypotheses.
2. Record the current appearance, suspected cause, proposed change and how to check it, including viewpoint, speed and behavior with multiple cats.
3. After implementation run `npm test` and `npm run test:browser` and inspect the result in a browser. Record results and remaining limitations in the issue. Add lasting observations or design decisions to [the research notes](motion-notes.md).
4. Put `Closes #123` with the actual issue number in the commit body. After pushing to `main` check issue closure and [deployment to the main site](#deployment-and-migration).

### Avoiding conflicts

Since `src/*.js` shares a single scope, coordinate parallel changes.

1. Use a separate branch or worktree for each task and run `npm test` independently.
2. Agree on separate areas of shared files such as `pose.js`, `behavior.js`, `ui.js` and `scripts/bundle.mjs`. Keep integration points small by putting new logic in dedicated modules or independent helpers where possible.
3. After integration run `npm test` and `npm run test:browser` and inspect the combined behavior and appearance.

---

## 4. Editing and publishing research notes and films

### Writing for the public notebook

[docs/motion-notes.md](motion-notes.md) is a primary reference for future changes. It also goes directly to readers at `/notes/` through `npm run build:pages`.

- **Voice and structure.** Use calm, conversational English consistent with the introduction and video captions. Distinguish observations from footage or literature, hypotheses still under review, choices made in the simulation, and what readers can try or compare next. Make the notes enjoyable to read in sequence.
- **Technical detail.** Keep commit IDs, bone numbers and test matrices in this guide or other technical material under `docs/`. Link to them as needed.
- **Stable headings.** Keep the leading code in headings such as `## T01 Title`. This preserves `#T01` and chapter links when the wording changes. Add a short contents label and optional replay key to `topics` in [scripts/pages.mjs](../scripts/pages.mjs) for each new numbered section.
- **Relative links.** The Pages builder converts links beginning with `../` and links to neighboring Markdown files into GitHub file URLs.

#### Planning a new entry

Update the existing section for the same motion. For a new one, use prose or a readable table to cover these points.

- Where did the motion look odd? Include angle, speed and scene.
- What could you see in a linked clip at the specified time and angle, or learn from the literature? Leave hidden parts uncertain.
- What interpretation is still provisional? How did you represent it in the simulator?
- Which menu, speed and detail should readers try? What footage or conditions would clarify the next comparison?

### Adding a comparison film

1. Add an entry to [docs/films.json](films.json). Give `chapters` as `[startSeconds, label, sectionID]` entries and add a `caption`. For live footage, credit the creator and source URL in `sources` and specify `license` for sources other than Pexels.
2. Place edited `<id>.mp4`, poster `<id>.jpg` and thumbnail `<id>-thumb.jpg` in [docs/media/](media/). **Keep unedited original footage out of the repository.**
3. When remaking a comparison, use a separate dated filename for any earlier version worth preserving.

### Self-hosting

- Run `npm ci` and `npm run build` and open `dist/nekomu.html` directly, or run `npm run build:pages` and put `dist/site/` on a static host. These builds save only in the browser, omit the online modules and fetch no external fonts. Forks with GitHub Pages enabled also publish the static edition.
- To enable backups with your own Worker and D1, set `primary` in [site settings](../server/site.js) to your HTTPS origin. Leave `oldHome` empty if you have no previous site. Change the Worker name and D1 name and ID in [Cloudflare configuration](../server/cloudflare.config.ts). Use an independent D1 database for each environment. Run `npm ci` in the root and in `server/`, then `npm run build:online` in the root. Apply D1 migrations in order and serve the Worker and `dist/cloud/` on the same host. Choose the domain before launch because it determines the passkey RP ID.
- [scripts/online.mjs](../scripts/online.mjs) adds network code only to the online edition. Other origins cannot connect to the official save service through this build. It generates production redirects in `dist/redirect/` only when a previous site is configured.

### Deployment and migration

[nekomu.pet](https://nekomu.pet/) runs on a Worker and D1 in the `nekomu` Cloudflare account. GitHub Actions publishes only the redirects from the old site.

1. With Node.js 24 or later, run `npm ci` in both the root and `server/`. In the root run `npm test`, `npm run test:browser`, `npm run test:online` and `npm run test:migration`. The last two use SQLite and Chrome with a local Worker and test database.
2. Run `npm run build:online` in the root. Check the deployment target and D1 ID in [Cloudflare configuration](../server/cloudflare.config.ts). Set `CLOUDFLARE_ACCOUNT_ID` to the nekomu account ID and compare the ID of `nekomu-homes` with `cf d1 list`.
3. If there is new SQL, run `cf d1 migrations apply <D1-ID> --dir server/migrations` from the root. In `server/` run `cf deploy --dry-run` directly to check the deployment. Calling the CLI directly avoids differences in npm argument forwarding. Deploy with `cf deploy`.
4. Check the home page, notebook section links, video seeking, old URL redirects, opening a home on another device and visits. Use a separate browser profile from existing homes. Keep test IDs distinct from user IDs.

#### Switching devices and homes

[Authentication](../server/homes.js) uses [SimpleWebAuthn](https://simplewebauthn.dev/docs/packages/server) for enrollment and opening homes through `/api/v1/passkey/{enroll,open}/{options,verify}`. The [second D1 migration](../server/migrations/0002_passkeys.sql) stores single-use challenges for two minutes per device, home and purpose. Require device user verification and store the credential public key and counter. Each home has one registration.

`X-Nekomu-Home` selects the home for an operation. An authenticated device can access its original home and homes added to `device_homes` by verification or copying. Each home records which device may save. `PUT home` checks both device and version in the same update. `POST homes/resume` verifies the latest version and transfers saving to another device. Cat positions and actions remain local to each screen.

The [browser archive](../online/archive.js) preserves records including local-only cats and journal entries before a switch. If versions conflict, the device’s records can remain as a separate home. Browser profiles sharing cookies also share access to homes opened there.

#### Data protection and recovery

- The [API](../server/worker.js) lives under `/api/v1/` on the same origin. `POST session` issues an HttpOnly cookie. `POST read` and `PUT home` retrieve and save a home. The service rejects legacy bearer keys and transfer tickets.
- [Snapshots](../online/snapshot.js) are versioned and limited to 96 KiB. Check the version and return the current version on a duplicate save. Reject attempts to remove a family cat that is out for a walk.
- **Privacy policy.** [privacy.md](../online/privacy.md) and its [translation](../online/privacy.en.md) become `/privacy/`. Update both when the site or the desktop app stores, sends or reads anything new. The build leaves the page out for other origins because it names the operator.
- **Deleting a home.** `POST homes/delete` needs the current revision and the browser that may save. One transaction moves each browser of the home to another home it has opened, or to a new empty one, and removes the owner with everything attached. [0009_deleted_homes.sql](../server/migrations/0009_deleted_homes.sql) keeps the random ID for 400 days. Requests for that home get `410 deleted`, on which a browser drops its own copy instead of saving it back. A new table that refers to a home needs `ON DELETE CASCADE`. The test looks for the deleted ID in every table.
- **Unused homes.** [retention.js](../server/retention.js) deletes homes that nobody has used for two years, as the privacy policy promises. A Cron Trigger runs it daily, at most 200 homes at a time, and logs only the number. Every authorized request from a browser or the desktop app updates `owners.opened`, once a day at most. [0010_opened.sql](../server/migrations/0010_opened.sql) starts the count for older homes at the migration, so the first deletions come in December 2028. Apply it before deploying the Worker. No ID is kept, unlike when an owner deletes a home, so a browser with a local copy can still save it as a new home. A new table that refers to a home needs `ON DELETE CASCADE` here too.
- See [visit tables](../server/migrations/0003_visits.sql) and [visit handling](../server/visits.js). `POST visits` updates the visible room and timestamp and returns trips and guests. Only the saving device can use `visits/go` and `visits/recall`. Send the host only the data needed to display a guest.
- Apply [0004_souvenirs.sql](../server/migrations/0004_souvenirs.sql) to D1 before deploying souvenir support. Accept `visits/take` from the host’s saving device. Deduplicate by item and trip IDs. Return unacknowledged items through `visits` and mark them received on acknowledgment from the saving device. Even after clearing trip history, returned items remain available from `visits/items` in pages of 20.
- Rendering and save validation share [plush outfits](../src/toy-catalog.js). ID 0 is the original plain toy. Subsequent IDs are fixed by array order starting at 1. Append new designs without reordering existing colors or cuts. The [two-home browser tests](../test/online-browser.mjs) compare item IDs and outfits on pickup and return and check retrieval after reload.
- [previous_saves](../server/migrations/0001_homes.sql) retains the last four versions per owner. For recovery, verify the owner and target home and save the older contents as a new version conditional on the current version. Preserve device records too, since divergent contents halt sync. Without a registered passkey, a player who loses all cookies and device data cannot be identified. Never hand out a key based on a name or owner ID alone.

- Apply [0007_desktops.sql](../server/migrations/0007_desktops.sql) and, for several cats, [0011_desktop_party.sql](../server/migrations/0011_desktop_party.sql) to D1 before deploying support for the desktop cat. `desktop/allow` and `desktop/stop` belong to the browser that holds the home. `desktop/home` and `desktop/leave` take the app's own key and refuse any `Origin`. See [Inviting your own cats](desktop.md#inviting-your-own-cats).

#### Playtime on the stats page

Apply [0006_playtime.sql](../server/migrations/0006_playtime.sql) to D1 before deploying the updated Worker. Only the authenticated `/api/v1/stats/admin` response includes each home's estimated playtime in seconds. The latest session includes a currently open session. The rolling 24 hours end at the server's report time.

The saving device reports room visibility about every 20 seconds through the existing visits API. A hide closes the session. After a gap longer than 45 seconds, only time through the last heartbeat counts. The current session lives in `presence`. Each closed interval carries forward the prior total, so older intervals can be pruned on the next close once they fall outside the rolling day.

The migration estimates earlier sessions using home creation, retained saves, trip departures and the latest presence timestamp. It joins observations at most five minutes apart. Sparse records can substantially undercount playtime. Homes without a measurable interval show a dash.

#### GitHub Pages

- Pushing to `main` triggers the [deployment workflow](../.github/workflows/pages.yml). After the tests pass, the official repository publishes `dist/redirect/` to GitHub Pages.
- Check the [Actions history](https://github.com/espresso3389/nekomu/actions/workflows/pages.yml) for deployment status. To republish manually, choose **Run workflow** there and select `main`.

### macOS: first login-item registration

`SMAppService.mainApp.status` can return `.notFound` before the main app has a Background Task Management record. Do not disable the registration control for this state. Expose it as `missing`, explain that registration has not yet happened, and permit an explicit user action to call `register()`. Do not register automatically at launch or while reading state. Keep `.requiresApproval` separate and direct the user to System Settings.

Verified on macOS 27.2.1 (26B131): the installed, Developer ID-signed app reported BTMErrorDomain -95 (`record not found`) and NSPOSIXErrorDomain 3 before registration. The old UI disabled the switch. With `missing` enabled, the installed app successfully transitioned missing → on → off → on. The final state was enabled; an actual logout/login was not performed. `test/settings.mjs` covers the missing-state action and the resulting enabled display.
