"""
01 - Censo 2022 por setor censitário (IBGE)
===========================================

O que este script faz, em linguagem simples:
1. Lê a malha (os "desenhos") dos setores censitários do estado do RJ e os
   contornos de bairros, ambos do IBGE.
2. Lê as tabelas do Censo 2022 por setor (pessoas, domicílios, idade,
   cor ou raça, renda do responsável, árvores no entorno).
3. Calcula, para cada setor do município do Rio, os indicadores usados no atlas.
4. Calcula as quebras por quintis (5 faixas com o mesmo número de setores)
   usando TODOS os setores da cidade — é isso que dá sentido à legenda
   ("este setor está entre os 20% mais quentes/pobres da cidade").
5. Guarda só os setores da área de estudo (caixa em volta de Maré e
   Manguinhos) para o mapa não ficar pesado.

Não usa geopandas de propósito: só bibliotecas "puras" (pyshp, shapely),
para rodar até em computadores com restrições de instalação.

Entrada (baixe com scripts/00_baixar_ibge.ps1 ou à mão, ver README):
    dados/brutos/ibge/*.zip

Saída:
    dados/processados/setores_censo.geojson
    dados/processados/bairros.geojson
    dados/processados/censo_referencia_cidade.json

Uso:
    python scripts/01_censo_setores.py
"""
import csv
import io
import json
import statistics
import zipfile
from pathlib import Path

import shapefile  # pyshp
from shapely.geometry import shape, mapping, box

RAIZ = Path(__file__).resolve().parents[1]
BRUTOS = RAIZ / "dados" / "brutos" / "ibge"
SAIDA = RAIZ / "dados" / "processados"
SAIDA.mkdir(parents=True, exist_ok=True)

COD_MUN_RIO = "3304557"
# Caixa da área de estudo (a mesma usada para filtrar os tiroteios)
LAT_MIN, LAT_MAX = -22.93, -22.82
LNG_MIN, LNG_MAX = -43.30, -43.18
CAIXA = box(LNG_MIN, LAT_MIN, LNG_MAX, LAT_MAX)

# Variáveis do Censo 2022 (conferidas nos dicionários oficiais do IBGE)
VARS = {
    "basico": {"arquivo": "Agregados_por_setores_basico_BR_20260520.zip",
               "cols": ["v0001", "v0007"]},          # pessoas; domicílios particulares ocupados
    "demografia": {"arquivo": "Agregados_por_setores_demografia_BR.zip",
                   "cols": ["V01006", "V01008", "V01031", "V01040", "V01041"]},  # moradores; mulheres; 0-4; 60-69; 70+
    "cor": {"arquivo": "Agregados_por_setores_cor_ou_raca_BR.zip",
            "cols": ["V01318", "V01320", "V01328", "V01330"]},  # preta; parda; mulheres pretas; mulheres pardas
    "parentesco": {"arquivo": "Agregados_por_setores_parentesco_BR.zip",
                   # responsável homem; responsável mulher; mulher responsável SEM cônjuge COM filho(s)/enteado(s)
                   "cols": ["V01062", "V01063", "V01204"]},
    "renda": {"arquivo": "Agregados_por_setores_renda_responsavel_BR_20260508_csv.zip",
              "cols": ["V06001", "V06006"]},         # responsáveis; renda nominal MEDIANA do responsável
    "entorno": {"arquivo": "Agregados_por_setores_entorno_moradores_BR.zip",
                "cols": ["V05230", "V05231", "V05232", "V05233", "V05234"]},  # moradores por arborização da face
}


def num(x):
    """Converte o texto do IBGE em número. 'X', '.', '' = dado sigiloso/ausente -> None."""
    if x is None:
        return None
    x = x.strip().strip('"')
    if x in ("", "X", ".", "-", "..", "..."):
        return None
    try:
        return float(x.replace(",", "."))
    except ValueError:
        return None


