// Only the two contestants take direction. Keep the live room, its clock,
// furniture, door traffic and all the other cats running as usual.
let fight = null;
const fightingSpirit = 9;
const fightSides = [...document.querySelectorAll('.fightSide')];
function isFighter(c) {
  return !!fight && fight.pair.includes(c);
}

function beginFighter() {
  if (residents() < 2) return notify('上の「＋」で猫を2匹以上にしてください');
  const obstacles = [...furnitureObstacles(homeLayout, 0.1), { ...stepBlock, height: 1.63 }];
  fight = { pair: [], round: 0, paused, angle: 0, streak: 0, nextPass: t, obstacles };
  manual = false;
  drag = null;
  touches.clear();
  mark.visible = false;
  document.body.classList.add('fighting');
  $('fightBoard').hidden = $('leaveFighter').hidden = $('hideFighter').hidden = false;
  pause(false);
  nextFight(selected);
  $('hideFighter').focus({ preventScroll: true });
}

function endFighter() {
  const { pair, paused: wasPaused } = fight;
  if (fight.phase !== 'gather' && pair[0].partner === pair[1]) {
    if (pair[0].skirmish) stopSkirmish(pair[0]);
    else {
      cancelPair(pair[0]);
      act(pair[0], 'wait', 0.64);
    }
  }
  fight = null;
  $('fightPop').style.opacity = 0;
  document.body.classList.remove('fighting');
  $('fightBoard').hidden = $('leaveFighter').hidden = $('hideFighter').hidden = true;
  if (uiHidden) toggleUI();
  pause(wasPaused);
  $('fighter').focus({ preventScroll: true });
}

function nextFight(champion) {
  const opponents = cats.filter(c => c !== champion && isResident(c));
  // Prefer a nearby, unoccupied challenger. With just two, play a rematch.
  const cost = c => range(champion.p, c.p) + (free(c) ? 0 : 2) +
    (c.flight || c.place || tucked(c) || c.tube ? 3 : 0);
  const challenger = opponents.length === 1 ? opponents[0] :
    opponents.filter(c => !isFighter(c)).sort((a, b) => cost(a) - cost(b))[0];
  if (!challenger) return endFighter();
  const pair = [champion, challenger];
  // Keep the left name over the left cat, even when the newcomer arrives
  // from the opposite side of the room.
  const axis = yaw(champion.p, challenger.p);
  if (cos(axis - PI / 2 - fight.angle) < 0) pair.reverse();
  fight.angle = yaw(pair[0].p, pair[1].p) - PI / 2;
  Object.assign(fight, { pair, round: fight.round + 1, spirit: [],
    phase: 'gather', exchanges: 0, winner: null });
  $('fightRound').textContent = tr('第{0}戦', fight.round);
  for (const [i, c] of pair.entries()) {
    const side = fightSides[i];
    side.querySelector('.fightFace').replaceChildren(catBadge(c.coat, c));
    side.querySelector('strong').textContent = displayName(c);
    const meter = side.querySelector('.fightMeter');
    meter.setAttribute('aria-label', tr('{0}のやる気', displayName(c)));
    meter.setAttribute('aria-valuemax', fightingSpirit);
    setSpirit(i, fightingSpirit);
    c.queue = c.onPerch = null;
  }
  fightCue(tr('合流中'));
}

function fightCue(message) {
  if ($('fightCue').textContent !== message) $('fightCue').textContent = message;
}

// Offer a passing route only when a free cat is choosing its next activity.
// Never call a sleeper, take a toy away or reserve a spot in front of the lens.
function passFight(c) {
  if (t < fight.nextPass || fight.phase !== 'spar' || fight.pair[0].skirmish || cats.length > 12 || roomActivity !== 'normal' ||
      !socialCanAct(c) || !free(c) || c.flock || c.snuggleWith || rand() > 0.55) return false;
  const [a, b] = fight.pair;
  const center = a.p.clone().lerp(b.p, 0.5);
  const angle = fight.angle;
  const side = sin(yaw(center, c.p) - angle) > 0 ? -1 : 1;
  const front = cos(yaw(center, c.p) - angle) > 0;
  const path = ahead(center, angle, front ? 0.54 : -0.64);
  const goal = ahead(path, angle + side * PI / 2, 1.23);
  if (!valid(goal) || !clear(goal, 0.4, c) || !straightWalk(c.p, goal)) return false;
  fight.nextPass = t + rn(14, 26);
  go(c, goal);
  return true;
}

