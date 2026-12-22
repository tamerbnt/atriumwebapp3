/**
 * Procedural Web Audio Engine for the Atrium Intro — "The Atrium Knock & Bloom"
 * Minimalist, Netflix-inspired 2-part sonic mnemonic:
 *   1. "ta-DUM": Two tactile warm wood/travertine knocks with deep physical weight (0.14s & 0.24s)
 *   2. "MMMM":  One single wide, reversed-swell warm chord blooming through courtyard reverb (0.26s -> 2.75s)
 */

export interface AtriumIntroAudioEngine {
  /** Try unlocking/resuming AudioContext and schedule remaining score from live playhead */
  syncPlayhead: () => void;
  /** Smoothly mute or unmute without clicks */
  setMuted: (muted: boolean) => void;
  /** Returns whether AudioContext is currently running */
  isRunning: () => boolean;
  /** Cleanly fade out and close AudioContext */
  dispose: () => void;
}

const FADE_EPS = 0.0001;

function createCourtyardImpulseResponse(ac: AudioContext, durationSec = 1.65): AudioBuffer {
  const sampleRate = ac.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ac.createBuffer(2, length, sampleRate);

  const earlyTaps: ReadonlyArray<readonly [number, number, number]> = [
    [0.012, 0.44, -0.32],
    [0.021, 0.35, 0.38],
    [0.034, 0.26, -0.2],
    [0.052, 0.18, 0.26],
  ];

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let seed = ch === 0 ? 24681 : 97531;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };

    // Warm stone/plaster low-pass damping (~2.8kHz)
    let lp = 0;
    const lpCoeff = 0.24;

    for (let i = 0; i < length; i++) {
      const progress = i / length;
      const decay = Math.pow(1 - progress, 2.75) * (1 - Math.exp(-i / (sampleRate * 0.012)));
      lp = lp + lpCoeff * (nextRand() - lp);
      data[i] = lp * decay * 0.46;
    }

    for (const [sec, amp, pan] of earlyTaps) {
      const idx = Math.floor(sec * sampleRate);
      if (idx < length) {
        const chWeight = ch === 0 ? 0.5 * (1 - pan) : 0.5 * (1 + pan);
        data[idx] += amp * chWeight;
      }
    }
  }

  return buffer;
}

function createNoiseBuffer(ac: AudioContext, durationSec = 2.0, pink = true): AudioBuffer {
  const sampleRate = ac.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ac.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let seed = 8675309;

  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = (seed / 4294967296) * 2 - 1;
    if (!pink) {
      data[i] = white;
      continue;
    }
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const val = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    data[i] = Math.max(-1, Math.min(1, val));
  }

  return buffer;
}

