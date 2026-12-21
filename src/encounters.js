// The two cats share one timeline. Sample the details once per encounter,
// then check the current floor and the partner again before changing roles.
function planGroom(giver, receiver, returning) {
  const draw = motionRandom(giver);
  const energy = gestureEnergy(giver);
  const trust = cl(catAffinity(giver, receiver));
  const affection = receiver.needs?.affection ?? 0.3;
  const demo = inReplay(giver);
  const side = demo ? 1 : choosePaw(giver, 0, draw);
  const count = demo ? 6 : (returning ? 3 : 4) + Math.round(draw(0, 2) + trust + energy);
  const split = demo ? 3 : Math.floor(count * draw(0.42, 0.68));
  const beats = [];
  let at = 0.48, pause;
  for (let i = 0; i < count; i++) {
    if (i === split) {
      pause = at;
      at += demo ? 0.53 : draw(0.31, 0.74);
    }
    const span = demo ? 0.51 : draw(0.51, 0.68) - 0.15 * energy;
    beats.push({ at, span });
    at += span;
  }
  return {
    beats, side, pause, resume: beats[split].at, returning,
    duration: demo ? 4.44 : at + 0.34,
    switchCheek: demo || draw() < 0.48 + 0.28 * trust,
    reciprocate: !demo && !returning && trust > 0.18 && !isAloof(receiver) &&
      draw() < 0.1 + 0.52 * trust + 0.21 * affection,
  };
}

function startGroom(giver, receiver, returning = false) {
  const plan = planGroom(giver, receiver, returning);
  for (const c of [giver, receiver]) {
    c.groomPlan = plan;
    c.lead = c === giver;
    act(c, c.lead ? 'groom' : 'groomed', plan.duration);
  }
}

function groomFrame(c, age) {
  const plan = c.groomPlan;
  if (!plan || (c.mode !== 'groom' && c.mode !== 'groomed')) return null;
  const { beats, side, pause, resume, duration } = plan;
  const beat = beats.find(b => age >= b.at && age < b.at + b.span);
  const u = beat ? (age - beat.at) / beat.span : 0;
  // Asymmetric licking stroke: tongue extends briskly, sweeps upward along the coat, then retracts.
  const lick = beat ? sm(0.06, 0.28, u) * sm(0.95, 0.68, u) : 0;
  const sweep = beat ? sm(0.18, 0.82, u) : 0;
  const ease = restPulse(age, 0, 0.49, duration - 0.34, duration);
  const rest = restPulse(age, pause - 0.06, pause + 0.15, resume - 0.11, resume + 0.09);
  const cheek = side * ease * (plan.switchCheek ? 1 - 2 * sm(pause, resume, age) : 1);
  // The receiver settles into the contact over several strokes, then
  // lingers even when the other cat pauses or changes sides.
  const relax = sm(0.54, min(2.45, duration * 0.66), age);
  const lean = side * sm(0.24, min(1.86, duration * 0.55), age) *
    (plan.switchCheek ? 1 - 1.55 * sm(pause - 0.25, min(duration, resume + 1.06), age) : 1);
  return { lick, sweep, rest, cheek, ease, relax, lean };
}

// Aim the extended tongue along an upward sweeping arc on the partner's forehead.
function groomContact(c, frame, hp, q, weight) {
  const other = c.partner;
  const y = 0.034 + 0.014 * frame.sweep;
  const target = V(0.016 * frame.cheek, y, 0.039 - 0.01 * frame.sweep)
    .applyMatrix4(other.m[39]).multiplyScalar(other.size).applyQuaternion(other.root.quaternion).add(other.p)
    .sub(c.p).applyAxisAngle(V(0, 1, 0), -c.dir).divideScalar(c.size);
  const tipLocal = tongueTipFor(0.98, frame.sweep);
  const offset = target.sub(tipLocal.applyQuaternion(q)).sub(hp);
  hp.addScaledVector(offset.clampLength(0, 0.056), weight * frame.ease * (1 - frame.rest));
}

