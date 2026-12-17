// Cats and the weather outside (R20, R21). Cats bask in the patch of sun
// that falls through the window and get up to follow it as it moves; on
// cold days and nights they keep away from the chilly glass and curl up
// tighter. Only autonomous choices change; buttons still do what they say.
const climate = { off: false };
const sunRay = V();

// A soft bias at both crossings of the horizon, and full nocturnal drive
// when the room lights are switched off.
function twilightActivity() {
  if (climate.off) return 0;
  if (outside.darkMode) return 1;
  return 1 - sm(0, 0.29, abs(outside.sunEl));
}

// How cold the room feels, from 0 (a warm summer day) to 1 (a winter night
// in the rain). Sunlight through the window is handled separately.
function coldNow() {
  const o = outside,
    winter = 0.5 + 0.5 * cos((TAU * ((o.day ?? 0) - 20)) / 365);
  return cl(0.12 + 0.36 * winter + 0.25 * (1 - o.daylight) + 0.2 * o.rain + 0.08 * o.cloud);
}
// Test only fixed shadow casters between the walkable floor and the pane.
// A wall or shelf hidden for the camera should still block the sun.
const shadeRay = new T.Raycaster(), shadeHits = [], shadeMeshes = [];
function refreshShade() {
  shadeMeshes.length = 0;
  room.updateMatrixWorld(true);
  room.traverse((obj) => {
    if (!obj.isMesh || !obj.castShadow) return;
    for (let p = obj; p !== room; p = p.parent) if (p.userData.inactive) return;
    if (roomFinish === 'garden') {
      shadeMeshes.push(obj);
      return;
    }
    const bounds = new T.Box3().setFromObject(obj);
    if (bounds.max.y > 0.05 && bounds.min.z < roomSize.front - 0.9 &&
        bounds.min.x < roomSize.right - 1 && bounds.max.x > hallX + 0.7) shadeMeshes.push(obj);
  });
}
refreshShade();
function inShadow(p, height, d, distance) {
  shadeRay.ray.origin.set(p.x, height, p.z);
  shadeRay.ray.direction.copy(d);
  shadeRay.far = distance;
  shadeHits.length = 0;
  return shadeRay.intersectObjects(shadeMeshes, false, shadeHits).length > 0;
}
// Does sunlight through the window reach this floor point?
function sunny(p, height = 0.05) {
  if (outside.patchLight < 0.25) return false;
  const d = skyDir(outside.sunEl, outside.sunAz, sunRay);
  if (roomFinish === 'garden') {
    d.z *= -1;
    return onLawn(p) && outside.rain < 0.13 && d.y > 0.04 && !inShadow(p, height, d, 3.2 / d.y);
  }
  if (d.y < 0.04 || d.z > -0.05) return false;
  const k = (pane.z - p.z) / d.z,
    x = p.x + d.x * k,
    y = height + d.y * k;
  return x > pane.left + 0.06 && x < pane.right - 0.06 && y > pane.bottom + 0.05 && y < pane.top - 0.05 &&
    !inShadow(p, height, d, k);
}
// The chill a cat feels close to the glass, softened by direct sun.
function windowChill(p) {
  if (roomFinish === 'garden') return 0;
  const across = max(pane.left - p.x, p.x - pane.right, 0),
    near = sm(1.5, 0.4, p.z - pane.z) * sm(1.1, 0.3, across);
  return coldNow() * near * (sunny(p) ? 0.25 : 1);
}
// How much the sun patch draws cats right now.
function sunAppeal() {
  return outside.patchLight * sm(0.15, 0.5, coldNow());
}
// The nearest free floor point inside the patch of sunlight.
function findSunSpot(c) {
  if (roomFinish === 'garden') return gardenSpot(c, false);
  const d = skyDir(outside.sunEl, outside.sunAz, sunRay);
  if (d.y < 0.06 || d.z > -0.1) return null;
  let best = null,
    bestDist = 1e9;
  for (let i = 0; i < 30; i++) {
    const wx = mix(pane.left + 0.25, pane.right - 0.25, ((i % 6) + 0.5) / 6),
      wy = mix(pane.bottom + 0.25, pane.top - 0.25, (Math.floor(i / 6) + 0.5) / 5),
      k = (wy - 0.05) / d.y,
      q = V(wx - d.x * k, 0, pane.z - d.z * k);
    if (!valid(q) || !sunny(q) || !clear(q, 0.45, c)) continue;
    const dist = range(c.p, q);
    if (dist < bestDist) {
      bestDist = dist;
      best = q;
    }
  }
  return best;
}
function canChoose(c) {
  return !climate.off && autonomousAllowed(c) && !c.place && !c.flight && !c.partner && !c.den;
}
// Walk to the sun, or lie down at once if already standing in it.
function seekSun(c, chance) {
  if (!canChoose(c)) return false;
  const appeal = sunAppeal();
  if (appeal < 0.2 || rand() > appeal * chance) return false;
  if (sunny(c.p)) {
    bask(c);
    return true;
  }
  const q = findSunSpot(c);
  if (!q) return false;
  go(c, q);
  c.toSun = true;
  return true;
}
// Stretch out in the warmth; belly up for the lucky ones.
function bask(c) {
  c.toSun = false;
  c.basking = true;
  c.shade = 0;
  if (rand() < 0.5 && clear(c.p, 0.52, c)) act(c, 'roll');
  else if (rand() < 0.3) act(c, 'loaf', rn(20, 40));
  else startFloorNap(c, { seconds: rn(30, 70) });
}
// Before lying down by the cold glass, move somewhere snugger.
function avoidChill(c) {
  if (!canChoose(c) || windowChill(c.p) < 0.3 || rand() > 0.8) return false;
  if (coldNow() > 0.6 && rand() < 0.4) {
    if (available(bedSpot) && visitBed(c)) return true;
    if (dens.some((d) => !d.owner) && seekBox(c)) return true;
  }
  for (let i = 0; i < 8; i++) {
    const q = V(c.p.x + rn(-0.7, 0.7), 0, rn(-0.6, 1.5));
    if (!valid(q) || windowChill(q) > 0.15 || !clear(q, 0.45, c)) continue;
    go(c, q);
    c.warmSeek = true;
    return true;
  }
  return false;
}
// Odds of rolling around, scaled for warmth: rare in the cold, likely in sun.
function rollOdds(c) {
  if (climate.off) return c.habit.roll;
  if (sunny(c.p)) return min(0.9, c.habit.roll + 0.25);
  return c.habit.roll * (1 - 0.75 * sm(0.45, 0.9, coldNow()));
}
// Hooks from behavior.js.
function climateRelax(c) {
  if (climate.off) return false;
  if (c.toCover) {
    c.toCover = false;
    if (roomFinish === 'garden' && !onLawn(c.p) && outside.rain >= 0.13 && autonomousAllowed(c)) {
      act(c, 'loaf', rn(14, 32));
      return true;
    }
  }
  if (c.toSun) {
    c.toSun = false;
    if (sunny(c.p) && autonomousAllowed(c)) {
      bask(c);
      return true;
    }
  }
  if (c.prowl) {
    c.prowl = false;
    // Pause after a stealthy prowl: often glance straight toward the viewer
    // so the eyes catch the light, or freeze and listen in the dark.
    if (rand() < 0.52) {
      c.heading = yaw(c.p, camera.position);
      act(c, 'greet', rn(2.4, 4.4));
    } else if (rand() < 0.55) {
      act(c, 'listen', rn(3.2, 5.4));
    } else {
      act(c, 'sniff', rn(1.5, 2.8));
    }
    return true;
  }
  if (c.creep) {
    c.creep = false;
    hear(c, windowPoint, 2);
    act(c, 'sniff', rn(1.5, 2.5));
    return true;
  }
  if (c.warmSeek) {
    c.warmSeek = false;
    if (autonomousAllowed(c)) {
      settleDown(c, true);
      return true;
    }
  }
  return false;
}
function darkProwlNext(c) {
  if (!outside.darkMode || !canChoose(c) || c.thunder) return false;
  // In the dark, cats stay mostly awake and sneak, sprint, climb, or knock things off shelves.
  const r = rand();
  if (r < 0.17) {
    const readyProps = shelfProps.filter((p) => p.state === 'ready' && available(p.spot));
    if (readyProps.length) {
      const prop = readyProps[Math.floor(rand() * readyProps.length)];
      if (jumpUp(c, prop.spot, (cat) => startKnock(cat, prop))) return true;
    }
  }
  if (r < 0.34) {
    beam(c);
    return true;
  }
  if (r < 0.48) {
    const routes = rand() < 0.5 ? [wallSteps, platforms] : [platforms, wallSteps];
    if (routes.some((route) => visitSteps(c, route))) return true;
  }
  if (r < 0.68) {
    const q = choose(c, rn(1.1, 2.9), c.dir + rn(-2.4, 2.4));
    go(c, q, 'walk');
    c.prowl = true;
    return true;
  }
  if (r < 0.78 && playBall(c)) return true;
  if (r < 0.87 && !isAloof(c) && pair(c, rand() < 0.65 ? 'pursue' : 'spar', false)) return true;
  if (r < 0.93 && dens.some((d) => !d.owner) && seekBox(c)) return true;
  return false;
}
function wakeForDarkProwl() {
  if (climate.off || !outside.darkMode) return;
  for (const c of cats) {
    if (!isResident(c) || !canChoose(c)) continue;
    if (['wait', 'sit', 'loaf', 'sideSit', 'nap'].includes(c.mode) && rand() < 0.68) {
      c.timer = min(c.timer || 0, t - c.since + rn(0.35, 2.4));
    }
  }
}
function climateNext(c) {
  if (climate.off) return false;
  if (thunderNext(c)) return true;
  if (roomFinish === 'garden' && seekCover(c)) return true;
  if (darkProwlNext(c)) return true;
  if (c.followSun) {
    c.followSun = false;
    if (seekSun(c, 4)) return true;
  }
  return seekSun(c, roomFinish === 'garden' ? 0.62 : 0.15) || considerWindow(c);
}
function climateTick(c, dt) {
  if (climate.off) return;
  thunderTick(c, dt);
  if (c.toCover && (roomFinish !== 'garden' || !autonomousAllowed(c))) c.toCover = false;
  if (roomFinish === 'garden' && outside.rain >= 0.13 && t - c.since > 0.65) seekCover(c);
  // A command from the player overrides any plan made for the weather.
  if (!autonomousAllowed(c)) c.toSun = c.warmSeek = c.basking = c.prowl = false;
  if (c.prowl && (c.mode !== 'walk' || !outside.darkMode)) c.prowl = false;
  const resting = c.mode === 'nap' || c.mode === 'roll' || c.mode === 'loaf';
  if (c.toSun && c.mode !== 'walk') c.toSun = false;
  if (c.warmSeek && c.mode !== 'walk') c.warmSeek = false;
  if (c.mode === 'napCircle') return;
  if (c.basking && !resting) c.basking = false;
  if (!c.basking) return;
  // The patch has crept away: get up, stretch and follow it.
  c.shade = sunny(c.p) ? 0 : c.shade + dt;
  if (c.shade > 6 && t - c.since > 8 && autonomousAllowed(c)) {
    c.basking = false;
    c.followSun = true;
    act(c, 'stretch', rn(4.4, 5.1));
  }
}
function climateLabel(c) {
  if (climate.off) return null;
  const m = c.mode;
  if (m === 'flee' && c.thunder) return c.thunder.darts ? '慌てて逃げています' : '物陰に逃げ込みます';
  if (m === 'boxwalk' && c.thunder) return '箱に逃げ込みます';
  if (c.toCover) return '縁側へ急いでいます';
  if (roomFinish === 'garden' && outside.rain >= 0.13 && !onLawn(c.p) && m === 'loaf')
    return '縁側で雨宿り';
  if (m === 'windowWalk') return '窓辺へ向かっています';
  if (m === 'windowWatch') return windowLabel(c);
  if (m === 'walk' && c.creep) return 'そろりそろり';
  if (outside.darkMode) {
    if (m === 'walk' && c.prowl) return '暗闇を忍び足で偵察中';
    if (m === 'greet') return '暗闇からじっと見つめています';
    if (m === 'sprint') return '暗闇で大運動会！';
    if (m === 'knock') return '暗闇でこっそりいたずら中';
    if (m === 'stalk') return '暗闇で獲物を狙っています';
    if (m === 'climb' && c.reserved?.shelf) return tr('暗闇で{0}を狙っています', tr(shelfName()));
    if (m === 'perch' || m === 'climbStep') return '暗闇の高みから監視中';
    if (m === 'boxin' || m === 'boxsleep') return '暗闇の箱に潜んでいます';
    if (m === 'pursue' || (m === 'flee' && !c.thunder)) return '暗闇で追いかけっこ';
  }
  if (m === 'walk' && c.toSun) return '日なたへ向かっています';
  if (m === 'walk' && c.warmSeek) return '窓際は寒いみたい';
  if (c.basking && m !== 'napCircle') return m === 'roll' ? '日なたでごろごろ' : m === 'loaf' ? '日なたで香箱座り' : '日なたでお昼寝';
  if (m === 'nap' && !c.sleepPlan.poses && coldNow() > 0.7 && !c.place && autonomousAllowed(c)) return '寒くて丸まっています';
  return null;
}

