import { AUDIO } from './game/constants.js';

/** Tiny WebAudio synth for one-shot bleeps — no audio assets required. */

let context: AudioContext | null = null;
let muted = false;

export function setMuted(value: boolean): void {
  muted = value;
  if (muted) stopThruster();
}

export function toggleMuted(): boolean {
  setMuted(!muted);
  return muted;
}

function ensureContext(): AudioContext | null {
  if (muted) return null;
  try {
    if (!context) context = new AudioContext();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

interface ToneOptions {
  fromHz: number;
  toHz: number;
  durationMs: number;
  volume?: number;
  delayMs?: number;
}

function tone(type: OscillatorType, options: ToneOptions): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const start = ctx.currentTime + (options.delayMs ?? 0) / AUDIO.MS_PER_SECOND;
  const end = start + options.durationMs / AUDIO.MS_PER_SECOND;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(options.fromHz, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(AUDIO.MIN_FREQUENCY_HZ, options.toHz), end);
  gain.gain.setValueAtTime(options.volume ?? AUDIO.DEFAULT_TONE_VOLUME, start);
  gain.gain.exponentialRampToValueAtTime(AUDIO.FADE_FLOOR, end);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(end + AUDIO.OSC_STOP_SLACK_MS / AUDIO.MS_PER_SECOND);
}

function noiseBurst(durationMs: number, volume: number = AUDIO.DEFAULT_NOISE_VOLUME): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const length = Math.max(AUDIO.NOISE_FALLBACK_LENGTH, Math.floor((durationMs / AUDIO.MS_PER_SECOND) * ctx.sampleRate));
  const buffer = ctx.createBuffer(AUDIO.NOISE_CHANNELS, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(ctx.destination);
  source.start();
}

interface ThrusterHandle {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

let thruster: ThrusterHandle | null = null;

/** Continuous looping noise through a lowpass filter, while thrusting. */
export function startThruster(): void {
  if (thruster) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const length = Math.max(AUDIO.NOISE_FALLBACK_LENGTH, Math.floor(AUDIO.SFX.THRUSTER.bufferSeconds * ctx.sampleRate));
  const buffer = ctx.createBuffer(AUDIO.NOISE_CHANNELS, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = AUDIO.SFX.THRUSTER.filterCutoffHz;
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(AUDIO.SFX.THRUSTER.volume, now + AUDIO.SFX.THRUSTER.fadeMs / AUDIO.MS_PER_SECOND);
  source.connect(filter).connect(gain).connect(ctx.destination);
  source.start();
  thruster = { source, gain };
}

export function stopThruster(): void {
  if (!thruster) return;
  const { source, gain } = thruster;
  thruster = null;
  const ctx = context;
  if (!ctx) {
    source.stop();
    return;
  }
  const now = ctx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(0, now + AUDIO.SFX.THRUSTER.fadeMs / AUDIO.MS_PER_SECOND);
  source.stop(now + AUDIO.SFX.THRUSTER.fadeMs / AUDIO.MS_PER_SECOND + AUDIO.OSC_STOP_SLACK_MS / AUDIO.MS_PER_SECOND);
}

export const sfx = {
  laser: () => tone('square', AUDIO.SFX.LASER),
  explosion: () => noiseBurst(AUDIO.SFX.EXPLOSION.durationMs, AUDIO.SFX.EXPLOSION.volume),
  bigExplosion: () => { noiseBurst(AUDIO.SFX.BIG_EXPLOSION.durationMs, AUDIO.SFX.BIG_EXPLOSION.volume); tone('sawtooth', AUDIO.SFX.BIG_EXPLOSION_TONE); },
  bombExplosion: () => { noiseBurst(AUDIO.SFX.BOMB_EXPLOSION.durationMs, AUDIO.SFX.BOMB_EXPLOSION.volume); tone('sawtooth', AUDIO.SFX.BOMB_EXPLOSION); },
  hit: () => tone('sawtooth', AUDIO.SFX.HIT),
  powerup: () => { for (const note of AUDIO.SFX.POWERUP_NOTES) tone('square', note); },
  waveClear: () => { for (const note of AUDIO.SFX.WAVE_CLEAR_NOTES) tone('square', note); },
  /** Descending wah-wah for the googly asteroid. */
  sadTrombone: () => { for (const note of AUDIO.SFX.SAD_TROMBONE_NOTES) tone('sawtooth', note); },
  moo: () => tone('sawtooth', AUDIO.SFX.MOO),
};