// Run with the private simulation clock and the real head transforms.
export function checkPlushPickup() {
  const [a, b] = cats;
  seed = 722;
  for (const [c, kind, side, angle, steps] of [
    [a, 'bear', 0, 0, 1], [b, 'bunny', 0, 2.96, 3], [b, 'fish', 0, -1.4, 1],
    [b, 'bear', -1, 0.58, 3], [a, 'fish', 1, -2.76, 1],
  ]) {
    const check = (ok, msg) => { if (!ok) throw Error(kind + ' ' + msg + ' at ' + t.toFixed(3)); };
    cats = [c];
    c.size = c === a ? 1.075 : 0.84;
    c.root.scale.setScalar(c.size);
    c.p.set(0, 0, 0);
    c.dir = c.heading = c.root.rotation.y = 0.72;
    c.ground = null;
    let model = plushModel(kind);
    if (side) {
      model = model.children[side < 0 ? 0 : 1];
      exposeStuffing(model, side);
    }
    const p = c.plush = plushPiece(kind, model, side);
    const floor = ahead(c.p, c.dir, plushReach * c.size + 0.01);
    floor.y = p.height;
    p.root.position.copy(floor);
    p.floorQ = plushFloorQ(p, c.dir + angle);
    p.root.quaternion.copy(p.floorQ);
    act(c, 'plushPick');
    const local = bone => c.m[39].clone().invert().multiply(c.m[bone]);
    const gape = () => V().setFromMatrixColumn(local(51), 1).length();
    // Sample the rendered upper lip against the cloth independently of
    // the target used to place the head and toy.
    const pads = [-0.012, -0.009, 0, 0.009, 0.012].map(x => {
      const y = upperLipY(abs(x));
      const lip = V(x, y, muzzleDepth(abs(x), y));
      if (c.face === 'exotic') exoticProfile(lip, faceSurface);
      return lip;
    });
    const volumes = kind === 'fish' ? plushFish : plushAnimals;
    const step = () => {
      for (let k = 0; k < steps; k++) {
        t += 1 / 60;
        stepGroup(1 / 60);
      }
      pose(c, steps / 60);
      posePlush();
    };
    const checkContact = () => {
      check(plushGrip(c).distanceTo(p.root.position) < 0.001, 'lost contact');
      let gap = Infinity;
      for (const pad of pads) {
        const v = p.root.worldToLocal(c.root.localToWorld(pad.clone().applyMatrix4(c.m[39])));
        for (const [j, part] of volumes.entries()) {
          if (side && side !== (j ? 1 : -1)) continue;
          const dx = v.x + side * 0.046 - part.x;
          gap = min(gap, hypot(dx / part.rx, v.y / part.ry, v.z / part.rz));
        }
      }
      check(gap > 0.7 && gap < 1.15, 'lip missed the fabric');
      check(gape() > 0.2 && V(0, -0.044, 0.061).applyMatrix4(local(50)).y < -0.049, 'shut jaw');
      check(V().setFromMatrixColumn(local(46), 2).length() < 0.01, 'licked the toy');
    };
    let opened = false, pinched = false;
    for (let i = 0; i < 180; i += steps) {
      const prev = p.root.position.clone();
      step();
      const bite = p.biteAt === null ? -1 : t - p.biteAt;
      if (bite < 0.82) {
        check(p.root.position.equals(floor) && p.root.quaternion.equals(p.floorQ), 'moved before the bite');
        if (bite < 0.56 && gape() > 0.52) opened = true;
        if (bite > 0.76 && gape() < 0.42) pinched = true;
      } else {
        check(opened && pinched, 'lifted without closing the jaw on the cloth');
        check(p.root.position.distanceTo(prev) < 0.016 * steps, 'jumped into the mouth');
      }
      if (bite >= 0.63) checkContact();
    }
    check(c.mode === 'carry' && p.root.position.y > 0.13, 'did not lift');
    const along = q => V(1, 0, 0).applyQuaternion(q);
    check(along(p.floorQ).dot(along(p.root.quaternion)) > 0, 'swapped ends');
    const held = along(p.root.quaternion);
    p.sleepAfterCarry = false;
    c.goal.copy(c.p);
    let down, released = false;
    for (let i = 0; i < 84; i += steps) {
      const prev = p.root.position.clone();
      step();
      check(c.mode === 'plushDrop' && !p.falling, 'threw the toy in ' + c.mode);
      check(p.root.position.distanceTo(prev) < 0.016 * steps, 'jumped to the floor');
      if (!down) {
        checkContact();
        check(gape() < 0.42, 'opened jaw before touchdown');
        if (p.root.position.y === p.height) down = p.root.position.clone();
      }
      if (down) {
        check(p.root.position.equals(down) && p.root.quaternion.equals(p.floorQ), 'moved after touchdown');
        if (gape() > 0.52) released = true;
      }
    }
    check(released && !c.plush && !p.claimedBy && plushGrip(c).y > 0.12, 'did not let go and lift head');
    check(held.dot(along(p.root.quaternion)) > 0, 'flipped on landing');
    if (!side && kind !== 'fish') {
      for (const { x, rz } of volumes)
        check(abs(p.root.localToWorld(V(x, 0, -rz)).y) < 0.001, 'head or belly above floor');
    }
    check(gape() < 0.01, 'jaw stuck after release');
  }
}

