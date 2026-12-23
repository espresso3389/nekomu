// What the cats do with each other and with the things in their rooms, on top
// of the poses that any cat knows. `pose` calls these at fixed points.
// Each takes the scene `k` and moves vectors in place.

// Before the body settles: whatever may wake a sleeper or change how it lies.
function roomStart(c, age, dt) {
  const { mode } = c;
  const fade = (key, goal, rate) => c[key] = damp(c[key] || 0, goal || 0, rate, dt);
  const shows = roomShows(c, age, dt), bite = plushBiteAge(c), pickup = restPulse(bite, 0, 0.45, 0.72, 1.22);
  const pulling = mode === 'tug' && !c.snatch, tug = fade('tug', +pulling, 11), contest = pulling ? tugFrame(c, age) : null;
  const recoiling = mode === 'plushRecoil';
  const pull = contest ? tug * contest.pull : recoiling ? 1.32 * sm(0.14, 0, age) : 0;
  const swing = fade('tugSwing', contest?.swing, 17 + 26 * (contest?.drive || 0));
  const dispute = c.foodFight ? mealGuardFrame(c, age) : null;
  const pain = c.bonk?.kind === 'hurt' ? c.bonk.strength : 0;
  const reply = c.partner?.mode === 'tease' ? teaseFrame(c.partner, t - c.partner.since) : null;
  const guard = mode === 'highNap' && c.partner?.mode === 'reachBed' ? defendBed(c) : null;
  const rim = rimFrame(c, age, dt), jerk = rim ? rim.jerk * rim.weight : 0, tube = tubePose(c), wake = guard?.wake ?? reply?.wake ?? 0;
  return {
    age, shows, bite, pickup, tug, contest, pull, swing, dispute, reply, guard, wake, rim, jerk, tube,
    recoilPlush: recoiling ? restPulse(age, 0, 0.11, 0.17, 0.55) : 0,
    bend: mode === 'eat' ? 1 : mode === 'drink' ? 1.06 : mode === 'sniff' ? 1.15 :
      dispute?.bend ?? 0.9 * (mode === 'plushDrop' ? restPulse(age, 0.08, 0.51, 0.84, 1.29) : pickup),
    threat: dispute?.warn || 0, bonk: fade('bonkPose', pain, 14), painAge: age / (0.3 + 0.7 * pain),
    swat: reply?.swat || 0, stir: 1 - (1 - wake) * (1 - jerk),
  };
}
// Once it is clear how the cat lies or sits.
function roomScene(c, dt, k) {
  const { mode } = c, { age, shows, dispute, tube, bonk, painAge } = k;
  const fade = (key, goal, rate) => c[key] = damp(c[key] || 0, goal || 0, rate, dt);
  const lt = litterFrame(c, age, dt), claws = clawFrame(c, age), hd = handFrame(c, age, dt), rb = rubFrame(c, age, dt);
  const mutual = groomFrame(c, age), sp = sitPlayFrame(c), groomLean = fade('groomLean', mode === 'groomed' ? mutual?.lean : 0, 4);
  const action = interaction(c, age, dt), grip = wrestlingPose(c, dt), D = c.insideStep;
  const duel = fade('duel', action?.warn, 14), spar = mode === 'spar' ? duel : 0;
  // Show the flank first, then square the shoulders before the first swat.
  const warning = action?.warning, stance = action?.stance;
  const display = warning ? spar * sm(warning.release + 0.28, warning.release, age) : 0;
  const lowGuard = display * (warning?.low || 0);
  const slap = action?.reach || 0, recoil = action?.flinch || 0, raise = action?.lift || 0;
  let tilt = 0;
  if (action?.bump) tilt -= action.bumpSide * action.bumpPush * 0.24;
  // The hips rise and shift to one side, with the chest still facing the other cat.
  const meeting = (mode === 'meet' && c.social === 'spar') || mode === 'spar' ||
    (c.skirmish?.guarded && (c.skirmish.phase === 'chase' || c.skirmish.phase === 'counter' ||
      (c.skirmish.phase === 'attack' && c.skirmish.kind === 'dash')));
  // Start drawing the muzzle back on the last stride, before the warning pose takes over.
  const distance = meeting && c.partner ? 2 * range(c.p, c.partner.p) / (c.size + c.partner.size) : Infinity;
  const { evade = 0, sway = 0, dip = 0, stumble = 0, late = 0, leanAway = 0, wince = 0 } = action ?? {};
  const sinceClap = t - (c.flinchAt ?? -Infinity);
  const nuzzle = fade('nuzzle', action?.cheek, 12);
  return Object.assign(k, {
    lt, claws, hd, rb, mutual, sp, groomLean, action, grip, D, duel, spar, warning, stance, display, lowGuard, slap, recoil, raise, tilt, nuzzle,
    evade, sway, dip, stumble, late, leanAway, wince, sinceClap,
    toyWarn: duel - spar, rise: stance?.rise || 0, flank: display * (warning?.flank || 0),
    hiss: dispute ? dispute.hiss : warning ? (display - 0.14 * lowGuard) * restPulse(age - warning.start, 0.1, 0.32, 0.49, 0.7) : 0,
    protest: mode === 'bonk' ? duel : 0,
    cheek: mutual?.cheek ?? 0, breakTime: mutual?.rest ?? 0, lick: mutual?.lick ?? 0.5 + 0.5 * sin(age * 10.6),
    boxTilt: D?.inspect || 0, lunge: action?.drive ?? slap, deflect: action?.deflect || 0,
    drawBack: sm(0.78, 0.54, distance) * (1 - spar), awayAbs: abs(leanAway),
    // Keep a low, coiled, hunched fighting posture instead of standing tall
    // and stiff-legged during ordinary sparring (preserve the high arch for display).
    sparLow: spar * (1 - display) * (1 - (stance?.lift || 0)),
    // Match heights fully for contact, but leave room for the arch while hissing.
    sparHeight: spar && c.partner ? spar * (1 - 0.34 * display) * (c.partner.size / c.size - 1) : 0,
    windUp: spar ? (action?.wind || 0) : 0, strikePaw: spar ? (action?.paw || 0) : 0, fullReach: spar ? (action?.jitter?.fullReach || 0) : 0,
    punch: !!action?.paw && (mode === 'spar' || mode === 'punch' || mode === 'tease'),
    surprise: c.prank?.b === c && c.prank.hit ?
      restPulse(sinceClap, 0, 0.055, 0.13, 0.49) * (c.prank.response === 'play' ? 0.27 : 0.9) : 0,
    bonkShake: bonk > 0.01 ? bonk * sm(0.22, 0.38, age) * sm(1.42, 1.02, painAge) * sin(age * 34) : 0,
    chew: shows.chew, tubed: !!tube,
  });
}
// Is there anything beyond the poses that every cat knows?
const roomActs = (c, k) => !!(c.snatch || k.tube || k.lt || k.claws || k.hd || k.rb || k.sp || k.action || k.grip || k.D || k.mutual || k.dispute || k.contest || k.reply || k.guard || k.rim || c.prank || c.skirmish || c.windowPaw) ||
  [k.duel, k.bonk, k.drawBack, k.tug, k.pull, k.swing, k.recoilPlush, k.groomLean, k.nuzzle, k.shows.groom, k.shows.receive].some((v) => abs(v) > 1e-12);

