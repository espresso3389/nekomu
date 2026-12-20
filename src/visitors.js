// Owned identities occupy a stable prefix of the existing 100 profiles.
// Strays use available local profiles. Visiting cats get temporary runtime
// IDs outside that namespace, even when both homes have a cat numbered 0.
const ownedLimit = 20, roomLimit = 40, guestLimit = 10;
const awayCats = new Map(), guestCats = new Map();
const strayProfiles = new Map();
let strayIds = [], plannedCats = [], plannedCount = 0;
const isOurs = id => homeOrder.indexOf(id) >= 0 && homeOrder.indexOf(id) < ownedCount;
const guestOf = id => guestCats.get(id);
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
  plannedCount = strayIds.length === strayCount ? requested : -1;
  rank.fill(Infinity);
  plannedCats.forEach((id,i) => { rank[id] = i; });
}
function updateVisits(out, incoming) {
  const active = new Set(incoming.map(g => g.id));
  let changed = false;
  for (const [id,entry] of guestCats) {
    if (!active.has(entry.trip)) {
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
    if (household.open) {
      for (const row of $('petList').children) updatePetLabel(row);
      updateTripButton();
    }
  }
}
