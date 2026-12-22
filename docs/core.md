# The cat in C++ (trial)

A trial to find out whether the website and the desktop app can share one source for the cat's body and motion. It stands, walks, runs, sits, tucks in its paws (loaf) and sleeps curled up, with the glances, twitches and dreams that belong to them. It leaps up, down and across to ledges of any height, slips off an edge, and can give up in the crouch. When the window it jumps to moves or closes, it catches the edge, hangs on, slips or falls. It climbs up the front of a window or a ladder, hops or lowers itself behind one and peeks over the edge. It carries a ball, the springy toy or a plush in its mouth, puts it down, picks it up, bats the ball and boxes with the springy one. It washes a paw and its face, and scratches itself with a hind paw. With room to sprawl it sleeps on its side or its back, alone or around a plush, and it stretches afterwards. It stalks with swinging hips, pounces and pats what it caught, or hits back at a poke. It swats at another cat, flinches when hit or poked, looks where it heard something and watches others run past. It looks up at a hand that strokes it. It can be picked up by the scruff at any moment, swings below the hand, and is set down or falls when let go. That is all the app's cats do. What only the web's cats do is still missing. Neither the public site nor the released app uses it.

- `core/cat.cpp`: the pose. The web runs it as WebAssembly through `core/wasm.cpp`, the app directly.
- `core/leap.cpp`: leaps, after `src/jump.js`. Without what only the room needs: shelves, the cat tower and fights.
- `core/hold.cpp`: hanging, climbing, pulling up, and hiding behind an edge, after `desktop/perch.js`.
- `core/ladder.h`: how the ladder comes down, swings and goes. Its picture comes from `desktop/ladder.js`, which the app uses too.
- `core/toy.h`: how a toy lies, falls, rolls and springs, after `desktop/toys.js`.
- `core/play.cpp`: what a cat does with a toy, after `desktop/perch.js`, `src/plush.js` and `src/objects.js`.
- `core/groom.cpp`: the strokes of washing and scratching, after `src/pose.js`. The app only washes; scratching is there for the web.
- `core/rest.cpp`: sleeping on the side and the back, around a plush too, and stretching, after `src/rest.js`, `src/pose.js` and `src/plush.js`. Rolling about, listening, sitting on one hip and circling before a nap happen only on the web and are not there yet.
- `core/scruff.cpp`: being picked up by the scruff, carried and let go, after `desktop/scruff.js` and `desktop/perch.js`.
- `core/desk.h`: windows as furniture. Where the ledges are, in metres.
- `core/perch.h`, `core/perch.cpp`: what one cat decides to do on the desktop, after `desktop/perch.js`.
- `core/desktop.cpp`: what the cats share: who comes, the toys, the pointer and the messages from the host.
- `core/then.h`: small lists, and what to do once something is done.
- `core/walk.h`: leads a cat through the plan that the checks share.
- `core/lab.js`: runs the JavaScript original without the room, as the reference. `core/desk-lab.js` does the same for the page of the desktop cats.
- `core/wasm-desk.cpp`: the whole desktop as WebAssembly, for the check only. `core/wasm-lib.cpp` stands in for the C library.
- `scripts/bake.mjs`: takes the shaders that three.js puts together, the meshes and all values out of Chrome and prepares them for Direct3D, so the look is written only once.
- `core/window.cpp`: shows up to three cats, each in a window of its own, with Direct3D 11 and DirectComposition, without a browser.

## Checks

These need clang, Chrome and the Windows SDK (`fxc.exe`).

```sh
node scripts/lab.mjs && node scripts/core.mjs          # Prepare
node test/core.mjs                                     # Do the bones agree with JavaScript?
node test/core-desk.mjs                                # Do the cats decide the same? CORE_SEEDS=5,6 and CORE_STEPS
node test/core-look.mjs                                # Does the web's picture stay the same?
node scripts/bake.mjs 2 0,1,2 && node test/core-window.mjs   # Does the app's picture match the web's?
dist/core/window.exe show 20 3 [low] [leaps | holds | ladder | toys | grooming | resting | running | stalking | swatting | lifting]   # Show three for 20 s and measure; low takes the frugal GPU
```

