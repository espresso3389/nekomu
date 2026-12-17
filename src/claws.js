// Each patch has its own surface frame: +Z is out of the material and
// -Y follows a stroke. The paws and the marks use the same coordinates.
function clawSite(kind, title, parent, x, y, z, angle, spot) {
  const surface = group(parent, x, y, z);
  surface.rotation.y = angle;
  if (kind === 'floor') surface.rotation.x = -PI / 2;
  return {
    kind, title, surface, spot,
    center: surface.getWorldPosition(V()),
    fabric: kind === 'sofa' || kind === 'cushion',
    torn: false, mendAt: null,
  };
}
const clawSites = [
  clawSite('post', '猫タワーの柱', scratchingPost, -0.054, -0.265, 0, -PI / 2),
  clawSite('floor', '床', room, 0.67, 0.001, 0.42, 0),
  clawSite('wall', '壁', rightWall, -0.04, -1.10, wallClawZ, -PI / 2),
  clawSite('sofa', 'ソファ', sofaArm, -0.085, -0.064, 0.19, -PI / 2),
  ...sofaPillows.map((p, i) =>
    clawSite('cushion', 'クッション', p, i ? -0.074 : 0.074, -0.022, 0.0945, 0, spots[i])),
];

function clawDestination(c, site) {
  const floor = site.kind === 'floor';
  const normal = site.kind === 'post' ? tower.rotation.y : site.kind === 'sofa' ? sofaGroup.rotation.y : 0;
  const q = ahead(site.center, floor ? PI : PI / 2 + normal, -(floor ? 0.235 : 0.316) * c.size);
  q.y = 0;
  // Keep the toes clear of the tower's raised wooden base before rearing up.
  if (site.kind === 'post') {
    const local = tower.worldToLocal(q);
    local.x = -0.305 - 0.178 * c.size;
    tower.localToWorld(local);
  }
  // The smallest cats stand just outside the corner of the armrest.
  if (site.kind === 'sofa') {
    const local = sofaGroup.worldToLocal(q);
    local.x = min(local.x, -1.373);
    sofaGroup.localToWorld(local);
  }
  return q;
}

function turnToClaw(c) {
  act(c, 'clawTurn');
}
function usesClawSite(c, site) {
  return c.clawSite === site && (c.mode === 'clawWalk' || c.mode === 'clawTurn' ||
    c.mode === 'claw' || c.onPerch === turnToClaw);
}
function seekClaws(c, kind) {
  const choices = clawSites.filter((s) => {
    if (s.kind !== kind || (s.mendAt !== null && t >= s.mendAt)) return false;
    if (s.spot) return c.place ? c.place === s.spot : available(s.spot);
    if (cameraFurniture && s.kind !== 'wall' && !valid(clawDestination(c, s))) return false;
    return !cats.some((o) => o !== c && usesClawSite(o, s)) && clear(clawDestination(c, s), 0.33, c);
  });
  const site = choices.find((s) => !s.torn) || choices[0];
  if (!site) return false;
  c.clawSite = site;
  if (site.spot) {
    if (c.place === site.spot) turnToClaw(c);
    else return jumpUp(c, site.spot, turnToClaw);
  } else go(c, clawDestination(c, site), 'clawWalk');
  return true;
}

function considerClaws(c) {
  if (!autonomousAllowed(c) || c.exit || c.partner || c.thunder || c.needs.sleep > 0.7 ||
      c.needs.hunger > 0.8 || t < (c.nextClaw || 0)) return false;
  const livelyCat = c.habit === lively;
  if (rand() >= (livelyCat ? 0.28 : c.habit.linger ? 0.06 : 0.14)) return false;
  if (roomFinish === 'tatami' && rand() < (livelyCat ? 0.57 : 0.34)) {
    const roll = rand();
    const trick = roll < 0.34 ? 'punch' : roll < 0.58 ? 'climb' : roll < 0.82 ? 'jump' : 'face';
    if (seekShoji(c, trick)) return true;
  }
  const kind = rand() < (livelyCat ? 0.55 : 0.32)
    ? rand() < 0.5 ? 'sofa' : 'cushion'
    : rand() < 0.5 ? 'post' : rand() < 0.5 ? 'wall' : 'floor';
  return seekClaws(c, kind);
}

