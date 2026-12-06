let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(freq: number, durationMs: number, gainPeak: number, type: OscillatorType = 'triangle') {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
  } catch {
    /* ignore audio failures */
  }
}

export function playMoveSound(isCapture = false) {
  if (isCapture) {
    playTone(170, 80, 0.14, 'sawtooth');
  } else {
    playTone(290, 55, 0.09, 'triangle');
  }
}

export function playSuccessSound() {
  playTone(523.25, 110, 0.08, 'sine');
  window.setTimeout(() => playTone(659.25, 150, 0.09, 'sine'), 85);
}

export function playErrorSound() {
  playTone(185, 130, 0.1, 'sawtooth');
}
