export const USER_SOUND_PREFS_KEY = 'atrium_user_sound_prefs';
export const DEFAULT_SOUND_VOLUME = 75;

export type SoundCueId =
  | 'action_water_drop'
  | 'select_micro_drop'
  | 'feedback_dew_bloom'
  | 'feedback_ebb_warning'
  | 'notif_stream_chime';

export type SoundChannel = 'action' | 'selection' | 'feedback' | 'notification';
export type SoundFeedbackKind = 'success' | 'info' | 'warning' | 'error';

export interface StoredSoundPref {
  muted: boolean;
  volume: number;
  updatedAt: number;
}

export interface SoundPrefState {
  muted: boolean;
  volume: number;
}

const CHANNEL_COOLDOWN_MS: Record<SoundChannel, number> = {
  selection: 55,
  action: 65,
  feedback: 140,
  notification: 250,
};

const MAX_ACTIVE_VOICES = 8;

const CUE_CHANNEL: Record<SoundCueId, SoundChannel> = {
  action_water_drop: 'action',
  select_micro_drop: 'selection',
  feedback_dew_bloom: 'feedback',
  feedback_ebb_warning: 'feedback',
  notif_stream_chime: 'notification',
};

interface AudioPipeline {
  ctx: AudioContext;
  masterGain: GainNode;
  noiseBuffer: AudioBuffer | null;
}

let cachedMuted = false;
let cachedVolume = DEFAULT_SOUND_VOLUME;
let sharedPipeline: AudioPipeline | null = null;
let activeVoiceCount = 0;

const lastChannelTriggerMs: Record<SoundChannel, number> = {
  action: 0,
  selection: 0,
  feedback: 0,
  notification: 0,
};

export function normalizeSoundVolume(value: unknown, fallback = DEFAULT_SOUND_VOLUME): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function safeGetStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function readJsonRecord<T>(key: string): Record<string, T> {
  const storage = safeGetStorage();
  if (!storage) return {};
  try {
    const raw = storage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeJsonRecord<T>(key: string, record: Record<string, T>): void {
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildSoundIdentityKeys(params: {
  staffId?: string | null;
  userId?: string | null;
}): string[] {
  const keys: string[] = [];
  if (params.staffId) keys.push(`staff:${params.staffId}`);
  if (params.userId) keys.push(`user:${params.userId}`);
  if (keys.length === 0) keys.push('device');
  return keys;
}

export function readUserSoundPref(params: {
  staffId?: string | null;
  userId?: string | null;
}): StoredSoundPref | null {
  const map = readJsonRecord<StoredSoundPref>(USER_SOUND_PREFS_KEY);
  for (const key of buildSoundIdentityKeys(params)) {
    const entry = map[key];
    if (entry && typeof entry.muted === 'boolean') {
      return {
        muted: entry.muted,
        volume: normalizeSoundVolume(entry.volume, DEFAULT_SOUND_VOLUME),
        updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : 0,
      };
    }
  }
  return null;
}

export function writeUserSoundPref(
  pref: { muted: boolean; volume: number; updatedAt?: number },
  params: { staffId?: string | null; userId?: string | null }
): StoredSoundPref {
  const map = readJsonRecord<StoredSoundPref>(USER_SOUND_PREFS_KEY);
  const normalized: StoredSoundPref = {
    muted: Boolean(pref.muted),
    volume: normalizeSoundVolume(pref.volume, DEFAULT_SOUND_VOLUME),
    updatedAt: pref.updatedAt ?? Date.now(),
  };

  if (params.staffId) {
    map[`staff:${params.staffId}`] = normalized;
  } else if (params.userId) {
    map[`user:${params.userId}`] = normalized;
    map.device = normalized;
  } else {
    map.device = normalized;
  }

  writeJsonRecord(USER_SOUND_PREFS_KEY, map);
  return normalized;
}

export function resolveEffectiveSoundPref(params: {
  staffId?: string | null;
  userId?: string | null;
  cloudMuted?: boolean | null;
  cloudVolume?: number | null;
  cloudUpdatedAt?: number | null;
}): SoundPrefState {
  const localPref = readUserSoundPref({
    staffId: params.staffId,
    userId: params.userId,
  });

  if (params.staffId && localPref) {
    return { muted: localPref.muted, volume: localPref.volume };
  }

  const cloudStamp = typeof params.cloudUpdatedAt === 'number' ? params.cloudUpdatedAt : 0;
  const hasCloudPref = typeof params.cloudMuted === 'boolean' || typeof params.cloudVolume === 'number';

  if (hasCloudPref && !params.staffId) {
    if (!localPref || cloudStamp > localPref.updatedAt) {
      return {
        muted: typeof params.cloudMuted === 'boolean' ? params.cloudMuted : false,
        volume: normalizeSoundVolume(params.cloudVolume, DEFAULT_SOUND_VOLUME),
      };
    }
  }

  if (localPref) {
    return { muted: localPref.muted, volume: localPref.volume };
  }

  return { muted: false, volume: DEFAULT_SOUND_VOLUME };
}

export function applySoundPref(pref: SoundPrefState): void {
  cachedMuted = Boolean(pref.muted);
  cachedVolume = normalizeSoundVolume(pref.volume, DEFAULT_SOUND_VOLUME);
  if (sharedPipeline && sharedPipeline.ctx.state === 'running') {
    try {
      const gainVal = cachedMuted ? 0 : cachedVolume / 100;
      sharedPipeline.masterGain.gain.setValueAtTime(gainVal, sharedPipeline.ctx.currentTime);
    } catch {
      // Ignore gain update failure
    }
  }
}

export function getAppliedSoundPref(): SoundPrefState {
  return { muted: cachedMuted, volume: cachedVolume };
}

function resolveAudioContextConstructor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext || win.webkitAudioContext || null;
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  try {
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.05));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      channel[i] = Math.random() * 2 - 1;
    }
    return buffer;
  } catch {
    return null;
  }
}

