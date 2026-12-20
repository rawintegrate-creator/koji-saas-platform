/**
 * Zero-dependency Web Audio API procedural soundscape for the 5D KOJI SPACE scene:
 * - Soft filtered Malang morning breeze
 * - Gentle warm cafe room tone
 * - Occasional distant morning bird chirps (when in Pagi mode)
 */
export class KojiAmbienceEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private breezeFilter: BiquadFilterNode | null = null;
  private birdTimer: number | null = null;
  private playing = false;
  private mood: 'morning' | 'dusk' | 'night' = 'morning';

  start(mood: 'morning' | 'dusk' | 'night') {
    this.mood = mood;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.001;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Soft pink-ish breeze buffer (3 seconds looping)
      const len = ctx.sampleRate * 3;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.02) * 0.35;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = mood === 'night' ? 320 : 520;
      filter.Q.value = 0.7;
      this.breezeFilter = filter;

      const breezeGain = ctx.createGain();
      breezeGain.gain.value = 0.24;

      // Subtle slow wind modulation
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.12;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 140;
      lfo.connect(lfoDepth);
      lfoDepth.connect(filter.frequency);
      lfo.start();

      noise.connect(filter);
      filter.connect(breezeGain);
      breezeGain.connect(master);
      noise.start();

      // Warm subtle lo-fi cafe drone (gentle major 7th chord whisper)
      const chordFreqs = [196, 246.94, 293.66, 369.99];
      for (const f of chordFreqs) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.011;
        osc.connect(g);
        g.connect(master);
        osc.start();
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (this.masterGain && this.ctx) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(0.45, this.ctx.currentTime, 0.35);
    }

    this.playing = true;
    this.scheduleBird();
  }

  setMood(mood: 'morning' | 'dusk' | 'night') {
    this.mood = mood;
    if (this.breezeFilter && this.ctx) {
      const targetFreq = mood === 'morning' ? 540 : mood === 'dusk' ? 400 : 280;
      this.breezeFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.6);
    }
  }

  setBreeze(level: number) {
    if (this.breezeFilter && this.ctx) {
      const base = this.mood === 'night' ? 240 : 380;
      this.breezeFilter.frequency.setTargetAtTime(base + level * 420, this.ctx.currentTime, 0.25);
    }
  }

  private scheduleBird() {
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
    }
    if (!this.playing) return;
    const delay = 3600 + Math.random() * 5200;
    this.birdTimer = window.setTimeout(() => {
      if (this.playing && this.mood !== 'night') {
        this.playChirp();
      }
      this.scheduleBird();
    }, delay);
  }

  private playChirp() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = this.mood === 'morning' ? 2 + Math.floor(Math.random() * 2) : 1;
    for (let i = 0; i < notes; i++) {
      const start = now + i * 0.16;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const base = 1850 + Math.random() * 750;
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * 1.28, start + 0.06);
      osc.frequency.exponentialRampToValueAtTime(base * 0.96, start + 0.13);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.032, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.16);
    }
  }

  stop() {
    this.playing = false;
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
    }
  }

  dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.breezeFilter = null;
    }
  }
}
