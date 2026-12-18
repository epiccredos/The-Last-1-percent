/**
 * Fully synthesized audio (no files): ambient music loop + sound effects.
 * Everything is wrapped so a missing/blocked AudioContext never breaks the game.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let musicTimer: number | null = null;
let nextTime = 0;
let step = 0;

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const CHORDS = [
    { bass: 45, notes: [57, 60, 64, 67] },
    { bass: 41, notes: [53, 57, 60, 65] },
    { bass: 48, notes: [55, 60, 64, 67] },
    { bass: 43, notes: [50, 55, 59, 62] },
];
const ARP = [0, 2, 1, 3, 2, 3, 1, 2];
const STEP = 60 / 96 / 2;

export function unlock(): void {
    try {
        if (!ctx) {
            const AC = window.AudioContext || (window as any).webkitAudioContext;
            if (!AC) return;
            ctx = new AC();
            master = ctx.createGain();
            master.gain.value = 0.9;
            master.connect(ctx.destination);
            musicBus = ctx.createGain();
            musicBus.gain.value = 0.32;
            sfxBus = ctx.createGain();
            sfxBus.gain.value = 0.8;
            sfxBus.connect(master);
            // echo for the music
            const delay = ctx.createDelay(1);
            delay.delayTime.value = STEP * 3;
            const fb = ctx.createGain();
            fb.gain.value = 0.38;
            const wet = ctx.createGain();
            wet.gain.value = 0.5;
            musicBus.connect(master);
            musicBus.connect(delay);
            delay.connect(fb);
            fb.connect(delay);
            delay.connect(wet);
            wet.connect(master);
            noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
            const d = noiseBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        if (ctx.state === 'suspended') void ctx.resume();
        startMusic();
    } catch {
        /* audio unavailable */
    }
}

export function setAudioPaused(p: boolean): void {
    try {
        if (!ctx) return;
        if (p) void ctx.suspend();
        else void ctx.resume();
    } catch {
        /* ignore */
    }
}

function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, when = 0, bus: AudioNode | null = sfxBus, attack = 0.005) {
    if (!ctx || !bus) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
}

function noise(dur: number, vol: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass', when = 0, sweepTo?: number) {
    if (!ctx || !sfxBus || !noiseBuf) return;
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(sfxBus);
    s.start(t);
    s.stop(t + dur + 0.05);
}

function scheduleStep(t: number, i: number) {
    if (!ctx || !musicBus) return;
    const chord = CHORDS[Math.floor(i / 8) % 4];
    const k = i % 8;
    if (k === 0) {
        // pad + bass
        for (const n of chord.notes.slice(0, 3)) {
            const o = ctx.createOscillator();
            const f = ctx.createBiquadFilter();
            const g = ctx.createGain();
            o.type = 'sawtooth';
            o.frequency.value = mtof(n);
            o.detune.value = (Math.random() - 0.5) * 14;
            f.type = 'lowpass';
            f.frequency.value = 520;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(0.035, t + STEP * 3);
            g.gain.linearRampToValueAtTime(0.0001, t + STEP * 8);
            o.connect(f);
            f.connect(g);
            g.connect(musicBus);
            o.start(t);
            o.stop(t + STEP * 8 + 0.1);
        }
        tone('sine', mtof(chord.bass), mtof(chord.bass), STEP * 7, 0.22, t - ctx.currentTime, musicBus, 0.05);
    }
    if (k === 4) tone('sine', mtof(chord.bass + 12), mtof(chord.bass + 12), STEP * 2, 0.08, t - ctx.currentTime, musicBus);
    if (k % 2 === 0 || Math.random() < 0.4) {
        const n = chord.notes[ARP[k]] + 12;
        tone('triangle', mtof(n), mtof(n), STEP * 1.6, 0.07, t - ctx.currentTime, musicBus);
    }
    if (k === 0 || k === 4) tone('sine', 60, 38, 0.18, 0.18, t - ctx.currentTime, musicBus); // soft pulse
}

function startMusic() {
    if (!ctx || musicTimer !== null) return;
    nextTime = ctx.currentTime + 0.1;
    musicTimer = window.setInterval(() => {
        if (!ctx || ctx.state !== 'running') return;
        if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
        while (nextTime < ctx.currentTime + 0.35) {
            scheduleStep(nextTime, step);
            step++;
            nextTime += STEP;
        }
    }, 100);
}

export const sfx = {
    click() { tone('sine', 700, 900, 0.07, 0.12); },
    jump() {
        tone('square', 340, 900, 0.13, 0.07);
        noise(0.1, 0.12, 3500, 2, 'highpass');
    },
    doubleJump() {
        tone('square', 600, 1500, 0.14, 0.07);
        tone('sine', 1200, 2400, 0.1, 0.08, 0.03);
        noise(0.12, 0.14, 5000, 2, 'highpass');
    },
    power() {
        [440, 660, 990].forEach((f, i) => tone('triangle', f, f * 1.5, 0.25, 0.13, i * 0.05));
    },
    chargeStart() {
        [440, 660, 880].forEach((f, i) => tone('triangle', f, f * 1.12, 0.15, 0.13, i * 0.055));
        tone('sine', 220, 440, 0.20, 0.07);
    },
    chargeEnd() {
        tone('sine', 880, 660, 0.13, 0.075);
        tone('sine', 660, 440, 0.17, 0.055, 0.075);
    },
    land() { tone('sine', 200, 80, 0.07, 0.16); },
    collect() {
        tone('sine', 880, 1180, 0.1, 0.16);
        tone('sine', 1760, 1760, 0.14, 0.12, 0.07);
    },
    rare() {
        [660, 880, 1320, 1760, 2640].forEach((f, i) => {
            tone('sine', f, f, 0.35, 0.14, i * 0.06);
            tone('triangle', f / 2, f / 2, 0.3, 0.08, i * 0.06);
        });
    },
    warn() {
        tone('square', 520, 520, 0.07, 0.06);
        tone('square', 520, 520, 0.07, 0.06, 0.12);
    },
    hit() {
        noise(0.35, 0.5, 1800, 0.7, 'bandpass', 0, 200);
        tone('sine', 140, 40, 0.3, 0.35);
    },
    shutdown() {
        tone('sawtooth', 520, 30, 1.5, 0.16, 0.05);
        tone('sine', 260, 20, 1.6, 0.25, 0.05);
        noise(1.1, 0.2, 4000, 1, 'lowpass', 0.05, 80);
    },
};
