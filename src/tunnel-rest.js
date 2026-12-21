// Height of the lining under the pair and of a head resting on a paw,
// in room and cat coordinates respectively.
const nestFloor = 0.038, nestHeadY = 0.077;

// Coordinates are relative to the pair's shared viewing direction. The
// first two enter at opposite ends. A latecomer follows the trailing tail.
function tunnelCompanions(c, rig, inviteSleepers = false) {
  const asleep = o => o.mode === 'nap' || o.mode === 'roll';
  const score = o => range(o.p, rig.g.position) + (asleep(o) ? 12 : 0);
  return cats.filter(o => o !== c && isResident(o) && !o.exit && !o.flock && !o.snuggleWith &&
    !followingCommand(o) && (free(o) || (inviteSleepers && o.mode === 'roll' && !o.partner && !o.place)) &&
    (inviteSleepers || (!guardsRest(o) && !asleep(o))))
    .sort((a, b) => score(a) - score(b));
}

function startNest(plan, near, requested, draw) {
  const door = tubePosition(plan, tunnelGate);
  const possible = near.filter(o => clear(door, 0.33, o, plan.actor) &&
    (requested || !isRival(plan.actor, o)));
  const mate = (!requested && possible.find(o => isBonded(plan.actor, o))) || possible[0];
  if (!mate) return false;
  plan.nest = [
    { cat: plan.actor, side: plan.side },
    { cat: mate, side: -plan.side },
  ];
  plan.friend = mate;
  plan.watch = door;
  plan.watchDir = plan.dir + PI;
  plan.linger = draw(19, 42);
  disconnect(mate);
  mate.tube = plan;
  go(mate, door, 'tunnelWalk');
  if (plan.kind === 'squeeze' && !near.some(o => joinNest(plan, o))) plan.kind = 'snug';
  return true;
}

function joinNest(plan, c) {
  if (plan.nest.length !== 2 || plan.leaving || c.tube || c === plan.actor) return false;
  const z = -1.14;
  const x = [0.37, -0.37].find(offset => {
    const p = tubePosition(plan, z, offset);
    return valid(p) && clear(p, 0.3, c, plan.actor) && straightWalk(p, tubePosition(plan, -tunnelGate));
  });
  if (!x) return false;
  disconnect(c);
  const draw = motionRandom(c);
  plan.nest.push({ cat: c, side: Math.sign(x), doubleTap: !inReplay(c) && draw() < 0.54 });
  plan.kind = 'squeeze';
  c.tube = plan;
  go(c, tubePosition(plan, z, x), 'tunnelWalk');
  return true;
}

function arriveNest(plan, c) {
  const slot = plan.nest.find(s => s.cat === c);
  slot.ready = true;
  if (plan.state === 'approach' && plan.nest[0].ready && plan.nest[1].ready) {
    plan.state = 'nest';
    plan.since = t;
    plan.end = t + plan.linger;
  }
  if (plan.state === 'nest' && !plan.leaving && t < plan.end && plan.nest[2]?.ready) {
    plan.visit = max(t, plan.since + (inReplay(c) ? 5.3 : rn(5, 8.3)));
    plan.end = max(plan.end, plan.visit + 8);
  }
}

function nestCaption(plan) {
  if (plan.leaving) return 'トンネルから出る';
  if (plan.state === 'approach') return '入口をのぞく';
  const visit = nestVisit(plan, t);
  if (visit >= 0 && visit < 2.08) return 'しっぽにちょっかい';
  if (visit >= 2.08) return visit < 3.8 ? 'すき間に割り込む' : 'ぎゅうぎゅうでお昼寝';
  return t - plan.since > 3.3 ? '中で添い寝' : 'トンネルをくぐる';
}

// Only a disruption such as rearranging the room should move a sleeper
// directly to the floor. Commands and departures wait for the group to
// untangle, starting with the cat on top.
function releaseNest(plan, interrupted) {
  if (interrupted && plan.nest[2]?.cat === interrupted && !plan.nest[2].ready) {
    plan.nest.pop();
    interrupted.tube = null;
    plan.kind = 'snug';
    return;
  }
  plan.rig.owner = null;
  for (const [i, slot] of plan.nest.entries()) {
    const cat = slot.cat;
    cat.tube = null;
    if (slot.ready) {
      const gate = tubePosition(plan, i === 1 ? tunnelGate : -tunnelGate);
      if (interrupted || !valid(cat.p)) cat.p.copy(gate);
      cat.p.y = 0;
      if (!clear(cat.p, 0.24, cat)) cat.p.copy(choose(cat, 0.54, cat.dir, 0.29));
      cat.ground = null;
      cat.speed = cat.actual = 0;
    }
    if (cat !== interrupted) act(cat, 'wait', inReplay(cat) ? 20 : 1.6);
  }
  if (!interrupted) for (const slot of plan.nest) slot.resume?.();
}