// Playful paw taps and cheek/ear grooming directly from the shoulder-to-shoulder seated pose.
function planSitPlay(giver, receiver, kind = 'nuzzlePlay', returning = false) {
  const draw = motionRandom(giver);
  const energy = gestureEnergy(giver);
  const trust = cl(catAffinity(giver, receiver));
  const affection = receiver.needs?.affection ?? 0.3;
  const demo = inReplay(giver);
  const nuzzleEnd = kind === 'nuzzlePlay' ? (demo ? 1.56 : draw(1.35, 1.8)) : 0;
  const taps = kind === 'nuzzlePlay'
    ? [
        { at: 0.36, span: 0.48 },
        { at: 0.94, span: 0.5 },
      ]
    : [];
  const count = demo ? 5 : (returning ? 3 : 4) + Math.round(draw(0, 2) + trust * 0.8);
  const split = demo ? 3 : Math.max(1, Math.floor(count * draw(0.45, 0.65)));
  const beats = [];
  let at = nuzzleEnd + 0.34, pause;
  for (let i = 0; i < count; i++) {
    if (i === split) {
      pause = at;
      at += demo ? 0.42 : draw(0.28, 0.6);
    }
    const span = demo ? 0.54 : draw(0.5, 0.66) - 0.1 * energy;
    beats.push({ at, span });
    at += span;
  }
  return {
    giver,
    receiver,
    kind,
    start: t,
    nuzzleEnd,
    taps,
    beats,
    pause,
    resume: beats[split]?.at ?? at,
    returning,
    duration: demo ? 5.6 : at + 0.42,
    reciprocate: !demo && !returning && trust > 0.25 && !isAloof(receiver) &&
      draw() < 0.16 + 0.48 * trust + 0.2 * affection,
  };
}

function startSitPlay(giver, receiver, kind = 'groom', returning = false) {
  if (!giver || !receiver || giver.snuggleWith !== receiver || receiver.snuggleWith !== giver) return false;
  if (giver.mode !== 'sit' || receiver.mode !== 'sit') return false;
  const plan = planSitPlay(giver, receiver, kind, returning);
  giver.sitPlay = receiver.sitPlay = plan;
  const need = plan.duration + 3.5;
  giver.timer = max(giver.timer, t - giver.since + need);
  receiver.timer = max(receiver.timer, t - receiver.since + need);
  giver.sitPlayNext = receiver.sitPlayNext = t + plan.duration + rn(6, 13);
  if (t >= (giver.voiceUntil || 0) && rand() < 0.32) speak(giver, 'trill');
  return true;
}

function clearSitPlay(c) {
  if (!c?.sitPlay) return;
  const { giver, receiver } = c.sitPlay;
  if (giver) giver.sitPlay = null;
  if (receiver) receiver.sitPlay = null;
}

function sitPlayFrame(c) {
  const plan = c.sitPlay;
  if (!plan) return null;
  const other = plan.giver === c ? plan.receiver : plan.giver;
  if (!other || c.snuggleWith !== other || other.snuggleWith !== c || c.mode !== 'sit' || other.mode !== 'sit') {
    return null;
  }
  const age = t - plan.start;
  if (age < 0 || age > plan.duration + 0.05) return null;
  const isGiver = plan.giver === c;
  const toward = localFoot(c, other.p).x >= 0 ? 1 : -1;
  const playPhase = plan.nuzzleEnd > 0 ? restPulse(age, 0, 0.24, plan.nuzzleEnd - 0.22, plan.nuzzleEnd) : 0;
  let pawReach = 0;
  for (const tap of plan.taps) {
    if (age >= tap.at && age < tap.at + tap.span) {
      const u = (age - tap.at) / tap.span;
      pawReach = max(pawReach, sm(0, 0.36, u) * sm(1, 0.56, u));
    }
  }
  const groomStart = plan.nuzzleEnd;
  const groomEase = restPulse(age, groomStart, groomStart + 0.44, plan.duration - 0.38, plan.duration);
  const beat = plan.beats.find(b => age >= b.at && age < b.at + b.span);
  const u = beat ? (age - beat.at) / beat.span : 0;
  const lick = beat ? sm(0.06, 0.28, u) * sm(0.95, 0.68, u) : 0;
  const sweep = beat ? sm(0.18, 0.82, u) : 0;
  const rest = plan.pause != null ? restPulse(age, plan.pause - 0.06, plan.pause + 0.12, plan.resume - 0.1, plan.resume + 0.08) : 0;
  const relax = sm(groomStart + 0.2, min(plan.duration - 0.4, groomStart + 1.1), age) * sm(plan.duration, plan.duration - 0.35, age);
  return { isGiver, other, toward, age, playPhase, pawReach, groomEase, lick, sweep, rest, relax };
}

