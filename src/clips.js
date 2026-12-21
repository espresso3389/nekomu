// Short, repeatable situations for the motion viewer. Use the room's own
// actions and contacts. The duration only limits how many frames we keep.
const motionClips = {
  tower:   { seconds: 6.4, angle: -1.29, distance: 2.25 },
  steps:   { seconds: 5.35, angle: 1.26, distance: 2.22 },
  bed:     { seconds: 4.15, angle: 0.29, elevation: 0.42, distance: 1.82 },
  leapOver:   { seconds: 3.05, pair: true, hz: 120, elevation: 0.19, distance: 2.14 },
  nudgeAside: { seconds: 8.8, pair: true, angle: 0.32, elevation: 0.72, distance: 1.96 },
  idle:    { seconds: 11, angle: -1.03, elevation: 0.14, distance: 1.12, focus: V(0, 0.205, 0) },
  sit:     { seconds: 5.2, angle: -1.12, elevation: 0.19, distance: 1.36 },
  loaf:    { seconds: 6.6, angle: 0.29, elevation: 0.35, distance: 1.4, focus: V(0, 0.086, 0.16) },
  sideSit: { seconds: 4, angle: 0.32, elevation: 0.4, distance: 1.05 },
  listen:  { seconds: 7.4, angle: 0.42, elevation: 0.41 },
  roll:    { seconds: 10.5, angle: 1.18, elevation: 0.94, distance: 1.38 },
  nap:     { seconds: 13.4, angle: 2.12, elevation: 0.34, distance: 1.54 },
  stretch: { seconds: 4.8, angle: 1.16, distance: 1.36 },
  tail:    { seconds: 4.8, angle: 2.17, distance: 1.52 },
  stare:   { seconds: 3.3, angle: -0.31 },
  flehmen: { seconds: 4.2, angle: 0.48, elevation: 0.17, distance: 1.19 },
  eat:     { seconds: 3.7, angle: 0.88 },
  drink:   { seconds: 4.2, angle: 1.23, elevation: 0.19, distance: 1.04 },
  box:     { seconds: 3.95 + BOX_OUT, angle: -0.47, elevation: 0.48, distance: 1.63 },
  claw:    { seconds: 4.9, angle: -0.18, distance: 1.44 },
  litter:  { seconds: LITTER_TOTAL, angle: 2.1, elevation: 0.45, distance: 1.66 },
  rub:     { seconds: 6, angle: 0.09, elevation: 1.03, distance: 1.83 },
  rain:    { seconds: 5.55, angle: 1.83, elevation: 0.16, distance: 1.49 },
  bird:    { seconds: 7, angle: 1.12, elevation: 0.23, distance: 3.31 },
  thunder: { seconds: 3.5, angle: 0.92, elevation: 0.34 },
  ball:    { seconds: 2.55, angle: -0.17, distance: 1.8 },
  mouse:   { seconds: 2.8, angle: -0.24, elevation: 0.59, distance: 2.09 },
  punch:   { seconds: 6.4, angle: 0.25 },
  knock:   { seconds: 2.18, elevation: 0.45, distance: 1.51 },
  bump:    { seconds: 2.18, elevation: 0.45, distance: 1.51 },
  bonk:    { seconds: 3.86, pair: true, elevation: 0.21, distance: 1.64 },
  shoji:   { hz: 120, angle: 0.74, elevation: 0.19 },
  flick:   { seconds: 6, angle: -0.62, distance: 1.48 },
  wand:    { seconds: 6.55, angle: -0.72, distance: 1.46 },
  pet:     { seconds: 7.15, angle: 0.58, distance: 1.31 },
  carry:   { seconds: 5.85, angle: 0.9, elevation: 0.24, distance: 1.39 },
  hug:     { seconds: 5, angle: 0.77, elevation: 0.64 },
  groom:      { seconds: 4.4, pair: true, elevation: 0.42 },
  snuggle:    { seconds: 4, pair: true, elevation: 1.32, distance: 1.43 },
  sitSnuggle: { seconds: 5.2, pair: true, elevation: 0.28, angle: 0.26, distance: 1.32 },
  sitPlay:    { seconds: 5.6, pair: true, elevation: 0.26, angle: 0.24, distance: 1.38 },
  tease:   { seconds: 2.7, pair: true, elevation: 0.88, distance: 1.66 },
  burst:   { seconds: 4.55, pair: true, tactic: 'burst', elevation: 0.68, distance: 1.65 },
  tiptoe:  { seconds: 3.2, pair: true, tactic: 'tiptoe', elevation: 0.64, distance: 1.68 },
  spat:    { seconds: 18, pair: true, elevation: 0.72, distance: 1.8 },
  pursue:  { seconds: 3, pair: true, elevation: 0.62, distance: 1.96 },
  tug:     { seconds: tugDuration + tugRecovery, pair: true, elevation: 0.49, distance: 1.72 },
  treat:   { seconds: 3.15, pair: true, elevation: 0.31, distance: 1.35, hz: 120, focus: V(0, 0.17, 0) },
  spar:    { seconds: sparDuration, pair: true, elevation: 0.3, angle: -0.24, distance: 1.98, focus: V(0, 0.34, 0), hz: 120 },
  wrestle: { seconds: sparDuration + wrestleDuration, pair: true, elevation: 0.83, distance: 1.52, trim: 1.75, hz: 120 },
};
let clipWindow, clipSparrow, clipDrop, clipPlushShadow;
function windowForClips() {
  if (clipWindow) return;
  clipWindow = group();
  clipSparrow = makeSparrow(clipWindow);
  const glass = mat(0x9cc7c6, { transparent: true, opacity: 0.21, depthWrite: false });
  box(clipWindow, glass, -1, 0.7 + pane.bottom, pane.z, 3, 1.4, 0.004, 0, false);
  box(clipWindow, trim, -1, pane.bottom - 0.03, pane.z, 3.16, 0.06, 0.09, 0.004);
  clipDrop = oval(clipWindow, 0x7db0cd, 0, 0, 0, 0.012, 0.025, 0.009, false);
}

// The same rigid objects that the paws aim at must follow the scrubber.
// Restore their original transforms on switching clips, even when paused.
function propFrame(objects) {
  return objects.map((o) => [o.position.clone(), o.quaternion.clone(), o.scale.clone(), o.material?.opacity, o.visible]);
}
function applyProps(objects, frame) {
  objects.forEach((o, i) => {
    const [p, q, scale, opacity, visible] = frame[i];
    o.visible = visible;
    o.position.copy(p);
    o.quaternion.copy(q);
    o.scale.copy(scale);
    if (opacity != null) o.material.opacity = opacity;
  });
}

