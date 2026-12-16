import * as simpleIcons from 'simple-icons';

const SIMPLE_ICON_MAP = {
  'spring boot': 'siSpringboot',
  python: 'siPython',
  fastapi: 'siFastapi',
  javascript: 'siJavascript',
  typescript: 'siTypescript',
  'node.js': 'siNodedotjs',
  nodejs: 'siNodedotjs',
  'express.js': 'siExpress',
  express: 'siExpress',
  react: 'siReact',
  postgresql: 'siPostgresql',
  postgres: 'siPostgresql',
  mongodb: 'siMongodb',
  firebase: 'siFirebase',
  docker: 'siDocker',
  linux: 'siLinux',
  git: 'siGit',
  kafka: 'siApachekafka',
  github: 'siGithub',
  email: 'siGmail',
  gmail: 'siGmail',
};

// Simple crisp 24x24 line icons for items missing from simple-icons
const LINE_ICONS = {
  java: `<g fill="none" stroke="CURRENT_COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M6 10h9v5a4.5 4.5 0 0 1-9 0v-5z"/>
    <path d="M15 11h2a2 2 0 0 1 0 4h-2"/>
    <path d="M4.5 20h12"/>
    <path d="M8.5 7c0-1.4 1.5-1.8 1.5-3.2"/>
    <path d="M12 7c0-1.4 1.5-1.8 1.5-3.2"/>
  </g>`,
  linkedin: `<g fill="none" stroke="CURRENT_COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="3.5"/>
    <path d="M8 10.5v6"/>
    <circle cx="8" cy="7.5" r="0.9" fill="CURRENT_COLOR" stroke="none"/>
    <path d="M12 16.5v-6"/>
    <path d="M12 12.5a2.5 2.5 0 0 1 5 0v4"/>
  </g>`,
  portfolio: `<g fill="none" stroke="CURRENT_COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="9"/>
    <path d="M3.6 9h16.8"/>
    <path d="M3.6 15h16.8"/>
    <path d="M12 3a13 13 0 0 0 0 18"/>
    <path d="M12 3a13 13 0 0 1 0 18"/>
  </g>`,
  emailFallback: `<g fill="none" stroke="CURRENT_COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="5" width="18" height="14" rx="2.5"/>
    <path d="M4 6.5l8 6 8-6"/>
  </g>`,
  genericCode: `<g fill="none" stroke="CURRENT_COLOR" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M8 8l-4 4 4 4"/>
    <path d="M16 8l4 4-4 4"/>
    <path d="M13.5 6l-3 12"/>
  </g>`,
};

export function renderIconSvg(name, { x = 0, y = 0, size = 24, color = '#1E0B0C' } = {}) {
  const key = String(name).trim().toLowerCase();
  const siExport = SIMPLE_ICON_MAP[key];
  const scale = size / 24;

  if (siExport && simpleIcons[siExport]) {
    const icon = simpleIcons[siExport];
    return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">
      <path d="${icon.path}" fill="${color}" />
    </g>`;
  }

  const lineTemplate = LINE_ICONS[key] ?? LINE_ICONS.genericCode;
  const content = lineTemplate.replaceAll('CURRENT_COLOR', color);
  return `<g transform="translate(${x}, ${y}) scale(${scale.toFixed(4)})">${content}</g>`;
}