function sitPlayHead(c, sp, hp, headQ) {
  const other = sp.other;
  const otherToward = localFoot(other, c.p).x >= 0 ? 1 : -1;
  if (sp.isGiver) {
    const active = max(sp.playPhase, sp.groomEase);
    const otherHeadWorld = other.head.clone().multiplyScalar(other.size).applyQuaternion(other.root.quaternion).add(other.p);
    const rel = otherHeadWorld.clone().sub(c.p).applyAxisAngle(V(0, 1, 0), -c.dir).divideScalar(c.size);
    const dx = rel.x - hp.x, dz = rel.z - hp.z;
    const aimYaw = cl(atan2(dx, max(0.02, dz)), -1.25, 1.25);
    const pitch = sp.groomEase > 0.01
      ? 0.2 + (0.14 - 0.24 * sp.sweep) * sp.lick
      : 0.04;
    const roll = -sp.toward * (0.14 * sp.playPhase + 0.18 * sp.groomEase);
    headQ.slerp(rot(pitch, aimYaw, roll), cl(active * 0.92));
    if (sp.groomEase > 0.01) {
      // Sweep upward across the companion's nearer cheek and ear base.
      const patch = V(
        otherToward * (0.044 - 0.008 * sp.sweep),
        0.002 + 0.022 * sp.sweep,
        0.026 - 0.01 * sp.sweep,
      );
      const target = patch
        .applyMatrix4(other.m[39]).multiplyScalar(other.size).applyQuaternion(other.root.quaternion).add(other.p)
        .sub(c.p).applyAxisAngle(V(0, 1, 0), -c.dir).divideScalar(c.size);
      const tipLocal = tongueTipFor(0.98, sp.sweep);
      const offset = target.sub(tipLocal.applyQuaternion(headQ)).sub(hp);
      hp.addScaledVector(offset.clampLength(0, 0.068), sp.groomEase * (1 - sp.rest));
    }
  } else {
    // Receiver gently dodges the playful tap, then tilts its cheek into the grooming.
    if (sp.playPhase > 0.01) {
      const shy = sp.pawReach;
      hp.x -= sp.toward * 0.014 * shy;
      headQ.multiply(rot(0.06 * shy, -sp.toward * 0.24 * shy, -sp.toward * 0.16 * shy));
    }
    if (sp.groomEase > 0.01) {
      const w = sp.groomEase;
      hp.y -= 0.022 * w;
      hp.x += sp.toward * 0.008 * w;
      headQ.slerp(rot(0.24, sp.toward * 0.22, -sp.toward * 0.28), w * 0.72);
    }
  }
}

function sitPlayPaw(c, sp, s, root, mid, ankle, toe, pawQ) {
  if (!sp.isGiver || sp.pawReach < 0.001 || s !== sp.toward) return;
  const other = sp.other;
  const otherToward = localFoot(other, c.p).x >= 0 ? 1 : -1;
  // Aim gently at the companion's nearer cheek/shoulder while the opposite paw stays planted.
  const worldTarget = V(otherToward * 0.056, -0.012, 0.026)
    .applyMatrix4(other.m[39]).multiplyScalar(other.size).applyQuaternion(other.root.quaternion).add(other.p);
  const pad = localFoot(c, worldTarget);
  pad.y = cl(pad.y, 0.14, 0.28);
  const wrist = pad.clone().add(V(-s * 0.012, -0.016, -0.032));
  const elbow = joint(root, wrist, 0.102, 0.091, -1, s);
  const reach = sp.pawReach;
  toe.lerp(pad, reach);
  ankle.lerp(wrist, reach);
  mid.lerp(elbow, reach);
  pawQ.slerp(rot(-0.72, -s * 0.38, s * 0.25), reach);
}

function gentleVisit(host) {
  return host.quietNap || roomActivity === 'quiet' || isAloof(host);
}

