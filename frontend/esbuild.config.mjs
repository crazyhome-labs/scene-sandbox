import { build } from 'esbuild';
await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  format: 'esm',
  minify: true,
  target: 'es2021',
  outfile: '../custom_components/scene_sandbox/www/scene-sandbox-panel.js',
  legalComments: 'none',
});