export function checkPlush() {
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2));
  };
  const step = () => {
    update(1 / 60);
    for (const cat of cats) pose(cat, 1 / 60);
    posePlush();
    for (const p of plushPool) {
      if (!p.root.visible) continue;
      check(p.root.position.y >= p.height - 0.001, 'plush below the floor');
      check(p.root.quaternion.toArray().every(Number.isFinite), 'invalid plush orientation');
    }
  };
  const until = (done, limit = 600) => {
    for (let i = 0; i < limit && !done(); i++) step();
    check(done(), 'timeout in ' + selected.mode);
  };
  const [c, o] = cats;
  seed = 93;
  cats = [c, o];
  requested = 2;
  c.p.set(0, 0, -0.6);
  c.dir = c.heading = 0;
  o.p.set(0, 0, 1.35);
  o.dir = o.heading = PI;
  act(c, 'wait', 60);
  act(o, 'wait', 60);
  doAction('plush', 'bunny');
  const toy = plushPool.find((p) => p.root.visible && p.kind === 'bunny');
  check(toy && !c.plush && !o.plush, 'toy was handed directly instead of falling');
  const [headPart, bodyPart] = toy.model.children;
  check(plushStyle(toy.outfit), 'missing outfit on new toy');
  check(toy.root.position.y > 2.0, 'toy did not fall from the sky');
  until(() => !toy.falling);
  check(toy.root.position.y === toy.height, 'toy did not settle');
  const finder = c.plush === toy ? c : o.plush === toy ? o : null;
  check(finder, 'no cat noticed the fallen plush');
  const rival = finder === c ? o : c;
  const start = toy.root.position.clone();
  until(() => finder.mode === 'meet', 900);
  check(toy.root.position.y > 0.15 && finder.partner === rival, 'missing pickup or challenger');
  until(() => finder.mode === 'tug' && t - finder.since > 0.55, 900);
  check(range(toy.root.position, start) > 0.4, 'toy did not travel with cat');
  let stretch = 0;
  while (finder.mode === 'tug' && t < 24) {
    for (const [cat, side] of [[finder, -1], [rival, 1]]) {
      const end = toy.root.localToWorld(V(side * 0.066, 0, 0));
      check(end.distanceTo(plushGrip(cat)) < 0.015, 'missed bite in tug');
    }
    stretch = max(stretch, toy.root.scale.x);
    step();
  }
  const other = rival.plush;
  check(stretch > 1.15 && finder.mode === 'plushRecoil' && !rival.partner && !finder.partner, 'missing pull or release');
  check(toy.side === -1 && other.side === 1 && other.model === bodyPart, 'wrong torn ends');
  check(other.outfit === toy.outfit && headPart.userData.outfit === toy.outfit, 'wrong outfit on torn ends');
  check(headPart.getObjectByName('stuffing').visible && bodyPart.getObjectByName('stuffing').visible, 'hidden filling');
  check(cottonPuffs.some((p) => p.visible), 'no puff at the seam');
  until(() => finder.mode !== 'plushRecoil');
  const carrier = finder.mode === 'carry' ? finder : rival;
  check(carrier.mode === 'carry', 'both discarded their pieces');
  const bite = carrier.plush.root.position.clone();
  until(() => carrier.plush && range(bite, carrier.plush.root.position) > 0.45);
  check(carrier.plush.root.position.distanceTo(plushGrip(carrier)) < 0.001, 'detached scrap');
  until(() => !c.plush && !o.plush && !toy.falling && !other.falling);
  check(range(toy.root.position, other.root.position) > 0.65, 'pieces stayed together');

  // A single cat can discover and carry an intact toy. Dropping another toy does not interrupt carrying.
  cats = [c];
  requested = 1;
  disconnect(c);
  c.place = null;
  c.flight = null;
  c.ground = null;
  c.p.set(0, 0, 0);
  act(c, 'wait', 60);
  doAction('plush', 'fish');
  until(() => c.mode === 'carry', 900);
  const whole = c.plush;
  check(!whole.side && whole.root.position.y > 0.12, 'missing whole fish');
  doAction('plush', 'bear');
  const bear = plushPool.find((p) => p.root.visible && p.kind === 'bear');
  check(bear && bear.falling && c.plush === whole, 'sky drop interrupted the carried toy');
  doAction('pet');
  check(c.mode === 'plushDrop' && c.plush === whole && !whole.falling, 'command dropped toy in mid-air');
  until(() => !c.plush);
  check(c.mode === 'pet' && !whole.falling && whole.root.position.y === whole.height, 'missed command after set-down');
  until(() => plushPool.every((p) => !p.falling));
  check(!c.plush && plushPool.every((p) => Number.isFinite(p.vanishAt)), 'interruption left a permanent toy');
  for (const p of [...plushPool].sort((a, b) => a.vanishAt - b.vanishAt)) {
    t = p.vanishAt + 0.9;
    stepPlush(1 / 60);
    check(p.magic.visible && p.root.scale.x < 1 && p.root.position.y > p.height, 'no magic');
  }
  t += 2;
  stepPlush(1 / 60);
  check(plushPool.every((p) => !p.root.visible && !p.shadow.visible && !p.magic.visible), 'left a toy or effect');
}

