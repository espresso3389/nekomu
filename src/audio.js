// Seven short CC0 recordings from KVV_Audio, skymary and Zabuhailo
// (sources and edits in README). The rest of the voices use Web Audio.
import catCalls from './src/cat-calls.mp3';

// Offline Web Audio synthesizer for cat vocalizations across contexts
// (trill, chirp/chatter, meow, mrrp, purr, hiss, growl, yowl, yawn)
// with per-cat pitch variation and mouth sync.
let audioCtx = null,
  audioMaster = null,
  noiseBuf = null,
  glottalWave = null,
  soundOn = false,
  audioUnlocked = false,
  lastVoiceAt = -10;

// Offsets and lengths in the embedded mono recording, excluding the
// quiet gaps. Use the same playback rate for the jaw and the sound.
const recordedCalls = {
  meow: [[0, 0.72], [1, 0.66], [2, 0.76], [3, 0.93]],
  growl: [[4, 1.69], [6, 0.90], [7, 1.94]],
};
let decodedCalls;
function chooseCall(c, kind) {
  const calls = recordedCalls[kind];
  if (!calls) return;
  const options = calls.filter(call => call !== c.lastCall);
  const clip = options[Math.floor(Math.random() * options.length)];
  c.lastCall = clip;
  const [offset, length] = clip;
  const rate = cl(catPitch(c) * audioRand(0.94, 1.03), 0.84, 1.16);
  return { offset, length, rate };
}

// Soft glottal pulse waveform (1 / n^1.5 harmonic rolloff) to avoid harsh sawtooth buzz.
function getGlottalWave(ctx) {
  if (glottalWave && glottalWave._ctx === ctx) return glottalWave;
  if (typeof ctx.createPeriodicWave !== 'function') return null;
  const harmonics = 20;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    imag[n] = (n % 2 ? 1 : 0.82) / Math.pow(n, 1.48);
  }
  glottalWave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  glottalWave._ctx = ctx;
  return glottalWave;
}

function makeGlottalOsc(ctx) {
  const osc = ctx.createOscillator();
  const wave = getGlottalWave(ctx);
  if (wave) osc.setPeriodicWave(wave);
  else osc.type = 'triangle';
  return osc;
}

function initAudio() {
  if (audioCtx) return audioCtx;
  try {
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Ctx) return null;
    audioCtx = new Ctx();
    audioMaster = audioCtx.createGain();
    audioMaster.gain.value = 0.28;
    audioMaster.connect(audioCtx.destination);
    decodedCalls = audioCtx.decodeAudioData(catCalls.slice().buffer).catch(() => null);
    return audioCtx;
  } catch {
    audioCtx = null;
    audioMaster = null;
    return null;
  }
}

function getNoiseBuffer(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const len = Math.max(1, Math.floor(ctx.sampleRate * 0.35));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseBuf = buf;
  return buf;
}

function unlockAudio(create = false) {
  audioUnlocked = true;
  if (!audioCtx && !create && !soundOn) return;
  const ctx = initAudio();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch {}
}

function setSound(on) {
  soundOn = !!on;
  if (soundOn) unlockAudio(true);
  if (audioMaster) audioMaster.gain.setTargetAtTime(soundOn ? 0.28 : 0, audioCtx.currentTime, 0.008);
  const btn = $('sound');
  if (btn) {
    btn.classList.toggle('on', soundOn);
    btn.setAttribute('aria-pressed', String(soundOn));
    const label = tr(soundOn ? '猫の声と環境音：オン' : '猫の声と環境音：オフ');
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }
}

function catPitch(c) {
  const id = c?.id ?? 0;
  const size = cl(c?.size || 1, 0.8, 1.15);
  const sizeFactor = 1 / Math.pow(size, 0.75);
  const hash = ((Math.sin((id + 1) * 12.9898) * 43758.5453) % 1 + 1) % 1;
  const idFactor = 0.91 + hash * 0.19;
  return cl(sizeFactor * idFactor, 0.82, 1.28);
}

function voiceGainFor(c) {
  if (!c) return 0.65;
  if (isFighter(c)) return 1;
  if (c === selected) return 1;
  const d = camera?.position ? camera.position.distanceTo(c.p) : 3;
  return cl(1.85 / max(1.15, d), 0.24, 0.82);
}

