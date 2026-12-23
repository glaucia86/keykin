[![Inside Keykin. Turn a year of Codex activity into a 3D keyboard companion and an 18-second film in your browser.](docs/images/inside-keykin.jpg)](https://glaucia86.github.io/keykin/)

<p align="center">
  <a href="https://glaucia86.github.io/keykin/"><img alt="Live site availability" src="https://img.shields.io/website?url=https%3A%2F%2Fglaucia86.github.io%2Fkeykin%2F&amp;up_message=online&amp;up_color=037a55&amp;down_message=offline&amp;down_color=c33a3a&amp;label=Site&amp;logo=githubpages&amp;style=for-the-badge&amp;labelColor=191a23&amp;logoColor=white"></a>
  <a href="https://github.com/glaucia86/keykin/actions/workflows/ci.yml"><img alt="CI on main" src="https://img.shields.io/github/actions/workflow/status/glaucia86/keykin/ci.yml?branch=main&amp;label=CI&amp;logo=githubactions&amp;style=for-the-badge&amp;labelColor=191a23&amp;logoColor=white"></a>
  <a href="https://github.com/glaucia86/keykin/actions/workflows/pages/pages-build-deployment"><img alt="Latest GitHub Pages deployment" src="https://img.shields.io/github/deployments/glaucia86/keykin/github-pages?label=Deploy&amp;logo=github&amp;style=for-the-badge&amp;labelColor=191a23&amp;logoColor=white"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/github/license/glaucia86/keykin?label=License&amp;color=ffcc4c&amp;style=for-the-badge&amp;labelColor=191a23&amp;logoColor=white"></a>
</p>
<p align="center">
  <a href="tsconfig.json"><img alt="TypeScript 7.1.2 in strict mode" src="https://img.shields.io/badge/TypeScript-7.1.2-3047ee?logo=typescript&amp;style=for-the-badge&amp;labelColor=191a23&amp;logoColor=white"></a>
  <a href="src/kin.ts"><img alt="Three.js 0.180.0" src="https://img.shields.io/badge/Three.js-r180-3047ee?style=for-the-badge&amp;logo=threedotjs&amp;logoColor=white&amp;labelColor=191a23"></a>
  <a href="src/play.ts"><img alt="WebGL 2 and Canvas 2D" src="https://img.shields.io/badge/WebGL_2-Canvas_2D-006850?style=for-the-badge&amp;labelColor=191a23"></a>
  <a href="src/film.ts"><img alt="WebCodecs H.264" src="https://img.shields.io/badge/WebCodecs-H.264-006850?style=for-the-badge&amp;labelColor=191a23"></a>
</p>

<p align="center">
  <strong><a href="https://glaucia86.github.io/keykin/">Create your Keykin</a></strong> ·
  <a href="https://glaucia86.github.io/keykin/readme/#player">Watch the film</a> ·
  <a href="https://glaucia86.github.io/keykin/studio/">Try the sample year</a> ·
  <a href="https://glaucia86.github.io/keykin/readme/">Interactive guide</a>
</p>

# Keykin

**Track your Codex activity throughout the year.** Explore your daily tokens with a 3D keyboard companion. Play its moves in AR or turn a month or year into a portrait and an 18-second film. You can add a second character shaped by your public GitHub activity.

Start with [Boko’s fictional year](https://glaucia86.github.io/keykin/studio/) and select **Play demo**. You can explore the whole studio without signing in, installing anything or sharing a file.

Built by [Glaucia Lemos](#about-the-creator) · [Technology stack](#technology-stack) · [Contribute](CONTRIBUTING.md) · [Get help](SUPPORT.md)

## Contents

1. [Why I built Keykin](#why-i-built-keykin)
2. [My usage](#my-usage) and [from desktop to pocket](#from-desktop-to-pocket)
3. [Privacy and data handling](#privacy-and-data-handling)
4. [Architecture](#architecture) and [technology stack](#technology-stack)
5. [Counting tokens](#counting-tokens)
6. [How the film is made](#how-the-film-is-made)
7. [GitHub duo](#github-duo)
8. [Run Keykin locally](#run-keykin-locally)
9. [Build, test and contribute](#build-test-and-contribute)
10. [About the creator](#about-the-creator)

## Why I built Keykin

I wanted a way to share my year with Codex without having to share what I was working on.

A token counter can tell me when I was active. It can’t tell me which fix mattered, whether an experiment worked or how much I learned. I wanted the recap to feel personal without turning token volume into a productivity score.

So I used the numbers as material for a character. My busiest month can change the symbol on its head. The way I use tokens sets the rhythm of its dance. I can give a friend a code to meet that character and keep the exact numbers to myself.

— [Glaucia Lemos](https://github.com/glaucia86), creator of Keykin

## My usage

Open **My usage** from Home or the Studio, or add `#usage` to the app address. The sample uses a fictional 2026. Switch between a day, the last seven days, a month, the year to date and a custom range. Select a day in **Activity** or open **View daily totals** to tell a reported zero from a missing date.

1. On your computer, choose **Import data** and select your Codex `sessions` folder or paste daily totals. **Refresh** can reread a folder if the browser grants access in this tab. Keykin estimates activity from the records you provide. It cannot check your billing or remaining quota.
2. For a phone, use **Data & privacy → Export usage summary**. Transfer the small, unencrypted JSON file privately. On the phone, choose **Import data → Open usage summary**. Keep the sessions folder on your computer. Repeat the transfer when you want new numbers.
3. Earn a move after 1, 3, 7, 14 and 21 active days in a calendar month. Pick an unlocked move and choose **AR** for a private replay. Public links only carry the Kin Code. Try the [one-phone AR walkthrough](docs/holo-ar.md#play-on-one-phone).
4. Use **My recap** to revisit the Studio. A transferred summary preserves calendar dates. The UTC recap needs the original sessions or a separate UTC report.

Usage stays in the tab unless you enable **Save usage on this device**. This setting is separate from saving your collection. Each import replaces a single year. Keykin asks before replacing a more complete summary with fewer dates or lower figures. Earned moves stay in your collection. See [how the numbers work](docs/DATA_MODEL.md).

## From desktop to pocket

[![Boko in the desktop studio, with a fictional year of activity and a selectable monthly timeline](docs/images/studio.jpg)](https://glaucia86.github.io/keykin/studio/)

On the landing page, move over the stage, tap it or focus the character to start 3D. The studio starts automatically. Pick a month to see how the character and film change. Drag to turn or tap to say hello. With focus on the stage, a stage control or a crew button, try **B** for Boop, **S** for Spin and **D** for Dance.

| On your phone | Key Rush |
| :---: | :---: |
| <img src="docs/images/studio-phone.jpg" width="255" alt="Boko in the mobile studio, with touch controls below the character"> | <img src="docs/images/rush-phone.jpg" width="255" alt="Key Rush showing the yellow timing target and a 12-beat round"> |
| Choose **Pair up → Copy link** to open this companion on another device. You can also enter a Kin Code by hand. | Tap when the moving bar crosses the yellow zone. Eight hits in twelve beats unlock a gold pose. |

### Try the controls

| X-Ray | Local Air-Gap |
| :---: | :---: |
| <img src="docs/images/inspect.jpg" width="255" alt="A circular lens shows Piko’s wireframe, visor, key symbol, color and dance cadence"> | <img src="docs/images/airgap.jpg" width="255" alt="A frosted dome covers Piko while the switch blocks optional GitHub lookups"> |
| Hold **Space** with the character focused or toggle **X-Ray**. Move your pointer or drag the lens with a finger. | Choose **Local Air-Gap** to block GitHub lookups. The dome also closes automatically during imports. |

Choose **12fps** for stop motion or **60fps** for smooth motion. You can still rotate the character between poses. Pause idle motion to keep the toy still. With motion enabled, leave the window focused for eight seconds to see who taps the glass.

From the landing page, **Try sample year** opens the studio with fictional activity. Try these two views with the same companion.

| Exploded View under the 3AM lamp | Holo Card |
| :---: | :---: |
| <img src="docs/images/exploded-view.png" width="255" alt="Boko with the visor, keycap, lights and USB cable detached, with callouts for the sample year"> | <img src="docs/images/holo-card.png" width="255" alt="A metallic trading card with Boko, an October keycap and the sample Kin Code"> |
| Press **E** or tap **Exploded View**, then choose **3AM**. Turn the toy to see the callouts follow its parts. | Select **Save & share → Holo Card**. Swipe, move the pointer or use the arrow keys. Choose **Enable tilt** to use device motion where available. |

On a phone, choose **Play in AR** to put your Kin on a table or floor in a compatible browser. Make it jump, spin or dance. Try **Hand gestures** to control it in the camera view, or **Show AR card** for a scannable print. See the [Holo AR guide](docs/holo-ar.md) for device requirements, camera-free 3D and private testing.

The [studio guide](docs/mobile-studio.md) maps each control to its implementation and explains how to test the mobile flows.

The speaker in the navigation bar turns on synthesized switch clicks, action sounds and Key Rush cues. Sound effects start muted. The player and MP4 soundtrack have their own controls.

<details>
<summary><strong>See the landing page and the monthly yearbook</strong></summary>

[![Piko and five other companions on the Keykin landing page](docs/images/keykin.jpg)](https://glaucia86.github.io/keykin/)

The landing page introduces Piko. Choose **My yearbook** in the studio to see one companion for each active month.

<p align="center">
  <img src="docs/images/yearbook-sample.png" width="450" alt="Class of 2026 yearbook with a different sample companion for every month">
</p>

</details>

All screenshots and film scenes in this guide use fictional activity.

## Privacy and data handling

**The reader processes files on your device. Keykin keeps the logs out of network requests and browser storage.** Your derived character, edition history and play memories use session storage. Choosing **Remember on this device** also saves these in IndexedDB. See [privacy and erasure](docs/privacy.md) and [how identity works](docs/identity.md). The app has no analytics or tracking pixels. It doesn’t ask for an email address, ChatGPT sign-in or API key.

| Your action | What happens |
| --- | --- |
| Open the site | GitHub Pages serves the app. The host can log page and asset requests, including your IP address. |
| Choose a folder | The page can see names and relative paths in your selection. Logs may contain prompts, code and secrets. An isolated worker scans matching files in memory and returns summaries, progress and errors. |
| Stay in the tab | The tab holds the recap and may retain a folder handle for **Refresh**. Going back to the landing page keeps the recap available. |
| Add GitHub | A lookup sends the supplied public username, date range and filters to GitHub. GitHub sees your IP address. Opting into a photo adds profile and avatar requests. No Codex files or token totals go with them. |
| Share a result | Check the film, portrait and caption separately. Hiding Codex numbers can leave GitHub credits visible. Use **Remove GitHub credits** to omit them. A yearbook can reveal inactive months. |
| Clear the session | Clear each separately with **Data & privacy → Erase all usage**, **Privacy → Clear recap** and **My collection → Erase memories**. Browser permissions, downloads, clipboard copies and posts can outlive the session. |

The LCD’s **0 BYTES SENT** describes the session reader’s network policy. Its sandbox always enforces `connect-src 'none'`, even when the switch is off. The switch adds a separate block on optional GitHub lookups. If you choose to run a lookup, a second line counts public request attempts in this tab, including failures. That counter stores no handles or URLs.

**Copy link** puts the six-character code in a fragment such as `#kin=ABRMSA`. Browsers omit the fragment from HTTP requests. Older `?kin=` links still work and send the code to the host on first load. Browsers, clipboards and messaging apps can retain the full link.

Once the page has finished loading, you can disconnect and import again in the same tab. **OFFLINE MODE • VERIFIED** means the browser reported a disconnection and Keykin blocked optional GitHub requests. The app makes no connectivity probe. The manual Air-Gap setting survives reconnection.

**Wait for offline setup in Play settings.** On HTTPS and localhost a versioned service worker caches the app, studio, reader and export tools. Public GitHub lookups still need a connection. Browsers may evict cached files. The private backup is an unencrypted JSON file. Share a Kin Code to transfer appearance alone.

A Kin Code carries appearance and rhythm. Those traits can reflect usage patterns, but the code contains no username, dates or exact totals. Codes can repeat. A Key Rush challenge also includes the score.

<details>
<summary><strong>Verify local processing yourself</strong></summary>

1. [Run the studio locally](#run-keykin-locally) and wait for it to load.
2. In browser developer tools, open **Network**, clear the request log and switch to **Offline**.
3. Import the [fictional daily report](#try-an-import-without-real-logs) and save a PNG. Inspect the requests and browser storage.
4. Reconnect before trying a public GitHub lookup. Inspect the search parameters to see what leaves the device.

The main page receives your selection before the parser is isolated. Use a build and device you trust. The sandbox cannot protect against a modified parent page or a malicious browser extension. Revoke remembered folder access in browser settings if needed.

</details>

[Read the privacy guide](docs/privacy.md)

## Architecture

[System diagrams](docs/ARCHITECTURE.md) · [Design decisions](docs/adr/README.md) · [Data model](docs/DATA_MODEL.md) · [Testing](docs/TESTING.md) · [Performance](docs/PERFORMANCE.md)

Keykin is a static web app. The live studio and local exports use the same snapshot of your selected month or year. Your companion’s appearance and rhythm determine its six-character Kin Code. The renderer never needs your conversation transcript.

[![An isolated reader summarizes local Codex activity. The resulting traits feed the live studio, Kin Code and local exports. Optional GitHub counts shape a second character.](docs/images/architecture.png)](docs/images/architecture.png)

[Full-size diagram](docs/images/architecture.png) · [Accessible HTML source](docs/architecture.html) · [Privacy guide](docs/privacy.md)

The dashed green path starts when you request a public GitHub lookup. [`gitTwin()`](src/film.ts) uses the returned counts to create a teammate. Adding a teammate or GitHub credits to the poster and film leaves your main companion and its Kin Code unchanged.

### Where the boundary sits

1. [The importer](src/import.ts) filters the file selection and passes matching files through a `MessageChannel` to a [sandboxed frame](src/isolate.html). Its temporary Web Worker runs with network connections blocked by `connect-src 'none'`.
2. [The worker](src/reader.ts) streams JSONL, decompresses Zstandard files and skips lines larger than 96 KiB. It can return local daily totals for the dashboard and UTC monthly totals, active-day counts, activity bands, coverage warnings and the available token breakdown for the recap. Raw messages, paths and response IDs stay out of the summary.
3. [`snapshot()`](src/film.ts) selects a month or the year. [`traits()`](src/art.ts) uses a seeded generator so the same snapshot and palette reproduce the same character.
4. [Three.js](src/kin.ts) draws the character. [`drawFilm()`](src/film.ts) uses Canvas 2D to compose the poster and each MP4 frame on a dedicated export canvas without recording the live studio. The [Holo Card](src/holo.ts) has its own renderer.

### Technology stack

| Where it runs | Technologies |
| --- | --- |
| [Browser interface](src/index.html) | <img alt="HTML5" src="https://img.shields.io/badge/HTML5-252637?style=flat-square&amp;logo=html5&amp;logoColor=white"> <img alt="CSS" src="https://img.shields.io/badge/CSS-252637?style=flat-square&amp;logo=css&amp;logoColor=white"> <img alt="TypeScript 7.1.2" src="https://img.shields.io/badge/TypeScript_7.1.2-3047ee?style=flat-square&amp;logo=typescript&amp;logoColor=white"> |
| [3D and motion](src/kin.ts) | <img alt="Three.js r180" src="https://img.shields.io/badge/Three.js_r180-3047ee?style=flat-square&amp;logo=threedotjs&amp;logoColor=white"> <img alt="WebGL 2" src="https://img.shields.io/badge/WebGL_2-252637?style=flat-square&amp;logo=webgl&amp;logoColor=white"> <img alt="GLSL" src="https://img.shields.io/badge/GLSL-252637?style=flat-square"> <img alt="Canvas 2D" src="https://img.shields.io/badge/Canvas_2D-252637?style=flat-square"> <img alt="Device Orientation" src="https://img.shields.io/badge/Device_Orientation-252637?style=flat-square"> |
| [Local import](src/isolate.html) | <img alt="Web Workers" src="https://img.shields.io/badge/Web_Workers-006850?style=flat-square"> <img alt="MessageChannel" src="https://img.shields.io/badge/MessageChannel-006850?style=flat-square"> <img alt="CSP" src="https://img.shields.io/badge/CSP-006850?style=flat-square"> <img alt="File System Access" src="https://img.shields.io/badge/File_System_Access-006850?style=flat-square"> <img alt="fzstd" src="https://img.shields.io/badge/fzstd-006850?style=flat-square"> |
| [Sound and film](docs/rendering.md) | <img alt="Web Audio" src="https://img.shields.io/badge/Web_Audio-252637?style=flat-square"> <img alt="WebCodecs" src="https://img.shields.io/badge/WebCodecs-3047ee?style=flat-square"> <img alt="H.264" src="https://img.shields.io/badge/H.264-252637?style=flat-square"> <img alt="AAC" src="https://img.shields.io/badge/AAC-252637?style=flat-square"> <img alt="mp4-muxer" src="https://img.shields.io/badge/mp4--muxer-252637?style=flat-square"> |
| [Opt-in integrations](src/public.ts) | <img alt="GitHub REST API" src="https://img.shields.io/badge/GitHub_REST_API-006850?style=flat-square&amp;logo=github&amp;logoColor=white"> <img alt="Web Share" src="https://img.shields.io/badge/Web_Share-006850?style=flat-square"> <img alt="Clipboard API" src="https://img.shields.io/badge/Clipboard_API-006850?style=flat-square"> |
| [Build and tests](package.json) | <img alt="Node.js" src="https://img.shields.io/badge/Node.js-252637?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white"> <img alt="npm" src="https://img.shields.io/badge/npm-252637?style=flat-square&amp;logo=npm&amp;logoColor=white"> <img alt="esbuild" src="https://img.shields.io/badge/esbuild-252637?style=flat-square&amp;logo=esbuild&amp;logoColor=white"> <img alt="Bash" src="https://img.shields.io/badge/Bash-252637?style=flat-square&amp;logo=gnubash&amp;logoColor=white"> <img alt="Python 3" src="https://img.shields.io/badge/Python_3-252637?style=flat-square&amp;logo=python&amp;logoColor=white"> <img alt="Prettier" src="https://img.shields.io/badge/Prettier-252637?style=flat-square&amp;logo=prettier&amp;logoColor=white"> |
| [Offline demo render](composition.py) | <img alt="HyperFrames" src="https://img.shields.io/badge/HyperFrames-3047ee?style=flat-square"> <img alt="GSAP" src="https://img.shields.io/badge/GSAP-252637?style=flat-square&amp;logo=gsap&amp;logoColor=white"> <img alt="Chromium" src="https://img.shields.io/badge/Chromium-252637?style=flat-square"> <img alt="FFmpeg" src="https://img.shields.io/badge/FFmpeg-252637?style=flat-square&amp;logo=ffmpeg&amp;logoColor=white"> |
| [CI and hosting](.github/workflows/ci.yml) | <img alt="GitHub Actions" src="https://img.shields.io/badge/GitHub_Actions-3047ee?style=flat-square&amp;logo=githubactions&amp;logoColor=white"> <img alt="GitHub Pages" src="https://img.shields.io/badge/GitHub_Pages-3047ee?style=flat-square&amp;logo=githubpages&amp;logoColor=white"> |

The browser generates the personal film locally with WebCodecs. [HyperFrames and GSAP](docs/rendering.md#render-the-hyperframes-demo) are used only for the command-line sample. The static site needs no application server or account.

### Why TypeScript 7?

I started with JavaScript to test the animation and export loop. As the project grew, the most important design question became what each part of the app was allowed to know.

[TypeScript 7.1.2](package.json) checks the browser, the worker and the Node.js tests in strict mode. The [shared contracts](src/types.d.ts) describe the messages that cross the sandbox boundary. A progress message can report how many files have been scanned. Only a successful result supplies usage or recap data. The UI must distinguish a genuine zero from a missing GitHub count.

Types help catch mismatches during development. The parser still validates log entries and daily reports at runtime. The [worker configuration](tsconfig.worker.json) uses Web Worker APIs without the DOM. The [browser configuration](tsconfig.json) includes the DOM, and [the tests](tsconfig.tests.json) run under Node.js.

The live stage samples the character clock at `Math.floor(seconds * 12) / 12` in stop motion. Camera drags and the loupe run on the display clock. The inspector reuses the rig and projection for a depth pass and a wireframe pass. A small Canvas 2D lens samples that cached view and draws its readout from the same traits used for the model. The beat clock runs at `120 × tempo` BPM and drives both the dance pose and its light and sound cues.

The exported film keeps its own 24 fps timeline. The lens, dome, UI particles and live sound effects stay out of saved media.

Three.js handles geometry and lighting. Canvas 2D puts text and charts in a fixed coordinate system. The build compiles the TypeScript to JavaScript and assembles static pages that run directly in a browser.

## Counting tokens

A session log can repeat a running counter. Consider three observations from a session that starts at zero.

| Observation | Running counter | New tokens |
| --- | ---: | ---: |
| First turn | 100 | +100 |
| Repeated snapshot | 100 | +0 |
| Next turn | 145 | +45 |
| **Counted for the session** | | **145** |

Adding all three readings would report 345 tokens. The [parser](src/reader.ts) prefers individual usage records within each file and deduplicates by response ID when available. Otherwise, it uses changes in the cumulative counter, falling back to per-turn counts when needed. Counter resets are flagged as uncertain. Without IDs, matching repeated events across files is an estimate.

| Activity signal | Character trait |
| --- | --- |
| Busiest month | With at least two reported months, the peak selects one of six keycap symbols. Ties use the first matching month. |
| Tokens per active day | The average selects one of four dance tempos. The mapping cycles, so higher usage doesn’t guarantee a faster dance. |
| Token mix | Chest lights show the relative order of uncached input, cached input and output. Cached tokens are already part of input. Incomplete breakdowns get neutral lights. |

**Coverage matters.** The dashboard groups logs by day in the importing computer’s time zone. The Studio uses UTC. Reports with dates and no time zone use UTC. A local session is a file that contributed usage. Other devices, cloud activity, deleted logs and sessions started in a different year may be missing. Shared folders may mix accounts. Treat the result as a local estimate.

## How the film is made

The film is a small animated program. Give it a character, a few numbers and a time in seconds, and it can draw that moment from scratch. The browser generates the movie locally without recording the screen, calling an AI video service or sending a render job to a server.

[**Watch the 18-second film**](https://glaucia86.github.io/keykin/readme/#player) · [Open the sample MP4](https://glaucia86.github.io/keykin/readme/assets/keykin-demo.mp4) · [Rendering guide](docs/rendering.md)

Select a scene to open the player at its first frame. Press play when you’re ready.

| Wake up | Token count | Active days |
| :---: | :---: | :---: |
| [![Boko wakes up with a blinking cursor](docs/images/scene-1.jpg)](https://glaucia86.github.io/keykin/readme/#frame-0) | [![The camera tilts over the white keycap as the token count climbs](docs/images/scene-2.jpg)](https://glaucia86.github.io/keykin/readme/#frame-60) | [![Boko jumps against a yellow disc for 270 active days](docs/images/scene-3.jpg)](https://glaucia86.github.io/keykin/readme/#frame-144) |
| 0 s · frame 0 | 2.5 s · frame 60 | 6 s · frame 144 |
| **Session dance** | **Peak month** | **Meet Boko** |
| [![Boko dances for 450 sample sessions](docs/images/scene-4.jpg)](https://glaucia86.github.io/keykin/readme/#frame-216) | [![Boko takes off against an orange burst for October](docs/images/scene-5.jpg)](https://glaucia86.github.io/keykin/readme/#frame-288) | [![The final portrait introduces Boko and its Kin Code](docs/images/scene-6.jpg)](https://glaucia86.github.io/keykin/readme/#frame-348) |
| 9 s · frame 216 | 12 s · frame 288 | 14.5 s · frame 348 |

The separate [Film studio](docs/film-studio.md) offers Cinematic, Unboxing, Funny, Signature and an Evolution Replay from your collection. Each edition has its own locally generated soundtrack. The following steps describe the classic Recap.

### What happens when you select Save MP4?

1. **Set the clock.** [`movieBytes()`](src/film.ts) samples `drawFilm()` at `i / 24` seconds for frames 0 through 431. Frame 144 always lands at six seconds. A slower device can take longer to export without changing the movie’s duration.
2. **Animate the character.** Three.js positions the camera, head, keycap, limbs and cable. A shader draws the face. Canvas 2D adds the background, type, transitions and chosen credits.
3. **Encode the picture.** Each canvas image becomes a WebCodecs `VideoFrame`. The browser encodes H.264 at 720 × 1280, requesting a keyframe every 48 frames and closing each frame after submission.
4. **Package the file.** With sound enabled, `mp4-muxer` combines the video with a prepared 48 kHz mono AAC track. The browser makes the finished MP4 available to save or share.

### Why render one frame at a time?

**18 seconds × 24 frames per second = 432 frames.** One uncompressed RGBA frame takes about 3.52 MiB. Keeping all 432 would take about 1.48 GiB before encoder overhead. Keykin reuses a canvas and waits for the encoder when more than seven requests are queued. The compressed MP4 still occupies memory during export.

<details>
<summary><strong>Where do Web Audio, GSAP and HyperFrames fit?</strong></summary>

The [interactive player](src/player.ts) draws the current playback time and plays [*Little Switch*](src/score.ts), an original score with synthesized key clicks, through Web Audio. The browser export steps through every frame with the same drawing function. The player’s mute control and **Include soundtrack in MP4** are independent.

For a repeatable developer demo, [`composition.py`](composition.py) connects the drawing function to a paused GSAP timeline. HyperFrames seeks that timeline in Chromium and renders the fictional year with a WAV soundtrack. Visitors don’t need the developer toolchain. GPU drivers, font rendering and encoders can still affect pixels and file bytes.

</details>

The interactive scene needs WebGL 2. MP4 export also needs HTTPS or localhost, WebCodecs and an available H.264 encoder. Try a recent Chrome or Edge. Keykin checks the H.264 configuration before offering **Save MP4**. On a WebGL-capable device without that encoder you can still save the poster or Holo Card as a PNG, play for a Key Rush sticker, or copy a Kin link.

## GitHub duo

<p align="center">
  <a href="https://glaucia86.github.io/keykin/#duo"><img src="docs/images/duo-sample.png" width="410" alt="Piko and Yezu in a fictional duo portrait showing public GitHub activity"></a>
</p>

[Try GitHub duo](https://glaucia86.github.io/keykin/#duo) with a sample companion or your local recap. The second character reflects public work. Matching date ranges can’t establish whether Codex helped with a particular pull request. You control whether the portrait includes a handle and counts.

[The GitHub client](src/public.ts) calls `GET /search/issues` directly with `is:public`, omitting credentials and the referrer. It checks completeness, keeps counts and discards matching item details.

| Metric | How the date range applies |
| --- | --- |
| PRs merged | The author’s public pull requests merged during the period. |
| PRs and issues opened | The author’s public pull requests and issues created during the period. |
| PRs reviewed | Other authors’ non-draft public PRs opened in the period and reviewed by the account at any time. Multiple reviews of one PR count once. |

A verified zero and an unavailable count mean different things. If a secondary query hits a rate limit, Keykin can keep the verified merge count and mark the missing metric unavailable. A failed lookup leaves the local recap usable.

## Run Keykin locally

To build from source, use Git, Node.js 22.19 or newer, npm, Bash and Python 3. The lockfile pins the TypeScript compiler. No global TypeScript installation or API key is needed.

```sh
git clone https://github.com/glaucia86/keykin.git
cd keykin
npm ci
npm run build
python3 -m http.server 8000 --bind 127.0.0.1 --directory src
```

Open the [landing page](http://127.0.0.1:8000/keykin.html), [studio](http://127.0.0.1:8000/studio.html) or [design system](http://127.0.0.1:8000/design/). Keep private files outside the served directory.

### Try an import without real logs

In the studio, select **Make yours**, expand **Only use ChatGPT on the web?** and paste this fictional report.

```json
{
  "dailyUsageBuckets": [
    { "startDate": "2026-01-12", "tokens": 1200 }
  ]
}
```

Select **Use daily totals**. Expect 1,200 tokens on one active day. Open **Privacy → Clear data** to restore the demo.

### Choose your own sessions

| Platform | Suggested folder |
| --- | --- |
| macOS or Linux | `~/.codex/sessions/2026` |
| Windows | `%USERPROFILE%\.codex\sessions\2026` |

Grant access only to the folder you intend to read. Avoid selecting the entire `.codex` directory. The reader recognizes Codex rollout files ending in `.jsonl` or `.jsonl.zst`.

Browsers require permission to read a local directory. If your phone doesn’t offer folder selection, use a Kin Code or a daily report containing only dates and counts. A GitHub username cannot retrieve personal Codex activity.

## Build, test and contribute

Start with [CONTRIBUTING.md](CONTRIBUTING.md) for a safe test fixture and a checklist for each area. After the [local setup](#run-keykin-locally), edit the TypeScript sources and HTML templates. The build recreates the browser scripts under `.build/` and the generated pages under `src/`.

```sh
npm run typecheck
npm test
npm run build
```

The [DOM type generator](src/dom-types.py) maps element IDs in the HTML templates to their native element types. It runs before compilation and type checking. Edit the templates to change these bindings.

The checks cover [101 parser cases](parser-test/checks.mts), [six GitHub client cases](test/public.mts), [motion, network isolation and audio controls](test/hardware.mts), [portrait and film rendering calls, including privacy controls](test/twin.mts), and [score repeatability](audio-test/generate.mts). The audio check writes `score.wav`. The canvas tests use a simulated context, so verify the actual film on a WebGL device too.

### Browser verification

Playwright runs [six user journeys](test/journeys.spec.mts) on desktop Chromium, Firefox and WebKit, plus emulated iPhone 16 and Pixel 9 touch profiles. See the [verification report and screenshots](docs/browser-verification.md) for coverage, WebGL fallback behavior and physical device checks.

After `npm ci`, install the browsers once. The suite builds the site and serves it at `http://127.0.0.1:4173/keykin/` to match the Pages path.

```sh
npx playwright install --no-shell chromium firefox webkit
npm run test:e2e
npx playwright show-report playwright-report
```

On Linux, add `--with-deps` to the install command if system libraries are missing. Set `KEYKIN_EVIDENCE=1` locally to retain successful traces and sample downloads. Use fictional data and keep traces private because they can contain form values, screenshots and URLs.

For a pull request, open its [CI run](https://github.com/glaucia86/keykin/actions/workflows/ci.yml) and download **keykin-browser-report** under **Artifacts**. Extract it and run `npx playwright show-report <extracted-folder>`. CI keeps the report for seven days and disables network traces.

<details>
<summary><strong>Render the fictional year from the command line</strong></summary>

After the build and tests above, use Chromium with WebGL support and FFmpeg, including `ffprobe`.

```sh
python3 composition.py
npx --no-install hyperframes render ./hf -o keykin.mp4 \
  --fps 24 --quality looks --workers 1 \
  --no-browser-gpu --no-low-memory-mode
```

Inspect the resulting file or substitute the name of a studio download.

```sh
ffprobe -v error -show_entries \
  stream=codec_name,width,height,nb_frames,r_frame_rate,duration,sample_rate \
  -of json keykin.mp4
```

Expect 432 video frames at 24 fps, 720 × 1280 and about 18 seconds. A browser export with sound includes one 48 kHz mono AAC track.

</details>

<details>
<summary><strong>Find your way around the source</strong></summary>

| Area | Files |
| --- | --- |
| Type contracts | [types.d.ts](src/types.d.ts), [studio.d.ts](src/studio.d.ts) |
| Bundle and assemble | [bundle.sh](bundle.sh), [build.py](src/build.py), [pages.py](src/pages.py) |
| Import and summarize | [import.ts](src/import.ts), [isolate.html](src/isolate.html), [isolate.ts](src/isolate.ts), [reader.ts](src/reader.ts) |
| Generate and animate | [art.ts](src/art.ts), [kin.ts](src/kin.ts), [play.ts](src/play.ts) |
| Inspect the live rig | [blueprint.ts](src/blueprint.ts), [loupe.ts](src/loupe.ts), [dome.ts](src/dome.ts) |
| Bench lighting and exploded view | [bench.ts](src/bench.ts), [benchLight.ts](src/benchLight.ts) |
| Trading cards and Kin links | [holo.ts](src/holo.ts), [kinLink.ts](src/kinLink.ts) |
| Controls, impacts and sound effects | [hardware.ts](src/hardware.ts), [impacts.ts](src/impacts.ts), [tactileSynth.ts](src/tactileSynth.ts) |
| Compose, play and score | [film.ts](src/film.ts), [player.ts](src/player.ts), [score.ts](src/score.ts) |
| Public activity and games | [public.ts](src/public.ts), [twins.ts](src/twins.ts), [rush.ts](src/rush.ts) |

</details>

<details>
<summary><strong>Deployment and site availability</strong></summary>

| Badge | What it checks |
| --- | --- |
| **Site** | Whether the [public homepage](https://glaucia86.github.io/keykin/) responds. Check the [studio](https://glaucia86.github.io/keykin/studio/) and [guide](https://glaucia86.github.io/keykin/readme/) separately. |
| **CI** | The latest [CI run on main](https://github.com/glaucia86/keykin/actions/workflows/ci.yml). Each push to `main` and pull request targeting it runs strict type checks, offline tests, a production build and [browser journeys](#browser-verification). |
| **Deploy** | The latest deployment to the `github-pages` environment. The [Pages workflow](https://github.com/glaucia86/keykin/actions/workflows/pages/pages-build-deployment) runs when the published branch changes. |

Shields.io may cache badge results. Open the linked run for current details.

Run `npm run build:pages` starting with a clean `site/` directory. The [packaging script](src/pages.py) selects the app, studio and artwork. Review the generated files before updating the root of the [gh-pages branch](https://github.com/glaucia86/keykin/tree/gh-pages). A change on `main` needs a separate Pages update.

The [interactive guide and sample film](https://github.com/glaucia86/keykin/tree/gh-pages/readme) live in `readme/` on that branch. Preserve that directory when updating the app. Keep local logs, personal exports and developer render files out of deployments.

</details>

### Community and licensing

| I want to… | Start here |
| --- | --- |
| Ask a question or troubleshoot an export | [Support](SUPPORT.md) |
| Propose an idea or report a bug | [Choose an issue form](https://github.com/glaucia86/keykin/issues/new/choose) |
| Submit a fix or improve the docs | [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) |
| Report a possible data leak or vulnerability | [Private reporting instructions](SECURITY.md) |
| Cite Keykin in a paper or presentation | [Citation metadata](CITATION.cff) |

Use fictional activity in public reports. Session files can expose prompts, code, credentials and project names.

Keykin’s original code is available under the [MIT license](LICENSE). Third-party libraries and fonts retain their own terms. See the [bundled notices](src/assets/) and the [GSAP license](https://gsap.com/standard-license/).

Keykin is an independent project unaffiliated with OpenAI and GitHub.

---

## About the creator

<div align="center">
  <a href="https://github.com/glaucia86"><img src="docs/images/glaucia-lemos.png" width="156" height="156" alt="Glaucia Lemos, creator of Keykin"></a>
  <h3>Glaucia Lemos</h3>
  <p><strong>Principal Software Engineer · Microsoft MVP · Codex &amp; Devin Ambassador</strong></p>
  <p>I build AI applications and teach software engineering through open-source projects, workshops and live coding.</p>
  <p><a href="https://glaucialemos.dev">Website</a> · <a href="https://glaucialemos.hashnode.dev/">Blog</a> · <a href="https://dev.to/glaucia86">DEV Community</a></p>
  <p>
    <a href="https://github.com/glaucia86"><img alt="Glaucia Lemos on GitHub" src="https://img.shields.io/badge/GitHub-181717?style=for-the-badge&amp;logo=github&amp;logoColor=white"></a>
    <a href="https://www.linkedin.com/in/glaucialemos/"><img alt="Glaucia Lemos on LinkedIn" src="https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge"></a>
    <a href="https://www.youtube.com/user/l32759"><img alt="Glaucia Lemos on YouTube" src="https://img.shields.io/badge/YouTube-C92121?style=for-the-badge&amp;logo=youtube&amp;logoColor=white"></a>
    <a href="https://www.instagram.com/glaucia.lemos.dev/"><img alt="Glaucia Lemos on Instagram" src="https://img.shields.io/badge/Instagram-B5275E?style=for-the-badge&amp;logo=instagram&amp;logoColor=white"></a>
    <a href="https://x.com/glaucia_lemos86"><img alt="Glaucia Lemos on X" src="https://img.shields.io/badge/X-17171D?style=for-the-badge&amp;logo=x&amp;logoColor=white"></a>
    <a href="https://www.twitch.tv/glaucia_lemos86"><img alt="Glaucia Lemos on Twitch" src="https://img.shields.io/badge/Twitch-7137C6?style=for-the-badge&amp;logo=twitch&amp;logoColor=white"></a>
  </p>
  <p><a href="#keykin">Back to top</a></p>
</div>
