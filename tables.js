/* OnePlan: the master data tables. Each has 8 to 14 fields. Figures used by the supply and budget checks come from plan.js. */
(function (root) {
  var FX = root.FX || require('./model.js'), AI = root.AI || require('./ai.js'), P = root.PLAN || require('./plan.js'), M = root.MD || require('./master.js');
  var FAM = Object.keys(FX.FAMILIES), C = FX.COUNTRIES, ISO = ['IT', 'ES', 'GR', 'PT'], ZERO = { heat: 0, heatWeeks: 0, promoStores: 0, newStores: 0, priceUp: 0, closed: 0, gap: 0 };
  var MKT = M.LOCS.filter(function (l) { return l.type === 'Market'; }), region = M.loc('region');
  function num(v) { return Math.round(v).toLocaleString('en-US'); } function eur(v) { return '€' + num(v); } function eur2(v) { return '€' + v.toFixed(2); } function pct(v) { return AI.pct(v) || '0%'; }
  function person(role, l) { l = l || region; var t = l.team.filter(function (x) { return x[0] === role; })[0]; return t ? t[1] : ''; }
  function code(f, i) { return M.PACK[f].code + '-0' + (i + 1); }
  function before(f, ci, si) { return FX.explain(f, [ci], ZERO, { si: si }).before; }
  function once(fn) { var v; return function () { return v || (v = fn()); }; }
  var units = once(function () { var o = {}; FAM.forEach(function (f) { o[f] = C.map(function (c, ci) { return FX.FAMILIES[f].skus.map(function (s, si) { return before(f, ci, si); }); }); }); return o; });
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }

  // a column is a name; '>' in front means a number, shown on the right. A row is { c: cells, ci: country, id: change }
  var T = [];
  function table(id, n, cols, rows, about) { T.push({ id: id, n: n, cols: cols, rows: rows, about: about }); }

  table('locations', 'Locations', ['Code', 'Location', 'Type', 'Country', 'City', 'Lead', '>Stores', 'Warehouse', 'Supplied from', '>Delivery days', '>Normal July °C', 'Time zone', 'Currency', 'Status'], function () {
    return M.LOCS.map(function (l) { var c = l.ci !== undefined ? C[l.ci] : null, ctry = c ? c.n : { bol: 'Italy', val: 'Spain', ham: 'Germany', region: 'Four countries' }[l.id]; return { ci: l.ci, c: [{ region: 'SEU', it: 'IT', es: 'ES', gr: 'GR', pt: 'PT', bol: 'F-BOL', val: 'F-VAL', ham: 'W-HAM' }[l.id], l.n, l.type, ctry, l.city.split(',')[0].replace(' office', ''), l.team[0][1], c ? num(c.stores) : l.id === 'region' ? num(FX.storesIn([0, 1, 2, 3])) : '–', l.wh || (l.id === 'ham' ? 'Hamburg' : '–'), l.from || '–', l.days || '–', c ? c.t : '–', l.id === 'gr' ? 'EET' : l.id === 'pt' ? 'WET' : 'CET', 'EUR', 'Active'] }; });
  }, 'Where the plan is made, produced, stored and sold');

  table('teams', 'Teams', ['ID', 'Name', 'Role', 'Function', 'Location', 'Country', 'Reports to', 'Backup', 'Decides', 'Works in', 'Working hours', 'Status'], function () {
    var out = [], n = 0, FN = { 'Demand planner': ['Demand', 'Changes in own country', 'Review changes'], 'Regional demand planner': ['Demand', 'Changes across countries', 'Review changes'], 'Supply planner': ['Supply', 'Supply options', 'Supply and budget'], 'Finance partner': ['Finance', 'Budget', 'Supply and budget'], 'S&OP lead': ['S&OP', 'Sends the summary', 'S&OP summary'], 'Sales manager': ['Sales', 'Promotions and prices', 'Review changes'], 'Warehouse lead': ['Logistics', 'Stock moves', 'Supply and budget'], 'Plant manager': ['Production', 'Weekend shifts', 'Supply and budget'], 'Production planner': ['Production', 'Line schedule', 'Supply and budget'] };
    M.LOCS.forEach(function (l) { l.team.forEach(function (t, i) { var f = FN[t[0]], up = l.id === 'region' ? (t[0] === 'S&OP lead' ? 'Supply chain director' : person('S&OP lead')) : t[0] === 'Demand planner' ? person('Regional demand planner') : l.type === 'Factory' ? (i ? l.team[0][1] : person('Supply planner')) : t[0] === 'Warehouse lead' ? person('Supply planner') : 'Regional sales director', bk = l.team[(i + 1) % l.team.length][1]; n++; out.push({ ci: l.ci, c: ['T-' + (n < 10 ? '0' : '') + n, t[1], t[0], f[0], l.n, l.ci !== undefined ? C[l.ci].n : { bol: 'Italy', val: 'Spain', ham: 'Germany', region: 'Four countries' }[l.id], up, bk === t[1] ? '–' : bk, f[1], f[2], l.type === 'Factory' ? '06:00 to 14:00' : '08:30 to 17:30', 'Active'] }); }); }); return out;
  }, 'Who runs each location, and what each person decides');

  table('products', 'Products', ['Code', 'Product', 'Group', '>Units per case', '>Cases per pallet', '>Weight, g', '>Price', '>Cost', '>Margin', '>Shelf life, months', 'Storage', '>Minimum order, cases', 'Made in', 'Status'], function () {
    var W = { impulse: [82, 84, 82, 75, 77, 58], tubs: [465, 465, 470, 460], multi: [410, 390, 420] }, PAL = { impulse: 80, tubs: 72, multi: 64 }, MIN = { impulse: 20, tubs: 15, multi: 15 }, out = [];
    FAM.forEach(function (f) { FX.FAMILIES[f].skus.forEach(function (s, i) { var k = M.PACK[f]; out.push({ c: [code(f, i), s[0], FX.FAMILIES[f].n, k.pack, PAL[f], W[f][i], eur2(s[2]), eur2(s[2] * (1 - P.SUP.margin)), Math.round(P.SUP.margin * 1000) / 10 + '%', k.life, '−22 °C', MIN[f], k.made, 'Active'] }); }); }); return out;
  }, 'What is planned and sold');

  table('stores', 'Stores', ['Channel', 'Country', '>Stores', '>Share of country', '>Units per store a week', '>Freezers per store', '>Deliveries a week', 'Delivery days', 'Order cut-off', 'Promotions', 'Season', 'Owner', 'Status'], function () {
    var PART = [.58, .22, .2], FR = [4, 2, 1], DV = [3, 2, 2], DAY = ['Mon, Wed, Fri', 'Tue, Fri', 'Tue, Sat'], CUT = ['12:00 the day before', '14:00 the day before', '10:00 the day before'], SEA = ['All year', 'All year', 'April to October'], out = [];
    C.forEach(function (c, ci) { var wk = sum(FAM.map(function (f) { return sum(units()[f][ci]); })) / FX.H; M.STORES.forEach(function (s, i) { out.push({ ci: ci, c: [s[0], c.n, num(s[1][ci]), Math.round(s[1][ci] / c.stores * 100) + '%', num(wk * PART[i] / s[1][ci]), FR[i], DV[i], DAY[i], CUT[i], i === 2 ? 'No' : 'Yes', SEA[i], person('Sales manager', MKT[ci]), 'Active'] }); }); }); return out;
  }, 'Where the products are sold, by channel and country');

  table('forecasts', 'Forecasts', ['Code', 'Product', 'Group', 'Country', 'Weeks', '>Last forecast, units', '>Change', '>New forecast, units', '>Price', '>Value', 'Main reason', 'How sure', 'Planner', 'Status'], function (states) {
    return P.forecasts(states).map(function (f) { var ci = C.map(function (c) { return c.n; }).indexOf(f.place), si = FX.FAMILIES[f.f].skus.map(function (s) { return s[0]; }).indexOf(f.sku), price = FX.FAMILIES[f.f].skus[si][2], ch = f.id ? f.ch : 0, now = f.before * (1 + ch / 100), d = f.id ? AI.calc(states[f.id]).drivers[0] : null, ask = f.id === 'gap' && !AI.solved(states.gap) && states.gap.manual === null; return { ci: ci, id: f.id, c: [code(f.f, si), f.sku, f.family, f.place, '27 to 29', num(f.before), pct(ch), num(now), eur2(price), eur(now * price), ask ? 'Not explained' : d ? AI.LABEL[d.k] : 'No large change', ask ? 'Low' : d ? d.sure : 'High', f.id && FX.CASES[f.id].cs.length > 1 ? person('Regional demand planner') : person('Demand planner', MKT[ci]), f.id ? f.done || 'To decide' : 'Unchanged'] }; });
  }, 'Every forecast for the next 3 weeks');

  table('events', 'Events', ['ID', 'Event', 'Type', 'Products', 'Where', 'From week', 'To week', '>Value', '>Effect on forecast, points', 'Source', 'Owner', 'Corrected by planner', 'Status'], function (states) {
    var K = [['heat', 'heat', 'Weather', 'Impulse ice cream', 'Change Analyst'], ['heat', 'promo', 'Promotion', 'Impulse ice cream', person('Regional demand planner')], ['heat', 'stores', 'Distribution', 'Impulse ice cream', person('Regional demand planner')], ['price', 'price', 'Price', 'Take-home tubs', person('Demand planner', M.loc('es'))], ['gap', 'closed', 'Distribution', 'Multipacks', person('Demand planner', M.loc('pt'))]];
    return M.events(states).map(function (e, i) { var k = K[i], d = AI.calc(states[k[0]]).drivers.filter(function (q) { return q.k === k[1]; })[0], wk = i === 0 ? 26 + states.heat.inp.heatWeeks : i === 1 ? 29 : 'Open'; return { ci: e.w === 'Spain' ? 1 : e.w === 'Portugal' ? 3 : undefined, all: /four/.test(e.w), c: ['E-0' + (i + 1), e.t, k[2], k[3], e.w, i === 4 ? 24 : 27, wk, e.v, d ? pct(d.show).replace('%', '') : '0', e.src, k[4], e.fix ? 'Yes, ' + e.fix : 'No', states[k[0]].done ? 'Decided' : 'In review'] }; });
  }, 'What moves the forecast: weather, promotions, prices and stores');

  table('production', 'Production', ['Line', 'Factory', 'Country', 'Products', '>Units a week', '>Share of total', '>Shifts a day', '>Hours a shift', '>Efficiency', '>Changeover, hours', '>Minimum run, units', 'Next maintenance', 'Weekend shift', 'Planner'], function () {
    var out = [], EFF = [84, 82, 85, 81, 83, 86, 84, 82], j = 0; M.LOCS.filter(function (l) { return l.lines; }).forEach(function (l) { for (var i = 1; i <= l.lines; i++, j++) out.push({ c: [(l.id === 'bol' ? 'BOL-' : 'VAL-') + i, l.n, l.id === 'bol' ? 'Italy' : 'Spain', 'Impulse ice cream', num(M.factoryUnits(l) / l.lines), Math.round(l.part / l.lines * 1000) / 10 + '%', 2, 8, EFF[j] + '%', i % 2 ? 1.5 : 2, num(20000), 'Week ' + (36 + j), l.shift ? 'Possible' : 'Not possible', person('Production planner', l)] }); }); return out;
  }, 'What each factory line can make in a week');

  table('stock', 'Stock', ['Warehouse', 'Country', 'Code', 'Product', '>Units', '>Cases', '>Pallets', '>Days of cover', '>Value', '>Shelf life left, months', 'Storage', 'Last count', 'Can move south', 'Owner'], function () {
    var out = [], all = FX.FAMILIES.impulse.skus.map(function (s, si) { return sum(C.map(function (c, ci) { return units().impulse[ci][si]; })); });
    function add(wh, ctry, l, total, mix, ci) { var t = sum(mix); FX.FAMILIES.impulse.skus.forEach(function (s, si) { var u = total * mix[si] / t, wk = mix[si] / FX.H; out.push({ ci: ci, n: u, c: [wh, ctry, code('impulse', si), s[0], num(u), num(u / 24), num(u / 24 / 80), ci === undefined ? '–' : (u / (wk / 7)).toFixed(1), eur(u * s[2]), 14 + si % 3, '−22 °C', 'Monday, week 27', ci === undefined ? 'Yes' : 'No', person('Warehouse lead', l)] }); }); }
    MKT.forEach(function (l) { add(l.wh, l.n, l, P.SUP.stock * M.STOCK[l.ci], units().impulse[l.ci], l.ci); }); add('Hamburg', 'Germany', M.loc('ham'), P.SUP.move.units, all); return out;
  }, 'Impulse ice cream in each warehouse at the start of week 27');

  table('routes', 'Delivery routes', ['Route', 'From', 'To', 'Country', 'Transport', '>Distance, km', '>Days', '>Departures a week', '>Units per truck', '>Cost per unit', '>Cost per truck', 'Temperature', 'Order cut-off', 'Status'], function () {
    var R = [['bol', 0, 140, 1, 5, .02], ['bol', 2, 1300, 4, 2, .11], ['val', 1, 310, 1, 5, .03], ['val', 3, 900, 2, 3, .07], ['ham', 0, 1200, 2, 2], ['ham', 1, 1850, 3, 2], ['ham', 2, 2700, 5, 1], ['ham', 3, 2500, 4, 1]], TR = 47520;
    return R.map(function (r) { var l = M.loc(r[0]), m = MKT[r[1]], cost = r[5] === undefined ? P.SUP.move.each : r[5]; return { ci: r[1], c: [{ bol: 'BOL', val: 'VAL', ham: 'HAM' }[r[0]] + '-' + ISO[r[1]], l.n, m.wh, m.n, r[1] === 2 ? 'Truck and ferry' : 'Truck', num(r[2]), r[3], r[4], num(TR), eur2(cost), eur(cost * TR), '−22 °C', '12:00', r[0] === 'ham' ? 'When needed' : 'Active'] }; });
  }, 'How products reach each country');

  table('budget', 'Budget', ['Country', 'Group', 'Weeks', '>Last plan, units', '>Last plan', '>Budget', '>New demand', '>Difference', '>Against budget', '>Share of region', 'Owner', 'Status'], function (states) {
    var L = P.lines(states), cell = [], tot = 0; C.forEach(function (c, ci) { FAM.forEach(function (f) { var x = FX.explain(f, [ci], ZERO), add = 0; L.forEach(function (l) { var k = FX.CASES[l.id]; if (k.f === f && k.cs.indexOf(ci) >= 0) add += M.share(l, k, ci); }); tot += x.eur0; cell.push({ ci: ci, f: f, u: x.before, last: x.eur0, now: x.eur0 + add }); }); });
    return cell.map(function (q) { var b = P.SUP.budget * q.last / tot, d = q.now - b, o = Math.round(d / b * 1000) / 10; return { ci: q.ci, n: q.now, b: b, c: [C[q.ci].n, FX.FAMILIES[q.f].n, '27 to 29', num(q.u), eur(q.last), eur(b), eur(q.now), (d < 0 ? '−' : '+') + eur(Math.abs(d)), (o > 0 ? '+' : o < 0 ? '−' : '') + AI.one(Math.abs(o)) + '%', (q.last / tot * 100).toFixed(1) + '%', person('Finance partner'), Math.abs(o) < 1 ? 'On budget' : o > 0 ? 'Above' : 'Below'] }; });
  }, 'Sales budget by country and product group');

  table('calendar', 'S&OP calendar', ['Meeting', 'Week', 'Day', 'Time', '>Minutes', 'Led by', 'Who attends', 'What goes in', 'What comes out', 'Page', 'Repeats', 'Status'], function () {
    var rp = person('Regional demand planner'), sp = person('Supply planner'), ld = person('S&OP lead'), fi = person('Finance partner');
    return [['Overnight check', 27, 'Monday', '06:00', '–', 'Change Analyst', 'Agents only', 'Sales, weather, promotions, prices', 'List of changes', 'Overnight check'], ['Demand review', 27, 'Monday', '10:00', 60, rp, 'Demand planners, sales managers', 'Explained changes', 'Decided forecast', 'Review changes'], ['Supply check', 27, 'Wednesday', '10:00', 45, sp, 'Supply planner, factories, warehouses', 'Decided forecast', 'Supply options', 'Supply and budget'], ['Budget check', 27, 'Wednesday', '14:00', 30, fi, 'Finance partner, S&OP lead', 'Expected sales', 'Agreed budget view', 'Supply and budget'], ['Pre-read', 27, 'Thursday', '16:00', '–', 'S&OP Orchestrator', 'All teams', 'Decisions and open points', 'One-page summary', 'S&OP summary'], ['S&OP meeting', 27, 'Friday', '10:00', 60, ld, 'Leads of all teams', 'S&OP summary', 'Agreed plan', 'S&OP summary'], ['Look back', 28, 'Monday', '09:00', 30, rp, 'Demand planners', 'Actual sales', 'What we learned', 'Next Monday']].map(function (r) { return { c: r.concat(['Every week', r[1] === 28 ? 'Next' : 'Planned']) }; });
  }, 'When the plan is reviewed, checked and agreed');

  // the only table with values that can be changed on the page
  table('rules', 'Rules and costs', ['Setting', 'Group', '>Value', 'Unit', '>Lowest', '>Highest', '>Standard', 'Used in', 'What it changes', 'Owner'], function () {
    var X = { week: ['Production', 'Supply gap', sp()], stock: ['Stock', 'Supply gap', sp()], 'shift.units': ['Weekend shift', 'What a shift can cover', sp()], 'shift.fixed': ['Weekend shift', 'Cost of the option', sp()], 'shift.each': ['Weekend shift', 'Cost of the option', sp()], 'move.units': ['Stock from the north', 'What a move can cover', sp()], 'move.each': ['Stock from the north', 'Cost of the option', sp()], margin: ['Finance', 'Profit of each option', person('Finance partner')], budget: ['Finance', 'Budget check', person('Finance partner')], limit: ['Agents', 'Which changes need a decision', person('Regional demand planner')] }; function sp() { return person('Supply planner'); }
    function f(v) { return v >= 1000 ? num(v) : String(v); }
    return P.FIELDS.map(function (q) { var x = X[q.k]; return { field: q.k, c: [q.n, x[0], f(P.getField(q.k)), q.u, f(q.min), f(q.max), f(P.standard(q.k)), q.k === 'limit' ? 'Overnight check' : 'Supply and budget', x[1], x[2]] }; });
  }, 'Figures you can change; every page follows');

  function get(id) { return T.filter(function (t) { return t.id === id; })[0]; }
  function name(c) { return c.replace('>', ''); }
  // rows for one country, plus rows that belong to every country
  function rows(t, states, ci) { return t.rows(states).filter(function (r) { return ci === undefined || ci === null || r.ci === undefined || r.ci === ci; }); }
  function csv(t, list) { var q = function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; return '\ufeff' + [t.cols.map(function (c) { return q(name(c)); }).join(',')].concat(list.map(function (r) { return r.c.map(q).join(','); })).join('\r\n'); }
  // looks at an uploaded CSV: which of the table's columns it has
  function check(t, text) { var L = String(text).replace(/^\ufeff/, '').split(/\r?\n/).filter(function (l) { return l.trim(); }), cells = [], cur = '', inq = false, h = L[0] || '', sep = h.split(';').length > h.split(',').length ? ';' : ','; for (var i = 0; i < h.length; i++) { var ch = h.charAt(i); if (ch === '"') inq = !inq; else if (ch === sep && !inq) { cells.push(cur); cur = ''; } else cur += ch; } cells.push(cur); var low = cells.map(function (c) { return c.trim().toLowerCase(); }), miss = t.cols.map(name).filter(function (c) { return low.indexOf(c.toLowerCase()) < 0; }); return { rows: Math.max(0, L.length - 1), found: t.cols.length - miss.length, all: t.cols.length, miss: miss }; }
  root.TABLES = { list: T, get: get, rows: rows, name: name, csv: csv, check: check };
  if (typeof module !== 'undefined') module.exports = root.TABLES;
})(typeof window !== 'undefined' ? window : globalThis);
