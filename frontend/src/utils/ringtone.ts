let sharedCtx: AudioContext | null = null;
let loopTimer: number | null = null;
let autoStopTimer: number | null = null;

function getCtx(): AudioContext | null {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedCtx) sharedCtx = new Ctx();
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function unlockRingtoneAudio(): void {
  const ctx = getCtx();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

/**
 * Plays a distinct multi-note ringtone burst for Store Owners (new order) or Riders (assignment).
 */
export function playIncomingOrderRingtone(variant: 'store' | 'rider' = 'store'): void {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes =
    variant === 'store'
      ? [587.33, 880, 1174.66, 880, 1174.66] // D5 - A5 - D6 - A5 - D6
      : [659.25, 987.77, 1318.51, 987.77]; // E5 - B5 - E6 - B5

  [0, 0.72].forEach((burstOffset) => {
    notes.forEach((freq, idx) => {
      const start = now + burstOffset + idx * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = variant === 'store' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.28, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  });
}

/**
 * Starts a repeating ringtone loop until stopRingtoneLoop() is called (auto-stops after 25s).
 */
export function startRingtoneLoop(variant: 'store' | 'rider' = 'store'): void {
  stopRingtoneLoop();
  playIncomingOrderRingtone(variant);
  loopTimer = window.setInterval(() => {
    playIncomingOrderRingtone(variant);
  }, 2400);
  autoStopTimer = window.setTimeout(() => {
    stopRingtoneLoop();
  }, 25000);
}

export function stopRingtoneLoop(): void {
  if (loopTimer !== null) {
    window.clearInterval(loopTimer);
    loopTimer = null;
  }
  if (autoStopTimer !== null) {
    window.clearTimeout(autoStopTimer);
    autoStopTimer = null;
  }
}

/**
 * Crisp 2-note notification chime for customer & admin live updates.
 */
export function playNotificationChime(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [783.99, 1046.5].forEach((freq, idx) => {
    const start = now + idx * 0.11;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.24);
  });
}
