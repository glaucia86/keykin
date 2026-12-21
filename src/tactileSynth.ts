// Live foley only. The film's soundtrack and export settings are independent.
const tactileSynth = (() => {
  type Layer = 'key' | 'dome' | 'voice' | 'rush';
  let context: AudioContext | undefined;
  let enabled = false;
  let primeTimeout: number | undefined;
  let noise: AudioBuffer | undefined;
  const layers = new Map<Layer, GainNode>();

  function cue(layer: Layer) {
    if (!enabled || context?.state !== 'running' || document.hidden) return;
    const ctx = context;
    const now = ctx.currentTime;
    // Repeated presses replace the previous tail without cutting the other layers.
    layers.get(layer)?.gain.setTargetAtTime(0, now, 0.002);
    const bus = ctx.createGain();
    bus.connect(ctx.destination);
    layers.set(layer, bus);
    let active = 0;
    function disconnectAfter(source: AudioScheduledSourceNode, ...nodes: AudioNode[]) {
      active++;
      source.onended = () => {
        source.disconnect();
        for (const node of nodes) node.disconnect();
        if (--active) return;
        bus.disconnect();
        if (layers.get(layer) === bus) layers.delete(layer);
      };
    }

    function envelope(start: number, length: number, level: number, attack: number) {
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(level, start + attack);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
      amp.connect(bus);
      return amp;
    }
    function tone(
      hz: number,
      length: number,
      level: number,
      delay = 0,
      end = hz,
      shape: OscillatorType = 'sine',
    ) {
      const at = now + delay;
      const oscillator = ctx.createOscillator();
      oscillator.type = shape;
      oscillator.frequency.setValueAtTime(hz, at);
      oscillator.frequency.exponentialRampToValueAtTime(end, at + length * 0.58);
      const amp = envelope(at, length, level, 0.002);
      oscillator.connect(amp);
      disconnectAfter(oscillator, amp);
      oscillator.start(at);
      oscillator.stop(at + length);
    }
    function air(hz: number, end: number, length: number, level: number, attack: number) {
      if (!noise) {
        noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.42), ctx.sampleRate);
        const samples = noise.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      const puff = ctx.createBufferSource();
      puff.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(hz, now);
      filter.frequency.exponentialRampToValueAtTime(end, now + length * 0.67);
      const amp = envelope(now, length, level, attack);
      puff.connect(filter).connect(amp);
      disconnectAfter(puff, filter, amp);
      puff.start(now);
      puff.stop(now + length);
    }
    return { tone, air };
  }

  function thock(slot = 0) {
    const key = cue('key');
    if (!key) return;
    const size = 2 ** (slot / 36);
    // Stem impact, damped housing modes and the lighter spring return.
    key.air(2100, 800, 0.026, 0.26, 0.0007);
    key.tone(295 * size, 0.152, 0.13, 0.004, 252 * size);
    key.tone(518 * size, 0.111, 0.095, 0.004);
    key.tone(776 * size, 0.069, 0.07, 0.005);
    key.tone(1186 * size, 0.057, 0.034, 0.064);
  }
  const pitch = (kin: Kin) => 294 * 2 ** ((kin.nameId % 8) / 12);
  // Start the context and ask Safari to resume in the initiating gesture.
  // A canceled tap can prime the context, but only a completed click unmutes it.
  function unlock() {
    if (document.hidden || navigator.userActivation?.isActive === false) return;
    try {
      context ??= new (window.AudioContext || window.webkitAudioContext)();
      if (context.state !== 'running') return context.resume();
    } catch {
      // The browser may have disabled Web Audio.
    }
  }
  function release() {
    clearTimeout(primeTimeout);
    for (const bus of layers.values()) bus.disconnect();
    layers.clear();
    void context?.close().catch(() => {});
    context = noise = undefined;
  }
  return {
    release,
    prime(unmuting: boolean) {
      if (!enabled && !unmuting) return;
      void unlock()?.catch(() => {});
      clearTimeout(primeTimeout);
      if (!enabled)
        primeTimeout = window.setTimeout(() => {
          if (!enabled) release();
        }, 1500);
    },
    setEnabled(value: boolean) {
      clearTimeout(primeTimeout);
      enabled = value;
      if (!enabled) return release();
      const ready = unlock();
      const ctx = context;
      if (!ready) thock();
      else
        void ready
          .then(() => {
            if (context === ctx) thock();
          })
          .catch(() => {});
    },
    thock,
    hiss(down: boolean) {
      cue('dome')?.air(down ? 3000 : 970, down ? 710 : 3600, 0.42, 0.14, 0.056);
    },
    action(kin: Kin, mode: number) {
      const voice = cue('voice');
      if (!voice) return;
      const hz = pitch(kin);
      if (mode === 1) {
        voice.tone(hz, 0.16, 0.094, 0, hz * 2, 'triangle');
        voice.tone(hz * 2, 0.19, 0.072, 0.085, hz * 1.5);
      } else if (mode === 2) {
        [1, 1.25, 1.5, 2, 1.5].forEach((ratio, i) =>
          voice.tone(hz * ratio, 0.15, 0.063, (0.058 * i) / kin.tempo, hz * ratio * 1.1, 'triangle'),
        );
      } else {
        voice.tone(hz * 1.5, 0.16, 0.075, 0, hz * 0.5, 'triangle');
      }
    },
    dance(kin: Kin, beat: number) {
      const hz = pitch(kin) * [1, 1.5, 1.25, 2][beat % 4];
      cue('voice')?.tone(hz, 0.16, 0.065, 0, hz * 1.07, 'triangle');
    },
    tap() {
      const glass = cue('voice');
      glass?.tone(825, 0.11, 0.053);
      glass?.tone(2130, 0.24, 0.027);
    },
    rush(kind: 'beat' | 'hit' | 'gold', index: number) {
      const game = cue('rush');
      if (!game) return;
      if (kind === 'beat') game.tone(index % 4 ? 370 : 494, 0.078, 0.063, 0, 185);
      else if (kind === 'hit') game.tone(392, 0.16, 0.09, 0, 587 + index * 32, 'triangle');
      else [392, 494, 587, 784].forEach((hz, i) => game.tone(hz, 0.29, 0.085, i * 0.081, hz, 'triangle'));
    },
  };
})();
