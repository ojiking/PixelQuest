"""Launch the local PC graphics preview using Python 3."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import webbrowser

if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parent / "static" / "game")
    with ThreadingHTTPServer(("127.0.0.1", 8765), SimpleHTTPRequestHandler) as server:
        url = "http://127.0.0.1:8765/?graphics=pc"
        print(url, flush=True)
        webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
