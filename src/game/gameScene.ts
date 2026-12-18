/**
 * THE LAST 1% — the whole game scene (background, orb, platforms, hazards,
 * energy cells, particles). Modes: 'menu' (attract), 'play', 'dead'.
 */
import { Application, Container, Graphics, Sprite, Texture, type Ticker } from 'pixi.js';
import type { Stage } from './stage.ts';
import { store, saveBest } from '../state/store.ts';
import { sfx, unlock } from './audio.ts';
import { track } from './telemetry.ts';
import { SKINS } from './skins.ts';

export interface Scene {
    destroy(): void;
}

const CYAN = 0x00e5ff;
const ICE = 0x69bfff;
const VIOLET = 0x9b5cff;
const MAGENTA = 0xff3dcc;
const NAVY = 0x0a1020;
const QUANTUM = 0x58ff9b;
const CHARGE_INTERVAL = 20;
const CHARGE_DURATION = 8;
const CHARGE_SPEED = 1.25;

const R = 16; // orb radius
const ORB_X = 190;
const GRAV = 2600;
const JUMP_V = 930;
const DJUMP_V = 820;
const BAR_W = 44;
const LASER_W = 120;

interface Haz {
    kind: 'bar' | 'laser';
    hx: number;
    w: number;
    g: Graphics;
    ph: number;
    chargeOnly?: boolean;
}
interface Plat {
    c: Container;
    x: number;
    y: number;
    prevY: number;
    baseY: number;
    w: number;
    crumble: boolean;
    state: number; // 0 idle, 1 crumbling
    timer: number;
    falling: boolean;
    vy: number;
    bob: number;
    bobPh: number;
    haz: Haz[];
    hazardous: boolean;
}
interface Item {
    c: Container;
    x: number;
    y: number;
    rare: boolean;
    ph: number;
    kind?: string;
}
interface P {
    s: Sprite;
    vx: number;
    vy: number;
    life: number;
    max: number;
    size: number;
    g: number;
}
interface Ring {
    g: Graphics;
    t: number;
    max: number;
    r0: number;
    r1: number;
}

