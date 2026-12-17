#!/usr/bin/env bash
# Gera as fixtures sintéticas de PDF (sem dado real). Exige `qpdf` (apt-get install qpdf).
# Saída: apps/web/test/fixtures/sinteticos/{fatura-sem-senha,fatura-com-senha}.pdf
# A senha da fixture é "senha-de-teste" (pública de propósito: o PDF é sintético).
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
destino="$raiz/apps/web/test/fixtures/sinteticos"
mkdir -p "$destino"
command -v qpdf >/dev/null || { echo "qpdf não encontrado (apt-get install qpdf)" >&2; exit 1; }
cd "$raiz"
pnpm exec tsx scripts/gerar-pdf-sintetico.ts "$destino/fatura-sem-senha.pdf"
qpdf --encrypt senha-de-teste senha-de-teste 256 -- "$destino/fatura-sem-senha.pdf" "$destino/fatura-com-senha.pdf"
echo "Fixtures em $destino"