function getAudioPipeline(): AudioPipeline | null {
  const Ctor = resolveAudioContextConstructor();
  if (!Ctor) return null;

  try {
    if (!sharedPipeline || sharedPipeline.ctx.state === 'closed') {
      const ctx = new Ctor();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(cachedVolume / 100, ctx.currentTime);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      sharedPipeline = {
        ctx,
        masterGain,
        noiseBuffer: createNoiseBuffer(ctx),
      };
    }

    const ctxState = sharedPipeline.ctx.state as string;
    if (
      (ctxState === 'suspended' || ctxState === 'interrupted') &&
      typeof sharedPipeline.ctx.resume === 'function'
    ) {
      void sharedPipeline.ctx.resume().catch(() => {
        // Ignore resume failure outside an active user gesture
      });
    }
    return sharedPipeline;
  } catch {
    return null;
  }
}

function scheduleTone(
  pipeline: AudioPipeline,
  baseTime: number,
  step: {
    startOffset: number;
    duration: number;
    freqStart: number;
    freqEnd?: number;
    type?: OscillatorType;
    peak: number;
    attack?: number;
    filterHz?: number;
  }
): void {
  const { ctx, masterGain } = pipeline;
  const start = baseTime + step.startOffset;
  const attack = Math.min(step.attack ?? 0.004, step.duration * 0.35);
  const stop = start + step.duration;

  const osc = ctx.createOscillator();
  osc.type = step.type ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(30, step.freqStart), start);
  if (step.freqEnd !== undefined && step.freqEnd !== step.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, step.freqEnd), stop);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(Math.max(0.001, step.peak), start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0005, stop);

  if (step.filterHz) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(step.filterHz, start);
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }

  gain.connect(masterGain);
  osc.start(start);
  osc.stop(stop + 0.015);
}

