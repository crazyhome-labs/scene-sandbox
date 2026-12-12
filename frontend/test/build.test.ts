import { execSync } from 'node:child_process';
import { describe, it, expect } from 'vitest';
import { existsSync, statSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const bundle = '../custom_components/scene_sandbox/www/scene-sandbox-panel.js';

describe('bundle', () => {
  it('exists, is a single reasonably small module', () => {
    expect(existsSync(bundle)).toBe(true);
    expect(statSync(bundle).size).toBeLessThan(120_000);
  });
  it('has no runtime CDN reference and registers the element', () => {
    const js = readFileSync(bundle, 'utf8');
    expect(js).not.toMatch(/https?:\/\/(cdn|unpkg|esm\.sh|jsdelivr)/);
    expect(js).toContain('scene-sandbox-panel');
  });
});

describe('privacy', () => {
  // The words to block live OUTSIDE the repo, in the git-ignored file `../.privacy-patterns`
  // (one case-insensitive regex per line), so the guard never publishes what it protects.
  const PATTERN_FILE = '../.privacy-patterns';
  const patterns = existsSync(PATTERN_FILE)
    ? readFileSync(PATTERN_FILE, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean).map((p) => new RegExp(p, 'i'))
    : [];
  it.runIf(patterns.length > 0)('tracked files contain no personal data', () => {
    const files = execSync('git ls-files', { cwd: '..', encoding: 'utf8' }).split('\n').filter((f) => f && !/\.(png|jpg|gif)$/.test(f));
    const hits: string[] = [];
    for (const f of files) {
      const path = join('..', f);
      if (!existsSync(path)) continue;
      const txt = readFileSync(path, 'utf8');
      patterns.forEach((re, i) => { if (re.test(txt)) hits.push(`${f}: pattern #${i + 1}`); });
    }
    expect(hits).toEqual([]);
  });
});