// Pick a tactic before walking up. A cautious cat needs space to turn
// away on its supporting side, not just room for an outstretched paw.
function teaseStyle(visitor, host, draw) {
  if (inReplay(visitor)) return review?.clip?.tactic ?? 'tap';
  if (gentleVisit(host) || isBonded(visitor, host)) return 'tap';
  const energy = gestureEnergy(visitor);
  const wary = max(0, -catAffinity(visitor, host));
  const bold = visitor.habit === lively || habitKey(visitor) === 'explorer';
  const burst = 0.035 + 0.16 * energy + (bold ? 0.16 : 0) + 0.13 * wary;
  const cautious = 0.09 + 0.17 * (1 - energy) + 0.21 * wary + 0.08 * (visitor.needs?.curiosity ?? 0);
  const roll = draw();
  return roll < burst ? 'burst' : roll < burst + cautious ? 'tiptoe' : 'tap';
}

function teaseExitFree(from, exit, visitor, host) {
  return valid(exit) && straightWalk(from, exit) && clear(exit, 0.36, visitor, host) &&
    clear(from.clone().lerp(exit, 0.5), 0.3, visitor, host);
}

// Plan from the exposed side of the resting pose, before the visitor walks
// over. A sleeping cat lies farther back than a cat rolling on the rug.
function teaseSpots(host) {
  const s = restingPaw(host);
  const curled = host.mode === 'nap' && !host.sleepPlan.poses;
  const shift = host.mode === 'nap' && !curled ? 0.078 : 0;
  const spot = (part, x, z, angle) => ({
    part, contact: worldFoot(host, s * (x - shift), z), toward: host.dir + s * angle,
  });
  // The paws and muzzle are tucked inside a curled sleeper.
  if (curled) return [
    spot('head', 0.112, 0.053, 1.36),
    spot('body', -0.105, 0, -PI / 2),
    spot('rump', 0.038, -0.145, 2.64),
  ];
  return [
    spot('paw', 0.15, 0.16, PI / 2),
    spot('hind', shift ? 0.199 : 0.183, -0.05, 1.93),
    spot('rump', 0.047, -0.17, 2.65),
    spot('body', -0.062, -0.01, -PI / 2),
    spot('head', 0.015, 0.245, -0.91),
    spot('face', 0.108, 0.256, 0.56),
  ];
}

// Aim once at the resting skeleton. Never follow a paw or cheek into
// the air when the sleeper recoils. Heights include the visitor's pad.
function teaseContact(visitor, host, part) {
  const s = restingPaw(host);
  function on(bone, point, up, out = 0) {
    const p = point.applyMatrix4(host.m[bone]).multiplyScalar(host.size)
      .applyQuaternion(host.root.quaternion).add(host.p);
    p.y += up * host.size + 0.019 * visitor.size;
    return ahead(p, yaw(p, visitor.p), out * host.size);
  }
  switch (part) {
    case 'paw': return on(s > 0 ? 13 : 9, V(s * 0.044, 0.019, 0.127), 0.025);
    case 'hind': return on(s > 0 ? 21 : 17, V(s * 0.047, 0.019, -0.118), 0.024);
    case 'rump': return on(0, V(0, 0.221, -0.129), 0.058, 0.054);
    case 'body': return on(1, V(0, 0.214, -0.007), 0.052, 0.052);
    case 'head': return on(39, V(s * 0.023, 0.048, 0.009), 0.004, 0.011);
    case 'face': return on(39, V(s * 0.044, -0.022, 0.042), 0.004, 0.009);
  }
}

// The first tap tests the waters. Only an unanswered tap earns a pair
// of quick strokes. Once the host swats, there is no next pair.
function planFlurry(visitor, host, draw, persistence, energy) {
  const demo = inReplay(visitor), paw = visitor.sparPaw;
  const impatience = cl(0.15 + 0.4 * gestureEnergy(host) - 0.3 * catAffinity(visitor, host)
    - (host.habit === laidBack ? 0.16 : 0));
  const remaining = host.since + host.timer - t;
  let at = demo ? 0.42 : draw(0.34, 0.49);
  const taps = [{ at, paw }];
  for (let round = 0; round < 2; round++) {
    const rebuff = impatience * (round ? 0.63 : 0.23);
    if (!demo && (draw() < rebuff || (round && draw() > 0.5 + 0.5 * persistence))) break;
    const pause = round ? draw(0.50, 0.88) : draw(0.74, 1.28);
    const next = at + (demo ? (round ? 0.71 : 0.93) : max(0.48, pause - 0.09 * energy));
    const gap = demo ? (round ? 0.18 : 0.21) : cl(draw(0.165, 0.265) - 0.03 * energy, 0.15, 0.265);
    const second = next + gap;
    if (!demo && second + 0.7 >= remaining) break;
    taps.push({ at: next, paw }, { at: second, paw });
    at = second;
  }
  return taps;
}