function scheduleNoiseBurst(
  pipeline: AudioPipeline,
  baseTime: number,
  options: {
    startOffset: number;
    duration: number;
    bandpassHz: number;
    q?: number;
    peak: number;
  }
): void {
  const { ctx, masterGain, noiseBuffer } = pipeline;
  if (!noiseBuffer) return;

  const start = baseTime + options.startOffset;
  const stop = start + options.duration;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(options.bandpassHz, start);
  filter.Q.setValueAtTime(options.q ?? 1.8, start);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(options.peak, start + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0005, stop);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  source.start(start);
  source.stop(stop + 0.01);
}

function getCueReleaseMs(cueId: SoundCueId): number {
  switch (cueId) {
    case 'select_micro_drop':
      return 45;
    case 'action_water_drop':
      return 85;
    case 'feedback_ebb_warning':
      return 270;
    case 'feedback_dew_bloom':
      return 300;
    case 'notif_stream_chime':
      return 440;
  }
}

export function playSoundCue(
  cueId: SoundCueId,
  options?: { bypassCooldown?: boolean; volumeOverride?: number }
): boolean {
  const effectiveVolume =
    options?.volumeOverride !== undefined
      ? normalizeSoundVolume(options.volumeOverride, cachedVolume)
      : cachedMuted
      ? 0
      : cachedVolume;

  if (effectiveVolume <= 0) return false;
  if (typeof document !== 'undefined' && document.hidden) return false;

  const channel = CUE_CHANNEL[cueId];
  const nowMs = Date.now();
  if (!options?.bypassCooldown && nowMs - lastChannelTriggerMs[channel] < CHANNEL_COOLDOWN_MS[channel]) {
    return false;
  }
  if (activeVoiceCount >= MAX_ACTIVE_VOICES) {
    return false;
  }

  const pipeline = getAudioPipeline();
  if (!pipeline) return false;

  try {
    const now = pipeline.ctx.currentTime + 0.003;
    pipeline.masterGain.gain.setValueAtTime(effectiveVolume / 100, now);

    switch (cueId) {
      case 'action_water_drop':
        scheduleNoiseBurst(pipeline, now, {
          startOffset: 0,
          duration: 0.011,
          bandpassHz: 2900,
          q: 1.9,
          peak: 0.12,
        });
        scheduleTone(pipeline, now, {
          startOffset: 0.002,
          duration: 0.056,
          freqStart: 480,
          freqEnd: 1180,
          type: 'sine',
          peak: 0.34,
          attack: 0.003,
        });
        break;

      case 'select_micro_drop':
        scheduleTone(pipeline, now, {
          startOffset: 0,
          duration: 0.028,
          freqStart: 780,
          freqEnd: 1460,
          type: 'sine',
          peak: 0.25,
          attack: 0.002,
        });
        break;

      case 'feedback_dew_bloom':
        [
          { offset: 0, f0: 560, f1: 783.99, dur: 0.11 },
          { offset: 0.06, f0: 740, f1: 987.77, dur: 0.12 },
          { offset: 0.12, f0: 940, f1: 1174.66, dur: 0.16 },
        ].forEach((step) => {
          scheduleTone(pipeline, now, {
            startOffset: step.offset,
            duration: step.dur,
            freqStart: step.f0,
            freqEnd: step.f1,
            type: 'sine',
            peak: 0.27,
            attack: 0.004,
          });
        });
        break;

      case 'feedback_ebb_warning':
        scheduleNoiseBurst(pipeline, now, {
          startOffset: 0,
          duration: 0.04,
          bandpassHz: 900,
          q: 1.1,
          peak: 0.09,
        });
        scheduleTone(pipeline, now, {
          startOffset: 0,
          duration: 0.11,
          freqStart: 380,
          freqEnd: 220,
          type: 'sine',
          peak: 0.32,
          attack: 0.005,
        });
        scheduleTone(pipeline, now, {
          startOffset: 0.1,
          duration: 0.14,
          freqStart: 260,
          freqEnd: 150,
          type: 'triangle',
          peak: 0.3,
          attack: 0.005,
          filterHz: 750,
        });
        break;

      case 'notif_stream_chime':
        scheduleNoiseBurst(pipeline, now, {
          startOffset: 0,
          duration: 0.05,
          bandpassHz: 2200,
          q: 1.2,
          peak: 0.06,
        });
        [
          { offset: 0, f0: 780, f1: 1046.5, dur: 0.17 },
          { offset: 0.085, f0: 920, f1: 1174.66, dur: 0.18 },
          { offset: 0.17, f0: 1120, f1: 1567.98, dur: 0.24 },
        ].forEach((drop) => {
          scheduleTone(pipeline, now, {
            startOffset: drop.offset,
            duration: drop.dur,
            freqStart: drop.f0,
            freqEnd: drop.f1,
            type: 'sine',
            peak: 0.24,
            attack: 0.006,
          });
        });
        break;
    }

    lastChannelTriggerMs[channel] = nowMs;
    activeVoiceCount += 1;
    const releaseMs = getCueReleaseMs(cueId);
    if (typeof setTimeout === 'function') {
      setTimeout(() => {
        activeVoiceCount = Math.max(0, activeVoiceCount - 1);
      }, releaseMs);
    } else {
      activeVoiceCount = Math.max(0, activeVoiceCount - 1);
    }
    return true;
  } catch {
    return false;
  }
}

