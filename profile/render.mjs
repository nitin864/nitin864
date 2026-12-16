import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateAvatarGrid } from './lib/avatar.mjs';
import { buildEmbeddedFontCss } from './lib/font.mjs';
import { renderIconSvg } from './lib/icons.mjs';
import { renderPixelTextMatrix } from './lib/pixel-font.mjs';
import {
  allocateHundredSquares,
  buildSampleGithubData,
  computeStreaks,
  levelToIndex,
} from './lib/sample-data.mjs';
import {
  escapeXml,
  getTheme,
  mixHex,
  mulberry32,
  shortHash,
  wrapText,
} from './lib/theme.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const CONFIG_PATH = resolve(__dirname, 'config.json');
const DATA_PATH = resolve(__dirname, 'data', 'github.json');
const CARDS_DIR = resolve(__dirname, 'cards');
const README_PATH = resolve(ROOT_DIR, 'README.md');

const CYCLE_SECONDS = 13;

function slugify(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function formatNumber(n) {
  return Number(n ?? 0).toLocaleString('en-US');
}

function formatDateShort(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[(m - 1) % 12]} ${d}, ${y}`;
}

function formatDateRange(start, end) {
  if (!start || !end) return 'No active streak';
  if (start === end) return formatDateShort(start);
  return `${formatDateShort(start)} – ${formatDateShort(end)}`;
}

async function wrapSvg({ width, height, title, regularText, boldText, extraCss = '', body }) {
  const fontCss = await buildEmbeddedFontCss({ regularText, boldText });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  <style>
    ${fontCss}
    svg {
      font-family: 'JetBrains Mono', monospace;
    }
    text {
      font-family: 'JetBrains Mono', monospace;
    }
    .pop {
      transform-box: fill-box;
      transform-origin: center;
      animation: sqPop ${CYCLE_SECONDS}s ease-in-out infinite backwards;
    }
    .fade {
      animation: fadeItem ${CYCLE_SECONDS}s ease-in-out infinite backwards;
    }
    @keyframes sqPop {
      0% { opacity: 0; transform: scale(0.35); }
      4% { opacity: 1; transform: scale(1.08); }
      7% { opacity: 1; transform: scale(1); }
      80% { opacity: 1; transform: scale(1); }
      86% { opacity: 0; transform: scale(0.35); }
      100% { opacity: 0; transform: scale(0.35); }
    }
    @keyframes fadeItem {
      0% { opacity: 0; transform: translateY(4px); }
      5% { opacity: 1; transform: translateY(0); }
      80% { opacity: 1; transform: translateY(0); }
      86% { opacity: 0; transform: translateY(2px); }
      100% { opacity: 0; transform: translateY(2px); }
    }
    ${extraCss}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
  </style>
  ${body}
</svg>
`;
}

function cardFrame(width, height, theme) {
  return `<rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="16" fill="${theme.card}" stroke="${theme.border}" stroke-width="1.5"/>`;
}

function sampleBadge(x, y, theme, delay = '0.2s') {
  const w = 98;
  const h = 22;
  return `<g class="fade" style="animation-delay:${delay}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <rect x="${x + 7}" y="${y + 7}" width="8" height="8" rx="1.5" fill="${theme.squares[3]}"/>
    <text x="${x + 20}" y="${y + 15}" font-size="10.5" font-weight="700" fill="${theme.secondary}">Sample data</text>
  </g>`;
}

