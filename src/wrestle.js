// The motion viewer uses the same seven attempts on every replay.
const sparDuration = 2.65;
const foldedGuard = { reach: 0, curl: 1, lift: 1, sweep: 0.16 };
const sparBeats = [
  { at: 1.20, lead: true,  hand: 1, kind: 'bat' },
  { at: 1.35, lead: false, hand: 1, kind: 'bat', dodge: 'duck' },
  { at: 1.50, lead: true,  hand: 1, kind: 'poke' },
  { at: 1.95, lead: false, hand: -1, kind: 'poke' },
  { at: 2.08, lead: true,  hand: -1, kind: 'bat', late: true },
  { at: 2.20, lead: false, hand: -1, kind: 'bat', dodge: 'lean' },
  { at: 2.35, lead: true,  hand: -1, kind: 'bat' },
];

// The first warning needn't come from the cat that throws the first punch.
// In the viewer, keep the same high arch and delayed, lower reply on replay.
const reviewWarnings = [
  { start: 0.02, rise: 0.31, release: 0.75, flank: 1, low: 0 },
  { start: 0.34, rise: 0.25, release: 0.9, flank: -0.31, low: 0.92 },
];
function sparWarning(c) {
  return (c.sparPlan?.warnings ?? reviewWarnings)[c.lead ? 0 : 1];
}

function swatPreference(c, energy) {
  return cl(0.46 + 0.32 * energy + 0.19 * sin((c.id + 1) * 3.71), 0.22, 0.86);
}

// Remember the last few choices on both cats. A change of initiative
// shouldn't immediately replay the same trick in the opposite direction.
function sparChoice(a, b, key, options, draw) {
  const history = a[key] ?? [];
  const recent = history.length >= options.length ? history.slice(0, 1) : history;
  const pool = options.filter(x => !recent.includes(x));
  const choice = pool[Math.floor(draw() * pool.length)];
  a[key] = b[key] = [choice, ...recent];
  return choice;
}

