"""Build the local pages and shared static assets from the compiled scripts."""
import base64
import hashlib
import html
import json
import re
import subprocess
from pathlib import Path
from shutil import copyfile

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "assets"
STATIC = ROOT / "static"
BUILD = ROOT.parent / ".build"
MODULES = ROOT.parent / "node_modules"

FONTS = [
    ("Display", 400, "bricolagegrotesque800.woff2"),
    ("DM", 400, "dmsans400.woff2"),
    ("DM", 700, "dmsans700.woff2"),
    ("Type", 400, "spacemono400.woff2"),
    ("Serif", 400, "Serif.ttf"),
    ("Italic", 400, "Italic.ttf"),
]
STYLES = [
    "tokens", "style", "direct", "cinema", "kin", "home", "hardware", "rushFx",
    "impacts", "mobile", "modal", "holo", "living", "rig", "identity", "cinemaLab", "usage",
]
# Classic scripts share globals. Keep initializers in dependency order and start the app last.
SCRIPTS = [
    "ui", "art", "encoder", "arCode", "holoBase", "arCard", "score", "film", "player", "tactileSynth", "impacts", "loupe", "hardware",
    "moves", "play", "rush", "public", "twins", "home", "import", "bench", "kinLink", "holo", "music", "living", "pocketPlay", "identity", "cinemaLab", "usageDomain", "usageStore", "usageCharts", "usage", "app",
]
STATIC_FILES = [
    "app.css", "engine.js", "app.js", "export.js", "isolate.html", "bridge.js",
    *(filename for _, _, filename in FONTS),
]


# Optional hand recognition assets are served only on request, outside the
# offline shell. Ship the classic worker runtime only, with its original notices.
HAND_FILES = ["gesture_recognizer.task", "LICENSE", "README.md"]
HAND_RUNTIME = ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]
HAND_SHA256 = "97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482"


def hand_assets():
    src = ASSETS / "gestures"
    runtime = MODULES / "@mediapipe/tasks-vision"
    dest = STATIC / "gestures"
    if hashlib.sha256((src / "gesture_recognizer.task").read_bytes()).hexdigest() != HAND_SHA256:
        raise ValueError("Unexpected MediaPipe gesture model")
    dest.mkdir(exist_ok=True)
    for name in HAND_FILES:
        copyfile(src / name, dest / name)
    for name in HAND_RUNTIME:
        copyfile(runtime / "wasm" / name, dest / name)
    copyfile(runtime / "NOTICE", dest / "NOTICE")
    copyfile(BUILD / "ar/arHandWorker.js", STATIC / "arHandWorker.js")


def read(path):
    return path.read_text(encoding="utf-8")


def font_faces(prefix=""):
    return "\n".join(
        f'@font-face{{font-family:{family};font-weight:{weight};font-display:swap;'
        f'src:url("{prefix}{filename}")}}'
        for family, weight, filename in FONTS
    )


def minify(source, loader="js"):
    # Transform without bundling to keep shared globals and relative CSS URLs intact.
    target = "es2022" if loader == "js" else "safari16,chrome110,firefox120"
    return subprocess.run(
        [str(MODULES / ".bin/esbuild"), "--minify", f"--loader={loader}", f"--target={target}", "--charset=utf8"],
        input=source, stdout=subprocess.PIPE, encoding="utf-8", check=True,
    ).stdout


def substitute(script, token, replacement):
    # tsc may preserve either quote style around a build-time string literal.
    result, count = re.subn(r"""(['"])""" + re.escape(token) + r"\1", lambda _: replacement, script)
    if count != 1:
        raise ValueError(f"Expected one {token} marker, found {count}")
    return result