def ler_tabela(nome_zip, colunas):
    """Lê só as linhas do município do Rio e só as colunas pedidas."""
    out = {}
    with zipfile.ZipFile(BRUTOS / nome_zip) as zf:
        csv_nome = [n for n in zf.namelist() if n.lower().endswith(".csv")][0]
        with zf.open(csv_nome) as f:
            texto = io.TextIOWrapper(f, encoding="latin-1", newline="")
            leitor = csv.reader(texto, delimiter=";")
            cab = [c.strip().strip('"') for c in next(leitor)]
            cab_low = [c.lower() for c in cab]
            i_setor = cab_low.index("cd_setor")
            idx = {c: cab_low.index(c.lower()) for c in colunas}
            for linha in leitor:
                cod = linha[i_setor].strip().strip('"')
                if not cod.startswith(COD_MUN_RIO):
                    continue
                out[cod] = {c: num(linha[i]) for c, i in idx.items()}
    print(f"  {nome_zip}: {len(out)} setores do Rio")
    return out


def ler_shp(nome_zip):
    with zipfile.ZipFile(BRUTOS / nome_zip) as zf:
        base = [n[:-4] for n in zf.namelist() if n.lower().endswith(".shp")][0]
        r = shapefile.Reader(
            shp=io.BytesIO(zf.read(base + ".shp")),
            shx=io.BytesIO(zf.read(base + ".shx")),
            dbf=io.BytesIO(zf.read(base + ".dbf")),
            encoding="utf-8",
        )
        campos = [f[0] for f in r.fields[1:]]
        for sr in r.iterShapeRecords():
            yield dict(zip(campos, sr.record)), sr.shape.__geo_interface__


def razao(a, b):
    if a is None or b in (None, 0):
        return None
    return a / b


def arred(geom, casas=5):
    """Arredonda coordenadas (5 casas ~ 1 metro) para o arquivo ficar leve."""
    def r(c):
        if isinstance(c[0], (list, tuple)):
            return [r(x) for x in c]
        return [round(c[0], casas), round(c[1], casas)]
    g = dict(geom)
    g["coordinates"] = r(g["coordinates"])
    return g


def quintis(valores):
    v = sorted(x for x in valores if x is not None)
    if len(v) < 5:
        return None
    q = statistics.quantiles(v, n=5, method="inclusive")
    return [round(x, 4) for x in q]


