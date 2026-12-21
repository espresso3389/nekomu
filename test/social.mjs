// The cats cross at right angles. One can still be steering towards its
// meeting spot when the other starts the bout.
export function checkSparContact() {
  seed = 17;
  cats.length = 2;
  count(2, false);
  const [a, b] = cats;
  const dt = 1 / 60;
  // Transform the face surface into the striking paw's bind pose and
  // sample the same field that defines the paw pads in the body mesh.
  const face = faceSurface.geometry.attributes.position;
  function pawGap(c, side) {
    const o = c.partner, p = V();
    const paw = M().multiplyMatrices(c.root.matrixWorld, c.m[side > 0 ? 13 : 9]);
    const toPaw = paw.invert().multiply(o.root.matrixWorld).multiply(o.m[39]);
    let gap = Infinity;
    for (let i = 0; i < face.count; i++) {
      p.fromBufferAttribute(face, i).applyMatrix4(toPaw);
      if (abs(p.x - side * 0.044) < 0.04 && abs(p.y - 0.016) < 0.03 && abs(p.z - 0.137) < 0.04)
        gap = min(gap, field(p.x, p.y, p.z));
    }
    return gap;
  }
  // Measure the side silhouette of the posed torso. The neck dips behind the
  // ears, then rises to the crown, well below the broad arch of the back.
  function checkDisplay(c) {
    const p = V(), pos = c.model.geometry.attributes.position;
    const crown = V(0, 0.056, -0.011).applyMatrix4(c.m[39]).y;
    const profile = Array(5).fill(0);
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0.21) continue;
      c.model.applyBoneTransform(i, p.fromBufferAttribute(pos, i));
      const band = p.z < -0.1 ? 0 : p.z < -0.02 ? 1 : p.z < 0.05 ? 2 :
        p.z < 0.095 ? 3 : p.z < 0.12 ? 4 : -1;
      if (band >= 0) profile[band] = max(profile[band], p.y);
    }
    const [rump, back, withers, shoulder, neck] = profile;
    if (!(back > crown + 0.035 && back - min(rump, withers) < 0.03 && withers > shoulder &&
          shoulder > neck && neck > crown - 0.06 && neck < crown - 0.005))
      throw Error('sparring back and neck profile ' + profile + ', crown ' + crown);
    const chin = V(0, -0.042, 0.065).applyMatrix4(c.m[50]);
    if (c.furUniforms.bristle.value < 0.9 || chin.y > c.head.y - 0.05)
      throw Error('missing raised hairs or open jaw');
    const toHead = c.m[39].clone().invert();
    for (const [i, ear] of ears.entries()) {
      const s = i ? 1 : -1;
      const tip = V(s * 0.019, 0.06, 0).applyMatrix4(ear.matrix).applyMatrix4(c.m[40 + i]).applyMatrix4(toHead);
      if (!(tip.y > 0.056 && s * tip.x > 0.065)) throw Error('ear tip should point up and out');
    }
    const mouthToHead = toHead.multiply(c.m[51]);
    // At full extension the top edge of the gum must meet the white pads.
    if (c.lead) {
      for (let i = 0; i <= palate.parameters.widthSegments; i++) {
        p.fromBufferAttribute(palate.attributes.position, i).applyMatrix4(mouthToHead);
        const y = upperLipY(abs(p.x));
        if (hypot(p.y - y, p.z - muzzleDepth(abs(p.x), y)) > 0.0004)
          throw Error('upper lip detached from muzzle');
      }
    }
    for (const tooth of hissMouth.children) {
      if (tooth.geometry.type !== 'CylinderGeometry') continue;
      const tip = V(0, -tooth.geometry.parameters.height / 2, 0).applyMatrix4(tooth.matrix).applyMatrix4(mouthToHead);
      if (!(tip.y < -0.035 && tip.z < muzzleDepth(abs(tip.x), -0.032) - 0.002))
        throw Error('canine should hang behind the upper lip');
    }
  }
  // Compare the same pair and start times in two moods. Choosing the whole
  // exchange once should not advance the room's random number stream.
  const initialTime = t, initialSeed = seed;
  const counters = new Set(), warnings = new Set(), hands = new Set(), stances = new Set();
  function sample(play) {
    const [first, second] = cats.map(c => ({ ...c, sparPaw: -1, needs: { play, sleep: 1 - play } }));
    let punches = 0, kicks = 0, hits = 0;
    const replies = new Set();
    const lengths = new Set(), bursts = new Set(), styles = new Set(), tactics = new Set();
    for (let i = 0; i < 48; i++) {
      t = initialTime + i * 0.821;
      const { beats, warnings: [one, two], bout, rise, style, next } = planSpar(first, second);
      styles.add(style);
      tactics.add(next);
      if (!one.silent && !two.silent) throw Error('mirrored threat');
      if (!beats[0].tease || !beats[0].lead) throw Error('missing opening tap');
      if (style === 'flurry' && beats.slice(1).some(b => b.lead !== beats[1].lead))
        throw Error('flurry turned into alternating swats');
      if (style === 'feint' && !(beats[1].feint && beats[1].dodge)) throw Error('feint scored');
      for (const beat of beats) {
        replies.add(beat.stumble ? 'stumble' : beat.dodge || (beat.late ? 'late' : 'hit'));
        if (!beat.dodge) hits++;
      }
      if (beats.slice(1).every(beat => beat.dodge)) throw Error('no contact at all');
      if (beats.at(-1).stumble && (!bout.pounce || beats.at(-1).lead === bout.counter))
        throw Error('wrong cat pounced after loss of balance');
      stances.add(!!rise);
      warnings.add(one.silent);
      hands.add(beats.at(-1).hand);
      for (let j = 2; j < beats.length; j++) {
        const gap = beats[j].at - beats[j - 1].at;
        if (gap < 0.21 || gap > 0.8 || (style !== 'boxing' && gap < 0.38 && beats[j].lead !== beats[j-1].lead))
          throw Error('mistimed stroke');
      }
      if (style === 'boxing' && (!rise || rise.solo || !rise.lag ||
          beats.length < 4 || !beats.slice(2).some(b => b.lead !== beats[1].lead)))
        throw Error('missing two-sided standing exchange');
      if (rise && (style !== 'boxing' && !rise.solo || rise.at !== beats[1].at || rise.lead !== beats[1].lead))
        throw Error('wrong cat reared up');
      counters.add(bout.counter);
      lengths.add(beats.length);
      bursts.add(bout.kicks.length);
      punches += beats.length;
      kicks += bout.kicks.length;
    }
    if (styles.size !== 6 || tactics.size !== 4 || lengths.size < 2 || bursts.size < 2 ||
        !['duck', 'lean', 'hit', 'late'].every(k => replies.has(k)) || hits < 0.55 * punches)
      throw Error('missing spar reactions or too few ordinary contacts');
    return { punches, kicks };
  }
  const sleepy = sample(0), playful = sample(1);
  t = initialTime;
  if (seed !== initialSeed || playful.punches <= sleepy.punches || playful.kicks <= sleepy.kicks ||
      counters.size !== 2 || warnings.size !== 2 || hands.size !== 2 || stances.size !== 2)
    throw Error('missing sparring variation or shared random state changed');

  // Vary the approach distance at the crossing, then meet head-on with unequal builds.
  for (const [x, z, sizeA, sizeB, boxing] of [
    [-0.4, -0.45, 1, 1.05],
    [-0.4, -0.25, 1, 1.05],
    [0, -0.7, 0.84, 1.075],
    [0, -0.7, 1.075, 0.84],
    [0, -0.7, 0.84, 1.075, true],
    [0, -0.7, 1.075, 0.84, true],
  ]) {
    a.p.set(x, 0, 0.35);
    b.p.set(0, 0, z);
    for (const c of cats) {
      disconnect(c);
      resetSlip(c);
      c.ground = null;
      c.speed = c.actual = 0.45;
      c.size = c === a ? sizeA : sizeB;
      c.root.scale.setScalar(c.size);
      c.dir = c.heading = c.lastDir = c.root.rotation.y = c === b ? 0 : x === 0 ? PI : PI / 2;
      go(c, ahead(c.p, c.dir, 1));
    }
    if (boxing) a.strokes = b.strokes = ['probe', 'flurry', 'scoop', 'overhead', 'feint'];
    if (!pair(a, 'spar', true)) throw Error('could not start sparring');
    const paws = [[], []], displays = [];
    let plan, hits = 0;
    for (let frame = 0; frame < 600 && a.partner; frame++) {
      update(dt);
      for (const c of cats) {
        pose(c, dt);
        c.root.updateMatrixWorld();
      }
      for (const c of cats) {
        const angle = c.partner && abs(ang(c.dir - yaw(c.p, c.partner.p)));
        if (c.mode === 'meet' && angle > PI / 2) throw Error('circled meeting spot');
        if (c.mode !== 'spar' || c.wrestle) continue;
        const age = t - c.since;
        plan ??= c.sparPlan;
        plan.next = null; // Isolate the standing strokes for contact measurements.
        plan.breakAway = null;
        if (!plan || c.sparPlan !== plan) throw Error('sparring clocks diverged');
        const action = interaction(c, age, dt);
        const peak = action.warning.start + 0.43;
        if (!action.warning.silent && age >= peak && age - dt < peak) {
          checkDisplay(c);
          displays.push({ age, hip: V(0, 0.19, -0.12).applyMatrix4(c.m[0]) });
        }
        const samples = paws[c.id];
        samples.push([-1, 1].map(s => V(s * 0.044, 0.016, 0.137).applyMatrix4(c.m[s > 0 ? 13 : 9])));
        const beat = plan.beats[hits];
        if (!beat || age < beat.at || beat.lead !== c.lead) continue;
        if (age - dt > beat.at || (beat.feint ? action.reach > 0.2 : action.reach < 0.999) ||
            action.paw !== c.sparPaw * beat.hand || action.kind !== beat.kind)
          throw Error('missed scheduled stroke');
        if (angle > 0.06) throw Error('sparring cat turned away');
        const gap = pawGap(c, action.paw);
        if (beat.dodge ? !(gap > 0.012) : !(gap < 0.004 && gap > -0.012))
          throw Error(c.name + ' ' + action.kind + ' ' + (beat.dodge || 'hit') + ' paw gap ' + gap);
        const bone = action.paw > 0 ? 13 : 9;
        const palm = V(0, -1, 0).transformDirection(c.m[bone]);
        const alignment = beat.kind === 'bat' ? -action.paw * palm.x : -palm.y;
        if (alignment < 0.55) throw Error('pad facing away from ' + beat.kind);
        const wrist = V(action.paw * 0.044, 0.057, 0.119).applyMatrix4(c.m[bone - 1]);
        const hand = V(action.paw * 0.044, 0.019, 0.127).applyMatrix4(c.m[bone]).sub(wrist);
        if (abs(hand.length() - 0.039) > 0.001 || hand.angleTo(V(0, 0, 1).transformDirection(c.m[bone])) > 0.06)
          throw Error('toes bent away from the wrist');
        if (interaction(c, beat.at - dt).reach >= 0.999) throw Error('held the paw against the face');
        const k = action.paw > 0 ? 1 : 0;
        // The scheduled impact can fall between frames. Sample two full
        // frames before impact, interpolating between the two earlier poses.
        const before = samples.at(-3)[k].clone().lerp(samples.at(-4)[k], (age - beat.at) / dt);
        const d = samples.at(-1)[k].clone().sub(before);
        if (action.kind === 'bat' && !beat.feint && -action.paw * d.x < max(0.08, 1.5 * abs(d.z)))
          throw Error('swat did not come in from the side');
        if (action.kind === 'poke' && d.y > (beat.tease ? -0.007 : -0.018)) throw Error('no downward stroke');
        if (action.kind === 'scoop' && d.y < 0.04) throw Error('no upward stroke');
        if (interaction(c, beat.at + (beat.tease || beat.kind === 'slam' ? 0.19 : 0.11)).reach > 0.02) throw Error('slow withdrawal');
        hits++;
      }
    }
    if (hits !== plan.beats.length || a.sparPlan || b.sparPlan) throw Error('incomplete exchange: ' + hits);
    if (displays.length !== plan.warnings.filter(w => !w.silent).length || displays.length > 1)
      throw Error('mirrored warning poses ' + JSON.stringify(displays));
  }
}

