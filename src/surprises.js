// One short visit at a time. Draw scenery independently of the cats' choices.
// Schedule against room time so a pause doesn't skip or queue up visits.
const surprises = {
  root: group(), models: new Map(), point: V(), target: null,
  next: mix(12, 22, Math.random()), last: null, current: null, season: null,
};
const surpriseWatchModes = new Set(['wait', 'sit', 'roll', 'loaf', 'sideSit', 'listen', 'perch', 'bedrest', 'walk', 'greet']);
function canWatchSurprise(c) {
  return surpriseWatchModes.has(c.mode) && isResident(c) && !followingCommand(c) &&
    !c.exit && !c.partner && !c.flight && !c.petHand && !c.thunder && !c.sitPlay;
}
function endSurprise() {
  const s = surprises;
  if (!s.current) return;
  s.current.root.visible = false;
  s.current = s.target = null;
  s.next = t + mix(85, 165, Math.random());
}
function syncSeason() {
  const s = surprises, date = outside.date, day = date.getTime();
  if (day === s.day && s.finish === roomFinish) return;
  const season = seasonalVisit(date, roomFinish);
  const midnight = s.day != null && date.getMonth() === 0 && date.getDate() === 1 &&
    new Date(s.day).getFullYear() === date.getFullYear() - 1;
  if (s.season !== season || midnight) {
    if (season || s.current?.kind === s.season) endSurprise();
    if (season) s.last = null;
    if (s.day != null && season) s.next = midnight ? t : t + mix(4, 9, Math.random());
  }
  s.day = day;
  s.finish = roomFinish;
  s.season = season;
  dressWindow(season, date.getFullYear() + (date.getMonth() === 11 ? 1 : 0));
}

// Seek an open patch in front of an awake cat. Even if everyone is asleep,
// a visitor can still pass through without calling or moving a single cat.
function surpriseSpot() {
  let spot, best = -Infinity;
  function consider(q, bias) {
    if (!valid(q)) return;
    // Leave room for the widest arc of the flight and favour open floor
    // over narrow passages between or behind the furniture.
    const margin = min(q.x - roomSize.left, roomSize.right - q.x, q.z - roomSize.back, roomSize.front - q.z);
    if (margin < (surprises.current.kind === 'confetti' ? 1.76 : 1.25)) return;
    let score = bias + min(0.9, nearestCatDist(q)) - 0.3 * range(q, roomSize);
    for (let i = 0; i < 8; i++) {
      if (straightWalk(q, ahead(q, i * PI / 4, 0.85))) score += 0.28;
    }
    if (score > best) {
      best = score;
      spot = q;
    }
  }
  for (const c of cats) {
    if (!canWatchSurprise(c)) continue;
    for (const angle of [0, 0.65, -0.65]) {
      const q = ahead(c.p, c.dir + angle, mix(0.8, 1.35, Math.random())).setY(0);
      consider(q, (c === selected ? 1 : 0) + c.needs.curiosity + Math.random() - abs(angle));
    }
  }
  const center = V(roomSize.x, 0, roomSize.z);
  for (let i = 0; i < 24; i++) consider(ahead(center, i * 2.4, 0.34 * sqrt(i)), -0.25);
  return spot || within(center);
}
function nextSurprise(season, last) {
  if (season && !last) return season;
  const choices = ['bubbles', 'butterfly'];
  if (outside.daylight < 0.4 || outside.darkMode) choices.push('fireflies');
  if (season) choices.push(season);
  const available = choices.filter(kind => kind !== last);
  return available[Math.floor(Math.random() * available.length)];
}
function startSurprise(kind) {
  const s = surprises;
  if (!s.models.has(kind)) {
    const root = group(s.root);
    const frame = kind === 'butterfly' ? makeButterflies(root) : kind === 'balloon' ? makePaperBalloon(root)
      : kind === 'confetti' ? makeConfetti(root) : makeDrifters(root, kind);
    s.models.set(kind, { kind, root, frame });
  }
  s.current = s.models.get(kind);
  s.current.root.visible = true;
  s.last = kind;
  s.start = t;
  s.noticed = new Set();
  s.root.position.copy(surpriseSpot());
  s.root.rotation.y = Math.random() * TAU;
}
function stepSurprises() {
  const s = surprises;
  if (review || climate.off) return;
  if (fight) return endSurprise();
  if (!s.current) {
    if (t < s.next) return;
    startSurprise(nextSurprise(s.season, s.last));
  }
  const age = t - s.start;
  if (age >= 12) return endSurprise();
  s.target = s.current.frame(age);
  if (s.target) s.target.getWorldPosition(s.point);
}

