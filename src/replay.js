// Deterministic playback of the very same stepGroup() used in the room.
// The temporary pair has its own rig and state. The room clock and seed
// are restored immediately after recording, including when changing clips.
let review = null;
const actors = [];
const reviewPickers = [$('reviewCat'), $('reviewPartner')];
const actorRigs = [];
const jumpNames = { up: '飛び乗り', down: '飛び降り', hop: '幅跳び' };
const soloNames = {
  turn: '振り向く',
  corner: '角を曲がる',
  gait: '歩く・走る',
  wash: '前足をなめる',
  scratch: '背中をかく',
};
const isTurn = (kind) => kind === 'turn' || kind === 'corner';
function soloPhase(c, kind, frame) {
  if (kind === 'gait') return frame < 136 ? '歩く' : c.actual < 1.55 ? '加速する' : '走る';
  if (isCare(kind)) {
    if (t < 0.36) return '腰を下ろす';
    if (t < 0.67) return kind === 'wash' ? '前足を上げる' : '後ろ足を上げる';
    if (t > c.timer - 0.37) return '足を下ろす';
    if (kind === 'wash') return t < 2.13 ? '手首をなめる' : '足先をなめる';
    return t > 1.68 && t < 1.86 ? 'ひと休み' : '肩の後ろをかく';
  }
  return frame < 93
    ? '歩く'
    : frame < 104
      ? '顔を向ける'
      : abs(c.turnError) > 0.47
        ? '前足を運ぶ'
        : abs(c.bendYaw) > 0.05
          ? '腰が追いつく'
          : '歩く';
}
const jumpFloor = floor.clone();
jumpFloor.material = floor.material.clone();
jumpFloor.material.map = planks.clone();
jumpFloor.material.map.repeat.multiplyScalar(4);
jumpFloor.scale.set(4, 4, 1);
jumpFloor.visible = false;
scene.add(jumpFloor);
const jumpBench = group();
jumpBench.visible = false;
box(jumpBench, jade, 0, 0.438, 0, 0.96, 0.094, 0.55, 0.026);
box(jumpBench, wood, 0, 0.367, 0, 0.943, 0.048, 0.54, 0.011);
for (let dx of [-0.411, 0.411])
  for (let dz of [-0.217, 0.217]) {
    box(jumpBench, wood, dx, 0.1725, dz, 0.056, 0.345, 0.052, 0.009);
    ao(jumpBench, dx, dz, 0.18, 0.15);
  }
