// Procedural Zen Audio Synthesizer using Web Audio API
const ZenAudio = (() => {
  let ctx = null;
  let enabled = true;
  let musicTimer = null;
  let musicPlaying = false;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = val;
    if (!enabled) {
      stopMusic();
    } else {
      startMusic();
    }
  }

  function isEnabled() {
    return enabled;
  }

  // Soft wooden click when rotating or placing bellows
  function playClick(pitch = 320) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.06);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  // Gentle wind whoosh when Puff! is pressed
  function playPuff() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const bufferSize = c.sampleRate * 0.45;
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = c.createBufferSource();
    noise.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(780, now + 0.2);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.45);
    filter.Q.value = 1.8;

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    noise.start(now);
  }

  // Pentatonic wind chime note
  function playChime(index = 0) {
    const c = ensureCtx();
    if (!c) return;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const freq = notes[index % notes.length];
    const now = c.currentTime;

    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.76);
  }

  // Soft stone thud when seed bounces
  function playBounce() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.09);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  // Serene victory arpeggio
  function playWin() {
    const c = ensureCtx();
    if (!c) return;
    [0, 1, 2, 4, 5].forEach((n, idx) => {
      setTimeout(() => playChime(n), idx * 110);
    });
  }

  // Relaxing procedural zen background music (soft pentatonic notes)
  function startMusic() {
    if (!enabled || musicPlaying) return;
    const c = ensureCtx();
    if (!c) return;
    musicPlaying = true;
    const scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];

    function scheduleNote() {
      if (!enabled || !musicPlaying) return;
      const now = c.currentTime;
      const freq = scale[Math.floor(Math.random() * scale.length)];
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.8);
      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + 2.9);
      musicTimer = setTimeout(scheduleNote, 1800 + Math.random() * 1400);
    }
    scheduleNote();
  }

  function stopMusic() {
    musicPlaying = false;
    if (musicTimer) {
      clearTimeout(musicTimer);
      musicTimer = null;
    }
  }

  // Soft air compression sound when squeezing an air bladder
  function playCompress() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  return {
    setEnabled,
    isEnabled,
    startMusic,
    stopMusic,
    playClick,
    playCompress,
    playPuff,
    playChime,
    playBounce,
    playWin
  };
})();