// Pick the arc at the start of the encounter. A sideways swat opens
// the elbow, a downward tap lifts the wrist over the sleeping cat's paw.
function planTeaseStrokes(visitor, taps, draw, energy) {
  const lateral = swatPreference(visitor, energy);
  const demo = inReplay(visitor);
  for (let i = 0; i < taps.length; i++) {
    if (demo) {
      taps[i].sweep = [0, 1, 1, 0, 1][i];
      continue;
    }
    let side = draw() < lateral * (i ? 1 : 0.46);
    // Vary the next stroke if the first two took the same path.
    if (i >= 2 && (taps[i - 1].sweep > 0.5) === (taps[i - 2].sweep > 0.5))
      side = taps[i - 1].sweep < 0.5;
    taps[i].sweep = side ? draw(0.78, 1) : draw(0, 0.22);
    // Vary aim, posture and retraction per tap so repeated pokes feel
    // tentative and slightly off-center rather than mechanically identical.
    taps[i].jitter = {
      driftX: draw(-0.022, 0.022),
      driftY: draw(-0.008, 0.014),
      driftZ: draw(-0.018, 0.014),
      guardX: draw(-0.022, 0.028),
      guardY: draw(-0.022, 0.03),
      pokeIn: draw(0.76, 1.28),
      snatch: draw(0.66, 1.28),
      hesitate: draw() < 0.44 ? draw(0.14, 0.34) : 0,
      rebound: draw(0.18, 0.5),
      replyLag: draw(-0.035, 0.055),
    };
  }
}

// A short escape after a warning. Unlike a game of chase the roles never swap.
function escapeLeg(runner, irritation, draw) {
  if (inReplay(runner)) return { angle: 0.15, side: 1, length: 2.36, dash: 1.54, follow: 1.96, delay: 0.35, glance: 0.56 };
  const side = choosePaw(runner, 0, draw);
  return { angle: side * draw(0.08, 0.54), side, length: draw(1.95, 3.18),
    dash: 1.36 + 0.39 * gestureEnergy(runner), follow: 1.56 + 0.5 * irritation, delay: draw(0.27, 0.53),
    glance: draw() < 0.67 ? draw(0.64, 1.04) : null };
}