// Only stop to look at a natural pause between activities. Surrounding cats
// can still follow the same point with just their eyes and ears.
function noticeSurprise(c) {
  const s = surprises;
  if (!s.target || fight || dozing(c) || s.noticed.has(c) || s.noticed.size >= 2 || t - s.start > 10 || !socialCanAct(c) ||
      c.snuggleWith || c.flock || c.fear > 0.1 || c.needs.sleep > 0.78 || c.needs.hunger > 0.8) return false;
  const d = range(c.p, s.root.position);
  if (d < 0.5 || d > 2.85 || abs(ang(yaw(c.p, s.point) - c.dir)) > 1.9) return false;
  s.noticed.add(c);
  c.heading = yaw(c.p, s.root.position);
  act(c, 'wait', min(12 - (t - s.start), 2.5 + 3 * c.needs.curiosity));
  return true;
}

const surpriseLabels = {
  bubbles: 'シャボン玉だ', butterfly: '蝶に夢中', fireflies: '光を目で追う',
  snow: '雪に夢中', balloon: '紙風船だ', confetti: '紙吹雪だ',
};
function watchingSurprise(c) {
  const g = c.gazeState;
  return surprises.target && g?.targetKey === 'surprise' && g.lockStrength > 0.65 && t < g.lockUntil &&
    canWatchSurprise(c);
}

// A soft iridescent rim and two reflections.
function bubbleFilm(g) {
  g.translate(128, 128);
  const rim = g.createRadialGradient(0, 0, 0, 0, 0, 124);
  for (const [at, color] of [[0, '#fff0'], [0.73, '#bceaff2b'], [0.9, '#7ac8f795'], [0.96, '#fff9'], [1, '#fff0']])
    rim.addColorStop(at, color);
  g.fillStyle = rim;
  g.fillRect(-128, -128, 256, 256);
  g.lineCap = 'round';
  for (const [color, radius, width, start, end] of [
    ['#f4a5ec', 109, 9, 0.1, 1.23], ['#ffed99', 109, 9, 1.3, 2.4], ['#86fff9', 112, 8, 2.5, 4.2],
    ['#fff', 96, 15, 3.7, 4.25], ['#fff', 96, 10, 4.48, 4.57], ['#fff', 94, 6, 0.55, 1.32],
  ]) {
    g.beginPath();
    g.strokeStyle = color;
    g.lineWidth = width;
    g.arc(0, 0, radius, start, end);
    g.stroke();
  }
}
function crystal(g) {
  g.translate(128, 128);
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    g.rotate(PI / 3);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 115);
    for (const s of [-1, 1]) {
      g.moveTo(0, 63); g.lineTo(36 * s, 92);
      g.moveTo(0, 51); g.lineTo(24 * s, 37);
    }
    g.lineWidth = 22;
    g.strokeStyle = '#84c7f6';
    g.stroke();
    g.lineWidth = 12;
    g.strokeStyle = 'white';
    g.stroke();
  }
}
function makeDrifters(root, kind) {
  const snow = kind === 'snow', lights = kind === 'fireflies';
  const map = lights ? glintMap : texture(256, snow ? crystal : bubbleFilm);
  const count = snow ? 26 : 12;
  const motes = magicGlints(root, count);
  for (const [i, p] of motes.children.entries()) {
    if (snow && i % 2) continue;
    p.material.map = map;
    p.material.blending = T.NormalBlending;
    p.material.color.setHex(lights ? (i % 3 ? 0xffeb73 : 0xbefe80) : 0xffffff);
  }
  return age => {
    let focus = null, largest = 0;
    for (const [i, p] of motes.children.entries()) {
      const u = cl((age - 6 * i / count) / 6), a = 2.4 * i + u * 3;
      const r = 0.48 + 0.57 * fract(i * 0.62);
      const size = (lights ? 0.14 : snow ? 0.19 : 0.25) * (0.68 + 0.32 * cos(5 * i));
      const flicker = lights ? 0.64 + 0.36 * sin(3 * age + i) : 1;
      const fade = sm(0, 0.09, u) * sm(1, snow || lights ? 0.85 : 0.982, u);
      p.visible = fade > 0;
      if (!p.visible) continue;
      const y = lights ? 0.61 + 0.32 * sin(2 * a) : snow ? 1.96 - u * 1.87 : 0.31 + u * 1.24;
      p.position.set(r * cos(a) + 0.085 * sin(5 * a), y + 0.052 * sin(3 * a), r * sin(a));
      p.material.rotation = snow ? 1.2 * i + age * 0.65 : 0;
      p.material.opacity = fade * flicker;
      p.scale.setScalar(size * (lights ? flicker : 1));
      if (size * fade > largest) {
        focus = p;
        largest = size * fade;
      }
    }
    return focus;
  };
}

