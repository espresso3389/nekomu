// The tube runs along local Z. Both entrances and the jump to the crown
// use the same frame as the footprint in the floor plan.
const tunnelHalf = 0.61, tunnelGate = 1.03, tunnelRadius = 0.272, tunnelSeat = 0.462;
function tunnelPrint(ctx, n) {
  ctx.fillStyle = '#367c7c';
  ctx.fillRect(0, 0, n, n);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.translate(n * (i + 0.5) / 5, n * (j + 0.5) / 8);
    ctx.scale(1.39, 1);
    ctx.rotate((i + j) % 2 ? 0.33 : -0.33);
    const dot = (x, y, w, h) => {
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, 0, TAU);
      ctx.fill();
    };
    if ((i + j) % 2) {
      ctx.fillStyle = '#ffdda1';
      ctx.beginPath();
      ctx.moveTo(0, -22);
      for (let k = 0; k < 4; k++) {
        ctx.quadraticCurveTo(2, -2, 22, 0);
        ctx.rotate(PI / 2);
      }
      ctx.fill();
      ctx.fillStyle = '#adcfbd';
      dot(-33, 24, 5, 5);
      dot(31, -31, 4, 4);
    } else {
      ctx.fillStyle = '#f8eed2';
      dot(0, 11, 17, 13);
      for (let k = -1.5; k <= 1.5; k++)
        dot(k * 13.5, -15 + 11 * (abs(k) - 0.5), 5.6, 7.7);
    }
    ctx.restore();
  }
  ctx.strokeStyle = '#c8dbbc';
  ctx.setLineDash([5, 4]);
  for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) {
    const x = n * i / 5 + s * 14;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, n); ctx.stroke();
  }
}

// Pleated cloth with an open, separately shaded lining. A morph target
// flattens the upper folds under a landing without squashing the floor.
function makeTunnel() {
  const g = group(room), axle = group(g, 0, tunnelRadius);
  g.userData.skip = true;
  g.visible = false;
  const cloth = mat(0xffffff, { map: texture(1024, tunnelPrint), roughness: 1 });
  const lining = mat(0xffdfb1, { vertexColors: true, roughness: 1 });
  const binding = mat(0xdb7444), seam = mat(0xf4bf77);
  function surface(geometry, material) {
    const target = geometry.attributes.position.clone();
    for (let i = 0; i < target.count; i++) {
      const y = target.getY(i), z = target.getZ(i);
      const weight = sm(0.03, 0.22, y) * sm(0.56, 0.19, abs(z));
      target.setY(i, mix(y, tunnelSeat - tunnelRadius - 0.08 * target.getX(i) ** 2, weight));
    }
    geometry.morphAttributes.position = [target];
    return mesh(axle, geometry, material);
  }
  for (const inside of [false, true]) {
    const geo = new T.BufferGeometry(), pos = [], uv = [], index = [], color = [];
    for (let j = 0; j <= 60; j++) for (let i = 0; i <= 56; i++) {
      const u = j / 60, a = i * TAU / 56, z = (2 * u - 1) * tunnelHalf;
      const fold = sin(5 * PI * u) ** 2;
      const r = 0.263 - (inside ? 0.005 : 0) - fold * (0.011 + 0.005 * sin(a * 7 + z * 27) + 0.003 * cos(13 * a - 4 * z));
      pos.push(r * sin(a), -r * cos(a), z);
      uv.push(u, i / 56);
      const shade = 0.35 + 0.65 * abs(2 * u - 1) ** 2;
      color.push(shade, shade, shade);
      if (i && j) {
        const k = j * 57 + i;
        const tri = [k - 58, k - 57, k, k - 58, k, k - 1];
        index.push(...(inside ? tri.reverse() : tri));
      }
    }
    attr(geo, 'position', pos);
    attr(geo, 'uv', uv, 2);
    if (inside) attr(geo, 'color', color);
    geo.setIndex(index);
    geo.computeVertexNormals();
    surface(geo, inside ? lining : cloth);
  }
  for (let i = 0; i <= 5; i++) {
    const edge = i === 0 || i === 5;
    const geo = new T.TorusGeometry(edge ? 0.257 : 0.263, edge ? 0.016 : 0.008, 10, 64);
    geo.translate(0, 0, (i / 5 * 2 - 1) * tunnelHalf);
    surface(geo, edge ? binding : seam);
  }
  ao(g, 0, 0, 0.45, 1.05, 0.56);
  return tunnelRig(g);
}
function tunnelRig(g) {
  const axle = g.children[0];
  const spot = { top: V(0, tunnelSeat, 0), base: V(), tunnel: true };
  return { g, axle, spot, turn: 0, velocity: 0, dent: 0, load: 0, owner: null };
}
const playTunnel = makeTunnel();
function tunnelPoint(item, along, across = 0) {
  const [x, z, turn] = item;
  return V(across, 0, along).applyAxisAngle(roomUp, -turn * PI / 2).add(V(x, 0, z));
}
function fitTunnel(rig, item) {
  rig.item = item;
  rig.g.visible = !!item;
  if (!item) return;
  const [x, z, turn] = item;
  rig.g.position.set(x, 0, z);
  rig.dir = rig.g.rotation.y = -turn * PI / 2;
  rig.spot.top.set(x, tunnelSeat, z);
  rig.turn = rig.velocity = rig.load = rig.dent = 0;
  poseTube(rig, 0, 0);
}
function poseTube(rig, turn, dent) {
  rig.axle.rotation.z = turn;
  rig.axle.position.x = -turn * tunnelRadius;
  for (const surface of rig.axle.children) surface.morphTargetInfluences[0] = dent;
}
function springTube(rig, dt) {
  const onTop = cats.find(c => c.place === rig.spot);
  const load = onTop ? (onTop.mode === 'land' ? 1.14 : 1) : 0;
  rig.load = damp(rig.load, load, 23, dt);
  rig.dent = damp(rig.dent, rig.load, 24, dt);
  rig.velocity += (-38 * rig.turn - 6.5 * rig.velocity) * dt;
  rig.turn = cl(rig.turn + rig.velocity * dt, -0.52, 0.52);
  poseTube(rig, rig.turn, rig.dent);
}

