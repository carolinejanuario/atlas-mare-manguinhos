"""
02 - Temperatura de superfície no verão (Landsat 8 e 9)
=======================================================

Roda NO SEU COMPUTADOR (não precisa de Colab): o recorte das imagens é feito
pelo servidor do Microsoft Planetary Computer, que devolve só uma tabela de
números. Aqui usamos apenas numpy, shapely e pyshp.

O que este script faz, em linguagem simples:
1. Procura no catálogo aberto do Planetary Computer as imagens Landsat 8 e 9
   (Coleção 2, Nível 2) da órbita 217/076, que cobre o Rio, tiradas nos verões
   (1º de dezembro a 31 de março) de 2022/23, 2023/24, 2024/25 e 2025/26.
2. Pede ao servidor o recorte da cidade (pixels de ~30 m) da banda térmica
   (ST_B10, "lwir11") e da banda de qualidade (QA_PIXEL).
3. Converte a banda térmica em °C e apaga os pixels com nuvem, sombra de
   nuvem, cirro, água ou sem dado.
4. Para cada pixel, tira a MEDIANA de todas as imagens: um "verão típico".
5. Para cada setor censitário da cidade, faz a média dos pixels cujo centro
   cai dentro dele.
6. Calcula a mediana dos setores da cidade e a diferença de cada setor para ela.

LIMITAÇÕES (vão para o atlas):
- É temperatura da SUPERFÍCIE (telhado, asfalto, chão), não do ar.
- O satélite passa por volta das 9h50 (manhã). À tarde o quadro pode ser outro.
- Mesma lógica do Atlas Interativo de Desigualdade Térmica (Frederico A. de
  Gomes Filho, IESP-UERJ), refeita a partir das fontes públicas, sem usar os
  dados processados dele.

Entrada:  dados/brutos/ibge/RJ_setores_CD2022.zip  (scripts/00_baixar_ibge.py)
Saídas:   dados/processados/temperatura_setores.csv
          dados/processados/temperatura_referencia.json
Cache:    dados/brutos/landsat/*.npy (para não baixar de novo)

Uso:      python scripts/02_temperatura_landsat.py
"""
import csv
import io
import json
import time
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
import shapefile  # pyshp
import shapely
from shapely.geometry import shape

RAIZ = Path(__file__).resolve().parents[1]
BRUTOS = RAIZ / "dados" / "brutos"
CACHE = BRUTOS / "landsat"
CACHE.mkdir(parents=True, exist_ok=True)
SAIDA = RAIZ / "dados" / "processados"

COD_MUN_RIO = "3304557"
VEROES = [("2022-12-01", "2023-03-31"), ("2023-12-01", "2024-03-31"), ("2024-12-01", "2025-03-31"), ("2025-12-01", "2026-03-31")]
NUVEM_MAX = 40            # % de nuvem na cena inteira; depois mascaramos pixel a pixel
ORBITA = ("217", "076")   # cobre o município do Rio
ESCALA, DESLOC = 0.00341802, 149.0   # Landsat C2 L2, banda ST: Kelvin = DN*escala + desloc
# Grade comum (EPSG:4326) cobrindo o município, em 2 blocos de ~30 m por pixel
OESTE, SUL, LESTE, NORTE = -43.80, -23.09, -43.09, -22.74
BLOCOS, LARG_BLOCO, ALTURA = 2, 1270, 1250
STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
DATA = "https://planetarycomputer.microsoft.com/api/data/v1/item/bbox"


def baixar_json(url, corpo=None):
    req = urllib.request.Request(url, data=json.dumps(corpo).encode() if corpo else None,
                                 headers={"Content-Type": "application/json", "User-Agent": "atlas-escolas/0.1"})
    return json.load(urllib.request.urlopen(req, timeout=120))


def buscar_cenas():
    cenas = []
    for ini, fim in VEROES:
        d = baixar_json(STAC, {"collections": ["landsat-c2-l2"], "bbox": [OESTE, SUL, LESTE, NORTE],
                               "datetime": f"{ini}/{fim}", "limit": 100,
                               "query": {"eo:cloud_cover": {"lt": NUVEM_MAX}, "platform": {"in": ["landsat-8", "landsat-9"]},
                                         "landsat:wrs_path": {"eq": ORBITA[0]}, "landsat:wrs_row": {"eq": ORBITA[1]}}})
        its = d.get("features", [])
        print(f"  verão {ini[:4]}/{fim[2:4]}: {len(its)} cenas com menos de {NUVEM_MAX}% de nuvem")
        cenas += [(it["id"], it["properties"]["datetime"], it["properties"].get("eo:cloud_cover")) for it in its]
    return sorted(cenas, key=lambda c: c[1])


def recorte(item, asset):
    """Matriz (ALTURA x BLOCOS*LARG_BLOCO) do asset, montada a partir dos blocos; 0 = sem dado."""
    alvo = CACHE / f"{item}_{asset}.npy"
    if alvo.exists():
        return np.load(alvo)
    partes = []
    dx = (LESTE - OESTE) / BLOCOS
    for b in range(BLOCOS):
        x0, x1 = OESTE + b * dx, OESTE + (b + 1) * dx
        url = (f"{DATA}/{x0:.5f},{SUL},{x1:.5f},{NORTE}/{LARG_BLOCO}x{ALTURA}.npy"
               f"?collection=landsat-c2-l2&item={item}&assets={asset}&resampling=nearest")
        for tent in range(4):
            try:
                a = np.load(io.BytesIO(urllib.request.urlopen(url, timeout=300).read()))
                break
            except Exception as e:  # servidor ocupado: espera e tenta de novo
                if tent == 3:
                    raise
                time.sleep(5 * (tent + 1))
        dados, mascara = a[0], a[-1]
        partes.append(np.where(mascara > 0, dados, 0).astype("uint16"))
    m = np.hstack(partes)
    np.save(alvo, m)
    return m


