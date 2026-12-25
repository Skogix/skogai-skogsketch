class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(val: boolean) {
    this.enabled = val;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType, gainPeak: number, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playRoundStart() {
    this.playTone(440, 0.09, 'triangle', 0.06, 0);
    this.playTone(587.33, 0.12, 'triangle', 0.06, 0.07);
  }

  public playActionClick() {
    this.playTone(320, 0.05, 'sine', 0.04, 0);
  }

  public playTickUrgent() {
    this.playTone(680, 0.045, 'sine', 0.035, 0);
  }

  public playVictoryChime() {
    this.playTone(523.25, 0.16, 'triangle', 0.08, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.08, 0.08);
    this.playTone(783.99, 0.22, 'triangle', 0.09, 0.16);
    this.playTone(1046.5, 0.34, 'sine', 0.07, 0.24);
  }

  public playTimeUp() {
    this.playTone(349.23, 0.16, 'sine', 0.06, 0);
    this.playTone(261.63, 0.26, 'sine', 0.06, 0.14);
  }
}

export const soundFX = new SoundEngine();