// 1. HEADER CARD (1280 x 420)
async function renderHeaderCard(config, theme) {
  const width = 1280;
  const height = 420;
  const avatarPath = resolve(ROOT_DIR, config.profile?.avatar ?? 'profile/avtar.jpg');
  const avatarGrid = await generateAvatarGrid(avatarPath, theme, config.profile?.avatarCrop);

  // Portrait 40x40 grid on the left
  const pX = 46;
  const pY = 50;
  const pStep = 8;
  const pSize = 6.6;
  const bucketCount = 24;
  const delayRules = [];
  for (let b = 0; b < bucketCount; b++) {
    const d = ((b / (bucketCount - 1)) * 1.65).toFixed(2);
    delayRules.push(`.ad${b} { animation-delay: ${d}s; }`);
  }

  const portraitRects = avatarGrid
    .map(({ r, c, fill }) => {
      const bucket = Math.min(bucketCount - 1, Math.floor(((r + c) / 78) * bucketCount));
      const x = (pX + c * pStep).toFixed(1);
      const y = (pY + r * pStep).toFixed(1);
      return `<rect class="pop ad${bucket}" x="${x}" y="${y}" width="${pSize}" height="${pSize}" rx="1.5" fill="${fill}"/>`;
    })
    .join('\n    ');

  // Name 5x7 matrix inside a 51x11 contribution grid on the right
  const nameText = config.profile?.name ?? 'Nitin';
  const matrix = renderPixelTextMatrix(nameText);
  const gridCols = Math.max(51, matrix.width + 6);
  const gridRows = 11;
  const colOffset = Math.floor((gridCols - matrix.width) / 2);
  const rowOffset = 2;

  const gX = 412;
  const gY = 50;
  const gStep = 16;
  const gSize = 13;
  const rand = mulberry32(86411);

  const litFill = theme.mode === 'dark' ? theme.squares[3] : theme.squares[3];
  const sweepFill =
    theme.mode === 'dark' ? theme.squares[4] : mixHex(theme.squares[4], '#FFFFFF', 0.12);
  const nameColKeyframes = [];
  const nameColStart = colOffset;
  const nameColEnd = colOffset + matrix.width - 1;

  for (let c = nameColStart; c <= nameColEnd; c++) {
    const tCol = matrix.width > 1 ? (c - nameColStart) / (matrix.width - 1) : 0;
    const igniteStart = 10 + tCol * 14; // 10% -> 24%
    const ignitePeak = igniteStart + 2.8;
    const igniteSettle = igniteStart + 5.2;
    const sweepStart = 30 + tCol * 10; // 30% -> 40%
    const sweepPeak = sweepStart + 2.4;
    const sweepEnd = sweepStart + 5.6;
    const bgSample = theme.squares[Math.floor(rand() * 3)];

    nameColKeyframes.push(`
      .nc-${c} {
        transform-box: fill-box;
        transform-origin: center;
        animation: nameCol-${c} ${CYCLE_SECONDS}s ease-in-out infinite backwards;
        animation-delay: ${(0.1 + (c / gridCols) * 0.6).toFixed(2)}s;
      }
      @keyframes nameCol-${c} {
        0% { opacity: 0; transform: scale(0.35); fill: ${bgSample}; }
        4% { opacity: 1; transform: scale(1); fill: ${bgSample}; }
        ${igniteStart.toFixed(1)}% { opacity: 1; transform: scale(1); fill: ${bgSample}; }
        ${ignitePeak.toFixed(1)}% { opacity: 1; transform: scale(1.13); fill: ${sweepFill}; }
        ${igniteSettle.toFixed(1)}% { opacity: 1; transform: scale(1); fill: ${litFill}; }
        ${sweepStart.toFixed(1)}% { opacity: 1; transform: scale(1); fill: ${litFill}; }
        ${sweepPeak.toFixed(1)}% { opacity: 1; transform: scale(1.1); fill: ${sweepFill}; }
        ${sweepEnd.toFixed(1)}% { opacity: 1; transform: scale(1); fill: ${litFill}; }
        80% { opacity: 1; transform: scale(1); fill: ${litFill}; }
        86% { opacity: 0; transform: scale(0.35); }
        100% { opacity: 0; transform: scale(0.35); }
      }`);
  }

  const nameGridRects = [];
  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const mr = r - rowOffset;
      const mc = c - colOffset;
      const isName =
        mr >= 0 &&
        mr < matrix.height &&
        mc >= 0 &&
        mc < matrix.width &&
        matrix.rows[mr][mc];

      const x = gX + c * gStep;
      const y = gY + r * gStep;

      if (isName) {
        nameGridRects.push(
          `<rect class="nc-${c}" x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="2.6" fill="${litFill}"/>`
        );
      } else {
        const bgLevel = rand() > 0.72 ? 1 : 0;
        const bgOpacity = bgLevel === 0 ? 0.68 : 0.78;
        const d = (0.05 + ((r + c) / (gridRows + gridCols)) * 0.75).toFixed(2);
        nameGridRects.push(
          `<rect class="pop" style="animation-delay:${d}s" x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="2.6" fill="${theme.squares[bgLevel]}" fill-opacity="${bgOpacity}"/>`
        );
      }
    }
  }

  const roleLines = wrapText(config.profile?.role ?? '', 49);
  const roleSvg = roleLines
    .slice(0, 2)
    .map(
      (line, idx) =>
        `<text class="fade" style="animation-delay:${(0.9 + idx * 0.15).toFixed(2)}s" x="412" y="${268 + idx * 30}" font-size="20" font-weight="700" fill="${theme.text}">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  const location = config.profile?.location ?? '';
  const username = config.profile?.github_username ?? '';

  const locationRow = `<g class="fade" style="animation-delay:1.25s">
    <rect x="412" y="344" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
    <rect x="428" y="344" width="12" height="12" rx="2.5" fill="${theme.squares[2]}"/>
    <rect x="444" y="344" width="12" height="12" rx="2.5" fill="${theme.squares[1]}"/>
    <text x="468" y="355" font-size="15.5" font-weight="400" fill="${theme.secondary}">${escapeXml(location)}</text>
    <rect x="640" y="337" width="118" height="26" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
    <text x="699" y="354" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.squares[3]}">@${escapeXml(username)}</text>
  </g>`;

  const body = `
    ${cardFrame(width, height, theme)}
    <g id="avatar-grid">
      ${portraitRects}
    </g>
    <g id="name-grid">
      ${nameGridRects.join('\n    ')}
    </g>
    ${roleSvg}
    ${locationRow}
  `;

  return wrapSvg({
    width,
    height,
    title: `${nameText} — ${config.profile?.role ?? ''}`,
    regularText: `${location}`,
    boldText: `${roleLines.join('')}@${username}`,
    extraCss: `${delayRules.join('\n')}\n${nameColKeyframes.join('\n')}`,
    body,
  });
}

// 2. ABOUT CARD (1280 x 284) — git log --graph panel
async function renderAboutCard(config, theme) {
  const width = 1280;
  const height = 284;
  const items = (config.about ?? []).map((entry) =>
    typeof entry === 'string' ? { message: entry, date: '' } : entry
  );

  const headerY = 38;
  const startY = 86;
  const rowStep = 48;
  const lineX = 52;
  const totalBranchH = Math.max(0, (items.length - 1) * rowStep);

  const regularChars = ['$ git log --graph --oneline --decorate'];
  const boldChars = ['git log', '(HEAD -> main)'];

  const rowsSvg = items
    .map((item, idx) => {
      const y = startY + idx * rowStep;
      const hash = shortHash(item.message);
      const isHead = idx === 0;
      const delay = (0.25 + idx * 0.35).toFixed(2);
      const nodeColor = isHead ? theme.squares[4] : theme.squares[3];
      const msgText = item.message ?? '';
      const dateText = item.date ?? '';

      regularChars.push(msgText, dateText);
      boldChars.push(hash);

      const headBadge = isHead
        ? `<rect x="160" y="${y - 14}" width="124" height="22" rx="5" fill="${theme.squares[0]}" stroke="${theme.squares[3]}" stroke-width="1"/>
           <text x="222" y="${y + 1}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${theme.squares[3]}">(HEAD -&gt; main)</text>`
        : '';

      const msgX = isHead ? 294 : 160;
      const maxMsgChars = isHead ? 105 : 122;
      const trimmedMsg =
        msgText.length > maxMsgChars ? `${msgText.slice(0, maxMsgChars - 1)}…` : msgText;
      regularChars.push(trimmedMsg);

      return `<g>
        <rect class="pop" style="animation-delay:${delay}s" x="${lineX - 6}" y="${y - 9}" width="12" height="12" rx="2.5" fill="${nodeColor}"/>
        ${
          idx === 1
            ? `<rect class="pop" style="animation-delay:0.45s" x="${lineX + 18}" y="${y - 6}" width="7" height="7" rx="1.5" fill="${theme.squares[2]}"/>
               <path class="fade" style="animation-delay:0.45s" d="M ${lineX + 21} ${y - rowStep + 6} L ${lineX + 21} ${y - 2} L ${lineX + 6} ${y - 2}" fill="none" stroke="${theme.squares[2]}" stroke-width="2" stroke-linecap="square"/>`
            : ''
        }
        <g class="fade" style="animation-delay:${(Number(delay) + 0.08).toFixed(2)}s">
          <text x="88" y="${y + 2}" font-size="13" font-weight="700" fill="${theme.squares[3]}">${hash}</text>
          ${headBadge}
          <text x="${msgX}" y="${y + 2}" font-size="13" font-weight="400" fill="${theme.text}">${escapeXml(trimmedMsg)}</text>
          <text x="1234" y="${y + 2}" text-anchor="end" font-size="12.5" font-weight="400" fill="${theme.secondary}">${escapeXml(dateText)}</text>
        </g>
      </g>`;
    })
    .join('\n    ');

  const extraCss = `
    .branch-line {
      transform-box: fill-box;
      transform-origin: top center;
      animation: drawBranch ${CYCLE_SECONDS}s ease-in-out infinite backwards;
      animation-delay: 0.2s;
    }
    @keyframes drawBranch {
      0% { opacity: 0; transform: scaleY(0); }
      14% { opacity: 1; transform: scaleY(1); }
      80% { opacity: 1; transform: scaleY(1); }
      86% { opacity: 0; transform: scaleY(0); }
      100% { opacity: 0; transform: scaleY(0); }
    }
  `;

  const body = `
    ${cardFrame(width, height, theme)}
    <g class="fade" style="animation-delay:0.05s">
      <rect x="34" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="56" y="${headerY - 3}" font-size="13" font-weight="700" fill="${theme.secondary}">$ git log --graph --oneline --decorate</text>
      <rect x="1196" y="25" width="10" height="10" rx="2" fill="${theme.squares[1]}"/>
      <rect x="1212" y="25" width="10" height="10" rx="2" fill="${theme.squares[2]}"/>
      <rect x="1228" y="25" width="10" height="10" rx="2" fill="${theme.squares[3]}"/>
    </g>
    <line x1="34" y1="54" x2="1246" y2="54" stroke="${theme.border}" stroke-width="1"/>
    <rect class="branch-line" x="${lineX - 1.5}" y="${startY}" width="3" height="${totalBranchH}" rx="1.5" fill="${theme.squares[2]}"/>
    ${rowsSvg}
  `;

  return wrapSvg({
    width,
    height,
    title: 'About — git log',
    regularText: regularChars.join(''),
    boldText: boldChars.join(''),
    extraCss,
    body,
  });
}

// 3. STACK CARD (1280 x 362) — 8 square tiles per row, flipping in one by one
async function renderStackCard(config, theme) {
  const width = 1280;
  const items = config.stack ?? [];
  const cols = 8;
  const tileSize = 128;
  const gap = 20;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const startX = Math.round((width - (cols * tileSize + (cols - 1) * gap)) / 2); // 58
  const startY = 66;
  const height = startY + rows * tileSize + (rows - 1) * gap + 32;

  const tilesSvg = items
    .map((name, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = startX + c * (tileSize + gap);
      const y = startY + r * (tileSize + gap);
      const delay = (0.12 + idx * 0.09).toFixed(2);
      const accent = theme.squares[1 + (idx % 3)];
      const iconSvg = renderIconSvg(name, {
        x: x + (tileSize - 40) / 2,
        y: y + 26,
        size: 40,
        color: theme.text,
      });

      return `<g class="tile-flip" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileSize}" height="${tileSize}" rx="12" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1.2"/>
        <rect x="${x + tileSize - 16}" y="${y + 10}" width="6" height="6" rx="1.5" fill="${accent}"/>
        ${iconSvg}
        <text x="${x + tileSize / 2}" y="${y + 98}" text-anchor="middle" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(name)}</text>
      </g>`;
    })
    .join('\n    ');

  const extraCss = `
    .tile-flip {
      transform-box: fill-box;
      transform-origin: center;
      animation: tileFlip ${CYCLE_SECONDS}s ease-in-out infinite backwards;
    }
    @keyframes tileFlip {
      0% { opacity: 0; transform: perspective(600px) rotateY(88deg) scaleX(0.25) scaleY(0.9); }
      5% { opacity: 1; transform: perspective(600px) rotateY(-8deg) scaleX(1.02) scaleY(1.02); }
      8% { opacity: 1; transform: perspective(600px) rotateY(0deg) scaleX(1) scaleY(1); }
      80% { opacity: 1; transform: perspective(600px) rotateY(0deg) scaleX(1) scaleY(1); }
      86% { opacity: 0; transform: perspective(600px) rotateY(-88deg) scaleX(0.25) scaleY(0.9); }
      100% { opacity: 0; transform: perspective(600px) rotateY(-88deg) scaleX(0.25) scaleY(0.9); }
    }
  `;

  const body = `
    ${cardFrame(width, height, theme)}
    <g class="fade" style="animation-delay:0.05s">
      <rect x="58" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="80" y="35" font-size="14" font-weight="700" fill="${theme.text}">Tech Stack</text>
      <text x="1222" y="35" text-anchor="end" font-size="12" font-weight="400" fill="${theme.secondary}">${items.length} tools</text>
    </g>
    ${tilesSvg}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Tech Stack',
    regularText: `${items.length} tools`,
    boldText: `Tech Stack${items.join('')}`,
    extraCss,
    body,
  });
}

