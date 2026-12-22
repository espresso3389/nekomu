import { fixedFamily } from './family.mjs';
import { bundle } from '../scripts/bundle.mjs';
import { checkRoom, checkCrowdedPair, checkCrowdFlow, checkBlockedWalk, checkSleeperPass, checkNeckStability, checkFullRoom } from './room.mjs';
import { checkStepJumps, checkJumpForms } from './jump-steps.mjs';
import { checkDescent, checkProfiles, checkPawBalance } from './cats.mjs';
import { checkStride, checkWalkVariation } from './stride.mjs';
import { checkTransitions } from './transitions.mjs';
import { checkWeight } from './weight.mjs';
import { checkIdle } from './idle.mjs';
import { checkWindow } from './window.mjs';
import { checkSurprises } from './surprises.mjs';
import { checkClimate } from './climate.mjs';
import { checkFinishes } from './finishes.mjs';
import { checkShoji } from './shoji.mjs';
import { checkTunnel } from './tunnel.mjs';
import { checkExpressions, checkRestGaze, checkRestEars, checkPetting, checkThunder, checkTailContour, checkShelfHits, checkShelfChase } from './reactions.mjs';
import { checkSocialAffinity, checkSnuggleContact, checkSparContact, checkWrestle, checkPursuit, checkEncounters } from './social.mjs';
import { checkSharedMeals } from './meals.mjs';
import { checkPlushPickup, checkPlush, checkTugOutcomes, checkPlushNap, checkSnugHug, checkFavoriteSearch, checkSkyDrops } from './plush.mjs';
import { checkSleep, checkFurnitureRest, checkSleepingPoses, checkDreams } from './sleep.mjs';
import { checkActivity } from './activity.mjs';
import { checkPranks } from './mischief.mjs';
import { checkFighter, checkSkirmish } from './fighter.mjs';
import { checkClaws } from './claws.mjs';
import { checkToyContact, checkLapping, checkSleepingFeet, checkSeatedCare, checkSupport, checkTugFit } from './contact.mjs';

// Exercise the real geometry in a separate browser page without exposing the
// private rig, clock or these test functions in the downloadable simulator.
export async function checkRestRig(browser) {
  await runScenario(browser, checkStartup);
  await runScenario(browser, checkTrips);
  await runScenario(browser, checkBusyDoor);
  await runScenario(browser, checkCrowdedPair);
  await runScenario(browser, checkCrowdFlow);
  await runScenario(browser, checkBlockedWalk);
  await runScenario(browser, checkSleeperPass);
  await runScenario(browser, checkNeckStability);
  await runScenario(browser, checkStride);
  await runScenario(browser, checkWalkVariation);
  await runScenario(browser, checkTransitions);
  await runScenario(browser, checkWeight);
  await runScenario(browser, checkIdle);
  await runScenario(browser, checkFullRoom);
  await runScenario(browser, checkRest);
  await runScenario(browser, checkRestGaze);
  await runScenario(browser, checkRestEars);
  await runScenario(browser, checkRolling);
  await runScenario(browser, checkSleep);
  await runScenario(browser, checkFurnitureRest);
  await runScenario(browser, checkSleepingPoses);
  await runScenario(browser, checkDreams);
  await runScenario(browser, checkSleepingFeet);
  await runScenario(browser, checkSeatedCare);
  await runScenario(browser, checkActivity);
  await runScenario(browser, checkRoom);
  await runScenario(browser, checkShelfHits);
  await runScenario(browser, checkShelfChase);
  await runScenario(browser, checkClaws);
  await runScenario(browser, checkPlushPickup);
  await runScenario(browser, checkPlush);
  await runScenario(browser, checkTugOutcomes);
  await runScenario(browser, checkPlushNap);
  await runScenario(browser, checkSnugHug);
  await runScenario(browser, checkFavoriteSearch);
  await runScenario(browser, checkSkyDrops);
  await runScenario(browser, checkToyContact);
  await runScenario(browser, checkLapping);
  await runScenario(browser, checkSupport);
  await runScenario(browser, checkTugFit);
  await runScenario(browser, checkStepJumps);
  await runScenario(browser, checkJumpForms);
  await runScenario(browser, checkDescent);
  await runScenario(browser, checkProfiles);
  await runScenario(browser, checkPawBalance);
  await runScenario(browser, checkEyes);
  await runScenario(browser, checkExpressions);
  await runScenario(browser, checkWindow);
  await runScenario(browser, checkSurprises);
  await runScenario(browser, checkClimate);
  await runScenario(browser, checkFinishes);
  await runScenario(browser, checkShoji);
  await runScenario(browser, checkTunnel);
  await runScenario(browser, checkPetting);
  await runScenario(browser, checkTailContour);
  await runScenario(browser, checkThunder);
  await runScenario(browser, checkSocialAffinity);
  await runScenario(browser, checkSharedMeals);
  await runScenario(browser, checkSnuggleContact);
  await runScenario(browser, checkSparContact);
  await runScenario(browser, checkWrestle);
  await runScenario(browser, checkFighter);
  await runScenario(browser, checkSkirmish);
  await runScenario(browser, checkCalls);
  await runScenario(browser, checkPursuit);
  await runScenario(browser, checkEncounters);
  await runScenario(browser, checkPranks);
  await runScenario(browser, checkMotionViewer);
}

async function checkCalls() {
  // Decode the exact bytes in the offline bundle, including the last
  // growl. A missing or silent clip shouldn't pass through the synth fallback.
  pause(false);
  $('sound').click();
  const c = selected, first = c.lastCall;
  if (!soundOn || c.voiceKind !== 'meow' || !first) throw Error('no ordinary meow');
  const buffer = await decodedCalls;
  if (!buffer) throw Error('could not decode the cat calls');
  const samples = buffer.getChannelData(0);
  for (const [at, length] of Object.values(recordedCalls).flat()) {
    const part = samples.subarray(Math.round(at * buffer.sampleRate), Math.round((at + length) * buffer.sampleRate));
    const power = part.reduce((sum, x) => sum + x * x, 0) / part.length;
    if (part.length < (length - 0.01) * buffer.sampleRate || !(power > 0.001))
      throw Error('quiet or truncated clip at ' + at);
  }
  t = c.voiceUntil + 0.1;
  doAction('call');
  if (c.voiceKind !== 'meow' || c.lastCall === first) throw Error('no reply to call');
  speak(c, 'growl', true);
  const [offset, length] = c.lastCall;
  if (offset < 4 || abs(c.voiceDur - length) > 0.4) throw Error('wrong threat');
  t += c.voiceDur * 0.48;
  if (!(voiceFrame(c).mouth > 0.3)) throw Error('no growl jaw motion');
  $('sound').click();
  if (soundOn) throw Error('sound left on');
}

