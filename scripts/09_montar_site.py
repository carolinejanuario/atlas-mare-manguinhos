"""
09 - Montar os dados do site
============================

Junta tudo o que foi processado + o que você preencheu em dados/entrada/
e escreve os arquivos que a página do atlas lê:

    docs/data/setores.js   (setores censitários da área de estudo + temperatura, se houver)
    docs/data/atlas.js     (pontos, dados por escola, tiroteios, eventos, fontes, referências)

Por que ".js" e não ".json"? Porque assim a página abre com dois cliques no
index.html, sem precisar de servidor (o navegador bloqueia .json em arquivos locais).

Arquivos opcionais: se ainda não existirem (ex.: temperatura, tiroteios), o
atlas mostra o indicador como "a levantar" — nada é preenchido por estimativa.

Uso:
    python scripts/09_montar_site.py
"""
import csv
import json
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
ENT = RAIZ / "dados" / "entrada"
PROC = RAIZ / "dados" / "processados"
DOCS = RAIZ / "docs" / "data"
DOCS.mkdir(parents=True, exist_ok=True)


def ler_csv(p):
    if not p.exists():
        return []
    with open(p, encoding="utf-8-sig", newline="") as f:
        return [{k: (v.strip() if isinstance(v, str) else v) for k, v in r.items()} for r in csv.DictReader(f)]


def ler_json(p, padrao=None):
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else padrao


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def num_inep(v):
    """'24.2' -> 24.2 ; '199,51' -> 199.51 ; '--', '-', 'ND', '' -> None (dado inexistente ou sigiloso)."""
    if v is None:
        return None
    v = str(v).strip().replace(",", ".")
    try:
        return float(v)
    except ValueError:
        return None


def por_codigo(linha):
    """Indexa as colunas pelo código INEP que fica no fim do nome (ex.: '... | FUN_CAT_1')."""
    return {k.split(" | ")[-1].split(" #")[0].strip(): v for k, v in linha.items()}


