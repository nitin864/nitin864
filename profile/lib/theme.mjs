import { createHash } from 'node:crypto';

export const DEFAULT_COLORS = {
  light: {
    card: '#F8F4FC',
    border: '#E2D4F0',
    text: '#1B0E2E',
    secondary: '#6B5882',
    squares: ['#EDE4F7', '#D4B8F0', '#B07EE8', '#7C3AED', '#4C1D95'],
  },
  dark: {
    card: '#110B1A',
    border: '#2A1D3D',
    text: '#F8F4FC',
    secondary: '#A695BC',
    squares: ['#1E1330', '#3F1F6E', '#6D35B8', '#9D6BFF', '#D2B8FF'],
  },
};

export function getTheme(config, mode) {
  const fallback = DEFAULT_COLORS[mode];
  const custom = config?.colors?.[mode] ?? {};
  return {
    mode,
    card: custom.card ?? fallback.card,
    border: custom.border ?? fallback.border,
    text: custom.text ?? fallback.text,
    secondary: custom.secondary ?? fallback.secondary,
    squares: Array.isArray(custom.squares) && custom.squares.length === 5 ? custom.squares : fallback.squares,
  };
}

export function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function shortHash(text) {
  return createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wrapText(text, maxChars) {
  const words = String(text).trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex({ r, g, b }) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0').toUpperCase())
      .join('')
  );
}

export function mixHex(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