function tunnelClip(action) {
  if (action === 'snug' || action === 'squeeze') return {
    action, nest: true, pair: true, trio: action === 'squeeze', seconds: action === 'snug' ? 7.8 : 12.68,
    angle: 0.15, elevation: 0.074, distance: 1.66, focus: V(0, 0.269, 0.31),
  };
  if (action === 'pop') return { action, seconds: 7.36, angle: 0.64, elevation: 0.27, distance: 2.26,
    focus: V(0, 0.37, 0) };
  const pair = tubePairs.includes(action), top = action === 'top';
  const tail = action === 'rest' || action === 'tease' || action === 'duo';
  return { action, pair, seconds: { run: 2.77, roll: 2.66, top: 5.3, rest: 5.32, ambush: 4.37, meet: 5.62, tease: 4.93, duo: 6.05 }[action],
    angle: tail ? 2.36 : top ? 0.77 : 0.99, elevation: top ? 0.34 : 0.24,
    distance: top ? 2.3 : 2.98, focus: V(0, top ? 0.42 : 0.225, 0) };
}

// Share geometry and textures only. Scrubbing the clip must never change
// the household's reservations, spring motion or furniture transforms.
function stageTunnel(stage, clip, a, b, place) {
  const rig = tunnelRig(playTunnel.g.clone());
  const root = stage.remove = rig.g;
  stage.roots = [root];
  scene.add(root);
  fitTunnel(rig, [0, 0, 0]);
  if (clip.action === 'top') {
    place(a, 0.76, 0, -PI / 2);
    mountTube(a, rig);
  } else {
    place(a, 0, -tunnelGate, 0);
    if (clip.nest) {
      place(b, 0, tunnelGate, PI);
      if (clip.trio) place(cats[2], 0.37, -1.14, 0);
    } else if (clip.action === 'duo') place(b, -1.39, 0, PI / 2);
    else if (b) place(b, -0.4, clip.action === 'tease' ? -1 : 1, PI / 2);
    seekTunnel(a, clip.action, rig, b);
    a.tube.look = 0.73;
    a.tube.speed = 1;
    if (clip.nest) {
      a.tube.linger = 16;
      if (clip.trio) arriveTube(cats[2]);
    } else if (clip.action === 'pop') {
      a.tube.linger = 4.04;
      a.tube.side = 1;
      a.tube.doubleTake = true;
    } else a.tube.linger = clip.action === 'duo' ? 8 : clip.action === 'rest' ? 1.95 : 1.42;
    if (a.tube.friend) {
      b.p.copy(b.goal);
      b.dir = b.root.rotation.y = b.heading = a.tube.watchDir;
      arriveTube(b);
    }
    arriveTube(a);
  }
  const springs = [];
  stage.after = dt => {
    springTube(rig, dt);
    springs.push([rig.turn, rig.dent]);
  };
  stage.show = index => poseTube(rig, ...springs[index]);
}

function bonkClip(action) {
  if (action === 'ball') return { prop: action, seconds: 2.05, angle: -1.16, elevation: 0.23, distance: 1.78 };
  const chase = action === 'chase';
  return { ...motionClips.bonk, chase, prop: chase ? 'frame' : action, seconds: chase ? 6.24 : motionClips.bonk.seconds };
}

function shojiClip(action) {
  const views = {
    climb: { seconds: 3.04, distance: 1.86, focus: V(-0.15, 0.39, 0.11) },
    jump:  { seconds: 2.68, distance: 2.68, focus: V(-0.15, 0.61, 0.11) },
    face:  { distance: 1.48, focus: V(-0.15, 0.295, 0.11), angle: 0.44, elevation: 0.24 },
    punch: { distance: 2.08, focus: V(-0.15, 0.28, 0.19), angle: 0.99, elevation: 0.31 },
  };
  return { ...motionClips.shoji, ...views[action], action };
}

// The household may have no shoji, or a partially mended one. Build the
// same joinery on a separate stage, sharing neither the sheets nor masks.
let clipHall;
function stageShoji(stage, clip, cat, place) {
  if (!clipHall) {
    const root = group(), panels = [];
    const doors = hallShoji(root, roomSizes.wide, panels);
    doors.rotation.y = PI / 2;
    doors.position.set(-0.37, 0, panels[1].sheet.parent.position.x);
    const mats = floor.clone(false);
    mats.material = floor.material.clone();
    fitFloor(mats, roomSizes.standard, 'tatami');
    mats.position.x = roomSizes.standard.width / 2 - 0.37;
    mats.visible = true;
    root.add(mats);
    clipHall = { root, panel: panels[1] };
  }
  const { root, panel } = clipHall;
  jumpFloor.visible = false;
  root.visible = true;
  stage.roots = [root];
  stage.shojiPanel = panel;
  const cell = shojiCell(panel, clip.action === 'punch' ? 0 : 1, 0);
  place(cat, cell.x + 0.32 * min(1, cat.size), cell.z, -PI / 2);
  seekShoji(cat, clip.action);
  const { stand, pass } = cat.clawSite;
  if (pass) {
    cat.p.copy(stand);
    cat.dir = cat.lastDir = cat.root.rotation.y = pass.direction > 0 ? 0 : PI;
  }
  faceClaws(cat);
  if (pass || clip.action === 'face') clip.seconds = cat.timer + 0.65;
  // Only record the tear times. Restore the paper and the scattered
  // pieces analytically, including when seeking back before first contact.
  stage.show = frame => {
    let redraw = false;
    for (const hole of panel.holes) {
      const age = (frame + 1 - Math.round(hole.at * clip.hz)) / clip.hz;
      if (showShojiTear(panel, hole, age)) redraw = true;
    }
    if (redraw) drawShoji(panel);
  };
  stage.dispose = () => clearShojiTears(panel);
}

function treatClip(action) {
  const clip = { ...motionClips.treat, action };
  const drinking = action === 'milk' || action === 'milkTrio';
  if (drinking || action === 'share' || action === 'trio') {
    const trio = action === 'trio' || action === 'milkTrio';
    // Include the first face wash after the last bite or lap.
    const seconds = (trio ? 4.1 : 4.55) + (drinking ? 0.55 : 0);
    return { ...clip, share: true, trio, drinking, seconds,
      elevation: trio ? 0.85 : 0.48, distance: trio ? 1.82 : 1.47 };
  }
  return action === 'push' ? { ...clip, elevation: 0.52, angle: 0.18, focus: V(0, 0.16, -0.15) } : clip;
}

