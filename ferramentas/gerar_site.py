"""Gera site/index.html a partir de veiculos.csv e das fotos convertidas.

Mudou preço, carro ou texto? Edite o veiculos.csv e rode:
    python -I ferramentas/gerar_site.py
"""
import csv
import json
import re
from html import escape
from pathlib import Path
from urllib.parse import quote

RAIZ = Path(__file__).resolve().parents[1]
SITE = RAIZ / "site"
AQUI = Path(__file__).resolve().parent

ZAP = "5583996810201"
ZAP_TXT = "(83) 9 9681-0201"
FONE = "+5583999530290"
FONE_TXT = "(83) 9 9953-0290"
ENDERECO = "Avenida Júlio Marques, 525 — Cajazeiras-PB"
MAPA = "https://www.google.com/maps/search/?api=1&query=" + quote("MV Veículos, Avenida Júlio Marques, 525, Cajazeiras - PB")
INSTA = "https://www.instagram.com/mvveiculoscz"
ENDERECO_SITE = "https://mvveiculoscz.vercel.app/"

# pasta -> (nome exibido, categoria, destaques)
CARROS = {
    "compass-s-2020": ("Jeep Compass S Diesel", "suv", ["4x4", "Teto solar", "Rodas aro 20", "Único dono"]),
    "toro-volcano-2018": ("Fiat Toro Volcano Diesel 4x4", "picape", ["Diesel", "4x4"]),
    "hilux-srv-2012": ("Toyota Hilux SRV Diesel", "picape", ["Diesel"]),
    "strada-volcano-2023": ("Fiat Strada Volcano Automática", "picape", ["Automática", "Motor 1.3"]),
    "virtus-tsi-2024": ("VW Virtus 1.0 TSI Turbo", "seda", ["Turbo", "Manual"]),
    "argo-drive-2025": ("Fiat Argo Drive", "hatch", []),
    "montana-lt-turbo-2026": ("Chevrolet Montana LT Turbo", "picape", ["Garantia de fábrica", "Turbo", "Completo"]),
    "onix-lt-2016": ("Chevrolet Onix LT 1.0", "hatch", ["Único dono", "Motor 1.0"]),
    "gol-g5-2012": ("VW Gol G5 Trend 1.0", "hatch",
                    ["Completo", "Chave canivete", "Farol de milha", "Jogo de rodas"]),
    "voyage-2022": ("VW Voyage Comfortline", "seda", ["Automático"]),
    "renegade-2018": ("Jeep Renegade Flex", "suv", ["Flex"]),
    "doblo-2015": ("Fiat Doblò 1.4", "familia", ["7 lugares"]),
    "fiat-500-sport-2012": ("Fiat 500 Sport", "hatch", ["Automático"]),
    "voyage-2016": ("VW Voyage 1.6 Comfortline", "seda", ["Motor 1.6"]),
    "versa-2017": ("Nissan Versa 1.6", "seda", ["Único dono", "Recibo do verde", "Manual e chave reserva"]),
    "grand-siena-2014": ("Fiat Grand Siena 1.4", "seda", ["Completo", "Único dono", "Manual e chave reserva"]),
    "palio-attractive-2015": ("Fiat Palio Attractive 1.4", "hatch", ["Motor 1.4"]),
    "palio-weekend-2016": ("Fiat Palio Weekend", "familia", []),
    "gol-itrend-2014": ("VW Gol iTrend", "hatch", []),
    "palio-attractive-2013": ("Fiat Palio Attractive 1.0", "hatch", ["Motor 1.0"]),
    "gol-g4-2011": ("VW Gol G4 Trend 1.0", "hatch",
                    ["Completo", "Único dono", "4 pneus zeros", "Farol de milha", "Manual e chave reserva"]),
    "clio-2014": ("Renault Clio", "hatch", []),
    "peugeot-207-2013": ("Peugeot 207 1.4", "hatch", ["Motor 1.4"]),
    "prisma-2008": ("Chevrolet Prisma 1.4", "seda", ["Motor 1.4"]),
    "ford-ka-2011": ("Ford Ka", "hatch", []),
    "biz-125-2015": ("Honda Biz 125", "moto", ["125 cc"]),
}
CATEGORIAS = [("todos", "Todos"), ("hatch", "Hatch"), ("seda", "Sedã"), ("suv", "SUV"),
              ("picape", "Picape"), ("familia", "Família"), ("moto", "Moto")]
