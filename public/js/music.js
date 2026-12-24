const STORAGE_KEY = "dorehami-music";
const TRACK_URL = "/audio/dorehami-party.mp3";
const TRACK_VOLUME = 0.18;
const TRACK_DUCK = 0.06;
const SYNTH_VOLUME = 0.22;
const SYNTH_DUCK = 0.07;

// Fallback synth constants: original D Hijaz party tune, used only if the audio file cannot play.
const BPM = 132;
const EIGHTH = 60 / BPM / 2;
const STEPS_PER_BAR = 12;
const BARS = 16;
const LOOP_STEPS = STEPS_PER_BAR * BARS;
const LOOKAHEAD = 0.14;

const Fs4 = 66;
const G4 = 67;
const A4 = 69;
const Bb4 = 70;
const C5 = 72;
const D5 = 74;
const Eb5 = 75;
const Fs5 = 78;
const G5 = 79;
const A5 = 81;
const Bb5 = 82;
const C6 = 84;
const D3 = 50;
const G3 = 55;
const A3 = 57;
const Bb3 = 58;
const D2 = 38;
const G2 = 43;
const A2 = 45;
const Bb2 = 46;

const SANTUR = [
  D5, 0, Fs5, G5, 0, Fs5, D5, 0, C5, Bb4, 0, A4,
  G4, 0, Bb4, C5, 0, D5, C5, 0, A4, 0, 0, 0,
  D5, 0, A5, 0, G5, Fs5, G5, 0, Fs5, D5, 0, 0,
  Bb4, 0, D5, Fs5, 0, G5, A5, 0, G5, Fs5, Eb5, D5,
  D5, Fs5, G5, A5, 0, G5, Fs5, 0, D5, C5, 0, Bb4,
  A4, 0, C5, D5, 0, Eb5, D5, 0, C5, A4, 0, 0,
  G4, Bb4, C5, D5, 0, C5, Bb4, 0, A4, G4, 0, Fs4,
  G4, 0, A4, 0, D5, 0, 0, 0, A4, 0, D5, 0,
  A5, 0, G5, Fs5, 0, G5, A5, 0, Bb5, A5, 0, G5,
  Fs5, 0, G5, A5, 0, G5, Fs5, 0, Eb5, D5, 0, 0,
  D5, 0, Fs5, A5, 0, G5, Fs5, 0, D5, 0, C5, D5,
  Eb5, 0, Fs5, G5, 0, A5, G5, 0, Fs5, D5, 0, 0,
  A5, G5, Fs5, G5, 0, A5, Bb5, 0, A5, G5, Fs5, G5,
  A5, 0, D5, Fs5, 0, A5, G5, 0, Fs5, D5, 0, 0,
  Bb4, C5, D5, Fs5, 0, D5, C5, 0, A4, Bb4, C5, D5,
  A4, 0, G4, Fs4, 0, G4, A4, 0, D5, 0, 0, 0,
];

const NEY = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, A4, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, D5, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, Fs5, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  D5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  A5, 0, 0, 0, 0, 0, G5, 0, 0, 0, 0, 0,
  Fs5, 0, 0, 0, 0, 0, D5, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, A4, 0, 0, 0, 0, 0,
  G5, 0, 0, 0, 0, 0, Fs5, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, Bb5, 0, 0, 0, A5, 0,
  0, 0, 0, 0, 0, 0, G5, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  D5, 0, 0, 0, A4, 0, 0, 0, D5, 0, 0, 0,
];

const BASS = [
  D2, 0, 0, 0, 0, 0, A2, 0, 0, 0, 0, 0,
  G2, 0, 0, 0, 0, 0, D3, 0, 0, 0, A2, 0,
  D2, 0, 0, 0, 0, 0, A2, 0, 0, 0, 0, 0,
  Bb2, 0, 0, 0, 0, 0, A2, 0, 0, 0, G2, 0,
  D2, 0, 0, 0, A2, 0, D3, 0, 0, 0, 0, 0,
  G2, 0, 0, 0, 0, 0, A2, 0, 0, 0, 0, 0,
  Bb2, 0, 0, 0, 0, 0, G2, 0, 0, 0, A2, 0,
  D2, 0, 0, 0, 0, 0, A2, 0, 0, 0, D2, 0,
  D2, 0, 0, 0, 0, 0, A2, 0, 0, 0, 0, 0,
  G2, 0, 0, 0, 0, 0, D3, 0, 0, 0, 0, 0,
  Bb2, 0, 0, 0, 0, 0, A2, 0, 0, 0, 0, 0,
  G2, 0, 0, 0, A2, 0, D3, 0, 0, 0, A2, 0,
  D2, 0, 0, 0, 0, 0, A2, 0, 0, 0, 0, 0,
  G2, 0, 0, 0, 0, 0, A2, 0, 0, 0, 0, 0,
  Bb2, 0, 0, 0, 0, 0, G2, 0, 0, 0, A2, 0,
  D2, 0, 0, 0, A2, 0, D2, 0, 0, 0, 0, 0,
];

