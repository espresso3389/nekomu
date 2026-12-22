# Desktop cat (prototype)

[Developer guide](development.md) · [Visits between homes](visits.md)

A Windows overlay in which one cat treats open windows as furniture. It can borrow a cat from your home at nekomu.pet. Without one, it shows the cat that comes with the app.

## Run

Building needs CMake and Visual Studio with the C++ workload. Running needs only the WebView2 runtime, which is part of Windows 11.

- `npm run start:desktop` builds and starts the overlay. Use the tray icon to try an action or quit.
- `npm run package:desktop` also makes the installer, `dist/desktop/x64/nekomu.msix`. See [Installer](#installer).
- `npm run test:desktop` checks behavior in Chrome with made-up windows. It also checks the settings page with a made-up native side. Neither covers the native windows. GitHub runs the same checks with `PERCH_GPU=0` because its computers have no graphics card.

## How it fits together

| File | Role |
| --- | --- |
| [desktop/perch.js](../desktop/perch.js) | Appended to the simulator bundle, in the same scope. Replaces the main loop, the choice of actions and the camera. Rig, gait, jumps and poses are the originals. |
| [desktop/scruff.js](../desktop/scruff.js) | Suspends the rig by the nape while the pointer carries the cat. |
| [desktop/settings.html](../desktop/settings.html) | The settings window. Receives the whole state as JSON and sends back the names of the controls. |
| [scripts/desktop.mjs](../scripts/desktop.mjs) | Builds `dist/desktop/index.html` with a transparent WebGL context, and `settings.html`. |
| [scripts/icon.mjs](../scripts/icon.mjs) | Makes the icons of the app from the site's `src/favicon.svg`. Run it after changing the favicon. |
| [scripts/host.mjs](../scripts/host.mjs) | Builds the native app and the installer. |
| [desktop/windows/](../desktop/windows) | The native app in C++/WinRT. `overlay` is the transparent, topmost, click-through window. `desk` reads window rectangles. `home` talks to nekomu.pet. `settings` is an ordinary window with its own page. `main` has the tray icon. Both pages are embedded, so the result is one file. |

- **Mouse.** The WebView stays click-through. A separate non-activating window follows the projected head and torso, with occluding windows subtracted from its region. A left click pokes the cat. Moving at least four CSS pixels while pressed picks it up. Releasing sets it on the first visible ledge below the pointer or the taskbar. The option 「クリックを透過する」 hides that input window until turned off.
- **Coordinates.** The ledge under the cat is always y = 0 for the rig. `base` holds its real height and each jump rebases it on landing.
- **Hiding.** Windows in front of the cat are planes that write depth and no color. `hide` names the window the cat is behind. Every window above that one hides it too.
- **Going behind.** There is no off-screen teleport. `slipBehind` hops over the edge and really falls: the cat shows again below the window and lands on the next ledge or the taskbar (`landingBehind`). If everything down to the taskbar is covered, it ends up behind the taskbar and looks out there. `lowerBehind` is the other way: the cat backs over the edge, keeps its forepaws on it and peeks from the same window.
- **Height.** Jumps reach 1.8 m (`highJump`). For a higher edge, `scale` leaps at the front of the window and climbs it paw over paw, with rests and slips, provided the lower part of the window is within reach and not covered. Going down more than 1.4 m, the cat uses a ledge in between or looks down first.
- **Ladder.** For a window wholly out of reach, `wish` lets the cat sit below and look up until a ladder hooks over the top edge. It is a last resort, a few minutes apart. The ladder can be taller than the canvas, so it is an element of its own (`#ladder`) under the canvas, clipped by the windows in front. Its holds are the rungs, and cat and ladder swing together about the hooks. If the window closes, the ladder falls.
- **Moving windows.** A leap keeps its own path once the cat is airborne. Near the landing, `checkLanding` follows a small shift, catches an edge within reach, or lets the cat miss. During the crouch it thinks again. `drift.shake` counts quick reversals. Depending on that and the speed, the cat holds on, hops in fright, slips over the edge and hangs, or runs off and avoids that window for a while.
- **Hanging.** `grab` borrows the pose for climbing shoji and puts both forepaws on the edge. Grip runs out faster while the window moves. Once it is still, the cat climbs up.
- **Coming when called.** The settings window opens on the primary screen with headroom above it, and `call` names it to the page. The cat jumps or climbs up. Failing that, it goes behind the taskbar and comes up from behind the window. It stays until the window closes or someone carries it off.
- **Cost.** The canvas is a small rectangle that follows the cat. Only that area is drawn.
- **Overrides.** `perch.js` reassigns `loop`, `within`, `valid` and `findCrossingTarget`. Keep them as function declarations.

## Bringing your own cat

nekomu.pet has no accounts, so there is no provider to sign in with through OAuth. The app borrows the idea of the OAuth device flow instead. A passkey cannot be used inside the app because it belongs to the nekomu.pet origin.

1. The app makes a random key and opens `https://nekomu.pet/#desktop=<SHA-256 of the key>` in the default browser. The fragment is never sent to the server and is no use without the key.
2. The browser already holds the home. It shows six digits worked out from the hash, and the app shows the same ones. The owner compares them and allows it. With no adopted cat there, the owner can adopt one or open the usual home with a passkey first. The request waits for ten minutes.
3. The Worker stores the hash for that home. The app asks `POST /api/v1/desktop/home` every three seconds with its key until it gets an answer.

- **What the key opens.** Name, coat, build, temperament and collar of the adopted cats. No journal, no room, no owner ID and no saving. Apart from reading, it can arrange outings for one cat. The Worker refuses the route to any request with an `Origin`, so no web page can use it. See [desktops.js](../server/desktops.js).
- **Ending it.** From the settings window, or for all computers at once from the sign-in panel on nekomu.pet. An approval nobody picks up lapses after ten minutes. Each home remembers five computers.
- **On the computer.** `%LOCALAPPDATA%\nekomu-perch\home.json` holds the family as last seen and the key, encrypted for the Windows user. The app reads the home once an hour.
- **One cat, one place.** The Worker agrees on the outings of one cat for about a day ahead, each one to three hours long with 15 to 45 minutes at home in between, and stores them in `desktops`. The app keeps the list in `home.json` and the room receives it through `visits`. Both then go by their own clocks, corrected by the time in the last reply, so a sleeping computer or an offline browser still sees the cat leave and return on time. Agreed times never move. The app adds to the end of the list once an hour.
- **When a connection is needed.** For the first outing, for picking another cat, and once the list has run out. Until an answer comes, the agreed outings go on. Whenever the family is at home, the cat that comes with the app keeps the desktop.
- **Calling it off.** Quitting, signing out and shutting down call off the outings if the Worker answers within two seconds. Otherwise the room goes by the list until it runs out, and a restart picks it up. A cat arranged with one computer cannot go to another. A cat visiting another home is called back in time.
- **Changing cats.** `invite` takes the new cat and `changeCats` sends the current one behind the taskbar. The next one looks out from there.
- **Trying it without the live site.** Set `NEKOMU_ORIGIN` to a server on `http://127.0.0.1:`. Other values are ignored. With `NEKOMU_TEST` set, the app runs beside an installed copy and keeps its data in `nekomu-perch-test`, so your own connection stays as it is.

Apply [0007_desktops.sql](../server/migrations/0007_desktops.sql) and [0008_desktop_outings.sql](../server/migrations/0008_desktop_outings.sql) and deploy the Worker before giving the app to anyone.

## Installer

Windows installs an MSIX only if it trusts the signature.

- **By default** the script signs with a test certificate it makes in `dist/desktop/`. To try the installer, add `nekomu-test.cer` to Trusted People for the local computer (needs an administrator), then open the MSIX. Remove the certificate afterwards. Never publish a package signed with it.
- **With your own certificate file** set `NEKOMU_PFX`, `NEKOMU_PFX_PASSWORD` and `NEKOMU_PUBLISHER`. The publisher has to match the subject of the certificate exactly. With `NEKOMU_PUBLISHER` alone the package is left unsigned. The Microsoft Store signs packages itself.
- With developer mode on, `Add-AppxPackage -Register dist/desktop/x64/package/AppxManifest.xml` runs the package without a certificate.
- Add `--arm64` to `scripts/host.mjs` for ARM. This has not been tried.

### Releases

[desktop.yml](../.github/workflows/desktop.yml) builds, tests, signs and publishes the package to Cloudflare on a tag push. The Worker needs its dedicated `DESKTOP` KV binding set up once. Choose a new version for each release.

```sh
git tag desktop-v0.1.3
git push origin desktop-v0.1.3
```

- The tag sets the version of the app and the package. Windows only updates to a higher one, so never reuse a number.
- To try the workflow, start it by hand on `main`. It leaves the signed package as an artifact and publishes nothing.
- The certificate of clairchant LLC is in Azure Key Vault and its key cannot be exported. The `sign` job signs in as `github-nekomu-signing` through OIDC, so GitHub stores no secret. Azure accepts only the `release` environment, which is open to `main` and to `desktop-v*` tags. The identity may use this one certificate.
- **Download page.** [desktop.md](../online/desktop.md) and its [translation](../online/desktop.en.md) become `/desktop/`. The page reads the version and size from `/desktop/update.json` just like the app. The Worker serves `/desktop/nekomu.msix` directly from Cloudflare. The signed package stays in the `nekomu-desktop` namespace across site deployments. Publishing a new version requires no site rebuild.
- **Renewal.** The certificate expires on March 17, 2027. Packages signed before that stay valid because of the timestamp. Give the identity Key Vault Crypto User on the new key and Key Vault Certificate User on the new certificate, then change `AZURE_CERTIFICATE` in the environment. If the subject changes, `NEKOMU_PUBLISHER` changes too and Windows treats the result as a different app, which does not replace the old one.

### Updates

The publish job requests a [GitHub Actions identity token](https://docs.github.com/en/actions/reference/security/oidc) with the signed file's SHA-256 in the audience. [downloads.js](../server/downloads.js) validates the token, repository and owner IDs, release environment, workflow and tag before accepting the matching file. The job needs no Cloudflare credentials. It writes the versioned file first, then advances `latest.json`. Keep older files available for clients that already checked for an update. A rerun of the publish job with the same bytes is safe.

The app reads `/desktop/update.json` and gets the exact package from `/desktop/nekomu.msix?v=0.1.2` for version 0.1.2. Only a newer x64 package with the expected digest, family and version is handed to Windows for signature checks and [deferred registration](https://learn.microsoft.com/en-us/windows/msix/msix-troubleshooting-guide).

A new version is first staged with deferred registration, so that the next start uses it in any case. The page then gets `leave`, takes the cat behind the taskbar (or off the side without one) and answers `away`. Automatic updates let the cat finish what it is doing. They wait while the settings or the menu are open or an app is full screen, and restart only once per version (`update-tried`). 「更新を適用」 hurries the cat, waits about 15 seconds at most and opens the settings again afterwards.

The replacement installs with `ForceTargetAppShutdown` after `RegisterApplicationRestart`, so Windows closes the app, replaces it and starts it again with `--updated`. The outings of a borrowed cat go on meanwhile.

The installed version checks 30 seconds after startup and daily afterwards, retrying an hour after a failure. Opting out under 「更新」 in the settings saves an `updates-off` file beside `home.json`. `click-through` and `capture-off` keep the other two options in the same way. Manual checks still work. Standalone and development builds can check manually and open the download page. Store builds leave updates to the Store.

## Boundaries

- Never move, close or focus the user's windows. Keep clicks outside the cat available to other apps.
- Read positions only. Do not read window titles or contents. Nothing about the desktop leaves the computer. The app contacts nekomu.pet for updates and, with the owner's permission, for a cat.
- Hide while another app is fullscreen.

## Known limits

- Primary screen only, with the taskbar at the bottom.
- The whole room is still built at startup and then hidden. This accounts for much of the memory use. On December 22, 2026 the native part took 12 MB and WebView2 about 610 MB, of which the GPU process took 420 MB.
- The cat climbs up the ladder but never down it. It jumps instead.
- Window positions are polled every 15 ms while the mouse button is down, otherwise about every 90 ms.
