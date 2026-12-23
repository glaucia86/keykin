"""Check the generated Pages site as served from the /keykin/ project path."""
import base64
import hashlib
import json
import re
import struct
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

SITE = Path(__file__).resolve().parents[1] / "site"
HOME = "https://glaucia86.github.io/keykin/"


def reader_hash():
    data = (SITE / "static/bridge.js").read_bytes()
    return "'sha256-" + base64.b64encode(hashlib.sha256(data).digest()).decode() + "'"


def check_reader_document(content):
    # Only the bundled bridge may execute. Compare the unescaped document,
    # including the full child policy, byte for byte with the expected input.
    original = (SITE / "static/isolate.html").read_text(encoding="utf-8")
    bridge = (SITE / "static/bridge.js").read_text(encoding="utf-8")
    assert "</script" not in bridge.lower()
    expected = original.replace("script-src 'self'", "script-src " + reader_hash())
    expected = expected.replace('<script src="bridge.js"></script>', '<script>' + bridge + '</script>')
    assert content == expected and "connect-src 'none'" in content
    assert content.count('<script>') == 1


def asset(base, reference):
    url = urljoin(base, reference)
    assert reference and url.startswith(HOME), f"{base}: asset outside project: {reference!r}"
    relative = unquote(urlsplit(url).path.removeprefix("/keykin/"))
    path = (SITE / relative).resolve()
    assert path.is_relative_to(SITE) and "\\" not in relative, f"Unsafe path: {url}"
    assert path.is_file() and path.stat().st_size, f"Missing or empty asset: {url}"
    return path


def png_size(path):
    with path.open("rb") as file:
        header = file.read(24)
    assert header[:16] == b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR", f"Invalid PNG: {path}"
    width, height = struct.unpack(">II", header[16:])
    return f"{width}x{height}"


def check_stylesheet(url, path):
    for raw in re.findall(r"url\(([^)]+)\)", path.read_text(encoding="utf-8")):
        reference = raw.strip().strip("\"'")
        if not reference.startswith(("data:", "#")):
            asset(url, reference)


class Page(HTMLParser):
    def __init__(self, route):
        super().__init__()
        self.url = HOME + route
        self.csp = ""
        self.meta = {}
        self.links = {}
        self.scripts = []
        self.frames = []
        path = asset(self.url, "index.html" if self.url.endswith("/") else self.url)
        self.feed(path.read_text(encoding="utf-8"))
        self.close()

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        assert not any(key.startswith("on") for key in attrs), f"{self.url}: inline handler on {tag}"
        assert tag != "style" and "style" not in attrs, f"{self.url}: inline CSS on {tag}"
        if tag == "dialog":
            assert attrs.get("aria-label") or attrs.get("aria-labelledby"), attrs.get("id")
        if tag == "iframe":
            assert attrs["sandbox"].split() == ["allow-scripts"], self.url
            assert attrs["referrerpolicy"] == "no-referrer", self.url
            check_reader_document(attrs["srcdoc"])
            self.frames.append(asset(self.url, attrs["src"]))
        if tag == "meta":
            key = attrs.get("name") or attrs.get("property")
            if attrs.get("http-equiv", "").lower() == "content-security-policy":
                self.csp = attrs["content"]
            if key:
                self.meta[key.lower()] = attrs.get("content", "")
        for attr in ("srcset", "imagesrcset"):
            if attr in attrs:
                for image in attrs[attr].split(","):
                    asset(self.url, image.split()[0])
        if tag == "link":
            rel, href = attrs["rel"], attrs["href"]
            self.links[rel] = href
            if rel == "canonical":
                return
            path = asset(self.url, href)
            if rel == "stylesheet":
                check_stylesheet(urljoin(self.url, href), path)
            if rel in {"icon", "apple-touch-icon"} and path.suffix == ".png" and "sizes" in attrs:
                assert png_size(path) == attrs["sizes"], path
        if tag == "script" and not attrs.get("src"):
            assert attrs.get("type") in {"text/plain", "application/json", "application/ld+json"}, (
                f"{self.url}: executable inline script"
            )
        if "src" in attrs:
            path = asset(self.url, attrs["src"])
            if tag == "script":
                self.scripts.append(path)


