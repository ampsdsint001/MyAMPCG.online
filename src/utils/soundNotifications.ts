// Web Audio API Sound Synthesizer & Browser Notification Utilities
// Reliable, dependency-free audio synthesis for modern helpdesk messaging & OnCall alerts

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockListenersInstalled = false;

// Global ref-counted continual ringing loop so multiple UI surfaces never double-ring
const activeRingReasons = new Set<string>();
let continualRingInterval: number | null = null;
let continualRingVolume: number | undefined = undefined;
const RING_REPEAT_MS = 2400;

function getAudioContext(): AudioContext | null {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioContextClass();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch (e) {
    console.warn('AudioContext not supported or blocked:', e);
    return null;
  }
}

/**
 * Installs one-time user gesture listeners so mobile/desktop browsers unlock
 * the AudioContext automatically and resume any active continual ring alert.
 */
export function unlockAudioContext(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().then(() => {
      if (activeRingReasons.size > 0 && isSoundEnabled()) {
        playIncomingAcceptRing(continualRingVolume);
      }
    }).catch(() => {});
  }

  if (audioUnlockListenersInstalled || typeof window === 'undefined') return;
  audioUnlockListenersInstalled = true;

  const handleGesture = () => {
    const activeCtx = getAudioContext();
    if (activeCtx && activeCtx.state === 'suspended') {
      activeCtx.resume().catch(() => {});
    }
    if (activeRingReasons.size > 0 && isSoundEnabled()) {
      ensureContinualLoopRunning();
    }
  };

  window.addEventListener('pointerdown', handleGesture, { passive: true });
  window.addEventListener('touchstart', handleGesture, { passive: true });
  window.addEventListener('keydown', handleGesture, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && activeRingReasons.size > 0 && isSoundEnabled()) {
      ensureContinualLoopRunning();
      playIncomingAcceptRing(continualRingVolume);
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
    } else if (activeRingReasons.size > 0) {
      ensureContinualLoopRunning();
      playIncomingAcceptRing(continualRingVolume);
    }
  } catch (e) {
    console.error('Failed to store sound settings:', e);
  }
}

export function getSoundVolume(): number {
  try {
    const vol = localStorage.getItem('helpdesk_sound_volume');
    return vol ? Math.max(0.1, Math.min(1, parseFloat(vol))) : 0.6;
  } catch {
    return 0.6;
  }
}

export function setSoundVolume(vol: number): void {
  try {
    localStorage.setItem('helpdesk_sound_volume', vol.toString());
    continualRingVolume = vol;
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
    const wasEmpty = activeRingReasons.size === 0;
    activeRingReasons.add(reasonKey);
    if (isSoundEnabled()) {
      if (wasEmpty || continualRingInterval === null) {
        playIncomingAcceptRing(continualRingVolume);
      }
      ensureContinualLoopRunning();
    }
  } else {
    activeRingReasons.delete(reasonKey);
    if (activeRingReasons.size === 0) {
      clearContinualTimer();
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
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch {}
}

export function isContinualRinging(): boolean {
  return activeRingReasons.size > 0 && isSoundEnabled();
}

/**
 * Unmistakable double-pulse phone-style incoming accept ringtone
 * for OnCall agents and mobile / on-the-go sessions.
 */
export function playIncomingAcceptRing(customVolume?: number): void {
  if (!isSoundEnabled()) return;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([320, 140, 320]);
    }
  } catch {}

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const baseVol = customVolume !== undefined ? customVolume : getSoundVolume();
    const now = ctx.currentTime;

    // Two distinct dual-tone telephone ring bursts (A5 + C#6 / E6 shimmer)
    const bursts = [
      { start: 0, duration: 0.42 },
      { start: 0.56, duration: 0.42 },
    ];
    const freqs = [880, 1108.73];

    bursts.forEach(({ start, duration }) => {
      freqs.forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + start);

        gain.gain.setValueAtTime(0, now + start);
        gain.gain.linearRampToValueAtTime(baseVol * 0.22, now + start + 0.025);
        gain.gain.setValueAtTime(baseVol * 0.20, now + start + duration - 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + start);
        osc.stop(now + start + duration + 0.04);
      });
    });
  } catch (err) {
    console.warn('Error playing incoming accept ring:', err);
  }
}

/**
 * Modern, pleasant ascending 3-note chime for incoming messages (Slack/iMessage style)
 */
export function playNewMessageChime(customVolume?: number): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const baseVol = customVolume !== undefined ? customVolume : getSoundVolume();
    const now = ctx.currentTime;

    const notes = [
      { freq: 659.25, time: 0, duration: 0.28 },
      { freq: 830.61, time: 0.09, duration: 0.32 },
      { freq: 987.77, time: 0.18, duration: 0.45 },
    ];

    notes.forEach(({ freq, time, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + time);

      gain.gain.setValueAtTime(0, now + time);
      gain.gain.linearRampToValueAtTime(baseVol * 0.18, now + time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + time + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + time);
      osc.stop(now + time + duration + 0.05);
    });
  } catch (err) {
    console.warn('Error playing message chime:', err);
  }
}

/**
 * Crisp 2-note bell chime for incoming tickets (D5 -> A5)
 */
export function playNewTicketChime(customVolume?: number): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const baseVol = customVolume !== undefined ? customVolume : getSoundVolume();
    const now = ctx.currentTime;

    const notes = [
      { freq: 587.33, time: 0, duration: 0.3 },
      { freq: 880.00, time: 0.12, duration: 0.5 },
    ];

    notes.forEach(({ freq, time, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + time);

      gain.gain.setValueAtTime(0, now + time);
      gain.gain.linearRampToValueAtTime(baseVol * 0.22, now + time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + time + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + time);
      osc.stop(now + time + duration + 0.05);
    });
  } catch (err) {
    console.warn('Error playing ticket chime:', err);
  }
}

/**
 * Alert chime for High / Urgent priority messages or tickets
 */
export function playUrgentAlertChime(customVolume?: number): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const baseVol = customVolume !== undefined ? customVolume : getSoundVolume();
    const now = ctx.currentTime;

    const notes = [
      { freq: 880.00, time: 0, duration: 0.2 },
      { freq: 1046.50, time: 0.12, duration: 0.2 },
      { freq: 1318.51, time: 0.24, duration: 0.4 },
    ];

    notes.forEach(({ freq, time, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + time);

      gain.gain.setValueAtTime(0, now + time);
      gain.gain.linearRampToValueAtTime(baseVol * 0.25, now + time + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + time + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + time);
      osc.stop(now + time + duration + 0.05);
    });
  } catch (err) {
    console.warn('Error playing urgent alert chime:', err);
  }
}

/**
 * Dispatch native browser notification if granted
 */
export function sendBrowserNotification(
  title: string,
  options?: NotificationOptions,
  onClick?: () => void
): boolean {
  try {
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') {
      const notification = new Notification(title, {
        icon: 'https://www.ampcgfoundation.org/img/livechatonlinelogo.png',
        badge: 'https://www.ampcgfoundation.org/img/livechatonlinelogo.png',
        ...options,
      });

      if (onClick) {
        notification.onclick = (e) => {
          e.preventDefault();
          window.focus();
          onClick();
          notification.close();
        };
      }
      return true;
    }
  } catch (err) {
    console.warn('Failed to dispatch browser notification:', err);
  }
  return false;
}

/**
 * Request notification permissions from user gesture
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return 'denied';
  try {
    const permission = await Notification.requestPermission();
    return permission;
  } catch {
    return 'default';
  }
}