function checkMotionViewer() {
  function check(ok, message) {
    if (!ok) throw Error(message);
  }
  // Neither a single-cat household nor modified bonds should alter the examples.
  count(1, false);
  setAffinity(0, 1, -0.8);
  setAffinity(0, 2, 0.9);
  startHand(cats[0]);
  const live = cats, areas = walkAreas, clock = t, random = seed, hand = handCat;
  const state = () => JSON.stringify([
    [...affinityMap], [...changedBonds], journals, pets, cats.map(c => [c.mode, c.p, c.partner?.id, c.root.visible]),
    foodOwner?.id, foodDrop.active, foodDrop.exclusive, foodDrop.sharing, foodLeft,
    milkOwner?.id, milkDrop.active, milkDrop.exclusive, milkDrop.sharing, milkLeft,
    shots, vel, mouseDir, scamper, nuisanceSeed, handMat.opacity, ballOwner?.id,
    ballSkyDrop, ballDriftPhase, mouseMode, waterPuddle.active,
    shelfProps.map(p => [p.state, p.group.position, p.group.visible, p.deflection?.at, p.debris.visible, p.shadow.material.opacity,
      p.water?.visible, p.bouquet?.visible, p.splashes?.map(s => [s.mesh.position, s.mesh.visible])]),
    plushPool.length, cottonPuffs.length, plushRoom.children.map(o => [o.uuid, o.visible, o.position]),
    roomFinish, shojiPanels.map(p => [p.holes.length, p.mendAt, p.sheet.material.alphaMap?.version]),
    [ball, ballAO, mouseToy, visitor, stalk, milk, milkLiquid, ...milkRipples, milkAO, food, bits, foodAO, wandRig, handRig, handMesh]
      .map(o => [o.visible, o.position, o.quaternion, o.scale, o.material?.opacity]),
  ]);
  const before = state();
  const kinds = [...document.querySelectorAll('[data-pass]')].map(b => b.dataset.pass);
  check(new Set(kinds).size === kinds.length && Object.keys(motionClips).every(k => kinds.includes(k)), 'missing clip');
  let hold;
  for (const kind of ['wrestle', ...kinds]) {
    beginReview(kind);
    const frames = review.frames, phases = frames.map(f => f[0].phase);
    check(frames.length > 60 && phases.every(Boolean), kind + ' missing phases');
    for (const phase of new Set(phases)) {
      for (const [code, locale] of Object.entries(locales)) {
        if (code !== 'ja') check(Object.hasOwn(locale.text, phase), kind + ' untranslated phase (' + code + '): ' + phase);
      }
    }
    for (const frame of frames) for (const f of frame) {
      check(f.bones.every(Number.isFinite) &&
        Number.isFinite(f.p.lengthSq() + f.bellyShift.lengthSq() + f.legDrop.lengthSq()), kind + ' invalid pose');
      if (f.props) for (const [p, q, s] of f.props)
        check(Number.isFinite(p.lengthSq() + q.lengthSq() + s.lengthSq()), kind + ' invalid prop');
    }
    if (kind === 'roll') {
      const up = frames.findIndex(([f]) => min(...f.legDrop.toArray()) > 0.006);
      check(up > 0, 'all four legs should hang when raised together');
      for (const i of [up, 0, up]) {
        seekReview(i);
        showReview(0);
        check(actors[0].coatUniforms.legDrop.value.equals(frames[i][0].legDrop), 'stale leg pose');
      }
    }
    if (kind === 'leapOver' || kind === 'nudgeAside') {
      check($('reviewPartner').parentElement === $('passModes') && frames.every(f => f.length === 2),
        kind + ' missing partner');
      check(frames[0][0].p.x < -0.9 && frames.at(-1)[0].p.x > 0.5 && phases.at(-1) === '先へ進む',
        kind + ' missing approach or onward walk');
      if (kind === 'leapOver') {
        check(review.hz === 120 && phases.includes('後ろ足で蹴る') && phases.includes('前足で着地'),
          'missing takeoff or landing');
        check(frames.some(([a]) => a.air && abs(a.p.x) < 0.03 && a.p.y > 0.3) &&
          frames.every(([, b]) => b.p.length() < 0.001), 'did not clear the sleeper');
      } else {
        const tap = phases.indexOf('つついて起こす'), again = phases.indexOf('もう一度ちょっかい');
        const wait = phases.indexOf('道を空ける'), pass = phases.indexOf('先へ進む');
        check(tap > 0 && tap < again && again < wait && wait < pass, 'incomplete nudge sequence');
        check(frames.slice(0, wait).every(([, b]) => b.p.length() < 0.001) &&
          frames.slice(wait, pass).every(([a]) => a.p.distanceTo(frames[wait][0].p) < 0.005) &&
          frames[pass][1].p.z > 0.39, 'visitor did not wait for a clear path');
      }
    }
    if (kind === 'sit') {
      const sequence = phases.filter((phase, i) => phase !== phases[i - 1]);
      check(sequence.join('/') === '歩く/立ち止まる/腰を下ろす/座って見回す/立ち上がる/歩く', 'incomplete sit replay');
      const [down] = frames[phases.indexOf('座って見回す')];
      const [rise] = frames[phases.indexOf('立ち上がる')];
      check(down.p.z - frames[0][0].p.z > 0.2 && frames.at(-1)[0].p.z - rise.p.z > 0.15, 'missing walk around sit');
      check(down.p.distanceTo(rise.p) < 0.001 && down.seatPressure > 0.9 && frames.at(-1)[0].seatPressure === 0,
        'seat moved under load or stayed compressed');
    }
    if (kind === 'loaf') {
      for (const [age, side] of [[1.5, 1], [2.7, -1], [3.95, -1], [4.8, 1]]) {
        const [f] = frames[Math.round(age * review.hz)];
        const nose = V(0, 0, 1).transformDirection(M().fromArray(f.bones, 39 * 16));
        check(side * nose.x > 0.3, 'missing look around or ball tracking in loaf replay');
        if (age > 3) check(f.props[0][0].x * side > 0.15 && nose.y < -0.1, 'missed rolling ball');
      }
    }
    if (kind === 'sideSit') {
      for (const [age, side] of [[1.55, -1], [2.82, 1]]) {
        const bone = (at, k) => M().fromArray(frames[Math.round(at * review.hz)][0].bones, k * 16);
        const head = bone(age, 39);
        const nose = V(0, 0, 1).transformDirection(head);
        const ear = V(0, 0, 1).transformDirection(head.invert().multiply(bone(age, side < 0 ? 40 : 41)));
        check(side * ear.x > 0.5, 'missed side sound in replay');
        check(nose.angleTo(V(0, 0, 1).transformDirection(bone(age - 0.2, 39))) < 0.02, 'head followed ear');
      }
    }
    if (kind === 'gait') {
      let walkingFrames = 0, curvedFrames = 0;
      for (const [cat] of frames) {
        if (cat.phase !== '歩く') continue;
        const joint = k => V(0, 0, -0.35 * k / 16).applyMatrix4(M().fromArray(cat.bones, 16 * (22 + k)));
        const pitch = (a, b) => {
          const v = joint(b).sub(joint(a));
          return atan2(v.y, -v.z);
        };
        const base = pitch(0, 4), tip = pitch(12, 16);
        walkingFrames++;
        if (base > 0.75 && tip < base - 0.35) curvedFrames++;
      }
      check(walkingFrames > 0 && curvedFrames > walkingFrames / 2, 'walking tail lost the bend near the rump');
    }
    if (kind === 'box' || kind === 'litter') {
      // Check the actual skinned paw centres after IK, including the pivot.
      const tray = kind === 'litter', size = actors[0].size;
      const site = tray ? litterBox : { dir: PI / 2, center: V(0.24, 0, 0) };
      const rim = tray ? TRAY_RIM : BOX_RIM;
      const entry = tray ? '縁をまたぐ' : '縁を越える', exit = tray ? '外へ出る' : '箱から出る';
      const crossings = { [entry]: [], [exit]: [] };
      let prev;
      for (const [f] of frames) {
        if (![entry, exit, '向きを変える'].includes(f.phase)) {
          prev = null;
          continue;
        }
        const paws = [0, 1, 2, 3].map(l => {
          const p = joints[l < 2 ? 0 : 1][3].clone();
          if (!(l % 2)) p.x *= -1;
          p.applyMatrix4(M().fromArray(f.bones, 16 * (9 + 4 * l))).multiplyScalar(size)
            .applyAxisAngle(V(0, 1, 0), f.yaw).add(f.p);
          const z = (p.x - site.center.x) * sin(site.dir) + (p.z - site.center.z) * cos(site.dir) + rim.lip;
          const floor = z > 0 ? rim.bed : tray && z > -0.156 ? rim.mat : 0;
          const y = p.y - 0.019 * size, planted = abs(y - floor) < 0.0005;
          if (abs(z) < 0.035) check(y > rim.height, kind + ' paw through rim');
          if (prev && prev[l].z * z < 0) crossings[f.phase].push(l);
          if (planted && prev?.[l].planted) check(range(p, prev[l].p) < 0.001, kind + ' sliding paw');
          return { p, z, planted };
        });
        check(paws.filter(p => p.planted).length >= 2, kind + ' missing support');
        prev = paws;
      }
      for (const legs of Object.values(crossings))
        check(new Set(legs).size === 4 && legs.map(l => l < 2 ? 'F' : 'H').join('') === 'FFHH', kind + ' foot order');
    }
    if (kind === 'snuggle' || kind === 'sitSnuggle') {
      const nap = kind === 'snuggle';
      check(phases.includes(nap ? '背中を寄せる' : '肩を寄せて座る'), kind + ' skipped settling');
      seekReview(frames.length - 1);
      showReview(0);
      // Measure the replayed coats. A fixed centre distance penalises
      // thicker coats and also accepts a pair buried in one another.
      const [left, right] = nap ? actors : [actors[1], actors[0]];
      const bands = new Map();
      let gap = Infinity;
      for (const cat of [left, right]) {
        visitFlank(cat, p => {
          p.applyQuaternion(cat.root.quaternion).add(cat.p);
          if (nap ? p.y < 0.035 : p.y < 0.12 || p.z < -0.02) return;
          const band = Math.round(p.z / 0.008) * 100 + Math.round(p.y / 0.008);
          if (cat === left) bands.set(band, max(bands.get(band) ?? -Infinity, p.x));
          else if (bands.has(band)) gap = min(gap, p.x - bands.get(band));
        });
      }
      if (nap) check(gap >= -0.008 && gap <= 0.003, kind + ' coat gap ' + gap);
      else check(gap <= -0.006 && gap >= -0.03, 'seated shoulder contact ' + gap);
    }
    if (kind === 'tug') {
      const tear = phases.indexOf('縫い目が裂ける');
      check(tear > 0 && frames.length - tear > 36, 'missing tear or recoil');
      const [, , front, back, left, right, puff] = review.stage.objects;
      const seam = () => [front, back].map(part => part.getWorldPosition(V()));
      let split;
      for (const i of [tear + 14, tear - 1, tear, tear + 14]) {
        seekReview(i);
        showReview(0);
        check([left, right, puff].every(o => o.visible === (i >= tear)), 'cotton out of sync with seam');
        const [a, b] = seam();
        if (i <= tear) check(a.distanceTo(b) < 0.001, 'seam jumped when scrubbing');
        else {
          check(a.distanceTo(b) > 0.1 && puff.children.some(p => p.position.y > 0.035), 'missing scraps or cotton');
          const snapshot = JSON.stringify(propFrame(review.stage.objects));
          if (split) check(split === snapshot, 'different scraps on rewind');
          split = snapshot;
        }
      }
    }
    if (kind === 'pursue') check(phases.includes('逃げる猫が振り返る'), 'missing glance in chase');
    if (kind === 'groom') check(phases.includes('頬を寄せ直す'), 'no grooming pause');
    if (kind === 'spat') {
      let at = -1;
      for (const phase of ['払いのける', 'もう一度ちょっかい', '怒って叩き返す', '怒られて逃げる',
        '追いついて向き合う', '猫パンチの応酬', '肩に前足を掛ける', '後ろ足で蹴り返す', 'にらみ合う']) {
        const next = phases.indexOf(phase);
        check(next > at, 'missing escalation phase ' + phase);
        at = next;
      }
    }
    if (kind === 'stretch') {
      const toes = [-1, 1].map(s => V(s * 0.044, 0.016, 0.137).applyMatrix4(
        M().fromArray(frames[60][0].bones, (s > 0 ? 13 : 9) * 16)));
      check(abs(toes[1].z - toes[0].z + 0.056 * actors[0].pawBias) < 0.005, 'wrong stretching paw');
    }
    if (kind === 'spar' || kind === 'wrestle') {
      check(review.hz === 120 && review.speed === 1, 'fight playback speed');
      // Verify the poses in the recording, including the answering cat.
      for (const [i, frame] of review.impacts.entries()) {
        if (frame < 0) continue;
        const actor = i % 2;
        const side = (actor ? 1 : -1) * (i < 3 ? 1 : -1);
        const toe = V(side * 0.044, 0.016, 0.137).applyMatrix4(
          M().fromArray(frames[frame][actor].bones, (side > 0 ? 13 : 9) * 16));
        if (kind === 'spar' && i >= 3) {
          // The short stroke must cross the midpoint at face height.
          const gap = frames[frame][0].p.distanceTo(frames[frame][1].p);
          check(toe.y > 0.37 && toe.z * actors[actor].size > gap / 2, 'missing close strike ' + i);
        } else check(toe.y > 0.19 && toe.z > 0.24, 'missing strike ' + i + ' in ' + kind);
      }
    }
    if (kind === 'spar') {
      check(phases.includes('上体を起こす'), 'missing upright volley');
      check(['頭を低くしてかわす', 'よけきれずに受ける', '身を引いてかわす'].every(s => phases.includes(s)),
        'missing dodge or late response');
      const [first, , , rise, , , last] = review.impacts;
      const gap = i => frames[i][0].p.distanceTo(frames[i][1].p);
      check(gap(rise) < gap(first) * 0.7 && gap(frames.length - 1) > gap(first) * 0.96, 'missing step in or out');
      for (const actor of [0, 1]) {
        const bone = (i, j) => M().fromArray(frames[i][actor].bones, 16 * j);
        const chest = i => V(0, 0.214, 0.115).applyMatrix4(bone(i, 2)).y;
        const feet = i => [-1, 1].map(s => V(s * 0.047, 0.019, -0.118).applyMatrix4(bone(i, s > 0 ? 21 : 17)));
        const stance = feet(rise);
        for (let i = first; i < frames.length; i++) {
          const rear = feet(i);
          check(min(...rear.map(p => p.y)) < 0.022, 'both hind paws airborne in spar');
          if (i < rise || i > last) continue;
          check(chest(i) > chest(first) + 0.06, 'chest did not rise');
          check(rear.every((p, j) => p.distanceTo(stance[j]) < 0.003), 'hind paws sliding under raised chest');
          for (const s of [-1, 1])
            check(V(s * 0.044, 0.019, 0.127).applyMatrix4(bone(i, s > 0 ? 13 : 9)).y > 0.13, 'dropped guard');
        }
      }
    }
    if (kind === 'wrestle') {
      const i = phases.indexOf('肩に前足を掛ける');
      check(i > 0 && phases.indexOf('横に転がる') > i && phases.indexOf('後ろ足で蹴り返す') > i &&
        phases.at(-1) === 'にらみ合う', 'incomplete replay');
      const frame = frames[i + 45][1];
      if (hold) check(frame.bones.every((n, j) => n === hold[j]), 'different poses on replay');
      hold = frame.bones;
      // The hock passes close to the hip when the lower cat kicks back.
      // Check that neither knee flips to the other side of the thigh.
      for (const side of [-1, 1]) {
        let previous;
        for (const [, cat] of frames) {
          if (cat.phase !== '後ろ足で蹴り返す') continue;
          const knee = joints[1][1].clone();
          knee.x *= side;
          knee.applyMatrix4(M().fromArray(cat.bones, 16 * (side > 0 ? 19 : 15)));
          if (previous) check(previous.distanceTo(knee) < 0.05, 'knee flipped during kick');
          previous = knee;
        }
      }
    }
    if (kind === 'ball' || kind === 'mouse') {
      check(phases.includes('前足で弾く') && frames[0][0].props[0][0].distanceTo(frames.at(-1)[0].props[0][0]) > 0.2,
        kind + ' did not move');
    }
    if (kind === 'knock' || kind === 'bump') {
      const height = frame => frame[0].props[1][0].y;
      check(height(frames[0]) - height(frames.at(-1)) > 0.45, kind + ' did not fall');
    }
    if (kind === 'bonk') {
      const i = phases.indexOf('びくっとする');
      const height = j => frames[j][0].props[1][0].y;
      check(i > 0 && height(i) > 0.3 && height(i + 6) > height(i) && phases.includes('じっと見上げる'),
        'missing contact or rebound in shelf replay');
    }
    if (kind === 'carry') {
      const sequence = phases.filter((phase, i) => phase !== phases[i - 1]);
      check(sequence.join('/') === '顔を近づける/くわえ上げる/くわえて歩く/床に置く/口を離す/顔を上げる', 'incomplete carry replay');
      const end = frames.slice(phases.indexOf('口を離す'));
      const [pos, q] = end[0][0].props[0];
      check(pos.y === frames[0][0].props[0][0].y &&
        end.every(([f]) => f.props[0][0].equals(pos) && f.props[0][1].equals(q)), 'toy moved during release');
    }
    if (kind === 'drink') {
      for (const lap of [2, 10]) {
        const peak = Math.round((lap * TAU + PI / 2) * review.hz / lapRate) - 1;
        seekReview(peak);
        showReview(0);
        check(milkRipples[0].visible && milkRipples[0].material.opacity > 0, 'missing solo lap');
      }
    }
    if (kind === 'pet' || kind === 'punch' || kind === 'carry' || kind === 'hug' || kind === 'drink') {
      const idx = Math.floor(frames.length / 2);
      seekReview(idx);
      showReview(0);
      const mid = propFrame(review.stage.objects);
      seekReview(0);
      showReview(0);
      seekReview(idx);
      showReview(0);
      check(JSON.stringify(mid) === JSON.stringify(propFrame(review.stage.objects)), kind + ' scrub drift');
    }
    check(t === clock && seed === random && cats === live && areas === walkAreas && handCat === hand, kind + ' changed room');
  }
  // The smallest visitor used to turn away just short of the sleeper,
  // spending most of the onward walk turning back to reach the flank.
  $('reviewCat').value = 70;
  $('reviewPartner').value = 21;
  beginReview('nudgeAside');
  check(review.frames.every(([a]) => abs(ang(a.yaw - PI / 2)) < 0.35) &&
    review.frames.at(-1)[0].p.x > 0.5, 'small visitor turned away or ran out of time to pass');
  $('reviewCat').value = 0;
  $('reviewPartner').value = 1;
  for (const [action, count] of [['trio', 3], ['share', 2], ['milkTrio', 3], ['milk', 2]]) {
    $('reviewMeal').value = action;
    beginReview('treat');
    const { frames, hz, impacts } = review;
    const phases = frames.map(([f]) => f.phase);
    const drinking = action.startsWith('milk');
    const meal = drinking ? milkDrop : foodDrop;
    const pair = phases.indexOf(drinking ? '2匹でミルク' : '仲良く食べる');
    const trio = phases.indexOf(drinking ? '3匹でミルク' : '3匹で食べる');
    check(pair > 0 && (count === 3 ? trio > pair : trio === -1), 'missing arrival ' + action);
    check(!impacts.length && phases.at(-1) === '毛づくろい', 'unexpected ending ' + action);
    check(actors.length === count && new Set(actors.map(c => c.id)).size === count, 'wrong diners ' + action);
    const mid = 2 * hz;
    const left = i => drinking ? (frames[i][0].props[1][0].y - 0.012) / 0.011 : frames[i][0].props[1][2].y;
    const rate = (left(mid) - left(mid + 1)) * hz * meal.seconds;
    check(abs(rate - (count === 3 ? 1.84 : 1.42)) < 1e-6, 'wrong shared portion ' + action);
    const heads = frames[mid].map((f, i) => V().applyMatrix4(M().fromArray(f.bones, 39 * 16))
      .multiplyScalar(actors[i].size).applyAxisAngle(V(0, 1, 0), f.yaw).add(f.p));
    for (const [i, h] of heads.entries()) {
      check(h.y < 0.16 && range(h, meal.dish.position) < 0.1, 'not eating at the rim ' + action);
      check(range(h, heads[(i + 1) % count]) > 0.1, 'overlapping heads ' + action);
    }
    seekReview(frames.length - 1);
    showReview(0);
    check(!meal.dish.visible, 'empty dish still visible ' + action);
    seekReview(mid);
    showReview(0);
    check(meal.dish.visible && JSON.stringify(propFrame(review.stage.objects)) === JSON.stringify(frames[mid][0].props),
      'rewinding lost dish ' + action);
    if (drinking) {
      check(frames[0][0].props[2][3] === 0 && milkRipples[0].material.opacity > 0 &&
        abs(milkRipples[0].position.y - milkLiquid.position.y) < 0.0002, 'missing milk ripples ' + action);
      // Check a full lap by each cat, including the last arrival.
      for (const [i, c] of actors.entries()) {
        const peak = [-1, pair, trio][i] + Math.round((4 * TAU + PI / 2) * hz / lapRate);
        seekReview(peak);
        showReview(0);
        const { position, skinIndex } = c.model.geometry.attributes;
        const tip = V(0, Infinity, 0), p = V();
        for (let v = 0; v < position.count; v++) if (skinIndex.getX(v) === 46) {
          c.model.applyBoneTransform(v, p.fromBufferAttribute(position, v));
          if (p.y < tip.y) tip.copy(p);
        }
        c.root.localToWorld(tip);
        const depth = milkLiquid.position.y - tip.y;
        check(depth >= 0 && depth < 0.001 && range(tip, milk.position) < 0.074 * milkLiquid.scale.x,
          'tongue missed milk ' + action + ' cat ' + i);
        check(milkRipples.some(w => w.visible && range(w.position.clone().add(milk.position), tip) < 0.009),
          'missing ripple at tongue ' + action + ' cat ' + i);
      }
    }
  }
  for (const [action, label] of [['hiss', '威嚇中…'], ['swat', '猫パンチ'], ['push', '肩で押しのける']]) {
    $('reviewMeal').value = action;
    beginReview('treat');
    const { frames, impacts } = review;
    const phases = frames.map(([f]) => f.phase);
    const entry = phases.indexOf('鼻先に割り込む'), contact = phases.indexOf(label);
    check(entry > 0 && contact > entry && phases.at(-1) === 'おやつを独り占め', 'missing treat phase ' + action);
    check(actors[action === 'push' ? 1 : 0].mode === 'eat', 'wrong diner ' + action);
    check(frames.every(row => row.length === 2 && row.every(f => f.bones.every(Number.isFinite))), 'bad treat pose');
    const left = i => frames[i][0].props[1][2].y;
    check(left(0) > left(entry) && left(entry) === left(contact) && left(contact) > left(frames.length - 1),
      'treat portion did not pause and resume');
    check(impacts.length === +(action === 'swat'), 'wrong treat impact count');
    if (action === 'swat') {
      const world = (i, point, joint) => {
        const pose = frames[impacts[0]][i];
        return point.applyMatrix4(M().fromArray(pose.bones, 16 * joint)).multiplyScalar(actors[i].size)
          .applyAxisAngle(V(0, 1, 0), pose.yaw).add(pose.p);
      };
      const gap = world(0, V(-0.044, 0.016, 0.137), 9).distanceTo(world(1, V(), 39));
      check(review.traceForepaws && gap < 0.085 && gap > 0.04, 'replay missed the cheek');
    }
    for (const frame of [contact, frames.length - 1, entry]) {
      seekReview(frame);
      showReview(0);
      check(food.visible && bits.scale.y === left(frame), 'scrub changed treat ' + action);
    }
  }
  // Check both resting sides. The navigation point alone misses a sliding skeleton.
  for (const [scene, label] of [
    ['swoop', '怒って叩き返す'], ['spring', '下から飛びつく'], ['sofa', '先に逃げる'],
    ['fall', '二匹で転落'], ['snatch', 'ぬいぐるみを持ち逃げ'],
    ['snatchFront', 'ぬいぐるみを持ち逃げ'], ['snatchSide', 'ぬいぐるみを持ち逃げ'],
    ['snatchDodge', '身をかわす'], ['snatchCounter', '猫パンチで反撃'],
  ]) {
    $('reviewFight').value = scene;
    beginReview('spar');
    const frames = review.frames;
    check(frames.some(([f]) => f.phase === label), 'missing scene ' + scene);
    check(!review.impacts.length && frames.every(row => row.every(f => f.bones.every(Number.isFinite))),
      'invalid recording ' + scene);
    if (scene === 'fall') check(frames.filter(row => row.every(f => f.air)).length > 30, 'no shared fall');
    if (scene.startsWith('snatch')) {
      const winner = review.clip.outcome === 'take' ? 0 : 1;
      check(!actors[1 - winner].plush && actors[winner].plush?.root === review.stage.remove, 'wrong prize in ' + scene);
      check(frames.some(([f]) => f.phase === 'くわえて引き抜く') === (winner === 0), 'wrong grip in ' + scene);
    }
  }
  $('reviewFight').value = 'spar';
  $('reviewCat').value = 0;
  for (const id of [1, 2]) {
    $('reviewPartner').value = id;
    beginReview('tease');
    const frames = review.frames;
    const swat = frames.findIndex(([a]) => a.phase === '払いのける');
    check(swat > 0 && frames.at(-1)[0].phase === '離れる', 'incomplete paw visit');
    let start;
    for (const [a, b] of frames) {
      const hip = V(0, 0.221, -0.129).applyMatrix4(M().fromArray(b.bones))
        .multiplyScalar(actors[1].size).applyAxisAngle(V(0, 1, 0), b.yaw).add(b.p);
      start ??= hip;
      check(range(hip, start) < 0.002, 'resting hip slid during paw visit');
      check((a.p.x - b.p.x) * restingPaw(actors[1]) > 0, 'visitor crossed resting cat');
    }
    seekReview(0);
    showReview(0);
    const eye = camera.position.clone();
    seekReview(swat);
    showReview(0);
    check(camera.position.distanceTo(eye) < 0.001, 'camera followed visitor during swat');
    const ordinary = min(...frames.map(([a, b]) => range(a.p, b.p)));
    const pad = (a, c, s) => V(s * 0.044, 0.019, 0.127)
      .applyMatrix4(M().fromArray(a.bones, (s > 0 ? 13 : 9) * 16))
      .multiplyScalar(c.size).applyAxisAngle(V(0, 1, 0), a.yaw).add(a.p);
    const pawGap = (a, b) => {
      const target = pad(b, actors[1], restingPaw(actors[1]));
      return min(...[-1, 1].map(s => pad(a, actors[0], s).distanceTo(target)));
    };
    check(frames.every(([a, b]) => pawGap(a, b) > 0.035), 'paws crossed during a single tap');
    for (const kind of ['burst', 'tiptoe']) {
      beginReview(kind);
      const clip = review.frames, start = clip.findIndex(([a]) => a.phase !== '寝ている猫に寄る');
      const pivot = clip.findIndex(([a]) => a.phase === '身をひるがえす');
      check(review.speed === 1 && start > 0 && pivot > start, kind + ' missing approach or escape');
      const contacts = [];
      let touching = false;
      for (let i = start; i < pivot; i++) {
        const [a, b] = clip[i];
        const gap = pawGap(a, b);
        check(gap > 0.035, kind + ' paws crossed during the reply');
        const near = gap < 0.061;
        if (near && !touching) contacts.push(i);
        touching = near;
        check(range(b.p, clip[0][1].p) < 0.001, kind + ' moved the resting cat');
      }
      check(abs(ang(clip[pivot][0].yaw - clip[start][0].yaw)) > 0.5, kind + ' waited upright before escaping');
      if (kind === 'burst') {
        const gaps = contacts.slice(1).map((frame, i) => frame - contacts[i]);
        check(contacts.length === 5 && gaps[0] > gaps[2] && gaps[2] > 30 &&
          gaps[1] < 16 && gaps[3] < 16, 'expected one probe, then two pairs ' + contacts);
        const windup = (strike) => {
          const [a] = clip[contacts[strike] - 5];
          return [-1, 1].map(s => V(s * 0.044, 0.019, 0.127)
            .applyMatrix4(M().fromArray(a.bones, (s > 0 ? 13 : 9) * 16)))
            .sort((p, q) => q.y - p.y)[0];
        };
        const high = windup(0), side = windup(1);
        check(high.y > side.y + 0.075 && abs(side.x) > abs(high.x) + 0.085,
          'vertical and sideways strikes used the same windup');
        for (const i of [0, 2]) {
          const [a] = clip[Math.round((contacts[i] + contacts[i + 1]) / 2)];
          check(a.phase === '反応をうかがう', 'no pause to watch the other cat');
          for (const s of [-1, 1]) check(pad(a, actors[0], s).y < 0.045, 'held paw up during pause');
        }
      } else {
        check(contacts.length === 1 && contacts[0] - start > 45, 'expected one long slow reach');
        const [a, b] = clip[contacts[0]];
        check(range(a.p, b.p) > ordinary + 0.025, 'cautious visitor came too close');
      }
    }
    // Inspect the recorded bones in the sleeper's frame, independently of
    // the approach goal. The crown and cheek share a bone but not a target.
    const s = restingPaw(actors[1]);
    for (const [part, bone, point, lo, hi] of [
      ['paw', s > 0 ? 13 : 9, V(s * 0.044, 0.019, 0.127), 0.035, 0.061],
      ['hind', s > 0 ? 21 : 17, V(s * 0.047, 0.019, -0.118), 0.035, 0.061],
      ['rump', 0, V(0, 0.221, -0.129), 0.085, 0.12],
      ['body', 1, V(0, 0.214, -0.007), 0.08, 0.113],
      ['head', 39, V(s * 0.023, 0.048, 0.009), 0.02, 0.05],
      ['face', 39, V(s * 0.044, -0.022, 0.042), 0.02, 0.05],
    ]) {
      $('reviewTarget').value = part;
      beginReview('tease');
      const clip = review.frames;
      const start = clip.findIndex(([a]) => a.phase === '前足を伸ばす');
      check(start > 0 && clip.at(-1)[0].phase === '離れる', 'incomplete visit to ' + part);
      const [a, b] = clip[start + 33];
      const target = point.applyMatrix4(M().fromArray(b.bones, bone * 16));
      const gap = min(...[-1, 1].map(hand => pad(a, actors[0], hand)
        .sub(b.p).applyAxisAngle(V(0, 1, 0), -b.yaw).divideScalar(actors[1].size).distanceTo(target)));
      check(gap > lo && gap < hi, part + ' missed or buried the paw ' + gap);
      check(clip.every(([, host]) => range(host.p, b.p) < 0.001), part + ' displaced the sleeper');
    }
    $('reviewTarget').value = 'paw';
  }
  for (const action of ['climb', 'jump', 'face', 'punch']) {
    $('reviewShoji').value = action;
    beginReview('shoji');
    const panel = review.stage.shojiPanel, holes = panel.holes;
    check(!shojiPanels.includes(panel) && holes.length === (action === 'punch' ? 4 : 1), action + ' missed paper');
    const first = review.frames.findIndex(([f]) => f.phase === '障子が破れる');
    check(first > 0, action + ' missing strike');
    for (const i of [first + 24, review.frames.length - 1, 0, first + 24]) {
      seekReview(i);
      showReview(0);
      const canvas = panel.sheet.material.alphaMap.image;
      const mask = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      check(mask.some(x => !x) === (i > 0), action + ' stale paper mask');
      check(holes.filter(h => h.rim.visible).length === (i === 0 ? 0 : i === first + 24 ? 1 : holes.length),
        action + ' tear out of sync');
      check(holes[0].scraps.visible === (i === first + 24), action + ' stale scraps');
    }
  }
  endReview();
  check(!clipHall.panel.holes.length && !clipHall.root.visible, 'shoji stage still active');
  for (const [action, phase] of Object.entries({
    run: 'トンネルをくぐる', roll: '勢いで転がす', rest: '中でひと休み', top: 'トンネルの上で見張る',
    ambush: '出口で猫パンチ', meet: '後ずさりで戻る', tease: 'しっぽにちょっかい', duo: '上と中でひと休み',
    pop: '真ん中から顔を出す', snug: '中で添い寝', squeeze: 'ぎゅうぎゅうでお昼寝',
  })) {
    $('reviewTunnel').value = action;
    beginReview('tunnel');
    check(review.frames.some(([f]) => f.phase === phase), 'missing tunnel scene ' + action);
    check(review.frames.every(row => row.every(f => f.bones.every(Number.isFinite))), 'invalid tunnel clip');
    const axle = review.stage.remove.children[0];
    const mid = Math.floor(review.frames.length * 0.62);
    seekReview(mid); showReview(0);
    const compression = Math.max(...axle.children[0].morphTargetInfluences);
    check((compression > 0.9) === ['top', 'duo'].includes(action), 'unloaded tube');
    seekReview(0); showReview(0);
    check(!axle.children[0].morphTargetInfluences.some(Boolean) && !playTunnel.owner, 'stale tunnel after seek');
    check(review.frames[0].length === (action === 'squeeze' ? 3 : review.clip.pair ? 2 : 1), 'wrong playmates');
  }
  $('reviewTunnel').value = 'pop';
  beginReview('tunnel');
  check(!actorRigs[2].root.visible && review.frames[0].length === 1, 'visitor left in solo clip');
  for (const option of ['ball', 'vase', 'pot', 'frame', 'chase']) {
    $('reviewBonk').value = option;
    beginReview('bonk');
    const frames = review.frames, i = review.impacts[0];
    check(review.impacts.length === 1 && frames[i][0].phase === 'びくっとする', option + ' missing contact');
    if (option === 'chase') {
      const land = frames.findIndex(([f]) => f.phase === '前足で着地');
      const run = frames.findIndex(([f]) => f.phase === '追いかける');
      check(land > i && run > land && frames[run].every(f => f.p.y === 0), 'chased before landing');
      check(frames[run].every((f, j) => range(f.p, frames.at(-1)[j].p) > 1.2), 'missing chase');
    }
  }
  endReview();
  check(state() === before, 'replay changed household, cats or props');
}

