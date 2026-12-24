// Finds the sounds, maps and characters in client/assets, so that a new file only has to be copied into the right folder.
import fs from 'node:fs';
import path from 'node:path';
import { GameMap, MAP_FILE, parseGLB } from '../client/src/map.js';
import { SKINS } from '../client/src/config.js';

const files = (dir, ext) => { try { return fs.readdirSync(dir).filter(f => ext.test(f)).sort(); } catch { return []; } };
export const readBuffer = file => { const b = fs.readFileSync(file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
export const listSounds = root => files(path.join(root, 'assets/sounds'), /\.(ogg|mp3|wav)$/i);

// assets/map.glb is the first map; every .glb in assets/maps/ is one more. The name in the lobby is the file name ("old_town.glb" -> "Old town").
const title = f => { const s = f.replace(/\.glb$/i, '').replace(/[_-]+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1); };
export const listMaps = root => [{ file: MAP_FILE, name: 'Arena' }, ...files(path.join(root, 'assets/maps'), /\.glb$/i).map(f => ({ file: 'assets/maps/' + f, name: title(f).slice(0, 18) }))];
export const loadMap = (root, file) => { const why = unsupported(parseGLB(readBuffer(path.join(root, file))).json); if (why) throw new Error(why); return new GameMap(readBuffer(path.join(root, file))); };

export function unsupported(json) { // things our small .glb reader cannot read
  const x = (json.extensionsRequired || []).filter(e => /draco|meshopt|basisu|quantization/i.test(e)); if (x.length) return `is compressed (${x.join(', ')}); export it again without compression`;
  if ((json.buffers || []).some(b => b.uri)) return 'keeps its data in a separate file; export it as one .glb';
  return '';
}

// What a character needs: the bones the game bends and the animations it plays.
export const BONES = ['Body', 'Abdomen', 'Torso', 'Head', 'UpperArmL', 'LowerArmL', 'WristL', 'UpperArmR', 'LowerArmR', 'WristR', 'UpperLegL', 'LowerLegL', 'LowerLegL_end', 'UpperLegR', 'LowerLegR', 'LowerLegR_end', 'FootL', 'FootR'];
export const CLIPS = ['Idle_Gun', 'Run', 'Death'];
export function skinProblem(json) { // '' = fine
  const why = unsupported(json); if (why) return why; if (!(json.skins || []).length) return 'has no skeleton (it is not rigged)';
  const names = new Set(json.nodes.map(n => (n.name || '').replace(/[.[\]:/]/g, '').replace(/\s/g, '_'))), clips = (json.animations || []).map(a => (a.name || '').split('|').pop()), bones = BONES.filter(b => !names.has(b)), miss = CLIPS.filter(c => !clips.includes(c));
  return bones.length ? 'has another skeleton, missing bones: ' + bones.join(', ') : miss.length ? 'has no animation called ' + miss.join(', ') : '';
}
export function listSkins(root, report = console.log) { // the 12 from config.js plus every other character that fits
  const dir = path.join(root, 'assets/chars'), out = SKINS.filter(s => fs.existsSync(path.join(dir, s + '.glb')));
  for (const f of files(dir, /\.glb$/)) { const id = f.slice(0, -4); if (out.includes(id)) continue; let why; try { why = skinProblem(parseGLB(readBuffer(path.join(dir, f))).json); } catch (e) { why = 'cannot be read: ' + e.message; } if (why) report(`Character ${f} is not used: it ${why}`); else out.push(id); }
  return out;
}