const rakeStart = 0.86, rakeBeat = 0.235, ripBeat = 8;
// The seam parts when the loaded paw reaches the middle of the cloth.
const tearAt = rakeStart + (ripBeat + 0.5) * rakeBeat;
const rakeCount = (c) => c.clawRip ? ripBeat + 1 : 12;
function faceClaws(c) {
  const site = c.clawSite;
  c.heading = site.pass ? (site.pass.direction > 0 ? 0 : PI) : yaw(c.p, site.center);
  if (abs(ang(c.heading - c.dir)) > 0.035 || c.speed > 0.05 || c.curl > 0.06) return;
  c.speed = 0;
  c.dir = c.heading;
  c.clawFirst = choosePaw(c, 0);
  if (site.kind === 'shoji') return startShoji(c);
  c.clawBeat = -1;
  c.clawRip = site.fabric && !site.torn &&
    (site.mendAt !== null || rand() < (c.habit === lively ? 0.85 : c.habit.linger ? 0.28 : 0.55));
  c.nextClaw = t + rn(45, 85);
  act(c, 'claw', rakeStart + rakeBeat * rakeCount(c) + (c.clawRip ? 2.1 : 1.45));
}

function clawTick(c, age) {
  const site = c.clawSite;
  if (site.kind === 'shoji') return shojiTick(c, age);
  const beat = Math.floor((age - rakeStart) / rakeBeat);
  const pulling = c.clawRip && beat === ripBeat && age < tearAt;
  if (!pulling && beat >= 0 && beat < rakeCount(c) && beat !== c.clawBeat) {
    c.clawBeat = beat;
    const rip = c.clawRip && beat === ripBeat;
    if (soundOn && !paused && !review && audioCtx?.state === 'running') {
      const level = voiceGainFor(c) * (rip ? 0.46 : 0.2);
      addBreath(audioCtx, audioMaster, audioCtx.currentTime, rip ? 0.29 : 0.18, level,
        (site.fabric ? 1450 : 2600) + 135 * (beat % 3));
    }
    if (site.kind !== 'post') scoreSurface(site, c.clawFirst * (beat % 2 ? -1 : 1), rip);
  }
  if (age >= c.timer) {
    if (c.place) act(c, 'perch', 1.4);
    else if (site.kind === 'post') go(c, platforms[2].base);
    else if (site.kind === 'wall') go(c, V(1.79, 0, 1.16));
    else act(c, 'wait', 1.2);
  }
}

function clawFrame(c, age) {
  if (c.mode !== 'claw') return null;
  const site = c.clawSite;
  if (site.kind === 'shoji') return shojiFrame(c, age);
  const floor = site.kind === 'floor', upright = !floor && !site.spot;
  const rakeEnd = rakeStart + rakeBeat * rakeCount(c);
  const beat = cl((age - rakeStart) / rakeBeat, 0, rakeCount(c));
  const weight = restPulse(age, 0.08, 0.76, rakeEnd + 0.02, rakeEnd + 0.66);
  const rock = sin(PI * beat) * weight * c.clawFirst;
  // When the cloth gives way, pull both paws back and inspect the hole.
  const sinceRip = age - tearAt;
  const startle = c.clawRip ? restPulse(sinceRip, 0, 0.12, 0.22, 0.58) : 0;
  return { site, floor, upright, beat, weight, rock, startle };
}