function glowTexture(): Texture {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,255,255,0.6)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.15)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    return Texture.from(c);
}
function gradTexture(quantum = false): Texture {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, quantum ? '#03110d' : '#05070D');
    g.addColorStop(0.55, quantum ? '#103d29' : '#0A1020');
    g.addColorStop(1, quantum ? '#061b15' : '#120d2e');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 256);
    return Texture.from(c);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function createGameScene(app: Application, stage: Stage): Scene {
    const W = stage.width;
    let H = stage.designHeight();
    const glowTex = glowTexture();
    const gradTex = gradTexture();
    const quantumTex = gradTexture(true);

    const root = stage.root;

    // ---------- background ----------
    const bgL = new Container();
    root.addChild(bgL);
    const bgSprite = new Sprite(gradTex);
    bgSprite.width = W;
    bgSprite.height = H;
    bgL.addChild(bgSprite);
    const horizon = new Sprite(glowTex);
    horizon.anchor.set(0.5);
    horizon.tint = VIOLET;
    horizon.alpha = 0.35;
    horizon.blendMode = 'add';
    bgL.addChild(horizon);
    const gridG = new Graphics();
    bgL.addChild(gridG);

    const stars: { s: Sprite; f: number; tw: number; color: number }[] = [];
    for (let i = 0; i < 70; i++) {
        const s = new Sprite(glowTex);
        s.anchor.set(0.5);
        const sz = rand(3, 9);
        s.width = s.height = sz;
        s.tint = Math.random() < 0.2 ? VIOLET : ICE;
        s.blendMode = 'add';
        s.position.set(rand(0, W), rand(0, H));
        bgL.addChild(s);
        stars.push({ s, f: rand(0.02, 0.14), tw: rand(0, 6), color: s.tint });
    }
    const structs: { g: Graphics; f: number }[] = [];
    for (let i = 0; i < 7; i++) {
        const g = new Graphics();
        const col = Math.random() < 0.5 ? ICE : VIOLET;
        const sz = rand(70, 190);
        const t = i % 3;
        if (t === 0) {
            g.rect(-sz * 0.2, -sz, sz * 0.4, sz).stroke({ width: 1.5, color: col, alpha: 0.5 });
            for (let k = 1; k < 5; k++) g.moveTo(-sz * 0.2, -sz * (k / 5)).lineTo(sz * 0.2, -sz * (k / 5)).stroke({ width: 1, color: col, alpha: 0.25 });
        } else if (t === 1) {
            g.poly([0, -sz, sz * 0.5, 0, -sz * 0.5, 0]).stroke({ width: 1.5, color: col, alpha: 0.5 });
            g.poly([0, -sz * 0.6, sz * 0.25, 0, -sz * 0.25, 0]).stroke({ width: 1, color: col, alpha: 0.3 });
        } else {
            g.poly([0, -sz, sz * 0.4, -sz * 0.5, 0, 0, -sz * 0.4, -sz * 0.5]).stroke({ width: 1.5, color: col, alpha: 0.5 });
        }
        g.alpha = 0.3;
        g.position.set(rand(0, W), rand(H * 0.3, H * 0.6));
        bgL.addChild(g);
        structs.push({ g, f: rand(0.06, 0.12) });
    }

    // ---------- world (shaken) ----------
    const world = new Container();
    root.addChild(world);
    const platL = new Container();
    const itemL = new Container();
    const partL = new Container();
    const fxL = new Container();
    world.addChild(platL, itemL, partL, fxL);

    // orb
    const orb = new Container();
    const body = new Container();
    const halo = new Sprite(glowTex);
    halo.anchor.set(0.5);
    halo.tint = CYAN;
    halo.blendMode = 'add';
    const halo2 = new Sprite(glowTex);
    halo2.anchor.set(0.5);
    halo2.tint = ICE;
    halo2.blendMode = 'add';
    const ring1 = new Graphics();
    ring1.ellipse(0, 0, R * 1.9, R * 0.7).stroke({ width: 1.5, color: CYAN, alpha: 0.7 });
    const ring2 = new Graphics();
    ring2.ellipse(0, 0, R * 1.5, R * 1.5).stroke({ width: 1, color: ICE, alpha: 0.4 });
    ring2.ellipse(0, 0, R * 2.3, R * 1.0).stroke({ width: 1, color: VIOLET, alpha: 0.45 });
    const core = new Graphics();
    core.circle(0, 0, R).fill({ color: CYAN });
    core.circle(-R * 0.25, -R * 0.25, R * 0.62).fill({ color: 0xdffaff, alpha: 0.95 });
    body.addChild(halo, halo2, ring2, ring1, core);
    orb.addChild(body);
    const shieldG = new Graphics();
    shieldG.circle(0, 0, R * 2.1).fill({ color: ICE, alpha: 0.12 }).stroke({ width: 2.5, color: ICE, alpha: 0.9 });
    shieldG.visible = false;
    orb.addChild(shieldG);
    let orbCol = CYAN;
    let skinIdx = -1;
    function applySkin(i: number) {
        const sk = SKINS[i] ?? SKINS[0];
        orbCol = sk.color;
        halo.tint = sk.color;
        halo2.tint = sk.light;
        ring1.clear().ellipse(0, 0, R * 1.9, R * 0.7).stroke({ width: 1.5, color: sk.color, alpha: 0.7 });
        ring2.clear()
            .ellipse(0, 0, R * 1.5, R * 1.5).stroke({ width: 1, color: sk.light, alpha: 0.4 })
            .ellipse(0, 0, R * 2.3, R * 1.0).stroke({ width: 1, color: sk.accent, alpha: 0.45 });
        core.clear().circle(0, 0, R).fill({ color: sk.color });
        core.circle(-R * 0.25, -R * 0.25, R * 0.62).fill({ color: 0xffffff, alpha: 0.8 });
    }
    world.addChild(orb);

    const flash = new Sprite(Texture.WHITE);
    flash.width = W;
    flash.height = H;
    flash.alpha = 0;
    root.addChild(flash);

    // particles
    const parts: P[] = [];
    for (let i = 0; i < 240; i++) {
        const s = new Sprite(glowTex);
        s.anchor.set(0.5);
        s.blendMode = 'add';
        s.visible = false;
        partL.addChild(s);
        parts.push({ s, vx: 0, vy: 0, life: 0, max: 1, size: 10, g: 0 });
    }
    let pIdx = 0;
    const emit = (x: number, y: number, vx: number, vy: number, life: number, size: number, tint: number, g = 0) => {
        const p = parts[pIdx];
        pIdx = (pIdx + 1) % parts.length;
        p.vx = vx;
        p.vy = vy;
        p.life = p.max = life;
        p.size = size;
        p.g = g;
        p.s.tint = tint;
        p.s.position.set(x, y);
        p.s.visible = true;
    };
    const burst = (x: number, y: number, n: number, speed: number, tint: number, size = 16, life = 0.6) => {
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = rand(0.3, 1) * speed;
            emit(x, y, Math.cos(a) * v, Math.sin(a) * v, rand(0.6, 1) * life, size * rand(0.6, 1.2), tint, 300);
        }
    };
    const rings: Ring[] = [];
    const addRing = (x: number, y: number, color: number, r1: number, max = 0.4) => {
        const g = new Graphics();
        g.circle(0, 0, 10).stroke({ width: 3, color });
        g.position.set(x, y);
        fxL.addChild(g);
        rings.push({ g, t: 0, max, r0: 10, r1 });
    };

    // ---------- state ----------
    let mode: 'menu' | 'play' | 'dead' = 'menu';
    let time = 0;
    let ts = 1;
    let slowT = 0;
    let shake = 0;
    let scrollSpeed = 90;
    let bgOff = 0;
    let hz = H * 0.58;

    let plats: Plat[] = [];
    let items: Item[] = [];
    let lastP: Plat | null = null;
    let platCount = 0;

    let dist = 0;
    let speed = 320;
    let runTime = 0;
    let activeSeconds = 0;
    let nextCharge = CHARGE_INTERVAL;
    let chargeEnds = 0;
    let charging = false;
    let energy = 100;
    let bonus = 0;
    let combo = 0;
    let comboT = 0;
    let mult = 1;
    let cellsCollected = 0;
    let shield = false;
    let magnetT = 0;
    let surgeT = 0;
    let invT = 0;

    let vy = 0;
    let ground: Plat | null = null;
    let coyote = 0;
    let jumps = 0;
    let buffer = 0;
    let squash = 0;
    let orbFlash = 0;
    let orbScale = 2.4;
    let deadT = 0;
    let warnT = 0;
    let hudT = 0;
    let arcT = 0;
    let lastHud = { s: -1, e: -1, m: -1, p: '' };

    orb.position.set(W / 2, H * 0.4);

    const clearWorld = () => {
        for (const p of plats) p.c.destroy({ children: true });
        for (const i of items) i.c.destroy({ children: true });
        plats = [];
        items = [];
        lastP = null;
        platCount = 0;
    };

    // ---------- builders ----------
    function buildPlatform(w: number, color: number): Container {
        const c = new Container();
        const glow = new Sprite(glowTex);
        glow.anchor.set(0.5);
        glow.blendMode = 'add';
        glow.tint = color;
        glow.alpha = 0.4;
        glow.position.set(w / 2, 2);
        glow.width = w + 90;
        glow.height = 60;
        c.addChild(glow);
        const g = new Graphics();
        g.poly([0, 0, w, 0, w - 18, 30, 18, 30]).fill({ color: NAVY, alpha: 0.97 });
        g.poly([0, 0, w, 0, w - 18, 30, 18, 30]).stroke({ width: 1.5, color, alpha: 0.35 });
        g.rect(0, -1.5, w, 4).fill({ color });
        g.rect(14, 12, w - 28, 1).fill({ color, alpha: 0.2 });
        for (let x = 30; x < w - 24; x += 36) g.rect(x, 12, 2, 9).fill({ color, alpha: 0.25 });
        c.addChild(g);
        const refl = new Sprite(glowTex);
        refl.anchor.set(0.5);
        refl.blendMode = 'add';
        refl.tint = color;
        refl.alpha = 0.1;
        refl.position.set(w / 2, 40);
        refl.width = w * 0.8;
        refl.height = 26;
        c.addChild(refl);
        return c;
    }

    function buildCell(rare: boolean): Container {
        const c = new Container();
        const col = rare ? MAGENTA : CYAN;
        const glow = new Sprite(glowTex);
        glow.anchor.set(0.5);
        glow.blendMode = 'add';
        glow.tint = col;
        glow.width = glow.height = rare ? 96 : 62;
        glow.alpha = rare ? 0.9 : 0.6;
        c.addChild(glow);
        const g = new Graphics();
        if (rare) {
            g.poly([0, -17, 15, -8.5, 15, 8.5, 0, 17, -15, 8.5, -15, -8.5]).fill({ color: 0x2a0a2a }).stroke({ width: 2.5, color: col });
            g.poly([0, -8, 7, -4, 7, 4, 0, 8, -7, 4, -7, -4]).fill({ color: 0xffffff });
        } else {
            g.roundRect(-8, -12, 16, 25, 4).fill({ color: 0x06222b }).stroke({ width: 2, color: col });
            g.rect(-3, -16, 6, 4).fill({ color: col });
            g.rect(-4, -6, 8, 13).fill({ color: col, alpha: 0.95 });
        }
        c.addChild(g);
        return c;
    }

    function addCell(x: number, y: number, rare: boolean) {
        const c = buildCell(rare);
        c.position.set(x, y);
        itemL.addChild(c);
        items.push({ c, x, y, rare, ph: rand(0, 6) });
    }

    const POWER_COL: Record<string, number> = { shield: ICE, magnet: VIOLET, surge: 0xffd54a };
    function addPower(x: number, y: number, kind: string) {
        const col = POWER_COL[kind];
        const c = new Container();
        const glow = new Sprite(glowTex);
        glow.anchor.set(0.5);
        glow.blendMode = 'add';
        glow.tint = col;
        glow.width = glow.height = 90;
        glow.alpha = 0.8;
        c.addChild(glow);
        const g = new Graphics();
        g.circle(0, 0, 20).fill({ color: 0x0a1020 }).stroke({ width: 2.5, color: col });
        if (kind === 'shield') {
            g.poly([0, -12, 10, -7, 8, 7, 0, 13, -8, 7, -10, -7]).stroke({ width: 2.5, color: 0xffffff });
        } else if (kind === 'magnet') {
            g.moveTo(-9, -10).lineTo(-9, 2).arc(0, 2, 9, Math.PI, 0, true).lineTo(9, -10).stroke({ width: 4, color: 0xffffff });
        } else {
            g.poly([3, -13, -8, 2, -1, 2, -4, 13, 8, -3, 1, -3]).fill({ color: 0xffffff });
        }
        c.addChild(g);
        c.position.set(x, y);
        itemL.addChild(c);
        items.push({ c, x, y, rare: false, ph: rand(0, 6), kind });
    }

    // ---------- spawning ----------
    function makePlat(x: number, y: number, w: number, o: { crumble?: boolean; haz?: 'bar' | 'laser'; bob?: number }): Plat {
        const color = o.crumble ? VIOLET : CYAN;
        const c = buildPlatform(w, color);
        const p: Plat = {
            c, x, y, prevY: y, baseY: y, w,
            crumble: !!o.crumble, state: 0, timer: 0, falling: false, vy: 0,
            bob: o.bob ?? 0, bobPh: rand(0, 6), haz: [], hazardous: !!o.haz,
        };
        if (o.haz) {
            const hw = o.haz === 'bar' ? BAR_W : LASER_W;
            const hx = clamp(w * rand(0.42, 0.55) - hw / 2, 120, w - hw - 100);
            const g = new Graphics();
            c.addChild(g);
            p.haz.push({ kind: o.haz, hx, w: hw, g, ph: rand(0, 2.4) });
        }
        c.position.set(x, y);
        platL.addChild(c);
        plats.push(p);
        lastP = p;
        platCount++;
        if (charging) addChargeHazard(p);
        return p;
    }

    function spawnPlatform() {
        const prev = lastP!;
        const d = Math.min(1, dist / 40000);
        const n = platCount;
        const gapScale = prev.hazardous ? 0.6 : 1;
        let gap = Math.max(70, speed * (0.2 + Math.random() * (0.2 + 0.2 * d)) * gapScale);
        if (n < 3) gap = rand(90, 130);
        let w = Math.max(180, 240 + Math.random() * 200 - 100 * d);
        const hazard = n >= 3 && !prev.hazardous && Math.random() < 0.28 + 0.3 * d;
        const kind: 'bar' | 'laser' | undefined = hazard ? (Math.random() < 0.35 + 0.2 * d ? 'laser' : 'bar') : undefined;
        if (hazard) w = Math.max(w, 250 + speed * 0.6);
        const crumble = !hazard && n >= 5 && !prev.crumble && Math.random() < 0.1 + 0.2 * d;
        const upMax = gap > speed * 0.4 ? 40 : 110;
        const dy = -upMax + Math.random() * (upMax + 150);
        const bob = !hazard && !crumble && n >= 8 && Math.random() < 0.1 + 0.25 * d ? 22 : 0;
        const y = clamp(prev.baseY + dy, H * (bob ? 0.52 : 0.46), H * (bob ? 0.76 : 0.82));
        const x = prev.x + prev.w + gap;
        const p = makePlat(x, y, w, { crumble, haz: kind, bob });
        if (!hazard && !crumble && n >= 4 && Math.random() < 0.09) {
            const ks = ['shield', 'magnet', 'surge'];
            addPower(x + w / 2, y - 110, ks[Math.floor(Math.random() * 3)]);
        }

        // energy cells
        if (hazard) {
            const hz0 = p.haz[0];
            for (let i = -1; i <= 1; i++) addCell(x + hz0.hx + hz0.w / 2 + i * 44, y - 104 + Math.abs(i) * 16, false);
        } else if (n >= 1 && Math.random() < 0.55) {
            const gs = prev.x + prev.w;
            const cnt = 3;
            if (Math.random() < 0.07) {
                addCell(gs + gap / 2 + 30, Math.min(prev.baseY, y) - 120, true);
            } else if (gap > 100) {
                for (let i = 0; i < cnt; i++) {
                    const t = (i + 1) / (cnt + 1);
                    const base = prev.baseY + (y - prev.baseY) * t;
                    addCell(gs + gap * t, base - 56 - Math.sin(t * Math.PI) * 50, false);
                }
            } else {
                for (let i = 0; i < cnt; i++) addCell(x + w * (0.3 + i * 0.2), y - 56, false);
            }
        }
    }

    function fillWorld() {
        while (lastP && lastP.x + lastP.w < W + 400) spawnPlatform();
    }

    function addChargeHazard(p: Plat) {
        // Leave room to land and time a jump. Only add hazards with notice.
        const hx = (p.w - BAR_W) / 2;
        if (p.crumble || p.bob || p.haz.length || p.w < 270 || p.x + hx < orb.x + 240) return;
        const g = new Graphics();
        const h: Haz = { kind: 'bar', hx, w: BAR_W, g, ph: 0, chargeOnly: true };
        p.c.addChild(g);
        p.haz.push(h);
        drawHaz(h);
    }

    function setCharging(active: boolean, reason: string) {
        if (charging === active) return;
        charging = active;
        bgSprite.texture = active ? quantumTex : gradTex;
        bgSprite.height = H;
        horizon.tint = active ? QUANTUM : VIOLET;
        horizon.alpha = active ? 0.58 : 0.35;
        for (const star of stars) star.s.tint = active ? QUANTUM : star.color;
        if (active) {
            for (const p of plats) addChargeHazard(p);
            addRing(orb.x, orb.y, QUANTUM, 120, 0.55);
        } else {
            for (const p of plats) {
                p.haz = p.haz.filter((h) => {
                    if (!h.chargeOnly) return true;
                    h.g.destroy();
                    return false;
                });
            }
        }
        if (active) sfx.chargeStart();
        else if (reason === 'expired') sfx.chargeEnd();
        store.patch({ quickCharge: active ? CHARGE_DURATION : 0 });
        track(active ? 'quick_charge_started' : 'quick_charge_ended', { reason, seconds: Math.round(activeSeconds), score: scoreNow() });
    }

    function updateCharge(real: number) {
        activeSeconds += real;
        if (activeSeconds >= nextCharge) {
            chargeEnds = nextCharge + CHARGE_DURATION;
            nextCharge += CHARGE_INTERVAL;
            setCharging(true, 'interval');
        }
        if (!charging) return;
        if (activeSeconds >= chargeEnds) {
            setCharging(false, 'expired');
        } else {
            const seconds = Math.ceil(chargeEnds - activeSeconds);
            if (store.get().quickCharge !== seconds) store.patch({ quickCharge: seconds });
        }
    }

    // ---------- run control ----------
    function startRun() {
        setCharging(false, 'restart');
        clearWorld();
        activeSeconds = chargeEnds = 0;
        nextCharge = CHARGE_INTERVAL;
        for (const p of parts) p.s.visible = false;
        dist = 0;
        speed = 320;
        runTime = 0;
        energy = 100;
        bonus = 0;
        combo = 0;
        comboT = 0;
        mult = 1;
        cellsCollected = 0;
        shield = false;
        magnetT = 0;
        surgeT = 0;
        invT = 0;
        vy = 0;
        jumps = 0;
        buffer = 0;
        coyote = 0;
        orbFlash = 0;
        squash = 0;
        deadT = 0;
        slowT = 0;
        ts = 1;
        shake = 0;
        warnT = 0;
        const y0 = H * 0.68;
        const first = makePlat(-120, y0, 700, {});
        ground = first;
        orb.position.set(ORB_X, y0 - R);
        orb.visible = true;
        orb.alpha = 1;
        orbScale = 1;
        fillWorld();
        mode = 'play';
        lastHud = { s: -1, e: -1, m: -1, p: '' };
        store.patch({ score: 0, energy: 100, mult: 1, userPaused: false, shield: false, magnet: 0, surge: 0 });
        track('run_started', { run: store.get().runId });
    }

    function goMenu() {
        setCharging(false, 'menu');
        clearWorld();
        for (const p of parts) p.s.visible = false;
        mode = 'menu';
        ground = null;
        orb.visible = true;
        orb.alpha = 1;
        orb.position.set(W / 2, H * 0.4);
        orbScale = 2.4;
        scrollSpeed = 90;
        ts = 1;
        slowT = 0;
    }

    const scoreNow = () => Math.floor(dist / 20 + bonus);

    function die(reason: 'fall' | 'hit' | 'energy') {
        if (mode !== 'play') return;
        mode = 'dead';
        deadT = 0;
        ground = null;
        const sc = scoreNow();
        setCharging(false, 'run_ended');
        const best = store.get().best;
        const isBest = sc > best;
        if (isBest) saveBest(sc);
        const unlocked = SKINS.filter((k) => k.need > best && k.need <= sc).map((k) => k.name);
        store.patch({ finalScore: sc, newBest: isBest, best: isBest ? sc : best, score: sc, energy: reason === 'energy' ? 0 : Math.round(energy), userPaused: false, newUnlock: unlocked.join(', '), shield: false, magnet: 0, surge: 0 });
        if (unlocked.length) track('orb_unlocked', { names: unlocked.join(','), score: sc });
        shake = reason === 'energy' ? 6 : 22;
        flash.tint = reason === 'energy' ? ICE : MAGENTA;
        flash.alpha = 0.3;
        burst(orb.x, orb.y, 55, 520, reason === 'hit' ? MAGENTA : CYAN, 20, 0.9);
        addRing(orb.x, orb.y, CYAN, 160, 0.7);
        addRing(orb.x, orb.y, VIOLET, 240, 0.9);
        if (reason === 'hit') sfx.hit();
        sfx.shutdown();
        track('run_ended', { reason, score: sc, distance: Math.round(dist), seconds: Math.round(runTime), cells: cellsCollected, new_best: isBest });
    }

    function jump() {
        if (mode !== 'play' || store.get().userPaused) return;
        if (ground || coyote > 0) {
            vy = -JUMP_V;
            ground = null;
            coyote = 0;
            jumps = 1;
            squash = -0.3;
            sfx.jump();
            sparks(false);
            track('player_jump', { double: false });
        } else if (jumps < 2) {
            vy = -DJUMP_V;
            jumps = 2;
            squash = -0.25;
            sfx.doubleJump();
            sparks(true);
            track('player_jump', { double: true });
        } else {
            buffer = 0.12;
        }
    }

    function sparks(dbl: boolean) {
        const col = dbl ? VIOLET : CYAN;
        for (let i = 0; i < (dbl ? 14 : 9); i++) {
            const a = Math.PI / 2 + rand(-1.2, 1.2);
            const v = rand(120, 380);
            emit(orb.x, orb.y + R, Math.cos(a) * v - speed * 0.3, Math.sin(a) * v, rand(0.2, 0.45), rand(8, 16), Math.random() < 0.4 ? 0xffffff : col, 200);
        }
        addRing(orb.x, orb.y + R * 0.5, col, dbl ? 70 : 46, 0.28);
    }

    function collect(it: Item) {
        it.c.destroy({ children: true });
        items.splice(items.indexOf(it), 1);
        if (it.kind) {
            const col = POWER_COL[it.kind];
            if (it.kind === 'shield') shield = true;
            else if (it.kind === 'magnet') magnetT = 8;
            else surgeT = 6;
            orbFlash = 1.4;
            burst(it.x, it.y, 28, 420, col, 18, 0.7);
            addRing(it.x, it.y, col, 110, 0.45);
            sfx.power();
            track('powerup_collected', { kind: it.kind });
            return;
        }
        combo++;
        comboT = 2.5;
        mult = Math.min(5, 1 + Math.floor(combo / 4));
        cellsCollected++;
        const v = it.rare ? 100 : 10;
        bonus += v * mult * (surgeT > 0 ? 2 : 1) * (charging ? 2 : 1);
        energy = Math.min(100, energy + (it.rare ? 30 : 8));
        orbFlash = it.rare ? 1.6 : 1;
        const col = it.rare ? MAGENTA : CYAN;
        burst(it.x, it.y, it.rare ? 40 : 16, it.rare ? 520 : 300, col, it.rare ? 22 : 14, 0.6);
        addRing(it.x, it.y, col, it.rare ? 130 : 60, 0.4);
        if (it.rare) {
            slowT = 0.55;
            flash.tint = MAGENTA;
            flash.alpha = 0.22;
            shake = Math.max(shake, 5);
            sfx.rare();
        } else {
            sfx.collect();
        }
        track(it.rare ? 'energy_rare_cell_collected' : 'energy_cell_collected', { combo, mult });
    }

    // ---------- hazards ----------
    function jag(g: Graphics, x1: number, y1: number, x2: number, y2: number, amp: number) {
        g.moveTo(x1, y1);
        const seg = 6;
        for (let i = 1; i < seg; i++) {
            const t = i / seg;
            g.lineTo(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + rand(-amp, amp));
        }
        g.lineTo(x2, y2);
    }
    function laserOn(h: Haz) {
        return (time + h.ph) % 2.4 >= 1.5;
    }
    function laserWarn(h: Haz) {
        const t = (time + h.ph) % 2.4;
        return t >= 1.0 && t < 1.5;
    }
    function drawHaz(h: Haz) {
        const g = h.g;
        g.clear();
        const x2 = h.hx + h.w;
        if (h.kind === 'bar') {
            for (const px of [h.hx, x2]) {
                g.roundRect(px - 4, -58, 8, 58, 2).fill({ color: NAVY }).stroke({ width: 1.5, color: VIOLET });
                g.circle(px, -60, 5).fill({ color: 0xe6dcff });
            }
            for (const y of [-48, -24]) {
                jag(g, h.hx, y, x2, y, 9);
                g.stroke({ width: 7, color: VIOLET, alpha: 0.3 });
                jag(g, h.hx, y, x2, y, 9);
                g.stroke({ width: 2, color: 0xffffff, alpha: 0.95 });
            }
        } else {
            const on = laserOn(h);
            for (const px of [h.hx, x2]) {
                g.roundRect(px - 4, -58, 8, 58, 2).fill({ color: NAVY }).stroke({ width: 1.5, color: MAGENTA });
                g.circle(px, -26, on ? 6 : 3.5).fill({ color: on ? 0xffffff : MAGENTA });
            }
            if (on) {
                g.moveTo(h.hx, -26).lineTo(x2, -26).stroke({ width: 12, color: MAGENTA, alpha: 0.3 });
                g.moveTo(h.hx, -26).lineTo(x2, -26).stroke({ width: 4, color: 0xffd6f5, alpha: 1 });
            } else if (laserWarn(h)) {
                g.moveTo(h.hx, -26).lineTo(x2, -26).stroke({ width: 1.5, color: MAGENTA, alpha: 0.35 + 0.3 * Math.sin(time * 40) });
            }
        }
    }
    function circleRect(cx: number, cy: number, r: number, x0: number, y0: number, x1: number, y1: number) {
        const nx = clamp(cx, x0, x1);
        const ny = clamp(cy, y0, y1);
        const dx = cx - nx;
        const dy = cy - ny;
        return dx * dx + dy * dy < r * r;
    }
    function hitHazard(): boolean {
        const r = R - 2;
        for (const p of plats) {
            if (p.falling || p.x > orb.x + 200 || p.x + p.w < orb.x - 200) continue;
            for (const h of p.haz) {
                const x0 = p.x + h.hx;
                const x1 = x0 + h.w;
                if (h.kind === 'bar') {
                    if (circleRect(orb.x, orb.y, r, x0 - 2, p.y - 60, x1 + 2, p.y)) return true;
                } else {
                    if (laserOn(h) && circleRect(orb.x, orb.y, r, x0, p.y - 31, x1, p.y - 21)) return true;
                    if (circleRect(orb.x, orb.y, r, x0 - 4, p.y - 58, x0 + 4, p.y)) return true;
                    if (circleRect(orb.x, orb.y, r, x1 - 4, p.y - 58, x1 + 4, p.y)) return true;
                }
            }
        }
        return false;
    }

    // ---------- update ----------
    function stepPlay(dt: number, real: number) {
        updateCharge(real);
        runTime += dt;
        const baseSpeed = Math.min(640, 320 + dist * 0.0075);
        speed = baseSpeed * (charging ? CHARGE_SPEED : 1);
        const advance = speed * dt;
        dist += advance;
        scrollSpeed = speed;
        const drain = 4 + Math.min(4, runTime / 30);
        const distancePoints = advance / 20;
        if (charging) bonus += distancePoints * (surgeT > 0 ? 2 : 1);
        if (surgeT > 0) {
            surgeT -= dt;
            bonus += distancePoints;
            orbFlash = Math.max(orbFlash, 0.5);
        } else {
            energy -= drain * dt;
        }
        if (magnetT > 0) magnetT -= dt;
        if (invT > 0) invT -= dt;
        if (comboT > 0) {
            comboT -= dt;
            if (comboT <= 0) {
                combo = 0;
                mult = 1;
            }
        }
        buffer = Math.max(0, buffer - dt);

        // platforms
        for (let i = plats.length - 1; i >= 0; i--) {
            const p = plats[i];
            p.x -= speed * dt;
            p.prevY = p.y;
            if (p.falling) {
                p.vy += 2200 * dt;
                p.y += p.vy * dt;
                p.c.alpha = Math.max(0, p.c.alpha - dt * 1.2);
            } else if (p.bob) {
                p.y = p.baseY + Math.sin(time * 1.7 + p.bobPh) * p.bob;
            }
            if (p.state === 1 && !p.falling) {
                p.timer += dt;
                p.c.position.set(p.x + rand(-2, 2), p.y + rand(-1.5, 1.5));
                if (p.timer > 0.6) {
                    p.falling = true;
                    p.vy = 0;
                    burst(p.x + p.w / 2, p.y, 10, 200, VIOLET, 14, 0.5);
                }
            } else {
                p.c.position.set(p.x, p.y);
            }
            if (p.x + p.w < -120 || p.y > H + 300) {
                if (ground === p) ground = null;
                if (lastP === p) lastP = null;
                p.c.destroy({ children: true });
                plats.splice(i, 1);
            }
        }
        if (!lastP) lastP = plats[plats.length - 1] ?? null;
        if (lastP) fillWorld();

        // items
        for (let i = items.length - 1; i >= 0; i--) {
            const it = items[i];
            it.x -= speed * dt;
            if (magnetT > 0 && !it.kind) {
                const mx = orb.x - it.x;
                const my = orb.y - it.y;
                const d = Math.hypot(mx, my);
                if (d < 300 && d > 1) {
                    it.x += (mx / d) * 900 * dt;
                    it.y += (my / d) * 900 * dt;
                }
            }
            const bobY = Math.sin(time * 3 + it.ph) * 5;
            it.c.position.set(it.x, it.y + bobY);
            it.c.rotation = it.rare ? Math.sin(time * 2 + it.ph) * 0.25 : 0;
            const sc = 1 + Math.sin(time * 5 + it.ph) * 0.06;
            it.c.scale.set(sc);
            if (it.x < -60) {
                it.c.destroy({ children: true });
                items.splice(i, 1);
                continue;
            }
            const dx = it.x - orb.x;
            const dy = it.y + bobY - orb.y;
            const rr = R + (it.rare ? 24 : 18);
            if (dx * dx + dy * dy < rr * rr) collect(it);
        }

        // orb physics
        if (ground) {
            const ok = !ground.falling && orb.x + R * 0.5 > ground.x && orb.x - R * 0.5 < ground.x + ground.w;
            if (!ok) {
                ground = null;
                coyote = 0.08;
            } else {
                orb.y = ground.y - R;
                vy = 0;
            }
        }
        if (!ground) {
            coyote = Math.max(0, coyote - dt);
            const prevBottom = orb.y + R;
            vy += GRAV * dt;
            orb.y += vy * dt;
            const bottom = orb.y + R;
            if (vy >= 0) {
                for (const p of plats) {
                    if (p.falling) continue;
                    if (orb.x + R * 0.5 > p.x && orb.x - R * 0.5 < p.x + p.w && prevBottom <= p.prevY + 12 && bottom >= p.y) {
                        orb.y = p.y - R;
                        const hard = vy > 500;
                        vy = 0;
                        ground = p;
                        jumps = 0;
                        squash = 0.28;
                        if (p.crumble && p.state === 0) p.state = 1;
                        if (hard) {
                            sfx.land();
                            for (let k = 0; k < 6; k++) emit(orb.x + rand(-10, 10), p.y - 2, rand(-160, 160) - speed * 0.4, -rand(40, 200), rand(0.2, 0.4), rand(8, 13), CYAN, 400);
                        }
                        if (buffer > 0) {
                            buffer = 0;
                            jump();
                        }
                        break;
                    }
                }
            }
        }

        // hazards / death
        if (invT <= 0 && hitHazard()) {
            if (shield) {
                shield = false;
                invT = 1.2;
                shake = 14;
                burst(orb.x, orb.y, 30, 420, ICE, 18, 0.6);
                addRing(orb.x, orb.y, ICE, 150, 0.5);
                sfx.hit();
                track('powerup_shield_absorbed');
            } else {
                return die('hit');
            }
        }
        if (orb.y > H + 50) return die('fall');
        if (energy <= 0) {
            energy = 0;
            return die('energy');
        }

        // warning
        if (energy < 20) {
            warnT -= real;
            if (warnT <= 0) {
                warnT = 0.9;
                sfx.warn();
            }
        }

        hudT += real;
        if (hudT > 0.1) {
            hudT = 0;
            const s = scoreNow();
            const e = Math.round(energy);
            const mg = Math.max(0, Math.ceil(magnetT));
            const sg = Math.max(0, Math.ceil(surgeT));
            const pk = `${shield}|${mg}|${sg}`;
            if (s !== lastHud.s || e !== lastHud.e || mult !== lastHud.m || pk !== lastHud.p) {
                lastHud = { s, e, m: mult, p: pk };
                store.patch({ score: s, energy: e, mult, shield, magnet: mg, surge: sg });
            }
        }
    }

    function updateOrbVisual(real: number) {
        const lowE = mode === 'play' && energy < 20;
        const pulse = 1 + Math.sin(time * 4) * 0.08;
        orbFlash = Math.max(0, orbFlash - real * 2.5);
        const eFrac = mode === 'play' ? 0.45 + 0.55 * (energy / 100) : 1;
        const tint = lowE && Math.sin(time * 14) > 0 ? MAGENTA : charging ? QUANTUM : orbCol;
        shieldG.visible = shield && mode === 'play';
        shieldG.alpha = 0.75 + Math.sin(time * 6) * 0.25;
        if (mode === 'play') orb.alpha = invT > 0 ? (Math.sin(time * 40) > 0 ? 1 : 0.4) : 1;
        halo.tint = tint;
        halo.width = halo.height = (120 + orbFlash * 90) * pulse;
        halo.alpha = Math.min(1, (0.35 + orbFlash * 0.4) * eFrac + 0.1);
        halo2.width = halo2.height = (56 + orbFlash * 40) * pulse;
        halo2.alpha = 0.55 * eFrac + orbFlash * 0.3;
        ring1.rotation += real * 2.2;
        ring2.rotation -= real * 1.3;
        ring1.alpha = ring2.alpha = 0.6 + Math.sin(time * 3) * 0.3;
        squash *= Math.exp(-real * 12);
        let target = mode === 'menu' ? 2.4 : 1;
        if (mode === 'dead') target = Math.max(0, 1 - deadT * 1.3);
        orbScale += (target - orbScale) * Math.min(1, real * 6);
        const s = orbScale;
        body.scale.set(s * (1 + squash * 0.6), s * (1 - squash * 0.6));
        core.alpha = mode === 'dead' ? (Math.random() < 0.6 ? 1 : 0.2) : 1;
    }

    const tick = (t: Ticker) => {
        const real = Math.min(t.deltaMS / 1000, 0.05);
        if (store.get().userPaused) return;
        time += real;
        slowT -= real;
        ts += ((slowT > 0 ? 0.35 : 1) - ts) * Math.min(1, real * 8);
        const dt = real * ts;

        if (mode === 'play') {
            stepPlay(dt, real);
        } else if (mode === 'menu') {
            orb.position.set(W / 2 + Math.sin(time * 0.8) * 14, H * 0.4 + Math.sin(time * 1.4) * 18);
            if (Math.random() < 0.5) {
                const a = Math.random() * Math.PI * 2;
                emit(orb.x + Math.cos(a) * 60, orb.y + Math.sin(a) * 60, -Math.cos(a) * 20 + rand(-10, 10), -Math.sin(a) * 20, 1.2, rand(8, 14), Math.random() < 0.3 ? VIOLET : CYAN);
            }
        } else {
            deadT += real;
            scrollSpeed *= Math.exp(-real * 4);
            orb.alpha = deadT > 0.9 ? 0 : 1;
            if (deadT > 1.1) {
                if (store.get().phase === 'playing') store.patch({ phase: 'gameover' });
            }
        }

        // trail
        if (mode === 'play') {
            emit(orb.x - 6, orb.y + rand(-6, 6), -speed * 0.55 - rand(0, 40), rand(-25, 25), rand(0.3, 0.55), rand(14, 24), charging ? QUANTUM : Math.random() < 0.25 ? VIOLET : orbCol);
            if (energy < 20 && Math.random() < 0.3) emit(orb.x, orb.y, rand(-60, 60), rand(-60, 60), 0.5, 10, MAGENTA);
            if (ground && Math.random() < 0.35) emit(orb.x - 8, orb.y + R, -speed * 0.5, -rand(10, 70), 0.25, 8, ICE);
        }

        // hazards anim
        arcT -= real;
        if (arcT <= 0 && mode !== 'menu') {
            arcT = 0.05;
            for (const p of plats) if (p.x < W + 50 && p.x + p.w > -50) for (const h of p.haz) drawHaz(h);
        }

        // particles
        for (const p of parts) {
            if (!p.s.visible) continue;
            p.life -= real;
            if (p.life <= 0) {
                p.s.visible = false;
                continue;
            }
            p.vy += p.g * real;
            p.s.x += p.vx * real;
            p.s.y += p.vy * real;
            const f = p.life / p.max;
            p.s.alpha = f;
            p.s.width = p.s.height = p.size * (0.4 + 0.8 * f);
        }
        for (let i = rings.length - 1; i >= 0; i--) {
            const r = rings[i];
            r.t += real;
            const f = r.t / r.max;
            if (f >= 1) {
                r.g.destroy();
                rings.splice(i, 1);
                continue;
            }
            const sc = (r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - f, 3))) / 10;
            r.g.scale.set(sc);
            r.g.alpha = 1 - f;
        }

        updateOrbVisual(real);

        // background
        bgOff += scrollSpeed * real;
        for (const s of stars) {
            s.s.x -= scrollSpeed * s.f * real;
            if (s.s.x < -10) s.s.x = W + 10;
            s.s.alpha = 0.35 + 0.45 * Math.abs(Math.sin(time * 1.2 + s.tw));
        }
        for (const st of structs) {
            st.g.x -= scrollSpeed * st.f * real;
            if (st.g.x < -150) st.g.x = W + 150;
        }
        drawGrid();

        // camera
        shake *= Math.exp(-real * 7);
        flash.alpha = Math.max(0, flash.alpha - real * 1.2);
        const camY = mode === 'play' ? clamp(-(orb.y - H * 0.6) * 0.06, -30, 30) : 0;
        world.position.set(rand(-1, 1) * shake, camY + rand(-1, 1) * shake);
    }

    function drawGrid() {
        gridG.clear();
        const sp = 140;
        const off = bgOff % sp;
        for (let k = -6; k <= 14; k++) {
            const xb = k * sp - off;
            const xh = W / 2 + (xb - W / 2) * 0.1;
            gridG.moveTo(xh, hz).lineTo(xb, H);
        }
        gridG.stroke({ width: 1, color: charging ? QUANTUM : CYAN, alpha: charging ? 0.23 : 0.1 });
        const n = 9;
        for (let i = 1; i <= n; i++) {
            const t = i / n;
            const y = hz + (H - hz) * t * t;
            gridG.moveTo(0, y).lineTo(W, y).stroke({ width: 1, color: charging ? QUANTUM : ICE, alpha: 0.03 + (charging ? 0.17 : 0.09) * t });
        }
    }

    const relayout = () => {
        H = stage.designHeight();
        hz = H * 0.58;
        bgSprite.height = H;
        flash.height = H;
        horizon.position.set(W / 2, hz);
        horizon.width = W * 2.2;
        horizon.height = 240;
        if (mode === 'menu') orb.position.set(W / 2, H * 0.4);
    };
    relayout();
    const offResize = stage.onResize(relayout);

    // ---------- input & store wiring ----------
    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    const onDown = () => {
        unlock();
        jump();
    };
    app.stage.on('pointerdown', onDown);
    const onKey = (e: KeyboardEvent) => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
            e.preventDefault();
            if (!e.repeat) onDown();
        }
    };
    window.addEventListener('keydown', onKey);

    let lastPhase = '';
    let lastRun = -1;
    const sync = () => {
        const s = store.get();
        const prevPhase = lastPhase;
        const prevRun = lastRun;
        lastPhase = s.phase;
        lastRun = s.runId;
        if (s.skin !== skinIdx) {
            skinIdx = s.skin;
            applySkin(skinIdx);
        }
        if (s.phase === 'playing' && (prevPhase !== 'playing' || prevRun !== s.runId)) startRun();
        else if (s.phase === 'menu' && prevPhase !== 'menu') goMenu();
    };
    const unsub = store.subscribe(sync);
    sync();

    app.ticker.add(tick);

    return {
        destroy() {
            unsub();
            offResize();
            window.removeEventListener('keydown', onKey);
            app.stage.off('pointerdown', onDown);
            try { app.ticker.remove(tick); } catch { /* app gone */ }
            quantumTex.destroy(true);
        },
    };
}