export function checkTugOutcomes() {
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const [a, b] = cats;
  cats = [a, b];
  requested = 2;
  seed = 421;
  const outcomes = new Set(), tempos = new Set();
  for (let i = 0; i < 80; i++) {
    t += 6.7;
    const plan = planTug(a, b);
    outcomes.add(plan.winner);
    tempos.add(plan.pace);
  }
  check(outcomes.size === 3 && tempos.size > 10 && seed === 421, 'uniform contests or changed room clock');
  for (const winner of [a, b]) {
    for (const c of cats) {
      disconnect(c);
      c.p.set(0, 0, c === a ? 0 : (a.size + b.size) * 0.278 + 0.12);
      c.dir = c.heading = c.root.rotation.y = c === a ? 0 : PI;
      c.ground = null;
      act(c, 'wait', 60);
    }
    a.partner = b;
    b.partner = a;
    const p = a.plush = plushPiece('bunny', plushModel('bunny', 2));
    p.claimedBy = a;
    for (let i = 0; i < 80 && planTug(a, b).winner !== winner; i++) t += 4.7;
    startPlushTug(a, b);
    check(a.tugPlan === b.tugPlan && a.tugPlan.winner === winner && a.timer === b.timer, 'inconsistent tug plan');
    let maxJump = 0;
    for (let i = 0; i < 360 && winner.mode !== 'carry'; i++) {
      const prev = p.root.position.clone();
      update(1 / 60);
      for (const c of cats) pose(c, 1 / 60);
      posePlush();
      if (winner.mode === 'plushRecoil') maxJump = max(maxJump, prev.distanceTo(p.root.position));
    }
    const loser = winner === a ? b : a;
    check(winner.mode === 'carry' && winner.plush === p && p.claimedBy === winner && !loser.plush, 'wrong winner');
    check(!a.partner && !b.partner && !p.side && p.outfit === 2 && p.model.children.length === 2, 'lost whole toy');
    check(maxJump < 0.018 && !cottonPuffs.some(o => o.visible), 'toy jumped or stuffing escaped');
    selected = winner;
    keys.add('ArrowRight');
    for (let i = 0; i < 90 && winner.mode !== 'manual'; i++) {
      update(1 / 60);
      pose(winner, 1 / 60);
      posePlush();
      check(!p.falling, 'movement key dropped the toy');
    }
    keys.delete('ArrowRight');
    check(winner.mode === 'manual' && !winner.plush && p.root.position.y === p.height, 'walked away before set-down');
    update(1 / 60);
  }
}

