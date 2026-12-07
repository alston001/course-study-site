#!/bin/sh
# Sign the chat panel in to your Claude account once (macOS / Linux).
cd "$(dirname "$0")" || exit 1
PY=$(command -v python3 || command -v python) || { echo "Python 3 is needed."; exit 1; }
"$PY" tools/chat_server.py --login
"$PY" tools/chat_server.py --status
