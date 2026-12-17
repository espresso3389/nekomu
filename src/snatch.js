// Walk past the carrier's flank. The carrier keeps going straight and
// never turns to offer the toy. Measure the approach in the carrier's frame.
function snatchPlush(thief, owner, style, outcome) {
  if (thief.plush || thief.partner || owner.partner || !owner.plush || owner.plush.side ||
      owner.plush === owner.favoritePlush || owner.plush.napRequested) return false;
  const dir = owner.dir, angle = ang(yaw(owner.p, thief.p) - dir);
  const draw = motionRandom(thief);
  style ??= abs(angle) > 2.03 ? 'rear' : abs(angle) < 0.82 ? 'front' : 'side';
  const rear = style === 'rear', front = style === 'front';
  const approach = rear ? 1.18 : front ? 1.99 : 1.57;
  const side = angle < 0 ? -1 : 1;
  // The thief's first draw may already have triggered this prank. Use
  // the carrier's own draw so a spontaneous approach can still succeed.
  const respond = motionRandom(owner);
  const alert = (rear ? 0.19 : front ? 0.43 : 0.32) + 0.12 * gestureEnergy(owner);
  outcome ??= respond() >= alert ? 'take' : respond() < 0.24 + 0.37 * gestureEnergy(owner) ? 'counter' : 'dodge';
  const stop = draw(0.33, 0.49);
  for (const advance of [stop, 0.18, 0.06]) {
    const forward = ahead(owner.p, dir, advance);
    const grip = ahead(forward, dir, 0.301 * owner.size);
    const offset = (x, z) => ahead(ahead(grip, dir, z), dir + side * PI / 2, x);
    const bite = offset(0.111, 0);
    const contact = ahead(bite, dir - side * approach, -0.296 * thief.size);
    const gate = rear ? offset(0.57, -0.47) : front ? offset(0.52, 0.47) : offset(0.79, -0.19);
    const start = thief.p.clone();
    // Pass the hips on the outside before cutting in. A direct diagonal
    // from behind would lead through the other cat's hind legs.
    const via = rear && abs(sin(angle)) * range(start, owner.p) < 0.43
      ? offset(0.5, -advance - 0.31 * owner.size - 0.13) : null;
    const route = [start, ...(via ? [via] : []), gate, contact];
    if (!prankSpace(forward, owner, thief) || !straightWalk(owner.p, forward) ||
        route.some((p, i) => i && (!prankSpace(p, owner, thief) || !straightWalk(route[i - 1], p)))) continue;
    // The carrier needs a clear escape lane on the side away from the thief.
    const taking = outcome === 'take';
    const exits = !taking ? [-0.93, -0.53, -1.46] : rear ? [-0.21, 0.32, -0.72] :
      front ? [PI - 0.22, PI - 0.64, 1.95] : [-1.06, -0.68, -0.24];
    const escape = taking ? contact : forward;
    let exit = null;
    for (const distance of [1.43, 0.92, 0.62]) {
      for (const turn of exits) {
        const to = ahead(escape, dir + side * turn, distance);
        if (prankSpace(to, owner, thief) && straightWalk(escape, to)) {
          exit = to;
          break;
        }
      }
      if (exit) break;
    }
    if (!exit) continue;
    const miss = ahead(contact, yaw(gate, contact), 0.19);
    if (outcome === 'dodge' && (!prankSpace(miss, owner, thief) || !straightWalk(contact, miss))) continue;
    const distance = range(start, via || gate) + (via ? range(via, gate) : 0);
    const turn = abs(ang(yaw(start, via || gate) - thief.dir)) / 3.3;
    const wait = inReplay(thief) ? 1.56 : turn + max(0.51, distance / (rear ? draw(0.39, 0.49) : draw(0.5, 0.69)));
    const dash = draw(0.216, 0.274);
    const plan = { thief, owner, style, outcome, side, dir, start, via, gate, contact, exit, forward, grip, bite, miss,
      from: owner.p.clone(), since: t, wait, turn: min(turn, wait * 0.46), distance,
      hit: wait + dash, hold: draw(0.094, 0.14) };
    disconnect(thief);
    thief.partner = owner;
    owner.partner = thief;
    thief.social = owner.social = 'plush';
    thief.snatching = true;
    thief.snatch = owner.snatch = plan;
    thief.lead = false;
    owner.lead = true;
    go(owner, forward, 'meet');
    go(thief, gate, 'meet');
    return true;
  }
  return false;
}