export function checkPlushNap() {
  seed = 51;
  const [c, o] = cats;
  cats = [c, o];
  requested = 2;
  c.p.set(-0.5, 0, -0.3);
  o.p.set(0.5, 0, 0.3);
  act(c, 'wait', 60);
  act(o, 'wait', 60);
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2));
  };
  function until(done) {
    for (let i = 0; i < 900 && !done(); i++) {
      update(1 / 60);
      for (const k of cats) pose(k, 1 / 60);
      posePlush();
    }
    check(done(), 'timeout in ' + selected.mode);
  }
  function checkHug(k) {
    until(() => k.mode === 'plushNap' && k.recline > 0.99);
    check(k.eyeOpen < 0.05 && !k.partner, 'not sound asleep');
    const center = k.root.worldToLocal(k.plush.root.position.clone());
    const paws = [-1, 1].map((s, i) => V(s * 0.044, 0.019, 0.127).applyMatrix4(k.m[9 + i * 4]));
    check(paws.every((paw) => paw.distanceTo(center) < 0.062), 'toy out of reach');
    check((paws[0].y - center.y) * (paws[1].y - center.y) < 0, 'both paws on same side of toy');
  }
  // This scenario interrupts a mutual tug. A surprise interception can
  // now be dodged or beaten back before the cats ever bite together.
  c.socialCooldown = o.socialCooldown = t + 15;
  doAction('plush', 'bear');
  until(() => cats.some((k) => k.mode === 'tug' && !k.snatch));
  const holder = cats.find((k) => k.mode === 'tug' && k.plush);
  const rival = holder.partner, toy = holder.plush;
  select(holder);
  doAction('sleep');
  check(!rival.partner && !holder.partner && !toy.side, 'sleep command left a tug in progress');
  checkHug(holder);
  check(holder.favoritePlush === toy && !rival.favoritePlush, 'preference leaked to another cat');
  check(toy.vanishAt === Infinity, 'toy expires while asleep');
  holder.timer = t - holder.since + 0.1;
  until(() => !holder.plush);
  check(toy.falling && toy.seekAt > t && toy.vanishAt === Infinity, 'favorite lost after waking');

  // The other cat lies on the opposite side. Picking up the same kind twice
  // triggers a nap without a sleep command.
  act(holder, 'nap', 60);
  holder.quietNap = true;
  disconnect(rival);
  rival.place = null;
  rival.p.set(0.5, 0, 0.3);
  select(rival);
  rival.needs.sleep = 0.1;
  act(rival, 'wait', 60);
  doAction('plush', 'bunny');
  until(() => rival.mode === 'meet' || rival.mode === 'carry');
  doAction('pet');
  until(() => !rival.plush && plushPool.every((p) => !p.falling));
  act(rival, 'wait', 60);
  doAction('plush', 'bunny');
  until(() => rival.mode === 'carry');
  check(rival.favoritePlush === rival.plush && holder.favoritePlush === toy, 'repeated plush was not remembered');
  checkHug(rival);
  const bunny = rival.plush;
  doAction('pet');
  check(!rival.plush && bunny.falling, 'toy still attached after waking the cat');
}

