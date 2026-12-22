#!/usr/bin/env python3
"""Coleta a base pública de igrejas CCB do Brasil de bibliaccb.com.br.

Fonte: sitemap https://bibliaccb.com.br/sitemaps/relatorio.xml
Páginas de cidade: /relatorio-ccb/br/<uf>/<cidade-slug>
Cards HTML (NÃO o JSON-LD, que só traz 30):
  data-relatorio-church-map-title-value / -address-value
Coordenadas: primeiro destination=lat%2Clon nos ~12.000 caracteres após o card.

Concorrência máxima 5, timeout 30s, retry 1x. Checkpoint JSONL em /tmp
para retomar sem perder progresso (cidades já coletadas são puladas;
falhas não entram no checkpoint, então rodar de novo tenta só elas).

Saída: src/igrejas.json (minificado, UTF-8)
  {"fonte":"bibliaccb.com.br/relatorio-ccb","coletadoEm":"AAAA-MM-DD",
   "cidades":{"sp/itapolis":["Itápolis",[["Central","Rua ...",lat,lon],...]]}}
"""
import concurrent.futures
import datetime
import gzip
import html
import json
import os
import re
import sys
import threading
import time
import urllib.request

BASE = "https://bibliaccb.com.br"
SITEMAP = BASE + "/sitemaps/relatorio.xml"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
      "AppleWebKit/537.36 Chrome/131 Safari/537.36")
AQUI = os.path.dirname(os.path.abspath(__file__))
SAIDA = os.path.join(AQUI, "src", "igrejas.json")
CHECKPOINT = "/tmp/igrejas-checkpoint.jsonl"
CONCORRENCIA = 5
TIMEOUT = 30

CARD_RE = re.compile(
    r'data-relatorio-church-map-title-value="([^"]*)"'
    r'.*?data-relatorio-church-map-address-value="([^"]*)"',
    re.DOTALL,
)
DEST_RE = re.compile(r"destination=(-?[\d.]+)%2C(-?[\d.]+)")
TITLE_RE = re.compile(r"<title>([^<]*)</title>", re.IGNORECASE)


def baixar(url):
    """Baixa com gzip + UA de navegador; retry 1x. Levanta na 2ª falha."""
    ultimo_erro = None
    for tentativa in range(2):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Accept-Encoding": "gzip",
            })
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
                dados = resp.read()
                if resp.headers.get("Content-Encoding") == "gzip":
                    dados = gzip.decompress(dados)
                return dados.decode("utf-8", errors="replace")
        except Exception as e:  # noqa: BLE001 - retry genérico, registra no fim
            ultimo_erro = e
            if tentativa == 0:
                time.sleep(2)
    raise ultimo_erro


def limpar(texto):
    texto = html.unescape(texto).strip()
    return re.sub(r"\s{2,}", " ", texto)


def nome_cidade(enderecos, pagina_html, slug):
    # Do endereço: "... • Itápolis - SP" (último trecho antes do CEP removido)
    for endereco in enderecos:
        ultimo = endereco.rsplit("•", 1)[-1].strip()
        m = re.match(r"(.+?)\s+-\s+[A-Z]{2}$", ultimo)
        if m:
            return m.group(1).strip()
    # Do título: "CCB em Itápolis (SP) — ..."
    m = TITLE_RE.search(pagina_html)
    if m:
        m2 = re.match(r"CCB em (.+?) \([A-Z]{2}\)", html.unescape(m.group(1)))
        if m2:
            return m2.group(1).strip()
    return slug.replace("-", " ").title()


def parse_cidade(pagina_html, slug):
    igrejas = []
    vistos = set()
    enderecos = []
    for m in CARD_RE.finditer(pagina_html):
        nome = limpar(m.group(1))
        if nome.startswith("CCB "):
            nome = nome[4:].strip()
        endereco = limpar(m.group(2))
        endereco = re.sub(r"\s*•\s*CEP\s+[\d-]+.*$", "", endereco).strip()
        endereco = re.sub(r"\s{2,}", " ", endereco)
        chave = (nome, endereco)
        if chave in vistos:
            continue
        vistos.add(chave)
        janela = pagina_html[m.start():m.start() + 12000]
        dest = DEST_RE.search(janela)
        if dest:
            lat = round(float(dest.group(1)), 6)
            lon = round(float(dest.group(2)), 6)
        else:
            lat = lon = None
        igrejas.append([nome, endereco, lat, lon])
        enderecos.append(endereco)
    return [nome_cidade(enderecos, pagina_html, slug), igrejas]


