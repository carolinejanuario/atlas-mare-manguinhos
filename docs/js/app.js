/* =====================================================================
   Atlas de vulnerabilidade climática e socioambiental – Maré e Manguinhos
   Interface (mapa + painel). Cálculos em calc.js.
   ===================================================================== */
(function () {
  "use strict";
  const C = window.AtlasCalc;
  const D = window.ATLAS;
  const SETORES = window.ATLAS_SETORES.features;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const CHAVE = "atlasMareManguinhos.v1";
  const CFG = window.ATLAS_CONFIG || {};
  const PUB = !!CFG.publico;

  // ---------------- estado ----------------
  const temTemp = SETORES.some((f) => f.properties.lst_dif !== null && f.properties.lst_dif !== undefined);
  const temTiros = D.tiroteios_meta && D.tiroteios_meta.arquivo_existe;
  const temAlag = D.alagamentos && D.alagamentos.length > 0;
  const S = {
    camada: temTemp ? "lst_dif" : "renda_med",
    raioCenso: 500, raioTiro: 250, fundo: "escuro", tresD: false,
    escola: null, modo: "completo", pesos: { E: 5, S: 5, C: 5 },
    editando: null, anoTiro: "todos",
  };
  let EDITS = carregarEdits();

  function carregarEdits() {
    try { return JSON.parse(localStorage.getItem(CHAVE)) || { pontos: {}, dias: {} }; }
    catch (e) { return { pontos: {}, dias: {} }; }
  }
  function salvarEdits() { localStorage.setItem(CHAVE, JSON.stringify(EDITS)); }

  // ---------------- formatação ----------------
  const nf = (d) => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: d });
  const fmt = {
    pct: (v) => (v === null || v === undefined ? null : nf(1).format(v * 100) + "%"),
    brl: (v) => (v === null || v === undefined ? null : "R$ " + nf(0).format(v)),
    c: (v) => (v === null || v === undefined ? null : Math.abs(v) < 0.05 ? "0,0 °C" : (v > 0 ? "+" : "") + nf(1).format(v) + " °C"),
    int: (v) => (v === null || v === undefined ? null : nf(0).format(v)),
    m: (v) => (v === null || v === undefined ? null : v >= 1000 ? nf(2).format(v / 1000) + " km" : nf(0).format(v) + " m"),
    sim: (v) => (v === null || v === undefined ? null : v >= 1 ? "sim" : "não"),
    n2: (v) => (v === null || v === undefined ? null : nf(2).format(v)),
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const falta = (t = "a levantar") => `<span class="falta">${t}</span>`;
  const STATUS_TXT = { aberta: "fonte aberta", conferir: "a conferir", estimada: "estimada", definida: "definida por mim", sem_posicao: "sem posição" };
  const badge = (st) => `<span class="badge b-${st}">${STATUS_TXT[st] || st}</span>`;

  // ---------------- pontos (originais + edições) ----------------
  function pontos() {
    return D.pontos.map((p) => {
      const e = EDITS.pontos[p.id];
      if (!e) return { ...p };
      return { ...p, lat: e.lat, lng: e.lng, coord_status: "definida",
               coord_fonte: `Definida por mim (${e.origem || "mapa"}, ${e.quando || ""}). Original: ${p.coord_status} – ${p.coord_fonte}` };
    });
  }
  const pontosVisiveis = () => pontos().filter((p) => !PUB || temPos(p));
  const escolas = () => pontos().filter((p) => p.tipo === "escola");
  const parceiros = () => pontos().filter((p) => p.tipo === "parceiro");
  const fonteCurta = (s) => (PUB ? String(s || "").replace(/https?:\/\/\S+/g, "").replace(/\s*Substitui[^.]*\.?/g, "").replace(/\s{2,}/g, " ").trim() : s);
  const temPos = (p) => p.lat !== null && p.lng !== null && p.lat !== undefined && isFinite(p.lat);

  // ---------------- indicadores ----------------
  const DIMS = { E: "Exposição", S: "Sensibilidade", C: "Capacidade adaptativa (falta de)" };
  const IND = [
    { id: "lst_dif", dim: "E", dir: +1, nome: "Temperatura de superfície no verão (diferença para a mediana da cidade)", f: fmt.c, fonte: "landsat", esc: "território" },
    { id: "tiros", dim: "E", dir: +1, nome: "Tiroteios no raio (jan/2023 até o download)", f: fmt.int, fonte: "fogo_api", esc: "território" },
    { id: "dias_tiro", dim: "E", dir: +1, nome: "% dos dias letivos com tiroteio no raio, das 06h30 às 18h30 (proxy de risco de aula perdida)", f: fmt.pct, fonte: "fogo_api", esc: "território", proxy: true },
    { id: "inund", dim: "E", dir: +1, nome: "Área do raio com suscetibilidade ALTA a inundação", f: fmt.pct, fonte: "cprm", esc: "território", clima: true },
    { id: "desliz", dim: "E", dir: +1, nome: "Área do raio com suscetibilidade ALTA a deslizamento", f: fmt.pct, fonte: "cprm", esc: "território", clima: true },
    { id: "alag", dim: "E", dir: +1, nome: "Pontos de alagamento registrados no raio", f: fmt.int, fonte: null, esc: "território", clima: true },
    { id: "renda", dim: "S", dir: -1, nome: "Renda mediana do responsável", f: fmt.brl, fonte: "ibge_renda", esc: "território", q: "renda_med" },
    { id: "pct_60", dim: "S", dir: +1, nome: "% pessoas com 60 anos ou mais", f: fmt.pct, fonte: "ibge_setores", esc: "território", q: "pct_60" },
    { id: "pct_04", dim: "S", dir: +1, nome: "% crianças de 0 a 4 anos", f: fmt.pct, fonte: "ibge_setores", esc: "território", q: "pct_04" },
    { id: "pct_maes_solo", dim: "S", dir: +1, nome: "% de domicílios chefiados por mulher sem cônjuge, com filhos", f: fmt.pct, fonte: "ibge_parentesco", esc: "território", q: "pct_maes_solo", genero: true },
    { id: "noturno", dim: "S", dir: +1, nome: "Funciona à noite", f: fmt.sim, fonte: "escolas", esc: "escola" },
    { id: "inse", dim: "S", dir: -1, nome: "Nível socioeconômico dos alunos (INSE)", f: fmt.n2, fonte: "inep_inse", esc: "escola", inep: true, ampMin: 0.5,
      motivoAmp: "as escolas ficam a menos de meio nível de distância na escala de 1 a 8 do INSE; a régua min-max exageraria uma diferença que o INEP não considera relevante" },
    { id: "abandono", dim: "S", dir: +1, nome: "Taxa de abandono escolar", f: (v) => (v === null ? null : nf(1).format(v) + "%"), fonte: "inep_rend", esc: "escola", inep: true },
    { id: "tdi", dim: "S", dir: +1, nome: "Distorção idade-série", f: (v) => (v === null ? null : nf(1).format(v) + "%"), fonte: "inep_tdi", esc: "escola", inep: true },
    { id: "pct_arv", dim: "C", dir: -1, nome: "% moradores em quadras com árvores", f: fmt.pct, fonte: "ibge_entorno", esc: "território", q: "pct_arv" },
    { id: "quadra", dim: "C", dir: -1, nome: "Quadra coberta", f: fmt.sim, fonte: "escolas", esc: "escola" },
    { id: "verde", dim: "C", dir: -1, nome: "Área verde", f: fmt.sim, fonte: "escolas", esc: "escola" },
    { id: "dist_parc", dim: "C", dir: +1, nome: "Distância ao parceiro do projeto mais próximo", f: fmt.m, fonte: null, esc: "escola" },
    { id: "icg", dim: "C", dir: +1, nome: "Complexidade de gestão da escola (ICG, nível 1 a 6)", f: fmt.int, fonte: "inep_icg", esc: "escola", inep: true },
    { id: "afd", dim: "C", dir: -1, nome: "Aulas com professor de formação adequada (AFD grupo 1)", f: (v) => (v === null ? null : nf(1).format(v) + "%"), fonte: "inep_afd", esc: "escola", inep: true },
    { id: "ird", dim: "C", dir: -1, nome: "Regularidade do corpo docente (IRD, 0 a 5)", f: fmt.n2, fonte: "inep_ird", esc: "escola", inep: true },
  ];
  if (PUB) IND.splice(IND.findIndex((i) => i.id === "alag"), 1);
  const MANCHAS = C.prepararManchas(D.suscetibilidade);
  const temSusc = MANCHAS.length > 0;
  const INEP = (D.inep && D.inep.escolas) || {};
  const CAMPO_ESCOLA = { noturno: "noturno", quadra: "quadra_coberta", verde: "area_verde" };
  const FERIADOS = new Set((D.feriados || []).map((f) => f.data));
  const ATE_TIROS = D.tiroteios_baixados_em || D.gerado_em;
  const redeDe = (p) => (/estadual/i.test(p.rede || "") ? "estadual" : "municipal");
  const statusCal = (rede, ano) => {
    const s = [...new Set((D.calendario || []).filter((c) => c.rede === rede && c.inicio.startsWith(ano)).map((c) => c.status))];
    return s.length ? s.join("/") : "sem calendário";
  };

  function calcularEscola(p, raioCenso = S.raioCenso, raioTiro = S.raioTiro) {
    const r = { p, val: {}, qual: {}, extra: {} };
    const de = (D.dados_escola || {})[p.id] || {};
    const coordFraca = p.coord_status === "estimada" || p.coord_status === "conferir";
    if (temPos(p)) {
      const ag = C.agregarSetores(SETORES, p.lat, p.lng, raioCenso);
      r.extra = ag;
      r.val.lst_dif = temTemp ? ag.lst_dif : null;
      r.val.renda = ag.renda_med; r.val.pct_60 = ag.pct_60; r.val.pct_04 = ag.pct_04; r.val.pct_arv = ag.pct_arv;
      r.val.pct_maes_solo = ag.pct_maes_solo;
      r.extra.pct_pp = ag.pct_pp;
      if (temTiros) {
        const lista = C.tiroteiosNoRaio(D.tiroteios, p.lat, p.lng, raioTiro);
        r.val.tiros = lista.length;
        const dt = C.diasLetivosComTiroteio(lista, D.calendario, FERIADOS, redeDe(p), ATE_TIROS);
        r.val.dias_tiro = dt.pct;
        r.extra.diasTiro = dt;
        r.extra.tiros_pol = lista.filter((t) => t.pol).length;
      } else { r.val.tiros = null; r.val.dias_tiro = null; }
      r.val.alag = temAlag ? D.alagamentos.filter((a) => C.distM(p.lat, p.lng, a.lat, a.lng) <= raioCenso).length : null;
      if (temSusc) {
        const passo = Math.max(15, raioCenso / 35);
        const fi = C.fracaoNoRaio(MANCHAS, p.lat, p.lng, raioCenso, (pr) => pr.proc === "inundacao", passo);
        const fd = C.fracaoNoRaio(MANCHAS, p.lat, p.lng, raioCenso, (pr) => pr.proc === "deslizamento", passo);
        r.val.inund = fi.fracao; r.val.desliz = fd.fracao;
        r.extra.escola_na_mancha = fi.escolaDentro;
      } else { r.val.inund = null; r.val.desliz = null; }
      const ps = parceiros().filter(temPos);
      if (ps.length) {
        let melhor = null;
        ps.forEach((q) => { const d = C.distM(p.lat, p.lng, q.lat, q.lng); if (!melhor || d < melhor.d) melhor = { d, q }; });
        r.val.dist_parc = melhor.d; r.extra.parceiro = melhor.q.nome;
      } else r.val.dist_parc = null;
      ["lst_dif", "renda", "pct_60", "pct_04", "pct_arv", "pct_maes_solo", "tiros", "dias_tiro", "alag", "dist_parc", "inund", "desliz"].forEach((k) => {
        if (r.val[k] !== null && r.val[k] !== undefined) r.qual[k] = coordFraca ? "coord_" + p.coord_status : "aberta";
      });
    } else {
      IND.forEach((i) => { if (i.esc === "território" || i.id === "dist_parc") r.val[i.id] = null; });
    }
    for (const [ind, campo] of Object.entries(CAMPO_ESCOLA)) {
      const d = de[campo];
      r.val[ind] = d ? d.valor : null;
      if (d) r.qual[ind] = d.status || "aberta";
    }
    const ie = INEP[p.id] || {};
    IND.filter((i) => i.inep).forEach((i) => {
      const x = ie[i.id];
      r.val[i.id] = x && x.valor !== null && x.valor !== undefined ? x.valor : null;
      if (x && r.val[i.id] !== null) { r.qual[i.id] = "aberta"; r.extra["det_" + i.id] = x.detalhe || ""; }
    });
    r.extra.ideb = ie.ideb || null;
    if (D.chuva && temPos(p)) {
      const est = D.chuva.estacoes.filter((x) => x.lat).map((x) => ({ ...x, d: C.distM(p.lat, p.lng, x.lat, x.lng) })).sort((a, b) => a.d - b.d);
      r.extra.chuva = est[0] || null;
    }
    r.extra.matriculas = de.matriculas ? de.matriculas.valor : null;
    r.extra.dias_informados = EDITS.dias[p.id] ?? (de.dias_perdidos_informados ? de.dias_perdidos_informados.valor : null);
    return r;
  }

  function calcularTudo() {
    const es = escolas().map((p) => calcularEscola(p));
    const valores = {}; IND.forEach((i) => (valores[i.id] = es.map((e) => e.val[i.id] ?? null)));
    const res = C.calcularIndice(valores, IND, es.length, S.modo, normPesos());
    const rk = C.ranking(res.porEscola.map((x) => x.indice));
    const rob = C.robustez(res.porEscola, res.dimsOk, 1500, 2025);
    return { es, valores, res, rk, rob };
  }
  function normPesos() {
    const t = S.pesos.E + S.pesos.S + S.pesos.C || 1;
    return { E: S.pesos.E / t, S: S.pesos.S / t, C: S.pesos.C / t };
  }

  // ---------------- cores e quebras ----------------
  const CORES = ["#2a0f4f", "#6a1b7a", "#b5367a", "#ec6a4c", "#fbc56b"];
  const COR_ND = "#3a3f4b";
  const CAMADAS = {
    lst_dif: { nome: "Temperatura de superfície no verão", un: "°C vs. mediana da cidade", f: fmt.c, inv: false },
    renda_med: { nome: "Renda mediana do responsável", un: "R$ por mês", f: fmt.brl, inv: true },
    pct_pp: { nome: "% pessoas pretas e pardas", un: "", f: fmt.pct, inv: false },
    pct_60: { nome: "% pessoas com 60 anos ou mais", un: "", f: fmt.pct, inv: false },
    pct_04: { nome: "% crianças de 0 a 4 anos", un: "", f: fmt.pct, inv: false },
    pct_arv: { nome: "% moradores em quadras com árvores", un: "", f: fmt.pct, inv: true },
    pct_mulh: { nome: "% mulheres na população", un: "", f: fmt.pct, inv: false },
    pct_resp_mulh: { nome: "% domicílios chefiados por mulheres", un: "", f: fmt.pct, inv: false },
    pct_maes_solo: { nome: "% domicílios de mulher sem cônjuge, com filhos", un: "", f: fmt.pct, inv: false },
    pct_mulh_pp: { nome: "% mulheres pretas e pardas na população", un: "", f: fmt.pct, inv: false },
  };
  function quebras(k) {
    if (k === "lst_dif") return D.ref_temp ? D.ref_temp.quintis_dif : null;
    return D.ref_censo && D.ref_censo.quintis ? D.ref_censo.quintis[k] : null;
  }
  function corClasse(cls, inv) { if (!cls) return COR_ND; return CORES[inv ? 5 - cls : cls - 1]; }
  function expressaoCor(k) {
    const q = quebras(k); const inv = CAMADAS[k].inv;
    if (!q) return COR_ND;
    const cores = inv ? CORES.slice().reverse() : CORES;
    const step = ["step", ["to-number", ["get", k]], cores[0]];
    let ult = -Infinity;
    q.forEach((b, i) => { if (b > ult) { step.push(b + 1e-9, cores[i + 1]); ult = b + 1e-9; } });
    return ["case", ["==", ["typeof", ["get", k]], "number"], step, COR_ND];
  }

  // ---------------- mapa ----------------
  // Mapa de fundo: vetorial aberto do OpenFreeMap (dados OpenStreetMap), sem chave de API.
  // As cores são nossas, para os modos "escuro" e "claro".
  const ATRIB = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> · IBGE Censo 2022';
  const TEMA = {
    escuro: { bg: "#07080b", agua: "#0d1b2a", parque: "#0e1a14", predio: "#1a1d24", via: "#3a4150", viaP: "#5b6475", rot: "#c9ccd3", halo: "#07080b", bairro: "#ffffff" },
    claro: { bg: "#ecebe7", agua: "#b9d3e6", parque: "#d6e6d0", predio: "#dcd9d3", via: "#ffffff", viaP: "#f3d9a4", rot: "#3b3f47", halo: "#ffffff", bairro: "#1d1f24" },
  };
  const FONTE = ["Noto Sans Regular"], FONTE_B = ["Noto Sans Bold"];
  const BASE_BAIXO = [
    { id: "b-parque", type: "fill", "source-layer": "park", paint: { "fill-color": TEMA.escuro.parque } },
    { id: "b-agua", type: "fill", "source-layer": "water", paint: { "fill-color": TEMA.escuro.agua } },
    { id: "b-predio", type: "fill", "source-layer": "building", minzoom: 14, paint: { "fill-color": TEMA.escuro.predio, "fill-opacity": 0.8 } },
  ];
  const BASE_CIMA = [
    { id: "b-via", type: "line", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", ["minor", "service", "tertiary", "secondary", "street"]]],
      paint: { "line-color": TEMA.escuro.via, "line-opacity": 0.55, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.3, 17, 2.5] } },
    { id: "b-viaP", type: "line", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", ["primary", "trunk", "motorway"]]],
      paint: { "line-color": TEMA.escuro.viaP, "line-opacity": 0.75, "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.8, 17, 5] } },
    { id: "b-rot-via", type: "symbol", "source-layer": "transportation_name", minzoom: 14,
      layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": FONTE, "text-size": 11 },
      paint: { "text-color": TEMA.escuro.rot, "text-halo-color": TEMA.escuro.halo, "text-halo-width": 1.4, "text-opacity": 0.85 } },
  ];
  const map = new maplibregl.Map({
    container: "mapa",
    style: {
      version: 8,
      glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
      sources: { omt: { type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: ATRIB } },
      layers: [{ id: "fundo", type: "background", paint: { "background-color": TEMA.escuro.bg } }]
        .concat(BASE_BAIXO.map((l) => ({ ...l, source: "omt" }))),
    },
    center: [-43.2475, -22.8715], zoom: 13.6, pitch: 0, maxZoom: 18, minZoom: 10,
    attributionControl: { compact: true },
  });
  map.on("error", (e) => console.error("[mapa]", e && e.error ? e.error.message || e.error : e));  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
  map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");

  const marcadores = {};
  map.on("load", () => {
    map.addSource("setores", { type: "geojson", data: window.ATLAS_SETORES });
    map.addSource("bairros", { type: "geojson", data: D.bairros });
    map.addSource("raios", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addSource("tiros", { type: "geojson", data: { type: "FeatureCollection", features: (D.tiroteios || []).map((t) => ({ type: "Feature", properties: { d: t.d, pol: t.pol, vit: t.vit, m: t.m }, geometry: { type: "Point", coordinates: [t.lng, t.lat] } })) } });
    map.addSource("alag", { type: "geojson", data: { type: "FeatureCollection", features: (D.alagamentos || []).map((a) => ({ type: "Feature", properties: { nome: a.nome }, geometry: { type: "Point", coordinates: [a.lng, a.lat] } })) } });

    map.addLayer({ id: "setores-fill", type: "fill", source: "setores", paint: { "fill-color": expressaoCor(S.camada), "fill-opacity": 0.74 } });
    map.addLayer({ id: "setores-3d", type: "fill-extrusion", source: "setores", layout: { visibility: "none" },
      paint: { "fill-extrusion-color": expressaoCor(S.camada), "fill-extrusion-opacity": 0.88, "fill-extrusion-height": alturaExpr(S.camada) } });
    map.addLayer({ id: "setores-line", type: "line", source: "setores", paint: { "line-color": "#000", "line-opacity": 0.25, "line-width": 0.4 } });
    map.addSource("susc", { type: "geojson", data: D.suscetibilidade || { type: "FeatureCollection", features: [] } });
    map.addLayer({ id: "susc-inund", type: "fill", source: "susc", filter: ["==", ["get", "proc"], "inundacao"],
      paint: { "fill-color": "#3aa0ff", "fill-opacity": 0.28 } });
    map.addLayer({ id: "susc-inund-l", type: "line", source: "susc", filter: ["==", ["get", "proc"], "inundacao"],
      paint: { "line-color": "#7cc4ff", "line-width": 1.2, "line-opacity": 0.9 } });
    map.addLayer({ id: "susc-desliz", type: "line", source: "susc", filter: ["==", ["get", "proc"], "deslizamento"],
      paint: { "line-color": "#c9a2f0", "line-width": 1.2, "line-dasharray": [1.5, 1.5], "line-opacity": 0.9 } });
    BASE_CIMA.forEach((l) => map.addLayer({ ...l, source: "omt" }));
    map.addLayer({ id: "bairros-line", type: "line", source: "bairros", paint: { "line-color": "#ffffff", "line-opacity": 0.55, "line-width": 1.2, "line-dasharray": [3, 2] } });
    map.addLayer({ id: "bairros-rot", type: "symbol", source: "bairros", minzoom: 12,
      layout: { "text-field": ["upcase", ["get", "nome"]], "text-font": FONTE_B, "text-size": 11, "text-letter-spacing": 0.15, "symbol-placement": "point" },
      paint: { "text-color": "#ffffff", "text-opacity": 0.6, "text-halo-color": "#000", "text-halo-width": 1.2 } });
    map.addLayer({ id: "raios-fill", type: "fill", source: "raios", filter: ["==", ["get", "t"], "censo"], paint: { "fill-color": "#f4a259", "fill-opacity": 0.06 } });
    map.addLayer({ id: "raios-censo", type: "line", source: "raios", filter: ["==", ["get", "t"], "censo"],
      paint: { "line-color": "#f4a259", "line-width": 1.2, "line-dasharray": [2, 2], "line-opacity": 0.9 } });
    map.addLayer({ id: "raios-tiro", type: "line", source: "raios", filter: ["==", ["get", "t"], "tiro"],
      paint: { "line-color": "#ef6f50", "line-width": 1.6, "line-opacity": 0.9 } });
    map.addLayer({ id: "tiros", type: "circle", source: "tiros", paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 1.5, 16, 4], "circle-color": ["case", ["==", ["get", "pol"], 1], "#ff5a3c", "#ffd166"],
      "circle-opacity": 0.75, "circle-stroke-width": 0.4, "circle-stroke-color": "#000" } });
    map.addLayer({ id: "alag", type: "circle", source: "alag", paint: { "circle-radius": 5, "circle-color": "#56ccf2", "circle-stroke-width": 1, "circle-stroke-color": "#fff" } });
    map.addSource("pluv", { type: "geojson", data: { type: "FeatureCollection", features: ((D.chuva && D.chuva.estacoes) || []).filter((s) => s.lat).map((s) => ({ type: "Feature", properties: { nome: s.nome }, geometry: { type: "Point", coordinates: [s.lng, s.lat] } })) } });
    map.addLayer({ id: "pluv", type: "circle", source: "pluv", paint: { "circle-radius": 6, "circle-color": "#0b0d12", "circle-stroke-width": 2.5, "circle-stroke-color": "#7cc4ff" } });
    map.addLayer({ id: "pluv-rot", type: "symbol", source: "pluv", layout: { "text-field": ["concat", "Pluviômetro ", ["get", "nome"]], "text-font": FONTE, "text-size": 11, "text-offset": [0, 1.3], "text-anchor": "top" },
      paint: { "text-color": "#7cc4ff", "text-halo-color": "#000", "text-halo-width": 1.2 } });

    const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "pop" });
    map.on("mousemove", "setores-fill", (e) => {
      if (S.editando) return;
      const p = e.features[0].properties; const cam = CAMADAS[S.camada];
      const v = p[S.camada] === undefined || p[S.camada] === null || p[S.camada] === "null" ? null : +p[S.camada];
      pop.setLngLat(e.lngLat).setHTML(`<b>${esc(p.bairro || "")}</b>${p.fcu && p.fcu !== "null" ? "<br><span style='color:#888'>" + esc(p.fcu) + "</span>" : ""}<br>${cam.nome}: <b>${v === null ? "sem dado" : cam.f(v)}</b><br><span style="color:#888">setor ${p.cd} · ${p.dom ?? "?"} domicílios</span>`).addTo(map);
    });
    map.on("mouseleave", "setores-fill", () => pop.remove());
    map.on("click", (e) => {
      if (!S.editando) return;
      definirCoord(S.editando, e.lngLat.lat, e.lngLat.lng, "clique no mapa");
    });

    desenharTudo();
    aplicarFundo();
    const pp = pontos().filter(temPos);
    if (pp.length) {
      const b = new maplibregl.LngLatBounds();
      pp.forEach((p) => b.extend([p.lng, p.lat]));
      map.fitBounds(b, { padding: { top: 60, bottom: 60, left: 60, right: 60 }, maxZoom: 15, duration: 0 });
    }
    map.once("idle", () => { const c = $("#carregando"); c.classList.add("fim"); setTimeout(() => c.remove(), 600); });
  });

  function alturaExpr(k) {
    const q = quebras(k); if (!q) return 0;
    const inv = CAMADAS[k].inv;
    const alt = inv ? [400, 300, 200, 110, 40] : [40, 110, 200, 300, 400];
    const step = ["step", ["to-number", ["get", k]], alt[0]];
    let ult = -Infinity;
    q.forEach((b, i) => { if (b > ult) { step.push(b + 1e-9, alt[i + 1]); ult = b + 1e-9; } });
    return ["case", ["==", ["typeof", ["get", k]], "number"], step, 0];
  }

  function aplicarCamada() {
    if (!map.getLayer("setores-fill")) return;
    map.setPaintProperty("setores-fill", "fill-color", expressaoCor(S.camada));
    map.setPaintProperty("setores-3d", "fill-extrusion-color", expressaoCor(S.camada));
    map.setPaintProperty("setores-3d", "fill-extrusion-height", alturaExpr(S.camada));
    desenharLegenda();
  }
  function aplicarFundo() {
    if (!map.getLayer("b-via")) return;
    const t = TEMA[S.fundo === "claro" ? "claro" : "escuro"];
    const on = S.fundo !== "nenhum";
    BASE_BAIXO.concat(BASE_CIMA).forEach((l) => map.setLayoutProperty(l.id, "visibility", on ? "visible" : "none"));
    map.setPaintProperty("fundo", "background-color", S.fundo === "nenhum" ? "#07080b" : t.bg);
    map.setPaintProperty("b-parque", "fill-color", t.parque);
    map.setPaintProperty("b-agua", "fill-color", t.agua);
    map.setPaintProperty("b-predio", "fill-color", t.predio);
    map.setPaintProperty("b-via", "line-color", t.via);
    map.setPaintProperty("b-viaP", "line-color", t.viaP);
    map.setPaintProperty("b-rot-via", "text-color", t.rot);
    map.setPaintProperty("b-rot-via", "text-halo-color", t.halo);
    map.setPaintProperty("bairros-line", "line-color", t.bairro);
    map.setPaintProperty("bairros-rot", "text-color", S.fundo === "claro" ? "#111" : "#fff");
    map.setPaintProperty("bairros-rot", "text-halo-color", S.fundo === "claro" ? "#fff" : "#000");
    map.setPaintProperty("setores-fill", "fill-opacity", S.fundo === "claro" ? 0.68 : 0.74);
  }
  function aplicar3D() {
    if (!map.getLayer("setores-3d")) return;
    map.setLayoutProperty("setores-3d", "visibility", S.tresD ? "visible" : "none");
    map.setLayoutProperty("setores-fill", "visibility", S.tresD ? "none" : "visible");
    map.easeTo({ pitch: S.tresD ? 55 : 0, bearing: S.tresD ? -18 : 0, duration: 900 });
  }

  function desenharRaios() {
    const feats = [];
    escolas().filter(temPos).forEach((p) => {
      feats.push({ type: "Feature", properties: { t: "censo", id: p.id }, geometry: C.circulo(p.lat, p.lng, S.raioCenso) });
      if (temTiros || S.raioTiro !== S.raioCenso)
        feats.push({ type: "Feature", properties: { t: "tiro", id: p.id }, geometry: C.circulo(p.lat, p.lng, S.raioTiro) });
    });
    const src = map.getSource("raios"); if (src) src.setData({ type: "FeatureCollection", features: feats });
  }

  function desenharMarcadores() {
    Object.values(marcadores).forEach((m) => m.remove());
    pontosVisiveis().filter(temPos).forEach((p) => {
      const el = document.createElement("div");
      el.className = `mk ${p.tipo} st-${p.coord_status}` + (S.escola === p.id ? " sel" : "");
      el.title = `${p.nome} – coordenada: ${STATUS_TXT[p.coord_status] || p.coord_status}`;
      const rot = document.createElement("span"); rot.className = "mk-rot"; rot.textContent = nomeCurto(p);
      if (p.tipo === "parceiro") rot.style.transform = "rotate(-45deg)";
      el.appendChild(rot);
      el.addEventListener("click", (ev) => { ev.stopPropagation(); if (p.tipo === "escola") { S.escola = p.id; abrirAba("ficha"); desenharTudo(); } });
      const m = new maplibregl.Marker({ element: el, draggable: S.editando === p.id }).setLngLat([p.lng, p.lat]).addTo(map);
      m.on("dragend", () => { const ll = m.getLngLat(); definirCoord(p.id, ll.lat, ll.lng, "arrastado no mapa"); });
      marcadores[p.id] = m;
    });
  }
  function nomeCurto(p) {
    return p.nome.replace(/^E\.M\. (Escritor |Prof\.ª )?/, "").replace(/^Colégio Estadual /, "CE ").replace(/^CIEP Presidente /, "CIEP ")
      .replace(/^CE Prof\. /, "CE ").replace(/ \/ .*$/, "").replace(/Bartolomeu Campos de Queirós/, "Bartolomeu C. de Queirós");
  }

  function desenharLegenda() {
    const k = S.camada, cam = CAMADAS[k], q = quebras(k);
    const cores = cam.inv ? CORES.slice().reverse() : CORES;
    let h = `<div class="tit">${cam.nome}</div>`;
    if (!q) {
      h += `<div class="mini">Dado ainda não processado.</div>`;
    } else {
      h += `<div class="barras">${cores.map((c) => `<span style="background:${c}"></span>`).join("")}</div>`;
      const r = [`≤ ${cam.f(q[0])}`, `≤ ${cam.f(q[1])}`, `≤ ${cam.f(q[2])}`, `≤ ${cam.f(q[3])}`, `> ${cam.f(q[3])}`];
      h += `<div class="rotulos">${r.map((x) => `<span>${x}</span>`).join("")}</div>`;
      h += `<div class="mini" style="margin-top:4px">Quintis dos setores da <b>cidade inteira</b>. Cores claras = situação mais desfavorável. Cinza = sem dado.</div>`;
    }
    h += `<div class="simb"><span><i style="background:var(--acento)"></i>Escola</span><span><i style="background:#56ccf2;border-radius:2px"></i>Parceiro</span>`
      + `<span><i style="border:1.5px dashed #f4a259;background:none"></i>Raio ${S.raioCenso} m</span>`
      + (temTiros ? `<span><i style="border:1.5px solid #ef6f50;background:none"></i>Raio ${S.raioTiro} m</span><span><i style="background:#ff5a3c"></i>Tiroteio (ação policial)</span><span><i style="background:#ffd166"></i>Outros tiroteios</span>` : "")
      + (temSusc ? `<span><i style="background:rgba(58,160,255,.5);border:1px solid #7cc4ff;border-radius:2px"></i>Suscet. alta a inundação (CPRM)</span><span><i style="border:1px dashed #c9a2f0;background:none;border-radius:2px"></i>Suscet. alta a deslizamento</span>` : "")
      + (D.chuva ? `<span><i style="background:#0b0d12;border:2px solid #7cc4ff"></i>Pluviômetro Alerta Rio</span>` : "")
      + `<span><i style="border:1px dashed #fff;background:none;border-radius:2px"></i>Bairro (IBGE)</span></div>`;
    $("#legenda").innerHTML = h;
  }

  // ---------------- edição de coordenadas ----------------
  function definirCoord(id, lat, lng, origem) {
    if (!C.coordPlausivel({ lat, lng })) { alert("Essa coordenada está fora da cidade do Rio. Confira a ordem (latitude, longitude)."); return; }
    EDITS.pontos[id] = { lat: +lat.toFixed(7), lng: +lng.toFixed(7), origem, quando: new Date().toLocaleString("pt-BR") };
    salvarEdits();
    desenharTudo();
  }
  function iniciarEdicao(id) {
    S.editando = S.editando === id ? null : id;
    const av = $("#avisoEdicao");
    if (S.editando) {
      const p = pontos().find((x) => x.id === id);
      av.hidden = false;
      av.innerHTML = `Posicionando <b>${esc(p.nome)}</b>: clique no mapa ou arraste o marcador · <a href="#" id="fimEd" style="color:#04141c">concluir</a>`;
      $("#fimEd").onclick = (e) => { e.preventDefault(); iniciarEdicao(id); };
      map.getCanvas().style.cursor = "crosshair";
      if (temPos(p)) map.flyTo({ center: [p.lng, p.lat], zoom: 16.5 });
    } else { av.hidden = true; map.getCanvas().style.cursor = ""; }
    desenharTudo();
  }

  // ---------------- painel: Ficha ----------------
  function seletorEscola() {
    return `<select class="sel-escola" id="selEscola">${escolas().map((p) => `<option value="${p.id}" ${p.id === S.escola ? "selected" : ""}>${esc(p.nome)} (${p.territorio})</option>`).join("")}</select>`;
  }
  function refCidade(ind, v) {
    if (!ind.q || v === null || v === undefined) {
      if (ind.id === "lst_dif" && v !== null && v !== undefined && D.ref_temp) {
        const cls = C.classeQuintil(v, D.ref_temp.quintis_dif);
        return `<span class="q" style="background:${corClasse(cls, false)}"></span>${cls}º quintil`;
      }
      return "";
    }
    const qq = D.ref_censo.quintis[ind.q]; const cls = C.classeQuintil(v, qq);
    const med = D.ref_censo.mediana_cidade[ind.q];
    return `<span class="q" style="background:${corClasse(cls, CAMADAS[ind.q].inv)}"></span>${cls}º quintil<br><span class="mini">mediana Rio: ${ind.f(med)}</span>`;
  }
  function qualTxt(q) {
    if (!q) return "";
    if (q === "aberta") return badge("aberta");
    if (q === "conferir") return PUB ? `<span class="badge b-aberta" title="O item não aparece na lista de infraestrutura do Censo Escolar da escola">não consta no Censo Escolar</span>` : badge("conferir");
    if (q.startsWith("coord_")) return `<span class="badge b-${q.slice(6)}" title="Valor depende de uma coordenada ${STATUS_TXT[q.slice(6)]}">coord. ${STATUS_TXT[q.slice(6)]}</span>`;
    return badge(q);
  }
  function fonteTxt(id) {
    const f = (D.fontes || []).find((x) => x.id === id);
    return f ? `<a href="${f.link.startsWith("http") ? f.link : "#"}" target="_blank" rel="noopener" title="${esc(f.titulo)}">${esc(f.autor.split(",")[0])}</a>` : "";
  }
  function multipla(e) {
    const h = [
      { n: "Calor", v: e.val.lst_dif === null || e.val.lst_dif === undefined ? null : e.val.lst_dif > 0 },
      { n: "Violência armada", v: e.val.tiros === null || e.val.tiros === undefined ? null : e.val.tiros > 0 },
      { n: "Inundação (suscetibilidade alta no raio)", v: e.val.inund === null || e.val.inund === undefined ? null : e.val.inund > 0 },
      { n: "Alagamento registrado", v: e.val.alag === null || e.val.alag === undefined ? null : e.val.alag > 0 },
    ].filter((x) => !(PUB && x.n === "Alagamento registrado"));
    const med = h.filter((x) => x.v !== null);
    return { h, sim: med.filter((x) => x.v).length, medidos: med.length };
  }
  function dotsMultipla(m) {
    return `<span class="dots">${m.h.map((x) => `<i class="${x.v === null ? "nd" : x.v ? "on" : ""}" title="${x.n}: ${x.v === null ? "a levantar" : x.v ? "sim" : "não"}"></i>`).join("")}</span>`;
  }

  function renderFicha(T) {
    const i = T.es.findIndex((e) => e.p.id === S.escola);
    const e = T.es[i]; const p = e.p;
    const pos = T.rk[i];
    const m = multipla(e);
    let h = seletorEscola();
    h += `<div class="card"><h2>${esc(p.nome)}</h2>
      <div class="sub">INEP ${p.inep} · ${esc(p.rede)} · ${esc(p.endereco)}</div>
      <p style="margin-top:8px">Território do projeto: <b>${p.territorio}</b> · Bairro do cadastro: <b>${esc(p.bairro_cadastro)}</b>
      ${p.territorio !== p.bairro_cadastro ? `<br><span class="mini">O território do projeto difere do bairro cadastral. Os dados de entorno usam a posição no mapa.</span>` : ""}</p>
      <p>Coordenada: ${badge(p.coord_status)} ${temPos(p) ? `<span class="mini">${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}</span>` : ""}<br><span class="mini">${esc(fonteCurta(p.coord_fonte))}</span></p>
      ${!temPos(p) ? `<div class="alerta">Sem posição: os indicadores de entorno ficam "a levantar".${PUB ? "" : " Posicione na aba <b>Pontos</b>."}</div>` : ""}
      ${p.coord_status === "estimada" || p.coord_status === "conferir" ? `<div class="alerta">Coordenada ${STATUS_TXT[p.coord_status]}: todos os indicadores de entorno dependem dela.</div>` : ""}
    </div>`;
    h += `<div class="card"><b>Posição no índice:</b> ${pos ? `${pos}º de ${T.es.length}` : falta("índice incompleto")}
      ${T.rob && T.rob[i] ? `<span class="mini"> · em 90% dos sorteios de pesos: entre ${T.rob[i].p05}º e ${T.rob[i].p95}º</span>` : ""}
      <br><b>Exposição múltipla:</b> ${dotsMultipla(m)} ${m.sim} de ${m.medidos} perigos medidos ${m.medidos < m.h.length ? `<span class="mini">(${m.h.length - m.medidos} a levantar)</span>` : ""}
      ${e.extra.escola_na_mancha ? `<br><span style="color:#56ccf2">● O ponto da escola fica <b>dentro</b> de uma mancha de suscetibilidade alta a inundação (CPRM).</span>` : ""}</div>`;
    h += `<h3>Indicadores (raio: Censo/calor ${S.raioCenso} m · tiroteios ${S.raioTiro} m)</h3>
      <table class="t"><tr><th>Indicador</th><th>Valor</th><th>Na cidade</th><th>Origem</th></tr>`;
    for (const d of ["E", "S", "C"]) {
      h += `<tr><td colspan="4" style="color:var(--${d});font-weight:600;padding-top:12px">${DIMS[d]}</td></tr>`;
      IND.filter((x) => x.dim === d).forEach((ind) => {
        const v = e.val[ind.id];
        const vt = v === null || v === undefined ? falta() : ind.f(v) + (ind.id === "dist_parc" && e.extra.parceiro ? `<br><span class="mini">${esc(e.extra.parceiro)}</span>` : "");
        h += `<tr><td>${ind.nome}${ind.proxy ? ` <span class="badge b-proxy">proxy</span>` : ""}<br><span class="mini">${ind.esc === "escola" ? "dado da escola" : "dado do território (raio)"}</span></td>
          <td class="n">${vt}</td><td class="mini">${refCidade(ind, v)}</td><td class="mini">${fonteTxt(ind.fonte)} ${qualTxt(e.qual[ind.id])}</td></tr>`;
      });
    }
    h += `</table>`;
    h += `<h3>Outros dados (descritivos, fora do índice)</h3><table class="t">
      <tr><td>% pessoas pretas e pardas no raio</td><td class="n">${fmt.pct(e.extra.pct_pp) ?? falta()}</td><td class="mini">${refCidade({ q: "pct_pp", f: fmt.pct }, e.extra.pct_pp)}</td></tr>
      <tr><td>% mulheres pretas e pardas no raio</td><td class="n">${fmt.pct(e.extra.pct_mulh_pp) ?? falta()}</td><td class="mini">${refCidade({ q: "pct_mulh_pp", f: fmt.pct }, e.extra.pct_mulh_pp)}</td></tr>
      <tr><td>% domicílios chefiados por mulheres no raio</td><td class="n">${fmt.pct(e.extra.pct_resp_mulh) ?? falta()}</td><td class="mini">${refCidade({ q: "pct_resp_mulh", f: fmt.pct }, e.extra.pct_resp_mulh)}</td></tr>
      <tr><td>Setores censitários no raio</td><td class="n">${fmt.int(e.extra.n_setores) ?? falta()}</td><td></td></tr>
      <tr><td>Domicílios / pessoas no raio</td><td class="n">${e.extra.domicilios ? fmt.int(e.extra.domicilios) + " / " + fmt.int(e.extra.pessoas) : falta()}</td><td></td></tr>
      <tr><td>Matrículas (Censo Escolar)</td><td class="n">${fmt.int(e.extra.matriculas) ?? falta()}</td><td></td></tr>
      ${IND.filter((i) => i.inep && e.extra["det_" + i.id]).map((i) => `<tr><td class="mini" colspan="3">${i.nome}: ${esc(e.extra["det_" + i.id])}</td></tr>`).join("")}
      <tr><td>IDEB 2025 (resultado de aprendizagem, <b>fora do índice</b>)</td><td class="n">${e.extra.ideb && Object.keys(e.extra.ideb).length ? Object.entries(e.extra.ideb).map(([k, v]) => `${k}: ${v === null ? "–" : nf(1).format(v)}`).join("<br>") : falta("sem IDEB")}</td><td class="mini">INEP</td></tr>
      <tr><td>Tiroteios em ação policial no raio</td><td class="n">${temTiros ? fmt.int(e.extra.tiros_pol) : falta()}</td><td></td></tr>
      ${PUB ? "" : `<tr><td>Dias de aula perdidos <b>informados pela escola</b></td><td class="n">${e.extra.dias_informados ?? falta("não informado")}</td><td class="mini">preencha na aba Tiroteios</td></tr>`}
    </table>`;
    const ch = e.extra.chuva;
    if (ch) {
      h += `<h3>Chuva medida na estação mais próxima (fora do índice)</h3>
        <p class="mini">Estação <b>${esc(ch.nome)}</b> do Alerta Rio, a <b>${fmt.m(ch.d)}</b> da escola. É um dado da estação, e não da escola: nenhum pluviômetro fica dentro de Maré ou Manguinhos.</p>
        <table class="t"><tr><th>Ano</th><th class="n">Total</th><th class="n">Dias ≥ 50 mm</th><th class="n">Dias &gt; 25 mm/h</th><th class="n">Maior em 1 h</th></tr>
        ${ch.anos.map((a) => `<tr><td>${a.ano}${a.ate.slice(5) !== "12-31" ? "*" : ""}</td><td class="n">${nf(0).format(a.total_mm)} mm</td><td class="n">${a.dias_chuva_50mm}</td><td class="n">${a.dias_chuva_forte_1h}</td><td class="n">${a.max_1h_mm === null ? "–" : nf(1).format(a.max_1h_mm) + " mm"}<br><span class="mini">${esc(a.max_1h_quando || "")}</span></td></tr>`).join("")}
        </table><p class="mini">* ano incompleto (até ${esc(((ch.anos.find((a) => a.ate.slice(5) !== "12-31") || {}).ate || "").split("-").reverse().join("/"))}).</p>`;
    }
    $("#aba-ficha").innerHTML = h;
    $("#selEscola").onchange = (ev) => { S.escola = ev.target.value; desenharTudo(); voarPara(S.escola); };
  }
  function voarPara(id) {
    const p = pontos().find((x) => x.id === id);
    if (p && temPos(p)) map.flyTo({ center: [p.lng, p.lat], zoom: Math.max(map.getZoom(), 14.5), duration: 900 });
  }

  // ---------------- painel: Exposição (didático) ----------------
  // Cada perigo é comparado com uma REFERÊNCIA DA CIDADE sempre que ela existe.
  function percentilCidade(v) {
    const p = D.ref_temp && D.ref_temp.percentis_dif;
    if (!p || v === null || v === undefined) return null;
    let i = 0; while (i < 100 && p[i + 1] <= v) i++;
    return i; // % de setores do Rio com valor menor
  }
  function chuvaRef() {
    if (!D.chuva) return null;
    const anoAtual = (D.chuva.baixado_em || D.gerado_em).slice(0, 4);
    const comp = (s) => s.anos.filter((a) => String(a.ano) !== anoAtual && (a.cobertura === null || a.cobertura >= 0.9));
    const media = (arr, k) => (arr.length ? arr.reduce((x, a) => x + a[k], 0) / arr.length : null);
    const estacoes = D.chuva.estacoes.filter((s) => s.anos.length);
    const cidade = {
      forte: media(estacoes.map((s) => ({ v: media(comp(s), "dias_chuva_forte_1h") })).filter((x) => x.v !== null), "v"),
      d50: media(estacoes.map((s) => ({ v: media(comp(s), "dias_chuva_50mm") })).filter((x) => x.v !== null), "v"),
      total: media(estacoes.map((s) => ({ v: media(comp(s), "total_mm") })).filter((x) => x.v !== null), "v"),
      n: estacoes.length,
      anos: [...new Set(estacoes.flatMap((s) => comp(s).map((a) => a.ano)))].sort(),
    };
    return { cidade, comp, media };
  }
  function nivel(cls, txt) { return `<span class="nivel n-${cls}">${txt}</span>`; }
  function celCalor(e) {
    const v = e.val.lst_dif; if (v === null || v === undefined) return nivel("nd", "a levantar");
    const pc = percentilCidade(v);
    const cls = pc >= 80 ? "alto" : pc >= 50 ? "medio" : "baixo";
    const txt = pc >= 80 ? "entre os 20% mais quentes do Rio" : pc >= 50 ? "acima do típico do Rio" : "no típico ou abaixo";
    return `${nivel(cls, cls === "alto" ? "ALTO" : cls === "medio" ? "MÉDIO" : "BAIXO")}<div class="det"><b>${fmt.c(v)}</b> vs. mediana do Rio<br>mais quente que <b>${pc}%</b> dos setores da cidade (${txt})</div>`;
  }
  function celInund(e) {
    const v = e.val.inund; if (v === null || v === undefined) return nivel("nd", "a levantar");
    const cls = v >= 0.25 || e.extra.escola_na_mancha ? "alto" : v > 0 ? "medio" : "baixo";
    return `${nivel(cls, cls === "alto" ? "ALTO" : cls === "medio" ? "MÉDIO" : "BAIXO")}<div class="det"><b>${fmt.pct(v)}</b> do entorno (${S.raioCenso} m) tem suscetibilidade alta<br>${e.extra.escola_na_mancha ? "<b>a escola fica dentro da mancha</b>" : "a escola fica fora da mancha"}</div>`;
  }
  function celChuva(e, R) {
    const ch = e.extra.chuva; if (!ch || !R) return nivel("nd", "a levantar");
    const comp = R.comp(ch), forte = R.media(comp, "dias_chuva_forte_1h"), d50 = R.media(comp, "dias_chuva_50mm");
    const ratio = R.cidade.forte ? forte / R.cidade.forte : null;
    const cls = ratio === null ? "nd" : ratio > 1.1 ? "alto" : ratio >= 0.9 ? "medio" : "baixo";
    return `${nivel(cls, cls === "alto" ? "ACIMA DA CIDADE" : cls === "medio" ? "NA MÉDIA" : "ABAIXO DA CIDADE")}<div class="det">estação <b>${esc(ch.nome)}</b> (${fmt.m(ch.d)})<br><b>${nf(1).format(forte)}</b> dias/ano com chuva forte (&gt;25 mm em 1 h); média do Rio: ${nf(1).format(R.cidade.forte)}<br>${nf(1).format(d50)} dias/ano com ≥ 50 mm</div>`;
  }
  function celTiro(e) {
    const dt = e.extra.diasTiro; if (!dt) return nivel("nd", "a levantar");
    const p = dt.pct, pArred = Math.round(p * 1000) / 1000; // a faixa segue o número exibido (1 casa decimal em %)
    const cls = p === 0 ? "baixo" : pArred < 0.01 ? "medio" : "alto";
    const umACada = p > 0 ? Math.round(1 / p) : null;
    return `${nivel(cls, p === 0 ? "NENHUM DIA" : cls === "medio" ? "MENOS DE 1%" : "1% OU MAIS")}<div class="det"><b>${dt.n}</b> de ${dt.totalLetivos} dias letivos (${nf(1).format(100 * p)}%)${umACada ? `<br>≈ 1 a cada ${umACada} dias de aula` : ""}<br>tiroteio a até ${S.raioTiro} m, das 06h30 às 18h30</div>`;
  }
  function renderExposicao(T) {
    const R = chuvaRef();
    const ate = (ATE_TIROS || "").split("-").reverse().join("/");
    let h = `<h2>A que perigos cada escola está exposta?</h2>
      <p class="sub">Cada perigo aparece em linguagem simples e, sempre que possível, <b>comparado com a cidade do Rio</b>. O "nível" é só uma ajuda de leitura: as regras estão no rodapé.</p>
      <table class="semaforo"><tr><th>Escola</th><th>Calor</th><th>Inundação</th><th>Chuva forte</th><th>Tiroteios</th></tr>
      ${T.es.map((e) => `<tr><td>${esc(nomeCurto(e.p))}<br><span class="mini">${esc(e.p.territorio)}</span></td><td>${celCalor(e)}</td><td>${celInund(e)}</td><td>${celChuva(e, R)}</td><td>${celTiro(e)}</td></tr>`).join("")}
      </table>
      <details open><summary>Como ler cada coluna (e de onde vem)</summary><div class="mini">
      <p><b>Calor</b>: temperatura da <b>superfície</b> (chão e telhados) no entorno de ${S.raioCenso} m, nas manhãs de verão de 2022/23 a 2025/26 (satélite Landsat, ${D.ref_temp ? D.ref_temp.n_cenas : "?"} imagens). Comparamos com os ${D.ref_temp ? nf(0).format(D.ref_temp.n_setores_com_valor) : ""} setores censitários do Rio. <b>ALTO</b> = entre os 20% mais quentes da cidade; <b>MÉDIO</b> = acima da metade mais fresca; <b>BAIXO</b> = metade mais fresca. Não é a temperatura do ar.</p>
      <p><b>Inundação</b>: parte do entorno de ${S.raioCenso} m que fica em mancha de <b>suscetibilidade alta</b> a inundação (CPRM/Serviço Geológico do Brasil, 2017). Mostra a tendência do terreno a alagar, e não eventos registrados. <b>ALTO</b> = 25% ou mais do entorno, ou a escola dentro da mancha; <b>MÉDIO</b> = alguma parte; <b>BAIXO</b> = nenhuma (convenção do atlas).</p>
      <p><b>Chuva forte</b>: média de dias por ano com mais de 25 mm em 1 hora na <b>estação do Alerta Rio mais próxima</b>, em ${R ? R.cidade.anos.join(", ") : "–"} (anos completos), comparada com a média das ${R ? R.cidade.n : "?"} estações da cidade. <b>ACIMA</b>/<b>ABAIXO</b> = mais de 10% de diferença. Nenhuma estação fica dentro de Maré ou Manguinhos, então é um dado do entorno amplo e não da escola.</p>
      <p><b>Tiroteios</b>: porcentagem dos dias letivos (01/01/2023 a ${ate}, calendário da rede de cada escola, sem feriados) com pelo menos 1 tiroteio a até ${S.raioTiro} m no horário escolar (Fogo Cruzado). Não é o número de dias sem aula: é o risco de interrupção. Faixas: <b>nenhum dia</b>; <b>menos de 1%</b> (até cerca de 2 dias de aula por ano); <b>1% ou mais</b> (convenção do atlas). Detalhe por ano e as datas, na aba Tiroteios.</p>
      </div></details>`;
    if (R) {
      h += `<h3>Chuva forte: as estações perto das escolas comparadas com a cidade</h3><table class="comparar"><tr><th>Estação</th><th>Dias/ano &gt;25 mm em 1 h</th><th>Dias/ano ≥ 50 mm</th><th>Chuva/ano</th></tr>
        ${[...new Set(T.es.map((e) => e.extra.chuva && e.extra.chuva.cod))].filter(Boolean).map((cod) => {
          const s = D.chuva.estacoes.find((x) => x.cod === cod), c = R.comp(s);
          return `<tr><td>${esc(s.nome)}</td><td>${nf(1).format(R.media(c, "dias_chuva_forte_1h"))}</td><td>${nf(1).format(R.media(c, "dias_chuva_50mm"))}</td><td>${nf(0).format(R.media(c, "total_mm"))} mm</td></tr>`;
        }).join("")}
        <tr><td><b>Média das ${R.cidade.n} estações do Rio</b></td><td><b>${nf(1).format(R.cidade.forte)}</b></td><td><b>${nf(1).format(R.cidade.d50)}</b></td><td><b>${nf(0).format(R.cidade.total)} mm</b></td></tr></table>
        <p class="mini">Anos completos: ${R.cidade.anos.join(", ")}. Fonte: Sistema Alerta Rio. 2025 foi um ano seco em toda a cidade.</p>`;
    }
    $("#aba-exposicao").innerHTML = h;
  }

  // ---------------- painel: Justiça climática ----------------
  function renderJustica() {
    const J = D.justica;
    if (!J) { $("#aba-justica").innerHTML = falta("a levantar"); return; }
    const cols = J.territorios.concat([J.cidade]);
    const ref = J.cidade;
    const linha = (rot, k, f, maiorPior = true, nota = "", comparar = true) => {
      return `<tr><td>${rot}${nota ? `<br><span class="mini">${nota}</span>` : ""}</td>${cols.map((c, i) => {
        const v = c[k];
        if (v === null || v === undefined) return `<td>${i === cols.length - 1 ? "–" : falta("–")}</td>`;
        const pior = comparar && i < cols.length - 1 && ref[k] !== null && ref[k] !== undefined && (maiorPior ? v > ref[k] * 1.1 : v < ref[k] * 0.9);
        return `<td class="${pior ? "destaque" : ""}">${f(v)}</td>`;
      }).join("")}</tr>`;
    };
    const ano = "2025";
    const T0 = J.territorios.find((t) => t.nome === "Maré"), T1 = J.territorios.find((t) => t.nome === "Manguinhos");
    let h = `<h2>Justiça climática: quem mora onde o risco é maior?</h2>
      <p class="sub"><b>Justiça climática</b> é a ideia de que os efeitos do clima (calor, chuva extrema, alagamento) <b>não atingem todo mundo igual</b>. Pesam mais sobre quem tem menos renda, menos árvores e menos infraestrutura por perto, e muitas vezes sobre populações negras e sobre mulheres que cuidam sozinhas da casa e dos filhos. O <b>IPCC</b> (painel de clima da ONU) chama isso de <b>vulnerabilidade diferenciada</b>: o mesmo perigo vira risco maior onde a sensibilidade é maior e a capacidade de adaptação é menor.</p>
      <h3>Maré e Manguinhos comparados com a cidade</h3>
      <table class="comparar"><tr><th></th>${cols.map((c) => `<th>${esc(c.nome.replace("Demais bairros da área de estudo", "Bairros vizinhos*").replace("Cidade do Rio de Janeiro", "Cidade do Rio"))}</th>`).join("")}</tr>
      ${linha("Moradores", "pop", (v) => nf(0).format(v), false, "", false)}
      <tr><td colspan="${cols.length + 1}" style="color:var(--S);font-weight:600;padding-top:10px">Quem mora ali</td></tr>
      ${linha("Pessoas pretas e pardas", "pct_pp", fmt.pct)}
      ${linha("Mulheres pretas e pardas (% da população)", "pct_mulh_pp", fmt.pct)}
      ${linha("Domicílios chefiados por mulheres", "pct_resp_mulh", fmt.pct)}
      ${linha("Mulher responsável sem cônjuge, com filhos", "pct_maes_solo", fmt.pct, true, "mães que cuidam sozinhas da casa")}
      ${linha("Renda mediana do responsável", "renda_med", fmt.brl, false, "média, ponderada por domicílios, das medianas dos setores")}
      ${linha("Crianças de 0 a 4 anos", "pct_04", fmt.pct)}
      <tr><td colspan="${cols.length + 1}" style="color:var(--E);font-weight:600;padding-top:10px">A que estão expostos</td></tr>
      ${linha("Moradores nos 20% de setores mais quentes do Rio", "pct_pop_setores_quentes", fmt.pct, true, "na cidade, ≈ 20% por definição")}
      ${linha("Diferença de temperatura de superfície", "lst_dif", fmt.c, true, "vs. mediana dos setores do Rio")}
      ${linha("Área com suscetibilidade alta a inundação", "pct_area_inund", fmt.pct, true, "CPRM; não há o dado para a cidade inteira")}
      ${linha("Moradores em área de suscetibilidade alta a inundação", "pct_pop_inund", fmt.pct)}
      <tr><td>Tiroteios por 10 mil moradores em ${ano}</td>${cols.map((c) => `<td>${c.tiros_por_10mil_hab_ano ? nf(1).format(c.tiros_por_10mil_hab_ano[ano]) : "–"}</td>`).join("")}</tr>
      <tr><td colspan="${cols.length + 1}" style="color:var(--C);font-weight:600;padding-top:10px">O que ajuda a enfrentar</td></tr>
      ${linha("Moradores em quadras com árvores", "pct_arv", fmt.pct, false)}
      </table>
      <p class="mini">Em <span style="color:#ffb38a;font-weight:700">laranja</span>: pior que a cidade em mais de 10%. *Bairros vizinhos = os ${J.territorios[2] ? esc(String(J.territorios[2].bairros)) : ""} que cabem inteiros na área do mapa. ${esc(J.nota)}</p>`;
    if (T0 && T1) {
      const r = (a, b) => (b ? nf(0).format((100 * a) / b) + "%" : "–");
      h += `<h3>Leitura em poucas frases</h3>
        <div class="leitura">Na <b>Maré</b> e em <b>Manguinhos</b>, a renda típica do responsável equivale a cerca de <b>${r(T0.renda_med, J.cidade.renda_med)}</b> e <b>${r(T1.renda_med, J.cidade.renda_med)}</b> da média da cidade.</div>
        <div class="leitura">Só <b>${fmt.pct(T0.pct_arv)}</b> (Maré) e <b>${fmt.pct(T1.pct_arv)}</b> (Manguinhos) dos moradores vivem em quadras com árvores, contra <b>${fmt.pct(J.cidade.pct_arv)}</b> na cidade. Menos sombra significa menos proteção contra o calor.</div>
        ${T0.pct_pop_inund !== undefined ? `<div class="leitura"><b>${fmt.pct(T0.pct_pop_inund)}</b> dos moradores da Maré e <b>${fmt.pct(T1.pct_pop_inund)}</b> dos de Manguinhos vivem em setores de suscetibilidade alta a inundação. Nos bairros vizinhos são <b>${fmt.pct(J.territorios[2].pct_pop_inund)}</b>.</div>` : ""}
        <div class="leitura">Os domicílios de <b>mulheres sem cônjuge com filhos</b> são <b>${fmt.pct(T0.pct_maes_solo)}</b> na Maré e <b>${fmt.pct(T1.pct_maes_solo)}</b> em Manguinhos, contra <b>${fmt.pct(J.cidade.pct_maes_solo)}</b> na cidade. Em enchentes, ondas de calor e operações policiais, são essas mulheres que mais acumulam o cuidado com crianças fora da escola.</div>
        <div class="leitura">As <b>mulheres pretas e pardas</b> são <b>${fmt.pct(T0.pct_mulh_pp)}</b> da população da Maré e <b>${fmt.pct(T1.pct_mulh_pp)}</b> da de Manguinhos, contra <b>${fmt.pct(J.cidade.pct_mulh_pp)}</b> na cidade.</div>
        <div class="leitura"><b>Calor:</b> a Maré fica perto da mediana da cidade (${fmt.c(T0.lst_dif)}), provavelmente pela proximidade da Baía de Guanabara. Manguinhos fica ${fmt.c(T1.lst_dif)}, e <b>${fmt.pct(T1.pct_pop_setores_quentes)}</b> dos seus moradores vivem nos 20% de setores mais quentes do Rio. O calor também aparece escola a escola, na aba Exposição.</div>`;
    }
    const cm = (D.contexto_municipal || []).find((c) => c.id === "adapta_inundacao");
    h += `<h3>Projeções do clima (AdaptaBrasil MCTI)</h3>
      ${cm ? `<div class="card">Índice de risco para <b>inundações, enxurradas e alagamentos</b> do município do Rio: <b style="font-size:18px">${nf(2).format(cm.valor)}</b> <span class="badge b-estimada">${esc(cm.classe)}</span> <span class="mini">(cenário presente; 0 a 1)</span></div>` : ""}
      <p>O <a href="https://painel.adaptabrasil.mcti.gov.br/cenarios-climaticos" target="_blank" rel="noopener">Painel de Cenários Climáticos do AdaptaBrasil</a> mostra como o clima pode mudar com 1,5 °C, 2 °C, 3 °C e 4 °C de aquecimento global, em três cenários de emissões (SSP1-2.6, SSP2-4.5 e SSP5-8.5). Os indicadores mais ligados às escolas são:</p>
      <ul class="mini"><li><b>Duração de períodos quentes</b> e <b>maior temperatura máxima</b>: ondas de calor mais longas significam mais dias de aula em salas quentes.</li>
      <li><b>Máxima precipitação em 1 dia</b> e <b>em 5 dias</b>: chuvas extremas são as que alagam ruas e interrompem o caminho até a escola.</li></ul>
      <p class="mini">O painel apresenta as projeções em mapa. O atlas não reproduz números de projeção: para citá-los, consulte o painel e informe o indicador, o cenário de emissões e o nível de aquecimento escolhidos.</p>
      ${PUB ? "" : `      <h3>O que ainda falta para olhar gênero dentro das escolas</h3>
      <p class="mini">O Censo 2022 dá o retrato de gênero do <b>território</b>. Para as <b>escolas</b>, as matrículas por sexo e por cor/raça estão nos microdados do Censo Escolar (INEP), que ainda não foram processados (a levantar). As vítimas de tiroteio por gênero também existem na base do Fogo Cruzado; para isso, é preciso baixar os tiroteios de novo guardando esse campo.</p>`}`;
    $("#aba-justica").innerHTML = h;
  }

  // ---------------- painel: Índice ----------------
  function renderIndice(T) {
    const { es, res, rk, rob, valores } = T;
    const w = normPesos();
    let h = `<h2>Índice de vulnerabilidade (comparativo entre as ${es.length} escolas)</h2>
      <p class="sub">0 = a menos vulnerável <i>deste grupo</i>, 1 = a mais vulnerável. Não é uma nota absoluta. Veja a aba Método.</p>
      <div class="seg" id="segModo" style="margin:8px 0">
        <button data-v="completo" class="${S.modo === "completo" ? "on" : ""}">Só indicadores completos</button>
        <button data-v="exploratorio" class="${S.modo === "exploratorio" ? "on" : ""}">Exploratório</button></div>
      ${S.modo === "exploratorio" ? `<div class="alerta">Modo exploratório: entram indicadores com dado em pelo menos 2 escolas. Escolas com menos dados ficam comparadas por menos indicadores. Use só para olhar, não para concluir.</div>` : ""}
      <h3>Pesos das dimensões</h3><div class="pesos">
      ${["E", "S", "C"].map((d) => `<span style="color:var(--${d})">${DIMS[d]}</span><input type="range" min="0" max="10" step="1" value="${S.pesos[d]}" data-d="${d}"><span class="n">${Math.round(w[d] * 100)}%</span>`).join("")}
      </div><div class="linha-btn"><button class="btn" id="pesosIguais">Pesos iguais</button></div>`;
    if (!res.dimsOk.length) {
      h += `<div class="alerta perigo">Ainda não há nenhuma dimensão com indicadores completos para as ${es.length} escolas, então o índice não pode ser calculado com honestidade. Veja na tabela abaixo o que falta. Os principais pendentes são a posição e o levantamento da escola Bartolomeu, a temperatura (script 02) e os tiroteios (script 03).</div>`;
    } else {
      if (res.dimsOk.length < 3) h += `<div class="alerta">Índice <b>parcial</b>: calculado com ${res.dimsOk.length} de 3 dimensões (${res.dimsOk.map((d) => DIMS[d]).join(", ")}). As outras ainda não têm indicador completo.</div>`;
      const ordem = es.map((e, i) => i).filter((i) => res.porEscola[i].indice !== null).sort((a, b) => res.porEscola[b].indice - res.porEscola[a].indice);
      const somaW = res.dimsOk.reduce((a, d) => a + w[d], 0);
      h += `<h3>Ranking (contribuição de cada dimensão)</h3>`;
      if (es.some((e) => ["estimada", "conferir"].includes(e.p.coord_status)))
        h += `<p class="mini"><span style="color:var(--conf)">⚠</span> = coordenada estimada ou a conferir: a posição pode mudar quando a coordenada for corrigida.</p>`;
      ordem.forEach((i) => {
        const pe = res.porEscola[i];
        const fraca = ["estimada", "conferir"].includes(es[i].p.coord_status);
        h += `<div class="barra-idx"><span class="nome" title="${esc(es[i].p.nome)}${fraca ? " – coordenada " + STATUS_TXT[es[i].p.coord_status] : ""}">${rk[i]}º ${esc(nomeCurto(es[i].p))}${fraca ? ` <span style="color:var(--conf)">⚠</span>` : ""}</span><div class="trilho">
          ${res.dimsOk.map((d) => `<span style="width:${(pe.dim[d] * w[d] / somaW) * 100}%;background:var(--${d})" title="${DIMS[d]}: ${fmt.n2(pe.dim[d])}"></span>`).join("")}</div>
          <span class="val">${fmt.n2(pe.indice)}</span></div>`;
      });
      if (rob) {
        const n = es.length;
        h += `<h3>Robustez: posição em 1.500 sorteios de pesos</h3>
          <p class="mini">Barra = faixa de posições em 90% dos sorteios · ponto = posição mais típica (mediana). Barra curta = posição firme.</p>`;
        ordem.forEach((i) => {
          const r = rob[i]; const x = (k) => ((k - 1) / (n - 1)) * 100;
          h += `<div class="rob"><span class="nome">${esc(nomeCurto(es[i].p))}</span><div class="eixo">
            <span class="faixa" style="left:${x(r.p05)}%;width:${Math.max(2, x(r.p95) - x(r.p05))}%"></span>
            <span class="ponto" style="left:${x(r.p50)}%" title="mediana ${r.p50}º; 90%: ${r.p05}º a ${r.p95}º; 1º lugar em ${Math.round(r.pctPrimeiro * 100)}% dos sorteios"></span></div></div>`;
        });
        h += `<div class="rob-eixo"><div></div><div>${Array.from({ length: n }, (_, k) => `<span>${k + 1}º</span>`).join("")}</div></div>
          <p class="mini">← mais vulnerável · menos vulnerável →</p>`;
      }
    }
    // tabela de indicadores
    h += `<h3>Indicadores: origem, qualidade e o que falta</h3><table class="t"><tr><th>Indicador</th><th>Escolas com dado</th><th>No índice?</th></tr>`;
    IND.forEach((ind) => {
      const vals = valores[ind.id];
      const nOk = vals.filter((v) => v !== null && v !== undefined).length;
      const sem = es.filter((e, k) => vals[k] === null || vals[k] === undefined).map((e) => nomeCurto(e.p));
      const conf = es.filter((e) => e.qual[ind.id] && e.qual[ind.id] !== "aberta").map((e) => nomeCurto(e.p));
      const entra = res.usados.includes(ind.id);
      h += `<tr><td><span style="color:var(--${ind.dim})">●</span> ${ind.nome}<br><span class="mini">${ind.esc === "escola" ? "dado da escola" : "dado do território"} · ${ind.dir > 0 ? "mais = mais vulnerável" : "mais = menos vulnerável (invertido)"}
        ${sem.length ? `<br>Falta: ${sem.join(", ")}` : ""}${conf.length ? `<br>${PUB ? "Não consta no Censo Escolar da escola" : "A conferir"}: ${conf.join(", ")}` : ""}
        ${ind.id === "alag" ? "<br>Nenhuma base aberta de pontos de alagamento carregada (ver README)." : ""}
        ${ind.ampMin && !entra && nOk ? `<br><b>Fora do índice:</b> ${ind.motivoAmp}.` : ""}
        ${nOk === es.length && !entra && !ind.ampMin && new Set(vals).size === 1 ? `<br><b>Fora do índice:</b> o valor é igual para todas as escolas (${ind.f(vals[0])}), então não diferencia nenhuma.` : ""}</span></td>
        <td class="n">${nOk}/${es.length}</td><td>${entra ? "sim" : `<span class="falta">não</span>`}</td></tr>`;
    });
    h += `</table>`;
    // exposição múltipla
    h += `<h3>Exposição múltipla</h3><table class="t"><tr><th>Escola</th><th>Calor · Violência · Inundação${PUB ? "" : " · Alagamento"}</th><th>Total</th></tr>`;
    es.forEach((e) => { const m = multipla(e); h += `<tr><td>${esc(nomeCurto(e.p))}</td><td>${dotsMultipla(m)}</td><td class="n">${m.sim} de ${m.medidos} medidos</td></tr>`; });
    h += `</table><p class="mini">● preenchido = perigo presente · ○ vazio = ausente${PUB ? "" : " · hachurado = a levantar"}.</p>`;
    // spearman
    h += `<details><summary>Correlação de Spearman entre dimensões (exploratória)</summary>
      <div class="alerta">Com 7 escolas, a correlação muda muito com uma única escola. Use só para levantar perguntas.</div>`;
    const pares = [["E", "S"], ["E", "C"], ["S", "C"]];
    h += `<table class="t"><tr><th>Par</th><th>ρ</th><th>n</th></tr>`;
    pares.forEach(([a, b]) => {
      const r = C.spearman(res.porEscola.map((x) => x.dim[a]), res.porEscola.map((x) => x.dim[b]));
      h += `<tr><td>${DIMS[a]} × ${DIMS[b]}</td><td class="n">${r.rho === null ? falta("n insuficiente") : fmt.n2(r.rho)}</td><td class="n">${r.n}</td></tr>`;
    });
    h += `</table></details>`;
    $("#aba-indice").innerHTML = h;
    $$("#segModo button").forEach((b) => (b.onclick = () => { S.modo = b.dataset.v; desenharTudo(); }));
    $$(".pesos input").forEach((r) => {
      r.oninput = () => {
        S.pesos[r.dataset.d] = +r.value; const w2 = normPesos();
        $$(".pesos .n").forEach((s, k) => (s.textContent = Math.round(w2[["E", "S", "C"][k]] * 100) + "%"));
      };
      r.onchange = () => renderPainel();
    });
    $("#pesosIguais").onclick = () => { S.pesos = { E: 5, S: 5, C: 5 }; renderPainel(); };
  }

  // ---------------- painel: Pontos ----------------
  function renderPontos() {
    if (PUB) { $("#aba-pontos").innerHTML = ""; return; }
    let h = `<h2>Pontos do atlas</h2><p class="sub">Escolas e parceiros. Para ajustar uma posição: <b>Posicionar</b> e depois clique no mapa ou arraste o marcador, ou cole uma coordenada ou um link longo do Google Maps.</p>
      <div class="alerta info">Suas alterações ficam salvas <b>só neste navegador</b>. Para torná-las permanentes, clique em <b>Exportar pontos.csv</b> e substitua o arquivo <code>dados/entrada/pontos.csv</code> (passo a passo no README).</div>
      <div class="linha-btn"><button class="btn pri" id="expPontos">Exportar pontos.csv</button><button class="btn" id="limparEd">Desfazer todas as minhas edições</button></div>
      <p class="mini">Legenda: ${["aberta", "conferir", "estimada", "definida", "sem_posicao"].map(badge).join(" ")}</p>`;
    pontos().forEach((p) => {
      h += `<div class="card"><b>${esc(p.nome)}</b> <span class="mini">${p.tipo === "escola" ? "escola" : "parceiro"} · ${p.territorio}</span><br>
        ${badge(p.coord_status)} ${temPos(p) ? `<span class="mini">${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}</span>` : ""}
        <div class="mini" style="margin:4px 0">${esc(p.endereco)}<br>${esc(p.coord_fonte)}</div>
        <div class="linha-btn"><button class="btn ${S.editando === p.id ? "pri" : ""}" data-ed="${p.id}">${S.editando === p.id ? "Concluir" : "Posicionar no mapa"}</button>
        ${EDITS.pontos[p.id] ? `<button class="btn" data-desf="${p.id}">Voltar ao original</button>` : ""}</div>
        <div style="display:flex;gap:6px"><input class="txt" placeholder="Cole: -22.86, -43.24  ou link do Google Maps" data-cola="${p.id}"><button class="btn" data-apl="${p.id}">Aplicar</button></div></div>`;
    });
    $("#aba-pontos").innerHTML = h;
    $$("[data-ed]").forEach((b) => (b.onclick = () => iniciarEdicao(b.dataset.ed)));
    $$("[data-desf]").forEach((b) => (b.onclick = () => { delete EDITS.pontos[b.dataset.desf]; salvarEdits(); desenharTudo(); }));
    $$("[data-apl]").forEach((b) => (b.onclick = () => {
      const inp = $(`[data-cola="${b.dataset.apl}"]`); const c = C.lerCoordenada(inp.value);
      if (!c) { alert("Não reconheci a coordenada. Exemplos: -22.8663, -43.2424 ou um link do Google Maps com @lat,lng ou !3d…!4d…"); return; }
      if (c.origem.includes("centro da tela")) alert("Atenção: o link só tinha @lat,lng, que é o CENTRO DA TELA do Google Maps, não necessariamente o lugar. Prefira o link copiado depois de clicar no lugar (com !3d…!4d…). A coordenada foi aplicada; confira no mapa.");
      definirCoord(b.dataset.apl, c.lat, c.lng, c.origem); voarPara(b.dataset.apl);
    }));
    $("#expPontos").onclick = exportarPontos;
    $("#limparEd").onclick = () => { if (confirm("Desfazer todas as posições que você definiu neste navegador?")) { EDITS.pontos = {}; salvarEdits(); desenharTudo(); } };
  }
  function csvLinha(arr) { return arr.map((v) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(","); }
  function baixar(nome, texto) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + texto], { type: "text/csv;charset=utf-8" }));
    a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function exportarPontos() {
    const cols = ["id", "tipo", "nome", "territorio", "rede", "inep", "endereco", "bairro_cadastro", "lat", "lng", "coord_status", "coord_fonte"];
    baixar("pontos.csv", [cols.join(",")].concat(pontos().map((p) => csvLinha(cols.map((c) => p[c])))).join("\n") + "\n");
  }

  // ---------------- painel: Ocorrências ----------------
  function renderOcorrencias() {
    let h = `<h2>Tiroteios no entorno das escolas</h2>`;
    if (!temTiros) {
      h += `<div class="alerta">Os dados de tiroteios ainda não foram carregados.</div>`;
    } else {
      const raios = [250, 300, 500, 1000];
      h += `<p class="sub">Fonte: Instituto Fogo Cruzado (API). ${D.tiroteios.length} ocorrências na área de estudo desde jan/2023. Contagem pela posição de cada escola no mapa.</p>
        <h3>Tiroteios por raio (todo o período)</h3><table class="t"><tr><th>Escola</th>${raios.map((r) => `<th class="n">${r} m</th>`).join("")}</tr>`;
      escolas().forEach((p) => {
        h += `<tr><td>${esc(nomeCurto(p))}</td>${raios.map((r) => `<td class="n">${temPos(p) ? C.tiroteiosNoRaio(D.tiroteios, p.lat, p.lng, r).length : "–"}</td>`).join("")}</tr>`;
      });
      h += `</table>`;
      const anos = [...new Set(D.tiroteios.map((t) => t.d.slice(0, 4)))].sort();
      const ate = (ATE_TIROS || "").split("-").reverse().join("/");
      h += `<h3>Dias de aula em risco: dias letivos com tiroteio a até ${S.raioTiro} m, das 06h30 às 18h30</h3>
        <div class="card mini"><b>Como ler.</b> Cada célula mostra <b>em quantos dias letivos</b> houve ao menos um tiroteio perto da escola no horário escolar, <b>de quantos dias letivos</b> houve no ano.
        Exemplo: "12 de 200 (6%)" quer dizer que, em 12 dos 200 dias de aula do ano, houve tiroteio a até ${S.raioTiro} m da escola durante o turno.<br>
        <b>Isso não é o número de dias sem aula.</b> Mostra os dias em que a aula <b>correu risco</b> de ser interrompida. Se a escola fechou ou não, só ela ou a secretaria sabem.<br>
        <b>Período:</b> 01/01/2023 a ${ate} (data do download). Valem os dias úteis dentro do calendário letivo da rede de cada escola, sem feriados nem pontos facultativos.</div>
        <table class="t"><tr><th>Escola (rede)</th>${anos.map((a) => `<th class="n">${a}${a === "2025" ? " ★" : ""}</th>`).join("")}<th class="n">Total</th></tr>`;
      const T = calcularTudo();
      T.es.forEach((e) => {
        const p = e.p, dt = e.extra.diasTiro;
        if (!dt) { h += `<tr><td>${esc(nomeCurto(p))}</td><td colspan="${anos.length + 1}">–</td></tr>`; return; }
        h += `<tr><td>${esc(nomeCurto(p))}<br><span class="mini">${redeDe(p)}</span></td>${anos.map((a) => {
          const x = dt.porAno[a];
          if (!x) return `<td class="n">–</td>`;
          return `<td class="n"><b>${x.com}</b> de ${x.letivos}<br><span class="mini">${nf(0).format(100 * x.pct)}% · cal. ${statusCal(redeDe(p), a)}</span></td>`;
        }).join("")}<td class="n"><b>${dt.n}</b> de ${dt.totalLetivos}<br><span class="mini">${nf(1).format(100 * dt.pct)}%</span></td></tr>`;
      });
      h += `</table><p class="mini">★ 2025 = ano de atuação do projeto. ${anos.includes(ATE_TIROS.slice(0, 4)) ? `${ATE_TIROS.slice(0, 4)} vai só até ${ate}.` : ""}
        Origem do calendário: <b>oficial</b> = lido na resolução da SME; <b>oficial_imagem</b> = lido da imagem do calendário oficial (conferir); <b>secundario</b> = fonte não oficial; <b>aproximado</b> = calendário do ano não localizado, então usamos datas aproximadas (para a rede estadual em 2023 e 2025, as datas da rede municipal).</p>
        <details><summary>Ver as datas dos dias letivos com tiroteio, por escola</summary>${T.es.filter((e) => e.extra.diasTiro).map((e) => `<p class="mini"><b>${esc(nomeCurto(e.p))}:</b> ${e.extra.diasTiro.datas.map((d) => d.split("-").reverse().join("/")).join(", ") || "nenhum"}</p>`).join("")}</details>`;
    }
    if (!PUB) h += `<h3>Dias de aula perdidos informados pela escola</h3>
      <p class="sub">Só a secretaria ou a escola têm esse dado. Preencha apenas se tiver uma fonte. Nada é estimado aqui.</p><table class="t">`;
    escolas().forEach((p) => {
      const de = (D.dados_escola[p.id] || {}).dias_perdidos_informados;
      const v = EDITS.dias[p.id] ?? (de ? de.valor : "");
      h += `<tr><td>${esc(nomeCurto(p))}</td><td style="width:110px"><input class="txt" type="number" min="0" data-dias="${p.id}" value="${v ?? ""}" placeholder="—"></td></tr>`;
    });
    h += `</table><div class="linha-btn"><button class="btn" id="expDias">Exportar linhas para dados_escola.csv</button></div>`;
    $("#aba-ocorrencias").innerHTML = h;
    $$("[data-dias]").forEach((i) => (i.onchange = () => {
      if (i.value === "") delete EDITS.dias[i.dataset.dias]; else EDITS.dias[i.dataset.dias] = +i.value;
      salvarEdits(); renderFicha(calcularTudo());
    }));
    $("#expDias").onclick = () => {
      const linhas = Object.entries(EDITS.dias).map(([id, v]) => csvLinha([id, "dias_perdidos_informados", v, "informado", "(fonte: escola/secretaria – preencher)", ""]));
      if (!linhas.length) { alert("Nenhum valor preenchido."); return; }
      baixar("dias_perdidos_linhas.csv", "id,campo,valor,status,fonte,observacao\n" + linhas.join("\n") + "\n");
    };
  }

  // ---------------- painel: Contexto ----------------
  function renderContexto() {
    const fonte = (id) => (D.fontes || []).find((f) => f.id === id) || {};
    let h = `<h2>Contexto: território e eventos do projeto</h2>
      <div class="alerta info"><b>Atenção à escala.</b> Os números abaixo são do <b>território inteiro</b> (todas as escolas da Maré ou de Manguinhos) e vêm de relatórios em que os nomes das escolas são sigilosos. Eles <b>não</b> são dados das 7 escolas do projeto.</div>
      <h3>Risco climático do município (AdaptaBrasil MCTI)</h3>
      ${(D.contexto_municipal || []).filter((c) => c.valor !== null).map((c) => `<div class="card"><b>${esc(c.nome)}</b><br>
        ${c.valor === null ? falta("a levantar") : `<span style="font-size:22px;font-weight:650">${nf(2).format(c.valor)}</span> <span class="badge b-estimada">${esc(c.classe)}</span> <span class="mini">(faixa ${esc(c.faixa_classe || "")}, cenário ${esc(c.cenario)})</span>`}
        <p class="mini">${esc(c.escala)} · ${esc(c.fonte)} · <a href="${c.link}" target="_blank" rel="noopener">link</a>${c.nota ? "<br>" + esc(c.nota) : ""}</p></div>`).join("")}
      <p class="mini">Índice oficial, mas <b>municipal</b>: não diferencia as escolas entre si, por isso fica fora do índice do atlas. Serve para dizer que o Rio, como um todo, já é classificado como de risco alto para inundações.</p>
      <h3>Suscetibilidade a inundação e deslizamento (CPRM / SGB)</h3>
      <p>Manchas de <b>suscetibilidade alta</b> das <i>Cartas de Suscetibilidade a Movimentos Gravitacionais de Massa e Inundações</i> (CPRM, 2017). Mostram onde o terreno tem propensão natural a alagar ou deslizar. Não são registros de eventos e não levam em conta obras de drenagem. No mapa aparecem em azul (inundação) e em contorno lilás (deslizamento).</p>
      ${D.chuva ? `<h3>Chuva medida pelo Alerta Rio (estações mais próximas)</h3>
      <p class="mini">Totais por ano e eventos intensos. Fonte: ${esc(D.chuva.fonte)}, baixado em ${esc(D.chuva.baixado_em)}. As estações ficam de 2,6 a 4,8 km das escolas. ${D.chuva.estacoes[0].anos.some((a) => a.ate.slice(5) !== "12-31") ? "O ano corrente está incompleto." : ""}</p>
      <table class="t"><tr><th>Estação</th>${D.chuva.estacoes[0].anos.map((a) => `<th class="n">${a.ano}</th>`).join("")}</tr>
      ${D.chuva.estacoes.filter((s) => [9, 32, 23, 8, 7].includes(s.cod)).map((s) => `<tr><td>${esc(s.nome)}</td>${s.anos.map((a) => `<td class="n">${nf(0).format(a.total_mm)} mm<br><span class="mini">${a.dias_chuva_50mm} d ≥50 mm · ${a.dias_chuva_forte_1h} d &gt;25 mm/h</span></td>`).join("")}</tr>`).join("")}</table>
      <div class="card"><b>Chuva nos dias em que a aula magna foi cancelada</b><br>
      ${Object.keys(D.chuva.estacoes[0].eventos || {}).map((dd) => `${dd.split("-").reverse().join("/")}: ${D.chuva.estacoes.filter((s) => [9, 32, 23, 8, 7].includes(s.cod)).map((s) => `${esc(s.nome)} ${s.eventos[dd] === null || s.eventos[dd] === undefined ? "–" : nf(1).format(s.eventos[dd]) + " mm"}`).join(" · ")}`).join("<br>")}
      <p class="mini">Em 07/08/2026 quase não choveu nas estações próximas: o cancelamento foi <b>preventivo</b>, por causa do <b>alerta</b> (ventos fortes e chuva previstos). Por isso o evento é registrado como "alerta climático", e não como "chuva".</p></div>` : ""}
      <h3>Educação Sob Cerco (dados de 2022)</h3>
      <table class="t"><tr><th>Território</th><th class="n">Tiroteios em ações policiais na vizinhança de escolas públicas</th><th class="n">Nº de escolas</th></tr>
      <tr><td>Maré</td><td class="n">276</td><td class="n">45</td></tr><tr><td>Manguinhos</td><td class="n">42</td><td class="n">7</td></tr></table>
      <p class="mini">Fonte: ${esc(fonte("es1").autor)}. <i>${esc(fonte("es1").titulo)}</i>, Tabela 1. ${esc(fonte("es1").ano)}.</p>
      <h3>Percursos Interrompidos</h3>
      <p>Usa um perímetro de <b>250 m</b> em torno de cada escola e olha para dias letivos, das <b>06h30 às 18h30</b> (período jan/2023 a jul/2025). Mede <b>interrupções de transporte</b> causadas pela violência armada. O atlas adota o mesmo raio e horário para contar tiroteios, mas a medida é outra.</p>
      <p class="mini">Fonte: ${esc(fonte("percursos").autor)}. <i>${esc(fonte("percursos").titulo)}</i>. ${esc(fonte("percursos").ano)}.</p>
      ${PUB ? "" : `<h3>Relatório Anual 2025 (Fogo Cruzado)</h3>
      <div class="alerta">A Maré aparece nos rankings de bairros da página 30, mas a página tem três rankings lado a lado; número a conferir no PDF antes de citar.</div>`}
      <h3>Eventos que interromperam o projeto</h3><div class="timeline">`;
    (D.eventos || []).forEach((ev) => {
      const clima = ev.tipo_perigo === "alerta_climatico";
      h += `<div class="ev ${clima ? "clima" : ""}"><b>${ev.data.split("-").reverse().join("/")}</b> · ${esc(ev.atividade)} · <span class="badge" style="color:${clima ? "#56ccf2" : "var(--E)"}">${clima ? "alerta climático" : "violência armada"}</span>
        <p>${esc(ev.descricao)}</p><p class="mini">Fonte: ${esc(ev.fonte_veiculo)}, ${esc(ev.fonte_ano)} · ${ev.fonte_link.startsWith("http") ? `<a href="${ev.fonte_link}" target="_blank" rel="noopener">link</a>` : esc(ev.fonte_link)}</p></div>`;
    });
    h += `</div><div class="card"><b>Exposição múltipla do projeto:</b> dois perigos de natureza diferente, violência armada e clima, cancelaram a <b>mesma atividade</b> em menos de um ano. É por isso que o atlas soma perigos em vez de olhar um de cada vez.</div>
      <h3>Território do projeto × bairro do cadastro</h3><table class="t"><tr><th>Escola</th><th>Território</th><th>Bairro cadastral</th></tr>
      ${escolas().map((p) => `<tr><td>${esc(nomeCurto(p))}</td><td>${p.territorio}</td><td>${esc(p.bairro_cadastro)}${p.territorio !== p.bairro_cadastro ? " ⚠" : ""}</td></tr>`).join("")}</table>`;
    $("#aba-contexto").innerHTML = h;
  }

  // ---------------- painel: Método ----------------
  function renderMetodo() {
    $("#aba-metodo").innerHTML = window.ATLAS_METODO;
    const aut = (window.ATLAS_CONFIG || {}).autoria || {};
    const am = document.getElementById("autoriaMetodo"); if (am) am.innerHTML = esc(aut.creditos || aut.linha || "") + (aut.ano ? " (" + esc(aut.ano) + ")" : "");
    const st = D.status || {};
    let h = `<table class="t"><tr><th>Fonte</th><th>Escala</th></tr>`;
    (D.fontes || []).forEach((f) => {
      h += `<tr><td><b>${esc(f.autor)}</b>. <i>${esc(f.titulo)}</i>. ${esc(f.ano)}. ${f.link.startsWith("http") ? `<a href="${f.link}" target="_blank" rel="noopener">${esc(f.link)}</a>` : esc(f.link)}${f.nota ? `<br><span class="mini">${esc(f.nota)}</span>` : ""}</td><td class="mini">${esc(f.escala)}</td></tr>`;
    });
    h += `</table>` + (PUB ? `<p class="mini">Dados atualizados em ${D.gerado_em.split("-").reverse().join("/")}.</p>` : `<h3>Situação dos dados nesta versão (${D.gerado_em})</h3><ul>${Object.entries(st).map(([k, v]) => `<li><b>${k}</b>: ${esc(v)}</li>`).join("")}</ul>`);
    $("#listaFontes").innerHTML = h;
  }

  // ---------------- orquestração ----------------
  function renderPainel() {
    const T = calcularTudo();
    renderFicha(T); renderIndice(T); renderExposicao(T);
  }
  function desenharTudo() {
    if (!S.escola) S.escola = escolas()[0].id;
    desenharRaios(); desenharMarcadores(); desenharLegenda();
    renderPainel(); renderPontos(); renderOcorrencias();
  }
  function abrirAba(id) {
    $$(".abas button").forEach((b) => b.classList.toggle("on", b.dataset.aba === id));
    $$(".aba").forEach((s) => s.classList.toggle("on", s.id === "aba-" + id));
  }

  if (PUB) { const bp = document.querySelector('.abas [data-aba="pontos"]'); if (bp) bp.style.display = "none"; }
  const aut = CFG.autoria || {};
  const elAut = document.getElementById("autoria"); if (elAut && aut.linha) elAut.textContent = aut.linha + (aut.ano ? " · " + aut.ano : "");
  $$(".abas button").forEach((b) => (b.onclick = () => abrirAba(b.dataset.aba)));
  $("#selCamada").value = S.camada;
  $("#selCamada").onchange = (e) => { S.camada = e.target.value; aplicarCamada(); };
  $("#selRaioCenso").onchange = (e) => { S.raioCenso = +e.target.value; desenharTudo(); };
  $("#selRaioTiro").onchange = (e) => { S.raioTiro = +e.target.value; desenharTudo(); };
  $$("#segFundo button").forEach((b) => (b.onclick = () => { S.fundo = b.dataset.v; $$("#segFundo button").forEach((x) => x.classList.toggle("on", x === b)); aplicarFundo(); }));
  $("#chk3d").onchange = (e) => { S.tresD = e.target.checked; aplicar3D(); };
  if (!temTemp) { const o = $('#selCamada option[value="lst_dif"]'); o.textContent += " — a levantar"; }

  renderContexto(); renderMetodo(); renderJustica();
  // painel funciona mesmo antes do mapa carregar
  S.escola = escolas()[0].id; renderPainel(); renderPontos(); renderOcorrencias(); desenharLegenda();
  window.__atlas = { S, calcularTudo, pontos, map };
})();
