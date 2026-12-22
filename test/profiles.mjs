// Run after npm run compile. An optional output directory receives the seven
// synthetic three-second excerpts, in the same order as the JSON report.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const source = (name) => readFileSync('.build/' + name + '.js', 'utf8');
const api = createContext({ crypto });
for (const name of ['art', 'film', 'home', 'identity', 'music'])
  runInContext(source(name), api, { filename: name });
const { crew, eyePalette } = runInContext('({crew,eyePalette})', api);
const codes = new Set();
for (const character of crew) {
  const legacy = api.kinCode(character);
  assert.deepEqual(api.decodeKin(legacy), character);
  for (const eyeColor of eyePalette)
    for (let texture = 0; texture < 4; texture++)
      for (let antenna = 0; antenna < 4; antenna++) {
        const sample = { ...character, ears: antenna, antenna, eyeColor, texture };
        const code = api.kinCode(sample);
        assert.match(code, /^[A-Z2-9]{3}-[A-Z2-9]{3}$/);
        assert(!codes.has(code));
        codes.add(code);
        assert.deepEqual({ ...api.decodeKin(code) }, sample);
      }
}
assert.equal(codes.size, 480);

const secret = 'fixture-private-field';
function session(hour, minutes, dominant) {
  const parts = [4, 4, 4];
  parts[dominant] = 40;
  const usage = { input_tokens: parts[0] + parts[1], cached_input_tokens: parts[1], output_tokens: parts[2] };
  const records = minutes.map((minute, i) =>
    JSON.stringify({
      type: 'token_usage_record',
      timestamp: new Date(2026, 0, 12, hour, minute).toISOString(),
      payload: { usage, response_id: secret + '-' + i, notes: secret },
    }),
  );
  return { files: [new File([records.join('\n')], secret + '.jsonl')] };
}
function daily(...days) {
  return {
    report: JSON.stringify({
      dailyUsageBuckets: days.map((day) => ({
        startDate: '2026-01-' + String(day).padStart(2, '0'),
        tokens: 17,
      })),
    }),
  };
}
const cases = [
  ['Night Owl', session(23, [0, 7], 0), 4, 1, 1],
  ['Early Builder', session(8, [0, 21], 1), 1, 2, 2],
  ['Deep Diver', session(14, [0, 24, 49], 2), 2, 3, 3],
  ['Burst Coder', daily(5, 6, 7, 20), 0, 0, 0],
  ['Weekend Warrior', daily(3, 4), 0, 0, 0],
  ['The Consistent', daily(5, 6, 7, 8, 9), 0, 0, 0],
  ['The Explorer', daily(5, 20), 0, 0, 0],
];

async function derive(input) {
  const messages = [];
  const self = { close() {} };
  runInContext(
    source('reader'),
    createContext({ self, Date, TextDecoder, postMessage: (msg) => messages.push(structuredClone(msg)) }),
  );
  await self.onmessage({ data: { ...input, year: 2026, through: '2026-12-31' } });
  assert(!JSON.stringify(messages).includes(secret));
  const data = messages.at(-1).result;
  assert(data);
  return api.personalEdition(data);
}

const samples = [],
  results = [];
const hash = (pcm) => createHash('sha256').update(pcm).digest('hex');
const rate = 48000,
  seconds = 3;
let reference;
for (const [archetype, input, period, antenna, texture] of cases) {
  const e = await derive(input);
  assert.equal(e.archetype, archetype);
  assert.equal(e.kin.eyeColor, eyePalette[period]);
  assert.equal(e.kin.antenna, antenna);
  assert.equal(e.kin.texture, texture);
  assert.equal(e.kin.tempo, e.bpm / 120);
  const pcm = api.signaturePCM(e, seconds);
  assert.equal(pcm.length, rate * seconds);
  assert(pcm.every((x) => Number.isFinite(x) && Math.abs(x) < 1));
  const rms = Math.sqrt(pcm.reduce((sum, n) => sum + n * n, 0) / pcm.length);
  assert(rms > 0.01);
  const repeat = api.signaturePCM(await derive(input), seconds);
  assert.deepEqual(pcm, repeat);
  reference ??= e;
  const changedInstrument = api.signaturePCM({ ...reference, archetype }, 1);
  results.push({
    offsetSeconds: samples.length * seconds,
    name: e.kin.name,
    archetype,
    eyes: e.kin.eyeColor,
    antenna,
    texture,
    bpm: e.bpm,
    melody: e.melody,
    code: api.kinCode(e.kin),
    rms,
    identicalSecondRender: true,
    pcmSHA256: hash(pcm),
    instrumentOnlySHA256: hash(changedInstrument),
  });
  samples.push(pcm);
}
assert.equal(new Set(results.map((r) => r.pcmSHA256)).size, 7);
assert.equal(new Set(results.map((r) => r.instrumentOnlySHA256)).size, 7);
const report = JSON.stringify(
  { synthetic: true, rate, secondsPerExcerpt: seconds, appearanceRoundTrips: codes.size, results },
  null,
  2,
);
if (process.argv[2]) {
  const target = process.argv[2];
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, 'profiles.json'), report + '\n');
  const data = Buffer.alloc(44 + samples.length * seconds * rate * 2);
  data.write('RIFF');
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(data.length - 44, 40);
  let offset = 44;
  for (const pcm of samples) for (const x of pcm) offset = data.writeInt16LE(Math.round(32767 * x), offset);
  writeFileSync(join(target, 'profiles.wav'), data);
}
console.log(
  'Passed 480 appearance round trips, seven synthetic reader profiles, 14 identical PCM renders in pairs and seven distinct instruments.',
);
