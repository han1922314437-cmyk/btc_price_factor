"""Serve the static export alongside existing public assets, on loopback only."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit
from posixpath import normpath

ROOT = Path(__file__).resolve().parent

class Preview(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        route = normpath('/' + unquote(urlsplit(path).path).lstrip('/'))
        if route == '/v2' or route.startswith('/v2/'):
            return str(ROOT / 'out' / route[3:].lstrip('/'))
        return str(ROOT.parent / 'public' / route.lstrip('/'))

if __name__ == '__main__':
    print('http://127.0.0.1:8216/v2/', flush=True)
    ThreadingHTTPServer(('127.0.0.1', 8216), Preview).serve_forever()