// Try the open floor near the middle first. Do not displace an existing
// item or rely on a coordinate that was valid before the last room edit.
function addTunnel(data, size, avoidCats = false) {
  const piece = roomPieces.find(f => f.id === 'tunnel');
  let fallback;
  for (let i = 0; i < 160; i++) {
    const x = Math.round((size.x + cos(2.4 * i) * sqrt(i) * 0.23) * 100) / 100;
    const z = Math.round((size.z + sin(2.4 * i) * sqrt(i) * 0.23) * 100) / 100;
    for (const turn of [1, 0]) {
      const candidate = { ...data, tunnel: [x, z, turn] };
      if (inspectLayout(candidate, size).error) continue;
      if (!avoidCats) return candidate;
      // When the toy is requested mid-play, avoid moving a sleeper or
      // placing the openings under a cat that is already on the floor.
      const rect = furnitureRect(piece, candidate.tunnel, 0.21);
      if (cats.some(c => !c.place && insidePatch(c.p, rect))) continue;
      const open = [-1, 1].filter(s => clear(tunnelPoint(candidate.tunnel, s * tunnelGate), 0.48));
      if (open.length === 2) return candidate;
      if (open.length) fallback ??= candidate;
    }
  }
  return fallback;
}

// A single ticket covers both gates. A second cat may play outside, or
// jump onto the fabric, but never walks through an occupied tube.
const tubePairs = ['ambush', 'meet', 'tease', 'duo'];
function tubePosition(plan, along, across = 0) {
  return tunnelPoint(plan.rig.item, plan.sign * along, plan.sign * across);
}
function tubePhase(plan, state, duration, to = plan.z) {
  plan.state = state;
  plan.since = t;
  plan.duration = duration;
  plan.from = plan.z;
  plan.to = to;
}
function releaseTube(c) {
  const plan = c.tube;
  if (!plan) return;
  c.tube = null;
  if (plan.actor !== c) {
    plan.friend = null;
    return;
  }
  plan.rig.owner = null;
  if (plan.friend) {
    const other = plan.friend;
    other.tube = plan.friend = null;
    other.speed = 0;
    act(other, 'wait', inReplay(other) ? 20 : 1.3);
  }
  // External interruptions (layout change, urgent social event) may
  // invalidate the lane. Never leave a cat marooned in a blocked cell.
  if (c.mode === 'tunnel') {
    if (abs(plan.z) < 0.84) c.p.copy(tubePosition(plan, Math.sign(plan.z || -1) * tunnelGate));
    c.p.y = 0;
    c.ground = null;
    c.speed = 0;
  }
}
function clearTunnel(rig) {
  for (const c of cats) {
    if (c.tube?.rig === rig) {
      releaseTube(c);
      act(c, 'wait', 1);
    }
    if (c.reserved === rig.spot || c.place === rig.spot) {
      disconnect(c);
      c.place = c.flight = null;
      c.p.copy(rig.spot.base);
      act(c, 'wait', 1);
    }
  }
}
function leaveTube(c, resume) {
  const plan = c.tube;
  if (!plan || c !== plan.actor || c.mode !== 'tunnel') return false;
  plan.resume = resume;
  if (!plan.leaving) {
    plan.leaving = true;
    const end = plan.z < 0 || (plan.kind === 'meet' && plan.friend) ? -tunnelGate : tunnelGate;
    tubePhase(plan, end < 0 ? 'back' : 'out', 0.24 + abs(end - plan.z) / 0.83, end);
  }
  return true;
}
function mountTube(c, rig) {
  if (!available(rig.spot)) return false;
  const bases = [0.76, -0.76].map(x => tunnelPoint(rig.item, 0, x))
    .filter(p => valid(p) && clear(p, 0.34, c, rig.owner) && (inReplay(c) ||
      straightWalk(p, ahead(rig.spot.top, yaw(rig.spot.top, p), 0.49))));
  if (!bases.length) return false;
  rig.spot.base.copy(bases.sort((a, b) => range(c.p, a) - range(c.p, b))[0]);
  return jumpUp(c, rig.spot, cat => {
    cat.restAfterWatch = null;
    cat.timer = inReplay(cat) ? 12 : rn(4, 10);
    cat.topDir = rig.owner ? rig.owner.tube.dir + PI : rig.dir + (cat.id % 2 ? PI : 0);
  });
}