function clawBody(c, frame, rear, chest) {
  if (frame.site.kind === 'shoji') return shojiBody(c, frame, rear, chest);
  const { floor, upright, weight, rock, startle } = frame;
  // Push from the planted hind feet. Bow over the boards, lean into
  // the pillow or rise up against a vertical surface.
  rear.y += (floor ? 0.022 : upright ? 0.027 : -0.014) * weight;
  const stretch = max(0, 1 - c.size);
  const lean = frame.site.kind === 'post' ? 0.04 + stretch * 0.12 : 0;
  rear.z += (upright ? 0.052 + lean * 0.5 : floor ? 0 : 0.021 + stretch * 0.11) * weight;
  chest.y += (floor ? -0.081 : upright ? 0.142 + stretch * 0.18 : -0.012) * weight + 0.01 * startle - 0.009 * abs(rock);
  chest.z += (floor ? 0.011 : upright ? 0.013 + lean : 0.025 + stretch * 0.18) * weight - 0.026 * startle;
  // Transfer weight from the planted hindquarters to each working shoulder.
  rear.x -= 0.004 * rock;
  chest.x += 0.012 * rock;
  chest.y -= 0.005 * weight * (1 - cos(TAU * frame.beat)) * 0.5;
}

function clawLeg(c, frame, s, root, mid, ankle, toe, pawQ) {
  if (frame.site.kind === 'shoji') return shojiPaw(c, frame, s, root, mid, ankle, toe, pawQ);
  const { site, floor, beat, weight, startle } = frame;
  const first = c.clawFirst === s;
  const cycle = max(0, beat - (first ? 0 : 1)) % 2;
  const slide = sm(0, 1, cycle) - sm(1, 2, cycle);
  const lift = hump(cycle - 1);
  const reach = weight * sm(0.09, first ? 0.57 : 0.76, t - c.since);
  const post = site.kind === 'post';
  const x = -s * (post ? 0.035 : 0.041);
  // Wrap the pads around the round post. On the return stroke flex
  // the wrist away from the surface so only the downstroke catches.
  const contact = site.surface.localToWorld(V(x, 0.055 - 0.11 * slide, (post ? 0.006 : 0.017) + 0.038 * lift));
  const pad = localFoot(c, contact);
  pad.z -= 0.064 * startle;
  pad.y = (contact.y - c.p.y) / c.size;
  root.z += 0.024 * reach * (1 - slide);
  root.y += 0.016 * reach * (1 - slide);
  // Interpolate the wrist offset relative to the moving toes, so the
  // carpus and paw stay connected throughout lift and withdrawal.
  ankle.sub(toe);
  toe.lerp(pad, reach);
  toe.y += 0.062 * hump(reach);
  ankle.lerp(V(0, floor ? 0.027 : -0.014, floor ? -0.027 : -0.036), reach).add(toe);
  // Keep the elbow below the shoulder even as the wrist passes above it.
  const elbow = joint(root, ankle, 0.102, 0.091, -1, s, 1.5 * sm(-0.12, 0, ankle.y - root.y));
  mid.lerp(elbow, sm(0, 0.24, reach));
  const padQ = c.root.quaternion.clone().invert().multiply(site.surface.getWorldQuaternion(new T.Quaternion()));
  padQ.multiply(rot(-PI / 2, PI)).multiply(rot(0.44 * lift, post ? -s * 0.55 : 0));
  pawQ.slerp(padQ, reach);
}

// Split fibres catch the light along one edge of each tapered groove.
const grooveMap = texture(192, (ctx) => {
  for (let i = -1; i <= 1; i++) {
    const x = 96 + 44 * i, top = 4 + 9 * abs(i), end = 182 - i * 6;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.quadraticCurveTo(x - 12, 57, x - 4, 119);
    ctx.lineTo(x + 6, end);
    ctx.lineTo(x + 5, 107);
    ctx.quadraticCurveTo(x + 7, 47, x, top);
    ctx.strokeStyle = '#ffe4ae';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = '#4a281d';
    ctx.fill();
  }
});

