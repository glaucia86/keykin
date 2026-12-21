import { readFileSync, writeFileSync } from 'node:fs';

// The browser bundle exposes kinScore as a classic script.
type Score = (rate?: number) => Float32Array<ArrayBuffer>;
const source = readFileSync('.build/score.js', 'utf8');
const loadScore = new Function(source + '\nreturn kinScore') as () => Score;
const kinScore = loadScore();
const rate = 48_000;
const start = performance.now();
const pcm = kinScore(rate);
const cost = performance.now() - start;
if (pcm.length !== 18 * rate || !pcm.every((v) => Number.isFinite(v) && Math.abs(v) < 0.9)) {
  throw Error('PCM validation failed');
}
const copy = kinScore();
if (!pcm.every((v, i) => v === copy[i])) throw Error('Seed failed');

// Write a mono 16-bit PCM file with a standard 44-byte WAV header.
const n = pcm.length;
const buf = Buffer.alloc(44 + 2 * n);
buf.write('RIFF');
buf.writeUInt32LE(buf.length - 8, 4);
buf.write('WAVEfmt ', 8);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(rate, 24);
buf.writeUInt32LE(rate * 2, 28);
buf.writeUInt16LE(2, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(2 * n, 40);
for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(32767 * pcm[i]), 44 + 2 * i);
writeFileSync('score.wav', buf);
console.log('Generated and verified', n, 'samples in', cost.toFixed(2), 'ms');
