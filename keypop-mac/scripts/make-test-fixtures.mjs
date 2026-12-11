// Regenerates the synthetic test fixtures in Tests/KeyPopCoreTests/Fixtures
// with QOR Quasar's own pack code (made when it was called Thyonix Labs), so KeyPop's parser is tested against
// exactly what Labs writes. All audio here is generated (sine tones and fake
// headers); no real recordings are used.
//
// Usage: node scripts/make-test-fixtures.mjs <path to thyonix-labs/src/lib/mysound>
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const labsDir = process.argv[2];
if (!labsDir) {
  console.error('Usage: node scripts/make-test-fixtures.mjs <thyonix-labs/src/lib/mysound>');
  process.exit(1);
}
const load = (f) => import(pathToFileURL(resolve(labsDir, f)).href);
const { makeTlpack, serializeTlpack, parseTlpack } = await load('tlpack.js');
const { bakeHtml, extractBakedJSON } = await load('bake.js').then((m) => ({ ...m, extractBakedJSON: m.extractBakedJson }));

const out = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'Tests', 'KeyPopCoreTests', 'Fixtures');

/** A short 16-bit mono WAV sine tone. */
function wav(freq, seconds = 0.5, rate = 8000) {
  const n = Math.round(seconds * rate);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * 12000), 44 + i * 2);
  return new Uint8Array(buf);
}
// Only the first bytes matter for format detection.
const fakeMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0, 0, 0, 0, 0, 0, 0xff, 0xfb, 0x90, 0x64, 0, 0]);
const fakeWebm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0, 0, 0]);

const pack = makeTlpack({
  name: 'Fixture <Sounds>',
  defaultPackId: 'mine',
  packs: [
    {
      id: 'mine',
      name: 'Mine',
      pads: [
        { id: 'alpha', label: 'Alpha', key: 'A' },
        { id: 'beta', label: 'Beta', key: 's' },
        { id: 'spacey', label: 'Spacey', key: ' ' },
        { id: 'quack', label: 'Quack', key: 'q' },
        { id: 'nokey', label: 'No Key' },
      ],
    },
  ],
  sounds: [
    { packId: 'mine', padId: 'alpha', label: 'Alpha <1>', mime: 'audio/wav', audio: wav(440), fx: { volume: 0.5 }, trim: { start: 0.1, end: 0.4 } },
    { packId: 'mine', padId: 'beta', mime: 'audio/mpeg', audio: fakeMp3 },
    { packId: 'mine', padId: 'spacey', mime: 'audio/wav', audio: wav(330) },
    { packId: 'mine', padId: 'quack', mime: 'audio/wav', audio: wav(550) },
    { packId: 'mine', padId: 'nokey', mime: 'audio/wav', audio: wav(660) },
    // Labs built-in pads with the person's own audio: keys come from Labs' packs.
    { packId: 'meme', padId: 'bruh', mime: 'audio/wav', audio: wav(220) },
    { packId: 'meme', padId: 'huss', mime: 'audio/wav', audio: wav(250) }, // "q", but Mine's Quack wins
    // A built-in pad with only an effect change (no audio): stays in Labs.
    { packId: 'party', padId: 'airhorn', fx: { pitch: 3 } },
    // A browser recording macOS can't decode.
    { packId: 'voices', padId: 'boop', label: 'Recorded Boop', mime: 'audio/webm;codecs=opus', audio: fakeWebm },
  ],
});

const text = serializeTlpack(pack);
const check = parseTlpack(text);
if (!check.ok) throw new Error(`Labs rejects the fixture: ${check.errors.join('; ')}`);
writeFileSync(join(out, 'labs-sample.tlpack'), text);

// A stand-in for the Labs single-file app, with another script that mentions
// the pack id and a closing tag in a string. Labs bakes the pack in right
// after <meta charset>.
const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Thyonix Labs</title>
    <script type="module">const s = "</scr" + "ipt>"; window.note = "labs-baked-pack lives above";</script>
  </head>
  <body><div id="root"></div></body>
</html>
`;
const html = bakeHtml(page, pack);
if (extractBakedJSON(html) === null) throw new Error('bake failed');
writeFileSync(join(out, 'labs-sample.html'), html);
writeFileSync(join(out, 'plain-page.html'), page);
writeFileSync(join(out, 'not-labs.json'), JSON.stringify({ app: 'something-else', kind: 'tlpack', sounds: [] }));
console.log(`Wrote fixtures to ${out}`);