function tornFabric(parent) {
  const tear = group(parent);
  const hole = new T.Shape();
  hole.moveTo(0, 0.059);
  for (const s of [-1, 1]) {
    for (let i = 1; i <= 14; i++) {
      const u = i / 14;
      hole.lineTo(s * (i % 2 ? 0.019 : 0.03) * sin(u * PI), s * (u - 0.5) * 0.118);
    }
  }
  mesh(tear, new T.ShapeGeometry(hole), 0x40271e, 0, 0, 0.003, false);
  for (let i = 0; i < 11; i++) {
    const r = 0.012 + 0.007 * cos(2.7 * i);
    oval(tear, stuffing, sin(i * 4) * 0.016, (i - 5) * 0.005 - 0.008, 0.018 + 0.013 * cos(i * 5),
      r, r * 0.87, r * 1.17);
  }
  for (const s of [-1, 1]) {
    line(tear, stuffing, [V(0, 0.039, 0.005), V(s * 0.028, 0.018, 0.02),
      V(s * 0.035, -0.016, 0.015), V(s * 0.018, -0.057, 0.008)], 0.0012);
  }
  return tear;
}

function tintGrooves(track) {
  const tint = { wood: 0xffffff, carpet: 0xb6dbf3, tatami: 0xe2efac, garden: 0xabce69 };
  track.material.color.setHex(tint[roomFinish]);
}
function scoreSurface(site, paw, rip) {
  site.damage ||= group(site.surface);
  site.damage.visible = true;
  site.tracks ||= new Map();
  if (!site.tracks.has(paw)) {
    const grooves = mesh(site.damage, new T.PlaneGeometry(0.053, 0.11),
      mat(0xffffff, { map: grooveMap, transparent: true, depthWrite: false }),
      -paw * 0.041, 0, 0.0015, false);
    grooves.rotation.z = paw * 0.045;
    if (site.kind === 'floor') tintGrooves(grooves);
    grooves.visible = false;
    site.tracks.set(paw, grooves);
  }
  const grooves = site.tracks.get(paw);
  if (!grooves.visible) {
    grooves.visible = true;
    grooves.userData.since = t;
    grooves.material.opacity = 0.52;
  } else grooves.material.opacity = min(1, grooves.material.opacity + 0.13);
  if (rip) {
    site.torn = true;
    site.rippedAt = t;
    site.tear ||= tornFabric(site.damage);
    site.tear.visible = true;
    site.tear.position.x = grooves.position.x;
    puffStuffing(site.surface.localToWorld(V(grooves.position.x, 0, 0.035)), site.spot?.top.y);
  }
  // Repeated visits shouldn't postpone the magic indefinitely.
  site.mendAt ??= t + rn(120, 210);
}

function mendClaws() {
  for (const site of clawSites) {
    if (site.mendAt === null) continue;
    const age = t - site.mendAt;
    if (age < 0) {
      for (const track of site.tracks.values()) {
        if (!track.visible || track.userData.since === null) continue;
        track.scale.y = sm(0, rakeBeat, t - track.userData.since);
        track.position.y = 0.055 * (1 - track.scale.y);
        if (track.scale.y === 1) track.userData.since = null;
      }
      if (site.torn) site.tear.scale.setScalar(sm(0, 0.23, t - site.rippedAt));
      continue;
    }
    // An old scratch may be due for repair while the next cat is approaching.
    if (cats.some((c) => usesClawSite(c, site))) {
      site.mendAt = t;
      continue;
    }
    if (age >= 2.5) {
      site.damage.visible = false;
      for (const part of site.damage.children) part.visible = false;
      if (site.magic) site.magic.visible = false;
      site.damage.scale.setScalar(1);
      site.mendAt = null;
      site.torn = false;
      continue;
    }
    site.magic ||= magicGlints(site.surface, 14);
    site.magic.visible = true;
    const close = sm(0.36, 1.95, age);
    site.damage.scale.set(1 - close, 1 - close * close, 1 - close);
    site.magic.children.forEach((spark, i) => {
      const u = cl((age - (i % 5) * 0.12) / 2);
      const a = i * 2.4 + 6 * u, r = 0.12 - 0.097 * close;
      spark.position.set(r * cos(a), r * sin(a) + 0.1 * u - 0.05, 0.035 + 0.024 * sin(2 * a));
      spark.scale.setScalar((0.082 + 0.036 * cos(a * 3)) * hump(u));
      spark.material.rotation = a;
    });
  }
}