function checkTrips() {
  function check(v,msg) { if (!v) throw Error(msg); }
  const c = cats[0], other = cats.slice(1).map(o=>({cat:o.id}));
  const pick = (value,nearby=true) => strollCandidate(other,nearby,()=>value);
  t = 100;
  latest = 0;
  act(c,'wait',5);
  check(pick(0) === undefined,'walked while paused');
  paused = false;
  c.temper='explorer';
  Object.assign(c.needs,{curiosity:1,play:1,hunger:0,sleep:0});
  check(pick(.4) === c.id && pick(.4,false) === undefined,'available host ignored');
  c.temper='sleepy';
  check(pick(.4) === undefined && pick(0) === c.id,'no personality bias');
  check(strollCandidate([...other,{cat:c.id}],true,()=>0) === undefined,'second walk');
  for (const mode of ['nap','wash','spar','eat','play','roll']) {
    c.mode = mode;
    check(pick(0) === undefined,'interrupted '+mode);
  }
  act(c,'wait',4);
  const guests = Array.from({length:10},(_,i)=>({id:'trip'+i,profile:{...pets[0]}}));
  count(40,false);
  check(strayIds.length === 35,'wrong initial strays');
  updateVisits([{cat:c.id}],guests);
  check(guestCats.size === 10 && strayIds.length === 25 && plannedCats.length === 39 &&
    !plannedCats.includes(c.id) && new Set(plannedCats).size === 39,'cap or visitor identity');
  updateVisits([],[]);
  check(plannedCats.length === 40 && strayIds.length === 35 && !guestCats.size,'missing replacements');
  for (const p of strayProfiles.values()) {
    check(!p.collar && !p.bell && validMarking(p.marking) && p.marking.version === 2,'invalid stray');
  }
  count(1,false);
  updateVisits([{cat:c.id}],[]);
  check(plannedCats.length === 0 && requested === 1,'away cat lost its slot');
  function step() {
    update(1/60);
    for (const cat of cats) pose(cat,1/60);
  }
  for (let i=0;i<60*50 && cats.length;i++) step();
  check(!cats.length,'last cat stuck inside');
  updateVisits([],[]);
  for (let i=0;i<60*10 && !residents();i++) step();
  check(residents() === 1 && isResident(c) && selected === c,'failed to return');
}

