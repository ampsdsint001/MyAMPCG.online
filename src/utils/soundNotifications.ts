// Dual-Engine Notification Audio (In-Memory PCM WAV <audio> + Web Audio API fallback)
// Guarantees crisp, audible alerts and reliable continual ringing for incoming live chats.

const NOTIFICATION_LOGO = '/assets/aistudio/Screenshot_2026-12-15_20.36.36_66a7b598.png';
export const SOUND_SETTINGS_EVENT = 'helpdesk-sound-settings-changed';

type SoundKind = 'ring' | 'message' | 'ticket' | 'urgent';

let sharedAudioCtx: AudioContext | null = null;
let sharedOutputNode: AudioNode | null = null;
let audioUnlockListenersInstalled = false;
let audioUnlockedByGesture = false;
let lastPlayBlocked = false;

// Cached PCM WAV Blob URLs & reusable HTMLAudioElements (generated once on demand, zero network requests)
const wavUrlCache: Partial<Record<SoundKind, string>> = {};
const audioElCache: Partial<Record<SoundKind, HTMLAudioElement>> = {};
let activeRingAudioEl: HTMLAudioElement | null = null;
const activeRingOscillators = new Set<OscillatorNode>();

// Global ref-counted continual ringing loop so multiple UI surfaces never double-ring
const activeRingReasons = new Set<string>();
let continualRingInterval: number | null = null;
let continualRingVolume: number | undefined = undefined;
let lastRingStartedAt = 0;
const RING_REPEAT_MS = 2200;
const MIN_RING_GAP_MS = 900;

// Tab-title flashing alert state
let baseDocumentTitle = '';
let tabTitleFlashTimer: number | null = null;
let tabTitleFlashToggle = false;
let tabTitleAlertCount = 0;
let tabTitleAlertLabel = 'New Alert';

function emitSoundSettingsChanged(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(SOUND_SETTINGS_EVENT, {
        detail: {
          enabled: isSoundEnabled(),
          volume: getSoundVolume(),
          state: getAudioUnlockState(),
        },
      })
    );
  } catch {}
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioContextClass();
      sharedOutputNode = null;
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function getOutputNode(ctx: AudioContext): AudioNode {
  if (sharedOutputNode && sharedAudioCtx === ctx) {
    return sharedOutputNode;
  }
  try {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.005, ctx.currentTime);
    compressor.release.setValueAtTime(0.12, ctx.currentTime);
    compressor.connect(ctx.destination);
    sharedOutputNode = compressor;
    return compressor;
  } catch {
    return ctx.destination;
  }
}

export function getAudioUnlockState(): 'ready' | 'locked' | 'unsupported' {
  if (typeof window === 'undefined') return 'unsupported';
  if (lastPlayBlocked) return 'locked';
  if (audioUnlockedByGesture) return 'ready';
  const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioContextClass && typeof Audio === 'undefined') return 'unsupported';
  if (sharedAudioCtx && sharedAudioCtx.state === 'running') return 'ready';
  return 'locked';
}

// =============================================================================
// In-Memory 44.1kHz 16-bit Mono PCM WAV Synthesizer (zero external dependencies)
// =============================================================================
interface WavNote {
  freqs: number[];
  start: number;    // seconds
  duration: number; // seconds
  amp: number;      // 0..1
  wave?: 'sine' | 'triangle';
}