def montar_inep(bruto):
    """Escolhe, para cada escola, o valor de cada indicador e registra de qual etapa ele vem.
    Regra: usa o TOTAL da etapa que a escola oferece (Fundamental ou Médio; EJA para o AFD do CEJA).
    Se a escola tem as duas etapas, o valor do índice é a média das duas e o detalhe mostra cada uma."""
    out = {"escolas": {}, "meta": {}}
    if not bruto:
        return out
    pega = lambda arq, esc: [por_codigo(r) for r in (bruto.get(arq, {}).get("escolas", {}).get(esc) or [])]
    escolas = set()
    for k, v in bruto.items():
        if not k.startswith("_"):
            escolas |= set(v.get("escolas", {}).keys())
    for esc in escolas:
        e = {}
        r = pega("INSE_2023", esc)
        if r:
            e["inse"] = {"valor": num_inep(r[0].get("MEDIA_INSE")),
                         "detalhe": f"INSE 2023: média {r[0].get('MEDIA_INSE')} ({r[0].get('INSE_CLASSIFICACAO')}), {r[0].get('QTD_ALUNOS_INSE')} alunos no Saeb; escala de 1 (mais baixo) a 8"}
        r = pega("ICG_2025", esc)
        if r:
            txt = r[0].get("COMPLEX", "")
            n = num_inep(txt.replace("Nível", "").strip()) if txt else None
            e["icg"] = {"valor": n, "detalhe": f"ICG 2025: {txt} (1 = gestão mais simples, 6 = mais complexa: mais turnos, etapas, modalidades e alunos)"}
        r = pega("IRD_2025", esc)
        if r:
            e["ird"] = {"valor": num_inep(r[0].get("EDU_BAS_CAT_0")),
                        "detalhe": f"IRD 2025: {r[0].get('EDU_BAS_CAT_0')} (0 = equipe muito instável, 5 = muito estável)"}
        r = pega("AFD_2025", esc)
        if r:
            c = r[0]; partes = []
            for cod, rot in (("FUN_CAT_1", "Fundamental"), ("MED_CAT_1", "Médio"), ("EJA_FUN_CAT_1", "EJA Fund."), ("EJA_MED_CAT_1", "EJA Médio")):
                v = num_inep(c.get(cod))
                if v is not None:
                    partes.append((rot, v))
            regulares = [p for p in partes if not p[0].startswith("EJA")] or partes
            e["afd"] = {"valor": round(sum(v for _, v in regulares) / len(regulares), 1) if regulares else None,
                        "detalhe": "AFD 2025, % de docentes no grupo 1 (formação adequada): " + "; ".join(f"{a} {b:.1f}%" for a, b in partes)
                                   + (" — valor usado: média de " + ", ".join(a for a, _ in regulares) if len(regulares) > 1 else "")}
        for arq, ind, cods, nome in (("TDI_2025", "tdi", (("FUN_CAT_0", "Fundamental"), ("MED_CAT_0", "Médio")), "Distorção idade-série 2025"),
                                      ("RENDIMENTO_2025", "abandono", (("3_CAT_FUN", "Fundamental"), ("3_CAT_MED", "Médio")), "Abandono 2025")):
            r = pega(arq, esc)
            if r:
                partes = [(rot, num_inep(r[0].get(cod))) for cod, rot in cods]
                partes = [p for p in partes if p[1] is not None]
                if partes:
                    e[ind] = {"valor": round(sum(v for _, v in partes) / len(partes), 2),
                              "detalhe": f"{nome}: " + "; ".join(f"{a} {b:.1f}%" for a, b in partes)
                                         + (" — valor usado: média das etapas" if len(partes) > 1 else "")}
        ideb = {}
        for arq, rot in (("IDEB_2025_AI", "Anos iniciais"), ("IDEB_2025_AF", "Anos finais"), ("IDEB_2025_EM", "Ensino médio")):
            r = pega(arq, esc)
            if r:
                v25, v23 = num_inep(r[0].get("VL_OBSERVADO_2025")), num_inep(r[0].get("VL_OBSERVADO_2023"))
                if v25 is not None:
                    ideb[f"{rot} 2025"] = v25
                elif v23 is not None:
                    ideb[f"{rot} 2023"] = v23
                else:
                    ideb[f"{rot} 2025"] = None
        if ideb:
            e["ideb"] = ideb
        out["escolas"][esc] = e
    out["meta"] = {"fonte": bruto.get("_fonte", "INEP")}
    return out


