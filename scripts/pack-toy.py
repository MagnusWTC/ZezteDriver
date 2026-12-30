#!/usr/bin/env python3
"""Package dist-bilibili for Bilibili Toy: drop unreferenced audio,
optionally re-encode referenced MP3s to 96 kbps stereo 44.1 kHz, rewrite manifest, zip.
Never touches public/."""
import argparse, hashlib, json, os, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor

parser = argparse.ArgumentParser(description='Package dist-bilibili for Bilibili Toy.')
parser.add_argument('--no-compress-audio', action='store_true',
                    help='Skip ffmpeg MP3 re-encoding and keep original audio files as-is')
parser.add_argument('--out', default='zeztz-driver-bilibili-toy.zip',
                    help='Output zip filename relative to project root (or absolute path)')
args = parser.parse_args()

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist-bilibili')
SND = os.path.join(DIST, 'sounds')
BITRATE = os.environ.get('TOY_BITRATE', '96k')

js = ("import fs from 'node:fs';import ts from 'typescript';"
      "const s=fs.readFileSync('src/data/capsems.ts','utf8');"
      "const {outputText}=ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});"
      "const m=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));"
      "const f=new Set(m.getAllExpectedSoundSlots().map(x=>x.file));"
      "for(const c of m.CAPSEMS){m.getAbilityFiles(c,()=>true).forEach(x=>f.add(x));if(c.audio.abilityFallbackSfx)f.add(c.id+'_effect.mp3');}"
      "console.log(JSON.stringify([...f]))")
used = set(json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js], text=True, cwd=ROOT)))
used |= {'zeztz_swipe.mp3', 'nox_unlock.mp3'}

files = [f for f in os.listdir(SND) if f.lower().endswith('.mp3')]
for f in files:
    if f not in used:
        os.remove(os.path.join(SND, f))
for f in os.listdir(SND):
    if f.lower().endswith('.md'):
        os.remove(os.path.join(SND, f))
kept = sorted(f for f in files if f in used)

if not args.no_compress_audio:
    import imageio_ffmpeg
    FF = imageio_ffmpeg.get_ffmpeg_exe()

    def enc(f):
        p = os.path.join(SND, f); tmp = p + '.tmp.mp3'
        subprocess.run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-i', p,
                        '-map_metadata', '-1', '-fflags', '+bitexact',
                        '-ar', '44100', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', BITRATE, tmp], check=True)
        os.replace(tmp, p)

    with ThreadPoolExecutor(max_workers=os.cpu_count() or 4) as ex:
        list(ex.map(enc, kept))
else:
    print('Skipping audio compression (--no-compress-audio).')

# Rename every audio file with its deterministic 8-char content SHA-256 hash so Bilibili Toy
# enables cross-release asset cache reuse without "same filename, different content" conflicts.
hashed_files = {}
for f in kept:
    src = os.path.join(SND, f)
    with open(src, 'rb') as fh:
        digest = hashlib.sha256(fh.read()).hexdigest()[:8]
    stem, ext = os.path.splitext(f)
    hashed_name = f'{stem}.{digest}{ext}'
    os.replace(src, os.path.join(SND, hashed_name))
    hashed_files[f] = hashed_name

old_manifest = os.path.join(SND, 'manifest.json')
if os.path.exists(old_manifest):
    os.remove(old_manifest)

manifest_bytes = json.dumps(
    {'version': 1, 'updatedAt': 'toy', 'availableFiles': kept, 'hashedFiles': hashed_files},
    indent=2,
).encode('utf-8')
manifest_hash = hashlib.sha256(manifest_bytes).hexdigest()[:8]
manifest_name = f'manifest.{manifest_hash}.json'
with open(os.path.join(SND, manifest_name), 'wb') as fh:
    fh.write(manifest_bytes)

# Point dist-bilibili/index.html to the content-hashed manifest filename
index_html_path = os.path.join(DIST, 'index.html')
with open(index_html_path, 'r', encoding='utf-8') as fh:
    html = fh.read()
inject_tag = f'    <script>window.__SOUND_MANIFEST_FILE__={json.dumps(manifest_name)};</script>\n'
if '__SOUND_MANIFEST_FILE__' not in html:
    html = html.replace('</head>', inject_tag + '  </head>', 1)
    with open(index_html_path, 'w', encoding='utf-8') as fh:
        fh.write(html)

total = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(DIST) for f in fs)
zpath = args.out if os.path.isabs(args.out) else os.path.join(ROOT, args.out)
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
    for dp, _, fs in os.walk(DIST):
        for f in fs:
            full = os.path.join(dp, f)
            z.write(full, os.path.relpath(full, DIST))
zip_size = os.path.getsize(zpath)
print(f'kept {len(kept)} audio, removed {len(files) - len(kept)}')
print(f'dist-bilibili: {total / 1048576:.2f} MB | zip ({os.path.basename(zpath)}): {zip_size / 1048576:.2f} MB')
if zip_size >= 50 * 1048576:
    print('NOTE: zip is >= 50 MB (Bilibili Toy default limit without large-package permission).')
sys.exit(0 if (args.no_compress_audio or zip_size < 50 * 1048576) else 1)
