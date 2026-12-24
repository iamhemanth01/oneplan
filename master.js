/* OnePlan: master data tables, locations with their teams, and roles. All sample data; the people are made up.
   Figures that the supply check uses are taken from plan.js, so a table never disagrees with a page. */
(function (root) {
  var FX = root.FX || require('./model.js'), AI = root.AI || require('./ai.js'), P = root.PLAN || require('./plan.js');

  // ---------- locations and the teams that run them ----------
  var LOCS = [
    { id: 'region', n: 'Southern Europe', type: 'Region', city: 'Barcelona office', does: 'Brings the four countries together and checks supply and budget', team: [['Regional demand planner', 'Elena Ferri'], ['Supply planner', 'Marc Vidal'], ['Finance partner', 'Sofia Leone'], ['S&OP lead', 'Ana Duarte']] },
    { id: 'it', ci: 0, n: 'Italy', type: 'Market', city: 'Milan', from: 'Bologna factory', days: 1, wh: 'Verona', team: [['Demand planner', 'Luca Bassi'], ['Sales manager', 'Chiara Neri'], ['Warehouse lead', 'Paolo Riva']] },
    { id: 'es', ci: 1, n: 'Spain', type: 'Market', city: 'Madrid', from: 'Valencia factory', days: 1, wh: 'Zaragoza', team: [['Demand planner', 'Lucia Romero'], ['Sales manager', 'Javier Soto'], ['Warehouse lead', 'Marta Gil']] },
    { id: 'gr', ci: 2, n: 'Greece', type: 'Market', city: 'Athens', from: 'Bologna factory', days: 4, wh: 'Patras', team: [['Demand planner', 'Nikos Pappas'], ['Sales manager', 'Eleni Markou'], ['Warehouse lead', 'Kostas Vlahos']] },
    { id: 'pt', ci: 3, n: 'Portugal', type: 'Market', city: 'Lisbon', from: 'Valencia factory', days: 2, wh: 'Porto', team: [['Demand planner', 'Ines Carvalho'], ['Sales manager', 'Rui Lopes'], ['Warehouse lead', 'Tiago Mota']] },
    { id: 'bol', n: 'Bologna factory', type: 'Factory', city: 'Bologna, Italy', part: 855 / 1455, lines: 5, shift: true, serves: 'Italy, Greece', team: [['Plant manager', 'Marco Galli'], ['Production planner', 'Anna Conti']] },
    { id: 'val', n: 'Valencia factory', type: 'Factory', city: 'Valencia, Spain', part: 600 / 1455, lines: 3, shift: false, serves: 'Spain, Portugal', team: [['Plant manager', 'Pilar Navarro'], ['Production planner', 'Diego Ruiz']] },
    { id: 'ham', n: 'Hamburg warehouse', type: 'Outside the region', city: 'Hamburg, Germany', does: 'Northern Europe stock that can be moved south', team: [['Warehouse lead', 'Jonas Weber']] }];
  var STOCK = [80 / 180, 55 / 180, 25 / 180, 20 / 180];            // where the starting stock sits, by country
  var STORES = [['Supermarkets', [160, 130, 45, 55]], ['Convenience and petrol', [120, 95, 35, 30]], ['Kiosks and cafes', [130, 100, 65, 35]]];
  var PACK = { impulse: { code: 'IMP', pack: 24, life: 18, made: 'Bologna and Valencia' }, tubs: { code: 'TUB', pack: 8, life: 18, made: 'Bologna and Valencia' }, multi: { code: 'MUL', pack: 10, life: 15, made: 'Bologna and Valencia' } };
  var CALENDAR = [['Monday, week 27', 'Demand review', 'Demand planners', 'Review changes'], ['Wednesday, week 27', 'Supply and budget check', 'Supply planner, finance partner', 'Supply and budget'], ['Friday, week 27', 'S&OP meeting', 'S&OP lead, with all teams', 'S&OP summary'], ['Monday, week 28', 'Compare forecast with sales', 'Demand planners', 'Next Monday']];
  function loc(id) { return LOCS.filter(function (l) { return l.id === id; })[0]; }
  function factoryUnits(l) { return P.SUP.week * l.part; }

  // what each market sells: last plan, decided demand and budget. The four add up to the regional figures
  var last = null;
  function markets(states) {
    var zero = { heat: 0, heatWeeks: 0, promoStores: 0, newStores: 0, priceUp: 0, closed: 0, gap: 0 }, L = P.lines(states);
    if (!last) last = FX.COUNTRIES.map(function (c, ci) { return Object.keys(FX.FAMILIES).reduce(function (a, f) { return a + FX.explain(f, [ci], zero).eur0; }, 0); });
    var total = last.reduce(function (a, b) { return a + b; }, 0);
    return FX.COUNTRIES.map(function (c, ci) {
      var add = 0; L.forEach(function (l) { var k = FX.CASES[l.id]; if (k.cs.indexOf(ci) < 0) return; add += share(l, k, ci); });
      return { ci: ci, n: c.n, last: last[ci], now: last[ci] + add, add: add, budget: P.SUP.budget * last[ci] / total };
    });
  }
  // a country's part of a change: in proportion to what the model gives it, or to its size when the planner set one number
  function share(l, k, ci) {
    var o = { stores: FX.storesIn(k.cs) }, mine = FX.explain(k.f, [ci], l.st.inp, o), all = AI.calc(l.st), own = l.st.manual !== null || (l.st.done && l.st.done.kind === 'reject');
    return own || Math.abs(all.eur) < 1 ? l.eur * mine.eur0 / all.eur0 : l.eur * mine.eur / all.eur;
  }
  // one change, country by country, in units
  function byCountry(st) {
    var k = FX.CASES[st.id], all = AI.calc(st), v = st.done ? st.done.v : AI.now(st), own = st.manual !== null || (st.done && st.done.kind === 'reject');
    return k.cs.map(function (ci) { var x = FX.explain(k.f, [ci], st.inp, { stores: FX.storesIn(k.cs) }), p = own ? v : x.total; return { ci: ci, n: FX.COUNTRIES[ci].n, before: x.before, pct: p, after: x.before * (1 + p / 100) }; });
  }
  // events that feed the forecast, with what planners corrected
  function events(states) {
    var h = states.heat.inp, h0 = FX.CASES.heat.base, p = states.price.inp, p0 = FX.CASES.price.base, g = states.gap.inp, deg = function (i) { return AI.one(FX.avgTemp(FX.CASES.heat.cs) * i.heat) + '° above normal'; };
    var fix = function (a, b, t) { return a === b ? '' : t; };
    return [
      { t: 'Heatwave', w: 'All four countries', when: h.heatWeeks === 3 ? 'Weeks 27 to 29' : h.heatWeeks + (h.heatWeeks === 1 ? ' week' : ' weeks') + ' from week 27', v: deg(h), src: 'Weather service', fix: fix(h.heat, h0.heat, 'was ' + deg(h0)) || fix(h.heatWeeks, h0.heatWeeks, 'was 3 weeks') },
      { t: 'Promotion', w: 'All four countries', when: 'Weeks 27 to 29', v: h.promoStores + ' stores', src: 'Promotion calendar', fix: fix(h.promoStores, h0.promoStores, 'was ' + h0.promoStores + ' stores') },
      { t: 'New listings', w: 'All four countries', when: 'From week 27', v: h.newStores + ' stores', src: 'Store list', fix: fix(h.newStores, h0.newStores, 'was ' + h0.newStores + ' stores') },
      { t: 'Price change, tubs', w: 'Spain', when: 'From week 27', v: (p.priceUp > 0 ? '+' : p.priceUp < 0 ? '−' : '') + AI.one(Math.abs(p.priceUp)) + '%', src: 'Price list', fix: fix(p.priceUp, p0.priceUp, 'was +' + p0.priceUp + '%') }
    ].concat(g.closed ? [{ t: 'Store closures', w: 'Portugal', when: 'Since week 24', v: g.closed + ' stores', src: 'Planner', fix: 'not in the data' }] : []);
  }

  // ---------- roles ----------
  var RIGHTS = [['decide', 'Decide forecasts'], ['supply', 'Choose supply options'], ['send', 'Send the S&OP summary'], ['data', 'Edit master data'], ['log', 'See the audit log'], ['admin', 'Manage roles and the AI key']];
  var ROLES = [{ id: 'regional', n: 'Regional demand planner', can: ['decide', 'supply', 'send', 'data', 'log'] }, { id: 'country', n: 'Country demand planner', can: ['decide', 'log'] }, { id: 'supply', n: 'Supply planner', can: ['supply', 'data', 'log'] }, { id: 'finance', n: 'Finance partner', can: ['log'] }, { id: 'lead', n: 'S&OP lead', can: ['send', 'log'] }, { id: 'admin', n: 'Administrator', can: ['data', 'log', 'admin'] }], START = JSON.stringify(ROLES);
  var USERS = [{ id: 'regional', role: 'regional', who: 'Elena Ferri' }].concat(['it', 'es', 'gr', 'pt'].map(function (l) { return { id: l, role: 'country', loc: l, who: loc(l).team[0][1] }; }), [{ id: 'supply', role: 'supply', who: 'Marc Vidal' }, { id: 'finance', role: 'finance', who: 'Sofia Leone' }, { id: 'lead', role: 'lead', who: 'Ana Duarte' }, { id: 'admin', role: 'admin', who: 'IT support' }]);
  function role(id) { return ROLES.filter(function (r) { return r.id === id; })[0]; }
  function user(id) { return USERS.filter(function (u) { return u.id === id; })[0]; }
  function title(u) { return u.loc ? 'Demand planner, ' + loc(u.loc).n : role(u.role).n; }
  function can(u, right) { return role(u.role).can.indexOf(right) >= 0; }
  // a country planner decides what is only in that country; anything wider belongs to the region
  function canDecide(u, id) { return can(u, 'decide') && (!u.loc || FX.CASES[id].cs.every(function (c) { return c === loc(u.loc).ci; })); }
  function setRight(roleId, right, on) { if (roleId === 'admin' && right === 'admin') return false; var c = role(roleId).can, i = c.indexOf(right); if (on && i < 0) c.push(right); if (!on && i >= 0) c.splice(i, 1); return true; }
  function resetRights() { JSON.parse(START).forEach(function (r) { role(r.id).can = r.can; }); }

  root.MD = { LOCS: LOCS, loc: loc, STOCK: STOCK, STORES: STORES, PACK: PACK, CALENDAR: CALENDAR, factoryUnits: factoryUnits, markets: markets, share: share, byCountry: byCountry, events: events, RIGHTS: RIGHTS, ROLES: ROLES, USERS: USERS, role: role, user: user, title: title, can: can, canDecide: canDecide, setRight: setRight, resetRights: resetRights };
  if (typeof module !== 'undefined') module.exports = root.MD;
})(typeof window !== 'undefined' ? window : globalThis);
