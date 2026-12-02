"""
03 - Tiroteios registrados pelo Instituto Fogo Cruzado (API aberta v2)
======================================================================

Pode rodar no seu computador (só usa bibliotecas "puras": httpx) ou no Colab.

SUAS CREDENCIAIS NUNCA FICAM GRAVADAS EM ARQUIVO. Antes de rodar, no PowerShell:
    $env:FOGO_EMAIL = "seu-email-cadastrado"
    $env:FOGO_SENHA = Read-Host "Senha do Fogo Cruzado"      # digita sem aparecer no histórico
    python scripts/03_fogo_cruzado.py
(No Colab: use "Secrets" (ícone de chave) com os nomes FOGO_EMAIL e FOGO_SENHA.)

O que o script faz:
1. Faz login na API (https://api-service.fogocruzado.org.br/api/v2).
2. Descobre os códigos do estado e da cidade do Rio de Janeiro.
3. Baixa, mês a mês, todas as ocorrências de tiroteio de jan/2023 até hoje.
4. Guarda só as que caem na caixa da área de estudo
   (lat -22.93 a -22.82; lng -43.30 a -43.18).
A contagem por raio de cada escola é feita depois (script 09 e no próprio
atlas), porque assim ela se atualiza quando você mexe numa coordenada.

Documentação da API: https://api.fogocruzado.org.br/docs

FUSO HORÁRIO: a documentação diz que as datas estão no horário de Brasília,
mas o texto termina em "Z" (que normalmente quer dizer UTC). Conferido em
02/12/2026 com os dados baixados: a hora JÁ É a de Brasília (o "Z" é enganoso).
Evidências: (1) a operação policial na Maré de 26/09/2025 aparece às 08h29 e
09h24, coerente com "intenso tiroteio pela manhã"; (2) o pico de registros é
às 06h, horário típico de início de operações (em UTC seria 03h, implausível);
(3) a consulta com data inicial 01/01/2023 devolve um registro "00:09Z" desse
dia, o que só faz sentido se a hora for local.
    FC_FUSO=local -> usa a hora como está   [padrão]
    FC_FUSO=utc   -> converte de UTC para Brasília (-3h)

Saída: dados/processados/tiroteios.csv
"""
import csv
import os
import sys
import time
from datetime import date, datetime, timedelta, timezone

import httpx

BASE = "https://api-service.fogocruzado.org.br/api/v2"
INICIO = date(2023, 1, 1)
LAT_MIN, LAT_MAX = -22.93, -22.82
LNG_MIN, LNG_MAX = -43.30, -43.18
TAKE = 500
SAIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "dados", "processados", "tiroteios.csv")
BRT = timezone(timedelta(hours=-3))


class Api:
    def __init__(self):
        self.email = os.environ.get("FOGO_EMAIL")
        self.senha = os.environ.get("FOGO_SENHA")
        if not self.email or not self.senha:
            sys.exit("Defina FOGO_EMAIL e FOGO_SENHA como variáveis de ambiente (ver o topo do script).")
        self.cli = httpx.Client(timeout=90)
        self.token = None
        self.login()

    def login(self):
        r = self.cli.post(f"{BASE}/auth/login", json={"email": self.email, "password": self.senha})
        r.raise_for_status()
        self.token = r.json()["data"]["accessToken"]
        self.quando = time.time()

    def get(self, caminho, params=None):
        if time.time() - self.quando > 3000:  # token dura ~1h; renova antes
            self.login()
        for tentativa in range(4):
            r = self.cli.get(f"{BASE}{caminho}", params=params,
                             headers={"Authorization": f"Bearer {self.token}"})
            if r.status_code == 401:
                self.login(); continue
            if r.status_code in (429, 500, 502, 503, 504):
                time.sleep(5 * (tentativa + 1)); continue
            r.raise_for_status()
            return r
        r.raise_for_status()


def achar(lista, nome):
    for x in lista:
        if x.get("name", "").strip().lower() == nome.lower():
            return x["id"]
    sys.exit(f"Não achei '{nome}' na API. Nomes disponíveis: {[x.get('name') for x in lista][:30]}")


def data_local(raw):
    if not raw:
        return ""
    d = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    if os.environ.get("FC_FUSO", "local") == "utc" and d.tzinfo is not None:
        d = d.astimezone(BRT)
    return d.replace(tzinfo=None).isoformat(timespec="minutes")


def meses(inicio, fim):
    d = inicio
    while d <= fim:
        prox = (d.replace(day=28) + timedelta(days=4)).replace(day=1)
        yield d, min(prox - timedelta(days=1), fim)
        d = prox


def main():
    api = Api()
    estados = api.get("/states").json()["data"]
    id_estado = achar(estados, "Rio de Janeiro")
    cidades = api.get("/cities", {"stateId": id_estado}).json()["data"]
    id_cidade = achar(cidades, "Rio de Janeiro")
    print("estado:", id_estado, "| cidade:", id_cidade)

    linhas, total_api = [], 0
    for ini, fim in meses(INICIO, date.today()):
        pagina = 1
        while True:
            r = api.get("/occurrences", {"idState": id_estado, "idCities": id_cidade,
                                         "initialdate": ini.isoformat(), "finaldate": fim.isoformat(),
                                         "page": pagina, "take": TAKE, "order": "ASC"})
            js = r.json()
            dados = js.get("data") or []
            total_api += len(dados)
            for o in dados:
                try:
                    lat, lng = float(o["latitude"]), float(o["longitude"])
                except (TypeError, ValueError, KeyError):
                    continue
                if not (LAT_MIN <= lat <= LAT_MAX and LNG_MIN <= lng <= LNG_MAX):
                    continue
                ctx = o.get("contextInfo") or {}
                linhas.append({
                    "id": o.get("id"),
                    "data_raw": o.get("date"),
                    "data_local": data_local(o.get("date")),
                    "lat": lat, "lng": lng,
                    "acao_policial": int(bool(o.get("policeAction"))),
                    "agentes_presentes": int(bool(o.get("agentPresence"))),
                    "n_vitimas": len(o.get("victims") or []),
                    "bairro": (o.get("neighborhood") or {}).get("name", ""),
                    "motivo": ((ctx.get("mainReason") or {}).get("name", "")),
                })
            meta = js.get("pageMeta") or {}
            if not meta.get("hasNextPage"):
                break
            pagina += 1
        print(f"{ini:%Y-%m}: acumulado {len(linhas)} na área de estudo ({total_api} no Rio)")

    os.makedirs(os.path.dirname(SAIDA), exist_ok=True)
    with open(SAIDA, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(linhas[0].keys()) if linhas else ["id"])
        w.writeheader(); w.writerows(linhas)
    ultima = r.headers.get("X-Last-Update", "") if linhas else ""
    print(f"Pronto: {len(linhas)} tiroteios na área de estudo -> {os.path.abspath(SAIDA)}")
    print(f"Base do Fogo Cruzado atualizada em: {ultima or '(não informado)'}; baixado em {date.today():%d/%m/%Y}")
    if linhas:
        print("Exemplo para conferir o fuso:", linhas[0]["data_raw"], "->", linhas[0]["data_local"])


if __name__ == "__main__":
    main()