// Shift the hips and the chest. Returns how much the waist follows.
function roomBody(c, k, rear, chest) {
  const { age, action, stance, D, lt, claws, tube, bonk, display, lowGuard, spar, sparLow, flank, recoil, slap, raise, lunge, contest, swing } = k;
  if (c.snatching) {
    const until = c.snatch.since + c.snatch.hit - t;
    const creep = c.snatch.style === 'rear' ? sm(0, 0.42, t - c.snatch.since) * sm(0.06, 0.32, until) : 0;
    rear.y -= 0.021 * creep;
    chest.y -= 0.038 * creep + 0.034 * restPulse(-until, -0.32, -0.19, -0.12, 0.03);
    if (c.snatch.outcome === 'counter') {
      const recoil = restPulse(-until, 0.01, 0.11, 0.16, 0.34);
      chest.z -= 0.041 * recoil;
      chest.y += 0.043 * recoil;
    }
  } else if (c.snatch?.outcome === 'counter') {
    const guard = restPulse(t - c.snatch.since - c.snatch.hit, -0.23, -0.07, 0.089, 0.24);
    chest.x -= 0.015 * c.snatch.side * guard;
    chest.y += 0.038 * guard;
  }
  if (action?.bump) {
    chest.x += action.bumpSide * action.bumpPush * 0.068;
    rear.x += action.bumpSide * action.bumpPush * 0.036;
  }
  if (bonk > 0.005) {
    const hop = hump(cl(age / 0.32)) * 0.048 * bonk;
    const wince = sm(0.06, 0.26, age) * sm(1.35, 0.75, k.painAge) * bonk;
    chest.y += hop - 0.034 * wince;
    rear.y += hop * 0.75 - 0.022 * wince;
  }
  if (D) {
    const [fl, fr, hl, hr] = D.feet;
    rear.y += D.rearY + 0.005 * (hl.lift + hr.lift);
    chest.y += D.chestY + 0.006 * (fl.lift + fr.lift);
    rear.x += 0.009 * (hl.lift - hr.lift);
    chest.x += 0.011 * (fl.lift - fr.lift);
  }
  if (lt) {
    rear.y += lt.rearY;
    rear.z += lt.rearZ;
    chest.y += lt.chestY;
    chest.z += lt.chestZ;
  }
  if (claws) clawBody(c, claws, rear, chest);
  if (tube?.top) chest.y -= 0.042 * tube.lean;
  else if (tube) {
    rear.y -= 0.028 * tube.low + 0.036 * (tube.hide || 0);
    chest.y -= 0.043 * tube.low + 0.055 * (tube.hide || 0);
    chest.z -= 0.023 * tube.meet;
    if (!tube.guest) chest.x += 0.037 * tube.tilt;
    if (tube.lookout) lookoutBody(c, tube.lookout, rear, chest);
    if (tube.nest) {
      chest.y += tube.lift;
      rear.y -= tube.lift * 0.3;
    }
  }
  // A cat that spars gives way less than one in front of a toy.
  if (spar) rear.y += 0.025 * recoil, chest.y -= 0.027 * recoil, chest.z += 0.014 * recoil;
  rear.y += 0.041 * display - 0.024 * sparLow;
  rear.x += 0.077 * flank;
  chest.x -= 0.01 * flank;
  // One cat turns broadside. The other braces lower and farther back,
  // bending its legs over the planted paws rather than sliding the root.
  rear.y -= 0.051 * lowGuard;
  chest.y -= 0.044 * lowGuard;
  rear.z -= 0.013 * lowGuard;
  chest.z -= 0.018 * lowGuard;
  chest.y += 0.019 * display - 0.032 * sparLow + 0.075 * k.sparHeight;
  chest.z += -0.03 * display - 0.015 * (spar + k.drawBack) + 0.043 * (lunge - slap);
  chest.x += 0.009 * k.deflect + 0.019 * spar * lunge * (action?.paw || 0);
  if (action?.sweep != null) {
    chest.x += action.paw * action.sweep * (0.014 * raise - 0.023 * slap);
    chest.y += (1 - action.sweep) * (0.013 * raise - 0.018 * slap);
  }
  rear.z -= 0.006 * spar;
  if (k.dispute) {
    chest.x += k.dispute.sway;
    chest.z += k.dispute.lean;
    chest.y -= 0.024 * k.dispute.flinch;
    rear.x -= 0.38 * k.dispute.sway;
  }
  const { evade, sway, dip, stumble, late, leanAway, wince, awayAbs, windUp, strikePaw, fullReach } = k;
  const { bias: sparBias = null, lapse = 0 } = action ?? {};
  rear.x += 0.022 * sway - 0.016 * leanAway;
  rear.y -= 0.014 * evade + 0.047 * stumble + 0.015 * awayAbs + 0.014 * recoil * spar;
  chest.x += 0.041 * sway + 0.018 * late * (c.sparPaw || 0) + 0.032 * leanAway + 0.018 * k.deflect;
  chest.z -= 0.045 * evade + 0.017 * stumble + 0.01 * awayAbs + 0.034 * recoil * spar;
  chest.y -= 0.041 * dip + 0.058 * stumble + 0.014 * awayAbs + 0.012 * recoil * spar;
  // Load weight back on the windup, then drive the whole torso forward
  // into the strike instead of keeping three feet stiffly planted.
  // On full-extension strokes, keep the chest slightly further back so the
  // foreleg opens straight out to its full reach instead of cramping.
  if (spar && !stance) {
    rear.y += (-0.024 * windUp + 0.018 * lunge) * (1 - display);
    rear.z += (-0.014 * windUp + 0.022 * lunge - 0.014 * fullReach * windUp) * (1 - display);
    chest.z += (-0.022 * windUp + (0.028 - 0.02 * fullReach) * lunge - 0.018 * fullReach * windUp) * (1 - display);
    chest.y -= 0.016 * lunge * (1 - display);
    chest.x += 0.022 * strikePaw * windUp * (1 - display);
  }
  if (sparBias && spar) {
    const bw = spar * (1 - display) * (1 - (stance?.lift || 0)) * (1 - 0.6 * slap);
    rear.y -= sparBias.crouch * bw;
    chest.y -= 0.7 * sparBias.crouch * bw;
    chest.z += sparBias.lean * bw;
    rear.z += 0.5 * sparBias.lean * bw;
    rear.x += 0.048 * sparBias.angle * bw;
    chest.x -= 0.022 * sparBias.angle * bw;
  }
  if (lapse && spar) {
    chest.y += 0.016 * lapse;
    rear.y += 0.012 * lapse;
  }
  if (wince && spar) {
    chest.y -= 0.022 * wince;
    chest.z -= 0.018 * wince;
    rear.y -= 0.016 * wince;
  }
  if (stance?.boxing) {
    const { lift, push, yieldBack, brace, heightBias = 0 } = stance;
    const match = cl(c.partner.size / c.size - 1, -0.22, 0.22);
    // Keep the hips dropped and the upper back slightly hunched forward
    // rather than standing bolt-upright like a mannequin.
    const height = 0.174 + heightBias + 0.036 * push - 0.058 * yieldBack + 0.096 * match;
    rear.y = mix(rear.y, height, lift) - 0.034 * brace;
    rear.z = mix(rear.z, -0.028 - 0.026 * yieldBack - 0.012 * awayAbs, lift);
    chest.y = mix(chest.y, height + 0.184 + 0.5 * heightBias - 0.012 * push + 0.045 * match - 0.042 * dip - 0.016 * awayAbs, lift);
    chest.z = mix(chest.z, 0.012 + 0.024 * push + 0.018 * lunge - 0.02 * yieldBack - 0.036 * evade - 0.026 * awayAbs - 0.022 * recoil + 0.026 * stance.reachIn, lift);
    chest.x += (0.038 * leanAway - 0.022 * strikePaw * lunge + (sparBias ? 0.024 * sparBias.angle : 0)) * lift;
  } else if (stance) {
    rear.y -= 0.041 * stance.lift + 0.031 * stance.brace;
    rear.z += 0.026 * stance.lift;
    chest.y += 0.122 * k.rise - 0.012 * stance.brace;
    chest.z -= 0.047 * k.rise + 0.016 * stance.brace;
  }
  if (action?.coil) {
    // Set the hips over the rear feet. Keep the free shoulder low and
    // the head behind it while the paw probes beyond the muzzle.
    const { coil, paw = c.sparPaw, wary } = action;
    rear.y -= coil * (wary ? 0.054 : 0.024);
    rear.z -= coil * (wary ? 0.042 : 0.016);
    rear.x -= paw * coil * (wary ? 0.034 : 0.009);
    chest.y -= coil * (wary ? 0.064 : 0.024);
    chest.x += paw * coil * (wary ? 0.016 : 0.009);
    chest.z -= coil * (wary ? 0.022 : 0.006);
  }
  // Brace on the forepaws. Each cat yields as the other pulls, then both
  // lean back on the last pull and spring away when the stitching gives.
  chest.y -= 0.03 * k.tug - 0.015 * k.recoilPlush + 0.009 * abs(swing);
  chest.x += 0.012 * swing;
  rear.x -= 0.006 * swing;
  rear.y -= 0.014 * (contest?.drive || 0) + 0.012 * k.recoilPlush;
  chest.z -= 0.016 * k.pull + 0.023 * k.recoilPlush;
  rear.z -= 0.009 * k.pull + 0.014 * k.recoilPlush;
  if (k.hd?.paw) chest.x -= 0.018 * k.hd.paw * k.hd.grab;
  return V(0.018 * flank, 0.008 * spar + 0.022 * sparLow + 0.022 * display - 0.004 * lowGuard + 0.023 * k.boxTilt + (lt?.waistY || 0),
    stance?.boxing ? -0.036 * stance.lift : 0);
}
// What each part of the trunk adds before it lies or loafs: sideways, up, yaw, roll and pitch.
function roomTwist(k, i) {
  const { jerk, guard, flank, swing, spar, display, strikePaw, windUp, lunge, leanAway, deflect, recoil, awayAbs } = k;
  const guards = guard && i === 2;
  let yaw = (i - 1) * 0.09 * swing - (i === 0 ? 0.23 : 0.39) * flank, roll = 0.04 * i * swing;
  if (spar) {
    // Twist the spine into a strike and arch/twist away when trying to avoid one.
    yaw += (i - 1) * (strikePaw * (0.22 * windUp - 0.30 * lunge) + 0.24 * leanAway) + (i === 2 ? 0.16 * deflect : 0);
    roll += (0.10 + 0.09 * i) * (strikePaw * (0.62 * windUp - 0.82 * lunge) - 1.15 * leanAway);
  }
  return [guards ? 0.037 * guard.swat : 0, i * 0.014 * jerk + (guards ? 0.028 * k.wake : 0), yaw, roll,
    (i - 1) * (0.16 * spar + 0.26 * display - 0.16 * spar * (recoil + 0.5 * awayAbs))];
}
function roomSpine(k, i, p, pitch, yaw, roll) {
  if (k.rb) ({ pitch, yaw, roll } = rubSpine(k.rb, i, p, pitch, yaw, roll));
  if (k.grip) ({ pitch, yaw, roll } = wrestlingSpine(k.grip, i, p, pitch, yaw, roll));
  return { pitch, yaw, roll };
}
// Where the head is before it rises above the floor.
function roomNeck(c, k, hp) {
  const { groom, receive } = k.shows, { mutual, breakTime } = k;
  hp.x += 0.022 * receive - 0.015 * groom * k.cheek;
  hp.y += 0.013 * groom - 0.013 * groom * k.lick - 0.093 * receive - 0.033 * k.tilt;
  hp.z += 0.045 * groom - 0.017 * receive - 0.023 * groom * breakTime;
  if (k.action?.wary) hp.z -= 0.033 * k.action.coil;
  if (c.mode === 'reachBed') hp.z -= 0.039 * k.slap;
  // Only the giver follows individual strokes with its chin.
  if (mutual) {
    hp.y += 0.024 * groom * breakTime + 0.009 * receive * mutual.relax;
    hp.y += (0.116 * (c.partner.size / c.size - 1) - 0.023 * receive) * mutual.ease;
  }
}
// In a fight. `to` holds the pitch and the look, which it may change.
function roomHead(c, k, chest, hp, to) {
  const { action, stance, spar, display, sparLow, lunge, slap, rise, deflect, leanAway, sway, dip, recoil } = k;
  // Let the shoulder lead the strike without pushing both muzzles together.
  hp.z -= 0.034 * k.drawBack + 0.025 * (spar + k.drawBack) * lunge - 0.022 * rise;
  // Clear the fleeing cat's rump as the shoulder comes forward.
  if (action?.swat && c.skirmish) {
    hp.y += 0.052 * action.swat;
    hp.z -= 0.051 * action.swat;
  }
  to.pitch += 0.11 * rise;
  if (stance?.boxing) {
    hp.z = mix(hp.z, chest.z + 0.052 - 0.016 * stance.yieldBack, stance.lift);
    hp.y += 0.004 * stance.lift;
    to.pitch += (0.14 - 0.23 * stance.yieldBack) * stance.lift;
  }
  if (sparLow > 0.001) {
    // Pull the head down between the shoulders into a low, coiled glare.
    hp.y -= 0.022 * sparLow;
    hp.z -= 0.012 * sparLow;
    to.pitch += 0.08 * sparLow;
  }
  hp.x += 0.023 * deflect + 0.022 * leanAway + 0.036 * sway;
  hp.z -= 0.049 * k.evade + 0.008 * k.awayAbs + 0.024 * recoil * spar;
  hp.y -= 0.032 * dip;
  to.look -= 0.35 * sway;
  to.pitch += 0.24 * dip - 0.18 * recoil * spar;
  if (spar && action.paw) hp.x -= 0.019 * action.paw * slap;
  if (action?.lapse && spar) {
    to.look += (c.sparPaw || 1) * 0.26 * action.lapse;
    to.pitch -= 0.09 * action.lapse;
  }
  to.look += 0.42 * deflect + 0.28 * leanAway;
  hp.y -= 0.021 * spar * (recoil - abs(deflect));
  // Keep the crown just above the hollow behind the ears. The low neck
  // reaches along the angled torso, the muzzle turns back to the other cat.
  hp.y -= 0.033 * display;
  hp.z += 0.041 * display - 0.011 * k.lowGuard;
  hp.x -= 0.016 * k.flank;
  to.pitch -= (0.035 + 0.65 * k.sparHeight) * display;
  to.look += 0.21 * k.flank;
  hp.y += 0.048 * k.sparHeight - 0.015 * k.boxTilt;
  to.pitch += 0.38 * k.boxTilt;
}
// Once a sleeper's head has settled. Returns what it adds to the angles of the head.
function roomWake(c, k, hp, to) {
  const { wake, jerk, guard, nuzzle, pull, swing, recoilPlush, bonk, bonkShake, cheek, groomLean } = k, { groom, receive } = k.shows;
  hp.y += 0.067 * (c.curl || 0) * wake + 0.052 * jerk;
  hp.z += 0.031 * jerk;
  if (guard) {
    hp.x = mix(hp.x, 0.079, wake);
    hp.z = mix(hp.z, 0.052 * cos(guard.turn), wake);
  }
  hp.x += 0.026 * swing - 0.022 * nuzzle;
  hp.y += 0.009 * nuzzle + 0.009 * pull + 0.012 * recoilPlush + 0.09 * (1 - c.size) * k.tug;
  hp.z -= 0.008 * pull + 0.016 * recoilPlush;
  to.look += 0.43 * swing;
  to.pitch -= 0.09 * (k.contest?.drive || 0);
  return V(0.25 * k.tilt + 0.26 * bonk * sm(1.25, 0.25, k.painAge),
    -0.31 * receive + 0.34 * bonkShake + 0.15 * groomLean - 0.16 * cheek * groom,
    0.42 * swing + 0.42 * bonkShake + 0.17 * groomLean - 0.32 * receive + 0.13 * cheek * groom);
}
function roomTurn(k, hp, headQ) {
  if (k.rb) rubHead(k.rb, hp, headQ);
  if (k.grip) wrestlingHead(k.grip, hp, headQ);
}
// The last word on where the head goes. `sleep` tells how the body dreams and twitches.
function roomReach(c, k, hp, headQ, dt, sleep) {
  const { mode } = c, { age, jerk, hd, claws, wake, guard, reply, mutual, sp, tube, dispute } = k, curl = c.curl || 0;
  if (jerk) headQ.slerp(rot(-0.12, 2.1, 0.48), jerk);
  if (hd) handHead(c, hd, hp, headQ);
  if (claws) {
    hp.z -= (claws.floor ? 0.004 : 0.05) * claws.weight;
    hp.y += 0.024 * claws.weight + 0.012 * claws.startle;
    if (claws.site.kind === 'shoji') shojiHead(c, claws, hp, headQ);
  }
  if (wake && curl) headQ.slerp(guard ? rot(0.21, max(guard.turn, 0.8), 0.08) : rot(0.09, 1.83, 0.14), wake * curl);
  if (reply?.part === 'face') {
    hp.z -= 0.017 * reply.react;
    headQ.multiply(rot(-0.16 * reply.react, -restingPaw(c) * 0.42 * reply.react));
  } else if (reply?.part === 'head') {
    headQ.multiply(rot(0.23 * reply.react, 0, -restingPaw(c) * 0.31 * reply.react));
  }
  if (mutual && mode === 'groom') groomContact(c, mutual, hp, headQ, k.shows.groom);
  if (sp) sitPlayHead(c, sp, hp, headQ);
  if (mode === 'eat' && foodDrop.sharing && mealPose(c)) {
    hp.z -= cl(hp.z + 0.073 - localFoot(c, food.position).z, 0, 0.03) * foodDrop.sharing;
  }
  lowerToDrink(c, hp, headQ, k.shows.lap, age, dt, milkShare(c));
  if (dispute) mealGuardHead(c, dispute, hp, headQ);
  if (c.snatch) snatchHead(c, hp, headQ);
  if (tube) tubeHead(c, tube, hp, headQ);
  // The curled sleeper's cheek follows its supporting wrist. On the
  // flank only the upper paw moves, leaving the cheek on the floor.
  hp.y += 0.012 * sleep.twitch * sleep.nestle;
  if (sleep.startle) headQ.multiply(rot(0.075 * sleep.startle, 0, -0.055 * sleep.side * sleep.startle));
  if (c.lostPlush && t - c.lostPlush.at < 0.64 && !c.snatch && !c.flight) {
    const delay = t - c.lostPlush.at;
    const jerk = restPulse(delay, 0, 0.078, 0.11, 0.34);
    hp.y += 0.032 * jerk;
    hp.z -= 0.031 * jerk;
    headQ.slerp(rot(-0.14, c.lostPlush.side * 0.68), restPulse(delay, 0.041, 0.17, 0.29, 0.64));
  }
  if (!review && !c.flight && !c.place && !c.partner && (walksOnGround(mode) || mode === 'wait' || mode === 'sit'))
    clearFurniture(c, hp, headQ);
  if (c.plush && (mode === 'plushPick' || mode === 'plushDrop')) reachPlush(c, hp, headQ, k.bite, age);
}
// How far the lids are down, at least.
function roomLids(c, k) {
  const { age, sp, recoil, grip, bonk, tube, hd, mutual, shows } = k;
  return max(
    shows.tailShow * 0.87 * sm(1, 1.46, age) * sm(2.19, 1.72, age),
    k.nuzzle * 0.96,
    sp && !sp.isGiver ? sp.relax * sp.groomEase * 0.78 : 0,
    c.mode === 'spar' ? sm(0, 0.6, recoil) * 0.9 : 0,
    grip ? grip.weight * grip.fold * (0.38 + 0.51 * max(grip.impact, grip.heave)) : 0,
    bonk * sm(1.35, 0.35, k.painAge) * 0.95,
    shows.pet * (mutual ? 0.38 + 0.58 * mutual.relax : 0.96),
    (tube?.hide || 0) * 0.82,
    0.93 * (hd?.press || 0),
    k.rb?.closed || 0,
    k.dispute?.flinch || 0,
  );
}
const roomGlare = (c, k) => (0.72 * k.spar + 0.28 * k.display + k.protest + 0.91 * k.threat) * (0.94 + 0.06 * cos(c.offset));
const roomBristle = (k) => 0.62 * k.spar + 0.38 * k.display + k.protest + 0.76 * k.threat;
// How flat the ears lie at least, how still they are, and what each adds to its angles.
function roomEars(c, k, curl) {
  const { spar, display, recoil, grip, hd, rb, lt, tube, claws, jerk, guard, reply, nuzzle, swat } = k;
  // Fan the ears out with the tips still raised. Each cat holds a slightly
  // different angle and pins them closer to the skull when it recoils.
  const lift = (0.8 * spar + 0.2 * display - 0.15 * k.lowGuard) * (1 - 0.58 * recoil) * (1 - 0.52 * k.wince) * (1 - 0.8 * (grip?.fold || 0));
  const tilt = 0.56 + 0.09 * cos(c.offset), press = hd?.press || 0, dozes = tube?.closed || 0;
  return {
    flat: max(k.threat, (tube?.low || 0) * 0.51 * (1 - (tube?.lookout?.up || 0)), 0.44 * k.tug,
      reply?.angry ? k.wake * 0.84 : 0, claws?.face ? claws.peek * 0.9 : 0),
    quiet: max(spar, 0.8 * k.shows.tailShow, lt?.earQuiet || 0),
    each: [-1, 1].map((s) => {
      const focus = guard ? -0.31 * k.wake : -s * 0.37 * jerk;
      return [0.59 * lift - 0.23 * nuzzle - 0.17 * press + 0.14 * (hd?.urge || 0) + (lt?.earX || 0) + (rb?.earX || 0),
        s * 0.66 * lift,
        -s * (0.21 * (max(curl, dozes) - curl) + 0.12 * press - (tilt + 0.04 * s) * lift) + s * ((lt?.earZ || 0) + (rb?.earZ || 0)),
        focus];
    }),
  };
}
// The mouth: how far it opens for a threat or a bite, and the tongue on another's coat.
function roomMouth(c, k) {
  const { sp, mutual, grip, shows } = k, grooming = sp?.isGiver ? sp.groomEase : 0;
  return {
    hiss: k.hiss, nip: grip?.top && grip.bite ? 0.61 * sin(PI * grip.bite) : 0, cloth: plushJaw(c, k.bite, k.age),
    lick: shows.groom * sm(0.06, 0.82, k.lick) + (grooming && grooming * sm(0.06, 0.82, sp.lick)),
    sweep: mutual && c.mode === 'groom' ? mutual.sweep : grooming > 0.05 ? sp.sweep : null,
  };
}
// Where a paw goes. Returns the angles of the paw, where they are not the usual ones.
function roomFoot(c, k, l, foot, chest) {
  const { action, stance, spar, display, flank, slap, raise, lunge, strikePaw, awayAbs, leanAway, D, lt, age } = k;
  const front = l < 2, s = l % 2 ? 1 : -1, striking = front && action && s === action.paw;
  if (display) {
    foot.x += front ? s * 0.013 * display : 0.077 * flank + s * 0.014 * display;
    if (front) foot.z -= 0.014 * display;
    foot.z += (front ? 0.018 : -0.016) * s * flank;
  }
  if (spar && action?.bias && !stance && !striking) {
    foot.z += s * action.bias.stagger * (1 - display) * (front ? 1 : 0.72);
  }
  // Unweight the near paw when leaning away from a blow, and drive off
  // the trailing hind paw when committing weight into a strike.
  if (spar && !stance && !striking) {
    if (front && awayAbs > 0.05 && s === -Math.sign(leanAway)) {
      foot.y += 0.024 * awayAbs;
      foot.z -= 0.026 * awayAbs;
    }
    if (!front && lunge > 0.08 && s === -strikePaw) {
      foot.y += 0.018 * lunge;
      foot.z += 0.022 * lunge;
    }
  }
  if (stance?.boxing && !front) {
    const first = s === c.sparPaw;
    const delay = first ? 0 : 0.132;
    const planted = sm(0.031 + delay, 0.163 + delay, stance.u) *
      sm(0.045 + delay, 0.177 + delay, stance.left);
    // Subtract the root's advance so a loaded paw stays put in the
    // room until the other foot is down. Reverse the order on exit.
    foot.z = mix(foot.z, first ? -0.003 : -0.046, planted) + stance.stride * (planted - stance.step);
    foot.x = mix(foot.x, s * 0.065, planted);
    foot.y += 0.034 * sin(PI * planted);
  } else if (stance && !front) {
    // The other hind paw takes the weight before this one leaves the floor.
    const delay = s === c.sparPaw ? 0 : 0.086;
    const stepIn = sm(delay, delay + 0.084, stance.u);
    const stepOut = sm(0.17 - delay, 0.086 - delay, stance.left);
    foot.z += 0.097 * stepIn * (1 - stepOut);
    foot.y += 0.021 * (hump(stepIn) + hump(stepOut));
  }
  if (front && stance) {
    // Keep one paw by the chin and the other further out to parry.
    const high = s === c.sparPaw;
    const guard = stance.boxing ?
      V(s * (high ? 0.068 : 0.079), chest.y + (high ? 0.016 : -0.051),
        chest.z + (high ? 0.083 : 0.137) + 0.041 * stance.yieldBack) :
      V(s * (high ? 0.065 : 0.089), chest.y - (high ? 0.061 : 0.102), chest.z + (high ? 0.092 : 0.139));
    if (stance.reachIn) guard.lerp(V(s * 0.091, chest.y, chest.z + 0.186), stance.reachIn);
    // Counterbalance the off-paw when swinging or leaning away upright.
    if (stance.boxing && !striking) {
      guard.x += s * (0.026 * lunge + 0.018 * awayAbs);
      guard.z -= 0.03 * lunge + 0.02 * awayAbs;
      guard.y -= 0.02 * lunge;
    }
    foot.lerp(guard, stance.lift);
  }
  if (striking) strikingPaw(c, action, foot);
  const ledge = D?.feet[l];
  if (ledge) foot.copy(ledge.p);
  else if (lt) litterLeg(c, l, lt, foot);
  if (action?.toy && c.backoff > 0 && age > 1.15 && age < 2.29) {
    let off = front ? (s < 0 ? 0.016 : 0.085) : s > 0 ? 0.088 : 0;
    let early = cl((age - 1.178 - off) / 0.152),
      late = cl((age - 1.814 - off) / 0.226);
    foot.z += c.backstep - c.backoff * sm(0, 1, early) * (1 - sm(0, 1, late));
    foot.y += 0.023 * (hump(early) + hump(late));
  }
  if (!striking) return { pitch: ledge ? ledge.roll : null, sweep: 0, yaw: ledge ? ledge.yaw : null };
  const arc = action.sweep;
  return arc != null
    ? { pitch: mix(0.82, 0.28, arc) * action.curl + mix(0.32, -0.1, arc) * slap, sweep: -s * arc * (0.24 * raise + 0.57 * slap), yaw: null }
    : { pitch: 0.81 * action.curl + (action.kind === 'poke' ? 0.35 : -0.13) * slap,
      sweep: action.kind === 'bat' ? -s * (0.62 * slap + 0.42 * action.follow) : 0, yaw: null };
}
// After a curled leg is folded.
function roomPaw(c, k, l, root, mid, ankle, toe, pawQ) {
  if (l > 1) return;
  const { guard, dispute, tube, jerk, swat, hd } = k, s = l ? 1 : -1, curl = c.curl || 0;
  if (guard && s === 1) bedPaw(c, guard, mid, ankle, toe, pawQ);
  if (c.prank) prankSwipe(c, s, root, mid, ankle, toe, pawQ);
  if (c.skirmish) skirmishPaw(c, s, root, mid, ankle, toe, pawQ);
  if (dispute) mealGuardPaw(c, dispute, s, root, mid, ankle, toe, pawQ);
  if (c.snatch) guardPlush(c, s, root, mid, ankle, toe, pawQ);
  if (tube?.lookout) lookoutPaw(c, tube, s, root, mid, ankle, toe, pawQ);
  else if (tube?.prod) nestPaw(c, tube, s, root, mid, ankle, toe, pawQ);
  else if (tube) tubeBat(c, tube, s, root, mid, ankle, toe, pawQ);
  if (jerk && s === 1) {
    mid.y += 0.033 * jerk;
    ankle.y += 0.067 * jerk;
    toe.y += 0.086 * jerk;
    toe.x += 0.035 * jerk;
    pawQ.multiply(rot(0.74 * jerk));
  }
  // Answer the visitor with the free paw, leaving the other three planted.
  if (s === 1 && curl && swat) {
    mid.lerp(V(0.069, 0.065, 0.12), swat * curl);
    ankle.lerp(V(0.148, 0.118, 0.088), swat * curl);
    toe.lerp(V(0.18, 0.131, 0.07), swat * curl);
    pawQ.slerp(rot(0, 1.88), swat * curl);
  }
  if (s === 1 && curl > 0.3 && hd?.inPlace && hd.urge > 0.01) {
    const beckon = hd.urge * curl * (c.den ? 0.38 : 0.72) * (0.45 + 0.55 * max(0, sin(hd.urgeWave)));
    const wristVec = ankle.clone().sub(toe);
    const targetToe = V(0.165, 0.122, 0.092);
    const targetWrist = V(0.135, 0.106, 0.098).sub(targetToe).setLength(0.039);
    mid.lerp(V(0.066, 0.068, 0.116), beckon);
    toe.lerp(targetToe, beckon);
    ankle.copy(toe).add(wristVec.lerp(targetWrist, beckon).setLength(0.039));
    pawQ.slerp(rot(0.28 * sin(hd.urgeWave), 1.65), beckon);
  }
}
// The last touch to a leg that isn't lying down. True if it has seen to the reach itself.
function roomLeg(c, k, l, root, mid, ankle, toe, pawQ) {
  const { tube, grip, hd, claws, sp, D } = k, front = l < 2, s = l % 2 ? 1 : -1, ledge = D?.feet[l];
  if (front && tube?.nest && !tube.late) nestForeleg(tube, s, mid, ankle, toe, pawQ);
  if (grip) wrestlingLeg(grip, front, s, root, mid, ankle, toe, pawQ);
  if (hd && front && !(hd.inPlace && (c.curl || 0) > 0.3)) handLeg(hd, s, root, mid, ankle, toe, pawQ);
  if (claws && front) clawLeg(c, claws, s, root, mid, ankle, toe, pawQ);
  if (front && c.mode === 'windowWatch' && c.windowKind === 'rain' && s === c.windowPaw)
    windowPaw(c, root, mid, ankle, toe, pawQ);
  if (front && sp) sitPlayPaw(c, sp, s, root, mid, ankle, toe, pawQ);
  if (!front || !ledge) return false;
  // Fold the leading arm more, send the trailing shoulder forward.
  // If the pad is planted, take up any extra reach at the scapula.
  const lift = ledge.over ? ledge.lift : 0;
  const flex = -0.21 - 0.46 * cl((toe.z - 0.13) / 0.11, -1, 1) + 0.29 * ledge.roll;
  ankle.copy(toe).add(V(0, 0.039 * cos(flex), 0.039 * sin(flex)));
  root.z += (ledge.lead ? -0.006 : 0.018) * lift;
  root.y += 0.008 * lift;
  const reach = root.distanceTo(ankle);
  if (reach > 0.19) root.lerp(ankle, 1 - 0.19 / reach);
  mid.copy(joint(root, ankle, 0.102, 0.091, -1, s, 0.25));
  return true;
}
