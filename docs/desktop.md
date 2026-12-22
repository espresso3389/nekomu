# Desktop cat (prototype)

[Developer guide](development.md) · [Visits between homes](visits.md)

A Windows overlay in which one cat treats open windows as furniture. This stage tests whether that feels good. It has no sign-in and does not share data with nekomu.pet yet.

## Run

Requires Windows, the .NET 10 SDK and the WebView2 runtime.

- `npm run start:desktop` builds and starts the overlay. Use the tray icon to try an action or quit.
- `npm run test:desktop` checks behavior in Chrome with made-up windows. It does not cover the native overlay.

## How it fits together

| File | Role |
| --- | --- |
| [desktop/perch.js](../desktop/perch.js) | Appended to the simulator bundle, in the same scope. Replaces the main loop, the choice of actions and the camera. Rig, gait, jumps and poses are the originals. |
| [scripts/desktop.mjs](../scripts/desktop.mjs) | Builds `dist/desktop/index.html` with a transparent WebGL context. |
| [scripts/icon.mjs](../scripts/icon.mjs) | Makes the app and tray icon from the site's `src/favicon.svg`. Run it after changing the favicon. |
| [desktop/windows/](../desktop/windows) | Transparent, topmost, click-through window. Sends window rectangles and the pointer position to the page. |

- **Coordinates.** The ledge under the cat is always y = 0 for the rig. `base` holds its real height and each jump rebases it on landing.
- **Hiding.** Windows in front of the cat are planes that write depth and no color. `hide` names the window the cat is behind. Every window above that one hides it too.
- **Going behind.** There is no off-screen teleport. `slipBehind` hops over the edge and really falls: the cat shows again below the window and lands on the next ledge or the taskbar (`landingBehind`). If everything down to the taskbar is covered, it ends up behind the taskbar and looks out there. `lowerBehind` is the other way: the cat backs over the edge, keeps its forepaws on it and peeks from the same window.
- **Height.** Jumps reach 1.8 m (`highJump`). For a higher edge, `scale` leaps at the front of the window and climbs it paw over paw, with rests and slips, provided the lower part of the window is within reach and not covered. Going down more than 1.4 m, the cat uses a ledge in between or looks down first.
- **Ladder.** For a window wholly out of reach, `wish` lets the cat sit below and look up until a ladder hooks over the top edge. It is a last resort, a few minutes apart. The ladder can be taller than the canvas, so it is an element of its own (`#ladder`) under the canvas, clipped by the windows in front. Its holds are the rungs, and cat and ladder swing together about the hooks. If the window closes, the ladder falls.
- **Moving windows.** A leap keeps its own path once the cat is airborne. Near the landing, `checkLanding` follows a small shift, catches an edge within reach, or lets the cat miss. During the crouch it thinks again. `drift.shake` counts quick reversals. Depending on that and the speed, the cat holds on, hops in fright, slips over the edge and hangs, or runs off and avoids that window for a while.
- **Hanging.** `grab` borrows the pose for climbing shoji and puts both forepaws on the edge. Grip runs out faster while the window moves. Once it is still, the cat climbs up.
- **Cost.** The canvas is a small rectangle that follows the cat. Only that area is drawn.
- **Overrides.** `perch.js` reassigns `loop`, `within`, `valid` and `findCrossingTarget`. Keep them as function declarations.

## Boundaries

- Never move, close or focus the user's windows, and never intercept a click.
- Read positions only. Do not read window titles or contents. Nothing leaves the computer.
- Hide while another app is fullscreen.

## Known limits

- Primary screen only, with the taskbar at the bottom.
- The whole room is still built at startup and then hidden. This accounts for much of the memory use, about 720 MB including WebView2 when measured on December 22, 2026.
- The cat climbs up the ladder but never down it. It jumps instead.
- Window positions are polled every 15 ms while the mouse button is down, otherwise about every 90 ms.