const PAD = [D3, G3, A3, Bb3, D3, G3, Bb3, A3, D3, G3, Bb3, A3, D3, G3, Bb3, D3];

localStorage.setItem(STORAGE_KEY, "off");
let enabled = false;
let running = false;
let usingTrack = false;
let ducked = false;
let track = null;
let fadeFrame = 0;

let ctx = null;
let master = null;
let musicBus = null;
let noiseBuffer = null;
let timer = 0;
let nextNoteTime = 0;
let step = 0;

function midi(note) {
  return 440 * 2 ** ((note - 69) / 12);
}

function makeNoiseBuffer() {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function connectVoice(node) {
  node.connect(musicBus);
  return node;
}

function envGain(time, peak, attack, release) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), time + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + release);
  return connectVoice(gain);
}

function noiseBurst(time, duration, peak, filterType, frequency, q = 1) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(frequency, time);
  filter.Q.value = q;
  const gain = envGain(time, peak, 0.004, duration);
  src.connect(filter);
  filter.connect(gain);
  src.start(time);
  src.stop(time + duration + 0.04);
}

function santur(time, note, duration, peak = 0.09) {
  const freq = midi(note);
  const partials = [1, 2.004, 2.997, 4.02, 5.05];
  const amps = [1, 0.42, 0.2, 0.1, 0.05];
  const decays = [duration, duration * 0.72, duration * 0.5, duration * 0.34, duration * 0.22];
  partials.forEach((ratio, index) => {
    const osc = ctx.createOscillator();
    osc.type = index === 0 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(freq * ratio, time);
    const gain = envGain(time, peak * amps[index], 0.006, decays[index]);
    osc.connect(gain);
    osc.start(time);
    osc.stop(time + decays[index] + 0.05);
  });
}

function ney(time, note, duration, peak = 0.048) {
  const freq = midi(note);
  const osc = ctx.createOscillator();
  const air = ctx.createOscillator();
  osc.type = "sine";
  air.type = "triangle";
  osc.frequency.setValueAtTime(freq, time);
  air.frequency.setValueAtTime(freq * 2.002, time);
  const vibrato = ctx.createOscillator();
  const vibratoGain = ctx.createGain();
  vibrato.frequency.value = 5.4;
  vibratoGain.gain.setValueAtTime(0, time);
  vibratoGain.gain.linearRampToValueAtTime(freq * 0.012, time + 0.18);
  vibrato.connect(vibratoGain);
  vibratoGain.connect(osc.frequency);
  const gain = envGain(time, peak, 0.08, duration);
  const airGain = ctx.createGain();
  airGain.gain.value = 0.12;
  osc.connect(gain);
  air.connect(airGain);
  airGain.connect(gain);
  osc.start(time);
  air.start(time);
  vibrato.start(time);
  osc.stop(time + duration + 0.12);
  air.stop(time + duration + 0.12);
  vibrato.stop(time + duration + 0.12);
  noiseBurst(time, Math.min(duration, 0.22), peak * 0.18, "bandpass", freq * 2.4, 2.4);
}

function bass(time, note) {
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  osc.type = "triangle";
  sub.type = "sine";
  osc.frequency.setValueAtTime(midi(note), time);
  sub.frequency.setValueAtTime(midi(note) / 2, time);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(420, time);
  filter.frequency.exponentialRampToValueAtTime(180, time + 0.28);
  const gain = envGain(time, 0.09, 0.012, 0.32);
  const subGain = ctx.createGain();
  subGain.gain.value = 0.55;
  osc.connect(filter);
  sub.connect(subGain);
  subGain.connect(filter);
  filter.connect(gain);
  osc.start(time);
  sub.start(time);
  osc.stop(time + 0.38);
  sub.stop(time + 0.38);
}