export function checkWrestle() {
  seed = 28;
  const [a, third, b] = cats;
  cats = [a, b];
  homeOrder.splice(0, 3, 0, 2, 1);
  count(2, false);
  function check(ok, msg) {
    if (!ok) throw Error(msg + ' at ' + t.toFixed(2));
  }
  function step(n = 1) {
    while (n--) {
      update(1 / 60);
      for (const c of cats) {
        pose(c, 1 / 60);
        c.root.updateMatrixWorld();
      }
    }
  }
  function start(lead, side, left = 1, right = 1) {
    latest = -1e9;
    for (const c of cats) {
      disconnect(c);
      resetSlip(c);
      c.ground = c.place = c.flight = null;
      c.speed = c.actual = c.curl = c.recline = c.sit = c.stretch = 0;
      c.size = c === a ? left : right;
      c.root.scale.setScalar(c.size);
      c.model.geometry = modelHigh;
      c.p.set(c === a ? -0.59 : 0.59, 0, 0.13);
      c.dir = c.heading = c.root.rotation.y = c.lastDir = c === a ? PI / 2 : -PI / 2;
      c.socialCooldown = t + 30;
      act(c, 'wait', 6);
    }
    select(lead);
    doAction('spar');
    lead.sparPaw = lead.partner.sparPaw = side;
    // Measure the alternating kick variant in each build and stance.
    for (let i = 0; i < 500 && !lead.sparPlan; i++) step();
    lead.sparPlan.next = 'hold';
    lead.sparPlan.breakAway = null;
    lead.sparPlan.bout.upright = false;
    a.holds = b.holds = ['pin', 'reverse', 'tumble', 'clinch'];
    for (let i = 0; i < 500 && !lead.wrestle; i++) step();
    check(a.wrestle && a.wrestle === b.wrestle && t - a.since >= a.sparPlan.duration, 'exchange cut short or no shared clock');
  }
  const { position, skinIndex } = nearBody.attributes, p = V();
  function contact(c, front, s) {
    const other = c.partner, toe = joints[front ? 0 : 1][3];
    const pad = V(s * toe.x, 0.016, toe.z + 0.006).applyMatrix4(c.m[(front ? 9 : 17) + (s > 0 ? 4 : 0)]);
    other.root.worldToLocal(c.root.localToWorld(pad));
    let gap = Infinity;
    for (let i = 0; i < position.count; i++) {
      const bone = skinIndex.getX(i);
      if (bone > 5 || bone < (front ? 4 : 2)) continue;
      other.model.applyBoneTransform(i, p.fromBufferAttribute(position, i));
      gap = min(gap, pad.distanceTo(p) * other.size);
    }
    return gap;
  }
  function checkLimbs(c, frame) {
    const head = c.partner.root.localToWorld(c.partner.head.clone());
    const feet = [];
    for (let leg = 0; leg < 4; leg++) {
      const side = leg % 2 ? 1 : -1;
      let from;
      for (const [j, ref] of joints[leg < 2 ? 0 : 1].entries()) {
        const p = V(side * ref.x, ref.y, ref.z).applyMatrix4(c.m[6 + leg * 4 + j]);
        c.root.localToWorld(p);
        if (from) {
          const nearest = new T.Line3(from, p).closestPointToPoint(head, true, V());
          check(nearest.distanceTo(head) > 0.04 * c.partner.size, 'leg through head ' + leg + ' frame ' + frame);
        }
        from = p;
      }
      feet.push(from);
    }
    return feet;
  }
  for (const [initiator, side, left, right, play, plump] of [
    [a, 1, 1, 1, 0, 1], [b, -1, 0.84, 1.075, 1, 0], [a, -1, 0.84, 1.075, 0, 1],
    [a, 1, 1, 1, 1, 0], [b, -1, 0.84, 1.075, 0, 0],
  ]) {
    for (const c of cats) {
      c.plump = plump;
      c.needs.play = play;
      c.needs.sleep = 1 - play;
    }
    start(initiator, side, left, right);
    const lead = a.lead ? a : b, other = lead.partner;
    const { kicks, duration } = lead.wrestle;
    check(!other.lead && lead.wrestle.counter === (initiator !== lead), 'wrong cat grappled first');
    const initial = lead.dir;
    let planted, checked = 0;
    for (let i = 0; i < Math.floor((duration - 0.02) * 60); i++) {
      check(a.p.x < b.p.x && a.partner === b && b.partner === a, 'swapped sides or separated early');
      check(a.root.localToWorld(a.head.clone()).distanceTo(b.root.localToWorld(b.head.clone())) > 0.1, 'heads crossed');
      const feet = checkLimbs(lead, i);
      checkLimbs(other, i);
      const u = lead.grip.u;
      if (i === 42) planted = feet;
      if (i > 42 && u <= 1.21)
        check([2, 3].every(j => feet[j].distanceTo(planted[j]) < 0.003), 'sliding rear support');
      if (i === 17) {
        check(!other.grip.roll && cats.every((c) => contact(c, true, side) < 0.024), 'missing shoulder hold');
      }
      if (i === 39) {
        check(side * ang(lead.dir - initial) > 0.35 && side * ang(other.dir - initial - PI) < -0.3, 'no pivot');
      }
      const nextKick = kicks[checked];
      if (nextKick && i === Math.round((nextKick[1] + nextKick[2]) / 2 * 60)) {
        const paw = checked++ % 2 ? -side : side;
        check(cats.every((c) => contact(c, true, side) < 0.024), 'lost shoulder hold');
        check(contact(other, false, paw) < 0.025 && contact(other, false, -paw) > 0.055, 'missed kick');
      }
      if (i % 6 === 0 || (i >= 42 && u <= 1.21)) for (const c of cats) {
        let lowest = Infinity;
        for (let j = 0; j < position.count; j++) {
          c.model.applyBoneTransform(j, p.fromBufferAttribute(position, j));
          check(p.y >= -0.002, 'sank below floor');
          if (skinIndex.getX(j) <= 2) lowest = min(lowest, p.y);
        }
        if (c === other && i >= 42 && u <= 1.21) check(lowest < 0.014, 'floating flank');
      }
      if (u > 1.75) check(range(a.p, b.p) > 0.65 && abs(ang(a.dir - yaw(a.p, b.p))) < 0.1, 'no face-off');
      const x = a.p.clone(), y = b.p.clone();
      step();
      check(max(range(x, a.p), range(y, b.p)) < 0.029, 'teleport');
    }
    check(checked === kicks.length, 'missed kick timing');
    step(9);
    check(cats.every((c) => !c.wrestle && !c.partner), 'did not release');
  }
  start(a, 1);
  step(52);
  select(b);
  doAction('call');
  step(20);
  check(cats.every((c) => !c.wrestle && !c.partner && !c.grip), 'stuck after recall');
  start(b, -1);
  step(61);
  count(1, false);
  step(20);
  check([a, b].every((c) => !c.wrestle && !c.partner && !c.grip), 'stuck during departure');

  // The original exchange must still end normally when the extension is unsafe.
  a.partner = b;
  b.partner = a;
  a.mode = b.mode = 'spar';
  a.manualSpar = true;
  a.lead = true;
  a.sparPaw = 1;
  a.p.set(-0.26, 0, 0);
  b.p.set(0.26, 0, 0);
  b.exit = null;
  for (const key of ['foodFight', 'place', 'flight', 'exit']) {
    b[key] = true;
    tryWrestle(a, b);
    check(!a.wrestle, 'unexpected bout with ' + key);
    b[key] = null;
  }
  third.p.set(0.4, 0, 0);
  third.root.visible = true;
  cats.push(third);
  tryWrestle(a, b);
  check(!a.wrestle, 'blocked escape');
  cats.pop();
  const areas = walkAreas;
  walkAreas = [{ left: -0.3, right: 0.3, back: -1, front: 1 }];
  tryWrestle(a, b);
  check(!a.wrestle, 'escape through furniture');
  walkAreas = areas;
  a.manualSpar = false;
  seed = 1;
  tryWrestle(a, b);
  check(!a.wrestle, 'every exchange escalates');
  seed = 2000;
  tryWrestle(a, b);
  check(a.wrestle, 'no spontaneous bout');
  third.p.copy(a.wrestle.first.away);
  cats.push(third);
  moveWrestlers(a, b);
  check(!a.partner && !b.partner && !a.wrestle && !b.wrestle, 'late obstruction did not interrupt bout');
}

