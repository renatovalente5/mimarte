# mim'arte — loja online

Site da **mim'arte** (@mimarte.geral): enxoval de bebé e batismos feitos à mão pela Tânia e pela Diana, com o
tecido, as cores e o nome à escolha.

- No ar: https://mimartebaby.pt/ (desde 14 dez 2026 num Worker da Cloudflare só de ficheiros, `mimarte-site`, na rota
  `mimartebaby.pt/*`; antes o GitHub Pages, que uma loja não pode usar). Noindex até haver os dados legais.
  O desenho partiu do «Linho» (a proposta B, escolhida a 3 dez 2026) e tem, desde 28 dez 2026, o aspeto que a Diana
  pediu: tons quentes (creme e rosa-velho), títulos em Castoro itálico, cantos sempre redondos e a capa com os três
  saquinhos. As cores e as medidas estão no `:root` do `assets/css/site.css`. Os endereços das propostas que ela recebeu
  (`/propostas/b/…`, `/propostas/c/…`) levam à mesma página na raiz (`src/reencaminhar.mjs`).
- Conteúdo, que o painel também edita: `content/` (a loja, o catálogo com as categorias, os tecidos, as cores dos
  laços e as rendas, um JSON por peça, a página inicial e as páginas «Sobre nós» e «Como encomendar») e `media/`
  (as fotografias, as amostras dos tecidos e, quando houver, a letra do bordado em `media/letras/`). O modelo está
  no início de `src/lib/regras.mjs`.
- Regras dos preços, das escolhas e do conteúdo: `src/lib/regras.mjs` (o carrinho no browser e o painel usam a mesma
  cópia).

```sh
python3 scripts/imagens.py     # versões web das fotografias e das amostras (AVIF/WebP/JPEG, com cache)
node scripts/testar.mjs        # testes do conteúdo, dos preços e das regras
node scripts/testar-escolhas.mjs   # no browser: as opções de cada peça e o conjunto de batismo (NAVEGADOR=webkit: iPhone)
node scripts/testar-pagar.mjs      # no browser: do carrinho ao pagamento, com um Worker de ensaio
node scripts/testar-voltar.mjs     # no browser: quem volta da página do pagamento sem pagar
sh scripts/construir.sh        # gera _site/ (local: http://127.0.0.1:8991)
```
