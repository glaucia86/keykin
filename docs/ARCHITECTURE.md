# Keykin architecture

Keykin is a static, local-first web app. The browser reads activity, calculates usage and animates the Kin. A single import can produce two views of the same events. **My usage** uses the source calendar. **My recap** preserves the Studio's UTC calendar.

[Architecture decisions](adr/README.md) · [Data model](DATA_MODEL.md) · [Privacy](privacy.md) · [Testing](TESTING.md) · [Performance](PERFORMANCE.md)

## C4 level 1 · System context

```mermaid
flowchart LR
    person([Person using Codex]) -->|Chooses files or pastes totals| app["Keykin in the browser"]
    host["Static host"] -->|HTML, scripts, assets| app
    app -->|Optional public lookup| github["GitHub API"]
    app -->|Private annual JSON| person
    person -->|Opens the file| phone["Keykin on a second device"]
    app -->|Kin Code or AR link| guest([Recipient])
```

The same build runs on both devices. A person moves a private usage file between them. The public Kin Code carries appearance and rhythm. Neither flow requires an account, a synchronization service or a backend for session logs. An optional GitHub lookup sends public search parameters to GitHub. The static host can see requests for the app.

## C4 level 2 · Browser containers

```mermaid
flowchart TB
    shell["Service worker"] -->|Cached app assets| ui["Home and Studio · My usage"]
    subgraph sandbox["Opaque sandbox · no network"]
        bridge["Reader frame"] <-->|One import| worker["Disposable parser worker"]
    end
    ui -->|Files or JSON via MessageChannel| bridge
    bridge -->|Progress, summaries or error| ui
    ui <-->|Opt-in daily summaries| history[("Usage IndexedDB")]
    ui <-->|Editions and earned levels| memories[("Tab collection and optional IndexedDB")]
    ui -->|Kin Code and optional in-memory move| ar["Separate AR viewer"]
    ar -->|Camera mode or immersive session| device["Browser camera and WebXR"]
```

The [importer](../src/import.ts) filters a selection in the page, then passes it through the [isolated frame](../src/isolate.ts) to a new [worker](../src/reader.ts). The frame and worker enforce `connect-src 'none'`. Closing the port and terminating the worker release the scan. The page receives aggregate results through [typed messages](../src/types.d.ts). It can see the original selection, so a trustworthy build and origin matter.

The [build](../src/build.py) composes the classic Studio scripts in dependency order and packages the AR viewer separately. Both use the Three.js engine. The reader bridge is also embedded in the sandbox document with a matching content security policy hash for offline starts. The [Pages packager](../src/pages.py) computes the [service worker](../src/sw.js) cache version from an explicit list of assets. Private data and on-demand AR assets stay outside this list.

## Dashboard paths and ownership

Open **My usage** from Home or the Studio, or visit `/keykin/#usage`. The dashboard is a view in the app. It can open with fictional activity, an in-memory summary or saved years. A normal return to Home with saved usage can resume the dashboard. A public companion link opens the requested guest.

| Action | Owner and effect |
| --- | --- |
| Import or refresh | [Dashboard controller](../src/usage.ts) validates the reader result, checks for a potentially destructive annual replacement and retains the previous summary on cancellation or failure. A reusable folder handle lives only in the tab. |
| Change the period | [Usage calculations](../src/usageDomain.ts) derive totals and comparable windows from the selected dates. [Charts](../src/usageCharts.ts) present the result as bars, a calendar and an accessible table. Filtering leaves Studio settings, credits and editions alone. |
| Save or erase history | [Usage repository](../src/usageStore.ts) validates records, checks the revision and replaces years in a transaction. A local storage marker signals changes to other tabs. The collection has independent consent and erasure. |
| Create a recap | The Studio can adopt an edition from a UTC summary and build a [film snapshot](../src/film.ts). A private phone transfer lacks event times, so creating a UTC recap from scratch requires sessions or UTC daily totals. |
| Earn or replay a move | [Identity](../src/identity.ts) retains the highest level reached in each month. [Movement sampling](../src/moves.ts) provides poses for the dashboard, collection and personal AR. Replacing the year's usage with fewer active days preserves earned levels. |

The [AR viewer](../src/ar.ts) also works directly at `/keykin/ar/#kin=ABRMSA`. A personal replay opens a same-origin viewer in a frame and sends the selected move ID in memory. The viewer does not load the usage repository or collection. Opening its URL separately carries only the public Kin. See [Holo AR](holo-ar.md) for camera modes and device requirements.

## Constraints for changes

- Keep input adapters behind the reader boundary. Validate new fields and test the exported file independently from the Studio and private collection formats.
- Keep date calculations and motion sampling independent of WebGL. Reading a table and exporting an annual summary must work without a graphics context.
- Treat browser storage as origin-wide. Project paths under the same GitHub Pages hostname share access. Evaluate a dedicated origin before deploying sensitive history storage.
- Preserve the old public links and private backup reader. Add a decision record when changing identity, storage consent, calendar interpretation or what crosses a device boundary.
