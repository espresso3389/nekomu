// The world outside the window: the time of day moves the sun across the
// sky and through the room, clouds gather, rain falls and beads on the glass,
// and storms bring lightning and thunder. Cats can read `outside` to react.
const outside = {
  hour: 12,
  sunEl: 0.5,
  sunAz: 0,
  moonEl: 0,
  moonLit: 0,
  daysAhead: 0,
  clockDate: null,
  daylight: 1,
  cloud: 0.2,
  rain: 0,
  storm: 0,
  wet: 0,
  flash: 0,
  // Floor point lit by the sun through the window, and how bright it is.
  patch: V(-1, 0, -1.5),
  patchLight: 0,
  // Simulated seconds since start, the last thunderclap and its loudness.
  time: 0,
  thunderAt: -1e9,
  thunderLoud: 0,
  clockMode: 'live',
  fixedHour: 12,
  // Day of the year to use instead of today's date (for tests).
  fixedDay: null,
  weatherMode: 'auto',
  weather: 'clear',
  weatherTimer: 0,
  // Seconds left of a quick change after the weather is picked by hand.
  rush: 0,
  // Lights-out mode: near-pitch-black room where silhouettes barely show,
  // lightning still reveals the room, eyes catch light, and cats prowl.
  darkMode: false,
  darkLevel: 0,
};
// Called with the loudness (0..1) when thunder reaches the room, and when
// lightning flashes.
const thunderHooks = [],
  lightningHooks = [];
const weathers = {
  clear: { cloud: 0.18, rain: 0, storm: 0, label: '晴れ', stay: [240, 600] },
  cloudy: { cloud: 0.9, rain: 0, storm: 0, label: 'くもり', stay: [150, 360] },
  rain: { cloud: 1, rain: 0.7, storm: 0, label: '雨', stay: [150, 330] },
  storm: { cloud: 1, rain: 1, storm: 1, label: '雷雨', stay: [70, 170] },
};
const weatherNext = {
  clear: [['cloudy', 1]],
  cloudy: [['clear', 0.5], ['rain', 0.36], ['storm', 0.14]],
  rain: [['cloudy', 0.55], ['storm', 0.25], ['clear', 0.2]],
  storm: [['rain', 1]],
};
// Weather uses its own random source so the seeded room stays reproducible.
function pickWeather(from) {
  let r = Math.random();
  for (const [name, p] of weatherNext[from]) if ((r -= p) <= 0) return name;
  return weatherNext[from][0][0];
}
function setWeather(name, instant = false) {
  const w = weathers[name];
  outside.weather = name;
  outside.weatherTimer = w.stay[0] + Math.random() * (w.stay[1] - w.stay[0]);
  if (name === 'clear') w.cloud = 0.08 + Math.random() * 0.32;
  if (instant) {
    outside.cloud = w.cloud;
    outside.rain = w.rain;
    outside.storm = w.storm;
    outside.wet = w.rain ? 1 : 0;
  }
}
{
  const r = Math.random();
  setWeather(r < 0.55 ? 'clear' : r < 0.8 ? 'cloudy' : r < 0.95 ? 'rain' : 'storm', true);
}

