"""Serve the static export alongside existing public assets, on loopback only."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
from urllib.request import Request, urlopen
from daily import current
from urllib.parse import unquote, urlsplit
from posixpath import normpath

ROOT = Path(__file__).resolve().parent

class Preview(SimpleHTTPRequestHandler):
    def ranking(self, start):
        from ranking_live import job
        body = json.dumps(job(start), allow_nan=False).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def joint(self, start):
        from joint_live import job
        body = json.dumps(job(start),allow_nan=False).encode()
        self.send_response(200)
        self.send_header("Content-Type","application/json")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if urlsplit(self.path).path.rstrip("/") == "/api/joint/ranking" and self.headers.get("X-Joint-Refresh") == "1":
            return self.ranking(True)
        if urlsplit(self.path).path.rstrip("/") != "/api/joint/refresh":
            return self.send_error(404)
        if self.headers.get("X-Joint-Refresh") != "1":
            return self.send_error(403)
        self.joint(True)

    def do_GET(self):
        if urlsplit(self.path).path.rstrip("/") == "/api/joint/ranking":
            return self.ranking(False)
        if urlsplit(self.path).path.rstrip("/") == "/api/joint/refresh":
            return self.joint(False)
        route = urlsplit(self.path).path
        if route not in ("/api/coinbase/ticker", "/api/coinbase/stats"):
            return super().do_GET()
        endpoint = route.rsplit("/", 1)[1]
        url = "https://api.exchange.coinbase.com/products/BTC-USD/" + endpoint
        try:
            request = Request(url, headers={"User-Agent": "BTC-Intelligence/2.0"})
            with urlopen(request, timeout=7) as response:
                body = json.dumps(json.load(response)).encode()
        except (OSError, ValueError):
            return self.send_error(502, "Coinbase unavailable")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def translate_path(self, path):
        route = normpath('/' + unquote(urlsplit(path).path).lstrip('/'))
        if route in ('/data/latest.json', '/data/manifest.json') or route.startswith('/data/series/'):
            return str(current() / route[6:])
        if route == '/v2' or route.startswith('/v2/'):
            return str(ROOT / 'out' / route[3:].lstrip('/'))
        return str(ROOT.parent / 'public' / route.lstrip('/'))

if __name__ == '__main__':
    print('http://127.0.0.1:8216/v2/', flush=True)
    ThreadingHTTPServer(('127.0.0.1', 8216), Preview).serve_forever()