// Start with one cat already eating. Use the room's own approach,
// shared portion and contact motions, with the cast and outcome fixed.
function stageTreat(stage, clip, a, b, place) {
  const meal = clip.drinking ? milkDrop : foodDrop;
  const { dish, owner, active, exclusive, left, sharing } = meal;
  stage.restore = () => Object.assign(meal, { owner, active, exclusive, left, sharing });
  Object.assign(meal, { owner: a, active: false, exclusive: false, sharing: 0 });
  fillDish(meal);
  dish.position.set(0, 0, 0);
  dish.rotation.y = 0;
  setDishHeight(meal, 1);
  if (clip.drinking) a.drinkTarget = 'milk';
  stage.after = dt => stepMeal(meal, dt);
  if (clip.share) {
    // Leave a gap towards the camera. A third diner approaches from the
    // far side a little later, with its own place at the rim.
    const angle = clip.trio ? PI / 3 : TAU / 3;
    const seat = ahead(dish.position, -angle, 0.31 * a.size);
    place(a, seat.x, seat.z, PI - angle, meal.mode);
    for (const [i, guest] of cats.slice(1).entries()) {
      const dir = i ? PI : angle;
      const rim = ahead(dish.position, dir, 0.323 * guest.size);
      const start = ahead(rim, dir, i ? 0.64 : 0.34);
      place(guest, start.x, start.z, dir - PI, 'walk');
      approachMeal(guest, meal, rim);
    }
    return;
  }
  const angle = clip.action === 'push' ? PI - 0.39 : clip.action === 'hiss' ? 2.06 : PI / 2;
  const seat = ahead(food.position, -angle, 0.3 * a.size);
  const rim = ahead(food.position, angle, 0.318 * b.size);
  const approach = ahead(rim, angle, 0.52);
  place(a, seat.x, seat.z, PI - angle, 'eat');
  place(b, approach.x, approach.z, angle - PI, 'walk');
  go(b, rim);
  stage.before = () => {
    if (foodDrop.exclusive || range(b.p, rim) > 0.19) return;
    contestMeal(foodDrop, b, a, rim, clip.action);
    const plan = a.foodFight;
    if (plan.kind === 'swat') review.impacts = [Math.round((t + plan.entry + plan.retreat.start) * clip.hz) - 1];
  };
}

function treatPhase(c) {
  if (review.clip.share) {
    if (c.mode === 'wash') return '毛づくろい';
    const diners = cats.filter(cat => cat.mode === c.mode).length;
    if (review.clip.drinking) return diners === 3 ? '3匹でミルク' : diners === 2 ? '2匹でミルク' : 'ミルクをぺろぺろ';
    return diners === 3 ? '3匹で食べる' : diners === 2 ? '仲良く食べる' : 'おやつを食べる';
  }
  const plan = c.foodFight;
  if (!plan) return foodDrop.exclusive ? 'おやつを独り占め' : 'おやつを食べる';
  const beat = t - plan.start - plan.entry;
  if (beat < 0.03) return '鼻先に割り込む';
  if (beat > 0.57) return 'おやつを独り占め';
  if (plan.kind === 'swat') return '猫パンチ';
  if (plan.kind === 'push') return '肩で押しのける';
  return '威嚇中…';
}

function fightClip(prank) {
  if (prank === 'spar') return motionClips.spar;
  const clip = { prank, pair: true, hz: 120, elevation: 0.32 };
  if (prank.startsWith('snatch')) {
    const snatch = prank === 'snatch' ? 'rear' : ['snatchFront', 'snatchCounter'].includes(prank) ? 'front' : 'side';
    const outcome = prank === 'snatchDodge' ? 'dodge' : prank === 'snatchCounter' ? 'counter' : 'take';
    return { ...clip, snatch, outcome, seconds: 3.22, distance: 2.06, angle: snatch === 'front' ? 0.57 : 1.07, elevation: 0.53 };
  }
  const sofa = prank === 'sofa', spring = prank === 'spring', above = prank === 'swoop';
  const spot = sofa ? spots[0] : spring ? platforms[1] : lookout;
  const focus = spot.top.clone().lerp(spot.base, 0.5);
  focus.y += 0.155;
  if (sofa) focus.lerp(spots[1].top.clone().lerp(spots[1].base, 0.5), 0.5);
  return { ...clip, spot, focus, seconds: above ? 5.8 : spring ? 2.75 : sofa ? 5.6 : 6.9,
    distance: sofa ? 3.02 : spring ? 2.91 : 3.84,
    angle: yaw(spot.top, spot.base) + (sofa ? 0.35 : above ? 0.9 : -0.8) };
}

