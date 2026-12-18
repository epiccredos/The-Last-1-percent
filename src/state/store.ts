/**
 * Tiny external store bridging game code (Pixi ticker, SDK callbacks) and React.
 * UI-facing state only; per-frame simulation stays inside the scene.
 */
import { useSyncExternalStore } from 'react';
import RundotGameAPI from '@series-inc/rundot-game-sdk/api';

export interface AppState {
    phase: 'loading' | 'menu' | 'playing' | 'gameover';
    loadProgress: number;
    /** Host pause (ticker frozen) */
    paused: boolean;
    /** Player pressed the pause button */
    userPaused: boolean;
    /** Increments every time a run starts/restarts */
    runId: number;
    score: number;
    /** 0..100 */
    energy: number;
    mult: number;
    best: number;
    finalScore: number;
    newBest: boolean;
    /** selected orb skin index */
    skin: number;
    newUnlock: string;
    shield: boolean;
    magnet: number;
    surge: number;
    /** Whole seconds left in Quick Charging; zero when inactive. */
    quickCharge: number;
}

export async function loadSkin(): Promise<number> {
    try {
        const v = await Promise.race([
            RundotGameAPI.deviceCache.getItem('last1pct_skin'),
            new Promise<null>((r) => setTimeout(() => r(null), 1500)),
        ]);
        return parseInt(v || '0', 10) || 0;
    } catch {
        return 0;
    }
}

export function saveSkin(v: number): void {
    try {
        void Promise.resolve(RundotGameAPI.deviceCache.setItem('last1pct_skin', String(v))).catch(() => {});
    } catch {
        /* storage unavailable */
    }
}

const BEST_KEY = 'last1pct_best';

/** Load the saved best score (device cache); safe without the RUN host. */
export async function loadBest(): Promise<number> {
    try {
        const v = await Promise.race([
            RundotGameAPI.deviceCache.getItem(BEST_KEY),
            new Promise<null>((r) => setTimeout(() => r(null), 1500)),
        ]);
        return parseInt(v || '0', 10) || 0;
    } catch {
        return 0;
    }
}

export function saveBest(v: number): void {
    try {
        void Promise.resolve(RundotGameAPI.deviceCache.setItem(BEST_KEY, String(v))).catch(() => {});
    } catch {
        /* storage unavailable */
    }
}

const listeners = new Set<() => void>();

let state: AppState = {
    phase: 'loading',
    loadProgress: 0,
    paused: false,
    userPaused: false,
    runId: 0,
    score: 0,
    energy: 100,
    mult: 1,
    best: 0,
    finalScore: 0,
    newBest: false,
    skin: 0,
    newUnlock: '',
    shield: false,
    magnet: 0,
    surge: 0,
    quickCharge: 0,
};

export const store = {
    get: (): AppState => state,
    patch(partial: Partial<AppState>): void {
        state = { ...state, ...partial };
        for (const l of listeners) l();
    },
    subscribe(l: () => void): () => void {
        listeners.add(l);
        return () => listeners.delete(l);
    },
};

export function useStore<T = AppState>(
    selector: (s: AppState) => T = (s) => s as unknown as T
): T {
    return useSyncExternalStore(store.subscribe, () => selector(state));
}
