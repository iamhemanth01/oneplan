/* OnePlan: sample data, forecast model, driver split and challenge maths. No screen code.
   Every number on the page comes from here. The effects are learned from the sample sales, not typed in. */
(function (root) {
  var SEED = 7, WEEKS = 156, H = 3;        // 3 years of history, next 3 weeks forecast
  var COUNTRIES = [{ n: 'Italy', size: 1, t: 31, stores: 410 }, { n: 'Spain', size: .8, t: 33, stores: 325 }, { n: 'Greece', size: .35, t: 33, stores: 145 }, { n: 'Portugal', size: .3, t: 29, stores: 120 }];
  var FAMILIES = {
    impulse: { n: 'Impulse ice cream', truth: { temp: .031, promo: .44, price: -1.3, stores: .85 }, season: 1.0, skus: [['Classic stick', 1, 2.6], ['Almond stick', .9, 2.7], ['White stick', .6, 2.6], ['Vanilla cone', .7, 2.2], ['Chocolate cone', .6, 2.2], ['Ice lolly', .5, 1.5]] },
    tubs: { n: 'Take-home tubs', truth: { temp: .008, promo: .5, price: -1.6, stores: .8 }, season: .5, skus: [['Vanilla tub', .5, 5.2], ['Chocolate tub', .45, 5.2], ['Caramel tub', .35, 5.5], ['Pistachio tub', .25, 5.9]] },
    multi: { n: 'Multipacks', truth: { temp: .008, promo: .5, price: -1.4, stores: .9 }, season: .6, skus: [['Stick 6-pack', .5, 6.4], ['Cone 6-pack', .4, 5.8], ['Mini 12-pack', .3, 6.9]] }
  };
  var EFFECTS = ['temp', 'promo', 'price', 'stores'];

  function rng(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function woy(w) { return (w + 26) % 52; }                      // week 156 is week 27 of the year
  function season(w) { return Math.cos((woy(w) - 28) / 52 * 2 * Math.PI); }

  // ---------- sample history ----------
  function history(seed) {
    var R = rng(seed), N = function () { return Math.sqrt(-2 * Math.log(R() + 1e-12)) * Math.cos(2 * Math.PI * R()); };
    var hot = {}, common = [], temp = COUNTRIES.map(function () { return []; }), a = 0, w;
    for (var y = 0; y < 3; y++) for (var k = 0; k < 2; k++) { var st = y * 52 + (y ? -4 : 0) + 2 + k * 7 + Math.floor(R() * 3); if (st >= 0) { hot[st] = 3 + R(); hot[st + 1] = 3 + 1.5 * R(); } }
    for (w = 0; w < WEEKS; w++) { a = .4 * a + 1.1 * N(); common[w] = hot[w] && w < WEEKS - 4 ? hot[w] : Math.max(-3.5, Math.min(2.6, a)); COUNTRIES.forEach(function (c, i) { temp[i][w] = common[w] + .7 * N(); }); }
    var rows = [];
    Object.keys(FAMILIES).forEach(function (f) {
      var F = FAMILIES[f];
      COUNTRIES.forEach(function (c, ci) {
        // promotions and price changes are agreed per country; shop counts change per product
        var promo = [], price = [], lp = 0, left = 0, sh = 0;
        for (w = 0; w < WEEKS; w++) {
          if (left > 0) left--; else if (R() < .09) { left = 1; sh = .08 + .42 * R(); }
          promo[w] = left > 0 ? sh : 0;
          if (w === 38 || w === 90 || w === 142) lp += Math.log(1 + (f === 'tubs' ? .02 : .025) + .025 * R());
          price[w] = lp;
        }
        F.skus.forEach(function (s, si) {
          var ls = 0;
          for (w = 0; w < WEEKS; w++) {
            if (R() < .03) ls = Math.max(-.25, Math.min(.2, ls + .09 * N()));
            var closed = f === 'multi' && ci === 3 && w >= WEEKS - 3;   // shops have closed and nobody told the model
            var mu = Math.log(56500 * c.size * s[1]) + F.season * season(w) + .0004 * w + F.truth.temp * temp[ci][w] + F.truth.promo * promo[w] + F.truth.price * price[w] + F.truth.stores * (ls + (closed ? Math.log(.78) : 0));
            var local = R() < .035 ? (R() < .7 ? -.35 : .3) : 0;        // a local event the model cannot see
            if (w >= WEEKS - 3) local = 0;
            rows.push({ f: f, ci: ci, si: si, w: w, temp: temp[ci][w], promo: promo[w], price: price[w], stores: ls, local: local, y: Math.exp(mu + local + (closed ? .05 : .17) * N()), eur: s[2] });
          }
        });
      });
    });
    return rows;
  }

  // ---------- the forecast model: one regression per product family ----------
  function feats(r, ns) {
    var n = ns * 4, x = new Float64Array(n + 9), a = 2 * Math.PI * woy(r.w) / 52;
    x[r.ci * ns + r.si] = 1; x[n] = Math.cos(a); x[n + 1] = Math.sin(a); x[n + 2] = r.w / 52; x[n + 3] = Math.cos(2 * a); x[n + 4] = Math.sin(2 * a);
    EFFECTS.forEach(function (e, i) { x[n + 5 + i] = r[e]; }); return x;
  }
  function fit(rows, ns) {
    var n = ns * 4 + 9, i, j, k, M = []; for (i = 0; i < n; i++) M.push(new Float64Array(2 * n + 1));
    var X = rows.map(function (r) { return feats(r, ns); });
    rows.forEach(function (r, q) { var x = X[q], y = Math.log(r.y); for (i = 0; i < n; i++) if (x[i]) { M[i][2 * n] += x[i] * y; for (j = 0; j < n; j++) M[i][j] += x[i] * x[j]; } });
    for (i = 0; i < n; i++) { M[i][i] += .001; M[i][n + i] = 1; }
    for (i = 0; i < n; i++) { var d = M[i][i]; for (j = 0; j <= 2 * n; j++) M[i][j] /= d; for (k = 0; k < n; k++) if (k !== i && M[k][i]) { var g = M[k][i]; for (j = 0; j <= 2 * n; j++) M[k][j] -= g * M[i][j]; } }
    var b = M.map(function (r) { return r[2 * n]; }), s2 = 0;
    rows.forEach(function (r, q) { var e = Math.log(r.y); for (i = 0; i < n; i++) e -= X[q][i] * b[i]; s2 += e * e; }); s2 /= rows.length - n;
    var out = { ns: ns, b: b, eff: {}, se: {} };
    EFFECTS.forEach(function (e, q) { var p = ns * 4 + 5 + q; out.eff[e] = b[p]; out.se[e] = Math.sqrt(s2 * M[p][n + p]); });
    return out;
  }
  function predict(m, r) { var x = feats(r, m.ns), s = 0; for (var i = 0; i < x.length; i++) s += x[i] * m.b[i]; return Math.exp(s); }
  function logMean(a, b) { return Math.abs(a - b) < 1e-9 * b ? b : (a - b) / Math.log(a / b); }

  // ---------- set up once ----------
  var rows = history(root.FX_SEED || SEED), byF = {}, model = {};
  Object.keys(FAMILIES).forEach(function (f) { byF[f] = rows.filter(function (r) { return r.f === f; }); model[f] = fit(byF[f], FAMILIES[f].skus.length); });
  var last = {}; rows.forEach(function (r) { if (r.w === WEEKS - 1) last[r.f + r.ci + '-' + r.si] = r; });
  var HEAT = [3.2, 3.4, 3.1, 2.8];                                // the weather forecast: degrees above normal, by country

  // ---------- the three cases. inputs are what the planner can correct ----------
  var CASES = {
    heat: { f: 'impulse', cs: [0, 1, 2, 3], place: 'Southern Europe', tab: 'Heatwave', base: { heat: 1, heatWeeks: 3, promoStores: 110, newStores: 24, priceUp: 0, closed: 0, gap: 0 } },
    price: { f: 'tubs', cs: [1], place: 'Spain', tab: 'Price rise', base: { heat: 1, heatWeeks: 3, promoStores: 0, newStores: 0, priceUp: 5, closed: 0, gap: 0 } },
    gap: { f: 'multi', cs: [3], place: 'Portugal', tab: 'Unexplained drop', base: { heat: 1, heatWeeks: 3, promoStores: 0, newStores: 0, priceUp: 0, closed: 0, gap: 0 } }
  };
  function avgTemp(cs, normal) { var a = 0, b = 0; cs.forEach(function (c) { a += COUNTRIES[c].size * (normal ? COUNTRIES[c].t : HEAT[c]); b += COUNTRIES[c].size; }); return a / b; }

  // forecast for one group of products and countries, with the exact split of the change into drivers
  function storesIn(cs) { return cs.reduce(function (a, c) { return a + COUNTRIES[c].stores; }, 0); }
  // o: one week (h), one product (si), or a store total other than that of the countries given
  function explain(f, cs, inp, o) {
    o = o || {}; var STORES = o.stores || storesIn(cs);
    var m = model[f], ns = m.ns, d = { heat: 0, promo: 0, stores: 0, price: 0, closed: 0, gap: 0 }, F0 = 0, F1 = 0, E0 = 0, E1 = 0;
    cs.forEach(function (ci) {
      for (var si = 0; si < ns; si++) for (var h = 0; h < H; h++) {
        if ((o.h !== undefined && h !== o.h) || (o.si !== undefined && si !== o.si)) continue;
        var z = last[f + ci + '-' + si], r0 = { ci: ci, si: si, w: WEEKS + h, temp: 0, promo: 0, price: z.price, stores: z.stores };
        var step = {
          heat: h < inp.heatWeeks ? m.eff.temp * HEAT[ci] * inp.heat : 0,
          promo: m.eff.promo * inp.promoStores / STORES,
          stores: m.eff.stores * Math.log(1 + inp.newStores / STORES),
          closed: m.eff.stores * Math.log(1 - Math.min(STORES * .95, inp.closed) / STORES),
          price: m.eff.price * Math.log(1 + inp.priceUp / 100),
          gap: inp.gap
        }, tot = 0, k; for (k in step) tot += step[k];
        var a = predict(m, r0), b = a * Math.exp(tot), g = logMean(b, a); for (k in step) d[k] += g * step[k];
        F0 += a; F1 += b; E0 += a * z.eur; E1 += b * z.eur;
      }
    });
    var se = { heat: 'temp', promo: 'promo', stores: 'stores', closed: 'stores', price: 'price' }, list = [];
    Object.keys(d).forEach(function (k) {
      if (Math.abs(d[k] / F0) < 1e-6) return;
      var p = d[k] / F0 * 100, rel = k === 'gap' ? 1 : 1.96 * m.se[se[k]] / Math.abs(m.eff[se[k]]);
      list.push({ k: k, pts: p, lo: p - Math.abs(p) * rel, hi: p + Math.abs(p) * rel, sure: k === 'gap' || rel > .5 ? 'Low' : rel > .25 ? 'Medium' : 'High' });
    });
    list.sort(function (x, y) { return Math.abs(y.pts) - Math.abs(x.pts); });
    var total = (F1 / F0 - 1) * 100, rnd = roundTo(list.map(function (x) { return x.pts; }), total); list.forEach(function (x, i) { x.show = rnd[i]; });
    return { before: F0, after: F1, total: total, show: Math.round(total), eur: E1 - E0, eur0: E0, drivers: list };
  }
  function week(f, cs, inp, h) { return explain(f, cs, inp, { h: h }).after; }   // units in one of the 3 weeks
  // whole points that still add up to the rounded total
  function roundTo(v, total) {
    var r = v.map(Math.round), diff = Math.round(total) - r.reduce(function (a, b) { return a + b; }, 0), s = diff > 0 ? 1 : -1;
    v.map(function (x, i) { return { i: i, e: (x - r[i]) * s }; }).sort(function (a, b) { return b.e - a.e; }).slice(0, Math.abs(diff)).forEach(function (x) { r[x.i] += s; });
    return r;
  }

  // ---------- evidence ----------
  // sales for a family in some countries, week by week, after taking out every effect except one
  function evidence(f, cs, eff) {
    var m = model[f], by = {};
    byF[f].forEach(function (r) {
      if (cs.indexOf(r.ci) < 0) return; var z = {}, k; for (k in r) z[k] = r[k]; z[eff] = 0; var p = predict(m, z), b = by[r.w] = by[r.w] || { w: r.w, y: 0, p: 0, x: 0 };
      b.y += r.y; b.p += p; b.x += r[eff] * p;
    });
    return Object.keys(by).map(function (w) { var b = by[w]; return { w: +w, x: b.x / b.p, up: (b.y / b.p - 1) * 100 }; });
  }
  // hot weeks like this one: what heat added then, scaled to this week's temperature
  function hotWeeks(f, cs, degrees) {
    return evidence(f, cs, 'temp').filter(function (e) { return e.x >= 2.5; }).map(function (e) { return { w: e.w, x: e.x, up: e.up, scaled: (Math.exp(Math.log(1 + e.up / 100) / e.x * degrees) - 1) * 100 }; });
  }
  function events(f, cs, eff) {                                   // how many separate past events the model could learn from
    var n = 0, seen = {}; byF[f].forEach(function (r) { if (cs.indexOf(r.ci) < 0 || r.si) return; var k = r.ci, was = seen[k]; if (was !== undefined && Math.abs(r[eff] - was) > 1e-9 && r[eff] !== 0) n++; seen[k] = r[eff]; }); return n;
  }
  // sales over the last 3 weeks against the forecast, and how far they normally stray
  function shortfall(f, ci) {
    var m = model[f], y = [], p = [], w; for (w = 0; w < WEEKS; w++) { y[w] = 0; p[w] = 0; }
    byF[f].forEach(function (r) { if (r.ci === ci) { y[r.w] += r.y; p[r.w] += predict(m, r); } });
    var three = function (e) { return Math.log((y[e] + y[e - 1] + y[e - 2]) / (p[e] + p[e - 1] + p[e - 2])); }, past = []; for (w = 2; w < WEEKS - 3; w++) past.push(three(w));
    var sd = Math.sqrt(past.reduce(function (a, b) { return a + b * b; }, 0) / past.length), g = three(WEEKS - 1);
    return { log: g, pct: (Math.exp(g) - 1) * 100, usual: (Math.exp(2 * sd) - 1) * 100, odd: Math.abs(g) > 2 * sd, weeks: [2, 1, 0].map(function (b) { return (y[WEEKS - 1 - b] / p[WEEKS - 1 - b] - 1) * 100; }) };
  }

  // ---------- past overrides, judged against what then sold ----------
  var overrides = (function () {
    var R = rng(77), Q = rng(78), out = [];
    Object.keys(FAMILIES).forEach(function (f) {
      var m = fit(byF[f].filter(function (r) { return r.w < 104; }), FAMILIES[f].skus.length);   // a forecast that had not seen the year it is judged on
      byF[f].forEach(function (r) {
        if (r.w < 104) return; if (r.w >= WEEKS - 3) { var f0 = predict(m, r), a = Q(), b = Q(), c = Q(), h0 = r.temp >= 2.5, y0 = h0 && a < .6 ? 'heat' : a < .3 ? 'gut' : '', g0 = y0 === 'heat' ? .8 + .1 * b : y0 ? 1 + (b < .55 ? 1 : -1) * (.1 + .2 * c) : 1; out.push({ f: f, ci: r.ci, si: r.si, w: r.w, hot: h0, why: y0, up: g0 > 1, fc: f0, ov: f0 * g0, y: r.y, r: r, late: true }); return; }   /* the latest weeks: shown in analytics, not yet part of the track record */ var g = 1, why = '', hot = r.temp >= 2.5, u = R(), v = R();
        if (r.local && u < .8) { g = 1 + r.local * .8; why = 'local'; } else if (hot && u < .6) { g = .8 + .1 * v; why = 'heat'; } else if (u < .3) { g = 1 + (v < .55 ? 1 : -1) * (.1 + .2 * R()); why = 'gut'; }
        var fc = predict(m, r); out.push({ f: f, ci: r.ci, si: r.si, r: r, w: r.w, hot: hot, why: why, up: g > 1, fc: fc, ov: fc * g, y: r.y });
      });
    });
    return out;
  })();
  function record(f, up, hot) {
    var s = overrides.filter(function (o) { return o.why && !o.late && o.f === f && o.up === up && (!hot || o.hot); }), worse = s.filter(function (o) { return Math.abs(o.ov - o.y) > Math.abs(o.fc - o.y); }).length;
    return { n: s.length, worse: worse };
  }

  // ---------- the challenge: what would have to be true for the planner's number ----------
  function challenge(id, inp, target) {
    var c = CASES[id], x = explain(c.f, c.cs, inp), diff = target - x.total, main = x.drivers[0], up = diff > 0;
    var out = { target: target, now: x.show, diff: diff, up: up, main: main, need: main ? main.show + target - x.show : diff, record: record(c.f, up, id === 'heat' && inp.heat * inp.heatWeeks > 0) };
    if (Math.abs(target - x.show) < 1) { out.verdict = 'agree'; return out; }
    if (main && main.k === 'heat') {
      var hw = hotWeeks(c.f, c.cs, avgTemp(c.cs) * inp.heat * inp.heatWeeks / H); out.hot = hw.length; out.like = hw.filter(function (e) { return up ? e.scaled >= out.need : e.scaled <= out.need; }).length;
      out.verdict = out.like / out.hot >= .2 ? 'possible' : 'challenge';
    } else if (main && main.k !== 'gap') out.verdict = out.need >= main.lo && out.need <= main.hi ? 'possible' : 'challenge';
    else out.verdict = 'ask';
    return out;
  }

  // ---------- the overnight check of every forecast ----------
  // a change needs a person when it reaches the limit, or when sales are off and nothing explains it
  var rule = { limit: 5 };
  function active() { return Object.keys(CASES).filter(function (id) { var c = CASES[id]; return Math.abs(explain(c.f, c.cs, c.base).total) >= rule.limit || (id === 'gap' && shortfall(c.f, c.cs[0]).odd); }); }
  function overnight() {
    var res = { lines: 0, quiet: 0, groups: [] };
    Object.keys(FAMILIES).forEach(function (f) {
      COUNTRIES.forEach(function (c, ci) {
        var opt = {}, inp = { heat: 1, heatWeeks: 3, promoStores: 0, newStores: 0, priceUp: 0, closed: 0, gap: 0 };
        Object.keys(CASES).forEach(function (id) { if (CASES[id].f === f && CASES[id].cs.indexOf(ci) >= 0) { inp = CASES[id].base; opt.stores = storesIn(CASES[id].cs); } });
        var x = explain(f, [ci], inp, opt), s = shortfall(f, ci), n = FAMILIES[f].skus.length, flag = Math.abs(x.total) >= rule.limit || s.odd; res.lines += n; if (!flag) res.quiet += n;
        res.groups.push({ f: f, ci: ci, total: x.total, short: s.pct, flag: flag });
      });
    });
    return res;
  }

  // the history does not change, so each look at it is worked out once
  function once(fn) { var seen = {}; return function () { var k = JSON.stringify([].slice.call(arguments)); return seen[k] || (seen[k] = fn.apply(null, arguments)); }; }
  evidence = once(evidence); shortfall = once(shortfall); record = once(record); events = once(events);

  root.FX = { predict: predict, CASES: CASES, FAMILIES: FAMILIES, COUNTRIES: COUNTRIES, storesIn: storesIn, rule: rule, active: active, H: H, WEEKS: WEEKS, model: model, rows: rows, explain: explain, week: week, evidence: evidence, hotWeeks: hotWeeks, events: events, shortfall: shortfall, record: record, challenge: challenge, overnight: overnight, avgTemp: avgTemp, roundTo: roundTo, overrides: overrides };
  if (typeof module !== 'undefined') module.exports = root.FX;
})(typeof window !== 'undefined' ? window : globalThis);
