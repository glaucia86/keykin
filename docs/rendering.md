# Rendering Keykin

Keykin draws the character in Three.js and composites the film on a 2D canvas. The player, browser export and HyperFrames demo all call [`drawFilm`](../src/film.ts) with a time in seconds. That makes it possible to inspect a single frame, scrub backward or render the whole film without recording the screen.

| Goal | Entry point | Result |
| --- | --- | --- |
| Play with a character | `src/keykin.html` | Live WebGL 2 scene and a character-only sample film |
| Preview a recap | `src/studio.html` | Seekable 18-second film, initially using fictional activity |
| Save from the studio | **Save PNG** or **Save MP4** | 1080 × 1920 portrait or 720 × 1280 video at 24 fps |
| Save a Holo Card | **Save & share → Holo Card → Save PNG** | 1080 × 1512 still with a foil finish and Kin Code |
| Save a GitHub duo | Duo portrait preview | 1080 × 1350 PNG with independent controls for the handle and counts |
| Render a demo from the terminal | [`composition.py`](../composition.py) and HyperFrames | 720 × 1280 video of the fictional year |

## Run a local preview

Run the commands in this guide from the repository root. Use Python 3, Node.js 22.19 or newer and a browser with WebGL 2. For MP4 export, use a recent Chrome or Edge on localhost or HTTPS with H.264 encoding support.

```sh
npm ci
npm run build
python3 -m http.server 8000 --bind 127.0.0.1 --directory src
```

