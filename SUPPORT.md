# Getting help with Keykin

Start with the [sample studio](https://glaucia86.github.io/keykin/studio/). It runs on fictional activity and needs no folder access, sign-in or GitHub account.

| What you see | What to try |
| --- | --- |
| The character does not appear | Use a browser with WebGL 2 and hardware acceleration. If graphics were interrupted, give the browser a moment to restore the scene. Reloading clears the in-memory recap. |
| Your phone cannot choose a folder | Use **Make yours** to enter a Kin Code. To generate a recap from counts, expand **Only use ChatGPT on the web?** and follow the [daily report example](CONTRIBUTING.md#reproduce-a-problem-safely). |
| Your totals differ from another device | The reader counts available logs by UTC day. Deleted sessions, other computers and sessions started in another year can affect coverage. See [Counting tokens](README.md#counting-tokens). |
| GitHub activity is unavailable | Check the Local Air-Gap switch and wait for any local scan to finish. Public searches can hit GitHub rate limits. You can still make a local recap. |
| You cannot save an MP4 | In **Save & share**, choose **Poster**. The browser must support WebCodecs H.264 over HTTPS or localhost. Try recent desktop Chrome or Edge, or save a PNG. |
| Motion controls are unavailable | Move the pointer, swipe the card or use arrow keys. Reduced motion disables tilt. You can save the card without granting sensor access. |

## Where to ask

- For usage questions, [search existing issues](https://github.com/glaucia86/keykin/issues) or [ask a public question](https://github.com/glaucia86/keykin/issues/new?template=question.yml).
- For reproducible bugs or feature proposals, [choose an issue form](https://github.com/glaucia86/keykin/issues/new/choose).
- For suspected leaks or vulnerabilities, use the [private reporting process](SECURITY.md).
- For code and documentation changes, see [Contributing](CONTRIBUTING.md).

Public reports only need your browser, device and steps with sample data. Keep real session files, pasted reports, personal screenshots, account details and private links off GitHub.
