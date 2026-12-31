import { AmbientCueKind } from '../shared/multiplayerTypes';
import { DEFAULT_SETTINGS, GameSettings } from './settings';
import { JumpscareKind } from './jumpscareSystem';
import { DoorSpec } from './types';

const PA_ANNOUNCEMENTS: string[] = [
  'WARD 09 INTERCOM: Evening quiet hours are now in effect. Return to your assigned room.',
  'WARD 09 INTERCOM: Auxiliary generator pressure dropping in Sub-Level B1.',
  'WARD 09 INTERCOM: Dr. Mercer, please report to Treatment Room B immediately.',
  'WARD 09 INTERCOM: Corridor containment doors remain locked until morning shift.',
  'WARD 09 INTERCOM: Unscheduled movement detected near Observation Wing.',
  'WARD 09 INTERCOM: All visitors must sign out at Reception before 22:00.',
];

type BusName = 'ambience' | 'effects' | 'music';

/**
 * 100% Procedural Web Audio API 3D Spatial Sound Engine for WARD 09 (Stage 04).
 * - Separate Ambience, Effects, and Music mixer buses
 * - True Web Audio 3D PannerNode spatialization synced to camera listener
 * - Distant & approaching footsteps, heavy metal vs wood doors, electrical hum,
 *   distant hospital PA announcements, dark tension music bed, and match cues.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private ambienceLowpass: BiquadFilterNode | null = null;
  private effectsBus: GainNode | null = null;
  private musicBus: GainNode | null = null;

  private droneGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private musicBedGain: GainNode | null = null;
  private musicTensionGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private isMuted = false;
  private isPaused = false;
  private isStarted = false;
  private cueCooldown = 10.0;
  private paIndex = 0;

  private listenerX = 0;
  private listenerY = 1.65;
  private listenerZ = 9.0;
  private listenerYaw = 0;

  private heartbeatTimer = 0;
  private entityStepTimers = new Map<string, number>();
  private patientBreathTimer = 1.4;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupGraph();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private setupGraph(): void {
    if (!this.ctx || this.isStarted) return;
    this.isStarted = true;
    const ctx = this.ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0 : 0.78;
    this.masterGain.connect(ctx.destination);

    // Three separate user-controllable mixer buses (Ambience passes through smooth proximity lowpass)
    this.ambienceBus = ctx.createGain();
    this.ambienceBus.gain.value = this.settings.ambienceVolume;
    this.ambienceLowpass = ctx.createBiquadFilter();
    this.ambienceLowpass.type = 'lowpass';
    this.ambienceLowpass.frequency.value = 2400;
    this.ambienceLowpass.Q.value = 0.7;
    this.ambienceBus.connect(this.ambienceLowpass);
    this.ambienceLowpass.connect(this.masterGain);

    this.effectsBus = ctx.createGain();
    this.effectsBus.gain.value = this.settings.effectsVolume;
    this.effectsBus.connect(this.masterGain);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.settings.musicVolume;
    this.musicBus.connect(this.masterGain);

    // Pre-generate 2 seconds of warm brown-tinted noise buffer
    const sampleRate = ctx.sampleRate;
    const len = sampleRate * 2;
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.6;
    }
    this.noiseBuffer = buf;

    // 1. Ambient Hospital Room Drone (deep ventilation + low resonant beat) -> Ambience Bus
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.2;
    this.droneGain.connect(this.ambienceBus);

    const airSource = ctx.createBufferSource();
    airSource.buffer = buf;
    airSource.loop = true;
    const airFilter = ctx.createBiquadFilter();
    airFilter.type = 'lowpass';
    airFilter.frequency.value = 185;
    airSource.connect(airFilter);
    airFilter.connect(this.droneGain);
    airSource.start();

    const subOsc1 = ctx.createOscillator();
    subOsc1.type = 'sine';
    subOsc1.frequency.value = 46;
    const subOsc2 = ctx.createOscillator();
    subOsc2.type = 'triangle';
    subOsc2.frequency.value = 69.5;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.075;
    subOsc1.connect(subGain);
    subOsc2.connect(subGain);
    subGain.connect(this.droneGain);
    subOsc1.start();
    subOsc2.start();

    // 2. Electrical Fluorescent Ballast Hum (120Hz + 240Hz buzz) -> Ambience Bus
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0.03;
    this.humGain.connect(this.ambienceBus);

    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'bandpass';
    humFilter.frequency.value = 180;
    humFilter.Q.value = 2.8;
    humFilter.connect(this.humGain);

    const humOsc1 = ctx.createOscillator();
    humOsc1.type = 'sawtooth';
    humOsc1.frequency.value = 120;
    const humOsc2 = ctx.createOscillator();
    humOsc2.type = 'square';
    humOsc2.frequency.value = 240;
    const humSubGain = ctx.createGain();
    humSubGain.gain.value = 0.25;
    humOsc1.connect(humFilter);
    humOsc2.connect(humSubGain);
    humSubGain.connect(humFilter);
    humOsc1.start();
    humOsc2.start();

    // 3. Atmospheric Horror Music Bed & Dynamic Chase Tension Layer -> Music Bus
    this.musicBedGain = ctx.createGain();
    this.musicBedGain.gain.value = 0.085;
    this.musicBedGain.connect(this.musicBus);

    const musicLpf = ctx.createBiquadFilter();
    musicLpf.type = 'lowpass';
    musicLpf.frequency.value = 310;
    musicLpf.connect(this.musicBedGain);

    // Somber detuned minor drone (D2 + A2 + F2 slightly detuned)
    const padNotes = [73.42, 110.0, 87.31];
    padNotes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = idx === 2 ? -9 : idx === 1 ? 6 : 0;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.55 : 0.24;
      osc.connect(g);
      g.connect(musicLpf);
      osc.start();
    });

    // Dynamic chase tension layer (scales smoothly with dangerLevel)
    this.musicTensionGain = ctx.createGain();
    this.musicTensionGain.gain.value = 0.0001;
    this.musicTensionGain.connect(this.musicBus);

    const tensionFilter = ctx.createBiquadFilter();
    tensionFilter.type = 'bandpass';
    tensionFilter.frequency.value = 240;
    tensionFilter.Q.value = 2.4;
    tensionFilter.connect(this.musicTensionGain);

    const tenOsc1 = ctx.createOscillator();
    tenOsc1.type = 'sawtooth';
    tenOsc1.frequency.value = 55.0; // A1
    const tenOsc2 = ctx.createOscillator();
    tenOsc2.type = 'sawtooth';
    tenOsc2.frequency.value = 58.27; // Bb1 dissonant minor second
    tenOsc1.connect(tensionFilter);
    tenOsc2.connect(tensionFilter);
    tenOsc1.start();
    tenOsc2.start();

    this.syncMixerGains();
  }

  public applySettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.syncMixerGains();
  }

  private syncMixerGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(this.settings.ambienceVolume, now, 0.06);
    }
    if (this.effectsBus) {
      this.effectsBus.gain.setTargetAtTime(this.settings.effectsVolume, now, 0.06);
    }
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(this.settings.musicVolume, now, 0.06);
    }
    this.syncMasterGain();
  }

  private getBus(bus: BusName): AudioNode | null {
    if (bus === 'ambience') return this.ambienceBus ?? this.masterGain;
    if (bus === 'music') return this.musicBus ?? this.masterGain;
    return this.effectsBus ?? this.masterGain;
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.syncMasterGain();
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    this.syncMasterGain();
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.isMuted || this.isPaused ? 0 : 0.78;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.06);
  }

  /**
   * Synchronizes the Web Audio 3D AudioListener position and orientation with the Three.js camera.
   */
  public updateListener(
    x: number,
    y: number,
    z: number,
    fwdX: number,
    fwdY: number,
    fwdZ: number,
    upX: number,
    upY: number,
    upZ: number,
    yaw: number,
  ): void {
    this.listenerX = x;
    this.listenerY = y;
    this.listenerZ = z;
    this.listenerYaw = yaw;

    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const now = this.ctx.currentTime;

    if (listener.positionX) {
      listener.positionX.setTargetAtTime(x, now, 0.02);
      listener.positionY.setTargetAtTime(y, now, 0.02);
      listener.positionZ.setTargetAtTime(z, now, 0.02);
    } else if (typeof listener.setPosition === 'function') {
      listener.setPosition(x, y, z);
    }

    if (listener.forwardX) {
      listener.forwardX.setTargetAtTime(fwdX, now, 0.02);
      listener.forwardY.setTargetAtTime(fwdY, now, 0.02);
      listener.forwardZ.setTargetAtTime(fwdZ, now, 0.02);
      listener.upX.setTargetAtTime(upX, now, 0.02);
      listener.upY.setTargetAtTime(upY, now, 0.02);
      listener.upZ.setTargetAtTime(upZ, now, 0.02);
    } else if (typeof listener.setOrientation === 'function') {
      listener.setOrientation(fwdX, fwdY, fwdZ, upX, upY, upZ);
    }
  }

  private computeStereoPan(
    listenerX: number,
    listenerZ: number,
    listenerYaw: number,
    srcX: number,
    srcZ: number,
  ): number {
    const dx = srcX - listenerX;
    const dz = srcZ - listenerZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return 0;
    const rightX = Math.cos(listenerYaw);
    const rightZ = -Math.sin(listenerYaw);
    const pan = (dx * rightX + dz * rightZ) / dist;
    return Math.max(-0.92, Math.min(0.92, pan));
  }

  /**
   * Creates a true 3D spatialized PannerNode connected to the chosen audio bus,
   * falling back safely to StereoPannerNode on older engines.
   */
  private createSpatialNode(
    srcX: number,
    srcY: number,
    srcZ: number,
    refDistance: number,
    maxDistance: number,
    bus: BusName,
  ): AudioNode {
    const dest = this.getBus(bus);
    if (!this.ctx || !dest) {
      throw new Error('AudioContext not ready');
    }

    if (typeof this.ctx.createPanner === 'function') {
      const panner = this.ctx.createPanner();
      panner.panningModel = 'equalpower';
      panner.distanceModel = 'inverse';
      panner.refDistance = refDistance;
      panner.maxDistance = maxDistance;
      panner.rolloffFactor = 1.35;
      panner.positionX.value = srcX;
      panner.positionY.value = srcY;
      panner.positionZ.value = srcZ;
      panner.connect(dest);
      return panner;
    }

    if (typeof this.ctx.createStereoPanner === 'function') {
      const sp = this.ctx.createStereoPanner();
      sp.pan.value = this.computeStereoPan(
        this.listenerX,
        this.listenerZ,
        this.listenerYaw,
        srcX,
        srcZ,
      );
      sp.connect(dest);
      return sp;
    }

    return dest;
  }

  private createStereoPanner(panValue: number, bus: BusName): AudioNode {
    const dest = this.getBus(bus);
    if (!this.ctx || !dest) {
      throw new Error('AudioContext not ready');
    }
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.9, Math.min(0.9, panValue));
      panner.connect(dest);
      return panner;
    }
    return dest;
  }

  /**
   * Modulates electrical hum, ambient drone, and adaptive music tension every frame.
   */
  public update(
    dt: number,
    lightProximity: number,
    flickerDrop: boolean,
    isBasement: boolean,
    isHiding: boolean,
    powerState: 'normal' | 'surge' | 'blackout' = 'normal',
    dangerLevel = 0,
    isGhost = false,
    ambientLowpassHz = 2400,
  ): void {
    if (!this.ctx || !this.humGain || !this.droneGain || this.isPaused || this.isMuted) return;

    const now = this.ctx.currentTime;
    const hideMuffle = isHiding ? 0.55 : 1.0;
    const humScale = powerState === 'blackout' ? 0.0 : powerState === 'surge' ? 1.85 : 1.0;
    const targetHum = (0.015 + lightProximity * 0.052) * hideMuffle * humScale;
    this.humGain.gain.setTargetAtTime(targetHum, now, 0.12);

    const blackoutDroneBoost = powerState === 'blackout' ? 1.25 : 1.0;
    const targetDrone = (isBasement ? 0.28 : 0.18) * hideMuffle * blackoutDroneBoost;
    this.droneGain.gain.setTargetAtTime(targetDrone, now, 0.25);

    // Stage 06: Smooth proximity acoustic muffling (never snaps or clips)
    if (this.ambienceLowpass) {
      const targetHz = isGhost
        ? 1450
        : isHiding
          ? Math.min(900, ambientLowpassHz)
          : Math.max(420, Math.min(2600, ambientLowpassHz));
      this.ambienceLowpass.frequency.setTargetAtTime(targetHz, now, 0.28);
    }

    // Dynamic music tension & ghost spectral hush
    if (this.musicBedGain && this.musicTensionGain) {
      const bedTarget = isGhost ? 0.055 : powerState === 'blackout' ? 0.11 : 0.085;
      const tensionScale = this.settings.reducedIntensity ? 0.55 : 1.0;
      const tensionTarget = isGhost ? 0.0001 : Math.max(0.0001, dangerLevel * 0.14 * tensionScale);
      this.musicBedGain.gain.setTargetAtTime(bedTarget, now, 0.4);
      this.musicTensionGain.gain.setTargetAtTime(tensionTarget, now, 0.22);
    }

    if (flickerDrop && powerState !== 'blackout') {
      this.playElectricalSpark();
    }

    this.cueCooldown -= dt;
    if (this.cueCooldown <= 0) {
      this.cueCooldown = 13 + Math.random() * 14;
      this.triggerRandomEnvironmentalCue(isBasement);
    }
  }

  private triggerRandomEnvironmentalCue(isBasement: boolean): void {
    const roll = Math.random();
    if (roll < 0.46) {
      this.playDistantFootsteps();
    } else if (roll < 0.76 || isBasement) {
      this.playDistantPipeClank();
    } else {
      this.playDistantDoorThud();
    }
  }

  private playDistantFootsteps(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const angle = (Math.random() - 0.5) * Math.PI * 1.6;
    const dist = 10 + Math.random() * 9;
    const sx = this.listenerX + Math.sin(this.listenerYaw + angle) * dist;
    const sz = this.listenerZ - Math.cos(this.listenerYaw + angle) * dist;
    const out = this.createSpatialNode(sx, this.listenerY, sz, 2.2, 26, 'ambience');
    const steps = 3 + Math.floor(Math.random() * 3);

    for (let i = 0; i < steps; i++) {
      const start = ctx.currentTime + i * (0.56 + Math.random() * 0.08);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 240 + Math.random() * 75;
      filter.Q.value = 1.9;

      const g = ctx.createGain();
      const vol = 0.26 * (1 - i * 0.1);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(Math.max(0.04, vol), start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);

      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start(start);
      src.stop(start + 0.25);
    }
  }

  private playDistantPipeClank(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const pan = (Math.random() - 0.5) * 1.6;
    const out = this.createStereoPanner(pan, 'ambience');

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = 190 + Math.random() * 140;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.72, now + 0.65);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.075, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);

    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  private playDistantDoorThud(): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.createStereoPanner((Math.random() - 0.5) * 1.5, 'ambience');

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 120;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    src.connect(lpf);
    lpf.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 0.45);
  }

  /**
   * Plays an eerie distant vintage hospital PA intercom chime + filtered static burst
   * from a speaker location in 3D space and returns the English-only announcement line.
   */
  public playHospitalAnnouncement(
    srcX: number,
    srcY: number,
    srcZ: number,
    overrideLine?: string,
  ): string {
    const line =
      overrideLine ?? PA_ANNOUNCEMENTS[this.paIndex % PA_ANNOUNCEMENTS.length];
    if (!overrideLine) {
      this.paIndex += 1;
    }

    if (!this.ctx || !this.noiseBuffer || this.isMuted || this.isPaused) {
      return line;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.createSpatialNode(srcX, srcY + 2.8, srcZ, 4.5, 34, 'ambience');

    // Classic hollow two-tone hospital PA chime (G4 -> Eb4) through narrow bandpass speaker filter
    const speakerFilter = ctx.createBiquadFilter();
    speakerFilter.type = 'bandpass';
    speakerFilter.frequency.value = 1350;
    speakerFilter.Q.value = 3.2;
    speakerFilter.connect(out);

    const tones = [
      { freq: 392.0, offset: 0, dur: 0.38 },
      { freq: 311.13, offset: 0.36, dur: 0.62 },
    ];
    for (const t of tones) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(t.freq, now + t.offset);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + t.offset);
      g.gain.exponentialRampToValueAtTime(0.16, now + t.offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t.offset + t.dur);
      osc.connect(g);
      g.connect(speakerFilter);
      osc.start(now + t.offset);
      osc.stop(now + t.offset + t.dur + 0.04);
    }

    // Brief muffled PA mic click & distant static hiss
    const staticStart = now + 1.05;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, staticStart);
    sg.gain.linearRampToValueAtTime(0.07, staticStart + 0.08);
    sg.gain.linearRampToValueAtTime(0.045, staticStart + 1.25);
    sg.gain.exponentialRampToValueAtTime(0.0001, staticStart + 1.7);
    src.connect(sg);
    sg.connect(speakerFilter);
    src.start(staticStart);
    src.stop(staticStart + 1.75);

    return line;
  }

  public playElectricalSpark(): void {
    const dest = this.getBus('ambience');
    if (!this.ctx || !this.noiseBuffer || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1600;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.055, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.11);
  }

  public playFootstep(weight: 'crouch' | 'walk' | 'sprint', isBasement: boolean): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !this.noiseBuffer || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.92 + Math.random() * 0.18;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = isBasement ? 290 + Math.random() * 70 : 480 + Math.random() * 120;
    filter.Q.value = 1.2;

    const vol = weight === 'sprint' ? 0.24 : weight === 'crouch' ? 0.065 : 0.14;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (isBasement ? 0.16 : 0.11));

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.18);
  }

  public playFlashlightClick(on: boolean): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1180 : 840, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 520 : 380, now + 0.032);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);

    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  /**
   * Spatialized door audio with distinct heavy steel vs hollow wood acoustics.
   */
  public playDoorSound(
    kind: 'open' | 'close' | 'locked' | 'unlock',
    style: DoorSpec['style'] = 'wood_hospital',
    pos?: { x: number; y: number; z: number },
  ): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = pos
      ? this.createSpatialNode(pos.x, pos.y + 1.1, pos.z, 1.8, 18, 'effects')
      : dest;
    const isHeavyMetal = style === 'steel_heavy' || style === 'storage_metal';

    if (kind === 'locked') {
      // Double latch rattle (deeper metallic clang for heavy doors)
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.095;
        const osc = ctx.createOscillator();
        osc.type = isHeavyMetal ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(isHeavyMetal ? 220 - i * 35 : 350 - i * 40, t);
        osc.frequency.exponentialRampToValueAtTime(isHeavyMetal ? 92 : 165, t + 0.075);
        const g = ctx.createGain();
        g.gain.setValueAtTime(isHeavyMetal ? 0.16 : 0.14, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.1);
      }
      return;
    }

    if (kind === 'unlock') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isHeavyMetal ? 740 : 920, now);
      osc.frequency.setValueAtTime(isHeavyMetal ? 1120 : 1280, now + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.19);
      return;
    }

    // Hinge creak + distinct heavy metal scrape / latch thud
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isHeavyMetal ? 320 : 480;
    bp.Q.value = isHeavyMetal ? 6.5 : 4.8;

    osc.frequency.setValueAtTime(
      kind === 'open' ? (isHeavyMetal ? 98 : 150) : isHeavyMetal ? 162 : 215,
      now,
    );
    osc.frequency.linearRampToValueAtTime(
      kind === 'open' ? (isHeavyMetal ? 178 : 240) : isHeavyMetal ? 82 : 128,
      now + (isHeavyMetal ? 0.44 : 0.34),
    );

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(isHeavyMetal ? 0.115 : 0.085, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (isHeavyMetal ? 0.48 : 0.38));

    osc.connect(bp);
    bp.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.52);

    // Metallic closing slam resonance on heavy steel doors
    if (isHeavyMetal && kind === 'close' && this.noiseBuffer) {
      const slamT = now + 0.24;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 260;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, slamT);
      sg.gain.exponentialRampToValueAtTime(0.22, slamT + 0.015);
      sg.gain.exponentialRampToValueAtTime(0.0001, slamT + 0.26);
      src.connect(lpf);
      lpf.connect(sg);
      sg.connect(out);
      src.start(slamT);
      src.stop(slamT + 0.29);
    }
  }

  public playLockerSound(entering: boolean): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(entering ? 240 : 170, now);
    osc.frequency.exponentialRampToValueAtTime(entering ? 95 : 250, now + 0.24);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 580;
    filter.Q.value = 3.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(filter);
    filter.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playPickupSound(kind: 'key' | 'battery' | 'note'): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (kind === 'note' && this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 950;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      src.connect(hp);
      hp.connect(g);
      g.connect(dest);
      src.start(now);
      src.stop(now + 0.18);
      return;
    }

    const osc = ctx.createOscillator();
    osc.type = kind === 'key' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(kind === 'key' ? 1420 : 540, now);
    osc.frequency.exponentialRampToValueAtTime(kind === 'key' ? 1960 : 780, now + 0.12);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Drives proximity terror heartbeat when an instance of THE PATIENT is close.
   */
  public updateThreatProximity(dt: number, nearestPatientDist: number, isChased: boolean): void {
    if (!this.ctx || !this.masterGain || this.isMuted || this.isPaused) return;
    if (nearestPatientDist > 13.5) {
      this.heartbeatTimer = 0.2;
      return;
    }

    const closeness = Math.max(0, Math.min(1, 1 - nearestPatientDist / 13.5));
    const interval = isChased ? 0.42 + (1 - closeness) * 0.24 : 0.62 + (1 - closeness) * 0.45;
    this.heartbeatTimer -= dt;

    if (this.heartbeatTimer <= 0) {
      this.heartbeatTimer = interval;
      const intensityScale = this.settings.reducedIntensity ? 0.65 : 1.0;
      this.playHeartbeat((0.06 + closeness * (isChased ? 0.22 : 0.12)) * intensityScale);
    }
  }

  /**
   * Plays 3D-spatialized distance-attenuated directional enemy footsteps, close rasping breath,
   * and distance-based remote survivor footsteps using Web Audio PannerNode.
   */
  public updateSpatialEntities(
    dt: number,
    listenerX: number,
    listenerY: number,
    listenerZ: number,
    _listenerYaw: number,
    patients: Array<{ id: string; x: number; y: number; z: number; speed: number; state: string }>,
    remotePlayers: Array<{
      id: string;
      x: number;
      y: number;
      z: number;
      alive: boolean;
      isGhost: boolean;
      isHiding: boolean;
      anim: string;
    }>,
  ): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.isMuted || this.isPaused) return;

    let closestPatient: { x: number; y: number; z: number; dist: number; chasing: boolean } | null =
      null;
    const activeIds = new Set<string>();

    // 1. Directional 3D audio for every active instance of THE PATIENT
    for (const pt of patients) {
      activeIds.add(pt.id);
      const dist =
        Math.hypot(pt.x - listenerX, pt.z - listenerZ) + Math.abs(pt.y - listenerY) * 2.2;
      if (dist < 12.0 && (!closestPatient || dist < closestPatient.dist)) {
        closestPatient = { x: pt.x, y: pt.y, z: pt.z, dist, chasing: pt.state === 'chase' };
      }

      if (dist > 22 || pt.speed < 0.28) continue;
      const prev = (this.entityStepTimers.get(pt.id) ?? 0.25) - dt;
      if (prev <= 0) {
        const cadence = pt.state === 'chase' ? 0.34 : 0.62;
        this.entityStepTimers.set(pt.id, cadence + Math.random() * 0.08);
        const closeness = Math.max(0, Math.min(1, 1 - dist / 22));
        this.playSpatialStep(
          pt.x,
          pt.y,
          pt.z,
          pt.state === 'chase' ? 0.42 : 0.26,
          closeness,
          true,
        );
        // Stage 06: Subtle directional dragging/shuffling sound on alternating steps when close
        if (dist < 14 && Math.random() < 0.48) {
          this.playPatientDrag3D(pt.x, pt.y + 0.1, pt.z, 0.12 + closeness * 0.14);
        }
      } else {
        this.entityStepTimers.set(pt.id, prev);
      }
    }

    // Close directional rasping breath from the nearest Patient
    if (closestPatient) {
      this.patientBreathTimer -= dt;
      if (this.patientBreathTimer <= 0) {
        const proximityFactor = Math.max(0, Math.min(1, 1 - closestPatient.dist / 12));
        this.patientBreathTimer = closestPatient.chasing
          ? 1.05 + (1 - proximityFactor) * 0.45 + Math.random() * 0.35
          : 1.85 + (1 - proximityFactor) * 1.15 + Math.random() * 0.7;
        this.playPatientRasp3D(
          closestPatient.x,
          closestPatient.y + 1.65,
          closestPatient.z,
          closestPatient.chasing ? 0.34 : 0.16 + proximityFactor * 0.14,
        );
      }
    }

    // 2. Distance-based 3D footsteps for living remote survivors
    for (const pl of remotePlayers) {
      if (!pl.alive || pl.isGhost || pl.isHiding) continue;
      if (pl.anim !== 'walk' && pl.anim !== 'sprint' && pl.anim !== 'crouch') continue;
      const key = `pl_${pl.id}`;
      activeIds.add(key);

      const maxDist = pl.anim === 'sprint' ? 19 : pl.anim === 'walk' ? 13 : 6.0;
      const dist =
        Math.hypot(pl.x - listenerX, pl.z - listenerZ) + Math.abs(pl.y - listenerY) * 2.0;
      if (dist > maxDist) continue;

      const prev = (this.entityStepTimers.get(key) ?? 0.2) - dt;
      if (prev <= 0) {
        const cadence = pl.anim === 'sprint' ? 0.36 : pl.anim === 'walk' ? 0.54 : 0.72;
        this.entityStepTimers.set(key, cadence);
        const closeness = Math.max(0, Math.min(1, 1 - dist / maxDist));
        const baseVol = pl.anim === 'sprint' ? 0.32 : pl.anim === 'walk' ? 0.2 : 0.09;
        this.playSpatialStep(pl.x, pl.y, pl.z, baseVol, closeness, false);
      } else {
        this.entityStepTimers.set(key, prev);
      }
    }

    if (this.entityStepTimers.size > 24) {
      for (const k of this.entityStepTimers.keys()) {
        if (!activeIds.has(k)) this.entityStepTimers.delete(k);
      }
    }
  }

  private playSpatialStep(
    x: number,
    y: number,
    z: number,
    volume: number,
    closeness: number,
    heavyPatient: boolean,
  ): void {
    if (!this.ctx || !this.noiseBuffer || volume < 0.005) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.createSpatialNode(x, y + 0.15, z, 2.2, 24, 'effects');

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = heavyPatient ? 0.7 + Math.random() * 0.16 : 0.95 + Math.random() * 0.2;

    // Distant steps sound hollow & muffled; approaching steps sound sharper and heavier
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq = heavyPatient ? 185 + closeness * 115 : 320 + closeness * 240;
    filter.frequency.value = baseFreq + Math.random() * 50;
    filter.Q.value = heavyPatient ? 1.5 : 1.3;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(Math.min(0.45, volume), now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (heavyPatient ? 0.2 : 0.13));

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 0.24);
  }

  private playPatientRasp3D(x: number, y: number, z: number, volume: number): void {
    if (!this.ctx || !this.noiseBuffer || volume < 0.005) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.createSpatialNode(x, y, z, 1.8, 14, 'effects');

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(640, now);
    bp.frequency.linearRampToValueAtTime(360, now + 0.44);
    bp.Q.value = 4.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.min(0.32, volume), now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 0.54);
  }

  /**
   * Stage 06: Subtle directional shoe-scrape / hospital gown dragging texture when THE PATIENT moves nearby.
   */
  private playPatientDrag3D(x: number, y: number, z: number, volume: number): void {
    if (!this.ctx || !this.noiseBuffer || volume < 0.005) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.createSpatialNode(x, y, z, 1.8, 15, 'effects');

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.65 + Math.random() * 0.18;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.linearRampToValueAtTime(260, now + 0.26);
    bp.Q.value = 2.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.min(0.24, volume), now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 0.33);
  }

  /**
   * Stage 06: Restrained distant hospital containment alarm klaxon pulse (synchronised match event).
   */
  public playHospitalAlarmPulse(reducedIntensity = false): void {
    const dest = this.getBus('ambience');
    if (!this.ctx || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = reducedIntensity || this.settings.reducedIntensity ? 0.5 : 1.0;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.linearRampToValueAtTime(349.23, now + 0.65);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 780;
    bp.Q.value = 2.8;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.085 * scale, now + 0.08);
    g.gain.linearRampToValueAtTime(0.065 * scale, now + 0.52);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    osc.connect(bp);
    bp.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.76);
  }

  /**
   * Stage 06: Heavy electromagnetic bolt engagement sound for temporary containment door locks.
   */
  public playContainmentLockSound(): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.22);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.19, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  /**
   * Stage 06: Client-local psychological perception phantom audio cue (subtle, never harsh).
   */
  public playPerceptionCue(
    kind: 'false_footsteps' | 'unusual_sound',
    x: number,
    y: number,
    z: number,
    reducedIntensity = false,
  ): void {
    if (!this.ctx || !this.noiseBuffer || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = reducedIntensity || this.settings.reducedIntensity ? 0.5 : 1.0;
    const out = this.createSpatialNode(x, y + 1.2, z, 2.5, 24, 'ambience');

    if (kind === 'false_footsteps') {
      for (let i = 0; i < 3; i++) {
        const t = now + i * (0.48 + Math.random() * 0.06);
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 260 + i * 25;
        bp.Q.value = 2.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16 * scale * (1 - i * 0.18), t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
        src.connect(bp);
        bp.connect(g);
        g.connect(out);
        src.start(t);
        src.stop(t + 0.22);
      }
      return;
    }

    // Subtle hollow metallic scrape / breathing echo
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.frequency.linearRampToValueAtTime(490, now + 0.78);
    bp.Q.value = 6.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11 * scale, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 0.9);
  }

  public playPowerEventSound(state: 'surge' | 'blackout' | 'normal'): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (state === 'blackout') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.95);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(620, now);
      lpf.frequency.exponentialRampToValueAtTime(90, now + 0.95);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.24, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 1.05);
      this.playElectricalSpark();
      return;
    }

    if (state === 'surge') {
      this.playElectricalSpark();
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.linearRampToValueAtTime(245, now + 0.16);
      osc.frequency.linearRampToValueAtTime(112, now + 0.34);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.11, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.38);
      return;
    }

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.exponentialRampToValueAtTime(124, now + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  public playSpatialAmbientCue(
    kind: AmbientCueKind,
    _listenerX: number,
    _listenerZ: number,
    _listenerYaw: number,
    srcX: number,
    srcZ: number,
    srcY = 1.4,
  ): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = this.createSpatialNode(srcX, srcY, srcZ, 3.5, 34, 'ambience');

    if (kind === 'distant_scream') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.95);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(880, now);
      bp.frequency.linearRampToValueAtTime(520, now + 0.95);
      bp.Q.value = 5.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
      osc.connect(bp);
      bp.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 1.1);
      return;
    }

    if (kind === 'breaker_arc') {
      for (let i = 0; i < 3; i++) {
        const t = now + i * 0.08;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1850;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.18, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
        src.connect(hp);
        hp.connect(g);
        g.connect(out);
        src.start(t);
        src.stop(t + 0.08);
      }
      return;
    }

    if (kind === 'heavy_drag') {
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.52;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 230 + i * 18;
        bp.Q.value = 1.9;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        src.connect(bp);
        bp.connect(g);
        g.connect(out);
        src.start(t);
        src.stop(t + 0.31);
      }
      return;
    }

    if (kind === 'pipe_clang') {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(148, now + 0.72);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.22, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.82);
      return;
    }

    if (kind === 'radio_static') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750, now);
      bp.frequency.linearRampToValueAtTime(1120, now + 0.55);
      bp.Q.value = 3.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(now);
      src.stop(now + 0.66);
      return;
    }

    // whisper_corridor
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1320, now);
    bp.frequency.linearRampToValueAtTime(760, now + 0.72);
    bp.Q.value = 5.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.76);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 0.8);
  }

  /**
   * Controlled, non-graphic atmospheric jumpscare audio cues positioned in 3D space.
   */
  public playJumpscareCue(
    kind: JumpscareKind,
    x: number,
    y: number,
    z: number,
    reducedIntensity: boolean,
  ): void {
    if (!this.ctx || !this.noiseBuffer || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = reducedIntensity ? 0.5 : 1.0;
    const out = this.createSpatialNode(x, y + 1.5, z, 2.5, 24, 'effects');

    if (kind === 'power_drop_sound') {
      // Initial circuit drop thump; delayed sound calls playJumpscareDelayedSound
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.55);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.2 * scale, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.64);
      return;
    }

    if (kind === 'window_silhouette') {
      // Soft eerie glass tap + scraping whisper
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.14 * scale, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.25);
      return;
    }

    // Subtle tense violin-like bowed screech + sub swell (restrained, never earsplitting)
    const freqs = kind === 'brief_patient_flash' ? [92, 277, 293] : [82, 233];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.linearRampToValueAtTime(f * 0.91, now + 0.72);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(kind === 'brief_patient_flash' ? 1150 : 780, now);
      lpf.frequency.exponentialRampToValueAtTime(190, now + 0.72);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.095 * scale, now + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.82);
    }
  }

  public playJumpscareDelayedSound(x: number, y: number, z: number, reducedIntensity: boolean): void {
    if (!this.ctx || !this.noiseBuffer || this.isMuted || this.isPaused) return;
    const scale = reducedIntensity ? 0.55 : 1.0;
    this.playSpatialStep(x, y, z, 0.34 * scale, 0.6, true);
    this.playPatientRasp3D(x, y + 1.5, z, 0.22 * scale);
  }

  public playCountdownTick(finalGo: boolean): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !dest || this.isMuted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(finalGo ? 880 : 520, now);
    if (finalGo) {
      osc.frequency.setValueAtTime(660, now + 0.09);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(finalGo ? 0.16 : 0.11, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (finalGo ? 0.32 : 0.16));
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + (finalGo ? 0.35 : 0.18));
  }

  public playSpawnAwakenCue(): void {
    const dest = this.getBus('music');
    if (!this.ctx || !dest || this.isMuted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(58, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.85);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 1.1);
  }

  public playChaseTransitionSting(): void {
    const dest = this.getBus('music');
    if (!this.ctx || !dest || this.isMuted || this.isPaused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = this.settings.reducedIntensity ? 0.55 : 1.0;

    const freqs = [110, 116.54, 220];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.06, now + 0.45);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(850, now);
      lpf.frequency.exponentialRampToValueAtTime(240, now + 0.55);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.095 * scale, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.66);
    }
  }

  public playGhostTransitionCue(): void {
    const dest = this.getBus('music');
    if (!this.ctx || !dest || this.isMuted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 1.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 1.5);
  }

  public playVictoryCue(): void {
    const dest = this.getBus('music');
    if (!this.ctx || !dest || this.isMuted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Somber resolved hospital relief chord (D3 -> A3 -> F#4)
    const notes = [146.83, 220.0, 293.66];
    notes.forEach((freq, i) => {
      const t = now + i * 0.14;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 1.55);
    });
  }

  public playDefeatCue(): void {
    const dest = this.getBus('music');
    if (!this.ctx || !dest || this.isMuted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [146.83, 138.59, 110.0];
    notes.forEach((freq, i) => {
      const t = now + i * 0.18;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, t + 1.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 1.3);
    });
  }

  private playHeartbeat(volume: number): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !dest) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const beats = [0, 0.14];
    for (let i = 0; i < beats.length; i++) {
      const t = now + beats[i];
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 64 : 52, t);
      osc.frequency.exponentialRampToValueAtTime(30, t + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volume * (i === 0 ? 1 : 0.68), t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }

  public playEliminationSting(): void {
    const dest = this.getBus('effects');
    if (!this.ctx || !dest || this.isMuted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = this.settings.reducedIntensity ? 0.6 : 1.0;

    const freqs = [110, 116.5, 233, 311];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.68, now + 0.95);
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(1400, now);
      lpf.frequency.exponentialRampToValueAtTime(180, now + 0.95);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.11 * scale, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.0);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 1.05);
    }
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