## Results on 2026-12-23

| | |
| --- | --- |
| Bones, ten cats with strays among them, 69000 steps each | At most 5e-13 apart |
| Desktop with three cats and toys, 172 random scenarios of 15000 steps each | At most 1e-11 apart. One scenario parts ways where a value meets a limit within the last digit |
| One step of motion | JavaScript about 0.07 ms, WebAssembly about 0.02 ms, with ten pages at work at once |
| Picture on the web, 102 poses | At most 31 values differ, by 1 or 2 of 255. In one pose, where the shadow of the cheek meets the fur, about 50 values differ by up to 5 |
| Picture in the app, three cats in 103 poses each, toys by themselves among them | Blocks of 8×8 pixels are at most 0.8 of 255 apart on average in the body and 5.0 along the outline. One step late, a leap is 24 to 107 apart along the outline, and the check fails |
| Trial with three cats, about 27 pictures/s each | 3.6 % of a core, 103 MB private memory |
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

The app's row is not like for like: 0.1.7 was measured as it was in use, with an unrecorded number of cats, and it also watches windows and handles toys. GPU load was not measured.

`Cat` knows one cat at a time. Who swats at whom, and what the other one does about it, is decided in `core/perch.cpp`. In `test/core.mjs` a plan takes the part of the other cat.

None of the files in `core/` but `window.cpp` knows Windows, so that a version for macOS can share them. A host tells `Desktop` where the windows and the pointer are and asks where each cat is; how a new cat looks comes from the host through `Looks`.

`test/core-desk.mjs` opens, drags, shakes and closes windows, moves and presses the pointer, and calls the cats at random, the same for JavaScript and C++. Both draw from one sequence of random numbers, so they part for good after the first difference. It fails unless rare events such as greetings, fights and ladders came up. Where two choices are equally good, neither side may leave it to rounding: `beside` and `roomy` say which one wins.

Each window covers only the 440×320 CSS pixels that these poses can fill, instead of 760×640, and moves along with a leap. It has to be that tall for a cat at full stretch below a high ledge. The cats share render targets, shaders and meshes; long fur has a mesh of its own.

A stray's gait comes from the seed of its coat. `Traits::seedling` has to carry that seed, not the cat's number.

`core/lab.js` leaves room to sprawl only for the naps that ask for it. How a cat sleeps depends on its habits and on how cold it is, so the lab sets the day of the year. `test/core.mjs` fails unless a glance, a twitch, each kind of dream, each way to sleep and each kind of leap came up in the comparison.

A sleeping cat's bare cheek rests on the floor. To find its lowest point, the core gets the points of the cheek from the mesh (`Cat::cheeks`).

`Cat::p` is measured from the ledge under the cat, whose height is `Cat::base`. A landing moves the height from one to the other. A slip from a ledge that a window has pulled below its landing hops up onto it.

A window in front of the cat is drawn into the depth buffer only, at the depth of the glass, so it cuts off exactly what is behind it. The trial has no real windows; it leaves the glass invisible.

A ladder has a window of its own below the cat's. The picture is put together once from a baked ladder with four spaces, and DirectComposition turns it about the hooks.

A toy is drawn together with the cat that has it, so that paws and muzzle overlap it properly. Alone it has a window of 264×240 CSS pixels, drawn again only when it moves. Toys are baked as a few shapes that are drawn many times over, each time with a matrix and a colour. That keeps all 57 plush designs, whole or torn, at about 150 KB plus their shapes.

The pictures compared are the 440×320 CSS pixels that a window shows, not the whole 760×640.

The app never lets a climbing cat lose its grip when the window is shaken: `hang.grip` stops at 0 and only a value below that would count. The port keeps this, and a cat that hangs without climbing does fall. Decide on it when the app switches over.

`test/core-window.mjs` allows a single block along the outline to be further off than one in the body, because it is chance whether a hair meets a sample.
