# Keykin on a phone

Choose **Try sample year** to explore a fictional year. Open **Exploded View** and switch the desk lamp to **3AM**. Rotate the character to see how each label tracks its part. In **Save & share**, tap **Holo Card** to try the reflective finish.

On the landing page, move the pointer over the stage, tap a control or focus the character to start the live view. The studio starts the live view automatically. For keyboard shortcuts, focus the character, a stage control or a crew button first. Use **B**, **S** and **D** to boop, spin and dance. In the studio, **E** toggles Exploded View. Hold **Space** on the focused character for X-Ray, or use the X-Ray button.

| Inspect the rig | Collect a card |
| :---: | :---: |
| <img src="images/exploded-view.png" width="280" alt="Boko, opened up on the 3AM workbench"> | <img src="images/holo-card.png" width="280" alt="Boko trading card with a foil border and an October keycap"> |

## What happens on the device

The same traits that shape the companion drive the labels. The keycap represents the peak month, the LEDs represent token category order, and the dance tempo comes from average tokens per active day. When a breakdown is missing, the LEDs use their default widths. The 12fps switch steps the pose clock. Dragging and inspecting still respond between poses.

The studio uses a single Three.js renderer. Eight light sources follow the face, chest LEDs and desk controls. The lid, visor, display and cable move apart in local space. The camera projects their anchors onto a separate Canvas 2D overlay. The live lighting and callouts stay out of the film.

Choose **Play in AR** on the Holo Card to open the same Kin on this phone. Try tabletop placement on an ARCore phone, touch controls, or experimental hand gestures. Choose **Show AR card** for a stationary QR edition. The [Holo AR guide](holo-ar.md) covers device support, the camera-free 3D view and private HTTPS testing.

The classic Holo Card preview tilts four printed layers. Motion sensors are optional. The PNG is a still image. Browsers omit the `#kin=` fragment from requests to the web host. Older `?kin=` links still send the code on first load. The code omits session files, exact counts, dates, handles and project names. A phone can also receive a code by hand.

## Change map

All paths are relative to the repository root.

| File | Change |
| --- | --- |
| `src/home.html` | Adds the sample-year shortcut in the hero. |
| `src/home.ts` | Moves the shared stage controls and protects a loaded recap on return. |
| `src/index.html` | Provides a first-paint name, bench controls, privacy disclosures, pairing and export panels. |
| `src/dom.d.ts` | Regenerates native DOM types from the templates. |
| `src/hardware.ts` | Selects the pose rate, offers sound once per page session and routes audio unlock gestures. |
| `src/hardware.css` | Styles the switches, keycaps, feedback and bench lighting. |
| `src/tactileSynth.ts` | Primes Web Audio during a gesture and gates playback behind opt-in. |
| `src/mobile.css` | Adjusts safe areas, dynamic heights, touch targets and responsive layouts. |
| `src/play.ts` | Wires E, gesture handling, motion preferences, pixel limits and graphics recovery. |
| `src/loupe.ts` | Tracks the primary finger during X-Ray inspection. |
| `src/bench.ts` | Eases the lamp and exploded view, draws projected labels and provides a text equivalent. |
| `src/benchLight.ts` | Computes light positions, material shading and desk reflections. |
| `src/kin.ts` | Separates parts, projects anchors and handles WebGL context changes. |
| `src/import.html` | Keeps folder and Kin Code actions visible above expandable details. |
| `src/modal.css` | Styles import and privacy dialogs for desktop and touch screens. |
| `src/import.ts` | Clears a consumed Kin link during a source change. |
| `src/kinLink.ts` | Validates fragment and legacy query codes and creates clean public links with manual copy fallback. |
| `src/kin.css` | Fits the code, copy action and manual fallback in Pair up. |
| `src/rush.ts` | Opens linked companions and stops active effects when reduced motion changes. |
| `src/app.ts` | Connects the selected poster or card to save, share and sticker actions. |
| `src/film.ts` | Probes the exact H.264 configuration and interrupts encoding on context loss. |
| `src/holo.ts` | Draws card layers, handles optional motion permission and composites the PNG. |
| `src/holo.css` | Provides the foil, perspective, responsive preview and reduced-motion treatment. |
| `src/build.py` | Includes the new scripts and styles in both static entry points. |
| `src/pages.py` | Publishes the social image and matching Open Graph and X metadata. |
| `src/art/social.jpg` | Supplies the 1200 × 630 share preview. |
| `test/hardware.mts` | Checks the independent speed buttons and their pressed states. |
| `test/twin.mts` | Exercises link privacy, validation, round trips and H.264 capability outcomes. |
| `README.md` | Updates the controls, sharing instructions and export options. |
| `docs/privacy.md` | Describes link visibility, card contents and sensor lifetime. |
| `docs/rendering.md` | Documents the live effects and still-card pipeline. |
| `docs/images/exploded-view.png` | Shows the night workbench with fictional data. |
| `docs/images/holo-card.png` | Shows a sample collectible in the mobile export panel. |
| `docs/mobile-studio.md` | Records the design decisions, file changes and verification steps. |

## Reproduce the checks

Run `npm ci`, `npm run typecheck`, `npm test` and `npm run build:pages`. The build runs `bundle.sh`. Serve the resulting site with `python3 -m http.server 8000 --bind 127.0.0.1 --directory site`.

1. At widths of 360, 390 and 430 CSS pixels, try the hero controls and both dialogs. Scroll vertically and check that dragging the active lens moves only the lens.
2. Open `/#kin=ABRMSA` and the legacy `/?kin=ABRMSA` separately and confirm Piko appears in the studio. A malformed code must not load a companion. Copy a link from Pair up and check that it contains only the public URL and code.
3. Enable reduced motion. Check the stationary card and immediate bench transitions. With motion allowed, decline sensor access and verify pointer input still works.
4. On a browser without H.264 encoding, check PNG, Holo Card, Kin link and Key Rush sticker options. With a compatible encoder, the poster view offers MP4.
5. After loading the app, disconnect the network and use a fictional import. Confirm the status display locks during processing. Close the film before returning home and use **My studio** to return to the imported recap.
6. Check actual iOS Safari and Android Chrome before release. Emulated viewports and permission responses cannot validate real sensors, Safari audio policies, hardware limits or device cutouts.