// 3-formant feline vocal tract filter (Ekstrom et al. 2024: short SVT, F1~600-1300Hz,
// F2~2600-3900Hz, F3~5100-6200Hz) with dynamic jaw-opening sweep.
function formantBus(
  ctx,
  dest,
  f1Start,
  f1Mid,
  f1End,
  f2Start,
  f2Mid,
  f2End,
  q1,
  q2,
  now,
  dur,
  lpFreq = 5800,
  f3Gain = 0.16,
) {
  const input = ctx.createGain();
  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.Q.value = q1;
  f1.frequency.setValueAtTime(f1Start, now);
  f1.frequency.exponentialRampToValueAtTime(f1Mid, now + dur * 0.34);
  f1.frequency.exponentialRampToValueAtTime(f1End, now + dur);

  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.Q.value = q2;
  f2.frequency.setValueAtTime(f2Start, now);
  f2.frequency.exponentialRampToValueAtTime(f2Mid, now + dur * 0.38);
  f2.frequency.exponentialRampToValueAtTime(f2End, now + dur);

  const g1 = ctx.createGain();
  g1.gain.value = 0.82;
  const g2 = ctx.createGain();
  g2.gain.value = 0.38;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = lpFreq;

  input.connect(f1);
  input.connect(f2);
  f1.connect(g1);
  f2.connect(g2);
  g1.connect(lp);
  g2.connect(lp);

  if (f3Gain > 0.01) {
    const f3 = ctx.createBiquadFilter();
    f3.type = 'bandpass';
    f3.Q.value = 5.5;
    f3.frequency.setValueAtTime(min(6800, f2Start * 1.85), now);
    f3.frequency.exponentialRampToValueAtTime(min(7200, f2Mid * 1.62), now + dur * 0.38);
    f3.frequency.exponentialRampToValueAtTime(min(6600, f2End * 1.8), now + dur);
    const g3 = ctx.createGain();
    g3.gain.value = f3Gain;
    input.connect(f3);
    f3.connect(g3);
    g3.connect(lp);
  }

  lp.connect(dest);
  return input;
}