export function checkPursuit() {
  seed = 77;
  latest = -1e9;
  cats.length = 2;
  count(2, false);
  const [a, b] = cats, dt = 1 / 60;
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  function start(play) {
    for (const c of cats) {
      disconnect(c);
      resetSlip(c);
      c.p.set(c === a ? -1.42 : -0.52, 0, 0.02);
      c.dir = c.heading = c.root.rotation.y = c.lastDir = PI / 2;
      c.ground = null;
      c.speed = c.actual = 0;
      act(c, 'wait', 6);
      c.needs.play = play;
      c.needs.sleep = 1 - play;
      c.socialCooldown = t + 30;
      pose(c, 1);
    }
    setAffinity(a, b, 0.8);
    check(pair(a, 'pursue', true), 'invitation failed');
  }
  let swap = false, turn = false, glance = false, short = false;
  for (let k = 0; k < 12; k++) {
    start(k % 2);
    const plan = a.pursuit;
    for (let i = 0; i < 510 && a.partner; i++) {
      const p = a.p.clone(), q = b.p.clone();
      t += dt;
      stepGroup(dt);
      for (const c of cats) pose(c, dt);
      check(max(range(a.p, p), range(b.p, q)) < 0.05 && valid(a.p) && valid(b.p), 'jumped or left floor');
      if (!a.partner) break;
      check(a.pursuit === plan && b.pursuit === plan && range(a.p, b.p) > 0.42, 'lost partner or collided');
      const runner = a.mode === 'flee' ? a : b;
      check(runner.mode === 'flee' && runner.partner.mode === 'pursue', 'roles diverged');
      if (runner === a) swap = true;
      if (plan.index && runner === b) turn = true;
      if (abs(pursuitGlance(runner)) > 0.75 && abs(runner.look) > 0.45) glance = true;
    }
    if (!plan.index) short = true;
    check(cats.every(c => !c.partner && !c.pursuit) && t - plan.start < 8.1, 'stuck in pursuit');
  }
  check(swap && turn && glance && short, 'no variation in the chase');
  start(1);
  select(b);
  doAction('call');
  check(cats.every(c => !c.partner && !c.pursuit), 'stale pursuit after recall');
  const saved = seed;
  setAffinity(a, b, -0.8);
  for (let i = 0; i < 40; i++) {
    t += 0.56;
    check(!planPursuit(a, b).legs.some(leg => leg.reverse), 'rivals traded places');
  }
  check(seed === saved, 'planning advanced room randomness');
  act(b, 'flee');
  check(pursuitPace(b) === 1.36 && !pursuitGlance(b), 'changed a solo escape');
}