// Ten guests trade places with ten strays while one of the family has to go.
// It used to stand behind everyone else for more than a minute.
function checkBusyDoor() {
  const step = () => { update(1/60); for (const c of cats) pose(c,1/60); };
  seed = 11;
  count(40,false);
  while (cats.length < 40) addCat(false,plannedCats.find(id => !cats.some(c => c.id === id)));
  for (let i=0;i<60*5;i++) step();
  const c = cats.find(o => isOurs(o.id));
  updateVisits([{cat:c.id}],Array.from({length:10},(_,i)=>({id:'busy'+i,profile:{...pets[0]}})));
  let from = t;
  while (cats.includes(c) && t-from < 25) step();
  if (cats.includes(c)) throw Error('our cat is stuck in the queue');
  updateVisits([],[]);
  from = t;
  while (!cats.some(o => o.id === c.id && isResident(o)) && t-from < 25) step();
  if (!cats.some(o => o.id === c.id && isResident(o))) throw Error('our cat cannot get in');
}

function checkStartup() {
  // The first roll sheds fur only during normal, unpaused playback.
  seed = 7;
  paused = false;
  for (let i = 0; i < 60; i++) {
    update(1 / 60);
    for (const c of cats) pose(c, 1 / 60);
  }
  if (!furMesh.visible || !furActive || !furMesh.instanceColor.array.every(Number.isFinite))
    throw Error('missing or invalid shed fur during startup');
}

