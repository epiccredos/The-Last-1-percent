import { useEffect, useState } from 'react';
import { store, useStore } from '../state/store.ts';
import { sfx } from '../game/audio.ts';
import { track } from '../game/telemetry.ts';

export default function Hud() {
    const score = useStore((s) => s.score);
    const energy = useStore((s) => s.energy);
    const mult = useStore((s) => s.mult);
    const runId = useStore((s) => s.runId);
    const userPaused = useStore((s) => s.userPaused);
    const [hint, setHint] = useState(true);
    useEffect(() => {
        setHint(true);
        const t = setTimeout(() => setHint(false), 3500);
        return () => clearTimeout(t);
    }, [runId]);
    const shield = useStore((s) => s.shield);
    const magnet = useStore((s) => s.magnet);
    const surge = useStore((s) => s.surge);
    const quickCharge = useStore((s) => s.quickCharge);
    const low = energy < 20;
    return (
        <div className="pointer-events-none absolute inset-0 pt-safe-top">
            <div className="relative px-4 pt-3">
                <div className="flex flex-col items-center">
                    <div className="hud-label">SCORE</div>
                    <div className="hud-score">{score.toLocaleString()}</div>
                    <div className={'hud-mult ' + (mult > 1 ? 'on' : '')}>x{mult}</div>
                </div>
                <button
                    type="button"
                    aria-label="Pause"
                    className="pointer-events-auto neon-btn-sm absolute right-3 top-3"
                    onClick={() => {
                        sfx.click();
                        track('hud_pause_clicked');
                        store.patch({ userPaused: true });
                    }}
                >
                    <span className="block h-4 w-1 bg-current" />
                    <span className="ml-1 block h-4 w-1 bg-current" />
                </button>
                <div className="mt-2 flex items-center gap-3">
                    <div className={'hud-label w-12 text-right ' + (low ? 'text-fuchsia-400 blink' : '')}>{energy}%</div>
                    <div className={'energy-track ' + (low ? 'low' : '')}>
                        <div className="energy-fill" style={{ width: energy + '%' }} />
                    </div>
                </div>
            </div>
            <div className="mt-2 flex justify-center gap-2 px-4">
                {shield && <span className="chip" style={{ color: '#69bfff' }}>SHIELD</span>}
                {magnet > 0 && <span className="chip" style={{ color: '#9b5cff' }}>MAGNET {magnet}</span>}
                {surge > 0 && <span className="chip" style={{ color: '#ffd54a' }}>SURGE {surge}</span>}
            </div>
            {quickCharge > 0 && (
                <div className="mt-2 flex justify-center px-4">
                    <div className="chip inline-flex items-center gap-2" style={{ color: '#c1ffda', borderColor: '#58ff9b', background: '#07291c', boxShadow: '0 0 14px #58ff9b55' }}>
                        <strong>QUICK CHARGING</strong><span>2× POINTS · {quickCharge}s</span>
                    </div>
                </div>
            )}
            {hint && !userPaused && quickCharge === 0 && (
                <div className="absolute inset-x-0 bottom-[22%] text-center hint">TAP TO JUMP · TAP AGAIN IN AIR</div>
            )}
            {userPaused && (
                <div className="pointer-events-auto absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#05070D]/80 backdrop-blur-sm fade-in">
                    <h2 className="panel-title">PAUSED</h2>
                    <button
                        className="neon-btn primary"
                        onClick={() => {
                            sfx.click();
                            track('pause_resume_clicked');
                            store.patch({ userPaused: false });
                        }}
                    >
                        RESUME
                    </button>
                    <button
                        className="neon-btn"
                        onClick={() => {
                            sfx.click();
                            track('pause_menu_clicked');
                            store.patch({ userPaused: false, phase: 'menu' });
                        }}
                    >
                        MAIN MENU
                    </button>
                </div>
            )}
        </div>
    );
}