def resumo_territorios(setores, bairros, susc, tiros, ref_temp, ref_censo):
    """Retrato de justiça climática por território: quem mora ali e a que perigos está exposto.
    Territórios = bairros oficiais do IBGE (Maré, Manguinhos) e, para comparar, os demais
    bairros que cabem inteiros na área de estudo. Médias ponderadas por domicílios."""
    from shapely.geometry import shape, Point
    from shapely.ops import unary_union
    from shapely.prepared import prep
    caixa = shape({"type": "Polygon", "coordinates": [[[-43.30, -22.93], [-43.18, -22.93], [-43.18, -22.82], [-43.30, -22.82], [-43.30, -22.93]]]})
    geo_b = {f["properties"]["nome"]: shape(f["geometry"]) for f in bairros["features"]}
    inund = unary_union([shape(f["geometry"]) for f in susc["features"] if f["properties"]["proc"] == "inundacao"]) if susc["features"] else None
    q4 = ref_temp["quintis_dif"][3] if ref_temp else None
    grupos = {"Maré": ["Maré"], "Manguinhos": ["Manguinhos"],
              "Demais bairros da área de estudo": [n for n, g in geo_b.items() if n not in ("Maré", "Manguinhos") and caixa.contains(g)]}
    anos = sorted({t["d"][:4] for t in tiros if t.get("d")})
    out = []
    for nome, lista in grupos.items():
        sel = [f["properties"] for f in setores["features"] if f["properties"].get("bairro") in lista]
        if not sel:
            continue
        geo = unary_union([geo_b[n] for n in lista if n in geo_b])
        pg = prep(geo)
        r = {"nome": nome, "bairros": lista if len(lista) <= 3 else f"{len(lista)} bairros", "n_setores": len(sel),
             "pop": sum(p.get("pop") or 0 for p in sel), "dom": sum(p.get("dom") or 0 for p in sel)}
        for k in ("renda_med", "pct_pp", "pct_mulh", "pct_resp_mulh", "pct_maes_solo", "pct_mulh_pp", "pct_arv", "pct_60", "pct_04", "lst_dif"):
            num_ = sum((p[k] or 0) * (p.get("dom") or 0) for p in sel if p.get(k) is not None)
            den_ = sum((p.get("dom") or 0) for p in sel if p.get(k) is not None)
            r[k] = round(num_ / den_, 4) if den_ else None
        pop_val = sum(p.get("pop") or 0 for p in sel if p.get("lst_dif") is not None)
        r["pct_pop_setores_quentes"] = round(sum(p.get("pop") or 0 for p in sel if p.get("lst_dif") is not None and q4 is not None and p["lst_dif"] > q4) / pop_val, 4) if pop_val and q4 is not None else None
        if inund is not None:
            pi = prep(inund)
            r["pct_area_inund"] = round(geo.intersection(inund).area / geo.area, 4) if geo.area else None
            r["pct_pop_inund"] = round(sum(p.get("pop") or 0 for p in sel if pi.contains(Point(p["clng"], p["clat"]))) / r["pop"], 4) if r["pop"] else None
        cont = {a: 0 for a in anos}
        for t in tiros:
            if t.get("d") and pg.contains(Point(t["lng"], t["lat"])):
                cont[t["d"][:4]] = cont.get(t["d"][:4], 0) + 1
        r["tiros_por_ano"] = cont
        r["tiros_por_10mil_hab_ano"] = {a: round(c / r["pop"] * 10000, 1) if r["pop"] else None for a, c in cont.items()}
        out.append(r)
    cidade = {"nome": "Cidade do Rio de Janeiro", "pop": ref_censo.get("pop_cidade"),
              **{k: v for k, v in (ref_censo.get("media_ponderada_cidade") or {}).items()},
              "lst_dif": 0.0, "pct_pop_setores_quentes": 0.2}
    return {"territorios": out, "cidade": cidade,
            "nota": "Médias ponderadas por domicílios dos setores do Censo 2022 de cada bairro oficial do IBGE. "
                    "'Setores quentes' = os 20% de setores mais quentes da cidade (5º quintil da temperatura de superfície). "
                    "Para a cidade, essa fatia é 20% por definição (aproximadamente, pois a conta é por setores e não por pessoas). "
                    "Inundação: área do bairro dentro das manchas de suscetibilidade alta (CPRM) e moradores de setores cujo centro cai nelas. "
                    "Tiroteios: ocorrências do Fogo Cruzado dentro do contorno do bairro."}


def escrever_js(nome, var, obj):
    txt = f"// Gerado por scripts/09_montar_site.py em {date.today():%d/%m/%Y}. Não edite à mão.\nwindow.{var} = " \
          + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (DOCS / nome).write_text(txt, encoding="utf-8")
    print(f"  docs/data/{nome}: {len(txt) / 1024:.0f} KB")