async function runScenario(browser, scenario) {
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', viewport: { width: 640, height: 420 } });
  try {
    await page.goto(new URL('../src/index.html', import.meta.url).href);
    await page.evaluate(fixedFamily);
    await page.addScriptTag({ content: await bundle(`paused = true; climate.off = true; window.runScenario = ${scenario.toString()};`) });
    await page.evaluate(() => window.runScenario());
    console.log(scenario.name + ' passed.');
  } finally {
    await page.close();
  }
}

function checkEyes() {
  // Check the whole iris as the inner corner lowers, including the junction
  // with the moving pupil when looking up and in at full dilation.
  const m = Array.from({ length: rigCount }, M);
  for (const g of [modelHigh, modelLow, snubHigh, snubLow]) {
    const { position, skinIndex, skinWeight } = g.attributes;
    const face = g === snubHigh || g === snubLow ? 'exotic' : 'classic';
    const seam = [];
    let joins = 0;
    for (let k = 0; k < g.index.count; k += 3) {
      const a = g.index.getX(k);
      const bone = skinIndex.getX(a);
      if (![42, 43, 48, 49].includes(bone)) continue;
      const tri = [a, g.index.getX(k + 1), g.index.getX(k + 2)];
      const joint = tri.some((j) => skinIndex.getX(j) !== bone);
      if (joint) joins++;
      if (joint || tri.some((j) => skinWeight.getW(j) > 0)) seam.push(tri);
    }
    if (!joins) throw Error('pupil is detached from iris');
    const point = (j) => {
      const bone = skinIndex.getX(j);
      const p = V().fromBufferAttribute(position, j);
      const out = p.clone().applyMatrix4(m[bone]);
      const w = skinWeight.getW(j);
      if (w) out.lerp(p.applyMatrix4(m[skinIndex.getW(j)]), w);
      return out.applyMatrix4(eyeInverse[bone % 2]);
    };
    for (const glare of [0, 0.5, 1]) for (const width of [0.32, 0.78, 1, 1.28, 1.58]) {
      for (const yaw of [-0.24, 0.24]) for (const pitch of [-0.2, 0.2]) {
        poseEyes(m, width, 0, yaw, pitch, 0, glare, face);
        for (const tri of seam) {
          const [a, b, c] = tri.map(point);
          if (!(b.sub(a).cross(c.sub(a)).z > 0)) throw Error('folded iris at pupil width ' + width);
        }
      }
    }
    // Compare the actual seam in the eye frame, including both corners.
    // Its centre dips below both ends only in sleep, never in a quick blink.
    for (const asleep of [0, 1]) {
      poseEyes(m, 1, 1, 0, 0, 0, 0, face, asleep);
      for (const lid of [44, 45]) {
        const points = [];
        for (let j = 0; j < position.count; j++) if (skinIndex.getX(j) === lid) points.push(point(j));
        points.sort((a, b) => a.x - b.x);
        const left = points[0], right = points.at(-1);
        const center = (left.x + right.x) / 2;
        const middle = points.filter(p => abs(p.x - center) < 0.001);
        const y = middle.reduce((sum, p) => sum + p.y, 0) / middle.length;
        const dip = min(left.y, right.y) - y;
        if (!(asleep ? dip > 0.002 : dip < 0)) throw Error('incorrect lid curve for ' + face);
      }
    }
  }
}

