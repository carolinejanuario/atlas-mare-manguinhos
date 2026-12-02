"""
06 - Chuva medida pelos pluviômetros do Sistema Alerta Rio (Prefeitura do Rio)
=============================================================================

O que faz, em linguagem simples:
1. Baixa (do site oficial do Alerta Rio) os registros de chuva a cada 5 minutos
   das estações mais próximas de Maré e Manguinhos, de 2023 até hoje (2026).
2. Para cada estação e ano, calcula:
   - chuva total no ano (mm);
   - dias com chuva de 50 mm ou mais (chuva diária muito forte);
   - dias com chuva FORTE em 1 hora (mais de 25 mm em uma hora — escala do Alerta Rio);
   - a maior chuva em 1 hora e em 24 horas, com a data;
   - quanto dos registros veio válido (cobertura).
3. Mostra a chuva nos dias em que eventos do projeto foram cancelados.

ATENÇÃO (limitação que vai para o atlas):
- Nenhum pluviômetro fica DENTRO de Maré ou Manguinhos. As estações mais
  próximas ficam a 2,6–4,8 km das escolas (Penha, São Cristóvão, Grande Méier).
  O valor é da ESTAÇÃO, não da escola: serve como CONTEXTO do perigo, não para
  diferenciar as escolas (por isso fica fora do índice).
- 2026 está incompleto (até a data do download).

Fonte: Sistema Alerta Rio – Dados Pluviométricos
       https://alertario.rio.rj.gov.br/download/dados-pluviometricos/
       (formulário em http://websempre.rio.rj.gov.br/dados/pluviometricos/plv/)
Coordenadas das estações: Prefeitura do Rio, camada "Estações Alerta Rio"
       https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Geotecnia/Estacoes_AlertaRio/MapServer/0

Saída: dados/processados/chuva_estacoes.json
Uso:   python scripts/06_chuva_alertario.py
"""
import datetime as dt
import http.cookiejar
import io
import json
import re
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
BRUTOS = RAIZ / "dados" / "brutos" / "alertario"
BRUTOS.mkdir(parents=True, exist_ok=True)
SAIDA = RAIZ / "dados" / "processados" / "chuva_estacoes.json"
FORM = "http://websempre.rio.rj.gov.br/dados/pluviometricos/plv/"
CAMADA = ("https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Geotecnia/Estacoes_AlertaRio/MapServer/0/query"
          "?where=1%3D1&outFields=*&returnGeometry=true&outSR=4326&f=json")
ESTACOES = list(range(1, 34))          # as 33 estações da cidade (as mais próximas das escolas: 9 Penha, 32 São Cristóvão, 23 Grande Méier)
ANOS = [2023, 2024, 2025, 2026]
LIMIAR_DIA = 50.0                      # mm em 24 h
LIMIAR_HORA = 25.0                     # mm em 1 h ("chuva forte" na escala horária do Alerta Rio)


def abrir():
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    op.addheaders = [("User-Agent", "Mozilla/5.0 (atlas-escolas)")]
    return op


def baixar(op, est, ano):
    alvo = BRUTOS / f"est{est:02d}_{ano}.zip"
    hoje = dt.date.today()
    # o ano corrente é baixado de novo a cada execução (ainda está crescendo)
    if alvo.exists() and alvo.stat().st_size > 0 and ano < hoje.year:
        return alvo
    html = op.open(FORM, timeout=60).read().decode("utf-8", "replace")
    tok = re.search(r"name='csrfmiddlewaretoken' value='([^']+)'", html).group(1)
    corpo = urllib.parse.urlencode({"csrfmiddlewaretoken": tok, f"{est}-check": "on", f"{est}-choice": str(ano)}).encode()
    r = op.open(urllib.request.Request(FORM, data=corpo, headers={"Referer": FORM}), timeout=300)
    alvo.write_bytes(r.read())
    return alvo


def num(x):
    try:
        return float(x)
    except ValueError:
        return None


