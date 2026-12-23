# Keykin performance

The dashboard derives each view from annual summaries in memory. A period change updates the plot, totals and table. It does not scan files, reopen the usage database or restart the 3D scene. The reader streams session files in a worker. The camera viewer, QR detector and optional hand model load separately from the dashboard.

## Local measurements

One Linux run used headless Chromium, software rendering, a local HTTP server, a new profile, a 1280 × 900 viewport, reduced motion and no service worker. The fixture contained 365 fictional days in 2026. The script uses a fixed January 2027 calendar date while leaving the performance clock running.

| Measurement | Goal | Observed |
| --- | ---: | ---: |
| Initial largest contentful paint on the sample dashboard | ≤ 2,500 ms | 128 ms |
| Initial layout shift, excluding recent input | ≤ 0.1 | 0 |
| Period change through forced layout, p95 of 32 | < 100 ms | 11 ms |
| Open, read and validate one saved year in IndexedDB, p95 of 32 | < 300 ms | 52 ms |
| Full page reload through visible restored move control | Track separately | 575 ms |
| Exported JSON for the fictional year | ≤ 20,000 bytes | 15,963 bytes |

A local period timing measures script and layout work. It excludes the delay before the event and the following paint. For a real interaction target of 200 ms or less, measure INP on representative devices. The initial shift sample covers the first second after fonts load. It cannot establish a full-session CLS or field percentiles. The file size depends on the number of digits in the daily counts.

## Reproduce

Use [the testing setup](TESTING.md) to build Pages and install Chromium. Start the static server with `python3 test/serve_pages.py`. In another shell run the following command.

```sh
node test/measure-usage.mjs
```

Pass a different local base URL including its trailing slash as the first argument to [the script](../test/measure-usage.mjs) when necessary. Repeat in an idle environment. Check storage and page-load times separately. For hardware checks record device, browser, power mode, connection, cold or warm cache and a distribution over repeated runs. Use only fictional totals in recordings.

## Home and AR

The existing [Home measurement](../test/measure.cjs) accepts a label (`before` or `after`) and a port serving the packaged site at its root. Set `KEYKIN_CHROMIUM` to the local Chromium binary if needed. These single runs compare the AR build before the dashboard with the combined preview. Transfer sizes sum resource entries and exclude the HTML document. They reflect local server behavior.

| Home viewport | Resource transfer before → after | First contentful paint before → after | Horizontal overflow |
| --- | ---: | ---: | ---: |
| 1440 × 960 | 1,962,734 → 2,014,493 bytes | 444 → 308 ms | 0 px |
| 390 × 844 | 1,913,656 → 1,965,415 bytes | 148 → 336 ms | 0 px |

The dashboard adds about 52 kB of resources to Home on this server. The mobile paint took longer in this run. Repeat on hardware before drawing conclusions. Home animation callback counts cannot establish AR rendering speed.

In the [synthetic QR trial](holo-ar.md), SwiftShader submitted 14.8 frames per second and completed 5.3 scans per second. Both fell below the 30 fps and 10–15 scans per second goals. The [physical device checklist](TESTING.md#real-device-checklist) covers autofocus, drift, occlusion, gestures, camera shutdown and thermal load. ARCore placement still requires physical validation.