// A jump, a rim crossing or a tunnel exit must finish on its own clock.
function readyToFight(c) {
  if (c.flight || leaveTube(c)) return false;
  if (atShoji(c) && c.p.y > 0) {
    c.clawSite.afterLanding = null;
    return false;
  }
  if (tucked(c)) {
    exitDen(c);
    return false;
  }
  if (c.place) {
    disconnect(c);
    drop(c);
    return false;
  }
  if (c.partner || c.mode !== 'wait' || c.timer - (t - c.since) < 0.2) {
    disconnect(c);
    act(c, 'wait', 1);
  }
  return true;
}

// Leave room to hop apart after a hold. Try the current line first to
// avoid crossing through each other when changing places on a narrow floor.
function fightSpots(a, b) {
  const mid = a.p.clone().lerp(b.p, 0.5).setY(0);
  const axis = yaw(a.p, b.p), gap = 0.129 * (a.size + b.size);
  let best, score = -Infinity;
  for (let i = 0; i < 60; i++) {
    const center = i ? within(ahead(mid, i * 2.4, i * 0.033)) : mid;
    const angle = axis + (i % 5 - 2) * (i ? 0.24 : 0);
    const left = ahead(center, angle, -gap), right = ahead(center, angle, gap);
    if (!valid(left) || !valid(right) || !straightWalk(left, right)) continue;
    const space = min(nearestCatDist(left, a, b), nearestCatDist(right, a, b), nearestCatDist(center, a, b));
    const clearExit = valid(ahead(center, angle, -0.44)) && valid(ahead(center, angle, 0.44));
    const value = min(space, 0.55) * 4 + (clearExit ? 0.5 : 0) - range(mid, center) -
      (straightWalk(a.p, left) && straightWalk(b.p, right) ? 0 : 1);
    if (value > score) {
      best = [left, right];
      score = value;
      if (!i && value >= 2.7) break;
    }
  }
  return best ?? meetingSpots(a, b, 'spar');
}

function approachFight() {
  const [a, b] = fight.pair;
  const goals = fightSpots(a, b);
  if (!goals) return;
  fight.angle = fightAngle(...goals);
  fight.phase = 'meet';
  fight.since = t;
  fight.planted = false;
  a.partner = b;
  b.partner = a;
  a.lead = rand() < 0.5;
  b.lead = !a.lead;
  for (const [i, c] of fight.pair.entries()) {
    c.social = 'spar';
    c.sparPaw = choosePaw(c, 0);
    go(c, goals[i], 'meet');
  }
}

function settleFight(a, b) {
  // In a crowd the exact meeting marks can stay occupied indefinitely.
  // Once the paws are in range, plant the feet here and turn in place.
  if (fight.planted || t - fight.since < 1.2) return;
  const reach = 0.258 * (a.size + b.size);
  if (abs(range(a.p, b.p) - reach) > 0.034 || !straightWalk(a.p, b.p)) return;
  if (range(a.p, a.goal) < 0.02 && range(b.p, b.goal) < 0.02) return;
  fight.planted = true;
  fight.angle = fightAngle(a.p, b.p);
  for (const c of fight.pair) {
    c.goal.copy(c.p);
    c.speed = c.stuck = 0;
  }
}

function setSpirit(index, value) {
  fight.spirit[index] = value;
  const meter = fightSides[index].querySelector('.fightMeter');
  meter.setAttribute('aria-valuenow', value);
  meter.firstElementChild.style.transform = 'scaleX(' + value / fightingSpirit + ')';
}

function scoreFight(defender) {
  if (fight.winner) return;
  fight.impact = { cat: fight.pair[defender], at: t };
  setSpirit(defender, fight.spirit[defender] - 1);
  if (!fight.spirit[defender]) fight.winner = fight.pair[1 - defender];
}