function leaveNest(c, plan, resume) {
  if (plan.state === 'approach') return false;
  plan.nest.find(s => s.cat === c).resume = resume;
  plan.leaving = true;
  plan.end = min(plan.end, max(plan.since + 3.45, t));
  return true;
}

function nestVisit(plan, clock) {
  if (plan.visit == null) return -1;
  const age = clock - plan.visit;
  // A second prod after a hesitation, with the body still at the rim.
  if (plan.nest[2].doubleTap) return age - 1.17 * sm(1.68, 2.12, age);
  return age;
}

function nestTick(c, plan, dt) {
  const slots = plan.nest, slot = slots.find(s => s.cat === c);
  if (plan.state === 'approach') return;
  const now = min(t, plan.end);
  const age = now - plan.since;
  const visit = nestVisit(plan, now);
  const exit = t - plan.end;
  const extra = visit >= 0;
  if (exit >= 0) plan.leaving = true;
  const late = slot === slots[2], turn = slot === slots[1];
  const side = slot.side;
  const out = exit - (late || !extra ? 0 : 1.56);
  const leave = sm(0.47, 1.85, out);
  const relax = sm(0.49, 0, out);
  const nudge = restPulse(visit, 1.08, 1.38, 1.47, 1.98);
  const push = sm(2.05, 3.66, visit) * sm(1.23, 0.35, exit);
  const stir = restPulse(visit, 2.32, 2.94, 3.32, 4.44);
  const loaf = late ? sm(3.57, 4.41, visit) : turn ? sm(2.47, 3.39, age) : sm(3.15, 4.02, age);
  const pose = slot.pose = { nest: true, side, low: 1, tilt: 0, meet: 0, tail: 1,
    loaf: loaf * relax, lift: 0, jerk: 0, push, stir, closed: 0, nudge };
  let x, z, angle = 0, height;
  if (late) {
    // First test the tail, pull back, then climb between the two backs.
    const approach = sm(0, 1.29, visit);
    const climb = sm(1.95, 3.66, visit);
    const retreat = sm(0.34, 1.76, exit);
    const align = sm(0, 0.63, visit);
    x = side * 0.37 * (1 - align) - plan.side * 0.078 * (align - climb);
    const reach = 0.528 - 0.70 * plan.actor.size - 0.267 * c.size;
    z = mix(-1.14, reach, approach) - 0.157 * restPulse(visit, 1.4, 1.78, 1.94, 2.35) +
      (0.35 + 0.16 * (1 - c.size) - reach) * climb;
    x = mix(x, side * 0.37, sm(0.86, 1, retreat));
    z = mix(z, -1.14, retreat);
    const over = pose.over = sm(-0.29, 0.18, z);
    const backs = max(...slots.slice(0, 2).map(s => s.cat.size * (0.166 + 0.018 * s.cat.plump)));
    height = sm(-0.98, -0.6, z) * (0.019 + (backs - 0.028) * over);
    const taller = max(slots[0].cat.size, slots[1].cat.size);
    pose.nape = (nestFloor + (nestHeadY + 0.04) * taller - height) / c.size;
    pose.lift = 0.08 * restPulse(z, -0.54, -0.23, -0.15, 0.12);
    pose.prod = restPulse(visit, 0.84, 1.18, 1.48, 1.75) * relax;
    pose.closed = sm(4.1, 5.5, visit) * relax;
    pose.low = sm(-1.12, -0.63, z);
    pose.loaf = max(pose.loaf, over * 0.84);
    pose.tail = pose.low;
  } else {
    const together = sm(2.38, 3.46, age);
    const settle = turn ? sm(1.48, 2.52, age) : sm(0.7, 2.82, age);
    const lateral = (0.066 + 0.009 * c.plump) * c.size;
    const target = 0.364 + 0.18 * (1 - c.size) + (turn ? 0.016 : -0.016);
    x = side * (lateral + 0.023 * (1 - together) + 0.012 * push) * settle;
    if (turn) {
      const spin = sm(1.24, 2.52, age);
      angle = side * PI * (1 - spin);
      pose.angle = angle;
      pose.bend = sin(PI * spin);
      x *= 1 - pose.bend;
      z = mix(tunnelGate, 0.245, sm(0.18, 1.52, age)) + (target - 0.245) * sm(1.68, 2.81, age);
    } else {
      z = mix(-tunnelGate, -0.417, sm(0.36, 1.55, age)) + (target + 0.417) * sm(1.66, 3.31, age);
    }
    x *= 1 - leave;
    z = mix(z, turn ? tunnelGate : -tunnelGate, leave);
    pose.low = sm(1.035, 0.73, abs(z));
    pose.tail = pose.low;
    pose.jerk = !turn ? 0.48 * restPulse(visit, 1.355, 1.51, 1.58, 2.03) : 0;
    pose.closed = sm(turn ? 3.09 : 3.83, turn ? 4.25 : 5.05, age) * relax *
      (1 - (turn ? 0.3 : 0.94) * stir - (turn ? 0 : 0.7) * nudge);
    height = pose.low * mix(0.019, nestFloor, settle);
  }
  pose.late = late;
  pose.across = x;
  pose.low *= 1 - pose.loaf;
  const target = tubePosition(plan, z, x);
  c.speed = range(c.p, target) / dt;
  c.p.copy(target).setY(height);
  c.dir = c.heading = c.root.rotation.y = plan.dir + angle;
  c.turn = c.yawRate = 0;
  if (slot === slots[0]) plan.z = z;
  if (exit > (extra ? 3.5 : 1.93) && c === plan.actor) releaseNest(plan);
}

