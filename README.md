# MV Veículos

Landing page da campanha **Comece 2027 de carro novo** (Cajazeiras-PB). Site estático, feito para celular.

## Pastas
- `site/` — a página pronta. É o conteúdo que vai para a hospedagem.
- `veiculos.csv` — ofertas, preços e quilometragem.
- `fotos/` — fotos originais, uma pasta por veículo.
- `ferramentas/` — gerador da página, estilos, scripts e teste automático.

Publicado em https://mvveiculoscz.vercel.app (a Vercel atualiza sozinha a cada envio à branch `main`; o `vercel.json` aponta para `site/`).

## Ver no computador
    python -m http.server 8765 --directory site

## Atualizar
Edite o `veiculos.csv` e rode `python -I ferramentas/gerar_site.py`.
Fotos novas: coloque em `fotos/<veiculo>/01.jpg`, `02.jpg`… e rode `python -I ferramentas/fotos.py` (precisa do ffmpeg).
Carro novo também precisa de uma linha em `CARROS`, no `gerar_site.py`.
Textos, telefones e endereço ficam no começo desse arquivo.

Fonte dos títulos: Anton (SIL Open Font License).