function addBreath(ctx, dest, now, dur, level, centerFreq) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = centerFreq;
  bp.Q.value = 1.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(level, now + min(0.018, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  src.connect(bp);
  bp.connect(g);
  g.connect(dest);
  src.start(now);
  src.stop(now + dur + 0.02);
}

// Closed-mouth nasal trill ("prrrt" / "kururu"): rising F0 with rapid 26-30Hz roll,
// heavily dampened upper formants because the mouth stays closed.
function synthTrill(ctx, dest, now, dur, pitch, level) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(level * 0.82, now + 0.028);
  env.gain.setValueAtTime(level * 0.76, now + dur * 0.72);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  env.connect(dest);

  const bus = formantBus(
    ctx,
    env,
    580 * pitch,
    740 * pitch,
    880 * pitch,
    2250 * pitch,
    2550 * pitch,
    2700 * pitch,
    3.0,
    4.5,
    now,
    dur,
    1850,
    0,
  );

  const amGain = ctx.createGain();
  amGain.gain.value = 0.7;
  amGain.connect(bus);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 26 + Math.random() * 5;
  const amDepth = ctx.createGain();
  amDepth.gain.value = 0.3;
  lfo.connect(amDepth);
  amDepth.connect(amGain.gain);

  const fmDepth = ctx.createGain();
  fmDepth.gain.value = 28 * pitch;
  lfo.connect(fmDepth);

  const base = (310 + Math.random() * 40) * pitch;
  const top = (610 + Math.random() * 90) * pitch;

  const osc1 = makeGlottalOsc(ctx);
  osc1.frequency.setValueAtTime(base, now);
  osc1.frequency.exponentialRampToValueAtTime(top, now + dur * 0.84);
  osc1.frequency.exponentialRampToValueAtTime(top * 0.96, now + dur);
  fmDepth.connect(osc1.frequency);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(base, now);
  osc2.frequency.exponentialRampToValueAtTime(top, now + dur * 0.84);
  osc2.frequency.exponentialRampToValueAtTime(top * 0.96, now + dur);
  fmDepth.connect(osc2.frequency);

  const g2 = ctx.createGain();
  g2.gain.value = 0.45;
  osc1.connect(amGain);
  osc2.connect(g2);
  g2.connect(amGain);

  addBreath(ctx, env, now, dur * 0.55, level * 0.06, 1500 * pitch);

  lfo.start(now);
  osc1.start(now);
  osc2.start(now);
  const stopAt = now + dur + 0.03;
  lfo.stop(stopAt);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

// Short chirp or prey-watching chatter ("ek-ek-ek" / "n-ah!").
function synthChirp(ctx, dest, now, dur, pitch, level, pulses) {
  if (pulses > 1) {
    const step = dur / pulses;
    for (let i = 0; i < pulses; i++) {
      const t0 = now + i * step;
      const pd = step * 0.68;
      const pStart = (820 + Math.random() * 140) * pitch;
      const pEnd = (540 + Math.random() * 75) * pitch;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(level * 0.72, t0 + 0.009);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + pd);
      env.connect(dest);

      const bus = formantBus(
        ctx,
        env,
        1100 * pitch,
        1320 * pitch,
        880 * pitch,
        3100 * pitch,
        3650 * pitch,
        2800 * pitch,
        4.2,
        5.0,
        t0,
        pd,
        5200,
        0.12,
      );

      const osc = makeGlottalOsc(ctx);
      osc.frequency.setValueAtTime(pStart, t0);
      osc.frequency.exponentialRampToValueAtTime(pEnd, t0 + pd);
      osc.connect(bus);
      addBreath(ctx, env, t0, pd * 0.6, level * 0.14, 3200);

      osc.start(t0);
      osc.stop(t0 + pd + 0.02);
    }
    return;
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(level * 0.8, now + 0.015);
  env.gain.exponentialRampToValueAtTime(level * 0.5, now + dur * 0.56);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  env.connect(dest);

  const bus = formantBus(
    ctx,
    env,
    780 * pitch,
    1260 * pitch,
    840 * pitch,
    2750 * pitch,
    3650 * pitch,
    2650 * pitch,
    3.8,
    4.6,
    now,
    dur,
    5400,
    0.14,
  );

  const osc = makeGlottalOsc(ctx);
  const f0 = (540 + Math.random() * 70) * pitch;
  const fPeak = (840 + Math.random() * 140) * pitch;
  osc.frequency.setValueAtTime(f0, now);
  osc.frequency.exponentialRampToValueAtTime(fPeak, now + dur * 0.34);
  osc.frequency.exponentialRampToValueAtTime(f0 * 0.92, now + dur);
  osc.connect(bus);

  addBreath(ctx, env, now, dur * 0.4, level * 0.1, 2900);

  osc.start(now);
  osc.stop(now + dur + 0.03);
}

// Meow: nasal /m/ onset (closed mouth LPF) opening into /a/ (F1~1300Hz, F2~3850Hz)
// and closing back toward /o-u/ (F1~650Hz).
function synthMeow(ctx, dest, now, dur, pitch, level) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(level * 0.82, now + dur * 0.18);
  env.gain.linearRampToValueAtTime(level * 0.72, now + dur * 0.56);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  env.connect(dest);

  // Nasal /m/ -> open mouth -> closed mouth radiation filter.
  const mouthLP = ctx.createBiquadFilter();
  mouthLP.type = 'lowpass';
  mouthLP.frequency.setValueAtTime(1150 * pitch, now);
  mouthLP.frequency.exponentialRampToValueAtTime(5800, now + dur * 0.24);
  mouthLP.frequency.exponentialRampToValueAtTime(1900 * pitch, now + dur);
  mouthLP.connect(env);

  const bus = formantBus(
    ctx,
    mouthLP,
    620 * pitch,
    1300 * pitch,
    660 * pitch,
    2650 * pitch,
    3850 * pitch,
    2700 * pitch,
    4.0,
    4.8,
    now,
    dur,
    6400,
    0.16,
  );

  const vib = ctx.createOscillator();
  vib.type = 'sine';
  vib.frequency.value = 5.4 + Math.random() * 1.4;
  const vibG = ctx.createGain();
  vibG.gain.value = 8 * pitch;
  vib.connect(vibG);

  const friendly = Math.random() < 0.55;
  const fStart = (440 + Math.random() * 55) * pitch;
  const fPeak = (friendly ? 690 + Math.random() * 110 : 620 + Math.random() * 95) * pitch;
  const fEnd = (friendly ? 510 + Math.random() * 70 : 395 + Math.random() * 55) * pitch;

  const osc1 = makeGlottalOsc(ctx);
  osc1.frequency.setValueAtTime(fStart, now);
  osc1.frequency.exponentialRampToValueAtTime(fPeak, now + dur * 0.34);
  osc1.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
  vibG.connect(osc1.frequency);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(fStart, now);
  osc2.frequency.exponentialRampToValueAtTime(fPeak, now + dur * 0.34);
  osc2.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
  vibG.connect(osc2.frequency);

  const g2 = ctx.createGain();
  g2.gain.value = 0.32;
  osc1.connect(bus);
  osc2.connect(g2);
  g2.connect(bus);

  addBreath(ctx, env, now, dur * 0.28, level * 0.08, 2800);

  vib.start(now);
  osc1.start(now);
  osc2.start(now);
  const stopAt = now + dur + 0.03;
  vib.stop(stopAt);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

// Short friendly rising greeting / landing vocalization ("mrrp" / "nya!").
function synthMrrp(ctx, dest, now, dur, pitch, level) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(level * 0.74, now + 0.02);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  env.connect(dest);

  const bus = formantBus(
    ctx,
    env,
    640 * pitch,
    1140 * pitch,
    1240 * pitch,
    2550 * pitch,
    3450 * pitch,
    3700 * pitch,
    3.6,
    4.6,
    now,
    dur,
    4400,
    0.1,
  );

  const osc = makeGlottalOsc(ctx);
  const f0 = (420 + Math.random() * 55) * pitch;
  osc.frequency.setValueAtTime(f0, now);
  osc.frequency.exponentialRampToValueAtTime(f0 * (1.52 + Math.random() * 0.18), now + dur * 0.85);
  osc.connect(bus);

  osc.start(now);
  osc.stop(now + dur + 0.02);
}

