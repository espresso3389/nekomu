// Treats and milk have separate portions, visitors and disputes. Keep the
// dish identity on the pair during a dispute, when neither cat is eating.
const foodDrop = {
  dish: food, shadow: foodAO, opacity: 0.56, duration: 0.92, active: false,
  walk: 'snack', mode: 'eat', seconds: 4.37, exclusive: false, sharing: 0,
  get owner() { return foodOwner; }, set owner(c) { foodOwner = c; },
  get left() { return foodLeft; }, set left(x) { foodLeft = x; },
};
const milkDrop = {
  dish: milk, shadow: milkAO, opacity: 0.52, duration: 0.98, active: false,
  walk: 'drinkwalk', mode: 'drink', seconds: 5.2, exclusive: false, sharing: 0,
  get owner() { return milkOwner; }, set owner(c) { milkOwner = c; },
  get left() { return milkLeft; }, set left(x) { milkLeft = x; },
};

function mealOf(c) {
  if (c.mode === 'snack' || c.mode === 'eat') return foodDrop;
  if (c.drinkTarget === 'milk' && (c.mode === 'drinkwalk' || c.mode === 'drink')) return milkDrop;
  return null;
}

function mealLabel(c) {
  if (c.foodFight && c.partner) {
    const name = displayName(c.partner);
    return c.foodFight.meal === milkDrop ? tr('{0}とミルクを取り合い！', name) : tr('{0}とおやつを取り合い！', name);
  }
  const f = c.flock;
  if (f?.kind === 'foodFight') return f.meal === milkDrop ? 'ミルクを狙っています' : 'おやつを狙っています';
  const meal = mealOf(c);
  if (!meal) return null;
  if (meal.exclusive && meal.owner === c) return meal === milkDrop ? 'ミルクを独り占め' : 'おやつを独り占め';
  if (c.mode === meal.walk) {
    if (meal.owner === c || !meal.owner) return null;
    const name = displayName(meal.owner);
    return meal === milkDrop ? tr('{0}と一緒にミルクへ', name) : tr('{0}と一緒におやつへ', name);
  }
  const buddy = cats.find(o => o !== c && o.mode === meal.mode && mealOf(o) === meal);
  if (!buddy) return null;
  return meal === milkDrop ? tr('{0}と仲良くぺろぺろ', displayName(buddy)) : tr('{0}と仲良くもぐもぐ', displayName(buddy));
}

// A dish placed by hand invites the selected cat too. Leave a guided walk,
// a protected nap, an explicit interaction or another meal alone.
function canVisitMeal(c) {
  return isResident(c) && free(c) && !c.exit && !c.thunder && !c.den && !c.plush &&
    !c.feather && !c.petHand && !c.guided && !isFighter(c) && c !== curious;
}

