"""
04 - Suscetibilidade a inundação e a deslizamento (CPRM / Serviço Geológico do Brasil)
=====================================================================================

O que faz: baixa as manchas de SUSCETIBILIDADE ALTA a inundação e a
deslizamento da área de estudo, das "Cartas de Suscetibilidade a Movimentos
Gravitacionais de Massa e Inundações" (CPRM, 2017; modelagem validada em
campo em 2014), na compilação pública publicada pela Casa Fluminense (camada
ArcGIS "Risco alto a inundação e deslizamento").

O que significa: "suscetibilidade" é a PROPENSÃO natural do terreno
(relevo, drenagem, solo) a alagar ou deslizar. Não é registro de evento
nem leva em conta obras de drenagem. É um indicador de PERIGO físico.

O atlas calcula, para cada escola e raio, a % da área do círculo que cai
em suscetibilidade alta (por amostragem de pontos dentro do círculo).

Saída: dados/processados/suscetibilidade_cprm.geojson
Uso:   python scripts/04_suscetibilidade_cprm.py
"""
import json
import urllib.parse
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
SAIDA = RAIZ / "dados" / "processados" / "suscetibilidade_cprm.geojson"
URL = "https://services7.arcgis.com/LJFGxPAuvB8bqgFG/arcgis/rest/services/Merge_inund_desli_v01/FeatureServer/0/query"
CAIXA = "-43.300,-22.930,-43.180,-22.820"


def arred(c):
    if isinstance(c[0], (list, tuple)):
        return [arred(x) for x in c]
    return [round(c[0], 5), round(c[1], 5)]


def main():
    feats, off = [], 0
    while True:
        q = urllib.parse.urlencode({"where": "1=1", "geometry": CAIXA, "geometryType": "esriGeometryEnvelope",
                                    "inSR": 4326, "outFields": "PROCESSO,CLASSE,OBS,EXECUCAO,PROJETO,FONTE",
                                    "outSR": 4326, "f": "geojson", "resultOffset": off, "resultRecordCount": 100})
        d = json.load(urllib.request.urlopen(URL + "?" + q, timeout=120))
        fs = d.get("features", [])
        feats += fs
        if len(fs) < 100:
            break
        off += 100
    from shapely.geometry import shape, mapping
    saida = []
    for f in feats:
        p = f["properties"]
        proc = "inundacao" if p["PROCESSO"].lower().startswith("inunda") else "deslizamento"
        # simplifica ~5 m para o site ficar leve (não muda a leitura na escala de 250 m a 1 km)
        g = dict(mapping(shape(f["geometry"]).simplify(0.00005, preserve_topology=True)))
        g["coordinates"] = arred(g["coordinates"])
        saida.append({"type": "Feature", "properties": {"proc": proc, "classe": p["CLASSE"], "exec": p.get("EXECUCAO")}, "geometry": g})
    SAIDA.write_text(json.dumps({"type": "FeatureCollection", "features": saida}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(saida), "manchas ->", SAIDA)


if __name__ == "__main__":
    main()
