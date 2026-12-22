# My cats and visits to other homes

[Original roadmap](roadmap.md) · [Developer guide](development.md)

In the online edition, cats decide when to go out and visit someone else’s open home. Sometimes they come back carrying a souvenir. The standalone HTML works offline.

## How it works today

- Tap the name at top left to open **Cat list**. Every cat in the room appears once, along with family cats outside or out for a walk. Tap a name to follow a cat in the room or **›** to open a profile. Visitors’ profiles are read-only.
- A new home starts with five strays without collars. Choose **Adopt** in a profile, name the cat and save. You can adopt up to 20 cats. They keep the personality, face, build and coat you first saw. In a family cat’s profile you can read the journal or change the collar and bell.
- Use the order controls in a profile to rearrange your family. Switch cats with the top arrows and save your changes together. Even after confirming **Remove from family**, you can cancel until you press **Save**. Saving clears that cat’s journal, friendships and favorite toy record. You cannot remove the last family cat or a cat out for a walk.
- Use **+** and **−** to set the regular count from 1 to 40, including family cats out for a walk. Reducing the count keeps the family intact. Strays fill extra places. Up to ten visitors can join them. At 40 cats, strays make room for guests. You may briefly see more cats as they pass through the door.
- Each cat can go out once per day, resetting at midnight in Japan. Curiosity, sleepiness, hunger, playfulness and personality influence departures. Cats finish sleeping or playing first and decide for themselves when to leave.
- At the door, family cats on their way out go first, then guests, then strays. Arrivals and departures take turns. `node test/door-timing.mjs 20,40 3 10` times both directions while ten guests trade places with strays.
- A device displaying the room checks in about every 20 seconds. Homes active in the last 45 seconds take priority. With no match the cat takes a short walk. Outings last at most one hour of real time. The server keeps the deadline even when the page closes. **Call home** shortens the remaining time to at most 15 seconds, plus the time to enter through the door.
- A guest uses its generated name. The owner’s chosen name, home ID, journal and inventory stay private. Appearance and personality are the same as at home.

The following scenarios also explore possible future behavior, including how hosts respond to visitors.

## What happens in the two rooms

Komugi slips out through the cat door. At home, an empty bed and an “Out for a walk” label are all you see. A little later, the flap at Suzu’s house swings without warning. Komugi peers in, touches noses with Suzu and joins in a tug of war over a bear. Some days he falls asleep right there. Other days he makes one lap of the room and leaves.

Someone at home presses “Call home” and Komugi’s ears twitch at Suzu’s house. He unfolds his paws, stands up and heads for the door. A little later he comes home carrying the bear. He leaves a short entry, “I stopped by Suzu’s house,” and a bear on the floor. If it becomes a favorite, he can hug it tight the next night.

| Stage | At home | At the host’s house |
| --- | --- | --- |
| Departure | The cat heads out alone or you send it for a walk. Once through the door, it leaves the room. | No warning. |
| Arrival | The cat is out. You can leave the host’s room unopened. | The flap moves. A visitor enters with its own coat and personality. |
| Stay | You can call the cat back. It must return before another outing. | The visitor plays with the resident cats, naps or finds a toy to take home. |
| Return trip | “On the way home.” The cat is still absent. | Play stops and the visitor leaves. An item taken away disappears from its spot. |
| Homecoming | The cat enters through the door. The visit and any gift are recorded once. | The visit ends and the home can welcome another cat. |

## What the two rooms share

- The server determines ownership, home, destination, trip times and the fate of any gift. A cat can visit only one home at a time and an item can go home with only one visitor.
- Each browser computes the walking, contact, sleeping poses and calls visible there. Frame-by-frame positions and joints stay local. The owner’s record shows the visit and the item received. Leave unobserved play undescribed.
- The original proposal calls for both homes to opt in. Prefer hosts currently present. Use only in-game house names. Let hosts pause visits, ask a guest to leave and decline future visits from that cat. If there is no match, the cat walks around the neighborhood and comes home.
- Visits to empty homes come later. The trip clock keeps running while the page is closed. On reopening, show only cats currently present and list finished visits in the history. Resume an ongoing visit on free floor or a bed, skipping a second entrance.