function chooseBowlSeeker(meal) {
  const active = cats.filter(canVisitMeal);
  const awake = active.filter(c => !guardsRest(c) && c.mode !== 'nap');
  const choices = awake.length ? awake : active.filter(c => !guardsRest(c) || residents() === 1);
  let best = null, bestScore = -Infinity;
  for (const c of choices) {
    const hunger = c.needs?.hunger ?? 0.3;
    const appetite = meal === foodDrop ? hunger * 0.9 : hunger * 0.5 + (c.needs?.curiosity ?? 0.3) * 0.35;
    const score = appetite - range(c.p, meal.dish.position) * 0.65 + (c.habit === lively ? 0.2 : 0) + rn(0, 0.4);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function approachMeal(c, meal, seat) {
  clearFlock(c);
  if (!seat) meal.owner = c;
  else c.flock = { kind: 'foodShare', meal };
  if (meal === milkDrop) c.drinkTarget = 'milk';
  go(c, seat || meal.dish.position, meal.walk);
}

function claimMeal(c, meal) {
  if (!meal.dish.visible || meal.active || meal.left <= 0 || meal.owner || c.flock?.meal || isFighter(c)) return false;
  approachMeal(c, meal);
  return true;
}

// Hand over an unfinished portion on a recall, a departure or a blocked
// approach. A departing fighter leaves the other cat at the dish.
function leaveMeal(c) {
  if (c.foodFight && c.partner) {
    const meal = c.foodFight.meal, other = c.partner;
    cancelPair(c);
    approachMeal(other, meal);
    return;
  }
  const meal = c === foodOwner ? foodDrop : c === milkOwner ? milkDrop : null;
  if (!meal) return;
  meal.owner = cats.find(o => o !== c && mealOf(o) === meal) ?? null;
  meal.exclusive = false;
}

function setDishHeight(meal, amount) {
  const y = 1.45 * (1 - amount);
  meal.dish.position.y = y;
  meal.shadow.position.y = 0.002 - y;
  meal.shadow.material.opacity = meal.opacity * (0.14 + 0.86 * amount);
}

function finishMeal(meal, replacing = false) {
  const diners = [];
  for (const c of cats) {
    if (c.foodFight?.meal === meal) {
      cancelPair(c);
      act(c, 'wait', 0.75);
    } else if (mealOf(c) === meal) {
      const eating = !replacing && c.mode === meal.mode;
      if (eating) {
        for (const other of diners) nudgeAffinity(c, other, 0.03);
        diners.push(c);
      }
      c.drinkTarget = null;
      act(c, eating ? 'wash' : 'wait', eating ? 3.28 : 0.8);
    } else if (c.flock?.meal === meal && (c.mode === 'walk' || c.mode === 'sniff')) act(c, 'wait', 0.8);
    if (c.flock?.meal === meal) c.flock = null;
  }
  meal.owner = null;
  meal.left = 0;
  meal.sharing = 0;
  meal.active = meal.exclusive = meal.dish.visible = false;
  setDishHeight(meal, 1);
  if (meal === milkDrop) clearRipples(milkRipples);
}

function fillDish(meal) {
  meal.left = 1;
  if (meal === foodDrop) bits.scale.setScalar(1);
  else {
    milkLiquid.position.y = 0.023;
    milkLiquid.scale.setScalar(1);
    clearRipples(milkRipples);
  }
}

function serveMeal(meal, c = null) {
  if (meal.dish.visible) finishMeal(meal, true);
  fillDish(meal);
  meal.dish.visible = true;
  meal.active = !c;
  meal.start = t;
  meal.expireAt = t + 45;
  const spot = c ? choose(c, 0.781, overview ? c.dir : camAngle + 0.7, 0.47) : pickSkyDropSpot(0.55);
  meal.dish.position.copy(spot);
  setDishHeight(meal, c ? 1 : 0);
  if (meal === foodDrop && !c) food.rotation.set(0, rn(0, TAU), 0);
  if (c) approachMeal(c, meal);
}

function snack(c) { serveMeal(foodDrop, c); }
function serveMilk(c) { serveMeal(milkDrop, c); }

function stepMeal(meal, dt) {
  const { dish, owner } = meal;
  if (!dish.visible) return;
  if (meal.active) {
    const u = cl((t - meal.start) / meal.duration);
    setDishHeight(meal, 1 - (1 - u) ** 3);
    if (u >= 1) {
      meal.active = false;
      alertCatsToDrop(dish.position, 3.6);
      const seeker = chooseBowlSeeker(meal);
      if (seeker) claimMeal(seeker, meal);
    }
    return;
  }
  if (owner && owner.foodFight?.meal !== meal && mealOf(owner) !== meal) leaveMeal(owner);
  const diners = cats.filter(c => c.mode === meal.mode && mealOf(c) === meal);
  meal.sharing = damp(meal.sharing, +(diners.length > 1), 7, dt);
  if (!diners.length) {
    if (meal === milkDrop) clearRipples(milkRipples);
    if (!meal.owner && t >= meal.expireAt) finishMeal(meal);
    return;
  }
  meal.left = max(0, meal.left - (1 + 0.42 * (diners.length - 1)) * dt / meal.seconds);
  if (meal === foodDrop) bits.scale.y = meal.left;
  else {
    milkLiquid.position.y = mix(0.012, 0.023, meal.left);
    milkLiquid.scale.setScalar(0.35 + 0.65 * sqrt(meal.left));
  }
  if (!meal.left) finishMeal(meal);
}

function clearRipples(waves) {
  for (const wave of waves) {
    wave.visible = false;
    wave.material.opacity = 0;
  }
}

// Use the posed tongue, after all the cats have lowered their heads.
// Each ring stays where that cat touched, even as the muzzle lifts.
function poseDrinking() {
  if (milk.visible) poseRipples('milk', milkLiquid, milkRipples, milkLiquid.geometry.parameters.radius);
  if (waterPuddle.group.visible) poseRipples('puddle', waterPuddle.mesh, waterPuddle.ripples, waterPuddle.radius);
}

function poseRipples(target, liquid, waves, radius) {
  clearRipples(waves);
  const puddle = target === 'puddle';
  const pool = radius * liquid.scale.x;
  let index = 0;
  for (const c of cats) {
    if (c.mode !== 'drink' || c.drinkTarget !== target) continue;
    const age = t - c.since;
    const cycle = Math.floor(age * lapRate / TAU);
    let hit = c.lapTouch;
    if (cycle >= 2 && hit?.cycle !== cycle) {
      const point = lapTouchPoint(c, liquid, pool);
      if (point) hit = c.lapTouch = { point, cycle, at: t };
    }
    if (!hit || index >= waves.length) continue;
    const phase = cl((t - hit.at) * lapRate / TAU);
    const { x, z } = hit.point;
    const room = pool - hypot(x, z);
    if (room < 0.005 || phase >= 1) continue;
    const wave = waves[index++];
    const size = mix(0.005, min(puddle ? 0.095 : 0.032, room), phase);
    wave.visible = true;
    wave.position.set(x, liquid.position.y + (puddle ? 0.0006 : 0.00008), z);
    wave.scale.set(size, 1 - phase, size);
    wave.material.opacity = (puddle ? 0.55 : 1) * (1 - phase);
  }
}

// Reserve different sides of the rim, including places still being
// approached. Favour the near side and leave space for a third muzzle.
function mealSeat(c, pos, diners) {
  const taken = diners.map(o => yaw(pos, o.flock?.kind === 'foodShare' ? o.goal : o.p));
  const from = yaw(pos, c.p);
  let best = null, cost = Infinity;
  for (let i = 0; i < 24; i++) {
    const a = (taken[0] ?? from) + i * TAU / 24;
    const gap = min(...taken.map(b => abs(ang(a - b))));
    if (gap < 1.83) continue;
    const q = ahead(pos, a, 0.323 * c.size);
    if (!valid(q) || !straightWalk(q, pos) || !clear(q, 0.27, c)) continue;
    const score = abs(ang(a - from)) + 1.6 * max(0, TAU / 3 - gap);
    if (score < cost) {
      best = q;
      cost = score;
    }
  }
  return best;
}

function updateFoodFlock(meal = foodDrop) {
  const { owner, dish } = meal;
  if (!dish.visible || meal.active || !owner || meal.exclusive || owner.foodFight || meal.left < 0.14) return;
  const diners = cats.filter(c => mealOf(c) === meal);
  const visitors = cats.filter(c => c.flock?.meal === meal && c.flock.kind !== 'foodShare');
  let room = 4 - diners.length - visitors.length;
  if (room <= 0) return;
  let challenger = visitors.some(c => c.flock.kind === 'foodFight');
  const candidates = [];
  for (const c of cats) {
    if (c.flock || !canVisitMeal(c) || guardsRest(c) || (c.mode === 'wait' && c.timer > 10)) continue;
    if (!FLOCK_IDLE_MODES.has(c.mode) && c.mode !== 'greet' && c.mode !== 'sprint') continue;
    if (!autonomousAllowed(c) && (c !== selected || manual || latest > meal.start)) continue;
    const d = range(c.p, dish.position);
    if (d > 3.6) continue;
    const hunger = c.needs?.hunger ?? 0.3;
    const curiosity = c.needs?.curiosity ?? 0.3;
    const affinity = catAffinity(c, owner);
    if (isAloof(c) && hunger < 0.52) continue;
    if (abs(affinity) < 0.4 && hunger < 0.22 && curiosity < 0.32 && d > 2) continue;
    const score = hunger * 1.4 + curiosity * 0.8 + abs(affinity) * 0.45 - d * 0.3;
    candidates.push({ c, hunger, affinity, score });
  }
  candidates.sort((a, b) => b.score - a.score);
  for (const { c, hunger, affinity } of candidates) {
    if (!room) break;
    const friendly = isBonded(c, owner) || (!isAloof(c) && !isAloof(owner) && affinity >= 0.15 && hunger >= 0.26);
    const share = friendly && diners.length < 3 && !diners.some(o => isRival(o, c));
    const seat = share && mealSeat(c, dish.position, diners);
    if (seat) {
      approachMeal(c, meal, seat);
      diners.push(c);
    } else {
      const contest = !challenger && !isAloof(c) && !friendly &&
        (isRival(c, owner) || (affinity < 0.15 && hunger >= 0.32) || isAloof(owner));
      const q = contest ? intrusionSpot(c, owner, dish.position) : pickFlockSpot(c, dish.position, 0.76, 1.04);
      if (!q) continue;
      challenger ||= contest;
      c.flock = { meal, leader: owner, kind: contest ? 'foodFight' : 'food', until: t + 10 };
      go(c, q);
    }
    hear(c, dish.position, 1.5);
    room--;
  }
}

// The last step is into the diner's space, on the side the visitor came
// from. Leave the hips apart even when the two shoulders are touching.
function intrusionSpot(c, owner, pos) {
  const axis = yaw(pos, owner.p);
  const delta = ang(yaw(pos, c.p) - axis);
  const side = delta < 0 ? -1 : 1;
  const angle = abs(delta) < 1.4 ? 0.78 : abs(delta);
  const q = ahead(pos, axis + side * angle, 0.318 * c.size);
  return valid(q) && straightWalk(q, pos) && clear(q, 0.25, c, owner) ? q : null;
}

function tickMealVisitor(c, f) {
  const { meal } = f;
  if (f.kind === 'foodShare') {
    if (mealOf(c) !== meal) c.flock = null;
    return;
  }
  const { owner, dish } = meal;
  if (owner !== f.leader || meal.exclusive || t > f.until || c.partner || c.exit || c.flight || c.guided ||
      c.mode !== (f.arrived ? 'sniff' : 'walk')) {
    c.flock = null;
    return;
  }
  if (f.kind === 'foodFight' && owner.mode === meal.mode && mealOf(owner) === meal &&
      !owner.partner && meal.left > 0.08 && range(c.p, dish.position) < 0.68) {
    const rim = intrusionSpot(c, owner, dish.position);
    if (rim && straightWalk(c.p, rim)) {
      if (range(c.p, rim) < 0.21 && t - owner.since > 0.48) {
        contestMeal(meal, c, owner, rim);
        return;
      }
      if (f.arrived && range(c.p, rim) > 0.21) {
        f.arrived = false;
        go(c, rim);
      } else if (!f.arrived) c.goal.copy(rim);
    }
  }
  if (!f.arrived) {
    if (range(c.p, c.goal) > 0.09) return;
    f.arrived = true;
    act(c, 'sniff', f.until - t + 0.1);
    hear(c, dish.position, 1.4);
  }
  c.heading = yaw(c.p, dish.position);
}

function mealDrive(c) {
  return (c.needs?.hunger ?? 0.3) + (c.habit === lively ? 0.22 : c.habit.linger ? -0.1 : 0) +
    (c.size - 1) * 0.8;
}

function retreatFromMeal(c, meal) {
  c.flock = null;
  c.drinkTarget = null;
  go(c, choose(c, 1.35, yaw(meal.dish.position, c.p)), 'flee');
}

function contestMeal(meal, visitor, owner, rim, demo = null) {
  const pos = meal.dish.position;
  const edge = mealDrive(visitor) - mealDrive(owner);
  const takeover = demo ? demo === 'push' : edge + rn(-0.16, 0.16) > 0.1;
  const winner = takeover ? visitor : owner, loser = takeover ? owner : visitor;
  const a = takeover ? rim : owner.p, b = takeover ? owner.p : rim;
  const delta = ang(yaw(pos, b) - yaw(pos, a));
  const shove = ahead(pos, yaw(pos, a) + delta * 0.54, 0.318 * winner.size);
  const stumble = ahead(b, yaw(a, b), 0.19 * loser.size);
  // A shoulder can only drive the neighbour off sideways. Across the
  // bowl the first cat can still hiss or swipe at the intruding face.
  const push = abs(delta) < 1 && valid(shove) && valid(stumble) && straightWalk(a, shove) &&
    straightWalk(b, stumble) && clear(shove, 0.25, owner, visitor) && clear(stumble, 0.25, owner, visitor);
  const swat = demo ? demo === 'swat' : isRival(visitor, owner) || (!isAloof(owner) && abs(edge) < 0.32 && rand() < 0.6);
  const kind = push ? 'push' : swat ? 'swat' : 'hiss';
  const recoil = ahead(b, yaw(pos, b) + Math.sign(delta) * 0.45, 0.12 * loser.size);
  const back = valid(recoil) && straightWalk(b, recoil) && clear(recoil, 0.24, owner, visitor) ? recoil : b;
  // Keep the speed of a cat arriving at a trot. An early visitor
  // starts from rest. Let both muzzles reach the food before the hiss.
  const stride = cl(range(visitor.p, rim) / 0.54, 0.26, 0.45);
  const entry = stride + 0.075;
  const side = -sin(delta);
  const plan = {
    meal, owner, visitor, winner, loser, kind, entry, start: t, duration: entry + (push ? 0.89 : 0.8),
    from: visitor.p.clone(), rim, stride, approach: cl(visitor.speed / 1.08), side,
    press: push ? { to: shove, start: 0.1, duration: 0.46 } : null,
    retreat: { to: push ? stumble : back.clone(), start: push ? 0.19 : swat ? 0.29 : 0.22, duration: push ? 0.43 : 0.35 },
    paw: demo ? -1 : choosePaw(winner, side * range(pos, b) / winner.size), voiced: false,
  };
  meal.exclusive = true;
  visitor.flock = null;
  for (const o of cats) {
    if (o !== owner && (mealOf(o) === meal || o.flock?.meal === meal)) retreatFromMeal(o, meal);
  }
  owner.drinkTarget = null;
  visitor.partner = owner;
  owner.partner = visitor;
  for (const c of [visitor, owner]) {
    c.foodFight = plan;
    c.lead = c === owner;
    c.social = 'mealGuard';
    act(c, 'mealGuard', plan.duration);
  }
}

// One clock for both bodies. Finish the visitor's stride, then let the
// weight of the winner move the other cat a beat later, before it flees.
function stepMealDispute(plan, dt) {
  const { meal, owner, visitor, winner, loser, kind, entry, from, rim } = plan;
  const age = t - plan.start, beat = age - entry;
  const u = cl(age / plan.stride);
  const advance = mix(sm(0, 1, u), 1 - (1 - u) ** 2, plan.approach);
  for (const c of [owner, visitor]) {
    const step = c === winner ? plan.press : plan.retreat;
    const p = c === visitor ? from.clone().lerp(rim, advance) : c.p.clone();
    if (step && beat >= step.start) {
      if (!step.pads) {
        step.pads = c.ground.map(g => worldFoot(c, g.p.x, g.p.z));
        step.from = c.p.clone();
        step.side = kind === 'push' ? Math.sign(localFoot(c, step.to).x) : 0;
        step.back = c === loser;
        step.heading = yaw(step.to, meal.dish.position);
      }
      step.u = cl((beat - step.start) / step.duration);
      p.lerpVectors(step.from, step.to, sm(0.04, 0.94, step.u));
    }
    moveOnPath(c, p, yaw(p, meal.dish.position), dt, 6.8);
  }
  if (!plan.voiced && beat >= 0.07) {
    plan.voiced = true;
    if (!inReplay(owner)) speak(owner, 'hiss', true);
  }
  if (age < plan.duration) return;
  nudgeAffinity(owner, visitor, kind === 'hiss' ? -0.03 : -0.04);
  cancelPair(owner);
  retreatFromMeal(loser, meal);
  meal.owner = winner;
  if (meal === milkDrop) winner.drinkTarget = 'milk';
  act(winner, meal.mode, meal.seconds);
}

// A hiss starts with the ears while both noses are still down. In a
// shove the chest leads the hips. A swat instead frees the near forepaw.
function mealGuardFrame(c, age) {
  const { owner, winner, kind, paw, entry, duration } = c.foodFight;
  const beat = age - entry, drive = c === winner;
  const shove = kind === 'push', swat = kind === 'swat';
  const strike = swat && drive ? restPulse(beat, 0.065, 0.212, 0.35, 0.54) : 0;
  const reach = strike ? restPulse(beat, 0.204, 0.28, 0.314, 0.418) : 0;
  const flinch = drive ? 0 : swat ? restPulse(beat, 0.285, 0.36, 0.405, 0.61) :
    restPulse(beat, 0.16, 0.29, 0.38, 0.67);
  const warn = restPulse(beat, c === owner ? -0.05 : 0.07, c === owner ? 0.08 : 0.24, 0.41, 0.74);
  const hiss = c === owner ? restPulse(beat, 0.035, 0.135, swat ? 0.21 : 0.33, 0.5) : 0;
  const lift = c === owner ? warn : restPulse(beat, 0.1, 0.32, 0.45, 0.74) * (swat && !drive ? 0.42 : 0.85);
  const weight = sm(0, entry * 0.75, age) * sm(duration, duration - 0.22, age);
  const side = (drive ? 1 : -1) * (shove ? Math.sign(c.foodFight.side) : c.foodFight.side);
  const press = shove && drive ? restPulse(beat, 0.0, 0.16, 0.3, 0.57) : 0;
  const bend = (1 - 0.56 * lift) * (drive ? 1 : sm(0.65, 0.26, beat));
  return { weight, lift, warn, hiss, strike, reach, flinch, bend,
    sway: side * (0.032 * press - 0.019 * flinch) - paw * (0.021 * strike - 0.013 * reach),
    lean: 0.023 * reach + 0.012 * press - 0.024 * flinch };
}

// Derive both cheek positions from the feet, independently of pose order.
// On the same side of the dish, the heads part to make room for each other.
function mealCheek(c) {
  const o = c.partner, pos = c.foodFight.meal.dish.position;
  const head = ahead(c.p, yaw(c.p, pos), 0.251 * c.size);
  const other = ahead(o.p, yaw(o.p, pos), 0.251 * o.size);
  const gap = 0.066 * (c.size + o.size) - range(head, other);
  return gap > 0 ? ahead(head, yaw(other, head), gap / 2) : head;
}

function mealGuardHead(c, frame, hp, headQ) {
  const { weight, lift, flinch, strike, reach } = frame;
  const { paw, kind } = c.foodFight;
  const head = mealCheek(c), other = mealCheek(c.partner);
  const q = localFoot(c, head);
  const turn = cl(ang(yaw(head, other) - c.dir), -0.96, 0.96);
  const hit = kind === 'swat' ? flinch : 0;
  q.x -= paw * (0.046 * strike - 0.033 * hit);
  q.y = 0.111 + 0.09 * lift + 0.026 * strike - 0.023 * hit;
  q.z -= 0.025 * lift + 0.046 * flinch + 0.025 * strike - 0.014 * reach;
  hp.lerp(q, weight);
  headQ.slerp(rot(0.78 - 0.65 * lift + 0.19 * hit,
    turn * lift + paw * (0.23 * strike + 0.45 * hit), paw * (0.23 * hit - 0.14 * strike)), weight);
}

function mealGuardPaw(c, frame, s, root, mid, wrist, toe, pawQ) {
  const { strike, reach } = frame;
  if (!strike || s !== c.foodFight.paw) return;
  // Strike the near cheek at the instant of contact. The diner has
  // already lifted its chin higher than a visitor reaching for a bite.
  const o = c.partner, lift = o === c.foodFight.owner ? 1 : 0.42;
  const target = localFoot(c, ahead(mealCheek(o), o.dir, -0.025 * lift * o.size));
  target.y = (0.111 + 0.09 * lift) * o.size / c.size;
  const wind = V(s * 0.118, 0.159, 0.19);
  target.add(wind.clone().sub(target).setLength(0.066 * o.size / c.size));
  target.sub(root).clampLength(0.09, 0.249).add(root);
  toe.lerp(wind.lerp(target, reach), strike);
  strikeArm(root, mid, wrist, toe, pawQ, s, { kind: 'bat', lift: strike, reach, curl: 1 - reach }, strike);
}
