// A saved order determines who should be here. The door handles one actual
// cat at a time, even if the order changes halfway through a crossing.
// Only the cat actually in the passage may walk beyond the room boundary.
let requested = 5, ownedCount = 0, passenger = null;
const doorwayClip = [new T.Plane(V(1, 0, 0), 3.6)];
renderer.localClippingEnabled = true;

const homeOrder = profiles.map((p) => p.id), rank = homeOrder.slice();
let lastResident = null;
// Everyone who still has to pass, in either direction. The two directions
// take turns, but nobody holds the door for long for a cat that is stuck.
let doorTraffic = 0, lastWay = 'leave', doorFree = 0;
function isResident(c) {
  return c !== passenger && (rank[c.id] < plannedCats.length || c === lastResident);
}
function residents() {
  let n = 0;
  for (const c of cats) if (isResident(c)) n++;
  return n;
}
function cancelExit(c) {
  if (!c.exit) return;
  c.exit = null;
  if (!c.flight) act(c, 'wait', 0.65);
}
function arrangeRoom() {
  cats.sort((a, b) => rank[a.id] - rank[b.id]);
  // If every cat was replaced, keep one available for commands until the
  // first new resident has actually made it through the door.
  lastResident = null;
  if (plannedCats.length && !cats.some(isResident)) lastResident = cats.find((c) => c !== passenger);
  for (const c of cats) if (isResident(c)) cancelExit(c);
  if (!selected || !isResident(selected)) select(cats.find(isResident));
}
function count(n, persist = true) {
  requested = Math.round(cl(n, Math.max(1,awayCats.size), roomLimit));
  planRoom();
  arrangeRoom();
  if (!plannedCats.length) focusMode(false);
  if (persist) saveHousehold();
  $('number').textContent = catCount(requested);
  $('minus').disabled = requested <= Math.max(1,awayCats.size);
  $('plus').disabled = requested === roomLimit;
  still = 0;
  status();
}
function passageParts(c) {
  return [c.model, c.hair, c.strap, c.charm, c.shadow, c.cheekShadow, ...c.paws].filter(Boolean);
}
function startPassage(c, entering) {
  passenger = c;
  lastWay = entering ? 'enter' : 'leave';
  act(c, entering ? 'enter' : 'leave');
  c.heading = entering ? PI / 2 : -PI / 2;
  for (const part of passageParts(c)) {
    part.material.clippingPlanes = doorwayClip;
    part.material.clipShadows = true;
  }
}
function crossDoor(c, dt) {
  const entering = c.mode === 'enter';
  const boost = doorTraffic > 5 ? mix(1, entering ? 2.8 : 2.3, sm(5, 30, doorTraffic)) : 1;
  const pace = (entering ? 0.86 * c.nature : cl(c.exit.pace, 0.64, 1.12)) * boost;
  c.speed = damp(c.speed, pace, 9, dt);
  const bend = sm(-2.92, landing.x, c.p.x);
  c.p.x += (entering ? 1 : -1) * c.speed * dt;
  const z = mix(doorZ, landing.z, bend);
  c.p.z = damp(c.p.z, z, 22, dt);
  c.heading = (entering ? PI / 2 : -PI / 2) - 0.85 * sin(PI * bend);
  c.dir += ang(c.heading - c.dir) * (1 - Math.exp(-9 * dt));
  c.root.rotation.y = c.dir;
}
function finishPassage(c) {
  passenger = null;
  doorFree = t;
  for (const part of passageParts(c)) part.material.clippingPlanes = null;
  if (c.mode === 'leave') {
    if (c.parcel) {
      vanishPlush(c.parcel,2);
      c.parcel = null;
    }
    cats.splice(cats.indexOf(c), 1);
    c.root.visible = false;
    c.exit = null;
    if (!isOurs(c.id)) {
      for (const key of affinityMap.keys()) if (key.split(':').includes(String(c.id))) affinityMap.delete(key);
      if (c.favoritePlush) c.favoritePlush.vanishAt = t + 20;
      c.favoritePlush = c.lastPlush = null;
    }
  } else {
    const hurry = requested - cats.length > 5;
    go(c, choose(c, rn(hurry ? 1.8 : 1.25, 3.4), rn(0.53, 1.49)),
      c.plush ? 'carry' : hurry || c.habit === lively ? 'sprint' : 'walk');
  }
  arrangeRoom();
}
function prepareExit(c) {
  // Finish a jump, climb out of a box or get down from furniture first.
  c.onPerch = c.queue = null;
  if (c.flight) return;
  if (leaveTube(c)) return;
  if (tucked(c)) return exitDen(c);
  const waking = c.mode === 'nap' || c.mode === 'roll' || c.mode === 'plushNap';
  disconnect(c);
  for (const other of cats) {
    if (other.flock?.leader === c || other.snuggleWith === c) clearFlock(other);
  }
  if (c.place) return drop(c);
  const crowdExit = doorTraffic > 5;
  const mood = rand();
  const rush = c.parcel || crowdExit || (!waking && mood < (c.habit === lively ? 0.82 : 0.26));
  const pace = rush ? 1.74 : c.habit.linger ? 0.55 : 0.82;
  const delay = crowdExit ? (waking ? rn(0.3, 0.65) : 0) : waking ? rn(1.3, 2.4) : rush ? 0 : rn(0.25, 1.1);
  c.exit = { pace: pace * c.nature, ready: t + delay, position: -1 };
  act(c, c.parcel ? 'wait' : waking ? 'stretch' : mood > 0.62 ? 'sniff' : 'wait', delay + 0.1);
}
// The flap rides up over the passenger's head and back, then swings
// shut and settles after the tail clears.
let flapSwing = 0, flapSpin = 0;
function swingFlap(dt) {
  let push = 0;
  if (passenger) {
    const way = passenger.mode === 'enter' ? 1 : -1;
    const s = (passenger.p.x - hallX + 0.04) * way;
    push = way * 1.22 * sm(-0.44, -0.27, s) * (1 - sm(0.16, 0.48, s));
  }
  if (abs(push) > abs(flapSwing) - 0.02 && push) {
    const next = damp(flapSwing, push, 18, dt);
    flapSpin = (next - flapSwing) / max(dt, 1e-4);
    flapSwing = next;
  } else {
    flapSpin += (-58 * flapSwing - 2.6 * flapSpin) * dt;
    flapSwing += flapSpin * dt;
  }
  catFlap.rotation.x = -flapSwing;
}
function updateDoor(dt) {
  if (plannedCount !== requested) {
    planRoom();
    arrangeRoom();
  }
  swingFlap(dt);
  if (noren.visible) moveNoren(dt);
  if (passenger && (passenger.mode === 'enter' ? passenger.p.x >= landing.x : passenger.p.x < -4.3))
    finishPassage(passenger);
  // Our own cats are expected elsewhere at a set time, so they go first and
  // guests on their way home come next. Strays fit in around them.
  const urgency = (c) => (isOurs(c.id) ? 0 : c.id >= MAX_CATS ? 1 : 2);
  const leaving = cats.filter((c) => c !== passenger && !isResident(c)).reverse()
    .sort((a, b) => urgency(a) - urgency(b));
  const next = plannedCats.filter((id) => !cats.some((c) => c.id === id));
  doorTraffic = leaving.length + next.length;
  let queued = passenger?.mode === 'leave' ? 1 : 0;
  for (const c of leaving) {
    const position = queued++;
    if (position >= queueSpots.length) {
      cancelExit(c);
      continue;
    }
    if (!c.exit) prepareExit(c);
    if (!c.exit || c.flight || t < c.exit.ready || (c.exit.position === position && c.mode === 'doorwalk')) continue;
    c.exit.position = position;
    c.exit.progress = t;
    c.exit.closest = Infinity;
    go(c, queueSpots[position], 'doorwalk');
  }
  if (!passenger && next.length) {
    const first = leaving[0];
    const waiting = first?.exit && first.mode === 'doorwalk' && range(first.p, landing) < 1.1;
    // Sorted by rank after every change, so the first gap is the next arrival.
    if (!waiting || lastWay === 'leave' || t - doorFree > 3) addCat(true, next[0]);
  }
}

// A pair of sleeping cats can block the whole aisle. Bound over them
// toward a clear patch of floor instead of shoving them out of the way.
function clearAisle(c, dist) {
  if (dist < c.exit.closest - 0.1) {
    c.exit.closest = dist;
    c.exit.progress = t;
  }
  if (t - c.exit.progress < 2.5) return false;
  c.exit.progress = t;
  const toward = yaw(c.p, c.goal);
  for (const angle of [0, 0.45, -0.45, 0.95, -0.95, 1.57, -1.57]) {
    const q = ahead(c.p, toward + angle, min(1.27, max(0.7, dist)));
    if (valid(q) && clear(q, 0.41, c)) {
      launch(c, q, 'bound');
      return true;
    }
  }
  return false;
}