// Solar position for a mid-latitude town; the window faces south (-z) so
// morning sun comes from the left (-x) and evening sun from the right.
function solar(hour, day) {
  return horizontal(((hour - 12) * PI) / 12, -0.4091 * cos((TAU * (day + 10)) / 365));
}
function horizontal(h, dec) {
  const lat = 0.62;
  const el = Math.asin(sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(h));
  const az = atan2(sin(h), cos(h) * sin(lat) - Math.tan(dec) * cos(lat));
  return [el, az];
}
// Low-order ecliptic coordinates (Astronomy Answers, USNO). Use the room's
// solar noon and latitude, not the observer's real longitude or location.
function lunar(hour, utc) {
  const d = (utc - Date.UTC(2000, 0, 1, 12)) / 864e5,
    rad = PI / 180,
    tilt = 23.44 * rad,
    anomaly = (134.963 + 13.064993 * d) * rad,
    lon = (218.316 + 13.176396 * d + 6.289 * sin(anomaly)) * rad,
    lat = 5.128 * rad * sin((93.272 + 13.22935 * d) * rad),
    g = (357.529 + 0.98560028 * d) * rad,
    sunLon = (280.459 + 0.98564736 * d + 1.915 * sin(g) + 0.02 * sin(2 * g)) * rad;
  const sunRA = atan2(sin(sunLon) * cos(tilt), cos(sunLon)),
    ra = atan2(sin(lon) * cos(tilt) - Math.tan(lat) * sin(tilt), cos(lon)),
    dec = Math.asin(sin(lat) * cos(tilt) + cos(lat) * sin(tilt) * sin(lon));
  return horizontal(((hour - 12) * PI) / 12 + sunRA - ra, dec);
}
function dayOfYear(d) {
  return (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5;
}
function skyDir(el, az, out) {
  return out.set(cos(el) * sin(az), sin(el), -cos(el) * cos(az));
}

// Sky colours by solar elevation in degrees.
const skyKeys = [
  [-18, 0x060a1a, 0x0b1126],
  [-9, 0x131c44, 0x2a2f5c],
  [-3, 0x2f3f78, 0xb5707a],
  [2, 0x4d73ad, 0xf2995e],
  [8, 0x6b9bd2, 0xf5cf9c],
  [22, 0x7fb7e6, 0xcfecf8],
].map(([e, z, h]) => [e, C(z), C(h)]);
function skyAt(deg, zenith, horizon) {
  let i = 0;
  while (i < skyKeys.length - 2 && deg > skyKeys[i + 1][0]) i++;
  const [e0, z0, h0] = skyKeys[i],
    [e1, z1, h1] = skyKeys[i + 1],
    t = cl((deg - e0) / (e1 - e0));
  zenith.copy(z0).lerp(z1, t);
  horizon.copy(h0).lerp(h1, t);
}

const skyGLSL = /* glsl */ `
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0., a = .5;
    for (int i = 0; i < 5; i++) {
      s += a * noise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= .5;
    }
    return s;
  }
`;
const skyVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;
const skyUniforms = {
  land: { value: landTex },
  bolt: { value: null },
  boltRect: { value: new T.Vector4(0.4, 0.5, 0.08, 0.4) },
  zenith: { value: C(0) },
  horizon: { value: C(0) },
  sunCol: { value: C(0) },
  moonCol: { value: C(0xdfe6ff) },
  cloudLit: { value: C(0) },
  cloudDark: { value: C(0) },
  landLight: { value: C(0) },
  streak: { value: C(0) },
  sunUv: { value: new T.Vector2() },
  moonUv: { value: new T.Vector2() },
  moonLightDir: { value: V() },
  sunGlow: { value: 0 },
  moonVis: { value: 0 },
  stars: { value: 0 },
  cloud: { value: 0 },
  rain: { value: 0 },
  flash: { value: 0 },
  time: { value: 0 },
};
const skyMat = new T.ShaderMaterial({
  uniforms: skyUniforms,
  // Keep the garden inside the opening even from above. Extend the rays
  // through the four corners to put it behind the sparrow and its ledge.
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vec3 world = (modelMatrix * vec4(position, 1.)).xyz;
      vec3 ray = world - cameraPosition;
      vec3 offset = ray * (.51 / max(.01, -ray.z));
      vUv = (vec2(position.x, world.y - 1.36) + offset.xy) / vec2(8., 4.3) + .5;
      gl_Position = projectionMatrix * viewMatrix * vec4(world + offset, 1.);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D land, bolt;
    uniform vec4 boltRect;
    uniform vec3 zenith, horizon, sunCol, moonCol, cloudLit, cloudDark, landLight, streak;
    uniform vec2 sunUv, moonUv;
    uniform vec3 moonLightDir;
    uniform float sunGlow, moonVis, stars, cloud, rain, flash, time;
    varying vec2 vUv;
    ${skyGLSL}
    void main() {
      vec2 uv = vUv, asp = vec2(1.86, 1.);
      float h = clamp((uv.y - .45) / .55, 0., 1.);
      vec3 col = mix(horizon, zenith, pow(h, .6));
      vec2 sp = uv * asp * 90.;
      vec2 si = floor(sp);
      float sh = hash(si);
      float star = step(.982, sh) * smoothstep(.3, 0., length(fract(sp) - .5 - (hash(si + 3.1) - .5) * .5));
      col += star * stars * h * (.6 + .4 * sin(time * 2. + sh * 60.));
      vec2 mp = (uv - moonUv) * asp / .027;
      float md = length(mp);
      float lit = .5 + .5 * moonLightDir.z;
      float disc = (1. - smoothstep(.94, 1.04, md)) * moonVis;
      vec3 normal = vec3(mp, sqrt(max(0., 1. - dot(mp, mp))));
      float face = smoothstep(-.045, .045, dot(normal, moonLightDir));
      col = mix(col, moonCol * (.035 + .965 * face), disc);
      col += moonCol * moonVis * lit * .24 * exp(-md * .38);
      float sd = length((uv - sunUv) * asp);
      col += sunCol * sunGlow * (.6 * exp(-sd * 7.) + .25 * exp(-sd * 1.5) + 3. * smoothstep(.018, .015, sd));
      vec2 cp = uv * asp * vec2(2.2, 4.) + vec2(time * .006, 0.);
      float n = fbm(cp + vec2(0., fbm(cp * .5 + time * .002)));
      float thr = mix(.76, -.08, cloud);
      float cov = smoothstep(thr, thr + .22, n) * smoothstep(.3, .5, uv.y);
      vec3 cc = mix(cloudLit, cloudDark, smoothstep(.25, .8, n) * (.45 + .4 * cloud) + rain * .3);
      col = mix(col, cc, cov);
      vec2 bu = (uv - boltRect.xy) / boltRect.zw;
      float b = 0.;
      if (bu.x > 0. && bu.y > 0. && bu.x < 1. && bu.y < 1.) b = texture2D(bolt, bu).a;
      col += flash * (vec3(.75, .8, 1.) * (.6 + 1.4 * n) + b * vec3(3., 3.1, 3.8));
      vec4 L = texture2D(land, uv);
      col = col * (1. - L.a) + L.rgb * landLight;
      col = mix(col, cloudLit * .8, rain * .35 * L.a);
      float r = 0.;
      for (int k = 0; k < 2; k++) {
        float sc = k == 0 ? 150. : 240.;
        vec2 p = vec2(uv.x * sc + uv.y * sc * .05, uv.y * sc * .05 + time * (k == 0 ? 6. : 4.5) + float(k) * 7.);
        float c = floor(p.x), hc = hash(vec2(c, float(k)));
        float y = p.y + hc * 13., f = fract(y);
        float on = step(hash(vec2(c * 1.3, floor(y))), .4 * rain);
        r += on * smoothstep(.2, 0., abs(fract(p.x) - .5)) * smoothstep(0., .08, f) * smoothstep(.4, .1, f) * (k == 0 ? 1. : .6);
      }
      col += r * streak;
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
mesh(room, new T.PlaneGeometry(paneW, paneH), skyMat, paneX, pane.bottom + paneH / 2, pane.z, false);

// Rain on the window pane: beads that land and stay, and drips that slide
// down in fits and starts, leaving a trail of droplets. A bead works as a
// tiny lens, so it shows the bright sky at its bottom and the garden at
// its top.
const glassUniforms = {
  skyC: { value: C(0) },
  groundC: { value: C(0) },
  glint: { value: C(0) },
  size: { value: new T.Vector2(paneW, paneH) },
  watchedDrop: { value: new T.Vector2(-1, -1) },
  dropTime: { value: 0 },
  dripTime: { value: 0 },
  density: { value: 0 },
  wet: { value: 0 },
  rain: { value: 0 },
};
const glassMat = new T.ShaderMaterial({
  uniforms: glassUniforms,
  vertexShader: skyVertex,
  transparent: true,
  depthWrite: false,
  fragmentShader: /* glsl */ `
    uniform vec3 skyC, groundC, glint;
    uniform vec2 size, watchedDrop;
    uniform float dropTime, dripTime, density, wet, rain;
    varying vec2 vUv;
    ${skyGLSL}
    float best = 0.;
    vec2 bestD = vec2(0.);
    void keep(vec2 d, float m) {
      if (m > best) {
        best = m;
        bestD = d;
      }
    }
    // Pixel footprint in metres, taken once so it stays valid in branches.
    float px = .001;
    float disc(vec2 d, float r) {
      float aa = min(.9, px * 1.4 / r + .02);
      return 1. - smoothstep(1. - aa, 1., length(d));
    }
    void beads(vec2 p, float cell, float seed) {
      vec2 q = p / cell, id = floor(q), f = fract(q);
      float h1 = hash(id + seed), h2 = hash(id + seed + 17.3);
      float t = dropTime / (5. + 9. * hash(id * 1.7 + seed)) + h1 * 9.;
      float cyc = floor(t), ph = fract(t);
      vec2 c = .25 + .5 * vec2(hash(id + cyc * 3.7 + seed + 1.), hash(id + cyc * 5.1 + seed + 2.));
      float exist = step(hash(id + cyc * 7.13 + seed), density);
      float r = (.13 + .2 * h2) * mix(.45, 1., wet);
      vec2 d = (f - c) / r;
      d.y *= 1.08;
      keep(d, disc(d, r * cell) * exist * smoothstep(0., .02, ph) * (1. - smoothstep(.95, 1., ph)));
    }
    float wob(float y, float h) {
      return .006 * sin(y * 37. + h * 20.) + .0025 * sin(y * 91. + h * 7.);
    }
    float drips(vec2 p, float colW, float seed) {
      float cx = floor(p.x / colW), hc = hash(vec2(cx, seed));
      float t = dripTime / (3.5 + 5. * hc) + hash(vec2(cx, seed + 4.)) * 10.;
      float cyc = floor(t), ph = fract(t);
      if (hash(vec2(cx + seed, cyc)) > rain * .3) return 0.;
      float g = ph + sin(ph * 18.85) / 18.85 * .85;
      float top = size.y * (.5 + .5 * hash(vec2(cx, cyc + 9.)));
      float y = top - g * (top + .1);
      float x0 = (cx + .2 + .6 * hash(vec2(cx, cyc + 2.))) * colW;
      vec2 d = vec2(p.x - x0 - wob(y, hc), p.y - y) / .0075;
      d.y *= d.y > 0. ? .75 : 1.25;
      keep(d, disc(d, .0075));
      if (p.y < y || p.y > top) return 0.;
      float age = (p.y - y) / max(.01, top - y);
      float tc = .016, ty = floor(p.y / tc), th = hash(vec2(cx * 3.1, ty + cyc * 11.));
      vec2 td = vec2(p.x - x0 - wob((ty + .5) * tc, hc) - (th - .5) * .005, mod(p.y, tc) - tc * .5) / (.002 + .0025 * th);
      keep(td, disc(td, .002 + .0025 * th) * step(.4, th) * (1. - age * .5));
      return smoothstep(.003, .0012, abs(p.x - x0 - wob(p.y, hc))) * (1. - age * .7);
    }
    void main() {
      vec2 p = vUv * size;
      px = length(fwidth(p));
      if (wet < .002) discard;
      beads(p, .034, 0.);
      beads(p + .4, .021, 31.);
      float streak = drips(p, .055, 7.) + drips(p + vec2(.027, 0.), .055, 19.);
      vec2 delta = p - watchedDrop;
      if (abs(delta.x) < .014 && delta.y > -.014) {
        vec2 lens = delta / vec2(.011, .014);
        keep(lens, disc(lens, .011));
        streak += (1. - smoothstep(.001, .003, abs(delta.x))) * (1. - smoothstep(.01, .19, delta.y));
      }
      vec3 film = mix(skyC, vec3(.75), .4);
      vec3 col = film;
      float a = wet * .06 + streak * .22 * wet;
      if (best > 0.) {
        vec2 d = bestD;
        float l = length(d);
        vec3 c = mix(skyC, groundC, smoothstep(-.7, .7, d.y));
        c *= mix(1., .35, smoothstep(.5, 1., l));
        c += glint * smoothstep(.34, 0., length(d - vec2(-.3, .42)));
        col = mix(col, c, best);
        a = mix(a, .93, best);
      }
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});
mesh(room, new T.PlaneGeometry(paneW, paneH), glassMat, paneX, pane.bottom + paneH / 2, pane.z, false);

// A fresh lightning bolt for every strike, drawn into a small canvas the
// sky shader places behind the trees.
const boltCanvas = document.createElement('canvas');
boltCanvas.width = 128;
boltCanvas.height = 512;
const boltTex = new T.CanvasTexture(boltCanvas);
skyUniforms.bolt.value = boltTex;
function drawBolt() {
  const g = boltCanvas.getContext('2d');
  g.clearRect(0, 0, 128, 512);
  g.strokeStyle = '#fff';
  g.shadowColor = '#fff';
  g.shadowBlur = 8;
  g.lineCap = g.lineJoin = 'round';
  const branch = (x, y, w, len) => {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    while (y < len) {
      x = cl(x + (Math.random() - 0.5) * 34, 8, 120);
      y += 10 + Math.random() * 24;
      g.lineTo(x, y);
      if (w > 1.5 && Math.random() < 0.12) {
        g.stroke();
        branch(x, y, w * 0.5, y + 60 + Math.random() * 120);
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(x, y);
      }
    }
    g.stroke();
  };
  branch(40 + Math.random() * 48, 0, 4, 512);
  boltTex.needsUpdate = true;
  const u = 0.32 + Math.random() * 0.36;
  skyUniforms.boltRect.value.set(u - 0.03, 0.42, 0.06, 0.5);
}

// Lightning is mostly felt as light: the clouds beyond the window flare and
// a hard, cold light floods in through the panes, throwing the window frame
// across the floor for an instant. It flickers a few times, and only some
// strikes show a bolt. The thunder follows after a delay that grows with
// distance.
const flashDir = V();
let strike = null,
  boltShown = false,
  nextStrike = 8,
  pendingThunder = [];
function lightning(t) {
  const near = Math.random() < 0.25;
  const dist = near ? 0.05 + Math.random() * 0.2 : 0.35 + Math.random() * 0.65;
  const pulses = [];
  let at = t;
  for (let i = 0, n = 1 + Math.floor(Math.random() * 4); i < n; i++) {
    pulses.push([at, (1.2 - dist * 0.6) * (i ? 0.45 + Math.random() * 0.55 : 1)]);
    at += 0.05 + Math.random() * (i ? 0.2 : 0.1);
  }
  strike = pulses;
  // Light from high in the clouds, somewhere across the window.
  flashDir.set((Math.random() - 0.5) * 1.1, 0.8 + Math.random() * 0.4, -0.75).normalize().multiplyScalar(7.6);
  boltShown = Math.random() < (near ? 0.5 : 0.25);
  for (const hook of lightningHooks) hook(near);
  if (boltShown) drawBolt();
  pendingThunder.push({ at: t + 0.25 + dist * 5, loud: cl(1.1 - dist * 0.9), near });
}
function flashAt(t) {
  if (!strike) return 0;
  let f = 0;
  for (const [s, a] of strike) if (t >= s) f = max(f, a * Math.exp(-(t - s) * 11));
  if (t > strike[strike.length - 1][0] + 0.6) strike = null;
  return f;
}

// Rain hiss and thunder share the cats' sound switch.
let rainVoice = null,
  longNoise = null;
function noiseLoop(ctx) {
  if (longNoise && longNoise.sampleRate === ctx.sampleRate) return longNoise;
  const len = ctx.sampleRate * 4,
    buf = ctx.createBuffer(1, len, ctx.sampleRate),
    data = buf.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    brown = (brown + 0.02 * w) / 1.02;
    data[i] = w * 0.42 + brown * 3.2;
  }
  return (longNoise = buf);
}
function audible() {
  return soundOn && !paused && !review && audioCtx && audioMaster && audioCtx.state === 'running';
}
function rainSound() {
  const level = audible() ? outside.rain : 0;
  if (!rainVoice) {
    if (level < 0.01) return;
    const ctx = audioCtx,
      src = ctx.createBufferSource(),
      hp = ctx.createBiquadFilter(),
      lp = ctx.createBiquadFilter(),
      lfo = ctx.createOscillator(),
      lfoGain = ctx.createGain(),
      gain = ctx.createGain();
    src.buffer = noiseLoop(ctx);
    src.loop = true;
    hp.type = 'highpass';
    hp.frequency.value = 260;
    lp.type = 'lowpass';
    lp.frequency.value = 1550;
    lp.Q.value = 0.7;
    lfo.type = 'sine';
    lfo.frequency.value = 0.16;
    lfoGain.gain.value = 220;
    lfo.connect(lfoGain).connect(lp.frequency);
    gain.gain.value = 0;
    src.connect(hp).connect(lp).connect(gain).connect(audioMaster);
    src.start();
    lfo.start();
    rainVoice = { gain, level: 0 };
  }
  if (abs(level - rainVoice.level) > 0.005) {
    rainVoice.level = level;
    rainVoice.gain.gain.setTargetAtTime(level * 0.085, audioCtx.currentTime, 0.5);
  }
}
function thunderSound(loud, near) {
  if (!audible()) return;
  const ctx = audioCtx,
    now = ctx.currentTime,
    src = ctx.createBufferSource(),
    lp = ctx.createBiquadFilter(),
    gain = ctx.createGain();
  src.buffer = noiseLoop(ctx);
  src.loop = true;
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(near ? 2400 : 260 + 300 * loud, now);
  lp.frequency.setTargetAtTime(140, now + (near ? 0.08 : 0.3), 0.9);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(loud * (near ? 3 : 1.6), now + (near ? 0.015 : 0.3));
  let t = now + (near ? 0.2 : 0.5);
  for (let i = 0; i < 5; i++) {
    t += 0.25 + Math.random() * 0.55;
    gain.gain.linearRampToValueAtTime(loud * (0.4 + Math.random() * 0.9) * Math.exp(-i * 0.35) * 1.6, t);
  }
  gain.gain.linearRampToValueAtTime(0, t + 2.2);
  src.connect(lp).connect(gain).connect(audioMaster);
  src.start(now);
  src.stop(t + 2.3);
}

// Lights as authored for a clear midday, kept for the motion review.
const lightBase = {
  hemi: [hemi.color.clone(), hemi.groundColor.clone(), hemi.intensity],
  sun: [sun.color.clone(), sun.position.clone(), sun.intensity],
  key: [key.color.clone(), key.intensity],
  rim: [rim.color.clone(), rim.intensity],
  bg: scene.background.clone(),
};
const nightSky = C(0x7884b0),
  nightGround = C(0x9a7a62),
  overcastSky = C(0xe2e6ec),
  lampColor = C(0xffc58a),
  flashColor = C(0xd8e2ff),
  lowSun = C(0xff9550),
  moonLight = C(0x8ea6d8),
  nightBg = C(0x403c4a),
  greyBg = C(0xe4ddd2),
  darkHemiSky = C(0x1e2846),
  darkHemiGround = C(0x141219),
  darkKeyColor = C(0x46547a),
  darkRimColor = C(0x7c94cc),
  darkBg = C(0x05060b),
  markerLightCol = C(0xfffaf0),
  markerDarkCol = C(0x8ea4d0),
  sunDir = V(),
  moonDir = V(),
  tint = C(0),
  grey = C(0);
function setDarkMode(on) {
  outside.darkMode = !!on;
  document.body.classList.toggle('dark-room', outside.darkMode);
  if (outside.darkMode) wakeForDarkProwl();
  skyTick(0);
  skyPanel();
  still = 0;
}
function skyLights(neutral) {
  if (neutral) {
    hemi.color.copy(lightBase.hemi[0]);
    hemi.groundColor.copy(lightBase.hemi[1]);
    hemi.intensity = lightBase.hemi[2];
    sun.color.copy(lightBase.sun[0]);
    sun.position.copy(lightBase.sun[1]);
    sun.intensity = lightBase.sun[2];
    key.color.copy(lightBase.key[0]);
    key.intensity = lightBase.key[1];
    rim.color.copy(lightBase.rim[0]);
    rim.intensity = lightBase.rim[1];
    scene.background.copy(lightBase.bg);
    for (const arc of markers.children) {
      arc.material.opacity = 0.92;
      arc.material.color.copy(markerLightCol);
    }
    for (const m of aoMats) m.color.setHex(0xffffff);
    return;
  }
  const o = outside,
    dark = o.darkLevel,
    [el, az] = solar(o.hour, o.day),
    [mel, maz] = lunar(o.hour, o.utc);
  o.sunEl = el;
  o.sunAz = az;
  skyDir(el, az, sunDir);
  skyDir(mel, maz, moonDir);
  o.moonEl = mel;
  o.moonLit = cl((1 - sunDir.dot(moonDir)) / 2);
  const dl = sm(-0.1, 0.12, sin(el)),
    clear = 1 - 0.92 * sm(0.2, 0.95, o.cloud),
    sunUp = sm(-0.02, 0.12, sin(el)),
    moonUp = sm(0, 0.15, sin(mel)) * (1 - sm(-0.12, 0, sin(el))),
    low = 1 - sm(0.05, 0.45, sin(el)),
    flash = o.flash;
  o.daylight = dl;
  if (roomFinish === 'tatami') {
    const glow = dl * (1 - dark) * (1 - o.cloud * 0.5);
    hallPaper.emissiveIntensity = 0.095 * glow;
    for (const { sheet } of shojiPanels) sheet.material.emissiveIntensity = hallPaper.emissiveIntensity;
  }
  // Sunlight by day; the moon takes over once the sun is well down.
  const sunI = 2.11 * sunUp * clear * (1 - 0.3 * o.rain) * (1 - dark * 0.99),
    moonI = 0.32 * moonUp * clear * o.moonLit * mix(1, 0.16, dark);
  if (sunI >= moonI) {
    sun.position.copy(sunDir).setY(max(sunDir.y, 0.05)).normalize().multiplyScalar(7.6);
    sun.color.copy(lightBase.sun[0]).lerp(lowSun, low * 0.85);
    sun.intensity = sunI;
  } else {
    sun.position.copy(moonDir).setY(max(moonDir.y, 0.05)).normalize().multiplyScalar(7.6);
    sun.color.copy(moonLight);
    sun.intensity = moonI;
  }
  o.patchLight = (sunI / 2.11) * (1 - dark);
  // Outside, the sunny side of the house faces across the lawn.
  if (roomFinish === 'garden') {
    sun.position.z *= -1;
    drawGardenRain(o);
  }
  const flashI = min(flash, 1) * 7.5;
  if (flashI > sun.intensity) {
    sun.position.copy(flashDir);
    sun.color.copy(flashColor);
    sun.intensity = flashI;
  }
  if (sunDir.y > 0.02) {
    const s = max(sunDir.y, 0.05);
    o.patch.set(-1 - (sunDir.x * 1.2) / s, 0, -2.84 - (sunDir.z * 1.2) / s);
  }
  hemi.color
    .copy(nightSky)
    .lerp(lightBase.hemi[0], dl)
    .lerp(overcastSky, o.cloud * 0.45 * dl)
    .lerp(darkHemiSky, dark)
    .lerp(flashColor, min(1, flash));
  hemi.groundColor.copy(nightGround).lerp(lightBase.hemi[1], dl).lerp(darkHemiGround, dark);
  const normalHemi = mix(0.52, 1.29, dl) * (1 - 0.14 * o.cloud - 0.1 * o.rain);
  hemi.intensity = mix(normalHemi, 0.048, dark) + flash * 1.85;
  // The room lamp warms the fill light as evening comes, unless lights are off.
  key.color.copy(lampColor).lerp(lightBase.key[0], dl).lerp(darkKeyColor, dark);
  const normalKey = mix(1.2, 1.26 * (1 - 0.18 * o.cloud - 0.12 * o.rain), dl);
  key.intensity = mix(normalKey, 0.036, dark);
  rim.color.copy(lightBase.rim[0]).lerp(darkRimColor, dark);
  const normalRim = mix(0.32, 1.01, dl) * (1 - 0.3 * o.cloud);
  rim.intensity = mix(normalRim, 0.15, dark);
  scene.background
    .copy(lightBase.bg)
    .lerp(greyBg, o.cloud * 0.4 * dl)
    .lerp(nightBg, (1 - dl) * 0.78)
    .lerp(darkBg, dark)
    .lerp(flashColor, min(0.55, flash * 0.38) * dark);
  for (const arc of markers.children) {
    arc.material.opacity = mix(0.92, 0.16, dark);
    arc.material.color.copy(markerLightCol).lerp(markerDarkCol, dark);
  }
  const aoShade = mix(1, cl(0.05 + flash * 0.95), dark);
  for (const m of aoMats) m.color.setRGB(aoShade, aoShade, aoShade);

  // Sky and garden.
  const u = skyUniforms,
    skyDl = dl * (1 - dark * 0.92),
    deg = mix((el * 180) / PI, -18, dark * 0.92);
  skyAt(deg, u.zenith.value, u.horizon.value);
  const bright = mix(0.05, 1, skyDl) * (1 - 0.35 * o.rain);
  grey.setRGB(0.62, 0.65, 0.7).multiplyScalar(bright);
  const overcast = pow(o.cloud, 1.5) * 0.85;
  u.zenith.value.lerp(grey, overcast);
  u.horizon.value.lerp(grey, overcast);
  u.cloudLit.value.setRGB(0.04, 0.045, 0.07).lerp(tint.setRGB(1, 0.97, 0.95).lerp(u.horizon.value, low * 0.6), skyDl);
  u.cloudLit.value.multiplyScalar((1 - 0.25 * o.cloud) * (1 - 0.35 * o.rain) * mix(1, 0.35, dark));
  u.cloudDark.value.copy(u.cloudLit.value).multiplyScalar(0.55);
  u.sunCol.value.copy(sun.color).multiplyScalar(sunUp * (1 - dark));
  u.sunGlow.value = clear * (0.4 + 0.6 * low) * (1 - dark);
  // Project the sun into the moon's local right/up/toward-viewer axes.
  u.moonLightDir.value.set(
    cos(el) * sin(az - maz),
    sin(el) * cos(mel) - cos(el) * sin(mel) * cos(az - maz),
    -sunDir.dot(moonDir),
  );
  u.moonVis.value = sm(-0.05, 0.1, sin(mel)) * (1 - skyDl) * clear * sm(0.001, 0.02, o.moonLit);
  u.stars.value = max(1 - sm(-0.2, -0.04, sin(el)), dark * 0.85) * (1 - o.cloud * 0.95);
  const toUv = (e, a, v) => v.set(0.5 + (cl(a, -2, 2) / (PI / 2)) * 0.2, 0.47 + (e / (PI / 2)) * 0.9);
  toUv(el, az, u.sunUv.value);
  // Compress the moon's arc into the upper panes, including high winter moons.
  u.moonUv.value.set(0.5 + maz * 0.106, 0.47 + 0.266 * (1 - Math.exp(-4.5 * max(0, mel))));
  u.landLight.value
    .setRGB(0.05, 0.06, 0.1)
    .lerp(tint.setRGB(1, 1, 1).lerp(sun.color, low * 0.5 * sunUp), pow(skyDl, 1.6))
    .multiplyScalar((1 - 0.4 * o.cloud * skyDl) * (1 - 0.3 * o.rain) * mix(1, 0.3, dark))
    .addScalar(flash * 0.6);
  u.streak.value.copy(u.cloudLit.value).multiplyScalar(0.3 + flash);
  u.cloud.value = o.cloud;
  u.rain.value = o.rain;
  u.flash.value = flash;
  if (!boltShown) u.boltRect.value.x = -1;
  u.time.value = o.time;

  const g = glassUniforms;
  g.skyC.value.copy(u.horizon.value).lerp(u.cloudLit.value, o.cloud * 0.6).addScalar(flash * 0.8);
  g.groundC.value.setRGB(0.12, 0.17, 0.07).multiply(u.landLight.value);
  g.glint.value.copy(key.color).multiplyScalar((0.25 + 0.6 * dl) * (1 - dark * 0.88) + flash);
  g.wet.value = o.wet;
  g.density.value = o.wet * 0.85;
  g.rain.value = o.rain;
}

function clockText(hour) {
  const m = Math.floor(((hour % 24) + 24) % 24 * 60);
  return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
}
function skyPanel() {
  const o = outside;
  $('hour').value = o.hour.toFixed(2);
  const date = o.daysAhead ? (o.date.getMonth() + 1) + tr('月') + o.date.getDate() + tr('日 ') : '';
  $('clockText').textContent = date + clockText(o.hour) + (o.clockMode === 'live' ? tr('（いま）') : o.clockMode === 'fast' ? tr('（早回し）') : '');
  $('weatherText').textContent = tr(weathers[o.weather].label);
  $('clockNow').setAttribute('aria-pressed', o.clockMode === 'live');
  $('clockFast').setAttribute('aria-pressed', o.clockMode === 'fast');
  for (const b of document.querySelectorAll('[data-weather]'))
    b.setAttribute('aria-pressed', b.dataset.weather === o.weatherMode);
  $('roomLightText').textContent = o.darkMode ? tr('消灯') : tr('点灯');
  $('roomLightOn').setAttribute('aria-pressed', !o.darkMode);
  $('roomLightOff').setAttribute('aria-pressed', o.darkMode);
}
let panelAt = -1;
function skyTick(dt, neutral = false) {
  const o = outside,
    now = new Date();
  if (o.clockMode === 'live') {
    o.clockDate = null;
    o.daysAhead = 0;
    o.hour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
  } else {
    // Keep a real midnight from advancing a simulated day a second time.
    o.clockDate ??= now;
    // A whole day passes in four minutes when fast-forwarding.
    if (o.clockMode === 'fast') {
      const hour = o.fixedHour + dt * 0.1;
      o.daysAhead += Math.floor(hour / 24);
      o.fixedHour = hour % 24;
    }
    o.hour = o.fixedHour;
  }
  const base = o.clockDate ?? now;
  o.date = new Date(base.getFullYear(), 0, (o.fixedDay ?? dayOfYear(base)) + o.daysAhead);
  o.day = dayOfYear(o.date);
  o.utc = o.clockMode === 'live' && o.fixedDay == null ? now.getTime() : o.date.getTime() + o.hour * 36e5;
  if (dt > 0) {
    o.time += dt;
    if (o.weatherMode === 'auto' && (o.weatherTimer -= dt) <= 0) setWeather(pickWeather(o.weather));
    const w = weathers[o.weather],
      pace = o.rush > 0 ? 5 : 1;
    o.rush -= dt;
    o.cloud = damp(o.cloud, w.cloud, 0.08 * pace, dt);
    o.rain = damp(o.rain, w.rain, (o.rain < w.rain && o.cloud < 0.9 ? 0.04 : 0.22) * pace, dt);
    o.storm = damp(o.storm, w.storm, 0.3 * pace, dt);
    o.wet = o.rain > 0.05 ? damp(o.wet, 1, 0.5, dt) : damp(o.wet, 0, 0.012, dt);
    o.darkLevel = damp(o.darkLevel, o.darkMode ? 1 : 0, 12, dt);
    if (abs(o.darkLevel - (o.darkMode ? 1 : 0)) > 0.002) still = 0;
    glassUniforms.dropTime.value += dt * sm(0.02, 0.3, o.rain);
    glassUniforms.dripTime.value += dt * sm(0.1, 0.4, o.rain);
    if (o.storm > 0.6 && (nextStrike -= dt) <= 0) {
      lightning(o.time);
      nextStrike = 7 + Math.random() * 26;
    }
    for (const t of pendingThunder.splice(0))
      if (o.time >= t.at) {
        o.thunderAt = o.time;
        o.thunderLoud = t.loud;
        thunderSound(t.loud, t.near);
        for (const hook of thunderHooks) hook(t.loud);
      } else pendingThunder.push(t);
  } else {
    o.darkLevel = o.darkMode ? 1 : 0;
  }
  o.flash = flashAt(o.time);
  if (o.flash > 0.01) still = 0;
  rainSound();
  skyLights(neutral);
  if ($('outside').open && abs(o.time - panelAt) > 0.25) {
    panelAt = o.time;
    skyPanel();
  }
}

// The window panel in the extras menu.
$('hour').oninput = () => {
  outside.clockMode = 'manual';
  outside.fixedHour = +$('hour').value;
  skyTick(0);
  skyPanel();
  still = 0;
};
$('outside').addEventListener('toggle', () => $('outside').open && skyPanel());
$('outside').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const o = outside;
  if (b.id === 'clockNow') o.clockMode = 'live';
  else if (b.id === 'clockFast') {
    o.fixedHour = o.hour;
    o.clockMode = o.clockMode === 'fast' ? 'manual' : 'fast';
  } else if (b.id === 'roomLightOn' || b.id === 'roomLightOff') {
    setDarkMode(b.id === 'roomLightOff');
    return;
  } else if (b.dataset.weather) {
    const w = b.dataset.weather;
    o.weatherMode = w;
    if (w !== 'auto') setWeather(w, paused);
    else o.weatherTimer = 60 + Math.random() * 120;
    o.rush = 12;
    if (w === 'storm') nextStrike = 1.5;
  }
  skyTick(0);
  skyPanel();
  still = 0;
});
skyTick(0);