def build_assets():
    if not (BUILD / "engine.js").is_file():
        raise SystemExit("Compile the TypeScript sources first with npm ci and npm run build.")
    STATIC.mkdir(exist_ok=True)
    for _, _, filename in FONTS:
        copyfile(ASSETS / filename, STATIC / filename)
    styles = "\n".join(read(ROOT / f"{name}.css") for name in STYLES)
    (STATIC / "app.css").write_text(minify(font_faces() + "\n" + styles, "css"), encoding="utf-8")

    # Download with the page for offline use, but defer Three.js initialization
    # until the first 3D interaction. The standalone composition uses the raw bundle.
    engine = read(BUILD / "engine.js")
    (STATIC / "engine.js").write_text("function bootKin() {\n" + engine + "\n}\n", encoding="utf-8")
    app = "\n".join(read(BUILD / f"{name}.js") for name in SCRIPTS)
    (STATIC / "app.js").write_text(minify(app), encoding="utf-8")

    # The standalone viewer has no import, recap, storage, sound or game initializers.
    viewer = "\n".join(read(BUILD / f"{name}.js") for name in ("art", "arCode", "holoBase", "moves", "ar/ar"))
    (STATIC / "ar.js").write_text(minify(viewer), encoding="utf-8")
    copyfile(BUILD / "ar/arDetector.js", STATIC / "arDetector.js")
    hand_assets()
    styles = font_faces() + read(ROOT / "tokens.css") + read(ROOT / "ar.css")
    (STATIC / "ar.css").write_text(minify(styles, "css"), encoding="utf-8")

    mux = read(MODULES / "mp4-muxer/build/mp4-muxer.js")
    audio = base64.b64encode((ASSETS / "score.aac").read_bytes()).decode("ascii")
    export = read(BUILD / "gifenc.js") + "\n" + mux + "\nconst keykinAudio = " + json.dumps(audio) + ";\n"
    (STATIC / "export.js").write_text(minify(export), encoding="utf-8")

    # The frame can create a fresh worker per import even after going offline.
    worker = read(MODULES / "fzstd/umd/index.js") + "\n" + read(BUILD / "reader.js")
    bridge = substitute(read(BUILD / "isolate.js"), "KEYKIN_WORKER_SOURCE", json.dumps(minify(worker)))
    (STATIC / "bridge.js").write_text(minify(bridge), encoding="utf-8")
    copyfile(ROOT / "isolate.html", STATIC / "isolate.html")


def icon(match):
    svg = read(ASSETS / "icons" / (match[1] + ".svg"))
    return re.sub(r"\s+", " ", svg.replace("<svg", '<svg aria-hidden="true"')).strip()


def build(footer="", nav="", landing=False, root="./"):
    text = read(ROOT / "index.html")
    parts = {
        "FORM": read(ROOT / "import.html"),
        "USAGE": read(ROOT / "usage.html"),
        "IDENTITY": read(ROOT / "identity.html"),
        "CINEMA": read(ROOT / "cinemaLab.html"),
        "PLAYROOM": read(ROOT / "playroom.html"),
        "TWINS": read(ROOT / "twins.html"),
        "HOME": "",
        "POSTER": "",
        "NAV": nav,
        "FOOT": footer,
    }
    if landing:
        poster = 'art/hero-576.webp 576w, art/hero.webp 975w'
        sizes = '(max-width: 500px) 78vw, (max-width: 900px) 440px, 43vw'
        parts["POSTER"] = (
            '<link rel="preload" as="image" href="art/hero.webp" fetchpriority="high" '
            f'imagesrcset="{poster}" imagesizes="{sizes}">'
        )
        brand = text.split('aria-label="Keykin home">')[1].split("</button>")[0]
        cast = "".join(
            f'<button aria-label="Meet {name}" aria-pressed="{str(i == 0).lower()}">'
            f'<img alt="" width="260" height="260" loading="lazy" fetchpriority="low" src="art/pal{i}.webp"><span>{name}</span></button>'
            for i, name in enumerate(["Piko", "Numa", "Mizu", "Texi", "Zuro", "Lubi"])
        )
        parts["HOME"] = (read(ROOT / "home.html")
                         .replace("/*SRCSET*/", poster)
                         .replace("/*SIZES*/", sizes)
                         .replace("/*BRAND*/", brand)
                         .replace("/*SOURCE*/", nav)
                         .replace("/*CAST*/", cast))
        text = text.replace("<body>", '<body class="atHome">')
    for key, value in parts.items():
        text = text.replace(f"/*{key}*/", value)
    text = text.replace("/*ROOT*/", root)
    text = re.sub(r"\[\[([a-z0-9/-]+)\]\]", icon, text)
    # An opaque sandbox navigation can bypass the controlling service worker.
    # Embed the exact same build-only reader, never a report or runtime string.
    # Both CSPs must authorize these precise bytes for srcdoc to execute.
    bridge = read(STATIC / "bridge.js")
    if "</script" in bridge.lower():
        raise ValueError("A reader script cannot contain an HTML end tag")
    digest = base64.b64encode(hashlib.sha256(bridge.encode()).digest()).decode("ascii")
    allowed = f"'sha256-{digest}'"
    source = read(STATIC / "isolate.html").replace("script-src 'self'", "script-src " + allowed)
    source = source.replace('<script src="bridge.js"></script>', '<script>' + bridge + '</script>')
    text = text.replace("/*READER_HASH*/", allowed)
    text = text.replace("/*READER_DOCUMENT*/", html.escape(source, quote=True))
    licenses = "\n".join(read(path) for path in sorted(ASSETS.glob("*.txt")))
    licenses += "\n" + read(MODULES / "qrcode/license") + "\n" + read(MODULES / "dijkstrajs/LICENSE.md")
    return text + "\n<!--\n" + licenses.replace("--", "- -") + "\n-->\n"


