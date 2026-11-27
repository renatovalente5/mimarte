#!/bin/sh
# Constrói as três propostas de desenho num só site: A na raiz, B e C em /propostas/b/ e /propostas/c/
# (as fotografias ficam só na A; a B e a C usam-nas de lá).
#   sh scripts/construir.sh                                   pré-visualização local (http://127.0.0.1:8991)
#   sh scripts/construir.sh /mimarte https://renatovalente5.github.io --sem-imagens   (o GitHub Pages)
set -e
B="${1:-}"
S="${2:-http://127.0.0.1:8991}"
P="{\"a\":\"$B\",\"b\":\"$B/propostas/b\",\"c\":\"$B/propostas/c\"}"
node src/build.mjs --variante=a --base="$B" --site="$S" --propostas="$P" --saida=_site
node src/build.mjs --variante=b --base="$B/propostas/b" --base-img="$B" --site="$S" --propostas="$P" --saida=_site/propostas/b
node src/build.mjs --variante=c --base="$B/propostas/c" --base-img="$B" --site="$S" --propostas="$P" --saida=_site/propostas/c
