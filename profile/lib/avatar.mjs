import { access } from 'node:fs/promises';
import sharp from 'sharp';
import { mixHex } from './theme.mjs';

function buildSevenShades(theme) {
  // theme.squares has 5 levels: [0: empty, 1, 2, 3, 4]
  const [, s1, s2, s3, s4] = theme.squares;
  if (theme.mode === 'light') {
    // 7 shades ordered from darkest feature (hair/glasses/eyes) -> brightest highlight (skin/teeth)
    const deepest = mixHex(s4, theme.text, 0.42);
    return [
      deepest,
      s4,
      mixHex(s4, s3, 0.5),
      s3,
      s2,
      mixHex(s2, s1, 0.5),
      s1,
    ];
  }
  // Dark mode: flipped luminance polarity — darkest feature -> brightest highlight
  const darkHair = mixHex(theme.squares[0], s1, 0.55);
  return [
    darkHair,
    s1,
    mixHex(s1, s2, 0.5),
    s2,
    mixHex(s2, s3, 0.5),
    s3,
    s4,
  ];
}

export async function generateAvatarGrid(avatarPath, theme, cropConfig = {}) {
  const size = 40;
  const emptyColor = theme.squares[0];
  const shades = buildSevenShades(theme);

  let exists = true;
  try {
    await access(avatarPath);
  } catch {
    exists = false;
  }

  if (!exists) {
    // Fallback neutral silhouette if avatar missing
    const grid = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const dx = (c + 0.5) / size - 0.5;
        const dy = (r + 0.5) / size - 0.45;
        const inHead = dx * dx + dy * dy < 0.08;
        grid.push({ r, c, fill: inHead ? shades[3] : emptyColor, isBg: !inHead });
      }
    }
    return grid;
  }

  const image = sharp(avatarPath).rotate();
  const meta = await image.metadata();
  const imgW = meta.width ?? 3072;
  const imgH = meta.height ?? 3072;

  const cropRatio = cropConfig.size ?? 0.37;
  const leftRatio = cropConfig.left ?? 0.295;
  const topRatio = cropConfig.top ?? 0.075;

  const extractSize = Math.round(Math.min(imgW, imgH) * cropRatio);
  const extractLeft = Math.max(0, Math.min(imgW - extractSize, Math.round(imgW * leftRatio)));
  const extractTop = Math.max(0, Math.min(imgH - extractSize, Math.round(imgH * topRatio)));

  const { data } = await image
    .extract({ left: extractLeft, top: extractTop, width: extractSize, height: extractSize })
    .resize(size, size, { fit: 'cover', kernel: 'lanczos3' })
    .modulate({ contrast: 1.05 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Classify foreground vs leafy/sky background and compute luminance
  const cells = [];
  const fgLums = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const idx = (r * size + c) * 3;
      const R = data[idx];
      const G = data[idx + 1];
      const B = data[idx + 2];
      const lum = 0.2126 * R + 0.7152 * G + 0.0722 * B;

      const nx = (c + 0.5) / size;
      const ny = (r + 0.5) / size;

      // Head + neck silhouette region
      const dHead = ((nx - 0.5) / 0.31) ** 2 + ((ny - 0.46) / 0.41) ** 2;
      const dNeck = ((nx - 0.51) / 0.36) ** 2 + ((ny - 0.94) / 0.28) ** 2;
      const dRegion = Math.min(dHead, dNeck);

      const isGreenFoliage = G > R * 0.94 && G > B * 1.15 && lum > 55;
      const isSkyPatch = B > 165 && G > 160 && R > 150 && dHead > 0.55;
      const isSkin = R > G + 8 && G > B + 8 && R > 105;
      const isBlueCollar = ny > 0.74 && B > R + 12;

      let isBg = false;
      if (dRegion > 1.02) {
        isBg = true;
      } else if (dRegion > 0.62 && !isSkin && !isBlueCollar && (isGreenFoliage || isSkyPatch)) {
        isBg = true;
      } else if (ny < 0.72 && isGreenFoliage && dHead > 0.45) {
        isBg = true;
      }

      cells.push({ r, c, lum, isBg, dRegion });
    }
  }

  // Remove isolated single-pixel background specks near silhouette edges
  for (let r = 1; r < size - 1; r++) {
    for (let c = 1; c < size - 1; c++) {
      const cell = cells[r * size + c];
      if (!cell.isBg && cell.dRegion > 0.65) {
        let bgNeighbors = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            if (cells[(r + dr) * size + (c + dc)].isBg) bgNeighbors++;
          }
        }
        if (bgNeighbors >= 6) cell.isBg = true;
      }
    }
  }

  for (const cell of cells) {
    if (!cell.isBg) fgLums.push(cell.lum);
  }

  fgLums.sort((a, b) => a - b);
  const lowLum = fgLums[Math.floor(fgLums.length * 0.06)] ?? 25;
  const highLum = fgLums[Math.floor(fgLums.length * 0.95)] ?? 220;
  const span = Math.max(40, highLum - lowLum);

  return cells.map(({ r, c, lum, isBg }) => {
    if (isBg) {
      return { r, c, fill: emptyColor, isBg: true };
    }
    const norm = Math.max(0, Math.min(0.9999, (lum - lowLum) / span));
    const shadeIdx = Math.floor(norm * shades.length);
    return { r, c, fill: shades[shadeIdx], isBg: false };
  });
}
