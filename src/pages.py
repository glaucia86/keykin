"""Package the app, manifest and public assets for GitHub Pages."""
import hashlib
import json
from pathlib import Path
from shutil import copyfile
from build import HAND_FILES, HAND_RUNTIME, ROOT, STATIC_FILES, ar_page, build

DEST = ROOT.parent / "site"
URL = "https://glaucia86.github.io/keykin/"
SOURCE = "https://github.com/glaucia86/keykin"
CARD = "art/social.jpg"
TITLE = "Keykin | Your Codex activity"
DESCRIPTION = "Track your Codex tokens, play with your 3D companion in AR and turn a month or year into an 18-second film. Your logs stay on your device."
ALT = "Keykin, your code in character. Piko, a yellow keyboard companion, jumps between floating keycaps."
ART = ["hero", "hero-576", "book", "cap1", "cap2", "cap3"] + [f"pal{i}" for i in range(6)]


def main():
    (DEST / "art").mkdir(parents=True, exist_ok=True)
    (DEST / "studio").mkdir(exist_ok=True)
    (DEST / "static").mkdir(exist_ok=True)
    (DEST / "icons").mkdir(exist_ok=True)
    (DEST / "ar").mkdir(exist_ok=True)
    (DEST / "ar/index.html").write_text(ar_page(), encoding="utf-8")
    # Fetch camera assets on demand, outside the studio service worker shell.
    for name in (*STATIC_FILES, "ar.css", "ar.js", "arDetector.js"):
        copyfile(ROOT / "static" / name, DEST / "static" / name)
    (DEST / "static/gestures").mkdir(exist_ok=True)
    for name in (*HAND_FILES, *HAND_RUNTIME, "NOTICE"):
        copyfile(ROOT / "static/gestures" / name, DEST / "static/gestures" / name)
    copyfile(ROOT / "static/arHandWorker.js", DEST / "static/arHandWorker.js")
    for icon in (ROOT / "icons").glob("*.png"):
        copyfile(icon, DEST / "icons" / icon.name)
    copyfile(ROOT / "manifest.json", DEST / "manifest.json")
    for name in ART:
        asset = Path("art", name + ".webp")
        copyfile(ROOT / asset, DEST / asset)
    copyfile(ROOT / CARD, DEST / CARD)
    source = f'<a href="{SOURCE}" rel="noopener noreferrer" target="_blank">[[brand-github]] Source</a>'
    page = build(landing=True, nav=source)
    # Only the generic landing page is indexable, never the studio route.
    metadata = f"""<link rel="canonical" href="{URL}">
<meta property="og:url" content="{URL}">
<meta property="og:site_name" content="Keykin">
<meta property="og:title" content="{TITLE}">
<meta property="og:type" content="website">
<meta property="og:description" content="{DESCRIPTION}">
<meta property="og:image" content="{URL}{CARD}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{ALT}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{TITLE}">
<meta name="twitter:description" content="{DESCRIPTION}">
<meta name="twitter:image" content="{URL}{CARD}">
<meta name="twitter:image:alt" content="{ALT}">"""
    page = page.replace('<meta name="robots" content="noindex,nofollow">', metadata)
    (DEST / "index.html").write_text(page, encoding="utf-8")
    (DEST / "studio/index.html").write_text(build(root="../"), encoding="utf-8")
    (DEST / ".nojekyll").write_text("", encoding="utf-8")
    # Explicit list. Never precache unrelated files left in a local build tree.
    urls = ["./", "studio/", "manifest.json", CARD]
    urls += ["art/" + name + ".webp" for name in ART]
    urls += ["static/" + name for name in STATIC_FILES]
    urls += ["icons/" + icon.name for icon in sorted((ROOT / "icons").glob("*.png"))]
    worker = (ROOT / "sw.js").read_text(encoding="utf-8").replace("__SHELL__", json.dumps(urls))
    digest = hashlib.sha256(worker.encode())
    for url in urls:
        digest.update((DEST / url / "index.html" if url.endswith("/") else DEST / url).read_bytes())
    (DEST / "sw.js").write_text(worker.replace("__VERSION__", digest.hexdigest()[:16]), encoding="utf-8")


if __name__ == "__main__":
    main()
