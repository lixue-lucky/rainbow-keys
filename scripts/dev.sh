#!/usr/bin/env bash
set -euo pipefail

PORT="${1:-8080}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "🌈 Rainbow Keys dev server starting at http://localhost:${PORT}"
echo "   Press Ctrl+C to stop."
cd "${ROOT_DIR}"
exec python3 -m http.server "${PORT}"
