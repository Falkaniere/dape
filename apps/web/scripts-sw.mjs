import { build } from 'esbuild';

await build({
  entryPoints: ['src/app/sw.ts'],
  outfile: 'public/sw.js',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
  tsconfig: 'tsconfig.json',
  alias: { '@': './src' },
});
