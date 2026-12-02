"""
05 - Indicadores educacionais do INEP por escola
================================================

O que faz: baixa (se ainda não existirem) as planilhas NACIONAIS do INEP com
indicadores por escola e guarda só as linhas das escolas do projeto
(pelo código INEP de dados/entrada/pontos.csv).

Indicadores (todos oficiais, por ESCOLA — não por território):
  INSE 2023  Nível socioeconômico dos alunos (Saeb 2023)
  IDEB 2025  Índice de Desenvolvimento da Educação Básica (anos iniciais, finais, médio)
  ICG 2025   Complexidade de gestão da escola (porte, turnos, etapas, modalidades)
  AFD 2025   Adequação da formação docente (% de aulas com professor formado na área)
  IRD 2025   Regularidade do corpo docente (estabilidade dos professores na escola)
  TDI 2025   Taxa de distorção idade-série
  Rendimento 2025  Taxas de aprovação, reprovação e ABANDONO

Por que entram num atlas de vulnerabilidade climática? Porque medem a
CAPACIDADE da escola de se adaptar e se recuperar de um choque (calor,
alagamento, tiroteio): equipe estável e formada, gestão menos sobrecarregada,
alunos com mais recursos em casa. São os mesmos indicadores usados pelo
FUNDEB (condicionalidades do VAAR) para olhar desigualdade entre escolas.

Saída: dados/processados/inep_escolas.json  (todas as colunas das 6 escolas, por arquivo)
Uso:   python scripts/05_inep_escolas.py
Só usa bibliotecas "puras" (openpyxl), roda no seu computador.
"""
import csv
import io
import json
import urllib.request
import zipfile
from pathlib import Path

import openpyxl

RAIZ = Path(__file__).resolve().parents[1]
BRUTOS = RAIZ / "dados" / "brutos" / "inep"
BRUTOS.mkdir(parents=True, exist_ok=True)
SAIDA = RAIZ / "dados" / "processados" / "inep_escolas.json"

IE = "https://download.inep.gov.br/informacoes_estatisticas/indicadores_educacionais"
ARQUIVOS = {
    "INSE_2023": f"{IE}/2023/nivel_socioeconomico/INSE_2023_escolas.xlsx",
    "ICG_2025": f"{IE}/2025/ICG_2025_ESCOLAS.zip",
    "AFD_2025": f"{IE}/2025/AFD_2025_ESCOLAS.zip",
    "IRD_2025": f"{IE}/2025/IRD_2025_ESCOLAS.zip",
    "TDI_2025": f"{IE}/2025/TDI_2025_ESCOLAS.zip",
    "RENDIMENTO_2025": f"{IE}/2025/tx_rend_escolas_2025.zip",
    "IDEB_2025_AI": "https://download.inep.gov.br/ideb/resultados/divulgacao_anos_iniciais_escolas_2025.zip",
    "IDEB_2025_AF": "https://download.inep.gov.br/ideb/resultados/divulgacao_anos_finais_escolas_2025.zip",
    "IDEB_2025_EM": "https://download.inep.gov.br/ideb/resultados/divulgacao_ensino_medio_escolas_2025.zip",
}
CHAVES_COD = ("CO_ENTIDADE", "ID_ESCOLA", "CODIGO DA ESCOLA", "CÓDIGO DA ESCOLA", "COD_ESCOLA")


def codigos_projeto():
    with open(RAIZ / "dados" / "entrada" / "pontos.csv", encoding="utf-8-sig") as f:
        return {r["inep"].strip(): r["id"] for r in csv.DictReader(f) if r.get("inep", "").strip()}


def baixar(nome, url):
    alvo = BRUTOS / url.rsplit("/", 1)[1]
    if not alvo.exists() or alvo.stat().st_size == 0:
        print("  baixando", alvo.name)
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=900) as r, open(alvo, "wb") as f:
            while True:
                b = r.read(1 << 20)
                if not b:
                    break
                f.write(b)
    return alvo


