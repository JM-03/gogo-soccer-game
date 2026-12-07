// audio.js — every sound is synthesised with WebAudio: referee whistle,
// kick thump, pass tap, post clang, crowd cheer and UI clicks. The context
// is created lazily on the first user gesture (browser autoplay policy).

export function createAudio() {
  let context = null;
  let masterGain = null;
  let muted = false;
  let crowdGain = null;

  function ensureContext() {
    if (context) {
      if (context.state === "suspended") context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    masterGain = context.createGain();
    masterGain.gain.value = muted ? 0 : 0.9;
    masterGain.connect(context.destination);
    startCrowdBed();
    return true;
  }

  // A constant low crowd murmur: looped filtered noise, very quiet, whose
  // level swells on goals via crowdSwell().
  function startCrowdBed() {
    const buffer = makeNoiseBuffer(2.5);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 520;
    filter.Q.value = 0.55;
    crowdGain = context.createGain();
    crowdGain.gain.value = 0.028;
    source.connect(filter).connect(crowdGain).connect(masterGain);
    source.start();
  }

  function makeNoiseBuffer(seconds) {
    const sampleRate = context.sampleRate;
    const buffer = context.createBuffer(1, sampleRate * seconds, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      // Pinkish noise: integrate white noise a little for a softer bed.
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 1.9;
    }
    return buffer;
  }

  function tone({ type = "sine", from, to, duration, gain = 0.2, delay = 0 }) {
    if (!ensureContext()) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    if (to) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(gain, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope).connect(masterGain);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  function noiseBurst({ duration, gain = 0.2, filterType = "lowpass", frequency = 900, delay = 0 }) {
    if (!ensureContext()) return;
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = makeNoiseBuffer(Math.max(0.2, duration));
    const filter = context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(gain, start + 0.015);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(envelope).connect(masterGain);
    source.start(start);
    source.stop(start + duration + 0.05);
  }

  return {
    // Call from any key/click handler so the context may start.
    unlock() {
      ensureContext();
    },
    toggleMute() {
      muted = !muted;
      if (masterGain) masterGain.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    isMuted() {
      return muted;
    },
    whistle(long = false) {
      const duration = long ? 0.85 : 0.32;
      // Two detuned square-ish tones with tremolo read as a referee whistle.
      for (const freq of [2350, 2480]) {
        tone({ type: "square", from: freq, to: freq * 0.97, duration, gain: 0.055 });
      }
      noiseBurst({ duration, gain: 0.05, filterType: "bandpass", frequency: 2400 });
    },
    kick(power01 = 0.6) {
      tone({ type: "sine", from: 150, to: 46, duration: 0.16, gain: 0.32 * (0.4 + power01) });
      noiseBurst({ duration: 0.07, gain: 0.12 * power01, frequency: 700 });
    },
    passTap() {
      tone({ type: "sine", from: 210, to: 90, duration: 0.09, gain: 0.16 });
      noiseBurst({ duration: 0.045, gain: 0.06, frequency: 1100 });
    },
    postClang() {
      for (const freq of [1244, 1865, 2637]) {
        tone({ type: "triangle", from: freq, to: freq * 0.995, duration: 0.7, gain: 0.11 });
      }
    },
    bounce() {
      tone({ type: "sine", from: 120, to: 60, duration: 0.09, gain: 0.1 });
    },
    tackle() {
      noiseBurst({ duration: 0.14, gain: 0.16, frequency: 500 });
      tone({ type: "sine", from: 110, to: 50, duration: 0.13, gain: 0.18 });
    },
    uiClick() {
      tone({ type: "triangle", from: 740, to: 980, duration: 0.07, gain: 0.1 });
    },
    crowdSwell(big = true) {
      if (!ensureContext() || !crowdGain) return;
      const now = context.currentTime;
      const peak = big ? 0.30 : 0.14;
      crowdGain.gain.cancelScheduledValues(now);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, now);
      crowdGain.gain.linearRampToValueAtTime(peak, now + 0.28);
      crowdGain.gain.exponentialRampToValueAtTime(0.028, now + (big ? 3.6 : 1.8));
      // A brighter cheer layer on top of the bed.
      noiseBurst({ duration: big ? 2.4 : 1.1, gain: big ? 0.16 : 0.07, filterType: "bandpass", frequency: 950 });
    },
  };
}