export function checkEncounters() {
  const check = (ok, why) => { if (!ok) throw Error(why + ' at ' + t.toFixed(2)); };
  seed = 37;
  latest = -1e9;
  const [host, , visitor] = cats;
  cats = [host, visitor];
  homeOrder.splice(0, 3, 0, 2, 1);
  count(2, false);
  function reset(approach) {
    for (const c of cats) {
      disconnect(c);
      resetSlip(c);
      c.ground = c.place = c.flight = null;
      c.p.set(c === host ? 0 : 0.78, 0, c === host ? 0 : 0.12);
      c.dir = c.heading = c.lastDir = c.root.rotation.y = c === host ? 0 : -PI / 2;
      c.speed = c.actual = c.stretch = c.curl = c.sit = c.recline = c.rolling = c.rollOffset = 0;
      c.duel = c.bend = c.turn = c.bendYaw = c.yawRate = 0;
      c.needs.play = c === visitor ? 0.91 : 0.4;
      c.needs.curiosity = 0.8;
      c.needs.sleep = 0.08;
      c.quietUntil = 0;
      c.socialCooldown = t + 30;
      act(c, 'wait', 30);
      pose(c, 1);
    }
    setAffinity(visitor, host, -0.82);
    act(host, 'roll', 40);
    if (approach == null) {
      host.since = t - 2;
      pose(host, 1);
    } else {
      visitor.p.copy(ahead(host.p, approach, 0.52));
      visitor.dir = visitor.heading = visitor.root.rotation.y = yaw(visitor.p, host.p);
      pose(host, 1 / 60);
    }
    check(pair(visitor, 'tease', true), 'no approach');
  }
  function step(dt = 1 / 60) {
    t += dt;
    stepGroup(dt);
    for (const c of cats) {
      pose(c, dt);
      c.root.updateMatrixWorld();
    }
  }
  const results = new Set(), tactics = new Set();
  for (let k = 0; k < 18; k++) {
    // A longer grapple in one trial must not change the next visit.
    t = k * 30;
    seed = 37 + 317 * k;
    reset();
    const dt = 1 / [30, 60, 120][k % 3], since = host.since;
    let visit, ran = false, fought = false;
    for (let i = 0; i < 22 / dt && visitor.partner; i++) {
      step(dt);
      if (visitor.visitPlan) {
        visit = visitor.visitPlan;
        check(!host.p.length() && host.dir === 0 && host.since === since, 'moved a resting host');
      }
      if (visitor.pursuit) {
        ran = true;
        check(host.mode === 'pursue' && visitor.mode === 'flee', 'wrong cat ran away');
      }
      if (visitor.retaliating) check(ran && visit.outcome === 'fight', 'fight before pursuit');
      if (visitor.wrestle) fought = true;
    }
    check(visit && cats.every(c => !c.partner && !c.retaliating && !c.visitPlan && !c.pursuit && !c.wrestle),
      'incomplete visit');
    tactics.add(visit.style);
    if (visit.style === 'burst') {
      check([1, 3, 5].includes(visit.taps.length), 'unexpected flurry length');
      for (let i = 1; i < visit.taps.length; i += 2) {
        check(visit.taps[i].at - visit.taps[i - 1].at > 0.45, 'missing pause before double tap');
        check(visit.taps[i + 1].at - visit.taps[i].at < 0.28, 'long pause inside double tap');
      }
    }
    if (visit.style === 'tiptoe') {
      check(visit.taps.length === 1 && visitor.mode === 'flee', 'cautious visitor lingered');
      check(range(visit.exit, visitor.goal) < 0.001, 'lost the prepared escape route');
    }
    if (visit.outcome !== 'leave') check(visit.taps.length > 1, 'angry after first tap');
    if (visit.outcome === 'leave') check(host.since === since && !ran, 'ordinary visit woke the host');
    if (visit.outcome === 'chase') check(ran && !fought, 'failed to stop after pursuit');
    results.add(fought ? 'grapple' : visit.outcome);
  }
  check(['leave', 'flee', 'chase', 'grapple'].every(s => results.has(s)), 'missing outcomes ' + [...results]);
  check(tactics.size === 3, 'missing visit styles ' + [...tactics]);
  reset();
  // Sample only at planning time. Replaying or scrubbing a visit must
  // never choose a new stroke or consume the room's random stream.
  const patterns = new Set();
  for (let i = 0; i < 32; i++) {
    const taps = Array.from({ length: 5 }, () => ({}));
    planTeaseStrokes(visitor, taps, motionRandom(visitor), gestureEnergy(visitor));
    const pattern = taps.map(tap => tap.sweep > 0.5 ? 'S' : 'D').join('');
    check(!/SSS|DDD/.test(pattern), 'repeated the same stroke three times');
    patterns.add(pattern);
    t += 0.01;
  }
  check(patterns.size > 2, 'the same cat always used the same strokes');
  host.quietNap = true;
  const saved = seed;
  for (let i = 0; i < 32; i++) {
    t += 0.14;
    check(planTease(visitor, host).taps.length === 1, 'repeated disturbance of quiet nap');
  }
  host.quietNap = false;
  setAffinity(visitor, host, 0.9);
  for (let i = 0; i < 48; i++) {
    t += 0.13;
    check(planTease(visitor, host).outcome === 'leave', 'friends started a fight');
  }
  check(seed === saved, 'visit planning advanced room randomness');
  for (let i = 0; i < 200 && !visitor.visitPlan; i++) step();
  check(visitor.visitPlan, 'missing visit');
  const since = host.since;
  select(visitor);
  doAction('call');
  check(!host.partner && !visitor.visitPlan && host.since === since, 'recall disrupted host');

  const surface = faceSurface.geometry.attributes.position, p = V();
  let returned = false, strokes = 0;
  for (const size of [0.84, 1.075, 1, 0.84]) {
    for (const c of cats) {
      disconnect(c);
      resetSlip(c);
      c.size = c === visitor ? size : 1.915 - size;
      c.root.scale.setScalar(c.size);
      c.p.set(c === visitor ? -0.51 : 0.51, 0, 0);
      c.dir = c.heading = c.lastDir = c.root.rotation.y = c === visitor ? PI / 2 : -PI / 2;
      c.ground = null;
      c.speed = c.actual = 0;
      c.needs.affection = 0.9;
      act(c, 'wait', 10);
      pose(c, 1);
    }
    check(pair(visitor, 'groom', true), 'no grooming partner');
    let first, previousHead;
    for (let i = 0; i < 1000 && visitor.partner; i++) {
      step();
      if (!visitor.groomPlan) continue;
      const c = visitor.lead ? visitor : host, o = c.partner;
      first ??= c.groomPlan;
      check(c.groomPlan === o.groomPlan && c.mode === 'groom' && o.mode === 'groomed', 'grooming clocks diverged');
      if (c === host) {
        returned = true;
        check(first.reciprocate && c.groomPlan.returning && !c.groomPlan.reciprocate, 'unbounded reciprocation');
      }
      // After sitting down, the receiver should lean into several strokes
      // without nodding on each lick or snapping across during the pause.
      const age = t - c.since;
      if (age > 0.8 && age < c.timer - 0.4) {
        const q = o.root.quaternion.clone().setFromRotationMatrix(M().extractRotation(o.m[39]));
        if (previousHead?.cat === o) {
          check(abs(o.head.y - previousHead.y) * 60 < 0.035, 'receiver bobbed with the tongue');
          check(q.angleTo(previousHead.q) * 60 < 0.65, 'receiver swung its head too fast');
        }
        previousHead = { cat: o, q, y: o.head.y };
      }
      if (groomFrame(c, age).lick < 0.995) continue;
      const tip = tongue.position.clone().add(V(0, 0, tongue.scale.z)).applyMatrix4(c.m[55]);
      o.root.worldToLocal(c.root.localToWorld(tip)).applyMatrix4(o.m[39].clone().invert());
      let gap = Infinity;
      for (let j = 0; j < surface.count; j += 2) gap = min(gap, tip.distanceTo(p.fromBufferAttribute(surface, j)));
      check(gap < 0.007 && tip.y > 0.03, 'tongue missed forehead ' + gap);
      strokes++;
    }
    check(first && cats.every(c => !c.partner && !c.groomPlan), 'grooming did not finish');
  }
  check(returned && strokes > 12, 'missing return grooming or few licks');

  // A nearby visitor can reach the sleeper while its hips are still
  // sinking. Don't take aim at the standing skeleton.
  const parts = new Set();
  for (let i = 0; i < 54; i++) {
    reset(i * TAU / 18);
    const { part } = visitor.teaseApproach;
    for (let j = 0; j < 150 && visitor.mode === 'meet'; j++) step(1 / 30);
    check(visitor.visitPlan?.part === part && host.recline > 0.95, 'premature or missed visit to ' + part);
    parts.add(part);
  }
  check(parts.size === 6, 'limited choice of targets ' + [...parts]);
  cancelPair(visitor);
  act(host, 'nap', 30);
  host.sleepPlan.poses = null;
  check(teaseSpots(host).every(spot => ['body', 'rump', 'head'].includes(spot.part)),
    'targeted a tucked paw or the muzzle inside a curl');
}