// Low 25-28Hz purr with chest resonance and gentle breathing modulation.
function synthPurr(ctx, dest, now, dur, pitch, level) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(level * 0.46, now + dur * 0.22);
  env.gain.setValueAtTime(level * 0.4, now + dur * 0.74);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  env.connect(dest);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(210 * pitch, now);
  lp.frequency.linearRampToValueAtTime(290 * pitch, now + dur * 0.45);
  lp.frequency.linearRampToValueAtTime(185 * pitch, now + dur);
  lp.Q.value = 2.0;
  lp.connect(env);

  const purrHz = 25 + Math.random() * 3.5;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = purrHz;

  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.value = purrHz * 0.5;
  const subG = ctx.createGain();
  subG.gain.value = 0.5;

  const am = ctx.createGain();
  am.gain.value = 0.65;
  const breathLfo = ctx.createOscillator();
  breathLfo.type = 'sine';
  breathLfo.frequency.value = 1.4 + Math.random() * 0.5;
  const breathG = ctx.createGain();
  breathG.gain.value = 0.3;
  breathLfo.connect(breathG);
  breathG.connect(am.gain);

  osc.connect(am);
  sub.connect(subG);
  subG.connect(am);
  am.connect(lp);

  addBreath(ctx, lp, now, dur * 0.88, level * 0.15, 220);

  osc.start(now);
  sub.start(now);
  breathLfo.start(now);
  const stopAt = now + dur + 0.03;
  osc.stop(stopAt);
  sub.stop(stopAt);
  breathLfo.stop(stopAt);
}

// Unvoiced broadband turbulent hiss (1kHz-9kHz, open oral cavity resonance sweep).
function synthHiss(ctx, dest, now, dur, pitch, level) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  src.loop = true;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1150;

  const bp1 = ctx.createBiquadFilter();
  bp1.type = 'bandpass';
  bp1.frequency.setValueAtTime(4200 * cl(pitch, 0.88, 1.12), now);
  bp1.frequency.linearRampToValueAtTime(5200 * cl(pitch, 0.88, 1.12), now + dur * 0.35);
  bp1.frequency.exponentialRampToValueAtTime(3000, now + dur);
  bp1.Q.value = 1.6;

  const bp2 = ctx.createBiquadFilter();
  bp2.type = 'bandpass';
  bp2.frequency.value = 1950;
  bp2.Q.value = 1.9;

  const g2 = ctx.createGain();
  g2.gain.value = 0.42;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(level * 0.72, now + 0.022);
  env.gain.setValueAtTime(level * 0.62, now + dur * 0.56);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  src.connect(hp);
  hp.connect(bp1);
  hp.connect(bp2);
  bp1.connect(env);
  bp2.connect(g2);
  g2.connect(env);
  env.connect(dest);

  src.start(now);
  src.stop(now + dur + 0.03);
}

// Low agonistic growl: low F0 (95-145Hz) + subharmonic + 28Hz roughness, muffled tubular mouth.
function synthGrowl(ctx, dest, now, dur, pitch, level) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(level * 0.62, now + dur * 0.16);
  env.gain.setValueAtTime(level * 0.55, now + dur * 0.74);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  env.connect(dest);

  const bus = formantBus(
    ctx,
    env,
    480 * pitch,
    560 * pitch,
    430 * pitch,
    1350 * pitch,
    1520 * pitch,
    1220 * pitch,
    2.4,
    3.0,
    now,
    dur,
    1350,
    0,
  );

  const am = ctx.createGain();
  am.gain.value = 0.66;
  am.connect(bus);

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 26 + Math.random() * 8;
  const amG = ctx.createGain();
  amG.gain.value = 0.34;
  lfo.connect(amG);
  amG.connect(am.gain);

  const f0 = (105 + Math.random() * 32) * pitch;
  const osc1 = makeGlottalOsc(ctx);
  osc1.frequency.setValueAtTime(f0, now);
  osc1.frequency.linearRampToValueAtTime(f0 * 1.1, now + dur * 0.48);
  osc1.frequency.linearRampToValueAtTime(f0 * 0.9, now + dur);
  osc1.connect(am);

  const osc2 = ctx.createOscillator();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(f0 * 0.5, now);
  osc2.frequency.linearRampToValueAtTime(f0 * 0.54, now + dur * 0.48);
  osc2.frequency.linearRampToValueAtTime(f0 * 0.45, now + dur);
  const g2 = ctx.createGain();
  g2.gain.value = 0.65;
  osc2.connect(g2);
  g2.connect(am);

  lfo.start(now);
  osc1.start(now);
  osc2.start(now);
  const stopAt = now + dur + 0.03;
  lfo.stop(stopAt);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

