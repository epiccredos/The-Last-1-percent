import { useStore } from '../state/store.ts';

export default function LoadingScreen() {
    const p = useStore((s) => s.loadProgress);
    return (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 bg-[#05070D]">
            <div className="title" style={{ fontSize: 34 }}>
                THE LAST <span className="title-accent">1%</span>
            </div>
            <div className="energy-track" style={{ width: '50%', flex: 'none' }}>
                <div className="energy-fill" style={{ width: Math.round(p * 100) + '%' }} />
            </div>
        </div>
    );
}
