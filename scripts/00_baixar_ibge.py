"""
00 - Baixar os arquivos oficiais do IBGE (Censo 2022) usados pelo atlas
======================================================================
Uso:  python scripts/00_baixar_ibge.py
Salva em dados/brutos/ibge/ (cerca de 160 MB). Só baixa o que ainda não existe.
"""
import urllib.request
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "dados" / "brutos" / "ibge"
DEST.mkdir(parents=True, exist_ok=True)
F = "https://ftp.ibge.gov.br/Censos/Censo_Demografico_2022/"
ARQUIVOS = {
    "RJ_setores_CD2022.zip": F + "Agregados_por_Setores_Censitarios/malha_com_atributos/setores/shp/UF/RJ/RJ_setores_CD2022.zip",
    "RJ_bairros_CD2022.zip": F + "Agregados_por_Setores_Censitarios/malha_com_atributos/bairros/shp/UF/RJ/RJ_bairros_CD2022.zip",
    "Agregados_por_setores_basico_BR_20260520.zip": F + "Agregados_por_Setores_Censitarios/Agregados_por_Setor_csv/Agregados_por_setores_basico_BR_20260520.zip",
    "Agregados_por_setores_cor_ou_raca_BR.zip": F + "Agregados_por_Setores_Censitarios/Agregados_por_Setor_csv/Agregados_por_setores_cor_ou_raca_BR.zip",
    "Agregados_por_setores_demografia_BR.zip": F + "Agregados_por_Setores_Censitarios/Agregados_por_Setor_csv/Agregados_por_setores_demografia_BR.zip",
    "Agregados_por_setores_renda_responsavel_BR_20260508_csv.zip": F + "Agregados_por_Setores_Censitarios_Rendimento_do_Responsavel/Agregados_por_setores_renda_responsavel_BR_20260508_csv.zip",
    "Agregados_por_setores_entorno_moradores_BR.zip": F + "Agregados_por_Setores_Censitarios_Caracteristicas_urbanisticas_do_entorno_dos_domicilios/Agregados_por_Setor_csv/Agregados_por_setores_entorno_moradores_BR.zip",
    "dic_agregados.xlsx": F + "Agregados_por_Setores_Censitarios/dicionario_de_dados_agregados_por_setores_censitarios_20261113.xlsx",
    "dicionario_de_dados_renda_responsavel_20260508.xlsx": F + "Agregados_por_Setores_Censitarios_Rendimento_do_Responsavel/dicionario_de_dados_renda_responsavel_20260508.xlsx",
    "Agregados_por_setores_parentesco_BR.zip": F + "Agregados_por_Setores_Censitarios/Agregados_por_Setor_csv/Agregados_por_setores_parentesco_BR.zip",
    "dicionarios_de_dados_entorno.zip": F + "Agregados_por_Setores_Censitarios_Caracteristicas_urbanisticas_do_entorno_dos_domicilios/dicionarios_de_dados_entorno.zip",
}
# Se o IBGE publicar versões novas (o nome do arquivo muda de data), atualize aqui e em 01_censo_setores.py.

for nome, url in ARQUIVOS.items():
    alvo = DEST / nome
    if alvo.exists() and alvo.stat().st_size > 0:
        print("já existe:", nome); continue
    print("baixando:", nome)
    urllib.request.urlretrieve(url, alvo)
print("Pronto ->", DEST)
