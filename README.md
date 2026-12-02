# Atlas de vulnerabilidade climática e socioambiental: escolas de Maré e Manguinhos (PEAT – Museu da Vida/Fiocruz)

**Autoria:** Caroline Januario (Instituto de Estudos Sociais e Políticos – IESP/UERJ)

### 🗺️ [Abrir o atlas interativo](https://carolinejanuario.github.io/atlas-mare-manguinhos/)

https://carolinejanuario.github.io/atlas-mare-manguinhos/

Atlas interativo (mapa e painel de análise) sobre a exposição a perigos climáticos e à violência armada e sobre a vulnerabilidade de **7 escolas públicas** e dos territórios em que estão: 4 na Maré e 3 em Manguinhos (Rio de Janeiro). As escolas participam de um projeto de educação ambiental e popularização da ciência.

| Território | Escolas |
|---|---|
| Maré | E.M. Escritor Bartolomeu Campos de Queirós · C.E. Bahia · CEJA Maré · CIEP 326 Professor César Pernetta |
| Manguinhos | E.M. Professora Maria de Cerqueira e Silva · C.E. Professor Clóvis Monteiro · CIEP Presidente Juscelino Kubitschek |

Pontos parceiros: Museu da Maré / CEASM e Museu da Vida (Fiocruz).

## O que o atlas mostra

- **Exposição:** calor de superfície, suscetibilidade a inundação, chuva forte e tiroteios no entorno de cada escola, sempre que possível **comparados com a cidade do Rio**.
- **Justiça climática:** quem mora em Maré e Manguinhos (cor ou raça, gênero, renda) e a que perigos está exposto, em comparação com os bairros vizinhos e com a cidade.
- **Índice de vulnerabilidade:** comparação entre as 7 escolas nas dimensões de exposição, sensibilidade e capacidade adaptativa, com um teste de robustez aos pesos.
- **Ficha por escola, Tiroteios e Contexto:** todos os números de cada escola, com fonte e escala (escola ou território).

## Método, em resumo

1. **Modelo conceitual:** risco = perigo × exposição × vulnerabilidade (IPCC). Os indicadores são organizados em **exposição**, **sensibilidade** e **capacidade adaptativa**.
2. **Entorno:** círculo em volta de cada escola (500 m para o Censo e o calor; 250 m para os tiroteios, o perímetro usado no relatório *Percursos Interrompidos*). Entram os setores censitários cujo centro cai no círculo, ponderados por domicílios.
3. **Calor:** temperatura de superfície (Landsat 8 e 9), mediana das imagens de verão de 2022/23 a 2025/26, média por setor e comparação com todos os setores da cidade.
4. **Chuva:** pluviômetros do Sistema Alerta Rio (33 estações, 2023 a 2026); a estação mais próxima de cada escola é comparada com a média da cidade.
5. **Inundação:** fração do entorno em manchas de suscetibilidade alta (CPRM/SGB, 2017).
6. **Tiroteios:** base do Instituto Fogo Cruzado (2023 até a data de atualização). Calculamos a porcentagem de **dias letivos** (calendário da rede de cada escola, sem feriados) com pelo menos um tiroteio a até 250 m entre 06h30 e 18h30. É um indicador de **risco de interrupção**, e não de dias sem aula.
7. **Escola:** indicadores do INEP (nível socioeconômico, complexidade de gestão, adequação e regularidade docente, distorção idade-série, abandono; IDEB só como contexto) e infraestrutura do Censo Escolar.
8. **Gênero e raça:** Censo 2022 por setor (mulheres, domicílios chefiados por mulheres, mulheres responsáveis sem cônjuge com filhos, mulheres pretas e pardas).
9. **Estatística:** só descritiva, porque n = 7. Usamos normalização min-max entre as escolas, médias por dimensão, índice com pesos iguais por padrão e 1.500 sorteios de pesos para testar a robustez do ranking. A correlação de Spearman aparece apenas como exploração.

A explicação completa, em linguagem simples, com as limitações e as fontes, está na aba **Método** do atlas.

## Principais limitações

- Temperatura de **superfície** não é temperatura do ar (o satélite passa por volta das 9h50).
- A chuva é medida em estações a 2,6–4,8 km das escolas, e não nas escolas.
- Suscetibilidade a inundação é propensão do terreno, e não registro de evento.
- Tiroteios registrados podem não incluir todos os casos.
- Com 7 escolas, qualquer padrão pode ser coincidência: o atlas descreve e compara, mas não prova causa.

## Fontes principais

IBGE (Censo Demográfico 2022, agregados por setor censitário e malhas) · USGS/NASA Landsat 8-9 via Microsoft Planetary Computer · Instituto Fogo Cruzado (API e relatórios *Educação Sob Cerco* e *Percursos Interrompidos*, com GENI-UFF, CERES e apoio do UNICEF) · CPRM/Serviço Geológico do Brasil · Sistema Alerta Rio (Prefeitura do Rio) · INEP (indicadores educacionais e IDEB) · Censo Escolar (via escol.as) · Prefeitura do Rio (SME) e SEEDUC-RJ (localização das escolas e calendários escolares) · AdaptaBrasil MCTI · OpenStreetMap / OpenFreeMap.

A lista completa, com títulos, anos e links, está na aba Método.

**Referência de estilo:** o atlas dialoga com o *Atlas Interativo de Desigualdade Térmica*, de Frederico A. de Gomes Filho (IESP-UERJ). Nenhum código ou dado processado desse trabalho foi reutilizado.

## Como abrir

O site fica na pasta `docs/`. Abra `docs/index.html` no navegador (é preciso estar conectado à internet para carregar o mapa de fundo) ou acesse a versão publicada no GitHub Pages.

## Reprodutibilidade

A pasta `scripts/` traz as etapas de preparação dos dados, numeradas na ordem de execução: Censo, temperatura, tiroteios, suscetibilidade, indicadores educacionais, chuva e montagem do site. Os dados de entrada editáveis (escolas, calendários, eventos e fontes) ficam em `dados/entrada/`.
