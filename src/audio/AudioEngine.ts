import { GameSettings } from '../engine/state';

/**
 * Pure procedural Web Audio API engine for The Sailor.
 * Features real-time indoor/outdoor acoustic occlusion (Biquad low-pass filter),
 * ocean surf, diagonal rain, hull groans, thunder with speed-of-sound delay,
 * shortwave heterodyne radio receiver, kettle whistle & tea pour, hatch hinge,
 * metallic footsteps, distant foghorn, and ambient bowed-glass maritime drone.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private dialogueGain: GainNode | null = null;
  private occlusionFilter: BiquadFilterNode | null = null;

  private oceanGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private radioGain: GainNode | null = null;
  private radioStaticGain: GainNode | null = null;
  private radioCarrierOsc: OscillatorNode | null = null;
  private radioCarrierGain: GainNode | null = null;
  private currentCutoff = 1100;
  private initialized = false;
  private noiseBuffer: AudioBuffer | null = null;
  private nextGroanTime = 6;
  private nextFoghornTime = 14;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.9;
    this.masterGain.connect(ctx.destination);

    this.occlusionFilter = ctx.createBiquadFilter();
    this.occlusionFilter.type = 'lowpass';
    this.occlusionFilter.frequency.value = 1100;
    this.occlusionFilter.Q.value = 0.7;
    this.occlusionFilter.connect(this.masterGain);

    this.ambienceGain = ctx.createGain();
    this.ambienceGain.gain.value = 0.8;
    this.ambienceGain.connect(this.occlusionFilter);

    this.dialogueGain = ctx.createGain();
    this.dialogueGain.gain.value = 0.95;
    this.dialogueGain.connect(this.masterGain);

    this.noiseBuffer = this.createNoiseBuffer(ctx, 3.0);

    // 1. Continuous ocean surf (low-passed brown/pinkish noise modulated by swell LFO)
    const oceanSrc = ctx.createBufferSource();
    oceanSrc.buffer = this.noiseBuffer;
    oceanSrc.loop = true;
    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'lowpass';
    oceanFilter.frequency.value = 280;
    const oceanLfo = ctx.createOscillator();
    oceanLfo.frequency.value = 0.14;
    const oceanLfoGain = ctx.createGain();
    oceanLfoGain.gain.value = 140;
    oceanLfo.connect(oceanLfoGain);
    oceanLfoGain.connect(oceanFilter.frequency);
    this.oceanGain = ctx.createGain();
    this.oceanGain.gain.value = 0.34;
    oceanSrc.connect(oceanFilter);
    oceanFilter.connect(this.oceanGain);
    this.oceanGain.connect(this.ambienceGain);
    oceanSrc.start();
    oceanLfo.start();

    // 2. Continuous rain (band-passed noise)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1850;
    rainFilter.Q.value = 0.55;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.14;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.ambienceGain);
    rainSrc.start();

    // 3. Haunting maritime drone (detuned low fifth)
    const droneFreqs = [55.0, 82.41, 110.2];
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 220;
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.045;
    droneFilter.connect(droneGain);
    droneGain.connect(this.masterGain);
    for (const f of droneFreqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.connect(droneFilter);
      osc.start();
    }

    // 4. Shortwave heterodyne radio receiver (inactive until tuning)
    this.radioGain = ctx.createGain();
    this.radioGain.gain.value = 0;
    this.radioGain.connect(this.masterGain);

    const staticSrc = ctx.createBufferSource();
    staticSrc.buffer = this.noiseBuffer;
    staticSrc.loop = true;
    const staticBp = ctx.createBiquadFilter();
    staticBp.type = 'bandpass';
    staticBp.frequency.value = 1600;
    staticBp.Q.value = 1.4;
    this.radioStaticGain = ctx.createGain();
    this.radioStaticGain.gain.value = 0.16;
    staticSrc.connect(staticBp);
    staticBp.connect(this.radioStaticGain);
    this.radioStaticGain.connect(this.radioGain);
    staticSrc.start();

    this.radioCarrierOsc = ctx.createOscillator();
    this.radioCarrierOsc.type = 'sine';
    this.radioCarrierOsc.frequency.value = 680;
    this.radioCarrierGain = ctx.createGain();
    this.radioCarrierGain.gain.value = 0.0;
    this.radioCarrierOsc.connect(this.radioCarrierGain);
    this.radioCarrierGain.connect(this.radioGain);
    this.radioCarrierOsc.start();

    this.initialized = true;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Blend white and brown noise for organic surf/rain spectrum
      last = (last + 0.06 * white) / 1.06;
      data[i] = white * 0.45 + last * 1.45;
    }
    return buffer;
  }

  public applySettings(s: GameSettings): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(s.masterVolume / 100, now, 0.05);
    this.ambienceGain?.gain.setTargetAtTime(s.ambienceVolume / 100, now, 0.05);
    this.dialogueGain?.gain.setTargetAtTime(s.dialogueVolume / 100, now, 0.05);
  }

  public update(
    dt: number,
    time: number,
    outdoor: boolean,
    doorOpen: boolean,
    stormIntensity: number,
  ): number {
    if (!this.initialized || !this.ctx || !this.occlusionFilter) return this.currentCutoff;

    const now = this.ctx.currentTime;
    const targetCutoff = outdoor ? 16500 : doorOpen ? 4800 : 880;
    this.currentCutoff += (targetCutoff - this.currentCutoff) * Math.min(1, dt * 4.2);
    this.occlusionFilter.frequency.setTargetAtTime(this.currentCutoff, now, 0.04);

    if (this.oceanGain) {
      const base = outdoor ? 0.48 : doorOpen ? 0.36 : 0.25;
      this.oceanGain.gain.setTargetAtTime(base * (0.7 + stormIntensity * 0.5), now, 0.08);
    }
    if (this.rainGain) {
      const base = outdoor ? 0.3 : doorOpen ? 0.19 : 0.1;
      this.rainGain.gain.setTargetAtTime(base * (0.6 + stormIntensity * 0.7), now, 0.08);
    }

    if (time > this.nextGroanTime) {
      this.playHullGroan(stormIntensity);
      this.nextGroanTime = time + 11 + Math.random() * 14;
    }
    if (time > this.nextFoghornTime) {
      this.playFoghorn(outdoor ? 0.11 : 0.055);
      this.nextFoghornTime = time + 24 + Math.random() * 20;
    }

    return Math.round(this.currentCutoff);
  }

  public updateRadio(active: boolean, detuneNormalized: number, signalLock: number): void {
    if (!this.initialized || !this.ctx || !this.radioGain || !this.radioStaticGain || !this.radioCarrierOsc || !this.radioCarrierGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active) {
      this.radioGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    this.radioGain.gain.setTargetAtTime(0.85, now, 0.06);
    // Static drops as signal locks
    this.radioStaticGain.gain.setTargetAtTime(0.24 * (1 - signalLock * 0.72), now, 0.05);
    // Heterodyne beat frequency whistle
    const beatFreq = 320 + Math.abs(detuneNormalized) * 1900;
    this.radioCarrierOsc.frequency.setTargetAtTime(beatFreq, now, 0.03);
    const pulse = Math.sin(now * 6.0) > 0.25 ? 1 : 0.2;
    this.radioCarrierGain.gain.setTargetAtTime(0.035 + signalLock * 0.12 * pulse, now, 0.04);
  }

  public playFootstep(outdoor: boolean, sprint: boolean): void {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = outdoor ? 520 + Math.random() * 180 : 280 + Math.random() * 90;
    filter.Q.value = outdoor ? 1.8 : 2.6;

    const gain = this.ctx.createGain();
    const vol = sprint ? 0.17 : 0.1;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.12);
  }

  public playThunder(distanceMeters: number): void {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || !this.occlusionFilter) return;
    // Physical speed-of-sound delay (~343 m/s)
    const delay = Math.min(3.5, Math.max(0.25, distanceMeters / 343));
    const start = this.ctx.currentTime + delay;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, start);
    filter.frequency.exponentialRampToValueAtTime(65, start + 3.2);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.55, start + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 3.8);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.occlusionFilter);
    src.start(start, 0, 4.0);
  }

  public playFoghorn(volume = 0.08): void {
    if (!this.initialized || !this.ctx || !this.occlusionFilter) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(61.7, now);
    osc2.frequency.setValueAtTime(62.2, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 185;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.45);
    gain.gain.setValueAtTime(volume, now + 2.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 3.9);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.occlusionFilter);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 4.1);
    osc2.stop(now + 4.1);
  }

  public playHullGroan(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.ambienceGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(42 + Math.random() * 14, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 1.9);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 95;
    bp.Q.value = 7.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045 * (0.6 + intensity), now + 0.6);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.ambienceGain);
    osc.start(now);
    osc.stop(now + 2.3);
  }

  public playHatchCreak(opening: boolean): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(opening ? 140 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 260 : 95, now + 0.65);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 480;
    bp.Q.value = 9;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.72);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  public playTeaPour(): void {
    if (!this.initialized || !this.ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now);
    bp.frequency.linearRampToValueAtTime(1750, now + 1.4);
    bp.Q.value = 2.8;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.15);
    gain.gain.setValueAtTime(0.14, now + 1.1);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, 0, 1.6);
  }

  public playBeaconLock(): void {
    if (!this.initialized || !this.ctx || !this.dialogueGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.11, now + idx * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.55);
      osc.connect(g);
      g.connect(this.dialogueGain!);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.6);
    });
  }

  public playDialogueCue(isCallum: boolean): void {
    if (!this.initialized || !this.ctx || !this.dialogueGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isCallum ? 196 : 246.94, now);
    osc.frequency.exponentialRampToValueAtTime(isCallum ? 185 : 233.08, now + 0.14);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.dialogueGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playBreakerClunk(): void {
    if (!this.initialized || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }
}
