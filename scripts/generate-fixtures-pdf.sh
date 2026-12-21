#!/usr/bin/env bash
# Generates the synthetic PDF fixtures (no real data). Requires `qpdf` (apt-get install qpdf).
# Output: apps/web/test/fixtures/synthetic/{statement-without-password,statement-with-password}.pdf
# The fixture password is "senha-de-teste" (public on purpose: the PDF is synthetic).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
target="$root/apps/web/test/fixtures/synthetic"
mkdir -p "$target"
command -v qpdf >/dev/null || { echo "qpdf not found (apt-get install qpdf)" >&2; exit 1; }
cd "$root"
pnpm exec tsx scripts/generate-synthetic-pdf.ts "$target/statement-without-password.pdf"
qpdf --encrypt senha-de-teste senha-de-teste 256 -- "$target/statement-without-password.pdf" "$target/statement-with-password.pdf"
echo "Fixtures in $target"