NOME_CAT = dict(CATEGORIAS)
VITRINE = ["montana-lt-turbo-2026", "strada-volcano-2023", "toro-volcano-2018", "hilux-srv-2012", "virtus-tsi-2024"]
VISIVEIS = 8

ICONE_ZAP = ('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 '
             '18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1'
             'l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 '
             '3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z"/></svg>')
ICONE_FONE = ('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 '
              '3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2Z"/></svg>')

VANTAGENS = [
    ("Transferência grátis", '<path d="M7 3h7l4 4v14H7z M14 3v4h4 M10 14l2 2 4-4"/>'),
    ("Tanque cheio", '<path d="M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16 M4 21h11 M7 7h5v4H7z M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/>'),
    ("Financiamos em até 60x", '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18 M7 15h4"/>'),
    ("Veículos revisados", '<path d="M15 6a5 5 0 0 0-6.6 6.2L3 17.6 6.4 21l5.4-5.4A5 5 0 0 0 18 9l-3 3-3-3z"/>'),
    ("Veículos com garantia", '<path d="M12 3 5 6v5c0 5 3 8.5 7 10 4-1.5 7-5 7-10V6z M9 12l2 2 4-4"/>'),
    ("Facilitamos a sua entrada", '<path d="M4 12h16 M4 12v7h16v-7 M12 3v6 M9 6l3 3 3-3"/>'),
]


def reais(v):
    return "R$ " + f"{v:,.0f}".replace(",", ".")


def zap(texto):
    return f"https://wa.me/{ZAP}?text={quote(texto)}"


def img(pasta, nome, tam):
    return f"img/carros/{pasta}/{nome}-{tam}.webp"


def ler():
    carros = []
    with open(RAIZ / "veiculos.csv", encoding="utf-8-sig", newline="") as f:
        for linha in csv.DictReader(f, delimiter=";"):
            pasta = linha["pasta_fotos"]
            nome, categoria, tags = CARROS[pasta]
            fotos = sorted(p.stem for p in (RAIZ / "fotos" / pasta).glob("[0-9]*.jpg"))
            carros.append({
                "id": pasta, "nome": nome, "ano": int(linha["ano"]), "cat": categoria,
                "de": int(linha["preco_de"]), "por": int(linha["preco_por"]),
                "km": int(linha["km"]) if linha["km"] else None,
                "tags": tags, "fotos": fotos,
            })
    return carros


def cartao(c, i):
    titulo = f"{c['nome']} {c['ano']}"
    msg = f"Olá, MV Veículos! Vi no site o {titulo} por {reais(c['por'])}. Ainda está disponível?"
    km = f"{c['km']:,} km".replace(",", ".") if c["km"] else None
    tags = [km] if km else []
    tags += c["tags"][:2]
    n = len(c["fotos"])
    capa = c["fotos"][0]
    busca = f"{titulo} {NOME_CAT[c['cat']]} {' '.join(c['tags'])}".lower()
    if "automát" in busca:
        busca += " automatico automatica"
    lista = "".join(f"<li>{escape(t)}</li>" for t in tags)
    return f'''<li class="carro revela" data-id="{c['id']}" data-cat="{c['cat']}" data-por="{c['por']}" data-ano="{c['ano']}" data-off="{c['de'] - c['por']}" data-ordem="{i}" data-busca="{escape(busca)}">
<button type="button" class="foto" data-abrir="{c['id']}" aria-label="Ver {n} fotos do {escape(titulo)}">
<img src="{img(c['id'], capa, 'm')}" srcset="{img(c['id'], capa, 'p')} 420w, {img(c['id'], capa, 'm')} 720w" sizes="(min-width:760px) 360px, calc(100vw - 34px)" width="720" height="720" loading="lazy" decoding="async" alt="{escape(titulo)}">
<span class="selo">-{reais(c['de'] - c['por'])}</span><span class="qtd">{n} fotos ›</span></button>
<div class="info"><h3>{escape(titulo)}</h3>
<ul class="tags">{lista}</ul>
<p class="preco"><s><span class="sr">De </span>{reais(c['de'])}</s><strong data-de="{c['de']}" data-por="{c['por']}"><span class="sr">Por </span><span class="valor">{reais(c['por'])}</span></strong></p>
<div class="botoes"><button type="button" class="btn btn-linha" data-abrir="{c['id']}">Detalhes</button>
<a class="btn btn-zap" href="{escape(zap(msg))}" target="_blank" rel="noopener">{ICONE_ZAP}Tenho interesse</a></div></div></li>'''