function renderNotesToWavUrl(totalSeconds: number, notes: WavNote[]): string {
  const sampleRate = 22050;
  const numSamples = Math.ceil(totalSeconds * sampleRate);
  const samples = new Float32Array(numSamples);

  for (const n of notes) {
    const startIdx = Math.max(0, Math.floor(n.start * sampleRate));
    const endIdx = Math.min(numSamples, Math.floor((n.start + n.duration) * sampleRate));
    const attackSamples = Math.max(1, Math.floor(0.015 * sampleRate));
    const releaseSamples = Math.max(1, Math.floor(Math.min(0.08, n.duration * 0.45) * sampleRate));
    const len = endIdx - startIdx;
    const perFreqAmp = n.amp / Math.max(1, n.freqs.length);

    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      let env = 1;
      if (i < attackSamples) {
        env = i / attackSamples;
      } else if (i > len - releaseSamples) {
        env = Math.max(0, (len - i) / releaseSamples);
      } else {
        // Gentle natural decay
        env = 1 - 0.18 * ((i - attackSamples) / Math.max(1, len - attackSamples));
      }

      let sample = 0;
      for (const f of n.freqs) {
        const phase = 2 * Math.PI * f * t;
        if (n.wave === 'triangle') {
          const tri = (2 / Math.PI) * Math.asin(Math.sin(phase));
          sample += (tri * 0.8 + Math.sin(phase * 2) * 0.2) * perFreqAmp;
        } else {
          sample += (Math.sin(phase) * 0.85 + Math.sin(phase * 2) * 0.15) * perFreqAmp;
        }
      }
      samples[startIdx + i] += sample * env;
    }
  }

  // Soft normalize to avoid clipping and maximize clarity
  let peak = 0;
  for (let i = 0; i < numSamples; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  const scale = peak > 0.01 ? 0.9 / peak : 1;

  // Encode 16-bit PCM WAV header + data
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] * scale));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function getWavUrl(kind: SoundKind): string | null {
  if (typeof window === 'undefined' || typeof Blob === 'undefined' || !URL.createObjectURL) {
    return null;
  }
  if (wavUrlCache[kind]) return wavUrlCache[kind]!;

  try {
    let url = '';
    if (kind === 'ring') {
      // Classic unmistakable double-pulse telephone ring
      url = renderNotesToWavUrl(1.25, [
        { freqs: [880, 1108.73, 1318.51], start: 0.0, duration: 0.42, amp: 0.95, wave: 'triangle' },
        { freqs: [880, 1108.73, 1318.51], start: 0.56, duration: 0.44, amp: 0.95, wave: 'triangle' },
      ]);
    } else if (kind === 'message') {
      url = renderNotesToWavUrl(0.75, [
        { freqs: [659.25], start: 0.0, duration: 0.24, amp: 0.85, wave: 'sine' },
        { freqs: [830.61], start: 0.09, duration: 0.28, amp: 0.88, wave: 'sine' },
        { freqs: [987.77], start: 0.18, duration: 0.46, amp: 0.92, wave: 'sine' },
      ]);
    } else if (kind === 'ticket') {
      url = renderNotesToWavUrl(0.72, [
        { freqs: [587.33], start: 0.0, duration: 0.28, amp: 0.9, wave: 'triangle' },
        { freqs: [880.0], start: 0.12, duration: 0.52, amp: 0.95, wave: 'triangle' },
      ]);
    } else {
      // Urgent double burst
      url = renderNotesToWavUrl(1.1, [
        { freqs: [880.0], start: 0.0, duration: 0.16, amp: 0.95, wave: 'triangle' },
        { freqs: [1046.5], start: 0.11, duration: 0.16, amp: 0.95, wave: 'triangle' },
        { freqs: [1318.51], start: 0.22, duration: 0.24, amp: 0.95, wave: 'triangle' },
        { freqs: [1046.5], start: 0.56, duration: 0.16, amp: 0.95, wave: 'triangle' },
        { freqs: [1318.51], start: 0.67, duration: 0.34, amp: 0.95, wave: 'triangle' },
      ]);
    }
    wavUrlCache[kind] = url;
    return url;
  } catch (err) {
    console.warn('WAV synthesis failed:', err);
    return null;
  }
}

function stopActiveRingAudio(): void {
  if (activeRingAudioEl) {
    try {
      activeRingAudioEl.pause();
      activeRingAudioEl.currentTime = 0;
    } catch {}
    activeRingAudioEl = null;
  }
  activeRingOscillators.forEach((osc) => {
    try {
      osc.stop();
      osc.disconnect();
    } catch {}
  });
  activeRingOscillators.clear();
}