// Agonistic yowl: long sweeping F0 with wide vibrato and open-jaw feline formants.
function synthYowl(ctx, dest, now, dur, pitch, level) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(level * 0.82, now + dur * 0.14);
  env.gain.linearRampToValueAtTime(level * 0.76, now + dur * 0.66);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  env.connect(dest);

  const bus = formantBus(
    ctx,
    env,
    740 * pitch,
    1380 * pitch,
    680 * pitch,
    2800 * pitch,
    3950 * pitch,
    2550 * pitch,
    4.2,
    5.0,
    now,
    dur,
    6200,
    0.18,
  );

  const vib = ctx.createOscillator();
  vib.type = 'sine';
  vib.frequency.value = 7.0 + Math.random() * 2.2;
  const vibG = ctx.createGain();
  vibG.gain.value = 16 * pitch;
  vib.connect(vibG);

  const fStart = (430 + Math.random() * 55) * pitch;
  const fHigh = (810 + Math.random() * 130) * pitch;
  const fEnd = (340 + Math.random() * 50) * pitch;

  const osc1 = makeGlottalOsc(ctx);
  osc1.frequency.setValueAtTime(fStart, now);
  osc1.frequency.exponentialRampToValueAtTime(fHigh, now + dur * 0.38);
  osc1.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
  vibG.connect(osc1.frequency);

  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(fStart, now);
  osc2.frequency.exponentialRampToValueAtTime(fHigh, now + dur * 0.38);
  osc2.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
  vibG.connect(osc2.frequency);

  const g2 = ctx.createGain();
  g2.gain.value = 0.28;
  osc1.connect(bus);
  osc2.connect(g2);
  g2.connect(bus);

  addBreath(ctx, env, now, dur * 0.35, level * 0.12, 3100);

  vib.start(now);
  osc1.start(now);
  osc2.start(now);
  const stopAt = now + dur + 0.03;
  vib.stop(stopAt);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

// Soft breathy descending yawn sigh.
function synthYawn(ctx, dest, now, dur, pitch, level) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(level * 0.32, now + dur * 0.24);
  env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  env.connect(dest);

  const bus = formantBus(
    ctx,
    env,
    1150 * pitch,
    880 * pitch,
    620 * pitch,
    3100 * pitch,
    2650 * pitch,
    2200 * pitch,
    2.6,
    3.4,
    now,
    dur,
    3400,
    0,
  );

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(580 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(320 * pitch, now + dur);
  osc.connect(bus);

  addBreath(ctx, env, now, dur * 0.85, level * 0.16, 1850);

  osc.start(now);
  osc.stop(now + dur + 0.03);
}

async function playVoiceNow(ctx, c, kind, dur, pulses, clip) {
  const buffer = clip && await decodedCalls;
  if (!soundOn || paused || review || !audioMaster || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime + 0.01;
    const pitch = catPitch(c);
    const level = voiceGainFor(c);
    if (buffer) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = clip.rate;
      const gain = ctx.createGain();
      gain.gain.value = level * (kind === 'growl' ? 1.36 : 1.06);
      source.connect(gain).connect(audioMaster);
      source.start(now, clip.offset, clip.length);
    } else if (kind === 'trill') synthTrill(ctx, audioMaster, now, dur, pitch, level);
    else if (kind === 'chirp') synthChirp(ctx, audioMaster, now, dur, pitch, level, pulses);
    else if (kind === 'mrrp') synthMrrp(ctx, audioMaster, now, dur, pitch, level);
    else if (kind === 'purr') synthPurr(ctx, audioMaster, now, dur, pitch, level);
    else if (kind === 'hiss') synthHiss(ctx, audioMaster, now, dur, pitch, level);
    else if (kind === 'growl') synthGrowl(ctx, audioMaster, now, dur, pitch, level);
    else if (kind === 'yowl') synthYowl(ctx, audioMaster, now, dur, pitch, level);
    else if (kind === 'yawn') synthYawn(ctx, audioMaster, now, dur, pitch, level);
    else synthMeow(ctx, audioMaster, now, dur, pitch, level);
  } catch {}
}

