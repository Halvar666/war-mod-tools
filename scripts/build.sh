#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${1:-$ROOT/dist/WMT_2.0.2_AMO_Prep.xpi}"

if [[ "$OUT" != /* ]]; then
  OUT="$ROOT/$OUT"
fi

mkdir -p "$(dirname "$OUT")"
rm -f "$OUT"

STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

cp "$ROOT/manifest.json" "$STAGE/"
cp -R "$ROOT/background" "$ROOT/content" "$STAGE/"

# Normalize timestamps so identical source produces an identical XPI.
find "$STAGE" -exec touch -t 198001010000 {} +

(
  cd "$STAGE"
  zip -q -X -D -r "$OUT" manifest.json background content
)

echo "Built: $OUT"
sha256sum "$OUT"
