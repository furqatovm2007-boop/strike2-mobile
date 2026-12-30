import { Settings } from '../engine/Settings';
import { WEAPONS, weaponCategory, type WeaponId } from '../weapons/WeaponDefs';

/**
 * Procedural Web Audio synthesizer for realistic tactical gunshots,
 * footsteps, shell clinks, reloads, grenades, and UI clicks.
 */
class AudioEngineImpl {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const len = Math.floor(this.ctx.sampleRate * 1.5);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  private get gunshotGain() { return Settings.data.masterVolume * Settings.data.gunshotVolume; }
  private get footstepGain() { return Settings.data.masterVolume * Settings.data.footstepsVolume; }
  private get radioGain() { return Settings.data.masterVolume * Settings.data.radioVolume; }
  private get uiGain() { return Settings.data.uiSounds ? Settings.data.masterVolume * 0.5 : 0; }

  private noise(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', delay = 0) {
    if (!this.ctx || !this.noiseBuf || gain <= 0.001) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(freq, t);
    flt.Q.setValueAtTime(q, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt).connect(g).connect(this.ctx.destination);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private tone(f0: number, f1: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
    if (!this.ctx || gain <= 0.001) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  playShot(id: WeaponId, distScale = 1) {
    const v = this.gunshotGain * distScale;
    if (v <= 0.005) return;
    switch (id) {
      case 'ak47':
        this.noise(0.16, 860, 0.65, 0.48 * v, 'bandpass');
        this.noise(0.07, 2600, 0.9, 0.28 * v, 'highpass');
        this.tone(165, 44, 0.12, 0.42 * v, 'sawtooth');
        break;
      case 'm4a4':
        this.noise(0.13, 1250, 0.75, 0.42 * v, 'bandpass');
        this.noise(0.06, 3000, 0.9, 0.24 * v, 'highpass');
        this.tone(190, 52, 0.10, 0.34 * v, 'sawtooth');
        break;
      case 'm4a1s':
        this.noise(0.085, 2100, 1.3, 0.24 * v, 'bandpass');
        this.tone(310, 95, 0.06, 0.15 * v, 'triangle');
        break;
      case 'awp':
        this.noise(0.42, 520, 0.4, 0.68 * v, 'lowpass');
        this.noise(0.18, 1900, 0.7, 0.35 * v, 'bandpass');
        this.tone(125, 28, 0.32, 0.58 * v, 'sawtooth');
        this.tone(920, 620, 0.05, 0.1 * v, 'square', 0.44);
        this.tone(620, 1100, 0.05, 0.1 * v, 'square', 0.56);
        break;
      case 'deagle':
        this.noise(0.24, 780, 0.55, 0.52 * v, 'bandpass');
        this.tone(155, 38, 0.18, 0.45 * v, 'sawtooth');
        break;
      case 'usps':
        this.noise(0.07, 2400, 1.5, 0.2 * v, 'bandpass');
        this.tone(360, 115, 0.05, 0.12 * v, 'triangle');
        break;
      case 'knife':
        this.noise(0.11, 2400, 1.4, 0.22 * v, 'highpass');
        this.tone(420, 180, 0.08, 0.08 * v, 'sine');
        break;
      default:
        this.playShotByCategory(id, v);
    }
  }

  /** Synth profiles for the wider arsenal, picked by weapon category. */
  private playShotByCategory(id: WeaponId, v: number) {
    const d = WEAPONS[id];
    const cat = weaponCategory(id);
    if (id === 'zeus') {
      this.tone(2400, 900, 0.18, 0.16 * v, 'sawtooth');
      this.tone(3100, 1400, 0.16, 0.1 * v, 'square', 0.02);
      this.noise(0.2, 5200, 1.6, 0.18 * v, 'highpass');
      return;
    }
    if (d.silenced) {
      this.noise(0.08, 2200, 1.4, 0.22 * v, 'bandpass');
      this.tone(330, 105, 0.055, 0.14 * v, 'triangle');
      return;
    }
    switch (cat) {
      case 'shotgun':
        this.noise(0.32, 620, 0.5, 0.62 * v, 'lowpass');
        this.noise(0.12, 1800, 0.8, 0.34 * v, 'bandpass');
        this.tone(110, 34, 0.26, 0.5 * v, 'sawtooth');
        break;
      case 'sniper':
        this.noise(0.36, 560, 0.45, 0.6 * v, 'lowpass');
        this.noise(0.16, 2000, 0.7, 0.32 * v, 'bandpass');
        this.tone(130, 30, 0.28, 0.5 * v, 'sawtooth');
        break;
      case 'smg':
        this.noise(0.09, 1600, 0.9, 0.34 * v, 'bandpass');
        this.noise(0.05, 3200, 1.0, 0.18 * v, 'highpass');
        this.tone(240, 70, 0.07, 0.24 * v, 'sawtooth');
        break;
      case 'pistol':
        this.noise(0.12, 1300, 0.8, 0.36 * v, 'bandpass');
        this.tone(210, 60, 0.09, 0.3 * v, 'sawtooth');
        break;
      default: // rifles
        this.noise(0.14, 1000, 0.7, 0.44 * v, 'bandpass');
        this.noise(0.06, 2800, 0.9, 0.25 * v, 'highpass');
        this.tone(175, 48, 0.11, 0.38 * v, 'sawtooth');
    }
  }

  /** Smoke grenade pop + long hiss. */
  playSmokePop(distScale = 1) {
    const v = this.gunshotGain * distScale;
    this.noise(0.12, 900, 0.8, 0.3 * v, 'bandpass');
    this.noise(2.6, 3800, 0.6, 0.12 * v, 'highpass', 0.08);
  }

  playDryFire() {
    this.tone(1100, 700, 0.03, 0.12 * this.gunshotGain, 'square');
  }

  playReload() {
    const v = this.gunshotGain;
    this.tone(540, 360, 0.05, 0.14 * v, 'square', 0.05);
    this.noise(0.08, 1800, 1.4, 0.1 * v, 'bandpass', 0.35);
    this.tone(440, 820, 0.06, 0.16 * v, 'square', 0.75);
  }

  playEquip(isKnife = false) {
    const v = this.gunshotGain;
    if (isKnife) {
      this.noise(0.09, 3400, 2.2, 0.16 * v, 'bandpass');
      this.tone(1850, 2950, 0.07, 0.12 * v, 'sine', 0.02);
      this.tone(2400, 1900, 0.04, 0.09 * v, 'triangle', 0.22);
      return;
    }
    this.noise(0.06, 1700, 1.2, 0.09 * v, 'bandpass');
    this.tone(620, 880, 0.04, 0.08 * v, 'triangle', 0.04);
  }

  playKnifeHeavy() {
    const v = this.gunshotGain;
    this.noise(0.16, 1500, 1.0, 0.28 * v, 'bandpass');
    this.tone(280, 110, 0.13, 0.18 * v, 'triangle');
  }

  playKnifeInspect() {
    const v = this.gunshotGain * 0.65;
    this.tone(2200, 2800, 0.04, 0.1 * v, 'sine');
    this.noise(0.05, 3100, 2.0, 0.08 * v, 'highpass', 0.12);
  }

  playFootstep(loud: boolean) {
    const v = this.footstepGain * (loud ? 0.22 : 0.14);
    this.noise(0.06, 400 + Math.random() * 140, 1.1, v, 'lowpass');
    this.tone(120, 62, 0.045, v * 0.35, 'sine');
  }

  playSlide() {
    const v = this.footstepGain;
    this.noise(0.75, 900, 0.6, v * 0.34, 'bandpass');
    this.noise(0.5, 2600, 0.8, v * 0.1, 'bandpass', 0.04);
    this.tone(120, 60, 0.12, v * 0.2, 'sine');
  }

  playLand(impact: number) {
    const v = this.footstepGain * (0.14 + impact * 0.25);
    this.noise(0.09, 260, 0.8, v, 'lowpass');
    this.tone(95, 38, 0.09, v * 0.9, 'sine');
  }

  playHit(headshot: boolean) {
    const v = this.gunshotGain;
    if (headshot) {
      this.tone(1850, 1180, 0.09, 0.35 * v, 'triangle');
      this.tone(2700, 1700, 0.07, 0.24 * v, 'sine', 0.02);
      this.noise(0.06, 3600, 2.0, 0.25 * v, 'bandpass');
    } else {
      this.tone(420, 180, 0.05, 0.2 * v, 'triangle');
    }
  }

  playGrenadeBounce() {
    this.tone(980, 560, 0.045, 0.14 * this.gunshotGain, 'triangle');
  }

  playExplosion() {
    const v = this.gunshotGain;
    this.noise(0.75, 240, 0.45, 0.7 * v, 'lowpass');
    this.tone(95, 22, 0.58, 0.62 * v, 'sawtooth');
  }

  playFlashbang() {
    const v = this.gunshotGain;
    this.noise(0.25, 1600, 0.6, 0.45 * v, 'bandpass');
    this.tone(3350, 3250, 1.6, 0.2 * v, 'sine', 0.05);
  }

  playShellClink() {
    const v = this.gunshotGain * 0.09;
    const f = 3100 + Math.random() * 650;
    this.tone(f, f * 0.88, 0.038, v, 'sine');
    this.tone(f * 1.48, f * 1.35, 0.025, v * 0.6, 'triangle', 0.015);
  }

  /** Plays tactical radio squelch + spoken announcer callout. */
  playRadio(cue: 'bomb_planted' | 'bomb_defused' | 'ct_win' | 't_win' | 'round_start') {
    const v = this.radioGain;
    if (v <= 0.02) return;

    // Radio squelch-in + chirp
    this.noise(0.05, 2400, 2.2, 0.16 * v, 'bandpass', 0);
    this.tone(1320, 1680, 0.055, 0.1 * v, 'square', 0.02);

    const phrases: Record<typeof cue, string> = {
      bomb_planted: 'Bomb has been planted.',
      bomb_defused: 'Bomb has been defused.',
      ct_win: 'Counter-Terrorists win.',
      t_win: 'Terrorists win.',
      round_start: 'Lock and load. Move out!',
    };

    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(phrases[cue]);
        u.volume = Math.min(1, v);
        u.rate = 1.04;
        u.pitch = 0.88;
        window.speechSynthesis.speak(u);
      }
    } catch { /* ignore unsupported TTS */ }
  }

  /** Planted bomb beep; higher and sharper near the end. */
  playBombBeep(urgent: boolean) {
    this.tone(urgent ? 2300 : 1900, urgent ? 2300 : 1900, 0.07, 0.16, 'square');
  }

  playUiClick() {
    this.tone(880, 1240, 0.045, 0.14 * this.uiGain, 'triangle');
  }
}

export const AudioEngine = new AudioEngineImpl();
