// gen-clips.mjs — buat manifest.json dan daftar teks rekaman dari CLIP_ORDER.
//
// Jalankan setelah menambah menu baru:
//   node tools/gen-clips.mjs
//
// Berkas yang ditulis:
//   public/assets/voice/manifest.json   daftar id klip → nama berkas
//   voice-clips.txt                     teks siap tempel ke ElevenLabs
//   voice-clips.md                      tabel rujukan (id + teks)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CLIP_ORDER } from '../public/phrase.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const clips = Object.fromEntries(CLIP_ORDER.map((clip) => [clip.id, `${clip.id}.wav`]));

const manifest = {
  voice: 'Mbak Sari',
  note: 'Klip hasil rekaman ElevenLabs. Nama berkas = id klip. Buat ulang dengan: node tools/gen-clips.mjs',
  version: 1,
  clips,
};

const manifestPath = path.join(ROOT, 'public', 'assets', 'voice', 'manifest.json');
fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

// Teks siap tempel: satu baris per klip, TANPA nomor (nanti ikut terbaca).
const lines = CLIP_ORDER.map((clip) => clip.text);
fs.writeFileSync(path.join(ROOT, 'voice-clips.txt'), `${lines.join('\n')}\n`);

const groups = { static: 'Kalimat tetap', menu: 'Nama menu', num: 'Angka' };
const table = [
  '# Teks rekaman suara Mbak Sari',
  '',
  `Total **${CLIP_ORDER.length} klip**. Tempel isi \`voice-clips.txt\` ke ElevenLabs,`,
  'satu baris = satu klip, lalu potong dengan `tools/potong.html`.',
  '',
  '| No | ID | Grup | Teks |',
  '| --- | --- | --- | --- |',
  ...CLIP_ORDER.map((clip, i) => `| ${i + 1} | \`${clip.id}\` | ${groups[clip.group] || clip.group} | ${clip.text} |`),
  '',
];
fs.writeFileSync(path.join(ROOT, 'voice-clips.md'), table.join('\n'));

console.log(`manifest : ${path.relative(ROOT, manifestPath)} (${CLIP_ORDER.length} klip)`);
console.log(`daftar   : voice-clips.txt, voice-clips.md`);