function pad(time, note) {
  const osc = ctx.createOscillator();
  const fifth = ctx.createOscillator();
  osc.type = "sine";
  fifth.type = "sine";
  osc.frequency.setValueAtTime(midi(note), time);
  fifth.frequency.setValueAtTime(midi(note + 7), time);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 680;
  const gain = envGain(time, 0.018, 0.18, EIGHTH * 10);
  osc.connect(filter);
  fifth.connect(filter);
  filter.connect(gain);
  osc.start(time);
  fifth.start(time);
  osc.stop(time + EIGHTH * 11);
  fifth.stop(time + EIGHTH * 11);
}

function tombakDum(time, peak = 0.1) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(168, time);
  osc.frequency.exponentialRampToValueAtTime(58, time + 0.16);
  const gain = envGain(time, peak, 0.004, 0.18);
  osc.connect(gain);
  osc.start(time);
  osc.stop(time + 0.22);
  noiseBurst(time, 0.05, peak * 0.22, "lowpass", 280, 0.8);
}

function tombakTek(time, peak = 0.034) {
  noiseBurst(time, 0.045, peak, "highpass", 1800, 0.7);
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(980, time);
  osc.frequency.exponentialRampToValueAtTime(420, time + 0.04);
  const gain = envGain(time, peak * 0.45, 0.002, 0.04);
  osc.connect(gain);
  osc.start(time);
  osc.stop(time + 0.05);
}

function tombakBak(time) {
  noiseBurst(time, 0.07, 0.038, "bandpass", 920, 1.4);
  tombakDum(time, 0.055);
}

function daf(time, peak = 0.03) {
  noiseBurst(time, 0.09, peak, "highpass", 2400, 0.6);
  [4200, 5100, 6300].forEach((freq, index) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq + (step % 5) * 18, time);
    const gain = envGain(time + index * 0.004, peak * 0.22, 0.002, 0.07);
    osc.connect(gain);
    osc.start(time);
    osc.stop(time + 0.09);
  });
}

function clap(time) {
  noiseBurst(time, 0.06, 0.04, "bandpass", 1400, 1.1);
  noiseBurst(time + 0.012, 0.05, 0.028, "bandpass", 1800, 1.2);
}

function sparkle(time) {
  santur(time, C6, 0.16, 0.028);
  santur(time + 0.05, A5, 0.14, 0.022);
}

function scheduleDrums(time, localStep, bar) {
  const beat = localStep % STEPS_PER_BAR;
  const fill = bar % 8 === 7;

  if (beat === 0) tombakDum(time, 0.08);
  if (beat === 3) tombakTek(time, 0.032);
  if (beat === 4) tombakDum(time, 0.055);
  if (beat === 6) tombakTek(time, 0.034);
  if (beat === 8) tombakBak(time);
  if (beat === 9) tombakTek(time, 0.032);
  if (beat === 10) daf(time, 0.028);
  if (beat === 2 || beat === 7) daf(time, 0.018);

  if (bar % 2 === 1 && beat === 6) clap(time);

  if (fill && beat >= 8) tombakTek(time, 0.03 + (beat - 8) * 0.004);
  if (fill && beat === 11) sparkle(time);
}

function scheduleStep(time) {
  const loopStep = step % LOOP_STEPS;
  const bar = Math.floor(loopStep / STEPS_PER_BAR);
  const localStep = loopStep % STEPS_PER_BAR;
  const melody = SANTUR[loopStep];
  const flute = NEY[loopStep];
  const bassNote = BASS[loopStep];

  if (melody) {
    const accent = localStep === 0 || localStep === 6 ? 0.11 : 0.088;
    santur(time, melody, EIGHTH * (localStep % 3 === 0 ? 1.7 : 1.15), accent);
    if (localStep === 0 && bar % 4 === 0) {
      santur(time + 0.03, melody - 12, EIGHTH * 1.4, 0.038);
    }
  }

  if (flute) ney(time, flute, EIGHTH * 5.2, bar >= 8 ? 0.054 : 0.044);
  if (bassNote) bass(time, bassNote);
  if (localStep === 0) pad(time, PAD[bar]);

  scheduleDrums(time, localStep, bar);
}

function tick() {
  if (!running || usingTrack || !ctx) return;
  while (nextNoteTime < ctx.currentTime + LOOKAHEAD) {
    scheduleStep(nextNoteTime);
    nextNoteTime += EIGHTH / 2;
    step += 1;
  }
  timer = window.setTimeout(tick, 25);
}

function setPlaybackFlag(state) {
  document.documentElement.dataset.music = state;
  document.documentElement.dataset.musicSource = usingTrack ? "track" : "synth";
}

