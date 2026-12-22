# Browser verification · previous release

For the current implementation, see [the acceptance matrix](vivo.md) and [the new browser results](revisao.md). The following observations predate the service worker.

All 30 cases passed in a local run of the [Playwright suite](../test/journeys.spec.mts) using the packaged site under `/keykin/`. Two Firefox cases verified the static experience because WebGL 2 was unavailable. No cases were skipped or retried.

[Run the suite or open the CI report](../README.md#browser-verification). The results below describe the local verification of [PR #4](https://github.com/glaucia86/keykin/pull/4). The screenshots use fictional data.

## What the tests exercised

| Journey | Observed result |
| --- | --- |
| Home and studio | Both pages linked the same manifest and Apple icon. Chromium resolved the app ID, scope and launch URL to `/keykin/` in a disposable profile. |
| Import and clear | A bad date triggered an error. Two reports then produced 1,200 and 3,400 tokens offline. Clearing restored the demo. |
| Kin Codes | An invalid code showed an error. The fragment code stayed out of HTTP requests. A legacy query link opened the expected companion. |
| Modal controls | Desktop keyboard navigation stayed in the dialog. Escape or the touch close button returned focus to the trigger. |
| Studio and export | Four profiles exercised 3AM, Exploded View, X-Ray and the film player. Each download had a valid PNG signature and measured 1080 × 1512. Firefox showed the WebGL notice and disabled export. |
| Key Rush | Four profiles reached the result after 12 beats without horizontal overflow. Firefox hid the game when WebGL was unavailable. |

The five [profiles](../test/playwright.config.mts) used desktop Chromium, Firefox and WebKit plus an emulated iPhone 16 in WebKit and Pixel 9 in Chromium. The lab used Linux, software rendering and reduced motion. Physical iOS and Android installation, native sharing and sensor behavior still need device testing.

## Air-Gap across a reconnect

An additional Pixel 8 emulation run used DevTools to disconnect and reconnect the studio with Local Air-Gap enabled. Selecting **Add public PRs** with a fictional username showed an offline message on the first attempt. After reconnection, the second attempt showed that the manual switch still blocked GitHub. Chromium recorded 11 local requests during startup and zero HTTP requests during the two attempts.

| Offline | Reconnected | Holo Card on emulated iPhone |
| --- | --- | --- |
| <img src="verification/air-gap-offline.png" width="240" alt="Offline LCD and blocked lookup with Air-Gap enabled"> | <img src="verification/air-gap-online.png" width="240" alt="Air-Gap still blocks GitHub after reconnecting"> | <img src="verification/holo-card.jpg" width="240" alt="Holo Card preview for Boko before the PNG download"> |

## Before and after

These measurements compare [the previous revision](https://github.com/glaucia86/keykin/commit/4dbddd636412cefa113633d70b361420e3d678f6) and the corrected build. The width pairs show the Key Rush dialog's `scrollWidth` and `clientWidth` in CSS pixels.

| Check | Before | After |
| --- | --- | --- |
| iPhone 15 profile, WebKit, 734 × 343 | 696 / 694 | 694 / 694 |
| Pixel 8 profile, Chromium, 863 × 360 | 730 / 728 | 728 / 728 |
| App ID from Chromium's `Page.getAppManifest` | `/` | `/keykin/` |

The grid now divides the space left after the 2 px gap. Both manifest versions passed Chromium's installability check. Reading the resolved ID separately exposed the old origin-wide identity.

![Key Rush fits the Pixel 8 landscape viewport with the controls beside the companion](verification/key-rush.png)

## Installation and offline launch

Separate from the 30 automated cases, Chromium 156 installed the app through the DevTools Protocol in a temporary desktop profile. It initially opened in a tab. After selecting the standalone preference and restarting Chromium, both the home page and studio opened in standalone windows. The installation was removed after testing.

| Network state | Result |
| --- | --- |
| Disconnect after loading | The same tab completed repeated imports with no HTTP requests. |
| Restart offline with cached resources | The UI appeared, but `bridge.js` failed to load. The reader produced no result within eight seconds. |
| Restart offline after clearing the HTTP cache | The application scripts failed to load. Reconnecting restored startup. |

For an offline import, load the page while connected and keep that tab open. Installing the app does not guarantee a fresh offline launch.