def main():
    print("Lendo tabelas do Censo 2022...")
    tab = {k: ler_tabela(v["arquivo"], v["cols"]) for k, v in VARS.items()}

    print("Lendo malha de setores do RJ...")
    setores = []
    for rec, geom in ler_shp("RJ_setores_CD2022.zip"):
        cod = str(rec.get("CD_SETOR", "")).strip()
        if not cod.startswith(COD_MUN_RIO):
            continue
        g = shape(geom)
        if g.is_empty:
            continue
        b = tab["basico"].get(cod, {})
        d = tab["demografia"].get(cod, {})
        c = tab["cor"].get(cod, {})
        rd = tab["renda"].get(cod, {})
        e = tab["entorno"].get(cod, {})
        pa = tab["parentesco"].get(cod, {})
        resp_tot = None
        if pa.get("V01062") is not None and pa.get("V01063") is not None:
            resp_tot = pa["V01062"] + pa["V01063"]
        mulh_pp = None
        if c.get("V01328") is not None and c.get("V01330") is not None:
            mulh_pp = c["V01328"] + c["V01330"]

        pessoas = b.get("v0001")
        moradores = d.get("V01006")
        idosos = None
        if d.get("V01040") is not None and d.get("V01041") is not None:
            idosos = d["V01040"] + d["V01041"]
        pretos_pardos = None
        if c.get("V01318") is not None and c.get("V01320") is not None:
            pretos_pardos = c["V01318"] + c["V01320"]
        # árvores: moradores em faces COM árvores / moradores em faces pesquisadas
        # (o código "saltado" V05234 = face não pesquisada; fica fora do denominador)
        arv_com = arv_tot = None
        partes = [e.get(k) for k in ("V05230", "V05231", "V05232", "V05233")]
        if all(p is not None for p in partes):
            arv_tot = sum(partes)
            arv_com = sum(partes[1:])

        props = {
            "cd": cod,
            "bairro": rec.get("NM_BAIRRO"),
            "fcu": rec.get("NM_FCU") or None,   # nome da favela/comunidade urbana, se houver
            "pop": pessoas,
            "dom": b.get("v0007"),
            "renda_med": rd.get("V06006"),
            "pct_pp": razao(pretos_pardos, pessoas),
            "pct_60": razao(idosos, moradores),
            "pct_04": razao(d.get("V01031"), moradores),
            "pct_arv": razao(arv_com, arv_tot),
            # gênero
            "pct_mulh": razao(d.get("V01008"), moradores),
            "pct_resp_mulh": razao(pa.get("V01063"), resp_tot),
            "pct_maes_solo": razao(pa.get("V01204"), resp_tot),
            "pct_mulh_pp": razao(mulh_pp, pessoas),
            "mor_entorno": arv_tot,
        }
        cen = g.representative_point() if not g.centroid.within(g) else g.centroid
        props["clat"] = round(cen.y, 6)
        props["clng"] = round(cen.x, 6)
        setores.append((props, g))
    print(f"  {len(setores)} setores no município do Rio")

    # Referência da cidade inteira (quintis e mediana)
    ref = {"fonte": "IBGE, Censo Demográfico 2022, agregados por setor censitário",
           "n_setores_cidade": len(setores), "quintis": {}, "mediana_cidade": {}}
    for k in ("renda_med", "pct_pp", "pct_60", "pct_04", "pct_arv", "pct_mulh", "pct_resp_mulh", "pct_maes_solo", "pct_mulh_pp"):
        vals = [p[k] for p, _ in setores]
        ref["quintis"][k] = quintis(vals)
        vv = [x for x in vals if x is not None]
        ref["mediana_cidade"][k] = round(statistics.median(vv), 4) if vv else None
        ref.setdefault("n_validos", {})[k] = len(vv)
    # Médias ponderadas por domicílios da cidade inteira (mesma regra usada para os territórios e raios)
    ref["media_ponderada_cidade"] = {}
    for k in ("renda_med", "pct_pp", "pct_60", "pct_04", "pct_arv", "pct_mulh", "pct_resp_mulh", "pct_maes_solo", "pct_mulh_pp"):
        num_, den_ = 0.0, 0.0
        for p, _ in setores:
            if p[k] is not None and p.get("dom"):
                num_ += p[k] * p["dom"]; den_ += p["dom"]
        ref["media_ponderada_cidade"][k] = round(num_ / den_, 4) if den_ else None
    ref["pop_cidade"] = sum(p["pop"] or 0 for p, _ in setores)
    (SAIDA / "censo_referencia_cidade.json").write_text(
        json.dumps(ref, ensure_ascii=False, indent=1), encoding="utf-8")

    # Só a área de estudo vai para o mapa
    feats = []
    for p, g in setores:
        if not g.intersects(CAIXA):
            continue
        gs = g.simplify(0.00002, preserve_topology=True)
        for k in ("pct_pp", "pct_60", "pct_04", "pct_arv", "pct_mulh", "pct_resp_mulh", "pct_maes_solo", "pct_mulh_pp"):
            if p[k] is not None:
                p[k] = round(p[k], 4)
        feats.append({"type": "Feature", "properties": p, "geometry": arred(mapping(gs))})
    (SAIDA / "setores_censo.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": feats}, ensure_ascii=False,
                   separators=(",", ":")), encoding="utf-8")
    print(f"  {len(feats)} setores na área de estudo -> setores_censo.geojson")

    print("Lendo contornos de bairros...")
    bfeats = []
    for rec, geom in ler_shp("RJ_bairros_CD2022.zip"):
        if str(rec.get("CD_MUN", "")) != COD_MUN_RIO:
            continue
        g = shape(geom)
        if not g.intersects(CAIXA):
            continue
        gs = g.simplify(0.00008, preserve_topology=True)
        bfeats.append({"type": "Feature",
                       "properties": {"cd": rec.get("CD_BAIRRO"), "nome": rec.get("NM_BAIRRO")},
                       "geometry": arred(mapping(gs))})
    (SAIDA / "bairros.geojson").write_text(
        json.dumps({"type": "FeatureCollection", "features": bfeats}, ensure_ascii=False,
                   separators=(",", ":")), encoding="utf-8")
    print(f"  {len(bfeats)} bairros -> bairros.geojson")


if __name__ == "__main__":
    main()
