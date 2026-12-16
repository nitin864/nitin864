import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.svg': 'image/svg+xml; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function renderPreviewHtml(config) {
  const projects = config.projects ?? [];
  const projectSlug = (name) =>
    String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

  const buildStack = (mode) => {
    const projectRows = [];
    for (let i = 0; i < projects.length; i += 2) {
      const pair = projects
        .slice(i, i + 2)
        .map((p) => {
          const img = `<img src="/profile/cards/project-${projectSlug(p.name)}-${mode}.svg" alt="${p.name}" width="49%" />`;
          return p.link ? `<a href="${p.link}" target="_blank" rel="noreferrer">${img}</a>` : img;
        })
        .join('\n          ');
      projectRows.push(`<p class="row-pair">\n          ${pair}\n        </p>`);
    }

    const links = config.links ?? {};
    const linkItems = [
      { key: 'github', href: links.github },
      { key: 'linkedin', href: links.linkedin },
      { key: 'email', href: links.email ? `mailto:${links.email}` : '' },
      { key: 'portfolio', href: links.portfolio },
    ].filter((l) => l.href);

    const linkRow = linkItems
      .map(
        (l) =>
          `<a href="${l.href}" target="_blank" rel="noreferrer"><img src="/profile/cards/link-${l.key}-${mode}.svg" alt="${l.key}" width="23%" /></a>`
      )
      .join('\n          ');

    return `
      <section class="gh-frame gh-${mode}">
        <div class="gh-header">
          <span class="gh-dot"></span>
          <span>${config.profile?.github_username ?? 'nitin864'} / README.md — <strong>${mode}</strong> mode (GitHub README width: 896px)</span>
        </div>
        <div class="markdown-body">
          <p><img src="/profile/cards/header-${mode}.svg" alt="Header" width="100%" /></p>
          <p><img src="/profile/cards/about-${mode}.svg" alt="About" width="100%" /></p>
          <p><img src="/profile/cards/stack-${mode}.svg" alt="Stack" width="100%" /></p>
          <p class="row-pair">
            <img src="/profile/cards/stats-${mode}.svg" alt="Stats" width="49%" />
            <img src="/profile/cards/languages-${mode}.svg" alt="Languages" width="49%" />
          </p>
          <p><img src="/profile/cards/streak-${mode}.svg" alt="Streak" width="100%" /></p>
          <p><img src="/profile/cards/projects-heading-${mode}.svg" alt="Projects heading" width="100%" /></p>
          ${projectRows.join('\n          ')}
          <p class="row-links">
            ${linkRow}
          </p>
          <p><img src="/profile/cards/footer-${mode}.svg" alt="Footer" width="100%" /></p>
        </div>
      </section>
    `;
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${config.profile?.github_username ?? 'nitin864'} — GitHub Profile README Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 20px 64px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #161b22;
      color: #e6edf3;
    }
    .toolbar {
      max-width: 936px;
      margin: 0 auto 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .toolbar h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
    }
    .btns {
      display: flex;
      gap: 8px;
    }
    button {
      background: #21262d;
      color: #e6edf3;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 6px 12px;
      font-size: 13px;
      cursor: pointer;
    }
    button.active {
      background: #e1141a;
      border-color: #e1141a;
      color: #fff;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 36px;
      align-items: center;
    }
    .gh-frame {
      width: 100%;
      max-width: 936px;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid #30363d;
    }
    .gh-light {
      background: #ffffff;
      color: #1f2328;
      border-color: #d0d7de;
    }
    .gh-dark {
      background: #0d1117;
      color: #e6edf3;
      border-color: #30363d;
    }
    .gh-header {
      padding: 10px 20px;
      font-size: 12px;
      border-bottom: 1px solid rgba(128, 128, 128, 0.25);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .gh-dot {
      width: 10px;
      height: 10px;
      border-radius: 2px;
      background: #e1141a;
      display: inline-block;
    }
    .markdown-body {
      max-width: 896px;
      margin: 0 auto;
      padding: 20px;
    }
    .markdown-body p {
      margin: 0 0 12px;
      text-align: center;
    }
    .markdown-body p:last-child {
      margin-bottom: 0;
    }
    .row-pair, .row-links {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1.5%;
    }
    .row-pair > a,
    .row-pair > img {
      display: block;
      width: 49%;
    }
    .row-pair > a > img {
      width: 100%;
    }
    .row-links > a {
      display: block;
      width: 23%;
    }
    .row-links > a > img {
      width: 100%;
    }
    img {
      display: inline-block;
      height: auto;
      vertical-align: middle;
    }
    .hidden { display: none; }
  </style>
</head>
<body>
  <div class="toolbar">
    <h1>GitHub Profile README Preview (896px markdown width)</h1>
    <div class="btns">
      <button class="active" onclick="setMode('both', this)">Both</button>
      <button onclick="setMode('light', this)">Light</button>
      <button onclick="setMode('dark', this)">Dark</button>
    </div>
  </div>
  <div class="stack">
    <div id="wrap-light" style="width:100%;display:flex;justify-content:center;">${buildStack('light')}</div>
    <div id="wrap-dark" style="width:100%;display:flex;justify-content:center;">${buildStack('dark')}</div>
  </div>
  <script>
    function setMode(mode, btn) {
      document.querySelectorAll('.btns button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('wrap-light').style.display = (mode === 'both' || mode === 'light') ? 'flex' : 'none';
      document.getElementById('wrap-dark').style.display = (mode === 'both' || mode === 'dark') ? 'flex' : 'none';
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    if (reqUrl.pathname === '/' || reqUrl.pathname === '/index.html') {
      const config = JSON.parse(await readFile(resolve(__dirname, 'config.json'), 'utf8'));
      res.writeHead(200, { 'Content-Type': MIME['.html'] });
      res.end(renderPreviewHtml(config));
      return;
    }

    if (reqUrl.pathname.startsWith('/profile/cards/')) {
      const cleanPath = resolve(ROOT_DIR, `.${reqUrl.pathname}`);
      const cardsRoot = resolve(__dirname, 'cards');
      if (!cleanPath.startsWith(cardsRoot)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const data = await readFile(cleanPath);
      const ext = extname(cleanPath);
      res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream' });
      res.end(data);
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(err.message);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}`);
});