function moveSnatcher(c, to, heading, dt, limit) {
  const turn = cl(ang(heading - c.dir), -limit * dt, limit * dt);
  c.heading = heading;
  c.root.rotation.y = c.dir = ang(c.dir + turn);
  c.yawRate = turn / dt;
  c.turn = damp(c.turn, cl(c.yawRate / 3.35, -1, 1), 14, dt);
  c.turnError = ang(heading - c.dir);
  c.speed = range(c.p, to) / dt;
  c.p.copy(to);
}

// Sample both paths on one clock, after the ordinary movement pass and
// before foot placement. Only the last stride reveals the interception.
function stepSnatch(plan, dt) {
  const { thief, owner, start, via, gate, contact, forward, hit, hold, wait, dir, side } = plan;
  const age = t - plan.since;
  if (age <= 0) return;
  // Ease into the walk without braking at the last stride.
  const progress = cl((age - plan.turn) / (wait - plan.turn));
  const u = progress * progress * (2 - progress);
  const dash = cl((age - wait) / (hit - wait));
  const after = age - hit;
  const pass = V().lerpVectors(plan.from, forward, sm(0, hit, age));
  const to = V();
  let facing;
  if (age < wait) {
    const dist = plan.distance * u;
    const first = via ? range(start, via) : 0;
    const a = dist < first ? start : via || start, b = dist < first ? via : gate;
    to.lerpVectors(a, b, dist < first ? dist / first : (dist - first) / max(0.001, plan.distance - first));
    facing = yaw(a, b);
  } else {
    to.lerpVectors(gate, contact, dash * (0.26 + dash * (1.95 - 1.21 * dash)));
    const cut = yaw(gate, contact);
    const close = dir - side * (plan.style === 'rear' ? 0.72 : plan.style === 'front' ? 2.34 : 1.23);
    facing = cut + ang(close - cut) * sm(0.12, 0.91, dash);
  }
  const missed = plan.outcome !== 'take', dodge = plan.outcome === 'dodge';
  let ownerDir = dir;
  if (missed) {
    const turn = sm(dodge ? -0.078 : 0.065, dodge ? 0.2 : 0.32, after);
    ownerDir += ang(yaw(forward, plan.exit) - dir) * turn;
    const leave = sm(dodge ? -0.08 : 0.08, 0.57, after);
    pass.lerp(plan.exit, leave * min(0.64, 0.58 / range(forward, plan.exit)));
    if (dodge) {
      to.lerp(plan.miss, 1 - (1 - cl(after / 0.24)) ** 2);
      facing += ang(yaw(to, pass) - facing) * sm(0.15, 0.52, after);
    } else {
      to.lerp(gate, 0.76 * sm(0.014, 0.27, after));
    }
  }
  if (!owner.plush || !clear(to, 0.28, thief, owner) || !clear(pass, 0.28, owner, thief) ||
      range(to, pass) < 0.275 * (thief.size + owner.size) / 2) {
    cancelPair(thief);
    act(thief, 'wait', 0.8);
    return;
  }
  moveSnatcher(owner, pass, ownerDir, dt, missed ? 7.4 : 3.1);
  moveSnatcher(thief, to, facing, dt, age < wait ? 3.7 : 8.6);
  if (missed) {
    // Never set up a shared bite on a miss, even for a single frame.
    if (after >= 0.51) {
      cancelPair(thief);
      act(thief, 'wait', 0.86);
      hear(thief, plan.exit, 0.9);
    }
    return;
  }
  if (age >= hit && thief.mode === 'meet') {
    act(thief, 'tug', hold);
    act(owner, 'tug', hold);
  }
  if (after >= hold) letGoOfPlush(owner, thief);
}

function runWithPrize(c, age, dt) {
  const { from, exit } = c.getaway;
  const u = cl(age / c.timer);
  const distance = min(0.85, range(from, exit) * 0.72);
  const to = from.clone().lerp(exit, distance / range(from, exit) * u * u * (2 - u));
  if (!clear(to, 0.27, c) || !straightWalk(c.p, to)) {
    c.timer = age;
    c.speed = 0;
    return;
  }
  moveSnatcher(c, to, yaw(from, exit), dt, 7.6);
}

