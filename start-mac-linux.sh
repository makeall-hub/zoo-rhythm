#!/usr/bin/env bash
# ZOO RHYTHM 실행 (macOS / Linux): ./start-mac-linux.sh
cd "$(dirname "$0")"
URL="http://localhost:8080"
open_url() { (command -v open >/dev/null && open "$URL") || (command -v xdg-open >/dev/null && xdg-open "$URL") || true; }
if command -v node >/dev/null; then
  (sleep 1; open_url) & node server.cjs
elif command -v python3 >/dev/null; then
  (sleep 1; open_url) & python3 -m http.server 8080 --bind 127.0.0.1
else
  echo "Node.js 또는 Python3 가 필요합니다."
fi