// Borrow just the transforms used by each demonstration. Local clocks,
// owners and velocities are restored as soon as the recording is complete.
function stageClip(stage, kind, clip, a, b, place) {
  function use(roots, parts = []) {
    stage.roots = roots;
    stage.objects = roots.concat(parts);
    stage.original = propFrame(stage.objects);
    for (const o of roots) o.visible = true;
  }
  const side = PI / 2;
  const duration = clip.seconds;
  function furniture(o) {
    const copy = o.clone();
    scene.add(copy);
    use([copy]);
    stage.remove = copy;
    return copy;
  }
  place(a, 0, 0, 0, kind === 'idle' ? 'sit' : 'wait');
  if (clip.prop === 'ball') kind = 'ball';
  if (clip.snatch) kind = 'snatch';
  else if (clip.prank) {
    const { spot, prank } = clip, above = prank === 'swoop', sofa = prank === 'sofa';
    furniture(sofa ? sofaGroup : tower);
    const high = above ? a : b, low = above ? b : a;
    const angle = yaw(spot.top, spot.base);
    place(high, spot.top.x, spot.top.z, sofa ? yaw(spot.top, spots[1].top) : angle);
    high.place = spot;
    high.p.copy(spot.top);
    if (prank === 'fall') highNap(high);
    else act(high, 'perch', 12);
    pose(high, 1);
    const start = above ? ahead(spot.base, angle, 0.17) : sofa ? spots[1].base :
      prank === 'spring' ? spot.base : platforms[0].base;
    place(low, start.x, start.z, above ? angle + side : angle + PI, above ? 'walk' : 'wait');
    beginAmbush(a, b, above, motionRandom(a), {
      response: above ? 'fight' : sofa ? 'bolt' : 'crouch',
      fall: prank === 'fall' ? 'both' : sofa ? 'host' : false,
    });
    a.prank.persistent = false;
    if (prank === 'spring') a.sparPaw = -1;
    return;
  }
  switch (kind) {
    case 'leapOver':
    case 'nudgeAside': {
      place(b, 0, 0, 0, 'nap');
      b.sleepPlan.poses = null;
      b.since = -3;
      pose(b, 1);
      const depth = napExtent(b, side);
      const takeoff = depth + 0.59 * a.size;
      place(a, -takeoff - 0.37, 0, side, 'walk');
      go(a, V(1.12, 0, 0));
      // Fix the choice and the free space, leaving takeoff, contact and
      // the wait for the sleeper to clear the path to the normal simulation.
      stage.before = () => {
        // A small visitor needs to aim at the flank before starting a sidestep.
        if (a.p.x < (kind === 'leapOver' ? -takeoff : -0.84)) return;
        stage.before = null;
        startSleeperPass(a, b, kind === 'leapOver'
          ? { landing: V(depth + 0.52 * a.size, 0, 0) }
          : { exit: ahead(b.p, side - 1.36, 0.94) });
      };
      // End the short walk before arrival can choose another activity.
      if (kind === 'nudgeAside') stage.after = () => {
        if (b.mode === 'walk' && b.p.z > 0.66) act(b, 'wait', 12);
      };
      break;
    }
    case 'idle':
      a.idleMotion.sequence = [
        { kind: 'whiskers', at: 1.5, duration: 0.66, side: -1, strength: 1 },
        { kind: 'shift', at: 3.2, duration: 2.75, side: -1, strength: 1 },
        { kind: 'ripple', at: 7, duration: 0.6, side: -1, strength: 1 },
        { kind: 'whiskers', at: 9.1, duration: 0.52, side: 1, strength: 0.8 },
      ];
      break;
    case 'sit':
      // Let the room's gait finish a real step, then resume toward the same goal.
      act(a, 'walk', duration);
      stage.before = (dt) => {
        if (t >= 1.08 && t - dt < 1.08) act(a, 'sit', duration);
        if (t >= 3.88 && t - dt < 3.88) act(a, 'walk', duration);
      };
      break;
    case 'sideSit':
      // Two soft sounds from opposite sides, each during a held gaze.
      act(a, kind, duration);
      stage.before = (dt) => {
        if (t >= 1.4 && t - dt < 1.4) hearNoise(a, V(-1, 0.24, 0.15), 0.36, true);
        if (t >= 2.64 && t - dt < 2.64) hearNoise(a, V(1, 0.24, 0.15), 0.42, true);
      };
      break;
    case 'loaf':
      // After two quiet looks, roll a ball across the folded paws.
      // Only the demonstration's velocity is visible to the gaze solver.
      use([ball, ballAO]);
      act(a, kind, duration);
      stage.before = () => {
        const u = cl((t - 3.3) / 1.9);
        const travel = 1.92 * u * (2 - u);
        stage.ballSpeed = u > 0 ? 2 * 1.92 * (1 - u) / 1.9 : 0;
        ball.position.set(-1.4 + travel, 0.04, 0.44);
        ball.rotation.set(0, 0, -travel / 0.04);
        ballAO.position.set(ball.position.x, 0.003, ball.position.z);
      };
      break;
    case 'tunnel':
      stageTunnel(stage, clip, a, b, place);
      break;
    case 'tower': {
      furniture(tower);
      const step = platforms[0];
      place(a, step.base.x, step.base.z, yaw(step.base, step.top));
      a.reserved = step;
      launch(a, step.top, 'up');
      break;
    }
    case 'steps': {
      furniture(wallShelves);
      const top = wallSteps.at(-1).top;
      place(a, top.x, top.z, yaw(top, wallSteps.at(-2).top));
      a.p.y = top.y;
      a.place = wallSteps.at(-1);
      leaveSteps(a, true);
      break;
    }
    case 'bed':
      furniture(bed);
      place(a, bedSpot.base.x, bedSpot.base.z, yaw(bedSpot.base, bedSpot.top));
      a.reserved = bedSpot;
      startBedWalk(a, false);
      break;
    case 'litter':
      furniture(litterBox.g);
      place(a, litterBox.base.x, litterBox.base.z, litterBox.dir);
      arriveLitter(a);
      break;
    case 'rub': {
      const saved = nuisanceSeed;
      stage.restore = () => { nuisanceSeed = saved; };
      nuisanceSeed = 48271;
      place(a, -0.51, -0.54, 0.76);
      go(a, V(), 'call');
      stage.before = () => {
        if (a.mode === 'greet' && !a.rubCooldown) startRub(a, null, 'call');
      };
      break;
    }
    case 'thunder':
      a.flinchAt = 0.49;
      a.thunder = { reaction: 'cower', look: -0.28, side: 1 };
      act(a, 'startle', 0.81);
      stage.before = () => {
        if (a.mode === 'startle' && t >= 0.8) thunderNext(a);
      };
      break;
    case 'bird':
    case 'rain': {
      windowForClips();
      const bird = kind === 'bird';
      const s = clipSparrow;
      use([clipWindow], bird ? [s.bird, s.body, s.skull, ...s.wing, s.feet] : [clipDrop]);
      s.bird.visible = bird;
      clipDrop.visible = !bird;
      place(a, -0.95, bird ? -1.27 : pane.z + 0.354, PI);
      a.windowKind = kind;
      a.windowPaw = -1;
      const target = gazeState(a).starePoint = V();
      act(a, 'windowWatch', 7);
      stage.before = () => {
        if (bird) {
          birdFrame(t, 1, s);
          target.copy(s.bird.position);
        } else {
          dropFrame(a, target, t);
          clipDrop.position.copy(target);
        }
      };
      break;
    }
    case 'nap':
      startFloorNap(a, { seconds: clip.seconds, manual: true, dreams: [
        { at: 1.85, side: 1, kind: 'nibble' },
        { at: 4.44, side: -1, kind: 'catch' },
        { at: 6.95, side: 1, kind: 'startle' },
      ] });
      break;
    case 'flehmen':
      act(a, 'sniff', 2);
      stage.before = () => {
        if (a.mode === 'sniff' && t >= 1.26) act(a, 'flehmen', 3);
      };
      break;
    case 'stare':
      gazeState(a).starePoint = V(-0.88, 1.75, 2.1);
      act(a, kind, duration);
      break;
    case 'treat':
      if (clip.drinking) {
        use([milk], [milkLiquid, ...milkRipples, milkAO]);
        stage.posed = poseDrinking;
      } else use([food], [bits, foodAO]);
      stageTreat(stage, clip, a, b, place);
      break;
    case 'eat':
      use([food], [bits]);
      food.position.set(0, 0, 0.297);
      bits.scale.setScalar(1);
      act(a, kind, duration);
      break;
    case 'drink':
      use([milk], [milkLiquid, ...milkRipples]);
      milk.position.set(0, 0, 0.304 * a.size);
      stage.posed = poseDrinking;
      a.drinkTarget = 'milk';
      act(a, kind, duration);
      stage.after = () => {
        const left = 1 - 0.78 * sm(0.58, duration, t);
        milkLiquid.position.y = mix(0.012, 0.023, left);
        milkLiquid.scale.setScalar(0.35 + 0.65 * sqrt(left));
      };
      break;
    case 'box': {
      const g = furniture(dens[1].g);
      g.position.set(0.24, 0, 0);
      g.rotation.y = side;
      place(a, -0.3, 0, side);
      a.den = { center: g.position, dir: side, base: a.p.clone() };
      a.denStart = 0.54;
      act(a, 'boxin', 2.13);
      stage.before = () => {
        if (a.mode === 'boxsleep' && t >= 3.95) exitDen(a);
      };
      break;
    }
    case 'shoji':
      stageShoji(stage, clip, a, place);
      break;
    case 'claw': {
      const post = scratchingPost.clone(false);
      scene.add(post);
      use([post]);
      stage.remove = post;
      post.position.set(0.21, scratchingPost.position.y, 0);
      a.clawSite = clawSite('post', '', post, -0.054, -0.265, 0, -side);
      place(a, 0.156 - 0.316, 0, side);
      faceClaws(a);
      break;
    }
    case 'ball':
    case 'mouse': {
      const saved = [ballOwner, vel, shots, ballSkyDrop, ballDriftPhase, mouseMode, mouseDir, scamper];
      stage.restore = () => { [ballOwner, vel, shots, ballSkyDrop, ballDriftPhase, mouseMode, mouseDir, scamper] = saved; };
      mouseMode = kind === 'mouse';
      use([mouseMode ? mouseToy : ball, ballAO], mouseMode ? [ball] : []);
      stage.before = throwStep;
      if (clip.prop === 'ball') {
        ballOwner = null;
        ballSkyDrop = true;
        ballDriftPhase = 0;
        vel = V(0, -0.38, 0);
        ball.position.set(-0.04, 2.45, 0.17 * a.size);
        break;
      }
      ballOwner = a;
      vel = V();
      ballSkyDrop = false;
      shots = scamper = 0;
      mouseDir = side;
      ball.position.set(0.26, mouseMode ? 0.03 : 0.04, 0);
      ball.rotation.set(0, 0, 0);
      if (mouseMode) mouseToy.rotation.set(0, side, 0);
      place(a, -0.57, 0, side);
      act(a, 'stalk', 1.1);
      break;
    }
    case 'bonk':
    case 'knock':
    case 'bump': {
      // Copy the bookcase without its props. A broken or missing vase in
      // the room must remain broken after watching the intact one here.
      const bump = kind === 'bump';
      const id = kind === 'bonk' ? clip.prop : bump ? 'vase' : 'toy';
      const source = shelfProps.find(p => p.id === id);
      const { shelf, top } = source.spot;
      const copy = shelf.clone(false);
      for (const o of shelf.children) {
        if (!shelfProps.some(p => o === p.group || o === p.shadow)) copy.add(o.clone());
      }
      scene.add(copy);
      const g = group(copy);
      g.position.copy(source.home);
      const p = { ...source, state: 'ready', group: g, world: copy, deflection: null };
      for (const o of source.group.children) {
        const child = o.clone();
        if (o === source.bouquet) p.bouquet = child;
        if (o === source.water) p.water = child;
        if (o === source.bouquet || o === source.water) child.visible = true;
        g.add(child);
      }
      stage.remove = copy;
      place(a, top.x, top.z, yaw(top, p.target) + (bump ? p.side * 0.42 : 0));
      a.p.y = top.y;
      a.place = p.spot;
      startKnock(a, p, bump ? 'bump' : 'paw');
      if (kind === 'bonk') {
        // The room's fragments may already be on the floor or mid-repair.
        p.reaction = { toy: 'startled', vase: 'hurt', pot: 'hurt', frame: 'angry' }[id];
        p.chase = clip.chase;
        p.shadow = source.shadow.clone();
        p.shadow.material = source.shadow.material.clone();
        stage.dispose = () => p.shadow.material.dispose();
        copy.add(p.shadow);
        p.debris = group(copy);
        p.debris.visible = false;
        const clonePart = part => {
          const mesh = part.mesh.clone();
          p.debris.add(mesh);
          return { ...part, mesh };
        };
        p.pieces = source.pieces.map(clonePart);
        p.splashes = source.splashes?.map(clonePart);
        use([copy], [g, p.shadow, p.debris, ...p.debris.children, p.bouquet, p.water].filter(Boolean));
        const dir = shelf.rotation.y - p.side * 1.26;
        const below = copy.localToWorld(V(p.home.x + p.side * 0.05, 0, p.home.z + 0.62));
        const q = ahead(below, dir, -0.2 * b.size);
        place(b, q.x, q.z, dir);
        const props = [p];
        stage.after = dt => stepProps(dt, props);
      } else {
        use([copy], [g]);
        stage.after = () => shelfMotion(p);
      }
      break;
    }
    case 'punch': {
      const saved = [curious, tipX, tipZ, spinX, spinZ, visitorDrop];
      stage.restore = () => { [curious, tipX, tipZ, spinX, spinZ, visitorDrop] = saved; };
      use([visitor], [stalk, visitorAO]);
      visitorDrop = { falling: false };
      tipX = tipZ = spinX = spinZ = 0;
      visitor.position.set(0.244, 0, 0);
      visitor.rotation.y = side;
      visitorAO.position.y = 0.002;
      visitorAO.material.opacity = 0.73;
      place(a, -0.1, 0, side);
      curious = a;
      arriveVisitor(a);
      stage.before = toyStep;
      break;
    }
    case 'pet': {
      const saved = [handCat, handMat.opacity, camAngle];
      stage.restore = () => { [handCat, handMat.opacity, camAngle] = saved; };
      use([handRig], [handMesh, ...fingers.flatMap(({ finger, tip }) => [finger, tip])]);
      handCat = null;
      camAngle = 0;
      startHand(a);
      stage.after = (dt) => updateHand(a, dt);
      break;
    }
    case 'wand':
    case 'flick': {
      const saved = wandCat;
      stage.restore = () => { wandCat = saved; };
      use([wandRig], [handle, tassel, plumage, cord]);
      wandCat = null;
      startWand(a, kind);
      stage.after = (dt) => updateWand(a, dt);
      break;
    }
    case 'carry':
    case 'hug':
    case 'snatch':
    case 'tug': {
      const root = group(), model = plushModel('bunny');
      stage.remove = root;
      const p = plushPiece('bunny', model, 0, { root });
      if (kind === 'hug') p.foldedEar = model.getObjectByName(a.id % 2 ? 'earRight' : 'earLeft');
      if (kind === 'carry') {
        clipPlushShadow ??= plushShadow(scene);
        p.shadow = clipPlushShadow;
        use([root, p.shadow]);
      } else if (kind !== 'tug') use([root], p.foldedEar ? [p.foldedEar] : []);
      if (kind === 'snatch') {
        place(b, -0.49, 0.15, side);
        if (clip.snatch === 'rear') place(a, -1.07, -0.31, 1.62);
        else if (clip.snatch === 'front') place(a, 1.14, 0.04, -2.23);
        else place(a, -0.36, -1.19, 0.58);
        b.plush = p;
        act(b, 'carry', 2);
        snatchPlush(a, b, clip.snatch, clip.outcome);
      } else if (kind === 'hug') {
        a.plush = p;
        a.hugPlan = planHug(a, p);
        act(a, 'plushNap', 30);
      } else if (kind === 'carry') {
        a.plush = p;
        p.floorQ = plushFloorQ(p, 0);
        root.position.set(0, p.height, plushReach * a.size);
        root.quaternion.copy(p.floorQ);
        act(a, 'plushPick');
        stage.before = () => {
          if (plushBiteAge(a) >= 1.55) go(a, V(0, 0, 0.74), 'carry');
        };
      } else {
        // Reserve both tracks on this stage. The tear must not borrow a
        // household toy or leave cotton on the floor outside the viewer.
        stage.remove = group();
        stage.remove.add(root);
        p.spare = { root: group(stage.remove) };
        p.puff = makeCottonPuff(stage.remove);
        const halves = [...model.children];
        use([root, p.spare.root], [...halves, ...halves.map(h => h.getObjectByName('stuffing')), p.puff, ...p.puff.children]);
        const half = (a.size + b.size) * 0.139 + 0.06;
        place(a, -half, 0, side);
        place(b, half, 0, -side);
        a.plush = p;
        a.partner = b;
        b.partner = a;
        a.social = b.social = 'plush';
        startPlushTug(a, b);
      }
      stage.posed = () => {
        posePlush(p.shadow ? [p] : []);
        // After recording, the halves have separate parents even when
        // scrubbing back to a frame in which the cloth was still whole.
        if (p.spare && !p.side) {
          p.spare.root.position.copy(root.position);
          p.spare.root.quaternion.copy(root.quaternion);
          p.spare.root.scale.copy(root.scale);
        }
        if (p.puff?.visible) stepCottonPuff(p.puff);
      };
      break;
    }
    case 'snuggle': {
      a.catInterest = b.catInterest = 1;
      place(b, 0.12, 0, 0);
      act(b, 'nap', 30);
      b.sleepPlan.poses = null;
      b.since = -2;
      pose(b, 1);
      place(a, -0.154, 0.68, PI);
      const plan = planBackToBackNap(a, b);
      a.flock = { ...plan, leader: b, kind: 'snuggle' };
      go(a, plan.approach);
      stage.before = () => { if (a.flock) approachForNap(a, b, a.flock); };
      break;
    }
    case 'sitPlay': {
      a.catInterest = b.catInterest = 1;
      place(b, -0.08, 0, 0);
      act(b, 'sit', 30);
      b.since = -2;
      pose(b, 1);
      const plan = planSideBySideSit(a, b);
      place(a, plan.seat.x, plan.seat.z, plan.faceDir);
      a.snuggleWith = b;
      b.snuggleWith = a;
      act(a, 'sit', 30);
      a.since = -2;
      a.sitSnug = { from: plan.seat.clone(), to: plan.seat.clone(), anchor: plan.anchor, side: plan.side, since: -2 };
      pose(a, 1);
      startSitPlay(a, b, 'nuzzlePlay');
      break;
    }
    case 'sitSnuggle': {
      a.catInterest = b.catInterest = 1;
      place(b, -0.08, 0, 0);
      act(b, 'sit', 30);
      b.since = -2;
      pose(b, 1);
      place(a, 0.32, -0.58, -0.12);
      const plan = planSideBySideSit(a, b);
      a.flock = { ...plan, leader: b, kind: 'snuggle' };
      go(a, plan.approach || plan.target);
      stage.before = () => {
        if (a.flock) approachForSit(a, b, a.flock);
        const bg = gazeState(b);
        bg.targetKey = 'demo:watch';
        bg.lockPoint.set(0.58 * sin((t - 2.6) * 1.15), 0.38 + 0.08 * sin(t * 1.7), 1.85);
        bg.lockUntil = t + 0.4;
      };
      break;
    }
    case 'burst':
    case 'tiptoe':
    case 'spat':
    case 'tease': {
      // Rotate the sleeper to keep the selected contact in view, with
      // the visitor always coming in across the frame.
      const paw = restingPaw(b);
      place(b, 0, 0, 0);
      act(b, 'roll', 12);
      const target = teaseSpots(b).find(spot => spot.part === $('reviewTarget').value);
      b.dir = b.heading = b.lastDir = b.root.rotation.y = paw * side - target.toward;
      target.toward = paw * side;
      target.contact.applyAxisAngle(V(0, 1, 0), b.dir);
      b.p.copy(ahead(target.contact, target.toward, 0.33 * a.size)).multiplyScalar(-0.5);
      target.contact.add(b.p);
      b.quietNap = true;
      b.rollPlan = [];
      b.since = -2;
      pose(b, 1);
      place(a, target.contact.x + paw * 0.51, target.contact.z, -paw * side);
      visitRestingCat(a, b, target);
      break;
    }
    case 'pursue':
      place(a, -1.72, 0, side);
      place(b, -0.83, 0, side);
      a.partner = b;
      b.partner = a;
      a.social = b.social = kind;
      // A short, repeatable glance and acceleration fit in the three-second clip.
      a.pursuit = b.pursuit = {
        start: t, since: t, index: 0,
        legs: [{ side: -1, dash: 1.41, follow: 1.65, delay: 0.17, glance: 0.72 }],
      };
      go(b, V(2.75, 0, -0.48), 'flee');
      go(a, b.p, 'pursue');
      break;
    case 'groom':
    case 'spar':
    case 'wrestle': {
      const spar = kind !== 'groom', gap = (spar ? 0.516 : 0.377) * (a.size + b.size) * 0.25;
      if (kind === 'wrestle') a.catInterest = b.catInterest = 1;
      place(a, -gap, 0, side);
      place(b, gap, 0, -side);
      a.partner = b;
      b.partner = a;
      a.social = b.social = spar ? 'spar' : 'groom';
      a.lead = true;
      b.lead = false;
      a.sparPaw = -1;
      b.sparPaw = 1;
      a.manualSpar = b.manualSpar = true;
      if (spar) {
        for (const c of cats) act(c, 'spar', sparDuration);
        if (kind === 'spar') {
          // Keep the seven reference impacts. The four after the pause
          // use the same step and weight transfer as an everyday bout.
          a.sparPlan = b.sparPlan = { beats: sparBeats, duration: sparDuration, style: 'boxing',
            rise: { at: sparBeats[3].at, lead: sparBeats[3].lead, lag: 0.06 }, bout: {} };
        } else {
          const beats = sparBeats.map(beat => ({ ...beat }));
          Object.assign(beats.at(-1), { dodge: 'lean', stumble: true });
          a.sparPlan = b.sparPlan = { beats, bout: reviewBout };
        }
      }
      else startGroom(a, b);
      break;
    }
    default:
      act(a, kind, duration);
  }
}