export function playActionSound(opts?: { bypassCooldown?: boolean }): boolean {
  return playSoundCue('action_water_drop', opts);
}

export function playSelectionSound(opts?: { bypassCooldown?: boolean }): boolean {
  return playSoundCue('select_micro_drop', opts);
}

export function playFeedbackSound(kind: SoundFeedbackKind): boolean {
  return playSoundCue(kind === 'error' || kind === 'warning' ? 'feedback_ebb_warning' : 'feedback_dew_bloom');
}

export function playNotificationSound(): boolean {
  return playSoundCue('notif_stream_chime');
}

export function previewSoundLevel(volumePercent: number): boolean {
  return playSoundCue('action_water_drop', {
    bypassCooldown: true,
    volumeOverride: normalizeSoundVolume(volumePercent, cachedVolume),
  });
}

// ── Universal Zero-Config DOM Classification & Root Delegation ───────────────

const SELECTION_ROLES = new Set([
  'tab',
  'switch',
  'checkbox',
  'radio',
  'option',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'treeitem',
]);

const ACTION_ROLES = new Set(['button']);

const LIST_ROLES = new Set(['row', 'listitem', 'gridcell']);

const INTERACTIVE_TAGS = new Set(['button', 'a', 'select', 'summary']);

function isElementDisabled(el: Element): boolean {
  if (el.hasAttribute('disabled')) return true;
  if (el.getAttribute('aria-disabled') === 'true') return true;
  return false;
}

function isTextEditableElement(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  if (tag === 'textarea') return true;
  if (tag === 'input') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    return type !== 'checkbox' && type !== 'radio' && type !== 'button' && type !== 'submit' && type !== 'reset';
  }
  const ce = el.getAttribute('contenteditable');
  return ce === '' || ce === 'true';
}

function isInteractiveListElement(el: Element, tag: string, role: string): boolean {
  if (LIST_ROLES.has(role)) {
    // Non-interactive static table rows / list items remain silent unless actionable
    if (
      el.hasAttribute('data-id') ||
      el.hasAttribute('data-row') ||
      el.hasAttribute('data-sel') ||
      el.hasAttribute('tabindex') ||
      el.hasAttribute('onclick') ||
      el.classList.contains('cursor-pointer')
    ) {
      return true;
    }
    return false;
  }
  if (tag === 'tr' || tag === 'li') {
    return (
      el.hasAttribute('data-id') ||
      el.hasAttribute('data-row') ||
      el.hasAttribute('tabindex') ||
      el.hasAttribute('onclick') ||
      el.classList.contains('cursor-pointer')
    );
  }
  return false;
}

/**
 * Classifies the nearest interactive target at or above `target` using O(1) DOM/ARIA checks
 * (zero computed style or bounding rect reads).
 */