function playSoundViaWebAudio(kind: SoundKind, baseVol: number): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const run = () => {
    try {
      const out = getOutputNode(ctx);
      const now = ctx.currentTime;
      const spec: Array<{ freqs: number[]; start: number; duration: number; wave: OscillatorType }> =
        kind === 'ring'
          ? [
              { freqs: [880, 1108.73], start: 0, duration: 0.42, wave: 'triangle' },
              { freqs: [880, 1108.73], start: 0.56, duration: 0.42, wave: 'triangle' },
            ]
          : kind === 'message'
          ? [
              { freqs: [659.25], start: 0, duration: 0.25, wave: 'sine' },
              { freqs: [830.61], start: 0.09, duration: 0.3, wave: 'sine' },
              { freqs: [987.77], start: 0.18, duration: 0.45, wave: 'sine' },
            ]
          : kind === 'ticket'
          ? [
              { freqs: [587.33], start: 0, duration: 0.3, wave: 'triangle' },
              { freqs: [880.0], start: 0.12, duration: 0.5, wave: 'triangle' },
            ]
          : [
              { freqs: [880.0], start: 0, duration: 0.16, wave: 'triangle' },
              { freqs: [1046.5], start: 0.11, duration: 0.16, wave: 'triangle' },
              { freqs: [1318.51], start: 0.22, duration: 0.26, wave: 'triangle' },
              { freqs: [1046.5], start: 0.56, duration: 0.16, wave: 'triangle' },
              { freqs: [1318.51], start: 0.67, duration: 0.35, wave: 'triangle' },
            ];

      spec.forEach(({ freqs, start, duration, wave }) => {
        freqs.forEach((f) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(f, now + start);
          const peak = Math.max(0.001, Math.min(0.9, (baseVol * 0.55) / freqs.length));
          gain.gain.setValueAtTime(0.0001, now + start);
          gain.gain.linearRampToValueAtTime(peak, now + start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
          osc.connect(gain);
          gain.connect(out);
          if (kind === 'ring') {
            activeRingOscillators.add(osc);
            osc.onended = () => activeRingOscillators.delete(osc);
          }
          osc.start(now + start);
          osc.stop(now + start + duration + 0.04);
        });
      });
    } catch {}
  };

  if (ctx.state === 'running') {
    run();
  } else {
    ctx.resume().then(() => {
      if (ctx.state === 'running') {
        lastPlayBlocked = false;
        audioUnlockedByGesture = true;
        emitSoundSettingsChanged();
        run();
      }
    }).catch(() => {});
  }
}

function getReusableAudioElement(kind: SoundKind): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (audioElCache[kind]) return audioElCache[kind]!;
  const wavUrl = getWavUrl(kind);
  if (!wavUrl) return null;
  try {
    const audio = new Audio(wavUrl);
    audio.preload = 'auto';
    audioElCache[kind] = audio;
    return audio;
  } catch {
    return null;
  }
}

function playSound(kind: SoundKind, customVolume?: number): void {
  if (!isSoundEnabled() || typeof window === 'undefined') return;
  const vol = Math.max(0.1, Math.min(1, customVolume !== undefined ? customVolume : getSoundVolume()));

  // Fast path: if AudioContext is already running, Web Audio plays instantaneously with zero iframe blob quirks
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'running') {
    if (kind === 'ring') stopActiveRingAudio();
    playSoundViaWebAudio(kind, vol);
    if (lastPlayBlocked) {
      lastPlayBlocked = false;
      audioUnlockedByGesture = true;
      emitSoundSettingsChanged();
    }
    return;
  }

  // Fallback / pre-unlock path: reusable preloaded PCM WAV <audio> element
  const audio = getReusableAudioElement(kind);
  if (audio) {
    try {
      audio.volume = vol;
      if (kind === 'ring') {
        stopActiveRingAudio();
        activeRingAudioEl = audio;
        audio.onended = () => {
          if (activeRingAudioEl === audio) activeRingAudioEl = null;
        };
      }
      try {
        audio.currentTime = 0;
      } catch {}
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            const changed = lastPlayBlocked || !audioUnlockedByGesture;
            lastPlayBlocked = false;
            audioUnlockedByGesture = true;
            if (changed) emitSoundSettingsChanged();
          })
          .catch(() => {
            // HTML5 audio rejected -> attempt Web Audio resume & play; mark locked only if still suspended
            playSoundViaWebAudio(kind, vol);
            const stillLocked = !ctx || ctx.state !== 'running';
            if (stillLocked && !lastPlayBlocked) {
              lastPlayBlocked = true;
              emitSoundSettingsChanged();
            }
          });
      }
      return;
    } catch {
      // Fall through to Web Audio below
    }
  }

  playSoundViaWebAudio(kind, vol);
}

/**
 * Installs one-time user gesture listeners so mobile/desktop browsers unlock
 * both HTML5 Audio and Web Audio automatically and immediately play any waiting alert.
 */
