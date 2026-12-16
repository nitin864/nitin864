import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FONT_DIR = resolve(
  __dirname,
  '..',
  '..',
  'node_modules',
  '@fontsource',
  'jetbrains-mono',
  'files'
);

let fontBuffersPromise = null;

async function loadFontBuffers() {
  if (!fontBuffersPromise) {
    fontBuffersPromise = Promise.all([
      readFile(resolve(FONT_DIR, 'jetbrains-mono-latin-400-normal.woff2')),
      readFile(resolve(FONT_DIR, 'jetbrains-mono-latin-700-normal.woff2')),
    ]).then(([regular, bold]) => ({ regular, bold }));
  }
  return fontBuffersPromise;
}

export async function buildEmbeddedFontCss({ regularText = '', boldText = '' }) {
  const { regular, bold } = await loadFontBuffers();
  const rules = [];

  const uniqueChars = (str) => [...new Set([...String(str)])].join('');
  const regChars = uniqueChars(regularText || ' ');
  const boldChars = uniqueChars(boldText || '');

  if (regChars.length > 0) {
    const subReg = await subsetFont(regular, regChars, { targetFormat: 'woff2' });
    rules.push(`@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  src: url('data:font/woff2;base64,${Buffer.from(subReg).toString('base64')}') format('woff2');
}`);
  }

  if (boldChars.length > 0) {
    const subBold = await subsetFont(bold, boldChars, { targetFormat: 'woff2' });
    rules.push(`@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  src: url('data:font/woff2;base64,${Buffer.from(subBold).toString('base64')}') format('woff2');
}`);
  }

  return rules.join('\n');
}

