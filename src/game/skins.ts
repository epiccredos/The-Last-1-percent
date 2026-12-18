export interface Skin {
    id: string;
    name: string;
    color: number;
    light: number;
    accent: number;
    css: string;
    /** best score needed to unlock */
    need: number;
}

export const SKINS: Skin[] = [
    { id: 'plasma', name: 'PLASMA CORE', color: 0x00e5ff, light: 0x69bfff, accent: 0x9b5cff, css: '#00e5ff', need: 0 },
    { id: 'void', name: 'VOID CORE', color: 0x9b5cff, light: 0xc9a6ff, accent: 0xff3dcc, css: '#9b5cff', need: 400 },
    { id: 'inferno', name: 'INFERNO CORE', color: 0xff7a1a, light: 0xffc06a, accent: 0xff3d3d, css: '#ff7a1a', need: 1200 },
    { id: 'toxic', name: 'TOXIC CORE', color: 0x39ff6a, light: 0xb6ff8a, accent: 0xe6ff3d, css: '#39ff6a', need: 2500 },
    { id: 'golden', name: 'GOLDEN CORE', color: 0xffc928, light: 0xfff0a0, accent: 0xffffff, css: '#ffc928', need: 5000 },
];