// Thunder (R22). A flash draws a glance or a blink. Sound can make a cat
// freeze, flatten itself on the spot or run for cover.
const windowPoint = V(-1, 0.6, -2.7);
function boldness(c) {
  if (c.boldness === undefined) {
    const h = sin((c.id + 3) * 91.17 + 4.3) * 43758.5453,
      habit = c.habit === laidBack ? 0.2 : c.habit === sleepy ? 0.15 : c.habit === lively ? -0.12 : 0;
    c.boldness = cl(0.25 + 0.55 * (h - Math.floor(h)) + habit, 0.1, 0.95);
    c.thunderSense = 1;
  }
  return c.boldness;
}
const restingModes = ['nap', 'plushNap', 'roll', 'loaf', 'listen', 'sideSit', 'highNap', 'bedrest', 'boxsleep'];
function canBolt(c) {
  return autonomousAllowed(c) && !c.place && !c.flight && !c.den && c !== passenger && !tucked(c);
}
// Somewhere away from the window: a free box, or the far side of the room.
function hidingPlace(c) {
  const box = dens.filter((d) => !d.owner).sort((a, b) => range(c.p, a.base) - range(c.p, b.base))[0];
  if (box && range(c.p, box.base) < 3 && rand() < 0.6) return box;
  const far = roomSize.front - 1.05, side = roomSize.right - 1.2;
  const corners = [V(-2.2, 0, far), V(side, 0, far - 0.15), V(-2.2, 0, -0.4), V(side, 0, 0.2), V(-0.9, 0, far)];
  let best = null,
    score = -1e9;
  for (const q of corners) {
    within(q);
    const s = range(q, windowPoint) - 0.6 * range(c.p, q) + (clear(q, 0.4, c) ? 0 : -3);
    if (s > score) {
      score = s;
      best = q;
    }
  }
  return best;
}
// Decide once per clap. A moving cat is more likely to break into a run.
// These weights and timings are animation choices, not prevalence estimates.
function startle(c, strength) {
  c.flinchAt = t + rn(0, 0.105);
  if (!canBolt(c) || c.petHand) return;
  const flight = sm(0.32, 1.22, strength) + (c.speed > 0.35 ? 0.19 : 0);
  const reaction = rand() < flight ? 'bolt' : rand() < (c.habit.linger ? 0.68 : 0.45) ? 'cower' : 'freeze';
  disconnect(c);
  c.heading = c.dir;
  c.speed = 0;
  c.fear = cl(strength + 0.2);
  c.thunder = {
    reaction,
    look: c.look || 0,
    side: rand() < 0.5 ? -1 : 1,
    darts: reaction === 'bolt' && rand() < 0.78 ? (rand() < 0.32 ? 2 : 1) : 0,
    pace: rn(1.66, 2.12) * c.size,
    hideFor: mix(9, 39, cl(strength)) * (1.3 - c.boldness),
  };
  act(c, 'startle', c.flinchAt - t + rn(0.18, 0.39));
}

