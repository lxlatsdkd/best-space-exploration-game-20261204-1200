// Sound, synthesized live with WebAudio: no audio files, no network. The context is built
// lazily on the first user gesture (browsers keep it suspended until then) and every call is
// guarded, so a silent or headless browser never breaks the game.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  /** One short tone: frequency in Hz, length in seconds, oscillator type, quiet gain. */
  function tone(freq, length, type, gain) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + length);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + length);
    } catch {
      // Sound is garnish: never let it take the game down.
    }
  }

  return {
    /** Flip the mute switch; returns the new state. */
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Two rising notes: a world is surveyed. */
    survey() {
      tone(523.25, 0.14, 'sine', 0.12);
      window.setTimeout(() => tone(783.99, 0.22, 'sine', 0.12), 90);
    },
    /** A dull knock: an asteroid hit. */
    hit() {
      tone(110, 0.18, 'sawtooth', 0.1);
    },
    /** A soft warning chirp: fuel running low. */
    warn() {
      tone(880, 0.1, 'square', 0.05);
    },
    /** A small arpeggio: the mission is complete. */
    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        window.setTimeout(() => tone(freq, 0.3, 'sine', 0.12), index * 130);
      });
    },
  };
}
