#!/usr/bin/env bash
set -euo pipefail

# Cross-platform launcher for Linux and macOS (serves LAN for iOS/Android too)
cd "$(dirname "$0")"

if [ ! -d ".venv" ] || ! .venv/bin/python -c "import flask" >/dev/null 2>&1; then
  rm -rf .venv
  python3 -m venv .venv
  .venv/bin/python -m pip install --upgrade pip
  .venv/bin/pip install -r requirements.txt
fi

export HOST="${HOST:-0.0.0.0}"
export PORT="${PORT:-5000}"

if [ "${1:-}" = "--prod" ]; then
  exec .venv/bin/gunicorn --bind "${HOST}:${PORT}" --workers 2 --threads 4 app:app
else
  exec .venv/bin/python app.py
fi
