#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${1:-$ROOT/dist/WMT_2.0.2_AMO_Prep.xpi}"

mkdir -p "$(dirname "$OUT")"
rm -f "$OUT"

cd "$ROOT"
zip -q -X -D -r "$OUT" manifest.json background content

echo "Built: $OUT"
sha256sum "$OUT"