// The two wings hinge independently of the banking body. Pause the wing
// beats for the glide, then dart up and around the other butterfly.
function makeButterflies(root) {
  const ink = mat(0x302337);
  const pair = ['#29cfeb', '#ff9540'].map(color => {
    const body = group(root);
    oval(body, ink, 0, 0, 0, 0.009, 0.009, 0.054, false);
    const map = texture(256, g => {
      g.fillStyle = '#271d35';
      g.beginPath();
      g.moveTo(0, 112);
      g.bezierCurveTo(143, -22, 347, -56, 205, 138);
      g.bezierCurveTo(256, 280, 63, 303, 0, 155);
      g.fill();
      g.fillStyle = color;
      for (const [x, y, w, h, a] of [[89, 86, 91, 23, -0.49], [94, 119, 88, 17, -0.15],
        [106, 158, 88, 17, 0.18], [101, 188, 74, 19, 0.52]]) {
        g.beginPath();
        g.ellipse(x, y, w, h, a, 0, TAU);
        g.fill();
      }
      g.fillStyle = '#fff3bd';
      for (const [x, y] of [[173, 32], [209, 42], [218, 71], [198, 106], [182, 201], [164, 224]]) {
        g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill();
      }
    });
    const vane = mat(0xffffff, { map, side: T.DoubleSide, alphaTest: 0.45, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 });
    const wings = [-1, 1].map(s => {
      const hinge = group(body);
      const wing = mesh(hinge, new T.PlaneGeometry(0.132, 0.182), vane, s * 0.066, 0, 0, false);
      wing.rotation.x = PI / 2;
      wing.scale.x = s;
      line(body, ink, [V(0, 0, 0.045), V(s * 0.011, 0.012, 0.066), V(s * 0.024, 0.015, 0.076)], 0.0015, 4);
      return hinge;
    });
    return { body, wings };
  });
  return age => {
    for (const [i, { body, wings }] of pair.entries()) {
      const a = age * 0.91 - i * 1.26, beat = sin(age * (27 + i) + i);
      const glide = sm(0.45, 0.85, cos(3 * a));
      body.scale.setScalar(sm(0, 0.7, age - i) * sm(12 - i, 11.35 - i, age));
      body.position.set(0.93 * sin(a), 0.65 + 0.24 * sin(a * 2.3) - 0.024 * beat + 0.44 * glide,
        0.52 * sin(2 * a) + 0.18 * i);
      body.rotation.set(0.15 * cos(a * 2.3), atan2(0.93 * cos(a), 1.04 * cos(2 * a)), 0.4 * sin(2 * a), 'YXZ');
      wings[1].rotation.z = 0.32 + (1 - glide) * 0.93 * beat;
      wings[0].rotation.z = -wings[1].rotation.z;
    }
    return pair[0].body;
  };
}

