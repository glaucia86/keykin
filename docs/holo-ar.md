# Keykin Holo AR

## Play on one phone

Choose **Save & share → Holo Card → Play in AR** in the hosted Studio, open an AR link or enter your Kin Code in the viewer. Try Piko with `ABR-MSA`. This path needs no printed card, second screen or QR scan. Camera access starts only on a tap.

- **Place in my space** uses Chrome on an [ARCore-supported Android phone](https://developers.google.com/ar/develop/webxr/requirements) with Google Play Services for AR. Use HTTPS in a full browser tab. Move slowly over a well-lit table or floor. Aim the ring and tap **Place here**. The Kin rises, settles and waves. Walk around it to see the sides. **Move** lets you pick a new spot.
- **Play on camera** is the alternative when surface tracking is missing or the session cannot start. The toy follows the screen as you move your phone. The screen label stays visible.
- **Hand gestures** uses the same screen mode with optional hand recognition. It is independent of surface tracking. Hold one hand in view of the rear camera for at least 300 ms. Relax it between gestures. Open **Help** to check the moves. Loading the optional runtime and model takes about 23 MB before compression. This mode requires WebGL 2 on an OffscreenCanvas in a dedicated worker. If the browser cannot provide it, the viewer skips the model download and keeps the touch controls available.
- **View in 3D** lets you release the Kin from a virtual card and turn it without the camera.

Tap to boop, drag horizontally to turn, pinch with two fingers to resize from half to twice the original height, or tap **Dance**, **Jump** or **Spin**. The toy reacts on its own every 8–15 seconds. Direct actions take priority. Reduced motion replaces automatic actions and entrance effects with a steady pose. The viewer stays silent.

| One hand in camera view | Action |
| --- | --- |
| Open palm | Wave |
| Peace sign | Dance |
| Point up | Jump |
| Thumbs up | Spin |
| Closed fist | Stop the current action |
| Pinch thumb and index, then move | Drag the Kin in the camera view |

## Track a physical card

Scan the printed card or a second screen with the phone’s Camera app to open the viewer. Under **Have a QR card?**, choose **Start camera** and show the same QR to the browser. Keep the entire square in view as you move the card.

## Make a card

In the [studio](mobile-studio.md), choose **Save & share → Holo Card → Show AR card**. Use **Enlarge card** for scanning from a screen, **Save AR PNG** for printing, or **Copy AR link** for a recipient on the same phone. **Show classic card** restores the original foil and tilt controls.

To reissue an older card, open **Make yours**, enter its printed code under **Already have a Kin Code?** and select **Bring to life**. Then make the AR edition. The decorative bars on the classic print carry no QR payload.

The studio always exports the public address, even when running locally. Piko’s code is `ABR-MSA`, and the exported address is `https://glaucia86.github.io/keykin/ar/#kin=ABRMSA`. This address requires the AR route to be published. Use the separate test print below to evaluate an unpublished build.

## Prepare a private HTTPS preview

Use Node.js 24, npm, Bash and Python 3. Replace `https://example.test:4443` with a local HTTPS origin reachable from both devices. Use only the scheme, hostname and optional port, without a trailing slash. The phone must trust the certificate for that hostname.

```sh
npm ci
npx playwright install --no-shell chromium
npm run build:pages
node test/preview-ar.mjs https://example.test:4443 ABRMSA
```

The [preview script](../test/preview-ar.mjs) copies the Pages build, adds the test origin to the copied viewer and verifies the **LOCAL TEST** PNG with a second QR library. The last argument defaults to Piko. Try `A4NMFB` for Numa or `R8DEQV` for Mizu with custom finishes. Regenerate the test card after changing the origin or code. The script leaves `site/` and the studio’s public exports unchanged.

Serve **`.build/preview/`** as the document root of a local HTTPS server on that origin. Keep private keys outside the document root. On a trusted LAN with Python 3.14 or newer, one option is the following command. Substitute the server’s LAN address and your certificate paths.

```sh
python3.14 -m http.server 4443 --bind 192.168.1.20 --directory .build/preview \
  --tls-cert /path/to/example.test.crt --tls-key /path/to/example.test.key
```

| Open on | Example address |
| --- | --- |
| Laptop, to display or print the test card | `https://example.test:4443/keykin/test-card.png` |
| Phone, to open the same viewer manually | `https://example.test:4443/keykin/ar/#kin=ABRMSA` |
| Either device, to enter any valid Kin Code | `https://example.test:4443/keykin/ar/` |

A phone’s `localhost` points to the phone. An ordinary HTTP LAN address will usually block camera access. Open the viewer in a full browser tab if an embedded preview restricts the camera.

## Check on real phones

First check the one-phone path in Chrome on Android. Place Piko on a table and on the floor. Verify that each placement stays fixed as you sidestep, look down, walk back and rotate the phone. Test all three action buttons, the ground shadow during a jump, boop, scale, rotation and **Move**. Interrupt tracking and check recovery. Exit with both the in-page button and the system back control. Repeat with a custom Kin. Try each hand gesture in a separate session. Check the screen label, release between moves and ensure a stationary pose does not retrigger an action. Compare a non-ARCore phone using **Play on camera**. Record the device, Chrome version, tracking drift and frame times. Aim for at least 30 frames/s on the device.

[Automated XR checks](../test/arPlay.spec.mts) drive simulated poses through the actual WebGL renderer. They cannot measure a physical camera's stability. The [motion](../test/arMotion.mts), [placement](../test/arSpace.mts) and [gesture](../test/arHands.mts) checks also run offline with `npm test`.

For the QR edition, repeat these steps in Chrome on Android and Safari on iPhone with the test PNG displayed upright on a laptop, then printed flat on a table. Keep the print flat and include the white border around the QR.

1. Scan the test card in the phone’s Camera app. Open the link and check the Kin’s name, key and code. Verify that the browser waits for **Start camera** before asking for access.
2. Tap **Start camera**, allow access and aim at the same square. With motion enabled, watch for the hands on the glass and two taps. Select **Release Piko**. The toy should rise toward you from an upright card or away from the paper on a table.
3. Slide and rotate the card slowly. Look from one side while keeping the QR visible. Check that the toy stays over the seal, shows depth and responds to the card’s tilt. Turn the phone between portrait and landscape.
4. Cover the QR until the toy fades. Show a different Kin’s QR and check that the viewer stays on Piko. Reveal the original square and check that the released toy returns without a second release.
5. Tap **Exit** and check the camera indicator. Start again and switch apps. Returning to the browser should require another tap to resume. Deny permission once and check **Try again** after restoring access in site settings.
6. Try **View in 3D** without a camera. Release the Kin and drag the card or use the arrow keys to turn it. Repeat with reduced motion enabled and check for stable poses and an immediate transition.

Record the phone, OS, browser version, paper or screen, lighting, any drift and whether tracking recovers. [Synthetic pose checks](../test/arPose.mts) measure projected corners and a point above the plane. [Browser tests](../test/ar.spec.mts) use generated camera frames. Real autofocus, glare, lens distortion and sustained frame rate still need physical checks.

## Limits and privacy

- Surface placement uses immersive WebXR with hit testing and DOM overlay controls. Anchors improve tracking where available. Otherwise the pose stays in the local reference space until that space resets. The nominal height is 18 cm. Flat, textured surfaces work best. A moving table, full scene occlusion and persistent anchors across visits are outside this mode. If the browser cannot start AR, check camera and AR permissions and try the device's main Chrome browser.
- The [hand model and runtime](../src/assets/gestures/README.md) run locally in a dedicated worker. It accepts a single image at a time and returns only actions or pinch coordinates. No frames or landmarks are stored. The hand mode and the QR detector never run alongside an immersive session.

- The detector samples at most 12 times per second, with one frame in flight. After a match it checks the area around the last QR position. A miss restores the full search. The renderer runs separately. Under load, software rendering sometimes lost the marker briefly. In one 6.62-second Chromium run with SwiftShader and a stationary synthetic 480 × 640 video, the viewer submitted 98 model frames and completed 35 scans (14.8 frames/s and 5.3 scans/s). This falls below the targets of 30 frames/s and 10–15 scans/s. Phone performance remains unmeasured.
- Start with one large, well-lit QR in view. If tracking drops, reduce glare, move closer and hold the phone steady. Motion blur, steep angles, a folded print or interference from screen pixels can obscure the corners. Tracking estimates focal length and uses the QR width as its scale. The toy can drift on a wide-angle lens and cannot stay anchored once the marker is hidden.
- The viewer needs WebGL 2 for the 3D model. If unavailable, use the displayed name and Kin Code, then retry in a compatible browser. Load the viewer and camera assets while connected. The studio’s existing offline cache excludes the AR detector.
- The AR portrait, filename and QR use only the transferable Kin Code. The traits can suggest broad habits. Dates, exact counts, GitHub credits, memories and nontransferable accessories stay out of the AR edition. Browsers omit the fragment from HTTP requests. Anyone with a copy of the card or link can recreate those traits.
- The separate viewer leaves the recap and collection alone. It requests video without audio and processes frames on the device. It never uploads or saves camera images. A camera scan can update tracking only for the expected address and code. Leaving or hiding the viewer ends capture, including a permission request that resolves later. See [Privacy in Keykin](privacy.md) for the studio’s data controls.