function synthVoice(c, kind, dur, pulses, clip) {
  if (!soundOn || paused || review) return;
  const ctx = audioCtx || (audioUnlocked ? initAudio() : null);
  if (!ctx || !audioMaster) return;
  if (ctx.state === 'running') {
    playVoiceNow(ctx, c, kind, dur, pulses, clip);
  } else if (ctx.state === 'suspended' && audioUnlocked) {
    try {
      const p = ctx.resume();
      if (p && typeof p.then === 'function') {
        p.then(() => playVoiceNow(ctx, c, kind, dur, pulses, clip)).catch(() => {});
      }
    } catch {}
  }
}

function audioRand(a = 0, b = 1) {
  return a + (b - a) * Math.random();
}

function resetVoice(c) {
  c.voiceUntil = 0;
  c.voiceSince = 0;
  c.voiceDur = 0;
  c.voiceKind = null;
  c.voicePulses = 1;
  c.voiceNext = t + rn(6, 18);
  c.voiceLastMode = c.mode || null;
  c.voiceWasAir = false;
  c.voiceYawned = false;
  c.voiceDefendedAt = -10;
}

function speak(c, kind = 'chirp', force = false, burst = 0) {
  if (!c) return;
  const pulses = burst || (kind === 'chirp' && Math.random() < 0.45 ? (Math.random() < 0.5 ? 2 : 3) : 1);
  const clip = chooseCall(c, kind);
  const dur = clip ? clip.length / clip.rate :
    kind === 'trill'
      ? audioRand(0.24, 0.34)
      : kind === 'mrrp'
        ? audioRand(0.14, 0.22)
        : kind === 'purr'
          ? audioRand(0.75, 1.15)
          : kind === 'hiss'
            ? audioRand(0.32, 0.52)
            : kind === 'yowl'
                ? audioRand(0.46, 0.72)
                : kind === 'yawn'
                  ? audioRand(0.38, 0.56)
                  : kind === 'chirp'
                    ? pulses > 1
                      ? pulses * 0.088 + 0.04
                      : audioRand(0.16, 0.23)
                    : audioRand(0.34, 0.52);
  c.voiceKind = kind;
  c.voiceSince = t;
  c.voiceDur = dur;
  c.voiceUntil = t + dur;
  c.voicePulses = pulses;
  const minGap = kind === 'hiss' || kind === 'yowl' || kind === 'growl' ? 0.22 : kind === 'purr' ? 0.65 : 0.38;
  if (force || t - lastVoiceAt > minGap) {
    lastVoiceAt = t;
    synthVoice(c, kind, dur, pulses, clip);
    // Muting playback doesn't silence the cat inside the simulation.
    if (!inReplay(c) && kind !== 'purr' && kind !== 'yawn') {
      const source = c.head.clone().multiplyScalar(c.size).applyQuaternion(c.root.quaternion).add(c.p);
      for (const other of cats) {
        if (other === c || !isResident(other) || !other.root.visible || !restingModes.includes(other.mode)) continue;
        if (other.p.distanceTo(source) < 2.4) turnEarsToSound(other, source, dur);
      }
    }
  }
}

const VOICE_IDLE_MODES = new Set(['wait', 'walk', 'sit', 'loaf', 'sideSit', 'perch', 'stare', 'greet']);
const VOICE_PURR_MODES = new Set(['pet', 'roll', 'groomed', 'groom', 'rub', 'loaf', 'sideSit']);

function voiceOnModeChange(c, prev, mode) {
  if (mode === 'spar') {
    c.voiceNext = c.since + sparWarning(c).start + 0.16;
  } else if (mode === 'faceOff') {
    const r = Math.random();
    speak(c, r < 0.52 ? 'growl' : r < 0.8 ? 'mrrp' : r < 0.94 ? 'hiss' : 'yowl', true);
    c.voiceNext = t + audioRand(1.5, 2.8);
  } else if (mode === 'flee') {
    if (Math.random() < 0.68) speak(c, Math.random() < 0.52 ? 'mrrp' : Math.random() < 0.65 ? 'chirp' : 'yowl');
    c.voiceNext = t + audioRand(2.2, 4.5);
  } else if (mode === 'offBalance') {
    speak(c, Math.random() < 0.55 ? 'yowl' : 'chirp', true);
    c.voiceNext = t + audioRand(2, 4);
  } else if (mode === 'pursue') {
    if (Math.random() < 0.65) speak(c, Math.random() < 0.55 ? 'trill' : 'mrrp');
    c.voiceNext = t + audioRand(2.4, 5.0);
  } else if (mode === 'tease') {
    if (Math.random() < 0.65) speak(c, Math.random() < 0.55 ? 'trill' : 'mrrp');
    c.voiceNext = t + audioRand(2.2, 4.5);
  } else if (mode === 'roll') {
    if (Math.random() < 0.72) speak(c, Math.random() < 0.65 ? 'purr' : 'trill');
    c.voiceNext = t + audioRand(2.0, 4.2);
  } else if (mode === 'eat' || mode === 'snack' || mode === 'drink' || mode === 'drinkwalk') {
    if (Math.random() < 0.65) speak(c, Math.random() < 0.55 ? 'meow' : 'mrrp');
    c.voiceNext = t + audioRand(4, 8);
  } else if (mode === 'greet') {
    if (Math.random() < 0.66) speak(c, 'meow');
    c.voiceNext = t + audioRand(4, 9);
  } else if (mode === 'meet' && c.social !== 'spar') {
    if (Math.random() < 0.55) speak(c, Math.random() < 0.55 ? 'trill' : 'mrrp');
    c.voiceNext = t + audioRand(3.5, 7.5);
  } else if (mode === 'pet') {
    speak(c, Math.random() < 0.65 ? 'purr' : 'trill');
    c.voiceNext = t + audioRand(1.5, 3.0);
  } else if (mode === 'call' && prev !== 'call') {
    if (Math.random() < 0.72) speak(c, Math.random() < 0.6 ? 'meow' : 'mrrp');
    c.voiceNext = t + audioRand(2.5, 5);
  } else if (mode === 'stalk' || mode === 'flick') {
    if (Math.random() < 0.42) speak(c, 'chirp');
    c.voiceNext = t + audioRand(2.6, 5.2);
  }
}

