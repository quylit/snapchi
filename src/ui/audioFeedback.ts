import type { SimAudioState } from '../types';

interface AudioFeedbackController {
  playBeep(): void;
  setAlarmActive(active: boolean): void;
  getState(): SimAudioState;
  destroy(): void;
}

export function createAudioFeedback(): AudioFeedbackController {
  let beepCount = 0;
  let alarmActive = false;
  let audioCtx: AudioContext | null = null;

  const ensureContext = (): AudioContext | null => {
    if (audioCtx) return audioCtx;
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch {
      audioCtx = null;
    }
    return audioCtx;
  };

  return {
    playBeep(): void {
      beepCount += 1;
      const ctx = ensureContext();
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.value = 0.0001;
        osc.connect(gain);
        gain.connect(ctx.destination);
        const now = ctx.currentTime;
        osc.start(now);
        osc.stop(now + 0.04);
      } catch {
        void 0;
      }
    },
    setAlarmActive(active: boolean): void {
      alarmActive = active;
    },
    getState(): SimAudioState {
      return {
        beepCount,
        alarmActive
      };
    },
    destroy(): void {
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    }
  };
}