def setores_rio():
    with zipfile.ZipFile(BRUTOS / "ibge" / "RJ_setores_CD2022.zip") as zf:
        base = [n[:-4] for n in zf.namelist() if n.lower().endswith(".shp")][0]
        r = shapefile.Reader(shp=io.BytesIO(zf.read(base + ".shp")), shx=io.BytesIO(zf.read(base + ".shx")),
                             dbf=io.BytesIO(zf.read(base + ".dbf")), encoding="utf-8")
        campos = [f[0] for f in r.fields[1:]]
        for sr in r.iterShapeRecords():
            rec = dict(zip(campos, sr.record))
            cod = str(rec.get("CD_SETOR", "")).strip()
            if cod.startswith(COD_MUN_RIO):
                yield cod, shape(sr.shape.__geo_interface__)


def main():
    print("1) Buscando cenas Landsat (órbita 217/076)...")
    cenas = buscar_cenas()

    print("2) Baixando recortes e mascarando nuvens...")
    pilha, usadas = [], []
    for item, data, nuvem in cenas:
        try:
            st = recorte(item, "lwir11").astype("float32")
            qa = recorte(item, "qa_pixel")
        except Exception as e:
            print(f"   pulando {item}: {e}")
            continue
        # bits do QA_PIXEL: 0 sem dado, 1 nuvem dilatada, 2 cirro, 3 nuvem, 4 sombra de nuvem, 7 água
        ruim = (qa == 0) | ((qa & ((1 << 0) | (1 << 1) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 7))) > 0)
        c = st * ESCALA + DESLOC - 273.15
        c[(st == 0) | ruim] = np.nan
        frac = float(np.isfinite(c).mean())
        if frac < 0.25:
            print(f"   {data[:10]} {item}: só {frac:.0%} de pixels válidos — descartada")
            continue
        pilha.append(c); usadas.append({"id": item, "data": data[:10], "nuvem_cena": nuvem, "pixels_validos": round(frac, 3)})
        print(f"   {data[:10]} {item}: {frac:.0%} de pixels válidos")
    if not pilha:
        raise SystemExit("Nenhuma cena utilizável.")

    print(f"3) Mediana por pixel de {len(pilha)} cenas...")
    lst = np.nanmedian(np.stack(pilha), axis=0)
    n_obs = np.isfinite(np.stack(pilha)).sum(axis=0)
    del pilha

    print("4) Média por setor censitário (pode levar alguns minutos)...")
    H, W = lst.shape
    px, py = (LESTE - OESTE) / W, (NORTE - SUL) / H
    linhas = []
    for k, (cod, g) in enumerate(setores_rio()):
        x0, y0, x1, y1 = g.bounds
        j0, j1 = max(0, int((x0 - OESTE) / px)), min(W - 1, int((x1 - OESTE) / px) + 1)
        i0, i1 = max(0, int((NORTE - y1) / py)), min(H - 1, int((NORTE - y0) / py) + 1)
        jj, ii = np.meshgrid(np.arange(j0, j1 + 1), np.arange(i0, i1 + 1))
        xs, ys = OESTE + (jj + 0.5) * px, NORTE - (ii + 0.5) * py
        dentro = shapely.contains_xy(g, xs, ys)
        vals = lst[ii[dentro], jj[dentro]] if dentro.any() else np.array([])
        vals = vals[np.isfinite(vals)]
        if vals.size == 0:  # setor menor que um pixel: usa o pixel do ponto interno
            p = g.representative_point()
            i, j = int((NORTE - p.y) / py), int((p.x - OESTE) / px)
            v = lst[i, j] if 0 <= i < H and 0 <= j < W and np.isfinite(lst[i, j]) else np.nan
            linhas.append([cod, v, 0])
        else:
            linhas.append([cod, float(vals.mean()), int(vals.size)])
        if k % 2000 == 0:
            print(f"   {k} setores...")

    medias = np.array([l[1] for l in linhas], dtype="float64")
    mediana = float(np.nanmedian(medias))
    with open(SAIDA / "temperatura_setores.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["CD_SETOR", "lst_c", "lst_dif_c", "n_pixels"])
        for cod, v, n in linhas:
            w.writerow([cod, "" if not np.isfinite(v) else round(v, 2), "" if not np.isfinite(v) else round(v - mediana, 2), n])
    difs = medias[np.isfinite(medias)] - mediana
    ref = {"fonte": "USGS Landsat 8-9 Collection 2 Level-2 (banda ST_B10), via Microsoft Planetary Computer (STAC + Data API)",
           "verao": "1º/dez a 31/mar de 2022/23, 2023/24, 2024/25 e 2025/26", "orbita_linha": "/".join(ORBITA),
           "horario_aprox": "cerca de 09h50 (horário de Brasília)", "cenas": usadas, "n_cenas": len(usadas),
           "mediana_cidade_c": round(mediana, 2),
           "quintis_dif": [round(float(x), 2) for x in np.quantile(difs, [0.2, 0.4, 0.6, 0.8])],
           "n_setores_com_valor": int(np.isfinite(medias).sum()), "n_setores": len(linhas),
           "obs_por_pixel_mediana": int(np.median(n_obs[n_obs > 0])) if (n_obs > 0).any() else 0,
           "metodo": "mediana por pixel das cenas, sem nuvem/sombra/cirro/água; média dos pixels por setor; diferença para a mediana dos setores da cidade"}
    (SAIDA / "temperatura_referencia.json").write_text(json.dumps(ref, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Pronto: {len(linhas)} setores; mediana da cidade = {mediana:.1f} °C; {len(usadas)} cenas usadas.")


if __name__ == "__main__":
    main()