function voiceTick(c, dt) {
  if (!isResident(c) || c === passenger) return;
  if (typeof review !== 'undefined' && review) return;

  // No friendly landing chirp in the middle of an attack. A cat on
  // the ledge can start growling while it turns to face the other cat.
  if (c.skirmish) {
    const move = c.skirmish;
    c.voiceWasAir = false;
    c.voiceLastMode = c.mode;
    if (c === move.attacker && move.phase === 'aim' && !move.voiced && c.voiceUntil <= t) {
      move.voiced = true;
      if (move.spot || Math.random() < 0.58) speak(c, 'growl', isFighter(c));
    }
    return;
  }
  // Landing vocalization ("mrrp") after a jump.
  const inAir = !!c.flight;
  if (c.voiceWasAir && !inAir && c.voiceUntil <= t && Math.random() < 0.42) {
    speak(c, 'mrrp');
    c.voiceNext = max(c.voiceNext || 0, t + audioRand(3.5, 7));
  }
  c.voiceWasAir = inAir;
  if (inAir) return;

  // Trigger contextual voice on mode entry.
  if (c.mode !== c.voiceLastMode) {
    const prev = c.voiceLastMode;
    c.voiceLastMode = c.mode;
    c.voiceYawned = false;
    if (prev !== null && (c.voiceUntil <= t || c.mode === 'spar')) voiceOnModeChange(c, prev, c.mode);
  }

  // Soft yawn voice during the yawn phase of stretch combo.
  if (c.mode === 'stretch' && (c.stretchYawn || 0) > 0.35 && !c.voiceYawned && c.voiceUntil <= t) {
    c.voiceYawned = true;
    if (Math.random() < 0.65) speak(c, 'yawn');
    return;
  }

  // Resting cat reacting when poked/defending its perch (mostly playful/mild, rarely hiss).
  const reply = c.partner?.mode === 'tease' ? teaseFrame(c.partner, t - c.partner.since) : null;
  if (
    (reply?.swat > 0.4 || c.partner?.mode === 'reachBed') &&
    t - (c.voiceDefendedAt || -10) > 2.8 &&
    c.voiceUntil <= t
  ) {
    c.voiceDefendedAt = t;
    const r = Math.random();
    const kind = reply?.angry || r < 0.36 ? 'growl' : r < 0.7 ? 'mrrp' : r < 0.9 ? 'purr' : 'hiss';
    speak(c, kind, kind === 'hiss');
    return;
  }

  if (c.voiceUntil > t || t < (c.voiceNext || 0)) return;

  if (c.mode === 'spar') {
    const warning = sparWarning(c);
    if (c.wrestle) {
      const hold = c.wrestle;
      if (!c.lead && !hold.voiced && t - hold.start > 0.42 && t - hold.start < 0.65) {
        hold.voiced = true;
        if (Math.random() < 0.56) speak(c, Math.random() < 0.72 ? 'growl' : 'yowl');
      }
    } else if (!c.sparPlan?.breakAway && !warning.silent && t - c.since < warning.start + 0.63) {
      speak(c, Math.random() < 0.68 ? 'growl' : 'hiss', isFighter(c));
      c.voiceNext = t + 1.55;
    }
    return;
  }
  if (c.mode === 'faceOff') {
    if (Math.random() < dt * 0.55) {
      const r = Math.random();
      speak(c, r < 0.52 ? 'growl' : r < 0.78 ? 'mrrp' : r < 0.9 ? 'yowl' : 'hiss', true);
      c.voiceNext = t + audioRand(1.5, 2.8);
    }
    return;
  }

  // Stalking / hunting chatter.
  if (c.mode === 'stalk' || c.mode === 'flick') {
    if (Math.random() < dt * 0.28) {
      speak(c, 'chirp');
      c.voiceNext = t + audioRand(2.4, 5.0);
    }
    return;
  }

  // Content purring while petted, rolling, rubbing, grooming, or loafing.
  if (VOICE_PURR_MODES.has(c.mode) || c.petHand) {
    const petted = c.mode === 'pet' || !!c.petHand;
    const purrRate =
      petted
        ? 0.72
        : c.mode === 'rub'
          ? 0.55
          : c.mode === 'groomed'
            ? 0.48
            : c.mode === 'roll'
              ? 0.45
              : c.mode === 'groom'
                ? 0.34
                : 0.12;
    if (Math.random() < dt * purrRate) {
      const wantTrill = (petted || c.mode === 'roll' || c.mode === 'rub') && Math.random() < 0.24;
      speak(c, wantTrill ? 'trill' : 'purr');
      const shortGap = petted || c.mode === 'roll' || c.mode === 'rub';
      c.voiceNext = t + audioRand(shortGap ? 1.5 : 3.2, shortGap ? 3.0 : 7.0);
      return;
    }
  }

  // Hungry / affectionate meowing when idle.
  if (!VOICE_IDLE_MODES.has(c.mode)) return;
  if (c.curl > 0.05 || c.stretch > 0.05 || c.wash > 0.02 || c.groom > 0.02) return;
  if (c.stance === 'cat' && c.mode !== 'stare') return;

  const hungry = (c.needs?.hunger || 0) > 0.68;
  const rate = c.mode === 'stare' ? 0.16 : c.mode === 'greet' ? 0.24 : hungry ? 0.12 : c === selected ? 0.11 : 0.05;
  if (Math.random() < dt * rate) {
    const r = Math.random();
    let kind;
    if (c.mode === 'stare') kind = r < 0.72 ? 'chirp' : 'trill';
    else if (hungry) kind = r < 0.7 ? 'meow' : 'mrrp';
    else if (c.mode === 'greet') kind = r < 0.55 ? 'meow' : r < 0.85 ? 'trill' : 'mrrp';
    else if (c.mode === 'walk') kind = r < 0.39 ? 'meow' : r < 0.67 ? 'trill' : r < 0.9 ? 'mrrp' : 'chirp';
    else kind = r < 0.54 ? 'meow' : r < 0.72 ? 'chirp' : r < 0.86 ? 'trill' : 'mrrp';
    speak(c, kind);
    c.voiceNext = t + audioRand(12, 28);
  }
}