function planTease(visitor, host) {
  const draw = motionRandom(visitor);
  const demo = inReplay(visitor), story = demo && review?.kind === 'spat';
  const energy = gestureEnergy(visitor);
  const affinity = catAffinity(visitor, host);
  const playful = visitor.habit === lively || habitKey(visitor) === 'explorer';
  const persistence = cl(0.05 + 0.39 * energy + 0.21 * (visitor.needs?.curiosity ?? 0.3) +
    (playful ? 0.25 : 0) - 0.15 * max(0, affinity), 0.06, 0.88);
  const protectedRest = gentleVisit(host);
  const remaining = host.since + host.timer - t;
  const approach = visitor.teaseApproach;
  const style = !demo && (protectedRest || isBonded(visitor, host)) ? 'tap' : approach?.style ?? 'tap';
  if (style === 'tiptoe') {
    const touch = demo ? 1.04 : draw(0.84, 1.28);
    const taps = [{ at: touch, paw: visitor.sparPaw }];
    if (!demo) {
      taps[0].jitter = {
        driftX: draw(-0.018, 0.018), driftY: draw(-0.006, 0.012), driftZ: draw(-0.014, 0.012),
        guardX: draw(-0.018, 0.022), guardY: draw(-0.018, 0.024),
        pokeIn: draw(0.82, 1.22), snatch: draw(0.72, 1.25), hesitate: draw(0.12, 0.32),
      };
    }
    return { style, taps, duration: touch + 0.64,
      outcome: 'leave', exit: approach.exit };
  }
  const burst = style === 'burst';
  const taps = burst ? planFlurry(visitor, host, draw, persistence, energy) : [];
  let count = burst ? taps.length : 1;
  if (approach?.trip) count = demo || draw() < persistence ? 2 : 1;
  else if (story) count = 3;
  else if (!burst && !demo && !protectedRest && remaining > 4.7 && draw() < persistence) {
    count = remaining > 6.6 && draw() < 0.75 * persistence ? 3 : 2;
  }
  const irritation = cl(0.22 + 0.27 * (min(3, count) - 2) + (burst ? 0.12 : 0) - 0.47 * affinity +
    0.21 * gestureEnergy(host) + (host.habit === laidBack ? -0.13 : 0));
  let outcome = 'leave';
  if (demo && burst) outcome = 'flee';
  else if (story) outcome = 'fight';
  else if (!approach?.trip && count > 1 && !isBonded(visitor, host) && draw() < irritation) {
    outcome = 'flee';
    if (draw() < 0.42 + 0.47 * irritation) {
      outcome = irritation > 0.57 && draw() < 0.66 * irritation ? 'fight' : 'chase';
    }
  }
  let at = 0, paw = visitor.sparPaw;
  for (let i = 0; !burst && i < count; i++) {
    if (i) {
      at += demo ? 0.28 : draw(0.17, 0.66);
      if (demo || draw() < 0.48) paw = -paw;
    }
    const last = i === count - 1;
    const span = demo ? 1.4 - 0.1 * i : draw(1.32, 1.5) - 0.11 * energy - 0.08 * i;
    taps.push({ at, span, paw, reply: last ? 1 : 0.48 + 0.18 * i, angry: last && outcome !== 'leave' });
    at += span;
  }
  const escape = outcome === 'chase' || outcome === 'fight' ? escapeLeg(visitor, irritation, draw) : null;
  let exit;
  if (burst && outcome === 'flee') {
    const goal = ahead(visitor.p, yaw(host.p, visitor.p) + paw * 0.74, 1.6);
    if (teaseExitFree(visitor.p, goal, visitor, host)) exit = goal;
  }
  planTeaseStrokes(visitor, taps, draw, energy);
  return { style, taps, outcome, duration: burst ? taps.at(-1).at + 0.68 : at, escape, exit };
}

function startTease(c, host) {
  act(c, 'tease');
  c.visitPlan = planTease(c, host);
  c.visitPlan.trip = c.teaseApproach.trip;
  c.visitPlan.part = c.teaseApproach.part;
  c.visitPlan.contact = teaseContact(c, host, c.visitPlan.part);
  c.teaseApproach = null;
  c.timer = c.visitPlan.duration;
  host.quietUntil = t + c.timer + rn(11, 23);
}

function flurryPhase(plan, age) {
  const { taps } = plan;
  if (age > taps.at(-1).at + 0.04) return plan.outcome === 'leave' ? '手を引く' : '怒って叩き返す';
  if (age < taps[0].at + 0.17) return '試しに一発';
  for (let i = 1; i < taps.length; i += 2) {
    if (age < taps[i].at - 0.23) break;
    if (age < taps[i + 1].at + 0.15) return i === 1 ? '続けて二発' : 'もう一度二発';
  }
  return '反応をうかがう';
}

