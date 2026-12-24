/* OnePlan: what comes before the review (the overnight check) and after it (supply check, S&OP summary).
   Uses the decisions made in the review. No screen code. */
(function (root) {
  var FX = root.FX || require('./model.js'), AI = root.AI || require('./ai.js'), IDS = function () { return FX.active(); };
  // master data that can be edited on the page. Supply figures are for impulse ice cream, in units
  var SUP = { week: 1455000, stock: 180000, margin: .35, budget: 21700000, shift: { units: 150000, fixed: 20000, each: .25 }, move: { units: 160000, each: .18 } };
  var FIRST = 27, SAMPLE = JSON.stringify(SUP);
  var FIELDS = [
    { k: 'week', n: 'Production per week', u: 'units', min: 500000, max: 5000000 }, { k: 'stock', n: 'Stock at the start of week ' + FIRST, u: 'units', min: 0, max: 5000000 },
    { k: 'shift.units', n: 'Weekend shift: extra units per week', u: 'units', min: 0, max: 2000000 }, { k: 'shift.fixed', n: 'Weekend shift: set-up cost', u: '€', min: 0, max: 1000000 }, { k: 'shift.each', n: 'Weekend shift: cost per unit', u: '€', min: 0, max: 10 },
    { k: 'move.units', n: 'Northern Europe: stock that can be moved', u: 'units', min: 0, max: 5000000 }, { k: 'move.each', n: 'Northern Europe: transport cost per unit', u: '€', min: 0, max: 10 },
    { k: 'margin', n: 'Margin on sales', u: '%', min: 1, max: 90 }, { k: 'budget', n: 'Sales budget, all products, 3 weeks', u: '€', min: 1000000, max: 100000000 }, { k: 'limit', n: 'A change needs you when it reaches', u: '%', min: 5, max: 15 }];
  function getField(k) { if (k === 'limit') return FX.rule.limit; if (k === 'margin') return Math.round(SUP.margin * 1000) / 10; return k.split('.').reduce(function (o, q) { return o[q]; }, SUP); }
  function standard(k) { if (k === 'limit') return 5; var d = JSON.parse(SAMPLE); return k === 'margin' ? Math.round(d.margin * 1000) / 10 : k.split('.').reduce(function (o, q) { return o[q]; }, d); }
  // returns '' when saved, otherwise what is wrong; a wrong value changes nothing
  function setField(k, raw) {
    var f = FIELDS.filter(function (q) { return q.k === k; })[0], t = String(raw).replace(/[,\s€%]/g, ''), v = t === '' ? NaN : Number(t);
    if (!isFinite(v)) return 'Please enter a number.'; if (v < f.min || v > f.max) return 'Please enter a number from ' + f.min.toLocaleString('en-US') + ' to ' + f.max.toLocaleString('en-US') + '.';
    if (k === 'limit') FX.rule.limit = v; else if (k === 'margin') SUP.margin = v / 100; else { var q = k.split('.'); if (q.length === 2) SUP[q[0]][q[1]] = v; else SUP[k] = v; } return '';
  }
  function resetFields() { var d = JSON.parse(SAMPLE), k; for (k in d) SUP[k] = d[k]; FX.rule.limit = 5; }

  function units(v) { v = Math.abs(v); return v >= 999500 ? (v / 1e6).toFixed(2) + 'M' : Math.round(v / 1000) + 'K'; }

  // ---------- before: what came in overnight ----------
  function overnight() {
    var h = FX.CASES.heat.base, p = FX.CASES.price.base, o = FX.overnight(), g = AI.gapInfo();
    return { lines: o.lines, quiet: o.quiet, rows: [
      { src: 'Weather', what: AI.one(FX.avgTemp(FX.CASES.heat.cs)) + '° above normal for the next 3 weeks', to: 'heat' },
      { src: 'Promotion calendar', what: 'A new promotion on impulse ice cream, in ' + h.promoStores + ' stores', to: 'heat' },
      { src: 'Store listings', what: h.newStores + ' more stores start selling impulse ice cream', to: 'heat' },
      { src: 'Price list', what: 'Take-home tubs in Spain go up ' + p.priceUp + '%', to: 'price' },
      { src: 'Sales', what: 'Multipacks in Portugal sold ' + Math.round(-g.pct) + '% below forecast, for the third week', to: 'gap' }] };
  }

  // ---------- after: the decided forecast ----------
  function decided(st) { return st.done ? st.done.v : AI.now(st); }
  function lines(states) {
    return IDS().map(function (id) { var st = states[id], x = AI.calc(st), v = decided(st); return { id: id, name: AI.name(id), v: v, ai: x.show, before: x.before, delta: x.before * v / 100, eur: x.eur0 * v / 100, eurAi: x.eur, st: st }; });
  }
  // can we make it? stock is used first, then each week's shortfall counts
  function supply(states) {
    var st = states.heat, x = AI.calc(st), v = decided(st), c = FX.CASES.heat, inp = st.inp, wk = [], stock = SUP.stock, short = 0, h;
    for (h = 0; h < FX.H; h++) wk.push({ n: FIRST + h, base: 0, ai: 0 });
    // split the decided total over the weeks in the same shape as the model's forecast
    var shape = weekly(c, inp), tot = shape.reduce(function (a, b) { return a + b; }, 0), all = x.before * (1 + v / 100);
    wk.forEach(function (w, i) { w.need = all * shape[i] / tot; var can = SUP.week + stock, use = Math.min(w.need, can); w.make = Math.min(w.need, SUP.week); w.stock = Math.max(0, use - SUP.week); stock -= w.stock; w.short = Math.max(0, w.need - can); short += w.short; });
    if (short < 1000) short = 0;                                    // too small to act on
    var price = x.eur0 / x.before, promo = x.drivers.filter(function (d) { return d.k === 'promo'; })[0], per = promo && st.manual === null && !(st.done && st.done.kind === 'reject') ? x.before * promo.pts / 100 / FX.H : 0, later = wk.filter(function (w) { return w.short > 0; }).length;
    var opts = [
      { k: 'shift', n: 'Add a weekend shift', cap: SUP.shift.units * Math.min(2, later), cost: function (u) { return SUP.shift.fixed + SUP.shift.each * u; } },
      { k: 'move', n: 'Move stock from Northern Europe', cap: SUP.move.units, cost: function (u) { return SUP.move.each * u; } },
      { k: 'cap', n: 'Stop the promotion early', cap: per * later, sells: false, cost: function () { return 0; } }];
    var out = { weeks: wk, short: short, pct: short ? short / wk.reduce(function (a, w) { return a + (w.short > 0 ? w.need : 0); }, 0) * 100 : 0, lost: short * price, price: price, opts: opts.filter(function (o) { return o.cap >= 1000; }) };
    out.opts.forEach(function (o) { o.alone = plan(out, [o.k]); });
    out.best = best(out); return out;
  }
  function weekly(c, inp) {
    var a = []; for (var h = 0; h < FX.H; h++) { a.push(FX.week(c.f, c.cs, inp, h)); } return a;
  }
  // what a set of options does: cheapest units first; stopping the promotion only avoids demand, it sells nothing
  function plan(s, ks) {
    var left = s.short, cost = 0, saved = 0, by = {};
    ['move', 'shift', 'cap'].forEach(function (k) { var o = s.opts.filter(function (q) { return q.k === k; })[0]; if (!o || ks.indexOf(k) < 0 || left <= 0) return; var u = Math.min(left, o.cap); left -= u; by[k] = u; if (o.sells !== false) saved += u; cost += o.cost(u); });
    if (left < 1000) left = 0;
    return { left: left, cost: cost, saved: saved, gain: saved * s.price * SUP.margin - cost, by: by };
  }
  // the AI's proposal: the set worth most, and the smallest set when two are equal
  function best(s) {
    var sets = [[]], top = null; s.opts.forEach(function (o) { sets = sets.concat(sets.map(function (q) { return q.concat(o.k); })); });
    sets.sort(function (a, b) { return a.length - b.length; }).forEach(function (q) { var p = plan(s, q); if (!top || p.gain > top.p.gain + 1) top = { ks: q, p: p }; }); return top.ks;
  }
  function names(s, ks) { return s.opts.filter(function (o) { return ks.indexOf(o.k) >= 0; }).map(function (o) { return o.n.charAt(0).toLowerCase() + o.n.slice(1); }).join(' and '); }
  function supplySays(s, ks, states) {
    var st = states.heat, x = AI.calc(st), v = decided(st);
    if (!s.short) return { t: 'We can supply this plan. No conflict found.', s: v < x.show - 1 ? (st.done && st.done.kind === 'reject' ? 'That is with last week’s forecast' : 'That is with your ' + AI.pct(v)) + '. If my ' + AI.pct(x.show) + ' is right, we would run short.' + ' ' + atRisk(states) : 'Production and stock cover every week.' };
    var wk = s.weeks.filter(function (w) { return w.short > 0; }).map(function (w) { return w.n; }), p = plan(s, s.best);
    return { t: 'We cannot make enough impulse ice cream: ' + units(s.short) + ' units short in week' + (wk.length > 1 ? 's ' : ' ') + wk.join(wk.length > 2 ? ', ' : ' and ') + '.', s: 'That is ' + AI.eur(s.lost) + ' of sales. ' + (s.best.length ? 'I suggest we ' + names(s, s.best) + '. That adds about ' + AI.eur(p.gain) + ' of profit after costs' + (p.left ? ', and still leaves ' + units(p.left) + ' units short.' : ', and closes the gap.') : 'No option pays for itself, so I would accept the shortfall.') };
  }
  function atRisk(states) { var f = {}, k; for (k in states) f[k] = states[k]; var q = {}; for (k in states.heat) q[k] = states.heat[k]; q.manual = null; q.done = { kind: 'approve', v: AI.calc(states.heat).show }; f.heat = q; var s = supply(f); return s.short ? 'The shortage would be about ' + units(s.short) + ' units, or ' + AI.eur(s.lost) + ' of sales.' : ''; }
  // ---------- against the budget ----------
  function planValue() { var t = 0; Object.keys(FX.FAMILIES).forEach(function (f) { FX.COUNTRIES.forEach(function (c, ci) { t += FX.explain(f, [ci], ZERO).eur0; }); }); return t; }
  var ZERO = { heat: 0, heatWeeks: 0, promoStores: 0, newStores: 0, priceUp: 0, closed: 0, gap: 0 }, LASTPLAN = planValue();
  function budget(states, ks) {
    var s = supply(states), p = plan(s, ks || s.best), want = LASTPLAN + lines(states).reduce(function (a, l) { return a + l.eur; }, 0), sales = want - (p.left + (p.by.cap || 0)) * s.price, off = (sales / SUP.budget - 1) * 100, r = Math.round(off * 10) / 10;
    var st = Math.abs(off) < 1 ? 'ok' : off > 0 ? 'warn' : 'bad', word = st === 'ok' ? 'on budget' : AI.one(Math.abs(r)) + '% ' + (off > 0 ? 'above' : 'below') + ' budget';
    return { last: LASTPLAN, want: want, sales: sales, budget: SUP.budget, off: off, state: st, word: word, none: (want - s.lost) / SUP.budget * 100 - 100, short: s.short };
  }
  function mil(v) { return '€' + (v / 1e6).toFixed(1) + 'M'; }
  function budgetSays(b) {
    var t = 'Expected sales are ' + mil(b.sales) + ' against a budget of ' + mil(b.budget) + ': ' + b.word + '.';
    if (b.short && b.none <= -1 && b.off > -1) t += ' Without closing the gap, we would be ' + AI.one(Math.abs(Math.round(b.none * 10) / 10)) + '% below budget.';
    else if (b.state === 'bad') t += ' Finance needs to know.'; else if (b.state === 'warn') t += ' Finance may want to raise the outlook.'; return t;
  }

  // ---------- every forecast, for the master data page ----------
  function forecasts(states) {
    var ids = IDS(), out = [];
    Object.keys(FX.FAMILIES).forEach(function (f) { FX.COUNTRIES.forEach(function (c, ci) { FX.FAMILIES[f].skus.forEach(function (sku, si) {
      var id = Object.keys(FX.CASES).filter(function (q) { var k = FX.CASES[q]; return k.f === f && k.cs.indexOf(ci) >= 0; })[0], mine = id && ids.indexOf(id) >= 0, st = id && states[id];
      var inp = mine ? st.inp : id ? FX.CASES[id].base : { heat: 1, heatWeeks: 3, promoStores: 0, newStores: 0, priceUp: 0, closed: 0, gap: 0 }, x = FX.explain(f, [ci], inp, { si: si, stores: id ? FX.storesIn(FX.CASES[id].cs) : 0 });
      out.push({ f: f, family: FX.FAMILIES[f].n, sku: sku[0], place: c.n, before: x.before, ch: mine && (st.done || st.manual !== null) ? (st.done && st.done.kind !== 'reject' && st.manual === null ? x.show : decided(st)) : x.show, id: mine ? id : '', done: mine && st.done ? (st.done.kind === 'reject' ? 'Rejected' : 'Approved') : '' });
    }); }); });
    return out;
  }

  // the other forecasts: make less, or nothing to do
  function others(states) { return lines(states).filter(function (l) { return l.id !== 'heat'; }).map(function (l) { return { name: l.name, t: Math.abs(l.delta) < 500 ? 'No change to production' : l.delta < 0 ? 'Make ' + units(l.delta) + ' fewer units, worth ' + AI.eur(l.eur) + ' of sales' : 'Make ' + units(l.delta) + ' more units. There is room for this' }; }); }

  // ---------- the S&OP summary ----------
  function summary(states, ks) {
    var L = lines(states), s = supply(states), p = plan(s, ks), sum = L.reduce(function (a, l) { return a + l.eur; }, 0), ask = [], open = [];
    var wait = L.filter(function (l) { return !l.st.done; }).length;
    var changes = L.map(function (l) {
      var st = l.st, x = AI.calc(st), why = st.done && st.done.kind === 'reject' ? 'AI forecast of ' + AI.pct(x.show) + ' rejected; last week’s forecast stays' : st.manual !== null ? 'Planner’s number; the AI’s was ' + AI.pct(x.show) + '. Reason: ' + (st.reason || 'not given yet') : x.drivers.map(function (d) { return AI.LABEL[d.k].toLowerCase() + ' ' + (AI.pct(d.show).replace('%', '') || '0'); }).join(', ');
      return { name: l.name, v: AI.pct(l.v) || '0%', open: !st.done, why: why.charAt(0).toUpperCase() + why.slice(1), facts: st.facts.slice() };
    });
    if (s.short) ask.push(ks.length ? 'Agree to ' + names(s, ks) + '. Cost: ' + AI.eur(p.cost) + '. It saves ' + AI.eur(p.saved * s.price) + ' of sales' + (p.left ? ' and leaves ' + units(p.left) + ' units short.' : ' and closes the gap.') : 'Accept a shortfall of ' + units(s.short) + ' units, or ' + AI.eur(s.lost) + ' of sales.');
    var ht = states.heat, pr = states.price, gp = states.gap;
    if (!s.short && atRisk(states) && decided(ht) < AI.calc(ht).show - 1) open.push('Impulse ice cream: if the AI’s forecast is right, we run short. ' + atRisk(states));
    if (IDS().indexOf('price') >= 0 && !(pr.done && pr.done.kind === 'reject') && pr.inp.priceUp) open.push('Tubs in Spain: the effect of the price rise is uncertain. Check after one week of sales.');
    if (!gp.inp.closed && !(gp.facts.length && gp.facts[0].indexOf('Reason') === 0)) open.push('Multipacks in Portugal: sales are ' + Math.round(-AI.gapInfo().pct) + '% below forecast and the cause is not known.');
    var bd = budget(states, ks);
    return { total: sum, wait: wait, budget: budgetSays(bd), bd: bd, left: p.left, ask: ask, changes: changes, supply: s.short ? 'Impulse ice cream is ' + units(s.short) + ' units short, or ' + AI.eur(s.lost) + ' of sales, without action.' : 'We can supply this plan.', open: open };
  }
  function money(v) { return Math.abs(v) < 5000 ? 'no change in demand' : AI.eur(v) + (v > 0 ? ' more' : ' less') + ' demand than last week’s plan'; }
  function text(m) {
    return [(m.wait ? 'DRAFT. ' : '') + 'S&OP summary, week ' + FIRST + ' (next 3 weeks)', '', 'In short: ' + money(m.total) + '.', '', 'FORECAST CHANGES'].concat(m.changes.map(function (c) { return '- ' + c.name + ': ' + c.v + (c.open ? ' (not decided yet)' : '') + '. ' + c.why + '.' + (c.facts.length ? ' From the planner: ' + c.facts.join('; ') + '.' : ''); }), ['', 'SUPPLY', '- ' + m.supply, '', 'BUDGET', '- ' + m.budget], m.ask.length ? ['', 'DECISION NEEDED'].concat(m.ask.map(function (a) { return '- ' + a; })) : [], m.open.length ? ['', 'STILL OPEN'].concat(m.open.map(function (a) { return '- ' + a; })) : []).join('\n');
  }

  root.PLAN = { FIELDS: FIELDS, getField: getField, standard: standard, setField: setField, resetFields: resetFields, budget: budget, budgetSays: budgetSays, forecasts: forecasts, mil: mil, FIRST: FIRST, overnight: overnight, lines: lines, supply: supply, plan: plan, names: names, supplySays: supplySays, others: others, summary: summary, text: text, money: money, units: units, SUP: SUP, decided: decided };
  if (typeof module !== 'undefined') module.exports = root.PLAN;
})(typeof window !== 'undefined' ? window : globalThis);
