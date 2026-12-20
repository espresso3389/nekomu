// Owned identities occupy a stable prefix of the existing 100 profiles.
// Strays use available local profiles. Visiting cats get temporary runtime
// IDs outside that namespace, even when both homes have a cat numbered 0.
const ownedLimit = 20, roomLimit = 40, guestLimit = 10;
const awayCats = new Map(), guestCats = new Map();
const strayProfiles = new Map();
let strayIds = [], plannedCats = [], plannedCount = 0;
const isOurs = id => homeOrder.indexOf(id) >= 0 && homeOrder.indexOf(id) < ownedCount;
const guestOf = id => guestCats.get(id);
const atDoor = new Map();
let takeToyHome;
function toyInUse(itemId) {
  return plushPool.some(p => p.root.visible && p.itemId === itemId) ||
    homeOrder.slice(0,ownedCount).some(id => pets[id].favorite?.itemId === itemId) ||
    Array.from(atDoor.values()).some(item => item.itemId === itemId);
}
function canTakeToy(c,p) {
  return takeToyHome && guestOf(c.id) && !c.parcel && !c.exit && isResident(c) &&
    !review && !fight && !document.hidden && canSaveHome() &&
    !pool.some(o => o?.favoritePlush === p) &&
    (!p.itemId || !homeOrder.slice(0,ownedCount).some(id => pets[id].favorite?.itemId === p.itemId));
}

// Only commit a transfer after a real bite and lift. While waiting for the
// receipt keep this particular toy out of the pool and out of tug games.
function tryTakeToy(c,p) {
  if (!canTakeToy(c,p)) return false;
  const guest = guestOf(c.id);
  const chance = {explorer:.91,lively:.83,cuddly:.76,sleepy:.52,laidBack:.57,ordinary:.68};
  if (guest.tried === p.slot || motionRandom(c)() >= chance[c.temper]) return false;
  guest.tried = p.slot;
  p.itemId ??= T.MathUtils.generateUUID();
  const { itemId,kind,side,outfit } = p;
  c.plush = null;
  c.parcel = p;
  guest.pending = true;
  act(c,'wait',30);
  takeToyHome(guest.trip,{itemId,kind,side,outfit}).catch(()=>false).then(taken => {
    guest.pending = false;
    if (taken) {
      guest.departing = true;
    } else {
      c.parcel = null;
      p.claimedBy = null;
      p.falling = true;
      p.vy = 0;
      p.vanishAt = t + 24;
      p.floorQ = plushFloorQ(p,c.dir);
      act(c,'wait',0.7);
    }
  });
  return true;
}

function souvenirCat(item) {
  const pet = pets[item.cat];
  return isOurs(item.cat) && (pet.marking?.seed ?? null) === item.seed ? pet : null;
}
function receiveAtDoor(c) {
  const item = atDoor.get(c.id);
  if (!item) return;
  atDoor.delete(c.id);
  if (souvenirCat(item) && !toyInUse(item.itemId)) {
    const p = c.plush = savedPiece(item);
    p.claimedBy = c;
    p.souvenir = true;
    p.sleepAfterCarry = !c.favoritePlush && (c.temper === 'cuddly' || c.needs.sleep > .45 || rand() < .33);
  }
}
function deliverSouvenir(item) {
  if (toyInUse(item.itemId) || !toySpace()) return;
  const pet = souvenirCat(item);
  if (pet && plannedCats.includes(item.cat) && !cats.some(c => c.id === item.cat)) {
    atDoor.set(item.cat,item);
    return;
  }
  // The page was closed, or the cat already returned on its local clock.
  // Leave the parcel near the entrance without disturbing a resting cat.
  const p = savedPiece(item);
  p.souvenir = true;
  const spot = within(ahead(landing, rn(0,PI/2), rn(.22,.65)));
  p.root.position.set(spot.x,p.height,spot.z);
  p.floorQ = plushFloorQ(p,rn(-PI,PI));
  p.root.quaternion.copy(p.floorQ);
  p.vanishAt = t + 45;
  p.dropped = true;
}
function drawStray(id) {
  const [tint, mood, ...seeds] = crypto.getRandomValues(new Uint32Array(6));
  const coat = tint % MAX_CATS;
  const names = Object.keys(temperaments);
  const temper = names[mood % names.length];
  return {...profiles[id], coat, temper, habit:temperaments[temper][1],
    marking:encounterCoat(coat,seeds), collar:null, bell:false, favorite:null};
}
// Prefer a different silhouette or coat at a glance. Score the visible
// traits, not the seed. Never redraw a cat that has already appeared.
function looksSimilar(a,b) {
  const x = a.marking ?? profiles[a.coat], y = b.marking ?? profiles[b.coat];
  if (x.pattern !== y.pattern || a.build !== b.build || a.face !== b.face) return false;
  const channel = (n,shift) => (n >> shift) & 255;
  if ([0,8,16].some(i => Math.abs(channel(x.base,i)-channel(y.base,i)) > 42)) return false;
  if (x.version !== 2 || y.version !== 2) return true;
  const [u,v] = [x.values,y.values];
  const mask = w => w[14] < .26 ? 0 : w[12] < .5 ? -1 : 1;
  const saddle = w => w[18] < .45 ? 0 : w[18] < .89 ? 1 : 2;
  return mask(u) === mask(v) && saddle(u) === saddle(v) &&
    Math.abs(u[16]-v[16]) < .42 && (u[19] > .6) === (v[19] > .6);
}
function meetStray(id) {
  const others = [...homeOrder.slice(0,ownedCount).map(i=>pets[i]),
    ...strayIds.map(i=>strayProfiles.get(i)), ...Array.from(guestCats.values(),g=>g.profile)];
  let candidate = drawStray(id);
  for (let n=0; n<8 && others.some(p=>looksSimilar(candidate,p)); n++) candidate = drawStray(id);
  return candidate;
}
// Decide between activities, never in the middle of a game, command or nap.
function readyForTrip(c) {
  return c && !paused && !review && !document.hidden && !document.querySelector('dialog[open]') &&
    !passenger && !lastResident && !c.exit && !c.plush && !c.thunder && !c.den && !c.flock &&
    isOurs(c.id) && isResident(c) && !awayCats.has(c.id) && free(c) && autonomousAllowed(c) &&
    ['walk','sniff','wait','sit'].includes(c.mode) && c.fear < 0.1;
}
function strollCandidate(trips, nearby, draw = Math.random) {
  const used = new Set(trips.map(v => v.cat));
  const inclination = {explorer:1.65,lively:1.35,ordinary:1,cuddly:0.8,laidBack:0.65,sleepy:0.45};
  const options = [];
  let total = 0;
  for (const c of cats) {
    if (used.has(c.id) || !readyForTrip(c)) continue;
    const {curiosity, play, sleep, hunger} = c.needs;
    const interest = (0.6 + curiosity + play * 0.4) * (1 - sleep * 0.6) * (1 - hunger * 0.45);
    total += inclination[c.temper] * interest;
    options.push({id:c.id, total});
  }
  // An open destination is a much better reason to leave than a solo walk.
  const chance = Math.min(0.68,total * 0.23) * (nearby ? 1 : 0.14) / (1 + awayCats.size);
  if (draw() >= chance) return;
  const choice = draw() * total;
  return options.find(o => o.total > choice)?.id;
}

