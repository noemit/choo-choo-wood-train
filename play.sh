#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/web"
PORT="${1:-8080}"
echo "🚂 Starting Choo-Choo Wood Train Set at http://localhost:${PORT}"
exec python3 -m http.server "${PORT}"
