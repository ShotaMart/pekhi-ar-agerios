"""Zero-dependency static HTTP server for running the built game (`dist/`)."""

import functools
import http.server
import pathlib
import socketserver
import sys

PORT = 4173
DIST_DIR = pathlib.Path(__file__).resolve().parent / "dist"


def main() -> None:
    if not DIST_DIR.exists():
        print("Error: dist/ directory not found. Run `npm run build` first.", file=sys.stderr)
        sys.exit(1)

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(DIST_DIR))
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), handler) as httpd:
        print(f"Serving quadruped game at http://127.0.0.1:{PORT}/")
        print("Press Ctrl+C to stop.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
