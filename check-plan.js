/* Tests what comes after the review: supply check and S&OP summary. Run: node check-plan.js */
var FX = require('./model.js'), AI = require('./ai.js'), P = require('./plan.js'), bad = 0, n = 0;
function ok(t, c, x) { n++; if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + t + (x !== undefined ? '  (' + x + ')' : '')); }
function week(f) { var s = { heat: AI.fresh('heat'), price: AI.fresh('price'), gap: AI.fresh('gap') }; f(s); for (var k in s) if (!s[k].done) s[k].done = { kind: 'approve', v: AI.now(s[k]) }; return s; }
var sum = function (a, f) { return a.reduce(function (x, y) { return x + f(y); }, 0); };
var w18 = week(function () {}), w15 = week(function (s) { AI.respond({ a: 'promo', v: 50 }, s.heat); }), w8 = week(function (s) { AI.respond({ a: 'use', v: 8 }, s.heat); }), w0 = week(function (s) { s.heat.done = { kind: 'reject', v: 0 }; });
var a = P.supply(w18), b = P.supply(w15), c = P.supply(w8), d = P.supply(w0);
ok('A higher forecast leaves a bigger gap', a.short > b.short && b.short > c.short, [a.short, b.short, c.short].map(P.units).join(', ')); ok('No gap at 8% or when rejected', c.short === 0 && d.short === 0);
ok('The AI warns when a low number hides the gap', /would run short/.test(P.supplySays(c, c.best, w8).s) && /would run short/.test(P.supplySays(d, d.best, w0).s)); ok('No warning when the AI’s number is used', !/would run short/.test(P.supplySays(b, b.best, w15).s));
ok('The warning is in the summary too', P.summary(w8, []).open.some(function (t) { return /run short/.test(t); }));
// hand check of one case: demand 15% over last week's forecast, production and stock as set
var x = AI.calc(w15.heat), need = x.before * 1.15, have = 3 * P.SUP.week + P.SUP.stock; ok('Gap equals demand less production and stock', Math.abs(need - have - b.short) < 1, Math.round(need - have) + ' = ' + Math.round(b.short));
var seed = 5, R = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, off = 0, worse = 0, text = [], KS = ['shift', 'move', 'cap'];
for (var i = 0; i < 400; i++) {
  var s = week(function (s) { if (R() < .5) AI.respond({ a: 'promo', v: Math.floor(1000 * R()) }, s.heat); if (R() < .3) AI.respond({ a: 'temp', v: -3 + 10 * R() }, s.heat); if (R() < .3) AI.respond({ a: 'use', v: Math.floor(-20 + 60 * R()) }, s.heat); if (R() < .2) s.heat.done = { kind: 'reject', v: 0 }; if (R() < .5) AI.respond({ a: 'closed', v: Math.floor(100 * R()) + 1 }, s.gap); else if (R() < .5) AI.respond({ a: 'unknown' }, s.gap); if (R() < .3) s.price.done = { kind: 'reject', v: 0 }; if (R() < .3) AI.respond({ a: 'price', v: Math.floor(20 * R()) }, s.price); }), q = P.supply(s);
  q.weeks.forEach(function (w) { if (Math.abs(w.make + w.stock + w.short - w.need) > 1 || w.make > P.SUP.week + 1 || w.short < 0) off++; }); if (sum(q.weeks, function (w) { return w.stock; }) > P.SUP.stock + 1) off++;
  var g = P.plan(q, q.best).gain; for (var m = 0; m < 8; m++) { var ks = KS.filter(function (k, j) { return m >> j & 1; }), pl = P.plan(q, ks); if (pl.gain > g + 1.01) worse++; if (pl.left < 0) off++; text.push(P.text(P.summary(s, ks))); }
  var z = P.supplySays(q, q.best, s); text.push(z.t + z.s + JSON.stringify(P.others(s)));
}
ok('400 random weeks: production, stock and shortfall add up to demand', off === 0); ok('400 random weeks: no option set beats the AI’s suggestion', worse === 0);
var broken = text.filter(function (t) { return /NaN|undefined|null|Infinity|\[object/.test(t); }); ok(text.length + ' texts: nothing broken', !broken.length, broken[0] && broken[0].slice(0, 200));
ok('The five overnight items each lead to a change', P.overnight().rows.length === 5 && P.overnight().rows.every(function (r) { return FX.CASES[r.to]; }));
// budget
var bb = P.budget(w15, b.best); ok('Budget: last plan plus decided changes, less what cannot be supplied', Math.abs(bb.sales - (bb.last + sum(P.lines(w15), function (l) { return l.eur; }))) < 1, P.budgetSays(bb)); ok('Budget: worse when the gap stays open', P.budget(w15, []).sales < bb.sales - 400000, P.budgetSays(P.budget(w15, [])));
// all 52 forecasts, and they add up to the three changes
var F = P.forecasts(w18), hs = F.filter(function (f) { return f.id === 'heat'; }); ok('52 forecasts listed, 31 in the three changes', F.length === 52 && F.filter(function (f) { return f.id; }).length === 31 && hs.length === 24); ok('The listed units add up to the forecast', Math.abs(sum(hs, function (f) { return f.before; }) - AI.calc(w18.heat).before) < 1);
// master data
ok('Bad entries are refused', P.setField('week', 'abc') && P.setField('week', '-5') && P.setField('limit', '40') && P.getField('week') === 1455000); ok('More production closes the gap', P.setField('week', '1,700,000') === '' && P.supply(w18).short === 0); ok('A 10% limit drops the price rise from the list', P.setField('limit', '10') === '' && FX.active().join() === 'heat,gap' && P.lines(w18).length === 2 && FX.overnight().quiet === 25); P.resetFields(); ok('Reset brings the sample values back', P.getField('week') === 1455000 && FX.active().length === 3 && P.getField('margin') === 35);
// opened early: nothing decided yet
var raw = { heat: AI.fresh('heat'), price: AI.fresh('price'), gap: AI.fresh('gap') }, e = P.supply(raw), em = P.summary(raw, e.best);
ok('Before any decision, supply uses the AI’s forecast', Math.abs(e.short - a.short) < 1 && e.opts.length === 3); ok('Before any decision, the summary is marked as a draft', em.wait === 3 && /^DRAFT/.test(P.text(em)) && /not decided yet/.test(P.text(em))); ok('After all decisions, it is not a draft', !/DRAFT|not decided/.test(P.text(P.summary(w15, b.best))));
console.log('\n' + (bad ? bad + ' of ' + n + ' FAILED' : 'All ' + n + ' checks passed')); if (bad) process.exitCode = 1;
