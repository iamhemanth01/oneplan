/* Tests for the model and the AI's replies. Run: node check.js */
var FX = require('./model.js'), AI = require('./ai.js'), bad = 0, n = 0;
function ok(name, c, x) { n++; if (!c) bad++; console.log((c ? 'PASS  ' : 'FAIL  ') + name + (x !== undefined ? '  (' + x + ')' : '')); }
var C = FX.CASES, sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); }, say = function (id, m, st) { st = st || AI.fresh(id); var a = AI.parse(m, st); return { act: a, st: st, r: a.a === 'approve' || a.a === 'reject' ? { text: '', buttons: [] } : AI.respond(a, st) }; };

// 1. the model learns what was put into the sample data
Object.keys(FX.model).forEach(function (f) { var m = FX.model[f], T = FX.FAMILIES[f].truth; Object.keys(T).forEach(function (e) { ok('Learned ' + e + ', ' + f, Math.abs(m.eff[e] - T[e]) < 3 * m.se[e], m.eff[e].toFixed(3) + ' against ' + T[e]); }); });
// 2. the heatwave story, calculated
var h = AI.calc(AI.fresh('heat')); ok('Heatwave is +18%', h.show === 18, h.total.toFixed(2)); ok('Split is 11, 5 and 2', h.drivers.map(function (d) { return d.show; }).join() === '11,5,2'); ok('About €1.8M', AI.eur(h.eur) === '€1.8M', Math.round(h.eur));
ok('50 stores gives +15%', AI.calc(say('heat', 'the promotion is only in 50 stores').st).show === 15);
// 3. the drivers always add up, exactly and as shown
var worst = 0, wrong = 0, seed = 1, R = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (var i = 0; i < 1000; i++) { var id = Object.keys(C)[i % 3], x = FX.explain(C[id].f, C[id].cs, { heat: -1 + 3 * R(), heatWeeks: Math.floor(4 * R()), promoStores: Math.floor(1000 * R()), newStores: Math.floor(200 * R()), priceUp: -20 + 45 * R(), closed: R() < .5 ? 0 : Math.floor(100 * R()), gap: R() < .5 ? 0 : -.3 * R() });
  worst = Math.max(worst, Math.abs(sum(x.drivers.map(function (d) { return d.pts; })) - x.total)); if (sum(x.drivers.map(function (d) { return d.show; })) !== x.show) wrong++; }