function planSpar(lead, other, opening = true, follow = null) {
  const draw = motionRandom(lead);
  const energy = [lead, other].map(gestureEnergy);
  const edge = energy[0] - energy[1] + 0.55 * (lead.size - other.size);
  const intensity = lead.retaliating ? 1 : cl((energy[0] + energy[1]) / 2 - 0.16 * catAffinity(lead, other));
  const style = sparChoice(lead, other, 'strokes', ['flurry', 'feint', 'scoop', 'overhead', 'probe', 'boxing'], draw);
  const beats = [];
  if (opening) beats.push({ at: 0.47, lead: true, hand: 1, kind: 'poke', tease: true });
  const counter = follow === 'counter';
  const start = opening ? draw(0.78, 1.06) : counter ? 0.34 : 0;
  // Threat displays should serve as tense anticipation or an opening to ambush,
  // not a routine warm-up before every exchange.
  const threat = !follow && draw() < 0.38;
  const hiss = draw() < 0.47 + 0.32 * edge;
  let at;
  if (threat) {
    const tempo = draw();
    at = start + (tempo < 0.34 ? draw(0.58, 0.78) : tempo < 0.72 ? draw(0.95, 1.32) : draw(1.38, 1.68));
  } else {
    at = start + draw(0.24, 0.66);
  }
  // Keep the initiative through a burst. A change of paws or a counter
  // needs time to load the other shoulder.
  const actor = !!follow || draw() < 0.59 + 0.4 * edge;
  const hand = draw() < 0.68 ? 1 : -1;
  const ambushHiss = threat && (hiss !== actor);
  // On a long standoff, the defender briefly drops its guard right before
  // the strike lands; if the quiet cat strikes first, it catches the other
  // mid-display instead of waiting for the threat pose to finish.
  const lapseAt = threat && at - start > 1.42 ? at - draw(0.24, 0.44) : -1;
  const warnings = [lead, other].map((c, i) => {
    const silent = !threat || hiss !== !i;
    const rel = silent ? -1 : ambushHiss && style !== 'scoop'
      ? max(start + 0.5, at - draw(0.06, 0.14))
      : max(start + 0.5, at - draw(0.28, 0.31));
    return { start, silent, rise: draw(0.21, 0.32), release: rel,
      flank: c.sparPaw * draw(0.81, 1.04), low: 0, lapseAt: (!i !== actor) ? lapseAt : -1 };
  });
  // Give each cat an asymmetric stance: one leans in with a staggered foot
  // while the other angles away slightly lower, breaking mirror symmetry.
  const stances = [lead, other].map((c, i) => {
    const aggressive = !i === actor;
    return {
      angle: c.sparPaw * (aggressive ? draw(0.14, 0.34) : -draw(0.16, 0.38)),
      lean: aggressive ? draw(0.005, 0.015) : -draw(0.008, 0.018),
      crouch: aggressive ? draw(-0.004, 0.008) : draw(0.006, 0.018),
      stagger: c.sparPaw * (aggressive ? draw(0.02, 0.044) : -draw(0.018, 0.04)),
    };
  });
  // Occasionally open with a pure Raise Paw bluff (Stanton et al. 2015):
  // lift one paw to test the opponent's nerve, let them flinch, then lower it
  // before the real exchange starts.
  let raisePaw = null;
  if (!follow && !threat && style !== 'boxing' && draw() < 0.42) {
    const bluffLead = draw() < 0.55 ? actor : !actor;
    const bluffStart = start + draw(0.14, 0.28);
    const bluffDur = draw(0.52, 0.86);
    raisePaw = {
      lead: bluffLead,
      hand: draw() < 0.7 ? 1 : -1,
      start: bluffStart,
      end: bluffStart + bluffDur,
      winceAt: bluffStart + bluffDur * draw(0.35, 0.62),
    };
    at = max(at, raisePaw.end + draw(0.18, 0.44));
  }
  const strike = (kind, who = actor, paw = hand) => {
    const beat = { at, lead: who, hand: paw, kind };
    beats.push(beat);
    return beat;
  };
  let rise;
  if (style === 'boxing') {
    // Asymmetric standing exchange: one cat rises first and takes most of
    // the ground while the other reacts later, stays lower, or drops earlier.
    at += 0.25;
    const asym = draw(0.22, 0.46);
    rise = {
      at, lead: actor, lag: draw(0.12, 0.21),
      reachScale: [1 + asym, 1 - asym],
      heightBias: [draw(0.008, 0.028), draw(-0.036, -0.006)],
      dropLead: (draw() < 0.5 ? 1 : -1) * draw(0.105, 0.16),
    };
    const pattern = draw();
    if (pattern < 0.38) {
      // Attacker presses with 3 uneven strokes before the defender gets one in.
      strike('bat');
      at += draw(0.215, 0.265);
      strike(draw() < 0.55 ? 'bat' : 'poke', actor, -hand);
      at += draw(0.23, 0.31);
      strike('bat', actor, hand);
      at += draw(0.215, 0.275);
      strike(draw() < 0.5 ? 'poke' : 'bat', !actor, -hand);
    } else if (pattern < 0.72) {
      // Defender interrupts after one opening blow and pushes back.
      strike('bat');
      at += draw(0.225, 0.31);
      strike('poke', !actor, -hand);
      at += draw(0.215, 0.265);
      strike('bat', !actor, hand);
      if (draw() < 0.45 + 0.35 * intensity) {
        at += draw(0.215, 0.275);
        strike('bat', !actor, -hand);
      }
    } else {
      strike('bat');
      if (draw() < 0.35 + 0.45 * intensity) {
        at += draw(0.215, 0.275);
        strike('bat', actor, -hand);
      }
      at += draw(0.225, 0.315);
      strike('poke', !actor, -hand);
      at += draw(0.215, 0.275);
      strike('bat', !actor);
    }
  } else if (style === 'flurry') {
    const swat = swatPreference(actor ? lead : other, energy[actor ? 0 : 1]);
    const count = 2 + Math.round(2 * cl(intensity + draw(-0.27, 0.27)));
    // Occasionally rear up solo while the opponent stays low on all fours.
    if (draw() < 0.26) rise = { at, lead: actor, solo: true };
    // Mix hurried double taps with a tense freeze/pause (Gajdos-Kmecova et al. 2023)
    // so flurries break out of a metronomic cadence.
    const stallAt = count >= 3 ? 1 + Math.floor(draw() * (count - 1)) : -1;
    const freeze = count >= 3 && draw() < 0.45;
    for (let i = 0; i < count; i++) {
      if (i) {
        const gap = i === stallAt
          ? (freeze ? draw(0.48, 0.72) : draw(0.32, 0.44) - 0.035 * intensity)
          : draw(0.218, 0.268) - 0.012 * intensity;
        at += cl(gap, 0.214, 0.76);
      }
      // Switch paws mid-flurry occasionally to catch the defender off-guard.
      const paw = i >= 2 && draw() < 0.3 ? -hand : hand;
      strike(draw() < cl(swat + 0.14, 0.45, 0.92) ? 'bat' : 'poke', actor, paw);
    }
  } else if (style === 'feint') {
    Object.assign(strike('bat'), { feint: true, dodge: 'duck' });
    at += draw(0.38, 0.74);
    const responder = draw() < 0.46 ? actor : !actor;
    strike(draw() < 0.65 ? 'scoop' : 'bat', responder, -hand);
  } else if (style === 'overhead') {
    rise = { at, lead: actor, solo: true, end: at + 0.43 };
    strike('slam');
    // Sometimes the lower cat answers from below as the attacker comes down.
    if (draw() < 0.38 + 0.25 * intensity) {
      at += draw(0.44, 0.64);
      strike('scoop', !actor, -hand);
    }
  } else if (style === 'scoop') {
    strike('scoop');
    if (draw() < 0.36 + 0.47 * intensity) {
      at += draw(0.39, 0.58);
      strike('bat', actor, -hand);
    }
  } else {
    // Open with either a quick probe poke or a full-reach warning swipe
    // ("strike at" in Stanton et al. 2015) that slices the air just short.
    const warnSwipe = draw() < 0.52;
    Object.assign(strike(warnSwipe ? 'bat' : 'poke'), { dodge: 'lean', swipeAt: warnSwipe });
    at += draw(0.4, 0.76);
    strike('bat', !actor);
    if (draw() < 0.34 + 0.28 * intensity) {
      at += draw(0.44, 0.72);
      strike(draw() < 0.55 ? 'bat' : 'scoop', actor, -hand);
    }
  }
  let contacts = 0;
  for (const beat of beats) {
    if (beat.tease || beat.dodge) continue;
    const chance = 0.21 + 0.19 * energy[beat.lead ? 1 : 0];
    const roll = draw();
    if (roll < chance && (beat !== beats.at(-1) || contacts)) {
      beat.dodge = beat.kind === 'bat' && draw() < 0.58 ? 'duck' : 'lean';
      beat.stumble = style !== 'boxing' && beat === beats.at(-1) && draw() < 0.54;
    } else {
      beat.late = roll < chance + 0.15;
      contacts++;
    }
    // Give each stroke its own windup, follow-through and body english so
    // repeated swats don't retrace the same path at the same speed.
    const miss = !!beat.dodge;
    const bat = beat.kind === 'bat', scoop = beat.kind === 'scoop';
    // Choose among distinct stroke reaches: tight short jabs, wide extended
    // hooks, and long straight pokes so spacing and arm geometry vary naturally.
    const highBat = bat && draw() < 0.55;
    const strokeRoll = draw();
    const strokeType = beat.swipeAt ? 'longHook'
      : (bat || beat.kind === 'poke')
        ? (strokeRoll < 0.34 ? 'short' : bat ? 'longHook' : 'longJab')
        : 'short';
    const fullReach = beat.swipeAt ? 1 : strokeType === 'short' ? 0 : strokeType === 'longHook' ? draw(0.82, 1) : draw(0.75, 0.96);
    beat.jitter = {
      highBat, fullReach, strokeType,
      windX: strokeType === 'longHook' ? draw(0.055, 0.095)
        : bat ? draw(0.014, 0.042)
        : strokeType === 'longJab' ? draw(0.004, 0.028)
        : draw(-0.022, 0.018),
      windY: highBat ? draw(0.012, 0.042)
        : scoop ? draw(-0.022, 0.008)
        : strokeType === 'longJab' ? draw(0.032, 0.068)
        : beat.kind === 'poke' ? draw(-0.005, 0.028)
        : draw(-0.018, 0.024),
      windZ: strokeType === 'longHook' ? draw(-0.052, -0.024)
        : strokeType === 'longJab' ? draw(-0.044, -0.018)
        : bat ? draw(-0.012, 0.008)
        : draw(-0.016, 0.016),
      aimX: miss ? draw(-0.022, 0.022) : draw(-0.002, 0.002),
      aimY: miss ? draw(-0.026, 0.026) : scoop ? 0 : draw(-0.0025, 0.0025),
      aimZ: beat.swipeAt ? -draw(0.024, 0.044) : 0,
      follow: strokeType === 'longHook' ? draw(1.1, 1.55) : strokeType === 'longJab' ? draw(0.95, 1.35) : draw(0.62, 1.05),
      followY: highBat ? draw(-0.042, -0.022) : draw(-0.02, 0.02),
      windSpan: strokeType === 'short' ? draw(0.8, 1.04) : draw(0.94, 1.24),
      swingSpan: bat ? draw(0.92, 1.1) : draw(0.86, 1.16),
      retSpan: draw(0.76, 0.99),
      heft: draw(0.78, 1.24),
      react: draw(0.78, 1.22),
      twist: draw(-0.2, 0.22),
    };
  }
  // Frequently hold a raised paw in the air before the first real strike,
  // sizing up the opponent and launching the blow just as they flinch.
  const firstStrike = beats.find(b => !b.tease);
  if (firstStrike && !raisePaw && !counter && style !== 'boxing' && style !== 'overhead' && draw() < 0.68) {
    const avail = firstStrike.at - (opening ? 0.68 : 0.08) - 0.22;
    if (avail > 0.28) {
      firstStrike.cock = min(avail, draw(0.38, 0.88));
      firstStrike.winceAt = firstStrike.at - draw(0.16, 0.34);
    }
  }
  const bout = planWrestle(energy, edge, intensity, draw);
  // A dispute over dinner stays by the bowl. A cat that has already
  // chased its visitor can go straight into a hold.
  bout.upright = style === 'boxing' && !lead.foodFight && draw() < 0.64;
  const next = lead.foodFight ? null : lead.retaliating || bout.upright ? 'hold' : follow ?
    (draw() < 0.48 + 0.35 * intensity ? 'hold' : null) :
    sparChoice(lead, other, 'tactics', ['ambush', 'dash', 'leap', 'hold'], draw);
  const last = beats.at(-1);
  if (last.stumble) bout.counter = !last.lead;
  bout.pounce = !bout.upright && (!!last.stumble || (next === 'hold' && draw() < 0.44));
  // The pursuer is still committed to the last step. The quick swat
  // lands before the regular exchange, even if it opens with a feint.
  if (counter) beats.unshift({ at: 0.19, lead: true, hand: 1, kind: 'bat', counter: true });
  return { beats, duration: at + (style === 'boxing' ? 0.53 : rise ? 0.43 : 0.31), style, intensity, warnings, stances, raisePaw, bout, rise, next };
}

