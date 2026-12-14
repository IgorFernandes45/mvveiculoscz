"""Converte as fotos de ../fotos em WebP leves para o site (e a fonte em WOFF).

Uso:  python -I ferramentas/fotos.py
"""
import struct
import subprocess
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
FOTOS = RAIZ / "fotos"
SITE = RAIZ / "site"
FONTE = RAIZ.parent / "VIDEOS" / "mv-veiculos-2" / "assets" / "fontes" / "Anton-Regular.ttf"

# sufixo -> (largura máxima, qualidade)
TAMANHOS = {"p": (420, 70), "m": (720, 68), "g": (1100, 74)}


def ffmpeg(origem, destino, filtro, qualidade):
    destino.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(origem), "-vf", filtro,
         "-c:v", "libwebp", "-quality", str(qualidade), "-compression_level", "6",
         "-map_metadata", "-1", str(destino)],
        check=True,
    )


def converter(origem):
    for sufixo, (largura, qualidade) in TAMANHOS.items():
        destino = SITE / "img" / "carros" / origem.parent.name / f"{origem.stem}-{sufixo}.webp"
        if destino.exists() and destino.stat().st_mtime >= origem.stat().st_mtime:
            continue
        ffmpeg(origem, destino, f"scale='min({largura},iw)':-2:flags=lanczos", qualidade)


def woff(ttf, destino):
    """TTF -> WOFF 1.0 (tabelas comprimidas com zlib)."""
    dados = ttf.read_bytes()
    n = struct.unpack(">H", dados[4:6])[0]
    tabelas = [struct.unpack(">4sIII", dados[12 + i * 16:28 + i * 16]) for i in range(n)]
    offset = 44 + 20 * n
    diretorio, corpo = b"", b""
    total_sfnt = 12 + 16 * n
    for tag, soma, inicio, tamanho in tabelas:
        bruto = dados[inicio:inicio + tamanho]
        comp = zlib.compress(bruto, 9)
        if len(comp) >= tamanho:
            comp = bruto
        diretorio += struct.pack(">4sIIII", tag, offset + len(corpo), len(comp), tamanho, soma)
        corpo += comp + b"\0" * (-len(comp) % 4)
        total_sfnt += (tamanho + 3) & ~3
    cabecalho = struct.pack(">4s4sIHHIHHIIIII", b"wOFF", dados[:4], offset + len(corpo), n, 0,
                            total_sfnt, 1, 0, 0, 0, 0, 0, 0)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(cabecalho + diretorio + corpo)


def main():
    origens = sorted(FOTOS.glob("*/[0-9]*.jpg"))  # as artes (banner.jpg) não vão para o site
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(converter, origens))

    logo = RAIZ / "marca" / "logo_420.png"
    ffmpeg(logo, SITE / "img" / "logo.webp", "scale=144:-2:flags=lanczos", 86)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(logo), "-vf", "scale=180:180",
                    str(SITE / "img" / "icone.png")], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(logo), "-vf", "scale=64:64",
                    str(SITE / "img" / "favicon.png")], check=True)
    # imagem que aparece quando o link é compartilhado
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(FOTOS / "compass-s-2020" / "01.jpg"),
                    "-vf", "scale=800:-2,crop=800:800:0:(ih-800)*0.6", "-q:v", "5", "-map_metadata", "-1",
                    str(SITE / "img" / "capa.jpg")], check=True)
    if FONTE.exists():  # o .woff pronto já está em site/fontes
        woff(FONTE, SITE / "fontes" / "anton.woff")

    total = sum(f.stat().st_size for f in (SITE / "img").rglob("*.webp"))
    print(f"{len(origens)} fotos -> {total / 1e6:.1f} MB em WebP (3 tamanhos)")


if __name__ == "__main__":
    main()
