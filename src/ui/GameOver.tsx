import { store, useStore } from '../state/store.ts';
import { sfx } from '../game/audio.ts';
import { track } from '../game/telemetry.ts';

export default function GameOver() {
    const finalScore = useStore((s) => s.finalScore);
    const best = useStore((s) => s.best);
    const newBest = useStore((s) => s.newBest);
    const newUnlock = useStore((s) => s.newUnlock);
    return (
        <div className="absolute inset-0 pt-safe-top pb-safe-bottom flex flex-col items-center justify-center gap-3 bg-[#05070D]/70 over-in">
            <div className="hud-label">ENERGY DEPLETED</div>
            <div className="hud-label mt-4">FINAL SCORE</div>
            <div className="final-score">{finalScore.toLocaleString()}</div>
            {newBest ? (
                <div className="new-best">NEW PERSONAL BEST</div>
            ) : (
                <div className="text-center">
                    <div className="hud-label">PERSONAL BEST</div>
                    <div className="best-score">{best.toLocaleString()}</div>
                </div>
            )}
            {newUnlock && <div className="new-best" style={{ color: '#ffd54a' }}>UNLOCKED: {newUnlock}</div>}
            <div className="mt-6 flex flex-col items-center gap-3">
                <button
                    className="neon-btn primary pulse"
                    onClick={() => {
                        sfx.click();
                        track('gameover_restart_clicked', { score: finalScore });
                        store.patch({ phase: 'playing', runId: store.get().runId + 1 });
                    }}
                >
                    RESTART
                </button>
                <button
                    className="neon-btn"
                    onClick={() => {
                        sfx.click();
                        track('gameover_menu_clicked', { score: finalScore });
                        store.patch({ phase: 'menu' });
                    }}
                >
                    MAIN MENU
                </button>
            </div>
        </div>
    );
}
