# Desktop app for Windows and macOS

[Developer guide](development.md) · [Visits between homes](visits.md)

On Windows and macOS, up to three cats at a time treat open windows as furniture. Cats from your home at nekomu.pet can come too. Without a home, cats that come with the app and strays visit.

## Run

### Windows

Building needs CMake, Visual Studio with the C++ workload, the Windows SDK and Chrome. Running needs Direct3D 11, or else the processor draws. Only the settings need the WebView2 runtime, which is part of Windows 11.

- `npm run start:desktop` builds and starts the overlay. Use the tray icon to try an action or quit.
- `npm run package:desktop` also makes the installer, `dist/desktop/x64/nekomu.msix`. See [Installer](#installer).
- `npm run package:desktop:windows` builds both Windows installers with one set of baked assets. Install the MSVC ARM64 build tools alongside the x64 tools. The second installer is `dist/desktop/arm64/nekomu-arm64.msix`.

### macOS

Use a Mac with Apple silicon and macOS 13 or later. Building needs the Xcode command line tools and Chrome.

- `npm run start:desktop:macos` builds and opens `dist/desktop/macos/NekomuPerch.app`. Use the cat icon in the menu bar to open settings or quit.
- `npm run package:desktop:macos` also makes the disk image, `dist/desktop/macos/nekomu.dmg`.

### Tests

`npm run test:desktop` checks what the cats do on simulated windows, with the app's C++ compiled to WebAssembly (needs clang), and the settings page in Chrome with a simulated native host. It does not cover the native windows. [core.md](core.md) has more checks, including rendering tests.

On a Mac, the release build also runs [mac-updates.swift](../test/mac-updates.swift). To run it locally, use `swiftc -target arm64-apple-macosx13.0 desktop/macos/{Updates,MacUpdate}.swift test/mac-updates.swift -o dist/desktop/mac-updates && dist/desktop/mac-updates` after the build. It uses a fake release service and exchanges temporary directories to exercise rollback without touching an installed app.

## How it fits together

The desktop apps and website share the [C++ core](core.md) that builds and moves the cats. Each native host tells the core about the desktop and draws the result. Only the settings page uses a web view, with WebView2 on Windows and WKWebView on macOS.

| File | Role |
| --- | --- |
| [desktop/ladder.js](../desktop/ladder.js) | The picture of the ladder, which `scripts/bake.mjs` takes into the app. |
| [desktop/settings.html](../desktop/settings.html) | The settings window. Receives the whole state as JSON and sends back the names of the controls. |
| [scripts/desktop.mjs](../scripts/desktop.mjs) | Builds `dist/desktop/settings.html`. |
| [scripts/icon.mjs](../scripts/icon.mjs) | Makes the icons of the app from the site's `src/favicon.svg`. Run it after changing the favicon. |
| [scripts/bake.mjs](../scripts/bake.mjs) | Takes the shaders, meshes and colors of the cats out of the simulator in Chrome, into `dist/core/scene.bin`. Needs `scripts/lab.mjs` before it. With `BAKE_GPU=0` it runs without a graphics card. |
| [scripts/host.mjs](../scripts/host.mjs) | Builds the native app and the installer. |
| [desktop/macos/](../desktop/macos) | The Swift host calls the C++ core through `bridge.cpp`. `Desk.swift` reads window positions and the Dock bounds. `MetalGpu.swift` and `Screen.swift` draw the cats. `Motion.swift` checks for nearby movement when screen recording is allowed. `main.swift` manages the menu bar icon. |
| [desktop/windows/](../desktop/windows) | The native app in C++/WinRT. `overlay` keeps the cats going: a high-resolution timer, the pointer, the windows and the region that takes clicks. `screen` shows their pictures in one transparent, topmost, click-through window through DirectComposition, and `direct3d` draws them. `desk` reads window rectangles. `motion` computes coarse 256×256-tile luma diffs around the cats on a low-priority thread. `home` talks to nekomu.pet and `visitors` turns its answer into cats. `settings` is an ordinary window with its own page. `main` has the tray icon. The baked cats and the page are embedded, so the result is one file. |

- **Several cats.** `Desktop` holds three seats, each with a `Perch`. On the same ledge `roomy` prefers 0.52 m between stops and allows 0.36 m on a narrow ledge. In `walkAlong` a follower slows to leave about one body length. Cats passing each other step to opposite sides. The nearer cat is drawn last, ignoring small shifts in depth. Pairs in a meeting set their own spacing. A cat can walk over to a friend or jump to a different ledge and look again after landing. 「猫の動作」 → 「ほかの猫にあいさつ」 skips the wait for a chance meeting. It still needs a resting companion and room to approach.
- **Meeting.** `Desktop::interact` advances one shared plan after both cats step. Affection and energy influence whether the cats sit shoulder to shoulder, groom each other or trade swats. A visitor can curl up beside a resting cat or tap it and run. The pursuer waits for a head start. A new task on either side, a lost ledge or a departure ends the meeting. `checkCompanions` and `checkInterruptedMeeting` in [perch.mjs](../test/perch.mjs) check contact, turn-taking, separation during a chase, picking up a cat and closing the window.
- **Coming and going.** `casting` compares who should be there with who is. Cats from home come first. `visitors` adds the others: with no home they rotate, with one or two adopted cats strays fill up, and with more a stray comes only to an empty desktop. That takes 10 to 40 seconds. Visits last 10 to 60 minutes. `depart` gives the reason for leaving and `vanish` is the moment nobody sees the cat. Cats can leave at either side of the screen, walk out along a window that reaches the edge or slip behind the Windows taskbar or macOS Dock.
- **Toys.** A cat may bring its favorite plush, another plush, a ball or the springy toy. Picking up, putting down and napping with a plush reuse the poses of the room. In the mouth the toy is `c.parcel`, which leaps do not make the cat drop. Lying around, a toy has a sheet of its own. Between 4 and 1.5 minutes before the end of a visit the cat may leave without it and come back for it, so the room never counts a cat as home while it still returns to the desktop.
- **Near the top.** Windows from 20 pixels below the top of the screen can be stood on, so only the feet show. Peeking needs 120 pixels (`headroom`).
- **Mouse.** The window with the cats stays click-through. A separate non-activating window follows the projected heads and torsos (including cats climbing the front of a window) and idle toys, with occluding windows subtracted for each entity. A left click pokes the nearest cat or nudges an idle toy. Moving at least four CSS pixels while pressed picks up the cat or toy. Releasing sets it on the first visible ledge below the pointer or at the bottom of the screen.
- **Size and motion.** Settings → 「一般」 lets the user scale the cats from 0.25× to 4× (stored in `cat-scale`). `motion` samples 1024×768 CSS pixels around one awake cat after another (~2.5 Hz in all, 16×16 samples per 256×256 tile) in memory and passes on only the strongest changed tile centroids so cats can look toward or watch moving window content while ignoring themselves and the cursor. Reading the whole screen instead took 7.6 % of a core at 5120×2160, more than all the rest of the app.
- **Coordinates.** The ledge under the cat is always y = 0 for the rig. `base` holds its real height and each jump rebases it on landing.
- **Hiding.** Windows in front of the cat write the nearest depth and no color. `hide` names the window the cat is behind. Every window above that one hides it too. When a cat peeks out, only a narrow strip along its own window's top edge uses the depth of the paws. The rest of the window still covers the whole cat. `checkPeek` in [core-scene.mjs](../test/core-scene.mjs) checks the pixels before and after the paws hook over the edge and with another window in front.
- **Going behind.** There is no off-screen teleport. `slipBehind` hops over the edge — diagonally into the depth of the desktop when there is room along the ledge — and really falls: the cat reappears below the window and lands on the next ledge or at the bottom of the screen (`landingBehind`). If windows cover the whole way down, the cat peeks out from behind the taskbar or Dock. `lowerBehind` is the other way: the cat backs over the edge, keeps its forepaws on it and peeks from the same window.
- **Height.** Jumps reach 1.8 m (`highJump`). For a higher edge, `scale` leaps at the front of the window and climbs it paw over paw, with rests and slips, provided the lower part of the window is within reach and not covered. Going down more than 1.4 m, the cat uses a ledge in between or looks down first.
- **Ladder.** For a window wholly out of reach, `wish` lets the cat sit below and look up until a ladder hooks over the top edge. It is a last resort, a few minutes apart. The ladder can be taller than the cat's picture, so it has one of its own below, clipped by the windows in front. Its holds are the rungs, and cat and ladder swing together about the hooks. If the window closes, the ladder falls.
- **Moving windows.** A leap keeps its own path once the cat is airborne. Near the landing, `checkLanding` follows a small shift, catches an edge within reach, or lets the cat miss. During the crouch it thinks again. `drift.shake` counts quick reversals. Depending on that and the speed, the cat holds on, hops in fright, slips over the edge and hangs, or runs off and avoids that window for a while.
- **Hanging.** `grab` borrows the pose for climbing shoji and puts both forepaws on the edge. Grip runs out faster while the window moves. Once it is still, the cat climbs up.
- **Coming when called.** The settings window opens on the primary screen with headroom above it, and `Call` names it to the cats. One cat answers and jumps or climbs up. Failing that, it slips behind the taskbar or Dock and comes up from behind the window. It stays until the window closes or someone carries it off.
- **Cost.** Each picture is a small rectangle that follows its cat. Only that area is drawn. Cats that sit or sleep are drawn less often, and toys only when they move. Behind a fullscreen app nothing runs but the look at the desktop every 90 ms.
- **Losing the graphics card on Windows.** When the driver restarts or another adapter takes over, `Direct3D` throws. `Overlay` drops everything that belongs to the device and builds it anew a second later. The cats go on where they were. Without a usable card at the start, Windows' own renderer (WARP) draws.

## Inviting your own cats

nekomu.pet has no accounts, so there is no provider to sign in with through OAuth. The app borrows the idea of the OAuth device flow instead. A passkey cannot be used inside the app because it belongs to the nekomu.pet origin.

1. The app makes a random key and opens `https://nekomu.pet/#desktop=<SHA-256 of the key>` in the default browser. The fragment is never sent to the server and is no use without the key.
2. The browser already holds the home. It shows six digits worked out from the hash, and the app shows the same ones. The owner compares them and allows it. With no adopted cat there, the owner can adopt one or open the usual home with a passkey first. The request waits for ten minutes.
3. The Worker stores the hash for that home. The app asks `POST /api/v1/desktop/home` every three seconds with its key until it gets an answer.

- **What the key opens.** Name, coat, build, temperament, collar and favorite plush of the adopted cats. No journal, no room, no owner ID and no saving. Apart from reading, it can arrange outings. The Worker refuses the route to any request with an `Origin`, so no web page can use it. See [desktops.js](../server/desktops.js).
- **Ending it.** From the settings window, or for all computers at once from the sign-in panel on nekomu.pet. An approval nobody picks up lapses after ten minutes. Each home remembers five computers.
- **On the computer.** Both apps refresh the home about once an hour and keep the last response and connection key in `home.json`. Windows encrypts the key for the current user and stores the file in `%LOCALAPPDATA%\nekomu-perch`. macOS stores the key unencrypted in `~/Library/Application Support/nekomu-perch/home.json` with owner-only permissions (`0600`).
- **One cat, one place.** Nobody picks a cat. The Worker decides for about a day ahead who goes out (`wander`) and stores it in `desktops.party`. There are up to three seats. The first is empty for less than a minute between visits, the others for longer. Cats that have been at home for longest go next, and each rests for at least 15 minutes. The app keeps the list in `home.json` and the room receives it through `visits`. Both then go by their own clocks, corrected by the time in the last reply, so a sleeping computer or an offline browser still sees the cat leave and return on time. Agreed times never move. The app adds to the end of the list once an hour.
- **When a connection is needed.** For the first outing and once the list has run out. Until an answer comes, the agreed outings go on. Whenever the family is at home, a stray keeps the desktop.
- **Older apps.** Up to 0.1.5 the app asks for one cat with `cat` instead of `party`. The Worker still answers and stores that in `cat` and `plan`.
- **Calling it off.** Quitting, signing out and shutting down call off the outings if the Worker answers within two seconds. Otherwise the room goes by the list until it runs out, and a restart picks it up. A cat is never planned for two computers at the same time. A cat visiting another home is called back in time.
- **Trying it without the live site.** Set `NEKOMU_ORIGIN` to a server on `http://127.0.0.1:`. Other values are ignored. With `NEKOMU_TEST` set, the app runs beside an installed copy and keeps its data in `nekomu-perch-test`, so your own connection stays as it is.

Apply [0007_desktops.sql](../server/migrations/0007_desktops.sql), [0008_desktop_outings.sql](../server/migrations/0008_desktop_outings.sql) and [0011_desktop_party.sql](../server/migrations/0011_desktop_party.sql) and deploy the Worker before giving the app to anyone.

## Installer

Windows installs an MSIX only if it trusts the signature.

- **By default** the script signs with a test certificate it makes in `dist/desktop/`. To try the installer, add `nekomu-test.cer` to Trusted People for the local computer (needs an administrator), then open the MSIX. Remove the certificate afterwards. Never publish a package signed with it.
- **With your own certificate file** set `NEKOMU_PFX`, `NEKOMU_PFX_PASSWORD` and `NEKOMU_PUBLISHER`. The publisher has to match the subject of the certificate exactly. With `NEKOMU_PUBLISHER` alone the package is left unsigned. The Microsoft Store signs packages itself.
- With developer mode on, `Add-AppxPackage -Register dist/desktop/x64/package/AppxManifest.xml` runs the package without a certificate.
- To build only the ARM64 installer, run `npm run package:desktop -- --arm64`. With baked assets already available, use `node scripts/host.mjs --msix --arm64`.
- Run `./test/windows-packages.ps1` in PowerShell after building both packages. It checks each manifest, the shared version and publisher, and the machine type of the packaged executable. It needs no installation or certificate trust.

### Start at login

The switch under 「一般」 is off by default. The settings page reads the system state when it opens and when it regains focus. Only an explicit toggle requests a change. The choice stays on this computer and is independent of automatic updates.

- The Windows package declares a disabled [StartupTask](https://learn.microsoft.com/en-us/uwp/api/windows.applicationmodel.startuptask) named `NekomuLogin`. If Windows requires the user to re-enable it, the page links to Startup Apps. A policy-controlled switch is read-only.
- A standalone Windows executable manages a `nekomu.lnk` shortcut in the current user's Startup folder. Turn the switch off before moving the executable. A packaged build never uses this fallback.
- The Mac app uses [SMAppService.mainApp](https://developer.apple.com/documentation/servicemanagement/smappservice). If approval is required, use the link to Login Items in System Settings.

### Releases

[desktop.yml](../.github/workflows/desktop.yml) builds, tests, signs and publishes each platform's package to Cloudflare on a platform-specific tag push. The Worker needs its dedicated `DESKTOP` KV binding set up once. Choose a new version for each release; Windows and macOS versions advance independently.

```sh
# Windows (x64 and ARM64 MSIX)
git tag windows-v0.1.3
git push origin windows-v0.1.3

# macOS (Apple Silicon DMG)
git tag macos-v0.1.0
git push origin macos-v0.1.0
```

- The tag sets the version of the app and the package. Windows only updates to a higher one, so never reuse a number.
- To try the workflow, start it by hand on `main` (and choose `all`, `windows`, or `macos`). It leaves the signed packages as artifacts and publishes nothing.
- Before the first dual-architecture Windows release, deploy the Worker and download page with the ARM64 routes. The page shows the ARM64 button once its first release is available. A single `windows-v*` tag signs and verifies both packages before uploading either one.
- **Windows signing.** The certificate of clairchant LLC is in Azure Key Vault and its key cannot be exported. The `sign-windows` job signs in as `github-nekomu-signing` through OIDC, so GitHub stores no secret. Azure accepts only the `release` environment, which is open to `main`, `windows-v*`, and `macos-v*` tags. The identity may use this one certificate.
- **macOS signing and notarization.** The `sign-macos` job runs in the `release` environment without checking out the repository. It imports the Developer ID Application certificate into a temporary keychain, signs `NekomuPerch.app` with Hardened Runtime, builds and signs `nekomu.dmg`, notarizes it via `xcrun notarytool`, and staples the ticket. Configure these secrets in the `release` environment:
  - `APPLE_CERTIFICATE_BASE64`: Base64-encoded `.p12` Developer ID Application certificate
  - `APPLE_CERTIFICATE_PASSWORD`: Password for the `.p12` file
  - `APPLE_SIGNING_IDENTITY`: Full signing identity name (for example `Developer ID Application: ... (TEAMID)`)
  - `APPLE_NOTARY_KEY_BASE64`: Base64-encoded App Store Connect API Key (`.p8`)
  - `APPLE_NOTARY_KEY_ID`: App Store Connect API Key ID
  - `APPLE_NOTARY_ISSUER_ID`: App Store Connect API Issuer ID
- **Download page.** [desktop.md](../online/desktop.md) and its [translation](../online/desktop.en.md) become `/desktop/`. The page reads the same version and size feeds as the apps. The Worker serves the signed packages directly from Cloudflare. They stay in the `nekomu-desktop` namespace across site deployments. Publishing a new version requires no site rebuild.
- **Renewal.** The Windows certificate expires on March 17, 2027. Packages signed before that stay valid because of the timestamp. Give the identity Key Vault Crypto User on the new key and Key Vault Certificate User on the new certificate, then change `AZURE_CERTIFICATE` in the environment. If the subject changes, `NEKOMU_PUBLISHER` changes too and Windows treats the result as a different app, which does not replace the old one.

### Updates

The publish jobs request a [GitHub Actions identity token](https://docs.github.com/en/actions/reference/security/oidc) with the upload endpoint and signed file's SHA-256 in the audience. [downloads.js](../server/downloads.js) validates the token, repository and owner IDs, release environment, workflow and platform tag (`windows-v*` or `macos-v*`) before accepting the matching file. The ARM64 upload goes to `/api/v1/desktop/publish/arm64` under the Windows tag. The other uploads use `/api/v1/desktop/publish`. Each writes its versioned file first, then advances its own feed. Keep older files available for clients that already checked for an update. If an upload fails, rerun the publish job with the same signed artifacts.

| Build | Feed under `/desktop/` | Download | KV metadata |
| --- | --- | --- | --- |
| Windows x64 | `update.json` | `nekomu.msix` | `latest.json` |
| Windows ARM64 | `update-arm64.json` | `nekomu-arm64.msix` | `latest-arm64.json` |
| macOS | `update-macos.json` | `nekomu.dmg` | `latest-macos.json` |

On macOS, [Updates.swift](../desktop/macos/Updates.swift) schedules checks of `/desktop/update-macos.json`. The signed app must be in a writable `/Applications` or `~/Applications` folder. A development build or a copy on a disk image can check manually and open the download page. Users of v0.3.0 or earlier need one manual upgrade.

[MacUpdate.swift](../desktop/macos/MacUpdate.swift) fetches the versioned DMG without cookies or redirects and checks the exact size and SHA-256. Before mounting the image read-only it checks the Developer ID team, identifier and notarization. It checks the copied app separately, including both version fields. The [code signing requirements](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements/) pin the team and the respective identifiers of the image and app. Keep them in sync with the signing job when changing distribution identities.

The Mac stages the new bundle on the same volume. After the cats hide, `renamex_np` exchanges the two directories atomically. Launch Services [starts a new instance](https://developer.apple.com/documentation/appkit/nsworkspace/openconfiguration/createsnewapplicationinstance) and the new instance waits for the old process to release the lock. If the launch request fails, the exchange is reversed and the old cats return. The app never requests administrator privileges.

On Windows the installed build selects the feed. An x64 installation continues receiving x64 updates even on an ARM PC. The app pins the version with `?v=0.1.2` for version 0.1.2. Only a newer package with the expected digest, family, architecture and version is handed to Windows for signature checks and [deferred registration](https://learn.microsoft.com/en-us/windows/msix/msix-troubleshooting-guide).

The Windows package is first staged with deferred registration, so that the next start uses it in any case. It installs with `ForceTargetAppShutdown` after `RegisterApplicationRestart`, so Windows closes the app, replaces it and starts it again with `--updated`.

On both platforms, the cats slip behind the taskbar or Dock or leave by the side. The core signals `away` once none is in sight. Automatic updates let the cats finish what they are doing. They wait while the settings or the menu are open or an app is full screen, and restart only once per version (`update-tried`). 「更新を適用」 hurries the cats, waits about 15 seconds at most and opens the settings again afterwards. The outings of borrowed cats continue across the restart.

The installed version checks 30 seconds after startup and daily afterwards, retrying an hour after a failure. Opting out under 「バージョン情報」 in the settings saves an `updates-off` file beside `home.json`. `capture-off` and `cat-scale` keep the general options in the same way. Manual checks still work. Standalone and development builds can check manually and open the download page. Store builds leave updates to the Store.

## Boundaries

- Never move, close or focus the user's windows. Keep clicks outside the cat available to other apps.
- Read window positions and coarse in-memory tile luminance diffs only. Do not read window titles, text or keystrokes. Nothing about the desktop is stored or leaves the computer. The app contacts nekomu.pet for updates and, with the owner's permission, for a cat.
- Hide while another app is fullscreen.

## Known limits

- Cats stay on the primary screen. They use the Windows taskbar or macOS Dock as a ledge when it is at the bottom.
- The cat climbs up the ladder but never down it. It jumps instead.
- Window positions are polled every 15 ms while the mouse button is down, otherwise about every 90 ms.
- Only leaps, swings, falling toys and moving windows are drawn at up to 60 frames per second. Walks get about 30, cats at rest 20 and sleeping cats 10. The region that takes clicks follows a cat every frame only while the pointer is near, otherwise about every 150 ms.
- The climbing cat never loses its grip, however hard the window is shaken. A cat that only hangs does fall.