// The hind paws step towards the midpoint before the chest comes up.
// Measure the gap once, after both cats have finished their approach.
function moveBoxers(a, b) {
  const { rise, duration } = a.sparPlan;
  const age = t - a.since;
  if (!sparStance(rise.lead ? a : b, age, duration)) return;
  if (!rise.paths) {
    const base = max(0, range(a.p, b.p) / (a.size + b.size) - 0.155);
    const scales = rise.reachScale ?? [1, 1];
    rise.paths = [a, b].map(c => {
      const idx = (rise.lead === !!c.lead) ? 0 : 1;
      const stride = base * scales[idx];
      return {
        from: c.p.clone(), to: ahead(c.p, yaw(c.p, c.partner.p), stride * c.size), stride,
      };
    });
  }
  for (const c of [a, b]) {
    const stance = sparStance(c, age, duration);
    if (!stance) continue;
    const { from, to } = rise.paths[c.lead ? 0 : 1];
    c.p.lerpVectors(from, to, stance.step);
  }
}

// An overhead strike raises just the attacker. In a standing exchange
// the second cat rises a fraction later and can stay up for the clinch.
function sparStance(c, age, duration) {
  const first = c.sparPlan?.rise;
  if (!first) return null;
  const lead = first.lead === !!c.lead;
  if (first.solo && !lead) return null;
  const plan = c.sparPlan;
  const boxing = plan.style === 'boxing';
  const replay = plan.beats === sparBeats;
  const u = age - first.at + (boxing ? (replay ? 0.435 : 0.54) - (lead ? 0 : first.lag) : 0.37);
  if (u <= 0) return null;
  if (boxing) {
    const locked = plan.bout.upright && plan.next === 'hold' && !(isFighter(c) && fight.winner);
    const dropShift = first.dropLead ?? 0.104;
    const left = replay ? (duration - age) * (lead ? 1.23 : 1.5) :
      locked ? 1 : duration - age - (lead ? max(0, dropShift) : max(0, -dropShift));
    const step = sm(0.115, 0.365, u) * sm(0.095, 0.35, left);
    const stride = first.paths?.[c.lead ? 0 : 1].stride ?? 0;
    const lift = sm(0.085, 0.315, u) * sm(0.09, 0.34, left);
    // Unbend the hocks on the way into a blow. Sit back as the other
    // cat takes over, with one paw still braced against its chest.
    let push = 0, yieldBack = 0;
    for (const beat of plan.beats) {
      if (beat.tease) continue;
      const dt = age - beat.at;
      if (beat.lead === c.lead) push = max(push, restPulse(dt, -0.18, -0.026, 0.024, 0.201));
      else yieldBack = max(yieldBack, restPulse(dt, -0.012, 0.083, 0.117, 0.261));
    }
    const brace = restPulse(u, 0, 0.095, 0.13, 0.253);
    const reachIn = locked ? sm(0.38, 0.04, duration - age) : 0;
    const heightBias = first.heightBias?.[lead ? 0 : 1] ?? 0;
    return { boxing, lift, rise: lift, brace, u, left, step, stride, push, yieldBack, reachIn, heightBias };
  }
  const left = (first.end ?? duration) - age;
  if (left <= 0) return null;
  const lift = sm(0.079, 0.295, u) * sm(0.072, 0.25, left);
  const height = cl(1 + 0.86 * (c.partner.size / c.size - 1), 0.68, 1.09);
  const brace = restPulse(u, 0, 0.09, 0.108, 0.22);
  return { lift, rise: lift * height, brace, u, left };
}

function startSpar(a, b, follow = null) {
  const staged = isFighter(a) && isFighter(b) && fight.phase !== 'gather';
  const opening = !follow && !a.retaliating && !a.foodFight && (!staged || !fight.exchanges);
  const [lead, other] = a.lead ? [a, b] : [b, a];
  const plan = planSpar(lead, other, opening, follow);
  if (opening && !staged && !inReplay(lead) && !isRival(lead, other)) {
    const draw = motionRandom(other);
    if (draw() < 0.2 + 0.31 * (1 - plan.intensity)) plan.breakAway = plan.beats[0].at + draw(0.21, 0.29);
  }
  if (staged) {
    fight.phase = 'spar';
    fight.exchanges++;
    fight.hit = 0;
    fight.angle = fightAngle(fight.pair[0].p, fight.pair[1].p);
  }
  for (const c of [a, b]) {
    act(c, 'spar', plan.duration);
    c.sparPlan = plan;
  }
}