function tubeFriend(plan, friend, kind) {
  if (plan.friend || friend === plan.actor) return false;
  const end = kind === 'tease' ? -1 : 1;
  const lanes = [1, -1].map(s => ({ s, p: tubePosition(plan, end * 1.016, s * 0.313) }))
    .filter(({ p }) => valid(p) && clear(p, 0.32, friend, plan.actor) &&
      straightWalk(p, tubePosition(plan, end * tunnelGate)))
    .sort((a, b) => range(friend.p, a.p) - range(friend.p, b.p));
  if (!lanes.length) return false;
  const { s, p } = lanes[0];
  const at = kind === 'meet' ? tubePosition(plan, 0.974) : p;
  if (!clear(at, 0.34, friend, plan.actor)) return false;
  disconnect(friend);
  plan.friend = friend;
  plan.kind = kind;
  plan.side = s;
  plan.watch = at;
  plan.watchDir = yaw(at, tubePosition(plan, end * (kind === 'tease' ? 0.87 : 0.81)));
  friend.tube = plan;
  go(friend, at, 'tunnelWalk');
  return true;
}
function seekTunnel(c, kind, rig = playTunnel, peer = null, entry = null) {
  if (!rig.item) return false;
  if (kind === 'top') return mountTube(c, rig);
  const draw = motionRandom(c);
  if (rig.owner) {
    const plan = rig.owner.tube;
    if (plan.actor === c || plan.leaving || !['approach', 'look', 'hide'].includes(plan.state)) return false;
    return tubeFriend(plan, c, plan.state === 'hide' ? 'tease' : 'meet');
  }
  const signs = [1, -1].map(sign => ({ sign, p: tunnelPoint(rig.item, -sign * tunnelGate) }))
    .sort((a, b) => range(entry || c.p, a.p) - range(entry || c.p, b.p));
  const start = signs.find(({ p }) => clear(p, 0.38, c, peer));
  if (!start) return false;
  const sign = start.sign;
  if (kind === 'auto') {
    const roll = draw();
    kind = roll < 0.27 ? 'rest' : roll < 0.46 ? 'roll' : roll < 0.63 ? 'ambush' :
      roll < 0.74 ? 'meet' : roll < 0.83 ? 'tease' : 'run';
  }
  const plan = { actor: c, rig, sign, kind, dir: rig.dir + (sign < 0 ? PI : 0),
    state: 'approach', z: -tunnelGate, since: t, speed: draw(0.91, 1.09),
    linger: draw(6, 15), look: draw(0.43, 1.01), side: draw() < 0.5 ? -1 : 1 };
  if (tubePairs.includes(kind)) {
    const near = peer ? [peer] : cats.filter(o => o !== c && isResident(o) && free(o) && !o.exit &&
      !o.flock && !o.snuggleWith && !followingCommand(o) && !guardsRest(o) && o.mode !== 'nap')
      .sort((a, b) => range(a.p, rig.g.position) - range(b.p, rig.g.position));
    if (kind === 'duo') {
      const rider = near.find(o => mountTube(o, rig));
      if (rider) {
        plan.rider = rider;
        plan.linger = 12;
      } else plan.kind = 'rest';
    } else if (!near.some(o => tubeFriend(plan, o, kind))) plan.kind = kind === 'tease' ? 'rest' : 'run';
  }
  if (kind === 'tease' && plan.friend) plan.linger = 1.42;
  rig.owner = c;
  c.tube = plan;
  go(c, start.p, 'tunnelWalk');
  return true;
}
function considerTunnel(c) {
  if (!playTunnel.item || c.exit || c.place || c.partner || c.flight || c.reserved ||
      !autonomousAllowed(c) || t < (c.tubeCooldown ?? 0) || roomActivity === 'quiet') return false;
  if (rand() > (roomActivity === 'low' ? 0.045 : c.habit === lively ? 0.29 : 0.14)) return false;
  return seekTunnel(c, rand() < (playTunnel.owner ? 0.54 : 0.2) ? 'top' : 'auto');
}
function arriveTube(c) {
  const plan = c.tube;
  c.heading = c === plan.actor ? plan.dir : plan.watchDir;
  if (abs(ang(c.heading - c.dir)) > 0.044 || c.speed > 0.06) return;
  c.dir = c.root.rotation.y = c.heading;
  c.speed = c.actual = 0;
  c.ground = null;
  c.p.copy(c.goal);
  act(c, 'tunnel');
  c.tubeCooldown = t + rn(30, 65);
  if (plan.actor === c) tubePhase(plan, 'look', plan.look);
  else if (plan.state === 'hide') tubePhase(plan, 'hide', 1.34);
}
function tubeBlocked(plan, end) {
  // A watcher beside the opening leaves room to pass. A cat looking
  // straight in from the far end does not.
  const watcher = plan.kind === 'ambush' || plan.kind === 'tease' ? plan.friend : null;
  return !clear(tubePosition(plan, end * tunnelGate), 0.34, plan.actor, watcher);
}
function tunnelTick(c, dt) {
  const plan = c.tube;
  if (c !== plan.actor) return;
  const { rig, state, kind, friend } = plan;
  const age = t - plan.since, u = cl(age / plan.duration);
  const partnered = friend?.mode === 'tunnel';
  if (friend && !partnered && (state === 'look' || state === 'hide')) {
    if (age < (state === 'look' ? 9 : 5)) return;
    act(friend, 'wait', 1);
  }
  const dash = state === 'dash' || state === 'out';
  const progress = dash ? u * u * (2.55 - 1.55 * u) : sm(0, 1, u);
  const z = mix(plan.from, plan.to, progress);
  const exit = dash ? 1 : state === 'back' ? -1 : 0;
  if (exit * z > 0.34 && tubeBlocked(plan, exit)) {
    if (tubeBlocked(plan, -exit)) {
      // Pause the motion clock too, so clearing a gate never skips the
      // remaining steps. A waiting partner can now move out of the way.
      plan.since += dt;
      c.speed = 0;
      if (plan.friend) act(plan.friend, 'wait', 0.4);
    } else if (exit > 0) tubePhase(plan, 'back', 0.45 + (plan.z + tunnelGate) / 0.76, -tunnelGate);
    else tubePhase(plan, 'out', 0.32 + (tunnelGate - plan.z) / 1.1, tunnelGate);
    return;
  }
  if (kind === 'roll' && plan.z < -0.37 && z >= -0.37 && available(rig.spot)) {
    rig.velocity = plan.side * 4.45;
  }
  c.speed = abs(z - plan.z) / dt;
  plan.z = z;
  const inTube = sm(-0.99, -0.7, z) * sm(1.03, 0.77, z);
  c.p.copy(tubePosition(plan, z, -plan.sign * rig.turn * tunnelRadius * inTube));
  c.p.y = 0.019 * inTube;
  c.turn = c.yawRate = 0;
  if (u < 1) return;
  const pace = plan.speed;
  if (state === 'look') {
    if (kind === 'rest' || kind === 'tease' || kind === 'duo') tubePhase(plan, 'enter', 1.09 * pace, -0.398);
    else if (kind === 'ambush' || kind === 'meet')
      tubePhase(plan, 'enter', 1.66 * pace, (kind === 'ambush' ? 0.51 : 0.305) + (1 - c.size) * 0.29);
    else tubePhase(plan, 'dash', (kind === 'roll' ? 1.19 : 1.47) * pace, tunnelGate);
  } else if (state === 'enter') {
    if (z < 0) tubePhase(plan, 'hide', plan.linger);
    else tubePhase(plan, 'peek', 0.84);
  } else if (state === 'hide') {
    tubePhase(plan, 'dash', 1.17 * pace, tunnelGate);
  } else if (state === 'peek') {
    const back = (kind === 'meet' && partnered) || tubeBlocked(plan, 1);
    tubePhase(plan, back ? 'back' : 'out', back ? 2.01 : 0.68, back ? -tunnelGate : tunnelGate);
  } else {
    const resume = plan.resume;
    releaseTube(c);
    if (!resume && dash && !inReplay(c) && !plan.leaving) {
      const run = ahead(c.p, c.dir, rn(0.54, 0.89));
      if (straightWalk(c.p, run) && clear(run, 0.36, c)) return go(c, run, 'sprint');
    }
    act(c, 'wait', inReplay(c) ? 20 : 1.32);
    if (resume) resume();
  }
}
function tubeCaption(c) {
  const plan = c.tube;
  if (!plan && !c.reserved?.tunnel && !c.place?.tunnel) return 'トンネルから出る';
  if (!plan) return c.place?.tunnel ? 'トンネルの上で見張る' : 'トンネルに飛び乗る';
  if (c.mode === 'tunnelWalk') return 'トンネルに向かう';
  if (plan.state === 'back') return '後ずさりで戻る';
  if (plan.state === 'peek') return plan.kind === 'meet' ? '出口で鉢合わせ' : '出口で猫パンチ';
  if (plan.state === 'hide') return plan.kind === 'tease' ? 'しっぽにちょっかい' :
    plan.rider?.place === plan.rig.spot ? '上と中でひと休み' : '中でひと休み';
  if (c === plan.friend) return '待ち伏せ';
  if (plan.state === 'look') return '入口をのぞく';
  if (plan.state === 'out') return '出口から飛び出す';
  return plan.kind === 'roll' ? '勢いで転がす' : 'トンネルをくぐる';
}