ao(jumpBench, 0, 0, 1.35, 0.81, 0.38);
function jumpPhase(c) {
  let j = c.flight;
  if (!j?.ready) return j ? '着地点を見る' : '姿勢を戻す';
  let age = t - c.since;
  if (c.mode === 'coil') {
    if (j.down) return age < 0.24 ? '縁をのぞく' : '前足を下ろす';
    return age < j.crouch - j.lead ? '腰を落とす' : age < j.crouch ? '前足を浮かせる' : '後ろ足で蹴る';
  }
  if (c.mode === 'air') return j.progress < 0.59 ? '前足を伸ばす' : '着地に備える';
  return age < (j.down ? 0.119 : 0.103) ? '前足で着地' : age < 0.18 ? '後ろ足が着く' : '姿勢を戻す';
}
function recordPass(kind) {
  const live = cats,
    clock = t,
    areas = walkAreas,
    random = seed;
  t = 0;
  try {
    // Reuse independent rigs, but never carry a clip's motion state
    // (such as a held toy or a wrestling partner) into the next recording.
    seed = 2739;
    for (const [i, picker] of reviewPickers.entries()) {
      const rig = actorRigs[i] ??= makeRig();
      actors[i] = { ...newCat(+picker.value, rig) };
    }
    const clip = review.clip;
    if (clip?.trio) {
      const id = [...plannedCats,3,0,1].find(id => id !== actors[0].id && id !== actors[1].id);
      actors[2] = { ...newCat(id, actorRigs[2] ??= makeRig()) };
    } else if (actors[2]) {
      actors[2].root.visible = false;
      actors.length = 2;
    }
    const jump = !!jumpNames[kind],
      solo = !!soloNames[kind],
      hz = jump ? 120 : clip?.hz ?? 60;
    cats = jump || solo || (clip && !clip.pair) ? [actors[0]] : actors;
    actors[1].root.visible = cats.length > 1;
    if (clip) {
      const { x = 0, z = 0 } = clip.chase ? shelfSpots[1].base : clip.focus ?? {};
      walkAreas = [{ left: x - 4, right: x + 4, back: z - 4, front: z + 4 }];
    }
    function place(c, x, z, dir, mode = 'wait') {
      resetSlip(c);
      c.flight = c.place = c.reserved = c.queue = null;
      c.root.visible = true;
      c.model.geometry = c.body.high;
      c.hair.visible = true;
      c.p.set(x, 0, z);
      c.dir = c.heading = c.lastDir = c.root.rotation.y = dir;
      c.ground = null;
      c.goal.copy(ahead(c.p, dir, 2.68));
      // Keep the demonstration's rhythm tied to the role, not the roster ID.
      const role = c === actors[0] ? 0 : 1;
      c.nature = 0.46 / 0.466;
      c.blink = 2.25 + role * 1.6;
      c.offset = role * 1.3;
      c.phase = 0;
      c.careSide = null;
      c.wash = c.scratch = c.careSeat = c.careTime = c.gait = c.initialStride = 0;
      for (let name of [
        'actual',
        'speed',
        'angular',
        'curl',
        'recline',
        'sit',
        'tor',
        'turn',
        'motion',
        'look',
        'pitch',
        'trail',
        'avoidTail',
        'tailLift',
        'stretch',
        'bend',
      ])
        c[name] = 0;
      act(c, mode, 12);
      pose(c, 1);
    }
    if (clip) {
      review.stage = { objects: [], roots: [] };
      stageClip(review.stage, kind, clip, cats[0], cats[1], place);
    } else if (solo) {
      const c = cats[0];
      if (isCare(kind)) {
        place(c, 0, 0, 0);
        act(c, kind, kind === 'wash' ? 4.7 : 3.65);
        // Keep the demonstration on the side facing the camera and its wrist trace.
        c.careSide = 1;
      } else if (kind === 'gait') {
        place(c, -1.72, 0, PI / 2, 'walk');
        c.nature = 0.54 / 0.466;
        go(c, V(2.1, 0, 0));
      } else {
        place(c, -0.63, 0, PI / 2, 'walk');
      }
    } else if (jump) {
      let c = cats[0];
      place(c, 0, 0, PI / 2);
      if (kind === 'down') {
        c.p.y = 0.485;
        c.place = { top: c.p.clone(), base: V(0.941, 0, 0) };
      }
      if (kind === 'up') c.reserved = { base: c.p.clone(), top: V(0.941, 0.485, 0) };
      launch(c, V(0.941, kind === 'up' ? 0.485 : 0, 0), kind);
    } else {
      const walker = (c, x, z, dir, mode = 'walk') => place(c, 0.64 + x, 0.45 + z, dir, mode);
      walker(cats[0], -1.105, 0, PI / 2);
      if (kind === 'cross') walker(cats[1], 0, -1.105, 0);
      else if (kind === 'slant') walker(cats[1], 0.704, -0.852, -0.691);
      else if (kind === 'park') walker(cats[1], 0, 0.06, 1.49, 'wait');
      else walker(cats[1], 1.105, kind === 'offset' ? 0.081 : 0, -PI / 2);
    }
    const frames = [];
    const stage = review.stage;
    // Stop before the action timer expires and the cat picks a new goal.
    const end = clip ? Math.round(clip.seconds * hz) - 2
      : jump ? 160
      : isCare(kind) ? Math.floor(cats[0].timer * hz) - 1
      : kind === 'corner' ? 178 : solo ? 216 : 259;
    const first = clip ? (clip.trim || 0) * hz : jump || isCare(kind) ? 0 : 48;
    for (let i = 0; i <= end; i++) {
      if (i === 136 && kind === 'gait') act(cats[0], 'sprint');
      if (i === 93 && kind === 'turn') go(cats[0], V(-1.85, 0, 0.048));
      if (i === 93 && kind === 'corner') go(cats[0], V(cats[0].p.x, 0, -1.65));
      t += 1 / hz;
      stage?.before?.(1 / hz);
      stepGroup(1 / hz);
      stage?.after?.(1 / hz);
      if (kind === 'bonk' && cats.at(-1).bonk && cats.at(-1).since === t) review.impacts = [i];
      for (let c of cats) pose(c, 1 / hz);
      stage?.posed?.();
      if (kind === 'spat' && !cats[0].partner) break;
      if (i < first) continue;
      const phase = clip ? clipPhase(kind, cats[0]) : jump ? jumpPhase(cats[0])
        : solo ? soloPhase(cats[0], kind, i) : 'すれ違い';
      frames.push(
        cats.map((c) => {
          let bones = new Float32Array(16 * c.m.length);
          c.m.forEach((m, j) => m.toArray(bones, 16 * j));
          let j = c.flight;
          let shadowY = j?.ready && !j.step ? ((c.mode === 'land' ? j.to.y : j.from.y) - c.p.y) / c.size : 0;
          return {
            p: c.p.clone(),
            yaw: c.dir,
            bones,
            phase,
            bristle: c.furUniforms.bristle.value,
            shadowX: c.shadow.position.x,
            shadowOpacity: c.shadow.material.opacity,
            narrow: !!c.place?.route,
            bridge: j?.bridge && j.ready,
            props: c === cats[0] && stage?.objects.length ? propFrame(stage.objects) : null,
            opacity: c.petHand ? handMat.opacity : null,
            shadowY,
            seatPressure: c.coatUniforms.seatPressure.value,
            bodyPressure: c.coatUniforms.bodyPressure.value,
            cheekPressure: c.coatUniforms.cheekPressure.value,
            bellyShift: c.coatUniforms.bellyShift.value.clone(),
            forelegDrop: c.coatUniforms.forelegDrop.value.clone(),
            support: c.coatUniforms.support.value.clone(),
            ripple: c.coatUniforms.skinRipple.value.x ? c.coatUniforms.skinRipple.value.clone() : null,
            padFrame: c.coatUniforms.support.value.z ? c.coatUniforms.padFrame.value.clone() : null,
            air: c.mode === 'air' || (atShoji(c) && c.p.y > 0.01),
            feet: isTurn(kind)
              ? c.ground.map((g) => {
                  const pos = worldFoot(c, g.p.x, g.p.z);
                  pos.y = g.p.y + 0.016;
                  return { pos, air: !!g.air };
                })
              : null,
            pads: c.paws.map((o) => [o.position.x, o.position.z, o.material.opacity, c.insideStep ? o.position.y : null]),
          };
        }),
      );
    }
    return frames;
  } finally {
    review.stage?.restore?.();
    walkAreas = areas;
    cats = live;
    t = clock;
    seed = random;
  }
}
function clearStage() {
  const stage = review.stage;
  if (!stage) return;
  if (stage.original) applyProps(stage.objects, stage.original);
  for (const root of stage.roots) root.visible = false;
  stage.dispose?.();
  stage.remove?.removeFromParent();
  handMat.opacity = review.handOpacity;
  review.stage = null;
}
function resetReviewCamera(r) {
  r.angle = r.clip?.angle ?? (r.kind === 'wash' ? -0.98 : r.care ? 1.86 : 0);
  if (r.kind === 'litter') r.angle += litterBox.dir;
  if (r.kind === 'knock' || r.kind === 'bump')
    r.angle = shelfSpots[0].shelf.rotation.y + (r.kind === 'knock' ? 0.64 : -0.57);
  if (r.kind === 'bonk' && r.clip.pair)
    r.angle = shelfSpots[0].shelf.rotation.y + (['frame', 'vase'].includes(r.clip.prop) ? -1.34 : 1.34);
  r.elevation = r.clip ? r.clip.elevation ?? 0.28 : r.jump || r.kind === 'gait' ? 0.079 : r.care ? 0.18 : PI / 2;
  r.zoom = 1;
}
function beginReview(kind) {
  if (!review) {
    const groups = [
      [tr('うちの猫'),homeOrder.slice(0,ownedCount)],
      [tr('野良猫'),strayIds],
      [tr('よその猫'),Array.from(guestCats.keys())],
      [tr('観察用の猫'),homeOrder.slice(ownedCount).filter(id => !strayProfiles.has(id))],
    ];
    const ids = groups.flatMap(([,ids]) => ids);
    const first = selected && ids.includes(selected.id) ? selected.id : ids[0];
    for (const picker of reviewPickers) {
      picker.replaceChildren();
      for (const [label,ids] of groups) {
        if (!ids.length) continue;
        const group = document.createElement('optgroup');
        group.label = label;
        for (const id of ids) {
          const p = guestOf(id)?.profile ?? strayProfiles.get(id) ?? pets[id];
          group.append(new Option(displayName(p),id));
        }
        picker.append(group);
      }
    }
    $('reviewCat').value = first;
    $('reviewPartner').value = ids.find((id) => id !== first);
    let saved = [
      ...cats.map((c) => c.root),
      ...shelfProps.map((p) => p.world),
      plushRoom,
      festiveRail,
      surprises.root,
      wandRig,
      handRig,
      furMesh,
      ball,
      mouseToy,
      ballAO,
      visitor,
      mark,
      food,
      milk,
      waterPuddle.group,
      markers,
      workArea.g,
    ].map((o) => [o, o.visible]);
    for (let [o] of saved) o.visible = false;
    review = {
      saved,
      bg: scene.background,
      room: room.visible,
      handOpacity: handMat.opacity,
      floor: floor.visible,
      speed: 0.5,
      angle: 0,
      elevation: PI / 2,
      zoom: 1,
    };
    $('demoRate').textContent = '0.5×';
    keys.clear();
    touches.clear();
    drag = null;
    document.body.classList.add('review');
  }
  clearStage();
  const r = review, jump = !!jumpNames[kind], solo = !!soloNames[kind];
  const clip = kind === 'spar' ? fightClip($('reviewFight').value) :
    kind === 'bonk' ? bonkClip($('reviewBonk').value) :
    kind === 'treat' ? treatClip($('reviewMeal').value) :
    kind === 'tunnel' ? tunnelClip($('reviewTunnel').value) :
    kind === 'shoji' ? shojiClip($('reviewShoji').value) : motionClips[kind];
  const reset = kind === 'bonk' || jump !== r.jump || solo !== r.solo || ((solo || clip || r.clip) && kind !== r.kind) ||
    clip?.prank !== r.clip?.prank || clip?.action !== r.clip?.action;
  const fight = (kind === 'spar' && !clip.prank) || kind === 'wrestle';
  Object.assign(r, { kind, jump, solo, clip, care: isCare(kind), hz: jump ? 120 : clip?.hz ?? 60 });
  // Each recording starts after its first simulation step. Keep the contact
  // frames visible at normal speed even when the display runs below 60 Hz.
  r.impacts = fight ? sparBeats.map(({ at }) => Math.ceil(at * r.hz) - 1 - (clip.trim || 0) * r.hz) : [];
  if (reset) {
    resetReviewCamera(r);
    r.speed = jump ? 0.25 : fight || kind === 'spat' || kind === 'nudgeAside' || clip?.tactic || clip?.prank ? 1 : 0.5;
    $('demoRate').textContent = r.speed + '×';
  }
  jumpFloor.visible = jump || solo || !!clip;
  floor.visible = !jumpFloor.visible && r.floor;
  room.visible = !jumpFloor.visible && r.room;
  scene.background = jumpFloor.visible ? C(0xf7f1e6) : r.bg;
  jumpBench.visible = kind === 'up' || kind === 'down';
  jumpBench.position.x = kind === 'up' ? 1.125 : -0.226;
  const partnerModes = clip?.pair ? document.querySelector('[data-pass="' + kind + '"]').parentElement : $('passModes');
  partnerModes.prepend($('reviewPartner'));
  $('reviewBonk').hidden = kind !== 'bonk';
  $('reviewTarget').hidden = !['tease', 'spat', 'burst', 'tiptoe'].includes(kind);
  $('reviewFight').hidden = kind !== 'spar';
  $('reviewMeal').hidden = kind !== 'treat';
  $('reviewShoji').hidden = kind !== 'shoji';
  $('reviewTunnel').hidden = kind !== 'tunnel';
  for (const tab of reviewTabs) {
    const modes = $(tab.getAttribute('aria-controls'));
    modes.hidden = !modes.querySelector('[data-pass="' + kind + '"]');
    tab.setAttribute('aria-pressed', !modes.hidden);
  }
  $('stepsOption').hidden = !isTurn(kind);
  $('overhead').textContent = tr(jump || kind === 'gait' ? '真横に戻す' : r.care || clip ? '斜めに戻す' : '真上に戻す');
  r.traceForepaws = ['spar', 'shoji', 'nudgeAside'].includes(kind) || (kind === 'treat' && clip.action === 'swat');
  r.traceFeet = jump || r.traceForepaws || ['leapOver', 'tower', 'steps', 'bed', 'box', 'litter', 'wrestle', 'claw', 'ball', 'mouse'].includes(kind);
  $('legend').innerHTML = r.traceForepaws ? tr('<i></i>右前足　<i></i>左前足') : r.traceFeet
    ? tr('<i></i>前足　<i></i>後ろ足')
    : kind === 'wash'
      ? tr('<i></i>前足　<i></i>口元')
      : kind === 'scratch'
        ? tr('<i></i>肩　<i></i>後ろ足')
        : tr('<i></i>肩　<i></i>腰');
  r.frames = recordPass(kind);
  r.at = 0;
  r.running = true;
  for (let b of document.querySelectorAll('[data-pass]'))
    b.setAttribute('aria-pressed', b.dataset.pass === kind);
  $('scrub').max = r.frames.length - 1;
  reviewPlay(true);
  showReview(0);
}
function endReview() {
  if (!review) return;
  clearStage();
  for (let c of actors) c.root.visible = false;
  for (let [o, v] of review.saved) o.visible = v;
  jumpFloor.visible = false;
  floor.visible = review.floor;
  jumpBench.visible = false;
  room.visible = review.room;
  scene.background = review.bg;
  review = null;
  document.body.classList.remove('review');
  resetView = true;
  still = 0;
  keys.clear();
  touches.clear();
  drag = null;
  view(1);
  status();
  $(document.body.classList.contains('compact-top') ? 'toggleUI' : 'help').focus({ preventScroll: true });
}
function reviewPlay(running) {
  review.running = running;
  $('demoPlay').textContent = running ? tr('一時停止') : tr('再生');
}
function seekReview(frame) {
  reviewPlay(false);
  review.at = cl(frame, 0, review.frames.length - 1);
}
function showReview(dt) {
  let r = review,
    N = r.frames.length;
  const previous = Math.floor(r.at);
  if (r.running) {
    r.at += dt * r.hz * r.speed;
    if (r.at >= N + 7) r.at = 0;
  }
  const idx = r.impacts.find((i) => i > previous && i < r.at) ?? min(N - 1, Math.floor(r.at));
  const pair = r.frames[idx];
  let a = r.angle,
    e = r.elevation,
    center,
    dist;
  if (r.clip) {
    // Keep the floor still so the approach and the tugging footwork read clearly.
    const focus = r.kind === 'tease' || r.clip.tactic || r.kind === 'tug' ? r.frames[0] : pair;
    center = focus[0].p.clone();
    if (r.clip.pair) center.lerp(focus[1].p, 0.5);
    if (r.kind === 'box') center.set(0, 0, 0);
    if (r.kind === 'litter') center.lerpVectors(litterBox.base, litterBox.center, 0.56);
    if (r.kind === 'ball' || r.kind === 'mouse') center.lerp(pair[0].props[0][0], 0.42);
    center.y += r.clip.pair || ['loaf', 'nap', 'listen', 'roll', 'hug', 'box'].includes(r.kind) ? 0.176 : 0.25;
    if (r.kind === 'bird') center.set(-1, 0.72, -2.03);
    if (r.kind === 'drink') center.set(0, 0.13, 0.16 * actors[0].size);
    // Keep the cloth clear of the scrub bar at both ends of the walk.
    if (r.kind === 'carry') {
      center.z += 0.1;
      center.y = 0.17;
    }
    if (r.kind === 'rain') center.y = 0.36;
    if (r.kind === 'rub') center.set(0, 0.21, 0);
    if (r.clip.focus) center.copy(r.clip.focus);
    if (r.kind === 'tunnel' && !r.clip.nest && r.clip.action !== 'top') {
      center.z = pair[0].p.z * 0.42 + (pair[1]?.p.z || 0) * 0.22;
    }
    let distance = r.clip.distance ?? (r.clip.pair ? 1.48 : 1.23);
    if (r.kind === 'nap') {
      // Frame the face from the final heading whichever way the cat circles.
      // Move in after the last step and keep the viewer's own rotation and zoom.
      a += r.frames[N - 1][0].yaw;
      const close = sm(3.85, 5.67, idx / r.hz);
      center.y = mix(center.y, 0.065 * actors[0].size, close);
      distance = mix(distance, 0.53 * actors[0].size, close);
    }
    if (r.kind === 'bonk' && r.clip.pair) {
      // Widen before the swat, then follow the reaction down to eye level.
      const time = idx / r.hz, chase = r.clip.chase ? sm(2.95, 3.61, time) : 0;
      const wide = sm(1.04, 1.88, time), close = sm(2.13, 2.85, time) * (1 - chase);
      center.lerpVectors(pair[0].p, pair[1].p, 0.5 * (wide + close));
      center.y += 0.26 - 0.08 * chase;
      distance += 2.17 * (wide - close) - 1.49 * chase * sm(3.65, 4.5, time);
    }
    if (r.kind === 'leapOver') center.y = 0.28;
    if (r.kind === 'nudgeAside') {
      // Pull back as the sleeper walks toward the foreground.
      const aside = sm(0, 0.66, pair[1].p.z);
      center.z += 0.12 * aside;
      distance += 0.53 * aside;
    }
    // Show the paw reaching in at the far end. Once the viewer moves
    // the camera, keep their angle throughout the clip.
    if (r.kind === 'tunnel' && r.clip.trio && a === r.clip.angle && e === r.clip.elevation &&
        idx / r.hz >= 4.98 && idx / r.hz < 7.89) {
      a = PI - 0.21;
      e = 0.37;
      center.set(0, 0.212, -0.46);
      distance = 1.58;
    }
    if (r.kind === 'treat') {
      // Keep the dish still while the visitor closes in.
      distance -= 0.25 * restPulse(idx / r.hz, 0.36, 1.16, 1.94, 2.96);
    }
    if (r.clip.snatch) {
      // Keep the end of the toy visible between the two muzzles.
      const close = restPulse(idx / r.hz, 0.64, 1.68, 1.95, 2.88);
      center.lerp(pair[0].props[0][0], 0.38 * close);
      distance -= 0.57 * close;
    }
    if (r.clip.prank === 'swoop') {
      // Follow the landing down to paw height for the answering volley.
      const close = sm(1.12, 2.64, idx / r.hz);
      center.lerp(pair[0].p.clone().lerp(pair[1].p, 0.5).add(V(0, 0.18, 0)), close);
      distance = mix(distance, 1.65, close);
    }
    if (r.kind === 'spat') distance += max(0, range(pair[0].p, pair[1].p) - 0.72) * 1.2;
    // A narrow view needs to fit both the sleeper and the approaching cat's tail.
    const width = r.kind === 'leapOver' || r.kind === 'nudgeAside'
      ? max(distance * 1.16, 1.58 * (0.92 + abs(pair[0].p.x - pair[1].p.x))) : distance * 1.16;
    dist = max(distance * min(1.68, max(1, 646 / innerHeight)), width / camera.aspect) * r.zoom;
    if (innerHeight < 540 && !uiHidden && r.kind !== 'treat') center.y += 0.041 * dist;
  } else if (r.kind === 'gait') {
    center = pair[0].p.clone();
    center.y = 0.205;
    dist = max(1.14, 1.55 / camera.aspect) * r.zoom;
  } else if (r.solo) {
    center = r.care
      ? V(0, 0.2, 0.01)
      : V().lerpVectors(V(-0.025, 0, -0.025), pair[0].p, r.kind === 'corner' ? 0.86 : 0.74);
    if (!r.care) center.y = 0.158;
    dist =
      (r.care ? max(1.05, 1.14 / camera.aspect) : max(1.91, 1.875 / camera.aspect)) *
      max(1, min(1.38, 578 / innerHeight)) *
      r.zoom;
  } else if (r.jump) {
    let horizontal = r.kind === 'hop';
    center = V(0.409, horizontal ? 0.295 : 0.416, 0);
    dist =
      max((horizontal ? 1.62 : 2.26) * max(1, min(1.43, 580 / innerHeight)), 3.12 / camera.aspect) * r.zoom;
  } else {
    center = V().lerpVectors(pair[0].p, pair[1].p, 0.5);
    center.y = 0.158;
    let x = pair[0].p.x - pair[1].p.x,
      z = pair[0].p.z - pair[1].p.z;
    let span = Math.abs(x * cos(a) - z * sin(a)),
      depth = Math.abs(x * sin(a) + z * cos(a));
    dist = max(1.38 + 0.34 * depth, ((span + 0.954) * 1.56) / camera.aspect, (depth + 0.58) * 2.16) * r.zoom;
  }
  camera.up.set(-sin(a) * sin(e), cos(e), -cos(a) * sin(e));
  if (r.kind === 'treat' && !uiHidden) {
    // Keep the dish between the two controls even when the menu wraps.
    const gapCenter = ($('pairModes').getBoundingClientRect().bottom + $('reviewBar').getBoundingClientRect().top) / 2;
    center.addScaledVector(camera.up, (gapCenter / innerHeight - 0.5) * 2 * dist * Math.tan(camera.fov * PI / 360));
  }
  camera.position
    .set(sin(a) * cos(e), sin(e), cos(a) * cos(e))
    .multiplyScalar(dist)
    .add(center);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  camera.up.set(0, 1, 0);
  if (pair[0].props) applyProps(r.stage.objects, pair[0].props);
  r.stage?.show?.(idx);
  if (pair[0].opacity != null) handMat.opacity = pair[0].opacity;
  for (let k = 0; k < pair.length; k++) {
    let c = actors[k],
      p = pair[k];
    c.p.copy(p.p);
    c.root.rotation.y = p.yaw;
    c.furUniforms.bristle.value = p.bristle;
    c.shadow.visible = !p.air && !p.bridge;
    c.shadow.scale.y = p.narrow ? 0.48 : 1;
    c.shadow.position.x = p.shadowX;
    c.shadow.position.y = 0.004 + p.shadowY;
    c.coatUniforms.support.value.copy(p.support);
    c.coatUniforms.bellyShift.value.copy(p.bellyShift);
    c.coatUniforms.forelegDrop.value.copy(p.forelegDrop);
    if (p.ripple) c.coatUniforms.skinRipple.value.copy(p.ripple);
    else c.coatUniforms.skinRipple.value.set(0, 0, 0);
    if (p.padFrame) c.coatUniforms.padFrame.value.copy(p.padFrame);
    for (let pad of c.paws) {
      pad.visible = !p.air;
      pad.position.y = 0.004 + p.shadowY;
    }
    for (let j = 0; j < c.m.length; j++) c.m[j].fromArray(p.bones, j * 16);
    seatContact(c, p.seatPressure, p.bodyPressure, p.shadowOpacity, p.cheekPressure);
    for (let j = 0; j < 4; j++) {
      let pad = c.paws[j],
        v = p.pads[j];
      pad.position.x = v[0];
      pad.position.z = v[1];
      if (v[3] != null) pad.position.y = v[3];
      pad.material.opacity = v[2];
    }
  }
  $('scrub').value = idx;
  $('demoTime').textContent = (idx / r.hz).toFixed(2) + tr(' 秒');
  $('demoPhase').textContent = tr(pair[0].phase);
  renderer.render(scene, camera);
  let overlay = $('track'),
    dots = $('dots').checked;
  const skeleton = $('hindBones').checked;
  $('hindReadout').hidden = !skeleton || pair.length !== 1;
  const steps = isTurn(r.kind) && $('showSteps').checked;
  $('contacts').hidden = !steps;
  overlay.hidden = !dots && !skeleton && !steps;
  if (overlay.hidden) return;
  if (overlay.width !== innerWidth * 2 || overlay.height !== innerHeight * 2) {
    overlay.width = innerWidth * 2;
    overlay.height = innerHeight * 2;
  }
  let ctx = overlay.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  if (steps) drawFootfalls(ctx, r.frames, idx);
  if (skeleton) {
    for (let k = 0; k < pair.length; k++) {
      const cat = actors[k];
      const side = r.kind === 'scratch' || (r.kind !== 'wash' && sin(a - pair[k].yaw) >= 0) ? 1 : -1;
      drawHind(ctx, cat, side, pair.length === 1, r.kind === 'gait');
    }
  }
  if (!dots) return;
  if (steps) ctx.globalAlpha = 0.56;
  const traces = r.traceForepaws ? [13, 9] : r.traceFeet ? [17, 9] : r.kind === 'wash' ? [39, 13] : r.kind === 'scratch' ? [21, 2] : [0, 2];
  for (let k = 0; k < pair.length; k++) {
    let c = actors[k];
    for (let bone of traces) {
      let col = bone === traces[1] ? '#177467' : '#b44323',
        u,
        v;
      let pos = V(),
        m = new T.Matrix4();
      ctx.beginPath();
      for (let j = max(0, idx - 26); j <= idx; j++) {
        let snap = r.frames[j][k];
        m.fromArray(snap.bones, 16 * bone);
        if (bone === 39) pos.set(0, -0.04, 0.072);
        else if (bone === 13 || bone === 21) pos.copy(joints[bone === 13 ? 0 : 1][3]);
        else if (r.traceFeet) {
          pos.copy(joints[bone === 9 ? 0 : 1][3]);
          pos.x *= -1;
        }
        else pos.set(0, bone === 2 ? 0.214 : 0.221, bone === 2 ? 0.115 : -0.129);
        pos.applyMatrix4(m).multiplyScalar(c.size);
        let px = pos.x,
          pz = pos.z;
        pos.x = px * cos(snap.yaw) + pz * sin(snap.yaw);
        pos.z = pz * cos(snap.yaw) - px * sin(snap.yaw);
        pos.add(snap.p).project(camera);
        u = (pos.x + 1) * innerWidth * 0.5;
        v = (1 - pos.y) * innerHeight * 0.5;
        ctx.lineTo(u, v);
      }
      ctx.strokeStyle = '#fff8';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(u, v, 5.4, 0, TAU);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
// Project recorded world positions again on every seek or camera move.
// A ring follows the swinging paw. A solid mark stays at the support.
function drawFootfalls(ctx, frames, idx) {
  const labels = $('contacts').children;
  const p = V();
  ctx.save();
  for (const [i, foot] of frames[idx][0].feet.entries()) {
    const color = i < 2 ? '#177467' : '#b44323';
    const label = labels[i ^ 1]; // rig order is right, left for each pair
    label.dataset.air = foot.air;
    label.setAttribute('aria-label', label.textContent + (foot.air ? tr(' 空中') : tr(' 接地')));
    let trail = false;
    for (let j = max(0, idx - 36); j <= idx; j++) {
      const step = frames[j][0].feet[i];
      const here = j === idx;
      const lifted = j < idx && !step.air && frames[j + 1][0].feet[i].air;
      if (!here && !lifted && !step.air) continue;
      p.copy(step.pos).project(camera);
      const x = ((p.x + 1) * innerWidth) / 2,
        y = ((1 - p.y) * innerHeight) / 2;
      if (step.air && trail) {
        ctx.lineTo(x, y);
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.55 * (1 - (idx - j) / 37);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (lifted || here) {
        ctx.beginPath();
        ctx.arc(x, y, here ? 6 : 4, 0, TAU);
        ctx.globalAlpha = here ? 1 : 0.5 * (1 - (idx - j) / 37);
        ctx.fillStyle = here && step.air ? '#fffbf1' : color;
        ctx.fill();
        ctx.lineWidth = here && step.air ? 3 : 1.7;
        ctx.strokeStyle = here && step.air ? color : '#fffbf1';
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(x, y);
      trail = lifted || step.air;
    }
  }
  ctx.restore();
}
// Use the rendered transforms, so scrubbing shows the actual joint centres.
function drawHind(ctx, cat, side, readout, gait) {
  const base = side > 0 ? 18 : 14;
  const centers = joints[1].map((p, i) => V(side * p.x, p.y, p.z).applyMatrix4(cat.m[base + i]));
  if (readout) {
    // Measure before projection, including when the viewer orbits the rig.
    const angle = (a, b, c) => Math.round((a.clone().sub(b).angleTo(c.clone().sub(b)) * 180) / PI) + '°';
    const [hip, knee, hock, paw] = centers;
    $('kneeAngle').textContent = angle(hip, knee, hock);
    $('hockAngle').textContent = angle(knee, hock, paw);
    $('footState').textContent = gait ? (paw.y <= 0.0191 ? tr('接地中') : tr('空中')) : '';
  }
  const points = centers.map((v) => {
    v.applyMatrix4(cat.root.matrixWorld).project(camera);
    return [((v.x + 1) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2];
  });
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = '#213f4b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#fffcf6';
  ctx.stroke();
  points.forEach(([x, y], i) => {
    ctx.beginPath();
    ctx.arc(x, y, i === 1 || i === 2 ? 5.6 : 3.6, 0, TAU);
    ctx.fillStyle = ['white', '#ffd25e', '#60ddf7', 'white'][i];
    ctx.fill();
    ctx.strokeStyle = '#203d42';
    ctx.stroke();
  });
  ctx.restore();
}
$('demo').onclick = () => {
  guide.close();
  beginReview('up');
  $('leaveReview').focus({ preventScroll: true });
};
const reviewTabs = document.querySelectorAll('#reviewTop [aria-controls]');
for (const tab of reviewTabs)
  tab.onclick = () => beginReview($(tab.getAttribute('aria-controls')).querySelector('[data-pass]').dataset.pass);
$('leaveReview').onclick = endReview;
function rerecordReview() {
  clearStage();
  review.frames = recordPass(review.kind);
  $('scrub').max = review.frames.length - 1;
  review.at = min(review.at, review.frames.length - 1);
  showReview(0);
}
$('reviewTarget').onchange = rerecordReview;
$('reviewBonk').onchange = () => beginReview('bonk');
$('reviewFight').onchange = () => beginReview('spar');
$('reviewMeal').onchange = () => beginReview('treat');
$('reviewShoji').onchange = () => beginReview('shoji');
$('reviewTunnel').onchange = () => beginReview('tunnel');
for (const [i, picker] of reviewPickers.entries()) {
  picker.onchange = () => {
    const other = reviewPickers[1 - i];
    if (picker.value === other.value) other.value = actors[i].id;
    rerecordReview();
  };
}
for (let b of document.querySelectorAll('[data-pass]')) b.onclick = () => beginReview(b.dataset.pass);
$('scrub').oninput = (e) => seekReview(+e.target.value);
$('demoPlay').onclick = () => {
  if (!review.running && review.at >= review.frames.length - 1) review.at = 0;
  reviewPlay(!review.running);
};
$('demoRate').onclick = () => {
  review.speed = review.speed === 0.5 ? 0.25 : review.speed === 0.25 ? 1 : 0.5;
  $('demoRate').textContent = review.speed + '×';
};
$('overhead').onclick = () => resetReviewCamera(review);
