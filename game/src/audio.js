// Every sound is synthesized after the first click or key press. No files, no network,
// no samples: short oscillator envelopes and a little filtered noise.
export function createSfx(initialMuted = false) {
  let context = null;
  let master = null;
  let muted = Boolean(initialMuted);

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume().catch(() => {});
      return context;
    }
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    context = new Audio();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.24;
    master.connect(context.destination);
    return context;
  }

  function tone(frequency, duration, options = {}) {
    if (muted) return;
    const audio = ensure();
    if (!audio) return;
    const start = audio.currentTime + (options.delay ?? 0);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = options.type ?? 'sine';
    osc.frequency.setValueAtTime(frequency, start);
    if (options.to && options.to !== frequency) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.to), start + duration);
    }
    const volume = options.gain ?? 0.16;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.018, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function noise(duration, gainValue = 0.08, cutoff = 900, delay = 0) {
    if (muted) return;
    const audio = ensure();
    if (!audio) return;
    const frames = Math.max(1, Math.floor(audio.sampleRate * duration));
    const buffer = audio.createBuffer(1, frames, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    const start = audio.currentTime + delay;
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(gainValue, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(start);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMuted() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.24;
      return muted;
    },
    get muted() {
      return muted;
    },
    mine() {
      tone(92, 0.075, { type: 'square', gain: 0.11, to: 62 });
      noise(0.045, 0.05, 780);
    },
    place() {
      tone(210, 0.055, { type: 'triangle', gain: 0.1, to: 260 });
      noise(0.028, 0.03, 1500);
    },
    flip(direction) {
      if (direction < 0) {
        tone(150, 0.38, { type: 'sawtooth', gain: 0.1, to: 620 });
        noise(0.3, 0.055, 1800);
      } else {
        tone(500, 0.32, { type: 'sawtooth', gain: 0.09, to: 120 });
        noise(0.24, 0.05, 900);
      }
    },
    gem() {
      tone(740, 0.16, { type: 'sine', gain: 0.13 });
      tone(1110, 0.24, { type: 'sine', gain: 0.1, delay: 0.07 });
      tone(1480, 0.3, { type: 'triangle', gain: 0.05, delay: 0.15 });
    },
    shrine() {
      tone(520, 0.28, { type: 'sine', gain: 0.07 });
      tone(780, 0.34, { type: 'sine', gain: 0.055, delay: 0.05 });
    },
    hurt() {
      tone(150, 0.3, { type: 'sawtooth', gain: 0.12, to: 48 });
      noise(0.2, 0.08, 480);
    },
    win() {
      const notes = [523, 659, 784, 1046, 1318];
      notes.forEach((note, i) => tone(note, 0.4, { type: 'triangle', gain: 0.11, delay: i * 0.11 }));
      tone(261, 0.8, { type: 'sine', gain: 0.06, delay: 0.2 });
    },
  };
}