function tubePose(c) {
  if (c.place?.tunnel && c.mode === 'perch') {
    const age = t - c.since;
    return { top: true, lean: restPulse(age, 0.64, 1.42, 2.2, 2.85) + restPulse(age, 3.1, 3.6, 3.95, 4.5) };
  }
  if (c.mode !== 'tunnel') return null;
  const { actor, kind, state, z, since, duration, side, rig } = c.tube;
  const age = t - since, guest = c !== actor;
  const paired = c.tube.friend?.mode === 'tunnel';
  const hit = !paired ? null : state === 'peek' && kind === 'ambush' ? age - 0.37 :
    state === 'hide' && kind === 'tease' ? age - 0.78 : null;
  const meet = paired && kind === 'meet' && state === 'peek' ? restPulse(age, 0, 0.15, 0.23, 0.76) : 0;
  if (guest) return { guest, side, hit, meet, low: sm(0, 0.4, t - c.since) };
  const start = state === 'look' ? sm(0, 0.39, age) : 1;
  const low = start * (state === 'back' ? sm(-1.03, -0.72, z) : sm(1.03, 0.61, z));
  const tail = start * (state === 'back' ? sm(-1.03, -0.82, z) : sm(1.03, 0.92, z));
  const hide = state === 'hide' ? restPulse(age, 0, 0.38, duration - 0.34, duration) : 0;
  const sniff = state === 'look' ? start * sm(duration, duration - 0.22, age) : 0;
  const reach = state === 'peek' ? restPulse(age, 0, 0.18, 0.29, 0.52) : 0;
  const jerk = hit === null ? 0 : restPulse(hit, 0, 0.079, 0.14, 0.38);
  return { low, tail, hide, sniff, reach, jerk, meet, side, tilt: rig.turn * low };
}
function tubeHead(c, f, hp, q) {
  if (f.top) {
    hp.y -= 0.082 * f.lean;
    hp.z += 0.047 * f.lean;
    q.slerp(rot(0.82, 0.34 * sin(t * 4)), f.lean);
  } else if (f.guest) {
    hp.y -= 0.041 * f.low;
    hp.z -= 0.052 * f.meet;
    q.slerp(rot(c.tube.kind === 'tease' ? 0.48 : 0.1, 0, f.meet * -0.33), f.low);
  } else {
    const dip = f.sniff * sin(t * 13);
    const height = 0.248 - 0.102 * f.hide + 0.012 * dip + 0.013 * f.jerk;
    hp.y = mix(hp.y, min(height, 0.27 / c.size), f.low);
    hp.z += 0.027 * f.sniff + 0.009 * dip + 0.048 * f.reach - 0.061 * (f.meet + f.jerk);
    q.slerp(rot(0.071 + 0.21 * f.sniff - 0.17 * f.jerk,
      f.side * (0.14 * f.sniff + 0.24 * f.reach - 0.38 * f.jerk), f.tilt * 0.4 + 0.27 * f.meet), f.low);
  }
}
function tubeBat(c, f, s, root, mid, ankle, toe, pawQ) {
  if (!f.guest || f.hit === null) return;
  const plan = c.tube, tail = plan.kind === 'tease';
  if (s !== (tail ? plan.side : -plan.side)) return;
  const lift = restPulse(f.hit, -0.27, -0.086, 0.079, 0.3);
  if (!lift) return;
  const reach = restPulse(f.hit, -0.068, 0, 0.028, 0.139);
  const a = plan.actor;
  const point = localFoot(c, tubePosition(plan, plan.z + (tail ? -0.46 : 0.29) * a.size, plan.side * 0.052));
  point.y = (tail ? 0.134 : 0.253) * a.size / c.size;
  point.sub(root).clampLength(0.08, 0.235).add(root);
  toe.lerp(V(s * 0.102, 0.195, 0.16).lerp(point, reach), lift);
  strikeArm(root, mid, ankle, toe, pawQ, s, { kind: 'bat', lift, reach, curl: 1 - reach }, lift);
}
