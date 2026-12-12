// Usage: PLAYWRIGHT_DIR=/path/to/node_modules node dev/screenshot.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const require = createRequire((process.env.PLAYWRIGHT_DIR ?? resolve('node_modules')) + '/');
const { chromium } = require('playwright');
const root = resolve(import.meta.dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript' };
const server = createServer((req, res) => {
  try {
    const f = join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(root)) throw new Error('out');
    res.setHeader('content-type', types[extname(f)] ?? 'text/plain'); res.end(readFileSync(f));
  } catch { res.statusCode = 404; res.end(); }
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/dev/harness.html`;
mkdirSync(join(root, 'docs'), { recursive: true });

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function shoot(width, height, name, theme) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${base}?theme=${theme}`);
  const q = (s) => page.locator(`scene-sandbox-panel >> ${s}`);
  await q('.scene-row').first().waitFor();
  await q('.scene-row[data-entity="scene.good_night"]').click();
  await q('.entity-row').first().waitFor();
  await q('[data-field="name"]').fill('Good night (edited)');
  await q('[data-act="test"]').click();
  await q('[data-role="testing"]').waitFor();
  const calls = await page.evaluate(() => window.serviceCalls.map((c) => c[1]));
  await page.screenshot({ path: join(root, 'docs', name), fullPage: false });
  console.log(name, 'service calls:', calls.join(','), 'errors:', errors.length ? errors : 'none');
  await page.close();
}
await shoot(1280, 900, 'screenshot-1280.png', 'light');
await shoot(360, 780, 'screenshot-360.png', 'dark');
await browser.close(); server.close();
