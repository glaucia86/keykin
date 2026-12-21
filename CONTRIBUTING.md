# Contributing to Keykin

A useful first contribution can be a clearer folder prompt, a keyboard shortcut fix or a small test for a tricky token count. Start with [the sample year](https://glaucia86.github.io/keykin/studio/) to see the behavior you want to change.

- **Found a bug or have an idea?** [Search existing issues](https://github.com/glaucia86/keykin/issues) and [open a report or proposal](https://github.com/glaucia86/keykin/issues/new/choose) if needed.
- **Need help using Keykin?** See [Support](SUPPORT.md).
- **Suspect a vulnerability or data exposure?** Follow the [private reporting instructions](SECURITY.md). Keep details out of public issues and pull requests.

Our [Code of Conduct](CODE_OF_CONDUCT.md) applies to discussions, contributions and reviews.

## Run a local copy

Fork the repository, clone your fork and create a branch from `main`. Use Node.js 24, npm, Bash and Python 3 to match [CI](.github/workflows/ci.yml). Run these commands from the repository root.

```sh
npm ci
npm run build:pages
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open the [landing page](http://127.0.0.1:8000/) or [studio](http://127.0.0.1:8000/studio/). Rebuild after editing and refresh the page. Keep personal files outside the served directory.

## Reproduce a problem safely

Use fictional data in tests, screenshots and reports. Codex session logs can reveal prompts, code, paths and credentials. Leave out session files, account exports, network captures and private links.

For an import test, open **Make yours → Only use ChatGPT on the web?** in the studio and paste this report.

```json
{"dailyUsageBuckets":[{"startDate":"2026-01-12","tokens":1200}]}
```

Select **Use daily totals**. Expect 1,200 tokens on one active day. Close the film if it starts. **Privacy → Clear data** restores the demo.

## Choose the checks that fit your change

| Area | Where to start | What to verify |
| --- | --- | --- |
| Token counting | [Reader](src/reader.ts) and [parser cases](parser-test/checks.mts) | Add an invented input and the expected counts. Confirm the import still works after disconnecting the network. |
| Controls and layout | [Mobile studio guide](docs/mobile-studio.md) and [hardware tests](test/hardware.mts) | Try keyboard navigation, touch and reduced motion. Check a narrow screen for clipped controls. |
| Characters and exports | [Rendering guide](docs/rendering.md) and [portrait tests](test/twin.mts) | Preview the affected output on a WebGL 2 browser. Check which details appear when totals are hidden. |
| Public GitHub activity | [API client](src/public.ts) and [mocked requests](test/public.mts) | Use mock responses for missing data and rate limits. Confirm Local Air-Gap blocks the lookup. |

Preserve the [privacy boundary](docs/privacy.md). The reader operates in a sandbox with `connect-src 'none'`. Only summaries, progress and errors return through the message channel. Keep imports in memory and GitHub lookups opt-in.

## Open a pull request

Keep changes focused and user-facing text in English. Edit the templates and TypeScript under `src/`. The build creates the final pages. If you change element IDs, include the regenerated [DOM declarations](src/dom.d.ts) in your diff.

Run the same checks as CI for code changes.

```sh
npm run typecheck
npm test
npx playwright install --no-shell chromium firefox webkit
npm run test:e2e
python3 test/check_pages.py
```

Install the browsers once per Playwright version. The [browser suite](README.md#browser-verification) runs `npm run build:pages` before opening the site. A local run with `KEYKIN_EVIDENCE=1` saves traces for debugging. Keep them out of public reports.

Type checking regenerates the DOM declarations and checks the browser, worker and test projects. The tests generate a local `score.wav`. Leave generated previews, build directories and audio files out of your commit.

Target `main`. Explain the user-visible change, link any related issue and tell reviewers how to verify it. Include the checks you ran and any device or browser coverage still needed. For a documentation change, check the rendered Markdown, images and links.