function sparAction(c, age, dt) {
  // Even on a slow render frame, show the instant of contact for both
  // cats once before the head recoils. Never stretch the simulation clock.
  const { beats = sparBeats, duration = sparDuration } = c.sparPlan ?? {};
  const crossed = beats.find(({ at }) => age >= at && age - min(dt, 0.091) < at);
  if (crossed) age = crossed.at;
  const warning = sparWarning(c);
  const warn = (warning.silent ? 0.22 : 1) *
    restPulse(age, warning.start, warning.start + warning.rise, duration - 0.25, duration);
  const bias = c.sparPlan?.stances?.[c.lead ? 0 : 1] ?? null;
  // Brief moment where the defender's attention wavers before an ambush strike.
  const lapse = warning.lapseAt > 0
    ? restPulse(age, warning.lapseAt - 0.18, warning.lapseAt - 0.03, warning.lapseAt + 0.06, warning.lapseAt + 0.22)
    : 0;
  const action = { warning, warn, bias, lapse, stance: sparStance(c, age, duration), lift: 0, reach: 0, flinch: 0 };
  if (warning.silent && c.sparPlan.warnings.some(w => !w.silent)) {
    const first = beats.find(b => !b.tease);
    action.coil = restPulse(age, warning.start + 0.18, first.at - 0.45, first.at - 0.35, first.at - 0.09) * (1 - 0.55 * lapse);
    action.wary = true;
  }
  const rp = c.sparPlan?.raisePaw;
  if (rp && age >= rp.start - 0.02 && age <= rp.end + 0.16) {
    if (rp.lead === !!c.lead) {
      const lift = restPulse(age, rp.start, rp.start + 0.16, rp.end - 0.14, rp.end + 0.08);
      if (lift > 0) {
        const hoverWind = lift * (0.52 + 0.1 * sin(8.6 * (age - rp.start)));
        Object.assign(action, {
          paw: c.sparPaw * rp.hand, kind: 'bat', lift, follow: 0,
          wind: hoverWind, reach: 0, drive: 0, curl: lift * 0.85,
        });
      }
    } else {
      const w = restPulse(age, rp.winceAt - 0.08, rp.winceAt + 0.06, rp.winceAt + 0.18, rp.end + 0.12);
      if (w > 0) {
        action.wince = max(action.wince || 0, w);
        const away = c.partner ? c.partner.sparPaw * rp.hand : 0;
        if (away) action.leanAway = away * w * 0.46;
      }
    }
  }
  for (const [i, beat] of beats.entries()) {
    // The opening probe hangs in the air before the quicker replies.
    const a = (age - beat.at) * (beat.tease ? 0.58 : beat.kind === 'slam' ? 0.69 : 1);
    const cock = beat.cock || 0;
    if (a < -0.24 - cock || a > 0.39) continue;
    const j = beat.jitter;
    if (beat.lead !== !!c.lead) {
      const react = j?.react ?? 1;
      // When the opponent holds a raised paw, the defender visibly winces
      // just before the strike commits.
      if (beat.winceAt != null) {
        const w = restPulse(age, beat.winceAt - 0.08, beat.winceAt + 0.04, beat.winceAt + 0.14, beat.at + 0.06);
        if (w > 0) {
          action.wince = max(action.wince || 0, w);
          const away = c.partner ? c.partner.sparPaw * beat.hand : 0;
          if (away && w * 0.42 > abs(action.leanAway || 0)) action.leanAway = away * w * 0.42;
        }
      }
      if (a < -0.20) continue;
      if (beat.dodge) {
        const side = c.partner.sparPaw * beat.hand;
        const evade = restPulse(a, -0.094, -0.008, 0.025, beat.feint ? 0.32 : 0.127) * mix(0.86, 1.14, (react - 0.78) / 0.44);
        const stumble = beat.stumble ? restPulse(a, 0.014, 0.133, 0.264, 0.39) : 0;
        if (evade || stumble) {
          action.evade = evade;
          action.dip = beat.dodge === 'duck' ? evade : 0;
          action.sway = side * ((beat.dodge === 'lean' ? evade : 0.36 * evade) + stumble);
          action.stumble = stumble;
        }
        continue;
      }
      if (beat.late) action.late = max(action.late || 0, restPulse(a, -0.045, 0.042, 0.064, 0.13) * react);
      // Even when a blow lands, the defender starts leaning away from the
      // incoming paw before impact and gets carried further back on contact.
      const awaySide = c.partner ? c.partner.sparPaw * beat.hand : 0;
      if (!beat.tease && awaySide) {
        const pre = sm(-0.11, -0.005, a) * sm(0.08, 0, a) * 0.44;
        const post = restPulse(a, 0, 0.045, 0.075, 0.19);
        const lean = max(pre, post) * react;
        if (lean > abs(action.leanAway || 0)) action.leanAway = awaySide * lean;
      }
      if (a <= 0 || a >= 0.185) continue;
      action.flinch = restPulse(a, beat.late ? 0.028 : 0.01, 0.052, 0.072, 0.185) * react;
      if (beat.tease) action.flinch *= 0.35;
      action.deflect = beat.kind === 'bat' && c.partner ? c.partner.sparPaw * beat.hand * action.flinch : 0;
      continue;
    }
    const ws = j?.windSpan ?? 1, rs = j?.retSpan ?? 1, ss = j?.swingSpan ?? 1;
    let lift = restPulse(a, -0.20 * ws - cock, -0.066 * ws - cock * 0.82, 0.068 * rs, 0.18 * rs);
    // Keep the paw up between quick strokes, but lower it in the pause
    // even if this cat will use the same paw again.
    const adjacent = beats[i + (a < 0 ? -1 : 1) * (c.sparPlan?.style && beats !== sparBeats ? 1 : 2)];
    if (adjacent?.lead === beat.lead && adjacent.hand === beat.hand && abs(adjacent.at - beat.at) < 0.38)
      lift = max(lift, (0.76 + 0.14 * ((j?.heft ?? 1) - 0.78) / 0.46) * sm(0.20 * ws, 0.15 * ws, abs(a)));
    if (lift <= action.lift) continue;
    const swing = sm((beat.kind === 'bat' ? -0.035 : -0.041) * ss, 0, a) * (beat.feint ? 0.19 : 1);
    const follow = sm(0.013 * rs, 0.044 * rs, a);
    // During a raised-paw hover, keep the paw poised out to the side with a
    // subtle, tense twitch while watching for the opponent to flinch.
    const hover = cock > 0 ? restPulse(a, -0.18 * ws - cock, -0.05 * ws - cock * 0.75, -0.10 * ws, -0.02 * ws) : 0;
    const hoverWind = hover * (0.58 + 0.1 * sin(9.2 * a) + 0.06 * sin(16.7 * a));
    Object.assign(action, {
      paw: c.sparPaw * beat.hand, kind: beat.kind, lift, follow, jitter: j, hover,
      wind: max(restPulse(a, -0.117 * ws, -0.045 * ws, 0, 0.061 * rs), hoverWind),
      reach: swing * sm(0.108 * rs, 0.013 * rs, a),
      drive: restPulse(a, -0.092 * ws, 0, 0.021 * rs, 0.115 * rs) * (beat.feint ? 0.28 : (j?.heft ?? 1)),
      curl: lift * (1 - swing) + 0.6 * lift * follow,
    });
    if (beat.kind === 'scoop') {
      action.coil = restPulse(a, -0.2, -0.09, -0.04, 0.075);
      action.wary = true;
    }
  }
  return action;
}

// A short continuation of a completed exchange. Both cats use the same
// clock and centre line, even when the second cat is ticked first.
const wrestleDuration = 2.34;
const reviewBout = {
  counter: false, pounce: true, lastKick: 1.19, duration: wrestleDuration,
  kicks: [
    [0.695, 0.76, 0.779, 0.89], [0.82, 0.89, 0.907, 1.01],
    [0.964, 1.035, 1.06, 1.15], [1.105, 1.18, 1.215, 1.34],
  ],
};

function planWrestle(energies, edge, intensity, draw) {
  const counter = draw() < cl(0.31 - 0.45 * edge, 0.09, 0.72);
  const energy = energies[counter ? 0 : 1];
  // Longer ground exchanges: 3 to 7 kicks with natural hitches between flurries.
  const count = 3 + Math.round(4 * cl(energy + draw(-0.25, 0.35)));
  const kicks = [], kickMeta = [];
  let lastKick = 0.77;
  // Break up metronomic bunny-kicking with brief hitches between flurries.
  const hitchAt = count >= 3 ? 1 + Math.floor(draw() * (count - 1)) : -1;
  const hitch2 = count >= 6 ? 2 + Math.floor(draw() * (count - 2)) : -1;
  const times = [];
  for (let i = 0; i < count; i++) {
    if (i) {
      const step = (i === hitchAt || i === hitch2)
        ? draw(0.22, 0.32) - 0.022 * energy
        : draw(0.135, 0.178) - 0.022 * energy;
      lastKick += max(0.124, step);
    }
    times.push(lastKick);
  }
  for (let i = 0; i < count; i++) {
    const at = times[i];
    const prevGap = i ? at - times[i - 1] : 0.2;
    const nextGap = i + 1 < count ? times[i + 1] - at : 0.2;
    const inSpan = min(draw(0.056, 0.084), prevGap * 0.58);
    const outSpan = min(draw(0.078, 0.114), nextGap - 0.045);
    const hold = draw(0.008, 0.014);
    kicks.push([at - inSpan, at - hold, at + hold, at + max(0.055, outSpan)]);
    kickMeta.push({
      tuckY: draw(-0.02, 0.002),
      tuckZ: draw(-0.024, 0),
      hitY: draw(-0.006, 0.006),
    });
  }
  const pause = draw(0.05, 0.42) + 0.16 * (0.5 - intensity);
  const wobblePhase = draw(0, TAU);
  return { counter, kicks, kickMeta, wobblePhase, lastKick, duration: wrestleDuration + lastKick - reviewBout.lastKick + pause };
}