### Individual differences

Choose the length of a visit once at departure. A cautious cat might peek in for a dozen seconds, a curious one stay a few minutes and one that loves the bed stay for a quarter of an hour. Weight the choices by previous visits, familiarity and sleepiness that day, keeping short visits possible. A first-time guest pauses at the door with ears turning. A regular heads for a favorite cushion and looks for it in its new location if the furniture has moved.

## Recall and timing in the original design

The timing examples below describe the prototype. The current polling interval and recall limit appear under [How it works today](#how-it-works-today).

Record departure, arrival, departure from the host and homecoming on the server clock as `departAt`, `arriveAt`, `leaveAt` and `homeAt`. Intervals include the start and exclude the end. Homecoming is independent of browser frame counts and host responses.

| When recall arrives | Server action | On screen |
| --- | --- | --- |
| Outbound | Cancel the visit and start the return trip. Award no item or visit entry. | The host’s door stays shut. |
| During a stay | Let T be acceptance time. Leave at the earlier of the scheduled departure and T + 10 s. Return at the earlier of the scheduled homecoming and T + 20 s. | Turn, stand and head for the exit. Finish any jump first. Put down belongings without a confirmed transfer. |
| Already returning | Update the return time only if it can move earlier. | Continue the homecoming animation without restarting it. |
| Already home, repeated presses or stale notification | Return the settled result for the same trip ID. Leave any new trip alone. | The cat enters only once. |

On a normal connection aim for roughly 30 seconds or less from pressing the button to seeing the cat at home. For example, allow entry at T + 20 s and use the remaining time for delivery and the entrance animation. At the host’s end, prioritize a route to the door by the exit deadline. In a jam, shorten the exit at the doorway or behind furniture. Returning residents take priority over new guests. A tendency to linger or slow playback leaves the deadline unchanged.

- Show “Sending” right away and the expected return once accepted. If the request fails to reach the server, show “Unsent” and retry with the same ID. The 30-second target cannot be guaranteed while offline.
- Initially poll for changes about every 5 seconds while a home is open. Apply current state immediately from action responses. Estimate deadlines from the server time in the response and the device’s monotonic clock. Advance the display when time expires even without a notification. Fetch again when the page becomes visible.
- Give the last confirmed guest display a short lifetime if the host disconnects. For example, after 15 seconds without an update, move the guest out of sight and suspend item transfers. If the same visit continues on reconnection, rejoin near the door.
- Trip deadlines keep advancing during pause. Reconcile occupants on resume. Across tabs discard responses older than the latest version received.

## Bringing something home

Choose a quantity and type under Toys to drop plush toys in different colors and outfits. Up to ten can be in the room at once, excluding favorites. The two halves of a toy torn in a tug count as one.

1. A visitor may take home a toy it picks up. Family favorites are protected even when their owners are outside.
2. The host sends the trip ID, item ID, type, outfit and fragment. The server checks that the visit is active and that the item is neither a saved favorite nor another home’s property. Each trip allows one item. Once confirmed, the visitor leaves with the toy in its mouth.
3. At homecoming the toy appears under **Toys → Souvenirs**. If there is space, the cat carries it in or, if already back, leaves it by the entrance. If the page was closed or ten toys were already out, take it from the list later. If another visitor takes it home again, it leaves the previous home’s list.

## Saving rooms and cats

Regular places and guest places are counted separately. Keep persistent records at the owner’s home separate from temporary visit state in both cases.

| Entity | Persistent data | Changes from the current implementation |
| --- | --- | --- |
| Resident | Immutable cat ID, name, markings, generated palette, pattern parameters and version, collar color, bell, build, paw preference, personality, affection and favorite item IDs | Use [cats.js](../src/cats.js) profiles as candidates. Keep personality and size independent of array position, generation order and later random draws. |
| Home | Home ID, public name, guest settings, layout version, furniture types, positions and orientations | Derive collisions, perches, landings, scratching surfaces and passages together from the [room.js](../src/room.js) layout. |
| Entry and exit | Resident or guest, trip ID, direction and deadline | Separate a specific cat’s departure from the end-of-list departures in [door.js](../src/door.js). Release pairs, play partners and seat reservations on exit. |
| Relationships | Pair of cat IDs, recent visits and familiarity | Replace temporary indices in [social.js](../src/social.js) with persistent IDs so another cat cannot inherit a relationship on reentry. |
| Plush toy | Item ID, type, outfit ID, fragment, owner, availability and location | Separate [plush.js](../src/plush.js) rendering objects from inventory records. |

In the browser, Arrange room lets you drag furniture and rugs and rotate furniture in 90° steps. The cat door and entrance clearance stay fixed. Before saving, check overlaps, routes, climbing access, landing spots and box openings. Resting cats generally move with their furniture. Jumping cats return to walkable floor. Stop the save if another tab changed the layout. Online, compare per-home versions to handle changes during visits.

## Sign in with a passkey

Sign-in is optional. Starting the room or renaming a cat brings up no sign-in prompt. Choose **Sign in** at the bottom of Cat list. The button changes to **Signed in** for a home with a passkey, including in watch mode. The standalone HTML and static site use local saves only.

| Action | What happens |
| --- | --- |
| New here? Create a passkey | Review the current home and create a passkey for it. |
| Sign in with a passkey | Verify with the same passkey to load your adopted cats and room. |
| Open on a device that already has a home | Compare names and counts and choose a home. Return to either through the sign-in panel. Each can have its own passkey. |
| Open one home on several devices | Motion is independent on each device. A new device starts in watch mode and leaves the save unchanged. **Continue on this device** loads the latest record and transfers saving to this device. |

### Proposed guidance on passkey storage and spare keys

Explain home storage separately from passkey availability across devices. On [Windows](https://support.microsoft.com/ja-jp/accounts-billing/security/create-save-passkey), saving to “This Windows device” ties a key to that PC. Players can also choose a sync-capable provider such as Microsoft Password Manager. With [iCloud Keychain on iPhone and Mac](https://support.apple.com/ja-jp/109016) or [Google Password Manager in Chrome on Android and Windows](https://developers.google.com/identity/passkeys/supported-environments?hl=ja), availability also depends on provider, account and sync settings.

The proposed messages use the [WebAuthn backup eligibility and state flags](https://www.w3.org/TR/webauthn-3/#sctn-credential-backup) verified at registration or authentication to distinguish the following cases.

| Passkey state | Message after registration |
| --- | --- |
| Device-bound (BE=0) | “This passkey works only on this device. You can add a spare before changing devices.” |
| Eligible, backup unconfirmed (BE=1, BS=0) | “Check passkey sync settings to use this key on other devices.” |
| Backed up (BE=1, BS=1) | “Choose Sign in with a passkey on a device that can use this passkey.” |

Backup state can change. Avoid promising synchronization to a specific device. The current implementation allows one key per home. Spare keys are future work.

### Saving and switching homes

- **Before registration**, the online edition already [saves locally](../src/household.js) and [backs up to the server](../online/client.js). Standalone HTML saves only on the device.
- **At first registration**, the Worker identifies the home by the device key. After verifying the passkey, it stores the association between public key and owner ID in D1. A visit identifies each cat by its number within the home paired with the owner ID.
- **On interruption or disconnection**, preserve the original save and check registration status the next time the home opens.
- **After registration**, retrieve the same home on other devices. If another home is already open, show names and counts before switching. Never merge homes automatically or resend an older version.

### Authentication and redirects

- Use discoverable passkeys. Set `residentKey: "required"` for registration and `allowCredentials: []` when opening a home. Require device user verification for both. The Worker verifies short-lived single-use challenges per purpose, permitted origins, RP ID, user verification and the authentication signature. Identify the owner from the verified credential. See [registration](https://developers.google.com/identity/passkeys/developer-guides/server-registration) and [authentication](https://developers.google.com/identity/passkeys/developer-guides/server-authentication).
- After authentication store only a revocable session ID in a [cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies). Use the same HTTPS host with `Secure`, `HttpOnly`, `SameSite=Lax` and `Path=/`. Also check the source of state-changing requests.
- Assume devices support [passkey sync or authentication with a nearby phone](https://fidoalliance.org/passkeys-2/). A future version could let an owner add a spare before changing devices, require reauthentication for changes and retain the last key. Recovery after losing every key remains open for review before public release. Exclude cat names and save files as proof of identity.
- GitHub Pages redirects to the new site and leaves storage at the old origin untouched.

## Online saves on Cloudflare Workers

- The [Worker](../server/worker.js) identifies the home and handles a device key in an HttpOnly cookie. The API uses the same origin.
- [Backups](../online/snapshot.js) include adopted cats, affinity, belongings, journals, the regular count and furniture layout. Guests and strays stay off the family roster.
- [Deployment and migration](development.md#deployment-and-migration) covers D1 configuration and deployment.
- [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/) serves the simulator and research notes. The Worker handles `/api/` on the same host. Video playback supports seeking.

### Proposed extensions for visits

- Start with a Worker and one D1 database. Map authenticated players to their homes on the server. Check room reads and writes, visits, recalls and gift reservations. Send only the information needed for a visitor’s appearance and gestures. Keep the standalone HTML free of network and login requirements.
- Decide location and transfers on the primary. See [D1 read routing](https://developers.cloudflare.com/d1/best-practices/read-replication/) and [D1 batch operations](https://developers.cloudflare.com/d1/worker-api/d1-database/). Use conditional updates and uniqueness constraints. Tie subsequent history and item changes only to the ID and version of a successful preceding update. A zero-row update raises no SQL error. Read back the committed result in that case.
- Compute elapsed transitions on read. Settle history and ownership at the next read or write. An empty site needs no per-second processing.
- If concurrent use makes delays or polling load a problem, add [Durable Object WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) per home to announce only the changed version. Clients can recover missed notifications by fetching again. Allow for retries of [alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) and keep homecoming independent of notification delivery.

### Minimum records and operations

| Record | Main constraints |
| --- | --- |
| Home, cat, furniture, item | Track owner and version. Use a departure snapshot for a traveling cat’s appearance and personality. |
| Trip | Cat, source, host, four timestamps, recall acceptance time, cancellation and version. One unsettled trip per cat. Settle any completed return before another departure. |
| Souvenir | Use the item ID as primary key and require a unique trip ID. Confirm the transfer and update the return deadline together. Keep the item off the list until the return time. |
| Operation and history | Detect retries by user and operation ID. Deduplicate events by trip ID and event type. Return the current committed state even on failure. |

The main operations fetch a home, edit cats, save a layout, start a walk, recall a cat, bring back a plush toy and list souvenirs. Visit status includes server time, guests, cats away, deadlines and items in transit. Hosts cannot change a guest’s name or personality.

## Implementation roadmap

| Stage | Playable result | Checks before moving on |
| --- | --- | --- |
| 1 (complete) | Adopt a stray, choose a name and save. | Appearance, affinity and favorites survive reload and reordering. |
| 2 | One room with movable furniture. | Every layout permits a round trip from door to bed. Furniture, box, scratching and toy contact tests pass. |
| 3 | Two local rooms sharing a test clock. | Reproduce outbound travel, short and long stays, return trips and empty-pawed returns. A cat never lives on both screens at once. |
| 4a (complete) | Deploy to Workers with device keys and automatic backups. | Check redirects from the old site, standalone HTML and research notes. |
| 4b (complete) | Register and open each home with a passkey and switch between watching and saving. | Verify other devices and existing homes can coexist. Spare keys, revocation and recovery remain open. |
| 5 (complete) | Spontaneous walks, visits to active homes and recall. | Check date boundaries, returning after page closure, watch mode and guest limits. |
| 6 (complete) | Bring back one toy and save it as a souvenir. | Check favorite protection, retries, deadlines, the same item at both doors and retrieval after reload. |
| 7 | Pilot visits with a small group. | Check recovery, traffic, refusing visits and settling returns and gifts on deletion. |

See [household storage, arrivals and departures](development.md#my-cats-persistence-arrivals-and-departures) in the developer guide.

The first prototype should tell us whether the two screens offer different pleasures. Can a gift found on your return make you wonder, “Where have you been?” Can a host recognize a familiar visitor and think, “Oh, you’re back”?
