#!/bin/sh
# Double-click (Mac) or run ./start-mac-linux.command (Linux) to open the Freetown map at http://localhost:8000
cd "$(dirname "$0")"
( sleep 1; open http://localhost:8000 2>/dev/null || xdg-open http://localhost:8000 ) &
python3 -m http.server 8000