function showFightImpact() {
  const pop = $('fightPop');
  const impact = fight.impact;
  if (!impact) return;
  const u = (t - impact.at) / 0.16;
  if (u >= 1) {
    pop.style.opacity = 0;
    fight.impact = null;
    return;
  }
  const c = impact.cat;
  const point = c.skirmish?.phase === 'chase' && !c.skirmish.guarded ? V(0, 0.247, -0.153) : c.head.clone();
  point.multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
  point.y += 0.105;
  point.project(camera);
  pop.style.left = (point.x + 1) * 50 + '%';
  pop.style.top = (1 - point.y) * 50 + '%';
  pop.style.transform = 'translate(-50%, -100%) scale(' + (0.65 + 0.55 * u) + ')';
  pop.style.opacity = 1 - u * u;
}

function finishFight() {
  const { winner, pair } = fight;
  const loser = pair.find(c => c !== winner);
  fight.phase = 'result';
  fight.since = t;
  fight.streak = fight.lastWinner === winner ? fight.streak + 1 : 1;
  fight.lastWinner = winner;
  fightCue(fight.streak > 1 ? tr('{0}、{1}連勝！', displayName(winner), fight.streak) :
    tr('{0}の勝ち！', displayName(winner)));
  cancelPair(winner);
  act(winner, 'sit', 2.7);
  go(loser, choose(loser, 1.25, yaw(winner.p, loser.p)), 'sprint');
}

// Advance once per simulation step, before either cat's normal end-of-action
// handling. A staged bout never calls the room's affinity penalty for a spat.
function stepFighter() {
  const [a, b] = fight.pair;
  if (fight.phase === 'result') {
    if (t - fight.since > 2.35) nextFight(fight.winner);
    return;
  }
  if (fight.phase === 'gather') {
    if (fight.pair.map(readyToFight).every(Boolean)) approachFight();
    return;
  }
  if (a.partner !== b || b.partner !== a || (a.mode !== b.mode && !a.skirmish) ||
      (fight.phase === 'meet' && t - fight.since > 7)) {
    if (fight.winner) return finishFight();
    fight.phase = 'gather';
    fightCue(tr('合流中'));
    return;
  }
  if (fight.phase === 'meet') return settleFight(a, b);
  if (a.skirmish) {
    const move = a.skirmish;
    if (move.contact && !move.counted) {
      move.counted = true;
      if (!move.sidestep) scoreFight(move.attacker === a ? 1 : 0);
    }
    fightCue(tr(sparCue(a)));
    if (fight.winner && !move.attacker.flight && t - move.contact > 0.18) return finishFight();
    return;
  }
  const age = t - a.since;
  if (a.wrestle) {
    const hold = a.wrestle;
    hold.scored ??= 0;
    while (hold.scored < hold.hits.length && t - hold.start >= hold.hits[hold.scored].at) {
      scoreFight(hold.hits[hold.scored++].lead === a.lead ? 0 : 1);
    }
  } else if (a.sparPlan) {
    const { beats } = a.sparPlan;
    while (fight.hit < beats.length && age >= beats[fight.hit].at) {
      const beat = beats[fight.hit++];
      if (!beat.dodge && !beat.tease) scoreFight(beat.lead === a.lead ? 1 : 0);
      if (fight.winner) {
        beats.length = fight.hit;
        a.timer = b.timer = a.sparPlan.duration = beat.at + (a.sparPlan.style === 'boxing' ? 0.53 : 0.3);
      }
    }
  }
  fightCue(tr(sparCue(a)));
  if (fight.winner && age > a.timer) finishFight();
}

// Test the sightline against furniture, never against passing cats. On a
// narrow screen the existing room cutaway lets us pull back past a wall.
function fightRise(center, angle, dist) {
  let rise = 0.16;
  const x = sin(angle), z = cos(angle);
  for (let d = 0.16; d < dist * cos(rise) + 0.08; d += 0.08) {
    const p = { x: center.x + x * d, z: center.z + z * d };
    if (!insidePatch(p, roomSize)) {
      if (dist < 2.5) rise = max(rise, Math.acos(cl((d - 0.18) / dist)));
      break;
    }
    for (const box of fight.obstacles) {
      if (insidePatch(p, box)) rise = max(rise, min(atan2(box.height, d), Math.acos(cl((d - 0.16) / dist))));
    }
  }
  return rise;
}