export function checkSnuggleContact() {
  seed = 19;
  const [a, b, third] = cats;
  cats.length = 2;
  count(2, false);
  function check(ok, message) {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2));
  }
  function step(frames = 1) {
    while (frames--) {
      update(1 / 60);
      for (const c of cats) pose(c, 1 / 60);
    }
  }
  function park(c, p, dir, size, plump) {
    disconnect(c);
    resetSlip(c);
    c.place = c.flight = c.ground = null;
    c.speed = c.actual = c.curl = c.recline = c.stretch = 0;
    c.p.copy(p);
    c.dir = c.heading = c.lastDir = c.root.rotation.y = dir;
    c.size = size;
    c.root.scale.setScalar(size);
    c.plump = plump;
    c.model.geometry = modelHigh;
    c.socialCooldown = t + 20;
    act(c, 'wait', 8);
  }
  // Compare the two skinned surfaces at matching heights and positions
  // along the spine. Centre distance alone cannot show a gap in the coats.
  function checkBacks(sleeper, visitor) {
    const bands = new Map(), p = V();
    let gap = Infinity;
    for (const c of [sleeper, visitor]) {
      c.root.updateMatrixWorld();
      const pos = c.model.geometry.attributes.position;
      for (let i = 0; i < nearBody.attributes.position.count; i++) {
        c.model.applyBoneTransform(i, p.fromBufferAttribute(pos, i));
        p.applyMatrix4(c.root.matrixWorld).sub(sleeper.p);
        const z = sin(sleeper.dir) * p.x + cos(sleeper.dir) * p.z;
        const x = cos(sleeper.dir) * p.x - sin(sleeper.dir) * p.z;
        const key = Math.round(z / 0.008) * 100 + Math.round(p.y / 0.008);
        if (c === sleeper) bands.set(key, min(x, bands.get(key) ?? Infinity));
        else if (bands.has(key)) gap = min(gap, bands.get(key) - x);
      }
    }
    check(gap >= -0.008 && gap <= 0.003, 'gap between curled backs ' + gap);
    const head = sleeper.root.localToWorld(sleeper.head.clone());
    check(head.distanceTo(visitor.root.localToWorld(visitor.head.clone())) > 0.32, 'heads folded inwards');
  }

  for (const [sleeper, visitor, sleeperSize, visitorSize, dir, plump] of [
    [b, a, 1, 1, 0, null], [a, b, 1.075, 0.84, 1.2, a], [b, a, 0.84, 1.075, -1.7, a],
  ]) {
    latest = -1e9;
    const start = V(0, 0, 0.2);
    park(visitor, ahead(start, dir - PI / 2, 1.1), dir, visitorSize, +(visitor === plump));
    park(sleeper, start, dir, sleeperSize, +(sleeper === plump));
    act(sleeper, 'nap', 90);
    sleeper.sleepPlan.poses = null;
    const since = sleeper.since;
    const before = journals[visitor.id]?.friends[sleeper.id]?.snuggle || 0;
    check(seekSnuggle(visitor, sleeper), 'missing invitation');
    for (let i = 0; i < 600 && visitor.mode !== 'nap'; i++) step();
    check(visitor.snuggleWith === sleeper && sleeper.snuggleWith === visitor, 'missing sleeping pair');
    for (let i = 0; i < 180; i++) {
      const last = visitor.p.clone();
      step();
      check(range(visitor.p, last) < 0.003, 'jump while settling');
      if (i === 100 || i === 179) checkBacks(sleeper, visitor);
    }
    check(journals[visitor.id].friends[sleeper.id].snuggle === before + 1 &&
          journals[sleeper.id].friends[visitor.id].snuggle === before + 1, 'wrong snuggle count');
    check(sleeper.since === since && range(sleeper.p, start) < 0.001, 'displaced first sleeper');
    if (sleeper === a) {
      const napStart = visitor.since;
      sleeper.timer = t - sleeper.since;
      step(60);
      check(sleeper.mode === 'stretch' && visitor.mode === 'nap' && visitor.since === napStart,
        'both cats woke together');
      check(!visitor.sleepPlan.snug && !visitor.snuggleWith && !sleeper.snuggleWith, 'stuck after waking');
      continue;
    }
    select(visitor);
    doAction('call');
    step(30);
    check(!visitor.snuggleWith && !sleeper.snuggleWith && !visitor.sleepPlan, 'recall left pair attached');
    check(sleeper.mode === 'nap' && sleeper.since === since, 'woke the other cat');
  }

  // An invitation during a manual pre-nap turn needs the final heading.
  latest = -1e9;
  park(a, V(-0.95, 0, 0.2), 0, 1, 0);
  park(b, V(0, 0, 0.2), 0, 1, 0);
  b.habit = { ...b.habit, sprawl: 0, bellyUp: 0 };
  select(b);
  doAction('sleep');
  check(b.mode === 'napCircle' && seekSnuggle(a, b), 'missing invitation during turn');
  for (let i = 0; i < 900 && !a.sleepPlan?.snug; i++) {
    step();
    check(b.mode !== 'napCircle' || !a.snuggleWith, 'settled before the turn finished');
  }
  check(a.sleepPlan?.snug, 'did not begin settling');
  // Waking before contact should interrupt the movement immediately.
  step(12);
  act(b, 'stretch');
  step(2);
  check(!a.sleepPlan.snug && !a.snuggleWith && !b.snuggleWith, 'interrupted snuggle still active');

  // An occupied flank still allows an ordinary nap on another side.
  cats.push(third);
  count(3, false);
  latest = -1e9;
  park(a, V(1, 0, 0.2), 0, 1, 0);
  park(b, V(0, 0, 0.2), 0, 1, 0);
  park(third, V(-0.34, 0, 0.2), 0, 1, 0);
  act(b, 'nap', 90);
  check(seekSnuggle(a, b) && !a.flock.back && a.goal.x > 0, 'chosen flank occupied by a third cat');

  // The shoulder should touch over a patch, even when one cat is shorter.
  // Compare the posed near mesh, independently of the far mesh used to settle.
  function checkCoats(sitter, visitor, seated) {
    const bands = new Map(), shoulder = new Set(), p = V(), n = V();
    const { position, normal } = nearBody.attributes;
    const side = localFoot(sitter, visitor.p).x >= 0 ? 1 : -1;
    let gap = Infinity, hipGap = Infinity;
    for (const c of [sitter, visitor]) {
      c.root.updateMatrixWorld();
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i);
        if (p.y < 0.1 || p.z > 0.15) continue;
        p.addScaledVector(n.fromBufferAttribute(normal, i), c.coatUniforms.coatLength.value * trunkCoatDepth(p.y, p.z));
        c.model.applyBoneTransform(i, p).applyMatrix4(c.root.matrixWorld).sub(sitter.p);
        if (p.y < 0.035) continue;
        const z = sin(sitter.dir) * p.x + cos(sitter.dir) * p.z;
        const x = (cos(sitter.dir) * p.x - sin(sitter.dir) * p.z) * side;
        const key = Math.round(z / 0.008) * 100 + Math.round(p.y / 0.008);
        if (c === sitter) bands.set(key, max(x, bands.get(key) ?? -Infinity));
        else if (bands.has(key)) {
          const distance = x - bands.get(key);
          gap = min(gap, distance);
          if (z < -0.075) hipGap = min(hipGap, distance);
          if (z > -0.02 && p.y > 0.12 && distance < 0) shoulder.add(key);
        }
      }
    }
    if (!seated) {
      check(gap > -0.009 && gap < 0.004, 'long coat gap during nap ' + gap);
      return;
    }
    check(shoulder.size >= 10 && gap < -0.004, 'loose shoulder contact ' + [shoulder.size, gap]);
    check(hipGap >= -0.008, 'seated hips overlapped ' + hipGap);
    const width = (c) => (0.078 + 0.004 * c.plump) * c.size;
    const shift = abs(localFoot(sitter, visitor.p).x) * sitter.size - width(sitter) - width(visitor);
    check(shift <= 0.001 && shift >= -0.025, 'seated pair moved outside close reach ' + shift);
    const relDir = ang(visitor.dir - sitter.dir);
    check(abs(relDir) > 0.3 && abs(relDir) < 0.65 && relDir * side < 0, 'seated visitor should angle inward');
    const headDist = sitter.root.localToWorld(sitter.head.clone()).distanceTo(visitor.root.localToWorld(visitor.head.clone()));
    check(headDist < 0.19 * (sitter.size + visitor.size) * 0.5, 'heads not tucked close together ' + headDist.toFixed(4));
  }

  for (const [sitter, visitor, sitterSize, visitorSize, dir, plump] of [
    [b, a, 1, 1, 0, null],
    [a, b, 1.075, 0.84, 0.6, a],
  ]) {
    latest = -1e9;
    const start = V(0, 0, 0.15);
    park(sitter, start, dir, sitterSize, +(sitter === plump));
    park(visitor, ahead(start, dir + PI / 2, 0.85), dir, visitorSize, +(visitor === plump));
    park(third, ahead(start, dir, 1.8), dir + PI, 1, 0);
    for (const c of cats) {
      if (!c.stance) resetSocial(c);
      c.contagionUntil = t + 20;
      c.interfereCooldown = t + 30;
    }
    act(sitter, 'sit', 60);
    act(third, 'sit', 60);
    step(40);
    const before = journals[visitor.id]?.friends[sitter.id]?.snuggle || 0;
    check(seekSnuggle(visitor, sitter) && visitor.flock?.seat, 'missing side-by-side sit invitation');
    for (let i = 0; i < 600 && !visitor.sitSnug; i++) step();
    check(visitor.sitSnug && visitor.snuggleWith === sitter && sitter.snuggleWith === visitor, 'missing seated pair');
    for (let i = 0; i < 110; i++) {
      const last = visitor.p.clone();
      step();
      check(range(visitor.p, last) < 0.004, 'jump while sliding into seated snuggle');
      if (i === 70 || i === 109) checkCoats(sitter, visitor, true);
    }
    check(socialLabel(visitor) === sitter.name + 'と並んで座っています', 'wrong side-by-side sit label');
    check(
      gazeState(visitor).lockPoint.distanceTo(third.p) < 0.5 &&
      gazeState(sitter).lockPoint.distanceTo(third.p) < 0.5,
      'seated pair did not share gaze toward the third cat',
    );
    check(
      journals[visitor.id].friends[sitter.id].snuggle === before + 1 &&
      journals[sitter.id].friends[visitor.id].snuggle === before + 1,
      'wrong seated snuggle journal count',
    );
    if (sitter === b) {
      check(startSitPlay(visitor, sitter, 'nuzzlePlay'), 'could not start side-by-side play/groom');
      check(socialLabel(visitor) === sitter.name + 'と並んでじゃれています', 'wrong seated play label');
      let sawTap = false, sawGroom = false, bestTongueGap = Infinity;
      const surface = faceSurface.geometry.attributes.position, p = V();
      for (let i = 0; i < 360 && visitor.sitPlay; i++) {
        step();
        const sp = sitPlayFrame(visitor);
        if (!sp) continue;
        if (sp.pawReach > 0.8) sawTap = true;
        if (sp.lick > 0.95 && sp.groomEase > 0.9) {
          sawGroom = true;
          const tip = tongue.position.clone().add(V(0, 0, tongue.scale.z)).applyMatrix4(visitor.m[55]);
          sitter.root.worldToLocal(visitor.root.localToWorld(tip)).applyMatrix4(sitter.m[39].clone().invert());
          let gap = Infinity;
          for (let j = 0; j < surface.count; j += 2) gap = min(gap, tip.distanceTo(p.fromBufferAttribute(surface, j)));
          bestTongueGap = min(bestTongueGap, gap);
        }
      }
      check(sawTap && sawGroom, 'missing side-by-side tap or grooming phase');
      check(bestTongueGap < 0.014, 'side-by-side grooming tongue missed cheek ' + bestTongueGap);
      check(visitor.mode === 'sit' && sitter.mode === 'sit' && visitor.snuggleWith === sitter, 'seated snuggle broken after sitPlay');
    }
    select(visitor);
    doAction('call');
    step(20);
    check(!visitor.sitSnug && !visitor.sitPlay && !visitor.snuggleWith && !sitter.snuggleWith, 'recall left seated pair attached');
    check(sitter.mode === 'sit', 'recall disturbed the seated companion');
  }

  // Verify the low-detail fit against high-detail vertices with the
  // undercoat added in bind space, including a turn and both approach sides.
  cats = [a, b];
  requested = 2;
  for (const [mode, side, build] of [['nap', -1, 'round'], ['sit', 1, 'regular'], ['sit', -1, 'round']]) {
    latest = -1e9;
    const dir = 0.58, start = V(0.1, 0, 0.12);
    for (const cat of cats) setShape(cat, { ...pets[cat.id], face: 'exotic', build });
    park(a, start, dir, 1.03, a.plump);
    park(b, ahead(start, dir + side * PI / 2, 0.97), dir, 0.92, b.plump);
    act(a, mode, 60);
    if (mode === 'nap') a.sleepPlan.poses = null;
    step(90);
    check(seekSnuggle(b, a), 'long-haired approach');
    for (let i = 0; i < 600 && !b.snuggleWith; i++) step();
    step(115);
    check(b.snuggleWith === a && range(start, a.p) < 0.001, 'displaced long-haired pair ' + [mode, side, range(start, a.p)]);
    checkCoats(a, b, mode === 'sit');
  }
}

