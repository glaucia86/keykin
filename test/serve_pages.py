"""Serve only the packaged site, under the GitHub Pages project path."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        if not self.path.startswith("/keykin/"):
            self.send_error(404)
            return None
        self.path = self.path.removeprefix("/keykin")
        return super().send_head()

    def log_message(self, *args):
        # Test cases include legacy URLs. Keep codes out of server logs.
        pass


if __name__ == "__main__":
    site = Path(__file__).resolve().parents[1] / "site"
    with ThreadingHTTPServer(("127.0.0.1", 4173), partial(Handler, directory=site)) as server:
        server.serve_forever()