function makePaperBalloon(root) {
  const balloon = group(root);
  const paper = texture(512, (g, n) => {
    for (let i = 0; i < 8; i++) {
      const x = i * n / 8;
      const color = i % 2 ? '#fff7dc' : i % 4 ? '#ed4333' : '#e9a832';
      const fold = g.createLinearGradient(x, 0, x + n / 8, 0);
      fold.addColorStop(0, '#b87534');
      fold.addColorStop(0.08, color);
      fold.addColorStop(1, color);
      g.fillStyle = fold;
      g.fillRect(x, 0, n / 8, n);
    }
    g.fillStyle = '#ba2921';
    for (const y of [0, n - 54]) g.fillRect(0, y, n, 54);
    grain(g, n, finishRandom(), 20);
  });
  mesh(balloon, new T.SphereGeometry(0.146, 32, 18), mat(0xffffff, { map: paper }));
  oval(balloon, 0x5c2d22, 0, 0.146, 0, 0.015, 0.002, 0.015, false);
  const shadow = ao(root, 0, 0, 0.48, 0.48), world = V();
  const hops = [0.89, 0.52, 0.33, 0.79, 0.44, 0.26, 0.64, 0.89];
  return age => {
    // Each short hop loses height until the next gust lifts the paper.
    const u = fract(age / 1.6), hop = Math.floor(age / 1.6);
    const p = balloon.position.set(0.83 * sin(age * 0.83), 0, 0.34 * sin(age * 1.51));
    root.localToWorld(world.copy(p));
    // Let the light paper sail over cats crossing the landing spot.
    let h = max(4 * u * (1 - u) * hops[hop], 0.27 * sm(0.76, 0.46, range(world, workArea.center)));
    for (const c of cats) {
      if (!c.place && !c.flight) h = max(h, 0.47 * c.size * sm(0.69, 0.34, range(world, c.p)));
    }
    const appear = sm(0, 0.42, age) * sm(12, 11.47, age);
    balloon.scale.setScalar(appear);
    balloon.scale.y *= 0.89 + 0.11 * sm(0, 0.08, h);
    p.y = 0.147 * balloon.scale.y + h;
    balloon.rotation.set(0.54 * sin(age * 2.5), age * 1.65, 0.37 * cos(age * 2.3));
    shadow.position.copy(balloon.position).setY(0.005);
    shadow.material.opacity = appear * 0.44 / (1 + 6 * h);
    return balloon;
  };
}

function makeConfetti(root) {
  const foil = new T.InstancedMesh(new T.PlaneGeometry(0.041, 0.085),
    new T.MeshBasicMaterial({ side: T.DoubleSide }), 84);
  root.add(foil);
  foil.frustumCulled = false;
  const hues = [0xffca45, 0xfff0a2, 0xef655f, 0x56e0dd, 0xffebc4, 0x85a4ff];
  for (let i = 0; i < foil.count; i++) foil.setColorAt(i, C(hues[i % hues.length]));
  const lights = magicGlints(root, 16), piece = new T.Object3D();
  return age => {
    // A point of light rises and opens out into fluttering paper.
    const a = age % 3, burst = Math.floor(age / 3);
    const x = 0.65 * sin(4 * burst), z = 0.38 * cos(4 * burst);
    const f = max(0, a - 0.85), spread = 1 - Math.exp(-2.7 * f);
    for (let i = 0; i < foil.count; i++) {
      const theta = i * 2.4 + burst, r = spread * (0.25 + 0.77 * fract(i * 0.72));
      const y = 1.18 + (0.24 + 0.52 * sin(45 * i)) * spread - 0.49 * f * f;
      piece.position.set(x + r * sin(theta) + 0.06 * sin(8 * a + i), y, z + r * cos(theta));
      piece.scale.setScalar(sm(0, 0.08, f) * sm(0, 0.29, y) * sm(3, 2.72, a));
      piece.rotation.set(5 * f + i, theta + 4 * f, 2 * i + 7 * f);
      piece.updateMatrix();
      foil.setMatrixAt(i, piece.matrix);
    }
    foil.instanceMatrix.needsUpdate = true;
    lights.children.forEach((p, i) => {
      const u = cl((a - i * 0.023) / 0.85);
      p.position.set(x + spread * 0.62 * sin(i * 2.4), 0.26 + 0.92 * u + 0.42 * spread - 0.55 * f * f,
        z + spread * 0.62 * cos(i * 2.4));
      p.scale.setScalar(sm(0, 0.18, u) * sm(0.04, 0.45, p.position.y) * (i ? 0.09 : 0.25));
    });
    return lights.children[0].position.y > 0.06 ? lights.children[0] : null;
  };
}
