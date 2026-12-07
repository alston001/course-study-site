#!/bin/sh
# Start the study site (macOS / Linux). Double-click on macOS, or run: sh start-site.command
cd "$(dirname "$0")" || exit 1
PY=$(command -v python3 || command -v python) || { echo "Python 3 is needed: https://www.python.org/downloads/"; exit 1; }
exec "$PY" tools/chat_server.py
