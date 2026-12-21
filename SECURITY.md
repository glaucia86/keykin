# Reporting a security issue

If you think Keykin exposed a session file, sent an unexpected request or included private information in an export, **report it privately**. Please keep details out of public issues, pull requests and screenshots.

## Contact the maintainer

1. Open the repository’s [Security tab](https://github.com/glaucia86/keykin/security). If **Report a vulnerability** is available, use that private form.
2. If the form is unavailable, send [Glaucia Lemos](https://www.linkedin.com/in/glaucialemos/) a private message asking for a secure way to report a Keykin issue. Leave technical details and attachments out of the first message.

Include the affected page or commit, browser and OS versions, what you expected, what happened and the smallest steps that reproduce the issue with fictional data. Describe the kind of information involved without sending it. Never attach real logs, account exports, access tokens, private URLs or network captures.

If you suspect a credential was exposed, revoke it with its provider immediately. Closing the tab clears Keykin’s in-memory session. It cannot undo copies already shared, downloads or earlier requests.

## What to check

Keykin publishes a static site from `gh-pages`. Mention whether you used [the hosted app](https://glaucia86.github.io/keykin/) or built a specific revision of `main`. The two can differ.

- **File access.** The page receives the selected files or pasted report before the isolated reader runs. The [sandbox](src/isolate.html) blocks network access with `connect-src 'none'`. The reader should return only summaries, progress and errors.
- **Network access.** Optional GitHub lookups can send a public handle, filters and dates. A shared Kin link includes its code in the URL. Neither flow needs raw Codex logs.
- **Exports.** A poster, film, card or caption can show different information. A mismatch between the preview and the saved result is worth reporting.

See the [privacy guide](docs/privacy.md) for the intended behavior. Use your own test environment and [fictional inputs](CONTRIBUTING.md#reproduce-a-problem-safely).
