# The cat in C++

One source for the cat's body and motion, for both the desktop app ([desktop.md](desktop.md)) and the website. The JavaScript original is still there: the C++ is checked against it, and it stands in where a browser has no WebAssembly. It stands, walks, runs, sits, tucks in its paws (loaf) and sleeps curled up, with the glances, twitches and dreams that belong to them. It leaps up, down and across to ledges of any height, slips off an edge, and can give up in the crouch. When the window it jumps to moves or closes, it catches the edge, hangs on, slips or falls. It climbs up the front of a window or a ladder, hops or lowers itself behind one and peeks over the edge. It carries a ball, the springy toy or a plush in its mouth, puts it down, picks it up, bats the ball and boxes with the springy one. It washes a paw and its face, and scratches itself with a hind paw. With room to sprawl it sleeps on its side or its back, alone or around a plush, and it stretches afterwards. It stalks with swinging hips, pounces and pats what it caught, or hits back at a poke. It swats at another cat, flinches when hit or poked, looks where it heard something and watches others run past. It looks up at a hand that strokes it. It can be picked up by the scruff at any moment, swings below the hand, and is set down or falls when let go. That is all the app's cats do. For the web it also rolls about, listens on its side, rests on one hip and circles the spot before a nap. The released app uses it since 0.1.11. What is left to do for the website is [below](#on-the-way-to-the-web).

- `core/cat.cpp`: the pose. The web runs it as WebAssembly through `core/wasm.cpp`, the app directly.
- `core/leap.cpp`: leaps, after `src/jump.js`. Without what only the room needs: shelves, the cat tower and fights.
- `core/hold.cpp`: hanging, climbing, pulling up, and hiding behind an edge, after `desktop/perch.js`.
- `core/ladder.h`: how the ladder comes down, swings and goes. Its picture comes from `desktop/ladder.js`, which the app uses too.
- `core/toy.h`: how a toy lies, falls, rolls and springs, after `desktop/toys.js`.
- `core/play.cpp`: what a cat does with a toy, after `desktop/perch.js`, `src/plush.js` and `src/objects.js`.
- `core/groom.cpp`: the strokes of washing and scratching, after `src/pose.js`. The app only washes; scratching is there for the web.
- `core/rest.cpp`: sleeping on the side and the back, around a plush too, and stretching, after `src/rest.js`, `src/pose.js` and `src/plush.js`. Rolling about and listening happen only on the web. So do resting on one hip and circling before a nap, which are in `core/cat.cpp`.
- `core/scruff.cpp`: being picked up by the scruff, carried and let go, after `desktop/scruff.js` and `desktop/perch.js`.
- `core/site.h`, `core/site.cpp`, `core/wasm-site.cpp`: the same body for the cats of the web's rooms. The page keeps each cat's state and hands it over for every pose.
- `src/core.js`: the page's side of that, which also puts the bones, the coat's values and the shadows where three.js draws them from.
- `src/core.wasm`: the compiled core for the website, embedded in the HTML. It is checked in, so building the site needs no compiler. After changing the C++, run `node scripts/core.mjs` and commit it too. It holds a fingerprint of its source (`scripts/core-source.mjs`), and `npm test` fails when they differ.
- `core/shadow.js`: computes each pose both ways, for `test/core-site.mjs`.
  It also calls the room's part of a pose, `src/roles.js`, whenever the core comes to that point. `Encounter` in `core/cat.h` holds what the usual pose has to know about it, `Ways` how the body takes part in a mode that only the room has.
- `core/desk.h`: windows as furniture. Where the ledges are, in metres.
- `core/perch.h`, `core/perch.cpp`: what one cat decides to do on the desktop, after `desktop/perch.js`.
- `core/desktop.cpp`: what the cats share: who comes, the toys, the pointer and the messages from the host.
- `core/then.h`: small lists, and what to do once something is done.
- `core/walk.h`: leads a cat through the plan that the checks share.
- `core/lab.js`: runs the JavaScript original without the room, as the reference. `core/desk-lab.js` does the same for the page of the desktop cats.
- `core/script.h`: tells a desktop what happens through a list of numbers, for the checks.
- `core/wasm-desk.cpp`: the whole desktop as WebAssembly, for the check only. `core/wasm-lib.cpp` stands in for the C library.
- `core/pets.h`, `core/pets.cpp`: who a cat is, as its owner chose at nekomu.pet or as a stray drew, and what follows from that: its habits, size and coat. After `src/cats.js`, `src/household.js`, `src/markings.js` and `src/visitors.js`. `scripts/pets.mjs` takes the tables of all 100 cats from there.
- `core/look.h`: what the shaders have to know about one cat's coat.
- `core/wardrobe.h`, `core/wardrobe.cpp`: dresses the cats that come to the desktop, and draws strays.
- `scripts/bake.mjs`: takes the shaders that three.js puts together, the meshes and all values out of Chrome and prepares them for Direct3D, so the look is written only once. `scripts/models.mjs` lists the cats that sit for it.
- `core/mesh.h`, `core/mesh.cpp`: unpacks the meshes.
- `core/painter.h`, `core/painter.cpp`: which surfaces make up a cat with its toys, in which order and with which values.
- `core/gpu.h`: what the painter needs from a graphics system.
- `core/stage.h`, `core/stage.cpp`: where on the screen each cat, ladder and toy goes, which one is in front and which needs a new picture, after `paint` in `desktop/perch.js`.
- `desktop/windows/direct3d.cpp`: `core/gpu.h` with Direct3D 11.
- `desktop/windows/screen.cpp`: puts the pictures on the screen with DirectComposition.
- `core/window.cpp`: a program for the checks, which shows three cats among the real windows without a browser, and draws into files for the checks. `scripts/window.mjs` compiles it.

## On the way to the web

A pose consists of two things: how a cat's body works, which the core has as well as `src/pose.js`, and what the room adds, such as fights, the shoji, meals, the litter box and the tunnel (`src/roles.js`). Only the first is there twice. The room's part stays in JavaScript, and the core calls it.

1. Done: the core knows every motion that needs neither another cat nor a thing in the room.
2. Done: the core computes every pose of the room's cats, and asks the page at fixed places in between. The gaze, the tail and the scene (`roomStart`, `roomScene`) are asked for in each pose. The functions that move one part of the body (`roomBody`, `roomHead`, `roomPaw` and so on) are only called when something of the kind goes on. Leaps come from `src/jump.js`, since the shelves, the tower and falling asleep off the rim have forms of their own.
3. Done: the page draws the bones of the core. They are copied to `c.m`, `c.head` and so on after each pose, where the room reads them as before. `bundle(..., { core: false })` leaves the core out, for the desktop page and the labs that compare with JavaScript.
4. The JavaScript that the core replaces goes. The checks against it go with it, so pictures and bones recorded before take its place.

The page has to stay one file that works offline, so the core is embedded in it. That adds about 280 KB, or 100 KB compressed, until the JavaScript goes. Older browsers, such as Chrome before 115, refuse to compile so much at once while the page starts. They get the JavaScript for now. Once that is gone, the page has to wait for the core instead.

## Checks

These need clang, Chrome and the Windows SDK (`fxc.exe`).

```sh
node scripts/lab.mjs && node scripts/core.mjs          # Prepare
node test/core.mjs                                     # Do the bones agree with JavaScript?
node test/core-site.mjs rooms                          # Do the cats of the rooms? Also: scenarios, room5 or part of a scenario's name
node test/core-desk.mjs                                # Do the cats decide the same? CORE_SEEDS=5,6 and CORE_STEPS
node test/core-look.mjs                                # Does the web's picture stay the same?
node test/core-pets.mjs                                # Are the cats the same, and the strays?
node test/core-home.mjs                                # Does the app understand the cats of nekomu.pet? After bake.mjs
node scripts/bake.mjs 2 && node test/core-window.mjs   # Does the app's picture match the web's?
node test/core-scene.mjs                               # And a whole desktop? SCENES=0,2 and SCENES_KEEP=1
dist/core/window.exe show 20 [100] [low] [strays]      # Show three cats for 20 s and measure; size in percent, low takes the frugal GPU
dist/core/window.exe look strays.bgra 42 8             # Eight strays side by side, 1760 by 200 pixels
```

`test/core-site.mjs` moves each cat twice from the same state, by the page and by the core (`core/shadow.js`), and compares bones, coat, shadows, every number that the pose leaves in the cat, and the random numbers drawn. With `OLD=<commit>` the page's own `src/rest.js` and `src/pose.js` of that commit take the place of the core. That shows whether a change to the page's pose, meant to change nothing, really does not.

## Results on 2026-12-23

| | |
| --- | --- |
| Bones, ten cats with strays among them, 90000 steps each | At most 6e-12 apart |
| Cats of the web's rooms: five rooms left to themselves, 621,015 poses, and all scenarios of the browser tests, 501,732 poses | At most 3e-14 apart |
| One pose on the website, everything included | JavaScript about 0.030 ms, the core about 0.014 ms. It starts in about 1 ms |
| Pictures of the website, four rooms at twelve moments | They differ in a few hundred of 1.8 million values, mostly by 1 of 255, as much as two runs with the JavaScript do |
| Desktop with three cats and toys, 172 random scenarios of 15000 steps each | At most 1e-11 apart. One scenario parts ways where a value meets a limit within the last digit |
| One step of motion | JavaScript about 0.07 ms, WebAssembly about 0.02 ms, with ten pages at work at once |
| Picture on the web, 102 poses | At most 31 values differ, by 1 or 2 of 255. In one pose, where the shadow of the cheek meets the fur, about 50 values differ by up to 5 |
| 2000 cats: each as it is, with random choices of an owner, and strays | No difference at all in habits, size, colours and markings |
| Picture in the app, four cats in 103 poses each, toys by themselves among them | Blocks of 8×8 pixels are at most 1.2 of 255 apart on average in the body and 4.5 along the outline. A missing bell fails the check. The eyes are too small for that, so all values and the number of triangles are compared as well |
| Meshes, shaders and pictures of toys for all cats | 9.8 MB, about 3.5 MB compressed. Before, each cat brought its own, 26.6 MB for three |
| Whole desktops, 180 pictures at six sizes and densities | Blocks of 8×8 pixels are about 1.0 of 255 apart on average in the body and up to 4.1 along the outline. A picture off by one pixel, a window that covers nothing or a wrong order fails |
| Trial with three cats among the real windows for 20 s, with ladders and toys as they come | 7.1 % of a core and 107 MB private memory on the fast GPU, 4.7 % and 105 MB on the frugal one, though with fewer pictures |
| The same with three strays and the shared meshes | 4.8 % of a core and 94 MB private memory on the fast GPU, at 35 rounds/s |
| Earlier trial, each cat in its own window and led by a plan: three cats, about 27 pictures/s each | 3.6 % of a core, 103 MB private memory |
| Trial with three cats that keep leaping and hanging on, about 61 pictures/s each | 7.9 % of a core, 103 MB private memory |
| Trial with two cats and their ladders, about 63 pictures/s each | 8.5 % of a core, 106 MB private memory |
| Trial with three cats and a toy each, about 45 pictures/s each | 6.7 % of a core, 106 MB private memory |
| Trial with three cats that groom, about 26 pictures/s each | 3.5 % of a core, 104 MB private memory |
| Trial with three cats that sleep sprawled and stretch, about 23 pictures/s each | 2.5 % of a core, 105 MB private memory |
| Trial with three cats that run to and fro, about 32 pictures/s each | 4.9 % of a core, 103 MB private memory |
| Trial with three cats that stalk and pounce, about 34 pictures/s each | 5.2 % of a core, 102 MB private memory |
| Trial with three cats that swat and get hit, about 25 pictures/s each | 2.8 % of a core, 105 MB private memory |
| Trial with three cats that get picked up, about 35 pictures/s each | 6.3 % of a core, 104 MB private memory |
| App 0.1.7 on the same PC for 20 s | 11.4 % of a core, 545 MB private memory |
| The app on this C++, three cats, for 20 s | 7.3 % of a core, 1.4 % of the GPU, 96 MB private memory, 65 MB of video memory |
| App 0.1.9 as it was in use, during the same 20 s | 23 % of a core, 0.9 % of the GPU, 594 MB private memory, 323 MB of video memory |
| Compiled by Visual Studio instead of clang, 180 pictures of whole desktops | The same decisions and pictures |

The older apps were measured as they were in use, with an unrecorded number of cats. The GPU's load counts the app's own processes, not the system that puts the pictures together.

`Cat` knows one cat at a time. Who swats at whom, and what the other one does about it, is decided in `core/perch.cpp`. In `test/core.mjs` a plan takes the part of the other cat.

None of the files in `core/` but `window.cpp` knows Windows, so that a version for macOS can share them. It needs its own `Gpu`, with the shaders translated for Metal, and something like `screen.cpp`. A host tells `Desktop` where the windows and the pointer are and asks where each cat is. It gives `Wardrobe` the date, random numbers for strays and what a home says about its cats.

`test/core-desk.mjs` opens, drags, shakes and closes windows, moves and presses the pointer, and calls the cats at random, the same for JavaScript and C++. Both draw from one sequence of random numbers, so they part for good after the first difference. It fails unless rare events such as greetings, fights and ladders came up. Where two choices are equally good, neither side may leave it to rounding: `beside` and `roomy` say which one wins.

A cat's picture covers only the 440×320 CSS pixels that these poses can fill, instead of 760×640, and moves along with a leap. It has to be that tall for a cat at full stretch below a high ledge. The cats share render targets, shaders and meshes.

Every coat is computed in the shaders. All plain coats share one pair, and those drawn for a single cat share another, so a new cat needs only about 40 numbers and no browser. The meshes are the same but for the snub face, which replaces a stretch of each, and for female cats, who leave out the end. Collars and bells come in two sizes, for short and long fur. `scripts/bake.mjs` stops if two cats differ in anything else.

The meshes are packed by column with only the change from row to row, and hairs by what their three corners have in common. The installer's own compression does the rest. `test/core-window.mjs` compares each byte after unpacking. The four weights of a corner always add up to 255. If they do not, a straight edge such as the collar's gets ragged.

`desktop/perch.js` and the lab use the light of a clear midday. Before, the light depended on the hour and the weather when the app was started and then stayed, so cats could look bluish all day.

A stray's gait comes from the seed of its coat. `Traits::seedling` has to carry that seed, not the cat's number.

`core/lab.js` leaves room to sprawl only for the naps that ask for it. How a cat sleeps depends on its habits and on how cold it is, so the lab sets the day of the year. `test/core.mjs` fails unless a glance, a twitch, each kind of dream, each way to sleep and each kind of leap came up in the comparison.

A sleeping cat's bare cheek rests on the floor. To find its lowest point, the core gets the points of the cheek from the mesh (`Cat::cheeks`).

`Cat::p` is measured from the ledge under the cat, whose height is `Cat::base`. A landing moves the height from one to the other. A slip from a ledge that a window has pulled below its landing hops up onto it.

A window in front of the cat is drawn into the depth buffer only, at the depth of the glass, so it cuts off exactly what is behind it. Any number of windows can do so, each at its own depth.

All pictures are in one window over the whole screen that lets clicks through. The system composes them, so places, order and contents change in the same moment. A window for each cat would also show up on the next monitor when a cat walks off the edge.

A picture sits on whole pixels of the screen and makes up for the rest itself, as in `desktop/perch.js`. It has at most two pixels per CSS pixel and gets coarser for very large cats, which the system then stretches.

A ladder has a picture of its own below all cats. It is put together from a baked ladder with four spaces and turned about the hooks. Windows in front of its own and the taskbar are cut out of it. It grows and shrinks with the cats as a whole; before, its rails and hooks kept their width at any size.

A toy is drawn together with the cat that has it, so that paws and muzzle overlap it properly. Alone it has a picture of 264×240 CSS pixels, drawn again only when it moves. Toys are baked as a few shapes that are drawn many times over, each time with a matrix and a colour. That keeps all 57 plush designs, whole or torn, at about 150 KB plus their shapes.

`test/core-window.mjs` compares the 440×320 CSS pixels that a picture of the app has. `test/core-scene.mjs` lets the page run a random desktop, has the app replay it and compares the whole screen, so anything cut off would show. A toy that fades away has not come up there.

The app never lets a climbing cat lose its grip when the window is shaken: `hang.grip` stops at 0 and only a value below that would count. The port keeps this for as long as it is checked against JavaScript. A cat that hangs without climbing does fall.

`test/core-window.mjs` allows a single block along the outline to be further off than one in the body, because it is chance whether a hair meets a sample.
