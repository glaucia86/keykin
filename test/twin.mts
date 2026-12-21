import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

type ViewSize = { w: number; h: number };
const letters: string[] = [];
const calls: ViewSize[] = [];
const pictures: (string | ImageBitmap)[] = [];
const noop = () => {};
const ctx = new Proxy(
  {
    fillText(text: string) {
      letters.push(text);
    },
    measureText(text: string) {
      return { width: text.length * 12 };
    },
    drawImage(image: string | ImageBitmap) {
      pictures.push(image);
    },
    createLinearGradient() {
      return { addColorStop: noop };
    },
  },
  { get: (obj, key) => Reflect.get(obj, key) ?? noop },
);
const canvas = { width: 0, height: 0, getContext: () => ctx };

// These signatures describe the compiled scripts at the VM boundary.
// Test missing reports even when the input is only a partial snapshot.
type TwinInput = Omit<Partial<Snapshot>, 'gh'> & { gh?: Partial<GitHubCredits> | null };
interface FilmApi {
  snapshot(data: UsageData, index: number, showNumbers: boolean, credits: GitHubCredits | null): Snapshot;
  demo(): UsageData;
  gitTwin(input: TwinInput): Kin | null;
  traits(input: Snapshot): Kin;
  kinCode(kin: Kin): string;
  decodeKin(code: string): Kin | undefined;
  drawTwinPortrait(
    target: typeof canvas,
    first: Kin,
    second: Kin,
    report: PublicActivity,
    scope: string,
    showHandle: boolean,
    showTotals: boolean,
  ): void;
  drawFilm(target: typeof canvas, input: Snapshot, time?: number): void;
}
const context = createContext({
  kinView(kin: Kin, options: ViewSize) {
    calls.push(options);
    return kin.name;
  },
});
for (const file of ['.build/art.js', '.build/film.js']) {
  runInContext(readFileSync(file, 'utf8'), context, { filename: file });
}
const { snapshot, demo, gitTwin, drawTwinPortrait, traits, kinCode, decodeKin, drawFilm } =
  context as FilmApi;
const reset = () => {
  calls.length = pictures.length = letters.length = 0;
};
const activity: PublicActivity = { handle: 'TestUser', prs: 2456, opened: 0, issues: null, reviews: 65 };
const credits: GitHubCredits = {
  activity,
  handle: activity.handle,
  prs: activity.prs,
  mode: 'solo',
  other: null,
  identity: false,
  avatar: null,
};
const s = snapshot(demo(), -1, true, credits);
const first = traits(s);
const second = gitTwin(s);
assert.ok(second);
assert.equal(gitTwin({}), null);
assert.equal(gitTwin({ gh: { prs: 10 } }), null);
assert.notEqual(second.name, first.name);
assert.deepEqual(gitTwin({ ...s, gh: { activity: { ...activity, handle: 'OtherUser' } } }), second);
for (let i = 0; i <= 100; i++) {
  const k = gitTwin({ ...s, gh: { activity: { ...activity, prs: i } } });
  assert.ok(k);
  assert.deepEqual(decodeKin(kinCode(k)), k);
}

for (const reveal of [true, false])
  for (const totals of [true, false]) {
    reset();
    drawTwinPortrait(canvas, first, second, activity, s.range, reveal, totals);
    assert.equal(canvas.width, 1080);
    assert.equal(canvas.height, 1350);
    assert.deepEqual(pictures, [first.name, second.name]);
    assert.ok(letters.includes(first.name + ' + ' + second.name));
    assert.ok(letters.includes(s.range.toUpperCase()));
    assert.equal(letters.includes('@TestUser'), reveal);
    for (const text of ['2,456', '0', 'n/a', '65', 'PRs reviewed*']) {
      assert.equal(letters.includes(text), totals);
    }
    assert.equal(
      letters.some((text) => /at any time/.test(text)),
      totals,
    );
  }

canvas.width = 720;
canvas.height = 1280;
for (const time of [0, 2.5, 6, 9, 12, -1, 15.4, 17.9]) {
  reset();
  drawFilm(canvas, s, time);
  const duo = time < 0 || time >= 14.5;
  assert.deepEqual(pictures, duo ? [first.name, second.name] : [first.name]);
  if (time === 12) assert.ok(letters.includes('PUBLIC PRS MERGED'));
  if (duo) {
    assert.ok(letters.includes(first.name + ' + ' + second.name));
    assert.ok(letters.some((t) => t.includes('active days')));
    assert.ok(!letters.includes('@TestUser'));
    assert.ok(calls.every((t) => t.w === 360 && t.h === 360));
  }
}

reset();
const avatar: ImageBitmap = { width: 46, height: 46, close: noop };
drawFilm(canvas, { ...s, gh: { ...credits, identity: true, avatar } });
assert.ok(letters.includes('@TestUser'));
assert.deepEqual(pictures, [first.name, second.name, avatar]);
reset();
drawFilm(canvas, { ...s, gh: null });
assert.deepEqual(pictures, [first.name]);
assert.ok(letters.includes('Meet ' + first.name + '.'));
console.log('Duo character, portrait, privacy, film and solo paths passed.');
