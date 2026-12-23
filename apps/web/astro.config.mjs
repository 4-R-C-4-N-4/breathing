import { defineConfig } from 'astro/config';

// base and outDir are injected by apps/web/build.mjs via environment
// variables so that fixture and production builds share identical
// page code and differ only in output location and bundle contents.
export default defineConfig({
  base: process.env.BM_BASE || '/breathing/',
  outDir: process.env.BM_OUTDIR || './dist-astro',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  vite: { logLevel: 'warn' },
});