export function unlockAudioContext(): void {
  if (typeof window === 'undefined') return;

  const primeNow = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      } catch {}
      ctx.resume().then(() => {
        if (ctx.state === 'running') {
          audioUnlockedByGesture = true;
          lastPlayBlocked = false;
          emitSoundSettingsChanged();
        }
      }).catch(() => {});
    }
    // Pre-generate cached WAV URLs & reusable Audio elements so first ring plays with zero delay
    (['ring', 'message', 'ticket', 'urgent'] as SoundKind[]).forEach((k) => {
      getReusableAudioElement(k);
    });
  };

  primeNow();

  if (audioUnlockListenersInstalled) return;
  audioUnlockListenersInstalled = true;

  const handleGesture = () => {
    const wasLocked = lastPlayBlocked || !audioUnlockedByGesture;
    audioUnlockedByGesture = true;
    lastPlayBlocked = false;
    primeNow();
    if (wasLocked) {
      emitSoundSettingsChanged();
    }

    if (wasLocked && activeRingReasons.size > 0 && isSoundEnabled()) {
      ensureContinualLoopRunning();
      playIncomingAcceptRing(continualRingVolume, true);
    }
  };

  window.addEventListener('pointerdown', handleGesture, { passive: true });
  window.addEventListener('click', handleGesture, { passive: true });
  window.addEventListener('touchstart', handleGesture, { passive: true });
  window.addEventListener('keydown', handleGesture, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && activeRingReasons.size > 0 && isSoundEnabled()) {
      ensureContinualLoopRunning();
      playIncomingAcceptRing(continualRingVolume, true);
    }
  });
}

export function isSoundEnabled(): boolean {
  try {
    const saved = localStorage.getItem('helpdesk_sound_enabled');
    return saved !== null ? saved === 'true' : true;
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem('helpdesk_sound_enabled', enabled ? 'true' : 'false');
    if (!enabled) {
      clearContinualTimer();
      stopActiveRingAudio();
    } else {
      lastPlayBlocked = false;
      audioUnlockedByGesture = true;
      unlockAudioContext();
      if (activeRingReasons.size > 0) {
        ensureContinualLoopRunning();
        playIncomingAcceptRing(continualRingVolume, true);
      }
    }
    emitSoundSettingsChanged();
  } catch (e) {
    console.error('Failed to store sound settings:', e);
  }
}

export function getSoundVolume(): number {
  try {
    const vol = localStorage.getItem('helpdesk_sound_volume');
    const parsed = vol ? parseFloat(vol) : 0.85;
    if (Number.isNaN(parsed)) return 0.85;
    return Math.max(0.1, Math.min(1, parsed));
  } catch {
    return 0.85;
  }
}

export function setSoundVolume(vol: number): void {
  const clamped = Math.max(0.1, Math.min(1, vol));
  try {
    localStorage.setItem('helpdesk_sound_volume', clamped.toString());
    continualRingVolume = clamped;
    if (activeRingAudioEl) {
      activeRingAudioEl.volume = clamped;
    }
    emitSoundSettingsChanged();
  } catch (e) {
    console.error('Failed to store sound volume:', e);
  }
}

function clearContinualTimer(): void {
  if (continualRingInterval !== null && typeof window !== 'undefined') {
    window.clearInterval(continualRingInterval);
    continualRingInterval = null;
  }
}

function ensureContinualLoopRunning(): void {
  if (typeof window === 'undefined') return;
  if (continualRingInterval !== null) return;
  if (!isSoundEnabled() || activeRingReasons.size === 0) return;

  continualRingInterval = window.setInterval(() => {
    if (activeRingReasons.size === 0 || !isSoundEnabled()) {
      clearContinualTimer();
      stopActiveRingAudio();
      return;
    }
    playIncomingAcceptRing(continualRingVolume);
  }, RING_REPEAT_MS);
}

/**
 * Registers or clears a reason to keep the incoming accept ringtone sounding
 * continually until an agent accepts the call or converts it to a ticket.
 */
export function setContinualRingReason(reasonKey: string, active: boolean, customVolume?: number): void {
  if (customVolume !== undefined) {
    continualRingVolume = customVolume;
  }
  unlockAudioContext();

  if (active) {
    const alreadyActive = activeRingReasons.has(reasonKey);
    const wasEmpty = activeRingReasons.size === 0;
    activeRingReasons.add(reasonKey);
    if (isSoundEnabled()) {
      if (wasEmpty || (!alreadyActive && continualRingInterval === null)) {
        playIncomingAcceptRing(continualRingVolume, wasEmpty);
      }
      ensureContinualLoopRunning();
    }
  } else {
    activeRingReasons.delete(reasonKey);
    if (activeRingReasons.size === 0) {
      clearContinualTimer();
      stopActiveRingAudio();
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(0);
        }
      } catch {}
    }
  }
}

