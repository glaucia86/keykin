// Live foley only. The film's soundtrack and export settings are independent.
const tactileSynth = (() => {
  type Layer = 'key' | 'dome' | 'voice' | 'rush' | 'music' | 'control' | 'ambient' | 'reply' | 'scan';
  let context: AudioContext | undefined;
  let enabled = false;
  let primeTimeout: number | undefined;
  let noise: AudioBuffer | undefined;
  let musicSource: AudioBufferSourceNode | undefined;
  let pulseClock: (() => number) | undefined;
  // Follow the graph, including a missed display frame. A mute or closed
  // context hands the same timeline back to the monotonic clock.
  function clock(ctx: AudioContext, start: number, bus: GainNode, layer: Layer, offset = 0) {
    let last = performance.now(),
      age = offset;
    return () => {
      const wall = performance.now();
      if (ctx.state === 'running' && layers.get(layer) === bus)
        age = offset + Math.max(0, ctx.currentTime - start);
      else age += Math.max(0, wall - last) / 1000;
      last = wall;
      return age;
    };
  }
  const layers = new Map<Layer, GainNode>();

  function cue(layer: Layer, pan = 0, inside = false) {
    const group = layer === 'voice' ? 'voice' : layer === 'music' || layer === 'ambient' ? 'music' : 'fx';
    if (typeof mix !== 'undefined' && !mix[group]) return;
    if (!enabled || context?.state !== 'running' || document.hidden) return;
    const ctx = context;
    const now = ctx.currentTime;
    // Repeated presses replace the previous tail without cutting the other layers.
    layers.get(layer)?.gain.setTargetAtTime(0, now, 0.002);
    const bus = ctx.createGain();
    const hour = new Date().getHours();
    bus.gain.value = (hour < 5 ? 0.48 : hour >= 22 ? 0.75 : 1) * (inside && airLocked ? 0.53 : 1);
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = Math.max(-1, Math.min(1, pan));
    stereo.connect(ctx.destination);
    if (inside && airLocked) {
      const filter = ctx.createBiquadFilter();
      filter.frequency.value = 625;
      bus.connect(filter).connect(stereo);
    } else bus.connect(stereo);
    layers.set(layer, bus);
    let active = 0;
    function disconnectAfter(source: AudioScheduledSourceNode, ...nodes: AudioNode[]) {
      active++;
      source.onended = () => {
        if (musicSource === source) musicSource = undefined;
        source.disconnect();
        for (const node of nodes) node.disconnect();
        if (--active) return;
        bus.disconnect();
        stereo.disconnect();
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
    function song(samples: Float32Array, offset = 0) {
      const track = ctx.createBufferSource();
      track.buffer = ctx.createBuffer(1, samples.length, 48000);
      track.buffer.getChannelData(0).set(samples);
      track.connect(bus);
      disconnectAfter(track);
      musicSource?.stop();
      musicSource = track;
      const start = ctx.currentTime;
      track.start(start, offset);
      return clock(ctx, start, bus, layer, offset);
    }
    function glide(end: number) {
      stereo.pan.linearRampToValueAtTime(end, now + 0.76);
    }
    return { tone, air, song, glide, clock: () => clock(ctx, now, bus, layer) };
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
  function chirp(k: Kin, kind = 'hello') {
    const voice = cue('voice', 0, true);
    if (!voice) return;
    const id = personality(k);
    const tone = [630, 520, 395, 470, 158, 325][id] * (kind === 'pet' ? 0.76 : kind === 'dizzy' ? 0.82 : 1);
    const steps = [
      [1, 1.51, 1.98],
      [1.33, 1],
      [1, 1.25, 1.5, 1.875],
      [1.4, 1, 1.5, 1, 1.75],
      [1.12, 0.94, 0.73],
      [0.65, 2, 1.35, 0.76],
    ][id];
    const gap = [0.065, 0.135, 0.12, 0.042, 0.119, 0.088][id];
    const shape: OscillatorType =
      id === 4 ? 'sawtooth' : id === 3 ? 'square' : id === 1 || id === 2 ? 'sine' : 'triangle';
    const scale = kind === 'pet' ? 0.45 : id === 3 || id === 4 ? 0.38 : 1;
    for (let repeat = 0; repeat < (kind === 'tickle' ? 3 : 1); repeat++)
      steps.forEach((r, i) =>
        voice.tone(
          tone * r,
          gap * 2.25,
          0.093 * scale,
          (i + repeat * steps.length) * gap,
          tone * r * (id === 5 ? (i % 2 ? 0.55 : 2.2) : 1.14),
          shape,
        ),
      );
  }
  function silence(...channels: Layer[]) {
    for (const key of channels) {
      if (key === 'music') {
        musicSource?.stop();
        musicSource = undefined;
      }
      if (key === 'scan') pulseClock = undefined;
      layers.get(key)?.disconnect();
      layers.delete(key);
    }
  }
  function event(action: string, pan: number, ed?: Edition) {
    if (!enabled) return;
    if (['birth', 'tickle', 'pet', 'hello', 'dizzy', 'reunion'].includes(action)) {
      chirp(ed?.kin ?? kin(), action);
      return;
    }
    if (action === 'inside' || action === 'outside') {
      const inner = action === 'inside',
        glass = cue(inner ? 'reply' : 'dome', pan, inner);
      const base = inner ? 652 : 1175;
      glass?.tone(base, 0.21, 0.19, 0, base * 0.978);
      glass?.tone(2.62 * base, 0.33, 0.07);
      return;
    }
    if (action === 'spin') {
      const wind = cue('control', -0.92, true);
      wind?.air(540, 4050, 0.42, 0.33, 0.13);
      wind?.glide(0.92);
      wind?.tone(190, 0.68, 0.058, 0.15, 66);
      return;
    }
    if (action === 'ambient') {
      if (layers.has('music') || document.querySelector('dialog[open]')) return;
      const loop = cue('ambient', 0, true);
      if (!loop) return;
      const hour = new Date().getHours(),
        mode = hour < 5 ? 3 : hour < 12 ? 0 : hour < 18 ? 1 : 2;
      const chord = [
        [220, 277, 330, 415],
        [261, 330, 392, 493],
        [164, 247, 294, 370],
        [146, 220, 293, 329],
      ][mode];
      chord.forEach((hz, i) =>
        loop.tone(
          hz,
          [2.5, 1.2, 3, 5][mode],
          0.024,
          i * [0.44, 0.32, 0.7, 0.91][mode],
          hz * 1.004,
          mode === 1 || mode === 2 ? 'triangle' : 'sine',
        ),
      );
      if (mode === 0) loop.air(1140, 290, 0.38, 0.028, 0.01);
      return;
    }
    const scan = action.startsWith('scan-');
    const sweep = action === 'scan-on' || action === 'scan-off';
    if (scan) silence('scan');
    const fx = cue(scan && !sweep ? 'scan' : 'control', pan, !scan && action !== 'lock');
    if (!fx) return;
    if (action === 'scan-on' || action === 'scan-off') {
      const up = action === 'scan-on';
      fx.tone(up ? 182 : 1540, 0.55, 0.096, 0, up ? 1820 : 77, 'triangle');
      fx.air(up ? 345 : 3750, up ? 3750 : 345, 0.4, 0.097, 0.054);
      return;
    }
    if (action === 'scan-chest') {
      pulseClock = fx.clock();
      const beat = 60 / currentEdition().bpm;
      for (let i = 0; i < 3; i++) {
        fx.tone(108, 0.168, 0.23, i * beat, 49);
        fx.tone(81, 0.14, 0.19, i * beat + 0.148, 37);
      }
      return;
    }
    if (action === 'scan-belly') chirp(kin(), 'tickle');
    const notes: Record<string, number[]> = {
      'scan-head': [430, 860, 430, 1280],
      'scan-eyes': [880, 990, 1480],
      'scan-belly': [344, 455, 512],
      'scan-arms': [85, 240, 390, 260],
      'scan-legs': [510, 150, 820],
      'scan-usb': [730, 1460, 1840, 730],
      hold: [155, 166, 178, 210, 240, 202, 172],
      lock: [370, 135],
      escape: [313, 198, 111],
      seal: [660, 1420, 880],
      machine: [160, 430, 170, 818, 366, 1440, 440, 1650],
      explode: [170, 320, 860, 1325],
      assemble: [1240, 770, 384, 134],
      light: [190, 610],
      cancel: [294, 220],
      error: [190, 140, 140],
      confirm: [392, 588],
      export: [440, 554, 659, 880],
      record: [790, 790],
      select: [494],
      boop: [247, 988, 392],
      land: [188, 98],
    };
    if (action === 'seal' || action === 'escape' || action === 'lock') fx.air(2100, 560, 0.22, 0.18, 0.014);
    notes[action]?.forEach((hz, i) =>
      fx.tone(
        hz,
        action === 'hold' ? 0.31 : 0.137,
        0.085,
        action === 'machine'
          ? 0.19 * i - 0.011 * i * i
          : i * (scan ? 0.055 : action === 'hold' ? 0.138 : 0.085),
        hz * (action === 'boop' ? 1.62 : action === 'scan-legs' ? 0.6 : 0.95),
        action === 'hold' ? 'sawtooth' : 'triangle',
      ),
    );
  }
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
    silence('music', 'scan');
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
    silence,
    event,
    chirp,
    action(k: Kin, mode: number) {
      silence('music', 'ambient');
      if (!enabled) return;
      const time = mode === 3 ? cue('music', 0, true)?.song(signaturePCM(currentEdition(), 3.12)) : undefined;
      if (mode !== 3) event(mode === 2 ? 'spin' : 'boop', 0);
      chirp(k);
      return time;
    },
    heartbeat() {
      return pulseClock?.();
    },
    birthTrack(ed: Edition, offset: number) {
      silence('music');
      return cue('music', 0, true)?.song(signaturePCM(ed, 2), offset);
    },
    tap() {
      const glass = cue('reply', 0, true);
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