def slide(c, i):
    capa = c["fotos"][0]
    pre = "" if i == 0 else "data-"
    attrs = 'fetchpriority="high"' if i == 0 else ""
    return f'''<a class="slide{' ativo' if i == 0 else ''}" href="#carro={c['id']}" data-abrir="{c['id']}">
<img {pre}src="{img(c['id'], capa, 'm')}" {pre}srcset="{img(c['id'], capa, 'p')} 420w, {img(c['id'], capa, 'm')} 720w" sizes="(min-width:760px) 520px, calc(100vw - 38px)" width="720" height="738" {attrs} alt="">
<span class="legenda"><b>{escape(c['nome'])} {c['ano']}</b><span><s>{reais(c['de'])}</s><strong>{reais(c['por'])}</strong></span></span></a>'''


def fita(palavras, classe=""):
    bloco = "".join(f"<span>{p}</span>" for p in palavras)
    return f'<div class="fita {classe}"><div>{bloco * 4}</div></div>'


def main():
    carros = ler()
    por_id = {c["id"]: c for c in carros}
    # carro vendido (fora do CSV) sai da vitrine sem quebrar o gerador
    vitrine = [i for i in VITRINE if i in por_id] or [c["id"] for c in carros[:5]]
    total = len(carros)
    maior_off = max(c["de"] - c["por"] for c in carros)
    menor = min(c["por"] for c in carros)
    css = (AQUI / "estilo.css").read_text(encoding="utf-8")
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    css = re.sub(r"\n\s*", "", css)
    js = (AQUI / "app.js").read_text(encoding="utf-8")

    ld = {
        "@context": "https://schema.org", "@type": "AutoDealer", "name": "MV Veículos",
        "telephone": FONE, "address": {"@type": "PostalAddress", "streetAddress": "Avenida Júlio Marques, 525",
                                       "addressLocality": "Cajazeiras", "addressRegion": "PB", "addressCountry": "BR"},
        "sameAs": [INSTA],
    }
    dados = json.dumps(carros, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    geral = escape(zap("Olá, MV Veículos! Vi o site e quero saber das ofertas."))
    troca = escape(zap("Olá, MV Veículos! Quero dar meu veículo na troca. Modelo, ano e km: "))

    primeiro = por_id[vitrine[0]]
    capa_p, capa_m = (img(primeiro["id"], primeiro["fotos"][0], t) for t in "pm")
    slides = "".join(slide(por_id[i], n) for n, i in enumerate(vitrine))
    pontos = "".join(f'<button type="button" aria-label="Destaque {n + 1}" aria-current="{str(n == 0).lower()}"></button>'
                     for n in range(len(vitrine)))
    chips = "".join(f'<button type="button" data-cat="{k}" aria-pressed="{str(k == "todos").lower()}">{v}</button>'
                    for k, v in CATEGORIAS)
    cartoes = "".join(cartao(c, i) for i, c in enumerate(carros))
    vantagens = "".join(f'<li class="revela-bloco"><svg viewBox="0 0 24 24" aria-hidden="true">{p}</svg>{t}</li>'
                        for t, p in VANTAGENS)
    opcoes = "".join(f'<option value="{c["id"]}">{escape(c["nome"])} {c["ano"]} — {reais(c["por"])}</option>'
                     for c in carros)
    parcelas = "".join(f'<label><input type="radio" name="parcelas" value="{n}"{" checked" if n == 48 else ""}><span>{n}x</span></label>'
                       for n in (12, 24, 36, 48, 60))

    html = f'''<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>MV Veículos | Comece 2027 de carro novo em Cajazeiras-PB</title>
<meta name="description" content="{total} ofertas com transferência grátis e tanque cheio, a partir de {reais(menor)}. Financiamos em até 60x. MV Veículos, Cajazeiras-PB.">
<meta name="theme-color" content="#03061a">
<meta property="og:type" content="website">
<meta property="og:title" content="Comece 2027 de carro novo | MV Veículos">
<meta property="og:description" content="Transferência grátis + tanque cheio. Financiamos em até 60x.">
<meta property="og:url" content="{ENDERECO_SITE}">
<meta property="og:image" content="{ENDERECO_SITE}img/capa.jpg">
<link rel="canonical" href="{ENDERECO_SITE}">
<link rel="icon" href="img/favicon.png">
<link rel="apple-touch-icon" href="img/icone.png">
<link rel="preload" href="fontes/anton.woff" as="font" type="font/woff" crossorigin>
<link rel="preload" as="image" fetchpriority="high" imagesrcset="{capa_p} 420w, {capa_m} 720w" imagesizes="(min-width:760px) 520px, calc(100vw - 38px)">
<style>{css}</style>
<script>document.documentElement.classList.add("js")</script>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
<div class="progresso" aria-hidden="true"></div>
<header><div class="wrap">
<img src="img/logo.webp" width="44" height="44" alt="">
<div><b>MV VEÍCULOS</b><small>Vendo • Compro • Troco • Financio</small></div>
<a class="btn btn-azul" href="#ofertas">Ofertas</a>
</div></header>

<main>
<div class="hero animado">
<div class="piso" aria-hidden="true"></div><div class="riscos" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
<div class="wrap">
<div class="textos">
<h1><span class="l1">Comece</span> <span class="l2">2027</span> <span class="l3">de carro novo</span></h1>
<p class="chamada">Seu próximo carro com <strong>transferência grátis</strong> e <strong>tanque cheio</strong>. Financiamos em até 60x.</p>
<div class="acoes">
<a class="btn btn-azul brilha" href="#ofertas">Ver as {total} ofertas</a>
<a class="btn btn-linha" href="#simular">Simular financiamento</a>
</div>
</div>
<div>
<div class="vitrine"><div class="palco" aria-roledescription="carrossel" aria-label="Destaques">{slides}</div></div>
<div class="pontos">{pontos}</div>
</div>
</div>
</div>

<div class="fitas animado" aria-hidden="true">{fita(["Comece 2027 de carro novo", "Transferência grátis", "Tanque cheio"])}{fita(["Financiamos em até 60x", "Compro", "Troco", "Vendo"], "b")}</div>

<ul class="wrap numeros">
<li class="revela-bloco"><b data-contar="{total}">{total}</b><span>ofertas no site</span></li>
<li class="revela-bloco"><b data-contar="60" data-sufixo="x">60x</b><span>para financiar</span></li>
<li class="revela-bloco"><b data-contar="{maior_off // 1000}" data-sufixo=" mil">{maior_off // 1000} mil</b><span>de desconto (até, em R$)</span></li>
</ul>

<section id="ofertas">
<div class="wrap">
<h2>Ofertas <em>imperdíveis</em></h2>
<p class="sub">Toque na foto para ver o carro por dentro e por fora.</p>
<div class="chips" role="group" aria-label="Tipo de veículo">{chips}</div>
<div class="refino">
<input class="campo" type="search" id="busca" placeholder="Buscar: Gol, Hilux, diesel…" aria-label="Buscar veículo" enterkeyhint="search">
<select class="campo" id="faixa" aria-label="Faixa de preço"><option value="">Qualquer preço</option><option value="0-30000">Até R$ 30 mil</option><option value="30000-50000">R$ 30 a 50 mil</option><option value="50000-80000">R$ 50 a 80 mil</option><option value="80000-999999">Acima de R$ 80 mil</option></select>
<select class="campo" id="ordem" aria-label="Ordenar"><option value="ordem">Destaques</option><option value="menor">Menor preço</option><option value="maior">Maior preço</option><option value="novo">Mais novos</option><option value="off">Maior desconto</option></select>
</div>
<p class="contagem" role="status">{total} veículos</p>
<ul class="grade" data-visiveis="{VISIVEIS}">{cartoes}</ul>
<p class="vazio" hidden>Nada com esse filtro. <a href="{geral}" target="_blank" rel="noopener"><u>Pergunte no WhatsApp</u></a>.</p>
<button type="button" class="btn btn-azul mais" hidden>Ver todas as ofertas</button>
<p class="aviso">Preços e disponibilidade sujeitos a alteração. Confirme preço, quilometragem e condições com a loja.</p>
</div>
</section>

<section aria-labelledby="t-vantagens">
<div class="wrap">
<h2 id="t-vantagens">Por que <em>comprar aqui</em></h2>
<ul class="vantagens">{vantagens}</ul>
</div>
</section>

<section id="simular">
<div class="wrap">
<h2>Simule seu <em>financiamento</em></h2>
<p class="sub">Preencha e envie. A loja responde com as parcelas no WhatsApp.</p>
<form class="painel revela-bloco" id="form-simular" data-zap="{ZAP}">
<label>Veículo<select class="campo" name="carro" required><option value="">Escolha um veículo</option>{opcoes}</select></label>
<label>Quanto pode dar de entrada? (opcional)<input class="campo" name="entrada" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="R$ 0"></label>
<fieldset><legend>Em quantas parcelas?</legend><div class="parcelas">{parcelas}</div></fieldset>
<label>Tem veículo para troca? (opcional)<input class="campo" name="troca" autocomplete="off" maxlength="80" placeholder="Ex.: Gol 2012, 90 mil km"></label>
<button class="btn btn-zap brilha" type="submit">{ICONE_ZAP}Enviar pelo WhatsApp</button>
</form>
<a class="btn btn-linha mais" href="{troca}" target="_blank" rel="noopener">Só quero avaliar meu usado</a>
<p class="aviso">Sujeito a análise de crédito.</p>
</div>
</section>

<section id="loja">
<div class="wrap">
<h2>Venha <em>ver de perto</em></h2>
<div class="loja">
<img src="{img('peugeot-207-2013', '01', 'm')}" width="720" height="540" loading="lazy" decoding="async" alt="Fachada da MV Veículos">
<div class="acoes">
<address><strong>MV Veículos</strong><br>Avenida Júlio Marques, 525<br>Cajazeiras-PB</address>
<a class="btn btn-azul" href="{MAPA}" target="_blank" rel="noopener">Como chegar</a>
<a class="btn btn-zap" href="{geral}" target="_blank" rel="noopener">{ICONE_ZAP}{ZAP_TXT}</a>
<a class="btn btn-linha" href="tel:{FONE}">{ICONE_FONE}{FONE_TXT}</a>
</div></div>
</div>
</section>
</main>

<footer><div class="wrap">
<p>MV Veículos • Vendo, compro, troco e financio</p>
<p>{ENDERECO}</p>
<p><a href="{INSTA}" target="_blank" rel="noopener">Instagram @mvveiculoscz</a></p>
</div></footer>

<nav class="barra" aria-label="Contato rápido">
<a class="btn btn-linha" href="tel:{FONE}">{ICONE_FONE}Ligar</a>
<a class="btn btn-zap pulsa" href="{geral}" target="_blank" rel="noopener">{ICONE_ZAP}Chamar no WhatsApp</a>
</nav>

<dialog id="ficha" aria-labelledby="f-nome">
<button type="button" class="fechar" aria-label="Fechar">×</button>
<div class="rolagem">
<div class="galeria"><div class="trilho" tabindex="0" aria-label="Fotos do veículo, deslize para o lado"></div>
<button type="button" class="seta ant" aria-label="Foto anterior">‹</button><button type="button" class="seta prox" aria-label="Próxima foto">›</button>
<span class="marcador" aria-live="polite"></span></div>
<div class="detalhe"><h2 id="f-nome"></h2><p class="preco"><s id="f-de"></s><strong id="f-por"></strong></p>
<dl class="ficha"></dl><ul id="f-tags"></ul>
<p class="aviso">Transferência grátis + tanque cheio • Financiamos em até 60x</p></div>
</div>
<div class="rodape-ficha"><button type="button" class="btn btn-linha" id="f-enviar">Compartilhar</button>
<a class="btn btn-zap" id="f-zap" target="_blank" rel="noopener">{ICONE_ZAP}Tenho interesse</a></div>
</dialog>

<script type="application/json" id="dados">{dados}</script>
<script>{js}</script>
</body>
</html>
'''
    SITE.mkdir(exist_ok=True)
    (SITE / "index.html").write_text(html, encoding="utf-8", newline="\n")
    faltando = {m for m in re.findall(r'img/[\w\-/]+\.(?:webp|png)', html) if not (SITE / m).exists()}
    faltando |= {img(c["id"], f, t) for c in carros for f in c["fotos"] for t in "pmg"
                 if not (SITE / img(c["id"], f, t)).exists()}
    print(f"index.html: {len(html.encode()) / 1024:.0f} KB, {total} carros, imagens faltando: {len(faltando)}")


if __name__ == "__main__":
    main()