function clipPhase(kind, c) {
  const age = t - c.since;
  if (kind === 'treat') return treatPhase(c);
  if (kind === 'tunnel') return tubeCaption(c);
  if (review.clip?.snatch) {
    if (c.snatch) {
      if (c.snatch.outcome !== 'take' && t - c.snatch.since >= c.snatch.hit - 0.15)
        return c.snatch.outcome === 'counter' ? '猫パンチで反撃' : '身をかわす';
      if (c.mode === 'tug') return 'くわえて引き抜く';
      if (t - c.snatch.since >= c.snatch.wait) return '横から飛び込む';
      return c.snatch.style === 'rear' ? '後ろから忍び寄る' : '素知らぬ顔で近づく';
    }
    return review.clip.outcome === 'take' ? 'ぬいぐるみを持ち逃げ' : '横取り失敗';
  }
  if (c.prank) {
    const { phase, fall, hit } = c.prank;
    if (phase === 'swoop') return hit ? '不意を突かれる' : '上から飛びかかる';
    if (phase === 'approach') return '隣に忍び寄る';
    if (phase === 'spring') return '下から飛びつく';
    if (phase === 'tap') return hit ? 'びっくりしてよろける' : '前足を伸ばす';
    return fall === 'both' ? '二匹で転落' : fall ? '足を踏み外す' : '着地する';
  }
  if (review.clip?.prank && c.mode !== 'spar') return c.mode === 'meet' ? '間合いを詰める' :
    c.mode === 'flee' ? '先に逃げる' : 'ひと息つく';
  if (review.clip?.prank && c.mode === 'spar') return age < 1.1 ? '背中を丸める' : '怒って叩き返す';
  if (c.wrestle) {
    const u = c.grip?.u ?? t - c.wrestle.start;
    return u < 0.23 ? '間合いを詰める' : u < 0.34 ? '肩に前足を掛ける' : u < 0.7 ? '横に転がる'
      : u < 1.22 ? '後ろ足で蹴り返す' : u < 1.71 ? '飛び離れる' : 'にらみ合う';
  }
  switch (kind) {
    case 'leapOver':
      if (c.mode === 'air') return '飛び越える';
      if (c.flight) return jumpPhase(c);
      return c.p.x < 0 ? '寝ている猫に寄る' : '先へ進む';
    case 'nudgeAside':
      if (c.mode === 'tease') return age < c.visitPlan.taps[1].at ? 'つついて起こす' : 'もう一度ちょっかい';
      if (c.waitForPass) return '道を空ける';
      return cats[1].mode === 'nap' ? '寝ている猫に寄る' : '先へ進む';
    case 'tower':
    case 'steps':
      if (c.flight?.bridge) return '段をまたぐ';
      if (c.flight) return jumpPhase(c);
      return c.mode === 'highNap' ? '上で丸くなる' : !c.place ? '姿勢を戻す' : '次の段を見る';
    case 'bed': return c.flight ? '縁をまたぐ' : 'ひと休み';
    case 'litter': return t < LITTER_IN ? '縁をまたぐ' : t < LITTER_READY ? '向きを変える'
      : t < LITTER_READY + 1.7 ? '砂を掘る' : t < LITTER_READY + 5.7 ? '腰を落とす' : t < LITTER_EXIT ? '砂をかける' : '外へ出る';
    case 'rub': return c.mode === 'call' ? '駆け寄る' : c.mode === 'rub' ? '体をすり寄せる' : '顔を上げる';
    case 'rain': return dropReach(c) > 0.5 ? '雨粒に触る' : '雨粒を目で追う';
    case 'bird': return t < 1.75 ? '小鳥に気づく' : t < 5.1 ? '小鳥を見つめる' : '飛び立つ鳥を追う';
    case 'thunder': return t < c.flinchAt ? '耳をすます' : c.mode === 'startle' ? 'びくっとする' : '身を低くする';
    case 'idle': {
      const gesture = c.idleMotion.gesture?.kind;
      if (gesture === 'whiskers') return 'ひげが動く';
      if (gesture === 'shift') return '体重を移す';
      if (gesture === 'ripple') return '背中がぴくり';
      return '息づかい';
    }
    case 'sit':
      if (c.mode === 'sit' && c.seatStep && !c.seatStep.ready) return '立ち止まる';
      if (c.mode === 'sit') return c.sit < 0.96 ? '腰を下ろす' : '座って見回す';
      return c.seatStep || c.sit > 0.04 ? '立ち上がる' : '歩く';
    case 'loaf': return age < 0.86 ? '前足をたたむ' : '香箱座り';
    case 'sideSit': return age < 0.86 ? '腰をずらす' : '脚を横に寄せる';
    case 'listen': return age < 1.14 ? '横になる' : age > 6.36 ? '起き上がる' : '聞き耳を立てる';
    case 'roll': {
      const move = c.rollPlan.find((m) => age >= m.start && age < m.start + m.length);
      return { turn: '仰向けになる', across: '寝返りを打つ', rub: '背中をこする', peek: '顔を上げる', stretch: '足を伸ばす' }[move?.kind]
        || (age > c.timer - 1.04 ? '起き上がる' : '横になる');
    }
    case 'nap': return c.mode === 'napCircle' ? '寝床を回る' : age < 1 ? '丸くなる' : '眠る';
    case 'stretch': return age < 1.85 ? '前足を伸ばす' : age < 3.25 ? '背中を丸める' : 'あくびをする';
    case 'tail': return 'しっぽを振る';
    case 'stare': return 'じっと見上げる';
    case 'flehmen': return c.mode === 'sniff' ? '匂いをかぐ' : '口を半開きにする';
    case 'eat': return age < 0.46 ? '顔を下ろす' : 'おやつを食べる';
    case 'drink': return age < 0.6 ? '水面に近づく' : '舌ですくう';
    case 'box': return c.mode === 'boxin' ? '縁を越える' : c.mode === 'boxsleep' ? '箱で丸くなる'
      : age < BOX_WAKE ? '起き上がる' : age < BOX_EXIT ? '向きを変える' : '箱から出る';
    case 'shoji': {
      if (!atShoji(c)) return '破れた跡を見る';
      const { action, pass, hit, land, peek } = c.clawSite;
      if (age < hit) {
        if (action === 'jump') return age < 0.51 ? '腰を沈める' : '高く跳びつく';
        if (action === 'climb') return age < 0.58 ? '前足を掛ける' : 'よじ登る';
        if (action === 'face') return '顔を近づける';
        if (pass.index && age < hit - 0.16) return '隣のマスへ歩く';
        return '前足を伸ばす';
      }
      if (age < hit + 0.18) return '障子が破れる';
      if (action === 'face') return age < hit + peek ? '向こうをのぞく' : '顔を引き抜く';
      if (action === 'punch') return '前足を引く';
      if (age < land) return action === 'climb' ? 'ずり落ちる' : '飛び降りる';
      return age < land + 0.33 ? '着地する' : '破れた跡を見る';
    }
    case 'claw': return age < rakeStart ? '立ち上がる' : age < rakeStart + rakeCount(c) * rakeBeat ? '交互に研ぐ' : '前足を下ろす';
    case 'ball':
    case 'mouse': return c.flight ? jumpPhase(c) : c.mode === 'stalk' ? '狙いを定める' : c.mode === 'bat' ? '前足で弾く' : '見送る';
    case 'punch': return age < 1.2 ? 'そっと触る' : age < 2.2 ? '一歩引く' : age < 3.73 ? '上から叩く' : '横から払う';
    case 'knock':
    case 'bump':
    case 'bonk': {
      const b = actors[1];
      if (review.clip.prop === 'ball') return ballSkyDrop ? '落下を見送る' : c.bonk ? 'びくっとする' : '見送る';
      if (kind === 'bonk' && c.flight) return jumpPhase(c);
      if (kind === 'bonk' && b.mode === 'pursue')
        return abs(pursuitGlance(c)) > 0.3 ? '逃げる猫が振り返る' : '追いかける';
      if (kind === 'bonk' && b.bonk) {
        const elapsed = t - b.since;
        if (elapsed < 0.28) return 'びくっとする';
        if (b.bonk.kind === 'hurt' && elapsed < 1.24 * (0.3 + 0.7 * b.bonk.strength)) return '痛くて首を振る';
        return b.bonk.kind === 'angry' ? '背中を丸める' : 'じっと見上げる';
      }
      if (kind === 'bonk' && c.mode !== 'knock') return '見送る';
      return age > swatTime ? '落下を見送る' : age < 1.17 ? 'そっと触る' : kind === 'bump' ? '肩で押す' : '前足で払う';
    }
    case 'flick': return c.feather.stroke ? '羽根に手を出す' : '羽根を目で追う';
    case 'wand': return cheekContact(age) > 0.4 ? '頬を寄せる' : '羽根を見つめる';
    case 'pet': return c.handPress > 0.3 ? '手にすり寄る' : '手を見上げる';
    case 'carry':
      if (c.mode === 'plushPick') return plushBiteAge(c) < plushContact ? '顔を近づける' : 'くわえ上げる';
      if (c.mode === 'carry') return 'くわえて歩く';
      if (c.mode === 'plushDrop' && age < plushLetGo) return age < plushTouchdown ? '床に置く' : '口を離す';
      return '顔を上げる';
    case 'hug': return age < 1.15 ? '横になる' : age < 1.62 ? '抱き寄せる' : '抱えて眠る';
    case 'tug':
      if (c.mode === 'plushRecoil') return age < 0.18 ? '縫い目が裂ける' : '切れ端をくわえて踏み直す';
      if (age < 0.86) return age < tugGripTime ? '両端をくわえる' : '引っ張り合う';
      if (age < 1.42) return '後ずさりして引く';
      if (age < 1.88) return '首を振る';
      return age < 2.52 ? '相手が引っ張り返す' : age < 2.95 ? 'ひねって引く' : '2匹で踏ん張る';
    case 'groom': return age < 0.55 ? '顔を寄せる' : groomFrame(c, age)?.rest > 0.3 ? '頬を寄せ直す' : '毛づくろいする';
    case 'snuggle': return c.mode !== 'nap' ? 'そばへ歩く' : age < 1.05 ? '背中を寄せる' : '寄り添って眠る';
    case 'sitSnuggle': return c.mode !== 'sit' ? '隣へ歩く' : age < 0.85 ? '肩を寄せて座る' : '並んで見つめる';
    case 'sitPlay': {
      const sp = sitPlayFrame(c);
      if (!sp) return '並んで座る';
      if (sp.playPhase > 0.2) return sp.pawReach > 0.35 ? 'そっと前足でちょい' : '隣へ顔を向ける';
      return sp.rest > 0.3 ? 'ひと息つく' : '並んだまま毛づくろい';
    }
    case 'burst':
    case 'tiptoe': {
      if (c.mode === 'meet') return '寝ている猫に寄る';
      if (c.mode !== 'tease') return '身をひるがえす';
      const taps = c.visitPlan.taps;
      if (kind === 'tiptoe') return age < 0.54 ? '腰を引いて構える' : age < taps[0].at + 0.08 ? '前足だけ伸ばす' : 'さっと手を引く';
      return flurryPhase(c.visitPlan, age);
    }
    case 'spat':
      if (c.mode === 'flee') return '怒られて逃げる';
      if (c.mode === 'spar') return age < 1.1 ? '威嚇し合う' : '猫パンチの応酬';
      if (c.retaliating) return '追いついて向き合う';
      if (c.mode === 'tease' && age >= c.visitPlan.taps[1].at)
        return teaseFrame(c, age).angry ? '怒って叩き返す' : 'もう一度ちょっかい';
      // Fall through to the ordinary first visit.
    case 'tease': return c.mode === 'meet' ? '寝ている猫に寄る' : c.mode !== 'tease' ? '離れる' : age < 0.75 ? '前足を伸ばす' : '払いのける';
    case 'pursue':
      if (!c.partner) return '立ち止まる';
      return abs(pursuitGlance(c.partner)) > 0.3 ? '逃げる猫が振り返る' : '追いかける';
    case 'spar':
    case 'wrestle': {
      if (age < 1.05) return '背中を丸める';
      if (kind === 'spar' && age > 1.61 && age < 1.84) return '上体を起こす';
      const beat = (c.sparPlan?.beats ?? sparBeats).find(({ at }) => age >= at - 0.105 && age < at + 0.068);
      if (beat?.stumble || (kind === 'wrestle' && age > 2.35)) return 'よけてよろける';
      if (beat?.dodge) return beat.dodge === 'duck' ? '頭を低くしてかわす' : '身を引いてかわす';
      if (beat?.late) return 'よけきれずに受ける';
      if (beat) return beat.kind === 'bat' ? '横から払う' : '上から叩く';
      return 'にらみ合う';
    }
  }
}