export function stopAllContinualRings(): void {
  activeRingReasons.clear();
  clearContinualTimer();
  stopActiveRingAudio();
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {}
}

export function isContinualRinging(): boolean {
  return activeRingReasons.size > 0 && isSoundEnabled();
}

export function playIncomingAcceptRing(customVolume?: number, forceImmediate = false): void {
  if (!isSoundEnabled()) return;
  const nowMs = Date.now();
  if (!forceImmediate && nowMs - lastRingStartedAt < MIN_RING_GAP_MS) {
    return;
  }
  lastRingStartedAt = nowMs;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([320, 140, 320]);
    }
  } catch {}

  playSound('ring', customVolume);
}

export function playNewMessageChime(customVolume?: number): void {
  playSound('message', customVolume);
}

export function playNewTicketChime(customVolume?: number): void {
  playSound('ticket', customVolume);
}

export function playUrgentAlertChime(customVolume?: number): void {
  playSound('urgent', customVolume);
}

export type BrowserNotificationResult = 'shown' | 'denied' | 'default' | 'unsupported' | 'blocked';

export function sendBrowserNotificationDetailed(
  title: string,
  options?: NotificationOptions,
  onClick?: () => void
): BrowserNotificationResult {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  const perm = Notification.permission;
  if (perm === 'denied') return 'denied';
  if (perm !== 'granted') return 'default';

  const mergedOptions: NotificationOptions = {
    icon: NOTIFICATION_LOGO,
    badge: NOTIFICATION_LOGO,
    requireInteraction: false,
    ...options,
  };

  try {
    const notification = new Notification(title, mergedOptions);
    if (onClick) {
      notification.onclick = (e) => {
        e.preventDefault();
        try { window.focus(); } catch {}
        onClick();
        notification.close();
      };
    }
    return 'shown';
  } catch (err) {
    // Some mobile/PWA/iframe contexts reject new Notification() and require ServiceWorker showNotification
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then((reg) => {
          if (reg && typeof reg.showNotification === 'function') {
            reg.showNotification(title, mergedOptions).catch(() => {});
          }
        }).catch(() => {});
        return 'shown';
      }
    } catch {}
    console.warn('Failed to dispatch browser notification:', err);
    return 'blocked';
  }
}

export function sendBrowserNotification(
  title: string,
  options?: NotificationOptions,
  onClick?: () => void
): boolean {
  return sendBrowserNotificationDetailed(title, options, onClick) === 'shown';
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'denied';
  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch {
    return Notification.permission || 'default';
  }
}

export function setTabTitleAlert(count: number, label = 'New Alert'): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (!baseDocumentTitle) {
    baseDocumentTitle = document.title || 'AMP Support Helpdesk';
  }
  tabTitleAlertCount = Math.max(0, count);
  tabTitleAlertLabel = label;

  if (tabTitleAlertCount === 0) {
    clearTabTitleAlert();
    return;
  }

  document.title = `(${tabTitleAlertCount}) ${tabTitleAlertLabel} — ${baseDocumentTitle}`;
  if (tabTitleFlashTimer !== null) return;

  tabTitleFlashToggle = false;
  tabTitleFlashTimer = window.setInterval(() => {
    if (tabTitleAlertCount <= 0) {
      clearTabTitleAlert();
      return;
    }
    tabTitleFlashToggle = !tabTitleFlashToggle;
    document.title = tabTitleFlashToggle
      ? `🔔 (${tabTitleAlertCount}) ${tabTitleAlertLabel}`
      : `(${tabTitleAlertCount}) ${baseDocumentTitle}`;
  }, 1400);
}

export function clearTabTitleAlert(): void {
  if (tabTitleFlashTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(tabTitleFlashTimer);
    tabTitleFlashTimer = null;
  }
  tabTitleAlertCount = 0;
  if (typeof document !== 'undefined' && baseDocumentTitle) {
    document.title = baseDocumentTitle;
  }
}