// 4. STATS CARD (630 x 350) — half width, towers of stacked blocks (log scale)
async function renderStatsCard(githubData, theme) {
  const width = 630;
  const height = 350;
  const stats = githubData.stats ?? {};
  const metrics = [
    { label: 'Commits', value: stats.commits ?? 0 },
    { label: 'PRs', value: stats.prs ?? 0 },
    { label: 'Issues', value: stats.issues ?? 0 },
    { label: 'Stars', value: stats.stars ?? 0 },
    { label: 'Repos', value: stats.repos ?? 0 },
  ];

  const maxBlocks = 10;
  const maxRef = Math.max(100, ...metrics.map((m) => m.value));
  const blockW = 64;
  const blockH = 14;
  const blockGap = 4;
  const colStep = 108;
  const startX = 66;
  const baselineY = 290;

  const boldChars = ['GitHub Stats'];
  const regChars = [];
  const towersSvg = metrics
    .map((m, colIdx) => {
      const x = startX + colIdx * colStep;
      const blocks =
        m.value <= 0
          ? 0
          : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(m.value + 1) / Math.log10(maxRef + 1)) * maxBlocks)));

      const valStr = formatNumber(m.value);
      boldChars.push(valStr);
      regChars.push(m.label);

      const blockRects = [];
      // Faint guide slots behind tower
      for (let b = 0; b < maxBlocks; b++) {
        const y = baselineY - (b + 1) * (blockH + blockGap);
        blockRects.push(
          `<rect x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${theme.squares[0]}" fill-opacity="0.45"/>`
        );
      }

      for (let b = 0; b < blocks; b++) {
        const y = baselineY - (b + 1) * (blockH + blockGap);
        const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.5));
        const delay = (0.15 + colIdx * 0.14 + b * 0.08).toFixed(2);
        blockRects.push(
          `<rect class="drop" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${theme.squares[shadeIdx]}"/>`
        );
      }

      const topY = baselineY - blocks * (blockH + blockGap) - 10;
      const numDelay = (0.25 + colIdx * 0.14 + blocks * 0.08).toFixed(2);

      return `<g>
        ${blockRects.join('\n        ')}
        <text class="fade" style="animation-delay:${numDelay}s" x="${x + blockW / 2}" y="${topY}" text-anchor="middle" font-size="15" font-weight="700" fill="${theme.text}">${escapeXml(valStr)}</text>
        <text x="${x + blockW / 2}" y="${baselineY + 22}" text-anchor="middle" font-size="12.5" font-weight="400" fill="${theme.secondary}">${escapeXml(m.label)}</text>
      </g>`;
    })
    .join('\n    ');

  const extraCss = `
    .drop {
      transform-box: fill-box;
      transform-origin: center;
      animation: blockDrop ${CYCLE_SECONDS}s ease-in-out infinite backwards;
    }
    @keyframes blockDrop {
      0% { opacity: 0; transform: translateY(-28px) scaleY(0.8); }
      4.5% { opacity: 1; transform: translateY(2px) scaleY(1.04); }
      7% { opacity: 1; transform: translateY(0) scaleY(1); }
      80% { opacity: 1; transform: translateY(0) scaleY(1); }
      86% { opacity: 0; transform: translateY(8px) scaleY(0.85); }
      100% { opacity: 0; transform: translateY(-28px) scaleY(0.8); }
    }
  `;

  if (githubData.isSample) {
    boldChars.push('Sample data');
  }

  const body = `
    ${cardFrame(width, height, theme)}
    <g class="fade" style="animation-delay:0.05s">
      <rect x="30" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="52" y="35" font-size="14" font-weight="700" fill="${theme.text}">GitHub Stats</text>
      <text x="52" y="54" font-size="11.5" font-weight="400" fill="${theme.secondary}">log-scale block towers</text>
    </g>
    ${githubData.isSample ? sampleBadge(width - 126, 20, theme) : ''}
    ${towersSvg}
  `;

  return wrapSvg({
    width,
    height,
    title: 'GitHub Stats',
    regularText: `${regChars.join('')}log-scale block towers`,
    boldText: boldChars.join(''),
    extraCss,
    body,
  });
}

