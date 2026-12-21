#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const soundsDir = path.resolve(process.cwd(), 'public', 'sounds');
const manifestPath = path.join(soundsDir, 'manifest.json');
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a']);

if (!fs.existsSync(soundsDir)) {
  fs.mkdirSync(soundsDir, { recursive: true });
}

const files = fs
  .readdirSync(soundsDir)
  .filter((name) => AUDIO_EXT.has(path.extname(name).toLowerCase()))
  .sort();

const manifest = {
  version: 1,
  updatedAt: new Date().toISOString(),
  availableFiles: files,
};

fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`[sync-sounds] Indexed ${files.length} authentic audio file(s) into public/sounds/manifest.json`);
