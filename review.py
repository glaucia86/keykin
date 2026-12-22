"""Run the packaged Keykin privately with Python 3.9 or later."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


class ReviewHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = urlsplit(self.path).path
        if path in ("/", "/keykin"):
            self.send_response(302)
            self.send_header("Location", "/keykin/")
            self.end_headers()
            return None
        if not path.startswith("/keykin/"):
            return self.send_error(404)
        self.path = self.path[len("/keykin"):]
        return super().send_head()

    def list_directory(self, path):
        return self.send_error(404)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=4173)
    parser.add_argument("--bind", default="127.0.0.1")
    options = parser.parse_args()
    site = Path(__file__).resolve().parent / "site"
    if not (site / "sw.js").is_file():
        raise SystemExit("Run npm run build:pages to create site/ first.")
    handler = partial(ReviewHandler, directory=site)
    with ThreadingHTTPServer((options.bind, options.port), handler) as server:
        print(f"Keykin  http://{options.bind}:{options.port}/keykin/   Ctrl+C to stop", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