// 5. LANGUAGES CARD (630 x 350) — half width, 10x10 grid where each square is 1%
async function renderLanguagesCard(githubData, theme) {
  const width = 630;
  const height = 350;
  const items = allocateHundredSquares(githubData.languages ?? []);

  const langPalette =
    theme.mode === 'light'
      ? ['#4C1D95', '#7C3AED', '#A855F7', '#6366F1', '#8B7BA8', '#D4C4E8']
      : ['#D2B8FF', '#9D6BFF', '#C084FC', '#818CF8', '#A695BC', '#432B63'];

  const gridCells = [];
  let cursor = 0;
  items.forEach((lang, idx) => {
    const fill = langPalette[idx % langPalette.length];
    lang.swatch = fill;
    for (let k = 0; k < lang.count && cursor < 100; k++) {
      gridCells.push({ index: cursor, fill });
      cursor += 1;
    }
  });
  while (gridCells.length < 100) {
    gridCells.push({ index: gridCells.length, fill: theme.squares[0] });
  }

  const gX = 34;
  const gY = 82;
  const step = 22;
  const sqSize = 18;

  const rectsSvg = gridCells
    .map(({ index, fill }) => {
      const r = Math.floor(index / 10);
      const c = index % 10;
      const x = gX + c * step;
      const y = gY + r * step;
      const delay = (0.12 + index * 0.017).toFixed(2);
      return `<rect class="pop" style="animation-delay:${delay}s" x="${x}" y="${y}" width="${sqSize}" height="${sqSize}" rx="3.5" fill="${fill}"/>`;
    })
    .join('\n    ');

  const regChars = ['each square = 1%'];
  const boldChars = ['Top Languages'];
  if (githubData.isSample) boldChars.push('Sample data');

  const legendSvg = items
    .map((lang, idx) => {
      const y = 104 + idx * 36;
      const pctStr = `${lang.pct.toFixed(1)}%`;
      const delay = (0.35 + idx * 0.14).toFixed(2);
      regChars.push(lang.name);
      boldChars.push(pctStr);
      return `<g class="fade" style="animation-delay:${delay}s">
        <rect x="284" y="${y - 12}" width="14" height="14" rx="3" fill="${lang.swatch}"/>
        <text x="308" y="${y}" font-size="13.5" font-weight="400" fill="${theme.text}">${escapeXml(lang.name)}</text>
        <text x="596" y="${y}" text-anchor="end" font-size="13.5" font-weight="700" fill="${theme.text}">${pctStr}</text>
      </g>`;
    })
    .join('\n    ');

  const body = `
    ${cardFrame(width, height, theme)}
    <g class="fade" style="animation-delay:0.05s">
      <rect x="30" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="52" y="35" font-size="14" font-weight="700" fill="${theme.text}">Top Languages</text>
      <text x="52" y="54" font-size="11.5" font-weight="400" fill="${theme.secondary}">each square = 1%</text>
    </g>
    ${githubData.isSample ? sampleBadge(width - 126, 20, theme) : ''}
    ${rectsSvg}
    ${legendSvg}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Top Languages',
    regularText: regChars.join(''),
    boldText: boldChars.join(''),
    body,
  });
}

// 6. STREAK CARD (1280 x 300) — full year graph + longest streak animation + stats beside it
async function renderStreakCard(githubData, theme) {
  const width = 1280;
  const height = 300;
  const weeks = githubData.calendar?.weeks ?? [];
  const totalContrib = githubData.calendar?.totalContributions ?? 0;
  const { longestStreak, currentStreak, rangeStart, rangeEnd } = computeStreaks(weeks);

  const gX = 64;
  const gY = 92;
  const step = 15;
  const sq = 12;

  const streakDatesList = [...longestStreak.dates];
  const streakOrder = new Map(streakDatesList.map((d, i) => [d, i]));
  const streakCount = Math.max(1, streakDatesList.length);

  const weekBuckets = 20;
  const weekCss = [];
  for (let b = 0; b < weekBuckets; b++) {
    const d = (0.08 + (b / (weekBuckets - 1)) * 0.78).toFixed(2);
    weekCss.push(`.wk${b} { animation-delay: ${d}s; }`);
  }

  const streakHighlightFill =
    theme.mode === 'dark' ? mixHex(theme.squares[4], '#FFFFFF', 0.16) : theme.squares[4];
  const streakPulseFill =
    theme.mode === 'dark' ? mixHex(theme.squares[4], '#FFFFFF', 0.45) : theme.squares[3];

  const streakCss = [];
  const calendarSquares = [];
  const monthLabels = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let lastMonth = -1;

  weeks.slice(-53).forEach((week, wIdx) => {
    const firstDay = week.contributionDays?.[0];
    if (firstDay?.date) {
      const m = Number(firstDay.date.slice(5, 7)) - 1;
      if (m !== lastMonth && wIdx < 51) {
        monthLabels.push({ x: gX + wIdx * step, label: monthNames[m] });
        lastMonth = m;
      }
    }

    (week.contributionDays ?? []).forEach((day, dIdx) => {
      const x = gX + wIdx * step;
      const y = gY + dIdx * step;
      const level = levelToIndex(day.contributionLevel);
      const baseFill = theme.squares[level];
      const isLongest = streakOrder.has(day.date);

      if (isLongest) {
        const ord = streakOrder.get(day.date);
        const t = streakCount > 1 ? ord / (streakCount - 1) : 0;
        const lightAt = 12 + t * 14; // 12% -> 26% (one day at a time after graph builds)
        const peakAt = lightAt + 2.4;
        const settleAt = lightAt + 5.0;
        const delay = (0.08 + (wIdx / 52) * 0.75).toFixed(2);
        const cls = `st-${ord}`;

        streakCss.push(`
          .${cls} {
            transform-box: fill-box;
            transform-origin: center;
            animation: ${cls}-kf ${CYCLE_SECONDS}s ease-in-out infinite backwards;
            animation-delay: ${delay}s;
          }
          @keyframes ${cls}-kf {
            0% { opacity: 0; transform: scale(0.35); fill: ${baseFill}; }
            4% { opacity: 1; transform: scale(1); fill: ${baseFill}; }
            ${lightAt.toFixed(1)}% { opacity: 1; transform: scale(1); fill: ${baseFill}; }
            ${peakAt.toFixed(1)}% { opacity: 1; transform: scale(1.22); fill: ${streakPulseFill}; }
            ${settleAt.toFixed(1)}% { opacity: 1; transform: scale(1); fill: ${streakHighlightFill}; }
            80% { opacity: 1; transform: scale(1); fill: ${streakHighlightFill}; }
            86% { opacity: 0; transform: scale(0.35); fill: ${baseFill}; }
            100% { opacity: 0; transform: scale(0.35); fill: ${baseFill}; }
          }
        `);

        calendarSquares.push(
          `<rect class="${cls}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${streakHighlightFill}" stroke="${theme.text}" stroke-opacity="0.35" stroke-width="0.9"/>`
        );
      } else {
        const bucket = Math.min(weekBuckets - 1, Math.floor((wIdx / Math.max(1, weeks.length)) * weekBuckets));
        calendarSquares.push(
          `<rect class="pop wk${bucket}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="2.5" fill="${baseFill}"/>`
        );
      }
    });
  });

  const monthsSvg = monthLabels
    .map(
      (m) =>
        `<text x="${m.x}" y="${gY - 12}" font-size="10.5" font-weight="400" fill="${theme.secondary}">${m.label}</text>`
    )
    .join('\n    ');

  const dayLabelsSvg = [
    { row: 1, label: 'Mon' },
    { row: 3, label: 'Wed' },
    { row: 5, label: 'Fri' },
  ]
    .map(
      (d) =>
        `<text x="${gX - 8}" y="${gY + d.row * step + 10}" text-anchor="end" font-size="10" font-weight="400" fill="${theme.secondary}">${d.label}</text>`
    )
    .join('\n    ');

  // Right side metric tiles (x = 890 .. 1246)
  const cards = [
    {
      title: 'Total Contributions',
      value: formatNumber(totalContrib),
      sub: formatDateRange(rangeStart, rangeEnd),
      accent: theme.squares[2],
    },
    {
      title: 'Current Streak',
      value: `${currentStreak.length} days`,
      sub: formatDateRange(currentStreak.start, currentStreak.end),
      accent: theme.squares[3],
    },
    {
      title: 'Longest Streak',
      value: `${longestStreak.length} days`,
      sub: formatDateRange(longestStreak.start, longestStreak.end),
      accent: streakHighlightFill,
    },
  ];

  const regChars = ['MonWedFri', ...monthLabels.map((m) => m.label), 'year contribution activity & streaks'];
  const boldChars = ['Contribution Streak'];
  if (githubData.isSample) boldChars.push('Sample data');

  const metricsSvg = cards
    .map((card, idx) => {
      const y = 72 + idx * 68;
      const delay = (0.45 + idx * 0.22).toFixed(2);
      regChars.push(card.title, card.sub);
      boldChars.push(card.value);
      return `<g class="fade" style="animation-delay:${delay}s">
        <rect x="890" y="${y}" width="356" height="58" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <rect x="904" y="${y + 13}" width="10" height="32" rx="2.5" fill="${card.accent}"/>
        <text x="924" y="${y + 24}" font-size="11.5" font-weight="400" fill="${theme.secondary}">${escapeXml(card.title)}</text>
        <text x="924" y="${y + 44}" font-size="11" font-weight="400" fill="${theme.secondary}">${escapeXml(card.sub)}</text>
        <text x="1232" y="${y + 35}" text-anchor="end" font-size="18" font-weight="700" fill="${theme.text}">${escapeXml(card.value)}</text>
      </g>`;
    })
    .join('\n    ');

  const body = `
    ${cardFrame(width, height, theme)}
    <g class="fade" style="animation-delay:0.05s">
      <rect x="34" y="24" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="56" y="35" font-size="14" font-weight="700" fill="${theme.text}">Contribution Streak</text>
      <text x="234" y="35" font-size="12" font-weight="400" fill="${theme.secondary}">year contribution activity &amp; streaks</text>
    </g>
    ${githubData.isSample ? sampleBadge(width - 132, 20, theme) : ''}
    ${monthsSvg}
    ${dayLabelsSvg}
    ${calendarSquares.join('\n    ')}
    <g class="fade" style="animation-delay:0.5s">
      <text x="${gX}" y="${gY + 7 * step + 28}" font-size="11" font-weight="400" fill="${theme.secondary}">Less</text>
      ${theme.squares
        .map(
          (sqFill, i) =>
            `<rect x="${gX + 36 + i * 16}" y="${gY + 7 * step + 18}" width="12" height="12" rx="2.5" fill="${sqFill}"/>`
        )
        .join('')}
      <text x="${gX + 122}" y="${gY + 7 * step + 28}" font-size="11" font-weight="400" fill="${theme.secondary}">More</text>
      <rect x="${gX + 186}" y="${gY + 7 * step + 18}" width="12" height="12" rx="2.5" fill="${streakHighlightFill}" stroke="${theme.text}" stroke-opacity="0.35" stroke-width="0.9"/>
      <text x="${gX + 204}" y="${gY + 7 * step + 28}" font-size="11" font-weight="400" fill="${theme.secondary}">Longest streak</text>
    </g>
    ${metricsSvg}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Contribution Streak',
    regularText: `${regChars.join('')}LessMoreLongest streak`,
    boldText: boldChars.join(''),
    extraCss: `${weekCss.join('\n')}\n${streakCss.join('\n')}`,
    body,
  });
}

// 7a. PROJECTS HEADING CARD (1280 x 72)
async function renderProjectsHeadingCard(config, theme) {
  const width = 1280;
  const height = 72;
  const count = (config.projects ?? []).length;

  const squaresBar = Array.from({ length: 12 }, (_, i) => {
    const shade = theme.squares[1 + (i % 4)];
    const delay = (0.1 + i * 0.06).toFixed(2);
    return `<rect class="pop" style="animation-delay:${delay}s" x="${1036 + i * 17}" y="29" width="12" height="12" rx="2.5" fill="${shade}"/>`;
  }).join('');

  const body = `
    ${cardFrame(width, height, theme)}
    <g class="fade" style="animation-delay:0.05s">
      <rect x="34" y="24" width="10" height="10" rx="2" fill="${theme.squares[2]}"/>
      <rect x="47" y="24" width="10" height="10" rx="2" fill="${theme.squares[3]}"/>
      <rect x="34" y="37" width="10" height="10" rx="2" fill="${theme.squares[4]}"/>
      <rect x="47" y="37" width="10" height="10" rx="2" fill="${theme.squares[1]}"/>
      <text x="72" y="42" font-size="16" font-weight="700" fill="${theme.text}">Featured Projects</text>
      <text x="256" y="41" font-size="12.5" font-weight="400" fill="${theme.secondary}">${count} selected repositories &amp; research builds</text>
    </g>
    ${squaresBar}
  `;

  return wrapSvg({
    width,
    height,
    title: 'Featured Projects',
    regularText: `${count} selected repositories & research builds`,
    boldText: 'Featured Projects',
    body,
  });
}

// 7b. PROJECT CARD (630 x 240) — half width
async function renderProjectCard(project, index, theme) {
  const width = 630;
  const height = 240;

  const langColors = {
    Python: '#3572A5',
    TypeScript: '#3178C6',
    JavaScript: '#EAB308',
    Java: '#B07219',
    Rust: '#DEA584',
  };
  const langDot = langColors[project.language] ?? theme.squares[3];
  const descLines = wrapText(project.description ?? '', 56).slice(0, 3);
  const hasLink = typeof project.link === 'string' && project.link.trim().length > 0;

  const cornerSquares = Array.from({ length: 4 }, (_, i) => {
    const shade = theme.squares[1 + ((index + i) % 4)];
    const delay = (0.1 + i * 0.08).toFixed(2);
    return `<rect class="pop" style="animation-delay:${delay}s" x="${width - 34 - i * 16}" y="28" width="10" height="10" rx="2" fill="${shade}"/>`;
  }).join('');

  const descSvg = descLines
    .map(
      (line, idx) =>
        `<text class="fade" style="animation-delay:${(0.2 + idx * 0.08).toFixed(2)}s" x="30" y="${88 + idx * 24}" font-size="13.5" font-weight="400" fill="${theme.secondary}">${escapeXml(line)}</text>`
    )
    .join('\n    ');

  let tagX = 160;
  const tags = project.tags ?? [];
  const tagsSvg = tags
    .map((tag, idx) => {
      const tagW = Math.max(66, tag.length * 7.8 + 22);
      const curX = tagX;
      tagX += tagW + 8;
      const delay = (0.38 + idx * 0.1).toFixed(2);
      return `<g class="fade" style="animation-delay:${delay}s">
        <rect x="${curX}" y="182" width="${tagW.toFixed(0)}" height="26" rx="6" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${(curX + tagW / 2).toFixed(1)}" y="199" text-anchor="middle" font-size="11.5" font-weight="400" fill="${theme.text}">${escapeXml(tag)}</text>
      </g>`;
    })
    .join('\n    ');

  const statusTag = hasLink ? 'repo ->' : 'research';

  const body = `
    ${cardFrame(width, height, theme)}
    <g class="fade" style="animation-delay:0.06s">
      <rect x="30" y="27" width="14" height="14" rx="3" fill="${theme.squares[3]}"/>
      <text x="54" y="40" font-size="18" font-weight="700" fill="${theme.text}">${escapeXml(project.name)}</text>
    </g>
    ${cornerSquares}
    ${descSvg}
    <g class="fade" style="animation-delay:0.3s">
      <rect x="30" y="188" width="12" height="12" rx="3" fill="${langDot}"/>
      <text x="50" y="199" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(project.language ?? '')}</text>
    </g>
    ${tagsSvg}
    <text class="fade" style="animation-delay:0.55s" x="${width - 30}" y="199" text-anchor="end" font-size="11" font-weight="400" fill="${theme.secondary}">${escapeXml(statusTag)}</text>
  `;

  return wrapSvg({
    width,
    height,
    title: `${project.name} — ${project.language}`,
    regularText: `${descLines.join('')}${tags.join('')}${statusTag}`,
    boldText: `${project.name}${project.language ?? ''}`,
    body,
  });
}

// 8. LINK BUTTON CARD (300 x 88) — 23% width in README
async function renderLinkCard(linkItem, index, theme) {
  const width = 300;
  const height = 88;

  const iconSvg = renderIconSvg(linkItem.iconKey, {
    x: 31,
    y: 31,
    size: 26,
    color: theme.text,
  });

  const accentSquares = Array.from({ length: 3 }, (_, i) => {
    const shade = theme.squares[1 + ((index + i) % 3)];
    const delay = (0.15 + i * 0.1).toFixed(2);
    return `<rect class="pop" style="animation-delay:${delay}s" x="${width - 26 - i * 12}" y="16" width="8" height="8" rx="1.8" fill="${shade}"/>`;
  }).join('');

  const body = `
    ${cardFrame(width, height, theme)}
    <g class="pop" style="animation-delay:${(0.08 + index * 0.08).toFixed(2)}s">
      <rect x="20" y="20" width="48" height="48" rx="10" fill="${theme.squares[0]}" stroke="${theme.border}" stroke-width="1"/>
      ${iconSvg}
    </g>
    <g class="fade" style="animation-delay:${(0.18 + index * 0.08).toFixed(2)}s">
      <text x="82" y="40" font-size="15" font-weight="700" fill="${theme.text}">${escapeXml(linkItem.label)}</text>
      <text x="82" y="60" font-size="11.5" font-weight="400" fill="${theme.secondary}">${escapeXml(linkItem.subtitle)}</text>
    </g>
    ${accentSquares}
  `;

  return wrapSvg({
    width,
    height,
    title: `${linkItem.label} — ${linkItem.subtitle}`,
    regularText: linkItem.subtitle,
    boldText: linkItem.label,
    body,
  });
}

// 9. FOOTER CARD (1280 x 96)
async function renderFooterCard(theme) {
  const width = 1280;
  const height = 96;
  const barCount = 26;
  const barStartX = 326;
  const barStep = 23;
  const barSq = 17;

  const barRects = Array.from({ length: barCount }, (_, i) => {
    const shadeIdx = Math.min(4, 1 + Math.floor((i / (barCount - 1)) * 3.8));
    const delay = (0.2 + i * 0.06).toFixed(2);
    return `<rect class="pop" style="animation-delay:${delay}s" x="${barStartX + i * barStep}" y="39" width="${barSq}" height="${barSq}" rx="3" fill="${theme.squares[shadeIdx]}"/>`;
  }).join('\n    ');

  const doneDelay = (0.2 + barCount * 0.06 + 0.1).toFixed(2);

  const body = `
    ${cardFrame(width, height, theme)}
    <g class="fade" style="animation-delay:0.05s">
      <rect x="34" y="42" width="12" height="12" rx="2.5" fill="${theme.squares[3]}"/>
      <text x="58" y="53" font-size="15" font-weight="700" fill="${theme.text}">$ git push origin main</text>
    </g>
    ${Array.from({ length: barCount }, (_, i) => `<rect x="${barStartX + i * barStep}" y="39" width="${barSq}" height="${barSq}" rx="3" fill="${theme.squares[0]}" fill-opacity="0.55"/>`).join('')}
    ${barRects}
    <g class="fade" style="animation-delay:${doneDelay}s">
      <rect x="946" y="33" width="10" height="30" rx="2.5" fill="${theme.squares[4]}"/>
      <text x="970" y="53" font-size="15" font-weight="700" fill="${theme.squares[3]}">Everything up-to-date</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    title: 'git push origin main — Everything up-to-date',
    regularText: '',
    boldText: '$ git push origin main Everything up-to-date',
    body,
  });
}