function planHold(a, b, bout) {
  const draw = motionRandom(a);
  const style = bout.upright ? 'clinch' : sparChoice(a, b, 'holds', ['kick', 'pin', 'reverse', 'tumble', 'clinch'], draw);
  if (style === 'clinch') {
    // Suspend the fall or the first kick. Score the actual kicks only,
    // moving their times by exactly the duration of the struggle.
    const pause = bout.upright ? draw(1.05, 1.55) : draw(1.55, 2.55);
    return { ...bout, style, pause, lockAt: bout.upright ? 0.31 : 0.68, delay: 0,
      duration: bout.duration + pause, hits: bout.kicks.map(k => ({ at: k[1] + pause, lead: true })) };
  }
  const scruff = style === 'pin' && draw() < 0.42;
  if (style === 'tumble') {
    // Two swats with a free forepaw on the way over. The other cat
    // gets a paw loose on the second turn, then kicks the pair apart.
    const lastKick = 2.38;
    return { ...bout, style, delay: 0, lastKick, duration: bout.duration + lastKick - bout.lastKick,
      kicks: [[2.27, 2.37, 2.39, 2.5]], hits: [
        { at: 0.94, lead: false, swat: true }, { at: 1.24, lead: false, swat: true },
        { at: 1.86, lead: true, swat: true }, { at: 2.37, lead: true },
      ] };
  }
  // At the shoulder lock the lower cat can rock the pair back upright
  // and take the upper position. Feet and body paths stay with each cat.
  const delay = style === 'reverse' ? 0.96 : 0;
  const pin = style === 'pin';
  // On a pin, the top cat rises onto its paws mid-hold and swats downward
  // at the reclining opponent before the final two-foot push breaks them apart.
  const standOver = pin && !scruff;
  const standSwats = standOver ? [
    { at: 0.96, lead: false, swat: true },
    { at: 1.24, lead: false, swat: true },
    { at: 1.42, lead: true, swat: true },
  ] : null;
  const kicks = pin ? (standOver ? [[1.44, 1.56, 1.60, 1.76]] : [[1.32, 1.46, 1.50, 1.66]]) : bout.kicks;
  const lastKick = pin ? (standOver ? 1.58 : 1.48) : bout.lastKick;
  const hits = kicks.map(k => ({ at: k[1] + delay, lead: !delay }));
  if (pin) hits.unshift({ at: 0.64, lead: false }, ...(standSwats ?? [{ at: 0.97, lead: false }, { at: 1.24, lead: false }]));
  if (delay) hits.unshift({ at: 0.65, lead: false }, { at: delay + 0.63, lead: true });
  return { ...bout, style, scruff, standOver, standSwats, delay, hits, kicks, lastKick,
    duration: bout.duration + delay + lastKick - bout.lastKick };
}

function tryWrestle(a, b) {
  const pounce = a.sparPlan?.bout.pounce;
  const planned = a.sparPlan?.next === 'hold';
  if (b.mode !== 'spar' || b.partner !== a || (!planned && !pounce && !a.retaliating && !isRival(a, b)) ||
      [a, b].some((c) => c.foodFight || c.place || c.exit || c.flight || c.den || c.thunder)) return;
  if (!planned && !pounce && !a.retaliating && !a.manualSpar && rand() >= 0.12 + 0.2 * (a.sparPlan?.intensity ?? 0.5)) return;
  const bout = a.sparPlan?.style ? planHold(a, b, a.sparPlan.bout) : reviewBout;
  const lead = a.lead !== bout.counter ? a : b;
  const hold = wrestlePaths(lead, lead.partner, bout);
  if (hold) startHold(lead, lead.partner, hold);
}

function wrestlePaths(lead, other, bout, landing) {
  const axis = yaw(lead.p, other.p);
  // For a flying tackle the defender is the pivot. The forefeet reach
  // past its shoulders and the hips follow through over the same spot.
  const center = landing ? ahead(other.p, axis, 0.026) :
    lead.p.clone().lerp(other.p, lead.size / (lead.size + other.size));
  const path = (c, side) => {
    const dir = c === lead ? axis : axis + PI;
    const at = (x, z) => ahead(ahead(center, dir, -z * c.size), dir - side * PI / 2, x * c.size);
    const travel = bout.style === 'tumble' ? ahead(V(), axis - side * PI / 2, 0.64) : V();
    const origin = landing && c === lead ? ahead(landing, dir, -0.108 * c.size) : c.p.clone();
    const cover = landing && bout.style !== 'tumble';
    const pin = c === lead ? (cover ? at(0.029, 0.111) : at(0.078, 0.143)) :
      (cover ? at(0.045, 0.044) : at(0.076, 0.048));
    // Break away at unequal distances so both cats don't hop back
    // symmetrically to the same spacing after a grapple.
    const exitDist = bout === reviewBout ? 0.37 : (c === lead ? 0.42 : 0.31);
    const exit = at(0, exitDist).add(travel);
    if (landing && (!valid(exit) || !clear(exit, 0.39, lead, other))) {
      // A wall behind the defender may leave space to spring off at
      // an angle instead of straight back.
      const alternative = [0.68, -0.68, 1.16, -1.16].map(angle =>
        ahead(center, dir + angle, -0.35 * c.size).add(travel)).find(q =>
          valid(q) && clear(q, 0.39, lead, other) && straightWalk(pin.clone().add(travel), q));
      if (alternative) exit.copy(alternative);
    }
    const points = [origin, landing ? origin : c === lead ? at(0.046, 0.15) : at(0.062, 0.174), pin, exit];
    const [start, lock, down, away] = points;
    const end = down.clone().add(travel);
    if (bout.style === 'tumble') {
      points.push(end, down.clone().lerp(end, 0.5));
      if (!straightWalk(down, end)) return null;
    }
    const turned = c === lead ? at(0.076, 0.048) : at(0.078, 0.143);
    if (bout.delay) {
      if (!straightWalk(lock, turned) || !straightWalk(turned, away)) return null;
      points.push(turned);
    }
    if (!points.every((p) => valid(p) && clear(p, 0.39, lead, other)) ||
        !straightWalk(start, lock) || !straightWalk(lock, down) || !straightWalk(end, away)) return null;
    return { start, lock, down, away, dir, turned, travel };
  };
  for (const side of [lead.sparPaw, -lead.sparPaw]) {
    const first = path(lead, side), second = path(other, side);
    if (!first || !second || range(first.away, second.away) < 0.5) continue;
    return { first, second, side, ...bout };
  }
}

function startHold(lead, other, hold) {
  hold.start = t - (hold.tackle ? 0.32 : 0);
  for (const c of [lead, other]) {
    c.wrestle = hold;
    c.lead = c === lead;
    c.timer = hold.start + hold.duration - c.since;
    c.heading = c.dir;
    c.speed = 0;
  }
}

// Roll the pair around a shared long axis. The shoulders pass over
// the hips a little before the belly and feet. Pause halfway for a swat.
function tumbleFrame(hold, age) {
  const progress = (sm(0.69, 1.31, age) + sm(1.47, 2.23, age)) / 2;
  const angle = TAU * progress;
  const curl = restPulse(age, 0.48, 0.81, 2.08, 2.36);
  const travel = hold.first.travel.clone().multiplyScalar(progress);
  const orbit = hold.first.travel.clone().setLength(1)
    .multiplyScalar(0.077 * (cos(angle) - 1) + 0.044 * sin(angle));
  const height = 0.047 * cos(angle) - 0.072 * sin(angle);
  const swat = hold.hits.find(hit => hit.swat && abs(hit.at - age) < 0.15);
  return { angle, curl, travel, orbit, height, swat, age };
}

