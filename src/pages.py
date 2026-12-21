"""Package only the public demo and its static images for GitHub Pages."""
from pathlib import Path
from shutil import copyfile
from build import ROOT, build

DEST = ROOT.parent / "site"
URL = "https://glaucia86.github.io/keykin/"
SOURCE = "https://github.com/glaucia86/keykin"
ART = ["hero", "book", "cap1", "cap2", "cap3"] + [f"pal{i}" for i in range(6)]


def main():
    (DEST / "art").mkdir(parents=True, exist_ok=True)
    (DEST / "studio").mkdir(exist_ok=True)
    for name in ART:
        asset = Path("art", name + ".webp")
        copyfile(ROOT / asset, DEST / asset)
    source = f'<a href="{SOURCE}" rel="noopener noreferrer" target="_blank">[[brand-github]] Source</a>'
    page = build(landing=True, nav=source)
    # Only the generic landing page is indexable, never the studio route.
    metadata = f"""<link rel="canonical" href="{URL}">
<meta property="og:url" content="{URL}">
<meta property="og:title" content="Keykin | Your year in Codex">
<meta property="og:type" content="website">
<meta property="og:description" content="Meet a 3D keyboard companion shaped by your Codex activity. Make an 18-second film in your browser.">
<meta property="og:image" content="{URL}art/hero.webp">
<meta property="og:image:alt" content="Piko, a yellow keyboard companion with a USB tail">
<meta name="twitter:card" content="summary">"""
    page = page.replace('<meta name="robots" content="noindex,nofollow">', metadata)
    (DEST / "index.html").write_text(page, encoding="utf-8")
    (DEST / "studio/index.html").write_text(build(), encoding="utf-8")
    (DEST / ".nojekyll").write_text("", encoding="utf-8")


if __name__ == "__main__":
    main()