Open [the studio](http://127.0.0.1:8000/studio.html) or [the landing page](http://127.0.0.1:8000/keykin.html). Keep session logs and personal exports outside the served directory. The sample flow works without a GitHub lookup or a sessions folder.

The build runs TypeScript 7 in strict mode for the browser and isolated worker. [`bundle.sh`](../bundle.sh) bundles [the 3D renderer](../src/kin.ts) and Three.js with esbuild. [`src/build.py`](../src/build.py) assembles the studio, landing page and design guide from the compiled scripts, templates and assets. After editing a source file, run `npm run build` and reload. Serve the entire `src/` folder locally. The HTML references shared scripts, fonts and styles in `src/static/`, the manifest, icons and art. Run `npm run build:pages` to package the public site under `site/` and `python3 test/check_pages.py` to verify the project-relative URLs and security policies. The studio remains excluded from indexing.

The four WOFF2 web fonts are compressed copies of the corresponding TrueType files in `src/assets/`. The standalone composition still uses TrueType. The responsive landing poster uses a 576-pixel WebP at smaller display sizes.

## Change the character or a shot

[`src/art.ts`](../src/art.ts) maps an activity snapshot to traits such as shell color, eye shape and tempo. Its seeded generator lets the same input and palette reproduce the same character. A Kin Code encodes visual and rhythm traits. It carries no activity log or exact token total.

[`src/kin.ts`](../src/kin.ts) builds a jointed model with rounded geometry, a curved cable, procedural materials and a shader for the LED face. The camera, head, keycap, arms and legs move independently. [`src/play.ts`](../src/play.ts) passes drag angles, gaze, action and elapsed time into `kinView` for live interaction. The renderer reuses one WebGL canvas and caches two models. **Copy each result with `drawImage` before calling `kinView` again.** The duo scene relies on that order.

The [live bench](../src/bench.ts) interpolates the exploded view and lighting separately from the pose clock. The renderer projects joints through the current camera onto a second, transparent 2D canvas. The labels, lighting and inspection tools stay out of exports. A [Holo Card](../src/holo.ts) reuses one character render over a printed grid. The browser moves four layers in perspective and adds a foil reflection. Saving composites them into a flat PNG.

For the film, `drawFilm` draws the background, places the rendered toy and adds type, stickers and transitions in a 720 × 1280 coordinate system. The camera cuts in `src/kin.ts` follow the chapter boundaries in `src/film.ts`.

| Seconds | First frame at 24 fps | Shot |
| --- | ---: | --- |
| 0–2.5 | 0 | The cursor blinks and the first keypress wakes the face. |
| 2.5–6 | 60 | The camera moves over the keycap as tokens count up. |
| 6–9 | 144 | The full character jumps into view with the active-day count. |
| 9–12 | 216 | The character dances. Local sessions appear when available. |
| 12–14.5 | 288 | Takeoff shows the peak month or the selected public PR statistic. |
| 14.5–18 | 348 | The name and recap appear. A GitHub activity report brings in the second character. |

Keep each pose a function of the snapshot and time. For example, derive a jump from seconds since the cut so seeking directly to frame 144 gives the same pose as playing through it. Keep new randomness seeded. Font rasterization, WebGL drivers and encoders can still change individual pixels or file bytes.

To inspect a cut, run this in the studio's browser console. It displays the last frame before takeoff and the first two frames of the new shot using fictional data. Press **Escape** to close the comparison.

```js
{
  await document.fonts.ready
  const sample = snapshot(demo(), -1, true, null)
  const strip = document.createElement('dialog')
  strip.style.width = 'min(96vw, 960px)'
  for (const frame of [287, 288, 289]) {
    const canvas = document.createElement('canvas')
    canvas.width = 720
    canvas.height = 1280
    canvas.style.width = '33%'
    drawFilm(canvas, sample, frame / 24)
    strip.append(canvas)
  }
  strip.onclose = () => strip.remove()
  document.body.append(strip)
  strip.showModal()
}
```

Pass `-1` in place of the time to inspect the poster. It uses a dedicated pose at 17.66 seconds. A paused frame at that timestamp can differ from the poster.

## Browser playback and export

[`src/player.ts`](../src/player.ts) uses elapsed playback time to select each frame. It synthesizes the score in a worker and plays the samples through Web Audio. After a seek, audio resumes at the new time. The player mute button and **Include soundtrack in MP4** are separate controls.

[`movieBytes`](../src/film.ts) draws 432 frames at `i / 24` for `i` from 0 through 431. WebCodecs encodes H.264 and mp4-muxer combines the frames with optional AAC audio in memory. Slower machines can take longer than 18 seconds to finish. If H.264 encoding is unavailable, try the PNG export. Both paths need a working WebGL scene.

## Update the score

[`src/score.ts`](../src/score.ts) synthesizes the original 120 BPM track *Little Switch*, including the mechanical clicks. The browser player uses the function directly. HyperFrames reads a WAV and the browser MP4 exporter reads embedded AAC. Regenerate both after a score change. The following commands use FFmpeg with its native AAC encoder.

```sh
npm test
ffmpeg -i score.wav -c:a aac -profile:a aac_low -ar 48000 -ac 1 -b:a 160k -f adts src/assets/score.aac
npm run build
```

Confirm the overwrite when replacing the existing AAC file. The generator verifies two identical runs, finite samples, peak magnitude below 0.9 and exactly 864,000 mono samples. It writes 16-bit PCM at 48 kHz. The browser muxer expects seven-byte ADTS headers, skips the encoder priming packet and trims the last packet to the film duration. If you change the duration, update the score, audio test, muxer, player controls, camera timeline and composition together.

## Render the HyperFrames demo

After `npm ci` and `npm run build`, use a Chromium browser with WebGL 2 and have FFmpeg available.

```sh
npm test
python3 composition.py
npx --no-install hyperframes render ./hf -o keykin.mp4 \
  --fps 24 --quality looks --workers 1 --no-browser-gpu --no-low-memory-mode
```

The composition script copies the renderer, fonts, GSAP and WAV into `hf/`. It uses `snapshot(demo(), -1, true, null)` by default. A paused GSAP timeline exposes a clock to HyperFrames. Seeking the clock calls `drawFilm` directly. HyperFrames handles video encoding and audio from the WAV, so this workflow does not require browser WebCodecs.

The command requests software rendering. If browser discovery fails, set `HYPERFRAMES_BROWSER_PATH` to the Chromium executable. If the model is missing, check WebGL 2 support in that browser. Rerun `python3 composition.py` whenever the renderer, film, fonts or WAV change. The composition always uses the fictional demo.

## Verify a change

```sh
npm run typecheck
npm test
```

These checks use synthetic data, mocked GitHub responses and a simulated canvas. They cover parsing, public search filters, privacy switches, solo and duo drawing calls, and audio repeatability. Inspect the real rendering separately.

1. Drag a character on the landing page. Try **B**, **S** and **D** for Boop, Spin and Dance. Check the controls again with reduced motion enabled.
2. In the studio, compare the full year and one month. Seek across every cut in both directions. Replay with sound and check the keypress, takeoff and final pose.
3. Hide the Codex totals and save a PNG. In the sample GitHub duo, hide the counts and check the saved portrait. Verify that no unwanted identity or totals appear.
4. Save an MP4 with sound and another without it. Play both to the end. Check the downloaded file with FFprobe, replacing the example filename with your export.

```sh
ffprobe -v error -count_frames \
  -show_entries stream=codec_name,width,height,avg_frame_rate,nb_read_frames,sample_rate,channels:format=duration \
  -of json keykin.mp4
```

Expect 432 video frames at 24 fps, 720 × 1280 and about 18 seconds. A browser export with sound should include one 48 kHz mono AAC stream. The silent export should contain only video.

## Media and licenses

Use fictional data for public examples and review every visible handle, count and avatar before sharing. Keep `hf/`, `score.wav` and local renders out of version control. The project's MIT license covers the original code. Preserve the [third-party notices](../src/assets/) for Three.js, mp4-muxer, fzstd, Tabler and the fonts when redistributing builds. GSAP has its own [standard license](https://gsap.com/standard-license/). Check the rights to any new artwork, music or footage before adding it.