function teaseFrame(visitor, age) {
  const plan = visitor.visitPlan;
  const part = plan?.part;
  const head = part === 'head' || part === 'face';
  if (plan?.style === 'burst' || plan?.style === 'tiptoe') {
    const { taps, contact } = plan, paw = taps[0].paw;
    const wary = plan.style === 'tiptoe', last = taps.at(-1).at, u = age - last;
    let lift = 0, reach = 0, watch = 0, rebound = 0, sweep = taps[0].sweep;
    let activeTap = taps[0];
    if (wary) {
      const j = taps[0].jitter;
      const pin = j?.pokeIn ?? 1, sn = j?.snatch ?? 1;
      lift = restPulse(age, 0.22, 0.66, last + 0.14 * sn, last + 0.38 * sn);
      let r = restPulse(u, -0.53 * pin, -0.02, 0.07 * sn, 0.23 * sn);
      if (j?.hesitate && u < -0.06) r *= 1 - j.hesitate * restPulse(u, -0.44 * pin, -0.3 * pin, -0.22 * pin, -0.08 * pin);
      reach = r;
    } else {
      // Lower the paw and look up at the sleeper between attempts.
      // Within a double tap only the wrist recoils, keeping the elbow up.
      for (let i = 0; i < taps.length; i++) {
        const a = taps[i].at, j = taps[i].jitter;
        // Turn the wrist on the way back, never switch planes on impact.
        if (i && age > taps[i - 1].at) {
          const since = age - taps[i - 1].at;
          sweep = mix(taps[i - 1].sweep, taps[i].sweep, sm(0.016, i % 2 ? 0.32 : 0.105, since));
          activeTap = taps[i];
        }
        const pin = j?.pokeIn ?? 1, sn = j?.snatch ?? 1;
        const r = restPulse(age - a, (i ? -0.091 : -0.16) * pin, -0.015, 0.017, (i ? 0.1 : 0.155) * sn);
        if (r > reach) {
          reach = r;
          activeTap = taps[i];
        }
        if (i % 2) continue;
        const first = i ? taps[i - 1].at : a;
        if (i) rebound = max(rebound, restPulse(age, first, first + 0.07, a - 0.07, a));
        lift = max(lift, restPulse(age, first - (i ? 0.28 : 0.39), first - (i ? 0.11 : 0.18), a + 0.13, a + 0.35));
        if (i + 1 < taps.length) {
          const next = taps[i + 1].at;
          watch = max(watch, restPulse(age, a + 0.055, a + 0.28, next - 0.2, next - 0.03));
        }
      }
    }
    // Let the visitor's paw leave the wrist before the sleeper bats back.
    const angry = plan.outcome !== 'leave' && u > 0.04;
    const swat = wary ? restPulse(u, 0.085, 0.27, 0.31, 0.57)
      : max(restPulse(u, 0.052, 0.18, 0.21, 0.36), angry ? restPulse(u, 0.27, 0.41, 0.44, 0.63) : 0);
    const wake = restPulse(u, head ? 0.025 : -0.08, wary ? 0.19 : 0.15, 0.39, plan.duration - last);
    const flinch = restPulse(u, wary ? 0.035 : -0.015, 0.18, 0.33, 0.64);
    const coil = restPulse(age, 0, wary ? 0.52 : 0.26, last + 0.22, plan.duration) * (1 - 0.42 * watch);
    return { kind: 'probe', paw, lift, reach, contact, wary, coil, flinch, swat, wake, angry, rebound, sweep, part,
      jitter: activeTap.jitter,
      react: restPulse(u, 0.05, 0.18, 0.22, 0.55),
      curl: lift * (1 - reach) * (wary ? 0.55 : 0.86 - 0.33 * rebound), drive: reach * (wary ? 0.7 : 0.31),
      pitch: 0.54 + 0.19 * reach - 0.32 * flinch - 0.21 * watch,
      gaze: paw * (wary ? 0.26 * coil - 0.69 * sm(0.1, 0.4, u) : 0.06 * coil) + watch * 0.25 * restingPaw(visitor.partner),
      tilt: -paw * coil * (wary ? 0.47 : 0.22) };
  }
  const tap = plan?.taps.findLast(b => age >= b.at);
  const u = tap ? (age - tap.at) * 1.4 / tap.span : age;
  const j = tap?.jitter;
  const angry = tap?.angry;
  // A paw being tapped must wait until the visiting paw starts to lift.
  const pawTap = part === 'paw';
  const lag = j?.replyLag ?? 0;
  const swat = angry ? max(restPulse(u - lag, pawTap ? 0.66 : 0.48, 0.78, 0.81, 0.98), restPulse(u - lag, 0.92, 1.05, 1.09, 1.3))
    : restPulse(u - lag, pawTap ? 0.66 : 0.53, 0.78, 0.81, 1.09) * (tap?.reply ?? 1);
  const wake = restPulse(u - lag, head ? 0.59 : 0.31, head ? 0.77 : 0.61, angry ? 1.17 : 0.96, 1.39);
  const pin = j?.pokeIn ?? 1, sn = j?.snatch ?? 1;
  const lift = restPulse(u, 0.09, 0.09 + 0.25 * pin, 0.77, 0.77 + 0.24 * sn);
  const reachOut = pawTap ? 0.57 : 0.67;
  const reachEnd = reachOut + (pawTap ? 0.18 : 0.21) * sn;
  let reach = restPulse(u, 0.29, 0.29 + 0.22 * pin, reachOut, reachEnd);
  if (j?.hesitate && u < 0.48) reach *= 1 - j.hesitate * restPulse(u, 0.31, 0.36, 0.40, 0.46);
  const flinch = angry ? restPulse(u - lag, 0.61, 0.75, 1.1, 1.39) * (0.72 + 0.42 * swat)
    : restPulse(u - lag, 0.75, 0.89, 1.03, 1.38) * (tap?.reply ?? 1);
  return { paw: tap?.paw ?? visitor.sparPaw, kind: 'probe', lift, reach, contact: plan?.contact, sweep: tap?.sweep,
    jitter: j, part, react: restPulse(u - lag, 0.63, 0.8, 0.86, 1.19) * (tap?.reply ?? 1),
    curl: lift - reach, flinch, pitch: 0.55 + 0.19 * reach - 0.33 * flinch, swat, wake, angry };
}

