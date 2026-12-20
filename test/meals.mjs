// Run the room clock through real button drops, including the period
// when the selected cat would normally ignore autonomous invitations.
export function checkSharedMeals() {
  const [a, b, third] = cats;
  const center = V(0, 0, 0.2), dt = 1 / 60;
  function check(ok, what) {
    if (!ok) throw Error(what + ' at ' + t.toFixed(2) + ' ' + cats.map(c => c.mode).join('/'));
  }
  function step() {
    update(dt);
    for (const c of cats) pose(c, dt);
  }
  function until(done, seconds, what) {
    for (let i = 0; i < seconds * 60 && !done(); i++) step();
    check(done(), what);
  }
  function serve(meal, affinity, n = 2, angle = TAU / n) {
    seed = 410;
    for (const drop of [foodDrop, milkDrop]) if (drop.dish.visible) finishMeal(drop, true);
    cats = [a, b, third].slice(0, n);
    count(n, false);
    select(b);
    for (const [i, c] of cats.entries()) {
      disconnect(c);
      resetSlip(c);
      resetSocial(c);
      c.place = c.flight = c.ground = null;
      c.p.copy(ahead(center, i * angle + 0.55, 0.88 + 0.16 * i));
      c.dir = c.heading = c.root.rotation.y = yaw(c.p, center);
      c.speed = c.actual = c.recline = c.curl = 0;
      c.needs.hunger = 0.44;
      act(c, 'wait', 9);
      for (const o of cats) if (c !== o) setAffinity(c, o, affinity);
    }
    socialScanAt = -1;
    doAction(meal === foodDrop ? 'feed' : 'milk');
    meal.dish.position.x = center.x;
    meal.dish.position.z = center.z;
    until(() => {
      if (!meal.active) return true;
      check(cats.every(c => !mealOf(c) && !c.flock?.meal), 'approached before landing');
      return false;
    }, 2, 'dish never landed');
  }

  function dispute(meal, kind) {
    const first = meal.owner;
    until(() => first.mode === meal.mode, 5, 'no diner at rim');
    const place = first.p.clone();
    until(() => {
      check(!cats.some(c => ['meet', 'spar'].includes(c.mode)), 'left meal to square up');
      return first.foodFight;
    }, 4, 'no dispute at dish');
    const fight = first.foodFight, { winner, loser, paw } = fight;
    check(fight.kind === kind && loser.foodFight === winner.foodFight, 'wrong dispute ' + fight.kind);
    check(socialLabel(b)?.includes(meal === foodDrop ? 'おやつ' : 'ミルク'), 'wrong dispute label');
    const remaining = meal.left;
    const forepaw = (c, side) => c.root.localToWorld(
      V(side * 0.044, 0.016, 0.137).applyMatrix4(c.m[side > 0 ? 13 : 9]));
    const head = c => c.root.localToWorld(V().applyMatrix4(c.m[39]));
    let entry, bristled = false, contact = Infinity, shoulders = Infinity, firstShift, secondShift;
    until(() => {
      if (!first.foodFight) return true;
      const h = head(first), other = head(first.partner);
      if (!entry && max(h.y, other.y) < 0.15 && h.distanceTo(other) < 0.16 &&
          max(range(h, center), range(other, center)) < 0.115) {
        check(range(first.p, place) < 0.015, 'diner moved away before intrusion');
        entry = [winner.p.clone(), loser.p.clone()];
      }
      if (entry) {
        if (first.furUniforms.bristle.value > 0.5 && h.y > 0.18) bristled = true;
        const pad = forepaw(winner, paw);
        contact = min(contact, pad.distanceTo(head(loser)));
        shoulders = min(shoulders, range(worldFoot(a, 0, 0.115), worldFoot(b, 0, 0.115)));
        if (range(winner.p, entry[0]) > 0.01) firstShift ??= t;
        if (range(loser.p, entry[1]) > 0.01) secondShift ??= t;
      }
      for (const c of cats) for (const side of [-1, 1]) {
        const pad = forepaw(c, side);
        check(pad.y > 0.05 || range(pad, center) > 0.095, 'planted a paw in the dish');
      }
      check(meal.left === remaining, 'ate during dispute');
      return false;
    }, 2, 'unresolved dispute');
    check(entry && bristled, 'no close intrusion and warning');
    if (kind === 'swat') check(contact > 0.04 && contact < 0.083, 'missed cheek ' + contact);
    if (kind === 'hiss') check(contact > 0.15, 'unwanted swipe');
    if (kind === 'push') {
      check(shoulders < 0.155 && firstShift < secondShift, 'no shoulder contact before recoil');
      check(range(winner.p, entry[0]) > 0.1 && range(loser.p, entry[1]) > 0.16, 'no displacement');
    }
    check(!a.partner && !b.partner && !a.foodFight && !b.foodFight, 'pair still linked');
    check(winner.mode === meal.mode && loser.mode === 'flee', 'did not resume at bowl');
    check(meal.exclusive && meal.owner === winner && range(winner.p, center) < 0.34 * winner.size, 'wrong owner');
    check(remaining > 0 && remaining - meal.left <= dt / meal.seconds + 1e-8, 'portion lost');
  }

  for (const meal of [milkDrop, foodDrop]) {
    serve(meal, 0.85, 3);
    until(() => cats.every(c => c.mode === meal.mode && t - c.since > 0.9), 6, 'missing third diner');
    const heads = cats.map(c => c.root.localToWorld(V().applyMatrix4(c.m[39])));
    for (const [i, c] of cats.entries()) {
      check(range(c.p, center) < 0.35 * c.size && abs(ang(c.dir - yaw(c.p, center))) < 0.1, 'missed rim');
      check(range(heads[i], heads[(i + 1) % 3]) > 0.1, 'crowded heads');
      check(mealOf(c) === meal && socialLabel(c)?.includes('仲良く'), 'missing sharing label');
    }
    status();
    check($('state').textContent === socialLabel(b), 'status hid sharing');
    const left = meal.left;
    step();
    check(abs(left - meal.left - 1.84 * dt / meal.seconds) < 1e-8, 'wrong shared portion');
    until(() => !meal.dish.visible, 4, 'shared meal unfinished');
    check(cats.every(c => c.mode === 'wash' && !c.drinkTarget && !c.flock), 'meal cleanup');
    check(catAffinity(a, b) > 0.85 && catAffinity(b, third) > 0.85, 'missing bond');

    serve(meal, 0);
    const first = meal.owner, other = first === a ? b : a;
    first.needs.hunger = 0.99;
    other.needs.hunger = 0.34;
    dispute(meal, 'hiss');
    check(first.mode === meal.mode && socialLabel(first)?.includes('独り占め'), 'no exclusive diner');
    until(() => {
      if (!meal.dish.visible) return true;
      check(meal.owner === first && !first.partner && !other.flock?.meal, 'second challenge');
      return false;
    }, 7, 'guarded meal unfinished');

    serve(meal, -0.85);
    dispute(meal, 'swat');
    until(() => !meal.dish.visible, 6, 'remaining portion unfinished');

    serve(meal, -0.85, 2, meal === milkDrop ? 0.8 : -0.8);
    const diner = meal.owner;
    diner.needs.hunger = 0.19;
    (diner === a ? b : a).needs.hunger = 0.94;
    dispute(meal, 'push');
    check(meal.owner !== diner, 'intruder failed to displace first diner');
    until(() => !meal.dish.visible, 6, 'remaining portion unfinished');
  }

  serve(foodDrop, 0);
  const incumbent = foodOwner, visitor = a === incumbent ? b : a;
  incumbent.needs.hunger = 0.1;
  visitor.needs.hunger = 1;
  until(() => incumbent.mode === 'flee', 6, 'hungry visitor never took over');
  check(foodOwner === visitor && foodDrop.exclusive && !visitor.partner, 'no takeover');
  until(() => visitor.mode === 'eat', 4, 'new owner never ate');

  serve(milkDrop, 0.8);
  until(() => a.mode === 'drink' && b.mode === 'drink', 6, 'no milk to hand over');
  select(milkOwner);
  doAction('walk', V(1.4, 0, 0.1));
  check(milkOwner && milkOwner !== selected && milkOwner.mode === 'drink' && selected.guided, 'recall lost dish');
  until(() => !milk.visible, 6, 'second cat never finished');

  serve(foodDrop, -0.9);
  until(() => a.foodFight, 7, 'no dispute to interrupt');
  // Opening the viewer while the room's own pair is in mid-dispute
  // must restore both the live plan and the half-eaten portion.
  const waiting = foodOwner, live = a.foodFight, left = foodLeft;
  const dish = () => JSON.stringify(propFrame([food, foodAO, bits]));
  const before = dish();
  beginReview('treat');
  seekReview(192);
  showReview(0);
  endReview();
  check(a.foodFight === live && b.foodFight === live && foodOwner === waiting, 'viewer broke live dispute');
  check(foodLeft === left && dish() === before, 'viewer changed live dish');
  select(waiting);
  doAction('walk', V(-1, 0, 0.1));
  check(waiting.guided && foodOwner !== waiting && !a.foodFight && !b.foodFight, 'interrupted pair');
  until(() => !food.visible, 9, 'other cat did not finish the disputed treat');

  serve(milkDrop, -0.9);
  until(() => a.foodFight?.kind === 'swat', 7, 'no fight to interrupt');
  doAction('feed');
  check(a.foodFight && b.foodFight && milk.visible, 'other dish interrupted dispute');
  doAction('milk');
  check(cats.every(c => !c.partner && !c.foodFight && !c.drinkTarget && !c.sparPlan), 'stale dispute');
  check(milkDrop.active && foodDrop.active && !milkOwner && !foodOwner, 'replacement mixed dishes');
}
