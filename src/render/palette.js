// Mirrors DESIGN.md section 2. The colour-blind variant swaps semantic hues only; patterns carry meaning too.
const BASE = {
  paper: '#E9E2CF',
  paper2: '#D8CFB7',
  ink: '#1D1B18',
  graphite: '#59544A',
  water: '#A9B7B5',
  marker: '#EDBE3A',
  infection: '#AD2B1A',
  safe: '#1F4C97',
  desk: '#2A2724',
};

// The only static opacities allowed (DESIGN.md section 2). Fades animate between them and zero.
export const TINT = { faint: 0.12, light: 0.25, half: 0.5, strong: 0.75 };
const CB = { infection: '#D55E00', safe: '#0072B2', marker: '#F0E442' };

export const PAL = { ...BASE };

export function setColourBlind(on) {
  Object.assign(PAL, BASE, on ? CB : {});
  if (typeof document !== 'undefined') {
    const s = document.documentElement.style;
    s.setProperty('--infection', PAL.infection);
    s.setProperty('--safe', PAL.safe);
    s.setProperty('--marker', PAL.marker);
  }
}

export function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export const FONTS = {
  display: '"Big Shoulders Stencil Display", "Arial Narrow", sans-serif',
  ui: 'Overpass, "Arial Narrow", sans-serif',
  mono: '"Courier Prime", "Courier New", monospace',
};
