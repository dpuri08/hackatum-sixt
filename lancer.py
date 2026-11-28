"""Prepare the project's Python environment and start the local site."""
from __future__ import annotations

import hashlib
import os
import subprocess
import sys
import venv
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND = ROOT / "backend"
MIN_PYTHON = (3, 12)


def main() -> int:
    if sys.version_info[:2] < MIN_PYTHON:
        print("SIXT ORBIT nécessite Python 3.12 ou plus récent.", file=sys.stderr)
        return 1
    if not (ROOT / "frontend" / "dist" / "index.html").is_file():
        print("Le site compilé est absent. Dans frontend, lancez npm ci puis npm run build.", file=sys.stderr)
        return 1
    env = ROOT / ".venv"
    python = env / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not python.is_file():
        print("Préparation du premier démarrage…", flush=True)
        venv.EnvBuilder(with_pip=True).create(env)
    requirements = BACKEND / "requirements.txt"
    fingerprint = hashlib.sha256(requirements.read_bytes()).hexdigest()
    marker = env / "orbit-dependencies.txt"
    if not marker.exists() or marker.read_text() != fingerprint:
        print("Installation des composants Python…", flush=True)
        subprocess.run([str(python), "-m", "pip", "install", "--disable-pip-version-check",
                        "-r", str(requirements)], check=True)
        marker.write_text(fingerprint)
    command = [str(python), "serve.py", *sys.argv[1:]]
    return subprocess.call(command, cwd=BACKEND)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        pass
    except (OSError, subprocess.CalledProcessError) as error:
        print(f"Le démarrage a échoué. {error}", file=sys.stderr)
        raise SystemExit(1) from error
