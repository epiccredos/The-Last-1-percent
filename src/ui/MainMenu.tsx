import { useState } from 'react';
import { store, useStore, saveSkin } from '../state/store.ts';
import { SKINS } from '../game/skins.ts';
import { sfx, unlock } from '../game/audio.ts';
import { track } from '../game/telemetry.ts';

export default function MainMenu() {
    const best = useStore((s) => s.best);
    const skin = useStore((s) => s.skin);
    const [help, setHelp] = useState(false);
    const [orbs, setOrbs] = useState(false);
    return (
        <div className="absolute inset-0 pt-safe-top pb-safe-bottom flex flex-col items-center justify-between fade-in">
            <div className="mt-[9%] text-center pointer-events-none">
                <div className="title">
                    THE LAST <span className="title-accent">1%</span>
                </div>
                <div className="subtitle">ONE LAST SPARK · ONE MORE JUMP</div>
            </div>
            <div className="mb-[10%] flex w-full flex-col items-center gap-3">
                <button
                    className="neon-btn primary pulse"
                    onClick={() => {
                        unlock();
                        sfx.click();
                        track('menu_play_clicked', { best });
                        store.patch({ phase: 'playing', runId: store.get().runId + 1 });
                    }}
                >
                    PLAY
                </button>
                <button
                    className="neon-btn"
                    onClick={() => {
                        unlock();
                        sfx.click();
                        track('menu_howto_opened');
                        setHelp(true);
                    }}
                >
                    HOW TO PLAY
                </button>
                <button
                    className="neon-btn"
                    onClick={() => {
                        unlock();
                        sfx.click();
                        track('menu_orbs_opened');
                        setOrbs(true);
                    }}
                >
                    ORBS
                </button>
                <div className="mt-2 text-center pointer-events-none">
                    <div className="hud-label">BEST SCORE</div>
                    <div className="best-score">{best.toLocaleString()}</div>
                </div>
            </div>
            {orbs && (
                <div className="absolute inset-0 z-10 flex items-end justify-center bg-[#05070D]/40 p-4 pb-8 fade-in">
                    <div className="panel">
                        <h2 className="panel-title mb-3">ORBS</h2>
                        <div className="flex w-full flex-col gap-2">
                            {SKINS.map((k, i) => {
                                const open = best >= k.need;
                                return (
                                    <button
                                        key={k.id}
                                        className={'skin-row ' + (skin === i ? 'sel' : '') + (open ? '' : ' locked')}
                                        style={{ ['--c' as string]: k.css }}
                                        onClick={() => {
                                            sfx.click();
                                            if (!open) return;
                                            store.patch({ skin: i });
                                            saveSkin(i);
                                            track('orb_selected', { skin: k.id });
                                        }}
                                    >
                                        <span className="skin-dot" />
                                        <span className="flex-1 text-left">{k.name}</span>
                                        <span className="skin-state">
                                            {skin === i ? 'EQUIPPED' : open ? 'TAP' : 'BEST ' + k.need}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        <button
                            className="neon-btn primary mt-4"
                            onClick={() => {
                                sfx.click();
                                setOrbs(false);
                            }}
                        >
                            DONE
                        </button>
                    </div>
                </div>
            )}
            {help && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#05070D]/85 backdrop-blur-sm fade-in p-6">
                    <div className="panel">
                        <h2 className="panel-title mb-4">HOW TO PLAY</h2>
                        <ul className="help-list">
                            <li><b>TAP</b> to jump. <b>TAP AGAIN</b> in the air to double jump.</li>
                            <li>Land on platforms. Missing one ends the run.</li>
                            <li>Avoid <b>electric barriers</b>, <b>lasers</b> and <b>crumbling</b> platforms.</li>
                            <li>Collect <b>battery cells</b>. Your energy always drains.</li>
                            <li>Grab power-ups: <b>shield</b> blocks a hit, <b>magnet</b> pulls cells, <b>surge</b> stops drain and doubles points.</li>
                            <li>Beat your best score to unlock new <b>orbs</b>.</li>
                            <li>Chain pickups for up to <b>x5</b> score. <b>Magenta cells</b> are rare and huge.</li>
                        </ul>
                        <button
                            className="neon-btn primary mt-5"
                            onClick={() => {
                                sfx.click();
                                setHelp(false);
                            }}
                        >
                            GOT IT
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