// The heads stay on their walking poses until the last instant. Match
// the two lips to different ends of the actual toy, independently of size.
function snatchHead(c, hp, headQ) {
  const plan = c.snatch;
  const taking = c === plan.thief;
  const age = t - plan.since - plan.hit;
  if (taking) {
    // Follow the carrier from low down, or glance away as if passing by.
    const stalk = plan.style === 'rear';
    const casual = restPulse(t - plan.since, 0.02, 0.41, plan.wait - 0.13, plan.wait + 0.075);
    hp.y -= (stalk ? 0.028 : 0) * casual;
    headQ.slerp(rot(stalk ? -0.035 : 0.11, plan.side * (stalk ? -0.31 : 0.42)), casual);
  }
  const missed = plan.outcome !== 'take', dodge = plan.outcome === 'dodge';
  if (missed && !taking) {
    const away = restPulse(age, dodge ? -0.096 : -0.19, dodge ? 0.049 : -0.046, 0.106, 0.41);
    hp.x -= plan.side * 0.089 * away;
    hp.z -= 0.04 * away;
    headQ.slerp(rot(-0.09, -plan.side * 0.83, 0.13 * plan.side), away);
    return;
  }
  // On a miss, commit to exactly the same bite before overshooting
  // or recoiling. Only the carrier knows the toy has moved.
  if (missed && age > 0) {
    const recover = restPulse(age, 0, dodge ? 0.23 : 0.063, 0.29, 0.51);
    hp.z += (dodge ? 0.022 : -0.068) * recover;
    hp.y += (dodge ? -0.04 : 0.045) * recover;
    headQ.slerp(rot(dodge ? 0.14 : -0.39, plan.side * (dodge ? -0.52 : 0.59)), recover);
  }
  const weight = sm(taking ? -0.165 : -0.115, -0.012, age) * (missed ? sm(dodge ? 0.093 : 0.058, 0.007, age) : 1);
  if (!weight) return;
  const turn = missed ? 0 : sm(0, plan.hold, age);
  const target = taking ? plan.bite : plan.grip;
  const local = localFoot(c, target);
  local.x += cos(c.dir - plan.dir) * plan.side * turn * 0.05 / c.size;
  local.z += sin(c.dir - plan.dir) * plan.side * turn * 0.05 / c.size;
  local.y = (0.247 * plan.owner.size + 0.036 * turn) / c.size;
  const look = taking ? ang(yaw(c.p, plan.grip) - c.dir) : 0.21 * plan.side * turn;
  const q = rot(0.12 - 0.24 * turn, look, (taking ? -0.18 : 0.12) * plan.side * turn);
  local.sub(V(0, -0.032, 0.069).applyQuaternion(q));
  const extension = hypot(local.x, local.z);
  if (extension > 0.277) {
    local.x *= 0.277 / extension;
    local.z *= 0.277 / extension;
  }
  hp.lerp(local, weight);
  headQ.slerp(q, weight);
}

// The carrier guards the toy with its head turned away and swats with
// the nearer paw. Aim at the incoming cheek independently of pose order.
function guardPlush(c, s, root, mid, wrist, toe, pawQ) {
  const { thief, owner, side, since, hit, outcome, bite, contact, grip } = c.snatch;
  if (outcome !== 'counter' || owner !== c || s !== side) return;
  const age = t - since - hit;
  const lift = restPulse(age, -0.225, -0.084, 0.074, 0.27);
  if (!lift) return;
  const reach = restPulse(age, -0.066, -0.005, 0.018, 0.143);
  const point = localFoot(c, ahead(bite, yaw(contact, grip), -0.065 * thief.size));
  point.y = 0.247 + 0.04 * thief.size / c.size;
  point.sub(root);
  point.setLength(cl(point.length() - 0.07 * thief.size / c.size, 0.09, 0.248)).add(root);
  toe.lerp(V(s * 0.082, 0.157, 0.21).lerp(point, reach), lift);
  strikeArm(root, mid, wrist, toe, pawQ, s, { kind: 'bat', lift, reach, curl: 1 - reach }, lift);
}
