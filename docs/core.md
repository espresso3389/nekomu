# The cat in C++ (trial)

A trial to find out whether the website and the desktop app can share one source for the cat's body and motion. It only stands, walks and sits. Neither the public site nor the released app uses it.

- `core/cat.cpp`: the pose. The web runs it as WebAssembly through `core/wasm.cpp`, the app directly.
- `core/lab.js`: runs the JavaScript original without the room, as the reference.
- `scripts/bake.mjs`: takes the shaders that three.js puts together, the meshes and all values out of Chrome and prepares them for Direct3D, so the look is written only once.
- `core/window.cpp`: shows one cat with Direct3D 11 and DirectComposition, without a browser.

## Checks

These need clang, Chrome and the Windows SDK (`fxc.exe`).

```sh
node scripts/lab.mjs && node scripts/core.mjs          # Prepare
node test/core.mjs                                     # Do the bones agree with JavaScript?
node test/core-look.mjs                                # Does the web's picture stay the same?
node scripts/bake.mjs 2 && node test/core-window.mjs   # Does the app's picture match the web's?
dist/core/window.exe show 20 [low]                     # Show it for 20 s and measure; low takes the frugal GPU
```

## Results on 2026-12-22

| | |
| --- | --- |
| Bones, five cats, 5400 steps each | At most 6e-15 apart |
| One step of motion | JavaScript about 0.06 ms, WebAssembly about 0.014 ms |
| Picture on the web | Two values differ by 1 of 255, all others are the same |
| Picture in the app | About 2.4 of 255 apart on average, mostly along edges and hairs |
| Trial with one cat, 1140×960, about 26 pictures/s | 1.4–1.7 % of a core, 117–120 MB private memory |
| App 0.1.7 on the same PC for 20 s | 11.4 % of a core, 545 MB private memory |

The last two rows are not like for like: 0.1.7 was measured as it was in use, with an unrecorded number of cats, and it also watches windows and handles toys. GPU load was not measured.

About 60 MB of the trial's memory are its render targets. Fitting them to the cat should save some of that, but this has not been tried.
