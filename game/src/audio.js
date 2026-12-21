// Every sound the game makes, synthesised with WebAudio: an engine hum that
// rises with the throttle, wind that grows with speed, a chime for a ring, a
// little fanfare for a landing and a thud for a crash. No audio file is loaded;
// the game stays silent until the player first presses a key or clicks, as
// browsers require.
export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let wind = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (context !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      return false;
    }
    // The engine: two detuned sawtooth oscillators through a low-pass filter.
    engine = context.createOscillator();
    const engine2 = context.createOscillator();
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engine.type = 'sawtooth';
    engine.frequency.value = 62;
    engine2.type = 'sawtooth';
    engine2.frequency.value = 93;
    const engine2Gain = context.createGain();
    engine2Gain.gain.value = 0.4;
    engine.connect(filter);
    engine2.connect(engine2Gain);
    engine2Gain.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(context.destination);
    engine.start();
    engine2.start();
    // The wind: looped filtered noise, louder the faster the plane flies.
    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    wind = context.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    const windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 480;
    windGain = context.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(context.destination);
    wind.start();
    return true;
  }

  function tone(frequency, seconds, type, volume, when = 0) {
    if (context === null || muted) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, context.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + seconds);
  }

  return {
    // Called on the first gesture; starts the context and the engine loop.
    unlock() {
      if (!ensure()) return;
      if (context.state === 'suspended') void context.resume();
    },
    // Called every frame while flying: the hum and the wind follow the plane.
    update(throttle, speed) {
      if (context === null || muted) return;
      engine.frequency.value = 52 + throttle * 78;
      engineGain.gain.value = 0.05 + throttle * 0.05;
      windGain.gain.value = Math.min(0.12, speed * 0.0011);
    },
    ring() {
      tone(880, 0.16, 'sine', 0.22);
      tone(1318, 0.24, 'sine', 0.18, 0.09);
    },
    mission() {
      tone(523, 0.14, 'triangle', 0.2);
      tone(659, 0.14, 'triangle', 0.2, 0.12);
      tone(784, 0.26, 'triangle', 0.22, 0.24);
    },
    landed() {
      tone(523, 0.18, 'triangle', 0.22);
      tone(659, 0.18, 'triangle', 0.22, 0.15);
      tone(784, 0.18, 'triangle', 0.22, 0.3);
      tone(1046, 0.4, 'triangle', 0.22, 0.45);
    },
    crash() {
      tone(90, 0.5, 'sine', 0.4);
      tone(55, 0.7, 'triangle', 0.3, 0.05);
    },
    toggleMute() {
      muted = !muted;
      if (engineGain !== null) engineGain.gain.value = 0;
      if (windGain !== null) windGain.gain.value = 0;
      return muted;
    },
  };
}
