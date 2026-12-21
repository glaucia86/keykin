// Run offline using only the compiled client and synthetic responses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join } from 'node:path';

const src = fs.readFileSync(join(process.cwd(), '.build', 'public.js'), 'utf8');
const start = '2026-01-01',
  end = '2026-12-20',
  dates = start + '..' + end;

type Query = (
  handle: string | null,
  start: string,
  end: string,
  signal?: AbortSignal,
) => Promise<PublicActivity>;
type LookupOptions = RequestInit & { signal: AbortSignal };
type RequestLog = { url: URL; options: LookupOptions };
type MockResponse = {
  count?: number | string;
  status?: number;
  incomplete?: boolean;
  remaining?: string;
};
type FixtureStep = MockResponse | number | string | Error | ((signal: AbortSignal) => Promise<never>);

function fixture(...steps: FixtureStep[]) {
  const requests: RequestLog[] = [];
  const fetch = async (url: string, options: LookupOptions) => {
    requests.push({ url: new URL(url), options });
    const step = steps.shift();
    if (typeof step === 'function') return step(options.signal);
    if (step instanceof Error) throw step;
    if (step === undefined) throw Error('Unexpected fixture request');
    const response: MockResponse = typeof step === 'object' ? step : { count: step };
    const { count, status = 200, incomplete = false, remaining = '8' } = response;
    return {
      status,
      ok: status === 200,
      headers: { get: () => remaining },
      async json() {
        return {
          total_count: count,
          incomplete_results: incomplete,
          get items(): never {
            throw Error('No item access allowed');
          },
        };
      },
    };
  };
  // The production script has no module exports. Inject only the mock fetch
  // and expose the same entry point the studio calls.
  const query: Query = Function(
    'fetch',
    "'use strict'; const valid=()=>false,get=()=>{throw Error('External helper used')};\n" +
      src +
      ';return githubActivity',
  )(fetch);
  return { query, requests };
}

test('four public counts, no identity or private access, zero stays zero', async () => {
  const { query, requests } = fixture(0, 2, 0, 4);
  const result = await query(' @Dev-77 ', start, end);
  assert.deepEqual(result, { handle: 'Dev-77', prs: 0, opened: 2, issues: 0, reviews: 4 });
  assert.equal(requests.length, 4);
  for (const { url, options } of requests) {
    assert.equal(url.origin + url.pathname, 'https://api.github.com/search/issues');
    assert.equal(url.searchParams.get('per_page'), '1');
    assert.equal(options.method, 'GET');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.cache, 'no-store');
    assert.deepEqual(options.headers, { Accept: 'application/vnd.github+json' });
  }
  assert.deepEqual(
    requests.map((r) => r.url.searchParams.get('q')),
    [
      'is:public is:pr is:merged author:Dev-77 merged:' + dates,
      'is:public is:pr author:Dev-77 created:' + dates,
      'is:public is:issue author:Dev-77 created:' + dates,
      'is:public is:pr reviewed-by:Dev-77 -author:Dev-77 draft:false created:' + dates,
    ],
  );
});

test('invalid inputs produce no network request', async () => {
  const { query, requests } = fixture();
  for (const name of ['', 'x is:private', '@-user', '@@user', 'a--b', 'a'.repeat(40), null]) {
    await assert.rejects(query(name, start, end), /username/);
  }
  const ranges = [
    [end, start],
    ['2026-02-29', end],
    [start, end + ' is:private'],
    ['2026-04-31', end],
  ];
  for (const [a, b] of ranges) {
    await assert.rejects(query('dev', a, b), /date range/);
  }
  assert.equal(requests.length, 0);
});

test('required count rejects on errors or invalid GitHub responses', async () => {
  const failures: FixtureStep[] = [
    { status: 403 },
    { status: 429 },
    { status: 422 },
    { status: 500 },
    { count: 1, incomplete: true },
    -1,
    '3',
    0.5,
    NaN,
    Number.MAX_SAFE_INTEGER + 1,
    new TypeError('network'),
  ];
  for (const failure of failures) {
    const { query, requests } = fixture(failure);
    await assert.rejects(query('dev', start, end), /GitHub/);
    assert.equal(requests.length, 1);
  }
});

test('optional errors preserve exact merged count and independent successes', async () => {
  const { query } = fixture(6, { count: 4, incomplete: true }, new TypeError('network'), 0);
  assert.deepEqual(await query('dev', start, end), {
    handle: 'dev',
    prs: 6,
    opened: null,
    issues: null,
    reviews: 0,
  });
});

test('limits skip remaining lookups, retaining valid data', async () => {
  for (const failure of [{ status: 429 }, { status: 403 }, { count: 0, remaining: '0' }]) {
    const { query, requests } = fixture(0, failure);
    assert.deepEqual(await query('dev', start, end), {
      handle: 'dev',
      prs: 0,
      opened: failure.count ?? null,
      issues: null,
      reviews: null,
    });
    assert.equal(requests.length, 2);
  }
});

test('caller cancellation stops both required and optional lookups', async () => {
  const ctl = new AbortController();
  ctl.abort();
  const before = fixture();
  await assert.rejects(before.query('dev', start, end, ctl.signal), { name: 'AbortError' });
  assert.equal(before.requests.length, 0);
  for (const prefix of [[], [3], [4, 2, 1]]) {
    const controller = new AbortController();
    let forwarded = false;
    const { query, requests } = fixture(...prefix, async (signal) => {
      controller.abort();
      forwarded = signal.aborted;
      throw Error('aborted');
    });
    await assert.rejects(query('dev', start, end, controller.signal), { name: 'AbortError' });
    assert.equal(requests.length, prefix.length + 1);
    assert.equal(forwarded, true);
  }
});