export function createAtriumIntroAudioEngine(
  getPlayheadSec: () => number
): AtriumIntroAudioEngine {
  let ac: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let dryBus: GainNode | null = null;
  let wetSend: GainNode | null = null;
  let bloomFilter: BiquadFilterNode | null = null;
  let pinkBuffer: AudioBuffer | null = null;

  let isMuted = false;
  let isDisposed = false;
  let scheduled = false;

  const ensureContext = (): AudioContext | null => {
    if (isDisposed || typeof window === 'undefined') return null;
    if (ac) return ac;

    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return null;

      const ctx = new AudioContextClass();
      ac = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-13, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(3.2, ctx.currentTime);
      compressor.attack.setValueAtTime(0.006, ctx.currentTime);
      compressor.release.setValueAtTime(0.22, ctx.currentTime);

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(isMuted ? FADE_EPS : 0.94, ctx.currentTime);

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      // Dry bus for punchy knocks
      dryBus = ctx.createGain();
      dryBus.gain.setValueAtTime(0.84, ctx.currentTime);
      dryBus.connect(masterGain);

      // Courtyard Reverb bus for spatial tail
      const convolver = ctx.createConvolver();
      convolver.buffer = createCourtyardImpulseResponse(ctx, 1.65);
      const wetReturn = ctx.createGain();
      wetReturn.gain.setValueAtTime(0.46, ctx.currentTime);
      convolver.connect(wetReturn);
      wetReturn.connect(masterGain);

      wetSend = ctx.createGain();
      wetSend.gain.setValueAtTime(1.0, ctx.currentTime);
      wetSend.connect(convolver);

      // Warm bloom low-pass filter (opens on swell, closes gently into obsidian)
      bloomFilter = ctx.createBiquadFilter();
      bloomFilter.type = 'lowpass';
      bloomFilter.frequency.setValueAtTime(3400, ctx.currentTime);
      bloomFilter.Q.setValueAtTime(0.7, ctx.currentTime);
      bloomFilter.connect(dryBus);
      bloomFilter.connect(wetSend);

      pinkBuffer = createNoiseBuffer(ctx, 2.2, true);

      return ctx;
    } catch {
      return null;
    }
  };

  /**
   * Part 1: Tactile Wood/Stone Knock ("ta-" or "-DUM")
   * Combines a warm resonant body sweep + a woody filtered impact transient
   */
  const scheduleTactileKnock = (
    ctx: AudioContext,
    baseCtxTime: number,
    offsetSec: number,
    playheadSec: number,
    opts: {
      startHz: number;
      endHz: number;
      bodyDur: number;
      bodyPeak: number;
      woodCenterHz: number;
      woodPeak: number;
      subWeightHz?: number;
      subWeightPeak?: number;
      wetAmount: number;
      pan: number;
    }
  ) => {
    if (!dryBus || !wetSend || !pinkBuffer) return;
    if (offsetSec + 0.05 <= playheadSec) return;

    const startAt = baseCtxTime + Math.max(0, offsetSec - playheadSec);

    const routeOut = (node: AudioNode) => {
      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(opts.pan, startAt);
        node.connect(panner);
        panner.connect(dryBus!);
        const wetTap = ctx.createGain();
        wetTap.gain.setValueAtTime(opts.wetAmount, startAt);
        panner.connect(wetTap);
        wetTap.connect(wetSend!);
      } else {
        node.connect(dryBus!);
      }
    };

    // 1. Resonant wood/stone cavity body
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(opts.startHz, startAt);
    bodyOsc.frequency.exponentialRampToValueAtTime(opts.endHz, startAt + opts.bodyDur * 0.68);

    const bodyLp = ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.frequency.setValueAtTime(opts.woodCenterHz * 1.1, startAt);

    bodyGain.gain.setValueAtTime(FADE_EPS, startAt);
    bodyGain.gain.linearRampToValueAtTime(opts.bodyPeak, startAt + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(FADE_EPS, startAt + opts.bodyDur);

    bodyOsc.connect(bodyLp);
    bodyLp.connect(bodyGain);
    routeOut(bodyGain);
    bodyOsc.start(startAt);
    bodyOsc.stop(startAt + opts.bodyDur + 0.03);

    // 2. Crisp finger/mallet impact transient
    const hitSrc = ctx.createBufferSource();
    hitSrc.buffer = pinkBuffer;
    const hitBp = ctx.createBiquadFilter();
    hitBp.type = 'bandpass';
    hitBp.frequency.setValueAtTime(opts.woodCenterHz, startAt);
    hitBp.Q.setValueAtTime(2.8, startAt);

    const hitGain = ctx.createGain();
    hitGain.gain.setValueAtTime(FADE_EPS, startAt);
    hitGain.gain.linearRampToValueAtTime(opts.woodPeak, startAt + 0.002);
    hitGain.gain.exponentialRampToValueAtTime(FADE_EPS, startAt + 0.038);

    hitSrc.connect(hitBp);
    hitBp.connect(hitGain);
    routeOut(hitGain);
    hitSrc.start(startAt);
    hitSrc.stop(startAt + 0.045);

    // 3. Optional anvil-like deep physical sub weight (used on Knock 2)
    if (opts.subWeightHz && opts.subWeightPeak) {
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(opts.subWeightHz * 1.35, startAt);
      subOsc.frequency.exponentialRampToValueAtTime(opts.subWeightHz, startAt + 0.09);

      subGain.gain.setValueAtTime(FADE_EPS, startAt);
      subGain.gain.linearRampToValueAtTime(opts.subWeightPeak, startAt + 0.006);
      subGain.gain.exponentialRampToValueAtTime(FADE_EPS, startAt + 0.28);

      subOsc.connect(subGain);
      routeOut(subGain);
      subOsc.start(startAt);
      subOsc.stop(startAt + 0.3);
    }
  };

  /**
   * Part 2: Single Lush Reversed-Swell Chord Voice ("MMMM")
   */
  const scheduleBloomVoice = (
    ctx: AudioContext,
    baseCtxTime: number,
    startOffset: number,
    peakOffset: number,
    endOffset: number,
    playheadSec: number,
    opts: {
      freq: number;
      peak: number;
      detuneCents: number;
      pan: number;
      type?: OscillatorType;
      secondaryType?: OscillatorType;
      secondaryLevel?: number;
    }
  ) => {
    if (!bloomFilter) return;
    if (endOffset <= playheadSec + 0.04) return;

    const startAt = baseCtxTime + Math.max(0, startOffset - playheadSec);
    const peakAt = baseCtxTime + Math.max(0.06, peakOffset - playheadSec);
    const endAt = baseCtxTime + Math.max(0.16, endOffset - playheadSec);

    const voiceGain = ctx.createGain();
    const initialGain = playheadSec > startOffset ? opts.peak * 0.35 : FADE_EPS;
    voiceGain.gain.setValueAtTime(initialGain, startAt);
    if (peakAt > startAt + 0.02) {
      voiceGain.gain.linearRampToValueAtTime(opts.peak, peakAt);
    }
    voiceGain.gain.exponentialRampToValueAtTime(FADE_EPS, endAt);

    const spawn = (type: OscillatorType, cents: number, amp: number) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(opts.freq, startAt);
      osc.detune.setValueAtTime(cents, startAt);
      g.gain.setValueAtTime(amp, startAt);
      osc.connect(g);
      g.connect(voiceGain);
      osc.start(startAt);
      osc.stop(endAt + 0.05);
    };

    const primaryType = opts.type ?? 'sine';
    spawn(primaryType, -opts.detuneCents, 0.56);
    spawn(primaryType, opts.detuneCents, 0.54);
    if (opts.secondaryType && opts.secondaryLevel) {
      spawn(opts.secondaryType, 0, opts.secondaryLevel);
    }

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(opts.pan, startAt);
      voiceGain.connect(panner);
      panner.connect(bloomFilter);
    } else {
      voiceGain.connect(bloomFilter);
    }
  };

  const scheduleFullScore = (ctx: AudioContext, playheadSec: number) => {
    if (scheduled || isDisposed || !bloomFilter) return;
    scheduled = true;

    const baseCtxTime = ctx.currentTime;

    // ── PART 1: "ta — DUM" (Two tactile knocks, 100ms apart) ──────────────────
    // Knock 1 ("ta"): tight warm stone/wood tap as the core diamond settles
    scheduleTactileKnock(ctx, baseCtxTime, 0.14, playheadSec, {
      startHz: 270,
      endHz: 112,
      bodyDur: 0.085,
      bodyPeak: 0.24,
      woodCenterHz: 880,
      woodPeak: 0.16,
      wetAmount: 0.22,
      pan: -0.05,
    });

    // Knock 2 ("DUM"): deeper resonant wood + sub-anvil weight as the 4 petals burst open
    scheduleTactileKnock(ctx, baseCtxTime, 0.24, playheadSec, {
      startHz: 225,
      endHz: 73.42, // D2
      bodyDur: 0.14,
      bodyPeak: 0.32,
      woodCenterHz: 700,
      woodPeak: 0.2,
      subWeightHz: 73.42,
      subWeightPeak: 0.28,
      wetAmount: 0.34,
      pan: 0.04,
    });

    // ── PART 2: "MMMMM" (One single wide reversed-swell chord bloom) ──────────
    // Warm Dmaj9/sus2 open voicing swelling from Knock 2 into the colorful peak,
    // then gently darkening into obsidian stillness
    const bloomStart = 0.26;
    const bloomPeak = 1.24;
    const bloomEnd = 2.72;

    // Filter breathes open during the swell (0.26 -> 1.30s), holds across peak, then closes softly (1.65 -> 2.72s)
    if (playheadSec < 1.3) {
      const fStart = baseCtxTime + Math.max(0, bloomStart - playheadSec);
      const fPeak = baseCtxTime + Math.max(0.05, 1.3 - playheadSec);
      const fHold = baseCtxTime + Math.max(0.08, 1.65 - playheadSec);
      const fEnd = baseCtxTime + Math.max(0.16, bloomEnd - playheadSec);
      bloomFilter.frequency.setValueAtTime(750, fStart);
      bloomFilter.frequency.exponentialRampToValueAtTime(3400, fPeak);
      bloomFilter.frequency.setValueAtTime(3400, fHold);
      bloomFilter.frequency.exponentialRampToValueAtTime(380, fEnd);
    } else if (playheadSec < bloomEnd) {
      const fCloseEnd = baseCtxTime + Math.max(0.1, bloomEnd - playheadSec);
      bloomFilter.frequency.setValueAtTime(2200, baseCtxTime);
      bloomFilter.frequency.exponentialRampToValueAtTime(380, fCloseEnd);
    }

    const chordVoices: ReadonlyArray<{
      freq: number;
      peak: number;
      detune: number;
      pan: number;
      type?: OscillatorType;
      secondaryType?: OscillatorType;
      secondaryLevel?: number;
    }> = [
      // Deep warm anchor (D2)
      { freq: 73.42, peak: 0.14, detune: 2.5, pan: 0, type: 'sine', secondaryType: 'triangle', secondaryLevel: 0.2 },
      // Warm body octave & fifth (D3 + A3)
      { freq: 146.83, peak: 0.11, detune: 3.8, pan: -0.18, type: 'triangle' },
      { freq: 220.0, peak: 0.09, detune: 4.2, pan: 0.18, type: 'triangle' },
      // Sunlit reversed-guitar warmth (E4 + F#4)
      { freq: 329.63, peak: 0.055, detune: 4.8, pan: -0.32, type: 'sine', secondaryType: 'triangle', secondaryLevel: 0.18 },
      { freq: 369.99, peak: 0.048, detune: 5.0, pan: 0.32, type: 'sine', secondaryType: 'triangle', secondaryLevel: 0.16 },
    ];

    for (const v of chordVoices) {
      scheduleBloomVoice(ctx, baseCtxTime, bloomStart, bloomPeak, bloomEnd, playheadSec, {
        freq: v.freq,
        peak: v.peak,
        detuneCents: v.detune,
        pan: v.pan,
        type: v.type,
        secondaryType: v.secondaryType,
        secondaryLevel: v.secondaryLevel,
      });
    }

    // Subtle reversed-air halo tucked beneath the chord swell (0.28s -> 1.55s)
    if (pinkBuffer && playheadSec < 1.5) {
      const airStart = baseCtxTime + Math.max(0, 0.28 - playheadSec);
      const airPeak = baseCtxTime + Math.max(0.05, 1.12 - playheadSec);
      const airEnd = baseCtxTime + Math.max(0.12, 1.62 - playheadSec);

      const airSrc = ctx.createBufferSource();
      airSrc.buffer = pinkBuffer;
      airSrc.loop = true;

      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.Q.setValueAtTime(2.6, airStart);
      airBp.frequency.setValueAtTime(260, airStart);
      airBp.frequency.exponentialRampToValueAtTime(840, airPeak);
      airBp.frequency.exponentialRampToValueAtTime(340, airEnd);

      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(FADE_EPS, airStart);
      airGain.gain.linearRampToValueAtTime(0.036, airPeak);
      airGain.gain.exponentialRampToValueAtTime(FADE_EPS, airEnd);

      airSrc.connect(airBp);
      airBp.connect(airGain);
      airGain.connect(bloomFilter);
      airSrc.start(airStart);
      airSrc.stop(airEnd + 0.04);
    }
  };

  const syncPlayhead = () => {
    if (isDisposed || isMuted) return;
    const ctx = ensureContext();
    if (!ctx) return;

    if (ctx.state === 'running') {
      scheduleFullScore(ctx, getPlayheadSec());
      return;
    }

    ctx
      .resume()
      .then(() => {
        if (!isDisposed && !isMuted && ctx.state === 'running') {
          scheduleFullScore(ctx, getPlayheadSec());
        }
      })
      .catch(() => undefined);
  };

  const setMuted = (muted: boolean) => {
    isMuted = muted;
    if (isDisposed) return;

    if (!muted) {
      const ctx = ensureContext();
      if (ctx && masterGain) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setValueAtTime(Math.max(FADE_EPS, masterGain.gain.value), now);
        masterGain.gain.linearRampToValueAtTime(0.94, now + 0.045);
      }
      syncPlayhead();
    } else if (ac && masterGain) {
      const now = ac.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(FADE_EPS, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(FADE_EPS, now + 0.045);
    }
  };

  const isRunning = () => Boolean(ac && ac.state === 'running');

  const dispose = () => {
    if (isDisposed) return;
    isDisposed = true;
    const ctx = ac;
    ac = null;
    if (ctx && ctx.state !== 'closed') {
      try {
        if (masterGain) {
          const now = ctx.currentTime;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setValueAtTime(Math.max(FADE_EPS, masterGain.gain.value), now);
          masterGain.gain.linearRampToValueAtTime(FADE_EPS, now + 0.04);
        }
        window.setTimeout(() => {
          if (ctx.state !== 'closed') {
            ctx.close().catch(() => undefined);
          }
        }, 60);
      } catch {
        // Ignore AudioContext disposal errors
      }
    }
    masterGain = null;
    dryBus = null;
    wetSend = null;
    bloomFilter = null;
    pinkBuffer = null;
  };

  return {
    syncPlayhead,
    setMuted,
    isRunning,
    dispose,
  };
}