function bolt(c) {
  const plan = c.thunder;
  // A short dash into open space, a check, then a change of course.
  // Use the room's usual footing, obstacle avoidance and turning limits.
  if (plan.darts > 0) {
    const away = yaw(windowPoint, c.p);
    const angle = away + plan.side * rn(0.58, 1.27);
    const q = choose(c, rn(0.86, 1.58), angle, 0.46);
    if (range(q, c.p) > 0.52 && clear(q, 0.38, c) && range(q, windowPoint) > range(c.p, windowPoint) - 0.15) {
      plan.side *= -1;
      go(c, q, 'flee');
      return;
    }
    plan.darts = 0;
  }
  const spot = hidingPlace(c);
  if (spot.isVector3) go(c, spot, 'flee');
  else seekBox(c, spot);
}

function hearThunder(loud) {
  if (climate.off) return;
  for (const c of cats) {
    if (!isResident(c)) continue;
    const brave = boldness(c),
      asleep = restingModes.includes(c.mode),
      r = loud * c.thunderSense * (1.25 - brave) * (asleep ? 0.5 : 1) + rand() * 0.25 - 0.1;
    // Don't restart a dash or turn a hiding cat around on a second clap.
    if (c.thunder && r >= 0.25) {
      c.flinchAt = t;
      if (c.mode === 'hide' || c.mode === 'cower' || c.mode === 'freeze') {
        const extra = c.mode === 'hide' ? mix(8, 30, cl(r)) * (1.3 - brave) : rn(1.5, 4);
        c.timer = max(c.timer, t - c.since + extra);
      }
      continue;
    }
    const wary = t - (c.startledAt ?? -1e9) < 12;
    if (r < 0.25 || (wary && r < 0.7)) {
      if (!asleep) hear(c, windowPoint, 1.6);
      c.thunderSense = max(0.6, c.thunderSense - 0.02);
      continue;
    }
    c.startledAt = t;
    startle(c, r);
    c.thunderSense = cl(c.thunderSense + (r > 0.6 ? 0.06 : -0.02), 0.6, 1.4);
  }
}
function seeLightning(near) {
  if (climate.off) return;
  for (const c of cats) {
    if (!isResident(c) || restingModes.includes(c.mode)) continue;
    if (near) c.dazzleAt = t;
    if (rand() < 0.5) hear(c, windowPoint, 0.9);
  }
}
thunderHooks.push(hearThunder);
lightningHooks.push(seeLightning);

