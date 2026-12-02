/* =====================================================================
   Motor de cálculo do atlas (sem interface).
   Tudo aqui é estatística DESCRITIVA para n = 7 escolas:
   médias ponderadas no raio, normalização min-max, médias por dimensão,
   sorteio de pesos (robustez) e Spearman exploratório.
   ===================================================================== */
(function () {
  "use strict";

  // ---------- geometria ----------
  const R_TERRA = 6371008.8;
  function distM(lat1, lng1, lat2, lng2) {
    const r = Math.PI / 180;
    const dLat = (lat2 - lat1) * r, dLng = (lng2 - lng1) * r;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2;
    return 2 * R_TERRA * Math.asin(Math.sqrt(a));
  }
  function circulo(lat, lng, raio, n = 72) {
    const coords = [];
    for (let i = 0; i <= n; i++) {
      const ang = (i / n) * 2 * Math.PI;
      const dLat = (raio * Math.cos(ang)) / 111320;
      const dLng = (raio * Math.sin(ang)) / (111320 * Math.cos((lat * Math.PI) / 180));
      coords.push([lng + dLng, lat + dLat]);
    }
    return { type: "Polygon", coordinates: [coords] };
  }

  // ---------- leitura de coordenadas coladas ----------
  // Aceita "-22.86, -43.24", link do Google Maps com !3d..!4d.. (local exato do lugar)
  // ou @lat,lng (centro da tela do mapa — menos preciso).
  function lerCoordenada(texto) {
    if (!texto) return null;
    const t = decodeURIComponent(String(texto).trim());
    let m = t.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
    if (m) return { lat: +m[1], lng: +m[2], origem: "link do Google Maps (!3d!4d: posição do lugar)" };
    m = t.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    if (m) return { lat: +m[1], lng: +m[2], origem: "link do Google Maps (@lat,lng: centro da tela — conferir)" };
    m = t.match(/(-?\d{1,2}[.,]\d+)\s*[,;\s]\s*(-?\d{1,3}[.,]\d+)/);
    if (m) return { lat: +m[1].replace(",", "."), lng: +m[2].replace(",", "."), origem: "coordenada colada" };
    return null;
  }
  function coordPlausivel(c) {
    return c && c.lat > -23.2 && c.lat < -22.7 && c.lng > -43.9 && c.lng < -43.0;
  }

  // ---------- agregação dos setores no raio ----------
  // Regra (aproximação declarada): entram os setores cujo CENTRO cai dentro do raio;
  // cada setor pesa pelo nº de domicílios ocupados.
  const VARS_SETOR = ["renda_med", "pct_pp", "pct_60", "pct_04", "pct_arv", "lst_dif", "pct_mulh", "pct_resp_mulh", "pct_maes_solo", "pct_mulh_pp"];
  function agregarSetores(setores, lat, lng, raio) {
    const soma = {}, peso = {};
    VARS_SETOR.forEach((k) => { soma[k] = 0; peso[k] = 0; });
    let n = 0, dom = 0, pop = 0;
    for (const f of setores) {
      const p = f.properties;
      if (distM(lat, lng, p.clat, p.clng) > raio) continue;
      n++;
      const w = p.dom || 0;
      dom += w; pop += p.pop || 0;
      if (w <= 0) continue;
      for (const k of VARS_SETOR) {
        if (p[k] === null || p[k] === undefined) continue;
        soma[k] += p[k] * w; peso[k] += w;
      }
    }
    const out = { n_setores: n, domicilios: dom, pessoas: pop };
    for (const k of VARS_SETOR) out[k] = peso[k] > 0 ? soma[k] / peso[k] : null;
    return out;
  }

  // ---------- tiroteios ----------
  // Dia letivo = dia útil (seg–sex) dentro de um período letivo da REDE da escola,
  // que não seja feriado nem ponto facultativo (dados/entrada/feriados_sem_aula.csv).
  function noCalendario(dataISO, calendario, feriados, rede) {
    const d = dataISO.slice(0, 10);
    const dow = new Date(d + "T12:00:00").getDay();
    if (dow === 0 || dow === 6) return false;
    if (feriados && feriados.has(d)) return false;
    return calendario.some((c) => (!rede || !c.rede || c.rede === rede) && d >= c.inicio && d <= c.fim);
  }
  // Lista dos dias letivos de cada ano (até 'ate', para o ano corrente)
  function diasLetivosPorAno(calendario, feriados, rede, ate) {
    const out = {};
    calendario.filter((c) => !rede || !c.rede || c.rede === rede).forEach((c) => {
      for (let t = new Date(c.inicio + "T12:00:00"); t <= new Date(c.fim + "T12:00:00"); t.setDate(t.getDate() + 1)) {
        const d = t.toISOString().slice(0, 10);
        if (ate && d > ate) break;
        if (noCalendario(d, calendario, feriados, rede)) (out[d.slice(0, 4)] = out[d.slice(0, 4)] || new Set()).add(d);
      }
    });
    return out;
  }
  function horarioEscolar(dataISO) {
    const hm = dataISO.slice(11, 16);
    return hm >= "06:30" && hm <= "18:30";
  }
  function tiroteiosNoRaio(tiros, lat, lng, raio, filtro) {
    const lista = tiros.filter((t) => {
      if (filtro && filtro.ano && !t.d.startsWith(String(filtro.ano))) return false;
      return distM(lat, lng, t.lat, t.lng) <= raio;
    });
    return lista;
  }
  // Conta os dias letivos com pelo menos 1 tiroteio no raio no horário escolar (06h30–18h30).
  // Devolve o total, o detalhe por ano e o denominador (quantos dias letivos o ano teve).
  function diasLetivosComTiroteio(lista, calendario, feriados, rede, ate) {
    const dias = new Set();
    for (const t of lista) {
      if (t.d && t.d.length >= 16 && noCalendario(t.d, calendario, feriados, rede) && horarioEscolar(t.d)) dias.add(t.d.slice(0, 10));
    }
    const letivos = diasLetivosPorAno(calendario, feriados, rede, ate);
    const porAno = {};
    let totLet = 0;
    Object.keys(letivos).sort().forEach((a) => {
      const com = [...dias].filter((d) => d.startsWith(a)).length;
      porAno[a] = { com, letivos: letivos[a].size, pct: letivos[a].size ? com / letivos[a].size : null };
      totLet += letivos[a].size;
    });
    return { n: dias.size, porAno, totalLetivos: totLet, pct: totLet ? dias.size / totLet : null, datas: [...dias].sort() };
  }

  // ---------- normalização e índice ----------
  // min-max: o menor valor entre as 6 vira 0, o maior vira 1.
  // direção +1: valor alto = mais vulnerável; -1: valor alto = menos vulnerável (inverte).
  function minmax(valores, direcao) {
    const v = valores.filter((x) => x !== null && x !== undefined && isFinite(x));
    if (!v.length) return valores.map(() => null);
    const mn = Math.min(...v), mx = Math.max(...v);
    return valores.map((x) => {
      if (x === null || x === undefined || !isFinite(x)) return null;
      const z = mx === mn ? 0 : (x - mn) / (mx - mn);
      return direcao < 0 ? 1 - z : z;
    });
  }

  /**
   * valores: {indicadorId: [v_escola1, ..., v_escolaN]}
   * indicadores: [{id, dim, dir}]
   * modo: "completo" (só indicadores com valor nas N escolas) ou "exploratorio"
   * pesos: {E, S, C}
   */
  function calcularIndice(valores, indicadores, nEscolas, modo, pesos) {
    const usados = [], notas = {};
    for (const ind of indicadores) {
      const vals = valores[ind.id] || [];
      const nOk = vals.filter((x) => x !== null && x !== undefined && isFinite(x)).length;
      const completo = nOk === nEscolas;
      let entra = modo === "completo" ? completo : nOk >= 2;
      // Indicador com diferença irrelevante entre as escolas (amplitude menor que ampMin) fica fora:
      // a régua min-max transformaria uma diferença mínima em 0 a 1.
      const vOk = vals.filter((x) => x !== null && x !== undefined && isFinite(x));
      if (entra && ind.ampMin && vOk.length && Math.max(...vOk) - Math.min(...vOk) < ind.ampMin) entra = false;
      // Indicador igual para todas as escolas não informa nada e só "dilui" a média da dimensão.
      if (entra && vOk.length && Math.max(...vOk) === Math.min(...vOk)) entra = false;
      if (!entra) continue;
      usados.push(ind.id);
      notas[ind.id] = minmax(vals, ind.dir);
    }
    const dims = ["E", "S", "C"];
    const porEscola = [];
    for (let i = 0; i < nEscolas; i++) {
      const dim = {}, cobertura = {};
      for (const d of dims) {
        const ns = indicadores.filter((ind) => ind.dim === d && usados.includes(ind.id))
          .map((ind) => notas[ind.id][i]).filter((x) => x !== null);
        dim[d] = ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null;
        cobertura[d] = ns.length;
      }
      porEscola.push({ dim, cobertura });
    }
    // dimensões disponíveis para TODAS as escolas
    const dimsOk = dims.filter((d) => porEscola.every((e) => e.dim[d] !== null));
    const somaP = dimsOk.reduce((a, d) => a + (pesos[d] || 0), 0);
    porEscola.forEach((e) => {
      e.indice = somaP > 0 ? dimsOk.reduce((a, d) => a + e.dim[d] * pesos[d], 0) / somaP : null;
    });
    return { usados, notas, porEscola, dimsOk };
  }

  function ranking(scores) {
    // posição 1 = mais vulnerável (maior índice). Empates recebem a mesma posição (a melhor).
    return scores.map((s) => (s === null ? null : 1 + scores.filter((o) => o !== null && o > s + 1e-12).length));
  }

  // ---------- robustez: sorteio de pesos ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Pesos aleatórios que somam 1, todas as combinações igualmente prováveis (Dirichlet(1,1,1)).
  function robustez(porEscola, dimsOk, nSorteios = 1500, semente = 2025) {
    const rnd = mulberry32(semente);
    const n = porEscola.length;
    const posicoes = porEscola.map(() => []);
    if (!dimsOk.length) return null;
    for (let s = 0; s < nSorteios; s++) {
      const e = dimsOk.map(() => -Math.log(1 - rnd()));
      const tot = e.reduce((a, b) => a + b, 0);
      const w = {}; dimsOk.forEach((d, i) => (w[d] = e[i] / tot));
      const sc = porEscola.map((x) => dimsOk.reduce((a, d) => a + x.dim[d] * w[d], 0));
      ranking(sc).forEach((r, i) => posicoes[i].push(r));
    }
    return posicoes.map((p) => {
      const o = p.slice().sort((a, b) => a - b);
      const q = (f) => o[Math.min(o.length - 1, Math.max(0, Math.round(f * (o.length - 1))))];
      const freq = {}; o.forEach((r) => (freq[r] = (freq[r] || 0) + 1));
      return { p05: q(0.05), p50: q(0.5), p95: q(0.95), min: o[0], max: o[o.length - 1],
               pctPrimeiro: (freq[1] || 0) / o.length, freq };
    });
  }

  // ---------- Spearman (EXPLORATÓRIO) ----------
  function postos(v) {
    const idx = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
    const r = new Array(v.length);
    for (let i = 0; i < idx.length;) {
      let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const m = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k][1]] = m;
      i = j + 1;
    }
    return r;
  }
  function spearman(a, b) {
    const pares = a.map((x, i) => [x, b[i]]).filter((p) => p[0] !== null && p[1] !== null && isFinite(p[0]) && isFinite(p[1]));
    if (pares.length < 4) return { rho: null, n: pares.length };
    const ra = postos(pares.map((p) => p[0])), rb = postos(pares.map((p) => p[1]));
    const ma = ra.reduce((s, x) => s + x, 0) / ra.length, mb = rb.reduce((s, x) => s + x, 0) / rb.length;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < ra.length; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; }
    return { rho: da && db ? num / Math.sqrt(da * db) : null, n: pares.length };
  }

  // ---------- área do raio dentro de manchas (ex.: suscetibilidade a inundação) ----------
  // Aproximação: espalha uma grade regular de pontos (~20 m) dentro do círculo e
  // conta quantos caem dentro das manchas. Fração de pontos ≈ fração da área.
  function noAnel(x, y, anel) {
    let dentro = false;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const xi = anel[i][0], yi = anel[i][1], xj = anel[j][0], yj = anel[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
    return dentro;
  }
  function noPoligono(x, y, coords) {
    if (!noAnel(x, y, coords[0])) return false;
    for (let k = 1; k < coords.length; k++) if (noAnel(x, y, coords[k])) return false;
    return true;
  }
  function prepararManchas(fc) {
    return (fc && fc.features ? fc.features : []).map((f) => {
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
      polys.forEach((p) => p[0].forEach(([x, y]) => { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }));
      return { props: f.properties, polys, bb: [a, b, c, d] };
    });
  }
  function fracaoNoRaio(manchas, lat, lng, raio, filtro, passoM = 20) {
    const dLat = passoM / 111320, dLng = passoM / (111320 * Math.cos((lat * Math.PI) / 180));
    const cand = manchas.filter((m) => (!filtro || filtro(m.props)) && m.bb[0] <= lng + raio / 90000 && m.bb[2] >= lng - raio / 90000 && m.bb[1] <= lat + raio / 100000 && m.bb[3] >= lat - raio / 100000);
    let tot = 0, dentro = 0;
    const n = Math.ceil(raio / passoM);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const y = lat + i * dLat, x = lng + j * dLng;
      if (distM(lat, lng, y, x) > raio) continue;
      tot++;
      if (cand.some((m) => x >= m.bb[0] && x <= m.bb[2] && y >= m.bb[1] && y <= m.bb[3] && m.polys.some((p) => noPoligono(x, y, p)))) dentro++;
    }
    return { fracao: tot ? dentro / tot : null, escolaDentro: cand.some((m) => m.polys.some((p) => noPoligono(lng, lat, p))) };
  }

  // ---------- quintil da cidade ----------
  function classeQuintil(v, quebras) {
    if (v === null || v === undefined || !quebras) return null;
    let c = 1; for (const q of quebras) if (v > q) c++;
    return c; // 1..5
  }

  window.AtlasCalc = { distM, circulo, lerCoordenada, coordPlausivel, agregarSetores, tiroteiosNoRaio,
    diasLetivosComTiroteio, noCalendario, diasLetivosPorAno, horarioEscolar, minmax, calcularIndice, ranking, robustez,
    spearman, classeQuintil, mulberry32, prepararManchas, fracaoNoRaio, noPoligono };
})();