function checkRolling() {
  seed = 17;
  const check = (ok, msg) => { if (!ok) throw Error(msg + ' at ' + t.toFixed(3)); };
  for (const c of [cats[0], cats[3]]) {
    for (const other of cats) if (other !== c) other.p.set(2, 0, 1);
    c.p.set(0, 0, 0);
    c.dir = c.heading = c.root.rotation.y = 0;
    c.blink = Infinity;
    const side = c.id % 2 ? -1 : 1;
    const axis = (i) => V(0, 1, 0).transformDirection(c.m[i]);
    const paw = (s) => V(s * 0.044, 0.019, 0.127).applyMatrix4(c.m[s > 0 ? 13 : 9]);
    const until = (age) => {
      while (t - c.since < age - 1e-6) {
        const head = axis(39);
        t += 1 / 60;
        pose(c, 1 / 60);
        check(axis(39).dot(head) > 0.95, 'head snapped during roll');
      }
    };
    act(c, 'wait', 1);
    until(1);
    act(c, 'roll', 24);
    const cross = c.rollPlan.find((m) => m.kind === 'across');
    const peek = c.rollPlan.find((m) => m.kind === 'peek');
    check(cross && peek && cross.start < 4.2 && peek.start < 11, 'missing first bout or look');
    check(c.rollPlan.filter((m) => ['across', 'turn', 'rub'].includes(m.kind)).length >= 4, 'too few turns');
    until(cross.start);
    check(axis(2).x * side < -0.9 && paw(-side).y < 0.034, 'wrong starting flank');
    until(cross.start + cross.length * 0.23);
    check(axis(2).y < -0.98 && axis(0).x * side < -0.35 && axis(39).x * side > 0.3, 'head and hips turned together');
    until(cross.start + cross.length * 0.49);
    check(axis(2).x * side > 0.9 && paw(side).y < 0.034 && paw(-side).y > 0.04, 'did not change supporting paw');
    until(cross.start + cross.length * 0.735);
    check(axis(2).y < -0.98 && axis(0).x * side > 0.35, 'did not roll back');
    until(cross.start + cross.length);
    check(axis(2).x * side < -0.9 && paw(-side).y < 0.034, 'did not return to first flank');
    until(peek.start);
    const face = V(0, 0, 1).transformDirection(c.m[39]), lower = paw(-side), cheek = c.head.y;
    until(peek.start + peek.length * 0.28);
    check(face.angleTo(V(0, 0, 1).transformDirection(c.m[39])) > 0.17 && c.eyeOpen > 0.45, 'no glance before head lift');
    until(peek.start + peek.length * 0.64);
    check(c.head.y > cheek + 0.024 && paw(-side).distanceTo(lower) < 0.006, 'expected head lift with resting paw');
    act(c, 'wait', 1);
    until(1);
    act(c, 'roll', 20);
    const next = c.rollPlan.find((m) => m.kind === 'across');
    until(next.start + next.length * 0.5);
    act(c, 'wait', 1);
    until(1);
    check(!c.recline && axis(2).y > 0.98, 'interrupted far flank did not unwind');
    cats[1].p.set(-side * 0.36, 0, 0);
    const crowded = planRoll(c, 24);
    check(!crowded.some((m) => m.kind === 'across') && crowded.some((m) => m.kind === 'rub'), 'rolled into neighbour');
  }
}

