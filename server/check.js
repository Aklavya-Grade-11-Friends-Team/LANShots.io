// Checks the files in client/assets and says in plain words what is wrong with them. Start it with check-files.bat.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listSounds, listMaps, listSkins, loadMap, readBuffer, skinProblem } from './assets.js';
import { parseGLB } from '../client/src/map.js';
import { SKINS } from '../client/src/config.js';
import { Nav } from './nav.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client'), at = f => path.join(root, 'assets', f); let bad = 0, warn = 0;
const ok = t => console.log('  OK       ' + t), fail = t => { bad++; console.log('  PROBLEM  ' + t); }, note = t => { warn++; console.log('  NOTE     ' + t); };
const others = (dir, ext) => { try { return fs.readdirSync(at(dir)).filter(f => !ext.test(f) && f !== 'README.txt' && f !== 'list.json'); } catch { return []; } };

console.log('\nSOUNDS (client/assets/sounds)');
const code = fs.readFileSync(path.join(root, 'src/audio.js'), 'utf8'), names = [...code.slice(code.indexOf('const SOUNDS = {')).matchAll(/^ {2}(\w+): \(o, t\)/gm)].map(m => m[1]), have = new Set();
for (const f of listSounds(root)) {
  const id = f.replace(/\.\w+$/, '').replace(/_\d+$/, ''), b = fs.readFileSync(at('sounds/' + f)), head = b.toString('latin1', 0, 4), real = head === 'OggS' ? 'ogg' : head === 'RIFF' ? 'wav' : head.startsWith('ID3') || (b[0] === 255 && (b[1] & 224) === 224) ? 'mp3' : '';
  if (!names.includes(id)) fail(`${f}: there is no sound called "${id}"`);
  else if (!real) fail(`${f}: this is not really an .ogg, .mp3 or .wav file`);
  else { have.add(id); ok(f); if (b.length > 600e3) note(`${f}: ${(b.length / 1e6).toFixed(1)} MB is a lot for a short sound`); }
}
for (const f of others('sounds', /\.(ogg|mp3|wav)$/i)) fail(`${f}: only .ogg, .mp3 and .wav are used`);
console.log(`  ${have.size} of ${names.length} sounds are real files. Still generated: ${names.filter(n => !have.has(n)).join(', ') || 'none'}`);

console.log('\nMAPS (client/assets/map.glb and client/assets/maps)');
for (const { file, name } of listMaps(root)) {
  try {
    const m = loadMap(root, file), w = m.max[0] - m.min[0], d = m.max[2] - m.min[2], tris = m.tris.length / 9; ok(`${name}: ${w.toFixed(0)} x ${d.toFixed(0)} m, ${m.max[1].toFixed(0)} m high, ${tris} triangles, ${m.pads.length} jump pads`);
    if (w < 20 || d < 20) { fail(`${name}: too small. 1 unit must be 1 metre (try a bigger scale when exporting)`); continue; }
    if (w > 200 || d > 200) { fail(`${name}: too big. 1 unit must be 1 metre (try a smaller scale when exporting)`); continue; }
    if (tris > 150000) note(`${name}: more than 150000 triangles may be slow on school PCs`);
    const q = d / 4, spot = (a, b) => m.randomSpot(m.min[0] + 1, m.max[0] - 1, a, b);
    if (!spot(m.min[2] + 1, m.min[2] + q) || !spot(m.max[2] - q, m.max[2] - 1)) fail(`${name}: no place to spawn at both ends. The floor must be at height 0 and open to the sky (the teams start at the two ends of the Z axis)`);
    const nav = new Nav(m), up = nav.nodes.filter(i => nav.pos[i].y > 1).length; ok(`${name}: bots can use ${nav.nodes.length} m2 (${up} m2 of it higher than 1 m)`);
    if (nav.nodes.length < w * d * 0.3) note(`${name}: bots can reach less than a third of the map. Is something closed off?`);
  } catch (e) { fail(`${name}: ${e.message}`); }
}
for (const f of others('maps', /\.glb$/i)) fail(`${f}: only .glb maps are used`);

console.log('\nCHARACTERS (client/assets/chars)');
for (const f of fs.readdirSync(at('chars'))) {
  if (/\.png$/i.test(f)) continue; // picture for the lobby
  if (!/\.glb$/.test(f)) { fail(`${f}: only .glb characters are used`); continue; }
  try { const why = skinProblem(parseGLB(readBuffer(at('chars/' + f))).json); if (why) fail(`${f} ${why}`); else ok(f + (SKINS.includes(f.slice(0, -4)) ? '' : ' (new)')); } catch (e) { fail(`${f} cannot be read: ${e.message}`); }
}
if (!bad) { // Cloudflare cannot look into folders, so the always-online version gets lists of the files
  const save = (f, s) => { let old = ''; try { old = fs.readFileSync(f, 'utf8'); } catch {} if (old.replace(/\r/g, '') !== s) { fs.writeFileSync(f, s); console.log('\n  Updated ' + path.relative(path.join(root, '..'), f) + ' (needed for the always-online version, push it too)'); } };
  save(at('sounds/list.json'), JSON.stringify(listSounds(root)) + '\n');
  save(path.join(root, '../cloud/lists.js'), `// Written by check-files.bat, do not change by hand\nexport const MAPS = ${JSON.stringify(listMaps(root))};\nexport const SKINS = ${JSON.stringify(listSkins(root, () => {}))};\n`);
}
console.log(`\n${bad ? bad + ' problem(s) found.' : 'Everything can be used.'}${warn ? ' ' + warn + ' note(s).' : ''}`);
process.exit(bad ? 1 : 0);