export function checkSnugHug() {
  const [a, b] = cats;
  const check = (ok, message) => { if (!ok) throw Error(message + ' at ' + t.toFixed(2)); };
  const counts = [];
  for (const cat of [a, b]) {
    cat.habit = ordinary; // The second ordinary cat has a cuddly needs profile.
    cat.needs.affection = 0.5;
    let fresh = 0, familiar = 0;
    const p = { side: 0, found: false };
    for (let i = 0; i < 400; i++) {
      seed = Math.imul(i + 1, 0x9e3779b9);
      cat.favoritePlush = null;
      if (planHug(cat, p).mouthUntil) fresh++;
      cat.favoritePlush = p;
      if (planHug(cat, p).mouthUntil) familiar++;
    }
    check(fresh > 0 && fresh < familiar && familiar < 400, 'missing preference or variation');
    counts.push(fresh);
    cat.favoritePlush = null;
  }
  check(counts[1] > counts[0] + 95, 'missing cuddly personality');

  for (const c of [a, b]) {
    cats = [c];
    requested = 1;
    selected = c;
    c.size = c === a ? 0.84 : 1.075;
    c.root.scale.setScalar(c.size);
    for (const kind of ['bear', 'bunny', 'fish']) {
      c.p.set(0, 0, 0);
      c.dir = c.heading = c.root.rotation.y = 1.2;
      c.ground = null;
      const p = c.plush = plushPiece(kind, plushModel(kind));
      p.claimedBy = c;
      act(c, 'carry');
      napWithPlush(c);
      c.hugPlan.mouthUntil = 5.4;
      const poseAt = (age) => {
        while (t - c.since < age) {
          t += 1 / 60;
          pose(c, 1 / 60);
          posePlush();
          check(p.root.position.y >= p.height - 0.001, 'toy under floor');
        }
        return c.root.worldToLocal(p.root.position.clone());
      };
      const initial = poseAt(1.1);
      const center = poseAt(2.5);
      function checkCheek() {
        const { position, skinIndex, color } = c.model.geometry.attributes;
        p.root.updateMatrixWorld();
        const toToy = p.root.matrixWorld.clone().invert().multiply(c.root.matrixWorld);
        const { x, rx, ry, rz } = (kind === 'fish' ? plushFish : plushAnimals)[0];
        let closest = Infinity;
        const v = V();
        for (let i = 0; i < position.count; i++) {
          if (skinIndex.getX(i) !== 39 || color.getX(i) < 0) continue;
          v.fromBufferAttribute(position, i).applyMatrix4(c.m[39]).applyMatrix4(toToy);
          closest = min(closest, Math.hypot((v.x - x) / rx, v.y / ry, v.z / rz));
        }
        check(closest > 0.68 && closest < 1.22, kind + ' cheek contact ' + closest);
      }
      checkCheek();
      check(abs(initial.x) - abs(center.x) > 0.022, 'no pull toward chest');
      const lip = c.root.localToWorld(V(0, -0.032, 0.069).applyMatrix4(c.m[39]));
      const seam = p.root.localToWorld(V(kind === 'fish' ? -0.084 : -0.086, 0, -0.015));
      check(lip.distanceTo(seam) < 0.002, 'loose mouth contact');
      check(p.root.scale.z < 0.94 && c.eyeOpen < 0.05, 'no squeeze or awake');
      const side = c.id % 2 ? -1 : 1;
      const paw = (s) => V(0.044 * s, 0.019, 0.127).applyMatrix4(c.m[s > 0 ? 13 : 9]);
      const top = paw(side), bottom = paw(-side);
      check(side * (top.x - center.x) > 0.035 && top.y < center.y &&
        bottom.y > 0.018 && bottom.y < center.y && top.distanceTo(bottom) > 0.033, 'incomplete embrace');
      for (const s of [-1, 1]) {
        const pad = V(s * 0.047, 0.019, -0.118).applyMatrix4(c.m[s > 0 ? 21 : 17]);
        check(pad.y > 0.018 && pad.y < 0.022, 'hind paw lifted during hug');
      }
      poseAt(7.1);
      checkCheek();
      check(!c.hugFrame.bite && c.plush === p && p.root.scale.z === 1, 'mouth did not relax');
      check(paw(side).distanceTo(c.hugFrame.center) < 0.063, 'let go with the paw');
      doAction('pet');
      check(!c.hugPlan && !c.hugFrame && p.falling && !p.claimedBy, 'interrupted hug retained a grip');
      for (let i = 0; i < 90; i++) {
        t += 1 / 60;
        stepPlush(1 / 60);
        pose(c, 1 / 60);
      }
      check(!p.foldedEar && p.root.scale.equals(unit), 'cloth stayed compressed');
      disconnect(c);
    }
  }
}

