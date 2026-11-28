"""Serve the bundled frontend and FastAPI over the same loopback address."""
import argparse
import contextlib
import socket
import threading
import time
import urllib.request
import webbrowser

import uvicorn

from app.main import app


def open_when_ready(url: str) -> None:
    for _ in range(80):
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=0.4) as response:
                if response.status == 200:
                    webbrowser.open(url)
                    return
        except OSError:
            time.sleep(0.15)


def main() -> None:
    parser = argparse.ArgumentParser(description="Démarrer SIXT ORBIT sur cet ordinateur.")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    with contextlib.closing(socket.socket()) as listener:
        try:
            listener.bind(("127.0.0.1", args.port))
        except OSError:
            # Keep the project usable if the preferred port is already occupied.
            listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        url = f"http://127.0.0.1:{port}"
        print(f"SIXT ORBIT   {url}\nPour arrêter le site, appuyez sur Ctrl+C.", flush=True)
        if not args.no_browser:
            threading.Thread(target=open_when_ready, args=(url,), daemon=True).start()
        server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning"))
        server.run(sockets=[listener])


if __name__ == "__main__":
    main()