function thunderNext(c) {
  const plan = c.thunder;
  if (!plan) return false;
  if (c.mode === 'startle' || c.mode === 'hesitate') {
    if (plan.reaction === 'bolt') bolt(c);
    else if (plan.reaction === 'freeze') act(c, 'freeze', rn(1.25, 3.65));
    else act(c, 'cower', rn(3.6, 9.2));
  } else {
    const hidden = c.mode === 'hide';
    c.thunder = null;
    hear(c, windowPoint, 2.5);
    if (hidden) {
      go(c, choose(c, rn(0.7, 1.5), yaw(c.p, V()) + rn(-0.8, 0.8)));
      c.creep = true;
    } else act(c, 'wait', rn(1.5, 3));
  }
  return true;
}

function thunderArrive(c) {
  if (!c.thunder) return false;
  c.heading = c.dir;
  if (c.thunder.darts > 0) {
    c.thunder.darts--;
    act(c, 'hesitate', rn(0.12, 0.36));
  } else act(c, 'hide', c.thunder.hideFor);
  return true;
}

function thunderTick(c, dt) {
  const m = c.mode;
  if (c.creep && m !== 'walk') c.creep = false;
  if (m === 'boxsleep' || m === 'boxout') c.thunder = null;
  const goal = c.thunder ? (m === 'hide' ? 0.78 : 0.92) : c.creep ? 0.46 : 0;
  c.fear = damp(c.fear || 0, goal, goal ? 2 : 2.8, dt);
}

Object.assign(labels, {
  startle: 'ビクッ！',
  freeze: '雷に驚いて固まっています',
  cower: '雷が怖くてうずくまっています',
  hesitate: '逃げ場を探しています',
  hide: '物陰で様子をうかがっています',
});