function checkRest() {
  paused = true;
  seed = 57;
  const check = (ok, message) => {
    if (!ok) throw new Error(message + ' at ' + t.toFixed(3));
  };
  const fur = fuzz.attributes;
  for (const [i, ear] of ears.entries()) {
    let expected = 0,
      attached = 0;
    ear.traverse((o) => {
      if (o.material === strand) expected += o.geometry.attributes.position.count;
    });
    for (let j = 0; j < fur.position.count; j++) {
      if (fur.skinIndex.getX(j) !== 40 + i) continue;
      check(fur.skinWeight.getX(j) === 1 && fur.position.getX(j) > 0 === (i === 1), 'wrong pinna');
      attached++;
    }
    check(expected > 0 && attached === expected, 'detached ear strands');
  }

  // Exercise both directions of the roll, including the heavier body shape.
  for (const c of [cats[0], cats[3]]) {
    c.alertUntil = 0;
    c.blink = Infinity;
    const step = (frames) => {
      for (let f = 0; f < frames; f++) {
        t += 1 / 60;
        pose(c, 1 / 60);
        check(
          c.m.every((m) => m.elements.every(Number.isFinite)),
          'invalid transform',
        );
      }
    };
    act(c, 'wait', 1);
    step(60);
    act(c, 'listen', 7.4);
    step(33);
    check(
      V(0, 0.221, -0.129).applyMatrix4(c.m[0]).y < V(0, 0.214, 0.115).applyMatrix4(c.m[2]).y,
      'pelvis should settle first',
    );
    step(74);
    const cheek = c.head.y;
    check(cheek < 0.065 && max(abs(c.earFocus0), abs(c.earFocus1)) > 0.1, 'ear should move before head');
    step(33);
    check(c.head.y > cheek + 0.035, 'expected head lift');
    step(153);
    check(c.head.y < 0.065 && max(abs(c.earFocus0), abs(c.earFocus1)) > 0.05, 'ear-only response');
    step(44);
    const side = c.id % 2 ? -1 : 1;
    hear(c, c.p.clone().add(V(side, 0, 0).applyQuaternion(rot(0, c.dir))), 0.73);
    step(5);
    check(c.head.y < 0.065 && side * (c.earFocus0 + c.earFocus1) > 0.25, 'sound should turn ear first');
    step(23);
    check(c.head.y > 0.093 && side * c.listenYaw > 0.4, 'head should follow sound');

    act(c, 'roll');
    const plan = c.rollPlan;
    const until = (age) => step(Math.round((age - (t - c.since)) * 60));
    const turn = plan.find((m) => m.kind === 'turn');
    check(c.timer >= (c.habit.linger ? 48 : 18) && turn, 'missing extended roll');
    until(turn.start + 0.49 * turn.length);
    const chest = () => V(0, 1, 0).transformDirection(c.m[2]);
    check(chest().y < -0.95, 'belly should face up');
    const axis = chest();
    act(c, 'roll');
    step(1);
    check(c.rollPlan === plan && axis.dot(chest()) > 0.99, 'repeat command rewound the roll');
    until(turn.start + turn.length);
    check(abs(chest().y) < 0.32, 'expected return to the flank');
    until(c.timer - 0.8);
    check(c.head.y > 0.104, 'should lift head before standing');
    act(c, 'wait', 1);
    step(60);
    check(!c.recline && chest().y > 0.95, 'interrupted rest did not unwind');
    act(c, 'roll');
    const nextTurn = c.rollPlan.find((m) => m.kind === 'turn');
    check(nextTurn.length !== turn.length, 'identical timing across bouts');
    until(nextTurn.start + 0.49 * nextTurn.length);
    act(c, 'wait', 1);
    step(1);
    check(chest().y < -0.8, 'interruption snapped to standing');
    step(50);
    check(!c.recline && chest().y > 0.95, 'roll should unwind after interruption');

    act(c, 'tail', 5.6);
    step(60);
    const angles = [22, 38].map(() => []);
    for (let n = 0; n < 32; n++) {
      step(6);
      [22, 38].forEach((bone, i) => angles[i].push(V(0, 0, -1).transformDirection(c.m[bone]).x));
    }
    const [base, tip] = angles.map((a) => Math.max(...a) - Math.min(...a));
    check(tip > 0.2 && base < tip * 0.5, 'tail tip should move independently');
  }

  // The following pair exercise runs its own clock with only two actors.
  cats.length = 2;
  count(2);
  const [visitor, host] = cats;
  check(host.mode === 'roll' && host.rollPlan?.length >= 4, 'missing initial roll');
  const advance = (frames) => {
    for (let i = 0; i < frames; i++) {
      t += 1 / 60;
      stepGroup(1 / 60);
      for (const cat of cats) pose(cat, 1 / 60);
    }
  };
  for (const posture of ['roll', 'curled', 'side']) {
    const mode = posture === 'roll' ? 'roll' : 'nap';
    const side = posture === 'curled' ? 1 : -1;
    host.habit = mode === 'roll' ? laidBack : { ...laidBack, sprawl: +(posture === 'side'), bellyUp: 0 };
    for (const cat of cats) {
      resetSlip(cat);
      cat.ground = null;
      cat.speed = cat.actual = 0;
      cat.dir = cat.heading = cat.root.rotation.y = cat === host ? 0 : -side * PI / 2;
    }
    host.p.set(0, 0, 0);
    visitor.p.set(side, 0, 0);
    host.quietUntil = 0;
    act(host, mode);
    act(visitor, 'wait', 60);
    advance(150);
    const { since, timer, rollPlan } = host;
    check(timer >= (mode === 'nap' ? 65 : 48), 'short rest for a homebody');
    check(pair(visitor, 'spar'), 'visitor could not approach');
    for (let i = 0; i < 300 && visitor.mode === 'meet'; i++) advance(1);
    check(visitor.mode === 'tease', 'visitor did not reach the paws');
    advance(47);
    const paw = host.paws[side > 0 ? 1 : 0];
    check(side * paw.position.x > 0.16 && host.head.y > 0.096, 'no paw or head response');
    check((posture === 'curled' ? host.curl : host.recline) > 0.95, 'host stood up to swat');
    advance(44);
    check(!host.partner && !visitor.partner && visitor.mode === 'walk', 'pair did not separate');
    check(!pair(visitor, 'tease'), 'immediate repeat visit');
    advance(120);
    check(range(visitor.p, host.p) > 0.68, 'visitor did not retreat');
    check(host.mode === mode && host.since === since && host.timer === timer, 'rest restarted');
    check(!host.p.length() && host.dir === 0, 'host displaced');
    if (mode === 'roll') {
      check(host.rollPlan === rollPlan && host.rolling > 0.99, 'roll did not resume');
      const later = rollPlan.find((m) => m.start > t - since && m.kind === 'turn');
      check(later, 'no later turn');
      act(visitor, 'wait', 100);
      advance(Math.round((later.start + 0.49 * later.length - (t - since)) * 60));
      check(V(0, 1, 0).transformDirection(host.m[2]).y < -0.95, 'roll became motionless');
    }
    check(pair(visitor, 'pursue', true), 'manual invitation failed');
    disconnect(visitor);
    check(host.mode === mode && !host.partner && host.since === since, 'recall woke the host');
  }
  host.habit = laidBack;
  select(host);
  doAction('walk', V(0, 0, 1));
  advance(90);
  check(host.p.z > 0.2, 'manual command did not wake the cat');
}
