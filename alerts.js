/* OnePlan: alerts (something needs a person) and notifications (something happened). Built from the live plan, never typed in. */
(function (root) {
  var FX = root.FX || require('./model.js'), AI = root.AI || require('./ai.js'), P = root.PLAN || require('./plan.js'), M = root.MD || require('./master.js');

  // c: { states, picked, sent }, u: the person signed in. Each alert says who found it, who must act and where to go
  function alerts(c, u) {
    var L = [], ids = FX.active(), s = P.supply(c.states), ks = c.picked || s.best, p = P.plan(s, ks), b = P.budget(c.states, ks), open = ids.filter(function (i) { return !c.states[i].done; }), h = c.states.heat, x = AI.calc(h);
    function add(id, sev, by, t, d, mine, owner, go, cs) { L.push({ id: id, sev: sev, by: by, t: t, s: d, mine: mine, owner: owner, go: go, cs: cs || null }); }
    open.forEach(function (i) {
      var k = FX.CASES[i], v = AI.calc(c.states[i]), ask = i === 'gap' && !AI.solved(c.states[i]) && c.states[i].manual === null, own = k.cs.length > 1 ? 'Regional demand planner' : 'Demand planner, ' + FX.COUNTRIES[k.cs[0]].n;
      if (ask) add(i + ':ask', 'high', 'explainer', AI.name(i) + ': sales are ' + Math.round(-AI.gapInfo().pct) + '% below forecast', 'I cannot explain it. Do you know why?', M.canDecide(u, i), own, { step: 'review', id: i }, k.cs);
      else add(i + ':' + AI.now(c.states[i]), Math.abs(v.eur) >= 1e6 ? 'high' : 'medium', 'analyst', AI.name(i) + ': forecast change of ' + (AI.pct(AI.now(c.states[i])) || '0%'), AI.eur(v.eur) + ' of sales. Decide before the demand review closes today.', M.canDecide(u, i), own, { step: 'review', id: i }, k.cs);
    });
    if (s.short) add('supply:' + Math.round(s.short / 1000) + ':' + Math.round(p.left / 1000), p.left ? 'high' : 'medium', 'sentinel', 'Impulse ice cream is ' + P.units(s.short) + ' units short', p.left ? P.units(p.left) + ' units are still open with the options chosen.' : 'The suggested options close the gap. The S&OP meeting must agree to them.', M.can(u, 'supply'), 'Supply planner', { step: 'supply' });
    if (AI.now(h) < x.show - 1 || (h.done && h.done.kind === 'reject')) { var say = P.supplySays(s, s.best, c.states).s, i = say.indexOf('The shortage would be'); if (!s.short && i >= 0) add('hidden:' + AI.now(h) + (h.done ? h.done.kind : ''), 'high', 'sentinel', 'The lower forecast may hide a shortage', 'If the ' + AI.pct(x.show) + ' forecast is right, we would be short by ' + say.slice(i).replace('The shortage would be ', ''), M.can(u, 'supply') || M.can(u, 'send'), 'Supply planner, S&OP lead', { step: 'supply' }); }
    if (b.state !== 'ok') add('budget:' + b.word, b.state === 'bad' ? 'high' : 'low', 'sentinel', 'Expected sales are ' + b.word, P.mil(b.sales) + ' against ' + P.mil(b.budget) + ', with the chosen supply options.', u.role === 'finance' || u.role === 'lead', 'Finance partner, S&OP lead', { step: 'supply' });
    if (!open.length && !c.sent) add('send', 'medium', 'orchestrator', 'The S&OP summary is ready to send', 'All changes are decided. Check it before the meeting on Friday.', M.can(u, 'send'), 'S&OP lead', { step: 'summary' });
    var rank = { high: 0, medium: 1, low: 2 };
    return L.map(function (a, i) { a.o = i; return a; }).sort(function (a, z) { return (z.mine - a.mine) || rank[a.sev] - rank[z.sev] || a.o - z.o; });
  }
  // what happened: decisions, and what the agents did by themselves. Chat messages and sign-ins stay in the audit log
  function notices(log) {
    return log.map(function (l, i) { return { i: i, l: l }; }).filter(function (q) { var t = q.l.t; return q.l.pop || q.l.at !== 'Overnight' && (q.l.who === 'you' ? /^(Approved|Rejected|Reopened|Changed|Checked the summary|Gave|Removed the right|Reset|Confirmed a fact|Used the memory)/.test(t) : /^(Rechecked|Updated|Sent|Compared|Remembered)/.test(t)); }).reverse();
  }
  root.ALERTS = { alerts: alerts, notices: notices };
  if (typeof module !== 'undefined') module.exports = root.ALERTS;
})(typeof window !== 'undefined' ? window : globalThis);
