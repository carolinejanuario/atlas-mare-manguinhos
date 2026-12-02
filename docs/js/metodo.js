/* Texto da aba "Método", em linguagem simples. */
window.ATLAS_METODO = `
<div class="metodo">
<h2>Como este atlas foi feito, e o que ele não diz</h2>
<p class="sub">Tudo aqui é <b>estatística descritiva</b>: descrevemos e comparamos as 7 escolas do projeto (4 na Maré e 3 em Manguinhos) e o território em volta delas. Não há testes de hipótese nem regressão, porque com 7 casos eles não seriam confiáveis.</p>

<h3>1. A ideia: risco = perigo × exposição × vulnerabilidade</h3>
<p>Seguimos o modelo conceitual do IPCC. Um <b>perigo</b> (calor extremo, chuva forte, inundação, tiroteio) vira <b>risco</b> para a escola conforme ela está <b>exposta</b> a ele e conforme as pessoas e a estrutura dela são mais ou menos <b>vulneráveis</b>. Os indicadores estão organizados em três dimensões:</p>
<ul>
<li><b style="color:var(--E)">Exposição</b>: quanto os perigos chegam até a escola. Entram o calor da superfície, a área do entorno com <b>suscetibilidade alta a inundação e a deslizamento</b>, os tiroteios e a porcentagem de dias letivos com tiroteio.</li>
<li><b style="color:var(--S)">Sensibilidade</b>: quem está ali e quanto pode ser afetado. No território: renda, idosos, crianças pequenas e <b>domicílios chefiados por mulheres sem cônjuge com filhos</b>. Na escola: turno da noite, nível socioeconômico dos alunos (INSE), abandono e distorção idade-série.</li>
<li><b style="color:var(--C)">Capacidade adaptativa (falta de)</b>: o que ajuda a enfrentar o perigo e a se recuperar dele. Entram árvores, quadra coberta, área verde, parceiro do projeto por perto e, do INEP, a complexidade de gestão (ICG), a formação adequada dos professores (AFD) e a estabilidade da equipe (IRD). A nota é alta quando a escola tem <i>menos</i> desses recursos, para que nota alta sempre signifique "mais vulnerável".</li>
</ul>
<p><b>Por que indicadores educacionais num atlas climático?</b> Adaptação e mitigação dependem de quem está na escola e de como ela funciona. Uma escola com equipe instável, gestão sobrecarregada e alunos de famílias com menos recursos tem mais dificuldade para manter as aulas e cuidar dos alunos depois de um calor extremo, de uma inundação ou de um tiroteio. São os indicadores que o INEP publica por escola e que o FUNDEB usa para olhar desigualdade entre escolas. O <b>IDEB</b> aparece na Ficha, mas <b>fica fora do índice</b>: mede o resultado de aprendizagem, uma possível <i>consequência</i> da vulnerabilidade, e não se compara entre etapas diferentes.</p>
<p class="mini">Atenção às escalas. Os indicadores do INEP são <b>da escola</b>. Os do Censo, da CPRM e da temperatura são do <b>território em volta</b>. A chuva é da <b>estação pluviométrica</b> mais próxima. O AdaptaBrasil é do <b>município inteiro</b> e aparece só como contexto.</p>

<h3>2. O entorno de cada escola (o "raio")</h3>
<p>Para o Censo e o calor, desenhamos um círculo em volta da escola (padrão: 500 m). Entram os <b>setores censitários cujo centro cai dentro do círculo</b>, e cada setor pesa pelo número de domicílios. Para os tiroteios, o padrão é <b>250 m</b>, o perímetro usado no relatório <i>Percursos Interrompidos</i>. O raio pode ser trocado no topo da página (250 m, 300 m, 500 m ou 1 km).</p>

<h3>3. Calor, chuva e inundação comparados com a cidade</h3>
<ul>
<li><b>Calor</b>: temperatura de superfície (satélites Landsat 8 e 9, manhãs dos verões de 2022/23 a 2025/26, 25 imagens). Para cada ponto de 30 m, tiramos a mediana das imagens sem nuvem; depois, a média por setor censitário. Cada escola é comparada com <b>todos os setores do Rio</b>, como em "mais quente que 80% dos setores da cidade".</li>
<li><b>Chuva forte</b>: dias por ano com mais de 25 mm em 1 hora e com 50 mm ou mais em 24 horas, nos pluviômetros do Sistema Alerta Rio (2023 a 2026). A estação mais próxima de cada escola é comparada com a <b>média das 33 estações da cidade</b>, considerando só anos completos e com pelo menos 90% dos registros.</li>
<li><b>Inundação</b>: parte do entorno dentro das manchas de <b>suscetibilidade alta</b> das cartas da CPRM/Serviço Geológico do Brasil (2017), calculada por uma grade regular de pontos dentro do círculo.</li>
</ul>
<p class="mini">Os níveis (BAIXO, MÉDIO, ALTO) da aba Exposição são só uma ajuda de leitura, e as regras de cada um estão escritas na própria aba.</p>

<h3>4. Dias letivos com tiroteio (risco de aula interrompida)</h3>
<p>Não existe dado aberto sobre os dias em que cada escola deixou de funcionar. Por isso o atlas mede outra coisa, e diz isso com clareza: a <b>porcentagem dos dias letivos em que houve pelo menos um tiroteio a até 250 m da escola, entre 06h30 e 18h30</b>, de 01/01/2023 até a data de atualização dos dados (base do Instituto Fogo Cruzado). É o <b>risco de interrupção</b>, e não o número de dias sem aula.</p>
<p class="mini">Cada escola usa o calendário da <b>sua rede</b> (municipal ou estadual). Contam só os dias úteis dentro do período letivo, sem feriados e pontos facultativos. Calendários da SME-Rio: oficiais para 2023, 2025 e 2026; aproximado para 2024. Rede estadual: aproximado para 2023 a 2025 (com base no calendário municipal) e fonte secundária para 2026. A origem do calendário aparece em cada célula da aba Tiroteios. O horário de 06h30 a 18h30 vem do relatório <i>Percursos Interrompidos</i>, que mede interrupções de transporte. Aqui o mesmo recorte é aplicado aos tiroteios.</p>

<h3>5. Deixar tudo na mesma régua (normalização min-max)</h3>
<p>Para cada indicador, a escola com o menor valor recebe 0 e a com o maior recebe 1, e as outras ficam proporcionalmente no meio. Quando um valor alto significa <i>menos</i> vulnerabilidade (renda, árvores, quadra coberta), a régua é invertida. 0 e 1 são <b>relativos às 7 escolas</b>: "0" quer dizer "a menos exposta deste grupo", e não "sem problema".</p>
<p class="mini">Ficam fora do índice: indicadores sem dado para alguma escola (por exemplo, abandono e distorção não se aplicam ao CEJA, de EJA), indicadores iguais para todas as escolas e o INSE, porque as escolas ficam a menos de meio nível de distância na escala de 1 a 8 e a régua exageraria uma diferença mínima. Todos continuam visíveis na Ficha e na tabela do Índice.</p>

<h3>6. Índice e teste de robustez</h3>
<p>A nota de cada dimensão é a média dos seus indicadores, e o índice é a média das três dimensões, com pesos iguais por padrão (ajustáveis na aba Índice). Para saber se a ordem das escolas depende dos pesos, sorteamos <b>1.500 combinações de pesos</b> e recalculamos o ranking a cada vez. A faixa mostrada é onde cada escola ficou em <b>90% dos sorteios</b>: faixa estreita indica posição firme, e faixa larga indica que a posição não deve ser destacada.</p>

<h3>7. Exposição múltipla</h3>
<p>Conta quantos perigos medidos atingem a escola ao mesmo tempo: <b>calor</b> (entorno acima da mediana da cidade), <b>violência armada</b> (ao menos 1 tiroteio no raio) e <b>inundação</b> (parte do raio em mancha de suscetibilidade alta). O próprio projeto viveu essa sobreposição: a aula magna foi cancelada uma vez por uma operação policial com tiroteio (26/09/2025) e outra por alertas severos de vento e chuva, quando a Prefeitura e o Estado suspenderam as aulas (07/08/2026).</p>

<h3>8. Justiça climática e gênero</h3>
<p>A aba Justiça climática compara Maré e Manguinhos (bairros oficiais do IBGE) com os bairros vizinhos e com a cidade: quem mora ali (cor ou raça, gênero, renda) e a que perigos está exposto. Os indicadores de gênero vêm do Censo 2022: mulheres, domicílios chefiados por mulheres, mulheres pretas e pardas e domicílios em que a mulher é responsável, sem cônjuge e com filhos. Este último entra no índice porque, em emergências, o cuidado das crianças recai sobre essas mulheres.</p>

<h3>9. Correlação de Spearman (só exploratória)</h3>
<p>Mostra se duas listas tendem a "subir juntas" na ordem das escolas. Com 7 escolas, uma única escola muda tudo: serve para levantar perguntas, nunca como prova.</p>

<h3>Limitações</h3>
<ul>
<li><b>Temperatura de superfície não é temperatura do ar.</b> O satélite mede o calor do chão e dos telhados por volta das 9h50, em dias de verão sem nuvem.</li>
<li><b>Chuva é da estação, não da escola.</b> Nenhum pluviômetro fica dentro de Maré ou Manguinhos; as estações mais próximas estão a 2,6–4,8 km. Alerta também não é o mesmo que chuva: em 07/08/2026 houve alertas severos, mas quase não choveu nas estações próximas.</li>
<li><b>Suscetibilidade não é evento.</b> A carta da CPRM mostra a propensão do terreno e não considera obras de drenagem.</li>
<li><b>O raio é uma aproximação.</b> O setor entra inteiro se o seu centro está no círculo.</li>
<li><b>Renda no raio</b> é a média, ponderada por domicílios, das medianas dos setores, e não a mediana exata da área.</li>
<li><b>Território do projeto × bairro do cadastro.</b> Algumas escolas estão cadastradas em bairros vizinhos (Bonsucesso, Benfica, Higienópolis). Os dados de entorno usam a posição da escola no mapa.</li>
<li><b>Coordenadas</b> das escolas vêm dos cadastros públicos da Prefeitura (rede municipal) e da SEEDUC-RJ (rede estadual), e as dos museus, do OpenStreetMap.</li>
<li><b>Dados de território × dados por escola.</b> Os números dos relatórios do Fogo Cruzado citados no Contexto são do território inteiro, e as escolas desses relatórios não são identificadas.</li>
<li><b>Tiroteios registrados ≠ todos os tiroteios.</b> A base depende de registros e checagem, e pode haver subnotificação.</li>
<li><b>n = 7.</b> Qualquer padrão pode ser coincidência. O atlas serve para <b>descrever e conversar</b>, e não para provar causa.</li>
</ul>

<h3>Reprodutibilidade</h3>
<p class="mini">Todas as etapas são reproduzíveis a partir das fontes públicas listadas abaixo: preparação do Censo por setor, temperatura de superfície, tiroteios, suscetibilidade, indicadores do INEP, chuva e montagem do site, nessa ordem. Os scripts acompanham o repositório do projeto.</p>

<h3>Referência de estilo</h3>
<p>A visualização e a lógica do calor dialogam com o <a href="https://fredericofilho-iesp.github.io/atlas-desigualdade-termica/rio/?lang=pt" target="_blank" rel="noopener">Atlas Interativo de Desigualdade Térmica</a>, de <b>Frederico A. de Gomes Filho (IESP-UERJ)</b>. Nenhum código ou dado processado desse atlas foi reutilizado: tudo foi refeito a partir das fontes públicas.</p>

<h3>Autoria</h3>
<p id="autoriaMetodo"></p>

<h3>Fontes</h3>
<div id="listaFontes"></div>
</div>
`;
