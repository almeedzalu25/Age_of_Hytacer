#!/usr/bin/env sh
# Menjalankan server lokal sederhana untuk THE CANON OF HYTACER
cd "$(dirname "$0")"
PORT=${1:-8080}
echo "Buka http://localhost:$PORT di browser (Ctrl+C untuk berhenti)"
if command -v python3 >/dev/null 2>&1; then python3 -m http.server "$PORT"
elif command -v python >/dev/null 2>&1; then python -m http.server "$PORT"
else npx --yes http-server -p "$PORT" -c-1; fi
