/* OnePlan: the Monday after. Who was closer, what planners taught the agents, and how it is used the next time.
   The "actual" sales are made up once, from the true effects in the sample data. They never depend on what the planner decided. */
(function (root) {
  var FX = root.FX || require('./model.js'), AI = root.AI || require('./ai.js'), P = root.PLAN || require('./plan.js');
  var WEEK = 28;
  // what really happened in week 27
  var WORLD = { heat: { promoStores: 50, noise: .004 }, price: { noise: .006 }, gap: { closed: 26, noise: -.01 } };
  var NEXT = { f: 'impulse', cs: [0, 1, 2, 3], planned: 200 };       // week 28: the same retailer plans a new promotion

  function real(id) {
    var c = FX.CASES[id], w = WORLD[id], T = FX.FAMILIES[c.f].truth, b = c.base, n = FX.storesIn(c.cs), was = 0, now = 0;
    c.cs.forEach(function (ci) {
      var x = FX.explain(c.f, [ci], { heat: 0, heatWeeks: 0, promoStores: 0, newStores: 0, priceUp: 0, closed: 0, gap: 0 }, { h: 0 }).before;
      var t = T.temp * FX.avgTemp([ci]) + T.promo * (w.promoStores || 0) / n + T.stores * Math.log(1 + b.newStores / n) + T.stores * Math.log(1 - (w.closed || 0) / n) + T.price * Math.log(1 + b.priceUp / 100) + w.noise;
      was += x; now += x * Math.exp(t);
    });
    return { before: was, pct: (now / was - 1) * 100 };
  }
  // the AI's first number and the decided one, for week 27, against what sold
  function score(states) {
    return FX.active().map(function (id) {
      var c = FX.CASES[id], st = states[id], r = real(id), ai = Math.round(FX.explain(c.f, c.cs, c.base, { h: 0 }).total), you = st.done && st.done.kind === 'reject' ? 0 : st.manual !== null ? st.manual : Math.round(FX.explain(c.f, c.cs, st.inp, { h: 0 }).total), act = Math.round(r.pct), da = Math.abs(ai - act), dy = Math.abs(you - act);
      return { id: id, name: AI.name(id), ai: ai, you: you, act: act, who: ai === you ? 'same' : dy < da ? 'you' : da < dy ? 'ai' : 'tie', saved: (da - dy) / 100 * r.before, changed: ai !== you };
    });
  }

  // ---------- memory ----------
  // m: { ok: {promo, closed}, forgot: {} } - what a planner confirmed on this page, and what was removed
  function lessons(states, m) {
    var h = states.heat, p = states.price, g = states.gap, S = {}, L = [], ids = FX.active(); score(states).forEach(function (s) { S[s.id] = s; });
    function add(k, id, t, res, state, use, from) { if (ids.indexOf(id) >= 0 && !m.forgot[k]) L.push({ k: k, id: id, t: t, res: res, state: state, use: use, from: from }); }
    var b = FX.CASES.heat.base, ran = WORLD.heat.promoStores;
    if (h.inp.promoStores !== b.promoStores || m.ok.promo) add('promo', 'heat', 'This retailer ran its promotion in ' + ran + ' of ' + b.promoStores + ' planned stores', h.inp.promoStores === b.promoStores ? 'Seen in store sales, confirmed by a planner' : h.inp.promoStores === ran ? 'Store sales confirm it' : 'You said ' + AI.num(h.inp.promoStores) + '. Store sales show ' + ran, h.inp.promoStores === ran || m.ok.promo ? 'yes' : 'part', 'Next time this retailer plans a promotion, I ask if fewer stores will run it', 'planner');
    if (g.inp.closed || m.ok.closed) add('closed', 'gap', WORLD.gap.closed + ' of 120 stores in Portugal have closed', g.inp.closed === WORLD.gap.closed ? 'The new store list confirms it' : g.inp.closed ? 'You said ' + AI.num(g.inp.closed) + '. The new store list shows ' + WORLD.gap.closed : 'Seen in the new store list, confirmed by a planner', g.inp.closed === WORLD.gap.closed || m.ok.closed ? 'yes' : 'part', 'I now plan Portugal with ' + (120 - WORLD.gap.closed) + ' stores, and will not ask again', 'planner');
    if (h.inp.heat !== b.heat) add('temp', 'heat', 'You corrected the weather to ' + AI.one(AI.degrees(h)) + '° above normal', 'It was ' + AI.one(FX.avgTemp(FX.CASES.heat.cs)) + '° above normal', 'no', 'A one-off. I do not use it again', 'planner');
    if (h.inp.heatWeeks !== b.heatWeeks) add('weeks', 'heat', 'You said the heat lasts ' + h.inp.heatWeeks + (h.inp.heatWeeks === 1 ? ' week' : ' weeks'), 'Too early to say after one week', 'wait', 'I check it again in two weeks', 'planner');
    if (p.inp.priceUp !== FX.CASES.price.base.priceUp) add('price', 'price', 'You corrected the price change to ' + AI.one(p.inp.priceUp) + '%', 'The new price list shows +' + FX.CASES.price.base.priceUp + '%', 'no', 'I do not use it again', 'planner');
    ids.forEach(function (id) {
      var st = states[id], s = S[id]; if (st.manual === null) return; var good = s.who === 'you';
      add('own-' + id, id, 'Your number for ' + s.name + ': ' + (AI.pct(st.manual) || '0%') + (st.reason ? '. Reason: ' + st.reason : ''), good ? 'You were closer than the AI' : s.who === 'ai' ? 'The AI was closer' : 'Both were equally close', good ? 'yes' : 'no', good ? 'When this happens again, I show you this reason before you decide' : 'Kept on record, but I will not suggest it', 'planner');
    });
    if (g.facts.length && /^Reason for the shortfall/.test(g.facts[0])) add('cause', 'gap', g.facts[0].replace('Reason for the shortfall', 'You said why sales fell in Portugal'), 'I cannot measure it yet', 'wait', 'I ask again if the shortfall continues', 'planner');
    return L;
  }
  // facts the new data shows, that no planner mentioned: the agent asks before it remembers them
  function found(states, m) {
    var L = [], ids = FX.active(); if (ids.indexOf('heat') >= 0 && states.heat.inp.promoStores === FX.CASES.heat.base.promoStores && !m.ok.promo && !m.forgot.promo) L.push({ k: 'promo', t: 'The promotion ran in ' + WORLD.heat.promoStores + ' of ' + FX.CASES.heat.base.promoStores + ' planned stores. Does this retailer often run fewer?' });
    if (!states.gap.inp.closed && !m.ok.closed && !m.forgot.closed) L.push({ k: 'closed', t: 'The new store list shows ' + WORLD.gap.closed + ' closed stores in Portugal. Is that why sales fell?' }); return L;
  }
  // the first change of week 28, with and without the memory
  function next(states, m) {
    var has = lessons(states, m).some(function (l) { return l.k === 'promo'; }), share = WORLD.heat.promoStores / FX.CASES.heat.base.promoStores, few = Math.round(NEXT.planned * share);
    function go(n) { var x = FX.explain(NEXT.f, NEXT.cs, { heat: 0, heatWeeks: 0, promoStores: n, newStores: 0, priceUp: 0, closed: 0, gap: 0 }); return { stores: n, show: x.show, units: x.after - x.before, eur: x.eur }; }
    var full = go(NEXT.planned), less = go(few); return { has: has, share: share, full: full, less: less, extra: full.units - less.units, extraEur: full.eur - less.eur };
  }
  function headline(states, m) {
    var S = score(states), you = S.filter(function (s) { return s.who === 'you'; }).length, ai = S.filter(function (s) { return s.who === 'ai'; }).length, L = lessons(states, m), good = L.filter(function (l) { return l.state === 'yes'; }).length, times = function (n) { return n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'; };
    var t = !S.some(function (s) { return s.changed; }) ? 'You used the AI’s number every time.' : you && ai ? 'The planner was closer ' + times(you) + ', the AI ' + times(ai) + '.' : you ? 'The planner was closer than the AI ' + times(you) + '.' : ai ? 'The AI was closer than the planner ' + times(ai) + '.' : 'The planner and the AI were equally close.';
    return { t: t, s: good ? 'I remember ' + good + (good === 1 ? ' thing' : ' things') + ' planners taught me, and bring ' + (good === 1 ? 'it' : 'them') + ' up when it matters.' : 'There is nothing proven to remember yet.' };
  }
  root.LEARN = { WEEK: WEEK, WORLD: WORLD, NEXT: NEXT, real: real, score: score, lessons: lessons, found: found, next: next, headline: headline };
  if (typeof module !== 'undefined') module.exports = root.LEARN;
})(typeof window !== 'undefined' ? window : globalThis);