def ar_page():
    brand = read(ROOT / "index.html").split('aria-label="Keykin home">')[1].split("</button>")[0]
    page = read(ROOT / "ar.html").replace("/*BRAND*/", brand)
    page = re.sub(r"\[\[([a-z0-9/-]+)\]\]", icon, page)
    licenses = "\n".join(read(path) for path in sorted(ASSETS.glob("*.txt")))
    licenses += "\n" + read(MODULES / "jsqr/LICENSE")
    return page + "\n<!--\n" + licenses.replace("--", "- -") + "\n-->\n"


def contrast_ratios():
    """Check the actual text tokens, including the darker LCD scanlines."""
    css = read(ROOT / "tokens.css")

    def palette(selector):
        body = css.split(selector + " {", 1)[1].split("}", 1)[0]
        return dict(re.findall(r"--([a-z-]+):\s*#([a-fA-F0-9]+);", body))

    def rgb(code, background="000000"):
        if len(code) == 3:
            code = "".join(c * 2 for c in code)
        alpha = int(code[6:] or "ff", 16) / 255
        return tuple((int(code[i:i+2], 16) * alpha + int(background[i:i+2], 16) * (1 - alpha)) / 255
                     for i in (0, 2, 4))

    def luminance(values):
        return sum(w * (c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
                   for c, w in zip(values, (.2126, .7152, .0722)))

    def check(ink, surface):
        low, high = sorted([luminance(rgb(ink)), luminance(surface)])
        ratio = (high + .05) / (low + .05)
        if ratio < 4.5:
            raise ValueError(f"Insufficient contrast for #{ink} on {surface}: {ratio:.2f}")
        return ratio

    base = palette(":root")
    # axe cannot resolve a gradient behind text. Test both end stops of
    # the key highlight against the actual key, speed and X-Ray paints.
    hardware = read(ROOT / "hardware.css")
    highlight = r"background:linear-gradient\(#([a-fA-F0-9]+),transparent 80%\),var\(--key-face\)"
    shine = re.search(highlight, hardware)[1]
    caps = [(base["text"], base["key-face"])]
    for selector in (".rocker button", "#instruments #xray,#benchTools #explode"):
        block = hardware.split(selector + " {", 1)[1].split("}", 1)[0]
        face = re.search(r"--key-face:#([a-fA-F0-9]+)", block)[1]
        ink = re.search(r"color:#([a-fA-F0-9]+)", block)[1]
        caps.append((ink, face))
    key_ratios = [check(ink, stop) for ink, face in caps for stop in [rgb(face), rgb(shine, face)]]
    lcd = []
    for state in ("lcd-", "lcd-locked-"):
        bg = base[state + "surface"]
        for color in (state + "ink", "lcd-status", "lcd-traffic"):
            for surface in (rgb(bg), rgb(base["lcd-stripe"], bg)):
                lcd.append(check(base[color], surface))
    day = palette("#exhibit")
    night = palette('#exhibit[data-lighting="3am"]')
    for mode, backdrop in ((day, "000000"), (night, "ffffff")):
        for color in ("callout-ink", "callout-text"):
            check(mode[color], rgb(mode["callout-surface"], backdrop))
    check(night["key-lit-ink"], rgb(night["key-lit-face"]))
    for key in ("boop", "spin", "dance"):
        check(night["legend-lit-ink"], rgb(night["glow-" + key]))
    return {
        "INK": check(base["text"], rgb(base["surface"])),
        "BODY": check(base["text-body"], rgb(base["surface"])),
        "BLUE": check("fff", rgb(base["action"])),
        "LCD": min(lcd),
        "KEY_GRADIENTS": min(key_ratios),
    }


def design(path, site):
    page = read(ROOT / "guide.html").replace("/*SITE*/", site)
    before, styles = page.split("<style>")
    styles, after = styles.split("</style>")
    page = before + '<link rel="stylesheet" href="guide.css">' + after
    for key, ratio in contrast_ratios().items():
        page = page.replace(f"/*{key}*/", f"{ratio:.2f}")
    path.mkdir(parents=True, exist_ok=True)
    (path / "guide.css").write_text(minify(font_faces("../static/") + styles, "css"), encoding="utf-8")
    (path / "index.html").write_text(page, encoding="utf-8")


if __name__ == "__main__":
    build_assets()
    design(ROOT / "design", "../keykin.html")
    (ROOT / "studio.html").write_text(build(), encoding="utf-8")
    (ROOT / "keykin.html").write_text(build(landing=True), encoding="utf-8")