function fightDistance(gap, aspect) {
  const margin = mix(0.81, 1.02, sm(0.45, 1.25, aspect));
  return max(1.45, (gap + margin) / (2 * Math.tan(camera.fov * PI / 360) * aspect));
}

function fightAngle(left, right) {
  const side = yaw(left, right) - PI / 2;
  const center = left.clone().lerp(right, 0.5);
  // Look slightly past the shoulder, from the side with the clearest view.
  const dist = fightDistance(0.55, camera.aspect);
  let best, cost = Infinity;
  for (const offset of [0.16, -0.16, 0.38, -0.38, 0.58, -0.58]) {
    const value = fightRise(center, side + offset, dist) + 0.09 * abs(offset);
    if (value < cost) {
      best = side + offset;
      cost = value;
    }
  }
  return best;
}

function fightView(aspect) {
  const [left, right] = fight.pair;
  const hold = left.wrestle, move = left.skirmish;
  if (move?.arc && move.step) {
    // Look across the middle of the arc. Rotating in lockstep with the
    // walker would hide the change in bearing on the floor.
    fight.angle = yaw(move.origin, move.watcher.p) + move.arc / 2 + (move.runner === left ? -1 : 1) * PI / 2;
  } else if (move?.phase === 'chase' || move?.phase === 'close') {
    fight.angle = yaw(left.p, right.p) - PI / 2;
  } else if (move) {
    const runnerGoal = move.spot?.top ?? move.away;
    const watcherGoal = move.watch ?? move.watcher.p;
    fight.angle = yaw(runnerGoal, watcherGoal) + (move.runner === left ? -1 : 1) * (PI / 2 - (move.spot ? 0.32 : 0));
  }
  const a = fight.angle;
  const gap = range(left.p, right.p);
  const focus = left.p.clone().lerp(right.p, 0.5);
  let dist = fightDistance(gap, aspect);
  if (fight.phase === 'result') {
    focus.lerp(fight.winner.p, sm(0, 1, t - fight.since));
    dist = fightDistance(0.5, aspect);
  } else if (move) {
    const height = move.spot?.top.y ?? 0.38;
    const walking = move.step || move.advance;
    // When both cats travel the same way, let them move across the
    // frame a little. A narrow view needs the midpoint to fit both cats.
    if (walking && move.standoff) {
      const mark = move.origin.clone().lerp(move.away, 0.14);
      focus.lerp(mark, 0.5 * sm(0.86, 1.55, aspect) * sm(0, 0.68, t - move.start));
    }
    const room = walking ? 0.22 : move.phase === 'attack' ? 1 - sm(0.38, 0.98, t - move.launched) :
      move.phase === 'chase' || move.phase === 'close' || move.phase === 'counter' ? 0 : 1;
    const span = max(gap, room * range(move.spot?.top ?? move.away, move.watch ?? move.watcher.p));
    dist = max(fightDistance(span, aspect), 1.52 + 1.65 * height * room, 1.25 + gap);
    focus.y += 0.09 * room;
  } else if (hold) {
    // Don't pump the zoom with each kick. Allow room for the landing.
    const space = hold.style === 'tumble' ? 0.81 : 0.48 + 0.3 *
      sm(hold.lastKick - 0.2, hold.lastKick + 0.3, t - hold.start - hold.delay - (hold.pause ?? 0));
    dist = fightDistance(space, aspect);
  } else if (fight.phase !== 'spar') {
    dist = max(dist, 1.4 + gap, 1.5 + abs(left.p.y - right.p.y) * 2);
  }
  const rise = max(fightRise(focus, a, dist), move?.step?.side ? 0.53 : 0,
    hold ? (hold.style === 'tumble' ? 0.68 : 0.5) : 0.16 + 0.23 * sm(0.7, 2.2, gap),
    sm(12, 60, cats.length) * 0.72);
  focus.y += hold ? 0.19 : 0.225;
  if (left.sparPlan?.style === 'boxing') {
    const up = hold ? left.grip?.stand : sparStance(left, t - left.since, left.sparPlan.duration)?.lift;
    if (up) {
      focus.y += (hold ? 0.108 : 0.069) * up;
      dist = max(dist, 1.45 + 0.14 * up);
    }
  }
  return { focus, a, dist, rise };
}
