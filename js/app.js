/* Escoles en context · visualització de l'ESO a Catalunya (curs 2025/26)
   Codi sota llicència MIT. Dependències: d3 v7, topojson-client. */
(function () {
  'use strict';

  const DATA = window.DATA, GEO = window.GEO;
  const M = DATA.municipis, NAT = DATA.nacional;

  /* ---------- Utilitats ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const ca = d3.formatLocale({ decimal: ',', thousands: '.', grouping: [3] });
  const f0 = ca.format(',.0f'), f1 = ca.format(',.1f'), f2 = ca.format(',.2f');
  const ok = v => v != null && isFinite(v);
  const pc = v => (ok(v) ? f1(v) + ' %' : '–');
  const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + f1(Math.abs(v));
  const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const nom = d => cap(d.municipi);
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const sum = (a, f) => d3.sum(a, f);
  const sentence = s => cap(s.toLowerCase());
  const byCode = new Map(M.map(d => [d.codi, d]));
  const COL = { public: '#0072b2', concertat: '#c77c00', privat: '#6f6f6f', DONA: '#a8447f', HOME: '#00775a' };
  const TIPUS = [['tots', 'Tots'], ['public', 'Públic'], ['concertat', 'Privat concertat'], ['privat', 'Privat no concertat']];
  const SEX = { DONA: 'Dones', HOME: 'Homes' };
  const NIV = [['tots', 'Tots els cursos'], ['1', '1r d\'ESO'], ['2', '2n d\'ESO'], ['3', '3r d\'ESO'], ['4', '4t d\'ESO']];

  /* ---------- Estat i selecció ---------- */
  const state = { sel: null };
  const listeners = [];
  function select(code) {
    state.sel = code;
    const d = byCode.get(code);
    $('#chip').hidden = !d;
    if (d) $('#chip-nom').textContent = nom(d);
    const inp = $('#inp-mun'); if (inp) inp.value = d ? nom(d) : '';
    listeners.forEach(f => f());
  }
  $('#chip-clear').addEventListener('click', () => select(null));

  /* ---------- Tooltip ---------- */
  const tip = d3.select('#tip');
  function showTip(html, ev) { tip.html(html).attr('data-on', 1); moveTip(ev); }
  function moveTip(ev) {
    const n = tip.node(), w = n.offsetWidth, h = n.offsetHeight, pad = 14;
    let x = ev.clientX + pad, y = ev.clientY + pad;
    if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
    if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
    tip.style('left', Math.max(4, x) + 'px').style('top', Math.max(4, y) + 'px');
  }
  const hideTip = () => tip.attr('data-on', null);
  const hover = (sel, fn) => sel.on('mouseenter', (ev, d) => showTip(fn(d), ev)).on('mousemove', moveTip).on('mouseleave', hideTip);

  /* ---------- Components de control ---------- */
  function seg(fieldset, name, opts, value, cb) {
    const wrap = d3.select(fieldset).append('div').attr('class', 'seg');
    opts.forEach(([v, l], i) => {
      const id = name + '-' + i;
      wrap.append('input').attr('type', 'radio').attr('name', name).attr('id', id).attr('value', v)
        .property('checked', v === value).on('change', () => cb(v));
      wrap.append('label').attr('for', id).text(l);
    });
  }
  function fillSelect(el, opts, value, cb) {
    const s = d3.select(el);
    s.selectAll('option').data(opts).join('option').attr('value', d => d[0]).text(d => d[1]);
    s.property('value', value).on('change', () => cb(s.property('value')));
  }
  function table(el, head, rows) {
    el.innerHTML = '<table><thead><tr>' + head.map(h => `<th scope="col">${h}</th>`).join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr>' + r.map((c, i) => i === 0 ? `<th scope="row">${c}</th>` : `<td>${c}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
  }
  function wrapText(s, n) {
    const words = s.split(' '), lines = []; let cur = '';
    words.forEach(w => { if ((cur + ' ' + w).trim().length > n) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); });
    if (cur) lines.push(cur); return lines;
  }
  function ols(pts) {
    const mx = d3.mean(pts, p => p.x), my = d3.mean(pts, p => p.y);
    const sxx = sum(pts, p => (p.x - mx) ** 2), sxy = sum(pts, p => (p.x - mx) * (p.y - my)), syy = sum(pts, p => (p.y - my) ** 2);
    const b = sxy / sxx; return { a: my - b * mx, b, r: sxy / Math.sqrt(sxx * syy) };
  }
  const strength = r => { const a = Math.abs(r); return (a < .3 ? 'feble' : a < .6 ? 'moderada' : 'forta') + (r < 0 ? ' i negativa' : ' i positiva'); };

  /* ---------- Totals de Catalunya ---------- */
  const T = {
    mat: sum(M, d => d.mat), nese: sum(M, d => d.nese), estr: sum(M, d => d.estr), centres: sum(M, d => d.centres), grups: sum(M, d => d.grups)
  };
  ['d', 'h'].forEach(k => {
    T['mat_' + k] = sum(M, d => d['mat_' + k]); T['nese_' + k] = sum(M, d => d['nese_' + k]); T['retard_' + k] = sum(M, d => d['retard_' + k]);
    T['ava_' + k] = sum(M, d => d['ava_' + k]); T['prom_' + k] = sum(M, d => d['prom_' + k]);
    T['txNese_' + k] = T['nese_' + k] / T['mat_' + k] * 100; T['txRetard_' + k] = T['retard_' + k] / T['mat_' + k] * 100; T['txProm_' + k] = T['prom_' + k] / T['ava_' + k] * 100;
  });
  T.txNese = T.nese / T.mat * 100; T.rfdb = DATA.nacional.rfdb_cat;
  const dl = (v, k) => v; // marcador

  /* ---------- KPIs ---------- */
  $('#kpis').innerHTML = [[f0(T.mat), "alumnes d'ESO"], [f0(T.centres), 'centres'], [f0(T.grups), 'grups'], [f0(M.length), 'municipis']]
    .map(([v, l]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join('');

  /* =====================================================================
     MAPA
     ===================================================================== */
  const MET = {
    tx_nese: { lab: 'Alumnat amb NESE', unit: "% de l'alumnat", f: pc, kind: 'seq' },
    tx_estr: { lab: "Alumnat d'origen no espanyol", unit: "% de l'alumnat", f: pc, kind: 'seq' },
    brecha_nese: { lab: 'Bretxa pública–privada en NESE', unit: 'punts percentuals', f: v => sgn(v) + ' pp', kind: 'div' },
    brecha_estr: { lab: "Bretxa pública–privada en origen no espanyol", unit: 'punts percentuals', f: v => sgn(v) + ' pp', kind: 'div' },
    alumnes_grup: { lab: 'Alumnes per grup', unit: 'alumnes', f: v => f1(v), kind: 'seq' },
    pes_priv: { lab: 'Pes dels centres privats', unit: '% de la matrícula', f: pc, kind: 'seq' }
  };
  const SCALES = {};
  Object.keys(MET).forEach(k => {
    const vals = M.map(d => d[k]).filter(ok).sort(d3.ascending);
    const lo = d3.quantile(vals, .05), hi = d3.quantile(vals, .95);
    if (MET[k].kind === 'div') {
      const m = Math.max(Math.abs(lo), Math.abs(hi));
      SCALES[k] = d3.scaleDiverging(d3.interpolateRgbBasis(['#c77c00', '#f3f3ef', '#0072b2'])).domain([-m, 0, m]).clamp(true);
    } else SCALES[k] = d3.scaleSequential(d3.interpolateRgb('#d3e3f3', '#08306b')).domain([lo, hi]).clamp(true);
  });
  const FEATS = topojson.feature(GEO, GEO.objects.municipis).features;
  let mapId = 0;
  function privShare(d, k) { const m = d.mat_concertat + d.mat_privat; return m > 0 ? (d[k + '_concertat'] + d[k + '_privat']) / m * 100 : null; }

  function createMap(el, initial) {
    const W = 520, H = 500, id = 'g' + (++mapId);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H + 46}`).attr('role', 'group').attr('aria-label', 'Mapa dels municipis de Catalunya. Alternativa accessible: la taula de dades i el selector de municipi.');
    const proj = d3.geoMercator().fitExtent([[4, 4], [W - 4, H - 4]], { type: 'FeatureCollection', features: FEATS });
    const path = d3.geoPath(proj);
    const paths = svg.append('g').selectAll('path').data(FEATS).join('path').attr('class', 'm').attr('d', path);
    const leg = svg.append('g').attr('class', 'legend').attr('transform', `translate(${W / 2 - 110},${H + 6})`);
    let key = initial;

    paths.on('mouseenter', (ev, f) => showTip(tipHtml(f), ev)).on('mousemove', moveTip).on('mouseleave', hideTip)
      .on('click', (ev, f) => { const d = byCode.get(+f.id); if (d) select(d.codi); });
    function tipHtml(f) {
      const d = byCode.get(+f.id), met = MET[key];
      if (!d) return `<b>${f.properties.n}</b><span class="dim">Sense alumnat d'ESO a les dades</span>`;
      let h = `<b>${nom(d)}</b><span class="dim">${cap(d.comarca)} · ${f0(d.mat)} alumnes d'ESO</span>`;
      const v = d[key];
      h += `${met.lab}: <b>${ok(v) ? met.f(v) : 'sense comparació'}</b>`;
      if (key === 'brecha_nese' && ok(v)) h += `<br><span class="dim">Pública ${pc(d.tx_nese_public)} · privada ${pc(privShare(d, 'nese'))}</span>`;
      if (key === 'brecha_estr' && ok(v)) h += `<br><span class="dim">Pública ${pc(d.tx_estr_public)} · privada ${pc(privShare(d, 'estr'))}</span>`;
      if (!ok(v) && key.startsWith('brecha')) h += `<br><span class="dim">Cal almenys 50 alumnes a la pública i a la privada</span>`;
      return h;
    }
    function drawLegend() {
      const sc = SCALES[key], [d0, d1] = [sc.domain()[0], sc.domain()[sc.domain().length - 1]];
      leg.selectAll('*').remove();
      svg.select('defs').remove();
      const defs = svg.append('defs'), lg = defs.append('linearGradient').attr('id', id);
      d3.range(0, 1.001, .1).forEach(t => lg.append('stop').attr('offset', t * 100 + '%').attr('stop-color', sc(d0 + (d1 - d0) * t)));
      leg.append('rect').attr('width', 220).attr('height', 10).attr('fill', `url(#${id})`).attr('stroke', '#cfd8e3');
      const kind = MET[key].kind;
      const fmt = MET[key].f;
      if (kind === 'div') {
        leg.append('text').attr('x', 0).attr('y', 24).text('Privada ' + fmt(d0));
        leg.append('text').attr('x', 220).attr('y', 24).attr('text-anchor', 'end').text('Pública ' + fmt(d1));
        leg.append('line').attr('x1', 110).attr('x2', 110).attr('y1', -2).attr('y2', 12).attr('stroke', '#14213d');
      } else {
        leg.append('text').attr('x', 0).attr('y', 24).text(fmt(d0));
        leg.append('text').attr('x', 220).attr('y', 24).attr('text-anchor', 'end').text(fmt(d1));
      }
            leg.append('rect').attr('x', 232).attr('y', 0).attr('width', 12).attr('height', 10).attr('fill', '#ebe9e4').attr('stroke', '#cfd8e3');
      leg.append('text').attr('x', 248).attr('y', 9).text(key.startsWith('brecha') ? 'Sense comparació' : 'Sense dades');
    }
    function paint() {
      const sc = SCALES[key];
      paths.attr('class', f => 'm' + (byCode.has(+f.id) ? '' : ' nodata'))
        .attr('fill', f => { const d = byCode.get(+f.id); if (!d) return null; const v = d[key]; return ok(v) ? sc(v) : '#ebe9e4'; });
      drawLegend(); refresh();
    }
    function refresh() {
      paths.classed('sel', f => +f.id === state.sel);
      paths.filter(f => +f.id === state.sel).raise();
    }
    paint();
    listeners.push(refresh);
    return { setMetric(k) { key = k; paint(); }, get key() { return key; } };
  }

  /* ---------- Mapa de portada ---------- */
  const heroMetrics = ['tx_nese', 'tx_estr', 'brecha_nese', 'alumnes_grup', 'pes_priv'];
  const map1 = createMap($('#map1'), 'tx_nese');
  function describeMap1() {
    const k = map1.key, met = MET[k];
    const top = M.filter(d => ok(d[k]) && d.mat >= 200).sort((a, b) => d3.descending(a[k], b[k])).slice(0, 3);
    $('#map1-cap').textContent = `Mapa: ${met.lab} (${met.unit}). Valors més alts entre els municipis amb 200 alumnes o més: ` + top.map(d => `${nom(d)} (${met.f(d[k])})`).join(', ') + '.';
  }
  seg($('#ctl-map1'), 'map1', heroMetrics.map(k => [k, MET[k].lab]), 'tx_nese', k => { map1.setMetric(k); describeMap1(); });
  describeMap1();

  /* =====================================================================
     P1 · Gènere i resultats
     ===================================================================== */
  const RES = ['PROMOCIONEN SENSE PENDENTS', 'PROMOCIONEN AMB PENDENTS', 'NO PROMOCIONEN'];
  const RES_L = ['Promocionen sense pendents', 'Promocionen amb pendents', 'No promocionen'];
  const RES_C = ['#0b6e6e', '#9fd0cf', '#d55e00'];
  const ui1 = { tipus: 'tots', nivell: 'tots' };
  const tipusLabel = t => (TIPUS.find(x => x[0] === t) || [])[1];
  const TIP_FRASE = { tots: 'tots els tipus de centre', public: 'els centres públics', concertat: 'els centres privats concertats', privat: 'els centres privats no concertats' };
  const nivFrase = n => n === 'tots' ? 'tots els cursos' : n + (n === '1' || n === '3' ? 'r' : n === '2' ? 'n' : 't') + " d'ESO";
  const ctxTxt = (t, n) => TIP_FRASE[t] + ', ' + nivFrase(n);

  seg($('#ctl-p1-tipus'), 'p1t', TIPUS, 'tots', v => { ui1.tipus = v; drawP1(); });
  fillSelect('#sel-p1-nivell', NIV, 'tots', v => { ui1.nivell = v; drawP1(); });

  function promoData(t, n) {
    const out = {};
    ['DONA', 'HOME'].forEach(sx => {
      const rows = NAT.promocio.filter(r => r.sexe === sx && (t === 'tots' || r.tipus === t) && (n === 'tots' || r.nivell === +n));
      const v = RES.map(res => sum(rows.filter(r => r.res === res), r => r.n));
      out[sx] = { v, tot: sum(v) };
    });
    return out;
  }
  function matData(t, n) {
    const out = {};
    ['DONA', 'HOME'].forEach(sx => {
      const rows = NAT.mat_sexe.filter(r => r.sexe === sx && (t === 'tots' || r.tipus === t) && (n === 'tots' || r.nivell === +n));
      out[sx] = { mat: sum(rows, r => r.n), nese: sum(rows.filter(r => r.nese), r => r.n), retard: sum(rows.filter(r => r.retard), r => r.n) };
    });
    return out;
  }

  function drawP1() {
    const { tipus, nivell } = ui1;
    /* --- a: resultats --- */
    const dd = promoData(tipus, nivell);
    const W = 640, H = 200, m = { t: 44, r: 14, b: 30, l: 64 };
    let svg = d3.select('#c-p1a').attr('viewBox', `0 0 ${W} ${H}`); svg.selectAll('*').remove();
    const x = d3.scaleLinear([0, 100], [m.l, W - m.r]);
    const y = d3.scaleBand(['DONA', 'HOME'], [m.t, H - m.b]).padding(.28);
    RES_L.forEach((l, i) => {
      const gx = m.l + i * 185;
      svg.append('rect').attr('x', gx).attr('y', 8).attr('width', 12).attr('height', 12).attr('fill', RES_C[i]);
      svg.append('text').attr('x', gx + 17).attr('y', 18).attr('font-size', 12).text(l);
    });
    svg.append('g').attr('class', 'gl').selectAll('line').data(x.ticks(5)).join('line').attr('x1', d => x(d)).attr('x2', d => x(d)).attr('y1', m.t - 4).attr('y2', H - m.b);
    const segs = [];
    ['DONA', 'HOME'].forEach(sx => {
      let acc = 0; const tot = dd[sx].tot || 1;
      dd[sx].v.forEach((val, i) => { const p = val / tot * 100; segs.push({ sx, i, val, p, a: acc }); acc += p; });
    });
    const rects = svg.append('g').selectAll('rect').data(segs).join('rect')
      .attr('x', d => x(d.a)).attr('y', d => y(d.sx)).attr('width', d => Math.max(0, x(d.a + d.p) - x(d.a))).attr('height', y.bandwidth()).attr('fill', d => RES_C[d.i]).attr('stroke', '#fff').attr('stroke-width', 1);
    hover(rects, d => `<b>${SEX[d.sx]}</b>${RES_L[d.i]}: <b>${pc(d.p)}</b><br><span class="dim">${f0(d.val)} alumnes</span>`);
    svg.append('g').selectAll('text').data(segs.filter(d => x(d.a + d.p) - x(d.a) > 40)).join('text')
      .attr('x', d => (x(d.a) + x(d.a + d.p)) / 2).attr('y', d => y(d.sx) + y.bandwidth() / 2 + 4).attr('text-anchor', 'middle').attr('font-size', 12.5).attr('font-weight', 700)
      .attr('fill', d => d.i === 0 ? '#fff' : '#14213d').attr('pointer-events', 'none').text(d => f1(d.p) + ' %');
    svg.append('g').selectAll('text').data(['DONA', 'HOME']).join('text').attr('x', m.l - 8).attr('y', d => y(d) + y.bandwidth() / 2 + 5).attr('text-anchor', 'end').attr('font-size', 13).attr('font-weight', 700).text(d => SEX[d]);
    svg.append('g').attr('class', 'tick').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5).tickFormat(d => d + ' %').tickSize(4)).select('.domain').remove();

    const pr = sx => dd[sx].v.map(v => v / (dd[sx].tot || 1) * 100);
    const pd = pr('DONA'), ph = pr('HOME'), gap = pd[0] - ph[0];
    $('#sum-p1a').textContent = `En ${ctxTxt(tipus, nivell)}, promocionen sense pendents el ${f1(pd[0])} % de les dones i el ${f1(ph[0])} % dels homes: ${f1(Math.abs(gap))} punts de diferència ${gap >= 0 ? 'a favor de les dones' : 'a favor dels homes'}. No promocionen el ${f1(pd[2])} % de les dones i el ${f1(ph[2])} % dels homes.`;
    table($('#t-p1a'), ['Sexe', ...RES_L, 'Alumnes avaluats'], ['DONA', 'HOME'].map(sx => [SEX[sx], ...pr(sx).map(pc), f0(dd[sx].tot)]));

    /* --- b: edat superior a la teòrica --- */
    const md = matData(tipus, nivell);
    const rows = ['DONA', 'HOME'].map(sx => ({ sx, v: md[sx].mat ? md[sx].retard / md[sx].mat * 100 : 0, n: md[sx].retard, mat: md[sx].mat }));
    const W2 = 640, H2 = 140, m2 = { t: 8, r: 70, b: 28, l: 64 };
    svg = d3.select('#c-p1b').attr('viewBox', `0 0 ${W2} ${H2}`); svg.selectAll('*').remove();
    const xm = Math.max(20, Math.ceil(d3.max(rows, r => r.v) / 5) * 5 + 5);
    const x2 = d3.scaleLinear([0, xm], [m2.l, W2 - m2.r]);
    const y2 = d3.scaleBand(['DONA', 'HOME'], [m2.t, H2 - m2.b]).padding(.3);
    svg.append('g').attr('class', 'gl').selectAll('line').data(x2.ticks(5)).join('line').attr('x1', d => x2(d)).attr('x2', d => x2(d)).attr('y1', m2.t).attr('y2', H2 - m2.b);
    const bars = svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', m2.l).attr('y', d => y2(d.sx)).attr('height', y2.bandwidth()).attr('width', d => x2(d.v) - m2.l).attr('fill', d => COL[d.sx]);
    hover(bars, d => `<b>${SEX[d.sx]}</b>${pc(d.v)} amb edat superior a la teòrica<br><span class="dim">${f0(d.n)} de ${f0(d.mat)} alumnes</span>`);
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', d => x2(d.v) + 6).attr('y', d => y2(d.sx) + y2.bandwidth() / 2 + 5).attr('font-size', 13).attr('font-weight', 700).text(d => f1(d.v) + ' %');
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', m2.l - 8).attr('y', d => y2(d.sx) + y2.bandwidth() / 2 + 5).attr('text-anchor', 'end').attr('font-size', 13).attr('font-weight', 700).text(d => SEX[d.sx]);
    svg.append('g').attr('class', 'tick').attr('transform', `translate(0,${H2 - m2.b})`).call(d3.axisBottom(x2).ticks(5).tickFormat(d => d + ' %').tickSize(4)).select('.domain').remove();
    const rd = rows[0].v, rh = rows[1].v;
    $('#sum-p1b').textContent = `En ${ctxTxt(tipus, nivell)}, tenen una edat superior a la que toca al seu nivell el ${f1(rd)} % de les dones i el ${f1(rh)} % dels homes (${rh >= rd ? 'els homes' : 'les dones'} en tenen ${f2(rh / rd >= 1 ? rh / rd : rd / rh).replace(',', ',')} vegades més).`;
    table($('#t-p1b'), ['Sexe', 'Alumnes amb edat superior a la teòrica', 'Alumnes matriculats', '%'], rows.map(r => [SEX[r.sx], f0(r.n), f0(r.mat), pc(r.v)]));
  }

  /* =====================================================================
     P2 · Gènere i suport
     ===================================================================== */
  const ui2 = { tipus: 'tots' };
  seg($('#ctl-p2-tipus'), 'p2t', TIPUS, 'tots', v => { ui2.tipus = v; drawP2(); });
  function drawP2() {
    const t = ui2.tipus;
    /* a: línies per nivell */
    const series = ['DONA', 'HOME'].map(sx => ({ sx, pts: [1, 2, 3, 4].map(n => { const r = matData(t, String(n))[sx]; return { n, v: r.mat ? r.nese / r.mat * 100 : 0, nese: r.nese, mat: r.mat }; }) }));
    const W = 640, H = 300, m = { t: 16, r: 70, b: 34, l: 50 };
    let svg = d3.select('#c-p2a').attr('viewBox', `0 0 ${W} ${H}`); svg.selectAll('*').remove();
    const ymax = Math.ceil(d3.max(series, s => d3.max(s.pts, p => p.v)) / 10) * 10 + 5;
    const x = d3.scalePoint([1, 2, 3, 4], [m.l + 20, W - m.r]).padding(.2), y = d3.scaleLinear([0, ymax], [H - m.b, m.t]);
    svg.append('g').attr('class', 'gl').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.l).attr('x2', W - m.r + 10).attr('y1', d => y(d)).attr('y2', d => y(d));
    svg.append('g').attr('class', 'tick').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat(d => d + ' %').tickSize(0)).select('.domain').remove();
    svg.append('g').attr('class', 'tick').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickFormat(d => d + (d === 1 ? 'r' : d === 2 ? 'n' : d === 3 ? 'r' : 't')).tickSize(0)).select('.domain').attr('stroke', '#cfd8e3');
    const line = d3.line().x(p => x(p.n)).y(p => y(p.v));
    series.forEach(s => {
      svg.append('path').datum(s.pts).attr('d', line).attr('fill', 'none').attr('stroke', COL[s.sx]).attr('stroke-width', 3);
      const c = svg.append('g').selectAll('circle').data(s.pts.map(p => ({ ...p, sx: s.sx }))).join('circle').attr('cx', p => x(p.n)).attr('cy', p => y(p.v)).attr('r', 5.5).attr('fill', COL[s.sx]).attr('stroke', '#fff').attr('stroke-width', 1.5);
      hover(c, p => `<b>${SEX[p.sx]} · ${p.n}${p.n === 1 || p.n === 3 ? 'r' : p.n === 2 ? 'n' : 't'} d'ESO</b>${pc(p.v)} amb NESE<br><span class="dim">${f0(p.nese)} de ${f0(p.mat)} alumnes</span>`);
      const last = s.pts[3];
      svg.append('text').attr('x', x(4) + 12).attr('y', y(last.v) + 4).attr('font-weight', 700).attr('font-size', 13).attr('fill', COL[s.sx]).text(SEX[s.sx]);
    });
    const tot = sx => { const r = matData(t, 'tots')[sx]; return r.nese / r.mat * 100; };
    const td = tot('DONA'), th = tot('HOME');
    $('#sum-p2a').textContent = `En ${t === 'tots' ? 'el conjunt de centres' : TIP_FRASE[t]}, consten amb NESE el ${f1(td)} % de les dones i el ${f1(th)} % dels homes: ${f1(Math.abs(th - td))} punts de diferència.`;
    table($('#t-p2a'), ['Curs', 'Dones amb NESE', 'Homes amb NESE'], [1, 2, 3, 4].map((n, i) => [n + (n === 2 ? 'n' : n === 4 ? 't' : 'r') + " d'ESO", pc(series[0].pts[i].v), pc(series[1].pts[i].v)]));

    /* b: motius */
    const base = (() => { const r = matData(t, 'tots'); return r.DONA.mat / (r.DONA.mat + r.HOME.mat) * 100; })();
    const rowsAll = NAT.nese_motius.filter(r => t === 'tots' || r.tipus === t);
    const g = d3.rollups(rowsAll, v => ({ DONA: sum(v.filter(r => r.sexe === 'DONA'), r => r.n), HOME: sum(v.filter(r => r.sexe === 'HOME'), r => r.n) }), r => r.motiu)
      .map(([motiu, v]) => ({ motiu, ...v, tot: v.DONA + v.HOME, p: v.DONA / (v.DONA + v.HOME) * 100 }))
      .filter(d => d.tot > 0).sort((a, b) => d3.descending(a.tot, b.tot)).slice(0, 10).sort((a, b) => d3.ascending(a.p, b.p));
    const rowH = 38, W2 = 640, m2 = { t: 30, r: 20, b: 34, l: 250 }, H2 = m2.t + m2.b + rowH * g.length;
    svg = d3.select('#c-p2b').attr('viewBox', `0 0 ${W2} ${H2}`); svg.selectAll('*').remove();
    const x2 = d3.scaleLinear([0, 70], [m2.l, W2 - m2.r]);
    const rs = d3.scaleSqrt([0, d3.max(g, d => d.tot)], [3, 15]);
    const yy = i => m2.t + i * rowH + rowH / 2;
    svg.append('g').attr('class', 'gl').selectAll('line').data(x2.ticks(7)).join('line').attr('x1', d => x2(d)).attr('x2', d => x2(d)).attr('y1', m2.t - 6).attr('y2', H2 - m2.b + 4);
    svg.append('line').attr('x1', x2(base)).attr('x2', x2(base)).attr('y1', m2.t - 10).attr('y2', H2 - m2.b + 4).attr('stroke', '#14213d').attr('stroke-width', 1.5);
    svg.append('text').attr('x', x2(base) - 6).attr('y', 12).attr('text-anchor', 'end').attr('font-size', 11.5).text(`Dones al conjunt de l'ESO: ${f1(base)} %`);
    g.forEach((d, i) => {
      const lines = wrapText(sentence(d.motiu), 36);
      const tx = svg.append('text').attr('x', m2.l - 14).attr('y', yy(i) - (lines.length - 1) * 7 + 4).attr('text-anchor', 'end').attr('font-size', 12.5);
      lines.forEach((ln, j) => tx.append('tspan').attr('x', m2.l - 14).attr('dy', j ? 14 : 0).text(ln));
    });
    const dots = svg.append('g').selectAll('circle').data(g).join('circle').attr('cx', d => x2(d.p)).attr('cy', (d, i) => yy(i)).attr('r', d => rs(d.tot)).attr('fill', COL.DONA).attr('fill-opacity', .85).attr('stroke', '#fff').attr('stroke-width', 1.5);
    svg.append('g').selectAll('line').data(g).join('line').attr('x1', x2(base)).attr('x2', d => x2(d.p)).attr('y1', (d, i) => yy(i)).attr('y2', (d, i) => yy(i)).attr('stroke', COL.DONA).attr('stroke-width', 1.5).lower();
    hover(dots, d => `<b>${sentence(d.motiu)}</b>${f1(d.p)} % dones<br><span class="dim">${f0(d.DONA)} dones i ${f0(d.HOME)} homes</span>`);
    svg.append('g').attr('class', 'tick').attr('transform', `translate(0,${H2 - m2.b + 4})`).call(d3.axisBottom(x2).ticks(7).tickFormat(d => d + ' %').tickSize(0)).select('.domain').remove();
    const lowest = g[0], highest = g[g.length - 1];
    $('#sum-p2b').textContent = `${cap(sentence(lowest.motiu))} és el motiu amb menys presència femenina (${f1(lowest.p)} % de dones, davant del ${f1(base)} % de dones a l'ESO). ${cap(sentence(highest.motiu))} és el que té un pes femení més alt (${f1(highest.p)} %), ${highest.p >= base ? 'per sobre' : 'a prop'} del pes de les dones a l'ESO.`;
    table($('#t-p2b'), ['Motiu', 'Dones', 'Homes', '% dones'], g.map(d => [sentence(d.motiu), f0(d.DONA), f0(d.HOME), pc(d.p)]));
  }

  /* =====================================================================
     P3 · Públic vs privat (dumbbell + mapa)
     ===================================================================== */
  const AMB = M.filter(d => d.ambdos).map(d => ({
    d, nese: { pub: d.tx_nese_public, priv: privShare(d, 'nese') }, estr: { pub: d.tx_estr_public, priv: privShare(d, 'estr') }
  }));
  const ui3 = { met: 'nese', com: 'tots', ord: 'bretxa', q: '' };
  const P3M = { nese: { t: "Alumnat amb NESE a la pública i a la privada", u: "% de l'alumnat de cada sector", map: 'brecha_nese' }, estr: { t: "Alumnat d'origen no espanyol a la pública i a la privada", u: "% de l'alumnat de cada sector", map: 'brecha_estr' } };
  const map3 = createMap($('#map3'), 'brecha_nese');
  seg($('#ctl-p3-met'), 'p3m', [['nese', 'Alumnat amb NESE'], ['estr', "Origen no espanyol"]], 'nese', v => { ui3.met = v; map3.setMetric(P3M[v].map); drawP3(); });
  const comarques = [['tots', 'Totes les comarques'], ...Array.from(new Set(AMB.map(r => r.d.comarca))).sort((a, b) => a.localeCompare(b, 'ca')).map(c => [c, c])];
  fillSelect('#sel-p3-com', comarques, 'tots', v => { ui3.com = v; drawP3(); });
  fillSelect('#sel-p3-ord', [['bretxa', 'Bretxa (la més gran primer)'], ['alfa', 'Ordre alfabètic'], ['mat', "Alumnat (el més gran primer)"]], 'bretxa', v => { ui3.ord = v; drawP3(); });
  $('#inp-p3-q').addEventListener('input', e => { ui3.q = norm(e.target.value.trim()); drawP3(); });

  function drawP3() {
    const k = ui3.met;
    $('#dumb-title').textContent = P3M[k].t; $('#dumb-unit').textContent = P3M[k].u;
    let rows = AMB.filter(r => (ui3.com === 'tots' || r.d.comarca === ui3.com) && (!ui3.q || norm(nom(r.d)).includes(ui3.q)));
    rows = rows.map(r => ({ ...r, v: r[k], gap: r[k].pub - r[k].priv }));
    if (ui3.ord === 'bretxa') rows.sort((a, b) => d3.descending(a.gap, b.gap));
    else if (ui3.ord === 'alfa') rows.sort((a, b) => nom(a.d).localeCompare(nom(b.d), 'ca'));
    else rows.sort((a, b) => d3.descending(a.d.mat, b.d.mat));
    const W = 440, m = { l: 122, r: 46 }, RH = 20;
    const xmax = Math.ceil(d3.max(AMB, r => Math.max(r[k].pub, r[k].priv)) / 10) * 10;
    const x = d3.scaleLinear([0, xmax], [m.l, W - m.r]);
    /* eix i llegenda */
    const ax = d3.select('#c-p3-axis').attr('viewBox', `0 0 ${W} 50`); ax.selectAll('*').remove();
    ax.append('circle').attr('cx', m.l + 6).attr('cy', 10).attr('r', 5.5).attr('fill', COL.public);
    ax.append('text').attr('x', m.l + 17).attr('y', 14).attr('font-size', 12).text('Pública');
    ax.append('circle').attr('cx', m.l + 80).attr('cy', 10).attr('r', 5.5).attr('fill', COL.concertat);
    ax.append('text').attr('x', m.l + 91).attr('y', 14).attr('font-size', 12).text('Privada (tota)');
    ax.append('text').attr('x', W - 2).attr('y', 30).attr('text-anchor', 'end').attr('font-size', 11).attr('fill', '#41506b').text('Bretxa (pp)');
    ax.append('g').attr('class', 'tick').attr('transform', 'translate(0,48)').call(d3.axisTop(x).ticks(6).tickFormat(d => d + ' %').tickSize(0)).select('.domain').remove();
    /* cos */
    const H = Math.max(RH * rows.length + 8, 60);
    const svg = d3.select('#c-p3').attr('viewBox', `0 0 ${W} ${H}`).attr('class', 'chart dumb'); svg.selectAll('*').remove();
    svg.append('g').attr('class', 'gl').selectAll('line').data(x.ticks(6)).join('line').attr('x1', d => x(d)).attr('x2', d => x(d)).attr('y1', 0).attr('y2', H);
    const row = svg.selectAll('g.row').data(rows, r => r.d.codi).join('g').attr('class', 'row').attr('transform', (r, i) => `translate(0,${i * RH + 4})`)
      .attr('tabindex', 0).attr('role', 'button')
      .attr('aria-label', r => `${nom(r.d)}: pública ${f1(r.v.pub)} per cent, privada ${f1(r.v.priv)} per cent. Selecciona el municipi.`)
      .on('click', (ev, r) => select(r.d.codi))
      .on('keydown', (ev, r) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select(r.d.codi); } });
    row.append('rect').attr('class', 'hit').attr('x', 0).attr('y', 0).attr('width', W).attr('height', RH).attr('fill', 'transparent');
    row.append('text').attr('class', 'lab').attr('x', m.l - 8).attr('y', RH / 2 + 4).attr('text-anchor', 'end').text(r => { const s = nom(r.d); return s.length > 20 ? s.slice(0, 19) + '…' : s; });
    row.append('line').attr('x1', r => x(r.v.pub)).attr('x2', r => x(r.v.priv)).attr('y1', RH / 2).attr('y2', RH / 2).attr('stroke', '#8a97ab').attr('stroke-width', 2);
    row.append('circle').attr('cx', r => x(r.v.pub)).attr('cy', RH / 2).attr('r', 5).attr('fill', COL.public);
    row.append('circle').attr('cx', r => x(r.v.priv)).attr('cy', RH / 2).attr('r', 5).attr('fill', COL.concertat);
    row.append('text').attr('x', W - m.r + 4).attr('y', RH / 2 + 4).attr('font-size', 11.5).attr('fill', '#41506b').text(r => sgn(r.gap));
    hover(row, r => `<b>${nom(r.d)}</b><span class="dim">${r.d.comarca}</span>Pública: <b>${pc(r.v.pub)}</b> (${f0(r.d.mat_public)} alumnes)<br>Privada: <b>${pc(r.v.priv)}</b> (${f0(r.d.mat_concertat + r.d.mat_privat)} alumnes)<br>Bretxa: <b>${sgn(r.gap)} pp</b>`);
    if (!rows.length) svg.append('text').attr('x', 10).attr('y', 30).attr('font-size', 13).text('Cap municipi coincideix amb aquest filtre.');
    /* alinear l'eix amb la barra de desplaçament */
    const sc = $('#p3-scroll'), sbw = sc.offsetWidth - sc.clientWidth;
    $('#c-p3-axis').style.width = `calc(100% - ${sbw}px)`;
    refreshP3();
    /* resum i taula */
    if (rows.length) {
      const med = d3.median(rows, r => r.gap), maxr = d3.greatest(rows, r => r.gap), pos = rows.filter(r => r.gap > 0).length;
      $('#sum-p3').textContent = `${rows.length === 1 ? 'Del municipi mostrat' : 'Dels ' + rows.length + ' municipis mostrats'}, ${rows.length === 1 ? (pos ? 'el pes és més alt a la pública' : 'el pes és més alt a la privada') : 'en ' + pos + ' el pes és més alt a la pública que a la privada'}. La bretxa mediana és de ${sgn(med)} punts percentuals i la més gran és a ${nom(maxr.d)} (${sgn(maxr.gap)} punts).`;
    } else $('#sum-p3').textContent = 'Cap municipi coincideix amb aquest filtre.';
    table($('#t-p3'), ['Municipi', 'Comarca', 'Pública (%)', 'Privada (%)', 'Bretxa (pp)'], rows.map(r => [nom(r.d), r.d.comarca, f1(r.v.pub), f1(r.v.priv), sgn(r.gap)]));
  }
  function refreshP3() { d3.selectAll('#c-p3 g.row').classed('sel', r => r.d.codi === state.sel); }
  listeners.push(refreshP3);

  /* =====================================================================
     P4 · Renda comarcal
     ===================================================================== */
  const COM = d3.rollups(M, v => ({
    nom: v[0].comarca, cod: v[0].codi_comarca, mat: sum(v, d => d.mat), nese: sum(v, d => d.nese), estr: sum(v, d => d.estr),
    priv: sum(v, d => d.mat_concertat + d.mat_privat), ava: sum(v, d => d.ava_d + d.ava_h), prom: sum(v, d => d.prom_d + d.prom_h), rfdb: v[0].rfdb_per_habitant, nmun: v.length
  }), d => d.codi_comarca).map(r => r[1]);
  const P4M = {
    nese: { lab: 'Alumnat amb NESE (%)', f: c => c.nese / c.mat * 100 },
    estr: { lab: "Alumnat d'origen no espanyol (%)", f: c => c.estr / c.mat * 100 },
    priv: { lab: 'Alumnat en centres privats (%)', f: c => c.priv / c.mat * 100 },
    prom: { lab: 'Promoció sense pendents (%)', f: c => c.prom / c.ava * 100 }
  };
  const ui4 = { y: 'nese' };
  fillSelect('#sel-p4-y', Object.entries(P4M).map(([k, v]) => [k, v.lab]), 'nese', v => { ui4.y = v; drawP4(); });
  function drawP4() {
    const met = P4M[ui4.y];
    $('#p4-title').textContent = `${met.lab.replace(' (%)', '')} i renda per habitant`;
    const pts = COM.map(c => ({ c, x: c.rfdb, y: met.f(c) }));
    const W = 640, H = 430, m = { t: 18, r: 24, b: 52, l: 58 };
    const svg = d3.select('#c-p4').attr('viewBox', `0 0 ${W} ${H}`); svg.selectAll('*').remove();
    const xe = d3.extent(pts, p => p.x), ye = d3.extent(pts, p => p.y);
    const x = d3.scaleLinear([Math.floor(xe[0] / 1000) * 1000 - 500, Math.ceil(xe[1] / 1000) * 1000 + 500], [m.l, W - m.r]);
    const y = d3.scaleLinear([Math.max(0, Math.floor(ye[0] / 5) * 5 - 5), Math.ceil(ye[1] / 5) * 5 + 5], [H - m.b, m.t]);
    const r = d3.scaleSqrt([0, d3.max(COM, c => c.mat)], [3, 24]);
    svg.append('g').attr('class', 'gl').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', d => y(d)).attr('y2', d => y(d));
    svg.append('g').attr('class', 'tick').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(d => d + ' %').tickSize(0)).select('.domain').remove();
    svg.append('g').attr('class', 'tick').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat(d => f0(d)).tickSize(4));
    svg.append('text').attr('x', (m.l + W - m.r) / 2).attr('y', H - 10).attr('text-anchor', 'middle').attr('font-size', 12.5).text('Renda disponible bruta per habitant, 2023 (€)');
    svg.append('text').attr('transform', `translate(14,${(m.t + H - m.b) / 2}) rotate(-90)`).attr('text-anchor', 'middle').attr('font-size', 12.5).text(met.lab);
    const fit = ols(pts);
    const [x0, x1] = x.domain();
    svg.append('line').attr('x1', x(x0)).attr('x2', x(x1)).attr('y1', y(fit.a + fit.b * x0)).attr('y2', y(fit.a + fit.b * x1)).attr('stroke', '#14213d').attr('stroke-width', 1.8).attr('stroke-dasharray', '6 5');
    const dots = svg.append('g').selectAll('circle').data(pts.sort((a, b) => b.c.mat - a.c.mat)).join('circle').attr('class', 'c4')
      .attr('cx', p => x(p.x)).attr('cy', p => y(p.y)).attr('r', p => r(p.c.mat)).attr('fill', '#0072b2').attr('fill-opacity', .55).attr('stroke', '#0b3c6d').attr('stroke-width', 1.2);
    hover(dots, p => `<b>${p.c.nom}</b>Renda: ${f0(p.x)} €<br>${met.lab.replace(' (%)', '')}: <b>${pc(p.y)}</b><br><span class="dim">${f0(p.c.mat)} alumnes d'ESO</span>`);
    const lab = new Set([...pts.slice(0, 4), d3.least(pts, p => p.x), d3.greatest(pts, p => p.x)].map(p => p.c.cod));
    svg.append('g').selectAll('text').data(pts.filter(p => lab.has(p.c.cod))).join('text')
      .attr('x', p => x(p.x) + r(p.c.mat) + 4).attr('y', p => y(p.y) + 4).attr('font-size', 11.5).attr('paint-order', 'stroke').attr('stroke', '#f6f8fa').attr('stroke-width', 3).text(p => p.c.nom);
    svg.append('circle').attr('id', 'p4sel').attr('fill', 'none').attr('stroke', '#d55e00').attr('stroke-width', 3).attr('display', 'none');
    drawP4._x = x; drawP4._y = y; drawP4._r = r; drawP4._pts = pts;
    refreshP4();
    const hi = d3.greatest(pts, p => p.x), lo = d3.least(pts, p => p.x);
    $('#sum-p4').textContent = `Entre les ${pts.length} comarques, la correlació entre la renda i aquest indicador és ${f2(fit.r)} (${strength(fit.r)}). La comarca amb més renda, ${hi.c.nom} (${f0(hi.x)} €), té un ${f1(hi.y)} %; la que en té menys, ${lo.c.nom} (${f0(lo.x)} €), un ${f1(lo.y)} %.`;
    table($('#t-p4'), ['Comarca', 'Renda per habitant (€)', met.lab, "Alumnes d'ESO"], pts.slice().sort((a, b) => a.x - b.x).map(p => [p.c.nom, f0(p.x), f1(p.y), f0(p.c.mat)]));
  }
  function refreshP4() {
    const s = $('#p4sel'), d = byCode.get(state.sel);
    if (!s) return;
    if (!d || !drawP4._pts) { s.setAttribute('display', 'none'); return; }
    const p = drawP4._pts.find(q => q.c.cod === d.codi_comarca);
    s.setAttribute('display', null); s.removeAttribute('display');
    s.setAttribute('cx', drawP4._x(p.x)); s.setAttribute('cy', drawP4._y(p.y)); s.setAttribute('r', drawP4._r(p.c.mat) + 4);
  }
  listeners.push(refreshP4);

  /* =====================================================================
     P5 · Oferta escolar
     ===================================================================== */
  const ui5 = { min: 100 };
  const nesVals = M.map(d => d.tx_nese).filter(ok).sort(d3.ascending);
  const sc5 = d3.scaleSequential(d3.interpolateRgb('#d3e3f3', '#08306b')).domain([d3.quantile(nesVals, .05), d3.quantile(nesVals, .95)]).clamp(true);
  $('#leg-p5').innerHTML = `<span>${f0(sc5.domain()[0])} % NESE</span><i style="background:linear-gradient(90deg,${sc5(sc5.domain()[0])},${sc5(sc5.domain()[1])})"></i><span>${f0(sc5.domain()[1])} % o més</span>`;
  $('#rng-p5').addEventListener('input', e => { ui5.min = +e.target.value; $('#out-p5').textContent = f0(ui5.min); drawP5(); });
  const GY = M.filter(d => d.mat >= 50 && ok(d.alumnes_grup)).map(d => d.alumnes_grup);
  const jit = c => { const h = Math.sin(c * 12.9898) * 43758.5453; return h - Math.floor(h); };
  const px = d => d.pes_priv === 0 ? -11 + jit(d.codi) * 8 : d.pes_priv;
  function drawP5() {
    const data = M.filter(d => d.mat >= ui5.min && ok(d.alumnes_grup)).sort((a, b) => b.mat - a.mat);
    const W = 640, H = 440, m = { t: 14, r: 20, b: 56, l: 52 };
    const svg = d3.select('#c-p5').attr('viewBox', `0 0 ${W} ${H}`); svg.selectAll('*').remove();
    const x = d3.scaleLinear([-13, 100], [m.l, W - m.r]);
    const y = d3.scaleLinear([Math.floor(d3.min(GY) / 5) * 5, Math.ceil(d3.max(GY) / 5) * 5], [H - m.b, m.t]);
    const r = d3.scaleSqrt([0, d3.max(M, d => d.mat)], [3, 26]);
    svg.append('g').attr('class', 'gl').selectAll('line').data(y.ticks(6)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', d => y(d)).attr('y2', d => y(d));
    svg.append('g').attr('class', 'tick').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(0)).select('.domain').remove();
    svg.append('g').attr('class', 'tick').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues([20, 40, 60, 80, 100]).tickFormat(d => d + ' %').tickSize(4));
    svg.append('line').attr('x1', x(-.5)).attr('x2', x(-.5)).attr('y1', m.t).attr('y2', H - m.b).attr('stroke', '#8a97ab').attr('stroke-dasharray', '3 3');
    svg.append('text').attr('x', x(-6.5)).attr('y', H - m.b + 20).attr('text-anchor', 'middle').attr('font-size', 11.5).text('Només');
    svg.append('text').attr('x', x(-6.5)).attr('y', H - m.b + 33).attr('text-anchor', 'middle').attr('font-size', 11.5).text('pública');
    svg.append('text').attr('x', (x(0) + W - m.r) / 2).attr('y', H - 10).attr('text-anchor', 'middle').attr('font-size', 12.5).text("Pes dels centres privats (% de l'alumnat d'ESO del municipi)");
    svg.append('text').attr('transform', `translate(14,${(m.t + H - m.b) / 2}) rotate(-90)`).attr('text-anchor', 'middle').attr('font-size', 12.5).text('Alumnes per grup');
    const med = data.length ? d3.median(data, d => d.alumnes_grup) : null;
    if (med != null) {
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(med)).attr('y2', y(med)).attr('stroke', '#d55e00').attr('stroke-width', 1.6).attr('stroke-dasharray', '6 4');
      svg.append('text').attr('x', W - m.r).attr('y', y(med) - 6).attr('text-anchor', 'end').attr('font-size', 11.5).attr('fill', '#a84300').attr('paint-order', 'stroke').attr('stroke', '#f6f8fa').attr('stroke-width', 3).text(`Mediana: ${f1(med)}`);
    }
    const dots = svg.append('g').selectAll('circle').data(data, d => d.codi).join('circle').attr('class', 'c5').attr('cx', d => x(px(d))).attr('cy', d => y(d.alumnes_grup)).attr('r', d => r(d.mat))
      .attr('fill', d => ok(d.tx_nese) ? sc5(d.tx_nese) : '#ccc').attr('fill-opacity', .88).attr('stroke', '#14213d').attr('stroke-width', .8).style('cursor', 'pointer')
      .on('click', (ev, d) => select(d.codi));
    hover(dots, d => `<b>${nom(d)}</b><span class="dim">${d.comarca} · ${f0(d.mat)} alumnes</span>Privada: <b>${pc(d.pes_priv)}</b> de l'alumnat<br>Alumnes per grup: <b>${f1(d.alumnes_grup)}</b><br>Alumnat amb NESE: ${pc(d.tx_nese)}`);
    svg.append('circle').attr('id', 'p5sel').attr('fill', 'none').attr('stroke', '#d55e00').attr('stroke-width', 3.2).attr('display', 'none');
    drawP5._x = x; drawP5._y = y; drawP5._r = r; drawP5._data = data;
    refreshP5();
    const none = data.filter(d => d.pes_priv === 0).length;
    const medOnly = d3.median(data.filter(d => d.pes_priv === 0), d => d.alumnes_grup), medMix = d3.median(data.filter(d => d.pes_priv > 0), d => d.alumnes_grup);
    $('#sum-p5').textContent = data.length ? `${data.length} municipis amb almenys ${f0(ui5.min)} alumnes d'ESO. En ${none} no hi ha cap alumne a la privada. La mediana d'alumnes per grup és de ${f1(med)}: ${f1(medOnly)} als municipis només amb pública i ${f1(medMix)} als que també tenen privada.` : "Cap municipi arriba a aquest mínim d'alumnat.";
    table($('#t-p5'), ['Municipi', "Alumnes d'ESO", 'Pes privada (%)', 'Alumnes per grup', 'NESE (%)'], data.map(d => [nom(d), f0(d.mat), f1(d.pes_priv), f1(d.alumnes_grup), f1(d.tx_nese)]));
  }
  function refreshP5() {
    const s = $('#p5sel'), d = byCode.get(state.sel);
    if (!s) return;
    const hit = d && drawP5._data && drawP5._data.includes(d);
    if (!hit) { s.setAttribute('display', 'none'); return; }
    s.removeAttribute('display');
    s.setAttribute('cx', drawP5._x(px(d))); s.setAttribute('cy', drawP5._y(d.alumnes_grup)); s.setAttribute('r', drawP5._r(d.mat) + 4);
  }
  listeners.push(refreshP5);

  /* =====================================================================
     Fitxa del municipi
     ===================================================================== */
  const dlist = d3.select('#dl-mun');
  dlist.selectAll('option').data(M.slice().sort((a, b) => nom(a).localeCompare(nom(b), 'ca'))).join('option').attr('value', d => nom(d));
  $('#inp-mun').addEventListener('input', e => {
    const v = norm(e.target.value.trim());
    const d = M.find(x => norm(nom(x)) === v);
    if (d && d.codi !== state.sel) select(d.codi);
  });
  const barCell = (v, col, max) => ok(v) ? `<div class="bar2" style="color:${col}"><i style="width:${Math.max(1, v / max * 90)}px"></i><span style="color:#14213d">${f1(v)} %</span></div>` : '–';
  function renderFitxa() {
    const el = $('#fitxa'), d = byCode.get(state.sel);
    if (!d) { el.innerHTML = '<p class="empty">Cap municipi seleccionat. Escriu-ne el nom al camp de cerca o fes clic en un municipi als mapes i als gràfics.</p>'; return; }
    const sectors = [['public', 'Públic'], ['concertat', 'Privat concertat'], ['privat', 'Privat no concertat']];
    const small = '<span class="warn" title="Menys de 30 alumnes: percentatge poc estable"> *</span>';
    const rowsS = sectors.map(([k, l]) => {
      const mat = d['mat_' + k], ava = d['ava_' + k];
      if (!mat) return `<tr><td><span class="dot" style="background:${COL[k]}"></span>${l}</td><td colspan="5" class="warn">No hi ha alumnat d'ESO en aquest sector</td></tr>`;
      const fl = mat < 30 ? small : '', fa = ava < 30 ? small : '';
      return `<tr><td><span class="dot" style="background:${COL[k]}"></span>${l}</td><td>${f0(mat)}</td><td>${pc(d['pes_' + k])}</td><td>${pc(d['tx_nese_' + k])}${fl}</td><td>${pc(d['tx_estr_' + k])}${fl}</td><td>${pc(d['prom_tx_' + k])}${fa}</td></tr>`;
    }).join('');
    const gen = [['Promoció sense pendents', 'tx_prom', 'txProm', 100], ['Alumnat amb NESE', 'tx_nese', 'txNese', 70], ['Edat superior a la teòrica', 'tx_retard', 'txRetard', 30]]
      .map(([l, k, tk, max]) => `<tr><td>${l}</td><td>${barCell(d[k + '_d'], COL.DONA, max)}</td><td>${barCell(d[k + '_h'], COL.HOME, max)}</td><td class="warn">${pc(T[tk + '_d'])} · ${pc(T[tk + '_h'])}</td></tr>`).join('');
    const br = ok(d.brecha_nese) ? `Bretxa pública–privada en NESE: <b>${sgn(d.brecha_nese)} pp</b>` : 'Bretxa pública–privada: no calculable (cal almenys 50 alumnes a la pública i a la privada)';
    el.innerHTML = `
      <h3>${nom(d)}</h3>
      <p class="sub">${d.comarca} · ${d.area}</p>
      <div class="nums">
        <div><b>${f0(d.mat)}</b><span>alumnes d'ESO</span></div>
        <div><b>${f0(d.centres)}</b><span>centres</span></div>
        <div><b>${f0(d.grups)}</b><span>grups</span></div>
        <div><b>${ok(d.alumnes_grup) ? f1(d.alumnes_grup) : '–'}</b><span>alumnes per grup (Catalunya: ${f1(T.mat / T.grups)})</span></div>
        <div><b>${pc(d.tx_nese)}</b><span>amb NESE (Catalunya: ${pc(T.txNese)})</span></div>
        <div><b>${f0(d.rfdb_per_habitant)} €</b><span>renda per habitant de la comarca (Catalunya: ${f0(T.rfdb)} €)</span></div>
      </div>
      <table><caption>Per tipus de centre</caption>
        <thead><tr><th scope="col">Sector</th><th scope="col">Alumnes</th><th scope="col">% de la matrícula</th><th scope="col">% NESE</th><th scope="col">% origen no espanyol</th><th scope="col">% promoció sense pendents</th></tr></thead>
        <tbody>${rowsS}</tbody></table>
      <p>${br}.</p>
      <table><caption>Dones i homes</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col"><span class="dot" style="background:${COL.DONA}"></span>Dones</th><th scope="col"><span class="dot" style="background:${COL.HOME}"></span>Homes</th><th scope="col">Catalunya (dones · homes)</th></tr></thead>
        <tbody>${gen}</tbody></table>
      <p class="warn">* Menys de 30 alumnes: percentatge poc estable. La renda és comarcal.</p>`;
  }
  listeners.push(renderFitxa);

  /* ---------- Inici ---------- */
  drawP1(); drawP2(); drawP3(); drawP4(); drawP5(); renderFitxa();
  window.addEventListener('resize', () => { drawP3(); });
})();