def main():
    print("Baixando sitemap...", flush=True)
    sitemap = baixar(SITEMAP)
    # fullmatch: só /relatorio-ccb/br/<uf>/<cidade>, sem segmento extra.
    locs = re.findall(r"<loc>([^<]+)</loc>", sitemap)
    cidades = sorted({
        (m.group(1), m.group(2))
        for loc in locs
        for m in [re.fullmatch(
            r"https://bibliaccb\.com\.br/relatorio-ccb/br/([a-z]{2})/([a-z0-9-]+)",
            loc.strip())]
        if m
    })
    print(f"Cidades no sitemap (Brasil): {len(cidades)}", flush=True)

    coletadas = {}
    if os.path.exists(CHECKPOINT):
        with open(CHECKPOINT, encoding="utf-8") as f:
            for linha in f:
                linha = linha.strip()
                if linha:
                    chave, valor = json.loads(linha)
                    coletadas[chave] = valor
        print(f"Checkpoint: {len(coletadas)} cidades já coletadas", flush=True)

    pendentes = [(uf, slug) for uf, slug in cidades
                 if f"{uf}/{slug}" not in coletadas]
    print(f"Pendentes: {len(pendentes)}", flush=True)

    falhas = []
    trava = threading.Lock()
    ckpt = open(CHECKPOINT, "a", encoding="utf-8")
    feitas = [0]

    def coletar(uf_slug):
        uf, slug = uf_slug
        chave = f"{uf}/{slug}"
        try:
            pagina = baixar(f"{BASE}/relatorio-ccb/br/{uf}/{slug}")
            valor = parse_cidade(pagina, slug)
        except Exception as e:  # noqa: BLE001
            with trava:
                falhas.append((chave, repr(e)))
                feitas[0] += 1
            return
        with trava:
            coletadas[chave] = valor
            ckpt.write(json.dumps([chave, valor], ensure_ascii=False) + "\n")
            ckpt.flush()
            feitas[0] += 1
            if feitas[0] % 250 == 0:
                print(f"  {feitas[0]}/{len(pendentes)} "
                      f"(falhas: {len(falhas)})", flush=True)

    with concurrent.futures.ThreadPoolExecutor(
            max_workers=CONCORRENCIA) as pool:
        list(pool.map(coletar, pendentes))
    ckpt.close()

    # Só as cidades do sitemap atual, chaves ordenadas
    saida_cidades = {
        f"{uf}/{slug}": coletadas[f"{uf}/{slug}"]
        for uf, slug in cidades
        if f"{uf}/{slug}" in coletadas
    }
    resultado = {
        "fonte": "bibliaccb.com.br/relatorio-ccb",
        "coletadoEm": datetime.date.today().isoformat(),
        "cidades": saida_cidades,
    }
    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    texto = json.dumps(resultado, ensure_ascii=False, separators=(",", ":"))
    with open(SAIDA, "w", encoding="utf-8") as f:
        f.write(texto)

    total_igrejas = sum(len(v[1]) for v in saida_cidades.values())
    print(f"Sitemap: {len(cidades)} | coletadas: {len(saida_cidades)} | "
          f"falhas: {len(falhas)}")
    for chave, erro in sorted(falhas):
        print(f"  FALHA {chave}: {erro}")
    print(f"Total de igrejas: {total_igrejas}")
    print(f"igrejas.json: {len(texto.encode('utf-8'))} bytes | "
          f"gzip: {len(gzip.compress(texto.encode('utf-8')))} bytes")
    print("sp/itapolis:", json.dumps(
        saida_cidades.get("sp/itapolis"), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