function pictureTag({ lightPath, darkPath, alt, width }) {
  return `<picture><source media="(prefers-color-scheme: dark)" srcset="${darkPath}"><source media="(prefers-color-scheme: light)" srcset="${lightPath}"><img alt="${escapeXml(alt)}" src="${lightPath}" width="${width}"></picture>`;
}

function buildReadme(config) {
  const name = config.profile?.name ?? 'Nitin';
  const username = config.profile?.github_username ?? 'nitin864';
  const projects = config.projects ?? [];
  const links = config.links ?? {};

  const projectTags = projects.map((p) => {
    const slug = slugify(p.name);
    const pic = pictureTag({
      lightPath: `profile/cards/project-${slug}-light.svg`,
      darkPath: `profile/cards/project-${slug}-dark.svg`,
      alt: `${p.name}: ${p.description}`,
      width: '49%',
    });
    return typeof p.link === 'string' && p.link.trim()
      ? `<a href="${escapeXml(p.link.trim())}">${pic}</a>`
      : pic;
  });

  const projectRows = [];
  for (let i = 0; i < projectTags.length; i += 2) {
    const pair = projectTags.slice(i, i + 2).join('\n  ');
    projectRows.push(`<p align="center">\n  ${pair}\n</p>`);
  }

  const linkDefs = [
    { key: 'github', label: 'GitHub', href: links.github },
    { key: 'linkedin', label: 'LinkedIn', href: links.linkedin },
    { key: 'email', label: 'Email', href: links.email ? `mailto:${links.email}` : '' },
    { key: 'portfolio', label: 'Portfolio', href: links.portfolio },
  ].filter((l) => l.href);

  const linkTags = linkDefs
    .map(
      (l) =>
        `<a href="${escapeXml(l.href)}">${pictureTag({
          lightPath: `profile/cards/link-${l.key}-light.svg`,
          darkPath: `profile/cards/link-${l.key}-dark.svg`,
          alt: `${l.label} link for ${name}`,
          width: '23%',
        })}</a>`
    )
    .join('\n  ');

  return `<p align="center">
  ${pictureTag({
    lightPath: 'profile/cards/header-light.svg',
    darkPath: 'profile/cards/header-dark.svg',
    alt: `${name} (@${username}) — ${config.profile?.role ?? ''}`,
    width: '100%',
  })}
</p>

<p align="center">
  ${pictureTag({
    lightPath: 'profile/cards/about-light.svg',
    darkPath: 'profile/cards/about-dark.svg',
    alt: `About ${name} as a git log graph`,
    width: '100%',
  })}
</p>

<p align="center">
  ${pictureTag({
    lightPath: 'profile/cards/stack-light.svg',
    darkPath: 'profile/cards/stack-dark.svg',
    alt: `Tech stack: ${(config.stack ?? []).join(', ')}`,
    width: '100%',
  })}
</p>

<p align="center">
  ${pictureTag({
    lightPath: 'profile/cards/stats-light.svg',
    darkPath: 'profile/cards/stats-dark.svg',
    alt: `${name}'s GitHub stats (commits, PRs, issues, stars, repos)`,
    width: '49%',
  })}
  ${pictureTag({
    lightPath: 'profile/cards/languages-light.svg',
    darkPath: 'profile/cards/languages-dark.svg',
    alt: `${name}'s top GitHub languages`,
    width: '49%',
  })}