// Slide the paws forward as the chest comes down. Keep the inside paw
// under the chin, the other just behind it on the rising tunnel lining.
function nestForeleg(f, s, mid, ankle, toe, pawQ) {
  const inside = s !== f.side;
  const reach = inside ? 0.204 : 0.182;
  const y = inside ? 0.019 : 0.021;
  mid.lerp(V(s * 0.055, 0.034, reach - 0.124), f.loaf);
  ankle.lerp(V(s * 0.035, y + 0.005, reach - 0.037), f.loaf);
  toe.lerp(V(s * (inside ? 0.021 : 0.024), y, reach), f.loaf);
  pawQ.slerp(rot(0, -s * (inside ? 0.17 : 0.35), -s * 0.05), f.loaf);
}

function nestHead(c, f, hp, q) {
  const { side, stir, nudge, loaf, push, late } = f;
  const rest = sm(0.06, 1, f.closed);
  const breath = c.idleMotion.ribs;
  hp.y -= 0.059 * f.low;
  if (late) {
    hp.y -= 0.073 * nudge + 0.051 * f.over;
    hp.z += 0.021 * f.over;
    q.slerp(rot(0.45 * nudge + 0.09, 0.14 * side * sin(t * 3) * (1 - rest), -0.12 * side * push), f.low + loaf);
    // The body rides on the higher back. Let the head nestle lower,
    // against the two napes, even when the visitor is a smaller cat.
    hp.x *= 1 - rest;
    hp.y = mix(hp.y, f.nape + 0.048 + 0.001 * breath, rest);
    hp.z -= 0.028 * rest;
  } else {
    if (f.bend) {
      hp.z = mix(hp.z, 0.114, f.bend);
      hp.x -= side * 0.072 * f.bend;
      q.slerp(rot(0.12, -side * 1.06), f.bend);
    }
    // Stop scanning as the cheek comes to rest. Keep the chin on the paw
    // through each breath, even when the shoulders are higher on a round cat.
    hp.x = mix(hp.x, -side * (0.011 + 0.008 * push + 0.006 * c.plump), loaf);
    hp.y += loaf * (0.017 * stir + 0.026 * nudge);
    hp.y = mix(hp.y, nestHeadY + 0.0006 * breath, rest);
    q.slerp(rot(0.08 * rest - 0.23 * stir, -side * (0.09 + 0.34 * nudge),
      side * (0.14 + 0.045 * push + 0.06 * cos(c.offset))), loaf);
  }
}

// As the second cat rotates, guide each tail link along the lining
// instead of shortening it or letting it stick out through the cloth.
function nestTail(c, f, base, q) {
  const a = f.angle;
  const across = f.across / c.size + base.x * cos(a) + base.z * sin(a);
  const outward = V(across * cos(a), base.y + (c.p.y - tunnelRadius) / c.size, across * sin(a));
  const weight = sm(0.12, 0.213, outward.length() * c.size);
  if (!weight) return;
  outward.normalize();
  const axis = V(0, 0, -1).applyQuaternion(q);
  const into = axis.dot(outward);
  if (into < 0) return;
  const tangent = axis.clone().addScaledVector(outward, -weight * into);
  // Run along the tube as the tip meets the wall.
  tangent.addScaledVector(V(sin(a), 0, -cos(a)), weight * into * 1.36);
  q.premultiply(new T.Quaternion().setFromUnitVectors(axis, tangent.normalize()));
}

function nestPaw(c, f, s, root, mid, ankle, toe, pawQ) {
  if (s !== c.tube.side) return;
  // Follow the moving tip until the swat lands, then let it flick free.
  const sleeper = c.tube.actor;
  const tip = V(0, 0, -0.35).applyMatrix4(sleeper.m[38]).multiplyScalar(sleeper.size)
    .applyAxisAngle(roomUp, sleeper.dir).add(sleeper.p);
  const reach = restPulse(nestVisit(c.tube, t), 1.14, 1.305, 1.37, 1.51);
  const contact = localFoot(c, tip).setY((tip.y + 0.018 - c.p.y) / c.size);
  const pad = V(s * 0.128, 0.147, 0.195).lerp(contact, reach);
  pad.sub(root).clampLength(0.04, 0.228).add(root);
  toe.lerp(pad, f.prod);
  strikeArm(root, mid, ankle, toe, pawQ, s, { kind: 'bat', lift: f.prod, reach, curl: 1 - reach }, f.prod);
}