export function classifySoundInteraction(target: EventTarget | null): 'action' | 'select' | null {
  if (!target || typeof (target as Element).tagName !== 'string') return null;

  let cur: Element | null = target as Element;
  let hops = 0;

  while (cur && hops < 10) {
    const explicit = cur.getAttribute('data-sound');
    if (explicit === 'none') return null;
    if (isElementDisabled(cur)) return null;
    if (explicit === 'select') return 'select';
    if (explicit === 'action') return 'action';

    if (isTextEditableElement(cur)) return null;

    const tag = cur.tagName.toLowerCase();
    const role = (cur.getAttribute('role') || '').toLowerCase();

    if (tag === 'input') {
      const type = (cur.getAttribute('type') || '').toLowerCase();
      if (type === 'checkbox' || type === 'radio') return 'select';
      if (type === 'button' || type === 'submit' || type === 'reset') return 'action';
      return null;
    }

    if (tag === 'select') return 'select';
    if (SELECTION_ROLES.has(role)) return 'select';
    if (cur.hasAttribute('data-atr-item')) return 'select';

    if (ACTION_ROLES.has(role)) return 'action';
    if (tag === 'button' || tag === 'summary') return 'action';
    if (tag === 'a' && cur.hasAttribute('href')) return 'action';

    if (isInteractiveListElement(cur, tag, role)) return 'select';

    // Stop walking once we reach document root or overlay backdrops without interactive semantics
    if (tag === 'body' || tag === 'html') return null;
    cur = cur.parentElement;
    hops += 1;
  }

  return null;
}

let delegationInstalled = false;
const handledEvents = new WeakSet<Event>();

export function installSoundDelegation(): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }
  if (delegationInstalled) {
    return () => {};
  }
  delegationInstalled = true;

  const onClick = (ev: MouseEvent) => {
    if (handledEvents.has(ev)) return;
    handledEvents.add(ev);
    const kind = classifySoundInteraction(ev.target);
    if (kind === 'select') {
      playSelectionSound();
    } else if (kind === 'action') {
      playActionSound();
    }
  };

  const onChange = (ev: Event) => {
    const el = ev.target as Element | null;
    if (!el || typeof el.tagName !== 'string') return;
    const tag = el.tagName.toLowerCase();
    const type = tag === 'input' ? (el.getAttribute('type') || '').toLowerCase() : '';
    if (tag === 'select' || type === 'checkbox' || type === 'radio') {
      const kind = classifySoundInteraction(el);
      if (kind === 'select') {
        playSelectionSound();
      }
    }
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.repeat) return;
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const el = ev.target as Element | null;
    if (!el || typeof el.tagName !== 'string') return;
    const tag = el.tagName.toLowerCase();
    // Native buttons/links/inputs dispatch a trusted click on Enter/Space; custom ARIA elements need keydown
    if (INTERACTIVE_TAGS.has(tag) || tag === 'input') return;
    const kind = classifySoundInteraction(el);
    if (kind === 'select') {
      playSelectionSound();
    } else if (kind === 'action') {
      playActionSound();
    }
  };

  document.addEventListener('click', onClick, true);
  document.addEventListener('change', onChange, true);
  document.addEventListener('keydown', onKeyDown, true);

  return () => {
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('change', onChange, true);
    document.removeEventListener('keydown', onKeyDown, true);
    delegationInstalled = false;
  };
}

export function __resetSoundEngineForTests(): void {
  cachedMuted = false;
  cachedVolume = DEFAULT_SOUND_VOLUME;
  activeVoiceCount = 0;
  lastChannelTriggerMs.action = 0;
  lastChannelTriggerMs.selection = 0;
  lastChannelTriggerMs.feedback = 0;
  lastChannelTriggerMs.notification = 0;
  if (sharedPipeline?.ctx && typeof sharedPipeline.ctx.close === 'function') {
    try {
      void sharedPipeline.ctx.close();
    } catch {
      // Ignore mock close errors
    }
  }
  sharedPipeline = null;
}