export function checkFavoriteSearch() {
  const c = selected, dt = 1 / 60;
  cats = [c];
  requested = 1;
  seed = 327;
  act(c, 'wait', 60);
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2));
  };
  function until(done, seconds = 12) {
    for (let n = 0; n < seconds * 60 && !done(); n++) {
      update(dt);
      pose(c, dt);
      posePlush();
    }
    check(done(), 'timeout in ' + c.mode);
  }
  doAction('plush', 'fish');
  until(() => c.plush);
  doAction('sleep');
  until(() => c.mode === 'plushNap' && c.recline > 0.99);
  const fish = c.favoritePlush;
  const away = V(fish.root.position.x > 0 ? -1.5 : 1.5, 0, fish.root.position.z > 0 ? -1.2 : 1.2);
  doAction('walk', away);
  until(() => range(c.p, fish.root.position) > 1.1);
  const floor = fish.root.position.clone();
  act(c, 'wait', 39);
  until(() => c.mode === 'plushSearch', 41);
  check(fish.root.visible && fish.root.position.equals(floor), 'lost or moved the favorite');
  until(() => c.mode === 'plushPick');
  check(range(c.p, floor) < 0.31 && fish.root.position.equals(floor), 'missed the pickup point');
  until(() => c.mode === 'carry');
  check(c.plush === fish && fish.root.position.y > 0.15, 'failed to recover the same fish');

  // A command can interrupt a search. The heart always points back to
  // the existing toy until a different one takes its place.
  const away2 = V(fish.root.position.x > 0 ? -1.4 : 1.4, 0, fish.root.position.z > 0 ? -1.1 : 1.1);
  doAction('walk', away2);
  until(() => range(c.p, fish.root.position) > 0.95);
  doAction('plush', 'fish');
  check(c.mode === 'plushSearch' && plushPool.length === 1, 'reselecting made a duplicate');
  doAction('pet');
  check(!c.plush && c.favoritePlush === fish && fish.vanishAt === Infinity, 'interruption lost the favorite');
  doAction('plush', 'fish');
  until(() => c.mode === 'plushNap');
  check(c.plush === fish, 'returned with a different toy');
  doAction('pet');
  until(() => !c.plush);
  act(c, 'wait', 60);
  doAction('plush', 'bear');
  until(() => c.plush && c.plush.kind === 'bear');
  doAction('sleep');
  until(() => c.mode === 'plushNap');
  check(c.favoritePlush.kind === 'bear' && Number.isFinite(fish.vanishAt), 'old favorite retained forever');
}

export function checkSkyDrops() {
  seed = 71;
  const check = (ok, message) => {
    if (!ok) throw Error(message + ' at ' + t.toFixed(2));
  };
  const step = () => {
    update(1 / 60);
    for (const cat of cats) pose(cat, 1 / 60);
    posePlush();
  };
  const resetPair = () => {
    for (const k of [c, o]) {
      disconnect(k);
      act(k, 'wait', 60);
    }
  };
  const until = (done, label, limit = 900) => {
    for (let i = 0; i < limit && !done(); i++) step();
    check(done(), 'timeout waiting for ' + label + ' (' + c.mode + '/' + o.mode + ')');
  };
  const [c, o] = cats;
  cats = [c, o];
  requested = 2;
  c.p.set(-0.7, 0, 0);
  o.p.set(0.7, 0, 0);
  resetPair();

  // Ball falls from above and a cat notices it spontaneously.
  doAction('ball');
  check(ball.visible && ball.position.y > 2.0 && !ballOwner, 'ball did not fall from the sky');
  until(() => ballOwner && ballOwner.mode === 'chase', 'ball chase');

  // Mouse falls from above and a cat chases it.
  resetPair();
  doAction('mouse');
  check(mouseToy.visible && ball.position.y > 2.0 && !ballOwner, 'mouse did not fall from the sky');
  until(() => ballOwner && ballOwner.mode === 'chase', 'mouse chase');

  // Spring toy falls from above and a cat walks over and punches it.
  resetPair();
  doAction('punch');
  check(visitor.visible && visitor.position.y > 2.0 && !curious, 'spring toy did not fall from the sky');
  until(() => curious && curious.mode === 'punch', 'visitor punch');

  // Food bowl lowers delicately level without tilting, and a cat eats from it.
  resetPair();
  doAction('feed');
  check(food.visible && food.position.y > 1.0 && !foodOwner, 'food did not descend from above');
  check(food.rotation.x === 0 && food.rotation.z === 0, 'food tilted while descending');
  until(() => !foodDrop.active, 'food settle');
  check(food.position.y === 0, 'food did not settle on floor');
  until(() => cats.some((k) => k.mode === 'eat'), 'food eat');

  // Milk saucer lowers delicately level without tilting, and a cat drinks from it.
  resetPair();
  doAction('milk');
  check(milk.visible && milk.position.y > 1.0 && !milkOwner, 'milk did not descend from above');
  check(milk.rotation.x === 0 && milk.rotation.z === 0, 'milk tilted while descending');
  until(() => !milkDrop.active, 'milk settle');
  check(milk.position.y === 0, 'milk did not settle on floor');
  until(() => cats.some((k) => k.mode === 'drink' && k.drinkTarget === 'milk'), 'milk drink');
}
