#!/usr/bin/env node
// Orchestrates the Breathmark reader build: loads a portable bundle,
// refuses fixture data in production, writes it where Astro pages can
// import it, then runs `astro build` into the requested output path.
//
// Usage:
//   node apps/web/build.mjs --fixture
//     -> preview/breathing/ (always fixture mode, Sample data banner)
//   node apps/web/build.mjs --bundle dist/breathmark.json
//     -> dist/breathing/ (refuses fixture-mode bundles)

import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const webDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(webDir, '..', '..');

function parseArgs(argv) {
  const args = { fixture: false, bundle: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--fixture') args.fixture = true;
    else if (argv[i] === '--bundle') args.bundle = argv[++i];
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));

let bundlePath;
let outDir;
let isFixtureBuild;

if (args.fixture) {
  bundlePath = path.join(repoRoot, 'fixtures', '0.2', 'example.json');
  outDir = path.join(repoRoot, 'preview', 'breathing');
  isFixtureBuild = true;
} else if (args.bundle) {
  bundlePath = path.resolve(repoRoot, args.bundle);
  outDir = path.join(repoRoot, 'dist', 'breathing');
  isFixtureBuild = false;
} else {
  console.error('Usage: build.mjs --fixture | build.mjs --bundle <path>');
  process.exit(1);
}

if (!existsSync(bundlePath)) {
  console.error(`Bundle not found: ${bundlePath}`);
  process.exit(1);
}

const bundle = JSON.parse(readFileSync(bundlePath, 'utf8'));

if (!isFixtureBuild && bundle.mode !== 'catalog') {
  console.error(
    `Refusing to build production output from a fixture-mode bundle (${bundlePath}). ` +
      'Use --fixture for a preview, or supply a catalog-mode bundle for production.',
  );
  process.exit(1);
}
if (isFixtureBuild && bundle.mode !== 'fixture') {
  console.error(`--fixture requires mode "fixture"; got "${bundle.mode}" in ${bundlePath}.`);
  process.exit(1);
}

const {tsImport}=await import('tsx/esm/api');
const {validateBundle}=await tsImport('../../tools/validate.ts', import.meta.url);
validateBundle(bundle);
if(!isFixtureBuild && !bundle.prescriptions.length) throw Error('Empty production catalog');
// Write the bundle where the Astro pages statically import it from.
const dataDir = path.join(webDir, 'src', 'data');
mkdirSync(dataDir, { recursive: true });
writeFileSync(path.join(dataDir, 'bundle.json'), JSON.stringify(bundle));
const { loadGuides } = await import('../../tools/guides.mjs');
const known = new Set(bundle.techniques.map((t) => t.id));
const guideFile = isFixtureBuild ? JSON.parse(readFileSync(path.join(repoRoot, 'fixtures', 'guides.json'), 'utf8')) : loadGuides();
guideFile.guides = guideFile.guides.filter((g) => known.has(g.techniqueId));
writeFileSync(path.join(dataDir, 'guides.json'), JSON.stringify(guideFile));

// Clean and build.
if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const astroOutDir = path.join(webDir, 'dist-astro-tmp');
if (existsSync(astroOutDir)) rmSync(astroOutDir, { recursive: true, force: true });

const astroBin = path.join(repoRoot, 'node_modules', '.bin', 'astro');
const result = spawnSync(
  process.execPath,
  [astroBin, 'build', '--root', webDir],
  {
    cwd: webDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      BM_BASE: '/breathing/',
      BM_OUTDIR: astroOutDir,
    },
  },
);

if (result.status !== 0) {
  console.error('astro build failed');
  process.exit(result.status || 1);
}

cpSync(astroOutDir, outDir, { recursive: true });
if (!isFixtureBuild) {
  cpSync(bundlePath,path.join(outDir,'breathmark.json'));
  writeFileSync(path.join(outDir, 'guides.json'), JSON.stringify(guideFile, null, 1) + '\n');
}
rmSync(astroOutDir, { recursive: true, force: true });

console.log(`Built ${isFixtureBuild ? 'fixture preview' : 'production edition'} -> ${outDir}`);