function planRoom() {
  const family = homeOrder.slice(0,ownedCount);
  const guests = Array.from(guestCats.keys());
  const home = family.filter(id => !awayCats.has(id))
    .slice(0,Math.max(0,requested-awayCats.size));
  const strayCount = Math.max(0,Math.min(roomLimit-guests.length,requested)-ownedCount);
  strayIds = strayIds.filter(id => !family.includes(id)).slice(0,strayCount);
  if (strayIds.length < strayCount) {
    const choices = homeOrder.slice(ownedCount).filter(id => !strayIds.includes(id) && !cats.some(c => c.id === id));
    while (strayIds.length < strayCount && choices.length) {
      const [id] = choices.splice(Math.floor(Math.random()*choices.length),1);
      strayProfiles.set(id,meetStray(id));
      strayIds.push(id);
    }
  }
  for (const id of strayProfiles.keys()) if (!strayIds.includes(id)) strayProfiles.delete(id);
  plannedCats = [...home,...guests,...strayIds];
  for (const [id,item] of atDoor) {
    if (!plannedCats.includes(id)) {
      atDoor.delete(id);
      deliverSouvenir(item);
    }
  }
  plannedCount = strayIds.length === strayCount ? requested : -1;
  rank.fill(Infinity);
  plannedCats.forEach((id,i) => { rank[id] = i; });
}
function updateVisits(out, incoming) {
  const active = new Set(incoming.map(g => g.id));
  let changed = false;
  for (const [id,entry] of guestCats) {
    if (entry.departing || (!entry.pending && !active.has(entry.trip))) {
      guestCats.delete(id);
      changed = true;
    }
  }
  for (const trip of incoming.slice(0,guestLimit)) {
    if (Array.from(guestCats.values()).some(g => g.trip === trip.id)) continue;
    const p = trip.profile, base = profiles[p.id];
    if (!base || !profiles[p.coat] || !Object.hasOwn(temperaments,p.temper)) continue;
    let id = MAX_CATS;
    while (guestCats.has(id) || cats.some(c => c.id === id)) id++;
    const profile = {...base,...p,name:base.name,face:p.face ?? base.face,build:p.build ?? base.build,
      habit:temperaments[p.temper][1],favorite:null};
    guestCats.set(id,{trip:trip.id,profile});
    changed = true;
  }
  const gone = new Set(out.map(trip => trip.cat));
  for (const id of awayCats.keys()) {
    if (gone.has(id)) continue;
    awayCats.delete(id);
    changed = true;
    notify(tr('{0}が帰ってきました',displayName(pets[id])));
  }
  for (const trip of out) {
    if (!isOurs(trip.cat)) continue;
    if (!awayCats.has(trip.cat)) {
      changed = true;
      notify(displayName(pets[trip.cat]) + ' · ' + tr('お出かけ中'));
    }
    awayCats.set(trip.cat,trip);
  }
  if (changed) {
    count(requested,false);
    if (household.open) updateTripButton();
  }
}