// Runs inside the simulator bundle: pairwise cat affinity, bonded snuggling,
// rival sparring, and aloof/solitary cat independence.
export function checkSocialAffinity() {
  seed = 19;
  latest = -1e9;
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2));
  };
  function advance(seconds) {
    for (let i = 0; i < seconds * 60; i++) {
      update(1 / 60);
      for (const c of cats) pose(c, 1 / 60);
    }
  }
  function until(predicate, seconds, message) {
    for (let i = 0; i < seconds * 60 && !predicate(); i++) advance(1 / 60);
    check(predicate(), message);
  }

  // 1. Pairwise affinity symmetry, presets, and aloof profile check.
  resetAffinities();
  for (let i = 0; i < profiles.length; i++) {
    check(profiles[i].catInterest >= 0 && profiles[i].catInterest <= 1, 'invalid catInterest for ' + profiles[i].name);
    for (let j = i + 1; j < profiles.length; j++) {
      const ab = catAffinity(i, j);
      const ba = catAffinity(j, i);
      check(ab === ba && ab >= -1 && ab <= 1, 'asymmetric or out-of-range affinity');
    }
  }
  const [komugi, suzu, kuro, yuki, azuki] = cats;
  check(isBonded(komugi, suzu), 'komugi and suzu should be bonded');
  check(isRival(komugi, kuro), 'komugi and kuro should be rivals');
  check(isAloof(yuki), 'yuki should be aloof');
  check(!isAloof(komugi) && !isAloof(suzu), 'komugi and suzu should not be aloof');

  // Helper to place cats cleanly on the floor.
  function park(c, x, z, mode = 'wait', duration = 60) {
    disconnect(c);
    c.place = null;
    c.flight = null;
    c.p.set(x, 0, z);
    c.dir = c.heading = 0;
    c.socialCooldown = 0;
    c.contagionUntil = 0;
    act(c, mode, duration);
  }

  // 2. Bonded friends snuggle up next to each other and refuse autonomous sparring.
  park(komugi, -0.9, 0.2, 'wait', 6);
  park(suzu, 0.2, 0.2, 'wait', 6);
  park(kuro, 2.0, -1.6, 'nap', 90);
  park(yuki, -2.0, -1.6, 'nap', 90);
  park(azuki, 2.0, 1.0, 'nap', 90);
  check(!pair(komugi, 'spar', false), 'bonded pair should not autonomously spar');
  park(suzu, 0.2, 0.2, 'nap', 90);
  check(seekSnuggle(komugi, suzu), 'bonded cat did not start snuggling');
  check(socialLabel(komugi) === 'すずのそばへ', 'wrong snuggle approach label');
  until(() => komugi.snuggleWith === suzu && SNUGGLE_ACTIVE_MODES.has(komugi.mode), 15, 'never arrived to snuggle');
  check(range(komugi.p, suzu.p) < 0.72, 'snuggled too far from friend');
  check(socialLabel(komugi) === 'すずと寄り添っています', 'wrong snuggle resting label');

  // 3. Incompatible rivals raise alert and quickly spar or chase when close, and refuse autonomous grooming.
  park(komugi, -0.35, 0.3, 'wait', 6);
  park(kuro, 0.35, 0.3, 'wait', 6);
  park(suzu, -2.1, 1.5, 'nap', 90);
  park(yuki, -2.1, -1.5, 'nap', 90);
  park(azuki, 2.0, 1.0, 'nap', 90);
  // The three staged naps can invite either rival away from the encounter.
  // Ignore invitations during this check, keeping proximity reactions active.
  komugi.contagionUntil = kuro.contagionUntil = t + 11;
  check(!pair(komugi, 'groom', false), 'rivals should not autonomously groom');
  advance(0.6);
  check(komugi.stance === 'cat' && komugi.catAlert > 0.35, 'rival did not trigger alert stance');
  until(
    () =>
      (komugi.partner === kuro && ['spar', 'pursue', 'flee', 'meet'].includes(komugi.mode)) ||
      (kuro.partner === komugi && ['spar', 'pursue', 'flee', 'meet'].includes(kuro.mode)),
    10,
    'rivals did not quickly spar or chase when close',
  );

  // 4. Aloof cat ignores nearby cats, does not track them with gaze, refuses autonomous pairing,
  //    can calmly drift away to a quieter spot, yet still obeys explicit user pairing commands.
  park(yuki, 0.0, 0.2, 'wait', 6);
  // Keep the reference cat still. Otherwise she can follow Suzu's nap
  // invitation in the same direction as Yuki's retreat.
  park(komugi, 0.55, 0.2, 'wait', 20);
  park(suzu, -2.1, 1.5, 'nap', 90);
  park(kuro, 2.0, -1.5, 'nap', 90);
  park(azuki, -2.1, -1.5, 'nap', 90);
  check(!pair(yuki, 'groom', false) && !pair(yuki, 'spar', false), 'aloof cat initiated autonomous pair');
  check(!pair(komugi, 'groom', false), 'other cat autonomously paired with aloof cat');
  komugi.actual = 1.2;
  komugi.dir = 0;
  check(findCrossingTarget(yuki) === null, 'aloof cat tracked another cat with gaze');
  advance(0.5);
  check(yuki.stance !== 'cat', 'aloof cat entered cat stance on proximity');
  const startDist = range(yuki.p, komugi.p);
  // She can already have chosen to move away during the proximity check.
  // A second seek would reject the trip in progress.
  check(yuki.flock?.kind === 'avoid' || seekAloneSpot(yuki), 'aloof cat could not pick a quiet spot');
  check(socialLabel(yuki) === 'ひとりの場所へ', 'wrong avoid label');
  until(() => !yuki.flock, 15, 'aloof cat never reached quiet spot');
  check(range(yuki.p, komugi.p) > startDist + 0.5, 'aloof cat did not move away from nearby cat');

  // Explicit user command still works even for an aloof cat.
  park(yuki, -0.3, 0.2, 'wait', 20);
  park(komugi, 0.3, 0.2, 'wait', 20);
  check(pair(yuki, 'groom', true), 'manual pair command failed for aloof cat');

  // 5. Bonded friends happily share one food bowl together.
  park(komugi, -0.2, 0.2, 'wait', 6);
  park(suzu, 0.5, 0.3, 'wait', 6);
  park(kuro, 2.0, -1.6, 'nap', 90);
  park(yuki, -2.1, -1.5, 'nap', 90);
  park(azuki, 2.0, 1.1, 'nap', 90);
  snack(komugi);
  food.position.set(0.0, 0, 0.2);
  go(komugi, food.position, 'snack');
  socialScanAt = -1;
  updateFoodFlock();
  check(suzu.flock?.kind === 'foodShare', 'bonded friend did not join to share the treat');
  until(() => komugi.mode === 'eat' && suzu.mode === 'eat', 10, 'bonded pair never ate together');
  check(socialLabel(komugi) === 'すずと仲良くもぐもぐ', 'wrong shared eating label');
  check(range(komugi.p, suzu.p) > 0.3, 'co-eaters overlapped at the bowl');
  until(() => !food.visible, 8, 'shared treat was never finished');

  // 6. Incompatible rivals contest the food bowl and the winner eats the rest.
  park(komugi, -0.2, 0.2, 'wait', 6);
  park(kuro, 0.55, 0.25, 'wait', 6);
  park(suzu, -2.1, 1.5, 'nap', 90);
  park(yuki, -2.1, -1.5, 'nap', 90);
  park(azuki, 2.0, 1.1, 'nap', 90);
  snack(komugi);
  food.position.set(0.0, 0, 0.2);
  go(komugi, food.position, 'snack');
  socialScanAt = -1;
  updateFoodFlock();
  check(kuro.flock?.kind === 'foodFight', 'rival did not move to contest the treat');
  until(
    () => (komugi.foodFight && kuro.foodFight) || (foodOwner === kuro && ['snack', 'eat'].includes(kuro.mode)),
    10,
    'rival never contested or stole the treat',
  );
  if (komugi.foodFight) {
    check(socialLabel(komugi) === 'くろとおやつを取り合い！', 'wrong food-fight label');
    check(food.visible && foodLeft > 0.05, 'food vanished during treat fight');
    until(() => !komugi.foodFight && !kuro.foodFight, 10, 'food fight did not resolve');
    check(foodOwner === komugi || foodOwner === kuro, 'no winner claimed the treat');
  }
  until(() => !food.visible, 15, 'contested treat was never finished');
}