function moveWrestlers(lead, other) {
  const { first, second, side, start, kicks, kickMeta, wobblePhase = 0, lastKick, delay = 0, style, lockAt, pause, upright } = lead.wrestle;
  const held = pause ? cl(t - start - lockAt, 0, pause) : 0;
  const elapsed = t - start - held, pin = style === 'pin';
  const stand = upright ? sm(0.59, 0.32, elapsed) : 0;
  const strain = pause ? cl(sin(PI * held / pause) *
    (0.62 + 0.42 * sin(5.3 * held + wobblePhase) + 0.25 * sin(11.7 * held - 1.4 * wobblePhase)), -1.15, 1.15) : 0;
  const landing = lead.wrestle.tackle ? sm(0.636, 0.32, elapsed) : 0;
  const tumble = style === 'tumble' ? tumbleFrame(lead.wrestle, elapsed) : null;
  const reverse = delay && elapsed >= delay + 0.31;
  const age = reverse ? elapsed - delay : elapsed;
  const rewind = delay && !reverse && elapsed > 0.74;
  // Only stretch the hold. The pounce and the escape keep their original
  // speeds, with the first hop just after the last hind paw makes contact.
  const u = rewind ? mix(0.74, 0.31, sm(0.74, delay + 0.31, elapsed)) :
    age + (reviewBout.lastKick - lastKick) * cl((age - 0.77) / (lastKick - 0.77));
  // The front quarters go over first. The last kick launches the top cat
  // backwards while the lower cat is still getting its feet underneath.
  const close = sm(0.065, 0.255, u), fall = sm(0.32, 0.63, u);
  const roll = restPulse(u, 0.405, 0.705, 1.21, 1.57);
  const kick = (s, lag = 0) => {
    if (delay && !reverse) return 0;
    if (pin) return restPulse(age - lag, ...kicks[0]);
    let amount = 0;
    for (let i = s === side ? 0 : 1; i < kicks.length; i += 2)
      amount = max(amount, restPulse(age - lag, ...kicks[i]));
    return amount;
  };
  const kickAt = (s) => {
    if (!kickMeta || pin || (delay && !reverse)) return null;
    let best = 0, meta = null;
    for (let i = s === side ? 0 : 1; i < kicks.length; i += 2) {
      const a = restPulse(age, ...kicks[i]);
      if (a > best) { best = a; meta = kickMeta[i]; }
    }
    return meta;
  };
  const impact = max(kick(side, 0.033), kick(-side, 0.033));
  const heave = restPulse(u, 0.43, 0.63, 0.69, 0.84) + restPulse(u, 0.89, 0.98, 1, 1.18);
  const upper = reverse ? { ...second, down: second.turned } : first;
  const lower = reverse ? { ...first, down: first.turned } : second;
  const p = upper.start.clone().lerp(upper.lock, close).lerp(upper.down, fall);
  const q = lower.start.clone().lerp(lower.lock, sm(0.125, 0.285, u)).lerp(lower.down, fall);
  if (tumble) {
    p.add(tumble.travel).add(tumble.orbit);
    q.add(tumble.travel).sub(tumble.orbit);
  }
  p.lerp(upper.away, (pin ? 0.2 : 0.072) * impact).lerp(upper.away, sm(1.218, 1.51, u));
  q.lerp(lower.away, sm(1.35, 1.705, u));
  // A third cat may have walked into the landing area during the hold.
  if ((tumble && (!valid(p) || !valid(q))) || !clear(p, 0.29, lead, other) || !clear(q, 0.29, lead, other) ||
      !clear(first.away, 0.29, lead, other) || !clear(second.away, 0.29, lead, other)) {
    cancelPair(lead);
    act(lead, 'wait', 0.64);
    return;
  }
  lead.p.copy(reverse ? q : p);
  other.p.copy(reverse ? p : q);
  for (const c of [lead, other]) {
    const top = c === (reverse ? other : lead);
    let path = top ? upper : lower;
    if (tumble) {
      // Carry the limb anchors along as the paws come off the floor.
      path = { ...path, down: path.down.clone().add(tumble.travel), lock: path.lock.clone().add(tumble.travel) };
    }
    const down = top ? restPulse(u, 0.34, 0.63, 1.18, 1.415) : restPulse(u, 0.32, 0.61, 1.275, 1.58);
    const fold = top ? restPulse(u, 0.045, 0.215, 1.21, 1.49) : restPulse(u, 0.11, 0.27, 1.25, 1.61);
    const vault = top && lead.wrestle.pounce ? restPulse(u, 0.065, 0.15, 0.16, 0.26) : 0;
    const hop = top ? restPulse(u, 1.22, 1.34, 1.365, 1.50) + vault : restPulse(u, 1.37, 1.565, 1.58, 1.7);
    const land = top ? restPulse(u, 1.43, 1.535, 1.56, 1.735) : restPulse(u, 1.61, 1.72, 1.75, 1.92);
    const brace = restPulse(u, 0, 0.068, 0.082, 0.19);
    const weight = restPulse(u, 0, 0.105, 1.74, 1.99);
    // Swing the haunches around the hold. Each cat turns through a different
    // angle, and the heavy push comes back out of the planted hind feet.
    let yawOffset = top ? down * (0.31 + 0.18 * heave - 0.16 * impact) : -roll * (0.43 - 0.15 * impact);
    if (tumble) yawOffset = mix(yawOffset, 0.37 * cos(tumble.angle), tumble.curl);
    c.root.rotation.y = c.heading = c.dir = path.dir + side * yawOffset;
    const recoil = top ? impact : 0;
    const jump = 0.039 * hop + 0.029 * vault - 0.032 * brace - 0.04 * land;
    const hip = V(side * (top ? 0.003 * down : 0.021 * roll),
      mix(0.196 - 0.018 * fold, top ? 0.182 : 0.092 + 0.017 * c.plump, top ? down : roll) + jump,
      -0.126 + (top ? -0.015 * fold : 0.04 * roll));
    const chest = V(side * (top ? 0.009 : 0.021) * down,
      mix(0.215 + (top ? 0.091 : 0.064) * fold,
        top ? 0.163 - 0.024 * heave + 0.033 * recoil : 0.084 + 0.015 * c.plump, down) + jump,
      0.102 - 0.019 * recoil - 0.025 * hop);
    if (stand) {
      const load = (top ? 0.028 : -0.039) * sin(PI * held / pause);
      hip.z = mix(hip.z, -0.044, stand);
      hip.y = mix(hip.y, (top ? 0.19 : 0.156) + load, stand);
      chest.y = mix(chest.y, (top ? 0.402 : 0.365) + load, stand);
      chest.z -= 0.058 * stand;
    }
    // The feet stay set while one shoulder yields to the other.
    chest.x += (top ? 0.019 : -0.019) * strain;
    chest.y += (top ? 0.011 : -0.006) * strain;
    if (landing) {
      hip.y += landing * (top ? 0.185 : -0.013);
      chest.y += landing * (top ? 0.026 : -0.108);
      chest.z += landing * (top ? 0.009 : -0.044);
    }
    if (top && lead.wrestle.tackle && !reverse && !tumble) {
      chest.y += 0.039 * down;
      hip.y += 0.014 * down;
    }
    const bite = lead.wrestle.scruff ? restPulse(u, 0.48, 0.68, 0.95, 1.11) : 0;
    if (tumble) {
      // One flank stays on the floor while the other travels over it.
      const high = max(0, (top ? 1 : -1) * tumble.height);
      const floor = 0.093 + 0.015 * c.plump + 0.014 * max(0, -cos(tumble.angle));
      hip.y = mix(hip.y, floor + 1.34 * high, tumble.curl);
      chest.y = mix(chest.y, floor + 1.42 * high, tumble.curl);
      chest.z -= 0.046 * tumble.curl;
    } else if (pin) {
      // Press from above with both wrists. On a standOver pin, the top cat
      // rises onto its paws and swats down while the lower cat stays on its back.
      const wriggle = (0.58 * sin(19.3 * u + wobblePhase) + 0.42 * sin(31.7 * u - 1.3 * wobblePhase)) *
        (0.65 + 0.35 * sin(7.1 * u + 0.8 * wobblePhase)) * restPulse(u, 0.52, 0.69, 1.035, 1.145);
      hip.x += (top ? -0.008 : 0.035) * wriggle;
      chest.x += (top ? 0.016 : -0.009) * wriggle;
      if (top) chest.y += 0.045 * (1 - heave) * down * (1 - bite) + 0.04 * recoil;
      else hip.x += side * bite * 0.024 * (0.62 * sin(23.5 * u + wobblePhase) + 0.38 * sin(37.1 * u));
      if (lead.wrestle.standOver) {
        const upOver = restPulse(age, 0.72, 0.92, 1.36, 1.54);
        if (top && upOver > 0) {
          hip.y = mix(hip.y, 0.205, upOver);
          chest.y = mix(chest.y, 0.258, upOver);
          chest.z = mix(chest.z, 0.072, upOver);
        }
      }
    }
    const standOverUp = lead.wrestle.standOver ? restPulse(age, 0.72, 0.92, 1.36, 1.54) : 0;
    const standSwat = lead.wrestle.standSwats?.find(hit => abs(hit.at - age) < 0.17) ?? null;
    const waist = hip.clone().lerp(chest, 0.5);
    waist.x -= side * (top ? 0.019 : 0.037) * down;
    // The broadest part of the flank settles between kicks. Allow for the
    // extra girth there, easing the correction as the chest rolls back.
    waist.y += 0.021 - (0.051 - (0.005 + 0.0085 * (1 - impact) ** 2) * c.plump) * (top ? 0 : roll);
    if (tumble) waist.y = mix(waist.y, (hip.y + chest.y) / 2 - 0.012 * (1 - cos(tumble.angle)), tumble.curl);
    c.grip = { u, age, top, pin, bite, tumble, landing, stand, standOverUp, standSwat, clinch: !!pause, path, side, weight, fold, down, roll: top ? 0 : roll, hop, impact, kick, kickAt, heave, wobblePhase,
      hip, chest, spine: [hip, waist, chest], plump: c.plump };
  }
  // Resolve both shoulders in the same tick before either skeleton is posed.
  for (const c of [lead, other]) {
    const o = c.partner;
    const local = (p) => p.sub(c.p).applyQuaternion(c.root.quaternion.clone().invert()).divideScalar(c.size);
    c.grip.target = local(o.grip.chest.clone().multiplyScalar(o.size).applyQuaternion(o.root.quaternion).add(o.p));
    if (c.grip.bite && c.grip.top) {
      const neck = o.grip.chest.clone().add(V(-side * 0.014, 0.058, 0.048));
      c.grip.nape = local(neck.multiplyScalar(o.size).applyQuaternion(o.root.quaternion).add(o.p));
    }
    c.grip.ratio = o.size / c.size;
    c.grip.coat = o.plump;
    const dir = c.grip.path.dir;
    c.grip.anchor = (point, x, z) => local(V(x, 0, z).multiplyScalar(c.size)
      .applyAxisAngle(V(0, 1, 0), dir).add(point));
  }
}