def check_policy(page, isolated=False):
    assert page.meta.get("referrer") == "no-referrer", page.url
    content = page.csp.lower()
    assert content and "unsafe-inline" not in content and "unsafe-eval" not in content, page.url
    policy = {}
    for directive in content.split(";"):
        if directive.strip():
            name, *sources = directive.split()
            assert name not in policy, f"{page.url}: duplicate {name}"
            policy[name] = set(sources)
    for name in ("default-src", "base-uri", "form-action"):
        assert policy[name] == {"'none'"}, f"{page.url}: {name}"
    allowed = {"'self'"} if isolated else {"'self'", reader_hash().lower()}
    assert policy["script-src"] == allowed, page.url
    if not isolated:
        assert reader_hash() in page.csp
    assert page.scripts, f"{page.url}: no external scripts"
    assert policy["worker-src"] == ({"blob:"} if isolated else {"blob:", "'self'"}), page.url
    if isolated:
        assert policy["connect-src"] == {"'none'"}, page.url
        assert page.scripts == [SITE / "static/bridge.js"], page.url
    else:
        assert page.frames == [SITE / "static/isolate.html"], page.url
        for name in ("style-src", "frame-src", "manifest-src", "font-src", "img-src"):
            assert policy[name] == {"'self'"}, f"{page.url}: {name}"
        assert policy["connect-src"] == {
            "'self'", "https://api.github.com", "https://avatars.githubusercontent.com"
        }, page.url


def check_manifest():
    manifest = json.loads((SITE / "manifest.json").read_text(encoding="utf-8"))
    # The manifest ID resolves against the start URL’s origin, unlike the
    # launch URL and scope, which resolve against the manifest URL.
    start = urljoin(HOME + "manifest.json", manifest["start_url"])
    assert start == HOME
    assert urljoin(HOME + "manifest.json", manifest["scope"]) == HOME
    assert urljoin(urljoin(start, "/"), manifest["id"]) == HOME
    assert manifest["display"] == "standalone"
    sizes = set()
    for icon in manifest["icons"]:
        path = asset(HOME + "manifest.json", icon["src"])
        assert icon["type"] == "image/png" and png_size(path) == icon["sizes"], path
        sizes.add(icon["sizes"])
    assert {"192x192", "512x512"} <= sizes, sizes


def main():
    assert (SITE / ".nojekyll").is_file()
    asset(HOME, "art/hero.webp")
    home, studio = Page(""), Page("studio/")
    for page in (home, studio):
        check_policy(page)
        assert asset(page.url, page.links["manifest"]) == SITE / "manifest.json"
        assert {"stylesheet", "icon", "apple-touch-icon"} <= page.links.keys(), page.url
        assert page.meta["mobile-web-app-capable"] == "yes"
        assert page.meta["apple-mobile-web-app-title"] == "Keykin"
        assert page.meta["theme-color"] == "#fbfaf5"
        robots = re.split(r"[,\s]+", page.meta.get("robots", "").lower())
        assert ("noindex" in robots) == (page is studio), page.url
    assert home.links["canonical"] == home.meta["og:url"] == HOME
    image = home.meta["og:image"]
    assert image == home.meta["twitter:image"] and image.startswith(HOME)
    card = asset(HOME, image)
    assert card.suffix in {".png", ".jpg", ".jpeg"}, card
    assert (home.meta["og:image:width"], home.meta["og:image:height"]) == ("1200", "630")
    ar = Page("ar/")
    assert ar.meta["referrer"] == "no-referrer" and "noindex" in ar.meta["robots"]
    assert ar.scripts == [SITE / "static/engine.js", SITE / "static/ar.js"] and not ar.frames
    assert ar.csp == (
        "default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; "
        "img-src 'self'; font-src 'self'; media-src 'self' blob:; connect-src 'none'; "
        "base-uri 'none'; form-action 'none'"
    )
    shell = (SITE / "sw.js").read_text()
    for name in ("arDetector.js", "arHandWorker.js", "gestures/gesture_recognizer.task",
                 "gestures/vision_wasm_internal.js", "gestures/vision_wasm_internal.wasm"):
        asset(ar.url, "../static/" + name)
        assert name not in shell
    assert "keykin-test-origin" not in shell
    assert "keykin-test-origin" not in (SITE / "ar/index.html").read_text()
    check_manifest()
    check_policy(Page("static/isolate.html"), isolated=True)
    print("Pages routes, assets, security policies and manifest passed.")


if __name__ == "__main__":
    main()