def linhas_planilha(caminho):
    """Gera (nome_da_aba, lista_de_células) de xlsx/csv, dentro ou fora de zip."""
    def de_xlsx(fobj, rotulo):
        wb = openpyxl.load_workbook(fobj, read_only=True, data_only=True)
        for ws in wb.worksheets:
            for row in ws.iter_rows(values_only=True):
                yield f"{rotulo}:{ws.title}", ["" if c is None else str(c).strip() for c in row]

    def de_csv(texto, rotulo):
        amostra = texto.read(4096); texto.seek(0)
        sep = ";" if amostra.count(";") > amostra.count(",") else ","
        for row in csv.reader(texto, delimiter=sep):
            yield rotulo, [c.strip() for c in row]

    if caminho.suffix.lower() == ".xlsx":
        yield from de_xlsx(caminho, caminho.name)
        return
    with zipfile.ZipFile(caminho) as zf:
        for n in zf.namelist():
            low = n.lower()
            if low.endswith(".xlsx"):
                yield from de_xlsx(io.BytesIO(zf.read(n)), n)
            elif low.endswith(".csv"):
                with zf.open(n) as f:
                    yield from de_csv(io.TextIOWrapper(f, encoding="latin-1", newline=""), n)


def eh_codigo(x):
    x = x.split(".")[0]
    return x.isdigit() and len(x) == 8


def extrair(caminho, cods):
    """Acha a linha de cabeçalho (a que tem a coluna do código da escola), junta as
    linhas de subcabeçalho logo abaixo (planilhas do INEP têm 2-3 níveis, ex.:
    'Taxa de Abandono' > 'Ensino Fundamental' > 'Total') e guarda as linhas das escolas."""
    aba_cab, topo, subs, i_cod, achados, cab_final = None, None, [], None, {}, None

    def montar():
        cols, ultimo = [], ""
        for j, t in enumerate(topo):
            ultimo = t or ultimo
            partes = [ultimo] + [s[j] for s in subs if j < len(s) and s[j]]
            # o subcabeçalho também é "preenchido para a direita" dentro do mesmo topo
            cols.append(" | ".join(dict.fromkeys(p for p in partes if p)) or f"col{j}")
        # nomes repetidos ganham sufixo para não se sobrescreverem
        vistos = {}
        for j, c in enumerate(cols):
            vistos[c] = vistos.get(c, 0) + 1
            if vistos[c] > 1:
                cols[j] = f"{c} #{vistos[c]}"
        return cols

    for aba, cel in linhas_planilha(caminho):
        up = [c.upper() for c in cel]
        if aba_cab != aba:
            hit = [k for k, c in enumerate(up) if c in CHAVES_COD]
            if hit:
                aba_cab, topo, subs, i_cod, cab_final = aba, cel, [], hit[0], None
            continue
        if i_cod is None or i_cod >= len(cel):
            continue
        if not eh_codigo(cel[i_cod]):
            if cab_final is None and any(cel):
                # preenche subcabeçalhos vazios com o valor à esquerda (células mescladas)
                linha, ult = [], ""
                for j, c in enumerate(cel):
                    if c:
                        ult = c
                    linha.append(c or (ult if j > i_cod else ""))
                subs.append(linha)
            continue
        if cab_final is None:
            cab_final = montar()
        cod = cel[i_cod].split(".")[0]
        if cod in cods:
            achados.setdefault(cods[cod], []).append(dict(zip(cab_final, cel)))
    return {"cabecalho": cab_final, "escolas": achados}


def main():
    import sys
    so = set(sys.argv[1:])  # opcional: só alguns arquivos, ex.: python 05_inep_escolas.py AFD_2025 TDI_2025
    cods = codigos_projeto()
    print("Escolas do projeto:", cods)
    resultado = {"_fonte": "INEP – indicadores educacionais por escola (download.inep.gov.br)", "_codigos": cods}
    if so and SAIDA.exists():
        resultado = json.loads(SAIDA.read_text(encoding="utf-8"))
    for nome, url in ARQUIVOS.items():
        if so and nome not in so:
            continue
        try:
            caminho = baixar(nome, url)
            r = extrair(caminho, cods)
            r["url"] = url
            resultado[nome] = r
            print(f"{nome}: {len(r['escolas'])} escolas encontradas -> {sorted(r['escolas'])}")
        except Exception as e:  # registra e segue: um arquivo com problema não derruba os outros
            resultado[nome] = {"url": url, "erro": str(e), "escolas": {}}
            print(f"{nome}: ERRO {e}")
    SAIDA.write_text(json.dumps(resultado, ensure_ascii=False, indent=1), encoding="utf-8")
    print("Pronto ->", SAIDA)


if __name__ == "__main__":
    main()