function wrestlingPose(c, dt) {
  const g = c.grip;
  if (!g) return null;
  // On recall, let go at once and unfold from the last supported pose.
  if (!c.wrestle) {
    g.weight = max(0, g.weight - 4.6 * dt);
    if (!g.weight) return (c.grip = null);
  }
  return g;
}

function wrestlingSpine(g, i, p, pitch, yaw, roll) {
  const { weight, side, down, u, top, hip, chest } = g;
  p.lerp(g.spine[i], weight);
  const angle = atan2(hip.y - chest.y, chest.z - hip.z);
  const ph = g.wobblePhase ?? 0;
  const turn = top ? (0.13 + 0.20 * g.heave - 0.11 * g.impact) * down :
    restPulse(u, 0.415 - 0.05 * i, 0.705 - 0.049 * i, 1.21 + 0.027 * i, 1.58 - i * 0.038) *
    (1.48 + 0.43 * g.impact + 0.08 * sin(17.3 * u - i + ph) + 0.05 * sin(29.1 * u - 1.7 * i));
  return {
    pitch: mix(pitch, angle + 0.13 * (i - 1) * (1 - down), weight),
    yaw: mix(yaw, side * (i - 1) * (top ? 0.21 : 0.4) * down, weight),
    roll: mix(roll, side * turn, weight) + (g.tumble ?
      side * (top ? 1 : -1) * weight * ang(g.tumble.angle + (i - 1) * 0.18 * g.tumble.curl) : 0),
  };
}

function wrestlingHead(g, hp, q) {
  const { weight, chest, top, side, roll, down, impact, fold, heave } = g;
  const tuck = top ? 0.014 + 0.009 * heave - 0.009 * impact : 0.026;
  const part = restPulse(g.u, 0.04, 0.145, 0.165, 0.27);
  hp.lerp(chest.clone().add(V(side * (tuck * down - 0.029 * fold - 0.019 * part),
    0.052 + (top ? 0.012 - 0.009 * heave + 0.013 * impact : -0.045) * down,
    0.099 - 0.019 * fold - 0.011 * part - 0.019 * g.hop + (top ? -0.008 : 0.021) * down)), weight);
  q.slerp(rot(0.18 + (top ? 0.54 + 0.21 * heave - 0.28 * impact : -0.51) * down,
    side * (0.84 * fold + (top ? 0.56 : 0.69) * down),
    side * (roll * 1.01 - 0.19 * impact)), weight);
  if (g.landing) q.slerp(rot(top ? 0.29 : -0.14, side * 0.22, 0), g.landing * weight);
  if (g.tumble) {
    const { curl, angle } = g.tumble;
    // Keep the faces on opposite sides of the turning shoulders. As
    // the cheeks pass one another the upper cat lifts its chin clear.
    const cheek = -side * (0.058 * cos(angle) + 0.075 * sin(angle));
    const chin = 0.015 + 0.39 * max(0, (top ? 1 : -1) * g.tumble.height);
    hp.lerp(chest.clone().add(V(cheek, chin, 0.069)), curl * weight);
    q.slerp(rot(0.21, side * 1.26 * cos(angle), side * roll), curl * weight);
    q.multiply(rot(0, 0, side * (top ? 1 : -1) * ang(angle) * weight));
  }
  if (g.standOverUp > 0.01) {
    const sw = g.standSwat;
    const hitMe = sw && sw.lead === top ? restPulse(g.age - sw.at, 0, 0.04, 0.08, 0.16) : 0;
    if (top) {
      q.slerp(rot(0.68 - 0.18 * hitMe, side * 0.42, 0), g.standOverUp * weight);
    } else {
      q.slerp(rot(-0.56 - 0.16 * hitMe, side * 0.65, side * (roll * 0.95 + 0.25 * hitMe)), g.standOverUp * weight);
    }
  }
  if (g.bite && top) {
    // Bring the muzzle down behind the ear while both paws hug the
    // shoulders. Limit the neck extension for unequal-sized cats.
    const aim = rot(0.89, side * 1.12, -side * 0.19);
    const nape = g.nape.clone().sub(V(0, -0.036, 0.069).applyQuaternion(aim));
    nape.sub(chest).clampLength(0.079, 0.132).add(chest);
    hp.lerp(nape, g.bite * weight);
    q.slerp(aim, g.bite * weight);
  }
}

