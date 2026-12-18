import { useStore } from '../state/store.ts';
import LoadingScreen from './LoadingScreen.tsx';
import MainMenu from './MainMenu.tsx';
import Hud from './Hud.tsx';
import GameOver from './GameOver.tsx';
import GameCanvas from '../game/GameCanvas.tsx';

export default function App() {
    const phase = useStore((s) => s.phase);
    return (
        <div id="app-frame" className="bg-surface text-white">
            {phase === 'loading' && <LoadingScreen />}
            {phase !== 'loading' && (
                <div className="absolute inset-0">
                    <GameCanvas />
                    {phase === 'menu' && <MainMenu />}
                    {phase === 'playing' && <Hud />}
                    {phase === 'gameover' && <GameOver />}
                </div>
            )}
        </div>
    );
}
