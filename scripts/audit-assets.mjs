#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const soundsDir = path.join(root, 'public', 'sounds');
const manifestPath = path.join(soundsDir, 'manifest.json');
const capsemsSource = fs.readFileSync(path.join(root, 'src', 'data', 'capsems.ts'), 'utf8');

const literalFiles = [...capsemsSource.matchAll(/'([a-z0-9_]+\.(?:mp3|wav))'/gi)].map((m) => m[1]);
const capsemIds = [...capsemsSource.matchAll(/makeAudio\(\s*'([a-z0-9_]+)'/gi)].map((m) => m[1]);
const generatedFiles = capsemIds.flatMap((id) => [
  `${id}_insert.mp3`,
  `${id}_lever_call.mp3`,
  `${id}_mezamero_loop.mp3`,
  `${id}_henshin.mp3`,
  `${id}_ability.mp3`,
  `${id}_banish.mp3`,
  `${id}_over_banish.mp3`,
]);
const expectedFiles = [...new Set([...literalFiles, ...generatedFiles])].sort();
const diskFiles = fs.existsSync(soundsDir)
  ? new Set(fs.readdirSync(soundsDir).filter((f) => /\.(mp3|wav|ogg|m4a)$/i.test(f)))
  : new Set();

const manifest = fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  : { availableFiles: [] };
const manifestSet = new Set(manifest.availableFiles ?? []);

let installed = 0;
const missing = [];
for (const file of expectedFiles) {
  const wavAlt = file.replace(/\.mp3$/i, '.wav');
  if (diskFiles.has(file) || diskFiles.has(wavAlt)) {
    installed++;
  } else {
    missing.push(file);
  }
}

const staleInManifest = [...manifestSet].filter((f) => !diskFiles.has(f));
console.log(`[audit:assets] Audio slots defined: ${expectedFiles.length}`);
console.log(`[audit:assets] Installed on disk:   ${installed}/${expectedFiles.length}`);
console.log(`[audit:assets] Indexed in manifest: ${manifestSet.size}`);

if (staleInManifest.length > 0) {
  console.error('[audit:assets] ERROR: manifest.json references missing files:', staleInManifest);
  process.exit(1);
}

if (missing.length > 0) {
  console.log(`[audit:assets] Pending authentic DX recordings (${missing.length} slots):`);
  for (const m of missing.slice(0, 12)) {
    console.log(`  - public/sounds/${m}`);
  }
  if (missing.length > 12) {
    console.log(`  ... and ${missing.length - 12} more (see public/sounds/README.md)`);
  }
} else {
  console.log('[audit:assets] 100% authentic audio coverage verified!');
}