function wrestlingLeg(g, front, s, root, mid, ankle, toe, pawQ) {
  const { weight, u, top, side, roll, down, target, ratio, hop, path, anchor } = g;
  const inside = s === side;
  const lift = hop * (front ? 0.048 : 0.036);
  if (front) {
    // The inside wrist hooks first. The standing cat then plants the
    // outside paw as a brace when the weight comes down.
    const hold = inside || (top && (g.pin || g.clinch)) ? restPulse(u, 0.04, 0.24, 1.17, 1.387)
      : restPulse(u, 0.13, 0.31, top ? 0.375 : 1.12, top ? 0.64 : 1.37);
    const hook = V(-side * (0.058 + 0.009 * g.coat), inside ? 0.068 : -0.044, 0.022);
    if (inside) hook.lerp(top ? V(side * 0.018, 0.048, 0.014) : V(-side * 0.032, 0.054, 0.051), down);
    else if (top && (g.pin || g.landing || g.clinch)) hook.set(-side * 0.062, 0.057, -0.012);
    if (g.stand) hook.lerp(V(s * 0.077, inside ? 0.051 : -0.023, 0.032), g.stand);
    hook.multiplyScalar(ratio).add(target);
    const pad = anchor(path.start, s * 0.061, 0.133)
      .lerp(anchor(path.down, s * 0.038, 0.142), sm(0.17, 0.52, u))
      .lerp(V(s * 0.069, 0, 0.136), top ? sm(1.2, 1.42, u) : sm(1.401, 1.55, u));
    pad.y = 0.019 + lift;
    if (g.stand) pad.lerp(g.chest.clone().add(V(s * 0.075, -0.062, 0.104)), g.stand);
    pad.lerp(hook, hold);
    pad.y += 0.056 * sin(PI * hold);
    if (g.tumble && !inside) {
      const { curl, swat, age } = g.tumble;
      const dt = swat && swat.lead !== top ? age - swat.at : 1;
      const strike = restPulse(dt, -0.085, 0, 0.016, 0.12);
      const guard = g.chest.clone().add(V(s * 0.093, 0.042, 0.058));
      guard.x += s * 0.066 * restPulse(dt, -0.15, -0.077, -0.04, 0.02);
      const cheek = target.clone().add(V(s * 0.028, 0.04, -0.032));
      pad.lerp(guard.lerp(cheek, strike), curl);
    }
    if (g.standOverUp > 0.01) {
      const sw = g.standSwat;
      const isStriker = sw && (sw.lead !== top);
      const dt = isStriker ? g.age - sw.at : 1;
      const strike = restPulse(dt, -0.09, 0, 0.02, 0.13);
      if (top) {
        if (!inside) {
          // Top cat raises the free forepaw high and swats downward at the reclining opponent.
          const poise = g.chest.clone().add(V(s * 0.11, 0.055, 0.085));
          poise.y += 0.07 * restPulse(dt, -0.16, -0.08, -0.03, 0.03);
          const aim = target.clone().add(V(s * 0.015, 0.05, -0.02));
          pad.lerp(poise.lerp(aim, strike), g.standOverUp);
        } else {
          // Supporting forepaw stays planted on the floor while standing over the opponent.
          const bracePad = anchor(path.down, s * 0.068, 0.125);
          bracePad.y = 0.019;
          pad.lerp(bracePad, g.standOverUp);
        }
      } else if (!inside) {
        // Reclining cat shields with its upper paw and swipes back upward on its beat.
        const shield = g.chest.clone().add(V(s * 0.085, 0.06, 0.065));
        const swipe = target.clone().add(V(s * 0.02, -0.01, -0.02));
        pad.lerp(shield.lerp(swipe, strike), g.standOverUp);
      }
    }
    const wrist = pad.clone().add(V(-side * 0.023 * hold, 0.035 - 0.028 * hold, -0.018));
    const reach = wrist.clone().sub(root);
    if (reach.length() > 0.198) {
      const shift = reach.clone().setLength(0.198).sub(reach);
      wrist.add(shift);
      pad.add(shift);
    }
    // Route the elbows outside the space between the two faces, including
    // during the turn when one shoulder is above the other.
    const bend = V(s * 0.54, -0.48, -1);
    if (inside && top) bend.set(-s * 0.12, -1, -0.54 + 0.72 * down);
    if (inside && !top) {
      bend.set(s * (0.36 - 1.2 * down), -0.96 + 1.3 * down * down, -0.47 + 0.53 * down);
      bend.z -= restPulse(u, 0.33, 0.425, 0.50, 0.64) + restPulse(u, 1.21, 1.30, 1.42, 1.60);
    }
    const elbow = limbPoint(root, wrist, 0.1, 0.099, bend);
    elbow.y = max(0.029, elbow.y);
    mid.lerp(elbow, weight);
    ankle.lerp(wrist, weight);
    toe.lerp(pad, weight);
    pawQ.slerp(rot(0.5 * hold, side * 0.88 * hold, side * 0.48 * roll), weight);
  } else {
    const kick = g.kick(s);
    // Push off the floor one foot at a time. Preserve the world-space
    // foothold as the upper cat pivots and takes the impacts.
    const step = inside ? sm(0.215, 0.41, u) : sm(0.103, 0.245, u);
    const plant = top ? anchor(path.down, s * 0.071 - side * 0.033, -0.126)
      : anchor(path.lock, s * 0.071, -0.081);
    const pad = anchor(path.start, s * 0.065, -0.118)
      .lerp(plant, step)
      .lerp(V(s * 0.065, 0, -0.118), top ? sm(1.216, 1.37, u) : sm(1.28, 1.4, u));
    if (g.stand) pad.lerp(anchor(path.start, s * 0.065, -0.024), g.stand);
    pad.y = 0.019 + lift + 0.029 * sin(PI * step) * (1 - g.stand);
    if (top) pad.y += 0.177 * g.landing;
    const heel = pad.clone().add(V(0, 0.059, -0.046));
    if (!top) {
      const km = g.kickAt?.(s);
      const tucked = g.hip.clone().add(V(side * 0.073, inside ? 0.047 : -0.028, 0.021));
      const hit = target.clone().add(V(-side * ((inside ? 0.056 : 0.064) + 0.01 * g.coat),
        (inside ? -0.011 : -0.037) + (km?.hitY ?? 0), inside ? -0.004 : -0.021).multiplyScalar(ratio));
      if (km) {
        tucked.y += km.tuckY;
        tucked.z += km.tuckZ;
      }
      tucked.lerp(hit, kick);
      const leg = tucked.sub(root);
      leg.clampLength(0.086, 0.244);
      tucked.add(root);
      // Keep the lower foot loaded until the cat rolls onto its flank.
      const free = sm(inside ? 0.04 : 0.42, 1, roll);
      pad.lerp(tucked, free);
      // Keep each hock out from the hip as the paw kicks forward.
      // Folding it straight across the hip can flip the knee mid-kick.
      const axis = V(0, -0.79, 0.61).lerp(inside ? V(side * 0.3, 0.48, 0.69) : V(side * 0.2, 0.35, 0.69), free);
      heel.copy(pad).sub(axis.setLength(hindLengths.metatarsus));
    }
    if (g.tumble) {
      const { angle, curl } = g.tumble;
      const sweep = side * (top ? angle : -angle);
      const tuck = V(s * 0.069, -0.065, 0.094).applyAxisAngle(V(0, 0, 1), sweep).add(g.hip);
      tuck.y = max(0.028, tuck.y);
      pad.lerp(tuck, curl);
      heel.lerp(tuck.clone().add(V(-0.028 * sin(sweep), 0.04, -0.046)), curl);
    }
    // Fold the upper knee around the belly and the lower one along the floor.
    const bend = 0.25 - (inside ? 0.3 + 0.3 * g.plump : 1) * roll;
    const pole = V(s * bend, 0.24 - (inside ? 0.85 : 1.4) * roll, 1);
    const knee = limbPoint(root, heel, hindLengths.femur, hindLengths.shank, pole);
    knee.y = max(0.036, knee.y);
    mid.lerp(knee, weight);
    ankle.lerp(heel, weight);
    toe.lerp(pad, weight);
    pawQ.slerp(rot(-0.2 * roll, side * 0.86 * roll, side * 1.3 * roll), weight);
  }
}
