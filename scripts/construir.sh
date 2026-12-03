#!/bin/sh
# Constrói o site (o desenho «Linho») em _site/, com os reencaminhamentos das propostas antigas (/propostas/b|c/).
#   sh scripts/construir.sh                               pré-visualização local (http://127.0.0.1:8991)
#   sh scripts/construir.sh "" https://mimartebaby.pt     o domínio (o GitHub Pages; o publicar.yml)
set -e
node src/build.mjs --base="${1:-}" --site="${2:-http://127.0.0.1:8991}" --saida=_site
