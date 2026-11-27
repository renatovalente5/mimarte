# mim'arte — loja online

Site da **mim'arte** (@mimarte.geral): enxoval de bebé e batismos feitos à mão pela Tânia e pela Diana, com o
tecido, as cores e o nome à escolha.

- Pré-visualização: https://renatovalente5.github.io/mimarte/ (noindex; o pagamento ainda não está ligado).
  Três sites para a cliente escolher, cada um com o seu cabeçalho, rodapé, início, loja e ficha: A «Rosa» na raiz,
  B «Linho» em `/propostas/b/`, C «Algodão» em `/propostas/c/` (o conteúdo e o carrinho são os mesmos).
- Conteúdo: `content/` (a loja, o catálogo com as categorias, os tecidos, as cores dos laços e as rendas, e um
  JSON por peça) e `media/` (as fotografias e as amostras, do Instagram da marca).
- Regras dos preços e das escolhas: `src/lib/regras.mjs` (o carrinho no browser usa a mesma cópia).

```sh
python3 scripts/imagens.py     # versões web das fotografias e das amostras (AVIF/WebP/JPEG, com cache)
node scripts/testar.mjs        # testes do conteúdo e dos preços
sh scripts/construir.sh        # gera _site/ com as três propostas (local: http://127.0.0.1:8991)
```