function voiceFrame(c) {
  if (!c.voiceUntil || t >= c.voiceUntil) return null;
  const u = cl((t - (c.voiceSince || 0)) / max(0.05, c.voiceDur || 0.25));
  const env = sm(0, 0.15, u) * sm(1, 0.72, u);
  let mouth;
  if (c.voiceKind === 'purr' || c.voiceKind === 'trill' || c.voiceKind === 'yawn') {
    mouth = 0;
  } else if (c.voiceKind === 'hiss') {
    mouth = env * 0.68;
  } else if (c.voiceKind === 'growl') {
    const opening = c.lastCall?.[0] === 4 ? 0.22 : 0.66;
    mouth = env * (0.16 + opening * sin(PI * u) ** 2 + 0.045 * sin(u * PI * 9));
  } else if (c.voiceKind === 'yowl') {
    mouth = env * (0.52 + 0.22 * sin(u * PI));
  } else if (c.voiceKind === 'mrrp') {
    mouth = env * 0.36;
  } else if (c.voiceKind === 'chirp' && (c.voicePulses || 1) > 1) {
    mouth = abs(sin(u * PI * c.voicePulses)) * 0.46 * sm(0, 0.08, u) * sm(1, 0.9, u);
  } else if (c.voiceKind === 'meow') {
    mouth = env * (0.4 + 0.18 * sin(u * PI));
  } else {
    mouth = env * 0.42;
  }
  const lift =
    env *
    (c.voiceKind === 'purr' || c.voiceKind === 'yawn'
      ? 0
      : c.voiceKind === 'hiss' || c.voiceKind === 'yowl'
        ? 0.45
        : c.voiceKind === 'growl'
          ? 0.15
          : c.voiceKind === 'meow'
            ? 1
            : c.voiceKind === 'trill'
              ? 0.75
              : 0.85);
  return { lift, mouth };
}

if (typeof window !== 'undefined') {
  const onGesture = () => unlockAudio(false);
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture, { passive: true });
}
