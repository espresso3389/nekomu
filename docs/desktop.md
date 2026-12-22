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
| [desktop/windows/](../desktop/windows) | Transparent, topmost, click-through window. Sends window rectangles and the pointer position to the page. |

- **Height.** The ledge under the cat is always y = 0 for the rig. `base` holds its real height and each jump rebases it on landing.
- **Hiding.** Windows in front of the cat are planes that write depth and no color. `hide` names the window the cat is behind. Every window above that one hides it too.
- **Cost.** The canvas is a small rectangle that follows the cat. Only that area is drawn.
- **Overrides.** `perch.js` reassigns `loop`, `within`, `valid` and `findCrossingTarget`. Keep them as function declarations.

## Boundaries

- Never move, close or focus the user's windows, and never intercept a click.
- Read positions only. Do not read window titles or contents. Nothing leaves the computer.
- Hide while another app is fullscreen.

## Known limits

- Primary screen only, with the taskbar at the bottom.
- The whole room is still built at startup and then hidden. This accounts for much of the memory use, about 720 MB including WebView2 when measured on December 22, 2026.
- Window positions are polled every 15 ms while the mouse button is down, otherwise about every 90 ms.
