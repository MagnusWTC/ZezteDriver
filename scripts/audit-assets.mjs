#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const soundsDir = path.join(root, 'public', 'sounds');
const manifestPath = path.join(soundsDir, 'manifest.json');
const capsemsSource = fs.readFileSync(path.join(root, 'src', 'data', 'capsems.ts'), 'utf8');

// Read the same resolved mappings as the player, including overrides and
// optional slots. Regexes over makeAudio() count unused clips as installed.
const { outputText } = ts.transpileModule(capsemsSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { getAllExpectedSoundSlots, getCapsemById, getAbilityFiles, getChargeFiles, CAPSEMS } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
);
const expectedFiles = getAllExpectedSoundSlots().map(({ file }) => file).sort();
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

function readInstalled(file) {
  const installed = [file, file.replace(/\.mp3$/i, '.wav')].find((f) => diskFiles.has(f));
  return installed && fs.readFileSync(path.join(soundsDir, installed));
}
function distinct(id, first, second) {
  const other = readInstalled(second);
  if (first === second || (other && readInstalled(first)?.equals(other))) {
    throw new Error(`${id}: ${first} duplicates ${second}`);
  }
}

const nox = ['shadow', 'gun', 'wolf', 'midnight_shadow'];
// Void intentionally retains its original two-stage audio and both finishers.
const legacyVoid = getCapsemById('void').audio;
if (legacyVoid.standbyLoop !== 'knight_invoker_standby.mp3' || legacyVoid.leverCallSfx !== 'void_lever_call.mp3' ||
    legacyVoid.henshinStandbyLoop !== 'void_mezamero_loop.mp3' || legacyVoid.henshinJingle !== 'void_henshin.mp3' ||
    legacyVoid.abilitySfx !== 'void_ability.mp3' || legacyVoid.finisherSfx !== 'void_banish.mp3' ||
    legacyVoid.superFinisherSfx !== 'void_over_banish.mp3' || legacyVoid.insertSfx !== 'void_insert.mp3') {
  throw new Error('Void must retain its original audio sequence');
}
const agent = getCapsemById('agent');
const exdream = getCapsemById('exdream');
if (agent.audio.abilitySfx !== exdream.audio.abilitySfx || agent.audio.finisherSfx !== 'agent_banish.mp3' ||
    getAbilityFiles(agent, () => true).join() !== getAbilityFiles(exdream, () => true).join() ||
    agent.audio.henshinJingle !== 'agent_henshin.mp3' || agent.audio.superFinisherSfx !== 'agent_over_banish.mp3') {
  throw new Error('Agent must share the Ex-Dream skill but retain its original transformation and finishers');
}
const gold = getCapsemById('zeztz_gold').audio;
if (gold.abilitySfx !== 'zeztz_gold_ability.mp3' || gold.henshinJingle !== 'zeztz_gold_henshin.mp3' ||
    gold.finisherSfx !== 'zeztz_gold_banish.mp3' || gold.superFinisherSfx !== 'zeztz_gold_over_banish.mp3' ||
    gold.finisherStandbyLoop !== 'zeztz_charge_loop.mp3' || gold.superFinisherStandbyLoop !== 'zeztz_over_loop.mp3' ||
    getChargeFiles('zeztz_gold').join() !== getChargeFiles('impact').join()) {
  throw new Error('Gold must use official Zeztz charge and Special release banks');
}
const invokers = ['erase', 'extra', 'shock', 'panic'];
for (const id of [...invokers, ...nox]) {
  const a = getCapsemById(id).audio;
  const expected = id === 'erase' ? 'knight_invoker_standby.mp3'
    : invokers.includes(id) ? 'lord_invoker_standby.mp3'
    : 'nox_rotation_loop.mp3';
  if (a.standbyLoop !== expected) throw new Error(`${id}: expected ${expected}, got ${a.standbyLoop}`);
  for (const loop of ['shadow_mezamero_loop.mp3', 'nox_transform_loop.mp3', a.henshinStandbyLoop]) {
    distinct(id, a.standbyLoop, loop);
  }
  if (id === 'erase') distinct(id, a.insertSfx, a.leverCallSfx);
  if (id === 'erase' || nox.includes(id)) {
    distinct(id, a.abilitySfx, `${id}_ability.mp3`); // legacy tails or wrong standby
    if (!readInstalled(a.abilitySfx) && !readInstalled(a.abilityFallbackSfx)) {
      console.warn(`[audit:assets] ${id}: neither skill nor name fallback installed`);
    }
  }
  if (!nox.includes(id)) continue;
  const midnight = id === 'midnight_shadow';
  if (a.leverCallSfx !== 'nox_unlock.mp3' || a.superFinisherSfx || a.superFinisherStandbyLoop ||
      a.finisherStandbyLoop !== (midnight ? 'midnight_finisher_loop.mp3' : 'nox_finisher_loop.mp3') ||
      a.henshinStandbyLoop !== (midnight ? 'midnight_transform_loop.mp3' : 'nox_transform_loop.mp3') ||
      (midnight ? a.insertFollowupSfx : a.insertSfx) !== `${id}_lever_call.mp3`) {
    throw new Error(`${id}: invalid NOX insertion, unlock or finisher routing`);
  }
  distinct(id, a.henshinStandbyLoop, a.finisherStandbyLoop);
  for (const other of nox.slice(0, nox.indexOf(id))) {
    const b = getCapsemById(other).audio;
    distinct(id, a.insertFollowupSfx ?? a.insertSfx, b.insertSfx);
    distinct(id, a.finisherSfx, b.finisherSfx);
  }
}