</p>

<p align="center">
  ${pictureTag({
    lightPath: 'profile/cards/streak-light.svg',
    darkPath: 'profile/cards/streak-dark.svg',
    alt: `${name}'s yearly contribution graph and streak stats`,
    width: '100%',
  })}
</p>

<p align="center">
  ${pictureTag({
    lightPath: 'profile/cards/projects-heading-light.svg',
    darkPath: 'profile/cards/projects-heading-dark.svg',
    alt: 'Featured Projects heading',
    width: '100%',
  })}
</p>

${projectRows.join('\n\n')}

<p align="center">
  ${linkTags}
</p>

<p align="center">
  ${pictureTag({
    lightPath: 'profile/cards/footer-light.svg',
    darkPath: 'profile/cards/footer-dark.svg',
    alt: 'git push origin main — Everything up-to-date',
    width: '100%',
  })}
</p>
`;
}

async function loadGithubData(config) {
  try {
    await access(DATA_PATH);
    const raw = JSON.parse(await readFile(DATA_PATH, 'utf8'));
    return { ...raw, isSample: false };
  } catch {
    return buildSampleGithubData(config.profile?.github_username);
  }
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const githubData = await loadGithubData(config);
  await mkdir(CARDS_DIR, { recursive: true });

  const links = config.links ?? {};
  const linkItems = [
    {
      key: 'github',
      iconKey: 'github',
      label: 'GitHub',
      subtitle: `@${config.profile?.github_username ?? 'nitin864'}`,
    },
    {
      key: 'linkedin',
      iconKey: 'linkedin',
      label: 'LinkedIn',
      subtitle: '/in/nitin864',
    },
    {
      key: 'email',
      iconKey: 'email',
      label: 'Email',
      subtitle: links.email ?? '',
    },
    {
      key: 'portfolio',
      iconKey: 'portfolio',
      label: 'Portfolio',
      subtitle: (links.portfolio ?? '').replace(/^https?:\/\//, '').replace(/\/$/, ''),
    },
  ];

  const written = [];

  for (const mode of ['light', 'dark']) {
    const theme = getTheme(config, mode);
    const outputs = [
      [`header-${mode}.svg`, await renderHeaderCard(config, theme)],
      [`about-${mode}.svg`, await renderAboutCard(config, theme)],
      [`stack-${mode}.svg`, await renderStackCard(config, theme)],
      [`stats-${mode}.svg`, await renderStatsCard(githubData, theme)],
      [`languages-${mode}.svg`, await renderLanguagesCard(githubData, theme)],
      [`streak-${mode}.svg`, await renderStreakCard(githubData, theme)],
      [`projects-heading-${mode}.svg`, await renderProjectsHeadingCard(config, theme)],
      [`footer-${mode}.svg`, await renderFooterCard(theme)],
    ];

    for (let i = 0; i < (config.projects ?? []).length; i++) {
      const project = config.projects[i];
      outputs.push([
        `project-${slugify(project.name)}-${mode}.svg`,
        await renderProjectCard(project, i, theme),
      ]);
    }

    for (let i = 0; i < linkItems.length; i++) {
      const item = linkItems[i];
      outputs.push([
        `link-${item.key}-${mode}.svg`,
        await renderLinkCard(item, i, theme),
      ]);
    }

    for (const [filename, svg] of outputs) {
      const target = resolve(CARDS_DIR, filename);
      await writeFile(target, svg, 'utf8');
      written.push(filename);
    }
  }

  const readme = buildReadme(config);
  await writeFile(README_PATH, readme, 'utf8');

  console.log(
    `Rendered ${written.length} SVG cards (${githubData.isSample ? 'sample data' : 'live GitHub data'}) and updated README.md.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