def main():
    status = {}

    # --- setores + temperatura
    setores = ler_json(PROC / "setores_censo.geojson")
    if not setores:
        raise SystemExit("Rode antes: python scripts/01_censo_setores.py")
    temp = {r["CD_SETOR"]: r for r in ler_csv(PROC / "temperatura_setores.csv")}
    for f in setores["features"]:
        t = temp.get(f["properties"]["cd"])
        f["properties"]["lst"] = num(t["lst_c"]) if t else None
        f["properties"]["lst_dif"] = num(t["lst_dif_c"]) if t else None
    status["temperatura"] = "processada" if temp else "a levantar (rode scripts/02 no Colab)"
    escrever_js("setores.js", "ATLAS_SETORES", setores)

    # --- pontos
    pontos = []
    for r in ler_csv(ENT / "pontos.csv"):
        r["lat"], r["lng"] = num(r.get("lat")), num(r.get("lng"))
        pontos.append(r)

    # --- dados por escola (formato longo: id, campo, valor, status, fonte, observacao)
    por_escola = {}
    for r in ler_csv(ENT / "dados_escola.csv"):
        por_escola.setdefault(r["id"], {})[r["campo"]] = {
            "valor": num(r["valor"]), "status": r.get("status") or "", "fonte": r.get("fonte") or "",
            "obs": r.get("observacao") or ""}

    # --- tiroteios
    # A hora vem do texto original (data_raw). Conferido em 02/12/2026: a API já
    # entrega a hora de Brasília, apesar do "Z" no fim (ver topo do script 03).
    tiros = []
    for r in ler_csv(PROC / "tiroteios.csv"):
        lat, lng = num(r.get("lat")), num(r.get("lng"))
        if lat is None or lng is None:
            continue
        raw = (r.get("data_raw") or "").replace("Z", "")
        d_local = raw[:16] if len(raw) >= 16 else (r.get("data_local") or "")
        tiros.append({"d": d_local, "lat": lat, "lng": lng,
                      "pol": int(num(r.get("acao_policial")) or 0), "vit": int(num(r.get("n_vitimas")) or 0),
                      "b": r.get("bairro", ""), "m": r.get("motivo", "")})
    status["tiroteios"] = f"{len(tiros)} ocorrências na área de estudo" if tiros else "a levantar (rode scripts/03)"

    alag = []
    for r in ler_csv(ENT / "alagamentos.csv"):
        if num(r.get("lat")) is not None:
            alag.append({**r, "lat": num(r["lat"]), "lng": num(r["lng"])})
    status["alagamentos"] = f"{len(alag)} pontos" if alag else "a levantar (nenhuma base aberta de pontos carregada)"

    susc = ler_json(PROC / "suscetibilidade_cprm.geojson", {"type": "FeatureCollection", "features": []})
    status["suscetibilidade"] = (f"{len(susc['features'])} manchas de suscetibilidade alta (CPRM 2017)"
                                 if susc["features"] else "a levantar (rode scripts/04)")
    inep = montar_inep(ler_json(PROC / "inep_escolas.json", None))
    status["inep"] = f"{len(inep['escolas'])} escolas com indicadores INEP" if inep["escolas"] else "a levantar (rode scripts/05)"

    bairros_fc = ler_json(PROC / "bairros.geojson", {"type": "FeatureCollection", "features": []})
    ref_temp = ler_json(PROC / "temperatura_referencia.json", None)
    ref_censo = ler_json(PROC / "censo_referencia_cidade.json", {})
    justica = resumo_territorios(setores, bairros_fc, susc, tiros, ref_temp, ref_censo)
    # percentis da temperatura na cidade (para frases como "mais quente que 80% dos setores do Rio")
    difs = sorted(num(r["lst_dif_c"]) for r in temp.values() if num(r.get("lst_dif_c")) is not None)
    if ref_temp is not None and difs:
        ref_temp["percentis_dif"] = [round(difs[min(len(difs) - 1, int(i / 100 * len(difs)))], 2) for i in range(101)]

    atlas = {
        "gerado_em": date.today().isoformat(),
        "justica": justica,
        "suscetibilidade": susc,
        "inep": inep,
        "contexto_municipal": ler_json(ENT / "contexto_municipal.json", []),
        "chuva": ler_json(PROC / "chuva_estacoes.json", None),
        "pontos": pontos,
        "dados_escola": por_escola,
        "tiroteios": tiros,
        "tiroteios_meta": {"arquivo_existe": (PROC / "tiroteios.csv").exists()},
        "alagamentos": alag,
        "eventos": ler_csv(ENT / "eventos_projeto.csv"),
        "calendario": ler_csv(ENT / "calendario_letivo.csv"),
        "feriados": ler_csv(ENT / "feriados_sem_aula.csv"),
        "tiroteios_baixados_em": date.fromtimestamp((PROC / "tiroteios.csv").stat().st_mtime).isoformat() if (PROC / "tiroteios.csv").exists() else None,
        "fontes": ler_json(ENT / "fontes.json", []),
        "ref_censo": ref_censo,
        "ref_temp": ref_temp,
        "bairros": bairros_fc,
        "status": status,
    }
    escrever_js("atlas.js", "ATLAS", atlas)
    for k, v in status.items():
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
