#!/usr/bin/env bash
# Generates the synthetic PDF fixtures (no real data). Requires `qpdf` (apt-get install qpdf).
# Output: apps/web/test/fixtures/synthetic/{invoice-without-password,invoice-with-password}.pdf
# The fixture's password is "senha-de-teste" (public on purpose: the PDF is synthetic).
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
destination="$root/apps/web/test/fixtures/synthetic"
mkdir -p "$destination"
command -v qpdf >/dev/null || { echo "qpdf not found (apt-get install qpdf)" >&2; exit 1; }
cd "$root"
pnpm exec tsx scripts/generate-pdf-synthetic.ts "$destination/invoice-without-password.pdf"
qpdf --encrypt senha-de-teste senha-de-teste 256 -- "$destination/invoice-without-password.pdf" "$destination/invoice-with-password.pdf"
echo "Fixtures in $destination"