// Check the actual routes, not just the filenames listed in the manifest.
for (const [id, bank] of [['impact', 'zeztz'], ['extra', 'lord'], ['shock', 'lord'], ['panic', 'lord'], ['agent', 'agent']]) {
  const files = getChargeFiles(id);
  if (files.length !== 4) throw new Error(`${id}: expected 4 press recordings`);
  files.forEach((file, i) => {
    if (file !== `${bank}_press_${i + 1}.mp3`) throw new Error(`${id}: wrong press ${i + 1}`);
    for (const previous of files.slice(0, i)) distinct(id, previous, file);
  });
  if (bank !== 'lord') continue;
  const a = getCapsemById(id).audio;
  if (a.insertSfx !== 'lord_insert.mp3' || a.leverCallSfx !== `${id}_name.mp3` ||
      a.finisherStandbyLoop !== 'lord_charge_loop.mp3' || a.superFinisherStandbyLoop !== 'lord_over_loop.mp3' ||
      a.finisherSfx !== `${id}_execution.mp3` || a.superFinisherSfx !== `${id}_over_execution.mp3` ||
      a.finisherFallbackSfx !== 'lord_execution.mp3' || a.superFinisherFallbackIntro !== 'lord_verdict.mp3' ||
      a.superFinisherFallbackSfx !== 'lord_over_execution.mp3') throw new Error(`${id}: mixed driver banks`);
  distinct(id, a.insertSfx, `${id}_insert.mp3`);
  distinct(id, a.leverCallSfx, `${id}_lever_call.mp3`);
}
for (const c of CAPSEMS) {
  const { id, audio: a } = c;
  if (a.superFinisherSfx) distinct(id, a.finisherSfx, a.superFinisherSfx);
  if (c.modelType === 'dualmare') {
    const [first, second] = getChargeFiles(id);
    if (a.superFinisherSfx || c.callouts.superFinisher || a.leverCallSfx ||
        a.insertSfx !== `${id}_lever_call.mp3` || a.standbyLoop !== `${id}_awaken_loop.mp3` ||
        first !== `${id}_top_1.mp3` || second !== 'dualmare_top_2.mp3' ||
        a.finisherStandbyLoop !== 'dualmare_charge_loop.mp3' ||
        a.finisherSfx !== (id === 'catastrom' ? 'catastrom_crusher.mp3' : 'orderm_ender.mp3') ||
        a.henshinJingle !== `${id}_henshin_nr.mp3`) throw new Error(`${id}: invalid Dualmare routing`);
    distinct(id, first, second);
    distinct(id, a.finisherStandbyLoop, `${id}_over_loop.mp3`);
    distinct(id, a.standbyLoop, a.finisherStandbyLoop);
  }
  if (id === 'punish' && a.finisherSfx !== 'punish_normal.mp3') throw new Error(`${id}: over cut as normal`);
  const fullAbility = id === 'booster' || id === 'punish';
  if (!fullAbility && !['code_cat', 'extra', 'shock', 'panic', 'erase', ...nox].includes(id)) continue;
  const full = getAbilityFiles(c, () => true);
  if (full.length !== 1 || full[0] !== (fullAbility ? `${id}_ability.mp3` : `${id}_skill.mp3`)) {
    throw new Error(`${id}: full skill must play alone`);
  }
  if (fullAbility || nox.includes(id) || id === 'erase') continue;
  distinct(id, a.abilitySfx, `${id}_ability.mp3`);
  const split = getAbilityFiles(c, file => file !== a.abilitySfx);
  const spin = id === 'code_cat' ? 'zeztz_swipe.mp3' : 'mech_capsem_spin.mp3';
  if (split.join() !== [spin, `${id}_name.mp3`, `${id}_effect.mp3`].join()) throw new Error(`${id}: wrong skill order`);
  if (getAbilityFiles(c, () => false).join() !== 'mech_capsem_spin.mp3') throw new Error(`${id}: unsafe fallback`);
}
if (getChargeFiles('void').join() !== 'mech_lever_press.mp3,mech_lever_press.mp3,mech_finisher_charge.mp3,mech_overdrive_charge.mp3') {
  throw new Error('Void press sequence changed');
}
const unindexed = [...diskFiles].filter(f => !manifestSet.has(f));
if (unindexed.length) throw new Error(`Run sync-sounds: ${unindexed.join(', ')}`);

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
  for (const m of missing) {
    console.log(`  - public/sounds/${m}`);
  }
} else {
  console.log('[audit:assets] All expected audio files are installed.');
}