function chaseOff(host, visitor, escape, outcome = 'chase') {
  if (roomActivity === 'quiet' && !inReplay(visitor)) return false;
  const goal = pursuitGoal(host, visitor, escape);
  if (!goal || range(goal, visitor.p) <= 1.1 || !straightWalk(host.p, visitor.p)) return false;
  host.partner = visitor;
  visitor.partner = host;
  host.social = visitor.social = 'pursue';
  host.lead = true;
  visitor.lead = false;
  host.pursuit = visitor.pursuit = { legs: [escape], index: 0, start: t, since: t,
    outcome, from: visitor.p.clone() };
  go(visitor, goal, 'flee');
  go(host, visitor.p, 'pursue');
  return true;
}

function finishTease(visitor, host) {
  const { outcome, escape, exit, trip } = visitor.visitPlan;
  visitor.visitPlan = null;
  if (trip) {
    cancelPair(visitor);
    if (teaseExitFree(host.p, trip.exit, visitor, host)) {
      go(host, trip.exit, 'walk');
      // Let the sleeper unfold and actually move away before following.
      act(visitor, 'wait', 2.6);
      visitor.waitForPass = { host, start: host.p.clone(), trip };
      visitor.guided = trip.guided;
    } else resumeWalkToGoal(visitor, trip);
    return;
  }
  const away = yaw(host.p, visitor.p);
  if (escape && chaseOff(host, visitor, escape, outcome)) return;
  cancelPair(visitor);
  if (exit && teaseExitFree(visitor.p, exit, visitor, host)) return go(visitor, exit, 'flee');
  const flee = outcome !== 'leave' || !!exit;
  go(visitor, choose(visitor, flee ? 2.1 : 1.25, away, 0.43), flee ? 'flee' : 'walk');
}

function catchVisitor(host, visitor, plan) {
  if (plan.outcome !== 'fight' || t - plan.start < 0.85 || range(plan.from, visitor.p) < 0.95 ||
      range(host.p, visitor.p) > 0.8 || !straightWalk(host.p, visitor.p)) return;
  // Let the runner brake and turn in place. Meeting at the midpoint
  // would send the pursuing cat back past its own stopping point.
  const axis = yaw(host.p, visitor.p);
  const stop = ahead(visitor.p, axis, 0.065 * visitor.speed);
  const spots = [ahead(stop, axis + PI, 0.258 * (host.size + visitor.size)), stop];
  if (!spots.every(p => valid(p) && clear(p, 0.37, host, visitor)) ||
      !straightWalk(host.p, stop)) return;
  if (visitor.plush) releasePlush(visitor);
  for (const [i, c] of [host, visitor].entries()) {
    c.pursuit = null;
    c.social = 'spar';
    c.sparPaw = choosePaw(c, 0);
    c.retaliating = true;
    go(c, spots[i], 'meet');
  }
}