function setButtonState() {
  const button = document.getElementById("music-toggle");
  if (!button) return;
  button.classList.toggle("muted", !enabled);
  button.setAttribute("aria-pressed", enabled ? "true" : "false");
  button.setAttribute("aria-label", enabled ? "خاموش کردن موسیقی" : "روشن کردن موسیقی");
  button.textContent = enabled ? "موسیقی روشن" : "موسیقی خاموش";
}

function ensureTrack() {
  if (track) return track;
  track = new Audio(TRACK_URL);
  track.loop = true;
  track.preload = "auto";
  track.volume = 0;
  track.setAttribute("playsinline", "");
  return track;
}

async function ensureContext() {
  if (!ctx) {
    ctx = new AudioContext();
    noiseBuffer = makeNoiseBuffer();
    master = ctx.createGain();
    master.gain.value = 0.0001;
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.72;
    const warmth = ctx.createBiquadFilter();
    warmth.type = "lowpass";
    warmth.frequency.value = 7200;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 10;
    compressor.ratio.value = 4.5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;
    musicBus.connect(warmth);
    warmth.connect(compressor);
    compressor.connect(master);
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") await ctx.resume();
}

function fadeMaster(target, seconds) {
  if (!master || !ctx) return;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
  master.gain.exponentialRampToValueAtTime(Math.max(target, 0.0001), now + seconds);
}

function fadeTrack(target, seconds) {
  if (!track) return;
  window.cancelAnimationFrame(fadeFrame);
  const start = track.volume;
  const started = performance.now();
  const duration = Math.max(seconds, 0.01) * 1000;
  const tickFade = (now) => {
    const t = Math.max(0, Math.min(1, (now - started) / duration));
    track.volume = Math.max(0, Math.min(1, start + (target - start) * t));
    if (t < 1) fadeFrame = window.requestAnimationFrame(tickFade);
  };
  fadeFrame = window.requestAnimationFrame(tickFade);
}

async function startTrack() {
  const player = ensureTrack();
  player.volume = 0;
  await player.play();
  if (!enabled || !running) {
    player.pause();
    player.volume = 0;
    return;
  }
  usingTrack = true;
  fadeTrack(ducked ? TRACK_DUCK : TRACK_VOLUME, 0.45);
}

async function startSynth() {
  await ensureContext();
  usingTrack = false;
  running = true;
  step = 0;
  nextNoteTime = ctx.currentTime + 0.06;
  fadeMaster(ducked ? SYNTH_DUCK : SYNTH_VOLUME, 0.45);
  tick();
}

async function startMusic() {
  if (!enabled || running) return;
  running = true;
  try {
    await startTrack();
    if (enabled && running) setPlaybackFlag("playing");
  } catch {
    try {
      await startSynth();
      if (enabled && running) setPlaybackFlag("playing");
    } catch {
      running = false;
      setPlaybackFlag("ready");
    }
  }
}

function stopMusic() {
  running = false;
  window.clearTimeout(timer);
  window.cancelAnimationFrame(fadeFrame);
  if (track) {
    track.pause();
    track.volume = 0;
  }
  fadeMaster(0.0001, 0.08);
  usingTrack = false;
  setPlaybackFlag(enabled ? "ready" : "muted");
}

async function toggleMusic() {
  enabled = !enabled;
  localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  setButtonState();
  if (enabled) await startMusic();
  else stopMusic();
}

export function duckMusic(active) {
  ducked = Boolean(active);
  if (!running || !enabled) return;
  if (usingTrack) fadeTrack(ducked ? TRACK_DUCK : TRACK_VOLUME, 0.18);
  else fadeMaster(ducked ? SYNTH_DUCK : SYNTH_VOLUME, 0.18);
}

export function isMusicEnabled() {
  return enabled;
}

function mountToggle() {
  if (document.getElementById("music-toggle")) return;
  const button = document.createElement("button");
  button.id = "music-toggle";
  button.className = "music-toggle";
  button.type = "button";
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleMusic();
  });
  const header = document.querySelector(".brand");
  (header || document.body).appendChild(button);
  setButtonState();
  setPlaybackFlag(enabled ? "ready" : "muted");
}

function unlockOnGesture() {
  const unlock = () => {
    if (enabled) startMusic();
  };
  window.addEventListener("pointerdown", unlock, { once: true });
  window.addEventListener("click", unlock, { once: true });
  window.addEventListener("keydown", unlock, { once: true });
}

mountToggle();
stopMusic();
unlockOnGesture();

window.dorehamiMusic = { duckMusic, isMusicEnabled };
