const esbuild = require('esbuild');

esbuild.build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  platform: 'node',
  target: 'node18',
  outdir: 'dist',
  sourcemap: true,
  format: 'cjs',
  external: [
    // External dependencies that should not be bundled
    'playwright-extra',
    'puppeteer-extra-plugin-stealth',
    'express',
    'express-handlebars',
    'pg',
    'pino'
  ]
}).catch(() => process.exit(1));
