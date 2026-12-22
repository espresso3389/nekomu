# The cat in C++ (trial)

A trial to find out whether the website and the desktop app can share one source for the cat's body and motion. It stands, walks, sits, tucks in its paws (loaf) and sleeps curled up, with the glances, twitches and dreams that belong to them. Sleeping on the side or the back, leaps, ladders, toys and grooming are still missing. Neither the public site nor the released app uses it.

- `core/cat.cpp`: the pose. The web runs it as WebAssembly through `core/wasm.cpp`, the app directly.
- `core/lab.js`: runs the JavaScript original without the room, as the reference.
- `scripts/bake.mjs`: takes the shaders that three.js puts together, the meshes and all values out of Chrome and prepares them for Direct3D, so the look is written only once.
- `core/window.cpp`: shows up to three cats, each in a window of its own, with Direct3D 11 and DirectComposition, without a browser.

## Checks

These need clang, Chrome and the Windows SDK (`fxc.exe`).

```sh
node scripts/lab.mjs && node scripts/core.mjs          # Prepare
node test/core.mjs                                     # Do the bones agree with JavaScript?
node test/core-look.mjs                                # Does the web's picture stay the same?
node scripts/bake.mjs 2 0,1,2 && node test/core-window.mjs   # Does the app's picture match the web's?
dist/core/window.exe show 20 3 [low]                   # Show three for 20 s and measure; low takes the frugal GPU
```

## Results on 2026-12-22

| | |
| --- | --- |
| Bones, ten cats with strays among them, 8700 steps each | At most 8e-15 apart |
| One step of motion | JavaScript about 0.08 ms, WebAssembly about 0.015 ms |
| Picture on the web, five poses | At most two values differ, by 1 of 255 |
| Picture in the app, three cats in five poses | Blocks of 8×8 pixels are 0.7 to 1.4 of 255 apart on average, 23 at most |
| Trial with one cat, about 26 pictures/s | 1.9 % of a core, 86 MB private memory |
| Trial with three cats, about 26 pictures/s each | 2.3–3.0 % of a core, 95–101 MB private memory |
| App 0.1.7 on the same PC for 20 s | 11.4 % of a core, 545 MB private memory |

The app's row is not like for like: 0.1.7 was measured as it was in use, with an unrecorded number of cats, and it also watches windows and handles toys. GPU load was not measured.

Each window covers only the 360×228 CSS pixels that these poses can fill, instead of 760×640. That took one cat from 117 to 86 MB. Leaps and ladders will need more room. The cats share render targets, shaders and meshes; long fur has a mesh of its own.

A stray's gait comes from the seed of its coat. `Traits::seedling` has to carry that seed, not the cat's number.

`core/lab.js` leaves no room to sprawl, so every nap there is a curled up one. `test/core.mjs` fails unless a glance, a twitch and each kind of dream came up in the comparison.