def ler(zip_path):
    """Lê todos os meses. Devolve o nome da estação e uma lista de
    (datetime, mm_no_intervalo, minutos_do_intervalo, mm_1h, mm_24h).
    O formato mudou com o tempo: arquivos antigos têm registros a cada 15 min
    (colunas '15 min, 01 h, 04 h, 24 h, 96 h'); os novos, a cada 5 min
    ('05 min, 10 min, 15 min, 01 h, ...'). Lemos o cabeçalho de cada arquivo."""
    nome, regs = None, []
    with zipfile.ZipFile(zip_path) as z:
        for n in sorted(z.namelist()):
            txt = z.read(n).decode("latin-1")
            m = re.search(r"Estação:\s*(.+)", txt)
            if m:
                nome = m.group(1).strip()
            cols = None
            for linha in txt.splitlines():
                if linha.strip().startswith("Dia"):
                    # ex.: "Dia Hora HBV 05 min 10 min 15 min 01 h 04 h 24 h 96 h"
                    cols = re.findall(r"(\d\d)\s*(min|h)", linha)
                    cols = [f"{a} {b}" for a, b in cols]
                    continue
                p = linha.split()
                if not cols or len(p) < 2 + len(cols) or not re.match(r"\d\d/\d\d/\d{4}$", p[0]):
                    continue
                try:
                    quando = dt.datetime.strptime(p[0] + " " + p[1], "%d/%m/%Y %H:%M:%S")
                except ValueError:
                    continue
                vals = dict(zip(cols, p[-len(cols):]))   # valores sempre à direita (HBV pode vir vazio)
                base = "05 min" if "05 min" in vals else "15 min"
                regs.append((quando, num(vals.get(base, "")), 5 if base == "05 min" else 15,
                             num(vals.get("01 h", "")), num(vals.get("24 h", ""))))
    return nome, regs


def resumir(regs, ano):
    dias, max1h, max24, minutos_validos = {}, (None, None), (None, None), 0
    for quando, v, intervalo, v1h, v24 in regs:
        if quando.year != ano:
            continue
        if v is not None:
            minutos_validos += intervalo
            dias.setdefault(quando.date(), [0.0, 0.0])[0] += v
        if v1h is not None:
            d = dias.setdefault(quando.date(), [0.0, 0.0])
            d[1] = max(d[1], v1h)
            if max1h[0] is None or v1h > max1h[0]:
                max1h = (v1h, quando)
        if v24 is not None and (max24[0] is None or v24 > max24[0]):
            max24 = (v24, quando)
    fim = min(dt.date(ano, 12, 31), dt.date.today())
    esperados = ((fim - dt.date(ano, 1, 1)).days + 1) * 1440  # minutos no período
    return {
        "ano": ano, "ate": fim.isoformat(),
        "total_mm": round(sum(d[0] for d in dias.values()), 1),
        "dias_chuva_50mm": sum(1 for d in dias.values() if d[0] >= LIMIAR_DIA),
        "dias_chuva_forte_1h": sum(1 for d in dias.values() if d[1] > LIMIAR_HORA),
        "max_1h_mm": max1h[0], "max_1h_quando": max1h[1].strftime("%d/%m/%Y %H:%M") if max1h[1] else None,
        "max_24h_mm": max24[0], "max_24h_quando": max24[1].strftime("%d/%m/%Y %H:%M") if max24[1] else None,
        "cobertura": round(minutos_validos / esperados, 3) if esperados else None,
    }, dias


def main():
    camada = json.load(urllib.request.urlopen(CAMADA, timeout=60))
    coords = {int(f["attributes"]["cod"]): (f["attributes"]["est"], f["geometry"]["y"], f["geometry"]["x"]) for f in camada["features"]}
    eventos = []
    ev_csv = RAIZ / "dados" / "entrada" / "eventos_projeto.csv"
    if ev_csv.exists():
        import csv
        eventos = [r["data"] for r in csv.DictReader(open(ev_csv, encoding="utf-8-sig"))]
    op = abrir()
    saida = {"fonte": "Sistema Alerta Rio (Prefeitura do Rio) – Dados Pluviométricos",
             "link": "https://alertario.rio.rj.gov.br/download/dados-pluviometricos/",
             "baixado_em": dt.date.today().isoformat(),
             "limiares": {"dia_mm": LIMIAR_DIA, "hora_mm": LIMIAR_HORA}, "estacoes": []}
    for est in ESTACOES:
        nome_c, lat, lng = coords.get(est, (None, None, None))
        e = {"cod": est, "nome": nome_c, "lat": lat, "lng": lng, "anos": [], "eventos": {}}
        for ano in ANOS:
            try:
                nome, regs = ler(baixar(op, est, ano))
            except Exception as ex:
                print(f"  estação {est} {ano}: ERRO {ex}")
                continue
            e["nome"] = e["nome"] or nome
            res, dias = resumir(regs, ano)
            e["anos"].append(res)
            for data in eventos:
                d = dt.date.fromisoformat(data)
                if d.year == ano:
                    e["eventos"][data] = round(dias.get(d, [None])[0], 1) if d in dias else None
            print(f"  {e['nome']} {ano}: {res['total_mm']} mm; {res['dias_chuva_50mm']} dias >=50 mm; "
                  f"{res['dias_chuva_forte_1h']} dias >25 mm/h; máx 1h {res['max_1h_mm']} mm; cobertura {res['cobertura']}")
        saida["estacoes"].append(e)
    SAIDA.write_text(json.dumps(saida, ensure_ascii=False, indent=1), encoding="utf-8")
    print("Pronto ->", SAIDA)


if __name__ == "__main__":
    main()