ok('1,000 random inputs: drivers equal the total', worst < 1e-3, worst.toExponential(1)); ok('1,000 random inputs: rounded points equal the rounded total', wrong === 0);
// 4. the overnight check flags the three cases and nothing else
var o = FX.overnight(), fl = o.groups.filter(function (g) { return g.flag; }).map(function (g) { return g.f + g.ci; }).join(); ok('Flags the three cases only', fl === 'impulse0,impulse1,impulse2,impulse3,tubs1,multi3', fl); ok('Unexplained drop is outside normal', FX.shortfall('multi', 3).odd);
// 5. confidence is honest
ok('Heat is high confidence', h.drivers[0].sure === 'High'); ok('Price is low confidence', AI.calc(AI.fresh('price')).drivers[0].sure === 'Low');
// 6. the challenge
[['heat', 8, 'challenge'], ['heat', 15, 'possible'], ['heat', 18, 'agree'], ['heat', 30, 'challenge'], ['price', -4, 'possible'], ['price', -30, 'challenge']].forEach(function (q) { var r = FX.challenge(q[0], C[q[0]].base, q[1]); ok(q[0] + ' at ' + q[1] + '%: ' + q[2], r.verdict === q[2]); });
ok('8% needs 1 point of heat, as in 18 = 11 + 5 + 2', FX.challenge('heat', C.heat.base, 8).need === 1);
var rec = FX.record('impulse', false, true); ok('Past cuts in hot weeks mostly made it worse', rec.n >= 10 && rec.worse / rec.n > .5, rec.worse + ' of ' + rec.n);
// 7. understanding messages
[['heat', 'I’d cut it to 8%', 'target', 8], ['heat', '15', 'target', 15], ['heat', 'reduce it by 3 points', 'target', 15], ['heat', 'add 15% for the heatwave', 'target', 33], ['heat', 'I would lower it to eight percent', 'target', 8], ['heat', 'Should we cut it to 10%?', 'target', 10], ['heat', 'cut it by half', 'target', 9],
 ['heat', 'The promotion is only in 50 stores', 'promo', 50], ['heat', 'the promotion runs in 50 of the 1,000 shops', 'promo', 50], ['heat', 'promo in 5% of stores', 'promo', 50], ['heat', 'the promotion is cancelled', 'promo', 0], ['heat', 'only 1 week of heat', 'weeks', 1], ['heat', 'heatwave lasts two weeks', 'weeks', 2], ['heat', 'no heatwave', 'temp', 0],
 ['price', 'I’d say −4%', 'target', -4], ['price', 'a 12% drop', 'target', -12], ['price', '4', 'target', -4], ['price', 'The price goes up only 3%', 'price', 3],
 ['gap', '26 of the shops have closed', 'closed', 26], ['gap', 'our retailer shut 26 of its 120 stores', 'closed', 26], ['gap', 'we lost 22% of the stores as they closed', 'closed', 26], ['gap', 'stores closed', 'howmany'], ['gap', 'I don’t know why', 'unknown'], ['gap', 'a competitor ran a big offer', 'cause'], ['gap', 'Show me the shortfall', 'why'], ['gap', 'A competitor ran a big promotion', 'cause'],
 ['heat', 'Why does heat add 11 points?', 'why'], ['price', 'How sure are you?', 'why'], ['heat', 'approve', 'approve'], ['heat', 'hello', 'none'], ['heat', '', 'none']
].forEach(function (q) { var a = AI.parse(q[1], AI.fresh(q[0])); ok('"' + q[1] + '"', a.a === q[2] && (q[3] === undefined || a.v === q[3]), a.a + (a.v !== undefined ? ' ' + a.v : '')); });
// 8. unusable values are refused and change nothing
[['heat', '5000 stores in the promo'], ['heat', '-200%'], ['heat', '45 degrees'], ['heat', '999999999%'], ['gap', '5000 shops closed'], ['price', 'the price goes up 400%']].forEach(function (q) { var s = say(q[0], q[1]); ok('Refused: ' + q[1], AI.now(s.st) === AI.now(AI.fresh(q[0])), s.r.text.slice(0, 60)); });
ok('26 closed stores match the drop', /matches the 22% shortfall/.test(say('gap', '26 stores closed').r.text), say('gap', '26 stores closed').r.text.slice(0, 120));
ok('Own number needs a reason first', !AI.headline(say('heat', '8%').st).ok || (function () { var q = AI.fresh('heat'); AI.respond({ a: 'use', v: 8 }, q); var no = AI.headline(q).ok; AI.respond(AI.parse('the retailer has too much stock', q), q); return !no && AI.headline(q).ok; })());
// 9. no broken text anywhere, whatever is said and in whatever order
var msgs = ['8%', '30', 'only 50 stores', 'promotion cancelled', 'no heatwave', '1 week of heat', '33 degrees', 'why?', 'why price', 'why heat', '26 shops closed', '6 shops closed', '80 shops closed', "don't know", 'competitor offer nearby', 'undo', '-12%', 'price up 0%', 'price goes up 8%', 'because I spoke to sales', '0%'], broken = [];
for (i = 0; i < 3000; i++) { var st = AI.fresh(Object.keys(C)[i % 3]); for (var j = 0; j < 5; j++) { var m = msgs[Math.floor(R() * msgs.length)], z = say(st.id, m, st), hl = AI.headline(st), t = [z.r.text, hl.t, hl.s].concat(AI.calc(st).drivers.map(function (d) { return AI.line(d.k, st) + AI.why(d.k, st); })).join(' '); if (!z.r.text || /NaN|undefined|null|Infinity|\[object/.test(t)) broken.push(m + ' > ' + t.slice(0, 200)); z.r.buttons.forEach(function (b) { if (R() < .4 && !b.used) { b.used = 1; AI.respond(b.do, st); } }); } }
ok('3,000 random conversations: no broken text', !broken.length, broken[0] || 'clean');
// 10. live model replies may not bring their own numbers
ok('Invented number is blocked', !AI.grounded('Sales rise 42%', { a: 18 }, 'why')); ok('Known number is allowed', AI.grounded('Heat adds 11 of the 18 points, 1,000 shops', { a: 18, b: 'x 11', c: 1000 }, ''));
console.log('\n' + (bad ? bad + ' of ' + n + ' FAILED' : 'All ' + n + ' checks passed'));
if (bad) process.exitCode = 1;
