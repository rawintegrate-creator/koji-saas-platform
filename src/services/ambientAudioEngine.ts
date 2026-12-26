/**
 * Singleton In-Store Ambience & Music Player Engine (KOJILISTEN™ for all KOJI tenants).
 * Supports:
 *  1. Direct HTTP/HTTPS MP3/OGG/WAV/stream URLs via HTML5 Audio.
 *  2. Zero-copyright built-in Web Audio API procedural soundscapes (Cafe Lo-Fi,
 *     Rainy Window, Morning Acoustic Rhodes, Evening Velvet Jazz) that play
 *     immediately offline without external commercial music subscriptions.
 * Persists across module navigation inside KojiSaasShell.
 */

export function extractYouTubeVideoId(audioUrl?: string | null): string | null {
  if (!audioUrl) return null;
  const trimmed = audioUrl.trim();
  if (trimmed.startsWith('ytmusic:')) {
    const id = trimmed.slice('ytmusic:'.length).trim();
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
  }
  const m = trimmed.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}

export interface StoreTrack {
  id: string;
  playlist_id: string;
  title: string;
  artist: string;
  source_type: 'stream_url' | 'ambient_synth';
  audio_url: string;
  synth_preset: string;
  artwork_url?: string;
}

export interface PlayerState {
  playing: boolean;
  track: StoreTrack | null;
  volume: number;
  error: string | null;
  ytVideoId: string | null;
}

type Listener = (state: PlayerState) => void;

const CHORD_PROGRESSIONS: Record<string, number[][]> = {
  morning_breeze: [
    [261.63, 329.63, 392.0, 493.88], // Cmaj7
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 392.0],  // G6
  ],
  lofi_cafe: [
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [196.0, 246.94, 293.66, 349.23], // G7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [164.81, 196.0, 246.94, 293.66], // Em7
  ],
  rainy_cafe: [
    [174.61, 207.65, 261.63, 311.13], // Fm7
    [155.56, 196.0, 233.08, 293.66],  // Ebmaj7
    [138.59, 174.61, 207.65, 261.63], // Dbmaj7
    [130.81, 155.56, 196.0, 233.08],  // Cm7
  ],
  evening_jazz: [
    [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
    [196.0, 246.94, 293.66, 349.23, 440.0],  // G13
    [130.81, 164.81, 196.0, 246.94, 293.66], // Cmaj9
    [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
  ],
};

class StoreMusicEngine {
  private audio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private synthTimer: number | null = null;
  private noiseNode: AudioNode | null = null;
  private listeners = new Set<Listener>();
  private state: PlayerState = {
    playing: false,
    track: null,
    volume: 0.55,
    error: null,
    ytVideoId: null,
  };

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn({ ...this.state });
    return () => this.listeners.delete(fn);
  }

  getState(): PlayerState {
    return { ...this.state };
  }

  private emit() {
    const snap = { ...this.state };
    this.listeners.forEach((fn) => fn(snap));
  }

  private stopSynth() {
    if (this.synthTimer !== null) {
      window.clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
    if (this.noiseNode) {
      try {
        this.noiseNode.disconnect();
      } catch {
        // ignore
      }
      this.noiseNode = null;
    }
  }

  private startSynth(preset: string) {
    this.stopSynth();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.state.error = 'Web Audio API is unavailable in this browser.';
      this.emit();
      return;
    }
    if (!this.audioCtx) {
      this.audioCtx = new AudioCtx();
      this.masterGain = this.audioCtx.createGain();
      this.masterGain.gain.value = this.state.volume * 0.28;
      this.masterGain.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }

    const ctx = this.audioCtx;
    const master = this.masterGain!;

    // Soft filtered rain/vinyl ambience layer for rainy_cafe & lofi_cafe
    if (preset === 'rainy_cafe' || preset === 'lofi_cafe') {
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 0.6;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = preset === 'rainy_cafe' ? 900 : 520;
      const nGain = ctx.createGain();
      nGain.gain.value = preset === 'rainy_cafe' ? 0.16 : 0.06;
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(master);
      noise.start();
      this.noiseNode = nGain;
    }

    const chords = CHORD_PROGRESSIONS[preset] || CHORD_PROGRESSIONS.lofi_cafe;
    let step = 0;

    const triggerChord = () => {
      if (!this.audioCtx || !this.masterGain) return;
      const now = this.audioCtx.currentTime;
      const chord = chords[step % chords.length];
      step++;

      chord.forEach((freq, idx) => {
        const osc = this.audioCtx!.createOscillator();
        const gain = this.audioCtx!.createGain();
        const filter = this.audioCtx!.createBiquadFilter();
        osc.type = preset === 'morning_breeze' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        filter.type = 'lowpass';
        filter.frequency.value = 1200;

        gain.gain.setValueAtTime(0.0001, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.16 / chord.length, now + idx * 0.06 + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 3.7);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain!);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 3.85);
      });
    };

    triggerChord();
    this.synthTimer = window.setInterval(triggerChord, 4000);
  }

  play(track: StoreTrack) {
    this.stop();
    this.state.track = track;
    this.state.error = null;

    const ytId = extractYouTubeVideoId(track.audio_url);
    if (ytId) {
      this.state.ytVideoId = ytId;
      this.state.playing = true;
      this.emit();
      return;
    }

    this.state.ytVideoId = null;

    if (track.source_type === 'ambient_synth' || !track.audio_url) {
      this.state.playing = true;
      this.startSynth(track.synth_preset || 'lofi_cafe');
      this.emit();
      return;
    }

    if (!this.audio) {
      this.audio = new Audio();
      this.audio.crossOrigin = 'anonymous';
      this.audio.addEventListener('error', () => {
        this.state.playing = false;
        this.state.error = 'Audio URL could not be played. Check direct MP3/OGG/stream URL or switch to built-in ambience.';
        this.emit();
      });
    }
    this.audio.src = track.audio_url;
    this.audio.volume = this.state.volume;
    this.audio.loop = true;
    this.state.playing = true;
    this.emit();
    this.audio.play().catch((err) => {
      this.state.playing = false;
      this.state.error = err instanceof Error ? err.message : 'Autoplay blocked by browser; press Play again.';
      this.emit();
    });
  }

  toggle() {
    if (!this.state.track) return;
    if (this.state.playing) {
      this.pause();
    } else if (this.state.ytVideoId) {
      this.state.playing = true;
      this.emit();
    } else {
      this.play(this.state.track);
    }
  }

  pause() {
    this.stopSynth();
    if (this.audio) this.audio.pause();
    this.state.playing = false;
    this.emit();
  }

  stop() {
    this.stopSynth();
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    this.state.playing = false;
    this.state.ytVideoId = null;
    this.emit();
  }

  setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.state.volume = clamped;
    if (this.audio) this.audio.volume = clamped;
    if (this.masterGain) this.masterGain.gain.value = clamped * 0.28;
    this.emit();
  }
}

export const storeMusicEngine = new StoreMusicEngine();
